"use strict";

/**
 * Approval gate for short-term plan period reports.
 *
 * Rules (agreed with the Ministry):
 * - When a report is submitted, walk UP the department organogram starting at the
 *   reporter's department. The first department that has at least one active user
 *   with the `short_term_plan:approve` permission is the report's gate; one of those
 *   users must approve it.
 * - If no department in the chain has an approver, the report is approved
 *   automatically and counts straight away.
 * - Self-approval is allowed (a reporter who is also the gate approver may approve).
 * - Only approved reports count in progress, dashboards and roll-ups to parents.
 * - Editing / resubmitting a report sends it through the gate again.
 */

const { Op } = require("sequelize");
const {
  ShortTermPeriodReport,
  ShortTermReportReview,
  ShortTermKpiAssignment,
  ShortTermKpi,
  ShortTermPlan,
  InternalStructure,
  GovernmentStructure,
  User,
} = require("../models");
const { loadUsersWithEffectivePermissions } = require("./planAchievementUserService");
const { userHasPermission } = require("../utils/userPermissionsUtils");
const { isSuperAdminActor } = require("../utils/structureScopeUtils");
const { sendNotification } = require("../utils/notification");

const APPROVE_KEY = "short_term_plan:approve";

const REVIEW_STATUS = Object.freeze({
  PENDING: "pending_approval",
  APPROVED: "approved",
  REJECTED: "rejected",
});

const { isReportCountable } = require("../utils/shortTermPlanPeriodUtils");

function userCanApprovePermission(user) {
  return userHasPermission(user, APPROVE_KEY);
}

/**
 * The department a report belongs to: the assignment's department, else the
 * assigned user's department, else the submitter's department.
 */
async function resolveReporterDepartmentId(assignment, submitter, transaction = null) {
  const deptIds = Array.isArray(assignment?.internal_structure_ids)
    ? assignment.internal_structure_ids.filter(Boolean)
    : [];
  if (submitter?.internal_structure_id && deptIds.includes(submitter.internal_structure_id)) {
    return submitter.internal_structure_id;
  }
  if (assignment?.internal_structure_id) return assignment.internal_structure_id;
  if (deptIds.length > 0) return deptIds[0];
  if (assignment?.assigned_user_id) {
    const assignee = await User.findByPk(assignment.assigned_user_id, {
      attributes: ["user_id", "internal_structure_id"],
      transaction,
    });
    if (assignee?.internal_structure_id) return assignee.internal_structure_id;
  }
  return submitter?.internal_structure_id || null;
}

/** Active users in one department who hold the approve permission. */
async function loadDepartmentApprovers(departmentId, transaction = null) {
  const members = await User.findAll({
    where: { internal_structure_id: departmentId, is_active: true },
    attributes: ["user_id"],
    transaction,
  });
  if (!members.length) return [];
  const enriched = await loadUsersWithEffectivePermissions(
    members.map((m) => m.user_id),
    transaction
  );
  return enriched.filter(userCanApprovePermission);
}

async function collectDepartmentSubtreeIds(rootDeptId, transaction = null) {
  const result = new Set();
  if (!rootDeptId) return result;
  const allDepts = await InternalStructure.findAll({
    attributes: ["internal_structure_id", "parent_id"],
    transaction,
  });
  const childrenByParent = new Map();
  for (const d of allDepts) {
    if (!d.parent_id) continue;
    if (!childrenByParent.has(d.parent_id)) childrenByParent.set(d.parent_id, []);
    childrenByParent.get(d.parent_id).push(d.internal_structure_id);
  }
  const queue = [rootDeptId];
  while (queue.length > 0) {
    const curr = queue.shift();
    if (result.has(curr)) continue;
    result.add(curr);
    for (const childId of childrenByParent.get(curr) || []) {
      if (!result.has(childId)) queue.push(childId);
    }
  }
  return result;
}

/**
 * Walk up from `departmentId` to the top of the organogram.
 * Returns { departmentId, approvers } for the nearest department with approvers,
 * or null when nobody in the chain can approve.
 */
async function resolveApprovalGate(departmentId, transaction = null) {
  const visited = new Set();
  let currentId = departmentId;
  while (currentId && !visited.has(currentId)) {
    visited.add(currentId);
    const approvers = await loadDepartmentApprovers(currentId, transaction);
    if (approvers.length) {
      return { departmentId: currentId, approvers };
    }
    const dept = await InternalStructure.findByPk(currentId, {
      attributes: ["internal_structure_id", "parent_id"],
      transaction,
    });
    currentId = dept?.parent_id || null;
  }
  return null;
}

async function recordReview(report, action, actorId, comment = null, transaction = null) {
  return ShortTermReportReview.create(
    {
      report_id: report.report_id,
      action,
      actor_id: actorId || null,
      approver_structure_id: report.approver_structure_id || null,
      comment: comment || null,
      created_at: new Date(),
    },
    { transaction }
  );
}

function approvalsLink() {
  return "/short-term-plan/approvals";
}

/**
 * Called after a report is created or updated. Routes it through the gate:
 * pending for the gate's approvers, or approved automatically when there is none.
 */
async function applyGateOnSubmit({ report, assignment, kpi, submitter, io = null, transaction = null }) {
  const reporterDeptId = await resolveReporterDepartmentId(assignment, submitter, transaction);
  const gate = reporterDeptId ? await resolveApprovalGate(reporterDeptId, transaction) : null;
  const actorId = submitter?.user_id || null;

  if (!gate) {
    await report.update(
      {
        review_status: REVIEW_STATUS.APPROVED,
        approver_structure_id: null,
        reviewed_by: null,
        reviewed_at: new Date(),
        review_comment: null,
      },
      { transaction }
    );
    await recordReview(report, "auto_approved", actorId, "No approver in the department hierarchy.", transaction);
    return { status: REVIEW_STATUS.APPROVED, gate: null };
  }

  await report.update(
    {
      review_status: REVIEW_STATUS.PENDING,
      approver_structure_id: gate.departmentId,
      reviewed_by: null,
      reviewed_at: null,
      review_comment: null,
    },
    { transaction }
  );
  await recordReview(report, "submitted", actorId, null, transaction);

  try {
    await sendNotification(
      gate.approvers.map((u) => ({ user_id: u.user_id })),
      {
        category: "plans",
        notification_type: "short_term_report_submitted",
        title: "Short-term report awaiting approval",
        message: `${submitter?.full_name || "A reporter"} submitted "${kpi?.title || "a KPI"}" for ${report.period_label}. Review and approve or reject.`,
        related_entity_type: "short_term_period_report",
        related_entity_id: report.report_id,
        link_path: approvalsLink(),
        icon_variant: "clipboard-check",
        priority: "normal",
        metadata: { report_id: report.report_id, short_term_kpi_id: report.short_term_kpi_id },
      },
      io
    );
  } catch (err) {
    console.error("Short-term approval notification failed:", err.message);
  }

  return { status: REVIEW_STATUS.PENDING, gate: { department_id: gate.departmentId, approver_count: gate.approvers.length } };
}

/** Super Admin, or an approver who belongs to the report's gate department. */
function canUserReviewReport(user, report, req = null) {
  if (req ? isSuperAdminActor(req) : isSuperAdminActor({ user })) return true;
  if (!userCanApprovePermission(user)) return false;
  return Boolean(report.approver_structure_id) && user.internal_structure_id === report.approver_structure_id;
}

async function loadReportForReview(reportId) {
  const report = await ShortTermPeriodReport.findByPk(reportId, {
    include: [
      { model: ShortTermKpi, as: "kpi", attributes: ["short_term_kpi_id", "title", "code", "unit"] },
      { model: User, as: "submittedByUser", attributes: ["user_id", "full_name", "email"] },
    ],
  });
  if (!report) throw Object.assign(new Error("Report not found"), { status: 404 });
  return report;
}

async function reviewReport(reportId, decision, { user, req = null, comment = null, io = null }) {
  const report = await loadReportForReview(reportId);

  if (report.review_status !== REVIEW_STATUS.PENDING) {
    throw Object.assign(new Error("Only reports awaiting approval can be reviewed."), { status: 409 });
  }
  if (!canUserReviewReport(user, report, req)) {
    throw Object.assign(new Error("You are not an approver for this report's department."), { status: 403 });
  }
  const currentGateId = report.approver_structure_id || null;
  const trimmed = comment ? String(comment).trim() : "";
  if (decision === REVIEW_STATUS.REJECTED && !trimmed) {
    throw Object.assign(new Error("A comment is required when rejecting a report."), { status: 400 });
  }

  if (decision === REVIEW_STATUS.APPROVED) {
    const currentGateDept = currentGateId
      ? await InternalStructure.findByPk(currentGateId, {
          attributes: ["internal_structure_id", "parent_id", "name"],
        })
      : null;
    const nextGate = currentGateDept?.parent_id
      ? await resolveApprovalGate(currentGateDept.parent_id)
      : null;

    if (nextGate) {
      // Intermediate layer approval: log this layer's approval and cascade up to nextGate
      await recordReview(report, "approved_layer", user.user_id, trimmed || null);
      await report.update({
        review_status: REVIEW_STATUS.PENDING,
        approver_structure_id: nextGate.departmentId,
        reviewed_by: user.user_id,
        reviewed_at: new Date(),
        review_comment: trimmed || null,
      });

      try {
        await sendNotification(
          nextGate.approvers.map((u) => ({ user_id: u.user_id })),
          {
            category: "plans",
            notification_type: "short_term_report_submitted",
            title: "Short-term report awaiting next-level approval",
            message: `${user.full_name || "A department approver"} (${currentGateDept?.name || "Lower layer"}) approved "${report.kpi?.title || "a KPI"}" for ${report.period_label}. Please review for final approval.`,
            related_entity_type: "short_term_period_report",
            related_entity_id: report.report_id,
            link_path: approvalsLink(),
            icon_variant: "clipboard-check",
            priority: "normal",
            metadata: { report_id: report.report_id, short_term_kpi_id: report.short_term_kpi_id },
          },
          io
        );
      } catch (err) {
        console.error("Short-term next-layer notification failed:", err.message);
      }

      return report;
    }
  }

  await recordReview(
    report,
    decision === REVIEW_STATUS.APPROVED ? "approved" : "rejected",
    user.user_id,
    trimmed || null
  );
  await report.update({
    review_status: decision,
    reviewed_by: user.user_id,
    reviewed_at: new Date(),
    review_comment: trimmed || null,
  });

  if (report.submitted_by) {
    try {
      const approved = decision === REVIEW_STATUS.APPROVED;
      await sendNotification(
        [{ user_id: report.submitted_by }],
        {
          category: "plans",
          notification_type: approved ? "short_term_report_approved" : "short_term_report_rejected",
          title: approved ? "Short-term report approved" : "Short-term report returned",
          message: approved
            ? `Your report on "${report.kpi?.title || "a KPI"}" for ${report.period_label} was approved.`
            : `Your report on "${report.kpi?.title || "a KPI"}" for ${report.period_label} was returned: ${trimmed}`,
          related_entity_type: "short_term_period_report",
          related_entity_id: report.report_id,
          link_path: `/short-term-plan/kpis/${report.short_term_kpi_id}`,
          icon_variant: approved ? "check-circle" : "alert-circle",
          priority: approved ? "normal" : "high",
          metadata: { report_id: report.report_id, short_term_kpi_id: report.short_term_kpi_id },
        },
        io
      );
    } catch (err) {
      console.error("Short-term review notification failed:", err.message);
    }
  }

  return report;
}

/**
 * Reports for the current user to review (or already reviewed by their gate).
 * status: pending_approval (default) | approved | rejected | all
 */
async function listApprovals(user, req, filters = {}) {
  const superAdmin = isSuperAdminActor(req);
  const isApprover = userCanApprovePermission(user);
  if (!superAdmin && (!isApprover || !user.internal_structure_id)) {
    return { can_approve: false, reports: [], counts: { pending_approval: 0 } };
  }

  const status = filters.status || REVIEW_STATUS.PENDING;
  const where = {};
  if (status !== "all") where.review_status = status;
  if (!superAdmin) where.approver_structure_id = user.internal_structure_id;
  else where.approver_structure_id = { [Op.ne]: null };

  const reports = await ShortTermPeriodReport.findAll({
    where,
    order: [["submitted_at", "ASC"]],
    limit: 500,
    include: [
      {
        model: ShortTermKpi,
        as: "kpi",
        attributes: ["short_term_kpi_id", "title", "code", "unit", "short_term_plan_id"],
        include: [{ model: ShortTermPlan, as: "plan", attributes: ["short_term_plan_id", "title"] }],
      },
      {
        model: ShortTermKpiAssignment,
        as: "assignment",
        attributes: ["assignment_id", "assignee_label", "internal_structure_id", "government_structure_id"],
        include: [
          { model: InternalStructure, as: "department", attributes: ["internal_structure_id", "name"] },
          { model: GovernmentStructure, as: "sector", attributes: ["government_structure_id", "name"] },
        ],
      },
      { model: User, as: "submittedByUser", attributes: ["user_id", "full_name", "email"] },
      { model: User, as: "reviewedByUser", attributes: ["user_id", "full_name"] },
      { model: InternalStructure, as: "approverDepartment", attributes: ["internal_structure_id", "name"] },
      {
        model: ShortTermReportReview,
        as: "reviews",
        separate: true,
        order: [["created_at", "ASC"]],
        include: [
          { model: User, as: "actor", attributes: ["user_id", "full_name"] },
          { model: InternalStructure, as: "approverDepartment", attributes: ["internal_structure_id", "name"] },
        ],
      },
    ],
  });

  const pendingWhere = { review_status: REVIEW_STATUS.PENDING };
  if (!superAdmin) pendingWhere.approver_structure_id = user.internal_structure_id;
  else pendingWhere.approver_structure_id = { [Op.ne]: null };
  const pendingCount = await ShortTermPeriodReport.count({ where: pendingWhere });

  return { can_approve: true, reports, counts: { pending_approval: pendingCount } };
}

async function getReportHistory(reportId) {
  return ShortTermReportReview.findAll({
    where: { report_id: reportId },
    order: [["created_at", "ASC"]],
    include: [
      { model: User, as: "actor", attributes: ["user_id", "full_name"] },
      { model: InternalStructure, as: "approverDepartment", attributes: ["internal_structure_id", "name"] },
    ],
  });
}

module.exports = {
  APPROVE_KEY,
  REVIEW_STATUS,
  isReportCountable,
  collectDepartmentSubtreeIds,
  resolveApprovalGate,
  resolveReporterDepartmentId,
  applyGateOnSubmit,
  reviewReport,
  listApprovals,
  getReportHistory,
  canUserReviewReport,
};

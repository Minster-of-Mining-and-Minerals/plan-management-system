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
const VALIDATE_KEY = "short_term_plan:validate";

const REVIEW_STATUS = Object.freeze({
  PENDING: "pending_approval",
  PENDING_VALIDATION: "pending_validation",
  APPROVED: "approved",
  REJECTED: "rejected",
});

const { isReportCountable } = require("../utils/shortTermPlanPeriodUtils");

function userCanApprovePermission(user) {
  return userHasPermission(user, APPROVE_KEY);
}

function userCanValidatePermission(user) {
  return userHasPermission(user, VALIDATE_KEY);
}

/**
 * The department a report belongs to:
 * 1. If the submitter's department is one of the assignment's departments or a
 *    descendant of one, use the submitter's department so the gate walks up from
 *    child -> parent.
 * 2. Otherwise fall back to the assignment's department, assigned user's
 *    department, or submitter's department.
 */
async function resolveReporterDepartmentId(assignment, submitter, transaction = null, previousSubmitterId = null) {
  const deptIds = [
    assignment?.internal_structure_id,
    ...(Array.isArray(assignment?.internal_structure_ids) ? assignment.internal_structure_ids : []),
  ].filter(Boolean);

  if (submitter?.internal_structure_id) {
    if (deptIds.length === 0 || deptIds.includes(submitter.internal_structure_id)) {
      return submitter.internal_structure_id;
    }
    for (const parentDeptId of deptIds) {
      const subtree = await collectDepartmentSubtreeIds(parentDeptId, transaction);
      if (subtree.has(submitter.internal_structure_id)) {
        return submitter.internal_structure_id;
      }
    }
  }

  // If updated by an admin or parent-level user outside the assigned subtree,
  // preserve the original leaf reporter's department if available.
  if (previousSubmitterId && previousSubmitterId !== submitter?.user_id) {
    const prevUser = await User.findByPk(previousSubmitterId, {
      attributes: ["user_id", "internal_structure_id"],
      transaction,
    });
    if (prevUser?.internal_structure_id) {
      if (deptIds.length === 0 || deptIds.includes(prevUser.internal_structure_id)) {
        return prevUser.internal_structure_id;
      }
      for (const parentDeptId of deptIds) {
        const subtree = await collectDepartmentSubtreeIds(parentDeptId, transaction);
        if (subtree.has(prevUser.internal_structure_id)) {
          return prevUser.internal_structure_id;
        }
      }
    }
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

/**
 * Resolve the sector (government_structure_id) a report belongs to.
 */
async function resolveSectorIdForReport(assignment, submitter, kpi = null, transaction = null) {
  if (assignment?.government_structure_id) return assignment.government_structure_id;
  if (assignment?.internal_structure_id) {
    const dept = await InternalStructure.findByPk(assignment.internal_structure_id, {
      attributes: ["government_structure_id"],
      transaction,
    });
    if (dept?.government_structure_id) return dept.government_structure_id;
  }
  if (kpi?.plan?.government_structure_id) return kpi.plan.government_structure_id;
  if (kpi?.short_term_plan_id) {
    const plan = await ShortTermPlan.findByPk(kpi.short_term_plan_id, {
      attributes: ["government_structure_id"],
      transaction,
    });
    if (plan?.government_structure_id) return plan.government_structure_id;
  }
  if (submitter?.government_structure_id) return submitter.government_structure_id;
  if (submitter?.internal_structure_id) {
    const dept = await InternalStructure.findByPk(submitter.internal_structure_id, {
      attributes: ["government_structure_id"],
      transaction,
    });
    if (dept?.government_structure_id) return dept.government_structure_id;
  }
  return null;
}

/**
 * Active users in a sector (at any department depth or branch, or sector-level)
 * who hold the `short_term_plan:validate` permission.
 */
async function loadSectorValidators(sectorId, transaction = null) {
  if (!sectorId) return [];
  const sectorDepts = await InternalStructure.findAll({
    where: { government_structure_id: sectorId },
    attributes: ["internal_structure_id"],
    transaction,
  });
  const deptIds = sectorDepts.map((d) => d.internal_structure_id).filter(Boolean);
  const orConditions = [{ government_structure_id: sectorId }];
  if (deptIds.length > 0) {
    orConditions.push({ internal_structure_id: { [Op.in]: deptIds } });
  }
  const members = await User.findAll({
    where: {
      is_active: true,
      [Op.or]: orConditions,
    },
    attributes: ["user_id"],
    transaction,
  });
  if (!members.length) return [];
  const enriched = await loadUsersWithEffectivePermissions(
    members.map((m) => m.user_id),
    transaction
  );
  return enriched.filter(userCanValidatePermission);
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
 * Walk up from `departmentId` to the top of the organogram within the sector.
 * Returns { departmentId, approvers } for the nearest department with approvers,
 * or null when nobody in the chain can approve.
 */
async function resolveApprovalGate(departmentId, transaction = null, expectedSectorId = null) {
  const visited = new Set();
  let currentId = departmentId;
  while (currentId && !visited.has(currentId)) {
    visited.add(currentId);
    const dept = await InternalStructure.findByPk(currentId, {
      attributes: ["internal_structure_id", "parent_id", "government_structure_id"],
      transaction,
    });
    if (!dept) break;
    if (expectedSectorId && dept.government_structure_id && dept.government_structure_id !== expectedSectorId) {
      break;
    }
    const approvers = await loadDepartmentApprovers(currentId, transaction);
    if (approvers.length) {
      return { departmentId: currentId, approvers };
    }
    currentId = dept.parent_id || null;
  }
  return null;
}

async function recordReview(report, action, actorId, comment = null, transaction = null, structureIdOverride = undefined) {
  return ShortTermReportReview.create(
    {
      report_id: report.report_id,
      action,
      actor_id: actorId || null,
      approver_structure_id:
        structureIdOverride !== undefined ? structureIdOverride : report.approver_structure_id || null,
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
 * pending for the gate's approvers, pending validation if no approver exists
 * in the hierarchy but a sector validator exists, or approved automatically
 * when neither exists.
 */
async function applyGateOnSubmit({ report, assignment, kpi, submitter, previousSubmitterId = null, io = null, transaction = null }) {
  const sectorId = await resolveSectorIdForReport(assignment, submitter, kpi, transaction);
  const reporterDeptId = await resolveReporterDepartmentId(assignment, submitter, transaction, previousSubmitterId);
  let gate = reporterDeptId ? await resolveApprovalGate(reporterDeptId, transaction, sectorId) : null;
  if (!gate && !reporterDeptId && sectorId) {
    // Sector-level assignment without a department: check top-level departments in the sector organogram
    const topDepts = await InternalStructure.findAll({
      where: { government_structure_id: sectorId, parent_id: { [Op.is]: null } },
      attributes: ["internal_structure_id"],
      transaction,
    });
    for (const td of topDepts) {
      const approvers = await loadDepartmentApprovers(td.internal_structure_id, transaction);
      if (approvers.length > 0) {
        gate = { departmentId: td.internal_structure_id, approvers };
        break;
      }
    }
  }
  const actorId = submitter?.user_id || null;

  if (!gate) {
    const validators = sectorId ? await loadSectorValidators(sectorId, transaction) : [];

    if (validators.length > 0) {
      await report.update(
        {
          review_status: REVIEW_STATUS.PENDING_VALIDATION,
          approver_structure_id: null,
          reviewed_by: null,
          reviewed_at: null,
          validated_by: null,
          validated_at: null,
          review_comment: null,
        },
        { transaction }
      );
      await recordReview(report, "submitted", actorId, null, transaction, null);

      try {
        await sendNotification(
          validators.map((u) => ({ user_id: u.user_id })),
          {
            category: "plans",
            notification_type: "short_term_report_submitted",
            title: "Short-term report awaiting validation",
            message: `${submitter?.full_name || "A reporter"} submitted "${kpi?.title || "a KPI"}" for ${report.period_label}. Review, approve and validate or return.`,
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
        console.error("Short-term validation notification failed:", err.message);
      }

      return { status: REVIEW_STATUS.PENDING_VALIDATION, gate: null, validator_count: validators.length };
    }

    await report.update(
      {
        review_status: REVIEW_STATUS.APPROVED,
        approver_structure_id: null,
        reviewed_by: null,
        reviewed_at: new Date(),
        validated_by: null,
        validated_at: null,
        review_comment: null,
        has_approved_snapshot: true,
        approved_submission_type: report.submission_type,
        approved_reported_actual: report.reported_actual,
        approved_achievement_percent: report.achievement_percent,
      },
      { transaction }
    );
    await recordReview(report, "auto_approved", actorId, "No approver or validator in the hierarchy.", transaction);
    return { status: REVIEW_STATUS.APPROVED, gate: null };
  }

  await report.update(
    {
      review_status: REVIEW_STATUS.PENDING,
      approver_structure_id: gate.departmentId,
      reviewed_by: null,
      reviewed_at: null,
      validated_by: null,
      validated_at: null,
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

/**
 * Only an approver who holds `short_term_plan:approve` AND belongs to the
 * report's gate department in the sector organogram may approve/reject it.
 * System Administrators outside the sector organogram are NOT permitted.
 */
async function canUserReviewReport(user, report) {
  if (!user || !userCanApprovePermission(user)) return false;
  if (!report.approver_structure_id || !user.internal_structure_id) return false;
  if (user.internal_structure_id !== report.approver_structure_id) return false;

  const reportSectorId = await resolveSectorIdForReport(report.assignment, report.submittedByUser, report.kpi);
  if (reportSectorId) {
    const gateDept = await InternalStructure.findByPk(report.approver_structure_id, {
      attributes: ["government_structure_id"],
    });
    if (gateDept?.government_structure_id && gateDept.government_structure_id !== reportSectorId) {
      return false;
    }
  }
  return true;
}

/** Only a validator in the report's sector organogram (with `short_term_plan:validate`) may validate. */
async function canUserValidateReport(user, report) {
  if (!user || !userCanValidatePermission(user)) return false;
  const reportSectorId = await resolveSectorIdForReport(report.assignment, report.submittedByUser, report.kpi);
  if (!reportSectorId) return false;
  const userSectorId = user.government_structure_id || null;
  if (userSectorId && userSectorId === reportSectorId) return true;
  if (user.internal_structure_id) {
    const dept = await InternalStructure.findByPk(user.internal_structure_id, {
      attributes: ["government_structure_id"],
    });
    if (dept?.government_structure_id === reportSectorId) return true;
  }
  return false;
}

async function loadReportForReview(reportId) {
  const report = await ShortTermPeriodReport.findByPk(reportId, {
    include: [
      {
        model: ShortTermKpi,
        as: "kpi",
        attributes: ["short_term_kpi_id", "title", "code", "unit", "short_term_plan_id"],
        include: [{ model: ShortTermPlan, as: "plan", attributes: ["short_term_plan_id", "government_structure_id"] }],
      },
      {
        model: ShortTermKpiAssignment,
        as: "assignment",
        attributes: ["assignment_id", "government_structure_id", "internal_structure_id"],
      },
      { model: User, as: "submittedByUser", attributes: ["user_id", "full_name", "email", "government_structure_id", "internal_structure_id"] },
    ],
  });
  if (!report) throw Object.assign(new Error("Report not found"), { status: 404 });
  return report;
}

async function reviewReport(reportId, decision, { user, req = null, comment = null, io = null }) {
  const report = await loadReportForReview(reportId);
  const trimmed = comment ? String(comment).trim() : "";

  if (report.review_status === REVIEW_STATUS.PENDING_VALIDATION) {
    if (decision !== REVIEW_STATUS.REJECTED) {
      throw Object.assign(new Error("This report is awaiting validation."), { status: 409 });
    }
    if (!(await canUserValidateReport(user, report))) {
      throw Object.assign(new Error("You are not authorized to validate or return this report."), { status: 403 });
    }
    if (!trimmed) {
      throw Object.assign(new Error("A comment is required when rejecting a report."), { status: 400 });
    }
    await recordReview(report, "rejected", user.user_id, trimmed, null, user.internal_structure_id || null);
    await report.update({
      review_status: REVIEW_STATUS.REJECTED,
      reviewed_by: user.user_id,
      reviewed_at: new Date(),
      validated_by: null,
      validated_at: null,
      review_comment: trimmed,
    });

    if (report.submitted_by) {
      try {
        await sendNotification(
          [{ user_id: report.submitted_by }],
          {
            category: "plans",
            notification_type: "short_term_report_rejected",
            title: "Short-term report returned",
            message: `Your report on "${report.kpi?.title || "a KPI"}" for ${report.period_label} was returned during validation: ${trimmed}`,
            related_entity_type: "short_term_period_report",
            related_entity_id: report.report_id,
            link_path: `/short-term-plan/kpis/${report.short_term_kpi_id}`,
            icon_variant: "alert-circle",
            priority: "high",
            metadata: { report_id: report.report_id, short_term_kpi_id: report.short_term_kpi_id },
          },
          io
        );
      } catch (err) {
        console.error("Short-term validation rejection notification failed:", err.message);
      }
    }
    return report;
  }

  if (report.review_status !== REVIEW_STATUS.PENDING) {
    throw Object.assign(new Error("Only reports awaiting approval can be reviewed."), { status: 409 });
  }
  if (!(await canUserReviewReport(user, report))) {
    throw Object.assign(new Error("You are not an approver in this report's sector organogram."), { status: 403 });
  }
  const currentGateId = report.approver_structure_id || null;
  if (decision === REVIEW_STATUS.REJECTED && !trimmed) {
    throw Object.assign(new Error("A comment is required when rejecting a report."), { status: 400 });
  }

  if (decision === REVIEW_STATUS.APPROVED) {
    const currentGateDept = currentGateId
      ? await InternalStructure.findByPk(currentGateId, {
          attributes: ["internal_structure_id", "parent_id", "name"],
        })
      : null;
    const sectorIdForNext = await resolveSectorIdForReport(report.assignment, report.submittedByUser, report.kpi);
    const nextGate = currentGateDept?.parent_id
      ? await resolveApprovalGate(currentGateDept.parent_id, null, sectorIdForNext)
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
            message: `${user.full_name || "A department approver"} (${currentGateDept?.name || "Lower layer"}) approved "${report.kpi?.title || "a KPI"}" for ${report.period_label}. Please review for next-level approval.`,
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

    // Top approval layer approved — check if sector validators exist for final validation
    const sectorId = await resolveSectorIdForReport(report.assignment, report.submittedByUser, report.kpi);
    const validators = sectorId ? await loadSectorValidators(sectorId) : [];
    if (validators.length > 0) {
      await recordReview(report, "approved_layer", user.user_id, trimmed || null);
      await report.update({
        review_status: REVIEW_STATUS.PENDING_VALIDATION,
        approver_structure_id: null,
        reviewed_by: user.user_id,
        reviewed_at: new Date(),
        review_comment: trimmed || null,
      });

      try {
        await sendNotification(
          validators.map((u) => ({ user_id: u.user_id })),
          {
            category: "plans",
            notification_type: "short_term_report_submitted",
            title: "Short-term report awaiting final validation",
            message: `${user.full_name || "A department approver"} approved "${report.kpi?.title || "a KPI"}" for ${report.period_label}. Please validate to finalize.`,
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
        console.error("Short-term validation notification failed:", err.message);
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
    ...(decision === REVIEW_STATUS.APPROVED
      ? {
          has_approved_snapshot: true,
          approved_submission_type: report.submission_type,
          approved_reported_actual: report.reported_actual,
          approved_achievement_percent: report.achievement_percent,
        }
      : {}),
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
 * Validate a report currently in `pending_validation`.
 * Sets review_status to `approved` (countable), records `validated_by` and `validated_at`,
 * and logs a `validated` review entry.
 */
async function validateReport(reportId, { user, req = null, comment = null, io = null }) {
  const report = await loadReportForReview(reportId);

  if (report.review_status !== REVIEW_STATUS.PENDING_VALIDATION) {
    throw Object.assign(new Error("Only reports awaiting validation can be validated."), { status: 409 });
  }
  if (!(await canUserValidateReport(user, report))) {
    throw Object.assign(new Error("You are not authorized to validate this report."), { status: 403 });
  }

  const trimmed = comment ? String(comment).trim() : "";
  const now = new Date();

  await recordReview(report, "validated", user.user_id, trimmed || null, null, user.internal_structure_id || null);
  await report.update({
    review_status: REVIEW_STATUS.APPROVED,
    validated_by: user.user_id,
    validated_at: now,
    reviewed_by: report.reviewed_by || user.user_id,
    reviewed_at: report.reviewed_at || now,
    review_comment: trimmed || report.review_comment || null,
    has_approved_snapshot: true,
    approved_submission_type: report.submission_type,
    approved_reported_actual: report.reported_actual,
    approved_achievement_percent: report.achievement_percent,
  });

  if (report.submitted_by) {
    try {
      await sendNotification(
        [{ user_id: report.submitted_by }],
        {
          category: "plans",
          notification_type: "short_term_report_approved",
          title: "Short-term report validated",
          message: `Your report on "${report.kpi?.title || "a KPI"}" for ${report.period_label} was validated and now counts in dashboards.`,
          related_entity_type: "short_term_period_report",
          related_entity_id: report.report_id,
          link_path: `/short-term-plan/kpis/${report.short_term_kpi_id}`,
          icon_variant: "check-circle",
          priority: "normal",
          metadata: { report_id: report.report_id, short_term_kpi_id: report.short_term_kpi_id },
        },
        io
      );
    } catch (err) {
      console.error("Short-term validation notification failed:", err.message);
    }
  }

  return report;
}

/**
 * Reports for the current user to review/validate (or already reviewed/validated).
 * status: pending_approval (default, includes pending_validation for validators) | approved | rejected | all
 */
async function listApprovals(user, req, filters = {}) {
  const isApprover = userCanApprovePermission(user) && Boolean(user?.internal_structure_id);
  const isValidator = userCanValidatePermission(user);

  let userSectorId = user?.government_structure_id || null;
  if (!userSectorId && user?.internal_structure_id) {
    const dept = await InternalStructure.findByPk(user.internal_structure_id, {
      attributes: ["government_structure_id"],
    });
    userSectorId = dept?.government_structure_id || null;
  }

  const canValidateInSector = isValidator && Boolean(userSectorId);
  if (!isApprover && !canValidateInSector) {
    return {
      can_approve: false,
      can_validate: false,
      reports: [],
      counts: { pending_approval: 0, pending_validation: 0 },
    };
  }

  if (userSectorId) {
    await reconcilePendingReports({ sectorId: userSectorId }).catch((err) => {
      console.error("Short-term gate reconciliation on listApprovals failed:", err.message);
    });
  }

  const status = filters.status || REVIEW_STATUS.PENDING;
  const where = {};

  if (status === REVIEW_STATUS.PENDING || status === REVIEW_STATUS.PENDING_VALIDATION) {
    const orClauses = [];
    if (status === REVIEW_STATUS.PENDING && isApprover) {
      orClauses.push({ review_status: REVIEW_STATUS.PENDING, approver_structure_id: user.internal_structure_id });
    }
    if (canValidateInSector) {
      orClauses.push({ review_status: REVIEW_STATUS.PENDING_VALIDATION });
    }
    if (orClauses.length === 0) {
      return {
        can_approve: isApprover,
        can_validate: canValidateInSector,
        reports: [],
        counts: { pending_approval: 0, pending_validation: 0 },
      };
    }
    where[Op.or] = orClauses;
  } else {
    if (status !== "all") where.review_status = status;
    const scopeClauses = [];
    if (isApprover) {
      scopeClauses.push({ approver_structure_id: user.internal_structure_id });
    }
    if (canValidateInSector) {
      scopeClauses.push({ validated_by: user.user_id });
      scopeClauses.push({ reviewed_by: user.user_id });
      scopeClauses.push({ "$kpi.plan.government_structure_id$": userSectorId });
      scopeClauses.push({ "$assignment.government_structure_id$": userSectorId });
    }
    if (scopeClauses.length === 0) {
      return {
        can_approve: false,
        can_validate: canValidateInSector,
        reports: [],
        counts: { pending_approval: 0, pending_validation: 0 },
      };
    }
    where[Op.or] = scopeClauses;
  }

  const rawReports = await ShortTermPeriodReport.findAll({
    where,
    order: [["submitted_at", "ASC"]],
    limit: 500,
    include: [
      {
        model: ShortTermKpi,
        as: "kpi",
        attributes: ["short_term_kpi_id", "title", "code", "unit", "short_term_plan_id"],
        include: [{ model: ShortTermPlan, as: "plan", attributes: ["short_term_plan_id", "title", "government_structure_id"] }],
      },
      {
        model: ShortTermKpiAssignment,
        as: "assignment",
        attributes: ["assignment_id", "assignee_label", "internal_structure_id", "government_structure_id"],
        include: [
          { model: InternalStructure, as: "department", attributes: ["internal_structure_id", "name", "government_structure_id"] },
          { model: GovernmentStructure, as: "sector", attributes: ["government_structure_id", "name"] },
        ],
      },
      { model: User, as: "submittedByUser", attributes: ["user_id", "full_name", "email", "government_structure_id"] },
      { model: User, as: "reviewedByUser", attributes: ["user_id", "full_name"] },
      { model: User, as: "validatedByUser", attributes: ["user_id", "full_name"] },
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

  // Scope pending_validation rows strictly to the validator's own sector
  const reports = rawReports.filter((r) => {
    if (r.review_status !== REVIEW_STATUS.PENDING_VALIDATION) return true;
    const reportSectorId =
      r.assignment?.government_structure_id ||
      r.assignment?.department?.government_structure_id ||
      r.kpi?.plan?.government_structure_id ||
      r.submittedByUser?.government_structure_id ||
      null;
    return Boolean(userSectorId) && Boolean(reportSectorId) && reportSectorId === userSectorId;
  });

  let pendingApprovalCount = 0;
  if (isApprover) {
    pendingApprovalCount = await ShortTermPeriodReport.count({
      where: { review_status: REVIEW_STATUS.PENDING, approver_structure_id: user.internal_structure_id },
    });
  }

  let pendingValidationCount = 0;
  if (canValidateInSector) {
    const pvRows = await ShortTermPeriodReport.findAll({
      where: { review_status: REVIEW_STATUS.PENDING_VALIDATION },
      attributes: ["report_id"],
      include: [
        {
          model: ShortTermKpi,
          as: "kpi",
          attributes: ["short_term_kpi_id"],
          include: [{ model: ShortTermPlan, as: "plan", attributes: ["government_structure_id"] }],
        },
        {
          model: ShortTermKpiAssignment,
          as: "assignment",
          attributes: ["assignment_id", "government_structure_id"],
          include: [{ model: InternalStructure, as: "department", attributes: ["government_structure_id"] }],
        },
        { model: User, as: "submittedByUser", attributes: ["user_id", "government_structure_id"] },
      ],
    });
    pendingValidationCount = pvRows.filter((r) => {
      const reportSectorId =
        r.assignment?.government_structure_id ||
        r.assignment?.department?.government_structure_id ||
        r.kpi?.plan?.government_structure_id ||
        r.submittedByUser?.government_structure_id ||
        null;
      return Boolean(userSectorId) && Boolean(reportSectorId) && reportSectorId === userSectorId;
    }).length;
  }

  return {
    can_approve: isApprover,
    can_validate: canValidateInSector,
    reports,
    counts: {
      pending_approval: pendingApprovalCount + pendingValidationCount,
      pending_validation: pendingValidationCount,
    },
  };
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

/**
 * Reconciles ONLY pending reports (`pending_approval` and `pending_validation`)
 * when approvers/validators are removed, deactivated, or reassigned.
 * Never retroactively un-approves already `approved` reports.
 * By default (`autoApproveOrphaned = false`), does not auto-approve during
 * intermediate admin reconfigurations (e.g. removing validator before adding approver).
 */
async function reconcilePendingReports({ sectorId = null, io = null, autoApproveOrphaned = false } = {}) {
  const pendingReports = await ShortTermPeriodReport.findAll({
    where: {
      review_status: { [Op.in]: [REVIEW_STATUS.PENDING, REVIEW_STATUS.PENDING_VALIDATION] },
    },
    include: [
      {
        model: ShortTermKpi,
        as: "kpi",
        attributes: ["short_term_kpi_id", "title", "short_term_plan_id"],
        include: [{ model: ShortTermPlan, as: "plan", attributes: ["short_term_plan_id", "government_structure_id"] }],
      },
      {
        model: ShortTermKpiAssignment,
        as: "assignment",
        attributes: ["assignment_id", "government_structure_id", "internal_structure_id"],
      },
      {
        model: User,
        as: "submittedByUser",
        attributes: ["user_id", "full_name", "government_structure_id", "internal_structure_id"],
      },
    ],
  });

  if (!pendingReports.length) return { checked: 0, rerouted: 0, auto_approved: 0 };

  const deptApproversCache = new Map();
  const sectorValidatorsCache = new Map();

  const getCachedDeptApprovers = async (deptId) => {
    if (!deptId) return [];
    if (!deptApproversCache.has(deptId)) {
      deptApproversCache.set(deptId, await loadDepartmentApprovers(deptId));
    }
    return deptApproversCache.get(deptId);
  };

  const getCachedSectorValidators = async (secId) => {
    if (!secId) return [];
    if (!sectorValidatorsCache.has(secId)) {
      sectorValidatorsCache.set(secId, await loadSectorValidators(secId));
    }
    return sectorValidatorsCache.get(secId);
  };

  let rerouted = 0;
  let autoApproved = 0;
  let checked = 0;

  for (const report of pendingReports) {
    const reportSectorId = await resolveSectorIdForReport(report.assignment, report.submittedByUser, report.kpi);
    if (sectorId && reportSectorId !== sectorId) continue;
    checked += 1;

    if (report.review_status === REVIEW_STATUS.PENDING) {
      const currentGateId = report.approver_structure_id || null;
      const currentApprovers = currentGateId ? await getCachedDeptApprovers(currentGateId) : [];

      // If no layer has approved yet, check if a nearer (or newly added) gate exists from reporter's dept
      if (!report.reviewed_by) {
        const reporterDeptId = await resolveReporterDepartmentId(report.assignment, report.submittedByUser);
        const nearestGate = reporterDeptId
          ? await resolveApprovalGate(reporterDeptId, null, reportSectorId)
          : null;
        if (nearestGate && nearestGate.approvers.length > 0 && nearestGate.departmentId !== currentGateId) {
          await recordReview(
            report,
            "rerouted",
            null,
            "Gate reconciled to nearest active approver department in organogram.",
            null,
            nearestGate.departmentId
          );
          await report.update({
            review_status: REVIEW_STATUS.PENDING,
            approver_structure_id: nearestGate.departmentId,
          });
          rerouted += 1;
          continue;
        }
      }

      if (currentApprovers.length > 0) {
        continue;
      }

      // Current gate department lost its approvers: walk up parent chain
      let nextGate = null;
      if (currentGateId) {
        const currentDept = await InternalStructure.findByPk(currentGateId, {
          attributes: ["internal_structure_id", "parent_id"],
        });
        if (currentDept?.parent_id) {
          nextGate = await resolveApprovalGate(currentDept.parent_id, null, reportSectorId);
        }
      } else {
        const reporterDeptId = await resolveReporterDepartmentId(report.assignment, report.submittedByUser);
        if (reporterDeptId) {
          nextGate = await resolveApprovalGate(reporterDeptId, null, reportSectorId);
        }
      }

      if (nextGate && nextGate.approvers.length > 0) {
        await recordReview(
          report,
          "rerouted",
          null,
          "Previous gate department has no active approvers; automatically escalated to parent approver department.",
          null,
          nextGate.departmentId
        );
        await report.update({
          review_status: REVIEW_STATUS.PENDING,
          approver_structure_id: nextGate.departmentId,
        });
        rerouted += 1;

        try {
          await sendNotification(
            nextGate.approvers.map((u) => ({ user_id: u.user_id })),
            {
              category: "plans",
              notification_type: "short_term_report_submitted",
              title: "Short-term report escalated for approval",
              message: `"${report.kpi?.title || "A KPI"}" (${report.period_label}) was automatically escalated to your department for approval.`,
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
          console.error("Short-term escalation notification failed:", err.message);
        }
        continue;
      }

      // No parent approver left in chain; check sector validators
      const validators = reportSectorId ? await getCachedSectorValidators(reportSectorId) : [];
      if (validators.length > 0) {
        await recordReview(
          report,
          "rerouted",
          null,
          "No active approvers remain in department chain; moved to sector validation.",
          null,
          null
        );
        await report.update({
          review_status: REVIEW_STATUS.PENDING_VALIDATION,
          approver_structure_id: null,
        });
        rerouted += 1;

        if (validators.length > 0) {
          try {
            await sendNotification(
              validators.map((u) => ({ user_id: u.user_id })),
              {
                category: "plans",
                notification_type: "short_term_report_submitted",
                title: "Short-term report awaiting validation",
                message: `"${report.kpi?.title || "A KPI"}" (${report.period_label}) was moved to sector validation.`,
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
            console.error("Short-term validation reroute notification failed:", err.message);
          }
        }
        continue;
      }

      // Neither approvers nor sector validators remain -> finalize as approved
      await recordReview(
        report,
        "auto_approved",
        null,
        "Auto-approved after gate reconciliation (no active approvers or sector validators remain).",
        null,
        null
      );
      await report.update({
        review_status: REVIEW_STATUS.APPROVED,
        approver_structure_id: null,
        reviewed_at: report.reviewed_at || new Date(),
        has_approved_snapshot: true,
        approved_submission_type: report.submission_type,
        approved_reported_actual: report.reported_actual,
        approved_achievement_percent: report.achievement_percent,
      });
      autoApproved += 1;
    } else if (report.review_status === REVIEW_STATUS.PENDING_VALIDATION) {
      // If no department has approved this report yet, check if an approver now exists in the chain
      if (!report.reviewed_by) {
        const reporterDeptId = await resolveReporterDepartmentId(report.assignment, report.submittedByUser);
        const gate = reporterDeptId ? await resolveApprovalGate(reporterDeptId, null, reportSectorId) : null;
        if (gate && gate.approvers.length > 0) {
          await recordReview(
            report,
            "rerouted",
            null,
            "Active approver detected in department chain; routed from validation to department approval.",
            null,
            gate.departmentId
          );
          await report.update({
            review_status: REVIEW_STATUS.PENDING,
            approver_structure_id: gate.departmentId,
          });
          rerouted += 1;

          try {
            await sendNotification(
              gate.approvers.map((u) => ({ user_id: u.user_id })),
              {
                category: "plans",
                notification_type: "short_term_report_submitted",
                title: "Short-term report awaiting approval",
                message: `"${report.kpi?.title || "A KPI"}" (${report.period_label}) was routed to your department for approval.`,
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
            console.error("Short-term approval reroute notification failed:", err.message);
          }
          continue;
        }
      }

      const validators = reportSectorId ? await getCachedSectorValidators(reportSectorId) : [];
      if (validators.length === 0) {
        await recordReview(
          report,
          "auto_approved",
          null,
          "Auto-approved after gate reconciliation (no active sector validators remain).",
          null,
          null
        );
        await report.update({
          review_status: REVIEW_STATUS.APPROVED,
          approver_structure_id: null,
          reviewed_at: report.reviewed_at || new Date(),
          has_approved_snapshot: true,
          approved_submission_type: report.submission_type,
          approved_reported_actual: report.reported_actual,
          approved_achievement_percent: report.achievement_percent,
        });
        autoApproved += 1;
      }
    }
  }

  return { checked, rerouted, auto_approved: autoApproved };
}

module.exports = {
  APPROVE_KEY,
  VALIDATE_KEY,
  REVIEW_STATUS,
  isReportCountable,
  collectDepartmentSubtreeIds,
  resolveApprovalGate,
  resolveReporterDepartmentId,
  resolveSectorIdForReport,
  loadDepartmentApprovers,
  loadSectorValidators,
  applyGateOnSubmit,
  reviewReport,
  validateReport,
  listApprovals,
  getReportHistory,
  reconcilePendingReports,
  canUserReviewReport,
  canUserValidateReport,
};

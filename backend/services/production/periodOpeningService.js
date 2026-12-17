"use strict";

const { Op } = require("sequelize");
const {
  CompanyProductionAssignment,
  ProductionReportingFrequency,
  ProductionPeriodOpening,
  User,
} = require("../../models");
const {
  getBusinessToday,
  resolveReportingPeriodForDate,
  resolveEffectiveCompanyPhaseConfig,
} = require("./productionPeriodAccessService");

const MAX_OPEN_DAYS = 90;

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function addDays(dateStr, days) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

async function loadAssignment(assignmentId, companyScope) {
  const assignment = await CompanyProductionAssignment.findByPk(assignmentId, {
    include: [{ model: ProductionReportingFrequency, as: "reportingFrequency" }],
  });
  if (!assignment) throw httpError(404, "Assignment not found.");
  if (companyScope && assignment.company_id !== companyScope) {
    throw httpError(403, "This assignment belongs to another company.");
  }
  return assignment;
}

async function listOpenings(assignmentId, companyScope) {
  await loadAssignment(assignmentId, companyScope);
  const today = getBusinessToday();
  const rows = await ProductionPeriodOpening.findAll({
    where: { assignment_id: assignmentId },
    include: [
      { model: User, as: "openedByUser", attributes: ["user_id", "full_name", "email"] },
      { model: User, as: "revokedByUser", attributes: ["user_id", "full_name", "email"] },
    ],
    order: [["created_at", "DESC"]],
  });
  return rows.map((r) => {
    const j = r.toJSON();
    j.is_active = !j.revoked_at && (!j.open_until || today <= j.open_until);
    return j;
  });
}

/**
 * Open one past reporting period for back reporting until `open_until`.
 * The period must be a real reporting period of the assignment whose normal
 * reporting window (including grace) has already closed.
 */
async function openPeriod(assignmentId, data, user, companyScope) {
  const assignment = await loadAssignment(assignmentId, companyScope);
  if (!assignment.is_active) throw httpError(400, "The assignment is inactive.");

  const today = getBusinessToday();
  const startDate = String(data.period_start_date || "").slice(0, 10);
  if (!startDate) throw httpError(400, "period_start_date is required.");

  let period = resolveReportingPeriodForDate(assignment, startDate, today);
  const isDaily = String(assignment.reportingFrequency?.code || "daily").toLowerCase() === "daily";
  if (isDaily && data.period_end_date) {
    // Daily reporting: a range of days (e.g. a whole month) can be opened at once
    const endDate = String(data.period_end_date).slice(0, 10);
    const from = assignment.effective_from;
    const to = assignment.effective_to || endDate;
    if (endDate < startDate) throw httpError(400, "The period end cannot be before its start.");
    if ((from && startDate < from) || endDate > to) {
      throw httpError(400, "The selected days are outside the assignment schedule.");
    }
    period = { start: startDate, end: endDate, label: data.period_label || `${startDate} ~ ${endDate}` };
  }
  if (!period || period.start !== startDate) {
    throw httpError(400, "The selected date is not the start of a reporting period of this assignment.");
  }

  const phase = resolveEffectiveCompanyPhaseConfig(assignment.reportingFrequency, assignment);
  const closeDate = phase.allowGracePeriod ? addDays(period.end, phase.closeDaysAfter) : period.end;
  if (today <= closeDate) {
    throw httpError(400, `This period is still in its normal reporting window (closes ${closeDate}).`);
  }

  const reason = String(data.reason || "").trim();
  if (!reason) throw httpError(400, "A reason for opening this period is required.");

  const openUntil = String(data.open_until || addDays(today, 7)).slice(0, 10);
  if (openUntil < today) throw httpError(400, "The open-until date cannot be in the past.");
  if (openUntil > addDays(today, MAX_OPEN_DAYS)) {
    throw httpError(400, `A period can be opened for at most ${MAX_OPEN_DAYS} days.`);
  }

  const existing = await ProductionPeriodOpening.findOne({
    where: {
      assignment_id: assignmentId,
      period_start_date: period.start,
      revoked_at: null,
      open_until: { [Op.gte]: today },
    },
  });
  if (existing) {
    await existing.update({ open_until: openUntil, reason, opened_by: user?.user_id || existing.opened_by });
    return existing;
  }

  return ProductionPeriodOpening.create({
    assignment_id: assignmentId,
    period_start_date: period.start,
    period_end_date: period.end,
    period_label: period.label,
    open_until: openUntil,
    reason,
    opened_by: user?.user_id || null,
  });
}

async function closeOpening(assignmentId, openingId, user, companyScope) {
  await loadAssignment(assignmentId, companyScope);
  const opening = await ProductionPeriodOpening.findOne({ where: { opening_id: openingId, assignment_id: assignmentId } });
  if (!opening) throw httpError(404, "Opening not found.");
  if (!opening.revoked_at) {
    await opening.update({ revoked_at: new Date(), revoked_by: user?.user_id || null });
  }
  return opening;
}

module.exports = { listOpenings, openPeriod, closeOpening };

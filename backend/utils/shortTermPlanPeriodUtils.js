"use strict";

const {
  normalizeCalendarSystem,
  generateCalendarPeriods,
  parseDateOnlyString,
  formatDateOnly,
  getCalendarDateParts,
  formatDateByCalendar,
  formatDateRangeByCalendar,
} = require("./calendarUtils");

const VALID_FREQUENCIES = ["monthly", "weekly", "daily"];
const VALID_EVALUATION_MODES = ["number", "percentage", "frequency"];

/**
 * Exact current canonical Gregorian date (YYYY-MM-DD) in Africa/Addis_Ababa (UTC+3).
 */
function getTodayDateInAddisAbaba(nowDate = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Addis_Ababa",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(nowDate);
  const y = parts.find((p) => p.type === "year")?.value;
  const m = parts.find((p) => p.type === "month")?.value;
  const d = parts.find((p) => p.type === "day")?.value;
  return `${y}-${m}-${d}`;
}

/**
 * Shift a canonical YYYY-MM-DD date string by deltaDays (can be negative or positive).
 */
function shiftCanonicalDate(dateStr, deltaDays = 0) {
  const parsed = parseDateOnlyString(dateStr);
  const delta = Number(deltaDays || 0);
  if (!parsed || !delta) return dateStr;
  const dt = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day + delta));
  return formatDateOnly(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/**
 * Compute calendar lock status for a short-term reporting division against today's date in Ethiopia,
 * applying configuration reporting_window_before_days, reporting_window_after_days, and allow_past_reporting.
 */
function computeDivisionLockStatus(division, todayGc = getTodayDateInAddisAbaba(), windowConfig = null) {
  if (!division?.start_date || !division?.end_date) {
    return { lock_status: "open", is_locked: false, lock_reason: null };
  }
  const cal = normalizeCalendarSystem(division.calendar_system || "EC", "EC");
  const beforeDays = Math.max(0, Number(windowConfig?.reporting_window_before_days ?? 0) || 0);
  const afterDays = Math.max(0, Number(windowConfig?.reporting_window_after_days ?? 0) || 0);
  const allowPast = Boolean(windowConfig?.allow_past_reporting);

  const effectiveOpenDate = shiftCanonicalDate(division.start_date, -beforeDays);
  const effectiveCloseDate = shiftCanonicalDate(division.end_date, afterDays);

  const openDisp = formatDateByCalendar(effectiveOpenDate, cal);
  const closeDisp = formatDateByCalendar(effectiveCloseDate, cal);

  if (todayGc < effectiveOpenDate) {
    return {
      lock_status: "upcoming",
      is_locked: true,
      lock_reason: `Locked — opens on ${openDisp} (${cal})`,
    };
  }
  if (!allowPast && todayGc > effectiveCloseDate) {
    return {
      lock_status: "closed",
      is_locked: true,
      lock_reason: `Locked — reporting window closed after ${closeDisp} (${cal})`,
    };
  }
  return {
    lock_status: "open",
    is_locked: false,
    lock_reason: null,
  };
}

function normalizeFrequency(freq) {
  const f = String(freq || "weekly").trim().toLowerCase();
  if (VALID_FREQUENCIES.includes(f)) return f;
  return "weekly";
}

function normalizeEvaluationMode(mode) {
  const m = String(mode || "number").trim().toLowerCase();
  if (VALID_EVALUATION_MODES.includes(m)) return m;
  return "number";
}

/**
 * Generate short-term divisions (monthly, weekly, or daily) between canonical GC startDate and endDate.
 * - monthly: 1 division per month in calendarSystem (EC or GC)
 * - weekly: 4 weekly divisions per month (mirroring the 100-day plan structure: Month -> Week 1..4)
 * - daily: daily divisions across the range, flagging end-of-week / end-of-month days as numeric target checkpoints
 */
function generateShortTermDivisions(startDateStr, endDateStr, frequency = "weekly", calendarSystem = "EC") {
  const cal = normalizeCalendarSystem(calendarSystem, "EC");
  const freq = normalizeFrequency(frequency);

  if (freq === "monthly") {
    return generateCalendarPeriods(startDateStr, endDateStr, "monthly", cal).map((p, idx) => ({
      period_index: idx + 1,
      period_label: p.period_label,
      parent_month_label: p.period_label,
      start_date: p.start_date,
      end_date: p.end_date,
      display_start_date: p.display_start_date,
      display_end_date: p.display_end_date,
      calendar_system: cal,
      is_numeric_checkpoint: true,
      recommended_submission_type: "actual_and_narrative",
    }));
  }

  if (freq === "weekly") {
    const months = generateCalendarPeriods(startDateStr, endDateStr, "monthly", cal);
    const weeks = [];
    let globalIdx = 1;

    for (const m of months) {
      const mStart = new Date(m.start_date + "T00:00:00Z");
      const mEnd = new Date(m.end_date + "T00:00:00Z");
      const totalDays = Math.max(1, Math.round((mEnd.getTime() - mStart.getTime()) / 86400000) + 1);
      // Pagume (5-6 days) stays as 1 week if <= 7 days, otherwise 4 weeks per month
      const weekCount = totalDays <= 7 ? 1 : 4;

      for (let w = 0; w < weekCount; w += 1) {
        const sOff = Math.round((w * totalDays) / weekCount);
        const eOff = w === weekCount - 1 ? totalDays - 1 : Math.round(((w + 1) * totalDays) / weekCount) - 1;
        const wStartDt = new Date(mStart.getTime() + sOff * 86400000);
        const wEndDt = new Date(mStart.getTime() + eOff * 86400000);
        const wStartStr = formatDateOnly(wStartDt.getUTCFullYear(), wStartDt.getUTCMonth() + 1, wStartDt.getUTCDate());
        const wEndStr = formatDateOnly(wEndDt.getUTCFullYear(), wEndDt.getUTCMonth() + 1, wEndDt.getUTCDate());
        const sParts = getCalendarDateParts(wStartStr, cal);
        const eParts = getCalendarDateParts(wEndStr, cal);

        const shortMonth = m.ethiopian_month_name || m.period_label.split(" ")[0];
        const label = weekCount === 1 ? `${shortMonth}` : `${shortMonth} - Week ${w + 1}`;

        weeks.push({
          period_index: globalIdx,
          period_label: label,
          parent_month_label: m.period_label,
          week_of_month: w + 1,
          start_date: wStartStr,
          end_date: wEndStr,
          display_start_date: sParts.dateStr,
          display_end_date: eParts.dateStr,
          calendar_system: cal,
          is_numeric_checkpoint: w === weekCount - 1,
          recommended_submission_type: "actual_and_narrative",
        });
        globalIdx += 1;
      }
    }
    return weeks;
  }

  // Daily divisions: intermediate days default to narrative_only unless a numeric target is assigned;
  // every 7th day or end of month is flagged as a numeric checkpoint.
  const startParsed = parseDateOnlyString(startDateStr);
  const endParsed = parseDateOnlyString(endDateStr);
  if (!startParsed || !endParsed) return [];

  const startDt = new Date(Date.UTC(startParsed.year, startParsed.month - 1, startParsed.day));
  const endDt = new Date(Date.UTC(endParsed.year, endParsed.month - 1, endParsed.day));
  const days = [];
  let idx = 1;
  let curr = new Date(startDt.getTime());

  while (curr <= endDt && idx <= 200) {
    const iso = formatDateOnly(curr.getUTCFullYear(), curr.getUTCMonth() + 1, curr.getUTCDate());
    const parts = getCalendarDateParts(iso, cal);
    const isEndOfWeek = idx % 7 === 0 || curr.getTime() === endDt.getTime();
    days.push({
      period_index: idx,
      period_label: `Day ${idx} (${parts.monthName} ${parts.day})`,
      parent_month_label: `${parts.monthName} (${parts.year})`,
      start_date: iso,
      end_date: iso,
      display_start_date: parts.dateStr,
      display_end_date: parts.dateStr,
      calendar_system: cal,
      is_numeric_checkpoint: isEndOfWeek,
      recommended_submission_type: isEndOfWeek ? "actual_and_narrative" : "narrative_only",
      formatted_date: formatDateByCalendar(iso, cal),
    });
    curr = new Date(curr.getTime() + 86400000);
    idx += 1;
  }
  return days;
}

/**
 * Only approved reports count toward progress, dashboards and roll-ups.
 * Rows from before the approval gate ("submitted" or empty) count as approved.
 */
function isReportCountable(report) {
  const status = report?.review_status;
  return (
    status === "approved" ||
    status === "submitted" ||
    !status ||
    Boolean(report?.has_approved_snapshot)
  );
}

function getEffectiveCountableValues(report) {
  if (!report) {
    return { submission_type: null, reported_actual: null, achievement_percent: null };
  }
  const status = report.review_status;
  if (status === "approved" || status === "submitted" || !status) {
    return {
      submission_type: report.submission_type,
      reported_actual: report.reported_actual,
      achievement_percent: report.achievement_percent,
    };
  }
  if (report.has_approved_snapshot) {
    return {
      submission_type: report.approved_submission_type || report.submission_type,
      reported_actual: report.approved_reported_actual ?? null,
      achievement_percent: report.approved_achievement_percent ?? null,
    };
  }
  return {
    submission_type: report.submission_type,
    reported_actual: report.reported_actual,
    achievement_percent: report.achievement_percent,
  };
}

function resolveReportReviewFlags(report, actorContext = null) {
  if (!report || !actorContext) {
    return { can_approve: false, can_validate: false };
  }
  const { currentUser, hasApprove, hasValidate } = actorContext;
  const can_approve =
    report.review_status === "pending_approval" &&
    Boolean(hasApprove) &&
    Boolean(report.approver_structure_id) &&
    Boolean(currentUser?.internal_structure_id) &&
    currentUser.internal_structure_id === report.approver_structure_id;
  const can_validate =
    report.review_status === "pending_validation" &&
    Boolean(hasValidate) &&
    Boolean(currentUser?.government_structure_id || currentUser?.internal_structure_id);
  return { can_approve, can_validate };
}

/**
 * Unapproved reports (pending_approval, pending_validation, rejected) are visible
 * ONLY to the reporter (or their assigned unit) and the gate approver / validator.
 * Everyone else only sees reports once approved (`isReportCountable`).
 */
function canUserViewShortTermReport(report, assignment = null, actorContext = null) {
  if (!report) return false;
  if (isReportCountable(report)) return true;
  if (!actorContext || !actorContext.currentUser) return false;

  const { currentUser, hasApprove, hasValidate } = actorContext;
  const userId = currentUser.user_id;

  if (report.submitted_by && userId && report.submitted_by === userId) {
    return true;
  }
  if (assignment) {
    const assignedUserIds = [
      assignment.assigned_user_id,
      ...(Array.isArray(assignment.assigned_user_ids) ? assignment.assigned_user_ids : []),
    ].filter(Boolean);
    if (userId && assignedUserIds.includes(userId)) {
      return true;
    }
    const assignedDeptIds = [
      assignment.internal_structure_id,
      ...(Array.isArray(assignment.internal_structure_ids) ? assignment.internal_structure_ids : []),
    ].filter(Boolean);
    if (currentUser.internal_structure_id && assignedDeptIds.includes(currentUser.internal_structure_id)) {
      return true;
    }
  }

  const flags = resolveReportReviewFlags(report, actorContext);
  if (flags.can_approve || flags.can_validate) {
    return true;
  }

  if (
    hasApprove &&
    report.approver_structure_id &&
    currentUser.internal_structure_id === report.approver_structure_id
  ) {
    return true;
  }
  if (hasValidate && report.review_status === "pending_validation") {
    return true;
  }

  return false;
}

/**
 * Compute aggregate achievement and report stats for an assignment across its divisions & submitted reports.
 */
function summarizeAssignmentProgress(kpi, assignment, divisions, reports = [], windowConfig = null, actorContext = null) {
  const periodTargets = assignment.period_targets || {};
  const reportsByLabel = new Map();
  reports.forEach((r) => {
    reportsByLabel.set(String(r.period_label).trim().toLowerCase(), r);
  });

  let numericActualSum = 0;
  let numericReportsCount = 0;
  let narrativeOnlyCount = 0;
  let latestNumericActual = null;
  let pendingApprovalCount = 0;
  let rejectedCount = 0;

  const todayGc = getTodayDateInAddisAbaba();
  const todayEc = formatDateByCalendar(todayGc, normalizeCalendarSystem(divisions[0]?.calendar_system || "EC", "EC"));

  const enrichedDivisions = divisions.map((div) => {
    const targetVal =
      periodTargets[div.period_label] !== undefined && periodTargets[div.period_label] !== null && periodTargets[div.period_label] !== ""
        ? Number(periodTargets[div.period_label])
        : null;
    const rawReport = reportsByLabel.get(String(div.period_label).trim().toLowerCase()) || null;
    const report =
      rawReport && (!actorContext || canUserViewShortTermReport(rawReport, assignment, actorContext))
        ? rawReport
        : null;
    const lockInfo = computeDivisionLockStatus(div, todayGc, windowConfig);

    if (report && (report.review_status === "pending_approval" || report.review_status === "pending_validation")) {
      pendingApprovalCount += 1;
    }
    if (report && report.review_status === "rejected") rejectedCount += 1;

    if (report && isReportCountable(report)) {
      const eff = getEffectiveCountableValues(report);
      if (eff.submission_type === "narrative_only") {
        narrativeOnlyCount += 1;
      } else if (eff.reported_actual !== null && eff.reported_actual !== undefined) {
        numericReportsCount += 1;
        numericActualSum += Number(eff.reported_actual);
        latestNumericActual = Number(eff.reported_actual);
      }
    }

    const recommendedMode =
      targetVal !== null
        ? "actual_and_narrative"
        : kpi.allow_narrative_only_updates
        ? "narrative_only"
        : div.recommended_submission_type || "actual_and_narrative";

    return {
      ...div,
      planned_target: targetVal,
      recommended_submission_type: recommendedMode,
      lock_status: lockInfo.lock_status,
      is_locked: lockInfo.is_locked,
      lock_reason: lockInfo.lock_reason,
      report: report
        ? (() => {
            const flags = resolveReportReviewFlags(report, actorContext);
            return {
              report_id: report.report_id,
              submission_type: report.submission_type,
              planned_target: report.planned_target,
              reported_actual: report.reported_actual,
              achievement_percent: report.achievement_percent,
              narrative: report.narrative,
              evidence_attachments: report.evidence_attachments || [],
              submitted_at: report.submitted_at,
              review_status: report.review_status,
              review_comment: report.review_comment || null,
              reviewed_at: report.reviewed_at || null,
              approver_structure_id: report.approver_structure_id || null,
              approver_department_name: report.approverDepartment?.name || null,
              reviewed_by_name: report.reviewedByUser?.full_name || report.reviewedByUser?.email || null,
              validated_by_name: report.validatedByUser?.full_name || report.validatedByUser?.email || null,
              approved_by_name:
                report.validatedByUser?.full_name ||
                report.validatedByUser?.email ||
                report.reviewedByUser?.full_name ||
                report.reviewedByUser?.email ||
                null,
              waiting_for_names: Array.isArray(report.waiting_for_names) ? report.waiting_for_names : [],
              has_approved_snapshot: Boolean(report.has_approved_snapshot),
              approved_reported_actual: report.approved_reported_actual ?? null,
              approved_achievement_percent: report.approved_achievement_percent ?? null,
              counts_in_progress: isReportCountable(report),
              can_approve: flags.can_approve,
              can_validate: flags.can_validate,
              submittedByUser: report.submittedByUser || null,
            };
          })()
        : null,
    };
  });

  const allocatedTarget = assignment.allocated_target ?? kpi.total_target ?? null;
  const evalMode = normalizeEvaluationMode(
    assignment.evaluation_mode_override ||
      kpi.evaluation_mode ||
      (kpi.target_mode === "continuous" ? "percentage" : "number")
  );

  let overallActual = numericActualSum;
  if (evalMode === "percentage" || kpi.target_mode === "continuous") {
    if (latestNumericActual !== null) overallActual = latestNumericActual;
  }

  const rawAchievementPercent =
    allocatedTarget && allocatedTarget > 0 && numericReportsCount > 0
      ? Math.round((overallActual / allocatedTarget) * 1000) / 10
      : null;
  const overallAchievementPercent =
    rawAchievementPercent !== null ? Math.min(100, rawAchievementPercent) : null;
  const overAchievementPercent =
    rawAchievementPercent !== null && rawAchievementPercent > 100
      ? Math.round((rawAchievementPercent - 100) * 10) / 10
      : 0;

  return {
    divisions: enrichedDivisions,
    summary: {
      total_divisions: divisions.length,
      reported_count: numericReportsCount + narrativeOnlyCount,
      numeric_reports_count: numericReportsCount,
      narrative_only_count: narrativeOnlyCount,
      pending_approval_count: pendingApprovalCount,
      rejected_count: rejectedCount,
      allocated_target: allocatedTarget,
      effective_evaluation_mode: evalMode,
      overall_actual: numericReportsCount > 0 ? overallActual : null,
      overall_achievement_percent: overallAchievementPercent,
      over_achievement_percent: overAchievementPercent,
      today_gc: todayGc,
      today_ec: todayEc,
    },
  };
}

/**
 * Filter divisions by periodScope ("full", "current_week", "current_month", "month:<label>", "division:<label>")
 * and compute merged/cascaded progress against the selected period's target.
 */
function summarizeAssignmentByPeriodScope(kpi, assignment, divisions, reports = [], periodScope = "full") {
  const scope = String(periodScope || "full").trim();
  if (!scope || scope === "full") {
    return summarizeAssignmentProgress(kpi, assignment, divisions, reports);
  }

  const todayGc = getTodayDateInAddisAbaba();
  let matchedDivisions = [];

  if (scope === "current_week") {
    const active = divisions.find((d) => d.start_date <= todayGc && todayGc <= d.end_date);
    if (active) {
      matchedDivisions = [active];
    } else {
      const past = divisions.filter((d) => d.start_date <= todayGc);
      matchedDivisions = past.length > 0 ? [past[past.length - 1]] : divisions.slice(0, 1);
    }
  } else if (scope === "current_month") {
    const active =
      divisions.find((d) => d.start_date <= todayGc && todayGc <= d.end_date) ||
      divisions.filter((d) => d.start_date <= todayGc).slice(-1)[0] ||
      divisions[0];
    const targetMonth = active?.parent_month_label;
    matchedDivisions = targetMonth
      ? divisions.filter((d) => d.parent_month_label === targetMonth)
      : active
      ? [active]
      : [];
  } else if (scope.startsWith("month:")) {
    const monthLabel = scope.slice(6).trim().toLowerCase();
    matchedDivisions = divisions.filter(
      (d) => String(d.parent_month_label || "").trim().toLowerCase() === monthLabel
    );
  } else if (scope.startsWith("division:")) {
    const divKey = scope.slice(9).trim().toLowerCase();
    matchedDivisions = divisions.filter(
      (d) =>
        String(d.period_label || "").trim().toLowerCase() === divKey ||
        String(d.period_index) === divKey
    );
  } else {
    matchedDivisions = divisions;
  }

  const fullResult = summarizeAssignmentProgress(kpi, assignment, matchedDivisions, reports);
  const fullAllocated = assignment.allocated_target ?? kpi.total_target ?? null;
  const evalMode = fullResult.summary.effective_evaluation_mode;

  // Compute cascaded target for the matched divisions
  let cascadedTarget = null;
  if (matchedDivisions.length > 0) {
    const explicitTargets = fullResult.divisions
      .map((d) => d.planned_target)
      .filter((v) => v !== null && v !== undefined && Number.isFinite(Number(v)));

    if (explicitTargets.length > 0) {
      if (evalMode === "percentage" || kpi.target_mode === "continuous") {
        cascadedTarget = explicitTargets[explicitTargets.length - 1];
      } else {
        cascadedTarget = explicitTargets.reduce((sum, v) => sum + Number(v), 0);
      }
    } else if (fullAllocated !== null && fullAllocated !== undefined && divisions.length > 0) {
      if (evalMode === "percentage" || kpi.target_mode === "continuous") {
        cascadedTarget = Number(fullAllocated);
      } else {
        cascadedTarget =
          Math.round(((Number(fullAllocated) / divisions.length) * matchedDivisions.length) * 100) /
          100;
      }
    }
  }

  const overallActual = fullResult.summary.overall_actual;
  const numericReportsCount = fullResult.summary.numeric_reports_count;
  const rawCascadedPercent =
    cascadedTarget && cascadedTarget > 0 && numericReportsCount > 0 && overallActual !== null
      ? Math.round((overallActual / cascadedTarget) * 1000) / 10
      : null;
  const cascadedAchievementPercent =
    rawCascadedPercent !== null ? Math.min(100, rawCascadedPercent) : null;
  const cascadedOverAchievementPercent =
    rawCascadedPercent !== null && rawCascadedPercent > 100
      ? Math.round((rawCascadedPercent - 100) * 10) / 10
      : 0;

  return {
    divisions: fullResult.divisions,
    summary: {
      ...fullResult.summary,
      allocated_target: cascadedTarget,
      overall_achievement_percent: cascadedAchievementPercent,
      over_achievement_percent: cascadedOverAchievementPercent,
    },
  };
}

module.exports = {
  isReportCountable,
  getEffectiveCountableValues,
  canUserViewShortTermReport,
  resolveReportReviewFlags,
  VALID_FREQUENCIES,
  VALID_EVALUATION_MODES,
  normalizeFrequency,
  normalizeEvaluationMode,
  getTodayDateInAddisAbaba,
  computeDivisionLockStatus,
  generateShortTermDivisions,
  summarizeAssignmentProgress,
  summarizeAssignmentByPeriodScope,
};

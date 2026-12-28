"use strict";

const {
  CompanyProductionAssignment,
  CompanyProductionTarget,
  CompanyProductionReport,
  CompanyReportingPlan,
  CompanyLicense,
  ProductionItem,
  ProductionReportingFrequency,
  GoldMeasurementUnit,
  User,
} = require("../../models");
const { Op } = require("sequelize");
const {
  generateCalendarPeriods: generateEcCalendarPeriods,
  calculateCalendarAnnualEndDate,
  formatDateByCalendar,
  formatDateRangeByCalendar,
} = require("../../utils/calendarUtils");

/**
 * Standard Period Classifications
 */
const PERIOD_STATUS = {
  CURRENT: "CURRENT",
  OPEN: "OPEN",
  GRACE_PERIOD: "GRACE_PERIOD",
  AVAILABLE: "AVAILABLE",
  AVAILABLE_PAST: "AVAILABLE_PAST",
  COMPLETED: "COMPLETED",
  SUBMITTED: "SUBMITTED",
  PENDING_APPROVAL: "PENDING_APPROVAL",
  REJECTED: "REJECTED",
  LOCKED_PAST: "LOCKED_PAST",
  LOCKED_FUTURE: "LOCKED_FUTURE",
  OUTSIDE_LICENSE_PERIOD: "OUTSIDE_LICENSE_PERIOD",
  NO_APPROVED_TARGET: "NO_APPROVED_TARGET",
  INACTIVE_ASSIGNMENT: "INACTIVE_ASSIGNMENT",
};

/**
 * Standard Frequency Baseline Window Rules (fallback)
 */
const DEFAULT_FREQUENCY_WINDOW_RULES = {
  daily: { openDaysBefore: 0, closeDaysAfter: 1, allowGrace: true },
  weekly: { openDaysBefore: 2, closeDaysAfter: 3, allowGrace: true },
  monthly: { openDaysBefore: 5, closeDaysAfter: 5, allowGrace: true },
  quarterly: { openDaysBefore: 15, closeDaysAfter: 15, allowGrace: true },
  semi_annual: { openDaysBefore: 20, closeDaysAfter: 20, allowGrace: true },
  annual: { openDaysBefore: 30, closeDaysAfter: 30, allowGrace: true },
};

/**
 * Resolve effective reporting window configuration for a company assignment and frequency.
 * Hierarchy:
 * 1. Assignment Custom Window (if is_custom_reporting_window is true)
 * 2. Frequency Config from DB (if present on reportingFrequency)
 * 3. Default System Rules
 */
function resolveEffectiveCompanyPhaseConfig(frequency, assignment) {
  const freqCode = String(
    frequency?.code || assignment?.reportingFrequency?.code || "daily"
  ).toLowerCase().trim();

  const baseline = DEFAULT_FREQUENCY_WINDOW_RULES[freqCode] || {
    openDaysBefore: 0,
    closeDaysAfter: 1,
    allowGrace: true,
  };

  // 1. Assignment Override
  if (assignment && assignment.is_custom_reporting_window) {
    const openDays =
      assignment.reporting_phase_open_days_before !== null &&
      assignment.reporting_phase_open_days_before !== undefined
        ? Number(assignment.reporting_phase_open_days_before)
        : baseline.openDaysBefore;

    const closeDays =
      assignment.reporting_phase_close_days_after !== null &&
      assignment.reporting_phase_close_days_after !== undefined
        ? Number(assignment.reporting_phase_close_days_after)
        : baseline.closeDaysAfter;

    const allowGrace =
      assignment.allow_grace_period !== undefined && assignment.allow_grace_period !== null
        ? Boolean(assignment.allow_grace_period)
        : baseline.allowGrace;

    return {
      isCustom: true,
      openDaysBefore: Math.max(0, openDays),
      closeDaysAfter: Math.max(0, closeDays),
      allowGracePeriod: allowGrace,
      description: assignment.custom_window_notes || null,
      source: "assignment_custom",
    };
  }

  // 2. Frequency Global DB Config
  const freqObj = frequency || assignment?.reportingFrequency;
  if (freqObj) {
    const openDays =
      freqObj.reporting_phase_open_days_before !== null &&
      freqObj.reporting_phase_open_days_before !== undefined
        ? Number(freqObj.reporting_phase_open_days_before)
        : baseline.openDaysBefore;

    const closeDays =
      freqObj.reporting_phase_close_days_after !== null &&
      freqObj.reporting_phase_close_days_after !== undefined
        ? Number(freqObj.reporting_phase_close_days_after)
        : baseline.closeDaysAfter;

    const allowGrace =
      freqObj.allow_grace_period !== undefined && freqObj.allow_grace_period !== null
        ? Boolean(freqObj.allow_grace_period)
        : baseline.allowGrace;

    return {
      isCustom: false,
      openDaysBefore: Math.max(0, openDays),
      closeDaysAfter: Math.max(0, closeDays),
      allowGracePeriod: allowGrace,
      description: freqObj.phase_description || freqObj.description || null,
      source: "frequency_global",
    };
  }

  // 3. System Baseline Fallback
  return {
    isCustom: false,
    openDaysBefore: baseline.openDaysBefore,
    closeDaysAfter: baseline.closeDaysAfter,
    allowGracePeriod: baseline.allowGrace,
    description: null,
    source: "system_default",
  };
}

/**
 * Add or subtract days from a YYYY-MM-DD string
 */
function offsetDateStr(dateStr, offsetDays) {
  if (!dateStr) return dateStr;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  return dt.toISOString().split("T")[0];
}

/**
 * Difference in days between two YYYY-MM-DD strings (dateA - dateB)
 */
function dateDiffInDays(dateAStr, dateBStr) {
  if (!dateAStr || !dateBStr) return 0;
  const [y1, m1, d1] = dateAStr.split("-").map(Number);
  const [y2, m2, d2] = dateBStr.split("-").map(Number);
  const utcA = Date.UTC(y1, m1 - 1, d1);
  const utcB = Date.UTC(y2, m2 - 1, d2);
  const oneDay = 24 * 60 * 60 * 1000;
  return Math.round((utcA - utcB) / oneDay);
}

/**
 * Helper to get current Date object in UTC / Business Date string YYYY-MM-DD
 */
function getBusinessToday(dateOverride = null) {
  const d = dateOverride ? new Date(dateOverride) : new Date();
  return d.toISOString().split("T")[0];
}

/**
 * Helper to compute quarter from month index (1-12)
 */
function getQuarterFromMonth(month) {
  if (month <= 3) return 1;
  if (month <= 6) return 2;
  if (month <= 9) return 3;
  return 4;
}

/**
 * Helper to format quarter string: 'Q1', 'Q2', 'Q3', 'Q4'
 */
function getQuarterLabel(q) {
  return `Q${q}`;
}

/**
 * Helper to get dates for a quarter in year
 */
function getQuarterDateRange(year, q) {
  const startMonths = { 1: "01-01", 2: "04-01", 3: "07-01", 4: "10-01" };
  const endMonths = { 1: "03-31", 2: "06-30", 3: "09-30", 4: "12-31" };
  return {
    startDate: `${year}-${startMonths[q]}`,
    endDate: `${year}-${endMonths[q]}`,
  };
}

/**
 * Helper to get dates for a half year in year
 */
function getHalfYearDateRange(year, h) {
  if (h === 1) {
    return { startDate: `${year}-01-01`, endDate: `${year}-06-30` };
  }
  return { startDate: `${year}-07-01`, endDate: `${year}-12-31` };
}

/**
 * Helper to get dates for a month in year
 */
function getMonthDateRange(year, m) {
  const mStr = String(m).padStart(2, "0");
  const lastDay = new Date(Date.UTC(year, m, 0)).getUTCDate();
  return {
    startDate: `${year}-${mStr}-01`,
    endDate: `${year}-${mStr}-${String(lastDay).padStart(2, "0")}`,
  };
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

/**
 * Helper to divide a date range [startDateStr, endDateStr] into N contiguous non-overlapping intervals
 */
function divideDateRange(startDateStr, endDateStr, count, prefix = "", periodType = "quarter") {
  const [sY, sM, sD] = startDateStr.split("-").map(Number);
  const [eY, eM, eD] = endDateStr.split("-").map(Number);
  const startUtc = Date.UTC(sY, sM - 1, sD);
  const endUtc = Date.UTC(eY, eM - 1, eD);
  const oneDay = 24 * 60 * 60 * 1000;
  const totalDays = Math.max(1, Math.round((endUtc - startUtc) / oneDay) + 1);
  const daysPerSlice = totalDays / count;

  const periods = [];
  let currentStartDay = 0;
  for (let i = 0; i < count; i++) {
    const nextStartDay = i === count - 1 ? totalDays : Math.round((i + 1) * daysPerSlice);
    const pStart = new Date(startUtc + currentStartDay * oneDay);
    const pEnd = new Date(startUtc + (nextStartDay - 1) * oneDay);
    currentStartDay = nextStartDay;

    const pStartStr = pStart.toISOString().slice(0, 10);
    const pEndStr = pEnd.toISOString().slice(0, 10);
    const label = count === 1 ? `Full Period (${pStartStr} ~ ${pEndStr})` : `${prefix}${i + 1} (${pStartStr} ~ ${pEndStr})`;

    periods.push({
      period_type: periodType,
      period_code: prefix ? `${prefix}${i + 1}` : `P${i + 1}`,
      period_label: label,
      period_start_date: pStartStr,
      period_end_date: pEndStr,
    });
  }
  return periods;
}

/**
 * Months covered by one period of a frequency / target depth.
 */
const PERIOD_MONTHS = { monthly: 1, quarterly: 3, semi_annual: 6, half_year: 6, annual: 12, yearly: 12 };
const PERIOD_META = {
  1: { prefix: "M", type: "month" },
  3: { prefix: "Q", type: "quarter" },
  6: { prefix: "H", type: "half_year" },
  12: { prefix: "Y", type: "year" },
};

/** Date that is `months` calendar months after the anchor date (day clamped to month length). */
function addMonthsAnchored(anchorStr, months) {
  const [y, m, d] = anchorStr.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

const FREQ_BY_MONTHS = {
  1: "monthly",
  3: "quarterly",
  6: "semi_annually",
  12: "annually",
};

function resolveEffectiveCalendarSystem(assignment) {
  const override = String(assignment?.calendar_system_override || "").trim().toUpperCase();
  if (override === "GC" || override === "EC") return override;
  const planCal = String(assignment?.plan?.calendar_system || "").trim().toUpperCase();
  if (planCal === "GC" || planCal === "EC") return planCal;
  const basis = String(assignment?.reportingFrequency?.calendar_basis || "").trim().toLowerCase();
  if (basis === "gregorian") return "GC";
  return "EC";
}

/**
 * Split [startStr, endStr] into Ethiopian Calendar (EC, with Pagume merged into Nehase)
 * or Gregorian Calendar (GC) periods of `monthsPerPeriod` months.
 */
function generateCalendarPeriods(
  startStr,
  endStr,
  monthsPerPeriod,
  prefix = null,
  periodType = null,
  calendarSystem = "EC"
) {
  const meta = PERIOD_META[monthsPerPeriod] || { prefix: "P", type: "period" };
  const pfx = prefix === null ? meta.prefix : prefix;
  const type = periodType || meta.type;
  const freq = FREQ_BY_MONTHS[monthsPerPeriod];
  const cal = String(calendarSystem || "EC").toUpperCase();
  if (cal === "GC" || !freq) {
    const periods = [];
    for (let i = 0; i < 600; i++) {
      const pStart = addMonthsAnchored(startStr, i * monthsPerPeriod);
      if (pStart > endStr) break;
      let pEnd = offsetDateStr(addMonthsAnchored(startStr, (i + 1) * monthsPerPeriod), -1);
      if (pEnd > endStr) pEnd = endStr;
      periods.push({
        period_type: type,
        period_code: `${pfx}${i + 1}`,
        period_label: `${pfx}${i + 1} (${pStart} ~ ${pEnd})`,
        period_start_date: pStart,
        period_end_date: pEnd,
      });
    }
    return periods;
  }

  const periods = [];
  let cursor = startStr;
  let globalIdx = 1;
  for (let yr = 0; yr < 50 && cursor <= endStr; yr++) {
    const yearEnd = calculateCalendarAnnualEndDate(cursor, "EC") || endStr;
    const sliceEnd = yearEnd < endStr ? yearEnd : endStr;
    const ecSlices = generateEcCalendarPeriods(cursor, sliceEnd, freq, "EC");
    if (!ecSlices.length) break;
    for (const s of ecSlices) {
      periods.push({
        period_type: type,
        period_code: `${pfx}${globalIdx}`,
        period_label: `${pfx}${globalIdx} (${formatDateRangeByCalendar(s.start_date, s.end_date, "EC", { showSuffix: true })})`,
        period_start_date: s.start_date,
        period_end_date: s.end_date,
      });
      globalIdx += 1;
    }
    const lastEnd = ecSlices[ecSlices.length - 1].end_date;
    if (lastEnd >= endStr) break;
    cursor = offsetDateStr(lastEnd, 1);
  }
  return periods;
}

/** Effective schedule range of an assignment (defaults to one EC/GC year from its start). */
function resolveAssignmentRange(assignment, todayStr) {
  const currentYear = Number(String(todayStr || getBusinessToday()).slice(0, 4));
  const effStart = assignment.effective_from || `${currentYear}-01-01`;
  const cal = resolveEffectiveCalendarSystem(assignment);
  let effEnd = assignment.effective_to;
  if (!effEnd) {
    if (assignment.effective_from) {
      effEnd =
        cal === "GC"
          ? offsetDateStr(addMonthsAnchored(assignment.effective_from, 12), -1)
          : calculateCalendarAnnualEndDate(assignment.effective_from, "EC");
    } else {
      effEnd = `${currentYear}-12-31`;
    }
  }
  return { effStart, effEnd };
}

/**
 * The reporting period (per the assignment's reporting frequency) that contains dateStr.
 * Daily frequency -> the day itself. Returns null when the date is outside the schedule.
 */
function resolveReportingPeriodForDate(assignment, dateStr, todayStr) {
  const freq = String(assignment.reportingFrequency?.code || "daily").toLowerCase();
  if (freq === "daily") {
    return { start: dateStr, end: dateStr, label: dateStr, code: dateStr };
  }
  const months = PERIOD_MONTHS[freq] || 1;
  const cal = resolveEffectiveCalendarSystem(assignment);
  const { effStart, effEnd } = resolveAssignmentRange(assignment, todayStr);
  if (dateStr < effStart || dateStr > effEnd) return null;
  const found = generateCalendarPeriods(effStart, effEnd, months, null, null, cal).find(
    (p) => p.period_start_date <= dateStr && dateStr <= p.period_end_date
  );
  return found
    ? { start: found.period_start_date, end: found.period_end_date, label: found.period_label, code: found.period_code }
    : null;
}

/** Days two ranges overlap (inclusive). */
function overlapDays(aStart, aEnd, bStart, bEnd) {
  const s = aStart > bStart ? aStart : bStart;
  const e = aEnd < bEnd ? aEnd : bEnd;
  return e < s ? 0 : dateDiffInDays(e, s) + 1;
}

/**
 * Target quantity for a period, prorated by days from the approved target allocations
 * (or from the root target when there are no allocations).
 */
function proratedTarget(periodStart, periodEnd, allocations, root) {
  const sources = allocations && allocations.length ? allocations : root ? [root] : [];
  let qty = 0;
  let bestId = null;
  let bestOverlap = 0;
  for (const a of sources) {
    const days = overlapDays(periodStart, periodEnd, a.period_start_date, a.period_end_date);
    if (!days) continue;
    const total = dateDiffInDays(a.period_end_date, a.period_start_date) + 1;
    qty += (Number(a.target_quantity) || 0) * (days / Math.max(1, total));
    if (days > bestOverlap) {
      bestOverlap = days;
      bestId = a.target_id;
    }
  }
  return { quantity: Number(qty.toFixed(4)), targetId: bestId || (root ? root.target_id : null) };
}

/**
 * Status of a grouping period (e.g. a quarter holding monthly reporting periods):
 * open when any reporting period inside it is open, otherwise the next upcoming one,
 * otherwise its own (past / submitted) status.
 */
function deriveParentClassification(children, fallback) {
  const open = children.filter((c) => c.classification && c.classification.isAccessible);
  if (open.length) {
    const first = open[0];
    return {
      ...first.classification,
      reason: `${open.map((c) => c.label).join(", ")} open for reporting. ${first.classification.reason || ""}`.trim(),
    };
  }
  const upcoming = children.find((c) => c.classification && c.classification.status === PERIOD_STATUS.LOCKED_FUTURE);
  if (upcoming && (!fallback || fallback.status === PERIOD_STATUS.LOCKED_FUTURE || fallback.status === PERIOD_STATUS.CURRENT)) {
    return { ...upcoming.classification, reason: `Next: ${upcoming.label}. ${upcoming.classification.reason || ""}`.trim() };
  }
  return fallback;
}

/**
 * Active back-reporting opening that covers [startDate, endDate], if any.
 * Openings are attached to the assignment as `_periodOpenings` by the caller.
 */
function findPeriodOpening(assignment, startDate, endDate, todayStr) {
  const openings = (assignment && assignment._periodOpenings) || [];
  return (
    openings.find(
      (o) =>
        !o.revoked_at &&
        o.period_start_date <= startDate &&
        endDate <= o.period_end_date &&
        (!o.open_until || todayStr <= o.open_until)
    ) || null
  );
}

/** Load active back-reporting openings for an assignment and attach them to it. */
async function attachPeriodOpenings(assignment, todayStr) {
  const { ProductionPeriodOpening } = require("../../models");
  if (!assignment || !ProductionPeriodOpening) return assignment;
  const rows = await ProductionPeriodOpening.findAll({
    where: {
      assignment_id: assignment.assignment_id,
      revoked_at: null,
      [Op.or]: [{ open_until: null }, { open_until: { [Op.gte]: todayStr } }],
    },
    raw: true,
  });
  assignment._periodOpenings = rows;
  return assignment;
}

/**
 * Calculate the rolling past-reporting allowance access window
 */
function calculateAllowanceWindow(assignment, todayStr) {
  const allowPast = Boolean(assignment.allow_past_reporting);
  const duration = Number(assignment.past_reporting_duration) || 0;
  const unit = String(assignment.past_reporting_unit || "days").toLowerCase();

  const today = new Date(todayStr + "T00:00:00.000Z");

  if (!allowPast || duration <= 0) {
    return {
      allowPast: false,
      earliestAllowedDate: todayStr,
      earliestAllowedMonth: todayStr.slice(0, 7),
      earliestAllowedQuarter: `Q${getQuarterFromMonth(today.getUTCMonth() + 1)}`,
      earliestAllowedYear: today.getUTCFullYear(),
      explanation: "Past reporting is disabled. Reports can only be submitted for the current reporting period.",
    };
  }

  const earliestDate = new Date(today);

  if (unit === "days" || unit === "day") {
    earliestDate.setUTCDate(earliestDate.getUTCDate() - duration);
  } else if (unit === "months" || unit === "month") {
    earliestDate.setUTCMonth(earliestDate.getUTCMonth() - duration);
  } else if (unit === "quarters" || unit === "quarter") {
    earliestDate.setUTCMonth(earliestDate.getUTCMonth() - (duration * 3));
  } else if (unit === "semi_annual" || unit === "half_year") {
    earliestDate.setUTCMonth(earliestDate.getUTCMonth() - (duration * 6));
  } else if (unit === "years" || unit === "year") {
    earliestDate.setUTCFullYear(earliestDate.getUTCFullYear() - duration);
  } else {
    earliestDate.setUTCDate(earliestDate.getUTCDate() - duration);
  }

  const earliestStr = earliestDate.toISOString().split("T")[0];
  const earliestMonthStr = earliestStr.slice(0, 7);
  const earliestQuarterQ = getQuarterFromMonth(earliestDate.getUTCMonth() + 1);

  return {
    allowPast: true,
    duration,
    unit,
    earliestAllowedDate: earliestStr,
    earliestAllowedMonth: earliestMonthStr,
    earliestAllowedQuarter: `Q${earliestQuarterQ}`,
    earliestAllowedYear: earliestDate.getUTCFullYear(),
    explanation: `Past reporting is enabled for the previous ${duration} ${unit}.`,
  };
}

/**
 * Classify a specific reporting date against license, assignment, today, and past allowance
 */
function classifyReportingDate({
  dateStr,
  todayStr,
  allowanceWindow,
  license,
  assignment,
  existingReport = null,
  approvedTarget = null,
}) {
  if (!assignment.is_active) {
    return {
      status: PERIOD_STATUS.INACTIVE_ASSIGNMENT,
      isAccessible: false,
      reason: "Production assignment is inactive.",
    };
  }

  if (!approvedTarget) {
    return {
      status: PERIOD_STATUS.NO_APPROVED_TARGET,
      isAccessible: false,
      reason: "Production target has not been approved by the Federal Ministry.",
    };
  }

  // License dates validation
  if (license) {
    if (license.status !== "active") {
      return {
        status: PERIOD_STATUS.OUTSIDE_LICENSE_PERIOD,
        isAccessible: false,
        reason: `Associated license '${license.license_number}' is not active (${license.status}).`,
      };
    }
    if (license.effective_start_date && dateStr < license.effective_start_date) {
      return {
        status: PERIOD_STATUS.OUTSIDE_LICENSE_PERIOD,
        isAccessible: false,
        reason: `Date is earlier than license start date (${license.effective_start_date}).`,
      };
    }
    if (license.effective_end_date && dateStr > license.effective_end_date) {
      return {
        status: PERIOD_STATUS.OUTSIDE_LICENSE_PERIOD,
        isAccessible: false,
        reason: `Date exceeds license expiration date (${license.effective_end_date}).`,
      };
    }
  }

  // Assignment effective dates
  if (assignment.effective_from && dateStr < assignment.effective_from) {
    return {
      status: PERIOD_STATUS.OUTSIDE_LICENSE_PERIOD,
      isAccessible: false,
      reason: `Date is earlier than assignment start date (${assignment.effective_from}).`,
    };
  }
  if (assignment.effective_to && dateStr > assignment.effective_to) {
    return {
      status: PERIOD_STATUS.OUTSIDE_LICENSE_PERIOD,
      isAccessible: false,
      reason: `Date exceeds assignment end date (${assignment.effective_to}).`,
    };
  }

  // Existing report check
  if (existingReport) {
    if (existingReport.status === "rejected") {
      return {
        status: PERIOD_STATUS.REJECTED,
        isAccessible: true,
        reason: `Report was rejected. Review comments: ${existingReport.review_comments || "Correction required."}`,
        report: existingReport,
      };
    }
    return {
      status: existingReport.status === "approved" ? PERIOD_STATUS.COMPLETED : PERIOD_STATUS.SUBMITTED,
      isAccessible: false,
      reason: `Report already submitted on this date (${existingReport.quantity_reported} ${existingReport.reportedUnit?.symbol || "units"}).`,
      report: existingReport,
    };
  }

  // Future check: strictly forbidden
  if (dateStr > todayStr) {
    return {
      status: PERIOD_STATUS.LOCKED_FUTURE,
      isAccessible: false,
      reason: "Future production reporting is not permitted.",
    };
  }

  // Check if grace period is enabled for daily frequency or assignment
  const phaseConfig = resolveEffectiveCompanyPhaseConfig(assignment?.reportingFrequency, assignment);

  // Today check
  if (dateStr === todayStr) {
    const graceCloseDate = phaseConfig.allowGracePeriod
      ? offsetDateStr(dateStr, phaseConfig.closeDaysAfter)
      : dateStr;
    return {
      status: PERIOD_STATUS.CURRENT,
      isAccessible: true,
      reason: "Today's production reporting is open.",
      windowDetails: {
        openDate: dateStr,
        closeDate: graceCloseDate,
        phase: "active",
        phaseConfig,
      },
    };
  }

  if (phaseConfig.allowGracePeriod && phaseConfig.closeDaysAfter > 0) {
    const graceCloseDate = offsetDateStr(dateStr, phaseConfig.closeDaysAfter);
    if (todayStr <= graceCloseDate) {
      const graceDaysLeft = dateDiffInDays(graceCloseDate, todayStr);
      return {
        status: PERIOD_STATUS.GRACE_PERIOD,
        isAccessible: true,
        reason: `In grace reporting period. Closes on ${graceCloseDate} (${graceDaysLeft} day${graceDaysLeft === 1 ? "" : "s"} remaining).`,
        windowDetails: {
          closeDate: graceCloseDate,
          phase: "grace_period",
          graceDaysLeft,
          phaseConfig,
        },
      };
    }
  }

  // Check past reporting allowance
  if (allowanceWindow && allowanceWindow.allowPast) {
    const isPastAllowed = !allowanceWindow.earliestAllowedDate || dateStr >= allowanceWindow.earliestAllowedDate;
    if (isPastAllowed) {
      return {
        status: PERIOD_STATUS.AVAILABLE_PAST,
        isAccessible: true,
        reason: `Reporting enabled via past reporting allowance (${allowanceWindow.duration} ${allowanceWindow.unit}).`,
      };
    }
  }

  // Back-reporting opened on demand for this date
  const dailyOpening = findPeriodOpening(assignment, dateStr, dateStr, todayStr);
  if (dailyOpening) {
    return {
      status: PERIOD_STATUS.AVAILABLE_PAST,
      isAccessible: true,
      reason: `Opened for back reporting${dailyOpening.open_until ? ` until ${dailyOpening.open_until}` : ""}.`,
      windowDetails: { phase: "opened_on_demand", openUntil: dailyOpening.open_until },
    };
  }

  // Past date check: locked
  return {
    status: PERIOD_STATUS.LOCKED_PAST,
    isAccessible: false,
    reason: "Past date is locked. Reporting window has closed.",
  };
}

/**
 * Classify a period (month, quarter, half-year) based on its date range
 */
function classifyPeriodRange({
  startDate,
  endDate,
  todayStr,
  allowanceWindow,
  license,
  assignment,
  existingReportsCount = 0,
  approvedTarget = null,
  frequency = null,
}) {
  if (!assignment.is_active) {
    return { status: PERIOD_STATUS.INACTIVE_ASSIGNMENT, isAccessible: false, reason: "Assignment is inactive." };
  }
  if (!approvedTarget) {
    return { status: PERIOD_STATUS.NO_APPROVED_TARGET, isAccessible: false, reason: "No approved target baseline." };
  }

  if (license) {
    if (license.status !== "active") {
      return { status: PERIOD_STATUS.OUTSIDE_LICENSE_PERIOD, isAccessible: false, reason: `License is ${license.status}.` };
    }
    if (license.effective_start_date && endDate < license.effective_start_date) {
      return { status: PERIOD_STATUS.OUTSIDE_LICENSE_PERIOD, isAccessible: false, reason: "Period precedes license start." };
    }
    if (license.effective_end_date && startDate > license.effective_end_date) {
      return { status: PERIOD_STATUS.OUTSIDE_LICENSE_PERIOD, isAccessible: false, reason: "Period exceeds license end." };
    }
  }

  // Resolve Phase Window Settings (Open Days Before, Grace Days After)
  const effectiveCal = resolveEffectiveCalendarSystem(assignment);
  const fmtDate = (d) => (d ? formatDateByCalendar(d, effectiveCal, { showSuffix: true }) : d);
  const phaseConfig = resolveEffectiveCompanyPhaseConfig(frequency, assignment);
  const openDate = offsetDateStr(endDate, -phaseConfig.openDaysBefore);
  const closeDate = phaseConfig.allowGracePeriod
    ? offsetDateStr(endDate, phaseConfig.closeDaysAfter)
    : endDate;

  // 0. Opened on demand by administration (works for past, current, or future periods)
  const opening = findPeriodOpening(assignment, startDate, endDate, todayStr);
  if (opening) {
    return {
      status: PERIOD_STATUS.AVAILABLE_PAST,
      isAccessible: true,
      reason: `Opened on demand${opening.open_until ? ` until ${fmtDate(opening.open_until)}` : ""}.`,
      windowDetails: {
        openDate,
        closeDate,
        phase: "opened_on_demand",
        openUntil: opening.open_until,
        phaseConfig,
      },
    };
  }

  // 1. Before Open Window -> LOCKED_FUTURE
  if (todayStr < openDate) {
    const daysUntilOpen = dateDiffInDays(openDate, todayStr);
    return {
      status: PERIOD_STATUS.LOCKED_FUTURE,
      isAccessible: false,
      reason: `Upcoming period. Reporting window opens on ${fmtDate(openDate)} (${daysUntilOpen} day${daysUntilOpen === 1 ? "" : "s"} remaining).`,
      windowDetails: {
        openDate,
        closeDate,
        daysUntilOpen,
        phaseConfig,
      },
    };
  }

  // 2. Active Window: from openDate up to period endDate -> CURRENT / OPEN
  if (todayStr >= openDate && todayStr <= endDate) {
    const daysUntilEnd = dateDiffInDays(endDate, todayStr);
    return {
      status: PERIOD_STATUS.CURRENT,
      isAccessible: true,
      reason: `Active reporting period. Period ends on ${fmtDate(endDate)} (${daysUntilEnd} day${daysUntilEnd === 1 ? "" : "s"} left).`,
      windowDetails: {
        openDate,
        closeDate,
        phase: "active",
        daysRemaining: daysUntilEnd,
        phaseConfig,
      },
    };
  }

  // 3. Grace Period Window: after endDate up to closeDate (if grace period allowed) -> GRACE_PERIOD (OPEN)
  if (phaseConfig.allowGracePeriod && todayStr > endDate && todayStr <= closeDate) {
    const graceDaysLeft = dateDiffInDays(closeDate, todayStr);
    return {
      status: PERIOD_STATUS.GRACE_PERIOD,
      isAccessible: true,
      reason: `In grace reporting period. Closes on ${fmtDate(closeDate)} (${graceDaysLeft} day${graceDaysLeft === 1 ? "" : "s"} remaining).`,
      windowDetails: {
        openDate,
        closeDate,
        phase: "grace_period",
        graceDaysLeft,
        phaseConfig,
      },
    };
  }

  // 4. Past Window: Check past reporting allowance
  if (allowanceWindow && allowanceWindow.allowPast) {
    const isPastAllowed = !allowanceWindow.earliestAllowedDate || startDate >= allowanceWindow.earliestAllowedDate;
    if (isPastAllowed) {
      return {
        status: PERIOD_STATUS.AVAILABLE_PAST,
        isAccessible: true,
        reason: `Reporting enabled via past reporting allowance (${allowanceWindow.duration} ${allowanceWindow.unit}).`,
        windowDetails: {
          openDate,
          closeDate,
          phase: "past_allowed",
          phaseConfig,
        },
      };
    }
  }

  // 6. Strictly lock past periods
  return {
    status: PERIOD_STATUS.LOCKED_PAST,
    isAccessible: false,
    reason: `Past reporting window closed on ${closeDate}.`,
    windowDetails: {
      openDate,
      closeDate,
      phase: "locked",
      phaseConfig,
    },
  };
}

/**
 * Classify a report submission according to the assignment's reporting frequency
 * (daily, monthly, quarterly, semi_annual, annual) and optional period bounds.
 */
function classifyReportingPeriod({
  frequencyCode = "daily",
  dateStr,
  periodStartDate = null,
  periodEndDate = null,
  todayStr,
  allowanceWindow,
  license,
  assignment,
  existingReport = null,
  approvedTarget = null,
}) {
  const normFreq = String(frequencyCode || "daily").toLowerCase().trim();

  // If daily: delegate strictly to classifyReportingDate
  if (normFreq === "daily") {
    return classifyReportingDate({
      dateStr,
      todayStr,
      allowanceWindow,
      license,
      assignment,
      existingReport,
      approvedTarget,
    });
  }

  // Common license and assignment checks
  if (!assignment.is_active) {
    return {
      status: PERIOD_STATUS.INACTIVE_ASSIGNMENT,
      isAccessible: false,
      reason: "Production assignment is inactive.",
    };
  }

  if (!approvedTarget) {
    return {
      status: PERIOD_STATUS.NO_APPROVED_TARGET,
      isAccessible: false,
      reason: "Production target has not been approved by the Federal Ministry.",
    };
  }

  // Determine period start and end dates
  let startDate = periodStartDate;
  let endDate = periodEndDate;

  if (!startDate || !endDate) {
    const [yStr, mStr] = dateStr.split("-");
    const year = parseInt(yStr, 10);
    const month = parseInt(mStr, 10);

    if (normFreq === "monthly") {
      const monthRange = getMonthDateRange(year, month);
      startDate = monthRange.startDate;
      endDate = monthRange.endDate;
    } else if (normFreq === "quarterly") {
      const q = getQuarterFromMonth(month);
      const qRange = getQuarterDateRange(year, q);
      startDate = qRange.startDate;
      endDate = qRange.endDate;
    } else if (normFreq === "semi_annual" || normFreq === "half_year") {
      const h = month <= 6 ? 1 : 2;
      const hRange = getHalfYearDateRange(year, h);
      startDate = hRange.startDate;
      endDate = hRange.endDate;
    } else if (normFreq === "annual" || normFreq === "yearly") {
      startDate = `${year}-01-01`;
      endDate = `${year}-12-31`;
    } else {
      startDate = dateStr;
      endDate = dateStr;
    }
  }

  // Check license effective bounds
  if (license) {
    if (license.status !== "active") {
      return {
        status: PERIOD_STATUS.OUTSIDE_LICENSE_PERIOD,
        isAccessible: false,
        reason: `Associated license '${license.license_number}' is not active (${license.status}).`,
      };
    }
    if (license.effective_start_date && endDate < license.effective_start_date) {
      return {
        status: PERIOD_STATUS.OUTSIDE_LICENSE_PERIOD,
        isAccessible: false,
        reason: `Date is earlier than license start date (${license.effective_start_date}).`,
      };
    }
    if (license.effective_end_date && startDate > license.effective_end_date) {
      return {
        status: PERIOD_STATUS.OUTSIDE_LICENSE_PERIOD,
        isAccessible: false,
        reason: `Date exceeds license expiration date (${license.effective_end_date}).`,
      };
    }
  }

  // Check assignment effective bounds
  if (assignment.effective_from && endDate < assignment.effective_from) {
    return {
      status: PERIOD_STATUS.OUTSIDE_LICENSE_PERIOD,
      isAccessible: false,
      reason: `Date is earlier than assignment start date (${assignment.effective_from}).`,
    };
  }
  if (assignment.effective_to && startDate > assignment.effective_to) {
    return {
      status: PERIOD_STATUS.OUTSIDE_LICENSE_PERIOD,
      isAccessible: false,
      reason: `Date exceeds assignment end date (${assignment.effective_to}).`,
    };
  }

  // Existing report check
  if (existingReport) {
    if (existingReport.status === "rejected") {
      return {
        status: PERIOD_STATUS.REJECTED,
        isAccessible: true,
        reason: `Report was rejected. Review comments: ${existingReport.review_comments || "Correction required."}`,
        report: existingReport,
      };
    }
    return {
      status: existingReport.status === "approved" ? PERIOD_STATUS.COMPLETED : PERIOD_STATUS.SUBMITTED,
      isAccessible: false,
      reason: `Report already submitted for this period.`,
      report: existingReport,
    };
  }

  // Classify period range
  return classifyPeriodRange({
    startDate,
    endDate,
    todayStr,
    allowanceWindow,
    license,
    assignment,
    approvedTarget,
    frequency: assignment.reportingFrequency || null,
  });
}

/**
 * Build the full Target-Aligned Reporting Hierarchy for a specific production assignment and year
 */
async function buildTargetAlignedReportingHierarchy({ assignmentId, year = null, dateOverride = null }) {
  const todayStr = getBusinessToday(dateOverride);
  const currentYear = year ? Number(year) : Number(todayStr.slice(0, 4));

  const assignment = await CompanyProductionAssignment.findByPk(assignmentId, {
    include: [
      { model: CompanyReportingPlan, as: "plan", attributes: ["plan_id", "title", "calendar_system", "start_date", "end_date", "status"], required: false },
      { model: CompanyLicense, as: "license" },
      { model: ProductionItem, as: "productionItem" },
      { model: ProductionReportingFrequency, as: "reportingFrequency" },
      { model: GoldMeasurementUnit, as: "defaultReportingUnit" },
    ],
  });

  if (!assignment) {
    const err = new Error("Company production assignment not found.");
    err.status = 404;
    throw err;
  }

  await attachPeriodOpenings(assignment, todayStr);

  const targetDepth = assignment.target_allocation_depth || "quarterly"; // 'annual', 'semi_annual', 'quarterly', 'monthly'
  const reportingFreq = assignment.reportingFrequency ? assignment.reportingFrequency.code : "daily"; // 'daily', 'monthly', 'quarterly', 'semi_annual', 'annual'
  const unitSymbol = assignment.defaultReportingUnit?.symbol || "units";
  const unitName = assignment.defaultReportingUnit?.name || "Standard Unit";

  // Determine effective schedule range from assignment or fallback to calendar year
  let effStart = assignment.effective_from || `${currentYear}-01-01`;
  let effEnd = assignment.effective_to;
  if (!effEnd) {
    if (assignment.effective_from) {
      const [sY, sM, sD] = assignment.effective_from.split("-").map(Number);
      const nextYear = new Date(Date.UTC(sY + 1, sM - 1, sD - 1));
      effEnd = nextYear.toISOString().slice(0, 10);
    } else {
      effEnd = `${currentYear}-12-31`;
    }
  }

  // Fetch approved root target for this assignment that overlaps with [effStart, effEnd]
  const approvedRootTarget = await CompanyProductionTarget.findOne({
    where: {
      assignment_id: assignmentId,
      status: ["approved", "published"],
      target_period_type: "year",
      period_start_date: { [Op.lte]: effEnd },
      period_end_date: { [Op.gte]: effStart },
    },
    order: [["version_number", "DESC"]],
  });

  if (!assignment.effective_from && approvedRootTarget) {
    if (approvedRootTarget.period_start_date) effStart = approvedRootTarget.period_start_date;
    if (approvedRootTarget.period_end_date) effEnd = approvedRootTarget.period_end_date;
  }

  // Fetch all child target allocations for this version
  let periodTargetAllocations = [];
  if (approvedRootTarget) {
    periodTargetAllocations = await CompanyProductionTarget.findAll({
      where: {
        assignment_id: assignmentId,
        version_number: approvedRootTarget.version_number,
        parent_target_id: approvedRootTarget.target_id,
      },
      order: [["period_start_date", "ASC"]],
    });
  }

  // Fetch all reports submitted for this assignment within this effective range
  const reports = await CompanyProductionReport.findAll({
    where: {
      assignment_id: assignmentId,
      report_date: {
        [Op.between]: [effStart, effEnd],
      },
    },
    include: [
      { model: GoldMeasurementUnit, as: "reportedUnit" },
      { model: User, as: "submitter", attributes: ["user_id", "full_name", "email"] },
    ],
    order: [["report_date", "ASC"]],
  });

  const allowanceWindow = calculateAllowanceWindow(assignment, todayStr);
  const license = assignment.license;

  // Calculate annual actual total (excluding superseded/rejected and unapproved revisions)
  let annualActualTotal = 0;
  for (const r of reports) {
    if (r.status === "superseded" || r.status === "rejected") continue;
    if (r.parent_report_id && r.status !== "approved") continue; // Exclude pending revisions from calculation
    annualActualTotal += Number(r.quantity_reported) || 0;
  }

  const annualTargetQuantity = approvedRootTarget ? Number(approvedRootTarget.target_quantity) || 0 : 0;
  const annualAchievementPct = annualTargetQuantity > 0 ? (annualActualTotal / annualTargetQuantity) * 100 : 0;

  const rootLabel = approvedRootTarget?.period_label || `Schedule (${effStart} ~ ${effEnd})`;

  const rootNode = {
    id: approvedRootTarget ? approvedRootTarget.target_id : `annual-${effStart}`,
    level: "annual",
    label: rootLabel,
    year: currentYear,
    startDate: effStart,
    endDate: effEnd,
    targetQuantity: annualTargetQuantity,
    actualQuantity: Number(annualActualTotal.toFixed(4)),
    remainingTarget: Number(Math.max(0, annualTargetQuantity - annualActualTotal).toFixed(4)),
    achievementPct: Number(annualAchievementPct.toFixed(2)),
    unitSymbol,
    unitName,
    targetDepth,
    reportingFrequency: reportingFreq,
    classification: classifyPeriodRange({
      startDate: effStart,
      endDate: effEnd,
      todayStr,
      allowanceWindow,
      license,
      assignment,
      approvedTarget: approvedRootTarget,
      frequency: assignment.reportingFrequency || null,
    }),
    children: [],
  };

  // Primary periods: real calendar periods (target depth, or the reporting frequency
  // when it is coarser than the depth) anchored on the schedule start date.
  const depthMonths = PERIOD_MONTHS[targetDepth] || 3;
  const freqMonths = reportingFreq === "daily" ? 0 : PERIOD_MONTHS[reportingFreq] || 1;
  const primaryMonths = Math.max(depthMonths, freqMonths);
  const effectiveCal = resolveEffectiveCalendarSystem(assignment);
  const configuredIntervals = generateCalendarPeriods(effStart, effEnd, primaryMonths, null, null, effectiveCal);

  // Same number of approved allocations as periods -> use them one-to-one (keeps the
  // approved amounts); otherwise prorate the approved amounts by days.
  const oneToOne = periodTargetAllocations.length === configuredIntervals.length;
  const primaryPeriods = configuredIntervals.map((inv, idx) => {
    const t = oneToOne
      ? {
          quantity: Number(periodTargetAllocations[idx].target_quantity) || 0,
          targetId: periodTargetAllocations[idx].target_id,
        }
      : proratedTarget(inv.period_start_date, inv.period_end_date, periodTargetAllocations, approvedRootTarget);
    return {
      id: `period-${inv.period_start_date}-${inv.period_end_date}`,
      targetId: t.targetId,
      periodCode: inv.period_code,
      label: inv.period_label,
      startDate: inv.period_start_date,
      endDate: inv.period_end_date,
      targetQuantity: t.quantity,
      level: inv.period_type,
    };
  });

  // Iterate over primary periods and build hierarchy nodes
  for (const p of primaryPeriods) {
    const periodReports = reports.filter((r) => r.report_date >= p.startDate && r.report_date <= p.endDate);
    
    // Effective reports for calculations (excluding superseded, rejected, and unapproved revisions)
    const effectivePeriodReports = periodReports.filter((r) => {
      if (r.status === "superseded" || r.status === "rejected") return false;
      if (r.parent_report_id && r.status !== "approved") return false;
      return true;
    });

    const pActualQty = effectivePeriodReports.reduce((sum, r) => sum + (Number(r.quantity_reported) || 0), 0);
    const pAchievement = p.targetQuantity > 0 ? (pActualQty / p.targetQuantity) * 100 : 0;

    let pClassification = classifyPeriodRange({
      startDate: p.startDate,
      endDate: p.endDate,
      todayStr,
      allowanceWindow,
      license,
      assignment,
      approvedTarget: approvedRootTarget,
      frequency: assignment.reportingFrequency || null,
    });

    // Reports are submitted per reporting-frequency period. The primary period is the
    // reporting level when it has the same length as the frequency period.
    const isDirectReportingLevel = freqMonths > 0 && freqMonths === primaryMonths;

    const summarizePeriodReports = (reportsList) => {
      const activeReport =
        reportsList
          .filter(
            (r) =>
              r.status !== "rejected" &&
              r.status !== "superseded" &&
              !(r.parent_report_id && (r.status === "submitted" || r.status === "pending_approval"))
          )
          .sort((a, b) => (b.version_number || 1) - (a.version_number || 1))[0] || null;

      const pendingRevision =
        reportsList
          .filter((r) => r.parent_report_id && (r.status === "submitted" || r.status === "pending_approval"))
          .sort((a, b) => (b.version_number || 1) - (a.version_number || 1))[0] || null;

      const approvedRevision =
        reportsList.find((r) => r.parent_report_id && r.status === "approved") || null;

      const supersededReports = reportsList
        .filter((r) => r.status === "superseded")
        .sort((a, b) => (b.version_number || 1) - (a.version_number || 1));

      const latestRejected =
        reportsList
          .filter((r) => r.status === "rejected")
          .sort((a, b) => (b.version_number || 1) - (a.version_number || 1))[0] || null;

      const hasNewerAmendmentAfterRejection = Boolean(
        latestRejected &&
          ((activeReport && (activeReport.version_number || 1) > (latestRejected.version_number || 1)) ||
            (pendingRevision && (pendingRevision.version_number || 1) > (latestRejected.version_number || 1)))
      );

      const rejectedReport = !hasNewerAmendmentAfterRejection ? latestRejected : null;

      const mapReport = (r) =>
        r
          ? {
              reportId: r.report_id,
              versionNumber: r.version_number || 1,
              quantityReported: Number(r.quantity_reported),
              unitSymbol: r.reportedUnit?.symbol || unitSymbol,
              status: r.status,
              reportDate: r.report_date,
              periodLabel: r.period_label,
              notes: r.notes,
              revisionReason: r.revision_reason || r.notes,
              reviewComments: r.review_comments || null,
              submittedByName: r.submitter?.full_name || "Company Representative",
              attachments: Array.isArray(r.attachments)
                ? r.attachments
                : Array.isArray(r.evidence_attachments)
                ? r.evidence_attachments
                : [],
              createdAt: r.created_at,
              isLocked: r.is_locked !== false,
            }
          : null;

      return {
        activeReport,
        pendingRevision,
        approvedRevision,
        supersededReports,
        rejectedReport,
        mappedActive: mapReport(activeReport),
        mappedPending: mapReport(pendingRevision),
        mappedRejected: mapReport(rejectedReport),
        mappedSuperseded: supersededReports.map(mapReport),
      };
    };

    const pSummary = summarizePeriodReports(periodReports);
    const pActiveReport = pSummary.activeReport;
    const pPendingRevision = pSummary.pendingRevision;

    const wasWindowAccessible = Boolean(pClassification.isAccessible);
    const hasSubmittedReport = Boolean(pActiveReport || pPendingRevision || pSummary.rejectedReport);
    if (hasSubmittedReport) {
      pClassification = {
        status: pActiveReport?.status === "approved" ? PERIOD_STATUS.COMPLETED : PERIOD_STATUS.SUBMITTED,
        isAccessible: wasWindowAccessible,
        reason: wasWindowAccessible
          ? `${pClassification.reason ? `${pClassification.reason} ` : ""}Report submitted.`
          : `Report already submitted for this period (${(pActiveReport || pPendingRevision || pSummary.rejectedReport).quantity_reported} ${unitSymbol}).`,
      };
    }

    const pCanRequestUpdate = Boolean(
      pActiveReport &&
        !pPendingRevision &&
        !pSummary.approvedRevision &&
        !pSummary.rejectedReport
    );
    const pCanAmendRejected = Boolean(pSummary.rejectedReport && !pPendingRevision);

    const pNode = {
      id: p.id,
      level: p.level,
      label: p.label,
      periodCode: p.periodCode,
      startDate: p.startDate,
      endDate: p.endDate,
      targetQuantity: p.targetQuantity,
      actualQuantity: Number(pActualQty.toFixed(4)),
      remainingTarget: Number(Math.max(0, p.targetQuantity - pActualQty).toFixed(4)),
      achievementPct: Number(pAchievement.toFixed(2)),
      unitSymbol,
      classification: pClassification,
      targetPeriodId: p.targetId,
      isReportingLevel: isDirectReportingLevel,
      activeReport: pSummary.mappedActive,
      pendingRevision: pSummary.mappedPending,
      rejectedReport: pSummary.mappedRejected,
      supersededReports: pSummary.mappedSuperseded,
      hasApprovedUpdate: Boolean(pSummary.approvedRevision),
      canRequestUpdate: pCanRequestUpdate,
      canAmendRejected: pCanAmendRejected,
      hasReport: Boolean(pActiveReport || pPendingRevision || pSummary.rejectedReport),
      allowUpdate: Boolean(!pSummary.approvedRevision || pActiveReport?.is_locked === false),
      canUpdate: Boolean(
        pCanRequestUpdate || pCanAmendRejected || pActiveReport?.is_locked === false
      ),
      canPreview: Boolean(pActiveReport || pPendingRevision || pSummary.rejectedReport || pSummary.supersededReports.length > 0),
      children: [],
    };

    // Sub-period decomposition (e.g. daily matrix or monthly breakdown under quarter or half-year)
    if (!isDirectReportingLevel) {
      // Reporting-frequency periods inside this primary period (daily -> months holding the day matrix)
      const subMonths = freqMonths || 1;
      const subMeta = PERIOD_META[subMonths] || { prefix: "M", type: "month" };
      const subIntervals = generateCalendarPeriods(
        p.startDate,
        p.endDate,
        subMonths,
        `${p.periodCode || ""}-${subMeta.prefix}`,
        subMeta.type,
        effectiveCal
      );

      for (const sm of subIntervals) {
        // A grouping period's target is shared equally by its reporting periods
        const subTarget = { targetId: p.targetId };
        const subTargetQty = Number((p.targetQuantity / subIntervals.length).toFixed(4));
        const smReports = reports.filter((r) => r.report_date >= sm.period_start_date && r.report_date <= sm.period_end_date);
        
        const effectiveSmReports = smReports.filter((r) => {
          if (r.status === "superseded" || r.status === "rejected") return false;
          if (r.parent_report_id && r.status !== "approved") return false;
          return true;
        });

        const smActualQty = effectiveSmReports.reduce((sum, r) => sum + (Number(r.quantity_reported) || 0), 0);

        const smSummary = summarizePeriodReports(smReports);
        const smActiveReport = smSummary.activeReport;
        const smPendingRevision = smSummary.pendingRevision;

        let smClassification = classifyPeriodRange({
          startDate: sm.period_start_date,
          endDate: sm.period_end_date,
          todayStr,
          allowanceWindow,
          license,
          assignment,
          approvedTarget: approvedRootTarget,
          frequency: assignment.reportingFrequency || null,
        });

        const smWasWindowAccessible = Boolean(smClassification.isAccessible);
        const smHasSubmittedReport = Boolean(smActiveReport || smPendingRevision || smSummary.rejectedReport);
        if (smHasSubmittedReport) {
          smClassification = {
            status: smActiveReport?.status === "approved" ? PERIOD_STATUS.COMPLETED : PERIOD_STATUS.SUBMITTED,
            isAccessible: smWasWindowAccessible,
            reason: smWasWindowAccessible
              ? `${smClassification.reason ? `${smClassification.reason} ` : ""}Report submitted.`
              : `Report already submitted for this period (${(smActiveReport || smPendingRevision || smSummary.rejectedReport).quantity_reported} ${unitSymbol}).`,
          };
        }

        const smCanRequestUpdate = Boolean(
          smActiveReport &&
            !smPendingRevision &&
            !smSummary.approvedRevision &&
            !smSummary.rejectedReport
        );
        const smCanAmendRejected = Boolean(smSummary.rejectedReport && !smPendingRevision);

        pNode.children.push({
          id: `sub-${sm.period_start_date}-${sm.period_end_date}`,
          level: sm.period_type,
          label: sm.period_label,
          monthKey: sm.period_start_date.slice(0, 7),
          startDate: sm.period_start_date,
          endDate: sm.period_end_date,
          targetQuantity: subTargetQty,
          actualQuantity: Number(smActualQty.toFixed(4)),
          unitSymbol,
          classification: smClassification,
          targetPeriodId: subTarget.targetId,
          isReportingLevel: reportingFreq !== "daily",
          requiresDailyMatrix: reportingFreq === "daily",
          activeReport: smSummary.mappedActive,
          pendingRevision: smSummary.mappedPending,
          rejectedReport: smSummary.mappedRejected,
          supersededReports: smSummary.mappedSuperseded,
          hasApprovedUpdate: Boolean(smSummary.approvedRevision),
          canRequestUpdate: smCanRequestUpdate,
          canAmendRejected: smCanAmendRejected,
          hasReport: Boolean(smActiveReport || smPendingRevision || smSummary.rejectedReport),
          allowUpdate: Boolean(!smSummary.approvedRevision || smActiveReport?.is_locked === false),
          canUpdate: Boolean(
            smCanRequestUpdate || smCanAmendRejected || smActiveReport?.is_locked === false
          ),
          canPreview: Boolean(smActiveReport || smPendingRevision || smSummary.rejectedReport || smSummary.supersededReports.length > 0),
          children: [],
        });
      }
    }

    if (!isDirectReportingLevel && pNode.children.length) {
      pNode.classification = deriveParentClassification(pNode.children, pNode.classification);
    }

    rootNode.children.push(pNode);
  }

  // The schedule node reflects its reporting periods too (open if any period is open)
  if (rootNode.children.length) {
    rootNode.classification = deriveParentClassification(
      rootNode.children.flatMap((c) => (c.children && c.children.length ? c.children : [c])),
      rootNode.classification
    );
  }

  return {
    assignment: {
      assignment_id: assignment.assignment_id,
      company_id: assignment.company_id,
      license_id: assignment.license_id,
      production_item_name: assignment.productionItem?.name,
      license_number: assignment.license?.license_number,
      target_allocation_depth: targetDepth,
      reporting_frequency: reportingFreq,
      unit_symbol: unitSymbol,
      unit_name: unitName,
      allow_past_reporting: assignment.allow_past_reporting,
      past_reporting_duration: assignment.past_reporting_duration,
      past_reporting_unit: assignment.past_reporting_unit,
      is_custom_reporting_window: Boolean(assignment.is_custom_reporting_window),
      reporting_phase_open_days_before: assignment.reporting_phase_open_days_before,
      reporting_phase_close_days_after: assignment.reporting_phase_close_days_after,
      allow_grace_period: assignment.allow_grace_period !== undefined ? Boolean(assignment.allow_grace_period) : true,
      custom_window_notes: assignment.custom_window_notes,
      effective_phase_config: resolveEffectiveCompanyPhaseConfig(assignment.reportingFrequency, assignment),
      allow_report_updates: Boolean(assignment.allow_report_updates),
      effective_from: assignment.effective_from,
      effective_to: assignment.effective_to,
    },
    today: todayStr,
    allowanceWindow,
    approvedTargetVersion: approvedRootTarget ? approvedRootTarget.version_number : null,
    hierarchy: rootNode,
  };
}

/**
 * Build the 7-day weekly calendar matrix for a specific month
 */
async function buildDailyReportingMatrix({ assignmentId, monthStr, dateOverride = null }) {
  const todayStr = getBusinessToday(dateOverride);

  // Parse YYYY-MM
  const [yearStr, mStr] = monthStr.split("-");
  const year = parseInt(yearStr, 10);
  const month = parseInt(mStr, 10);

  const assignment = await CompanyProductionAssignment.findByPk(assignmentId, {
    include: [
      { model: CompanyReportingPlan, as: "plan", attributes: ["plan_id", "title", "calendar_system", "start_date", "end_date", "status"], required: false },
      { model: CompanyLicense, as: "license" },
      { model: ProductionItem, as: "productionItem" },
      { model: ProductionReportingFrequency, as: "reportingFrequency" },
      { model: GoldMeasurementUnit, as: "defaultReportingUnit" },
    ],
  });

  if (!assignment) {
    const err = new Error("Company production assignment not found.");
    err.status = 404;
    throw err;
  }

  await attachPeriodOpenings(assignment, todayStr);

  // Days in month
  const totalDaysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const startDate = `${yearStr}-${mStr.padStart(2, "0")}-01`;
  const endDate = `${yearStr}-${mStr.padStart(2, "0")}-${String(totalDaysInMonth).padStart(2, "0")}`;

  // Find approved target overlapping with this month
  const approvedRootTarget = await CompanyProductionTarget.findOne({
    where: {
      assignment_id: assignmentId,
      status: ["approved", "published"],
      target_period_type: "year",
      period_start_date: { [Op.lte]: endDate },
      period_end_date: { [Op.gte]: startDate },
    },
    order: [["version_number", "DESC"]],
  });

  const allowanceWindow = calculateAllowanceWindow(assignment, todayStr);
  const license = assignment.license;
  const unitSymbol = assignment.defaultReportingUnit?.symbol || "units";

  // Fetch reports for this month
  const existingReports = await CompanyProductionReport.findAll({
    where: {
      assignment_id: assignmentId,
      report_date: { [Op.between]: [startDate, endDate] },
    },
    include: [
      { model: GoldMeasurementUnit, as: "reportedUnit" },
      { model: User, as: "submitter", attributes: ["user_id", "full_name", "email"] },
    ],
  });

  const reportsByDate = {};
  for (const r of existingReports) {
    reportsByDate[r.report_date] = r;
  }

  // Determine starting day of week for day 1 (1 = Monday ... 7 = Sunday)
  const firstDayObj = new Date(Date.UTC(year, month - 1, 1));
  let startDayOfWeek = firstDayObj.getUTCDay();
  if (startDayOfWeek === 0) startDayOfWeek = 7; // Sunday to 7

  const weeks = [];
  let currentWeek = {
    weekNumber: 1,
    days: [],
    weekActualTotal: 0,
    reportedCount: 0,
    availableCount: 0,
    lockedCount: 0,
  };

  // Add padding days for days before day 1 in the first week
  for (let p = 1; p < startDayOfWeek; p++) {
    currentWeek.days.push({
      isPadding: true,
      dayNumber: null,
      date: null,
    });
  }

  for (let day = 1; day <= totalDaysInMonth; day++) {
    const dayStr = String(day).padStart(2, "0");
    const dateStr = `${yearStr}-${mStr.padStart(2, "0")}-${dayStr}`;
    const report = reportsByDate[dateStr] || null;

    const classification = classifyReportingDate({
      dateStr,
      todayStr,
      allowanceWindow,
      license,
      assignment,
      existingReport: report,
      approvedTarget: approvedRootTarget,
    });

    const isReported = Boolean(report);
    const qty = isReported ? Number(report.quantity_reported) || 0 : 0;

    if (isReported) {
      currentWeek.weekActualTotal += qty;
      currentWeek.reportedCount += 1;
    } else if (classification.isAccessible) {
      currentWeek.availableCount += 1;
    } else {
      currentWeek.lockedCount += 1;
    }

    currentWeek.days.push({
      isPadding: false,
      dayNumber: day,
      date: dateStr,
      isToday: dateStr === todayStr,
      classification: classification.status,
      isAccessible: classification.isAccessible,
      reason: classification.reason,
      report: report
        ? {
            report_id: report.report_id,
            quantity_reported: Number(report.quantity_reported),
            unit_symbol: report.reportedUnit?.symbol || unitSymbol,
            status: report.status,
            notes: report.notes,
            submitted_by_name: report.submitter
              ? report.submitter.full_name || `${report.submitter.first_name || ""} ${report.submitter.last_name || ""}`.trim() || "Company Representative"
              : "Company Representative",
            created_at: report.created_at,
          }
        : null,
    });

    if (currentWeek.days.length === 7) {
      currentWeek.weekActualTotal = Number(currentWeek.weekActualTotal.toFixed(4));
      weeks.push(currentWeek);
      currentWeek = {
        weekNumber: weeks.length + 1,
        days: [],
        weekActualTotal: 0,
        reportedCount: 0,
        availableCount: 0,
        lockedCount: 0,
      };
    }
  }

  // Add trailing padding days to fill the last week to 7 days
  if (currentWeek.days.length > 0) {
    while (currentWeek.days.length < 7) {
      currentWeek.days.push({
        isPadding: true,
        dayNumber: null,
        date: null,
      });
    }
    currentWeek.weekActualTotal = Number(currentWeek.weekActualTotal.toFixed(4));
    weeks.push(currentWeek);
  }

  let monthReportedTotal = 0;
  for (const w of weeks) {
    monthReportedTotal += w.weekActualTotal;
  }

  return {
    assignmentId,
    month: monthStr,
    monthName: `${MONTH_NAMES[month - 1]} ${year}`,
    today: todayStr,
    allowanceWindow,
    unitSymbol,
    monthReportedTotal: Number(monthReportedTotal.toFixed(4)),
    weeks,
  };
}

module.exports = {
  PERIOD_STATUS,
  getBusinessToday,
  calculateAllowanceWindow,
  resolveEffectiveCompanyPhaseConfig,
  classifyReportingDate,
  classifyPeriodRange,
  classifyReportingPeriod,
  getMonthDateRange,
  getQuarterDateRange,
  getHalfYearDateRange,
  buildTargetAlignedReportingHierarchy,
  buildDailyReportingMatrix,
  generateCalendarPeriods,
  resolveAssignmentRange,
  resolveReportingPeriodForDate,
  attachPeriodOpenings,
  PERIOD_MONTHS,
};

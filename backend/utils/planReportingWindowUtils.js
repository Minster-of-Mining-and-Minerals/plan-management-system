"use strict";

const DEFAULT_REPORTING_WINDOW_RULES = {
  quarterly: {
    reporting_phase_open_days_before: 15,
    reporting_phase_close_days_after: 15,
    allow_grace_period: true,
    phase_description: "Quarterly reporting opens 15 days before quarter end with a 15-day grace window.",
  },
  semi_annual: {
    reporting_phase_open_days_before: 20,
    reporting_phase_close_days_after: 20,
    allow_grace_period: true,
    phase_description: "Semi-annual reporting opens 20 days before period end with a 20-day grace window.",
  },
  monthly: {
    reporting_phase_open_days_before: 5,
    reporting_phase_close_days_after: 5,
    allow_grace_period: true,
    phase_description: "Monthly reporting opens 5 days before month end with a 5-day grace window.",
  },
  custom: {
    reporting_phase_open_days_before: 10,
    reporting_phase_close_days_after: 10,
    allow_grace_period: true,
    phase_description: "Custom period reporting opens 10 days before period end with a 10-day grace window.",
  },
};

function sanitizeWindowRule(raw, fallback) {
  const src = raw && typeof raw === "object" ? raw : {};
  const fb = fallback || DEFAULT_REPORTING_WINDOW_RULES.quarterly;
  const openDays = Number(src.reporting_phase_open_days_before);
  const closeDays = Number(src.reporting_phase_close_days_after);
  return {
    reporting_phase_open_days_before:
      Number.isFinite(openDays) && openDays >= 0 ? Math.min(180, Math.floor(openDays)) : fb.reporting_phase_open_days_before,
    reporting_phase_close_days_after:
      Number.isFinite(closeDays) && closeDays >= 0 ? Math.min(180, Math.floor(closeDays)) : fb.reporting_phase_close_days_after,
    allow_grace_period:
      typeof src.allow_grace_period === "boolean" ? src.allow_grace_period : fb.allow_grace_period,
    phase_description:
      typeof src.phase_description === "string" && src.phase_description.trim()
        ? src.phase_description.trim().slice(0, 255)
        : fb.phase_description,
  };
}

function normalizeReportingWindowConfigs(rawConfigs) {
  const src = rawConfigs && typeof rawConfigs === "object" ? rawConfigs : {};
  const result = {
    quarterly: sanitizeWindowRule(src.quarterly, DEFAULT_REPORTING_WINDOW_RULES.quarterly),
    semi_annual: sanitizeWindowRule(src.semi_annual, DEFAULT_REPORTING_WINDOW_RULES.semi_annual),
    monthly: sanitizeWindowRule(src.monthly, DEFAULT_REPORTING_WINDOW_RULES.monthly),
    custom: sanitizeWindowRule(src.custom, DEFAULT_REPORTING_WINDOW_RULES.custom),
    periods: {},
  };

  if (src.periods && typeof src.periods === "object") {
    for (const [label, override] of Object.entries(src.periods)) {
      const cleanLabel = String(label || "").trim();
      if (!cleanLabel || !override || typeof override !== "object") continue;
      result.periods[cleanLabel] = sanitizeWindowRule(override, DEFAULT_REPORTING_WINDOW_RULES.quarterly);
    }
  }

  return result;
}

function resolveEffectivePeriodWindowRule(config, breakdownMode, periodLabel) {
  const mode = ["quarterly", "semi_annual", "monthly", "custom"].includes(breakdownMode)
    ? breakdownMode
    : "quarterly";
  const normalized = normalizeReportingWindowConfigs(config?.reporting_window_configs);
  const modeDefault = normalized[mode] || DEFAULT_REPORTING_WINDOW_RULES.quarterly;
  const cleanLabel = String(periodLabel || "").trim();
  if (cleanLabel && normalized.periods && normalized.periods[cleanLabel]) {
    return normalized.periods[cleanLabel];
  }
  return modeDefault;
}

function toIsoDateOnly(dateObj) {
  if (!dateObj) return null;
  if (typeof dateObj === "string") {
    return dateObj.slice(0, 10);
  }
  return new Date(dateObj).toISOString().slice(0, 10);
}

function addDaysIso(isoDateStr, days) {
  const [y, m, d] = isoDateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function diffDaysIso(fromIso, toIso) {
  const [y1, m1, d1] = fromIso.split("-").map(Number);
  const [y2, m2, d2] = toIso.split("-").map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86400000);
}

function evaluateReportingWindowForPeriod({
  periodStartDate,
  periodEndDate,
  rule,
  todayStr = null,
}) {
  const endIso = toIsoDateOnly(periodEndDate);
  const startIso = toIsoDateOnly(periodStartDate);
  if (!endIso) {
    return {
      window_status: "OPEN",
      can_edit_actuals: true,
      is_locked: false,
      window_open_date: startIso,
      window_close_date: null,
      allow_grace_period: true,
      days_until_open: 0,
      days_remaining: null,
      days_since_closed: null,
    };
  }

  const today = todayStr || new Date().toISOString().slice(0, 10);
  const openDays = Number(rule?.reporting_phase_open_days_before ?? 0);
  const closeDays = Number(rule?.reporting_phase_close_days_after ?? 0);
  const allowGrace = rule?.allow_grace_period !== false;

  const openDate = addDaysIso(endIso, -openDays);
  const closeDate = allowGrace ? addDaysIso(endIso, closeDays) : endIso;

  if (today < openDate) {
    return {
      window_status: "LOCKED_FUTURE",
      can_edit_actuals: false,
      is_locked: true,
      window_open_date: openDate,
      window_close_date: closeDate,
      allow_grace_period: allowGrace,
      days_until_open: Math.max(0, diffDaysIso(today, openDate)),
      days_remaining: null,
      days_since_closed: null,
    };
  }

  if (today <= endIso) {
    return {
      window_status: "OPEN",
      can_edit_actuals: true,
      is_locked: false,
      window_open_date: openDate,
      window_close_date: closeDate,
      allow_grace_period: allowGrace,
      days_until_open: 0,
      days_remaining: Math.max(0, diffDaysIso(today, closeDate)),
      days_since_closed: null,
    };
  }

  if (allowGrace && today <= closeDate) {
    return {
      window_status: "GRACE_PERIOD",
      can_edit_actuals: true,
      is_locked: false,
      window_open_date: openDate,
      window_close_date: closeDate,
      allow_grace_period: allowGrace,
      days_until_open: 0,
      days_remaining: Math.max(0, diffDaysIso(today, closeDate)),
      days_since_closed: null,
    };
  }

  return {
    window_status: "LOCKED_PAST",
    can_edit_actuals: false,
    is_locked: true,
    window_open_date: openDate,
    window_close_date: closeDate,
    allow_grace_period: allowGrace,
    days_until_open: null,
    days_remaining: 0,
    days_since_closed: Math.max(0, diffDaysIso(closeDate, today)),
  };
}

module.exports = {
  DEFAULT_REPORTING_WINDOW_RULES,
  normalizeReportingWindowConfigs,
  resolveEffectivePeriodWindowRule,
  evaluateReportingWindowForPeriod,
};

"use strict";

const { v4: uuidv4 } = require("uuid");
const { Op } = require("sequelize");
const {
  GclReportingPlan,
  GclProductionItem,
  GclProductionAssignment,
  GclPeriodOpening,
  GclReportObservation,
  GclDailyReport,
  GclProducer,
  GclFacility,
  GclCategory,
  ProductionReportingFrequency,
  GoldMeasurementUnit,
  User,
} = require("../../models");

const {
  convertEthiopianToGregorian,
  convertGregorianToEthiopian,
  getEthiopianDaysInMonth,
} = require("../../utils/calendarUtils");

const EC_FISCAL_MONTH_LABELS = [
  "Hamle",
  "Nehase & Pagume",
  "Meskerem",
  "Tikimt",
  "Hidar",
  "Tahsas",
  "Tir",
  "Yekatit",
  "Megabit",
  "Miyazya",
  "Ginbot",
  "Sene",
];

function toDateOnly(d) {
  if (!d) return null;
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return null;
  return dt.toISOString().slice(0, 10);
}

function addDays(dateStr, days) {
  const dt = new Date(`${dateStr}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + Number(days || 0));
  return dt.toISOString().slice(0, 10);
}

function diffDays(aStr, bStr) {
  const a = new Date(`${aStr}T00:00:00Z`).getTime();
  const b = new Date(`${bStr}T00:00:00Z`).getTime();
  return Math.round((a - b) / 86400000);
}

function getZonedDateAndHour(timeZone = "Africa/Addis_Ababa") {
  const now = new Date();
  let tz = timeZone || "Africa/Addis_Ababa";
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hour12: false,
    }).formatToParts(now);
    const get = (t) => parts.find((p) => p.type === t)?.value || "00";
    return {
      dateStr: `${get("year")}-${get("month")}-${get("day")}`,
      hour: Number(get("hour")) % 24,
    };
  } catch {
    return {
      dateStr: toDateOnly(now),
      hour: now.getUTCHours(),
    };
  }
}

/**
 * Compute current reporting period & window state from a ProductionReportingFrequency.
 * Uses operational_day_start_hour (default 08:00) in operational_timezone (default Africa/Addis_Ababa) for daily frequency.
 */
function computeCurrentWindowState(assignment, activeOpenings = []) {
  const { dateStr: todayStr, hour: localHour } = getZonedDateAndHour(
    assignment.operational_timezone || "Africa/Addis_Ababa"
  );
  const freq = assignment.reportingFrequency;
  const code = String(freq?.code || "daily").toLowerCase();
  const openBefore = Number(freq?.reporting_phase_open_days_before ?? 0);
  const closeAfter = Number(freq?.reporting_phase_close_days_after ?? 1);
  const allowGrace = freq?.allow_grace_period !== false;

  let periodStart = todayStr;
  let periodEnd = todayStr;
  let periodKey = todayStr;
  let periodLabel = todayStr;

  if (code === "daily" || Number(freq?.interval_days) === 1) {
    // Operational day 08:00 -> 08:00 next day: before startHour in configured timezone, operational date is yesterday
    const startHour = Number(assignment.operational_day_start_hour ?? 8);
    const opDate = localHour < startHour ? addDays(todayStr, -1) : todayStr;
    periodStart = opDate;
    periodEnd = opDate;
    periodKey = opDate;
    periodLabel = `${opDate} (${String(startHour).padStart(2, "0")}:00–${String(startHour).padStart(2, "0")}:00)`;
  } else if (code === "weekly" || Number(freq?.interval_days) === 7) {
    const dt = new Date(`${todayStr}T00:00:00Z`);
    const day = dt.getUTCDay(); // 0=Sun..6=Sat
    const mondayOffset = day === 0 ? -6 : 1 - day;
    periodStart = addDays(todayStr, mondayOffset);
    periodEnd = addDays(periodStart, 6);
    periodKey = `${periodStart}_to_${periodEnd}`;
    periodLabel = `Week ${periodStart} to ${periodEnd}`;
  } else if (code === "monthly" || Number(freq?.interval_days) === 30) {
    const [y, m] = todayStr.split("-");
    const lastDay = new Date(Date.UTC(Number(y), Number(m), 0)).getUTCDate();
    periodStart = `${y}-${m}-01`;
    periodEnd = `${y}-${m}-${String(lastDay).padStart(2, "0")}`;
    periodKey = `${y}-${m}`;
    periodLabel = `${y}-${m}`;
  } else if (code === "quarterly" || Number(freq?.interval_days) === 90) {
    const [y, m] = todayStr.split("-");
    const q = Math.floor((Number(m) - 1) / 3) + 1;
    const startM = String((q - 1) * 3 + 1).padStart(2, "0");
    const endM = String(q * 3).padStart(2, "0");
    const lastDay = new Date(Date.UTC(Number(y), Number(endM), 0)).getUTCDate();
    periodStart = `${y}-${startM}-01`;
    periodEnd = `${y}-${endM}-${String(lastDay).padStart(2, "0")}`;
    periodKey = `${y}-Q${q}`;
    periodLabel = `${y} Q${q}`;
  } else {
    const [y] = todayStr.split("-");
    periodStart = `${y}-01-01`;
    periodEnd = `${y}-12-31`;
    periodKey = `${y}`;
    periodLabel = `Year ${y}`;
  }

  const windowOpenDate = addDays(periodStart, -openBefore);
  const regularCloseDate = periodEnd;
  const graceCloseDate = allowGrace ? addDays(periodEnd, closeAfter) : periodEnd;

  const manualOpening = activeOpenings.find(
    (o) =>
      !o.revoked_at &&
      o.open_until >= todayStr &&
      o.period_start_date <= periodEnd &&
      o.period_end_date >= periodStart
  );

  let windowStatus = "locked";
  let isOpen = false;
  let daysUntilOpen = 0;
  let daysUntilClose = 0;

  if (manualOpening) {
    windowStatus = "open";
    isOpen = true;
    daysUntilClose = Math.max(0, diffDays(manualOpening.open_until, todayStr));
  } else if (todayStr < windowOpenDate) {
    windowStatus = "upcoming";
    isOpen = false;
    daysUntilOpen = diffDays(windowOpenDate, todayStr);
  } else if (todayStr <= regularCloseDate) {
    windowStatus = "open";
    isOpen = true;
    daysUntilClose = Math.max(0, diffDays(graceCloseDate, todayStr));
  } else if (todayStr <= graceCloseDate) {
    windowStatus = "grace";
    isOpen = true;
    daysUntilClose = Math.max(0, diffDays(graceCloseDate, todayStr));
  } else {
    windowStatus = "locked";
    isOpen = false;
  }

  return {
    period_key: periodKey,
    period_start_date: periodStart,
    period_end_date: periodEnd,
    period_label: periodLabel,
    window_open_date: windowOpenDate,
    window_close_date: graceCloseDate,
    window_status: windowStatus,
    is_open: isOpen,
    days_until_open: daysUntilOpen,
    days_until_close: daysUntilClose,
  };
}

function computeConversions(valueNumeric, conversionRulesJson = []) {
  if (valueNumeric === null || valueNumeric === undefined || Number.isNaN(Number(valueNumeric))) {
    return {};
  }
  const num = Number(valueNumeric);
  const out = {};
  const rules = Array.isArray(conversionRulesJson) ? conversionRulesJson : [];
  for (const rule of rules) {
    if (String(rule.status || "active").toLowerCase() !== "active") continue;
    const factor = Number(rule.factor);
    if (!Number.isFinite(factor)) continue;
    const key = rule.target_unit_code || rule.target_symbol;
    if (key) {
      out[key] = Number((num * factor).toFixed(4));
    }
  }
  return out;
}

/* ===========================
 * 1. REPORTING PLANS
 * =========================== */
exports.listReportingPlans = async (req, res) => {
  try {
    const where = {};
    if (req.user?.is_gcl_producer) {
      where.status = { [Op.in]: ["initiated", "closed"] };
    } else if (req.query.status) {
      where.status = req.query.status;
    }

    const plans = await GclReportingPlan.findAll({
      where,
      include: [
        {
          model: GclProductionAssignment,
          as: "assignments",
          required: false,
          attributes: ["assignment_id", "gcl_producer_id", "is_active"],
          ...(req.user?.is_gcl_producer
            ? { where: { gcl_producer_id: req.user.gcl_producer_id } }
            : {}),
        },
      ],
      order: [["created_at", "DESC"]],
    });

    const todayStr = toDateOnly(new Date());
    const data = plans.map((p) => {
      const json = p.toJSON();
      const effectiveEnd = json.extended_until || json.end_date;
      const daysLeft = effectiveEnd ? diffDays(effectiveEnd, todayStr) : null;
      return {
        ...json,
        assignments_count: (json.assignments || []).length,
        days_left: daysLeft,
      };
    });

    return res.json({ success: true, data });
  } catch (err) {
    console.error("listReportingPlans error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.createReportingPlan = async (req, res) => {
  try {
    const { title, description, duration_years, calendar_system, start_date, end_date } = req.body;
    if (!title || !start_date || !end_date) {
      return res.status(400).json({ success: false, message: "Title, start_date, and end_date are required." });
    }
    const plan = await GclReportingPlan.create({
      plan_id: uuidv4(),
      title: title.trim(),
      description: description || null,
      duration_years: Number(duration_years || 1),
      calendar_system: calendar_system || "GC",
      start_date,
      end_date,
      status: "draft",
      is_active: true,
      created_by: req.user?.user_id || null,
    });
    return res.status(201).json({ success: true, data: plan });
  } catch (err) {
    console.error("createReportingPlan error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.updateReportingPlan = async (req, res) => {
  try {
    const plan = await GclReportingPlan.findByPk(req.params.planId);
    if (!plan) return res.status(404).json({ success: false, message: "Plan not found." });
    const { title, description, duration_years, calendar_system, start_date, end_date } = req.body;
    await plan.update({
      title: title !== undefined ? title.trim() : plan.title,
      description: description !== undefined ? description : plan.description,
      duration_years: duration_years !== undefined ? Number(duration_years) : plan.duration_years,
      calendar_system: calendar_system || plan.calendar_system,
      start_date: start_date || plan.start_date,
      end_date: end_date || plan.end_date,
      updated_by: req.user?.user_id || null,
    });
    return res.json({ success: true, data: plan });
  } catch (err) {
    console.error("updateReportingPlan error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.deleteReportingPlan = async (req, res) => {
  try {
    const plan = await GclReportingPlan.findByPk(req.params.planId);
    if (!plan) return res.status(404).json({ success: false, message: "Plan not found." });
    await plan.destroy();
    return res.json({ success: true, message: "Plan deleted." });
  } catch (err) {
    console.error("deleteReportingPlan error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.initiateReportingPlan = async (req, res) => {
  try {
    const plan = await GclReportingPlan.findByPk(req.params.planId);
    if (!plan) return res.status(404).json({ success: false, message: "Plan not found." });
    await plan.update({
      status: "initiated",
      initiated_at: new Date(),
      initiated_by: req.user?.user_id || null,
      updated_by: req.user?.user_id || null,
    });
    return res.json({ success: true, data: plan, message: "Reporting plan initiated." });
  } catch (err) {
    console.error("initiateReportingPlan error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.closeReportingPlan = async (req, res) => {
  try {
    const plan = await GclReportingPlan.findByPk(req.params.planId);
    if (!plan) return res.status(404).json({ success: false, message: "Plan not found." });
    await plan.update({
      status: "closed",
      closed_at: new Date(),
      closed_by: req.user?.user_id || null,
      updated_by: req.user?.user_id || null,
    });
    return res.json({ success: true, data: plan, message: "Reporting plan closed." });
  } catch (err) {
    console.error("closeReportingPlan error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.extendReportingPlan = async (req, res) => {
  try {
    const plan = await GclReportingPlan.findByPk(req.params.planId);
    if (!plan) return res.status(404).json({ success: false, message: "Plan not found." });
    const { extended_until, days } = req.body;
    let nextDate = extended_until;
    if (!nextDate && days) {
      const base = plan.extended_until || plan.end_date;
      nextDate = addDays(base, Number(days));
    }
    if (!nextDate) {
      return res.status(400).json({ success: false, message: "Provide extended_until or days." });
    }
    await plan.update({
      extended_until: nextDate,
      status: plan.status === "closed" ? "initiated" : plan.status,
      updated_by: req.user?.user_id || null,
    });
    return res.json({ success: true, data: plan, message: "Plan extended." });
  } catch (err) {
    console.error("extendReportingPlan error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.duplicateReportingPlan = async (req, res) => {
  const t = await GclReportingPlan.sequelize.transaction();
  try {
    const source = await GclReportingPlan.findByPk(req.params.planId, {
      include: [{ model: GclProductionAssignment, as: "assignments" }],
      transaction: t,
    });
    if (!source) {
      await t.rollback();
      return res.status(404).json({ success: false, message: "Plan not found." });
    }

    const { title, start_date, end_date, copy_assignments = true } = req.body;
    const newStart = start_date || addDays(source.end_date, 1);
    const newEnd = end_date || addDays(newStart, 364);

    const clonedPlan = await GclReportingPlan.create(
      {
        plan_id: uuidv4(),
        title: title?.trim() || `${source.title} (Copy)`,
        description: source.description,
        duration_years: source.duration_years,
        calendar_system: source.calendar_system,
        start_date: newStart,
        end_date: newEnd,
        status: "draft",
        is_active: true,
        created_by: req.user?.user_id || null,
      },
      { transaction: t }
    );

    if (copy_assignments && source.assignments?.length) {
      for (const a of source.assignments) {
        await GclProductionAssignment.create(
          {
            assignment_id: uuidv4(),
            plan_id: clonedPlan.plan_id,
            gcl_producer_id: a.gcl_producer_id,
            facility_id: a.facility_id,
            production_item_id: a.production_item_id,
            reporting_frequency_id: a.reporting_frequency_id,
            default_unit_id: a.default_unit_id,
            requires_target: a.requires_target,
            operational_day_start_hour: a.operational_day_start_hour,
            operational_timezone: a.operational_timezone || "Africa/Addis_Ababa",
            notes: a.notes,
            is_active: true,
            created_by: req.user?.user_id || null,
          },
          { transaction: t }
        );
      }
    }

    await t.commit();
    return res.status(201).json({ success: true, data: clonedPlan });
  } catch (err) {
    await t.rollback();
    console.error("duplicateReportingPlan error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

/* ===========================
 * 2. GCL PRODUCTION ITEMS
 * =========================== */
exports.listProductionItems = async (req, res) => {
  try {
    const where = {};
    if (req.query.category) where.category = req.query.category;
    if (req.query.is_active !== undefined) where.is_active = req.query.is_active === "true";

    const items = await GclProductionItem.findAll({
      where,
      include: [
        {
          model: GoldMeasurementUnit,
          as: "primaryUnit",
          attributes: ["unit_id", "name", "code", "symbol"],
        },
      ],
      order: [
        ["sort_order", "ASC"],
        ["name", "ASC"],
      ],
    });
    return res.json({ success: true, data: items });
  } catch (err) {
    console.error("listProductionItems error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.createProductionItem = async (req, res) => {
  try {
    const {
      code,
      name,
      category,
      primary_unit_id,
      aggregation_type,
      allow_negative,
      allow_status_values,
      conversion_rules_json,
      sort_order,
      description,
    } = req.body;
    if (!code || !name) {
      return res.status(400).json({ success: false, message: "Code and name are required." });
    }
    const item = await GclProductionItem.create({
      item_id: uuidv4(),
      code: code.trim().toUpperCase(),
      name: name.trim(),
      category: category || "gas_production",
      primary_unit_id: primary_unit_id || null,
      aggregation_type: aggregation_type || "sum",
      allow_negative: Boolean(allow_negative),
      allow_status_values: Boolean(allow_status_values),
      conversion_rules_json: Array.isArray(conversion_rules_json) ? conversion_rules_json : [],
      sort_order: Number(sort_order || 0),
      description: description || null,
      is_active: true,
    });
    return res.status(201).json({ success: true, data: item });
  } catch (err) {
    console.error("createProductionItem error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.updateProductionItem = async (req, res) => {
  try {
    const item = await GclProductionItem.findByPk(req.params.itemId);
    if (!item) return res.status(404).json({ success: false, message: "Production item not found." });
    await item.update({
      ...req.body,
      code: req.body.code ? req.body.code.trim().toUpperCase() : item.code,
      name: req.body.name ? req.body.name.trim() : item.name,
    });
    return res.json({ success: true, data: item });
  } catch (err) {
    console.error("updateProductionItem error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.deleteProductionItem = async (req, res) => {
  try {
    const item = await GclProductionItem.findByPk(req.params.itemId);
    if (!item) return res.status(404).json({ success: false, message: "Production item not found." });
    await item.destroy();
    return res.json({ success: true, message: "Production item deleted." });
  } catch (err) {
    console.error("deleteProductionItem error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

/* ===========================
 * 3. GCL PRODUCTION ASSIGNMENTS
 * =========================== */
exports.listAssignments = async (req, res) => {
  try {
    const where = {};
    if (req.query.plan_id) where.plan_id = req.query.plan_id;
    if (req.user?.is_gcl_producer) {
      where.gcl_producer_id = req.user.gcl_producer_id;
    } else if (req.query.gcl_producer_id) {
      where.gcl_producer_id = req.query.gcl_producer_id;
    }
    if (req.query.facility_id) where.facility_id = req.query.facility_id;
    if (req.query.reporting_frequency_id) where.reporting_frequency_id = req.query.reporting_frequency_id;

    const assignments = await GclProductionAssignment.findAll({
      where,
      include: [
        { model: GclReportingPlan, as: "plan" },
        { model: GclProducer, as: "gclProducer", attributes: ["producer_id", "name", "code"] },
        { model: GclFacility, as: "facility", attributes: ["facility_id", "name", "code", "facility_type"] },
        {
          model: GclProductionItem,
          as: "productionItem",
          include: [{ model: GoldMeasurementUnit, as: "primaryUnit", attributes: ["unit_id", "name", "code", "symbol"] }],
        },
        { model: ProductionReportingFrequency, as: "reportingFrequency" },
        { model: GoldMeasurementUnit, as: "defaultUnit", attributes: ["unit_id", "name", "code", "symbol"] },
        { model: GclPeriodOpening, as: "periodOpenings", required: false },
      ],
      order: [["created_at", "DESC"]],
    });

    const assignmentIds = assignments.map((a) => a.assignment_id);
    const reports = assignmentIds.length
      ? await GclDailyReport.findAll({
          where: { assignment_id: { [Op.in]: assignmentIds } },
          order: [["created_at", "DESC"]],
        })
      : [];

    const data = assignments.map((a) => {
      const json = a.toJSON();
      const windowState = computeCurrentWindowState(json, json.periodOpenings || []);
      const currentReport = reports.find(
        (r) => r.assignment_id === json.assignment_id && r.period_key === windowState.period_key
      );
      return {
        ...json,
        window_state: windowState,
        current_report: currentReport || null,
      };
    });

    return res.json({ success: true, data });
  } catch (err) {
    console.error("listAssignments error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.createAssignment = async (req, res) => {
  const t = await GclProductionAssignment.sequelize.transaction();
  try {
    const {
      plan_id,
      gcl_producer_id,
      facility_id,
      production_item_id,
      production_item_ids,
      reporting_frequency_id,
      default_unit_id,
      requires_target,
      operational_day_start_hour,
      operational_timezone,
      notes,
    } = req.body;

    const itemIds = Array.isArray(production_item_ids) && production_item_ids.length
      ? production_item_ids
      : production_item_id
      ? [production_item_id]
      : [];

    if (!plan_id || !gcl_producer_id || itemIds.length === 0 || !reporting_frequency_id) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message: "plan_id, gcl_producer_id, reporting_frequency_id, and at least one production item are required.",
      });
    }

    const created = [];
    for (const itemId of itemIds) {
      const existing = await GclProductionAssignment.findOne({
        where: {
          plan_id,
          gcl_producer_id,
          facility_id: facility_id || null,
          production_item_id: itemId,
        },
        transaction: t,
      });
      if (existing) continue;

      const item = await GclProductionItem.findByPk(itemId, { transaction: t });
      const record = await GclProductionAssignment.create(
        {
          assignment_id: uuidv4(),
          plan_id,
          gcl_producer_id,
          facility_id: facility_id || null,
          production_item_id: itemId,
          reporting_frequency_id,
          default_unit_id: default_unit_id || item?.primary_unit_id || null,
          requires_target: Boolean(requires_target),
          operational_day_start_hour: Number(operational_day_start_hour ?? 8),
          operational_timezone: operational_timezone || "Africa/Addis_Ababa",
          notes: notes || null,
          is_active: true,
          created_by: req.user?.user_id || null,
        },
        { transaction: t }
      );
      created.push(record);
    }

    await t.commit();
    return res.status(201).json({ success: true, data: created, count: created.length });
  } catch (err) {
    await t.rollback();
    console.error("createAssignment error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.updateAssignment = async (req, res) => {
  try {
    const assignment = await GclProductionAssignment.findByPk(req.params.assignmentId);
    if (!assignment) return res.status(404).json({ success: false, message: "Assignment not found." });
    await assignment.update(req.body);
    return res.json({ success: true, data: assignment });
  } catch (err) {
    console.error("updateAssignment error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.deleteAssignment = async (req, res) => {
  try {
    const assignment = await GclProductionAssignment.findByPk(req.params.assignmentId);
    if (!assignment) return res.status(404).json({ success: false, message: "Assignment not found." });
    await assignment.destroy();
    return res.json({ success: true, message: "Assignment deleted." });
  } catch (err) {
    console.error("deleteAssignment error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

/* ===========================
 * 4. PERIOD WINDOWS & LOCKING
 * =========================== */
exports.getAssignmentWindows = async (req, res) => {
  try {
    const assignment = await GclProductionAssignment.findByPk(req.params.assignmentId, {
      include: [
        { model: GclReportingPlan, as: "plan" },
        { model: ProductionReportingFrequency, as: "reportingFrequency" },
        { model: GclPeriodOpening, as: "periodOpenings" },
      ],
    });
    if (!assignment) return res.status(404).json({ success: false, message: "Assignment not found." });

    const { dateStr: todayStr, hour: localHour } = getZonedDateAndHour(
      assignment.operational_timezone || "Africa/Addis_Ababa"
    );
    const freq = assignment.reportingFrequency;
    const code = String(freq?.code || "daily").toLowerCase();
    const openBefore = Number(freq?.reporting_phase_open_days_before ?? 0);
    const closeAfter = Number(freq?.reporting_phase_close_days_after ?? 1);
    const allowGrace = freq?.allow_grace_period !== false;
    const startHour = Number(assignment.operational_day_start_hour ?? 8);
    const opDateToday = localHour < startHour ? addDays(todayStr, -1) : todayStr;
    const planStart = assignment.plan?.start_date || todayStr;
    const planEnd = assignment.plan?.extended_until || assignment.plan?.end_date || todayStr;

    const periods = [];
    const divLabels = Array.isArray(freq?.division_labels_json) ? freq.division_labels_json : [];
    if (code === "daily" || Number(freq?.interval_days) === 1) {
      const targetMonth = String(req.query.month || opDateToday.slice(0, 7));
      const [yStr, mStr] = targetMonth.split("-");
      const y = Number(yStr);
      const m = Number(mStr);
      const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
      for (let day = 1; day <= lastDay; day++) {
        const d = `${yStr}-${mStr}-${String(day).padStart(2, "0")}`;
        if (d < planStart || d > planEnd) continue;
        periods.push({
          period_key: d,
          period_start_date: d,
          period_end_date: d,
          period_label: `Day ${day} (${d})`,
        });
      }
    } else if (code === "weekly" || Number(freq?.interval_days) === 7) {
      let cur = planStart;
      const dt = new Date(`${cur}T00:00:00Z`);
      const day = dt.getUTCDay();
      const monOffset = day === 0 ? -6 : 1 - day;
      cur = addDays(cur, monOffset);
      let weekIdx = 1;
      while (cur <= planEnd) {
        const e = addDays(cur, 6);
        periods.push({
          period_key: `${cur}_to_${e}`,
          period_start_date: cur,
          period_end_date: e,
          period_label: `Week ${weekIdx} (${cur} – ${e})`,
        });
        cur = addDays(cur, 7);
        weekIdx += 1;
      }
    } else if (code === "quarterly" || Number(freq?.interval_days) === 90) {
      const start = new Date(`${planStart}T00:00:00Z`);
      const end = new Date(`${planEnd}T00:00:00Z`);
      let curY = start.getUTCFullYear();
      let curQ = Math.floor(start.getUTCMonth() / 3) + 1;
      const endY = end.getUTCFullYear();
      const endQ = Math.floor(end.getUTCMonth() / 3) + 1;
      while (curY < endY || (curY === endY && curQ <= endQ)) {
        const startM = String((curQ - 1) * 3 + 1).padStart(2, "0");
        const endM = String(curQ * 3).padStart(2, "0");
        const lastDay = new Date(Date.UTC(curY, Number(endM), 0)).getUTCDate();
        const customLabel = divLabels[curQ - 1];
        periods.push({
          period_key: `${curY}-Q${curQ}`,
          period_start_date: `${curY}-${startM}-01`,
          period_end_date: `${curY}-${endM}-${String(lastDay).padStart(2, "0")}`,
          period_label: customLabel ? `${customLabel} (${curY})` : `Quarter ${curQ} (${curY})`,
        });
        curQ += 1;
        if (curQ > 4) {
          curQ = 1;
          curY += 1;
        }
      }
    } else if (code === "semi_annual" || code === "biannual" || Number(freq?.interval_days) === 180) {
      const start = new Date(`${planStart}T00:00:00Z`);
      const end = new Date(`${planEnd}T00:00:00Z`);
      let curY = start.getUTCFullYear();
      let curH = start.getUTCMonth() < 6 ? 1 : 2;
      const endY = end.getUTCFullYear();
      const endH = end.getUTCMonth() < 6 ? 1 : 2;
      while (curY < endY || (curY === endY && curH <= endH)) {
        const startM = curH === 1 ? "01" : "07";
        const endM = curH === 1 ? "06" : "12";
        const lastDay = new Date(Date.UTC(curY, Number(endM), 0)).getUTCDate();
        const customLabel = divLabels[curH - 1];
        periods.push({
          period_key: `${curY}-H${curH}`,
          period_start_date: `${curY}-${startM}-01`,
          period_end_date: `${curY}-${endM}-${String(lastDay).padStart(2, "0")}`,
          period_label: customLabel ? `${customLabel} (${curY})` : `Half ${curH} (${curY})`,
        });
        curH += 1;
        if (curH > 2) {
          curH = 1;
          curY += 1;
        }
      }
    } else if (code === "annual" || Number(freq?.interval_days) >= 360) {
      const startY = Number(planStart.slice(0, 4));
      const endY = Number(planEnd.slice(0, 4));
      for (let y = startY; y <= endY; y++) {
        const customLabel = divLabels[0];
        periods.push({
          period_key: `${y}`,
          period_start_date: `${y}-01-01`,
          period_end_date: `${y}-12-31`,
          period_label: customLabel ? `${customLabel} (${y})` : `Year ${y}`,
        });
      }
    } else if (String(assignment.plan?.calendar_system || "").toUpperCase() === "EC") {
      // Ethiopian Calendar monthly divisions: Hamle -> Sene, with Nehase + Pagume merged (35 or 36 days)
      const ecStart = convertGregorianToEthiopian(planStart);
      const ecEnd = convertGregorianToEthiopian(planEnd);
      let curY = ecStart.year;
      let curM = ecStart.month === 13 ? 12 : ecStart.month;
      const endY = ecEnd.year;
      const endM = ecEnd.month === 13 ? 12 : ecEnd.month;

      while (curY < endY || (curY === endY && curM <= endM)) {
        const startStr = convertEthiopianToGregorian(curY, curM, 1).dateStr;
        let endStr;
        if (curM === 12) {
          const pagumeDays = getEthiopianDaysInMonth(curY, 13); // 5 or 6 days -> 35 or 36 total
          endStr = convertEthiopianToGregorian(curY, 13, pagumeDays).dateStr;
        } else {
          endStr = convertEthiopianToGregorian(curY, curM, 30).dateStr;
        }

        const fiscalIdx = (curM - 11 + 12) % 12;
        const customLabel = divLabels[fiscalIdx] || EC_FISCAL_MONTH_LABELS[fiscalIdx];
        periods.push({
          period_key: `${curY}-EC-${String(curM).padStart(2, "0")}`,
          period_start_date: startStr,
          period_end_date: endStr,
          period_label: `${customLabel} (${curY} EC)`,
        });

        curM += 1;
        if (curM > 12) {
          curM = 1;
          curY += 1;
        }
      }
    } else {
      // Gregorian Monthly across plan range
      const start = new Date(`${planStart}T00:00:00Z`);
      const end = new Date(`${planEnd}T00:00:00Z`);
      let curY = start.getUTCFullYear();
      let curM = start.getUTCMonth() + 1;
      const endY = end.getUTCFullYear();
      const endM = end.getUTCMonth() + 1;
      while (curY < endY || (curY === endY && curM <= endM)) {
        const mStr = String(curM).padStart(2, "0");
        const lastDay = new Date(Date.UTC(curY, curM, 0)).getUTCDate();
        const fiscalIdx = (curM - 7 + 12) % 12;
        const customLabel = divLabels[fiscalIdx] || EC_FISCAL_MONTH_LABELS[fiscalIdx];
        periods.push({
          period_key: `${curY}-${mStr}`,
          period_start_date: `${curY}-${mStr}-01`,
          period_end_date: `${curY}-${mStr}-${String(lastDay).padStart(2, "0")}`,
          period_label: customLabel ? `${customLabel} (${curY})` : `${curY}-${mStr}`,
        });
        curM += 1;
        if (curM > 12) {
          curM = 1;
          curY += 1;
        }
      }
    }

    const reports = await GclDailyReport.findAll({
      where: { assignment_id: assignment.assignment_id },
      include: [
        { model: GclReportObservation, as: "observations", required: false },
        { model: User, as: "submitter", attributes: ["user_id", "full_name", "email"], required: false },
      ],
    });

    const refDate = code === "daily" || Number(freq?.interval_days) === 1 ? opDateToday : todayStr;
    const rows = periods.map((p) => {
      const openDate = addDays(p.period_start_date, -openBefore);
      const regularCloseDate = p.period_end_date;
      const graceCloseDate = allowGrace ? addDays(p.period_end_date, closeAfter) : p.period_end_date;
      const opening = (assignment.periodOpenings || []).find(
        (o) => !o.revoked_at && o.open_until >= todayStr && o.period_start_date === p.period_start_date
      );
      const report = reports.find((r) => r.period_key === p.period_key);
      const isCurrentPeriod = refDate >= openDate && refDate <= graceCloseDate;

      let windowStatus = "locked";
      let isOpen = false;
      let daysUntilOpen = 0;
      let daysUntilClose = 0;

      if (isCurrentPeriod) {
        // Current period always respects its configured open reporting window
        windowStatus = refDate > regularCloseDate ? "grace" : "open";
        isOpen = true;
        daysUntilClose = Math.max(0, diffDays(graceCloseDate, refDate));
      } else if (opening) {
        windowStatus = "open";
        isOpen = true;
        daysUntilClose = Math.max(0, diffDays(opening.open_until, todayStr));
      } else if (refDate < openDate) {
        windowStatus = "upcoming";
        isOpen = false;
        daysUntilOpen = diffDays(openDate, refDate);
      } else {
        windowStatus = "locked";
        isOpen = false;
      }

      if (report?.status === "approved") {
        isOpen = false;
      }

      return {
        ...p,
        window_open_date: openDate,
        window_close_date: graceCloseDate,
        window_status: windowStatus,
        is_current_period: isCurrentPeriod,
        days_until_open: daysUntilOpen,
        days_until_close: daysUntilClose,
        is_open: isOpen,
        is_locked: !isOpen,
        manual_opening: opening || null,
        report: report || null,
      };
    });

    return res.json({ success: true, data: rows });
  } catch (err) {
    console.error("getAssignmentWindows error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.openAssignmentWindow = async (req, res) => {
  try {
    const assignment = await GclProductionAssignment.findByPk(req.params.assignmentId);
    if (!assignment) return res.status(404).json({ success: false, message: "Assignment not found." });

    const { period_start_date, period_end_date, period_label, open_until, reason } = req.body;
    if (!period_start_date || !period_end_date || !open_until || !reason) {
      return res.status(400).json({
        success: false,
        message: "period_start_date, period_end_date, open_until, and reason are required.",
      });
    }

    const opening = await GclPeriodOpening.create({
      opening_id: uuidv4(),
      assignment_id: assignment.assignment_id,
      period_start_date,
      period_end_date,
      period_label: period_label || period_start_date,
      open_until,
      reason: reason.trim(),
      opened_by: req.user?.user_id || null,
    });

    return res.status(201).json({ success: true, data: opening });
  } catch (err) {
    console.error("openAssignmentWindow error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.lockAssignmentWindow = async (req, res) => {
  try {
    const { assignmentId } = req.params;
    const { period_start_date } = req.body;
    const where = { assignment_id: assignmentId, revoked_at: null };
    if (period_start_date) where.period_start_date = period_start_date;

    await GclPeriodOpening.update(
      { revoked_at: new Date(), revoked_by: req.user?.user_id || null },
      { where }
    );
    return res.json({ success: true, message: "Window locked." });
  } catch (err) {
    console.error("lockAssignmentWindow error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

/* ===========================
 * 5. SUBMISSION, UNLOCK & APPROVAL
 * =========================== */
exports.submitAssignmentReport = async (req, res) => {
  const t = await GclDailyReport.sequelize.transaction();
  try {
    const assignment = await GclProductionAssignment.findByPk(req.params.assignmentId, {
      include: [
        { model: GclReportingPlan, as: "plan" },
        { model: GclProductionItem, as: "productionItem" },
        { model: ProductionReportingFrequency, as: "reportingFrequency" },
        { model: GclPeriodOpening, as: "periodOpenings" },
      ],
      transaction: t,
    });
    if (!assignment) {
      await t.rollback();
      return res.status(404).json({ success: false, message: "Assignment not found." });
    }
    if (req.user?.is_gcl_producer && assignment.gcl_producer_id !== req.user.gcl_producer_id) {
      await t.rollback();
      return res.status(403).json({ success: false, message: "Access denied for this producer." });
    }
    if (assignment.plan?.status !== "initiated") {
      await t.rollback();
      return res.status(400).json({ success: false, message: "Reporting plan is not currently initiated." });
    }

    const windowState = computeCurrentWindowState(assignment.toJSON(), assignment.periodOpenings || []);
    const targetPeriodKey = req.body.period_key || windowState.period_key;
    const targetStartDate = req.body.period_start_date || windowState.period_start_date;
    const targetEndDate = req.body.period_end_date || windowState.period_end_date;

    const todayStr = toDateOnly(new Date());
    const hasManualOpening = (assignment.periodOpenings || []).some(
      (o) => !o.revoked_at && o.open_until >= todayStr && o.period_start_date <= targetEndDate && o.period_end_date >= targetStartDate
    );

    if (targetPeriodKey === windowState.period_key && !windowState.is_open && !hasManualOpening) {
      await t.rollback();
      return res.status(403).json({
        success: false,
        message: `Reporting window is currently ${windowState.window_status}.`,
      });
    }
    if (targetPeriodKey !== windowState.period_key && !hasManualOpening) {
      await t.rollback();
      return res.status(403).json({
        success: false,
        message: "Past/future period is locked. Request an administrator to open this window.",
      });
    }

    const {
      data_state = "numeric",
      value_numeric,
      source_unit_id,
      entry_method = "direct",
      opening_reading,
      closing_reading,
      highlights_remarks,
      source_subject,
      attachments,
      action = "submit",
    } = req.body;

    if (data_state === "numeric" && (value_numeric === undefined || value_numeric === null || value_numeric === "")) {
      await t.rollback();
      return res.status(400).json({ success: false, message: "Numeric value is required when data_state is numeric." });
    }
    if (data_state === "numeric" && Number(value_numeric) === 0 && !String(highlights_remarks || "").trim()) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message: "Remarks / justification is required when reporting zero (0).",
      });
    }

    const existing = await GclDailyReport.findOne({
      where: { assignment_id: assignment.assignment_id, period_key: targetPeriodKey },
      transaction: t,
    });
    if (existing && existing.status === "approved") {
      await t.rollback();
      return res.status(403).json({
        success: false,
        message: "Approved reports cannot be modified.",
      });
    }

    const normalizedAttachments = Array.isArray(attachments)
      ? attachments
          .filter((att) => att && att.file_path)
          .map((att) => ({
            attachment_id: att.attachment_id || null,
            file_name: att.file_name || "Attachment",
            file_path: att.file_path,
            mime_type: att.mime_type || null,
            size: att.size ?? null,
            label: att.label || "",
            description: att.description || "",
          }))
      : existing?.attachments_json || [];

    const firstAttachment = normalizedAttachments[0] || null;
    const reporterFullName = req.user?.full_name || null;
    const reporterEmail = req.user?.email || null;
    const capturedReporter =
      reporterFullName && reporterEmail
        ? `${reporterFullName} (${reporterEmail})`
        : reporterFullName || reporterEmail || existing?.source_sender || null;

    let computedNumeric = data_state === "numeric" ? Number(value_numeric) : null;
    let exceptionFlag = false;
    let exceptionNote = null;

    if (entry_method === "meter_register" && opening_reading !== undefined && closing_reading !== undefined) {
      const diff = Number(closing_reading) - Number(opening_reading);
      computedNumeric = diff;
      if (diff < 0) {
        exceptionFlag = true;
        exceptionNote = "Closing meter reading is lower than opening reading (possible rollover/reset).";
      }
    }
    if (computedNumeric !== null && computedNumeric < 0 && !assignment.productionItem?.allow_negative) {
      exceptionFlag = true;
      exceptionNote = exceptionNote || "Negative value reported; flagged for review.";
    }

    const converted =
      data_state === "numeric"
        ? computeConversions(computedNumeric, assignment.productionItem?.conversion_rules_json)
        : {};

    const nextStatus = action === "draft" ? "draft" : "submitted";
    const lockTime = nextStatus === "submitted" ? new Date() : null;

    let report;
    if (existing) {
      await existing.update(
        {
          highlights_remarks: highlights_remarks ?? existing.highlights_remarks,
          source_sender: capturedReporter,
          source_subject: source_subject ?? existing.source_subject,
          source_file_name: firstAttachment ? firstAttachment.file_name : null,
          source_file_path: firstAttachment ? firstAttachment.file_path : null,
          attachments_json: normalizedAttachments,
          status: nextStatus,
          submitted_by: req.user?.user_id || existing.submitted_by,
          submitted_at: nextStatus === "submitted" ? new Date() : existing.submitted_at,
          locked_at: lockTime,
          revision_number: existing.revision_number + 1,
        },
        { transaction: t }
      );
      report = existing;
      await GclReportObservation.destroy({ where: { report_id: existing.report_id }, transaction: t });
    } else {
      report = await GclDailyReport.create(
        {
          report_id: uuidv4(),
          gcl_producer_id: assignment.gcl_producer_id,
          facility_id: assignment.facility_id,
          plan_id: assignment.plan_id,
          assignment_id: assignment.assignment_id,
          reporting_frequency_id: assignment.reporting_frequency_id,
          period_key: targetPeriodKey,
          period_start_date: targetStartDate,
          period_end_date: targetEndDate,
          report_date: targetStartDate,
          highlights_remarks: highlights_remarks || null,
          source_sender: capturedReporter,
          source_subject: source_subject || null,
          source_file_name: firstAttachment ? firstAttachment.file_name : null,
          source_file_path: firstAttachment ? firstAttachment.file_path : null,
          attachments_json: normalizedAttachments,
          status: nextStatus,
          submitted_by: req.user?.user_id || null,
          submitted_at: nextStatus === "submitted" ? new Date() : null,
          locked_at: lockTime,
          created_by: req.user?.user_id || null,
        },
        { transaction: t }
      );
    }

    const observation = await GclReportObservation.create(
      {
        observation_id: uuidv4(),
        report_id: report.report_id,
        assignment_id: assignment.assignment_id,
        production_item_id: assignment.production_item_id,
        value_numeric: computedNumeric,
        data_state,
        source_unit_id: source_unit_id || assignment.default_unit_id || null,
        converted_values_json: converted,
        entry_method,
        opening_reading: opening_reading !== undefined && opening_reading !== "" ? Number(opening_reading) : null,
        closing_reading: closing_reading !== undefined && closing_reading !== "" ? Number(closing_reading) : null,
        exception_flag: exceptionFlag,
        exception_note: exceptionNote,
      },
      { transaction: t }
    );

    await t.commit();
    return res.status(200).json({ success: true, data: { report, observation } });
  } catch (err) {
    await t.rollback();
    console.error("submitAssignmentReport error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.listAssignmentReports = async (req, res) => {
  try {
    const where = { assignment_id: { [Op.ne]: null } };
    if (req.user?.is_gcl_producer) {
      where.gcl_producer_id = req.user.gcl_producer_id;
    } else if (req.query.gcl_producer_id) {
      where.gcl_producer_id = req.query.gcl_producer_id;
    }
    if (req.query.plan_id) where.plan_id = req.query.plan_id;
    if (req.query.status) where.status = req.query.status;
    if (req.query.period_key) where.period_key = req.query.period_key;

    const obsInclude = {
      model: GclReportObservation,
      as: "observations",
      ...(req.query.production_item_id
        ? { where: { production_item_id: req.query.production_item_id }, required: true }
        : {}),
      include: [
        { model: GclProductionItem, as: "productionItem" },
        { model: GoldMeasurementUnit, as: "sourceUnit", attributes: ["unit_id", "name", "code", "symbol"] },
      ],
    };

    const reports = await GclDailyReport.findAll({
      where,
      include: [
        { model: GclProducer, as: "gclProducer", attributes: ["producer_id", "name", "code"] },
        { model: GclFacility, as: "facility", attributes: ["facility_id", "name", "code"] },
        { model: ProductionReportingFrequency, as: "reportingFrequency", attributes: ["frequency_id", "name", "code"] },
        { model: User, as: "submitter", attributes: ["user_id", "full_name", "email"] },
        { model: User, as: "reviewer", attributes: ["user_id", "full_name", "email"] },
        obsInclude,
      ],
      order: [["report_date", "DESC"], ["created_at", "DESC"]],
    });

    return res.json({ success: true, data: reports });
  } catch (err) {
    console.error("listAssignmentReports error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.unlockAssignmentReport = async (req, res) => {
  try {
    const report = await GclDailyReport.findByPk(req.params.reportId);
    if (!report) return res.status(404).json({ success: false, message: "Report not found." });
    await report.update({
      locked_at: null,
      status: "returned",
      review_comments: req.body.reason || "Unlocked by administrator for amendment.",
    });
    return res.json({ success: true, data: report, message: "Report unlocked." });
  } catch (err) {
    console.error("unlockAssignmentReport error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.reviewAssignmentReport = async (req, res) => {
  try {
    const report = await GclDailyReport.findByPk(req.params.reportId);
    if (!report) return res.status(404).json({ success: false, message: "Report not found." });

    const { decision, review_comments } = req.body;
    if (!["approved", "returned"].includes(decision)) {
      return res.status(400).json({ success: false, message: "decision must be 'approved' or 'returned'." });
    }
    if (decision === "returned" && !String(review_comments || "").trim()) {
      return res.status(400).json({ success: false, message: "Review comments are mandatory when returning a report." });
    }

    await report.update({
      status: decision,
      reviewed_by: req.user?.user_id || null,
      reviewed_at: new Date(),
      review_comments: review_comments || null,
      locked_at: decision === "approved" ? (report.locked_at || new Date()) : null,
    });

    return res.json({ success: true, data: report });
  } catch (err) {
    console.error("reviewAssignmentReport error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

/* ===========================
 * 6. GCL CATEGORIES CONFIG
 * =========================== */
exports.listCategories = async (req, res) => {
  try {
    const where = {};
    if (req.query.is_active !== undefined) where.is_active = req.query.is_active === "true";
    const rows = await GclCategory.findAll({
      where,
      order: [["sort_order", "ASC"], ["name", "ASC"]],
    });
    const items = await GclProductionItem.findAll({
      attributes: ["category"],
      raw: true,
    });
    const countMap = {};
    for (const it of items) {
      const key = String(it.category || "").toLowerCase();
      countMap[key] = (countMap[key] || 0) + 1;
    }
    const data = rows.map((r) => {
      const json = r.toJSON();
      return {
        ...json,
        items_count: countMap[String(json.code || "").toLowerCase()] || 0,
      };
    });
    return res.json({ success: true, data });
  } catch (err) {
    console.error("listCategories error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.createCategory = async (req, res) => {
  try {
    const { code, name, description, sort_order, is_active } = req.body;
    if (!code || !name) {
      return res.status(400).json({ success: false, message: "code and name are required." });
    }
    const created = await GclCategory.create({
      category_id: uuidv4(),
      code: String(code).trim().toLowerCase().replace(/\s+/g, "_"),
      name: String(name).trim(),
      description: description || null,
      sort_order: Number(sort_order || 0),
      is_active: is_active !== undefined ? Boolean(is_active) : true,
    });
    return res.status(201).json({ success: true, data: created });
  } catch (err) {
    console.error("createCategory error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.updateCategory = async (req, res) => {
  try {
    const cat = await GclCategory.findByPk(req.params.categoryId);
    if (!cat) return res.status(404).json({ success: false, message: "Category not found." });
    const { code, name, description, sort_order, is_active } = req.body;
    await cat.update({
      code: code !== undefined ? String(code).trim().toLowerCase().replace(/\s+/g, "_") : cat.code,
      name: name !== undefined ? String(name).trim() : cat.name,
      description: description !== undefined ? description : cat.description,
      sort_order: sort_order !== undefined ? Number(sort_order) : cat.sort_order,
      is_active: is_active !== undefined ? Boolean(is_active) : cat.is_active,
    });
    return res.json({ success: true, data: cat });
  } catch (err) {
    console.error("updateCategory error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.deleteCategory = async (req, res) => {
  try {
    const cat = await GclCategory.findByPk(req.params.categoryId);
    if (!cat) return res.status(404).json({ success: false, message: "Category not found." });
    await cat.destroy();
    return res.json({ success: true, message: "Category deleted." });
  } catch (err) {
    console.error("deleteCategory error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

/* ===========================
 * 7. GCL REPORTING FREQUENCIES CONFIG
 * =========================== */
exports.listFrequencies = async (req, res) => {
  try {
    const where = {};
    if (req.query.is_active !== undefined) where.is_active = req.query.is_active === "true";
    const rows = await ProductionReportingFrequency.findAll({
      where,
      order: [["interval_days", "ASC"], ["name", "ASC"]],
    });
    return res.json({ success: true, data: rows });
  } catch (err) {
    console.error("listFrequencies error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.createFrequency = async (req, res) => {
  try {
    const {
      code,
      name,
      interval_days,
      description,
      calendar_basis,
      reporting_phase_open_days_before,
      reporting_phase_close_days_after,
      allow_grace_period,
      phase_description,
      division_labels_json,
      is_active,
    } = req.body;
    if (!code || !name) {
      return res.status(400).json({ success: false, message: "code and name are required." });
    }
    const created = await ProductionReportingFrequency.create({
      frequency_id: uuidv4(),
      code: String(code).trim().toLowerCase().replace(/\s+/g, "_"),
      name: String(name).trim(),
      interval_days: interval_days !== undefined && interval_days !== "" ? Number(interval_days) : null,
      description: description || null,
      calendar_basis: calendar_basis || "gregorian",
      reporting_phase_open_days_before: Number(reporting_phase_open_days_before ?? 0),
      reporting_phase_close_days_after: Number(reporting_phase_close_days_after ?? 1),
      allow_grace_period: allow_grace_period !== undefined ? Boolean(allow_grace_period) : true,
      phase_description: phase_description || null,
      division_labels_json: Array.isArray(division_labels_json) ? division_labels_json : [],
      is_active: is_active !== undefined ? Boolean(is_active) : true,
    });
    return res.status(201).json({ success: true, data: created });
  } catch (err) {
    console.error("createFrequency error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.updateFrequency = async (req, res) => {
  try {
    const freq = await ProductionReportingFrequency.findByPk(req.params.frequencyId);
    if (!freq) return res.status(404).json({ success: false, message: "Frequency not found." });
    const {
      name,
      interval_days,
      description,
      calendar_basis,
      reporting_phase_open_days_before,
      reporting_phase_close_days_after,
      allow_grace_period,
      phase_description,
      division_labels_json,
      is_active,
    } = req.body;
    await freq.update({
      name: name !== undefined ? String(name).trim() : freq.name,
      interval_days: interval_days !== undefined ? (interval_days === "" ? null : Number(interval_days)) : freq.interval_days,
      description: description !== undefined ? description : freq.description,
      calendar_basis: calendar_basis || freq.calendar_basis,
      reporting_phase_open_days_before:
        reporting_phase_open_days_before !== undefined
          ? Number(reporting_phase_open_days_before)
          : freq.reporting_phase_open_days_before,
      reporting_phase_close_days_after:
        reporting_phase_close_days_after !== undefined
          ? Number(reporting_phase_close_days_after)
          : freq.reporting_phase_close_days_after,
      allow_grace_period:
        allow_grace_period !== undefined ? Boolean(allow_grace_period) : freq.allow_grace_period,
      phase_description: phase_description !== undefined ? phase_description : freq.phase_description,
      division_labels_json: Array.isArray(division_labels_json) ? division_labels_json : freq.division_labels_json,
      is_active: is_active !== undefined ? Boolean(is_active) : freq.is_active,
    });
    return res.json({ success: true, data: freq });
  } catch (err) {
    console.error("updateFrequency error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.deleteFrequency = async (req, res) => {
  try {
    const freq = await ProductionReportingFrequency.findByPk(req.params.frequencyId);
    if (!freq) return res.status(404).json({ success: false, message: "Frequency not found." });
    await freq.destroy();
    return res.json({ success: true, message: "Frequency deleted." });
  } catch (err) {
    console.error("deleteFrequency error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

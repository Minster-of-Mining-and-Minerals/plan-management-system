"use strict";

const { Op } = require("sequelize");
const db = require("../models");
const { getReportingScope } = require("../utils/reportingScope");
const {
  calculateAnnualEndDate,
  validateAnnualDateRange,
  generateReportingPeriods,
  computePeriodLockStatus,
  resolveEffectivePhaseConfig,
} = require("../utils/nationalReportingPeriodUtils");
const {
  isValidCalendarSystem,
  normalizeCalendarSystem,
  resolveCanonicalDateInput,
  generateCalendarPeriods,
  getCalendarDateParts,
} = require("../utils/calendarUtils");

function resolvePlanMajorityYear(plan) {
  if (!plan?.start_date || !plan?.end_date) return null;
  const cal = normalizeCalendarSystem(plan.calendar_system || "EC", "EC");
  const months = generateCalendarPeriods(plan.start_date, plan.end_date, "monthly", cal);
  if (!months.length) {
    const parts = getCalendarDateParts(plan.start_date, cal);
    return parts?.year ?? null;
  }
  const counts = new Map();
  for (const m of months) {
    const parts = getCalendarDateParts(m.start_date, cal);
    if (parts?.year) {
      counts.set(parts.year, (counts.get(parts.year) || 0) + 1);
    }
  }
  let bestYear = null;
  let bestCount = -1;
  for (const [yr, cnt] of counts.entries()) {
    if (cnt > bestCount || (cnt === bestCount && (bestYear === null || yr > bestYear))) {
      bestYear = yr;
      bestCount = cnt;
    }
  }
  return bestYear;
}

const {
  NationalReportingPlan,
  NationalReportingRequirement,
  NationalReportingAssignment,
  RegionalRequirementMapping,
  NationalPublishedRecord,
  NationalReportingCustomCategory,
  NationalReportingCustomUnit,
  NationalReportingPeriodConfig,
  Region,
  User,
} = db;

const {
  getSupportedUnitsCatalog,
  buildSupportedUnitsCatalog,
  loadCustomUnitsIntoTable,
  registerCustomUnitInTable,
  normalizeUnit,
} = require("../utils/nationalUnitCompatibilityUtils");

const BUILT_IN_CATEGORIES = [];

const EC_MONTH_PREFIXES = [
  "hamle",
  "nehase",
  "meskerem",
  "tikimt",
  "hidar",
  "tahsas",
  "tir",
  "yakatit",
  "magabit",
  "miyazia",
  "ginbot",
  "sene",
];
const EC_MONTH_ALT = {
  yekatit: 8,
  megabit: 9,
  miyazya: 10,
  nehassie: 2,
  pagume: 2,
};
const EC_FISCAL_GREG_MONTHS = [
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
];

function getCanonicalPeriodSlot(key) {
  const clean = String(key || "").trim().toLowerCase();
  if (!clean) return "";
  const mMatch = clean.match(/^(?:month|division)\s*(\d+)$/i) || clean.match(/^(\d+)$/);
  if (mMatch) return `m_${parseInt(mMatch[1], 10)}`;
  const qMatch = clean.match(/^(?:q|quarter\s*)([1-4])$/i);
  if (qMatch) return `q_${qMatch[1]}`;
  const sMatch = clean.match(/^(?:s|semester\s*|semi[-_\s]?annual\s*)([1-2])$/i);
  if (sMatch) return `s_${sMatch[1]}`;
  for (let i = 0; i < EC_MONTH_PREFIXES.length; i++) {
    if (clean.startsWith(EC_MONTH_PREFIXES[i])) return `m_${i + 1}`;
  }
  for (const [alt, idx] of Object.entries(EC_MONTH_ALT)) {
    if (clean.startsWith(alt)) return `m_${idx}`;
  }
  const gregIdx = EC_FISCAL_GREG_MONTHS.indexOf(clean);
  if (gregIdx !== -1) return `m_${gregIdx + 1}`;
  return clean;
}

/**
 * Resolve configured target for a NationalReportingAssignment, optionally scoped to a periodLabel.
 * Avoids double-counting aliased keys in period_targets (Division X, Month X, X, EC Month).
 */
function resolveAssignmentTarget(assignment, periodLabel = null) {
  if (!assignment) return null;
  const periodTargets = assignment.period_targets || {};
  const isSpecificPeriod = Boolean(periodLabel && periodLabel !== "all");

  if (isSpecificPeriod) {
    const cleanTargetLabel = String(periodLabel).trim().toLowerCase();
    // Direct exact or case-insensitive key match
    for (const [key, val] of Object.entries(periodTargets)) {
      if (String(key).trim().toLowerCase() === cleanTargetLabel && val != null && !isNaN(Number(val))) {
        return Number(val);
      }
    }
    // Partial prefix match (e.g. "Hamle" matching "Hamle (2018)")
    for (const [key, val] of Object.entries(periodTargets)) {
      const k = String(key).trim().toLowerCase();
      if ((k.startsWith(cleanTargetLabel) || cleanTargetLabel.startsWith(k)) && val != null && !isNaN(Number(val))) {
        return Number(val);
      }
    }
    // Canonical slot match (e.g. "Hamle (2018)" matching "Month 1" or "Division 1")
    const targetSlot = getCanonicalPeriodSlot(periodLabel);
    if (targetSlot) {
      for (const [key, val] of Object.entries(periodTargets)) {
        if (getCanonicalPeriodSlot(key) === targetSlot && val != null && !isNaN(Number(val))) {
          return Number(val);
        }
      }
    }
    return null;
  }

  // Full annual scope: prefer explicit annual_target
  if (assignment.annual_target !== null && assignment.annual_target !== undefined && !isNaN(Number(assignment.annual_target))) {
    return Number(assignment.annual_target);
  }

  // Fallback: deduplicate by canonical slot so aliased keys are never double-counted
  const slotValues = new Map();
  for (const [key, rawVal] of Object.entries(periodTargets)) {
    const v = Number(rawVal);
    if (rawVal === null || rawVal === undefined || rawVal === "" || isNaN(v)) continue;
    const slot = getCanonicalPeriodSlot(key);
    if (!slotValues.has(slot) || /\(.+\)/.test(key)) {
      slotValues.set(slot, v);
    }
  }

  if (slotValues.size > 0) {
    let sum = 0;
    for (const v of slotValues.values()) sum += v;
    return Math.round(sum * 10000) / 10000;
  }

  return null;
}

/**
 * Federal National Reporting Service
 */
/**
 * Cascaded reporting: a KPI may only be assigned to units directly below its owner
 * (federal KPIs -> regions, a region's KPIs -> its zones, a zone's KPIs -> its woredas).
 */
async function assertValidAssignmentTargets(requirement, regionIds) {
  if (!regionIds || !regionIds.length) return;
  const ownerId = requirement.owner_region_id || null;
  const units = await Region.findAll({
    where: { region_id: { [Op.in]: regionIds } },
    attributes: ["region_id", "name", "unit_level", "parent_region_id"],
  });
  const byId = new Map(units.map((u) => [u.region_id, u]));
  for (const id of regionIds) {
    const u = byId.get(id);
    const valid = u && (ownerId ? u.parent_region_id === ownerId : (u.unit_level || "region") === "region");
    if (!valid) {
      const err = new Error(
        ownerId
          ? "KPIs can only be assigned to the units directly below your unit."
          : "Federal KPIs can only be assigned to regions."
      );
      err.status = 400;
      throw err;
    }
  }
}

/**
 * Validate the "rolls up into" link of a unit-owned KPI: the linked KPI must be
 * actively assigned to the owning unit by the level above.
 * Returns the id to store (or null).
 */
async function resolveLinkedRequirement(linkedId) {
  if (!linkedId) return null;
  const scope = getReportingScope();
  const ownerId = scope?.ownerId || null;
  if (!ownerId) {
    const err = new Error("Only KPIs created by a region or zone can be linked to a KPI of the level above.");
    err.status = 400;
    throw err;
  }
  const assignment = await NationalReportingAssignment.findOne({
    where: { requirement_id: linkedId, region_id: ownerId, status: "active" },
    skipOwnerScope: true,
  });
  if (!assignment) {
    const err = new Error("The linked KPI must be one that is assigned to your unit.");
    err.status = 400;
    throw err;
  }
  return linkedId;
}

class NationalReportingService {
  /**
   * List National Reporting Plans with KPI counters and assignment completion status
   */
  async listPlans(filters = {}) {
    const where = {};
    if (filters.status && filters.status !== "all") {
      where.status = filters.status;
    }
    if (filters.is_active !== undefined && filters.is_active !== null && filters.is_active !== "" && filters.is_active !== "all") {
      where.is_active = filters.is_active === true || filters.is_active === "true";
    }
    if (filters.search) {
      where[Op.or] = [
        { title: { [Op.iLike]: `%${filters.search}%` } },
        { description: { [Op.iLike]: `%${filters.search}%` } },
      ];
    }

    const plans = await NationalReportingPlan.findAll({
      where,
      include: [
        {
          model: NationalReportingRequirement,
          as: "requirements",
          attributes: ["requirement_id", "code", "title", "category", "expected_unit", "frequency", "is_active"],
          include: [
            {
              model: NationalReportingAssignment,
              as: "assignments",
              attributes: ["assignment_id", "region_id", "status", "annual_target"],
            },
          ],
        },
        {
          model: User,
          as: "creator",
          attributes: ["user_id", "full_name", "email"],
        },
      ],
      order: [["created_at", "DESC"]],
    });

    const todayStr = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Addis_Ababa",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());

    const results = [];
    for (const p of plans) {
      const effectiveEnd = p.extended_until || p.end_date;
      if (p.status === "active" && effectiveEnd && todayStr > effectiveEnd) {
        p.status = "closed";
        if (!p.closed_at) p.closed_at = new Date();
        await p.save();
      }
      const plan = p.toJSON();
      const [y1, m1, d1] = String(effectiveEnd).slice(0, 10).split("-").map(Number);
      const [y2, m2, d2] = todayStr.split("-").map(Number);
      const daysLeft = Math.round((Date.UTC(y1, m1 - 1, d1) - Date.UTC(y2, m2 - 1, d2)) / 86400000);

      const reqs = plan.requirements || [];
      const totalKpis = reqs.length;
      let assignedKpis = 0;
      let totalAssignments = 0;
      const assignedRegionsSet = new Set();

      reqs.forEach((r) => {
        const asgns = (r.assignments || []).filter((a) => a.status === "active");
        if (asgns.length > 0) {
          assignedKpis += 1;
        }
        totalAssignments += asgns.length;
        asgns.forEach((a) => assignedRegionsSet.add(a.region_id));
      });

      const unassignedKpis = totalKpis - assignedKpis;
      const assignmentCompletionRate =
        totalKpis > 0 ? Math.round((assignedKpis / totalKpis) * 1000) / 10 : 0;

      results.push({
        ...plan,
        effective_end_date: effectiveEnd,
        days_left: daysLeft,
        total_kpis: totalKpis,
        assigned_kpis: assignedKpis,
        unassigned_kpis: unassignedKpis,
        total_assignments: totalAssignments,
        total_regions_covered: assignedRegionsSet.size,
        assignment_completion_rate: assignmentCompletionRate,
        is_fully_assigned: totalKpis > 0 && unassignedKpis === 0,
      });
    }
    return results;
  }

  /**
   * Get single National Reporting Plan detail
   */
  async getPlanDetail(planId) {
    const planInstance = await NationalReportingPlan.findByPk(planId, {
      include: [
        {
          model: User,
          as: "creator",
          attributes: ["user_id", "full_name", "email"],
        },
        {
          model: NationalReportingRequirement,
          as: "requirements",
          include: [
            {
              model: NationalReportingAssignment,
              as: "assignments",
              include: [{ model: Region, as: "region", attributes: ["region_id", "name", "code"] }],
            },
          ],
        },
      ],
      order: [[{ model: NationalReportingRequirement, as: "requirements" }, "created_at", "ASC"]],
    });

    if (!planInstance) {
      const err = new Error("National reporting plan not found");
      err.status = 404;
      throw err;
    }

    const plan = planInstance.toJSON();
    const reqs = plan.requirements || [];
    const totalKpis = reqs.length;
    let assignedKpis = 0;
    let totalAssignments = 0;
    const assignedRegionsSet = new Set();

    reqs.forEach((r) => {
      const asgns = (r.assignments || []).filter((a) => a.status === "active");
      if (asgns.length > 0) {
        assignedKpis += 1;
      }
      totalAssignments += asgns.length;
      asgns.forEach((a) => assignedRegionsSet.add(a.region_id));
    });

    const unassignedKpis = totalKpis - assignedKpis;
    const assignmentCompletionRate =
      totalKpis > 0 ? Math.round((assignedKpis / totalKpis) * 1000) / 10 : 0;

    return {
      ...plan,
      total_kpis: totalKpis,
      assigned_kpis: assignedKpis,
      unassigned_kpis: unassignedKpis,
      total_assignments: totalAssignments,
      total_regions_covered: assignedRegionsSet.size,
      assignment_completion_rate: assignmentCompletionRate,
      is_fully_assigned: totalKpis > 0 && unassignedKpis === 0,
    };
  }

  /**
   * Create a new National Reporting Plan
   */
  async createPlan(data, userId) {
    if (!data.title || !data.title.trim()) {
      const err = new Error("Plan title is required");
      err.status = 400;
      throw err;
    }

    const calendarSystem = normalizeCalendarSystem(data.calendar_system || "EC");
    let startDate = data.start_date ? String(data.start_date).trim() : null;
    let endDate = data.end_date ? String(data.end_date).trim() : null;

    if (!startDate) {
      startDate = "2026-07-08"; // Hamle 01 EC
    }
    if (!endDate) {
      endDate = calculateAnnualEndDate(startDate, calendarSystem);
    }

    const val = validateAnnualDateRange(startDate, endDate);
    if (!val.valid) {
      const err = new Error(val.message);
      err.status = 400;
      throw err;
    }

    let validUserId = null;
    if (userId) {
      const userExists = await User.findByPk(userId);
      if (userExists) validUserId = userId;
    }

    const plan = await NationalReportingPlan.create({
      title: data.title.trim(),
      description: data.description ? data.description.trim() : null,
      duration_years: Number(data.duration_years) || 1,
      calendar_system: calendarSystem,
      start_date: startDate,
      end_date: endDate,
      status: data.status || "draft",
      is_active: data.is_active !== undefined ? !!data.is_active : true,
      created_by: validUserId,
      updated_by: validUserId,
    });

    return this.getPlanDetail(plan.plan_id);
  }

  /**
   * Update an existing National Reporting Plan
   */
  async updatePlan(planId, data, userId) {
    const plan = await NationalReportingPlan.findByPk(planId);
    if (!plan) {
      const err = new Error("National reporting plan not found");
      err.status = 404;
      throw err;
    }

    if (data.title !== undefined) plan.title = String(data.title).trim();
    if (data.description !== undefined) plan.description = data.description ? String(data.description).trim() : null;
    if (data.status !== undefined) plan.status = data.status;
    if (data.is_active !== undefined) plan.is_active = !!data.is_active;

    let datesChanged = false;
    let calendarSystem = plan.calendar_system;
    if (data.calendar_system !== undefined && isValidCalendarSystem(data.calendar_system)) {
      calendarSystem = normalizeCalendarSystem(data.calendar_system);
      plan.calendar_system = calendarSystem;
    }

    let newStart = data.start_date !== undefined ? (data.start_date ? String(data.start_date).trim() : null) : plan.start_date;
    let newEnd = data.end_date !== undefined ? (data.end_date ? String(data.end_date).trim() : null) : plan.end_date;

    if (data.start_date !== undefined || data.end_date !== undefined) {
      if (newStart && !newEnd) {
        newEnd = calculateAnnualEndDate(newStart, calendarSystem);
      }
      if (newStart && newEnd) {
        const val = validateAnnualDateRange(newStart, newEnd);
        if (!val.valid) {
          const err = new Error(val.message);
          err.status = 400;
          throw err;
        }
      }
      if (newStart !== plan.start_date || newEnd !== plan.end_date) {
        plan.start_date = newStart;
        plan.end_date = newEnd;
        datesChanged = true;
      }
    }

    if (userId) {
      const userExists = await User.findByPk(userId);
      if (userExists) plan.updated_by = userId;
    }

    await plan.save();

    if (datesChanged) {
      await NationalReportingRequirement.update(
        {
          effective_start_date: plan.start_date,
          effective_end_date: plan.end_date,
          calendar_system: plan.calendar_system,
        },
        { where: { plan_id: planId } }
      );
    }

    return this.getPlanDetail(plan.plan_id);
  }

  /**
   * Initiate plan for review / reporting with validation
   * Enforces: All KPIs in the plan must have at least one regional assignment before reporting begins
   */
  async initiatePlan(planId, userId) {
    const plan = await NationalReportingPlan.findByPk(planId, {
      include: [
        {
          model: NationalReportingRequirement,
          as: "requirements",
          include: [
            {
              model: NationalReportingAssignment,
              as: "assignments",
              where: { status: "active" },
              required: false,
            },
          ],
        },
      ],
    });

    if (!plan) {
      const err = new Error("National reporting plan not found");
      err.status = 404;
      throw err;
    }

    const reqs = plan.requirements || [];
    if (reqs.length === 0) {
      const err = new Error("Cannot initiate plan: Plan has no KPIs/requirements configured.");
      err.status = 400;
      throw err;
    }

    const unassignedReqs = reqs.filter((r) => !r.assignments || r.assignments.length === 0);
    if (unassignedReqs.length > 0) {
      const unassignedCodes = unassignedReqs.slice(0, 5).map((r) => r.code).join(", ");
      const moreCount = unassignedReqs.length > 5 ? ` and ${unassignedReqs.length - 5} more` : "";
      const err = new Error(
        `Cannot initiate plan: ${unassignedReqs.length} KPI(s) have no regional assignments (${unassignedCodes}${moreCount}). All KPIs must be assigned to at least one region before initiating the reporting phase.`
      );
      err.status = 400;
      err.unassigned_count = unassignedReqs.length;
      throw err;
    }

    plan.status = "active";
    plan.initiated_at = new Date();
    plan.initiated_by = userId || null;
    if (userId) plan.updated_by = userId;
    await plan.save();

    return this.getPlanDetail(plan.plan_id);
  }

  async closePlan(planId, userId) {
    const plan = await NationalReportingPlan.findByPk(planId);
    if (!plan) {
      const err = new Error("National reporting plan not found");
      err.status = 404;
      throw err;
    }
    plan.status = "closed";
    plan.closed_at = new Date();
    plan.closed_by = userId || null;
    if (userId) plan.updated_by = userId;
    await plan.save();
    return this.getPlanDetail(plan.plan_id);
  }

  async extendPlan(planId, { extend_days, extended_until } = {}, userId) {
    const plan = await NationalReportingPlan.findByPk(planId);
    if (!plan) {
      const err = new Error("National reporting plan not found");
      err.status = 404;
      throw err;
    }
    const baseEnd = plan.extended_until || plan.end_date;
    let nextEnd = extended_until ? String(extended_until).slice(0, 10) : null;
    if (!nextEnd && extend_days !== undefined && extend_days !== null) {
      const days = parseInt(extend_days, 10);
      if (isNaN(days) || days <= 0) {
        const err = new Error("Extension days must be a positive integer.");
        err.status = 400;
        throw err;
      }
      const [y, m, d] = String(baseEnd).slice(0, 10).split("-").map(Number);
      nextEnd = new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
    }
    if (!nextEnd) {
      const err = new Error("Please specify extension days or a custom end date.");
      err.status = 400;
      throw err;
    }
    const todayStr = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Addis_Ababa",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());

    plan.extended_until = nextEnd;
    if (plan.status === "closed" && nextEnd >= todayStr) {
      plan.status = "active";
      plan.closed_at = null;
      plan.closed_by = null;
    }
    if (userId) plan.updated_by = userId;
    await plan.save();
    return this.getPlanDetail(plan.plan_id);
  }

  /**
   * Deep duplicate plan: copies all child KPIs, regional assignments, annual targets and period divisions.
   * Completely omits published reporting data so it serves as a clean plan for the new fiscal year.
   */
  async duplicatePlan(planId, data = {}, userId) {
    const sourcePlan = await NationalReportingPlan.findByPk(planId, {
      include: [
        {
          model: NationalReportingRequirement,
          as: "requirements",
          include: [
            {
              model: NationalReportingAssignment,
              as: "assignments",
            },
          ],
        },
      ],
    });

    if (!sourcePlan) {
      const err = new Error("Source national reporting plan not found");
      err.status = 404;
      throw err;
    }

    const newTitle = data.title ? String(data.title).trim() : `Copy of ${sourcePlan.title}`;
    const newStartDate = data.start_date || sourcePlan.start_date;
    const newEndDate = data.end_date || sourcePlan.end_date;

    const newPlan = await NationalReportingPlan.create({
      title: newTitle,
      description: sourcePlan.description,
      duration_years: sourcePlan.duration_years,
      calendar_system: sourcePlan.calendar_system,
      start_date: newStartDate,
      end_date: newEndDate,
      status: "draft",
      is_active: true,
      created_by: userId || null,
      updated_by: userId || null,
    });

    for (const req of sourcePlan.requirements || []) {
      let newCode = req.code;
      const codeExists = await NationalReportingRequirement.findOne({ where: { code: newCode }, skipOwnerScope: true });
      if (codeExists) {
        const shortId = newPlan.plan_id.slice(0, 4);
        newCode = `${req.code}-${shortId}`.slice(0, 60);
      }

      const newReq = await NationalReportingRequirement.create({
        plan_id: newPlan.plan_id,
        code: newCode,
        title: req.title,
        description: req.description,
        category: req.category,
        expected_unit: req.expected_unit,
        unit_category: req.unit_category,
        frequency: req.frequency,
        requires_numeric: req.requires_numeric,
        requires_narrative: req.requires_narrative,
        requires_evidence: req.requires_evidence,
        validation_rules: req.validation_rules,
        effective_start_date: newStartDate,
        effective_end_date: newEndDate,
        calendar_system: newPlan.calendar_system,
        is_active: req.is_active,
        version_number: 1,
        created_by: userId || null,
      });

      for (const asgn of req.assignments || []) {
        await NationalReportingAssignment.create({
          requirement_id: newReq.requirement_id,
          region_id: asgn.region_id,
          is_mandatory: asgn.is_mandatory,
          effective_start_date: newStartDate,
          effective_end_date: newEndDate,
          annual_target: asgn.annual_target,
          period_targets: asgn.period_targets,
          reporting_phase_override: asgn.reporting_phase_override,
          frequency_override: asgn.frequency_override,
          calendar_system_override: asgn.calendar_system_override,
          delegated_user_id: asgn.delegated_user_id,
          regional_structure_id: asgn.regional_structure_id,
          lock_overrides: asgn.lock_overrides,
          status: "active",
          notes: asgn.notes,
          delegation_notes: asgn.delegation_notes,
          assigned_by: userId || null,
          assigned_at: new Date(),
        });
      }
    }

    return this.getPlanDetail(newPlan.plan_id);
  }

  /**
   * Delete a national reporting plan
   */
  async deletePlan(planId, userId) {
    const plan = await NationalReportingPlan.findByPk(planId, {
      include: [
        {
          model: NationalReportingRequirement,
          as: "requirements",
          include: [
            {
              model: NationalReportingAssignment,
              as: "assignments",
            },
          ],
        },
      ],
    });

    if (!plan) {
      const err = new Error("National reporting plan not found");
      err.status = 404;
      throw err;
    }

    for (const req of plan.requirements || []) {
      for (const asgn of req.assignments || []) {
        await asgn.destroy();
      }
      await req.destroy();
    }

    await plan.destroy();
    return { success: true, message: "National reporting plan deleted successfully" };
  }

  /**
   * Create a new National Reporting Requirement (inheriting parent plan dates)
   */
  async createRequirement(data, userId) {
    const existing = await NationalReportingRequirement.findOne({
      where: { code: data.code.trim().toUpperCase() },
    });
    const linkedRequirementId = await resolveLinkedRequirement(data.linked_requirement_id);
    if (existing) {
      const err = new Error(`A national reporting requirement with code '${data.code}' already exists`);
      err.status = 400;
      throw err;
    }

    let validUserId = null;
    if (userId) {
      const userExists = await User.findByPk(userId);
      if (userExists) validUserId = userId;
    }

    // Resolve parent plan for master dates & calendar inheritance
    let plan = null;
    if (data.plan_id) {
      plan = await NationalReportingPlan.findByPk(data.plan_id);
    }
    if (!plan) {
      plan =
        (await NationalReportingPlan.findOne({
          where: { status: "active", is_active: true },
          order: [["created_at", "DESC"]],
        })) || (await NationalReportingPlan.findOne({ order: [["created_at", "DESC"]] }));
    }

    const calendarSystem = plan
      ? plan.calendar_system
      : normalizeCalendarSystem(data.calendar_system || "EC");
    if (!plan && (!data.effective_start_date || !String(data.effective_start_date).trim())) {
      const err = new Error("Effective start date is required when creating a KPI without a reporting plan.");
      err.status = 400;
      throw err;
    }
    let startDate = plan ? plan.start_date : String(data.effective_start_date).trim();
    let endDate = plan ? plan.end_date : (data.effective_end_date ? String(data.effective_end_date).trim() : calculateAnnualEndDate(startDate, calendarSystem));

    const requirement = await NationalReportingRequirement.create({
      plan_id: plan ? plan.plan_id : (data.plan_id || null),
      code: data.code.trim().toUpperCase(),
      title: data.title.trim(),
      description: data.description ? data.description.trim() : null,
      category: data.category || "mining_production",
      expected_unit: data.expected_unit ? data.expected_unit.trim() : "kg",
      unit_category: data.unit_category || "mass",
      frequency: data.frequency || "quarterly",
      requires_numeric: data.requires_numeric !== undefined ? !!data.requires_numeric : true,
      requires_narrative: !!data.requires_narrative,
      requires_evidence: !!data.requires_evidence,
      validation_rules: typeof data.validation_rules === "string" ? JSON.parse(data.validation_rules) : (data.validation_rules || {}),
      effective_start_date: startDate,
      effective_end_date: endDate,
      calendar_system: calendarSystem,
      is_active: data.is_active !== undefined ? !!data.is_active : true,
      version_number: 1,
      created_by: validUserId,
      linked_requirement_id: linkedRequirementId,
    });

    return requirement;
  }

  /**
   * Update an existing National Reporting Requirement
   */
  async updateRequirement(requirementId, data, userId) {
    const requirement = await NationalReportingRequirement.findByPk(requirementId);
    if (!requirement) {
      const err = new Error("National reporting requirement not found");
      err.status = 404;
      throw err;
    }

    if (data.code && data.code.trim().toUpperCase() !== requirement.code) {
      const duplicate = await NationalReportingRequirement.findOne({
        where: {
          code: data.code.trim().toUpperCase(),
          requirement_id: { [Op.ne]: requirementId },
        },
        skipOwnerScope: true,
      });
      if (duplicate) {
        const err = new Error(`Requirement with code '${data.code}' already exists`);
        err.status = 400;
        throw err;
      }
      requirement.code = data.code.trim().toUpperCase();
    }

    if (data.title !== undefined) requirement.title = data.title.trim();
    if (data.linked_requirement_id !== undefined) {
      requirement.linked_requirement_id = await resolveLinkedRequirement(data.linked_requirement_id);
    }
    if (data.description !== undefined) requirement.description = data.description ? data.description.trim() : null;
    if (data.category !== undefined) requirement.category = data.category;
    if (data.expected_unit !== undefined) requirement.expected_unit = data.expected_unit ? data.expected_unit.trim() : requirement.expected_unit;
    if (data.unit_category !== undefined) requirement.unit_category = data.unit_category;
    if (data.frequency !== undefined) requirement.frequency = data.frequency;
    if (data.requires_numeric !== undefined) requirement.requires_numeric = !!data.requires_numeric;
    if (data.requires_narrative !== undefined) requirement.requires_narrative = !!data.requires_narrative;
    if (data.requires_evidence !== undefined) requirement.requires_evidence = !!data.requires_evidence;
    if (data.validation_rules !== undefined) {
      requirement.validation_rules = typeof data.validation_rules === "string" ? JSON.parse(data.validation_rules) : (data.validation_rules || {});
    }
    if (data.calendar_system !== undefined) {
      if (!isValidCalendarSystem(data.calendar_system)) {
        const err = new Error("Invalid calendar_system. Must be 'GC' or 'EC'.");
        err.status = 400;
        throw err;
      }
      requirement.calendar_system = normalizeCalendarSystem(data.calendar_system);
    }
    const calendarSystem = normalizeCalendarSystem(requirement.calendar_system || "GC");
    const inputCalendar = normalizeCalendarSystem(data.input_calendar_system || "GC");

    if (data.effective_start_date !== undefined || data.effective_end_date !== undefined) {
      let newStart =
        data.effective_start_date !== undefined
          ? (data.effective_start_date ? String(data.effective_start_date).trim() : null)
          : requirement.effective_start_date;
      let newEnd =
        data.effective_end_date !== undefined
          ? (data.effective_end_date ? String(data.effective_end_date).trim() : null)
          : requirement.effective_end_date;

      if (newStart && data.effective_start_date !== undefined && inputCalendar === "EC") {
        const resStart = resolveCanonicalDateInput(newStart, "EC");
        if (!resStart.valid) {
          const err = new Error(resStart.message);
          err.status = 400;
          throw err;
        }
        newStart = resStart.canonicalDate;
      }
      if (newEnd && data.effective_end_date !== undefined && inputCalendar === "EC") {
        const resEnd = resolveCanonicalDateInput(newEnd, "EC");
        if (!resEnd.valid) {
          const err = new Error(resEnd.message);
          err.status = 400;
          throw err;
        }
        newEnd = resEnd.canonicalDate;
      }

      if (newStart && !newEnd) {
        newEnd = calculateAnnualEndDate(newStart, calendarSystem);
      }

      if (newStart && newEnd) {
        const val = validateAnnualDateRange(newStart, newEnd);
        if (!val.valid) {
          const err = new Error(val.message);
          err.status = 400;
          throw err;
        }
      }

      requirement.effective_start_date = newStart;
      requirement.effective_end_date = newEnd;
    }
    if (data.is_active !== undefined) requirement.is_active = !!data.is_active;

    requirement.version_number += 1;
    let validUserId = null;
    if (userId) {
      const userExists = await User.findByPk(userId);
      if (userExists) validUserId = userId;
    }
    requirement.updated_by = validUserId;

    await requirement.save();
    return requirement;
  }

  /**
   * Delete or soft-delete a requirement
   */
  async deleteRequirement(requirementId) {
    const requirement = await NationalReportingRequirement.findByPk(requirementId);
    if (!requirement) {
      const err = new Error("National reporting requirement not found");
      err.status = 404;
      throw err;
    }

    const publishedCount = await NationalPublishedRecord.count({
      where: { requirement_id: requirementId },
    });
    if (publishedCount > 0) {
      // If records already published, deactivate rather than delete to protect audit trail
      requirement.is_active = false;
      await requirement.save();
      return { deactivated: true, message: "Requirement has published records and was marked inactive." };
    }

    await requirement.destroy();
    return { deleted: true };
  }

  /**
   * List National Reporting Requirements with summary counters
   */
  async listRequirements(filters = {}) {
    const where = {};
    if (filters.plan_id && filters.plan_id !== "all") {
      where.plan_id = filters.plan_id;
    }
    if (filters.category) {
      where.category = filters.category;
    }
    if (filters.is_active !== undefined && filters.is_active !== null && filters.is_active !== "") {
      where.is_active = filters.is_active === true || filters.is_active === "true";
    }
    if (filters.search) {
      where[Op.or] = [
        { code: { [Op.iLike]: `%${filters.search}%` } },
        { title: { [Op.iLike]: `%${filters.search}%` } },
        { description: { [Op.iLike]: `%${filters.search}%` } },
      ];
    }

    const [requirements, customCategories] = await Promise.all([
      NationalReportingRequirement.findAll({
        where,
        include: [
          {
            model: NationalReportingPlan,
            as: "plan",
            attributes: ["plan_id", "title", "calendar_system", "start_date", "end_date", "status"],
          },
          {
            model: NationalReportingAssignment,
            as: "assignments",
            where: { status: "active" },
            required: false,
            include: [
              {
                model: Region,
                as: "region",
                attributes: ["region_id", "name", "code"],
              },
            ],
          },
          {
            model: User,
            as: "creator",
            attributes: ["user_id", "full_name", "email"],
          },
        ],
        order: [["created_at", "DESC"]],
      }),
      NationalReportingCustomCategory.findAll({
        attributes: ["category_id", "code", "label", "icon"],
      }),
    ]);

    const categoryMap = new Map();
    customCategories.forEach((c) => categoryMap.set(c.code, c));

    return requirements.map((req) => {
      const item = req.toJSON();
      const catMeta = categoryMap.get(item.category);
      item.categoryLabel = catMeta?.label || item.category;
      item.categoryIcon = catMeta?.icon || null;
      item.assignedRegionsCount = item.assignments ? item.assignments.length : 0;

      let totalConfiguredTarget = 0;
      let configuredTargetsCount = 0;
      (item.assignments || []).forEach((asgn) => {
        const resolved = resolveAssignmentTarget(asgn, null);
        if (resolved !== null) {
          totalConfiguredTarget += resolved;
          configuredTargetsCount += 1;
        }
      });
      item.totalConfiguredTarget = configuredTargetsCount > 0 ? Math.round(totalConfiguredTarget * 100) / 100 : null;
      item.configuredTargetsCount = configuredTargetsCount;

      item.periods = generateReportingPeriods(
        item.effective_start_date,
        item.effective_end_date,
        item.frequency,
        normalizeCalendarSystem(item.calendar_system || "GC")
      );
      return item;
    });
  }

  /**
   * Get requirement by ID with full details
   */
  async getRequirementById(requirementId) {
    const requirement = await NationalReportingRequirement.findByPk(requirementId, {
      include: [
        {
          model: NationalReportingAssignment,
          as: "assignments",
          include: [
            {
              model: Region,
              as: "region",
              attributes: ["region_id", "name", "code"],
            },
            {
              model: RegionalRequirementMapping,
              as: "mappings",
              where: { stage: { [Op.in]: ["potential", "confirmed"] } },
              required: false,
            },
          ],
        },
        {
          model: User,
          as: "creator",
          attributes: ["user_id", "full_name", "email"],
        },
      ],
    });

    if (!requirement) {
      const err = new Error("National reporting requirement not found");
      err.status = 404;
      throw err;
    }

    const item = requirement.toJSON();
    if (item.category) {
      const catMeta = await NationalReportingCustomCategory.findOne({
        where: { code: item.category },
        attributes: ["category_id", "code", "label", "icon"],
      });
      item.categoryLabel = catMeta?.label || item.category;
      item.categoryIcon = catMeta?.icon || null;
    }
    item.periods = generateReportingPeriods(
      item.effective_start_date,
      item.effective_end_date,
      item.frequency,
      normalizeCalendarSystem(item.calendar_system || "GC")
    );
    return item;
  }

  /**
   * Synchronize regional assignments for a requirement:
   * - Creates/restores/updates assignments for `regionIds`
   * - Removes/withdraws assignments for regions omitted from `regionIds` (supports `regionIds = []` to clear all)
   */
  async assignRequirementToRegions(requirementId, assignmentPayload, userId) {
    const {
      regionIds = [],
      regionTargets = {}, // map of regionId -> annual_target
      regionPeriodTargets = {}, // map of regionId -> { [periodLabel]: number }
      annualTarget = null,
      isMandatory = true,
      effectiveStartDate = null,
      effectiveEndDate = null,
      frequencyOverride = null,
      notes = null,
    } = assignmentPayload;

    const requirement = await NationalReportingRequirement.findByPk(requirementId);
    if (!requirement) {
      const err = new Error("National reporting requirement not found");
      err.status = 404;
      throw err;
    }

    if (!Array.isArray(regionIds)) {
      const err = new Error("regionIds must be an array");
      err.status = 400;
      throw err;
    }

    await assertValidAssignmentTargets(requirement, regionIds);

    const desiredSet = new Set(regionIds);
    const existingAll = await NationalReportingAssignment.findAll({
      where: { requirement_id: requirementId },
      paranoid: false,
    });

    // 1. Deassign / remove any active (non-deleted) assignments whose region is no longer selected
    for (const existing of existingAll) {
      if (!desiredSet.has(existing.region_id) && !existing.deleted_at) {
        const publishedCount = await NationalPublishedRecord.count({
          where: { assignment_id: existing.assignment_id },
        });
        if (publishedCount > 0) {
          existing.status = "withdrawn";
          await existing.save();
          await existing.destroy();
        } else {
          await existing.destroy({ force: true });
        }
      }
    }

    const createdAssignments = [];
    for (const regionId of regionIds) {
      // Determine per-region annual target
      let targetForRegion = null;
      const hasExplicitRegionTarget =
        regionTargets && Object.prototype.hasOwnProperty.call(regionTargets, regionId);
      if (hasExplicitRegionTarget && regionTargets[regionId] !== "" && regionTargets[regionId] !== null && regionTargets[regionId] !== undefined) {
        targetForRegion = Number(regionTargets[regionId]);
      } else if (!hasExplicitRegionTarget && annualTarget !== null && annualTarget !== undefined && annualTarget !== "") {
        targetForRegion = Number(annualTarget);
      }

      let periodTargetsForRegion = {};
      if (regionPeriodTargets && regionPeriodTargets[regionId]) {
        periodTargetsForRegion = regionPeriodTargets[regionId];
        let totalMonthlySum = 0;
        for (const [, v] of Object.entries(periodTargetsForRegion)) {
          totalMonthlySum += Number(v) || 0;
        }
        if (targetForRegion !== null && !isNaN(targetForRegion) && Object.keys(periodTargetsForRegion).length > 0) {
          const roundedSum = Math.round(totalMonthlySum * 100) / 100;
          const roundedTarget = Math.round(targetForRegion * 100) / 100;
          if (Math.abs(roundedSum - roundedTarget) > 0.01) {
            const diff = (roundedSum - roundedTarget).toFixed(2);
            const err = new Error(
              `Validation Error: Sum of monthly targets (${roundedSum}) must equal the annual target (${roundedTarget}). Difference: ${diff}`
            );
            err.status = 400;
            throw err;
          }
        }
      }

      let existing = existingAll.find((a) => a.region_id === regionId) || null;
      if (existing) {
        if (existing.deleted_at) {
          await existing.restore();
        }
        existing.status = "active";
        existing.is_mandatory = isMandatory;
        existing.effective_start_date = effectiveStartDate;
        existing.effective_end_date = effectiveEndDate;
        existing.frequency_override = frequencyOverride;
        if (targetForRegion !== null && !isNaN(targetForRegion)) {
          existing.annual_target = targetForRegion;
        } else if (hasExplicitRegionTarget && regionTargets[regionId] === "") {
          existing.annual_target = null;
        }
        if (Object.keys(periodTargetsForRegion).length > 0) {
          existing.period_targets = periodTargetsForRegion;
        }
        existing.notes = notes;
        existing.assigned_by = userId || null;
        existing.assigned_at = new Date();
        await existing.save();
        createdAssignments.push(existing);
      } else {
        const assignment = await NationalReportingAssignment.create({
          requirement_id: requirementId,
          region_id: regionId,
          is_mandatory: isMandatory,
          effective_start_date: effectiveStartDate,
          effective_end_date: effectiveEndDate,
          frequency_override: frequencyOverride,
          annual_target: targetForRegion !== null && !isNaN(targetForRegion) ? targetForRegion : null,
          period_targets: Object.keys(periodTargetsForRegion).length > 0 ? periodTargetsForRegion : {},
          status: "active",
          notes,
          assigned_by: userId || null,
          assigned_at: new Date(),
        });
        createdAssignments.push(assignment);
      }
    }

    return createdAssignments;
  }

  /**
   * Update an existing assignment (suspend, withdraw, or update properties including annual_target and period_targets)
   */
  async updateAssignment(assignmentId, updateData) {
    const assignment = await NationalReportingAssignment.findByPk(assignmentId, {
      include: [
        { model: Region, as: "region" },
        { model: NationalReportingRequirement, as: "requirement" },
      ],
    });

    if (!assignment) {
      const err = new Error("Assignment not found");
      err.status = 404;
      throw err;
    }

    if (updateData.status) assignment.status = updateData.status;
    if (updateData.is_mandatory !== undefined) assignment.is_mandatory = !!updateData.is_mandatory;
    if (updateData.frequency_override !== undefined) assignment.frequency_override = updateData.frequency_override;
    if (updateData.notes !== undefined) assignment.notes = updateData.notes ? updateData.notes.trim() : null;
    if (updateData.annual_target !== undefined) {
      assignment.annual_target =
        updateData.annual_target !== null && updateData.annual_target !== "" && !isNaN(Number(updateData.annual_target))
          ? Number(updateData.annual_target)
          : null;
    }
    if (updateData.period_targets !== undefined) {
      if (updateData.period_targets === null || Object.keys(updateData.period_targets).length === 0) {
        assignment.period_targets = {};
      } else if (typeof updateData.period_targets === "object") {
        let totalMonthlySum = 0;
        const cleanedTargets = {};
        for (const [key, val] of Object.entries(updateData.period_targets)) {
          if (val !== null && val !== undefined && val !== "") {
            const numVal = Number(val);
            if (isNaN(numVal) || numVal < 0) {
              const err = new Error(`Target value for period "${key}" must be a non-negative number.`);
              err.status = 400;
              throw err;
            }
            cleanedTargets[key] = numVal;
            totalMonthlySum += numVal;
          }
        }

        const refAnnualTarget =
          updateData.annual_target !== undefined
            ? (updateData.annual_target !== null && updateData.annual_target !== "" ? Number(updateData.annual_target) : null)
            : (assignment.annual_target != null ? Number(assignment.annual_target) : null);

        if (refAnnualTarget !== null && !isNaN(refAnnualTarget) && Object.keys(cleanedTargets).length > 0) {
          const roundedSum = Math.round(totalMonthlySum * 100) / 100;
          const roundedTarget = Math.round(refAnnualTarget * 100) / 100;
          if (Math.abs(roundedSum - roundedTarget) > 0.01) {
            const diff = Math.round((roundedSum - roundedTarget) * 100) / 100;
            const diffStr = diff > 0 ? `+${diff}` : `${diff}`;
            const err = new Error(
              `Validation Error: Sum of monthly targets (${roundedSum}) must equal the preset annual target (${roundedTarget}). Difference: ${diffStr}`
            );
            err.status = 400;
            throw err;
          }
        }

        assignment.period_targets = cleanedTargets;
      }
    }
    if (updateData.effective_start_date !== undefined) {
      assignment.effective_start_date = updateData.effective_start_date ? updateData.effective_start_date : null;
    }
    if (updateData.effective_end_date !== undefined) {
      assignment.effective_end_date = updateData.effective_end_date ? updateData.effective_end_date : null;
    }
    if (updateData.reporting_phase_override !== undefined) {
      assignment.reporting_phase_override = updateData.reporting_phase_override;
    }

    await assignment.save();
    return assignment;
  }

  /**
   * Remove / delete a regional assignment.
   * Preserves historical published records by soft-deleting + marking withdrawn if records exist.
   */
  async deleteAssignment(assignmentId) {
    const assignment = await NationalReportingAssignment.findByPk(assignmentId);
    if (!assignment) {
      const err = new Error("Assignment not found");
      err.status = 404;
      throw err;
    }

    const publishedCount = await NationalPublishedRecord.count({
      where: { assignment_id: assignmentId },
    });
    if (publishedCount > 0) {
      assignment.status = "withdrawn";
      await assignment.save();
      await assignment.destroy();
      return {
        deleted: true,
        withdrawn: true,
        message: "Assignment has published records and was removed from active assignments.",
      };
    }

    await assignment.destroy({ force: true });
    return { deleted: true, message: "Assignment removed successfully." };
  }

  /**
   * On-demand toggle or set period window lock override for a regional assignment
   */
  async toggleAssignmentPeriodLock(assignmentId, { periodLabel, isUnlocked, reason, unlockedUntil }, userId) {
    const assignment = await NationalReportingAssignment.findByPk(assignmentId);
    if (!assignment) {
      const err = new Error("Assignment not found");
      err.status = 404;
      throw err;
    }

    const lockOverrides = { ...(assignment.lock_overrides || {}) };
    const rawKey = String(periodLabel).trim();
    const upperKey = rawKey.toUpperCase();

    let targetUnlocked = isUnlocked;
    if (targetUnlocked === undefined || targetUnlocked === null) {
      const current = (lockOverrides[rawKey] || lockOverrides[upperKey])?.is_unlocked;
      targetUnlocked = !current;
    }

    const overrideObj = {
      is_unlocked: Boolean(targetUnlocked),
      unlocked_by: userId,
      unlocked_at: new Date().toISOString(),
      unlocked_until: unlockedUntil || null,
      reason: reason || (targetUnlocked ? "Unlocked on demand by Federal Administration" : "Locked by Federal Administration"),
    };

    // Store under both raw key and uppercase key for seamless matching
    lockOverrides[rawKey] = overrideObj;
    lockOverrides[upperKey] = overrideObj;

    assignment.lock_overrides = lockOverrides;
    await assignment.save();

    return {
      assignmentId,
      periodLabel: rawKey,
      override: overrideObj,
      lockOverrides,
    };
  }

  /**
   * Open the reporting window of every KPI assignment (all regions) for the periods
   * that fall inside [fromDate, toDate], until `unlockedUntil`. Uses the same period
   * generation and override format as the single "open on demand" action.
   */
  async bulkOpenPeriodWindows({ fromDate, toDate, unlockedUntil, reason }, userId, transaction = null) {
    const configByFreq = {};
    if (NationalReportingPeriodConfig) {
      const configs = await NationalReportingPeriodConfig.findAll({ skipOwnerScope: true });
      for (const c of configs) {
        if (!c.owner_region_id) configByFreq[String(c.frequency).toLowerCase()] = c.toJSON();
      }
    }
    const assignments = await NationalReportingAssignment.findAll({
      include: [{ model: NationalReportingRequirement, as: "requirement" }],
      skipOwnerScope: true,
      transaction,
    });

    const now = new Date().toISOString();
    const summary = { assignments: 0, periods: 0, replaced_overrides: 0, by_frequency: {}, period_labels: new Set() };
    for (const assignment of assignments) {
      const req = assignment.requirement || {};
      const frequency = assignment.frequency_override || req.frequency || "monthly";
      const freqKey = String(frequency).toLowerCase().replace(/[\s\-]/g, "_");
      const calendar = normalizeCalendarSystem(
        assignment.calendar_system_override || req.calendar_system || configByFreq[freqKey]?.calendar_system || "GC"
      );
      const startDate = assignment.effective_start_date || req.effective_start_date || "2026-07-08";
      const endDate = assignment.effective_end_date || req.effective_end_date || calculateAnnualEndDate(startDate, calendar);
      const periods = generateReportingPeriods(startDate, endDate, frequency, calendar).filter(
        (p) => p.start_date >= fromDate && p.end_date <= toDate
      );
      if (!periods.length) continue;

      const overrides = { ...(assignment.lock_overrides || {}) };
      for (const p of periods) {
        const keys = [p.period_label, String(p.period_label).toUpperCase()];
        if (p.division_label) keys.push(p.division_label);
        if (keys.some((k) => overrides[k])) summary.replaced_overrides += 1;
        const entry = {
          is_unlocked: true,
          unlocked_by: userId,
          unlocked_at: now,
          unlocked_until: unlockedUntil,
          reason,
        };
        for (const k of keys) overrides[k] = entry;
        summary.periods += 1;
        summary.period_labels.add(p.period_label);
      }
      assignment.lock_overrides = overrides;
      assignment.changed("lock_overrides", true);
      await assignment.save({ skipOwnerScope: true, transaction });
      summary.assignments += 1;
      summary.by_frequency[freqKey] = (summary.by_frequency[freqKey] || 0) + 1;
    }
    summary.total_assignments = assignments.length;
    summary.period_labels = [...summary.period_labels];
    return summary;
  }

  /**
   * List assignments with filtering and generated recurring periods
   */
  async listAssignments(filters = {}) {
    const where = {};
    if (filters.requirement_id) where.requirement_id = filters.requirement_id;
    if (filters.region_id) where.region_id = filters.region_id;
    if (filters.status) where.status = filters.status;

    // Load period frequency configurations for reporting phase resolution
    let periodConfigs = [];
    if (NationalReportingPeriodConfig) {
      try {
        periodConfigs = await NationalReportingPeriodConfig.findAll();
      } catch (err) {
        console.warn("[WARN] Could not load NationalReportingPeriodConfig:", err.message);
      }
    }
    const configByFreq = {};
    periodConfigs.forEach((cfg) => {
      if (cfg.frequency) configByFreq[cfg.frequency.toLowerCase()] = cfg;
    });

    const assignments = await NationalReportingAssignment.findAll({
      where,
      include: [
        {
          model: NationalReportingRequirement,
          as: "requirement",
          where: filters.plan_id ? { plan_id: filters.plan_id } : undefined,
          required: Boolean(filters.plan_id),
        },
        {
          model: Region,
          as: "region",
          attributes: ["region_id", "name", "code"],
        },
        {
          model: RegionalRequirementMapping,
          as: "mappings",
          attributes: ["mapping_id", "stage", "local_unit", "unit_conversion_factor", "confirmed_at"],
        },
        {
          model: NationalPublishedRecord,
          as: "publishedRecords",
          include: [
            {
              model: User,
              as: "publishedByUser",
              attributes: ["user_id", "full_name", "email", "phone_number"],
            },
          ],
        },
      ],
      order: [["created_at", "DESC"]],
    });

    return assignments.map((assignment) => {
      const item = assignment.toJSON();
      const req = item.requirement || {};
      const frequency = item.frequency_override || req.frequency || "monthly";
      const freqKey = String(frequency).toLowerCase().replace(/[\s\-]/g, "_");
      const effectiveCalendar = normalizeCalendarSystem(
        item.calendar_system_override || req.calendar_system || configByFreq[freqKey]?.calendar_system || "GC"
      );
      item.effective_calendar_system = effectiveCalendar;

      const startDate =
        item.effective_start_date ||
        req.effective_start_date ||
        "2026-07-08";
      const endDate =
        item.effective_end_date ||
        req.effective_end_date ||
        calculateAnnualEndDate(startDate, effectiveCalendar);

      const generatedPeriods = generateReportingPeriods(startDate, endDate, frequency, effectiveCalendar);
      const publishedRecords = item.publishedRecords || [];
      const lockOverrides = item.lock_overrides || {};

      // Resolve phase configuration: check assignment override first, then global config for frequency
      const effectivePhaseConfig = resolveEffectivePhaseConfig(
        frequency,
        item.reporting_phase_override,
        configByFreq
      );
      item.effective_phase_config = effectivePhaseConfig;

      const recurringPeriods = generatedPeriods.map((p) => {
        const periodObj = { ...p };
        const matchingRecord = publishedRecords.find(
          (pub) =>
            String(pub.reporting_period_label).trim().toLowerCase() ===
              periodObj.period_label.trim().toLowerCase() &&
            ["published", "clarification_requested"].includes(pub.status)
        );

        const activeOverride =
          lockOverrides[p.period_label] ||
          lockOverrides[String(p.period_label).toUpperCase()] ||
          (p.division_label ? lockOverrides[p.division_label] : null) ||
          null;

        const periodLock = computePeriodLockStatus({
          period: p,
          lockOverride: activeOverride,
          phaseConfig: effectivePhaseConfig,
        });

        periodObj.is_locked = periodLock.is_locked;
        periodObj.lock_state = periodLock.lock_state;
        periodObj.lock_reason = periodLock.lock_reason;
        periodObj.deadline_date = periodLock.deadline_date;
        periodObj.phase_start_date = periodLock.phase_start_date;
        periodObj.phase_end_date = periodLock.phase_end_date;
        periodObj.is_in_grace_period = periodLock.is_in_grace_period;
        periodObj.is_manually_unlocked = periodLock.is_manually_unlocked;
        periodObj.lock_override = periodLock.lock_override;

        if (matchingRecord) {
          periodObj.status = matchingRecord.status;
          periodObj.submission_status = matchingRecord.status;
          periodObj.reported_actual = matchingRecord.reported_actual;
          periodObj.achievement_rate = matchingRecord.achievement_percent;
          periodObj.annual_achievement_percent = matchingRecord.annual_achievement_percent;
          periodObj.publication_reference = matchingRecord.publication_reference;
          periodObj.published_record_id = matchingRecord.published_record_id;
          periodObj.published_at = matchingRecord.published_at;
          periodObj.revision_number = matchingRecord.revision_number;
          periodObj.publishedByUser = matchingRecord.publishedByUser
            ? {
                user_id: matchingRecord.publishedByUser.user_id,
                full_name: matchingRecord.publishedByUser.full_name,
                email: matchingRecord.publishedByUser.email,
                phone_number: matchingRecord.publishedByUser.phone_number,
              }
            : matchingRecord.snapshot_data?.submitter || null;
        }

        return periodObj;
      });

      item.recurringPeriods = recurringPeriods;
      item.annualRange = { startDate, endDate };
      item.effectivePhaseConfig = effectivePhaseConfig;
      return item;
    });
  }

  /**
   * List nationally published records
   */
  async listPublishedRecords(filters = {}) {
    const where = {};
    if (filters.requirement_id) where.requirement_id = filters.requirement_id;
    if (filters.region_id) where.region_id = filters.region_id;
    if (filters.reporting_year) where.reporting_year = parseInt(filters.reporting_year, 10);
    if (filters.reporting_period_label) where.reporting_period_label = filters.reporting_period_label;
    if (filters.status) where.status = filters.status;

    if (filters.search) {
      where[Op.or] = [
        { publication_reference: { [Op.iLike]: `%${filters.search}%` } },
        { narrative: { [Op.iLike]: `%${filters.search}%` } },
      ];
    }

    return await NationalPublishedRecord.findAll({
      where,
      include: [
        {
          model: NationalReportingRequirement,
          as: "requirement",
          attributes: ["requirement_id", "code", "title", "category", "expected_unit", "frequency"],
        },
        {
          model: Region,
          as: "region",
          attributes: ["region_id", "name", "code"],
        },
        {
          model: User,
          as: "publishedByUser",
          attributes: ["user_id", "full_name", "email", "phone_number"],
        },
        {
          model: User,
          as: "validatedByUser",
          attributes: ["user_id", "full_name", "email", "phone_number"],
        },
      ],
      order: [
        ["reporting_year", "DESC"],
        ["published_at", "DESC"],
      ],
    });
  }

  /**
   * Get single published record
   */
  async getPublishedRecordById(recordId) {
    const record = await NationalPublishedRecord.findByPk(recordId, {
      include: [
        {
          model: NationalReportingRequirement,
          as: "requirement",
          where: filters.plan_id ? { plan_id: filters.plan_id } : undefined,
          required: Boolean(filters.plan_id),
        },
        {
          model: Region,
          as: "region",
        },
        {
          model: User,
          as: "publishedByUser",
          attributes: ["user_id", "full_name", "email", "phone_number"],
        },
        {
          model: User,
          as: "validatedByUser",
          attributes: ["user_id", "full_name", "email", "phone_number"],
        },
      ],
    });

    if (!record) {
      const err = new Error("Published national record not found");
      err.status = 404;
      throw err;
    }

    return record;
  }

  /**
   * Request clarification from region on published record
   */
  async requestClarification(recordId, clarificationNotes, userId) {
    const record = await NationalPublishedRecord.findByPk(recordId, {
      include: [
        { model: NationalReportingRequirement, as: "requirement" },
        { model: Region, as: "region" },
      ],
    });
    if (!record) {
      const err = new Error("Published national record not found");
      err.status = 404;
      throw err;
    }

    record.status = "clarification_requested";
    record.clarification_notes = clarificationNotes;
    await record.save();

    // Dispatch system-wide notification to regional stakeholders
    try {
      const { sendNotification } = require("../utils/notification");
      const regionalUsers = await User.findAll({
        where: {
          region_id: record.region_id,
          is_active: true,
        },
        attributes: ["user_id", "email"],
      });

      if (regionalUsers.length > 0) {
        await sendNotification(regionalUsers, {
          title: `Clarification Requested: ${record.requirement?.title || "National Indicator"}`,
          message: `Federal administrator requested clarification on ${record.reporting_year} ${record.reporting_period_label} report: "${clarificationNotes}"`,
          category: "assignments",
          notification_type: "clarification_requested",
          link_path: `/regions/${record.region_id}/national-reporting?tab=assigned`,
          priority: "high",
          metadata: {
            published_record_id: record.published_record_id,
            requirement_id: record.requirement_id,
            region_id: record.region_id,
          },
        });
      }
    } catch (notifErr) {
      console.error("[NationalReporting] Failed to dispatch clarification notification:", notifErr.message);
    }

    return record;
  }

  /**
   * National Monitoring Dashboard Aggregates & Analytics
   */
  async getNationalDashboardSummary(filters = {}) {
    const rawYear = filters.reporting_year;
    const currentYear =
      rawYear && rawYear !== "all" ? parseInt(rawYear, 10) : new Date().getFullYear();
    const filterByYear = Boolean(rawYear && rawYear !== "all");
    const periodLabel = filters.reporting_period_label && filters.reporting_period_label !== "all"
      ? filters.reporting_period_label
      : null;
    const regionIdFilter = filters.region_id && filters.region_id !== "all" ? filters.region_id : null;
    const categoryFilter = filters.category && filters.category !== "all" ? filters.category : null;
    const requirementIdFilter =
      filters.requirement_id && filters.requirement_id !== "all" ? filters.requirement_id : null;
    const planIdFilter = filters.plan_id && filters.plan_id !== "all" ? filters.plan_id : null;

    // 1. High-level metric counts (filtered by category / requirement_id / plan_id / plan majority year)
    let yearMatchingPlanIds = null;
    if (filterByYear && !planIdFilter) {
      const allPlans = await NationalReportingPlan.findAll({
        attributes: ["plan_id", "start_date", "end_date", "calendar_system"],
        raw: true,
      });
      const matched = allPlans
        .filter((p) => resolvePlanMajorityYear(p) === currentYear)
        .map((p) => p.plan_id);
      if (matched.length > 0) {
        yearMatchingPlanIds = matched;
      }
    }

    const reqWhere = { is_active: true };
    if (categoryFilter) reqWhere.category = categoryFilter;
    if (requirementIdFilter) reqWhere.requirement_id = requirementIdFilter;
    if (planIdFilter) reqWhere.plan_id = planIdFilter;
    else if (yearMatchingPlanIds) reqWhere.plan_id = { [Op.in]: yearMatchingPlanIds };
    const totalRequirementsCount = await NationalReportingRequirement.count({ where: reqWhere });

    const assignmentWhere = { status: "active" };
    if (regionIdFilter) {
      assignmentWhere.region_id = regionIdFilter;
    }
    if (requirementIdFilter) {
      assignmentWhere.requirement_id = requirementIdFilter;
    }

    const reqIncludeWhere = { is_active: true };
    if (categoryFilter) {
      reqIncludeWhere.category = categoryFilter;
    }
    if (planIdFilter) {
      reqIncludeWhere.plan_id = planIdFilter;
    } else if (yearMatchingPlanIds) {
      reqIncludeWhere.plan_id = { [Op.in]: yearMatchingPlanIds };
    }

    const activeAssignments = await NationalReportingAssignment.findAll({
      where: assignmentWhere,
      include: [
        { model: Region, as: "region", attributes: ["region_id", "name", "code", "national_reporting_method"] },
        { model: NationalReportingRequirement, as: "requirement", where: reqIncludeWhere, required: true },
        {
          model: RegionalRequirementMapping,
          as: "mappings",
          where: { stage: { [Op.in]: ["potential", "confirmed"] } },
          required: false,
        },
      ],
    });

    const totalAssignmentsCount = activeAssignments.length;

    // Unique regions assigned
    const assignedRegionMap = new Map();
    activeAssignments.forEach((a) => {
      if (a.region) assignedRegionMap.set(a.region.region_id, a.region);
    });

    const totalAssignedRegionsCount = assignedRegionMap.size;

    // Published & clarification records for the filter period (N6: separate clarification_requested)
    const pubWhere = {
      status: { [Op.in]: ["published", "clarification_requested"] },
      superseded_by_id: null,
    };
    if (filterByYear && !yearMatchingPlanIds) {
      pubWhere.reporting_year = currentYear;
    }
    if (periodLabel) {
      pubWhere.reporting_period_label = periodLabel;
    }
    if (regionIdFilter) {
      pubWhere.region_id = regionIdFilter;
    }
    if (requirementIdFilter) {
      pubWhere.requirement_id = requirementIdFilter;
    }

    const allFetchedRecords = await NationalPublishedRecord.findAll({
      where: pubWhere,
      include: [
        { model: NationalReportingRequirement, as: "requirement", where: reqIncludeWhere, required: true },
        { model: Region, as: "region", attributes: ["region_id", "name", "code"] },
      ],
    });

    const publishedRecords = allFetchedRecords.filter((r) => r.status === "published");
    const clarificationRequestedCount = allFetchedRecords.filter((r) => r.status === "clarification_requested").length;
    const totalPublishedSubmissions = publishedRecords.length;

    // Helper: compute due periods, submitted due periods, and due-period target for an assignment (N1 & N5)
    const nowMs = Date.now();
    const computeAssignmentPeriodStats = (assignment, recordsForAssignment) => {
      const req = assignment.requirement;
      if (!req) {
        return { dueCount: 0, submittedCount: 0, missingCount: 0, dueTarget: null };
      }
      const startDate = assignment.effective_start_date || req.effective_start_date || req.plan?.start_date;
      const endDate = assignment.effective_end_date || req.effective_end_date || req.plan?.end_date;
      const freq = assignment.frequency_override || req.frequency || "quarterly";
      if (!startDate || !endDate) {
        return { dueCount: 0, submittedCount: 0, missingCount: 0, dueTarget: null };
      }
      const effectiveCalendar = normalizeCalendarSystem(
        assignment.calendar_system_override || req.calendar_system || req.plan?.calendar_system || "EC"
      );
      const periods = generateReportingPeriods(startDate, endDate, freq, effectiveCalendar);
      const lockOverrides = assignment.lock_overrides || {};
      const deadlineDays = req.submission_deadline_days != null ? Number(req.submission_deadline_days) : 15;

      const filteredPeriods = periods.filter((p) => {
        if (!p.start_date || !p.end_date) return false;
        if (periodLabel && periodLabel !== "all" && p.period_label.trim().toLowerCase() !== periodLabel.trim().toLowerCase()) {
          return false;
        }
        return true;
      });

      const duePeriods = [];
      for (const p of filteredPeriods) {
        const key = p.period_label.trim().toUpperCase();
        const override = lockOverrides[key] || lockOverrides[p.period_label];
        const isManuallyUnlocked = Boolean(override && override.is_unlocked);
        const e = new Date(p.end_date + "T23:59:59").getTime() + deadlineDays * 86400000;
        if (!isManuallyUnlocked && nowMs > e) {
          duePeriods.push(p);
        }
      }

      const publishedLabels = new Set(
        (recordsForAssignment || []).map((r) => String(r.reporting_period_label || "").trim().toLowerCase())
      );
      const submittedDueCount = duePeriods.filter((p) =>
        publishedLabels.has(p.period_label.trim().toLowerCase())
      ).length;

      let dueTarget = null;
      if (periodLabel && periodLabel !== "all") {
        dueTarget = resolveAssignmentTarget(assignment, periodLabel);
      } else if (duePeriods.length > 0) {
        if (assignment.period_targets && typeof assignment.period_targets === "object") {
          let sum = 0;
          let found = false;
          for (const p of duePeriods) {
            const pt = assignment.period_targets[p.period_label];
            if (pt !== undefined && pt !== null && pt !== "") {
              sum += Number(pt);
              found = true;
            }
          }
          if (found) dueTarget = sum;
        }
        if (dueTarget === null && assignment.annual_target != null && periods.length > 0) {
          const isContinuous = String(req.unit_category || "").toLowerCase() === "percentage";
          dueTarget = isContinuous
            ? Number(assignment.annual_target)
            : (Number(assignment.annual_target) * duePeriods.length) / periods.length;
        }
      }

      return {
        dueCount: duePeriods.length,
        submittedCount: submittedDueCount,
        missingCount: Math.max(0, duePeriods.length - submittedDueCount),
        dueTarget,
      };
    };

    // 2. Mapped assignments vs unmapped
    let mappedCount = 0;
    let confirmedCount = 0;
    activeAssignments.forEach((a) => {
      const hasMappings = a.mappings && a.mappings.length > 0;
      if (hasMappings) {
        mappedCount += 1;
        if (a.mappings.some((m) => m.stage === "confirmed")) {
          confirmedCount += 1;
        }
      }
    });

    // 3. Reporting Window & Administrative Override Monitoring
    let openWindowsCount = 0;
    let lockedWindowsCount = 0;
    let overriddenWindowsCount = 0;

    for (const assignment of activeAssignments) {
      const req = assignment.requirement;
      if (!req) continue;
      const startDate = assignment.effective_start_date || req.effective_start_date;
      const endDate = assignment.effective_end_date || req.effective_end_date;
      const freq = assignment.frequency_override || req.frequency || "quarterly";
      if (!startDate || !endDate) continue;
      const effectiveCalendar = normalizeCalendarSystem(
        assignment.calendar_system_override || req.calendar_system || "GC"
      );

      const periods = generateReportingPeriods(startDate, endDate, freq, effectiveCalendar);
      const lockOverrides = assignment.lock_overrides || {};
      const deadlineDays = req.submission_deadline_days != null ? Number(req.submission_deadline_days) : 15;

      for (const p of periods) {
        if (!p.start_date || !p.end_date) continue;
        if (periodLabel && periodLabel !== "all" && p.period_label.trim().toLowerCase() !== periodLabel.trim().toLowerCase()) {
          continue;
        }

        const key = p.period_label.trim().toUpperCase();
        const override = lockOverrides[key] || lockOverrides[p.period_label];
        const isManuallyUnlocked = Boolean(override && override.is_unlocked);

        if (isManuallyUnlocked) {
          overriddenWindowsCount++;
          openWindowsCount++;
        } else {
          const s = new Date(p.start_date + "T00:00:00").getTime();
          const e = new Date(p.end_date + "T23:59:59").getTime() + (deadlineDays * 86400000);
          if (nowMs >= s && nowMs <= e) {
            openWindowsCount++;
          } else {
            lockedWindowsCount++;
          }
        }
      }
    }

    // 4. Regional compliance & target/actual tracking (N1: period-based due/submitted, N2: no mixed-unit totals)
    const regionalCompliance = [];
    for (const [regionId, region] of assignedRegionMap.entries()) {
      const regionAssignments = activeAssignments.filter((a) => a.region_id === regionId);
      const regionPublished = publishedRecords.filter((p) => p.region_id === regionId);

      const assignedCount = regionAssignments.length;
      let regDueCount = 0;
      let regSubmittedDueCount = 0;
      let regMissingCount = 0;

      let regTarget = 0;
      let regTargetHasValue = false;
      let regConfiguredTargetsCount = 0;
      let regActual = 0;
      let regActualHasValue = false;
      let regAchSum = 0;
      let regAchCount = 0;
      const regUnits = new Set();

      const pubByReqId = new Map();
      regionPublished.forEach((p) => {
        if (!pubByReqId.has(p.requirement_id)) pubByReqId.set(p.requirement_id, []);
        pubByReqId.get(p.requirement_id).push(p);
      });

      regionAssignments.forEach((asgn) => {
        const subs = pubByReqId.get(asgn.requirement_id) || [];
        const pStats = computeAssignmentPeriodStats(asgn, subs);
        regDueCount += pStats.dueCount;
        regSubmittedDueCount += pStats.submittedCount;
        regMissingCount += pStats.missingCount;

        if (asgn.requirement?.expected_unit) {
          regUnits.add(String(asgn.requirement.expected_unit).trim().toLowerCase());
        }

        const configured = pStats.dueTarget !== null ? pStats.dueTarget : resolveAssignmentTarget(asgn, periodLabel);
        let asgnTarget = null;
        if (configured !== null) {
          asgnTarget = configured;
          regTarget += configured;
          regTargetHasValue = true;
          regConfiguredTargetsCount += 1;
        } else {
          const subTarget = subs.find((s) => s.standardized_target != null)?.standardized_target;
          if (subTarget != null) {
            asgnTarget = Number(subTarget);
            regTarget += asgnTarget;
            regTargetHasValue = true;
          }
        }
        let asgnActual = 0;
        let asgnHasActual = false;
        subs.forEach((s) => {
          if (s.standardized_actual !== null && s.standardized_actual !== undefined) {
            asgnActual += Number(s.standardized_actual);
            asgnHasActual = true;
            regActual += Number(s.standardized_actual);
            regActualHasValue = true;
          }
        });
        if (asgnTarget != null && asgnTarget > 0 && asgnHasActual) {
          regAchSum += (asgnActual / asgnTarget) * 100;
          regAchCount += 1;
        }
      });

      const complianceRate =
        regDueCount > 0 ? Math.min(100, Math.round((regSubmittedDueCount / regDueCount) * 100)) : null;
      const isMixedRegionUnits = regUnits.size > 1;
      const regAchievementRate =
        regAchCount > 0 ? Math.round((regAchSum / regAchCount) * 10) / 10 : null;

      regionalCompliance.push({
        regionId,
        regionName: region.name,
        regionCode: region.code,
        assignedRequirementsCount: assignedCount,
        configuredTargetsCount: regConfiguredTargetsCount,
        dueSubmissionsCount: regDueCount,
        publishedSubmissionsCount: regSubmittedDueCount,
        missingSubmissionsCount: regMissingCount,
        complianceRate,
        totalTarget: !isMixedRegionUnits && regTargetHasValue ? Math.round(regTarget * 100) / 100 : null,
        totalActual: !isMixedRegionUnits && regActualHasValue ? Math.round(regActual * 100) / 100 : null,
        achievementRate: regAchievementRate,
        status:
          regDueCount > 0 && regMissingCount === 0
            ? "complete"
            : regSubmittedDueCount > 0
            ? "partial"
            : "pending",
      });
    }

    // Sort regional compliance by highest compliance first, then by configured targets
    regionalCompliance.sort((a, b) => (b.complianceRate ?? -1) - (a.complianceRate ?? -1) || b.assignedRequirementsCount - a.assignedRequirementsCount);

    // 5. Indicator / Requirement Aggregates (Standardized National Totals)
    const customCategories = await NationalReportingCustomCategory.findAll({
      attributes: ["category_id", "code", "label", "icon", "mandate_level", "frequency_default"],
    });
    const categoryMap = new Map();
    customCategories.forEach((c) => {
      categoryMap.set(c.code, c);
    });

    const requirementSummaries = [];
    const requirementsMap = new Map();
    const categoryBreakdownMap = new Map();

    activeAssignments.forEach((a) => {
      if (!requirementsMap.has(a.requirement_id)) {
        requirementsMap.set(a.requirement_id, {
          requirement: a.requirement,
          assignedRegionsCount: 0,
          assignments: [],
          publishedRecords: [],
        });
      }
      requirementsMap.get(a.requirement_id).assignedRegionsCount += 1;
      requirementsMap.get(a.requirement_id).assignments.push(a);

      // Category breakdown aggregation with canonical Amharic category mapping
      const catCode = a.requirement?.category || "general";
      if (!categoryBreakdownMap.has(catCode)) {
        const catMeta = categoryMap.get(catCode);
        categoryBreakdownMap.set(catCode, {
          category: catCode,
          categoryLabel: catMeta?.label || catCode,
          icon: catMeta?.icon || "📊",
          mandateLevel: catMeta?.mandate_level || "standard",
          assignmentsCount: 0,
          publishedCount: 0,
          totalTarget: 0,
          targetHasValue: false,
          totalActual: 0,
          actualHasValue: false,
          unitMap: new Map(),
        });
      }
      const catEntry = categoryBreakdownMap.get(catCode);
      catEntry.assignmentsCount += 1;
      const unitKey = String(a.requirement?.expected_unit || "Unit").trim() || "Unit";
      if (!catEntry.unitMap.has(unitKey)) {
        catEntry.unitMap.set(unitKey, {
          unit: unitKey,
          totalTarget: 0,
          hasTarget: false,
          totalActual: 0,
          hasActual: false,
        });
      }
      const catUnitEntry = catEntry.unitMap.get(unitKey);
      const cfgTarget = resolveAssignmentTarget(a, periodLabel);
      if (cfgTarget !== null) {
        catEntry.totalTarget += cfgTarget;
        catEntry.targetHasValue = true;
        catUnitEntry.totalTarget += cfgTarget;
        catUnitEntry.hasTarget = true;
      }
    });

    publishedRecords.forEach((p) => {
      if (requirementsMap.has(p.requirement_id)) {
        requirementsMap.get(p.requirement_id).publishedRecords.push(p);
      }
      const catCode = p.requirement?.category || "general";
      if (categoryBreakdownMap.has(catCode)) {
        const catEntry = categoryBreakdownMap.get(catCode);
        catEntry.publishedCount += 1;
        const unitKey = String(p.requirement?.expected_unit || "Unit").trim() || "Unit";
        if (!catEntry.unitMap.has(unitKey)) {
          catEntry.unitMap.set(unitKey, {
            unit: unitKey,
            totalTarget: 0,
            hasTarget: false,
            totalActual: 0,
            hasActual: false,
          });
        }
        const catUnitEntry = catEntry.unitMap.get(unitKey);
        if (p.standardized_actual !== null && p.standardized_actual !== undefined) {
          const val = Number(p.standardized_actual);
          catEntry.totalActual += val;
          catEntry.actualHasValue = true;
          catUnitEntry.totalActual += val;
          catUnitEntry.hasActual = true;
        }
      }
    });

    let globalAggregateTarget = 0;
    let globalTargetHasValue = false;
    let globalAggregateActual = 0;
    let globalActualHasValue = false;
    const unitTotalsMap = new Map();

    for (const [reqId, info] of requirementsMap.entries()) {
      const req = info.requirement;
      if (!req) continue;

      let totalTarget = 0;
      let totalActual = 0;
      let targetHasValue = false;
      let actualHasValue = false;

      const submissions = info.publishedRecords;
      submissions.forEach((sub) => {
        if (sub.standardized_actual !== null && sub.standardized_actual !== undefined) {
          totalActual += Number(sub.standardized_actual);
          actualHasValue = true;
        }
      });

      let kpiDueCount = 0;
      let kpiSubmittedDueCount = 0;

      const assignedRegionsBreakdown = (info.assignments || []).map((asgn) => {
        const regSubs = submissions.filter((s) => s.region_id === asgn.region_id);
        const pStats = computeAssignmentPeriodStats({ ...asgn, requirement: req }, regSubs);
        kpiDueCount += pStats.dueCount;
        kpiSubmittedDueCount += pStats.submittedCount;

        const configuredTarget =
          pStats.dueTarget !== null ? pStats.dueTarget : resolveAssignmentTarget(asgn, periodLabel);
        const firstSub = regSubs[0] || null;
        const isContinuous = String(req.unit_category || "").toLowerCase() === "percentage";
        const effectiveTarget =
          configuredTarget !== null
            ? configuredTarget
            : (firstSub?.standardized_target ?? firstSub?.planned_target ?? null);

        if (effectiveTarget !== null && effectiveTarget !== undefined) {
          totalTarget += Number(effectiveTarget);
          targetHasValue = true;
        }

        // N5: with period filter use that period's record; without one use YTD sum (or latest for continuous)
        let effectiveActual = null;
        if (periodLabel && periodLabel !== "all") {
          effectiveActual = firstSub?.standardized_actual ?? firstSub?.reported_actual ?? null;
        } else if (regSubs.length > 0) {
          if (isContinuous) {
            const sorted = [...regSubs].sort((a, b) => String(b.published_at || "").localeCompare(String(a.published_at || "")));
            effectiveActual = sorted[0]?.standardized_actual ?? sorted[0]?.reported_actual ?? null;
          } else {
            effectiveActual = regSubs.reduce(
              (s, r) => s + Number(r.standardized_actual ?? r.reported_actual ?? 0),
              0
            );
          }
        }

        let regionAchievement = null;
        if (effectiveActual != null && effectiveTarget != null && Number(effectiveTarget) > 0) {
          regionAchievement = Math.round((Number(effectiveActual) / Number(effectiveTarget)) * 1000) / 10;
        } else if (firstSub?.achievement_percent != null && periodLabel && periodLabel !== "all") {
          regionAchievement = firstSub.achievement_percent;
        }

        return {
          assignmentId: asgn.assignment_id,
          regionId: asgn.region_id,
          regionName: asgn.region?.name || "Unknown Region",
          regionCode: asgn.region?.code || "",
          isMandatory: asgn.is_mandatory,
          isYtd: !periodLabel || periodLabel === "all",
          status: firstSub ? firstSub.status : "pending_submission",
          submissionMethod: firstSub?.submission_method || asgn.region?.national_reporting_method || "form_based",
          reportedActual: effectiveActual,
          plannedTarget: effectiveTarget,
          annualTarget: asgn.annual_target ?? null,
          localUnit: firstSub?.local_unit || req.expected_unit,
          standardizedActual: effectiveActual,
          standardizedTarget: effectiveTarget,
          standardizedUnit: req.expected_unit,
          achievementPercent: regionAchievement,
          publicationReference: firstSub?.publication_reference || null,
          publishedAt: firstSub?.published_at || null,
          publishedRecordId: firstSub?.published_record_id || null,
          narrative: firstSub?.narrative || null,
        };
      });

      if (targetHasValue) {
        globalAggregateTarget += totalTarget;
        globalTargetHasValue = true;
      }
      if (actualHasValue) {
        globalAggregateActual += totalActual;
        globalActualHasValue = true;
      }

      if (targetHasValue || actualHasValue) {
        const unitKey = String(req.expected_unit || "Unit").trim() || "Unit";
        if (!unitTotalsMap.has(unitKey)) {
          unitTotalsMap.set(unitKey, {
            unit: unitKey,
            totalTarget: 0,
            totalActual: 0,
            hasTarget: false,
            hasActual: false,
            kpiCount: 0,
          });
        }
        const unitEntry = unitTotalsMap.get(unitKey);
        unitEntry.kpiCount += 1;
        if (targetHasValue) {
          unitEntry.totalTarget += totalTarget;
          unitEntry.hasTarget = true;
        }
        if (actualHasValue) {
          unitEntry.totalActual += totalActual;
          unitEntry.hasActual = true;
        }
      }

      const submittedRegionsCount = kpiSubmittedDueCount;
      const isCompleteData = kpiDueCount > 0 && kpiSubmittedDueCount >= kpiDueCount;

      const achievementRate =
        targetHasValue && totalTarget > 0 && actualHasValue
          ? Math.round((totalActual / totalTarget) * 1000) / 10
          : null;

      const catMeta = categoryMap.get(req.category);

      requirementSummaries.push({
        requirementId: req.requirement_id,
        code: req.code,
        title: req.title,
        description: req.description || null,
        category: req.category,
        categoryLabel: catMeta?.label || req.category,
        categoryIcon: catMeta?.icon || null,
        expectedUnit: req.expected_unit,
        frequency: req.frequency,
        assignedRegionsCount: info.assignedRegionsCount,
        duePeriodsCount: kpiDueCount,
        submittedRegionsCount,
        isCompleteData,
        dataCompletenessPercent:
          kpiDueCount > 0
            ? Math.min(100, Math.round((kpiSubmittedDueCount / kpiDueCount) * 100))
            : null,
        nationalTotalTarget: targetHasValue ? Math.round(totalTarget * 100) / 100 : null,
        nationalTotalActual: actualHasValue ? Math.round(totalActual * 100) / 100 : null,
        achievementRate,
        assignedRegions: assignedRegionsBreakdown,
        submissions: submissions.map((s) => ({
          publishedRecordId: s.published_record_id,
          regionId: s.region_id,
          regionName: s.region?.name || "Unknown Region",
          localUnit: s.local_unit,
          reportedActual: s.reported_actual,
          standardizedActual: s.standardized_actual,
          achievementPercent: s.achievement_percent,
          publishedAt: s.published_at,
          publicationReference: s.publication_reference,
          narrative: s.narrative,
        })),
      });
    }

    const categoryBreakdown = Array.from(categoryBreakdownMap.values()).map((c) => {
      const isMixedCatUnits = c.unitMap.size > 1;
      const catReqs = requirementSummaries.filter((r) => r.category === c.category);
      const catDue = catReqs.reduce((s, r) => s + Number(r.duePeriodsCount || 0), 0);
      const catSub = catReqs.reduce((s, r) => s + Number(r.submittedRegionsCount || 0), 0);
      const catAchItems = catReqs.filter((r) => r.achievementRate !== null && r.achievementRate !== undefined);
      const catAvgAch =
        catAchItems.length > 0
          ? Math.round((catAchItems.reduce((s, r) => s + Number(r.achievementRate), 0) / catAchItems.length) * 10) / 10
          : null;
      const roundedTarget = !isMixedCatUnits && c.targetHasValue ? Math.round(c.totalTarget * 100) / 100 : null;
      const roundedActual = !isMixedCatUnits && c.actualHasValue ? Math.round(c.totalActual * 100) / 100 : null;
      const achRate = isMixedCatUnits
        ? catAvgAch
        : roundedTarget != null && roundedTarget > 0 && roundedActual != null
        ? Math.round((roundedActual / roundedTarget) * 1000) / 10
        : null;
      return {
        category: c.category,
        categoryLabel: c.categoryLabel,
        icon: c.icon,
        mandateLevel: c.mandateLevel,
        assignmentsCount: c.assignmentsCount,
        duePeriodsCount: catDue,
        publishedCount: catSub,
        complianceRate: catDue > 0 ? Math.min(100, Math.round((catSub / catDue) * 100)) : null,
        totalTarget: roundedTarget,
        totalActual: roundedActual,
        achievementRate: achRate,
        totalsByUnit: Array.from(c.unitMap.values()).map((u) => ({
          unit: u.unit,
          totalTarget: u.hasTarget ? Math.round(u.totalTarget * 100) / 100 : null,
          totalActual: u.hasActual ? Math.round(u.totalActual * 100) / 100 : null,
        })),
      };
    });

    const kpiWithAch = requirementSummaries.filter((r) => r.achievementRate !== null && r.achievementRate !== undefined);
    const overallAchievementRate =
      kpiWithAch.length > 0
        ? Math.round((kpiWithAch.reduce((s, r) => s + Number(r.achievementRate), 0) / kpiWithAch.length) * 10) / 10
        : null;
    const totalDuePeriods = regionalCompliance.reduce((s, r) => s + Number(r.dueSubmissionsCount || 0), 0);
    const totalSubmittedDuePeriods = regionalCompliance.reduce((s, r) => s + Number(r.publishedSubmissionsCount || 0), 0);
    const totalMissingDuePeriods = regionalCompliance.reduce((s, r) => s + Number(r.missingSubmissionsCount || 0), 0);

    const aggregateTargetsByUnit = Array.from(unitTotalsMap.values())
      .map((u) => {
        const roundedTarget = Math.round(u.totalTarget * 100) / 100;
        const roundedActual = Math.round(u.totalActual * 100) / 100;
        const achRate =
          u.hasTarget && u.totalTarget > 0 && u.hasActual
            ? Math.round((u.totalActual / u.totalTarget) * 1000) / 10
            : null;
        return {
          unit: u.unit,
          totalTarget: roundedTarget,
          totalActual: roundedActual,
          achievementRate: achRate,
          kpiCount: u.kpiCount,
        };
      })
      .sort((a, b) => b.totalTarget - a.totalTarget);

    return {
      filters: {
        reporting_year: currentYear,
        reporting_period_label: periodLabel,
        region_id: regionIdFilter,
        category: categoryFilter,
        requirement_id: requirementIdFilter,
      },
      kpis: {
        totalRequirementsCount,
        totalAssignmentsCount,
        totalAssignedRegionsCount,
        mappedAssignmentsCount: mappedCount,
        confirmedAssignmentsCount: confirmedCount,
        totalPublishedSubmissions,
        clarificationRequestedCount,
        dueSubmissionsCount: totalDuePeriods,
        missingSubmissionsCount: totalMissingDuePeriods,
        overallNationalComplianceRate:
          totalDuePeriods > 0
            ? Math.min(100, Math.round((totalSubmittedDuePeriods / totalDuePeriods) * 100))
            : null,
        aggregateTarget: unitTotalsMap.size === 1 && globalTargetHasValue ? Math.round(globalAggregateTarget * 100) / 100 : null,
        aggregateActual: unitTotalsMap.size === 1 && globalActualHasValue ? Math.round(globalAggregateActual * 100) / 100 : null,
        aggregateTargetsByUnit,
        overallAchievementRate,
        openWindowsCount,
        lockedWindowsCount,
        overriddenWindowsCount,
        totalWindowsCount: openWindowsCount + lockedWindowsCount,
      },
      regionalCompliance,
      requirementSummaries,
      categoryBreakdown,
    };
  }

  /**
   * List all reporting categories (built-in merged with user-defined custom categories)
   */
  async listCategories() {
    let customCategories = [];
    try {
      if (NationalReportingCustomCategory) {
        customCategories = await NationalReportingCustomCategory.findAll({
          order: [["created_at", "ASC"]],
        });
      }
    } catch (e) {
      console.warn("Could not query NationalReportingCustomCategory:", e.message);
    }

    const merged = [...BUILT_IN_CATEGORIES.map((c) => ({ ...c, is_custom: false }))];
    const existingCodes = new Set(merged.map((c) => c.code.toLowerCase()));
    const scopeOwner = getReportingScope()?.ownerId || null;

    for (const cat of customCategories) {
      const code = cat.code.toLowerCase();
      if (!existingCodes.has(code)) {
        merged.push({
          category_id: cat.category_id,
          code: cat.code,
          label: cat.label,
          icon: cat.icon || "📊",
          description: cat.description || "",
          mandate_level: cat.mandate_level || "mandatory_default",
          frequency_default: cat.frequency_default || "monthly",
          typical_units: Array.isArray(cat.typical_units) ? cat.typical_units : [],
          is_custom: true,
          // Inherited from federal or a unit above: visible and usable, not editable here
          is_inherited: Boolean(scopeOwner) && (cat.owner_region_id || null) !== scopeOwner,
          created_at: cat.created_at,
        });
        existingCodes.add(code);
      }
    }

    return merged;
  }

  /**
   * Create a new custom reporting category group
   */
  async createCategory(data, userId) {
    if (!data.code || !data.label) {
      const err = new Error("Code and label are required for a reporting category");
      err.status = 400;
      throw err;
    }

    const cleanCode = data.code
      .toLowerCase()
      .trim()
      .replace(/[\s\-_]+/g, "_");

    // Check collision with built-in
    if (BUILT_IN_CATEGORIES.some((c) => c.code.toLowerCase() === cleanCode)) {
      const err = new Error(`Category code '${cleanCode}' is a reserved built-in category`);
      err.status = 400;
      throw err;
    }

    // Check collision with existing DB custom category within the same owner scope
    const existing = await NationalReportingCustomCategory.findOne({
      where: { code: cleanCode },
    });
    if (existing) {
      const err = new Error(`Reporting category '${cleanCode}' already exists`);
      err.status = 400;
      throw err;
    }

    const newCategory = await NationalReportingCustomCategory.create({
      code: cleanCode,
      label: data.label.trim(),
      icon: data.icon ? data.icon.trim() : "📊",
      description: data.description ? data.description.trim() : "",
      mandate_level: data.mandate_level || "mandatory_default",
      frequency_default: data.frequency_default || "monthly",
      typical_units: Array.isArray(data.typical_units) ? data.typical_units : [],
      created_by: userId || null,
    });

    return {
      ...newCategory.toJSON(),
      is_custom: true,
    };
  }

  /**
   * Delete a reporting category if no indicators are assigned to it
   */
  async deleteCategory(idOrCode) {
    if (!idOrCode) {
      const err = new Error("Category ID or code is required");
      err.status = 400;
      throw err;
    }

    const cat = await NationalReportingCustomCategory.findOne({
      where: {
        [Op.or]: [
          { category_id: idOrCode },
          { code: idOrCode },
        ],
      },
    });

    if (!cat) {
      const err = new Error("Category not found");
      err.status = 404;
      throw err;
    }

    // Inside a unit's own reporting, only its own categories can be deleted
    const scope = getReportingScope();
    if (scope && (cat.owner_region_id || null) !== (scope.ownerId || null)) {
      const err = new Error("This category belongs to the level above and cannot be deleted here.");
      err.status = 403;
      throw err;
    }

    // Check if any requirements are assigned to this category
    const assignedCount = await NationalReportingRequirement.count({
      where: { category: cat.code },
    });

    if (assignedCount > 0) {
      const err = new Error(
        `Cannot delete category '${cat.label}' because ${assignedCount} indicator(s) are assigned to it.`
      );
      err.status = 400;
      throw err;
    }

    await cat.destroy();

    return {
      success: true,
      message: `Category '${cat.label}' deleted successfully`,
    };
  }

  /**
   * Get supported units catalog enriched with user-defined custom measurement units from DB
   */
  async getUnitsCatalogWithCustom() {
    let customUnits = [];
    try {
      if (NationalReportingCustomUnit) {
        customUnits = await NationalReportingCustomUnit.findAll();
      }
    } catch (e) {
      console.warn("Could not query NationalReportingCustomUnit:", e.message);
    }

    return buildSupportedUnitsCatalog(customUnits);
  }

  /**
   * Create a new custom measurement unit
   */
  async createCustomUnit(data, userId) {
    if (!data.unit_code || !data.category) {
      const err = new Error("unit_code and category are required");
      err.status = 400;
      throw err;
    }

    const cleanUnit = normalizeUnit(data.unit_code);
    const cleanCat = normalizeUnit(data.category);
    const cleanBase = data.base_unit ? normalizeUnit(data.base_unit) : cleanUnit;
    const mult = Number(data.multiplier) || 1.0;
    const isBase = !!data.is_base;

    const existing = await NationalReportingCustomUnit.findOne({
      where: { unit_code: cleanUnit },
    });
    if (existing) {
      const err = new Error(`Unit code '${cleanUnit}' already exists`);
      err.status = 400;
      throw err;
    }

    const newUnit = await NationalReportingCustomUnit.create({
      unit_code: cleanUnit,
      label: data.label ? data.label.trim() : cleanUnit,
      category: cleanCat,
      base_unit: cleanBase,
      multiplier: mult,
      is_base: isBase,
      created_by: userId || null,
    });

    // Only register in shared runtime memory table for federal scope
    const scope = getReportingScope();
    if (!scope?.ownerId) {
      registerCustomUnitInTable({
        unitCode: cleanUnit,
        category: cleanCat,
        baseUnit: cleanBase,
        multiplier: mult,
        isBase,
      });
    }

    return newUnit;
  }

  /**
   * Create a new measurement category with initial base unit
   */
  async createMeasurementCategory(data, userId) {
    if (!data.category || !data.base_unit) {
      const err = new Error("category and base_unit are required");
      err.status = 400;
      throw err;
    }

    const cleanCat = normalizeUnit(data.category);
    const cleanBase = normalizeUnit(data.base_unit);

    // Create the base unit for this category
    const baseUnitRecord = await this.createCustomUnit(
      {
        unit_code: cleanBase,
        label: data.base_label || cleanBase,
        category: cleanCat,
        base_unit: cleanBase,
        multiplier: 1.0,
        is_base: true,
      },
      userId
    );

    return {
      category: cleanCat,
      base_unit: cleanBase,
      baseRecord: baseUnitRecord,
    };
  }

  /**
   * Get all period frequency configurations with their custom division names
   */
  async getPeriodConfigs() {
    if (NationalReportingPeriodConfig) {
      const records = await NationalReportingPeriodConfig.findAll({
        order: [["division_count", "DESC"]],
      });
      if (records && records.length > 0) {
        return records;
      }
    }

    // Default configs if database is empty or not yet migrated
    return [
      {
        frequency: "monthly",
        display_title: "Monthly Reporting Divisions",
        division_count: 12,
        divisions: [
          { index: 1, division_key: "Month 1", default_name: "Month 1", custom_name: "Month 1 / Hamle (ሐምሌ)", short_code: "M1" },
          { index: 2, division_key: "Month 2", default_name: "Month 2", custom_name: "Month 2 / Nehase (ነሐሴ)", short_code: "M2" },
          { index: 3, division_key: "Month 3", default_name: "Month 3", custom_name: "Month 3 / Meskerem (መስከረም)", short_code: "M3" },
          { index: 4, division_key: "Month 4", default_name: "Month 4", custom_name: "Month 4 / Tikimt (ጥቅምት)", short_code: "M4" },
          { index: 5, division_key: "Month 5", default_name: "Month 5", custom_name: "Month 5 / Hidar (ኅዳር)", short_code: "M5" },
          { index: 6, division_key: "Month 6", default_name: "Month 6", custom_name: "Month 6 / Tahsas (ታኅሣሥ)", short_code: "M6" },
          { index: 7, division_key: "Month 7", default_name: "Month 7", custom_name: "Month 7 / Tir (ጥር)", short_code: "M7" },
          { index: 8, division_key: "Month 8", default_name: "Month 8", custom_name: "Month 8 / Yakatit (የካቲት)", short_code: "M8" },
          { index: 9, division_key: "Month 9", default_name: "Month 9", custom_name: "Month 9 / Magabit (መጋቢት)", short_code: "M9" },
          { index: 10, division_key: "Month 10", default_name: "Month 10", custom_name: "Month 10 / Miyazia (ሚያዝያ)", short_code: "M10" },
          { index: 11, division_key: "Month 11", default_name: "Month 11", custom_name: "Month 11 / Ginbot (ግንቦት)", short_code: "M11" },
          { index: 12, division_key: "Month 12", default_name: "Month 12", custom_name: "Month 12 / Sene (ሰኔ)", short_code: "M12" },
        ],
      },
      {
        frequency: "quarterly",
        display_title: "Quarterly Reporting Divisions",
        division_count: 4,
        divisions: [
          { index: 1, division_key: "Q1", default_name: "Quarter 1", custom_name: "Quarter 1 (Q1)", short_code: "Q1" },
          { index: 2, division_key: "Q2", default_name: "Quarter 2", custom_name: "Quarter 2 (Q2)", short_code: "Q2" },
          { index: 3, division_key: "Q3", default_name: "Quarter 3", custom_name: "Quarter 3 (Q3)", short_code: "Q3" },
          { index: 4, division_key: "Q4", default_name: "Quarter 4", custom_name: "Quarter 4 (Q4)", short_code: "Q4" },
        ],
      },
      {
        frequency: "semi_annually",
        display_title: "Semi-Annual Reporting Divisions",
        division_count: 2,
        divisions: [
          { index: 1, division_key: "Semester 1", default_name: "Semester 1", custom_name: "First Half (H1)", short_code: "H1" },
          { index: 2, division_key: "Semester 2", default_name: "Semester 2", custom_name: "Second Half (H2)", short_code: "H2" },
        ],
      },
      {
        frequency: "annually",
        display_title: "Annual Reporting Division",
        division_count: 1,
        divisions: [
          { index: 1, division_key: "Annual", default_name: "Annual", custom_name: "Annual Full Fiscal Year", short_code: "Annual" },
        ],
      },
    ];
  }

  /**
   * Update or create period division custom names and reporting phase rules for a reporting frequency
   */
  async updatePeriodConfig(payload, userId) {
    // Support both legacy signature (frequency, divisions, userId) and object payload
    let frequency;
    let divisions;
    let openDaysBefore;
    let closeDaysAfter;
    let allowGracePeriod;
    let phaseDescription;
    let calendarSystem;

    if (typeof payload === "string") {
      frequency = payload;
      divisions = arguments[1];
      userId = arguments[2];
    } else if (payload && typeof payload === "object") {
      frequency = payload.frequency;
      divisions = payload.divisions;
      openDaysBefore = payload.reporting_phase_open_days_before !== undefined ? Number(payload.reporting_phase_open_days_before) : undefined;
      closeDaysAfter = payload.reporting_phase_close_days_after !== undefined ? Number(payload.reporting_phase_close_days_after) : undefined;
      allowGracePeriod = payload.allow_grace_period !== undefined ? Boolean(payload.allow_grace_period) : undefined;
      phaseDescription = payload.phase_description !== undefined ? payload.phase_description : undefined;
      calendarSystem = payload.calendar_system !== undefined ? normalizeCalendarSystem(payload.calendar_system) : undefined;
    }

    if (!frequency) {
      const err = new Error("frequency is required");
      err.status = 400;
      throw err;
    }

    const cleanFreq = String(frequency).toLowerCase().replace(/[\s\-]/g, "_");

    let record = null;
    let inherited = null;
    const scopeOwner = getReportingScope()?.ownerId || null;
    if (NationalReportingPeriodConfig) {
      // Only ever update the current owner's own row (federal or this unit)
      record = await NationalReportingPeriodConfig.findOne({
        where: { frequency: cleanFreq, owner_region_id: scopeOwner },
        skipOwnerScope: true,
      });
      if (!record && scopeOwner) {
        // A unit overriding an inherited setting starts from the inherited values
        const visible = await NationalReportingPeriodConfig.findAll({ where: { frequency: cleanFreq } });
        inherited = visible[0] || null;
      }
    }

    const titleMap = {
      monthly: "Monthly Reporting Divisions",
      quarterly: "Quarterly Reporting Divisions",
      semi_annually: "Semi-Annual Reporting Divisions",
      annually: "Annual Reporting Division",
      daily: "Daily Reporting",
      weekly: "Weekly Reporting",
    };

    if (record) {
      if (Array.isArray(divisions)) {
        record.divisions = divisions;
      }
      if (openDaysBefore !== undefined) record.reporting_phase_open_days_before = openDaysBefore;
      if (closeDaysAfter !== undefined) record.reporting_phase_close_days_after = closeDaysAfter;
      if (allowGracePeriod !== undefined) record.allow_grace_period = allowGracePeriod;
      if (phaseDescription !== undefined) record.phase_description = phaseDescription;
      if (calendarSystem !== undefined) record.calendar_system = calendarSystem;
      record.updated_by = userId || null;
      await record.save();
      return record;
    } else if (NationalReportingPeriodConfig) {
      const base = inherited ? inherited.get({ plain: true }) : {};
      const baseDivisions = Array.isArray(divisions) ? divisions : Array.isArray(base.divisions) ? base.divisions : [];
      record = await NationalReportingPeriodConfig.create({
        frequency: cleanFreq,
        owner_region_id: scopeOwner,
        display_title: base.display_title || titleMap[cleanFreq] || `${frequency} Reporting Divisions`,
        division_count: baseDivisions.length,
        divisions: baseDivisions,
        reporting_phase_open_days_before:
          openDaysBefore !== undefined ? openDaysBefore : base.reporting_phase_open_days_before ?? 5,
        reporting_phase_close_days_after:
          closeDaysAfter !== undefined ? closeDaysAfter : base.reporting_phase_close_days_after ?? 5,
        allow_grace_period:
          allowGracePeriod !== undefined ? allowGracePeriod : base.allow_grace_period ?? true,
        phase_description: phaseDescription !== undefined ? phaseDescription : base.phase_description || null,
        calendar_system: calendarSystem || base.calendar_system || "GC",
        updated_by: userId || null,
      });
      return record;
    }

    return {
      frequency: cleanFreq,
      divisions,
      reporting_phase_open_days_before: openDaysBefore,
      reporting_phase_close_days_after: closeDaysAfter,
      allow_grace_period: allowGracePeriod,
    };
  }
}

module.exports = new NationalReportingService();


"use strict";

const { Op } = require("sequelize");
const {
  Company,
  CompanyLicense,
  LicenseType,
  ProductionItem,
  ProductionItemUnit,
  Mineral,
  MineralUnit,
  LicenseMineral,
  ProductionReportingFrequency,
  CompanyProductionAssignment,
  CompanyReportingPlan,
  CompanyProductionTarget,
  CompanyProductionTargetAmendment,
  CompanyProductionReport,
  LicenseDocumentReport,
  UserFavoriteCompanyAssignment,
  CompanyProductionTargetApprovalHistory,
  CompanyProductionReportingAssignment,
  CompanyStructure,
  Role,
  GoldMeasurementUnit,
  User,
  sequelize,
} = require("../../models");
const {
  roundDecimal,
  calculateAchievementPercentage,
  calculateRemaining,
} = require("./productionDecimalUtils");
const {
  calculateAllowanceWindow,
  classifyReportingDate,
  classifyPeriodRange,
  classifyReportingPeriod,
  buildTargetAlignedReportingHierarchy,
  buildDailyReportingMatrix,
  resolveReportingPeriodForDate,
  attachPeriodOpenings,
  resolveEffectiveCompanyPhaseConfig,
  getBusinessToday,
} = require("./productionPeriodAccessService");
const {
  generateCalendarPeriods: generateEcCalendarPeriods,
  calculateCalendarAnnualEndDate,
} = require("../../utils/calendarUtils");

function addDaysIso(dateStr, days) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function addMonthsAnchoredIso(anchor, months) {
  const [y, m, d] = anchor.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

function generatePlanPeriodRanges(plan, depthOrFreq = "monthly") {
  if (!plan || !plan.start_date || !plan.end_date) return [];
  const start = String(plan.start_date).slice(0, 10);
  const end = String(plan.end_date).slice(0, 10);
  const cal = String(plan.calendar_system || "EC").toUpperCase() === "GC" ? "GC" : "EC";
  const depth = String(depthOrFreq || "monthly").toLowerCase();

  let freq = "monthly";
  let monthsPerPeriod = 1;
  if (depth === "quarterly") {
    freq = "quarterly";
    monthsPerPeriod = 3;
  } else if (depth === "semi_annual" || depth === "semi_annually" || depth === "half_year") {
    freq = "semi_annually";
    monthsPerPeriod = 6;
  } else if (depth === "annual" || depth === "annually" || depth === "year") {
    return [{ start_date: start, end_date: end }];
  }

  if (cal === "GC") {
    const out = [];
    for (let i = 0; i < 600; i++) {
      const pStart = addMonthsAnchoredIso(start, i * monthsPerPeriod);
      if (pStart > end) break;
      let pEnd = addDaysIso(addMonthsAnchoredIso(start, (i + 1) * monthsPerPeriod), -1);
      if (pEnd > end) pEnd = end;
      out.push({ start_date: pStart, end_date: pEnd });
    }
    return out;
  }

  const out = [];
  let cursor = start;
  for (let yr = 0; yr < 50 && cursor <= end; yr++) {
    const yearEnd = calculateCalendarAnnualEndDate(cursor, "EC") || end;
    const sliceEnd = yearEnd < end ? yearEnd : end;
    const ecSlices = generateEcCalendarPeriods(cursor, sliceEnd, freq, "EC");
    if (!ecSlices.length) break;
    for (const s of ecSlices) {
      out.push({ start_date: s.start_date, end_date: s.end_date });
    }
    const lastEnd = ecSlices[ecSlices.length - 1].end_date;
    if (lastEnd >= end) break;
    cursor = addDaysIso(lastEnd, 1);
  }
  return out;
}

/**
 * List assignments with optional filters.
 */
async function listAssignments(query = {}) {
  const where = {};
  if (query.company_id) where.company_id = query.company_id;
  if (query.plan_id) where.plan_id = query.plan_id;
  if (query.license_id) where.license_id = query.license_id;
  if (query.mineral_id) where.mineral_id = query.mineral_id;
  if (query.production_item_id) where.production_item_id = query.production_item_id;
  if (query.is_active !== undefined) {
    where.is_active = query.is_active === "true" || query.is_active === true;
  }

  const rows = await CompanyProductionAssignment.findAll({
    where,
    include: [
      {
        model: CompanyReportingPlan,
        as: "plan",
        attributes: ["plan_id", "title", "calendar_system", "start_date", "end_date", "status"],
        required: false,
      },
      {
        model: Company,
        as: "company",
        attributes: ["company_id", "name", "code", "allow_zero_production_target"],
      },
      {
        model: Mineral,
        as: "mineral",
        attributes: ["mineral_id", "name", "code", "category", "base_unit_id", "default_reporting_unit_id", "is_active"],
        include: [
          { model: GoldMeasurementUnit, as: "baseUnit", attributes: ["unit_id", "name", "code", "symbol"] },
          {
            model: MineralUnit,
            as: "supportedUnits",
            include: [{ model: GoldMeasurementUnit, as: "unit", attributes: ["unit_id", "name", "code", "symbol"] }],
          },
        ],
        required: false,
      },
      {
        model: CompanyLicense,
        as: "license",
        attributes: [
          "license_id",
          "license_number",
          "license_name",
          "mineral_type",
          "region",
          "zone",
          "woreda",
          "status",
          "effective_start_date",
          "effective_end_date",
        ],
        include: [{ model: LicenseType, as: "licenseType", attributes: ["license_type_id", "name", "code", "reporting_mode"] }],
      },
      {
        model: ProductionItem,
        as: "productionItem",
        include: [
          { model: GoldMeasurementUnit, as: "baseUnit" },
          { model: GoldMeasurementUnit, as: "defaultReportingUnit" },
          {
            model: ProductionItemUnit,
            as: "supportedUnits",
            include: [{ model: GoldMeasurementUnit, as: "measurementUnit" }],
          },
        ],
      },
      {
        model: ProductionReportingFrequency,
        as: "reportingFrequency",
      },
      {
        model: GoldMeasurementUnit,
        as: "defaultReportingUnit",
      },
      {
        model: CompanyProductionTarget,
        as: "targets",
        where: { status: { [Op.ne]: "superseded" } },
        required: false,
        include: [
          { model: GoldMeasurementUnit, as: "unit" },
          { model: User, as: "creator", attributes: ["user_id", "full_name", "email"], required: false },
          { model: User, as: "reviewer", attributes: ["user_id", "full_name", "email"], required: false },
        ],
      },
    ],
    order: [
      ["created_at", "DESC"],
      [{ model: CompanyProductionTarget, as: "targets" }, "version_number", "DESC"],
    ],
  });

  const assignmentIds = rows.map((r) => r.assignment_id).filter(Boolean);
  const licenseIds = [...new Set(rows.map((r) => r.license_id).filter(Boolean))];

  const [prodReports, docReports] = await Promise.all([
    assignmentIds.length
      ? CompanyProductionReport.findAll({
          where: {
            assignment_id: { [Op.in]: assignmentIds },
            status: { [Op.notIn]: ["rejected", "superseded"] },
          },
          attributes: ["assignment_id", "report_date", "status", "period_label", "reporting_period_key"],
          raw: true,
        })
      : [],
    licenseIds.length
      ? LicenseDocumentReport.findAll({
          where: {
            license_id: { [Op.in]: licenseIds },
            status: { [Op.notIn]: ["rejected"] },
          },
          attributes: ["license_id", "report_date", "status", "reporting_period_label"],
          raw: true,
        })
      : [],
  ]);

  const prodReportsByAssignment = new Map();
  for (const r of prodReports) {
    if (!prodReportsByAssignment.has(r.assignment_id)) {
      prodReportsByAssignment.set(r.assignment_id, []);
    }
    prodReportsByAssignment.get(r.assignment_id).push({
      report_date: r.report_date,
      status: r.status,
      period_label: r.period_label || r.reporting_period_key || null,
    });
  }

  const docReportsByLicense = new Map();
  for (const r of docReports) {
    if (!docReportsByLicense.has(r.license_id)) {
      docReportsByLicense.set(r.license_id, []);
    }
    docReportsByLicense.get(r.license_id).push({
      report_date: r.report_date,
      status: r.status,
      period_label: r.reporting_period_label || null,
    });
  }

  return rows.map((row) => {
    const plain = row.toJSON();
    plain.effective_phase_config = resolveEffectiveCompanyPhaseConfig(
      plain.reportingFrequency,
      plain
    );
    const isDocOnly = plain.license?.licenseType?.reporting_mode === "document_only";
    const summaryReports = isDocOnly
      ? docReportsByLicense.get(plain.license_id) || []
      : prodReportsByAssignment.get(plain.assignment_id) || [];
    plain.reports_summary = {
      total_reports: summaryReports.length,
      reports: summaryReports,
    };
    return plain;
  });
}

async function getUserFavoriteAssignments(userId) {
  if (!userId) return [];
  const rows = await UserFavoriteCompanyAssignment.findAll({
    where: { user_id: userId },
    attributes: ["assignment_id"],
    raw: true,
  });
  return rows.map((r) => r.assignment_id);
}

async function toggleUserFavoriteAssignment(userId, assignmentId) {
  if (!userId) {
    const err = new Error("User context is required.");
    err.status = 401;
    throw err;
  }
  const assignment = await CompanyProductionAssignment.findByPk(assignmentId, {
    attributes: ["assignment_id"],
  });
  if (!assignment) {
    const err = new Error("Company production assignment not found.");
    err.status = 404;
    throw err;
  }

  const existing = await UserFavoriteCompanyAssignment.findOne({
    where: { user_id: userId, assignment_id: assignmentId },
  });
  if (existing) {
    await existing.destroy();
    return { assignment_id: assignmentId, is_favorite: false };
  }
  await UserFavoriteCompanyAssignment.create({
    user_id: userId,
    assignment_id: assignmentId,
  });
  return { assignment_id: assignmentId, is_favorite: true };
}

/**
 * Get assignment by ID.
 */
async function getAssignmentById(assignmentId) {
  const assignment = await CompanyProductionAssignment.findByPk(assignmentId, {
    include: [
      {
        model: CompanyReportingPlan,
        as: "plan",
        attributes: ["plan_id", "title", "calendar_system", "start_date", "end_date", "status"],
        required: false,
      },
      {
        model: Company,
        as: "company",
        attributes: ["company_id", "name", "code", "allow_zero_production_target"],
      },
      {
        model: Mineral,
        as: "mineral",
        attributes: ["mineral_id", "name", "code", "category", "base_unit_id", "default_reporting_unit_id", "is_active"],
        include: [
          { model: GoldMeasurementUnit, as: "baseUnit", attributes: ["unit_id", "name", "code", "symbol"] },
          {
            model: MineralUnit,
            as: "supportedUnits",
            include: [{ model: GoldMeasurementUnit, as: "unit", attributes: ["unit_id", "name", "code", "symbol"] }],
          },
        ],
        required: false,
      },
      {
        model: CompanyLicense,
        as: "license",
        attributes: [
          "license_id",
          "license_number",
          "license_name",
          "mineral_type",
          "region",
          "zone",
          "woreda",
          "status",
          "effective_start_date",
          "effective_end_date",
        ],
        include: [{ model: LicenseType, as: "licenseType", attributes: ["license_type_id", "name", "code", "reporting_mode"] }],
      },
      {
        model: ProductionItem,
        as: "productionItem",
        include: [
          { model: GoldMeasurementUnit, as: "baseUnit" },
          { model: GoldMeasurementUnit, as: "defaultReportingUnit" },
          {
            model: ProductionItemUnit,
            as: "supportedUnits",
            include: [{ model: GoldMeasurementUnit, as: "measurementUnit" }],
          },
        ],
      },
      {
        model: ProductionReportingFrequency,
        as: "reportingFrequency",
      },
      {
        model: GoldMeasurementUnit,
        as: "defaultReportingUnit",
      },
      {
        model: CompanyProductionTarget,
        as: "targets",
        where: { status: { [Op.ne]: "superseded" } },
        required: false,
        include: [
          { model: GoldMeasurementUnit, as: "unit" },
          { model: User, as: "creator", attributes: ["user_id", "full_name", "email"], required: false },
          { model: User, as: "reviewer", attributes: ["user_id", "full_name", "email"], required: false },
        ],
      },
    ],
    order: [[{ model: CompanyProductionTarget, as: "targets" }, "version_number", "DESC"]],
  });

  if (!assignment) {
    const err = new Error("Company production assignment not found.");
    err.status = 404;
    throw err;
  }
  return assignment;
}

/**
 * Create a new company production assignment.
 */
async function createAssignment(data, userId) {
  let {
    plan_id,
    company_id,
    license_id,
    mineral_id,
    production_item_id,
    reporting_frequency_id,
    target_allocation_depth,
    default_reporting_unit_id,
    effective_from,
    effective_to,
    calendar_system_override,
    requires_review,
    allow_past_reporting,
    past_reporting_duration,
    past_reporting_unit,
    allow_report_updates,
    is_custom_reporting_window,
    reporting_phase_open_days_before,
    reporting_phase_close_days_after,
    allow_grace_period,
    custom_window_notes,
    notes,
  } = data;

  if (!plan_id) {
    const err = new Error("An Annual Company Reporting Plan (plan_id) is required when assigning a production item.");
    err.status = 400;
    throw err;
  }

  const plan = await CompanyReportingPlan.findByPk(plan_id);
  if (!plan) {
    const err = new Error("Company reporting plan not found.");
    err.status = 404;
    throw err;
  }
  if (plan.status === "closed") {
    const err = new Error(`Cannot assign production items to closed reporting plan '${plan.title}'.`);
    err.status = 400;
    throw err;
  }
  effective_from = plan.start_date;
  effective_to = plan.end_date;
  calendar_system_override = plan.calendar_system || "EC";

  if (!company_id || !license_id || (!production_item_id && !mineral_id) || !reporting_frequency_id || !effective_from) {
    const err = new Error("Company ID, License, production item, reporting frequency, and effective start date are required.");
    err.status = 400;
    throw err;
  }

  // Verify company exists
  const company = await Company.findByPk(company_id);
  if (!company) {
    const err = new Error("Company not found.");
    err.status = 404;
    throw err;
  }

  // If license is specified, verify it and enforce strict validation
  if (license_id) {
    const license = await CompanyLicense.findByPk(license_id, {
      include: [{ model: LicenseType, as: "licenseType" }],
    });
    if (!license) {
      const err = new Error("Company license not found.");
      err.status = 404;
      throw err;
    }
    if (license.company_id !== company_id) {
      const err = new Error("The specified license does not belong to this company.");
      err.status = 400;
      throw err;
    }
    if (license.status !== "active") {
      const err = new Error(
        `Cannot configure production reporting on license '${license.license_number}' with status '${license.status}'. Only active licenses can receive production reporting configurations.`
      );
      err.status = 400;
      throw err;
    }
    if (license.effective_start_date && new Date(effective_from) < new Date(license.effective_start_date)) {
      const err = new Error(
        `Assignment effective from date (${effective_from}) cannot be earlier than license effective start date (${license.effective_start_date}).`
      );
      err.status = 400;
      throw err;
    }
    if (license.effective_end_date && effective_to && new Date(effective_to) > new Date(license.effective_end_date)) {
      const err = new Error(
        `Assignment effective to date (${effective_to}) cannot exceed license effective end date (${license.effective_end_date}).`
      );
      err.status = 400;
      throw err;
    }
  }

  // Resolve unified Mineral (preferring mineral_id, or resolving from production_item_id)
  let resolvedMineralId = mineral_id || null;
  let resolvedItemId = production_item_id || null;
  let item = null;
  let mineral = null;

  if (resolvedMineralId) {
    mineral = await Mineral.findByPk(resolvedMineralId);
    if (!mineral) {
      const err = new Error("Mineral not found.");
      err.status = 404;
      throw err;
    }
    if (!mineral.is_active) {
      const err = new Error(`Mineral "${mineral.name}" is inactive and cannot be assigned.`);
      err.status = 400;
      throw err;
    }
    if (!resolvedItemId) {
      if (mineral.legacy_production_item_id) {
        resolvedItemId = mineral.legacy_production_item_id;
      } else {
        const { syncLinkedProductionItem } = require("./mineralService");
        const syncedItem = await syncLinkedProductionItem(mineral);
        resolvedItemId = syncedItem ? syncedItem.production_item_id : null;
      }
    }
    if (license_id) {
      const onLicense = await LicenseMineral.findOne({
        where: { license_id, mineral_id: resolvedMineralId },
      });
      if (!onLicense) {
        const err = new Error(`"${mineral.name}" is not attached to this license.`);
        err.status = 400;
        throw err;
      }
    }
  } else if (resolvedItemId) {
    item = await ProductionItem.findByPk(resolvedItemId);
    if (!item) {
      // Fallback: caller may have passed mineral_id in production_item_id
      mineral = await Mineral.findByPk(resolvedItemId);
      if (!mineral) {
        const err = new Error("Mineral / Production item not found.");
        err.status = 404;
        throw err;
      }
      resolvedMineralId = mineral.mineral_id;
      if (mineral.legacy_production_item_id) {
        resolvedItemId = mineral.legacy_production_item_id;
      } else {
        const { syncLinkedProductionItem } = require("./mineralService");
        const syncedItem = await syncLinkedProductionItem(mineral);
        resolvedItemId = syncedItem ? syncedItem.production_item_id : null;
      }
    } else {
      if (!item.is_active) {
        const err = new Error(`Production item "${item.name}" is inactive and cannot be assigned.`);
        err.status = 400;
        throw err;
      }
      const matchedMineral = await Mineral.findOne({
        where: { legacy_production_item_id: item.production_item_id },
      });
      if (matchedMineral) resolvedMineralId = matchedMineral.mineral_id;

      const { getAllowedProductionItemIdsForLicense } = require("./mineralService");
      const allowed = await getAllowedProductionItemIdsForLicense(license_id);
      if (allowed.length && !allowed.includes(resolvedItemId)) {
        const err = new Error(
          `"${item.name}" is not a production item of this license's minerals. Add the mineral to the license or link the item to one of its minerals.`
        );
        err.status = 400;
        throw err;
      }
    }
  } else {
    const err = new Error("mineral_id or production_item_id is required.");
    err.status = 400;
    throw err;
  }

  // Check duplicate active assignment (scoped to plan_id when provided)
  const duplicateWhere = {
    is_active: true,
    ...(plan_id ? { plan_id } : {}),
    ...(resolvedMineralId ? { mineral_id: resolvedMineralId } : { production_item_id: resolvedItemId }),
  };
  if (license_id) {
    duplicateWhere.license_id = license_id;
  } else {
    duplicateWhere.company_id = company_id;
  }

  const existing = await CompanyProductionAssignment.findOne({
    where: duplicateWhere,
  });
  if (existing) {
    const err = new Error(
      license_id
        ? "An active assignment for this mineral already exists on this license."
        : "An active assignment for this company and mineral already exists."
    );
    err.status = 409;
    throw err;
  }

  const sourceEntity = mineral || item;
  const assignment = await CompanyProductionAssignment.create({
    plan_id: plan_id || null,
    company_id,
    license_id: license_id || null,
    mineral_id: resolvedMineralId,
    production_item_id: resolvedItemId,
    reporting_frequency_id,
    target_allocation_depth: target_allocation_depth || "quarterly",
    default_reporting_unit_id:
      default_reporting_unit_id ||
      sourceEntity?.default_reporting_unit_id ||
      sourceEntity?.base_unit_id ||
      null,
    effective_from,
    effective_to: effective_to || null,
    calendar_system_override: calendar_system_override || null,
    requires_review: !!requires_review,
    allow_past_reporting: !!allow_past_reporting,
    allow_report_updates: !!allow_report_updates,
    past_reporting_duration: past_reporting_duration !== undefined ? Number(past_reporting_duration) : 0,
    past_reporting_unit: past_reporting_unit || "days",
    is_custom_reporting_window: !!is_custom_reporting_window,
    reporting_phase_open_days_before:
      reporting_phase_open_days_before !== undefined && reporting_phase_open_days_before !== null
        ? parseInt(reporting_phase_open_days_before, 10)
        : null,
    reporting_phase_close_days_after:
      reporting_phase_close_days_after !== undefined && reporting_phase_close_days_after !== null
        ? parseInt(reporting_phase_close_days_after, 10)
        : null,
    allow_grace_period: allow_grace_period !== undefined ? !!allow_grace_period : true,
    custom_window_notes: custom_window_notes ? custom_window_notes.trim() : null,
    notes: notes ? notes.trim() : null,
    created_by: userId,
    is_active: true,
  });

  return await getAssignmentById(assignment.assignment_id);
}

/**
 * Update assignment.
 */
async function updateAssignment(assignmentId, data) {
  const assignment = await CompanyProductionAssignment.findByPk(assignmentId);
  if (!assignment) {
    const err = new Error("Assignment not found.");
    err.status = 404;
    throw err;
  }

  // Allow updating assigned product (mineral_id / production_item_id)
  const requestedItemId = data.mineral_id || data.production_item_id;
  if (
    requestedItemId &&
    requestedItemId !== assignment.mineral_id &&
    requestedItemId !== assignment.production_item_id
  ) {
    let resolvedMineral = await Mineral.findByPk(requestedItemId);
    if (!resolvedMineral) {
      resolvedMineral = await Mineral.findOne({
        where: { legacy_production_item_id: requestedItemId },
      });
    }
    if (resolvedMineral) {
      assignment.mineral_id = resolvedMineral.mineral_id;
      if (resolvedMineral.legacy_production_item_id) {
        assignment.production_item_id = resolvedMineral.legacy_production_item_id;
      } else {
        const { syncLinkedProductionItem } = require("./mineralService");
        const syncedItem = await syncLinkedProductionItem(resolvedMineral);
        assignment.production_item_id = syncedItem ? syncedItem.production_item_id : null;
      }
      if (!data.default_reporting_unit_id) {
        assignment.default_reporting_unit_id =
          resolvedMineral.default_reporting_unit_id ||
          resolvedMineral.base_unit_id ||
          assignment.default_reporting_unit_id;
      }
    } else {
      const legacyItem = await ProductionItem.findByPk(requestedItemId);
      if (!legacyItem) {
        const err = new Error("The selected mineral / production item was not found.");
        err.status = 404;
        throw err;
      }
      assignment.production_item_id = legacyItem.production_item_id;
      assignment.mineral_id = null;
      if (!data.default_reporting_unit_id) {
        assignment.default_reporting_unit_id =
          legacyItem.default_reporting_unit_id ||
          legacyItem.base_unit_id ||
          assignment.default_reporting_unit_id;
      }
    }
  }

  // Validate effective dates if modified
  const effFrom = data.effective_from || assignment.effective_from;
  const effTo = data.effective_to !== undefined ? data.effective_to : assignment.effective_to;
  if (effFrom && effTo && new Date(effTo) < new Date(effFrom)) {
    const err = new Error("Effective end date cannot be earlier than effective start date.");
    err.status = 400;
    throw err;
  }

  // Validate unit if modified
  if (data.default_reporting_unit_id) {
    if (data.default_reporting_unit_id !== assignment.default_reporting_unit_id) {
      const item = assignment.production_item_id
        ? await ProductionItem.findByPk(assignment.production_item_id)
        : null;
      const mineral = assignment.mineral_id
        ? await Mineral.findByPk(assignment.mineral_id)
        : null;
      const validUnit = assignment.production_item_id
        ? await ProductionItemUnit.findOne({
            where: {
              production_item_id: assignment.production_item_id,
              unit_id: data.default_reporting_unit_id,
            },
          })
        : null;
      const isDirectItemUnit =
        (item &&
          (item.base_unit_id === data.default_reporting_unit_id ||
            item.default_reporting_unit_id === data.default_reporting_unit_id)) ||
        (mineral &&
          (mineral.base_unit_id === data.default_reporting_unit_id ||
            mineral.default_reporting_unit_id === data.default_reporting_unit_id));
      const measurementUnitExists = await GoldMeasurementUnit.findByPk(
        data.default_reporting_unit_id
      );

      if (!validUnit && !isDirectItemUnit && !measurementUnitExists) {
        const err = new Error("The selected unit is not permitted for this production item.");
        err.status = 400;
        throw err;
      }

      // Auto-create/link in ProductionItemUnit if missing
      if (assignment.production_item_id && !validUnit && (isDirectItemUnit || measurementUnitExists)) {
        await ProductionItemUnit.findOrCreate({
          where: {
            production_item_id: assignment.production_item_id,
            unit_id: data.default_reporting_unit_id,
          },
          defaults: {
            conversion_factor_to_base: 1.0,
            is_default: false,
            is_active: true,
          },
        }).catch(() => {});
      }

      assignment.default_reporting_unit_id = data.default_reporting_unit_id;
    }
  }

  // Ensure current assigned unit has a ProductionItemUnit record
  if (assignment.production_item_id && assignment.default_reporting_unit_id) {
    await ProductionItemUnit.findOrCreate({
      where: {
        production_item_id: assignment.production_item_id,
        unit_id: assignment.default_reporting_unit_id,
      },
      defaults: {
        conversion_factor_to_base: 1.0,
        is_default: true,
        is_active: true,
      },
    }).catch(() => {});
  }

  // Validate frequency if modified
  if (data.reporting_frequency_id) {
    const validFreq = await ProductionReportingFrequency.findByPk(data.reporting_frequency_id);
    if (!validFreq) {
      const err = new Error("The selected reporting frequency does not exist.");
      err.status = 400;
      throw err;
    }
    assignment.reporting_frequency_id = data.reporting_frequency_id;
  }

  if (data.license_id) {
    const license = await CompanyLicense.findByPk(data.license_id);
    if (!license) {
      const err = new Error("The specified license does not exist.");
      err.status = 404;
      throw err;
    }
    if (license.company_id !== assignment.company_id) {
      const err = new Error("The specified license does not belong to this company.");
      err.status = 400;
      throw err;
    }
    assignment.license_id = data.license_id;
  }
  if (data.target_allocation_depth) assignment.target_allocation_depth = data.target_allocation_depth;
  if (data.effective_from) assignment.effective_from = data.effective_from;
  if (data.effective_to !== undefined) assignment.effective_to = data.effective_to;
  if (data.calendar_system_override !== undefined) {
    assignment.calendar_system_override = data.calendar_system_override || null;
  }
  if (data.requires_review !== undefined) assignment.requires_review = !!data.requires_review;
  if (data.allow_past_reporting !== undefined) assignment.allow_past_reporting = !!data.allow_past_reporting;
  if (data.allow_report_updates !== undefined) assignment.allow_report_updates = !!data.allow_report_updates;
  if (data.past_reporting_duration !== undefined) assignment.past_reporting_duration = Number(data.past_reporting_duration);
  if (data.past_reporting_unit !== undefined) assignment.past_reporting_unit = data.past_reporting_unit;
  if (data.notes !== undefined) assignment.notes = data.notes ? data.notes.trim() : null;
  if (data.is_custom_reporting_window !== undefined)
    assignment.is_custom_reporting_window = !!data.is_custom_reporting_window;
  if (data.reporting_phase_open_days_before !== undefined)
    assignment.reporting_phase_open_days_before =
      data.reporting_phase_open_days_before !== null
        ? parseInt(data.reporting_phase_open_days_before, 10)
        : null;
  if (data.reporting_phase_close_days_after !== undefined)
    assignment.reporting_phase_close_days_after =
      data.reporting_phase_close_days_after !== null
        ? parseInt(data.reporting_phase_close_days_after, 10)
        : null;
  if (data.allow_grace_period !== undefined)
    assignment.allow_grace_period = !!data.allow_grace_period;
  if (data.custom_window_notes !== undefined)
    assignment.custom_window_notes = data.custom_window_notes ? data.custom_window_notes.trim() : null;
  if (data.is_active !== undefined) assignment.is_active = !!data.is_active;

  await assignment.save();
  return await getAssignmentById(assignmentId);
}

/**
 * Helper to compute unit factor to base for a production item.
 */
async function getUnitFactorToBase(productionItemId, unitId) {
  const itemUnit = await ProductionItemUnit.findOne({
    where: { production_item_id: productionItemId, unit_id: unitId },
  });
  if (itemUnit) {
    return Number(itemUnit.conversion_factor_to_base);
  }

  const item = await ProductionItem.findByPk(productionItemId, {
    include: [{ model: GoldMeasurementUnit, as: "baseUnit" }],
  });
  const targetUnit = await GoldMeasurementUnit.findByPk(unitId);
  if (item && targetUnit && item.baseUnit && item.baseUnit.conversion_factor > 0) {
    return Number(targetUnit.conversion_factor) / Number(item.baseUnit.conversion_factor);
  }
  return 1.0;
}

/**
 * Save target hierarchy with validation and revision versioning.
 */
async function saveTargetHierarchy({ assignmentId, targets, revisionReason, userId }) {
  const assignment = await CompanyProductionAssignment.findByPk(assignmentId, {
    include: [
      { model: ProductionItem, as: "productionItem" },
      { model: CompanyReportingPlan, as: "plan", required: false },
    ],
  });
  if (!assignment) {
    const err = new Error("Company production assignment not found.");
    err.status = 404;
    throw err;
  }

  if (!Array.isArray(targets) || targets.length === 0) {
    const err = new Error("At least one production target must be provided.");
    err.status = 400;
    throw err;
  }

  // Plan-based period validation safety net
  if (assignment.plan && assignment.plan.start_date && assignment.plan.end_date) {
    const planStart = String(assignment.plan.start_date).slice(0, 10);
    const planEnd = String(assignment.plan.end_date).slice(0, 10);
    const expectedChildren = generatePlanPeriodRanges(assignment.plan, assignment.target_allocation_depth);

    for (const rootTarget of targets) {
      if (
        String(rootTarget.period_start_date).slice(0, 10) !== planStart ||
        String(rootTarget.period_end_date).slice(0, 10) !== planEnd
      ) {
        const err = new Error(
          `Root target dates (${rootTarget.period_start_date} to ${rootTarget.period_end_date}) do not match the Reporting Plan dates (${planStart} to ${planEnd}).`
        );
        err.status = 400;
        throw err;
      }

      const depth = String(assignment.target_allocation_depth || "quarterly").toLowerCase();
      if (depth !== "annual" && depth !== "year") {
        const children = Array.isArray(rootTarget.children) ? rootTarget.children : [];
        if (children.length !== expectedChildren.length) {
          const err = new Error(
            `Expected ${expectedChildren.length} child periods matching the Reporting Plan (${planStart} to ${planEnd}), but received ${children.length}.`
          );
          err.status = 400;
          throw err;
        }
        const expectedSet = new Set(expectedChildren.map((c) => `${c.start_date}_${c.end_date}`));
        for (const ch of children) {
          const key = `${String(ch.period_start_date).slice(0, 10)}_${String(ch.period_end_date).slice(0, 10)}`;
          if (!expectedSet.has(key)) {
            const err = new Error(
              `Child target period '${ch.period_label}' (${ch.period_start_date} to ${ch.period_end_date}) does not match the Reporting Plan periods.`
            );
            err.status = 400;
            throw err;
          }
        }
      }
    }
  }

  // Find latest version number
  const latestTarget = await CompanyProductionTarget.findOne({
    where: { assignment_id: assignmentId },
    order: [["version_number", "DESC"]],
  });
  const newVersion = latestTarget ? latestTarget.version_number + 1 : 1;

  await sequelize.transaction(async (t) => {
    // If there were existing published/approved targets, mark them as superseded
    if (latestTarget) {
      await CompanyProductionTarget.update(
        { status: "superseded" },
        {
          where: {
            assignment_id: assignmentId,
            status: { [Op.in]: ["published", "approved"] },
          },
          transaction: t,
        }
      );
    }

    const createdTargets = [];

    // Recursive helper to validate and insert target hierarchy
    async function insertTargetNode(node, parentTargetId = null, parentNode = null) {
      const {
        target_period_type,
        period_label,
        period_start_date,
        period_end_date,
        target_quantity,
        unit_id,
        children,
      } = node;

      if (!target_period_type || !period_label || !period_start_date || !period_end_date) {
        const err = new Error(`Target period details are incomplete for '${period_label || "unknown"}'.`);
        err.status = 400;
        throw err;
      }

      const numQuantity = Number(target_quantity);
      if (isNaN(numQuantity) || numQuantity < 0) {
        const err = new Error(`Target quantity for '${period_label}' must be zero or a positive number.`);
        err.status = 400;
        throw err;
      }

      const targetUnitId = unit_id || assignment.default_reporting_unit_id;
      const factorToBase = await getUnitFactorToBase(assignment.production_item_id, targetUnitId);
      const targetQuantityBase = roundDecimal(numQuantity * factorToBase, 4);

      // Validate child period bounds inside parent
      if (parentNode) {
        if (
          new Date(period_start_date) < new Date(parentNode.period_start_date) ||
          new Date(period_end_date) > new Date(parentNode.period_end_date)
        ) {
          const err = new Error(
            `Child target period '${period_label}' (${period_start_date} to ${period_end_date}) must fall within parent period '${parentNode.period_label}' (${parentNode.period_start_date} to ${parentNode.period_end_date}).`
          );
          err.status = 400;
          throw err;
        }
      }

      // If children are provided, validate sum against parent
      if (Array.isArray(children) && children.length > 0) {
        let childSumBase = 0;
        for (const child of children) {
          const childQty = Number(child.target_quantity);
          if (isNaN(childQty) || childQty < 0) {
            const err = new Error(`Invalid child target quantity for '${child.period_label}'.`);
            err.status = 400;
            throw err;
          }
          const childUnitId = child.unit_id || targetUnitId;
          const childFactor = await getUnitFactorToBase(assignment.production_item_id, childUnitId);
          childSumBase += childQty * childFactor;
        }

        childSumBase = roundDecimal(childSumBase, 4);
        if (childSumBase > targetQuantityBase + 0.0001) {
          const err = new Error(
            `Child target allocation sum (${childSumBase} base units) exceeds parent target '${period_label}' (${targetQuantityBase} base units).`
          );
          err.status = 400;
          throw err;
        }
        if (Math.abs(childSumBase - targetQuantityBase) > 0.0001) {
          const err = new Error(
            `Child target allocation sum (${childSumBase} base units) must equal parent target '${period_label}' (${targetQuantityBase} base units).`
          );
          err.status = 400;
          throw err;
        }
      }

      // Create target record
      const targetRecord = await CompanyProductionTarget.create(
        {
          assignment_id: assignmentId,
          parent_target_id: parentTargetId,
          version_number: newVersion,
          target_period_type,
          period_label,
          period_start_date,
          period_end_date,
          target_quantity: numQuantity,
          unit_id: targetUnitId,
          target_quantity_base: targetQuantityBase,
          status: "approved",
          revision_reason: revisionReason || null,
          created_by: userId,
          reviewed_by: userId || null,
          reviewed_at: new Date(),
        },
        { transaction: t }
      );

      createdTargets.push(targetRecord);

      if (Array.isArray(children) && children.length > 0) {
        for (const child of children) {
          await insertTargetNode(child, targetRecord.target_id, node);
        }
      }
    }

    for (const rootTarget of targets) {
      await insertTargetNode(rootTarget, null, null);
    }

    await CompanyProductionTargetApprovalHistory.create(
      {
        assignment_id: assignmentId,
        version_number: newVersion,
        action: latestTarget ? "revised" : "approved",
        previous_status: latestTarget ? latestTarget.status : null,
        new_status: "approved",
        comments: revisionReason
          ? `Ministry target ${latestTarget ? "updated" : "configured"}: ${revisionReason}`
          : `Ministry target ${latestTarget ? "updated" : "configured"} (v${newVersion})`,
        actor_id: userId || null,
      },
      { transaction: t }
    );
  });

  return await getTargetsByAssignment(assignmentId, newVersion);
}

/**
 * Get targets for an assignment by version.
 */
async function getTargetsByAssignment(assignmentId, versionNumber) {
  const where = { assignment_id: assignmentId };
  if (versionNumber) {
    where.version_number = versionNumber;
  } else {
    where.status = { [Op.in]: ["approved", "published"] };
  }

  const allTargets = await CompanyProductionTarget.findAll({
    where,
    include: [{ model: GoldMeasurementUnit, as: "unit" }],
    order: [
      ["period_start_date", "ASC"],
      ["target_period_type", "ASC"],
    ],
  });

  return allTargets;
}

/**
 * Submit daily or scheduled production report.
 */
async function submitReport(data, userId, companyScope = null) {
  const {
    company_id,
    assignment_id,
    production_item_id,
    report_date,
    period_label,
    quantity_reported,
    reported_unit_id,
    notes,
  } = data;

  // Derive assignment if not explicitly provided
  let assignment;
  if (assignment_id) {
    assignment = await CompanyProductionAssignment.findByPk(assignment_id, {
      include: [
        { model: ProductionItem, as: "productionItem" },
        { model: ProductionReportingFrequency, as: "reportingFrequency" },
      ],
    });
  } else if (company_id && production_item_id) {
    assignment = await CompanyProductionAssignment.findOne({
      where: { company_id, production_item_id, is_active: true },
      include: [
        { model: ProductionItem, as: "productionItem" },
        { model: ProductionReportingFrequency, as: "reportingFrequency" },
      ],
    });
  }

  if (!assignment) {
    const err = new Error("No active company production assignment found for this company and production item.");
    err.status = 404;
    throw err;
  }

  // Security: If user is scoped to a specific company, strictly verify match
  if (companyScope && assignment.company_id !== companyScope) {
    const err = new Error("Forbidden: You cannot submit reports for another company.");
    err.status = 403;
    throw err;
  }

  // 0. Parent Annual Plan Lifecycle Enforcement (must be initiated/active and not closed/expired)
  if (assignment.plan_id) {
    const parentPlan = await CompanyReportingPlan.findByPk(assignment.plan_id);
    if (parentPlan) {
      const ethTodayStr = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Africa/Addis_Ababa",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date());
      const effectiveEnd = parentPlan.extended_until || parentPlan.end_date;
      if (parentPlan.status === "active" && effectiveEnd && ethTodayStr > effectiveEnd) {
        parentPlan.status = "closed";
        if (!parentPlan.closed_at) parentPlan.closed_at = new Date();
        await parentPlan.save();
      }
      if (parentPlan.status === "draft") {
        const err = new Error("This Annual Companies Reporting Plan has not been initiated yet.");
        err.status = 403;
        throw err;
      }
      if (parentPlan.status === "closed") {
        const err = new Error("This Annual Companies Reporting Plan is closed. No further report updates are permitted.");
        err.status = 403;
        throw err;
      }
    }
  }

  // 1. Target Approval Enforcement (Reporting is locked until target proposal is approved)
  const approvedTarget = await CompanyProductionTarget.findOne({
    where: {
      assignment_id: assignment.assignment_id,
      status: ["approved", "published"],
      target_period_type: "year",
    },
    order: [["version_number", "DESC"]],
  });

  if (!approvedTarget) {
    const err = new Error(
      "Production reporting is locked. The annual production target proposal for this license must be reviewed and approved by the Federal Ministry before periodic reports can be submitted."
    );
    err.status = 403;
    throw err;
  }

  // 2. License Validity Check
  if (assignment.license_id) {
    const license = await CompanyLicense.findByPk(assignment.license_id);
    if (!license || license.status !== "active") {
      const err = new Error(
        `Cannot submit production report. Associated license '${license ? license.license_number : assignment.license_id}' is not active (${license ? license.status : "missing"}).`
      );
      err.status = 403;
      throw err;
    }
    if (license.effective_start_date && new Date(report_date) < new Date(license.effective_start_date)) {
      const err = new Error(
        `Report date (${report_date}) is earlier than license effective start date (${license.effective_start_date}).`
      );
      err.status = 400;
      throw err;
    }
    if (license.effective_end_date && new Date(report_date) > new Date(license.effective_end_date)) {
      const err = new Error(
        `Report date (${report_date}) exceeds license effective end date (${license.effective_end_date}).`
      );
      err.status = 400;
      throw err;
    }
  }

  // 3. Reporting Responsibilities Authorization Check
  const activeResponsibilities = await CompanyProductionReportingAssignment.findAll({
    where: { assignment_id: assignment.assignment_id, is_active: true },
  });
  if (activeResponsibilities.length > 0 && userId) {
    const user = await User.findByPk(userId);
    const isPrivileged = user && (user.role === "company_admin" || user.role === "super_admin" || user.role === "admin");
    if (!isPrivileged) {
      const hasUserMatch = activeResponsibilities.some((r) => r.user_id === userId);
      const hasDeptMatch = activeResponsibilities.some(
        (r) => r.company_structure_id && user && user.company_structure_id === r.company_structure_id
      );
      const hasRoleMatch = activeResponsibilities.some((r) => r.role_id && user && user.role_id === r.role_id);
      if (!hasUserMatch && !hasDeptMatch && !hasRoleMatch) {
        const err = new Error(
          "Forbidden: You are not assigned reporting responsibilities for this production item."
        );
        err.status = 403;
        throw err;
      }
    }
  }

  if (!report_date) {
    const err = new Error("Report date is required.");
    err.status = 400;
    throw err;
  }

  const numQty = Number(quantity_reported);
  if (isNaN(numQty) || numQty < 0) {
    const err = new Error("Reported quantity must be zero or a positive number.");
    err.status = 400;
    throw err;
  }
  if (numQty === 0 && (!notes || !String(notes).trim())) {
    const err = new Error("A narration or justification is required when reporting zero production actual quantity.");
    err.status = 400;
    throw err;
  }

  const freqCode = assignment.reportingFrequency ? assignment.reportingFrequency.code : "daily";

  // Check effective dates for daily reporting
  if (freqCode === "daily") {
    if (new Date(report_date) < new Date(assignment.effective_from)) {
      const err = new Error(`Report date cannot be earlier than assignment effective date (${assignment.effective_from}).`);
      err.status = 400;
      throw err;
    }
    if (assignment.effective_to && new Date(report_date) > new Date(assignment.effective_to)) {
      const err = new Error(`Report date cannot be later than assignment end date (${assignment.effective_to}).`);
      err.status = 400;
      throw err;
    }
  }

  // 4. Centralized Period Access and Frequency-Aware Period Window Enforcement

  const todayStr = getBusinessToday();

  // The reporting period is always derived from the assignment schedule and its
  // reporting frequency (same calendar periods the reporting screen shows), never
  // from target allocation dates.
  const reportingPeriod = resolveReportingPeriodForDate(assignment, report_date, todayStr);
  if (!reportingPeriod) {
    const err = new Error(
      `Report date ${report_date} is outside the assignment schedule (${assignment.effective_from} ~ ${assignment.effective_to || "open"}).`
    );
    err.status = 400;
    throw err;
  }
  await attachPeriodOpenings(assignment, todayStr);

  // Link the report to the approved target allocation covering the report date
  let linkedTargetPeriod = null;
  if (approvedTarget) {
    linkedTargetPeriod = await CompanyProductionTarget.findOne({
      where: {
        assignment_id: assignment.assignment_id,
        version_number: approvedTarget.version_number,
        parent_target_id: approvedTarget.target_id,
        period_start_date: { [Op.lte]: report_date },
        period_end_date: { [Op.gte]: report_date },
      },
    });
  }

  const allowanceWindow = calculateAllowanceWindow(assignment, todayStr);
  const licenseRecord = assignment.license_id ? await CompanyLicense.findByPk(assignment.license_id) : null;
  const periodClassification = classifyReportingPeriod({
    frequencyCode: freqCode,
    dateStr: report_date,
    periodStartDate: reportingPeriod.start,
    periodEndDate: reportingPeriod.end,
    todayStr,
    allowanceWindow,
    license: licenseRecord,
    assignment,
    approvedTarget,
  });

  if (!periodClassification.isAccessible) {
    const err = new Error(periodClassification.reason || "Reporting period is locked.");
    err.status = 403;
    throw err;
  }

  const unitId = reported_unit_id || assignment.default_reporting_unit_id;
  const factorToBase = await getUnitFactorToBase(assignment.production_item_id, unitId);
  const normalizedQuantity = roundDecimal(numQty * factorToBase, 4);

  // Resolve period label and deterministic period key based on frequency
  let resolvedPeriodLabel = period_label ? String(period_label).trim() : null;
  let resolvedPeriodKey = data.reporting_period_key ? String(data.reporting_period_key).trim() : null;

  if (freqCode !== "daily") {
    // One report per reporting period: key and label come from the resolved period.
    if (!resolvedPeriodLabel) resolvedPeriodLabel = reportingPeriod.label;
    if (!resolvedPeriodKey) resolvedPeriodKey = `${freqCode}:${reportingPeriod.start}`;
  }

  if (freqCode === "monthly") {
    const mKey = report_date.slice(0, 7);
    if (!resolvedPeriodLabel) resolvedPeriodLabel = mKey;
    if (!resolvedPeriodKey) resolvedPeriodKey = mKey;
  } else if (freqCode === "quarterly") {
    const qNum = Math.ceil(parseInt(report_date.slice(5, 7), 10) / 3);
    const qKey = `${report_date.slice(0, 4)}-Q${qNum}`;
    if (!resolvedPeriodLabel) resolvedPeriodLabel = qKey;
    if (!resolvedPeriodKey) resolvedPeriodKey = qKey;
  } else if (freqCode === "semi_annual") {
    const hNum = parseInt(report_date.slice(5, 7), 10) <= 6 ? 1 : 2;
    const hKey = `${report_date.slice(0, 4)}-H${hNum}`;
    if (!resolvedPeriodLabel) resolvedPeriodLabel = hKey;
    if (!resolvedPeriodKey) resolvedPeriodKey = hKey;
  } else if (freqCode === "annual") {
    const yKey = report_date.slice(0, 4);
    if (!resolvedPeriodLabel) resolvedPeriodLabel = yKey;
    if (!resolvedPeriodKey) resolvedPeriodKey = yKey;
  } else {
    // Daily
    if (!resolvedPeriodLabel) resolvedPeriodLabel = report_date;
    if (!resolvedPeriodKey) resolvedPeriodKey = report_date;
  }

  // Duplicate check & versioned update check
  const existingReport = await CompanyProductionReport.findOne({
    where: {
      assignment_id: assignment.assignment_id,
      [Op.or]: [
        { report_date },
        { reporting_period_key: resolvedPeriodKey },
        // any report already dated inside the same reporting period
        { report_date: { [Op.between]: [reportingPeriod.start, reportingPeriod.end] } },
      ],
      status: { [Op.notIn]: ["rejected", "superseded"] },
    },
    order: [["version_number", "DESC"]],
  });

  const latestRejectedReport = await CompanyProductionReport.findOne({
    where: {
      assignment_id: assignment.assignment_id,
      [Op.or]: [
        { report_date },
        { reporting_period_key: resolvedPeriodKey },
        { report_date: { [Op.between]: [reportingPeriod.start, reportingPeriod.end] } },
      ],
      status: "rejected",
    },
    order: [["version_number", "DESC"], ["created_at", "DESC"]],
  });

  // Revisions keep the key of the report they revise (older reports may use an older key format)
  if (existingReport && existingReport.reporting_period_key) {
    resolvedPeriodKey = existingReport.reporting_period_key;
  } else if (latestRejectedReport && latestRejectedReport.reporting_period_key) {
    resolvedPeriodKey = latestRejectedReport.reporting_period_key;
  }

  let versionNumber = 1;
  let parentReportId = null;
  let revisionReason = null;
  let status = assignment.requires_review ? "submitted" : "approved";

  if (existingReport) {
    if (freqCode !== "daily") {
      // Check if an update request is already pending approval
      const pendingRevision = await CompanyProductionReport.findOne({
        where: {
          assignment_id: assignment.assignment_id,
          reporting_period_key: resolvedPeriodKey,
          status: ["submitted", "pending_approval"],
          parent_report_id: { [Op.ne]: null },
        },
      });
      if (pendingRevision) {
        const err = new Error(`An update request for ${resolvedPeriodLabel} (Version v${pendingRevision.version_number}) is already pending approval by the Ministry.`);
        err.status = 409;
        throw err;
      }

      // Limit: only 1 report + 1 approved update allowed per period (unless unlocked by admin)
      const approvedRevision = await CompanyProductionReport.findOne({
        where: {
          assignment_id: assignment.assignment_id,
          reporting_period_key: resolvedPeriodKey,
          status: "approved",
          parent_report_id: { [Op.ne]: null },
        },
      });
      if (approvedRevision && companyScope && existingReport.is_locked !== false) {
        const err = new Error(
          `Update limit reached for ${resolvedPeriodLabel}: only 1 initial report and 1 approved update are allowed per period.`
        );
        err.status = 403;
        throw err;
      }

      revisionReason = (data.revision_reason || data.notes || "Update requested by company").trim();
      const maxPrevVersion = Math.max(
        existingReport.version_number || 1,
        latestRejectedReport?.version_number || 0
      );
      versionNumber = maxPrevVersion + 1;
      parentReportId = existingReport.report_id;
      // Update requests always require admin approval
      status = "submitted";
    } else {
      // Daily reporting prevents duplicate report for the exact same date
      const err = new Error(`A production report for ${resolvedPeriodLabel} has already been submitted for this item.`);
      err.status = 409;
      throw err;
    }
  } else if (latestRejectedReport) {
    // Initial report was rejected -> allow 1 amendment per rejection
    versionNumber = (latestRejectedReport.version_number || 1) + 1;
    parentReportId = latestRejectedReport.report_id;
    revisionReason = (data.revision_reason || data.notes || "Amended after rejection").trim();
    status = "submitted";
  }

  const resolvedTargetPeriodId = linkedTargetPeriod ? linkedTargetPeriod.target_id : (approvedTarget ? approvedTarget.target_id : null);

  const sanitizedAttachments = Array.isArray(data.evidence_attachments)
    ? data.evidence_attachments.map((att, idx) => {
        const label = String(att?.label || "").trim();
        const description = String(att?.description || "").trim();
        if (!label || !description) {
          const err = new Error(
            `Attachment #${idx + 1} must include both a display label and a description of its relation to the KPI.`
          );
          err.status = 400;
          throw err;
        }
        return {
          attachment_id: att.attachment_id || null,
          file_name: att.file_name || label,
          file_path: att.file_path || att.file_url || "",
          mime_type: att.mime_type || null,
          size: att.size ?? null,
          label,
          description,
        };
      })
    : [];

  const report = await sequelize.transaction(async (t) => {
    const created = await CompanyProductionReport.create(
      {
        company_id: assignment.company_id,
        assignment_id: assignment.assignment_id,
        license_id: assignment.license_id || null,
        approved_target_version: approvedTarget ? approvedTarget.version_number : null,
        target_period_id: resolvedTargetPeriodId,
        reporting_frequency: freqCode,
        reporting_period_key: resolvedPeriodKey,
        company_structure_id: data.company_structure_id || null,
        mineral_id: assignment.mineral_id || null,
        production_item_id: assignment.production_item_id || null,
        report_date,
        period_label: resolvedPeriodLabel,
        quantity_reported: numQty,
        reported_unit_id: unitId,
        normalized_quantity: normalizedQuantity,
        version_number: versionNumber,
        parent_report_id: parentReportId,
        revision_reason: revisionReason,
        status,
        is_locked: true,
        unlocked_by: null,
        unlocked_at: null,
        unlock_reason: null,
        notes: notes ? notes.trim() : null,
        evidence_attachments: sanitizedAttachments,
        submitted_by: userId,
      },
      { transaction: t }
    );

    if (parentReportId && status === "approved") {
      await CompanyProductionReport.update(
        { status: "superseded" },
        {
          where: {
            report_id: parentReportId,
            status: { [Op.ne]: "superseded" },
          },
          transaction: t,
        }
      );
    }

    return created;
  });

  return await getReportById(report.report_id);
}

/**
 * Get report by ID.
 */
async function getReportById(reportId) {
  const report = await CompanyProductionReport.findByPk(reportId, {
    include: [
      { model: Company, as: "company", attributes: ["company_id", "name", "code"] },
      {
        model: ProductionItem,
        as: "productionItem",
        include: [{ model: GoldMeasurementUnit, as: "baseUnit" }],
      },
      { model: GoldMeasurementUnit, as: "reportedUnit" },
      { model: User, as: "submittedByUser", attributes: ["user_id", "full_name", "email"] },
      { model: User, as: "reviewedByUser", attributes: ["user_id", "full_name", "email"] },
    ],
  });

  if (!report) {
    const err = new Error("Production report not found.");
    err.status = 404;
    throw err;
  }
  return report;
}

/**
 * Update / correct a report.
 */
async function updateReport(reportId, data, userId, companyScope = null) {
  const report = await CompanyProductionReport.findByPk(reportId);
  if (!report) {
    const err = new Error("Production report not found.");
    err.status = 404;
    throw err;
  }

  if (companyScope && report.company_id !== companyScope) {
    const err = new Error("Forbidden: You cannot edit reports for another company.");
    err.status = 403;
    throw err;
  }

  if (companyScope && report.is_locked !== false) {
    const err = new Error(
      "This production report is automatically locked after submission. An administrator must unlock it before you can edit it."
    );
    err.status = 403;
    throw err;
  }

  if (data.quantity_reported !== undefined) {
    const numQty = Number(data.quantity_reported);
    if (isNaN(numQty) || numQty < 0) {
      const err = new Error("Reported quantity must be zero or a positive number.");
      err.status = 400;
      throw err;
    }
    const effectiveNotes = data.notes !== undefined ? data.notes : report.notes;
    if (numQty === 0 && (!effectiveNotes || !String(effectiveNotes).trim())) {
      const err = new Error("A narration or justification is required when reporting zero production actual quantity.");
      err.status = 400;
      throw err;
    }
    report.quantity_reported = numQty;

    const unitId = data.reported_unit_id || report.reported_unit_id;
    const factorToBase = await getUnitFactorToBase(report.production_item_id, unitId);
    report.normalized_quantity = roundDecimal(numQty * factorToBase, 4);
    if (data.reported_unit_id) report.reported_unit_id = unitId;
  }

  if (data.notes !== undefined) report.notes = data.notes ? data.notes.trim() : null;

  await report.save();
  return await getReportById(reportId);
}

/**
 * Unlock / reopen a submitted production report (Administrator only).
 */
async function unlockReport(reportId, { reason } = {}, userId = null) {
  const report = await CompanyProductionReport.findByPk(reportId);
  if (!report) {
    const err = new Error("Production report not found.");
    err.status = 404;
    throw err;
  }

  report.is_locked = false;
  report.unlocked_by = userId || null;
  report.unlocked_at = new Date();
  report.unlock_reason = reason ? String(reason).trim() : "Unlocked by administrator";
  await report.save();

  return await getReportById(reportId);
}

/**
 * Review / Approve / Reject report.
 */
async function reviewReport(reportId, { action, review_comments }, userId) {
  const report = await CompanyProductionReport.findByPk(reportId);
  if (!report) {
    const err = new Error("Production report not found.");
    err.status = 404;
    throw err;
  }

  if (!["approved", "rejected"].includes(action)) {
    const err = new Error("Review action must be either 'approved' or 'rejected'.");
    err.status = 400;
    throw err;
  }

  await sequelize.transaction(async (t) => {
    report.status = action;
    report.reviewed_by = userId;
    report.reviewed_at = new Date();
    report.review_comments = review_comments ? review_comments.trim() : null;

    await report.save({ transaction: t });

    // If this report is an approved revision, mark parent and older approved versions for this period as "superseded"
    if (action === "approved" && report.parent_report_id) {
      await CompanyProductionReport.update(
        { status: "superseded" },
        {
          where: {
            [Op.or]: [
              { report_id: report.parent_report_id },
              {
                assignment_id: report.assignment_id,
                reporting_period_key: report.reporting_period_key,
                report_id: { [Op.ne]: report.report_id },
                status: "approved",
              },
            ],
            status: { [Op.ne]: "superseded" },
          },
          transaction: t,
        }
      );
    }
  });
  return await getReportById(reportId);
}

/**
 * List production reports with pagination and filtering.
 */
async function listReports(query = {}, companyScope = null) {
  const where = {};
  if (companyScope) {
    where.company_id = companyScope;
  } else if (query.company_id) {
    where.company_id = query.company_id;
  }

  if (query.production_item_id) {
    where[Op.or] = [
      { production_item_id: query.production_item_id },
      { mineral_id: query.production_item_id },
    ];
  }
  if (query.mineral_id) where.mineral_id = query.mineral_id;
  if (query.assignment_id) where.assignment_id = query.assignment_id;
  if (query.status) where.status = query.status;

  if (query.start_date || query.end_date) {
    where.report_date = {};
    if (query.start_date) where.report_date[Op.gte] = query.start_date;
    if (query.end_date) where.report_date[Op.lte] = query.end_date;
  }

  if (String(query.approved_plan_only || "").toLowerCase() === "true") {
    where[Op.and] = [
      ...(Array.isArray(where[Op.and]) ? where[Op.and] : []),
      sequelize.literal(
        `EXISTS (SELECT 1 FROM company_production_targets cpt WHERE cpt.assignment_id = "CompanyProductionReport"."assignment_id" AND cpt.deleted_at IS NULL AND cpt.status IN ('approved', 'published'))`
      ),
    ];
  }

  const page = parseInt(query.page, 10) || 1;
  const limit = parseInt(query.limit, 10) || 50;
  const offset = (page - 1) * limit;

  const { rows, count } = await CompanyProductionReport.findAndCountAll({
    where,
    include: [
      { model: Company, as: "company", attributes: ["company_id", "name", "code"] },
      {
        model: CompanyProductionAssignment,
        as: "assignment",
        attributes: ["assignment_id", "license_id"],
        required: Boolean(query.license_type_id),
        include: [
          {
            model: CompanyLicense,
            as: "license",
            attributes: ["license_id", "license_number", "license_name", "license_type_id"],
            required: Boolean(query.license_type_id),
            ...(query.license_type_id ? { where: { license_type_id: query.license_type_id } } : {}),
            include: [
              {
                model: LicenseType,
                as: "licenseType",
                attributes: ["license_type_id", "name", "code"],
              },
            ],
          },
        ],
      },
      {
        model: Mineral,
        as: "mineral",
        attributes: ["mineral_id", "name", "code"],
        include: [{ model: GoldMeasurementUnit, as: "baseUnit" }],
        required: false,
      },
      {
        model: ProductionItem,
        as: "productionItem",
        include: [{ model: GoldMeasurementUnit, as: "baseUnit" }],
      },
      { model: GoldMeasurementUnit, as: "reportedUnit" },
      { model: User, as: "submittedByUser", attributes: ["user_id", "full_name", "email"] },
      { model: User, as: "reviewedByUser", attributes: ["user_id", "full_name", "email"] },
    ],
    order: [["report_date", "DESC"], ["created_at", "DESC"]],
    limit,
    offset,
  });

  return {
    reports: rows,
    total: count,
    page,
    totalPages: Math.ceil(count / limit),
  };
}

/**
 * Calculation Engine: Calculate production performance against targets for a period.
 */
async function calculateProductionPerformance({
  companyId,
  productionItemId,
  assignmentId = null,
  startDate,
  endDate,
  periodType = null,
  periodLabel = null,
  asOfDate = null,
}) {
  // 1. Fetch assignment and item
  let assignment;
  if (assignmentId) {
    assignment = await CompanyProductionAssignment.findByPk(assignmentId, {
      include: [
        { model: CompanyReportingPlan, as: "plan", required: false },
        { model: CompanyLicense, as: "license", required: false },
        {
          model: ProductionItem,
          as: "productionItem",
          include: [{ model: GoldMeasurementUnit, as: "baseUnit" }],
        },
        {
          model: Mineral,
          as: "mineral",
          include: [{ model: GoldMeasurementUnit, as: "baseUnit" }],
          required: false,
        },
        { model: ProductionReportingFrequency, as: "reportingFrequency" },
        { model: GoldMeasurementUnit, as: "defaultReportingUnit" },
      ],
    });
  } else {
    // If not specified by assignmentId, find active assignments prioritizing the one with targets
    const assignments = await CompanyProductionAssignment.findAll({
      where: {
        company_id: companyId,
        production_item_id: productionItemId,
        is_active: true,
      },
      include: [
        { model: CompanyReportingPlan, as: "plan", required: false },
        { model: CompanyLicense, as: "license", required: false },
        {
          model: ProductionItem,
          as: "productionItem",
          include: [{ model: GoldMeasurementUnit, as: "baseUnit" }],
        },
        {
          model: Mineral,
          as: "mineral",
          include: [{ model: GoldMeasurementUnit, as: "baseUnit" }],
          required: false,
        },
        { model: ProductionReportingFrequency, as: "reportingFrequency" },
        { model: GoldMeasurementUnit, as: "defaultReportingUnit" },
        {
          model: CompanyProductionTarget,
          as: "targets",
          required: false,
        },
      ],
    });

    if (assignments.length > 0) {
      assignment = assignments.find((a) => a.targets && a.targets.length > 0) || assignments[0];
    }
  }

  if (!assignment) {
    return {
      has_assignment: false,
      message: "No active production assignment found for this company and item.",
    };
  }

  // 2. Fetch published or approved target for the period
  const approvedStatusList = ["approved", "published"];
  let target = null;
  let rangeTargetSum = null;
  let latestTargetVersion = null;

  const latestRootTarget = await CompanyProductionTarget.findOne({
    where: {
      assignment_id: assignment.assignment_id,
      status: approvedStatusList,
      target_period_type: "year",
    },
    include: [
      { model: GoldMeasurementUnit, as: "unit" },
      { model: User, as: "creator", attributes: ["user_id", "full_name", "email"], required: false },
      { model: User, as: "reviewer", attributes: ["user_id", "full_name", "email"], required: false },
    ],
    order: [["version_number", "DESC"], ["period_start_date", "ASC"]],
  });

  if (latestRootTarget) {
    latestTargetVersion = latestRootTarget.version_number;
  }

  if (periodLabel) {
    target = await CompanyProductionTarget.findOne({
      where: {
        assignment_id: assignment.assignment_id,
        status: approvedStatusList,
        period_label: periodLabel,
      },
      include: [{ model: GoldMeasurementUnit, as: "unit" }],
      order: [["version_number", "DESC"]],
    });
  } else if (startDate && endDate) {
    // 2f: Sum child period targets falling inside the requested date range
    const childWhere = {
      assignment_id: assignment.assignment_id,
      status: approvedStatusList,
      target_period_type: { [Op.ne]: "year" },
      period_start_date: { [Op.lte]: endDate },
      period_end_date: { [Op.gte]: startDate },
    };
    if (latestTargetVersion !== null) {
      childWhere.version_number = latestTargetVersion;
    }
    const matchingChildren = await CompanyProductionTarget.findAll({
      where: childWhere,
      include: [{ model: GoldMeasurementUnit, as: "unit" }],
      order: [["period_start_date", "ASC"]],
    });
    if (matchingChildren.length > 0) {
      rangeTargetSum = roundDecimal(
        matchingChildren.reduce((s, c) => s + Number(c.target_quantity || 0), 0),
        4
      );
      target = matchingChildren[0];
    } else {
      target = latestRootTarget;
    }
  } else if (periodType) {
    target = await CompanyProductionTarget.findOne({
      where: {
        assignment_id: assignment.assignment_id,
        status: approvedStatusList,
        target_period_type: periodType,
      },
      include: [{ model: GoldMeasurementUnit, as: "unit" }],
      order: [["version_number", "DESC"], ["period_start_date", "ASC"]],
    });
  } else {
    target = latestRootTarget;
  }

  // Fallback to any approved target if year target is not present
  if (!target && !periodLabel && !startDate) {
    target = await CompanyProductionTarget.findOne({
      where: { assignment_id: assignment.assignment_id, status: approvedStatusList },
      include: [{ model: GoldMeasurementUnit, as: "unit" }],
      order: [["version_number", "DESC"], ["period_start_date", "ASC"]],
    });
    if (target && latestTargetVersion === null) latestTargetVersion = target.version_number;
  }

  // Effective period boundaries
  const effStart =
    startDate ||
    (target ? target.period_start_date : null) ||
    assignment.plan?.start_date ||
    assignment.effective_from;
  const effEnd =
    endDate ||
    (target ? target.period_end_date : null) ||
    assignment.plan?.end_date ||
    new Date().toISOString().slice(0, 10);

  // 3. Sum cumulative actual production reports in this period strictly for this assignment
  const reportWhere = {
    assignment_id: assignment.assignment_id,
    report_date: {
      [Op.gte]: effStart,
      [Op.lte]: effEnd,
    },
    status: { [Op.ne]: "rejected" },
  };

  const reports = await CompanyProductionReport.findAll({
    where: reportWhere,
    attributes: [
      "report_id",
      "parent_report_id",
      "version_number",
      "report_date",
      "reporting_period_key",
      "period_label",
      "quantity_reported",
      "reported_unit_id",
      "normalized_quantity",
      "status",
    ],
    order: [["report_date", "ASC"]],
  });

  // 2g: Only approved (latest non-superseded) reports count toward verified actuals; submitted count separately as pending
  let totalActualBase = 0;
  let pendingActualBase = 0;
  const validNonSupersededReports = [];
  for (const r of reports) {
    if (r.status === "superseded" || r.status === "rejected") continue;
    if (r.parent_report_id && r.status !== "approved") continue; // Exclude pending revisions
    validNonSupersededReports.push(r);
    if (r.status === "approved") {
      totalActualBase += Number(r.normalized_quantity || 0);
    } else if (r.status === "submitted") {
      pendingActualBase += Number(r.normalized_quantity || 0);
    }
  }
  totalActualBase = roundDecimal(totalActualBase, 4);
  pendingActualBase = roundDecimal(pendingActualBase, 4);

  // Convert total actual into display unit (matching target's unit, or assignment default unit)
  const itemMeta = assignment.productionItem || assignment.mineral || null;
  const displayUnit =
    (target ? target.unit : null) ||
    assignment.defaultReportingUnit ||
    itemMeta?.baseUnit ||
    null;
  const factorFromBaseToDisplay = displayUnit?.unit_id
    ? await getUnitFactorToBase(
        productionItemId || assignment.production_item_id || assignment.mineral_id,
        displayUnit.unit_id
      )
    : 1;
  // displayUnit quantity = baseQty / factorFromBaseToDisplay
  const totalActualDisplay = roundDecimal(
    factorFromBaseToDisplay > 0 ? totalActualBase / factorFromBaseToDisplay : totalActualBase,
    4
  );
  const pendingDisplay = roundDecimal(
    factorFromBaseToDisplay > 0 ? pendingActualBase / factorFromBaseToDisplay : pendingActualBase,
    4
  );

  let targetDisplay = null;
  let remainingQuantity = null;
  let achievementPercentage = null;
  let hasTarget = false;

  if (target) {
    hasTarget = true;
    targetDisplay = rangeTargetSum !== null ? rangeTargetSum : Number(target.target_quantity);
    remainingQuantity = calculateRemaining(totalActualDisplay, targetDisplay);
    achievementPercentage = calculateAchievementPercentage(totalActualDisplay, targetDisplay);
  }

  // 4. Plan-Aware & Window-Aware Reporting Compliance Calculation (2d & 2e)
  const todayStr = asOfDate || new Date().toISOString().slice(0, 10);
  const endDay = new Date(effEnd > todayStr ? todayStr : effEnd);
  const freqCode = assignment.reportingFrequency ? assignment.reportingFrequency.code : "daily";
  const phaseConfig = resolveEffectiveCompanyPhaseConfig(assignment.reportingFrequency, assignment);
  const lockOverrides = assignment.lock_overrides || {};

  // Build candidate periods from plan (EC/GC) or assignment dates
  let candidatePeriods = [];
  if (freqCode === "daily") {
    const startDay = new Date(effStart);
    const maxDay = new Date(effEnd > todayStr ? todayStr : effEnd);
    for (let d = new Date(startDay); d <= maxDay; d.setUTCDate(d.getUTCDate() + 1)) {
      const ds = d.toISOString().slice(0, 10);
      candidatePeriods.push({ start_date: ds, end_date: ds, label: ds });
    }
  } else {
    const planObj =
      assignment.plan && assignment.plan.start_date && assignment.plan.end_date
        ? assignment.plan
        : { start_date: effStart, end_date: effEnd, calendar_system: "EC" };
    const generated = generatePlanPeriodRanges(planObj, freqCode);
    candidatePeriods = generated
      .filter((p) => p.start_date <= effEnd && p.end_date >= effStart)
      .map((p, i) => ({
        start_date: p.start_date,
        end_date: p.end_date,
        label: `${p.start_date} – ${p.end_date}`,
        index: i + 1,
      }));
  }

  // Determine which periods are DUE (their reporting window has closed and is not reopened on demand)
  const duePeriods = [];
  for (const p of candidatePeriods) {
    if (p.start_date > todayStr) continue;
    const closeDate = phaseConfig.allowGracePeriod
      ? addDaysIso(p.end_date, phaseConfig.closeDaysAfter || 0)
      : p.end_date;
    const overrideEntry = lockOverrides[p.start_date] || lockOverrides[p.label];
    const isManuallyUnlocked =
      overrideEntry &&
      overrideEntry.is_unlocked &&
      (!overrideEntry.unlocked_until || overrideEntry.unlocked_until >= todayStr);
    const isWindowStillOpen = todayStr <= closeDate || isManuallyUnlocked;
    if (!isWindowStillOpen) {
      duePeriods.push(p);
    }
  }

  // Match distinct valid non-superseded, non-rejected reports to due periods
  const periodHasValidReport = (p) =>
    validNonSupersededReports.some((r) => {
      if (r.reporting_period_key && (r.reporting_period_key === p.start_date || r.reporting_period_key === p.label)) {
        return true;
      }
      if (r.period_label && r.period_label === p.label) return true;
      return r.report_date >= p.start_date && r.report_date <= p.end_date;
    });

  const expectedReports = duePeriods.length;
  const submittedDueCount = duePeriods.filter(periodHasValidReport).length;
  const missingPeriodsList = duePeriods.filter((p) => !periodHasValidReport(p));
  const missingReportCount = missingPeriodsList.length;
  const missingPeriodLabels = missingPeriodsList.map((p) => p.label);

  // Distinct valid periods reported overall (even if submitted early for open period)
  const distinctReportedPeriods = new Set(
    validNonSupersededReports.map((r) => r.reporting_period_key || r.period_label || r.report_date)
  );
  const submittedReportCount = expectedReports > 0 ? submittedDueCount : distinctReportedPeriods.size;
  const complianceRate =
    expectedReports > 0 ? Math.min(100, roundDecimal((submittedDueCount / expectedReports) * 100, 1)) : null;

  // 5. Due-Period Target & Pace Achievement (2h)
  let dueTargetQuantity = null;
  if (hasTarget && latestTargetVersion !== null && duePeriods.length > 0) {
    const dueEndMax = duePeriods[duePeriods.length - 1].end_date;
    const dueChildTargets = await CompanyProductionTarget.findAll({
      where: {
        assignment_id: assignment.assignment_id,
        version_number: latestTargetVersion,
        status: approvedStatusList,
        target_period_type: { [Op.ne]: "year" },
        period_start_date: { [Op.gte]: effStart },
        period_end_date: { [Op.lte]: dueEndMax },
      },
      attributes: ["target_quantity"],
    });
    if (dueChildTargets.length > 0) {
      dueTargetQuantity = roundDecimal(
        dueChildTargets.reduce((s, c) => s + Number(c.target_quantity || 0), 0),
        4
      );
    }
  }

  let projectedEstimate = null;
  if (hasTarget && targetDisplay > 0) {
    const periodFullDiff = Math.max(1, Math.floor((new Date(effEnd).getTime() - new Date(effStart).getTime()) / (1000 * 60 * 60 * 24)) + 1);
    const elapsedDiff = Math.max(0, Math.min(periodFullDiff, Math.floor((new Date(endDay).getTime() - new Date(effStart).getTime()) / (1000 * 60 * 60 * 24)) + 1));
    const expectedPaceToDate =
      dueTargetQuantity !== null
        ? dueTargetQuantity
        : roundDecimal((targetDisplay / periodFullDiff) * elapsedDiff, 4);
    const paceAchievement = expectedPaceToDate > 0 ? roundDecimal((totalActualDisplay / expectedPaceToDate) * 100, 2) : null;
    projectedEstimate = {
      is_estimate: dueTargetQuantity === null,
      label: dueTargetQuantity !== null ? "Due-Period Target Pace" : "Projected Estimate (Calculated, Not Configured Target)",
      total_period_days: periodFullDiff,
      elapsed_days: elapsedDiff,
      expected_pace_to_date: expectedPaceToDate,
      pace_achievement_percentage: paceAchievement,
      projected_period_end_actual: elapsedDiff > 0 ? roundDecimal((totalActualDisplay / elapsedDiff) * periodFullDiff, 4) : 0,
    };
  }

  return {
    has_assignment: true,
    assignment_id: assignment.assignment_id,
    company_id: companyId,
    production_item: itemMeta
      ? {
          production_item_id:
            itemMeta.production_item_id ||
            itemMeta.mineral_id ||
            assignment.production_item_id ||
            assignment.mineral_id,
          name: itemMeta.name,
          code: itemMeta.code,
          base_unit: itemMeta.baseUnit || null,
        }
      : null,
    period: {
      period_type: periodType,
      period_label: periodLabel || (target ? target.period_label : `${effStart} to ${effEnd}`),
      start_date: effStart,
      end_date: effEnd,
    },
    display_unit: displayUnit
      ? {
          unit_id: displayUnit.unit_id,
          name: displayUnit.name,
          code: displayUnit.code,
          symbol: displayUnit.symbol,
        }
      : null,
    has_target: hasTarget,
    target_quantity: targetDisplay,
    actual_quantity: totalActualDisplay,
    pending_quantity: pendingDisplay,
    remaining_quantity: remainingQuantity,
    achievement_percentage: achievementPercentage,
    due_target_quantity: dueTargetQuantity,
    pace_achievement_percentage: projectedEstimate?.pace_achievement_percentage ?? null,
    is_overachieved: hasTarget && targetDisplay > 0 ? totalActualDisplay > targetDisplay : false,
    projected_estimate: projectedEstimate,
    reporting_compliance: {
      frequency: freqCode,
      expected_reports: expectedReports,
      due_reports: expectedReports,
      submitted_reports: submittedReportCount,
      missing_reports: missingReportCount,
      missing_period_labels: missingPeriodLabels,
      compliance_rate: complianceRate,
    },
    report_count: submittedReportCount,
    target_version: target ? target.version_number : null,
    target_metadata: latestRootTarget
      ? {
          version_number: latestRootTarget.version_number || 1,
          is_revised: (latestRootTarget.version_number || 1) > 1 || Boolean(latestRootTarget.is_amendment),
          revision_reason: latestRootTarget.revision_reason || null,
          updated_by_id: latestRootTarget.reviewed_by || latestRootTarget.created_by || null,
          updated_by_name: latestRootTarget.reviewer?.full_name || latestRootTarget.creator?.full_name || null,
          updated_by_email: latestRootTarget.reviewer?.email || latestRootTarget.creator?.email || null,
          updated_at: latestRootTarget.updated_at || latestRootTarget.created_at || null,
        }
      : null,
  };
}

/**
 * Federal Production Dashboard overview.
 */
async function getFederalDashboard(query = {}) {
  const whereAssignment = { is_active: true };
  if (query.plan_id) whereAssignment.plan_id = query.plan_id;
  if (query.company_id) whereAssignment.company_id = query.company_id;
  if (query.production_item_id) whereAssignment.production_item_id = query.production_item_id;

  const assignments = await CompanyProductionAssignment.findAll({
    where: whereAssignment,
    include: [
      { model: Company, as: "company", attributes: ["company_id", "name", "code"] },
      { model: CompanyLicense, as: "license", attributes: ["license_id", "license_number", "status"], required: false },
      { model: CompanyReportingPlan, as: "plan", attributes: ["plan_id", "title", "calendar_system", "start_date", "end_date"], required: false },
      {
        model: ProductionItem,
        as: "productionItem",
        include: [{ model: GoldMeasurementUnit, as: "baseUnit" }],
      },
      {
        model: Mineral,
        as: "mineral",
        include: [{ model: GoldMeasurementUnit, as: "baseUnit" }],
        required: false,
      },
      { model: ProductionReportingFrequency, as: "reportingFrequency" },
      { model: GoldMeasurementUnit, as: "defaultReportingUnit" },
      {
        model: CompanyProductionTarget,
        as: "targets",
        where: { status: { [Op.ne]: "superseded" } },
        required: false,
        include: [{ model: GoldMeasurementUnit, as: "unit" }],
      },
    ],
  });

  const assignmentSummaries = [];
  let totalCompanies = new Set();
  let totalItems = new Set();

  // 2a: One card per active assignment (company + license + product), no deduplication
  for (const assign of assignments) {
    totalCompanies.add(assign.company_id);
    const itemKey = assign.production_item_id || assign.mineral_id || assign.assignment_id;
    totalItems.add(itemKey);

    const perf = await calculateProductionPerformance({
      companyId: assign.company_id,
      productionItemId: assign.production_item_id || assign.mineral_id,
      assignmentId: assign.assignment_id,
      startDate: query.start_date,
      endDate: query.end_date,
      periodLabel: query.period_label,
    });

    assignmentSummaries.push({
      assignment_id: assign.assignment_id,
      company: assign.company,
      license: assign.license || null,
      production_item: assign.productionItem || assign.mineral || null,
      reporting_frequency: assign.reportingFrequency,
      target_allocation_depth: assign.target_allocation_depth,
      performance: perf,
    });
  }

  // Sort assignments: prioritize those with reported actuals, then targets, then company name
  assignmentSummaries.sort((a, b) => {
    const aActual = Number(a.performance?.actual_quantity || 0);
    const bActual = Number(b.performance?.actual_quantity || 0);
    if (bActual !== aActual) return bActual - aActual;

    const aTarget = Number(a.performance?.target_quantity || 0);
    const bTarget = Number(b.performance?.target_quantity || 0);
    if (bTarget !== aTarget) return bTarget - aTarget;

    const aName = (a.company?.name || "").toLowerCase();
    const bName = (b.company?.name || "").toLowerCase();
    return aName.localeCompare(bName);
  });

  // Calculate Aggregated Portfolio Target Achievement Metrics grouped by unit (2b, 2c, 2h)
  const unitTotalsMap = new Map();
  let achievementSum = 0;
  let achievementCount = 0;
  let totalExpectedReports = 0;
  let totalSubmittedReports = 0;
  let completedCount = 0;
  let onTrackCount = 0;
  let moderateCount = 0;
  let atRiskCount = 0;
  let companiesWithReports = new Set();
  let companiesWithTargets = new Set();

  for (const item of assignmentSummaries) {
    const perf = item.performance;
    if (!perf) continue;
    const t = Number(perf.target_quantity || 0);
    const a = Number(perf.actual_quantity || 0);
    const ach = perf.achievement_percentage ?? (t > 0 ? (a / t) * 100 : 0);
    const paceAch = perf.pace_achievement_percentage ?? perf.projected_estimate?.pace_achievement_percentage ?? ach;

    const unitObj = perf.display_unit;
    const unitKey = unitObj?.unit_id || unitObj?.symbol || unitObj?.name || "unit";
    const unitEntry = unitTotalsMap.get(unitKey) || {
      unit_id: unitObj?.unit_id || null,
      unit: unitObj?.name || "Unit",
      unit_symbol: unitObj?.symbol || unitObj?.code || "",
      target: 0,
      actual: 0,
      pending: 0,
    };
    unitEntry.target = roundDecimal(unitEntry.target + t, 4);
    unitEntry.actual = roundDecimal(unitEntry.actual + a, 4);
    unitEntry.pending = roundDecimal(unitEntry.pending + Number(perf.pending_quantity || 0), 4);
    unitTotalsMap.set(unitKey, unitEntry);

    if (a > 0) {
      companiesWithReports.add(item.company?.company_id);
    }
    if (t > 0) {
      companiesWithTargets.add(item.company?.company_id);
      achievementSum += ach;
      achievementCount += 1;

      if (paceAch >= 100) completedCount++;
      else if (paceAch >= 90) onTrackCount++;
      else if (paceAch >= 70) moderateCount++;
      else atRiskCount++;
    }

    if (perf.reporting_compliance && perf.reporting_compliance.compliance_rate !== null) {
      totalExpectedReports += Number(perf.reporting_compliance.expected_reports || 0);
      totalSubmittedReports += Number(perf.reporting_compliance.submitted_reports || 0);
    }
  }

  const totalsByUnit = Array.from(unitTotalsMap.values()).map((u) => ({
    ...u,
    achievement_percentage: u.target > 0 ? roundDecimal((u.actual / u.target) * 100, 2) : null,
  }));
  const overallAchievement = achievementCount > 0 ? roundDecimal(achievementSum / achievementCount, 2) : 0;
  const overallComplianceRate =
    totalExpectedReports > 0 ? Math.min(100, roundDecimal((totalSubmittedReports / totalExpectedReports) * 100, 1)) : null;

  // Recent reports
  const recentReports = await CompanyProductionReport.findAll({
    where: query.company_id ? { company_id: query.company_id } : {},
    include: [
      { model: Company, as: "company", attributes: ["company_id", "name", "code"] },
      { model: ProductionItem, as: "productionItem" },
      { model: GoldMeasurementUnit, as: "reportedUnit" },
    ],
    order: [["report_date", "DESC"], ["created_at", "DESC"]],
    limit: 15,
  });

  const kpis = {
    active_assignments: assignmentSummaries.length,
    reporting_companies: totalCompanies.size,
    active_production_items: totalItems.size,
    companies_with_reports: companiesWithReports.size,
    companies_with_targets: companiesWithTargets.size,
    totals_by_unit: totalsByUnit,
    total_target_quantity: totalsByUnit.length === 1 ? totalsByUnit[0].target : null,
    total_actual_quantity: totalsByUnit.length === 1 ? totalsByUnit[0].actual : null,
    net_variance: totalsByUnit.length === 1 ? roundDecimal(totalsByUnit[0].actual - totalsByUnit[0].target, 4) : null,
    overall_achievement_percentage: overallAchievement,
    total_expected_reports: totalExpectedReports,
    total_submitted_reports: totalSubmittedReports,
    overall_compliance_rate: overallComplianceRate,
    completed_count: completedCount,
    on_track_count: onTrackCount,
    moderate_count: moderateCount,
    at_risk_count: atRiskCount,
  };

  const reportingOverview = await buildReportingDashboardOverview(query);

  return {
    kpis,
    summary: kpis,
    assignments: assignmentSummaries,
    recent_reports: recentReports,
    reporting_overview: reportingOverview,
  };
}

/**
 * Company Production Dashboard overview.
 */
async function getCompanyDashboard(companyId, query = {}) {
  const whereAssignment = { company_id: companyId, is_active: true };
  if (query.plan_id) whereAssignment.plan_id = query.plan_id;

  const assignments = await CompanyProductionAssignment.findAll({
    where: whereAssignment,
    include: [
      { model: CompanyLicense, as: "license", attributes: ["license_id", "license_number", "status"], required: false },
      { model: CompanyReportingPlan, as: "plan", attributes: ["plan_id", "title", "calendar_system", "start_date", "end_date"], required: false },
      {
        model: ProductionItem,
        as: "productionItem",
        include: [{ model: GoldMeasurementUnit, as: "baseUnit" }],
      },
      {
        model: Mineral,
        as: "mineral",
        include: [{ model: GoldMeasurementUnit, as: "baseUnit" }],
        required: false,
      },
      { model: ProductionReportingFrequency, as: "reportingFrequency" },
      { model: GoldMeasurementUnit, as: "defaultReportingUnit" },
      {
        model: CompanyProductionTarget,
        as: "targets",
        where: { status: { [Op.ne]: "superseded" } },
        required: false,
        include: [{ model: GoldMeasurementUnit, as: "unit" }],
      },
    ],
  });

  // 2a: One card per active assignment (no deduplication across licenses)
  const itemPerformances = [];
  for (const assign of assignments) {
    const perf = await calculateProductionPerformance({
      companyId,
      productionItemId: assign.production_item_id || assign.mineral_id,
      assignmentId: assign.assignment_id,
      startDate: query.start_date,
      endDate: query.end_date,
      periodLabel: query.period_label,
    });

    itemPerformances.push({
      assignment: assign,
      performance: perf,
    });
  }

  // Calculate Company-level Aggregated Metrics grouped by unit (2b, 2c, 2h)
  const unitTotalsMap = new Map();
  let achievementSum = 0;
  let achievementCount = 0;
  let totalExpectedReports = 0;
  let totalSubmittedReports = 0;
  let completedCount = 0;
  let onTrackCount = 0;
  let moderateCount = 0;
  let atRiskCount = 0;

  for (const { performance } of itemPerformances) {
    if (!performance) continue;
    const t = Number(performance.target_quantity || 0);
    const a = Number(performance.actual_quantity || 0);
    const ach = performance.achievement_percentage ?? (t > 0 ? (a / t) * 100 : 0);
    const paceAch =
      performance.pace_achievement_percentage ?? performance.projected_estimate?.pace_achievement_percentage ?? ach;

    const unitObj = performance.display_unit;
    const unitKey = unitObj?.unit_id || unitObj?.symbol || unitObj?.name || "unit";
    const unitEntry = unitTotalsMap.get(unitKey) || {
      unit_id: unitObj?.unit_id || null,
      unit: unitObj?.name || "Unit",
      unit_symbol: unitObj?.symbol || unitObj?.code || "",
      target: 0,
      actual: 0,
      pending: 0,
    };
    unitEntry.target = roundDecimal(unitEntry.target + t, 4);
    unitEntry.actual = roundDecimal(unitEntry.actual + a, 4);
    unitEntry.pending = roundDecimal(unitEntry.pending + Number(performance.pending_quantity || 0), 4);
    unitTotalsMap.set(unitKey, unitEntry);

    if (t > 0) {
      achievementSum += ach;
      achievementCount += 1;
      if (paceAch >= 100) completedCount++;
      else if (paceAch >= 90) onTrackCount++;
      else if (paceAch >= 70) moderateCount++;
      else atRiskCount++;
    }

    if (performance.reporting_compliance && performance.reporting_compliance.compliance_rate !== null) {
      totalExpectedReports += Number(performance.reporting_compliance.expected_reports || 0);
      totalSubmittedReports += Number(performance.reporting_compliance.submitted_reports || 0);
    }
  }

  const totalsByUnit = Array.from(unitTotalsMap.values()).map((u) => ({
    ...u,
    achievement_percentage: u.target > 0 ? roundDecimal((u.actual / u.target) * 100, 2) : null,
  }));
  const overallAchievement = achievementCount > 0 ? roundDecimal(achievementSum / achievementCount, 2) : 0;
  const overallComplianceRate =
    totalExpectedReports > 0 ? Math.min(100, roundDecimal((totalSubmittedReports / totalExpectedReports) * 100, 1)) : null;

  // Recent reports for this company
  const recentReports = await CompanyProductionReport.findAll({
    where: { company_id: companyId },
    include: [
      { model: ProductionItem, as: "productionItem" },
      { model: GoldMeasurementUnit, as: "reportedUnit" },
    ],
    order: [["report_date", "DESC"], ["created_at", "DESC"]],
    limit: 15,
  });

  const kpis = {
    totals_by_unit: totalsByUnit,
    total_target_quantity: totalsByUnit.length === 1 ? totalsByUnit[0].target : null,
    total_actual_quantity: totalsByUnit.length === 1 ? totalsByUnit[0].actual : null,
    net_variance: totalsByUnit.length === 1 ? roundDecimal(totalsByUnit[0].actual - totalsByUnit[0].target, 4) : null,
    overall_achievement_percentage: overallAchievement,
    total_expected_reports: totalExpectedReports,
    total_submitted_reports: totalSubmittedReports,
    overall_compliance_rate: overallComplianceRate,
    completed_count: completedCount,
    on_track_count: onTrackCount,
    moderate_count: moderateCount,
    at_risk_count: atRiskCount,
  };

  return {
    company_id: companyId,
    active_assignments_count: itemPerformances.length,
    kpis,
    summary: kpis,
    performances: itemPerformances,
    recent_reports: recentReports,
  };
}


/**
 * Propose target hierarchy (annual target, period allocations, and optional department allocations).
 */
async function saveTargetProposal({
  assignmentId,
  annualTarget,
  periodType,
  periodAllocations,
  submissionNotes,
  zeroTargetJustification = null,
  zeroTargetAttachments = [],
  userId,
  autoSubmit = false,
  companyScope = null,
}) {
  const assignment = await CompanyProductionAssignment.findByPk(assignmentId, {
    include: [
      { model: ProductionItem, as: "productionItem" },
      { model: Mineral, as: "mineral" },
      {
        model: CompanyLicense,
        as: "license",
        include: [{ model: LicenseType, as: "licenseType" }],
      },
      { model: Company, as: "company" },
    ],
  });
  if (!assignment) {
    const err = new Error("Company production assignment not found.");
    err.status = 404;
    throw err;
  }

  if (companyScope && assignment.company_id !== companyScope) {
    const err = new Error("Forbidden: You cannot configure targets for another company.");
    err.status = 403;
    throw err;
  }

  // Validate license validity
  if (assignment.license) {
    if (assignment.license.status !== "active") {
      const err = new Error(`Cannot propose targets for inactive license '${assignment.license.license_number}'.`);
      err.status = 400;
      throw err;
    }
  }

  const numAnnual = Number(annualTarget);
  if (isNaN(numAnnual) || numAnnual < 0) {
    const err = new Error("Annual production target must be zero or a positive number.");
    err.status = 400;
    throw err;
  }

  const sanitizedZeroAttachments = Array.isArray(zeroTargetAttachments)
    ? zeroTargetAttachments
        .filter((att) => att && (att.file_path || att.file_url || att.url))
        .map((att, idx) => ({
          attachment_id: att.attachment_id || null,
          file_name: att.file_name || att.name || att.label || `Supporting Document ${idx + 1}`,
          file_path: att.file_path || att.file_url || att.url || "",
          mime_type: att.mime_type || null,
          size: att.size ?? null,
          label: String(att.label || att.file_name || `Document ${idx + 1}`).trim(),
          description: String(att.description || "Zero annual target supporting document").trim(),
        }))
    : [];

  const effectiveZeroJustification = String(
    zeroTargetJustification || submissionNotes || ""
  ).trim();

  if (numAnnual === 0) {
    const reportingMode = assignment.license?.licenseType?.reporting_mode;
    if (reportingMode === "document_only") {
      const err = new Error("Zero annual production targets apply only to Mining and Processing licenses.");
      err.status = 400;
      throw err;
    }
    const companyRecord = assignment.company || (await Company.findByPk(assignment.company_id));
    if (!companyRecord?.allow_zero_production_target) {
      const err = new Error(
        "Zero annual production targets are not enabled for this company. Please request an administrator to enable this permission."
      );
      err.status = 403;
      throw err;
    }
    if (!effectiveZeroJustification) {
      const err = new Error("A narration or justification is required when proposing a zero annual production target.");
      err.status = 400;
      throw err;
    }
    if (sanitizedZeroAttachments.length === 0) {
      const err = new Error("At least one supporting document must be attached to justify a zero annual production target.");
      err.status = 400;
      throw err;
    }
  }

  if (!Array.isArray(periodAllocations) || periodAllocations.length === 0) {
    const err = new Error("At least one period allocation must be provided.");
    err.status = 400;
    throw err;
  }

  // Find latest target version
  const latestTarget = await CompanyProductionTarget.findOne({
    where: { assignment_id: assignmentId, target_period_type: "year" },
    order: [["version_number", "DESC"]],
  });

  let targetVersion = 1;
  if (latestTarget) {
    if (latestTarget.status === "approved" || latestTarget.status === "published") {
      const err = new Error(
        `Target Version ${latestTarget.version_number} is officially APPROVED and permanently locked against direct modifications. To adjust targets, please submit a formal Target Amendment Request.`
      );
      err.status = 403;
      throw err;
    } else if (latestTarget.status === "submitted" || latestTarget.status === "under_review") {
      const err = new Error(
        `A target proposal (Version ${latestTarget.version_number}) is currently under review by the Federal Ministry. You cannot modify it until a review decision is issued.`
      );
      err.status = 400;
      throw err;
    } else {
      // draft or revision_requested or rejected -> update existing version
      targetVersion = latestTarget.version_number;
    }
  }

  // Validate sum of period allocations equals annual target
  let totalPeriodSum = 0;
  for (const p of periodAllocations) {
    const pQty = Number(p.target_quantity);
    if (isNaN(pQty) || pQty < 0) {
      const err = new Error(`Invalid target quantity for period '${p.period_label}'.`);
      err.status = 400;
      throw err;
    }
    totalPeriodSum += pQty;

    // If department allocations provided for this period, validate child sum
    if (Array.isArray(p.department_allocations) && p.department_allocations.length > 0) {
      let deptSum = 0;
      for (const d of p.department_allocations) {
        const dQty = Number(d.target_quantity);
        if (isNaN(dQty) || dQty < 0) {
          const err = new Error(`Invalid department target quantity in '${p.period_label}'.`);
          err.status = 400;
          throw err;
        }
        deptSum += dQty;
      }
      deptSum = roundDecimal(deptSum, 4);
      if (Math.abs(deptSum - roundDecimal(pQty, 4)) > 0.0001) {
        const err = new Error(
          `Department allocations total (${deptSum}) does not match period target '${p.period_label}' (${pQty}).`
        );
        err.status = 400;
        throw err;
      }
    }
  }

  totalPeriodSum = roundDecimal(totalPeriodSum, 4);
  const roundedAnnual = roundDecimal(numAnnual, 4);
  if (Math.abs(totalPeriodSum - roundedAnnual) > 0.0001) {
    const err = new Error(
      `Sum of period allocations (${totalPeriodSum}) does not equal the annual target (${roundedAnnual}).`
    );
    err.status = 400;
    throw err;
  }

  const initialStatus = autoSubmit ? "submitted" : "draft";
  const unitId = assignment.default_reporting_unit_id;
  const factorToBase = await getUnitFactorToBase(assignment.production_item_id, unitId);
  const annualQuantityBase = roundDecimal(numAnnual * factorToBase, 4);

  // Derive start/end dates from allocations
  const sortedStarts = [...periodAllocations].map((p) => p.period_start_date).sort();
  const sortedEnds = [...periodAllocations].map((p) => p.period_end_date).sort();
  const yearStart = sortedStarts[0] || assignment.effective_from;
  const yearEnd = sortedEnds[sortedEnds.length - 1] || assignment.effective_to || yearStart;
  const yearLabel = String(new Date(yearStart).getFullYear() || "Annual Target");

  await sequelize.transaction(async (t) => {
    // Delete existing targets for this specific (assignmentId, targetVersion) if overwriting draft/revision
    await CompanyProductionTarget.destroy({
      where: { assignment_id: assignmentId, version_number: targetVersion },
      transaction: t,
    });

    // 1. Root Annual Target
    const rootTarget = await CompanyProductionTarget.create(
      {
        assignment_id: assignmentId,
        parent_target_id: null,
        company_structure_id: null,
        version_number: targetVersion,
        target_period_type: "year",
        period_label: yearLabel,
        period_start_date: yearStart,
        period_end_date: yearEnd,
        target_quantity: numAnnual,
        unit_id: unitId,
        target_quantity_base: annualQuantityBase,
        status: initialStatus,
        submission_notes: submissionNotes || (numAnnual === 0 ? effectiveZeroJustification : null),
        zero_target_justification: numAnnual === 0 ? effectiveZeroJustification : null,
        zero_target_attachments: numAnnual === 0 ? sanitizedZeroAttachments : [],
        submitted_by: autoSubmit ? userId : null,
        submitted_at: autoSubmit ? new Date() : null,
        created_by: userId,
      },
      { transaction: t }
    );

    // 2. Child Period Targets
    for (const p of periodAllocations) {
      const pQty = Number(p.target_quantity);
      const pQtyBase = roundDecimal(pQty * factorToBase, 4);
      const periodRecord = await CompanyProductionTarget.create(
        {
          assignment_id: assignmentId,
          parent_target_id: rootTarget.target_id,
          company_structure_id: null,
          version_number: targetVersion,
          target_period_type: p.target_period_type || periodType || assignment.target_allocation_depth || "quarter",
          period_label: p.period_label,
          period_start_date: p.period_start_date,
          period_end_date: p.period_end_date,
          target_quantity: pQty,
          unit_id: unitId,
          target_quantity_base: pQtyBase,
          status: initialStatus,
          submission_notes: submissionNotes || null,
          submitted_by: autoSubmit ? userId : null,
          submitted_at: autoSubmit ? new Date() : null,
          created_by: userId,
        },
        { transaction: t }
      );

      // 3. Department child allocations under this period
      if (Array.isArray(p.department_allocations) && p.department_allocations.length > 0) {
        for (const d of p.department_allocations) {
          const dQty = Number(d.target_quantity);
          const dQtyBase = roundDecimal(dQty * factorToBase, 4);
          await CompanyProductionTarget.create(
            {
              assignment_id: assignmentId,
              parent_target_id: periodRecord.target_id,
              company_structure_id: d.company_structure_id,
              version_number: targetVersion,
              target_period_type: p.target_period_type || periodType || assignment.target_allocation_depth || "quarter",
              period_label: `${p.period_label} - Dept`,
              period_start_date: p.period_start_date,
              period_end_date: p.period_end_date,
              target_quantity: dQty,
              unit_id: unitId,
              target_quantity_base: dQtyBase,
              status: initialStatus,
              created_by: userId,
            },
            { transaction: t }
          );
        }
      }
    }

    // If autoSubmit, record in approval history
    if (autoSubmit) {
      await CompanyProductionTargetApprovalHistory.create(
        {
          assignment_id: assignmentId,
          version_number: targetVersion,
          action: "submitted",
          previous_status: latestTarget ? latestTarget.status : "draft",
          new_status: "submitted",
          comments: submissionNotes || "Target proposal submitted for Federal review.",
          actor_id: userId,
        },
        { transaction: t }
      );
    }
  });

  return await getTargetProposal(assignmentId, targetVersion);
}

/**
 * Submit target proposal to Federal level for review.
 */
async function submitTargetProposal({ assignmentId, versionNumber, submissionNotes, userId, companyScope = null }) {
  const assignment = await CompanyProductionAssignment.findByPk(assignmentId);
  if (!assignment) {
    const err = new Error("Assignment not found.");
    err.status = 404;
    throw err;
  }
  if (companyScope && assignment.company_id !== companyScope) {
    const err = new Error("Forbidden: You cannot submit targets for another company.");
    err.status = 403;
    throw err;
  }

  const ver = versionNumber || 1;
  const targets = await CompanyProductionTarget.findAll({
    where: { assignment_id: assignmentId, version_number: ver },
  });
  if (targets.length === 0) {
    const err = new Error("No target proposal found for version " + ver);
    err.status = 404;
    throw err;
  }

  const rootTarget = targets.find((t) => t.target_period_type === "year");
  const previousStatus = rootTarget ? rootTarget.status : "draft";

  if (previousStatus === "submitted" || previousStatus === "under_review") {
    const err = new Error("This target proposal has already been submitted and is currently under review.");
    err.status = 400;
    throw err;
  }

  await sequelize.transaction(async (t) => {
    await CompanyProductionTarget.update(
      {
        status: "submitted",
        submission_notes: submissionNotes || (rootTarget ? rootTarget.submission_notes : null),
        submitted_by: userId,
        submitted_at: new Date(),
      },
      {
        where: { assignment_id: assignmentId, version_number: ver },
        transaction: t,
      }
    );

    await CompanyProductionTargetApprovalHistory.create(
      {
        assignment_id: assignmentId,
        version_number: ver,
        action: "submitted",
        previous_status: previousStatus,
        new_status: "submitted",
        comments: submissionNotes || "Submitted target proposal for Federal approval.",
        actor_id: userId,
      },
      { transaction: t }
    );
  });

  return await getTargetProposal(assignmentId, ver);
}

/**
 * Review target proposal (Federal/Private authority only).
 */
async function reviewTargetProposal({ assignmentId, versionNumber, decision, reviewComments, userId }) {
  const validDecisions = ["approved", "revision_requested", "rejected", "under_review"];
  if (!validDecisions.includes(decision)) {
    const err = new Error(`Invalid review decision '${decision}'. Must be one of: ${validDecisions.join(", ")}`);
    err.status = 400;
    throw err;
  }

  if (
    (decision === "rejected" || decision === "revision_requested") &&
    (!reviewComments || !reviewComments.trim())
  ) {
    const err = new Error(
      `A detailed review comment / justification is mandatory when issuing a ${decision.replace("_", " ")} decision.`
    );
    err.status = 400;
    throw err;
  }

  const assignment = await CompanyProductionAssignment.findByPk(assignmentId);
  if (!assignment) {
    const err = new Error("Assignment not found.");
    err.status = 404;
    throw err;
  }

  const ver = versionNumber || 1;
  const targets = await CompanyProductionTarget.findAll({
    where: { assignment_id: assignmentId, version_number: ver },
  });
  if (targets.length === 0) {
    const err = new Error("No target proposal found for version " + ver);
    err.status = 404;
    throw err;
  }

  const rootTarget = targets.find((t) => t.target_period_type === "year");
  const previousStatus = rootTarget ? rootTarget.status : "submitted";

  await sequelize.transaction(async (t) => {
    // If approved, supersede any previous approved/published targets for this assignment
    if (decision === "approved") {
      await CompanyProductionTarget.update(
        { status: "superseded" },
        {
          where: {
            assignment_id: assignmentId,
            status: ["approved", "published"],
            version_number: { [Op.ne]: ver },
          },
          transaction: t,
        }
      );
    }

    // Update targets for this version
    await CompanyProductionTarget.update(
      {
        status: decision,
        reviewed_by: userId,
        reviewed_at: new Date(),
        review_comments: reviewComments || null,
      },
      {
        where: { assignment_id: assignmentId, version_number: ver },
        transaction: t,
      }
    );

    // Record approval history
    await CompanyProductionTargetApprovalHistory.create(
      {
        assignment_id: assignmentId,
        version_number: ver,
        action: decision,
        previous_status: previousStatus,
        new_status: decision,
        comments: reviewComments || `Target proposal ${decision} by Federal Reviewer.`,
        actor_id: userId,
      },
      { transaction: t }
    );
  });

  return await getTargetProposal(assignmentId, ver);
}

/**
 * Retrieve target proposal tree by version.
 */
async function getTargetProposal(assignmentId, versionNumber = null) {
  const where = { assignment_id: assignmentId };
  if (versionNumber) {
    where.version_number = versionNumber;
  }

  const allTargets = await CompanyProductionTarget.findAll({
    where,
    include: [
      { model: GoldMeasurementUnit, as: "unit" },
      { model: CompanyStructure, as: "department", attributes: ["company_structure_id", "name", "level"] },
      { model: User, as: "submitter", attributes: ["user_id", "full_name", "email"] },
      { model: User, as: "reviewer", attributes: ["user_id", "full_name", "email"] },
    ],
    order: [
      ["version_number", "DESC"],
      ["period_start_date", "ASC"],
    ],
  });

  if (allTargets.length === 0) return null;

  const targetVersion = versionNumber || allTargets[0].version_number;
  const versionTargets = allTargets.filter((t) => t.version_number === targetVersion);

  const rootNode = versionTargets.find((t) => t.target_period_type === "year" && !t.parent_target_id);
  const periodNodes = versionTargets.filter(
    (t) => t.parent_target_id === (rootNode ? rootNode.target_id : null)
  );

  const periodsWithDepts = periodNodes.map((p) => {
    const depts = versionTargets.filter((t) => t.parent_target_id === p.target_id);
    return {
      ...p.toJSON(),
      department_allocations: depts.map((d) => d.toJSON()),
    };
  });

  return {
    version_number: targetVersion,
    status: rootNode ? rootNode.status : versionTargets[0].status,
    root: rootNode ? rootNode.toJSON() : null,
    annual_target: rootNode ? Number(rootNode.target_quantity) : null,
    unit: rootNode ? rootNode.unit : null,
    submission_notes: rootNode ? rootNode.submission_notes : null,
    review_comments: rootNode ? rootNode.review_comments : null,
    submitted_at: rootNode ? rootNode.submitted_at : null,
    submitted_by: rootNode ? rootNode.submitter : null,
    reviewed_at: rootNode ? rootNode.reviewed_at : null,
    reviewed_by: rootNode ? rootNode.reviewer : null,
    periods: periodsWithDepts,
    all_targets: versionTargets,
  };
}

/**
 * Get approval history for an assignment.
 */
async function getApprovalHistory(assignmentId, versionNumber = null) {
  const where = { assignment_id: assignmentId };
  if (versionNumber) {
    where.version_number = versionNumber;
  }

  return await CompanyProductionTargetApprovalHistory.findAll({
    where,
    include: [
      { model: User, as: "actor", attributes: ["user_id", "full_name", "email"] },
      {
        model: CompanyProductionTargetAmendment,
        as: "amendment",
        attributes: ["amendment_id", "amendment_reference", "status", "amendment_reason"],
      },
    ],
    order: [["created_at", "ASC"]],
  });
}

/**
 * Manage reporting responsibilities.
 */
async function manageReportingResponsibilities({ assignmentId, responsibilities, userId }) {
  const assignment = await CompanyProductionAssignment.findByPk(assignmentId);
  if (!assignment) {
    const err = new Error("Assignment not found.");
    err.status = 404;
    throw err;
  }

  await sequelize.transaction(async (t) => {
    // Soft delete existing responsibilities
    await CompanyProductionReportingAssignment.destroy({
      where: { assignment_id: assignmentId },
      transaction: t,
    });

    if (Array.isArray(responsibilities) && responsibilities.length > 0) {
      for (const r of responsibilities) {
        await CompanyProductionReportingAssignment.create(
          {
            assignment_id: assignmentId,
            company_id: assignment.company_id,
            company_structure_id: r.company_structure_id || null,
            user_id: r.user_id || null,
            role_id: r.role_id || null,
            notes: r.notes || null,
            created_by: userId,
            is_active: true,
          },
          { transaction: t }
        );
      }
    }
  });

  return await listReportingResponsibilities(assignmentId);
}

/**
 * List reporting responsibilities for an assignment.
 */
async function listReportingResponsibilities(assignmentId) {
  return await CompanyProductionReportingAssignment.findAll({
    where: { assignment_id: assignmentId, is_active: true },
    include: [
      { model: CompanyStructure, as: "department", attributes: ["company_structure_id", "name", "level"] },
      { model: User, as: "user", attributes: ["user_id", "full_name", "email"] },
      { model: Role, as: "role", attributes: ["role_id", "name"] },
    ],
    order: [["created_at", "ASC"]],
  });
}

/**
 * Submit a formal Target Amendment request for an approved target.
 */
async function submitTargetAmendment({
  assignmentId,
  proposedAnnualTarget,
  periodAllocations,
  amendmentReason,
  effectiveDate = null,
  submissionNotes = null,
  userId,
  companyScope = null,
}) {
  const assignment = await CompanyProductionAssignment.findByPk(assignmentId, {
    include: [
      { model: ProductionItem, as: "productionItem" },
      { model: CompanyLicense, as: "license" },
      { model: Company, as: "company" },
    ],
  });
  if (!assignment) {
    const err = new Error("Company production assignment not found.");
    err.status = 404;
    throw err;
  }

  if (companyScope && assignment.company_id !== companyScope) {
    const err = new Error("Forbidden: You cannot submit amendments for another company.");
    err.status = 403;
    throw err;
  }

  // Find currently approved target
  const approvedTarget = await CompanyProductionTarget.findOne({
    where: {
      assignment_id: assignmentId,
      status: "approved",
      target_period_type: "year",
    },
    order: [["version_number", "DESC"]],
  });

  if (!approvedTarget) {
    const err = new Error("Cannot request an amendment: No officially approved target exists for this assignment.");
    err.status = 400;
    throw err;
  }

  // Check if an amendment is already pending review
  const pendingAmendment = await CompanyProductionTargetAmendment.findOne({
    where: {
      assignment_id: assignmentId,
      status: ["amendment_submitted", "amendment_under_review"],
    },
  });
  if (pendingAmendment) {
    const err = new Error(
      `An amendment request (${pendingAmendment.amendment_reference}) is already under Federal review. Duplicate requests are not permitted.`
    );
    err.status = 400;
    throw err;
  }

  // Validate amendment reason
  if (!amendmentReason || !amendmentReason.trim()) {
    const err = new Error("A detailed reason for the target amendment is mandatory.");
    err.status = 400;
    throw err;
  }

  const numAnnual = Number(proposedAnnualTarget);
  if (isNaN(numAnnual) || numAnnual <= 0) {
    const err = new Error("Proposed annual target must be a positive number.");
    err.status = 400;
    throw err;
  }

  if (!Array.isArray(periodAllocations) || periodAllocations.length === 0) {
    const err = new Error("At least one period allocation must be provided.");
    err.status = 400;
    throw err;
  }

  // Validate sum of period allocations equals proposed annual target
  let totalPeriodSum = 0;
  for (const p of periodAllocations) {
    const pQty = Number(p.target_quantity);
    if (isNaN(pQty) || pQty < 0) {
      const err = new Error(`Invalid target quantity for period '${p.period_label}'.`);
      err.status = 400;
      throw err;
    }
    totalPeriodSum += pQty;

    // Validate department allocations if present
    if (Array.isArray(p.department_allocations) && p.department_allocations.length > 0) {
      let deptSum = 0;
      for (const d of p.department_allocations) {
        const dQty = Number(d.target_quantity);
        if (isNaN(dQty) || dQty < 0) {
          const err = new Error(`Invalid department target quantity in '${p.period_label}'.`);
          err.status = 400;
          throw err;
        }
        deptSum += dQty;
      }
      deptSum = roundDecimal(deptSum, 4);
      if (Math.abs(deptSum - roundDecimal(pQty, 4)) > 0.0001) {
        const err = new Error(
          `Department allocations total (${deptSum}) does not match period target '${p.period_label}' (${pQty}).`
        );
        err.status = 400;
        throw err;
      }
    }
  }

  totalPeriodSum = roundDecimal(totalPeriodSum, 4);
  const roundedAnnual = roundDecimal(numAnnual, 4);
  if (Math.abs(totalPeriodSum - roundedAnnual) > 0.0001) {
    const err = new Error(
      `Sum of proposed period allocations (${totalPeriodSum}) does not equal proposed annual target (${roundedAnnual}).`
    );
    err.status = 400;
    throw err;
  }

  // Generate unique sequential reference across all amendments in the current year
  const year = new Date().getFullYear();
  const refPrefix = `AMD-${year}-`;
  const existingRefs = await CompanyProductionTargetAmendment.findAll({
    where: {
      amendment_reference: { [Op.like]: `${refPrefix}%` },
    },
    attributes: ["amendment_reference"],
    paranoid: false,
    raw: true,
  });
  let maxSeq = 0;
  for (const row of existingRefs) {
    const suffix = String(row.amendment_reference || "").slice(refPrefix.length);
    const num = parseInt(suffix, 10);
    if (Number.isFinite(num) && num > maxSeq) maxSeq = num;
  }
  let nextSeq = maxSeq + 1;

  // Find max version number
  const maxVersion =
    (await CompanyProductionTarget.max("version_number", {
      where: { assignment_id: assignmentId },
    })) || approvedTarget.version_number;
  const proposedVersionNumber = maxVersion + 1;

  const unitId = assignment.default_reporting_unit_id;
  const factorToBase = await getUnitFactorToBase(assignment.production_item_id, unitId);
  const annualQuantityBase = roundDecimal(numAnnual * factorToBase, 4);

  const sortedStarts = [...periodAllocations].map((p) => p.period_start_date).sort();
  const sortedEnds = [...periodAllocations].map((p) => p.period_end_date).sort();
  const yearStart = sortedStarts[0] || assignment.effective_from;
  const yearEnd = sortedEnds[sortedEnds.length - 1] || assignment.effective_to || yearStart;
  const yearLabel = String(new Date(yearStart).getFullYear() || "Amended Target");

  let createdAmendment;

  const createAmendmentWithRef = async (amendmentReference) => {
    await sequelize.transaction(async (t) => {
      // 1. Create amendment record
      createdAmendment = await CompanyProductionTargetAmendment.create(
        {
          assignment_id: assignmentId,
          amendment_reference: amendmentReference,
        current_approved_version: approvedTarget.version_number,
        proposed_version_number: proposedVersionNumber,
        current_annual_target: approvedTarget.target_quantity,
        proposed_annual_target: roundedAnnual,
        amendment_reason: amendmentReason.trim(),
        submission_notes: submissionNotes ? submissionNotes.trim() : null,
        effective_date: effectiveDate || null,
        status: "amendment_submitted",
        submitted_by: userId,
        submitted_at: new Date(),
      },
      { transaction: t }
    );

    // 2. Create root proposed target
    const rootProposedTarget = await CompanyProductionTarget.create(
      {
        assignment_id: assignmentId,
        parent_target_id: null,
        company_structure_id: null,
        version_number: proposedVersionNumber,
        target_period_type: "year",
        period_label: yearLabel,
        period_start_date: yearStart,
        period_end_date: yearEnd,
        target_quantity: roundedAnnual,
        unit_id: unitId,
        target_quantity_base: annualQuantityBase,
        status: "amendment_submitted",
        submission_notes: submissionNotes,
        submitted_by: userId,
        submitted_at: new Date(),
        created_by: userId,
        amendment_id: createdAmendment.amendment_id,
        is_amendment: true,
      },
      { transaction: t }
    );

    // 3. Create period targets and department allocations
    for (const p of periodAllocations) {
      const pQty = Number(p.target_quantity);
      const pQtyBase = roundDecimal(pQty * factorToBase, 4);

      const periodRecord = await CompanyProductionTarget.create(
        {
          assignment_id: assignmentId,
          parent_target_id: rootProposedTarget.target_id,
          company_structure_id: null,
          version_number: proposedVersionNumber,
          target_period_type: p.target_period_type || assignment.target_allocation_depth || "quarter",
          period_label: p.period_label,
          period_start_date: p.period_start_date,
          period_end_date: p.period_end_date,
          target_quantity: pQty,
          unit_id: unitId,
          target_quantity_base: pQtyBase,
          status: "amendment_submitted",
          submitted_by: userId,
          submitted_at: new Date(),
          created_by: userId,
          amendment_id: createdAmendment.amendment_id,
          is_amendment: true,
        },
        { transaction: t }
      );

      if (Array.isArray(p.department_allocations)) {
        for (const d of p.department_allocations) {
          const dQty = Number(d.target_quantity);
          if (isNaN(dQty) || dQty <= 0) continue;
          const dQtyBase = roundDecimal(dQty * factorToBase, 4);

          await CompanyProductionTarget.create(
            {
              assignment_id: assignmentId,
              parent_target_id: periodRecord.target_id,
              company_structure_id: d.company_structure_id,
              version_number: proposedVersionNumber,
              target_period_type: p.target_period_type || assignment.target_allocation_depth || "quarter",
              period_label: `${p.period_label} - Dept`,
              period_start_date: p.period_start_date,
              period_end_date: p.period_end_date,
              target_quantity: dQty,
              unit_id: unitId,
              target_quantity_base: dQtyBase,
              status: "amendment_submitted",
              submitted_by: userId,
              submitted_at: new Date(),
              created_by: userId,
              amendment_id: createdAmendment.amendment_id,
              is_amendment: true,
            },
            { transaction: t }
          );
        }
      }
    }

    // 4. Record history
    await CompanyProductionTargetApprovalHistory.create(
      {
        assignment_id: assignmentId,
        version_number: proposedVersionNumber,
        amendment_id: createdAmendment.amendment_id,
        action: "amendment_submitted",
        previous_status: "approved",
        new_status: "amendment_submitted",
        comments: `Amendment requested: ${amendmentReason.trim()}`,
        actor_id: userId,
      },
      { transaction: t }
    );
    });
  };

  const makeRef = (seq) => `${refPrefix}${String(seq).padStart(4, "0")}`;
  try {
    await createAmendmentWithRef(makeRef(nextSeq));
  } catch (err) {
    const isUnique =
      err?.name === "SequelizeUniqueConstraintError" || err?.parent?.code === "23505";
    if (!isUnique) throw err;
    await createAmendmentWithRef(makeRef(nextSeq + 1));
  }

  return await getAmendmentComparison({ amendmentId: createdAmendment.amendment_id });
}

/**
 * Get side-by-side comparison between approved target and proposed amendment target.
 */
async function getAmendmentComparison({ assignmentId, amendmentId = null }) {
  let amendment;
  if (amendmentId) {
    amendment = await CompanyProductionTargetAmendment.findByPk(amendmentId, {
      include: [
        { model: User, as: "submitter", attributes: ["user_id", "full_name", "email"] },
        { model: User, as: "reviewer", attributes: ["user_id", "full_name", "email"] },
        {
          model: CompanyProductionAssignment,
          as: "assignment",
          include: [
            { model: Company, as: "company" },
            { model: CompanyLicense, as: "license" },
            { model: ProductionItem, as: "productionItem" },
            { model: GoldMeasurementUnit, as: "defaultReportingUnit" },
          ],
        },
      ],
    });
  } else if (assignmentId) {
    amendment = await CompanyProductionTargetAmendment.findOne({
      where: { assignment_id: assignmentId },
      order: [["created_at", "DESC"]],
      include: [
        { model: User, as: "submitter", attributes: ["user_id", "full_name", "email"] },
        { model: User, as: "reviewer", attributes: ["user_id", "full_name", "email"] },
        {
          model: CompanyProductionAssignment,
          as: "assignment",
          include: [
            { model: Company, as: "company" },
            { model: CompanyLicense, as: "license" },
            { model: ProductionItem, as: "productionItem" },
            { model: GoldMeasurementUnit, as: "defaultReportingUnit" },
          ],
        },
      ],
    });
  }

  if (!amendment) {
    const err = new Error("Target amendment request not found.");
    err.status = 404;
    throw err;
  }

  const effectiveAssignmentId = amendment.assignment_id;

  // Fetch approved target proposal tree
  const approvedProposal = await getTargetProposal(effectiveAssignmentId, amendment.current_approved_version);

  // Fetch proposed amendment target tree
  const proposedProposal = await getTargetProposal(effectiveAssignmentId, amendment.proposed_version_number);

  const approvedAnnual = approvedProposal ? Number(approvedProposal.annual_target) : Number(amendment.current_annual_target);
  const proposedAnnual = proposedProposal ? Number(proposedProposal.annual_target) : Number(amendment.proposed_annual_target);
  const annualDifference = roundDecimal(proposedAnnual - approvedAnnual, 4);
  const annualPercentageChange =
    approvedAnnual > 0 ? roundDecimal(((proposedAnnual - approvedAnnual) / approvedAnnual) * 100, 2) : 0;

  // Map period comparisons
  const approvedPeriods = approvedProposal?.periods || [];
  const proposedPeriods = proposedProposal?.periods || [];

  const periodMap = new Map();
  for (const ap of approvedPeriods) {
    periodMap.set(ap.period_label, {
      period_label: ap.period_label,
      period_start_date: ap.period_start_date,
      period_end_date: ap.period_end_date,
      approved_quantity: Number(ap.target_quantity),
      proposed_quantity: 0,
      approved_departments: ap.department_allocations || [],
      proposed_departments: [],
    });
  }

  for (const pp of proposedPeriods) {
    if (periodMap.has(pp.period_label)) {
      const item = periodMap.get(pp.period_label);
      item.proposed_quantity = Number(pp.target_quantity);
      item.proposed_departments = pp.department_allocations || [];
    } else {
      periodMap.set(pp.period_label, {
        period_label: pp.period_label,
        period_start_date: pp.period_start_date,
        period_end_date: pp.period_end_date,
        approved_quantity: 0,
        proposed_quantity: Number(pp.target_quantity),
        approved_departments: [],
        proposed_departments: pp.department_allocations || [],
      });
    }
  }

  const periodComparisons = Array.from(periodMap.values()).map((p) => {
    const diff = roundDecimal(p.proposed_quantity - p.approved_quantity, 4);
    const pct =
      p.approved_quantity > 0 ? roundDecimal(((p.proposed_quantity - p.approved_quantity) / p.approved_quantity) * 100, 2) : 0;

    // Compare department allocations
    const deptMap = new Map();
    for (const ad of p.approved_departments) {
      const key = ad.company_structure_id || ad.period_label;
      deptMap.set(key, {
        department_id: ad.company_structure_id,
        department_name: ad.department?.name || "Department",
        approved_quantity: Number(ad.target_quantity),
        proposed_quantity: 0,
      });
    }
    for (const pd of p.proposed_departments) {
      const key = pd.company_structure_id || pd.period_label;
      if (deptMap.has(key)) {
        deptMap.get(key).proposed_quantity = Number(pd.target_quantity);
      } else {
        deptMap.set(key, {
          department_id: pd.company_structure_id,
          department_name: pd.department?.name || "Department",
          approved_quantity: 0,
          proposed_quantity: Number(pd.target_quantity),
        });
      }
    }

    const departmentComparisons = Array.from(deptMap.values()).map((d) => ({
      ...d,
      difference: roundDecimal(d.proposed_quantity - d.approved_quantity, 4),
      percentage_change:
        d.approved_quantity > 0 ? roundDecimal(((d.proposed_quantity - d.approved_quantity) / d.approved_quantity) * 100, 2) : 0,
    }));

    return {
      period_label: p.period_label,
      period_start_date: p.period_start_date,
      period_end_date: p.period_end_date,
      approved_quantity: p.approved_quantity,
      proposed_quantity: p.proposed_quantity,
      difference: diff,
      percentage_change: pct,
      department_comparisons: departmentComparisons,
    };
  });

  return {
    amendment,
    assignment: amendment.assignment,
    approvedProposal,
    proposedProposal,
    annualComparison: {
      approved_annual: approvedAnnual,
      proposed_annual: proposedAnnual,
      difference: annualDifference,
      percentage_change: annualPercentageChange,
    },
    periodComparisons,
  };
}

/**
 * Review target amendment (Federal/Private authority only).
 */
async function reviewTargetAmendment({ amendmentId, decision, reviewComments, effectiveDate, userId }) {
  const validDecisions = ["amendment_approved", "amendment_rejected", "amendment_revision_requested"];
  if (!validDecisions.includes(decision)) {
    const err = new Error(`Invalid amendment decision '${decision}'. Must be one of: ${validDecisions.join(", ")}`);
    err.status = 400;
    throw err;
  }

  if (
    (decision === "amendment_rejected" || decision === "amendment_revision_requested") &&
    (!reviewComments || !reviewComments.trim())
  ) {
    const err = new Error(
      "A detailed review comment/reason is mandatory when rejecting or requesting revisions on an amendment."
    );
    err.status = 400;
    throw err;
  }

  const amendment = await CompanyProductionTargetAmendment.findByPk(amendmentId);
  if (!amendment) {
    const err = new Error("Amendment not found.");
    err.status = 404;
    throw err;
  }

  const assignmentId = amendment.assignment_id;
  const proposedVersion = amendment.proposed_version_number;
  const previousApprovedVersion = amendment.current_approved_version;

  await sequelize.transaction(async (t) => {
    if (decision === "amendment_approved") {
      // 1. Mark previous approved targets as superseded
      await CompanyProductionTarget.update(
        { status: "superseded" },
        {
          where: {
            assignment_id: assignmentId,
            version_number: previousApprovedVersion,
          },
          transaction: t,
        }
      );

      // 2. Mark proposed targets as approved
      await CompanyProductionTarget.update(
        {
          status: "approved",
          reviewed_by: userId,
          reviewed_at: new Date(),
          review_comments: reviewComments || "Approved by Federal Authority.",
        },
        {
          where: {
            assignment_id: assignmentId,
            version_number: proposedVersion,
          },
          transaction: t,
        }
      );

      // 3. Mark amendment as approved
      await amendment.update(
        {
          status: "amendment_approved",
          reviewed_by: userId,
          reviewed_at: new Date(),
          activated_at: new Date(),
          effective_date: effectiveDate || amendment.effective_date || new Date().toISOString().slice(0, 10),
          review_comments: reviewComments || null,
        },
        { transaction: t }
      );

      // 4. Approval history
      await CompanyProductionTargetApprovalHistory.create(
        {
          assignment_id: assignmentId,
          version_number: proposedVersion,
          amendment_id: amendment.amendment_id,
          action: "amendment_approved",
          previous_status: "amendment_submitted",
          new_status: "approved",
          comments: reviewComments || "Target amendment approved and activated by Federal Ministry.",
          actor_id: userId,
        },
        { transaction: t }
      );
    } else if (decision === "amendment_rejected") {
      // Update targets to amendment_rejected
      await CompanyProductionTarget.update(
        {
          status: "amendment_rejected",
          reviewed_by: userId,
          reviewed_at: new Date(),
          review_comments: reviewComments.trim(),
        },
        {
          where: {
            assignment_id: assignmentId,
            version_number: proposedVersion,
          },
          transaction: t,
        }
      );

      // Update amendment record
      await amendment.update(
        {
          status: "amendment_rejected",
          reviewed_by: userId,
          reviewed_at: new Date(),
          review_comments: reviewComments.trim(),
        },
        { transaction: t }
      );

      // Approval history
      await CompanyProductionTargetApprovalHistory.create(
        {
          assignment_id: assignmentId,
          version_number: proposedVersion,
          amendment_id: amendment.amendment_id,
          action: "amendment_rejected",
          previous_status: "amendment_submitted",
          new_status: "amendment_rejected",
          comments: `Amendment rejected: ${reviewComments.trim()}`,
          actor_id: userId,
        },
        { transaction: t }
      );
    } else if (decision === "amendment_revision_requested") {
      // Update targets to amendment_revision_requested
      await CompanyProductionTarget.update(
        {
          status: "amendment_revision_requested",
          reviewed_by: userId,
          reviewed_at: new Date(),
          review_comments: reviewComments.trim(),
        },
        {
          where: {
            assignment_id: assignmentId,
            version_number: proposedVersion,
          },
          transaction: t,
        }
      );

      // Update amendment record
      await amendment.update(
        {
          status: "amendment_revision_requested",
          reviewed_by: userId,
          reviewed_at: new Date(),
          review_comments: reviewComments.trim(),
        },
        { transaction: t }
      );

      // Approval history
      await CompanyProductionTargetApprovalHistory.create(
        {
          assignment_id: assignmentId,
          version_number: proposedVersion,
          amendment_id: amendment.amendment_id,
          action: "amendment_revision_requested",
          previous_status: "amendment_submitted",
          new_status: "amendment_revision_requested",
          comments: `Revision requested: ${reviewComments.trim()}`,
          actor_id: userId,
        },
        { transaction: t }
      );
    }
  });

  return await getAmendmentComparison({ amendmentId });
}

/**
 * Revise and resubmit a target amendment when revision is requested.
 */
async function reviseTargetAmendment({
  amendmentId,
  proposedAnnualTarget,
  periodAllocations,
  amendmentReason,
  effectiveDate = null,
  submissionNotes = null,
  userId,
  companyScope = null,
}) {
  const amendment = await CompanyProductionTargetAmendment.findByPk(amendmentId, {
    include: [{ model: CompanyProductionAssignment, as: "assignment" }],
  });
  if (!amendment) {
    const err = new Error("Amendment not found.");
    err.status = 404;
    throw err;
  }

  if (companyScope && amendment.assignment.company_id !== companyScope) {
    const err = new Error("Forbidden: You cannot modify amendments for another company.");
    err.status = 403;
    throw err;
  }

  if (amendment.status !== "amendment_revision_requested" && amendment.status !== "amendment_draft") {
    const err = new Error(`Cannot revise amendment with status '${amendment.status}'.`);
    err.status = 400;
    throw err;
  }

  const numAnnual = Number(proposedAnnualTarget);
  if (isNaN(numAnnual) || numAnnual <= 0) {
    const err = new Error("Proposed annual target must be a positive number.");
    err.status = 400;
    throw err;
  }

  // Validate period allocations
  let totalPeriodSum = 0;
  for (const p of periodAllocations) {
    const pQty = Number(p.target_quantity);
    if (isNaN(pQty) || pQty < 0) {
      const err = new Error(`Invalid target quantity for period '${p.period_label}'.`);
      err.status = 400;
      throw err;
    }
    totalPeriodSum += pQty;
  }
  totalPeriodSum = roundDecimal(totalPeriodSum, 4);
  const roundedAnnual = roundDecimal(numAnnual, 4);
  if (Math.abs(totalPeriodSum - roundedAnnual) > 0.0001) {
    const err = new Error(
      `Sum of proposed period allocations (${totalPeriodSum}) does not equal proposed annual target (${roundedAnnual}).`
    );
    err.status = 400;
    throw err;
  }

  const assignment = amendment.assignment;
  const unitId = assignment.default_reporting_unit_id;
  const factorToBase = await getUnitFactorToBase(assignment.production_item_id, unitId);
  const annualQuantityBase = roundDecimal(numAnnual * factorToBase, 4);
  const proposedVersionNumber = amendment.proposed_version_number;

  await sequelize.transaction(async (t) => {
    // Delete existing proposed targets for this amendment
    await CompanyProductionTarget.destroy({
      where: { amendment_id: amendment.amendment_id },
      transaction: t,
      force: true,
    });

    // Update amendment record
    await amendment.update(
      {
        proposed_annual_target: roundedAnnual,
        amendment_reason: amendmentReason ? amendmentReason.trim() : amendment.amendment_reason,
        submission_notes: submissionNotes ? submissionNotes.trim() : amendment.submission_notes,
        effective_date: effectiveDate || amendment.effective_date,
        status: "amendment_submitted",
        submitted_by: userId,
        submitted_at: new Date(),
      },
      { transaction: t }
    );

    const sortedStarts = [...periodAllocations].map((p) => p.period_start_date).sort();
    const sortedEnds = [...periodAllocations].map((p) => p.period_end_date).sort();
    const yearStart = sortedStarts[0] || assignment.effective_from;
    const yearEnd = sortedEnds[sortedEnds.length - 1] || assignment.effective_to || yearStart;
    const yearLabel = String(new Date(yearStart).getFullYear() || "Amended Target");

    // Recreate root proposed target
    const rootProposedTarget = await CompanyProductionTarget.create(
      {
        assignment_id: assignment.assignment_id,
        parent_target_id: null,
        company_structure_id: null,
        version_number: proposedVersionNumber,
        target_period_type: "year",
        period_label: yearLabel,
        period_start_date: yearStart,
        period_end_date: yearEnd,
        target_quantity: roundedAnnual,
        unit_id: unitId,
        target_quantity_base: annualQuantityBase,
        status: "amendment_submitted",
        submission_notes: submissionNotes,
        submitted_by: userId,
        submitted_at: new Date(),
        created_by: userId,
        amendment_id: amendment.amendment_id,
        is_amendment: true,
      },
      { transaction: t }
    );

    // Recreate periods and department allocations
    for (const p of periodAllocations) {
      const pQty = Number(p.target_quantity);
      const pQtyBase = roundDecimal(pQty * factorToBase, 4);

      const periodRecord = await CompanyProductionTarget.create(
        {
          assignment_id: assignment.assignment_id,
          parent_target_id: rootProposedTarget.target_id,
          company_structure_id: null,
          version_number: proposedVersionNumber,
          target_period_type: p.target_period_type || assignment.target_allocation_depth || "quarter",
          period_label: p.period_label,
          period_start_date: p.period_start_date,
          period_end_date: p.period_end_date,
          target_quantity: pQty,
          unit_id: unitId,
          target_quantity_base: pQtyBase,
          status: "amendment_submitted",
          submitted_by: userId,
          submitted_at: new Date(),
          created_by: userId,
          amendment_id: amendment.amendment_id,
          is_amendment: true,
        },
        { transaction: t }
      );

      if (Array.isArray(p.department_allocations)) {
        for (const d of p.department_allocations) {
          const dQty = Number(d.target_quantity);
          if (isNaN(dQty) || dQty <= 0) continue;
          const dQtyBase = roundDecimal(dQty * factorToBase, 4);

          await CompanyProductionTarget.create(
            {
              assignment_id: assignment.assignment_id,
              parent_target_id: periodRecord.target_id,
              company_structure_id: d.company_structure_id,
              version_number: proposedVersionNumber,
              target_period_type: p.target_period_type || assignment.target_allocation_depth || "quarter",
              period_label: `${p.period_label} - Dept`,
              period_start_date: p.period_start_date,
              period_end_date: p.period_end_date,
              target_quantity: dQty,
              unit_id: unitId,
              target_quantity_base: dQtyBase,
              status: "amendment_submitted",
              submitted_by: userId,
              submitted_at: new Date(),
              created_by: userId,
              amendment_id: amendment.amendment_id,
              is_amendment: true,
            },
            { transaction: t }
          );
        }
      }
    }

    // Record history
    await CompanyProductionTargetApprovalHistory.create(
      {
        assignment_id: assignment.assignment_id,
        version_number: proposedVersionNumber,
        amendment_id: amendment.amendment_id,
        action: "amendment_resubmitted",
        previous_status: "amendment_revision_requested",
        new_status: "amendment_submitted",
        comments: `Revised amendment resubmitted: ${amendmentReason || "Adjusted proposed values."}`,
        actor_id: userId,
      },
      { transaction: t }
    );
  });

  return await getAmendmentComparison({ amendmentId: amendment.amendment_id });
}

/**
 * List all target amendments with filtering.
 */
async function listTargetAmendments(filters = {}) {
  const where = {};
  if (filters.assignment_id) {
    where.assignment_id = filters.assignment_id;
  }
  if (filters.status) {
    where.status = filters.status;
  }

  const assignmentWhere = {};
  if (filters.company_id) {
    assignmentWhere.company_id = filters.company_id;
  }

  return await CompanyProductionTargetAmendment.findAll({
    where,
    include: [
      {
        model: CompanyProductionAssignment,
        as: "assignment",
        where: Object.keys(assignmentWhere).length > 0 ? assignmentWhere : undefined,
        include: [
          { model: Company, as: "company" },
          { model: CompanyLicense, as: "license" },
          { model: ProductionItem, as: "productionItem" },
          { model: GoldMeasurementUnit, as: "defaultReportingUnit" },
        ],
      },
      { model: User, as: "submitter", attributes: ["user_id", "full_name", "email"] },
      { model: User, as: "reviewer", attributes: ["user_id", "full_name", "email"] },
    ],
    order: [["created_at", "DESC"]],
  });
}

/**
 * Get comprehensive production detail for an assignment.
 */
async function getProductionDetail(assignmentId, companyScope = null) {
  const assignment = await CompanyProductionAssignment.findByPk(assignmentId, {
    include: [
      {
        model: CompanyReportingPlan,
        as: "plan",
        attributes: ["plan_id", "title", "calendar_system", "start_date", "end_date", "status"],
        required: false,
      },
      {
        model: Company,
        as: "company",
        attributes: ["company_id", "name", "code", "allow_zero_production_target"],
      },
      {
        model: Mineral,
        as: "mineral",
        attributes: ["mineral_id", "name", "code", "category", "base_unit_id", "default_reporting_unit_id", "is_active"],
        include: [
          { model: GoldMeasurementUnit, as: "baseUnit", attributes: ["unit_id", "name", "code", "symbol"] },
          {
            model: MineralUnit,
            as: "supportedUnits",
            include: [{ model: GoldMeasurementUnit, as: "unit", attributes: ["unit_id", "name", "code", "symbol"] }],
          },
        ],
        required: false,
      },
      {
        model: CompanyLicense,
        as: "license",
        include: [{ model: LicenseType, as: "licenseType" }],
      },
      {
        model: ProductionItem,
        as: "productionItem",
        include: [
          { model: GoldMeasurementUnit, as: "baseUnit" },
          { model: GoldMeasurementUnit, as: "defaultReportingUnit" },
          {
            model: ProductionItemUnit,
            as: "supportedUnits",
            include: [{ model: GoldMeasurementUnit, as: "measurementUnit" }],
          },
        ],
      },
      {
        model: ProductionReportingFrequency,
        as: "reportingFrequency",
      },
      {
        model: GoldMeasurementUnit,
        as: "defaultReportingUnit",
      },
    ],
  });

  if (!assignment) {
    const err = new Error("Company production assignment not found.");
    err.status = 404;
    throw err;
  }

  if (companyScope && assignment.company_id !== companyScope) {
    const err = new Error("Forbidden: You cannot access an assignment belonging to another company.");
    err.status = 403;
    throw err;
  }

  // Fetch active approved target (supports Ministry-set approved/published targets)
  const approvedTarget = await CompanyProductionTarget.findOne({
    where: {
      assignment_id: assignmentId,
      status: { [Op.in]: ["approved", "published"] },
      target_period_type: "year",
    },
    order: [["version_number", "DESC"]],
  });

  // Fetch latest target proposal (any status)
  const latestTarget = await CompanyProductionTarget.findOne({
    where: { assignment_id: assignmentId, target_period_type: "year" },
    order: [["version_number", "DESC"]],
  });

  const activeTargetVersion = approvedTarget ? approvedTarget.version_number : null;
  const proposalVersion = latestTarget ? latestTarget.version_number : null;

  // Fetch full proposal tree if exists
  const targetProposal = proposalVersion ? await getTargetProposal(assignmentId, proposalVersion) : null;
  const approvedTargetsTree = activeTargetVersion ? await getTargetProposal(assignmentId, activeTargetVersion) : null;

  // Fetch approval history
  const approvalHistory = await getApprovalHistory(assignmentId);

  // Fetch responsibilities
  const responsibilities = await listReportingResponsibilities(assignmentId);

  // Check license validity
  const license = assignment.license;
  let licenseEligible = true;
  let licenseIneligibilityReason = null;

  if (license && (license.status === "suspended" || license.status === "terminated")) {
    licenseEligible = false;
    licenseIneligibilityReason = `License '${license.license_number}' is ${license.status}. Production reporting is not permitted.`;
  }

  // Once target allocation is approved, reporting is unlocked for the company
  const isReportingUnlocked = Boolean(approvedTarget && licenseEligible);

  // Recent reports
  const recentReports = await CompanyProductionReport.findAll({
    where: { assignment_id: assignmentId },
    include: [
      { model: GoldMeasurementUnit, as: "reportedUnit" },
      { model: CompanyStructure, as: "department", attributes: ["name", "level"] },
      { model: User, as: "submitter", attributes: ["full_name", "email"] },
    ],
    order: [["report_date", "DESC"]],
    limit: 100,
  });

  // Fetch all amendments for this assignment
  const allAmendments = await CompanyProductionTargetAmendment.findAll({
    where: { assignment_id: assignmentId },
    include: [
      { model: User, as: "submitter", attributes: ["user_id", "full_name", "email"] },
      { model: User, as: "reviewer", attributes: ["user_id", "full_name", "email"] },
    ],
    order: [["created_at", "DESC"]],
  });

  const pendingAmendment =
    allAmendments.find((a) =>
      ["amendment_submitted", "amendment_under_review", "amendment_revision_requested"].includes(a.status)
    ) || null;

  const latestAmendment = allAmendments[0] || null;
  let amendmentComparison = null;
  if (latestAmendment) {
    try {
      amendmentComparison = await getAmendmentComparison({ amendmentId: latestAmendment.amendment_id });
    } catch (e) {
      // Comparison optional if target data not present
    }
  }

  return {
    assignment,
    approvedTarget,
    latestTarget,
    targetProposal,
    approvedTargetsTree,
    approvalHistory,
    responsibilities,
    licenseEligible,
    licenseIneligibilityReason,
    isReportingUnlocked,
    recentReports,
    allAmendments,
    pendingAmendment,
    latestAmendment,
    amendmentComparison,
  };
}

/**
 * Get target-aligned reporting hierarchy for an assignment.
 */
async function getReportingHierarchy({ assignmentId, year, companyScope = null }) {
  const assignment = await CompanyProductionAssignment.findByPk(assignmentId);
  if (!assignment) {
    const err = new Error("Assignment not found.");
    err.status = 404;
    throw err;
  }
  if (companyScope && assignment.company_id !== companyScope) {
    const err = new Error("Forbidden: You cannot access reporting hierarchy for another company.");
    err.status = 403;
    throw err;
  }
  return await buildTargetAlignedReportingHierarchy({ assignmentId, year });
}

/**
 * Get daily reporting calendar matrix for a specific month.
 */
async function getDailyReportingMatrix({ assignmentId, month, companyScope = null }) {
  const assignment = await CompanyProductionAssignment.findByPk(assignmentId);
  if (!assignment) {
    const err = new Error("Assignment not found.");
    err.status = 404;
    throw err;
  }
  if (companyScope && assignment.company_id !== companyScope) {
    const err = new Error("Forbidden: You cannot access reporting matrix for another company.");
    err.status = 403;
    throw err;
  }
  return await buildDailyReportingMatrix({ assignmentId, monthStr: month });
}

async function duplicateAssignmentToNextYear(assignmentId, data = {}, userId = null) {
  const source = await CompanyProductionAssignment.findByPk(assignmentId, {
    include: [
      { model: CompanyLicense, as: "license" },
      { model: CompanyProductionResponsibility, as: "responsibilities" },
    ],
  });
  if (!source) {
    const err = new Error("Assignment not found.");
    err.status = 404;
    throw err;
  }

  const addOneYearIso = (dateStr) => {
    if (!dateStr) return null;
    const [y, m, d] = String(dateStr).slice(0, 10).split("-").map(Number);
    const dt = new Date(Date.UTC(y + 1, m - 1, d));
    return dt.toISOString().slice(0, 10);
  };

  let nextFrom = data.effective_from || null;
  if (!nextFrom) {
    if (source.effective_to) {
      const [y, m, d] = String(source.effective_to).slice(0, 10).split("-").map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d + 1));
      nextFrom = dt.toISOString().slice(0, 10);
    } else if (source.effective_from) {
      nextFrom = addOneYearIso(source.effective_from);
    } else {
      nextFrom = new Date().toISOString().slice(0, 10);
    }
  }

  let nextTo = data.effective_to !== undefined ? data.effective_to : null;
  if (!nextTo) {
    if (source.effective_to) {
      nextTo = addOneYearIso(source.effective_to);
    } else {
      const cal = source.calendar_system_override || "EC";
      nextTo = calculateCalendarAnnualEndDate(nextFrom, cal);
    }
  }

  if (source.license?.effective_end_date && nextFrom > source.license.effective_end_date) {
    const err = new Error(
      `Cannot roll over: next period start (${nextFrom}) exceeds license end date (${source.license.effective_end_date}).`
    );
    err.status = 400;
    throw err;
  }
  if (source.license?.effective_end_date && nextTo && nextTo > source.license.effective_end_date) {
    nextTo = source.license.effective_end_date;
  }
  if (nextTo && new Date(nextTo) < new Date(nextFrom)) {
    const err = new Error("Effective end date cannot be earlier than start date.");
    err.status = 400;
    throw err;
  }

  const dupWhere = {
    company_id: source.company_id,
    effective_from: nextFrom,
    ...(source.license_id ? { license_id: source.license_id } : {}),
    ...(source.mineral_id
      ? { mineral_id: source.mineral_id }
      : { production_item_id: source.production_item_id }),
  };
  const existing = await CompanyProductionAssignment.findOne({ where: dupWhere });
  if (existing) {
    const err = new Error(`An assignment for this period starting ${nextFrom} already exists.`);
    err.status = 409;
    throw err;
  }

  return await sequelize.transaction(async (transaction) => {
    const created = await CompanyProductionAssignment.create(
      {
        company_id: source.company_id,
        license_id: source.license_id,
        mineral_id: source.mineral_id,
        production_item_id: source.production_item_id,
        reporting_frequency_id: source.reporting_frequency_id,
        target_allocation_depth: source.target_allocation_depth,
        default_reporting_unit_id: source.default_reporting_unit_id,
        effective_from: nextFrom,
        effective_to: nextTo,
        calendar_system_override: source.calendar_system_override,
        requires_review: source.requires_review,
        allow_past_reporting: source.allow_past_reporting,
        past_reporting_duration: source.past_reporting_duration,
        past_reporting_unit: source.past_reporting_unit,
        allow_report_updates: source.allow_report_updates,
        is_custom_reporting_window: source.is_custom_reporting_window,
        reporting_phase_open_days_before: source.reporting_phase_open_days_before,
        reporting_phase_close_days_after: source.reporting_phase_close_days_after,
        allow_grace_period: source.allow_grace_period,
        custom_window_notes: source.custom_window_notes,
        notes: data.notes !== undefined ? data.notes : source.notes,
        is_active: true,
        assigned_by: userId,
      },
      { transaction }
    );

    if (Array.isArray(source.responsibilities) && source.responsibilities.length > 0) {
      await CompanyProductionResponsibility.bulkCreate(
        source.responsibilities
          .filter((r) => r.is_active !== false)
          .map((r) => ({
            assignment_id: created.assignment_id,
            user_id: r.user_id,
            company_structure_id: r.company_structure_id,
            role_id: r.role_id,
            responsibility_type: r.responsibility_type,
            notes: r.notes,
            is_active: true,
            assigned_by: userId,
          })),
        { transaction }
      );
    }

    return created;
  });
}

async function listCompanyPlans(query = {}, companyScope = null) {
  const where = {};
  if (query.status) {
    where.status = query.status;
  } else if (companyScope) {
    // Companies only see initiated (active) and closed plans, never draft plans
    where.status = { [Op.in]: ["active", "closed"] };
  }
  if (query.is_active !== undefined && query.is_active !== "") {
    where.is_active = query.is_active === "true" || query.is_active === true;
  }

  const plans = await CompanyReportingPlan.findAll({
    where,
    include: [
      {
        model: CompanyProductionAssignment,
        as: "assignments",
        attributes: ["assignment_id", "company_id", "is_active"],
        required: false,
      },
    ],
    order: [["start_date", "DESC"], ["created_at", "DESC"]],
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
    const plain = p.toJSON();
    const [y1, m1, d1] = String(effectiveEnd).slice(0, 10).split("-").map(Number);
    const [y2, m2, d2] = todayStr.split("-").map(Number);
    const daysLeft = Math.round((Date.UTC(y1, m1 - 1, d1) - Date.UTC(y2, m2 - 1, d2)) / 86400000);

    const list = Array.isArray(plain.assignments) ? plain.assignments : [];
    const scopedList = companyScope ? list.filter((a) => a.company_id === companyScope) : list;
    plain.effective_end_date = effectiveEnd;
    plain.days_left = daysLeft;
    plain.assignments_count = scopedList.length;
    plain.active_assignments_count = scopedList.filter((a) => a.is_active !== false).length;
    delete plain.assignments;
    results.push(plain);
  }
  return results;
}

async function initiateCompanyPlan(planId, userId) {
  const plan = await CompanyReportingPlan.findByPk(planId);
  if (!plan) {
    const err = new Error("Company reporting plan not found.");
    err.status = 404;
    throw err;
  }
  const assignmentCount = await CompanyProductionAssignment.count({
    where: { plan_id: planId, is_active: true },
  });
  if (assignmentCount === 0) {
    const err = new Error("Cannot initiate plan: Plan has no active company production assignments.");
    err.status = 400;
    throw err;
  }
  plan.status = "active";
  plan.initiated_at = new Date();
  plan.initiated_by = userId || null;
  plan.updated_by = userId || null;
  await plan.save();
  return plan;
}

async function closeCompanyPlan(planId, userId) {
  const plan = await CompanyReportingPlan.findByPk(planId);
  if (!plan) {
    const err = new Error("Company reporting plan not found.");
    err.status = 404;
    throw err;
  }
  plan.status = "closed";
  plan.closed_at = new Date();
  plan.closed_by = userId || null;
  plan.updated_by = userId || null;
  await plan.save();
  return plan;
}

async function extendCompanyPlan(planId, { extend_days, extended_until } = {}, userId = null) {
  const plan = await CompanyReportingPlan.findByPk(planId);
  if (!plan) {
    const err = new Error("Company reporting plan not found.");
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
  plan.updated_by = userId || null;
  await plan.save();
  return plan;
}

async function createCompanyPlan(data, userId) {
  const title = String(data.title || "").trim();
  if (!title) {
    const err = new Error("Plan title is required.");
    err.status = 400;
    throw err;
  }
  if (!data.start_date || !data.end_date) {
    const err = new Error("Start date and end date are required.");
    err.status = 400;
    throw err;
  }
  if (new Date(data.end_date) < new Date(data.start_date)) {
    const err = new Error("End date cannot be earlier than start date.");
    err.status = 400;
    throw err;
  }
  return await CompanyReportingPlan.create({
    title,
    description: data.description ? String(data.description).trim() : null,
    duration_years: Number(data.duration_years) || 1,
    calendar_system: data.calendar_system || "EC",
    start_date: data.start_date,
    end_date: data.end_date,
    status: data.status || "draft",
    is_active: data.is_active === undefined ? true : Boolean(data.is_active),
    created_by: userId || null,
    updated_by: userId || null,
  });
}

async function updateCompanyPlan(planId, data, userId) {
  const plan = await CompanyReportingPlan.findByPk(planId);
  if (!plan) {
    const err = new Error("Company reporting plan not found.");
    err.status = 404;
    throw err;
  }
  if (data.title !== undefined) plan.title = String(data.title).trim();
  if (data.description !== undefined) plan.description = data.description ? String(data.description).trim() : null;
  if (data.duration_years !== undefined) plan.duration_years = Number(data.duration_years) || 1;
  if (data.calendar_system !== undefined) plan.calendar_system = data.calendar_system;
  if (data.start_date !== undefined) plan.start_date = data.start_date;
  if (data.end_date !== undefined) plan.end_date = data.end_date;
  if (data.status !== undefined) plan.status = data.status;
  if (data.is_active !== undefined) plan.is_active = Boolean(data.is_active);
  plan.updated_by = userId || null;
  await plan.save();
  return plan;
}

async function deleteCompanyPlan(planId) {
  const plan = await CompanyReportingPlan.findByPk(planId);
  if (!plan) {
    const err = new Error("Company reporting plan not found.");
    err.status = 404;
    throw err;
  }
  const count = await CompanyProductionAssignment.count({ where: { plan_id: planId } });
  if (count > 0) {
    const err = new Error("Cannot delete a plan that still has company assignments.");
    err.status = 400;
    throw err;
  }
  await plan.destroy();
  return { deleted: true };
}

/**
 * Delete a company production assignment only if no production or document reports are attached.
 */
async function deleteAssignment(assignmentId) {
  const assignment = await CompanyProductionAssignment.findByPk(assignmentId);
  if (!assignment) {
    const err = new Error("Company production assignment not found.");
    err.status = 404;
    throw err;
  }

  const [prodReportCount, docReportCount] = await Promise.all([
    CompanyProductionReport.count({ where: { assignment_id: assignmentId } }),
    LicenseDocumentReport.count({ where: { assignment_id: assignmentId } }),
  ]);

  const totalReports = prodReportCount + docReportCount;
  if (totalReports > 0) {
    const err = new Error(
      `Cannot delete this production assignment because ${totalReports} report(s) are already attached to it.`
    );
    err.status = 400;
    throw err;
  }

  await sequelize.transaction(async (transaction) => {
    await CompanyProductionTargetApprovalHistory.destroy({
      where: { assignment_id: assignmentId },
      transaction,
    });
    await CompanyProductionTargetAmendment.destroy({
      where: { assignment_id: assignmentId },
      transaction,
    });
    await CompanyProductionTarget.destroy({
      where: { assignment_id: assignmentId },
      transaction,
    });
    await CompanyProductionReportingAssignment.destroy({
      where: { assignment_id: assignmentId },
      transaction,
    });
    await UserFavoriteCompanyAssignment.destroy({
      where: { assignment_id: assignmentId },
      transaction,
    });
    await assignment.destroy({ transaction });
  });

  return { assignment_id: assignmentId, deleted: true };
}

async function duplicateCompanyPlan(planId, data = {}, userId = null) {
  const source = await CompanyReportingPlan.findByPk(planId);
  if (!source) {
    const err = new Error("Company reporting plan not found.");
    err.status = 404;
    throw err;
  }

  const addYearsIso = (dateStr, years = 1) => {
    const [y, m, d] = String(dateStr).slice(0, 10).split("-").map(Number);
    const dt = new Date(Date.UTC(y + years, m - 1, d));
    return dt.toISOString().slice(0, 10);
  };

  const durationYears = Number(data.duration_years || source.duration_years || 1);
  const nextStart = data.start_date || addYearsIso(source.start_date, durationYears);
  const nextEnd = data.end_date || addYearsIso(source.end_date, durationYears);
  const nextTitle = data.title ? String(data.title).trim() : `${source.title} (Copy)`;

  return await sequelize.transaction(async (transaction) => {
    const newPlan = await CompanyReportingPlan.create(
      {
        title: nextTitle,
        description: data.description !== undefined ? data.description : source.description,
        duration_years: durationYears,
        calendar_system: data.calendar_system || source.calendar_system || "EC",
        start_date: nextStart,
        end_date: nextEnd,
        status: data.status || "draft",
        is_active: true,
        created_by: userId,
        updated_by: userId,
      },
      { transaction }
    );

    const sourceAssignments = await CompanyProductionAssignment.findAll({
      where: { plan_id: planId, is_active: true },
      include: [
        { model: CompanyLicense, as: "license" },
        { model: CompanyProductionReportingAssignment, as: "responsibilities" },
      ],
      transaction,
    });

    let clonedCount = 0;
    for (const src of sourceAssignments) {
      if (src.license?.effective_end_date && nextStart > src.license.effective_end_date) {
        continue;
      }
      const effTo =
        src.license?.effective_end_date && nextEnd > src.license.effective_end_date
          ? src.license.effective_end_date
          : nextEnd;

      const created = await CompanyProductionAssignment.create(
        {
          plan_id: newPlan.plan_id,
          company_id: src.company_id,
          license_id: src.license_id,
          mineral_id: src.mineral_id,
          production_item_id: src.production_item_id,
          reporting_frequency_id: src.reporting_frequency_id,
          target_allocation_depth: src.target_allocation_depth,
          default_reporting_unit_id: src.default_reporting_unit_id,
          effective_from: nextStart,
          effective_to: effTo,
          calendar_system_override: newPlan.calendar_system,
          requires_review: src.requires_review,
          allow_past_reporting: src.allow_past_reporting,
          past_reporting_duration: src.past_reporting_duration,
          past_reporting_unit: src.past_reporting_unit,
          allow_report_updates: src.allow_report_updates,
          is_custom_reporting_window: src.is_custom_reporting_window,
          reporting_phase_open_days_before: src.reporting_phase_open_days_before,
          reporting_phase_close_days_after: src.reporting_phase_close_days_after,
          allow_grace_period: src.allow_grace_period,
          custom_window_notes: src.custom_window_notes,
          notes: src.notes,
          is_active: true,
          created_by: userId,
        },
        { transaction }
      );

      if (Array.isArray(src.responsibilities) && src.responsibilities.length > 0) {
        await CompanyProductionReportingAssignment.bulkCreate(
          src.responsibilities
            .filter((r) => r.is_active !== false)
            .map((r) => ({
              assignment_id: created.assignment_id,
              user_id: r.user_id,
              company_structure_id: r.company_structure_id,
              role_id: r.role_id,
              responsibility_type: r.responsibility_type,
              notes: r.notes,
              is_active: true,
              assigned_by: userId,
            })),
          { transaction }
        );
      }
      clonedCount++;
    }

    const result = newPlan.toJSON();
    result.assignments_count = clonedCount;
    return result;
  });
}

/**
 * Toggle zero annual production target permission for a specific company (Admin only).
 */
async function setCompanyZeroTargetPermission(companyId, allowZeroTarget) {
  const company = await Company.findByPk(companyId);
  if (!company) {
    const err = new Error("Company not found.");
    err.status = 404;
    throw err;
  }
  company.allow_zero_production_target = Boolean(allowZeroTarget);
  await company.save();
  return {
    company_id: company.company_id,
    name: company.name,
    allow_zero_production_target: company.allow_zero_production_target,
  };
}

/**
 * Detailed monthly overview & export dataset across companies/assignments.
 */
async function getMonthlyReportOverview(query = {}) {
  const { generateCalendarPeriods, normalizeCalendarSystem } = require("../../utils/calendarUtils");

  const whereAssignment = { is_active: true };
  if (query.company_id) whereAssignment.company_id = query.company_id;
  if (query.plan_id) whereAssignment.plan_id = query.plan_id;
  if (query.production_item_id) {
    whereAssignment[Op.or] = [
      { production_item_id: query.production_item_id },
      { mineral_id: query.production_item_id },
    ];
  }

  const assignments = await CompanyProductionAssignment.findAll({
    where: whereAssignment,
    include: [
      { model: Company, as: "company", attributes: ["company_id", "name", "code", "allow_zero_production_target"] },
      {
        model: CompanyLicense,
        as: "license",
        required: Boolean(query.license_type_id),
        include: [
          {
            model: LicenseType,
            as: "licenseType",
            attributes: ["license_type_id", "name", "code", "reporting_mode"],
            ...(query.license_type_id ? { where: { license_type_id: query.license_type_id } } : {}),
          },
        ],
      },
      { model: ProductionItem, as: "productionItem", include: [{ model: GoldMeasurementUnit, as: "baseUnit" }] },
      { model: Mineral, as: "mineral", include: [{ model: GoldMeasurementUnit, as: "baseUnit" }], required: false },
      { model: ProductionReportingFrequency, as: "reportingFrequency" },
      { model: GoldMeasurementUnit, as: "defaultReportingUnit" },
      { model: CompanyReportingPlan, as: "plan", required: false },
      {
        model: CompanyProductionTarget,
        as: "targets",
        where: { status: ["approved", "published"] },
        required: false,
        include: [
          { model: GoldMeasurementUnit, as: "unit" },
          { model: User, as: "creator", attributes: ["user_id", "full_name", "email"], required: false },
          { model: User, as: "reviewer", attributes: ["user_id", "full_name", "email"], required: false },
        ],
      },
      {
        model: CompanyProductionReport,
        as: "reports",
        where: { status: { [Op.ne]: "superseded" } },
        required: false,
        include: [
          { model: GoldMeasurementUnit, as: "reportedUnit" },
          {
            model: User,
            as: "submittedByUser",
            attributes: ["user_id", "full_name", "email", "phone_number"],
            required: false,
          },
        ],
      },
    ],
  });

  // Bulk-fetch active user counts per company_id (1 query)
  const userCountsRaw = await User.findAll({
    attributes: [
      "company_id",
      [sequelize.fn("COUNT", sequelize.col("user_id")), "user_count"],
    ],
    where: {
      company_id: { [Op.ne]: null },
      is_active: true,
    },
    group: ["company_id"],
    raw: true,
  });
  const userCountByCompanyId = new Map();
  for (const row of userCountsRaw) {
    if (row.company_id) {
      userCountByCompanyId.set(row.company_id, Number(row.user_count || 0));
    }
  }

  const scope = String(query.scope || "monthly").toLowerCase(); // 'monthly' | 'annual'
  const approvedPlanOnly = String(query.approved_plan_only || "").toLowerCase() === "true";
  const filterUsers = query.users ? String(query.users).trim().toLowerCase() : "";
  const filterMonth = query.month ? String(query.month).trim().toLowerCase() : "";
  const filterYear = query.year ? String(query.year).trim() : "";
  const filterStatus = query.status ? String(query.status).trim().toLowerCase() : "";

  const rows = [];
  for (const a of assignments) {
    const userCount = userCountByCompanyId.get(a.company_id) || 0;
    if (filterUsers === "with" && userCount <= 0) continue;
    if (filterUsers === "without" && userCount > 0) continue;
    const reportingMode = a.license?.licenseType?.reporting_mode || "production";
    const itemMeta = a.productionItem || a.mineral || null;
    const unitSymbol = a.defaultReportingUnit?.symbol || itemMeta?.baseUnit?.symbol || "unit";
    const cal = normalizeCalendarSystem(
      a.calendar_system_override || a.plan?.calendar_system || "EC",
      "EC"
    );
    const startDate = a.effective_from || a.plan?.start_date;
    const endDate = a.effective_to || a.plan?.end_date || new Date().toISOString().slice(0, 10);
    if (!startDate) continue;

    const approvedTargets = (a.targets || []).sort((x, y) => (y.version_number || 0) - (x.version_number || 0));
    const latestVersion = approvedTargets[0]?.version_number || null;
    const versionTargets = latestVersion
      ? approvedTargets.filter((t) => t.version_number === latestVersion)
      : [];
    const rootTarget = versionTargets.find((t) => t.target_period_type === "year") || null;

    if (approvedPlanOnly && !rootTarget) continue;

    if (scope === "annual") {
      if (filterYear && !String(a.plan?.title || startDate).includes(filterYear)) {
        continue;
      }
      const annualTarget = rootTarget ? Number(rootTarget.target_quantity) : null;
      const validReports = (a.reports || []).filter((r) => r.status !== "rejected");
      const actualSum = roundDecimal(
        validReports.reduce((s, r) => s + Number(r.quantity_reported || 0), 0),
        4
      );
      const variance = annualTarget !== null ? roundDecimal(actualSum - annualTarget, 4) : null;
      const perfPct =
        annualTarget !== null && annualTarget > 0
          ? roundDecimal((actualSum / annualTarget) * 100, 1)
          : annualTarget === 0 && actualSum === 0
          ? 100
          : null;
      const allAtts = validReports.flatMap((r) => (Array.isArray(r.evidence_attachments) ? r.evidence_attachments : []));
      const derivedStatus =
        validReports.length === 0
          ? "not_reported"
          : validReports.some((r) => r.status === "submitted")
          ? "submitted"
          : "approved";
      if (filterStatus && filterStatus !== "all" && derivedStatus !== filterStatus) continue;

      rows.push({
        row_key: `${a.assignment_id}:annual`,
        assignment_id: a.assignment_id,
        company_id: a.company_id,
        company_name: a.company?.name || "Company",
        company_code: a.company?.code || "",
        user_count: userCount,
        license_number: a.license?.license_number || "—",
        license_type_name: a.license?.licenseType?.name || "—",
        reporting_mode: reportingMode,
        item_name: itemMeta?.name || "Production Item",
        item_code: itemMeta?.code || "",
        unit_symbol: unitSymbol,
        period_label: a.plan?.title || `${startDate} ~ ${endDate}`,
        period_start_date: startDate,
        period_end_date: endDate,
        target_quantity: annualTarget,
        target_version: latestVersion || null,
        is_target_revised: Boolean(latestVersion && latestVersion > 1),
        target_updated_by: rootTarget?.reviewer?.full_name || rootTarget?.creator?.full_name || rootTarget?.creator?.email || null,
        target_updated_at: rootTarget?.updated_at || rootTarget?.created_at || null,
        target_revision_reason: rootTarget?.revision_reason || null,
        actual_reported: validReports.length > 0 ? actualSum : null,
        variance,
        performance_percent: perfPct,
        submission_status: derivedStatus,
        is_locked: validReports.every((r) => r.is_locked !== false),
        report_id: validReports[0]?.report_id || null,
        notes: validReports.map((r) => r.notes).filter(Boolean).join(" | ") || null,
        evidence_attachments: allAtts,
        reporters: Array.from(
          new Map(
            validReports
              .map((r) => r.submittedByUser)
              .filter(Boolean)
              .map((u) => [u.user_id, { full_name: u.full_name, email: u.email, phone_number: u.phone_number }])
          ).values()
        ),
      });
      continue;
    }

    const monthlyPeriods = generateCalendarPeriods(startDate, endDate, "monthly", cal);
    for (const p of monthlyPeriods) {
      const pLabel = p.period_label || p.label || `${p.start_date} ~ ${p.end_date}`;
      if (filterMonth && !pLabel.toLowerCase().includes(filterMonth)) continue;
      if (filterYear && !pLabel.includes(filterYear) && !String(p.start_date || "").startsWith(filterYear)) continue;

      // Match target for this month (month target, or pro-rata from quarter/year)
      const monthTargetRow = versionTargets.find(
        (t) =>
          t.target_period_type === "month" &&
          t.period_start_date <= p.end_date &&
          t.period_end_date >= p.start_date
      );
      let monthlyTarget = monthTargetRow ? Number(monthTargetRow.target_quantity) : null;
      if (monthlyTarget === null && rootTarget && monthlyPeriods.length > 0) {
        monthlyTarget = roundDecimal(Number(rootTarget.target_quantity) / monthlyPeriods.length, 4);
      }

      const monthReports = (a.reports || []).filter(
        (r) => r.report_date >= p.start_date && r.report_date <= p.end_date
      );
      const nonRejected = monthReports.filter((r) => r.status !== "rejected");
      const primaryReport = nonRejected[0] || monthReports[0] || null;

      const actualReported =
        nonRejected.length > 0
          ? roundDecimal(nonRejected.reduce((s, r) => s + Number(r.quantity_reported || 0), 0), 4)
          : null;
      const variance =
        monthlyTarget !== null && actualReported !== null
          ? roundDecimal(actualReported - monthlyTarget, 4)
          : null;
      const perfPct =
        monthlyTarget !== null && actualReported !== null
          ? monthlyTarget > 0
            ? roundDecimal((actualReported / monthlyTarget) * 100, 1)
            : actualReported === 0
            ? 100
            : null
          : null;

      const submissionStatus = primaryReport ? primaryReport.status : "not_reported";
      if (filterStatus && filterStatus !== "all" && submissionStatus !== filterStatus) continue;

      rows.push({
        row_key: `${a.assignment_id}:${p.start_date}`,
        assignment_id: a.assignment_id,
        company_id: a.company_id,
        company_name: a.company?.name || "Company",
        company_code: a.company?.code || "",
        user_count: userCount,
        license_number: a.license?.license_number || "—",
        license_type_name: a.license?.licenseType?.name || "—",
        reporting_mode: reportingMode,
        item_name: itemMeta?.name || "Production Item",
        item_code: itemMeta?.code || "",
        unit_symbol: primaryReport?.reportedUnit?.symbol || unitSymbol,
        period_label: pLabel,
        period_start_date: p.start_date,
        period_end_date: p.end_date,
        target_quantity: monthlyTarget,
        target_version: latestVersion || null,
        is_target_revised: Boolean(latestVersion && latestVersion > 1),
        target_updated_by: (monthTargetRow || rootTarget)?.reviewer?.full_name || (monthTargetRow || rootTarget)?.creator?.full_name || (monthTargetRow || rootTarget)?.creator?.email || null,
        target_updated_at: (monthTargetRow || rootTarget)?.updated_at || (monthTargetRow || rootTarget)?.created_at || null,
        target_revision_reason: (monthTargetRow || rootTarget)?.revision_reason || null,
        actual_reported: actualReported,
        variance,
        performance_percent: perfPct,
        submission_status: submissionStatus,
        is_locked: primaryReport ? primaryReport.is_locked !== false : false,
        report_id: primaryReport?.report_id || null,
        notes: nonRejected.map((r) => r.notes).filter(Boolean).join(" | ") || primaryReport?.notes || null,
        evidence_attachments: nonRejected.flatMap((r) =>
          Array.isArray(r.evidence_attachments) ? r.evidence_attachments : []
        ),
        reporters: Array.from(
          new Map(
            (nonRejected.length > 0 ? nonRejected : primaryReport ? [primaryReport] : [])
              .map((r) => r.submittedByUser)
              .filter(Boolean)
              .map((u) => [u.user_id, { full_name: u.full_name, email: u.email, phone_number: u.phone_number }])
          ).values()
        ),
      });
    }
  }

  return {
    rows,
    summary: {
      total_rows: rows.length,
      approved_count: rows.filter((r) => r.submission_status === "approved").length,
      submitted_count: rows.filter((r) => r.submission_status === "submitted").length,
      rejected_count: rows.filter((r) => r.submission_status === "rejected").length,
      not_reported_count: rows.filter((r) => r.submission_status === "not_reported").length,
      total_target: roundDecimal(rows.reduce((s, r) => s + Number(r.target_quantity || 0), 0), 4),
      total_actual: roundDecimal(rows.reduce((s, r) => s + Number(r.actual_reported || 0), 0), 4),
    },
  };
}

async function exportProductionReportsWorkbook(query = {}) {
  const XLSX = require("xlsx");
  const { rows } = await getMonthlyReportOverview(query);
  const includeUsers = String(query.include_users ?? "true").toLowerCase() !== "false";

  const sheetData = rows.map((r) => {
    const baseRow = {
      Company: r.company_name,
      "Company Code": r.company_code,
      "License Number": r.license_number,
      "License Type": r.license_type_name,
      "Mineral / Item": r.item_name,
      Unit: r.unit_symbol,
      Period: r.period_label,
      "Start Date": r.period_start_date,
      "End Date": r.period_end_date,
      Target: r.target_quantity ?? "",
      "Actual Reported": r.actual_reported ?? "",
      Variance: r.variance ?? "",
      "Performance (%)": r.performance_percent ?? "",
      "Submission Status": r.submission_status,
      "Lock Status": r.report_id ? (r.is_locked ? "Locked" : "Unlocked") : "N/A",
      "Notes / Justification": r.notes || "",
      Attachments: (r.evidence_attachments || [])
        .map((a) => `${a.file_name || a.label || "File"}${a.file_path ? ` (${a.file_path})` : ""}`)
        .join("; "),
    };

    if (includeUsers) {
      const reporters = Array.isArray(r.reporters) ? r.reporters : [];
      baseRow["Full Name"] = reporters.map((u) => u.full_name || "—").join("; ");
      baseRow["Email"] = reporters.map((u) => u.email || "—").join("; ");
      baseRow["Phone Number"] = reporters.map((u) => u.phone_number || "—").join("; ");
    }

    baseRow["User Accounts"] = r.user_count ?? 0;

    return baseRow;
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(
    sheetData.length > 0
      ? sheetData
      : [{ Message: "No production report records match the selected export filters." }]
  );
  XLSX.utils.book_append_sheet(wb, ws, "Production Reports");
  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  const scopeLabel = query.scope === "annual" ? "annual" : "monthly";
  const filename = `production-reports-${scopeLabel}-${new Date().toISOString().slice(0, 10)}.xlsx`;
  return { buffer, filename };
}

/**
 * Excel export of the "Production Reports" tab list: the same filters as listReports
 * (all pages) plus the tab's search text. Attachments are not exported, only Yes/No.
 */
async function exportReportListWorkbook(query = {}, companyScope = null) {
  const XLSX = require("xlsx");
  const includeUsers = String(query.include_users ?? "true").toLowerCase() !== "false";
  const { reports } = await listReports({ ...query, page: 1, limit: 100000 }, companyScope);

  const q = String(query.search || "").trim().toLowerCase();
  const rows = q
    ? reports.filter((r) =>
        [r.company?.name, r.productionItem?.name, r.notes].some((v) => String(v || "").toLowerCase().includes(q))
      )
    : reports;

  const submitterIds = [...new Set(rows.map((r) => r.submitted_by).filter(Boolean))];
  const phoneById = new Map();
  if (includeUsers && submitterIds.length > 0) {
    const users = await User.findAll({ where: { user_id: submitterIds }, attributes: ["user_id", "phone_number"] });
    users.forEach((u) => phoneById.set(u.user_id, u.phone_number));
  }

  const fmtDate = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");
  const sheetData = rows.map((r) => {
    const license = r.assignment?.license;
    const row = {
      Company: r.company?.name || "",
      "Company Code": r.company?.code || "",
      "License Number": license?.license_number || "",
      "License Type": license?.licenseType?.name || "",
      "Mineral / Item": r.productionItem?.name || r.mineral?.name || "",
      "Reporting Period": r.period_label || "",
      "Report Date": r.report_date || "",
      Quantity: r.quantity_reported ?? "",
      Unit: r.reportedUnit?.symbol || r.productionItem?.baseUnit?.symbol || r.mineral?.baseUnit?.symbol || "",
      Status: r.status || "",
      Locked: r.is_locked === false ? "No" : "Yes",
      "Submitted On": fmtDate(r.created_at),
      "Reviewed By": r.reviewedByUser?.full_name || "",
      "Reviewed On": fmtDate(r.reviewed_at),
      "Review Comment": r.review_comments || "",
      Notes: r.notes || "",
      "Has Attachment": Array.isArray(r.evidence_attachments) && r.evidence_attachments.length > 0 ? "Yes" : "No",
    };
    if (includeUsers) {
      row["Submitted By"] = r.submittedByUser?.full_name || "—";
      row.Email = r.submittedByUser?.email || "—";
      row["Phone Number"] = phoneById.get(r.submitted_by) || "—";
    }
    return row;
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(
    sheetData.length > 0 ? sheetData : [{ Message: "No production reports match the selected filters." }]
  );
  XLSX.utils.book_append_sheet(wb, ws, "Production Reports");
  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  const filename = `production-reports-list-${new Date().toISOString().slice(0, 10)}.xlsx`;
  return { buffer, filename };
}

/**
 * Part 1: Shared status for one assignment/license × one period.
 * Checks in exact precedence order:
 * 1. exploration_sent
 * 2. exploration_missing
 * 3. no_target
 * 4. approved
 * 5. waiting_review
 * 6. rejected
 * 7. reopened
 * 8. open
 * 9. not_reported
 * 10. not_due
 */
function getPeriodCellStatus(row, period, context = {}) {
  const todayStr = context.todayStr || getBusinessToday();
  const reportingMode = row.reporting_mode || "production";

  if (reportingMode === "document_only") {
    const docReports = context.docReports || [];
    const matchedDoc = docReports.find((dr) => {
      if (dr.report_date && dr.report_date >= period.start_date && dr.report_date <= period.end_date) {
        return true;
      }
      if (dr.reporting_period_label && period.full_label) {
        const lbl = String(dr.reporting_period_label).toLowerCase();
        if (lbl.includes(String(period.label || "").toLowerCase())) return true;
      }
      return false;
    });
    if (matchedDoc) {
      return {
        status: "exploration_sent",
        document_report_id: matchedDoc.report_id,
        document_title: matchedDoc.title || null,
        document_date: matchedDoc.report_date || null,
        window_state: period.end_date < todayStr ? "closed" : "open",
        days_left: null,
        open_until: null,
      };
    }
    if (period.end_date < todayStr) {
      return {
        status: "exploration_missing",
        document_report_id: null,
        document_title: null,
        document_date: null,
        window_state: "closed",
        days_left: 0,
        open_until: null,
      };
    }
    if (period.start_date > todayStr) {
      return {
        status: "not_due",
        document_report_id: null,
        document_title: null,
        document_date: null,
        window_state: "not_due",
        days_left: null,
        open_until: null,
      };
    }
    return {
      status: "open",
      document_report_id: null,
      document_title: null,
      document_date: null,
      window_state: "open",
      days_left: Math.max(0, Math.round((new Date(period.end_date) - new Date(todayStr)) / 86400000)),
      open_until: period.end_date,
    };
  }

  // Production license checks
  if (!row.has_approved_target) {
    return {
      status: "no_target",
      report_id: null,
      window_state: period.start_date > todayStr ? "not_due" : period.end_date < todayStr ? "closed" : "open",
      days_left: null,
      open_until: null,
    };
  }

  const periodReports = (context.reports || [])
    .filter((r) => {
      if (r.reporting_period_key && (r.reporting_period_key === period.start_date || r.reporting_period_key === period.full_label)) {
        return true;
      }
      if (r.period_label && period.full_label && r.period_label === period.full_label) {
        return true;
      }
      return r.report_date >= period.start_date && r.report_date <= period.end_date;
    })
    .sort((a, b) => new Date(b.created_at || b.report_date) - new Date(a.created_at || a.report_date));

  const latestReport = periodReports[0] || null;
  if (latestReport) {
    const st = String(latestReport.status || "").toLowerCase();
    if (st === "approved") {
      return {
        status: "approved",
        report_id: latestReport.report_id,
        reported_quantity: Number(latestReport.quantity_reported ?? 0),
        approved_quantity: Number(latestReport.quantity_reported ?? 0),
        window_state: period.end_date < todayStr ? "closed" : "open",
        days_left: null,
        open_until: null,
      };
    }
    if (st === "submitted") {
      return {
        status: "waiting_review",
        report_id: latestReport.report_id,
        reported_quantity: Number(latestReport.quantity_reported ?? 0),
        approved_quantity: null,
        window_state: period.end_date < todayStr ? "closed" : "open",
        days_left: null,
        open_until: null,
      };
    }
    if (st === "rejected") {
      return {
        status: "rejected",
        report_id: latestReport.report_id,
        reported_quantity: Number(latestReport.quantity_reported ?? 0),
        approved_quantity: null,
        window_state: period.end_date < todayStr ? "closed" : "open",
        days_left: null,
        open_until: null,
      };
    }
  }

  // Check back-reporting / reopened via ProductionPeriodOpening or lock_overrides
  const openings = context.openings || [];
  const matchingOpening = openings.find(
    (op) =>
      op.period_start_date <= period.end_date &&
      op.period_end_date >= period.start_date &&
      !op.revoked_at &&
      (!op.open_until || op.open_until >= todayStr)
  );
  const lockOverrides = row.lock_overrides || {};
  const overrideEntry = lockOverrides[period.start_date] || lockOverrides[period.full_label];
  const isOverrideUnlocked =
    overrideEntry &&
    overrideEntry.is_unlocked &&
    (!overrideEntry.unlocked_until || overrideEntry.unlocked_until >= todayStr);

  if (matchingOpening || isOverrideUnlocked) {
    const openUntil = matchingOpening?.open_until || overrideEntry?.unlocked_until || null;
    const daysLeft = openUntil
      ? Math.max(0, Math.round((new Date(openUntil) - new Date(todayStr)) / 86400000))
      : null;
    return {
      status: "reopened",
      report_id: null,
      reported_quantity: null,
      approved_quantity: null,
      window_state: "reopened",
      days_left: daysLeft,
      open_until: openUntil,
    };
  }

  if (period.start_date > todayStr) {
    return {
      status: "not_due",
      report_id: null,
      reported_quantity: null,
      approved_quantity: null,
      window_state: "not_due",
      days_left: null,
      open_until: null,
    };
  }

  const phaseConfig = context.phaseConfig || { allowGracePeriod: true, closeDaysAfter: 5 };
  const closeDate = phaseConfig.allowGracePeriod
    ? addDaysIso(period.end_date, phaseConfig.closeDaysAfter || 0)
    : period.end_date;

  if (todayStr <= closeDate) {
    const daysLeft = Math.max(0, Math.round((new Date(closeDate) - new Date(todayStr)) / 86400000));
    return {
      status: "open",
      report_id: null,
      reported_quantity: null,
      approved_quantity: null,
      window_state: "open",
      days_left: daysLeft,
      open_until: closeDate,
    };
  }

  return {
    status: "not_reported",
    report_id: null,
    reported_quantity: null,
    approved_quantity: null,
    window_state: "closed",
    days_left: 0,
    open_until: null,
  };
}

function extractShortEcMonthLabel(periodLabel, index) {
  if (!periodLabel) return `M${index + 1}`;
  const m = /\(([^0-9–-]+?)\s+\d/.exec(String(periodLabel));
  if (m && m[1]) return m[1].trim();
  const parts = String(periodLabel).split(/\s+/);
  return parts[0] || `M${index + 1}`;
}

/**
 * Shared bulk dataset builder for Production Dashboard (Board A),
 * Reporting Matrix (Board C), and Matrix Excel Export.
 */
async function buildReportingMatrixDataset(query = {}) {
  const { generateCalendarPeriods, normalizeCalendarSystem } = require("../../utils/calendarUtils");
  const { ProductionPeriodOpening } = require("../../models");
  const todayStr = getBusinessToday();

  // 1. Resolve reporting plan
  let plan = null;
  if (query.plan_id && query.plan_id !== "all") {
    plan = await CompanyReportingPlan.findByPk(query.plan_id);
  }
  if (!plan) {
    const allPlans = await CompanyReportingPlan.findAll({
      order: [["start_date", "DESC"]],
    });
    plan =
      allPlans.find((p) => p.start_date <= todayStr && todayStr <= p.end_date) ||
      allPlans.find((p) => p.is_active) ||
      allPlans[0] ||
      null;
  }

  const cal = normalizeCalendarSystem(plan?.calendar_system || "EC", "EC");
  const planStart = plan ? String(plan.start_date).slice(0, 10) : `${new Date().getFullYear()}-07-08`;
  const planEnd = plan ? String(plan.end_date).slice(0, 10) : `${new Date().getFullYear() + 1}-07-07`;

  const rawPeriods = generateCalendarPeriods(planStart, planEnd, "monthly", cal);
  const periods = rawPeriods.map((p, idx) => {
    const start = String(p.start_date).slice(0, 10);
    const end = String(p.end_date).slice(0, 10);
    const state = start > todayStr ? "not_due" : end < todayStr ? "closed" : "open";
    const fullLabel = p.period_label || p.label || `${start} – ${end}`;
    return {
      label: extractShortEcMonthLabel(fullLabel, idx),
      full_label: fullLabel,
      start_date: start,
      end_date: end,
      state,
    };
  });

  // 2. Bulk load active user counts per company
  const userCountsRaw = await User.findAll({
    attributes: [
      "company_id",
      [sequelize.fn("COUNT", sequelize.col("user_id")), "user_count"],
    ],
    where: {
      company_id: { [Op.ne]: null },
      is_active: true,
    },
    group: ["company_id"],
    raw: true,
  });
  const userCountByCompanyId = new Map();
  for (const row of userCountsRaw) {
    if (row.company_id) {
      userCountByCompanyId.set(row.company_id, Number(row.user_count || 0));
    }
  }

  // 3. Bulk load active assignments
  const whereAssignment = { is_active: true };
  if (plan && query.plan_id !== "all") whereAssignment.plan_id = plan.plan_id;
  if (query.company_id && query.company_id !== "all") whereAssignment.company_id = query.company_id;
  if (query.production_item_id && query.production_item_id !== "all") {
    whereAssignment[Op.or] = [
      { production_item_id: query.production_item_id },
      { mineral_id: query.production_item_id },
    ];
  }

  const licenseWhere = {};
  if (query.license_type_id && query.license_type_id !== "all") {
    licenseWhere.license_type_id = query.license_type_id;
  }
  if (query.region && query.region !== "all") {
    licenseWhere.region = query.region;
  }
  const hasLicenseFilter = Object.keys(licenseWhere).length > 0;

  const assignments = await CompanyProductionAssignment.findAll({
    where: whereAssignment,
    include: [
      { model: Company, as: "company", attributes: ["company_id", "name", "code"] },
      {
        model: CompanyLicense,
        as: "license",
        attributes: ["license_id", "license_number", "license_name", "license_type_id", "region", "status"],
        required: hasLicenseFilter,
        ...(hasLicenseFilter ? { where: licenseWhere } : {}),
        include: [
          {
            model: LicenseType,
            as: "licenseType",
            attributes: ["license_type_id", "name", "code", "reporting_mode"],
          },
        ],
      },
      { model: ProductionItem, as: "productionItem", include: [{ model: GoldMeasurementUnit, as: "baseUnit" }] },
      { model: Mineral, as: "mineral", include: [{ model: GoldMeasurementUnit, as: "baseUnit" }], required: false },
      { model: ProductionReportingFrequency, as: "reportingFrequency" },
      { model: GoldMeasurementUnit, as: "defaultReportingUnit" },
    ],
  });

  const assignmentIds = assignments.map((a) => a.assignment_id);

  // 4. Bulk load targets, reports, and period openings for those assignments
  const [targetsRaw, reportsRaw, openingsRaw] = assignmentIds.length
    ? await Promise.all([
        CompanyProductionTarget.findAll({
          where: {
            assignment_id: assignmentIds,
            status: ["approved", "published"],
          },
          include: [
            { model: GoldMeasurementUnit, as: "unit" },
            { model: User, as: "creator", attributes: ["user_id", "full_name", "email"], required: false },
            { model: User, as: "reviewer", attributes: ["user_id", "full_name", "email"], required: false },
          ],
          order: [["version_number", "DESC"]],
        }),
        CompanyProductionReport.findAll({
          where: {
            assignment_id: assignmentIds,
            status: { [Op.ne]: "superseded" },
          },
          include: [{ model: GoldMeasurementUnit, as: "reportedUnit" }],
        }),
        ProductionPeriodOpening
          ? ProductionPeriodOpening.findAll({
              where: {
                assignment_id: assignmentIds,
                revoked_at: null,
                [Op.or]: [{ open_until: null }, { open_until: { [Op.gte]: todayStr } }],
              },
              raw: true,
            })
          : [],
      ])
    : [[], [], []];

  const targetsByAssignment = new Map();
  for (const t of targetsRaw) {
    if (!targetsByAssignment.has(t.assignment_id)) targetsByAssignment.set(t.assignment_id, []);
    targetsByAssignment.get(t.assignment_id).push(t);
  }
  const reportsByAssignment = new Map();
  for (const r of reportsRaw) {
    if (!reportsByAssignment.has(r.assignment_id)) reportsByAssignment.set(r.assignment_id, []);
    reportsByAssignment.get(r.assignment_id).push(r);
  }
  const openingsByAssignment = new Map();
  for (const op of openingsRaw) {
    if (!openingsByAssignment.has(op.assignment_id)) openingsByAssignment.set(op.assignment_id, []);
    openingsByAssignment.get(op.assignment_id).push(op);
  }

  // 5. Bulk load exploration (document_only) licenses & their document reports
  const docLicenseWhere = { ...licenseWhere };
  if (query.company_id && query.company_id !== "all") {
    docLicenseWhere.company_id = query.company_id;
  }
  const explorationLicenses = await CompanyLicense.findAll({
    where: docLicenseWhere,
    include: [
      { model: Company, as: "company", attributes: ["company_id", "name", "code"], required: true },
      {
        model: LicenseType,
        as: "licenseType",
        attributes: ["license_type_id", "name", "code", "reporting_mode"],
        where: { reporting_mode: "document_only" },
        required: true,
      },
    ],
  });

  const explorationLicenseIds = explorationLicenses.map((l) => l.license_id);
  const allDocLicenseIds = Array.from(
    new Set([
      ...explorationLicenseIds,
      ...assignments
        .filter((a) => a.license?.licenseType?.reporting_mode === "document_only")
        .map((a) => a.license_id)
        .filter(Boolean),
    ])
  );

  const docReportsRaw = allDocLicenseIds.length
    ? await LicenseDocumentReport.findAll({
        where: {
          license_id: allDocLicenseIds,
          report_date: { [Op.gte]: planStart, [Op.lte]: planEnd },
        },
        order: [["report_date", "DESC"], ["created_at", "DESC"]],
      })
    : [];

  const docReportsByLicense = new Map();
  for (const dr of docReportsRaw) {
    if (!docReportsByLicense.has(dr.license_id)) docReportsByLicense.set(dr.license_id, []);
    docReportsByLicense.get(dr.license_id).push(dr);
  }

  // 6. Build unified matrix rows
  const rows = [];
  const coveredExplorationLicenseIds = new Set();

  for (const a of assignments) {
    const reportingMode = a.license?.licenseType?.reporting_mode || "production";
    if (reportingMode === "document_only" && a.license_id) {
      coveredExplorationLicenseIds.add(a.license_id);
    }
    const itemMeta = a.productionItem || a.mineral || null;
    const unitObj = a.defaultReportingUnit || itemMeta?.baseUnit || null;
    const unitSymbol = unitObj?.symbol || unitObj?.code || "unit";
    const userCount = userCountByCompanyId.get(a.company_id) || 0;

    const assignTargets = targetsByAssignment.get(a.assignment_id) || [];
    const latestVersion = assignTargets[0]?.version_number || null;
    const versionTargets = latestVersion
      ? assignTargets.filter((t) => t.version_number === latestVersion)
      : [];
    const rootTarget = versionTargets.find((t) => t.target_period_type === "year") || null;
    const hasApprovedTarget = versionTargets.length > 0;
    const annualTarget = rootTarget ? Number(rootTarget.target_quantity) : null;

    const assignReports = reportsByAssignment.get(a.assignment_id) || [];
    const assignOpenings = openingsByAssignment.get(a.assignment_id) || [];
    const phaseConfig = resolveEffectiveCompanyPhaseConfig(a.reportingFrequency, a);
    const docReports = a.license_id ? docReportsByLicense.get(a.license_id) || [] : [];

    let approvedToDate = 0;
    let targetToDate = 0;

    const cells = periods.map((p) => {
      const monthTargetRow = versionTargets.find(
        (t) =>
          t.target_period_type === "month" &&
          t.period_start_date <= p.end_date &&
          t.period_end_date >= p.start_date
      );
      const periodTarget = monthTargetRow
        ? Number(monthTargetRow.target_quantity)
        : rootTarget && periods.length > 0
        ? roundDecimal(Number(rootTarget.target_quantity) / periods.length, 4)
        : null;

      const cellResult = getPeriodCellStatus(
        {
          reporting_mode: reportingMode,
          has_approved_target: hasApprovedTarget,
          lock_overrides: a.lock_overrides,
        },
        p,
        {
          todayStr,
          reports: assignReports,
          openings: assignOpenings,
          phaseConfig,
          docReports,
        }
      );

      if (reportingMode !== "document_only") {
        if (cellResult.status === "approved" && cellResult.approved_quantity !== null && cellResult.approved_quantity !== undefined) {
          approvedToDate = roundDecimal(approvedToDate + Number(cellResult.approved_quantity), 4);
        }
        if (p.state === "closed" && periodTarget !== null) {
          targetToDate = roundDecimal(targetToDate + periodTarget, 4);
        }
      }

      return {
        period_start: p.start_date,
        period_end: p.end_date,
        period_label: p.full_label,
        short_label: p.label,
        status: cellResult.status,
        report_id: cellResult.report_id || null,
        document_report_id: cellResult.document_report_id || null,
        document_title: cellResult.document_title || null,
        document_date: cellResult.document_date || null,
        target: reportingMode === "document_only" ? null : periodTarget,
        approved_quantity: cellResult.approved_quantity ?? null,
        reported_quantity: cellResult.reported_quantity ?? null,
        window_state: cellResult.window_state,
        days_left: cellResult.days_left,
        open_until: cellResult.open_until,
      };
    });

    const pacePercent =
      reportingMode === "document_only"
        ? null
        : targetToDate > 0
        ? roundDecimal((approvedToDate / targetToDate) * 100, 1)
        : annualTarget && annualTarget > 0
        ? roundDecimal((approvedToDate / annualTarget) * 100, 1)
        : null;

    rows.push({
      assignment_id: a.assignment_id,
      company_id: a.company_id,
      company_name: a.company?.name || "Company",
      license_id: a.license_id || null,
      license_number: a.license?.license_number || "—",
      license_type_id: a.license?.license_type_id || null,
      license_type: a.license?.licenseType?.name || "Production",
      reporting_mode: reportingMode,
      region: a.license?.region || "—",
      item_name: itemMeta?.name || (reportingMode === "document_only" ? "Exploration Document Reporting" : "Production Item"),
      unit: reportingMode === "document_only" ? "—" : unitSymbol,
      user_count: userCount,
      has_user: userCount > 0,
      annual_target: reportingMode === "document_only" ? null : annualTarget,
      target_version: reportingMode === "document_only" ? null : latestVersion,
      is_target_revised: reportingMode === "document_only" ? false : Boolean(latestVersion && latestVersion > 1),
      target_updated_by: rootTarget?.reviewer?.full_name || rootTarget?.creator?.full_name || rootTarget?.creator?.email || null,
      target_updated_at: rootTarget?.updated_at || rootTarget?.created_at || null,
      target_revision_reason: rootTarget?.revision_reason || null,
      target_to_date: reportingMode === "document_only" ? null : targetToDate,
      approved_to_date: reportingMode === "document_only" ? null : approvedToDate,
      pace_percent: pacePercent,
      cells,
    });
  }

  // Add remaining exploration licenses that don't have an assignment
  for (const lic of explorationLicenses) {
    if (coveredExplorationLicenseIds.has(lic.license_id)) continue;
    const userCount = userCountByCompanyId.get(lic.company_id) || 0;
    const docReports = docReportsByLicense.get(lic.license_id) || [];

    const cells = periods.map((p) => {
      const cellResult = getPeriodCellStatus(
        { reporting_mode: "document_only", has_approved_target: false },
        p,
        { todayStr, docReports }
      );
      return {
        period_start: p.start_date,
        period_end: p.end_date,
        period_label: p.full_label,
        short_label: p.label,
        status: cellResult.status,
        report_id: null,
        document_report_id: cellResult.document_report_id || null,
        document_title: cellResult.document_title || null,
        document_date: cellResult.document_date || null,
        target: null,
        approved_quantity: null,
        reported_quantity: null,
        window_state: cellResult.window_state,
        days_left: cellResult.days_left,
        open_until: cellResult.open_until,
      };
    });

    rows.push({
      assignment_id: null,
      company_id: lic.company_id,
      company_name: lic.company?.name || "Company",
      license_id: lic.license_id,
      license_number: lic.license_number || "—",
      license_type_id: lic.license_type_id || null,
      license_type: lic.licenseType?.name || "Exploration",
      reporting_mode: "document_only",
      region: lic.region || "—",
      item_name: "Exploration Document Reporting",
      unit: "—",
      user_count: userCount,
      has_user: userCount > 0,
      annual_target: null,
      target_to_date: null,
      approved_to_date: null,
      pace_percent: null,
      cells,
    });
  }

  // Sort by company name, then license, then product
  rows.sort((a, b) => {
    const cCmp = (a.company_name || "").localeCompare(b.company_name || "");
    if (cCmp !== 0) return cCmp;
    const lCmp = (a.license_number || "").localeCompare(b.license_number || "");
    if (lCmp !== 0) return lCmp;
    return (a.item_name || "").localeCompare(b.item_name || "");
  });

  // Determine selected_period_start (default = last closed month, or first open month)
  const closedPeriods = periods.filter((p) => p.state === "closed");
  const openPeriod = periods.find((p) => p.state === "open");
  const defaultPeriodStart =
    closedPeriods.length > 0
      ? closedPeriods[closedPeriods.length - 1].start_date
      : openPeriod?.start_date || periods[0]?.start_date || null;

  const selectedPeriodStart =
    query.period_start && periods.some((p) => p.start_date === query.period_start)
      ? query.period_start
      : defaultPeriodStart;

  return {
    plan: plan
      ? {
          plan_id: plan.plan_id,
          title: plan.title,
          calendar_system: plan.calendar_system || "EC",
          start_date: planStart,
          end_date: planEnd,
        }
      : null,
    periods,
    selected_period_start: selectedPeriodStart,
    allRows: rows,
  };
}

/**
 * Part 2: Build reporting_overview object for Production Dashboard (Board A).
 */
async function buildReportingDashboardOverview(query = {}) {
  const { plan, periods, selected_period_start, allRows } = await buildReportingMatrixDataset(query);

  // Bulk-fetch ALL active companies & active user counts so "All companies" reflects total registered companies
  const whereAllCompanies = { is_active: true };
  if (query.company_id && query.company_id !== "all") {
    whereAllCompanies.company_id = query.company_id;
  }
  const [allCompaniesRaw, userCountsRaw] = await Promise.all([
    Company.findAll({
      where: whereAllCompanies,
      attributes: ["company_id", "name"],
      order: [["name", "ASC"]],
      raw: true,
    }),
    User.findAll({
      attributes: [
        "company_id",
        [sequelize.fn("COUNT", sequelize.col("user_id")), "user_count"],
      ],
      where: { company_id: { [Op.ne]: null }, is_active: true },
      group: ["company_id"],
      raw: true,
    }),
  ]);
  const userCountByCompanyId = new Map();
  for (const uRow of userCountsRaw) {
    if (uRow.company_id) userCountByCompanyId.set(uRow.company_id, Number(uRow.user_count || 0));
  }

  const assignedCompanyIds = new Set(allRows.map((r) => r.company_id).filter(Boolean));
  let withUsers = 0;
  let withoutUsers = 0;
  const unassignedCompanies = [];
  for (const comp of allCompaniesRaw) {
    const hasU = (userCountByCompanyId.get(comp.company_id) || 0) > 0;
    if (hasU) withUsers += 1;
    else withoutUsers += 1;
    if (!assignedCompanyIds.has(comp.company_id)) {
      unassignedCompanies.push({
        company_id: comp.company_id,
        company_name: comp.name,
        has_user: hasU,
      });
    }
  }

  // Month counts for selected_period_start (per assignment & per company)
  const monthCounts = {
    production_assignments: 0,
    reported: 0,
    approved: 0,
    waiting_review: 0,
    rejected: 0,
    not_reported: 0,
    reopened: 0,
    open: 0,
    no_target: 0,
    exploration_licenses: 0,
    exploration_sent: 0,
    exploration_missing: 0,
  };

  const companyItemStats = new Map(); // company_id -> { total, reported }

  for (const r of allRows) {
    const cell = r.cells.find((c) => c.period_start === selected_period_start);
    const st = cell?.status || "not_due";
    const isRowReported =
      st === "approved" || st === "waiting_review" || st === "exploration_sent";

    if (r.company_id) {
      const prev = companyItemStats.get(r.company_id) || { total: 0, reported: 0 };
      prev.total += 1;
      if (isRowReported) prev.reported += 1;
      companyItemStats.set(r.company_id, prev);
    }

    if (r.reporting_mode === "document_only") {
      monthCounts.exploration_licenses += 1;
      if (st === "exploration_sent") monthCounts.exploration_sent += 1;
      else if (st === "exploration_missing") monthCounts.exploration_missing += 1;
    } else {
      monthCounts.production_assignments += 1;
      if (st === "approved") {
        monthCounts.approved += 1;
        monthCounts.reported += 1;
      } else if (st === "waiting_review") {
        monthCounts.waiting_review += 1;
        monthCounts.reported += 1;
      } else if (st === "rejected") {
        monthCounts.rejected += 1;
      } else if (st === "not_reported") {
        monthCounts.not_reported += 1;
      } else if (st === "reopened") {
        monthCounts.reopened += 1;
      } else if (st === "open") {
        monthCounts.open += 1;
      } else if (st === "no_target") {
        monthCounts.no_target += 1;
      }
    }
  }

  let compReported = 0;
  let compPartiallyReported = 0;
  let compNotReported = 0;
  const companyMonthStatusMap = new Map();
  for (const [compId, stats] of companyItemStats.entries()) {
    if (stats.reported > 0 && stats.reported === stats.total) {
      compReported += 1;
      companyMonthStatusMap.set(compId, "reported");
    } else if (stats.reported > 0 && stats.reported < stats.total) {
      compPartiallyReported += 1;
      companyMonthStatusMap.set(compId, "partially_reported");
    } else {
      compNotReported += 1;
      companyMonthStatusMap.set(compId, "not_reported");
    }
  }

  // Bar chart: by_month
  const productionRows = allRows.filter((r) => r.reporting_mode !== "document_only");
  const byMonth = periods.map((p) => {
    let due = 0;
    let reported = 0;
    let approved = 0;
    for (const r of productionRows) {
      const cell = r.cells.find((c) => c.period_start === p.start_date);
      const st = cell?.status || "not_due";
      if (st !== "not_due") {
        due += 1;
      }
      if (st === "approved") {
        approved += 1;
        reported += 1;
      } else if (st === "waiting_review") {
        reported += 1;
      }
    }
    return {
      period_start: p.start_date,
      label: p.label,
      due,
      reported,
      approved,
    };
  });

  // Totals by unit (never mix units)
  const unitMap = new Map();
  for (const r of productionRows) {
    const unitKey = r.unit || "unit";
    if (!unitMap.has(unitKey)) {
      unitMap.set(unitKey, {
        unit: unitKey,
        target_to_date: 0,
        approved_to_date: 0,
        pace_percent: null,
        assignments: 0,
      });
    }
    const entry = unitMap.get(unitKey);
    entry.assignments += 1;
    entry.target_to_date = roundDecimal(entry.target_to_date + Number(r.target_to_date || 0), 4);
    entry.approved_to_date = roundDecimal(entry.approved_to_date + Number(r.approved_to_date || 0), 4);
  }
  const totalsByUnit = Array.from(unitMap.values()).map((u) => ({
    ...u,
    pace_percent:
      u.target_to_date > 0 ? roundDecimal((u.approved_to_date / u.target_to_date) * 100, 1) : null,
  }));

  const statusGrid = allRows.map((r) => ({
    assignment_id: r.assignment_id,
    company_id: r.company_id,
    company_name: r.company_name,
    license_id: r.license_id,
    license_number: r.license_number,
    license_type: r.license_type,
    reporting_mode: r.reporting_mode,
    item_name: r.item_name,
    unit: r.unit,
    has_user: r.has_user,
    company_month_status: companyMonthStatusMap.get(r.company_id) || "not_reported",
    cells: r.cells.map((c) => ({ period_start: c.period_start, status: c.status })),
  }));

  return {
    plan,
    periods,
    selected_period_start,
    accounts: {
      companies_total: allCompaniesRaw.length,
      with_users: withUsers,
      without_users: withoutUsers,
      not_assigned: unassignedCompanies.length,
    },
    month: monthCounts,
    month_by_company: {
      total_assigned_companies: companyItemStats.size,
      reported: compReported,
      partially_reported: compPartiallyReported,
      not_reported: compNotReported,
      not_assigned: unassignedCompanies.length,
    },
    unassigned_companies: unassignedCompanies,
    by_month: byMonth,
    totals_by_unit: totalsByUnit,
    status_grid: statusGrid,
  };
}

function applyMatrixFilters(rows, query = {}, selectedPeriodStart = null) {
  const reportingMode = query.reporting_mode ? String(query.reporting_mode).trim() : "";
  const usersFilter = query.users ? String(query.users).trim().toLowerCase() : "";
  const statusFilter = query.status ? String(query.status).trim().toLowerCase() : "";
  const periodStart = query.period_start || selectedPeriodStart;
  const hasMissed = String(query.has_missed || "").toLowerCase() === "true";
  const unitFilter = query.unit ? String(query.unit).trim() : "";
  const q = query.q ? String(query.q).trim().toLowerCase() : "";

  return rows.filter((r) => {
    if (reportingMode && reportingMode !== "all" && r.reporting_mode !== reportingMode) return false;
    if (usersFilter === "with" && !r.has_user) return false;
    if (usersFilter === "without" && r.has_user) return false;
    if (unitFilter && unitFilter !== "all" && r.unit !== unitFilter) return false;
    if (hasMissed) {
      const missed = r.cells.some(
        (c) => c.status === "not_reported" || c.status === "exploration_missing"
      );
      if (!missed) return false;
    }
    if (statusFilter && statusFilter !== "all" && periodStart) {
      const cell = r.cells.find((c) => c.period_start === periodStart);
      const st = cell?.status || "";
      if (statusFilter === "reported") {
        if (st !== "approved" && st !== "waiting_review") return false;
      } else if (st !== statusFilter) {
        return false;
      }
    }
    if (q) {
      const hay = `${r.company_name} ${r.item_name} ${r.license_number}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

/**
 * Part 3: GET /api/production/company/reports/matrix
 */
async function getReportsMatrix(query = {}) {
  const { plan, periods, selected_period_start, allRows } = await buildReportingMatrixDataset(query);

  // Summary counts computed across base rows (before quick-chip status/users/has_missed filters)
  const baseRows = applyMatrixFilters(
    allRows,
    {
      reporting_mode: query.reporting_mode,
      unit: query.unit,
      q: query.q,
    },
    selected_period_start
  );

  const byStatus = {};
  let withUsersCount = 0;
  let withoutUsersCount = 0;
  let hasMissedCount = 0;

  for (const r of baseRows) {
    if (r.has_user) withUsersCount += 1;
    else withoutUsersCount += 1;
    if (r.cells.some((c) => c.status === "not_reported" || c.status === "exploration_missing")) {
      hasMissedCount += 1;
    }
    const cell = r.cells.find((c) => c.period_start === selected_period_start);
    if (cell) {
      byStatus[cell.status] = (byStatus[cell.status] || 0) + 1;
    }
  }

  const filtered = applyMatrixFilters(allRows, query, selected_period_start);

  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(200, Math.max(1, parseInt(query.limit, 10) || 50));
  const total = filtered.length;
  const startIdx = (page - 1) * limit;
  const pagedRows = filtered.slice(startIdx, startIdx + limit);

  return {
    plan,
    periods,
    selected_period_start,
    summary: {
      rows: baseRows.length,
      with_users: withUsersCount,
      without_users: withoutUsersCount,
      has_missed: hasMissedCount,
      by_status: byStatus,
    },
    rows: pagedRows,
    page,
    limit,
    total,
  };
}

/**
 * Part 3: GET /api/production/company/reports/matrix/export
 */
async function exportReportsMatrixWorkbook(query = {}) {
  const XLSX = require("xlsx");
  const { periods, selected_period_start, allRows } = await buildReportingMatrixDataset(query);
  const filtered = applyMatrixFilters(allRows, query, selected_period_start);

  const STATUS_TEXT_MAP = {
    approved: "Approved",
    waiting_review: "Waiting review",
    rejected: "Rejected",
    reopened: "Reopened",
    open: "Open",
    not_reported: "Not reported",
    not_due: "Not due",
    no_target: "No target",
    exploration_sent: "Document sent",
    exploration_missing: "Document missing",
  };

  const sheetData = filtered.map((r) => {
    const isExp = r.reporting_mode === "document_only";
    const rowObj = {
      Company: r.company_name,
      "License Number": r.license_number,
      "License Type": isExp ? "Exploration · document only" : r.license_type,
      Region: r.region,
      "User Accounts": r.user_count,
      Product: r.item_name,
      Unit: isExp ? "Not needed" : r.unit,
      "Annual Target": isExp ? "Not needed" : r.annual_target ?? "—",
      "Approved to Date": isExp ? "Not needed" : r.approved_to_date ?? 0,
      "Pace (%)": isExp ? "Not needed" : r.pace_percent !== null && r.pace_percent !== undefined ? `${r.pace_percent}%` : "—",
    };

    for (const p of periods) {
      const cell = r.cells.find((c) => c.period_start === p.start_date);
      const st = cell?.status || "not_due";
      rowObj[`${p.label} Status`] = STATUS_TEXT_MAP[st] || st;
      if (isExp) {
        rowObj[`${p.label} Qty / Document`] =
          st === "exploration_sent" && cell?.document_title
            ? `${cell.document_date || ""} — ${cell.document_title}`
            : st === "not_due"
            ? "Not due"
            : "Not needed";
      } else {
        rowObj[`${p.label} Qty`] =
          cell?.approved_quantity !== null && cell?.approved_quantity !== undefined
            ? cell.approved_quantity
            : cell?.reported_quantity !== null && cell?.reported_quantity !== undefined
            ? cell.reported_quantity
            : "";
      }
    }

    return rowObj;
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(
    sheetData.length > 0
      ? sheetData
      : [{ Message: "No reporting matrix rows match the selected filters." }]
  );
  XLSX.utils.book_append_sheet(wb, ws, "Reporting Matrix");
  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  const filename = `production-reporting-matrix-${new Date().toISOString().slice(0, 10)}.xlsx`;
  return { buffer, filename };
}

module.exports = {
  exportReportListWorkbook,
  listCompanyPlans,
  createCompanyPlan,
  updateCompanyPlan,
  deleteCompanyPlan,
  duplicateCompanyPlan,
  initiateCompanyPlan,
  closeCompanyPlan,
  extendCompanyPlan,
  listAssignments,
  getUserFavoriteAssignments,
  toggleUserFavoriteAssignment,
  getAssignmentById,
  createAssignment,
  updateAssignment,
  deleteAssignment,
  duplicateAssignmentToNextYear,
  saveTargetHierarchy,
  getTargetsByAssignment,
  saveTargetProposal,
  submitTargetProposal,
  reviewTargetProposal,
  getTargetProposal,
  getApprovalHistory,
  manageReportingResponsibilities,
  listReportingResponsibilities,
  getProductionDetail,
  submitReport,
  getReportById,
  updateReport,
  unlockReport,
  reviewReport,
  listReports,
  getMonthlyReportOverview,
  exportProductionReportsWorkbook,
  setCompanyZeroTargetPermission,
  calculateProductionPerformance,
  getFederalDashboard,
  getCompanyDashboard,
  getPeriodCellStatus,
  getReportsMatrix,
  exportReportsMatrixWorkbook,
  submitTargetAmendment,
  getAmendmentComparison,
  reviewTargetAmendment,
  reviseTargetAmendment,
  listTargetAmendments,
  getReportingHierarchy,
  getDailyReportingMatrix,
  generatePlanPeriodRanges,
};

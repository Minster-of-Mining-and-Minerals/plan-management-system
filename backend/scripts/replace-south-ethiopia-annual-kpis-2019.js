"use strict";

/**
 * Re-seed SOUTH ETHIOPIA (ET-SE) National Reporting KPI assignments using the
 * exact KPIs, categories, and 12 EC monthly targets from
 * "backend/kpi/anual plan.xlsx", mapped to common English units
 * (ton, m3, licenses, birr, count).
 *
 * Guarantees:
 * - Does NOT delete any other region's assignments or any shared category.
 * - Replaces ONLY South Ethiopia's national_published_records,
 *   regional_requirement_mappings, national_reporting_assignment_lock_overrides,
 *   and national_reporting_assignments.
 * - Matches existing categories in national_reporting_custom_categories by
 *   normalized label, or creates missing ones.
 * - Links requirements to the active 2019 master plan.
 *
 * Usage (from backend/):
 *   node scripts/replace-south-ethiopia-annual-kpis-2019.js [--dry-run]
 */

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });
const XLSX = require("xlsx");
const { v4: uuidv4 } = require("uuid");
const db = require("../models");
const { getUnitCategory } = require("../utils/nationalUnitCompatibilityUtils");

const {
  NationalReportingRequirement,
  NationalReportingAssignment,
  NationalReportingCustomCategory,
  NationalReportingPlan,
  NationalPublishedRecord,
  RegionalRequirementMapping,
  NationalReportingAssignmentLockOverride,
  Region,
  sequelize,
} = db;

const MASTER_PLAN_ID = "b1000000-0000-4000-8000-000000000001";
const PLANNING_START = "2026-07-08";
const PLANNING_END = "2027-07-07";

const AMHARIC_TO_ENGLISH_UNIT = {
  "ቶን": "ton",
  "በቶን": "ton",
  "በሜ.ኪዩብ": "m3",
  "በሜ.ኩ": "m3",
  "በፈቃድ": "licenses",
  "በፈቃድ ቁጥር": "licenses",
  "ብር": "birr",
  "በቁጥር": "count",
};

const SECTION_KPI_CATEGORIES = new Set([
  "የሚሰጡ ፈቃዶች",
  "የሚሰበሰብ ገቢ",
  "በኮንስትራክሽን እና የኢንዱስትሪ ማዕድን ማምረትና በሌሎች የሚፈጠር የስራ ዕድል",
]);

function cleanText(val) {
  return String(val ?? "")
    .replace(/\u00A0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeCategoryLabel(label) {
  return cleanText(label)
    .replace(/^\d+(?:\.\d+)?\s*/, "")
    .replace(/\(\s*ክብደት\s*=?\s*[\d.]+\s*\)/g, "")
    .replace(/[፤;]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseNumericValue(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  let str = cleanText(raw);
  if (!str || str === "-" || str === "—" || str === ",") return null;

  // Handle trailing comma artifacts like "4," in Excel cells
  str = str.replace(/,+$/g, "").replace(/[,\s]/g, "");
  if (!str) return null;
  if (/^-?\d+(\.\d+)?$/.test(str)) {
    const num = parseFloat(str);
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

function mapEnglishUnit(rawUnit) {
  const cleaned = cleanText(rawUnit);
  if (!cleaned) return "count";
  if (AMHARIC_TO_ENGLISH_UNIT[cleaned]) return AMHARIC_TO_ENGLISH_UNIT[cleaned];
  const lower = cleaned.toLowerCase();
  if (lower.includes("kg") || lower.includes("ኪ.ግ")) return "kg";
  if (lower.includes("m3") || lower.includes("ሜ.ኩ") || lower.includes("ሜ.ኪዩብ")) return "m3";
  if (lower.includes("ton") || lower.includes("ቶን")) return "ton";
  if (lower.includes("license") || lower.includes("ፈቃድ")) return "licenses";
  if (lower.includes("birr") || lower.includes("ብር")) return "birr";
  return "count";
}

function parseSouthEthiopiaSheet(wb) {
  const sheetName = wb.SheetNames.includes("SOUTH ETHIO") ? "SOUTH ETHIO" : wb.SheetNames[0];
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: "" });
  const items = [];
  let currentCategory = "";

  for (let i = 2; i < rows.length; i++) {
    const r = rows[i];
    const colTitle = cleanText(r[1]);
    if (!colTitle) continue;

    const colUnit = cleanText(r[2]);
    const colAnnual = parseNumericValue(r[3]);
    const months = [];
    for (let m = 0; m < 12; m++) {
      months.push(parseNumericValue(r[4 + m]));
    }
    const hasAnyTarget = colAnnual !== null || months.some((v) => v !== null);

    // Pure section header rows without targets (e.g. R3, R9)
    if (!hasAnyTarget) {
      currentCategory = normalizeCategoryLabel(colTitle);
      continue;
    }

    // Section-level summary rows that also serve as the category header for the KPIs below them
    const normalizedTitle = normalizeCategoryLabel(colTitle);
    if (SECTION_KPI_CATEGORIES.has(normalizedTitle)) {
      currentCategory = normalizedTitle;
    }

    const englishUnit = mapEnglishUnit(colUnit);
    const periodTargets = {};
    for (let m = 0; m < 12; m++) {
      periodTargets[`Month ${m + 1}`] = months[m] !== null ? months[m] : 0;
    }

    items.push({
      categoryLabel: normalizeCategoryLabel(currentCategory),
      rawCategoryLabel: currentCategory,
      title: colTitle,
      unit: englishUnit,
      unitCategory: getUnitCategory(englishUnit),
      annualTarget: colAnnual ?? 0,
      periodTargets,
    });
  }

  return items;
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const excelPath = path.join(__dirname, "../kpi/anual plan.xlsx");
  const wb = XLSX.readFile(excelPath);
  const items = parseSouthEthiopiaSheet(wb);

  console.log(`Parsed ${items.length} KPIs for SOUTH ETHIOPIA from ${path.basename(excelPath)}`);
  if (dryRun) {
    items.forEach((it, idx) => {
      console.log(
        `[${idx + 1}] (${it.categoryLabel}) ${it.title} | unit=${it.unit} | annual=${it.annualTarget} | M1=${it.periodTargets["Month 1"]} M6=${it.periodTargets["Month 6"]} M12=${it.periodTargets["Month 12"]}`
      );
    });
    process.exit(0);
  }

  const t = await sequelize.transaction();
  try {
    const seRegion = await Region.findOne({ where: { code: "ET-SE" }, transaction: t });
    if (!seRegion) {
      throw new Error("SOUTH ETHIOPIA region (ET-SE) not found.");
    }

    let plan = await NationalReportingPlan.findByPk(MASTER_PLAN_ID, { transaction: t });
    if (!plan) {
      plan = await NationalReportingPlan.findOne({
        where: { owner_region_id: null, status: "active", is_active: true },
        order: [["created_at", "DESC"]],
        transaction: t,
      });
    }
    const planId = plan ? plan.plan_id : null;

    // 1. Remove South Ethiopia's existing assignments & any reported records / mappings / overrides
    const existingAssignments = await NationalReportingAssignment.findAll({
      where: { owner_region_id: null, region_id: seRegion.region_id },
      attributes: ["assignment_id"],
      transaction: t,
    });
    const existingIds = existingAssignments.map((a) => a.assignment_id);
    let removedPub = 0;
    let removedMap = 0;
    let removedOverrides = 0;
    if (existingIds.length > 0) {
      removedPub = await NationalPublishedRecord.destroy({
        where: { assignment_id: existingIds },
        transaction: t,
      });
      removedMap = await RegionalRequirementMapping.destroy({
        where: { assignment_id: existingIds },
        transaction: t,
      });
      if (NationalReportingAssignmentLockOverride) {
        removedOverrides = await NationalReportingAssignmentLockOverride.destroy({
          where: { assignment_id: existingIds },
          transaction: t,
        });
      }
      await NationalReportingAssignment.destroy({
        where: { assignment_id: existingIds },
        transaction: t,
      });
    }
    // Also clean any orphaned published records directly on region_id
    const orphanPub = await NationalPublishedRecord.destroy({
      where: { region_id: seRegion.region_id },
      transaction: t,
    });
    removedPub += orphanPub;

    // 2. Match existing federal categories or create missing ones
    const existingCats = await NationalReportingCustomCategory.findAll({
      where: { owner_region_id: null },
      transaction: t,
    });
    const catByNormalizedLabel = new Map();
    let maxCatNum = 0;
    for (const c of existingCats) {
      catByNormalizedLabel.set(normalizeCategoryLabel(c.label), c);
      const m = String(c.code || "").match(/^am_cat_(\d+)$/);
      if (m) maxCatNum = Math.max(maxCatNum, parseInt(m[1], 10));
    }

    let categoriesReused = 0;
    let categoriesCreated = 0;
    const categoryCodeByLabel = new Map();

    for (const item of items) {
      if (categoryCodeByLabel.has(item.categoryLabel)) continue;
      const existing = catByNormalizedLabel.get(item.categoryLabel);
      if (existing) {
        categoryCodeByLabel.set(item.categoryLabel, existing.code);
        categoriesReused += 1;
      } else {
        maxCatNum += 1;
        const newCode = `am_cat_${String(maxCatNum).padStart(2, "0")}`;
        const createdCat = await NationalReportingCustomCategory.create(
          {
            category_id: uuidv4(),
            owner_region_id: null,
            code: newCode,
            label: item.categoryLabel,
            icon: "📊",
            description: item.rawCategoryLabel,
            mandate_level: "mandatory_default",
            frequency_default: "monthly",
            typical_units: [],
          },
          { transaction: t }
        );
        catByNormalizedLabel.set(item.categoryLabel, createdCat);
        categoryCodeByLabel.set(item.categoryLabel, createdCat.code);
        categoriesCreated += 1;
      }
    }

    // 3. Upsert requirements with English units & create active monthly EC assignments for South Ethiopia
    let reqsCreated = 0;
    let reqsUpdated = 0;
    let assignmentsCreated = 0;

    for (let idx = 0; idx < items.length; idx++) {
      const item = items[idx];
      const kpiCode = `NR-SE-2019-${String(idx + 1).padStart(3, "0")}`;
      const catCode = categoryCodeByLabel.get(item.categoryLabel);

      let req = await NationalReportingRequirement.findOne({
        where: { owner_region_id: null, code: kpiCode },
        transaction: t,
      });

      if (!req) {
        req = await NationalReportingRequirement.findOne({
          where: {
            owner_region_id: null,
            title: item.title,
            category: catCode,
            expected_unit: item.unit,
          },
          transaction: t,
        });
      }

      if (!req) {
        req = await NationalReportingRequirement.create(
          {
            requirement_id: uuidv4(),
            owner_region_id: null,
            plan_id: planId,
            code: kpiCode,
            title: item.title,
            description: `${item.categoryLabel} — ${item.title}`,
            category: catCode,
            expected_unit: item.unit,
            unit_category: item.unitCategory,
            frequency: "monthly",
            calendar_system: "EC",
            requires_numeric: true,
            requires_narrative: false,
            requires_evidence: false,
            validation_rules: {},
            effective_start_date: PLANNING_START,
            effective_end_date: PLANNING_END,
            is_active: true,
          },
          { transaction: t }
        );
        reqsCreated += 1;
      } else {
        await req.update(
          {
            plan_id: req.plan_id || planId,
            title: item.title,
            category: catCode,
            expected_unit: item.unit,
            unit_category: item.unitCategory,
            frequency: "monthly",
            calendar_system: "EC",
            is_active: true,
          },
          { transaction: t }
        );
        reqsUpdated += 1;
      }

      await NationalReportingAssignment.create(
        {
          assignment_id: uuidv4(),
          owner_region_id: null,
          requirement_id: req.requirement_id,
          region_id: seRegion.region_id,
          is_mandatory: true,
          effective_start_date: PLANNING_START,
          effective_end_date: PLANNING_END,
          frequency_override: "monthly",
          calendar_system_override: "EC",
          annual_target: item.annualTarget,
          period_targets: item.periodTargets,
          status: "active",
          notes: "Imported from anual plan.xlsx (SOUTH ETHIOPIA, English units)",
        },
        { transaction: t }
      );
      assignmentsCreated += 1;
    }

    await t.commit();
    console.log(
      JSON.stringify(
        {
          success: true,
          region: { id: seRegion.region_id, name: seRegion.name, code: seRegion.code },
          planId,
          removed: {
            assignments: existingIds.length,
            publishedRecords: removedPub,
            mappings: removedMap,
            lockOverrides: removedOverrides,
          },
          categoriesReused,
          categoriesCreated,
          reqsCreated,
          reqsUpdated,
          assignmentsCreated,
        },
        null,
        2
      )
    );
    process.exit(0);
  } catch (err) {
    await t.rollback();
    console.error("Failed re-seeding SOUTH ETHIOPIA KPIs:", err);
    process.exit(1);
  }
}

main();

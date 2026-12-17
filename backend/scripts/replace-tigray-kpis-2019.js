"use strict";

/**
 * Re-seed TIGRAY National Reporting KPI assignments using the exact KPIs,
 * categories, and 12 EC monthly targets from
 * "backend/kpi/4_5793929084375409352 copy.xls", mapped to existing common
 * English units (kg, m3, ton, licenses, count, birr).
 *
 * Guarantees:
 * - Does NOT delete any other region's assignments or any category.
 * - Uses built-in English units only (no new Amharic custom units created),
 *   and removes unreferenced Amharic custom units if unused.
 * - Replaces ONLY Tigray's national_published_records,
 *   regional_requirement_mappings, and national_reporting_assignments.
 * - Updates NR-TG-001..NR-TG-019 requirements to English units and links
 *   them to the active 2019 master plan ("2019 BUDGET  YEAR SUMMARY REGIONAL PLAN").
 *
 * Usage (from backend/):
 *   node scripts/replace-tigray-kpis-2019.js [--dry-run]
 */

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });
const XLSX = require("xlsx");
const { v4: uuidv4 } = require("uuid");
const { Op } = require("sequelize");
const db = require("../models");
const { getUnitCategory } = require("../utils/nationalUnitCompatibilityUtils");

const {
  NationalReportingRequirement,
  NationalReportingAssignment,
  NationalReportingCustomCategory,
  NationalReportingCustomUnit,
  NationalReportingPlan,
  NationalPublishedRecord,
  RegionalRequirementMapping,
  Region,
  sequelize,
} = db;

const MASTER_PLAN_ID = "b1000000-0000-4000-8000-000000000001";
const PLANNING_START = "2026-07-08";
const PLANNING_END = "2027-07-07";

const AMHARIC_TO_ENGLISH_UNIT = {
  "በኪ.ግራም": "kg",
  "በሜ.ኩ": "m3",
  "በሜ.ኪዩብ": "m3",
  "በቶን": "ton",
  "በፈቃድ ቁጥር": "licenses",
  "በቁጥር": "count",
  "በሚ.ብር": "birr",
};

const AMHARIC_UNITS_TO_CLEANUP = Object.keys(AMHARIC_TO_ENGLISH_UNIT);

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
  const str = cleanText(raw);
  if (!str || str === "-" || str === "—") return null;

  const cleaned = str.replace(/[,\s]/g, "");
  if (/^-?\d+(\.\d+)?$/.test(cleaned)) {
    const num = parseFloat(cleaned);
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
  if (lower.includes("m3") || lower.includes("ሜ.ኩ")) return "m3";
  if (lower.includes("ton") || lower.includes("ቶን")) return "ton";
  if (lower.includes("license") || lower.includes("ፈቃድ")) return "licenses";
  if (lower.includes("birr") || lower.includes("ብር")) return "birr";
  return "count";
}

function parseTigraySheet(wb) {
  const sheetName = wb.SheetNames.includes("TIGRAY") ? "TIGRAY" : wb.SheetNames[0];
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: "" });
  const items = [];
  let currentCategory = "";

  for (let i = 3; i < rows.length; i++) {
    const r = rows[i];
    const colNum = cleanText(r[0]);
    const colTitle = cleanText(r[1]);
    const colUnit = cleanText(r[2]);
    const colAnnual = parseNumericValue(r[3]);
    const months = [];
    for (let m = 0; m < 12; m++) {
      months.push(parseNumericValue(r[4 + m]));
    }
    const hasAnyTarget = colAnnual !== null || months.some((v) => v !== null);

    if (!colTitle) continue;
    // Skip footer narrative note or placeholder "ወዘተ..." rows
    if (colTitle.startsWith("ከየካቲት") || /^ወዘተ/.test(colTitle)) continue;

    // Section headers without numeric targets
    if (!colNum && !colUnit && !hasAnyTarget) {
      currentCategory = colTitle;
      continue;
    }

    // Section 6 ("የሚሰበሰብ ገቢ") has no unit or targets
    if (colNum === "6" && !colUnit && !hasAnyTarget) {
      currentCategory = colTitle;
      continue;
    }

    // Section 7 ("በባህላዊና ልዩ አነስተኛ የሚፈጠርየስራ እድል") is a parent total row above ወንድ / ሴት
    if (colNum === "7") {
      currentCategory = "በባህላዊና ልዩ አነስተኛ የሚፈጠር የስራ እድል";
      continue;
    }

    // Parent / empty-target rows like "ወርቅ", "እብነበረድ", "5 ከሀገር ውስጥ ምርት ሽያጭ የሚገኝ ገቢ"
    if (!hasAnyTarget) {
      continue;
    }

    // Section 4 ("4 የሚደራጁ የኢንተርፕራይዞች ብዛት") is a standalone KPI under its own category
    if (colNum === "4") {
      currentCategory = "የሚደራጁ የኢንተርፕራይዞች ብዛት";
    }

    const fullTitle = colNum ? `${colNum} ${colTitle}` : colTitle;
    const englishUnit = mapEnglishUnit(colUnit);
    const periodTargets = {};
    let monthlySum = 0;
    for (let m = 0; m < 12; m++) {
      const val = months[m] !== null ? months[m] : 0;
      periodTargets[`Month ${m + 1}`] = val;
      monthlySum += val;
    }

    // For revenue KPIs where Excel monthly values are in Birr while Excel annual cell was in millions,
    // align annualTarget to the Birr monthly sum so annual and monthly share the same "birr" unit.
    let annualTarget = colAnnual;
    if (englishUnit === "birr" && colAnnual !== null && monthlySum > colAnnual * 1000) {
      annualTarget = Math.round(monthlySum * 1000) / 1000;
    }

    items.push({
      categoryLabel: normalizeCategoryLabel(currentCategory),
      rawCategoryLabel: currentCategory,
      title: fullTitle,
      unit: englishUnit,
      unitCategory: getUnitCategory(englishUnit),
      annualTarget,
      periodTargets,
    });
  }

  return items;
}

async function main() {
  const isDryRun = process.argv.includes("--dry-run");
  const xlsPath = path.join(__dirname, "../kpi/4_5793929084375409352 copy.xls");
  const wb = XLSX.readFile(xlsPath);
  const items = parseTigraySheet(wb);

  console.log(`Parsed Tigray KPIs: ${items.length}`);
  if (isDryRun) {
    console.log(JSON.stringify(items, null, 2));
    process.exit(0);
  }

  const t = await sequelize.transaction();
  try {
    // 1. Resolve Tigray region
    const tigrayRegion = await Region.findOne({
      where: {
        unit_level: "region",
        [Op.or]: [
          { name: { [Op.iLike]: "%tigray%" } },
          { name: { [Op.iLike]: "%ትግራይ%" } },
          { code: { [Op.in]: ["ET-TG", "ET-TI"] } },
        ],
      },
      transaction: t,
    });
    if (!tigrayRegion) {
      throw new Error("Tigray region could not be found in regions table.");
    }

    // 2. Resolve master plan
    let plan = await NationalReportingPlan.findByPk(MASTER_PLAN_ID, { transaction: t });
    if (!plan) {
      plan = await NationalReportingPlan.findOne({
        where: { owner_region_id: null, status: "active", is_active: true },
        order: [["created_at", "DESC"]],
        transaction: t,
      });
    }
    const planId = plan ? plan.plan_id : null;

    // 3. Remove Tigray's existing assignments & any reported records / mappings
    const existingAssignments = await NationalReportingAssignment.findAll({
      where: { owner_region_id: null, region_id: tigrayRegion.region_id },
      attributes: ["assignment_id"],
      transaction: t,
    });
    const existingIds = existingAssignments.map((a) => a.assignment_id);
    if (existingIds.length > 0) {
      const pubCount = await NationalPublishedRecord.count({
        where: { assignment_id: existingIds },
        transaction: t,
      });
      const mapCount = await RegionalRequirementMapping.count({
        where: { assignment_id: existingIds },
        transaction: t,
      });
      console.log(
        `Removing Tigray existing data: ${existingIds.length} assignments, ${pubCount} published records, ${mapCount} mappings`
      );
      if (pubCount > 0) {
        await NationalPublishedRecord.destroy({ where: { assignment_id: existingIds }, transaction: t });
      }
      if (mapCount > 0) {
        await RegionalRequirementMapping.destroy({ where: { assignment_id: existingIds }, transaction: t });
      }
      await NationalReportingAssignment.destroy({
        where: { assignment_id: existingIds },
        transaction: t,
      });
    }

    // 4. Match existing federal categories or create missing ones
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

    // 5. Upsert requirements with common English units & create active monthly EC assignments for Tigray
    let reqsCreated = 0;
    let reqsUpdated = 0;
    let assignmentsCreated = 0;

    for (let idx = 0; idx < items.length; idx++) {
      const item = items[idx];
      const kpiCode = `NR-TG-${String(idx + 1).padStart(3, "0")}`;
      const catCode = categoryCodeByLabel.get(item.categoryLabel);

      let req = await NationalReportingRequirement.findOne({
        where: { owner_region_id: null, code: kpiCode },
        transaction: t,
      });

      if (!req) {
        req = await NationalReportingRequirement.findOne({
          where: { owner_region_id: null, title: item.title, category: catCode, expected_unit: item.unit },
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
          region_id: tigrayRegion.region_id,
          is_mandatory: true,
          effective_start_date: PLANNING_START,
          effective_end_date: PLANNING_END,
          frequency_override: "monthly",
          calendar_system_override: "EC",
          annual_target: item.annualTarget,
          period_targets: item.periodTargets,
          status: "active",
          notes: "Imported from 4_5793929084375409352 copy.xls (TIGRAY, English units)",
        },
        { transaction: t }
      );
      assignmentsCreated += 1;
    }

    // 6. Clean up unreferenced Amharic custom units
    let unitsCleaned = 0;
    for (const amUnit of AMHARIC_UNITS_TO_CLEANUP) {
      const inUse = await NationalReportingRequirement.count({
        where: { expected_unit: amUnit },
        transaction: t,
      });
      if (inUse === 0) {
        const deleted = await NationalReportingCustomUnit.destroy({
          where: { owner_region_id: null, unit_code: amUnit },
          transaction: t,
        });
        unitsCleaned += deleted;
      }
    }

    await t.commit();
    console.log(
      JSON.stringify(
        {
          success: true,
          region: { id: tigrayRegion.region_id, name: tigrayRegion.name, code: tigrayRegion.code },
          planId,
          categoriesReused,
          categoriesCreated,
          reqsCreated,
          reqsUpdated,
          assignmentsCreated,
          unitsCleaned,
        },
        null,
        2
      )
    );
    process.exit(0);
  } catch (err) {
    await t.rollback();
    console.error("Failed re-seeding TIGRAY KPIs:", err);
    process.exit(1);
  }
}

main();

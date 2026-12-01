"use strict";

/**
 * Replace AFAR (ET-AF) and SOUTH ETHIOPIA (ET-SE) National Reporting KPI assignments
 * using the exact KPIs, categories, units, annual targets, and quarterly targets
 * from backend/kpi/2019 Afar and SouthEthiopia.xls.
 *
 * Guarantees:
 * - Does NOT delete any existing national_reporting_requirements or
 *   national_reporting_custom_categories or any other region's assignments.
 * - Matches existing categories in national_reporting_custom_categories by exact
 *   label (normalized whitespace/punctuation), or creates new ones when missing.
 * - Replaces ONLY national_reporting_assignments for AFAR and SOUTH ETHIOPIA.
 * - Links created/matched requirements to the active 2019 master plan
 *   ("2019 BUDGET  YEAR SUMMARY REGIONAL PLAN").
 *
 * Usage (from backend/):
 *   node scripts/replace-afar-south-ethiopia-kpis-2019.js [--dry-run]
 */

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });
const XLSX = require("xlsx");
const { v4: uuidv4 } = require("uuid");
const db = require("../models");

const {
  NationalReportingRequirement,
  NationalReportingAssignment,
  NationalReportingCustomCategory,
  NationalReportingCustomUnit,
  NationalReportingPlan,
  NationalPublishedRecord,
  Region,
  sequelize,
} = db;

const MASTER_PLAN_ID = "b1000000-0000-4000-8000-000000000001";
const PLANNING_START = "2026-07-08";
const PLANNING_END = "2027-07-07";

function cleanText(val) {
  return String(val ?? "")
    .replace(/\u00A0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeCategoryLabel(label) {
  return cleanText(label)
    .replace(/\(\s*ክብደት\s*=?\s*[\d.]+\s*\)/g, "")
    .replace(/[፤;]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseNumericValue(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  let str = cleanText(raw);
  if (!str || str === "-" || str === "—") return null;

  // Handle Ethiopian / English million suffixes e.g. "25milion", "95ሚሊ", "6ሚሊ", "80 ሚሊ"
  const millionMatch = str.match(/^([\d,.\s]+)\s*(?:milion|million|ሚሊ(?:የን|ዮን)?)$/i);
  if (millionMatch) {
    const base = parseFloat(millionMatch[1].replace(/[,\s]/g, ""));
    return Number.isFinite(base) ? base * 1_000_000 : null;
  }

  // Handle formatted numbers like "1,85,000" or "25,000"
  const cleaned = str.replace(/[,\s]/g, "");
  if (/^-?\d+(\.\d+)?$/.test(cleaned)) {
    const num = parseFloat(cleaned);
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

function inferUnitCategory(unitLabel) {
  const u = cleanText(unitLabel).toLowerCase();
  if (!u) return "count";
  if (u.includes("መቶኛ") || u.includes("%") || u.includes("percent")) return "percentage";
  if (u.includes("ቶን") || u.includes("ton") || u.includes("ኩንታል") || u.includes("ኪ/ግ") || u.includes("ኪ/ም") || u.includes("kg")) {
    return "mass";
  }
  if (u.includes("ሜ.ኩ") || u.includes("ሜ.ኩብ") || u.includes("m3") || u.includes("cubic")) return "volume";
  if (u.includes("ካ/ኪ/ሜ") || u.includes("ሄክታር") || u.includes("hectare") || u.includes("skm")) return "area";
  if (u.includes("ብር") || u.includes("ዶላር") || u.includes("birr") || u.includes("usd")) return "currency";
  return "count";
}

function parseSouthEthiopiaSheet(wb) {
  const rows = XLSX.utils.sheet_to_json(wb.Sheets["S.Eth"], { header: 1, defval: "" });
  const items = [];
  let currentCategory = "";

  // Data rows start at index 3; row 49 is ድምር (Total)
  for (let i = 3; i < rows.length; i++) {
    const r = rows[i];
    const colCat = cleanText(r[1]);
    const colTitle = cleanText(r[2]);
    const colUnit = cleanText(r[3]);
    const colWeight = parseNumericValue(r[4]);
    const colBaseline = cleanText(r[5]);
    const colAnnual = parseNumericValue(r[6]);
    const q1 = parseNumericValue(r[7]);
    const q2 = parseNumericValue(r[8]);
    const q3 = parseNumericValue(r[9]);
    const q4 = parseNumericValue(r[10]);

    if (colCat === "ድምር" || (!colTitle && !colUnit)) continue;
    if (colCat) currentCategory = colCat;
    if (!currentCategory || !colTitle) continue;

    const periodTargets = {};
    if (q1 !== null) periodTargets.Q1 = q1;
    if (q2 !== null) periodTargets.Q2 = q2;
    if (q3 !== null) periodTargets.Q3 = q3;
    if (q4 !== null) periodTargets.Q4 = q4;

    items.push({
      regionCode: "ET-SE",
      categoryLabel: normalizeCategoryLabel(currentCategory),
      rawCategoryLabel: currentCategory,
      title: colTitle,
      unit: colUnit || "በቁጥር",
      weight: colWeight,
      baseline: colBaseline && colBaseline !== "-" ? colBaseline : null,
      annualTarget: colAnnual,
      periodTargets,
    });
  }
  return items;
}

function parseAfarSheet(wb) {
  const rows = XLSX.utils.sheet_to_json(wb.Sheets["Afar"], { header: 1, defval: "" });
  const items = [];
  let currentCategory = "";
  let pendingParentActivity = "";

  for (let i = 3; i < rows.length; i++) {
    const r = rows[i];
    const codeRaw = cleanText(r[0]);
    const titleRaw = cleanText(r[1]);
    const weight = parseNumericValue(r[2]);
    const unit = cleanText(r[3]);
    const baseline = cleanText(r[4]);
    const annualTarget = parseNumericValue(r[5]);
    // Note: Afar sheet has Q1=col 6, Q2=col 7, Q3=col 8, spacer=col 9, Q4=col 10
    const q1 = parseNumericValue(r[6]);
    const q2 = parseNumericValue(r[7]);
    const q3 = parseNumericValue(r[8]);
    const q4 = parseNumericValue(r[10]);

    if (!titleRaw) continue;

    // Strategic Goal row: integer like "1", "2", "3", "4", "5"
    if (/^\d+$/.test(codeRaw)) {
      pendingParentActivity = "";
      continue;
    }

    // Main Activity / Category row: "1.1", "2.1", "4.3", etc.
    if (/^\d+\.\d+$/.test(codeRaw)) {
      currentCategory = titleRaw;
      pendingParentActivity = "";
      continue;
    }

    // Header-only KPI row without unit/weight (like 3.1.1) that groups sub-rows
    if (/^\d+\.\d+\.\d+$/.test(codeRaw) && !unit && weight === null) {
      pendingParentActivity = titleRaw;
      continue;
    }

    // Leaf KPI row (either has X.Y.Z code with unit/weight, or is a sub-row under pendingParentActivity)
    if (!codeRaw && pendingParentActivity) {
      // Sub-row under 3.1.1
    } else if (/^\d+\.\d+\.\d+$/.test(codeRaw)) {
      pendingParentActivity = "";
    } else {
      continue;
    }

    if (!currentCategory) continue;

    const fullTitle =
      !codeRaw && pendingParentActivity
        ? `${pendingParentActivity} - ${titleRaw}`
        : titleRaw;

    const periodTargets = {};
    if (q1 !== null) periodTargets.Q1 = q1;
    if (q2 !== null) periodTargets.Q2 = q2;
    if (q3 !== null) periodTargets.Q3 = q3;
    if (q4 !== null) periodTargets.Q4 = q4;

    items.push({
      regionCode: "ET-AF",
      categoryLabel: normalizeCategoryLabel(currentCategory),
      rawCategoryLabel: currentCategory,
      title: fullTitle,
      unit: unit || "በቁጥር",
      weight,
      baseline: baseline && baseline !== "-" ? baseline : null,
      annualTarget,
      periodTargets,
    });
  }
  return items;
}

async function main() {
  const isDryRun = process.argv.includes("--dry-run");
  const xlsPath = path.join(__dirname, "../kpi/2019 Afar and SouthEthiopia.xls");
  const wb = XLSX.readFile(xlsPath);

  const seItems = parseSouthEthiopiaSheet(wb);
  const afarItems = parseAfarSheet(wb);

  console.log(`Parsed S.Eth: ${seItems.length} KPIs across ${new Set(seItems.map((x) => x.categoryLabel)).size} categories`);
  console.log(`Parsed Afar:  ${afarItems.length} KPIs across ${new Set(afarItems.map((x) => x.categoryLabel)).size} categories`);

  if (isDryRun) {
    console.log("\n[DRY RUN] S.Eth sample:", JSON.stringify(seItems.slice(0, 3), null, 2));
    console.log("\n[DRY RUN] Afar sample:", JSON.stringify(afarItems.slice(0, 3), null, 2));
    console.log("\n[DRY RUN] Afar 3.1.1 sub-items:", JSON.stringify(afarItems.filter((x) => x.title.includes("ፈቃድ መስጠት -")), null, 2));
    process.exit(0);
  }

  const allItems = [...seItems, ...afarItems];
  const t = await sequelize.transaction();
  try {
    // 1. Resolve target regions
    const afarRegion = await Region.findOne({ where: { code: "ET-AF" }, transaction: t });
    const seRegion = await Region.findOne({ where: { code: "ET-SE" }, transaction: t });
    if (!afarRegion || !seRegion) {
      throw new Error(`Missing target regions: AFAR=${Boolean(afarRegion)}, SOUTH ETHIOPIA=${Boolean(seRegion)}`);
    }

    // 2. Resolve master plan
    let masterPlan = await NationalReportingPlan.findByPk(MASTER_PLAN_ID, { transaction: t });
    if (!masterPlan) {
      masterPlan = await NationalReportingPlan.findOne({ order: [["created_at", "ASC"]], transaction: t });
    }
    const planId = masterPlan ? masterPlan.plan_id : null;

    // 3. Check published records on existing assignments for AFAR & SOUTH ETHIOPIA
    const existingAssignments = await NationalReportingAssignment.findAll({
      where: { region_id: [afarRegion.region_id, seRegion.region_id] },
      attributes: ["assignment_id", "region_id"],
      transaction: t,
    });
    const existingIds = existingAssignments.map((a) => a.assignment_id);
    if (existingIds.length > 0) {
      const pubCount = await NationalPublishedRecord.count({
        where: { assignment_id: existingIds },
        transaction: t,
      });
      console.log(`Existing assignments for AFAR & S.Eth: ${existingIds.length} (published records: ${pubCount})`);
      if (pubCount > 0) {
        await NationalPublishedRecord.destroy({ where: { assignment_id: existingIds }, transaction: t });
      }
      await NationalReportingAssignment.destroy({
        where: { region_id: [afarRegion.region_id, seRegion.region_id] },
        transaction: t,
      });
    }

    // 4. Load & match/create categories (never deleting existing ones)
    const existingCats = await NationalReportingCustomCategory.findAll({ transaction: t });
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

    for (const item of allItems) {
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
            code: newCode,
            label: item.categoryLabel,
            icon: "📊",
            description: item.rawCategoryLabel,
            mandate_level: "mandatory_default",
            frequency_default: "quarterly",
            typical_units: [],
          },
          { transaction: t }
        );
        catByNormalizedLabel.set(item.categoryLabel, createdCat);
        categoryCodeByLabel.set(item.categoryLabel, createdCat.code);
        categoriesCreated += 1;
      }
    }

    // 5. Ensure custom units exist
    const existingUnits = await NationalReportingCustomUnit.findAll({ transaction: t });
    const knownUnitCodes = new Set(existingUnits.map((u) => cleanText(u.unit_code)));
    let unitsCreated = 0;
    for (const item of allItems) {
      const uCode = cleanText(item.unit);
      if (!uCode || knownUnitCodes.has(uCode)) continue;
      await NationalReportingCustomUnit.create(
        {
          unit_id: uuidv4(),
          unit_code: uCode,
          label: uCode,
          category: inferUnitCategory(uCode),
          base_unit: uCode,
          multiplier: 1,
          is_base: true,
        },
        { transaction: t }
      );
      knownUnitCodes.add(uCode);
      unitsCreated += 1;
    }

    // 6. Upsert requirements & create assignments
    const regionMap = {
      "ET-AF": afarRegion,
      "ET-SE": seRegion,
    };
    const counters = { "ET-AF": 0, "ET-SE": 0 };
    let reqsCreated = 0;
    let reqsReused = 0;
    let assignmentsCreated = 0;

    for (const item of allItems) {
      counters[item.regionCode] += 1;
      const prefix = item.regionCode === "ET-AF" ? "NR-AF" : "NR-SE";
      const kpiCode = `${prefix}-${String(counters[item.regionCode]).padStart(3, "0")}`;
      const catCode = categoryCodeByLabel.get(item.categoryLabel);
      const unitCat = inferUnitCategory(item.unit);
      const region = regionMap[item.regionCode];

      // Check by code first, then by exact title + category
      let req = await NationalReportingRequirement.findOne({
        where: { code: kpiCode },
        transaction: t,
      });

      if (!req) {
        req = await NationalReportingRequirement.findOne({
          where: { title: item.title, category: catCode, expected_unit: item.unit },
          transaction: t,
        });
      }

      if (!req) {
        req = await NationalReportingRequirement.create(
          {
            requirement_id: uuidv4(),
            plan_id: planId,
            code: kpiCode,
            title: item.title,
            description: `${item.categoryLabel} — ${item.title}`,
            category: catCode,
            expected_unit: item.unit,
            unit_category: unitCat,
            frequency: "quarterly",
            requires_numeric: true,
            requires_narrative: false,
            requires_evidence: false,
            validation_rules: {
              weight: item.weight,
              baseline: item.baseline,
            },
            effective_start_date: PLANNING_START,
            effective_end_date: PLANNING_END,
            is_active: true,
          },
          { transaction: t }
        );
        reqsCreated += 1;
      } else {
        // Ensure it is linked to the active plan and quarterly
        await req.update(
          {
            plan_id: req.plan_id || planId,
            category: catCode,
            expected_unit: item.unit,
            unit_category: unitCat,
            frequency: "quarterly",
            validation_rules: {
              ...(req.validation_rules || {}),
              weight: item.weight,
              baseline: item.baseline,
            },
            is_active: true,
          },
          { transaction: t }
        );
        reqsReused += 1;
      }

      await NationalReportingAssignment.create(
        {
          assignment_id: uuidv4(),
          requirement_id: req.requirement_id,
          region_id: region.region_id,
          is_mandatory: true,
          effective_start_date: PLANNING_START,
          effective_end_date: PLANNING_END,
          frequency_override: "quarterly",
          annual_target: item.annualTarget,
          period_targets: item.periodTargets,
          status: "active",
          notes: `Imported from 2019 Afar and SouthEthiopia.xls (${item.regionCode})`,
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
          planId,
          categoriesReused,
          categoriesCreated,
          unitsCreated,
          reqsCreated,
          reqsReused,
          assignmentsCreated,
          southEthiopiaAssignments: counters["ET-SE"],
          afarAssignments: counters["ET-AF"],
        },
        null,
        2
      )
    );
    process.exit(0);
  } catch (err) {
    await t.rollback();
    console.error("Failed replacing AFAR & SOUTH ETHIOPIA KPIs:", err);
    process.exit(1);
  }
}

main();

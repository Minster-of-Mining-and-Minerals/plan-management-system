"use strict";

/**
 * Seed 5 months of National Reporting actuals (Hamle 2018 – Hidar 2019 EC)
 * for SOUTH ETHIOPIA (ET-SE) from backend/kpi/5 month reporet.xlsx,
 * attributed to Tamirat Assefa (tamratassefa2024@gmail.com).
 *
 * Only seeds reports for KPIs that currently have an active
 * NationalReportingAssignment in ET-SE (skips removed/deactivated KPIs).
 *
 * Usage:
 *   node scripts/seed-south-ethiopia-5month-reports-2019.js --dry-run
 *   node scripts/seed-south-ethiopia-5month-reports-2019.js
 */

const path = require("path");
const crypto = require("crypto");
const XLSX = require("xlsx");
const db = require("../models");

const DRY_RUN = process.argv.includes("--dry-run");
const EXCEL_PATH = path.resolve(__dirname, "../kpi/5 month reporet.xlsx");
const SUBMITTER_EMAIL = "tamratassefa2024@gmail.com";
const REGION_CODE = "ET-SE";

const PERIODS = [
  { colIndex: 3, excelName: "ሀምሌ", monthKey: "Month 1", label: "Hamle (2018)", year: 2026 },
  { colIndex: 4, excelName: "ነሐሴ", monthKey: "Month 2", label: "Nehase (2018)", year: 2026 },
  { colIndex: 5, excelName: "መስከረም", monthKey: "Month 3", label: "Meskerem (2019)", year: 2026 },
  { colIndex: 6, excelName: "ጥቅምት", monthKey: "Month 4", label: "Tikimt (2019)", year: 2026 },
  { colIndex: 7, excelName: "ህዳር", monthKey: "Month 5", label: "Hidar (2019)", year: 2026 },
];

const TITLE_ALIASES = new Map([
  ["ወርቅ በባህላዊ አምራቾች", "ወርቅ በባህላዊ ማምረት"],
]);

function normalizeTitle(val) {
  return String(val || "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseExcelNumber(val) {
  if (val === null || val === undefined) return null;
  if (typeof val === "number") {
    return Number.isFinite(val) ? val : null;
  }
  const raw = String(val).replace(/,/g, "").trim();
  if (!raw || raw === "-" || raw === "—") return null;
  // Fix two-dot typos such as "38958.333.33305" -> "38958333.33305"
  const fixed = raw.replace(/\.(?=.*\.)/g, "");
  const num = Number(fixed);
  return Number.isFinite(num) ? num : null;
}

function loadExcelRows() {
  const wb = XLSX.readFile(EXCEL_PATH);
  const sheetName = wb.SheetNames.includes("SOUTH ETH") ? "SOUTH ETH" : wb.SheetNames[0];
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: "" });

  const parsed = [];
  for (let i = 2; i < rows.length; i++) {
    const row = rows[i];
    const rawTitle = normalizeTitle(row[1]);
    if (!rawTitle) continue;

    const canonicalTitle = TITLE_ALIASES.get(rawTitle) || rawTitle;
    const valuesByPeriod = {};
    let hasAnyValue = false;

    for (const p of PERIODS) {
      const num = parseExcelNumber(row[p.colIndex]);
      if (num !== null) {
        valuesByPeriod[p.label] = num;
        hasAnyValue = true;
      }
    }

    parsed.push({
      rowNumber: i + 1,
      rawTitle,
      canonicalTitle,
      excelUnit: normalizeTitle(row[2]),
      hasAnyValue,
      valuesByPeriod,
    });
  }
  return parsed;
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

async function run() {
  const excelRows = loadExcelRows();

  const submitter = await db.User.findOne({
    where: { email: SUBMITTER_EMAIL },
  });
  if (!submitter) {
    throw new Error(`Submitter user not found: ${SUBMITTER_EMAIL}`);
  }

  const region = await db.Region.findOne({
    where: { code: REGION_CODE },
  });
  if (!region) {
    throw new Error(`Region not found: ${REGION_CODE}`);
  }

  const activeAssignments = await db.NationalReportingAssignment.findAll({
    where: {
      owner_region_id: null,
      region_id: region.region_id,
      status: "active",
    },
    include: [
      {
        model: db.NationalReportingRequirement,
        as: "requirement",
        where: { is_active: true },
        required: true,
      },
    ],
    order: [["created_at", "ASC"]],
  });

  const assignmentByTitle = new Map();
  for (const a of activeAssignments) {
    const key = normalizeTitle(a.requirement.title);
    if (!assignmentByTitle.has(key)) {
      assignmentByTitle.set(key, a);
    }
  }

  const matched = [];
  const skipped = [];

  for (const row of excelRows) {
    const assignment = assignmentByTitle.get(row.canonicalTitle);
    if (!assignment) {
      skipped.push({ title: row.rawTitle, reason: "no_active_assignment" });
      continue;
    }
    if (!row.hasAnyValue) {
      skipped.push({ title: row.rawTitle, code: assignment.requirement.code, reason: "blank_or_dash_in_excel" });
      continue;
    }
    matched.push({ row, assignment });
  }

  if (DRY_RUN) {
    console.log(
      JSON.stringify(
        {
          dryRun: true,
          submitter: {
            user_id: submitter.user_id,
            full_name: submitter.full_name,
            email: submitter.email,
          },
          region: { region_id: region.region_id, code: region.code, name: region.name },
          activeAssignmentsCount: activeAssignments.length,
          matchedKpisCount: matched.length,
          plannedRecordsCount: matched.reduce(
            (acc, m) => acc + Object.keys(m.row.valuesByPeriod).length,
            0
          ),
          skipped,
          preview: matched.map(({ row, assignment }) => ({
            code: assignment.requirement.code,
            title: assignment.requirement.title,
            unit: assignment.requirement.expected_unit,
            periods: PERIODS.filter((p) => row.valuesByPeriod[p.label] !== undefined).map((p) => {
              const target = Number(assignment.period_targets?.[p.monthKey] ?? 0);
              const actual = row.valuesByPeriod[p.label];
              return {
                period: p.label,
                target,
                actual,
                achievementPercent: target > 0 ? round1((actual / target) * 100) : null,
              };
            }),
          })),
        },
        null,
        2
      )
    );
    await db.sequelize.close();
    return;
  }

  const periodLabels = PERIODS.map((p) => p.label);
  const now = new Date();
  let removedExisting = 0;
  let createdCount = 0;

  await db.sequelize.transaction(async (t) => {
    removedExisting = await db.NationalPublishedRecord.destroy({
      where: {
        owner_region_id: null,
        region_id: region.region_id,
        reporting_year: 2026,
        reporting_period_label: periodLabels,
      },
      force: true,
      transaction: t,
    });

    for (const { row, assignment } of matched) {
      const req = assignment.requirement;
      const annualTarget = assignment.annual_target != null ? Number(assignment.annual_target) : null;

      for (const p of PERIODS) {
        const numActual = row.valuesByPeriod[p.label];
        if (numActual === undefined) continue;

        const plannedTarget = Number(assignment.period_targets?.[p.monthKey] ?? 0);
        const achievementPercent =
          plannedTarget > 0 ? round1((numActual / plannedTarget) * 100) : null;
        const annualAchievementPercent =
          annualTarget && annualTarget > 0 ? round1((numActual / annualTarget) * 100) : null;

        const shortHex = crypto.randomBytes(3).toString("hex").toUpperCase();
        const publicationReference = `NAT-PUB-FORM-${p.year}-${p.label.replace(/\s+/g, "")}-${region.code}-${shortHex}`;

        const snapshotData = {
          region: {
            id: region.region_id,
            code: region.code,
            name: region.name,
          },
          values: {
            reportingYear: p.year,
            reportingPeriodLabel: p.label,
            reportedActual: numActual,
            plannedTarget,
            monthlyTarget: plannedTarget,
            annualTarget,
            localUnit: req.expected_unit,
            standardizedActual: numActual,
            standardizedTarget: plannedTarget,
            standardizedUnit: req.expected_unit,
            achievementPercent,
            annualAchievementPercent,
          },
          narrative: null,
          submitter: {
            userId: submitter.user_id,
            fullName: submitter.full_name,
            email: submitter.email,
            phoneNumber: submitter.phone_number || null,
          },
          requirement: {
            id: req.requirement_id,
            code: req.code,
            title: req.title,
            category: req.category,
            expectedUnit: req.expected_unit,
            unitCategory: req.unit_category || null,
          },
          submissionMethod: "form_based",
          isFederalOverride: false,
          evidenceAttachments: [],
          publicationReference,
          publicationTimestamp: now.toISOString(),
          publishedBy: submitter.user_id,
          publishedAt: now.toISOString(),
        };

        await db.NationalPublishedRecord.create(
          {
            owner_region_id: null,
            publication_reference: publicationReference,
            requirement_id: req.requirement_id,
            assignment_id: assignment.assignment_id,
            mapping_id: null,
            region_id: region.region_id,
            regional_plan_node_id: null,
            regional_plan_version_id: null,
            submission_method: "form_based",
            reporting_year: p.year,
            reporting_period_label: p.label,
            reporting_period_id: null,
            planned_target: plannedTarget,
            reported_actual: numActual,
            local_unit: req.expected_unit,
            standardized_target: plannedTarget,
            standardized_actual: numActual,
            standardized_unit: req.expected_unit,
            achievement_percent: achievementPercent,
            annual_target: annualTarget,
            annual_achievement_percent: annualAchievementPercent,
            narrative: null,
            evidence_attachments: [],
            regional_validated_by: submitter.user_id,
            regional_validated_at: now,
            published_by: submitter.user_id,
            published_at: now,
            revision_number: 1,
            superseded_by_id: null,
            status: "published",
            snapshot_data: snapshotData,
          },
          { transaction: t }
        );
        createdCount += 1;
      }
    }
  });

  console.log(
    JSON.stringify(
      {
        success: true,
        submitter: {
          user_id: submitter.user_id,
          full_name: submitter.full_name,
          email: submitter.email,
        },
        region: { region_id: region.region_id, code: region.code, name: region.name },
        activeAssignmentsCount: activeAssignments.length,
        matchedKpisCount: matched.length,
        removedExisting,
        createdCount,
        skipped,
      },
      null,
      2
    )
  );

  await db.sequelize.close();
}

run().catch(async (err) => {
  console.error("Failed to seed South Ethiopia 5-month reports:", err);
  try {
    await db.sequelize.close();
  } catch (_) {}
  process.exit(1);
});

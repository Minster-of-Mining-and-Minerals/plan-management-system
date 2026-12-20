"use strict";

/**
 * Import Oromia 4-month (Hamle - Tikimt 2019 EC) performance report
 * from backend/kpi/እስከ ጥቅምት ወር አፈጻጸም (1).xlsx under user negasaalemayehu8@gmail.com.
 *
 * Usage:
 *   node backend/scripts/import-oromia-hamle-tikimt-2019.js --dry-run
 *   node backend/scripts/import-oromia-hamle-tikimt-2019.js
 */

const path = require("path");
const XLSX = require("xlsx");
const db = require("../models");
const regionalNationalReportingService = require("../services/regionalNationalReportingService");

const EXCEL_PATH = path.resolve(__dirname, "../kpi/እስከ ጥቅምት ወር አፈጻጸም (1).xlsx");
const TARGET_EMAIL = "negasaalemayehu8@gmail.com";
const TARGET_REGION_CODE = "ET-OR";
const REPORTING_YEAR = 2019;

const MONTHS = [
  { key: "hamle", colIndex: 4, periodLabel: "Hamle (2018)", amharic: "ሀምለ" },
  { key: "nehase", colIndex: 5, periodLabel: "Nehase (2018)", amharic: "ነሀሰ" },
  { key: "meskerem", colIndex: 6, periodLabel: "Meskerem (2019)", amharic: "ምስከረም" },
  { key: "tikimt", colIndex: 8, periodLabel: "Tikimt (2019)", amharic: "ጥቅምት" },
];

// Explicit row-number -> requirement code overrides for spelling variants & duplicate titles
const ROW_NUMBER_TO_CODE = {
  "3..4.2": "NAT-0029", // ኒከል -> ኒኬል
  "3.4.3": "NAT-0030",  // ኮፕር -> ኮፐር
  "4.1.9": null,        // ሸክላ አፈር (ሜ.ኪ) - skip so 4.2.5 (በቶን) maps to NAT-0041 (ton)
  "4.2.5": "NAT-0041",  // ሸክላ አፈር (በቶን) -> NAT-0041
  "4.2.11": "NAT-0053", // ካኦሊን -> ካኦላይን
  "5.3.1.1": "NAT-0077", // ቋሚ ወንዶች -> ወንዶች
  "5.3.1.2": "NAT-0078", // ቋሚ ሴቶች -> ሴቶች
  "5.3.2.1": "NAT-0087", // ግዛዊ ወንዶች -> ወንድ
  "5.3.2.2": "NAT-0088", // ግዛዊ ሴቶች -> ሴት
  "6.2.2": "NAT-0151",   // ማዕድን ለማዉጣት የተጎዳዉን መሬት መልሶ ማልማት -> NAT-0151
};

function normText(val) {
  return String(val || "")
    .replace(/[\s\u200B-\u200D\uFEFF]+/g, " ")
    .trim();
}

function toNumberOrNull(val) {
  if (val === "" || val === null || val === undefined) return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

async function run() {
  const isDryRun = process.argv.includes("--dry-run");
  console.log(`Mode: ${isDryRun ? "DRY RUN" : "LIVE IMPORT"}`);

  // 1. Load user & region
  const user = await db.User.findOne({ where: { email: TARGET_EMAIL } });
  if (!user) {
    throw new Error(`User '${TARGET_EMAIL}' not found in database.`);
  }

  const region = await db.Region.findOne({ where: { code: TARGET_REGION_CODE } });
  if (!region) {
    throw new Error(`Region '${TARGET_REGION_CODE}' not found in database.`);
  }

  if (user.region_id !== region.region_id) {
    throw new Error(
      `User '${TARGET_EMAIL}' is assigned to region_id=${user.region_id}, expected ${region.region_id} (${region.name}).`
    );
  }

  // 2. Load Oromia active assignments
  const [assignments] = await db.sequelize.query(
    `SELECT a.assignment_id, a.requirement_id, a.annual_target, r.code, r.title, r.expected_unit
     FROM national_reporting_assignments a
     JOIN national_reporting_requirements r ON r.requirement_id = a.requirement_id
     WHERE a.region_id = :rid AND a.deleted_at IS NULL AND r.deleted_at IS NULL`,
    { replacements: { rid: region.region_id } }
  );

  const byCode = new Map(assignments.map((a) => [a.code, a]));
  const byTitle = new Map(assignments.map((a) => [normText(a.title), a]));

  // 3. Parse Excel
  const wb = XLSX.readFile(EXCEL_PATH);
  const ws = wb.Sheets["Sheet1"];
  if (!ws) throw new Error("Sheet1 not found in Excel workbook.");

  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" }).slice(3);

  const matched = [];
  const skipped = [];

  for (const row of rows) {
    const rowNum = normText(row[0]);
    const title = normText(row[1]);
    if (!title) continue;

    let assignment = null;
    if (Object.prototype.hasOwnProperty.call(ROW_NUMBER_TO_CODE, rowNum)) {
      const code = ROW_NUMBER_TO_CODE[rowNum];
      if (code === null) {
        skipped.push({ rowNum, title, reason: "Explicitly excluded duplicate/unit mismatch" });
        continue;
      }
      assignment = byCode.get(code) || null;
    } else {
      assignment = byTitle.get(title) || null;
    }

    if (!assignment) {
      skipped.push({ rowNum, title, reason: "No matching Oromia assignment" });
      continue;
    }

    const annualPlan = toNumberOrNull(row[3]);
    const monthValues = MONTHS.map((m) => ({
      ...m,
      actual: toNumberOrNull(row[m.colIndex]) ?? 0,
    }));

    matched.push({
      rowNum,
      excelTitle: title,
      assignment,
      annualPlan,
      monthValues,
    });
  }

  console.log(`Matched KPIs: ${matched.length}, Skipped Excel rows: ${skipped.length}`);

  if (isDryRun) {
    console.log("\n--- Sample Matched KPIs (first 10) ---");
    matched.slice(0, 10).forEach((m) => {
      console.log(
        `  [${m.rowNum}] ${m.assignment.code} (${m.assignment.title}) ->`,
        m.monthValues.map((mv) => `${mv.key}=${mv.actual}`).join(", ")
      );
    });
    console.log("\n--- Skipped Rows ---");
    skipped.forEach((s) => console.log(`  [${s.rowNum}] ${s.title} (${s.reason})`));
    process.exit(0);
  }

  // 4. Submit 4 monthly reports per matched KPI via submitDirectFormReport
  let submittedCount = 0;
  let errorCount = 0;

  for (const item of matched) {
    const { assignment, monthValues, rowNum, excelTitle } = item;
    const monthlyPlannedTarget =
      assignment.annual_target != null && Number.isFinite(Number(assignment.annual_target))
        ? Math.round((Number(assignment.annual_target) / 12) * 100) / 100
        : null;

    for (const mv of monthValues) {
      try {
        await regionalNationalReportingService.submitDirectFormReport(
          region.region_id,
          {
            assignmentId: assignment.assignment_id,
            requirementId: assignment.requirement_id,
            reportingYear: REPORTING_YEAR,
            reportingPeriodLabel: mv.periodLabel,
            plannedTarget: monthlyPlannedTarget,
            reportedActual: mv.actual,
            localUnit: assignment.expected_unit,
            narrative: `Imported from Oromia 2019 EC 4-month report (Row ${rowNum}: ${excelTitle}, ${mv.amharic}).`,
          },
          user.user_id,
          { isFederalOverride: true }
        );
        submittedCount++;
      } catch (err) {
        errorCount++;
        console.error(
          `[ERROR] ${assignment.code} (${mv.periodLabel}): ${err.message}`
        );
      }
    }
  }

  console.log(`\nImport finished: ${submittedCount} records submitted, ${errorCount} errors.`);
  process.exit(errorCount > 0 ? 1 : 0);
}

run().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});

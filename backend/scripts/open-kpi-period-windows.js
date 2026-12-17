"use strict";
/**
 * Open the KPI reporting window for every national-reporting assignment (all KPIs,
 * all regions) for the periods inside a date range, and record it in the
 * administration (system audit) log.
 *
 * Usage:
 *   node scripts/open-kpi-period-windows.js --from 2026-07-08 --to 2026-11-09 \
 *     --until 2027-01-08 --reason "..." [--by <user_id>] [--dry-run]
 * Default range: Hamle 1, 2018 E.C. to Tikimt 30, 2019 E.C.
 */
const { sequelize } = require("../models");
const nationalReportingService = require("../services/nationalReportingService");
const { recordSystemAuditLog, AUDIT_MODULES } = require("../services/auditLogService");

const SUPER_ADMIN_ROLE_ID = "00000000-0000-4000-8000-000000000002";

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : fallback;
}

async function resolveActor() {
  const by = arg("by");
  if (by) return by;
  const [row] = await sequelize.query(
    `SELECT u.user_id FROM users u JOIN user_roles ur ON ur.user_id = u.user_id
      WHERE ur.role_id = :rid ORDER BY u.created_at ASC LIMIT 1`,
    { replacements: { rid: SUPER_ADMIN_ROLE_ID }, type: sequelize.QueryTypes.SELECT }
  );
  if (!row) throw new Error("No Super Admin user found; pass --by <user_id>");
  return row.user_id;
}

(async () => {
  const fromDate = arg("from", "2026-07-08");
  const toDate = arg("to", "2026-11-09");
  const unlockedUntil = arg("until", "2027-01-08");
  const reason = arg(
    "reason",
    `Reporting window opened for all KPIs and regions: Hamle 2018 to Tikimt 2019 E.C. (until ${unlockedUntil})`
  );
  const dryRun = process.argv.includes("--dry-run");
  const changedBy = await resolveActor();

  const t = await sequelize.transaction();
  try {
    const result = await nationalReportingService.bulkOpenPeriodWindows(
      { fromDate, toDate, unlockedUntil, reason },
      changedBy,
      t
    );
    await recordSystemAuditLog(
      {
        module: AUDIT_MODULES.NATIONAL_REPORTING,
        action: "bulk_open_period_window",
        entityLabel: "KPI catalogue reporting windows (all KPIs, all regions)",
        summary: `Opened KPI reporting windows ${fromDate} to ${toDate} (Hamle–Tikimt) for ${result.assignments} KPI assignments, ${result.periods} periods, until ${unlockedUntil}`,
        newValues: { from_date: fromDate, to_date: toDate, unlocked_until: unlockedUntil, reason, ...result },
        changedBy,
      },
      t
    );
    console.log(JSON.stringify({ dryRun, changedBy, ...result }, null, 2));
    if (dryRun) await t.rollback();
    else await t.commit();
  } catch (e) {
    await t.rollback();
    console.error(e);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
})();

"use strict";

/**
 * Records every successful change a federal (non-company) user makes through the
 * company endpoints into system_audit_logs (module "company_support"), linked to the
 * company it touched. Mounted on the company route prefixes in app.js; runs after the
 * response so it never slows down or blocks the request.
 */

const { QueryTypes } = require("sequelize");

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

// Tables whose rows belong to a company: [table, primary key]
const COMPANY_OWNED = [
  ["companies", "company_id"],
  ["users", "user_id"],
  ["company_licenses", "license_id"],
  ["company_structures", "company_structure_id"],
  ["roles", "role_id"],
  ["permission_groups", "permission_group_id"],
  ["company_branding_settings", "company_branding_id"],
  ["company_plan_rules", "company_plan_rule_id"],
  ["company_planning_configurations", "company_planning_config_id"],
  ["company_production_assignments", "assignment_id"],
  ["company_production_reporting_assignments", "assignment_responsibility_id"],
  ["company_production_reports", "report_id"],
  ["user_sessions", "session_id"],
];

const ACTION_BY_METHOD = { POST: "create", PUT: "update", PATCH: "update", DELETE: "delete" };

function firstValue(...values) {
  for (const v of values) if (typeof v === "string" && v) return v;
  return null;
}

async function resolveCompanyId(req) {
  const direct = firstValue(
    req.body?.company_id,
    req.body?.companyId,
    req.query?.company_id,
    req.query?.companyId
  );
  if (direct) return direct;

  const ids = [...new Set((req.originalUrl.split("?")[0].match(UUID_RE) || []).map((s) => s.toLowerCase()))];
  for (const k of ["user_id", "role_id", "license_id", "company_structure_id"]) {
    if (typeof req.body?.[k] === "string") ids.push(req.body[k].toLowerCase());
  }
  if (!ids.length) return null;

  const { sequelize } = require("../models");
  const sql = COMPANY_OWNED.map(
    ([table, pk]) => `SELECT company_id::text AS company_id FROM ${table} WHERE ${pk}::text IN (:ids) AND company_id IS NOT NULL`
  ).join(" UNION ALL ");
  const rows = await sequelize.query(`${sql} LIMIT 1`, { replacements: { ids }, type: QueryTypes.SELECT });
  return rows[0] ? rows[0].company_id : null;
}

const AREAS = [
  [/^company\/roles|^roles/, "role"],
  [/^company\/plans/, "company plan settings"],
  [/^users/, "company user"],
  [/^licenses/, "license"],
  [/^license-types/, "license type"],
  [/^company-structures/, "department"],
  [/^company-?branding/, "branding"],
  [/^permission-groups/, "permission group"],
  [/^production/, "production setup"],
  [/^admin\/sessions/, "user session"],
  [/^companies/, "company"],
];

function describe(req) {
  const path = req.originalUrl.split("?")[0].replace(/^\/api\//, "");
  const area = (AREAS.find(([re]) => re.test(path)) || [null, "company data"])[1];
  if (/reset-password/.test(path)) return "Reset a company user's password";
  if (/terminate/.test(path)) return "Ended a company user session";
  if (/(toggle-status|\/status)$/.test(path)) return `Changed ${area} status`;
  const verb = { POST: "Created", PUT: "Updated", PATCH: "Updated", DELETE: "Deleted" }[req.method] || "Changed";
  return `${verb} ${area}`;
}

module.exports = function companySupportAudit(req, res, next) {
  if (!WRITE_METHODS.has(req.method)) return next();

  res.on("finish", () => {
    const user = req.user;
    if (!user || res.statusCode >= 400) return;
    if (user.company_id || user.region_id || user.purchasing_center_id) return;

    (async () => {
      const companyId = await resolveCompanyId(req);
      if (!companyId) return;
      const { recordSystemAuditLog, getClientIp } = require("../services/auditLogService");
      const bodyKeys = req.body && typeof req.body === "object" ? Object.keys(req.body).slice(0, 25) : [];
      await recordSystemAuditLog({
        module: "company_support",
        action: ACTION_BY_METHOD[req.method] || "update",
        entityId: companyId,
        summary: describe(req),
        // Field names only: values can hold passwords or personal data.
        newValues: { method: req.method, path: req.originalUrl.split("?")[0], fields: bodyKeys },
        changedBy: user.user_id,
        ipAddress: getClientIp(req),
      });
    })().catch((error) => console.error("companySupportAudit error:", error.message));
  });

  return next();
};

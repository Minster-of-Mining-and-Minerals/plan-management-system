"use strict";

const { SystemAuditLog } = require("../models");

const AUDIT_MODULES = {
  BRANDING_SETTINGS: "branding_settings",
  USERS: "users",
  ROLES: "roles",
  PLANS: "plans",
  GOVERNMENT_STRUCTURES: "government_structures",
  INTERNAL_STRUCTURES: "internal_structures",
  PERMISSION_GROUPS: "permission_groups",
  PERFORMANCE_COLOR_THRESHOLDS: "performance_color_thresholds",
  NOTIFICATIONS: "notifications",
  NOTES: "notes",
  COMPANY_SUPPORT: "company_support",
  NATIONAL_REPORTING: "national_reporting",
  COMPANY_LICENSES: "company_licenses",
  COMPANY_PRODUCTIONS: "company_productions",
  COMPANY_STRUCTURES: "company_structures",
  REGIONAL_PLANS: "regional_plans",
  REGIONAL_ISSUES: "regional_issues",
  REGIONAL_REPORTING: "regional_reporting",
  REGIONAL_STRUCTURES: "regional_structures",
  GOLD_PURCHASES: "gold_purchases",
  GOLD_REPORTS: "gold_reports",
  ASM_SELLERS: "asm_sellers",
  GCL_PRODUCERS: "gcl_producers",
  GCL_OPERATIONS: "gcl_operations",
  GCL_STRUCTURES: "gcl_structures",
  GCL_DAILY_REPORTS: "gcl_daily_reports",
};

const MODULE_LABELS = {
  branding_settings: "Branding",
  users: "Users",
  roles: "Roles",
  plans: "Plans",
  government_structures: "Government Structures",
  internal_structures: "Internal Structures",
  permission_groups: "Permission Groups",
  performance_color_thresholds: "Performance Colors",
  notifications: "Notifications",
  notes: "Notes",
  company_support: "Company Support",
  national_reporting: "National Reporting (KPI)",
  company_licenses: "Company Licenses",
  company_productions: "Company Productions",
  company_structures: "Company Departments",
  regional_plans: "Regional Plans",
  regional_issues: "Issues",
  regional_reporting: "Regional Reporting",
  regional_structures: "Departments",
  gold_purchases: "Gold Purchases",
  gold_reports: "Gold Reports",
  asm_sellers: "ASM Sellers",
  gcl_producers: "GCL Producers",
  gcl_operations: "GCL Operations",
  gcl_structures: "GCL Departments",
  gcl_daily_reports: "GCL Daily Reports",
};

function getClientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.length > 0) {
    return forwarded.split(",")[0].trim();
  }
  return req.ip || null;
}

function buildSummary({ module, action, entityLabel, previousValues, newValues }) {
  const moduleLabel = MODULE_LABELS[module] || module;
  const label = entityLabel || moduleLabel;

  if (action === "login") return `Signed in (${label})`;
  if (action === "logout") return `Signed out (${label})`;
  if (action === "create") return `Created ${label}`;
  if (action === "delete") return `Deleted ${label}`;
  if (action === "restore") return `Restored ${label} to defaults`;
  if (action === "view") return `Viewed ${label}`;
  if (action === "download_attachment") return `Downloaded attachment for ${label}`;

  if (module === AUDIT_MODULES.BRANDING_SETTINGS && newValues?.system_name_full) {
    const prevName = previousValues?.system_name_full;
    if (prevName && prevName !== newValues.system_name_full) {
      return `Branding updated: ${prevName} → ${newValues.system_name_full}`;
    }
    return "Branding settings updated";
  }

  if (module === AUDIT_MODULES.USERS && newValues?.full_name) {
    if (action === "create") return `User created: ${newValues.full_name}`;
    return `User updated: ${newValues.full_name}`;
  }

  return `${moduleLabel} ${action}`;
}

async function recordSystemAuditLog(
  {
    module,
    action,
    entityId = null,
    entityLabel = null,
    summary = null,
    previousValues = null,
    newValues = null,
    changedBy,
    ipAddress = null,
  },
  transaction = null
) {
  if (!changedBy) {
    throw new Error("changedBy is required to record an audit log");
  }

  const resolvedSummary =
    summary ||
    buildSummary({
      module,
      action,
      entityLabel,
      previousValues,
      newValues,
    });

  return SystemAuditLog.create(
    {
      module,
      action,
      entity_id: entityId,
      entity_label: entityLabel,
      summary: resolvedSummary,
      previous_values: previousValues,
      new_values: newValues,
      changed_by: changedBy,
      ip_address: ipAddress,
    },
    transaction ? { transaction } : undefined
  );
}

async function safeRecordAudit(req, payload, transaction = null) {
  try {
    const changedBy = req?.user?.user_id;
    if (!changedBy) return null;
    return await recordSystemAuditLog(
      {
        ...payload,
        changedBy,
        ipAddress: payload.ipAddress ?? getClientIp(req),
      },
      transaction
    );
  } catch (err) {
    console.warn("[WARN] Audit log failed:", err.message);
    return null;
  }
}

module.exports = {
  AUDIT_MODULES,
  MODULE_LABELS,
  getClientIp,
  buildSummary,
  recordSystemAuditLog,
  safeRecordAudit,
};

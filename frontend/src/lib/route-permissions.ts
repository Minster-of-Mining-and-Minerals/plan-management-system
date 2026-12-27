import { PermissionKey } from "./permissions";
import { canAccessRoute, type PermissionRule } from "./permission-guard";

export type { PermissionRule };

export type RoutePermissionRule = PermissionRule & {
  /** Path pattern without locale, e.g. `/plans/[id]/nodes/[nodeId]` */
  pattern: string;
};

/**
 * Route permission rules — most specific patterns first.
 * Add new protected routes here; sidebar nav should mirror the same permissions.
 */
export const ROUTE_PERMISSION_RULES: RoutePermissionRule[] = [
  // Users — create/edit (static before dynamic)
  { pattern: "/users/roles/new", allPermissions: ["ROLES:CREATE"] },
  { pattern: "/users/permission-groups/new", allPermissions: ["PERMISSION_GROUPS:CREATE"] },
  { pattern: "/users/special-permission-groups/new", allPermissions: ["SPECIAL_PERMISSION_GROUPS:CREATE"] },
  { pattern: "/users/list/[userId]", allPermissions: ["USERS:READ"] },
  { pattern: "/users/roles/[id]", allPermissions: ["ROLES:READ"] },
  { pattern: "/users/special-permission-groups/[id]", allPermissions: ["SPECIAL_PERMISSION_GROUPS:READ"] },
  { pattern: "/users/permission-groups/[id]", allPermissions: ["PERMISSION_GROUPS:READ"] },
  { pattern: "/users/list", allPermissions: ["USERS:READ"] },
  { pattern: "/users/roles", allPermissions: ["ROLES:READ"] },
  { pattern: "/users/special-permission-groups", allPermissions: ["SPECIAL_PERMISSION_GROUPS:READ"] },
  { pattern: "/users/permission-groups", allPermissions: ["PERMISSION_GROUPS:READ"] },
  { pattern: "/users/permissions", allPermissions: ["PERMISSIONS:READ"] },
  { pattern: "/users/sessions", anyPermissions: ["USER_SESSION:VIEW", "USER_SESSION:MANAGE"] },

  // Plans — nested before parent
  {
    pattern: "/plans/review/[id]/nodes/[nodeId]",
    anyPermissions: ["PLAN:VIEW_ASSIGNED_REVIEW", "PLAN:PUBLISH_FOR_REVIEW", "PLAN:COMPLETE_REVIEW", "PLAN:VIEW_REVIEW_DASHBOARD"],
  },
  {
    pattern: "/plans/review/[id]",
    anyPermissions: ["PLAN:VIEW_ASSIGNED_REVIEW", "PLAN:PUBLISH_FOR_REVIEW", "PLAN:COMPLETE_REVIEW", "PLAN:VIEW_REVIEW_DASHBOARD"],
  },
  { pattern: "/plans/review", anyPermissions: ["PLAN:VIEW_ASSIGNED_REVIEW", "PLAN:PUBLISH_FOR_REVIEW", "PLAN:COMPLETE_REVIEW", "PLAN:VIEW_REVIEW_DASHBOARD"] },
  {
    pattern: "/plans/review/[id]/details",
    anyPermissions: ["PLAN:VIEW_ASSIGNED_REVIEW", "PLAN:PUBLISH_FOR_REVIEW", "PLAN:COMPLETE_REVIEW", "PLAN:VIEW_REVIEW_DASHBOARD"],
  },
  {
    pattern: "/plans/[id]/details",
    allPermissions: ["PLANS:READ"],
  },
  {
    pattern: "/plans/[id]/documents/[documentId]",
    anyPermissions: ["PLANS:READ", "DOCUMENTS:READ"],
  },
  {
    pattern: "/plans/[id]/documents",
    anyPermissions: ["PLANS:READ", "DOCUMENTS:READ"],
  },
  {
    pattern: "/documents/[id]",
    anyPermissions: ["DOCUMENTS:READ", "DOCUMENTS:MANAGE"],
  },
  { pattern: "/documents", anyPermissions: ["DOCUMENTS:READ", "DOCUMENTS:MANAGE"] },
  {
    pattern: "/plans/[id]/nodes/[nodeId]",
    allPermissions: ["PLANS:READ"],
  },
  { pattern: "/plans/configuration", allPermissions: ["PLANS:UPDATE"] },
  { pattern: "/plans/performance-colors", allPermissions: ["PERFORMANCE_COLOR_THRESHOLDS:READ"] },
  { pattern: "/plans/rules", allPermissions: ["PLAN_RULES:READ"] },
  {
    pattern: "/plans/[id]",
    allPermissions: ["PLANS:READ"],
  },
  { pattern: "/plans", allPermissions: ["PLANS:READ"] },

  // Short-Term Plans — nested before parent
  {
    pattern: "/short-term-plan/dashboard",
    anyPermissions: [
      "SHORT_TERM_PLAN:VIEW_ALL",
      "SHORT_TERM_PLAN:VIEW_OWN",
      "SHORT_TERM_PLAN:CREATE",
      "SHORT_TERM_PLAN:EDIT",
      "SHORT_TERM_PLAN:ASSIGN",
      "SHORT_TERM_PLAN:REPORT",
      "SHORT_TERM_PLAN:MANAGE",
    ],
  },
  {
    pattern: "/short-term-plan/configurations",
    anyPermissions: [
      "SHORT_TERM_PLAN:VIEW_ALL",
      "SHORT_TERM_PLAN:VIEW_OWN",
      "SHORT_TERM_PLAN:CREATE",
      "SHORT_TERM_PLAN:EDIT",
      "SHORT_TERM_PLAN:MANAGE",
    ],
  },
  {
    pattern: "/short-term-plan/kpis/[kpiId]",
    anyPermissions: [
      "SHORT_TERM_PLAN:VIEW_ALL",
      "SHORT_TERM_PLAN:VIEW_OWN",
      "SHORT_TERM_PLAN:REPORT",
      "SHORT_TERM_PLAN:APPROVE",
      "SHORT_TERM_PLAN:VALIDATE",
      "SHORT_TERM_PLAN:CREATE",
      "SHORT_TERM_PLAN:EDIT",
      "SHORT_TERM_PLAN:ASSIGN",
      "SHORT_TERM_PLAN:MANAGE",
    ],
  },
  {
    pattern: "/short-term-plan/approvals",
    anyPermissions: [
      "SHORT_TERM_PLAN:APPROVE",
      "SHORT_TERM_PLAN:VALIDATE",
      "SHORT_TERM_PLAN:MANAGE",
    ],
  },
  {
    pattern: "/short-term-plan",
    anyPermissions: [
      "SHORT_TERM_PLAN:VIEW_ALL",
      "SHORT_TERM_PLAN:VIEW_OWN",
      "SHORT_TERM_PLAN:CREATE",
      "SHORT_TERM_PLAN:EDIT",
      "SHORT_TERM_PLAN:ASSIGN",
      "SHORT_TERM_PLAN:REPORT",
      "SHORT_TERM_PLAN:APPROVE",
      "SHORT_TERM_PLAN:VALIDATE",
      "SHORT_TERM_PLAN:MANAGE",
    ],
  },

  // Structures
  { pattern: "/government-structures/[id]", anyPermissions: ["GOVERNMENT_STRUCTURES:READ"] },
  { pattern: "/government-structures", anyPermissions: ["GOVERNMENT_STRUCTURES:READ"] },
  { pattern: "/internal-structures/[id]", anyPermissions: ["INTERNAL_STRUCTURES:READ"] },
  { pattern: "/internal-structures", anyPermissions: ["INTERNAL_STRUCTURES:READ"] },

  // Regional Administration
  { pattern: "/admin/regions/[id]", anyPermissions: ["REGIONS:READ", "REGIONS:MANAGE", "REGIONS:UPDATE"] },
  { pattern: "/admin/regions", anyPermissions: ["REGIONS:READ", "REGIONS:MANAGE"] },

  // Company Administration
  { pattern: "/admin/company-managers", anyPermissions: ["COMPANY_SUPPORT:READ", "COMPANY_SUPPORT:MANAGE"] },
  { pattern: "/admin/company-support", anyPermissions: ["COMPANY_SUPPORT:READ", "COMPANY_SUPPORT:MANAGE"] },
  { pattern: "/admin/licenses/[id]", anyPermissions: ["COMPANIES:READ", "COMPANIES:MANAGE", "COMPANY_LICENSES:READ", "COMPANY_LICENSES:MANAGE"] },
  { pattern: "/admin/licenses", anyPermissions: ["COMPANIES:READ", "COMPANIES:MANAGE", "COMPANY_LICENSES:READ", "COMPANY_LICENSES:MANAGE"] },
  { pattern: "/admin/companies/[id]", anyPermissions: ["COMPANIES:READ", "COMPANIES:MANAGE", "COMPANIES:UPDATE"] },
  { pattern: "/admin/companies/configuration", anyPermissions: ["LICENSE_TYPES:READ", "LICENSE_TYPES:MANAGE", "MINERAL_CATEGORIES:READ", "MINERAL_CATEGORIES:MANAGE", "COMPANY_LICENSES:MANAGE"] },
  { pattern: "/admin/companies", anyPermissions: ["COMPANIES:READ", "COMPANIES:MANAGE"] },

  // Purchasing Center Administration
  { pattern: "/admin/purchasing-centers/[id]", anyPermissions: ["PURCHASING_CENTERS:READ", "PURCHASING_CENTERS:MANAGE", "PURCHASING_CENTERS:UPDATE"] },
  { pattern: "/admin/purchasing-centers", anyPermissions: ["PURCHASING_CENTERS:READ", "PURCHASING_CENTERS:MANAGE"] },

  // Federal Production Management & Configuration
  { pattern: "/admin/production/dashboard", anyPermissions: ["PRODUCTION_DASHBOARD:READ", "PRODUCTION_ITEMS:READ"] },
  { pattern: "/admin/production/items", anyPermissions: ["PRODUCTION_ITEMS:READ", "PRODUCTION_ITEMS:MANAGE"] },
  { pattern: "/admin/minerals", anyPermissions: ["COMPANIES:READ", "COMPANIES:MANAGE", "COMPANY_LICENSES:READ", "COMPANY_LICENSES:MANAGE", "PRODUCTION_ITEMS:READ", "PRODUCTION_ITEMS:MANAGE"] },
  { pattern: "/admin/production/frequencies", anyPermissions: ["PRODUCTION_FREQUENCIES:READ", "PRODUCTION_FREQUENCIES:MANAGE"] },
  { pattern: "/admin/production/configuration", anyPermissions: ["PRODUCTION_FREQUENCIES:READ", "PRODUCTION_FREQUENCIES:MANAGE", "COMPANY_PRODUCTION:MANAGE"] },
  { pattern: "/admin/production/assignments", anyPermissions: ["COMPANY_PRODUCTION:READ", "COMPANY_PRODUCTION:ASSIGN", "COMPANY_PRODUCTION:MANAGE"] },
  { pattern: "/admin/production/reports", anyPermissions: ["COMPANY_PRODUCTION_REPORTS:READ", "COMPANY_PRODUCTION_REPORTS:MANAGE", "COMPANY_PRODUCTION:READ"] },
  { pattern: "/admin/production", anyPermissions: ["PRODUCTION_DASHBOARD:READ", "PRODUCTION_ITEMS:READ", "COMPANY_PRODUCTION:READ"] },

  // Gold Operations Administration
  {
    pattern: "/admin/gold-operations/purchases/[purchaseId]",
    anyPermissions: ["GOLD_PURCHASES:READ", "GOLD_PURCHASES:MANAGE", "GOLD_OVERSIGHT:READ", "GOLD_OVERSIGHT:MANAGE"],
  },
  {
    pattern: "/admin/gold-operations/purchases",
    anyPermissions: ["GOLD_PURCHASES:READ", "GOLD_PURCHASES:MANAGE", "GOLD_OVERSIGHT:READ", "GOLD_OVERSIGHT:MANAGE"],
  },
  {
    pattern: "/admin/gold-operations/reports/[centerId]",
    anyPermissions: ["GOLD_REPORTS:READ", "GOLD_REPORTS:MANAGE", "GOLD_OVERSIGHT:READ", "GOLD_OVERSIGHT:MANAGE"],
  },
  {
    pattern: "/admin/gold-operations/reports",
    anyPermissions: ["GOLD_REPORTS:READ", "GOLD_REPORTS:MANAGE", "GOLD_OVERSIGHT:READ", "GOLD_OVERSIGHT:MANAGE"],
  },
  {
    pattern: "/admin/gold-operations/asm",
    anyPermissions: ["ASM:READ", "ASM:MANAGE", "GOLD_OVERSIGHT:READ", "GOLD_OVERSIGHT:MANAGE"],
  },
  {
    pattern: "/admin/gold-operations/units",
    anyPermissions: ["GOLD_UNITS:READ", "GOLD_UNITS:MANAGE"],
  },
  {
    pattern: "/admin/gold-operations/pricing",
    anyPermissions: ["GOLD_PRICES:READ", "GOLD_PRICES:MANAGE", "GOLD_OVERSIGHT:MANAGE", "GOLD_OVERSIGHT:READ"],
  },
  {
    pattern: "/admin/gold-operations/parameters",
    anyPermissions: ["GOLD_PRICES:READ", "GOLD_PRICES:MANAGE", "GOLD_OVERSIGHT:MANAGE", "GOLD_OVERSIGHT:READ"],
  },
  {
    pattern: "/admin/gold-operations",
    anyPermissions: ["GOLD_OVERSIGHT:READ", "GOLD_OVERSIGHT:MANAGE", "PURCHASING_CENTERS:READ", "PURCHASING_CENTERS:MANAGE"],
  },

  // Issues
  { pattern: "/issues/form-config", allPermissions: ["FORM_CONFIG_CONTAINERS:READ"] },
  { pattern: "/issues/categories", allPermissions: ["ISSUE_CATEGORIES:READ"] },
  {
    pattern: "/issues/[id]",
    anyPermissions: ["ISSUES:READ", "ISSUES:READ_ALL"],
  },
  {
    pattern: "/issues",
    anyPermissions: [
      "ISSUES:READ",
      "ISSUES:READ_ALL",
      "FEDERAL_REGIONAL_ESCALATIONS:READ",
      "FEDERAL_REGIONAL_ESCALATIONS:READ_ALL",
    ],
  },

  // Settings
  { pattern: "/settings/system", allPermissions: ["SYSTEM_SETTINGS:READ"] },
  { pattern: "/settings/branding", allPermissions: ["BRANDING_SETTINGS:READ"] },
  { pattern: "/settings/audit-logs", allPermissions: ["SYSTEM_AUDIT_LOGS:READ"] },
  { pattern: "/settings/notes/new", anyPermissions: ["NOTES:CREATE", "NOTES:MANAGE"] },
  { pattern: "/settings/notes/[id]", anyPermissions: ["NOTES:VIEW", "NOTES:MANAGE"] },
  { pattern: "/settings/notes", anyPermissions: ["NOTES:VIEW", "NOTES:MANAGE"] },

  // National Reporting Framework — nested before parent
  {
    pattern: "/national-reporting/dashboard",
    anyPermissions: [
      "NATIONAL_REPORTING:READ_DASHBOARD",
      "NATIONAL_REPORTING:MANAGE",
    ],
  },
  {
    pattern: "/national-reporting/catalog",
    anyPermissions: [
      "NATIONAL_REPORTING:READ_REQUIREMENT",
      "NATIONAL_REPORTING:MANAGE",
    ],
  },
  {
    pattern: "/national-reporting/assignments",
    anyPermissions: [
      "NATIONAL_REPORTING:READ_REQUIREMENT",
      "NATIONAL_REPORTING:READ_ASSIGNMENT",
      "NATIONAL_REPORTING:MANAGE",
    ],
  },
  {
    pattern: "/national-reporting/submissions",
    anyPermissions: [
      "NATIONAL_REPORTING:READ_REQUIREMENT",
      "NATIONAL_REPORTING:READ_DASHBOARD",
      "NATIONAL_REPORTING:READ_PUBLISHED",
      "NATIONAL_REPORTING:MANAGE",
    ],
  },
  {
    pattern: "/national-reporting/configuration",
    anyPermissions: [
      "NATIONAL_REPORTING:MANAGE",
      "NATIONAL_REPORTING:READ_REQUIREMENT",
    ],
  },
  {
    pattern: "/national-reporting/indicators/[id]",
    anyPermissions: [
      "NATIONAL_REPORTING:READ_REQUIREMENT",
      "NATIONAL_REPORTING:READ_DASHBOARD",
      "NATIONAL_REPORTING:READ_ASSIGNMENT",
      "NATIONAL_REPORTING:READ_PUBLISHED",
      "NATIONAL_REPORTING:MANAGE",
    ],
  },
  {
    pattern: "/national-reporting/regions/[regionId]",
    anyPermissions: [
      "NATIONAL_REPORTING:READ_REQUIREMENT",
      "NATIONAL_REPORTING:READ_DASHBOARD",
      "NATIONAL_REPORTING:READ_ASSIGNMENT",
      "NATIONAL_REPORTING:READ_PUBLISHED",
      "NATIONAL_REPORTING:MANAGE",
    ],
  },
  {
    pattern: "/national-reporting",
    anyPermissions: [
      "NATIONAL_REPORTING:READ_REQUIREMENT",
      "NATIONAL_REPORTING:READ_DASHBOARD",
      "NATIONAL_REPORTING:MANAGE",
    ],
  },

  // Dynamic Regional Workspace (both /regions/[id] and /[id] variants)
  {
    pattern: "/regions/[id]/national-reporting",
    anyPermissions: [
      "REGIONAL_NATIONAL_REPORTING:READ_ASSIGNED",
      "REGIONAL_NATIONAL_REPORTING:MANAGE",
      "REGIONAL_PLANS:READ",
    ],
  },
  { pattern: "/regions/[id]/plans/configuration", anyPermissions: ["REGIONAL_PLANNING_CONFIG:READ", "REGIONAL_PLANNING_CONFIG:UPDATE", "REGIONAL_PLANS:MANAGE"] },
  { pattern: "/regions/[id]/plans/rules", anyPermissions: ["REGIONAL_PLAN_RULES:READ", "REGIONAL_PLAN_RULES:CREATE", "REGIONAL_PLAN_RULES:UPDATE", "REGIONAL_PLAN_RULES:DELETE"] },
  { pattern: "/regions/[id]/plans/review", anyPermissions: ["REGIONAL_PLANS:REVIEW", "REGIONAL_PLANS:READ", "REGIONAL_PLANS:MANAGE"] },
  { pattern: "/regions/[id]/plans/performance-colors", anyPermissions: ["REGIONAL_PERFORMANCE_COLORS:READ", "REGIONAL_PERFORMANCE_COLORS:CREATE", "REGIONAL_PERFORMANCE_COLORS:UPDATE", "REGIONAL_PERFORMANCE_COLORS:DELETE", "REGIONAL_PLANS:READ", "REGIONAL_PLANS:MANAGE"] },
  { pattern: "/regions/[id]/plans/dashboard", anyPermissions: ["REGIONAL_PLANS:READ", "REGIONAL_DASHBOARD:VIEW"] },
  { pattern: "/regions/[id]/plans/[versionId]/details", anyPermissions: ["REGIONAL_PLANS:READ", "REGIONAL_PLANS:MANAGE", "REGIONS:READ", "REGIONS:MANAGE"] },
  { pattern: "/regions/[id]/plans/[versionId]/nodes/[nodeId]", anyPermissions: ["REGIONAL_PLANS:READ", "REGIONAL_PLANS:MANAGE", "REGIONS:READ", "REGIONS:MANAGE"] },
  { pattern: "/regions/[id]/plans/[versionId]/hierarchy", anyPermissions: ["REGIONAL_PLANS:READ", "REGIONAL_PLANS:MANAGE"] },
  { pattern: "/regions/[id]/plans/[versionId]", anyPermissions: ["REGIONAL_PLANS:READ", "REGIONAL_PLANS:MANAGE"] },
  { pattern: "/regions/[id]/plans", anyPermissions: ["REGIONAL_PLANS:READ", "REGIONAL_PLANS:MANAGE"] },
  { pattern: "/regions/[id]/departments/[departmentId]", anyPermissions: ["REGIONAL_STRUCTURES:READ", "REGIONAL_STRUCTURES:MANAGE"] },
  { pattern: "/regions/[id]/departments", anyPermissions: ["REGIONAL_STRUCTURES:READ", "REGIONAL_STRUCTURES:MANAGE"] },
  { pattern: "/regions/[id]/users/roles/new", anyPermissions: ["REGIONAL_ROLES:CREATE", "REGIONAL_ROLES:MANAGE"] },
  { pattern: "/regions/[id]/users/roles/[roleId]", anyPermissions: ["REGIONAL_ROLES:READ", "REGIONAL_ROLES:MANAGE"] },
  { pattern: "/regions/[id]/users/roles", anyPermissions: ["REGIONAL_ROLES:READ", "REGIONAL_ROLES:MANAGE"] },
  { pattern: "/regions/[id]/users/permission-groups/new", anyPermissions: ["REGIONAL_PERMISSION_GROUPS:CREATE", "REGIONAL_PERMISSION_GROUPS:MANAGE"] },
  { pattern: "/regions/[id]/users/permission-groups/[groupId]", anyPermissions: ["REGIONAL_PERMISSION_GROUPS:READ", "REGIONAL_PERMISSION_GROUPS:MANAGE"] },
  { pattern: "/regions/[id]/users/permission-groups", anyPermissions: ["REGIONAL_PERMISSION_GROUPS:READ", "REGIONAL_PERMISSION_GROUPS:MANAGE"] },
  { pattern: "/regions/[id]/users/permissions", anyPermissions: ["REGIONAL_PERMISSIONS:READ", "REGIONAL_PERMISSIONS:MANAGE", "REGIONAL_USERS:READ", "REGIONAL_USERS:MANAGE"] },
  { pattern: "/regions/[id]/users/list/[userId]", anyPermissions: ["REGIONAL_USERS:READ", "REGIONAL_USERS:MANAGE"] },
  { pattern: "/regions/[id]/users/[userId]", anyPermissions: ["REGIONAL_USERS:READ", "REGIONAL_USERS:MANAGE"] },
  { pattern: "/regions/[id]/users/list", anyPermissions: ["REGIONAL_USERS:READ", "REGIONAL_USERS:MANAGE"] },
  { pattern: "/regions/[id]/users/sessions", anyPermissions: ["USER_SESSION:VIEW", "REGIONAL_USERS:READ", "REGIONAL_USERS:MANAGE"] },
  { pattern: "/regions/[id]/users", anyPermissions: ["REGIONAL_USERS:READ", "REGIONAL_USERS:MANAGE"] },
  { pattern: "/regions/[id]/settings/audit-logs", anyPermissions: ["REGIONAL_AUDIT_LOGS:READ", "SYSTEM_AUDIT_LOGS:READ"] },
  { pattern: "/regions/[id]/settings", anyPermissions: ["REGIONAL_BRANDING:READ", "REGIONAL_BRANDING:MANAGE"] },
  { pattern: "/regions/[id]/issues/new", anyPermissions: ["REGIONAL_ISSUES:CREATE", "REGIONAL_ISSUES:MANAGE"] },
  { pattern: "/regions/[id]/issues/[issueId]", anyPermissions: ["REGIONAL_ISSUES:READ", "REGIONAL_ISSUES:READ_ALL", "REGIONAL_ISSUES:MANAGE"] },
  { pattern: "/regions/[id]/issues", anyPermissions: ["REGIONAL_ISSUES:READ", "REGIONAL_ISSUES:READ_ALL", "REGIONAL_ISSUES:CREATE", "REGIONAL_ISSUES:VIEW_DASHBOARD", "REGIONAL_ISSUES:MANAGE"] },
  { pattern: "/regions/[id]/our-reporting/indicators/[indicatorId]", anyPermissions: ["REGIONAL_SUB_REPORTING:READ", "REGIONAL_SUB_REPORTING:MANAGE"] },
  { pattern: "/regions/[id]/our-reporting/regions/[regionId]", anyPermissions: ["REGIONAL_SUB_REPORTING:READ", "REGIONAL_SUB_REPORTING:MANAGE"] },
  { pattern: "/regions/[id]/our-reporting/dashboard", anyPermissions: ["REGIONAL_SUB_REPORTING:READ", "REGIONAL_SUB_REPORTING:MANAGE"] },
  { pattern: "/regions/[id]/our-reporting/assignments", anyPermissions: ["REGIONAL_SUB_REPORTING:READ", "REGIONAL_SUB_REPORTING:MANAGE"] },
  { pattern: "/regions/[id]/our-reporting/submissions", anyPermissions: ["REGIONAL_SUB_REPORTING:READ", "REGIONAL_SUB_REPORTING:MANAGE"] },
  { pattern: "/regions/[id]/our-reporting/configuration", anyPermissions: ["REGIONAL_SUB_REPORTING:READ", "REGIONAL_SUB_REPORTING:MANAGE"] },
  { pattern: "/regions/[id]/our-reporting", anyPermissions: ["REGIONAL_SUB_REPORTING:READ", "REGIONAL_SUB_REPORTING:MANAGE"] },
  { pattern: "/regions/[id]/external-structure/[unitId]", anyPermissions: ["REGIONAL_EXTERNAL_STRUCTURE:READ", "REGIONAL_EXTERNAL_STRUCTURE:MANAGE"] },
  { pattern: "/regions/[id]/external-structure", anyPermissions: ["REGIONAL_EXTERNAL_STRUCTURE:READ", "REGIONAL_EXTERNAL_STRUCTURE:MANAGE"] },
  { pattern: "/regions/[id]", anyPermissions: ["REGIONAL_DASHBOARD:VIEW"] },

  { pattern: "/[id]/issues/new", anyPermissions: ["REGIONAL_ISSUES:CREATE", "REGIONAL_ISSUES:MANAGE"] },
  { pattern: "/[id]/issues/[issueId]", anyPermissions: ["REGIONAL_ISSUES:READ", "REGIONAL_ISSUES:READ_ALL", "REGIONAL_ISSUES:MANAGE"] },
  { pattern: "/[id]/national-reporting/[assignmentId]", anyPermissions: ["REGIONAL_NATIONAL_REPORTING:READ_ASSIGNED", "REGIONAL_NATIONAL_REPORTING:MANAGE", "REGIONAL_PLANS:READ"] },
  { pattern: "/[id]/issues", anyPermissions: ["REGIONAL_ISSUES:READ", "REGIONAL_ISSUES:READ_ALL", "REGIONAL_ISSUES:CREATE", "REGIONAL_ISSUES:VIEW_DASHBOARD", "REGIONAL_ISSUES:MANAGE"] },
  { pattern: "/[id]/national-reporting", anyPermissions: ["REGIONAL_NATIONAL_REPORTING:READ_ASSIGNED", "REGIONAL_NATIONAL_REPORTING:MANAGE", "REGIONAL_PLANS:READ"] },
  { pattern: "/[id]/plans/configuration", anyPermissions: ["REGIONAL_PLANNING_CONFIG:READ", "REGIONAL_PLANNING_CONFIG:UPDATE", "REGIONAL_PLANS:MANAGE"] },
  { pattern: "/[id]/plans/rules", anyPermissions: ["REGIONAL_PLAN_RULES:READ", "REGIONAL_PLAN_RULES:CREATE", "REGIONAL_PLAN_RULES:UPDATE", "REGIONAL_PLAN_RULES:DELETE"] },
  { pattern: "/[id]/plans/review", anyPermissions: ["REGIONAL_PLANS:REVIEW", "REGIONAL_PLANS:READ", "REGIONAL_PLANS:MANAGE"] },
  { pattern: "/[id]/plans/performance-colors", anyPermissions: ["REGIONAL_PERFORMANCE_COLORS:READ", "REGIONAL_PERFORMANCE_COLORS:CREATE", "REGIONAL_PERFORMANCE_COLORS:UPDATE", "REGIONAL_PERFORMANCE_COLORS:DELETE", "REGIONAL_PLANS:READ", "REGIONAL_PLANS:MANAGE"] },
  { pattern: "/[id]/plans/dashboard", anyPermissions: ["REGIONAL_PLANS:READ", "REGIONAL_DASHBOARD:VIEW"] },
  { pattern: "/[id]/plans/[versionId]/details", anyPermissions: ["REGIONAL_PLANS:READ", "REGIONAL_PLANS:MANAGE", "REGIONS:READ", "REGIONS:MANAGE"] },
  { pattern: "/[id]/plans/[versionId]/nodes/[nodeId]", anyPermissions: ["REGIONAL_PLANS:READ", "REGIONAL_PLANS:MANAGE", "REGIONS:READ", "REGIONS:MANAGE"] },
  { pattern: "/[id]/plans/[versionId]/hierarchy", anyPermissions: ["REGIONAL_PLANS:READ", "REGIONAL_PLANS:MANAGE"] },
  { pattern: "/[id]/plans/[versionId]", anyPermissions: ["REGIONAL_PLANS:READ", "REGIONAL_PLANS:MANAGE"] },
  { pattern: "/[id]/plans", anyPermissions: ["REGIONAL_PLANS:READ", "REGIONAL_PLANS:MANAGE"] },
  { pattern: "/[id]/departments/[departmentId]", anyPermissions: ["REGIONAL_STRUCTURES:READ", "REGIONAL_STRUCTURES:MANAGE"] },
  { pattern: "/[id]/departments", anyPermissions: ["REGIONAL_STRUCTURES:READ", "REGIONAL_STRUCTURES:MANAGE"] },
  { pattern: "/[id]/users/roles/new", anyPermissions: ["REGIONAL_ROLES:CREATE", "REGIONAL_ROLES:MANAGE"] },
  { pattern: "/[id]/users/roles/[roleId]", anyPermissions: ["REGIONAL_ROLES:READ", "REGIONAL_ROLES:MANAGE"] },
  { pattern: "/[id]/users/roles", anyPermissions: ["REGIONAL_ROLES:READ", "REGIONAL_ROLES:MANAGE"] },
  { pattern: "/[id]/users/permission-groups/new", anyPermissions: ["REGIONAL_PERMISSION_GROUPS:CREATE", "REGIONAL_PERMISSION_GROUPS:MANAGE"] },
  { pattern: "/[id]/users/permission-groups/[groupId]", anyPermissions: ["REGIONAL_PERMISSION_GROUPS:READ", "REGIONAL_PERMISSION_GROUPS:MANAGE"] },
  { pattern: "/[id]/users/permission-groups", anyPermissions: ["REGIONAL_PERMISSION_GROUPS:READ", "REGIONAL_PERMISSION_GROUPS:MANAGE"] },
  { pattern: "/[id]/users/permissions", anyPermissions: ["REGIONAL_PERMISSIONS:READ", "REGIONAL_PERMISSIONS:MANAGE", "REGIONAL_USERS:READ", "REGIONAL_USERS:MANAGE"] },
  { pattern: "/[id]/users/list/[userId]", anyPermissions: ["REGIONAL_USERS:READ", "REGIONAL_USERS:MANAGE"] },
  { pattern: "/[id]/users/[userId]", anyPermissions: ["REGIONAL_USERS:READ", "REGIONAL_USERS:MANAGE"] },
  { pattern: "/[id]/users/list", anyPermissions: ["REGIONAL_USERS:READ", "REGIONAL_USERS:MANAGE"] },
  { pattern: "/[id]/users/sessions", anyPermissions: ["USER_SESSION:VIEW", "REGIONAL_USERS:READ", "REGIONAL_USERS:MANAGE"] },
  { pattern: "/[id]/users", anyPermissions: ["REGIONAL_USERS:READ", "REGIONAL_USERS:MANAGE"] },
  { pattern: "/[id]/settings/audit-logs", anyPermissions: ["REGIONAL_AUDIT_LOGS:READ", "SYSTEM_AUDIT_LOGS:READ"] },
  { pattern: "/[id]/settings", anyPermissions: ["REGIONAL_BRANDING:READ", "REGIONAL_BRANDING:MANAGE"] },
  { pattern: "/[id]/our-reporting/indicators/[indicatorId]", anyPermissions: ["REGIONAL_SUB_REPORTING:READ", "REGIONAL_SUB_REPORTING:MANAGE"] },
  { pattern: "/[id]/our-reporting/regions/[regionId]", anyPermissions: ["REGIONAL_SUB_REPORTING:READ", "REGIONAL_SUB_REPORTING:MANAGE"] },
  { pattern: "/[id]/our-reporting/dashboard", anyPermissions: ["REGIONAL_SUB_REPORTING:READ", "REGIONAL_SUB_REPORTING:MANAGE"] },
  { pattern: "/[id]/our-reporting/assignments", anyPermissions: ["REGIONAL_SUB_REPORTING:READ", "REGIONAL_SUB_REPORTING:MANAGE"] },
  { pattern: "/[id]/our-reporting/submissions", anyPermissions: ["REGIONAL_SUB_REPORTING:READ", "REGIONAL_SUB_REPORTING:MANAGE"] },
  { pattern: "/[id]/our-reporting/configuration", anyPermissions: ["REGIONAL_SUB_REPORTING:READ", "REGIONAL_SUB_REPORTING:MANAGE"] },
  { pattern: "/[id]/our-reporting", anyPermissions: ["REGIONAL_SUB_REPORTING:READ", "REGIONAL_SUB_REPORTING:MANAGE"] },
  { pattern: "/[id]/external-structure/[unitId]", anyPermissions: ["REGIONAL_EXTERNAL_STRUCTURE:READ", "REGIONAL_EXTERNAL_STRUCTURE:MANAGE"] },
  { pattern: "/[id]/external-structure", anyPermissions: ["REGIONAL_EXTERNAL_STRUCTURE:READ", "REGIONAL_EXTERNAL_STRUCTURE:MANAGE"] },
  { pattern: "/[id]", anyPermissions: ["REGIONAL_DASHBOARD:VIEW"] },

  // Regional Workspace fallback aliases
  { pattern: "/regional/national-reporting", anyPermissions: ["REGIONAL_NATIONAL_REPORTING:READ_ASSIGNED", "REGIONAL_NATIONAL_REPORTING:MANAGE", "REGIONAL_PLANS:READ"] },
  { pattern: "/regional/plans/configuration", anyPermissions: ["REGIONAL_PLANNING_CONFIG:READ", "REGIONAL_PLANNING_CONFIG:UPDATE", "REGIONAL_PLANS:MANAGE"] },
  { pattern: "/regional/plans/rules", anyPermissions: ["REGIONAL_PLAN_RULES:READ", "REGIONAL_PLAN_RULES:CREATE", "REGIONAL_PLAN_RULES:UPDATE", "REGIONAL_PLAN_RULES:DELETE"] },
  { pattern: "/regional/plans/review", anyPermissions: ["REGIONAL_PLANS:REVIEW", "REGIONAL_PLANS:READ", "REGIONAL_PLANS:MANAGE"] },
  { pattern: "/regional/plans/performance-colors", anyPermissions: ["REGIONAL_PERFORMANCE_COLORS:READ", "REGIONAL_PERFORMANCE_COLORS:CREATE", "REGIONAL_PERFORMANCE_COLORS:UPDATE", "REGIONAL_PERFORMANCE_COLORS:DELETE", "REGIONAL_PLANS:READ", "REGIONAL_PLANS:MANAGE"] },
  { pattern: "/regional/plans/dashboard", anyPermissions: ["REGIONAL_PLANS:READ", "REGIONAL_DASHBOARD:VIEW"] },
  { pattern: "/regional/plans/[versionId]/details", anyPermissions: ["REGIONAL_PLANS:READ", "REGIONAL_PLANS:MANAGE", "REGIONS:READ", "REGIONS:MANAGE"] },
  { pattern: "/regional/plans/[versionId]/nodes/[nodeId]", anyPermissions: ["REGIONAL_PLANS:READ", "REGIONAL_PLANS:MANAGE", "REGIONS:READ", "REGIONS:MANAGE"] },
  { pattern: "/regional/plans/[versionId]/hierarchy", anyPermissions: ["REGIONAL_PLANS:READ", "REGIONAL_PLANS:MANAGE"] },
  { pattern: "/regional/plans/[versionId]", anyPermissions: ["REGIONAL_PLANS:READ", "REGIONAL_PLANS:MANAGE"] },
  { pattern: "/regional/plans", anyPermissions: ["REGIONAL_PLANS:READ", "REGIONAL_PLANS:MANAGE"] },
  { pattern: "/regional/dashboard", anyPermissions: ["REGIONAL_DASHBOARD:VIEW"] },
  { pattern: "/regional/departments/[departmentId]", anyPermissions: ["REGIONAL_STRUCTURES:READ", "REGIONAL_STRUCTURES:MANAGE"] },
  { pattern: "/regional/departments", anyPermissions: ["REGIONAL_STRUCTURES:READ", "REGIONAL_STRUCTURES:MANAGE"] },
  { pattern: "/regional/users/roles/new", anyPermissions: ["REGIONAL_ROLES:CREATE", "REGIONAL_ROLES:MANAGE"] },
  { pattern: "/regional/users/roles/[roleId]", anyPermissions: ["REGIONAL_ROLES:READ", "REGIONAL_ROLES:MANAGE"] },
  { pattern: "/regional/users/roles", anyPermissions: ["REGIONAL_ROLES:READ", "REGIONAL_ROLES:MANAGE"] },
  { pattern: "/regional/users/permission-groups/new", anyPermissions: ["REGIONAL_PERMISSION_GROUPS:CREATE", "REGIONAL_PERMISSION_GROUPS:MANAGE"] },
  { pattern: "/regional/users/permission-groups/[groupId]", anyPermissions: ["REGIONAL_PERMISSION_GROUPS:READ", "REGIONAL_PERMISSION_GROUPS:MANAGE"] },
  { pattern: "/regional/users/permission-groups", anyPermissions: ["REGIONAL_PERMISSION_GROUPS:READ", "REGIONAL_PERMISSION_GROUPS:MANAGE"] },
  { pattern: "/regional/users/permissions", anyPermissions: ["REGIONAL_PERMISSIONS:READ", "REGIONAL_PERMISSIONS:MANAGE", "REGIONAL_USERS:READ", "REGIONAL_USERS:MANAGE"] },
  { pattern: "/regional/users/list/[userId]", anyPermissions: ["REGIONAL_USERS:READ", "REGIONAL_USERS:MANAGE"] },
  { pattern: "/regional/users/[userId]", anyPermissions: ["REGIONAL_USERS:READ", "REGIONAL_USERS:MANAGE"] },
  { pattern: "/regional/users/list", anyPermissions: ["REGIONAL_USERS:READ", "REGIONAL_USERS:MANAGE"] },
  { pattern: "/regional/users/sessions", anyPermissions: ["USER_SESSION:VIEW", "REGIONAL_USERS:READ", "REGIONAL_USERS:MANAGE"] },
  { pattern: "/regional/users", anyPermissions: ["REGIONAL_USERS:READ", "REGIONAL_USERS:MANAGE"] },
  { pattern: "/regional/settings/audit-logs", anyPermissions: ["REGIONAL_AUDIT_LOGS:READ", "SYSTEM_AUDIT_LOGS:READ"] },
  { pattern: "/regional/settings", anyPermissions: ["REGIONAL_BRANDING:READ", "REGIONAL_BRANDING:MANAGE"] },
  { pattern: "/regional/issues/new", anyPermissions: ["REGIONAL_ISSUES:CREATE", "REGIONAL_ISSUES:MANAGE"] },
  { pattern: "/regional/issues/[issueId]", anyPermissions: ["REGIONAL_ISSUES:READ", "REGIONAL_ISSUES:READ_ALL", "REGIONAL_ISSUES:MANAGE"] },
  { pattern: "/regional/issues", anyPermissions: ["REGIONAL_ISSUES:READ", "REGIONAL_ISSUES:READ_ALL", "REGIONAL_ISSUES:CREATE", "REGIONAL_ISSUES:VIEW_DASHBOARD", "REGIONAL_ISSUES:MANAGE"] },
  { pattern: "/regional", anyPermissions: ["REGIONAL_DASHBOARD:VIEW", "REGIONAL_STRUCTURES:READ", "REGIONAL_USERS:READ", "REGIONAL_BRANDING:READ"] },

  // Dynamic GCL Producer Workspace
  { pattern: "/gcl-producers/[id]/reporting/plans/[planId]/assignments/[assignmentId]", anyPermissions: ["GCL_DAILY_REPORTS:READ", "GCL_DAILY_REPORTS:CREATE", "GCL_ASSIGNMENTS:READ", "GCL_DASHBOARD:VIEW"] },
  { pattern: "/gcl-producers/[id]/reporting/plans/[planId]", anyPermissions: ["GCL_DAILY_REPORTS:READ", "GCL_DAILY_REPORTS:CREATE", "GCL_ASSIGNMENTS:READ", "GCL_DASHBOARD:VIEW"] },
  { pattern: "/gcl-producers/[id]/reporting", anyPermissions: ["GCL_DAILY_REPORTS:READ", "GCL_DAILY_REPORTS:CREATE", "GCL_ASSIGNMENTS:READ", "GCL_DASHBOARD:VIEW"] },
  { pattern: "/gcl-producers/[id]/departments/[departmentId]", anyPermissions: ["GCL_STRUCTURES:READ", "GCL_STRUCTURES:MANAGE"] },
  { pattern: "/gcl-producers/[id]/departments", anyPermissions: ["GCL_STRUCTURES:READ", "GCL_STRUCTURES:MANAGE"] },
  { pattern: "/gcl-producers/[id]/users/roles/new", anyPermissions: ["GCL_ROLES:CREATE", "GCL_ROLES:MANAGE"] },
  { pattern: "/gcl-producers/[id]/users/roles/[roleId]", anyPermissions: ["GCL_ROLES:READ", "GCL_ROLES:MANAGE"] },
  { pattern: "/gcl-producers/[id]/users/roles", anyPermissions: ["GCL_ROLES:READ", "GCL_ROLES:MANAGE"] },
  { pattern: "/gcl-producers/[id]/users/permission-groups/new", anyPermissions: ["GCL_PERMISSION_GROUPS:CREATE", "GCL_PERMISSION_GROUPS:MANAGE"] },
  { pattern: "/gcl-producers/[id]/users/permission-groups/[groupId]", anyPermissions: ["GCL_PERMISSION_GROUPS:READ", "GCL_PERMISSION_GROUPS:MANAGE"] },
  { pattern: "/gcl-producers/[id]/users/permission-groups", anyPermissions: ["GCL_PERMISSION_GROUPS:READ", "GCL_PERMISSION_GROUPS:MANAGE"] },
  { pattern: "/gcl-producers/[id]/users/permissions", anyPermissions: ["GCL_PERMISSIONS:READ", "GCL_PERMISSIONS:MANAGE", "GCL_USERS:READ", "GCL_USERS:MANAGE"] },
  { pattern: "/gcl-producers/[id]/users/list", anyPermissions: ["GCL_USERS:READ", "GCL_USERS:MANAGE"] },
  { pattern: "/gcl-producers/[id]/users/sessions", anyPermissions: ["USER_SESSION:VIEW", "GCL_USERS:READ", "GCL_USERS:MANAGE"] },
  { pattern: "/gcl-producers/[id]/users", anyPermissions: ["GCL_USERS:READ", "GCL_USERS:MANAGE"] },
  { pattern: "/gcl-producers/[id]/settings/audit-logs", anyPermissions: ["GCL_AUDIT_LOGS:READ", "SYSTEM_AUDIT_LOGS:READ"] },
  { pattern: "/gcl-producers/[id]/settings", anyPermissions: ["GCL_BRANDING:READ", "GCL_BRANDING:MANAGE"] },
  { pattern: "/gcl-producers/[id]", anyPermissions: ["GCL_DASHBOARD:VIEW"] },

  // Private Admin GCL Operations
  { pattern: "/admin/gcl-operations/configuration", anyPermissions: ["GCL_CATEGORIES:READ", "GCL_CATEGORIES:MANAGE", "GCL_FREQUENCIES:READ", "GCL_FREQUENCIES:MANAGE", "GCL_OPERATIONS:MANAGE"] },
  { pattern: "/admin/gcl-operations/categories", anyPermissions: ["GCL_CATEGORIES:READ", "GCL_CATEGORIES:MANAGE", "GCL_OPERATIONS:MANAGE"] },
  { pattern: "/admin/gcl-operations/frequencies", anyPermissions: ["GCL_FREQUENCIES:READ", "GCL_FREQUENCIES:MANAGE", "GCL_OPERATIONS:MANAGE"] },
  { pattern: "/admin/gcl-operations/reporting-plans/[planId]", anyPermissions: ["GCL_REPORTING_PLANS:READ", "GCL_REPORTING_PLANS:MANAGE", "GCL_OPERATIONS:MANAGE"] },
  { pattern: "/admin/gcl-operations/reporting-plans", anyPermissions: ["GCL_REPORTING_PLANS:READ", "GCL_REPORTING_PLANS:MANAGE", "GCL_OPERATIONS:MANAGE"] },
  { pattern: "/admin/gcl-operations/items", anyPermissions: ["GCL_PRODUCTION_ITEMS:READ", "GCL_PRODUCTION_ITEMS:MANAGE", "GCL_OPERATIONS:MANAGE"] },
  { pattern: "/admin/gcl-operations/producers/[id]", anyPermissions: ["GCL_PRODUCERS:READ", "GCL_PRODUCERS:MANAGE", "GCL_OPERATIONS:MANAGE"] },
  { pattern: "/admin/gcl-operations/producers", anyPermissions: ["GCL_PRODUCERS:READ", "GCL_PRODUCERS:MANAGE", "GCL_OPERATIONS:MANAGE"] },
  { pattern: "/admin/gcl-operations/reports", anyPermissions: ["GCL_DAILY_REPORTS:READ", "GCL_DAILY_REPORTS:MANAGE", "GCL_OPERATIONS:READ"] },
  { pattern: "/admin/gcl-operations", anyPermissions: ["GCL_OPERATIONS:READ", "GCL_OPERATIONS:MANAGE"] },

  // Dynamic Company Workspace
  { pattern: "/companies/[id]/licenses/[licenseId]", anyPermissions: ["COMPANY_PRODUCTION:READ", "COMPANY_DASHBOARD:VIEW"] },
  { pattern: "/companies/[id]/licenses", anyPermissions: ["COMPANY_PRODUCTION:READ", "COMPANY_DASHBOARD:VIEW"] },
  { pattern: "/companies/[id]/productions/[assignmentId]", anyPermissions: ["COMPANY_PRODUCTION:READ", "COMPANY_PRODUCTION_REPORTS:READ", "COMPANY_DASHBOARD:VIEW"] },
  { pattern: "/companies/[id]/productions", anyPermissions: ["COMPANY_PRODUCTION:READ", "COMPANY_PRODUCTION_REPORTS:READ", "COMPANY_DASHBOARD:VIEW"] },
  { pattern: "/companies/[id]/production/submit", anyPermissions: ["COMPANY_PRODUCTION_REPORTS:CREATE", "COMPANY_PRODUCTION_REPORTS:UPDATE", "COMPANY_PRODUCTION_REPORTS:MANAGE"] },
  { pattern: "/companies/[id]/production/reports", anyPermissions: ["COMPANY_PRODUCTION_REPORTS:READ", "COMPANY_PRODUCTION_REPORTS:MANAGE"] },
  { pattern: "/companies/[id]/production", anyPermissions: ["COMPANY_PRODUCTION:READ", "COMPANY_PRODUCTION_REPORTS:READ", "COMPANY_DASHBOARD:VIEW"] },
  { pattern: "/companies/[id]/departments/[departmentId]", anyPermissions: ["COMPANY_STRUCTURES:READ", "COMPANY_STRUCTURES:MANAGE"] },
  { pattern: "/companies/[id]/departments", anyPermissions: ["COMPANY_STRUCTURES:READ", "COMPANY_STRUCTURES:MANAGE"] },
  { pattern: "/companies/[id]/users/roles/new", anyPermissions: ["COMPANY_ROLES:CREATE", "COMPANY_ROLES:MANAGE"] },
  { pattern: "/companies/[id]/users/roles/[roleId]", anyPermissions: ["COMPANY_ROLES:READ", "COMPANY_ROLES:MANAGE"] },
  { pattern: "/companies/[id]/users/roles", anyPermissions: ["COMPANY_ROLES:READ", "COMPANY_ROLES:MANAGE"] },
  { pattern: "/companies/[id]/users/permission-groups/new", anyPermissions: ["COMPANY_PERMISSION_GROUPS:CREATE", "COMPANY_PERMISSION_GROUPS:MANAGE"] },
  { pattern: "/companies/[id]/users/permission-groups/[groupId]", anyPermissions: ["COMPANY_PERMISSION_GROUPS:READ", "COMPANY_PERMISSION_GROUPS:MANAGE"] },
  { pattern: "/companies/[id]/users/permission-groups", anyPermissions: ["COMPANY_PERMISSION_GROUPS:READ", "COMPANY_PERMISSION_GROUPS:MANAGE"] },
  { pattern: "/companies/[id]/users/permissions", anyPermissions: ["COMPANY_PERMISSIONS:READ", "COMPANY_PERMISSIONS:MANAGE", "COMPANY_USERS:READ", "COMPANY_USERS:MANAGE"] },
  { pattern: "/companies/[id]/users/list", anyPermissions: ["COMPANY_USERS:READ", "COMPANY_USERS:MANAGE"] },
  { pattern: "/companies/[id]/users/sessions", anyPermissions: ["USER_SESSION:VIEW", "COMPANY_USERS:READ", "COMPANY_USERS:MANAGE"] },
  { pattern: "/companies/[id]/users", anyPermissions: ["COMPANY_USERS:READ", "COMPANY_USERS:MANAGE"] },
  { pattern: "/companies/[id]/settings/audit-logs", anyPermissions: ["COMPANY_AUDIT_LOGS:READ", "SYSTEM_AUDIT_LOGS:READ"] },
  { pattern: "/companies/[id]/settings", anyPermissions: ["COMPANY_BRANDING:READ", "COMPANY_BRANDING:MANAGE"] },
  { pattern: "/companies/[id]", anyPermissions: ["COMPANY_DASHBOARD:VIEW"] },

  // Company Workspace fallback aliases
  { pattern: "/company/licenses/[licenseId]", anyPermissions: ["COMPANY_PRODUCTION:READ", "COMPANY_DASHBOARD:VIEW"] },
  { pattern: "/company/licenses", anyPermissions: ["COMPANY_PRODUCTION:READ", "COMPANY_DASHBOARD:VIEW"] },
  { pattern: "/company/productions/[assignmentId]", anyPermissions: ["COMPANY_PRODUCTION:READ", "COMPANY_PRODUCTION_REPORTS:READ", "COMPANY_DASHBOARD:VIEW"] },
  { pattern: "/company/productions", anyPermissions: ["COMPANY_PRODUCTION:READ", "COMPANY_PRODUCTION_REPORTS:READ", "COMPANY_DASHBOARD:VIEW"] },
  { pattern: "/company/production/submit", anyPermissions: ["COMPANY_PRODUCTION_REPORTS:CREATE", "COMPANY_PRODUCTION_REPORTS:UPDATE", "COMPANY_PRODUCTION_REPORTS:MANAGE"] },
  { pattern: "/company/production/reports", anyPermissions: ["COMPANY_PRODUCTION_REPORTS:READ", "COMPANY_PRODUCTION_REPORTS:MANAGE"] },
  { pattern: "/company/production", anyPermissions: ["COMPANY_PRODUCTION:READ", "COMPANY_PRODUCTION_REPORTS:READ", "COMPANY_DASHBOARD:VIEW"] },
  { pattern: "/company/dashboard", anyPermissions: ["COMPANY_DASHBOARD:VIEW"] },
  { pattern: "/company/departments/[departmentId]", anyPermissions: ["COMPANY_STRUCTURES:READ", "COMPANY_STRUCTURES:MANAGE"] },
  { pattern: "/company/departments", anyPermissions: ["COMPANY_STRUCTURES:READ", "COMPANY_STRUCTURES:MANAGE"] },
  { pattern: "/company/users/sessions", anyPermissions: ["USER_SESSION:VIEW", "COMPANY_USERS:READ", "COMPANY_USERS:MANAGE"] },
  { pattern: "/company/users", anyPermissions: ["COMPANY_USERS:READ", "COMPANY_USERS:MANAGE"] },
  { pattern: "/company/settings/audit-logs", anyPermissions: ["COMPANY_AUDIT_LOGS:READ", "SYSTEM_AUDIT_LOGS:READ"] },
  { pattern: "/company/settings", anyPermissions: ["COMPANY_BRANDING:READ", "COMPANY_BRANDING:MANAGE"] },
  { pattern: "/company", anyPermissions: ["COMPANY_DASHBOARD:VIEW"] },

  // Dynamic Purchasing Center Workspace (strictly NO departments!)
  { pattern: "/purchasing-centers/[id]/purchases/new", anyPermissions: ["GOLD_PURCHASES:CREATE", "GOLD_PURCHASES:MANAGE"] },
  { pattern: "/purchasing-centers/[id]/purchases/[purchaseId]", anyPermissions: ["GOLD_PURCHASES:READ", "GOLD_PURCHASES:MANAGE", "GOLD_OVERSIGHT:READ"] },
  { pattern: "/purchasing-centers/[id]/purchases", anyPermissions: ["GOLD_PURCHASES:READ", "GOLD_PURCHASES:MANAGE"] },
  { pattern: "/purchasing-centers/[id]/reports/daily", anyPermissions: ["GOLD_REPORTS:READ", "GOLD_REPORTS:GENERATE", "GOLD_REPORTS:SUBMIT", "GOLD_REPORTS:MANAGE"] },
  { pattern: "/purchasing-centers/[id]/reports", anyPermissions: ["GOLD_REPORTS:READ", "GOLD_REPORTS:MANAGE"] },
  { pattern: "/purchasing-centers/[id]/sellers/asm", anyPermissions: ["ASM:READ", "ASM:CREATE", "ASM:MANAGE"] },
  { pattern: "/purchasing-centers/[id]/sellers", anyPermissions: ["ASM:READ", "ASM:MANAGE"] },
  { pattern: "/purchasing-centers/[id]/users/roles/new", anyPermissions: ["PURCHASING_CENTER_ROLES:CREATE", "PURCHASING_CENTER_ROLES:MANAGE"] },
  { pattern: "/purchasing-centers/[id]/users/roles/[roleId]", anyPermissions: ["PURCHASING_CENTER_ROLES:READ", "PURCHASING_CENTER_ROLES:MANAGE"] },
  { pattern: "/purchasing-centers/[id]/users/roles", anyPermissions: ["PURCHASING_CENTER_ROLES:READ", "PURCHASING_CENTER_ROLES:MANAGE"] },
  { pattern: "/purchasing-centers/[id]/users/permission-groups/new", anyPermissions: ["PURCHASING_CENTER_PERMISSION_GROUPS:CREATE", "PURCHASING_CENTER_PERMISSION_GROUPS:MANAGE"] },
  { pattern: "/purchasing-centers/[id]/users/permission-groups/[groupId]", anyPermissions: ["PURCHASING_CENTER_PERMISSION_GROUPS:READ", "PURCHASING_CENTER_PERMISSION_GROUPS:MANAGE"] },
  { pattern: "/purchasing-centers/[id]/users/permission-groups", anyPermissions: ["PURCHASING_CENTER_PERMISSION_GROUPS:READ", "PURCHASING_CENTER_PERMISSION_GROUPS:MANAGE"] },
  { pattern: "/purchasing-centers/[id]/users/permissions", anyPermissions: ["PURCHASING_CENTER_PERMISSIONS:READ", "PURCHASING_CENTER_PERMISSIONS:MANAGE", "PURCHASING_CENTER_USERS:READ", "PURCHASING_CENTER_USERS:MANAGE"] },
  { pattern: "/purchasing-centers/[id]/users/list", anyPermissions: ["PURCHASING_CENTER_USERS:READ", "PURCHASING_CENTER_USERS:MANAGE"] },
  { pattern: "/purchasing-centers/[id]/users/sessions", anyPermissions: ["USER_SESSION:VIEW", "PURCHASING_CENTER_USERS:READ", "PURCHASING_CENTER_USERS:MANAGE"] },
  { pattern: "/purchasing-centers/[id]/users", anyPermissions: ["PURCHASING_CENTER_USERS:READ", "PURCHASING_CENTER_USERS:MANAGE"] },
  { pattern: "/purchasing-centers/[id]/settings/audit-logs", anyPermissions: ["PURCHASING_CENTER_AUDIT_LOGS:READ", "SYSTEM_AUDIT_LOGS:READ"] },
  { pattern: "/purchasing-centers/[id]/settings", anyPermissions: ["PURCHASING_CENTER_BRANDING:READ", "PURCHASING_CENTER_BRANDING:MANAGE"] },
  { pattern: "/purchasing-centers/[id]", anyPermissions: ["PURCHASING_CENTER_DASHBOARD:VIEW"] },

  // Purchasing Center Workspace fallback aliases
  { pattern: "/purchasing-center/purchases/new", anyPermissions: ["GOLD_PURCHASES:CREATE", "GOLD_PURCHASES:MANAGE"] },
  { pattern: "/purchasing-center/purchases/[purchaseId]", anyPermissions: ["GOLD_PURCHASES:READ", "GOLD_PURCHASES:MANAGE", "GOLD_OVERSIGHT:READ"] },
  { pattern: "/purchasing-center/purchases", anyPermissions: ["GOLD_PURCHASES:READ", "GOLD_PURCHASES:MANAGE"] },
  { pattern: "/purchasing-center/reports/daily", anyPermissions: ["GOLD_REPORTS:READ", "GOLD_REPORTS:GENERATE", "GOLD_REPORTS:SUBMIT", "GOLD_REPORTS:MANAGE"] },
  { pattern: "/purchasing-center/reports", anyPermissions: ["GOLD_REPORTS:READ", "GOLD_REPORTS:MANAGE"] },
  { pattern: "/purchasing-center/sellers/asm", anyPermissions: ["ASM:READ", "ASM:CREATE", "ASM:MANAGE"] },
  { pattern: "/purchasing-center/sellers", anyPermissions: ["ASM:READ", "ASM:MANAGE"] },
  { pattern: "/purchasing-center/dashboard", anyPermissions: ["PURCHASING_CENTER_DASHBOARD:VIEW"] },
  { pattern: "/purchasing-center/users/roles/new", anyPermissions: ["PURCHASING_CENTER_ROLES:CREATE", "PURCHASING_CENTER_ROLES:MANAGE"] },
  { pattern: "/purchasing-center/users/roles/[roleId]", anyPermissions: ["PURCHASING_CENTER_ROLES:READ", "PURCHASING_CENTER_ROLES:MANAGE"] },
  { pattern: "/purchasing-center/users/roles", anyPermissions: ["PURCHASING_CENTER_ROLES:READ", "PURCHASING_CENTER_ROLES:MANAGE"] },
  { pattern: "/purchasing-center/users/permission-groups/new", anyPermissions: ["PURCHASING_CENTER_PERMISSION_GROUPS:CREATE", "PURCHASING_CENTER_PERMISSION_GROUPS:MANAGE"] },
  { pattern: "/purchasing-center/users/permission-groups/[groupId]", anyPermissions: ["PURCHASING_CENTER_PERMISSION_GROUPS:READ", "PURCHASING_CENTER_PERMISSION_GROUPS:MANAGE"] },
  { pattern: "/purchasing-center/users/permission-groups", anyPermissions: ["PURCHASING_CENTER_PERMISSION_GROUPS:READ", "PURCHASING_CENTER_PERMISSION_GROUPS:MANAGE"] },
  { pattern: "/purchasing-center/users/permissions", anyPermissions: ["PURCHASING_CENTER_PERMISSIONS:READ", "PURCHASING_CENTER_PERMISSIONS:MANAGE", "PURCHASING_CENTER_USERS:READ", "PURCHASING_CENTER_USERS:MANAGE"] },
  { pattern: "/purchasing-center/users/list", anyPermissions: ["PURCHASING_CENTER_USERS:READ", "PURCHASING_CENTER_USERS:MANAGE"] },
  { pattern: "/purchasing-center/users/sessions", anyPermissions: ["USER_SESSION:VIEW", "PURCHASING_CENTER_USERS:READ", "PURCHASING_CENTER_USERS:MANAGE"] },
  { pattern: "/purchasing-center/users", anyPermissions: ["PURCHASING_CENTER_USERS:READ", "PURCHASING_CENTER_USERS:MANAGE"] },
  { pattern: "/purchasing-center/settings/audit-logs", anyPermissions: ["PURCHASING_CENTER_AUDIT_LOGS:READ", "SYSTEM_AUDIT_LOGS:READ"] },
  { pattern: "/purchasing-center/settings", anyPermissions: ["PURCHASING_CENTER_BRANDING:READ", "PURCHASING_CENTER_BRANDING:MANAGE"] },
  { pattern: "/purchasing-center", anyPermissions: ["PURCHASING_CENTER_DASHBOARD:VIEW", "PURCHASING_CENTER_USERS:READ", "PURCHASING_CENTER_BRANDING:READ"] },

  // Dashboard
  { pattern: "/dashboard", anyPermissions: ["DASHBOARD:VIEW"] },

  // Authenticated-only routes (no extra permission required)
  { pattern: "/notifications" },
  { pattern: "/profile" },
  { pattern: "/[id]/profile" },
  { pattern: "/regions/[id]/profile" },
  { pattern: "/regional/profile" },
];

export function patternToRegExp(pattern: string): RegExp {
  const escaped = pattern
    .split("/")
    .map((segment) => {
      if (segment.startsWith("[") && segment.endsWith("]")) {
        return "[^/]+";
      }
      return segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    })
    .join("/");
  return new RegExp(`^${escaped}$`);
}

/**
 * Resolve the permission rule for a pathname (without locale prefix).
 * Returns null when no rule matches — treated as authenticated-only access.
 */
export function matchRoutePermission(pathname: string): PermissionRule | null {
  const rule = matchRoutePermissionRule(pathname);
  if (!rule) return null;
  return {
    anyPermissions: rule.anyPermissions,
    allPermissions: rule.allPermissions,
    onlyPermissions: rule.onlyPermissions,
  };
}

export function matchRoutePermissionRule(pathname: string): RoutePermissionRule | null {
  const normalized = pathname.split("?")[0].replace(/\/+$/, "") || "/";

  // Prefer the most specific match (fewest dynamic segments) so catch-all
  // patterns like "/[id]" never shadow static routes like "/dashboard".
  // Ties keep list order.
  let best: RoutePermissionRule | null = null;
  let bestDynamicCount = Number.POSITIVE_INFINITY;

  for (const rule of ROUTE_PERMISSION_RULES) {
    if (!patternToRegExp(rule.pattern).test(normalized)) continue;
    const dynamicCount = countDynamicSegments(rule.pattern);
    if (dynamicCount < bestDynamicCount) {
      best = rule;
      bestDynamicCount = dynamicCount;
      if (dynamicCount === 0) break;
    }
  }

  return best;
}

function countDynamicSegments(pattern: string): number {
  return pattern
    .split("/")
    .filter((segment) => segment.startsWith("[") && segment.endsWith("]")).length;
}

/**
 * Fallback route when access is denied — first accessible destination for the user.
 */
export function getDefaultFallbackRoute(
  userPermissions: readonly PermissionKey[],
  isRegional?: boolean,
  regionId?: string | null,
  companyId?: string | null,
  purchasingCenterId?: string | null
): string {
  const hasRegionalPerm = userPermissions.some(
    (p) => p.startsWith("REGIONAL_") || p.startsWith("ZONE_") || p.startsWith("WOREDA_")
  );
  const hasCompanyPerm = userPermissions.some((p) => p.startsWith("COMPANY_"));
  const hasPurchasingCenterPerm = userPermissions.some(
    (p) => p.startsWith("PURCHASING_CENTER_") || p.startsWith("GOLD_") || p.startsWith("ASM:")
  );

  const shouldUseRegional = isRegional !== undefined ? isRegional : hasRegionalPerm;
  const regionalPrefix = regionId ? `/regions/${regionId}` : "/regions";
  const companyPrefix = companyId ? `/companies/${companyId}` : "/companies";
  const pcPrefix = purchasingCenterId ? `/purchasing-centers/${purchasingCenterId}` : "/purchasing-centers";

  const regionalCandidates: Array<{ path: string; rule: PermissionRule }> = [
    { path: `${regionalPrefix}`, rule: { anyPermissions: ["REGIONAL_DASHBOARD:VIEW", "REGIONS:READ"] } },
    { path: `${regionalPrefix}/departments`, rule: { anyPermissions: ["REGIONAL_STRUCTURES:READ", "REGIONAL_STRUCTURES:MANAGE"] } },
    { path: `${regionalPrefix}/plans`, rule: { anyPermissions: ["REGIONAL_PLANS:READ", "REGIONAL_PLANS:MANAGE"] } },
    { path: `${regionalPrefix}/users`, rule: { anyPermissions: ["REGIONAL_USERS:READ", "REGIONAL_USERS:MANAGE"] } },
    { path: `${regionalPrefix}/settings`, rule: { anyPermissions: ["REGIONAL_BRANDING:READ", "REGIONAL_BRANDING:MANAGE"] } },
    { path: "/notifications", rule: {} },
  ];

  const companyCandidates: Array<{ path: string; rule: PermissionRule }> = [
    { path: `${companyPrefix}`, rule: { anyPermissions: ["COMPANY_DASHBOARD:VIEW", "COMPANIES:READ"] } },
    { path: `${companyPrefix}/departments`, rule: { anyPermissions: ["COMPANY_STRUCTURES:READ", "COMPANY_STRUCTURES:MANAGE"] } },
    { path: `${companyPrefix}/users`, rule: { anyPermissions: ["COMPANY_USERS:READ", "COMPANY_USERS:MANAGE"] } },
    { path: `${companyPrefix}/settings`, rule: { anyPermissions: ["COMPANY_BRANDING:READ", "COMPANY_BRANDING:MANAGE"] } },
    { path: "/notifications", rule: {} },
  ];

  const purchasingCenterCandidates: Array<{ path: string; rule: PermissionRule }> = [
    { path: `${pcPrefix}`, rule: { anyPermissions: ["PURCHASING_CENTER_DASHBOARD:VIEW", "PURCHASING_CENTERS:READ"] } },
    { path: `${pcPrefix}/purchases`, rule: { anyPermissions: ["GOLD_PURCHASES:READ", "GOLD_PURCHASES:MANAGE"] } },
    { path: `${pcPrefix}/reports`, rule: { anyPermissions: ["GOLD_REPORTS:READ", "GOLD_REPORTS:MANAGE"] } },
    { path: `${pcPrefix}/sellers/asm`, rule: { anyPermissions: ["ASM:READ", "ASM:MANAGE"] } },
    { path: `${pcPrefix}/users`, rule: { anyPermissions: ["PURCHASING_CENTER_USERS:READ", "PURCHASING_CENTER_USERS:MANAGE"] } },
    { path: `${pcPrefix}/settings`, rule: { anyPermissions: ["PURCHASING_CENTER_BRANDING:READ", "PURCHASING_CENTER_BRANDING:MANAGE"] } },
    { path: "/notifications", rule: {} },
  ];

  const federalCandidates: Array<{ path: string; rule: PermissionRule }> = [
    { path: "/dashboard", rule: { anyPermissions: ["DASHBOARD:VIEW"] } },
    { path: "/admin/gold-operations", rule: { anyPermissions: ["GOLD_OVERSIGHT:READ", "GOLD_OVERSIGHT:MANAGE", "PURCHASING_CENTERS:READ"] } },
    { path: "/admin/regions", rule: { anyPermissions: ["REGIONS:READ", "REGIONS:MANAGE"] } },
    { path: "/admin/companies", rule: { anyPermissions: ["COMPANIES:READ", "COMPANIES:MANAGE"] } },
    { path: "/admin/purchasing-centers", rule: { anyPermissions: ["PURCHASING_CENTERS:READ", "PURCHASING_CENTERS:MANAGE"] } },
    { path: "/issues", rule: { anyPermissions: ["ISSUES:READ", "ISSUES:READ_ALL"] } },
    {
      path: "/plans/review",
      rule: { anyPermissions: ["PLAN:VIEW_ASSIGNED_REVIEW", "PLAN:PUBLISH_FOR_REVIEW", "PLAN:COMPLETE_REVIEW", "PLAN:VIEW_REVIEW_DASHBOARD"] },
    },
    {
      path: "/plans",
      rule: { allPermissions: ["PLANS:READ"] },
    },
    { path: "/government-structures", rule: { anyPermissions: ["GOVERNMENT_STRUCTURES:READ"] } },
    { path: "/internal-structures", rule: { anyPermissions: ["INTERNAL_STRUCTURES:READ"] } },
    { path: "/users/list", rule: { allPermissions: ["USERS:READ"] } },
    {
      path: "/short-term-plan",
      rule: {
        anyPermissions: [
          "SHORT_TERM_PLAN:VIEW_ALL",
          "SHORT_TERM_PLAN:VIEW_OWN",
          "SHORT_TERM_PLAN:CREATE",
          "SHORT_TERM_PLAN:EDIT",
          "SHORT_TERM_PLAN:ASSIGN",
          "SHORT_TERM_PLAN:REPORT",
          "SHORT_TERM_PLAN:APPROVE",
          "SHORT_TERM_PLAN:MANAGE",
        ],
      },
    },
    { path: "/notifications", rule: {} },
  ];

  const candidates = shouldUseRegional
    ? regionalCandidates
    : Boolean(companyId) || hasCompanyPerm
    ? companyCandidates
    : Boolean(purchasingCenterId) || hasPurchasingCenterPerm
    ? purchasingCenterCandidates
    : federalCandidates;

  for (const { path, rule } of candidates) {
    if (canAccessRoute([...userPermissions], rule)) {
      return path;
    }
  }

  return "/notifications";
}


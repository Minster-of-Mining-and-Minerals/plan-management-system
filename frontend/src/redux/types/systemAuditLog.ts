export type SystemAuditLogAction =
  | "create"
  | "update"
  | "delete"
  | "restore"
  | "view"
  | "download_attachment"
  | "login"
  | "logout";

export type AuditPortalType =
  | "federal"
  | "company"
  | "regional"
  | "zone"
  | "woreda"
  | "purchasing_center"
  | "gcl_producer";

export type SystemAuditLogModule =
  | "branding_settings"
  | "users"
  | "roles"
  | "plans"
  | "government_structures"
  | "internal_structures"
  | "permission_groups"
  | "performance_color_thresholds"
  | "notifications"
  | "notes"
  | "company_support"
  | "national_reporting"
  | "company_licenses"
  | "company_productions"
  | "company_structures"
  | "regional_plans"
  | "regional_issues"
  | "regional_reporting"
  | "regional_structures"
  | "gold_purchases"
  | "gold_reports"
  | "asm_sellers"
  | "gcl_producers"
  | "gcl_operations"
  | "gcl_structures"
  | "gcl_daily_reports";

export const SYSTEM_AUDIT_MODULE_OPTIONS: {
  value: SystemAuditLogModule;
  label: string;
  portals?: AuditPortalType[];
}[] = [
  { value: "branding_settings", label: "Branding" },
  { value: "users", label: "Users" },
  { value: "roles", label: "Roles" },
  { value: "plans", label: "Plans", portals: ["federal"] },
  { value: "government_structures", label: "Government Structures", portals: ["federal"] },
  { value: "internal_structures", label: "Internal Structures", portals: ["federal"] },
  { value: "permission_groups", label: "Permission Groups" },
  { value: "performance_color_thresholds", label: "Performance Colors", portals: ["federal"] },
  { value: "notifications", label: "Notifications" },
  { value: "notes", label: "Notes", portals: ["federal"] },
  { value: "company_support", label: "Company Support", portals: ["federal", "company"] },
  { value: "national_reporting", label: "National Reporting (KPI)", portals: ["federal"] },
  { value: "company_licenses", label: "Company Licenses", portals: ["company"] },
  { value: "company_productions", label: "Company Productions", portals: ["company"] },
  { value: "company_structures", label: "Company Departments", portals: ["company"] },
  { value: "gcl_producers", label: "GCL Producers", portals: ["federal", "gcl_producer"] },
  { value: "gcl_operations", label: "GCL Operations", portals: ["federal", "gcl_producer"] },
  { value: "gcl_structures", label: "GCL Departments", portals: ["gcl_producer"] },
  { value: "gcl_daily_reports", label: "GCL Daily Reports", portals: ["federal", "gcl_producer"] },
  { value: "regional_plans", label: "Regional Plans", portals: ["regional"] },
  { value: "regional_issues", label: "Issues", portals: ["regional", "zone", "woreda"] },
  { value: "regional_reporting", label: "Regional Reporting", portals: ["regional", "zone", "woreda"] },
  { value: "regional_structures", label: "Departments", portals: ["regional", "zone", "woreda"] },
  { value: "gold_purchases", label: "Gold Purchases", portals: ["purchasing_center"] },
  { value: "gold_reports", label: "Gold Reports", portals: ["purchasing_center"] },
  { value: "asm_sellers", label: "ASM Sellers", portals: ["purchasing_center"] },
];

export function getAuditModuleOptionsForPortal(portalType?: AuditPortalType) {
  if (!portalType) return SYSTEM_AUDIT_MODULE_OPTIONS;
  return SYSTEM_AUDIT_MODULE_OPTIONS.filter(
    (opt) => !opt.portals || opt.portals.includes(portalType)
  );
}

export const SYSTEM_AUDIT_ACTION_OPTIONS: {
  value: SystemAuditLogAction;
  label: string;
}[] = [
  { value: "create", label: "Create" },
  { value: "update", label: "Update" },
  { value: "delete", label: "Delete" },
  { value: "restore", label: "Restore" },
  { value: "view", label: "View" },
  { value: "download_attachment", label: "Download Attachment" },
  { value: "login", label: "Login" },
  { value: "logout", label: "Logout" },
];

export interface SystemAuditLogUser {
  user_id: string;
  full_name: string;
  email: string;
}

export interface SystemAuditLog {
  system_audit_log_id: string;
  module: SystemAuditLogModule;
  module_label?: string;
  action: SystemAuditLogAction;
  entity_id?: string | null;
  entity_label?: string | null;
  summary?: string | null;
  previous_values?: Record<string, unknown> | null;
  new_values?: Record<string, unknown> | null;
  changed_by: string;
  ip_address?: string | null;
  created_at: string;
  changedByUser?: SystemAuditLogUser;
}

export interface GetSystemAuditLogsQueryParams {
  page?: number;
  limit?: number;
  module?: SystemAuditLogModule;
  action?: SystemAuditLogAction;
  portal?: AuditPortalType;
  entity_id?: string;
  search?: string;
}

export interface SystemAuditLogsResponse {
  data: SystemAuditLog[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export type RoleScope =
  | "global"
  | "private"
  | "structure"
  | "regional"
  | "company"
  | "purchasing_center";

export function formatRoleScopeLabel(scope?: string): string {
  switch (scope) {
    case "global":
      return "Global";
    case "private":
      return "Private";
    case "structure":
      return "Structure";
    case "regional":
      return "Regional";
    case "company":
      return "Company";
    case "purchasing_center":
      return "Purchasing Center";
    default:
      return "Structure";
  }
}

export function canEditRole(
  role: { scope?: string; region_id?: string | null; company_id?: string | null; purchasing_center_id?: string | null; gcl_producer_id?: string | null },
  isSuperAdmin: boolean,
  readOnly: boolean
): boolean {
  if (readOnly) return false;
  if (role.scope === "structure") return true;
  if (role.scope === "regional") return Boolean(role.region_id) || isSuperAdmin;
  if (role.scope === "company") return Boolean(role.company_id) || isSuperAdmin;
  if (role.scope === "purchasing_center") return Boolean(role.purchasing_center_id) || isSuperAdmin;
  if (role.scope === "gcl_producer") return Boolean(role.gcl_producer_id) || isSuperAdmin;
  if (role.scope === "global" || role.scope === "private") return isSuperAdmin;
  return false;
}

export function canDeleteRole(
  role: { role_id?: string; scope?: string },
  readOnly: boolean
): boolean {
  if (readOnly) return false;
  const protectedRoleIds = new Set([
    "00000000-0000-4000-8000-000000000002", // Super Admin
    "10000000-0000-4000-8000-000000000010", // Base User
    "20000000-0000-4000-8000-000000000001", // Regional Administrator
    "20000000-0000-4000-8000-000000000002", // Regional Officer
    "20000000-0000-4000-8000-000000000003", // Regional Viewer
    "30000000-0000-4000-8000-000000000001", // Company Administrator
    "30000000-0000-4000-8000-000000000002", // Company Officer
    "30000000-0000-4000-8000-000000000003", // Company Viewer
    "40000000-0000-4000-8000-000000000001", // Purchasing Center Administrator
    "40000000-0000-4000-8000-000000000002", // Purchasing Center Officer
    "40000000-0000-4000-8000-000000000003", // Purchasing Center Viewer
  ]);
  if (role.role_id && protectedRoleIds.has(role.role_id)) return false;
  return (
    role.scope === "structure" ||
    role.scope === "regional" ||
    role.scope === "company" ||
    role.scope === "purchasing_center"
  );
}


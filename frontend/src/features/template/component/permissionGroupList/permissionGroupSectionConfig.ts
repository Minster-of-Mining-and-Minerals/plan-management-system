import type { PermissionKey } from "@/lib/permissions";

export type PermissionGroupKind = "standard" | "special" | "regional" | "company" | "purchasing_center" | "gcl_producer";

export type PermissionGroupSectionConfig = {
  groupKind: PermissionGroupKind;
  basePath: string;
  listTitle: string;
  listDescription: string;
  createTitle: string;
  editTitle: string;
  viewTitle: string;
  readPermission: PermissionKey;
  createPermission: PermissionKey;
  updatePermission: PermissionKey;
  deletePermission: PermissionKey;
};

export const STANDARD_PERMISSION_GROUP_CONFIG: PermissionGroupSectionConfig = {
  groupKind: "standard",
  basePath: "/users/permission-groups",
  listTitle: "Permission Group Management",
  listDescription: "View and manage standard permission groups",
  createTitle: "Create New Permission Group",
  editTitle: "Edit Permission Group",
  viewTitle: "View Permission Group",
  readPermission: "PERMISSION_GROUPS:READ",
  createPermission: "PERMISSION_GROUPS:CREATE",
  updatePermission: "PERMISSION_GROUPS:UPDATE",
  deletePermission: "PERMISSION_GROUPS:DELETE",
};

export const SPECIAL_PERMISSION_GROUP_CONFIG: PermissionGroupSectionConfig = {
  groupKind: "special",
  basePath: "/users/special-permission-groups",
  listTitle: "Special Permission Groups",
  listDescription:
    "Governance groups that grant special permissions such as sector plan hierarchy oversight",
  createTitle: "Create Special Permission Group",
  editTitle: "Edit Special Permission Group",
  viewTitle: "View Special Permission Group",
  readPermission: "SPECIAL_PERMISSION_GROUPS:READ",
  createPermission: "SPECIAL_PERMISSION_GROUPS:CREATE",
  updatePermission: "SPECIAL_PERMISSION_GROUPS:UPDATE",
  deletePermission: "SPECIAL_PERMISSION_GROUPS:DELETE",
};

export const REGIONAL_PERMISSION_GROUP_CONFIG: PermissionGroupSectionConfig = {
  groupKind: "regional",
  basePath: "/regional/users/permission-groups",
  listTitle: "Regional Permission Group Management",
  listDescription: "View and manage permission groups scoped to your regional administration",
  createTitle: "Create Regional Permission Group",
  editTitle: "Edit Regional Permission Group",
  viewTitle: "View Regional Permission Group",
  readPermission: "REGIONAL_PERMISSION_GROUPS:READ",
  createPermission: "REGIONAL_PERMISSION_GROUPS:CREATE",
  updatePermission: "REGIONAL_PERMISSION_GROUPS:UPDATE",
  deletePermission: "REGIONAL_PERMISSION_GROUPS:DELETE",
};

export const COMPANY_PERMISSION_GROUP_CONFIG: PermissionGroupSectionConfig = {
  groupKind: "company",
  basePath: "/company/users/permission-groups",
  listTitle: "Company Permission Group Management",
  listDescription: "View and manage permission groups scoped to your company",
  createTitle: "Create Company Permission Group",
  editTitle: "Edit Company Permission Group",
  viewTitle: "View Company Permission Group",
  readPermission: "COMPANY_PERMISSION_GROUPS:READ",
  createPermission: "COMPANY_PERMISSION_GROUPS:CREATE",
  updatePermission: "COMPANY_PERMISSION_GROUPS:UPDATE",
  deletePermission: "COMPANY_PERMISSION_GROUPS:DELETE",
};

export const PURCHASING_CENTER_PERMISSION_GROUP_CONFIG: PermissionGroupSectionConfig = {
  groupKind: "purchasing_center",
  basePath: "/purchasing-center/users/permission-groups",
  listTitle: "Purchasing Center Permission Group Management",
  listDescription: "View and manage permission groups scoped to your purchasing center",
  createTitle: "Create Center Permission Group",
  editTitle: "Edit Center Permission Group",
  viewTitle: "View Center Permission Group",
  readPermission: "PURCHASING_CENTER_PERMISSION_GROUPS:READ",
  createPermission: "PURCHASING_CENTER_PERMISSION_GROUPS:CREATE",
  updatePermission: "PURCHASING_CENTER_PERMISSION_GROUPS:UPDATE",
  deletePermission: "PURCHASING_CENTER_PERMISSION_GROUPS:DELETE",
};

export function getGclProducerPermissionGroupConfig(
  producerId?: string,
  basePathOverride?: string
): PermissionGroupSectionConfig {
  return {
    groupKind: "gcl_producer",
    basePath:
      basePathOverride ||
      (producerId
        ? `/gcl-producers/${producerId}/users/permission-groups`
        : "/users/permission-groups"),
    listTitle: "Permission Group Management",
    listDescription: "View and manage permission groups scoped to this GCL producer",
    createTitle: "Create New Permission Group",
    editTitle: "Edit Permission Group",
    viewTitle: "View Permission Group",
    readPermission: "GCL_PERMISSION_GROUPS:READ" as PermissionKey,
    createPermission: "GCL_PERMISSION_GROUPS:CREATE" as PermissionKey,
    updatePermission: "GCL_PERMISSION_GROUPS:UPDATE" as PermissionKey,
    deletePermission: "GCL_PERMISSION_GROUPS:DELETE" as PermissionKey,
  };
}

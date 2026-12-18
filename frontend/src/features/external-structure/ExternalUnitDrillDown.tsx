"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { useParams } from "next/navigation";
import { ColumnDef } from "@tanstack/react-table";
import {
  ArrowLeft,
  Building2,
  Download,
  Edit,
  Eye,
  Globe,
  Info,
  KeyRound,
  Layers,
  LayoutDashboard,
  Loader2,
  Mail,
  MapPin,
  Network,
  Paintbrush,
  Palette,
  Plus,
  Power,
  RotateCcw,
  Save,
  Search,
  Shield,
  UserPlus,
  Users2,
} from "lucide-react";
import { Link, useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ActiveStatusBadge } from "@/components/ui/active-status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import { PermissionStats as StatsComponent } from "@/features/template/component/permissionList/Stats";
import { ResourceGroup as ResourceGroupComponent } from "@/features/template/component/permissionList/ResourceGroup";
import { EmptyState } from "@/features/template/component/permissionList/EmptyState";
import { PermissionSkeleton } from "@/features/template/component/permissionList/Skeleton";
import RegionalRoleList from "@/features/template/component/roleList/RegionalRoleList";
import RegionalStructureHierarchy from "@/features/regional-management/RegionalStructureHierarchy";
import ExternalStructureTree from "./ExternalStructureTree";
import Loading01 from "@/features/template/component/Loading/Loading01";
import { LogoUploadField } from "@/components/common/LogoUploadField";
import { UserAvatar } from "@/components/common/UserAvatar";
import { actionFeedback } from "@/components/action-feedback";
import { getFileUrl } from "@/utils/fileUrl";
import { usePermissions } from "@/hooks/usePermissions";
import { useAuth } from "@/hooks/use-auth";
import {
  useGetRegionByIdQuery,
  useGetExternalStructureQuery,
  useCreateExternalUnitMutation,
  useGetRegionalStructuresQuery,
  useCreateRegionalStructureMutation,
  useUpdateRegionalStructureMutation,
  useGetRegionalBrandingQuery,
  useUpdateRegionalBrandingMutation,
} from "@/redux/api/regionApi";
import {
  useGetUsersQuery,
  useCreateUserMutation,
  useUpdateUserMutation,
  useToggleUserStatusMutation,
  useResetUserPasswordMutation,
} from "@/redux/api/userApi";
import {
  useGetRolesQuery,
  useCreateRoleMutation,
  useUpdateRoleMutation,
} from "@/redux/api/roleApi";
import {
  useGetPermissionsQuery,
  useTogglePermissionMutation,
} from "@/redux/api/permissionApi";
import { useGetRegionalAssignedRequirementsQuery } from "@/redux/api/nationalReportingApi";
import { useGetRegionalIssuesQuery } from "@/redux/api/regionalIssueApi";
import type { ActionButton } from "@/types/tableLayout";
import type { ExternalUnitNode, RegionalStructure } from "@/redux/types/region";
import type { Role } from "@/redux/types/roles";
import type { Permission, ResourceGroup as ResourceGroupType } from "@/features/template/types/permission";
import { getUnitLevelLabel, pluralizeUnitLabel, resolveStructureLabels } from "@/lib/structureLabels";

type TabType =
  | "departments"
  | "users"
  | "roles"
  | "permissions"
  | "branding"
  | "external"
  | "reporting"
  | "issues";

function fmt(n: unknown) {
  const v = Number(n);
  return n === null || n === undefined || Number.isNaN(v) ? "—" : v.toLocaleString();
}

export default function ExternalUnitDrillDown() {
  const params = useParams<{ id: string; unitId: string }>();
  const ownId = params.id;
  const unitId = params.unitId;
  const router = useRouter();
  const { can } = usePermissions();
  const { roles: actorRoles } = useAuth();
  const isSuperAdmin = actorRoles?.some((r) => String(r).toLowerCase() === "super admin");

  const [activeTab, setActiveTab] = useState<TabType>("departments");

  const { data: unit, isLoading, isError } = useGetRegionByIdQuery(unitId, { skip: !unitId });
  const { data: subTree } = useGetExternalStructureQuery(unitId, { skip: !unitId });

  const unitLevel = (unit?.unit_level || "zone") as "region" | "zone" | "woreda";
  const unitScope: "regional" | "zone" | "woreda" =
    unitLevel === "woreda" ? "woreda" : unitLevel === "zone" ? "zone" : "regional";
  const permPrefix = unitScope === "woreda" ? "woreda_" : unitScope === "zone" ? "zone_" : "regional_";

  const {
    data: departments = [],
    isLoading: deptLoading,
    refetch: refetchDepts,
  } = useGetRegionalStructuresQuery({ region_id: unitId }, { skip: !unitId });
  const {
    data: users = [],
    isLoading: usersLoading,
    refetch: refetchUsers,
  } = useGetUsersQuery({ region_id: unitId } as any, { skip: !unitId });
  const {
    data: scopedRoles = [],
    refetch: refetchRoles,
  } = useGetRolesQuery(
    { scope: unitScope, region_id: unitId },
    { skip: !unitId }
  );
  const { data: allPermissionsData = [], isLoading: isPermissionsLoading } =
    useGetPermissionsQuery({ scope: unitScope });
  const { data: brandingData } = useGetRegionalBrandingQuery(unitId, { skip: !unitId });
  const { data: assignments = [], isLoading: nrLoading } =
    useGetRegionalAssignedRequirementsQuery(
      { regionId: unitId },
      { skip: !unitId || activeTab !== "reporting" }
    );
  const { data: issues, isLoading: issuesLoading } = useGetRegionalIssuesQuery(
    { regionId: unitId, page: 1, limit: 50 } as any,
    { skip: !unitId || activeTab !== "issues" }
  );

  // Mutations
  const [createDept, { isLoading: isCreatingDept }] = useCreateRegionalStructureMutation();
  const [updateDept, { isLoading: isUpdatingDept }] = useUpdateRegionalStructureMutation();
  const [createUser, { isLoading: isCreatingUser }] = useCreateUserMutation();
  const [updateUser, { isLoading: isUpdatingUser }] = useUpdateUserMutation();
  const [toggleUserStatus] = useToggleUserStatusMutation();
  const [resetUserPassword] = useResetUserPasswordMutation();
  const [createRole, { isLoading: isCreatingRole }] = useCreateRoleMutation();
  const [updateRole, { isLoading: isUpdatingRole }] = useUpdateRoleMutation();
  const [togglePermissionMutation, { isLoading: isTogglingPermission }] =
    useTogglePermissionMutation();
  const [updateBranding, { isLoading: isUpdatingBranding }] = useUpdateRegionalBrandingMutation();
  const [createChildUnit, { isLoading: isCreatingChildUnit }] = useCreateExternalUnitMutation();
  const [isChildUnitModalOpen, setIsChildUnitModalOpen] = useState(false);
  const [childUnitName, setChildUnitName] = useState("");
  const [childUnitCode, setChildUnitCode] = useState("");
  const [childUnitDescription, setChildUnitDescription] = useState("");

  // Permissions for actions
  const canManageStructure =
    !!isSuperAdmin ||
    can("REGIONAL_EXTERNAL_STRUCTURE:MANAGE") ||
    can("REGIONAL_EXTERNAL_STRUCTURE:UPDATE") ||
    can("REGIONAL_STRUCTURES:MANAGE") ||
    can("ZONE_STRUCTURES:MANAGE") ||
    can("WOREDA_STRUCTURES:MANAGE");
  const canManageUsers =
    !!isSuperAdmin ||
    can("REGIONAL_EXTERNAL_STRUCTURE:MANAGE") ||
    can("REGIONAL_USERS:MANAGE") ||
    can("REGIONAL_USERS:CREATE") ||
    can("ZONE_USERS:MANAGE") ||
    can("WOREDA_USERS:MANAGE");
  const canManageRoles =
    !!isSuperAdmin ||
    can("REGIONAL_EXTERNAL_STRUCTURE:MANAGE") ||
    can("REGIONAL_ROLES:MANAGE") ||
    can("ZONE_ROLES:MANAGE") ||
    can("WOREDA_ROLES:MANAGE");
  const canUpdateBranding =
    !!isSuperAdmin ||
    can("REGIONAL_EXTERNAL_STRUCTURE:MANAGE") ||
    can("REGIONAL_BRANDING:UPDATE") ||
    can("ZONE_BRANDING:UPDATE") ||
    can("WOREDA_BRANDING:UPDATE");

  // Department Modal State
  const [isDeptModalOpen, setIsDeptModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<RegionalStructure | null>(null);
  const [deptName, setDeptName] = useState("");
  const [deptParentId, setDeptParentId] = useState<string>("");

  // User Modal State
  const [userSearch, setUserSearch] = useState("");
  const [userStatusFilter, setUserStatusFilter] = useState<string>("");
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<any | null>(null);
  const [userName, setUserName] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [userPhone, setUserPhone] = useState("");
  const [userDeptId, setUserDeptId] = useState("");
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([]);

  // Role Modal State
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [roleName, setRoleName] = useState("");
  const [roleDescription, setRoleDescription] = useState("");
  const [rolePermIds, setRolePermIds] = useState<string[]>([]);

  // Permissions Tab State
  const [permSearchQuery, setPermSearchQuery] = useState("");
  const [expandedResource, setExpandedResource] = useState<string | null>(null);

  // Branding Form State
  const [systemFullName, setSystemFullName] = useState("");
  const [systemShortName, setSystemShortName] = useState("");
  const [systemTagline, setSystemTagline] = useState("");
  const [primaryColor, setPrimaryColor] = useState("#0C4A6E");
  const [secondaryColor, setSecondaryColor] = useState("#64748B");
  const [accentColor, setAccentColor] = useState("#CA8A04");
  const [logoPrimaryPath, setLogoPrimaryPath] = useState<string | null>(null);

  useEffect(() => {
    if (brandingData) {
      setSystemFullName(brandingData.system_name_full || "");
      setSystemShortName(brandingData.system_name_short || "");
      setSystemTagline(brandingData.system_tagline || "");
      setPrimaryColor(brandingData.primary_color || "#0C4A6E");
      setSecondaryColor(brandingData.secondary_color || "#64748B");
      setAccentColor(brandingData.accent_color || "#CA8A04");
      setLogoPrimaryPath(brandingData.logo_primary_path || null);
    }
  }, [brandingData]);

  // Scoped permissions (zone_* for Zone, woreda_* for Woreda)
  const scopedPermissions = useMemo(() => {
    const rawList = Array.isArray(allPermissionsData) ? allPermissionsData : [];
    return rawList.filter((p: any) =>
      String(p.resource || "").toLowerCase().startsWith(permPrefix)
    );
  }, [allPermissionsData, permPrefix]);

  const permissionStats = useMemo(() => {
    const total = scopedPermissions.length;
    const active = scopedPermissions.filter((p: any) => p.is_active !== false).length;
    return { total, active, inactive: total - active };
  }, [scopedPermissions]);

  const groupedPermissions = useMemo<ResourceGroupType[]>(() => {
    const q = permSearchQuery.trim().toLowerCase();
    const map = new Map<string, Permission[]>();
    for (const p of scopedPermissions as any[]) {
      const res = String(p.resource || "other");
      const act = String(p.action || "");
      if (q && !res.toLowerCase().includes(q) && !act.toLowerCase().includes(q)) continue;
      if (!map.has(res)) map.set(res, []);
      map.get(res)!.push(p);
    }
    return Array.from(map.entries()).map(([resource, permissions]) => ({
      resource,
      permissions,
      icon: <Shield className="h-4 w-4 text-primary" />,
      activeCount: permissions.filter((p: any) => p.is_active !== false).length,
      totalCount: permissions.length,
      isExpanded: expandedResource === resource || Boolean(q),
    }));
  }, [scopedPermissions, permSearchQuery, expandedResource]);

  const attachedPermissions = useMemo(() => {
    const permMap = new Map<string, { resource: string; action: string }>();
    for (const r of scopedRoles as any[]) {
      if (selectedRoleIds.includes(r.role_id)) {
        const perms = r.permissions || r.rolePermissions?.map((rp: any) => rp.permission) || [];
        for (const p of perms) {
          if (p && p.resource && p.action) {
            const key = `${p.resource}:${p.action}`;
            if (!permMap.has(key)) permMap.set(key, { resource: p.resource, action: p.action });
          }
        }
      }
    }
    return Array.from(permMap.values());
  }, [scopedRoles, selectedRoleIds]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return (users as any[]).filter((u) => {
      if (userStatusFilter === "active" && !u.is_active) return false;
      if (userStatusFilter === "inactive" && u.is_active) return false;
      if (!q) return true;
      return (
        String(u.full_name || "").toLowerCase().includes(q) ||
        String(u.email || "").toLowerCase().includes(q)
      );
    });
  }, [users, userSearch, userStatusFilter]);

  const usersByDepartment = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const u of users as any[]) {
      const deptId = u.regional_structure_id || u.regionalStructure?.regional_structure_id;
      if (!deptId) continue;
      if (!map.has(deptId)) map.set(deptId, []);
      map.get(deptId)!.push(u);
    }
    return map;
  }, [users]);

  const handleTogglePermission = useCallback(
    async (id: string) => {
      try {
        await togglePermissionMutation(id).unwrap();
        actionFeedback.success("Permission updated successfully.");
      } catch (err: any) {
        actionFeedback.error(err?.data?.message || "Failed to toggle permission");
      }
    },
    [togglePermissionMutation]
  );

  // Department handlers
  const openAddDept = (parentId = "") => {
    setEditingDept(null);
    setDeptName("");
    setDeptParentId(parentId);
    setIsDeptModalOpen(true);
  };

  const openEditDept = (dept: RegionalStructure) => {
    setEditingDept(dept);
    setDeptName(dept.name);
    setDeptParentId((dept as any).parent_id || "");
    setIsDeptModalOpen(true);
  };

  const handleSaveDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deptName.trim()) {
      actionFeedback.error("Department name is required.");
      return;
    }
    try {
      if (editingDept) {
        await updateDept({
          id: editingDept.regional_structure_id,
          region_id: unitId,
          data: {
            name: deptName.trim(),
            parent_id: deptParentId || null,
          },
        }).unwrap();
        actionFeedback.success("Department updated.");
      } else {
        await createDept({
          region_id: unitId,
          name: deptName.trim(),
          parent_id: deptParentId || null,
        }).unwrap();
        actionFeedback.success("Department created.");
      }
      setIsDeptModalOpen(false);
      refetchDepts();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to save department.");
    }
  };

  // User handlers
  const openCreateUser = (presetDeptId = "") => {
    setEditingUser(null);
    setUserName("");
    setUserEmail("");
    setUserPhone("");
    setUserDeptId(presetDeptId);
    const adminRole = (scopedRoles as any[]).find((r) => /admin/i.test(r.name));
    setSelectedRoleIds(adminRole ? [adminRole.role_id] : []);
    setIsUserModalOpen(true);
  };

  const openEditUser = (u: any) => {
    setEditingUser(u);
    setUserName(u.full_name || "");
    setUserEmail(u.email || "");
    setUserPhone(u.phone_number || "");
    setUserDeptId(u.regional_structure_id || "");
    const existingRoles = (u.roles || []).map((r: any) => r.role_id).filter(Boolean);
    setSelectedRoleIds(existingRoles);
    setIsUserModalOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userName.trim() || !userEmail.trim()) {
      actionFeedback.error("Full name and email are required.");
      return;
    }
    if (selectedRoleIds.length === 0) {
      actionFeedback.error("Select at least one role.");
      return;
    }
    try {
      if (editingUser) {
        await updateUser({
          id: editingUser.user_id,
          data: {
            full_name: userName.trim(),
            email: userEmail.trim().toLowerCase(),
            phone_number: userPhone.trim() || undefined,
            regional_structure_id: userDeptId || null,
            role_ids: selectedRoleIds,
          } as any,
        }).unwrap();
        actionFeedback.success("User updated successfully.");
      } else {
        await createUser({
          full_name: userName.trim(),
          email: userEmail.trim().toLowerCase(),
          phone_number: userPhone.trim() || undefined,
          region_id: unitId,
          regional_structure_id: userDeptId || undefined,
          role_ids: selectedRoleIds,
        } as any).unwrap();
        actionFeedback.success("User created successfully.");
      }
      setIsUserModalOpen(false);
      refetchUsers();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to save user.");
    }
  };

  const handleToggleUserStatus = async (u: any) => {
    try {
      await toggleUserStatus(u.user_id).unwrap();
      actionFeedback.success(u.is_active ? "User deactivated." : "User activated.");
      refetchUsers();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to change user status.");
    }
  };

  const handleResetPassword = async (u: any) => {
    if (!(await actionFeedback.confirm(`Reset password for ${u.full_name} (${u.email})?`))) return;
    try {
      await resetUserPassword(u.user_id).unwrap();
      actionFeedback.success("Password reset email/notification triggered.");
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to reset password.");
    }
  };

  const handleExportUsers = () => {
    const headers = ["Full Name", "Email", "Phone", "Department", "Roles", "Status"];
    const rowsCsv = filteredUsers.map((u: any) => [
      `"${(u.full_name || "").replace(/"/g, '""')}"`,
      `"${(u.email || "").replace(/"/g, '""')}"`,
      `"${(u.phone_number || "").replace(/"/g, '""')}"`,
      `"${(u.regionalStructure?.name || "").replace(/"/g, '""')}"`,
      `"${(u.roles || []).map((r: any) => r.name).join("; ")}"`,
      u.is_active ? "Active" : "Inactive",
    ]);
    const csv = [headers.join(","), ...rowsCsv.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${unit?.code || "unit"}-users.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Role modal handlers
  const openCreateRoleModal = () => {
    setEditingRole(null);
    setRoleName("");
    setRoleDescription("");
    setRolePermIds([]);
    setIsRoleModalOpen(true);
  };

  const openEditRoleModal = (role: Role) => {
    setEditingRole(role);
    setRoleName(role.name || "");
    setRoleDescription(role.description || "");
    const existingIds = (
      (role as any).permissions ||
      (role as any).rolePermissions?.map((rp: any) => rp.permission_id || rp.permission?.permission_id) ||
      []
    ).filter(Boolean);
    setRolePermIds(existingIds);
    setIsRoleModalOpen(true);
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleName.trim()) {
      actionFeedback.error("Role name is required.");
      return;
    }
    try {
      if (editingRole) {
        await updateRole({
          id: editingRole.role_id,
          data: {
            name: roleName.trim(),
            description: roleDescription.trim() || undefined,
            permission_ids: rolePermIds,
          },
        }).unwrap();
        actionFeedback.success("Role updated.");
      } else {
        await createRole({
          name: roleName.trim(),
          description: roleDescription.trim() || undefined,
          scope: unitScope,
          region_id: unitId,
          permission_ids: rolePermIds,
        } as any).unwrap();
        actionFeedback.success("Role created.");
      }
      setIsRoleModalOpen(false);
      refetchRoles();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to save role.");
    }
  };

  // Branding save handler
  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateBranding({
        region_id: unitId,
        data: {
          system_name_full: systemFullName.trim() || undefined,
          system_name_short: systemShortName.trim() || undefined,
          system_tagline: systemTagline.trim() || undefined,
          primary_color: primaryColor,
          secondary_color: secondaryColor,
          accent_color: accentColor,
          logo_primary_path: logoPrimaryPath || undefined,
        },
      }).unwrap();
      actionFeedback.success("UI & Branding configuration saved.");
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to save branding settings.");
    }
  };

  if (isLoading) return <Loading01 />;
  if (isError || !unit) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Unit not available</CardTitle>
          <CardDescription>You can only manage units within your administrative subtree.</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const prefs = unit.structure_preferences || subTree?.structure_preferences || null;
  const labels = resolveStructureLabels(prefs);
  const label = getUnitLevelLabel(unitLevel, prefs);
  const path = [...(unit.ancestors || [])].reverse();

  const sideActionTabs: ActionButton[] = [
    {
      label: "Departments",
      icon: <Layers className="h-4 w-4" />,
      variant: activeTab === "departments" ? "default" : "outline",
      onClick: () => setActiveTab("departments"),
    },
    {
      label: "Users",
      icon: <Users2 className="h-4 w-4" />,
      variant: activeTab === "users" ? "default" : "outline",
      onClick: () => setActiveTab("users"),
    },
    {
      label: "Roles",
      icon: <Shield className="h-4 w-4" />,
      variant: activeTab === "roles" ? "default" : "outline",
      onClick: () => setActiveTab("roles"),
    },
    {
      label: "Permissions",
      icon: <KeyRound className="h-4 w-4" />,
      variant: activeTab === "permissions" ? "default" : "outline",
      onClick: () => setActiveTab("permissions"),
    },
    {
      label: "UI Config",
      icon: <Paintbrush className="h-4 w-4" />,
      variant: activeTab === "branding" ? "default" : "outline",
      onClick: () => setActiveTab("branding"),
    },
    ...(unitLevel === "zone" && (unit?.structure_preferences?.allow_sub_units ?? labels.allowSubUnits)
      ? [
          {
            label: pluralizeUnitLabel(labels.woredaLabel),
            icon: <Network className="h-4 w-4" />,
            variant: (activeTab === "external" ? "default" : "outline") as ActionButton["variant"],
            onClick: () => setActiveTab("external"),
          },
        ]
      : []),
    {
      label: "Reporting",
      icon: <LayoutDashboard className="h-4 w-4" />,
      variant: activeTab === "reporting" ? "default" : "outline",
      onClick: () => setActiveTab("reporting"),
    },
    {
      label: "Issues",
      icon: <Info className="h-4 w-4" />,
      variant: activeTab === "issues" ? "default" : "outline",
      onClick: () => setActiveTab("issues"),
    },
  ];

  const userColumns: ColumnDef<any>[] = [
    {
      accessorKey: "full_name",
      header: "User",
      cell: ({ row }) => {
        const u = row.original;
        return (
          <div className="flex items-center gap-3">
            <UserAvatar name={u.full_name} className="h-9 w-9 shrink-0" />
            <div>
              <div className="font-semibold text-foreground">{u.full_name}</div>
              <div className="text-xs text-muted-foreground flex items-center gap-1">
                <Mail className="h-3 w-3" /> {u.email}
              </div>
            </div>
          </div>
        );
      },
    },
    {
      id: "department",
      header: "Organogram / Department",
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground">
          {row.original.regionalStructure?.name || "Unassigned"}
        </span>
      ),
    },
    {
      id: "roles",
      header: "Roles",
      cell: ({ row }) => (
        <div className="flex flex-wrap gap-1">
          {(row.original.roles || []).map((r: any) => (
            <Badge key={r.role_id || r.name} variant="secondary" className="text-[10px]">
              {r.name}
            </Badge>
          ))}
        </div>
      ),
    },
    {
      accessorKey: "is_active",
      header: "Status",
      cell: ({ row }) => <ActiveStatusBadge isActive={row.original.is_active !== false} />,
    },
    {
      id: "actions",
      header: () => <div className="text-right">Actions</div>,
      cell: ({ row }) => {
        const u = row.original;
        if (!canManageUsers) return null;
        return (
          <div className="flex items-center justify-end gap-1">
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                router.push(
                  `/${ownId}/users/list/${u.user_id}?back=${encodeURIComponent(
                    `/${ownId}/external-structure/${unitId}`
                  )}` as any
                )
              }
              title="View User Details"
              className="text-muted-foreground hover:text-foreground"
            >
              <Eye className="h-3.5 w-3.5" />
            </Button>
            <Button size="sm" variant="ghost" onClick={() => openEditUser(u)} title="Edit User">
              <Edit className="h-3.5 w-3.5" />
            </Button>
            <Button size="sm" variant="ghost" onClick={() => handleResetPassword(u)} title="Reset Password">
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => handleToggleUserStatus(u)}
              title={u.is_active ? "Deactivate" : "Activate"}
            >
              <Power className="h-3.5 w-3.5" />
            </Button>
          </div>
        );
      },
    },
  ];

  const goUnit = (u: ExternalUnitNode) => router.push(`/${ownId}/external-structure/${u.region_id}` as any);

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Banner matching RegionDetail */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-card p-5 rounded-lg border shadow-xs">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => router.push(`/${ownId}/external-structure` as any)}>
              <ArrowLeft className="mr-1 h-3.5 w-3.5" /> {labels.externalStructureLabel}
            </Button>
            {path.map((a) => (
              <span key={a.region_id} className="flex items-center gap-1">
                <span>/</span>
                {a.region_id === ownId ? (
                  <span>{a.name}</span>
                ) : (
                  <Link className="underline-offset-4 hover:underline" href={`/${ownId}/external-structure/${a.region_id}`}>
                    {a.name}
                  </Link>
                )}
              </span>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-primary flex items-center gap-2">
              <Globe className="h-6 w-6 text-primary" />
              {unit.name}
            </h1>
            <Badge variant="outline">{label}</Badge>
            <ActiveStatusBadge isActive={unit.is_active !== false} />
          </div>
          <p className="text-xs text-muted-foreground">
            Code: <span className="font-mono">{unit.code}</span> • {departments.length} Department(s) • {users.length} User(s) • {scopedRoles.length} {label} Role(s)
          </p>
        </div>
      </div>

      {/* TAB 1: DEPARTMENTS & ORGANOGRAM USER ASSIGNMENT */}
      {activeTab === "departments" && (
        <div className="space-y-6">
          <TableLayout
            title={`${unit.name} Organogram & Departments`}
            description={`Manage internal departments and assign staff users to their organogram units in ${unit.name}.`}
            actions={
              canManageStructure
                ? [
                    {
                      label: "Add Department",
                      icon: <Plus className="h-4 w-4" />,
                      variant: "default",
                      onClick: () => openAddDept(""),
                    },
                  ]
                : []
            }
            sideActions={sideActionTabs}
            showSearch={false}
          >
            {deptLoading ? (
              <Loading01 />
            ) : (
              <RegionalStructureHierarchy
                data={departments}
                isLoading={deptLoading}
                regionName={unit.name}
                canAddChild={canManageStructure}
                canUpdate={canManageStructure}
                onAddChild={(parentId) => openAddDept(parentId)}
                onEdit={openEditDept}
              />
            )}
          </TableLayout>

          {/* Users-to-Organogram Mapping Table */}
          <Card className="border shadow-xs">
            <CardHeader className="flex flex-row items-center justify-between gap-4 border-b pb-4">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <Users2 className="h-4 w-4 text-primary" />
                  Organogram User Assignments ({unit.name})
                </CardTitle>
                <CardDescription className="text-xs">
                  Assign users directly to departments in the {unit.name} organogram.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              {departments.length === 0 ? (
                <p className="text-xs text-muted-foreground">Create departments above first to assign users to the organogram.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Department</TableHead>
                      <TableHead>Assigned Users</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {departments.map((d) => {
                      const deptUsers = usersByDepartment.get(d.regional_structure_id) || [];
                      return (
                        <TableRow key={d.regional_structure_id}>
                          <TableCell className="font-medium">{d.name}</TableCell>
                          <TableCell>
                            {deptUsers.length === 0 ? (
                              <span className="text-xs text-muted-foreground">No users assigned</span>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {deptUsers.map((u: any) => (
                                  <Badge key={u.user_id} variant="secondary" className="text-[11px] gap-1">
                                    {u.full_name}
                                  </Badge>
                                ))}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            {canManageUsers && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs gap-1"
                                onClick={() => openCreateUser(d.regional_structure_id)}
                              >
                                <UserPlus className="h-3.5 w-3.5" /> Assign User
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: USERS */}
      {activeTab === "users" && (
        <TableLayout
          title={`${label} User Accounts`}
          description={`Staff user accounts strictly isolated to ${unit.name} (${unitScope} permissions).`}
          actions={[
            ...(canManageUsers
              ? [
                  {
                    label: `Add ${label} User`,
                    icon: <Plus className="h-4 w-4" />,
                    variant: "default" as ActionButton["variant"],
                    onClick: () => openCreateUser(""),
                  },
                ]
              : []),
            {
              label: "Export",
              icon: <Download className="h-4 w-4" />,
              variant: "outline" as ActionButton["variant"],
              onClick: handleExportUsers,
            },
          ]}
          sideActions={sideActionTabs}
          showSearch={false}
        >
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <Input
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search users by name or email..."
              className="h-9 max-w-sm text-xs"
            />
            <select
              value={userStatusFilter}
              onChange={(e) => setUserStatusFilter(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-3 text-xs"
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
          <DataTable columns={userColumns} data={filteredUsers} isLoading={usersLoading} />
        </TableLayout>
      )}

      {/* TAB 3: ROLES */}
      {activeTab === "roles" && (
        <RegionalRoleList
          sideActions={sideActionTabs}
          regionId={unitId}
          roleScope={unitScope}
          onCreateRole={canManageRoles ? openCreateRoleModal : undefined}
          onEditRole={canManageRoles ? openEditRoleModal : undefined}
        />
      )}

      {/* TAB 4: PERMISSIONS */}
      {activeTab === "permissions" && (
        <div className="space-y-6">
          <div className="flex items-start gap-3 rounded-lg border border-indigo-200 bg-indigo-50/70 dark:bg-indigo-950/30 dark:border-indigo-900/50 p-4 text-xs text-indigo-900 dark:text-indigo-200">
            <Info className="h-4 w-4 shrink-0 mt-0.5 text-indigo-600 dark:text-indigo-400" />
            <div>
              <p className="font-semibold">
                {label} Operational Permissions ({permPrefix}*)
              </p>
              <p className="mt-0.5 opacity-90">
                These permissions control authority strictly inside {label.toLowerCase()} domains, decoupled from federal and regional permissions.
              </p>
            </div>
          </div>
          <StatsComponent stats={permissionStats} />
          <div className="w-full bg-white dark:bg-card border border-border rounded-lg shadow-sm">
            <div className="p-6 border-b flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-primary flex items-center gap-2">
                  <MapPin className="h-5 w-5 text-indigo-600" />
                  {label} Permissions Catalog
                </h2>
                <p className="text-sm text-muted-foreground mt-1">
                  {permissionStats.total} total permissions • {permissionStats.active} active • {permissionStats.inactive} inactive
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {sideActionTabs.map((action, index) => (
                  <Button
                    key={index}
                    type="button"
                    variant={action.variant || "default"}
                    size={action.size || "default"}
                    onClick={action.onClick}
                    className="flex items-center space-x-2"
                  >
                    {action.icon && <span className="h-4 w-4">{action.icon}</span>}
                    <span>{action.label}</span>
                  </Button>
                ))}
              </div>
              <div className="relative w-full lg:w-72">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder={`Search ${label.toLowerCase()} permissions...`}
                  value={permSearchQuery}
                  onChange={(e) => setPermSearchQuery(e.target.value)}
                  className="pl-9 text-xs"
                />
              </div>
            </div>
            <div className="p-6">
              {isPermissionsLoading ? (
                <PermissionSkeleton />
              ) : groupedPermissions.length === 0 ? (
                <EmptyState title="No permissions found" description="No permissions match your filter." />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                  {groupedPermissions.map((group) => (
                    <ResourceGroupComponent
                      key={group.resource}
                      group={group}
                      onToggle={handleTogglePermission}
                      isToggling={isTogglingPermission}
                      onToggleExpand={(r) => setExpandedResource((prev) => (prev === r ? null : r))}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: UI CONFIGURATION & BRANDING */}
      {activeTab === "branding" && (
        <div className="space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-card p-6 rounded-lg border shadow-xs">
            <div>
              <h2 className="text-xl font-bold text-primary flex items-center gap-2">
                <Palette className="h-5 w-5 text-primary" />
                {label} UI &amp; System Branding
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                Configure custom branding, official authority logo, and theme colors for {unit.name}.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {sideActionTabs.map((action, index) => (
                <Button
                  key={index}
                  type="button"
                  variant={action.variant || "default"}
                  size={action.size || "default"}
                  onClick={action.onClick}
                  className="flex items-center space-x-2"
                >
                  {action.icon && <span className="h-4 w-4">{action.icon}</span>}
                  <span>{action.label}</span>
                </Button>
              ))}
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <Card className="border shadow-sm">
                <CardHeader>
                  <CardTitle className="text-base font-semibold flex items-center gap-2">
                    <Palette className="h-5 w-5 text-primary" />
                    System Identity &amp; UI Configuration
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Customize portal display names, logo, and theme palette for {unit.name}.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleSaveBranding} className="space-y-5">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold">Full System Name</label>
                        <Input
                          value={systemFullName}
                          onChange={(e) => setSystemFullName(e.target.value)}
                          placeholder={`${unit.name} ${label} PMS`}
                          disabled={!canUpdateBranding}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold">Short Name / Initials</label>
                        <Input
                          value={systemShortName}
                          onChange={(e) => setSystemShortName(e.target.value)}
                          placeholder={`${unit.code} PMS`}
                          disabled={!canUpdateBranding}
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold">System Tagline</label>
                      <Input
                        value={systemTagline}
                        onChange={(e) => setSystemTagline(e.target.value)}
                        placeholder={`${label} Planning and Reporting`}
                        disabled={!canUpdateBranding}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <LogoUploadField
                        label={`Official ${label} Logo`}
                        value={logoPrimaryPath}
                        onChange={(val) => setLogoPrimaryPath(val)}
                        disabled={!canUpdateBranding}
                        successMessage="Logo uploaded successfully"
                        errorMessage="Failed to upload logo"
                      />
                    </div>
                    <div className="grid gap-4 sm:grid-cols-3 pt-2">
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold">Primary Color</label>
                        <div className="flex items-center gap-2">
                          <input type="color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} disabled={!canUpdateBranding} className="h-9 w-12 rounded cursor-pointer border" />
                          <Input value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} disabled={!canUpdateBranding} className="font-mono text-xs uppercase" />
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold">Secondary Color</label>
                        <div className="flex items-center gap-2">
                          <input type="color" value={secondaryColor} onChange={(e) => setSecondaryColor(e.target.value)} disabled={!canUpdateBranding} className="h-9 w-12 rounded cursor-pointer border" />
                          <Input value={secondaryColor} onChange={(e) => setSecondaryColor(e.target.value)} disabled={!canUpdateBranding} className="font-mono text-xs uppercase" />
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold">Accent Color</label>
                        <div className="flex items-center gap-2">
                          <input type="color" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} disabled={!canUpdateBranding} className="h-9 w-12 rounded cursor-pointer border" />
                          <Input value={accentColor} onChange={(e) => setAccentColor(e.target.value)} disabled={!canUpdateBranding} className="font-mono text-xs uppercase" />
                        </div>
                      </div>
                    </div>
                    {canUpdateBranding && (
                      <div className="pt-2 flex justify-end">
                        <Button type="submit" disabled={isUpdatingBranding} className="gap-2">
                          {isUpdatingBranding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                          Save UI Configuration
                        </Button>
                      </div>
                    )}
                  </form>
                </CardContent>
              </Card>
            </div>

            {/* Live Portal Preview Card */}
            <Card className="border shadow-sm h-fit">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold">Live Portal Preview</CardTitle>
                <CardDescription className="text-xs">
                  Preview of how {unit.name} portal header appears to its users.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg overflow-hidden border">
                  <div className="p-4 text-white flex items-center gap-3" style={{ backgroundColor: primaryColor }}>
                    {logoPrimaryPath ? (
                      <Image
                        src={getFileUrl(logoPrimaryPath) || "/logo-only.png"}
                        alt={unit.name}
                        width={36}
                        height={36}
                        className="rounded bg-white/90 p-0.5 object-contain"
                      />
                    ) : (
                      <div className="h-9 w-9 rounded bg-white/20 flex items-center justify-center font-bold text-xs">
                        {systemShortName || unit.code}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="font-bold text-sm truncate">
                        {systemFullName || `${unit.name} ${label} PMS`}
                      </div>
                      <div className="text-[11px] opacity-85 truncate">
                        {systemTagline || `${label} Planning & Reporting`}
                      </div>
                    </div>
                  </div>
                  <div className="p-3 bg-background flex items-center justify-between text-xs">
                    <span className="font-medium" style={{ color: secondaryColor }}>
                      Navigation Theme
                    </span>
                    <span className="px-2 py-0.5 rounded text-white text-[11px] font-semibold" style={{ backgroundColor: accentColor }}>
                      Accent
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 6: EXTERNAL STRUCTURE SUBTREE */}
      {activeTab === "external" && unitLevel === "zone" && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <div>
              <CardTitle className="text-base">{pluralizeUnitLabel(labels.woredaLabel)} under {unit.name}</CardTitle>
              <CardDescription className="text-xs">
                Oversee and drill down into {pluralizeUnitLabel(labels.woredaLabel).toLowerCase()} managed by {unit.name}.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              {canManageStructure && unit.is_active !== false && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setChildUnitName("");
                    setChildUnitCode("");
                    setChildUnitDescription("");
                    setIsChildUnitModalOpen(true);
                  }}
                  className="gap-1.5 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add {labels.woredaLabel}</span>
                </Button>
              )}
              {sideActionTabs.map((action, index) => (
                <Button key={index} type="button" variant={action.variant || "outline"} size="sm" onClick={action.onClick} className="gap-1.5 text-xs">
                  {action.icon}
                  <span>{action.label}</span>
                </Button>
              ))}
            </div>
          </CardHeader>
          <CardContent>
            {subTree && (
              <ExternalStructureTree
                roots={[subTree]}
                fixedRootId={unitId}
                manageableParentId={canManageStructure ? unitId : null}
                canCreate={canManageStructure}
                onAdd={() => {
                  setChildUnitName("");
                  setChildUnitCode("");
                  setChildUnitDescription("");
                  setIsChildUnitModalOpen(true);
                }}
                onView={goUnit}
              />
            )}
          </CardContent>
        </Card>
      )}

      <Dialog open={isChildUnitModalOpen} onOpenChange={setIsChildUnitModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add {labels.woredaLabel} under {unit.name}</DialogTitle>
            <DialogDescription className="text-xs">
              Create a new {labels.woredaLabel.toLowerCase()} directly below {unit.name}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold">Name *</label>
              <Input
                value={childUnitName}
                onChange={(e) => setChildUnitName(e.target.value)}
                placeholder={`${labels.woredaLabel} name`}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">Code *</label>
              <Input
                value={childUnitCode}
                onChange={(e) => setChildUnitCode(e.target.value.toUpperCase())}
                placeholder="Unique short code"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">Description</label>
              <textarea
                value={childUnitDescription}
                onChange={(e) => setChildUnitDescription(e.target.value)}
                rows={2}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsChildUnitModalOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={isCreatingChildUnit}
              onClick={async () => {
                if (!childUnitName.trim() || !childUnitCode.trim()) {
                  actionFeedback.error("Name and code are required.");
                  return;
                }
                try {
                  await createChildUnit({
                    parentId: unitId,
                    data: {
                      name: childUnitName.trim(),
                      code: childUnitCode.trim(),
                      description: childUnitDescription.trim() || null,
                    },
                  }).unwrap();
                  actionFeedback.success(`${labels.woredaLabel} created.`);
                  setIsChildUnitModalOpen(false);
                } catch (err: any) {
                  actionFeedback.error(err?.data?.message || "Failed to create unit.");
                }
              }}
            >
              {isCreatingChildUnit ? "Creating..." : `Create ${labels.woredaLabel}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* TAB 7: REPORTING OVERSIGHT */}
      {activeTab === "reporting" && (
        <TableLayout
          title={`National Reporting (${assignments.length})`}
          description={`Assigned national reporting indicators for ${unit.name}.`}
          sideActions={sideActionTabs}
          showSearch={false}
        >
          {nrLoading ? (
            <Loading01 />
          ) : !assignments.length ? (
            <p className="text-sm text-muted-foreground">No national reporting assignments.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Indicator</TableHead>
                  <TableHead>Annual Target</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {assignments.map((a: any) => (
                  <TableRow key={a.assignment_id}>
                    <TableCell className="font-medium">{a.requirement?.name || a.requirement_id}</TableCell>
                    <TableCell>{fmt(a.annual_target)}</TableCell>
                    <TableCell>{a.status}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </TableLayout>
      )}

      {/* TAB 8: ISSUES OVERSIGHT */}
      {activeTab === "issues" && (
        <TableLayout
          title="Issues Oversight"
          description={`Issues reported or escalated within ${unit.name}.`}
          sideActions={sideActionTabs}
          showSearch={false}
        >
          {issuesLoading ? (
            <Loading01 />
          ) : !(issues as any)?.data?.length ? (
            <p className="text-sm text-muted-foreground">No issues logged for this unit.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(issues as any).data.map((i: any) => (
                  <TableRow key={i.issue_id}>
                    <TableCell className="font-medium">{i.title}</TableCell>
                    <TableCell>{i.status}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </TableLayout>
      )}

      {/* Department Modal */}
      <Dialog open={isDeptModalOpen} onOpenChange={setIsDeptModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingDept ? "Edit Department" : "Add Department"}</DialogTitle>
            <DialogDescription className="text-xs">
              Configure a department inside {unit.name}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveDept} className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold">Department Name *</label>
              <Input value={deptName} onChange={(e) => setDeptName(e.target.value)} required />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsDeptModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isCreatingDept || isUpdatingDept}>
                {editingDept ? "Update" : "Create"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ===================== USER CREATE / EDIT MODAL (matching RegionDetail) ===================== */}
      <Dialog open={isUserModalOpen} onOpenChange={setIsUserModalOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingUser
                ? `Edit ${label} Account: ${editingUser.full_name}`
                : `Create ${label} Account for ${unit.name}`}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveUser} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">
                Full Name <span className="text-destructive">*</span>
              </label>
              <Input
                placeholder="e.g. Almaz Tadesse"
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">
                Email Address <span className="text-destructive">*</span>
              </label>
              <Input
                type="email"
                placeholder="e.g. almaz@zone-mining.gov.et"
                value={userEmail}
                onChange={(e) => setUserEmail(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Phone Number</label>
              <Input
                placeholder="e.g. +251 91 123 4567"
                value={userPhone}
                onChange={(e) => setUserPhone(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Assigned Department</label>
              <select
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                value={userDeptId}
                onChange={(e) => setUserDeptId(e.target.value)}
              >
                <option value="">Unit Wide (Unassigned to specific department)</option>
                {departments.map((s) => (
                  <option key={s.regional_structure_id} value={s.regional_structure_id}>
                    {"— ".repeat((s.level || 1) - 1)} {s.name} (Level {s.level})
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-muted-foreground">
                Confined strictly to departments within {unit.name}.
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Shield className="h-4 w-4 text-primary" />
                  Assignable {label} Roles
                </span>
                <span className="text-[11px] text-muted-foreground font-normal">
                  {selectedRoleIds.length} role(s) selected
                </span>
              </label>
              <div className="max-h-36 overflow-y-auto space-y-1.5 rounded-md border p-2.5 bg-muted/20">
                {(scopedRoles as any[]).length === 0 ? (
                  <div className="text-xs text-muted-foreground">No {label.toLowerCase()} roles configured</div>
                ) : (
                  (scopedRoles as any[]).map((r: any) => (
                    <label
                      key={r.role_id}
                      className="flex items-center gap-2.5 text-xs cursor-pointer hover:bg-muted/40 p-1.5 rounded transition-colors"
                    >
                      <input
                        type="checkbox"
                        checked={selectedRoleIds.includes(r.role_id)}
                        onChange={() =>
                          setSelectedRoleIds((prev) =>
                            prev.includes(r.role_id)
                              ? prev.filter((id) => id !== r.role_id)
                              : [...prev, r.role_id]
                          )
                        }
                        className="rounded border-input text-primary focus:ring-primary"
                      />
                      <span className="font-semibold text-foreground">{r.name}</span>
                      {r.description && (
                        <span className="text-muted-foreground text-[11px] truncate">
                          — {r.description}
                        </span>
                      )}
                    </label>
                  ))
                )}
              </div>
            </div>

            {selectedRoleIds.length > 0 && (
              <div className="space-y-2 rounded-lg border border-indigo-200/80 bg-indigo-50/50 dark:bg-indigo-950/20 dark:border-indigo-800/60 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-indigo-950 dark:text-indigo-200 flex items-center gap-1.5">
                    <KeyRound className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                    Attached {label} Permissions ({attachedPermissions.length})
                  </span>
                  <span className="text-[10px] text-indigo-700 dark:text-indigo-300 font-medium">
                    Granted via selected {unitScope} role(s)
                  </span>
                </div>
                {attachedPermissions.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic">No permissions attached to selected role(s).</p>
                ) : (
                  <div className="flex flex-wrap gap-1 max-h-32 overflow-y-auto pt-1">
                    {attachedPermissions.map((p) => (
                      <span
                        key={`${p.resource}:${p.action}`}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-medium bg-white dark:bg-indigo-900/60 text-indigo-800 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800 shadow-2xs"
                      >
                        <span className="font-semibold">{p.resource}</span>:
                        <span>{p.action}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            <DialogFooter className="pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsUserModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isCreatingUser || isUpdatingUser}>
                {isCreatingUser || isUpdatingUser
                  ? "Saving..."
                  : editingUser
                  ? "Update Account"
                  : "Create Account"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Role Create / Edit Modal */}
      <Dialog open={isRoleModalOpen} onOpenChange={setIsRoleModalOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingRole ? `Edit ${label} Role` : `Create ${label} Role`}</DialogTitle>
            <DialogDescription className="text-xs">
              Configure a {unitScope}-scoped role using {permPrefix}* permissions for {unit.name}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveRole} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold">Role Name *</label>
                <Input value={roleName} onChange={(e) => setRoleName(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Description</label>
                <Input value={roleDescription} onChange={(e) => setRoleDescription(e.target.value)} />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-semibold">
                {label} Permissions ({rolePermIds.length} selected)
              </label>
              <div className="max-h-64 overflow-y-auto rounded-md border border-border p-3 space-y-3">
                {groupedPermissions.map((g) => (
                  <div key={g.resource} className="space-y-1.5">
                    <div className="text-xs font-bold uppercase text-primary">{g.resource}</div>
                    <div className="flex flex-wrap gap-2">
                      {g.permissions.map((p) => (
                        <label
                          key={p.permission_id}
                          className="inline-flex items-center gap-1.5 rounded border px-2 py-1 text-[11px] cursor-pointer hover:bg-muted/40"
                        >
                          <input
                            type="checkbox"
                            checked={rolePermIds.includes(p.permission_id)}
                            onChange={(e) =>
                              setRolePermIds((prev) =>
                                e.target.checked
                                  ? [...prev, p.permission_id]
                                  : prev.filter((x) => x !== p.permission_id)
                              )
                            }
                          />
                          <span>{p.action}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsRoleModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isCreatingRole || isUpdatingRole}>
                {editingRole ? "Update Role" : "Create Role"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

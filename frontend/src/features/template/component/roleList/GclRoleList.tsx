"use client";

import { useState } from "react";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import { ColumnDef } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Plus, Edit, Trash2, Shield, Building2, KeyRound } from "lucide-react";
import { useGetRolesQuery, useDeleteRoleMutation } from "@/redux/api/roleApi";
import type { Role } from "@/redux/types/roles";
import type { FilterField, ActionButton } from "@/types/tableLayout";
import { useRouter, useSearchParams } from "next/navigation";
import { actionFeedback } from "@/components/action-feedback";
import { matchesActiveInactiveFilter, matchesSearchQuery } from "@/utils/tableUtils";
import { useSession } from "next-auth/react";
import { usePermissions } from "@/hooks/usePermissions";
import { useAuth } from "@/hooks/use-auth";

export interface GclRoleListProps {
  hideLayout?: boolean;
  sideActions?: ActionButton[];
  readOnly?: boolean;
  basePath?: string;
  producerId?: string;
}

export default function GclRoleList({
  hideLayout = false,
  sideActions,
  readOnly = false,
  basePath,
  producerId: propProducerId,
}: GclRoleListProps = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session } = useSession();
  const { can } = usePermissions();
  const { roles: userRoles } = useAuth();
  const isSuperAdmin = userRoles?.some((r: any) => String(r).toLowerCase() === "super admin");

  const [statusFilter, setStatusFilter] = useState("");
  const searchQuery = searchParams.get("search") || "";
  const activeProducerId = propProducerId || (session?.user as any)?.gcl_producer_id;

  const { data = [], isLoading, refetch } = useGetRolesQuery({
    scope: "gcl_producer",
    ...(activeProducerId ? { gcl_producer_id: activeProducerId } : {}),
  } as any);

  const [deleteRole] = useDeleteRoleMutation();

  const newRolePath = basePath
    ? `${basePath}/new`
    : activeProducerId
    ? `/gcl-producers/${activeProducerId}/users/roles/new`
    : "/users/roles/new?scope=gcl_producer";

  const columns: ColumnDef<Role>[] = [
    {
      accessorKey: "name",
      header: "GCL Role Name",
      cell: ({ row }) => {
        const role = row.original;
        return (
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-teal-50 border border-teal-100 dark:bg-teal-950/40 dark:border-teal-900/50 flex items-center justify-center shrink-0">
              <Shield className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            </div>
            <div>
              <span className="font-semibold text-foreground hover:text-primary transition-colors">
                {role.name}
              </span>
              {role.description && (
                <p className="text-xs text-muted-foreground line-clamp-1">
                  {role.description}
                </p>
              )}
            </div>
          </div>
        );
      },
    },
    {
      accessorKey: "scope",
      header: "Domain / Scope",
      cell: () => (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-teal-50 text-teal-700 border border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800">
          <Building2 className="h-3 w-3" />
          GCL Producer
        </span>
      ),
    },
    {
      id: "permissions_count",
      header: "Permissions",
      cell: ({ row }) => {
        const count = row.original.rolePermissions?.length ?? 0;
        return (
          <Badge variant="secondary" className="font-mono text-xs gap-1">
            <KeyRound className="h-3 w-3" />
            {count}
          </Badge>
        );
      },
    },
    {
      accessorKey: "is_active",
      header: "Status",
      cell: ({ row }) => (
        <Badge variant={row.original.is_active ? "default" : "secondary"}>
          {row.original.is_active ? "Active" : "Inactive"}
        </Badge>
      ),
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => {
        const role = row.original;
        const canEdit =
          !readOnly &&
          (isSuperAdmin ||
            can("GCL_ROLES:UPDATE") ||
            can("GCL_ROLES:MANAGE") ||
            can("GCL_PRODUCERS:MANAGE")) &&
          Boolean((role as any).gcl_producer_id || isSuperAdmin);
        const canDelete =
          !readOnly &&
          (isSuperAdmin ||
            can("GCL_ROLES:DELETE") ||
            can("GCL_ROLES:MANAGE") ||
            can("GCL_PRODUCERS:MANAGE")) &&
          Boolean((role as any).gcl_producer_id);

        return (
          <div className="flex items-center gap-1">
            {canEdit && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                onClick={() =>
                  router.push(
                    basePath
                      ? `${basePath}/${role.role_id}`
                      : `/gcl-producers/${activeProducerId}/users/roles/${role.role_id}`
                  )
                }
                title="Edit Role"
              >
                <Edit className="h-4 w-4" />
              </Button>
            )}
            {canDelete && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                onClick={async () => {
                  if (!window.confirm(`Delete role "${role.name}"?`)) return;
                  try {
                    await deleteRole(role.role_id).unwrap();
                    actionFeedback.success("Role deleted.");
                    refetch();
                  } catch (err: any) {
                    actionFeedback.error(err?.data?.message || "Failed to delete role.");
                  }
                }}
                title="Delete Role"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  const filteredData = (data as Role[]).filter((r) => {
    if (!matchesActiveInactiveFilter(statusFilter, r.is_active)) return false;
    if (searchQuery && !`${r.name || ""} ${r.description || ""}`.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  });

  const filters: FilterField[] = [
    {
      key: "status",
      label: "Status",
      type: "select",
      options: [
        { label: "All", value: "" },
        { label: "Active", value: "active" },
        { label: "Inactive", value: "inactive" },
      ],
      value: statusFilter,
      onChange: (val) => setStatusFilter(String(val || "")),
    },
  ];

  const canCreate =
    !readOnly &&
    (isSuperAdmin ||
      can("GCL_ROLES:CREATE") ||
      can("GCL_ROLES:MANAGE") ||
      can("GCL_PRODUCERS:MANAGE"));

  const actions: ActionButton[] = [
    ...(canCreate
      ? [
          {
            label: "Create GCL Role",
            icon: <Plus className="h-4 w-4" />,
            variant: "default" as const,
            onClick: () => router.push(newRolePath),
          },
        ]
      : []),
    ...(sideActions || []),
  ];

  if (hideLayout) {
    return <DataTable columns={columns} data={filteredData} isLoading={isLoading} />;
  }

  return (
    <TableLayout
      title="GCL Role Management"
      description="Create and manage GCL-scoped roles with permissions restricted to the GCL Producers domain."
      filters={filters}
      actions={actions}
    >
      <DataTable columns={columns} data={filteredData} isLoading={isLoading} />
    </TableLayout>
  );
}

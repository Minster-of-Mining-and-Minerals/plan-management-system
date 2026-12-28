"use client";

import { useState } from "react";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import { ColumnDef } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Download, Plus, Edit, Trash2, Eye, Lock } from "lucide-react";

import { useGetPermissionGroupsQuery, useDeletePermissionGroupMutation } from "@/redux/api/permissionGroupApi";
import { useGetGovernmentStructuresQuery } from "@/redux/api/governmentStructureApi";
import type { PermissionGroup } from "@/redux/types/permissionGroup";
import type { FilterField, ActionButton } from "@/types/tableLayout";
import { useRouter, useParams } from "next/navigation";
import { actionFeedback } from "@/components/action-feedback";
import { useSearchParams } from "next/navigation";
import { matchesActiveInactiveFilter, matchesSearchQuery } from "@/utils/tableUtils";
import { useStructureScope } from "@/hooks/useStructureScope";
import { withStructureQuery } from "@/utils/structureQueryUtils";
import { usePermissions } from "@/hooks/usePermissions";
import {
  PermissionGroupSectionConfig,
  STANDARD_PERMISSION_GROUP_CONFIG,
} from "./permissionGroupSectionConfig";

import { useSession } from "next-auth/react";

export interface PermissionGroupListProps {
  government_structure_id?: string;
  hideLayout?: boolean;
  sideActions?: ActionButton[];
  readOnly?: boolean;
  config?: PermissionGroupSectionConfig;
}

export default function PermissionGroupList({
  government_structure_id,
  hideLayout = false,
  sideActions,
  readOnly = false,
  config = STANDARD_PERMISSION_GROUP_CONFIG,
}: PermissionGroupListProps) {
  const { data: session } = useSession();
  const isRegional = config.groupKind === "regional";
  const isCompany = config.groupKind === "company";
  const isGclProducer = config.groupKind === "gcl_producer";
  const { id: paramId } = (useParams?.() as { id?: string }) || {};
  const regionalUserRegionId = session?.user?.region_id || (isRegional ? paramId : undefined);
  const companyUserCompanyId = session?.user?.company_id;
  const gclUserProducerId = (session?.user as any)?.gcl_producer_id || (isGclProducer ? paramId : undefined);

  const { isSuperAdmin, structureId: sessionStructureId } = useStructureScope();
  const { can } = usePermissions();
  const structureId = government_structure_id || sessionStructureId || undefined;
  const canCreate = isSuperAdmin || can(config.createPermission) || (isGclProducer && (can("GCL_USERS:MANAGE") || can("GCL_PRODUCERS:MANAGE")));
  const canUpdate = isSuperAdmin || can(config.updatePermission) || (isGclProducer && (can("GCL_USERS:MANAGE") || can("GCL_PRODUCERS:MANAGE")));
  const canDelete = isSuperAdmin || can(config.deletePermission) || (isGclProducer && (can("GCL_USERS:MANAGE") || can("GCL_PRODUCERS:MANAGE")));
  const effectiveReadOnly = readOnly || !canUpdate;

  const queryArgs = {
    ...(structureId && !isRegional && !isCompany && !isGclProducer ? { government_structure_id: structureId } : {}),
    group_kind: config.groupKind,
    ...(isRegional && regionalUserRegionId ? { region_id: regionalUserRegionId } : {}),
    ...(isCompany && companyUserCompanyId ? { company_id: companyUserCompanyId } : {}),
    ...(isGclProducer && gclUserProducerId ? { gcl_producer_id: gclUserProducerId } : {}),
  };

  const shouldFetch = isRegional || isCompany || isGclProducer || Boolean(structureId || isSuperAdmin || sessionStructureId);

  const { data = [], isLoading, isError, refetch } = useGetPermissionGroupsQuery(
    shouldFetch ? queryArgs : undefined,
    {
      skip: !shouldFetch,
    }
  );
  const [deleteGroup] = useDeletePermissionGroupMutation();
  const router = useRouter();
  const searchParams = useSearchParams();
  const searchQuery = searchParams.get("search") || "";
  const [statusFilter, setStatusFilter] = useState("");
  const [sectorFilter, setSectorFilter] = useState("");

  const showSectorColumnAndFilter = !isRegional && !isCompany && !isGclProducer;
  const { data: sectors = [] } = useGetGovernmentStructuresQuery(undefined, {
    skip: !showSectorColumnAndFilter || Boolean(government_structure_id) || !isSuperAdmin,
  });

  const columns: ColumnDef<PermissionGroup>[] = [
    {
      accessorKey: "name",
      header: "Group Name",
      cell: ({ row }) => (
        <span className="flex items-center gap-2">
          <span className="font-medium text-blue-600">{row.getValue("name")}</span>
          {row.original.system_key && (
            <Badge variant="outline" className="gap-1 font-normal" title="Built-in group: only Super Admin can change it">
              <Lock className="h-3 w-3" /> Built-in
            </Badge>
          )}
        </span>
      ),
    },
    {
      accessorKey: "description",
      header: "Description",
    },
    ...(showSectorColumnAndFilter
      ? [
          {
            id: "sector",
            header: "Sector",
            accessorFn: (group: PermissionGroup) =>
              (group.structures || []).map((s) => s.name).join(", ") || "—",
            cell: ({ row }: { row: { original: PermissionGroup } }) => {
              const structs = row.original.structures || [];
              if (!structs.length) {
                return <span className="text-xs text-muted-foreground">—</span>;
              }
              return (
                <div className="flex flex-wrap gap-1">
                  {structs.map((s) => (
                    <Badge key={s.government_structure_id} variant="outline" className="font-normal">
                      {s.name}
                    </Badge>
                  ))}
                </div>
              );
            },
          } as ColumnDef<PermissionGroup>,
        ]
      : []),
    {
      accessorKey: "is_active",
      header: "Status",
      cell: ({ row }) => {
        const isActive = row.getValue("is_active") as boolean;
        return (
          <Badge variant={isActive ? "default" : "secondary"}>
            {isActive ? "Active" : "Inactive"}
          </Badge>
        );
      },
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => {
        const group = row.original;
        const viewPath = isRegional || isGclProducer
          ? `${config.basePath}/${group.permission_group_id}?mode=view`
          : withStructureQuery(
              `${config.basePath}/${group.permission_group_id}`,
              structureId,
              { mode: "view" }
            );
        const editPath = isRegional || isGclProducer
          ? `${config.basePath}/${group.permission_group_id}`
          : withStructureQuery(
              `${config.basePath}/${group.permission_group_id}`,
              structureId
            );
        const locked = Boolean(group.system_key);
        if (effectiveReadOnly || (locked && !isSuperAdmin)) {
          return (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => router.push(viewPath)}
              title="View Group"
            >
              <Eye className="h-4 w-4 text-blue-600" />
            </Button>
          );
        }
        return (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => router.push(editPath)}
              title="Edit Group"
            >
              <Edit className="h-4 w-4 text-blue-600" />
            </Button>
            {canDelete && !locked && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={async () => {
                  if (
                    await actionFeedback.confirm(
                      "Are you sure you want to delete this permission group?",
                      { destructive: true }
                    )
                  ) {
                    try {
                      await deleteGroup({
                        id: group.permission_group_id,
                        government_structure_id: structureId,
                      }).unwrap();
                      actionFeedback.success("Permission group deleted successfully");
                      refetch();
                    } catch (err: any) {
                      actionFeedback.error(err?.data?.message || "Failed to delete group");
                    }
                  }
                }}
                title="Delete Group"
              >
                <Trash2 className="h-4 w-4 text-red-600" />
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  const sectorOptions = (() => {
    const map = new Map<string, string>();
    (sectors as any[]).forEach((s) => {
      if (s?.government_structure_id && s?.name) {
        map.set(s.government_structure_id, s.name);
      }
    });
    data.forEach((group) => {
      (group.structures || []).forEach((s) => {
        if (s?.government_structure_id && s?.name) {
          map.set(s.government_structure_id, s.name);
        }
      });
    });
    return [
      { label: "All Sectors", value: "" },
      ...Array.from(map.entries()).map(([value, label]) => ({ label, value })),
    ];
  })();

  const filters: FilterField[] = [
    ...(showSectorColumnAndFilter && !government_structure_id
      ? [
          {
            key: "sector",
            label: "Sector",
            type: "select" as const,
            placeholder: "All Sectors",
            value: sectorFilter,
            onChange: setSectorFilter,
            options: sectorOptions,
          },
        ]
      : []),
    {
      key: "status",
      label: "Status",
      type: "multiselect",
      placeholder: "Select status",
      value: statusFilter,
      onChange: setStatusFilter,
      options: [
        { label: "Active", value: "active" },
        { label: "Inactive", value: "inactive" },
      ],
    },
  ];

  const actions: ActionButton[] =
    effectiveReadOnly || !canCreate
      ? []
      : [
          {
            label: "Export",
            icon: <Download className="h-4 w-4" />,
            variant: "outline",
            onClick: () => console.log("Export clicked"),
          },
          {
            label:
              config.groupKind === "special"
                ? "New Special Group"
                : config.groupKind === "regional"
                ? "New Regional Group"
                : "New Group",
            icon: <Plus className="h-4 w-4" />,
            variant: "default",
            onClick: () =>
              router.push(
                isRegional || isGclProducer
                  ? `${config.basePath}/new`
                  : withStructureQuery(`${config.basePath}/new`, structureId)
              ),
          },
        ];

  const filteredData = data.filter((group) => {
    if (!matchesActiveInactiveFilter(statusFilter, group.is_active)) return false;
    if (sectorFilter) {
      const hasSector = (group.structures || []).some(
        (s) => s.government_structure_id === sectorFilter
      );
      if (!hasSector) return false;
    }
    const sectorNames = (group.structures || []).map((s) => s.name).join(" ");
    return matchesSearchQuery(searchQuery, [group.name, group.description, sectorNames]);
  });

  return (
    <TableLayout
      title={hideLayout ? undefined : config.listTitle}
      description={
        hideLayout
          ? undefined
          : isRegional || isGclProducer
            ? config.listDescription
            : structureId
              ? `Groups assigned to this sector structure`
              : config.listDescription
      }
      actions={actions}
      sideActions={sideActions}
      filters={filters}
      filterColumnsPerRow={showSectorColumnAndFilter && !government_structure_id ? 3 : 2}
    >
      <DataTable
        columns={columns}
        data={filteredData}
        isLoading={isLoading}
        isError={isError}
        errorMessage="Failed to load permission groups."
        onRetry={refetch}
        resetKey={`${searchQuery}-${statusFilter}-${sectorFilter}-${structureId}-${config.groupKind}`}
      />
    </TableLayout>
  );
}

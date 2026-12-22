"use client";

import { useEffect, useMemo, useState } from "react";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import { ColumnDef } from "@tanstack/react-table";
import { ActiveStatusBadge } from "@/components/ui/active-status-badge";
import { Button } from "@/components/ui/button";
import { Download, Plus, Eye } from "lucide-react";
import type { FilterField, ActionButton } from "@/types/tableLayout";
import {
  useExportUsersMutation,
  useGetUsersQuery,
} from "@/redux/api/userApi";
import { User } from "@/redux/types/user";
import { CreateUserModal } from "@/components/common/modals/CreateUserModal";
import { UserAvatar } from "@/components/common/UserAvatar";
import { SectorLogo } from "@/components/common/SectorLogo";
import { useSearchParams } from "next/navigation";
import { useRouter } from "next/navigation";
import {
  matchesActiveInactiveFilter,
  matchesSearchQuery,
} from "@/utils/tableUtils";
import { useStructureScope } from "@/hooks/useStructureScope";
import { useGovernmentStructureListParams } from "@/hooks/useGovernmentStructureListParams";
import { useGetGovernmentStructuresQuery } from "@/redux/api/governmentStructureApi";
import { withStructureQuery } from "@/utils/structureQueryUtils";
import { useSelector } from "react-redux";
import type { RootState } from "@/redux/store";

const ALL_STRUCTURES_VALUE = "__all__";

export interface UserTableProps {
  sideActions?: ActionButton[];
  government_structure_node_id?: string;
  internal_structure_node_id?: string;
  readOnly?: boolean;
}

export default function UserTable({
  sideActions,
  government_structure_node_id,
  internal_structure_node_id,
  readOnly = false,
}: UserTableProps) {
  const searchParams = useSearchParams();
  const searchQuery = searchParams.get("search") || "";
  const queryStructureId = searchParams.get("government_structure_id") || "";
  const router = useRouter();
  const { isSuperAdmin, structureId: sessionStructureId } = useStructureScope();
  const isLoaded = useSelector((state: RootState) => state.auth.isLoaded);

  const isEmbedded = Boolean(government_structure_node_id);
  const [structureFilter, setStructureFilter] = useState(
    government_structure_node_id || queryStructureId || ""
  );

  useEffect(() => {
    if (government_structure_node_id) {
      setStructureFilter(government_structure_node_id);
      return;
    }
    if (queryStructureId) {
      setStructureFilter(queryStructureId);
    }
  }, [government_structure_node_id, queryStructureId]);

  useEffect(() => {
    if (isEmbedded) return;
    const params = new URLSearchParams(searchParams.toString());
    const current = params.get("government_structure_id") || "";
    if ((structureFilter || "") === current) return;
    if (structureFilter) {
      params.set("government_structure_id", structureFilter);
    } else {
      params.delete("government_structure_id");
    }
    router.replace(`${window.location.pathname}?${params.toString()}`);
  }, [structureFilter, isEmbedded, router, searchParams]);

  // Sector users only ever see their own sector's users (not child sectors);
  // administrators can pick any sector, or see everything with "All in scope".
  const effectiveStructureId =
    government_structure_node_id ||
    (isSuperAdmin ? structureFilter : sessionStructureId) ||
    undefined;

  const structureListParams = useGovernmentStructureListParams({ is_active: true });
  const { data: govStructures = [] } = useGetGovernmentStructuresQuery(
    structureListParams.params,
    { skip: isEmbedded || structureListParams.skip }
  );

  const canFilterBySector = !isEmbedded && isSuperAdmin;
  const showSectorColumn =
    !isEmbedded && !effectiveStructureId && canFilterBySector;

  const structureNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const structure of govStructures) {
      if (structure.government_structure_id) {
        map.set(structure.government_structure_id, structure.name);
      }
    }
    return map;
  }, [govStructures]);

  const structureLogoById = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const structure of govStructures) {
      if (structure.government_structure_id) {
        map.set(structure.government_structure_id, structure.logo_path ?? null);
      }
    }
    return map;
  }, [govStructures]);

  const columns: ColumnDef<User>[] = [
    {
      id: "avatar",
      header: "",
      cell: ({ row }) => (
        <UserAvatar
          name={row.original.full_name}
          profileImage={row.original.profile_image}
          className="h-9 w-9"
        />
      ),
    },
    {
      accessorKey: "full_name",
      header: "Full Name",
      cell: ({ row }) => (
        <span className="font-medium text-primary">{row.getValue("full_name")}</span>
      ),
    },
    {
      accessorKey: "email",
      header: "Email",
      cell: ({ row }) => <div>{row.getValue("email")}</div>,
    },
    {
      accessorKey: "phone_number",
      header: "Phone Number",
      cell: ({ row }) => <div>{row.getValue("phone_number")}</div>,
    },
    ...(showSectorColumn
      ? [
          {
            id: "structure",
            header: "Sector",
            accessorFn: (row: User) =>
              row.government_structure_id
                ? structureNameById.get(row.government_structure_id) || ""
                : "",
            cell: ({ row }: { row: { original: User } }) => {
              const structureId = row.original.government_structure_id;
              if (!structureId) {
                return <span className="text-sm text-muted-foreground">—</span>;
              }
              const name = structureNameById.get(structureId) || "—";
              const logoPath = structureLogoById.get(structureId) ?? null;
              return (
                <div className="flex items-center gap-2">
                  <SectorLogo name={name} logoPath={logoPath} size="sm" />
                  <span className="text-sm text-muted-foreground">{name}</span>
                </div>
              );
            },
          } as ColumnDef<User>,
        ]
      : []),
    {
      accessorKey: "is_active",
      header: "Status",
      cell: ({ row }) => {
        const isActive = row.getValue("is_active") as boolean;
        return <ActiveStatusBadge isActive={isActive} />;
      },
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => (
        <div className="flex items-center">
          <Button
            onClick={() =>
              router.push(
                withStructureQuery(
                  `/users/list/${row.original.user_id}`,
                  effectiveStructureId
                )
              )
            }
            variant="ghost"
            size="icon"
          >
            <Eye className="h-4 w-4" />
          </Button>
        </div>
      ),
    },
  ];

  const {
    data: users = [],
    isLoading,
    isError,
    refetch,
  } = useGetUsersQuery(
    {
      government_structure_id: effectiveStructureId,
      internal_structure_id: internal_structure_node_id,
      // A chosen sector means exactly that sector, without its child sectors.
      ...(effectiveStructureId ? { sector_scope: "self" as const } : {}),
    },
    { skip: !isLoaded || (!isSuperAdmin && !sessionStructureId) }
  );

  const [exportUsers, { isLoading: exportLoading }] = useExportUsersMutation();
  const [statusFilter, setStatusFilter] = useState("");
  const [isModalOpen, setModalOpen] = useState(false);

  const filteredData = users.filter((user) => {
    if (!matchesActiveInactiveFilter(statusFilter, user.is_active)) return false;
    return matchesSearchQuery(searchQuery, [
      user.full_name,
      user.email,
      user.phone_number,
    ]);
  });

  const filters: FilterField[] = [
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
    ...(canFilterBySector
      ? [
          {
            key: "government_structure_id",
            label: "Sector Structure",
            type: "select" as const,
            placeholder: "All in scope",
            value: structureFilter || ALL_STRUCTURES_VALUE,
            onChange: (value: string) =>
              setStructureFilter(value === ALL_STRUCTURES_VALUE ? "" : value),
            options: [
              { label: "All in scope", value: ALL_STRUCTURES_VALUE },
              ...govStructures.map((structure) => ({
                label: structure.name,
                value: structure.government_structure_id!,
              })),
            ],
          },
        ]
      : []),
  ];

  const actions: ActionButton[] = readOnly
    ? []
    : [
        {
          label: "Export",
          icon: <Download className="h-4 w-4" />,
          variant: "outline",
          loading: exportLoading,
          onClick: async () => {
            try {
              const blob = await exportUsers().unwrap();
              const url = window.URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = "users.csv";
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              window.URL.revokeObjectURL(url);
            } catch (err) {
              console.error("Export failed", err);
            }
          },
        },
        {
          label: "New User",
          icon: <Plus className="h-4 w-4" />,
          variant: "default",
          onClick: () => setModalOpen(true),
        },
      ];

  return (
    <>
      <TableLayout
        title={isEmbedded ? undefined : "User Management"}
        // description={
        //   isEmbedded
        //     ? undefined
        //     : effectiveStructureId
        //       ? "Users in the selected sector structure"
        //       : isSuperAdmin
        //         ? "View and manage users"
        //         : "Users in your sector and child sectors"
        // }
        actions={actions}
        sideActions={sideActions}
        filters={filters}
        filterColumnsPerRow={canFilterBySector ? 2 : 1}
      >
        <DataTable
          columns={columns}
          data={filteredData}
          isLoading={isLoading}
          isError={isError}
          errorMessage="Failed to load users."
          onRetry={refetch}
          resetKey={`${searchQuery}-${statusFilter}-${effectiveStructureId}-${internal_structure_node_id}`}
        />
      </TableLayout>
      {!readOnly && (
        <CreateUserModal
          government_structure_id={effectiveStructureId}
          internal_structure_id={internal_structure_node_id}
          isOpen={isModalOpen}
          onClose={() => setModalOpen(false)}
        />
      )}
    </>
  );
}

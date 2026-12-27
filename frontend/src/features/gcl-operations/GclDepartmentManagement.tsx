"use client";

import { useState, useMemo } from "react";
import { useSession } from "next-auth/react";
import { ColumnDef } from "@tanstack/react-table";
import {
  Building2,
  Plus,
  Trash2,
  Edit,
  Layers,
  Users,
  Search,
  Filter,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ActiveStatusBadge } from "@/components/ui/active-status-badge";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  useGetGclStructuresQuery,
  useCreateGclStructureMutation,
  useUpdateGclStructureMutation,
  useDeleteGclStructureMutation,
  type GclStructure,
} from "@/redux/api/gclApi";
import { actionFeedback } from "@/components/action-feedback";
import { usePermissions } from "@/hooks/usePermissions";
import { useAuth } from "@/hooks/use-auth";
import { sortStructuresByTreeDepth } from "@/utils/structureTreeOrderUtils";
import GclStructureHierarchy from "./GclStructureHierarchy";
import type { FilterField, ActionButton } from "@/types/tableLayout";
import Loading01 from "@/features/template/component/Loading/Loading01";

export function GclDepartmentManagement({
  producerId: propProducerId,
  producerName,
  sideActions,
  readOnly = false,
  hideHeaderCard = false,
}: {
  producerId?: string;
  producerName?: string;
  sideActions?: ActionButton[];
  readOnly?: boolean;
  hideHeaderCard?: boolean;
}) {
  const { data: session } = useSession();
  const producerId = propProducerId || (session?.user as any)?.gcl_producer_id || "";

  const { can } = usePermissions();
  const { roles: userRoles } = useAuth();
  const isSuperAdmin = userRoles?.some((r) => String(r).toLowerCase() === "super admin");

  const canCreate = !readOnly && (can("GCL_STRUCTURES:CREATE") || can("GCL_STRUCTURES:MANAGE") || can("GCL_PRODUCERS:MANAGE") || isSuperAdmin);
  const canUpdate = !readOnly && (can("GCL_STRUCTURES:UPDATE") || can("GCL_STRUCTURES:MANAGE") || can("GCL_PRODUCERS:MANAGE") || isSuperAdmin);
  const canDelete = !readOnly && (can("GCL_STRUCTURES:DELETE") || can("GCL_STRUCTURES:MANAGE") || can("GCL_PRODUCERS:MANAGE") || isSuperAdmin);

  // Hierarchy view by default; toggleable to Tabular DataTable
  const [toggleHierarchyView, setToggleHierarchyView] = useState(true);
  const [deptStatusFilter, setDeptStatusFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const {
    data: structures = [],
    isLoading,
    refetch,
  } = useGetGclStructuresQuery(producerId, { skip: !producerId });

  const [createStructure, { isLoading: isCreating }] = useCreateGclStructureMutation();
  const [updateStructure, { isLoading: isUpdating }] = useUpdateGclStructureMutation();
  const [deleteStructure] = useDeleteGclStructureMutation();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<GclStructure | null>(null);
  const [deptName, setDeptName] = useState("");
  const [deptCode, setDeptCode] = useState("");
  const [deptParentId, setDeptParentId] = useState("");
  const [deptDesc, setDeptDesc] = useState("");
  const [isParentLocked, setIsParentLocked] = useState(false);

  const handleOpenAddModal = (parentId?: string) => {
    setEditingDept(null);
    setDeptName("");
    setDeptCode("");
    setDeptParentId(parentId || "");
    setDeptDesc("");
    setIsParentLocked(Boolean(parentId));
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (dept: GclStructure) => {
    setEditingDept(dept);
    setDeptName(dept.name);
    setDeptCode(dept.code || "");
    setDeptParentId(dept.parent_id || "");
    setDeptDesc(dept.description || "");
    setIsParentLocked(false);
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deptName.trim() || !producerId) return;
    try {
      if (editingDept) {
        await updateStructure({
          producerId,
          structureId: editingDept.gcl_structure_id,
          data: {
            name: deptName.trim(),
            code: deptCode.trim() || undefined,
            description: deptDesc.trim() || undefined,
          },
        }).unwrap();
        actionFeedback.success("Department updated.");
      } else {
        await createStructure({
          producerId,
          data: {
            name: deptName.trim(),
            code: deptCode.trim() || undefined,
            parent_id: deptParentId || null,
            description: deptDesc.trim() || undefined,
          },
        }).unwrap();
        actionFeedback.success("Department created.");
      }
      setIsModalOpen(false);
      refetch();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to save department.");
    }
  };

  const handleDelete = async (dept: GclStructure) => {
    if (!producerId) return;
    if (!(await actionFeedback.confirm(`Delete department "${dept.name}"?`, { destructive: true }))) return;
    try {
      await deleteStructure({ producerId, structureId: dept.gcl_structure_id }).unwrap();
      actionFeedback.success("Department deleted.");
      refetch();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to delete department.");
    }
  };

  const filteredData = useMemo(() => {
    const filtered = structures.filter((s) => {
      if (deptStatusFilter === "active" && !s.is_active) return false;
      if (deptStatusFilter === "inactive" && s.is_active) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${s.name} ${s.code || ""} ${s.description || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return sortStructuresByTreeDepth(
      filtered.map((s) => ({ ...s, id: s.gcl_structure_id }))
    );
  }, [structures, deptStatusFilter, searchQuery]);

  const columns: ColumnDef<GclStructure>[] = [
    {
      accessorKey: "name",
      header: "Department",
      cell: ({ row }) => {
        const s = row.original;
        const indent = Math.max(0, (s.level || 1) - 1) * 18;
        return (
          <div className="flex items-center gap-2" style={{ paddingLeft: `${indent}px` }}>
            <Building2 className="h-4 w-4 text-teal-600 shrink-0" />
            <div>
              <p className="font-semibold text-xs text-foreground">{s.name}</p>
              {s.code && <p className="text-[11px] font-mono text-muted-foreground">{s.code}</p>}
            </div>
          </div>
        );
      },
    },
    {
      id: "parent",
      header: "Parent Unit",
      cell: ({ row }) => {
        const parent = structures.find((x) => x.gcl_structure_id === row.original.parent_id);
        return <span className="text-xs text-muted-foreground">{parent?.name || "Top-Level"}</span>;
      },
    },
    {
      accessorKey: "level",
      header: "Level",
      cell: ({ row }) => <span className="text-xs font-mono">L{row.original.level || 1}</span>,
    },
    {
      id: "users",
      header: "Users",
      cell: ({ row }) => (
        <span className="inline-flex items-center gap-1 text-xs">
          <Users className="h-3.5 w-3.5 text-muted-foreground" />
          {row.original.users?.length || 0}
        </span>
      ),
    },
    {
      accessorKey: "is_active",
      header: "Status",
      cell: ({ row }) => <ActiveStatusBadge isActive={row.original.is_active} />,
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => {
        const dept = row.original;
        return (
          <div className="flex items-center gap-1">
            {canCreate && (
              <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-primary" onClick={() => handleOpenAddModal(dept.gcl_structure_id)} title="Add Sub-department">
                <Plus className="h-3.5 w-3.5" />
              </Button>
            )}
            {canUpdate && (
              <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => handleOpenEditModal(dept)} title="Edit">
                <Edit className="h-3.5 w-3.5" />
              </Button>
            )}
            {canDelete && (
              <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-destructive" onClick={() => handleDelete(dept)} title="Delete">
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  const filters: FilterField[] = [
    {
      key: "status",
      label: "Status",
      type: "select",
      placeholder: "All statuses",
      value: deptStatusFilter,
      onChange: setDeptStatusFilter,
      options: [
        { label: "Active", value: "active" },
        { label: "Inactive", value: "inactive" },
      ],
    },
  ];

  const actions: ActionButton[] = [
    {
      label: toggleHierarchyView ? "Tabular View" : "Hierarchy View",
      icon: <Layers className="h-4 w-4" />,
      variant: "outline",
      onClick: () => setToggleHierarchyView((v) => !v),
    },
    ...(canCreate
      ? [
          {
            label: "New Department",
            icon: <Plus className="h-4 w-4" />,
            variant: "default" as const,
            onClick: () => handleOpenAddModal(),
          },
        ]
      : []),
    ...(sideActions || []),
  ];

  if (isLoading) return <Loading01 />;

  return (
    <div className="space-y-4">
      {!hideHeaderCard && (
        <Card>
          <CardHeader className="pb-3 flex flex-row items-center justify-between gap-4">
            <div>
              <CardTitle className="text-lg font-bold">
                {producerName ? `${producerName} — Departments` : "Departments Management"}
              </CardTitle>
              <CardDescription className="text-xs">
                Organizational hierarchy and tabular view of internal GCL departments.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 text-xs"
                onClick={() => setToggleHierarchyView((v) => !v)}
              >
                <Layers className="h-3.5 w-3.5" />
                {toggleHierarchyView ? "Tabular View" : "Hierarchy View"}
              </Button>
              {canCreate && (
                <Button size="sm" className="gap-1.5 text-xs" onClick={() => handleOpenAddModal()}>
                  <Plus className="h-3.5 w-3.5" />
                  New Department
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            {toggleHierarchyView ? (
              <GclStructureHierarchy
                data={filteredData}
                isLoading={isLoading}
                producerName={producerName}
                onAddChild={handleOpenAddModal}
                onEdit={handleOpenEditModal}
                canAddChild={canCreate}
                canUpdate={canUpdate}
              />
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[200px] max-w-xs">
                    <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                    <Input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search departments..."
                      className="h-8 pl-8 text-xs"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Filter className="h-3.5 w-3.5 text-muted-foreground" />
                    <select
                      value={deptStatusFilter}
                      onChange={(e) => setDeptStatusFilter(e.target.value)}
                      className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                    >
                      <option value="">All Statuses</option>
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                    </select>
                  </div>
                </div>
                <DataTable columns={columns} data={filteredData} defaultPageSize={10} />
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {hideHeaderCard && (
        <TableLayout
          title="Departments"
          description="Manage departmental hierarchy and organization."
          filters={filters}
          filterColumnsPerRow={1}
          actions={actions}
          showToggleHierarchyNode={true}
          toggleHierarchyNode={toggleHierarchyView}
          setToggleHierarchyNode={setToggleHierarchyView}
          showSearch={true}
        >
          {toggleHierarchyView ? (
            <GclStructureHierarchy
              data={filteredData}
              isLoading={isLoading}
              producerName={producerName}
              onAddChild={handleOpenAddModal}
              onEdit={handleOpenEditModal}
              canAddChild={canCreate}
              canUpdate={canUpdate}
            />
          ) : (
            <DataTable columns={columns} data={filteredData} defaultPageSize={10} />
          )}
        </TableLayout>
      )}

      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-[460px]">
          <form onSubmit={handleSave} className="space-y-3">
            <DialogHeader>
              <DialogTitle>{editingDept ? "Edit Department" : "Create Department"}</DialogTitle>
            </DialogHeader>
            <div className="space-y-1">
              <Label className="text-xs">Department Name *</Label>
              <Input value={deptName} onChange={(e) => setDeptName(e.target.value)} required className="h-9 text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Code</Label>
              <Input value={deptCode} onChange={(e) => setDeptCode(e.target.value)} className="h-9 text-xs font-mono" />
            </div>
            {!editingDept && (
              <div className="space-y-1">
                <Label className="text-xs">Parent Department</Label>
                <select
                  value={deptParentId}
                  onChange={(e) => setDeptParentId(e.target.value)}
                  disabled={isParentLocked}
                  className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  <option value="">Top-Level Department</option>
                  {structures.map((d) => (
                    <option key={d.gcl_structure_id} value={d.gcl_structure_id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="space-y-1">
              <Label className="text-xs">Description</Label>
              <Textarea value={deptDesc} onChange={(e) => setDeptDesc(e.target.value)} rows={2} className="text-xs" />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setIsModalOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={isCreating || isUpdating}>
                {editingDept ? "Save Changes" : "Create Department"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

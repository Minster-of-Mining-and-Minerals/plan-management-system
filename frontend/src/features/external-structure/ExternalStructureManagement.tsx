"use client";

import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { useRouter } from "@/i18n/navigation";
import { Network, Plus, ListTree, Table2, UserPlus, Eye, Pencil, Settings2, Download, Power } from "lucide-react";
import { ColumnDef } from "@tanstack/react-table";
import { ActiveStatusBadge } from "@/components/ui/active-status-badge";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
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
import { actionFeedback } from "@/components/action-feedback";
import { usePermissions } from "@/hooks/usePermissions";
import { useAuth } from "@/hooks/use-auth";
import {
  useGetRegionByIdQuery,
  useGetExternalStructureQuery,
  useCreateExternalUnitMutation,
  useUpdateExternalUnitMutation,
  useSetExternalUnitStatusMutation,
  useDeleteExternalUnitMutation,
  useGetRegionalRolesQuery,
  useUpdateStructurePreferencesMutation,
} from "@/redux/api/regionApi";
import { useGetRolesQuery } from "@/redux/api/roleApi";
import { useCreateUserMutation } from "@/redux/api/userApi";
import type { ExternalUnitNode } from "@/redux/types/region";
import { getUnitLevelLabel, pluralizeUnitLabel, resolveStructureLabels } from "@/lib/structureLabels";
import Loading01 from "@/features/template/component/Loading/Loading01";
import ExternalStructureTree from "./ExternalStructureTree";

function flatten(node: ExternalUnitNode | undefined, depth = 0, out: (ExternalUnitNode & { depth: number })[] = []) {
  if (!node) return out;
  out.push({ ...node, depth });
  node.children?.forEach((c) => flatten(c, depth + 1, out));
  return out;
}

export default function ExternalStructureManagement() {
  const params = useParams<{ id: string }>();
  const { data: session } = useSession();
  const router = useRouter();
  const unitId = params?.id || session?.user?.region_id || "";

  const { can } = usePermissions();
  const { roles: userRoles } = useAuth();
  const isSuperAdmin = userRoles?.some((r) => String(r).toLowerCase() === "super admin");
  const isRegionalAdmin = userRoles?.some((r) => /admin/i.test(String(r)));
  const canManage = can("REGIONAL_EXTERNAL_STRUCTURE:MANAGE") || !!isSuperAdmin;
  const canCreate = canManage || can("REGIONAL_EXTERNAL_STRUCTURE:CREATE");
  const canUpdate = canManage || can("REGIONAL_EXTERNAL_STRUCTURE:UPDATE");
  const canDelete = canManage || can("REGIONAL_EXTERNAL_STRUCTURE:DELETE");
  const canConfigurePrefs = canManage || canUpdate || canCreate || !!isRegionalAdmin;

  const { data: unit } = useGetRegionByIdQuery(unitId, { skip: !unitId });
  const { data: tree, isLoading } = useGetExternalStructureQuery(unitId, { skip: !unitId });
  const [createUnit, { isLoading: isCreating }] = useCreateExternalUnitMutation();
  const [updateUnit, { isLoading: isUpdating }] = useUpdateExternalUnitMutation();
  const [setStatus] = useSetExternalUnitStatusMutation();
  const [deleteUnit] = useDeleteExternalUnitMutation();
  const [updatePrefs, { isLoading: isSavingPrefs }] = useUpdateStructurePreferencesMutation();
  const [createUser, { isLoading: isCreatingUser }] = useCreateUserMutation();
  const [adminFor, setAdminFor] = useState<ExternalUnitNode | null>(null);
  const { data: roles = [] } = useGetRegionalRolesQuery(unitId ? { region_id: unitId } : undefined);
  const { data: childScopedRoles = [] } = useGetRolesQuery(
    {
      scope: adminFor?.unit_level === "woreda" ? "woreda" : "zone",
      ...(adminFor?.region_id ? { region_id: adminFor.region_id } : {}),
    },
    { skip: !adminFor }
  );
  // Units below use roles scoped to their level (zone or woreda), falling back to shared template roles
  const sharedRoles = useMemo(() => {
    if (childScopedRoles.length > 0) {
      return childScopedRoles.filter((r: any) => r.is_active !== false);
    }
    return roles.filter((r: any) => !r.region_id && r.is_active !== false);
  }, [childScopedRoles, roles]);

  const [view, setView] = useState<"tree" | "table">("tree");
  const [tableSearch, setTableSearch] = useState("");
  const [tableStatusFilter, setTableStatusFilter] = useState("");
  const [tableLevelFilter, setTableLevelFilter] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ExternalUnitNode | null>(null);
  const [parentUnitForCreate, setParentUnitForCreate] = useState<ExternalUnitNode | null>(null);
  const [zoneAllowSubUnitsDraft, setZoneAllowSubUnitsDraft] = useState<boolean>(true);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");

  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPhone, setAdminPhone] = useState("");
  const [adminRoleIds, setAdminRoleIds] = useState<string[]>([]);

  const [prefsOpen, setPrefsOpen] = useState(false);
  const [extLabelDraft, setExtLabelDraft] = useState("");
  const [zoneLabelDraft, setZoneLabelDraft] = useState("");
  const [woredaLabelDraft, setWoredaLabelDraft] = useState("");
  const [allowSubUnitsDraft, setAllowSubUnitsDraft] = useState(true);

  const prefs = unit?.structure_preferences || tree?.structure_preferences || null;
  const labels = resolveStructureLabels(prefs);
  const rawChildLevel = unit?.child_unit_level || tree?.child_unit_level || null;
  const childLevel =
    rawChildLevel === "woreda" && !labels.allowSubUnits ? null : rawChildLevel;
  const childLabel = childLevel ? getUnitLevelLabel(childLevel, prefs) : "";
  const unitLabel = getUnitLevelLabel(unit?.unit_level || "region", prefs);
  const rows = useMemo(() => flatten(tree).filter((r) => r.region_id !== unitId), [tree, unitId]);
  const directChildren = tree?.children || [];
  const filteredRows = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return rows.filter((r) => {
      if (tableStatusFilter === "active" && !r.is_active) return false;
      if (tableStatusFilter === "inactive" && r.is_active) return false;
      if (tableLevelFilter && r.unit_level !== tableLevelFilter) return false;
      if (!q) return true;
      return (
        String(r.name || "").toLowerCase().includes(q) ||
        String(r.code || "").toLowerCase().includes(q)
      );
    });
  }, [rows, tableSearch, tableStatusFilter, tableLevelFilter]);

  if (!unitId || isLoading) return <Loading01 />;

  if (!childLevel) {
    const isZoneDisabledByRegion =
      (unit?.unit_level || "region") === "zone" && !labels.allowSubUnits;
    return (
      <Card>
        <CardHeader>
          <CardTitle>{labels.externalStructureLabel}</CardTitle>
          <CardDescription>
            {isZoneDisabledByRegion
              ? `Sub-units (${pluralizeUnitLabel(labels.woredaLabel)}) under ${pluralizeUnitLabel(labels.zoneLabel)} are not enabled by the parent region configuration.`
              : `${pluralizeUnitLabel(labels.woredaLabel)} are the lowest level and cannot have an external structure.`}
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const openPrefsModal = () => {
    setExtLabelDraft(prefs?.external_structure_label && prefs.external_structure_label !== "External Structure" ? prefs.external_structure_label : "");
    setZoneLabelDraft(prefs?.zone_label && prefs.zone_label !== "Zone" ? prefs.zone_label : "");
    setWoredaLabelDraft(prefs?.woreda_label && prefs.woreda_label !== "Woreda" ? prefs.woreda_label : "");
    setAllowSubUnitsDraft(prefs?.allow_sub_units !== false);
    setPrefsOpen(true);
  };

  const savePrefs = async (resetToDefaults = false) => {
    try {
      await updatePrefs({
        regionId: unitId,
        data: resetToDefaults
          ? { external_structure_label: null, zone_label: null, woreda_label: null, allow_sub_units: true }
          : {
              external_structure_label: extLabelDraft.trim() || null,
              zone_label: zoneLabelDraft.trim() || null,
              woreda_label: woredaLabelDraft.trim() || null,
              allow_sub_units: allowSubUnitsDraft,
            },
      }).unwrap();
      actionFeedback.success(resetToDefaults ? "Reset to default naming." : "Structure naming preferences saved.");
      setPrefsOpen(false);
    } catch (e: any) {
      actionFeedback.error(e?.data?.message || "Failed to save structure naming preferences.");
    }
  };

  const openCreate = (parent?: ExternalUnitNode) => {
    setEditing(null);
    setParentUnitForCreate(parent && parent.region_id !== unitId ? parent : null);
    setZoneAllowSubUnitsDraft(labels.allowSubUnits);
    setName("");
    setCode("");
    setDescription("");
    setFormOpen(true);
  };

  const openEdit = (u: ExternalUnitNode) => {
    setEditing(u);
    setParentUnitForCreate(null);
    setZoneAllowSubUnitsDraft(u.structure_preferences?.allow_sub_units ?? labels.allowSubUnits);
    setName(u.name);
    setCode(u.code);
    setDescription(u.description || "");
    setFormOpen(true);
  };

  const save = async () => {
    if (!name.trim() || !code.trim()) {
      actionFeedback.error("Name and code are required.");
      return;
    }
    try {
      if (editing) {
        const editParentId = editing.parent_region_id || unitId;
        await updateUnit({
          parentId: editParentId,
          unitId: editing.region_id,
          data: {
            name: name.trim(),
            code: code.trim(),
            description: description.trim() || null,
            ...(editing.unit_level === "zone" ? { allow_sub_units: zoneAllowSubUnitsDraft } : {}),
          },
        }).unwrap();
        actionFeedback.success(`${getUnitLevelLabel(editing.unit_level, prefs)} updated.`);
      } else {
        const targetParentId = parentUnitForCreate?.region_id || unitId;
        const targetParentLevel = parentUnitForCreate?.unit_level || unit?.unit_level || "region";
        const createdLabel =
          targetParentLevel === "zone" ? labels.woredaLabel : childLabel;
        await createUnit({
          parentId: targetParentId,
          data: {
            name: name.trim(),
            code: code.trim(),
            description: description.trim() || null,
            ...(targetParentLevel === "region" ? { allow_sub_units: zoneAllowSubUnitsDraft } : {}),
          },
        }).unwrap();
        actionFeedback.success(`${createdLabel} created. Now add its administrator account.`);
      }
      setFormOpen(false);
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to save.");
    }
  };

  const toggleStatus = async (u: ExternalUnitNode) => {
    try {
      const targetParentId = u.parent_region_id || unitId;
      await setStatus({ parentId: targetParentId, unitId: u.region_id, is_active: !u.is_active }).unwrap();
      actionFeedback.success(`${u.name} ${u.is_active ? "deactivated" : "activated"}.`);
      if (editing) setEditing({ ...editing, is_active: !u.is_active });
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to change status.");
    }
  };

  const remove = async (u: ExternalUnitNode) => {
    if (!confirm(`Delete ${u.name}? This only works when it has no users, departments or units below it.`)) return;
    try {
      const targetParentId = u.parent_region_id || unitId;
      await deleteUnit({ parentId: targetParentId, unitId: u.region_id }).unwrap();
      actionFeedback.success(`${u.name} deleted.`);
      setFormOpen(false);
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to delete.");
    }
  };

  const openAdmin = (u: ExternalUnitNode) => {
    setAdminFor(u);
    setAdminName("");
    setAdminEmail("");
    setAdminPhone("");
    const adminRole = sharedRoles.find((r: any) => /admin/i.test(r.name));
    setAdminRoleIds(adminRole ? [adminRole.role_id] : []);
  };

  const saveAdmin = async () => {
    if (!adminFor) return;
    if (!adminName.trim() || !adminEmail.trim()) {
      actionFeedback.error("Full name and email are required.");
      return;
    }
    if (!adminRoleIds.length) {
      actionFeedback.error("Choose at least one role.");
      return;
    }
    try {
      await createUser({
        full_name: adminName.trim(),
        email: adminEmail.trim().toLowerCase(),
        phone_number: adminPhone.trim() || undefined,
        region_id: adminFor.region_id,
        role_ids: adminRoleIds,
      } as any).unwrap();
      actionFeedback.success(
        `Account created for ${adminName.trim()}. They sign in with their email and must change the temporary password.`
      );
      setAdminFor(null);
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to create the account.");
    }
  };

  const goView = (u: ExternalUnitNode) => router.push(`/${unitId}/external-structure/${u.region_id}` as any);

  const handleToggleUnitStatus = async (r: ExternalUnitNode) => {
    try {
      await setStatus({ parentId: unitId, unitId: r.region_id, is_active: !r.is_active }).unwrap();
      actionFeedback.success(`${r.name} ${!r.is_active ? "activated" : "deactivated"}.`);
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to update status.");
    }
  };

  const handleExportUnits = () => {
    const headers = ["Name", "Level", "Code", "Users", "Departments", "Status"];
    const csvRows = filteredRows.map((r) => [
      `"${(r.name || "").replace(/"/g, '""')}"`,
      `"${getUnitLevelLabel(r.unit_level, prefs)}"`,
      `"${r.code || ""}"`,
      r.users_count || 0,
      r.departments_count || 0,
      r.is_active ? "Active" : "Inactive",
    ]);
    const csv = [headers.join(","), ...csvRows.map((x) => x.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${unit?.code || "external-structure"}-units.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const unitColumns: ColumnDef<ExternalUnitNode & { depth: number }>[] = [
    {
      accessorKey: "name",
      header: "Unit Name",
      cell: ({ row }) => {
        const r = row.original;
        return (
          <div style={{ paddingLeft: `${Math.max(0, r.depth - 1) * 20}px` }} className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Network className="h-4 w-4" />
            </div>
            <div>
              <div className="font-semibold text-foreground">{r.name}</div>
              <div className="text-[11px] font-mono text-muted-foreground">{r.code}</div>
            </div>
          </div>
        );
      },
    },
    {
      accessorKey: "unit_level",
      header: "Level",
      cell: ({ row }) => (
        <Badge variant="outline" className="text-xs">
          {getUnitLevelLabel(row.original.unit_level, prefs)}
        </Badge>
      ),
    },
    {
      accessorKey: "users_count",
      header: "Users",
      cell: ({ row }) => <span className="font-medium">{row.original.users_count || 0}</span>,
    },
    {
      accessorKey: "departments_count",
      header: "Departments",
      cell: ({ row }) => <span className="font-medium">{row.original.departments_count || 0}</span>,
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
        const r = row.original;
        const canManageRow = r.parent_region_id === unitId || r.unit_level === "woreda";
        return (
          <div className="flex justify-end gap-1">
            {canCreate && r.is_active && r.unit_level === "zone" && r.child_unit_level === "woreda" && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => openCreate(r)}
                title={`Add ${labels.woredaLabel} under ${r.name}`}
                className="h-8 gap-1 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                {labels.woredaLabel}
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => goView(r)}
              title={`Manage ${getUnitLevelLabel(r.unit_level, prefs)}`}
              className="h-8 gap-1 text-xs"
            >
              <Eye className="h-3.5 w-3.5" />
              Manage
            </Button>
            {canManageRow && canUpdate && (
              <>
                <Button size="sm" variant="ghost" onClick={() => openEdit(r)} title="Edit">
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => handleToggleUnitStatus(r)}
                  title={r.is_active ? "Deactivate" : "Activate"}
                >
                  <Power className="h-4 w-4" />
                </Button>
              </>
            )}
            {canManageRow && canCreate && r.is_active && (
              <Button size="sm" variant="ghost" onClick={() => openAdmin(r)} title="Add administrator">
                <UserPlus className="h-4 w-4" />
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2">
              <Network className="h-5 w-5 text-primary" /> {labels.externalStructureLabel}
            </CardTitle>
            <CardDescription>
              {unit?.name} {unitLabel} is the root. Add {pluralizeUnitLabel(childLabel).toLowerCase()} below it and create an
              administrator account for each; each {childLabel.toLowerCase()} then manages its own workspace.
              {childLevel === "zone" && labels.allowSubUnits
                ? ` ${pluralizeUnitLabel(labels.zoneLabel)} add their own ${pluralizeUnitLabel(labels.woredaLabel).toLowerCase()}.`
                : ""}{" "}
              Click Manage on any unit to configure its departments, users, roles, permissions, and UI branding.
            </CardDescription>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {canConfigurePrefs && (unit?.unit_level || "region") === "region" && (
              <Button size="sm" variant="outline" onClick={openPrefsModal}>
                <Settings2 className="mr-1 h-4 w-4" /> Structure &amp; Naming
              </Button>
            )}
            <div className="flex rounded-lg border border-border p-0.5">
              <Button size="sm" variant={view === "tree" ? "default" : "ghost"} onClick={() => setView("tree")}>
                <ListTree className="mr-1 h-4 w-4" /> Tree
              </Button>
              <Button size="sm" variant={view === "table" ? "default" : "ghost"} onClick={() => setView("table")}>
                <Table2 className="mr-1 h-4 w-4" /> Table
              </Button>
            </div>
            {canCreate && unit?.is_active !== false && (
              <Button size="sm" onClick={() => openCreate()}>
                <Plus className="mr-1 h-4 w-4" /> Add {childLabel}
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label={pluralizeUnitLabel(childLabel)} value={directChildren.length} />
            {childLevel === "zone" && (
              <Stat
                label={pluralizeUnitLabel(labels.woredaLabel)}
                value={rows.filter((r) => r.unit_level === "woreda").length}
              />
            )}
            <Stat label="Users below" value={rows.reduce((a, r) => a + (r.users_count || 0), 0)} />
            <Stat label="Inactive units" value={rows.filter((r) => !r.is_active).length} />
          </div>
        </CardContent>
      </Card>

      {view === "tree" ? (
        <ExternalStructureTree
          roots={tree ? [tree] : []}
          fixedRootId={unitId}
          manageableParentId={unitId}
          canCreate={canCreate}
          canUpdate={canUpdate}
          onAdd={(parentNode) => openCreate(parentNode)}
          onEdit={openEdit}
          onView={goView}
          structurePreferences={prefs}
          emptyText={`No ${pluralizeUnitLabel(childLabel).toLowerCase()} yet.`}
        />
      ) : (
        <TableLayout
          title={`${labels.externalStructureLabel} Directory`}
          description={`Manage ${pluralizeUnitLabel(childLabel).toLowerCase()} and sub-units under ${unit?.name}.`}
          actions={[
            ...(canCreate && unit?.is_active !== false
              ? [
                  {
                    label: `Add ${childLabel}`,
                    icon: <Plus className="h-4 w-4" />,
                    variant: "default" as const,
                    onClick: () => openCreate(),
                  },
                ]
              : []),
            {
              label: "Export",
              icon: <Download className="h-4 w-4" />,
              variant: "outline" as const,
              onClick: handleExportUnits,
            },
          ]}
          showSearch={false}
        >
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <Input
              value={tableSearch}
              onChange={(e) => setTableSearch(e.target.value)}
              placeholder="Search by unit name or code..."
              className="h-9 max-w-sm text-xs"
            />
            <select
              value={tableLevelFilter}
              onChange={(e) => setTableLevelFilter(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-3 text-xs"
            >
              <option value="">All Levels</option>
              <option value="zone">{labels.zoneLabel}</option>
              {labels.allowSubUnits && <option value="woreda">{labels.woredaLabel}</option>}
            </select>
            <select
              value={tableStatusFilter}
              onChange={(e) => setTableStatusFilter(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-3 text-xs"
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
          <DataTable columns={unitColumns} data={filteredRows} isLoading={isLoading} />
        </TableLayout>
      )}

      {/* Create / edit unit */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing
                ? `Edit ${getUnitLevelLabel(editing.unit_level, prefs)}`
                : `Add ${
                    (parentUnitForCreate?.unit_level || unit?.unit_level || "region") === "zone"
                      ? labels.woredaLabel
                      : childLabel
                  }`}
            </DialogTitle>
            <DialogDescription>
              {editing
                ? "Change the name, code or description, or activate / deactivate it."
                : `The new ${(
                    (parentUnitForCreate?.unit_level || unit?.unit_level || "region") === "zone"
                      ? labels.woredaLabel
                      : childLabel
                  ).toLowerCase()} is placed under ${parentUnitForCreate?.name || unit?.name}.`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Name *</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={`${
                  (parentUnitForCreate?.unit_level || unit?.unit_level || "region") === "zone"
                    ? labels.woredaLabel
                    : childLabel
                } name`}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Code *</Label>
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="Unique short code, e.g. AA-Z01"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
            </div>
            {((editing && editing.unit_level === "zone") ||
              (!editing && (parentUnitForCreate?.unit_level || unit?.unit_level || "region") === "region")) && (
              <div className="flex items-center justify-between rounded-lg border border-border p-3 bg-muted/20">
                <div>
                  <p className="text-sm font-medium">
                    Allow child {pluralizeUnitLabel(labels.woredaLabel)} under this {labels.zoneLabel}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Enable to allow creating and managing {pluralizeUnitLabel(labels.woredaLabel).toLowerCase()} independently under this {labels.zoneLabel.toLowerCase()}.
                  </p>
                </div>
                <Switch checked={zoneAllowSubUnitsDraft} onCheckedChange={setZoneAllowSubUnitsDraft} />
              </div>
            )}
            {editing && (
              <div className="flex items-center justify-between rounded-lg border border-border p-3">
                <div>
                  <p className="text-sm font-medium">Active</p>
                  <p className="text-xs text-muted-foreground">
                    Users of an inactive unit (and of units below it) cannot sign in.
                  </p>
                </div>
                <Switch checked={editing.is_active} onCheckedChange={() => toggleStatus(editing)} />
              </div>
            )}
          </div>
          <DialogFooter className="flex items-center justify-between gap-2 sm:justify-between">
            <div>
              {editing && canDelete && (
                <Button variant="ghost" className="text-destructive" onClick={() => remove(editing)}>
                  Delete
                </Button>
              )}
            </div>
            <div className="flex gap-2">
              {editing && canCreate && editing.is_active && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setFormOpen(false);
                    openAdmin(editing);
                  }}
                >
                  <UserPlus className="mr-1 h-4 w-4" /> Add administrator
                </Button>
              )}
              <Button onClick={save} disabled={isCreating || isUpdating}>
                {editing ? "Save" : `Create ${childLabel}`}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Administrator account for a unit directly below */}
      <Dialog open={!!adminFor} onOpenChange={(o) => !o && setAdminFor(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add administrator — {adminFor?.name}</DialogTitle>
            <DialogDescription>
              This account signs in to the {adminFor ? getUnitLevelLabel(adminFor.unit_level, prefs).toLowerCase() : ""} workspace
              and manages its users, departments, issues, settings and reporting.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Full name *</Label>
              <Input value={adminName} onChange={(e) => setAdminName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Email *</Label>
              <Input type="email" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Phone</Label>
              <Input value={adminPhone} onChange={(e) => setAdminPhone(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Roles *</Label>
              <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-border p-2">
                {sharedRoles.length === 0 && (
                  <p className="p-2 text-xs text-muted-foreground">
                    No shared regional roles found. Ask the federal administrator to create one.
                  </p>
                )}
                {sharedRoles.map((r: any) => (
                  <label key={r.role_id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm hover:bg-muted">
                    <input
                      type="checkbox"
                      checked={adminRoleIds.includes(r.role_id)}
                      onChange={(e) =>
                        setAdminRoleIds((prev) =>
                          e.target.checked ? [...prev, r.role_id] : prev.filter((x) => x !== r.role_id)
                        )
                      }
                    />
                    {r.name}
                  </label>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAdminFor(null)}>
              Cancel
            </Button>
            <Button onClick={saveAdmin} disabled={isCreatingUser}>
              Create account
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Regional External Structure Naming Preferences */}
      <Dialog open={prefsOpen} onOpenChange={(o) => !o && setPrefsOpen(false)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Structure Naming Preferences</DialogTitle>
            <DialogDescription>
              Customize how External Structure and its depth levels are named across {unit?.name}. Leave a field blank to use the system default.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Sidebar &amp; Page Title (Default: External Structure)</Label>
              <Input
                value={extLabelDraft}
                onChange={(e) => setExtLabelDraft(e.target.value)}
                placeholder="e.g. City Administrations & Sub-Cities"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Level 2 Name (Default: Zone)</Label>
              <Input
                value={zoneLabelDraft}
                onChange={(e) => setZoneLabelDraft(e.target.value)}
                placeholder="e.g. City Administration"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Level 3 Name (Default: Woreda)</Label>
              <Input
                value={woredaLabelDraft}
                onChange={(e) => setWoredaLabelDraft(e.target.value)}
                placeholder="e.g. Sub-City"
                disabled={!allowSubUnitsDraft}
              />
            </div>
            <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 p-3">
              <div className="space-y-0.5">
                <Label className="text-xs font-semibold">
                  Allow {zoneLabelDraft.trim() || labels.zoneLabel} Sub-Units (Level 3)
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  When enabled, each {(zoneLabelDraft.trim() || labels.zoneLabel).toLowerCase()} can create{" "}
                  {pluralizeUnitLabel(woredaLabelDraft.trim() || labels.woredaLabel).toLowerCase()} under it.
                </p>
              </div>
              <Switch
                checked={allowSubUnitsDraft}
                onCheckedChange={setAllowSubUnitsDraft}
              />
            </div>
          </div>
          <DialogFooter className="flex items-center justify-between gap-2 sm:justify-between">
            <Button type="button" variant="ghost" onClick={() => savePrefs(true)} disabled={isSavingPrefs}>
              Reset Defaults
            </Button>
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={() => setPrefsOpen(false)}>
                Cancel
              </Button>
              <Button onClick={() => savePrefs(false)} disabled={isSavingPrefs}>
                Save Naming
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-border bg-muted/30 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-xl font-bold text-foreground">{value}</p>
    </div>
  );
}

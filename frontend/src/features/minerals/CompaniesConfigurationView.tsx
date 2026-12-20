"use client";

import { useState } from "react";
import { ColumnDef } from "@tanstack/react-table";
import { Edit, Plus, SlidersHorizontal, Tag, Trash2, Layers } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import { ActiveStatusBadge } from "@/components/ui/active-status-badge";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import type { ActionButton } from "@/types/tableLayout";
import { actionFeedback } from "@/components/action-feedback";
import { usePermissions } from "@/hooks/usePermissions";
import {
  useGetLicenseTypesQuery,
  useCreateLicenseTypeMutation,
  useUpdateLicenseTypeMutation,
  useDeleteLicenseTypeMutation,
} from "@/redux/api/licenseApi";
import type { LicenseType } from "@/redux/types/license";
import {
  useGetMineralCategoriesQuery,
  useCreateMineralCategoryMutation,
  useUpdateMineralCategoryMutation,
  useDeleteMineralCategoryMutation,
} from "@/redux/api/mineralApi";
import type { MineralCategory } from "@/redux/types/production";

function LicenseTypesConfigTab() {
  const { check } = usePermissions();
  const canManage = check({
    anyPermissions: ["LICENSE_TYPES:CREATE", "LICENSE_TYPES:UPDATE", "LICENSE_TYPES:DELETE", "LICENSE_TYPES:MANAGE", "COMPANY_LICENSES:MANAGE"],
  });

  const { data: licenseTypes = [], isLoading } = useGetLicenseTypesQuery();
  const [createLicenseType, { isLoading: creating }] = useCreateLicenseTypeMutation();
  const [updateLicenseType, { isLoading: updating }] = useUpdateLicenseTypeMutation();
  const [deleteLicenseType] = useDeleteLicenseTypeMutation();

  const [editing, setEditing] = useState<LicenseType | null>(null);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [isActive, setIsActive] = useState(true);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setCode("");
    setDescription("");
    setIsActive(true);
    setOpen(true);
  };

  const openEdit = (lt: LicenseType) => {
    setEditing(lt);
    setName(lt.name);
    setCode(lt.code);
    setDescription(lt.description || "");
    setIsActive(lt.is_active);
    setOpen(true);
  };

  const handleSave = async () => {
    if (!name.trim() || !code.trim()) {
      actionFeedback.error("Name and code are required.");
      return;
    }
    try {
      if (editing) {
        await updateLicenseType({
          id: editing.license_type_id,
          data: { name: name.trim(), code: code.trim().toUpperCase(), description: description.trim() || undefined, is_active: isActive },
        }).unwrap();
        actionFeedback.success("License category updated.");
      } else {
        await createLicenseType({
          name: name.trim(),
          code: code.trim().toUpperCase(),
          description: description.trim() || undefined,
          is_active: isActive,
        }).unwrap();
        actionFeedback.success("License category created.");
      }
      setOpen(false);
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to save license category.");
    }
  };

  const handleDelete = async (lt: LicenseType) => {
    try {
      await deleteLicenseType(lt.license_type_id).unwrap();
      actionFeedback.success(`Deleted "${lt.name}".`);
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to delete license category.");
    }
  };

  const columns: ColumnDef<LicenseType>[] = [
    { accessorKey: "name", header: "License Category", cell: ({ row }) => <span className="font-medium">{row.original.name}</span> },
    { accessorKey: "code", header: "Code", cell: ({ row }) => <Badge variant="outline" className="font-mono text-xs">{row.original.code}</Badge> },
    { accessorKey: "description", header: "Description", cell: ({ row }) => <span className="text-xs text-muted-foreground">{row.original.description || "—"}</span> },
    { accessorKey: "is_active", header: "Status", cell: ({ row }) => <ActiveStatusBadge isActive={row.original.is_active} /> },
    ...(canManage
      ? [
          {
            id: "actions",
            header: "Actions",
            cell: ({ row }: { row: { original: LicenseType } }) => (
              <div className="flex items-center justify-end gap-1">
                <Button variant="ghost" size="icon" onClick={() => openEdit(row.original)}>
                  <Edit className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" className="text-destructive" onClick={() => handleDelete(row.original)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ),
          } satisfies ColumnDef<LicenseType>,
        ]
      : []),
  ];

  const actions: ActionButton[] = canManage
    ? [{ label: "Add License Category", icon: <Plus className="h-4 w-4" />, onClick: openCreate }]
    : [];

  return (
    <>
      <TableLayout
        title="License Categories (License Types)"
        description="Configure license categories used across Mining Licenses and Mineral assignments"
        actions={actions}
      >
        <DataTable columns={columns} data={licenseTypes} isLoading={isLoading} />
      </TableLayout>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit License Category" : "New License Category"}</DialogTitle>
            <DialogDescription>Configure a license category for mining and mineral workflows.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Name *</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Exploration" />
            </div>
            <div className="space-y-1.5">
              <Label>Code *</Label>
              <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="e.g. EXPLORATION" />
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <div className="flex items-center justify-between rounded-md border p-3">
              <Label>Active</Label>
              <Switch checked={isActive} onCheckedChange={setIsActive} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={creating || updating}>
              {creating || updating ? "Saving..." : editing ? "Save" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function MineralCategoriesConfigTab() {
  const { check } = usePermissions();
  const canManage = check({
    anyPermissions: ["MINERAL_CATEGORIES:CREATE", "MINERAL_CATEGORIES:UPDATE", "MINERAL_CATEGORIES:DELETE", "MINERAL_CATEGORIES:MANAGE"],
  });

  const { data: categories = [], isLoading } = useGetMineralCategoriesQuery();
  const [createCategory, { isLoading: creating }] = useCreateMineralCategoryMutation();
  const [updateCategory, { isLoading: updating }] = useUpdateMineralCategoryMutation();
  const [deleteCategory] = useDeleteMineralCategoryMutation();

  const [editing, setEditing] = useState<MineralCategory | null>(null);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [isActive, setIsActive] = useState(true);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setCode("");
    setDescription("");
    setIsActive(true);
    setOpen(true);
  };

  const openEdit = (cat: MineralCategory) => {
    setEditing(cat);
    setName(cat.name);
    setCode(cat.code);
    setDescription(cat.description || "");
    setIsActive(cat.is_active);
    setOpen(true);
  };

  const handleSave = async () => {
    if (!name.trim()) {
      actionFeedback.error("Category name is required.");
      return;
    }
    try {
      if (editing) {
        await updateCategory({
          id: editing.mineral_category_id,
          data: { name: name.trim(), code: code.trim() || undefined, description: description.trim() || null, is_active: isActive },
        }).unwrap();
        actionFeedback.success("Mineral category updated.");
      } else {
        await createCategory({
          name: name.trim(),
          code: code.trim() || undefined,
          description: description.trim() || null,
          is_active: isActive,
        }).unwrap();
        actionFeedback.success("Mineral category created.");
      }
      setOpen(false);
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to save mineral category.");
    }
  };

  const handleDelete = async (cat: MineralCategory) => {
    try {
      await deleteCategory(cat.mineral_category_id).unwrap();
      actionFeedback.success(`Deleted "${cat.name}".`);
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to delete mineral category.");
    }
  };

  const columns: ColumnDef<MineralCategory>[] = [
    { accessorKey: "name", header: "Mineral Category", cell: ({ row }) => <span className="font-medium">{row.original.name}</span> },
    { accessorKey: "code", header: "Code", cell: ({ row }) => <Badge variant="outline" className="font-mono text-xs">{row.original.code}</Badge> },
    { accessorKey: "mineral_count", header: "Minerals", cell: ({ row }) => <span className="text-xs">{row.original.mineral_count ?? 0}</span> },
    { accessorKey: "description", header: "Description", cell: ({ row }) => <span className="text-xs text-muted-foreground">{row.original.description || "—"}</span> },
    { accessorKey: "is_active", header: "Status", cell: ({ row }) => <ActiveStatusBadge isActive={row.original.is_active} /> },
    ...(canManage
      ? [
          {
            id: "actions",
            header: "Actions",
            cell: ({ row }: { row: { original: MineralCategory } }) => (
              <div className="flex items-center justify-end gap-1">
                <Button variant="ghost" size="icon" onClick={() => openEdit(row.original)}>
                  <Edit className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" className="text-destructive" onClick={() => handleDelete(row.original)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ),
          } satisfies ColumnDef<MineralCategory>,
        ]
      : []),
  ];

  const actions: ActionButton[] = canManage
    ? [{ label: "Add Mineral Category", icon: <Plus className="h-4 w-4" />, onClick: openCreate }]
    : [];

  return (
    <>
      <TableLayout
        title="Mineral Categories"
        description="Configure mineral categories selected during mineral creation"
        actions={actions}
      >
        <DataTable columns={columns} data={categories} isLoading={isLoading} />
      </TableLayout>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Mineral Category" : "New Mineral Category"}</DialogTitle>
            <DialogDescription>Configure a category for classifying minerals.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Name *</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Precious Metals" />
            </div>
            <div className="space-y-1.5">
              <Label>Code (optional)</Label>
              <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Auto-generated if blank" />
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <div className="flex items-center justify-between rounded-md border p-3">
              <Label>Active</Label>
              <Switch checked={isActive} onCheckedChange={setIsActive} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={creating || updating}>
              {creating || updating ? "Saving..." : editing ? "Save" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function CompaniesConfigurationView() {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <SlidersHorizontal className="h-5 w-5 text-primary" />
        <div>
          <h1 className="text-xl font-semibold">Companies &amp; Licenses Configuration</h1>
          <p className="text-xs text-muted-foreground">
            Manage configured license categories and mineral categories used across company licensing.
          </p>
        </div>
      </div>

      <Tabs defaultValue="license-types" className="space-y-4">
        <TabsList>
          <TabsTrigger value="license-types" className="gap-1.5">
            <Tag className="h-4 w-4" />
            License Categories
          </TabsTrigger>
          <TabsTrigger value="mineral-categories" className="gap-1.5">
            <Layers className="h-4 w-4" />
            Mineral Categories
          </TabsTrigger>
        </TabsList>
        <TabsContent value="license-types">
          <LicenseTypesConfigTab />
        </TabsContent>
        <TabsContent value="mineral-categories">
          <MineralCategoriesConfigTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

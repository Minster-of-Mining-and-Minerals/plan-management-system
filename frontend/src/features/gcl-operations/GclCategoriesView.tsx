"use client";

import { useState } from "react";
import { ColumnDef } from "@tanstack/react-table";
import { Plus, Edit, Trash2, FolderTree } from "lucide-react";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { actionFeedback } from "@/components/action-feedback";
import {
  GclCategory,
  useGetGclCategoriesQuery,
  useCreateGclCategoryMutation,
  useUpdateGclCategoryMutation,
  useDeleteGclCategoryMutation,
} from "@/redux/api/gclApi";
import type { ActionButton } from "@/types/tableLayout";

export default function GclCategoriesView() {
  const { data: categories = [], isLoading, refetch } = useGetGclCategoriesQuery();
  const [createCategory, { isLoading: isCreating }] = useCreateGclCategoryMutation();
  const [updateCategory, { isLoading: isUpdating }] = useUpdateGclCategoryMutation();
  const [deleteCategory] = useDeleteGclCategoryMutation();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<GclCategory | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [sortOrder, setSortOrder] = useState("0");
  const [description, setDescription] = useState("");
  const [isActive, setIsActive] = useState(true);

  const openCreate = () => {
    setEditing(null);
    setCode("");
    setName("");
    setSortOrder(String(categories.length + 1));
    setDescription("");
    setIsActive(true);
    setModalOpen(true);
  };

  const openEdit = (cat: GclCategory) => {
    setEditing(cat);
    setCode(cat.code);
    setName(cat.name);
    setSortOrder(String(cat.sort_order ?? 0));
    setDescription(cat.description || "");
    setIsActive(cat.is_active);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        code,
        name,
        sort_order: Number(sortOrder || 0),
        description: description || null,
        is_active: isActive,
      };
      if (editing) {
        await updateCategory({ categoryId: editing.category_id, data: payload }).unwrap();
        actionFeedback.success("GCL category updated.");
      } else {
        await createCategory(payload).unwrap();
        actionFeedback.success("GCL category created.");
      }
      setModalOpen(false);
      refetch();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to save category.");
    }
  };

  const columns: ColumnDef<GclCategory>[] = [
    {
      accessorKey: "code",
      header: "Code",
      cell: ({ row }) => (
        <span className="font-mono text-xs font-semibold text-primary">{row.original.code}</span>
      ),
    },
    {
      accessorKey: "name",
      header: "Category Name",
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-xs">{row.original.name}</p>
          {row.original.description && (
            <p className="text-[11px] text-muted-foreground line-clamp-1">{row.original.description}</p>
          )}
        </div>
      ),
    },
    {
      accessorKey: "items_count",
      header: "Productions",
      cell: ({ row }) => (
        <Badge variant="secondary" className="font-mono text-xs">
          {row.original.items_count ?? 0}
        </Badge>
      ),
    },
    {
      accessorKey: "sort_order",
      header: "Order",
      cell: ({ row }) => <span className="text-xs font-mono">{row.original.sort_order}</span>,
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
      cell: ({ row }) => (
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => openEdit(row.original)}>
            <Edit className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0 text-destructive"
            onClick={async () => {
              if (await actionFeedback.confirm(`Delete category "${row.original.name}"?`, { destructive: true })) {
                await deleteCategory(row.original.category_id).unwrap();
                actionFeedback.success("Category deleted.");
                refetch();
              }
            }}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ),
    },
  ];

  const actions: ActionButton[] = [
    {
      label: "New Category",
      icon: <Plus className="h-4 w-4" />,
      variant: "default",
      onClick: openCreate,
    },
  ];

  return (
    <div className="space-y-4">
      <TableLayout
        title="GCL Production Categories"
        description="Configure categories used to organize GCL production metrics and reporting forms."
        actions={actions}
      >
        <DataTable columns={columns} data={categories} isLoading={isLoading} defaultPageSize={10} />
      </TableLayout>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-[460px]">
          <form onSubmit={handleSave} className="space-y-3">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <FolderTree className="h-4 w-4" />
                {editing ? "Edit GCL Category" : "New GCL Category"}
              </DialogTitle>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Code *</Label>
                <Input value={code} onChange={(e) => setCode(e.target.value)} required className="h-9 text-xs font-mono" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Sort Order</Label>
                <Input type="number" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} className="h-9 text-xs" />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Category Name *</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} required className="h-9 text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Description</Label>
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className="text-xs" />
            </div>
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
              Active
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={isCreating || isUpdating}>
                {editing ? "Save Changes" : "Create Category"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

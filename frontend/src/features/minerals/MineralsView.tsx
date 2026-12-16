"use client";

import { useMemo, useState } from "react";
import { Gem, Plus, Edit, Trash2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { ColumnDef } from "@tanstack/react-table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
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
import { SearchableSelect, type SelectOption } from "@/components/ui/searchable-select";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import type { ActionButton, FilterField } from "@/types/tableLayout";
import { matchesActiveInactiveFilter, matchesSearchQuery } from "@/utils/tableUtils";
import { actionFeedback } from "@/components/action-feedback";
import { usePermissions } from "@/hooks/usePermissions";
import {
  useGetMineralsQuery,
  useCreateMineralMutation,
  useUpdateMineralMutation,
  useDeleteMineralMutation,
} from "@/redux/api/mineralApi";
import { useGetProductionItemsQuery } from "@/redux/api/productionApi";
import type { Mineral } from "@/redux/types/production";

const WRITE_PERMISSIONS = [
  "PRODUCTION_ITEMS:CREATE",
  "PRODUCTION_ITEMS:UPDATE",
  "PRODUCTION_ITEMS:MANAGE",
  "COMPANY_LICENSES:MANAGE",
  "LICENSE_TYPES:MANAGE",
];

function MineralDialog({
  open,
  mineral,
  categories,
  onClose,
}: {
  open: boolean;
  mineral: Mineral | null;
  categories: string[];
  onClose: () => void;
}) {
  const [name, setName] = useState(mineral?.name || "");
  const [code, setCode] = useState(mineral?.code || "");
  const [category, setCategory] = useState(mineral?.category || "");
  const [description, setDescription] = useState(mineral?.description || "");
  const [isActive, setIsActive] = useState(mineral ? mineral.is_active : true);
  const [itemIds, setItemIds] = useState<string[]>(
    (mineral?.productionItems || []).map((i) => i.production_item_id)
  );
  const [error, setError] = useState("");

  const { data: items = [] } = useGetProductionItemsQuery();
  const [createMineral, { isLoading: creating }] = useCreateMineralMutation();
  const [updateMineral, { isLoading: updating }] = useUpdateMineralMutation();

  const itemOptions: SelectOption[] = useMemo(
    () =>
      items
        .filter((i) => i.is_active || itemIds.includes(i.production_item_id))
        .map((i) => ({
          value: i.production_item_id,
          label: i.is_active ? i.name : `${i.name} (inactive)`,
          data: { description: i.category || undefined },
        })),
    [items, itemIds]
  );

  const submit = async () => {
    setError("");
    if (!name.trim()) {
      setError("Mineral name is required.");
      return;
    }
    const data = {
      name: name.trim(),
      code: code.trim() || undefined,
      category: category.trim() || null,
      description: description.trim() || null,
      is_active: isActive,
      production_item_ids: itemIds,
    };
    try {
      if (mineral) {
        await updateMineral({ id: mineral.mineral_id, data }).unwrap();
        actionFeedback.success("Mineral updated.");
      } else {
        await createMineral(data).unwrap();
        actionFeedback.success("Mineral added.");
      }
      onClose();
    } catch (err: any) {
      setError(err?.data?.message || "Failed to save the mineral.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{mineral ? "Edit mineral" : "Add mineral"}</DialogTitle>
          <DialogDescription>
            Licenses choose their minerals from this list. A license can be assigned only the production items
            linked to its minerals.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">{error}</div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">
                Name <span className="text-destructive">*</span>
              </Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Gold" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Code</Label>
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Generated from the name if empty"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Category</Label>
            <Input
              list="mineral-categories"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="e.g. Industrial Minerals"
            />
            <datalist id="mineral-categories">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Production items</Label>
            <SearchableSelect
              isMulti
              options={itemOptions}
              value={itemOptions.filter((o) => itemIds.includes(o.value))}
              onChange={(v) => setItemIds(((v as SelectOption[]) || []).map((o) => o.value))}
              placeholder="Items reported for this mineral..."
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Description</Label>
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
          </div>
          <div className="flex items-center gap-2">
            <Switch checked={isActive} onCheckedChange={setIsActive} id="mineral-active" />
            <Label htmlFor="mineral-active" className="text-xs">
              Active (can be selected on licenses)
            </Label>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={creating || updating}>
            {creating || updating ? "Saving..." : mineral ? "Save changes" : "Add mineral"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function MineralsView() {
  const searchParams = useSearchParams();
  const searchQuery = searchParams.get("search") || "";
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [dialog, setDialog] = useState<{ open: boolean; mineral: Mineral | null; key: number }>({
    open: false,
    mineral: null,
    key: 0,
  });

  const { canAny } = usePermissions();
  const canWrite = canAny(WRITE_PERMISSIONS as any);

  const { data: minerals = [], isLoading, isError, refetch } = useGetMineralsQuery();
  const [updateMineral] = useUpdateMineralMutation();
  const [deleteMineral] = useDeleteMineralMutation();

  const categories = useMemo(
    () => Array.from(new Set(minerals.map((m) => m.category).filter(Boolean) as string[])),
    [minerals]
  );

  const filtered = useMemo(
    () =>
      minerals.filter((m) => {
        if (!matchesActiveInactiveFilter(statusFilter, m.is_active)) return false;
        if (categoryFilter !== "all" && m.category !== categoryFilter) return false;
        return matchesSearchQuery(searchQuery, [
          m.name,
          m.code,
          m.category || "",
          ...(m.productionItems || []).map((i) => i.name),
        ]);
      }),
    [minerals, statusFilter, categoryFilter, searchQuery]
  );

  const openDialog = (mineral: Mineral | null) =>
    setDialog((d) => ({ open: true, mineral, key: d.key + 1 }));

  const toggleActive = async (m: Mineral) => {
    try {
      await updateMineral({ id: m.mineral_id, data: { is_active: !m.is_active } }).unwrap();
      actionFeedback.success(m.is_active ? `${m.name} deactivated.` : `${m.name} activated.`);
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to update the mineral.");
    }
  };

  const remove = async (m: Mineral) => {
    if (!window.confirm(`Delete the mineral "${m.name}"?`)) return;
    try {
      await deleteMineral(m.mineral_id).unwrap();
      actionFeedback.success(`${m.name} deleted.`);
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to delete the mineral.");
    }
  };

  const columns: ColumnDef<Mineral>[] = [
    {
      accessorKey: "name",
      header: "Mineral",
      cell: ({ row }) => (
        <div className="flex items-center gap-2 font-semibold text-foreground">
          <Gem className="h-4 w-4 text-teal-600 shrink-0" />
          <span>{row.original.name}</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded font-mono bg-muted text-muted-foreground">
            {row.original.code}
          </span>
        </div>
      ),
    },
    {
      accessorKey: "category",
      header: "Category",
      cell: ({ row }) =>
        row.original.category ? (
          <Badge variant="outline" className="text-xs">
            {row.original.category}
          </Badge>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        ),
    },
    {
      id: "items",
      header: "Production Items",
      cell: ({ row }) => {
        const items = row.original.productionItems || [];
        return items.length ? (
          <div className="flex flex-wrap gap-1 max-w-[320px]">
            {items.map((i) => (
              <Badge
                key={i.production_item_id}
                variant="secondary"
                className={`text-[10px] font-medium ${i.is_active ? "" : "line-through opacity-60"}`}
              >
                {i.name}
              </Badge>
            ))}
          </div>
        ) : (
          <span className="text-xs text-amber-600">No items linked</span>
        );
      },
    },
    {
      id: "licenses",
      header: "Licenses",
      cell: ({ row }) => <span className="text-sm tabular-nums">{row.original.license_count || 0}</span>,
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) => <ActiveStatusBadge isActive={row.original.is_active} />,
    },
    ...(canWrite
      ? [
          {
            id: "actions",
            header: "",
            cell: ({ row }: { row: { original: Mineral } }) => (
              <div className="flex items-center justify-end gap-1">
                <Button variant="ghost" size="sm" className="h-8 px-2 text-xs" onClick={() => openDialog(row.original)}>
                  <Edit className="h-3.5 w-3.5 mr-1" /> Edit
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2 text-xs text-muted-foreground"
                  onClick={() => toggleActive(row.original)}
                >
                  {row.original.is_active ? "Deactivate" : "Activate"}
                </Button>
                {!row.original.license_count && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 px-2 text-xs text-red-600 hover:text-red-700"
                    onClick={() => remove(row.original)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            ),
          } as ColumnDef<Mineral>,
        ]
      : []),
  ];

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
    {
      key: "category",
      label: "Category",
      type: "select",
      placeholder: "All Categories",
      value: categoryFilter,
      onChange: setCategoryFilter,
      options: [{ label: "All Categories", value: "all" }, ...categories.map((c) => ({ label: c, value: c }))],
    },
  ];

  const actions: ActionButton[] = canWrite
    ? [{ label: "Add Mineral", icon: <Plus className="h-4 w-4" />, variant: "default", onClick: () => openDialog(null) }]
    : [];

  return (
    <>
      <TableLayout
        title="Minerals"
        description="The minerals licenses can hold, and the production items reported for each mineral."
        actions={actions}
        filters={filters}
        filterColumnsPerRow={2}
      >
        <DataTable
          columns={columns}
          data={filtered}
          isLoading={isLoading}
          isError={isError}
          errorMessage="Failed to load minerals."
          onRetry={refetch}
          resetKey={`${searchQuery}-${statusFilter}-${categoryFilter}`}
        />
      </TableLayout>
      {dialog.open && (
        <MineralDialog
          key={dialog.key}
          open={dialog.open}
          mineral={dialog.mineral}
          categories={categories}
          onClose={() => setDialog((d) => ({ ...d, open: false }))}
        />
      )}
    </>
  );
}

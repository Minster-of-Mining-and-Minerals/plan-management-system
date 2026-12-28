"use client";

import { useState, useMemo } from "react";
import { ColumnDef } from "@tanstack/react-table";
import { Plus, Edit, Trash2, Layers, Scale } from "lucide-react";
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
  GclProductionItem,
  useGetGclCategoriesQuery,
  useGetGclProductionItemsQuery,
  useCreateGclProductionItemMutation,
  useUpdateGclProductionItemMutation,
  useDeleteGclProductionItemMutation,
} from "@/redux/api/gclApi";
import { useGetMeasurementUnitsQuery } from "@/redux/api/productionApi";
import { useSearchParams } from "next/navigation";
import type { ActionButton, FilterField } from "@/types/tableLayout";

const CATEGORY_OPTIONS = [
  { label: "Natural Gas Production", value: "gas_production" },
  { label: "Natural Gas Utilization", value: "gas_utilization" },
  { label: "LNG Plant Output", value: "lng_output" },
  { label: "LNG Dispatch & Loading", value: "lng_dispatch" },
  { label: "LNG Inventory (Snapshot)", value: "lng_inventory" },
  { label: "Condensate", value: "condensate" },
  { label: "Plant Operations", value: "operations" },
];

export default function GclProductionItemsView() {
  const searchParams = useSearchParams();
  const searchQuery = (searchParams.get("search") || "").toLowerCase();
  const [categoryFilter, setCategoryFilter] = useState("");

  const { data: items = [], isLoading, refetch } = useGetGclProductionItemsQuery();
  const { data: dbCategories = [] } = useGetGclCategoriesQuery({ is_active: true });
  const categoryOptions = useMemo(() => {
    if (dbCategories.length > 0) {
      return dbCategories.map((c) => ({ label: c.name, value: c.code }));
    }
    return CATEGORY_OPTIONS;
  }, [dbCategories]);
  const { data: units = [] } = useGetMeasurementUnitsQuery({ is_active: true, operation: "gcl_operation" });
  const [createItem, { isLoading: isCreating }] = useCreateGclProductionItemMutation();
  const [updateItem, { isLoading: isUpdating }] = useUpdateGclProductionItemMutation();
  const [deleteItem] = useDeleteGclProductionItemMutation();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<GclProductionItem | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("gas_production");
  const [primaryUnitId, setPrimaryUnitId] = useState("");
  const [aggregationType, setAggregationType] = useState("sum");
  const [allowNegative, setAllowNegative] = useState(false);
  const [allowStatusValues, setAllowStatusValues] = useState(false);
  const [sortOrder, setSortOrder] = useState("0");
  const [description, setDescription] = useState("");

  const openCreate = () => {
    setEditing(null);
    setCode("");
    setName("");
    setCategory("gas_production");
    setPrimaryUnitId("");
    setAggregationType("sum");
    setAllowNegative(false);
    setAllowStatusValues(false);
    setSortOrder(String(items.length + 1));
    setDescription("");
    setModalOpen(true);
  };

  const openEdit = (item: GclProductionItem) => {
    setEditing(item);
    setCode(item.code);
    setName(item.name);
    setCategory(item.category);
    setPrimaryUnitId(item.primary_unit_id || "");
    setAggregationType(item.aggregation_type || "sum");
    setAllowNegative(Boolean(item.allow_negative));
    setAllowStatusValues(Boolean(item.allow_status_values));
    setSortOrder(String(item.sort_order ?? 0));
    setDescription(item.description || "");
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        code,
        name,
        category,
        primary_unit_id: primaryUnitId || null,
        aggregation_type: aggregationType,
        allow_negative: allowNegative,
        allow_status_values: allowStatusValues,
        sort_order: Number(sortOrder || 0),
        description: description || null,
      };
      if (editing) {
        await updateItem({ itemId: editing.item_id, data: payload }).unwrap();
        actionFeedback.success("Production item updated.");
      } else {
        await createItem(payload).unwrap();
        actionFeedback.success("Production item created.");
      }
      setModalOpen(false);
      refetch();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to save production item.");
    }
  };

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (categoryFilter && item.category !== categoryFilter) return false;
      if (searchQuery) {
        const hay = `${item.code} ${item.name} ${item.category}`.toLowerCase();
        if (!hay.includes(searchQuery)) return false;
      }
      return true;
    });
  }, [items, categoryFilter, searchQuery]);

  const columns: ColumnDef<GclProductionItem>[] = [
    {
      accessorKey: "code",
      header: "Code",
      cell: ({ row }) => (
        <span className="font-mono text-xs font-semibold text-primary">
          {row.original.code}
        </span>
      ),
    },
    {
      accessorKey: "name",
      header: "Metric / Production Item",
      cell: ({ row }) => (
        <div>
          <p className="font-medium text-sm">{row.original.name}</p>
          {row.original.description && (
            <p className="text-xs text-muted-foreground line-clamp-1">
              {row.original.description}
            </p>
          )}
        </div>
      ),
    },
    {
      accessorKey: "category",
      header: "Category",
      cell: ({ row }) => (
        <Badge variant="outline" className="text-xs capitalize">
          {row.original.category.replace(/_/g, " ")}
        </Badge>
      ),
    },
    {
      id: "unit",
      header: "Primary Unit",
      cell: ({ row }) => (
        <span className="inline-flex items-center gap-1 text-xs font-medium">
          <Scale className="h-3.5 w-3.5 text-muted-foreground" />
          {row.original.primaryUnit?.symbol || row.original.primaryUnit?.name || "—"}
        </span>
      ),
    },
    {
      accessorKey: "aggregation_type",
      header: "Aggregation",
      cell: ({ row }) => (
        <Badge
          variant={row.original.aggregation_type === "closing_snapshot" ? "secondary" : "default"}
          className="text-xs"
        >
          {row.original.aggregation_type === "closing_snapshot"
            ? "Closing Snapshot"
            : row.original.aggregation_type === "average"
            ? "Average"
            : "Sum (Flow)"}
        </Badge>
      ),
    },
    {
      id: "conversions",
      header: "Active Conversions",
      cell: ({ row }) => {
        const active = (row.original.conversion_rules_json || []).filter(
          (r) => r.status === "active"
        );
        if (active.length === 0) return <span className="text-xs text-muted-foreground">—</span>;
        return (
          <div className="flex flex-wrap gap-1">
            {active.map((r, idx) => (
              <Badge key={idx} variant="outline" className="text-[11px] font-mono">
                ×{r.factor} → {r.target_symbol || r.target_unit_code}
              </Badge>
            ))}
          </div>
        );
      },
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => (
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0"
            onClick={() => openEdit(row.original)}
            title="Edit Item"
          >
            <Edit className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0 text-destructive"
            onClick={async () => {
              if (await actionFeedback.confirm("Delete this GCL production item?", { destructive: true })) {
                try {
                  await deleteItem(row.original.item_id).unwrap();
                  actionFeedback.success("Production item deleted.");
                  refetch();
                } catch (err: any) {
                  actionFeedback.error(err?.data?.message || "Failed to delete item.");
                }
              }
            }}
            title="Delete Item"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ),
    },
  ];

  const filters: FilterField[] = [
    {
      key: "category",
      label: "Category",
      type: "select",
      placeholder: "All categories",
      value: categoryFilter,
      onChange: setCategoryFilter,
      options: categoryOptions,
    },
  ];

  const actions: ActionButton[] = [
    {
      label: "New Production Item",
      icon: <Plus className="h-4 w-4" />,
      variant: "default",
      onClick: openCreate,
    },
  ];

  return (
    <div className="space-y-4">
      <TableLayout
        title="GCL Production Items Catalog"
        description="Configurable natural gas, LNG, condensate, and operational metrics from CHPM ToR."
        actions={actions}
        filters={filters}
        filterColumnsPerRow={2}
      >
        <DataTable columns={columns} data={filtered} isLoading={isLoading} />
      </TableLayout>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-[520px]">
          <form onSubmit={handleSave} className="space-y-3">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Layers className="h-4 w-4" />
                {editing ? "Edit GCL Production Item" : "New GCL Production Item"}
              </DialogTitle>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Code *</Label>
                <Input value={code} onChange={(e) => setCode(e.target.value)} required className="h-9 text-xs font-mono" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Category *</Label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  {categoryOptions.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Metric Name *</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} required className="h-9 text-xs" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Primary Unit</Label>
                <select
                  value={primaryUnitId}
                  onChange={(e) => setPrimaryUnitId(e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  <option value="">Select unit...</option>
                  {(units as any[]).map((u) => (
                    <option key={u.unit_id} value={u.unit_id}>
                      {u.name} ({u.symbol || u.code})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Aggregation Rule</Label>
                <select
                  value={aggregationType}
                  onChange={(e) => setAggregationType(e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  <option value="sum">Sum (Flow Metric)</option>
                  <option value="closing_snapshot">Closing Snapshot (Inventory)</option>
                  <option value="average">Average</option>
                </select>
              </div>
            </div>
            <div className="flex items-center gap-6 pt-1 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={allowNegative} onChange={(e) => setAllowNegative(e.target.checked)} />
                Allow negative values
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={allowStatusValues} onChange={(e) => setAllowStatusValues(e.target.checked)} />
                Allow status (&quot;Not loaded&quot; / &quot;N/A&quot;)
              </label>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Description</Label>
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className="text-xs" />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={isCreating || isUpdating}>
                {editing ? "Save Changes" : "Create Item"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

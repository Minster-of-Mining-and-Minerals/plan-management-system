"use client";

import { useState, useMemo } from "react";
import { ColumnDef } from "@tanstack/react-table";
import {
  Scale,
  PlusCircle,
  Edit,
  CheckCircle2,
  AlertCircle,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { usePermissions } from "@/hooks/usePermissions";
import {
  useGetGoldUnitsQuery,
  useGetUnitCategoriesQuery,
  useCreateUnitCategoryMutation,
  useCreateGoldUnitMutation,
  useUpdateGoldUnitMutation,
  useToggleGoldUnitStatusMutation,
} from "@/redux/api/goldApi";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import type { GoldMeasurementUnit } from "@/redux/types/gold";

export function MeasurementUnitsView() {
  const { canAny } = usePermissions();
  const canCreate = canAny(["GOLD_UNITS:CREATE", "GOLD_UNITS:MANAGE", "UNIT_CATEGORIES:CREATE", "UNIT_CATEGORIES:MANAGE"]);
  const canUpdate = canAny(["GOLD_UNITS:UPDATE", "GOLD_UNITS:MANAGE", "UNIT_CATEGORIES:UPDATE", "UNIT_CATEGORIES:MANAGE"]);
  const canDeactivate = canAny(["GOLD_UNITS:DEACTIVATE", "GOLD_UNITS:MANAGE"]);

  const { data: categories = [] } = useGetUnitCategoriesQuery();
  const { data: units = [], isLoading, isError, refetch } = useGetGoldUnitsQuery();
  const [createCategory, { isLoading: isCreatingCategory }] = useCreateUnitCategoryMutation();
  const [createUnit, { isLoading: isCreating }] = useCreateGoldUnitMutation();
  const [updateUnit, { isLoading: isUpdating }] = useUpdateGoldUnitMutation();
  const [toggleStatus] = useToggleGoldUnitStatusMutation();

  // Filters
  const [search, setSearch] = useState("");
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>("all");

  // Create Category Modal State
  const [isCategoryOpen, setIsCategoryOpen] = useState(false);
  const [catName, setCatName] = useState("");
  const [catCode, setCatCode] = useState("");
  const [catDescription, setCatDescription] = useState("");
  const [catBaseName, setCatBaseName] = useState("");
  const [catBaseCode, setCatBaseCode] = useState("");
  const [catBaseSymbol, setCatBaseSymbol] = useState("");

  // Create Unit Modal State
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [unitCategoryId, setUnitCategoryId] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [symbol, setSymbol] = useState("");
  const [description, setDescription] = useState("");
  const [conversionFactor, setConversionFactor] = useState("1.0");

  // Edit Modal State
  const [editingUnit, setEditingUnit] = useState<GoldMeasurementUnit | null>(null);

  const baseUnitByCategoryId = useMemo(() => {
    const map = new Map<string, GoldMeasurementUnit>();
    for (const u of units) {
      if (u.unit_category_id && u.is_canonical_base) {
        map.set(u.unit_category_id, u);
      }
    }
    return map;
  }, [units]);

  const activeCreateCategoryId =
    unitCategoryId ||
    (selectedCategoryFilter !== "all" ? selectedCategoryFilter : categories[0]?.unit_category_id || "");
  const activeCreateBaseUnit = activeCreateCategoryId
    ? baseUnitByCategoryId.get(activeCreateCategoryId)
    : undefined;

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim() || !catBaseName.trim() || !catBaseSymbol.trim()) {
      toast.error("Category name and base unit name/symbol are required.");
      return;
    }
    try {
      const created = await createCategory({
        name: catName.trim(),
        code: catCode.trim() || undefined,
        description: catDescription.trim() || undefined,
        base_unit_name: catBaseName.trim(),
        base_unit_code: catBaseCode.trim() || undefined,
        base_unit_symbol: catBaseSymbol.trim(),
      }).unwrap();
      toast.success(`Unit category '${created.name}' created with base unit '${catBaseName.trim()}'.`);
      setIsCategoryOpen(false);
      setCatName("");
      setCatCode("");
      setCatDescription("");
      setCatBaseName("");
      setCatBaseCode("");
      setCatBaseSymbol("");
      setSelectedCategoryFilter(created.unit_category_id);
      refetch();
    } catch (err: unknown) {
      const errorObj = err as { data?: { message?: string }; message?: string };
      toast.error(errorObj?.data?.message || errorObj?.message || "Failed to create unit category.");
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim() || !symbol.trim()) {
      toast.error("Name, unique code, and symbol are required.");
      return;
    }

    const factor = parseFloat(conversionFactor);
    if (isNaN(factor) || factor <= 0) {
      toast.error("Conversion factor must be a positive decimal number.");
      return;
    }

    try {
      await createUnit({
        name: name.trim(),
        code: code.trim().toLowerCase(),
        symbol: symbol.trim(),
        description: description.trim() || undefined,
        conversion_factor: factor,
        unit_category_id: activeCreateCategoryId || undefined,
      }).unwrap();

      toast.success("Measurement unit created successfully!");
      setIsCreateOpen(false);
      setName("");
      setCode("");
      setSymbol("");
      setDescription("");
      setConversionFactor("1.0");
      refetch();
    } catch (err: unknown) {
      const errorObj = err as { data?: { message?: string }; message?: string };
      toast.error(errorObj?.data?.message || errorObj?.message || "Failed to create measurement unit.");
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUnit) return;

    try {
      await updateUnit({
        id: editingUnit.unit_id,
        data: {
          name: editingUnit.name.trim(),
          symbol: editingUnit.symbol.trim(),
          description: editingUnit.description?.trim() || undefined,
        },
      }).unwrap();

      toast.success("Measurement unit updated successfully!");
      setEditingUnit(null);
      refetch();
    } catch (err: unknown) {
      const errorObj = err as { data?: { message?: string }; message?: string };
      toast.error(errorObj?.data?.message || errorObj?.message || "Failed to update measurement unit.");
    }
  };

  const handleToggleStatus = async (unit: GoldMeasurementUnit) => {
    try {
      await toggleStatus({
        id: unit.unit_id,
        is_active: !unit.is_active,
      }).unwrap();

      toast.success(`Unit '${unit.name}' ${!unit.is_active ? "activated" : "deactivated"}.`);
      refetch();
    } catch (err: unknown) {
      const errorObj = err as { data?: { message?: string }; message?: string };
      toast.error(errorObj?.data?.message || errorObj?.message || "Failed to update unit status.");
    }
  };

  const filteredData = useMemo(() => {
    return units.filter((u) => {
      if (selectedCategoryFilter !== "all" && u.unit_category_id !== selectedCategoryFilter) {
        return false;
      }
      if (!search.trim()) return true;
      const term = search.toLowerCase();
      return (
        u.name.toLowerCase().includes(term) ||
        u.code.toLowerCase().includes(term) ||
        u.symbol.toLowerCase().includes(term) ||
        (u.unitCategory?.name && u.unitCategory.name.toLowerCase().includes(term)) ||
        (u.description && u.description.toLowerCase().includes(term))
      );
    });
  }, [units, search, selectedCategoryFilter]);

  const columns: ColumnDef<GoldMeasurementUnit>[] = useMemo(
    () => [
      {
        accessorKey: "name",
        header: "Unit Name & Code",
        cell: ({ row }) => {
          const u = row.original;
          return (
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center font-bold text-xs uppercase shrink-0 border ${
                  u.is_canonical_base
                    ? "bg-amber-500/15 border-amber-500/30 text-amber-600 dark:text-amber-400"
                    : "bg-muted border-border text-foreground"
                }`}
              >
                {u.symbol}
              </div>
              <div>
                <div className="font-semibold text-foreground flex items-center gap-1.5">
                  {u.name}
                  {u.is_canonical_base && (
                    <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30 text-[10px] py-0 px-1.5">
                      Canonical Base
                    </Badge>
                  )}
                </div>
                <div className="text-xs font-mono text-muted-foreground">code: {u.code}</div>
              </div>
            </div>
          );
        },
      },
      {
        id: "category",
        header: "Category",
        cell: ({ row }) => (
          <Badge variant="secondary" className="text-xs font-medium">
            {row.original.unitCategory?.name || "Mass"}
          </Badge>
        ),
      },
      {
        accessorKey: "symbol",
        header: "Symbol",
        cell: ({ row }) => (
          <Badge variant="outline" className="font-mono font-bold text-xs px-2.5 py-0.5">
            {row.original.symbol}
          </Badge>
        ),
      },
      {
        accessorKey: "conversion_factor",
        header: "Base Conversion Factor",
        cell: ({ row }) => {
          const u = row.original;
          const factor = parseFloat(String(u.conversion_factor));
          const baseUnit = u.unit_category_id ? baseUnitByCategoryId.get(u.unit_category_id) : undefined;
          const baseSymbol = baseUnit?.symbol || "g";
          return (
            <div>
              <div className="font-mono font-bold text-foreground text-sm">
                1 {u.symbol} = {factor.toLocaleString(undefined, { maximumFractionDigits: 6 })} {baseSymbol}
              </div>
              <div className="text-[11px] text-muted-foreground">
                Relative to {baseUnit?.name || "Gram"} ({u.unitCategory?.name || "Mass"})
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "description",
        header: "Description / Standard",
        cell: ({ row }) => {
          const desc = row.original.description;
          return (
            <div className="text-xs text-muted-foreground max-w-sm line-clamp-2">
              {desc || "Standard national measurement unit"}
            </div>
          );
        },
      },
      {
        accessorKey: "is_active",
        header: "Status",
        cell: ({ row }) => {
          const active = row.original.is_active;
          return (
            <Badge
              variant={active ? "default" : "secondary"}
              className={
                active
                  ? "bg-emerald-600/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/20 text-[10px] font-semibold"
                  : "text-[10px]"
              }
            >
              {active ? "Active" : "Deactivated"}
            </Badge>
          );
        },
      },
      {
        id: "actions",
        header: () => <div className="text-right">Actions</div>,
        cell: ({ row }) => {
          const u = row.original;
          return (
            <div className="flex items-center justify-end gap-1">
              {canUpdate && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setEditingUnit(u)}
                  className="h-8 px-2 text-xs"
                  title="Edit Unit"
                >
                  <Edit className="h-3.5 w-3.5" />
                </Button>
              )}
              {canDeactivate && !u.is_canonical_base && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleToggleStatus(u)}
                  className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  {u.is_active ? "Deactivate" : "Activate"}
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [canUpdate, canDeactivate, baseUnitByCategoryId]
  );

  return (
    <div className="space-y-6">
      <TableLayout
        title="Unit Configuration"
        description="Global unit categories and measurement units for Gold Operations and Mineral Production. Configure Mass, Volume, or custom unit categories with canonical base conversions."
        actions={
          canCreate
            ? [
                {
                  label: "New Unit Category",
                  icon: <Sparkles className="h-4 w-4" />,
                  variant: "outline",
                  onClick: () => setIsCategoryOpen(true),
                },
                {
                  label: "Add Measurement Unit",
                  icon: <PlusCircle className="h-4 w-4" />,
                  onClick: () => {
                    setUnitCategoryId(
                      selectedCategoryFilter !== "all"
                        ? selectedCategoryFilter
                        : categories[0]?.unit_category_id || ""
                    );
                    setIsCreateOpen(true);
                  },
                },
              ]
            : []
        }
      >
        <div className="p-4 border-b border-border bg-card/50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant={selectedCategoryFilter === "all" ? "default" : "outline"}
              className="h-8 text-xs"
              onClick={() => setSelectedCategoryFilter("all")}
            >
              All ({units.length})
            </Button>
            {categories.map((cat) => {
              const count = units.filter((u) => u.unit_category_id === cat.unit_category_id).length;
              const base = baseUnitByCategoryId.get(cat.unit_category_id);
              return (
                <Button
                  key={cat.unit_category_id}
                  type="button"
                  size="sm"
                  variant={selectedCategoryFilter === cat.unit_category_id ? "default" : "outline"}
                  className="h-8 text-xs"
                  onClick={() => setSelectedCategoryFilter(cat.unit_category_id)}
                >
                  {cat.name}
                  {base ? ` (${base.symbol})` : ""} · {count}
                </Button>
              );
            })}
          </div>
          <div className="flex items-center gap-2">
            <div className="max-w-xs w-full">
              <Input
                placeholder="Search units by name, symbol, or code..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-8 text-xs"
              />
            </div>
            {search && (
              <Button variant="ghost" size="sm" onClick={() => setSearch("")} className="h-8 px-2 text-xs">
                Clear
              </Button>
            )}
          </div>
        </div>

        <DataTable
          columns={columns}
          data={filteredData}
          isLoading={isLoading}
          isError={isError}
          onRetry={refetch}
        />
      </TableLayout>

      {/* ----------------- CREATE CATEGORY MODAL ----------------- */}
      <Dialog open={isCategoryOpen} onOpenChange={setIsCategoryOpen}>
        <DialogContent className="max-w-md">
          <form onSubmit={handleCreateCategory}>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-primary" />
                New Unit Category
              </DialogTitle>
              <DialogDescription>
                Define a custom unit category (alongside Mass and Volume) and its canonical base unit.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Category Name *</Label>
                  <Input
                    required
                    placeholder="e.g. Count, Area, Energy"
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    className="h-9 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Category Code</Label>
                  <Input
                    placeholder="Auto-generated if empty"
                    value={catCode}
                    onChange={(e) => setCatCode(e.target.value)}
                    className="h-9 text-sm font-mono"
                  />
                </div>
              </div>

              <div className="rounded-lg border p-3 space-y-3 bg-muted/20">
                <div className="text-xs font-semibold text-foreground">Canonical Base Unit (Factor = 1)</div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Base Unit Name *</Label>
                  <Input
                    required
                    placeholder="e.g. Piece, Square Meter, Megawatt-hour"
                    value={catBaseName}
                    onChange={(e) => setCatBaseName(e.target.value)}
                    className="h-9 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Base Unit Code</Label>
                    <Input
                      placeholder="Auto-generated"
                      value={catBaseCode}
                      onChange={(e) => setCatBaseCode(e.target.value)}
                      className="h-9 text-sm font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Base Symbol *</Label>
                    <Input
                      required
                      placeholder="e.g. pcs, m², MWh"
                      value={catBaseSymbol}
                      onChange={(e) => setCatBaseSymbol(e.target.value)}
                      className="h-9 text-sm font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Description</Label>
                <Textarea
                  placeholder="Optional category description..."
                  value={catDescription}
                  onChange={(e) => setCatDescription(e.target.value)}
                  rows={2}
                  className="text-sm resize-none"
                />
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => setIsCategoryOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isCreatingCategory}>
                {isCreatingCategory ? "Creating..." : "Create Category"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ----------------- CREATE UNIT MODAL ----------------- */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="max-w-md">
          <form onSubmit={handleCreate}>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <PlusCircle className="h-5 w-5 text-primary" />
                Add Measurement Unit
              </DialogTitle>
              <DialogDescription>
                Define a new unit under a category and its exact conversion multiplier to that category&apos;s base unit.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Unit Category *</Label>
                <select
                  className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                  value={activeCreateCategoryId}
                  onChange={(e) => setUnitCategoryId(e.target.value)}
                >
                  {categories.map((cat) => {
                    const base = baseUnitByCategoryId.get(cat.unit_category_id);
                    return (
                      <option key={cat.unit_category_id} value={cat.unit_category_id}>
                        {cat.name} {base ? `(Base: ${base.name} - ${base.symbol})` : ""}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Unit Name *</Label>
                <Input
                  required
                  placeholder="e.g. Shekel, Tola, Gallon, Barrel"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-9 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Unique Code *</Label>
                  <Input
                    required
                    placeholder="e.g. barrel"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="h-9 text-sm font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Symbol *</Label>
                  <Input
                    required
                    placeholder="e.g. bbl, oz, tl"
                    value={symbol}
                    onChange={(e) => setSymbol(e.target.value)}
                    className="h-9 text-sm font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">
                  Conversion Factor ({activeCreateBaseUnit?.name || "Base Unit"}) *
                </Label>
                <Input
                  required
                  type="number"
                  step="0.000001"
                  min="0.000001"
                  placeholder="e.g. 1000"
                  value={conversionFactor}
                  onChange={(e) => setConversionFactor(e.target.value)}
                  className="h-9 text-sm font-mono"
                />
                <p className="text-[11px] text-muted-foreground">
                  1 {symbol || "unit"} = {conversionFactor || "X"} {activeCreateBaseUnit?.symbol || "base unit"}
                </p>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Description</Label>
                <Textarea
                  placeholder="Cultural or customary weight description..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                  className="text-sm resize-none"
                />
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => setIsCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isCreating}>
                {isCreating ? "Saving..." : "Create Unit"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ----------------- EDIT MODAL ----------------- */}
      <Dialog open={Boolean(editingUnit)} onOpenChange={(open) => !open && setEditingUnit(null)}>
        <DialogContent className="max-w-md">
          {editingUnit && (
            <form onSubmit={handleUpdate}>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Edit className="h-5 w-5 text-primary" />
                  Edit Measurement Unit
                </DialogTitle>
                <DialogDescription>
                  Update permitted metadata for {editingUnit.name}. Conversion factor and code are locked for units with recorded transactions to preserve historical data integrity.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Unit Name *</Label>
                  <Input
                    required
                    value={editingUnit.name}
                    onChange={(e) => setEditingUnit({ ...editingUnit, name: e.target.value })}
                    className="h-9 text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Symbol *</Label>
                  <Input
                    required
                    value={editingUnit.symbol}
                    onChange={(e) => setEditingUnit({ ...editingUnit, symbol: e.target.value })}
                    className="h-9 text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Description</Label>
                  <Textarea
                    value={editingUnit.description || ""}
                    onChange={(e) =>
                      setEditingUnit({ ...editingUnit, description: e.target.value })
                    }
                    rows={2}
                    className="text-sm resize-none"
                  />
                </div>
              </div>

              <DialogFooter className="gap-2">
                <Button type="button" variant="outline" onClick={() => setEditingUnit(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isUpdating}>
                  {isUpdating ? "Saving..." : "Update Unit"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

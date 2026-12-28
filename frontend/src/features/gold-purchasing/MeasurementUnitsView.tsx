"use client";

import { useState, useMemo } from "react";
import { ColumnDef } from "@tanstack/react-table";
import {
  PlusCircle,
  Edit,
  Sparkles,
  Layers,
  Ruler,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  useUpdateUnitCategoryMutation,
  useCreateGoldUnitMutation,
  useUpdateGoldUnitMutation,
  useToggleGoldUnitStatusMutation,
} from "@/redux/api/goldApi";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import type {
  GoldMeasurementUnit,
  OperationScope,
  UnitCategory,
} from "@/redux/types/gold";

const OPERATION_OPTIONS: Array<{
  value: OperationScope;
  label: string;
  description: string;
  badgeClass: string;
}> = [
  {
    value: "gold_operation",
    label: "Gold Operation",
    description: "Gold purchasing, center oversight, and gold price configuration",
    badgeClass: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  },
  {
    value: "gcl_operation",
    label: "GCL Operation",
    description: "Gas / Condensate / LNG production items and daily reporting",
    badgeClass: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
  },
  {
    value: "production",
    label: "Production",
    description: "Minerals & Production Item configuration and company production reporting",
    badgeClass: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  },
];

const OPERATION_META = new Map(OPERATION_OPTIONS.map((o) => [o.value, o]));

export function MeasurementUnitsView() {
  const { canAny } = usePermissions();
  const canCreate = canAny([
    "GOLD_UNITS:CREATE",
    "GOLD_UNITS:MANAGE",
    "UNIT_CATEGORIES:CREATE",
    "UNIT_CATEGORIES:MANAGE",
  ]);
  const canUpdate = canAny([
    "GOLD_UNITS:UPDATE",
    "GOLD_UNITS:MANAGE",
    "UNIT_CATEGORIES:UPDATE",
    "UNIT_CATEGORIES:MANAGE",
  ]);
  const canDeactivate = canAny(["GOLD_UNITS:DEACTIVATE", "GOLD_UNITS:MANAGE"]);

  const {
    data: categories = [],
    isLoading: isCategoriesLoading,
    isError: isCategoriesError,
    refetch: refetchCategories,
  } = useGetUnitCategoriesQuery();
  const {
    data: units = [],
    isLoading,
    isError,
    refetch,
  } = useGetGoldUnitsQuery();

  const [createCategory, { isLoading: isCreatingCategory }] = useCreateUnitCategoryMutation();
  const [updateCategory, { isLoading: isUpdatingCategory }] = useUpdateUnitCategoryMutation();
  const [createUnit, { isLoading: isCreating }] = useCreateGoldUnitMutation();
  const [updateUnit, { isLoading: isUpdating }] = useUpdateGoldUnitMutation();
  const [toggleStatus] = useToggleGoldUnitStatusMutation();

  const [activeTab, setActiveTab] = useState<"categories" | "units">("categories");

  // Category Filters
  const [categorySearch, setCategorySearch] = useState("");
  const [operationFilter, setOperationFilter] = useState<string>("all");

  // Unit Filters
  const [search, setSearch] = useState("");
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>("all");

  // Create Category Modal State
  const [isCategoryOpen, setIsCategoryOpen] = useState(false);
  const [catName, setCatName] = useState("");
  const [catCode, setCatCode] = useState("");
  const [catDescription, setCatDescription] = useState("");
  const [catOperations, setCatOperations] = useState<OperationScope[]>(["production"]);
  const [catBaseName, setCatBaseName] = useState("");
  const [catBaseCode, setCatBaseCode] = useState("");
  const [catBaseSymbol, setCatBaseSymbol] = useState("");

  // Edit Category Modal State
  const [editingCategory, setEditingCategory] = useState<{
    unit_category_id: string;
    name: string;
    code: string;
    description: string;
    assigned_operations: OperationScope[];
    is_active: boolean;
  } | null>(null);

  // Create Unit Modal State
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [unitCategoryId, setUnitCategoryId] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [symbol, setSymbol] = useState("");
  const [description, setDescription] = useState("");
  const [conversionFactor, setConversionFactor] = useState("1.0");

  // Edit Unit Modal State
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

  const unitCountByCategoryId = useMemo(() => {
    const counts = new Map<string, number>();
    for (const u of units) {
      if (u.unit_category_id) {
        counts.set(u.unit_category_id, (counts.get(u.unit_category_id) || 0) + 1);
      }
    }
    return counts;
  }, [units]);

  const activeCreateCategoryId =
    unitCategoryId ||
    (selectedCategoryFilter !== "all" ? selectedCategoryFilter : categories[0]?.unit_category_id || "");
  const activeCreateBaseUnit = activeCreateCategoryId
    ? baseUnitByCategoryId.get(activeCreateCategoryId)
    : undefined;

  const toggleOperationSelection = (
    list: OperationScope[],
    op: OperationScope,
    setter: (next: OperationScope[]) => void
  ) => {
    if (list.includes(op)) {
      setter(list.filter((item) => item !== op));
    } else {
      setter([...list, op]);
    }
  };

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
        assigned_operations: catOperations,
        base_unit_name: catBaseName.trim(),
        base_unit_code: catBaseCode.trim() || undefined,
        base_unit_symbol: catBaseSymbol.trim(),
      }).unwrap();
      toast.success(`Unit category '${created.name}' created with base unit '${catBaseName.trim()}'.`);
      setIsCategoryOpen(false);
      setCatName("");
      setCatCode("");
      setCatDescription("");
      setCatOperations(["production"]);
      setCatBaseName("");
      setCatBaseCode("");
      setCatBaseSymbol("");
      setSelectedCategoryFilter(created.unit_category_id);
      refetchCategories();
      refetch();
    } catch (err: unknown) {
      const errorObj = err as { data?: { message?: string }; message?: string };
      toast.error(errorObj?.data?.message || errorObj?.message || "Failed to create unit category.");
    }
  };

  const handleUpdateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory) return;
    if (!editingCategory.name.trim()) {
      toast.error("Category name is required.");
      return;
    }
    try {
      await updateCategory({
        id: editingCategory.unit_category_id,
        data: {
          name: editingCategory.name.trim(),
          description: editingCategory.description.trim() || undefined,
          assigned_operations: editingCategory.assigned_operations,
          is_active: editingCategory.is_active,
        },
      }).unwrap();
      toast.success(`Category '${editingCategory.name.trim()}' updated successfully.`);
      setEditingCategory(null);
      refetchCategories();
      refetch();
    } catch (err: unknown) {
      const errorObj = err as { data?: { message?: string }; message?: string };
      toast.error(errorObj?.data?.message || errorObj?.message || "Failed to update unit category.");
    }
  };

  const handleToggleCategoryStatus = async (cat: UnitCategory) => {
    try {
      await updateCategory({
        id: cat.unit_category_id,
        data: { is_active: !cat.is_active },
      }).unwrap();
      toast.success(`Category '${cat.name}' ${!cat.is_active ? "activated" : "deactivated"}.`);
      refetchCategories();
      refetch();
    } catch (err: unknown) {
      const errorObj = err as { data?: { message?: string }; message?: string };
      toast.error(errorObj?.data?.message || errorObj?.message || "Failed to update category status.");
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
      refetchCategories();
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
      refetchCategories();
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

  const filteredCategories = useMemo(() => {
    return categories.filter((cat) => {
      const ops = Array.isArray(cat.assigned_operations) ? cat.assigned_operations : [];
      if (operationFilter !== "all" && !ops.includes(operationFilter as OperationScope)) {
        return false;
      }
      if (!categorySearch.trim()) return true;
      const term = categorySearch.toLowerCase();
      return (
        cat.name.toLowerCase().includes(term) ||
        cat.code.toLowerCase().includes(term) ||
        (cat.description && cat.description.toLowerCase().includes(term))
      );
    });
  }, [categories, categorySearch, operationFilter]);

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

  const categoryColumns: ColumnDef<UnitCategory>[] = useMemo(
    () => [
      {
        accessorKey: "name",
        header: "Category Name",
        cell: ({ row }) => {
          const cat = row.original;
          return (
            <div>
              <div className="font-semibold text-foreground flex items-center gap-1.5">
                {cat.name}
                {cat.is_system_default && (
                  <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px] py-0 px-1.5">
                    System Default
                  </Badge>
                )}
              </div>
              <div className="text-xs font-mono text-muted-foreground">code: {cat.code}</div>
            </div>
          );
        },
      },
      {
        id: "unit_count",
        header: "Units Count",
        cell: ({ row }) => {
          const cat = row.original;
          const count =
            typeof cat.unit_count === "number"
              ? cat.unit_count
              : unitCountByCategoryId.get(cat.unit_category_id) || 0;
          return (
            <button
              type="button"
              onClick={() => {
                setSelectedCategoryFilter(cat.unit_category_id);
                setActiveTab("units");
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/50 px-2.5 py-0.5 text-xs font-semibold hover:bg-muted transition-colors"
              title="View measurement units in this category"
            >
              <span>{count}</span>
              <span className="text-muted-foreground font-normal">
                {count === 1 ? "unit" : "units"}
              </span>
            </button>
          );
        },
      },
      {
        id: "base_unit",
        header: "Canonical Base Unit",
        cell: ({ row }) => {
          const base = baseUnitByCategoryId.get(row.original.unit_category_id);
          return base ? (
            <div className="text-xs">
              <span className="font-medium text-foreground">{base.name}</span>{" "}
              <Badge variant="outline" className="font-mono text-[10px] px-1.5 py-0">
                {base.symbol}
              </Badge>
            </div>
          ) : (
            <span className="text-xs text-muted-foreground">—</span>
          );
        },
      },
      {
        id: "assigned_operations",
        header: "Assigned Operations",
        cell: ({ row }) => {
          const ops = Array.isArray(row.original.assigned_operations)
            ? row.original.assigned_operations
            : [];
          if (ops.length === 0) {
            return <span className="text-xs text-muted-foreground italic">Unassigned</span>;
          }
          return (
            <div className="flex flex-wrap gap-1">
              {ops.map((op) => {
                const meta = OPERATION_META.get(op);
                return (
                  <Badge
                    key={op}
                    variant="outline"
                    className={`text-[10px] font-semibold ${meta?.badgeClass || ""}`}
                  >
                    {meta?.label || op}
                  </Badge>
                );
              })}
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
              {active ? "Active" : "Inactive"}
            </Badge>
          );
        },
      },
      {
        id: "actions",
        header: () => <div className="text-right">Actions</div>,
        cell: ({ row }) => {
          const cat = row.original;
          return (
            <div className="flex items-center justify-end gap-1">
              {canUpdate && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setEditingCategory({
                      unit_category_id: cat.unit_category_id,
                      name: cat.name,
                      code: cat.code,
                      description: cat.description || "",
                      assigned_operations: Array.isArray(cat.assigned_operations)
                        ? cat.assigned_operations
                        : [],
                      is_active: cat.is_active,
                    })
                  }
                  className="h-8 px-2 text-xs"
                  title="Edit Category & Assign Operations"
                >
                  <Edit className="h-3.5 w-3.5 mr-1" />
                  Edit / Assign
                </Button>
              )}
              {canDeactivate && !cat.is_system_default && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleToggleCategoryStatus(cat)}
                  className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  {cat.is_active ? "Deactivate" : "Activate"}
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [canUpdate, canDeactivate, baseUnitByCategoryId, unitCountByCategoryId]
  );

  const unitColumns: ColumnDef<GoldMeasurementUnit>[] = useMemo(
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
      <Tabs
        value={activeTab}
        onValueChange={(val) => setActiveTab(val as "categories" | "units")}
        className="space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="categories" className="gap-2">
              <Layers className="h-4 w-4" />
              Category Configuration ({categories.length})
            </TabsTrigger>
            <TabsTrigger value="units" className="gap-2">
              <Ruler className="h-4 w-4" />
              Measurement Unit Configuration ({units.length})
            </TabsTrigger>
          </TabsList>
        </div>

        {/* ----------------- TAB 1: CATEGORY CONFIGURATION ----------------- */}
        <TabsContent value="categories" className="mt-0">
          <TableLayout
            title="Category Configuration"
            description="Configure global unit categories, view unit counts, and assign each category to one or more mining operations (GCL Operation, Gold Operation, Production)."
            actions={
              canCreate
                ? [
                    {
                      label: "New Unit Category",
                      icon: <Sparkles className="h-4 w-4" />,
                      onClick: () => setIsCategoryOpen(true),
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
                  variant={operationFilter === "all" ? "default" : "outline"}
                  className="h-8 text-xs"
                  onClick={() => setOperationFilter("all")}
                >
                  All Operations ({categories.length})
                </Button>
                {OPERATION_OPTIONS.map((op) => {
                  const count = categories.filter(
                    (c) =>
                      Array.isArray(c.assigned_operations) &&
                      c.assigned_operations.includes(op.value)
                  ).length;
                  return (
                    <Button
                      key={op.value}
                      type="button"
                      size="sm"
                      variant={operationFilter === op.value ? "default" : "outline"}
                      className="h-8 text-xs"
                      onClick={() => setOperationFilter(op.value)}
                    >
                      {op.label} · {count}
                    </Button>
                  );
                })}
              </div>
              <div className="flex items-center gap-2">
                <div className="max-w-xs w-full">
                  <Input
                    placeholder="Search categories..."
                    value={categorySearch}
                    onChange={(e) => setCategorySearch(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                {categorySearch && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setCategorySearch("")}
                    className="h-8 px-2 text-xs"
                  >
                    Clear
                  </Button>
                )}
              </div>
            </div>

            <DataTable
              columns={categoryColumns}
              data={filteredCategories}
              isLoading={isCategoriesLoading}
              isError={isCategoriesError}
              onRetry={refetchCategories}
            />
          </TableLayout>
        </TabsContent>

        {/* ----------------- TAB 2: MEASUREMENT UNIT CONFIGURATION ----------------- */}
        <TabsContent value="units" className="mt-0">
          <TableLayout
            title="Measurement Unit Configuration"
            description="Configure measurement units under each category with canonical base conversion factors."
            actions={
              canCreate
                ? [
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
                  const count = unitCountByCategoryId.get(cat.unit_category_id) || 0;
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
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSearch("")}
                    className="h-8 px-2 text-xs"
                  >
                    Clear
                  </Button>
                )}
              </div>
            </div>

            <DataTable
              columns={unitColumns}
              data={filteredData}
              isLoading={isLoading}
              isError={isError}
              onRetry={refetch}
            />
          </TableLayout>
        </TabsContent>
      </Tabs>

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
                Define a unit category, its canonical base unit, and which mining operations can use its units.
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

              <div className="space-y-2">
                <Label className="text-xs font-semibold">Assign to Operations</Label>
                <div className="grid gap-2 rounded-lg border p-3 bg-muted/20">
                  {OPERATION_OPTIONS.map((op) => {
                    const checked = catOperations.includes(op.value);
                    return (
                      <label
                        key={op.value}
                        className="flex items-start gap-2.5 cursor-pointer text-xs"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            toggleOperationSelection(catOperations, op.value, setCatOperations)
                          }
                          className="h-4 w-4 rounded border-input accent-primary mt-0.5"
                        />
                        <div>
                          <div className="font-semibold text-foreground">{op.label}</div>
                          <div className="text-[11px] text-muted-foreground">{op.description}</div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-lg border p-3 space-y-3 bg-muted/20">
                <div className="text-xs font-semibold text-foreground">
                  Canonical Base Unit (Factor = 1)
                </div>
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

      {/* ----------------- EDIT CATEGORY & ASSIGN OPERATIONS MODAL ----------------- */}
      <Dialog
        open={Boolean(editingCategory)}
        onOpenChange={(open) => !open && setEditingCategory(null)}
      >
        <DialogContent className="max-w-md">
          {editingCategory && (
            <form onSubmit={handleUpdateCategory}>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Edit className="h-5 w-5 text-primary" />
                  Edit Category &amp; Operation Assignments
                </DialogTitle>
                <DialogDescription>
                  Update metadata for <span className="font-semibold">{editingCategory.name}</span>{" "}
                  and choose which mining operation modules can use its measurement units.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Category Name *</Label>
                  <Input
                    required
                    value={editingCategory.name}
                    onChange={(e) =>
                      setEditingCategory({ ...editingCategory, name: e.target.value })
                    }
                    className="h-9 text-sm"
                  />
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-semibold">
                    Assigned Operations (Multi-Select)
                  </Label>
                  <div className="grid gap-2 rounded-lg border p-3 bg-muted/20">
                    {OPERATION_OPTIONS.map((op) => {
                      const checked = editingCategory.assigned_operations.includes(op.value);
                      return (
                        <label
                          key={op.value}
                          className="flex items-start gap-2.5 cursor-pointer text-xs"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              toggleOperationSelection(
                                editingCategory.assigned_operations,
                                op.value,
                                (next) =>
                                  setEditingCategory({
                                    ...editingCategory,
                                    assigned_operations: next,
                                  })
                              )
                            }
                            className="h-4 w-4 rounded border-input accent-primary mt-0.5"
                          />
                          <div>
                            <div className="font-semibold text-foreground">{op.label}</div>
                            <div className="text-[11px] text-muted-foreground">
                              {op.description}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Description</Label>
                  <Textarea
                    value={editingCategory.description}
                    onChange={(e) =>
                      setEditingCategory({ ...editingCategory, description: e.target.value })
                    }
                    rows={2}
                    className="text-sm resize-none"
                  />
                </div>
              </div>

              <DialogFooter className="gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingCategory(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={isUpdatingCategory}>
                  {isUpdatingCategory ? "Saving..." : "Save Changes"}
                </Button>
              </DialogFooter>
            </form>
          )}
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
                Define a new unit under a category and its exact conversion multiplier to that
                category&apos;s base unit.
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
                  1 {symbol || "unit"} = {conversionFactor || "X"}{" "}
                  {activeCreateBaseUnit?.symbol || "base unit"}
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

      {/* ----------------- EDIT UNIT MODAL ----------------- */}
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
                  Update permitted metadata for {editingUnit.name}. Conversion factor and code are
                  locked for units with recorded transactions to preserve historical data
                  integrity.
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

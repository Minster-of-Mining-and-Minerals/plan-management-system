"use client";

import React, { useMemo, useState } from "react";
import { getCurrentFiscalYearDefaults } from "@/utils/calendarUtils";
import { isUnitReportingScope, getReportingOwner } from "@/lib/reportingScope";
import { useGetRegionalAssignedRequirementsQuery } from "@/redux/api/nationalReportingApi";
import {
  useGetNationalRequirementsQuery,
  useCreateNationalRequirementMutation,
  useUpdateNationalRequirementMutation,
  useDeleteNationalRequirementMutation,
  useAssignRequirementToRegionsMutation,
  useGetNationalUnitsCatalogQuery,
  useGetNationalCategoriesQuery,
} from "@/redux/api/nationalReportingApi";
import { useReportingTargetUnits } from "./useReportingTargetUnits";
import { useGetGovernmentStructuresQuery } from "@/redux/api/governmentStructureApi";
import { useGetInternalStructuresQuery } from "@/redux/api/internalStructureApi";
import { useGetUsersQuery } from "@/redux/api/userApi";
import { NationalReportingRequirement } from "@/redux/types/nationalReporting";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import { ColumnDef } from "@tanstack/react-table";
import { ActiveStatusBadge } from "@/components/ui/active-status-badge";
import type { FilterField, ActionButton } from "@/types/tableLayout";
import { useSearchParams } from "next/navigation";
import { matchesSearchQuery } from "@/utils/tableUtils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Plus,
  Edit,
  Trash2,
  Share2,
  Calendar,
  Layers,
  Scale,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  FolderOpen,
  CheckCircle2,
  ArrowLeft,
} from "lucide-react";
import { toast } from "sonner";
import { NationalUnitConfigTab } from "./NationalUnitConfigTab";
import {
  calculateAnnualEndDate,
  validateAnnualDateRange,
  generateReportingPeriods,
} from "@/utils/nationalReportingPeriodUtils";
import { CalendarSystemSelector } from "@/components/ui/calendar-system-selector";
import { DualCalendarDatePicker } from "@/components/ui/dual-calendar-date-picker";
import { CalendarDateDisplay } from "@/components/ui/calendar-date-display";
import type { CalendarSystem } from "@/utils/calendarUtils";
import type { NationalReportingPlan } from "@/redux/types/nationalReporting";

interface NationalRequirementsTabProps {
  planId?: string;
  activePlan?: NationalReportingPlan | null;
  onBackToPlans?: () => void;
}

export function NationalRequirementsTab({ planId, activePlan, onBackToPlans }: NationalRequirementsTabProps = {}) {
  const searchParams = useSearchParams();
  const urlPlanId = searchParams.get("planId") || planId || activePlan?.plan_id;
  const searchQuery = searchParams.get("search") || "";

  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [frequencyFilter, setFrequencyFilter] = useState("all");
  const [regionFilter, setRegionFilter] = useState("all");
  const [subTab, setSubTab] = useState<"catalog" | "units">("catalog");

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingReq, setEditingReq] = useState<NationalReportingRequirement | null>(null);
  const [assigningReq, setAssigningReq] = useState<NationalReportingRequirement | null>(null);

  // Category Collapsible State
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});

  // Queries (filtered by plan_id if provided)
  const {
    data: requirements = [],
    isLoading,
    isError,
    refetch,
  } = useGetNationalRequirementsQuery(urlPlanId ? { plan_id: urlPlanId } : {});

  const { data: unitsCatalog = {} } = useGetNationalUnitsCatalogQuery();
  const { data: customCategories = [] } = useGetNationalCategoriesQuery();
  const { data: regions = [] } = useReportingTargetUnits();

  // Map of category code -> category object for fast lookups
  const categoryMap = useMemo(() => {
    const map = new Map<string, (typeof customCategories)[0]>();
    customCategories.forEach((cat) => {
      map.set(cat.code, cat);
    });
    return map;
  }, [customCategories]);

  // Dynamic filter options based on real-world categories
  const dynamicCategories = useMemo(() => {
    const list: Array<{ value: string; label: string }> = [
      { value: "all", label: "All Categories" },
    ];
    customCategories.forEach((cat) => {
      list.push({
        value: cat.code,
        label: `${cat.icon || "📊"} ${cat.label}`,
      });
    });
    return list;
  }, [customCategories]);

  // Mutations
  const [createRequirement, { isLoading: isCreating }] = useCreateNationalRequirementMutation();
  const [updateRequirement, { isLoading: isUpdating }] = useUpdateNationalRequirementMutation();
  const [deleteRequirement] = useDeleteNationalRequirementMutation();
  const [assignToRegions, { isLoading: isAssigning }] = useAssignRequirementToRegionsMutation();

  // Inside a region / zone workspace this screen manages the unit's own KPIs
  const unitScope = isUnitReportingScope();
  const ownerUnitId = getReportingOwner();
  const { data: sectors = [] } = useGetGovernmentStructuresQuery({ is_active: true }, { skip: unitScope });
  const { data: internalDepts = [] } = useGetInternalStructuresQuery({ is_active: true }, { skip: unitScope });
  const { data: users = [] } = useGetUsersQuery({ limit: 200 }, { skip: unitScope });
  // KPIs assigned to this unit by the level above (a unit KPI can roll up into one of them)
  const { data: kpisAssignedToUs = [] } = useGetRegionalAssignedRequirementsQuery(
    { regionId: ownerUnitId || "" },
    { skip: !unitScope || !ownerUnitId }
  );

  // Optional Mother Sector & Personnel Cascading at Creation
  const [creationSectorId, setCreationSectorId] = useState<string>("none");
  const [creationDeptId, setCreationDeptId] = useState<string>("all");
  const [creationUserId, setCreationUserId] = useState<string>("none");

  // Form State for Create / Edit
  const [formData, setFormData] = useState({
    code: "",
    title: "",
    description: "",
    category: "cat_export_minerals",
    unit_category: "mass",
    expected_unit: "kg",
    frequency: "quarterly",
    requires_numeric: true,
    requires_narrative: false,
    requires_evidence: false,
    effective_start_date: "",
    effective_end_date: "",
    calendar_system: "GC" as CalendarSystem,
    is_active: true,
    linked_requirement_id: "",
  });

  // Assign Form State
  const [selectedRegionIds, setSelectedRegionIds] = useState<string[]>([]);
  const [regionAnnualTargets, setRegionAnnualTargets] = useState<Record<string, string>>({});
  const [bulkAnnualTarget, setBulkAnnualTarget] = useState<string>("");
  const [isMandatory, setIsMandatory] = useState(true);
  const [assignNotes, setAssignNotes] = useState("");

  const handleOpenCreate = () => {
    const ecDefaults = getCurrentFiscalYearDefaults(activePlan?.calendar_system || "EC");
    const defaultStart = activePlan?.start_date || ecDefaults.startDate;
    const defaultEnd = activePlan?.end_date || ecDefaults.endDate || calculateAnnualEndDate(defaultStart);
    setFormData({
      code: "",
      title: "",
      description: "",
      category: customCategories[0]?.code || "cat_export_minerals",
      unit_category: "mass",
      expected_unit: "kg",
      frequency: "quarterly",
      requires_numeric: true,
      requires_narrative: false,
      requires_evidence: false,
      effective_start_date: defaultStart,
      effective_end_date: defaultEnd,
      calendar_system: (activePlan?.calendar_system as CalendarSystem) || "EC",
      is_active: true,
      linked_requirement_id: "",
    });
    setEditingReq(null);
    setCreationSectorId("none");
    setCreationDeptId("all");
    setCreationUserId("none");
    setIsCreateOpen(true);
  };

  const handleOpenEdit = (req: NationalReportingRequirement) => {
    setEditingReq(req);
    setFormData({
      code: req.code,
      title: req.title,
      description: req.description || "",
      category: req.category,
      unit_category: req.unit_category || "mass",
      expected_unit: req.expected_unit,
      frequency: req.frequency,
      requires_numeric: req.requires_numeric,
      requires_narrative: req.requires_narrative,
      requires_evidence: req.requires_evidence,
      effective_start_date: req.effective_start_date || activePlan?.start_date || "",
      effective_end_date: req.effective_end_date || activePlan?.end_date || "",
      calendar_system: (req.calendar_system as CalendarSystem) || (activePlan?.calendar_system as CalendarSystem) || "EC",
      is_active: req.is_active,
      linked_requirement_id: (req as any).linked_requirement_id || "",
    });
    setIsCreateOpen(true);
  };

  const previewPeriods =
    (formData.effective_start_date || activePlan?.start_date) && (formData.effective_end_date || activePlan?.end_date)
      ? generateReportingPeriods(
          formData.effective_start_date || activePlan?.start_date || "",
          formData.effective_end_date || activePlan?.end_date || "",
          formData.frequency,
          formData.calendar_system || activePlan?.calendar_system || "EC"
        )
      : [];

  const handleSaveRequirement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.code.trim() || !formData.title.trim()) {
      toast.error("Code and Title are required");
      return;
    }

    const effectivePlanId = urlPlanId || activePlan?.plan_id || editingReq?.plan_id;
    const effectiveStart = activePlan?.start_date || formData.effective_start_date;
    const effectiveEnd = activePlan?.end_date || formData.effective_end_date;
    const effectiveCal = activePlan?.calendar_system || formData.calendar_system || "EC";

    if (effectiveStart && effectiveEnd) {
      const check = validateAnnualDateRange(
        effectiveStart,
        effectiveEnd
      );
      if (!check.valid) {
        toast.error(check.message);
        return;
      }
    }

    const payload: any = {
      ...formData,
      plan_id: effectivePlanId,
      code: formData.code.trim().toUpperCase(),
      title: formData.title.trim(),
      description: formData.description?.trim() || null,
      expected_unit: formData.expected_unit?.trim(),
      effective_start_date: effectiveStart || null,
      effective_end_date: effectiveEnd || null,
      calendar_system: effectiveCal,
      linked_requirement_id: unitScope ? formData.linked_requirement_id || null : undefined,
    };

    try {
      if (editingReq) {
        await updateRequirement({
          id: editingReq.requirement_id,
          data: payload,
        }).unwrap();
        toast.success("National requirement updated successfully");
      } else {
        await createRequirement(payload).unwrap();
        toast.success("National requirement created successfully");
      }
      setIsCreateOpen(false);
    } catch (err: any) {
      toast.error(err?.data?.message || err?.message || "Failed to save requirement");
    }
  };

  const handleDelete = async (req: NationalReportingRequirement) => {
    if (!confirm(`Are you sure you want to delete requirement '${req.code}'?`)) return;
    try {
      const res = await deleteRequirement(req.requirement_id).unwrap();
      toast.success(res?.message || "Requirement deleted");
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to delete requirement");
    }
  };

  const handleOpenAssign = (req: NationalReportingRequirement) => {
    setAssigningReq(req);
    const existingIds = req.assignments?.map((a) => a.region_id) || [];
    setSelectedRegionIds(existingIds);
    const targets: Record<string, string> = {};
    req.assignments?.forEach((a) => {
      if (a.annual_target != null) {
        targets[a.region_id] = String(a.annual_target);
      }
    });
    setRegionAnnualTargets(targets);
    setBulkAnnualTarget("");
    setIsMandatory(true);
    setAssignNotes("");
  };

  const handleSaveAssignment = async () => {
    if (!assigningReq) return;
    if (
      selectedRegionIds.length === 0 &&
      (assigningReq.assignments?.length || 0) > 0 &&
      !confirm(
        `Remove all ${assigningReq.assignments?.length} regional assignment(s) for '${assigningReq.code}'?`
      )
    ) {
      return;
    }

    try {
      await assignToRegions({
        requirementId: assigningReq.requirement_id,
        regionIds: selectedRegionIds,
        regionTargets: regionAnnualTargets,
        annualTarget: bulkAnnualTarget ? Number(bulkAnnualTarget) : null,
        isMandatory,
        notes: assignNotes,
      }).unwrap();
      toast.success(
        selectedRegionIds.length === 0
          ? "All regional assignments removed successfully"
          : "Regional assignments and targets updated successfully"
      );
      setAssigningReq(null);
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to update regional assignments");
    }
  };

  const availableUnits =
    unitsCatalog[formData.unit_category]?.units || [formData.expected_unit];

  // Filtering data
  const filteredData = useMemo(() => {
    return requirements.filter((req) => {
      if (categoryFilter !== "all" && req.category !== categoryFilter) return false;
      if (statusFilter === "active" && !req.is_active) return false;
      if (statusFilter === "inactive" && req.is_active) return false;
      if (frequencyFilter !== "all" && req.frequency !== frequencyFilter) return false;
      if (regionFilter === "unassigned" && (req.assignments?.length || 0) > 0) return false;
      if (
        regionFilter !== "all" &&
        regionFilter !== "unassigned" &&
        !(req.assignments || []).some((a) => a.region_id === regionFilter)
      ) {
        return false;
      }

      const catMeta = categoryMap.get(req.category);
      return matchesSearchQuery(searchQuery, [
        req.code,
        req.title,
        req.description,
        req.expected_unit,
        req.category,
        catMeta?.label || "",
      ]);
    });
  }, [requirements, categoryFilter, statusFilter, frequencyFilter, regionFilter, searchQuery, categoryMap]);

  // Group filtered data by Global Category
  const groupedCategories = useMemo(() => {
    const map = new Map<string, NationalReportingRequirement[]>();
    filteredData.forEach((req) => {
      const catKey = req.category || "uncategorized";
      if (!map.has(catKey)) map.set(catKey, []);
      map.get(catKey)!.push(req);
    });

    const list: Array<{
      code: string;
      label: string;
      icon: string;
      description?: string;
      frequency_default?: string;
      requirements: NationalReportingRequirement[];
      assignedRegionsCount: number;
    }> = [];

    // Prioritize categories from customCategories order
    customCategories.forEach((cat) => {
      const reqs = map.get(cat.code);
      if (reqs && reqs.length > 0) {
        const uniqueRegions = new Set<string>();
        reqs.forEach((r) => r.assignments?.forEach((a) => uniqueRegions.add(a.region_id)));
        list.push({
          code: cat.code,
          label: cat.label,
          icon: cat.icon || "📊",
          description: cat.description,
          frequency_default: cat.frequency_default,
          requirements: reqs,
          assignedRegionsCount: uniqueRegions.size,
        });
        map.delete(cat.code);
      }
    });

    // Any remaining categories not in customCategories
    map.forEach((reqs, code) => {
      const uniqueRegions = new Set<string>();
      reqs.forEach((r) => r.assignments?.forEach((a) => uniqueRegions.add(a.region_id)));
      list.push({
        code,
        label: code.replace(/^cat_/, "").replace(/_/g, " "),
        icon: "📁",
        requirements: reqs,
        assignedRegionsCount: uniqueRegions.size,
      });
    });

    return list;
  }, [filteredData, customCategories]);

  // Collapsible helper functions
  const isCategoryExpanded = (code: string) => {
    // If user is searching, auto-expand matching categories
    if (searchQuery.trim().length > 0) return true;
    return !collapsedCategories[code];
  };

  const toggleCategory = (code: string) => {
    setCollapsedCategories((prev) => ({
      ...prev,
      [code]: !prev[code],
    }));
  };

  const handleExpandAll = () => {
    setCollapsedCategories({});
  };

  const handleCollapseAll = () => {
    const allCollapsed: Record<string, boolean> = {};
    groupedCategories.forEach((g) => {
      allCollapsed[g.code] = true;
    });
    setCollapsedCategories(allCollapsed);
  };

  // Table Columns
  const columns: ColumnDef<NationalReportingRequirement>[] = [
    {
      accessorKey: "code",
      header: "Code & Title",
      cell: ({ row }) => {
        const req = row.original;
        return (
          <div className="space-y-0.5 max-w-sm">
            <div
              className={`font-semibold ${
                req.is_active
                  ? "text-slate-900 dark:text-slate-100"
                  : "text-rose-800 dark:text-rose-200 line-through"
              }`}
            >
              {req.title}
            </div>
            <div
              className={`text-xs font-mono font-bold ${
                req.is_active
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {req.code}
            </div>
            {req.description && (
              <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                {req.description}
              </p>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: "category",
      header: "Global Category",
      cell: ({ row }) => {
        const catMeta = categoryMap.get(row.original.category);
        return (
          <Badge
            variant="outline"
            className="text-xs bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 font-medium inline-flex items-center gap-1.5 max-w-xs truncate"
            title={catMeta?.label || row.original.category}
          >
            <span>{catMeta?.icon || "📊"}</span>
            <span className="truncate">{catMeta?.label || row.original.category}</span>
          </Badge>
        );
      },
    },
    {
      accessorKey: "expected_unit",
      header: "Expected Unit",
      cell: ({ row }) => (
        <div className="flex items-center gap-1.5">
          <span className="font-mono bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 px-2 py-0.5 rounded text-xs font-medium">
            {row.original.expected_unit}
          </span>
          <span className="text-xs text-slate-400">
            ({row.original.unit_category})
          </span>
        </div>
      ),
    },
    {
      accessorKey: "frequency",
      header: "Frequency & Annual Cycle",
      cell: ({ row }) => {
        const req = row.original;
        return (
          <div className="space-y-0.5">
            <div className="capitalize font-medium text-slate-800 dark:text-slate-200 text-xs">
              {req.frequency?.replace(/_/g, " ")}
            </div>
            {req.effective_start_date && req.effective_end_date ? (
              <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                <Calendar className="h-3 w-3 shrink-0" />
                <CalendarDateDisplay
                  date={req.effective_start_date}
                  endDate={req.effective_end_date}
                  calendarSystem={(req.calendar_system as CalendarSystem) || "GC"}
                  showSuffix={true}
                />
              </div>
            ) : (
              <div className="text-[10px] text-slate-400 italic">
                Standard annual cycle
              </div>
            )}
          </div>
        );
      },
    },
    {
      id: "assignments",
      header: "Assigned Regions",
      cell: ({ row }) => {
        const count = row.original.assignments?.length || 0;
        return (
          <Badge
            variant="outline"
            className={`text-xs ${
              count > 0
                ? "bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300"
                : "text-slate-400"
            }`}
          >
            {count} {count === 1 ? "Region" : "Regions"}
          </Badge>
        );
      },
    },
    {
      id: "configured_target",
      header: "Configured Target",
      cell: ({ row }) => {
        const req = row.original;
        const assignments = req.assignments || [];
        let total = req.totalConfiguredTarget ?? null;
        let withTargetCount = req.configuredTargetsCount ?? 0;
        if (total === null && assignments.length > 0) {
          let sum = 0;
          assignments.forEach((a) => {
            if (a.annual_target != null && !isNaN(Number(a.annual_target))) {
              sum += Number(a.annual_target);
              withTargetCount += 1;
            }
          });
          if (withTargetCount > 0) total = Math.round(sum * 100) / 100;
        }
        return total !== null ? (
          <div className="space-y-0.5">
            <div className="font-mono font-semibold text-xs text-slate-800 dark:text-slate-200">
              {Number(total).toLocaleString()}{" "}
              <span className="text-[10px] text-slate-400 font-sans">{req.expected_unit}</span>
            </div>
            <div className="text-[10px] text-slate-400">
              Across {withTargetCount} {withTargetCount === 1 ? "region" : "regions"}
            </div>
          </div>
        ) : (
          <span className="text-xs text-slate-400 italic">Not set</span>
        );
      },
    },
    {
      accessorKey: "is_active",
      header: "Status",
      cell: ({ row }) =>
        row.original.is_active ? (
          <ActiveStatusBadge isActive={true} />
        ) : (
          <Badge
            variant="outline"
            className="bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-800 font-semibold"
          >
            Deactivated
          </Badge>
        ),
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => {
        const req = row.original;
        return (
          <div className="flex items-center justify-end gap-1">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleOpenAssign(req)}
              className="h-8 px-2 text-xs border-emerald-300 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50"
              title="Assign to Regions"
            >
              <Share2 className="h-3.5 w-3.5 mr-1 text-emerald-600" />
              Assign
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => handleOpenEdit(req)}
              title="Edit Requirement"
              className="h-8 w-8 text-slate-600 hover:text-slate-900"
            >
              <Edit className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => handleDelete(req)}
              title="Delete Requirement"
              className="h-8 w-8 text-rose-600 hover:text-rose-700 hover:bg-rose-50"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        );
      },
    },
  ];

  // Filters for TableLayout
  const filters: FilterField[] = [
    {
      key: "category",
      label: "Global Category",
      type: "select",
      placeholder: "All Categories",
      value: categoryFilter,
      onChange: setCategoryFilter,
      options: dynamicCategories,
    },
    {
      key: "status",
      label: "Status",
      type: "select",
      placeholder: "All Statuses",
      value: statusFilter,
      onChange: setStatusFilter,
      options: [
        { label: "All Statuses", value: "all" },
        { label: "Active", value: "active" },
        { label: "Inactive", value: "inactive" },
      ],
    },
    {
      key: "frequency",
      label: "Frequency",
      type: "select",
      placeholder: "All Frequencies",
      value: frequencyFilter,
      onChange: setFrequencyFilter,
      options: [
        { label: "All Frequencies", value: "all" },
        { label: "Monthly", value: "monthly" },
        { label: "Quarterly", value: "quarterly" },
        { label: "Semi-Annually", value: "semi_annually" },
        { label: "Annually", value: "annually" },
      ],
    },
    {
      key: "region",
      label: "Regional State",
      type: "select",
      placeholder: "All Regional States",
      value: regionFilter,
      onChange: setRegionFilter,
      options: [
        { label: "All Regional States", value: "all" },
        { label: "Unassigned Only", value: "unassigned" },
        ...regions.map((r) => ({ label: r.name, value: r.region_id })),
      ],
    },
  ];

  // Top Actions for TableLayout
  const actions: ActionButton[] = [
    {
      label: "New KPI",
      icon: <Plus className="h-4 w-4" />,
      variant: "default",
      onClick: handleOpenCreate,
    },
  ];

  return (
    <div className="space-y-4">
      {/* Parent Plan Breadcrumb / Back Navigation */}
      {onBackToPlans && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl shadow-xs">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onBackToPlans}
              className="h-8 gap-1.5 text-xs bg-white dark:bg-slate-900 border-emerald-300 dark:border-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Plans</span>
            </Button>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold tracking-wider uppercase text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
                <span>Master Plan Container</span>
                <span className="text-slate-300 dark:text-slate-700">•</span>
                <Badge variant="outline" className="text-[10px] py-0 px-1.5 font-mono bg-white dark:bg-slate-900 border-emerald-300 text-emerald-800 dark:text-emerald-300">
                  {activePlan?.calendar_system || "EC"} Calendar
                </Badge>
              </div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                {activePlan?.title || "2019 BUDGET YEAR SUMMARY REGIONAL PLAN"}
              </h2>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="text-xs text-slate-600 dark:text-slate-400 font-mono bg-white/80 dark:bg-slate-900/80 px-2.5 py-1 rounded-md border border-emerald-100 dark:border-emerald-900">
              {activePlan?.start_date} to {activePlan?.end_date}
            </div>
            {activePlan?.status && (
              <Badge
                className={`capitalize text-xs ${
                  activePlan.status === "active"
                    ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                    : activePlan.status === "review"
                    ? "bg-amber-500 hover:bg-amber-600 text-white"
                    : "bg-slate-500 text-white"
                }`}
              >
                {activePlan.status}
              </Badge>
            )}
          </div>
        </div>
      )}

      {/* Sub-Tabs for KPI Catalog vs Unit Configuration */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        <Button
          variant={subTab === "catalog" ? "default" : "outline"}
          size="sm"
          onClick={() => setSubTab("catalog")}
          className={`h-8 text-xs flex items-center gap-1.5 ${
            subTab === "catalog"
              ? "bg-emerald-600 hover:bg-emerald-700 text-white"
              : "border-slate-300 text-slate-700 dark:text-slate-300"
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          <span>KPI Catalog</span>
        </Button>

        <Button
          variant={subTab === "units" ? "default" : "outline"}
          size="sm"
          onClick={() => setSubTab("units")}
          className={`h-8 text-xs flex items-center gap-1.5 ${
            subTab === "units"
              ? "bg-emerald-600 hover:bg-emerald-700 text-white"
              : "border-slate-300 text-slate-700 dark:text-slate-300"
          }`}
        >
          <Scale className="h-3.5 w-3.5" />
          <span>National Unit Configuration</span>
        </Button>
      </div>

      {subTab === "catalog" ? (
        <TableLayout
          title="National KPI Catalog"
          description="Manage national mining KPIs organized by Global Regulatory Categories with independent category tables and pagination."
          actions={actions}
          filters={filters}
          filterColumnsPerRow={3}
        >
          <div className="space-y-4 pt-2">
            {/* Global Category Master Controls & Statistics Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
              <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                <span className="font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <FolderOpen className="h-4 w-4 text-emerald-600" />
                  {groupedCategories.length} Categories
                </span>
                <span className="text-slate-300 dark:text-slate-700">|</span>
                <span>
                  {filteredData.length} Total Indicators / KPIs
                </span>
                <span className="text-slate-300 dark:text-slate-700">|</span>
                <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                  {filteredData.filter((r) => (r.assignments?.length || 0) > 0).length} Assigned
                </span>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleExpandAll}
                  className="h-7 text-xs px-2.5 text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
                  title="Expand all categories"
                >
                  <ChevronsUpDown className="h-3.5 w-3.5 mr-1" />
                  Expand All
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCollapseAll}
                  className="h-7 text-xs px-2.5 text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
                  title="Collapse all categories"
                >
                  Collapse All
                </Button>
              </div>
            </div>

            {/* Error or Loading State */}
            {isLoading && (
              <div className="p-8 text-center text-sm text-slate-500">
                Loading national reporting requirements...
              </div>
            )}

            {isError && (
              <div className="p-8 text-center text-sm text-rose-600 bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900 rounded-lg">
                Failed to load national reporting requirements.{" "}
                <Button variant="link" size="sm" onClick={() => refetch()} className="text-rose-700 underline">
                  Retry
                </Button>
              </div>
            )}

            {!isLoading && !isError && groupedCategories.length === 0 && (
              <div className="p-12 text-center border border-dashed border-slate-300 dark:border-slate-800 rounded-lg bg-slate-50/50 dark:bg-slate-900/50 space-y-2">
                <div className="text-3xl">🔍</div>
                <div className="font-medium text-slate-700 dark:text-slate-300">
                  No national requirements found
                </div>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  Try adjusting your search query, selecting "All Categories", or creating a new national requirement.
                </p>
              </div>
            )}

            {/* Collapsible Category Sections with Independent Pagination */}
            {!isLoading &&
              !isError &&
              groupedCategories.map((group) => {
                const isExpanded = isCategoryExpanded(group.code);
                return (
                  <div
                    key={group.code}
                    className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900 shadow-sm transition-all"
                  >
                    {/* Collapsible Category Header Banner */}
                    <div
                      onClick={() => toggleCategory(group.code)}
                      className="w-full flex items-center justify-between p-3.5 bg-slate-50/90 hover:bg-slate-100 dark:bg-slate-800/60 dark:hover:bg-slate-800 transition-colors cursor-pointer select-none border-b border-slate-200/80 dark:border-slate-800"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="p-1 rounded-md bg-white dark:bg-slate-700 shadow-xs text-slate-500 shrink-0">
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                        </div>
                        <span className="text-xl shrink-0">{group.icon}</span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-semibold text-sm sm:text-base text-slate-900 dark:text-slate-100 truncate">
                              {group.label}
                            </h3>
                            <Badge
                              variant="secondary"
                              className="text-[11px] font-mono px-2 py-0.5 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 shrink-0"
                            >
                              {group.requirements.length}{" "}
                              {group.requirements.length === 1 ? "KPI" : "KPIs"}
                            </Badge>
                            {group.assignedRegionsCount > 0 && (
                              <Badge
                                variant="outline"
                                className="text-[11px] font-mono px-2 py-0.5 bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300 border-blue-200 dark:border-blue-800 shrink-0 flex items-center gap-1"
                              >
                                <CheckCircle2 className="h-3 w-3 text-blue-600" />
                                {group.assignedRegionsCount}{" "}
                                {group.assignedRegionsCount === 1 ? "Region" : "Regions"} Assigned
                              </Badge>
                            )}
                          </div>
                          {group.description && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                              {group.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 ml-2">
                        {group.frequency_default && (
                          <Badge
                            variant="outline"
                            className="text-xs font-mono capitalize hidden md:inline-flex bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                          >
                            {group.frequency_default.replace(/_/g, " ")}
                          </Badge>
                        )}
                        <span className="text-xs text-slate-400 font-mono hidden lg:inline">
                          {group.code}
                        </span>
                      </div>
                    </div>

                    {/* Collapsible Sub-Table with Independent Pagination per Category */}
                    {isExpanded && (
                      <div className="p-2 sm:p-4 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800">
                        <DataTable
                          columns={columns}
                          data={group.requirements}
                          defaultPageSize={10}
                          resetKey={`${searchQuery}-${categoryFilter}-${statusFilter}-${frequencyFilter}-${regionFilter}-${group.code}`}
                          getRowClassName={(req) =>
                            !req.is_active
                              ? "bg-rose-50/90 even:bg-rose-50/90 hover:bg-rose-100/80 dark:bg-rose-950/35 dark:even:bg-rose-950/35 dark:hover:bg-rose-950/50 border-l-4 border-rose-500"
                              : undefined
                          }
                        />
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </TableLayout>
      ) : (
        <NationalUnitConfigTab />
      )}

      {/* Create / Edit Requirement Modal */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="w-full max-w-4xl sm:max-w-4xl lg:max-w-5xl max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingReq ? `Edit National Requirement: ${editingReq.code}` : "Create National Reporting Requirement"}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSaveRequirement} className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="req-code">Requirement Code *</Label>
                <Input
                  id="req-code"
                  placeholder="e.g. NAT-REQ-GOLD-01"
                  value={formData.code}
                  onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                  required
                />
              </div>

              <div>
                <Label htmlFor="req-category">Global Regulatory Category *</Label>
                <Select
                  value={formData.category}
                  onValueChange={(val) => setFormData({ ...formData, category: val })}
                >
                  <SelectTrigger id="req-category">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    {dynamicCategories.filter((c) => c.value !== "all").map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label htmlFor="req-title">Indicator Title *</Label>
              <Input
                id="req-title"
                placeholder="e.g. Total Artisanal Gold Production Purchased"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                required
              />
            </div>

            <div>
              <Label htmlFor="req-desc">Description & Instructions</Label>
              <Textarea
                id="req-desc"
                placeholder="Clear definitions and measurement guidelines for regional reporting officers..."
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                rows={3}
              />
            </div>

            {unitScope && (
              <div className="p-3 rounded-xl border bg-emerald-50/40 dark:bg-emerald-950/20 space-y-1.5">
                <Label className="text-xs font-bold">Rolls up into (optional)</Label>
                <Select
                  value={formData.linked_requirement_id || "none"}
                  onValueChange={(v) => setFormData({ ...formData, linked_requirement_id: v === "none" ? "" : v })}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Not linked" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none" className="text-xs">Not linked (separate reporting)</SelectItem>
                    {kpisAssignedToUs.map((a: any) => (
                      <SelectItem key={a.requirement_id} value={a.requirement_id} className="text-xs">
                        {a.requirement?.code} — {a.requirement?.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">
                  Link to a KPI assigned to your unit from the level above. The results reported by the units below are then
                  added up and shown with that KPI. Use the same unit of measure.
                </p>
              </div>
            )}

            <div className="grid grid-cols-3 gap-4">
              <div>
                <Label htmlFor="req-unit-cat">Measurement Category *</Label>
                <Select
                  value={formData.unit_category}
                  onValueChange={(cat) => {
                    const defaultUnit = unitsCatalog[cat]?.base || "count";
                    setFormData({ ...formData, unit_category: cat, expected_unit: defaultUnit });
                  }}
                >
                  <SelectTrigger id="req-unit-cat">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.keys(unitsCatalog).length > 0 ? (
                      Object.keys(unitsCatalog).map((catKey) => (
                        <SelectItem key={catKey} value={catKey} className="capitalize">
                          {catKey.replace(/_/g, " ")}
                        </SelectItem>
                      ))
                    ) : (
                      <>
                        <SelectItem value="mass">Mass / Weight</SelectItem>
                        <SelectItem value="volume">Volume</SelectItem>
                        <SelectItem value="count">Count / Quantity</SelectItem>
                        <SelectItem value="area">Area</SelectItem>
                        <SelectItem value="currency">Currency / Value</SelectItem>
                      </>
                    )}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="req-unit">Expected National Unit *</Label>
                <Select
                  value={formData.expected_unit}
                  onValueChange={(u) => setFormData({ ...formData, expected_unit: u })}
                >
                  <SelectTrigger id="req-unit">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {availableUnits.map((u) => (
                      <SelectItem key={u} value={u}>
                        {u}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="req-freq">Reporting Frequency *</Label>
                <Select
                  value={formData.frequency}
                  onValueChange={(f) => setFormData({ ...formData, frequency: f })}
                >
                  <SelectTrigger id="req-freq">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="monthly">Monthly</SelectItem>
                    <SelectItem value="quarterly">Quarterly</SelectItem>
                    <SelectItem value="semi_annually">Semi-Annually</SelectItem>
                    <SelectItem value="annually">Annually</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Inherited Annual Reporting Period from Master Plan */}
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-emerald-600" />
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Annual Reporting Timeline
                  </span>
                </div>
                <Badge variant="outline" className="text-xs bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200">
                  Inherited from Plan ({activePlan?.calendar_system || formData.calendar_system || "EC"})
                </Badge>
              </div>

              <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
                <div>
                  <span className="text-slate-500 font-medium">Master Plan: </span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {activePlan?.title || "2019 BUDGET YEAR SUMMARY REGIONAL PLAN"}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
                  <span>
                    Range:{" "}
                    <strong className="text-slate-900 dark:text-slate-100 font-mono">
                      {activePlan?.start_date || formData.effective_start_date}
                    </strong>{" "}
                    to{" "}
                    <strong className="text-slate-900 dark:text-slate-100 font-mono">
                      {activePlan?.end_date || formData.effective_end_date}
                    </strong>
                  </span>
                  <Badge variant="secondary" className="text-[10px]">
                    1 Fiscal Year
                  </Badge>
                </div>
              </div>

              <p className="text-[11px] text-slate-500">
                All KPIs share their master container plan date range and calendar system. Frequency determines how often regional reporting is submitted during this cycle.
              </p>

              {/* Recurring Periods Live Preview */}
              {previewPeriods.length > 0 && (
                <div className="mt-3 p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Recurring Submissions Schedule ({previewPeriods.length} Periods)
                    </span>
                    <Badge variant="outline" className="text-[10px] uppercase font-mono">
                      {formData.frequency.replace(/_/g, " ")}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {previewPeriods.map((p) => (
                      <div
                        key={p.period_index}
                        className="p-2 rounded bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-center"
                      >
                        <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                          {p.period_label}
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                          {p.start_date} - {p.end_date}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Validation & Evidence Options */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-3 bg-slate-50 dark:bg-slate-950">
              <span className="text-xs font-semibold uppercase text-slate-500">
                Reporting Rules & Constraints
              </span>
              <div className="grid grid-cols-3 gap-4">
                <div className="flex items-center justify-between">
                  <Label htmlFor="num-req" className="text-sm">
                    Requires Numeric Value
                  </Label>
                  <Switch
                    id="num-req"
                    checked={formData.requires_numeric}
                    onCheckedChange={(val) => setFormData({ ...formData, requires_numeric: val })}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <Label htmlFor="narr-req" className="text-sm">
                    Requires Narrative
                  </Label>
                  <Switch
                    id="narr-req"
                    checked={formData.requires_narrative}
                    onCheckedChange={(val) => setFormData({ ...formData, requires_narrative: val })}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <Label htmlFor="ev-req" className="text-sm">
                    Requires Evidence
                  </Label>
                  <Switch
                    id="ev-req"
                    checked={formData.requires_evidence}
                    onCheckedChange={(val) => setFormData({ ...formData, requires_evidence: val })}
                  />
                </div>
              </div>
            </div>

            {/* Optional Sector & Cascaded Assignment at Creation */}
            {!unitScope && (
            <div className="p-4 rounded-xl border bg-slate-50/50 dark:bg-slate-900/50 space-y-3">
              <div>
                <Label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Mother Sector &amp; Cascaded Assignment (Optional at Creation)
                </Label>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Optionally map this indicator to a mother sector and cascade down to an internal department or personnel.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-[11px] font-semibold text-slate-600">Mother Sector</Label>
                  <Select value={creationSectorId} onValueChange={(v) => {
                    setCreationSectorId(v);
                    setCreationDeptId("all");
                    setCreationUserId("none");
                  }}>
                    <SelectTrigger className="h-8 text-xs bg-white dark:bg-slate-950">
                      <SelectValue placeholder="Select Sector..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No Specific Sector</SelectItem>
                      {sectors.map((s) => (
                        <SelectItem key={s.government_structure_id} value={s.government_structure_id}>
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] font-semibold text-slate-600">Department / Division</Label>
                  <Select
                    value={creationDeptId}
                    onValueChange={(v) => {
                      setCreationDeptId(v);
                      setCreationUserId("none");
                    }}
                    disabled={creationSectorId === "none"}
                  >
                    <SelectTrigger className="h-8 text-xs bg-white dark:bg-slate-950">
                      <SelectValue placeholder="All Departments" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Entire Sector (All)</SelectItem>
                      {internalDepts
                        .filter((d) => d.government_structure_id === creationSectorId)
                        .map((d) => (
                          <SelectItem key={d.internal_structure_id} value={d.internal_structure_id}>
                            {d.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] font-semibold text-slate-600">Assigned Person</Label>
                  <Select
                    value={creationUserId}
                    onValueChange={setCreationUserId}
                    disabled={creationSectorId === "none"}
                  >
                    <SelectTrigger className="h-8 text-xs bg-white dark:bg-slate-950">
                      <SelectValue placeholder="Open to Team" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Open to Team (No specific user)</SelectItem>
                      {users
                        .filter((u) => {
                          if (creationSectorId && u.government_structure_id && u.government_structure_id !== creationSectorId) return false;
                          if (creationDeptId !== "all" && u.internal_structure_id !== creationDeptId) return false;
                          return true;
                        })
                        .map((u) => (
                          <SelectItem key={u.user_id} value={u.user_id}>
                            {u.full_name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <div className="flex items-center gap-2">
                <Switch
                  id="req-active"
                  checked={formData.is_active}
                  onCheckedChange={(val) => setFormData({ ...formData, is_active: val })}
                />
                <Label htmlFor="req-active">Active Indicator</Label>
              </div>
            </div>

            <DialogFooter className="pt-4">
              <Button type="button" variant="outline" onClick={() => setIsCreateOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isCreating || isUpdating}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {isCreating || isUpdating ? "Saving..." : "Save Requirement"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Regional Assignment Modal */}
      <Dialog open={!!assigningReq} onOpenChange={() => setAssigningReq(null)}>
        <DialogContent className="w-full max-w-4xl sm:max-w-4xl lg:max-w-5xl max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Assign Requirement & Preset Regional Annual Targets</DialogTitle>
          </DialogHeader>

          {assigningReq && (
            <div className="space-y-4 py-2">
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg">
                <div className="text-xs font-mono text-emerald-700 dark:text-emerald-400">
                  {assigningReq.code}
                </div>
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  {assigningReq.title}
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  Expected unit: <span className="font-semibold">{assigningReq.expected_unit}</span> | Frequency: <span className="capitalize">{assigningReq.frequency}</span>
                </div>
              </div>

              {/* Baseline / Bulk Annual Target Helper */}
              <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Preset Baseline Annual Target ({assigningReq.expected_unit})
                  </Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-xs h-7 px-2.5"
                    onClick={() => {
                      if (!bulkAnnualTarget) {
                        toast.error("Please enter a baseline annual target value first");
                        return;
                      }
                      const newTargets = { ...regionAnnualTargets };
                      selectedRegionIds.forEach((rid) => {
                        newTargets[rid] = bulkAnnualTarget;
                      });
                      setRegionAnnualTargets(newTargets);
                      toast.info(`Applied target ${bulkAnnualTarget} ${assigningReq.expected_unit} to ${selectedRegionIds.length} selected regions`);
                    }}
                  >
                    Apply Target to Selected Regions
                  </Button>
                </div>
                <Input
                  type="number"
                  placeholder={`e.g. 50000 (${assigningReq.expected_unit})`}
                  value={bulkAnnualTarget}
                  onChange={(e) => setBulkAnnualTarget(e.target.value)}
                  className="h-8 text-xs font-mono"
                />
                <p className="text-[11px] text-slate-500">
                  Different regions can have different annual targets. Regional users only submit their period actuals, and all performance is analyzed against their preset target.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <Label className="text-sm font-semibold">
                    Select Regional States &amp; Annual Targets (Uncheck to Remove)
                  </Label>
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="text-xs p-0 h-auto text-emerald-600"
                    onClick={() => {
                      if (selectedRegionIds.length === regions.length) {
                        setSelectedRegionIds([]);
                      } else {
                        setSelectedRegionIds(regions.map((r) => r.region_id));
                      }
                    }}
                  >
                    {selectedRegionIds.length === regions.length ? "Deselect All" : "Select All"}
                  </Button>
                </div>

                <div className="space-y-2 max-h-64 overflow-y-auto p-2 border border-slate-200 dark:border-slate-800 rounded-lg bg-slate-50 dark:bg-slate-950">
                  {regions.map((region) => {
                    const isChecked = selectedRegionIds.includes(region.region_id);
                    return (
                      <div
                        key={region.region_id}
                        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded text-sm transition-colors border ${
                          isChecked
                            ? "bg-emerald-50/70 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 font-medium text-emerald-950 dark:text-emerald-100"
                            : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        <label className="flex items-center gap-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedRegionIds([...selectedRegionIds, region.region_id]);
                                if (bulkAnnualTarget && !regionAnnualTargets[region.region_id]) {
                                  setRegionAnnualTargets({
                                    ...regionAnnualTargets,
                                    [region.region_id]: bulkAnnualTarget,
                                  });
                                }
                              } else {
                                setSelectedRegionIds(
                                  selectedRegionIds.filter((id) => id !== region.region_id)
                                );
                              }
                            }}
                            className="rounded text-emerald-600 focus:ring-emerald-500"
                          />
                          <span>{region.name}</span>
                          {region.code && (
                            <span className="text-xs text-slate-400 font-mono">
                              ({region.code})
                            </span>
                          )}
                        </label>

                        {isChecked && (
                          <div className="flex items-center gap-1.5 pl-6 sm:pl-0">
                            <span className="text-xs text-slate-500 font-normal">Annual Target:</span>
                            <Input
                              type="number"
                              placeholder="Preset target"
                              value={regionAnnualTargets[region.region_id] || ""}
                              onChange={(e) => {
                                setRegionAnnualTargets({
                                  ...regionAnnualTargets,
                                  [region.region_id]: e.target.value,
                                });
                              }}
                              className="w-32 h-7 text-xs font-mono px-2 py-0 bg-white dark:bg-slate-900 border-emerald-300 dark:border-emerald-700"
                            />
                            <span className="text-xs font-mono text-emerald-700 dark:text-emerald-400">
                              {assigningReq.expected_unit}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 pt-3">
                <Label htmlFor="assign-mandatory" className="text-sm font-semibold">
                  Mandatory for Selected Regions
                </Label>
                <Switch
                  id="assign-mandatory"
                  checked={isMandatory}
                  onCheckedChange={setIsMandatory}
                />
              </div>

              <div>
                <Label htmlFor="assign-notes">Assignment Notes</Label>
                <Textarea
                  id="assign-notes"
                  placeholder="Specific regional targets or instructions..."
                  value={assignNotes}
                  onChange={(e) => setAssignNotes(e.target.value)}
                  rows={2}
                />
              </div>

              <DialogFooter className="pt-4">
                <Button type="button" variant="outline" onClick={() => setAssigningReq(null)}>
                  Cancel
                </Button>
                <Button
                  onClick={handleSaveAssignment}
                  disabled={isAssigning}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  {isAssigning ? "Saving..." : "Save Regional Assignments"}
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

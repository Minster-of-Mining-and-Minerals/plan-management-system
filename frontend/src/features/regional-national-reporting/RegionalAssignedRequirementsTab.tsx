"use client";

import React, { useState, useMemo } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
  useGetRegionalAssignedRequirementsQuery,
  useGetRegionNationalReportingConfigQuery,
  useGetNationalCategoriesQuery,
} from "@/redux/api/nationalReportingApi";
import {
  NationalReportingAssignment,
  ReportingPeriod,
  NationalReportingPlan,
} from "@/redux/types/nationalReporting";
import { RegionalKpiDetailView } from "./RegionalKpiDetailView";
import { RegionalDelegateNationalKpiModal } from "./RegionalDelegateNationalKpiModal";
import { RegionalDirectFormModal } from "./RegionalDirectFormModal";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import { ColumnDef } from "@tanstack/react-table";
import type { FilterField } from "@/types/tableLayout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Eye,
  Layers,
  FileText,
  Clock,
  Calendar,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  BarChart3,
  Sparkles,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  FolderOpen,
  Building2,
  Share2,
  ArrowLeft,
  Table2,
  LayoutGrid,
  Send,
} from "lucide-react";

type ViewMode = "tabular" | "category" | "card";

function resolveReportablePeriod(assignment: NationalReportingAssignment): ReportingPeriod | undefined {
  const periods: ReportingPeriod[] = (assignment as any).periods || [];
  if (!periods.length) return undefined;
  const today = new Date().toISOString().slice(0, 10);
  return (
    periods.find((p) => !p.is_locked && p.start_date && p.end_date && p.start_date <= today && today <= p.end_date) ||
    periods.find((p) => !p.is_locked && (p.reported_actual === null || p.reported_actual === undefined)) ||
    periods.find((p) => !p.is_locked)
  );
}

interface Props {
  regionId: string;
  planId?: string;
  activePlan?: NationalReportingPlan | null;
  onBackToPlans?: () => void;
}

export function RegionalAssignedRequirementsTab({
  regionId,
  planId,
  activePlan,
  onBackToPlans,
}: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const searchQuery = (searchParams.get("search") || "").toLowerCase().trim();

  const effectivePlanId = planId || activePlan?.plan_id;

  const {
    data: assignments = [],
    isLoading,
    isError,
    refetch,
  } = useGetRegionalAssignedRequirementsQuery({
    regionId,
    ...(effectivePlanId ? { plan_id: effectivePlanId } : {}),
  });

  const { data: customCategories = [] } = useGetNationalCategoriesQuery();

  const { data: regionConfig } = useGetRegionNationalReportingConfigQuery(
    regionId,
    { skip: !regionId }
  );

  // Form-based reporting is the system default unless explicitly configured otherwise
  const isFormReportingActive = regionConfig
    ? Boolean(regionConfig.is_form_reporting_effective)
    : true;
  const isNodeMappingConfigured = regionConfig
    ? regionConfig.national_reporting_method === "node_mapping" ||
      regionConfig.form_reporting_active === false
    : false;
  const isFormWindowBlocked = Boolean(
    regionConfig &&
      !isNodeMappingConfigured &&
      !regionConfig.is_form_reporting_effective
  );

  // Selected assignment for detailed view
  const [selectedAssignment, setSelectedAssignment] =
    useState<NationalReportingAssignment | null>(null);

  // Assignment to delegate internally
  const [delegatingAssignment, setDelegatingAssignment] =
    useState<NationalReportingAssignment | null>(null);

  // Direct in-place reporting modal state
  const [reportingModalTarget, setReportingModalTarget] = useState<{
    assignment: NationalReportingAssignment;
    period?: ReportingPeriod;
  } | null>(null);

  // View mode switcher (Category default | Tabular | Card)
  const [viewMode, setViewMode] = useState<ViewMode>("category");

  // Collapsible category state
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});

  // Filters state
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [kpiFilter, setKpiFilter] = useState("all");
  const [frequencyFilter, setFrequencyFilter] = useState("all");
  const [progressFilter, setProgressFilter] = useState("all");
  const [mandatoryFilter, setMandatoryFilter] = useState("all");

  // Cascaded KPI options based on Category filter
  const cascadedKpiOptions = useMemo(() => {
    const list: Array<{ value: string; label: string }> = [
      { value: "all", label: "All KPIs" },
    ];
    assignments.forEach((a) => {
      if (!a.requirement) return;
      if (categoryFilter !== "all" && a.requirement.category !== categoryFilter) return;
      list.push({
        value: a.requirement.requirement_id,
        label: `${a.requirement.code} — ${a.requirement.title}`,
      });
    });
    return list;
  }, [assignments, categoryFilter]);

  const handleCategoryChange = (nextCat: string) => {
    setCategoryFilter(nextCat);
    if (
      kpiFilter !== "all" &&
      !assignments.some(
        (a) =>
          a.requirement?.requirement_id === kpiFilter &&
          (nextCat === "all" || a.requirement?.category === nextCat)
      )
    ) {
      setKpiFilter("all");
    }
  };

  // Category metadata lookup map
  const categoryMap = useMemo(() => {
    const map = new Map<string, (typeof customCategories)[0]>();
    customCategories.forEach((cat) => {
      map.set(cat.code, cat);
    });
    return map;
  }, [customCategories]);

  // Dynamic filter options based on real categories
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

  // Filtered dataset
  const filteredData = useMemo(() => {
    return assignments.filter((a) => {
      const req = a.requirement;
      if (!req) return false;

      const catMeta = categoryMap.get(req.category);

      // Search query across code, title, expected_unit, category, category label
      if (searchQuery) {
        const matchTitle = (req.title || "").toLowerCase().includes(searchQuery);
        const matchCode = (req.code || "").toLowerCase().includes(searchQuery);
        const matchUnit = (req.expected_unit || "").toLowerCase().includes(searchQuery);
        const matchCat = (req.category || "").toLowerCase().includes(searchQuery);
        const matchCatLabel = (catMeta?.label || "").toLowerCase().includes(searchQuery);
        if (!matchTitle && !matchCode && !matchUnit && !matchCat && !matchCatLabel) return false;
      }

      // Category filter
      if (categoryFilter !== "all" && req.category !== categoryFilter) {
        return false;
      }

      // Cascaded KPI filter
      if (kpiFilter !== "all" && req.requirement_id !== kpiFilter) {
        return false;
      }

      // Frequency filter
      if (frequencyFilter !== "all" && req.frequency !== frequencyFilter) {
        return false;
      }

      // Mandatory filter
      if (mandatoryFilter === "mandatory" && !a.is_mandatory) return false;
      if (mandatoryFilter === "optional" && a.is_mandatory) return false;

      // Progress filter
      const periods = a.recurringPeriods || [];
      const reportedCount = periods.filter(
        (p) =>
          p.reported_actual !== null &&
          p.reported_actual !== undefined &&
          (p.submission_status === "published" ||
            p.submission_status === "submitted" ||
            p.status === "published" ||
            p.status === "submitted")
      ).length;

      const totalPeriods = periods.length || 1;
      const isCompleted = reportedCount >= totalPeriods;
      const isStarted = reportedCount > 0;

      if (progressFilter === "completed" && !isCompleted) return false;
      if (progressFilter === "in_progress" && (!isStarted || isCompleted)) return false;
      if (progressFilter === "not_started" && isStarted) return false;

      return true;
    });
  }, [
    assignments,
    searchQuery,
    categoryFilter,
    kpiFilter,
    frequencyFilter,
    mandatoryFilter,
    progressFilter,
    categoryMap,
  ]);

  // Group filtered assignments by Category
  const groupedCategories = useMemo(() => {
    const map = new Map<string, NationalReportingAssignment[]>();
    filteredData.forEach((a) => {
      const catKey = a.requirement?.category || "uncategorized";
      if (!map.has(catKey)) map.set(catKey, []);
      map.get(catKey)!.push(a);
    });

    const list: Array<{
      code: string;
      label: string;
      icon: string;
      description?: string;
      frequency_default?: string;
      assignments: NationalReportingAssignment[];
    }> = [];

    // Order according to customCategories
    customCategories.forEach((cat) => {
      const items = map.get(cat.code);
      if (items && items.length > 0) {
        list.push({
          code: cat.code,
          label: cat.label,
          icon: cat.icon || "📊",
          description: cat.description,
          frequency_default: cat.frequency_default,
          assignments: items,
        });
        map.delete(cat.code);
      }
    });

    // Remainder categories
    map.forEach((items, code) => {
      list.push({
        code,
        label: code.replace(/^cat_/, "").replace(/_/g, " "),
        icon: "📁",
        assignments: items,
      });
    });

    return list;
  }, [filteredData, customCategories]);

  // Collapsible helper functions
  const isCategoryExpanded = (code: string) => {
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

  // Flattened category-ordered list for Tabular view
  const tabularAssignments = useMemo(
    () => groupedCategories.flatMap((g) => g.assignments),
    [groupedCategories]
  );

  // If user selected an assignment, render the detailed analytics & period view
  if (selectedAssignment) {
    return (
      <RegionalKpiDetailView
        assignment={selectedAssignment}
        regionId={regionId}
        onBack={() => setSelectedAssignment(null)}
        isFormReportingActive={isFormReportingActive}
      />
    );
  }

  // Columns for DataTable
  const columns: ColumnDef<NationalReportingAssignment>[] = [
    {
      id: "kpi",
      header: "National Indicator / KPI",
      accessorFn: (item) => item.requirement?.title || item.requirement?.code || "",
      cell: ({ row }) => {
        const item = row.original;
        const req = item.requirement;
        const catMeta = req ? categoryMap.get(req.category) : null;
        return (
          <div className="space-y-1 py-1 max-w-md">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                {req?.code}
              </span>
              <Badge variant="outline" className="text-[10px] bg-slate-50 dark:bg-slate-800">
                <span className="mr-1">{catMeta?.icon || "📊"}</span>
                <span>{catMeta?.label || req?.category?.replace(/_/g, " ")}</span>
              </Badge>
              {item.is_mandatory && (
                <span className="text-[9px] font-semibold uppercase tracking-wider text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                  Mandatory
                </span>
              )}
            </div>
            <div className="font-semibold text-xs text-slate-900 dark:text-slate-100 line-clamp-2">
              {req?.title}
            </div>
          </div>
        );
      },
    },
    {
      id: "unit_frequency",
      header: "Unit & Frequency",
      accessorFn: (item) => item.requirement?.expected_unit || "",
      cell: ({ row }) => {
        const item = row.original;
        const req = item.requirement;
        return (
          <div className="space-y-0.5 text-xs">
            <div className="font-mono font-semibold text-slate-800 dark:text-slate-200">
              {req?.expected_unit}{" "}
              <span className="text-[10px] text-slate-400 font-sans">
                ({req?.unit_category})
              </span>
            </div>
            <div className="text-[11px] text-slate-500 capitalize">
              {req?.frequency?.replace(/_/g, " ")}
            </div>
          </div>
        );
      },
    },
    {
      id: "division_window",
      header: "Division & Target",
      accessorFn: (item) => (item.annual_target != null ? Number(item.annual_target) : null),
      cell: ({ row }) => {
        const item = row.original;
        const periods = item.recurringPeriods || [];
        return (
          <div className="space-y-0.5 text-xs">
            {item.annual_target != null ? (
              <div className="font-medium text-emerald-700 dark:text-emerald-400 font-mono">
                Target: {Number(item.annual_target).toLocaleString()} {item.requirement?.expected_unit}
              </div>
            ) : (
              <div className="text-slate-400 italic text-[11px]">No preset annual target</div>
            )}
            <div className="text-[11px] text-slate-500 flex items-center gap-1">
              <Calendar className="h-3 w-3 text-emerald-600" />
              <span>{periods.length || 12} Scheduled Periods</span>
            </div>
          </div>
        );
      },
    },
    {
      id: "progress",
      header: "Reporting Progress",
      accessorFn: (item) => {
        const periods = item.recurringPeriods || [];
        const total = periods.length || 1;
        const reported = periods.filter(
          (p) =>
            p.reported_actual !== null &&
            p.reported_actual !== undefined &&
            (p.submission_status === "published" ||
              p.submission_status === "submitted" ||
              p.status === "published" ||
              p.status === "submitted")
        ).length;
        return Math.round((reported / total) * 100);
      },
      cell: ({ row }) => {
        const item = row.original;
        const periods = item.recurringPeriods || [];
        const totalPeriods = periods.length || 1;
        const reportedCount = periods.filter(
          (p) =>
            p.reported_actual !== null &&
            p.reported_actual !== undefined &&
            (p.submission_status === "published" ||
              p.submission_status === "submitted" ||
              p.status === "published" ||
              p.status === "submitted")
        ).length;

        const progressPercent = Math.round((reportedCount / totalPeriods) * 100);

        return (
          <div className="space-y-1 text-xs min-w-[140px]">
            <div className="flex items-center justify-between text-[11px] font-mono">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {reportedCount}/{totalPeriods} Reported
              </span>
              <span
                className={`font-bold ${
                  progressPercent === 100
                    ? "text-emerald-600"
                    : progressPercent > 0
                    ? "text-blue-600"
                    : "text-slate-400"
                }`}
              >
                {progressPercent}%
              </span>
            </div>
            <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  progressPercent === 100
                    ? "bg-emerald-600"
                    : progressPercent > 0
                    ? "bg-blue-600"
                    : "bg-slate-300"
                }`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        );
      },
    },
    {
      id: "method",
      header: "Reporting Method",
      cell: () => {
        return isFormReportingActive ? (
          <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 text-[10px] font-semibold">
            Form-Based
          </Badge>
        ) : (
          <Badge className="bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 text-[10px] font-semibold">
            Node Mapping
          </Badge>
        );
      },
    },
    {
      id: "delegation",
      header: "Internal Assignee",
      accessorFn: (item) => item.delegatedUser?.full_name || item.regionalStructure?.name || "",
      cell: ({ row }) => {
        const item = row.original;
        const hasUser = Boolean(item.delegatedUser);
        const hasDept = Boolean(item.regionalStructure);

        if (!hasUser && !hasDept) {
          return (
            <span className="text-[11px] text-slate-400 italic">
              Unassigned
            </span>
          );
        }

        return (
          <div className="space-y-0.5 text-xs max-w-[150px]">
            {hasDept && (
              <div className="flex items-center gap-1 text-slate-700 font-medium truncate" title={item.regionalStructure?.name}>
                <Building2 className="h-3 w-3 text-slate-400 shrink-0" />
                <span className="truncate">{item.regionalStructure?.name}</span>
              </div>
            )}
            {hasUser && (
              <div className="flex items-center gap-1 text-slate-600 truncate text-[11px]" title={item.delegatedUser?.full_name}>
                <CheckCircle2 className="h-3 w-3 text-emerald-600 shrink-0" />
                <span className="truncate">{item.delegatedUser?.full_name}</span>
              </div>
            )}
          </div>
        );
      },
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => {
        const item = row.original;
        const isDelegated = Boolean(item.delegatedUser || item.regionalStructure);
        const reportablePeriod = resolveReportablePeriod(item);
        const hasActivePeriod = Boolean(reportablePeriod);
        return (
          <div className="flex items-center justify-end gap-1.5">
            {isFormReportingActive && (
              <Button
                size="sm"
                onClick={() =>
                  setReportingModalTarget({ assignment: item, period: reportablePeriod })
                }
                disabled={isFormWindowBlocked || !hasActivePeriod}
                className="h-7 px-2.5 text-xs font-semibold flex items-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50"
                title={
                  !hasActivePeriod
                    ? "No active reporting period available"
                    : "Report this KPI directly in modal"
                }
              >
                <Send className="h-3 w-3" />
                <span>Report</span>
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => setDelegatingAssignment(item)}
              className="h-7 px-2 text-xs font-semibold flex items-center gap-1 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-300 dark:hover:bg-slate-800"
              title="Assign or delegate this KPI internally to a department or person"
            >
              <Share2 className="h-3.5 w-3.5 text-emerald-600" />
              <span>{isDelegated ? "Reassign" : "Assign"}</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setSelectedAssignment(item)}
              className="h-7 px-2.5 text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800"
              title="Open full period history and mappings"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Details</span>
            </Button>
          </div>
        );
      },
    },
  ];

  // Filters configuration for TableLayout
  const filters: FilterField[] = [
      {
        key: "category",
        label: "Category",
        type: "select",
        placeholder: "All Categories",
        value: categoryFilter,
        onChange: handleCategoryChange,
        options: dynamicCategories,
      },
      {
        key: "kpi",
        label: "KPI / Indicator",
        type: "select",
        placeholder: "All KPIs",
        value: kpiFilter,
        onChange: setKpiFilter,
        options: cascadedKpiOptions,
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
          { label: "Daily", value: "daily" },
          { label: "Monthly", value: "monthly" },
          { label: "Quarterly", value: "quarterly" },
          { label: "Semi-Annually", value: "semi_annually" },
          { label: "Annually", value: "annually" },
        ],
      },
    {
      key: "progress",
      label: "Reporting Progress",
      type: "select",
      placeholder: "All Progress States",
      value: progressFilter,
      onChange: setProgressFilter,
      options: [
        { label: "All Progress States", value: "all" },
        { label: "Fully Reported (100%)", value: "completed" },
        { label: "In Progress (> 0%)", value: "in_progress" },
        { label: "Not Started (0%)", value: "not_started" },
      ],
    },
    {
      key: "mandatory",
      label: "Requirement Type",
      type: "select",
      placeholder: "All Types",
      value: mandatoryFilter,
      onChange: setMandatoryFilter,
      options: [
        { label: "All Types", value: "all" },
        { label: "Mandatory Indicators Only", value: "mandatory" },
        { label: "Optional Indicators Only", value: "optional" },
      ],
    },
  ];

  return (
    <div className="space-y-6">
      {/* Master Container Plan Breadcrumb & Back Navigation */}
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
                    : "bg-slate-500 text-white"
                }`}
              >
                {activePlan.status}
              </Badge>
            )}
          </div>
        </div>
      )}

      {/* Mutually Exclusive Reporting Policy Banner */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Form-Based Reporting Banner (Default) */}
        <div
          className={`p-4 rounded-xl border space-y-1 transition-all ${
            isFormReportingActive
              ? "border-emerald-300 dark:border-emerald-700 bg-emerald-500/10 shadow-sm"
              : isFormWindowBlocked
              ? "border-amber-300 dark:border-amber-700 bg-amber-500/10 shadow-sm"
              : "border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 opacity-70"
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileText
                className={`h-4 w-4 ${
                  isFormReportingActive
                    ? "text-emerald-600"
                    : isFormWindowBlocked
                    ? "text-amber-600"
                    : "text-slate-400"
                }`}
              />
              <h3 className="font-bold text-xs uppercase tracking-wider text-slate-900 dark:text-slate-100">
                Form-Based National Reporting
              </h3>
            </div>
            {isFormReportingActive ? (
              <Badge className="bg-emerald-600 text-white text-[10px] font-semibold">
                Default / Active
              </Badge>
            ) : isFormWindowBlocked ? (
              <Badge className="bg-amber-600 text-white text-[10px] font-semibold">
                Activation Window Expired
              </Badge>
            ) : (
              <Badge variant="secondary" className="text-[10px]">
                Inactive
              </Badge>
            )}
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {isFormReportingActive
              ? "Direct KPI form reporting is active. Submissions are entered per scheduled period with automated versioning and Amharic validation."
              : isFormWindowBlocked
              ? `Form-based reporting is enabled for this region, but its activation validity window is inactive${
                  regionConfig?.form_reporting_end_date
                    ? ` (expired on ${regionConfig.form_reporting_end_date})`
                    : regionConfig?.form_reporting_start_date
                    ? ` (starts on ${regionConfig.form_reporting_start_date})`
                    : ""
                }. Contact the national administrator to extend or clear the activation window.`
              : "Direct KPI form reporting is inactive for this region. Mode switchable from Federal administration."}
          </p>
          {isFormReportingActive && regionConfig?.form_reporting_end_date && (
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 pt-0.5">
              <Clock className="h-3 w-3" />
              <span>Effective until {regionConfig.form_reporting_end_date}</span>
            </div>
          )}
        </div>

        {/* Node Mapping Banner */}
        <div
          className={`p-4 rounded-xl border space-y-1 transition-all ${
            isNodeMappingConfigured
              ? "border-blue-300 dark:border-blue-700 bg-blue-500/10 shadow-sm"
              : "border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 opacity-70"
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers
                className={`h-4 w-4 ${isNodeMappingConfigured ? "text-blue-600" : "text-slate-400"}`}
              />
              <h3 className="font-bold text-xs uppercase tracking-wider text-slate-900 dark:text-slate-100">
                Regional Plan-Node Mapping
              </h3>
            </div>
            {isNodeMappingConfigured ? (
              <Badge className="bg-blue-600 text-white text-[10px] font-semibold">
                Active Method
              </Badge>
            ) : (
              <Badge variant="secondary" className="text-[10px]">
                Inactive
              </Badge>
            )}
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {isNodeMappingConfigured
              ? "Regional plan hierarchy mapping is active. Link regional KPIs, record periodic execution, and validate reports through the regional gateway."
              : "Node mapping is inactive while Form-Based Reporting is active. One reporting method operates at a time."}
          </p>
        </div>
      </div>

      {/* Tabular List of Assigned Mandates Grouped by Category */}
      <TableLayout
        title="Assigned National Indicators & Mandates"
        description="Regional mining KPIs grouped by Global Regulatory Category with independent category sub-tables."
        filters={filters}
        filterColumnsPerRow={4}
      >
        <div className="space-y-4 pt-2">
          {/* Master Summary Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
            <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
              <span className="font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                <FolderOpen className="h-4 w-4 text-emerald-600" />
                {groupedCategories.length} Categories
              </span>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <span>{filteredData.length} Total Assigned Indicators</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* View Mode Switcher (Tabular | Category | Card) */}
              <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-0.5">
                <Button
                  type="button"
                  size="sm"
                  variant={viewMode === "tabular" ? "secondary" : "ghost"}
                  onClick={() => setViewMode("tabular")}
                  className="h-7 px-2.5 text-xs gap-1"
                >
                  <Table2 className="h-3.5 w-3.5" />
                  <span>Tabular</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={viewMode === "category" ? "secondary" : "ghost"}
                  onClick={() => setViewMode("category")}
                  className="h-7 px-2.5 text-xs gap-1"
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>Category</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={viewMode === "card" ? "secondary" : "ghost"}
                  onClick={() => setViewMode("card")}
                  className="h-7 px-2.5 text-xs gap-1"
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  <span>Card</span>
                </Button>
              </div>

              {viewMode === "category" && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleExpandAll}
                    className="h-7 text-xs px-2.5 text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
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
                  >
                    Collapse All
                  </Button>
                </>
              )}
            </div>
          </div>

          {/* Loading / Error States */}
          {isLoading && (
            <div className="p-8 text-center text-sm text-slate-500">
              Loading regional assigned indicators...
            </div>
          )}

          {isError && (
            <div className="p-8 text-center text-sm text-rose-600 bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900 rounded-lg">
              Failed to load assigned indicators.{" "}
              <Button variant="link" size="sm" onClick={() => refetch()} className="text-rose-700 underline">
                Retry
              </Button>
            </div>
          )}

          {!isLoading && !isError && groupedCategories.length === 0 && (
            <div className="p-12 text-center border border-dashed border-slate-300 dark:border-slate-800 rounded-lg bg-slate-50/50 dark:bg-slate-900/50 space-y-2">
              <div className="text-3xl">🔍</div>
              <div className="font-medium text-slate-700 dark:text-slate-300">
                No assigned indicators match your filters
              </div>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Try selecting "All Categories", clearing search, or adjusting the filter criteria.
              </p>
            </div>
          )}

          {/* Tabular View: Unified Top-to-Bottom List Ordered by Category */}
          {!isLoading && !isError && viewMode === "tabular" && tabularAssignments.length > 0 && (
            <div className="p-2 sm:p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs">
              <DataTable
                columns={[
                  {
                    id: "category_group",
                    header: "Category",
                    cell: ({ row }) => {
                      const catCode = row.original.requirement?.category || "other";
                      const cat = categoryMap.get(catCode);
                      return (
                        <div className="flex items-center gap-1.5 max-w-[180px]">
                          <span className="text-sm shrink-0">{cat?.icon || "📊"}</span>
                          <span className="text-xs font-medium text-slate-700 dark:text-slate-300 line-clamp-2">
                            {cat?.label || catCode}
                          </span>
                        </div>
                      );
                    },
                  },
                  ...columns,
                ]}
                data={tabularAssignments}
                defaultPageSize={10}
                resetKey={`tabular-${searchQuery}-${categoryFilter}-${frequencyFilter}-${mandatoryFilter}-${progressFilter}`}
              />
            </div>
          )}

          {/* Card View: Category-Grouped KPI Tiles Top-to-Bottom */}
          {!isLoading &&
            !isError &&
            viewMode === "card" &&
            groupedCategories.map((group) => (
              <div key={`card-${group.code}`} className="space-y-3">
                <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-lg shrink-0">{group.icon}</span>
                    <h3 className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                      {group.label}
                    </h3>
                    <Badge variant="secondary" className="text-[10px] font-mono">
                      {group.assignments.length} {group.assignments.length === 1 ? "KPI" : "KPIs"}
                    </Badge>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {group.assignments.map((item) => {
                    const req = item.requirement;
                    const periods: ReportingPeriod[] = (item as any).periods || [];
                    const reportedCount = periods.filter(
                      (p) => p.reported_actual !== null && p.reported_actual !== undefined
                    ).length;
                    const totalPeriods = periods.length || 1;
                    const pct = Math.min(100, Math.round((reportedCount / totalPeriods) * 100));
                    const reportablePeriod = resolveReportablePeriod(item);
                    return (
                      <div
                        key={item.assignment_id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                              {req?.code || "KPI"}
                            </span>
                            <Badge variant="outline" className="text-[10px] capitalize">
                              {(item.frequency_override || req?.frequency || "monthly").replace(/_/g, " ")}
                            </Badge>
                          </div>
                          <h4 className="font-semibold text-sm text-slate-900 dark:text-slate-100 line-clamp-2">
                            {req?.title}
                          </h4>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                            <span>
                              Unit: <strong className="text-slate-700 dark:text-slate-300">{req?.expected_unit || "—"}</strong>
                            </span>
                            <span>
                              Annual Target:{" "}
                              <strong className="text-slate-700 dark:text-slate-300">
                                {item.annual_target != null ? Number(item.annual_target).toLocaleString() : "—"}
                              </strong>
                            </span>
                          </div>
                          <div className="space-y-1 pt-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-slate-500">
                                {reportedCount}/{totalPeriods} periods reported
                              </span>
                              <span className="font-semibold text-emerald-600">{pct}%</span>
                            </div>
                            <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-emerald-600 rounded-full"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                          <div className="text-[11px] text-slate-500 truncate">
                            {reportablePeriod ? (
                              <span>Next: {reportablePeriod.period_label}</span>
                            ) : (
                              <span>No periods</span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {isFormReportingActive && (
                              <Button
                                size="sm"
                                onClick={() =>
                                  setReportingModalTarget({ assignment: item, period: reportablePeriod })
                                }
                                disabled={isFormWindowBlocked || !reportablePeriod}
                                className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1 disabled:opacity-50"
                                title={
                                  !reportablePeriod
                                    ? "No active reporting period available"
                                    : "Report this KPI directly in modal"
                                }
                              >
                                <Send className="h-3 w-3" />
                                Report
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setSelectedAssignment(item)}
                              className="h-7 px-2 text-xs"
                              title="View details"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}

          {/* Category View: Collapsible Category Cards with Independent Pagination per Category */}
          {!isLoading &&
            !isError &&
            viewMode === "category" &&
            groupedCategories.map((group) => {
              const isExpanded = isCategoryExpanded(group.code);
              return (
                <div
                  key={group.code}
                  className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900 shadow-xs transition-all"
                >
                  {/* Category Header Banner */}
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
                            {group.assignments.length}{" "}
                            {group.assignments.length === 1 ? "KPI" : "KPIs"}
                          </Badge>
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
                        data={group.assignments}
                        defaultPageSize={10}
                        resetKey={`${searchQuery}-${categoryFilter}-${frequencyFilter}-${mandatoryFilter}-${progressFilter}-${group.code}`}
                      />
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      </TableLayout>

      {/* Regional Internal Delegation Modal */}
      {delegatingAssignment && (
        <RegionalDelegateNationalKpiModal
          isOpen={Boolean(delegatingAssignment)}
          onClose={() => {
            setDelegatingAssignment(null);
            refetch();
          }}
          assignment={delegatingAssignment}
          regionId={regionId}
        />
      )}

      {/* Direct In-Place Form Reporting Modal */}
      {reportingModalTarget && (
        <RegionalDirectFormModal
          isOpen={Boolean(reportingModalTarget)}
          onClose={() => {
            setReportingModalTarget(null);
            refetch();
          }}
          assignment={reportingModalTarget.assignment}
          regionId={regionId}
          selectedPeriod={reportingModalTarget.period}
        />
      )}
    </div>
  );
}

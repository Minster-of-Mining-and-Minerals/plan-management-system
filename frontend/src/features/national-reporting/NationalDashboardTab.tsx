"use client";

import React, { useState, useMemo } from "react";
import { reportingPagePath } from "@/lib/reportingScope";
import { useRouter } from "next/navigation";
import {
  generateCalendarPeriods,
  getCalendarDateParts,
  normalizeCalendarSystem,
} from "@/utils/calendarUtils";
import {
  useGetNationalDashboardSummaryQuery,
  useGetNationalCategoriesQuery,
  useGetNationalRequirementsQuery,
  useGetNationalPlansQuery,
} from "@/redux/api/nationalReportingApi";
import { useReportingTargetUnits } from "./useReportingTargetUnits";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import { ColumnDef } from "@tanstack/react-table";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  TrendingUp,
  Globe,
  Layers,
  Building,
  Scale,
  PieChart as PieChartIcon,
  BarChart3,
  Sparkles,
  Lock,
  Unlock,
  ShieldCheck,
  Search,
  Filter,
  Eye,
  ExternalLink,
} from "lucide-react";

const PIE_COLORS = ["#10b981", "#f59e0b", "#3b82f6", "#8b5cf6", "#ec4899"];

export function NationalDashboardTab() {
  const router = useRouter();
  const currentYear = new Date().getFullYear();

  // Primary cascaded filters
  const [planFilter, setPlanFilter] = useState<string>("all");
  const [yearFilter, setYearFilter] = useState<string>("all");
  const [periodFilter, setPeriodFilter] = useState<string>("all");
  const [regionFilter, setRegionFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [kpiFilter, setKpiFilter] = useState<string>("all");

  // Selected category for expanded analytics view
  const [expandedCategoryCode, setExpandedCategoryCode] = useState<string | null>(null);

  // Regional table filters
  const [regionalSearchQuery, setRegionalSearchQuery] = useState<string>("");
  const [regionalStatusFilter, setRegionalStatusFilter] = useState<string>("all");

  // Indicator table filters
  const [indicatorSearchQuery, setIndicatorSearchQuery] = useState<string>("");
  const [indicatorCategoryFilter, setIndicatorCategoryFilter] = useState<string>("all");
  const [indicatorCompletenessFilter, setIndicatorCompletenessFilter] = useState<string>("all");
  const [indicatorOverachievedOnly, setIndicatorOverachievedOnly] = useState<boolean>(false);

  const { data: plans = [] } = useGetNationalPlansQuery();
  const { data: regions = [] } = useReportingTargetUnits();

  const resolvePlanMajorityYear = (plan: {
    start_date?: string;
    end_date?: string;
    calendar_system?: string;
  }): number | null => {
    if (!plan?.start_date || !plan?.end_date) return null;
    const cal = normalizeCalendarSystem(plan.calendar_system || "EC", "EC");
    const months = generateCalendarPeriods(plan.start_date, plan.end_date, "monthly", cal);
    if (!months.length) {
      return getCalendarDateParts(plan.start_date, cal)?.year ?? null;
    }
    const counts = new Map<number, number>();
    for (const m of months) {
      const yr = getCalendarDateParts(m.start_date, cal)?.year;
      if (yr) counts.set(yr, (counts.get(yr) || 0) + 1);
    }
    let bestYear: number | null = null;
    let bestCount = -1;
    for (const [yr, cnt] of counts.entries()) {
      if (cnt > bestCount || (cnt === bestCount && (bestYear === null || yr > bestYear))) {
        bestYear = yr;
        bestCount = cnt;
      }
    }
    return bestYear;
  };

  const planYearOptions = useMemo(() => {
    const yearsMap = new Map<number, Set<string>>();
    for (const p of plans) {
      const yr = resolvePlanMajorityYear(p);
      if (yr) {
        if (!yearsMap.has(yr)) yearsMap.set(yr, new Set());
        yearsMap.get(yr)!.add(String(p.calendar_system || "EC").toUpperCase());
      }
    }
    return Array.from(yearsMap.entries())
      .sort((a, b) => b[0] - a[0])
      .map(([yr, cals]) => ({
        value: String(yr),
        label: cals.has("EC") && !cals.has("GC") ? `${yr} E.C.` : String(yr),
      }));
  }, [plans]);
  const { data: customCategories = [] } = useGetNationalCategoriesQuery();
  const { data: allRequirements = [] } = useGetNationalRequirementsQuery({
    is_active: true,
    ...(planFilter !== "all" ? { plan_id: planFilter } : {}),
  });

  const { data: summary, isLoading } = useGetNationalDashboardSummaryQuery({
    plan_id: planFilter !== "all" ? planFilter : undefined,
    reporting_year: yearFilter !== "all" ? yearFilter : "all",
    reporting_period_label: periodFilter !== "all" ? periodFilter : undefined,
    region_id: regionFilter !== "all" ? regionFilter : undefined,
    category: categoryFilter !== "all" ? categoryFilter : undefined,
    requirement_id: kpiFilter !== "all" ? kpiFilter : undefined,
  });

  // Cascaded Category options based on selected Region
  const cascadedCategoryOptions = useMemo(() => {
    const reqsInRegion =
      regionFilter === "all"
        ? allRequirements
        : allRequirements.filter((r) =>
            (r.assignments || []).some((a) => a.region_id === regionFilter)
          );
    const presentCats = new Set(reqsInRegion.map((r) => r.category).filter(Boolean));
    if (customCategories.length > 0) {
      return customCategories.filter((c) => presentCats.size === 0 || presentCats.has(c.code));
    }
    return Array.from(presentCats).map((code) => ({ code, label: code, icon: "📊" }));
  }, [allRequirements, customCategories, regionFilter]);

  // Cascaded KPI options based on selected Region + Category
  const cascadedKpiOptions = useMemo(() => {
    return allRequirements.filter((r) => {
      if (regionFilter !== "all") {
        const assignedToRegion = (r.assignments || []).some((a) => a.region_id === regionFilter);
        if (!assignedToRegion) return false;
      }
      if (categoryFilter !== "all" && r.category !== categoryFilter) {
        return false;
      }
      return true;
    });
  }, [allRequirements, regionFilter, categoryFilter]);

  const handleRegionFilterChange = (nextRegion: string) => {
    setRegionFilter(nextRegion);
    const reqsInNextRegion =
      nextRegion === "all"
        ? allRequirements
        : allRequirements.filter((r) =>
            (r.assignments || []).some((a) => a.region_id === nextRegion)
          );
    const validCats = new Set(reqsInNextRegion.map((r) => r.category));
    const nextCat =
      categoryFilter !== "all" && !validCats.has(categoryFilter) ? "all" : categoryFilter;
    if (nextCat !== categoryFilter) setCategoryFilter(nextCat);

    const validKpiIds = new Set(
      reqsInNextRegion
        .filter((r) => nextCat === "all" || r.category === nextCat)
        .map((r) => r.requirement_id)
    );
    if (kpiFilter !== "all" && !validKpiIds.has(kpiFilter)) {
      setKpiFilter("all");
    }
  };

  const handleCategoryFilterChange = (nextCat: string) => {
    setCategoryFilter(nextCat);
    setIndicatorCategoryFilter(nextCat);
    const validKpiIds = new Set(
      allRequirements
        .filter((r) => {
          if (regionFilter !== "all" && !(r.assignments || []).some((a) => a.region_id === regionFilter)) {
            return false;
          }
          if (nextCat !== "all" && r.category !== nextCat) return false;
          return true;
        })
        .map((r) => r.requirement_id)
    );
    if (kpiFilter !== "all" && !validKpiIds.has(kpiFilter)) {
      setKpiFilter("all");
    }
  };

  const categoryMap = useMemo(() => {
    const map = new Map<string, { code: string; label: string; icon?: string }>();
    (customCategories || []).forEach((c) => {
      map.set(c.code, c);
    });
    return map;
  }, [customCategories]);

  const kpis = summary?.kpis || {
    totalRequirementsCount: 0,
    totalAssignmentsCount: 0,
    totalAssignedRegionsCount: 0,
    mappedAssignmentsCount: 0,
    confirmedAssignmentsCount: 0,
    totalPublishedSubmissions: 0,
    missingSubmissionsCount: 0,
    overallNationalComplianceRate: 0,
    openWindowsCount: 0,
    lockedWindowsCount: 0,
    overriddenWindowsCount: 0,
    totalWindowsCount: 0,
  };

  const regionalCompliance = summary?.regionalCompliance || [];
  const requirementSummaries = summary?.requirementSummaries || [];

  // Regional Compliance Filtered Dataset
  const filteredRegionalCompliance = useMemo(() => {
    return regionalCompliance.filter((r) => {
      if (regionalStatusFilter !== "all" && r.status !== regionalStatusFilter) return false;
      if (!regionalSearchQuery.trim()) return true;
      const q = regionalSearchQuery.toLowerCase();
      return (
        r.regionName.toLowerCase().includes(q) ||
        r.regionCode.toLowerCase().includes(q)
      );
    });
  }, [regionalCompliance, regionalSearchQuery, regionalStatusFilter]);

  // Canonical seeded categories present in data or all registered categories
  const categoryFilterOptions = useMemo(() => {
    if (customCategories && customCategories.length > 0) {
      const presentCodes = new Set(requirementSummaries.map((r) => r.category));
      return customCategories.filter(
        (c) => presentCodes.size === 0 || presentCodes.has(c.code)
      );
    }
    const set = new Set<string>();
    requirementSummaries.forEach((r) => {
      if (r.category) set.add(r.category);
    });
    return Array.from(set).map((cat) => ({
      code: cat,
      label: cat,
      icon: "📊",
    }));
  }, [customCategories, requirementSummaries]);

  // Indicator Summaries Filtered Dataset
  const filteredIndicators = useMemo(() => {
    return requirementSummaries.filter((req) => {
      if (indicatorCategoryFilter !== "all" && req.category !== indicatorCategoryFilter) return false;
      if (indicatorCompletenessFilter === "complete" && !req.isCompleteData) return false;
      if (indicatorCompletenessFilter === "partial" && (req.isCompleteData || req.submittedRegionsCount === 0)) return false;
      if (indicatorCompletenessFilter === "pending" && req.submittedRegionsCount > 0) return false;
      if (indicatorOverachievedOnly && (req.achievementRate == null || req.achievementRate <= 100)) return false;

      if (!indicatorSearchQuery.trim()) return true;
      const q = indicatorSearchQuery.toLowerCase();
      const catLabel = req.categoryLabel || categoryMap.get(req.category)?.label || "";
      return (
        req.title.toLowerCase().includes(q) ||
        req.code.toLowerCase().includes(q) ||
        req.category.toLowerCase().includes(q) ||
        catLabel.toLowerCase().includes(q) ||
        req.expectedUnit.toLowerCase().includes(q)
      );
    });
  }, [
    requirementSummaries,
    indicatorSearchQuery,
    indicatorCategoryFilter,
    indicatorCompletenessFilter,
    indicatorOverachievedOnly,
    categoryMap,
  ]);

  // Regional Submissions Bar Chart Data
  const regionalBarData = regionalCompliance.map((r) => ({
    name: r.regionName,
    assigned: r.assignedRequirementsCount,
    submitted: r.publishedSubmissionsCount,
    compliance: r.complianceRate,
  }));

  // Target vs Actual National Performance Data
  const targetVsActualData = requirementSummaries.map((req) => {
    const actual = req.nationalTotalActual || 0;
    const target = req.nationalTotalTarget || 0;
    const rate = target > 0 ? (actual / target) * 100 : 0;
    return {
      name: req.code,
      title: req.title,
      target: target,
      actual: actual,
      rate: Number(rate.toFixed(1)),
      unit: req.expectedUnit,
    };
  });

  // Submission Status Distribution Pie Chart Data
  const submissionStatusData = [
    { name: "Published & Validated", value: kpis.totalPublishedSubmissions, color: "#10b981" },
    { name: "Missing Submissions", value: kpis.missingSubmissionsCount, color: "#f59e0b" },
  ].filter((d) => d.value > 0);

  // TanStack Columns: Regional Compliance Table
  const regionalColumns: ColumnDef<any>[] = useMemo(
    () => [
      {
        id: "region",
        header: "Regional State",
        accessorFn: (r) => r.regionName || "",
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="space-y-0.5">
              <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <span>{r.regionName}</span>
                {r.regionCode && (
                  <span className="text-[10px] font-mono text-slate-400">[{r.regionCode}]</span>
                )}
              </div>
              <span className="text-[10px] text-slate-500">Federal Assigned Jurisdiction</span>
            </div>
          );
        },
      },
      {
        id: "assigned",
        header: "Assigned KPIs",
        accessorFn: (r) => Number(r.assignedRequirementsCount ?? 0),
        cell: ({ row }) => (
          <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
            {row.original.assignedRequirementsCount}
          </span>
        ),
      },
      {
        id: "submitted",
        header: "Submitted",
        accessorFn: (r) => Number(r.publishedSubmissionsCount ?? 0),
        cell: ({ row }) => (
          <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
            {row.original.publishedSubmissionsCount}
          </span>
        ),
      },
      {
        id: "missing",
        header: "Missing",
        accessorFn: (r) => Number(r.missingSubmissionsCount ?? 0),
        cell: ({ row }) => (
          <span
            className={`font-mono font-medium ${
              row.original.missingSubmissionsCount > 0 ? "text-amber-600" : "text-slate-400"
            }`}
          >
            {row.original.missingSubmissionsCount}
          </span>
        ),
      },
      {
        id: "regionTarget",
        header: "Set Target",
        accessorFn: (r) => (r.totalTarget != null ? Number(r.totalTarget) : null),
        cell: ({ row }) => {
          const val = row.original.totalTarget;
          return val != null ? (
            <span className="font-mono font-semibold text-slate-700 dark:text-slate-300 text-xs">
              {Number(val).toLocaleString()}
            </span>
          ) : (
            <span className="text-slate-400 text-xs">—</span>
          );
        },
      },
      {
        id: "regionActual",
        header: "Reported Actual",
        accessorFn: (r) => (r.totalActual != null ? Number(r.totalActual) : null),
        cell: ({ row }) => {
          const val = row.original.totalActual;
          return val != null ? (
            <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 text-xs">
              {Number(val).toLocaleString()}
            </span>
          ) : (
            <span className="text-slate-400 text-xs italic">—</span>
          );
        },
      },
      {
        id: "regionAchievement",
        header: "Achievement",
        accessorFn: (r) => (r.achievementRate != null ? Number(r.achievementRate) : null),
        cell: ({ row }) => {
          const rate = row.original.achievementRate;
          return rate != null ? (
            <span
              className={`font-mono font-bold text-xs ${
                rate >= 100 ? "text-emerald-600" : rate >= 70 ? "text-blue-600" : "text-amber-600"
              }`}
            >
              {rate}%
            </span>
          ) : (
            <span className="text-slate-400 text-xs">—</span>
          );
        },
      },
      {
        id: "compliance",
        header: "Submission Rate",
        accessorFn: (r) => Number(r.complianceRate ?? 0),
        cell: ({ row }) => {
          const rate = row.original.complianceRate;
          return (
            <div className="flex items-center gap-2 min-w-[120px]">
              <div className="w-24 bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    rate === 100
                      ? "bg-emerald-600"
                      : rate >= 50
                      ? "bg-teal-500"
                      : "bg-amber-500"
                  }`}
                  style={{ width: `${Math.min(100, rate)}%` }}
                />
              </div>
              <span className="font-mono font-semibold text-xs text-slate-800 dark:text-slate-200">
                {rate}%
              </span>
            </div>
          );
        },
      },
      {
        id: "status",
        header: "Status",
        accessorFn: (r) => r.status || "",
        cell: ({ row }) => {
          const s = row.original.status;
          if (s === "complete") {
            return (
              <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300 text-[10px] flex items-center gap-1 w-fit">
                <CheckCircle2 className="h-3 w-3" />
                Complete
              </Badge>
            );
          }
          if (s === "partial") {
            return (
              <Badge className="bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300 border-teal-300 text-[10px] flex items-center gap-1 w-fit">
                <Clock className="h-3 w-3" />
                In Progress
              </Badge>
            );
          }
          return (
            <Badge variant="outline" className="text-amber-600 border-amber-300 text-[10px] w-fit">
              Pending
            </Badge>
          );
        },
      },
      {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => {
          const r = row.original;
          return (
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                router.push(reportingPagePath(`/national-reporting/regions/${r.regionId}?year=${yearFilter}&period=${periodFilter}`))
              }
              className="h-7 text-xs border-emerald-300 text-emerald-800 dark:text-emerald-300 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950 flex items-center gap-1.5"
              title={`View assigned national reporting KPI details for ${r.regionName}`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>View Regional KPIs</span>
            </Button>
          );
        },
      },
    ],
    [router, yearFilter, periodFilter, categoryMap]
  );

  // TanStack Columns: National Indicator Aggregates Table
  const indicatorColumns: ColumnDef<any>[] = useMemo(
    () => [
      {
        id: "indicator",
        header: "National Indicator",
        accessorFn: (req) => req.title || req.code || "",
        cell: ({ row }) => {
          const req = row.original;
          return (
            <div className="space-y-0.5 max-w-sm">
              <div className="font-semibold text-slate-900 dark:text-slate-100 text-xs line-clamp-2">
                {req.title}
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-mono text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950 px-1.5 py-0.2 rounded">
                  {req.code}
                </span>
                <span className="text-slate-300 dark:text-slate-700">•</span>
                <Badge variant="outline" className="text-[10px] font-medium px-2 py-0.5 border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300">
                  {req.categoryIcon || categoryMap.get(req.category)?.icon || "📊"}{" "}
                  {req.categoryLabel || categoryMap.get(req.category)?.label || req.category}
                </Badge>
                <span className="text-[10px] font-mono text-slate-400 capitalize">
                  ({req.frequency})
                </span>
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "expectedUnit",
        header: "Unit",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
            {row.original.expectedUnit}
          </span>
        ),
      },
      {
        id: "nationalTarget",
        header: "National Target",
        accessorFn: (req) => (req.nationalTotalTarget != null ? Number(req.nationalTotalTarget) : null),
        cell: ({ row }) => {
          const val = row.original.nationalTotalTarget;
          return val != null ? (
            <span className="font-mono font-medium text-slate-700 dark:text-slate-300 text-xs">
              {Number(val).toLocaleString()}{" "}
              <span className="text-[10px] text-slate-400 font-sans">{row.original.expectedUnit}</span>
            </span>
          ) : (
            <span className="text-slate-400">—</span>
          );
        },
      },
      {
        id: "nationalActual",
        header: "National Actual",
        accessorFn: (req) => (req.nationalTotalActual != null ? Number(req.nationalTotalActual) : null),
        cell: ({ row }) => {
          const val = row.original.nationalTotalActual;
          return val != null ? (
            <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 text-xs">
              {Number(val).toLocaleString()}{" "}
              <span className="text-[10px] text-slate-400 font-normal">{row.original.expectedUnit}</span>
            </span>
          ) : (
            <span className="text-slate-400 italic">Not reported</span>
          );
        },
      },
      {
        id: "achievementRate",
        header: "Achievement Rate",
        accessorFn: (req) => (req.achievementRate != null ? Number(req.achievementRate) : null),
        cell: ({ row }) => {
          const rate = row.original.achievementRate;
          const isOver = rate != null && rate > 100;
          return rate != null ? (
            <div className="flex items-center gap-1.5">
              <span
                className={`font-mono font-bold text-xs ${
                  rate >= 100
                    ? "text-emerald-600 dark:text-emerald-400"
                    : rate >= 70
                    ? "text-blue-600"
                    : "text-amber-600"
                }`}
              >
                {rate}%
              </span>
              {isOver && (
                <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 text-[9px] px-1 py-0 font-mono">
                  +{(rate - 100).toFixed(1)}% Over
                </Badge>
              )}
            </div>
          ) : (
            <span className="text-slate-400">—</span>
          );
        },
      },
      {
        id: "regionalCompleteness",
        header: "Regional Coverage",
        accessorFn: (req) => Number(req.dataCompletenessPercent ?? 0),
        cell: ({ row }) => {
          const req = row.original;
          return (
            <div className="space-y-1 min-w-[130px]">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {req.dataCompletenessPercent}%
                </span>
                <span className="text-slate-500 text-[10px]">
                  {req.submittedRegionsCount} / {req.assignedRegionsCount} regions
                </span>
              </div>
              <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    req.isCompleteData
                      ? "bg-emerald-600"
                      : req.submittedRegionsCount > 0
                      ? "bg-amber-500"
                      : "bg-slate-300"
                  }`}
                  style={{ width: `${Math.min(100, req.dataCompletenessPercent)}%` }}
                />
              </div>
            </div>
          );
        },
      },
      {
        id: "status",
        header: "Status",
        accessorFn: (req) => (req.isCompleteData ? "complete" : req.submittedRegionsCount > 0 ? "partial" : "pending"),
        cell: ({ row }) => {
          const req = row.original;
          if (req.isCompleteData) {
            return (
              <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300 text-[10px] flex items-center gap-1 w-fit">
                <CheckCircle2 className="h-2.5 w-2.5" />
                Complete (100%)
              </Badge>
            );
          }
          if (req.submittedRegionsCount > 0) {
            return (
              <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border-amber-300 text-[10px] flex items-center gap-1 w-fit">
                <AlertTriangle className="h-2.5 w-2.5" />
                Partial
              </Badge>
            );
          }
          return (
            <Badge variant="outline" className="text-slate-400 border-dashed text-[10px] w-fit">
              Pending
            </Badge>
          );
        },
      },
      {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => {
          const req = row.original;
          return (
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                router.push(reportingPagePath(`/national-reporting/indicators/${req.requirementId}?year=${yearFilter}&period=${periodFilter}`))
              }
              className="h-7 text-xs border-slate-300 hover:bg-slate-100 dark:border-slate-700 flex items-center gap-1.5"
              title="View full statistics and regional assignment distribution"
            >
              <Eye className="h-3.5 w-3.5 text-slate-600 dark:text-slate-400" />
              <span>View Detail</span>
            </Button>
          );
        },
      },
    ],
    [router, yearFilter, periodFilter, categoryMap]
  );

  return (
    <div className="space-y-6">
      {/* Top Page Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-semibold text-xs tracking-wider uppercase">
            <Globe className="h-4 w-4" />
            Federal Gateway & National Aggregation Framework
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 mt-1">
            National Reporting Dashboard
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Monitor provincial compliance, standardized KPI performance rollups, and over-achievements across all regional states.
          </p>
        </div>
      </div>

      {/* Cascaded Filter Bar */}
      <div className="flex flex-col gap-3 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-semibold uppercase text-slate-500 tracking-wider mr-1">
              Cascaded Filters:
            </span>

            <Select value={planFilter} onValueChange={setPlanFilter}>
              <SelectTrigger className="w-[240px] bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 font-semibold text-xs text-emerald-900 dark:text-emerald-100">
                <SelectValue placeholder="Master Plan" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All National Plans ({plans.length})</SelectItem>
                {plans.map((p) => (
                  <SelectItem key={p.plan_id} value={p.plan_id}>
                    {p.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={yearFilter} onValueChange={setYearFilter}>
              <SelectTrigger className="w-[140px] bg-slate-50 dark:bg-slate-950 text-xs">
                <SelectValue placeholder="Year" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Years</SelectItem>
                {planYearOptions.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={periodFilter} onValueChange={setPeriodFilter}>
              <SelectTrigger className="w-[180px] bg-slate-50 dark:bg-slate-950 text-xs">
                <SelectValue placeholder="Period" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Full Year Aggregated</SelectItem>
                <SelectItem value="Hamle (2018)">Hamle (2018 EC)</SelectItem>
                <SelectItem value="Nehase (2018)">Nehase (2018 EC)</SelectItem>
                <SelectItem value="Meskerem (2019)">Meskerem (2019 EC)</SelectItem>
                <SelectItem value="Tikimt (2019)">Tikimt (2019 EC)</SelectItem>
                <SelectItem value="Hidar (2019)">Hidar (2019 EC)</SelectItem>
                <SelectItem value="Tahsas (2019)">Tahsas (2019 EC)</SelectItem>
                <SelectItem value="Tir (2019)">Tir (2019 EC)</SelectItem>
                <SelectItem value="Yekatit (2019)">Yekatit (2019 EC)</SelectItem>
                <SelectItem value="Megabit (2019)">Megabit (2019 EC)</SelectItem>
                <SelectItem value="Miazia (2019)">Miazia (2019 EC)</SelectItem>
                <SelectItem value="Ginbot (2019)">Ginbot (2019 EC)</SelectItem>
                <SelectItem value="Sene (2019)">Sene (2019 EC)</SelectItem>
                <SelectItem value="Q1">Quarter 1 (Q1)</SelectItem>
                <SelectItem value="Q2">Quarter 2 (Q2)</SelectItem>
                <SelectItem value="Q3">Quarter 3 (Q3)</SelectItem>
                <SelectItem value="Q4">Quarter 4 (Q4)</SelectItem>
                <SelectItem value="Annual">Annual Review</SelectItem>
              </SelectContent>
            </Select>

            <Select value={regionFilter} onValueChange={handleRegionFilterChange}>
              <SelectTrigger className="w-[190px] bg-slate-50 dark:bg-slate-950 text-xs">
                <SelectValue placeholder="All Regional States" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Regional States</SelectItem>
                {regions.map((r) => (
                  <SelectItem key={r.region_id} value={r.region_id}>
                    {r.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={categoryFilter} onValueChange={handleCategoryFilterChange}>
              <SelectTrigger className="w-[220px] bg-slate-50 dark:bg-slate-950 text-xs">
                <SelectValue placeholder="All KPI Categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All KPI Categories ({cascadedCategoryOptions.length})</SelectItem>
                {cascadedCategoryOptions.map((c) => (
                  <SelectItem key={c.code} value={c.code}>
                    {c.icon || "📊"} {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={kpiFilter} onValueChange={setKpiFilter}>
              <SelectTrigger className="w-[240px] bg-slate-50 dark:bg-slate-950 text-xs">
                <SelectValue placeholder="All KPIs / Indicators" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All KPIs ({cascadedKpiOptions.length})</SelectItem>
                {cascadedKpiOptions.map((req) => (
                  <SelectItem key={req.requirement_id} value={req.requirement_id}>
                    {req.code} — {req.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {(regionFilter !== "all" || categoryFilter !== "all" || kpiFilter !== "all" || periodFilter !== "all") && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setRegionFilter("all");
                  setCategoryFilter("all");
                  setIndicatorCategoryFilter("all");
                  setKpiFilter("all");
                  setPeriodFilter("all");
                }}
                className="h-8 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50"
              >
                Reset Filters
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Sparkles className="h-4 w-4 text-emerald-600" />
            <span>Region → Category → KPI cascaded analytics</span>
          </div>
        </div>
      </div>

      {/* Aggregate Set Target vs Actual Strip (Pinned to Active Cascaded Filters) */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <Card className="lg:col-span-2 bg-gradient-to-br from-slate-50 to-white dark:from-slate-900 dark:to-slate-950 border-slate-200 dark:border-slate-800 shadow-sm">
          <CardHeader className="p-4 pb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Aggregate Configured Target (By Unit)
            </span>
          </CardHeader>
          <CardContent className="p-4 pt-1 flex items-start justify-between gap-3">
            <div className="space-y-1.5 flex-1 min-w-0">
              {categoryFilter === "all" && kpiFilter === "all" ? (
                <>
                  <div className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                    Select a KPI Category or KPI
                  </div>
                  <span className="text-[10px] text-slate-500 block">
                    Choose a KPI category (or specific KPI) above to view configured targets summed per unit
                  </span>
                </>
              ) : (
                <>
                  {kpis.aggregateTargetsByUnit && kpis.aggregateTargetsByUnit.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {kpis.aggregateTargetsByUnit.map((item) => (
                        <div
                          key={item.unit}
                          className="inline-flex items-baseline gap-1.5 px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs"
                        >
                          <span className="text-lg font-bold font-mono text-slate-900 dark:text-slate-100">
                            {Number(item.totalTarget).toLocaleString()}
                          </span>
                          <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                            {item.unit}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-2xl font-bold font-mono text-slate-900 dark:text-slate-100">
                      {kpis.aggregateTarget != null ? Number(kpis.aggregateTarget).toLocaleString() : "—"}
                    </div>
                  )}
                  <span className="text-[10px] text-slate-500 block">
                    {kpiFilter === "all"
                      ? "Configured target summed per unit across the selected KPI category"
                      : "Configured target for the selected KPI across filtered assignments"}
                  </span>
                </>
              )}
            </div>
            <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 shrink-0">
              <Scale className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-1 bg-gradient-to-br from-emerald-50/70 to-white dark:from-emerald-950/30 dark:to-slate-950 border-emerald-200 dark:border-emerald-900/50 shadow-sm">
          <CardHeader className="p-4 pb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              Aggregate Reported Actual
            </span>
          </CardHeader>
          <CardContent className="p-4 pt-1 flex items-start justify-between gap-2">
            <div className="space-y-1 min-w-0">
              {categoryFilter === "all" && kpiFilter === "all" ? (
                <>
                  <div className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                    Select a KPI Category or KPI
                  </div>
                  <span className="text-[10px] text-emerald-600/80 dark:text-emerald-400/80 block">
                    Choose a KPI category (or specific KPI) above to view reported actuals summed per unit
                  </span>
                </>
              ) : (
                <>
                  {kpis.aggregateTargetsByUnit && kpis.aggregateTargetsByUnit.length === 1 ? (
                    <div className="text-xl font-bold font-mono text-emerald-700 dark:text-emerald-400">
                      {Number(kpis.aggregateTargetsByUnit[0].totalActual).toLocaleString()}{" "}
                      <span className="text-xs font-semibold">{kpis.aggregateTargetsByUnit[0].unit}</span>
                    </div>
                  ) : kpis.aggregateTargetsByUnit && kpis.aggregateTargetsByUnit.length > 1 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {kpis.aggregateTargetsByUnit.map((item) => (
                        <span
                          key={item.unit}
                          className="text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400 bg-white/80 dark:bg-emerald-950/50 px-2 py-0.5 rounded border border-emerald-200/70"
                        >
                          {Number(item.totalActual).toLocaleString()} {item.unit}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <div className="text-2xl font-bold font-mono text-emerald-700 dark:text-emerald-400">
                      {kpis.aggregateActual != null ? Number(kpis.aggregateActual).toLocaleString() : "0"}
                    </div>
                  )}
                  <span className="text-[10px] text-emerald-600/80 dark:text-emerald-400/80 block">
                    Validated actuals reported against target
                  </span>
                </>
              )}
            </div>
            <div className="p-2.5 rounded-lg bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 shrink-0">
              <BarChart3 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-1 bg-gradient-to-br from-teal-50/70 to-white dark:from-teal-950/30 dark:to-slate-950 border-teal-200 dark:border-teal-900/50 shadow-sm">
          <CardHeader className="p-4 pb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
              Target Realization Rate
            </span>
          </CardHeader>
          <CardContent className="p-4 pt-1 flex items-center justify-between">
            <div>
              <div className="text-2xl font-bold font-mono text-teal-700 dark:text-teal-400">
                {kpis.overallAchievementRate != null ? `${kpis.overallAchievementRate}%` : "N/A"}
              </div>
              <span className="text-[10px] text-teal-600/80 dark:text-teal-400/80">
                Average per-KPI achievement vs due target
              </span>
            </div>
            <div className="p-2.5 rounded-lg bg-teal-100 dark:bg-teal-900/60 text-teal-700 dark:text-teal-300">
              <TrendingUp className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Top Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm">
          <CardHeader className="p-4 pb-2">
            <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
              Total National KPIs
            </span>
          </CardHeader>
          <CardContent className="p-4 pt-0 flex items-center justify-between">
            <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">
              {kpis.totalRequirementsCount}
            </div>
            <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600">
              <Layers className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm">
          <CardHeader className="p-4 pb-2">
            <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
              Regional KPI Assignments
            </span>
          </CardHeader>
          <CardContent className="p-4 pt-0 flex items-center justify-between">
            <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">
              {kpis.totalAssignmentsCount}
            </div>
            <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600">
              <Globe className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm">
          <CardHeader className="p-4 pb-2">
            <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
              Submitted KPI Reports
            </span>
          </CardHeader>
          <CardContent className="p-4 pt-0 flex items-center justify-between">
            <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-400">
              {kpis.totalPublishedSubmissions}
            </div>
            <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm">
          <CardHeader className="p-4 pb-2">
            <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
              KPI Submission Rate
            </span>
          </CardHeader>
          <CardContent className="p-4 pt-0 flex items-center justify-between">
            <div>
              <div className="text-2xl font-bold text-teal-700 dark:text-teal-400">
                {kpis.overallNationalComplianceRate != null ? `${kpis.overallNationalComplianceRate}%` : "N/A"}
              </div>
              <span className="text-[10px] text-slate-400">
                Fulfillment of assigned KPIs
              </span>
            </div>
            <div className="p-2 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-600">
              <TrendingUp className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm">
          <CardHeader className="p-4 pb-2">
            <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
              Pending KPI Reports
            </span>
          </CardHeader>
          <CardContent className="p-4 pt-0 flex items-center justify-between">
            <div className="text-2xl font-bold text-amber-600 dark:text-amber-400">
              {kpis.missingSubmissionsCount}
            </div>
            <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600">
              <Clock className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Reporting Window Health & On-Demand Override Status */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/40 rounded-xl flex items-center justify-between">
          <div className="space-y-0.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
              Open Reporting Windows
            </span>
            <div className="text-2xl font-bold font-mono text-emerald-950 dark:text-emerald-100">
              {kpis.openWindowsCount ?? 0}
            </div>
            <span className="text-[10px] text-emerald-600 dark:text-emerald-400">
              Active timeframes accepting submissions
            </span>
          </div>
          <div className="p-2.5 bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 rounded-lg">
            <Clock className="h-5 w-5" />
          </div>
        </div>

        <div className="p-4 bg-rose-50/60 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/40 rounded-xl flex items-center justify-between">
          <div className="space-y-0.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-rose-800 dark:text-rose-300">
              Locked / Closed Windows
            </span>
            <div className="text-2xl font-bold font-mono text-rose-950 dark:text-rose-100">
              {kpis.lockedWindowsCount ?? 0}
            </div>
            <span className="text-[10px] text-rose-600 dark:text-rose-400">
              Deadlines elapsed or upcoming cycles
            </span>
          </div>
          <div className="p-2.5 bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 rounded-lg">
            <Lock className="h-5 w-5" />
          </div>
        </div>

        <div className="p-4 bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 rounded-xl flex items-center justify-between">
          <div className="space-y-0.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300">
              Admin Overrides Active
            </span>
            <div className="text-2xl font-bold font-mono text-amber-950 dark:text-amber-100">
              {kpis.overriddenWindowsCount ?? 0}
            </div>
            <span className="text-[10px] text-amber-600 dark:text-amber-400">
              Unlocked on demand by Federal Admin
            </span>
          </div>
          <div className="p-2.5 bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 rounded-lg">
            <Unlock className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Category Thematic Performance Cards */}
      {summary?.categoryBreakdown && summary.categoryBreakdown.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-2">
              <Layers className="h-4 w-4 text-emerald-600" />
              KPI Performance by Category (Click to view breakdown)
            </h3>
            {expandedCategoryCode && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setExpandedCategoryCode(null)}
                className="text-xs h-7 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
              >
                Close Expanded View
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {summary.categoryBreakdown.map((cat) => {
              const catMeta = categoryMap.get(cat.category);
              const label = cat.categoryLabel || catMeta?.label || cat.category;
              const icon = cat.icon || catMeta?.icon || "📊";
              const isSelected = expandedCategoryCode === cat.category;

              return (
                <Card
                  key={cat.category}
                  onClick={() => setExpandedCategoryCode(isSelected ? null : cat.category)}
                  className={`bg-white dark:bg-slate-900 border transition-all cursor-pointer p-3.5 select-none ${
                    isSelected
                      ? "border-emerald-600 ring-2 ring-emerald-500/30 shadow-md bg-emerald-50/20 dark:bg-emerald-950/20"
                      : "border-slate-200 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-700 shadow-sm hover:shadow"
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 line-clamp-1" title={label}>
                      <span>{icon}</span>
                      <span className="truncate">{label}</span>
                    </span>
                    <Badge variant={isSelected ? "default" : "outline"} className={`text-[10px] font-mono shrink-0 ml-1 ${isSelected ? "bg-emerald-600 text-white" : ""}`}>
                      {cat.publishedCount} / {cat.assignmentsCount}
                    </Badge>
                  </div>
                  <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden mb-1.5">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        (cat.complianceRate ?? 0) >= 80
                          ? "bg-emerald-600"
                          : (cat.complianceRate ?? 0) >= 50
                          ? "bg-teal-500"
                          : "bg-amber-500"
                      }`}
                      style={{ width: `${Math.min(100, cat.complianceRate ?? 0)}%` }}
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                        {cat.complianceRate != null ? `${cat.complianceRate}% Submitted` : "N/A"}
                      </span>
                      {(!cat.totalsByUnit || cat.totalsByUnit.length === 0) && (
                        <span className="font-mono text-[10px] text-slate-600 dark:text-slate-400">
                          Target: {cat.totalTarget != null ? Number(cat.totalTarget).toLocaleString() : "—"}
                          {cat.totalActual != null ? ` • Actual: ${Number(cat.totalActual).toLocaleString()}` : ""}
                        </span>
                      )}
                    </div>
                    {cat.totalsByUnit && cat.totalsByUnit.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {cat.totalsByUnit.map((u) => (
                          <div
                            key={u.unit}
                            className="text-[10px] font-mono bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded px-1.5 py-0.5 text-slate-700 dark:text-slate-300"
                          >
                            <span className="font-semibold">{u.unit}:</span>{" "}
                            T {u.totalTarget != null ? Number(u.totalTarget).toLocaleString() : "—"}
                            {" / "}
                            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                              A {u.totalActual != null ? Number(u.totalActual).toLocaleString() : "0"}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Expanded Category Analytics Detail Drawer / Card */}
          {expandedCategoryCode && (() => {
            const selectedCat = summary.categoryBreakdown.find((c) => c.category === expandedCategoryCode);
            const catMeta = categoryMap.get(expandedCategoryCode);
            const label = selectedCat?.categoryLabel || catMeta?.label || expandedCategoryCode;
            const icon = selectedCat?.icon || catMeta?.icon || "📊";

            // Filter KPIs belonging to this category
            const categoryKpis = requirementSummaries.filter(
              (r) => r.category.toLowerCase() === expandedCategoryCode.toLowerCase()
            );

            const totalAssignedInCat = categoryKpis.reduce((acc, curr) => acc + (curr.assignedRegionsCount || 0), 0);
            const totalSubmittedInCat = categoryKpis.reduce((acc, curr) => acc + (curr.submittedRegionsCount || 0), 0);

            return (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-emerald-300 dark:border-emerald-800/60 shadow-sm space-y-4 animate-in fade-in-50 duration-200">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="text-2xl p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm">
                      {icon}
                    </span>
                    <div>
                      <h4 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        {label} Analytics Detail
                        <Badge variant="outline" className="font-mono text-xs border-emerald-400 text-emerald-700 dark:text-emerald-400">
                          {selectedCat?.complianceRate ?? 0}% Submitted
                        </Badge>
                      </h4>
                      <p className="text-xs text-slate-500">
                        {categoryKpis.length} National KPIs categorized under this domain • {totalSubmittedInCat} of {totalAssignedInCat} regional reports received
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setIndicatorCategoryFilter(expandedCategoryCode);
                        const tableElem = document.getElementById("national-indicators-section");
                        if (tableElem) tableElem.scrollIntoView({ behavior: "smooth" });
                      }}
                      className="text-xs h-7 border-emerald-300 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950"
                    >
                      Filter KPI Table to This Category
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setExpandedCategoryCode(null)}
                      className="text-xs h-7"
                    >
                      Close
                    </Button>
                  </div>
                </div>

                {/* Sub-KPIs Grid for this category */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {categoryKpis.length === 0 ? (
                    <div className="col-span-3 py-6 text-center text-xs text-slate-400">
                      No KPIs found under {label}.
                    </div>
                  ) : (
                    categoryKpis.map((req) => {
                      const actual = req.nationalTotalActual ?? 0;
                      const target = req.nationalTotalTarget ?? 0;
                      const achRate = req.achievementRate ?? (target > 0 ? Math.round((actual / target) * 1000) / 10 : null);

                      return (
                        <div
                          key={req.requirementId}
                          onClick={() => router.push(reportingPagePath(`/national-reporting/indicators/${req.requirementId}?year=${yearFilter}&period=${periodFilter}`))}
                          className="p-3 bg-white dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-700 transition-all cursor-pointer space-y-2 group"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-[10px] font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950 px-1.5 py-0.5 rounded">
                                  {req.code}
                                </span>
                                <span className="font-semibold text-xs text-slate-900 dark:text-slate-100 group-hover:text-emerald-600 transition-colors line-clamp-1" title={req.title}>
                                  {req.title}
                                </span>
                              </div>
                              <span className="text-[10px] text-slate-400 font-mono">
                                Unit: {req.expectedUnit} • Cycle: {req.frequency}
                              </span>
                            </div>
                            <ExternalLink className="h-3 w-3 text-slate-400 group-hover:text-emerald-600 shrink-0" />
                          </div>

                          <div className="grid grid-cols-3 gap-2 text-[11px] pt-1 border-t border-slate-100 dark:border-slate-800/80 font-mono">
                            <div>
                              <span className="text-[9px] uppercase text-slate-400 block">Target</span>
                              <span className="font-semibold text-slate-700 dark:text-slate-300">
                                {target ? target.toLocaleString() : "—"}
                              </span>
                            </div>
                            <div>
                              <span className="text-[9px] uppercase text-slate-400 block">Actual</span>
                              <span className="font-bold text-emerald-700 dark:text-emerald-400">
                                {actual ? actual.toLocaleString() : "—"}
                              </span>
                            </div>
                            <div>
                              <span className="text-[9px] uppercase text-slate-400 block">Achievement</span>
                              <span className={`font-bold ${achRate != null && achRate >= 100 ? "text-emerald-600" : achRate != null && achRate >= 70 ? "text-blue-600" : "text-amber-600"}`}>
                                {achRate != null ? `${achRate}%` : "—"}
                              </span>
                            </div>
                          </div>

                          <div className="space-y-1 pt-1">
                            <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono">
                              <span>Regional Coverage</span>
                              <span>{req.submittedRegionsCount} / {req.assignedRegionsCount} regions ({req.dataCompletenessPercent}%)</span>
                            </div>
                            <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden">
                              <div
                                className="h-full bg-emerald-500 rounded-full"
                                style={{ width: `${Math.min(100, req.dataCompletenessPercent)}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Row 1: Primary Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: Regional Submissions Comparison */}
        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm">
          <CardHeader className="p-5 pb-2">
            <CardTitle className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-emerald-600" />
              Regional KPI Submission Rate Comparison
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5 pt-3">
            {regionalBarData.length === 0 ? (
              <div className="h-72 flex items-center justify-center text-slate-400 text-sm">
                No regional assignments available for chart display.
              </div>
            ) : (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={regionalBarData} margin={{ top: 10, right: 20, left: -10, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip
                      formatter={(val: any, name: any, item: any) => {
                        const isAssigned = item?.dataKey === "assigned" || String(name).toLowerCase().includes("assigned");
                        return [
                          `${Number(val).toLocaleString()} KPIs`,
                          isAssigned ? "Assigned Requirements" : "Validated Submissions",
                        ];
                      }}
                      contentStyle={{
                        borderRadius: "8px",
                        boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
                      }}
                    />
                    <Legend />
                    <Bar dataKey="assigned" name="Assigned Requirements" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="submitted" name="Validated Submissions" fill="#10b981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Chart 2: Target vs Actual National Comparison */}
        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm">
          <CardHeader className="p-5 pb-2">
            <CardTitle className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Scale className="h-4 w-4 text-blue-600" />
              National Target vs Actual Output by Indicator
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5 pt-3">
            {targetVsActualData.length === 0 ? (
              <div className="h-72 flex items-center justify-center text-slate-400 text-sm">
                No indicator data available for target vs actual comparison.
              </div>
            ) : (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={targetVsActualData} margin={{ top: 10, right: 20, left: -10, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip
                      formatter={(val: any, name: any, item: any) => {
                        const isTarget = item?.dataKey === "target" || String(name).toLowerCase().includes("target") || String(name).toLowerCase().includes("planned");
                        const unit = item?.payload?.unit || "";
                        return [
                          `${Number(val).toLocaleString()} ${unit}`,
                          isTarget ? "Planned National Target" : "Reported National Actual",
                        ];
                      }}
                      labelFormatter={(label: any, items: any) => {
                        const item = items?.[0]?.payload;
                        return item ? `${item.title} (${item.name})` : label;
                      }}
                      contentStyle={{
                        borderRadius: "8px",
                        boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
                      }}
                    />
                    <Legend />
                    <Bar dataKey="target" name="National Target" fill="#64748b" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="actual" name="National Actual" fill="#059669" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Row 2: Submission Fulfillment Donut & Tabular Regional Compliance Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Chart 3: Submission Status Donut */}
        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm">
          <CardHeader className="p-5 pb-2">
            <CardTitle className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <PieChartIcon className="h-4 w-4 text-emerald-600" />
              Submission Fulfillment
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5 pt-3">
            {submissionStatusData.length === 0 ? (
              <div className="h-64 flex items-center justify-center text-slate-400 text-sm">
                No submission data available.
              </div>
            ) : (
              <div className="h-64 flex flex-col items-center justify-center">
                <ResponsiveContainer width="100%" height="80%">
                  <PieChart>
                    <Pie
                      data={submissionStatusData}
                      cx="50%"
                      cy="50%"
                      innerRadius={55}
                      outerRadius={80}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      {submissionStatusData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: any, name: any) => [
                        `${Number(val).toLocaleString()} Reports`,
                        name || "Submissions",
                      ]}
                      contentStyle={{ borderRadius: "8px" }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="flex items-center justify-center gap-4 text-xs mt-1">
                  {submissionStatusData.map((d) => (
                    <div key={d.name} className="flex items-center gap-1.5">
                      <div className="w-3 h-3 rounded-full" style={{ backgroundColor: d.color }} />
                      <span className="text-slate-600 dark:text-slate-400 font-medium">
                        {d.name}: <strong>{d.value}</strong>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Regional Reporting Compliance Tabular Matrix (TanStack DataTable) */}
        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm lg:col-span-2">
          <CardHeader className="p-4 pb-2 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <CardTitle className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Building className="h-4 w-4 text-emerald-600" />
                Regional KPI Submission Breakdown
              </CardTitle>
              <span className="text-xs text-slate-500 font-mono">
                {filteredRegionalCompliance.length} Regional States
              </span>
            </div>

            {/* Table Search & Status Filters */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <Input
                  placeholder="Search by region name or code..."
                  value={regionalSearchQuery}
                  onChange={(e) => setRegionalSearchQuery(e.target.value)}
                  className="h-8 pl-8 text-xs bg-slate-50 dark:bg-slate-950"
                />
              </div>

              <div className="flex items-center gap-2">
                <Select value={regionalStatusFilter} onValueChange={setRegionalStatusFilter}>
                  <SelectTrigger className="w-[150px] h-8 text-xs bg-slate-50 dark:bg-slate-950">
                    <SelectValue placeholder="All Statuses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Statuses</SelectItem>
                    <SelectItem value="complete">Complete (100%)</SelectItem>
                    <SelectItem value="partial">In Progress</SelectItem>
                    <SelectItem value="pending">Pending (0%)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-3 pt-1">
            <DataTable
              columns={regionalColumns}
              data={filteredRegionalCompliance}
              defaultPageSize={10}
            />
          </CardContent>
        </Card>
      </div>

      {/* Row 3: Tabular Standardized National Indicator Aggregates & Over-Achievement */}
      <Card id="national-indicators-section" className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm">
        <CardHeader className="p-5 pb-3 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Scale className="h-5 w-5 text-emerald-600" />
                Standardized National KPI Aggregates &amp; Over-Achievement
              </CardTitle>
              <p className="text-xs text-slate-500 mt-0.5">
                Full tabular rollups of national targets, reported actuals, over-achievement tracking, and regional KPI assignments.
              </p>
            </div>

            <Badge variant="outline" className="font-mono text-xs w-fit">
              {filteredIndicators.length} KPIs
            </Badge>
          </div>

          {/* Search & Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <Input
                placeholder="Search indicator code, title, unit..."
                value={indicatorSearchQuery}
                onChange={(e) => setIndicatorSearchQuery(e.target.value)}
                className="h-8 pl-8 text-xs bg-slate-50 dark:bg-slate-950"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Category Filter */}
              <Select value={indicatorCategoryFilter} onValueChange={setIndicatorCategoryFilter}>
                <SelectTrigger className="w-[220px] h-8 text-xs bg-slate-50 dark:bg-slate-950">
                  <SelectValue placeholder="All Categories" />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  <SelectItem value="all">ሁሉም ምድቦች (All Categories)</SelectItem>
                  {categoryFilterOptions.map((cat) => (
                    <SelectItem key={cat.code} value={cat.code}>
                      <span className="flex items-center gap-1.5 text-xs truncate">
                        <span>{cat.icon || "📊"}</span>
                        <span>{cat.label}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Completeness Filter */}
              <Select
                value={indicatorCompletenessFilter}
                onValueChange={setIndicatorCompletenessFilter}
              >
                <SelectTrigger className="w-[160px] h-8 text-xs bg-slate-50 dark:bg-slate-950">
                  <SelectValue placeholder="All Coverage" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Coverage</SelectItem>
                  <SelectItem value="complete">100% Complete</SelectItem>
                  <SelectItem value="partial">Partial Submissions</SelectItem>
                  <SelectItem value="pending">Pending (0%)</SelectItem>
                </SelectContent>
              </Select>

              {/* Over-Achievement Filter Toggle */}
              <Button
                variant={indicatorOverachievedOnly ? "default" : "outline"}
                size="sm"
                onClick={() => setIndicatorOverachievedOnly(!indicatorOverachievedOnly)}
                className={`h-8 text-xs flex items-center gap-1.5 ${
                  indicatorOverachievedOnly
                    ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                    : "border-slate-300 text-slate-700 dark:text-slate-300"
                }`}
              >
                <TrendingUp className="h-3.5 w-3.5" />
                <span>Over-Achieved Only</span>
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-4 pt-1">
          <DataTable
            columns={indicatorColumns}
            data={filteredIndicators}
            defaultPageSize={10}
          />
        </CardContent>
      </Card>
    </div>
  );
}


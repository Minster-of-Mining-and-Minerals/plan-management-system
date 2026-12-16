"use client";

import React, { useMemo, useState } from "react";
import {
  useGetRegionalNationalDashboardQuery,
  useGetNationalCategoriesQuery,
  useGetRegionalAssignedRequirementsQuery,
  useGetRegionalNationalPlansQuery,
} from "@/redux/api/nationalReportingApi";
import { NationalReportingAssignment } from "@/redux/types/nationalReporting";
import { RegionalKpiDetailView } from "./RegionalKpiDetailView";
import { usePerformanceColorThresholds } from "@/hooks/usePerformanceColorThresholds";
import { resolveThresholdForPercentage } from "@/utils/performanceColorUtils";
import { PerformanceColorBadge } from "@/features/plan-management/components/PerformanceColorBadge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  Cell,
  PieChart,
  Pie,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";
import {
  BarChart3,
  CheckCircle2,
  Clock,
  Eye,
  Layers,
  PieChart as PieChartIcon,
  Scale,
  Sparkles,
  TrendingUp,
} from "lucide-react";

interface Props {
  regionId: string;
}

const DEFAULT_EC_PERIODS = [
  { value: "Hamle (2018)", label: "Hamle (2018 EC)" },
  { value: "Nehase (2018)", label: "Nehase (2018 EC)" },
  { value: "Pagume (2018)", label: "Pagume (2018 EC)" },
  { value: "Meskerem (2019)", label: "Meskerem (2019 EC)" },
  { value: "Tikimt (2019)", label: "Tikimt (2019 EC)" },
  { value: "Hidar (2019)", label: "Hidar (2019 EC)" },
  { value: "Tahsas (2019)", label: "Tahsas (2019 EC)" },
  { value: "Tir (2019)", label: "Tir (2019 EC)" },
  { value: "Yekatit (2019)", label: "Yekatit (2019 EC)" },
  { value: "Megabit (2019)", label: "Megabit (2019 EC)" },
  { value: "Miazia (2019)", label: "Miazia (2019 EC)" },
  { value: "Ginbot (2019)", label: "Ginbot (2019 EC)" },
  { value: "Sene (2019)", label: "Sene (2019 EC)" },
];

export function RegionalNationalDashboardTab({ regionId }: Props) {
  const [planFilter, setPlanFilter] = useState<string>("all");
  const [yearFilter, setYearFilter] = useState<string>("all");
  const [periodFilter, setPeriodFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [kpiFilter, setKpiFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedAssignment, setSelectedAssignment] = useState<NationalReportingAssignment | null>(null);

  const thresholds = usePerformanceColorThresholds(regionId);
  const { data: nationalPlans = [] } = useGetRegionalNationalPlansQuery();
  const { data: customCategories = [] } = useGetNationalCategoriesQuery();
  const { data: allAssignments = [], refetch: refetchAssignments } = useGetRegionalAssignedRequirementsQuery({
    regionId,
    ...(planFilter !== "all" ? { plan_id: planFilter } : {}),
  });

  const { data: summary, isLoading } = useGetRegionalNationalDashboardQuery({
    regionId,
    plan_id: planFilter !== "all" ? planFilter : undefined,
    reporting_year: yearFilter !== "all" ? yearFilter : "all",
    reporting_period_label: periodFilter !== "all" ? periodFilter : undefined,
    category: categoryFilter !== "all" ? categoryFilter : undefined,
    requirement_id: kpiFilter !== "all" ? kpiFilter : undefined,
  });

  const categoryMap = useMemo(() => {
    const map = new Map<string, { code: string; label: string; icon?: string }>();
    (customCategories || []).forEach((c) => map.set(c.code, c));
    return map;
  }, [customCategories]);

  // Dynamic Year options from actual published records
  const yearOptions = useMemo(() => {
    const years = new Set<number>(summary?.availableYears || []);
    if (years.size === 0) {
      years.add(2026);
      years.add(2019);
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [summary?.availableYears]);

  // Dynamic Period options from region's recurring periods / published records
  const periodOptions = useMemo(() => {
    if (summary?.availablePeriods && summary.availablePeriods.length > 0) {
      return summary.availablePeriods;
    }
    return DEFAULT_EC_PERIODS;
  }, [summary?.availablePeriods]);

  // Cascaded Category options from this region's assigned KPIs
  const cascadedCategoryOptions = useMemo(() => {
    const presentCats = new Set(
      allAssignments.map((a) => a.requirement?.category).filter(Boolean) as string[]
    );
    if (customCategories.length > 0) {
      return customCategories.filter((c) => presentCats.size === 0 || presentCats.has(c.code));
    }
    return Array.from(presentCats).map((code) => ({ code, label: code, icon: "📊" }));
  }, [allAssignments, customCategories]);

  // Cascaded KPI options based on Category filter
  const cascadedKpiOptions = useMemo(() => {
    return allAssignments
      .filter((a) => a.requirement && (categoryFilter === "all" || a.requirement.category === categoryFilter))
      .map((a) => a.requirement!);
  }, [allAssignments, categoryFilter]);

  const handlePlanChange = (nextPlan: string) => {
    setPlanFilter(nextPlan);
    setCategoryFilter("all");
    setKpiFilter("all");
  };

  const handleCategoryChange = (nextCat: string) => {
    setCategoryFilter(nextCat);
    if (
      kpiFilter !== "all" &&
      !allAssignments.some(
        (a) =>
          a.requirement?.requirement_id === kpiFilter &&
          (nextCat === "all" || a.requirement?.category === nextCat)
      )
    ) {
      setKpiFilter("all");
    }
  };

  const kpis = summary?.kpis || {
    totalAssignedCount: 0,
    submittedCount: 0,
    pendingCount: 0,
    complianceRate: 0,
    aggregateTarget: null,
    aggregateActual: null,
    aggregateTargetsByUnit: [],
    overallAchievementRate: null,
  };

  const rawIndicators = summary?.indicatorSummaries || [];
  const categoryBreakdown = summary?.categoryBreakdown || [];

  const filteredIndicators = useMemo(() => {
    return rawIndicators.filter((item) => {
      if (statusFilter === "submitted") return item.status === "submitted";
      if (statusFilter === "pending") return item.status === "pending";
      if (statusFilter === "on_target") return item.variance != null && item.variance >= 0;
      if (statusFilter === "below_target") return item.variance != null && item.variance < 0;
      return true;
    });
  }, [rawIndicators, statusFilter]);

  const displayCounts = useMemo(() => {
    if (statusFilter === "all") {
      return {
        total: kpis.totalAssignedCount,
        submitted: kpis.submittedCount,
        pending: kpis.pendingCount,
        complianceRate: kpis.complianceRate,
      };
    }
    const total = filteredIndicators.length;
    const submitted = filteredIndicators.filter((i) => i.status === "submitted").length;
    return {
      total,
      submitted,
      pending: Math.max(0, total - submitted),
      complianceRate: total > 0 ? Math.round((submitted / total) * 100) : 0,
    };
  }, [statusFilter, filteredIndicators, kpis]);

  const compliancePieData = useMemo(
    () => [
      { name: "Submitted", value: displayCounts.submitted, color: "#10b981" },
      { name: "Pending", value: displayCounts.pending, color: "#f59e0b" },
    ],
    [displayCounts]
  );

  const categoryChartData = useMemo(() => {
    return categoryBreakdown
      .map((c) => {
        const rate = c.achievementRate ?? 0;
        const threshold = c.achievementRate != null ? resolveThresholdForPercentage(thresholds, rate) : null;
        return {
          category: c.category,
          name: (c.categoryLabel || c.category).slice(0, 26),
          fullName: c.categoryLabel || c.category,
          achievement: rate,
          hasAchievement: c.achievementRate != null,
          compliance: c.complianceRate,
          target: c.totalTarget,
          actual: c.totalActual,
          variance: c.variance,
          submitted: c.publishedCount,
          total: c.assignmentsCount,
          color: threshold?.color_hex || (c.achievementRate != null ? "#10b981" : "#94a3b8"),
        };
      })
      .slice(0, 10);
  }, [categoryBreakdown, thresholds]);

  const kpiChartData = useMemo(() => {
    const source = filteredIndicators.filter((i) => i.configuredTarget != null || i.reportedActual != null);
    const ordered = [...source].sort((a, b) => {
      if (a.status !== b.status) return a.status === "submitted" ? -1 : 1;
      return (b.achievementRate ?? -1) - (a.achievementRate ?? -1);
    });
    return ordered.slice(0, 12).map((item) => {
      const rate = item.achievementRate ?? 0;
      const threshold = item.achievementRate != null ? resolveThresholdForPercentage(thresholds, rate) : null;
      return {
        name: item.code,
        title: item.title,
        target: item.configuredTarget ?? 0,
        actual: item.reportedActual ?? 0,
        variance: item.variance,
        achievement: rate,
        hasAchievement: item.achievementRate != null,
        unit: item.expectedUnit,
        color: threshold?.color_hex || "#94a3b8",
      };
    });
  }, [filteredIndicators, thresholds]);

  const overallThreshold =
    kpis.overallAchievementRate != null
      ? resolveThresholdForPercentage(thresholds, kpis.overallAchievementRate)
      : null;

  if (selectedAssignment) {
    return (
      <RegionalKpiDetailView
        assignment={selectedAssignment}
        regionId={regionId}
        isFormReportingActive={true}
        onBack={() => {
          setSelectedAssignment(null);
          refetchAssignments();
        }}
      />
    );
  }

  const columns: ColumnDef<any>[] = [
    {
      id: "indicator",
      header: "National Indicator",
      cell: ({ row }) => {
        const item = row.original;
        const catMeta = categoryMap.get(item.category);
        return (
          <div className="space-y-0.5 max-w-sm">
            <div className="font-semibold text-xs text-slate-900 dark:text-slate-100 line-clamp-2">
              {item.title}
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-mono text-[10px] font-bold text-emerald-700 bg-emerald-50 dark:bg-emerald-950 px-1.5 py-0.5 rounded">
                {item.code}
              </span>
              <Badge variant="outline" className="text-[10px]">
                {catMeta?.icon || "📊"} {item.categoryLabel || catMeta?.label || item.category}
              </Badge>
              <span className="text-[10px] text-slate-400 capitalize">({item.frequency})</span>
            </div>
          </div>
        );
      },
    },
    {
      id: "target",
      header: "Set Target",
      cell: ({ row }) => {
        const val = row.original.configuredTarget;
        return val != null ? (
          <span className="font-mono font-semibold text-xs text-slate-800 dark:text-slate-200 whitespace-nowrap">
            {Number(val).toLocaleString()}{" "}
            <span className="text-[10px] text-slate-400 font-sans">{row.original.expectedUnit}</span>
          </span>
        ) : (
          <span className="text-xs text-slate-400 italic">Not set</span>
        );
      },
    },
    {
      id: "actual",
      header: "Reported Actual",
      cell: ({ row }) => {
        const val = row.original.reportedActual;
        return val != null ? (
          <span className="font-mono font-bold text-xs text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
            {Number(val).toLocaleString()}{" "}
            <span className="text-[10px] text-slate-400 font-sans">{row.original.expectedUnit}</span>
          </span>
        ) : (
          <span className="text-xs text-slate-400 italic">Not reported</span>
        );
      },
    },
    {
      id: "variance",
      header: "Variance",
      cell: ({ row }) => {
        const v = row.original.variance;
        if (v == null) return <span className="text-xs text-slate-400">—</span>;
        return (
          <span
            className={`font-mono font-bold text-xs whitespace-nowrap ${
              v >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
            }`}
          >
            {v >= 0 ? "+" : ""}
            {Number(v).toLocaleString()}{" "}
            <span className="text-[10px] font-sans opacity-75">{row.original.expectedUnit}</span>
          </span>
        );
      },
    },
    {
      id: "achievement",
      header: "Achievement",
      cell: ({ row }) => {
        const rate = row.original.achievementRate;
        if (rate == null) return <span className="text-xs text-slate-400">—</span>;
        const threshold = resolveThresholdForPercentage(thresholds, rate);
        return (
          <PerformanceColorBadge
            color={threshold?.color_hex || "#10B981"}
            label={`${rate}%`}
            className="font-mono text-[11px]"
          />
        );
      },
    },
    {
      id: "progress",
      header: "Periods Reported",
      cell: ({ row }) => (
        <span className="font-mono text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
          {row.original.reportedPeriodsCount} / {row.original.totalPeriodsCount}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) =>
        row.original.status === "submitted" ? (
          <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 text-[10px]">
            Submitted
          </Badge>
        ) : (
          <Badge variant="outline" className="text-amber-600 border-amber-300 text-[10px]">
            Pending
          </Badge>
        ),
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => {
        const fullAsgn = allAssignments.find((a) => a.assignment_id === row.original.assignmentId);
        return (
          <Button
            size="sm"
            variant="outline"
            disabled={!fullAsgn}
            onClick={() => fullAsgn && setSelectedAssignment(fullAsgn)}
            className="h-7 text-xs border-emerald-300 text-emerald-800 hover:bg-emerald-50 flex items-center gap-1"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Open &amp; Report</span>
          </Button>
        );
      },
    },
  ];

  const hasActiveFilters =
    planFilter !== "all" ||
    yearFilter !== "all" ||
    periodFilter !== "all" ||
    categoryFilter !== "all" ||
    kpiFilter !== "all" ||
    statusFilter !== "all";

  return (
    <div className="space-y-6">
      {/* Cascaded Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-semibold uppercase text-slate-500 tracking-wider mr-1">
            Cascaded Filters:
          </span>

          <Select value={planFilter} onValueChange={handlePlanChange}>
            <SelectTrigger className="w-[220px] bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 font-semibold text-xs text-emerald-900 dark:text-emerald-100">
              <SelectValue placeholder="Master Plan" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All National Plans ({nationalPlans.length})</SelectItem>
              {nationalPlans.map((p) => (
                <SelectItem key={p.plan_id} value={p.plan_id}>
                  {p.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={yearFilter} onValueChange={setYearFilter}>
            <SelectTrigger className="w-[130px] bg-slate-50 dark:bg-slate-950 text-xs">
              <SelectValue placeholder="Year" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Years</SelectItem>
              {yearOptions.map((y) => (
                <SelectItem key={y} value={String(y)}>
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={periodFilter} onValueChange={setPeriodFilter}>
            <SelectTrigger className="w-[175px] bg-slate-50 dark:bg-slate-950 text-xs">
              <SelectValue placeholder="Period" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Full Year Aggregated</SelectItem>
              {periodOptions.map((p) => (
                <SelectItem key={p.value} value={p.value}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={categoryFilter} onValueChange={handleCategoryChange}>
            <SelectTrigger className="w-[210px] bg-slate-50 dark:bg-slate-950 text-xs">
              <SelectValue placeholder="All Categories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories ({cascadedCategoryOptions.length})</SelectItem>
              {cascadedCategoryOptions.map((c) => (
                <SelectItem key={c.code} value={c.code}>
                  {c.icon || "📊"} {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={kpiFilter} onValueChange={setKpiFilter}>
            <SelectTrigger className="w-[220px] bg-slate-50 dark:bg-slate-950 text-xs">
              <SelectValue placeholder="All KPIs" />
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

          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[155px] bg-slate-50 dark:bg-slate-950 text-xs">
              <SelectValue placeholder="Status / Variance" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="submitted">Submitted Only</SelectItem>
              <SelectItem value="pending">Pending Only</SelectItem>
              <SelectItem value="on_target">On / Above Target</SelectItem>
              <SelectItem value="below_target">Below Target (-Var)</SelectItem>
            </SelectContent>
          </Select>

          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setPlanFilter("all");
                setYearFilter("all");
                setPeriodFilter("all");
                setCategoryFilter("all");
                setKpiFilter("all");
                setStatusFilter("all");
              }}
              className="h-8 text-xs text-rose-600"
            >
              Reset
            </Button>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-xs text-slate-500">
          <Sparkles className="h-4 w-4 text-emerald-600" />
          <span>Target, Actual &amp; Variance Analytics</span>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-8 gap-4">
        <Card className="lg:col-span-1">
          <CardHeader className="p-4 pb-1">
            <span className="text-[11px] font-semibold uppercase text-slate-500">Assigned KPIs</span>
          </CardHeader>
          <CardContent className="p-4 pt-1 flex items-center justify-between">
            <span className="text-2xl font-bold font-mono">{displayCounts.total}</span>
            <Layers className="h-5 w-5 text-emerald-600" />
          </CardContent>
        </Card>

        <Card className="lg:col-span-1">
          <CardHeader className="p-4 pb-1">
            <span className="text-[11px] font-semibold uppercase text-slate-500">Submitted / Rate</span>
          </CardHeader>
          <CardContent className="p-4 pt-1 flex items-center justify-between">
            <div>
              <span className="text-2xl font-bold font-mono text-emerald-700">{displayCounts.submitted}</span>
              <span className="text-xs text-slate-500 ml-1.5">({displayCounts.complianceRate}%)</span>
            </div>
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          </CardContent>
        </Card>

        <Card className="sm:col-span-2 lg:col-span-3">
          <CardHeader className="p-4 pb-1">
            <span className="text-[11px] font-semibold uppercase text-slate-500">
              Aggregate Target vs Actual &amp; Variance (By Unit)
            </span>
          </CardHeader>
          <CardContent className="p-4 pt-1 flex items-start justify-between gap-2">
            <div className="flex-1 min-w-0">
              {kpis.aggregateTargetsByUnit && kpis.aggregateTargetsByUnit.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {kpis.aggregateTargetsByUnit.map((item) => (
                    <span
                      key={item.unit}
                      className="inline-flex items-baseline gap-1.5 px-2 py-0.5 rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-900 dark:text-slate-100"
                    >
                      <span className="font-bold">{Number(item.totalActual).toLocaleString()}</span>
                      <span className="text-slate-400">/</span>
                      <span className="text-slate-600 dark:text-slate-400">
                        {Number(item.totalTarget).toLocaleString()} {item.unit}
                      </span>
                      {item.variance != null && (
                        <span
                          className={`text-[10px] font-bold ${
                            item.variance >= 0 ? "text-emerald-600" : "text-rose-600"
                          }`}
                        >
                          ({item.variance >= 0 ? "+" : ""}
                          {Number(item.variance).toLocaleString()})
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              ) : (
                <span className="text-2xl font-bold font-mono text-slate-900 dark:text-slate-100">
                  {kpis.aggregateTarget != null ? Number(kpis.aggregateTarget).toLocaleString() : "—"}
                </span>
              )}
            </div>
            <Scale className="h-5 w-5 text-slate-600 shrink-0" />
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="p-4 pb-1">
            <span className="text-[11px] font-semibold uppercase text-emerald-700">Reported Actual</span>
          </CardHeader>
          <CardContent className="p-4 pt-1 flex items-start justify-between gap-2">
            <div className="min-w-0">
              {kpis.aggregateTargetsByUnit && kpis.aggregateTargetsByUnit.length === 1 ? (
                <span className="text-xl font-bold font-mono text-emerald-700">
                  {Number(kpis.aggregateTargetsByUnit[0].totalActual).toLocaleString()}{" "}
                  <span className="text-xs font-semibold">{kpis.aggregateTargetsByUnit[0].unit}</span>
                </span>
              ) : kpis.aggregateTargetsByUnit && kpis.aggregateTargetsByUnit.length > 1 ? (
                <div className="flex flex-wrap gap-1">
                  {kpis.aggregateTargetsByUnit.map((item) => (
                    <span
                      key={item.unit}
                      className="text-xs font-mono font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded"
                    >
                      {Number(item.totalActual).toLocaleString()} {item.unit}
                    </span>
                  ))}
                </div>
              ) : (
                <span className="text-2xl font-bold font-mono text-emerald-700">
                  {kpis.aggregateActual != null ? Number(kpis.aggregateActual).toLocaleString() : "0"}
                </span>
              )}
            </div>
            <BarChart3 className="h-5 w-5 text-emerald-600 shrink-0" />
          </CardContent>
        </Card>

        <Card className="lg:col-span-1">
          <CardHeader className="p-4 pb-1">
            <span className="text-[11px] font-semibold uppercase text-teal-700">Achievement Rate</span>
          </CardHeader>
          <CardContent className="p-4 pt-1 flex items-center justify-between gap-2">
            <div>
              <span
                className="text-2xl font-bold font-mono"
                style={{ color: overallThreshold?.color_hex || "#0f766e" }}
              >
                {kpis.overallAchievementRate != null ? `${kpis.overallAchievementRate}%` : "0%"}
              </span>
              {overallThreshold && (
                <div className="mt-1">
                  <PerformanceColorBadge
                    color={overallThreshold.color_hex}
                    label={overallThreshold.label}
                    className="text-[10px] py-0 h-4"
                  />
                </div>
              )}
            </div>
            <TrendingUp className="h-5 w-5 text-teal-600 shrink-0" />
          </CardContent>
        </Card>
      </div>

      {/* Category Breakdown Cards */}
      {categoryBreakdown.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {categoryBreakdown.map((cat) => {
            const catThreshold =
              cat.achievementRate != null ? resolveThresholdForPercentage(thresholds, cat.achievementRate) : null;
            return (
              <Card
                key={cat.category}
                onClick={() => handleCategoryChange(categoryFilter === cat.category ? "all" : cat.category)}
                className={`cursor-pointer p-3 transition-all ${
                  categoryFilter === cat.category
                    ? "border-emerald-600 ring-2 ring-emerald-500/20"
                    : "hover:border-emerald-300"
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-semibold truncate" title={cat.categoryLabel || cat.category}>
                    {cat.icon || "📊"} {cat.categoryLabel || cat.category}
                  </span>
                  <Badge variant="outline" className="text-[10px] font-mono ml-1 shrink-0">
                    {cat.publishedCount}/{cat.assignmentsCount}
                  </Badge>
                </div>
                <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
                  Target: {cat.totalTarget != null ? Number(cat.totalTarget).toLocaleString() : "—"} • Actual:{" "}
                  {cat.totalActual != null ? Number(cat.totalActual).toLocaleString() : "0"}
                </div>
                <div className="flex items-center justify-between mt-1.5 text-[11px] font-mono">
                  {cat.variance != null ? (
                    <span className={cat.variance >= 0 ? "text-emerald-700 font-semibold" : "text-rose-600 font-semibold"}>
                      Var: {cat.variance >= 0 ? "+" : ""}
                      {Number(cat.variance).toLocaleString()}
                    </span>
                  ) : (
                    <span className="text-slate-400">No reports yet</span>
                  )}
                  {catThreshold && cat.achievementRate != null && (
                    <PerformanceColorBadge
                      color={catThreshold.color_hex}
                      label={`${cat.achievementRate}%`}
                      className="text-[10px] py-0 h-4"
                    />
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Charts & Visual Analytics Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Reporting Compliance Donut (4 Cols) */}
        <Card className="lg:col-span-4 p-4">
          <CardHeader className="p-0 pb-2">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <PieChartIcon className="h-4 w-4 text-emerald-600" />
              <span>Reporting Compliance</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="h-52 w-full relative">
              {displayCounts.total > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={compliancePieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={72}
                      paddingAngle={3}
                      dataKey="value"
                    >
                      {compliancePieData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: any, name: any) => [`${val} KPIs`, name]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                  No matching KPIs
                </div>
              )}
              {displayCounts.total > 0 && (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-xl font-bold font-mono text-foreground">
                    {displayCounts.complianceRate}%
                  </span>
                  <span className="text-[10px] text-muted-foreground">Submitted</span>
                </div>
              )}
            </div>
            <div className="flex items-center justify-around pt-2 border-t text-xs">
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                <span>Submitted: <strong>{displayCounts.submitted}</strong></span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                <span>Pending: <strong>{displayCounts.pending}</strong></span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Category Performance Chart (8 Cols) */}
        <Card className="lg:col-span-8 p-4">
          <CardHeader className="p-0 pb-2">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-emerald-600" />
              <span>Category Achievement Rate (%) — Colored by Plan Configuration</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="h-60 w-full">
              {categoryChartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categoryChartData} layout="vertical" margin={{ top: 6, right: 24, left: 10, bottom: 6 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis type="number" domain={[0, "auto"]} tick={{ fontSize: 10 }} unit="%" />
                    <YAxis type="category" dataKey="name" width={150} tick={{ fontSize: 10 }} />
                    <ReferenceLine x={100} stroke="#0f766e" strokeDasharray="3 3" />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const d = payload[0].payload;
                        return (
                          <div className="rounded-lg border bg-popover p-2.5 text-xs shadow-md space-y-1">
                            <p className="font-bold">{d.fullName}</p>
                            <p className="font-mono">
                              Reported: {d.submitted} / {d.total} ({d.compliance}%)
                            </p>
                            <p className="font-mono">
                              Achievement: <strong>{d.hasAchievement ? `${d.achievement}%` : "N/A"}</strong>
                            </p>
                            {d.variance != null && (
                              <p className={`font-mono font-bold ${d.variance >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                                Variance: {d.variance >= 0 ? "+" : ""}
                                {Number(d.variance).toLocaleString()}
                              </p>
                            )}
                          </div>
                        );
                      }}
                    />
                    <Bar dataKey="achievement" name="Achievement %" radius={[0, 4, 4, 0]}>
                      {categoryChartData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                  No category data for selected filters
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* KPI Achievement & Variance Graph */}
      {kpiChartData.length > 0 && (
        <Card className="p-4">
          <CardHeader className="p-0 pb-3">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-emerald-600" />
              <span>KPI Achievement % &amp; Variance (Top Filtered Indicators)</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={kpiChartData} margin={{ top: 10, right: 20, left: 0, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} unit="%" />
                  <ReferenceLine y={100} stroke="#0f766e" strokeDasharray="3 3" />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0].payload;
                      return (
                        <div className="rounded-lg border bg-popover p-2.5 text-xs shadow-md space-y-1 max-w-xs">
                          <p className="font-bold">
                            {d.name}: {d.title}
                          </p>
                          <p className="font-mono">
                            Target: {Number(d.target).toLocaleString()} {d.unit}
                          </p>
                          <p className="font-mono">
                            Actual: {Number(d.actual).toLocaleString()} {d.unit}
                          </p>
                          {d.variance != null && (
                            <p className={`font-mono font-bold ${d.variance >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                              Variance: {d.variance >= 0 ? "+" : ""}
                              {Number(d.variance).toLocaleString()} {d.unit}
                            </p>
                          )}
                          <p className="font-mono">
                            Achievement: <strong>{d.hasAchievement ? `${d.achievement}%` : "N/A"}</strong>
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Bar dataKey="achievement" name="Achievement %" radius={[4, 4, 0, 0]}>
                    {kpiChartData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Regional KPI Target & Reporting Table */}
      <Card className="p-4">
        <CardHeader className="p-0 pb-3">
          <CardTitle className="text-sm font-bold flex items-center justify-between">
            <span className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-emerald-600" />
              Assigned KPIs Target, Reported Actual &amp; Variance Summary
            </span>
            <Badge variant="outline" className="font-mono text-xs">
              {filteredIndicators.length} Indicators
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <DataTable
            columns={columns}
            data={filteredIndicators}
            isLoading={isLoading}
            defaultPageSize={10}
            resetKey={`${planFilter}-${yearFilter}-${periodFilter}-${categoryFilter}-${kpiFilter}-${statusFilter}`}
          />
        </CardContent>
      </Card>
    </div>
  );
}

"use client";

import { Link } from "@/i18n/navigation";
import React, { useMemo, useState } from "react";
import { useGetShortTermAnalyticsQuery } from "@/redux/api/shortTermPlanApi";
import type { ShortTermReportStatusItem } from "@/redux/types/shortTermPlan";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import {
  Target,
  CheckCircle2,
  MessageSquareText,
  TrendingUp,
  Building2,
  Users,
  Search,
  Clock,
  XCircle,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SortableTableHead } from "@/components/common/SortableTableHead";
import { useTableSorting } from "@/utils/tableSortUtils";

interface ShortTermDashboardTabProps {
  planId?: string;
  sectorId?: string;
  periodScope?: string;
  performanceFilter?: string;
  nameFilter?: string;
}

function getPerformanceTier(percent: number | null): {
  key: "excellent" | "good" | "fair" | "poor" | "pending";
  label: string;
  className: string;
} {
  if (percent === null || percent === undefined) {
    return { key: "pending", label: "Pending", className: "bg-slate-100 text-slate-600" };
  }
  if (percent >= 100) {
    return { key: "excellent", label: "Excellent", className: "bg-emerald-100 text-emerald-800" };
  }
  if (percent >= 75) {
    return { key: "good", label: "Good", className: "bg-blue-100 text-blue-800" };
  }
  if (percent >= 50) {
    return { key: "fair", label: "Fair", className: "bg-amber-100 text-amber-800" };
  }
  return { key: "poor", label: "Poor", className: "bg-rose-100 text-rose-800" };
}

function formatPeriodScopeLabel(periodScope?: string): string {
  if (!periodScope || periodScope === "full") return "Against full plan target";
  if (periodScope === "current_week") return "Against current week target";
  if (periodScope === "current_month") return "Against current month (merged) target";
  if (periodScope.startsWith("month:")) return `Against ${periodScope.slice(6)} (merged) target`;
  if (periodScope.startsWith("division:")) return `Against ${periodScope.slice(9)} target`;
  return "Against selected period target";
}

export function ShortTermDashboardTab({
  planId,
  sectorId,
  periodScope = "full",
  performanceFilter = "all",
  nameFilter = "",
}: ShortTermDashboardTabProps) {
  const { data: analytics, isLoading } = useGetShortTermAnalyticsQuery({
    planId: planId || undefined,
    government_structure_id: sectorId || undefined,
    period_scope: periodScope,
  });

  const [assigneeSearch, setAssigneeSearch] = useState("");
  const [internalKpiSearch, setInternalKpiSearch] = useState("");
  const [statusCardTab, setStatusCardTab] = useState<"reported" | "approved" | "rejected" | "open" | "not_reported">("reported");
  const {
    sortState: statusSortState,
    toggleSort: toggleStatusSort,
    sortRows: sortStatusRows,
  } = useTableSorting<ShortTermReportStatusItem>();

  const effectiveKpiSearch = (nameFilter || internalKpiSearch).trim().toLowerCase();

  const filteredAssignees = useMemo(() => {
    const list = analytics?.byAssignee || [];
    const q = (assigneeSearch || nameFilter).trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (a) =>
        a.assignee_name.toLowerCase().includes(q) ||
        a.sector_name.toLowerCase().includes(q) ||
        a.assignee_type.toLowerCase().includes(q)
    );
  }, [analytics?.byAssignee, assigneeSearch, nameFilter]);

  const filteredKpiProgress = useMemo(() => {
    let list = analytics?.kpiProgress || [];
    if (effectiveKpiSearch) {
      list = list.filter(
        (k) =>
          k.title.toLowerCase().includes(effectiveKpiSearch) ||
          k.code.toLowerCase().includes(effectiveKpiSearch) ||
          k.sector_name.toLowerCase().includes(effectiveKpiSearch)
      );
    }
    if (performanceFilter && performanceFilter !== "all") {
      list = list.filter((k) => getPerformanceTier(k.achievement_percent).key === performanceFilter);
    }
    return list;
  }, [analytics?.kpiProgress, effectiveKpiSearch, performanceFilter]);

  const filteredReportStatusItems = useMemo(() => {
    const items = analytics?.reportStatusItems || [];
    const allowedKpiIds =
      performanceFilter && performanceFilter !== "all"
        ? new Set(filteredKpiProgress.map((k) => k.short_term_kpi_id))
        : null;
    const q = effectiveKpiSearch;
    return items.filter((item) => {
      if (allowedKpiIds && !allowedKpiIds.has(item.short_term_kpi_id)) return false;
      if (q) {
        const hay = `${item.code} ${item.title} ${item.sector_name} ${item.assignee_name} ${item.period_label}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [analytics?.reportStatusItems, filteredKpiProgress, performanceFilter, effectiveKpiSearch]);

  const statusBuckets = useMemo(() => {
    const reported = filteredReportStatusItems.filter((i) => i.status === "reported");
    const approved = filteredReportStatusItems.filter((i) => i.status === "approved");
    const rejected = filteredReportStatusItems.filter((i) => i.status === "rejected");
    const open = filteredReportStatusItems.filter((i) => (i.status as string) === "open");
    const not_reported = filteredReportStatusItems.filter(
      (i) => (i.status as string) === "missing" || i.status === "not_reported"
    );
    return { reported, approved, rejected, open, not_reported };
  }, [filteredReportStatusItems]);

  if (isLoading) {
    return (
      <Card>
        <CardContent className="p-8 text-center text-sm text-slate-500">
          Loading short-term plan analytics...
        </CardContent>
      </Card>
    );
  }

  if (!analytics) {
    return (
      <Card>
        <CardContent className="p-8 text-center text-sm text-slate-500">
          No analytics data available.
        </CardContent>
      </Card>
    );
  }

  const { overview, bySector, kpiProgress } = analytics;

  const pendingReports = overview.pending_approval_reports ?? 0;
  const returnedReports = overview.rejected_reports ?? 0;

  return (
    <div className="space-y-6">
      {/* Reports not yet counted (approval gate) — shown to approvers only */}
      {Boolean(overview.is_approver) && (pendingReports > 0 || returnedReports > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span>
            Figures include <strong>approved reports only</strong>.{" "}
            {pendingReports > 0 && (
              <>
                <strong>{pendingReports}</strong> {pendingReports === 1 ? "report is" : "reports are"} waiting for approval
              </>
            )}
            {pendingReports > 0 && returnedReports > 0 && " and "}
            {returnedReports > 0 && (
              <>
                <strong>{returnedReports}</strong> {returnedReports === 1 ? "was" : "were"} returned for correction
              </>
            )}
            .
          </span>
          <Link href="/short-term-plan/approvals" className="font-semibold underline underline-offset-2">
            Review approvals
          </Link>
        </div>
      )}

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Total Short-Term KPIs</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{overview.total_kpis}</p>
              <p className="text-[11px] text-slate-500 mt-1">
                {overview.total_assignments} cascading assignments
              </p>
            </div>
            <div className="h-10 w-10 rounded-lg bg-blue-50 flex items-center justify-center">
              <Target className="h-5 w-5 text-blue-600" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Average Achievement</p>
              <p className="text-2xl font-bold text-emerald-600 mt-1">
                {overview.avg_achievement_percent !== null && overview.avg_achievement_percent !== undefined
                  ? `${overview.avg_achievement_percent}%`
                  : "N/A"}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">{formatPeriodScopeLabel(periodScope)}</p>
            </div>
            <div className="h-10 w-10 rounded-lg bg-emerald-50 flex items-center justify-center">
              <TrendingUp className="h-5 w-5 text-emerald-600" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Numeric Target Reports</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{overview.numeric_reports}</p>
              <p className="text-[11px] text-slate-500 mt-1">
                Out of {overview.total_reports} total submissions
              </p>
            </div>
            <div className="h-10 w-10 rounded-lg bg-indigo-50 flex items-center justify-center">
              <CheckCircle2 className="h-5 w-5 text-indigo-600" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Narrative-Only Updates</p>
              <p className="text-2xl font-bold text-amber-600 mt-1">{overview.narrative_only_reports}</p>
              <p className="text-[11px] text-slate-500 mt-1">
                Modes: {overview.evaluation_mode_breakdown?.number ?? 0} Num /{" "}
                {overview.evaluation_mode_breakdown?.percentage ?? 0} % /{" "}
                {overview.evaluation_mode_breakdown?.frequency ?? 0} Freq
              </p>
            </div>
            <div className="h-10 w-10 rounded-lg bg-amber-50 flex items-center justify-center">
              <MessageSquareText className="h-5 w-5 text-amber-600" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Sector Performance Chart + Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Building2 className="h-4 w-4 text-primary" />
              Achievement &amp; Reporting by Sector
            </CardTitle>
            <CardDescription className="text-xs">
              Average target achievement (%) and total reports submitted per internal sector
            </CardDescription>
          </CardHeader>
          <CardContent className="h-[290px] pt-2">
            {bySector.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No sector data available
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={bySector} margin={{ top: 10, right: 16, left: 0, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="sector_name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="avg_achievement_percent" name="Avg Achievement (%)" fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="total_reports" name="Total Reports" fill="#6366f1" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Sector Breakdown</CardTitle>
            <CardDescription className="text-xs">
              Reporting breakdown across internal sectors
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Sector</TableHead>
                  <TableHead className="text-right">KPIs</TableHead>
                  <TableHead className="text-right">Numeric</TableHead>
                  <TableHead className="text-right">Narrative</TableHead>
                  <TableHead className="text-right">Avg %</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {bySector.map((s) => (
                  <TableRow key={s.government_structure_id}>
                    <TableCell className="font-medium text-xs">{s.sector_name}</TableCell>
                    <TableCell className="text-right text-xs">{s.kpi_count}</TableCell>
                    <TableCell className="text-right text-xs">{s.numeric_reports}</TableCell>
                    <TableCell className="text-right text-xs">{s.narrative_only_reports}</TableCell>
                    <TableCell className="text-right text-xs font-semibold text-emerald-700">
                      {s.avg_achievement_percent !== null && s.avg_achievement_percent !== undefined
                        ? `${s.avg_achievement_percent}%`
                        : "N/A"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {/* Assigned Department / User Performance Table */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" />
                Reporting by Assigned Department / User
              </CardTitle>
              <CardDescription className="text-xs">
                Tracks each department, desk, or user&apos;s submissions and achievement against allocated targets
              </CardDescription>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="h-4 w-4 text-slate-400 absolute left-2.5 top-2.5" />
              <Input
                value={assigneeSearch}
                onChange={(e) => setAssigneeSearch(e.target.value)}
                placeholder="Filter department or user..."
                className="pl-8 h-9 text-xs"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Assigned Department / User</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Sector</TableHead>
                  <TableHead className="text-right">Assigned KPIs</TableHead>
                  <TableHead className="text-right">Numeric Reports</TableHead>
                  <TableHead className="text-right">Narrative Updates</TableHead>
                  <TableHead className="text-right">Achievement vs Target</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredAssignees.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-xs text-slate-500 py-6">
                      No matching departments or users found.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredAssignees.slice(0, 25).map((a) => (
                    <TableRow key={a.assignee_key}>
                      <TableCell className="font-medium text-xs">{a.assignee_name}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[10px]">{a.assignee_type}</Badge>
                      </TableCell>
                      <TableCell className="text-xs text-slate-600">{a.sector_name}</TableCell>
                      <TableCell className="text-right text-xs">{a.assigned_kpis}</TableCell>
                      <TableCell className="text-right text-xs">{a.numeric_reports}</TableCell>
                      <TableCell className="text-right text-xs">{a.narrative_only_reports}</TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-2">
                          <div className="w-20 h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-500"
                              style={{ width: `${Math.min(100, a.avg_achievement_percent ?? 0)}%` }}
                            />
                          </div>
                          <span className="text-xs font-semibold text-slate-800 w-10 text-right">
                            {a.avg_achievement_percent !== null && a.avg_achievement_percent !== undefined
                              ? `${a.avg_achievement_percent}%`
                              : "N/A"}
                          </span>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Per-KPI Achievement Summary */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">KPI Achievement Against Target ({filteredKpiProgress.length} KPIs)</CardTitle>
              <CardDescription className="text-xs">
                Performance against target across quantitative and qualitative indicators
              </CardDescription>
            </div>
            {!nameFilter && (
              <div className="relative w-72">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  value={internalKpiSearch}
                  onChange={(e) => setInternalKpiSearch(e.target.value)}
                  placeholder="Filter by KPI title, code, or sector..."
                  className="pl-8 h-8 text-xs"
                />
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border overflow-x-auto max-h-[360px] overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>KPI Title</TableHead>
                  <TableHead>Sector</TableHead>
                  <TableHead>Eval Mode</TableHead>
                  <TableHead className="text-right">Target</TableHead>
                  <TableHead className="text-right">Achieved</TableHead>
                  <TableHead className="text-right">Achievement %</TableHead>
                  <TableHead className="text-right">Indicator</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredKpiProgress.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center text-xs text-muted-foreground py-6">
                      No matching KPIs found.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredKpiProgress.map((k) => {
                    const tier = getPerformanceTier(k.achievement_percent);
                    return (
                      <TableRow key={k.short_term_kpi_id}>
                        <TableCell className="font-mono text-xs">{k.code}</TableCell>
                        <TableCell className="text-xs max-w-md truncate" title={k.title}>{k.title}</TableCell>
                        <TableCell className="text-xs">{k.sector_name}</TableCell>
                        <TableCell>
                          <Badge variant="secondary" className="capitalize text-[10px]">{k.evaluation_mode}</Badge>
                        </TableCell>
                        <TableCell className="text-right text-xs">
                          {k.total_target ?? "—"} ({k.unit})
                        </TableCell>
                        <TableCell className="text-right text-xs font-medium">
                          {k.achieved_actual !== null ? k.achieved_actual : "—"}
                        </TableCell>
                        <TableCell className="text-right text-xs font-semibold">
                          {k.achievement_percent !== null ? (
                            <span className="text-emerald-700 font-mono">{k.achievement_percent}%</span>
                          ) : (
                            <span className="text-muted-foreground">Pending</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <Badge className={`text-[10px] font-medium border-0 ${tier.className}`}>
                            {tier.label}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Unified Report Status Breakdown Card (Reported, Approved, Rejected, Not Reported) */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">Report Status Breakdown</CardTitle>
              <CardDescription className="text-xs">
                Filtered view of Reported (pending review), Approved, Rejected, and Not Reported KPIs ({formatPeriodScopeLabel(periodScope)})
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant={statusCardTab === "reported" ? "default" : "outline"}
                className="h-8 text-xs gap-1.5"
                onClick={() => setStatusCardTab("reported")}
              >
                <Clock className="h-3.5 w-3.5" />
                Reported ({statusBuckets.reported.length})
              </Button>
              <Button
                type="button"
                size="sm"
                variant={statusCardTab === "approved" ? "default" : "outline"}
                className="h-8 text-xs gap-1.5"
                onClick={() => setStatusCardTab("approved")}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Approved ({statusBuckets.approved.length})
              </Button>
              <Button
                type="button"
                size="sm"
                variant={statusCardTab === "rejected" ? "default" : "outline"}
                className="h-8 text-xs gap-1.5"
                onClick={() => setStatusCardTab("rejected")}
              >
                <XCircle className="h-3.5 w-3.5" />
                Rejected ({statusBuckets.rejected.length})
              </Button>
              <Button
                type="button"
                size="sm"
                variant={statusCardTab === "open" ? "default" : "outline"}
                className="h-8 text-xs gap-1.5"
                onClick={() => setStatusCardTab("open")}
              >
                <Clock className="h-3.5 w-3.5" />
                Open Now ({statusBuckets.open.length})
              </Button>
              <Button
                type="button"
                size="sm"
                variant={statusCardTab === "not_reported" ? "default" : "outline"}
                className="h-8 text-xs gap-1.5"
                onClick={() => setStatusCardTab("not_reported")}
              >
                <AlertCircle className="h-3.5 w-3.5" />
                Not Reported ({statusBuckets.not_reported.length})
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border overflow-x-auto max-h-[360px] overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <SortableTableHead sortKey="code" sortMode="alphabet" sortState={statusSortState} onSort={toggleStatusSort}>Code</SortableTableHead>
                  <SortableTableHead sortKey="title" sortMode="alphabet" sortState={statusSortState} onSort={toggleStatusSort}>KPI Title</SortableTableHead>
                  <SortableTableHead sortKey="assignee_name" sortMode="alphabet" sortState={statusSortState} onSort={toggleStatusSort}>Sector / Assignee</SortableTableHead>
                  <SortableTableHead sortKey="period_label" sortMode="alphabet" sortState={statusSortState} onSort={toggleStatusSort}>Period</SortableTableHead>
                  <SortableTableHead sortKey="actual_value" sortMode="numeric" sortState={statusSortState} onSort={toggleStatusSort} align="right">Reported / Target</SortableTableHead>
                  <SortableTableHead sortKey="submitted_at" sortMode="date" sortState={statusSortState} onSort={toggleStatusSort}>Submitted</SortableTableHead>
                  <TableHead className="text-right">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {statusBuckets[statusCardTab].length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-xs text-muted-foreground py-6">
                      No items in this category for the selected filters.
                    </TableCell>
                  </TableRow>
                ) : (
                  sortStatusRows(statusBuckets[statusCardTab], (item, key) => {
                    switch (key) {
                      case "code": return item.code;
                      case "title": return item.title;
                      case "assignee_name": return item.assignee_name || item.sector_name;
                      case "period_label": return item.period_label;
                      case "actual_value": return item.actual_value;
                      case "submitted_at": return item.submitted_at;
                      default: return "";
                    }
                  }).slice(0, 100).map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="font-mono text-xs">
                        <Link href={`/short-term-plan/kpis/${item.short_term_kpi_id}`} className="text-primary hover:underline">
                          {item.code}
                        </Link>
                      </TableCell>
                      <TableCell className="text-xs max-w-xs truncate" title={item.title}>
                        {item.title}
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="font-medium">{item.assignee_name}</div>
                        <div className="text-[11px] text-muted-foreground">{item.sector_name}</div>
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap">{item.period_label}</TableCell>
                      <TableCell className="text-right text-xs font-mono">
                        {item.actual_value !== null ? item.actual_value : "—"} / {item.planned_target ?? "—"} ({item.unit})
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {item.submitted_at ? new Date(item.submitted_at).toLocaleDateString() : "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        {item.status === "approved" ? (
                          <Badge className="bg-emerald-100 text-emerald-800 border-0 text-[10px]">Approved</Badge>
                        ) : item.status === "reported" ? (
                          <Badge className="bg-amber-100 text-amber-800 border-0 text-[10px]">
                            {item.review_status === "pending_validation" ? "Pending Validation" : "Pending Approval"}
                          </Badge>
                        ) : item.status === "rejected" ? (
                          <Badge className="bg-rose-100 text-rose-800 border-0 text-[10px]" title={item.review_comment || ""}>
                            Rejected
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px] text-muted-foreground">Not Reported</Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

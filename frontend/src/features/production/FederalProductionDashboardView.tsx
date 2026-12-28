"use client";

import { useState, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Building2,
  Users,
  UserX,
  CheckCircle2,
  Clock,
  AlertCircle,
  AlertTriangle,
  Unlock,
  FileText,
  Scale,
  RefreshCw,
  BarChart3,
  ArrowUpRight,
  Search,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import Loading01 from "@/features/template/component/Loading/Loading01";

import {
  useGetFederalProductionDashboardQuery,
  useGetProductionItemsQuery,
  useGetCompanyPlansQuery,
  type PeriodCellStatus,
} from "@/redux/api/productionApi";
import { useGetCompaniesQuery } from "@/redux/api/companyApi";
import { useGetLicenseTypesQuery } from "@/redux/api/licenseApi";

export const MATRIX_STATUS_META: Record<
  PeriodCellStatus,
  { label: string; short: string; badgeClass: string; cellClass: string }
> = {
  approved: {
    label: "Approved",
    short: "✓",
    badgeClass:
      "bg-teal-600/15 text-teal-800 dark:text-teal-300 border-teal-500/40",
    cellClass:
      "bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950 border-teal-700 dark:border-teal-400",
  },
  waiting_review: {
    label: "Waiting review",
    short: "⏳",
    badgeClass:
      "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40",
    cellClass:
      "bg-amber-500 text-slate-950 dark:bg-amber-400 dark:text-slate-950 border-amber-600",
  },
  not_reported: {
    label: "Not reported",
    short: "!",
    badgeClass:
      "bg-red-600/15 text-red-800 dark:text-red-300 border-red-500/40",
    cellClass:
      "bg-red-600 text-white dark:bg-red-500 dark:text-white border-red-700",
  },
  rejected: {
    label: "Rejected",
    short: "✕",
    badgeClass:
      "bg-rose-600/15 text-rose-800 dark:text-rose-300 border-rose-500/40",
    cellClass:
      "bg-rose-700 text-white dark:bg-rose-600 dark:text-white border-rose-800",
  },
  reopened: {
    label: "Reopened",
    short: "↻",
    badgeClass:
      "bg-blue-600/15 text-blue-800 dark:text-blue-300 border-blue-500/40",
    cellClass:
      "bg-blue-600 text-white dark:bg-blue-500 dark:text-white border-blue-700",
  },
  open: {
    label: "Open",
    short: "○",
    badgeClass:
      "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600",
    cellClass:
      "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600",
  },
  exploration_sent: {
    label: "Document sent",
    short: "📄",
    badgeClass:
      "bg-purple-600/15 text-purple-800 dark:text-purple-300 border-purple-500/40",
    cellClass:
      "bg-purple-600 text-white dark:bg-purple-500 dark:text-white border-purple-700",
  },
  exploration_missing: {
    label: "Document missing",
    short: "×",
    badgeClass:
      "bg-red-200/70 text-red-900 dark:bg-red-900/50 dark:text-red-200 border-red-300 dark:border-red-700",
    cellClass:
      "bg-red-200 text-red-900 dark:bg-red-900/60 dark:text-red-100 border-red-300 dark:border-red-700",
  },
  not_due: {
    label: "Not due",
    short: "·",
    badgeClass:
      "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700",
    cellClass:
      "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700",
  },
  no_target: {
    label: "No target",
    short: "—",
    badgeClass:
      "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700",
    cellClass:
      "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700",
  },
};

type GridRow = {
  assignment_id: string | null;
  company_id: string;
  company_name: string;
  license_id: string | null;
  license_number: string;
  license_type: string;
  reporting_mode: "production" | "document_only" | "unassigned";
  item_name: string;
  unit: string;
  has_user: boolean;
  company_month_status?: "reported" | "partially_reported" | "not_reported" | "not_assigned";
  cells: Array<{ period_start: string; status: PeriodCellStatus }>;
};

export function FederalProductionDashboardView() {
  const router = useRouter();
  const [selectedPlanId, setSelectedPlanId] = useState<string>("all");
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>("all");
  const [selectedLicenseTypeId, setSelectedLicenseTypeId] = useState<string>("all");
  const [selectedRegion, setSelectedRegion] = useState<string>("all");
  const [selectedItemId, setSelectedItemId] = useState<string>("all");
  const [selectedPeriodStart, setSelectedPeriodStart] = useState<string>("");
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const { data: plans = [] } = useGetCompanyPlansQuery();
  const { data: companies = [] } = useGetCompaniesQuery();
  const { data: licenseTypes = [] } = useGetLicenseTypesQuery();
  const { data: items = [] } = useGetProductionItemsQuery();

  const effectivePlanId =
    selectedPlanId === "all" && plans.length > 0 ? plans[0].plan_id : selectedPlanId;

  const queryParams = useMemo(() => {
    const p: Record<string, string> = {};
    if (effectivePlanId && effectivePlanId !== "all") p.plan_id = effectivePlanId;
    if (selectedCompanyId !== "all") p.company_id = selectedCompanyId;
    if (selectedLicenseTypeId !== "all") p.license_type_id = selectedLicenseTypeId;
    if (selectedRegion !== "all") p.region = selectedRegion;
    if (selectedItemId !== "all") p.production_item_id = selectedItemId;
    if (selectedPeriodStart) p.period_start = selectedPeriodStart;
    return p;
  }, [
    effectivePlanId,
    selectedCompanyId,
    selectedLicenseTypeId,
    selectedRegion,
    selectedItemId,
    selectedPeriodStart,
  ]);

  const {
    data: dashboard,
    isLoading,
    isFetching,
    refetch,
  } = useGetFederalProductionDashboardQuery(queryParams);

  const overview = dashboard?.reporting_overview;
  const periods = overview?.periods || [];
  const activePeriodStart = selectedPeriodStart || overview?.selected_period_start || "";
  const activePeriod = periods.find((p) => p.start_date === activePeriodStart);

  const regionOptions = useMemo(() => {
    const set = new Set<string>();
    for (const a of dashboard?.assignments || []) {
      const reg = (a as any).license?.region;
      if (reg && reg !== "—") set.add(reg);
    }
    return Array.from(set).sort();
  }, [dashboard?.assignments]);

  const buildReportsUrl = useCallback(
    (extra: Record<string, string | undefined>) => {
      const params = new URLSearchParams();
      params.set("tab", "matrix");
      const planIdToUse =
        overview?.plan?.plan_id || (effectivePlanId !== "all" ? effectivePlanId : "");
      if (planIdToUse) params.set("plan", planIdToUse);
      if (selectedCompanyId !== "all") params.set("company", selectedCompanyId);
      if (selectedRegion !== "all") params.set("region", selectedRegion);
      if (selectedLicenseTypeId !== "all") params.set("license_type_id", selectedLicenseTypeId);
      for (const [k, v] of Object.entries(extra)) {
        if (v) params.set(k, v);
      }
      return `/admin/production/reports?${params.toString()}`;
    },
    [overview?.plan?.plan_id, effectivePlanId, selectedCompanyId, selectedRegion, selectedLicenseTypeId]
  );

  const statusGrid = overview?.status_grid || [];
  const unassignedCompanies = overview?.unassigned_companies || [];

  const combinedRows: GridRow[] = useMemo(() => {
    const assigned: GridRow[] = statusGrid.map((r) => ({
      ...r,
      reporting_mode: r.reporting_mode,
      company_month_status: r.company_month_status || "not_reported",
    }));
    const unassigned: GridRow[] = unassignedCompanies.map((u) => ({
      assignment_id: null,
      company_id: u.company_id,
      company_name: u.company_name,
      license_id: null,
      license_number: "—",
      license_type: "Not Assigned",
      reporting_mode: "unassigned",
      item_name: "No production item assigned",
      unit: "—",
      has_user: u.has_user,
      company_month_status: "not_assigned",
      cells: [],
    }));
    return [...assigned, ...unassigned];
  }, [statusGrid, unassignedCompanies]);

  const filteredGridRows = useMemo(() => {
    return combinedRows.filter((row) => {
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = `${row.company_name} ${row.item_name} ${row.license_number}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (selectedStatusFilter === "all") {
        // By default show assigned/exploration rows, or unassigned if searched/company-filtered
        return row.reporting_mode !== "unassigned" || Boolean(searchQuery.trim()) || selectedCompanyId !== "all";
      }
      if (selectedStatusFilter === "not_assigned") {
        return row.reporting_mode === "unassigned";
      }
      if (row.reporting_mode === "unassigned") {
        return false;
      }

      if (
        selectedStatusFilter === "company_reported" ||
        selectedStatusFilter === "company_partially_reported" ||
        selectedStatusFilter === "company_not_reported"
      ) {
        const target = selectedStatusFilter.replace("company_", "");
        return row.company_month_status === target;
      }

      const cell = activePeriodStart
        ? row.cells.find((c) => c.period_start === activePeriodStart)
        : row.cells[0];
      const st = cell?.status || "not_due";

      if (selectedStatusFilter === "reported") {
        return st === "approved" || st === "waiting_review" || st === "exploration_sent";
      }
      if (selectedStatusFilter === "not_reported_any") {
        return st !== "approved" && st !== "waiting_review" && st !== "exploration_sent";
      }
      return st === selectedStatusFilter;
    });
  }, [combinedRows, searchQuery, selectedStatusFilter, activePeriodStart, selectedCompanyId]);

  const companyCardSummary = useMemo(() => {
    const companyReportedMap = new Map<string, boolean>();
    for (const row of statusGrid) {
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = `${row.company_name} ${row.item_name} ${row.license_number}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      const cell = activePeriodStart
        ? row.cells.find((c) => c.period_start === activePeriodStart)
        : row.cells[0];
      const isReported =
        cell?.status === "approved" ||
        cell?.status === "waiting_review" ||
        cell?.status === "exploration_sent";
      const prev = companyReportedMap.get(row.company_id) || false;
      companyReportedMap.set(row.company_id, prev || isReported);
    }
    let reported = 0;
    let notReported = 0;
    for (const hasRep of companyReportedMap.values()) {
      if (hasRep) reported += 1;
      else notReported += 1;
    }
    const filteredUnassigned = unassignedCompanies.filter((u) => {
      if (!searchQuery.trim()) return true;
      return u.company_name.toLowerCase().includes(searchQuery.trim().toLowerCase());
    }).length;
    return {
      reported,
      notReported,
      notAssigned: filteredUnassigned,
      total: reported + notReported + filteredUnassigned,
    };
  }, [statusGrid, unassignedCompanies, activePeriodStart, searchQuery]);

  const gridColumns: ColumnDef<GridRow>[] = useMemo(() => {
    const baseCols: ColumnDef<GridRow>[] = [
      {
        accessorKey: "company_name",
        header: "Company · Product · License",
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="min-w-[230px]">
              <div className="font-semibold text-foreground truncate max-w-[240px]">
                {r.company_name}
              </div>
              <div className="text-[11px] text-muted-foreground flex flex-wrap items-center gap-1.5 mt-0.5">
                <span>{r.item_name}</span>
                {r.license_number !== "—" && (
                  <>
                    <span>·</span>
                    <span className="font-mono">{r.license_number}</span>
                  </>
                )}
                {r.reporting_mode === "document_only" && (
                  <Badge
                    variant="outline"
                    className="bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/30 text-[10px] py-0 px-1.5"
                  >
                    Exploration · document only
                  </Badge>
                )}
                {r.reporting_mode === "unassigned" && (
                  <Badge
                    variant="outline"
                    className="bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-400/40 text-[10px] py-0 px-1.5"
                  >
                    Not Assigned / Not Started
                  </Badge>
                )}
              </div>
            </div>
          );
        },
      },
    ];

    for (const p of periods) {
      baseCols.push({
        id: `period_${p.start_date}`,
        header: () => <div className="text-center whitespace-nowrap">{p.label}</div>,
        enableSorting: false,
        cell: ({ row }) => {
          const r = row.original;
          if (r.reporting_mode === "unassigned") {
            return <div className="text-center text-muted-foreground text-[11px]">—</div>;
          }
          const cell = r.cells.find((c) => c.period_start === p.start_date);
          if (!cell) return <div className="text-center text-muted-foreground">—</div>;
          const meta = MATRIX_STATUS_META[cell.status] || MATRIX_STATUS_META.not_due;
          return (
            <div className="text-center">
              <button
                type="button"
                onClick={() =>
                  router.push(
                    buildReportsUrl({
                      period: cell.period_start,
                      q: r.license_number !== "—" ? r.license_number : r.company_name,
                    })
                  )
                }
                aria-label={`${r.company_name}, ${p.label}: ${meta.label}`}
                title={`${p.label}: ${meta.label}`}
                className={`inline-flex items-center justify-center w-7 h-7 rounded border text-[11px] font-bold transition-transform hover:scale-105 ${meta.cellClass}`}
              >
                {meta.short}
              </button>
            </div>
          );
        },
      });
    }

    return baseCols;
  }, [periods, buildReportsUrl, router]);

  if (isLoading && !dashboard) {
    return <Loading01 />;
  }

  const accounts = overview?.accounts || {
    companies_total: 0,
    with_users: 0,
    without_users: 0,
    not_assigned: 0,
  };
  const month = overview?.month || {
    production_assignments: 0,
    reported: 0,
    approved: 0,
    waiting_review: 0,
    rejected: 0,
    not_reported: 0,
    reopened: 0,
    open: 0,
    no_target: 0,
    exploration_licenses: 0,
    exploration_sent: 0,
    exploration_missing: 0,
  };
  const monthByCompany = overview?.month_by_company || {
    total_assigned_companies: 0,
    reported: 0,
    partially_reported: 0,
    not_reported: 0,
    not_assigned: 0,
  };
  const byMonth = overview?.by_month || [];
  const totalsByUnit = overview?.totals_by_unit || [];

  const hasAnyFilter =
    selectedCompanyId !== "all" ||
    selectedLicenseTypeId !== "all" ||
    selectedRegion !== "all" ||
    selectedItemId !== "all" ||
    selectedStatusFilter !== "all" ||
    Boolean(searchQuery.trim());

  return (
    <div className="space-y-6">
      {/* Unified Top Dashboard Filter Header */}
      <div className="rounded-xl border bg-card p-5 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-foreground flex items-center gap-2">
              <LayoutDashboard className="h-5 w-5 text-primary" />
              Company Production Dashboard
            </h1>
            <p className="text-xs text-muted-foreground">
              {overview?.plan
                ? `${overview.plan.title} (${overview.plan.calendar_system}: ${overview.plan.start_date} → ${overview.plan.end_date})`
                : "Ethiopian calendar monthly monitoring across licensed mining, processing, and exploration companies."}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {hasAnyFilter && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-9 text-xs"
                onClick={() => {
                  setSelectedCompanyId("all");
                  setSelectedLicenseTypeId("all");
                  setSelectedRegion("all");
                  setSelectedItemId("all");
                  setSelectedStatusFilter("all");
                  setSearchQuery("");
                }}
              >
                Clear Filters
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
              className="h-9 gap-1.5 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>
        </div>

        {/* Unified Filter Bar (controls cards, charts, and the status grid table) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2.5 pt-2 border-t">
          <div className="xl:col-span-1">
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              Search
            </label>
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
              <Input
                placeholder="Company, product, license..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-9 pl-8 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              Annual Plan
            </label>
            <select
              aria-label="Annual Reporting Plan"
              value={effectivePlanId}
              onChange={(e) => {
                setSelectedPlanId(e.target.value);
                setSelectedPeriodStart("");
              }}
              className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs font-medium"
            >
              {plans.map((p: any) => (
                <option key={p.plan_id} value={p.plan_id}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              Company
            </label>
            <select
              aria-label="Company"
              value={selectedCompanyId}
              onChange={(e) => setSelectedCompanyId(e.target.value)}
              className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="all">All Companies ({companies.length})</option>
              {companies.map((c: any) => (
                <option key={c.company_id} value={c.company_id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              License Type
            </label>
            <select
              aria-label="License Type"
              value={selectedLicenseTypeId}
              onChange={(e) => setSelectedLicenseTypeId(e.target.value)}
              className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="all">All License Types</option>
              {licenseTypes.map((lt: any) => (
                <option key={lt.license_type_id} value={lt.license_type_id}>
                  {lt.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              Region
            </label>
            <select
              aria-label="Region"
              value={selectedRegion}
              onChange={(e) => setSelectedRegion(e.target.value)}
              className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="all">All Regions</option>
              {regionOptions.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              Product
            </label>
            <select
              aria-label="Production Item"
              value={selectedItemId}
              onChange={(e) => setSelectedItemId(e.target.value)}
              className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="all">All Products</option>
              {items.map((it: any) => (
                <option key={it.production_item_id} value={it.production_item_id}>
                  {it.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              Status
            </label>
            <select
              aria-label="Reporting Status"
              value={selectedStatusFilter}
              onChange={(e) => setSelectedStatusFilter(e.target.value)}
              className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="company_reported">Reported (Companies)</option>
              <option value="company_partially_reported">Partially Reported (Companies)</option>
              <option value="company_not_reported">Not Reported (Companies)</option>
              <option value="not_assigned">Not Assigned / Not Started</option>
              <option value="approved">Approved</option>
              <option value="waiting_review">Waiting review</option>
              <option value="not_reported">Not reported (Item)</option>
              <option value="reopened">Reopened</option>
              <option value="open">Open</option>
              <option value="rejected">Rejected</option>
              <option value="exploration_sent">Document sent</option>
              <option value="exploration_missing">Document missing</option>
              <option value="no_target">No target</option>
              <option value="not_due">Not due</option>
            </select>
          </div>
        </div>

        {/* EC Month Chips */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t">
          <span className="text-[11px] font-semibold text-muted-foreground mr-1">
            EC Month:
          </span>
          {periods.map((p) => {
            const isSelected = p.start_date === activePeriodStart;
            const isDisabled = p.state === "not_due";
            return (
              <button
                key={p.start_date}
                type="button"
                disabled={isDisabled}
                onClick={() => setSelectedPeriodStart(p.start_date)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                  isSelected
                    ? "bg-primary text-primary-foreground border-primary shadow-sm"
                    : isDisabled
                    ? "bg-muted/50 text-muted-foreground/50 border-border cursor-not-allowed"
                    : "bg-background text-foreground border-border hover:bg-muted"
                }`}
              >
                {p.label}
                {p.state === "open" ? " (open)" : ""}
              </button>
            );
          })}
        </div>
      </div>

      {/* Top Account & Company Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => router.push(buildReportsUrl({}))}
          className="text-left rounded-xl border bg-card p-4 hover:border-primary/60 hover:shadow-md transition-all group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <Building2 className="h-4 w-4 text-primary" />
              All companies
            </span>
            <ArrowUpRight className="h-4 w-4 text-muted-foreground group-hover:text-primary" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono">{accounts.companies_total}</div>
          <div className="text-[11px] text-muted-foreground mt-1">
            Total registered active companies
          </div>
        </button>

        <button
          type="button"
          onClick={() => router.push(buildReportsUrl({ users: "with" }))}
          className="text-left rounded-xl border bg-card p-4 hover:border-emerald-500/60 hover:shadow-md transition-all group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <Users className="h-4 w-4 text-emerald-600" />
              With user accounts
            </span>
            <ArrowUpRight className="h-4 w-4 text-muted-foreground group-hover:text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono text-emerald-700 dark:text-emerald-400">
            {accounts.with_users}
          </div>
          <div className="text-[11px] text-muted-foreground mt-1">
            Companies with active portal users
          </div>
        </button>

        <button
          type="button"
          onClick={() => router.push(buildReportsUrl({ users: "without" }))}
          className="text-left rounded-xl border bg-card p-4 hover:border-red-500/60 hover:shadow-md transition-all group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <UserX className="h-4 w-4 text-red-600" />
              Without user accounts
            </span>
            <ArrowUpRight className="h-4 w-4 text-muted-foreground group-hover:text-red-600" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono text-red-600 dark:text-red-400">
            {accounts.without_users}
          </div>
          <div className="text-[11px] text-muted-foreground mt-1">
            Require company user onboarding
          </div>
        </button>

        <div className="rounded-xl border bg-card p-4 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              Companies ({activePeriod?.label || "Period"})
            </span>
            <span className="text-[11px] font-mono text-muted-foreground">
              {companyCardSummary.total} total
            </span>
          </div>

          <div className="mt-2 grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() =>
                setSelectedStatusFilter((prev) =>
                  prev === "reported" ? "all" : "reported"
                )
              }
              className={`rounded-lg border px-2 py-1.5 text-left transition-colors ${
                selectedStatusFilter === "reported"
                  ? "border-emerald-500 bg-emerald-500/15"
                  : "border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/15"
              }`}
            >
              <div className="text-[9px] font-semibold uppercase text-emerald-700 dark:text-emerald-300 truncate">
                Reported
              </div>
              <div className="text-lg font-bold font-mono text-emerald-600 dark:text-emerald-400">
                {companyCardSummary.reported}
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                setSelectedStatusFilter((prev) =>
                  prev === "not_reported_any" ? "all" : "not_reported_any"
                )
              }
              className={`rounded-lg border px-2 py-1.5 text-left transition-colors ${
                selectedStatusFilter === "not_reported_any"
                  ? "border-red-500 bg-red-500/15"
                  : "border-red-500/30 bg-red-500/10 hover:bg-red-500/15"
              }`}
            >
              <div className="text-[9px] font-semibold uppercase text-red-700 dark:text-red-300 truncate">
                Not Rep.
              </div>
              <div className="text-lg font-bold font-mono text-red-600 dark:text-red-400">
                {companyCardSummary.notReported}
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                setSelectedStatusFilter((prev) =>
                  prev === "not_assigned" ? "all" : "not_assigned"
                )
              }
              className={`rounded-lg border px-2 py-1.5 text-left transition-colors ${
                selectedStatusFilter === "not_assigned"
                  ? "border-slate-500 bg-slate-500/15"
                  : "border-slate-400/40 bg-muted/50 hover:bg-muted"
              }`}
            >
              <div className="text-[9px] font-semibold uppercase text-muted-foreground truncate">
                Not Assigned
              </div>
              <div className="text-lg font-bold font-mono text-foreground">
                {companyCardSummary.notAssigned}
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* Monthly Reporting — Selected Month (Per Company + Action Breakdown) */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-foreground">
            Monthly Reporting — {activePeriod?.label || "Selected Month"}
            {activePeriod?.state === "open" ? " (open)" : ""}
          </h2>
          <span className="text-xs text-muted-foreground">
            {monthByCompany.total_assigned_companies} assigned companies ·{" "}
            {month.production_assignments} production assignments · {month.exploration_licenses} exploration licenses
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <button
            type="button"
            onClick={() =>
              setSelectedStatusFilter((prev) =>
                prev === "company_reported" ? "all" : "company_reported"
              )
            }
            className={`text-left rounded-xl border bg-card p-4 hover:border-teal-500/60 hover:shadow-md transition-all group ${
              selectedStatusFilter === "company_reported" ? "ring-2 ring-teal-500" : ""
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-teal-600" />
                Reported
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground group-hover:text-teal-600" />
            </div>
            <div className="mt-2 text-2xl font-bold font-mono text-teal-700 dark:text-teal-400">
              {monthByCompany.reported}
            </div>
            <div className="text-[11px] text-muted-foreground mt-1">
              Companies fully reported
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              setSelectedStatusFilter((prev) =>
                prev === "company_partially_reported" ? "all" : "company_partially_reported"
              )
            }
            className={`text-left rounded-xl border bg-card p-4 hover:border-amber-500/60 hover:shadow-md transition-all group ${
              selectedStatusFilter === "company_partially_reported" ? "ring-2 ring-amber-500" : ""
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                Partially reported
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground group-hover:text-amber-600" />
            </div>
            <div className="mt-2 text-2xl font-bold font-mono text-amber-700 dark:text-amber-400">
              {monthByCompany.partially_reported}
            </div>
            <div className="text-[11px] text-muted-foreground mt-1">
              Companies with some items pending
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              setSelectedStatusFilter((prev) =>
                prev === "company_not_reported" ? "all" : "company_not_reported"
              )
            }
            className={`text-left rounded-xl border bg-card p-4 hover:border-red-500/60 hover:shadow-md transition-all group ${
              selectedStatusFilter === "company_not_reported" ? "ring-2 ring-red-500" : ""
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <AlertCircle className="h-4 w-4 text-red-600" />
                Not reported
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground group-hover:text-red-600" />
            </div>
            <div className="mt-2 text-2xl font-bold font-mono text-red-600 dark:text-red-400">
              {monthByCompany.not_reported}
            </div>
            <div className="text-[11px] text-muted-foreground mt-1">
              Companies with 0 items reported
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              router.push(buildReportsUrl({ period: activePeriodStart, status: "waiting_review" }))
            }
            className="text-left rounded-xl border bg-card p-4 hover:border-amber-500/60 hover:shadow-md transition-all group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-amber-600" />
                Waiting my review
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground group-hover:text-amber-600" />
            </div>
            <div className="mt-2 text-2xl font-bold font-mono text-amber-700 dark:text-amber-400">
              {month.waiting_review}
            </div>
            <div className="text-[11px] text-muted-foreground mt-1">
              Item reports awaiting approval
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              router.push(buildReportsUrl({ period: activePeriodStart, status: "reopened" }))
            }
            className="text-left rounded-xl border bg-card p-4 hover:border-blue-500/60 hover:shadow-md transition-all group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <Unlock className="h-4 w-4 text-blue-600" />
                Reopened
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground group-hover:text-blue-600" />
            </div>
            <div className="mt-2 text-2xl font-bold font-mono text-blue-600 dark:text-blue-400">
              {month.reopened}
            </div>
            <div className="text-[11px] text-muted-foreground mt-1">
              Back-reporting window unlocked
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              router.push(buildReportsUrl({ type: "document_only", period: activePeriodStart }))
            }
            className="text-left rounded-xl border bg-card p-4 hover:border-purple-500/60 hover:shadow-md transition-all group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <FileText className="h-4 w-4 text-purple-600" />
                Exploration docs
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground group-hover:text-purple-600" />
            </div>
            <div className="mt-2 text-2xl font-bold font-mono text-purple-700 dark:text-purple-400">
              {month.exploration_sent} / {month.exploration_licenses}
            </div>
            <div className="text-[11px] text-muted-foreground mt-1">
              {month.exploration_missing} missing document(s)
            </div>
          </button>
        </div>
      </div>

      {/* Bar Chart: Companies reported per month */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-primary" />
            Companies reported per month
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-6 sm:grid-cols-12 gap-2 items-end h-44 pt-4">
            {byMonth.map((m) => {
              const pct = m.due > 0 ? Math.round((m.reported / m.due) * 100) : 0;
              const isSelected = m.period_start === activePeriodStart;
              const isFuture = m.due === 0;
              return (
                <button
                  key={m.period_start}
                  type="button"
                  disabled={isFuture}
                  onClick={() => setSelectedPeriodStart(m.period_start)}
                  aria-label={`${m.label}: ${pct}% (${m.reported} of ${m.due})`}
                  className={`flex flex-col items-center justify-end h-full gap-1.5 group ${
                    isFuture ? "opacity-40 cursor-not-allowed" : "cursor-pointer"
                  }`}
                >
                  <span className="text-[10px] font-mono font-semibold text-muted-foreground">
                    {isFuture ? "—" : `${pct}%`}
                  </span>
                  <div className="w-full max-w-[32px] h-28 rounded-t-md bg-muted flex items-end overflow-hidden border border-border">
                    <div
                      className={`w-full transition-all rounded-t-sm ${
                        isSelected
                          ? "bg-primary"
                          : "bg-teal-600/80 dark:bg-teal-500/80 group-hover:bg-primary/80"
                      }`}
                      style={{ height: `${Math.max(pct, isFuture ? 0 : 4)}%` }}
                    />
                  </div>
                  <span
                    className={`text-[10px] truncate max-w-full ${
                      isSelected ? "font-bold text-primary" : "text-muted-foreground"
                    }`}
                  >
                    {m.label}
                  </span>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* National Production by Unit */}
      <div className="space-y-2">
        <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
          <Scale className="h-4 w-4 text-primary" />
          National production by unit (approved to date)
        </h2>
        {totalsByUnit.length === 0 ? (
          <Card>
            <CardContent className="py-6 text-center text-xs text-muted-foreground">
              No unit production data available for the selected filters.
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {totalsByUnit.map((u) => (
              <button
                key={u.unit}
                type="button"
                onClick={() => router.push(buildReportsUrl({ unit: u.unit }))}
                className="text-left rounded-xl border bg-card p-4 hover:border-primary/60 hover:shadow-md transition-all group"
              >
                <div className="flex items-center justify-between">
                  <Badge variant="outline" className="font-mono text-xs">
                    {u.unit}
                  </Badge>
                  <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground group-hover:text-primary" />
                </div>
                <div className="mt-2 text-xl font-bold font-mono text-foreground">
                  {u.approved_to_date.toLocaleString()}{" "}
                  <span className="text-xs font-normal text-muted-foreground">{u.unit}</span>
                </div>
                <div className="text-[11px] text-muted-foreground mt-1 flex items-center justify-between">
                  <span>Target to date: {u.target_to_date.toLocaleString()}</span>
                  <span className="font-mono font-semibold text-foreground">
                    {u.pace_percent !== null ? `${u.pace_percent}%` : "N/A"}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Monthly Reporting Status Grid (follows top dashboard filters) */}
      <TableLayout
        title="Monthly reporting status grid"
        description={`Showing ${filteredGridRows.length} matching rows. Controlled by the top dashboard filters and selected EC month.`}
        actions={[
          {
            label: "Open Full Matrix",
            variant: "outline",
            onClick: () => router.push(buildReportsUrl({})),
          },
        ]}
      >
        <DataTable
          columns={gridColumns}
          data={filteredGridRows}
          isLoading={isFetching && !statusGrid.length}
          onRetry={refetch}
          defaultPageSize={10}
          resetKey={`${selectedCompanyId}-${selectedLicenseTypeId}-${selectedRegion}-${selectedItemId}-${selectedStatusFilter}-${searchQuery}-${effectivePlanId}-${activePeriodStart}`}
        />
      </TableLayout>
    </div>
  );
}

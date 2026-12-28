"use client";

import { useState, useMemo } from "react";
import {
  ClipboardCheck,
  Building2,
  Scale,
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  Filter,
  RefreshCw,
  Search,
  Eye,
  Calendar,
  MessageSquare,
  Sparkles,
  FileText,
  Lock,
  Unlock,
  Download,
  BarChart3,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import { ColumnDef } from "@tanstack/react-table";
import Loading01 from "@/features/template/component/Loading/Loading01";
import { actionFeedback } from "@/components/action-feedback";
import { getSession } from "next-auth/react";

import {
  useGetReportsQuery,
  useReviewReportMutation,
  useUnlockReportMutation,
  useGetMonthlyReportOverviewQuery,
  useGetCompanyPlansQuery,
  useGetProductionItemsQuery,
} from "@/redux/api/productionApi";
import { useGetCompaniesQuery } from "@/redux/api/companyApi";
import { useGetLicenseTypesQuery } from "@/redux/api/licenseApi";
import type { CompanyProductionReport } from "@/redux/types/production";
import { FederalDocumentReportsTab } from "./FederalDocumentReportsTab";
import { NationalEvidenceList } from "@/components/common/NationalEvidenceList";

export function FederalProductionReportsView() {
  const [activeTab, setActiveTab] = useState<"production" | "monthly_overview" | "documents">("production");
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>("all");
  const [selectedLicenseTypeId, setSelectedLicenseTypeId] = useState<string>("all");
  const [selectedItemId, setSelectedItemId] = useState<string>("all");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [selectedPlanId, setSelectedPlanId] = useState<string>("all");
  const [approvedPlanOnly, setApprovedPlanOnly] = useState<boolean>(false);
  const [includeUsersInExport, setIncludeUsersInExport] = useState<boolean>(true);
  const [selectedMonth, setSelectedMonth] = useState<string>("");
  const [selectedYear, setSelectedYear] = useState<string>("");
  const [exportScope, setExportScope] = useState<"monthly" | "annual">("monthly");
  const [isExporting, setIsExporting] = useState(false);
  const [isExportingList, setIsExportingList] = useState(false);
  const [includeUsersInListExport, setIncludeUsersInListExport] = useState<boolean>(true);
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState<number>(1);
  const [limit, setLimit] = useState<number>(10);

  // Review Modal State
  const [activeReport, setActiveReport] = useState<CompanyProductionReport | null>(null);
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [reviewAction, setReviewAction] = useState<"approved" | "rejected">("approved");
  const [reviewComments, setReviewComments] = useState("");
  const [reviewError, setReviewError] = useState("");
  const [unlockModalReport, setUnlockModalReport] = useState<CompanyProductionReport | null>(null);
  const [unlockReasonDraft, setUnlockReasonDraft] = useState("Reopened by administrator for company revision");

  const queryParams = useMemo(() => {
    const p: any = { page, limit };
    if (selectedCompanyId !== "all") p.company_id = selectedCompanyId;
    if (selectedLicenseTypeId !== "all") p.license_type_id = selectedLicenseTypeId;
    if (selectedItemId !== "all") p.production_item_id = selectedItemId;
    if (selectedStatus !== "all") p.status = selectedStatus;
    if (approvedPlanOnly) p.approved_plan_only = "true";
    if (startDate) p.start_date = startDate;
    if (endDate) p.end_date = endDate;
    return p;
  }, [selectedCompanyId, selectedLicenseTypeId, selectedItemId, selectedStatus, approvedPlanOnly, startDate, endDate, page, limit]);

  const { data: reportsData, isLoading, isFetching, refetch } = useGetReportsQuery(queryParams);
  const { data: companies = [] } = useGetCompaniesQuery();
  const { data: licenseTypes = [] } = useGetLicenseTypesQuery();
  const { data: items = [] } = useGetProductionItemsQuery();
  const { data: plans = [] } = useGetCompanyPlansQuery();
  const [reviewReport, { isLoading: isReviewing }] = useReviewReportMutation();
  const [unlockReport, { isLoading: isUnlocking }] = useUnlockReportMutation();

  const overviewParams = useMemo(() => {
    const p: any = { scope: exportScope };
    if (selectedCompanyId !== "all") p.company_id = selectedCompanyId;
    if (selectedLicenseTypeId !== "all") p.license_type_id = selectedLicenseTypeId;
    if (selectedItemId !== "all") p.production_item_id = selectedItemId;
    if (selectedStatus !== "all") p.status = selectedStatus;
    if (selectedPlanId !== "all") p.plan_id = selectedPlanId;
    if (approvedPlanOnly) p.approved_plan_only = "true";
    if (selectedMonth.trim()) p.month = selectedMonth.trim();
    if (selectedYear.trim()) p.year = selectedYear.trim();
    return p;
  }, [
    exportScope,
    selectedCompanyId,
    selectedLicenseTypeId,
    selectedItemId,
    selectedStatus,
    selectedPlanId,
    approvedPlanOnly,
    selectedMonth,
    selectedYear,
  ]);

  const {
    data: monthlyOverviewData,
    isFetching: isFetchingOverview,
    refetch: refetchOverview,
  } = useGetMonthlyReportOverviewQuery(overviewParams, {
    skip: activeTab !== "monthly_overview",
  });

  const handleConfirmUnlockReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlockModalReport) return;
    try {
      const updated = await unlockReport({
        id: unlockModalReport.report_id,
        reason: unlockReasonDraft.trim() || "Reopened by administrator for company revision",
      }).unwrap();
      actionFeedback.success("Report reopened. The company can now submit an update.");
      if (activeReport?.report_id === unlockModalReport.report_id) {
        setActiveReport(updated);
      }
      setUnlockModalReport(null);
      refetch();
      if (activeTab === "monthly_overview") refetchOverview();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to reopen report.");
    }
  };

  const handleExportExcel = async () => {
    try {
      setIsExporting(true);
      const session = await getSession();
      const token = (session as any)?.accessToken || localStorage.getItem("authToken") || "";
      const exportQuery = {
        ...overviewParams,
        include_users: includeUsersInExport ? "true" : "false",
      };
      const qs = new URLSearchParams(exportQuery).toString();
      const baseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";
      const res = await fetch(`${baseUrl}/production/company/reports/export?${qs}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        throw new Error(`Export failed (${res.status})`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `production-reports-${exportScope}-${new Date().toISOString().slice(0, 10)}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      actionFeedback.success("Production reports exported to Excel.");
    } catch (err: any) {
      actionFeedback.error(err?.message || "Failed to export production reports.");
    } finally {
      setIsExporting(false);
    }
  };

  // Export for the "Production Reports" tab only: same filters as its list (all pages) + search.
  const handleExportReportList = async () => {
    try {
      setIsExportingList(true);
      const session = await getSession();
      const token = (session as any)?.accessToken || localStorage.getItem("authToken") || "";
      const { page: _page, limit: _limit, ...filters } = queryParams;
      const exportQuery: Record<string, string> = {
        ...filters,
        include_users: includeUsersInListExport ? "true" : "false",
      };
      if (search.trim()) exportQuery.search = search.trim();
      const qs = new URLSearchParams(exportQuery).toString();
      const baseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";
      const res = await fetch(`${baseUrl}/production/company/reports/list/export?${qs}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        throw new Error(`Export failed (${res.status})`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `production-reports-list-${new Date().toISOString().slice(0, 10)}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      actionFeedback.success("Production reports exported to Excel.");
    } catch (err: any) {
      actionFeedback.error(err?.message || "Failed to export production reports.");
    } finally {
      setIsExportingList(false);
    }
  };

  const reports = reportsData?.reports || [];
  const totalReports = reportsData?.total || 0;
  const totalPages = reportsData?.totalPages || 1;

  const filteredReports = useMemo(() => {
    if (!search.trim()) return reports;
    const q = search.toLowerCase();
    return reports.filter((r) => {
      const cName = r.company?.name || "";
      const iName = r.productionItem?.name || "";
      const notes = r.notes || "";
      return (
        cName.toLowerCase().includes(q) ||
        iName.toLowerCase().includes(q) ||
        notes.toLowerCase().includes(q)
      );
    });
  }, [reports, search]);

  // Aggregate KPI stats across fetched dataset
  const kpis = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const r of reports) {
      if (r.status === "submitted") pending++;
      else if (r.status === "approved") approved++;
      else if (r.status === "rejected") rejected++;
    }
    return { pending, approved, rejected, total: totalReports };
  }, [reports, totalReports]);

  const handleOpenReview = (report: CompanyProductionReport, defaultAction: "approved" | "rejected" = "approved") => {
    setActiveReport(report);
    setReviewAction(defaultAction);
    setReviewComments(report.review_comments || "");
    setReviewError("");
    setIsReviewModalOpen(true);
  };

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeReport) return;

    try {
      setReviewError("");
      await reviewReport({
        id: activeReport.report_id,
        action: reviewAction,
        review_comments: reviewComments.trim() || undefined,
      }).unwrap();

      setIsReviewModalOpen(false);
      setActiveReport(null);
      refetch();
    } catch (err: any) {
      setReviewError(err?.data?.message || err?.message || "Failed to submit review action.");
    }
  };

  const columns: ColumnDef<CompanyProductionReport>[] = [
    {
      accessorKey: "report_date",
      header: "Report Date",
      cell: ({ row }) => (
        <span className="font-mono font-medium text-xs whitespace-nowrap">
          {row.original.report_date}
        </span>
      ),
    },
    {
      id: "company",
      header: "Company",
      accessorFn: (row) => row.company?.name || "",
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="font-semibold text-xs text-foreground">
            {row.original.company?.name || "Unknown Company"}
          </span>
          <span className="text-[10px] text-muted-foreground font-mono">
            {row.original.company?.code}
          </span>
        </div>
      ),
    },
    {
      id: "item",
      header: "Production Commodity",
      accessorFn: (row) => row.productionItem?.name || "",
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="font-medium text-xs text-foreground">
            {row.original.productionItem?.name || "Commodity"}
          </span>
          <span className="text-[10px] text-muted-foreground capitalize">
            {row.original.productionItem?.category}
          </span>
        </div>
      ),
    },
    {
      id: "quantity_reported",
      header: "Reported Volume",
      accessorFn: (row) => Number(row.quantity_reported ?? 0),
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="font-mono font-bold text-xs text-foreground">
            {Number(row.original.quantity_reported).toLocaleString()}{" "}
            {row.original.reportedUnit?.symbol || ""}
          </span>
          {row.original.normalized_quantity && (
            <span className="text-[10px] font-mono text-muted-foreground">
              {Number(row.original.normalized_quantity).toLocaleString()}{" "}
              {row.original.productionItem?.baseUnit?.symbol || "base"}
            </span>
          )}
        </div>
      ),
    },
    {
      accessorKey: "period_label",
      header: "Reporting Period",
      cell: ({ row }) => (
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-xs text-muted-foreground">
            {row.original.period_label || "Daily Record"}
          </span>
          {row.original.version_number && row.original.version_number > 1 && (
            <Badge variant="outline" className="text-[9px] font-mono border-amber-300 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-semibold px-1 py-0">
              v{row.original.version_number} Revision
            </Badge>
          )}
        </div>
      ),
    },
    {
      accessorKey: "status",
      header: "Audit Status",
      cell: ({ row }) => {
        const s = row.original.status;
        if (s === "approved") {
          return (
            <Badge className="text-[10px] font-semibold bg-emerald-600 text-white">
              Approved (Active / Used)
            </Badge>
          );
        }
        if (s === "superseded") {
          return (
            <Badge variant="destructive" className="text-[10px] font-semibold">
              Superseded (Not Used)
            </Badge>
          );
        }
        if (s === "rejected") {
          return (
            <Badge variant="destructive" className="text-[10px] font-semibold">
              Rejected
            </Badge>
          );
        }
        return (
          <Badge variant="secondary" className="capitalize text-[10px] font-semibold">
            {s === "submitted" ? "Pending Review" : s}
          </Badge>
        );
      },
    },
    {
      id: "notes",
      header: "Remarks & Observations",
      accessorFn: (row) => row.notes || "",
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground line-clamp-1 max-w-[200px]" title={row.original.notes || ""}>
          {row.original.notes || "—"}
        </span>
      ),
    },
    {
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => {
        const r = row.original;
        const isPending = r.status === "submitted";
        const isLocked = r.is_locked !== false;
        return (
          <div className="flex items-center justify-end gap-1.5">
            {isLocked && (
              <Button
                variant="outline"
                size="sm"
                disabled={isUnlocking}
                onClick={() => {
                  setUnlockModalReport(r);
                  setUnlockReasonDraft("Reopened by administrator for company revision");
                }}
                title="View details and reopen this submitted report"
                className="h-7 text-xs gap-1 border-amber-500/30 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10"
              >
                <Unlock className="w-3 h-3" />
                Reopen
              </Button>
            )}
            {isPending ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleOpenReview(r, "approved")}
                className="h-7 text-xs border-emerald-500/30 hover:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 gap-1"
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                Review
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleOpenReview(r, r.status === "rejected" ? "rejected" : "approved")}
                className="h-7 text-xs gap-1"
              >
                <Eye className="w-3.5 h-3.5" />
                Inspect
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  if (isLoading) {
    return <Loading01 />;
  }

  return (
    <div className="space-y-6">
      {/* Hero Header */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-teal-900 via-emerald-900 to-slate-900 p-6 text-white shadow-xl">
        <div className="relative z-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-white/20 p-2 backdrop-blur-sm">
                <ClipboardCheck className="h-6 w-6 text-white" />
              </span>
              <h1 className="text-2xl font-bold tracking-tight">
                National Production Reports Register
              </h1>
            </div>
            <p className="mt-1 text-sm text-teal-100">
              Audit, reconcile, and approve daily and scheduled mineral production logs submitted by mining companies.
            </p>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="border-white/30 text-white bg-white/10 hover:bg-white/20 backdrop-blur-sm flex items-center gap-2 shrink-0"
          >
            <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
            Refresh Data
          </Button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={activeTab === "production" ? "default" : "ghost"}
            onClick={() => setActiveTab("production")}
            className="text-xs gap-1.5"
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            Production Reports
          </Button>
          <Button
            type="button"
            size="sm"
            variant={activeTab === "monthly_overview" ? "default" : "ghost"}
            onClick={() => setActiveTab("monthly_overview")}
            className="text-xs gap-1.5"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Monthly Overview &amp; Export
          </Button>
          <Button
            type="button"
            size="sm"
            variant={activeTab === "documents" ? "default" : "ghost"}
            onClick={() => setActiveTab("documents")}
            className="text-xs gap-1.5"
          >
            <FileText className="h-3.5 w-3.5" />
            Document Reports
          </Button>
        </div>
      </div>

      {activeTab === "monthly_overview" ? (
        <div className="space-y-4">
          {/* Flexible Overview & Export Filters */}
          <div className="rounded-xl border bg-card p-4 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="text-[11px] font-medium text-muted-foreground block mb-1">Export / View Scope</label>
              <select
                value={exportScope}
                onChange={(e) => setExportScope(e.target.value as "monthly" | "annual")}
                className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
              >
                <option value="monthly">Monthly Breakdown</option>
                <option value="annual">Annual Summary</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-medium text-muted-foreground block mb-1">Company</label>
              <select
                value={selectedCompanyId}
                onChange={(e) => setSelectedCompanyId(e.target.value)}
                className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
              >
                <option value="all">All Companies</option>
                {companies.map((c: any) => (
                  <option key={c.company_id} value={c.company_id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-medium text-muted-foreground block mb-1">Annual Reporting Plan</label>
              <select
                value={selectedPlanId}
                onChange={(e) => setSelectedPlanId(e.target.value)}
                className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
              >
                <option value="all">All Plans</option>
                {plans.map((p: any) => (
                  <option key={p.plan_id} value={p.plan_id}>{p.title}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-medium text-muted-foreground block mb-1">Month Name Filter</label>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
              >
                <option value="">All Months</option>
                <optgroup label="Ethiopian Calendar Months">
                  <option value="Hamle">Hamle (ሐምሌ)</option>
                  <option value="Nehase">Nehase (ነሐሴ)</option>
                  <option value="Meskerem">Meskerem (መስከረም)</option>
                  <option value="Tikimt">Tikimt (ጥቅምት)</option>
                  <option value="Hidar">Hidar (ኅዳር)</option>
                  <option value="Tahsas">Tahsas (ታኅሣሥ)</option>
                  <option value="Tir">Tir (ጥር)</option>
                  <option value="Yekatit">Yekatit (የካቲት)</option>
                  <option value="Megabit">Megabit (መጋቢት)</option>
                  <option value="Miazia">Miazia (ሚያዝያ)</option>
                  <option value="Ginbot">Ginbot (ግንቦት)</option>
                  <option value="Sene">Sene (ሰኔ)</option>
                  <option value="Pagume">Pagume (ጳጉሜን)</option>
                </optgroup>
                <optgroup label="Gregorian Calendar Months">
                  <option value="Jan">January</option>
                  <option value="Feb">February</option>
                  <option value="Mar">March</option>
                  <option value="Apr">April</option>
                  <option value="May">May</option>
                  <option value="Jun">June</option>
                  <option value="Jul">July</option>
                  <option value="Aug">August</option>
                  <option value="Sep">September</option>
                  <option value="Oct">October</option>
                  <option value="Nov">November</option>
                  <option value="Dec">December</option>
                </optgroup>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-medium text-muted-foreground block mb-1">Year Filter</label>
              <Input
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                placeholder="e.g. 2019 or 2026"
                className="h-9 text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] font-medium text-muted-foreground block mb-1">License Type</label>
              <select
                value={selectedLicenseTypeId}
                onChange={(e) => setSelectedLicenseTypeId(e.target.value)}
                className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
              >
                <option value="all">All License Types</option>
                {licenseTypes.map((lt: any) => (
                  <option key={lt.license_type_id} value={lt.license_type_id}>{lt.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-medium text-muted-foreground block mb-1">Submission Status</label>
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
              >
                <option value="all">All Statuses</option>
                <option value="approved">Approved</option>
                <option value="submitted">Pending Review</option>
                <option value="rejected">Rejected</option>
                <option value="not_reported">Not Reported</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-medium text-muted-foreground block mb-1">Annual Plan Filter</label>
              <select
                value={approvedPlanOnly ? "approved" : "all"}
                onChange={(e) => {
                  setApprovedPlanOnly(e.target.value === "approved");
                  setPage(1);
                }}
                className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
              >
                <option value="all">All Companies &amp; Plans</option>
                <option value="approved">Approved Annual Plans Only</option>
              </select>
            </div>
            <div className="flex flex-col justify-end gap-2 lg:col-span-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-foreground cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeUsersInExport}
                    onChange={(e) => setIncludeUsersInExport(e.target.checked)}
                    className="h-4 w-4 rounded border-input accent-emerald-600"
                  />
                  <span>Include reporter details in Excel export (Full Name, Email, Phone Number)</span>
                </label>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleExportExcel}
                  disabled={isExporting}
                  className="h-9 px-4 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  {isExporting ? "Exporting..." : "Download Excel"}
                </Button>
              </div>
            </div>
          </div>

          {/* Monthly Overview Table */}
          <div className="rounded-xl border bg-card shadow-sm overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/40 text-muted-foreground uppercase text-[11px] border-b">
                <tr>
                  <th className="py-3 px-4">Company &amp; License</th>
                  <th className="py-3 px-4">Mineral / Item</th>
                  <th className="py-3 px-4">Period</th>
                  <th className="py-3 px-4 text-right">Target</th>
                  <th className="py-3 px-4 text-right">Actual</th>
                  <th className="py-3 px-4 text-right">Difference</th>
                  <th className="py-3 px-4 text-right">Perf %</th>
                  <th className="py-3 px-4">Attachments</th>
                  <th className="py-3 px-4">Status / Lock</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {isFetchingOverview ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-muted-foreground">
                      Loading monthly production overview...
                    </td>
                  </tr>
                ) : !(monthlyOverviewData?.rows?.length) ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-muted-foreground">
                      No records match the selected filters.
                    </td>
                  </tr>
                ) : (
                  monthlyOverviewData.rows.map((row) => (
                    <tr key={row.row_key} className="hover:bg-muted/20">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-foreground">{row.company_name}</div>
                        <div className="text-[11px] text-muted-foreground font-mono">
                          {row.license_number} ({row.license_type_name})
                        </div>
                      </td>
                      <td className="py-3 px-4 font-medium">{row.item_name}</td>
                      <td className="py-3 px-4 whitespace-nowrap">{row.period_label}</td>
                      <td className="py-3 px-4 text-right font-mono">
                        {row.target_quantity !== null ? `${Number(row.target_quantity).toLocaleString()} ${row.unit_symbol}` : "—"}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold">
                        {row.actual_reported !== null ? `${Number(row.actual_reported).toLocaleString()} ${row.unit_symbol}` : "—"}
                      </td>
                      <td className={`py-3 px-4 text-right font-mono ${row.variance !== null && row.variance < 0 ? "text-rose-600" : "text-emerald-600"}`}>
                        {row.variance !== null ? `${row.variance > 0 ? "+" : ""}${Number(row.variance).toLocaleString()}` : "—"}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold">
                        {row.performance_percent !== null ? `${row.performance_percent}%` : "—"}
                      </td>
                      <td className="py-3 px-4">
                        {row.evidence_attachments?.length > 0 ? (
                          <NationalEvidenceList attachments={row.evidence_attachments} compact />
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge variant={row.submission_status === "approved" ? "default" : row.submission_status === "rejected" ? "destructive" : "secondary"} className="text-[10px] capitalize">
                            {row.submission_status.replace("_", " ")}
                          </Badge>
                          {row.report_id && (
                            <Badge variant="outline" className="text-[10px] gap-1">
                              {row.is_locked ? <Lock className="h-2.5 w-2.5" /> : <Unlock className="h-2.5 w-2.5" />}
                              {row.is_locked ? "Locked" : "Unlocked"}
                            </Badge>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeTab === "documents" ? (
        <FederalDocumentReportsTab />
      ) : (
        <>
      {/* KPI Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Total Reports</span>
            <Building2 className="h-4 w-4 text-teal-600" />
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-foreground">
            {kpis.total.toLocaleString()}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Logged across all operations</p>
        </div>

        <div className="rounded-xl border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Pending Approval</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-amber-600">
            {kpis.pending.toLocaleString()}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Awaiting ministry inspection</p>
        </div>

        <div className="rounded-xl border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Approved</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-emerald-600">
            {kpis.approved.toLocaleString()}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Reconciled production logs</p>
        </div>

        <div className="rounded-xl border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Rejected / Revisions</span>
            <XCircle className="h-4 w-4 text-destructive" />
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-destructive">
            {kpis.rejected.toLocaleString()}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Flagged discrepancies</p>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="rounded-xl border bg-card p-4 shadow-sm space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
          <Filter className="h-3.5 w-3.5" />
          <span>Filter Submissions</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-6 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Company</label>
            <select
              value={selectedCompanyId}
              onChange={(e) => {
                setSelectedCompanyId(e.target.value);
                setPage(1);
              }}
              className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs focus:ring-2 focus:ring-teal-500"
            >
              <option value="all">All Companies</option>
              {companies.map((c) => (
                <option key={c.company_id} value={c.company_id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">License Type</label>
            <select
              value={selectedLicenseTypeId}
              onChange={(e) => {
                setSelectedLicenseTypeId(e.target.value);
                setPage(1);
              }}
              className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs focus:ring-2 focus:ring-teal-500"
            >
              <option value="all">All License Types</option>
              {licenseTypes.map((lt) => (
                <option key={lt.license_type_id} value={lt.license_type_id}>
                  {lt.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Production Item</label>
            <select
              value={selectedItemId}
              onChange={(e) => {
                setSelectedItemId(e.target.value);
                setPage(1);
              }}
              className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs focus:ring-2 focus:ring-teal-500"
            >
              <option value="all">All Items</option>
              {items.map((it) => (
                <option key={it.production_item_id} value={it.production_item_id}>
                  {it.name} ({it.code})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Audit Status</label>
            <select
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value);
                setPage(1);
              }}
              className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs focus:ring-2 focus:ring-teal-500"
            >
              <option value="all">All Statuses</option>
              <option value="submitted">Pending Review</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="draft">Draft</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Annual Plan</label>
            <select
              value={approvedPlanOnly ? "approved" : "all"}
              onChange={(e) => {
                setApprovedPlanOnly(e.target.value === "approved");
                setPage(1);
              }}
              className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs focus:ring-2 focus:ring-teal-500"
            >
              <option value="all">All Companies</option>
              <option value="approved">Approved Annual Plans Only</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">From Date</label>
            <Input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              className="h-9 text-xs"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">To Date</label>
            <Input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              className="h-9 text-xs"
            />
          </div>
        </div>

        <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-border/50">
          <div className="relative w-full sm:w-80">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Search company, item, or remarks..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9 text-xs w-full"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            {(selectedCompanyId !== "all" ||
              selectedItemId !== "all" ||
              selectedStatus !== "all" ||
              startDate ||
              endDate ||
              search) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSelectedCompanyId("all");
                  setSelectedItemId("all");
                  setSelectedStatus("all");
                  setStartDate("");
                  setEndDate("");
                  setSearch("");
                  setPage(1);
                }}
                className="h-8 text-xs text-muted-foreground"
              >
                Clear Filters
              </Button>
            )}
            <label className="inline-flex items-center gap-2 text-xs text-foreground cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeUsersInListExport}
                onChange={(e) => setIncludeUsersInListExport(e.target.checked)}
                className="h-4 w-4 rounded border-input accent-emerald-600"
              />
              <span>Include reporter details (Full Name, Email, Phone)</span>
            </label>
            <Button
              type="button"
              size="sm"
              onClick={handleExportReportList}
              disabled={isExportingList}
              className="h-9 px-4 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <Download className="h-3.5 w-3.5" />
              {isExportingList ? "Exporting..." : "Export Excel (.xlsx)"}
            </Button>
          </div>
        </div>
      </div>

      {/* Reports Data Table */}
      <div className="rounded-xl border bg-card shadow-sm overflow-hidden p-2">
        <DataTable
          columns={columns}
          data={filteredReports}
          isLoading={isLoading || isFetching}
          paginationMode="server"
          totalRowCount={totalReports}
          pageIndex={page - 1}
          pageSize={limit}
          onPaginationChange={(nextPageIndex, nextPageSize) => {
            setPage(nextPageIndex + 1);
            setLimit(nextPageSize);
          }}
        />
      </div>

      {/* Reopen / Unlock Detail Confirmation Modal */}
      {unlockModalReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-card border border-border rounded-xl shadow-2xl w-full max-w-lg p-6 space-y-4 animate-in fade-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Unlock className="w-5 h-5 text-amber-600" />
                <h2 className="text-lg font-bold text-foreground">Reopen Production Report</h2>
              </div>
              <Badge variant="outline" className="capitalize">
                {unlockModalReport.status}
              </Badge>
            </div>

            <div className="p-3.5 rounded-lg bg-muted/40 border border-border/60 grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-muted-foreground block">Company</span>
                <span className="font-semibold text-foreground">{unlockModalReport.company?.name}</span>
              </div>
              <div>
                <span className="text-muted-foreground block">Product / Item</span>
                <span className="font-semibold text-foreground">
                  {unlockModalReport.productionItem?.name || (unlockModalReport as any).mineral?.name || "—"}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block">Period / Date</span>
                <span className="font-mono text-foreground">
                  {unlockModalReport.period_label || unlockModalReport.report_date}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block">Reported Quantity</span>
                <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                  {Number(unlockModalReport.quantity_reported).toLocaleString()}{" "}
                  {unlockModalReport.reportedUnit?.symbol || ""}
                </span>
              </div>
              {unlockModalReport.notes && (
                <div className="col-span-2 pt-1 border-t border-border/40">
                  <span className="text-muted-foreground block">Company Remarks</span>
                  <p className="text-foreground italic mt-0.5">{unlockModalReport.notes}</p>
                </div>
              )}
              {Array.isArray((unlockModalReport as any).evidence_attachments) &&
                (unlockModalReport as any).evidence_attachments.length > 0 && (
                  <div className="col-span-2 pt-2 border-t border-border/40">
                    <NationalEvidenceList
                      attachments={(unlockModalReport as any).evidence_attachments}
                    />
                  </div>
                )}
            </div>

            <form onSubmit={handleConfirmUnlockReport} className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">
                  Reopen Reason / Instructions *
                </label>
                <textarea
                  required
                  value={unlockReasonDraft}
                  onChange={(e) => setUnlockReasonDraft(e.target.value)}
                  rows={3}
                  className="w-full rounded-md border border-input bg-background p-2.5 text-xs"
                  placeholder="Provide reason for reopening this report..."
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setUnlockModalReport(null)}
                  className="h-8 text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isUnlocking || !unlockReasonDraft.trim()}
                  className="h-8 text-xs bg-amber-600 hover:bg-amber-700 text-white"
                >
                  {isUnlocking ? "Reopening..." : "Confirm Reopen"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Review / Inspection Modal */}
      {/* Audit / Review Modal */}
      {isReviewModalOpen && activeReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-lg max-h-[min(80dvh,calc(100vh-2rem))] overflow-y-auto overscroll-contain rounded-2xl border bg-card p-4 sm:p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-lg font-bold text-foreground">
                  Production Report Audit & Inspection
                </h3>
                <p className="text-xs text-muted-foreground">
                  Reconciliation for {activeReport.company?.name} • {activeReport.report_date}
                </p>
              </div>
              <Badge
                variant={
                  activeReport.status === "approved"
                    ? "default"
                    : activeReport.status === "rejected"
                    ? "destructive"
                    : "secondary"
                }
                className="capitalize text-xs"
              >
                {activeReport.status}
              </Badge>
            </div>

            {reviewError && (
              <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{reviewError}</span>
              </div>
            )}

            {/* Report Metadata Grid */}
            <div className="grid grid-cols-2 gap-3 text-xs bg-muted/40 p-3.5 rounded-xl border border-border/50">
              <div>
                <span className="text-muted-foreground block">Enterprise</span>
                <span className="font-semibold text-foreground">
                  {activeReport.company?.name} ({activeReport.company?.code})
                </span>
              </div>

              <div>
                <span className="text-muted-foreground block">Commodity</span>
                <span className="font-semibold text-foreground">
                  {activeReport.productionItem?.name} ({activeReport.productionItem?.category})
                </span>
              </div>

              <div>
                <span className="text-muted-foreground block">Reported Quantity</span>
                <span className="font-bold text-foreground font-mono">
                  {Number(activeReport.quantity_reported).toLocaleString()}{" "}
                  {activeReport.reportedUnit?.symbol}
                </span>
              </div>

              <div>
                <span className="text-muted-foreground block">Normalized Base</span>
                <span className="font-mono text-foreground">
                  {Number(activeReport.normalized_quantity).toLocaleString()}{" "}
                  {activeReport.productionItem?.baseUnit?.symbol || "base"}
                </span>
              </div>

              <div>
                <span className="text-muted-foreground block">Period / Shift</span>
                <span className="text-foreground">{activeReport.period_label || "Daily Record"}</span>
              </div>

              <div>
                <span className="text-muted-foreground block">Report Date</span>
                <span className="font-mono text-foreground">{activeReport.report_date}</span>
              </div>

              {activeReport.version_number && activeReport.version_number > 1 && (
                <div className="col-span-2 p-2.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/40 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                  <div className="font-semibold flex items-center justify-between">
                    <span>Amendment Version v{activeReport.version_number}</span>
                    <Badge variant="outline" className="text-[10px] border-amber-400 bg-amber-100 dark:bg-amber-900 text-amber-900 dark:text-amber-200">
                      Supersedes Previous Approved Version Upon Approval
                    </Badge>
                  </div>
                  {activeReport.revision_reason && (
                    <div className="text-[11px] pt-1">
                      <span className="font-semibold text-muted-foreground">Revision Reason: </span>
                      <span className="text-foreground italic">{activeReport.revision_reason}</span>
                    </div>
                  )}
                </div>
              )}

              {activeReport.notes && (
                <div className="col-span-2 pt-1 border-t border-border/40">
                  <span className="text-muted-foreground block">Company Remarks</span>
                  <p className="text-foreground italic mt-0.5">{activeReport.notes}</p>
                </div>
              )}

              {Array.isArray((activeReport as any).evidence_attachments) &&
                (activeReport as any).evidence_attachments.length > 0 && (
                  <div className="col-span-2 pt-2 border-t border-border/40">
                    <NationalEvidenceList
                      attachments={(activeReport as any).evidence_attachments}
                    />
                  </div>
                )}
            </div>

            {/* Review Form */}
            <form onSubmit={handleSaveReview} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Review Action</label>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant={reviewAction === "approved" ? "default" : "outline"}
                    size="sm"
                    onClick={() => setReviewAction("approved")}
                    className={`h-9 text-xs font-semibold ${
                      reviewAction === "approved" ? "bg-emerald-600 hover:bg-emerald-700 text-white" : ""
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                    Approve Report
                  </Button>
                  <Button
                    type="button"
                    variant={reviewAction === "rejected" ? "destructive" : "outline"}
                    size="sm"
                    onClick={() => setReviewAction("rejected")}
                    className="h-9 text-xs font-semibold"
                  >
                    <XCircle className="w-3.5 h-3.5 mr-1.5" />
                    Reject / Flag
                  </Button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">
                  Audit Notes / Instructions to Enterprise
                </label>
                <textarea
                  value={reviewComments}
                  onChange={(e) => setReviewComments(e.target.value)}
                  placeholder="Provide feedback, reconciliation confirmation, or reason for revision..."
                  rows={3}
                  className="w-full rounded-md border border-input bg-background p-2.5 text-xs focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setIsReviewModalOpen(false);
                    setActiveReport(null);
                  }}
                  className="h-8 text-xs"
                >
                  Close
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isReviewing}
                  className={`h-8 text-xs ${
                    reviewAction === "approved"
                      ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                      : "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  }`}
                >
                  {isReviewing ? "Saving..." : `Confirm ${reviewAction === "approved" ? "Approval" : "Rejection"}`}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}

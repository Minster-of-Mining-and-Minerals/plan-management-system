"use client";

import React, { useMemo, useState } from "react";
import {
  FileText,
  Search,
  Calendar,
  Paperclip,
  Eye,
  CheckCircle2,
  Clock,
  MessageSquare,
  Building2,
  Filter,
  Download,
} from "lucide-react";
import { getSession } from "next-auth/react";
import { ColumnDef } from "@tanstack/react-table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import {
  AttachmentPreviewModal,
  type PreviewableAttachment,
} from "@/components/common/AttachmentPreviewModal";
import {
  useGetAllLicenseDocumentReportsQuery,
  useReviewLicenseDocumentReportMutation,
  useGetLicenseTypesQuery,
} from "@/redux/api/licenseApi";
import { useGetCompaniesQuery } from "@/redux/api/companyApi";
import { useGetProductionItemsQuery } from "@/redux/api/productionApi";
import type { LicenseDocumentReport } from "@/redux/types/license";
import { toast } from "sonner";

export function FederalDocumentReportsTab() {
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>("all");
  const [selectedLicenseTypeId, setSelectedLicenseTypeId] = useState<string>("all");
  const [selectedItemId, setSelectedItemId] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [search, setSearch] = useState("");
  const [includeUsersInExport, setIncludeUsersInExport] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [previewAttachment, setPreviewAttachment] =
    useState<PreviewableAttachment | null>(null);

  const [reviewTarget, setReviewTarget] = useState<LicenseDocumentReport | null>(null);
  const [reviewComment, setReviewComment] = useState("");

  const queryParams = useMemo(() => {
    const p: Record<string, string> = {};
    if (selectedCompanyId !== "all") p.company_id = selectedCompanyId;
    if (selectedLicenseTypeId !== "all") p.license_type_id = selectedLicenseTypeId;
    if (selectedItemId !== "all") p.production_item_id = selectedItemId;
    if (statusFilter !== "all") p.status = statusFilter;
    if (startDate) p.start_date = startDate;
    if (endDate) p.end_date = endDate;
    return Object.keys(p).length ? p : undefined;
  }, [
    selectedCompanyId,
    selectedLicenseTypeId,
    selectedItemId,
    statusFilter,
    startDate,
    endDate,
  ]);

  const {
    data: reports = [],
    isLoading,
    isError,
    refetch,
  } = useGetAllLicenseDocumentReportsQuery(queryParams);
  const { data: companies = [] } = useGetCompaniesQuery();
  const { data: licenseTypes = [] } = useGetLicenseTypesQuery();
  const { data: items = [] } = useGetProductionItemsQuery();
  const [reviewReport, { isLoading: isReviewing }] =
    useReviewLicenseDocumentReportMutation();

  const filteredReports = useMemo(() => {
    if (!search.trim()) return reports;
    const q = search.toLowerCase();
    return reports.filter((r) => {
      return (
        (r.title || "").toLowerCase().includes(q) ||
        (r.company?.name || "").toLowerCase().includes(q) ||
        (r.license?.license_number || "").toLowerCase().includes(q) ||
        (r.license?.licenseType?.name || "").toLowerCase().includes(q) ||
        (r.assignment?.productionItem?.name || "").toLowerCase().includes(q) ||
        (r.reporting_period_label || "").toLowerCase().includes(q)
      );
    });
  }, [reports, search]);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    try {
      await reviewReport({
        reportId: reviewTarget.report_id,
        review_comment: reviewComment.trim() || undefined,
      }).unwrap();
      toast.success("Document report marked as reviewed!");
      setReviewTarget(null);
      setReviewComment("");
      refetch();
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to review document report");
    }
  };

  // Export only this tab's (exploration / document-only) reports, with the current filters + search.
  // Attached documents are not exported; the file has a "Has Attachment" Yes/No column.
  const handleExportExcel = async () => {
    try {
      setIsExporting(true);
      const session = await getSession();
      const token = (session as any)?.accessToken || localStorage.getItem("authToken") || "";
      const exportQuery: Record<string, string> = {
        ...(queryParams || {}),
        include_users: includeUsersInExport ? "true" : "false",
      };
      if (search.trim()) exportQuery.search = search.trim();
      const qs = new URLSearchParams(exportQuery).toString();
      const baseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";
      const res = await fetch(`${baseUrl}/licenses/document-reports/all/export?${qs}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        throw new Error(`Export failed (${res.status})`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `exploration-document-reports-${new Date().toISOString().slice(0, 10)}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Document reports exported to Excel.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to export document reports.");
    } finally {
      setIsExporting(false);
    }
  };

  const clearFilters = () => {
    setSelectedCompanyId("all");
    setSelectedLicenseTypeId("all");
    setSelectedItemId("all");
    setStatusFilter("all");
    setStartDate("");
    setEndDate("");
    setSearch("");
  };

  const columns: ColumnDef<LicenseDocumentReport>[] = [
    {
      id: "company_license",
      header: "Company & License",
      accessorFn: (rep) => rep.company?.name || "",
      cell: ({ row }) => {
        const rep = row.original;
        return (
          <div>
            <div className="font-semibold text-foreground flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5 text-teal-600 shrink-0" />
              <span>{rep.company?.name || "Company"}</span>
            </div>
            <div className="text-[11px] text-muted-foreground mt-0.5 font-mono">
              {rep.license?.license_number || "—"} ({rep.license?.licenseType?.name || "License"})
            </div>
            {rep.assignment?.productionItem?.name && (
              <div className="text-[11px] text-indigo-600 font-medium mt-0.5">
                Product: {rep.assignment.productionItem.name}
              </div>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: "title",
      header: "Report Title",
      cell: ({ row }) => {
        const rep = row.original;
        return (
          <div className="max-w-xs whitespace-normal">
            <div className="font-semibold text-foreground">{rep.title}</div>
            {rep.notes && (
              <div className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2">
                {rep.notes}
              </div>
            )}
            {rep.review_comment && (
              <div className="mt-1 inline-flex items-start gap-1 rounded bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-700">
                <MessageSquare className="h-3 w-3 shrink-0 mt-0.5" />
                <span>{rep.review_comment}</span>
              </div>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: "report_date",
      header: "Period / Date",
      cell: ({ row }) => {
        const rep = row.original;
        return (
          <div className="whitespace-nowrap">
            <div className="flex items-center gap-1 font-mono text-xs">
              <Calendar className="h-3 w-3 text-muted-foreground" />
              <span>{rep.report_date}</span>
            </div>
            {rep.reporting_period_label && (
              <div className="text-[11px] text-muted-foreground mt-0.5">
                {rep.reporting_period_label}
              </div>
            )}
          </div>
        );
      },
    },
    {
      id: "attachments",
      header: "Attachments",
      accessorFn: (rep) => (rep.attachments || []).length,
      cell: ({ row }) => {
        const rep = row.original;
        return (
          <div className="flex flex-wrap gap-1.5">
            {(rep.attachments || []).map((att, idx) => (
              <Button
                key={`${rep.report_id}-att-${idx}`}
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2 text-[11px] gap-1"
                onClick={() =>
                  setPreviewAttachment({
                    name: att.file_name || att.label || "Document",
                    url: att.file_path,
                    mimeType: att.mime_type,
                    label: att.label,
                    description: att.description,
                  })
                }
              >
                <Paperclip className="h-3 w-3 text-indigo-600" />
                <span className="max-w-[130px] truncate">
                  {att.label || att.file_name || "File"}
                </span>
                <Eye className="h-3 w-3 text-muted-foreground" />
              </Button>
            ))}
          </div>
        );
      },
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => {
        const rep = row.original;
        return rep.status === "reviewed" ? (
          <Badge className="bg-emerald-500/15 text-emerald-700 border-emerald-500/30 gap-1">
            <CheckCircle2 className="h-3 w-3" />
            Reviewed
          </Badge>
        ) : (
          <Badge
            variant="outline"
            className="bg-amber-500/10 text-amber-700 border-amber-500/30 gap-1"
          >
            <Clock className="h-3 w-3" />
            Submitted
          </Badge>
        );
      },
    },
    {
      id: "actions",
      header: () => <div className="text-right">Action</div>,
      cell: ({ row }) => {
        const rep = row.original;
        return (
          <div className="text-right">
            {rep.status !== "reviewed" ? (
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs gap-1"
                onClick={() => {
                  setReviewTarget(rep);
                  setReviewComment("");
                }}
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                Mark Reviewed
              </Button>
            ) : (
              <span className="text-[11px] text-muted-foreground">
                {rep.reviewer?.full_name
                  ? `${rep.reviewer.full_name}${
                      (rep.reviewer as any).email?.endsWith("@removed.invalid") ? " (removed user)" : ""
                    }`
                  : "Reviewed"}
              </span>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-4">
      {/* Replicated Filter Toolbar matching Production Reports */}
      <div className="rounded-xl border bg-card p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            <Filter className="h-3.5 w-3.5" />
            <span>Filter Document Submissions</span>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-3">
            <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeUsersInExport}
                onChange={(e) => setIncludeUsersInExport(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-input accent-primary"
              />
              <span>Include reporter details in Excel export (Full Name, Email, Phone Number)</span>
            </label>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={clearFilters}
              className="h-7 px-2 text-xs text-muted-foreground"
            >
              Clear Filters
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleExportExcel}
              disabled={isExporting}
              className="h-8 px-3 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <Download className="h-3.5 w-3.5" />
              {isExporting ? "Exporting..." : "Export Excel (.xlsx)"}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-6 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Company</label>
            <select
              value={selectedCompanyId}
              onChange={(e) => setSelectedCompanyId(e.target.value)}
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
              onChange={(e) => setSelectedLicenseTypeId(e.target.value)}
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
              onChange={(e) => setSelectedItemId(e.target.value)}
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
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs focus:ring-2 focus:ring-teal-500"
            >
              <option value="all">All Statuses</option>
              <option value="submitted">Submitted (Pending Review)</option>
              <option value="reviewed">Reviewed</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">From Date</label>
            <Input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="h-9 text-xs"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">To Date</label>
            <Input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="h-9 text-xs"
            />
          </div>
        </div>

        <div className="relative max-w-md">
          <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by company, license number, title, product, or period..."
            className="pl-9 h-9 text-xs"
          />
        </div>
      </div>

      {/* Unified DataTable matching User table UI with defaultPageSize=10 */}
      <DataTable
        columns={columns}
        data={filteredReports}
        isLoading={isLoading}
        isError={isError}
        errorMessage="Failed to load document reports."
        onRetry={refetch}
        defaultPageSize={10}
        resetKey={`${selectedCompanyId}-${selectedLicenseTypeId}-${selectedItemId}-${statusFilter}-${startDate}-${endDate}-${search}`}
      />

      {/* Review Modal */}
      <Dialog
        open={!!reviewTarget}
        onOpenChange={(open) => {
          if (!open) setReviewTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">Review Document Report</DialogTitle>
            <DialogDescription className="text-xs">
              {reviewTarget?.title} ({reviewTarget?.company?.name} — {reviewTarget?.license?.license_number})
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleReviewSubmit} className="space-y-3 pt-2">
            <div>
              <label className="text-xs font-semibold">Review Comment (Optional)</label>
              <Textarea
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Add acknowledgement or feedback notes..."
                rows={3}
                className="mt-1 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setReviewTarget(null)}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isReviewing}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
              >
                {isReviewing ? "Saving..." : "Confirm Review"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <AttachmentPreviewModal
        open={!!previewAttachment}
        onOpenChange={(open) => {
          if (!open) setPreviewAttachment(null);
        }}
        file={previewAttachment}
      />
    </div>
  );
}

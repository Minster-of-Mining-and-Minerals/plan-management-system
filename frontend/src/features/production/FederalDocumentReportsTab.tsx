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
} from "lucide-react";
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
import {
  AttachmentPreviewModal,
  type PreviewableAttachment,
} from "@/components/common/AttachmentPreviewModal";
import {
  useGetAllLicenseDocumentReportsQuery,
  useReviewLicenseDocumentReportMutation,
} from "@/redux/api/licenseApi";
import type { LicenseDocumentReport } from "@/redux/types/license";
import { toast } from "sonner";

export function FederalDocumentReportsTab() {
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [previewAttachment, setPreviewAttachment] =
    useState<PreviewableAttachment | null>(null);

  const [reviewTarget, setReviewTarget] = useState<LicenseDocumentReport | null>(null);
  const [reviewComment, setReviewComment] = useState("");

  const {
    data: reports = [],
    isLoading,
    refetch,
  } = useGetAllLicenseDocumentReportsQuery(
    statusFilter !== "all" ? { status: statusFilter } : undefined
  );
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

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="rounded-xl border bg-card p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by company, license number, title, or period..."
            className="pl-9 h-9 text-xs"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs"
          >
            <option value="all">All Statuses</option>
            <option value="submitted">Submitted (Pending Review)</option>
            <option value="reviewed">Reviewed</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border bg-card shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-xs text-muted-foreground">
            Loading document reports...
          </div>
        ) : filteredReports.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground space-y-2">
            <FileText className="h-10 w-10 mx-auto text-muted-foreground/40" />
            <div className="text-sm font-medium">No Document Reports Found</div>
            <p className="text-xs">
              Document-only submissions from Exploration or other document-only licenses will appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/40 text-muted-foreground font-semibold uppercase tracking-wider border-b">
                <tr>
                  <th className="py-3 px-4">Company &amp; License</th>
                  <th className="py-3 px-4">Report Title</th>
                  <th className="py-3 px-4">Period / Date</th>
                  <th className="py-3 px-4">Attachments</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredReports.map((rep) => (
                  <tr key={rep.report_id} className="hover:bg-muted/15">
                    <td className="py-3.5 px-4">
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
                    </td>
                    <td className="py-3.5 px-4 max-w-xs">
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
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1 font-mono">
                        <Calendar className="h-3 w-3 text-muted-foreground" />
                        <span>{rep.report_date}</span>
                      </div>
                      {rep.reporting_period_label && (
                        <div className="text-[11px] text-muted-foreground mt-0.5">
                          {rep.reporting_period_label}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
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
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {rep.status === "reviewed" ? (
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
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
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
                          {rep.reviewer?.full_name || "Reviewed"}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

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

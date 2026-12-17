"use client";

import React, { useState } from "react";
import {
  FileText,
  Plus,
  Calendar,
  Paperclip,
  CheckCircle2,
  Clock,
  Eye,
  MessageSquare,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  LabeledAttachmentInput,
  type LabeledAttachmentItem,
} from "@/components/ui/labeled-attachment-input";
import {
  AttachmentPreviewModal,
  type PreviewableAttachment,
} from "@/components/common/AttachmentPreviewModal";
import {
  useGetLicenseDocumentReportsQuery,
  useCreateLicenseDocumentReportMutation,
} from "@/redux/api/licenseApi";
import { toast } from "sonner";

interface LicenseDocumentReportingPanelProps {
  licenseId: string;
  licenseNumber: string;
  licenseTypeName?: string;
  isCurrentlyValid: boolean;
  assignmentId?: string;
  productionItemName?: string;
  periodOptions?: Array<{ label: string; start?: string; end?: string }>;
}

export function LicenseDocumentReportingPanel({
  licenseId,
  licenseNumber,
  licenseTypeName,
  isCurrentlyValid,
  assignmentId,
  productionItemName,
  periodOptions,
}: LicenseDocumentReportingPanelProps) {
  const { data: allReports = [], isLoading, refetch } = useGetLicenseDocumentReportsQuery(
    licenseId,
    { skip: !licenseId }
  );
  const reports = React.useMemo(
    () =>
      assignmentId
        ? allReports.filter((r) => r.assignment_id === assignmentId)
        : allReports,
    [allReports, assignmentId]
  );
  const [createReport, { isLoading: isSubmitting }] =
    useCreateLicenseDocumentReportMutation();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [reportDate, setReportDate] = useState(
    () => new Date().toISOString().slice(0, 10)
  );
  const [periodLabel, setPeriodLabel] = useState(
    () => periodOptions?.[0]?.label || ""
  );
  const [notes, setNotes] = useState("");
  const [attachments, setAttachments] = useState<LabeledAttachmentItem[]>([]);
  const [previewAttachment, setPreviewAttachment] =
    useState<PreviewableAttachment | null>(null);

  const resetForm = () => {
    setTitle("");
    setReportDate(new Date().toISOString().slice(0, 10));
    setPeriodLabel(periodOptions?.[0]?.label || "");
    setNotes("");
    setAttachments([]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Please enter a report title.");
      return;
    }
    if (attachments.length === 0) {
      toast.error("Please attach at least one document.");
      return;
    }

    try {
      await createReport({
        licenseId,
        data: {
          title: title.trim(),
          report_date: reportDate || undefined,
          reporting_period_label: periodLabel.trim() || undefined,
          assignment_id: assignmentId || undefined,
          notes: notes.trim() || undefined,
          attachments: attachments.map((a) => ({
            label: a.label,
            description: a.description,
            file_path: a.file_path,
            file_name: a.file_name,
            file_size: a.size ?? undefined,
            mime_type: a.mime_type ?? undefined,
          })),
        },
      }).unwrap();
      toast.success("Document report submitted successfully!");
      resetForm();
      setIsModalOpen(false);
      refetch();
    } catch (err: any) {
      toast.error(err?.data?.message || err?.message || "Failed to submit document report");
    }
  };

  return (
    <>
      <Card className="border shadow-sm">
        <CardHeader className="border-b bg-muted/15 pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <FileText className="h-5 w-5 text-indigo-600" />
                Document-Only Reporting{productionItemName ? ` — ${productionItemName}` : ""}
              </CardTitle>
              <CardDescription className="text-xs mt-0.5">
                {licenseTypeName || "This license category"} is configured for document-only reporting (no production targets or quantity reporting required).
              </CardDescription>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-mono font-medium text-muted-foreground">
                {reports.length} Submitted Report(s)
              </span>
              <Button
                size="sm"
                onClick={() => setIsModalOpen(true)}
                disabled={!isCurrentlyValid}
                className="gap-1.5 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                Submit Document Report
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-8 text-center text-xs text-muted-foreground">
              Loading document reports...
            </div>
          ) : reports.length === 0 ? (
            <div className="p-12 text-center text-muted-foreground space-y-3">
              <FileText className="h-10 w-10 mx-auto text-muted-foreground/40" />
              <div className="text-sm font-medium">No Document Reports Submitted Yet</div>
              <p className="text-xs max-w-md mx-auto">
                Submit exploration progress reports, geological surveys, or compliance documents for license {licenseNumber}.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/30 text-muted-foreground font-semibold uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Report Title</th>
                    <th className="py-3 px-4">Period / Date</th>
                    <th className="py-3 px-4">Attachments</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Submitted By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {reports.map((rep) => (
                    <tr key={rep.report_id} className="hover:bg-muted/15 transition-colors">
                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="font-semibold text-foreground">{rep.title}</div>
                        {rep.notes && (
                          <div className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2">
                            {rep.notes}
                          </div>
                        )}
                        {rep.review_comment && (
                          <div className="mt-1.5 inline-flex items-start gap-1 rounded bg-emerald-500/10 px-2 py-1 text-[11px] text-emerald-700">
                            <MessageSquare className="h-3 w-3 shrink-0 mt-0.5" />
                            <span>{rep.review_comment}</span>
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1 font-mono text-foreground">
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
                              <span className="max-w-[140px] truncate">
                                {att.label || att.file_name || "Attachment"}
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
                      <td className="py-3.5 px-4 text-muted-foreground whitespace-nowrap">
                        {rep.submitter?.full_name || "Company User"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-indigo-600" />
              Submit Document Report ({licenseNumber})
            </DialogTitle>
            <DialogDescription className="text-xs">
              Attach exploration or compliance reports for this license. No production targets or quantities are required.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4 pt-2">
            <div>
              <Label htmlFor="docReportTitle" className="text-xs font-semibold">
                Report Title <span className="text-red-500">*</span>
              </Label>
              <Input
                id="docReportTitle"
                placeholder="e.g. Q1 Exploration Progress & Geological Survey Report"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="mt-1 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label htmlFor="docReportDate" className="text-xs font-semibold">
                  Report Date
                </Label>
                <Input
                  id="docReportDate"
                  type="date"
                  value={reportDate}
                  onChange={(e) => setReportDate(e.target.value)}
                  className="mt-1 text-xs"
                />
              </div>

              <div>
                <Label htmlFor="docPeriodLabel" className="text-xs font-semibold">
                  Reporting Period {periodOptions && periodOptions.length > 0 ? "" : "(Optional)"}
                </Label>
                {periodOptions && periodOptions.length > 0 ? (
                  <select
                    id="docPeriodLabel"
                    value={periodLabel}
                    onChange={(e) => setPeriodLabel(e.target.value)}
                    className="mt-1 flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <option value="">Select period...</option>
                    {periodOptions.map((opt) => (
                      <option key={opt.label} value={opt.label}>
                        {opt.label}
                        {opt.start && opt.end ? ` (${opt.start} to ${opt.end})` : ""}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Input
                    id="docPeriodLabel"
                    placeholder="e.g. Q1 2019 EC or Hamle 2018"
                    value={periodLabel}
                    onChange={(e) => setPeriodLabel(e.target.value)}
                    className="mt-1 text-xs"
                  />
                )}
              </div>
            </div>

            <div>
              <Label htmlFor="docReportNotes" className="text-xs font-semibold">
                Summary / Notes (Optional)
              </Label>
              <Textarea
                id="docReportNotes"
                placeholder="Brief summary of activities, findings, or compliance notes..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                className="mt-1 text-xs"
              />
            </div>

            <LabeledAttachmentInput
              attachments={attachments}
              onChange={setAttachments}
              title="Attached Documents (Required) *"
              required
            />

            <div className="flex items-center justify-end gap-2 pt-2 border-t">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsModalOpen(false)}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isSubmitting}
                className="text-xs"
              >
                {isSubmitting ? "Submitting..." : "Submit Report"}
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
    </>
  );
}

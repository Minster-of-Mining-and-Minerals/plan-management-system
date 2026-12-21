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
  Lock,
  Unlock,
  MessageSquare,
  RefreshCw,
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
  useUpdateLicenseDocumentReportMutation,
} from "@/redux/api/licenseApi";
import type { LicenseDocumentReport } from "@/redux/types/license";
import {
  formatDateByCalendar,
  formatDateRangeByCalendar,
  generateCalendarPeriods,
  type CalendarSystem,
} from "@/utils/calendarUtils";
import { toast } from "sonner";

export interface DocumentPeriodOption {
  label: string;
  start?: string;
  end?: string;
  status?: "OPEN" | "GRACE_PERIOD" | "OPEN_ON_DEMAND" | "LOCKED_FUTURE" | "LOCKED_PAST";
  isAccessible?: boolean;
  openDate?: string;
  closeDate?: string;
  daysUntilOpen?: number;
  daysRemaining?: number;
  graceDaysLeft?: number;
  openUntilDaysLeft?: number;
  openingReason?: string;
  openUntil?: string;
}

export function resolveAssignmentCalendarSystem(assignment: any): CalendarSystem {
  const overrideCal = String(assignment?.calendar_system_override || "").trim().toUpperCase();
  if (overrideCal === "GC" || overrideCal === "EC") return overrideCal;
  const planCal = String(assignment?.plan?.calendar_system || "").trim().toUpperCase();
  if (planCal === "GC" || planCal === "EC") return planCal;
  const freqBasis = String(assignment?.reportingFrequency?.calendar_basis || "").trim().toLowerCase();
  return freqBasis === "gregorian" ? "GC" : "EC";
}

export function buildDocumentPeriodOptions(
  assignment: any,
  periodOpenings: any[] = [],
  targetDepth?: string
): DocumentPeriodOption[] {
  if (!assignment) return [];
  const effStart =
    assignment.effective_from ||
    assignment?.plan?.start_date ||
    `${new Date().getFullYear()}-01-01`;
  let effEnd = assignment.effective_to || assignment?.plan?.end_date;
  if (!effEnd) {
    const [sY, sM, sD] = String(effStart).split("-").map(Number);
    const nextYear = new Date(Date.UTC(sY + 1, sM - 1, sD - 1));
    effEnd = nextYear.toISOString().split("T")[0];
  }

  const freqCode = String(assignment.reportingFrequency?.code || "").toLowerCase();
  const depthStr = String(targetDepth || assignment.target_allocation_depth || "").toLowerCase();
  const freqMode =
    freqCode === "monthly" || depthStr === "monthly"
      ? "monthly"
      : freqCode === "semi_annual" || freqCode === "half_year" || depthStr === "semi_annual" || depthStr === "half_year"
      ? "semi_annual"
      : freqCode === "annual" || freqCode === "yearly" || depthStr === "annual"
      ? "annual"
      : "quarterly";

  const effectiveCal = resolveAssignmentCalendarSystem(assignment);

  const isCustom = Boolean(assignment.is_custom_reporting_window);
  const freq = assignment.reportingFrequency as any;
  const openDaysBefore = isCustom
    ? Number(assignment.reporting_phase_open_days_before ?? 0)
    : Number(freq?.reporting_phase_open_days_before ?? 0);
  const closeDaysAfter = isCustom
    ? Number(assignment.reporting_phase_close_days_after ?? 0)
    : Number(freq?.reporting_phase_close_days_after ?? 0);
  const allowGrace = isCustom
    ? assignment.allow_grace_period !== false
    : freq?.allow_grace_period !== false;

  const todayStr = new Date().toISOString().slice(0, 10);
  const addDaysIso = (dateStr: string, delta: number) => {
    const d = new Date(`${dateStr}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + delta);
    return d.toISOString().slice(0, 10);
  };
  const diffDaysIso = (a: string, b: string) =>
    Math.round((new Date(`${a}T00:00:00Z`).getTime() - new Date(`${b}T00:00:00Z`).getTime()) / 86400000);

  return generateCalendarPeriods(effStart, effEnd, freqMode, effectiveCal).map((sl) => {
    const openDate = addDaysIso(sl.end_date, -openDaysBefore);
    const closeDate = allowGrace ? addDaysIso(sl.end_date, closeDaysAfter) : sl.end_date;
    const activeOpening = (periodOpenings || []).find(
      (o) =>
        o?.is_active &&
        !o?.revoked_at &&
        (!o.open_until || String(o.open_until).slice(0, 10) >= todayStr) &&
        (o.period_start_date === sl.start_date || (o.period_label && o.period_label === sl.period_label))
    );

    let status: DocumentPeriodOption["status"] = "OPEN";
    let isAccessible = true;
    if (activeOpening) {
      status = "OPEN_ON_DEMAND";
      isAccessible = true;
    } else if (todayStr < openDate) {
      status = "LOCKED_FUTURE";
      isAccessible = false;
    } else if (todayStr > closeDate) {
      status = "LOCKED_PAST";
      isAccessible = false;
    } else if (todayStr > sl.end_date) {
      status = "GRACE_PERIOD";
      isAccessible = true;
    }

    const openUntilStr = activeOpening?.open_until ? String(activeOpening.open_until).slice(0, 10) : undefined;

    return {
      label: sl.period_label,
      start: sl.start_date,
      end: sl.end_date,
      status,
      isAccessible,
      openDate,
      closeDate,
      daysUntilOpen: status === "LOCKED_FUTURE" ? Math.max(0, diffDaysIso(openDate, todayStr)) : undefined,
      daysRemaining: status === "OPEN" ? Math.max(0, diffDaysIso(sl.end_date, todayStr)) : undefined,
      graceDaysLeft: status === "GRACE_PERIOD" ? Math.max(0, diffDaysIso(closeDate, todayStr)) : undefined,
      openUntilDaysLeft:
        status === "OPEN_ON_DEMAND" && openUntilStr ? Math.max(0, diffDaysIso(openUntilStr, todayStr)) : undefined,
      openingReason: activeOpening?.reason || undefined,
      openUntil: openUntilStr,
    };
  });
}

interface LicenseDocumentReportingPanelProps {
  licenseId: string;
  licenseNumber: string;
  licenseTypeName?: string;
  isCurrentlyValid: boolean;
  assignmentId?: string;
  productionItemName?: string;
  periodOptions?: DocumentPeriodOption[];
  calendarSystem?: "EC" | "GC";
}

export function LicenseDocumentReportingPanel({
  licenseId,
  licenseNumber,
  licenseTypeName,
  isCurrentlyValid,
  assignmentId,
  productionItemName,
  periodOptions,
  calendarSystem = "EC",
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
  const [createReport, { isLoading: isCreating }] =
    useCreateLicenseDocumentReportMutation();
  const [updateReport, { isLoading: isUpdating }] =
    useUpdateLicenseDocumentReportMutation();
  const isSubmitting = isCreating || isUpdating;

  const accessiblePeriods = React.useMemo(
    () => (periodOptions || []).filter((p) => p.isAccessible !== false),
    [periodOptions]
  );
  const hasSchedulePeriods = Boolean(periodOptions && periodOptions.length > 0);
  const hasOpenPeriod = !hasSchedulePeriods || accessiblePeriods.length > 0;

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingReportId, setEditingReportId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [reportDate, setReportDate] = useState(
    () => new Date().toISOString().slice(0, 10)
  );
  const [periodLabel, setPeriodLabel] = useState(
    () => accessiblePeriods[0]?.label || ""
  );
  const [notes, setNotes] = useState("");
  const [attachments, setAttachments] = useState<LabeledAttachmentItem[]>([]);
  const [previewAttachment, setPreviewAttachment] =
    useState<PreviewableAttachment | null>(null);

  const resetForm = (preferredPeriod?: string) => {
    setEditingReportId(null);
    setTitle("");
    setReportDate(new Date().toISOString().slice(0, 10));
    setPeriodLabel(preferredPeriod ?? accessiblePeriods[0]?.label ?? "");
    setNotes("");
    setAttachments([]);
  };

  const openSubmitModal = (preferredPeriod?: string, existingReport?: LicenseDocumentReport) => {
    if (existingReport) {
      setEditingReportId(existingReport.report_id);
      setTitle(existingReport.title || "");
      setReportDate(existingReport.report_date || new Date().toISOString().slice(0, 10));
      setPeriodLabel(existingReport.reporting_period_label || preferredPeriod || "");
      setNotes(existingReport.notes || "");
      setAttachments(
        (existingReport.attachments || []).map((a) => ({
          label: a.label || a.file_name || "Document",
          description: a.description || "",
          file_path: a.file_path,
          file_name: a.file_name || a.label || "Document",
          size: a.file_size,
          mime_type: a.mime_type,
        }))
      );
    } else {
      resetForm(preferredPeriod);
    }
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (hasSchedulePeriods) {
      if (!periodLabel.trim()) {
        toast.error("Please select an open reporting period.");
        return;
      }
      const chosen = accessiblePeriods.find((p) => p.label === periodLabel.trim());
      if (!chosen) {
        toast.error("The selected reporting period is locked.");
        return;
      }
    }
    if (!title.trim()) {
      toast.error("Please enter a report title.");
      return;
    }
    if (attachments.length === 0) {
      toast.error("Please attach at least one document.");
      return;
    }

    try {
      const mappedAttachments = attachments.map((a) => ({
        label: a.label,
        description: a.description,
        file_path: a.file_path,
        file_name: a.file_name,
        file_size: a.size ?? undefined,
        mime_type: a.mime_type ?? undefined,
      }));
      if (editingReportId) {
        await updateReport({
          reportId: editingReportId,
          licenseId,
          data: {
            title: title.trim(),
            report_date: reportDate || undefined,
            reporting_period_label: periodLabel.trim() || undefined,
            notes: notes.trim() || undefined,
            attachments: mappedAttachments,
          },
        }).unwrap();
        toast.success("Document report updated successfully!");
      } else {
        await createReport({
          licenseId,
          data: {
            title: title.trim(),
            report_date: reportDate || undefined,
            reporting_period_label: periodLabel.trim() || undefined,
            assignment_id: assignmentId || undefined,
            notes: notes.trim() || undefined,
            attachments: mappedAttachments,
          },
        }).unwrap();
        toast.success("Document report submitted successfully!");
      }
      resetForm();
      setIsModalOpen(false);
      refetch();
    } catch (err: any) {
      toast.error(err?.data?.message || err?.message || "Failed to save document report");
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
                onClick={() => openSubmitModal()}
                disabled={!isCurrentlyValid || !hasOpenPeriod}
                className="gap-1.5 text-xs shadow-sm hover:shadow transition-all duration-150 active:scale-[0.98]"
                title={!hasOpenPeriod ? "No reporting period is currently open" : undefined}
              >
                <Plus className="h-3.5 w-3.5" />
                Submit Document Report
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {hasSchedulePeriods && (
            <div className="p-4 border-b bg-muted/10 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-indigo-600" />
                  Configured Reporting Periods
                </div>
                <span className="text-[11px] text-muted-foreground">
                  {accessiblePeriods.length} of {periodOptions!.length} period(s) currently open
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {periodOptions!.map((p) => {
                  const isAccessible = p.isAccessible !== false;
                  const periodReports = reports.filter(
                    (r) => r.reporting_period_label === p.label
                  );
                  const latestPeriodReport = periodReports[0];
                  const periodAttachments = periodReports.flatMap((r) => r.attachments || []);
                  return (
                    <div
                      key={p.label}
                      className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2.5 text-xs hover:shadow-lg transition-all duration-200 ${
                        p.status === "OPEN_ON_DEMAND"
                          ? "bg-gradient-to-b from-indigo-50/55 to-card dark:from-indigo-950/25 border-indigo-500/50 shadow-md shadow-indigo-500/10"
                          : p.status === "GRACE_PERIOD"
                          ? "bg-gradient-to-b from-amber-50/55 to-card dark:from-amber-950/25 border-amber-500/50 shadow-md shadow-amber-500/10"
                          : isAccessible
                          ? "bg-gradient-to-b from-emerald-50/55 to-card dark:from-emerald-950/25 border-emerald-500/50 shadow-md shadow-emerald-500/10"
                          : p.status === "LOCKED_FUTURE"
                          ? "bg-gradient-to-b from-indigo-50/50 via-slate-50/30 to-card dark:from-indigo-950/25 border-indigo-300/80 dark:border-indigo-800/60 shadow-md shadow-indigo-500/10"
                          : "bg-gradient-to-b from-rose-50/55 via-rose-50/20 to-card dark:from-rose-950/25 border-rose-300/80 dark:border-rose-800/60 shadow-md shadow-rose-500/10"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-foreground">{p.label}</div>
                          {p.start && p.end && (
                            <div className="text-[11px] font-mono text-muted-foreground mt-0.5">
                              {formatDateRangeByCalendar(p.start, p.end, calendarSystem, { showSuffix: true })}
                            </div>
                          )}
                        </div>
                        {p.status === "OPEN_ON_DEMAND" ? (
                          <Badge className="bg-indigo-500/15 text-indigo-700 border-indigo-500/30 text-[10px] gap-1 shrink-0">
                            <Unlock className="h-2.5 w-2.5" />
                            {p.openUntilDaysLeft !== undefined
                              ? p.openUntilDaysLeft === 0
                                ? "On-Demand (Closes today)"
                                : `On-Demand (${p.openUntilDaysLeft}d left)`
                              : "Opened On-Demand"}
                          </Badge>
                        ) : p.status === "GRACE_PERIOD" ? (
                          <Badge className="bg-amber-500/15 text-amber-700 border-amber-500/30 text-[10px] gap-1 shrink-0">
                            <Clock className="h-2.5 w-2.5" />
                            {p.graceDaysLeft !== undefined
                              ? p.graceDaysLeft === 0
                                ? "Grace (Closes today)"
                                : `Grace (${p.graceDaysLeft}d left)`
                              : "Grace Period"}
                          </Badge>
                        ) : p.status === "LOCKED_FUTURE" ? (
                          <Badge variant="outline" className="text-[10px] text-slate-500 gap-1 shrink-0">
                            <Lock className="h-2.5 w-2.5" />
                            {p.daysUntilOpen !== undefined
                              ? p.daysUntilOpen === 0
                                ? "Opens today"
                                : `Opens in ${p.daysUntilOpen}d`
                              : "Locked Future"}
                          </Badge>
                        ) : p.status === "LOCKED_PAST" ? (
                          <Badge variant="outline" className="text-[10px] text-destructive border-destructive/30 gap-1 shrink-0">
                            <Lock className="h-2.5 w-2.5" />
                            Locked Past
                          </Badge>
                        ) : (
                          <Badge className="bg-emerald-500/15 text-emerald-700 border-emerald-500/30 text-[10px] gap-1 shrink-0">
                            <Unlock className="h-2.5 w-2.5" />
                            {p.daysRemaining !== undefined
                              ? p.daysRemaining === 0
                                ? "Open (Ends today)"
                                : `Open (${p.daysRemaining}d left)`
                              : "Open"}
                          </Badge>
                        )}
                      </div>
                      {p.status === "LOCKED_FUTURE" && p.openDate && (
                        <div className="text-[10px] text-muted-foreground">
                          Window opens {formatDateByCalendar(p.openDate, calendarSystem, { showSuffix: true })}
                        </div>
                      )}
                      {p.status === "OPEN" && p.end && (
                        <div className="text-[10px] text-emerald-700 dark:text-emerald-400">
                          Window ends {formatDateByCalendar(p.end, calendarSystem, { showSuffix: true })}
                        </div>
                      )}
                      {p.status === "GRACE_PERIOD" && p.closeDate && (
                        <div className="text-[10px] text-amber-700 dark:text-amber-400">
                          Grace closes {formatDateByCalendar(p.closeDate, calendarSystem, { showSuffix: true })}
                        </div>
                      )}
                      {p.openingReason && (
                        <div className="text-[10px] text-indigo-600 dark:text-indigo-400">
                          Reopened{p.openUntil ? ` until ${formatDateByCalendar(p.openUntil, calendarSystem, { showSuffix: true })}` : ""}: {p.openingReason}
                        </div>
                      )}
                      {periodAttachments.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {periodAttachments.map((att, idx) => (
                            <Button
                              key={`${p.label}-att-${idx}`}
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-6 px-2 text-[10px] gap-1"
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
                              <Paperclip className="h-2.5 w-2.5 text-indigo-600" />
                              <span className="max-w-[110px] truncate">
                                {att.label || att.file_name || "File"}
                              </span>
                              <Eye className="h-2.5 w-2.5 text-muted-foreground" />
                            </Button>
                          ))}
                        </div>
                      )}
                      <div className="flex items-center justify-between pt-1 border-t border-border/50">
                        <span className="text-[11px] text-muted-foreground font-mono">
                          {periodReports.length} report(s)
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant={isAccessible ? "default" : "outline"}
                          disabled={!isAccessible || !isCurrentlyValid}
                          onClick={() => openSubmitModal(p.label, latestPeriodReport)}
                          className={`h-7.5 px-3 text-[11px] font-semibold gap-1 shadow-xs hover:shadow transition-all duration-150 active:scale-[0.98] ${
                            isAccessible && latestPeriodReport
                              ? "bg-amber-600 hover:bg-amber-700 text-white"
                              : isAccessible
                              ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                              : ""
                          }`}
                        >
                          {isAccessible ? (
                            latestPeriodReport ? (
                              <>
                                <RefreshCw className="h-3 w-3" />
                                Update Report
                              </>
                            ) : (
                              <>
                                <Plus className="h-3 w-3" />
                                Submit Report
                              </>
                            )
                          ) : (
                            <>
                              <Lock className="h-3 w-3" />
                              Locked
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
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
                          <span>{formatDateByCalendar(rep.report_date, calendarSystem, { showSuffix: true })}</span>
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
              {editingReportId ? "Update Document Report" : "Submit Document Report"} ({licenseNumber})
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
                {hasSchedulePeriods ? (
                  <select
                    id="docPeriodLabel"
                    value={periodLabel}
                    onChange={(e) => setPeriodLabel(e.target.value)}
                    required
                    className="mt-1 flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <option value="">Select open period...</option>
                    {accessiblePeriods.map((opt) => (
                      <option key={opt.label} value={opt.label}>
                        {opt.label}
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
                {isSubmitting
                  ? editingReportId
                    ? "Updating..."
                    : "Submitting..."
                  : editingReportId
                  ? "Update Report"
                  : "Submit Report"}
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

"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  ArrowLeft,
  Clock,
  Lock,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  Gauge,
  FileSpreadsheet,
  Save,
  Send,
  RotateCcw,
  User as UserIcon,
  Paperclip,
} from "lucide-react";
import {
  LabeledAttachmentInput,
  type LabeledAttachmentItem,
} from "@/components/ui/labeled-attachment-input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { actionFeedback } from "@/components/action-feedback";
import {
  useGetGclAssignmentsQuery,
  useGetGclAssignmentWindowsQuery,
  useSubmitGclAssignmentReportMutation,
} from "@/redux/api/gclApi";
import { cn } from "@/lib/utils";

export default function GclPortalAssignmentPeriodsView({
  producerId,
  planId,
  assignmentId,
}: {
  producerId: string;
  planId: string;
  assignmentId: string;
}) {
  const { data: assignments = [] } = useGetGclAssignmentsQuery({
    plan_id: planId,
    gcl_producer_id: producerId,
  });
  const assignment = assignments.find((a) => a.assignment_id === assignmentId);

  const isDaily =
    String(assignment?.reportingFrequency?.code || "").toLowerCase() === "daily" ||
    Number(assignment?.reportingFrequency?.interval_days) === 1;

  const [selectedMonth, setSelectedMonth] = useState(() => new Date().toISOString().slice(0, 7));

  const {
    data: periodCards = [],
    isLoading,
    refetch,
  } = useGetGclAssignmentWindowsQuery(
    isDaily ? { assignmentId, month: selectedMonth } : assignmentId,
    { skip: !assignmentId }
  );

  const { data: session } = useSession();
  const [submitReport, { isLoading: isSubmitting }] = useSubmitGclAssignmentReportMutation();

  // Entry Modal
  const [activePeriod, setActivePeriod] = useState<any | null>(null);
  const [dataState, setDataState] = useState<"numeric" | "blank" | "not_loaded" | "na">("numeric");
  const [entryMethod, setEntryMethod] = useState<"direct" | "meter_register">("direct");
  const [valueNumeric, setValueNumeric] = useState("");
  const [openingReading, setOpeningReading] = useState("");
  const [closingReading, setClosingReading] = useState("");
  const [remarks, setRemarks] = useState("");
  const [evidenceAttachments, setEvidenceAttachments] = useState<LabeledAttachmentItem[]>([]);

  const openPeriodModal = (p: any) => {
    setActivePeriod(p);
    const existingObs = p.report?.observations?.[0];
    setDataState(existingObs?.data_state || "numeric");
    setEntryMethod(existingObs?.entry_method || "direct");
    setValueNumeric(
      existingObs?.value_numeric !== null && existingObs?.value_numeric !== undefined
        ? String(existingObs.value_numeric)
        : ""
    );
    setOpeningReading(
      existingObs?.opening_reading !== null && existingObs?.opening_reading !== undefined
        ? String(existingObs.opening_reading)
        : ""
    );
    setClosingReading(
      existingObs?.closing_reading !== null && existingObs?.closing_reading !== undefined
        ? String(existingObs.closing_reading)
        : ""
    );
    setRemarks(p.report?.highlights_remarks || "");
    const existingAtts = Array.isArray(p.report?.attachments_json)
      ? p.report.attachments_json
      : [];
    if (existingAtts.length > 0) {
      setEvidenceAttachments(
        existingAtts.map((att: any) => ({
          attachment_id: att.attachment_id || null,
          file_name: att.file_name || "Attachment",
          file_path: att.file_path,
          mime_type: att.mime_type || null,
          size: att.size ?? null,
          label: att.label || "",
          description: att.description || "",
        }))
      );
    } else if (p.report?.source_file_path) {
      setEvidenceAttachments([
        {
          file_name: p.report.source_file_name || "Attachment",
          file_path: p.report.source_file_path,
          label: "Evidence",
          description: "",
        },
      ]);
    } else {
      setEvidenceAttachments([]);
    }
  };

  const computedMeterDiff = useMemo(() => {
    if (entryMethod !== "meter_register") return null;
    if (openingReading === "" || closingReading === "") return null;
    return Number(closingReading) - Number(openingReading);
  }, [entryMethod, openingReading, closingReading]);

  const effectiveNumeric =
    entryMethod === "meter_register"
      ? computedMeterDiff
      : valueNumeric === ""
      ? null
      : Number(valueNumeric);

  const liveConversions = useMemo(() => {
    if (dataState !== "numeric" || effectiveNumeric === null || Number.isNaN(effectiveNumeric)) return [];
    const rules = assignment?.productionItem?.conversion_rules_json || [];
    return rules
      .filter((r) => r.status === "active")
      .map((r) => ({
        symbol: r.target_symbol || r.target_unit_code,
        value: (effectiveNumeric * Number(r.factor)).toFixed(2),
      }));
  }, [assignment, dataState, effectiveNumeric]);

  const handleSubmit = async (action: "draft" | "submit") => {
    if (!activePeriod) return;
    try {
      await submitReport({
        assignmentId,
        data: {
          period_key: activePeriod.period_key,
          period_start_date: activePeriod.period_start_date,
          period_end_date: activePeriod.period_end_date,
          data_state: dataState,
          entry_method: entryMethod,
          value_numeric: entryMethod === "direct" ? valueNumeric : computedMeterDiff,
          opening_reading: entryMethod === "meter_register" ? openingReading : undefined,
          closing_reading: entryMethod === "meter_register" ? closingReading : undefined,
          highlights_remarks: remarks,
          attachments: evidenceAttachments,
          action,
        },
      }).unwrap();
      actionFeedback.success(
        action === "submit"
          ? activePeriod?.report
            ? "Report updated successfully."
            : "Report submitted successfully."
          : "Draft saved."
      );
      setActivePeriod(null);
      refetch();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to save report.");
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-card border border-border rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <Button variant="ghost" size="sm" asChild className="h-7 px-2 text-xs">
            <Link href={`/gcl-producers/${producerId}/reporting/plans/${planId}`}>
              <ArrowLeft className="h-3.5 w-3.5 mr-1" />
              Back to Assigned Productions
            </Link>
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold">{assignment?.productionItem?.name || "Reporting Periods"}</h1>
            {assignment?.productionItem?.code && (
              <Badge variant="outline" className="font-mono text-xs">{assignment.productionItem.code}</Badge>
            )}
            {assignment?.reportingFrequency?.name && (
              <Badge variant="secondary" className="text-xs">{assignment.reportingFrequency.name}</Badge>
            )}
          </div>
          {assignment && (
            <p className="text-xs text-muted-foreground">
              Facility: <strong>{assignment.facility?.name || "All Facilities"}</strong> &middot; Unit:{" "}
              <strong>{assignment.defaultUnit?.symbol || assignment.productionItem?.primaryUnit?.symbol || "—"}</strong>{" "}
              &middot; Timezone: <strong>{assignment.operational_timezone || "Africa/Addis_Ababa"}</strong>
            </p>
          )}
        </div>

        {isDaily && (
          <div className="flex items-center gap-2">
            <Label className="text-xs">Month:</Label>
            <Input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="h-9 w-40 text-xs"
            />
          </div>
        )}
      </div>

      {/* Period Cards Grid */}
      {isLoading ? (
        <div className="text-sm text-muted-foreground p-6">Loading reporting period cards...</div>
      ) : periodCards.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            No reporting periods found in this range.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {periodCards.map((p: any) => {
            const rep = p.report;
            const obs = rep?.observations?.[0];
            const isApproved = rep?.status === "approved";
            const isReturned = rep?.status === "returned";
            const hasExistingEditableReport = Boolean(rep && !isApproved);
            const isOpen = Boolean(p.is_open);
            const isUpcoming = p.window_status === "upcoming";
            const isGrace = p.window_status === "grace";
            const attCount = Array.isArray(rep?.attachments_json) ? rep.attachments_json.length : 0;

            return (
              <Card
                key={p.period_key}
                className={cn(
                  "transition-all flex flex-col justify-between",
                  isApproved
                    ? "border-emerald-400 bg-emerald-50/30 dark:bg-emerald-950/15 shadow-sm"
                    : isReturned
                    ? "border-rose-300 bg-rose-50/30 dark:bg-rose-950/15 shadow-sm"
                    : isOpen && isGrace
                    ? "border-amber-300 bg-amber-50/30 dark:bg-amber-950/15 shadow-sm hover:shadow-md"
                    : isOpen
                    ? "border-emerald-300 shadow-sm hover:shadow-md dark:border-emerald-800"
                    : isUpcoming
                    ? "border-sky-200 bg-sky-50/30 dark:bg-sky-950/10"
                    : "border-border bg-muted/40 opacity-85 shadow-inner"
                )}
              >
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="text-sm font-semibold">{p.period_label}</CardTitle>
                    {isApproved ? (
                      <Badge className="text-[10px] bg-emerald-600 shrink-0">Approved</Badge>
                    ) : isReturned ? (
                      <Badge variant="destructive" className="text-[10px] shrink-0">Returned</Badge>
                    ) : rep?.status === "submitted" ? (
                      <Badge variant="secondary" className="text-[10px] shrink-0">Submitted</Badge>
                    ) : isOpen ? (
                      <Badge className={cn("text-[10px] shrink-0", isGrace ? "bg-amber-600" : "bg-emerald-600")}>
                        {isGrace ? "Grace" : "Open"}
                      </Badge>
                    ) : isUpcoming ? (
                      <Badge variant="outline" className="text-[10px] text-sky-700 border-sky-300 shrink-0">
                        Upcoming
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="text-[10px] shrink-0">Locked</Badge>
                    )}
                  </div>
                  <p className="text-[11px] font-mono text-muted-foreground">
                    Window: {p.window_open_date} &rarr; {p.window_close_date}
                  </p>
                </CardHeader>

                <CardContent className="space-y-3 text-xs">
                  {/* Countdown / Window Status */}
                  <div className="rounded-md border px-2.5 py-2 bg-background/80 flex items-center justify-between">
                    {isApproved || rep?.status === "submitted" ? (
                      <span className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {obs?.data_state === "numeric"
                          ? `Reported: ${obs.value_numeric} ${assignment?.defaultUnit?.symbol || ""}`
                          : `State: ${obs?.data_state || "submitted"}`}
                      </span>
                    ) : isReturned ? (
                      <span className="flex items-center gap-1.5 text-rose-600 font-medium">
                        <RotateCcw className="h-3.5 w-3.5" />
                        Returned for correction
                      </span>
                    ) : isOpen ? (
                      <>
                        <span className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium">
                          <Clock className="h-3.5 w-3.5" />
                          {isGrace ? "Grace window open" : "Reporting open"}
                        </span>
                        <span className="font-mono text-[11px] font-semibold">
                          {p.days_until_close}d left
                        </span>
                      </>
                    ) : isUpcoming ? (
                      <>
                        <span className="flex items-center gap-1.5 text-sky-700 dark:text-sky-400 font-medium">
                          <Calendar className="h-3.5 w-3.5" />
                          Not yet open
                        </span>
                        <span className="font-mono text-[11px] font-semibold">
                          Opens in {p.days_until_open}d
                        </span>
                      </>
                    ) : (
                      <span className="flex items-center gap-1.5 text-muted-foreground">
                        <Lock className="h-3.5 w-3.5" />
                        Window closed / locked
                      </span>
                    )}
                  </div>

                  {(rep?.submitter || rep?.source_sender || attCount > 0) && (
                    <div className="text-[11px] text-muted-foreground space-y-0.5 px-0.5">
                      {(rep?.submitter || rep?.source_sender) && (
                        <p className="flex items-center gap-1 truncate">
                          <UserIcon className="h-3 w-3 shrink-0" />
                          <span className="truncate">
                            {rep.submitter?.full_name || rep.source_sender}
                          </span>
                        </p>
                      )}
                      {attCount > 0 && (
                        <p className="flex items-center gap-1 text-primary">
                          <Paperclip className="h-3 w-3 shrink-0" />
                          <span>{attCount} attachment(s)</span>
                        </p>
                      )}
                    </div>
                  )}

                  <Button
                    size="sm"
                    variant={isOpen || isReturned ? "default" : "outline"}
                    disabled={!isOpen && !isReturned && !rep}
                    className="w-full h-8 text-xs gap-1.5"
                    onClick={() => openPeriodModal(p)}
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    {isApproved
                      ? "View Report"
                      : isReturned
                      ? "Update & Resubmit"
                      : hasExistingEditableReport && isOpen
                      ? "Update Report"
                      : rep
                      ? "View Report"
                      : isOpen
                      ? "Report Period"
                      : "Locked"}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Period Report Modal */}
      <Dialog open={Boolean(activePeriod)} onOpenChange={(o) => !o && setActivePeriod(null)}>
        <DialogContent className="sm:max-w-[560px] max-h-[88vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {assignment?.productionItem?.name} &mdash; {activePeriod?.period_label}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 text-xs">
            {activePeriod?.report?.review_comments && (
              <div className="rounded-lg border border-amber-300 bg-amber-50/70 p-2.5 text-amber-900">
                <strong>Reviewer Comment:</strong> {activePeriod.report.review_comments}
              </div>
            )}

            <div className="space-y-1">
              <Label className="text-xs">Data State</Label>
              <select
                value={dataState}
                onChange={(e) => setDataState(e.target.value as any)}
                disabled={activePeriod?.report?.status === "approved" || (!activePeriod?.is_open && activePeriod?.report?.status !== "returned")}
                className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
              >
                <option value="numeric">Numeric Value</option>
                <option value="blank">Blank (Not Reported)</option>
                {assignment?.productionItem?.allow_status_values && (
                  <option value="not_loaded">Not Loaded</option>
                )}
                <option value="na">N/A</option>
              </select>
            </div>

            {dataState === "numeric" && (
              <div className="space-y-3 border rounded-lg p-3 bg-muted/20">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold flex items-center gap-1.5">
                    <Gauge className="h-3.5 w-3.5" /> Entry Method
                  </Label>
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input type="radio" checked={entryMethod === "direct"} onChange={() => setEntryMethod("direct")} />
                      Direct Quantity
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input type="radio" checked={entryMethod === "meter_register"} onChange={() => setEntryMethod("meter_register")} />
                      Meter Register
                    </label>
                  </div>
                </div>

                {entryMethod === "direct" ? (
                  <div className="space-y-1">
                    <Label className="text-xs">
                      Quantity ({assignment?.defaultUnit?.symbol || assignment?.productionItem?.primaryUnit?.symbol || "unit"})
                    </Label>
                    <Input
                      type="number"
                      step="any"
                      value={valueNumeric}
                      onChange={(e) => setValueNumeric(e.target.value)}
                      onWheel={(e) => (e.currentTarget as HTMLInputElement).blur()}
                      disabled={activePeriod?.report?.status === "approved" || (!activePeriod?.is_open && activePeriod?.report?.status !== "returned")}
                      className="h-9 text-xs"
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs">Opening</Label>
                      <Input
                        type="number"
                        step="any"
                        value={openingReading}
                        onChange={(e) => setOpeningReading(e.target.value)}
                        onWheel={(e) => (e.currentTarget as HTMLInputElement).blur()}
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Closing</Label>
                      <Input
                        type="number"
                        step="any"
                        value={closingReading}
                        onChange={(e) => setClosingReading(e.target.value)}
                        onWheel={(e) => (e.currentTarget as HTMLInputElement).blur()}
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Diff</Label>
                      <Input value={computedMeterDiff ?? ""} readOnly className="h-9 text-xs bg-muted font-mono" />
                    </div>
                  </div>
                )}

                {computedMeterDiff !== null && computedMeterDiff < 0 && (
                  <div className="flex items-center gap-1.5 text-amber-600 text-[11px]">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Closing reading is lower than opening reading; this will be flagged for review.
                  </div>
                )}

                {liveConversions.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-[11px] text-muted-foreground">Equivalents:</span>
                    {liveConversions.map((c, idx) => (
                      <Badge key={idx} variant="outline" className="text-[11px] font-mono">
                        ~{c.value} {c.symbol}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Auto-Captured Reporter Info */}
            <div className="rounded-lg border bg-muted/30 p-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <UserIcon className="h-4 w-4 text-primary shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Reporter (Auto-Captured)
                  </p>
                  <p className="text-xs font-medium text-foreground truncate">
                    {activePeriod?.report?.submitter?.full_name ||
                      session?.user?.name ||
                      "Current User"}{" "}
                    <span className="text-muted-foreground">
                      ({activePeriod?.report?.submitter?.email || session?.user?.email || "—"})
                    </span>
                  </p>
                </div>
              </div>
            </div>

            <LabeledAttachmentInput
              attachments={evidenceAttachments}
              onChange={setEvidenceAttachments}
              title="Evidence / Attachment (Optional)"
              required={false}
            />

            <div className="space-y-1">
              <Label className="text-xs">Highlights / Remarks / Justification</Label>
              <Textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} rows={2} className="text-xs" />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" size="sm" onClick={() => setActivePeriod(null)}>Close</Button>
            {activePeriod?.report?.status !== "approved" &&
              (activePeriod?.is_open || activePeriod?.report?.status === "returned") && (
              <>
                <Button variant="secondary" size="sm" disabled={isSubmitting} onClick={() => handleSubmit("draft")} className="gap-1">
                  <Save className="h-3.5 w-3.5" /> Save Draft
                </Button>
                <Button size="sm" disabled={isSubmitting} onClick={() => handleSubmit("submit")} className="gap-1">
                  <Send className="h-3.5 w-3.5" />
                  {activePeriod?.report ? "Update Report" : "Submit Report"}
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertTriangle,
  Calendar,
  Clock,
  Gauge,
  Lock,
  Save,
  Send,
  User as UserIcon,
} from "lucide-react";
import {
  type GclProductionAssignment,
  useGetGclAssignmentWindowsQuery,
  useSubmitGclAssignmentReportMutation,
} from "@/redux/api/gclApi";
import {
  LabeledAttachmentInput,
  type LabeledAttachmentItem,
} from "@/components/ui/labeled-attachment-input";
import { actionFeedback } from "@/components/action-feedback";
import { cn } from "@/lib/utils";

export function GclDirectReportModal({
  isOpen,
  onClose,
  assignment,
  onSubmitted,
}: {
  isOpen: boolean;
  onClose: () => void;
  assignment: GclProductionAssignment | null;
  onSubmitted?: () => void;
}) {
  const { data: session } = useSession();
  const assignmentId = assignment?.assignment_id || "";

  const isDaily =
    String(assignment?.reportingFrequency?.code || "").toLowerCase() === "daily" ||
    Number(assignment?.reportingFrequency?.interval_days) === 1;

  const [selectedMonth, setSelectedMonth] = useState(() =>
    new Date().toISOString().slice(0, 7)
  );

  const {
    data: periodCards = [],
    isLoading,
    refetch,
  } = useGetGclAssignmentWindowsQuery(
    isDaily ? { assignmentId, month: selectedMonth } : assignmentId,
    { skip: !isOpen || !assignmentId }
  );

  const [submitReport, { isLoading: isSubmitting }] =
    useSubmitGclAssignmentReportMutation();

  const activePeriods = useMemo(() => {
    return periodCards.filter(
      (p: any) =>
        p.report?.status !== "approved" &&
        (p.is_open || p.report?.status === "returned")
    );
  }, [periodCards]);

  const [selectedPeriodKey, setSelectedPeriodKey] = useState("");
  const activePeriod = useMemo(
    () =>
      activePeriods.find((p: any) => p.period_key === selectedPeriodKey) ||
      activePeriods[0] ||
      null,
    [activePeriods, selectedPeriodKey]
  );

  const [dataState, setDataState] = useState<"numeric" | "blank" | "not_loaded" | "na">("numeric");
  const [entryMethod, setEntryMethod] = useState<"direct" | "meter_register">("direct");
  const [valueNumeric, setValueNumeric] = useState("");
  const [openingReading, setOpeningReading] = useState("");
  const [closingReading, setClosingReading] = useState("");
  const [remarks, setRemarks] = useState("");
  const [evidenceAttachments, setEvidenceAttachments] = useState<LabeledAttachmentItem[]>([]);

  useEffect(() => {
    if (!isOpen) {
      setSelectedPeriodKey("");
      return;
    }
    if (
      activePeriods.length > 0 &&
      !activePeriods.some((p: any) => p.period_key === selectedPeriodKey)
    ) {
      setSelectedPeriodKey(activePeriods[0].period_key);
    }
  }, [isOpen, activePeriods, selectedPeriodKey]);

  useEffect(() => {
    if (!activePeriod) return;
    const existingObs = activePeriod.report?.observations?.[0];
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
    setRemarks(activePeriod.report?.highlights_remarks || "");
    const existingAtts = Array.isArray(activePeriod.report?.attachments_json)
      ? activePeriod.report.attachments_json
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
    } else if (activePeriod.report?.source_file_path) {
      setEvidenceAttachments([
        {
          file_name: activePeriod.report.source_file_name || "Attachment",
          file_path: activePeriod.report.source_file_path,
          label: "Evidence",
          description: "",
        },
      ]);
    } else {
      setEvidenceAttachments([]);
    }
  }, [activePeriod?.period_key]);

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
    if (
      dataState !== "numeric" ||
      effectiveNumeric === null ||
      Number.isNaN(effectiveNumeric)
    ) {
      return [];
    }
    const rules = assignment?.productionItem?.conversion_rules_json || [];
    return rules
      .filter((r) => r.status === "active")
      .map((r) => ({
        symbol: r.target_symbol || r.target_unit_code,
        value: (effectiveNumeric * Number(r.factor)).toFixed(2),
      }));
  }, [assignment, dataState, effectiveNumeric]);

  if (!assignment) return null;

  const handleSubmit = async (action: "draft" | "submit") => {
    if (!activePeriod) return;
    try {
      await submitReport({
        assignmentId: assignment.assignment_id,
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
          ? activePeriod.report
            ? "Report updated successfully."
            : "Report submitted successfully."
          : "Draft saved."
      );
      refetch();
      onSubmitted?.();
      onClose();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to save report.");
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-[640px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base font-bold">
            {assignment.productionItem?.name} &mdash; Direct Period Reporting
          </DialogTitle>
          <DialogDescription className="text-xs">
            Facility: {assignment.facility?.name || "All Facilities"} &bull; Frequency:{" "}
            {assignment.reportingFrequency?.name || "Daily"} &bull; Unit:{" "}
            {assignment.defaultUnit?.symbol ||
              assignment.productionItem?.primaryUnit?.symbol ||
              "—"}
          </DialogDescription>
        </DialogHeader>

        {isDaily && (
          <div className="flex items-center justify-between gap-2 rounded-lg border bg-muted/30 px-3 py-2">
            <Label className="text-xs">Select Month</Label>
            <Input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="h-8 w-40 text-xs"
            />
          </div>
        )}

        {isLoading ? (
          <div className="py-8 text-center text-xs text-muted-foreground">
            Loading active reporting periods...
          </div>
        ) : activePeriods.length === 0 ? (
          <div className="rounded-xl border border-dashed p-8 text-center space-y-2">
            <Lock className="h-8 w-8 mx-auto text-muted-foreground" />
            <p className="text-sm font-semibold">No Active Reporting Period Available</p>
            <p className="text-xs text-muted-foreground">
              All reporting windows for this production item are currently locked or already approved.
            </p>
            <div className="pt-2">
              <Button variant="outline" size="sm" onClick={onClose}>
                Close
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            {/* Active Period Selector List */}
            <div className="space-y-2">
              <Label className="text-xs font-semibold flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-emerald-600" />
                Select Active Period ({activePeriods.length} Available)
              </Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1">
                {activePeriods.map((p: any) => {
                  const selected = activePeriod?.period_key === p.period_key;
                  const isReturned = p.report?.status === "returned";
                  const isGrace = p.window_status === "grace";
                  return (
                    <button
                      key={p.period_key}
                      type="button"
                      onClick={() => setSelectedPeriodKey(p.period_key)}
                      className={cn(
                        "rounded-lg border p-2.5 text-left transition-all text-xs space-y-1",
                        selected
                          ? "border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30 ring-1 ring-emerald-600"
                          : "border-border hover:bg-muted/40"
                      )}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-semibold truncate">{p.period_label}</span>
                        <Badge
                          variant={isReturned ? "destructive" : "default"}
                          className={cn(
                            "text-[10px] shrink-0",
                            !isReturned && (isGrace ? "bg-amber-600" : "bg-emerald-600")
                          )}
                        >
                          {isReturned ? "Returned" : isGrace ? "Grace" : "Open"}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground font-mono">
                        <span>
                          {p.window_open_date} → {p.window_close_date}
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-emerald-700 dark:text-emerald-400">
                          <Clock className="h-3 w-3" /> {p.days_until_close}d left
                        </span>
                      </div>
                      {p.report && (
                        <div className="text-[10px] text-amber-700 dark:text-amber-400 font-medium">
                          Existing report ({p.report.status}) — Click to update
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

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
                className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
              >
                <option value="numeric">Numeric Value</option>
                <option value="blank">Blank (Not Reported)</option>
                {assignment.productionItem?.allow_status_values && (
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
                      <input
                        type="radio"
                        checked={entryMethod === "direct"}
                        onChange={() => setEntryMethod("direct")}
                      />
                      Direct Quantity
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        checked={entryMethod === "meter_register"}
                        onChange={() => setEntryMethod("meter_register")}
                      />
                      Meter Register
                    </label>
                  </div>
                </div>

                {entryMethod === "direct" ? (
                  <div className="space-y-1">
                    <Label className="text-xs">
                      Quantity (
                      {assignment.defaultUnit?.symbol ||
                        assignment.productionItem?.primaryUnit?.symbol ||
                        "unit"}
                      )
                    </Label>
                    <Input
                      type="number"
                      step="any"
                      value={valueNumeric}
                      onChange={(e) => setValueNumeric(e.target.value)}
                      onWheel={(e) => (e.currentTarget as HTMLInputElement).blur()}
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
                      <Input
                        value={computedMeterDiff ?? ""}
                        readOnly
                        className="h-9 text-xs bg-muted font-mono"
                      />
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
            <div className="rounded-lg border bg-muted/30 p-3 flex items-center gap-2 min-w-0">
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

            <LabeledAttachmentInput
              attachments={evidenceAttachments}
              onChange={setEvidenceAttachments}
              title="Evidence / Attachment (Optional)"
              required={false}
            />

            <div className="space-y-1">
              <Label className="text-xs">Highlights / Remarks / Justification</Label>
              <Textarea
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                rows={2}
                className="text-xs"
              />
            </div>

            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" size="sm" onClick={onClose}>
                Close
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isSubmitting}
                onClick={() => handleSubmit("draft")}
                className="gap-1"
              >
                <Save className="h-3.5 w-3.5" /> Save Draft
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={isSubmitting}
                onClick={() => handleSubmit("submit")}
                className="gap-1 bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                <Send className="h-3.5 w-3.5" />
                {activePeriod?.report ? "Update Report" : "Submit Report"}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

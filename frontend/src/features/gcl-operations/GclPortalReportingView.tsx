"use client";

import { useState, useMemo, useEffect } from "react";
import {
  Clock,
  Lock,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  Send,
  Save,
  Calendar,
  Gauge,
} from "lucide-react";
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
  GclProductionAssignment,
  useGetGclReportingPlansQuery,
  useGetGclAssignmentsQuery,
  useGetGclAssignmentWindowsQuery,
  useSubmitGclAssignmentReportMutation,
} from "@/redux/api/gclApi";
import { cn } from "@/lib/utils";

export default function GclPortalReportingView({ producerId }: { producerId: string }) {
  const { data: plans = [], isLoading: loadingPlans } = useGetGclReportingPlansQuery();
  const initiatedPlans = useMemo(
    () => plans.filter((p) => p.status === "initiated" || p.status === "closed"),
    [plans]
  );

  const [selectedPlanId, setSelectedPlanId] = useState<string>("");
  useEffect(() => {
    if (!selectedPlanId && initiatedPlans.length > 0) {
      const active = initiatedPlans.find((p) => p.status === "initiated") || initiatedPlans[0];
      setSelectedPlanId(active.plan_id);
    }
  }, [initiatedPlans, selectedPlanId]);

  const { data: assignments = [], isLoading: loadingAssignments, refetch } = useGetGclAssignmentsQuery(
    { plan_id: selectedPlanId, gcl_producer_id: producerId },
    { skip: !selectedPlanId }
  );

  const [frequencyFilter, setFrequencyFilter] = useState("");
  const [facilityFilter, setFacilityFilter] = useState("");

  const filteredAssignments = useMemo(() => {
    return assignments.filter((a) => {
      if (frequencyFilter && a.reporting_frequency_id !== frequencyFilter) return false;
      if (facilityFilter && (a.facility_id || "all") !== facilityFilter) return false;
      return true;
    });
  }, [assignments, frequencyFilter, facilityFilter]);

  const uniqueFrequencies = useMemo(() => {
    const map = new Map<string, string>();
    assignments.forEach((a) => {
      if (a.reportingFrequency) map.set(a.reportingFrequency.frequency_id, a.reportingFrequency.name);
    });
    return Array.from(map.entries());
  }, [assignments]);

  const uniqueFacilities = useMemo(() => {
    const map = new Map<string, string>();
    assignments.forEach((a) => {
      map.set(a.facility_id || "all", a.facility?.name || "All Facilities");
    });
    return Array.from(map.entries());
  }, [assignments]);

  // Report Modal State
  const [activeAssignment, setActiveAssignment] = useState<GclProductionAssignment | null>(null);
  const { data: windows = [] } = useGetGclAssignmentWindowsQuery(
    activeAssignment?.assignment_id || "",
    { skip: !activeAssignment }
  );
  const [submitReport, { isLoading: isSubmitting }] = useSubmitGclAssignmentReportMutation();

  const [periodKey, setPeriodKey] = useState("");
  const [dataState, setDataState] = useState<"numeric" | "blank" | "not_loaded" | "na">("numeric");
  const [entryMethod, setEntryMethod] = useState<"direct" | "meter_register">("direct");
  const [valueNumeric, setValueNumeric] = useState("");
  const [openingReading, setOpeningReading] = useState("");
  const [closingReading, setClosingReading] = useState("");
  const [remarks, setRemarks] = useState("");
  const [sourceSender, setSourceSender] = useState("");
  const [sourceFileName, setSourceFileName] = useState("");

  const openReportModal = (a: GclProductionAssignment) => {
    setActiveAssignment(a);
    setPeriodKey(a.window_state?.period_key || "");
    setDataState("numeric");
    setEntryMethod("direct");
    setValueNumeric("");
    setOpeningReading("");
    setClosingReading("");
    setRemarks(a.current_report?.highlights_remarks || "");
    setSourceSender(a.current_report?.source_sender || "");
    setSourceFileName(a.current_report?.source_file_name || "");
  };

  const selectedWindowRow = useMemo(
    () => windows.find((w: any) => w.period_key === periodKey) || null,
    [windows, periodKey]
  );

  const computedMeterDiff = useMemo(() => {
    if (entryMethod !== "meter_register") return null;
    if (openingReading === "" || closingReading === "") return null;
    return Number(closingReading) - Number(openingReading);
  }, [entryMethod, openingReading, closingReading]);

  const effectiveNumeric = entryMethod === "meter_register" ? computedMeterDiff : (valueNumeric === "" ? null : Number(valueNumeric));

  const liveConversions = useMemo(() => {
    if (dataState !== "numeric" || effectiveNumeric === null || Number.isNaN(effectiveNumeric)) return [];
    const rules = activeAssignment?.productionItem?.conversion_rules_json || [];
    return rules
      .filter((r) => r.status === "active")
      .map((r) => ({
        symbol: r.target_symbol || r.target_unit_code,
        value: (effectiveNumeric * Number(r.factor)).toFixed(2),
      }));
  }, [activeAssignment, dataState, effectiveNumeric]);

  const handleSubmit = async (action: "draft" | "submit") => {
    if (!activeAssignment) return;
    try {
      await submitReport({
        assignmentId: activeAssignment.assignment_id,
        data: {
          period_key: periodKey || activeAssignment.window_state?.period_key,
          period_start_date: selectedWindowRow?.period_start_date || activeAssignment.window_state?.period_start_date,
          period_end_date: selectedWindowRow?.period_end_date || activeAssignment.window_state?.period_end_date,
          data_state: dataState,
          entry_method: entryMethod,
          value_numeric: entryMethod === "direct" ? valueNumeric : computedMeterDiff,
          opening_reading: entryMethod === "meter_register" ? openingReading : undefined,
          closing_reading: entryMethod === "meter_register" ? closingReading : undefined,
          highlights_remarks: remarks,
          source_sender: sourceSender,
          source_file_name: sourceFileName,
          action,
        },
      }).unwrap();
      actionFeedback.success(action === "submit" ? "Report submitted & locked." : "Draft saved.");
      setActiveAssignment(null);
      refetch();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to save report.");
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Plan Selector */}
      <div className="bg-card border border-border rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight">GCL Production Reporting</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Submit frequency-configured production observations within each active reporting window.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedPlanId}
            onChange={(e) => setSelectedPlanId(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs font-medium min-w-[240px]"
          >
            {initiatedPlans.length === 0 && <option value="">No initiated plans</option>}
            {initiatedPlans.map((p) => (
              <option key={p.plan_id} value={p.plan_id}>
                {p.title} ({p.status})
              </option>
            ))}
          </select>
          <select
            value={frequencyFilter}
            onChange={(e) => setFrequencyFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
          >
            <option value="">All Frequencies</option>
            {uniqueFrequencies.map(([id, name]) => (
              <option key={id} value={id}>{name}</option>
            ))}
          </select>
          <select
            value={facilityFilter}
            onChange={(e) => setFacilityFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
          >
            <option value="">All Facilities</option>
            {uniqueFacilities.map(([id, name]) => (
              <option key={id} value={id}>{name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Assigned Production Cards */}
      {loadingPlans || loadingAssignments ? (
        <div className="text-sm text-muted-foreground p-6">Loading assigned production items...</div>
      ) : filteredAssignments.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            No production items assigned for this plan yet.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredAssignments.map((a) => {
            const ws = a.window_state;
            const rep = a.current_report;
            const isLockedSubmitted = Boolean(rep?.locked_at && rep.status !== "returned");
            const isOpen = Boolean(ws?.is_open) && !isLockedSubmitted;
            const isUpcoming = ws?.window_status === "upcoming";

            return (
              <Card
                key={a.assignment_id}
                className={cn(
                  "transition-all",
                  isOpen
                    ? "border-emerald-300 shadow-sm hover:shadow-md dark:border-emerald-800"
                    : isUpcoming
                    ? "border-sky-200 bg-sky-50/30 dark:bg-sky-950/10"
                    : "border-border bg-muted/30 opacity-90 shadow-inner"
                )}
              >
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <Badge variant="outline" className="text-[10px] font-mono">
                        {a.productionItem?.code}
                      </Badge>
                      <CardTitle className="text-sm font-semibold leading-snug">
                        {a.productionItem?.name}
                      </CardTitle>
                    </div>
                    <Badge variant="secondary" className="text-[11px] shrink-0">
                      {a.reportingFrequency?.name}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span>Facility: <strong className="text-foreground">{a.facility?.name || "All"}</strong></span>
                    <span>Unit: <strong className="text-foreground">{a.defaultUnit?.symbol || a.productionItem?.primaryUnit?.symbol || "—"}</strong></span>
                  </div>

                  {/* Window Countdown / Status */}
                  <div className="rounded-lg border px-3 py-2 flex items-center justify-between bg-background/80">
                    <div className="flex items-center gap-1.5">
                      {isLockedSubmitted ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          <span className="font-medium capitalize text-emerald-700 dark:text-emerald-400">
                            {rep?.status} (Locked)
                          </span>
                        </>
                      ) : isOpen ? (
                        <>
                          <Clock className="h-3.5 w-3.5 text-emerald-600" />
                          <span className="font-medium text-emerald-700 dark:text-emerald-400">
                            {ws?.window_status === "grace" ? "Grace Window Open" : "Window Open"}
                          </span>
                        </>
                      ) : isUpcoming ? (
                        <>
                          <Calendar className="h-3.5 w-3.5 text-sky-600" />
                          <span className="font-medium text-sky-700 dark:text-sky-400">
                            Opens in {ws?.days_until_open}d
                          </span>
                        </>
                      ) : (
                        <>
                          <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                          <span className="font-medium text-muted-foreground">Window Locked</span>
                        </>
                      )}
                    </div>
                    {isOpen && ws && (
                      <span className="text-[11px] font-mono text-muted-foreground">
                        {ws.days_until_close}d left
                      </span>
                    )}
                  </div>

                  <div className="text-[11px] text-muted-foreground flex items-center justify-between">
                    <span>Period: {ws?.period_label}</span>
                  </div>

                  <Button
                    size="sm"
                    variant={isOpen ? "default" : "outline"}
                    className="w-full h-8 text-xs gap-1.5"
                    onClick={() => openReportModal(a)}
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    {isLockedSubmitted ? "View / Select Opened Period" : isOpen ? "Enter & Submit Report" : "Check Opened Periods"}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Period Report Entry Modal */}
      <Dialog open={Boolean(activeAssignment)} onOpenChange={(o) => !o && setActiveAssignment(null)}>
        <DialogContent className="sm:max-w-[560px] max-h-[88vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{activeAssignment?.productionItem?.name}</DialogTitle>
          </DialogHeader>

          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Reporting Period</Label>
                <select
                  value={periodKey}
                  onChange={(e) => setPeriodKey(e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  {windows.map((w: any) => (
                    <option key={w.period_key} value={w.period_key}>
                      {w.period_label} {w.is_open ? "(Open)" : "(Locked)"}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Data State</Label>
                <select
                  value={dataState}
                  onChange={(e) => setDataState(e.target.value as any)}
                  className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  <option value="numeric">Numeric Value</option>
                  <option value="blank">Blank (Not Reported)</option>
                  {activeAssignment?.productionItem?.allow_status_values && (
                    <option value="not_loaded">Not Loaded</option>
                  )}
                  <option value="na">N/A</option>
                </select>
              </div>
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
                      Quantity ({activeAssignment?.defaultUnit?.symbol || activeAssignment?.productionItem?.primaryUnit?.symbol || "unit"})
                    </Label>
                    <Input
                      type="number"
                      step="any"
                      value={valueNumeric}
                      onChange={(e) => setValueNumeric(e.target.value)}
                      onWheel={(e) => (e.currentTarget as HTMLInputElement).blur()}
                      placeholder="Enter reported quantity (0 requires justification)"
                      className="h-9 text-xs"
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs">Opening Reading</Label>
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
                      <Label className="text-xs">Closing Reading</Label>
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
                      <Label className="text-xs">Computed Diff</Label>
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

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Source Email / Sender</Label>
                <Input value={sourceSender} onChange={(e) => setSourceSender(e.target.value)} placeholder="e.g. GCL Operations" className="h-8 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Source Workbook Filename</Label>
                <Input value={sourceFileName} onChange={(e) => setSourceFileName(e.target.value)} placeholder="e.g. Production Daily Report.xlsx" className="h-8 text-xs" />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Highlights / Remarks / Justification</Label>
              <Textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} rows={2} className="text-xs" />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" size="sm" onClick={() => setActiveAssignment(null)}>Cancel</Button>
            <Button variant="secondary" size="sm" disabled={isSubmitting} onClick={() => handleSubmit("draft")} className="gap-1">
              <Save className="h-3.5 w-3.5" /> Save Draft
            </Button>
            <Button size="sm" disabled={isSubmitting} onClick={() => handleSubmit("submit")} className="gap-1">
              <Send className="h-3.5 w-3.5" /> Submit &amp; Lock
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

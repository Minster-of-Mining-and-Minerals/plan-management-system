"use client";

import React, { useEffect, useMemo, useState } from "react";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertTriangle,
  Calendar,
  Clock,
  Factory,
  Lock,
  RefreshCw,
  Send,
} from "lucide-react";
import {
  useGetAssignmentByIdQuery,
  useGetReportingHierarchyQuery,
  useSubmitReportMutation,
} from "@/redux/api/productionApi";
import { useGetCompanyStructuresQuery } from "@/redux/api/companyApi";
import type { CompanyProductionAssignment } from "@/redux/types/production";
import {
  LabeledAttachmentInput,
  type LabeledAttachmentItem,
} from "@/components/ui/labeled-attachment-input";
import { actionFeedback } from "@/components/action-feedback";
import { cn } from "@/lib/utils";

interface ActivePeriodOption {
  key: string;
  label: string;
  startDate: string;
  endDate: string;
  accessStatus: string;
  targetPeriodId?: string;
  targetQuantity?: number | null;
  existingReport?: any;
  daysLeft?: number | null;
}

export function CompanyDirectReportModal({
  isOpen,
  onClose,
  assignment,
  companyId,
}: {
  isOpen: boolean;
  onClose: () => void;
  assignment: CompanyProductionAssignment | null;
  companyId: string;
}) {
  const assignmentId = assignment?.assignment_id || "";

  const { data: detailBundle, refetch: refetchDetail } = useGetAssignmentByIdQuery(
    assignmentId,
    { skip: !isOpen || !assignmentId }
  );
  const { data: hierarchyData, isLoading: hierarchyLoading } =
    useGetReportingHierarchyQuery(
      { assignmentId },
      { skip: !isOpen || !assignmentId }
    );
  const { data: structures = [] } = useGetCompanyStructuresQuery(
    { company_id: companyId },
    { skip: !isOpen || !companyId }
  );

  const [submitReport, { isLoading: isSubmitting }] = useSubmitReportMutation();

  const activePeriods = useMemo<ActivePeriodOption[]>(() => {
    const root = hierarchyData?.hierarchy;
    if (!root) return [];
    const list: ActivePeriodOption[] = [];
    const walk = (node: any) => {
      if (!node) return;
      if (
        node.startDate &&
        node.endDate &&
        (!Array.isArray(node.children) || node.children.length === 0)
      ) {
        const cls = node.classification || node;
        const status = String(cls.status || node.accessStatus || "");
        const isAccessible =
          typeof cls.isAccessible === "boolean"
            ? cls.isAccessible
            : typeof node.isAccessible === "boolean"
            ? node.isAccessible
            : status === "CURRENT" ||
              status === "OPEN" ||
              status === "GRACE_PERIOD" ||
              status === "AVAILABLE_PAST";

        if (isAccessible) {
          list.push({
            key: `${node.startDate}_${node.endDate}`,
            label: node.label || `${node.startDate} → ${node.endDate}`,
            startDate: node.startDate,
            endDate: node.endDate,
            accessStatus: status || "OPEN",
            targetPeriodId: node.targetPeriodId || node.target_period_id || undefined,
            targetQuantity:
              node.targetQuantity !== undefined ? node.targetQuantity : null,
            existingReport: node.report || node.existingReport || null,
            daysLeft:
              cls.daysRemaining ?? cls.windowDetails?.daysRemaining ?? null,
          });
        }
      }
      if (Array.isArray(node.children)) {
        node.children.forEach(walk);
      }
    };
    walk(root);
    return list;
  }, [hierarchyData]);

  const [selectedKey, setSelectedKey] = useState("");
  const selectedPeriod = useMemo(
    () => activePeriods.find((p) => p.key === selectedKey) || activePeriods[0] || null,
    [activePeriods, selectedKey]
  );

  const [reportDate, setReportDate] = useState("");
  const [reportQuantity, setReportQuantity] = useState("");
  const [selectedDeptId, setSelectedDeptId] = useState("none");
  const [reportNotes, setReportNotes] = useState("");
  const [reportRevisionReason, setReportRevisionReason] = useState("");
  const [evidenceAttachments, setEvidenceAttachments] = useState<LabeledAttachmentItem[]>([]);

  useEffect(() => {
    if (!isOpen) {
      setSelectedKey("");
      return;
    }
    if (activePeriods.length > 0 && !activePeriods.some((p) => p.key === selectedKey)) {
      setSelectedKey(activePeriods[0].key);
    }
  }, [isOpen, activePeriods, selectedKey]);

  const existingReport = selectedPeriod?.existingReport;
  const isReportUpdate = Boolean(existingReport);
  const currentVersionNumber = existingReport?.version_number || 1;
  const existingReportQuantity =
    existingReport?.quantity_reported != null
      ? Number(existingReport.quantity_reported)
      : null;

  useEffect(() => {
    if (!selectedPeriod) return;
    setReportDate(selectedPeriod.endDate || selectedPeriod.startDate);
    if (selectedPeriod.existingReport) {
      const r = selectedPeriod.existingReport;
      setReportQuantity(
        r.quantity_reported != null ? String(r.quantity_reported) : ""
      );
      setSelectedDeptId(r.company_structure_id || "none");
      setReportNotes(r.notes || "");
      setReportRevisionReason("");
      const atts = Array.isArray(r.evidence_attachments)
        ? r.evidence_attachments
        : [];
      setEvidenceAttachments(atts);
    } else {
      setReportQuantity("");
      setSelectedDeptId("none");
      setReportNotes("");
      setReportRevisionReason("");
      setEvidenceAttachments([]);
    }
  }, [selectedPeriod?.key]);

  if (!assignment) return null;

  const approvedTarget = (detailBundle?.targets || assignment.targets || []).find(
    (t: any) => t.status === "approved" || t.status === "published"
  );
  const unitSymbol =
    assignment.defaultReportingUnit?.symbol ||
    detailBundle?.defaultReportingUnit?.symbol ||
    "unit";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPeriod) return;
    const qty = parseFloat(reportQuantity);
    if (Number.isNaN(qty) || qty < 0) {
      actionFeedback.error("Please enter a valid non-negative quantity.");
      return;
    }
    if (qty === 0 && !reportNotes.trim()) {
      actionFeedback.error(
        "Please provide a narration or justification explaining why no production occurred (0 actual)."
      );
      return;
    }
    if (isReportUpdate && !reportRevisionReason.trim()) {
      actionFeedback.error(
        "Please provide a reason explaining this monthly report revision."
      );
      return;
    }
    if (evidenceAttachments.some((a) => !a.label.trim() || !a.description.trim())) {
      actionFeedback.error(
        "Each attachment must include both a display label and a description of its relation to the report."
      );
      return;
    }

    try {
      await submitReport({
        assignment_id: assignment.assignment_id,
        report_date: reportDate,
        quantity_reported: qty,
        reported_unit_id: assignment.default_reporting_unit_id || "",
        company_structure_id:
          selectedDeptId && selectedDeptId !== "none" ? selectedDeptId : null,
        target_period_id: selectedPeriod.targetPeriodId,
        period_label: selectedPeriod.label,
        notes: reportNotes,
        evidence_attachments: evidenceAttachments,
        revision_reason: isReportUpdate ? reportRevisionReason.trim() : undefined,
        parent_report_id:
          isReportUpdate && existingReport?.report_id
            ? existingReport.report_id
            : undefined,
      } as any).unwrap();

      actionFeedback.success(
        isReportUpdate
          ? `Revision v${currentVersionNumber + 1} for ${qty} ${unitSymbol} submitted for review.`
          : `Production actual of ${qty} ${unitSymbol} successfully recorded.`
      );
      refetchDetail();
      onClose();
    } catch (err: any) {
      actionFeedback.error(
        err?.data?.message || err?.message || "Failed to submit production report."
      );
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold">
            {isReportUpdate ? (
              <>
                <RefreshCw className="h-5 w-5 text-amber-600" />
                <span>
                  Update Production Report (v{currentVersionNumber + 1}) &mdash;{" "}
                  {assignment.productionItem?.name}
                </span>
              </>
            ) : (
              <>
                <Factory className="h-5 w-5 text-primary" />
                <span>
                  Submit Production Actual &mdash; {assignment.productionItem?.name}
                </span>
              </>
            )}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {assignment.reportingFrequency?.name || "Periodic"} Schedule &bull;{" "}
            {assignment.license?.license_number || "No License"}
            {approvedTarget ? ` • Target v${approvedTarget.version_number}` : ""}
          </DialogDescription>
        </DialogHeader>

        {hierarchyLoading ? (
          <div className="py-8 text-center text-xs text-muted-foreground">
            Loading active reporting periods...
          </div>
        ) : activePeriods.length === 0 ? (
          <div className="rounded-xl border border-dashed p-8 text-center space-y-2">
            <Lock className="h-8 w-8 mx-auto text-muted-foreground" />
            <p className="text-sm font-semibold">No Active Reporting Period Available</p>
            <p className="text-xs text-muted-foreground">
              All scheduled reporting windows for this production item are currently locked or outside their active window.
            </p>
            <div className="pt-2">
              <Button variant="outline" size="sm" onClick={onClose}>
                Close
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Active Period Selector List */}
            <div className="space-y-2">
              <Label className="text-xs font-semibold flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-emerald-600" />
                Select Active Reporting Period ({activePeriods.length} Open)
              </Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1">
                {activePeriods.map((p) => {
                  const selected = selectedPeriod?.key === p.key;
                  return (
                    <button
                      key={p.key}
                      type="button"
                      onClick={() => setSelectedKey(p.key)}
                      className={cn(
                        "rounded-lg border p-2.5 text-left transition-all text-xs space-y-1",
                        selected
                          ? "border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30 ring-1 ring-emerald-600"
                          : "border-border hover:bg-muted/40"
                      )}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-semibold truncate">{p.label}</span>
                        <Badge
                          variant={p.accessStatus === "GRACE_PERIOD" ? "secondary" : "default"}
                          className={cn(
                            "text-[10px] shrink-0",
                            p.accessStatus !== "GRACE_PERIOD" && "bg-emerald-600"
                          )}
                        >
                          {p.accessStatus === "GRACE_PERIOD" ? "Grace" : "Open"}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground font-mono">
                        <span>
                          {p.startDate} → {p.endDate}
                        </span>
                        {p.daysLeft != null && (
                          <span className="inline-flex items-center gap-0.5 text-emerald-700 dark:text-emerald-400">
                            <Clock className="h-3 w-3" /> {p.daysLeft}d
                          </span>
                        )}
                      </div>
                      {p.existingReport && (
                        <div className="text-[10px] text-amber-700 dark:text-amber-400 font-medium">
                          Reported: {p.existingReport.quantity_reported} {unitSymbol} (Click to revise)
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {selectedPeriod?.targetQuantity != null && (
              <div className="rounded-lg border bg-muted/30 px-3 py-2 text-xs flex items-center justify-between">
                <span className="text-muted-foreground">Period Target:</span>
                <span className="font-mono font-bold">
                  {Number(selectedPeriod.targetQuantity).toLocaleString()} {unitSymbol}
                </span>
              </div>
            )}

            {isReportUpdate && (
              <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/40 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                <div className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                  <span>
                    Audit-Tracked Revision (Baseline: {existingReportQuantity?.toLocaleString()} {unitSymbol})
                  </span>
                </div>
                <p className="text-[11px]">
                  This submission generates Version v{currentVersionNumber + 1} for Federal Ministry review.
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Report Date</Label>
                <Input
                  type="date"
                  value={reportDate}
                  readOnly
                  className="h-9 text-xs font-mono bg-muted/40 cursor-not-allowed"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">
                  {isReportUpdate ? "Revised" : "Actual Extracted"} Quantity ({unitSymbol})
                </Label>
                <div className="relative">
                  <Input
                    type="number"
                    step="any"
                    min="0"
                    placeholder="e.g. 85.5"
                    value={reportQuantity}
                    onChange={(e) => setReportQuantity(e.target.value)}
                    onWheel={(e) => (e.currentTarget as HTMLInputElement).blur()}
                    className="h-9 text-xs font-mono pr-14 font-semibold"
                    required
                  />
                  <span className="absolute right-3 top-2.5 text-xs font-mono text-muted-foreground">
                    {unitSymbol}
                  </span>
                </div>
              </div>
            </div>

            {isReportUpdate && (
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                  Reason for Monthly Revision <span className="text-rose-500">*</span>
                </Label>
                <Textarea
                  required
                  placeholder="Provide a mandatory explanation for updating the reported figure..."
                  value={reportRevisionReason}
                  onChange={(e) => setReportRevisionReason(e.target.value)}
                  className="text-xs h-20 border-amber-300 dark:border-amber-800"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Reporting Department (Optional)</Label>
              <Select value={selectedDeptId} onValueChange={setSelectedDeptId}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Company HQ / Entire Concession" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Company HQ / Concession Root</SelectItem>
                  {structures.map((s) => (
                    <SelectItem key={s.company_structure_id} value={s.company_structure_id}>
                      {s.name} (Level {s.level})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">
                Notes / Shift Details{" "}
                {parseFloat(reportQuantity) === 0 && (
                  <span className="text-rose-500">* (Required for 0 quantity)</span>
                )}
              </Label>
              <Textarea
                required={parseFloat(reportQuantity) === 0}
                placeholder={
                  parseFloat(reportQuantity) === 0
                    ? "Explain why no production occurred for this period..."
                    : "Log production batch, pit location, operational shift notes..."
                }
                value={reportNotes}
                onChange={(e) => setReportNotes(e.target.value)}
                className="text-xs h-20"
              />
            </div>

            <LabeledAttachmentInput
              attachments={evidenceAttachments}
              onChange={setEvidenceAttachments}
              title="Supporting Documents & Evidence (Optional)"
            />

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={onClose} className="text-xs h-8">
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  isSubmitting ||
                  !reportQuantity ||
                  (isReportUpdate && !reportRevisionReason.trim())
                }
                className={cn(
                  "text-xs h-8 gap-1.5 text-white",
                  isReportUpdate
                    ? "bg-amber-600 hover:bg-amber-700"
                    : "bg-emerald-600 hover:bg-emerald-700"
                )}
              >
                {isReportUpdate ? (
                  <RefreshCw className="h-3.5 w-3.5" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                {isSubmitting
                  ? "Submitting..."
                  : isReportUpdate
                  ? `Submit Revision (v${currentVersionNumber + 1})`
                  : "Submit Production Actual"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

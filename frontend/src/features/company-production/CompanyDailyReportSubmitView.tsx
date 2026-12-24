"use client";

import { useState, useMemo, useEffect } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { useSession } from "next-auth/react";
import {
  Factory,
  FilePlus2,
  Calendar,
  Scale,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  Info,
  Clock,
  Sparkles,
  Lock,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import Loading01 from "@/features/template/component/Loading/Loading01";
import { CompanyProductionTabsHeader } from "./CompanyProductionTabsHeader";
import {
  useGetAssignmentsQuery,
  useSubmitReportMutation,
  useGetReportingHierarchyQuery,
  useGetDailyReportingMatrixQuery,
} from "@/redux/api/productionApi";
import type { CompanyProductionAssignment, ProductionItemUnit } from "@/redux/types/production";
import {
  LabeledAttachmentInput,
  type LabeledAttachmentItem,
} from "@/components/ui/labeled-attachment-input";

function getISOWeekBounds(weekStr: string): { startDate: string; endDate: string; label: string } | null {
  if (!weekStr || !weekStr.includes("-W")) return null;
  const [yearStr, wStr] = weekStr.split("-W");
  const year = parseInt(yearStr, 10);
  const week = parseInt(wStr, 10);
  if (isNaN(year) || isNaN(week)) return null;

  // Jan 4th is always in week 1 in ISO 8601
  const simple = new Date(Date.UTC(year, 0, 4));
  const dayOfWeek = simple.getUTCDay() || 7;
  const isoMonday = new Date(simple.getTime() - (dayOfWeek - 1) * 86400000 + (week - 1) * 7 * 86400000);
  const isoSunday = new Date(isoMonday.getTime() + 6 * 86400000);

  return {
    startDate: isoMonday.toISOString().slice(0, 10),
    endDate: isoSunday.toISOString().slice(0, 10),
    label: weekStr,
  };
}

function getMonthBounds(monthStr: string): { startDate: string; endDate: string; label: string } | null {
  if (!monthStr || !monthStr.includes("-")) return null;
  const [yearStr, mStr] = monthStr.split("-");
  const year = parseInt(yearStr, 10);
  const month = parseInt(mStr, 10);
  if (isNaN(year) || isNaN(month)) return null;

  const startDate = `${yearStr}-${mStr.padStart(2, "0")}-01`;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const endDate = `${yearStr}-${mStr.padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;

  return {
    startDate,
    endDate,
    label: monthStr,
  };
}

export function CompanyDailyReportSubmitView({ companyId: propCompanyId }: { companyId?: string }) {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const { data: session } = useSession();

  const companyId = propCompanyId || params?.id || session?.user?.company_id;
  const initialItemId = searchParams.get("item_id") || "";

  const todayStr = new Date().toISOString().split("T")[0];
  const currentMonthStr = todayStr.slice(0, 7);

  const { data: assignments = [], isLoading: isAssignmentsLoading } = useGetAssignmentsQuery(
    { company_id: companyId as string, is_active: true },
    { skip: !companyId }
  );

  const [submitReport, { isLoading: isSubmitting }] = useSubmitReportMutation();

  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string>("");
  const [reportDate, setReportDate] = useState<string>(todayStr);
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthStr);
  const [selectedWeek, setSelectedWeek] = useState<string>("");
  const [quantity, setQuantity] = useState<string>("");
  const [unitId, setUnitId] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [evidenceAttachments, setEvidenceAttachments] = useState<LabeledAttachmentItem[]>([]);
  const [formError, setFormError] = useState<string>("");
  const [successMessage, setSuccessMessage] = useState<string>("");

  // Select initial assignment based on query param or first assignment
  useEffect(() => {
    if (assignments.length > 0) {
      if (initialItemId) {
        const matching = assignments.find((a) => a.production_item_id === initialItemId);
        if (matching) {
          setSelectedAssignmentId(matching.assignment_id);
          return;
        }
      }
      if (!selectedAssignmentId) {
        setSelectedAssignmentId(assignments[0].assignment_id);
      }
    }
  }, [assignments, initialItemId, selectedAssignmentId]);

  // Current selected assignment
  const selectedAssignment = useMemo(() => {
    return assignments.find((a) => a.assignment_id === selectedAssignmentId) || null;
  }, [assignments, selectedAssignmentId]);

  const frequencyCode = selectedAssignment?.reportingFrequency?.code || "daily";
  const isDailyFrequency = frequencyCode === "daily";

  const { data: reportingHierarchy } = useGetReportingHierarchyQuery(
    { assignmentId: selectedAssignment?.assignment_id || "" },
    { skip: !selectedAssignment?.assignment_id || isDailyFrequency }
  );

  const dailyMonth = reportDate ? reportDate.slice(0, 7) : currentMonthStr;
  const { data: dailyMatrix } = useGetDailyReportingMatrixQuery(
    { assignmentId: selectedAssignment?.assignment_id || "", month: dailyMonth },
    { skip: !selectedAssignment?.assignment_id || !isDailyFrequency }
  );

  const hierarchyPeriods = useMemo(() => {
    const list: Array<{
      label: string;
      startDate: string;
      endDate: string;
      accessStatus?: string;
      isAccessible?: boolean;
      reason?: string;
      windowDetails?: any;
    }> = [];
    const walk = (node: any) => {
      if (!node) return;
      if (node.startDate && node.endDate && (!Array.isArray(node.children) || node.children.length === 0)) {
        const cls = node.classification || node;
        list.push({
          label: node.label || `${node.startDate} → ${node.endDate}`,
          startDate: node.startDate,
          endDate: node.endDate,
          accessStatus: cls.status || node.accessStatus,
          isAccessible: cls.isAccessible ?? node.isAccessible,
          reason: cls.reason || node.reason,
          windowDetails: cls.windowDetails || node.windowDetails,
        });
      }
      if (Array.isArray(node.children)) {
        node.children.forEach(walk);
      }
    };
    walk(reportingHierarchy?.hierarchy);
    return list;
  }, [reportingHierarchy]);

  const [selectedPeriodStart, setSelectedPeriodStart] = useState<string>("");

  useEffect(() => {
    if (!isDailyFrequency && hierarchyPeriods.length > 0) {
      const stillValid = hierarchyPeriods.some((p) => p.startDate === selectedPeriodStart);
      if (!stillValid) {
        const firstOpen = hierarchyPeriods.find((p) => p.isAccessible);
        setSelectedPeriodStart((firstOpen || hierarchyPeriods[0]).startDate);
      }
    }
  }, [isDailyFrequency, hierarchyPeriods, selectedPeriodStart]);

  const selectedHierarchyPeriod = useMemo(
    () => hierarchyPeriods.find((p) => p.startDate === selectedPeriodStart) || null,
    [hierarchyPeriods, selectedPeriodStart]
  );

  const activeWindowCheck = useMemo(() => {
    if (!selectedAssignment) return null;
    if (isDailyFrequency) {
      const allDays = ((dailyMatrix as any)?.weeks || []).flatMap((w: any) => w?.days || []);
      const dayEntry = allDays.find((d: any) => !d?.isPadding && d?.date === reportDate);
      if (dayEntry) {
        return {
          isAccessible: Boolean(dayEntry.isAccessible),
          accessStatus: dayEntry.classification || dayEntry.accessStatus || dayEntry.status,
          reason: dayEntry.reason,
          windowDetails: dayEntry.windowDetails,
        };
      }
      return null;
    }
    if (selectedHierarchyPeriod) {
      return {
        isAccessible: Boolean(selectedHierarchyPeriod.isAccessible),
        accessStatus: selectedHierarchyPeriod.accessStatus,
        reason: selectedHierarchyPeriod.reason,
        windowDetails: selectedHierarchyPeriod.windowDetails,
      };
    }
    return null;
  }, [selectedAssignment, isDailyFrequency, dailyMatrix, reportDate, selectedHierarchyPeriod]);

  const isPeriodLocked = Boolean(activeWindowCheck && !activeWindowCheck.isAccessible);

  // Permitted units for this assignment's production item
  const supportedUnits: ProductionItemUnit[] = useMemo(() => {
    if (!selectedAssignment || !selectedAssignment.productionItem) return [];
    return selectedAssignment.productionItem.supportedUnits || (selectedAssignment.productionItem as any).supported_units || [];
  }, [selectedAssignment]);

  // Set default unit when assignment changes
  useEffect(() => {
    if (selectedAssignment) {
      if (selectedAssignment.default_reporting_unit_id) {
        setUnitId(selectedAssignment.default_reporting_unit_id);
      } else if (supportedUnits.length > 0) {
        setUnitId(supportedUnits[0].unit_id);
      }
    }
  }, [selectedAssignment, supportedUnits]);

  // Selected Unit details
  const selectedUnit = useMemo(() => {
    return supportedUnits.find((u) => u.unit_id === unitId) || null;
  }, [supportedUnits, unitId]);

  // Live Normalized Base Quantity Preview
  const baseNormalizedPreview = useMemo(() => {
    const qNum = parseFloat(quantity);
    if (isNaN(qNum) || qNum < 0 || !selectedUnit) return null;

    const factor = Number(selectedUnit.conversion_factor_to_base) || 1;
    const normalized = qNum * factor;
    const baseUnitName = selectedAssignment?.productionItem?.baseUnit?.name || (selectedAssignment?.productionItem as any)?.base_unit?.name || "Base Units";
    const baseUnitSymbol = selectedAssignment?.productionItem?.baseUnit?.symbol || (selectedAssignment?.productionItem as any)?.base_unit?.symbol || "";

    return {
      normalized: Math.round(normalized * 10000) / 10000,
      baseUnitName,
      baseUnitSymbol,
      factor,
    };
  }, [quantity, selectedUnit, selectedAssignment]);

  if (isAssignmentsLoading) {
    return <Loading01 />;
  }

  if (!companyId) {
    return (
      <div className="p-8 text-center max-w-md mx-auto">
        <AlertTriangle className="w-12 h-12 text-destructive mx-auto mb-3" />
        <h2 className="text-xl font-bold">Unauthorized Company Context</h2>
        <p className="text-sm text-muted-foreground mt-1">
          No company context was identified for your active session.
        </p>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    setSuccessMessage("");

    if (!selectedAssignment) {
      setFormError("Please select a valid production item assignment.");
      return;
    }

    let finalReportDate = reportDate;
    let finalPeriodLabel = reportDate;

    if (!isDailyFrequency && selectedHierarchyPeriod) {
      if (!selectedHierarchyPeriod.isAccessible) {
        setFormError(selectedHierarchyPeriod.reason || "This reporting period is currently locked.");
        return;
      }
      finalReportDate = selectedHierarchyPeriod.startDate;
      finalPeriodLabel = selectedHierarchyPeriod.label;
    } else if (frequencyCode === "monthly") {
      const bounds = getMonthBounds(selectedMonth);
      if (!bounds) {
        setFormError("Please select a valid production month.");
        return;
      }
      finalReportDate = bounds.startDate;
      finalPeriodLabel = bounds.label;

      if (selectedAssignment.effective_from && bounds.endDate < selectedAssignment.effective_from) {
        setFormError(`Reporting month (${finalPeriodLabel}) ends before assignment start date (${selectedAssignment.effective_from}).`);
        return;
      }
      if (selectedAssignment.effective_to && bounds.startDate > selectedAssignment.effective_to) {
        setFormError(`Reporting month (${finalPeriodLabel}) starts after assignment end date (${selectedAssignment.effective_to}).`);
        return;
      }
    } else if (frequencyCode === "weekly") {
      const bounds = getISOWeekBounds(selectedWeek);
      if (!bounds) {
        setFormError("Please select a valid production week.");
        return;
      }
      finalReportDate = bounds.startDate;
      finalPeriodLabel = bounds.label;

      if (selectedAssignment.effective_from && bounds.endDate < selectedAssignment.effective_from) {
        setFormError(`Reporting week (${finalPeriodLabel}) ends before assignment start date (${selectedAssignment.effective_from}).`);
        return;
      }
      if (selectedAssignment.effective_to && bounds.startDate > selectedAssignment.effective_to) {
        setFormError(`Reporting week (${finalPeriodLabel}) starts after assignment end date (${selectedAssignment.effective_to}).`);
        return;
      }
    } else {
      if (!reportDate) {
        setFormError("Please choose a production date.");
        return;
      }
      finalReportDate = reportDate;
      finalPeriodLabel = reportDate;

      // Boundary check with assignment effective range for daily
      if (selectedAssignment.effective_from && finalReportDate < selectedAssignment.effective_from) {
        setFormError(`Reporting date (${finalReportDate}) cannot be earlier than assignment start date (${selectedAssignment.effective_from}).`);
        return;
      }

      if (selectedAssignment.effective_to && finalReportDate > selectedAssignment.effective_to) {
        setFormError(`Reporting date (${finalReportDate}) cannot be later than assignment end date (${selectedAssignment.effective_to}).`);
        return;
      }
    }

    const numQuantity = parseFloat(quantity);
    if (isNaN(numQuantity) || numQuantity < 0) {
      setFormError("Please enter zero or a positive production quantity.");
      return;
    }
    if (numQuantity === 0 && !notes.trim()) {
      setFormError("Please provide a narration or justification explaining why production actual quantity is zero.");
      return;
    }

    if (!unitId) {
      setFormError("Please choose a permitted measurement unit.");
      return;
    }

    if (evidenceAttachments.some((a) => !a.label.trim() || !a.description.trim())) {
      setFormError("Each attachment must include both a display label and a description of its relation to the report.");
      return;
    }

    try {
      await submitReport({
        company_id: companyId,
        assignment_id: selectedAssignment.assignment_id,
        production_item_id: selectedAssignment.production_item_id,
        report_date: finalReportDate,
        period_label: finalPeriodLabel,
        quantity_reported: numQuantity,
        reported_unit_id: unitId,
        notes: notes || null,
        evidence_attachments: evidenceAttachments,
      } as any).unwrap();

      const reportedSymbol = selectedUnit?.measurementUnit?.symbol || (selectedUnit as any)?.unit?.symbol || "";
      setSuccessMessage(
        `Production report for ${finalPeriodLabel} (${numQuantity.toLocaleString()} ${reportedSymbol}) successfully recorded!`
      );
      setQuantity("");
      setNotes("");
      setEvidenceAttachments([]);
    } catch (err: any) {
      setFormError(
        err?.data?.message || err?.message || "Failed to submit production report. Please check for duplicate records."
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-card p-6 rounded-2xl border border-border shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-primary/10 text-primary">
              <FilePlus2 className="h-6 w-6" />
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Submit Production Report
            </h1>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Record certified production quantities in company permitted measurement units according to assigned reporting frequency.
          </p>
        </div>

        <Button asChild variant="outline" size="sm" className="gap-2">
          <Link href={`/companies/${companyId}/production`}>
            <ArrowLeft className="h-4 w-4" />
            Back to Dashboard
          </Link>
        </Button>
      </div>

      <CompanyProductionTabsHeader companyId={companyId} />

      {/* Main Form Content */}
      {assignments.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-12 text-center bg-card">
          <AlertTriangle className="h-10 w-10 text-amber-500 mx-auto mb-3" />
          <h3 className="text-lg font-semibold text-foreground">
            No Production Items Assigned
          </h3>
          <p className="text-sm text-muted-foreground mt-1 max-w-md mx-auto">
            You cannot submit production reports until a federal administrator assigns at least one production item to your company.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Submission Form */}
          <div className="lg:col-span-2 rounded-2xl border border-border bg-card p-6 shadow-xs space-y-6">
            <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
              <Scale className="h-5 w-5 text-primary" />
              Production Entry Details
            </h3>

            {formError && (
              <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm flex items-start gap-2">
                <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            {successMessage && (
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-sm flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
                  <span>{successMessage}</span>
                </div>
                <Button asChild size="sm" variant="outline" className="text-xs h-7">
                  <Link href={`/companies/${companyId}/production/reports`}>
                    View in History
                  </Link>
                </Button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Production Item Selection */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Production Item <span className="text-destructive">*</span>
                </label>
                <select
                  value={selectedAssignmentId}
                  onChange={(e) => setSelectedAssignmentId(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-input bg-background text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary"
                  required
                >
                  {assignments.map((a) => (
                    <option key={a.assignment_id} value={a.assignment_id}>
                      {a.productionItem?.name} ({a.productionItem?.code})
                      {a.license?.license_number ? ` [License: ${a.license.license_number}]` : ""} — {a.reportingFrequency?.name || "Daily"}
                    </option>
                  ))}
                </select>
                {(selectedAssignment as any)?.effective_phase_config && (
                  <p className="text-[11px] text-muted-foreground flex items-center gap-1.5 pt-0.5">
                    <Clock className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                    <span>
                      Configured Window:{" "}
                      <strong>
                        {(selectedAssignment as any).effective_phase_config.openDaysBefore ?? 0}d opening lead
                      </strong>{" "}
                      &middot;{" "}
                      <strong>
                        {(selectedAssignment as any).effective_phase_config.allowGracePeriod
                          ? `${(selectedAssignment as any).effective_phase_config.closeDaysAfter ?? 0}d grace period`
                          : "No grace period"}
                      </strong>
                    </span>
                  </p>
                )}
              </div>

              {/* Date / Period and Quantity Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {!isDailyFrequency && hierarchyPeriods.length > 0 ? (
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Reporting Period <span className="text-destructive">*</span>
                    </label>
                    <select
                      value={selectedPeriodStart}
                      onChange={(e) => setSelectedPeriodStart(e.target.value)}
                      required
                      className="w-full h-11 px-3 rounded-xl border border-input bg-background text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary"
                    >
                      {hierarchyPeriods.map((p) => {
                        const statusTag =
                          p.accessStatus === "GRACE_PERIOD"
                            ? `Grace (${p.windowDetails?.graceDaysLeft ?? 0}d left)`
                            : p.accessStatus === "AVAILABLE_PAST"
                            ? "Opened on Demand"
                            : p.isAccessible
                            ? "Open"
                            : p.accessStatus === "LOCKED_FUTURE"
                            ? `Opens in ${p.windowDetails?.daysUntilOpen ?? "?"}d`
                            : "Locked";
                        return (
                          <option key={p.startDate} value={p.startDate}>
                            {p.label} ({p.startDate} → {p.endDate}) — {statusTag}
                          </option>
                        );
                      })}
                    </select>
                    <span className="text-[11px] text-muted-foreground">
                      {selectedHierarchyPeriod
                        ? `${selectedHierarchyPeriod.startDate} to ${selectedHierarchyPeriod.endDate}`
                        : "Select a reporting period"}
                    </span>
                  </div>
                ) : frequencyCode === "monthly" ? (
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Production Month <span className="text-destructive">*</span>
                    </label>
                    <Input
                      type="month"
                      value={selectedMonth}
                      max={currentMonthStr}
                      onChange={(e) => setSelectedMonth(e.target.value)}
                      required
                      className="h-11 rounded-xl font-mono"
                    />
                    <span className="text-[11px] text-muted-foreground">
                      {selectedMonth ? `Covers ${getMonthBounds(selectedMonth)?.startDate} to ${getMonthBounds(selectedMonth)?.endDate}` : "Monthly reporting period"}
                    </span>
                  </div>
                ) : frequencyCode === "weekly" ? (
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Production Week (ISO) <span className="text-destructive">*</span>
                    </label>
                    <Input
                      type="week"
                      value={selectedWeek}
                      onChange={(e) => setSelectedWeek(e.target.value)}
                      required
                      className="h-11 rounded-xl font-mono"
                    />
                    <span className="text-[11px] text-muted-foreground">
                      {selectedWeek ? `Mon ${getISOWeekBounds(selectedWeek)?.startDate} to Sun ${getISOWeekBounds(selectedWeek)?.endDate}` : "Weekly reporting period"}
                    </span>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Production Date <span className="text-destructive">*</span>
                    </label>
                    <Input
                      type="date"
                      value={reportDate}
                      max={todayStr}
                      onChange={(e) => setReportDate(e.target.value)}
                      required
                      className="h-11 rounded-xl font-mono"
                    />
                    <span className="text-[11px] text-muted-foreground">
                      Today or past calendar date
                    </span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Reported Quantity <span className="text-destructive">*</span>
                  </label>
                  <Input
                    type="number"
                    step="0.0001"
                    min="0.0001"
                    placeholder="e.g. 250.5"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    required
                    className="h-11 rounded-xl font-mono"
                  />
                  <span className="text-[11px] text-muted-foreground">
                    Exact certified production amount
                  </span>
                </div>
              </div>

              {/* Unit Selection */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Measurement Unit <span className="text-destructive">*</span>
                </label>
                <select
                  value={unitId}
                  onChange={(e) => setUnitId(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-input bg-background text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary"
                  required
                >
                  {supportedUnits.map((u) => {
                    const uObj = u.measurementUnit || (u as any).unit;
                    const isDef = u.is_default || (u as any).is_default_unit;
                    return (
                      <option key={u.unit_id} value={u.unit_id}>
                        {uObj?.name} ({uObj?.symbol || uObj?.code}) {isDef ? "— (Default Unit)" : ""}
                      </option>
                    );
                  })}
                </select>
                <span className="text-[11px] text-muted-foreground">
                  Restricted to supported units configured for this mineral commodity
                </span>
              </div>

              {/* Notes */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Operational Notes & Comments (Optional)
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Shift notes, production run batch numbers, or extraction variance explanations..."
                  className="w-full p-3 rounded-xl border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              {/* Supporting Attachments */}
              <LabeledAttachmentInput
                attachments={evidenceAttachments}
                onChange={setEvidenceAttachments}
                title="Supporting Documents & Evidence (Optional)"
              />

              {/* Live Window Lock / Grace Banner */}
              {activeWindowCheck && (
                <div
                  className={`rounded-xl border p-3 text-xs flex items-start gap-2.5 ${
                    !activeWindowCheck.isAccessible
                      ? "border-rose-300 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                      : activeWindowCheck.accessStatus === "GRACE_PERIOD"
                      ? "border-amber-300 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                      : "border-emerald-300 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                  }`}
                >
                  {!activeWindowCheck.isAccessible ? (
                    <Lock className="h-4 w-4 shrink-0 mt-0.5" />
                  ) : (
                    <Clock className="h-4 w-4 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-0.5">
                    <div className="font-semibold">
                      {!activeWindowCheck.isAccessible
                        ? "Reporting Window Locked"
                        : activeWindowCheck.accessStatus === "GRACE_PERIOD"
                        ? "Grace Period Active"
                        : activeWindowCheck.accessStatus === "AVAILABLE_PAST"
                        ? "Window Opened on Demand"
                        : "Reporting Window Open"}
                    </div>
                    {activeWindowCheck.reason && <div>{activeWindowCheck.reason}</div>}
                  </div>
                </div>
              )}

              {/* Submit Button */}
              <div className="pt-2">
                <Button
                  type="submit"
                  disabled={isSubmitting || isPeriodLocked}
                  className="w-full h-11 rounded-xl text-base font-semibold bg-primary hover:bg-primary/90 text-primary-foreground gap-2"
                >
                  {isPeriodLocked ? (
                    <>
                      <Lock className="h-5 w-5" />
                      Reporting Window Locked
                    </>
                  ) : isSubmitting ? (
                    <>Submitting Production Report...</>
                  ) : (
                    <>
                      <FilePlus2 className="h-5 w-5" />
                      Submit Production Report
                    </>
                  )}
                </Button>
              </div>
            </form>
          </div>

          {/* Right Information & Live Conversion Card */}
          <div className="space-y-6">
            {/* Live Conversion Preview */}
            <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
              <h4 className="text-sm font-bold text-foreground flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                Live Unit Normalization
              </h4>

              {baseNormalizedPreview ? (
                <div className="space-y-3 bg-primary/5 p-4 rounded-xl border border-primary/20">
                  <div className="text-xs text-muted-foreground">
                    Normalized Base Quantity:
                  </div>
                  <div className="text-2xl font-bold font-mono text-primary">
                    {baseNormalizedPreview.normalized.toLocaleString()}{" "}
                    <span className="text-sm font-normal text-foreground">
                      {baseNormalizedPreview.baseUnitSymbol}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Conversion Rule: 1 {selectedUnit?.measurementUnit?.name || (selectedUnit as any)?.unit?.name || "unit"} = {baseNormalizedPreview.factor}{" "}
                    {baseNormalizedPreview.baseUnitName}
                  </div>
                </div>
              ) : (
                <div className="text-xs text-muted-foreground bg-muted/40 p-4 rounded-xl">
                  Enter quantity to preview normalized calculation in commodity base unit.
                </div>
              )}
            </div>

            {/* Assignment Context Card */}
            {selectedAssignment && (
              <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-3 text-xs">
                <h4 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <Info className="h-4 w-4 text-blue-500" />
                  Assigned Reporting Parameters
                </h4>

                <div className="space-y-2 text-muted-foreground divide-y divide-border/60">
                  <div className="pt-2 flex justify-between">
                    <span>Frequency:</span>
                    <strong className="text-foreground capitalize">
                      {selectedAssignment.reportingFrequency?.name || "Daily"}
                    </strong>
                  </div>
                  <div className="pt-2 flex justify-between">
                    <span>Target Depth:</span>
                    <strong className="text-foreground capitalize">
                      {selectedAssignment.target_allocation_depth}
                    </strong>
                  </div>
                  <div className="pt-2 flex justify-between">
                    <span>Base Unit:</span>
                    <strong className="text-foreground">
                      {selectedAssignment.productionItem?.baseUnit?.name || (selectedAssignment.productionItem as any)?.base_unit?.name} ({selectedAssignment.productionItem?.baseUnit?.symbol || (selectedAssignment.productionItem as any)?.base_unit?.symbol})
                    </strong>
                  </div>
                  <div className="pt-2 flex justify-between">
                    <span>Approval Required:</span>
                    <strong className="text-foreground">
                      {selectedAssignment.requires_review ? "Yes (Federal Review)" : "No (Auto-approved)"}
                    </strong>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

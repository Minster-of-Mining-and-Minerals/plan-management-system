"use client";

import { useState } from "react";
import {
  Scale,
  Plus,
  Target,
  Clock,
  Layers,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  Settings2,
  FileText,
  Factory,
  ShieldCheck,
  TrendingUp,
  Award,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import Loading01 from "@/features/template/component/Loading/Loading01";

import {
  useGetAssignmentsQuery,
  useGetCompanyProductionDashboardQuery,
  useCreateAssignmentMutation,
  useUpdateAssignmentMutation,
  useSaveTargetHierarchyMutation,
  useGetFrequenciesQuery,
  useGetTargetPeriodsQuery,
  useGetMonthlyReportOverviewQuery,
  useGetCompanyPlansQuery,
} from "@/redux/api/productionApi";
import { useLicenseProductionItems, NO_LICENSE_ITEMS_MESSAGE } from "./useLicenseProductionItems";
import { useGetCompanyLicensesQuery } from "@/redux/api/licenseApi";
import type { CompanyProductionAssignment, TargetPeriodNode } from "@/redux/types/production";
import type { CompanyLicense } from "@/redux/types/license";
import { FederalProductionTargetReviewModal } from "@/features/production/FederalProductionTargetReviewModal";
import { NationalEvidenceList } from "@/components/common/NationalEvidenceList";
import { buildPlanTargetStructure } from "@/lib/productionPeriods";

export function CompanyProductionDetailTab({ companyId }: { companyId: string }) {
  const { data: assignments = [], isLoading, refetch } = useGetAssignmentsQuery({ company_id: companyId });
  const { data: dashboardData, refetch: refetchDashboard } = useGetCompanyProductionDashboardQuery(
    { companyId },
    { skip: !companyId }
  );
  const { data: monthlyOverviewData, isFetching: isFetchingPeriodCards } =
    useGetMonthlyReportOverviewQuery(
      { company_id: companyId, scope: "monthly" },
      { skip: !companyId }
    );
  const [periodCardFilter, setPeriodCardFilter] = useState<"all" | "reported" | "not_reported">("all");
  const [selectedOverviewAssignmentId, setSelectedOverviewAssignmentId] = useState<string>("");
  const effectiveOverviewAssignmentId =
    selectedOverviewAssignmentId && assignments.some((a) => a.assignment_id === selectedOverviewAssignmentId)
      ? selectedOverviewAssignmentId
      : assignments[0]?.assignment_id || "";
  const selectedOverviewRows = (monthlyOverviewData?.rows || []).filter(
    (r) => !effectiveOverviewAssignmentId || r.assignment_id === effectiveOverviewAssignmentId
  );
  const { data: frequencies = [] } = useGetFrequenciesQuery();
  const { data: plans = [] } = useGetCompanyPlansQuery();
  const { data: companyLicenses = [] } = useGetCompanyLicensesQuery(companyId);

  const [createAssignment, { isLoading: isCreating }] = useCreateAssignmentMutation();
  const [updateAssignment, { isLoading: isUpdating }] = useUpdateAssignmentMutation();
  const [saveTargetHierarchy, { isLoading: isSavingTargets }] = useSaveTargetHierarchyMutation();

  // Review Modal State
  const [reviewAssignmentId, setReviewAssignmentId] = useState<string | null>(null);

  // Edit Assignment Modal State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState<CompanyProductionAssignment | null>(null);
  const [editLicenseId, setEditLicenseId] = useState("");
  const [editAllocationDepth, setEditAllocationDepth] = useState<string>("quarterly");
  const [editFrequencyId, setEditFrequencyId] = useState("");
  const [editDefaultUnitId, setEditDefaultUnitId] = useState("");
  const [editEffectiveFrom, setEditEffectiveFrom] = useState("");
  const [editEffectiveTo, setEditEffectiveTo] = useState("");
  const [editRequiresReview, setEditRequiresReview] = useState(false);
  const [editNotes, setEditNotes] = useState("");
  const [editIsActive, setEditIsActive] = useState(true);
  const [editError, setEditError] = useState("");

  // New Assignment Modal State
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [selectedLicenseId, setSelectedLicenseId] = useState("");
  const [selectedItemId, setSelectedItemId] = useState("");
  const { items: licenseItems, isFetching: licenseItemsLoading } = useLicenseProductionItems(
    selectedLicenseId,
    selectedItemId,
    setSelectedItemId
  );
  const [selectedFrequencyId, setSelectedFrequencyId] = useState("");
  const [allocationDepth, setAllocationDepth] = useState<string>("quarterly");
  const [effectiveFrom, setEffectiveFrom] = useState("2026-07-08");
  const [effectiveTo, setEffectiveTo] = useState("2027-07-07");
  const [requiresReview, setRequiresReview] = useState(false);
  const [notes, setNotes] = useState("");
  const [assignError, setAssignError] = useState("");

  // Target Hierarchy Modal State
  const [targetModalAssignment, setTargetModalAssignment] = useState<CompanyProductionAssignment | null>(null);
  const [targetYear, setTargetYear] = useState<number>(new Date().getFullYear());
  const [annualQuantity, setAnnualQuantity] = useState<string>("");
  const [childQuantities, setChildQuantities] = useState<Record<string, string>>({});
  const [revisionReason, setRevisionReason] = useState("");
  const [targetError, setTargetError] = useState("");

  const modalPlan =
    targetModalAssignment &&
    ((targetModalAssignment as any).plan?.start_date
      ? (targetModalAssignment as any).plan
      : plans.find((p: any) => p.plan_id === targetModalAssignment.plan_id) || null);

  const { data: generatedPeriods = [] } = useGetTargetPeriodsQuery(
    {
      year: targetYear,
      allocationDepth: targetModalAssignment ? targetModalAssignment.target_allocation_depth : "quarterly",
    },
    { skip: !targetModalAssignment || Boolean(modalPlan) }
  );

  const effectiveRootPeriod = targetModalAssignment
    ? modalPlan
      ? buildPlanTargetStructure(modalPlan, targetModalAssignment.target_allocation_depth)
      : generatedPeriods[0] || {
          target_period_type: "year" as const,
          period_label: String(targetYear),
          period_start_date: `${targetYear}-01-01`,
          period_end_date: `${targetYear}-12-31`,
          children: [],
        }
    : null;

  const handleOpenAssignModal = () => {
    const activePlans = plans.filter((p: any) => p.status !== "closed");
    const defaultPlan = activePlans[0] || plans[0] || null;
    setSelectedPlanId(defaultPlan?.plan_id || "");
    const defaultLic = companyLicenses.find((l) => l.status === "active") || companyLicenses[0];
    setSelectedLicenseId(defaultLic?.license_id || "");
    setSelectedItemId(licenseItems[0]?.production_item_id || "");
    const daily = frequencies.find((f) => f.code === "daily") || frequencies[0];
    setSelectedFrequencyId(daily?.frequency_id || "");
    setAllocationDepth("quarterly");
    setEffectiveFrom(defaultPlan?.start_date || defaultLic?.effective_start_date || "2026-07-08");
    setEffectiveTo(defaultPlan?.end_date || defaultLic?.effective_end_date || "2027-07-07");
    setRequiresReview(false);
    setNotes("");
    setAssignError("");
    setIsAssignModalOpen(true);
  };

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    setAssignError("");

    if (!selectedPlanId) {
      setAssignError("Please select an Annual Company Reporting Plan.");
      return;
    }

    if (!selectedLicenseId) {
      setAssignError("Please select a mining or exploration license owned by this company.");
      return;
    }

    if (!selectedItemId || !selectedFrequencyId || !effectiveFrom) {
      setAssignError("License, Item, Frequency, and Effective date are required.");
      return;
    }

    try {
      await createAssignment({
        plan_id: selectedPlanId,
        company_id: companyId,
        license_id: selectedLicenseId,
        production_item_id: selectedItemId,
        reporting_frequency_id: selectedFrequencyId,
        target_allocation_depth: allocationDepth as any,
        effective_from: effectiveFrom,
        effective_to: effectiveTo || null,
        requires_review: requiresReview,
        notes: notes ? notes.trim() : null,
      }).unwrap();

      setIsAssignModalOpen(false);
      refetch();
    } catch (err: any) {
      setAssignError(err.data?.message || err.message || "Failed to create assignment.");
    }
  };

  const handleOpenEditModal = (assignment: CompanyProductionAssignment) => {
    setEditingAssignment(assignment);
    setEditLicenseId(assignment.license_id || companyLicenses[0]?.license_id || "");
    setEditAllocationDepth(assignment.target_allocation_depth || "quarterly");
    setEditFrequencyId(assignment.reporting_frequency_id || "");
    setEditDefaultUnitId(assignment.default_reporting_unit_id || "");
    setEditEffectiveFrom(assignment.effective_from || "");
    setEditEffectiveTo(assignment.effective_to || "");
    setEditRequiresReview(!!assignment.requires_review);
    setEditNotes(assignment.notes || "");
    setEditIsActive(assignment.is_active !== false);
    setEditError("");
    setIsEditModalOpen(true);
  };

  const handleUpdateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditError("");
    if (!editingAssignment) return;

    if (!editFrequencyId || !editEffectiveFrom) {
      setEditError("Frequency and effective start date are required.");
      return;
    }

    if (editEffectiveTo && new Date(editEffectiveTo) < new Date(editEffectiveFrom)) {
      setEditError("Effective end date cannot be earlier than start date.");
      return;
    }

    try {
      await updateAssignment({
        id: editingAssignment.assignment_id,
        data: {
          license_id: editLicenseId || null,
          reporting_frequency_id: editFrequencyId,
          target_allocation_depth: editAllocationDepth as any,
          default_reporting_unit_id: editDefaultUnitId || null,
          effective_from: editEffectiveFrom,
          effective_to: editEffectiveTo || null,
          requires_review: editRequiresReview,
          notes: editNotes ? editNotes.trim() : null,
          is_active: editIsActive,
        },
      }).unwrap();

      setIsEditModalOpen(false);
      setEditingAssignment(null);
      refetch();
    } catch (err: any) {
      setEditError(err.data?.message || err.message || "Failed to update assignment.");
    }
  };

  const handleOpenTargetModal = (assignment: CompanyProductionAssignment) => {
    setTargetModalAssignment(assignment);
    setTargetYear(new Date().getFullYear());
    setTargetError("");
    setRevisionReason("");

    const planForAssign =
      (assignment as any).plan?.start_date
        ? (assignment as any).plan
        : plans.find((p: any) => p.plan_id === assignment.plan_id) || null;

    const rootTarget = assignment.targets?.find((t) => t.target_period_type === "year");
    if (rootTarget) {
      setAnnualQuantity(String(rootTarget.target_quantity));
      const childMap: Record<string, string> = {};
      const existingChildren = (assignment.targets || []).filter((t) => t.target_period_type !== "year");

      if (planForAssign) {
        const expectedStruct = buildPlanTargetStructure(planForAssign, assignment.target_allocation_depth);
        expectedStruct.children.forEach((cp) => {
          const matched = existingChildren.find(
            (t) =>
              t.period_label === cp.period_label ||
              (t.period_start_date === cp.period_start_date && t.period_end_date === cp.period_end_date)
          );
          if (matched) {
            childMap[cp.period_label] = String(matched.target_quantity);
          }
        });
      } else {
        existingChildren.forEach((t) => {
          childMap[t.period_label] = String(t.target_quantity);
        });
      }
      setChildQuantities(childMap);
    } else {
      setAnnualQuantity("");
      setChildQuantities({});
    }
  };

  const displayedChildPeriods = effectiveRootPeriod?.children || [];
  const parentQuantityNum = parseFloat(annualQuantity);
  const validParentQuantity = isNaN(parentQuantityNum) ? 0 : parentQuantityNum;
  let calculatedChildSum = 0;
  displayedChildPeriods.forEach((cp) => {
    const num = parseFloat(childQuantities[cp.period_label] || "");
    if (!isNaN(num)) calculatedChildSum += num;
  });
  const unallocatedRemainder = validParentQuantity - calculatedChildSum;
  const isOverAllocated = calculatedChildSum > validParentQuantity + 0.0001;
  const isUnderAllocated =
    displayedChildPeriods.length > 0 && !isNaN(parentQuantityNum) && parentQuantityNum >= 0 && calculatedChildSum < validParentQuantity - 0.0001;

  const handleSaveTargets = async (e: React.FormEvent) => {
    e.preventDefault();
    setTargetError("");

    if (!targetModalAssignment || !effectiveRootPeriod) return;
    if (isNaN(parentQuantityNum) || parentQuantityNum < 0) {
      setTargetError("Annual Target quantity must be zero or a positive number.");
      return;
    }

    if (isOverAllocated) {
      setTargetError(
        `Sum of child targets (${calculatedChildSum}) exceeds Annual Target (${validParentQuantity}).`
      );
      return;
    }

    if (isUnderAllocated) {
      setTargetError(
        `Sum of child targets (${calculatedChildSum}) must equal Annual Target (${validParentQuantity}).`
      );
      return;
    }

    if (displayedChildPeriods.length > 0) {
      const emptyChild = displayedChildPeriods.find((cp) => {
        const val = parseFloat(childQuantities[cp.period_label] || "");
        return isNaN(val) || val < 0;
      });
      if (emptyChild) {
        setTargetError(`Please enter a non-negative target quantity (0 or greater) for '${emptyChild.period_label}'.`);
        return;
      }
    }

    const childrenPayload: TargetPeriodNode[] = displayedChildPeriods.map((cp) => ({
      target_period_type: cp.target_period_type,
      period_label: cp.period_label,
      period_start_date: cp.period_start_date,
      period_end_date: cp.period_end_date,
      target_quantity: parseFloat(childQuantities[cp.period_label] || "0"),
      unit_id: targetModalAssignment.default_reporting_unit_id || targetModalAssignment.productionItem?.base_unit_id,
    }));

    const targetsPayload: TargetPeriodNode[] = [
      {
        target_period_type: "year",
        period_label: effectiveRootPeriod.period_label,
        period_start_date: effectiveRootPeriod.period_start_date,
        period_end_date: effectiveRootPeriod.period_end_date,
        target_quantity: validParentQuantity,
        unit_id: targetModalAssignment.default_reporting_unit_id || targetModalAssignment.productionItem?.base_unit_id,
        children: childrenPayload,
      },
    ];

    try {
      await saveTargetHierarchy({
        id: targetModalAssignment.assignment_id,
        targets: targetsPayload,
        revision_reason: revisionReason.trim() || undefined,
      }).unwrap();

      setTargetModalAssignment(null);
      refetch();
    } catch (err: any) {
      setTargetError(err.data?.message || err.message || "Failed to save targets.");
    }
  };

  if (isLoading) {
    return <Loading01 />;
  }

  const kpis = dashboardData?.kpis;
  const performances = dashboardData?.performances || [];
  const totalTarget = Number(kpis?.total_target_quantity || 0);
  const totalActual = Number(kpis?.total_actual_quantity || 0);
  const overallAchievement = Number(kpis?.overall_achievement_percentage || (totalTarget > 0 ? (totalActual / totalTarget) * 100 : 0));
  const complianceRate = Number(kpis?.overall_compliance_rate ?? 100);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-foreground">Production Reporting & Target Execution</h2>
          <p className="text-xs text-muted-foreground">
            Commodity assignments, approved target commitments, and live actual reported output.
          </p>
        </div>
        <Button
          onClick={handleOpenAssignModal}
          size="sm"
          className="bg-teal-600 hover:bg-teal-700 text-white flex items-center gap-1.5"
        >
          <Plus className="h-4 w-4" />
          Assign Production Item
        </Button>
      </div>

      {/* Target Achievement Statistics Banner */}
      {(totalTarget > 0 || totalActual > 0 || performances.length > 0) && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Target */}
            <div className="rounded-xl border bg-card p-4 shadow-sm space-y-1">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-[10.5px] font-semibold uppercase tracking-wider">Annual Target</span>
                <span className="p-1.5 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <Target className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="text-2xl font-bold tracking-tight text-foreground font-mono">
                {totalTarget.toLocaleString()}
              </div>
              <p className="text-[10px] text-muted-foreground">Approved concession commitment</p>
            </div>

            {/* Extracted Actual */}
            <div className="rounded-xl border bg-card p-4 shadow-sm space-y-1">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-[10.5px] font-semibold uppercase tracking-wider">Actual Output Reported</span>
                <span className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <TrendingUp className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400 font-mono">
                {totalActual.toLocaleString()}
              </div>
              <p className="text-[10px] text-emerald-600/80 dark:text-emerald-400/80">Verified reported yield</p>
            </div>

            {/* Achievement Rate */}
            <div
              className={`rounded-xl border p-4 shadow-sm space-y-1 ${
                overallAchievement >= 100
                  ? "border-emerald-300 bg-emerald-500/5"
                  : overallAchievement >= 70
                  ? "border-teal-300 bg-teal-500/5"
                  : overallAchievement >= 40
                  ? "border-amber-300 bg-amber-500/5"
                  : "border-rose-300 bg-rose-500/5"
              }`}
            >
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-[10.5px] font-semibold uppercase tracking-wider">Achievement Rate</span>
                <span
                  className={`p-1.5 rounded-lg ${
                    overallAchievement >= 100
                      ? "bg-emerald-500/15 text-emerald-600"
                      : overallAchievement >= 70
                      ? "bg-teal-500/15 text-teal-600"
                      : overallAchievement >= 40
                      ? "bg-amber-500/15 text-amber-600"
                      : "bg-rose-500/15 text-rose-600"
                  }`}
                >
                  <Award className="h-3.5 w-3.5" />
                </span>
              </div>
              <div
                className={`text-2xl font-bold tracking-tight font-mono ${
                  overallAchievement >= 100
                    ? "text-emerald-700 dark:text-emerald-300"
                    : overallAchievement >= 70
                    ? "text-teal-700 dark:text-teal-300"
                    : overallAchievement >= 40
                    ? "text-amber-700 dark:text-amber-300"
                    : "text-rose-600 dark:text-rose-400"
                }`}
              >
                {overallAchievement.toFixed(1)}%
              </div>
              <p className="text-[10px] text-muted-foreground">
                {overallAchievement >= 100
                  ? "Exceeding Target"
                  : overallAchievement >= 70
                  ? "On Pace"
                  : overallAchievement >= 40
                  ? "Moderate Progress"
                  : "At Risk / In Progress"}
              </p>
            </div>

            {/* Reporting Compliance */}
            <div className="rounded-xl border bg-card p-4 shadow-sm space-y-1">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-[10.5px] font-semibold uppercase tracking-wider">Compliance Rate</span>
                <span className="p-1.5 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400">
                  <ShieldCheck className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="text-2xl font-bold tracking-tight text-foreground font-mono">
                {complianceRate}%
              </div>
              <p className="text-[10px] text-muted-foreground">
                {kpis?.total_submitted_reports || dashboardData?.recent_reports?.length || 0} report(s) submitted
              </p>
            </div>
          </div>

          {/* Progress bar */}
          <div className="p-4 rounded-xl border bg-card/60 space-y-2">
            <div className="flex justify-between text-xs">
              <span className="font-semibold text-foreground">Target Fulfillment Progress</span>
              <span className="font-mono text-muted-foreground">
                {totalActual.toLocaleString()} / {totalTarget.toLocaleString()} units ({overallAchievement.toFixed(1)}%)
              </span>
            </div>
            <div className="w-full h-3 bg-muted rounded-full overflow-hidden p-0.5">
              <div
                className={`h-full transition-all duration-500 rounded-full ${
                  overallAchievement >= 100
                    ? "bg-emerald-500"
                    : overallAchievement >= 70
                    ? "bg-teal-500"
                    : overallAchievement >= 40
                    ? "bg-amber-500"
                    : "bg-rose-500"
                }`}
                style={{ width: `${Math.min(100, Math.max(2, overallAchievement))}%` }}
              />
            </div>
          </div>

          {/* Per-Period Company Reports & Attachments (Cards) */}
          <div className="space-y-3 pt-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-primary" />
                  Company Reports Per Period
                </h4>
                <p className="text-xs text-muted-foreground">
                  Period-by-period production submissions, targets, variances, and supporting attachments.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {assignments.length > 1 && (
                  <select
                    value={effectiveOverviewAssignmentId}
                    onChange={(e) => {
                      setSelectedOverviewAssignmentId(e.target.value);
                      setPeriodCardFilter("all");
                    }}
                    className="h-7 rounded-md border border-input bg-background px-2.5 text-xs font-medium max-w-[280px]"
                    title="Select assigned production item"
                  >
                    {assignments.map((a) => (
                      <option key={a.assignment_id} value={a.assignment_id}>
                        {a.productionItem?.name || a.production_item_id}
                        {a.license?.license_number ? ` — ${a.license.license_number}` : ""}
                        {a.reportingFrequency?.name ? ` (${a.reportingFrequency.name})` : ""}
                      </option>
                    ))}
                  </select>
                )}
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={periodCardFilter === "all" ? "default" : "outline"}
                    onClick={() => setPeriodCardFilter("all")}
                    className="h-7 text-xs"
                  >
                    All ({selectedOverviewRows.length})
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={periodCardFilter === "reported" ? "default" : "outline"}
                    onClick={() => setPeriodCardFilter("reported")}
                    className="h-7 text-xs"
                  >
                    Reported ({selectedOverviewRows.filter((r) => r.submission_status !== "not_reported").length})
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={periodCardFilter === "not_reported" ? "default" : "outline"}
                    onClick={() => setPeriodCardFilter("not_reported")}
                    className="h-7 text-xs"
                  >
                    Not Reported ({selectedOverviewRows.filter((r) => r.submission_status === "not_reported").length})
                  </Button>
                </div>
              </div>
            </div>

            {isFetchingPeriodCards ? (
              <div className="p-6 text-center text-xs text-muted-foreground border rounded-xl bg-card">
                Loading period reports...
              </div>
            ) : !selectedOverviewRows.length ? (
              <div className="p-6 text-center text-xs text-muted-foreground border rounded-xl bg-card">
                No period schedule available yet for this production item.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {selectedOverviewRows
                  .filter((r) => {
                    if (periodCardFilter === "reported") return r.submission_status !== "not_reported";
                    if (periodCardFilter === "not_reported") return r.submission_status === "not_reported";
                    return true;
                  })
                  .map((row) => (
                    <div
                      key={row.row_key}
                      className="rounded-xl border bg-card p-4 shadow-xs space-y-2.5 flex flex-col justify-between"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-foreground truncate" title={row.period_label}>
                              {row.period_label}
                            </div>
                            <div className="text-[11px] text-muted-foreground truncate">
                              {row.item_name} &bull; {row.license_number}
                            </div>
                          </div>
                          <Badge
                            variant={
                              row.submission_status === "approved"
                                ? "default"
                                : row.submission_status === "rejected"
                                ? "destructive"
                                : row.submission_status === "submitted"
                                ? "secondary"
                                : "outline"
                            }
                            className="text-[10px] capitalize shrink-0"
                          >
                            {row.submission_status.replace("_", " ")}
                          </Badge>
                        </div>

                        <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/30 p-2 text-[11px]">
                          <div>
                            <span className="text-muted-foreground block">Target</span>
                            <span className="font-mono font-semibold text-foreground">
                              {row.target_quantity !== null ? `${Number(row.target_quantity).toLocaleString()} ${row.unit_symbol}` : "—"}
                            </span>
                          </div>
                          <div>
                            <span className="text-muted-foreground block">Actual</span>
                            <span className="font-mono font-bold text-foreground">
                              {row.actual_reported !== null ? `${Number(row.actual_reported).toLocaleString()} ${row.unit_symbol}` : "—"}
                            </span>
                          </div>
                          <div>
                            <span className="text-muted-foreground block">Perf</span>
                            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                              {row.performance_percent !== null ? `${row.performance_percent}%` : "—"}
                            </span>
                          </div>
                        </div>

                        {row.notes && (
                          <p className="text-[11px] text-muted-foreground italic line-clamp-2" title={row.notes}>
                            &ldquo;{row.notes}&rdquo;
                          </p>
                        )}
                      </div>

                      {Array.isArray(row.evidence_attachments) && row.evidence_attachments.length > 0 && (
                        <div className="pt-2 border-t border-border/50">
                          <NationalEvidenceList attachments={row.evidence_attachments} />
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {assignments.length === 0 ? (
        <div className="rounded-xl border border-dashed p-8 text-center bg-card/40">
          <Scale className="mx-auto h-10 w-10 text-muted-foreground/30 mb-2" />
          <h4 className="font-semibold text-sm">No production items assigned to this company</h4>
          <p className="text-xs text-muted-foreground mt-1 mb-4">
            Assign an item to begin daily or scheduled production tracking.
          </p>
          <Button onClick={handleOpenAssignModal} size="sm" className="bg-teal-600 hover:bg-teal-700 text-white">
            <Plus className="h-4 w-4 mr-1" />
            Assign Item
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          {assignments.map((a) => {
            const rootTarget = a.targets?.find((t) => t.target_period_type === "year");
            const childTargets = a.targets?.filter((t) => t.target_period_type !== "year") || [];
            const itemPerf = performances.find(
              (p) =>
                p.assignment?.assignment_id === a.assignment_id ||
                p.assignment?.production_item_id === a.production_item_id
            );
            const perf = itemPerf?.performance;
            const actualQty = Number(perf?.actual_quantity || 0);
            const targetQty = Number(perf?.target_quantity || rootTarget?.target_quantity || 0);
            const itemAch = perf?.achievement_percentage ?? (targetQty > 0 ? Math.round((actualQty / targetQty) * 100) : 0);
            const unitSymbol = rootTarget?.unit?.symbol || a.defaultReportingUnit?.symbol || "units";

            return (
              <div
                key={a.assignment_id}
                className={`rounded-xl border p-5 shadow-sm space-y-3 transition-all ${
                  actualQty > 0
                    ? "border-teal-500/40 bg-gradient-to-br from-teal-500/5 via-card to-card ring-1 ring-teal-500/20"
                    : "bg-card"
                }`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-bold text-base text-foreground flex items-center gap-2">
                      <Scale className="h-4 w-4 text-teal-600" />
                      {a.productionItem?.name}
                      <span className="text-xs font-mono px-2 py-0.5 rounded bg-muted text-muted-foreground">
                        {a.productionItem?.code}
                      </span>
                      {actualQty > 0 && (
                        <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300 text-[10px] font-semibold">
                          Actual Reported: {actualQty.toLocaleString()} {unitSymbol}
                        </Badge>
                      )}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2 mt-1.5">
                      {a.license ? (
                        <a
                          href={`/admin/licenses/${a.license.license_id}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800 hover:underline"
                        >
                          <FileText className="h-3 w-3" />
                          License: {a.license.license_number}
                          {a.license.licenseType?.name ? ` (${a.license.licenseType.name})` : ""}
                        </a>
                      ) : (
                        <span className="text-xs text-amber-600 dark:text-amber-400 font-medium">
                          No License Linked
                        </span>
                      )}
                      <Badge variant="outline" className="text-xs capitalize bg-muted/40">
                        {a.reportingFrequency?.name} Reporting
                      </Badge>
                      <span className="text-xs text-muted-foreground capitalize">
                        Target Allocation: {a.target_allocation_depth.replace("_", " ")}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="default"
                      size="sm"
                      onClick={() => setReviewAssignmentId(a.assignment_id)}
                      className="text-xs flex items-center gap-1.5 font-medium bg-amber-600 hover:bg-amber-700 text-white"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Review Targets
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleOpenEditModal(a)}
                      className="text-xs flex items-center gap-1.5"
                    >
                      <Settings2 className="h-3.5 w-3.5 text-muted-foreground" />
                      Edit Settings
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleOpenTargetModal(a)}
                      className="text-xs flex items-center gap-1.5 font-medium bg-teal-50 text-teal-800 hover:bg-teal-100 dark:bg-teal-950 dark:text-teal-200"
                    >
                      <Target className="h-3.5 w-3.5 text-teal-600" />
                      {rootTarget ? "Reallocate / Revise Targets" : "Configure Targets"}
                    </Button>
                  </div>
                </div>

                {/* Target & Execution Actuals Summary */}
                <div className="p-4 rounded-xl bg-muted/30 border text-xs space-y-3">
                  {rootTarget ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="p-2.5 rounded-lg bg-card border">
                          <span className="text-[11px] text-muted-foreground block">
                            Approved Annual Target ({rootTarget.period_label}):
                          </span>
                          <span className="font-bold text-base text-foreground font-mono">
                            {Number(rootTarget.target_quantity).toLocaleString()}{" "}
                            <span className="text-xs font-normal text-muted-foreground">{unitSymbol}</span>
                          </span>
                        </div>

                        <div className="p-2.5 rounded-lg bg-card border">
                          <span className="text-[11px] text-muted-foreground block">Reported Cumulative Actual:</span>
                          <span className="font-bold text-base text-emerald-600 font-mono">
                            {actualQty.toLocaleString()}{" "}
                            <span className="text-xs font-normal text-muted-foreground">{unitSymbol}</span>
                          </span>
                        </div>

                        <div className="p-2.5 rounded-lg bg-card border">
                          <span className="text-[11px] text-muted-foreground block">Target Achievement:</span>
                          <span
                            className={`font-bold text-base font-mono ${
                              itemAch >= 100
                                ? "text-emerald-700 dark:text-emerald-300"
                                : itemAch >= 70
                                ? "text-teal-700 dark:text-teal-300"
                                : itemAch >= 40
                                ? "text-amber-700 dark:text-amber-300"
                                : "text-rose-600 dark:text-rose-400"
                            }`}
                          >
                            {itemAch}%
                          </span>
                        </div>
                      </div>

                      {/* Progress bar */}
                      <div className="space-y-1">
                        <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              itemAch >= 100
                                ? "bg-emerald-500"
                                : itemAch >= 70
                                ? "bg-teal-500"
                                : itemAch >= 40
                                ? "bg-amber-500"
                                : "bg-rose-500"
                            }`}
                            style={{ width: `${Math.min(100, Math.max(1, itemAch))}%` }}
                          />
                        </div>
                        <div className="flex justify-between text-[11px] text-muted-foreground">
                          <span>{perf?.period ? `Period: ${perf.period.period_label}` : "Annual Schedule"}</span>
                          <span>
                            {targetQty > actualQty
                              ? `${(targetQty - actualQty).toLocaleString()} ${unitSymbol} remaining`
                              : "Target Met"}
                          </span>
                        </div>
                      </div>

                      {childTargets.length > 0 && (
                        <div className="pt-2 border-t flex flex-wrap gap-2">
                          <span className="text-[11px] text-muted-foreground mr-1 self-center">Sub-periods:</span>
                          {childTargets.map((ct) => (
                            <span
                              key={ct.target_id}
                              className="px-2 py-1 rounded bg-card border text-[11px] font-medium"
                            >
                              <span className="text-muted-foreground mr-1">{ct.period_label}:</span>
                              <span className="font-bold font-mono">
                                {Number(ct.target_quantity).toLocaleString()} {ct.unit?.symbol}
                              </span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      <span>Production target not yet configured for this assignment.</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* New Assignment Modal */}
      {isAssignModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-lg max-h-[min(80dvh,calc(100vh-2rem))] overflow-y-auto overscroll-contain rounded-2xl bg-card border shadow-2xl p-4 sm:p-6 text-foreground animate-in fade-in zoom-in-95 duration-150">
            <h2 className="text-xl font-bold mb-1">Assign Production Item</h2>
            <p className="text-xs text-muted-foreground mb-4">
              Configure reporting frequency and target hierarchy depth for this company.
            </p>

            {assignError && (
              <div className="mb-4 rounded-lg bg-destructive/10 border border-destructive/20 p-3 text-xs text-destructive">
                {assignError}
              </div>
            )}

            <form onSubmit={handleCreateAssignment} className="space-y-4 text-sm">
              <div>
                <label className="block text-xs font-semibold mb-1">Annual Company Reporting Plan *</label>
                <select
                  value={selectedPlanId}
                  onChange={(e) => {
                    const pid = e.target.value;
                    setSelectedPlanId(pid);
                    const p = plans.find((x: any) => x.plan_id === pid);
                    if (p) {
                      setEffectiveFrom(p.start_date);
                      setEffectiveTo(p.end_date || "");
                    }
                  }}
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  <option value="">Select Annual Reporting Plan...</option>
                  {plans
                    .filter((p: any) => p.status !== "closed")
                    .map((p: any) => (
                      <option key={p.plan_id} value={p.plan_id}>
                        {p.title} ({p.calendar_system} • {p.start_date} → {p.end_date})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Company Mining / Exploration License *</label>
                {companyLicenses.length === 0 ? (
                  <div className="rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-3 text-xs text-amber-800 dark:text-amber-300">
                    This company has no registered licenses. Please issue or register a mining license in the Licenses tab before assigning production reporting.
                  </div>
                ) : (
                  <select
                    value={selectedLicenseId}
                    onChange={(e) => {
                      const licId = e.target.value;
                      setSelectedLicenseId(licId);
                      const matched = companyLicenses.find((l) => l.license_id === licId);
                      if (matched?.effective_start_date) setEffectiveFrom(matched.effective_start_date);
                      if (matched?.effective_end_date) setEffectiveTo(matched.effective_end_date);
                    }}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                  >
                    {companyLicenses.map((lic) => (
                      <option key={lic.license_id} value={lic.license_id}>
                        {lic.license_number} — {lic.licenseType?.name || "License"} ({lic.mineral_type || "Concession"}) • {lic.region || "Ethiopia"}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Production Item *</label>
                <select
                  value={selectedItemId}
                  onChange={(e) => setSelectedItemId(e.target.value)}
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  {licenseItems.map((i) => (
                    <option key={i.production_item_id} value={i.production_item_id}>
                      {i.name} ({i.code}) — Base: {i.baseUnit?.symbol}
                    </option>
                  ))}
                </select>
                {selectedLicenseId && !licenseItemsLoading && licenseItems.length === 0 && (
                  <p className="mt-1 text-[11px] text-amber-700">{NO_LICENSE_ITEMS_MESSAGE}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Reporting Frequency *</label>
                  <select
                    value={selectedFrequencyId}
                    onChange={(e) => setSelectedFrequencyId(e.target.value)}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                  >
                    {frequencies.map((f) => (
                      <option key={f.frequency_id} value={f.frequency_id}>
                        {f.name} ({f.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">Target Allocation Depth *</label>
                  <select
                    value={allocationDepth}
                    onChange={(e) => setAllocationDepth(e.target.value)}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                  >
                    <option value="annual">Annual Target Only</option>
                    <option value="semi_annual">Annual → Semiannual</option>
                    <option value="quarterly">Annual → Quarterly</option>
                    <option value="monthly">Annual → Monthly</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Effective From *</label>
                  <Input
                    type="date"
                    required
                    value={effectiveFrom}
                    onChange={(e) => setEffectiveFrom(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Effective To</label>
                  <Input
                    type="date"
                    value={effectiveTo}
                    onChange={(e) => setEffectiveTo(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="tabRequiresReviewCheck"
                  checked={requiresReview}
                  onChange={(e) => setRequiresReview(e.target.checked)}
                  className="rounded text-teal-600 focus:ring-teal-500"
                />
                <label htmlFor="tabRequiresReviewCheck" className="text-xs cursor-pointer">
                  Require Federal Review & Approval for Daily Reports
                </label>
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsAssignModalOpen(false)}
                  disabled={isCreating}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className="bg-teal-600 hover:bg-teal-700 text-white"
                  disabled={isCreating}
                >
                  {isCreating ? "Assigning..." : "Assign Item"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Target Hierarchy Modal */}
      {targetModalAssignment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-xl max-h-[min(80dvh,calc(100vh-2rem))] overflow-y-auto overscroll-contain rounded-2xl bg-card border shadow-2xl p-4 sm:p-6 text-foreground animate-in fade-in zoom-in-95 duration-150">
            <h2 className="text-xl font-bold mb-1">Configure Target Allocation Hierarchy</h2>
            <p className="text-xs text-muted-foreground mb-4">
              Item: <span className="font-semibold text-foreground">{targetModalAssignment.productionItem?.name}</span> •{" "}
              Depth: <span className="font-semibold text-foreground capitalize">{targetModalAssignment.target_allocation_depth.replace("_", " ")}</span>
            </p>

            {targetError && (
              <div className="mb-4 rounded-lg bg-destructive/10 border border-destructive/20 p-3 text-xs text-destructive">
                {targetError}
              </div>
            )}

            <form onSubmit={handleSaveTargets} className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3 bg-muted/30 p-3 rounded-lg border">
                {modalPlan ? (
                  <div>
                    <label className="block text-xs font-medium mb-1">Reporting Plan Period</label>
                    <div className="min-h-8 px-3 py-1 rounded-md bg-card border flex flex-col justify-center text-xs font-medium text-foreground">
                      <span className="truncate font-semibold">{modalPlan.title || "Annual Plan"}</span>
                      <span className="text-[10px] text-muted-foreground font-mono">
                        {modalPlan.start_date} &rarr; {modalPlan.end_date} ({String(modalPlan.calendar_system || "EC").toUpperCase()})
                      </span>
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium mb-1">Target Year</label>
                    <Input
                      type="number"
                      value={targetYear}
                      onChange={(e) => setTargetYear(parseInt(e.target.value, 10) || 2026)}
                      className="h-8 text-xs font-semibold"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium mb-1">Target Unit</label>
                  <div className="h-8 px-3 rounded-md bg-card border flex items-center text-xs font-medium text-foreground">
                    {targetModalAssignment.defaultReportingUnit?.name || targetModalAssignment.productionItem?.baseUnit?.name}
                  </div>
                </div>
              </div>

              <div className="rounded-lg border p-4 bg-teal-50/50 dark:bg-teal-950/20 border-teal-200 dark:border-teal-800">
                <label className="block text-xs font-bold text-teal-950 dark:text-teal-200 mb-1">
                  Approved Annual Target ({modalPlan ? modalPlan.title : targetYear}) *
                </label>
                <Input
                  type="number"
                  step="0.0001"
                  required
                  placeholder="e.g. 12000"
                  value={annualQuantity}
                  onChange={(e) => setAnnualQuantity(e.target.value)}
                  className="font-bold text-base bg-card"
                />
              </div>

              {displayedChildPeriods.length > 0 && (
                <div className="space-y-2">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold">Sub-period Allocations:</span>
                    <span className={`font-mono font-bold ${isOverAllocated || isUnderAllocated ? "text-destructive" : "text-teal-600"}`}>
                      {calculatedChildSum.toLocaleString()} / {parentQuantityNum.toLocaleString()}
                      {unallocatedRemainder > 0 && ` (${unallocatedRemainder.toLocaleString()} remainder)`}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto p-2 border rounded-lg bg-card">
                    {displayedChildPeriods.map((child) => (
                      <div key={child.period_label} className="p-2 rounded border bg-muted/20 text-xs">
                        <span className="font-bold block mb-1 truncate" title={child.period_label}>{child.period_label}</span>
                        <Input
                          type="number"
                          step="0.0001"
                          placeholder="e.g. 2000"
                          value={childQuantities[child.period_label] || ""}
                          onChange={(e) =>
                            setChildQuantities((prev) => ({
                              ...prev,
                              [child.period_label]: e.target.value,
                            }))
                          }
                          className="h-8 text-xs font-mono"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium mb-1">Revision Reason</label>
                <Input
                  placeholder="e.g. Annual target approved"
                  value={revisionReason}
                  onChange={(e) => setRevisionReason(e.target.value)}
                  className="text-xs"
                />
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setTargetModalAssignment(null)}
                  disabled={isSavingTargets}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSavingTargets || isOverAllocated || isUnderAllocated}
                  className="bg-teal-600 hover:bg-teal-700 text-white"
                >
                  {isSavingTargets ? "Publishing..." : "Publish Targets"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Assignment Modal */}
      {isEditModalOpen && editingAssignment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-lg max-h-[min(80dvh,calc(100vh-2rem))] overflow-y-auto overscroll-contain rounded-2xl bg-card border shadow-2xl p-4 sm:p-6 text-foreground animate-in fade-in zoom-in-95 duration-150">
            <h2 className="text-xl font-bold mb-1">Edit Assignment Settings</h2>
            <p className="text-xs text-muted-foreground mb-4">
              Modify reporting schedule, permitted units, review policies, or status for this assignment.
            </p>

            {editError && (
              <div className="mb-4 rounded-lg bg-destructive/10 border border-destructive/20 p-3 text-xs text-destructive">
                {editError}
              </div>
            )}

            <form onSubmit={handleUpdateAssignment} className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3 bg-muted/30 p-3 rounded-lg border">
                <div>
                  <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider block">Production Item</span>
                  <span className="text-xs font-semibold text-foreground mt-0.5 block">
                    {editingAssignment.productionItem?.name} ({editingAssignment.productionItem?.code})
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    Base: {editingAssignment.productionItem?.baseUnit?.name || "Standard"}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider block">Current License</span>
                  <span className="text-xs font-semibold text-foreground mt-0.5 block font-mono">
                    {editingAssignment.license?.license_number || "Unlinked"}
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    {editingAssignment.license?.licenseType?.name || "Concession"}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Company Mining License *</label>
                <select
                  value={editLicenseId}
                  onChange={(e) => setEditLicenseId(e.target.value)}
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  {companyLicenses.map((lic) => (
                    <option key={lic.license_id} value={lic.license_id}>
                      {lic.license_number} — {lic.licenseType?.name || "License"} ({lic.mineral_type || "Concession"})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Reporting Frequency *</label>
                  <select
                    value={editFrequencyId}
                    onChange={(e) => setEditFrequencyId(e.target.value)}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                  >
                    {frequencies.map((f) => (
                      <option key={f.frequency_id} value={f.frequency_id}>
                        {f.name} ({f.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Target Allocation Depth *</label>
                  <select
                    value={editAllocationDepth}
                    onChange={(e) => setEditAllocationDepth(e.target.value)}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                  >
                    <option value="annual">Annual Target Only</option>
                    <option value="semi_annual">Annual → Semiannual</option>
                    <option value="quarterly">Annual → Quarterly</option>
                    <option value="monthly">Annual → Monthly</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Default Reporting Unit</label>
                <select
                  value={editDefaultUnitId}
                  onChange={(e) => setEditDefaultUnitId(e.target.value)}
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  <option value="">Standard (Base Unit)</option>
                  {(editingAssignment.productionItem?.supportedUnits || []).map((u: any) => (
                    <option key={u.unit_id} value={u.unit_id}>
                      {u.measurementUnit?.name || u.unit?.name || "Unit"} ({u.measurementUnit?.symbol || u.unit?.symbol || ""})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Effective From *</label>
                  <Input
                    type="date"
                    required
                    value={editEffectiveFrom}
                    onChange={(e) => setEditEffectiveFrom(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Effective To</label>
                  <Input
                    type="date"
                    value={editEffectiveTo}
                    onChange={(e) => setEditEffectiveTo(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-2 pt-1 border-t">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="editTabRequiresReviewCheck"
                    checked={editRequiresReview}
                    onChange={(e) => setEditRequiresReview(e.target.checked)}
                    className="rounded text-teal-600 focus:ring-teal-500"
                  />
                  <label htmlFor="editTabRequiresReviewCheck" className="text-xs cursor-pointer">
                    Require Federal Review & Approval for Reports
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="editTabIsActiveCheck"
                    checked={editIsActive}
                    onChange={(e) => setEditIsActive(e.target.checked)}
                    className="rounded text-teal-600 focus:ring-teal-500"
                  />
                  <label htmlFor="editTabIsActiveCheck" className="text-xs cursor-pointer font-medium">
                    Assignment is Active
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Administrative Notes</label>
                <textarea
                  rows={2}
                  className="w-full rounded-md border bg-background p-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                  placeholder="Optional assignment instructions..."
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                />
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsEditModalOpen(false)}
                  disabled={isUpdating}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className="bg-teal-600 hover:bg-teal-700 text-white"
                  disabled={isUpdating}
                >
                  {isUpdating ? "Saving Changes..." : "Save Settings"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Review Modal */}
      <FederalProductionTargetReviewModal
        assignmentId={reviewAssignmentId || ""}
        isOpen={!!reviewAssignmentId}
        onClose={() => setReviewAssignmentId(null)}
        onSuccess={() => refetch()}
      />
    </div>
  );
}

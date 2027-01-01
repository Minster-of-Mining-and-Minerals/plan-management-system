"use client";

import { useState, useMemo, useEffect } from "react";
import {
  Building2,
  Plus,
  Target,
  Layers,
  Clock,
  AlertTriangle,
  Settings2,
  ShieldCheck,
  Scale,
  RotateCcw,
  CheckCircle2,
  LockOpen,
  Calendar,
  Lock,
  ArrowLeft,
  Star,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { BackReportingTab } from "@/features/company-production/BackReportingTab";
import { buildPlanTargetStructure } from "@/lib/productionPeriods";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import { ColumnDef } from "@tanstack/react-table";
import type { ActionButton, FilterField } from "@/types/tableLayout";
import { useSearchParams } from "next/navigation";
import { matchesSearchQuery } from "@/utils/tableUtils";
import { CalendarSystemSelector } from "@/components/ui/calendar-system-selector";
import { DualCalendarDatePicker } from "@/components/ui/dual-calendar-date-picker";
import {
  calculateCalendarAnnualEndDate,
  formatDateByCalendar,
  generateCalendarPeriods,
  type CalendarSystem,
} from "@/utils/calendarUtils";

import {
  useGetAssignmentsQuery,
  useGetFavoriteAssignmentsQuery,
  useToggleFavoriteAssignmentMutation,
  useCreateAssignmentMutation,
  useUpdateAssignmentMutation,
  useSaveTargetHierarchyMutation,
  useGetFrequenciesQuery,
  useGetTargetPeriodsQuery,
  useListTargetAmendmentsQuery,
} from "@/redux/api/productionApi";
import { useLicenseProductionItems, NO_LICENSE_ITEMS_MESSAGE } from "./useLicenseProductionItems";
import { CompanyAssignmentLockModal } from "./CompanyAssignmentLockModal";
import { CompanyReportingPlansTab } from "./CompanyReportingPlansTab";
import { useGetCompaniesQuery } from "@/redux/api/companyApi";
import { useGetCompanyLicensesQuery } from "@/redux/api/licenseApi";
import type { CompanyProductionAssignment, CompanyReportingPlan, TargetPeriodNode } from "@/redux/types/production";
import { FederalProductionTargetReviewModal } from "@/features/production/FederalProductionTargetReviewModal";

export function CompanyProductionAssignmentsView() {
  const [selectedPlan, setSelectedPlan] = useState<CompanyReportingPlan | null>(null);

  if (!selectedPlan) {
    return <CompanyReportingPlansTab onSelectPlan={(plan) => setSelectedPlan(plan)} />;
  }

  return (
    <CompanyProductionAssignmentsInner
      activePlan={selectedPlan}
      onBackToPlans={() => setSelectedPlan(null)}
    />
  );
}

function CompanyProductionAssignmentsInner({
  activePlan,
  onBackToPlans,
}: {
  activePlan: CompanyReportingPlan;
  onBackToPlans: () => void;
}) {
  const searchParams = useSearchParams();
  const searchQuery = searchParams.get("search") || "";
  const [companyFilter, setCompanyFilter] = useState("all");
  const [reportingStatusFilter, setReportingStatusFilter] = useState("all");
  const [periodFilter, setPeriodFilter] = useState("all");
  const [collapsedCompanies, setCollapsedCompanies] = useState<Record<string, boolean>>({});

  const { data: favoriteAssignmentIds = [] } = useGetFavoriteAssignmentsQuery();
  const [toggleFavoriteAssignment] = useToggleFavoriteAssignmentMutation();
  const favoriteSet = useMemo(() => new Set(favoriteAssignmentIds), [favoriteAssignmentIds]);

  const planMonthPeriods = useMemo(() => {
    const cal = (String(activePlan.calendar_system || "EC").toUpperCase() === "GC" ? "GC" : "EC") as CalendarSystem;
    return generateCalendarPeriods(activePlan.start_date, activePlan.end_date, "monthly", cal);
  }, [activePlan.start_date, activePlan.end_date, activePlan.calendar_system]);

  const resolvedPeriodRange = useMemo(() => {
    if (periodFilter === "all") return null;
    const todayStr = new Date().toISOString().slice(0, 10);
    const currentIdx = planMonthPeriods.findIndex(
      (p) => todayStr >= p.start_date && todayStr <= p.end_date
    );
    if (periodFilter === "current_month") {
      return currentIdx >= 0 ? planMonthPeriods[currentIdx] : null;
    }
    if (periodFilter === "past_month") {
      if (currentIdx > 0) return planMonthPeriods[currentIdx - 1];
      const pastPeriods = planMonthPeriods.filter((p) => p.end_date < todayStr);
      return pastPeriods.length ? pastPeriods[pastPeriods.length - 1] : null;
    }
    return planMonthPeriods.find((p) => p.start_date === periodFilter) || null;
  }, [periodFilter, planMonthPeriods]);

  // Assignment Modal
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [selectedCompanyId, setSelectedCompanyId] = useState("");
  const [selectedLicenseId, setSelectedLicenseId] = useState("");
  const [selectedItemId, setSelectedItemId] = useState("");
  const { items: licenseItems, isFetching: licenseItemsLoading } = useLicenseProductionItems(
    selectedLicenseId,
    selectedItemId,
    setSelectedItemId
  );
  const [selectedFrequencyId, setSelectedFrequencyId] = useState("");
  const [allocationDepth, setAllocationDepth] = useState<string>("quarterly");
  const todayStr = new Date().toISOString().slice(0, 10);
  const [effectiveFrom, setEffectiveFrom] = useState(todayStr);
  const [calendarSystemOverride, setCalendarSystemOverride] = useState<string>("EC");
  const [effectiveTo, setEffectiveTo] = useState(() => calculateCalendarAnnualEndDate(todayStr, "EC"));
  const [requiresReview, setRequiresReview] = useState(false);
  const [notes, setNotes] = useState("");
  const [assignError, setAssignError] = useState("");

  const { data: assignCompanyLicenses = [] } = useGetCompanyLicensesQuery(selectedCompanyId, {
    skip: !selectedCompanyId,
  });

  // Target Hierarchy Configuration Modal
  const [targetModalAssignment, setTargetModalAssignment] = useState<CompanyProductionAssignment | null>(null);
  const [targetYear, setTargetYear] = useState<number>(new Date().getFullYear());
  const [annualQuantity, setAnnualQuantity] = useState<string>("");
  const [childQuantities, setChildQuantities] = useState<Record<string, string>>({});
  const [revisionReason, setRevisionReason] = useState("");
  const [targetError, setTargetError] = useState("");

  // Review Modal State
  const [reviewAssignmentId, setReviewAssignmentId] = useState<string | null>(null);
  const [lockedWindowAssignment, setLockedWindowAssignment] = useState<CompanyProductionAssignment | null>(null);

  // Edit Assignment Modal
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState<CompanyProductionAssignment | null>(null);
  const [editLicenseId, setEditLicenseId] = useState("");
  const [editItemId, setEditItemId] = useState("");
  const [editAllocationDepth, setEditAllocationDepth] = useState<string>("quarterly");
  const [editFrequencyId, setEditFrequencyId] = useState("");
  const [editDefaultUnitId, setEditDefaultUnitId] = useState("");
  const [editEffectiveFrom, setEditEffectiveFrom] = useState("");
  const [editEffectiveTo, setEditEffectiveTo] = useState("");
  const [editCalendarSystemOverride, setEditCalendarSystemOverride] = useState<string>("");
  const [editRequiresReview, setEditRequiresReview] = useState(false);
  const [editNotes, setEditNotes] = useState("");
  const [editIsActive, setEditIsActive] = useState(true);
  const [editIsCustomReportingWindow, setEditIsCustomReportingWindow] = useState(false);
  const [editReportingPhaseOpenDaysBefore, setEditReportingPhaseOpenDaysBefore] = useState("5");
  const [editReportingPhaseCloseDaysAfter, setEditReportingPhaseCloseDaysAfter] = useState("5");
  const [editAllowGracePeriod, setEditAllowGracePeriod] = useState(true);
  const [editCustomWindowNotes, setEditCustomWindowNotes] = useState("");
  const [editError, setEditError] = useState("");

  const { data: editCompanyLicenses = [] } = useGetCompanyLicensesQuery(editingAssignment?.company_id || "", {
    skip: !editingAssignment?.company_id,
  });

  const { data: assignments = [], isLoading, isError, refetch } = useGetAssignmentsQuery({
    plan_id: activePlan.plan_id,
  });
  const { data: companies = [] } = useGetCompaniesQuery();
  const { data: frequencies = [] } = useGetFrequenciesQuery();
  const { data: allAmendments = [] } = useListTargetAmendmentsQuery();

  const [statusCategoryFilter, setStatusCategoryFilter] = useState<
    "all" | "submissions" | "amendments" | "revision_requested" | "approved" | "rejected"
  >("all");
  const [reviewMode, setReviewMode] = useState<"submission" | "amendment">("submission");

  const [createAssignment, { isLoading: isCreatingAssignment }] = useCreateAssignmentMutation();
  const [updateAssignment, { isLoading: isUpdatingAssignment }] = useUpdateAssignmentMutation();
  const [saveTargetHierarchy, { isLoading: isSavingTargets }] = useSaveTargetHierarchyMutation();

  // Dynamic target period generator query for target hierarchy modal
  const modalPlan = useMemo(() => {
    if (!targetModalAssignment) return null;
    if ((targetModalAssignment as any).plan?.start_date && (targetModalAssignment as any).plan?.end_date) {
      return (targetModalAssignment as any).plan;
    }
    if (targetModalAssignment.plan_id && activePlan?.start_date && activePlan?.end_date) {
      return activePlan;
    }
    return null;
  }, [targetModalAssignment, activePlan]);

  const { data: generatedPeriods = [] } = useGetTargetPeriodsQuery(
    {
      year: targetYear,
      allocationDepth: targetModalAssignment ? targetModalAssignment.target_allocation_depth : "quarterly",
    },
    { skip: !targetModalAssignment || Boolean(modalPlan) }
  );

  const effectiveRootPeriod = useMemo(() => {
    if (!targetModalAssignment) return null;
    if (modalPlan) {
      return buildPlanTargetStructure(modalPlan, targetModalAssignment.target_allocation_depth);
    }
    return (
      generatedPeriods[0] || {
        target_period_type: "year" as const,
        period_label: String(targetYear),
        period_start_date: `${targetYear}-01-01`,
        period_end_date: `${targetYear}-12-31`,
        children: [],
      }
    );
  }, [targetModalAssignment, modalPlan, generatedPeriods, targetYear]);

  const pendingAmendmentsMap = useMemo(() => {
    const map = new Map<string, any>();
    for (const amd of allAmendments) {
      if (["amendment_submitted", "amendment_under_review"].includes(amd.status)) {
        map.set(amd.assignment_id, amd);
      }
    }
    return map;
  }, [allAmendments]);

  // Compute category counts
  const categoryCounts = useMemo(() => {
    let submissions = 0;
    let amendments = 0;
    let revisions = 0;
    let approved = 0;
    let rejected = 0;

    for (const a of assignments) {
      const rootTarget = a.targets?.find((t) => t.target_period_type === "year");
      const hasPendingAmd = pendingAmendmentsMap.has(a.assignment_id);

      if (hasPendingAmd) amendments++;
      if (rootTarget?.status === "submitted" || rootTarget?.status === "under_review") submissions++;
      if (rootTarget?.status === "revision_requested") revisions++;
      if (rootTarget?.status === "approved" || rootTarget?.status === "published") approved++;
      if (rootTarget?.status === "rejected") rejected++;
    }

    return {
      all: assignments.length,
      submissions,
      amendments,
      revisions,
      approved,
      rejected,
    };
  }, [assignments, pendingAmendmentsMap]);

  const filteredAssignments = useMemo(() => {
    const list = assignments.filter((a) => {
      const companyName = a.company?.name || "";
      const itemName = a.productionItem?.name || "";
      const matchesSearch = matchesSearchQuery(searchQuery, [companyName, itemName, a.company?.code || ""]);
      const matchesCompany = companyFilter === "all" || a.company_id === companyFilter;

      if (!matchesSearch || !matchesCompany) return false;

      // Reporting Status & Period filtering
      const reportsList = a.reports_summary?.reports || [];
      const periodReports = resolvedPeriodRange
        ? reportsList.filter(
            (r) =>
              (r.report_date >= resolvedPeriodRange.start_date &&
                r.report_date <= resolvedPeriodRange.end_date) ||
              (r.period_label && r.period_label === resolvedPeriodRange.period_label)
          )
        : reportsList;

      const rootTarget = a.targets?.find((t) => t.target_period_type === "year");
      const isDocOnly = a.license?.licenseType?.reporting_mode === "document_only";

      if (reportingStatusFilter === "reported") {
        if (periodReports.length === 0) return false;
      } else if (reportingStatusFilter === "not_reported") {
        if (periodReports.length > 0) return false;
      } else if (reportingStatusFilter === "not_started") {
        const hasAnyReport = (a.reports_summary?.total_reports ?? 0) > 0;
        const hasApprovedTarget =
          isDocOnly || rootTarget?.status === "approved" || rootTarget?.status === "published";
        if (hasAnyReport || (hasApprovedTarget && !isDocOnly)) return false;
      } else if (resolvedPeriodRange) {
        // When a specific period is picked with "all" status, keep all assignments
      }

      if (statusCategoryFilter === "all") return true;

      const hasPendingAmd = pendingAmendmentsMap.has(a.assignment_id);

      if (statusCategoryFilter === "amendments") return hasPendingAmd;
      if (statusCategoryFilter === "submissions") return rootTarget?.status === "submitted" || rootTarget?.status === "under_review";
      if (statusCategoryFilter === "revision_requested") return rootTarget?.status === "revision_requested";
      if (statusCategoryFilter === "approved") return rootTarget?.status === "approved" || rootTarget?.status === "published";
      if (statusCategoryFilter === "rejected") return rootTarget?.status === "rejected";

      return true;
    });

    // User-specific favorite pinning: pinned rows always appear on top
    return [...list].sort((a, b) => {
      const aFav = favoriteSet.has(a.assignment_id) ? 1 : 0;
      const bFav = favoriteSet.has(b.assignment_id) ? 1 : 0;
      return bFav - aFav;
    });
  }, [
    assignments,
    searchQuery,
    companyFilter,
    reportingStatusFilter,
    resolvedPeriodRange,
    statusCategoryFilter,
    pendingAmendmentsMap,
    favoriteSet,
  ]);

  const activeDisplayPeriod = useMemo(() => {
    return resolvedPeriodRange || null;
  }, [resolvedPeriodRange]);

  const countReportsInPeriod = (
    a: CompanyProductionAssignment,
    period: { period_label: string; start_date: string; end_date: string } | null
  ) => {
    const reportsList = a.reports_summary?.reports || [];
    if (!period) return reportsList.length;
    return reportsList.filter(
      (r) =>
        (r.report_date >= period.start_date && r.report_date <= period.end_date) ||
        (r.period_label && r.period_label === period.period_label)
    ).length;
  };

  const groupedCompanies = useMemo(() => {
    const map = new Map<
      string,
      {
        company_id: string;
        company_name: string;
        company_code: string;
        hasFavorite: boolean;
        assignments: CompanyProductionAssignment[];
      }
    >();

    for (const a of filteredAssignments) {
      const cId = a.company_id || "unknown";
      if (!map.has(cId)) {
        map.set(cId, {
          company_id: cId,
          company_name: a.company?.name || "Unknown Company",
          company_code: a.company?.code || "",
          hasFavorite: false,
          assignments: [],
        });
      }
      const grp = map.get(cId)!;
      if (favoriteSet.has(a.assignment_id)) grp.hasFavorite = true;
      grp.assignments.push(a);
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.hasFavorite !== b.hasFavorite) return a.hasFavorite ? -1 : 1;
      return a.company_name.localeCompare(b.company_name);
    });
  }, [filteredAssignments, favoriteSet]);

  const isCompanyExpanded = (companyIdKey: string) => !collapsedCompanies[companyIdKey];
  const toggleCompany = (companyIdKey: string) => {
    setCollapsedCompanies((prev) => ({ ...prev, [companyIdKey]: !prev[companyIdKey] }));
  };
  const expandAllCompanies = () => setCollapsedCompanies({});
  const collapseAllCompanies = () => {
    const next: Record<string, boolean> = {};
    for (const g of groupedCompanies) next[g.company_id] = true;
    setCollapsedCompanies(next);
  };

  // Synchronize assign license default when company or its licenses load
  useEffect(() => {
    if (assignCompanyLicenses.length > 0) {
      const active = assignCompanyLicenses.find((l) => l.status === "active") || assignCompanyLicenses[0];
      setSelectedLicenseId(active.license_id);
      if (active.effective_start_date) setEffectiveFrom(active.effective_start_date);
      if (active.effective_end_date) setEffectiveTo(active.effective_end_date);
    } else {
      setSelectedLicenseId("");
    }
  }, [assignCompanyLicenses]);

  const handleOpenAssignModal = () => {
    const firstCompany = companies[0]?.company_id || "";
    setSelectedCompanyId(firstCompany);
    setSelectedItemId(licenseItems[0]?.production_item_id || "");
    const daily = frequencies.find((f) => f.code === "daily") || frequencies[0];
    setSelectedFrequencyId(daily?.frequency_id || "");
    setAllocationDepth("quarterly");
    setEffectiveFrom("2026-07-08");
    setEffectiveTo("2027-07-07");
    setRequiresReview(false);
    setNotes("");
    setAssignError("");
    setIsAssignModalOpen(true);
  };

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    setAssignError("");

    if (!selectedLicenseId) {
      setAssignError("Please select a mining or exploration license owned by this company.");
      return;
    }

    if (!selectedCompanyId || !selectedItemId || !selectedFrequencyId) {
      setAssignError("Please fill out all required fields.");
      return;
    }

    try {
      await createAssignment({
        plan_id: activePlan.plan_id,
        company_id: selectedCompanyId,
        license_id: selectedLicenseId,
        production_item_id: selectedItemId,
        reporting_frequency_id: selectedFrequencyId,
        target_allocation_depth: allocationDepth as any,
        requires_review: requiresReview,
        notes: notes ? notes.trim() : null,
      }).unwrap();

      setIsAssignModalOpen(false);
      refetch();
    } catch (err: any) {
      setAssignError(err.data?.message || err.message || "Failed to create assignment.");
    }
  };

  const { items: editLicenseItems } = useLicenseProductionItems(
    isEditModalOpen ? editLicenseId : undefined,
    editItemId,
    setEditItemId
  );

  const handleOpenEditModal = (assignment: CompanyProductionAssignment) => {
    setEditingAssignment(assignment);
    setEditLicenseId(assignment.license_id || "");
    setEditItemId(assignment.mineral_id || assignment.production_item_id || "");
    setEditAllocationDepth(assignment.target_allocation_depth || "quarterly");
    setEditFrequencyId(assignment.reporting_frequency_id || "");
    setEditDefaultUnitId(assignment.default_reporting_unit_id || "");
    setEditEffectiveFrom(assignment.effective_from || "");
    setEditEffectiveTo(assignment.effective_to || "");
    setEditCalendarSystemOverride((assignment as any).calendar_system_override || "");
    setEditRequiresReview(!!assignment.requires_review);
    setEditNotes(assignment.notes || "");
    setEditIsActive(assignment.is_active !== false);
    setEditIsCustomReportingWindow(Boolean(assignment.is_custom_reporting_window));
    setEditReportingPhaseOpenDaysBefore(String(assignment.reporting_phase_open_days_before ?? 5));
    setEditReportingPhaseCloseDaysAfter(String(assignment.reporting_phase_close_days_after ?? 5));
    setEditAllowGracePeriod(assignment.allow_grace_period !== undefined ? Boolean(assignment.allow_grace_period) : true);
    setEditCustomWindowNotes(assignment.custom_window_notes || "");
    setEditError("");
    setIsEditModalOpen(true);
  };

  const handleUpdateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditError("");
    if (!editingAssignment) return;

    if (!editFrequencyId || !editEffectiveFrom) {
      setEditError("Reporting frequency and effective start date are required.");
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
          production_item_id: editItemId || undefined,
          mineral_id: editItemId || undefined,
          reporting_frequency_id: editFrequencyId,
          target_allocation_depth: editAllocationDepth as any,
          default_reporting_unit_id: editDefaultUnitId || null,
          effective_from: editEffectiveFrom,
          effective_to: editEffectiveTo || null,
          calendar_system_override: (editCalendarSystemOverride || null) as "EC" | "GC" | null,
          requires_review: editRequiresReview,
          is_custom_reporting_window: editIsCustomReportingWindow,
          reporting_phase_open_days_before: editIsCustomReportingWindow ? parseInt(editReportingPhaseOpenDaysBefore, 10) || 0 : null,
          reporting_phase_close_days_after: editIsCustomReportingWindow ? parseInt(editReportingPhaseCloseDaysAfter, 10) || 0 : null,
          allow_grace_period: editIsCustomReportingWindow ? editAllowGracePeriod : true,
          custom_window_notes: editIsCustomReportingWindow ? editCustomWindowNotes.trim() || null : null,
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
      (assignment as any).plan?.start_date && (assignment as any).plan?.end_date
        ? (assignment as any).plan
        : assignment.plan_id && activePlan?.start_date && activePlan?.end_date
        ? activePlan
        : null;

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

  const calculatedChildSum = useMemo(() => {
    let sum = 0;
    displayedChildPeriods.forEach((cp) => {
      const num = parseFloat(childQuantities[cp.period_label] || "");
      if (!isNaN(num)) sum += num;
    });
    return sum;
  }, [childQuantities, displayedChildPeriods]);

  const parentQuantityNum = parseFloat(annualQuantity);
  const validParentQuantity = isNaN(parentQuantityNum) ? 0 : parentQuantityNum;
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

  const columns: ColumnDef<CompanyProductionAssignment>[] = [
    {
      id: "favoritePin",
      header: "",
      cell: ({ row }) => {
        const isFav = favoriteSet.has(row.original.assignment_id);
        return (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            title={isFav ? "Unpin from top (only for your account)" : "Pin to top (only for your account)"}
            onClick={async () => {
              try {
                await toggleFavoriteAssignment(row.original.assignment_id).unwrap();
              } catch (err: any) {
                toast.error(err?.data?.message || "Failed to update favorite pin.");
              }
            }}
          >
            <Star
              className={`h-4 w-4 transition-colors ${
                isFav
                  ? "fill-amber-400 text-amber-500"
                  : "text-muted-foreground/50 hover:text-amber-500"
              }`}
            />
          </Button>
        );
      },
    },
    {
      accessorKey: "company",
      header: "Company",
      cell: ({ row }) => (
        <div>
          <div className="font-semibold text-foreground flex items-center gap-1.5">
            <Building2 className="h-3.5 w-3.5 text-teal-600 shrink-0" />
            {row.original.company?.name}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
            <span className="text-[11px] font-mono text-muted-foreground">
              {row.original.company?.code}
            </span>
            {row.original.license && (
              <a
                href={`/admin/licenses/${row.original.license.license_id}`}
                className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 hover:underline bg-blue-50 dark:bg-blue-950/40 px-1.5 py-0.2 rounded"
              >
                Lic: {row.original.license.license_number}
              </a>
            )}
          </div>
        </div>
      ),
    },
    {
      accessorKey: "productionItem",
      header: "Production Item",
      cell: ({ row }) => (
        <div>
          <div className="font-medium text-foreground">
            {row.original.productionItem?.name}
          </div>
          <span className="text-[11px] text-muted-foreground">
            Unit: {row.original.defaultReportingUnit?.name || row.original.productionItem?.baseUnit?.name || "Standard"}
          </span>
        </div>
      ),
    },
    {
      accessorKey: "reportingFrequency",
      header: "Reporting Frequency & Window",
      cell: ({ row }) => {
        const isCustom = row.original.is_custom_reporting_window;
        const freqName = row.original.reportingFrequency?.name || "Daily";
        const openDays = isCustom
          ? row.original.reporting_phase_open_days_before ?? 0
          : row.original.reportingFrequency?.reporting_phase_open_days_before ?? 0;
        const closeDays = isCustom
          ? row.original.reporting_phase_close_days_after ?? 0
          : row.original.reportingFrequency?.reporting_phase_close_days_after ?? 0;
        const allowGrace = isCustom
          ? row.original.allow_grace_period !== false
          : row.original.reportingFrequency?.allow_grace_period !== false;

        return (
          <div className="space-y-1">
            <Badge variant="outline" className="capitalize bg-muted/40 text-xs">
              <Clock className="h-3 w-3 mr-1 text-muted-foreground" />
              {freqName}
            </Badge>

            <div className="flex items-center gap-1 flex-wrap">
              {isCustom ? (
                <Badge variant="secondary" className="text-[10px] font-mono bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300 border-purple-200">
                  Custom: T-{openDays}d / +{closeDays}d
                </Badge>
              ) : (
                <Badge variant="outline" className="text-[10px] font-mono bg-slate-50 text-slate-600 border-slate-200">
                  Default: T-{openDays}d {allowGrace ? `/ +${closeDays}d` : ""}
                </Badge>
              )}
            </div>
          </div>
        );
      },
    },
    {
      accessorKey: "target_allocation_depth",
      header: "Target Allocation Depth",
      cell: ({ row }) => (
        <span className="inline-flex items-center gap-1 font-medium capitalize text-teal-700 dark:text-teal-300 text-xs">
          <Layers className="h-3 w-3" />
          {row.original.target_allocation_depth?.replace("_", " ")}
        </span>
      ),
    },
    {
      id: "currentPublishedTarget",
      header: "Production Target & Approval Status",
      accessorFn: (row) => {
        const rootTarget = row.targets?.find((t) => t.target_period_type === "year");
        return rootTarget ? Number(rootTarget.target_quantity ?? 0) : null;
      },
      cell: ({ row }) => {
        const rootTarget = row.original.targets?.find((t) => t.target_period_type === "year");
        const childTargets = row.original.targets?.filter((t) => t.target_period_type !== "year") || [];
        const pendingAmd = pendingAmendmentsMap.get(row.original.assignment_id);

        if (rootTarget) {
          const status = rootTarget.status;
          return (
            <div className="space-y-1">
              <div className="font-bold text-foreground text-xs flex items-center gap-1.5">
                <span>
                  {Number(rootTarget.target_quantity).toLocaleString()}{" "}
                  {rootTarget.unit?.symbol || "units"}
                </span>
                <span className="text-[10px] font-mono text-muted-foreground">v{rootTarget.version_number}</span>
                {Number(rootTarget.version_number || 1) > 1 && (
                  <Badge
                    variant="outline"
                    className="bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30 text-[10px]"
                    title={`Updated by ${(rootTarget as any).reviewer?.full_name || (rootTarget as any).creator?.full_name || (rootTarget as any).creator?.email || "Admin"}${rootTarget.revision_reason ? ` — ${rootTarget.revision_reason}` : ""}`}
                  >
                    Updated
                  </Badge>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {pendingAmd ? (
                  <Badge variant="outline" className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30 text-[10px] gap-1 font-mono">
                    <Scale className="h-2.5 w-2.5" /> Amendment Req
                  </Badge>
                ) : status === "approved" || status === "published" ? (
                  <Badge variant="outline" className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px] gap-1">
                    <CheckCircle2 className="h-2.5 w-2.5" /> Approved
                  </Badge>
                ) : status === "submitted" || status === "under_review" ? (
                  <Badge variant="outline" className="bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30 text-[10px] gap-1">
                    <Clock className="h-2.5 w-2.5" /> Under Review
                  </Badge>
                ) : status === "revision_requested" ? (
                  <Badge variant="outline" className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30 text-[10px] gap-1">
                    <RotateCcw className="h-2.5 w-2.5" /> Revision Req
                  </Badge>
                ) : status === "rejected" ? (
                  <Badge variant="outline" className="bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30 text-[10px] gap-1">
                    <AlertTriangle className="h-2.5 w-2.5" /> Rejected
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-[10px]">Draft</Badge>
                )}

                {childTargets.length > 0 && (
                  <span className="text-[10px] text-muted-foreground">&bull; {childTargets.length} periods</span>
                )}
              </div>
            </div>
          );
        }
        const isDocOnly = row.original.license?.licenseType?.reporting_mode === "document_only";
        if (isDocOnly) {
          return (
            <Badge
              variant="outline"
              className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px] gap-1"
            >
              <CheckCircle2 className="h-2.5 w-2.5" />
              Not Required
            </Badge>
          );
        }
        return (
          <span className="text-amber-600 dark:text-amber-400 italic flex items-center gap-1 text-xs">
            <AlertTriangle className="h-3 w-3" />
            Target Not Configured
          </span>
        );
      },
    },
    {
      id: "effectiveDates",
      header: "Effective Dates",
      accessorFn: (row) => row.effective_from || "",
      cell: ({ row }) => {
        const effCal = (
          row.original.calendar_system_override ||
          (String(row.original.reportingFrequency?.calendar_basis || "").toLowerCase() === "gregorian" ? "GC" : "EC")
        ) as CalendarSystem;
        return (
          <div className="flex flex-col gap-1">
            <span className="text-muted-foreground font-mono text-[11px]">
              {formatDateByCalendar(row.original.effective_from, effCal, { showSuffix: true })} →{" "}
              {row.original.effective_to
                ? formatDateByCalendar(row.original.effective_to, effCal, { showSuffix: true })
                : "Indefinite"}
            </span>
            <Badge variant="outline" className="w-fit text-[10px] font-mono">
              {effCal}
            </Badge>
          </div>
        );
      },
    },
    {
      id: "periodReportingStatus",
      header: activeDisplayPeriod
        ? `Reporting (${activeDisplayPeriod.period_label})`
        : "Reporting (All Periods)",
      accessorFn: (row) => countReportsInPeriod(row, activeDisplayPeriod),
      cell: ({ row }) => {
        const count = countReportsInPeriod(row.original, activeDisplayPeriod);
        const reportsList = row.original.reports_summary?.reports || [];
        const latestReport = reportsList.length
          ? [...reportsList].sort((a, b) => String(b.report_date).localeCompare(String(a.report_date)))[0]
          : null;
        const periodDesc = activeDisplayPeriod
          ? `${activeDisplayPeriod.period_label}: ${activeDisplayPeriod.start_date} → ${activeDisplayPeriod.end_date}`
          : latestReport?.period_label
          ? `Latest: ${latestReport.period_label}`
          : "All periods";
        return count > 0 ? (
          <Badge
            variant="outline"
            title={periodDesc}
            className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px] gap-1"
          >
            <CheckCircle2 className="h-2.5 w-2.5" />
            Reported ({count})
          </Badge>
        ) : (
          <Badge
            variant="outline"
            title={periodDesc}
            className="bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border-rose-300 dark:border-rose-800 text-[10px]"
          >
            Not Reported
          </Badge>
        );
      },
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => {
        const rootTarget = row.original.targets?.find((t) => t.target_period_type === "year");
        const isDocOnly = row.original.license?.licenseType?.reporting_mode === "document_only";
        const hasPendingAmendment = pendingAmendmentsMap.has(row.original.assignment_id);
        const isTargetSubmitted =
          rootTarget?.status === "submitted" ||
          rootTarget?.status === "under_review" ||
          rootTarget?.status === "revision_requested" ||
          rootTarget?.status === "approved" ||
          rootTarget?.status === "published" ||
          rootTarget?.status === "rejected";
        const isTargetApproved =
          rootTarget?.status === "approved" || rootTarget?.status === "published";
        const canManageWindows = isDocOnly || isTargetApproved;

        return (
          <div className="text-right flex items-center justify-end gap-2">
            {!isDocOnly && (
              hasPendingAmendment ? (
                <Button
                  variant="default"
                  size="sm"
                  onClick={() => {
                    setReviewMode("amendment");
                    setReviewAssignmentId(row.original.assignment_id);
                  }}
                  className="h-8 text-xs flex items-center gap-1.5 font-medium bg-amber-600 hover:bg-amber-700 text-white"
                >
                  <Scale className="h-3.5 w-3.5" />
                  Review Amendment
                </Button>
              ) : isTargetSubmitted ? (
                <Button
                  variant="default"
                  size="sm"
                  onClick={() => {
                    setReviewMode("submission");
                    setReviewAssignmentId(row.original.assignment_id);
                  }}
                  className="h-8 text-xs flex items-center gap-1.5 font-medium bg-amber-600 hover:bg-amber-700 text-white"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Review Targets
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  disabled
                  title="Target has not been submitted by the company yet"
                  className="h-8 text-xs flex items-center gap-1.5 text-muted-foreground opacity-70 cursor-not-allowed"
                >
                  <Clock className="h-3.5 w-3.5" />
                  Target Not Submitted
                </Button>
              )
            )}
            <Button
              variant="outline"
              size="sm"
              disabled={!canManageWindows}
              onClick={() => setLockedWindowAssignment(row.original)}
              className={`text-xs h-8 px-2 flex items-center gap-1 ${
                canManageWindows
                  ? "border-amber-300 text-amber-800 dark:text-amber-400 dark:border-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950"
                  : "opacity-60 cursor-not-allowed text-muted-foreground"
              }`}
              title={
                canManageWindows
                  ? "Manage Period Windows & Locks"
                  : "Windows / Lock is available once the production target is approved"
              }
            >
              <Lock className={`h-3.5 w-3.5 ${canManageWindows ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground"}`} />
              Windows / Lock
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleOpenEditModal(row.original)}
              className="h-8 text-xs flex items-center gap-1.5"
            >
              <Settings2 className="h-3.5 w-3.5 text-muted-foreground" />
              Edit Settings
            </Button>
            {!isDocOnly && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleOpenTargetModal(row.original)}
                className="h-8 text-xs flex items-center gap-1.5 font-medium bg-teal-50 text-teal-800 hover:bg-teal-100 dark:bg-teal-950 dark:text-teal-200"
              >
                <Target className="h-3.5 w-3.5 text-teal-600" />
                {rootTarget ? "Reallocate / Revise" : "Configure Targets"}
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  const filters: FilterField[] = [
    ...(companies.length > 0
      ? [
          {
            key: "company",
            label: "Company",
            type: "select" as const,
            placeholder: "All Companies",
            value: companyFilter,
            onChange: setCompanyFilter,
            options: [
              { label: "All Companies", value: "all" },
              ...companies.map((c) => ({
                label: `${c.name} (${c.code})`,
                value: c.company_id,
              })),
            ],
          },
        ]
      : []),
    {
      key: "reportingStatus",
      label: "Reporting Status",
      type: "select" as const,
      placeholder: "All Statuses",
      value: reportingStatusFilter,
      onChange: setReportingStatusFilter,
      options: [
        { label: "All Reporting Statuses", value: "all" },
        { label: "Reported / Submitted", value: "reported" },
        { label: "Not Reported", value: "not_reported" },
        { label: "Not Yet Started", value: "not_started" },
      ],
    },
    {
      key: "reportingPeriod",
      label: `Reporting Period (${activePlan.calendar_system || "EC"})`,
      type: "select" as const,
      placeholder: "All Periods",
      value: periodFilter,
      onChange: setPeriodFilter,
      options: [
        { label: "All Periods", value: "all" },
        { label: "This Month (Current)", value: "current_month" },
        { label: "Past Month (Previous)", value: "past_month" },
        ...planMonthPeriods.map((p) => ({
          label: `${p.period_label} (${formatDateByCalendar(p.start_date, (activePlan.calendar_system || "EC") as CalendarSystem, { showSuffix: false })})`,
          value: p.start_date,
        })),
      ],
    },
  ];

  const actions: ActionButton[] = [
    {
      label: "Back to Plans",
      icon: <ArrowLeft className="h-4 w-4" />,
      variant: "outline",
      onClick: onBackToPlans,
    },
    {
      label: "Assign Production Item",
      icon: <Plus className="h-4 w-4" />,
      variant: "default",
      onClick: handleOpenAssignModal,
    },
  ];

  return (
    <>
      <TableLayout
        title={activePlan.title}
        description={`Company product assignments & target hierarchies (${activePlan.calendar_system}: ${activePlan.start_date} → ${activePlan.end_date}).`}
        actions={actions}
        filters={filters}
        filterColumnsPerRow={3}
      >
        {/* Review Category Filter Pills */}
        <div className="flex flex-wrap items-center gap-2 mb-4 pb-2 border-b text-xs">
          <span className="text-muted-foreground font-semibold text-[11px] uppercase tracking-wider mr-1">
            Review Category:
          </span>

          <button
            type="button"
            onClick={() => setStatusCategoryFilter("all")}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center gap-1.5 ${
              statusCategoryFilter === "all"
                ? "bg-primary text-white"
                : "bg-muted/50 hover:bg-muted text-muted-foreground"
            }`}
          >
            All Assignments
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-black/10 dark:bg-white/20">
              {categoryCounts.all}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setStatusCategoryFilter("amendments")}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center gap-1.5 ${
              statusCategoryFilter === "amendments"
                ? "bg-amber-600 text-white"
                : "bg-muted/50 hover:bg-muted text-muted-foreground"
            }`}
          >
            <Scale className="h-3.5 w-3.5" />
            Amendment Requests
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
              statusCategoryFilter === "amendments" ? "bg-black/10" : categoryCounts.amendments > 0 ? "bg-amber-500 text-white" : "bg-black/10"
            }`}>
              {categoryCounts.amendments}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setStatusCategoryFilter("submissions")}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center gap-1.5 ${
              statusCategoryFilter === "submissions"
                ? "bg-blue-600 text-white"
                : "bg-muted/50 hover:bg-muted text-muted-foreground"
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            Initial Submissions
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
              statusCategoryFilter === "submissions" ? "bg-black/10" : categoryCounts.submissions > 0 ? "bg-blue-500 text-white" : "bg-black/10"
            }`}>
              {categoryCounts.submissions}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setStatusCategoryFilter("revision_requested")}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center gap-1.5 ${
              statusCategoryFilter === "revision_requested"
                ? "bg-orange-600 text-white"
                : "bg-muted/50 hover:bg-muted text-muted-foreground"
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Revision Requested
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-black/10 dark:bg-white/20">
              {categoryCounts.revisions}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setStatusCategoryFilter("approved")}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center gap-1.5 ${
              statusCategoryFilter === "approved"
                ? "bg-emerald-600 text-white"
                : "bg-muted/50 hover:bg-muted text-muted-foreground"
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Approved Targets
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-black/10 dark:bg-white/20">
              {categoryCounts.approved}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setStatusCategoryFilter("rejected")}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center gap-1.5 ${
              statusCategoryFilter === "rejected"
                ? "bg-rose-600 text-white"
                : "bg-muted/50 hover:bg-muted text-muted-foreground"
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            Rejected
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-black/10 dark:bg-white/20">
              {categoryCounts.rejected}
            </span>
          </button>
        </div>

        {/* Collapsible Company-Grouped Assignments */}
        {isLoading ? (
          <DataTable
            columns={columns}
            data={[]}
            isLoading={true}
          />
        ) : isError ? (
          <DataTable
            columns={columns}
            data={[]}
            isError={true}
            errorMessage="Failed to load company production assignments."
            onRetry={refetch}
          />
        ) : groupedCompanies.length === 0 ? (
          <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
            No company production assignments match the current filters.
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Showing <strong className="text-foreground">{groupedCompanies.length}</strong>{" "}
                {groupedCompanies.length === 1 ? "company" : "companies"} ({filteredAssignments.length} assignments)
              </span>
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={expandAllCompanies}>
                  Expand All
                </Button>
                <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={collapseAllCompanies}>
                  Collapse All
                </Button>
              </div>
            </div>

            {groupedCompanies.map((group) => {
              const isExpanded = isCompanyExpanded(group.company_id);
              const reportedInGroup = group.assignments.filter(
                (a) => countReportsInPeriod(a, activeDisplayPeriod) > 0
              ).length;
              const totalInGroup = group.assignments.length;
              const allReported = totalInGroup > 0 && reportedInGroup === totalInGroup;
              const noneReported = reportedInGroup === 0;
              return (
                <div
                  key={group.company_id}
                  className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900 shadow-sm transition-all"
                >
                  <div
                    onClick={() => toggleCompany(group.company_id)}
                    className="w-full flex items-center justify-between p-3.5 bg-slate-50/90 hover:bg-slate-100 dark:bg-slate-800/60 dark:hover:bg-slate-800 transition-colors cursor-pointer select-none border-b border-slate-200/80 dark:border-slate-800"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-1 rounded-md bg-white dark:bg-slate-700 shadow-xs text-slate-500 shrink-0">
                        {isExpanded ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </div>
                      <Building2 className="h-5 w-5 text-teal-600 shrink-0" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold text-sm sm:text-base text-slate-900 dark:text-slate-100 truncate">
                            {group.company_name}
                          </h3>
                          {group.company_code && (
                            <Badge variant="outline" className="text-[11px] font-mono">
                              {group.company_code}
                            </Badge>
                          )}
                          <Badge
                            variant="secondary"
                            className="text-[11px] font-mono px-2 py-0.5 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 shrink-0"
                          >
                            {group.assignments.length}{" "}
                            {group.assignments.length === 1 ? "Item" : "Items"}
                          </Badge>
                          <Badge
                            variant="outline"
                            className={`text-[11px] font-mono px-2 py-0.5 shrink-0 ${
                              allReported
                                ? "bg-emerald-500/15 text-emerald-700 border-emerald-500/30"
                                : noneReported
                                ? "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-300"
                                : "bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300"
                            }`}
                          >
                            {reportedInGroup}/{totalInGroup} Reported
                            {activeDisplayPeriod ? ` (${activeDisplayPeriod.period_label})` : ""}
                          </Badge>
                          {group.hasFavorite && (
                            <Badge
                              variant="outline"
                              className="text-[10px] bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 gap-1"
                            >
                              <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-500" />
                              Pinned
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="p-2 sm:p-4 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800">
                      <DataTable
                        columns={columns}
                        data={group.assignments}
                        defaultPageSize={10}
                        resetKey={`${searchQuery}-${companyFilter}-${reportingStatusFilter}-${periodFilter}-${group.company_id}`}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </TableLayout>

      {/* Modal 1: Assign Production Item */}
      {isAssignModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4">
          <div className="w-full max-w-3xl rounded-2xl bg-card border shadow-2xl text-foreground animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 pt-5 pb-3 border-b">
              <h2 className="text-lg sm:text-xl font-bold">Assign Production Item to Company</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Authorize a company to report production and establish their reporting schedule.
              </p>
            </div>

            <form onSubmit={handleCreateAssignment}>
              <div className="px-6 py-4 space-y-3.5 text-sm">
                {assignError && (
                  <div className="rounded-lg bg-destructive/10 border border-destructive/20 p-2.5 text-xs text-destructive">
                    {assignError}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Company *</label>
                    <select
                      value={selectedCompanyId}
                      onChange={(e) => setSelectedCompanyId(e.target.value)}
                      className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                    >
                      {companies.map((c) => (
                        <option key={c.company_id} value={c.company_id}>
                          {c.name} ({c.code})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Company Mining License *</label>
                    {assignCompanyLicenses.length === 0 ? (
                      <div className="rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                        No registered licenses found for this company.
                      </div>
                    ) : (
                      <select
                        value={selectedLicenseId}
                        onChange={(e) => {
                          const licId = e.target.value;
                          setSelectedLicenseId(licId);
                          const matched = assignCompanyLicenses.find((l) => l.license_id === licId);
                          if (matched?.effective_start_date) setEffectiveFrom(matched.effective_start_date);
                          if (matched?.effective_end_date) setEffectiveTo(matched.effective_end_date);
                        }}
                        className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                      >
                        {assignCompanyLicenses.map((lic) => (
                          <option key={lic.license_id} value={lic.license_id}>
                            {lic.license_number} — {lic.licenseType?.name || "License"} ({lic.mineral_type || "Concession"})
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
                          {i.name} ({i.code}) — Base: {i.baseUnit?.symbol || i.baseUnit?.name}
                        </option>
                      ))}
                    </select>
                    {selectedLicenseId && !licenseItemsLoading && licenseItems.length === 0 && (
                      <p className="mt-1 text-[11px] text-amber-700">{NO_LICENSE_ITEMS_MESSAGE}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Reporting Frequency *</label>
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
                    <label className="block text-xs font-semibold mb-1">Target Allocation Depth *</label>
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

                  <div className="flex flex-col justify-end">
                    <div className="rounded-md border bg-blue-50/50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-900 px-3 py-2 text-xs text-blue-800 dark:text-blue-200">
                      <strong>Plan Schedule:</strong> {activePlan.title} ({activePlan.calendar_system}: {activePlan.start_date} &rarr; {activePlan.end_date})
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 items-center pt-1">
                  <div className="flex items-center gap-2 rounded-md border bg-muted/20 px-3 py-2">
                    <input
                      type="checkbox"
                      id="requiresReviewCheck"
                      checked={requiresReview}
                      onChange={(e) => setRequiresReview(e.target.checked)}
                      className="rounded text-teal-600 focus:ring-teal-500"
                    />
                    <label htmlFor="requiresReviewCheck" className="text-xs font-medium cursor-pointer">
                      Require Federal Review &amp; Approval for Daily Reports
                    </label>
                  </div>

                  <div>
                    <Input
                      placeholder="Optional administrative notes..."
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="h-9 text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="px-6 py-3 border-t bg-muted/10 flex flex-col-reverse sm:flex-row sm:justify-end gap-2 rounded-b-2xl">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsAssignModalOpen(false)}
                  disabled={isCreatingAssignment}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className="bg-teal-600 hover:bg-teal-700 text-white"
                  disabled={isCreatingAssignment}
                >
                  {isCreatingAssignment ? "Assigning..." : "Assign Item"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Configure / Revise Target Hierarchy */}
      {targetModalAssignment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-2xl max-h-[min(80dvh,calc(100vh-2rem))] overflow-y-auto overscroll-contain rounded-2xl bg-card border shadow-2xl p-4 sm:p-6 text-foreground animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-start justify-between mb-2">
              <div>
                <h2 className="text-xl font-bold">Configure Target Allocation Hierarchy</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Company: <span className="font-semibold text-foreground">{targetModalAssignment.company?.name}</span> • Item:{" "}
                  <span className="font-semibold text-foreground">{targetModalAssignment.productionItem?.name}</span>
                </p>
              </div>
              <Badge variant="outline" className="capitalize bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300">
                Depth: {targetModalAssignment.target_allocation_depth.replace("_", " ")}
              </Badge>
            </div>

            {targetError && (
              <div className="mb-4 rounded-lg bg-destructive/10 border border-destructive/20 p-3 text-xs text-destructive">
                {targetError}
              </div>
            )}

            <form onSubmit={handleSaveTargets} className="space-y-4 text-sm mt-3">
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
                  <label className="block text-xs font-medium mb-1">Target Measurement Unit</label>
                  <div className="h-8 px-3 rounded-md bg-card border flex items-center text-xs font-medium text-foreground">
                    {targetModalAssignment.defaultReportingUnit?.name || targetModalAssignment.productionItem?.baseUnit?.name}{" "}
                    ({targetModalAssignment.defaultReportingUnit?.symbol || targetModalAssignment.productionItem?.baseUnit?.symbol})
                  </div>
                </div>
              </div>

              <div className="rounded-lg border p-4 bg-teal-50/50 dark:bg-teal-950/20 border-teal-200 dark:border-teal-800">
                <label className="block text-xs font-bold text-teal-950 dark:text-teal-200 mb-1">
                  Approved Annual Target ({modalPlan ? modalPlan.title : targetYear}) *
                </label>
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    step="0.0001"
                    required
                    placeholder="e.g., 12000"
                    value={annualQuantity}
                    onChange={(e) => setAnnualQuantity(e.target.value)}
                    className="font-bold text-base bg-card"
                  />
                  <span className="font-semibold text-xs text-muted-foreground whitespace-nowrap">
                    {targetModalAssignment.defaultReportingUnit?.symbol || targetModalAssignment.productionItem?.baseUnit?.symbol}
                  </span>
                </div>
              </div>

              {displayedChildPeriods.length > 0 && (
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-foreground">
                      Sub-Period Target Allocations ({targetModalAssignment.target_allocation_depth.replace("_", " ")})
                    </label>
                    <div className="text-xs">
                      <span className="text-muted-foreground">Allocated: </span>
                      <span className={`font-mono font-bold ${isOverAllocated || isUnderAllocated ? "text-destructive" : "text-teal-600"}`}>
                        {calculatedChildSum.toLocaleString()} / {parentQuantityNum.toLocaleString()}
                      </span>
                      {unallocatedRemainder > 0 && (
                        <span className="text-muted-foreground text-[11px] ml-1.5">
                          ({unallocatedRemainder.toLocaleString()} unallocated)
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 max-h-56 overflow-y-auto p-2 border rounded-lg bg-card">
                    {displayedChildPeriods.map((child) => (
                      <div key={child.period_label} className="p-2.5 rounded-md border bg-muted/20">
                        <div className="flex justify-between items-center mb-1 gap-1">
                          <span className="font-bold text-xs truncate" title={child.period_label}>{child.period_label}</span>
                          <span className="text-[10px] text-muted-foreground font-mono shrink-0">
                            {child.period_start_date.slice(5)} to {child.period_end_date.slice(5)}
                          </span>
                        </div>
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
                <label className="block text-xs font-medium mb-1">
                  Revision Reason / Audit Note
                </label>
                <Input
                  placeholder="e.g., Initial approved target configuration, or Mid-year expansion adjustment"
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
                  {isSavingTargets ? "Publishing Targets..." : "Publish Approved Targets"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 3: Edit Assignment Settings */}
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
              <div className="bg-muted/30 p-3 rounded-lg border">
                <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider block">Company</span>
                <span className="text-xs font-semibold text-foreground flex items-center gap-1 mt-0.5">
                  <Building2 className="h-3.5 w-3.5 text-teal-600 shrink-0" />
                  {editingAssignment.company?.name}
                </span>
                <span className="text-[10px] font-mono text-muted-foreground">{editingAssignment.company?.code}</span>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Company License *</label>
                <select
                  value={editLicenseId}
                  onChange={(e) => setEditLicenseId(e.target.value)}
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  {editCompanyLicenses.map((lic) => (
                    <option key={lic.license_id} value={lic.license_id}>
                      {lic.license_number} — {lic.licenseType?.name || "License"} ({lic.mineral_type || "Concession"})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Assigned Product (Mineral / Item) *</label>
                <select
                  value={editItemId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setEditItemId(nextId);
                    const matched = editLicenseItems.find((i) => i.production_item_id === nextId);
                    if (matched) {
                      setEditDefaultUnitId(matched.default_reporting_unit_id || matched.base_unit_id || "");
                    }
                  }}
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  {editingAssignment.productionItem &&
                    !editLicenseItems.some(
                      (i) =>
                        i.production_item_id ===
                        (editingAssignment.mineral_id || editingAssignment.production_item_id)
                    ) && (
                      <option value={editingAssignment.mineral_id || editingAssignment.production_item_id || ""}>
                        {editingAssignment.productionItem.name} ({editingAssignment.productionItem.code})
                      </option>
                    )}
                  {editLicenseItems.map((i) => (
                    <option key={i.production_item_id} value={i.production_item_id}>
                      {i.name} ({i.code}) — Base: {i.baseUnit?.symbol || i.baseUnit?.name || "Unit"}
                    </option>
                  ))}
                </select>
              </div>

              {(() => {
                const selectedEditLic = editCompanyLicenses.find((l) => l.license_id === editLicenseId) || editingAssignment.license;
                const isEditDocOnly = selectedEditLic?.licenseType?.reporting_mode === "document_only";
                return (
                  <>
                    <div className={isEditDocOnly ? "" : "grid grid-cols-2 gap-3"}>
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

                      {!isEditDocOnly && (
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
                      )}
                    </div>

                    {!isEditDocOnly && (
                      <div>
                        <label className="block text-xs font-medium mb-1">Default Reporting Unit</label>
                        <select
                          value={editDefaultUnitId}
                          onChange={(e) => setEditDefaultUnitId(e.target.value)}
                          className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                        >
                          <option value="">Standard (Base Unit)</option>
                          {(
                            editLicenseItems.find((i) => i.production_item_id === editItemId)?.supportedUnits ||
                            editingAssignment.productionItem?.supportedUnits ||
                            []
                          ).map((u: any) => (
                            <option key={u.unit_id} value={u.unit_id}>
                              {u.measurementUnit?.name || u.unit?.name || "Unit"} ({u.measurementUnit?.symbol || u.unit?.symbol || ""})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </>
                );
              })()}

              <div>
                <label className="block text-xs font-medium mb-1">Calendar System</label>
                <CalendarSystemSelector
                  value={
                    ((editCalendarSystemOverride ||
                      (String(editingAssignment.reportingFrequency?.calendar_basis || "").toLowerCase() === "gregorian"
                        ? "GC"
                        : "EC")) as CalendarSystem)
                  }
                  onChange={(cal) => setEditCalendarSystemOverride(cal)}
                  size="sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Effective From *</label>
                  <DualCalendarDatePicker
                    value={editEffectiveFrom}
                    onChange={setEditEffectiveFrom}
                    calendarSystem={
                      ((editCalendarSystemOverride ||
                        (String(editingAssignment.reportingFrequency?.calendar_basis || "").toLowerCase() === "gregorian"
                          ? "GC"
                          : "EC")) as CalendarSystem)
                    }
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Effective To</label>
                  <DualCalendarDatePicker
                    value={editEffectiveTo}
                    onChange={setEditEffectiveTo}
                    calendarSystem={
                      ((editCalendarSystemOverride ||
                        (String(editingAssignment.reportingFrequency?.calendar_basis || "").toLowerCase() === "gregorian"
                          ? "GC"
                          : "EC")) as CalendarSystem)
                    }
                  />
                </div>
              </div>

              <div className="space-y-2 pt-1 border-t">
                {/* Reporting Window Configuration */}
                <div className="p-3 rounded-lg border border-purple-200 dark:border-purple-900/60 bg-purple-50/40 dark:bg-purple-950/20 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <label htmlFor="editCustomWindow" className="text-xs font-semibold cursor-pointer text-purple-950 dark:text-purple-200 block">
                        Custom Reporting Window Override
                      </label>
                      <p className="text-[10px] text-muted-foreground">
                        Customize period open lead days and grace period close days for this assignment
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      id="editCustomWindow"
                      checked={editIsCustomReportingWindow}
                      onChange={(e) => setEditIsCustomReportingWindow(e.target.checked)}
                      className="rounded text-purple-600 focus:ring-purple-500 h-4 w-4"
                    />
                  </div>

                  {editIsCustomReportingWindow ? (
                    <div className="space-y-3 pt-2 border-t border-purple-200/60 dark:border-purple-900/40">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium mb-1">Opens (Days Before End)</label>
                          <Input
                            type="number"
                            min="0"
                            value={editReportingPhaseOpenDaysBefore}
                            onChange={(e) => setEditReportingPhaseOpenDaysBefore(e.target.value)}
                            className="h-8 text-xs"
                            placeholder="e.g. 5"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium mb-1">Grace Window (Days After End)</label>
                          <Input
                            type="number"
                            min="0"
                            value={editReportingPhaseCloseDaysAfter}
                            onChange={(e) => setEditReportingPhaseCloseDaysAfter(e.target.value)}
                            className="h-8 text-xs"
                            placeholder="e.g. 5"
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          id="editAllowGrace"
                          checked={editAllowGracePeriod}
                          onChange={(e) => setEditAllowGracePeriod(e.target.checked)}
                          className="rounded text-purple-600 focus:ring-purple-500 h-3.5 w-3.5"
                        />
                        <label htmlFor="editAllowGrace" className="text-[11px] font-medium cursor-pointer">
                          Allow Grace Period Submissions
                        </label>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium mb-1">Custom Window Justification</label>
                        <Input
                          value={editCustomWindowNotes}
                          onChange={(e) => setEditCustomWindowNotes(e.target.value)}
                          className="h-8 text-xs"
                          placeholder="e.g., Concession agreement special terms"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="text-[11px] text-muted-foreground italic flex items-center gap-1.5 pt-1 border-t border-purple-200/40 dark:border-purple-900/30">
                      <Clock className="h-3 w-3 text-purple-500 shrink-0" />
                      <span>Inherits global frequency default window for reporting open & grace periods.</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="editRequiresReviewCheck"
                    checked={editRequiresReview}
                    onChange={(e) => setEditRequiresReview(e.target.checked)}
                    className="rounded text-teal-600 focus:ring-teal-500"
                  />
                  <label htmlFor="editRequiresReviewCheck" className="text-xs cursor-pointer">
                    Require Federal Review & Approval for Reports
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="editIsActiveCheck"
                    checked={editIsActive}
                    onChange={(e) => setEditIsActive(e.target.checked)}
                    className="rounded text-teal-600 focus:ring-teal-500"
                  />
                  <label htmlFor="editIsActiveCheck" className="text-xs cursor-pointer font-medium">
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
                  disabled={isUpdatingAssignment}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className="bg-teal-600 hover:bg-teal-700 text-white"
                  disabled={isUpdatingAssignment}
                >
                  {isUpdatingAssignment ? "Saving Changes..." : "Save Settings"}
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

      <CompanyAssignmentLockModal
        isOpen={Boolean(lockedWindowAssignment)}
        onClose={() => setLockedWindowAssignment(null)}
        assignment={lockedWindowAssignment}
      />
    </>
  );
}

"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ColumnDef } from "@tanstack/react-table";
import {
  useGetShortTermPlansQuery,
  useGetShortTermPlanDetailQuery,
  useGetShortTermConfigurationsQuery,
  useCreateShortTermPlanMutation,
  useAddShortTermKpiMutation,
  useUpdateShortTermKpiMutation,
  useDeleteShortTermKpiMutation,
  useGetShortTermApprovalsQuery,
  useApproveShortTermReportMutation,
  useValidateShortTermReportMutation,
  useRejectShortTermReportMutation,
} from "@/redux/api/shortTermPlanApi";
import { useGetGovernmentStructuresQuery } from "@/redux/api/governmentStructureApi";
import { useGetInternalStructuresQuery } from "@/redux/api/internalStructureApi";
import { useGetUsersQuery } from "@/redux/api/userApi";
import type {
  ShortTermPlan,
  ShortTermKpi,
  ShortTermFrequency,
  ShortTermEvaluationMode,
} from "@/redux/types/shortTermPlan";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import type { FilterField, ActionButton } from "@/types/tableLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CalendarSystemSelector } from "@/components/ui/calendar-system-selector";
import { DualCalendarDatePicker } from "@/components/ui/dual-calendar-date-picker";
import type { CalendarSystem } from "@/utils/calendarUtils";
import { AssignShortTermKpiModal } from "./AssignShortTermKpiModal";
import { ShortTermConfigurationModal } from "./ShortTermConfigurationModal";
import { DuplicateShortTermPlanModal } from "./DuplicateShortTermPlanModal";
import { EditShortTermPlanModal } from "./EditShortTermPlanModal";
import { ShortTermDashboardTab } from "./ShortTermDashboardTab";
import { usePermissions } from "@/hooks/usePermissions";
import { useStructureScope } from "@/hooks/useStructureScope";
import { useGovernmentStructureListParams } from "@/hooks/useGovernmentStructureListParams";
import { useDeleteShortTermPlanMutation } from "@/redux/api/shortTermPlanApi";
import { actionFeedback } from "@/components/action-feedback";
import {
  Plus,
  Share2,
  Eye,
  Edit,
  Trash2,
  Copy,
  Settings,
  ArrowLeft,
  Building2,
  Calendar,
  Clock,
  Layers,
  User,
  CheckCircle2,
  TrendingUp,
  LayoutList,
  LayoutGrid,
  Search,
  AlertTriangle,
  ClipboardCheck,
  Paperclip,
  XCircle,
} from "lucide-react";
import { ReportReviewBadge } from "./ReportReviewBadge";
import {
  AttachmentPreviewModal,
  type PreviewableAttachment,
} from "@/components/common/AttachmentPreviewModal";
import { toast } from "sonner";

// In-memory filter cache: persists across SPA navigation (e.g. Back to KPI List) and resets on browser refresh.
let cachedShortTermPlanFilters: {
  selectedPlanId: string;
  displayFormat: "table" | "cards";
  planSearch: string;
  activeTab: "kpis" | "analytics" | "config";
  kpiViewScopeOverride: "all" | "mine" | "approvals" | null;
  sectorFilter: string;
  frequencyFilter: string;
  evalModeFilter: string;
  assignmentFilter: string;
  kpiSectorFilter: string;
  searchQuery: string;
} | null = null;

export function ShortTermPlanView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialPlanId = searchParams.get("planId") || "";

  const { check } = usePermissions();
  const { isSuperAdmin } = useStructureScope();
  const govListParams = useGovernmentStructureListParams({ is_active: true });
  const canViewAll = isSuperAdmin || check({ anyPermissions: ["SHORT_TERM_PLAN:VIEW_ALL", "SHORT_TERM_PLAN:MANAGE"] });
  const canViewOwn = isSuperAdmin || check({ anyPermissions: ["SHORT_TERM_PLAN:VIEW_OWN", "SHORT_TERM_PLAN:MANAGE"] });
  const canCreatePlan = check({ anyPermissions: ["SHORT_TERM_PLAN:CREATE", "SHORT_TERM_PLAN:MANAGE"] });
  const canEditKpi = check({ anyPermissions: ["SHORT_TERM_PLAN:EDIT", "SHORT_TERM_PLAN:MANAGE"] });
  const canAssignKpi = check({ anyPermissions: ["SHORT_TERM_PLAN:ASSIGN", "SHORT_TERM_PLAN:MANAGE"] });
  const canDeleteKpi = check({ anyPermissions: ["SHORT_TERM_PLAN:DELETE", "SHORT_TERM_PLAN:MANAGE"] });
  const canApproveReports =
    check({ anyPermissions: ["SHORT_TERM_PLAN:APPROVE", "SHORT_TERM_PLAN:VALIDATE"] }) || isSuperAdmin;
  const { data: approvalsData } = useGetShortTermApprovalsQuery(
    { status: "pending_approval" },
    { skip: !canApproveReports }
  );
  const pendingApprovals = approvalsData?.counts?.pending_approval ?? 0;
  const [approveReport, { isLoading: isApproving }] = useApproveShortTermReportMutation();
  const [validateReport, { isLoading: isValidating }] = useValidateShortTermReportMutation();
  const [rejectReport, { isLoading: isRejecting }] = useRejectShortTermReportMutation();
  const [quickReview, setQuickReview] = useState<{
    kpi: ShortTermKpi;
    mode: "approve" | "validate" | "reject";
    reportId: string;
  } | null>(null);
  const [quickComment, setQuickComment] = useState("");
  const [previewFile, setPreviewFile] = useState<PreviewableAttachment | null>(null);

  const canReadGov = isSuperAdmin || check({ anyPermissions: ["GOVERNMENT_STRUCTURES:READ"] });
  const canReadInternal = isSuperAdmin || check({ anyPermissions: ["INTERNAL_STRUCTURES:READ"] });
  const canReadUsers = isSuperAdmin || check({ anyPermissions: ["USERS:READ"] });

  const searchQuery = (searchParams.get("search") || "").trim().toLowerCase();

  // Navigation mode: directory (landing) or workspace (detailed plan view)
  const [viewMode, setViewMode] = useState<"directory" | "workspace">(
    initialPlanId ? "workspace" : "directory"
  );
  const [displayFormat, setDisplayFormat] = useState<"table" | "cards">(
    () => cachedShortTermPlanFilters?.displayFormat || "table"
  );
  const [planSearch, setPlanSearch] = useState<string>(
    () => cachedShortTermPlanFilters?.planSearch || ""
  );
  const [activeTab, setActiveTab] = useState<"kpis" | "analytics" | "config">(
    () => (initialPlanId && cachedShortTermPlanFilters?.activeTab) || "kpis"
  );

  const [kpiViewScopeOverride, setKpiViewScopeOverride] = useState<"all" | "mine" | "approvals" | null>(
    () => cachedShortTermPlanFilters?.kpiViewScopeOverride ?? null
  );
  const kpiViewScope: "all" | "mine" | "approvals" =
    kpiViewScopeOverride === "approvals" && canApproveReports
      ? "approvals"
      : kpiViewScopeOverride === "mine" && canViewOwn
      ? "mine"
      : kpiViewScopeOverride === "all" && canViewAll
      ? "all"
      : canViewAll
      ? "all"
      : canApproveReports
      ? "approvals"
      : "mine";

  const [sectorFilter, setSectorFilter] = useState<string>(
    () => cachedShortTermPlanFilters?.sectorFilter || "all"
  );
  const { data: plans = [], isLoading: isLoadingPlans } = useGetShortTermPlansQuery({
    ...(sectorFilter !== "all" ? { government_structure_id: sectorFilter } : {}),
    view_scope: kpiViewScope,
  });
  const [selectedPlanId, setSelectedPlanId] = useState<string>(initialPlanId);

  const activePlanId = useMemo(() => {
    if (viewMode === "workspace" && selectedPlanId) {
      return selectedPlanId;
    }
    if (selectedPlanId && plans.some((p) => p.short_term_plan_id === selectedPlanId)) {
      return selectedPlanId;
    }
    return plans[0]?.short_term_plan_id || "";
  }, [viewMode, selectedPlanId, plans]);

  const {
    data: planDetail,
    isLoading: isLoadingDetail,
    isFetching: isFetchingDetail,
    refetch: refetchDetail,
  } = useGetShortTermPlanDetailQuery(
    { planId: activePlanId, view_scope: kpiViewScope },
    { skip: !activePlanId }
  );

  const { data: configs = [] } = useGetShortTermConfigurationsQuery();
  const { data: sectors = [] } = useGetGovernmentStructuresQuery(
    govListParams.params,
    { skip: govListParams.skip || !canReadGov }
  );
  const { data: internalDepts = [] } = useGetInternalStructuresQuery(
    { is_active: true },
    { skip: !canReadInternal }
  );
  const { data: users = [] } = useGetUsersQuery(
    { limit: 200 },
    { skip: !canReadUsers }
  );

  const [createPlan, { isLoading: isCreatingPlan }] = useCreateShortTermPlanMutation();
  const [addKpi, { isLoading: isAddingKpi }] = useAddShortTermKpiMutation();
  const [updateKpi, { isLoading: isUpdatingKpi }] = useUpdateShortTermKpiMutation();
  const [deleteKpi] = useDeleteShortTermKpiMutation();

  const [deletePlan] = useDeleteShortTermPlanMutation();
  const [editingPlan, setEditingPlan] = useState<ShortTermPlan | null>(null);
  const [duplicatingPlan, setDuplicatingPlan] = useState<ShortTermPlan | null>(null);

  const handleDeletePlan = async (plan: ShortTermPlan) => {
    if (!confirm(`Are you sure you want to delete "${plan.title}"? This will permanently remove all associated KPIs and assignments.`)) {
      return;
    }
    try {
      await deletePlan(plan.short_term_plan_id).unwrap();
      toast.success("Short-term plan deleted successfully");
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to delete plan");
    }
  };

  // Table Filters (restored from in-memory cache when returning from KPI detail; cleared on browser refresh)
  const sameCachedPlan = Boolean(
    initialPlanId && cachedShortTermPlanFilters?.selectedPlanId === initialPlanId
  );
  const [frequencyFilter, setFrequencyFilter] = useState<string>(
    () => (sameCachedPlan ? cachedShortTermPlanFilters?.frequencyFilter : undefined) || "all"
  );
  const [evalModeFilter, setEvalModeFilter] = useState<string>(
    () => (sameCachedPlan ? cachedShortTermPlanFilters?.evalModeFilter : undefined) || "all"
  );
  const [assignmentFilter, setAssignmentFilter] = useState<string>(
    () => (sameCachedPlan ? cachedShortTermPlanFilters?.assignmentFilter : undefined) || "all"
  );
  const [kpiSectorFilter, setKpiSectorFilter] = useState<string>(
    () => (sameCachedPlan ? cachedShortTermPlanFilters?.kpiSectorFilter : undefined) || "all"
  );

  useEffect(() => {
    if (
      sameCachedPlan &&
      cachedShortTermPlanFilters?.searchQuery &&
      !searchParams.get("search")
    ) {
      const next = new URLSearchParams(searchParams.toString());
      next.set("search", cachedShortTermPlanFilters.searchQuery);
      router.replace(`/short-term-plan?${next.toString()}`);
    }
    // Only restore search param once on return mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    cachedShortTermPlanFilters = {
      selectedPlanId,
      displayFormat,
      planSearch,
      activeTab,
      kpiViewScopeOverride,
      sectorFilter,
      frequencyFilter,
      evalModeFilter,
      assignmentFilter,
      kpiSectorFilter,
      searchQuery,
    };
  }, [
    selectedPlanId,
    displayFormat,
    planSearch,
    activeTab,
    kpiViewScopeOverride,
    sectorFilter,
    frequencyFilter,
    evalModeFilter,
    assignmentFilter,
    kpiSectorFilter,
    searchQuery,
  ]);

  // Create Plan Dialog
  const [isCreatePlanOpen, setIsCreatePlanOpen] = useState(false);
  const [planForm, setPlanForm] = useState({
    title: "",
    description: "",
    government_structure_id: "",
    configuration_id: "",
    calendar_system: "EC" as CalendarSystem,
    start_date: "2026-11-10",
    end_date: "2027-02-07",
    duration_days: 90,
    duration_months: 3,
    default_frequency: "weekly" as ShortTermFrequency,
  });

  // Add / Edit KPI Dialog
  const [isKpiModalOpen, setIsKpiModalOpen] = useState(false);
  const [editingKpi, setEditingKpi] = useState<ShortTermKpi | null>(null);
  const [kpiForm, setKpiForm] = useState({
    code: "",
    title: "",
    unit: "Number",
    total_target: "",
    evaluation_mode: "number" as ShortTermEvaluationMode,
    target_mode: "cumulative" as "cumulative" | "milestone" | "continuous",
    reporting_frequency: "weekly" as ShortTermFrequency,
    allow_narrative_only_updates: true,
    government_structure_id: "",
    internal_structure_id: "",
    assigned_user_id: "",
  });

  // Assign KPI Dialog
  const [assigningKpi, setAssigningKpi] = useState<ShortTermKpi | null>(null);

  // Constrain available sectors to Mother Sector and its children/descendants
  const allowedKpiSectors = useMemo(() => {
    const motherSectorId = planDetail?.government_structure_id;
    const byId = new Map<string, { government_structure_id: string; name: string; parent_id?: string | null }>();
    for (const s of sectors as any[]) {
      byId.set(s.government_structure_id, s);
    }
    if (planDetail?.sector?.government_structure_id && !byId.has(planDetail.sector.government_structure_id)) {
      byId.set(planDetail.sector.government_structure_id, {
        government_structure_id: planDetail.sector.government_structure_id,
        name: planDetail.sector.name,
        parent_id: null,
      });
    }
    for (const k of planDetail?.kpis || []) {
      for (const a of k.assignments || []) {
        if (a.sector?.government_structure_id && !byId.has(a.sector.government_structure_id)) {
          byId.set(a.sector.government_structure_id, {
            government_structure_id: a.sector.government_structure_id,
            name: a.sector.name,
            parent_id: motherSectorId || null,
          });
        }
      }
    }
    const allKnown = Array.from(byId.values());
    if (!motherSectorId) return allKnown;

    const result: typeof allKnown = [];
    const visited = new Set<string>();
    const queue = [motherSectorId];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      if (visited.has(curr)) continue;
      visited.add(curr);
      const node = byId.get(curr);
      if (node) result.push(node);
      for (const s of allKnown) {
        if (s.parent_id === curr && !visited.has(s.government_structure_id)) {
          queue.push(s.government_structure_id);
        }
      }
    }
    return result.length > 0 ? result : allKnown;
  }, [sectors, planDetail?.government_structure_id, planDetail?.sector, planDetail?.kpis]);

  const kpiAvailableDepts = useMemo(() => {
    if (!kpiForm.government_structure_id || kpiForm.government_structure_id === "none") {
      return internalDepts;
    }
    return internalDepts.filter(
      (d) => d.government_structure_id === kpiForm.government_structure_id
    );
  }, [internalDepts, kpiForm.government_structure_id]);

  const kpiAvailableUsers = useMemo(() => {
    let filtered = users;
    if (kpiForm.government_structure_id && kpiForm.government_structure_id !== "none") {
      filtered = filtered.filter(
        (u) => !u.government_structure_id || u.government_structure_id === kpiForm.government_structure_id
      );
    }
    if (kpiForm.internal_structure_id && kpiForm.internal_structure_id !== "none") {
      filtered = filtered.filter(
        (u) => u.internal_structure_id === kpiForm.internal_structure_id
      );
    }
    return filtered;
  }, [users, kpiForm.government_structure_id, kpiForm.internal_structure_id]);

  const allKpis =
    activePlanId && planDetail?.short_term_plan_id === activePlanId
      ? planDetail.kpis || []
      : [];
  const filteredKpis = useMemo(() => {
    return allKpis.filter((kpi) => {
      if (frequencyFilter !== "all" && kpi.reporting_frequency !== frequencyFilter) return false;
      const mode = kpi.evaluation_mode || "number";
      if (evalModeFilter !== "all" && mode !== evalModeFilter) return false;
      const asgs = kpi.assignments || [];
      if (assignmentFilter === "assigned" && asgs.length === 0) return false;
      if (assignmentFilter === "unassigned" && asgs.length > 0) return false;
      if (kpiSectorFilter !== "all") {
        // Strict sector match: only assignments owned directly by the selected sector (not its children)
        const matchesSelectedSector = asgs.some(
          (a) => a.government_structure_id === kpiSectorFilter
        );
        if (!matchesSelectedSector) return false;
      }
      if (searchQuery) {
        const assigneeText = (kpi.assignments || [])
          .map((a) => `${a.department?.name || ""} ${a.assignedUser?.full_name || ""} ${a.assignee_label || ""}`)
          .join(" ")
          .toLowerCase();
        const matches =
          kpi.code.toLowerCase().includes(searchQuery) ||
          kpi.title.toLowerCase().includes(searchQuery) ||
          assigneeText.includes(searchQuery);
        if (!matches) return false;
      }
      return true;
    });
  }, [allKpis, frequencyFilter, evalModeFilter, assignmentFilter, kpiSectorFilter, searchQuery]);

  const openCreateKpi = () => {
    setEditingKpi(null);
    setKpiForm({
      code: "",
      title: "",
      unit: "በቁጥር",
      total_target: "",
      evaluation_mode: "number",
      target_mode: "cumulative",
      reporting_frequency: planDetail?.default_frequency || "weekly",
      allow_narrative_only_updates: true,
      government_structure_id: planDetail?.government_structure_id || "",
      internal_structure_id: "",
      assigned_user_id: "",
    });
    setIsKpiModalOpen(true);
  };

  const openEditKpi = (kpi: ShortTermKpi) => {
    setEditingKpi(kpi);
    const firstAsgn = kpi.assignments?.[0];
    setKpiForm({
      code: kpi.code,
      title: kpi.title,
      unit: kpi.unit,
      total_target: kpi.total_target !== null && kpi.total_target !== undefined ? String(kpi.total_target) : "",
      evaluation_mode: kpi.evaluation_mode || (kpi.unit?.includes("በመቶኛ") ? "percentage" : "number"),
      target_mode: kpi.target_mode || "cumulative",
      reporting_frequency: kpi.reporting_frequency || "weekly",
      allow_narrative_only_updates: kpi.allow_narrative_only_updates,
      government_structure_id: firstAsgn?.government_structure_id || planDetail?.government_structure_id || "",
      internal_structure_id: firstAsgn?.internal_structure_id || "",
      assigned_user_id: firstAsgn?.assigned_user_id || "",
    });
    setIsKpiModalOpen(true);
  };

  const handleDeleteKpi = async (kpi: ShortTermKpi) => {
    if (!planDetail) return;
    const confirmed = await actionFeedback.confirm(
      `Delete KPI "${kpi.code}" and all its assignments/reports?`,
      { destructive: true }
    );
    if (!confirmed) return;
    try {
      await deleteKpi({ kpiId: kpi.short_term_kpi_id, planId: planDetail.short_term_plan_id }).unwrap();
      toast.success(`KPI ${kpi.code} deleted`);
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to delete KPI");
    }
  };

  const handleSaveKpi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlanId) return;
    try {
      if (editingKpi) {
        await updateKpi({
          kpiId: editingKpi.short_term_kpi_id,
          planId: activePlanId,
          code: kpiForm.code,
          title: kpiForm.title,
          unit: kpiForm.unit,
          total_target: kpiForm.total_target ? Number(kpiForm.total_target) : null,
          evaluation_mode: kpiForm.evaluation_mode,
          reporting_frequency: kpiForm.reporting_frequency,
        }).unwrap();
        toast.success("Short-term KPI updated");
      } else {
        await addKpi({
          planId: activePlanId,
          code: kpiForm.code,
          title: kpiForm.title,
          unit: kpiForm.unit,
          total_target: kpiForm.total_target ? Number(kpiForm.total_target) : null,
          evaluation_mode: kpiForm.evaluation_mode,
          target_mode: kpiForm.target_mode,
          reporting_frequency: kpiForm.reporting_frequency,
          allow_narrative_only_updates: kpiForm.allow_narrative_only_updates,
          government_structure_id: kpiForm.government_structure_id && kpiForm.government_structure_id !== "none" ? kpiForm.government_structure_id : undefined,
          internal_structure_id: kpiForm.internal_structure_id && kpiForm.internal_structure_id !== "none" ? kpiForm.internal_structure_id : undefined,
          assigned_user_id: kpiForm.assigned_user_id && kpiForm.assigned_user_id !== "none" ? kpiForm.assigned_user_id : undefined,
        }).unwrap();
        toast.success("Short-term KPI added successfully");
      }
      setIsKpiModalOpen(false);
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to save KPI");
    }
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planForm.title.trim()) {
      toast.error("Plan title is required");
      return;
    }
    if (planForm.duration_days > 365) {
      toast.error("Short-term plan duration must be less than or equal to 1 year (365 days)");
      return;
    }

    try {
      const created = await createPlan({
        ...planForm,
        configuration_id: planForm.configuration_id || null,
        government_structure_id: planForm.government_structure_id || null,
      }).unwrap();
      toast.success("Short-term plan created");
      setSelectedPlanId(created.short_term_plan_id);
      setViewMode("workspace");
      setIsCreatePlanOpen(false);
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to create short-term plan");
    }
  };

  const filters: FilterField[] = useMemo(
    () => [
      {
        key: "frequency",
        label: "Frequency",
        type: "select",
        value: frequencyFilter,
        onChange: setFrequencyFilter,
        options: [
          { value: "all", label: "All Frequencies" },
          { value: "monthly", label: "Monthly" },
          { value: "weekly", label: "Weekly" },
          { value: "daily", label: "Daily" },
        ],
      },
      {
        key: "evaluation_mode",
        label: "Evaluation Mode",
        type: "select",
        value: evalModeFilter,
        onChange: setEvalModeFilter,
        options: [
          { value: "all", label: "All Modes" },
          { value: "number", label: "Number" },
          { value: "percentage", label: "Percentage (%)" },
          { value: "frequency", label: "Frequency" },
        ],
      },
      {
        key: "assignment",
        label: "Assignment",
        type: "select",
        value: assignmentFilter,
        onChange: setAssignmentFilter,
        options: [
          { value: "all", label: "All Assignments" },
          { value: "assigned", label: "Assigned" },
          { value: "unassigned", label: "Unassigned" },
        ],
      },
      {
        key: "sector",
        label: "Sector",
        type: "select",
        value: kpiSectorFilter,
        onChange: setKpiSectorFilter,
        options: [
          { value: "all", label: "All Sectors" },
          ...allowedKpiSectors.map((s) => ({
            value: s.government_structure_id,
            label: s.name,
          })),
        ],
      },
    ],
    [frequencyFilter, evalModeFilter, assignmentFilter, kpiSectorFilter, allowedKpiSectors]
  );

  const kpiScopeTabs: ActionButton[] = [
    ...(canViewAll
      ? [
          {
            label: "All KPIs",
            icon: <Layers className="h-4 w-4" />,
            variant: (kpiViewScope === "all" ? "default" : "outline") as "default" | "outline",
            size: "default" as const,
            onClick: () => setKpiViewScopeOverride("all"),
          },
        ]
      : []),
    ...(canViewOwn
      ? [
          {
            label: "Assigned KPIs",
            icon: <User className="h-4 w-4" />,
            variant: (kpiViewScope === "mine" ? "default" : "outline") as "default" | "outline",
            size: "default" as const,
            onClick: () => setKpiViewScopeOverride("mine"),
          },
        ]
      : []),
    ...(canApproveReports
      ? [
          {
            label: pendingApprovals > 0 ? `For Approval & Validation (${pendingApprovals})` : "For Approval & Validation",
            icon: <ClipboardCheck className="h-4 w-4" />,
            variant: (kpiViewScope === "approvals" ? "default" : "outline") as "default" | "outline",
            size: "default" as const,
            onClick: () => setKpiViewScopeOverride("approvals"),
          },
        ]
      : []),
  ];
  const kpiSideActions: ActionButton[] | undefined =
    kpiScopeTabs.length > 1 ? kpiScopeTabs : undefined;

  const actions: ActionButton[] = canCreatePlan && planDetail
    ? [
        {
          label: "Add KPI",
          icon: <Plus className="h-4 w-4" />,
          variant: "default" as const,
          onClick: openCreateKpi,
        },
      ]
    : [];

  const columns: ColumnDef<ShortTermKpi>[] = [
    {
      accessorKey: "code",
      header: "Code",
      cell: ({ row }) => (
        <span className="font-mono text-xs font-semibold text-primary">
          {row.original.code}
        </span>
      ),
    },
    {
      accessorKey: "title",
      header: "KPI Title",
      cell: ({ row }) => (
        <div className="max-w-md text-xs font-medium text-foreground line-clamp-2">
          {row.original.title}
        </div>
      ),
    },
    {
      id: "target_eval",
      header: "Target & Unit",
      cell: ({ row }) => {
        const kpi = row.original;
        return (
          <div className="text-xs">
            <span className="font-semibold text-foreground">{kpi.total_target ?? "—"}</span>{" "}
            <span className="text-muted-foreground">({kpi.unit})</span>
            <div>
              <Badge variant="outline" className="capitalize text-[10px] mt-0.5">
                {kpi.evaluation_mode || "number"}
              </Badge>
            </div>
          </div>
        );
      },
    },
    {
      accessorKey: "reporting_frequency",
      header: "Frequency",
      cell: ({ row }) => (
        <Badge variant="secondary" className="capitalize text-[11px]">
          {row.original.reporting_frequency}
        </Badge>
      ),
    },
    {
      id: "assignee",
      header: "Assigned Entity",
      cell: ({ row }) => {
        const asgs = row.original.assignments || [];
        const first = asgs[0];
        const label =
          ((first?.assigned_user_ids?.length || 0) > 1 || (first?.internal_structure_ids?.length || 0) > 1) && first?.assignee_label
            ? first.assignee_label
            : first?.assignedUser?.full_name ||
              first?.department?.name ||
              first?.assignee_label ||
              first?.sector?.name ||
              "Unassigned";
        return (
          <div className="text-xs max-w-[200px]">
            <div className="truncate font-medium text-foreground" title={label}>{label}</div>
            {asgs.length > 1 && (
              <span className="text-[10px] text-primary">+{asgs.length - 1} more</span>
            )}
          </div>
        );
      },
    },
    {
      id: "achievement",
      header: "Achievement",
      cell: ({ row }) => {
        const summary = row.original.assignments?.[0]?.progress_summary;
        if (summary?.overall_achievement_percent !== null && summary?.overall_achievement_percent !== undefined) {
          return <Badge className="bg-emerald-600 text-white font-mono">{summary.overall_achievement_percent}%</Badge>;
        }
        return (
          <span className="text-xs text-muted-foreground">
            {summary?.reported_count ? `${summary.reported_count} updates` : "Pending"}
          </span>
        );
      },
    },
    {
      id: "actions",
      header: () => <div className="text-right">Actions</div>,
      cell: ({ row }) => {
        const kpi = row.original;
        const hasAssignment = Boolean(kpi.assignments && kpi.assignments.length > 0);
        const reviewableReports = (kpi.assignments || []).flatMap((a: any) =>
          (a.reports || []).filter((r: any) => r.can_approve || r.can_validate)
        );
        const firstReviewable = reviewableReports[0];
        const isValidationMode = Boolean(firstReviewable?.can_validate);
        return (
          <div className="flex items-center justify-end gap-1">
            {firstReviewable && (
              <>
                <Button
                  type="button"
                  size="sm"
                  className="h-7 px-2 text-[11px] bg-emerald-600 text-white hover:bg-emerald-700 gap-1"
                  title={isValidationMode ? "Validate Report" : "Approve Report"}
                  onClick={() => {
                    setQuickComment("");
                    setQuickReview({
                      kpi,
                      mode: isValidationMode ? "validate" : "approve",
                      reportId: firstReviewable.report_id,
                    });
                  }}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {isValidationMode ? "Validate" : "Approve"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="h-7 px-2 text-[11px] bg-rose-600 text-white hover:bg-rose-700 gap-1"
                  title="Reject Report"
                  onClick={() => {
                    setQuickComment("");
                    setQuickReview({
                      kpi,
                      mode: "reject",
                      reportId: firstReviewable.report_id,
                    });
                  }}
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Reject
                </Button>
              </>
            )}
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8"
              title="View Detail & Report"
              onClick={() =>
                router.push(
                  kpiViewScope === "approvals"
                    ? `/short-term-plan/kpis/${kpi.short_term_kpi_id}?tab=report`
                    : `/short-term-plan/kpis/${kpi.short_term_kpi_id}`
                )
              }
            >
              <Eye className="h-4 w-4 text-slate-600 dark:text-slate-300" />
            </Button>
            {canEditKpi && (
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8"
                title="Edit KPI"
                onClick={() => openEditKpi(kpi)}
              >
                <Edit className="h-4 w-4 text-blue-600" />
              </Button>
            )}
            {canAssignKpi && (
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8"
                title={hasAssignment ? "Update Assignment" : "Assign to Dept / User"}
                onClick={() => setAssigningKpi(kpi)}
              >
                <Share2 className="h-4 w-4 text-emerald-600" />
              </Button>
            )}
            {canDeleteKpi && (
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8 text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/20"
                title="Delete KPI"
                onClick={() => handleDeleteKpi(kpi)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  const planColumns: ColumnDef<ShortTermPlan>[] = useMemo(
    () => [
      {
        accessorKey: "title",
        header: "Plan Name",
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div className="max-w-md">
              <span
                className="font-bold text-xs text-primary hover:underline cursor-pointer block leading-snug"
                onClick={() => {
                  setSelectedPlanId(p.short_term_plan_id);
                  setViewMode("workspace");
                }}
              >
                {p.title}
              </span>
              <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                {p.is_assigned_to_sector ? (
                  <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                    Assigned KPIs
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                    Local Draft
                  </Badge>
                )}
                <span className="text-[11px] text-muted-foreground">
                  {p.duration_days || 100} Days Duration • {p.configuration?.title || "100-Day Standard Configuration"}
                </span>
              </div>
            </div>
          );
        },
      },
      {
        id: "date_range",
        header: "Date Range & Duration",
        accessorFn: (p) => p.start_date || "",
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div className="text-xs">
              <span className="font-semibold text-foreground">
                {p.start_date} – {p.end_date}
              </span>
              <span className="text-muted-foreground block text-[11px]">
                ({p.calendar_system}) • {p.duration_days || 100} Days
              </span>
            </div>
          );
        },
      },
      {
        id: "mother_sector",
        header: "Mother Sector",
        accessorFn: (p) => p.sector?.name || "Ministry of Mines",
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
              <Building2 className="h-3.5 w-3.5 text-primary shrink-0" />
              <span>{p.sector?.name || "Ministry of Mines"}</span>
            </div>
          );
        },
      },
      {
        id: "total_kpis",
        header: "Total KPIs",
        accessorFn: (p) => Number(p.stats?.kpi_count ?? 0),
        cell: ({ row }) => {
          const p = row.original;
          return (
            <Badge variant="outline" className="font-mono text-xs">
              {p.stats?.kpi_count || 0} KPIs
            </Badge>
          );
        },
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => {
          const p = row.original;
          return (
            <Badge
              variant={p.status === "active" ? "default" : "secondary"}
              className="capitalize text-xs font-semibold"
            >
              {p.status || "active"}
            </Badge>
          );
        },
      },
      {
        id: "actions",
        header: () => <div className="text-right">Actions</div>,
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div className="flex items-center justify-end gap-1">
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8 text-slate-700 hover:text-primary hover:bg-slate-100 dark:hover:bg-slate-800"
                title="View Hierarchy & KPIs"
                onClick={() => {
                  setSelectedPlanId(p.short_term_plan_id);
                  setViewMode("workspace");
                }}
              >
                <Eye className="h-4 w-4" />
              </Button>
              {canCreatePlan && !p.is_read_only_assigned && (
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 text-blue-600 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/20"
                  title="Edit Plan Metadata"
                  onClick={() => setEditingPlan(p)}
                >
                  <Edit className="h-4 w-4" />
                </Button>
              )}
              {canCreatePlan && !p.is_read_only_assigned && (
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/20"
                  title="Duplicate Plan (Copy KPIs & Targets)"
                  onClick={() => setDuplicatingPlan(p)}
                >
                  <Copy className="h-4 w-4" />
                </Button>
              )}
              {canCreatePlan && !p.is_read_only_assigned && (
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/20"
                  title="Delete Plan"
                  onClick={() => handleDeletePlan(p)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    []
  );

  const filteredPlans = useMemo(() => {
    let list = plans;
    if (planSearch.trim()) {
      const q = planSearch.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          (p.sector?.name || "").toLowerCase().includes(q)
      );
    }
    return list;
  }, [plans, planSearch]);

  // Directory Overview Metrics
  const directoryMetrics = useMemo(() => {
    let totalKpis = 0;
    let totalAssignments = 0;
    let totalReports = 0;
    let achievementSum = 0;
    let achievementCount = 0;

    plans.forEach((p) => {
      if (p.stats) {
        totalKpis += p.stats.kpi_count || 0;
        totalAssignments += p.stats.assignment_count || 0;
        totalReports += p.stats.total_reports || 0;
        const cascadedPct = p.stats.current_period_achievement_percent ?? p.stats.avg_achievement_percent;
        if (cascadedPct > 0) {
          achievementSum += cascadedPct;
          achievementCount += 1;
        }
      }
    });

    return {
      totalPlans: plans.length,
      activePlans: plans.filter((p) => p.status === "active").length,
      totalKpis,
      totalAssignments,
      totalReports,
      globalAvgAchievement: achievementCount > 0 ? Math.round((achievementSum / achievementCount) * 10) / 10 : 0,
    };
  }, [plans]);

  const directoryActions: ActionButton[] = [
    ...(canApproveReports
      ? [
          {
            label: pendingApprovals > 0 ? `Approvals & Validation (${pendingApprovals})` : "Approvals & Validation",
            icon: <ClipboardCheck className="h-4 w-4" />,
            variant: "outline" as const,
            onClick: () => router.push("/short-term-plan/approvals"),
          },
        ]
      : []),
    ...(canCreatePlan
      ? [
          {
            label: "New Short-Term Plan",
            icon: <Plus className="h-4 w-4" />,
            variant: "default" as const,
            onClick: () => setIsCreatePlanOpen(true),
          },
        ]
      : []),
  ];

  const directoryFilters: FilterField[] =
    isSuperAdmin || sectors.length > 1
      ? [
          {
            key: "sector",
            label: "Mother Sector",
            type: "select",
            placeholder: "All Sectors",
            value: sectorFilter,
            onChange: setSectorFilter,
            options: [
              { label: "All Sectors", value: "all" },
              ...sectors.map((s) => ({
                label: s.name,
                value: s.government_structure_id,
              })),
            ],
          },
        ]
      : [];

  return (
    <div className="space-y-6">
      {/* 1. SHORT-TERM PLAN DIRECTORY (LANDING VIEW) */}
      {viewMode === "directory" ? (
        <TableLayout
          title="Short-Term Plan Drafts (የአጭር ጊዜ ዕቅዶች)"
          description="Sub-annual and 100-day institutional action plans, mother-sector cascading, period divisions, and live achievement reporting."
          actions={directoryActions}
          filters={directoryFilters}
        >
          {/* Tabular Table Display */}
          {isLoadingPlans ? (
            <div className="p-12 text-center text-xs text-muted-foreground">Loading short-term plans...</div>
          ) : filteredPlans.length === 0 ? (
            <div className="p-12 text-center rounded-2xl border border-dashed border-border bg-card">
              <Layers className="h-8 w-8 text-muted-foreground mx-auto mb-2 opacity-50" />
              <p className="text-sm font-semibold text-foreground">No short-term plans found</p>
              <p className="text-xs text-muted-foreground mt-1">
                Create a 100-day or sub-annual action plan to begin defining KPIs and cascading targets.
              </p>
              {canCreatePlan && (
                <Button size="sm" onClick={() => setIsCreatePlanOpen(true)} className="mt-4 gap-1.5 text-xs">
                  <Plus className="h-3.5 w-3.5" />
                  <span>Create First Plan</span>
                </Button>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-border/80 bg-card overflow-hidden shadow-sm">
              <DataTable
                columns={planColumns}
                data={filteredPlans}
                isLoading={isLoadingPlans}
                errorMessage="Failed to load plan drafts."
                onRetry={() => {}}
                defaultPageSize={10}
              />
            </div>
          )}
        </TableLayout>
      ) : (
        /* 2. DEDICATED PLAN WORKSPACE VIEW */
        <div className="space-y-6">
          {/* Back Header & Plan Summary */}
          <div className="p-5 rounded-2xl bg-card border border-border/80 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <Button
                variant="ghost"
                size="sm"
                className="gap-1.5 text-xs text-muted-foreground hover:text-foreground self-start"
                onClick={() => setViewMode("directory")}
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back to Plans Directory</span>
              </Button>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5 text-xs"
                  onClick={() => router.push("/short-term-plan/configurations")}
                >
                  <Settings className="h-3.5 w-3.5 text-muted-foreground" />
                  <span>Configurations</span>
                </Button>
                {canCreatePlan && !planDetail?.is_read_only_assigned && (
                  <Button
                    size="sm"
                    className="gap-1.5 text-xs"
                    onClick={openCreateKpi}
                  >
                    <Plus className="h-4 w-4" />
                    <span>Add KPI</span>
                  </Button>
                )}
              </div>
            </div>

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-2 border-t border-border/60">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-foreground">
                    {planDetail?.title || "Short-Term Action Plan"}
                  </h2>
                  <Badge variant="outline" className="capitalize text-[10px] border-primary/30 text-primary">
                    {planDetail?.status || "active"}
                  </Badge>
                </div>
                <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1 font-medium text-foreground">
                    <Building2 className="h-3.5 w-3.5 text-primary" />
                    <span>Mother Sector: {planDetail?.sector?.name || "All Sectors"}</span>
                  </span>
                  <span>•</span>
                  <span className="flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    <span>{planDetail?.start_date} – {planDetail?.end_date} ({planDetail?.calendar_system})</span>
                  </span>
                  <span>•</span>
                  <span className="flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    <span>{planDetail?.duration_days || 100} Days Duration</span>
                  </span>
                </div>
              </div>

              {planDetail?.configuration && (
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-border/60 text-right">
                  <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
                    Division & Reporting Configuration
                  </span>
                  <span className="text-xs font-semibold text-foreground">
                    {planDetail.configuration.title}
                  </span>
                </div>
              )}
            </div>

              {/* Assigned-plan banner: sector sees only its assigned KPIs */}
              {planDetail?.is_assigned_to_sector && (
                <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-500 dark:bg-amber-900/20">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div className="text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
                      <span className="font-semibold">Showing only KPIs assigned to your sector.</span>{" "}
                      You are viewing a mother-sector plan draft; only KPIs assigned to your
                      sector (and your own local drafts) are displayed here. Reports you submit
                      apply to your assigned KPIs only.
                    </div>
                  </div>
                </div>
              )}

            {/* Standardized Outer Card Tabs with Golden Active Pill */}
            <div className="pt-2">
              <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-1">
                <button
                  type="button"
                  onClick={() => setActiveTab("kpis")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition-all ${
                    activeTab === "kpis"
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>KPIs & Cascaded Assignments ({allKpis.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("analytics")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition-all ${
                    activeTab === "analytics"
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <TrendingUp className="h-3.5 w-3.5" />
                  <span>Status & Analytics</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("config")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition-all ${
                    activeTab === "config"
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Settings className="h-3.5 w-3.5" />
                  <span>Plan Configuration Rules</span>
                </button>
              </div>
            </div>
          </div>

          {/* Tab 1: KPIs & Assignments Table */}
          {activeTab === "kpis" && (
            <TableLayout
              sideActions={kpiSideActions}
              actions={actions}
              filters={filters}
              filterColumnsPerRow={2}
              showSearch={true}
            >
              <DataTable
                columns={columns}
                data={filteredKpis}
                isLoading={isLoadingPlans || isLoadingDetail || isFetchingDetail}
                errorMessage="Failed to load short-term KPIs."
                onRetry={refetchDetail}
                resetKey={`${sectorFilter}-${activePlanId}-${kpiViewScope}-${assignmentFilter}-${kpiSectorFilter}-${filteredKpis.length}-${frequencyFilter}-${evalModeFilter}-${searchQuery}`}
                defaultPageSize={10}
              />
            </TableLayout>
          )}

          {/* Tab 2: Status & Analytics */}
          {activeTab === "analytics" && (
            <ShortTermDashboardTab planId={activePlanId} />
          )}

          {/* Tab 3: Configuration Info */}
          {activeTab === "config" && (
            <div className="p-6 rounded-2xl bg-card border border-border/80 shadow-sm space-y-4">
              <h3 className="font-bold text-base text-foreground flex items-center gap-2">
                <Settings className="h-4 w-4 text-primary" />
                <span>Configuration Assigned to this Plan</span>
              </h3>
              {planDetail?.configuration ? (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-border/60">
                    <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
                      Configuration Name
                    </span>
                    <span className="text-sm font-semibold text-foreground">{planDetail.configuration.title}</span>
                    <span className="text-xs font-mono text-muted-foreground block mt-1">{planDetail.configuration.code}</span>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-border/60">
                    <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
                      Division Cadence
                    </span>
                    <span className="text-sm font-semibold text-foreground capitalize">
                      {planDetail.configuration.subdivision_mode.replace(/_/g, " ")}
                    </span>
                    <span className="text-xs text-muted-foreground block mt-1">
                      {planDetail.duration_days || 100} Days Plan Limit
                    </span>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-border/60">
                    <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
                      Reporting Window Rules
                    </span>
                    <span className="text-sm font-semibold text-foreground">
                      -{planDetail.configuration.reporting_window_before_days}d to +{planDetail.configuration.reporting_window_after_days}d
                    </span>
                    <span className="text-xs text-emerald-600 block mt-1">
                      {planDetail.configuration.require_evidence_default ? "Evidence Mandatory" : "Evidence Optional"}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-6 text-center text-xs text-muted-foreground">
                  Using default 100-day standard action plan configuration.
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* CREATE PLAN MODAL */}
      <Dialog open={isCreatePlanOpen} onOpenChange={setIsCreatePlanOpen}>
        <DialogContent className="sm:max-w-[580px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <Plus className="h-5 w-5 text-primary" />
              <span>Create Short-Term Action Plan</span>
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreatePlan} className="space-y-4 pt-2">
            <div>
              <Label className="text-xs font-semibold">Plan Title (Amharic / English) *</Label>
              <Input
                value={planForm.title}
                onChange={(e) => setPlanForm({ ...planForm, title: e.target.value })}
                placeholder="የማዕድን ኢትዮጵያ ጂኦሎጂካል ሰርቨይ ኢንስቲትዩት የ100 ቀን ዕቅድ የድርጊት መርሃ ግብር"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold">Mother Sector (ተቋም / ማዕከል) *</Label>
                <Select
                  value={planForm.government_structure_id}
                  onValueChange={(v) => setPlanForm({ ...planForm, government_structure_id: v })}
                >
                  <SelectTrigger className="text-xs"><SelectValue placeholder="Select Mother Sector" /></SelectTrigger>
                  <SelectContent>
                    {sectors.map((s) => (
                      <SelectItem key={s.government_structure_id} value={s.government_structure_id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-xs font-semibold">Short-Term Configuration *</Label>
                <Select
                  value={planForm.configuration_id}
                  onValueChange={(v) => {
                    const matched = configs.find((c) => c.configuration_id === v);
                    const days = matched?.duration_days || planForm.duration_days;
                    let newEnd = planForm.end_date;
                    if (planForm.start_date && days > 0) {
                      const d = new Date(planForm.start_date);
                      d.setDate(d.getDate() + (days - 1));
                      newEnd = d.toISOString().split("T")[0];
                    }
                    setPlanForm({
                      ...planForm,
                      configuration_id: v,
                      duration_days: days,
                      end_date: newEnd,
                    });
                  }}
                >
                  <SelectTrigger className="text-xs"><SelectValue placeholder="Select Configuration" /></SelectTrigger>
                  <SelectContent>
                    {configs.map((c) => (
                      <SelectItem key={c.configuration_id} value={c.configuration_id}>
                        {c.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold">Duration in Days (Max 365) *</Label>
                <Input
                  type="number"
                  min={10}
                  max={365}
                  value={planForm.duration_days}
                  onChange={(e) => {
                    const days = Number(e.target.value);
                    let newEnd = planForm.end_date;
                    if (planForm.start_date && days > 0) {
                      const d = new Date(planForm.start_date);
                      d.setDate(d.getDate() + (days - 1));
                      newEnd = d.toISOString().split("T")[0];
                    }
                    setPlanForm({
                      ...planForm,
                      duration_days: days,
                      end_date: newEnd,
                    });
                  }}
                  required
                />
              </div>

              <div>
                <Label className="text-xs font-semibold block mb-1">Calendar System</Label>
                <CalendarSystemSelector
                  value={planForm.calendar_system}
                  onChange={(cal) => setPlanForm({ ...planForm, calendar_system: cal })}
                  size="sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold">Start Date ({planForm.calendar_system}) *</Label>
                <DualCalendarDatePicker
                  value={planForm.start_date}
                  calendarSystem={planForm.calendar_system}
                  onChange={(d) => {
                    let newEnd = planForm.end_date;
                    if (d && planForm.duration_days > 0) {
                      const dt = new Date(d);
                      dt.setDate(dt.getDate() + (Number(planForm.duration_days) - 1));
                      newEnd = dt.toISOString().split("T")[0];
                    }
                    setPlanForm({ ...planForm, start_date: d, end_date: newEnd });
                  }}
                />
              </div>
              <div>
                <Label className="text-xs font-semibold">End Date ({planForm.calendar_system}) *</Label>
                <DualCalendarDatePicker
                  value={planForm.end_date}
                  calendarSystem={planForm.calendar_system}
                  onChange={(d) => {
                    let newDays = planForm.duration_days;
                    if (planForm.start_date && d) {
                      const diffMs = new Date(d).getTime() - new Date(planForm.start_date).getTime();
                      const days = Math.round(diffMs / 86400000) + 1;
                      if (days > 0 && days <= 365) {
                        newDays = days;
                      }
                    }
                    setPlanForm({ ...planForm, end_date: d, duration_days: newDays });
                  }}
                />
              </div>
            </div>

            <div>
              <Label className="text-xs font-semibold">Description / Scope</Label>
              <Textarea
                rows={2}
                value={planForm.description}
                onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })}
                placeholder="Institutional priorities and milestones for this action plan..."
              />
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setIsCreatePlanOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={isCreatingPlan}>
                {isCreatingPlan ? "Creating..." : "Create Short-Term Plan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add / Edit KPI Dialog */}
      <Dialog open={isKpiModalOpen} onOpenChange={setIsKpiModalOpen}>
        <DialogContent className="sm:max-w-[620px]">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">
              {editingKpi ? `Edit KPI (${editingKpi.code})` : "Add Short-Term KPI"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveKpi} className="space-y-3 pt-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold">KPI Code *</Label>
                <Input value={kpiForm.code} onChange={(e) => setKpiForm({ ...kpiForm, code: e.target.value })} placeholder="MOM-100D-01" required />
              </div>
              <div>
                <Label className="text-xs font-semibold">Unit *</Label>
                <Input
                  value={kpiForm.unit}
                  onChange={(e) => {
                    const val = e.target.value;
                    const isPct = val.includes("በመቶኛ");
                    const isNum = val.includes("በቁጥር") || val.includes("ቁጥር");
                    setKpiForm((prev) => ({
                      ...prev,
                      unit: val,
                      evaluation_mode: isPct ? "percentage" : isNum ? "number" : prev.evaluation_mode,
                    }));
                  }}
                  placeholder="Number / % / በቁጥር / በመቶኛ..."
                  required
                />
              </div>
            </div>
            <div>
              <Label className="text-xs font-semibold">KPI Title *</Label>
              <Textarea value={kpiForm.title} onChange={(e) => setKpiForm({ ...kpiForm, title: e.target.value })} required rows={2} />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label className="text-xs font-semibold">Total Target</Label>
                <Input type="number" step="any" value={kpiForm.total_target} onChange={(e) => setKpiForm({ ...kpiForm, total_target: e.target.value })} />
              </div>
              <div>
                <Label className="text-xs font-semibold">Evaluation Mode</Label>
                <Select value={kpiForm.evaluation_mode} onValueChange={(v) => setKpiForm({ ...kpiForm, evaluation_mode: v as ShortTermEvaluationMode })}>
                  <SelectTrigger className="text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="number">Number</SelectItem>
                    <SelectItem value="percentage">Percentage (%)</SelectItem>
                    <SelectItem value="frequency">Frequency</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs font-semibold">Frequency</Label>
                <Select value={kpiForm.reporting_frequency} onValueChange={(v) => setKpiForm({ ...kpiForm, reporting_frequency: v as ShortTermFrequency })}>
                  <SelectTrigger className="text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="monthly">Monthly</SelectItem>
                    <SelectItem value="weekly">Weekly</SelectItem>
                    <SelectItem value="daily">Daily</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Cascaded Assignment Section (Constrained to Mother Sector Hierarchy) */}
            <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 text-emerald-600" />
                  Cascaded Assignment (Optional)
                </Label>
                <span className="text-[10px] text-slate-400">Mother: {planDetail?.sector?.name || "All Sectors"}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <Label className="text-[11px] font-medium text-slate-500 mb-1 block">Sector / Institution</Label>
                  <Select
                    value={kpiForm.government_structure_id || "none"}
                    onValueChange={(v) => {
                      setKpiForm((prev) => ({
                        ...prev,
                        government_structure_id: v === "none" ? "" : v,
                        internal_structure_id: "",
                        assigned_user_id: "",
                      }));
                    }}
                  >
                    <SelectTrigger className="text-xs h-8">
                      <SelectValue placeholder="Select Sector" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Unassigned Sector</SelectItem>
                      {allowedKpiSectors.map((s) => (
                        <SelectItem key={s.government_structure_id} value={s.government_structure_id}>
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label className="text-[11px] font-medium text-slate-500 mb-1 block">Department</Label>
                  <Select
                    value={kpiForm.internal_structure_id || "none"}
                    onValueChange={(v) => {
                      setKpiForm((prev) => ({
                        ...prev,
                        internal_structure_id: v === "none" ? "" : v,
                        assigned_user_id: "",
                      }));
                    }}
                    disabled={!kpiForm.government_structure_id}
                  >
                    <SelectTrigger className="text-xs h-8">
                      <SelectValue placeholder="All Departments" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">All Departments</SelectItem>
                      {kpiAvailableDepts.map((d) => (
                        <SelectItem key={d.internal_structure_id} value={d.internal_structure_id}>
                          {d.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label className="text-[11px] font-medium text-slate-500 mb-1 block">Assigned User</Label>
                  <Select
                    value={kpiForm.assigned_user_id || "none"}
                    onValueChange={(v) => {
                      setKpiForm((prev) => ({
                        ...prev,
                        assigned_user_id: v === "none" ? "" : v,
                      }));
                    }}
                    disabled={!kpiForm.government_structure_id}
                  >
                    <SelectTrigger className="text-xs h-8">
                      <SelectValue placeholder="Any User" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Any in Department</SelectItem>
                      {kpiAvailableUsers.map((u) => (
                        <SelectItem key={u.user_id} value={u.user_id}>
                          {u.full_name} ({u.email})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setIsKpiModalOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={isAddingKpi || isUpdatingKpi}>
                {editingKpi ? "Update KPI" : "Save KPI"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Assign KPI Dialog (Mother Sector Constrained) */}
      <AssignShortTermKpiModal
        kpi={assigningKpi}
        planId={activePlanId}
        defaultSectorId={planDetail?.government_structure_id || ""}
        sectors={sectors}
        departments={internalDepts}
        users={users}
        onClose={() => setAssigningKpi(null)}
      />

      {/* Edit Short-Term Plan Modal */}
      {editingPlan && (
        <EditShortTermPlanModal
          isOpen={Boolean(editingPlan)}
          onClose={() => setEditingPlan(null)}
          plan={editingPlan}
          sectors={sectors}
          configurations={configs}
        />
      )}

      {/* Duplicate Short-Term Plan Modal */}
      {duplicatingPlan && (
        <DuplicateShortTermPlanModal
          isOpen={Boolean(duplicatingPlan)}
          onClose={() => setDuplicatingPlan(null)}
          plan={duplicatingPlan}
          onDuplicated={(newP) => {
            setSelectedPlanId(newP.short_term_plan_id);
            setViewMode("workspace");
          }}
        />
      )}

      {/* Quick Approve / Validate / Reject Modal from KPI List */}
      <Dialog open={Boolean(quickReview)} onOpenChange={(open) => !open && setQuickReview(null)}>
        <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
          {quickReview && (() => {
            const pendingReports = (quickReview.kpi.assignments || []).flatMap((a: any) =>
              (a.reports || [])
                .filter((r: any) => r.can_approve || r.can_validate)
                .map((r: any) => ({ ...r, assignee_label: a.assignee_label }))
            );
            const activeRep =
              pendingReports.find((r: any) => r.report_id === quickReview.reportId) || pendingReports[0];
            if (!activeRep) return null;
            const isValidate = Boolean(activeRep.can_validate);
            const submitQuickDecision = async () => {
              const trimmed = quickComment.trim();
              if (quickReview.mode === "reject" && !trimmed) {
                toast.error("Please enter a rejection reason so the reporter knows what to fix.");
                return;
              }
              try {
                if (quickReview.mode === "reject") {
                  await rejectReport({ reportId: activeRep.report_id, comment: trimmed }).unwrap();
                  toast.success(`Rejected ${activeRep.period_label}`);
                } else if (isValidate) {
                  await validateReport({ reportId: activeRep.report_id, comment: trimmed || undefined }).unwrap();
                  toast.success(`Validated ${activeRep.period_label}`);
                } else {
                  await approveReport({ reportId: activeRep.report_id, comment: trimmed || undefined }).unwrap();
                  toast.success(`Approved ${activeRep.period_label}`);
                }
                setQuickReview(null);
                setQuickComment("");
              } catch (err: any) {
                toast.error(err?.data?.message || "Failed to save review decision");
              }
            };
            return (
              <>
                <DialogHeader>
                  <DialogTitle>
                    {quickReview.mode === "reject"
                      ? "Reject Period Report"
                      : isValidate
                      ? "Validate Period Report"
                      : "Approve Period Report"}
                  </DialogTitle>
                </DialogHeader>
                <div className="space-y-3 text-xs">
                  <div className="font-semibold text-foreground">{quickReview.kpi.title}</div>
                  {pendingReports.length > 1 && (
                    <div className="flex flex-wrap gap-1.5">
                      {pendingReports.map((r: any) => (
                        <Button
                          key={r.report_id}
                          type="button"
                          size="sm"
                          variant={r.report_id === activeRep.report_id ? "default" : "outline"}
                          className="h-7 px-2 text-[11px]"
                          onClick={() =>
                            setQuickReview({ ...quickReview, reportId: r.report_id })
                          }
                        >
                          {r.period_label}
                        </Button>
                      ))}
                    </div>
                  )}
                  <div className="rounded-lg border bg-muted/30 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">{activeRep.period_label}</span>
                      <ReportReviewBadge status={activeRep.review_status} compact />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <span className="text-muted-foreground block text-[10px]">Target</span>
                        <span className="font-mono font-semibold">{activeRep.planned_target ?? "—"}</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block text-[10px]">Reported Actual</span>
                        <span className="font-mono font-semibold">
                          {activeRep.reported_actual ?? "Narrative Only"}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block text-[10px]">Submitted By</span>
                        <span>{activeRep.submittedByUser?.full_name || activeRep.assignee_label || "—"}</span>
                      </div>
                    </div>
                    {activeRep.narrative && (
                      <div className="rounded border bg-background p-2 text-foreground whitespace-pre-line">
                        {activeRep.narrative}
                      </div>
                    )}
                    {Array.isArray(activeRep.evidence_attachments) && activeRep.evidence_attachments.length > 0 && (
                      <div className="space-y-1">
                        <span className="text-[10px] font-semibold text-muted-foreground flex items-center gap-1">
                          <Paperclip className="h-3 w-3" />
                          Attached Files ({activeRep.evidence_attachments.length})
                        </span>
                        {activeRep.evidence_attachments.map((att: any, idx: number) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() =>
                              setPreviewFile({
                                name: att.file_name,
                                url: att.file_path,
                                label: att.label,
                                description: att.description,
                                mimeType: att.mime_type,
                              })
                            }
                            className="w-full text-left rounded border bg-background hover:bg-muted px-2.5 py-1.5 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-primary truncate">{att.label || att.file_name}</div>
                              {att.description && (
                                <div className="text-[10px] text-muted-foreground truncate">{att.description}</div>
                              )}
                            </div>
                            <span className="text-[10px] font-medium text-primary shrink-0">Preview</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="kpi-list-review-comment" className="text-xs font-medium">
                      Comment {quickReview.mode === "reject" ? <span className="text-rose-600">(required)</span> : "(optional)"}
                    </Label>
                    <Textarea
                      id="kpi-list-review-comment"
                      rows={3}
                      value={quickComment}
                      onChange={(e) => setQuickComment(e.target.value)}
                      placeholder={
                        quickReview.mode === "reject"
                          ? "Explain what needs to be corrected..."
                          : "Optional review note..."
                      }
                    />
                  </div>
                </div>
                <DialogFooter className="gap-2">
                  <Button type="button" variant="outline" onClick={() => setQuickReview(null)}>
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    disabled={isApproving || isValidating || isRejecting}
                    onClick={submitQuickDecision}
                    className={
                      quickReview.mode === "reject"
                        ? "bg-rose-600 text-white hover:bg-rose-700"
                        : "bg-emerald-600 text-white hover:bg-emerald-700"
                    }
                  >
                    {quickReview.mode === "reject"
                      ? "Reject Report"
                      : isValidate
                      ? "Validate"
                      : "Approve"}
                  </Button>
                </DialogFooter>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      <AttachmentPreviewModal
        file={previewFile}
        open={Boolean(previewFile)}
        onOpenChange={(open) => {
          if (!open) setPreviewFile(null);
        }}
      />
    </div>
  );
}

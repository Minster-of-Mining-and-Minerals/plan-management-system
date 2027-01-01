"use client";

import React, { useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession, getSession } from "next-auth/react";
import {
  useGetShortTermKpiDetailQuery,
  useSubmitShortTermReportMutation,
  useApproveShortTermReportMutation,
  useValidateShortTermReportMutation,
  useRejectShortTermReportMutation,
} from "@/redux/api/shortTermPlanApi";
import { useGetGovernmentStructuresQuery } from "@/redux/api/governmentStructureApi";
import { useGetInternalStructuresQuery } from "@/redux/api/internalStructureApi";
import { useGetUsersQuery } from "@/redux/api/userApi";
import { usePermissions } from "@/hooks/usePermissions";
import { usePerformanceColorThresholds } from "@/hooks/usePerformanceColorThresholds";
import {
  LOCKED_STATUS_COLOR,
  resolveThresholdForPercentage,
} from "@/utils/performanceColorUtils";
import { PerformanceColorBadge } from "@/features/plan-management/components/PerformanceColorBadge";
import type {
  ShortTermDivision,
  ShortTermKpiAssignment,
  ShortTermMonthlyGroup,
  ShortTermSubmissionType,
} from "@/redux/types/shortTermPlan";
import { AssignShortTermKpiModal } from "./AssignShortTermKpiModal";
import {
  AttachmentPreviewModal,
  type PreviewableAttachment,
} from "@/components/common/AttachmentPreviewModal";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  LabeledAttachmentInput,
  type LabeledAttachmentItem,
} from "@/components/ui/labeled-attachment-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import {
  ArrowLeft,
  BarChart3,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Eye,
  FileText,
  GitBranch,
  Layers,
  Lock,
  MessageSquareText,
  Paperclip,
  RefreshCw,
  Target,
  Trash2,
  TrendingUp,
  Unlock,
  UserCheck,
  Users,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { ReportReviewBadge } from "./ReportReviewBadge";

function renderReviewStatusWithActor(rep: any) {
  if (!rep) return null;
  const status = rep.review_status || "approved";
  const waitingNames: string[] = Array.isArray(rep.waiting_for_names) ? rep.waiting_for_names : [];
  const deptName: string | null = rep.approver_department_name || null;
  const approvedBy: string | null = rep.approved_by_name || rep.validated_by_name || rep.reviewed_by_name || null;

  let actorText: string | null = null;
  let actorClass = "text-slate-500";
  if (status === "pending_approval") {
    const target = waitingNames.length > 0 ? waitingNames.join(", ") : deptName || "approver";
    actorText = `Waiting for ${target}${waitingNames.length > 0 && deptName ? ` (${deptName})` : ""} for approval`;
    actorClass = "text-amber-700";
  } else if (status === "pending_validation") {
    const target = waitingNames.length > 0 ? waitingNames.join(", ") : "sector validator";
    actorText = `Waiting for ${target} for validation`;
    actorClass = "text-indigo-700";
  } else if (status === "approved" || status === "submitted") {
    actorText = approvedBy ? `Approved by ${approvedBy}` : "Auto-approved";
    actorClass = "text-emerald-700";
  }

  return (
    <div className="mt-1 flex flex-col gap-0.5">
      <div>
        <ReportReviewBadge status={rep.review_status} compact />
      </div>
      {actorText && (
        <span className={`text-[10px] font-medium leading-tight ${actorClass}`}>
          {actorText}
        </span>
      )}
    </div>
  );
}

interface ShortTermKpiDetailViewProps {
  kpiId: string;
}

function getLockBadge(lockStatus?: "open" | "upcoming" | "closed") {
  if (lockStatus === "open") {
    return (
      <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 hover:bg-emerald-100 gap-1 text-[10px]">
        <Unlock className="h-3 w-3" />
        Open
      </Badge>
    );
  }
  if (lockStatus === "upcoming") {
    return (
      <Badge className="bg-amber-100 text-amber-800 border-amber-200 hover:bg-amber-100 gap-1 text-[10px]">
        <Clock className="h-3 w-3" />
        Upcoming (Locked)
      </Badge>
    );
  }
  return (
    <Badge className="bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-100 gap-1 text-[10px]">
      <Lock className="h-3 w-3" />
      Closed (Locked)
    </Badge>
  );
}

export function ShortTermKpiDetailView({ kpiId }: ShortTermKpiDetailViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTabParam = searchParams.get("tab");
  const { data: session } = useSession();
  const { check } = usePermissions();
  const thresholds = usePerformanceColorThresholds();

  const sessionUser = session?.user as { internal_structure_id?: string | null; roles?: string[] } | undefined;
  const isSuperAdmin = (sessionUser?.roles || []).some((r) => /super\s*admin/i.test(r));
  const userInternalStructureId = sessionUser?.internal_structure_id || null;
  const canAssign = check({ anyPermissions: ["SHORT_TERM_PLAN:ASSIGN", "SHORT_TERM_PLAN:MANAGE"] });
  const canReportPerm = check({ anyPermissions: ["SHORT_TERM_PLAN:REPORT", "SHORT_TERM_PLAN:MANAGE"] });
  const hasApprovePerm = isSuperAdmin || check({ anyPermissions: ["SHORT_TERM_PLAN:APPROVE", "SHORT_TERM_PLAN:MANAGE"] });
  const hasValidatePerm = isSuperAdmin || check({ anyPermissions: ["SHORT_TERM_PLAN:VALIDATE", "SHORT_TERM_PLAN:MANAGE"] });
  const canReadGov = check({ anyPermissions: ["GOVERNMENT_STRUCTURES:READ"] });
  const canReadInternal = check({ anyPermissions: ["INTERNAL_STRUCTURES:READ"] });
  const canReadUsers = check({ anyPermissions: ["USERS:READ"] });

  const { data: kpi, isLoading, isError, refetch } = useGetShortTermKpiDetailQuery(kpiId);
  const [submitReport, { isLoading: isSubmitting }] = useSubmitShortTermReportMutation();
  const [approveReport, { isLoading: isApproving }] = useApproveShortTermReportMutation();
  const [validateReport, { isLoading: isValidating }] = useValidateShortTermReportMutation();
  const [rejectReport, { isLoading: isRejecting }] = useRejectShortTermReportMutation();

  const { data: sectors = [] } = useGetGovernmentStructuresQuery(
    { is_active: true },
    { skip: !canReadGov }
  );
  const { data: internalDepts = [] } = useGetInternalStructuresQuery(
    { is_active: true },
    { skip: !canReadInternal && !canAssign }
  );
  const { data: users = [] } = useGetUsersQuery(
    { limit: 200 },
    { skip: !canReadUsers && !canAssign }
  );

  const [activeTab, setActiveTab] = useState<"status" | "planned_target" | "report" | "assignments">(
    initialTabParam === "report" || initialTabParam === "assignments" || initialTabParam === "planned_target"
      ? initialTabParam
      : "status"
  );
  const [plannedTargetFilter, setPlannedTargetFilter] = useState<"all" | "reported" | "not_reported">("all");
  const [plannedTargetSearch, setPlannedTargetSearch] = useState("");
  const [plannedTargetPage, setPlannedTargetPage] = useState(1);
  const PLANNED_TARGET_PAGE_SIZE = 10;
  const [selectedAssignmentIdx, setSelectedAssignmentIdx] = useState(0);
  const [selectedMonthLabel, setSelectedMonthLabel] = useState<string | null>(null);
  const [reportingDivision, setReportingDivision] = useState<ShortTermDivision | null>(null);
  const [submissionType, setSubmissionType] = useState<ShortTermSubmissionType>("actual_and_narrative");
  const [reportedActual, setReportedActual] = useState<string>("");
  const [narrative, setNarrative] = useState<string>("");
  const [evidenceAttachments, setEvidenceAttachments] = useState<LabeledAttachmentItem[]>([]);
  const [previewFile, setPreviewFile] = useState<PreviewableAttachment | null>(null);
  const [reviewDialog, setReviewDialog] = useState<{
    mode: "approve" | "validate" | "reject";
    division: ShortTermDivision;
  } | null>(null);
  const [reviewComment, setReviewComment] = useState("");
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const cardReplaceInputRef = useRef<HTMLInputElement | null>(null);
  const [cardReplaceTarget, setCardReplaceTarget] = useState<{
    division: ShortTermDivision;
    idx: number;
  } | null>(null);
  const [isUpdatingCardAttachment, setIsUpdatingCardAttachment] = useState(false);

  const handleDeleteCardAttachment = async (division: ShortTermDivision, idx: number) => {
    if (!activeAssignment || !division.report) return;
    const currentAtts = division.report.evidence_attachments || [];
    const nextAtts = currentAtts.filter((_, i) => i !== idx);
    setIsUpdatingCardAttachment(true);
    try {
      await submitReport({
        assignmentId: activeAssignment.assignment_id,
        planId: kpi!.short_term_plan_id,
        period_label: division.period_label,
        period_index: division.period_index,
        submission_type: division.report.submission_type,
        reported_actual:
          division.report.submission_type === "narrative_only"
            ? null
            : division.report.reported_actual,
        narrative: division.report.narrative || "",
        evidence_attachments: nextAtts,
      }).unwrap();
      toast.success("Attachment deleted");
      refetch();
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to delete attachment");
    } finally {
      setIsUpdatingCardAttachment(false);
    }
  };

  const handleReplaceCardAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !cardReplaceTarget || !activeAssignment) return;
    const { division, idx } = cardReplaceTarget;
    if (!division.report) return;
    setIsUpdatingCardAttachment(true);
    try {
      const sess = await getSession();
      const token = (sess as unknown as { accessToken?: string })?.accessToken;
      const formData = new FormData();
      formData.append("files", file);

      const baseUrl = (process.env.NEXT_PUBLIC_API_URL || "/api").replace(/\/$/, "");
      const res = await fetch(`${baseUrl}/attachments`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || !data?.attachments?.[0]) {
        throw new Error(data?.message || "Failed to upload replacement file");
      }
      const uploaded = data.attachments[0] as {
        attachment_id: string;
        file_name: string;
        file_path: string;
      };
      const currentAtts = division.report.evidence_attachments || [];
      const nextAtts = currentAtts.map((att, i) =>
        i === idx
          ? {
              ...att,
              attachment_id: uploaded.attachment_id,
              file_name: uploaded.file_name || file.name,
              file_path: uploaded.file_path,
              mime_type: file.type || null,
              size: file.size ?? null,
            }
          : att
      );
      await submitReport({
        assignmentId: activeAssignment.assignment_id,
        planId: kpi!.short_term_plan_id,
        period_label: division.period_label,
        period_index: division.period_index,
        submission_type: division.report.submission_type,
        reported_actual:
          division.report.submission_type === "narrative_only"
            ? null
            : division.report.reported_actual,
        narrative: division.report.narrative || "",
        evidence_attachments: nextAtts,
      }).unwrap();
      toast.success("Attachment replaced");
      refetch();
    } catch (err: any) {
      toast.error(err?.message || err?.data?.message || "Failed to replace attachment");
    } finally {
      setIsUpdatingCardAttachment(false);
      setCardReplaceTarget(null);
      if (cardReplaceInputRef.current) cardReplaceInputRef.current.value = "";
    }
  };

  const handleSubmitReview = async () => {
    if (!reviewDialog?.division.report?.report_id) return;
    const { mode, division } = reviewDialog;
    const reportId = division.report!.report_id;
    const trimmed = reviewComment.trim();
    if (mode === "reject" && !trimmed) {
      toast.error("Please provide a rejection reason so the reporter knows what to fix.");
      return;
    }
    try {
      if (mode === "approve") {
        await approveReport({ reportId, comment: trimmed || undefined }).unwrap();
        toast.success(`Approved ${division.period_label}`, {
          description: "Report cascaded to the next stage or added to analytics.",
        });
      } else if (mode === "validate") {
        await validateReport({ reportId, comment: trimmed || undefined }).unwrap();
        toast.success(`Validated ${division.period_label}`, {
          description: "Report is now counted in progress and analytics.",
        });
      } else {
        await rejectReport({ reportId, comment: trimmed }).unwrap();
        toast.success(`Rejected ${division.period_label}`, {
          description: "Returned to the reporter for revision.",
        });
      }
      setReviewDialog(null);
      setReviewComment("");
      refetch();
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to save review decision");
    }
  };

  const assignments = kpi?.assignments || [];
  const activeAssignment: ShortTermKpiAssignment | null =
    assignments[selectedAssignmentIdx] || assignments[0] || null;

  const monthlyGroups: ShortTermMonthlyGroup[] = useMemo(
    () => activeAssignment?.monthly_groups || [],
    [activeAssignment]
  );

  const selectedMonth: ShortTermMonthlyGroup | null = useMemo(() => {
    if (!selectedMonthLabel) return null;
    return monthlyGroups.find((m) => m.period_label === selectedMonthLabel) || null;
  }, [monthlyGroups, selectedMonthLabel]);

  const monthlyChartData = useMemo(
    () =>
      monthlyGroups.map((m) => ({
        name: m.period_label,
        Target: m.month_target ?? 0,
        Actual: m.month_actual ?? 0,
        Achievement: m.achievement_percent ?? 0,
      })),
    [monthlyGroups]
  );

  const innerChartData = useMemo(() => {
    const source = selectedMonth ? selectedMonth.divisions : activeAssignment?.divisions || [];
    return source.map((d) => ({
      name: d.period_label,
      Target: d.planned_target ?? 0,
      Actual: d.report?.reported_actual ?? 0,
    }));
  }, [selectedMonth, activeAssignment]);

  const submittedDivisions = useMemo(() => {
    return (activeAssignment?.divisions || []).filter((d) => Boolean(d.report));
  }, [activeAssignment]);

  const allDivisions = useMemo(() => {
    return activeAssignment?.divisions || [];
  }, [activeAssignment]);

  const filteredPlannedDivisions = useMemo(() => {
    return allDivisions.filter((div) => {
      if (plannedTargetFilter === "reported" && !div.report) return false;
      if (plannedTargetFilter === "not_reported" && div.report) return false;
      if (!plannedTargetSearch.trim()) return true;
      const q = plannedTargetSearch.trim().toLowerCase();
      return (
        div.period_label.toLowerCase().includes(q) ||
        (div.parent_month_label && div.parent_month_label.toLowerCase().includes(q)) ||
        (div.report?.submittedByUser?.full_name &&
          div.report.submittedByUser.full_name.toLowerCase().includes(q))
      );
    });
  }, [allDivisions, plannedTargetFilter, plannedTargetSearch]);

  const plannedTotalPages = Math.max(1, Math.ceil(filteredPlannedDivisions.length / PLANNED_TARGET_PAGE_SIZE));
  const safePlannedPage = Math.min(plannedTargetPage, plannedTotalPages);
  const paginatedPlannedDivisions = useMemo(() => {
    const start = (safePlannedPage - 1) * PLANNED_TARGET_PAGE_SIZE;
    return filteredPlannedDivisions.slice(start, start + PLANNED_TARGET_PAGE_SIZE);
  }, [filteredPlannedDivisions, safePlannedPage]);

  const getColorAppearance = (pct: number | null | undefined, hasData: boolean, isLocked?: boolean) => {
    if (hasData && pct !== null && pct !== undefined) {
      const th = resolveThresholdForPercentage(thresholds, pct);
      return {
        color: th?.color_hex || "#10B981",
        label: th?.label || `${pct}%`,
        hasBadge: true,
      };
    }
    if (isLocked) {
      return { color: LOCKED_STATUS_COLOR, label: "Locked", hasBadge: false };
    }
    return { color: "#10B981", label: "Open", hasBadge: false };
  };

  const openReportForm = (div: ShortTermDivision) => {
    setReportingDivision(div);
    setSubmissionType(div.report?.submission_type || div.recommended_submission_type || "actual_and_narrative");
    setReportedActual(
      div.report?.reported_actual !== null && div.report?.reported_actual !== undefined
        ? String(div.report.reported_actual)
        : ""
    );
    setNarrative(div.report?.narrative || "");
    setEvidenceAttachments(div.report?.evidence_attachments || []);
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kpi || !activeAssignment || !reportingDivision) return;

    if (submissionType === "actual_and_narrative" && reportedActual === "") {
      toast.error("Please enter the reported actual value");
      return;
    }

    if (evidenceAttachments.some((a) => !a.label.trim() || !a.description.trim())) {
      toast.error("Each attachment must include a display label and a description of its relation to the KPI.");
      return;
    }

    try {
      await submitReport({
        assignmentId: activeAssignment.assignment_id,
        planId: kpi.short_term_plan_id,
        period_label: reportingDivision.period_label,
        period_index: reportingDivision.period_index,
        submission_type: submissionType,
        reported_actual: submissionType === "actual_and_narrative" ? Number(reportedActual) : null,
        narrative,
        evidence_attachments: evidenceAttachments,
      }).unwrap();
      toast.success(`Report submitted for ${reportingDivision.period_label}`);
      setReportingDivision(null);
      refetch();
    } catch (err: unknown) {
      const msg = (err as { data?: { message?: string } })?.data?.message || "Failed to submit report";
      toast.error(msg);
    }
  };

  if (isLoading) {
    return (
      <div className="p-6 space-y-4 w-full">
        <div className="h-8 w-48 bg-slate-200 animate-pulse rounded" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-slate-100 animate-pulse rounded-lg" />
          ))}
        </div>
      </div>
    );
  }

  if (isError || !kpi) {
    return (
      <div className="p-6 w-full">
        <Card>
          <CardContent className="py-10 text-center space-y-3">
            <p className="text-sm text-red-600 font-medium">Failed to load Short-Term KPI details.</p>
            <div className="flex items-center justify-center gap-2">
              <Button variant="default" size="default" onClick={() => router.push("/short-term-plan")}>
                <ArrowLeft className="h-4 w-4" />
                Back to KPI List
              </Button>
              <Button variant="outline" size="default" onClick={() => refetch()}>Retry</Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const summary = activeAssignment?.progress_summary;
  const effectiveTarget = summary?.allocated_target ?? kpi.total_target;
  const overallActual = summary?.overall_actual ?? 0;
  const overallAchievement = summary?.overall_achievement_percent ?? 0;
  const overallApp = getColorAppearance(
    summary?.overall_achievement_percent,
    (summary?.reported_count ?? 0) > 0,
    false
  );

  return (
    <div className="p-6 space-y-6 w-full">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              variant="default"
              size="default"
              onClick={() => {
                const backPlanId = kpi.short_term_plan_id || kpi.plan?.short_term_plan_id;
                router.push(backPlanId ? `/short-term-plan?planId=${backPlanId}` : "/short-term-plan");
              }}
            >
              <ArrowLeft className="h-4 w-4" />
              Back to KPI List
            </Button>
            <Badge variant="outline" className="font-mono text-xs">
              {kpi.code}
            </Badge>
            <Badge className="capitalize bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-50">
              {activeAssignment?.effective_frequency || kpi.reporting_frequency}
            </Badge>
            <Badge variant="secondary" className="capitalize">
              {summary?.effective_evaluation_mode || kpi.evaluation_mode}
            </Badge>
            {overallApp.hasBadge && (
              <PerformanceColorBadge color={overallApp.color} label={overallApp.label} variant="tint" />
            )}
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{kpi.title}</h1>
          {kpi.plan && (
            <p className="text-xs text-slate-500 flex items-center gap-2 flex-wrap">
              <span>Plan: <strong className="text-slate-700">{kpi.plan.title}</strong></span>
              <span>•</span>
              <span>Calendar: <strong className="text-slate-700">{kpi.plan.calendar_system}</strong></span>
              {summary?.today_ec && (
                <>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                    <Calendar className="h-3.5 w-3.5" />
                    Today (EC): {summary.today_ec}
                  </span>
                </>
              )}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {assignments.length > 1 && (
            <Select
              value={String(selectedAssignmentIdx)}
              onValueChange={(v) => {
                setSelectedAssignmentIdx(Number(v));
                setSelectedMonthLabel(null);
                setReportingDivision(null);
              }}
            >
              <SelectTrigger className="w-[220px]">
                <SelectValue placeholder="Select Assignment" />
              </SelectTrigger>
              <SelectContent>
                {assignments.map((a, idx) => (
                  <SelectItem key={a.assignment_id} value={String(idx)}>
                    {a.assignedUser?.full_name || a.department?.name || a.sector?.name || `Assignment ${idx + 1}`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {canAssign && (
            <Button
              variant="outline"
              className="gap-1.5"
              onClick={() => setIsAssignModalOpen(true)}
            >
              <GitBranch className="h-4 w-4 text-emerald-600" />
              {assignments.length > 0 ? "Update Assignment" : "Assign KPI"}
            </Button>
          )}
        </div>
      </div>

      {/* Four-Tab Navigation: Status, Planned Target, Report, and Assignments */}
      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as "status" | "planned_target" | "report" | "assignments")}
        className="w-full space-y-5"
      >
        <TabsList>
          <TabsTrigger value="status">
            <BarChart3 className="h-4 w-4" />
            Status &amp; Analytics
          </TabsTrigger>
          <TabsTrigger value="planned_target">
            <Target className="h-4 w-4" />
            Planned Target ({allDivisions.length})
          </TabsTrigger>
          <TabsTrigger value="report">
            <FileText className="h-4 w-4" />
            Report (Cascaded Periods)
          </TabsTrigger>
          <TabsTrigger value="assignments">
            <GitBranch className="h-4 w-4" />
            Assignments ({assignments.length})
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: STATUS — Statistical Analysis, Assignment Hierarchy, Reporter Audit */}
        <TabsContent value="status" className="space-y-6">
          {/* Top KPI Summary & Assignment Hierarchy Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-1.5 text-xs">
                  <Target className="h-3.5 w-3.5 text-blue-600" />
                  Target &amp; Unit
                </CardDescription>
                <CardTitle className="text-2xl font-mono">
                  {effectiveTarget !== null && effectiveTarget !== undefined ? effectiveTarget.toLocaleString() : "—"}
                  <span className="text-sm font-sans font-normal text-slate-500 ml-1.5">{kpi.unit}</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-slate-500">
                Target Mode: <span className="capitalize font-medium text-slate-700">{kpi.target_mode}</span>
              </CardContent>
            </Card>

            <Card
              style={{
                borderColor: `${overallApp.color}44`,
                backgroundColor: `${overallApp.color}08`,
              }}
            >
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5">
                    <TrendingUp className="h-3.5 w-3.5" style={{ color: overallApp.color }} />
                    Reported Actual &amp; Achievement
                  </span>
                  {overallApp.hasBadge && (
                    <PerformanceColorBadge color={overallApp.color} label={overallApp.label} variant="tint" />
                  )}
                </CardDescription>
                <CardTitle className="text-2xl font-mono">
                  {overallActual !== null && overallActual !== undefined ? overallActual.toLocaleString() : "0"}
                  <span className="text-sm font-semibold ml-2" style={{ color: overallApp.color }}>
                    ({overallAchievement}%)
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="w-full h-2 bg-slate-200/80 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, Math.max(0, overallAchievement))}%`,
                      backgroundColor: overallApp.color,
                    }}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-1.5 text-xs">
                  <CheckCircle2 className="h-3.5 w-3.5 text-indigo-600" />
                  Reporting Progress
                </CardDescription>
                <CardTitle className="text-2xl font-mono">
                  {summary?.reported_count ?? 0} / {summary?.total_divisions ?? 0}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-slate-500 flex items-center gap-3">
                <span>Numeric: {summary?.numeric_reports_count ?? 0}</span>
                <span className="flex items-center gap-1">
                  <MessageSquareText className="h-3 w-3" />
                  Narrative: {summary?.narrative_only_count ?? 0}
                </span>
              </CardContent>
            </Card>

            <Card className="border-emerald-200/80 bg-emerald-50/30">
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 text-emerald-800 font-medium">
                    <Building2 className="h-3.5 w-3.5" />
                    Assigned Hierarchy
                  </span>
                  {activeAssignment && (
                    <Badge
                      variant="outline"
                      className={
                        activeAssignment.can_report
                          ? "bg-emerald-100 text-emerald-800 border-emerald-200 text-[10px]"
                          : "bg-slate-100 text-slate-600 border-slate-200 text-[10px]"
                      }
                    >
                      {activeAssignment.can_report ? "Reporter Access" : "View Only"}
                    </Badge>
                  )}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-1 text-xs">
                {activeAssignment ? (
                  <>
                    <div className="flex items-center gap-1.5 text-slate-700">
                      <Building2 className="h-3 w-3 text-slate-400 shrink-0" />
                      <span className="truncate font-medium">
                        Sector: {activeAssignment.sector?.name || "—"}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-700">
                      <Users className="h-3 w-3 text-slate-400 shrink-0" />
                      <span className="truncate">
                        Dept: {activeAssignment.department?.name || "All / Sector-level"}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-700">
                      <UserCheck className="h-3 w-3 text-slate-400 shrink-0" />
                      <span className="truncate">
                        User: {activeAssignment.assignedUser?.full_name || "Any user in department"}
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="text-amber-700">Not assigned yet. Assign to a sector/department/user.</p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Analytics Charts */}
          {activeAssignment && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">Monthly Target vs Actual</CardTitle>
                  <CardDescription>Aggregated planned targets and reported actuals per Ethiopian month</CardDescription>
                </CardHeader>
                <CardContent className="h-64">
                  {monthlyChartData.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={monthlyChartData}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey="Target" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="Actual" fill="#10b981" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-full flex items-center justify-center text-xs text-slate-400">
                      No monthly data available
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">All Reporting Periods Breakdown</CardTitle>
                  <CardDescription>Target vs actual across all reporting divisions</CardDescription>
                </CardHeader>
                <CardContent className="h-64">
                  {innerChartData.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={innerChartData}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey="Target" fill="#6366f1" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="Actual" fill="#059669" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-full flex items-center justify-center text-xs text-slate-400">
                      No period breakdown available
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {/* Submitted Reports & Reporter Audit Table */}
          <Card>
            <CardHeader className="pb-3 border-b bg-slate-50/50">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base">Submitted Reports &amp; Reporter History</CardTitle>
                  <CardDescription>
                    Detailed breakdown of who submitted each report, achievement rate, and narrative notes
                  </CardDescription>
                </div>
                <Badge variant="outline" className="font-mono text-xs">
                  {submittedDivisions.length} Submission(s)
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              {submittedDivisions.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No reports have been submitted for this assignment yet. Switch to the <strong>Report</strong> tab to submit data for open periods.
                </div>
              ) : (
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-100/70 text-slate-600 uppercase text-[10px] font-semibold border-b">
                    <tr>
                      <th className="px-4 py-3">Period</th>
                      <th className="px-4 py-3">Target</th>
                      <th className="px-4 py-3">Reported Actual</th>
                      <th className="px-4 py-3">Achievement</th>
                      <th className="px-4 py-3">Submitted By</th>
                      <th className="px-4 py-3">Submitted At</th>
                      <th className="px-4 py-3">Narrative &amp; Attachments</th>
                      <th className="px-4 py-3 text-right">Approval Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {submittedDivisions.map((div) => {
                      const rep = div.report!;
                      const app = getColorAppearance(rep.achievement_percent, true, false);
                      const canApproveRow =
                        Boolean(rep.can_approve) ||
                        (rep.review_status === "pending_approval" &&
                          hasApprovePerm &&
                          (isSuperAdmin ||
                            (Boolean(rep.approver_structure_id) &&
                              userInternalStructureId === rep.approver_structure_id)));
                      const canValidateRow =
                        Boolean(rep.can_validate) ||
                        (rep.review_status === "pending_validation" && hasValidatePerm);
                      return (
                        <tr key={div.period_label} className="hover:bg-slate-50/60">
                          <td className="px-4 py-3 font-semibold text-slate-900">
                            {div.period_label}
                            <span className="block text-[10px] font-normal text-slate-400">
                              {div.display_start_date} → {div.display_end_date}
                            </span>
                            {renderReviewStatusWithActor(rep)}
                          </td>
                          <td className="px-4 py-3 font-mono">{div.planned_target ?? "—"}</td>
                          <td className="px-4 py-3 font-mono font-bold" style={{ color: app.color }}>
                            {rep.reported_actual !== null && rep.reported_actual !== undefined
                              ? `${rep.reported_actual} ${kpi.unit}`
                              : "Narrative Only"}
                          </td>
                          <td className="px-4 py-3">
                            {rep.achievement_percent !== null && rep.achievement_percent !== undefined ? (
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono font-semibold" style={{ color: app.color }}>
                                  {rep.achievement_percent}%
                                </span>
                                <PerformanceColorBadge color={app.color} label={app.label} variant="tint" />
                              </div>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-medium text-slate-800 block">
                              {rep.submittedByUser?.full_name || "Unknown User"}
                            </span>
                            {rep.submittedByUser?.email && (
                              <span className="text-[10px] text-slate-400">{rep.submittedByUser.email}</span>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                            {rep.submitted_at ? new Date(rep.submitted_at).toLocaleString() : "—"}
                          </td>
                          <td className="px-4 py-3 max-w-xs text-slate-600">
                            <div>{rep.narrative || "—"}</div>
                            {rep.evidence_attachments && rep.evidence_attachments.length > 0 && (
                              <div className="mt-1.5 space-y-1">
                                {rep.evidence_attachments.map((att, aIdx) => (
                                  <button
                                    key={aIdx}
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
                                    className="w-full text-left text-[10px] bg-slate-50 hover:bg-slate-100 border rounded px-2 py-1 transition-colors flex items-start gap-1.5"
                                  >
                                    <Paperclip className="h-3 w-3 text-blue-600 shrink-0 mt-0.5" />
                                    <div className="min-w-0">
                                      <span className="font-semibold text-blue-700 block truncate">
                                        {att.label || att.file_name}
                                      </span>
                                      {att.description && (
                                        <span className="text-slate-500 block truncate">{att.description}</span>
                                      )}
                                    </div>
                                  </button>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {(canApproveRow || canValidateRow) ? (
                              <div className="inline-flex items-center gap-1.5">
                                <Button
                                  type="button"
                                  size="sm"
                                  className="h-7 px-2.5 text-[11px] bg-emerald-600 text-white hover:bg-emerald-700 gap-1"
                                  onClick={() => {
                                    setReviewComment("");
                                    setReviewDialog({
                                      mode: canValidateRow ? "validate" : "approve",
                                      division: div,
                                    });
                                  }}
                                >
                                  <CheckCircle2 className="h-3 w-3" />
                                  {canValidateRow ? "Validate" : "Approve"}
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  className="h-7 px-2.5 text-[11px] bg-rose-600 text-white hover:bg-rose-700 gap-1"
                                  onClick={() => {
                                    setReviewComment("");
                                    setReviewDialog({ mode: "reject", division: div });
                                  }}
                                >
                                  <XCircle className="h-3 w-3" />
                                  Reject
                                </Button>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: PLANNED TARGET — Full Period Targets (Reported + Not Reported) */}
        <TabsContent value="planned_target" className="space-y-4">
          <Card>
            <CardHeader className="pb-3 border-b bg-slate-50/50 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">Planned Target &amp; Reporting Breakdown</CardTitle>
                  <CardDescription>
                    All scheduled KPI period targets including reported and not-reported periods
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="font-mono text-xs">
                    {allDivisions.length} Period(s)
                  </Badge>
                  <Badge className="bg-emerald-500/10 text-emerald-700 border-emerald-200 font-mono text-xs" variant="outline">
                    {submittedDivisions.length} Reported
                  </Badge>
                  <Badge className="bg-slate-100 text-slate-700 border-slate-200 font-mono text-xs" variant="outline">
                    {allDivisions.length - submittedDivisions.length} Not Reported
                  </Badge>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={plannedTargetFilter === "all" ? "default" : "outline"}
                    className="h-7 text-xs"
                    onClick={() => {
                      setPlannedTargetFilter("all");
                      setPlannedTargetPage(1);
                    }}
                  >
                    All ({allDivisions.length})
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={plannedTargetFilter === "reported" ? "default" : "outline"}
                    className="h-7 text-xs"
                    onClick={() => {
                      setPlannedTargetFilter("reported");
                      setPlannedTargetPage(1);
                    }}
                  >
                    Reported ({submittedDivisions.length})
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={plannedTargetFilter === "not_reported" ? "default" : "outline"}
                    className="h-7 text-xs"
                    onClick={() => {
                      setPlannedTargetFilter("not_reported");
                      setPlannedTargetPage(1);
                    }}
                  >
                    Not Reported ({allDivisions.length - submittedDivisions.length})
                  </Button>
                </div>

                <div className="flex items-center gap-2">
                  <Input
                    placeholder="Search period or reporter..."
                    value={plannedTargetSearch}
                    onChange={(e) => {
                      setPlannedTargetSearch(e.target.value);
                      setPlannedTargetPage(1);
                    }}
                    className="h-8 w-56 text-xs"
                  />
                  {plannedTargetSearch && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 px-2 text-xs"
                      onClick={() => {
                        setPlannedTargetSearch("");
                        setPlannedTargetPage(1);
                      }}
                    >
                      Clear
                    </Button>
                  )}
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-0 overflow-x-auto">
              {!activeAssignment ? (
                <div className="p-8 text-center text-xs text-amber-700">
                  This KPI has not been assigned to a sector/department/user yet.
                </div>
              ) : filteredPlannedDivisions.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No periods match the current filter.
                </div>
              ) : (
                <>
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-100/70 text-slate-600 uppercase text-[10px] font-semibold border-b">
                      <tr>
                        <th className="px-4 py-3">Period</th>
                        <th className="px-4 py-3">Target</th>
                        <th className="px-4 py-3">Reported Actual</th>
                        <th className="px-4 py-3">Achievement</th>
                        <th className="px-4 py-3">Submitted By</th>
                        <th className="px-4 py-3">Submitted At</th>
                        <th className="px-4 py-3">Narrative &amp; Attachments</th>
                        <th className="px-4 py-3 text-right">Approval Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {paginatedPlannedDivisions.map((div) => {
                        const rep = div.report;
                        if (!rep) {
                          const statusLabel =
                            div.lock_status === "open"
                              ? "Open (Not Reported)"
                              : div.lock_status === "upcoming"
                              ? "Upcoming (Not Due)"
                              : div.is_locked
                              ? "Not Reported (Closed)"
                              : "Not Reported";
                          const statusBadgeClass =
                            div.lock_status === "open"
                              ? "bg-amber-500/10 text-amber-700 border-amber-200"
                              : div.lock_status === "upcoming"
                              ? "bg-slate-100 text-slate-600 border-slate-200"
                              : "bg-rose-500/10 text-rose-700 border-rose-200";
                          return (
                            <tr key={div.period_label} className="hover:bg-slate-50/60 bg-slate-50/20">
                              <td className="px-4 py-3 font-semibold text-slate-900">
                                {div.period_label}
                                <span className="block text-[10px] font-normal text-slate-400">
                                  {div.display_start_date} → {div.display_end_date}
                                </span>
                                <div className="mt-1">
                                  <Badge variant="outline" className={`text-[10px] py-0 px-1.5 ${statusBadgeClass}`}>
                                    {statusLabel}
                                  </Badge>
                                </div>
                              </td>
                              <td className="px-4 py-3 font-mono font-semibold text-slate-800">
                                {div.planned_target !== null && div.planned_target !== undefined
                                  ? `${div.planned_target} ${kpi.unit}`
                                  : "—"}
                              </td>
                              <td className="px-4 py-3 font-mono text-slate-400">—</td>
                              <td className="px-4 py-3 text-slate-400">—</td>
                              <td className="px-4 py-3 text-slate-400 italic">Not submitted</td>
                              <td className="px-4 py-3 font-mono text-[11px] text-slate-400">—</td>
                              <td className="px-4 py-3 text-slate-400">—</td>
                              <td className="px-4 py-3 text-right text-slate-400">—</td>
                            </tr>
                          );
                        }

                        const app = getColorAppearance(rep.achievement_percent, true, false);
                        const canApproveRow =
                          Boolean(rep.can_approve) ||
                          (rep.review_status === "pending_approval" &&
                            hasApprovePerm &&
                            (isSuperAdmin ||
                              (Boolean(rep.approver_structure_id) &&
                                userInternalStructureId === rep.approver_structure_id)));
                        const canValidateRow =
                          Boolean(rep.can_validate) ||
                          (rep.review_status === "pending_validation" && hasValidatePerm);

                        return (
                          <tr key={div.period_label} className="hover:bg-slate-50/60">
                            <td className="px-4 py-3 font-semibold text-slate-900">
                              {div.period_label}
                              <span className="block text-[10px] font-normal text-slate-400">
                                {div.display_start_date} → {div.display_end_date}
                              </span>
                              {renderReviewStatusWithActor(rep)}
                            </td>
                            <td className="px-4 py-3 font-mono">
                              {div.planned_target !== null && div.planned_target !== undefined
                                ? `${div.planned_target} ${kpi.unit}`
                                : "—"}
                            </td>
                            <td className="px-4 py-3 font-mono font-bold" style={{ color: app.color }}>
                              {rep.reported_actual !== null && rep.reported_actual !== undefined
                                ? `${rep.reported_actual} ${kpi.unit}`
                                : "Narrative Only"}
                            </td>
                            <td className="px-4 py-3">
                              {rep.achievement_percent !== null && rep.achievement_percent !== undefined ? (
                                <div className="flex items-center gap-1.5">
                                  <span className="font-mono font-semibold" style={{ color: app.color }}>
                                    {rep.achievement_percent}%
                                  </span>
                                  <PerformanceColorBadge color={app.color} label={app.label} variant="tint" />
                                </div>
                              ) : (
                                "—"
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <span className="font-medium text-slate-800 block">
                                {rep.submittedByUser?.full_name || "Unknown User"}
                              </span>
                              {rep.submittedByUser?.email && (
                                <span className="text-[10px] text-slate-400">{rep.submittedByUser.email}</span>
                              )}
                            </td>
                            <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                              {rep.submitted_at ? new Date(rep.submitted_at).toLocaleString() : "—"}
                            </td>
                            <td className="px-4 py-3 max-w-xs text-slate-600">
                              <div>{rep.narrative || "—"}</div>
                              {rep.evidence_attachments && rep.evidence_attachments.length > 0 && (
                                <div className="mt-1.5 space-y-1">
                                  {rep.evidence_attachments.map((att, aIdx) => (
                                    <button
                                      key={aIdx}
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
                                      className="w-full text-left text-[10px] bg-slate-50 hover:bg-slate-100 border rounded px-2 py-1 transition-colors flex items-start gap-1.5"
                                    >
                                      <Paperclip className="h-3 w-3 text-blue-600 shrink-0 mt-0.5" />
                                      <div className="min-w-0">
                                        <span className="font-semibold text-blue-700 block truncate">
                                          {att.label || att.file_name}
                                        </span>
                                        {att.description && (
                                          <span className="text-slate-500 block truncate">{att.description}</span>
                                        )}
                                      </div>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {(canApproveRow || canValidateRow) ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <Button
                                    type="button"
                                    size="sm"
                                    className="h-7 px-2.5 text-[11px] bg-emerald-600 text-white hover:bg-emerald-700 gap-1"
                                    onClick={() => {
                                      setReviewComment("");
                                      setReviewDialog({
                                        mode: canValidateRow ? "validate" : "approve",
                                        division: div,
                                      });
                                    }}
                                  >
                                    <CheckCircle2 className="h-3 w-3" />
                                    {canValidateRow ? "Validate" : "Approve"}
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    className="h-7 px-2.5 text-[11px] bg-rose-600 text-white hover:bg-rose-700 gap-1"
                                    onClick={() => {
                                      setReviewComment("");
                                      setReviewDialog({ mode: "reject", division: div });
                                    }}
                                  >
                                    <XCircle className="h-3 w-3" />
                                    Reject
                                  </Button>
                                </div>
                              ) : (
                                <span className="text-[11px] text-slate-400">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  {plannedTotalPages > 1 && (
                    <div className="flex items-center justify-between px-4 py-3 border-t bg-slate-50/40 text-xs">
                      <span className="text-slate-500">
                        Showing {(safePlannedPage - 1) * PLANNED_TARGET_PAGE_SIZE + 1}–
                        {Math.min(safePlannedPage * PLANNED_TARGET_PAGE_SIZE, filteredPlannedDivisions.length)} of{" "}
                        {filteredPlannedDivisions.length} periods
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 px-2.5 text-xs"
                          disabled={safePlannedPage <= 1}
                          onClick={() => setPlannedTargetPage((p) => Math.max(1, p - 1))}
                        >
                          Previous
                        </Button>
                        <span className="px-2 font-mono text-slate-600">
                          Page {safePlannedPage} / {plannedTotalPages}
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 px-2.5 text-xs"
                          disabled={safePlannedPage >= plannedTotalPages}
                          onClick={() => setPlannedTargetPage((p) => Math.min(plannedTotalPages, p + 1))}
                        >
                          Next
                        </Button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: REPORT — Plan-Draft-Style Cascaded Period Classification Cards (Unwrapped) */}
        <TabsContent value="report" className="space-y-4">
          {!activeAssignment ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-amber-700">
                This KPI has not been assigned to a sector/department/user yet.
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                    <Layers className="h-4 w-4 text-emerald-600" />
                    Reporting Period Divisions
                  </h2>
                  <p className="text-sm text-muted-foreground mt-0.5">
                    Colored by Plan Rule thresholds. Select a month division to drill down into weekly/daily reporting periods.
                  </p>
                </div>
                <div className="flex items-center gap-1.5 text-xs">
                  <Button
                    variant={selectedMonth ? "ghost" : "secondary"}
                    size="sm"
                    className="h-7 px-2.5 text-xs"
                    onClick={() => {
                      setSelectedMonthLabel(null);
                      setReportingDivision(null);
                    }}
                  >
                    All Months ({monthlyGroups.length})
                  </Button>
                  {selectedMonth && (
                    <>
                      <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                      <Badge variant="default" className="h-7 px-2.5">
                        {selectedMonth.period_label}
                      </Badge>
                    </>
                  )}
                </div>
              </div>

              {/* Top Overall Target & Selected Month Target Strip */}
              <Card
                className="border"
                style={{
                  borderColor: `${overallApp.color}44`,
                  backgroundColor: `${overallApp.color}0A`,
                }}
              >
                <CardContent className="py-4">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="text-xs text-muted-foreground">
                        {kpi.plan?.title || "Short-Term Plan"} — Overall Target &amp; Achievement
                      </p>
                      <div className="flex items-baseline gap-3 mt-0.5">
                        <p className="text-2xl font-bold font-mono" style={{ color: overallApp.color }}>
                          {overallAchievement}%
                        </p>
                        <span className="text-xs font-mono text-slate-700">
                          Target: <strong>{effectiveTarget != null ? `${effectiveTarget.toLocaleString()} ${kpi.unit}` : "—"}</strong>
                          {" • "}
                          Reported: <strong>{overallActual.toLocaleString()} {kpi.unit}</strong>
                        </span>
                      </div>
                      {overallApp.hasBadge && (
                        <PerformanceColorBadge
                          color={overallApp.color}
                          label={overallApp.label}
                          className="mt-1.5 text-[10px] py-0 h-5"
                        />
                      )}
                    </div>

                    {selectedMonth && (
                      <div className="rounded-lg border bg-white/90 px-3.5 py-2 text-xs font-mono">
                        <span className="text-[10px] font-sans text-muted-foreground block">
                          Selected Month ({selectedMonth.period_label})
                        </span>
                        <span className="font-bold text-slate-900">
                          Target: {selectedMonth.month_target != null ? `${selectedMonth.month_target.toLocaleString()} ${kpi.unit}` : "—"}
                          {" • "}
                          Reported: {selectedMonth.month_actual != null ? `${selectedMonth.month_actual.toLocaleString()} ${kpi.unit}` : "0"}
                        </span>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>

              {!selectedMonth ? (
                /* Level 1: Month Division Cards (Plan-Draft Style, Unwrapped) */
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  {monthlyGroups.map((month, idx) => {
                    const monthApp = getColorAppearance(
                      month.achievement_percent,
                      month.reported_count > 0 && month.month_actual !== null,
                      month.is_locked
                    );
                    const showProgress = month.reported_count > 0 && month.month_actual !== null;
                    return (
                      <Card
                        key={month.period_label}
                        onClick={() => setSelectedMonthLabel(month.period_label)}
                        className="relative flex flex-col overflow-hidden transition-shadow hover:shadow-md cursor-pointer"
                        style={
                          month.is_locked && !showProgress
                            ? { borderColor: LOCKED_STATUS_COLOR }
                            : { borderColor: `${monthApp.color}55` }
                        }
                      >
                        <div
                          className="absolute top-0 left-0 right-0 h-1"
                          style={{
                            background: `linear-gradient(90deg, ${monthApp.color}, ${monthApp.color}55)`,
                          }}
                        />
                        <CardHeader className="pb-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="space-y-1 min-w-0">
                              <CardTitle className="text-base flex items-center gap-2">
                                <Clock className="h-4 w-4 shrink-0" style={{ color: monthApp.color }} />
                                <span className="truncate">{month.period_label}</span>
                              </CardTitle>
                              <CardDescription className="text-xs">
                                {month.display_start_date} → {month.display_end_date}
                              </CardDescription>
                            </div>
                            <PerformanceColorBadge
                              color={monthApp.color}
                              label={monthApp.hasBadge ? monthApp.label : month.lock_status === "open" ? "Open" : month.lock_status === "upcoming" ? "Upcoming" : "Closed"}
                              variant="solid"
                            />
                          </div>
                          <p className="text-xs text-muted-foreground pt-1">
                            Month {idx + 1} of {monthlyGroups.length}
                          </p>
                        </CardHeader>

                        <CardContent className="flex-1 space-y-3">
                          <div className="grid grid-cols-3 gap-2 text-xs bg-slate-50/80 rounded-lg border p-2">
                            <div>
                              <span className="text-muted-foreground block text-[10px]">Target</span>
                              <span className="font-semibold font-mono">
                                {month.month_target !== null ? month.month_target.toLocaleString() : "—"}
                              </span>
                            </div>
                            <div>
                              <span className="text-muted-foreground block text-[10px]">Actual</span>
                              <span className="font-semibold font-mono" style={{ color: monthApp.color }}>
                                {month.month_actual !== null ? month.month_actual.toLocaleString() : "0"}
                              </span>
                            </div>
                            <div>
                              <span className="text-muted-foreground block text-[10px]">Achieved</span>
                              <span className="font-semibold font-mono" style={{ color: monthApp.color }}>
                                {month.achievement_percent !== null ? `${month.achievement_percent}%` : "—"}
                              </span>
                            </div>
                          </div>

                          <div className="space-y-1">
                            <div className="w-full h-2 bg-slate-200/80 rounded-full overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all"
                                style={{
                                  width: `${Math.min(100, Math.max(0, month.achievement_percent ?? 0))}%`,
                                  backgroundColor: monthApp.color,
                                }}
                              />
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                              <span>
                                {month.reported_count} / {month.total_children} period(s)
                              </span>
                              <span className="text-emerald-700 font-medium inline-flex items-center gap-0.5">
                                Open <ChevronRight className="h-3 w-3" />
                              </span>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              ) : (
                /* Level 2: Inner Depth — Weeks / Days (Plan-Draft Style, Unwrapped) */
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-slate-900">{selectedMonth.period_label}</h3>
                      {getLockBadge(selectedMonth.lock_status)}
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setSelectedMonthLabel(null);
                        setReportingDivision(null);
                      }}
                    >
                      <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
                      Back to Months
                    </Button>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    {selectedMonth.divisions.map((div, idx) => {
                      const isOpen = div.lock_status === "open";
                      const isApproverOrValidator =
                        (hasApprovePerm || hasValidatePerm) &&
                        !isSuperAdmin &&
                        !check({ anyPermissions: ["SHORT_TERM_PLAN:MANAGE"] });
                      const canUserSubmit =
                        isOpen &&
                        Boolean(activeAssignment.can_report) &&
                        canReportPerm &&
                        !isApproverOrValidator;
                      const divApp = getColorAppearance(
                        div.report?.achievement_percent,
                        Boolean(div.report && div.report.reported_actual !== null),
                        div.is_locked
                      );

                      return (
                        <Card
                          key={div.period_label}
                          className="relative flex flex-col overflow-hidden transition-shadow hover:shadow-md"
                          style={
                            div.is_locked
                              ? { borderColor: LOCKED_STATUS_COLOR }
                              : { borderColor: `${divApp.color}55` }
                          }
                        >
                          <div
                            className="absolute top-0 left-0 right-0 h-1"
                            style={{
                              background: `linear-gradient(90deg, ${divApp.color}, ${divApp.color}55)`,
                            }}
                          />
                          <CardHeader className="pb-3">
                            <div className="flex items-start justify-between gap-2">
                              <div className="space-y-1 min-w-0">
                                <CardTitle className="text-base flex items-center gap-2">
                                  <Clock className="h-4 w-4 shrink-0" style={{ color: divApp.color }} />
                                  <span className="truncate">{div.period_label}</span>
                                </CardTitle>
                                <CardDescription className="text-xs">
                                  {div.display_start_date} → {div.display_end_date}
                                </CardDescription>
                              </div>
                              <PerformanceColorBadge
                                color={divApp.color}
                                label={divApp.hasBadge ? divApp.label : div.lock_status === "open" ? "Open" : div.lock_status === "upcoming" ? "Upcoming" : "Closed"}
                                variant="solid"
                              />
                            </div>
                            <div className="flex items-start justify-between gap-2 pt-1">
                              <p className="text-xs text-muted-foreground">
                                Period {idx + 1} of {selectedMonth.divisions.length}
                              </p>
                              {div.report && renderReviewStatusWithActor(div.report)}
                            </div>
                          </CardHeader>

                          <CardContent className="flex-1 space-y-3">
                            <div className="grid grid-cols-3 gap-2 text-xs bg-slate-50/80 rounded-lg border p-2">
                              <div>
                                <span className="text-muted-foreground block text-[10px]">Target</span>
                                <span className="font-semibold font-mono">{div.planned_target ?? "—"}</span>
                              </div>
                              <div>
                                <span className="text-muted-foreground block text-[10px]">Actual</span>
                                <span className="font-semibold font-mono" style={{ color: divApp.color }}>
                                  {div.report?.reported_actual ?? "—"}
                                </span>
                              </div>
                              <div>
                                <span className="text-muted-foreground block text-[10px]">Achieved</span>
                                <span className="font-semibold font-mono" style={{ color: divApp.color }}>
                                  {div.report?.achievement_percent !== null && div.report?.achievement_percent !== undefined
                                    ? `${div.report.achievement_percent}%`
                                    : "—"}
                                </span>
                              </div>
                            </div>

                            {div.report?.narrative && (
                              <div className="text-xs bg-white rounded-md border p-2 text-slate-700">
                                <span className="font-medium text-slate-500 block text-[10px] mb-0.5">
                                  Narrative Update
                                </span>
                                {div.report.narrative}
                              </div>
                            )}

                            {div.report?.evidence_attachments && div.report.evidence_attachments.length > 0 && (
                              <div className="text-xs bg-white rounded-md border p-2 space-y-1.5">
                                <span className="font-medium text-slate-500 flex items-center gap-1 text-[10px]">
                                  <Paperclip className="h-3 w-3 text-emerald-600" />
                                  Attached Files ({div.report.evidence_attachments.length})
                                </span>
                                <div className="space-y-1.5">
                                  {div.report.evidence_attachments.map((att, aIdx) => (
                                    <div
                                      key={aIdx}
                                      className="rounded border bg-slate-50 px-2 py-1.5 space-y-1"
                                    >
                                      <div className="min-w-0">
                                        <span className="font-semibold text-blue-700 block truncate text-[11px]">
                                          {att.label || att.file_name}
                                        </span>
                                        {att.description && (
                                          <span className="text-[10px] text-slate-500 block truncate">
                                            {att.description}
                                          </span>
                                        )}
                                      </div>
                                      <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                        <Button
                                          type="button"
                                          size="sm"
                                          variant="outline"
                                          className="h-6 px-2 text-[10px] gap-1"
                                          onClick={() =>
                                            setPreviewFile({
                                              name: att.file_name,
                                              url: att.file_path,
                                              label: att.label,
                                              description: att.description,
                                              mimeType: att.mime_type,
                                            })
                                          }
                                        >
                                          <Eye className="h-3 w-3" />
                                          View
                                        </Button>
                                        {canUserSubmit && (
                                          <>
                                            <Button
                                              type="button"
                                              size="sm"
                                              variant="outline"
                                              disabled={isUpdatingCardAttachment || isSubmitting}
                                              className="h-6 px-2 text-[10px] gap-1 text-blue-700 border-blue-200 hover:bg-blue-50"
                                              onClick={() => {
                                                setCardReplaceTarget({ division: div, idx: aIdx });
                                                cardReplaceInputRef.current?.click();
                                              }}
                                            >
                                              <RefreshCw className="h-3 w-3" />
                                              Replace
                                            </Button>
                                            <Button
                                              type="button"
                                              size="sm"
                                              variant="outline"
                                              disabled={isUpdatingCardAttachment || isSubmitting}
                                              className="h-6 px-2 text-[10px] gap-1 text-rose-700 border-rose-200 hover:bg-rose-50"
                                              onClick={() => handleDeleteCardAttachment(div, aIdx)}
                                            >
                                              <Trash2 className="h-3 w-3" />
                                              Delete
                                            </Button>
                                          </>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {div.is_locked && div.lock_reason && (
                              <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                                <Lock className="h-3 w-3 shrink-0" />
                                <span>{div.lock_reason}</span>
                              </div>
                            )}

                            {!div.is_locked && !activeAssignment.can_report && activeAssignment.access_reason && (
                              <div className="text-[11px] text-amber-700">{activeAssignment.access_reason}</div>
                            )}

                            {div.report?.review_status === "rejected" && div.report.review_comment && (
                              <div className="text-xs bg-rose-50 rounded-md border border-rose-200 p-2 text-rose-900">
                                <span className="font-semibold block text-[10px] mb-0.5">Rejection Reason</span>
                                {div.report.review_comment}
                              </div>
                            )}

                            {canUserSubmit && (
                              <Button
                                size="sm"
                                variant={div.report ? "outline" : "default"}
                                className="w-full mt-2"
                                onClick={() => openReportForm(div)}
                              >
                                {div.report ? "Update Report" : "Submit Report"}
                              </Button>
                            )}

                            {(() => {
                              const rep = div.report;
                              if (!rep?.report_id) return null;
                              const canApproveThis =
                                Boolean(rep.can_approve) ||
                                (rep.review_status === "pending_approval" &&
                                  hasApprovePerm &&
                                  (isSuperAdmin ||
                                    (Boolean(rep.approver_structure_id) &&
                                      userInternalStructureId === rep.approver_structure_id)));
                              const canValidateThis =
                                Boolean(rep.can_validate) ||
                                (rep.review_status === "pending_validation" && hasValidatePerm);
                              if (!canApproveThis && !canValidateThis) {
                                if (isApproverOrValidator && !canUserSubmit) {
                                  return (
                                    <div className="text-[11px] text-slate-500 flex items-center gap-1.5 pt-1">
                                      <Lock className="h-3.5 w-3.5 shrink-0" />
                                      <span>Locked for Reporting (Approver View)</span>
                                    </div>
                                  );
                                }
                                return null;
                              }
                              return (
                                <div className="grid grid-cols-2 gap-2 pt-1">
                                  <Button
                                    type="button"
                                    size="sm"
                                    className="w-full bg-emerald-600 text-white hover:bg-emerald-700 gap-1"
                                    onClick={() => {
                                      setReviewComment("");
                                      setReviewDialog({
                                        mode: canValidateThis ? "validate" : "approve",
                                        division: div,
                                      });
                                    }}
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    {canValidateThis ? "Validate" : "Approve"}
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    className="w-full bg-rose-600 text-white hover:bg-rose-700 gap-1"
                                    onClick={() => {
                                      setReviewComment("");
                                      setReviewDialog({ mode: "reject", division: div });
                                    }}
                                  >
                                    <XCircle className="h-3.5 w-3.5" />
                                    Reject
                                  </Button>
                                </div>
                              );
                            })()}
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </TabsContent>

        {/* TAB 3: ASSIGNMENTS — View, Reassign, and Add Sector / Department / User Assignments */}
        <TabsContent value="assignments" className="space-y-4">
          <Card>
            <CardHeader className="pb-3 border-b bg-slate-50/50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <GitBranch className="h-4 w-4 text-emerald-600" />
                  Assigned Sectors, Departments &amp; Users
                </CardTitle>
                <CardDescription>
                  Detailed assignment hierarchy, reporting permissions, allocated targets, and cascaded responsibilities for this KPI
                </CardDescription>
              </div>
              {canAssign && (
                <Button
                  size="sm"
                  className="gap-1.5 self-start sm:self-auto bg-emerald-600 hover:bg-emerald-700 text-white"
                  onClick={() => setIsAssignModalOpen(true)}
                >
                  <Users className="h-4 w-4" />
                  {assignments.length > 0 ? "Reassign / Add Assignment" : "Assign KPI"}
                </Button>
              )}
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              {assignments.length === 0 ? (
                <div className="py-12 px-4 text-center space-y-3">
                  <div className="h-10 w-10 mx-auto rounded-full bg-amber-50 text-amber-600 flex items-center justify-center">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-800">No Assignments Found</h3>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                      This KPI has not been assigned to any sector, department, or user yet. Assign it to enable performance reporting.
                    </p>
                  </div>
                  {canAssign && (
                    <Button
                      size="sm"
                      onClick={() => setIsAssignModalOpen(true)}
                      className="gap-1.5 mt-2 bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                      <Users className="h-4 w-4" />
                      Assign KPI Now
                    </Button>
                  )}
                </div>
              ) : (
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-100/70 text-slate-600 uppercase text-[10px] font-semibold border-b">
                    <tr>
                      <th className="px-4 py-3">Assigned Hierarchy</th>
                      <th className="px-4 py-3">Reporting User</th>
                      <th className="px-4 py-3">Allocated Target</th>
                      <th className="px-4 py-3">Reporting Frequency</th>
                      <th className="px-4 py-3">Evaluation Mode</th>
                      <th className="px-4 py-3">Access Level</th>
                      {canAssign && <th className="px-4 py-3 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {assignments.map((asgn, idx) => (
                      <tr key={asgn.assignment_id || idx} className="hover:bg-slate-50/60">
                        <td className="px-4 py-3 space-y-1">
                          <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                            <Building2 className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                            <span>{asgn.sector?.name || "—"}</span>
                          </div>
                          {asgn.department ? (
                            <div className="flex items-center gap-1.5 text-slate-600 pl-5">
                              <span className="text-[10px] text-slate-400">↳</span>
                              <Users className="h-3 w-3 text-slate-400 shrink-0" />
                              <span>{asgn.department.name}</span>
                            </div>
                          ) : (
                            <div className="text-[11px] text-slate-400 pl-5 italic">
                              Whole Sector (Unrestricted Department)
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {asgn.assignedUser ? (
                            <div>
                              <div className="flex items-center gap-1.5 font-medium text-slate-800">
                                <UserCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                                <span>{asgn.assignedUser.full_name}</span>
                              </div>
                              {asgn.assignedUser.email && (
                                <span className="text-[10px] text-slate-400 block pl-5">
                                  {asgn.assignedUser.email}
                                </span>
                              )}
                            </div>
                          ) : (
                            <Badge variant="outline" className="bg-slate-50 text-slate-600 text-[10px]">
                              Any User in Hierarchy
                            </Badge>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono font-medium text-slate-800">
                          {asgn.allocated_target !== null && asgn.allocated_target !== undefined
                            ? `${asgn.allocated_target.toLocaleString()} ${kpi.unit}`
                            : `${(kpi.total_target ?? 0).toLocaleString()} ${kpi.unit}`}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant="outline" className="capitalize text-[10px]">
                            {asgn.effective_frequency || asgn.reporting_frequency_override || kpi.reporting_frequency}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant="secondary" className="capitalize text-[10px]">
                            {asgn.evaluation_mode_override || kpi.evaluation_mode}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            className={
                              asgn.can_report
                                ? "bg-emerald-100 text-emerald-800 border-emerald-200 text-[10px]"
                                : "bg-slate-100 text-slate-600 border-slate-200 text-[10px]"
                            }
                          >
                            {asgn.can_report ? "Reporter" : "Viewer"}
                          </Badge>
                        </td>
                        {canAssign && (
                          <td className="px-4 py-3 text-right">
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 text-xs gap-1 text-slate-700 hover:text-emerald-700 hover:border-emerald-300"
                              onClick={() => {
                                setSelectedAssignmentIdx(idx);
                                setIsAssignModalOpen(true);
                              }}
                            >
                              <GitBranch className="h-3 w-3" />
                              Reassign
                            </Button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Short Term KPI Reporting Modal */}
      <Dialog
        open={Boolean(reportingDivision)}
        onOpenChange={(open) => {
          if (!open) setReportingDivision(null);
        }}
      >
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <Calendar className="h-4 w-4 text-primary" />
              <span>Submit Report: {reportingDivision?.period_label}</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              {kpi.title} ({kpi.code}) • {activeAssignment?.assignee_label || "Assigned Entity"}
            </DialogDescription>
          </DialogHeader>

          {reportingDivision && (
            <form onSubmit={handleReportSubmit} className="space-y-4 pt-2">
              {/* Period Target Banner */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
                    Planned Target
                  </span>
                  <span className="text-sm font-bold font-mono text-foreground">
                    {reportingDivision.planned_target != null
                      ? reportingDivision.planned_target.toLocaleString()
                      : "—"}{" "}
                    {kpi.unit}
                  </span>
                </div>
                {reportingDivision.report?.reported_actual != null && (
                  <div className="text-right border-l border-border pl-4">
                    <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
                      Current Actual
                    </span>
                    <span className="text-sm font-bold font-mono text-emerald-600">
                      {Number(reportingDivision.report.reported_actual).toLocaleString()} {kpi.unit} (
                      {reportingDivision.report.achievement_percent}%)
                    </span>
                  </div>
                )}
              </div>

              {kpi.allow_narrative_only_updates && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Submission Type</Label>
                  <Select
                    value={submissionType}
                    onValueChange={(v) => setSubmissionType(v as ShortTermSubmissionType)}
                  >
                    <SelectTrigger className="h-9 text-xs bg-white dark:bg-slate-900">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="actual_and_narrative">Actual Value + Narrative</SelectItem>
                      <SelectItem value="narrative_only">Narrative Update Only</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

              {submissionType === "actual_and_narrative" && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold">Reported Actual ({kpi.unit}) *</Label>
                    {reportedActual !== "" && !isNaN(Number(reportedActual)) && reportingDivision.planned_target && (
                      <span className="text-xs font-mono font-semibold text-primary">
                        Achievement: {Math.round((Number(reportedActual) / reportingDivision.planned_target) * 1000) / 10}%
                      </span>
                    )}
                  </div>
                  <Input
                    type="number"
                    step="any"
                    className="h-9 text-sm bg-white dark:bg-slate-900"
                    placeholder={`e.g. ${reportingDivision.planned_target ?? 0}`}
                    value={reportedActual}
                    onChange={(e) => setReportedActual(e.target.value)}
                    required
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Progress Narrative / Executive Justification</Label>
                <Textarea
                  rows={3}
                  className="text-xs bg-white dark:bg-slate-900 resize-none"
                  value={narrative}
                  onChange={(e) => setNarrative(e.target.value)}
                  placeholder="Describe progress, field achievements, or operational blockers..."
                />
              </div>

              <LabeledAttachmentInput
                attachments={evidenceAttachments}
                onChange={setEvidenceAttachments}
                title="Supporting Attachments & Verification Documents (Optional)"
              />

              <DialogFooter className="gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setReportingDivision(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? "Saving..." : "Submit Report"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Enlarged Update / Assign Modal */}
      {isAssignModalOpen && (
        <AssignShortTermKpiModal
          kpi={kpi}
          planId={kpi.short_term_plan_id}
          defaultSectorId={kpi.plan?.government_structure_id || ""}
          sectors={sectors}
          departments={internalDepts}
          users={users}
          onClose={() => {
            setIsAssignModalOpen(false);
            refetch();
          }}
        />
      )}

      <input
        ref={cardReplaceInputRef}
        type="file"
        className="hidden"
        onChange={handleReplaceCardAttachment}
      />

      <AttachmentPreviewModal
        file={previewFile}
        open={Boolean(previewFile)}
        onOpenChange={(open) => {
          if (!open) setPreviewFile(null);
        }}
      />

      <Dialog open={Boolean(reviewDialog)} onOpenChange={(open) => !open && setReviewDialog(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {reviewDialog?.mode === "validate"
                ? "Validate Period Report"
                : reviewDialog?.mode === "approve"
                ? "Approve Period Report"
                : "Reject Period Report"}
            </DialogTitle>
            <DialogDescription>
              {kpi.title} · {reviewDialog?.division.period_label}
              <br />
              {reviewDialog?.mode === "validate"
                ? "Validating finalizes this report so it counts in progress and analytics."
                : reviewDialog?.mode === "approve"
                ? "Approving cascades this report to the next review/validation layer or finalizes it into analytics."
                : "Rejecting returns this report to the reporter so they can modify and resubmit."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="period-review-comment" className="text-xs font-medium">
              Comment {reviewDialog?.mode === "reject" ? <span className="text-rose-600">(required)</span> : "(optional)"}
            </Label>
            <Textarea
              id="period-review-comment"
              rows={3}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder={
                reviewDialog?.mode === "reject"
                  ? "Explain what needs to be corrected..."
                  : "Optional review note..."
              }
            />
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setReviewDialog(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleSubmitReview}
              disabled={isApproving || isValidating || isRejecting}
              className={
                reviewDialog?.mode === "reject"
                  ? "bg-rose-600 text-white hover:bg-rose-700"
                  : "bg-emerald-600 text-white hover:bg-emerald-700"
              }
            >
              {reviewDialog?.mode === "validate"
                ? "Validate"
                : reviewDialog?.mode === "approve"
                ? "Approve"
                : "Reject Report"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

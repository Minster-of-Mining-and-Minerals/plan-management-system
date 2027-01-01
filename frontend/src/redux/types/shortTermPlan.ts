import type { CalendarSystem } from "@/utils/calendarUtils";

export type ShortTermFrequency = "monthly" | "weekly" | "daily";
export type ShortTermEvaluationMode = "number" | "percentage" | "frequency";
export type ShortTermSubmissionType = "narrative_only" | "actual_and_narrative";

export interface ShortTermPlanConfiguration {
  configuration_id: string;
  title: string;
  code: string;
  description?: string | null;
  duration_days: number;
  subdivision_mode: "weekly_4_per_month" | "10_days" | "15_days" | "monthly";
  reporting_window_before_days: number;
  reporting_window_after_days: number;
  allow_past_reporting: boolean;
  require_evidence_default: boolean;
  is_default: boolean;
  is_active: boolean;
  government_structure_id?: string | null;
  sector?: { government_structure_id: string; name: string } | null;
  created_at?: string;
}

export interface ShortTermPlan {
  short_term_plan_id: string;
  title: string;
  description?: string | null;
  configuration_id?: string | null;
  government_structure_id?: string | null;
  calendar_system: CalendarSystem;
  start_date: string;
  end_date: string;
  duration_days?: number;
  duration_months: number;
  default_frequency: ShortTermFrequency;
  status: string;
  sector?: { government_structure_id: string; name: string } | null;
  configuration?: ShortTermPlanConfiguration | null;
  is_owner_sector?: boolean;
  is_assigned_to_sector?: boolean;
  is_read_only_assigned?: boolean;
  stats?: {
    kpi_count: number;
    assignment_count: number;
    total_reports: number;
    numeric_reports: number;
    narrative_only_reports: number;
    avg_achievement_percent: number;
    current_period_achievement_percent?: number | null;
    current_period_label?: string | null;
  };
  kpis?: ShortTermKpi[];
}

export interface ShortTermDivision {
  period_index: number;
  period_label: string;
  parent_month_label?: string;
  start_date: string;
  end_date: string;
  display_start_date: string;
  display_end_date: string;
  calendar_system: CalendarSystem;
  planned_target: number | null;
  recommended_submission_type: ShortTermSubmissionType;
  lock_status?: "open" | "upcoming" | "closed";
  is_locked?: boolean;
  lock_reason?: string | null;
  report?: {
    report_id: string;
    submission_type: ShortTermSubmissionType;
    planned_target: number | null;
    reported_actual: number | null;
    achievement_percent: number | null;
    narrative?: string | null;
    evidence_attachments?: Array<{
      attachment_id?: string | null;
      file_name: string;
      file_path: string;
      mime_type?: string | null;
      size?: number | null;
      label: string;
      description: string;
    }>;
    submitted_at: string;
    /** pending_approval | approved | rejected (legacy "submitted" = approved) */
    review_status: string;
    review_comment?: string | null;
    reviewed_at?: string | null;
    approver_structure_id?: string | null;
    approver_department_name?: string | null;
    reviewed_by_name?: string | null;
    validated_by_name?: string | null;
    approved_by_name?: string | null;
    waiting_for_names?: string[];
    /** Only approved reports count toward progress and dashboards. */
    counts_in_progress?: boolean;
    can_approve?: boolean;
    can_validate?: boolean;
    submittedByUser?: { user_id: string; full_name: string; email: string } | null;
  } | null;
}

export interface ShortTermReportReview {
  review_id: string;
  report_id: string;
  action: "submitted" | "auto_approved" | "approved_layer" | "approved" | "rejected" | string;
  actor_id?: string | null;
  approver_structure_id?: string | null;
  comment?: string | null;
  created_at: string;
  actor?: { user_id: string; full_name: string } | null;
  approverDepartment?: { internal_structure_id: string; name: string } | null;
}

/** A report waiting for (or decided by) the current user's approval gate. */
export interface ShortTermApprovalItem {
  report_id: string;
  period_label: string;
  period_start_date: string;
  period_end_date: string;
  submission_type: ShortTermSubmissionType;
  planned_target: number | null;
  reported_actual: number | null;
  achievement_percent: number | null;
  narrative: string | null;
  evidence_attachments: Array<{ file_name: string; file_path: string; label: string; description: string }>;
  submitted_at: string;
  review_status: string;
  review_comment: string | null;
  reviewed_at: string | null;
  has_approved_snapshot?: boolean;
  approved_reported_actual?: number | null;
  approved_achievement_percent?: number | null;
  kpi?: {
    short_term_kpi_id: string;
    title: string;
    code: string;
    unit: string;
    plan?: { short_term_plan_id: string; title: string } | null;
  } | null;
  assignment?: {
    assignment_id: string;
    assignee_label: string | null;
    department?: { internal_structure_id: string; name: string } | null;
    sector?: { government_structure_id: string; name: string } | null;
  } | null;
  submittedByUser?: { user_id: string; full_name: string; email: string } | null;
  reviewedByUser?: { user_id: string; full_name: string } | null;
  validatedByUser?: { user_id: string; full_name: string } | null;
  validated_by?: string | null;
  validated_at?: string | null;
  approverDepartment?: { internal_structure_id: string; name: string } | null;
  reviews?: ShortTermReportReview[];
}

export interface ShortTermApprovalsResponse {
  can_approve: boolean;
  can_validate?: boolean;
  reports: ShortTermApprovalItem[];
  counts: { pending_approval: number; pending_validation?: number };
}

export interface ShortTermMonthlyGroup {
  period_index: number;
  period_label: string;
  start_date: string;
  end_date: string;
  display_start_date: string;
  display_end_date: string;
  calendar_system: CalendarSystem;
  lock_status: "open" | "upcoming" | "closed";
  is_locked: boolean;
  lock_reason: string | null;
  month_target: number | null;
  month_actual: number | null;
  achievement_percent: number | null;
  reported_count: number;
  total_children: number;
  divisions: ShortTermDivision[];
}

export interface ShortTermKpiAssignment {
  assignment_id: string;
  short_term_kpi_id: string;
  government_structure_id: string;
  internal_structure_id?: string | null;
  internal_structure_ids?: string[];
  assigned_user_id?: string | null;
  assigned_user_ids?: string[];
  assignee_label?: string | null;
  allocated_target?: number | null;
  evaluation_mode_override?: ShortTermEvaluationMode | null;
  period_targets: Record<string, number | string>;
  reporting_frequency_override?: ShortTermFrequency | null;
  effective_frequency?: ShortTermFrequency;
  can_report?: boolean;
  access_reason?: string | null;
  sector?: { government_structure_id: string; name: string } | null;
  department?: { internal_structure_id: string; name: string } | null;
  assignedUser?: { user_id: string; full_name: string; email: string } | null;
  divisions?: ShortTermDivision[];
  monthly_groups?: ShortTermMonthlyGroup[];
  progress_summary?: {
    total_divisions: number;
    reported_count: number;
    numeric_reports_count: number;
    narrative_only_count: number;
    allocated_target: number | null;
    effective_evaluation_mode?: ShortTermEvaluationMode;
    overall_actual: number | null;
    overall_achievement_percent: number | null;
    today_gc?: string;
    today_ec?: string;
  };
}

export interface ShortTermKpi {
  short_term_kpi_id: string;
  short_term_plan_id: string;
  code: string;
  title: string;
  unit: string;
  total_target: number | null;
  evaluation_mode: ShortTermEvaluationMode;
  target_mode: "cumulative" | "milestone" | "continuous";
  reporting_frequency: ShortTermFrequency;
  requires_numeric: boolean;
  requires_narrative: boolean;
  allow_narrative_only_updates: boolean;
  order_index: number;
  plan?: ShortTermPlan;
  assignments?: ShortTermKpiAssignment[];
}

export interface ShortTermDashboardAnalytics {
  overview: {
    total_plans: number;
    total_kpis: number;
    total_assignments: number;
    total_reports: number;
    is_approver?: boolean;
    /** Reports waiting at an approval gate (not counted yet). */
    pending_approval_reports?: number;
    /** Reports returned to the reporter (not counted). */
    rejected_reports?: number;
    numeric_reports: number;
    narrative_only_reports: number;
    avg_achievement_percent: number;
    period_scope?: string;
    evaluation_mode_breakdown: Record<ShortTermEvaluationMode, number>;
  };
  period_options?: {
    months: Array<{ value: string; label: string }>;
    divisions: Array<{ value: string; label: string; parent_month_label?: string | null }>;
  };
  bySector: Array<{
    government_structure_id: string;
    sector_name: string;
    kpi_count: number;
    assignment_count: number;
    total_reports: number;
    numeric_reports: number;
    narrative_only_reports: number;
    avg_achievement_percent: number;
  }>;
  byAssignee: Array<{
    assignee_key: string;
    assignee_name: string;
    assignee_type: string;
    sector_name: string;
    assigned_kpis: number;
    total_reports: number;
    numeric_reports: number;
    narrative_only_reports: number;
    avg_achievement_percent: number;
  }>;
  kpiProgress: Array<{
    short_term_kpi_id: string;
    code: string;
    title: string;
    sector_name: string;
    unit: string;
    evaluation_mode: ShortTermEvaluationMode;
    reporting_frequency: ShortTermFrequency;
    total_target: number | null;
    full_target?: number | null;
    achieved_actual: number | null;
    achievement_percent: number | null;
    reports_count: number;
  }>;
  reportStatusItems?: ShortTermReportStatusItem[];
}

export interface ShortTermReportStatusItem {
  id: string;
  short_term_kpi_id: string;
  code: string;
  title: string;
  unit: string;
  sector_name: string;
  assignee_name: string;
  period_label: string;
  status: "reported" | "approved" | "rejected" | "not_reported";
  review_status: string | null;
  actual_value: number | null;
  planned_target: number | null;
  submitted_at: string | null;
  review_comment: string | null;
}

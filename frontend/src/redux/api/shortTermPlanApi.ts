import { baseApi } from "../baseApi";
import type {
  ShortTermPlan,
  ShortTermPlanConfiguration,
  ShortTermKpi,
  ShortTermKpiAssignment,
  ShortTermFrequency,
  ShortTermEvaluationMode,
  ShortTermSubmissionType,
  ShortTermDashboardAnalytics,
  ShortTermApprovalsResponse,
} from "../types/shortTermPlan";
import type { CalendarSystem } from "@/utils/calendarUtils";

export const shortTermPlanApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getShortTermPlans: builder.query<
      ShortTermPlan[],
      { government_structure_id?: string; status?: string; view_scope?: "all" | "mine" | "approvals"; for_dashboard?: string | boolean } | void
    >({
      query: (params) => ({
        url: "/short-term-plans",
        params: params || undefined,
      }),
      transformResponse: (res: { data: ShortTermPlan[] }) => res.data || [],
      providesTags: ["ShortTermPlan"],
    }),

    getShortTermPlanDetail: builder.query<
      ShortTermPlan,
      { planId: string; internal_structure_id?: string; assigned_user_id?: string; view_scope?: "all" | "mine" | "approvals" }
    >({
      query: ({ planId, ...params }) => ({
        url: `/short-term-plans/${planId}`,
        params,
      }),
      transformResponse: (res: { data: ShortTermPlan }) => res.data,
      providesTags: (_res, _err, arg) => [{ type: "ShortTermPlan", id: arg.planId }],
    }),

    getShortTermKpiDetail: builder.query<ShortTermKpi, string>({
      query: (kpiId) => ({
        url: `/short-term-plans/kpis/${kpiId}`,
      }),
      transformResponse: (res: { data: ShortTermKpi }) => res.data,
      providesTags: (_res, _err, kpiId) => ["ShortTermPlan", { type: "ShortTermPlan", id: kpiId }],
    }),

    getShortTermAnalytics: builder.query<
      ShortTermDashboardAnalytics,
      { planId?: string; government_structure_id?: string; view_scope?: "all" | "mine" | "approvals"; period_scope?: string } | void
    >({
      query: (params) => ({
        url: "/short-term-plans/analytics",
        params: params || undefined,
      }),
      transformResponse: (res: { data: ShortTermDashboardAnalytics }) => res.data,
      providesTags: ["ShortTermPlan"],
    }),

    createShortTermPlan: builder.mutation<
      ShortTermPlan,
      {
        title: string;
        description?: string;
        configuration_id?: string | null;
        government_structure_id?: string | null;
        calendar_system?: CalendarSystem;
        start_date: string;
        end_date: string;
        duration_days?: number;
        duration_months?: number;
        default_frequency?: ShortTermFrequency;
      }
    >({
      query: (body) => ({
        url: "/short-term-plans",
        method: "POST",
        body,
      }),
      transformResponse: (res: { data: ShortTermPlan }) => res.data,
      invalidatesTags: ["ShortTermPlan"],
    }),

    updateShortTermPlan: builder.mutation<
      ShortTermPlan,
      {
        planId: string;
        data: {
          title?: string;
          description?: string;
          government_structure_id?: string | null;
          configuration_id?: string | null;
          start_date?: string;
          end_date?: string;
          duration_days?: number;
          status?: string;
        };
      }
    >({
      query: ({ planId, data }) => ({
        url: `/short-term-plans/${planId}`,
        method: "PUT",
        body: data,
      }),
      transformResponse: (res: { data: ShortTermPlan }) => res.data,
      invalidatesTags: ["ShortTermPlan"],
    }),

    deleteShortTermPlan: builder.mutation<{ success: boolean; message: string }, string>({
      query: (planId) => ({
        url: `/short-term-plans/${planId}`,
        method: "DELETE",
      }),
      invalidatesTags: ["ShortTermPlan"],
    }),

    duplicateShortTermPlan: builder.mutation<
      ShortTermPlan,
      {
        planId: string;
        data: {
          title?: string;
          start_date?: string;
          end_date?: string;
        };
      }
    >({
      query: ({ planId, data }) => ({
        url: `/short-term-plans/${planId}/duplicate`,
        method: "POST",
        body: data,
      }),
      transformResponse: (res: { data: ShortTermPlan }) => res.data,
      invalidatesTags: ["ShortTermPlan"],
    }),

    addShortTermKpi: builder.mutation<
      ShortTermKpi,
      {
        planId: string;
        code: string;
        title: string;
        unit: string;
        total_target?: number | null;
        evaluation_mode?: ShortTermEvaluationMode;
        target_mode?: "cumulative" | "milestone" | "continuous";
        reporting_frequency?: ShortTermFrequency;
        allow_narrative_only_updates?: boolean;
        government_structure_id?: string | null;
        internal_structure_id?: string | null;
        internal_structure_ids?: string[];
        assigned_user_id?: string | null;
        assigned_user_ids?: string[];
      }
    >({
      query: ({ planId, ...body }) => ({
        url: `/short-term-plans/${planId}/kpis`,
        method: "POST",
        body,
      }),
      transformResponse: (res: { data: ShortTermKpi }) => res.data,
      invalidatesTags: (_res, _err, arg) => [
        "ShortTermPlan",
        { type: "ShortTermPlan", id: arg.planId },
        { type: "ShortTermPlan", id: "APPROVALS" },
      ],
    }),

    updateShortTermKpi: builder.mutation<
      ShortTermKpi,
      {
        kpiId: string;
        planId: string;
        code?: string;
        title?: string;
        unit?: string;
        total_target?: number | null;
        evaluation_mode?: ShortTermEvaluationMode;
        reporting_frequency?: ShortTermFrequency;
      }
    >({
      query: ({ kpiId, planId: _planId, ...body }) => ({
        url: `/short-term-plans/kpis/${kpiId}`,
        method: "PUT",
        body,
      }),
      transformResponse: (res: { data: ShortTermKpi }) => res.data,
      invalidatesTags: (_res, _err, arg) => ["ShortTermPlan", { type: "ShortTermPlan", id: arg.planId }],
    }),

    deleteShortTermKpi: builder.mutation<
      { success: boolean; message: string },
      { kpiId: string; planId: string }
    >({
      query: ({ kpiId }) => ({
        url: `/short-term-plans/kpis/${kpiId}`,
        method: "DELETE",
      }),
      invalidatesTags: (_res, _err, arg) => ["ShortTermPlan", { type: "ShortTermPlan", id: arg.planId }],
    }),

    assignShortTermKpi: builder.mutation<
      ShortTermKpiAssignment,
      {
        kpiId: string;
        planId: string;
        government_structure_id: string;
        internal_structure_id?: string | null;
        internal_structure_ids?: string[];
        assigned_user_id?: string | null;
        assigned_user_ids?: string[];
        assignee_label?: string;
        allocated_target?: number | null;
        evaluation_mode_override?: ShortTermEvaluationMode | null;
        period_targets?: Record<string, number | string>;
        reporting_frequency_override?: ShortTermFrequency | null;
      }
    >({
      query: ({ kpiId, planId: _planId, ...body }) => ({
        url: `/short-term-plans/kpis/${kpiId}/assign`,
        method: "POST",
        body,
      }),
      transformResponse: (res: { data: ShortTermKpiAssignment }) => res.data,
      invalidatesTags: (_res, _err, arg) => ["ShortTermPlan", { type: "ShortTermPlan", id: arg.planId }],
    }),

    updateShortTermAssignment: builder.mutation<
      ShortTermKpiAssignment,
      {
        assignmentId: string;
        planId: string;
        government_structure_id?: string;
        internal_structure_id?: string | null;
        internal_structure_ids?: string[];
        assigned_user_id?: string | null;
        assigned_user_ids?: string[];
        assignee_label?: string;
        allocated_target?: number | null;
        evaluation_mode_override?: ShortTermEvaluationMode | null;
        reporting_frequency_override?: ShortTermFrequency | null;
        period_targets?: Record<string, number | string>;
      }
    >({
      query: ({ assignmentId, planId: _planId, ...body }) => ({
        url: `/short-term-plans/assignments/${assignmentId}`,
        method: "PUT",
        body,
      }),
      transformResponse: (res: { data: ShortTermKpiAssignment }) => res.data,
      invalidatesTags: (_res, _err, arg) => ["ShortTermPlan", { type: "ShortTermPlan", id: arg.planId }],
    }),

    submitShortTermReport: builder.mutation<
      unknown,
      {
        assignmentId: string;
        planId: string;
        period_label: string;
        period_index?: number;
        submission_type: ShortTermSubmissionType;
        reported_actual?: number | null;
        narrative?: string;
        evidence_attachments?: Array<{
          attachment_id?: string | null;
          file_name: string;
          file_path: string;
          mime_type?: string | null;
          size?: number | null;
          label: string;
          description: string;
        }>;
      }
    >({
      query: ({ assignmentId, planId: _planId, ...body }) => ({
        url: `/short-term-plans/assignments/${assignmentId}/reports`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_res, _err, arg) => ["ShortTermPlan", { type: "ShortTermPlan", id: arg.planId }],
    }),
    /* ---------- Approval gate ---------- */
    getShortTermApprovals: builder.query<
      ShortTermApprovalsResponse,
      { status?: "pending_approval" | "approved" | "rejected" | "all" } | void
    >({
      query: (params) => ({
        url: "/short-term-plans/approvals",
        params: params || undefined,
      }),
      transformResponse: (res: { data: ShortTermApprovalsResponse }) => res.data,
      providesTags: [{ type: "ShortTermPlan", id: "APPROVALS" }],
    }),
    approveShortTermReport: builder.mutation<unknown, { reportId: string; comment?: string }>({
      query: ({ reportId, comment }) => ({
        url: `/short-term-plans/reports/${reportId}/approve`,
        method: "POST",
        body: { comment },
      }),
      invalidatesTags: ["ShortTermPlan"],
    }),
    validateShortTermReport: builder.mutation<unknown, { reportId: string; comment?: string }>({
      query: ({ reportId, comment }) => ({
        url: `/short-term-plans/reports/${reportId}/validate`,
        method: "POST",
        body: { comment },
      }),
      invalidatesTags: ["ShortTermPlan"],
    }),
    rejectShortTermReport: builder.mutation<unknown, { reportId: string; comment: string }>({
      query: ({ reportId, comment }) => ({
        url: `/short-term-plans/reports/${reportId}/reject`,
        method: "POST",
        body: { comment },
      }),
      invalidatesTags: ["ShortTermPlan"],
    }),

    getShortTermConfigurations: builder.query<
      ShortTermPlanConfiguration[],
      { is_active?: boolean } | void
    >({
      query: (params) => ({
        url: "/short-term-plans/configurations",
        params: params || undefined,
      }),
      transformResponse: (res: { data: ShortTermPlanConfiguration[] }) => res.data || [],
      providesTags: ["ShortTermPlan"],
    }),

    createShortTermConfiguration: builder.mutation<
      ShortTermPlanConfiguration,
      Partial<ShortTermPlanConfiguration>
    >({
      query: (body) => ({
        url: "/short-term-plans/configurations",
        method: "POST",
        body,
      }),
      transformResponse: (res: { data: ShortTermPlanConfiguration }) => res.data,
      invalidatesTags: ["ShortTermPlan"],
    }),

    updateShortTermConfiguration: builder.mutation<
      ShortTermPlanConfiguration,
      { configurationId: string; data: Partial<ShortTermPlanConfiguration> }
    >({
      query: ({ configurationId, data }) => ({
        url: `/short-term-plans/configurations/${configurationId}`,
        method: "PUT",
        body: data,
      }),
      transformResponse: (res: { data: ShortTermPlanConfiguration }) => res.data,
      invalidatesTags: ["ShortTermPlan"],
    }),
  }),
});

export const {
  useGetShortTermPlansQuery,
  useGetShortTermPlanDetailQuery,
  useGetShortTermKpiDetailQuery,
  useGetShortTermAnalyticsQuery,
  useGetShortTermConfigurationsQuery,
  useCreateShortTermConfigurationMutation,
  useUpdateShortTermConfigurationMutation,
  useCreateShortTermPlanMutation,
  useUpdateShortTermPlanMutation,
  useDeleteShortTermPlanMutation,
  useDuplicateShortTermPlanMutation,
  useAddShortTermKpiMutation,
  useUpdateShortTermKpiMutation,
  useDeleteShortTermKpiMutation,
  useAssignShortTermKpiMutation,
  useUpdateShortTermAssignmentMutation,
  useSubmitShortTermReportMutation,
  useGetShortTermApprovalsQuery,
  useApproveShortTermReportMutation,
  useValidateShortTermReportMutation,
  useRejectShortTermReportMutation,
} = shortTermPlanApi;

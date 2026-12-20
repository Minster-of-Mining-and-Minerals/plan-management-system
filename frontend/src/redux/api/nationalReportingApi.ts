import { baseApi } from "../baseApi";
import {
  NationalReportingPlan,
  NationalReportingRequirement,
  NationalReportingAssignment,
  RegionalRequirementMapping,
  NationalPublishedRecord,
  NationalDashboardSummary,
  RegionalNationalDashboardSummary,
  UnitsCatalog,
  RegionNationalReportingConfig,
  DirectFormSubmissionPayload,
  SubmissionVersionHistoryResponse,
  TogglePeriodLockPayload,
  NationalReportingCategoryDefinition,
  CreateCategoryPayload,
  CreateUnitPayload,
  CreateMeasurementCategoryPayload,
  NationalReportingPeriodConfig,
  UpdatePeriodConfigPayload,
} from "../types/nationalReporting";

export const nationalReportingApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // ================= National Plans (Parent Draft Containers) =================
    getNationalPlans: builder.query<
      NationalReportingPlan[],
      { status?: string; is_active?: boolean | string; search?: string } | void
    >({
      query: (params) => ({
        url: "/national-reporting/plans",
        params: params || {},
      }),
      transformResponse: (res: any) => res.data || [],
      providesTags: (result) =>
        result
          ? [
              ...result.map(({ plan_id }) => ({
                type: "NationalPlan" as const,
                id: plan_id,
              })),
              { type: "NationalPlan", id: "LIST" },
            ]
          : [{ type: "NationalPlan", id: "LIST" }],
    }),

    getNationalPlanDetail: builder.query<NationalReportingPlan, string>({
      query: (planId) => `/national-reporting/plans/${planId}`,
      transformResponse: (res: any) => res.data,
      providesTags: (_res, _err, id) => [{ type: "NationalPlan", id }],
    }),

    createNationalPlan: builder.mutation<NationalReportingPlan, Partial<NationalReportingPlan>>({
      query: (body) => ({
        url: "/national-reporting/plans",
        method: "POST",
        body,
      }),
      transformResponse: (res: any) => res.data,
      invalidatesTags: [{ type: "NationalPlan", id: "LIST" }],
    }),

    updateNationalPlan: builder.mutation<
      NationalReportingPlan,
      { planId: string; data: Partial<NationalReportingPlan> }
    >({
      query: ({ planId, data }) => ({
        url: `/national-reporting/plans/${planId}`,
        method: "PUT",
        body: data,
      }),
      transformResponse: (res: any) => res.data,
      invalidatesTags: (_res, _err, { planId }) => [
        { type: "NationalPlan", id: planId },
        { type: "NationalPlan", id: "LIST" },
        { type: "NationalRequirement", id: "LIST" },
      ],
    }),

    deleteNationalPlan: builder.mutation<{ success: boolean; message: string }, string>({
      query: (planId) => ({
        url: `/national-reporting/plans/${planId}`,
        method: "DELETE",
      }),
      invalidatesTags: [{ type: "NationalPlan", id: "LIST" }],
    }),

    initiateNationalPlan: builder.mutation<NationalReportingPlan, string>({
      query: (planId) => ({
        url: `/national-reporting/plans/${planId}/initiate`,
        method: "POST",
      }),
      transformResponse: (res: any) => res.data,
      invalidatesTags: (_res, _err, planId) => [
        { type: "NationalPlan", id: planId },
        { type: "NationalPlan", id: "LIST" },
      ],
    }),

    closeNationalPlan: builder.mutation<NationalReportingPlan, string>({
      query: (planId) => ({
        url: `/national-reporting/plans/${planId}/close`,
        method: "POST",
      }),
      transformResponse: (res: any) => res.data,
      invalidatesTags: (_res, _err, planId) => [
        { type: "NationalPlan", id: planId },
        { type: "NationalPlan", id: "LIST" },
      ],
    }),

    extendNationalPlan: builder.mutation<
      NationalReportingPlan,
      { planId: string; extend_days?: number; extended_until?: string }
    >({
      query: ({ planId, ...body }) => ({
        url: `/national-reporting/plans/${planId}/extend`,
        method: "POST",
        body,
      }),
      transformResponse: (res: any) => res.data,
      invalidatesTags: (_res, _err, { planId }) => [
        { type: "NationalPlan", id: planId },
        { type: "NationalPlan", id: "LIST" },
      ],
    }),

    duplicateNationalPlan: builder.mutation<
      NationalReportingPlan,
      { planId: string; data?: { title?: string; start_date?: string; end_date?: string } }
    >({
      query: ({ planId, data }) => ({
        url: `/national-reporting/plans/${planId}/duplicate`,
        method: "POST",
        body: data || {},
      }),
      transformResponse: (res: any) => res.data,
      invalidatesTags: [
        { type: "NationalPlan", id: "LIST" },
        { type: "NationalRequirement", id: "LIST" },
      ],
    }),

    getRegionalNationalPlans: builder.query<
      NationalReportingPlan[],
      { regionId?: string } | void
    >({
      query: (params) => ({
        url: "/regional/national-reporting/plans",
        params: params || {},
      }),
      transformResponse: (res: any) => res.data || [],
      providesTags: (result) =>
        result
          ? [
              ...result.map(({ plan_id }) => ({ type: "NationalPlan" as const, id: plan_id })),
              { type: "NationalPlan", id: "REGIONAL_LIST" },
            ]
          : [{ type: "NationalPlan", id: "REGIONAL_LIST" }],
    }),

    // ================= Federal Endpoints =================
    getNationalRequirements: builder.query<
      NationalReportingRequirement[],
      { plan_id?: string; category?: string; is_active?: boolean | string; search?: string } | void
    >({
      query: (params) => ({
        url: "/national-reporting",
        params: params || {},
      }),
      transformResponse: (res: any) => res.data || [],
      providesTags: (result) =>
        result
          ? [
              ...result.map(({ requirement_id }) => ({
                type: "NationalRequirement" as const,
                id: requirement_id,
              })),
              { type: "NationalRequirement", id: "LIST" },
            ]
          : [{ type: "NationalRequirement", id: "LIST" }],
    }),

    getNationalRequirementById: builder.query<NationalReportingRequirement, string>({
      query: (id) => `/national-reporting/${id}`,
      transformResponse: (res: any) => res.data,
      providesTags: (_res, _err, id) => [{ type: "NationalRequirement", id }],
    }),

    createNationalRequirement: builder.mutation<
      NationalReportingRequirement,
      Partial<NationalReportingRequirement>
    >({
      query: (body) => ({
        url: "/national-reporting",
        method: "POST",
        body,
      }),
      invalidatesTags: [
        { type: "NationalRequirement", id: "LIST" },
        "NationalDashboard",
      ],
    }),

    updateNationalRequirement: builder.mutation<
      NationalReportingRequirement,
      { id: string; data: Partial<NationalReportingRequirement> }
    >({
      query: ({ id, data }) => ({
        url: `/national-reporting/${id}`,
        method: "PUT",
        body: data,
      }),
      invalidatesTags: (_res, _err, { id }) => [
        { type: "NationalRequirement", id },
        { type: "NationalRequirement", id: "LIST" },
        "NationalDashboard",
      ],
    }),

    deleteNationalRequirement: builder.mutation<any, string>({
      query: (id) => ({
        url: `/national-reporting/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: [
        { type: "NationalRequirement", id: "LIST" },
        "NationalDashboard",
      ],
    }),

    assignRequirementToRegions: builder.mutation<
      NationalReportingAssignment[],
      {
        requirementId: string;
        regionIds: string[];
        regionTargets?: Record<string, number | string>;
        annualTarget?: number | string | null;
        isMandatory?: boolean;
        effectiveStartDate?: string | null;
        effectiveEndDate?: string | null;
        frequencyOverride?: string | null;
        notes?: string | null;
      }
    >({
      query: ({ requirementId, ...body }) => ({
        url: `/national-reporting/${requirementId}/assign`,
        method: "POST",
        body,
      }),
      invalidatesTags: [
        { type: "NationalRequirement", id: "LIST" },
        { type: "NationalAssignment", id: "LIST" },
        "NationalDashboard",
      ],
    }),

    getNationalAssignments: builder.query<
      NationalReportingAssignment[],
      { requirement_id?: string; region_id?: string; status?: string } | void
    >({
      query: (params) => ({
        url: "/national-reporting/assignments",
        params: params || {},
      }),
      transformResponse: (res: any) => res.data || [],
      providesTags: [{ type: "NationalAssignment", id: "LIST" }],
    }),

    updateNationalAssignment: builder.mutation<
      NationalReportingAssignment,
      { assignmentId: string; data: Partial<NationalReportingAssignment> }
    >({
      query: ({ assignmentId, data }) => ({
        url: `/national-reporting/assignments/${assignmentId}`,
        method: "PUT",
        body: data,
      }),
      invalidatesTags: [
        { type: "NationalAssignment", id: "LIST" },
        { type: "NationalRequirement", id: "LIST" },
        "NationalDashboard",
      ],
    }),

    deleteNationalAssignment: builder.mutation<any, string>({
      query: (assignmentId) => ({
        url: `/national-reporting/assignments/${assignmentId}`,
        method: "DELETE",
      }),
      invalidatesTags: [
        { type: "NationalAssignment", id: "LIST" },
        { type: "NationalRequirement", id: "LIST" },
        "NationalDashboard",
      ],
    }),

    togglePeriodLockOverride: builder.mutation<
      {
        assignmentId: string;
        periodLabel: string;
        override: {
          is_unlocked: boolean;
          unlocked_by?: string;
          unlocked_at?: string;
          unlocked_until?: string | null;
          reason?: string;
        };
        lockOverrides: Record<string, any>;
      },
      TogglePeriodLockPayload
    >({
      query: ({ assignmentId, ...body }) => ({
        url: `/national-reporting/assignments/${assignmentId}/lock-override`,
        method: "POST",
        body,
      }),
      transformResponse: (res: any) => res.data,
      invalidatesTags: [
        { type: "NationalAssignment", id: "LIST" },
        { type: "NationalRequirement", id: "LIST" },
        "NationalAssignment",
        "NationalRequirement",
        "NationalDashboard",
      ],
    }),

    getNationalPublishedRecords: builder.query<
      NationalPublishedRecord[],
      {
        requirement_id?: string;
        region_id?: string;
        reporting_year?: number;
        reporting_period_label?: string;
        status?: string;
        search?: string;
      } | void
    >({
      query: (params) => ({
        url: "/national-reporting/published-records",
        params: params || {},
      }),
      transformResponse: (res: any) => res.data || [],
      providesTags: [{ type: "NationalPublishedRecord", id: "LIST" }],
    }),

    getNationalPublishedRecordById: builder.query<NationalPublishedRecord, string>({
      query: (id) => `/national-reporting/published-records/${id}`,
      transformResponse: (res: any) => res.data,
      providesTags: (_res, _err, id) => [{ type: "NationalPublishedRecord", id }],
    }),

    requestNationalClarification: builder.mutation<
      NationalPublishedRecord,
      { recordId: string; notes: string }
    >({
      query: ({ recordId, notes }) => ({
        url: `/national-reporting/published-records/${recordId}/clarification`,
        method: "POST",
        body: { notes },
      }),
      invalidatesTags: (_res, _err, { recordId }) => [
        { type: "NationalPublishedRecord", id: recordId },
        { type: "NationalPublishedRecord", id: "LIST" },
        "NationalDashboard",
      ],
    }),

    getNationalDashboardSummary: builder.query<
      NationalDashboardSummary,
      {
        plan_id?: string;
        reporting_year?: number | string;
        reporting_period_label?: string;
        region_id?: string;
        category?: string;
        requirement_id?: string;
      } | void
    >({
      query: (params) => ({
        url: "/national-reporting/dashboard-summary",
        params: params || {},
      }),
      transformResponse: (res: any) => res.data,
      providesTags: ["NationalDashboard"],
    }),

    getRegionalNationalDashboard: builder.query<
      RegionalNationalDashboardSummary,
      {
        regionId: string;
        plan_id?: string;
        reporting_year?: number | string;
        reporting_period_label?: string;
        category?: string;
        requirement_id?: string;
      }
    >({
      query: ({ regionId, ...params }) => ({
        url: `/regional/national-reporting/${regionId}/dashboard`,
        params,
      }),
      transformResponse: (res: any) => res.data,
      providesTags: ["NationalDashboard"],
    }),

    getNationalUnitsCatalog: builder.query<UnitsCatalog, void>({
      query: () => "/national-reporting/units-catalog",
      transformResponse: (res: any) => res.data,
      providesTags: ["NationalUnitsCatalog"],
    }),

    getNationalCategories: builder.query<NationalReportingCategoryDefinition[], void>({
      query: () => "/national-reporting/categories",
      transformResponse: (res: any) => res.data,
      providesTags: ["NationalCategories"],
    }),

    createNationalCategory: builder.mutation<
      NationalReportingCategoryDefinition,
      CreateCategoryPayload
    >({
      query: (body) => ({
        url: "/national-reporting/categories",
        method: "POST",
        body,
      }),
      invalidatesTags: ["NationalCategories"],
    }),

    deleteNationalCategory: builder.mutation<{ success: boolean; message: string }, string>({
      query: (id) => ({
        url: `/national-reporting/categories/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["NationalCategories"],
    }),

    createNationalUnit: builder.mutation<any, CreateUnitPayload>({
      query: (body) => ({
        url: "/national-reporting/units-catalog/unit",
        method: "POST",
        body,
      }),
      invalidatesTags: ["NationalUnitsCatalog"],
    }),

    createNationalMeasurementCategory: builder.mutation<any, CreateMeasurementCategoryPayload>({
      query: (body) => ({
        url: "/national-reporting/units-catalog/category",
        method: "POST",
        body,
      }),
      invalidatesTags: ["NationalUnitsCatalog"],
    }),

    getPeriodConfigs: builder.query<NationalReportingPeriodConfig[], void>({
      query: () => "/national-reporting/period-configs",
      transformResponse: (res: any) => res.data || [],
      providesTags: ["PeriodConfigs" as any],
    }),

    updatePeriodConfigs: builder.mutation<any, UpdatePeriodConfigPayload>({
      query: (body) => ({
        url: "/national-reporting/period-configs",
        method: "PUT",
        body,
      }),
      invalidatesTags: [
        "PeriodConfigs" as any,
        "NationalDashboard" as any,
        "NationalAssignments" as any,
        "RegionalDashboard" as any,
        "RegionalRequirements" as any,
      ],
    }),

    // ================= Regional Endpoints =================
    getRegionalAssignedRequirements: builder.query<
      NationalReportingAssignment[],
      { regionId: string; plan_id?: string }
    >({
      query: ({ regionId, plan_id }) => ({
        url: `/regional/national-reporting/${regionId}/requirements`,
        params: plan_id ? { plan_id } : {},
      }),
      transformResponse: (res: any) => res.data || [],
      providesTags: (_res, _err, { regionId }) => [
        { type: "NationalAssignment", id: `REGIONAL_${regionId}` },
      ],
    }),

    createRegionalPotentialMapping: builder.mutation<
      RegionalRequirementMapping,
      {
        regionId: string;
        assignmentId: string;
        regionalPlanNodeId: string;
        regionalPlanVersionId?: string | null;
        notes?: string | null;
        contributionRatio?: number;
      }
    >({
      query: ({ regionId, assignmentId, ...body }) => ({
        url: `/regional/national-reporting/${regionId}/assignments/${assignmentId}/potential-mapping`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_res, _err, { regionId }) => [
        { type: "NationalAssignment", id: `REGIONAL_${regionId}` },
        { type: "NationalAssignment", id: "LIST" },
        "NationalDashboard",
      ],
    }),

    confirmRegionalMapping: builder.mutation<
      RegionalRequirementMapping,
      {
        regionId: string;
        mappingId: string;
        executionPeriodVersionId: string;
        regionalPlanNodeId?: string | null;
      }
    >({
      query: ({ regionId, mappingId, ...body }) => ({
        url: `/regional/national-reporting/${regionId}/mappings/${mappingId}/confirm`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_res, _err, { regionId }) => [
        { type: "NationalAssignment", id: `REGIONAL_${regionId}` },
        { type: "NationalAssignment", id: "LIST" },
        "NationalDashboard",
      ],
    }),

    deleteRegionalMapping: builder.mutation<
      any,
      { regionId: string; mappingId: string }
    >({
      query: ({ regionId, mappingId }) => ({
        url: `/regional/national-reporting/${regionId}/mappings/${mappingId}`,
        method: "DELETE",
      }),
      invalidatesTags: (_res, _err, { regionId }) => [
        { type: "NationalAssignment", id: `REGIONAL_${regionId}` },
        { type: "NationalAssignment", id: "LIST" },
        "NationalDashboard",
      ],
    }),

    publishRegionalValidatedReport: builder.mutation<
      { success: boolean; publishedRecord: NationalPublishedRecord; receipt: any },
      {
        regionId: string;
        mappingId: string;
        narrativeOverride?: string | null;
      }
    >({
      query: ({ regionId, mappingId, ...body }) => ({
        url: `/regional/national-reporting/${regionId}/mappings/${mappingId}/publish`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_res, _err, { regionId }) => [
        { type: "NationalAssignment", id: `REGIONAL_${regionId}` },
        { type: "NationalAssignment", id: "LIST" },
        { type: "NationalPublishedRecord", id: "LIST" },
        { type: "NationalPublishedRecord", id: `REGIONAL_${regionId}` },
        "NationalDashboard",
      ],
    }),

    getRegionalPublicationHistory: builder.query<
      NationalPublishedRecord[],
      { regionId: string; reporting_year?: number; status?: string }
    >({
      query: ({ regionId, ...params }) => ({
        url: `/regional/national-reporting/${regionId}/publications`,
        params,
      }),
      transformResponse: (res: any) => res.data || [],
      providesTags: (_res, _err, { regionId }) => [
        { type: "NationalPublishedRecord", id: `REGIONAL_${regionId}` },
      ],
    }),

    // Cascaded roll-up: results of the units below for KPIs linked to an assigned KPI (read only)
    getReportingRollup: builder.query<
      ReportingRollup,
      { regionId: string; requirementId: string; viewer: "unit" | "federal" }
    >({
      query: ({ regionId, requirementId, viewer }) =>
        viewer === "federal"
          ? `/national-reporting/rollup/${regionId}/${requirementId}`
          : `/regional/national-reporting/${regionId}/rollup/${requirementId}`,
      transformResponse: (res: any) => res.data,
      providesTags: (_res, _err, { regionId, requirementId }) => [
        { type: "NationalAssignment" as const, id: `ROLLUP_${regionId}_${requirementId}` },
      ],
    }),

    getRegionNationalReportingConfig: builder.query<
      RegionNationalReportingConfig,
      string
    >({
      query: (regionId) => `/regional/national-reporting/${regionId}/config`,
      transformResponse: (res: any) => res.data,
      providesTags: (_res, _err, regionId) => [
        { type: "NationalAssignment" as const, id: `CONFIG_${regionId}` },
      ],
    }),

    updateRegionNationalReportingConfig: builder.mutation<
      RegionNationalReportingConfig,
      { regionId: string; data: Partial<RegionNationalReportingConfig> }
    >({
      query: ({ regionId, data }) => ({
        url: `/national-reporting/regions/${regionId}/config`,
        method: "PUT",
        body: data,
      }),
      invalidatesTags: (_res, _err, { regionId }) => [
        { type: "NationalAssignment" as const, id: `CONFIG_${regionId}` },
        { type: "NationalAssignment" as const, id: `REGIONAL_${regionId}` },
        { type: "NationalAssignment" as const, id: "LIST" },
        "NationalDashboard",
      ],
    }),

    submitDirectFormReport: builder.mutation<
      { success: boolean; publishedRecord: NationalPublishedRecord; receipt: any },
      { regionId: string; data: DirectFormSubmissionPayload }
    >({
      query: ({ regionId, data }) => ({
        url: `/regional/national-reporting/${regionId}/direct-form-submissions`,
        method: "POST",
        body: data,
      }),
      invalidatesTags: (_res, _err, { regionId }) => [
        { type: "NationalAssignment" as const, id: `REGIONAL_${regionId}` },
        { type: "NationalAssignment" as const, id: "LIST" },
        { type: "NationalPublishedRecord" as const, id: "LIST" },
        { type: "NationalPublishedRecord" as const, id: `REGIONAL_${regionId}` },
        "NationalDashboard",
      ],
    }),

    delegateRegionalAssignment: builder.mutation<
      { success: boolean; data: NationalReportingAssignment },
      {
        regionId: string;
        assignmentId: string;
        data: {
          delegated_user_id?: string | null;
          regional_structure_id?: string | null;
          delegation_notes?: string | null;
        };
      }
    >({
      query: ({ regionId, assignmentId, data }) => ({
        url: `/regional/national-reporting/${regionId}/assignments/${assignmentId}/delegate`,
        method: "POST",
        body: data,
      }),
      invalidatesTags: (_res, _err, { regionId }) => [
        { type: "NationalAssignment" as const, id: `REGIONAL_${regionId}` },
        { type: "NationalAssignment" as const, id: "LIST" },
        "NationalDashboard",
      ],
    }),

    getSubmissionVersions: builder.query<
      SubmissionVersionHistoryResponse,
      {
        recordId?: string;
        requirementId?: string;
        regionId?: string;
        reportingYear?: number;
        reportingPeriodLabel?: string;
      }
    >({
      query: (params) => ({
        url: params.regionId
          ? `/regional/national-reporting/${params.regionId}/submissions/versions`
          : "/national-reporting/submissions/versions",
        params: {
          record_id: params.recordId,
          requirement_id: params.requirementId,
          region_id: params.regionId,
          reporting_year: params.reportingYear,
          reporting_period_label: params.reportingPeriodLabel,
        },
      }),
      transformResponse: (res: any) => res.data,
      providesTags: ["NationalPublishedRecord"],
    }),
  }),
});

export interface ReportingRollupUnit {
  region_id: string;
  name: string;
  code: string;
  unit_level: string;
  is_active: boolean;
  annual_target: number | null;
  total_actual: number;
  reports: number;
  by_period: Record<string, number>;
}

export interface ReportingRollup {
  parent_requirement: { requirement_id: string; code: string; title: string; expected_unit: string } | null;
  linked_kpis: { requirement_id: string; code: string; title: string; expected_unit: string; frequency: string }[];
  units: ReportingRollupUnit[];
  periods: {
    key: string;
    reporting_year: number;
    reporting_period_label: string;
    total: number;
    units_reported: number;
    units_assigned: number;
  }[];
  total_target: number | null;
  total_actual: number;
  unit_mismatch: boolean;
}

export const {
  useGetReportingRollupQuery,
  useGetNationalPlansQuery,
  useGetNationalPlanDetailQuery,
  useCreateNationalPlanMutation,
  useUpdateNationalPlanMutation,
  useDeleteNationalPlanMutation,
  useInitiateNationalPlanMutation,
  useCloseNationalPlanMutation,
  useExtendNationalPlanMutation,
  useDuplicateNationalPlanMutation,
  useGetRegionalNationalPlansQuery,
  useGetNationalRequirementsQuery,
  useGetNationalRequirementByIdQuery,
  useCreateNationalRequirementMutation,
  useUpdateNationalRequirementMutation,
  useDeleteNationalRequirementMutation,
  useAssignRequirementToRegionsMutation,
  useGetNationalAssignmentsQuery,
  useUpdateNationalAssignmentMutation,
  useDeleteNationalAssignmentMutation,
  useTogglePeriodLockOverrideMutation,
  useGetNationalPublishedRecordsQuery,
  useGetNationalPublishedRecordByIdQuery,
  useRequestNationalClarificationMutation,
  useGetNationalDashboardSummaryQuery,
  useGetRegionalNationalDashboardQuery,
  useGetNationalUnitsCatalogQuery,
  useGetNationalCategoriesQuery,
  useCreateNationalCategoryMutation,
  useDeleteNationalCategoryMutation,
  useCreateNationalUnitMutation,
  useCreateNationalMeasurementCategoryMutation,
  useGetRegionalAssignedRequirementsQuery,
  useCreateRegionalPotentialMappingMutation,
  useConfirmRegionalMappingMutation,
  useDeleteRegionalMappingMutation,
  usePublishRegionalValidatedReportMutation,
  useGetRegionalPublicationHistoryQuery,
  useGetRegionNationalReportingConfigQuery,
  useUpdateRegionNationalReportingConfigMutation,
  useSubmitDirectFormReportMutation,
  useDelegateRegionalAssignmentMutation,
  useGetSubmissionVersionsQuery,
  useLazyGetSubmissionVersionsQuery,
  useGetPeriodConfigsQuery,
  useUpdatePeriodConfigsMutation,
} = nationalReportingApi;


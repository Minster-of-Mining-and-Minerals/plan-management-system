"use strict";

import { baseApi } from "../baseApi";
import type {
  ProductionItem,
  ProductionReportingFrequency,
  TargetPeriodNode,
  CompanyReportingPlan,
  CompanyProductionTarget,
  CompanyProductionAssignment,
  CompanyProductionReport,
  CompanyProductionTargetApprovalHistory,
  CompanyProductionReportingAssignment,
  ProductionDetailBundle,
  ProductionPerformance,
  CompanyProductionTargetAmendment,
  TargetAmendmentComparison,
  FederalProductionDashboard,
  CompanyProductionDashboard,
  TargetAlignedReportingHierarchyResponse,
  DailyReportingMatrixResponse,
} from "../types/production";

export const productionApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // ------------------------------------------------------------------
    // Production Items
    // ------------------------------------------------------------------
    getProductionItems: builder.query<
      ProductionItem[],
      { is_active?: boolean | string; category?: string; search?: string; license_id?: string } | void
    >({
      query: (params) => ({
        url: "/production/config/items",
        method: "GET",
        params: params || {},
      }),
      transformResponse: (response: { success: boolean; data: ProductionItem[] }) =>
        response.data,
      providesTags: (result) =>
        result
          ? [
              ...result.map(({ production_item_id }) => ({
                type: "ProductionItems" as const,
                id: production_item_id,
              })),
              { type: "ProductionItems", id: "LIST" },
            ]
          : [{ type: "ProductionItems", id: "LIST" }],
    }),

    getProductionItemById: builder.query<ProductionItem, string>({
      query: (id) => ({
        url: `/production/config/items/${id}`,
        method: "GET",
      }),
      transformResponse: (response: { success: boolean; data: ProductionItem }) =>
        response.data,
      providesTags: (result, error, id) => [{ type: "ProductionItems", id }],
    }),

    createProductionItem: builder.mutation<ProductionItem, Partial<ProductionItem> & { supported_units?: any[] }>({
      query: (body) => ({
        url: "/production/config/items",
        method: "POST",
        body,
      }),
      transformResponse: (response: { success: boolean; data: ProductionItem }) =>
        response.data,
      invalidatesTags: [{ type: "ProductionItems", id: "LIST" }, { type: "Minerals", id: "LIST" }],
    }),

    updateProductionItem: builder.mutation<
      ProductionItem,
      { id: string; data: Partial<ProductionItem> & { supported_units?: any[] } }
    >({
      query: ({ id, data }) => ({
        url: `/production/config/items/${id}`,
        method: "PUT",
        body: data,
      }),
      transformResponse: (response: { success: boolean; data: ProductionItem }) =>
        response.data,
      invalidatesTags: (result, error, { id }) => [
        { type: "ProductionItems", id },
        { type: "ProductionItems", id: "LIST" },
        { type: "Minerals", id: "LIST" },
      ],
    }),

    deleteProductionItem: builder.mutation<{ message: string }, string>({
      query: (id) => ({
        url: `/production/config/items/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: [{ type: "ProductionItems", id: "LIST" }],
    }),

    convertQuantity: builder.mutation<
      { convertedQuantity: number; conversionFactor: number },
      { quantity: number; fromUnitId: string; toUnitId: string; productionItemId: string }
    >({
      query: (body) => ({
        url: "/production/config/convert-quantity",
        method: "POST",
        body,
      }),
      transformResponse: (response: { success: boolean; data: { convertedQuantity: number; conversionFactor: number } }) =>
        response.data,
    }),

    // ------------------------------------------------------------------
    // Frequencies & Periods
    // ------------------------------------------------------------------
    getFrequencies: builder.query<ProductionReportingFrequency[], void>({
      query: () => ({
        url: "/production/config/frequencies",
        method: "GET",
      }),
      transformResponse: (response: { success: boolean; data: ProductionReportingFrequency[] }) =>
        response.data,
      providesTags: [{ type: "ProductionFrequencies", id: "LIST" }],
    }),

    createFrequency: builder.mutation<ProductionReportingFrequency, Partial<ProductionReportingFrequency>>({
      query: (body) => ({
        url: "/production/config/frequencies",
        method: "POST",
        body,
      }),
      transformResponse: (response: { success: boolean; data: ProductionReportingFrequency }) =>
        response.data,
      invalidatesTags: [
        { type: "ProductionFrequencies", id: "LIST" },
        { type: "CompanyProductionAssignments", id: "LIST" },
        { type: "ProductionDashboard", id: "FEDERAL" },
        { type: "ProductionDashboard", id: "COMPANY" },
        "CompanyProductionReports",
      ],
    }),

    updateFrequency: builder.mutation<
      ProductionReportingFrequency,
      { id: string; data: Partial<ProductionReportingFrequency> }
    >({
      query: ({ id, data }) => ({
        url: `/production/config/frequencies/${id}`,
        method: "PUT",
        body: data,
      }),
      transformResponse: (response: { success: boolean; data: ProductionReportingFrequency }) =>
        response.data,
      invalidatesTags: [
        { type: "ProductionFrequencies", id: "LIST" },
        { type: "CompanyProductionAssignments", id: "LIST" },
        { type: "ProductionDashboard", id: "FEDERAL" },
        { type: "ProductionDashboard", id: "COMPANY" },
        "CompanyProductionReports",
      ],
    }),

    getTargetPeriods: builder.query<
      TargetPeriodNode[],
      { year: number | string; allocationDepth?: string; startDate?: string; endDate?: string }
    >({
      query: (params) => ({
        url: "/production/config/target-periods",
        method: "GET",
        params,
      }),
      transformResponse: (response: { success: boolean; data: TargetPeriodNode[] }) =>
        response.data,
    }),

    // ------------------------------------------------------------------
    // Company Production Assignments & Targets
    // ------------------------------------------------------------------
    // ----------------------------------------------------
    // Annual Company Reporting Plans
    // ----------------------------------------------------
    getCompanyPlans: builder.query<
      CompanyReportingPlan[],
      { status?: string; is_active?: boolean | string } | void
    >({
      query: (params) => ({
        url: "/production/company/plans",
        method: "GET",
        params: params || {},
      }),
      transformResponse: (response: { success: boolean; data: CompanyReportingPlan[] }) =>
        response.data,
      providesTags: [{ type: "CompanyProductionAssignments", id: "PLANS" }],
    }),

    createCompanyPlan: builder.mutation<
      CompanyReportingPlan,
      Partial<CompanyReportingPlan>
    >({
      query: (body) => ({
        url: "/production/company/plans",
        method: "POST",
        body,
      }),
      transformResponse: (response: { success: boolean; data: CompanyReportingPlan }) =>
        response.data,
      invalidatesTags: [{ type: "CompanyProductionAssignments", id: "PLANS" }],
    }),

    updateCompanyPlan: builder.mutation<
      CompanyReportingPlan,
      { id: string; data: Partial<CompanyReportingPlan> }
    >({
      query: ({ id, data }) => ({
        url: `/production/company/plans/${id}`,
        method: "PUT",
        body: data,
      }),
      transformResponse: (response: { success: boolean; data: CompanyReportingPlan }) =>
        response.data,
      invalidatesTags: [
        { type: "CompanyProductionAssignments", id: "PLANS" },
        { type: "CompanyProductionAssignments", id: "LIST" },
      ],
    }),

    deleteCompanyPlan: builder.mutation<{ success: boolean }, string>({
      query: (id) => ({
        url: `/production/company/plans/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: [{ type: "CompanyProductionAssignments", id: "PLANS" }],
    }),

    duplicateCompanyPlan: builder.mutation<
      CompanyReportingPlan,
      { id: string; title?: string; start_date?: string; end_date?: string; duration_years?: number; calendar_system?: string; description?: string }
    >({
      query: ({ id, ...body }) => ({
        url: `/production/company/plans/${id}/duplicate`,
        method: "POST",
        body,
      }),
      transformResponse: (response: { success: boolean; data: CompanyReportingPlan }) =>
        response.data,
      invalidatesTags: [
        { type: "CompanyProductionAssignments", id: "PLANS" },
        { type: "CompanyProductionAssignments", id: "LIST" },
      ],
    }),

    initiateCompanyPlan: builder.mutation<CompanyReportingPlan, string>({
      query: (id) => ({
        url: `/production/company/plans/${id}/initiate`,
        method: "POST",
      }),
      transformResponse: (response: { success: boolean; data: CompanyReportingPlan }) =>
        response.data,
      invalidatesTags: [
        { type: "CompanyProductionAssignments", id: "PLANS" },
        { type: "CompanyProductionAssignments", id: "LIST" },
      ],
    }),

    closeCompanyPlan: builder.mutation<CompanyReportingPlan, string>({
      query: (id) => ({
        url: `/production/company/plans/${id}/close`,
        method: "POST",
      }),
      transformResponse: (response: { success: boolean; data: CompanyReportingPlan }) =>
        response.data,
      invalidatesTags: [
        { type: "CompanyProductionAssignments", id: "PLANS" },
        { type: "CompanyProductionAssignments", id: "LIST" },
      ],
    }),

    extendCompanyPlan: builder.mutation<
      CompanyReportingPlan,
      { id: string; extend_days?: number; extended_until?: string }
    >({
      query: ({ id, ...body }) => ({
        url: `/production/company/plans/${id}/extend`,
        method: "POST",
        body,
      }),
      transformResponse: (response: { success: boolean; data: CompanyReportingPlan }) =>
        response.data,
      invalidatesTags: [
        { type: "CompanyProductionAssignments", id: "PLANS" },
        { type: "CompanyProductionAssignments", id: "LIST" },
      ],
    }),

    getAssignments: builder.query<
      CompanyProductionAssignment[],
      { plan_id?: string; company_id?: string; license_id?: string; production_item_id?: string; is_active?: boolean | string } | void
    >({
      query: (params) => ({
        url: "/production/company/assignments",
        method: "GET",
        params: params || {},
      }),
      transformResponse: (response: { success: boolean; data: CompanyProductionAssignment[] }) =>
        response.data,
      providesTags: (result) =>
        result
          ? [
              ...result.map(({ assignment_id }) => ({
                type: "CompanyProductionAssignments" as const,
                id: assignment_id,
              })),
              { type: "CompanyProductionAssignments", id: "LIST" },
            ]
          : [{ type: "CompanyProductionAssignments", id: "LIST" }],
    }),

    getFavoriteAssignments: builder.query<string[], void>({
      query: () => ({
        url: "/production/company/assignments/favorites",
        method: "GET",
      }),
      transformResponse: (response: { success: boolean; data: string[] }) => response.data || [],
      providesTags: [{ type: "CompanyProductionAssignments", id: "FAVORITES" }],
    }),

    toggleFavoriteAssignment: builder.mutation<
      { assignment_id: string; is_favorite: boolean },
      string
    >({
      query: (id) => ({
        url: `/production/company/assignments/${id}/favorite`,
        method: "POST",
      }),
      transformResponse: (response: {
        success: boolean;
        data: { assignment_id: string; is_favorite: boolean };
      }) => response.data,
      invalidatesTags: [{ type: "CompanyProductionAssignments", id: "FAVORITES" }],
    }),

    getAssignmentById: builder.query<CompanyProductionAssignment, string>({
      query: (id) => ({
        url: `/production/company/assignments/${id}`,
        method: "GET",
      }),
      transformResponse: (response: { success: boolean; data: CompanyProductionAssignment }) =>
        response.data,
      providesTags: (result, error, id) => [{ type: "CompanyProductionAssignments", id }],
    }),

    createAssignment: builder.mutation<CompanyProductionAssignment, Partial<CompanyProductionAssignment>>({
      query: (body) => ({
        url: "/production/company/assignments",
        method: "POST",
        body,
      }),
      transformResponse: (response: { success: boolean; data: CompanyProductionAssignment }) =>
        response.data,
      invalidatesTags: [
        { type: "CompanyProductionAssignments", id: "LIST" },
        { type: "ProductionDashboard", id: "FEDERAL" },
        { type: "ProductionDashboard", id: "COMPANY" },
      ],
    }),

    updateAssignment: builder.mutation<
      CompanyProductionAssignment,
      { id: string; data: Partial<CompanyProductionAssignment> }
    >({
      query: ({ id, data }) => ({
        url: `/production/company/assignments/${id}`,
        method: "PUT",
        body: data,
      }),
      transformResponse: (response: { success: boolean; data: CompanyProductionAssignment }) =>
        response.data,
      invalidatesTags: (result, error, { id }) => [
        { type: "CompanyProductionAssignments", id },
        { type: "CompanyProductionAssignments", id: "LIST" },
        { type: "ProductionDashboard", id: "FEDERAL" },
        { type: "ProductionDashboard", id: "COMPANY" },
        { type: "CompanyProductionReports", id: `HIERARCHY_${id}` },
        "CompanyProductionReports",
      ],
    }),

    deleteAssignment: builder.mutation<
      { success: boolean; message: string; data?: { assignment_id: string; deleted: boolean } },
      string
    >({
      query: (id) => ({
        url: `/production/company/assignments/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: (_result, _error, id) => [
        { type: "CompanyProductionAssignments", id },
        { type: "CompanyProductionAssignments", id: "LIST" },
        { type: "ProductionDashboard", id: "FEDERAL" },
        { type: "ProductionDashboard", id: "COMPANY" },
      ],
    }),

    duplicateAssignmentNextYear: builder.mutation<
      CompanyProductionAssignment,
      { id: string; effective_from?: string; effective_to?: string | null; notes?: string | null }
    >({
      query: ({ id, ...body }) => ({
        url: `/production/company/assignments/${id}/duplicate-next-year`,
        method: "POST",
        body,
      }),
      transformResponse: (response: { success: boolean; data: CompanyProductionAssignment }) =>
        response.data,
      invalidatesTags: [
        { type: "CompanyProductionAssignments", id: "LIST" },
        { type: "ProductionDashboard", id: "FEDERAL" },
        { type: "ProductionDashboard", id: "COMPANY" },
      ],
    }),

    saveTargetHierarchy: builder.mutation<
      CompanyProductionTarget[],
      { id: string; targets: TargetPeriodNode[]; revision_reason?: string }
    >({
      query: ({ id, targets, revision_reason }) => ({
        url: `/production/company/assignments/${id}/targets`,
        method: "POST",
        body: { targets, revision_reason },
      }),
      transformResponse: (response: { success: boolean; data: CompanyProductionTarget[] }) =>
        response.data,
      invalidatesTags: (result, error, { id }) => [
        { type: "CompanyProductionTargets", id },
        { type: "CompanyProductionAssignments", id },
        { type: "ProductionDashboard", id: "FEDERAL" },
        { type: "ProductionDashboard", id: "COMPANY" },
      ],
    }),

    getTargetsByAssignment: builder.query<
      CompanyProductionTarget[],
      { id: string; version?: number | string }
    >({
      query: ({ id, version }) => ({
        url: `/production/company/assignments/${id}/targets`,
        method: "GET",
        params: version ? { version } : {},
      }),
      transformResponse: (response: { success: boolean; data: CompanyProductionTarget[] }) =>
        response.data,
      providesTags: (result, error, { id }) => [{ type: "CompanyProductionTargets", id }],
    }),

    getProductionDetail: builder.query<ProductionDetailBundle, string>({
      query: (id) => ({
        url: `/production/company/assignments/${id}/detail`,
        method: "GET",
      }),
      transformResponse: (response: { success: boolean; data: ProductionDetailBundle }) =>
        response.data,
      providesTags: (result, error, id) => [
        { type: "CompanyProductionAssignments", id },
        { type: "CompanyProductionTargets", id },
      ],
    }),

    saveTargetProposal: builder.mutation<
      any,
      {
        id: string;
        annual_target: number;
        period_type?: string;
        period_allocations: TargetPeriodNode[];
        submission_notes?: string;
        zero_target_justification?: string;
        zero_target_attachments?: any[];
        auto_submit?: boolean;
      }
    >({
      query: ({ id, ...body }) => ({
        url: `/production/company/assignments/${id}/propose-targets`,
        method: "POST",
        body,
      }),
      transformResponse: (response: { success: boolean; data: any }) => response.data,
      invalidatesTags: (result, error, { id }) => [
        { type: "CompanyProductionAssignments", id },
        { type: "CompanyProductionTargets", id },
        { type: "ProductionDashboard", id: "FEDERAL" },
        { type: "ProductionDashboard", id: "COMPANY" },
      ],
    }),

    submitTargetProposal: builder.mutation<
      any,
      { id: string; version_number?: number; submission_notes?: string }
    >({
      query: ({ id, ...body }) => ({
        url: `/production/company/assignments/${id}/submit-targets`,
        method: "POST",
        body,
      }),
      transformResponse: (response: { success: boolean; data: any }) => response.data,
      invalidatesTags: (result, error, { id }) => [
        { type: "CompanyProductionAssignments", id },
        { type: "CompanyProductionTargets", id },
        { type: "ProductionDashboard", id: "FEDERAL" },
        { type: "ProductionDashboard", id: "COMPANY" },
      ],
    }),

    reviewTargetProposal: builder.mutation<
      any,
      { id: string; version_number?: number; decision: string; review_comments?: string }
    >({
      query: ({ id, ...body }) => ({
        url: `/production/company/assignments/${id}/review-targets`,
        method: "POST",
        body,
      }),
      transformResponse: (response: { success: boolean; data: any }) => response.data,
      invalidatesTags: (result, error, { id }) => [
        { type: "CompanyProductionAssignments", id },
        { type: "CompanyProductionTargets", id },
        { type: "ProductionDashboard", id: "FEDERAL" },
        { type: "ProductionDashboard", id: "COMPANY" },
      ],
    }),

    getApprovalHistory: builder.query<
      CompanyProductionTargetApprovalHistory[],
      { id: string; version?: number | string }
    >({
      query: ({ id, version }) => ({
        url: `/production/company/assignments/${id}/approval-history`,
        method: "GET",
        params: version ? { version } : {},
      }),
      transformResponse: (response: {
        success: boolean;
        data: CompanyProductionTargetApprovalHistory[];
      }) => response.data,
      providesTags: (result, error, { id }) => [{ type: "CompanyProductionTargets", id }],
    }),

    // ------------------------------------------------------------------
    // Target Amendments Workflow
    // ------------------------------------------------------------------
    submitTargetAmendment: builder.mutation<
      TargetAmendmentComparison,
      {
        id: string;
        proposed_annual_target: number;
        period_allocations: TargetPeriodNode[];
        amendment_reason: string;
        effective_date?: string;
        submission_notes?: string;
      }
    >({
      query: ({ id, ...body }) => ({
        url: `/production/company/assignments/${id}/amendments`,
        method: "POST",
        body,
      }),
      transformResponse: (response: { success: boolean; data: TargetAmendmentComparison }) =>
        response.data,
      invalidatesTags: (result, error, { id }) => [
        { type: "CompanyProductionAssignments", id },
        { type: "CompanyProductionTargets", id },
        { type: "ProductionDashboard", id: "FEDERAL" },
        { type: "ProductionDashboard", id: "COMPANY" },
      ],
    }),

    getAmendmentComparison: builder.query<
      TargetAmendmentComparison,
      { id?: string; amendmentId?: string }
    >({
      query: ({ id, amendmentId }) => ({
        url: id
          ? `/production/company/assignments/${id}/amendments/comparison`
          : `/production/company/amendments/${amendmentId}/comparison`,
        method: "GET",
        params: amendmentId ? { amendment_id: amendmentId } : {},
      }),
      transformResponse: (response: { success: boolean; data: TargetAmendmentComparison }) =>
        response.data,
      providesTags: (result, error, arg) => [
        { type: "CompanyProductionTargets", id: arg.id || arg.amendmentId },
      ],
    }),

    listTargetAmendments: builder.query<
      CompanyProductionTargetAmendment[],
      { id?: string; company_id?: string; status?: string } | void
    >({
      query: (params) => ({
        url: params && params.id
          ? `/production/company/assignments/${params.id}/amendments`
          : "/production/company/amendments",
        method: "GET",
        params: params || {},
      }),
      transformResponse: (response: {
        success: boolean;
        data: CompanyProductionTargetAmendment[];
      }) => response.data,
      providesTags: ["CompanyProductionTargets"],
    }),

    reviewTargetAmendment: builder.mutation<
      TargetAmendmentComparison,
      {
        amendmentId: string;
        decision: "amendment_approved" | "amendment_rejected" | "amendment_revision_requested";
        review_comments?: string;
        effective_date?: string;
        assignmentId?: string;
      }
    >({
      query: ({ amendmentId, decision, review_comments, effective_date }) => ({
        url: `/production/company/amendments/${amendmentId}/review`,
        method: "POST",
        body: { decision, review_comments, effective_date },
      }),
      transformResponse: (response: { success: boolean; data: TargetAmendmentComparison }) =>
        response.data,
      invalidatesTags: (result, error, { assignmentId }) => [
        { type: "CompanyProductionAssignments", id: assignmentId || "LIST" },
        { type: "CompanyProductionTargets" },
        { type: "ProductionDashboard", id: "FEDERAL" },
        { type: "ProductionDashboard", id: "COMPANY" },
      ],
    }),

    reviseTargetAmendment: builder.mutation<
      TargetAmendmentComparison,
      {
        amendmentId: string;
        proposed_annual_target: number;
        period_allocations: TargetPeriodNode[];
        amendment_reason: string;
        effective_date?: string;
        submission_notes?: string;
        assignmentId?: string;
      }
    >({
      query: ({ amendmentId, ...body }) => ({
        url: `/production/company/amendments/${amendmentId}/revise`,
        method: "PUT",
        body,
      }),
      transformResponse: (response: { success: boolean; data: TargetAmendmentComparison }) =>
        response.data,
      invalidatesTags: (result, error, { assignmentId }) => [
        { type: "CompanyProductionAssignments", id: assignmentId || "LIST" },
        { type: "CompanyProductionTargets" },
        { type: "ProductionDashboard", id: "FEDERAL" },
        { type: "ProductionDashboard", id: "COMPANY" },
      ],
    }),

    getReportingResponsibilities: builder.query<CompanyProductionReportingAssignment[], string>({
      query: (id) => ({
        url: `/production/company/assignments/${id}/responsibilities`,
        method: "GET",
      }),
      transformResponse: (response: {
        success: boolean;
        data: CompanyProductionReportingAssignment[];
      }) => response.data,
      providesTags: (result, error, id) => [{ type: "CompanyProductionAssignments", id }],
    }),

    manageReportingResponsibilities: builder.mutation<
      CompanyProductionReportingAssignment[],
      { id: string; responsibilities: any[] }
    >({
      query: ({ id, responsibilities }) => ({
        url: `/production/company/assignments/${id}/responsibilities`,
        method: "POST",
        body: { responsibilities },
      }),
      transformResponse: (response: {
        success: boolean;
        data: CompanyProductionReportingAssignment[];
      }) => response.data,
      invalidatesTags: (result, error, { id }) => [{ type: "CompanyProductionAssignments", id }],
    }),

    // ------------------------------------------------------------------
    // Production Reports
    // ------------------------------------------------------------------
    getReports: builder.query<
      { reports: CompanyProductionReport[]; total: number; page: number; totalPages: number },
      {
        company_id?: string;
        production_item_id?: string;
        license_type_id?: string;
        assignment_id?: string;
        status?: string;
        start_date?: string;
        end_date?: string;
        page?: number;
        limit?: number;
      } | void
    >({
      query: (params) => ({
        url: "/production/company/reports",
        method: "GET",
        params: params || {},
      }),
      transformResponse: (response: {
        success: boolean;
        data: CompanyProductionReport[];
        pagination: { total: number; page: number; totalPages: number };
      }) => ({
        reports: response.data,
        total: response.pagination.total,
        page: response.pagination.page,
        totalPages: response.pagination.totalPages,
      }),
      providesTags: [{ type: "CompanyProductionReports", id: "LIST" }],
    }),

    getReportById: builder.query<CompanyProductionReport, string>({
      query: (id) => ({
        url: `/production/company/reports/${id}`,
        method: "GET",
      }),
      transformResponse: (response: { success: boolean; data: CompanyProductionReport }) =>
        response.data,
      providesTags: (result, error, id) => [{ type: "CompanyProductionReports", id }],
    }),

    submitReport: builder.mutation<CompanyProductionReport, Partial<CompanyProductionReport>>({
      query: (body) => ({
        url: "/production/company/reports",
        method: "POST",
        body,
      }),
      transformResponse: (response: { success: boolean; data: CompanyProductionReport }) =>
        response.data,
      invalidatesTags: (result, error, body) => [
        { type: "CompanyProductionReports", id: "LIST" },
        ...(body?.assignment_id
          ? [
              { type: "CompanyProductionReports" as const, id: `HIERARCHY_${body.assignment_id}` },
              { type: "CompanyProductionReports" as const, id: `DAILY_MATRIX_${body.assignment_id}` },
              { type: "CompanyProductionAssignments" as const, id: body.assignment_id },
            ]
          : []),
        { type: "CompanyProductionAssignments", id: "DETAIL" },
        { type: "ProductionDashboard", id: "FEDERAL" },
        { type: "ProductionDashboard", id: "COMPANY" },
      ],
    }),

    updateReport: builder.mutation<
      CompanyProductionReport,
      { id: string; data: Partial<CompanyProductionReport> }
    >({
      query: ({ id, data }) => ({
        url: `/production/company/reports/${id}`,
        method: "PUT",
        body: data,
      }),
      transformResponse: (response: { success: boolean; data: CompanyProductionReport }) =>
        response.data,
      invalidatesTags: (result, error, { id }) => [
        { type: "CompanyProductionReports", id },
        { type: "CompanyProductionReports", id: "LIST" },
        { type: "ProductionDashboard", id: "FEDERAL" },
        { type: "ProductionDashboard", id: "COMPANY" },
      ],
    }),

    unlockReport: builder.mutation<
      CompanyProductionReport,
      { id: string; reason?: string }
    >({
      query: ({ id, reason }) => ({
        url: `/production/company/reports/${id}/unlock`,
        method: "POST",
        body: { reason },
      }),
      transformResponse: (response: { success: boolean; data: CompanyProductionReport }) =>
        response.data,
      invalidatesTags: (result, error, { id }) => [
        { type: "CompanyProductionReports", id },
        { type: "CompanyProductionReports", id: "LIST" },
      ],
    }),

    getMonthlyReportOverview: builder.query<
      {
        rows: Array<{
          row_key: string;
          assignment_id: string;
          company_id: string;
          company_name: string;
          company_code: string;
          license_number: string;
          license_type_name: string;
          item_name: string;
          item_code: string;
          unit_symbol: string;
          period_label: string;
          period_start_date: string;
          period_end_date: string;
          target_quantity: number | null;
          actual_reported: number | null;
          variance: number | null;
          performance_percent: number | null;
          submission_status: string;
          is_locked: boolean;
          report_id: string | null;
          notes: string | null;
          evidence_attachments: any[];
        }>;
        summary: {
          total_rows: number;
          approved_count: number;
          submitted_count: number;
          rejected_count: number;
          not_reported_count: number;
          total_target: number;
          total_actual: number;
        };
      },
      Record<string, any> | void
    >({
      query: (params) => ({
        url: "/production/company/reports/monthly-overview",
        method: "GET",
        params: params || {},
      }),
      transformResponse: (response: { success: boolean; data: any }) => response.data,
      providesTags: [{ type: "CompanyProductionReports", id: "LIST" }],
    }),

    setCompanyZeroTargetPermission: builder.mutation<
      { company_id: string; name: string; allow_zero_production_target: boolean },
      { companyId: string; allow_zero_production_target: boolean }
    >({
      query: ({ companyId, allow_zero_production_target }) => ({
        url: `/production/company/companies/${companyId}/zero-target-permission`,
        method: "PATCH",
        body: { allow_zero_production_target },
      }),
      transformResponse: (response: { success: boolean; data: any }) => response.data,
      invalidatesTags: [
        { type: "CompanyProductionAssignments", id: "LIST" },
        { type: "CompanyProductionAssignments", id: "DETAIL" },
      ],
    }),

    reviewReport: builder.mutation<
      CompanyProductionReport,
      { id: string; action: "approved" | "rejected"; review_comments?: string }
    >({
      query: ({ id, action, review_comments }) => ({
        url: `/production/company/reports/${id}/review`,
        method: "POST",
        body: { action, review_comments },
      }),
      transformResponse: (response: { success: boolean; data: CompanyProductionReport }) =>
        response.data,
      invalidatesTags: (result, error, { id }) => [
        { type: "CompanyProductionReports", id },
        { type: "CompanyProductionReports", id: "LIST" },
        { type: "ProductionDashboard", id: "FEDERAL" },
        { type: "ProductionDashboard", id: "COMPANY" },
      ],
    }),

    // ------------------------------------------------------------------
    // Dashboards & Performance Engine
    // ------------------------------------------------------------------
    getProductionPerformance: builder.query<
      ProductionPerformance,
      {
        company_id?: string;
        production_item_id: string;
        start_date?: string;
        end_date?: string;
        period_type?: string;
        period_label?: string;
      }
    >({
      query: (params) => ({
        url: "/production/company/performance",
        method: "GET",
        params,
      }),
      transformResponse: (response: { success: boolean; data: ProductionPerformance }) =>
        response.data,
      providesTags: [{ type: "ProductionDashboard", id: "PERFORMANCE" }],
    }),

    getFederalProductionDashboard: builder.query<
      FederalProductionDashboard & { reporting_overview?: ReportingOverview },
      {
        plan_id?: string;
        company_id?: string;
        production_item_id?: string;
        license_type_id?: string;
        region?: string;
        period_start?: string;
        start_date?: string;
        end_date?: string;
        period_label?: string;
      } | void
    >({
      query: (params) => ({
        url: "/production/company/dashboard/federal",
        method: "GET",
        params: params || {},
      }),
      transformResponse: (response: {
        success: boolean;
        data: FederalProductionDashboard & { reporting_overview?: ReportingOverview };
      }) => response.data,
      providesTags: [{ type: "ProductionDashboard", id: "FEDERAL" }],
    }),

    getReportsMatrix: builder.query<
      ReportsMatrixResponse,
      {
        plan_id?: string;
        company_id?: string;
        license_type_id?: string;
        reporting_mode?: string;
        region?: string;
        users?: string;
        period_start?: string;
        status?: string;
        has_missed?: string | boolean;
        unit?: string;
        q?: string;
        page?: number;
        limit?: number;
      } | void
    >({
      query: (params) => ({
        url: "/production/company/reports/matrix",
        method: "GET",
        params: params || {},
      }),
      transformResponse: (response: { success: boolean; data: ReportsMatrixResponse }) =>
        response.data,
      providesTags: [
        { type: "CompanyProductionReports", id: "LIST" },
        { type: "ProductionDashboard", id: "FEDERAL" },
      ],
    }),

    getCompanyProductionDashboard: builder.query<
      CompanyProductionDashboard,
      { companyId: string; plan_id?: string; start_date?: string; end_date?: string; period_label?: string }
    >({
      query: ({ companyId, ...params }) => ({
        url: `/production/company/dashboard/company/${companyId}`,
        method: "GET",
        params,
      }),
      transformResponse: (response: { success: boolean; data: CompanyProductionDashboard }) =>
        response.data,
      providesTags: (result, error, { companyId }) => [
        { type: "ProductionDashboard", id: `COMPANY_${companyId}` },
        { type: "ProductionDashboard", id: "COMPANY" },
      ],
    }),

    getReportingHierarchy: builder.query<
      TargetAlignedReportingHierarchyResponse,
      { assignmentId: string; year?: number }
    >({
      query: ({ assignmentId, year }) => ({
        url: `/production/company/assignments/${assignmentId}/reporting-hierarchy`,
        method: "GET",
        params: year ? { year } : {},
      }),
      transformResponse: (response: {
        success: boolean;
        data: TargetAlignedReportingHierarchyResponse;
      }) => response.data,
      providesTags: (result, error, { assignmentId }) => [
        { type: "CompanyProductionReports", id: `HIERARCHY_${assignmentId}` },
        { type: "CompanyProductionAssignments", id: assignmentId },
      ],
    }),

    getPeriodOpenings: builder.query<PeriodOpening[], string>({
      query: (assignmentId) => ({
        url: `/production/company/assignments/${assignmentId}/period-openings`,
        method: "GET",
      }),
      transformResponse: (response: { success: boolean; data: PeriodOpening[] }) => response.data,
      providesTags: (result, error, assignmentId) => [
        { type: "CompanyProductionAssignments", id: `OPENINGS_${assignmentId}` },
      ],
    }),

    openReportingPeriod: builder.mutation<
      PeriodOpening,
      { assignmentId: string; period_start_date: string; period_end_date?: string; period_label?: string; open_until: string; reason: string }
    >({
      query: ({ assignmentId, ...body }) => ({
        url: `/production/company/assignments/${assignmentId}/period-openings`,
        method: "POST",
        body,
      }),
      invalidatesTags: (result, error, { assignmentId }) => [
        { type: "CompanyProductionAssignments", id: `OPENINGS_${assignmentId}` },
        { type: "CompanyProductionReports", id: `HIERARCHY_${assignmentId}` },
      ],
    }),

    closeReportingPeriodOpening: builder.mutation<PeriodOpening, { assignmentId: string; openingId: string }>({
      query: ({ assignmentId, openingId }) => ({
        url: `/production/company/assignments/${assignmentId}/period-openings/${openingId}`,
        method: "DELETE",
      }),
      invalidatesTags: (result, error, { assignmentId }) => [
        { type: "CompanyProductionAssignments", id: `OPENINGS_${assignmentId}` },
        { type: "CompanyProductionReports", id: `HIERARCHY_${assignmentId}` },
      ],
    }),

    getDailyReportingMatrix: builder.query<
      DailyReportingMatrixResponse,
      { assignmentId: string; month: string }
    >({
      query: ({ assignmentId, month }) => ({
        url: `/production/company/assignments/${assignmentId}/daily-matrix`,
        method: "GET",
        params: { month },
      }),
      transformResponse: (response: {
        success: boolean;
        data: DailyReportingMatrixResponse;
      }) => response.data,
      providesTags: (result, error, { assignmentId, month }) => [
        { type: "CompanyProductionReports", id: `MATRIX_${assignmentId}_${month}` },
      ],
    }),

    getMeasurementUnits: builder.query<
      any[],
      { is_active?: boolean; operation?: "gcl_operation" | "gold_operation" | "production" } | void
    >({
      query: (params) => ({
        url: "/gold/units",
        method: "GET",
        params: params || undefined,
      }),
      transformResponse: (response: { success: boolean; data: any[] }) => response.data,
    }),
  }),
});

export type PeriodCellStatus =
  | "exploration_sent"
  | "exploration_missing"
  | "no_target"
  | "approved"
  | "waiting_review"
  | "rejected"
  | "reopened"
  | "open"
  | "not_reported"
  | "not_due";

export interface ReportingOverviewPeriod {
  label: string;
  full_label: string;
  start_date: string;
  end_date: string;
  state: "closed" | "open" | "not_due";
}

export interface ReportingOverview {
  plan: {
    plan_id: string;
    title: string;
    calendar_system: string;
    start_date: string;
    end_date: string;
  } | null;
  periods: ReportingOverviewPeriod[];
  selected_period_start: string | null;
  accounts: {
    companies_total: number;
    with_users: number;
    without_users: number;
    not_assigned?: number;
  };
  month: {
    production_assignments: number;
    reported: number;
    approved: number;
    waiting_review: number;
    rejected: number;
    not_reported: number;
    reopened: number;
    open: number;
    no_target: number;
    exploration_licenses: number;
    exploration_sent: number;
    exploration_missing: number;
  };
  month_by_company?: {
    total_assigned_companies: number;
    reported: number;
    partially_reported: number;
    not_reported: number;
    not_assigned: number;
  };
  unassigned_companies?: Array<{
    company_id: string;
    company_name: string;
    has_user: boolean;
  }>;
  by_month: Array<{
    period_start: string;
    label: string;
    due: number;
    reported: number;
    approved: number;
  }>;
  totals_by_unit: Array<{
    unit: string;
    target_to_date: number;
    approved_to_date: number;
    pace_percent: number | null;
    assignments: number;
  }>;
  status_grid: Array<{
    assignment_id: string | null;
    company_id: string;
    company_name: string;
    license_id: string | null;
    license_number: string;
    license_type: string;
    reporting_mode: "production" | "document_only";
    item_name: string;
    unit: string;
    has_user: boolean;
    company_month_status?: "reported" | "partially_reported" | "not_reported";
    cells: Array<{ period_start: string; status: PeriodCellStatus }>;
  }>;
}

export interface ReportsMatrixCell {
  period_start: string;
  period_end: string;
  period_label: string;
  short_label: string;
  status: PeriodCellStatus;
  report_id: string | null;
  document_report_id: string | null;
  document_title: string | null;
  document_date: string | null;
  target: number | null;
  approved_quantity: number | null;
  reported_quantity: number | null;
  window_state: "closed" | "open" | "reopened" | "not_due";
  days_left: number | null;
  open_until: string | null;
}

export interface ReportsMatrixRow {
  assignment_id: string | null;
  company_id: string;
  company_name: string;
  license_id: string | null;
  license_number: string;
  license_type_id: string | null;
  license_type: string;
  reporting_mode: "production" | "document_only";
  region: string;
  item_name: string;
  unit: string;
  user_count: number;
  has_user: boolean;
  annual_target: number | null;
  target_to_date: number | null;
  approved_to_date: number | null;
  pace_percent: number | null;
  cells: ReportsMatrixCell[];
}

export interface ReportsMatrixResponse {
  plan: ReportingOverview["plan"];
  periods: ReportingOverviewPeriod[];
  selected_period_start: string | null;
  summary: {
    rows: number;
    with_users: number;
    without_users: number;
    has_missed: number;
    by_status: Record<string, number>;
  };
  rows: ReportsMatrixRow[];
  page: number;
  limit: number;
  total: number;
}

export interface PeriodOpening {
  opening_id: string;
  assignment_id: string;
  period_start_date: string;
  period_end_date: string;
  period_label?: string | null;
  open_until: string;
  reason: string;
  revoked_at?: string | null;
  is_active?: boolean;
  created_at?: string;
  openedByUser?: { user_id: string; full_name: string; email: string } | null;
  revokedByUser?: { user_id: string; full_name: string; email: string } | null;
}

export const {
  useGetPeriodOpeningsQuery,
  useOpenReportingPeriodMutation,
  useCloseReportingPeriodOpeningMutation,
  useGetProductionItemsQuery,
  useGetProductionItemByIdQuery,
  useCreateProductionItemMutation,
  useUpdateProductionItemMutation,
  useDeleteProductionItemMutation,
  useConvertQuantityMutation,
  useGetFrequenciesQuery,
  useCreateFrequencyMutation,
  useUpdateFrequencyMutation,
  useGetTargetPeriodsQuery,
  useGetCompanyPlansQuery,
  useCreateCompanyPlanMutation,
  useUpdateCompanyPlanMutation,
  useDeleteCompanyPlanMutation,
  useDuplicateCompanyPlanMutation,
  useInitiateCompanyPlanMutation,
  useCloseCompanyPlanMutation,
  useExtendCompanyPlanMutation,
  useGetAssignmentsQuery,
  useGetFavoriteAssignmentsQuery,
  useToggleFavoriteAssignmentMutation,
  useGetAssignmentByIdQuery,
  useCreateAssignmentMutation,
  useUpdateAssignmentMutation,
  useDeleteAssignmentMutation,
  useDuplicateAssignmentNextYearMutation,
  useSaveTargetHierarchyMutation,
  useGetTargetsByAssignmentQuery,
  useGetProductionDetailQuery,
  useSaveTargetProposalMutation,
  useSubmitTargetProposalMutation,
  useReviewTargetProposalMutation,
  useGetApprovalHistoryQuery,
  useSubmitTargetAmendmentMutation,
  useGetAmendmentComparisonQuery,
  useListTargetAmendmentsQuery,
  useReviewTargetAmendmentMutation,
  useReviseTargetAmendmentMutation,
  useGetReportingResponsibilitiesQuery,
  useManageReportingResponsibilitiesMutation,
  useGetReportsQuery,
  useGetReportByIdQuery,
  useLazyGetReportByIdQuery,
  useSubmitReportMutation,
  useUpdateReportMutation,
  useUnlockReportMutation,
  useReviewReportMutation,
  useGetMonthlyReportOverviewQuery,
  useGetReportsMatrixQuery,
  useSetCompanyZeroTargetPermissionMutation,
  useGetProductionPerformanceQuery,
  useGetFederalProductionDashboardQuery,
  useGetCompanyProductionDashboardQuery,
  useGetReportingHierarchyQuery,
  useGetDailyReportingMatrixQuery,
  useGetMeasurementUnitsQuery,
} = productionApi;

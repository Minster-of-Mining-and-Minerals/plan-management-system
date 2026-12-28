import { baseApi } from "../baseApi";
import type {
  GoldMeasurementUnit,
  AsmMiner,
  AsmSearchCandidatesResponse,
  GoldPurchase,
  GoldDailyReportResponse,
  GoldDailyReportRecord,
  PurchasingCenterDashboardData,
  FederalOversightDashboardData,
  GoldMarketBenchmarksData,
  GoldParametersSettingsData,
  UpdateGoldParametersSettingsPayload,
  CreateGoldPurchasePayload,
  RegisterAsmMinerPayload,
  CreateMeasurementUnitPayload,
  UnitCategory,
  CreateUnitCategoryPayload,
  OperationScope,
  GoldPriceConfiguration,
  CreateGoldPricePayload,
} from "../types/gold";

export interface CompanyVarianceSummaryItem {
  company_id: string | null;
  company_name: string;
  company_code: string;
  target_quantity: number;
  reported_production_qty: number;
  sold_to_center_qty: number;
  purchase_count: number;
  total_amount: number;
  report_count: number;
  approved_report_count: number;
  production_variance_qty: number;
  production_variance_percent: number;
  variance_status:
    | "matched"
    | "surplus_reported"
    | "oversold_vs_reported"
    | "no_production_report"
    | "no_center_sale";
}

export interface CompanyProductionReportDetailItem {
  report_id: string;
  company_id: string;
  company_name: string;
  company_code: string;
  license_number: string;
  license_name: string;
  production_item_name: string;
  production_item_code: string;
  report_date: string;
  period_label: string;
  reporting_frequency: string;
  quantity_reported: number;
  reported_unit_symbol: string;
  normalized_quantity: number;
  target_quantity: number | null;
  status: string;
  submitted_by_name: string;
  reviewed_by_name: string | null;
  notes: string | null;
}

export interface FederalCenterTransactionItem {
  purchase_id: string;
  business_date: string;
  seller_type: "company" | "asm" | string;
  seller_name: string;
  seller_identifier: string;
  quantity: number;
  unit_code: string;
  quantity_in_canonical_unit: number;
  unit_price: number;
  total_amount: number;
  gold_type: string | null;
  karat: string | null;
  status: string;
  recorded_by: string;
  created_at: string;
}

export interface FederalCenterReportAnalytics {
  center: {
    purchasing_center_id: string;
    name: string;
    code: string;
    description?: string | null;
    is_active: boolean;
  };
  business_date: string;
  date_from: string;
  date_to: string;
  report_status: string;
  submitted_at: string | null;
  submitted_by: { user_id: string; full_name: string; email?: string } | null;
  submission_notes: string | null;
  summary: {
    total_purchases: number;
    total_canonical_quantity: number;
    total_amount: number;
    company_purchases_count: number;
    company_purchased_qty: number;
    asm_purchases_count: number;
    asm_purchased_qty: number;
    companies_count: number;
    total_reported_production_qty: number;
    net_production_variance_qty: number;
    net_production_variance_percent: number;
  };
  company_variance_summary: CompanyVarianceSummaryItem[];
  company_production_reports: CompanyProductionReportDetailItem[];
  transactions: FederalCenterTransactionItem[];
}

export const goldApi = baseApi.injectEndpoints({
  overrideExisting: true,
  endpoints: (builder) => ({
    // ----------------------------------------------------
    // Unit Categories & Measurement Units
    // ----------------------------------------------------
    getUnitCategories: builder.query<UnitCategory[], { is_active?: boolean; operation?: OperationScope } | void>({
      query: (params) => ({
        url: "/gold/units/categories",
        params: params || undefined,
      }),
      transformResponse: (res: { data: UnitCategory[] }) => res.data,
      providesTags: [{ type: "GoldUnits", id: "CATEGORIES" }],
    }),

    createUnitCategory: builder.mutation<UnitCategory, CreateUnitCategoryPayload>({
      query: (body) => ({
        url: "/gold/units/categories",
        method: "POST",
        body,
      }),
      transformResponse: (res: { data: UnitCategory }) => res.data,
      invalidatesTags: [
        { type: "GoldUnits", id: "CATEGORIES" },
        { type: "GoldUnits", id: "LIST" },
      ],
    }),

    updateUnitCategory: builder.mutation<
      UnitCategory,
      {
        id: string;
        data: Partial<{
          name: string;
          description: string;
          assigned_operations: OperationScope[];
          is_active: boolean;
        }>;
      }
    >({
      query: ({ id, data }) => ({
        url: `/gold/units/categories/${id}`,
        method: "PUT",
        body: data,
      }),
      transformResponse: (res: { data: UnitCategory }) => res.data,
      invalidatesTags: [
        { type: "GoldUnits", id: "CATEGORIES" },
        { type: "GoldUnits", id: "LIST" },
      ],
    }),

    getGoldUnits: builder.query<
      GoldMeasurementUnit[],
      {
        is_active?: boolean;
        search?: string;
        unit_category_id?: string;
        category_code?: string;
        operation?: OperationScope;
      } | void
    >({
      query: (params) => ({
        url: "/gold/units",
        params: params || undefined,
      }),
      transformResponse: (res: { data: GoldMeasurementUnit[] }) => res.data,
      providesTags: (result) =>
        result
          ? [
              ...result.map(({ unit_id }) => ({ type: "GoldUnits" as const, id: unit_id })),
              { type: "GoldUnits", id: "LIST" },
            ]
          : [{ type: "GoldUnits", id: "LIST" }],
    }),

    getGoldUnitById: builder.query<GoldMeasurementUnit, string>({
      query: (id) => `/gold/units/${id}`,
      transformResponse: (res: { data: GoldMeasurementUnit }) => res.data,
      providesTags: (_res, _err, id) => [{ type: "GoldUnits", id }],
    }),

    createGoldUnit: builder.mutation<GoldMeasurementUnit, CreateMeasurementUnitPayload>({
      query: (body) => ({
        url: "/gold/units",
        method: "POST",
        body,
      }),
      transformResponse: (res: { data: GoldMeasurementUnit }) => res.data,
      invalidatesTags: [{ type: "GoldUnits", id: "LIST" }],
    }),

    updateGoldUnit: builder.mutation<GoldMeasurementUnit, { id: string; data: Partial<CreateMeasurementUnitPayload> }>({
      query: ({ id, data }) => ({
        url: `/gold/units/${id}`,
        method: "PUT",
        body: data,
      }),
      transformResponse: (res: { data: GoldMeasurementUnit }) => res.data,
      invalidatesTags: (_res, _err, { id }) => [
        { type: "GoldUnits", id },
        { type: "GoldUnits", id: "LIST" },
      ],
    }),

    toggleGoldUnitStatus: builder.mutation<GoldMeasurementUnit, { id: string; is_active: boolean }>({
      query: ({ id, is_active }) => ({
        url: `/gold/units/${id}/status`,
        method: "PATCH",
        body: { is_active },
      }),
      transformResponse: (res: { data: GoldMeasurementUnit }) => res.data,
      invalidatesTags: (_res, _err, { id }) => [
        { type: "GoldUnits", id },
        { type: "GoldUnits", id: "LIST" },
      ],
    }),

    // ----------------------------------------------------
    // Gold Price Configurations
    // ----------------------------------------------------
    getGoldPrices: builder.query<
      GoldPriceConfiguration[],
      { is_active?: boolean; gold_type?: string; karat?: string; search?: string } | void
    >({
      query: (params) => ({
        url: "/gold/prices",
        params: params || undefined,
      }),
      transformResponse: (res: { data: GoldPriceConfiguration[] }) => res.data,
      providesTags: (result) =>
        result
          ? [
              ...result.map(({ price_config_id }) => ({ type: "GoldPrices" as const, id: price_config_id })),
              { type: "GoldPrices", id: "LIST" },
            ]
          : [{ type: "GoldPrices", id: "LIST" }],
    }),

    getActiveGoldPrice: builder.query<
      GoldPriceConfiguration | null,
      { karat?: string; gold_type?: string; quality_grade?: string; measurement_unit_id?: string }
    >({
      query: (params) => ({
        url: "/gold/prices/active",
        params,
      }),
      transformResponse: (res: { data: GoldPriceConfiguration | null }) => res.data,
      providesTags: [{ type: "GoldPrices", id: "ACTIVE" }],
    }),

    createGoldPrice: builder.mutation<GoldPriceConfiguration, CreateGoldPricePayload>({
      query: (body) => ({
        url: "/gold/prices",
        method: "POST",
        body,
      }),
      transformResponse: (res: { data: GoldPriceConfiguration }) => res.data,
      invalidatesTags: [
        { type: "GoldPrices", id: "LIST" },
        { type: "GoldPrices", id: "ACTIVE" },
      ],
    }),

    updateGoldPrice: builder.mutation<
      GoldPriceConfiguration,
      { id: string; data: Partial<CreateGoldPricePayload> }
    >({
      query: ({ id, data }) => ({
        url: `/gold/prices/${id}`,
        method: "PUT",
        body: data,
      }),
      transformResponse: (res: { data: GoldPriceConfiguration }) => res.data,
      invalidatesTags: (_res, _err, { id }) => [
        { type: "GoldPrices", id },
        { type: "GoldPrices", id: "LIST" },
        { type: "GoldPrices", id: "ACTIVE" },
      ],
    }),

    deleteGoldPrice: builder.mutation<{ message: string }, string>({
      query: (id) => ({
        url: `/gold/prices/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: [
        { type: "GoldPrices", id: "LIST" },
        { type: "GoldPrices", id: "ACTIVE" },
      ],
    }),

    // ----------------------------------------------------
    // ASM Miners Registry
    // ----------------------------------------------------
    searchAsmCandidates: builder.query<
      AsmSearchCandidatesResponse,
      {
        national_id_number?: string;
        mining_license_number?: string;
        phone_number?: string;
        full_name?: string;
        search?: string;
      }
    >({
      query: (params) => ({
        url: "/gold/asm/search-candidates",
        params,
      }),
      transformResponse: (res: { data: AsmSearchCandidatesResponse }) => res.data,
      providesTags: [{ type: "AsmMiners", id: "SEARCH" }],
    }),

    getAsmMiners: builder.query<
      { items: AsmMiner[]; pagination: { total: number; page: number; limit: number; total_pages: number } },
      {
        search?: string;
        is_active?: boolean;
        region?: string;
        page?: number;
        limit?: number;
      } | void
    >({
      query: (params) => ({
        url: "/gold/asm",
        params: params || undefined,
      }),
      transformResponse: (res: {
        data: AsmMiner[];
        pagination: { total: number; page: number; limit: number; total_pages: number };
      }) => ({
        items: res.data,
        pagination: res.pagination,
      }),
      providesTags: (result) =>
        result
          ? [
              ...result.items.map(({ asm_id }) => ({ type: "AsmMiners" as const, id: asm_id })),
              { type: "AsmMiners", id: "LIST" },
            ]
          : [{ type: "AsmMiners", id: "LIST" }],
    }),

    getAsmMinerById: builder.query<AsmMiner, string>({
      query: (id) => `/gold/asm/${id}`,
      transformResponse: (res: { data: AsmMiner }) => res.data,
      providesTags: (_res, _err, id) => [{ type: "AsmMiners", id }],
    }),

    registerAsmMiner: builder.mutation<AsmMiner, RegisterAsmMinerPayload>({
      query: (body) => ({
        url: "/gold/asm",
        method: "POST",
        body,
      }),
      transformResponse: (res: { data: AsmMiner }) => res.data,
      invalidatesTags: [
        { type: "AsmMiners", id: "LIST" },
        { type: "AsmMiners", id: "SEARCH" },
      ],
    }),

    updateAsmMiner: builder.mutation<AsmMiner, { id: string; data: Partial<RegisterAsmMinerPayload> }>({
      query: ({ id, data }) => ({
        url: `/gold/asm/${id}`,
        method: "PUT",
        body: data,
      }),
      transformResponse: (res: { data: AsmMiner }) => res.data,
      invalidatesTags: (_res, _err, { id }) => [
        { type: "AsmMiners", id },
        { type: "AsmMiners", id: "LIST" },
        { type: "AsmMiners", id: "SEARCH" },
      ],
    }),

    toggleAsmMinerStatus: builder.mutation<AsmMiner, { id: string; is_active: boolean }>({
      query: ({ id, is_active }) => ({
        url: `/gold/asm/${id}/status`,
        method: "PATCH",
        body: { is_active },
      }),
      transformResponse: (res: { data: AsmMiner }) => res.data,
      invalidatesTags: (_res, _err, { id }) => [
        { type: "AsmMiners", id },
        { type: "AsmMiners", id: "LIST" },
      ],
    }),

    // ----------------------------------------------------
    // Gold Purchases
    // ----------------------------------------------------
    getGoldPurchases: builder.query<
      { items: GoldPurchase[]; pagination: { total: number; page: number; limit: number; total_pages: number } },
      {
        purchasing_center_id?: string;
        seller_type?: string;
        company_id?: string;
        asm_id?: string;
        business_date?: string;
        date_from?: string;
        date_to?: string;
        status?: string;
        search?: string;
        page?: number;
        limit?: number;
      } | void
    >({
      query: (params) => ({
        url: "/gold/purchases",
        params: params || undefined,
      }),
      transformResponse: (res: {
        data: GoldPurchase[];
        pagination: { total: number; page: number; limit: number; total_pages: number };
      }) => ({
        items: res.data,
        pagination: res.pagination,
      }),
      providesTags: (result) =>
        result
          ? [
              ...result.items.map(({ purchase_id }) => ({ type: "GoldPurchases" as const, id: purchase_id })),
              { type: "GoldPurchases", id: "LIST" },
            ]
          : [{ type: "GoldPurchases", id: "LIST" }],
    }),

    getGoldPurchaseById: builder.query<GoldPurchase, string>({
      query: (id) => `/gold/purchases/${id}`,
      transformResponse: (res: { data: GoldPurchase }) => res.data,
      providesTags: (_res, _err, id) => [{ type: "GoldPurchases", id }],
    }),

    recordGoldPurchase: builder.mutation<GoldPurchase, CreateGoldPurchasePayload>({
      query: (body) => ({
        url: "/gold/purchases",
        method: "POST",
        body,
      }),
      transformResponse: (res: { data: GoldPurchase }) => res.data,
      invalidatesTags: [
        { type: "GoldPurchases", id: "LIST" },
        { type: "GoldReports", id: "DAILY" },
        { type: "GoldReports", id: "LIST" },
        { type: "GoldOversight", id: "DASHBOARD" },
        { type: "PurchasingCenterDashboard", id: "CURRENT" },
      ],
    }),

    cancelGoldPurchase: builder.mutation<GoldPurchase, { id: string; reason: string }>({
      query: ({ id, reason }) => ({
        url: `/gold/purchases/${id}/cancel`,
        method: "POST",
        body: { reason },
      }),
      transformResponse: (res: { data: GoldPurchase }) => res.data,
      invalidatesTags: (_res, _err, { id }) => [
        { type: "GoldPurchases", id },
        { type: "GoldPurchases", id: "LIST" },
        { type: "GoldReports", id: "DAILY" },
        { type: "GoldReports", id: "LIST" },
        { type: "GoldOversight", id: "DASHBOARD" },
        { type: "PurchasingCenterDashboard", id: "CURRENT" },
      ],
    }),

    deleteGoldPurchase: builder.mutation<
      { purchase_id: string; purchase_reference: string },
      string
    >({
      query: (id) => ({
        url: `/gold/purchases/${id}`,
        method: "DELETE",
      }),
      transformResponse: (res: { data: { purchase_id: string; purchase_reference: string } }) => res.data,
      invalidatesTags: (_res, _err, id) => [
        { type: "GoldPurchases", id },
        { type: "GoldPurchases", id: "LIST" },
        { type: "GoldReports", id: "DAILY" },
        { type: "GoldReports", id: "LIST" },
        { type: "GoldOversight", id: "DASHBOARD" },
        { type: "PurchasingCenterDashboard", id: "CURRENT" },
      ],
    }),

    // ----------------------------------------------------
    // Daily Reports
    // ----------------------------------------------------
    getGoldDailyReport: builder.query<
      GoldDailyReportResponse,
      { purchasing_center_id?: string; business_date?: string }
    >({
      query: (params) => ({
        url: "/gold/reports/daily",
        params,
      }),
      transformResponse: (res: { data: GoldDailyReportResponse }) => res.data,
      providesTags: (_res, _err, arg) => [
        { type: "GoldReports", id: `${arg.purchasing_center_id || "CURRENT"}_${arg.business_date || "TODAY"}` },
        { type: "GoldReports", id: "DAILY" },
      ],
    }),

    submitGoldDailyReport: builder.mutation<
      GoldDailyReportResponse,
      { purchasing_center_id?: string; business_date: string; notes?: string }
    >({
      query: (body) => ({
        url: "/gold/reports/submit",
        method: "POST",
        body,
      }),
      transformResponse: (res: { data: GoldDailyReportResponse }) => res.data,
      invalidatesTags: [
        { type: "GoldReports", id: "DAILY" },
        { type: "GoldReports", id: "LIST" },
        { type: "GoldOversight", id: "DASHBOARD" },
        { type: "PurchasingCenterDashboard", id: "CURRENT" },
      ],
    }),

    getGoldHistoricalReports: builder.query<
      { items: GoldDailyReportRecord[]; pagination: { total: number; page: number; limit: number; total_pages: number } },
      {
        purchasing_center_id?: string;
        date_from?: string;
        date_to?: string;
        status?: string;
        page?: number;
        limit?: number;
      } | void
    >({
      query: (params) => ({
        url: "/gold/reports",
        params: params || undefined,
      }),
      transformResponse: (res: {
        data: GoldDailyReportRecord[];
        pagination: { total: number; page: number; limit: number; total_pages: number };
      }) => ({
        items: res.data,
        pagination: res.pagination,
      }),
      providesTags: (result) =>
        result
          ? [
              ...result.items.map(({ report_id }) => ({ type: "GoldReports" as const, id: report_id })),
              { type: "GoldReports", id: "LIST" },
            ]
          : [{ type: "GoldReports", id: "LIST" }],
    }),

    getFederalCenterReportAnalytics: builder.query<
      FederalCenterReportAnalytics,
      { purchasing_center_id: string; business_date?: string; date_from?: string; date_to?: string }
    >({
      query: (params) => ({
        url: "/gold/oversight/center-report-analytics",
        params,
      }),
      transformResponse: (res: { data: FederalCenterReportAnalytics }) => res.data,
      providesTags: (_res, _err, arg) => [
        { type: "GoldOversight", id: `CENTER_${arg.purchasing_center_id}` },
      ],
    }),

    // ----------------------------------------------------
    // Dashboards & Oversight
    // ----------------------------------------------------
    getGoldCenterDashboard: builder.query<
      PurchasingCenterDashboardData,
      { purchasing_center_id?: string; date_from?: string; date_to?: string; time_range?: string } | void
    >({
      query: (params) => ({
        url: "/gold/dashboard",
        params: params || undefined,
      }),
      transformResponse: (res: { data: PurchasingCenterDashboardData }) => res.data,
      providesTags: (_res, _err, arg) => [
        { type: "PurchasingCenterDashboard", id: arg?.purchasing_center_id || "CURRENT" },
      ],
    }),

    getFederalGoldOversight: builder.query<
      FederalOversightDashboardData,
      { business_date?: string; date_from?: string; date_to?: string; purchasing_center_id?: string; region_id?: string } | void
    >({
      query: (params) => ({
        url: "/gold/oversight-dashboard",
        params: params || undefined,
      }),
      transformResponse: (res: { data: FederalOversightDashboardData }) => res.data,
      providesTags: [{ type: "GoldOversight", id: "DASHBOARD" }],
    }),

    getGoldMarketBenchmarks: builder.query<GoldMarketBenchmarksData, void>({
      query: () => ({
        url: "/gold/market-benchmarks",
      }),
      transformResponse: (res: { data: GoldMarketBenchmarksData }) => res.data,
      providesTags: [{ type: "GoldOversight", id: "MARKET_BENCHMARKS" }],
    }),

    getGoldParameterSettings: builder.query<GoldParametersSettingsData, void>({
      query: () => ({
        url: "/gold/parameters/settings",
      }),
      transformResponse: (res: { data: GoldParametersSettingsData }) => res.data,
      providesTags: [{ type: "GoldPrices", id: "PARAMETERS" }],
    }),

    updateGoldParameterSettings: builder.mutation<GoldParametersSettingsData, UpdateGoldParametersSettingsPayload>({
      query: (body) => ({
        url: "/gold/parameters/settings",
        method: "PUT",
        body,
      }),
      transformResponse: (res: { data: GoldParametersSettingsData }) => res.data,
      invalidatesTags: [
        { type: "GoldPrices", id: "PARAMETERS" },
        { type: "GoldPrices", id: "ACTIVE" },
      ],
    }),
  }),
});

export const {
  useGetUnitCategoriesQuery,
  useCreateUnitCategoryMutation,
  useUpdateUnitCategoryMutation,
  useGetGoldUnitsQuery,
  useGetGoldUnitByIdQuery,
  useCreateGoldUnitMutation,
  useUpdateGoldUnitMutation,
  useToggleGoldUnitStatusMutation,
  useSearchAsmCandidatesQuery,
  useLazySearchAsmCandidatesQuery,
  useGetAsmMinersQuery,
  useGetAsmMinerByIdQuery,
  useRegisterAsmMinerMutation,
  useUpdateAsmMinerMutation,
  useToggleAsmMinerStatusMutation,
  useGetGoldPurchasesQuery,
  useGetGoldPurchaseByIdQuery,
  useRecordGoldPurchaseMutation,
  useCancelGoldPurchaseMutation,
  useDeleteGoldPurchaseMutation,
  useGetGoldDailyReportQuery,
  useSubmitGoldDailyReportMutation,
  useGetGoldHistoricalReportsQuery,
  useGetGoldCenterDashboardQuery,
  useGetFederalGoldOversightQuery,
  useGetFederalCenterReportAnalyticsQuery,
  useGetGoldMarketBenchmarksQuery,
  useGetGoldParameterSettingsQuery,
  useUpdateGoldParameterSettingsMutation,
  useGetGoldPricesQuery,
  useGetActiveGoldPriceQuery,
  useLazyGetActiveGoldPriceQuery,
  useCreateGoldPriceMutation,
  useUpdateGoldPriceMutation,
  useDeleteGoldPriceMutation,
} = goldApi;

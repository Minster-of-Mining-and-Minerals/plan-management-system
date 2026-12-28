import { baseApi } from "../baseApi";

export interface GclProducer {
  producer_id: string;
  name: string;
  code: string;
  email?: string | null;
  phone_number?: string | null;
  address?: string | null;
  region_id?: string | null;
  location_details?: string | null;
  description?: string | null;
  logo_path?: string | null;
  is_active: boolean;
  region?: { region_id: string; name: string; code?: string } | null;
  facilities?: GclFacility[];
  structures?: any[];
  sites?: GclSite[];
  users?: any[];
  created_at?: string;
}

export interface GclStructure {
  gcl_structure_id: string;
  gcl_producer_id: string;
  parent_id?: string | null;
  name: string;
  code?: string | null;
  level: number;
  description?: string | null;
  is_active: boolean;
  users?: any[];
}

export interface GclFacility {
  facility_id: string;
  site_id: string;
  name: string;
  code: string;
  facility_type: string;
  description?: string | null;
  is_active: boolean;
}

export interface GclSite {
  site_id: string;
  gcl_producer_id?: string | null;
  name: string;
  code: string;
  region?: string | null;
  description?: string | null;
  is_active: boolean;
  facilities?: GclFacility[];
  gclProducer?: { producer_id: string; name: string; code: string } | null;
}

export interface GclReportingPlan {
  plan_id: string;
  title: string;
  description?: string | null;
  duration_years: number;
  calendar_system: "EC" | "GC" | string;
  start_date: string;
  end_date: string;
  extended_until?: string | null;
  initiated_at?: string | null;
  closed_at?: string | null;
  status: "draft" | "initiated" | "closed" | string;
  is_active: boolean;
  assignments_count?: number;
  days_left?: number | null;
}

export interface GclConversionRule {
  target_unit_code: string;
  target_symbol?: string;
  factor: number;
  status: "active" | "inactive";
  note?: string;
}

export interface GclProductionItem {
  item_id: string;
  code: string;
  name: string;
  category: string;
  primary_unit_id?: string | null;
  primaryUnit?: { unit_id: string; name: string; code: string; symbol?: string } | null;
  aggregation_type: "sum" | "closing_snapshot" | "average" | string;
  allow_negative: boolean;
  allow_status_values: boolean;
  conversion_rules_json: GclConversionRule[];
  sort_order: number;
  description?: string | null;
  is_active: boolean;
}

export interface GclAssignmentWindowState {
  period_key: string;
  period_start_date: string;
  period_end_date: string;
  period_label: string;
  window_open_date: string;
  window_close_date: string;
  window_status: "open" | "grace" | "upcoming" | "locked";
  is_open: boolean;
  days_until_open: number;
  days_until_close: number;
}

export interface GclProductionAssignment {
  assignment_id: string;
  plan_id: string;
  gcl_producer_id: string;
  facility_id?: string | null;
  production_item_id: string;
  reporting_frequency_id: string;
  default_unit_id?: string | null;
  requires_target: boolean;
  operational_day_start_hour: number;
  operational_timezone?: string;
  notes?: string | null;
  is_active: boolean;
  plan?: GclReportingPlan;
  gclProducer?: { producer_id: string; name: string; code: string };
  facility?: { facility_id: string; name: string; code: string; facility_type: string } | null;
  productionItem?: GclProductionItem;
  reportingFrequency?: {
    frequency_id: string;
    code: string;
    name: string;
    interval_days?: number | null;
    reporting_phase_open_days_before?: number;
    reporting_phase_close_days_after?: number;
    allow_grace_period?: boolean;
  };
  defaultUnit?: { unit_id: string; name: string; code: string; symbol?: string } | null;
  window_state?: GclAssignmentWindowState;
  current_report?: GclDailyReport | null;
}

export interface GclCategory {
  category_id: string;
  code: string;
  name: string;
  description?: string | null;
  sort_order: number;
  is_active: boolean;
  items_count?: number;
}

export interface GclFrequency {
  frequency_id: string;
  code: string;
  name: string;
  interval_days?: number | null;
  description?: string | null;
  calendar_basis: string;
  reporting_phase_open_days_before: number;
  reporting_phase_close_days_after: number;
  allow_grace_period: boolean;
  phase_description?: string | null;
  division_labels_json?: string[];
  is_active: boolean;
}

export interface GclDailyReport {
  report_id: string;
  gcl_producer_id?: string | null;
  site_id: string;
  facility_id?: string | null;
  plan_id?: string | null;
  assignment_id?: string | null;
  period_key?: string | null;
  locked_at?: string | null;
  report_date: string;
  operational_window_start?: string | null;
  operational_window_end?: string | null;
  entry_location?: string | null;
  source_sender?: string | null;
  source_subject?: string | null;
  source_file_name?: string | null;
  wellhead_gas_m3?: number | null;
  gas_lng_plant_m3?: number | null;
  gas_crypto_mining_m3?: number | null;
  gas_camp_m3?: number | null;
  gas_other_m3?: number | null;
  lng_produced_ton?: number | null;
  lng_weighing_ton?: number | null;
  lng_camp_generator_ton?: number | null;
  lng_camp_kitchen_ton?: number | null;
  lng_delivered_tank_ton?: number | null;
  lng_delivered_truck_engine_ton?: number | null;
  lng_inventory_closing_ton?: number | null;
  condensate_produced_ton?: number | null;
  condensate_delivered_ton?: number | null;
  condensate_inventory_closing_ton?: number | null;
  plant_status?: string | null;
  operating_hours?: number | null;
  downtime_hours?: number | null;
  availability_pct?: number | null;
  highlights_remarks?: string | null;
  status: "draft" | "submitted" | "approved" | "returned";
  review_comments?: string | null;
  site?: { site_id: string; name: string; code: string };
  facility?: { facility_id: string; name: string; code: string } | null;
  gclProducer?: { producer_id: string; name: string; code: string } | null;
  submitter?: { user_id: string; full_name: string; email: string } | null;
  reviewer?: { user_id: string; full_name: string; email: string } | null;
}

export interface GclDashboardData {
  reference_date: string | null;
  operational_window: { start: string; end: string } | null;
  kpis: {
    wellhead_gas_m3: { value: number | null; unit: string; change_pct: number | null };
    lng_produced_ton: { value: number | null; unit: string; change_pct: number | null };
    condensate_produced_ton: { value: number | null; unit: string; change_pct: number | null };
    lng_dispatched_ton: { value: number | null; unit: string; change_pct: number | null };
    lng_inventory_closing_ton: { value: number | null; unit: string; as_of_date: string | null };
  };
  trend: Array<{
    report_date: string;
    lng_produced_ton: number;
    condensate_produced_ton: number;
    wellhead_gas_m3: number;
  }>;
  monthly_summary: Array<{ item: string; unit: string; mtd: number | null; ytd: number | null }>;
  gas_utilization: {
    total_m3: number;
    lng_plant_m3: number;
    crypto_mining_m3: number;
    camp_m3: number;
    other_m3: number;
  } | null;
  plant_operation: {
    plant_status: string;
    operating_hours: number | null;
    downtime_hours: number | null;
    availability_pct: number | null;
  } | null;
  recent_remarks: Array<{ report_id: string; report_date: string; site_name?: string; remarks: string }>;
  workflow_summary: { draft: number; submitted: number; approved: number; returned: number };
  applied_filters?: {
    approval_filter: string;
    negative_filter: string;
    date_from?: string | null;
    date_to?: string | null;
  };
}

export const gclApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getGclDashboard: builder.query<
      GclDashboardData & { dynamic_summary?: any; available_units?: Array<{ code: string; name: string; symbol: string }> },
      {
        producerId?: string;
        gcl_producer_id?: string;
        site_id?: string;
        facility_id?: string;
        category?: string;
        production_item_id?: string;
        unit_code?: string;
        period?: string;
        approval_filter?: string;
        negative_filter?: string;
        date_from?: string;
        date_to?: string;
      } | void
    >({
      query: (params) => {
        const p = params || {};
        const url = p.producerId ? `/gcl/producers/${p.producerId}/dashboard` : "/gcl/dashboard";
        return {
          url,
          method: "GET",
          params: {
            ...(p.gcl_producer_id ? { gcl_producer_id: p.gcl_producer_id } : {}),
            ...(p.site_id ? { site_id: p.site_id } : {}),
            ...(p.facility_id ? { facility_id: p.facility_id } : {}),
            ...(p.category ? { category: p.category } : {}),
            ...(p.production_item_id ? { production_item_id: p.production_item_id } : {}),
            ...(p.unit_code ? { unit_code: p.unit_code } : {}),
            ...(p.period ? { period: p.period } : {}),
            ...(p.approval_filter ? { approval_filter: p.approval_filter } : {}),
            ...(p.negative_filter ? { negative_filter: p.negative_filter } : {}),
            ...(p.date_from ? { date_from: p.date_from } : {}),
            ...(p.date_to ? { date_to: p.date_to } : {}),
          },
        };
      },
      transformResponse: (res: { success: boolean; data: GclDashboardData }) => res.data,
      providesTags: ["GclDashboard"],
    }),

    getGclProducers: builder.query<GclProducer[], { search?: string; is_active?: boolean } | void>({
      query: (params) => ({ url: "/gcl/producers", method: "GET", params: params || {} }),
      transformResponse: (res: { success: boolean; data: GclProducer[] }) => res.data || [],
      providesTags: [{ type: "GclProducers", id: "LIST" }],
    }),

    getGclProducerById: builder.query<GclProducer, string>({
      query: (id) => ({ url: `/gcl/producers/${id}`, method: "GET" }),
      transformResponse: (res: { success: boolean; data: GclProducer }) => res.data,
      providesTags: (_r, _e, id) => [{ type: "GclProducers", id }],
    }),

    createGclProducer: builder.mutation<GclProducer, Partial<GclProducer>>({
      query: (body) => ({ url: "/gcl/producers", method: "POST", body }),
      transformResponse: (res: { success: boolean; data: GclProducer }) => res.data,
      invalidatesTags: [{ type: "GclProducers", id: "LIST" }],
    }),

    updateGclProducer: builder.mutation<GclProducer, { id: string; data: Partial<GclProducer> }>({
      query: ({ id, data }) => ({ url: `/gcl/producers/${id}`, method: "PUT", body: data }),
      transformResponse: (res: { success: boolean; data: GclProducer }) => res.data,
      invalidatesTags: (_r, _e, { id }) => [{ type: "GclProducers", id }, { type: "GclProducers", id: "LIST" }],
    }),

    deleteGclProducer: builder.mutation<{ deleted: boolean }, string>({
      query: (id) => ({ url: `/gcl/producers/${id}`, method: "DELETE" }),
      invalidatesTags: [{ type: "GclProducers", id: "LIST" }],
    }),

    getGclStructures: builder.query<GclStructure[], string>({
      query: (producerId) => ({ url: `/gcl/producers/${producerId}/structures`, method: "GET" }),
      transformResponse: (res: { success: boolean; data: GclStructure[] }) => res.data || [],
      providesTags: (_r, _e, id) => [{ type: "GclStructures", id }],
    }),

    createGclStructure: builder.mutation<GclStructure, { producerId: string; data: Partial<GclStructure> }>({
      query: ({ producerId, data }) => ({
        url: `/gcl/producers/${producerId}/structures`,
        method: "POST",
        body: data,
      }),
      transformResponse: (res: { success: boolean; data: GclStructure }) => res.data,
      invalidatesTags: (_r, _e, { producerId }) => [{ type: "GclStructures", id: producerId }],
    }),

    updateGclStructure: builder.mutation<
      GclStructure,
      { producerId: string; structureId: string; data: Partial<GclStructure> }
    >({
      query: ({ producerId, structureId, data }) => ({
        url: `/gcl/producers/${producerId}/structures/${structureId}`,
        method: "PUT",
        body: data,
      }),
      transformResponse: (res: { success: boolean; data: GclStructure }) => res.data,
      invalidatesTags: (_r, _e, { producerId }) => [{ type: "GclStructures", id: producerId }],
    }),

    deleteGclStructure: builder.mutation<{ deleted: boolean }, { producerId: string; structureId: string }>({
      query: ({ producerId, structureId }) => ({
        url: `/gcl/producers/${producerId}/structures/${structureId}`,
        method: "DELETE",
      }),
      invalidatesTags: (_r, _e, { producerId }) => [{ type: "GclStructures", id: producerId }],
    }),

    getGclBranding: builder.query<any, string>({
      query: (producerId) => ({ url: `/gcl/producers/${producerId}/branding`, method: "GET" }),
      transformResponse: (res: { success: boolean; data: any }) => res.data,
      providesTags: (_r, _e, id) => [{ type: "GclBranding", id }],
    }),

    updateGclBranding: builder.mutation<any, { producerId: string; data: any }>({
      query: ({ producerId, data }) => ({
        url: `/gcl/producers/${producerId}/branding`,
        method: "PUT",
        body: data,
      }),
      transformResponse: (res: { success: boolean; data: any }) => res.data,
      invalidatesTags: (_r, _e, { producerId }) => [{ type: "GclBranding", id: producerId }],
    }),

    getGclSites: builder.query<GclSite[], { gcl_producer_id?: string } | void>({
      query: (params) => ({ url: "/gcl/sites", method: "GET", params: params || {} }),
      transformResponse: (res: { success: boolean; data: GclSite[] }) => res.data || [],
      providesTags: ["GclSites"],
    }),

    createGclSite: builder.mutation<GclSite, Partial<GclSite>>({
      query: (body) => ({ url: "/gcl/sites", method: "POST", body }),
      transformResponse: (res: { success: boolean; data: GclSite }) => res.data,
      invalidatesTags: ["GclSites"],
    }),

    createGclFacility: builder.mutation<GclFacility, { siteId: string; data: Partial<GclFacility> }>({
      query: ({ siteId, data }) => ({ url: `/gcl/sites/${siteId}/facilities`, method: "POST", body: data }),
      transformResponse: (res: { success: boolean; data: GclFacility }) => res.data,
      invalidatesTags: ["GclSites"],
    }),

    getGclFacilities: builder.query<GclFacility[], { producerId?: string } | void>({
      query: (params) => {
        const p = params || {};
        return {
          url: p.producerId ? `/gcl/producers/${p.producerId}/facilities` : "/gcl/facilities",
          method: "GET",
        };
      },
      transformResponse: (res: { success: boolean; data: GclFacility[] }) => res.data || [],
      providesTags: ["GclSites"],
    }),

    createProducerFacility: builder.mutation<GclFacility, { producerId: string; data: Partial<GclFacility> }>({
      query: ({ producerId, data }) => ({
        url: `/gcl/producers/${producerId}/facilities`,
        method: "POST",
        body: data,
      }),
      transformResponse: (res: { success: boolean; data: GclFacility }) => res.data,
      invalidatesTags: (_r, _e, { producerId }) => ["GclSites", { type: "GclProducers", id: producerId }, { type: "GclProducers", id: "LIST" }],
    }),

    updateProducerFacility: builder.mutation<
      GclFacility,
      { producerId: string; facilityId: string; data: Partial<GclFacility> }
    >({
      query: ({ producerId, facilityId, data }) => ({
        url: `/gcl/producers/${producerId}/facilities/${facilityId}`,
        method: "PUT",
        body: data,
      }),
      transformResponse: (res: { success: boolean; data: GclFacility }) => res.data,
      invalidatesTags: (_r, _e, { producerId }) => ["GclSites", { type: "GclProducers", id: producerId }],
    }),

    deleteProducerFacility: builder.mutation<{ deleted: boolean }, { producerId: string; facilityId: string }>({
      query: ({ producerId, facilityId }) => ({
        url: `/gcl/producers/${producerId}/facilities/${facilityId}`,
        method: "DELETE",
      }),
      invalidatesTags: (_r, _e, { producerId }) => ["GclSites", { type: "GclProducers", id: producerId }, { type: "GclProducers", id: "LIST" }],
    }),

    getGclDailyReports: builder.query<
      GclDailyReport[],
      { gcl_producer_id?: string; site_id?: string; status?: string } | void
    >({
      query: (params) => ({ url: "/gcl/daily-reports", method: "GET", params: params || {} }),
      transformResponse: (res: { success: boolean; data: GclDailyReport[] }) => res.data || [],
      providesTags: ["GclDailyReports"],
    }),

    createGclDailyReport: builder.mutation<GclDailyReport, Partial<GclDailyReport>>({
      query: (body) => ({ url: "/gcl/daily-reports", method: "POST", body }),
      transformResponse: (res: { success: boolean; data: GclDailyReport }) => res.data,
      invalidatesTags: ["GclDailyReports", "GclDashboard"],
    }),

    submitGclDailyReport: builder.mutation<GclDailyReport, string>({
      query: (reportId) => ({ url: `/gcl/daily-reports/${reportId}/submit`, method: "POST" }),
      transformResponse: (res: { success: boolean; data: GclDailyReport }) => res.data,
      invalidatesTags: ["GclDailyReports", "GclDashboard"],
    }),

    reviewGclDailyReport: builder.mutation<
      GclDailyReport,
      { reportId: string; decision: "approved" | "returned"; comments?: string }
    >({
      query: ({ reportId, ...body }) => ({
        url: `/gcl/daily-reports/${reportId}/review`,
        method: "POST",
        body,
      }),
      transformResponse: (res: { success: boolean; data: GclDailyReport }) => res.data,
      invalidatesTags: ["GclDailyReports", "GclDashboard"],
    }),

    // GCL Reporting Plans
    getGclReportingPlans: builder.query<GclReportingPlan[], { status?: string } | void>({
      query: (params) => ({ url: "/gcl/reporting-plans", method: "GET", params: params || {} }),
      transformResponse: (res: { success: boolean; data: GclReportingPlan[] }) => res.data || [],
      providesTags: ["GclReportingPlans"],
    }),
    createGclReportingPlan: builder.mutation<GclReportingPlan, Partial<GclReportingPlan>>({
      query: (body) => ({ url: "/gcl/reporting-plans", method: "POST", body }),
      transformResponse: (res: { success: boolean; data: GclReportingPlan }) => res.data,
      invalidatesTags: ["GclReportingPlans"],
    }),
    updateGclReportingPlan: builder.mutation<GclReportingPlan, { planId: string; data: Partial<GclReportingPlan> }>({
      query: ({ planId, data }) => ({ url: `/gcl/reporting-plans/${planId}`, method: "PUT", body: data }),
      transformResponse: (res: { success: boolean; data: GclReportingPlan }) => res.data,
      invalidatesTags: ["GclReportingPlans"],
    }),
    deleteGclReportingPlan: builder.mutation<{ success: boolean }, string>({
      query: (planId) => ({ url: `/gcl/reporting-plans/${planId}`, method: "DELETE" }),
      invalidatesTags: ["GclReportingPlans", "GclAssignments"],
    }),
    initiateGclReportingPlan: builder.mutation<GclReportingPlan, string>({
      query: (planId) => ({ url: `/gcl/reporting-plans/${planId}/initiate`, method: "POST" }),
      transformResponse: (res: { success: boolean; data: GclReportingPlan }) => res.data,
      invalidatesTags: ["GclReportingPlans", "GclAssignments"],
    }),
    closeGclReportingPlan: builder.mutation<GclReportingPlan, string>({
      query: (planId) => ({ url: `/gcl/reporting-plans/${planId}/close`, method: "POST" }),
      transformResponse: (res: { success: boolean; data: GclReportingPlan }) => res.data,
      invalidatesTags: ["GclReportingPlans", "GclAssignments"],
    }),
    extendGclReportingPlan: builder.mutation<GclReportingPlan, { planId: string; extended_until?: string; days?: number }>({
      query: ({ planId, ...body }) => ({ url: `/gcl/reporting-plans/${planId}/extend`, method: "POST", body }),
      transformResponse: (res: { success: boolean; data: GclReportingPlan }) => res.data,
      invalidatesTags: ["GclReportingPlans"],
    }),
    duplicateGclReportingPlan: builder.mutation<GclReportingPlan, { planId: string; title?: string; start_date?: string; end_date?: string; copy_assignments?: boolean }>({
      query: ({ planId, ...body }) => ({ url: `/gcl/reporting-plans/${planId}/duplicate`, method: "POST", body }),
      transformResponse: (res: { success: boolean; data: GclReportingPlan }) => res.data,
      invalidatesTags: ["GclReportingPlans", "GclAssignments"],
    }),

    // GCL Production Items
    getGclProductionItems: builder.query<GclProductionItem[], { category?: string; is_active?: boolean } | void>({
      query: (params) => ({ url: "/gcl/production-items", method: "GET", params: params || {} }),
      transformResponse: (res: { success: boolean; data: GclProductionItem[] }) => res.data || [],
      providesTags: ["GclProductionItems"],
    }),
    createGclProductionItem: builder.mutation<GclProductionItem, Partial<GclProductionItem>>({
      query: (body) => ({ url: "/gcl/production-items", method: "POST", body }),
      transformResponse: (res: { success: boolean; data: GclProductionItem }) => res.data,
      invalidatesTags: ["GclProductionItems"],
    }),
    updateGclProductionItem: builder.mutation<GclProductionItem, { itemId: string; data: Partial<GclProductionItem> }>({
      query: ({ itemId, data }) => ({ url: `/gcl/production-items/${itemId}`, method: "PUT", body: data }),
      transformResponse: (res: { success: boolean; data: GclProductionItem }) => res.data,
      invalidatesTags: ["GclProductionItems", "GclAssignments"],
    }),
    deleteGclProductionItem: builder.mutation<{ success: boolean }, string>({
      query: (itemId) => ({ url: `/gcl/production-items/${itemId}`, method: "DELETE" }),
      invalidatesTags: ["GclProductionItems"],
    }),

    // GCL Assignments & Windows
    getGclAssignments: builder.query<GclProductionAssignment[], { plan_id?: string; gcl_producer_id?: string; facility_id?: string; reporting_frequency_id?: string } | void>({
      query: (params) => ({ url: "/gcl/assignments", method: "GET", params: params || {} }),
      transformResponse: (res: { success: boolean; data: GclProductionAssignment[] }) => res.data || [],
      providesTags: ["GclAssignments"],
    }),
    createGclAssignment: builder.mutation<any, {
      plan_id: string;
      gcl_producer_id: string;
      facility_id?: string | null;
      production_item_id?: string;
      production_item_ids?: string[];
      reporting_frequency_id: string;
      default_unit_id?: string | null;
      requires_target?: boolean;
      operational_day_start_hour?: number;
      operational_timezone?: string;
      notes?: string;
    }>({
      query: (body) => ({ url: "/gcl/assignments", method: "POST", body }),
      invalidatesTags: ["GclAssignments", "GclReportingPlans"],
    }),
    updateGclAssignment: builder.mutation<any, {
      assignmentId: string;
      data: {
        facility_id?: string | null;
        reporting_frequency_id?: string;
        operational_day_start_hour?: number;
        operational_timezone?: string;
        notes?: string;
        is_active?: boolean;
      };
    }>({
      query: ({ assignmentId, data }) => ({
        url: `/gcl/assignments/${assignmentId}`,
        method: "PUT",
        body: data,
      }),
      invalidatesTags: ["GclAssignments", "GclReportingPlans"],
    }),
    deleteGclAssignment: builder.mutation<{ success: boolean }, string>({
      query: (assignmentId) => ({ url: `/gcl/assignments/${assignmentId}`, method: "DELETE" }),
      invalidatesTags: ["GclAssignments", "GclReportingPlans"],
    }),
    getGclAssignmentWindows: builder.query<any[], string | { assignmentId: string; month?: string }>({
      query: (arg) => {
        const assignmentId = typeof arg === "string" ? arg : arg.assignmentId;
        const month = typeof arg === "string" ? undefined : arg.month;
        return {
          url: `/gcl/assignments/${assignmentId}/windows`,
          method: "GET",
          params: month ? { month } : undefined,
        };
      },
      transformResponse: (res: { success: boolean; data: any[] }) => res.data || [],
      providesTags: ["GclAssignments"],
    }),
    openGclAssignmentWindow: builder.mutation<any, { assignmentId: string; period_start_date: string; period_end_date: string; period_label?: string; open_until: string; reason: string }>({
      query: ({ assignmentId, ...body }) => ({ url: `/gcl/assignments/${assignmentId}/windows/open`, method: "POST", body }),
      invalidatesTags: ["GclAssignments"],
    }),
    lockGclAssignmentWindow: builder.mutation<any, { assignmentId: string; period_start_date?: string }>({
      query: ({ assignmentId, ...body }) => ({ url: `/gcl/assignments/${assignmentId}/windows/lock`, method: "POST", body }),
      invalidatesTags: ["GclAssignments"],
    }),

    // Frequency-driven Assignment Reports
    getGclAssignmentReports: builder.query<
      any[],
      { plan_id?: string; gcl_producer_id?: string; production_item_id?: string; status?: string; period_key?: string } | void
    >({
      query: (params) => ({ url: "/gcl/assignment-reports", method: "GET", params: params || {} }),
      transformResponse: (res: { success: boolean; data: any[] }) => res.data || [],
      providesTags: ["GclAssignmentReports"],
    }),
    submitGclAssignmentReport: builder.mutation<any, { assignmentId: string; data: any }>({
      query: ({ assignmentId, data }) => ({ url: `/gcl/assignments/${assignmentId}/report`, method: "POST", body: data }),
      invalidatesTags: ["GclAssignments", "GclAssignmentReports", "GclDailyReports", "GclDashboard"],
    }),
    unlockGclAssignmentReport: builder.mutation<any, { reportId: string; reason?: string }>({
      query: ({ reportId, reason }) => ({ url: `/gcl/assignment-reports/${reportId}/unlock`, method: "POST", body: { reason } }),
      invalidatesTags: ["GclAssignments", "GclAssignmentReports", "GclDailyReports"],
    }),
    reviewGclAssignmentReport: builder.mutation<any, { reportId: string; decision: "approved" | "returned"; review_comments?: string }>({
      query: ({ reportId, ...body }) => ({ url: `/gcl/assignment-reports/${reportId}/review`, method: "POST", body }),
      invalidatesTags: ["GclAssignments", "GclAssignmentReports", "GclDailyReports", "GclDashboard"],
    }),

    // GCL Categories
    getGclCategories: builder.query<GclCategory[], { is_active?: boolean } | void>({
      query: (params) => ({ url: "/gcl/categories", method: "GET", params: params || {} }),
      transformResponse: (res: { success: boolean; data: GclCategory[] }) => res.data || [],
      providesTags: ["GclCategories"],
    }),
    createGclCategory: builder.mutation<GclCategory, Partial<GclCategory>>({
      query: (body) => ({ url: "/gcl/categories", method: "POST", body }),
      invalidatesTags: ["GclCategories"],
    }),
    updateGclCategory: builder.mutation<GclCategory, { categoryId: string; data: Partial<GclCategory> }>({
      query: ({ categoryId, data }) => ({ url: `/gcl/categories/${categoryId}`, method: "PUT", body: data }),
      invalidatesTags: ["GclCategories"],
    }),
    deleteGclCategory: builder.mutation<{ success: boolean }, string>({
      query: (categoryId) => ({ url: `/gcl/categories/${categoryId}`, method: "DELETE" }),
      invalidatesTags: ["GclCategories"],
    }),

    // GCL Reporting Frequencies
    getGclFrequencies: builder.query<GclFrequency[], { is_active?: boolean } | void>({
      query: (params) => ({ url: "/gcl/frequencies", method: "GET", params: params || {} }),
      transformResponse: (res: { success: boolean; data: GclFrequency[] }) => res.data || [],
      providesTags: ["GclFrequencies"],
    }),
    createGclFrequency: builder.mutation<GclFrequency, Partial<GclFrequency>>({
      query: (body) => ({ url: "/gcl/frequencies", method: "POST", body }),
      invalidatesTags: ["GclFrequencies", "ProductionFrequencies", "GclAssignments"],
    }),
    updateGclFrequency: builder.mutation<GclFrequency, { frequencyId: string; data: Partial<GclFrequency> }>({
      query: ({ frequencyId, data }) => ({ url: `/gcl/frequencies/${frequencyId}`, method: "PUT", body: data }),
      invalidatesTags: ["GclFrequencies", "ProductionFrequencies", "GclAssignments"],
    }),
    deleteGclFrequency: builder.mutation<{ success: boolean }, string>({
      query: (frequencyId) => ({ url: `/gcl/frequencies/${frequencyId}`, method: "DELETE" }),
      invalidatesTags: ["GclFrequencies", "ProductionFrequencies"],
    }),
  }),
});

export const {
  useGetGclDashboardQuery,
  useGetGclProducersQuery,
  useGetGclProducerByIdQuery,
  useCreateGclProducerMutation,
  useUpdateGclProducerMutation,
  useDeleteGclProducerMutation,
  useGetGclStructuresQuery,
  useCreateGclStructureMutation,
  useUpdateGclStructureMutation,
  useDeleteGclStructureMutation,
  useGetGclBrandingQuery,
  useUpdateGclBrandingMutation,
  useGetGclSitesQuery,
  useCreateGclSiteMutation,
  useCreateGclFacilityMutation,
  useGetGclFacilitiesQuery,
  useCreateProducerFacilityMutation,
  useUpdateProducerFacilityMutation,
  useDeleteProducerFacilityMutation,
  useGetGclDailyReportsQuery,
  useCreateGclDailyReportMutation,
  useSubmitGclDailyReportMutation,
  useReviewGclDailyReportMutation,
  useGetGclReportingPlansQuery,
  useCreateGclReportingPlanMutation,
  useUpdateGclReportingPlanMutation,
  useDeleteGclReportingPlanMutation,
  useInitiateGclReportingPlanMutation,
  useCloseGclReportingPlanMutation,
  useExtendGclReportingPlanMutation,
  useDuplicateGclReportingPlanMutation,
  useGetGclProductionItemsQuery,
  useCreateGclProductionItemMutation,
  useUpdateGclProductionItemMutation,
  useDeleteGclProductionItemMutation,
  useGetGclAssignmentsQuery,
  useCreateGclAssignmentMutation,
  useUpdateGclAssignmentMutation,
  useDeleteGclAssignmentMutation,
  useGetGclAssignmentWindowsQuery,
  useOpenGclAssignmentWindowMutation,
  useLockGclAssignmentWindowMutation,
  useGetGclAssignmentReportsQuery,
  useSubmitGclAssignmentReportMutation,
  useUnlockGclAssignmentReportMutation,
  useReviewGclAssignmentReportMutation,
  useGetGclCategoriesQuery,
  useCreateGclCategoryMutation,
  useUpdateGclCategoryMutation,
  useDeleteGclCategoryMutation,
  useGetGclFrequenciesQuery,
  useCreateGclFrequencyMutation,
  useUpdateGclFrequencyMutation,
  useDeleteGclFrequencyMutation,
} = gclApi;

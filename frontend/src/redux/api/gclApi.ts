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

export interface GclDailyReport {
  report_id: string;
  gcl_producer_id?: string | null;
  site_id: string;
  facility_id?: string | null;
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
}

export const gclApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getGclDashboard: builder.query<
      GclDashboardData,
      { producerId?: string; site_id?: string; facility_id?: string } | void
    >({
      query: (params) => {
        const p = params || {};
        const url = p.producerId ? `/gcl/producers/${p.producerId}/dashboard` : "/gcl/dashboard";
        return {
          url,
          method: "GET",
          params: {
            ...(p.site_id ? { site_id: p.site_id } : {}),
            ...(p.facility_id ? { facility_id: p.facility_id } : {}),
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
} = gclApi;

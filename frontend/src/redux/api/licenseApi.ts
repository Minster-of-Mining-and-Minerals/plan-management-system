import { baseApi } from "../baseApi";
import type {
  LicenseType,
  CompanyLicense,
  CreateLicensePayload,
  UpdateLicensePayload,
  CreateLicenseTypePayload,
  UpdateLicenseTypePayload,
  LicenseDocumentReport,
  CreateLicenseDocumentReportPayload,
} from "../types/license";

export const licenseApi = baseApi.injectEndpoints({
  overrideExisting: true,
  endpoints: (builder) => ({
    // License Types
    getLicenseTypes: builder.query<LicenseType[], { is_active?: boolean } | void>({
      query: (params) => ({
        url: "/license-types",
        params: params || undefined,
      }),
      transformResponse: (res: { data: LicenseType[] }) => res.data,
      providesTags: (result) =>
        result
          ? [
              ...result.map(({ license_type_id }) => ({
                type: "LicenseTypes" as const,
                id: license_type_id,
              })),
              { type: "LicenseTypes", id: "LIST" },
            ]
          : [{ type: "LicenseTypes", id: "LIST" }],
    }),

    getLicenseTypeById: builder.query<LicenseType, string>({
      query: (id) => `/license-types/${id}`,
      transformResponse: (res: { data: LicenseType }) => res.data,
      providesTags: (_res, _err, id) => [{ type: "LicenseTypes", id }],
    }),

    createLicenseType: builder.mutation<LicenseType, CreateLicenseTypePayload>({
      query: (body) => ({
        url: "/license-types",
        method: "POST",
        body,
      }),
      transformResponse: (res: { data: LicenseType }) => res.data,
      invalidatesTags: [{ type: "LicenseTypes", id: "LIST" }],
    }),

    updateLicenseType: builder.mutation<
      LicenseType,
      { id: string; data: UpdateLicenseTypePayload }
    >({
      query: ({ id, data }) => ({
        url: `/license-types/${id}`,
        method: "PUT",
        body: data,
      }),
      transformResponse: (res: { data: LicenseType }) => res.data,
      invalidatesTags: (_res, _err, { id }) => [
        { type: "LicenseTypes", id },
        { type: "LicenseTypes", id: "LIST" },
      ],
    }),

    deleteLicenseType: builder.mutation<{ success: boolean; message: string }, string>({
      query: (id) => ({
        url: `/license-types/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: [{ type: "LicenseTypes", id: "LIST" }],
    }),

    // Licenses
    getLicenses: builder.query<
      CompanyLicense[],
      {
        company_id?: string;
        license_type_id?: string;
        region?: string;
        mineral_type?: string;
        status?: string;
        search?: string;
        is_active?: boolean;
      } | void
    >({
      query: (params) => ({
        url: "/licenses",
        params: params || undefined,
      }),
      transformResponse: (res: { data: CompanyLicense[] }) => res.data,
      providesTags: (result) =>
        result
          ? [
              ...result.map(({ license_id }) => ({
                type: "CompanyLicenses" as const,
                id: license_id,
              })),
              { type: "CompanyLicenses", id: "LIST" },
            ]
          : [{ type: "CompanyLicenses", id: "LIST" }],
    }),

    getLicenseById: builder.query<CompanyLicense, string>({
      query: (id) => `/licenses/${id}`,
      transformResponse: (res: { data: CompanyLicense }) => res.data,
      providesTags: (_res, _err, id) => [{ type: "CompanyLicenses", id }],
    }),

    createLicense: builder.mutation<CompanyLicense, CreateLicensePayload>({
      query: (body) => ({
        url: "/licenses",
        method: "POST",
        body,
      }),
      transformResponse: (res: { data: CompanyLicense }) => res.data,
      invalidatesTags: [
        { type: "CompanyLicenses", id: "LIST" },
        { type: "Companies", id: "LIST" },
        { type: "Minerals", id: "LIST" },
        { type: "ProductionItems", id: "LIST" },
      ],
    }),

    updateLicense: builder.mutation<
      CompanyLicense,
      { id: string; data: UpdateLicensePayload }
    >({
      query: ({ id, data }) => ({
        url: `/licenses/${id}`,
        method: "PUT",
        body: data,
      }),
      transformResponse: (res: { data: CompanyLicense }) => res.data,
      invalidatesTags: (_res, _err, { id }) => [
        { type: "CompanyLicenses", id },
        { type: "CompanyLicenses", id: "LIST" },
        { type: "Minerals", id: "LIST" },
        { type: "ProductionItems", id: "LIST" },
      ],
    }),

    deleteLicense: builder.mutation<{ success: boolean; message: string }, string>({
      query: (id) => ({
        url: `/licenses/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: [
        { type: "CompanyLicenses", id: "LIST" },
        { type: "Companies", id: "LIST" },
      ],
    }),

    getCompanyLicenses: builder.query<CompanyLicense[], string>({
      query: (companyId) => ({
        url: `/companies/${companyId}/licenses`,
        params: { company_id: companyId },
      }),
      transformResponse: (res: { data: CompanyLicense[] }) => res.data,
      providesTags: (_res, _err, companyId) => [
        { type: "CompanyLicenses", id: `COMPANY_${companyId}` },
      ],
    }),

    // License Document-Only Reports
    getLicenseDocumentReports: builder.query<LicenseDocumentReport[], string>({
      query: (licenseId) => `/licenses/${licenseId}/document-reports`,
      transformResponse: (res: { data: LicenseDocumentReport[] }) => res.data || [],
      providesTags: (_res, _err, licenseId) => [
        { type: "CompanyLicenses", id: `DOC_REPORTS_${licenseId}` },
      ],
    }),

    getAllLicenseDocumentReports: builder.query<
      LicenseDocumentReport[],
      {
        company_id?: string;
        license_id?: string;
        license_type_id?: string;
        production_item_id?: string;
        status?: string;
        start_date?: string;
        end_date?: string;
        search?: string;
      } | void
    >({
      query: (params) => ({
        url: "/licenses/document-reports/all",
        params: params || undefined,
      }),
      transformResponse: (res: { data: LicenseDocumentReport[] }) => res.data || [],
      providesTags: [{ type: "CompanyLicenses", id: "DOC_REPORTS_ALL" }],
    }),

    createLicenseDocumentReport: builder.mutation<
      LicenseDocumentReport,
      { licenseId: string; data: CreateLicenseDocumentReportPayload }
    >({
      query: ({ licenseId, data }) => ({
        url: `/licenses/${licenseId}/document-reports`,
        method: "POST",
        body: data,
      }),
      transformResponse: (res: { data: LicenseDocumentReport }) => res.data,
      invalidatesTags: (_res, _err, { licenseId }) => [
        { type: "CompanyLicenses", id: `DOC_REPORTS_${licenseId}` },
        { type: "CompanyLicenses", id: "DOC_REPORTS_ALL" },
      ],
    }),

    updateLicenseDocumentReport: builder.mutation<
      LicenseDocumentReport,
      { reportId: string; licenseId: string; data: Partial<CreateLicenseDocumentReportPayload> }
    >({
      query: ({ reportId, data }) => ({
        url: `/licenses/document-reports/${reportId}`,
        method: "PUT",
        body: data,
      }),
      transformResponse: (res: { data: LicenseDocumentReport }) => res.data,
      invalidatesTags: (_res, _err, { licenseId }) => [
        { type: "CompanyLicenses", id: `DOC_REPORTS_${licenseId}` },
        { type: "CompanyLicenses", id: "DOC_REPORTS_ALL" },
      ],
    }),

    reviewLicenseDocumentReport: builder.mutation<
      LicenseDocumentReport,
      { reportId: string; review_comment?: string }
    >({
      query: ({ reportId, review_comment }) => ({
        url: `/licenses/document-reports/${reportId}/review`,
        method: "POST",
        body: { review_comment },
      }),
      transformResponse: (res: { data: LicenseDocumentReport }) => res.data,
      invalidatesTags: [{ type: "CompanyLicenses", id: "DOC_REPORTS_ALL" }],
    }),
  }),
});

export const {
  useGetLicenseTypesQuery,
  useGetLicenseTypeByIdQuery,
  useCreateLicenseTypeMutation,
  useUpdateLicenseTypeMutation,
  useDeleteLicenseTypeMutation,
  useGetLicensesQuery,
  useGetLicenseByIdQuery,
  useCreateLicenseMutation,
  useUpdateLicenseMutation,
  useDeleteLicenseMutation,
  useGetCompanyLicensesQuery,
  useGetLicenseDocumentReportsQuery,
  useGetAllLicenseDocumentReportsQuery,
  useCreateLicenseDocumentReportMutation,
  useUpdateLicenseDocumentReportMutation,
  useReviewLicenseDocumentReportMutation,
} = licenseApi;

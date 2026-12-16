import { baseApi } from "../baseApi";

export interface CompanyManagerMember {
  user_id: string;
  full_name: string;
  email: string;
  is_active: boolean;
  government_structure: { government_structure_id: string; name: string } | null;
}

export interface CompanyManagersData {
  group: { permission_group_id: string; name: string; description?: string | null; is_active: boolean };
  members: CompanyManagerMember[];
  can_manage_members: boolean;
}

export interface CompanySupportActivityItem {
  id: string;
  company_id: string | null;
  company_name: string | null;
  action: string;
  summary: string;
  details?: { method?: string; path?: string; fields?: string[] } | null;
  ip_address?: string | null;
  created_at: string;
  user: { user_id: string; full_name: string; email: string } | null;
}

export interface CompanySupportActivityPage {
  data: CompanySupportActivityItem[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export const companyManagerApi = baseApi.injectEndpoints({
  overrideExisting: true,
  endpoints: (builder) => ({
    getCompanyManagers: builder.query<CompanyManagersData, void>({
      query: () => "/company-managers",
      transformResponse: (res: { data: CompanyManagersData }) => res.data,
      providesTags: [{ type: "CompanyManagers", id: "LIST" }],
    }),
    searchCompanyManagerCandidates: builder.query<CompanyManagerMember[], string>({
      query: (search) => ({ url: "/company-managers/candidates", params: { search } }),
      transformResponse: (res: { data: CompanyManagerMember[] }) => res.data,
      providesTags: [{ type: "CompanyManagers", id: "CANDIDATES" }],
    }),
    addCompanyManagers: builder.mutation<{ added: number }, string[]>({
      query: (user_ids) => ({ url: "/company-managers", method: "POST", body: { user_ids } }),
      transformResponse: (res: { data: { added: number } }) => res.data,
      invalidatesTags: [
        { type: "CompanyManagers", id: "LIST" },
        { type: "CompanyManagers", id: "CANDIDATES" },
        "PermissionGroups",
      ],
    }),
    removeCompanyManager: builder.mutation<void, string>({
      query: (userId) => ({ url: `/company-managers/${userId}`, method: "DELETE" }),
      invalidatesTags: [
        { type: "CompanyManagers", id: "LIST" },
        { type: "CompanyManagers", id: "CANDIDATES" },
        "PermissionGroups",
      ],
    }),
    getCompanySupportActivity: builder.query<
      CompanySupportActivityPage,
      { company_id?: string; user_id?: string; page?: number; limit?: number }
    >({
      query: (params) => ({ url: "/company-managers/activity", params }),
      providesTags: [{ type: "CompanyManagers", id: "ACTIVITY" }],
    }),
  }),
});

export const {
  useGetCompanyManagersQuery,
  useSearchCompanyManagerCandidatesQuery,
  useAddCompanyManagersMutation,
  useRemoveCompanyManagerMutation,
  useGetCompanySupportActivityQuery,
} = companyManagerApi;

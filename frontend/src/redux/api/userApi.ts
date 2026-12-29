import { baseApi } from "../baseApi";
import { UserType, UserPosition, User } from "../types/user";
import {
  CreateUserPayload,
  UpdateUserPayload,
  UpdateProfilePayload,
  ToggleUserStatusPayload,
} from "../types/user";

export const userApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    /** ---------------------------
     * GET ALL USERS
     * --------------------------- */
    getUsers: builder.query<
      User[],
      { 
        government_structure_id?: string; 
        internal_structure_id?: string; 
        regional_structure_id?: string; 
        region_id?: string;
        company_id?: string;
        company_structure_id?: string;
        purchasing_center_id?: string;
        domain?: string;
        /** "self": only this sector's users, without child sectors */
        sector_scope?: "self";
        is_active?: boolean; 
        search?: string;
        page?: number;
        limit?: number;
      } | void
    >({
      query: (params) =>
        params ? { url: "/users", params } : { url: "/users" },
      transformResponse: (response: any): User[] => response.data ?? [],
      providesTags: ["User"],
    }),

    /** ---------------------------
     * GET USER BY ID
     * --------------------------- */
    getUserById: builder.query<User, string>({
      query: (id) => `/users/${id}`,
      transformResponse: (response: any): User => response.data,
      providesTags: (_r, _e, id) => [{ type: "User", id }],
    }),

    /** ---------------------------
     * GET CURRENT USER PROFILE
     * --------------------------- */
    getProfile: builder.query<User, void>({
      query: () => `/users/profile/me`,
      transformResponse: (response: any): User => response.data,
      providesTags: ["User"],
    }),

    updateProfile: builder.mutation<User, UpdateProfilePayload>({
      query: (body) => ({
        url: `/users/profile/me`,
        method: "PATCH",
        body,
      }),
      transformResponse: (response: any): User => response.data,
      invalidatesTags: ["User"],
    }),

    /** ---------------------------
     * CREATE USER
     * --------------------------- */
    createUser: builder.mutation<User, CreateUserPayload>({
      query: (body) => ({
        url: "/users",
        method: "POST",
        body,
      }),
      transformResponse: (response: any): User => response.data,
      invalidatesTags: ["User"],
    }),

    /** ---------------------------
     * UPDATE USER
     * --------------------------- */
    updateUser: builder.mutation<User, { id: string; data: UpdateUserPayload }>(
      {
        query: ({ id, data }) => ({
          url: `/users/${id}`,
          method: "PUT",
          body: data,
        }),
        transformResponse: (response: any): User => response.data,
        invalidatesTags: (_r, _e, { id }) => [{ type: "User", id }, "User"],
      }
    ),

    /** ---------------------------
     * DELETE USER (SOFT DELETE)
     * --------------------------- */
    deleteUser: builder.mutation<{ message: string }, string>({
      query: (id) => ({
        url: `/users/${id}`,
        method: "DELETE",
      }),
      transformResponse: (response: any) => response,
      invalidatesTags: ["User"],
    }),

    /** ---------------------------
     * TOGGLE USER ACTIVE STATUS
     * --------------------------- */
    toggleUserStatus: builder.mutation<
      User,
      { id: string; data: ToggleUserStatusPayload }
    >({
      query: ({ id, data }) => ({
        url: `/users/${id}/toggle-status`,
        method: "PATCH",
        body: data,
      }),
      transformResponse: (response: any): User => response.data,
      invalidatesTags: (_r, _e, { id }) => [{ type: "User", id }, "User"],
    }),

    /** ---------------------------
     * RESET USER PASSWORD
     * --------------------------- */
    resetUserPassword: builder.mutation<{ message: string }, string>({
      query: (id) => ({
        url: `/users/${id}/reset-password`,
        method: "POST",
      }),
      transformResponse: (response: any) => response,
      invalidatesTags: ["User"],
    }),

    /** ---------------------------
     * GET USER TYPES
     * --------------------------- */
    getUserTypes: builder.query<UserType[], void>({
      query: () => "/users/types",
      transformResponse: (response: any): UserType[] => response.data ?? [],
      providesTags: ["User"],
    }),

    /** ---------------------------
     * GET USER POSITIONS
     * --------------------------- */
    getUserPositions: builder.query<UserPosition[], void>({
      query: () => "/users/positions",
      transformResponse: (response: any): UserPosition[] => response.data ?? [],
      providesTags: ["User"],
    }),

    /** ---------------------------
     * EXPORT USERS
     * --------------------------- */
    exportUsers: builder.mutation<Blob, void>({
      query: () => ({
        url: "/users/export",
        method: "GET",
        responseHandler: (response) => response.blob(), // <-- handle file
        cache: "no-cache",
      }),
    }),

    /** ---------------------------
     * CHANGE PASSWORD
     * --------------------------- */
    changePassword: builder.mutation<
      { success: boolean; message: string },
      { current_password: string; new_password: string; confirm_password: string; confirm_change: boolean }
    >({
      query: (body) => ({
        url: "/change-password",
        method: "PUT",
        body,
      }),
    }),

    /** ---------------------------
     * SUPER ADMIN: COMPANY USER REMOVAL & DELETION
     * --------------------------- */
    getCompanyUserRemovalSummary: builder.query<
      CompanyUserRemovalSummary,
      { id: string; company_id?: string }
    >({
      query: ({ id, company_id }) => ({
        url: `/users/${id}/company-removal-summary`,
        method: "GET",
        params: company_id ? { company_id } : undefined,
      }),
      transformResponse: (response: { success: boolean; data: CompanyUserRemovalSummary }) =>
        response.data,
    }),

    removeUserFromCompany: builder.mutation<
      any,
      { id: string; company_id: string; reason?: string }
    >({
      query: ({ id, company_id, reason }) => ({
        url: `/users/${id}/remove-from-company`,
        method: "POST",
        body: { company_id, reason },
      }),
      invalidatesTags: ["User"],
    }),

    deleteCompanyUserAccount: builder.mutation<
      any,
      { id: string; also_remove_other_companies?: boolean; reason?: string }
    >({
      query: ({ id, also_remove_other_companies, reason }) => ({
        url: `/users/${id}/company-account`,
        method: "DELETE",
        body: { also_remove_other_companies, reason },
      }),
      invalidatesTags: ["User"],
    }),
  }),
});

export interface CompanyUserRemovalSummary {
  user: {
    user_id: string;
    full_name: string;
    email: string;
    phone_number: string | null;
    is_active: boolean;
    last_login_at: string | null;
    primary_company_id: string | null;
  };
  companies: Array<{
    company_id: string;
    company_name: string;
    company_code: string;
    is_primary: boolean;
    is_active: boolean;
  }>;
  other_companies: Array<{
    company_id: string;
    company_name: string;
    company_code: string;
  }>;
  is_multi_company: boolean;
  reference_counts: {
    production_reports: number;
    document_reports: number;
    targets: number;
    amendments: number;
    approval_history: number;
    assignments: number;
    total: number;
  };
  planned_outcome: "hard_deleted" | "removed_kept_history";
  last_user_warnings: Array<{
    company_id: string;
    company_name: string;
    company_code: string;
  }>;
  account_delete_last_user_warnings: Array<{
    company_id: string;
    company_name: string;
    company_code: string;
  }>;
}

export const {
  useGetUsersQuery,
  useGetUserByIdQuery,
  useGetProfileQuery,
  useUpdateProfileMutation,
  useCreateUserMutation,
  useUpdateUserMutation,
  useDeleteUserMutation,
  useToggleUserStatusMutation,
  useResetUserPasswordMutation,
  useGetUserTypesQuery,
  useGetUserPositionsQuery,
  useExportUsersMutation,
  useChangePasswordMutation,
  useGetCompanyUserRemovalSummaryQuery,
  useRemoveUserFromCompanyMutation,
  useDeleteCompanyUserAccountMutation,
} = userApi;

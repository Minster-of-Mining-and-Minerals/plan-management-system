import { baseApi } from "../baseApi";
import type { Mineral, MineralCategory } from "../types/production";

export interface MineralPayload {
  name?: string;
  code?: string;
  mineral_category_id?: string | null;
  category?: string | null;
  unit_category_id?: string | null;
  base_unit_id?: string | null;
  default_reporting_unit_id?: string | null;
  supported_unit_ids?: string[];
  supported_units?: Array<{
    unit_id: string;
    conversion_factor_to_base: number;
    is_default_reporting_unit?: boolean;
    is_active?: boolean;
  }>;
  description?: string | null;
  is_active?: boolean;
  license_type_ids?: string[];
}

export interface MineralCategoryPayload {
  name?: string;
  code?: string;
  description?: string | null;
  is_active?: boolean;
}

const RELATED = [
  { type: "Minerals" as const, id: "LIST" },
  { type: "ProductionItems" as const, id: "LIST" },
  { type: "CompanyLicenses" as const, id: "LIST" },
];

export const mineralApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getMinerals: builder.query<
      Mineral[],
      { is_active?: boolean | string; search?: string; license_id?: string; license_type_id?: string } | void
    >({
      query: (params) => ({ url: "/minerals", method: "GET", params: params || {} }),
      transformResponse: (res: { data: Mineral[] }) => res.data,
      providesTags: [{ type: "Minerals", id: "LIST" }],
    }),
    createMineral: builder.mutation<Mineral, MineralPayload>({
      query: (body) => ({ url: "/minerals", method: "POST", body }),
      transformResponse: (res: { data: Mineral }) => res.data,
      invalidatesTags: RELATED,
    }),
    updateMineral: builder.mutation<Mineral, { id: string; data: MineralPayload }>({
      query: ({ id, data }) => ({ url: `/minerals/${id}`, method: "PUT", body: data }),
      transformResponse: (res: { data: Mineral }) => res.data,
      invalidatesTags: RELATED,
    }),
    deleteMineral: builder.mutation<{ success: boolean; message: string }, string>({
      query: (id) => ({ url: `/minerals/${id}`, method: "DELETE" }),
      invalidatesTags: RELATED,
    }),
    getMineralCategories: builder.query<MineralCategory[], { is_active?: boolean | string; search?: string } | void>({
      query: (params) => ({ url: "/mineral-categories", method: "GET", params: params || {} }),
      transformResponse: (res: { data: MineralCategory[] }) => res.data,
      providesTags: [{ type: "Minerals", id: "CATEGORIES" }],
    }),
    createMineralCategory: builder.mutation<MineralCategory, MineralCategoryPayload>({
      query: (body) => ({ url: "/mineral-categories", method: "POST", body }),
      transformResponse: (res: { data: MineralCategory }) => res.data,
      invalidatesTags: [...RELATED, { type: "Minerals", id: "CATEGORIES" }],
    }),
    updateMineralCategory: builder.mutation<MineralCategory, { id: string; data: MineralCategoryPayload }>({
      query: ({ id, data }) => ({ url: `/mineral-categories/${id}`, method: "PUT", body: data }),
      transformResponse: (res: { data: MineralCategory }) => res.data,
      invalidatesTags: [...RELATED, { type: "Minerals", id: "CATEGORIES" }],
    }),
    deleteMineralCategory: builder.mutation<{ success: boolean; message: string }, string>({
      query: (id) => ({ url: `/mineral-categories/${id}`, method: "DELETE" }),
      invalidatesTags: [...RELATED, { type: "Minerals", id: "CATEGORIES" }],
    }),
  }),
});

export const {
  useGetMineralsQuery,
  useCreateMineralMutation,
  useUpdateMineralMutation,
  useDeleteMineralMutation,
  useGetMineralCategoriesQuery,
  useCreateMineralCategoryMutation,
  useUpdateMineralCategoryMutation,
  useDeleteMineralCategoryMutation,
} = mineralApi;

import { baseApi } from "../baseApi";
import type { Mineral } from "../types/production";

export interface MineralPayload {
  name?: string;
  code?: string;
  category?: string | null;
  description?: string | null;
  is_active?: boolean;
  production_item_ids?: string[];
}

const RELATED = [
  { type: "Minerals" as const, id: "LIST" },
  { type: "ProductionItems" as const, id: "LIST" },
  { type: "CompanyLicenses" as const, id: "LIST" },
];

export const mineralApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getMinerals: builder.query<Mineral[], { is_active?: boolean | string; search?: string } | void>({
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
  }),
});

export const {
  useGetMineralsQuery,
  useCreateMineralMutation,
  useUpdateMineralMutation,
  useDeleteMineralMutation,
} = mineralApi;

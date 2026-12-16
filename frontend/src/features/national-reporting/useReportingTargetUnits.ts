import { useMemo } from "react";
import { useGetRegionsQuery, useGetExternalStructureQuery } from "@/redux/api/regionApi";
import { getReportingOwner } from "@/lib/reportingScope";
import type { Region } from "@/redux/types/region";

/**
 * Units a KPI can be assigned to:
 * federal -> active regions; a region / zone -> its active units directly below.
 */
export function useReportingTargetUnits(): { data: Region[]; isLoading: boolean } {
  const unitId = getReportingOwner();
  const federal = useGetRegionsQuery({ is_active: true }, { skip: !!unitId });
  const tree = useGetExternalStructureQuery(unitId || "", { skip: !unitId });

  const children = useMemo<Region[]>(
    () =>
      (tree.data?.children || [])
        .filter((c) => c.is_active)
        .map(
          (c) =>
            ({
              region_id: c.region_id,
              name: c.name,
              code: c.code,
              description: c.description,
              is_active: c.is_active,
              unit_level: c.unit_level,
              parent_region_id: c.parent_region_id,
              created_at: c.created_at || "",
              updated_at: c.created_at || "",
            }) as Region
        ),
    [tree.data]
  );

  if (unitId) return { data: children, isLoading: tree.isLoading };
  return { data: federal.data || [], isLoading: federal.isLoading };
}

import { useMemo } from "react";
import { useGetPerformanceColorThresholdsQuery } from "@/redux/api/performanceColorThresholdApi";
import { useGetRegionalPerformanceColorThresholdsQuery } from "@/redux/api/regionalPlanApi";
import { PerformanceColorThreshold } from "@/redux/types/performanceColorThreshold";
import { DEFAULT_PERFORMANCE_THRESHOLDS } from "@/utils/performanceColorUtils";

export function usePerformanceColorThresholds(regionId?: string): PerformanceColorThreshold[] {
  const { data: globalThresholds = [] } = useGetPerformanceColorThresholdsQuery(
    { is_active: true },
    { skip: false }
  );

  const { data: regionalThresholds = [] } = useGetRegionalPerformanceColorThresholdsQuery(
    { region_id: regionId as string },
    { skip: !regionId }
  );

  return useMemo(() => {
    const activeRegional = regionalThresholds.filter((t) => t.is_active !== false);
    if (regionId && activeRegional.length > 0) {
      return activeRegional as unknown as PerformanceColorThreshold[];
    }
    return globalThresholds.length > 0 ? globalThresholds : DEFAULT_PERFORMANCE_THRESHOLDS;
  }, [regionId, regionalThresholds, globalThresholds]);
}

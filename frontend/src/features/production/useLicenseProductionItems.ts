"use client";

import { useEffect, useMemo } from "react";
import { useGetMineralsQuery } from "@/redux/api/mineralApi";
import type { ProductionItem } from "@/redux/types/production";

const EMPTY: ProductionItem[] = [];

/**
 * Active Minerals & Production Items allowed for a license.
 * Reads from the unified /api/minerals endpoint filtered by license_id.
 */
export function useLicenseProductionItems(
  licenseId: string | undefined,
  selectedItemId: string,
  setSelectedItemId: (id: string) => void
) {
  const { data, isFetching } = useGetMineralsQuery(
    { license_id: licenseId || "", is_active: "true" },
    { skip: !licenseId }
  );

  const items = useMemo<ProductionItem[]>(() => {
    if (!licenseId || !data) return EMPTY;
    return data.map((m) => ({
      production_item_id: m.mineral_id,
      name: m.name,
      code: m.code,
      description: m.description,
      category: m.mineralCategory?.name || m.category,
      base_unit_id: m.base_unit_id || "",
      default_reporting_unit_id: m.default_reporting_unit_id || m.base_unit_id || null,
      is_active: m.is_active,
      baseUnit: m.baseUnit as any,
      defaultReportingUnit: m.defaultReportingUnit as any,
      supportedUnits: (m.supportedUnits || []).map((su) => ({
        item_unit_id: su.mineral_unit_id || su.unit_id,
        production_item_id: m.mineral_id,
        unit_id: su.unit_id,
        conversion_factor_to_base: Number(su.conversion_factor_to_base) || 1,
        is_default: su.is_default_reporting_unit,
        is_active: su.is_active,
        measurementUnit: su.unit as any,
        unit: su.unit as any,
      })),
    }));
  }, [licenseId, data]);

  useEffect(() => {
    if (isFetching) return;
    if (!items.some((i) => i.production_item_id === selectedItemId)) {
      setSelectedItemId(items[0]?.production_item_id || "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, isFetching]);

  return { items, isFetching };
}

export const NO_LICENSE_ITEMS_MESSAGE =
  "No minerals are attached to this license. Edit the license minerals under Mining Licenses & GIS or configure them under Minerals & Production Items.";

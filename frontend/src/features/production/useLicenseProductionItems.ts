"use client";

import { useEffect } from "react";
import { useGetProductionItemsQuery } from "@/redux/api/productionApi";
import type { ProductionItem } from "@/redux/types/production";

const EMPTY: ProductionItem[] = [];

/**
 * Active production items allowed for a license: only items linked to the
 * license's minerals. Keeps the selected item valid when the license changes.
 */
export function useLicenseProductionItems(
  licenseId: string | undefined,
  selectedItemId: string,
  setSelectedItemId: (id: string) => void
) {
  const { data, isFetching } = useGetProductionItemsQuery(
    { license_id: licenseId || "", is_active: "true" },
    { skip: !licenseId }
  );
  const items = licenseId ? data ?? EMPTY : EMPTY;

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
  "No production items are linked to this license's minerals. Edit the license minerals, or link items to the minerals under Minerals or Production Items.";

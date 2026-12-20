"use client";

import { useMemo } from "react";
import { SearchableSelect, type SelectOption } from "@/components/ui/searchable-select";
import { useGetMineralsQuery } from "@/redux/api/mineralApi";

interface MineralMultiSelectProps {
  value: string[];
  onChange: (ids: string[]) => void;
  licenseTypeId?: string | null;
  placeholder?: string;
  disabled?: boolean;
  error?: boolean;
}

/**
 * Multi-select of configured minerals. Filters by licenseTypeId when provided,
 * and keeps any already-selected inactive/legacy mineral so it can be kept or removed.
 */
export function MineralMultiSelect({
  value,
  onChange,
  licenseTypeId,
  placeholder,
  disabled,
  error,
}: MineralMultiSelectProps) {
  const needsLicenseType = licenseTypeId !== undefined && !licenseTypeId;

  const { data: licenseTypeMinerals = [], isFetching: isLoadingByType } = useGetMineralsQuery(
    licenseTypeId ? { license_type_id: licenseTypeId } : undefined,
    { skip: needsLicenseType }
  );
  const { data: allMinerals = [], isFetching: isLoadingAll } = useGetMineralsQuery(undefined, {
    skip: !licenseTypeId || value.length === 0,
  });

  const isLoading = isLoadingByType || (Boolean(licenseTypeId) && value.length > 0 && isLoadingAll);

  const options: SelectOption[] = useMemo(() => {
    if (needsLicenseType) return [];
    const merged = new Map<string, (typeof licenseTypeMinerals)[number]>();
    for (const m of licenseTypeMinerals) {
      merged.set(m.mineral_id, m);
    }
    for (const m of allMinerals) {
      if (value.includes(m.mineral_id) && !merged.has(m.mineral_id)) {
        merged.set(m.mineral_id, m);
      }
    }
    return Array.from(merged.values())
      .filter((m) => {
        if (value.includes(m.mineral_id)) return true;
        if (!m.is_active) return false;
        if (licenseTypeId) {
          const linkedTypes = (m.licenseTypes || []).map((lt) => lt.license_type_id);
          return linkedTypes.includes(licenseTypeId);
        }
        return true;
      })
      .map((m) => ({
        value: m.mineral_id,
        label: m.is_active ? m.name : `${m.name} (inactive)`,
        data: { description: m.category || undefined },
      }));
  }, [licenseTypeMinerals, allMinerals, value, licenseTypeId, needsLicenseType]);

  const selected = options.filter((o) => value.includes(o.value));

  return (
    <SearchableSelect
      isMulti
      value={selected}
      options={options}
      isDisabled={disabled || isLoading || needsLicenseType}
      error={error}
      placeholder={
        isLoading
          ? "Loading minerals..."
          : needsLicenseType
          ? "Select a license type first..."
          : placeholder || "Select minerals..."
      }
      onChange={(v) => onChange(((v as SelectOption[]) || []).map((o) => o.value))}
    />
  );
}

"use client";

import { useMemo } from "react";
import { SearchableSelect, type SelectOption } from "@/components/ui/searchable-select";
import { useGetMineralsQuery } from "@/redux/api/mineralApi";

interface MineralMultiSelectProps {
  value: string[];
  onChange: (ids: string[]) => void;
  placeholder?: string;
  disabled?: boolean;
  error?: boolean;
}

/**
 * Multi-select of configured minerals. Shows active minerals, plus any inactive
 * mineral that is already selected (so it can be kept or removed).
 */
export function MineralMultiSelect({ value, onChange, placeholder, disabled, error }: MineralMultiSelectProps) {
  const { data: minerals = [], isLoading } = useGetMineralsQuery();

  const options: SelectOption[] = useMemo(
    () =>
      minerals
        .filter((m) => m.is_active || value.includes(m.mineral_id))
        .map((m) => ({
          value: m.mineral_id,
          label: m.is_active ? m.name : `${m.name} (inactive)`,
          data: { description: m.category || undefined },
        })),
    [minerals, value]
  );

  const selected = options.filter((o) => value.includes(o.value));

  return (
    <SearchableSelect
      isMulti
      value={selected}
      options={options}
      isDisabled={disabled || isLoading}
      error={error}
      placeholder={isLoading ? "Loading minerals..." : placeholder || "Select minerals..."}
      onChange={(v) => onChange(((v as SelectOption[]) || []).map((o) => o.value))}
    />
  );
}

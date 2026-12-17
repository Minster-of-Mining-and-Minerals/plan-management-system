import type { StructurePreferences, UnitLevel } from "@/redux/types/region";

export interface ResolvedStructureLabels {
  externalStructureLabel: string;
  regionLabel: string;
  zoneLabel: string;
  woredaLabel: string;
  allowSubUnits: boolean;
}

export function resolveStructureLabels(
  prefs?: StructurePreferences | null
): ResolvedStructureLabels {
  const clean = (v: string | null | undefined, fallback: string) => {
    const s = typeof v === "string" ? v.trim() : "";
    return s || fallback;
  };
  return {
    externalStructureLabel: clean(prefs?.external_structure_label, "External Structure"),
    regionLabel: "Region",
    zoneLabel: clean(prefs?.zone_label, "Zone"),
    woredaLabel: clean(prefs?.woreda_label, "Woreda"),
    allowSubUnits: prefs?.allow_sub_units !== false,
  };
}

export function getUnitLevelLabel(
  level: UnitLevel | string | null | undefined,
  prefs?: StructurePreferences | null
): string {
  const labels = resolveStructureLabels(prefs);
  switch (level) {
    case "zone":
      return labels.zoneLabel;
    case "woreda":
      return labels.woredaLabel;
    case "region":
    default:
      return labels.regionLabel;
  }
}

export function pluralizeUnitLabel(label: string): string {
  const s = (label || "").trim();
  if (!s) return "";
  if (/[sxz]$/i.test(s) || /(ch|sh)$/i.test(s)) return `${s}es`;
  if (/[^aeiou]y$/i.test(s)) return `${s.slice(0, -1)}ies`;
  return `${s}s`;
}

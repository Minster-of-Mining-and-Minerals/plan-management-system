"use client";

import { useParams, useSearchParams } from "next/navigation";
import { NationalReportingView } from "@/features/national-reporting/NationalReportingView";
import { useGetRegionByIdQuery } from "@/redux/api/regionApi";

const PLURAL: Record<string, string> = { zone: "zones", woreda: "woredas" };

interface Props {
  defaultTab?: "dashboard" | "plans" | "assignments" | "submissions" | "configuration";
}

/**
 * A region's / zone's own reporting framework for the units directly below it.
 * Same screens as the federal National Reporting; the API is scoped to this unit.
 * Navigation between sections is handled by the collapsible "Regional KPI" sidebar menu.
 */
export function UnitReportingWorkspace({ defaultTab = "plans" }: Props) {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const { data: unit } = useGetRegionByIdQuery(params.id, { skip: !params.id });
  const activeTab = searchParams.get("tab") || defaultTab;
  const below = PLURAL[unit?.child_unit_level || "zone"] || "units below";

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
        <h1 className="text-xl font-bold text-foreground">Regional KPI</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Create {unit?.name ? `${unit.name}'s` : "your"} own reporting plans and KPIs, assign them with targets to your{" "}
          {below}, and follow what they report. Link a KPI to one assigned to you from above to add up the {below}&apos;
          results for it; otherwise the reporting stays separate.
        </p>
      </div>
      <NationalReportingView key={activeTab} defaultTab={activeTab} />
    </div>
  );
}

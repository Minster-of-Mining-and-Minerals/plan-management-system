"use client";

import { useSearchParams } from "next/navigation";
import { NationalReportingView } from "@/features/national-reporting/NationalReportingView";

interface Props {
  defaultTab?: "dashboard" | "plans" | "assignments" | "submissions" | "configuration";
}

/**
 * A region's / zone's own reporting framework for the units directly below it.
 * Same screens as the federal National Reporting; the API is scoped to this unit.
 * Navigation between sections is handled by the collapsible "Regional KPI" sidebar menu.
 */
export function UnitReportingWorkspace({ defaultTab = "plans" }: Props) {
  const searchParams = useSearchParams();
  const activeTab = searchParams.get("tab") || defaultTab;

  return <NationalReportingView key={activeTab} defaultTab={activeTab} />;
}

"use client";

import { useParams, useSearchParams } from "next/navigation";
import { useRouter, usePathname } from "@/i18n/navigation";
import { BarChart3, ClipboardList, Layers, Send, Settings2 } from "lucide-react";
import { NationalReportingView } from "@/features/national-reporting/NationalReportingView";
import { useGetRegionByIdQuery } from "@/redux/api/regionApi";
import { cn } from "@/lib/utils";

const TABS = [
  { id: "dashboard", label: "Dashboard", icon: BarChart3 },
  { id: "plans", label: "Plans & KPIs", icon: ClipboardList },
  { id: "assignments", label: "Assignments", icon: Layers },
  { id: "submissions", label: "Submissions", icon: Send },
  { id: "configuration", label: "Configuration", icon: Settings2 },
];

const PLURAL: Record<string, string> = { zone: "zones", woreda: "woredas" };

/**
 * A region's / zone's own reporting framework for the units directly below it.
 * Same screens as the federal National Reporting; the API is scoped to this unit.
 */
export function UnitReportingWorkspace() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { data: unit } = useGetRegionByIdQuery(params.id, { skip: !params.id });
  const tab = searchParams.get("tab") || "plans";
  const below = PLURAL[unit?.child_unit_level || "zone"] || "units below";

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
        <h1 className="text-xl font-bold text-foreground">Our Reporting</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Create {unit?.name ? `${unit.name}'s` : "your"} own reporting plans and KPIs, assign them with targets to your{" "}
          {below}, and follow what they report. Link a KPI to one assigned to you from above to add up the {below}&apos;
          results for it; otherwise the reporting stays separate.
        </p>
        <div className="mt-4 flex flex-wrap gap-2" role="tablist">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => router.replace(`${pathname}?tab=${t.id}` as any)}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="h-4 w-4" /> {t.label}
              </button>
            );
          })}
        </div>
      </div>
      <NationalReportingView key={tab} defaultTab={tab} />
    </div>
  );
}

"use client";

import React, { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { NationalPlansTab } from "./NationalPlansTab";
import { NationalRequirementsTab } from "./NationalRequirementsTab";
import { RegionalAssignmentsTab } from "./RegionalAssignmentsTab";
import { PublishedSubmissionsTab } from "./PublishedSubmissionsTab";
import { NationalDashboardTab } from "./NationalDashboardTab";
import { NationalReportingConfigView } from "./NationalReportingConfigView";
import type { NationalReportingPlan } from "@/redux/types/nationalReporting";
import { useGetNationalPlansQuery } from "@/redux/api/nationalReportingApi";

interface Props {
  defaultTab?: "plans" | "dashboard" | "requirements" | "assignments" | "submissions" | "configuration" | string;
}

export function NationalReportingView({ defaultTab = "plans" }: Props) {
  const searchParams = useSearchParams();
  const urlTab = searchParams.get("tab");
  const urlPlanId = searchParams.get("planId");

  const [selectedPlan, setSelectedPlan] = useState<NationalReportingPlan | null>(null);

  const { data: plans = [] } = useGetNationalPlansQuery();

  // If urlPlanId is present and selectedPlan is not yet set, resolve it
  const activePlan = useMemo(() => {
    if (selectedPlan) return selectedPlan;
    if (urlPlanId && plans.length > 0) {
      return plans.find((p) => p.plan_id === urlPlanId) || null;
    }
    return null;
  }, [selectedPlan, urlPlanId, plans]);

  const activeView = useMemo(() => {
    if (urlTab) return urlTab;
    return defaultTab;
  }, [urlTab, defaultTab]);

  return (
    <div className="space-y-6">
      {activeView === "plans" && !activePlan && (
        <NationalPlansTab onSelectPlan={(plan) => setSelectedPlan(plan)} />
      )}
      {activeView === "plans" && activePlan && (
        <NationalRequirementsTab
          planId={activePlan.plan_id}
          activePlan={activePlan}
          onBackToPlans={() => setSelectedPlan(null)}
        />
      )}
      {activeView === "requirements" && (
        <NationalRequirementsTab
          planId={activePlan?.plan_id}
          activePlan={activePlan}
          onBackToPlans={activePlan ? () => setSelectedPlan(null) : undefined}
        />
      )}
      {activeView === "assignments" && <RegionalAssignmentsTab />}
      {activeView === "submissions" && <PublishedSubmissionsTab />}
      {activeView === "dashboard" && <NationalDashboardTab />}
      {activeView === "configuration" && <NationalReportingConfigView />}
    </div>
  );
}

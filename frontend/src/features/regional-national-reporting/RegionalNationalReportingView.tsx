"use client";

import React, { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RegionalNationalPlansTab } from "./RegionalNationalPlansTab";
import { RegionalNationalDashboardTab } from "./RegionalNationalDashboardTab";
import { RegionalAssignedRequirementsTab } from "./RegionalAssignedRequirementsTab";
import { RegionalPublicationHistoryTab } from "./RegionalPublicationHistoryTab";
import { BarChart3, Layers, History, ShieldCheck, ListTree, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/hooks/usePermissions";
import { toast } from "sonner";
import type { NationalReportingPlan } from "@/redux/types/nationalReporting";

interface Props {
  regionId: string;
}

export function RegionalNationalReportingView({ regionId }: Props) {
  const [activeTab, setActiveTab] = useState("plans");
  const [selectedPlan, setSelectedPlan] = useState<NationalReportingPlan | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const { canAny } = usePermissions();
  const canExport = canAny([
    "REGIONAL_NATIONAL_REPORTING:EXPORT" as any,
    "REGIONAL_NATIONAL_REPORTING:MANAGE" as any,
  ]);

  const handleSelectPlan = (plan: NationalReportingPlan) => {
    setSelectedPlan(plan);
  };

  const handleExport = async () => {
    if (!regionId || isExporting) return;
    setIsExporting(true);
    try {
      const baseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";
      const token = typeof window !== "undefined" ? localStorage.getItem("authToken") : null;
      const qs = selectedPlan?.plan_id ? `?plan_id=${encodeURIComponent(selectedPlan.plan_id)}` : "";
      const res = await fetch(`${baseUrl}/regional/national-reporting/${regionId}/export${qs}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        throw new Error(errBody?.message || "Failed to export national reporting.");
      }
      const blob = await res.blob();
      const cd = res.headers.get("content-disposition") || "";
      const match = cd.match(/filename="?([^"]+)"?/i);
      const filename = match?.[1] || `national-reporting-${regionId}.xlsx`;
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success("National reporting exported successfully.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to export national reporting.");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-semibold text-xs tracking-wider uppercase">
            <ShieldCheck className="h-4 w-4" />
            National Reporting Integration
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 mt-1">
            National Reporting Mandates
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Select a master national plan container, review mandated KPIs, and transmit validated regional achievements to the Federal National Gateway.
          </p>
        </div>

        {canExport && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExport}
            disabled={isExporting}
            className="gap-1.5 shrink-0 border-emerald-300 text-emerald-800 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
          >
            <Download className="h-4 w-4" />
            <span>{isExporting ? "Exporting..." : "Export Excel"}</span>
          </Button>
        )}
      </div>

      {/* Navigation Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList>
          <TabsTrigger value="plans" className="gap-1.5">
            <ListTree className="h-4 w-4" />
            Plan Drafts & Containers
          </TabsTrigger>
          <TabsTrigger value="dashboard" className="gap-1.5">
            <BarChart3 className="h-4 w-4" />
            National Dashboard
          </TabsTrigger>
          <TabsTrigger value="assigned" className="gap-1.5">
            <Layers className="h-4 w-4" />
            Assigned KPIs & Mappings
          </TabsTrigger>
          <TabsTrigger value="history" className="gap-1.5">
            <History className="h-4 w-4" />
            Publication Receipts & History
          </TabsTrigger>
        </TabsList>

        <TabsContent value="plans" className="space-y-6 outline-none">
          {!selectedPlan ? (
            <RegionalNationalPlansTab
              regionId={regionId}
              onSelectPlan={handleSelectPlan}
            />
          ) : (
            <RegionalAssignedRequirementsTab
              regionId={regionId}
              planId={selectedPlan.plan_id}
              activePlan={selectedPlan}
              onBackToPlans={() => setSelectedPlan(null)}
            />
          )}
        </TabsContent>

        <TabsContent value="dashboard" className="space-y-6 outline-none">
          <RegionalNationalDashboardTab regionId={regionId} />
        </TabsContent>

        <TabsContent value="assigned" className="space-y-6 outline-none">
          <RegionalAssignedRequirementsTab
            regionId={regionId}
            planId={selectedPlan?.plan_id}
            activePlan={selectedPlan}
            onBackToPlans={selectedPlan ? () => setSelectedPlan(null) : undefined}
          />
        </TabsContent>

        <TabsContent value="history" className="space-y-6 outline-none">
          <RegionalPublicationHistoryTab regionId={regionId} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

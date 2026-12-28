"use client";

import React, { useState } from "react";
import { useGetShortTermPlansQuery, useGetShortTermAnalyticsQuery } from "@/redux/api/shortTermPlanApi";
import { useGetGovernmentStructuresQuery } from "@/redux/api/governmentStructureApi";
import { useStructureScope } from "@/hooks/useStructureScope";
import { usePermissions } from "@/hooks/usePermissions";
import { useGovernmentStructureListParams } from "@/hooks/useGovernmentStructureListParams";
import { ShortTermDashboardTab } from "./ShortTermDashboardTab";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Search } from "lucide-react";

export function ShortTermDashboardPageView() {
  const { isSuperAdmin } = useStructureScope();
  const { check } = usePermissions();
  const canReadGov = isSuperAdmin || check({ anyPermissions: ["GOVERNMENT_STRUCTURES:READ"] });
  const govListParams = useGovernmentStructureListParams({ is_active: true });
  const [sectorFilter, setSectorFilter] = useState<string>("all");
  const [planFilter, setPlanFilter] = useState<string>("all");
  const [periodScope, setPeriodScope] = useState<string>("full");
  const [performanceFilter, setPerformanceFilter] = useState<string>("all");
  const [nameFilter, setNameFilter] = useState<string>("");

  const { data: sectors = [] } = useGetGovernmentStructuresQuery(
    govListParams.params,
    { skip: govListParams.skip || !canReadGov }
  );
  const { data: plans = [] } = useGetShortTermPlansQuery({
    ...(sectorFilter !== "all" ? { government_structure_id: sectorFilter } : {}),
    for_dashboard: "1",
  });
  const { data: analytics } = useGetShortTermAnalyticsQuery({
    planId: planFilter !== "all" ? planFilter : undefined,
    government_structure_id: sectorFilter !== "all" ? sectorFilter : undefined,
    period_scope: periodScope,
  });

  const periodMonths = analytics?.period_options?.months || [];
  const periodDivisions = analytics?.period_options?.divisions || [];

  return (
    <div className="space-y-6 p-6 border rounded-lg w-full bg-white shadow">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-primary">
            Short-Term Plan Dashboard Analytics
          </h1>
          <p className="text-sm text-muted-foreground">
            Track reporting and target achievement across Sectors, Departments, Users, and KPIs.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3 min-w-0">
          {(isSuperAdmin || sectors.length > 1) && (
            <div className="w-52 max-w-full min-w-0">
              <Label className="text-xs text-slate-500">Sector</Label>
              <Select
                value={sectorFilter}
                onValueChange={(v) => {
                  setSectorFilter(v);
                  setPlanFilter("all");
                }}
              >
                <SelectTrigger className="h-9 w-full min-w-0 text-xs mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Sectors</SelectItem>
                  {sectors.map((s) => (
                    <SelectItem key={s.government_structure_id} value={s.government_structure_id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="w-64 max-w-full min-w-0">
            <Label className="text-xs text-slate-500">Short-Term Plan</Label>
            <Select
              value={planFilter}
              onValueChange={(v) => {
                setPlanFilter(v);
                setPeriodScope("full");
              }}
            >
              <SelectTrigger className="h-9 w-full min-w-0 text-xs mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Short-Term Plans</SelectItem>
                {plans.map((p) => (
                  <SelectItem key={p.short_term_plan_id} value={p.short_term_plan_id}>
                    {p.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="w-56 max-w-full min-w-0">
            <Label className="text-xs text-slate-500">Period (Cascade / Merge)</Label>
            <Select value={periodScope} onValueChange={setPeriodScope}>
              <SelectTrigger className="h-9 w-full min-w-0 text-xs mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="full">Full Plan (All Periods)</SelectItem>
                <SelectItem value="current_week">Current Week</SelectItem>
                <SelectItem value="current_month">Current Month (Merged)</SelectItem>
                {periodMonths.map((m) => (
                  <SelectItem key={m.value} value={m.value}>
                    {m.label}
                  </SelectItem>
                ))}
                {periodDivisions.map((d) => (
                  <SelectItem key={d.value} value={d.value}>
                    {d.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="w-48 max-w-full min-w-0">
            <Label className="text-xs text-slate-500">Performance Indicator</Label>
            <Select value={performanceFilter} onValueChange={setPerformanceFilter}>
              <SelectTrigger className="h-9 w-full min-w-0 text-xs mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Performance</SelectItem>
                <SelectItem value="excellent">Excellent (&ge; 100%)</SelectItem>
                <SelectItem value="good">Good (75% - 99%)</SelectItem>
                <SelectItem value="fair">Fair (50% - 74%)</SelectItem>
                <SelectItem value="poor">Poor (&lt; 50%)</SelectItem>
                <SelectItem value="pending">Pending / No Reports</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="w-64 max-w-full min-w-0">
            <Label className="text-xs text-slate-500">Filter by KPI Name / Code</Label>
            <div className="relative mt-1">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Search KPI title or code..."
                value={nameFilter}
                onChange={(e) => setNameFilter(e.target.value)}
                className="h-9 text-xs pl-8"
              />
            </div>
          </div>
        </div>
      </div>

      <ShortTermDashboardTab
        planId={planFilter !== "all" ? planFilter : undefined}
        sectorId={sectorFilter !== "all" ? sectorFilter : undefined}
        periodScope={periodScope}
        performanceFilter={performanceFilter}
        nameFilter={nameFilter}
      />
    </div>
  );
}

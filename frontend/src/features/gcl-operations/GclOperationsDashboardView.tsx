"use client";

import React, { useState } from "react";
import {
  Flame,
  Factory,
  Droplets,
  Truck,
  Package,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Activity,
  RefreshCw,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import Loading01 from "@/features/template/component/Loading/Loading01";
import {
  useGetGclDashboardQuery,
  useGetGclSitesQuery,
} from "@/redux/api/gclApi";
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

export function GclOperationsDashboardView({ producerId }: { producerId?: string }) {
  const [selectedSiteId, setSelectedSiteId] = useState<string>("all");
  const { data: sites = [] } = useGetGclSitesQuery(
    producerId ? { gcl_producer_id: producerId } : undefined
  );
  const {
    data: dashboard,
    isLoading,
    isFetching,
    refetch,
  } = useGetGclDashboardQuery({
    ...(producerId ? { producerId } : {}),
    ...(selectedSiteId !== "all" ? { site_id: selectedSiteId } : {}),
  });

  if (isLoading) return <Loading01 />;

  const kpis = dashboard?.kpis;
  const fmt = (v: number | null | undefined) =>
    v === null || v === undefined ? "—" : Number(v).toLocaleString();

  return (
    <div className="space-y-6">
      {/* Header & Site Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            GCL Production Dashboard
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Calub &amp; Hilala Natural Gas, LNG &amp; Condensate Operational Performance (Approved Records Only)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedSiteId}
            onChange={(e) => setSelectedSiteId(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs"
          >
            <option value="all">All Sites &amp; Facilities</option>
            {sites.map((s) => (
              <option key={s.site_id} value={s.site_id}>
                {s.name} ({s.code})
              </option>
            ))}
          </select>

          <Badge variant="outline" className="h-9 px-3 text-xs gap-1.5 font-mono">
            <Clock className="h-3.5 w-3.5 text-teal-600" />
            {dashboard?.reference_date
              ? `${dashboard.reference_date} (08:00–08:00)`
              : "08:00–08:00 Window"}
          </Badge>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="h-9 text-xs gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Workflow Status Strip (kept separate from approved totals per ToR Sec. 11.3) */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-muted-foreground font-medium">Report Workflow:</span>
        <Badge variant="secondary" className="text-[11px]">
          Draft: {dashboard?.workflow_summary?.draft ?? 0}
        </Badge>
        <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 text-[11px]">
          Pending Review: {dashboard?.workflow_summary?.submitted ?? 0}
        </Badge>
        <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 text-[11px]">
          Approved: {dashboard?.workflow_summary?.approved ?? 0}
        </Badge>
        <Badge variant="destructive" className="text-[11px]">
          Returned: {dashboard?.workflow_summary?.returned ?? 0}
        </Badge>
      </div>

      {/* Top 5 KPI Cards (CHPM ToR Annex B) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <Card className="border-t-4 border-t-sky-600">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Wellhead Gas Production
            </CardTitle>
            <Flame className="h-4 w-4 text-sky-600" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold font-mono">
              {fmt(kpis?.wellhead_gas_m3?.value)} <span className="text-xs font-normal">m³</span>
            </div>
            {kpis?.wellhead_gas_m3?.change_pct !== null && kpis?.wellhead_gas_m3?.change_pct !== undefined && (
              <p className="text-[11px] text-muted-foreground mt-1">
                {kpis.wellhead_gas_m3.change_pct >= 0 ? "+" : ""}
                {kpis.wellhead_gas_m3.change_pct}% vs. yesterday
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="border-t-4 border-t-emerald-600">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              LNG Produced
            </CardTitle>
            <Factory className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold font-mono">
              {fmt(kpis?.lng_produced_ton?.value)} <span className="text-xs font-normal">Ton</span>
            </div>
            {kpis?.lng_produced_ton?.change_pct !== null && kpis?.lng_produced_ton?.change_pct !== undefined && (
              <p className="text-[11px] text-muted-foreground mt-1">
                {kpis.lng_produced_ton.change_pct >= 0 ? "+" : ""}
                {kpis.lng_produced_ton.change_pct}% vs. yesterday
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="border-t-4 border-t-amber-500">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Condensate Produced
            </CardTitle>
            <Droplets className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold font-mono">
              {fmt(kpis?.condensate_produced_ton?.value)} <span className="text-xs font-normal">Ton</span>
            </div>
            {kpis?.condensate_produced_ton?.change_pct !== null && kpis?.condensate_produced_ton?.change_pct !== undefined && (
              <p className="text-[11px] text-muted-foreground mt-1">
                {kpis.condensate_produced_ton.change_pct >= 0 ? "+" : ""}
                {kpis.condensate_produced_ton.change_pct}% vs. yesterday
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="border-t-4 border-t-indigo-600">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              LNG Dispatched
            </CardTitle>
            <Truck className="h-4 w-4 text-indigo-600" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold font-mono">
              {fmt(kpis?.lng_dispatched_ton?.value)} <span className="text-xs font-normal">Ton</span>
            </div>
            {kpis?.lng_dispatched_ton?.change_pct !== null && kpis?.lng_dispatched_ton?.change_pct !== undefined && (
              <p className="text-[11px] text-muted-foreground mt-1">
                {kpis.lng_dispatched_ton.change_pct >= 0 ? "+" : ""}
                {kpis.lng_dispatched_ton.change_pct}% vs. yesterday
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="border-t-4 border-t-slate-600">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              LNG Inventory (Closing)
            </CardTitle>
            <Package className="h-4 w-4 text-slate-600" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold font-mono">
              {fmt(kpis?.lng_inventory_closing_ton?.value)} <span className="text-xs font-normal">Ton</span>
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              {kpis?.lng_inventory_closing_ton?.as_of_date
                ? `As of ${kpis.lng_inventory_closing_ton.as_of_date}`
                : "No approved snapshot"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Trend Chart + Monthly Summary Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="text-sm font-semibold">
              Daily Production Trend &mdash; LNG &amp; Condensate
            </CardTitle>
          </CardHeader>
          <CardContent className="h-[320px]">
            {!(dashboard?.trend?.length) ? (
              <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                No approved daily production records yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={dashboard.trend}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="report_date" tick={{ fontSize: 11 }} />
                  <YAxis yAxisId="left" tick={{ fontSize: 11 }} />
                  <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Bar yAxisId="left" dataKey="lng_produced_ton" name="LNG Produced (Ton)" fill="#0f766e" radius={[4, 4, 0, 0]} />
                  <Line yAxisId="right" type="monotone" dataKey="condensate_produced_ton" name="Condensate Produced (Ton)" stroke="#f59e0b" strokeWidth={2} />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="text-sm font-semibold">
              Monthly Production Summary (MTD &amp; YTD)
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-muted/50 border-b text-[11px] uppercase text-muted-foreground">
                  <tr>
                    <th className="py-2.5 px-3">Item</th>
                    <th className="py-2.5 px-2">Unit</th>
                    <th className="py-2.5 px-3 text-right">MTD</th>
                    <th className="py-2.5 px-3 text-right">YTD</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(dashboard?.monthly_summary || []).map((row) => (
                    <tr key={row.item} className="hover:bg-muted/20">
                      <td className="py-2 px-3 font-medium">{row.item}</td>
                      <td className="py-2 px-2 text-muted-foreground">{row.unit}</td>
                      <td className="py-2 px-3 text-right font-mono">{fmt(row.mtd)}</td>
                      <td className="py-2 px-3 text-right font-mono font-semibold">{fmt(row.ytd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row: Gas Utilization, Plant Operation, Recent Remarks */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-semibold">Gas Utilization (Latest Approved)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b">
              <span className="text-muted-foreground">Wellhead Total</span>
              <span className="font-mono font-bold">{fmt(dashboard?.gas_utilization?.total_m3)} m³</span>
            </div>
            <div className="flex justify-between py-1 border-b">
              <span className="text-muted-foreground">To LNG Plant</span>
              <span className="font-mono">{fmt(dashboard?.gas_utilization?.lng_plant_m3)} m³</span>
            </div>
            <div className="flex justify-between py-1 border-b">
              <span className="text-muted-foreground">To Crypto Mining / 10 MW</span>
              <span className="font-mono">{fmt(dashboard?.gas_utilization?.crypto_mining_m3)} m³</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-muted-foreground">Camp / Other</span>
              <span className="font-mono">
                {fmt((dashboard?.gas_utilization?.camp_m3 || 0) + (dashboard?.gas_utilization?.other_m3 || 0))} m³
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Activity className="h-4 w-4 text-teal-600" />
              Plant Operation
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-lg bg-muted/40">
                <div className="text-muted-foreground text-[10px]">Operating Hrs</div>
                <div className="text-sm font-bold font-mono mt-0.5">
                  {dashboard?.plant_operation?.operating_hours !== null && dashboard?.plant_operation?.operating_hours !== undefined
                    ? `${dashboard.plant_operation.operating_hours} hr`
                    : "Not reported"}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-muted/40">
                <div className="text-muted-foreground text-[10px]">Downtime</div>
                <div className="text-sm font-bold font-mono mt-0.5">
                  {dashboard?.plant_operation?.downtime_hours !== null && dashboard?.plant_operation?.downtime_hours !== undefined
                    ? `${dashboard.plant_operation.downtime_hours} hr`
                    : "Not reported"}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-muted/40">
                <div className="text-muted-foreground text-[10px]">Availability</div>
                <div className="text-sm font-bold font-mono mt-0.5">
                  {dashboard?.plant_operation?.availability_pct !== null && dashboard?.plant_operation?.availability_pct !== undefined
                    ? `${dashboard.plant_operation.availability_pct}%`
                    : "Not reported"}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-semibold">Recent Operations &amp; Remarks</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {!(dashboard?.recent_remarks?.length) ? (
              <p className="text-muted-foreground">No recent operational remarks recorded.</p>
            ) : (
              dashboard.recent_remarks.map((r) => (
                <div key={r.report_id} className="flex items-start gap-2 py-1.5 border-b last:border-0">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-mono text-[10px] text-muted-foreground">
                      {r.report_date} {r.site_name ? `• ${r.site_name}` : ""}
                    </div>
                    <p className="text-foreground">{r.remarks}</p>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

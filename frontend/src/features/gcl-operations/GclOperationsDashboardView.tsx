"use client";

import React, { useState, useMemo } from "react";
import {
  Flame,
  Factory,
  Droplets,
  Truck,
  Database,
  Clock,
  CheckCircle2,
  AlertTriangle,
  BarChart2,
  Settings,
  FileText,
  Calendar,
  Building2,
  RefreshCw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import Loading01 from "@/features/template/component/Loading/Loading01";
import {
  useGetGclDashboardQuery,
  useGetGclFacilitiesQuery,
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
  LabelList,
  PieChart,
  Pie,
  Cell,
} from "recharts";

export function GclOperationsDashboardView({ producerId }: { producerId?: string }) {
  const [selectedFacilityId, setSelectedFacilityId] = useState<string>("all");
  const [selectedPeriod, setSelectedPeriod] = useState<string>("today");
  const [approvalFilter, setApprovalFilter] = useState<string>("approved_only");
  const [negativeFilter, setNegativeFilter] = useState<string>("include");

  const { data: facilities = [] } = useGetGclFacilitiesQuery(
    producerId ? { producerId } : undefined
  );
  const {
    data: dashboard,
    isLoading,
    isFetching,
    refetch,
  } = useGetGclDashboardQuery({
    ...(producerId ? { producerId } : {}),
    ...(selectedFacilityId !== "all" ? { facility_id: selectedFacilityId } : {}),
    approval_filter: approvalFilter,
    negative_filter: negativeFilter,
  });

  const selectedFacilityLabel = useMemo(() => {
    if (selectedFacilityId === "all") return "Calub – LNG Plant (All Facilities)";
    const f = facilities.find((x) => x.facility_id === selectedFacilityId);
    return f ? `${f.name} (${f.code})` : "Calub – LNG Plant";
  }, [selectedFacilityId, facilities]);

  const gasUtilData = useMemo(() => {
    const gu = dashboard?.gas_utilization;
    if (!gu) return [];
    const items = [
      { name: "To LNG Plant", value: Number(gu.lng_plant_m3 || 0), color: "#16a34a" },
      { name: "To Crypto Mining", value: Number(gu.crypto_mining_m3 || 0), color: "#2563eb" },
    ];
    const campOther = Number(gu.camp_m3 || 0) + Number(gu.other_m3 || 0);
    if (campOther > 0) {
      items.push({ name: "Camp / Other", value: campOther, color: "#0ea5e9" });
    }
    return items.filter((i) => i.value > 0);
  }, [dashboard?.gas_utilization]);

  const gasUtilTotal = useMemo(
    () => gasUtilData.reduce((s, d) => s + d.value, 0) || Number(dashboard?.gas_utilization?.total_m3 || 0),
    [gasUtilData, dashboard?.gas_utilization]
  );

  if (isLoading) return <Loading01 />;

  const kpis = dashboard?.kpis;
  const fmt = (v: number | null | undefined, decimals = 2) => {
    if (v === null || v === undefined) return "—";
    return Number(v).toLocaleString(undefined, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  };
  const fmtInt = (v: number | null | undefined) => {
    if (v === null || v === undefined) return "—";
    return Number(v).toLocaleString(undefined, { maximumFractionDigits: 0 });
  };

  const renderDelta = (pct: number | null | undefined) => {
    if (pct === null || pct === undefined) {
      return <span className="text-[11px] text-slate-400">No prior day comparison</span>;
    }
    const positive = pct >= 0;
    return (
      <span
        className={`text-[11px] font-semibold flex items-center gap-1 ${
          positive ? "text-emerald-600" : "text-rose-600"
        }`}
      >
        <span>{positive ? "▲" : "▼"}</span>
        <span>
          {positive ? "+" : ""}
          {pct}% vs. yesterday
        </span>
      </span>
    );
  };

  return (
    <div className="space-y-5 bg-slate-50/60 dark:bg-transparent p-1 rounded-xl">
      {/* Top Header Bar matching Reference Template */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
            Production Dashboard
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {selectedFacilityLabel} &mdash; Operational Performance Overview
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Facility Selector Pill */}
          <div className="flex flex-col">
            <span className="text-[10px] font-medium text-slate-500 mb-1">Facility</span>
            <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 h-9 shadow-2xs">
              <Building2 className="h-3.5 w-3.5 text-slate-500 shrink-0" />
              <select
                value={selectedFacilityId}
                onChange={(e) => setSelectedFacilityId(e.target.value)}
                className="bg-transparent text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none pr-2"
              >
                <option value="all">All Facilities</option>
                {facilities.map((f) => (
                  <option key={f.facility_id} value={f.facility_id}>
                    {f.name} ({f.code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Period Selector Pill */}
          <div className="flex flex-col">
            <span className="text-[10px] font-medium text-slate-500 mb-1">Period</span>
            <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 h-9 shadow-2xs">
              <Calendar className="h-3.5 w-3.5 text-slate-500 shrink-0" />
              <select
                value={selectedPeriod}
                onChange={(e) => setSelectedPeriod(e.target.value)}
                className="bg-transparent text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none pr-2"
              >
                <option value="today">Today</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly (MTD)</option>
                <option value="ytd">YTD</option>
              </select>
            </div>
          </div>

          {/* Approval Scope Filter */}
          <div className="flex flex-col">
            <span className="text-[10px] font-medium text-slate-500 mb-1">Approval Scope</span>
            <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 h-9 shadow-2xs">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
              <select
                value={approvalFilter}
                onChange={(e) => setApprovalFilter(e.target.value)}
                className="bg-transparent text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none pr-2"
              >
                <option value="approved_only">Approved Only (Official)</option>
                <option value="all">All Statuses</option>
                <option value="unapproved">Unapproved Only</option>
                <option value="submitted">Submitted (Pending)</option>
                <option value="draft">Drafts Only</option>
                <option value="returned">Returned Only</option>
              </select>
            </div>
          </div>

          {/* Negative Values Filter */}
          <div className="flex flex-col">
            <span className="text-[10px] font-medium text-slate-500 mb-1">Negative Values</span>
            <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 h-9 shadow-2xs">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
              <select
                value={negativeFilter}
                onChange={(e) => setNegativeFilter(e.target.value)}
                className="bg-transparent text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none pr-2"
              >
                <option value="include">Include Negatives</option>
                <option value="exclude">Exclude Negatives</option>
                <option value="only_negative">Negatives Only</option>
              </select>
            </div>
          </div>

          {/* Operational Day Window Pill */}
          <div className="flex flex-col">
            <span className="text-[10px] font-medium text-transparent select-none mb-1">Window</span>
            <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 h-9 shadow-2xs text-xs">
              <Calendar className="h-3.5 w-3.5 text-slate-500" />
              <div className="leading-tight">
                <div className="font-semibold text-slate-800 dark:text-slate-200">
                  {dashboard?.reference_date || "Latest Approved"}
                </div>
                <div className="text-[10px] text-slate-500">(08:00 &ndash; 08:00)</div>
              </div>
            </div>
          </div>

          <div className="flex flex-col">
            <span className="text-[10px] font-medium text-transparent select-none mb-1">Sync</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
              className="h-9 text-xs gap-1.5 bg-white dark:bg-slate-900"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>
        </div>
      </div>

      {(approvalFilter !== "approved_only" || negativeFilter !== "include") && (
        <div className="rounded-lg border border-amber-300 bg-amber-50/80 dark:bg-amber-950/30 dark:border-amber-800 px-3.5 py-2 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            Custom aggregation filter active:{" "}
            <strong>{approvalFilter.replace("_", " ")}</strong> &middot;{" "}
            <strong>{negativeFilter.replace("_", " ")}</strong>. Official published totals use{" "}
            <strong>Approved Only</strong>.
          </span>
        </div>
      )}

      {/* Row 1: 5 KPI Cards (matching reference template) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        {/* 1. Wellhead Gas Production */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center shrink-0">
            <Flame className="h-5 w-5 text-blue-600" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-slate-500 truncate">
              Wellhead Gas Production
            </div>
            <div className="text-lg font-extrabold text-slate-900 dark:text-slate-100 mt-0.5 font-mono">
              {fmtInt(kpis?.wellhead_gas_m3?.value)} <span className="text-xs font-bold">m³</span>
            </div>
            <div className="mt-1">{renderDelta(kpis?.wellhead_gas_m3?.change_pct)}</div>
          </div>
        </div>

        {/* 2. LNG Produced */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-emerald-50 dark:bg-emerald-950/60 flex items-center justify-center shrink-0">
            <Factory className="h-5 w-5 text-emerald-600" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-slate-500 truncate">
              LNG Produced
            </div>
            <div className="text-lg font-extrabold text-slate-900 dark:text-slate-100 mt-0.5 font-mono">
              {fmt(kpis?.lng_produced_ton?.value)} <span className="text-xs font-bold">Ton</span>
            </div>
            <div className="mt-1">{renderDelta(kpis?.lng_produced_ton?.change_pct)}</div>
          </div>
        </div>

        {/* 3. Condensate Produced */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-amber-50 dark:bg-amber-950/60 flex items-center justify-center shrink-0">
            <Droplets className="h-5 w-5 text-amber-500" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-slate-500 truncate">
              Condensate Produced
            </div>
            <div className="text-lg font-extrabold text-slate-900 dark:text-slate-100 mt-0.5 font-mono">
              {fmt(kpis?.condensate_produced_ton?.value)} <span className="text-xs font-bold">Ton</span>
            </div>
            <div className="mt-1">{renderDelta(kpis?.condensate_produced_ton?.change_pct)}</div>
          </div>
        </div>

        {/* 4. LNG Dispatched */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-sky-50 dark:bg-sky-950/60 flex items-center justify-center shrink-0">
            <Truck className="h-5 w-5 text-sky-600" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-slate-500 truncate">
              LNG Dispatched
            </div>
            <div className="text-lg font-extrabold text-slate-900 dark:text-slate-100 mt-0.5 font-mono">
              {fmt(kpis?.lng_dispatched_ton?.value)} <span className="text-xs font-bold">Ton</span>
            </div>
            <div className="mt-1">{renderDelta(kpis?.lng_dispatched_ton?.change_pct)}</div>
          </div>
        </div>

        {/* 5. LNG Inventory (Closing) */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-amber-50 dark:bg-amber-950/60 flex items-center justify-center shrink-0">
            <Database className="h-5 w-5 text-amber-600" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-slate-500 truncate">
              LNG Inventory (Closing)
            </div>
            <div className="text-lg font-extrabold text-slate-900 dark:text-slate-100 mt-0.5 font-mono">
              {fmt(kpis?.lng_inventory_closing_ton?.value)} <span className="text-xs font-bold">Ton</span>
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              {kpis?.lng_inventory_closing_ton?.as_of_date
                ? `As of ${kpis.lng_inventory_closing_ton.as_of_date}`
                : "Closing Snapshot"}
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Daily Production Trend + Monthly Production Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Daily Production Trend */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
              <BarChart2 className="h-4 w-4 text-slate-600" />
              <span>Daily Production Trend &ndash; LNG &amp; Condensate</span>
            </div>
            <div className="flex items-center gap-4 text-[11px] text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-2.5 rounded-xs bg-blue-500 inline-block" />
                LNG Produced (Ton)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-2.5 rounded-xs bg-amber-400 inline-block" />
                Condensate Produced (Ton)
              </span>
            </div>
          </div>

          <div className="h-[290px]">
            {!(dashboard?.trend?.length) ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No approved daily production records yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={dashboard.trend} margin={{ top: 20, right: 16, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="report_date" tick={{ fontSize: 11, fill: "#64748b" }} />
                  <YAxis
                    yAxisId="left"
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    label={{ value: "LNG (Ton)", angle: -90, position: "insideLeft", style: { fontSize: 10, fill: "#64748b" } }}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    label={{ value: "Condensate (Ton)", angle: 90, position: "insideRight", style: { fontSize: 10, fill: "#64748b" } }}
                  />
                  <Tooltip />
                  <Bar yAxisId="left" dataKey="lng_produced_ton" name="LNG Produced (Ton)" fill="#3b82f6" barSize={28} radius={[4, 4, 0, 0]}>
                    <LabelList dataKey="lng_produced_ton" position="top" style={{ fontSize: 10, fontWeight: 700, fill: "#1e293b" }} />
                  </Bar>
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="condensate_produced_ton"
                    name="Condensate Produced (Ton)"
                    stroke="#f59e0b"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: "#f59e0b", stroke: "#ffffff", strokeWidth: 1.5 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Right: Monthly Production Summary */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
              <BarChart2 className="h-4 w-4 text-slate-600" />
              <span>Monthly Production Summary (MTD &amp; YTD)</span>
            </div>
            <Badge variant="outline" className="text-[10px]">Approved Only</Badge>
          </div>

          <div className="border rounded-lg overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100/80 dark:bg-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300 border-b">
                <tr>
                  <th className="py-2 px-3">Item</th>
                  <th className="py-2 px-2">Unit</th>
                  <th className="py-2 px-3 text-right">MTD</th>
                  <th className="py-2 px-3 text-right">YTD</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(dashboard?.monthly_summary || []).map((row) => {
                  const isLngRow = row.item === "LNG Produced";
                  const isCondensateRow = row.item === "Condensate Produced";
                  const rowBg = isLngRow
                    ? "bg-emerald-50/90 dark:bg-emerald-950/40 font-semibold"
                    : isCondensateRow
                    ? "bg-amber-50/90 dark:bg-amber-950/40 font-semibold"
                    : "hover:bg-slate-50/70 dark:hover:bg-slate-800/30";
                  return (
                    <tr key={row.item} className={rowBg}>
                      <td className="py-2 px-3 text-slate-800 dark:text-slate-200">{row.item}</td>
                      <td className="py-2 px-2 text-slate-500">{row.unit}</td>
                      <td className="py-2 px-3 text-right font-mono text-slate-800 dark:text-slate-200">
                        {fmt(row.mtd)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-slate-900 dark:text-slate-100">
                        {row.item.includes("Inventory") ? "—" : fmt(row.ytd)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Row 3: Gas Utilization Donut + Plant Operation + Recent Operations / Remarks */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* 1. Gas Utilization - Today */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100 mb-3">
            <Flame className="h-4 w-4 text-slate-600" />
            <span>Gas Utilization &ndash; Today</span>
          </div>

          {gasUtilData.length === 0 ? (
            <div className="h-44 flex items-center justify-center text-xs text-slate-400">
              No approved gas utilization data.
            </div>
          ) : (
            <div className="flex items-center gap-4">
              <div className="relative w-40 h-40 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={gasUtilData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={44}
                      outerRadius={68}
                      paddingAngle={2}
                    >
                      {gasUtilData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
                  <span className="text-xs font-extrabold font-mono text-slate-900 dark:text-slate-100">
                    {fmtInt(gasUtilTotal)}
                  </span>
                  <span className="text-[10px] text-slate-500">m³ Total Gas</span>
                </div>
              </div>

              <div className="space-y-3 text-xs flex-1 min-w-0">
                {gasUtilData.map((d) => {
                  const pct = gasUtilTotal > 0 ? ((d.value / gasUtilTotal) * 100).toFixed(1) : "0.0";
                  return (
                    <div key={d.name} className="space-y-0.5">
                      <div className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                        <span className="w-2.5 h-2.5 rounded-xs shrink-0" style={{ backgroundColor: d.color }} />
                        <span className="truncate">{d.name}</span>
                      </div>
                      <div className="font-mono text-[11px] text-slate-600 dark:text-slate-400 pl-4">
                        {fmtInt(d.value)} m³ ({pct}%)
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* 2. Plant Operation */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100 mb-3">
            <Settings className="h-4 w-4 text-slate-600" />
            <span>Plant Operation</span>
          </div>

          <div className="grid grid-cols-3 gap-2.5 h-[156px]">
            <div className="rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/50 p-3 flex flex-col items-center justify-center text-center">
              <div className="w-9 h-9 rounded-full bg-emerald-100 dark:bg-emerald-900/60 flex items-center justify-center mb-2">
                <Clock className="h-4.5 w-4.5 text-emerald-600" />
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-300">Operating Hours</div>
              <div className="text-sm font-extrabold font-mono text-slate-900 dark:text-slate-100 mt-1">
                {dashboard?.plant_operation?.operating_hours !== null && dashboard?.plant_operation?.operating_hours !== undefined
                  ? `${dashboard.plant_operation.operating_hours} hr`
                  : "Not reported"}
              </div>
            </div>

            <div className="rounded-xl bg-rose-50/80 dark:bg-rose-950/30 border border-rose-100 dark:border-rose-900/50 p-3 flex flex-col items-center justify-center text-center">
              <div className="w-9 h-9 rounded-full bg-rose-100 dark:bg-rose-900/60 flex items-center justify-center mb-2">
                <Clock className="h-4.5 w-4.5 text-rose-600" />
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-300">Downtime</div>
              <div className="text-sm font-extrabold font-mono text-slate-900 dark:text-slate-100 mt-1">
                {dashboard?.plant_operation?.downtime_hours !== null && dashboard?.plant_operation?.downtime_hours !== undefined
                  ? `${dashboard.plant_operation.downtime_hours} hr`
                  : "Not reported"}
              </div>
            </div>

            <div className="rounded-xl bg-sky-50/80 dark:bg-sky-950/30 border border-sky-100 dark:border-sky-900/50 p-3 flex flex-col items-center justify-center text-center">
              <div className="w-9 h-9 rounded-full bg-sky-100 dark:bg-sky-900/60 flex items-center justify-center mb-2">
                <BarChart2 className="h-4.5 w-4.5 text-blue-600" />
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-300">Plant Availability</div>
              <div className="text-sm font-extrabold font-mono text-slate-900 dark:text-slate-100 mt-1">
                {dashboard?.plant_operation?.availability_pct !== null && dashboard?.plant_operation?.availability_pct !== undefined
                  ? `${dashboard.plant_operation.availability_pct}%`
                  : "Not reported"}
              </div>
            </div>
          </div>
        </div>

        {/* 3. Recent Operations / Remarks */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
              <FileText className="h-4 w-4 text-slate-600" />
              <span>Recent Operations / Remarks</span>
            </div>
            <div className="flex items-center gap-1 text-[10px] text-slate-400">
              <span>Submitted: {dashboard?.workflow_summary?.submitted ?? 0}</span>
            </div>
          </div>

          <div className="space-y-2.5 text-xs">
            {!(dashboard?.recent_remarks?.length) ? (
              <p className="text-slate-400 py-8 text-center">
                No recent approved operational remarks recorded.
              </p>
            ) : (
              dashboard.recent_remarks.map((r) => {
                const isWarning = /interrupt|downtime|maint|stop|alert|issue/i.test(r.remarks);
                return (
                  <div key={r.report_id} className="flex items-start gap-2.5">
                    {isWarning ? (
                      <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <span className="text-slate-700 dark:text-slate-200">{r.remarks}</span>
                      <span className="ml-1.5 text-[10px] font-mono text-slate-400">
                        ({r.report_date})
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import { useState, useMemo } from "react";
import { Link } from "@/i18n/navigation";
import {
  Coins,
  Scale,
  DollarSign,
  Building2,
  HardHat,
  FileCheck2,
  CheckCircle2,
  AlertCircle,
  Clock,
  RefreshCw,
  Store,
  ChevronRight,
  TrendingUp,
  Sliders,
  Sparkles,
  Percent,
  Activity,
  Layers,
  MapPin,
  BarChart3,
  PieChart as PieChartIcon,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useGetFederalGoldOversightQuery,
  useGetGoldUnitsQuery,
} from "@/redux/api/goldApi";
import { useGetPurchasingCentersQuery } from "@/redux/api/purchasingCenterApi";
import { useGetRegionsQuery } from "@/redux/api/regionApi";
import Loading01 from "@/features/template/component/Loading/Loading01";
import { KpiCard } from "@/features/plan-management/dashboard/components/KpiCard";
import { AnalyticsPanel } from "@/features/plan-management/dashboard/components/AnalyticsPanel";
import {
  GoldUnitReportingMatrix,
  resolveConfiguredUnits,
  formatUnitVolume,
} from "./GoldUnitReportingMatrix";

/** Business dates are in Addis Ababa time (YYYY-MM-DD). */
function addisDate(offsetDays = 0): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Addis_Ababa",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

const RANGE_PRESETS: { key: string; label: string; range: () => [string, string] }[] = [
  { key: "today", label: "Today", range: () => [addisDate(), addisDate()] },
  { key: "7d", label: "Last 7 days", range: () => [addisDate(-6), addisDate()] },
  { key: "30d", label: "Last 30 days", range: () => [addisDate(-29), addisDate()] },
  {
    key: "month",
    label: "This month",
    range: () => {
      const today = addisDate();
      return [`${today.slice(0, 8)}01`, today];
    },
  },
];

export function FederalOversightView() {
  const [dateFrom, setDateFrom] = useState(() => addisDate());
  const [dateTo, setDateTo] = useState(() => addisDate());
  const [selectedRegionId, setSelectedRegionId] = useState<string>("all");
  const [selectedCenterId, setSelectedCenterId] = useState<string>("all");
  const [selectedUnitCode, setSelectedUnitCode] = useState<string>("GRAM");
  const [activeMetric, setActiveMetric] = useState<"volume" | "purchases" | "avg_ticket">("volume");
  const [sourcingMode, setSourcingMode] = useState<"period" | "all_time">("period");
  const [overviewDisplayMode, setOverviewDisplayMode] = useState<"period" | "cumulative">("period");

  const { data: allRegions = [] } = useGetRegionsQuery();
  const topRegions = useMemo(() => {
    const filtered = allRegions.filter((r: any) => !r.unit_level || r.unit_level === "region");
    return filtered.length > 0 ? filtered : allRegions;
  }, [allRegions]);
  const { data: allCenters = [] } = useGetPurchasingCentersQuery();
  const filteredCenterOptions = useMemo(() => {
    if (selectedRegionId === "all") return allCenters;
    if (selectedRegionId === "unassigned") return allCenters.filter((c) => !c.region_id);
    return allCenters.filter((c) => c.region_id === selectedRegionId);
  }, [allCenters, selectedRegionId]);
  const { data: dbUnits = [] } = useGetGoldUnitsQuery({ operation: "gold_operation" });

  const { data, isLoading, isFetching, refetch } = useGetFederalGoldOversightQuery({
    date_from: dateFrom || undefined,
    date_to: dateTo || dateFrom || undefined,
    region_id: selectedRegionId !== "all" ? selectedRegionId : undefined,
    purchasing_center_id: selectedCenterId !== "all" ? selectedCenterId : undefined,
  });

  const selectedCenter = useMemo(
    () => allCenters.find((c) => c.purchasing_center_id === selectedCenterId),
    [allCenters, selectedCenterId]
  );

  const configuredUnits = useMemo(
    () => resolveConfiguredUnits(data?.configured_units || dbUnits),
    [data?.configured_units, dbUnits]
  );

  const currentUnit = useMemo(() => {
    if (selectedUnitCode === "all") {
      return configuredUnits.find((u) => u.is_canonical_base) || configuredUnits[0];
    }
    return (
      configuredUnits.find((u) => u.code.toUpperCase() === selectedUnitCode.toUpperCase()) ||
      configuredUnits[0]
    );
  }, [configuredUnits, selectedUnitCode]);

  const unitFactor = currentUnit?.conversion_factor || 1.0;
  const unitSymbol = currentUnit?.symbol || "g";
  const unitName = currentUnit?.name || "Gram";

  const overview = data?.overview;
  const today = data?.today;
  const sellerDistribution = data?.seller_distribution;
  const periodSellerDistribution = data?.period_seller_distribution;
  const centers = data?.centers || [];

  const isSingleDay = !today?.days || today.days <= 1;
  const periodFrom = today?.date_from ?? today?.business_date ?? dateFrom;
  const periodTo = today?.date_to ?? periodFrom;
  const periodLabel = isSingleDay ? periodFrom : `${periodFrom} → ${periodTo}`;
  const periodPrefix = isSingleDay && periodFrom === addisDate() ? "Today's" : "Period";
  const activePreset = RANGE_PRESETS.find((preset) => {
    const [from, to] = preset.range();
    return from === dateFrom && to === dateTo;
  })?.key;

  const applyPreset = (range: () => [string, string]) => {
    const [from, to] = range();
    setDateFrom(from);
    setDateTo(to);
  };

  // Recharts Center Comparison Data (converted to active reporting unit)
  // Statistical calculations (respects active reporting unit)
  const statisticalMetrics = useMemo(() => {
    const totalGrams = parseFloat(String(today?.canonical_quantity || 0));
    const totalPurchases = today?.purchases_count || 0;
    const days = Math.max(today?.days || 1, 1);

    const convertedTotalVolume = totalGrams / unitFactor;
    const avgTransactionWeight = totalPurchases > 0 ? (convertedTotalVolume / totalPurchases) : 0;
    const dailyVolumePace = convertedTotalVolume / days;

    // Top Center by Volume
    const sortedCenters = [...centers].sort((a, b) => (b.today_quantity_canonical || 0) - (a.today_quantity_canonical || 0));
    const topCenter = sortedCenters[0] || null;
    const topCenterVolume = parseFloat(String(topCenter?.today_quantity_canonical || 0)) / unitFactor;
    const topCenterShare = totalGrams > 0 ? (((topCenterVolume * unitFactor) / totalGrams) * 100).toFixed(1) : "0";

    // ASM Share in current distribution
    const dist = sourcingMode === "period" && periodSellerDistribution
      ? periodSellerDistribution
      : sellerDistribution;
    const companyGrams = parseFloat(String(dist?.company?.canonical_quantity || 0));
    const asmGrams = parseFloat(String(dist?.asm?.canonical_quantity || 0));
    const allGrams = companyGrams + asmGrams || 1;
    const asmSharePct = ((asmGrams / allGrams) * 100).toFixed(1);

    // Active centers reporting purchases in period
    const activeReportingCenters = centers.filter((c) => (c.today_purchases || 0) > 0).length;

    const volumeDecimals = unitFactor >= 1000 ? 3 : 2;

    return {
      avgTransactionWeight: avgTransactionWeight.toFixed(volumeDecimals),
      dailyVolumePace: dailyVolumePace.toLocaleString(undefined, { minimumFractionDigits: volumeDecimals, maximumFractionDigits: volumeDecimals + 1 }),
      topCenterName: topCenter ? topCenter.name : "N/A",
      topCenterVolume: topCenterVolume.toLocaleString(undefined, { minimumFractionDigits: volumeDecimals, maximumFractionDigits: volumeDecimals + 1 }),
      topCenterShare,
      asmSharePct,
      activeReportingCenters,
      totalCenters: centers.length,
    };
  }, [today, centers, sourcingMode, periodSellerDistribution, sellerDistribution, unitFactor]);

  return (
    <div className="space-y-6">
      {/* ----------------- TOP HEADER ----------------- */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground flex items-center gap-2.5">
              <Coins className="h-7 w-7 text-amber-500" />
              Federal Gold Purchasing Oversight
            </h1>
            {selectedCenter && (
              <Badge variant="outline" className="border-amber-500/40 text-amber-700 dark:text-amber-300 bg-amber-500/10 text-xs py-0.5 px-2">
                {selectedCenter.name}
              </Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            {selectedCenter
              ? `Filtered view for ${selectedCenter.name} (${selectedCenter.code}) — monitoring scoped transactions and analytics.`
              : "Centralized monitoring of purchasing center operations, canonical volume rollups, and daily report completion."}
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Region Filter Selector */}
          <div className="flex items-center gap-1.5 bg-card border border-border rounded-xl px-2.5 py-1 shadow-xs">
            <MapPin className="h-4 w-4 text-emerald-500 shrink-0" />
            <Select
              value={selectedRegionId}
              onValueChange={(val) => {
                setSelectedRegionId(val);
                setSelectedCenterId("all");
              }}
            >
              <SelectTrigger className="h-8 border-none p-0 text-xs shadow-none focus:ring-0 focus-visible:ring-0 w-[160px] sm:w-[180px]">
                <SelectValue placeholder="All Regions" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Regions</SelectItem>
                <SelectItem value="unassigned">Unassigned Region</SelectItem>
                {topRegions.map((reg: any) => (
                  <SelectItem key={reg.region_id} value={reg.region_id}>
                    {reg.name} {reg.code ? `(${reg.code})` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Global Center Selector Filter */}
          <div className="flex items-center gap-1.5 bg-card border border-border rounded-xl px-2.5 py-1 shadow-xs">
            <Store className="h-4 w-4 text-amber-500 shrink-0" />
            <Select value={selectedCenterId} onValueChange={setSelectedCenterId}>
              <SelectTrigger className="h-8 border-none p-0 text-xs shadow-none focus:ring-0 focus-visible:ring-0 w-[180px] sm:w-[210px]">
                <SelectValue placeholder="All Purchasing Centers" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Purchasing Centers</SelectItem>
                {filteredCenterOptions.map((c) => (
                  <SelectItem key={c.purchasing_center_id} value={c.purchasing_center_id}>
                    {c.name} ({c.code})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Unit Filter Selector */}
          <div className="flex items-center gap-1.5 bg-card border border-border rounded-xl px-2.5 py-1 shadow-xs">
            <Scale className="h-4 w-4 text-amber-500 shrink-0" />
            <Select value={selectedUnitCode} onValueChange={setSelectedUnitCode}>
              <SelectTrigger className="h-8 border-none p-0 text-xs shadow-none focus:ring-0 focus-visible:ring-0 w-[140px] sm:w-[160px]">
                <SelectValue placeholder="Unit: Gram (g)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="GRAM">Gram (g)</SelectItem>
                <SelectItem value="KG">Kilogram (kg)</SelectItem>
                {configuredUnits
                  .filter((u) => u.code.toUpperCase() !== "GRAM" && u.code.toUpperCase() !== "KG")
                  .map((u) => (
                    <SelectItem key={u.code} value={u.code.toUpperCase()}>
                      {u.name} ({u.symbol})
                    </SelectItem>
                  ))}
                <SelectItem value="all">All Configured Units</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-1 bg-card border border-border rounded-xl p-1 shadow-xs flex-wrap">
            {RANGE_PRESETS.map((preset) => (
              <Button
                key={preset.key}
                type="button"
                size="sm"
                variant={activePreset === preset.key ? "default" : "ghost"}
                className="h-8 px-2.5 text-xs"
                onClick={() => applyPreset(preset.range)}
              >
                {preset.label}
              </Button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 bg-card border border-border rounded-xl px-2 py-1 shadow-xs">
            <span className="text-[11px] font-medium text-muted-foreground">From</span>
            <Input
              type="date"
              value={dateFrom}
              max={dateTo || undefined}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-8 border-none text-xs w-36 shadow-none focus-visible:ring-0"
              aria-label="From date"
            />
            <span className="text-[11px] font-medium text-muted-foreground">To</span>
            <Input
              type="date"
              value={dateTo}
              min={dateFrom || undefined}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-8 border-none text-xs w-36 shadow-none focus-visible:ring-0"
              aria-label="To date"
            />
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="gap-1.5 h-10 rounded-xl"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>

          <Button asChild size="sm" className="gap-1.5 h-10 rounded-xl">
            <Link href="/admin/gold-operations/reports">
              <FileCheck2 className="h-4 w-4" /> Daily Report Monitoring
            </Link>
          </Button>
        </div>
      </div>

      {/* ----------------- MULTI-UNIT REPORTING & CONVERSION MATRIX ----------------- */}
      <GoldUnitReportingMatrix
        canonicalGramsPeriod={today?.canonical_quantity || 0}
        canonicalGramsAllTime={overview?.total_quantity_canonical || 0}
        configuredUnits={configuredUnits}
        unitBreakdown={data?.unit_breakdown || []}
        selectedUnitCode={selectedUnitCode}
        onSelectUnit={setSelectedUnitCode}
        periodLabel={periodLabel}
        showCardsGrid={selectedUnitCode === "all"}
      />

      {/* ----------------- TODAY'S NATIONAL PERFORMANCE ----------------- */}
      <div className="space-y-4">
        <h3 className="text-base font-bold text-foreground">
          {periodPrefix === "Today's" ? "Today's" : "Selected Period"} National Performance ({periodLabel}
          {!isSingleDay ? `, ${today?.days} days` : ""})
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            title={`${periodPrefix} Nationwide Purchases`}
            value={today?.purchases_count?.toLocaleString() || "0"}
            subtitle={isSingleDay ? "Transactions completed on this day" : "Transactions completed in the period"}
            icon={Coins}
            accent="primary"
          />
          <KpiCard
            title={`${periodPrefix} Canonical Volume`}
            value={`${formatUnitVolume(today?.canonical_quantity || 0, currentUnit)} ${unitSymbol}`}
            subtitle={`Standardized weight in ${unitName}`}
            icon={Scale}
            accent="success"
          />
          <KpiCard
            title={`${periodPrefix} Canonical Grams`}
            value={`${parseFloat(String(today?.canonical_quantity || 0)).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })} g`}
            subtitle="Standard baseline intake"
            icon={Coins}
            accent="warning"
          />
          <KpiCard
            title="Daily Reporting Completion"
            value={`${today?.reporting_completion_rate || 0}%`}
            subtitle={
              isSingleDay
                ? `${today?.submitted_reports_count || 0} of ${overview?.active_centers || 0} centers submitted`
                : `${today?.submitted_reports_count || 0} of ${today?.expected_reports || 0} daily reports submitted`
            }
            icon={FileCheck2}
            accent={Number(today?.reporting_completion_rate || 0) >= 80 ? "success" : "info"}
          />
        </div>
      </div>


      {/* ----------------- DYNAMIC NATIONWIDE ROLLUPS & OVERVIEW SECTION ----------------- */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-foreground flex items-center gap-2">
              <Layers className="h-5 w-5 text-amber-500" />
              {overviewDisplayMode === "period"
                ? `Period Operational Rollups (${periodLabel})`
                : "Cumulative All-Time Nationwide Overview"}
            </h3>
            <p className="text-xs text-muted-foreground">
              {overviewDisplayMode === "period"
                ? "Live consolidated performance and run-rate metrics matching current date filter"
                : "Historical aggregate metrics spanning the entire lifecycle of all registered centers"}
            </p>
          </div>

          <div className="flex items-center gap-1 bg-muted/50 p-1 rounded-xl border border-border shrink-0">
            <button
              type="button"
              onClick={() => setOverviewDisplayMode("period")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                overviewDisplayMode === "period"
                  ? "bg-background text-foreground shadow-xs border border-border"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Period Analytics
            </button>
            <button
              type="button"
              onClick={() => setOverviewDisplayMode("cumulative")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                overviewDisplayMode === "cumulative"
                  ? "bg-background text-foreground shadow-xs border border-border"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Cumulative All-Time
            </button>
          </div>
        </div>

        {overviewDisplayMode === "period" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard
              title="Active Center Participation"
              value={`${statisticalMetrics.activeReportingCenters} of ${statisticalMetrics.totalCenters}`}
              subtitle={`${((statisticalMetrics.activeReportingCenters / Math.max(statisticalMetrics.totalCenters, 1)) * 100).toFixed(0)}% centers active in period`}
              icon={Store}
              accent="primary"
            />
            <KpiCard
              title={`Period Canonical Gold (${unitSymbol})`}
              value={`${formatUnitVolume(today?.canonical_quantity || 0, currentUnit)} ${unitSymbol}`}
              subtitle={`Daily pace: ~${statisticalMetrics.dailyVolumePace} ${unitSymbol}/day`}
              icon={Scale}
              accent="success"
            />
            <KpiCard
              title="Period Canonical Grams"
              value={`${parseFloat(String(today?.canonical_quantity || 0)).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })} g`}
              subtitle="Base metric in standard grams"
              icon={Coins}
              accent="warning"
            />
            <KpiCard
              title="Period Transactions"
              value={`${today?.purchases_count?.toLocaleString() || "0"}`}
              subtitle={`Mean size: ${statisticalMetrics.avgTransactionWeight} ${unitSymbol} / purchase`}
              icon={Coins}
              accent="info"
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard
              title="Active Purchasing Centers"
              value={`${overview?.active_centers || 0}`}
              subtitle={`${overview?.total_centers || 0} total registered outposts`}
              icon={Store}
              accent="primary"
            />
            <KpiCard
              title={`Total Gold Acquired (${unitSymbol})`}
              value={`${formatUnitVolume(overview?.total_quantity_canonical || 0, currentUnit)} ${unitSymbol}`}
              subtitle={`All-time canonical volume in ${unitName}`}
              icon={Scale}
              accent="success"
            />
            <KpiCard
              title="Cumulative Canonical Grams"
              value={`${parseFloat(String(overview?.total_quantity_canonical || 0)).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })} g`}
              subtitle="All-time standard grams acquired"
              icon={TrendingUp}
              accent="warning"
            />
            <KpiCard
              title="Total Purchases"
              value={overview?.total_purchases?.toLocaleString() || "0"}
              subtitle="Cumulative verified receipts"
              icon={Coins}
              accent="info"
            />
          </div>
        )}
      </div>

      {/* ----------------- VISUAL ANALYTICS: BAR GRAPHS, REGIONAL & TREND CHARTS ----------------- */}
      {(() => {
        const isCum = overviewDisplayMode === "cumulative";
        const activeUnit =
          configuredUnits.find((u) => u.code.toUpperCase() === selectedUnitCode) ||
          configuredUnits[0];
        const factor = activeUnit?.conversion_factor || 1;
        const unitLabel = activeUnit?.symbol || "g";

        const regionChartData = (data?.region_breakdown || []).map((r) => {
          const rawVol = isCum ? r.total_quantity_canonical : r.today_quantity_canonical;
          const vol = Number((rawVol / factor).toFixed(3));
          const amt = isCum ? r.total_amount : r.today_amount;
          const count = isCum ? r.total_purchases : r.today_purchases;
          return {
            name: r.region_name,
            volume: vol,
            amountM: Number((amt / 1_000_000).toFixed(3)),
            purchases: count,
            centers: r.centers_count,
          };
        });

        const centerChartData = (data?.centers || [])
          .map((c) => {
            const rawVol = isCum ? c.total_quantity_canonical : c.today_quantity_canonical;
            return {
              name: c.code || c.name,
              fullName: c.name,
              region: c.region_name || "Unassigned",
              volume: Number((rawVol / factor).toFixed(3)),
              purchases: isCum ? c.total_purchases : c.today_purchases,
            };
          })
          .sort((a, b) => b.volume - a.volume)
          .slice(0, 12);

        const trendChartData = (data?.daily_trend || []).map((d) => ({
          date: d.date.slice(5),
          company: Number((d.company_quantity / factor).toFixed(3)),
          asm: Number((d.asm_quantity / factor).toFixed(3)),
          total: Number((d.canonical_quantity / factor).toFixed(3)),
          purchases: d.purchases_count,
        }));

        const PIE_COLORS = [
          "#f59e0b",
          "#10b981",
          "#3b82f6",
          "#8b5cf6",
          "#ef4444",
          "#06b6d4",
          "#ec4899",
          "#84cc16",
        ];

        const nonZeroRegionPie = regionChartData.filter((r) => r.volume > 0);

        return (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Chart 1: Regional Gold Volume Bar Graph */}
            <AnalyticsPanel
              title={`Gold Volume by Region (${unitLabel})`}
              description={`${isCum ? "Cumulative all-time" : "Selected period"} volume across regions`}
            >
              {regionChartData.length === 0 ? (
                <div className="h-[260px] flex items-center justify-center text-xs text-muted-foreground">
                  No regional gold data available.
                </div>
              ) : (
                <div className="h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={regionChartData} margin={{ top: 10, right: 16, left: 0, bottom: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip
                        formatter={(val: any, name: string) =>
                          name === "volume"
                            ? [`${Number(val).toLocaleString()} ${unitLabel}`, `Volume (${unitLabel})`]
                            : [val, name]
                        }
                      />
                      <Legend />
                      <Bar
                        dataKey="volume"
                        name={`Volume (${unitLabel})`}
                        fill="#f59e0b"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </AnalyticsPanel>

            {/* Chart 2: Regional Share Donut Chart */}
            <AnalyticsPanel
              title="Regional Gold Share"
              description={`Share of total ${isCum ? "cumulative" : "period"} volume by region`}
            >
              {nonZeroRegionPie.length === 0 ? (
                <div className="h-[260px] flex items-center justify-center text-xs text-muted-foreground">
                  No regional volume recorded for the selected scope.
                </div>
              ) : (
                <div className="h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={nonZeroRegionPie}
                        dataKey="volume"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={55}
                        outerRadius={90}
                        paddingAngle={3}
                      >
                        {nonZeroRegionPie.map((_, idx) => (
                          <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(val: any) => [`${Number(val).toLocaleString()} ${unitLabel}`, "Volume"]}
                      />
                      <Legend wrapperStyle={{ fontSize: "11px" }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </AnalyticsPanel>

            {/* Chart 3: Purchasing Center Performance Bar Chart */}
            <AnalyticsPanel
              title={`Purchasing Center Comparison (${unitLabel})`}
              description="Top purchasing centers ranked by acquired gold volume"
            >
              {centerChartData.length === 0 ? (
                <div className="h-[260px] flex items-center justify-center text-xs text-muted-foreground">
                  No purchasing center activity for this filter.
                </div>
              ) : (
                <div className="h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={centerChartData} margin={{ top: 10, right: 16, left: 0, bottom: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip
                        formatter={(val: any, name: string) =>
                          name === "volume"
                            ? [`${Number(val).toLocaleString()} ${unitLabel}`, `Volume (${unitLabel})`]
                            : [val, "Transactions"]
                        }
                      />
                      <Legend />
                      <Bar
                        dataKey="volume"
                        name={`Volume (${unitLabel})`}
                        fill="#10b981"
                        radius={[6, 6, 0, 0]}
                      />
                      <Bar
                        dataKey="purchases"
                        name="Purchases"
                        fill="#3b82f6"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </AnalyticsPanel>

            {/* Chart 4: Daily Sourcing Trend (Company vs ASM) */}
            <AnalyticsPanel
              title={`Daily Gold Sourcing Trend (${unitLabel})`}
              description="Company vs ASM volume across the selected date range"
            >
              {trendChartData.length === 0 ? (
                <div className="h-[260px] flex items-center justify-center text-xs text-muted-foreground">
                  No daily trend data in this range.
                </div>
              ) : (
                <div className="h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={trendChartData} margin={{ top: 10, right: 16, left: 0, bottom: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip
                        formatter={(val: any, name: string) => [
                          `${Number(val).toLocaleString()} ${unitLabel}`,
                          name,
                        ]}
                      />
                      <Legend />
                      <Area
                        type="monotone"
                        dataKey="company"
                        name={`Company (${unitLabel})`}
                        stackId="1"
                        stroke="#3b82f6"
                        fill="#3b82f6"
                        fillOpacity={0.35}
                      />
                      <Area
                        type="monotone"
                        dataKey="asm"
                        name={`ASM (${unitLabel})`}
                        stackId="1"
                        stroke="#f59e0b"
                        fill="#f59e0b"
                        fillOpacity={0.35}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </AnalyticsPanel>
          </div>
        );
      })()}

      {/* ----------------- QUICK NAVIGATION & OVERSIGHT REGISTERS ----------------- */}
      <AnalyticsPanel
        title="Quick Navigation & Gold Operations Management"
        description="Direct links to specialized oversight registers, registries, and standard configuration engines"
      >
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <Button asChild variant="outline" className="h-16 flex flex-col items-start justify-center p-3 rounded-2xl">
            <Link href="/admin/gold-operations/purchases">
              <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Coins className="h-4 w-4 text-amber-500" /> Purchases Register
              </span>
              <span className="text-[10px] text-muted-foreground">Transactions</span>
            </Link>
          </Button>

          <Button asChild variant="outline" className="h-16 flex flex-col items-start justify-center p-3 rounded-2xl">
            <Link href="/admin/gold-operations/reports">
              <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <FileCheck2 className="h-4 w-4 text-emerald-500" /> Daily Reports
              </span>
              <span className="text-[10px] text-muted-foreground">Report matrix</span>
            </Link>
          </Button>

          <Button asChild variant="outline" className="h-16 flex flex-col items-start justify-center p-3 rounded-2xl">
            <Link href="/admin/gold-operations/asm">
              <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <HardHat className="h-4 w-4 text-sky-500" /> ASM Registry
              </span>
              <span className="text-[10px] text-muted-foreground">Miners directory</span>
            </Link>
          </Button>

          <Button asChild variant="outline" className="h-16 flex flex-col items-start justify-center p-3 rounded-2xl">
            <Link href="/admin/gold-operations/units">
              <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Scale className="h-4 w-4 text-purple-500" /> Measurement Units
              </span>
              <span className="text-[10px] text-muted-foreground">Dynamic units & factors</span>
            </Link>
          </Button>

          <Button asChild variant="outline" className="h-16 flex flex-col items-start justify-center p-3 rounded-2xl border-amber-500/30 bg-amber-500/5 hover:bg-amber-500/10">
            <Link href="/admin/gold-operations/parameters">
              <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Sliders className="h-4 w-4 text-amber-500" /> Parameters & Standards
              </span>
              <span className="text-[10px] text-amber-700 dark:text-amber-400">Configure types & karat</span>
            </Link>
          </Button>
        </div>
      </AnalyticsPanel>
    </div>
  );
}

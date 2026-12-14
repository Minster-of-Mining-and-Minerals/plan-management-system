"use client";

import { useState, useMemo } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { Link } from "@/i18n/navigation";
import {
  ArrowLeft,
  BarChart3,
  Building2,
  Calendar,
  CheckCircle2,
  Coins,
  FileCheck2,
  HardHat,
  RefreshCw,
  Scale,
  AlertTriangle,
  Clock,
} from "lucide-react";
import { ColumnDef } from "@tanstack/react-table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import Loading01 from "@/features/template/component/Loading/Loading01";
import { KpiCard } from "@/features/plan-management/dashboard/components/KpiCard";
import { AnalyticsPanel } from "@/features/plan-management/dashboard/components/AnalyticsPanel";
import {
  useGetFederalCenterReportAnalyticsQuery,
  type CompanyVarianceSummaryItem,
  type CompanyProductionReportDetailItem,
  type FederalCenterTransactionItem,
} from "@/redux/api/goldApi";

function getTodayDateString() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Addis_Ababa",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function shiftDateString(dateStr: string, deltaDays: number) {
  const base = new Date(`${dateStr}T00:00:00Z`);
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return base.toISOString().slice(0, 10);
}

function renderVarianceStatusBadge(status: CompanyVarianceSummaryItem["variance_status"]) {
  switch (status) {
    case "matched":
      return (
        <Badge className="bg-emerald-600 text-white text-[11px] font-semibold">
          Matched
        </Badge>
      );
    case "surplus_reported":
      return (
        <Badge className="bg-sky-600 text-white text-[11px] font-semibold">
          Surplus Reported
        </Badge>
      );
    case "oversold_vs_reported":
      return (
        <Badge className="bg-rose-600 text-white text-[11px] font-semibold">
          Oversold vs Reported
        </Badge>
      );
    case "no_production_report":
      return (
        <Badge variant="outline" className="border-amber-500 text-amber-700 bg-amber-500/10 text-[11px] font-semibold">
          No Production Report
        </Badge>
      );
    case "no_center_sale":
      return (
        <Badge variant="outline" className="border-slate-400 text-slate-700 bg-slate-500/10 text-[11px] font-semibold">
          No Center Sale
        </Badge>
      );
    default:
      return <Badge variant="outline">{status}</Badge>;
  }
}

export function FederalCenterReportAnalyticsView() {
  const params = useParams<{ centerId: string }>();
  const searchParams = useSearchParams();
  const centerId = params?.centerId || "";
  const todayStr = getTodayDateString();
  const initialFrom = searchParams.get("date_from") || searchParams.get("date") || todayStr;
  const initialTo = searchParams.get("date_to") || searchParams.get("date") || todayStr;

  const [dateFrom, setDateFrom] = useState(initialFrom);
  const [dateTo, setDateTo] = useState(initialTo);

  const { data, isLoading, isError, isFetching, refetch } = useGetFederalCenterReportAnalyticsQuery(
    {
      purchasing_center_id: centerId,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
    },
    { skip: !centerId }
  );

  const varianceColumns: ColumnDef<CompanyVarianceSummaryItem>[] = useMemo(
    () => [
      {
        accessorKey: "company_name",
        header: "Company",
        cell: ({ row }) => (
          <div>
            <div className="font-semibold text-foreground flex items-center gap-1.5 text-xs">
              <Building2 className="h-3.5 w-3.5 text-primary shrink-0" />
              {row.original.company_name}
            </div>
            {row.original.company_code && (
              <div className="text-[11px] font-mono text-muted-foreground">{row.original.company_code}</div>
            )}
          </div>
        ),
      },
      {
        accessorKey: "target_quantity",
        header: "Target (g)",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-muted-foreground">
            {row.original.target_quantity > 0
              ? `${row.original.target_quantity.toLocaleString(undefined, { maximumFractionDigits: 4 })} g`
              : "—"}
          </span>
        ),
      },
      {
        accessorKey: "reported_production_qty",
        header: "Reported Production (g)",
        cell: ({ row }) => (
          <div>
            <span className="font-mono font-semibold text-xs text-sky-700 dark:text-sky-400">
              {row.original.reported_production_qty.toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 4,
              })}{" "}
              g
            </span>
            <div className="text-[10px] text-muted-foreground">
              {row.original.report_count} report(s) · {row.original.approved_report_count} approved
            </div>
          </div>
        ),
      },
      {
        accessorKey: "sold_to_center_qty",
        header: "Sold at Center (g)",
        cell: ({ row }) => (
          <div>
            <span className="font-mono font-bold text-xs text-amber-600 dark:text-amber-400">
              {row.original.sold_to_center_qty.toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 4,
              })}{" "}
              g
            </span>
            <div className="text-[10px] text-muted-foreground">
              {row.original.purchase_count} txn · {row.original.total_amount.toLocaleString()} ETB
            </div>
          </div>
        ),
      },
      {
        accessorKey: "production_variance_qty",
        header: "Production Variance",
        cell: ({ row }) => {
          const v = row.original.production_variance_qty;
          const pct = row.original.production_variance_percent;
          const color =
            Math.abs(v) <= 0.01
              ? "text-emerald-600 dark:text-emerald-400"
              : v > 0
              ? "text-sky-600 dark:text-sky-400"
              : "text-rose-600 dark:text-rose-400";
          return (
            <div>
              <span className={`font-mono font-bold text-xs ${color}`}>
                {v > 0 ? "+" : ""}
                {v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })} g
              </span>
              <div className="text-[10px] font-mono text-muted-foreground">
                ({pct > 0 ? "+" : ""}
                {pct}%)
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "variance_status",
        header: "Variance Status",
        cell: ({ row }) => renderVarianceStatusBadge(row.original.variance_status),
      },
    ],
    []
  );

  const reportDetailColumns: ColumnDef<CompanyProductionReportDetailItem>[] = useMemo(
    () => [
      {
        accessorKey: "company_name",
        header: "Company & License",
        cell: ({ row }) => (
          <div>
            <div className="font-semibold text-xs text-foreground">{row.original.company_name}</div>
            <div className="text-[11px] font-mono text-muted-foreground">
              Lic: {row.original.license_number}
              {row.original.license_name ? ` (${row.original.license_name})` : ""}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "production_item_name",
        header: "Item & Period",
        cell: ({ row }) => (
          <div>
            <div className="text-xs font-medium text-foreground">{row.original.production_item_name}</div>
            <div className="text-[11px] text-muted-foreground">
              {row.original.report_date} · {row.original.reporting_frequency}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "target_quantity",
        header: "Target",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-muted-foreground">
            {row.original.target_quantity != null
              ? `${row.original.target_quantity.toLocaleString()} g`
              : "—"}
          </span>
        ),
      },
      {
        accessorKey: "quantity_reported",
        header: "Reported Qty",
        cell: ({ row }) => (
          <div>
            <span className="font-mono font-semibold text-xs text-foreground">
              {row.original.quantity_reported.toLocaleString()} {row.original.reported_unit_symbol}
            </span>
            <div className="text-[10px] font-mono text-muted-foreground">
              Norm: {row.original.normalized_quantity.toLocaleString()} g
            </div>
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: "Report Status",
        cell: ({ row }) => {
          const s = row.original.status;
          return (
            <Badge
              variant={s === "approved" ? "default" : s === "rejected" ? "destructive" : "secondary"}
              className={s === "approved" ? "bg-emerald-600 text-white text-[11px]" : "text-[11px]"}
            >
              {s}
            </Badge>
          );
        },
      },
      {
        accessorKey: "submitted_by_name",
        header: "Submitted / Reviewed",
        cell: ({ row }) => (
          <div className="text-xs">
            <div className="text-foreground">{row.original.submitted_by_name}</div>
            {row.original.reviewed_by_name && (
              <div className="text-[10px] text-muted-foreground">
                Reviewed: {row.original.reviewed_by_name}
              </div>
            )}
          </div>
        ),
      },
    ],
    []
  );

  const transactionColumns: ColumnDef<FederalCenterTransactionItem>[] = useMemo(
    () => [
      {
        accessorKey: "seller_name",
        header: "Seller",
        cell: ({ row }) => (
          <div>
            <div className="font-semibold text-xs text-foreground flex items-center gap-1.5">
              {row.original.seller_type === "company" ? (
                <Building2 className="h-3.5 w-3.5 text-sky-500 shrink-0" />
              ) : (
                <HardHat className="h-3.5 w-3.5 text-amber-500 shrink-0" />
              )}
              {row.original.seller_name}
            </div>
            <div className="text-[11px] font-mono text-muted-foreground">{row.original.seller_identifier}</div>
          </div>
        ),
      },
      {
        accessorKey: "seller_type",
        header: "Type",
        cell: ({ row }) => (
          <Badge variant="outline" className="text-[10px] uppercase">
            {row.original.seller_type}
          </Badge>
        ),
      },
      {
        accessorKey: "quantity_in_canonical_unit",
        header: "Quantity",
        cell: ({ row }) => (
          <div>
            <span className="font-mono font-bold text-xs text-amber-600 dark:text-amber-400">
              {row.original.quantity_in_canonical_unit.toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 4,
              })}{" "}
              g
            </span>
            <div className="text-[10px] text-muted-foreground">
              {row.original.quantity} {row.original.unit_code}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "total_amount",
        header: "Amount (ETB)",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-foreground">
            {row.original.total_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })} ETB
          </span>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <Badge
            variant={row.original.status === "completed" ? "default" : "destructive"}
            className={row.original.status === "completed" ? "bg-emerald-600 text-white text-[10px]" : "text-[10px]"}
          >
            {row.original.status}
          </Badge>
        ),
      },
      {
        accessorKey: "recorded_by",
        header: "Recorded By",
        cell: ({ row }) => <span className="text-xs text-muted-foreground">{row.original.recorded_by}</span>,
      },
    ],
    []
  );

  if (isLoading) return <Loading01 />;

  if (isError || !data) {
    return (
      <div className="space-y-4">
        <Button asChild variant="outline" size="sm">
          <Link href="/admin/gold-operations/reports">
            <ArrowLeft className="h-4 w-4 mr-1.5" />
            Back to Daily Report Monitoring
          </Link>
        </Button>
        <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-6 text-sm text-rose-800">
          Failed to load center oversight analytics. Please verify permissions and try again.
        </div>
      </div>
    );
  }

  const { center, summary, company_variance_summary, company_production_reports, transactions } = data;
  const maxCompanyVolume = Math.max(
    1,
    ...company_variance_summary.map((c) => Math.max(c.reported_production_qty, c.sold_to_center_qty))
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/admin/gold-operations/reports"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Daily Report Monitoring
          </Link>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground flex items-center gap-2.5">
            <BarChart3 className="h-7 w-7 text-primary" />
            {center.name} — Company &amp; Production Variance Report
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="font-mono">{center.code}</span>
            <span>·</span>
            <span>
              {dateFrom && dateTo && dateFrom !== dateTo
                ? `Period: ${dateFrom} to ${dateTo}`
                : `Business Date: ${data.business_date}`}
            </span>
            <span>·</span>
            {data.report_status === "submitted" || data.report_status === "reviewed" ? (
              <Badge className="bg-emerald-600 text-white text-[11px] gap-1">
                <CheckCircle2 className="h-3 w-3" /> Report Submitted
              </Badge>
            ) : data.report_status === "unsubmitted" ? (
              <Badge variant="outline" className="border-amber-500 text-amber-700 bg-amber-500/10 text-[11px] gap-1">
                <AlertTriangle className="h-3 w-3" /> Report Pending
              </Badge>
            ) : (
              <Badge variant="secondary" className="text-[11px] gap-1">
                <Clock className="h-3 w-3" /> No Activity
              </Badge>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-card border border-border rounded-xl p-1 shadow-xs">
            <Button
              type="button"
              variant={dateFrom === todayStr && dateTo === todayStr ? "secondary" : "ghost"}
              size="sm"
              className="h-7 px-2 text-[11px]"
              onClick={() => {
                setDateFrom(todayStr);
                setDateTo(todayStr);
              }}
            >
              Today
            </Button>
            <Button
              type="button"
              variant={dateFrom === shiftDateString(todayStr, -6) && dateTo === todayStr ? "secondary" : "ghost"}
              size="sm"
              className="h-7 px-2 text-[11px]"
              onClick={() => {
                setDateFrom(shiftDateString(todayStr, -6));
                setDateTo(todayStr);
              }}
            >
              7D
            </Button>
            <Button
              type="button"
              variant={dateFrom === shiftDateString(todayStr, -29) && dateTo === todayStr ? "secondary" : "ghost"}
              size="sm"
              className="h-7 px-2 text-[11px]"
              onClick={() => {
                setDateFrom(shiftDateString(todayStr, -29));
                setDateTo(todayStr);
              }}
            >
              30D
            </Button>
          </div>
          <div className="flex items-center gap-1.5 bg-card border border-border rounded-xl p-1 shadow-xs">
            <Calendar className="h-4 w-4 text-muted-foreground ml-2 shrink-0" />
            <Input
              type="date"
              aria-label="Start date"
              value={dateFrom}
              max={dateTo || undefined}
              onChange={(e) => {
                const val = e.target.value;
                setDateFrom(val);
                if (dateTo && val && val > dateTo) setDateTo(val);
              }}
              className="border-none h-8 text-xs font-medium w-[132px] focus-visible:ring-0"
            />
            <span className="text-xs text-muted-foreground">to</span>
            <Input
              type="date"
              aria-label="End date"
              value={dateTo}
              min={dateFrom || undefined}
              onChange={(e) => {
                const val = e.target.value;
                setDateTo(val);
                if (dateFrom && val && val < dateFrom) setDateFrom(val);
              }}
              className="border-none h-8 text-xs font-medium w-[132px] focus-visible:ring-0"
            />
          </div>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching} className="h-10 gap-1.5">
            <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Center Gold Purchased"
          value={`${summary.total_canonical_quantity.toLocaleString(undefined, { maximumFractionDigits: 2 })} g`}
          subtitle={`${summary.total_purchases} transactions · ${summary.total_amount.toLocaleString()} ETB`}
          icon={Coins}
        />
        <KpiCard
          title="Company Gold Sold"
          value={`${summary.company_purchased_qty.toLocaleString(undefined, { maximumFractionDigits: 2 })} g`}
          subtitle={`${summary.company_purchases_count} company purchase(s)`}
          icon={Building2}
        />
        <KpiCard
          title="Company Reported Production"
          value={`${summary.total_reported_production_qty.toLocaleString(undefined, { maximumFractionDigits: 2 })} g`}
          subtitle={`${summary.companies_count} company(ies) analyzed`}
          icon={Scale}
        />
        <KpiCard
          title="Net Production Variance"
          value={`${summary.net_production_variance_qty > 0 ? "+" : ""}${summary.net_production_variance_qty.toLocaleString(undefined, { maximumFractionDigits: 2 })} g`}
          subtitle={`${summary.net_production_variance_percent > 0 ? "+" : ""}${summary.net_production_variance_percent}% (Reported − Sold)`}
          icon={FileCheck2}
        />
      </div>

      {company_variance_summary.length > 0 && (
        <AnalyticsPanel
          title="Company Production vs. Center Sales Comparison"
          description="Visual comparison of each company's reported production against gold sold at this purchasing center"
        >
          <div className="space-y-3">
            {company_variance_summary.map((item) => {
              const prodWidth = Math.round((item.reported_production_qty / maxCompanyVolume) * 100);
              const soldWidth = Math.round((item.sold_to_center_qty / maxCompanyVolume) * 100);
              return (
                <div key={item.company_id || item.company_name} className="space-y-1.5 rounded-xl border border-border/60 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-foreground">{item.company_name}</span>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-sky-600 dark:text-sky-400">
                        Reported: {item.reported_production_qty.toLocaleString()} g
                      </span>
                      <span className="font-mono text-amber-600 dark:text-amber-400">
                        Sold: {item.sold_to_center_qty.toLocaleString()} g
                      </span>
                      {renderVarianceStatusBadge(item.variance_status)}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                      <div className="h-full bg-sky-500 rounded-full" style={{ width: `${prodWidth}%` }} />
                    </div>
                    <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                      <div className="h-full bg-amber-500 rounded-full" style={{ width: `${soldWidth}%` }} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </AnalyticsPanel>
      )}

      <AnalyticsPanel
        title="Company Summary per Production Variance"
        description="Summary comparing company production targets, reported production, gold sold to center, and variance"
      >
        <DataTable
          columns={varianceColumns}
          data={company_variance_summary}
          isLoading={isFetching}
          onRetry={refetch}
        />
      </AnalyticsPanel>

      <AnalyticsPanel
        title="Company Production Reporting Detail"
        description={`Detailed company production reports submitted for ${data.business_date}`}
      >
        <DataTable
          columns={reportDetailColumns}
          data={company_production_reports}
          isLoading={isFetching}
          onRetry={refetch}
        />
      </AnalyticsPanel>

      <AnalyticsPanel
        title="Center Daily Purchase Transactions (Read-Only Oversight)"
        description={`Itemized gold purchases recorded at ${center.name} on ${data.business_date}`}
      >
        <DataTable
          columns={transactionColumns}
          data={transactions}
          isLoading={isFetching}
          onRetry={refetch}
        />
      </AnalyticsPanel>
    </div>
  );
}

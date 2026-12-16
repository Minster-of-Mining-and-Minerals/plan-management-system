"use client";

import { Layers, Link2, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useGetReportingRollupQuery } from "@/redux/api/nationalReportingApi";
import Loading01 from "@/features/template/component/Loading/Loading01";

const LEVEL_PLURAL: Record<string, string> = { zone: "zones", woreda: "woredas", region: "regions" };

function fmt(v: number | null | undefined) {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return "—";
  return Number(v).toLocaleString(undefined, { maximumFractionDigits: 2 });
}

interface Props {
  /** The unit whose assigned KPI is being rolled up (region / zone) */
  regionId: string;
  /** The KPI assigned to that unit by the level above */
  requirementId: string;
  unit?: string | null;
  viewer?: "unit" | "federal";
  /** Shown above the table, e.g. "Addis Ababa" */
  unitName?: string;
}

/**
 * Read-only roll-up: what the units below reported for the KPIs that the unit
 * linked to this assigned KPI, added up per period.
 */
export function ReportingRollupSection({ regionId, requirementId, unit, viewer = "unit", unitName }: Props) {
  const { data, isLoading, isError } = useGetReportingRollupQuery(
    { regionId, requirementId, viewer },
    { skip: !regionId || !requirementId }
  );

  if (isLoading) return <Loading01 />;
  if (isError || !data) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-sm text-muted-foreground">
          The roll-up could not be loaded.
        </CardContent>
      </Card>
    );
  }

  const below = LEVEL_PLURAL[data.units[0]?.unit_level || "zone"] || "units below";

  if (!data.linked_kpis.length) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Layers className="h-4 w-4 text-primary" /> Roll-up from units below
          </CardTitle>
          <CardDescription>
            {unitName ? `${unitName} has` : "You have"} not linked any of {unitName ? "its" : "your"} own KPIs to this KPI, so
            its reporting is separate. To roll results up, create a KPI in Our Reporting and choose this KPI under
            &quot;Rolls up into&quot;.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const periodKeys = data.periods.map((p) => p.key);

  return (
    <Card>
      <CardHeader className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Layers className="h-4 w-4 text-primary" /> Roll-up from {below}
          </CardTitle>
          <Badge variant="outline">View only</Badge>
        </div>
        <CardDescription>
          Results published by the {below} for the linked KPI{data.linked_kpis.length > 1 ? "s" : ""}, added up per
          period. Use the total when reporting this KPI upward.
        </CardDescription>
        <div className="flex flex-wrap gap-2">
          {data.linked_kpis.map((k) => (
            <span
              key={k.requirement_id}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 px-2 py-0.5 text-xs"
            >
              <Link2 className="h-3 w-3" /> {k.code} — {k.title} ({k.expected_unit})
            </span>
          ))}
        </div>
        {data.unit_mismatch && (
          <p className="flex items-center gap-1.5 text-xs text-amber-700">
            <AlertTriangle className="h-3.5 w-3.5" /> A linked KPI uses a different unit of measure from this KPI, so the
            total may need converting.
          </p>
        )}
      </CardHeader>
      <CardContent>
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3">
          <Stat label={`Sum of ${below}' annual targets`} value={fmt(data.total_target)} unit={unit} />
          <Stat label="Reported so far (total)" value={fmt(data.total_actual)} unit={unit} />
          <Stat
            label="Achievement"
            value={
              data.total_target ? `${((data.total_actual / data.total_target) * 100).toFixed(1)}%` : "—"
            }
          />
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="capitalize">{below.replace(/s$/, "")}</TableHead>
                <TableHead className="text-right">Annual target</TableHead>
                {data.periods.map((p) => (
                  <TableHead key={p.key} className="text-right whitespace-nowrap">
                    {p.reporting_period_label} {p.reporting_year}
                  </TableHead>
                ))}
                <TableHead className="text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.units.length === 0 && (
                <TableRow>
                  <TableCell colSpan={periodKeys.length + 3} className="py-6 text-center text-muted-foreground">
                    The linked KPI is not assigned to any {below.replace(/s$/, "")} yet.
                  </TableCell>
                </TableRow>
              )}
              {data.units.map((u) => (
                <TableRow key={u.region_id}>
                  <TableCell className="font-medium">{u.name}</TableCell>
                  <TableCell className="text-right">{fmt(u.annual_target)}</TableCell>
                  {periodKeys.map((k) => (
                    <TableCell key={k} className="text-right">
                      {u.by_period[k] !== undefined ? fmt(u.by_period[k]) : <span className="text-muted-foreground">—</span>}
                    </TableCell>
                  ))}
                  <TableCell className="text-right font-semibold">{fmt(u.total_actual)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell className="font-bold">Total</TableCell>
                <TableCell className="text-right font-bold">{fmt(data.total_target)}</TableCell>
                {data.periods.map((p) => (
                  <TableCell key={p.key} className="text-right font-bold">
                    {fmt(p.total)}
                    <div className="text-[10px] font-normal text-muted-foreground">
                      {p.units_reported}/{p.units_assigned} reported
                    </div>
                  </TableCell>
                ))}
                <TableCell className="text-right font-bold">{fmt(data.total_actual)}</TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit?: string | null }) {
  return (
    <div className="rounded-lg border border-border bg-muted/30 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-lg font-bold">
        {value} {unit && value !== "—" ? <span className="text-xs font-normal text-muted-foreground">{unit}</span> : null}
      </p>
    </div>
  );
}

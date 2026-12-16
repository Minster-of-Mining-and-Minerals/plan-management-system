"use client";

import React, { useMemo } from "react";
import {
  NationalReportingAssignment,
  NationalReportingRequirement,
  ReportingPeriod,
} from "@/redux/types/nationalReporting";
import { resolveLeafTarget } from "./RegionalCascadedPeriodsSection";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CheckCircle2, Eye, Target, AlertTriangle } from "lucide-react";

interface Props {
  assignment: NationalReportingAssignment;
  req?: NationalReportingRequirement;
  recurringPeriods: ReportingPeriod[];
  divisionCustomNameMap: Record<string, string>;
}

interface Row {
  key: string;
  name: string;
  label: string;
  startDate: string;
  endDate: string;
  target: number | null;
}

interface Group {
  key: string;
  name: string;
  rows: Row[];
  total: number | null;
}

const fmt = (n: number | null | undefined) =>
  n == null ? "—" : Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 });

const sumTargets = (rows: Row[]): number | null => {
  const withTarget = rows.filter((r) => r.target != null);
  if (!withTarget.length) return null;
  return Math.round(withTarget.reduce((s, r) => s + (r.target as number), 0) * 100) / 100;
};

/**
 * Read-only view of the confirmed target of one KPI, from the annual target down to every period.
 * No locks and no reporting actions: it only shows what was planned.
 */
export function RegionalPlannedTargetsSection({ assignment, req, recurringPeriods, divisionCustomNameMap }: Props) {
  const unit = req?.expected_unit || "";
  const annualTarget =
    assignment.annual_target != null && !isNaN(Number(assignment.annual_target))
      ? Number(assignment.annual_target)
      : null;

  const rows: Row[] = useMemo(
    () =>
      recurringPeriods.map((p) => ({
        key: p.period_label,
        name: divisionCustomNameMap[p.period_label] || p.name || p.period_name || p.period_label,
        label: p.period_label,
        startDate: p.start_date || "",
        endDate: p.end_date || "",
        target: resolveLeafTarget(p, assignment),
      })),
    [recurringPeriods, divisionCustomNameMap, assignment]
  );

  // Twelve monthly periods are shown grouped into four quarters; other frequencies are listed as they are.
  const groups: Group[] = useMemo(() => {
    if (rows.length === 12) {
      return [0, 1, 2, 3].map((q) => {
        const qRows = rows.slice(q * 3, q * 3 + 3);
        return { key: `Q${q + 1}`, name: `Quarter ${q + 1}`, rows: qRows, total: sumTargets(qRows) };
      });
    }
    return [{ key: "all", name: "", rows, total: sumTargets(rows) }];
  }, [rows]);

  const periodTotal = sumTargets(rows);
  const missing = rows.filter((r) => r.target == null).length;
  const difference =
    annualTarget != null && periodTotal != null ? Math.round((periodTotal - annualTarget) * 100) / 100 : null;
  const share = (t: number | null) =>
    t != null && annualTarget ? `${Math.round((t / annualTarget) * 1000) / 10}%` : "—";

  return (
    <Card className="border-slate-200 dark:border-slate-800 shadow-sm">
      <CardHeader className="pb-3 border-b bg-slate-50/50 dark:bg-slate-900/50">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Target className="h-4 w-4 text-blue-600" />
              Planned Target
            </CardTitle>
            <CardDescription>
              The confirmed target of this KPI, from the annual target down to each period. View only.
            </CardDescription>
          </div>
          <Badge variant="outline" className="self-start sm:self-auto gap-1 text-[11px] bg-slate-50 text-slate-600 border-slate-200">
            <Eye className="h-3 w-3" />
            View only
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-lg border border-blue-200 bg-blue-50/60 dark:bg-blue-950/30 dark:border-blue-900 p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-300">Annual Target</div>
            <div className="text-xl font-bold text-slate-900 dark:text-slate-100">
              {fmt(annualTarget)} <span className="text-sm font-medium text-slate-500">{unit}</span>
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Sum of Period Targets</div>
            <div className="text-xl font-bold text-slate-900 dark:text-slate-100">
              {fmt(periodTotal)} <span className="text-sm font-medium text-slate-500">{unit}</span>
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Periods</div>
            <div className="text-xl font-bold text-slate-900 dark:text-slate-100">
              {rows.length - missing} / {rows.length}
              <span className="text-sm font-medium text-slate-500"> with a target</span>
            </div>
          </div>
        </div>

        {difference != null && difference === 0 && missing === 0 ? (
          <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="h-4 w-4" />
            The period targets add up to the annual target.
          </div>
        ) : (annualTarget != null || periodTotal != null) && (
          <div className="flex items-center gap-2 text-xs text-amber-700 dark:text-amber-400">
            <AlertTriangle className="h-4 w-4" />
            {missing > 0
              ? `${missing} period(s) have no target yet.`
              : difference != null
                ? `The period targets differ from the annual target by ${fmt(difference)} ${unit}.`
                : "No annual target has been set for this KPI."}
          </div>
        )}

        {rows.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500">No periods are defined for this KPI.</div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-900 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="text-left px-3 py-2 font-semibold">Period</th>
                  <th className="text-left px-3 py-2 font-semibold">Dates</th>
                  <th className="text-right px-3 py-2 font-semibold">Planned Target</th>
                  <th className="text-right px-3 py-2 font-semibold">Share of Year</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <React.Fragment key={g.key}>
                    {g.name && (
                      <tr className="bg-blue-50/50 dark:bg-blue-950/20 border-t border-slate-200 dark:border-slate-800">
                        <td className="px-3 py-2 font-semibold text-slate-800 dark:text-slate-200" colSpan={2}>
                          {g.name}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-slate-800 dark:text-slate-200">
                          {fmt(g.total)} {g.total != null ? unit : ""}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-slate-600 dark:text-slate-400">{share(g.total)}</td>
                      </tr>
                    )}
                    {g.rows.map((r) => (
                      <tr key={r.key} className="border-t border-slate-100 dark:border-slate-800">
                        <td className={`px-3 py-2 ${g.name ? "pl-7" : ""}`}>
                          <div className="font-medium text-slate-900 dark:text-slate-100">{r.name}</div>
                          {r.name !== r.label && <div className="text-[11px] text-slate-500 font-mono">{r.label}</div>}
                        </td>
                        <td className="px-3 py-2 text-xs text-slate-500 font-mono whitespace-nowrap">
                          {r.startDate && r.endDate ? `${r.startDate} → ${r.endDate}` : "—"}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-slate-900 dark:text-slate-100">
                          {r.target != null ? `${fmt(r.target)} ${unit}` : <span className="text-slate-400">Not set</span>}
                        </td>
                        <td className="px-3 py-2 text-right text-xs text-slate-500">{share(r.target)}</td>
                      </tr>
                    ))}
                  </React.Fragment>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-semibold">
                  <td className="px-3 py-2" colSpan={2}>Total</td>
                  <td className="px-3 py-2 text-right font-mono">{fmt(periodTotal)} {periodTotal != null ? unit : ""}</td>
                  <td className="px-3 py-2 text-right text-xs">{share(periodTotal)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

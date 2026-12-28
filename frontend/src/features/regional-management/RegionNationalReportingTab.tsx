"use client";

import React, { useMemo, useState } from "react";
import {
  BarChart3,
  Calendar,
  FileText,
  Lock,
  Unlock,
  User as UserIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import Loading01 from "@/features/template/component/Loading/Loading01";
import { NationalEvidenceList } from "@/components/common/NationalEvidenceList";
import {
  useGetRegionalAssignedRequirementsQuery,
  useGetNationalPublishedRecordsQuery,
} from "@/redux/api/nationalReportingApi";
import type {
  NationalPublishedRecord,
  NationalReportingAssignment,
  ReportingPeriod,
} from "@/redux/types/nationalReporting";
import type { ActionButton } from "@/types/tableLayout";

interface Props {
  regionId: string;
  regionName?: string;
  sideActionTabs: ActionButton[];
}

type PeriodFilter = "all" | "approved" | "reported" | "not_reported";

export function RegionNationalReportingTab({ regionId, regionName, sideActionTabs }: Props) {
  const { data: assignments = [], isLoading: isAssignmentsLoading } =
    useGetRegionalAssignedRequirementsQuery({ regionId }, { skip: !regionId });

  const { data: publishedRecords = [], isFetching: isRecordsLoading } =
    useGetNationalPublishedRecordsQuery({ region_id: regionId }, { skip: !regionId });

  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string>("");
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>("all");

  const activeAssignment: NationalReportingAssignment | undefined = useMemo(() => {
    if (!assignments.length) return undefined;
    return assignments.find((a) => a.assignment_id === selectedAssignmentId) || assignments[0];
  }, [assignments, selectedAssignmentId]);

  const recordsForSelectedKpi = useMemo(() => {
    if (!activeAssignment) return [];
    return (publishedRecords || []).filter(
      (r) =>
        r.assignment_id === activeAssignment.assignment_id ||
        r.requirement_id === activeAssignment.requirement_id
    );
  }, [publishedRecords, activeAssignment]);

  const periodCards = useMemo(() => {
    if (!activeAssignment) return [];

    const recordById = new Map<string, NationalPublishedRecord>();
    const recordByLabel = new Map<string, NationalPublishedRecord>();
    recordsForSelectedKpi.forEach((rec) => {
      if (rec.published_record_id) recordById.set(rec.published_record_id, rec);
      if (rec.reporting_period_label) recordByLabel.set(rec.reporting_period_label, rec);
    });

    const periods: ReportingPeriod[] = activeAssignment.recurringPeriods || [];
    if (periods.length > 0) {
      return periods.map((p, idx) => {
        const rec =
          (p.published_record_id ? recordById.get(p.published_record_id) : undefined) ||
          recordByLabel.get(p.period_label);
        const rawStatus =
          rec?.status ||
          p.submission_status ||
          p.status ||
          (p.reported_actual !== null && p.reported_actual !== undefined ? "published" : "not_reported");
        const normalizedStatus =
          rawStatus === "unreported" || rawStatus === "unmapped" || rawStatus === "potential"
            ? "not_reported"
            : rawStatus;

        return {
          key: `${p.period_label}-${idx}`,
          period_label: p.period_label,
          start_date: p.start_date,
          end_date: p.end_date,
          target: p.planned_target ?? p.monthly_target ?? rec?.planned_target ?? null,
          actual: rec?.reported_actual ?? p.reported_actual ?? null,
          unit: rec?.local_unit || p.local_unit || activeAssignment.requirement?.expected_unit || "",
          achievement: p.achievement_rate ?? p.achievement_percent ?? p.monthly_achievement_percent ?? rec?.achievement_percent ?? null,
          status: normalizedStatus,
          is_locked: Boolean(p.is_locked),
          narrative: rec?.narrative || p.narrative || null,
          reporter: rec?.publishedByUser?.full_name || p.publishedByUser?.full_name || null,
          attachments: rec?.evidence_attachments || [],
        };
      });
    }

    // Fallback: build cards directly from published records if recurringPeriods are absent
    return recordsForSelectedKpi.map((rec) => ({
      key: rec.published_record_id,
      period_label: rec.reporting_period_label || String(rec.reporting_year || "Period"),
      start_date: "",
      end_date: "",
      target: rec.planned_target ?? null,
      actual: rec.reported_actual ?? null,
      unit: rec.local_unit || activeAssignment.requirement?.expected_unit || "",
      achievement: rec.achievement_percent ?? null,
      status: rec.status || "published",
      is_locked: false,
      narrative: rec.narrative || null,
      reporter: rec.publishedByUser?.full_name || null,
      attachments: rec.evidence_attachments || [],
    }));
  }, [activeAssignment, recordsForSelectedKpi]);

  const stats = useMemo(() => {
    const total = periodCards.length;
    const isApprovedStatus = (s: string) => s === "published" || s === "approved" || s === "confirmed";
    const approved = periodCards.filter((c) => isApprovedStatus(c.status)).length;
    const reported = periodCards.filter((c) => c.status !== "not_reported").length;
    const notReported = periodCards.filter((c) => c.status === "not_reported").length;
    return { total, approved, reported, notReported };
  }, [periodCards]);

  const filteredCards = useMemo(() => {
    const isApprovedStatus = (s: string) => s === "published" || s === "approved" || s === "confirmed";
    return periodCards.filter((c) => {
      if (periodFilter === "approved") return isApprovedStatus(c.status);
      if (periodFilter === "reported") return c.status !== "not_reported";
      if (periodFilter === "not_reported") return c.status === "not_reported";
      return true;
    });
  }, [periodCards, periodFilter]);

  return (
    <div className="space-y-6">
      {/* Top Tab Header matching RegionDetail.tsx */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-card p-6 rounded-lg border shadow-xs">
        <div>
          <h2 className="text-xl font-bold text-primary flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-primary" />
            National Reporting
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Assigned National KPIs and period-by-period reporting status for {regionName || "this region"}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {sideActionTabs.map((action, index) => (
            <Button
              key={index}
              type="button"
              variant={action.variant || "outline"}
              size="sm"
              onClick={action.onClick}
              className="gap-1.5"
            >
              {action.icon}
              {action.label}
            </Button>
          ))}
        </div>
      </div>

      {isAssignmentsLoading ? (
        <Loading01 />
      ) : !assignments.length ? (
        <div className="rounded-xl border border-dashed p-8 text-center bg-card/40 space-y-2">
          <BarChart3 className="h-8 w-8 mx-auto text-muted-foreground/60" />
          <p className="text-sm font-semibold text-foreground">No National KPIs Assigned</p>
          <p className="text-xs text-muted-foreground">
            Assign National Reporting KPIs to this region to inspect period submissions and targets.
          </p>
        </div>
      ) : (
        <>
          {/* Assigned KPI Selector + Summary */}
          <div className="rounded-xl border bg-card p-4 shadow-xs space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <FileText className="h-4 w-4 text-primary" />
                  Assigned KPIs ({assignments.length})
                </h3>
                <p className="text-xs text-muted-foreground">
                  Select an assigned KPI to view its target, reported values, and period breakdown.
                </p>
              </div>

              <div className="w-full md:w-[420px]">
                <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                  Select Assigned KPI
                </label>
                <select
                  value={activeAssignment?.assignment_id || ""}
                  onChange={(e) => {
                    setSelectedAssignmentId(e.target.value);
                    setPeriodFilter("all");
                  }}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs font-medium"
                >
                  {assignments.map((a) => (
                    <option key={a.assignment_id} value={a.assignment_id}>
                      {a.requirement?.code ? `[${a.requirement.code}] ` : ""}
                      {a.requirement?.title || a.requirement_id} —{" "}
                      {a.frequency_override || a.requirement?.frequency || "Frequency"}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {activeAssignment && (
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 pt-2 border-t border-border/60">
                <div className="rounded-lg bg-muted/30 p-2.5">
                  <span className="text-[11px] text-muted-foreground block">KPI Code &amp; Unit</span>
                  <span className="text-xs font-mono font-semibold text-foreground block">
                    {activeAssignment.requirement?.code || "—"}
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    Unit: {activeAssignment.requirement?.expected_unit || "—"}
                  </span>
                </div>
                <div className="rounded-lg bg-muted/30 p-2.5">
                  <span className="text-[11px] text-muted-foreground block">Frequency / Cal</span>
                  <span className="text-xs font-semibold capitalize text-foreground block">
                    {activeAssignment.frequency_override || activeAssignment.requirement?.frequency || "—"}
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    {activeAssignment.effective_calendar_system || activeAssignment.requirement?.calendar_system || "EC"}
                  </span>
                </div>
                <div className="rounded-lg bg-muted/30 p-2.5">
                  <span className="text-[11px] text-muted-foreground block">Annual Target</span>
                  <span className="text-sm font-bold font-mono text-foreground">
                    {activeAssignment.annual_target !== null && activeAssignment.annual_target !== undefined
                      ? Number(activeAssignment.annual_target).toLocaleString()
                      : "—"}
                  </span>
                </div>
                <div className="rounded-lg bg-muted/30 p-2.5">
                  <span className="text-[11px] text-muted-foreground block">Cumulative Actual</span>
                  <span className="text-sm font-bold font-mono text-foreground">
                    {activeAssignment.cumulative_actual !== null && activeAssignment.cumulative_actual !== undefined
                      ? Number(activeAssignment.cumulative_actual).toLocaleString()
                      : "—"}
                  </span>
                </div>
                <div className="rounded-lg bg-emerald-500/10 p-2.5">
                  <span className="text-[11px] text-emerald-700 dark:text-emerald-300 block">Approved / Published</span>
                  <span className="text-sm font-bold text-emerald-700 dark:text-emerald-300">
                    {stats.approved} / {stats.total}
                  </span>
                </div>
                <div className="rounded-lg bg-muted/40 p-2.5">
                  <span className="text-[11px] text-muted-foreground block">Not Reported</span>
                  <span className="text-sm font-bold text-foreground">{stats.notReported}</span>
                </div>
              </div>
            )}
          </div>

          {/* Period Cards */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-primary" />
                  Period Reporting Detail
                </h4>
                <p className="text-xs text-muted-foreground">
                  Period-by-period targets, reported actuals, approval status, and supporting attachments.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant={periodFilter === "all" ? "default" : "outline"}
                  onClick={() => setPeriodFilter("all")}
                  className="h-7 text-xs"
                >
                  All ({stats.total})
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={periodFilter === "approved" ? "default" : "outline"}
                  onClick={() => setPeriodFilter("approved")}
                  className="h-7 text-xs"
                >
                  Approved ({stats.approved})
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={periodFilter === "reported" ? "default" : "outline"}
                  onClick={() => setPeriodFilter("reported")}
                  className="h-7 text-xs"
                >
                  Reported ({stats.reported})
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={periodFilter === "not_reported" ? "default" : "outline"}
                  onClick={() => setPeriodFilter("not_reported")}
                  className="h-7 text-xs"
                >
                  Not Reported ({stats.notReported})
                </Button>
              </div>
            </div>

            {isRecordsLoading ? (
              <div className="p-6 text-center text-xs text-muted-foreground border rounded-xl bg-card">
                Loading period reports...
              </div>
            ) : filteredCards.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground border rounded-xl bg-card">
                No periods match the selected filter.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredCards.map((card) => {
                  const isApproved =
                    card.status === "published" ||
                    card.status === "approved" ||
                    card.status === "confirmed";
                  const isRejected =
                    card.status === "clarification_requested" || card.status === "rejected";

                  return (
                    <div
                      key={card.key}
                      className="rounded-xl border bg-card p-4 shadow-xs space-y-2.5 flex flex-col justify-between"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-foreground truncate flex items-center gap-1.5" title={card.period_label}>
                              <span>{card.period_label}</span>
                              {card.is_locked ? (
                                <Lock className="h-3 w-3 text-muted-foreground shrink-0" />
                              ) : (
                                <Unlock className="h-3 w-3 text-emerald-600 shrink-0" />
                              )}
                            </div>
                            {card.start_date && (
                              <div className="text-[11px] text-muted-foreground font-mono">
                                {card.start_date} {card.end_date ? `– ${card.end_date}` : ""}
                              </div>
                            )}
                          </div>
                          <Badge
                            variant={
                              isApproved
                                ? "default"
                                : isRejected
                                ? "destructive"
                                : card.status !== "not_reported"
                                ? "secondary"
                                : "outline"
                            }
                            className="text-[10px] capitalize shrink-0"
                          >
                            {card.status.replace(/_/g, " ")}
                          </Badge>
                        </div>

                        <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/30 p-2 text-[11px]">
                          <div>
                            <span className="text-muted-foreground block">Target</span>
                            <span className="font-mono font-semibold text-foreground">
                              {card.target !== null ? `${Number(card.target).toLocaleString()} ${card.unit}` : "—"}
                            </span>
                          </div>
                          <div>
                            <span className="text-muted-foreground block">Actual</span>
                            <span className="font-mono font-bold text-foreground">
                              {card.actual !== null ? `${Number(card.actual).toLocaleString()} ${card.unit}` : "—"}
                            </span>
                          </div>
                          <div>
                            <span className="text-muted-foreground block">Achv</span>
                            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                              {card.achievement !== null ? `${card.achievement}%` : "—"}
                            </span>
                          </div>
                        </div>

                        {card.reporter && (
                          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                            <UserIcon className="h-3 w-3 shrink-0" />
                            <span className="truncate">{card.reporter}</span>
                          </div>
                        )}

                        {card.narrative && (
                          <p className="text-[11px] text-muted-foreground italic line-clamp-2" title={card.narrative}>
                            &ldquo;{card.narrative}&rdquo;
                          </p>
                        )}
                      </div>

                      {Array.isArray(card.attachments) && card.attachments.length > 0 && (
                        <div className="pt-2 border-t border-border/50">
                          <NationalEvidenceList attachments={card.attachments} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

"use client";

import React, { useMemo, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Layers,
  AlertTriangle,
  Scale,
  User as UserIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import Loading01 from "@/features/template/component/Loading/Loading01";
import { NationalEvidenceList } from "@/components/common/NationalEvidenceList";
import {
  useGetGclAssignmentsQuery,
  useGetGclAssignmentWindowsQuery,
  useGetGclAssignmentReportsQuery,
  type GclProductionAssignment,
} from "@/redux/api/gclApi";

interface Props {
  producerId: string;
}

type PeriodFilter = "all" | "reported" | "approved" | "not_reported";

export function GclProducerProductionDetailTab({ producerId }: Props) {
  const { data: assignments = [], isLoading: isAssignmentsLoading } = useGetGclAssignmentsQuery(
    { gcl_producer_id: producerId },
    { skip: !producerId }
  );

  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string>("");
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>("all");

  const activeAssignment: GclProductionAssignment | undefined = useMemo(() => {
    if (!assignments.length) return undefined;
    return assignments.find((a) => a.assignment_id === selectedAssignmentId) || assignments[0];
  }, [assignments, selectedAssignmentId]);

  const effectiveAssignmentId = activeAssignment?.assignment_id || "";

  const { data: windows = [], isFetching: isWindowsLoading } = useGetGclAssignmentWindowsQuery(
    effectiveAssignmentId,
    { skip: !effectiveAssignmentId }
  );

  const { data: allReports = [], isFetching: isReportsLoading } = useGetGclAssignmentReportsQuery(
    { gcl_producer_id: producerId },
    { skip: !producerId }
  );

  const reports = useMemo(
    () => (allReports as any[]).filter((r) => !effectiveAssignmentId || r.assignment_id === effectiveAssignmentId),
    [allReports, effectiveAssignmentId]
  );

  const periodCards = useMemo(() => {
    const reportByPeriod = new Map<string, any>();
    (reports as any[]).forEach((r) => {
      if (r.period_key) {
        reportByPeriod.set(r.period_key, r);
      }
    });

    const cards = (windows || []).map((w) => {
      const report = reportByPeriod.get(w.period_key) || null;
      return {
        key: w.period_key,
        period_label: w.period_label || w.period_key,
        start_date: w.period_start_date,
        end_date: w.period_end_date,
        window_status: w.window_status,
        is_open: w.is_open,
        report,
        status: report?.status || "not_reported",
      };
    });

    // Include any historical reports not present in current window list
    const windowKeys = new Set(cards.map((c) => c.key));
    (reports as any[]).forEach((r) => {
      const key = r.period_key || r.report_id;
      if (!windowKeys.has(key)) {
        cards.push({
          key,
          period_label: r.period_key || r.report_date || "Reported Period",
          start_date: r.report_date,
          end_date: r.report_date,
          window_status: "locked",
          is_open: false,
          report: r,
          status: r.status || "submitted",
        });
      }
    });

    return cards;
  }, [windows, reports]);

  const stats = useMemo(() => {
    const total = periodCards.length;
    const reported = periodCards.filter((c) => c.status !== "not_reported").length;
    const approved = periodCards.filter((c) => c.status === "approved").length;
    const pendingOrReturned = periodCards.filter(
      (c) => c.status === "submitted" || c.status === "returned" || c.status === "draft"
    ).length;
    const notReported = periodCards.filter((c) => c.status === "not_reported").length;
    return { total, reported, approved, pendingOrReturned, notReported };
  }, [periodCards]);

  const filteredCards = useMemo(() => {
    return periodCards.filter((c) => {
      if (periodFilter === "reported") return c.status !== "not_reported";
      if (periodFilter === "approved") return c.status === "approved";
      if (periodFilter === "not_reported") return c.status === "not_reported";
      return true;
    });
  }, [periodCards, periodFilter]);

  if (isAssignmentsLoading) {
    return <Loading01 />;
  }

  if (!assignments.length) {
    return (
      <div className="rounded-xl border border-dashed p-8 text-center bg-card/40 space-y-2">
        <Scale className="h-8 w-8 mx-auto text-muted-foreground/60" />
        <p className="text-sm font-semibold text-foreground">No Production Items Assigned</p>
        <p className="text-xs text-muted-foreground">
          Assign production items to this GCL producer under a Reporting Plan to view period reporting details.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Selector Header */}
      <div className="rounded-xl border bg-card p-4 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <Scale className="h-4 w-4 text-primary" />
              Assigned Production Reporting
            </h3>
            <p className="text-xs text-muted-foreground">
              Select an assigned production item to inspect its period classification, approval status, and submitted evidence.
            </p>
          </div>

          <div className="w-full md:w-[380px]">
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              Assigned Production Item ({assignments.length})
            </label>
            <select
              value={effectiveAssignmentId}
              onChange={(e) => {
                setSelectedAssignmentId(e.target.value);
                setPeriodFilter("all");
              }}
              className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs font-medium"
            >
              {assignments.map((a) => (
                <option key={a.assignment_id} value={a.assignment_id}>
                  {a.productionItem?.name || a.production_item_id} — {a.reportingFrequency?.name || "Frequency"}
                  {a.plan?.title ? ` (${a.plan.title})` : ""}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Selected Assignment Metadata + Summary */}
        {activeAssignment && (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 pt-2 border-t border-border/60">
            <div className="rounded-lg bg-muted/30 p-2.5">
              <span className="text-[11px] text-muted-foreground block">Production Item</span>
              <span className="text-xs font-semibold text-foreground truncate block">
                {activeAssignment.productionItem?.name || "—"}
              </span>
              <span className="text-[10px] font-mono text-muted-foreground">
                {activeAssignment.productionItem?.code}
              </span>
            </div>
            <div className="rounded-lg bg-muted/30 p-2.5">
              <span className="text-[11px] text-muted-foreground block">Frequency</span>
              <span className="text-xs font-semibold text-foreground">
                {activeAssignment.reportingFrequency?.name || "—"}
              </span>
              <span className="text-[10px] text-muted-foreground block">
                Unit: {activeAssignment.defaultUnit?.symbol || activeAssignment.defaultUnit?.name || activeAssignment.productionItem?.primaryUnit?.symbol || "—"}
              </span>
            </div>
            <div className="rounded-lg bg-muted/30 p-2.5">
              <span className="text-[11px] text-muted-foreground block">Total Periods</span>
              <span className="text-sm font-bold text-foreground">{stats.total}</span>
            </div>
            <div className="rounded-lg bg-emerald-500/10 p-2.5">
              <span className="text-[11px] text-emerald-700 dark:text-emerald-300 block">Approved</span>
              <span className="text-sm font-bold text-emerald-700 dark:text-emerald-300">{stats.approved}</span>
            </div>
            <div className="rounded-lg bg-amber-500/10 p-2.5">
              <span className="text-[11px] text-amber-700 dark:text-amber-300 block">Pending / Returned</span>
              <span className="text-sm font-bold text-amber-700 dark:text-amber-300">{stats.pendingOrReturned}</span>
            </div>
            <div className="rounded-lg bg-muted/40 p-2.5">
              <span className="text-[11px] text-muted-foreground block">Not Reported</span>
              <span className="text-sm font-bold text-foreground">{stats.notReported}</span>
            </div>
          </div>
        )}
      </div>

      {/* Period Cards Section */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-foreground flex items-center gap-2">
              <Calendar className="h-4 w-4 text-primary" />
              Period Classification &amp; Reporting Status
            </h4>
            <p className="text-xs text-muted-foreground">
              Period-by-period submissions, approval state, reporter details, and supporting evidence.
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

        {isWindowsLoading || isReportsLoading ? (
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
              const r = card.report;
              const obs = r?.observations?.[0];
              const attachments = Array.isArray(r?.attachments_json) ? r.attachments_json : [];
              const reporterName = r?.submitter?.full_name || r?.source_sender;

              return (
                <div
                  key={card.key}
                  className="rounded-xl border bg-card p-4 shadow-xs space-y-2.5 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-foreground truncate" title={card.period_label}>
                          {card.period_label}
                        </div>
                        <div className="text-[11px] text-muted-foreground font-mono">
                          {card.start_date} &ndash; {card.end_date}
                        </div>
                      </div>
                      <Badge
                        variant={
                          card.status === "approved"
                            ? "default"
                            : card.status === "returned"
                            ? "destructive"
                            : card.status === "submitted"
                            ? "secondary"
                            : "outline"
                        }
                        className="text-[10px] capitalize shrink-0"
                      >
                        {card.status.replace("_", " ")}
                      </Badge>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/30 p-2 text-[11px]">
                      <div>
                        <span className="text-muted-foreground block">Reported Value</span>
                        <span className="font-mono font-bold text-foreground">
                          {obs
                            ? obs.data_state === "numeric"
                              ? `${Number(obs.value_numeric).toLocaleString()} ${obs.sourceUnit?.symbol || ""}`
                              : String(obs.data_state).toUpperCase()
                            : "—"}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block">Window</span>
                        <span className="font-medium capitalize text-foreground">
                          {card.window_status}
                        </span>
                      </div>
                    </div>

                    {reporterName && (
                      <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                        <UserIcon className="h-3 w-3 shrink-0" />
                        <span className="truncate">{reporterName}</span>
                      </div>
                    )}

                    {r?.highlights_remarks && (
                      <p className="text-[11px] text-muted-foreground italic line-clamp-2" title={r.highlights_remarks}>
                        &ldquo;{r.highlights_remarks}&rdquo;
                      </p>
                    )}

                    {r?.review_comments && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-300 line-clamp-2">
                        Review: {r.review_comments}
                      </p>
                    )}
                  </div>

                  {attachments.length > 0 && (
                    <div className="pt-2 border-t border-border/50">
                      <NationalEvidenceList attachments={attachments} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

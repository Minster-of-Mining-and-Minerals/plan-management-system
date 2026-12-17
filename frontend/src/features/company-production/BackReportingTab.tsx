"use client";

import { useEffect, useMemo, useState } from "react";
import { History, LockOpen, Lock, CalendarClock } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  useGetReportingHierarchyQuery,
  useGetPeriodOpeningsQuery,
  useOpenReportingPeriodMutation,
  useCloseReportingPeriodOpeningMutation,
} from "@/redux/api/productionApi";
import type { CompanyProductionAssignment, ReportingHierarchyNode } from "@/redux/types/production";
import { addDays, generateCalendarPeriods, MONTHS_BY_PREFIX } from "@/lib/productionPeriods";
import { usePermissions } from "@/hooks/usePermissions";

const today = () => new Date().toISOString().slice(0, 10);

/** Reporting-level periods of the schedule (months under quarters, or the periods themselves). */
function reportingPeriods(root?: ReportingHierarchyNode): ReportingHierarchyNode[] {
  if (!root) return [];
  // Daily reporting: the month nodes holding the day matrix are what gets opened
  return (root.children || []).flatMap((p) =>
    p.children && p.children.length
      ? p.children.filter((c) => c.isReportingLevel !== false || c.requiresDailyMatrix)
      : [p]
  );
}

export function BackReportingTab({
  assignments,
  initialAssignmentId,
  hideSelector = false,
}: {
  assignments: CompanyProductionAssignment[];
  initialAssignmentId?: string;
  hideSelector?: boolean;
}) {
  const { canAny } = usePermissions();
  const canManage = canAny([
    "COMPANY_PRODUCTION:MANAGE",
    "COMPANY_PRODUCTION:ASSIGN",
    "COMPANY_PRODUCTION:UPDATE",
  ] as any);
  const reportable = assignments.filter((a) => a.is_active);
  const [assignmentId, setAssignmentId] = useState<string>(
    initialAssignmentId || reportable[0]?.assignment_id || ""
  );
  useEffect(() => {
    if (initialAssignmentId) {
      setAssignmentId(initialAssignmentId);
    } else if (!assignmentId && reportable[0]) {
      setAssignmentId(reportable[0].assignment_id);
    }
  }, [initialAssignmentId, assignmentId, reportable]);

  const selected = reportable.find((a) => a.assignment_id === assignmentId);
  const isDocOnly = selected?.license?.licenseType?.reporting_mode === "document_only";
  const isDaily = !isDocOnly && selected?.reportingFrequency?.code === "daily";

  const { data: bundle, isFetching } = useGetReportingHierarchyQuery(
    { assignmentId },
    { skip: !assignmentId || isDocOnly }
  );
  const { data: openings = [] } = useGetPeriodOpeningsQuery(assignmentId, { skip: !assignmentId });
  const [openPeriod, { isLoading: opening }] = useOpenReportingPeriodMutation();
  const [closeOpening] = useCloseReportingPeriodOpeningMutation();

  const periods = useMemo(() => {
    if (isDocOnly && selected) {
      const effStart = selected.effective_from || `${new Date().getFullYear()}-01-01`;
      let effEnd = selected.effective_to;
      if (!effEnd) {
        const [sY, sM, sD] = effStart.split("-").map(Number);
        const nextYear = new Date(Date.UTC(sY + 1, sM - 1, sD - 1));
        effEnd = nextYear.toISOString().split("T")[0];
      }
      const freqCode = String(selected.reportingFrequency?.code || "").toLowerCase();
      const depthStr = String(selected.target_allocation_depth || "").toLowerCase();
      const prefix =
        freqCode === "monthly" || depthStr === "monthly"
          ? "M"
          : freqCode === "semi_annual" || freqCode === "half_year" || depthStr === "semi_annual" || depthStr === "half_year"
          ? "H"
          : freqCode === "annual" || freqCode === "yearly" || depthStr === "annual"
          ? "Y"
          : "Q";
      const monthsPerPeriod = MONTHS_BY_PREFIX[prefix] ?? 3;
      const overrideCal = String((selected as any)?.calendar_system_override || "").toUpperCase();
      const freqBasis = String(selected.reportingFrequency?.calendar_basis || "").toLowerCase();
      const effectiveCal: "EC" | "GC" =
        overrideCal === "GC" || (!overrideCal && freqBasis === "gregorian") ? "GC" : "EC";
      const isCustom = Boolean(selected.is_custom_reporting_window);
      const freq = selected.reportingFrequency as any;
      const closeDaysAfter = isCustom
        ? Number(selected.reporting_phase_close_days_after ?? 0)
        : Number(freq?.reporting_phase_close_days_after ?? 0);
      const allowGrace = isCustom
        ? selected.allow_grace_period !== false
        : freq?.allow_grace_period !== false;
      const todayStr = today();

      return generateCalendarPeriods(effStart, effEnd, monthsPerPeriod, prefix, effectiveCal).map(
        (sl): ReportingHierarchyNode => {
          const closeDate = allowGrace ? addDays(sl.end, closeDaysAfter) : sl.end;
          const isLockedPast = todayStr > closeDate;
          return {
            id: `doc-${sl.start}`,
            label: sl.label,
            level: 1,
            periodType: prefix === "M" ? "month" : prefix === "H" ? "half_year" : prefix === "Y" ? "year" : "quarter",
            startDate: sl.start,
            endDate: sl.end,
            targetQuantity: 0,
            actualQuantity: 0,
            unitSymbol: "",
            hasReport: false,
            isReportingLevel: true,
            children: [],
            classification: {
              status: isLockedPast ? "LOCKED_PAST" : "OPEN_FOR_REPORTING",
              isAccessible: !isLockedPast,
              reason: isLockedPast ? `Closed on ${closeDate}` : `Open until ${closeDate}`,
            },
          } as unknown as ReportingHierarchyNode;
        }
      );
    }
    return reportingPeriods(bundle?.hierarchy);
  }, [isDocOnly, selected, bundle]);
  const activeByStart = useMemo(
    () => Object.fromEntries(openings.filter((o) => o.is_active).map((o) => [o.period_start_date, o])),
    [openings]
  );
  // Past periods whose normal window has closed (can be opened and closed as many times as needed)
  const closedPast = periods.filter((p) => {
    if (activeByStart[p.startDate] || p.classification.status === "LOCKED_PAST") return true;
    const isCustom = Boolean(selected?.is_custom_reporting_window);
    const freq = selected?.reportingFrequency as any;
    const closeDaysAfter = isCustom
      ? Number(selected?.reporting_phase_close_days_after ?? 0)
      : Number(freq?.reporting_phase_close_days_after ?? 0);
    const allowGrace = isCustom
      ? selected?.allow_grace_period !== false
      : freq?.allow_grace_period !== false;
    const closeDate = allowGrace ? addDays(p.endDate, closeDaysAfter) : p.endDate;
    return today() > closeDate;
  });

  const [dialog, setDialog] = useState<ReportingHierarchyNode | null>(null);
  const [openUntil, setOpenUntil] = useState(addDays(today(), 7));
  const [reason, setReason] = useState("");

  const startOpen = (p: ReportingHierarchyNode) => {
    setDialog(p);
    setOpenUntil(activeByStart[p.startDate]?.open_until || addDays(today(), 7));
    setReason(activeByStart[p.startDate]?.reason || "");
  };

  const submit = async () => {
    if (!dialog) return;
    if (!reason.trim()) {
      toast.error("Please give a reason for opening this period.");
      return;
    }
    try {
      await openPeriod({
        assignmentId,
        period_start_date: dialog.startDate,
        ...(isDaily ? { period_end_date: dialog.endDate, period_label: dialog.label } : {}),
        open_until: openUntil,
        reason: reason.trim(),
      }).unwrap();
      toast.success(`${dialog.label} is open for back reporting until ${openUntil}.`);
      setDialog(null);
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to open the period.");
    }
  };

  const close = async (openingId: string, label: string) => {
    try {
      await closeOpening({ assignmentId, openingId }).unwrap();
      toast.success(`${label} closed for reporting.`);
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to close the period.");
    }
  };

  return (
    <div className="space-y-4">
      <Card className="shadow-xs border-border/60">
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <History className="h-4 w-4 text-primary" /> Back reporting
          </CardTitle>
          <CardDescription className="text-xs">
            Only the current reporting period is open by default. Open a past period here when a report was missed;
            it stays open until the date you choose, then locks again.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!hideSelector && (
            <div className="max-w-lg space-y-1.5">
              <Label className="text-xs font-semibold">Production assignment</Label>
              <select
                value={assignmentId}
                onChange={(e) => setAssignmentId(e.target.value)}
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              >
                {reportable.map((a) => (
                  <option key={a.assignment_id} value={a.assignment_id}>
                    {a.company?.name ? `${a.company.name} — ` : ""}
                    {a.productionItem?.name || "Item"} — {a.license?.license_number || "License"} (
                    {a.reportingFrequency?.name || "—"})
                  </option>
                ))}
              </select>
            </div>
          )}

          {isDaily && (
            <p className="text-xs text-muted-foreground">
              Daily reporting: opening a month opens every day of that month that is still missing a report.
            </p>
          )}

          {!assignmentId ? (
            <p className="text-sm text-muted-foreground">No active production assignments.</p>
          ) : isFetching ? (
            <p className="text-sm text-muted-foreground">Loading periods…</p>
          ) : !isDocOnly && !bundle?.approvedTargetVersion ? (
            <p className="text-sm text-muted-foreground">Reporting starts after the target is approved.</p>
          ) : closedPast.length === 0 ? (
            <p className="text-sm text-muted-foreground">There are no closed past periods without a report.</p>
          ) : (
            <div className="divide-y rounded-lg border">
              {closedPast.map((p) => {
                const active = activeByStart[p.startDate];
                return (
                  <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                    <div className="space-y-0.5">
                      <div className="text-sm font-semibold">{p.label}</div>
                      <div className="text-xs text-muted-foreground">
                        {active ? (
                          <>
                            Open until <strong>{active.open_until}</strong> · {active.reason}
                          </>
                        ) : (
                          p.classification.reason
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {!canManage ? (
                        active ? (
                          <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100">Open</Badge>
                        ) : (
                          <Badge variant="outline">Locked</Badge>
                        )
                      ) : active ? (
                        <>
                          <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100">
                            <LockOpen className="h-3 w-3 mr-1" /> Open
                          </Badge>
                          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => startOpen(p)}>
                            <CalendarClock className="h-3.5 w-3.5 mr-1" /> Extend
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs text-red-600"
                            onClick={() => close(active.opening_id, p.label)}
                          >
                            <Lock className="h-3.5 w-3.5 mr-1" /> Close
                          </Button>
                        </>
                      ) : (
                        <Button size="sm" className="h-8 text-xs" onClick={() => startOpen(p)}>
                          <LockOpen className="h-3.5 w-3.5 mr-1" /> Open for reporting
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {openings.length > 0 && (
            <div className="space-y-2 pt-2">
              <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">History</div>
              <div className="divide-y rounded-lg border text-xs">
                {openings.map((o) => (
                  <div key={o.opening_id} className="flex flex-wrap items-center justify-between gap-2 p-2.5">
                    <span className="font-medium">{o.period_label || `${o.period_start_date} ~ ${o.period_end_date}`}</span>
                    <span className="text-muted-foreground">
                      until {o.open_until} · {o.openedByUser?.full_name || "—"} ·{" "}
                      {o.revoked_at ? "closed" : o.is_active ? "open" : "expired"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!dialog} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Open {dialog?.label} for back reporting</DialogTitle>
            <DialogDescription>
              Reporters can submit this period until the date below. Other past periods stay locked.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Open until</Label>
              <Input type="date" value={openUntil} min={today()} max={addDays(today(), 90)} onChange={(e) => setOpenUntil(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">
                Reason <span className="text-destructive">*</span>
              </Label>
              <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Site data arrived late" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={opening}>
              {opening ? "Opening…" : "Open period"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

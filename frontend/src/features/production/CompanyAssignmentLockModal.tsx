"use client";

import React, { useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Lock,
  Unlock,
  Calendar,
  ShieldAlert,
  Timer,
} from "lucide-react";
import {
  useGetReportingHierarchyQuery,
  useGetPeriodOpeningsQuery,
  useOpenReportingPeriodMutation,
  useCloseReportingPeriodOpeningMutation,
  type PeriodOpening,
} from "@/redux/api/productionApi";
import type { CompanyProductionAssignment } from "@/redux/types/production";
import { toast } from "sonner";

interface CompanyAssignmentLockModalProps {
  isOpen: boolean;
  onClose: () => void;
  assignment: CompanyProductionAssignment | null;
}

interface ResolvedPeriodItem {
  label: string;
  startDate: string;
  endDate: string;
  accessStatus?: string;
  isAccessible: boolean;
  hasReport?: boolean;
  reason?: string;
  windowDetails?: any;
}

function formatDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function CompanyAssignmentLockModal({
  isOpen,
  onClose,
  assignment,
}: CompanyAssignmentLockModalProps) {
  const assignmentId = assignment?.assignment_id || "";
  const { data: hierarchyData, isLoading: hierarchyLoading } =
    useGetReportingHierarchyQuery(
      { assignmentId },
      { skip: !isOpen || !assignmentId }
    );
  const { data: openings = [] } = useGetPeriodOpeningsQuery(assignmentId, {
    skip: !isOpen || !assignmentId,
  });

  const [openPeriod, { isLoading: isOpening }] = useOpenReportingPeriodMutation();
  const [closeOpening, { isLoading: isClosing }] =
    useCloseReportingPeriodOpeningMutation();

  const [activePeriod, setActivePeriod] = useState<ResolvedPeriodItem | null>(null);
  const [targetAction, setTargetAction] = useState<"unlock" | "lock" | null>(null);
  const [activeOpeningToLock, setActiveOpeningToLock] = useState<PeriodOpening | null>(null);
  const [selectedDurationDays, setSelectedDurationDays] = useState<number | null>(5);
  const [unlockedUntilDraft, setUnlockedUntilDraft] = useState<string>("");
  const [reasonDraft, setReasonDraft] = useState<string>("");

  const todayStr = useMemo(() => hierarchyData?.today || formatDate(new Date()), [hierarchyData?.today]);

  const periods = useMemo<ResolvedPeriodItem[]>(() => {
    const root = hierarchyData?.hierarchy;
    const list: ResolvedPeriodItem[] = [];
    const walk = (node: any) => {
      if (!node) return;
      if (node.startDate && node.endDate && (!Array.isArray(node.children) || node.children.length === 0)) {
        const cls = node.classification || node;
        const status = cls.status || node.accessStatus;
        const isAccessible =
          typeof cls.isAccessible === "boolean"
            ? cls.isAccessible
            : typeof node.isAccessible === "boolean"
              ? node.isAccessible
              : status === "CURRENT" ||
                status === "OPEN" ||
                status === "GRACE_PERIOD" ||
                status === "AVAILABLE_PAST";

        list.push({
          label: node.label || `${node.startDate} → ${node.endDate}`,
          startDate: node.startDate,
          endDate: node.endDate,
          accessStatus: status,
          isAccessible,
          hasReport: Boolean(node.hasReport || node.report),
          reason: cls.reason || node.reason,
          windowDetails: cls.windowDetails || node.windowDetails,
        });
      }
      if (Array.isArray(node.children)) {
        node.children.forEach(walk);
      }
    };
    walk(root);
    return list;
  }, [hierarchyData]);

  const activeOpenings = useMemo(
    () =>
      openings.filter(
        (o) =>
          o.is_active !== false &&
          !o.revoked_at &&
          (!o.open_until || String(o.open_until).slice(0, 10) >= todayStr)
      ),
    [openings, todayStr]
  );

  const findOpeningForPeriod = (startDate: string, endDate: string) =>
    activeOpenings.find(
      (o) => o.period_start_date <= endDate && o.period_end_date >= startDate
    ) || null;

  const handleSelectDuration = (days: number) => {
    setSelectedDurationDays(days);
    const d = new Date();
    d.setDate(d.getDate() + days);
    setUnlockedUntilDraft(formatDate(d));
  };

  const handleOpenAction = (
    period: ResolvedPeriodItem,
    action: "unlock" | "lock",
    opening: PeriodOpening | null = null
  ) => {
    setActivePeriod(period);
    setTargetAction(action);
    setActiveOpeningToLock(opening);
    if (action === "unlock") {
      setReasonDraft("On-demand reporting window opened for company submission.");
      handleSelectDuration(5);
    } else {
      setReasonDraft("Administrative lock applied.");
      setSelectedDurationDays(null);
      setUnlockedUntilDraft("");
    }
  };

  const handleCancelAction = () => {
    setActivePeriod(null);
    setTargetAction(null);
    setActiveOpeningToLock(null);
    setReasonDraft("");
    setUnlockedUntilDraft("");
    setSelectedDurationDays(null);
  };

  const handleApplyAction = async () => {
    if (!assignmentId || !activePeriod || !targetAction) return;

    if (targetAction === "unlock") {
      if (!unlockedUntilDraft) {
        toast.error("Please select an 'Open Until' date.");
        return;
      }
      try {
        await openPeriod({
          assignmentId,
          period_start_date: activePeriod.startDate,
          period_end_date: activePeriod.endDate,
          period_label: activePeriod.label,
          open_until: unlockedUntilDraft,
          reason: reasonDraft.trim() || "Opened on demand by Federal Administration",
        }).unwrap();
        toast.success(
          `Period ${activePeriod.label} opened on demand until ${unlockedUntilDraft}. It will automatically lock itself after.`
        );
        handleCancelAction();
      } catch (err: any) {
        toast.error(err?.data?.message || err?.message || "Failed to open reporting window.");
      }
      return;
    }

    if (targetAction === "lock" && activeOpeningToLock) {
      try {
        await closeOpening({
          assignmentId,
          openingId: activeOpeningToLock.opening_id,
        }).unwrap();
        toast.success(`Period ${activePeriod.label} on-demand opening locked.`);
        handleCancelAction();
      } catch (err: any) {
        toast.error(err?.data?.message || err?.message || "Failed to lock reporting window.");
      }
    }
  };

  if (!assignment) return null;

  const productName =
    (assignment as any)?.mineral?.name ||
    assignment?.productionItem?.name ||
    "Assigned Product";

  const planCycleStart =
    (assignment as any)?.plan?.start_date || assignment.effective_from || "—";
  const planCycleEnd =
    (assignment as any)?.plan?.end_date || assignment.effective_to || "Ongoing";

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="w-full max-w-4xl sm:max-w-4xl lg:max-w-5xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-amber-50 dark:bg-amber-950/50 rounded-lg text-amber-600 dark:text-amber-400">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold">
                Reporting Window &amp; Period Lock Management
              </DialogTitle>
              <p className="text-xs text-slate-500">
                Past and future periods outside the configured window are automatically locked. Open periods on demand for 5, 10, 15, 30, or custom days with automatic self-locking.
              </p>
            </div>
          </div>
        </DialogHeader>

        {/* Assignment Metadata Banner */}
        <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-slate-500 font-medium">Company: </span>
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {assignment.company?.name || "Company"}
              </span>
            </div>
            <div>
              <span className="text-slate-500 font-medium">Reporting Cycle: </span>
              <span className="font-semibold capitalize text-slate-900 dark:text-slate-100">
                {assignment.reportingFrequency?.name || "Daily"}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-slate-500 font-medium">Assigned Product: </span>
            <span className="font-medium text-slate-800 dark:text-slate-200">
              {productName}
            </span>
            {assignment.license?.license_number && (
              <Badge variant="outline" className="font-mono text-[10px]">
                {assignment.license.license_number}
              </Badge>
            )}
          </div>
          <div className="text-slate-500 flex items-center gap-1 font-mono text-[11px]">
            <Calendar className="h-3.5 w-3.5" />
            <span>
              Annual Cycle: {planCycleStart} to {planCycleEnd} ({periods.length} Periods)
            </span>
          </div>
        </div>

        {/* Period Lock Rows */}
        <div className="space-y-3 mt-2">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Assigned Periods &amp; Window Locking Status ({periods.length} Periods)
            </h4>
            <span className="text-[11px] text-slate-400 font-mono">
              Today: {todayStr}
            </span>
          </div>

          {hierarchyLoading ? (
            <div className="p-6 text-center text-xs text-muted-foreground">
              Loading assignment reporting periods...
            </div>
          ) : periods.length === 0 ? (
            <div className="rounded-lg border border-dashed p-4 text-xs text-muted-foreground space-y-2">
              <p>
                No sub-period schedule is available yet (or this assignment uses daily reporting).
              </p>
              {activeOpenings.length > 0 && (
                <div className="space-y-2 pt-2">
                  <div className="font-semibold text-foreground">Active On-Demand Openings:</div>
                  {activeOpenings.map((op) => (
                    <div
                      key={op.opening_id}
                      className="p-3 border rounded-lg bg-emerald-50/30 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold text-foreground">
                          {op.period_label || `${op.period_start_date} → ${op.period_end_date}`}
                        </div>
                        <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                          Open on Demand until {op.open_until} &middot; {op.reason}
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs border-amber-500 text-amber-700 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-950 font-semibold"
                        disabled={isClosing}
                        onClick={() =>
                          handleOpenAction(
                            {
                              label: op.period_label || `${op.period_start_date} → ${op.period_end_date}`,
                              startDate: op.period_start_date,
                              endDate: op.period_end_date,
                              isAccessible: true,
                            },
                            "lock",
                            op
                          )
                        }
                      >
                        <Lock className="h-3.5 w-3.5 mr-1" />
                        Lock Window
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {periods.map((p) => {
                const opening = findOpeningForPeriod(p.startDate, p.endDate);
                const isManuallyUnlocked = Boolean(opening);
                const isInCurrentDateRange = todayStr >= p.startDate && todayStr <= p.endDate;
                const isSubmitted =
                  p.hasReport ||
                  p.accessStatus === "COMPLETED" ||
                  p.accessStatus === "SUBMITTED";
                const isCurrentlyOpen =
                  isManuallyUnlocked ||
                  isInCurrentDateRange ||
                  p.isAccessible ||
                  p.accessStatus === "CURRENT" ||
                  p.accessStatus === "OPEN" ||
                  p.accessStatus === "GRACE_PERIOD" ||
                  p.accessStatus === "AVAILABLE_PAST";

                let lockBadgeText = "Locked";
                let lockBadgeColor = "bg-amber-100 text-amber-800 border-amber-300";

                if (opening) {
                  lockBadgeText = `Open on Demand (until ${opening.open_until})`;
                  lockBadgeColor =
                    "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300";
                } else if (p.accessStatus === "GRACE_PERIOD") {
                  lockBadgeText = "Grace Period (Open)";
                  lockBadgeColor =
                    "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 border-amber-300";
                } else if (isInCurrentDateRange || isCurrentlyOpen) {
                  lockBadgeText = "Active Window (Open)";
                  lockBadgeColor =
                    "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300";
                } else if (p.accessStatus === "NO_APPROVED_TARGET") {
                  lockBadgeText = "Target Pending Approval (Locked)";
                  lockBadgeColor =
                    "bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300 border-rose-300";
                } else if (p.accessStatus === "LOCKED_FUTURE" || todayStr < p.startDate) {
                  lockBadgeText = "Future Period (Locked)";
                  lockBadgeColor =
                    "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-300";
                } else {
                  lockBadgeText = "Past Period (Closed)";
                  lockBadgeColor =
                    "bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 border-amber-300";
                }

                const isInlineActive =
                  activePeriod?.startDate === p.startDate &&
                  activePeriod?.label === p.label &&
                  Boolean(targetAction);

                return (
                  <div key={`${p.label}-${p.startDate}`}>
                    <div
                      className={`grid transition-all duration-300 ease-in-out ${
                        isInlineActive
                          ? "grid-rows-[1fr] opacity-100 mb-2"
                          : "grid-rows-[0fr] opacity-0 pointer-events-none"
                      }`}
                    >
                      <div className="overflow-hidden">
                        {isInlineActive && targetAction && (
                          <div className="p-4 bg-amber-50/70 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl space-y-3 text-xs">
                            <div className="flex items-center justify-between flex-wrap gap-2">
                              <div className="flex items-center gap-2">
                                {targetAction === "unlock" ? (
                                  <>
                                    <Unlock className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                    <span className="font-bold text-sm text-emerald-900 dark:text-emerald-200">
                                      Open {p.label} on Demand
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <Lock className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                                    <span className="font-bold text-sm text-rose-900 dark:text-rose-200">
                                      Lock On-Demand Window for {p.label}
                                    </span>
                                  </>
                                )}
                              </div>
                              <Badge variant="outline" className="font-mono text-[11px]">
                                {p.startDate} ~ {p.endDate}
                              </Badge>
                            </div>

                            <p className="text-slate-600 dark:text-slate-300">
                              {targetAction === "unlock"
                                ? `Specify the range of time to open this period for ${assignment.company?.name || "this company"}. The window will open immediately and automatically lock itself once the specified duration passes.`
                                : `Revoking the on-demand opening immediately locks ${p.label} back to its configured schedule rules.`}
                            </p>

                            {targetAction === "unlock" && (
                              <div className="space-y-2 bg-white dark:bg-slate-900 p-3 rounded-lg border border-amber-200 dark:border-amber-800">
                                <Label className="text-xs font-semibold flex items-center gap-1.5">
                                  <Timer className="h-4 w-4 text-emerald-600" />
                                  Select Open Duration (Auto-locks after time passes):
                                </Label>
                                <div className="flex items-center gap-2 flex-wrap pt-1">
                                  {[5, 10, 15, 30].map((days) => (
                                    <Button
                                      key={days}
                                      type="button"
                                      size="sm"
                                      variant={selectedDurationDays === days ? "default" : "outline"}
                                      onClick={() => handleSelectDuration(days)}
                                      className={`text-xs h-7 px-3 ${
                                        selectedDurationDays === days
                                          ? "bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                                          : "border-slate-300 text-slate-700 dark:text-slate-300"
                                      }`}
                                    >
                                      +{days} Days
                                    </Button>
                                  ))}
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant={selectedDurationDays === null ? "default" : "outline"}
                                    onClick={() => setSelectedDurationDays(null)}
                                    className={`text-xs h-7 px-3 ${
                                      selectedDurationDays === null
                                        ? "bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                                        : "border-slate-300 text-slate-700 dark:text-slate-300"
                                    }`}
                                  >
                                    Custom Date
                                  </Button>
                                </div>

                                <div className="flex flex-wrap items-center gap-3 pt-2">
                                  <div>
                                    <Label htmlFor={`company-unlock-until-${p.startDate}`} className="text-[11px] text-slate-500 block mb-1">
                                      Open Until Date (Inclusive):
                                    </Label>
                                    <Input
                                      id={`company-unlock-until-${p.startDate}`}
                                      type="date"
                                      value={unlockedUntilDraft}
                                      onChange={(e) => {
                                        setSelectedDurationDays(null);
                                        setUnlockedUntilDraft(e.target.value);
                                      }}
                                      className="text-xs bg-card w-44 h-8"
                                    />
                                  </div>
                                  {unlockedUntilDraft && (
                                    <div className="text-[11px] text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 p-2 rounded border border-emerald-200 dark:border-emerald-800 flex-1 min-w-[200px]">
                                      ✓ Period will remain <strong>OPEN</strong> until <strong>{unlockedUntilDraft} 23:59</strong>, then automatically lock itself.
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}

                            <div className="space-y-1">
                              <Label htmlFor={`company-lock-reason-${p.startDate}`} className="text-xs font-semibold">
                                Administrative Justification / Reason:
                              </Label>
                              <Textarea
                                id={`company-lock-reason-${p.startDate}`}
                                rows={2}
                                value={reasonDraft}
                                onChange={(e) => setReasonDraft(e.target.value)}
                                placeholder="Enter justification for administrative audit trail..."
                                className="text-xs bg-card"
                              />
                            </div>

                            <div className="flex items-center justify-end gap-2 pt-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={handleCancelAction}
                                disabled={isOpening || isClosing}
                                className="h-8 text-xs"
                              >
                                Cancel
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                onClick={handleApplyAction}
                                disabled={isOpening || isClosing}
                                className={`h-8 text-xs flex items-center gap-1.5 font-semibold text-white ${
                                  targetAction === "unlock"
                                    ? "bg-emerald-600 hover:bg-emerald-700"
                                    : "bg-rose-600 hover:bg-rose-700"
                                }`}
                              >
                                {isOpening || isClosing
                                  ? "Updating..."
                                  : targetAction === "unlock"
                                    ? "Confirm & Open Period"
                                    : "Confirm & Lock Period"}
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    <div
                      className={`p-3 border rounded-lg transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs ${
                        isManuallyUnlocked
                          ? "bg-emerald-50/30 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800"
                          : "bg-card hover:bg-accent/10"
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                            {p.label}
                          </span>
                          <span className="text-slate-500 font-mono text-[11px]">
                            ({p.startDate} to {p.endDate})
                          </span>

                          <Badge className={`${lockBadgeColor} flex items-center gap-1 font-mono text-[10px]`}>
                            {isCurrentlyOpen ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                            {lockBadgeText}
                          </Badge>

                          {isSubmitted && (
                            <Badge variant="outline" className="text-emerald-700 border-emerald-300 text-[10px]">
                              Report Submitted
                            </Badge>
                          )}
                        </div>

                        <div className="text-slate-500 text-[11px] flex items-center gap-2 flex-wrap">
                          {opening?.open_until ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                              Unlocked until {opening.open_until} (Auto-locks after)
                            </span>
                          ) : (
                            <span>Deadline: {p.endDate}</span>
                          )}
                          {(opening?.reason || p.reason) && (
                            <span className="text-slate-600 dark:text-slate-400 italic">
                              &bull; {opening?.reason || p.reason}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {opening ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              isInlineActive && targetAction === "lock"
                                ? handleCancelAction()
                                : handleOpenAction(p, "lock", opening)
                            }
                            className="h-7 text-xs border-amber-500 text-amber-700 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-950 flex items-center gap-1 font-semibold"
                          >
                            <Lock className="h-3.5 w-3.5" />
                            {isInlineActive && targetAction === "lock" ? "Close Form" : "Lock Window"}
                          </Button>
                        ) : !isCurrentlyOpen ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              isInlineActive && targetAction === "unlock"
                                ? handleCancelAction()
                                : handleOpenAction(p, "unlock")
                            }
                            className="h-7 text-xs border-emerald-500 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950 flex items-center gap-1 font-semibold"
                          >
                            <Unlock className="h-3.5 w-3.5" />
                            {isInlineActive && targetAction === "unlock" ? "Close Form" : "Open on Demand"}
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <DialogFooter className="mt-4">
          <Button type="button" variant="outline" size="sm" onClick={onClose} className="text-xs">
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

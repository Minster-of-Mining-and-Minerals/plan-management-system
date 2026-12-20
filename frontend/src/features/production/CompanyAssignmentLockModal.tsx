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
  Clock,
  Calendar,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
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

function defaultOpenUntil(): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + 7);
  return dt.toISOString().slice(0, 10);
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

  const [selectedPeriod, setSelectedPeriod] = useState<{
    label: string;
    startDate: string;
    endDate: string;
    accessStatus?: string;
    reason?: string;
    opening?: PeriodOpening | null;
  } | null>(null);
  const [openUntil, setOpenUntil] = useState<string>(defaultOpenUntil);
  const [reason, setReason] = useState<string>("");

  const periods = useMemo(() => {
    const root = hierarchyData?.hierarchy;
    const list: Array<{
      label: string;
      startDate: string;
      endDate: string;
      accessStatus?: string;
      reason?: string;
      windowDetails?: any;
    }> = [];
    const walk = (node: any) => {
      if (!node) return;
      if (node.startDate && node.endDate && (!Array.isArray(node.children) || node.children.length === 0)) {
        const cls = node.classification || node;
        list.push({
          label: node.label || `${node.startDate} → ${node.endDate}`,
          startDate: node.startDate,
          endDate: node.endDate,
          accessStatus: cls.status || node.accessStatus,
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
    () => openings.filter((o) => o.is_active !== false && !o.revoked_at),
    [openings]
  );

  const findOpeningForPeriod = (startDate: string, endDate: string) =>
    activeOpenings.find(
      (o) =>
        o.period_start_date <= endDate && o.period_end_date >= startDate
    ) || null;

  const handleOpenWindow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignmentId || !selectedPeriod) return;
    if (!openUntil) {
      toast.error("Please select an 'Open Until' date.");
      return;
    }
    try {
      await openPeriod({
        assignmentId,
        period_start_date: selectedPeriod.startDate,
        period_end_date: selectedPeriod.endDate,
        period_label: selectedPeriod.label,
        open_until: openUntil,
        reason: reason.trim() || "Opened on demand by Federal Administration",
      }).unwrap();
      toast.success(`Reporting window opened for ${selectedPeriod.label} until ${openUntil}.`);
      setSelectedPeriod(null);
      setReason("");
    } catch (err: any) {
      toast.error(err?.data?.message || err?.message || "Failed to open reporting window.");
    }
  };

  const handleCloseOpening = async (opening: PeriodOpening) => {
    if (!assignmentId) return;
    try {
      await closeOpening({
        assignmentId,
        openingId: opening.opening_id,
      }).unwrap();
      toast.success("On-demand period opening closed.");
      setSelectedPeriod(null);
    } catch (err: any) {
      toast.error(err?.data?.message || err?.message || "Failed to close opening.");
    }
  };

  const productName =
    (assignment as any)?.mineral?.name ||
    assignment?.productionItem?.name ||
    "Assigned Product";

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-amber-600" />
            Period Lock &amp; Window Control
          </DialogTitle>
          {assignment && (
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-muted-foreground">
              <span className="font-semibold text-foreground">
                {assignment.company?.name}
              </span>
              <span>&middot;</span>
              <span>{productName}</span>
              {assignment.license?.license_number && (
                <>
                  <span>&middot;</span>
                  <Badge variant="outline" className="text-[10px] font-mono">
                    {assignment.license.license_number}
                  </Badge>
                </>
              )}
              <Badge variant="secondary" className="text-[10px] capitalize">
                {assignment.reportingFrequency?.name || "Daily"}
              </Badge>
            </div>
          )}
        </DialogHeader>

        <div className="space-y-4 py-2">
          {hierarchyLoading ? (
            <div className="p-6 text-center text-xs text-muted-foreground">
              Loading assignment reporting periods...
            </div>
          ) : periods.length === 0 ? (
            <div className="rounded-lg border border-dashed p-4 text-xs text-muted-foreground space-y-2">
              <p>
                No sub-period schedule is available yet (or this assignment uses daily reporting).
                You can still open a custom date window below if needed.
              </p>
              {activeOpenings.length > 0 && (
                <div className="space-y-1.5 pt-2">
                  <div className="font-semibold text-foreground">Active On-Demand Openings:</div>
                  {activeOpenings.map((op) => (
                    <div
                      key={op.opening_id}
                      className="flex items-center justify-between gap-2 rounded-md border bg-blue-50/50 dark:bg-blue-950/20 px-3 py-2"
                    >
                      <div>
                        <div className="font-medium text-foreground">
                          {op.period_label || `${op.period_start_date} → ${op.period_end_date}`}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Open until {op.open_until} &middot; {op.reason}
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs text-rose-600"
                        disabled={isClosing}
                        onClick={() => handleCloseOpening(op)}
                      >
                        <Lock className="h-3 w-3 mr-1" /> Lock
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {periods.map((p) => {
                const opening = findOpeningForPeriod(p.startDate, p.endDate);
                const isOpenStatus =
                  p.accessStatus === "CURRENT" ||
                  p.accessStatus === "OPEN" ||
                  p.accessStatus === "GRACE_PERIOD" ||
                  p.accessStatus === "AVAILABLE_PAST" ||
                  Boolean(opening);
                const isSelected = selectedPeriod?.label === p.label && selectedPeriod?.startDate === p.startDate;

                return (
                  <div
                    key={`${p.label}-${p.startDate}`}
                    className={`rounded-lg border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors ${
                      isSelected ? "border-amber-500 bg-amber-50/40 dark:bg-amber-950/20" : "bg-card"
                    }`}
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm text-foreground">{p.label}</span>
                        {opening ? (
                          <Badge className="bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 border-blue-300 text-[10px]">
                            <Unlock className="h-2.5 w-2.5 mr-1" />
                            Opened Until {opening.open_until}
                          </Badge>
                        ) : p.accessStatus === "GRACE_PERIOD" ? (
                          <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border-amber-300 text-[10px]">
                            <Clock className="h-2.5 w-2.5 mr-1" />
                            Grace Period
                          </Badge>
                        ) : p.accessStatus === "CURRENT" || p.accessStatus === "OPEN" ? (
                          <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300 text-[10px]">
                            <CheckCircle2 className="h-2.5 w-2.5 mr-1" />
                            Open
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px] text-rose-600 border-rose-300">
                            <Lock className="h-2.5 w-2.5 mr-1" />
                            {p.accessStatus === "LOCKED_FUTURE" ? "Upcoming (Locked)" : "Locked"}
                          </Badge>
                        )}
                      </div>
                      <div className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                        <Calendar className="h-3 w-3 shrink-0" />
                        <span>
                          {p.startDate} &rarr; {p.endDate}
                        </span>
                      </div>
                      {p.reason && (
                        <div className="text-[11px] text-muted-foreground truncate">{p.reason}</div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {opening ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs text-rose-600 border-rose-300 hover:bg-rose-50"
                          disabled={isClosing}
                          onClick={() => handleCloseOpening(opening)}
                        >
                          <Lock className="h-3.5 w-3.5 mr-1" />
                          Revoke Unlock
                        </Button>
                      ) : !isOpenStatus ? (
                        <Button
                          type="button"
                          size="sm"
                          variant={isSelected ? "default" : "outline"}
                          className="h-8 text-xs"
                          onClick={() => {
                            setSelectedPeriod({ ...p, opening: null });
                            setOpenUntil(defaultOpenUntil());
                            setReason("");
                          }}
                        >
                          <Unlock className="h-3.5 w-3.5 mr-1" />
                          Open Window
                        </Button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {selectedPeriod && (
            <form
              onSubmit={handleOpenWindow}
              className="rounded-lg border border-amber-300 bg-amber-50/40 dark:bg-amber-950/20 p-3.5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <AlertCircle className="h-4 w-4 text-amber-600" />
                  Unlock Reporting Window: {selectedPeriod.label}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-xs"
                  onClick={() => setSelectedPeriod(null)}
                >
                  Cancel
                </Button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Open Until *</Label>
                  <Input
                    type="date"
                    required
                    value={openUntil}
                    onChange={(e) => setOpenUntil(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Reason / Audit Note</Label>
                  <Textarea
                    rows={1}
                    placeholder="Reason for unlocking this period..."
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="min-h-8 text-xs resize-none"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <Button
                  type="submit"
                  size="sm"
                  disabled={isOpening}
                  className="bg-amber-600 hover:bg-amber-700 text-white h-8 text-xs"
                >
                  {isOpening ? "Unlocking..." : "Confirm Open Window"}
                </Button>
              </div>
            </form>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

"use client";

import React, { useState, useEffect } from "react";
import {
  Factory,
  Calendar,
  AlertCircle,
  Save,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  useGetFrequenciesQuery,
  useGetMeasurementUnitsQuery,
  useUpdateAssignmentMutation,
} from "@/redux/api/productionApi";
import type { CompanyProductionAssignment } from "@/redux/types/production";
import { CalendarSystemSelector } from "@/components/ui/calendar-system-selector";
import { DualCalendarDatePicker } from "@/components/ui/dual-calendar-date-picker";
import { type CalendarSystem } from "@/utils/calendarUtils";
import { toast } from "sonner";

interface EditAssignmentModalProps {
  assignment: CompanyProductionAssignment | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

export function EditAssignmentModal({
  assignment,
  open,
  onOpenChange,
  onSuccess,
}: EditAssignmentModalProps) {
  const { data: frequencies = [], isLoading: freqsLoading } = useGetFrequenciesQuery();
  const { data: allMeasurementUnits = [], isLoading: unitsLoading } = useGetMeasurementUnitsQuery({ is_active: true, operation: "production" });
  const [updateAssignment, { isLoading: isSubmitting }] = useUpdateAssignmentMutation();

  const [selectedFrequencyId, setSelectedFrequencyId] = useState("");
  const [targetDepth, setTargetDepth] = useState<"annual" | "semi_annual" | "quarterly" | "monthly" | "daily">("quarterly");
  const [selectedUnitId, setSelectedUnitId] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState("2026-07-08");
  const [effectiveTo, setEffectiveTo] = useState("2027-07-07");
  const [calendarSystemOverride, setCalendarSystemOverride] = useState<string>("");
  const [allowPastReporting, setAllowPastReporting] = useState(false);
  const [pastReportingDuration, setPastReportingDuration] = useState("7");
  const [pastReportingUnit, setPastReportingUnit] = useState<"days" | "months" | "quarters" | "years">("days");
  const [allowReportUpdates, setAllowReportUpdates] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [notes, setNotes] = useState("");

  const lastInitializedIdRef = React.useRef<string | null>(null);

  useEffect(() => {
    if (open && assignment && lastInitializedIdRef.current !== assignment.assignment_id) {
      lastInitializedIdRef.current = assignment.assignment_id;
      setSelectedFrequencyId(assignment.reporting_frequency_id || "");
      setTargetDepth(assignment.target_allocation_depth || "quarterly");
      setSelectedUnitId(assignment.default_reporting_unit_id || "");
      setEffectiveFrom(assignment.effective_from || "2026-07-08");
      setEffectiveTo(assignment.effective_to || "2027-07-07");
      setCalendarSystemOverride((assignment as any).calendar_system_override || "");
      setAllowPastReporting(Boolean(assignment.allow_past_reporting));
      setPastReportingDuration(String(assignment.past_reporting_duration ?? 7));
      setPastReportingUnit((assignment.past_reporting_unit as any) || "days");
      setAllowReportUpdates(Boolean(assignment.allow_report_updates));
      setIsActive(assignment.is_active ?? true);
      setNotes(assignment.notes || "");
    } else if (!open) {
      lastInitializedIdRef.current = null;
    }
  }, [open, assignment]);

  if (!assignment) return null;

  const isDocOnly = assignment.license?.licenseType?.reporting_mode === "document_only";
  const item = assignment.productionItem;
  const unitsFromSupported = item?.supportedUnits?.map((u) => u.measurementUnit).filter(Boolean) || [];
  const directUnits = [
    item?.baseUnit,
    item?.defaultReportingUnit,
    assignment.defaultReportingUnit,
  ].filter(Boolean);

  const unitMap = new Map<string, any>();
  [...unitsFromSupported, ...directUnits].forEach((u: any) => {
    if (u && u.unit_id && !unitMap.has(u.unit_id)) {
      unitMap.set(u.unit_id, u);
    }
  });

  const availableUnits = unitMap.size > 0 ? Array.from(unitMap.values()) : allMeasurementUnits;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedFrequencyId) {
      toast.error("Please select a reporting frequency.");
      return;
    }

    try {
      await updateAssignment({
        id: assignment.assignment_id,
        data: {
          reporting_frequency_id: selectedFrequencyId,
          target_allocation_depth: targetDepth,
          default_reporting_unit_id: selectedUnitId || undefined,
          effective_from: effectiveFrom,
          effective_to: effectiveTo || null,
          calendar_system_override: calendarSystemOverride ? (calendarSystemOverride as "EC" | "GC") : null,
          allow_past_reporting: allowPastReporting,
          past_reporting_duration: allowPastReporting ? Number(pastReportingDuration) || 0 : 0,
          past_reporting_unit: allowPastReporting ? pastReportingUnit : "days",
          allow_report_updates: allowReportUpdates,
          is_active: isActive,
          notes: notes || null,
        },
      }).unwrap();

      toast.success("Production reporting configuration updated successfully.");
      onOpenChange(false);
      onSuccess?.();
    } catch (err: any) {
      toast.error(err?.data?.message || err?.message || "Failed to update configuration.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[550px]">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg">
              <Factory className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold">
                Edit Production Reporting Configuration
              </DialogTitle>
              <p className="text-xs text-slate-500">
                Update reporting parameters for {item?.name || "Production Item"}.
              </p>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          {/* Item details (read-only) */}
          <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div>
              <div className="text-xs text-slate-500 font-medium">Production Item</div>
              <div className="text-sm font-bold text-slate-800 dark:text-slate-200">
                {item?.name} ({item?.code})
              </div>
            </div>
            <Badge variant="outline" className="text-xs">
              {item?.category || "Mineral"}
            </Badge>
          </div>

          <div className={isDocOnly ? "" : "grid grid-cols-2 gap-4"}>
            {/* Reporting Frequency */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Reporting Frequency *</Label>
              <Select
                value={selectedFrequencyId}
                onValueChange={setSelectedFrequencyId}
                disabled={freqsLoading}
              >
                <SelectTrigger className="text-xs">
                  <SelectValue placeholder="Select Frequency" />
                </SelectTrigger>
                <SelectContent>
                  {frequencies.map((f) => (
                    <SelectItem key={f.frequency_id} value={f.frequency_id} className="text-xs">
                      {f.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Target Allocation Depth */}
            {!isDocOnly && (
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Target Allocation Depth</Label>
                <Select
                  value={targetDepth}
                  onValueChange={(val: any) => setTargetDepth(val)}
                >
                  <SelectTrigger className="text-xs capitalize">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="annual" className="text-xs">Annual Target Only</SelectItem>
                    <SelectItem value="semi_annual" className="text-xs">Annual → Semiannual</SelectItem>
                    <SelectItem value="quarterly" className="text-xs">Annual → Quarterly</SelectItem>
                    <SelectItem value="monthly" className="text-xs">Annual → Monthly</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          {/* Default Reporting Unit */}
          {!isDocOnly && (
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Default Reporting Unit</Label>
              <Select
                value={selectedUnitId}
                onValueChange={setSelectedUnitId}
                disabled={unitsLoading}
              >
                <SelectTrigger className="text-xs">
                  <SelectValue placeholder="Select Measurement Unit" />
                </SelectTrigger>
                <SelectContent>
                  {availableUnits.map((u: any) => (
                    <SelectItem key={u.unit_id} value={u.unit_id} className="text-xs">
                      {u.name} {u.symbol ? `(${u.symbol})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Calendar System */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Calendar System</Label>
            <CalendarSystemSelector
              value={
                ((calendarSystemOverride ||
                  (String(assignment.reportingFrequency?.calendar_basis || "").toLowerCase() === "gregorian"
                    ? "GC"
                    : "EC")) as CalendarSystem)
              }
              onChange={(cal) => setCalendarSystemOverride(cal)}
              size="sm"
            />
          </div>

          {/* Configuration Explanation Badge */}
          <div className="p-2.5 rounded-lg border border-primary/20 bg-primary/5 text-[11px] text-muted-foreground flex items-center gap-2">
            <Factory className="h-4 w-4 text-primary shrink-0" />
            <span>
              Targets are allocated <strong>{targetDepth.replace("_", "-")}</strong>. Actual production must be submitted{" "}
              <strong>{frequencies.find((f: any) => f.frequency_id === selectedFrequencyId)?.name || "periodically"}</strong>.
              {allowPastReporting && (
                <> Past reporting permitted for up to <strong>{pastReportingDuration} {pastReportingUnit}</strong>.</>
              )}
            </span>
          </div>

          {/* Past Reporting Allowance Section */}
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <Label htmlFor="editAllowPast" className="text-xs font-semibold cursor-pointer">
                  Past Reporting Allowance
                </Label>
                <p className="text-[10px] text-muted-foreground">
                  Permit submitting historical production reports within a rolling access window
                </p>
              </div>
              <Switch
                id="editAllowPast"
                checked={allowPastReporting}
                onCheckedChange={setAllowPastReporting}
              />
            </div>

            {allowPastReporting && (
              <div className="grid grid-cols-2 gap-3 pt-1 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <Label className="text-[11px] font-medium">Allowed Past Duration</Label>
                  <Input
                    type="number"
                    min="1"
                    max="365"
                    value={pastReportingDuration}
                    onChange={(e) => setPastReportingDuration(e.target.value)}
                    className="h-8 text-xs mt-1"
                    placeholder="e.g. 7"
                    required={allowPastReporting}
                  />
                </div>
                <div>
                  <Label className="text-[11px] font-medium">Duration Unit</Label>
                  <Select
                    value={pastReportingUnit}
                    onValueChange={(val: any) => setPastReportingUnit(val)}
                  >
                    <SelectTrigger className="h-8 text-xs mt-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="days" className="text-xs">Days (Rolling calendar days)</SelectItem>
                      <SelectItem value="months" className="text-xs">Months (Calendar months)</SelectItem>
                      <SelectItem value="quarters" className="text-xs">Quarters</SelectItem>
                      <SelectItem value="years" className="text-xs">Years</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}
          </div>

          {/* Allow Monthly Report Updates / Revisions Policy */}
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 space-y-1.5">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label className="text-xs font-semibold text-foreground">
                  Allow Monthly Report Updates
                </Label>
                <p className="text-[11px] text-muted-foreground max-w-sm">
                  Allow company cashiers/operators to submit versionized updates for reported months. Revisions require an explicit reason and do not affect official calculations until approved.
                </p>
              </div>
              <Switch
                checked={allowReportUpdates}
                onCheckedChange={setAllowReportUpdates}
              />
            </div>
          </div>

          {/* Effective Validity Range */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                Effective From *
              </Label>
              <DualCalendarDatePicker
                value={effectiveFrom}
                onChange={setEffectiveFrom}
                calendarSystem={
                  ((calendarSystemOverride ||
                    (String(assignment.reportingFrequency?.calendar_basis || "").toLowerCase() === "gregorian"
                      ? "GC"
                      : "EC")) as CalendarSystem)
                }
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                Effective To
              </Label>
              <DualCalendarDatePicker
                value={effectiveTo}
                onChange={setEffectiveTo}
                calendarSystem={
                  ((calendarSystemOverride ||
                    (String(assignment.reportingFrequency?.calendar_basis || "").toLowerCase() === "gregorian"
                      ? "GC"
                      : "EC")) as CalendarSystem)
                }
              />
            </div>
          </div>

          {/* Active status */}
          <div className="flex items-center justify-between p-3 border rounded-lg bg-slate-50 dark:bg-slate-900/50">
            <div>
              <Label className="text-xs font-semibold">Active Reporting Assignment</Label>
              <p className="text-[11px] text-slate-500">
                Inactive configurations pause production target monitoring and reporting.
              </p>
            </div>
            <Switch checked={isActive} onCheckedChange={setIsActive} />
          </div>

          {/* Notes */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Notes / Remarks</Label>
            <Textarea
              className="text-xs"
              placeholder="Optional remarks regarding this reporting configuration..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
            />
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isSubmitting}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5"
            >
              <Save className="h-3.5 w-3.5" />
              {isSubmitting ? "Saving..." : "Save Configuration"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

"use client";

import React, { useState, useMemo } from "react";
import { useParams } from "next/navigation";
import {
  Clock,
  Settings2,
  SlidersHorizontal,
  Calendar,
  Layers,
  Building2,
  CheckCircle2,
  AlertTriangle,
  Factory,
  Save,
  RotateCcw,
  Sparkles,
  ShieldCheck,
  Info,
  Lock,
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  useGetAssignmentsQuery,
  useUpdateAssignmentMutation,
  useGetFrequenciesQuery,
  useUpdateFrequencyMutation,
} from "@/redux/api/productionApi";
import type { CompanyProductionAssignment, ProductionReportingFrequency } from "@/redux/types/production";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import Loading01 from "@/features/template/component/Loading/Loading01";
import { BackReportingTab } from "./BackReportingTab";
import { History } from "lucide-react";

export function CompanyProductionConfigView() {
  const params = useParams<{ id: string }>();
  const companyId = params?.id;
  const { roles } = useAuth();

  const isSuperAdminOrAdmin = roles?.some(
    (r) =>
      String(r).toLowerCase().includes("admin") ||
      String(r).toLowerCase().includes("super")
  );

  const [activeTab, setActiveTab] = useState<string>("assignments");

  // Assignment query
  const {
    data: assignments = [],
    isLoading: isAssignmentsLoading,
    refetch: refetchAssignments,
  } = useGetAssignmentsQuery(companyId ? { company_id: companyId } : undefined, {
    skip: !companyId,
  });

  // Frequencies query
  const {
    data: frequencies = [],
    isLoading: isFrequenciesLoading,
    refetch: refetchFrequencies,
  } = useGetFrequenciesQuery();

  const [updateAssignment, { isLoading: isUpdatingAssignment }] = useUpdateAssignmentMutation();
  const [updateFrequency, { isLoading: isUpdatingFrequency }] = useUpdateFrequencyMutation();

  // Assignment Modal State
  const [selectedAssignment, setSelectedAssignment] = useState<CompanyProductionAssignment | null>(null);
  const [isCustomWindow, setIsCustomWindow] = useState<boolean>(false);
  const [openDaysBefore, setOpenDaysBefore] = useState<string>("5");
  const [closeDaysAfter, setCloseDaysAfter] = useState<string>("5");
  const [allowGracePeriod, setAllowGracePeriod] = useState<boolean>(true);
  const [customWindowNotes, setCustomWindowNotes] = useState<string>("");

  // Global Frequency Modal State
  const [editingFrequency, setEditingFrequency] = useState<ProductionReportingFrequency | null>(null);
  const [freqOpenDays, setFreqOpenDays] = useState<string>("5");
  const [freqCloseDays, setFreqCloseDays] = useState<string>("5");
  const [freqAllowGrace, setFreqAllowGrace] = useState<boolean>(true);
  const [freqPhaseDescription, setFreqPhaseDescription] = useState<string>("");

  const handleOpenAssignmentModal = (assignment: CompanyProductionAssignment) => {
    setSelectedAssignment(assignment);
    setIsCustomWindow(Boolean(assignment.is_custom_reporting_window));
    setOpenDaysBefore(String(assignment.reporting_phase_open_days_before ?? 5));
    setCloseDaysAfter(String(assignment.reporting_phase_close_days_after ?? 5));
    setAllowGracePeriod(assignment.allow_grace_period !== undefined ? Boolean(assignment.allow_grace_period) : true);
    setCustomWindowNotes(assignment.custom_window_notes || "");
  };

  const handleSaveAssignmentWindow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAssignment) return;

    try {
      await updateAssignment({
        id: selectedAssignment.assignment_id,
        data: {
          is_custom_reporting_window: isCustomWindow,
          reporting_phase_open_days_before: isCustomWindow ? parseInt(openDaysBefore, 10) || 0 : null,
          reporting_phase_close_days_after: isCustomWindow ? parseInt(closeDaysAfter, 10) || 0 : null,
          allow_grace_period: isCustomWindow ? allowGracePeriod : true,
          custom_window_notes: isCustomWindow ? customWindowNotes.trim() || null : null,
        },
      }).unwrap();

      toast.success("Assignment reporting window updated successfully.");
      setSelectedAssignment(null);
      refetchAssignments();
    } catch (err: any) {
      toast.error(err?.data?.message || err?.message || "Failed to update assignment window.");
    }
  };

  const handleOpenFrequencyModal = (freq: ProductionReportingFrequency) => {
    setEditingFrequency(freq);
    setFreqOpenDays(String(freq.reporting_phase_open_days_before ?? 5));
    setFreqCloseDays(String(freq.reporting_phase_close_days_after ?? 5));
    setFreqAllowGrace(freq.allow_grace_period !== undefined ? Boolean(freq.allow_grace_period) : true);
    setFreqPhaseDescription(freq.phase_description || "");
  };

  const handleSaveFrequencyWindow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFrequency) return;

    try {
      await updateFrequency({
        id: editingFrequency.frequency_id,
        data: {
          reporting_phase_open_days_before: parseInt(freqOpenDays, 10) || 0,
          reporting_phase_close_days_after: parseInt(freqCloseDays, 10) || 0,
          allow_grace_period: freqAllowGrace,
          phase_description: freqPhaseDescription.trim() || null,
        },
      }).unwrap();

      toast.success(`Global frequency '${editingFrequency.name}' baseline window updated.`);
      setEditingFrequency(null);
      refetchFrequencies();
    } catch (err: any) {
      toast.error(err?.data?.message || err?.message || "Failed to update frequency.");
    }
  };

  if (isAssignmentsLoading || isFrequenciesLoading) {
    return <Loading01 />;
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-6 text-white shadow-xl">
        <div className="relative z-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-white/20 p-2 backdrop-blur-sm">
                <SlidersHorizontal className="h-6 w-6 text-white" />
              </span>
              <h1 className="text-2xl font-bold tracking-tight">
                Production Reporting Time & Window Configuration
              </h1>
            </div>
            <p className="mt-1 text-sm text-indigo-200">
              Configure reporting open lead days, grace periods, and submission rules for this company and global frequencies.
            </p>
          </div>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <div className="flex items-center overflow-x-auto pb-1">
          <TabsList className="bg-card border p-1 rounded-xl shadow-xs">
            <TabsTrigger value="assignments" className="gap-2 text-xs font-semibold">
              <Factory className="h-4 w-4" />
              <span>Assignment Windows ({assignments.length})</span>
            </TabsTrigger>
            <TabsTrigger value="frequencies" className="gap-2 text-xs font-semibold">
              <Clock className="h-4 w-4" />
              <span>Global Frequency Defaults ({frequencies.length})</span>
            </TabsTrigger>
            <TabsTrigger value="back-reporting" className="gap-2 text-xs font-semibold">
              <History className="h-4 w-4" />
              <span>Back Reporting</span>
            </TabsTrigger>
          </TabsList>
        </div>

        {/* =========================================================================
            TAB 1: ASSIGNMENT-SPECIFIC REPORTING WINDOW OVERRIDES
        ========================================================================= */}
        <TabsContent value="assignments" className="space-y-4">
          <Card className="border shadow-xs">
            <CardHeader className="pb-3 border-b bg-muted/15">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base font-bold flex items-center gap-2">
                    <Factory className="h-4 w-4 text-primary" />
                    Company Production Items & Reporting Windows
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Configure custom lead time before period end and grace periods for individual concession licenses.
                  </CardDescription>
                </div>
                <Badge variant="outline" className="text-xs w-fit">
                  {assignments.length} Production Assignment{assignments.length === 1 ? "" : "s"}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {assignments.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground italic">
                  No production assignments found for this company.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-muted/40 text-muted-foreground font-semibold uppercase tracking-wider border-b">
                      <tr>
                        <th className="py-3 px-4">Production Item</th>
                        <th className="py-3 px-4">Associated License</th>
                        <th className="py-3 px-4">Frequency & Cadence</th>
                        <th className="py-3 px-4">Reporting Window State</th>
                        <th className="py-3 px-4">Allocation Depth</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {assignments.map((assignment) => {
                        const isCustom = assignment.is_custom_reporting_window;
                        const freq = assignment.reportingFrequency;
                        const openDays = isCustom
                          ? assignment.reporting_phase_open_days_before ?? 0
                          : freq?.reporting_phase_open_days_before ?? 0;
                        const closeDays = isCustom
                          ? assignment.reporting_phase_close_days_after ?? 0
                          : freq?.reporting_phase_close_days_after ?? 0;
                        const allowGrace = isCustom
                          ? assignment.allow_grace_period !== false
                          : freq?.allow_grace_period !== false;

                        return (
                          <tr key={assignment.assignment_id} className="hover:bg-muted/15 transition-colors">
                            <td className="py-3 px-4">
                              <div className="font-semibold text-foreground">
                                {assignment.productionItem?.name || "Mineral"}
                              </div>
                              <span className="text-[11px] font-mono text-muted-foreground">
                                {assignment.productionItem?.code}
                              </span>
                            </td>
                            <td className="py-3 px-4">
                              {assignment.license ? (
                                <Badge variant="outline" className="font-mono text-[11px] bg-blue-50/50 text-blue-700 border-blue-200">
                                  {assignment.license.license_number}
                                </Badge>
                              ) : (
                                <span className="text-muted-foreground italic">Direct / No License</span>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <Badge variant="outline" className="capitalize text-xs">
                                <Clock className="h-3 w-3 mr-1 text-muted-foreground" />
                                {freq?.name || "Periodic"}
                              </Badge>
                            </td>
                            <td className="py-3 px-4 space-y-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {isCustom ? (
                                  <Badge className="bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-300 text-[10px] font-mono">
                                    Custom: T-{openDays}d / +{closeDays}d
                                  </Badge>
                                ) : (
                                  <Badge variant="outline" className="text-[10px] font-mono bg-slate-50 text-slate-700 border-slate-300">
                                    Default: T-{openDays}d {allowGrace ? `/ +${closeDays}d` : ""}
                                  </Badge>
                                )}
                              </div>
                              {assignment.custom_window_notes && (
                                <span className="block text-[10px] text-muted-foreground truncate max-w-[200px]" title={assignment.custom_window_notes}>
                                  Note: {assignment.custom_window_notes}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 capitalize font-mono text-muted-foreground">
                              {assignment.target_allocation_depth?.replace("_", " ")}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleOpenAssignmentModal(assignment)}
                                className="h-7 text-xs gap-1.5 font-medium text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50"
                              >
                                <Settings2 className="h-3.5 w-3.5" />
                                Configure Window
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* =========================================================================
            TAB 2: GLOBAL FREQUENCY REPORTING WINDOW BASELINES
        ========================================================================= */}
        <TabsContent value="frequencies" className="space-y-4">
          <Card className="border shadow-xs">
            <CardHeader className="pb-3 border-b bg-muted/15">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base font-bold flex items-center gap-2">
                    <Clock className="h-4 w-4 text-indigo-500" />
                    Global Production Reporting Frequencies & Standard Windows
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Baseline rules applied to all company production reporting cadences across the ministry.
                  </CardDescription>
                </div>
                {isSuperAdminOrAdmin && (
                  <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300 text-xs gap-1">
                    <ShieldCheck className="h-3 w-3" /> Admin Config Access
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/40 text-muted-foreground font-semibold uppercase tracking-wider border-b">
                    <tr>
                      <th className="py-3 px-4">Frequency Name</th>
                      <th className="py-3 px-4">Code</th>
                      <th className="py-3 px-4">Calendar Basis</th>
                      <th className="py-3 px-4">Opens (Days Before End)</th>
                      <th className="py-3 px-4">Grace Window (Days After End)</th>
                      <th className="py-3 px-4">Grace Submissions</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {frequencies.map((freq) => {
                      const openBefore = freq.reporting_phase_open_days_before ?? 0;
                      const closeAfter = freq.reporting_phase_close_days_after ?? 0;
                      const allowGrace = freq.allow_grace_period !== false;

                      return (
                        <tr key={freq.frequency_id} className="hover:bg-muted/15 transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-foreground">{freq.name}</div>
                            {freq.phase_description && (
                              <span className="text-[11px] text-muted-foreground block truncate max-w-[240px]" title={freq.phase_description}>
                                {freq.phase_description}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono text-muted-foreground">
                            {freq.code}
                          </td>
                          <td className="py-3 px-4 capitalize text-muted-foreground">
                            {freq.calendar_basis || "gregorian"}
                          </td>
                          <td className="py-3 px-4 font-mono font-medium text-blue-700 dark:text-blue-300">
                            T-{openBefore} day{openBefore === 1 ? "" : "s"}
                          </td>
                          <td className="py-3 px-4 font-mono font-medium text-amber-700 dark:text-amber-300">
                            +{closeAfter} day{closeAfter === 1 ? "" : "s"}
                          </td>
                          <td className="py-3 px-4">
                            {allowGrace ? (
                              <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]">
                                Allowed
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="bg-slate-50 text-slate-500 border-slate-200 text-[10px]">
                                Strictly Closed
                              </Badge>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {isSuperAdminOrAdmin ? (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleOpenFrequencyModal(freq)}
                                className="h-7 text-xs gap-1.5 font-medium text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50"
                              >
                                <Settings2 className="h-3.5 w-3.5" />
                                Edit Global Default
                              </Button>
                            ) : (
                              <span className="text-muted-foreground italic text-[11px]">System Default</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="back-reporting" className="space-y-4">
          <BackReportingTab assignments={assignments} />
        </TabsContent>
      </Tabs>

      {/* =========================================================================
          MODAL 1: CONFIGURE ASSIGNMENT REPORTING WINDOW
      ========================================================================= */}
      {selectedAssignment && (
        <Dialog open={Boolean(selectedAssignment)} onOpenChange={(open) => !open && setSelectedAssignment(null)}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base font-bold">
                <SlidersHorizontal className="h-5 w-5 text-indigo-600" />
                <span>Configure Reporting Window</span>
              </DialogTitle>
              <DialogDescription className="text-xs">
                {selectedAssignment.productionItem?.name} ({selectedAssignment.license?.license_number || "Direct Assignment"})
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleSaveAssignmentWindow} className="space-y-4 pt-1">
              <div className="p-3.5 rounded-xl border bg-muted/30 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <Label htmlFor="customWindowSwitch" className="text-xs font-semibold cursor-pointer block">
                      Custom Window Override
                    </Label>
                    <p className="text-[11px] text-muted-foreground">
                      Override global frequency defaults for this specific mining assignment
                    </p>
                  </div>
                  <Switch
                    id="customWindowSwitch"
                    checked={isCustomWindow}
                    onCheckedChange={setIsCustomWindow}
                  />
                </div>

                {isCustomWindow ? (
                  <div className="space-y-3 pt-2 border-t">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <Label className="text-[11px] font-medium mb-1">Opens (Days Before End)</Label>
                        <Input
                          type="number"
                          min="0"
                          value={openDaysBefore}
                          onChange={(e) => setOpenDaysBefore(e.target.value)}
                          className="h-8 text-xs font-mono"
                          placeholder="e.g. 5"
                        />
                        <span className="text-[10px] text-muted-foreground mt-0.5 block">
                          Reporting opens T-minus days
                        </span>
                      </div>

                      <div>
                        <Label className="text-[11px] font-medium mb-1">Grace Window (Days After End)</Label>
                        <Input
                          type="number"
                          min="0"
                          value={closeDaysAfter}
                          onChange={(e) => setCloseDaysAfter(e.target.value)}
                          className="h-8 text-xs font-mono"
                          placeholder="e.g. 5"
                        />
                        <span className="text-[10px] text-muted-foreground mt-0.5 block">
                          Grace buffer before locking
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="checkbox"
                        id="allowGraceCustom"
                        checked={allowGracePeriod}
                        onChange={(e) => setAllowGracePeriod(e.target.checked)}
                        className="rounded text-indigo-600 focus:ring-indigo-500 h-3.5 w-3.5"
                      />
                      <Label htmlFor="allowGraceCustom" className="text-[11px] font-medium cursor-pointer">
                        Allow Grace Period Submissions
                      </Label>
                    </div>

                    <div>
                      <Label className="text-[11px] font-medium mb-1">Custom Window Justification</Label>
                      <Input
                        value={customWindowNotes}
                        onChange={(e) => setCustomWindowNotes(e.target.value)}
                        className="h-8 text-xs"
                        placeholder="e.g., Concession contract section 4.2 terms"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="text-[11px] text-muted-foreground italic flex items-center gap-1.5 pt-1 border-t">
                    <Info className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                    <span>
                      Currently inherits <strong>{selectedAssignment.reportingFrequency?.name}</strong> global defaults.
                    </span>
                  </div>
                )}
              </div>

              <DialogFooter className="pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setSelectedAssignment(null)}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isUpdatingAssignment}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium"
                >
                  {isUpdatingAssignment ? "Saving..." : "Save Window Settings"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {/* =========================================================================
          MODAL 2: EDIT GLOBAL FREQUENCY WINDOW DEFAULTS
      ========================================================================= */}
      {editingFrequency && (
        <Dialog open={Boolean(editingFrequency)} onOpenChange={(open) => !open && setEditingFrequency(null)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base font-bold">
                <Clock className="h-5 w-5 text-indigo-600" />
                <span>Configure Global Frequency: {editingFrequency.name}</span>
              </DialogTitle>
              <DialogDescription className="text-xs">
                Update ministry-wide standard reporting open lead time and grace periods for all companies using frequency code: &apos;{editingFrequency.code}&apos;.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleSaveFrequencyWindow} className="space-y-4 pt-1">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs font-semibold mb-1">Opens (Days Before End)</Label>
                  <Input
                    type="number"
                    min="0"
                    value={freqOpenDays}
                    onChange={(e) => setFreqOpenDays(e.target.value)}
                    className="h-8 text-xs font-mono"
                    placeholder="e.g. 5"
                    required
                  />
                  <span className="text-[10px] text-muted-foreground mt-0.5 block">
                    Days before period end date.
                  </span>
                </div>

                <div>
                  <Label className="text-xs font-semibold mb-1">Grace Window (Days After End)</Label>
                  <Input
                    type="number"
                    min="0"
                    value={freqCloseDays}
                    onChange={(e) => setFreqCloseDays(e.target.value)}
                    className="h-8 text-xs font-mono"
                    placeholder="e.g. 5"
                    required
                  />
                  <span className="text-[10px] text-muted-foreground mt-0.5 block">
                    Days after period end date.
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="freqAllowGraceCheck"
                  checked={freqAllowGrace}
                  onChange={(e) => setFreqAllowGrace(e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500 h-3.5 w-3.5"
                />
                <Label htmlFor="freqAllowGraceCheck" className="text-xs font-medium cursor-pointer">
                  Allow Grace Period Submissions
                </Label>
              </div>

              <div>
                <Label className="text-xs font-semibold mb-1">Phase Description / Guidelines</Label>
                <Input
                  value={freqPhaseDescription}
                  onChange={(e) => setFreqPhaseDescription(e.target.value)}
                  className="h-8 text-xs"
                  placeholder="e.g., Reporting opens 5 days prior, with 5 days grace buffer."
                />
              </div>

              <DialogFooter className="pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setEditingFrequency(null)}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isUpdatingFrequency}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium"
                >
                  {isUpdatingFrequency ? "Updating..." : "Update Global Default"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

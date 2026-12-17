"use client";

import React, { useState, useMemo } from "react";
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
  Search,
  Sliders,
  CalendarRange,
  ChevronRight,
  Filter,
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { BackReportingTab } from "@/features/company-production/BackReportingTab";
import { History } from "lucide-react";

export function ProductionReportingConfigView() {
  const { roles } = useAuth();
  const isSuperAdminOrAdmin = roles?.some(
    (r) =>
      String(r).toLowerCase().includes("admin") ||
      String(r).toLowerCase().includes("super")
  );

  const [activeTab, setActiveTab] = useState<string>("frequencies");

  // Fetch Frequencies
  const {
    data: frequencies = [],
    isLoading: isFreqLoading,
    refetch: refetchFrequencies,
  } = useGetFrequenciesQuery();

  // Fetch Assignments for Company Overrides
  const {
    data: assignments = [],
    isLoading: isAssignmentsLoading,
    refetch: refetchAssignments,
  } = useGetAssignmentsQuery();

  // Mutations
  const [updateFrequency, { isLoading: isUpdatingFreq }] = useUpdateFrequencyMutation();
  const [updateAssignment, { isLoading: isUpdatingAssignment }] = useUpdateAssignmentMutation();

  // Editing Frequency State
  const [editingFreq, setEditingFreq] = useState<ProductionReportingFrequency | null>(null);
  const [freqOpenDays, setFreqOpenDays] = useState<number>(0);
  const [freqCloseDays, setFreqCloseDays] = useState<number>(5);
  const [freqAllowGrace, setFreqAllowGrace] = useState<boolean>(true);
  const [freqDescription, setFreqDescription] = useState<string>("");
  const [freqCalendarBasis, setFreqCalendarBasis] = useState<string>("ethiopian");

  // Editing Assignment Custom Window State
  const [editingAssignment, setEditingAssignment] = useState<CompanyProductionAssignment | null>(null);
  const [assignIsCustom, setAssignIsCustom] = useState<boolean>(false);
  const [assignOpenDays, setAssignOpenDays] = useState<number>(0);
  const [assignCloseDays, setAssignCloseDays] = useState<number>(5);
  const [assignAllowGrace, setAssignAllowGrace] = useState<boolean>(true);
  const [assignNotes, setAssignNotes] = useState<string>("");

  // Search & Filter State for Company Assignments
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [filterFrequency, setFilterFrequency] = useState<string>("all");
  const [filterWindowMode, setFilterWindowMode] = useState<string>("all");

  // Open Frequency Edit Dialog
  const handleOpenEditFreq = (freq: ProductionReportingFrequency) => {
    setEditingFreq(freq);
    setFreqOpenDays(freq.reporting_phase_open_days_before ?? 0);
    setFreqCloseDays(freq.reporting_phase_close_days_after ?? 5);
    setFreqAllowGrace(freq.allow_grace_period !== false);
    setFreqDescription(freq.phase_description ?? "");
    setFreqCalendarBasis(freq.calendar_basis || "ethiopian");
  };

  // Save Frequency
  const handleSaveFrequency = async () => {
    if (!editingFreq) return;
    try {
      await updateFrequency({
        id: editingFreq.frequency_id,
        data: {
          reporting_phase_open_days_before: Number(freqOpenDays) || 0,
          reporting_phase_close_days_after: Number(freqCloseDays) || 0,
          allow_grace_period: Boolean(freqAllowGrace),
          phase_description: freqDescription.trim(),
          calendar_basis: freqCalendarBasis,
        },
      }).unwrap();

      toast.success(`Frequency "${editingFreq.name}" default reporting window updated.`);
      setEditingFreq(null);
      refetchFrequencies();
    } catch (err: any) {
      toast.error(err?.data?.message || err?.message || "Failed to update frequency.");
    }
  };

  // Open Assignment Edit Dialog
  const handleOpenEditAssignment = (assign: CompanyProductionAssignment) => {
    setEditingAssignment(assign);
    const isCustom = Boolean(assign.is_custom_reporting_window);
    setAssignIsCustom(isCustom);
    const parentFreq = frequencies.find((f) => f.frequency_id === assign.reporting_frequency_id);
    setAssignOpenDays(
      isCustom
        ? (assign.reporting_phase_open_days_before ?? 0)
        : (parentFreq?.reporting_phase_open_days_before ?? 0)
    );
    setAssignCloseDays(
      isCustom
        ? (assign.reporting_phase_close_days_after ?? 5)
        : (parentFreq?.reporting_phase_close_days_after ?? 5)
    );
    setAssignAllowGrace(
      isCustom
        ? assign.allow_grace_period !== false
        : parentFreq?.allow_grace_period !== false
    );
    setAssignNotes(assign.custom_window_notes ?? "");
  };

  // Save Assignment Custom Window
  const handleSaveAssignment = async () => {
    if (!editingAssignment) return;
    try {
      await updateAssignment({
        id: editingAssignment.assignment_id,
        data: {
          is_custom_reporting_window: assignIsCustom,
          reporting_phase_open_days_before: assignIsCustom ? (Number(assignOpenDays) || 0) : null,
          reporting_phase_close_days_after: assignIsCustom ? (Number(assignCloseDays) || 0) : null,
          allow_grace_period: assignIsCustom ? Boolean(assignAllowGrace) : undefined,
          custom_window_notes: assignIsCustom ? assignNotes.trim() : null,
        },
      }).unwrap();

      toast.success(
        assignIsCustom
          ? "Custom reporting window assigned to company production item."
          : "Company item reset to follow global frequency defaults."
      );
      setEditingAssignment(null);
      refetchAssignments();
    } catch (err: any) {
      toast.error(err?.data?.message || err?.message || "Failed to update assignment window.");
    }
  };

  // Filtered Assignments
  const filteredAssignments = useMemo(() => {
    return assignments.filter((assign) => {
      const companyName = (assign.company as any)?.name?.toLowerCase() || "";
      const itemName = (assign.productionItem as any)?.name?.toLowerCase() || (assign as any).item?.name?.toLowerCase() || "";
      const freqCode = (assign.reportingFrequency as any)?.code || "";

      const matchesSearch =
        companyName.includes(searchTerm.toLowerCase()) ||
        itemName.includes(searchTerm.toLowerCase()) ||
        assign.assignment_id.toLowerCase().includes(searchTerm.toLowerCase());

      const matchesFreq =
        filterFrequency === "all" || assign.reporting_frequency_id === filterFrequency;

      const matchesWindowMode =
        filterWindowMode === "all" ||
        (filterWindowMode === "custom" && assign.is_custom_reporting_window) ||
        (filterWindowMode === "global" && !assign.is_custom_reporting_window);

      return matchesSearch && matchesFreq && matchesWindowMode;
    });
  }, [assignments, searchTerm, filterFrequency, filterWindowMode]);

  if (isFreqLoading || isAssignmentsLoading) {
    return <Loading01 />;
  }

  return (
    <div className="space-y-6">
      {/* HEADER SECTION */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b pb-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
              <SlidersHorizontal className="h-6 w-6 text-primary" />
              Production Reporting Configuration
            </h1>
            <Badge variant="secondary" className="font-mono text-xs">
              System Wide
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Configure reporting frequencies, opening lead windows, grace periods, and company-specific reporting schedule overrides.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              refetchFrequencies();
              refetchAssignments();
              toast.info("Configurations refreshed.");
            }}
          >
            <RotateCcw className="h-4 w-4 mr-1.5" />
            Refresh
          </Button>
        </div>
      </div>

      {/* TOP-LEVEL TABS */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="grid grid-cols-3 max-w-2xl">
          <TabsTrigger value="frequencies" className="flex items-center gap-2">
            <Clock className="h-4 w-4" />
            <span>Global Frequencies</span>
            <Badge variant="outline" className="ml-1 text-[10px]">
              {frequencies.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="assignments" className="flex items-center gap-2">
            <Building2 className="h-4 w-4" />
            <span>Company Assignments</span>
            <Badge variant="outline" className="ml-1 text-[10px]">
              {assignments.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="back-reporting" className="flex items-center gap-2">
            <History className="h-4 w-4" />
            <span>Open Locked Windows</span>
          </TabsTrigger>
        </TabsList>

        {/* =========================================================================
            TAB 1: GLOBAL FREQUENCIES & DEFAULT REPORTING WINDOWS
        ========================================================================= */}
        <TabsContent value="frequencies" className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {frequencies.map((freq) => {
              const openDays = freq.reporting_phase_open_days_before ?? 0;
              const closeDays = freq.reporting_phase_close_days_after ?? 5;
              const hasGrace = freq.allow_grace_period !== false;

              return (
                <Card
                  key={freq.frequency_id}
                  className="relative flex flex-col border shadow-sm hover:shadow-md transition-shadow"
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <Badge variant="secondary" className="font-mono text-[11px] uppercase">
                        {freq.code}
                      </Badge>
                      <Badge
                        variant={freq.is_active ? "outline" : "secondary"}
                        className={freq.is_active ? "border-emerald-500/40 text-emerald-600 bg-emerald-50/50" : "text-muted-foreground"}
                      >
                        {freq.is_active ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                    <CardTitle className="text-lg font-bold mt-2 flex items-center gap-2">
                      <Clock className="h-4 w-4 text-primary" />
                      {freq.name}
                    </CardTitle>
                    <CardDescription className="text-xs line-clamp-2">
                      {freq.phase_description || "Standard periodic reporting window configured for companies."}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="space-y-4 flex-1 pb-4">
                    {/* Period Split Metadata */}
                    <div className="grid grid-cols-2 gap-2 text-xs bg-muted/30 p-2.5 rounded-lg border">
                      <div>
                        <span className="text-muted-foreground block">Calendar Basis</span>
                        <span className="font-semibold text-foreground font-mono uppercase">
                          {freq.calendar_basis || "Monthly"}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block">Interval Days</span>
                        <span className="font-semibold text-foreground font-mono">
                          {freq.interval_days ? `${freq.interval_days} Days` : "Calendar based"}
                        </span>
                      </div>
                    </div>

                    {/* Window Configuration Metrics */}
                    <div className="space-y-2 pt-1 border-t">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground flex items-center gap-1.5">
                          <Sparkles className="h-3.5 w-3.5 text-blue-500" />
                          Opens Before End:
                        </span>
                        <span className="font-semibold font-mono text-foreground">
                          {openDays > 0 ? `${openDays} days prior` : "On period end date"}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-amber-500" />
                          Grace Closes After:
                        </span>
                        <span className="font-semibold font-mono text-foreground">
                          {closeDays} days after
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground flex items-center gap-1.5">
                          <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                          Grace Period Mode:
                        </span>
                        <Badge
                          variant="outline"
                          className={`text-[10px] h-5 ${hasGrace ? "text-emerald-600 border-emerald-500/30" : "text-amber-600 border-amber-500/30"}`}
                        >
                          {hasGrace ? "Enabled" : "Strict (No Grace)"}
                        </Badge>
                      </div>
                    </div>
                  </CardContent>

                  <CardFooter className="pt-0 border-t p-4 bg-muted/10">
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full text-xs font-medium"
                      onClick={() => handleOpenEditFreq(freq)}
                      disabled={!isSuperAdminOrAdmin}
                    >
                      <Settings2 className="h-3.5 w-3.5 mr-1.5 text-muted-foreground" />
                      Configure Window Defaults
                    </Button>
                  </CardFooter>
                </Card>
              );
            })}
          </div>
        </TabsContent>

        {/* =========================================================================
            TAB 2: COMPANY ASSIGNMENT WINDOWS & CUSTOM OVERRIDES
        ========================================================================= */}
        <TabsContent value="assignments" className="space-y-6">
          {/* SEARCH & FILTERS BAR */}
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between bg-card p-4 rounded-xl border shadow-sm">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search company, item or assignment ID..."
                className="pl-9 h-9 text-xs"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <Select value={filterFrequency} onValueChange={setFilterFrequency}>
                <SelectTrigger className="h-9 text-xs w-[150px]">
                  <SelectValue placeholder="All Frequencies" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Frequencies</SelectItem>
                  {frequencies.map((f) => (
                    <SelectItem key={f.frequency_id} value={f.frequency_id}>
                      {f.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={filterWindowMode} onValueChange={setFilterWindowMode}>
                <SelectTrigger className="h-9 text-xs w-[160px]">
                  <SelectValue placeholder="All Window Modes" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Window Modes</SelectItem>
                  <SelectItem value="global">Using Global Default</SelectItem>
                  <SelectItem value="custom">Custom Override</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* ASSIGNMENTS TABLE */}
          <div className="border rounded-xl bg-card overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/50 border-b font-medium text-muted-foreground uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="px-4 py-3">Company & Production Item</th>
                    <th className="px-4 py-3">Base Frequency</th>
                    <th className="px-4 py-3">Reporting Window Mode</th>
                    <th className="px-4 py-3">Effective Window Rule</th>
                    <th className="px-4 py-3">Notes & Reason</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredAssignments.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                        No company production assignments match your criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredAssignments.map((assign) => {
                      const companyName = (assign.company as any)?.name || "Unknown Company";
                      const itemName = (assign.productionItem as any)?.name || (assign as any).item?.name || "Unknown Item";
                      const freq = frequencies.find((f) => f.frequency_id === assign.reporting_frequency_id);
                      const isCustom = Boolean(assign.is_custom_reporting_window);

                      const effectiveOpen = isCustom
                        ? (assign.reporting_phase_open_days_before ?? 0)
                        : (freq?.reporting_phase_open_days_before ?? 0);

                      const effectiveClose = isCustom
                        ? (assign.reporting_phase_close_days_after ?? 5)
                        : (freq?.reporting_phase_close_days_after ?? 5);

                      const effectiveGrace = isCustom
                        ? assign.allow_grace_period !== false
                        : freq?.allow_grace_period !== false;

                      return (
                        <tr key={assign.assignment_id} className="hover:bg-muted/30 transition-colors">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-foreground">{companyName}</div>
                            <div className="text-muted-foreground text-[11px] flex items-center gap-1">
                              <Factory className="h-3 w-3" />
                              {itemName}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-medium">
                            <Badge variant="secondary" className="font-mono text-[10px]">
                              {freq?.name || "Unassigned"}
                            </Badge>
                          </td>
                          <td className="px-4 py-3">
                            {isCustom ? (
                              <Badge variant="outline" className="text-amber-600 border-amber-500/40 bg-amber-50/50 text-[10px]">
                                Custom Override
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-emerald-600 border-emerald-500/40 bg-emerald-50/50 text-[10px]">
                                Global Default
                              </Badge>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-mono text-[11px] text-foreground">
                              Opens -{effectiveOpen}d | Closes +{effectiveClose}d
                            </div>
                            <div className="text-[10px] text-muted-foreground">
                              {effectiveGrace ? "Grace period enabled" : "Strict lock at close"}
                            </div>
                          </td>
                          <td className="px-4 py-3 max-w-xs truncate text-muted-foreground text-[11px]">
                            {assign.custom_window_notes || (
                              <span className="italic text-muted-foreground/60">Using global schedule</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 text-xs"
                              onClick={() => handleOpenEditAssignment(assign)}
                              disabled={!isSuperAdminOrAdmin}
                            >
                              <Sliders className="h-3.5 w-3.5 mr-1 text-primary" />
                              Edit Window
                            </Button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="back-reporting" className="space-y-6">
          <BackReportingTab assignments={assignments} />
        </TabsContent>
      </Tabs>

      {/* =========================================================================
          DIALOG 1: EDIT FREQUENCY GLOBAL DEFAULTS
      ========================================================================= */}
      <Dialog open={Boolean(editingFreq)} onOpenChange={(open) => !open && setEditingFreq(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-primary" />
              Configure {editingFreq?.name} Window Defaults
            </DialogTitle>
            <DialogDescription>
              Adjust default timing window offsets. All companies using this frequency will inherit these rules unless overridden.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Calendar System</Label>
              <select
                value={freqCalendarBasis}
                onChange={(e) => setFreqCalendarBasis(e.target.value)}
                className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="ethiopian">Ethiopian Calendar (EC — Pagume merged to Nehase)</option>
                <option value="gregorian">Gregorian Calendar (GC)</option>
                <option value="fiscal">Fiscal</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Opening Lead Days Before Period End</Label>
              <Input
                type="number"
                min="0"
                max="60"
                value={freqOpenDays}
                onChange={(e) => setFreqOpenDays(parseInt(e.target.value) || 0)}
                className="font-mono text-sm"
              />
              <p className="text-[11px] text-muted-foreground">
                Days before period finish when companies are allowed to start drafting/submitting reports.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Grace Period Days After Period End</Label>
              <Input
                type="number"
                min="0"
                max="120"
                value={freqCloseDays}
                onChange={(e) => setFreqCloseDays(parseInt(e.target.value) || 0)}
                className="font-mono text-sm"
              />
              <p className="text-[11px] text-muted-foreground">
                Days after period finish before submissions lock permanently as locked past.
              </p>
            </div>

            <div className="flex items-center justify-between border p-3 rounded-lg bg-muted/20">
              <div className="space-y-0.5">
                <Label className="text-xs font-semibold">Allow Grace Period Submissions</Label>
                <p className="text-[11px] text-muted-foreground">
                  Show "Grace Period" warning badge when submitting past the official period end.
                </p>
              </div>
              <Switch checked={freqAllowGrace} onCheckedChange={setFreqAllowGrace} />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Phase Description / Reporting Guidance</Label>
              <Textarea
                rows={3}
                placeholder="e.g. Monthly reports are due within 10 calendar days following month close..."
                value={freqDescription}
                onChange={(e) => setFreqDescription(e.target.value)}
                className="text-xs"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setEditingFreq(null)}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleSaveFrequency} disabled={isUpdatingFreq}>
              <Save className="h-4 w-4 mr-1.5" />
              Save Defaults
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* =========================================================================
          DIALOG 2: EDIT COMPANY ASSIGNMENT OVERRIDE
      ========================================================================= */}
      <Dialog open={Boolean(editingAssignment)} onOpenChange={(open) => !open && setEditingAssignment(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-primary" />
              Edit Company Reporting Window
            </DialogTitle>
            <DialogDescription>
              {(editingAssignment?.company as any)?.name} — {(editingAssignment?.productionItem as any)?.name || (editingAssignment as any)?.item?.name}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-3">
            {/* Custom Mode Toggle */}
            <div className="flex items-center justify-between border p-3.5 rounded-xl bg-card shadow-sm">
              <div className="space-y-0.5">
                <Label className="text-sm font-semibold">Enable Custom Window Override</Label>
                <p className="text-xs text-muted-foreground">
                  Override standard frequency rules specifically for this company assignment.
                </p>
              </div>
              <Switch checked={assignIsCustom} onCheckedChange={setAssignIsCustom} />
            </div>

            {assignIsCustom ? (
              <div className="space-y-4 border p-4 rounded-xl bg-muted/10">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Open Lead Days Before</Label>
                    <Input
                      type="number"
                      min="0"
                      max="60"
                      value={assignOpenDays}
                      onChange={(e) => setAssignOpenDays(parseInt(e.target.value) || 0)}
                      className="font-mono text-sm"
                    />
                    <p className="text-[10px] text-muted-foreground">Days prior to period end.</p>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Grace Days After</Label>
                    <Input
                      type="number"
                      min="0"
                      max="180"
                      value={assignCloseDays}
                      onChange={(e) => setAssignCloseDays(parseInt(e.target.value) || 0)}
                      className="font-mono text-sm"
                    />
                    <p className="text-[10px] text-muted-foreground">Days after period end.</p>
                  </div>
                </div>

                <div className="flex items-center justify-between border p-3 rounded-lg bg-background">
                  <div className="space-y-0.5">
                    <Label className="text-xs font-semibold">Allow Grace Period</Label>
                    <p className="text-[11px] text-muted-foreground">Permit late submissions within grace days.</p>
                  </div>
                  <Switch checked={assignAllowGrace} onCheckedChange={setAssignAllowGrace} />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Reason for Custom Schedule / Audit Note</Label>
                  <Textarea
                    rows={2}
                    placeholder="e.g. Remote mining operation with satellite latency granted 15 days grace..."
                    value={assignNotes}
                    onChange={(e) => setAssignNotes(e.target.value)}
                    className="text-xs"
                  />
                </div>
              </div>
            ) : (
              <div className="p-4 border rounded-xl bg-emerald-50/50 dark:bg-emerald-950/20 text-xs text-emerald-800 dark:text-emerald-300 space-y-1">
                <div className="font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4" />
                  Currently Following Global Frequency Defaults
                </div>
                <p className="text-muted-foreground">
                  This company item automatically follows the global window rules configured for its assigned frequency.
                </p>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setEditingAssignment(null)}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleSaveAssignment} disabled={isUpdatingAssignment}>
              <Save className="h-4 w-4 mr-1.5" />
              Save Configuration
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

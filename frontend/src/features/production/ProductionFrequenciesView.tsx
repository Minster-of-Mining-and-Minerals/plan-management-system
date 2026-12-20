"use client";

import { useState } from "react";
import {
  Settings,
  Calendar,
  Clock,
  Plus,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ActiveStatusBadge } from "@/components/ui/active-status-badge";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import { ColumnDef } from "@tanstack/react-table";
import Loading01 from "@/features/template/component/Loading/Loading01";

import {
  useGetFrequenciesQuery,
  useCreateFrequencyMutation,
  useUpdateFrequencyMutation,
  useGetTargetPeriodsQuery,
} from "@/redux/api/productionApi";
import type { ProductionReportingFrequency } from "@/redux/types/production";

export function ProductionFrequenciesView() {
  const { data: frequencies = [], isLoading, isError, refetch } = useGetFrequenciesQuery();
  const [createFrequency, { isLoading: isCreating }] = useCreateFrequencyMutation();
  const [updateFrequency] = useUpdateFrequencyMutation();

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingFrequency, setEditingFrequency] = useState<ProductionReportingFrequency | null>(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [intervalDays, setIntervalDays] = useState("30");
  const [description, setDescription] = useState("");
  const [calendarBasis, setCalendarBasis] = useState("ethiopian");
  const [openDaysBefore, setOpenDaysBefore] = useState("5");
  const [closeDaysAfter, setCloseDaysAfter] = useState("5");
  const [allowGracePeriod, setAllowGracePeriod] = useState(true);
  const [phaseDescription, setPhaseDescription] = useState("");
  const [formError, setFormError] = useState("");

  // Sandbox Simulator State
  const [simYear, setSimYear] = useState<number>(new Date().getFullYear());
  const [simDepth, setSimDepth] = useState<string>("quarterly");

  const { data: simulatedPeriods = [], isLoading: isSimLoading } = useGetTargetPeriodsQuery(
    { year: simYear, allocationDepth: simDepth }
  );

  const handleSaveFrequency = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    if (!name.trim() || (!editingFrequency && !code.trim())) {
      setFormError("Frequency Name and Code are required.");
      return;
    }

    try {
      if (editingFrequency) {
        await updateFrequency({
          id: editingFrequency.frequency_id,
          data: {
            name: name.trim(),
            interval_days: parseInt(intervalDays, 10) || null,
            description: description.trim() || null,
            calendar_basis: calendarBasis,
            reporting_phase_open_days_before: parseInt(openDaysBefore, 10) || 0,
            reporting_phase_close_days_after: parseInt(closeDaysAfter, 10) || 0,
            allow_grace_period: allowGracePeriod,
            phase_description: phaseDescription.trim() || null,
          },
        }).unwrap();
      } else {
        await createFrequency({
          name: name.trim(),
          code: code.trim().toLowerCase(),
          interval_days: parseInt(intervalDays, 10) || null,
          description: description.trim() || undefined,
          calendar_basis: calendarBasis,
          reporting_phase_open_days_before: parseInt(openDaysBefore, 10) || 0,
          reporting_phase_close_days_after: parseInt(closeDaysAfter, 10) || 0,
          allow_grace_period: allowGracePeriod,
          phase_description: phaseDescription.trim() || undefined,
        }).unwrap();
      }

      setIsModalOpen(false);
      setEditingFrequency(null);
      refetch();
    } catch (err: any) {
      setFormError(err.data?.message || err.message || "Failed to save frequency.");
    }
  };

  const handleOpenEdit = (freq: ProductionReportingFrequency) => {
    setEditingFrequency(freq);
    setName(freq.name || "");
    setCode(freq.code || "");
    setIntervalDays(String(freq.interval_days || "30"));
    setDescription(freq.description || "");
    setCalendarBasis(freq.calendar_basis || "ethiopian");
    setOpenDaysBefore(String(freq.reporting_phase_open_days_before ?? 5));
    setCloseDaysAfter(String(freq.reporting_phase_close_days_after ?? 5));
    setAllowGracePeriod(freq.allow_grace_period !== undefined ? Boolean(freq.allow_grace_period) : true);
    setPhaseDescription(freq.phase_description || "");
    setFormError("");
    setIsModalOpen(true);
  };

  const handleToggleActive = async (freq: ProductionReportingFrequency) => {
    try {
      await updateFrequency({
        id: freq.frequency_id,
        data: { is_active: !freq.is_active },
      }).unwrap();
      refetch();
    } catch (err: any) {
      alert(err.data?.message || err.message || "Failed to update frequency status.");
    }
  };

  const columns: ColumnDef<ProductionReportingFrequency>[] = [
    {
      accessorKey: "name",
      header: "Name",
      cell: ({ row }) => (
        <div>
          <div className="font-medium text-foreground">{row.original.name}</div>
          {row.original.description && (
            <span className="block text-[11px] text-muted-foreground mt-0.5">
              {row.original.description}
            </span>
          )}
        </div>
      ),
    },
    {
      accessorKey: "code",
      header: "Code",
      cell: ({ row }) => <span className="font-mono text-xs text-muted-foreground">{row.original.code}</span>,
    },
    {
      accessorKey: "interval_days",
      header: "Interval (Days)",
      cell: ({ row }) => (
        <span className="text-xs">
          {row.original.interval_days ? `${row.original.interval_days} days` : "Calendar-based"}
        </span>
      ),
    },
    {
      id: "reporting_window",
      header: "Default Window & Grace",
      cell: ({ row }) => {
        const openBefore = row.original.reporting_phase_open_days_before ?? 0;
        const closeAfter = row.original.reporting_phase_close_days_after ?? 0;
        const allowGrace = row.original.allow_grace_period !== false;
        return (
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <Badge variant="outline" className="text-[10px] font-mono bg-blue-50/50 text-blue-700 border-blue-200">
                Opens: T-{openBefore}d
              </Badge>
              {allowGrace ? (
                <Badge variant="outline" className="text-[10px] font-mono bg-amber-50/50 text-amber-700 border-amber-200">
                  Grace: +{closeAfter}d
                </Badge>
              ) : (
                <Badge variant="outline" className="text-[10px] font-mono bg-slate-50 text-slate-500 border-slate-200">
                  No Grace
                </Badge>
              )}
            </div>
            {row.original.phase_description && (
              <span className="block text-[10px] text-muted-foreground truncate max-w-[200px]" title={row.original.phase_description}>
                {row.original.phase_description}
              </span>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: "calendar_basis",
      header: "Calendar",
      cell: ({ row }) => (
        <span className="capitalize text-xs text-muted-foreground">
          {row.original.calendar_basis === "ethiopian" ? "Ethiopian (EC)" : row.original.calendar_basis}
        </span>
      ),
    },
    {
      accessorKey: "is_active",
      header: "Status",
      cell: ({ row }) => <ActiveStatusBadge isActive={row.original.is_active} />,
    },
    {
      id: "actions",
      header: "Action",
      cell: ({ row }) => (
        <div className="flex items-center justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => handleOpenEdit(row.original)}
            className="h-7 text-xs text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50"
          >
            Configure
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => handleToggleActive(row.original)}
            className="h-7 text-xs text-muted-foreground hover:text-foreground"
          >
            {row.original.is_active ? "Deactivate" : "Activate"}
          </Button>
        </div>
      ),
    },
  ];

  if (isLoading) {
    return <Loading01 />;
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 p-6 text-white shadow-xl">
        <div className="relative z-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-white/20 p-2 backdrop-blur-sm">
                <Clock className="h-6 w-6 text-white" />
              </span>
              <h1 className="text-2xl font-bold tracking-tight">
                Reporting Frequencies & Period Engine
              </h1>
            </div>
            <p className="mt-1 text-sm text-blue-100">
              Manage dynamic reporting cadences and test period generation boundaries.
            </p>
          </div>
          <Button
            onClick={() => {
              setName("");
              setCode("");
              setIntervalDays("30");
              setDescription("");
              setCalendarBasis("ethiopian");
              setFormError("");
              setIsModalOpen(true);
            }}
            className="flex items-center gap-2 bg-indigo-500 hover:bg-indigo-600 text-white shadow-md font-medium"
          >
            <Plus className="h-4 w-4" />
            Add Frequency
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Frequencies Registry (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-xl border bg-card p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-lg flex items-center gap-2">
                <Settings className="h-5 w-5 text-indigo-500" />
                Configured Reporting Frequencies
              </h3>
              <Badge variant="secondary">{frequencies.length} Available</Badge>
            </div>

            <DataTable
              columns={columns}
              data={frequencies}
              isLoading={isLoading}
              isError={isError}
              errorMessage="Failed to load frequencies."
              onRetry={refetch}
            />
          </div>
        </div>

        {/* Right: Dynamic Period Generation Simulator (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-xl border bg-card p-5 shadow-sm space-y-4">
            <div>
              <h3 className="font-semibold text-lg flex items-center gap-2">
                <Calendar className="h-5 w-5 text-teal-600" />
                Dynamic Period Generator
              </h3>
              <p className="text-xs text-muted-foreground mt-1">
                Preview dynamic period boundaries based on year and allocation depth.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 bg-muted/30 p-3 rounded-lg border">
              <div>
                <label className="block text-xs font-medium mb-1">Target Year</label>
                <Input
                  type="number"
                  value={simYear}
                  onChange={(e) => setSimYear(parseInt(e.target.value, 10) || 2026)}
                  className="h-8 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Allocation Depth</label>
                <select
                  value={simDepth}
                  onChange={(e) => setSimDepth(e.target.value)}
                  className="w-full rounded-md border bg-background px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  <option value="annual">Annual Only</option>
                  <option value="semi_annual">Semiannual (H1, H2)</option>
                  <option value="quarterly">Quarterly (Q1 - Q4)</option>
                  <option value="monthly">Monthly (12 Months)</option>
                </select>
              </div>
            </div>

            <div className="border rounded-lg p-3 max-h-80 overflow-y-auto space-y-2">
              <span className="text-xs font-semibold text-muted-foreground block mb-2">
                Generated Period Hierarchy:
              </span>

              {isSimLoading ? (
                <div className="text-center py-6 text-xs text-muted-foreground">
                  Calculating periods...
                </div>
              ) : simulatedPeriods.length === 0 ? (
                <div className="text-center py-6 text-xs text-muted-foreground">
                  No periods generated.
                </div>
              ) : (
                simulatedPeriods.map((rootNode, idx) => (
                  <div key={idx} className="space-y-2">
                    <div className="p-2.5 rounded-md bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-xs">
                      <div className="flex justify-between items-center font-bold text-teal-900 dark:text-teal-200">
                        <span>Root: {rootNode.period_label}</span>
                        <span className="font-mono text-[11px] font-normal">
                          {rootNode.period_start_date} → {rootNode.period_end_date}
                        </span>
                      </div>
                    </div>

                    {rootNode.children && rootNode.children.length > 0 && (
                      <div className="pl-4 space-y-1.5 border-l-2 border-teal-200 dark:border-teal-800">
                        {rootNode.children.map((child, cIdx) => (
                          <div
                            key={cIdx}
                            className="p-2 rounded bg-card border text-xs flex justify-between items-center"
                          >
                            <span className="font-medium text-foreground">
                              {child.period_label}
                            </span>
                            <span className="text-[11px] font-mono text-muted-foreground">
                              {child.period_start_date} to {child.period_end_date}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Add / Edit Frequency Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg max-h-[min(80dvh,calc(100vh-2rem))] overflow-y-auto overscroll-contain rounded-2xl bg-card border shadow-2xl p-4 sm:p-6 text-foreground animate-in fade-in zoom-in-95 duration-150">
            <h2 className="text-xl font-bold mb-1">
              {editingFrequency ? `Configure Frequency: ${editingFrequency.name}` : "Add Reporting Frequency"}
            </h2>
            <p className="text-xs text-muted-foreground mb-4">
              {editingFrequency
                ? "Update cadence, default reporting time windows, and grace periods."
                : "Define a new cadence for company production reporting schedules."}
            </p>

            {formError && (
              <div className="mb-4 rounded-lg bg-destructive/10 border border-destructive/20 p-3 text-xs text-destructive">
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveFrequency} className="space-y-4 text-sm max-h-[80vh] overflow-y-auto pr-1">
              <div>
                <label className="block text-xs font-medium mb-1">Frequency Name *</label>
                <Input
                  required
                  placeholder="e.g., Bi-Weekly"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Unique Code *</label>
                <Input
                  required
                  disabled={Boolean(editingFrequency)}
                  placeholder="e.g., bi_weekly"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className={editingFrequency ? "bg-muted cursor-not-allowed" : ""}
                />
                {editingFrequency && (
                  <span className="text-[11px] text-muted-foreground mt-0.5 block">
                    Code cannot be modified once created.
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Interval Days</label>
                  <Input
                    type="number"
                    placeholder="e.g., 14"
                    value={intervalDays}
                    onChange={(e) => setIntervalDays(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Calendar Basis</label>
                  <select
                    value={calendarBasis}
                    onChange={(e) => setCalendarBasis(e.target.value)}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="ethiopian">Ethiopian Calendar (EC — Pagume merged to Nehase)</option>
                    <option value="gregorian">Gregorian</option>
                    <option value="fiscal">Fiscal</option>
                  </select>
                </div>
              </div>

              {/* Reporting Time & Window Configuration Section */}
              <div className="p-3.5 rounded-xl border bg-muted/30 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-semibold text-foreground">
                      Default Reporting Time & Grace Window
                    </h4>
                    <p className="text-[11px] text-muted-foreground">
                      Baseline window applied to company production items using this frequency.
                    </p>
                  </div>
                  <Badge variant="secondary" className="text-[10px]">
                    Global Default
                  </Badge>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      Opens (Days Before Period End)
                    </label>
                    <Input
                      type="number"
                      min="0"
                      placeholder="e.g., 5"
                      value={openDaysBefore}
                      onChange={(e) => setOpenDaysBefore(e.target.value)}
                    />
                    <span className="text-[10px] text-muted-foreground mt-0.5 block">
                      Lead time before period ends.
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-medium mb-1">
                      Grace Window (Days After End)
                    </label>
                    <Input
                      type="number"
                      min="0"
                      placeholder="e.g., 5"
                      value={closeDaysAfter}
                      onChange={(e) => setCloseDaysAfter(e.target.value)}
                    />
                    <span className="text-[10px] text-muted-foreground mt-0.5 block">
                      Grace window before lock.
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    id="allowGracePeriod"
                    checked={allowGracePeriod}
                    onChange={(e) => setAllowGracePeriod(e.target.checked)}
                    className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <label htmlFor="allowGracePeriod" className="text-xs font-medium text-foreground cursor-pointer">
                    Allow Grace Period Submissions
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">Window Phase Guidelines</label>
                  <Input
                    placeholder="e.g., Reporting opens 5 days prior; 5 days grace allowed after month end."
                    value={phaseDescription}
                    onChange={(e) => setPhaseDescription(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Description</label>
                <textarea
                  rows={2}
                  className="w-full rounded-md border bg-background p-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="Optional frequency description..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setIsModalOpen(false);
                    setEditingFrequency(null);
                  }}
                  disabled={isCreating}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className="bg-indigo-600 hover:bg-indigo-700 text-white"
                  disabled={isCreating}
                >
                  {isCreating ? "Saving..." : editingFrequency ? "Update Frequency" : "Create Frequency"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

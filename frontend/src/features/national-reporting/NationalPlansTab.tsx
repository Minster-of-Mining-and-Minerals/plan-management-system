"use client";

import React, { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  useGetNationalPlansQuery,
  useCreateNationalPlanMutation,
  useUpdateNationalPlanMutation,
  useDeleteNationalPlanMutation,
  useDuplicateNationalPlanMutation,
  useInitiateNationalPlanMutation,
  useCloseNationalPlanMutation,
  useExtendNationalPlanMutation,
} from "@/redux/api/nationalReportingApi";
import { usePermissions } from "@/hooks/usePermissions";
import type { NationalReportingPlan } from "@/redux/types/nationalReporting";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import type { FilterField, ActionButton } from "@/types/tableLayout";
import { ColumnDef } from "@tanstack/react-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CalendarSystemSelector } from "@/components/ui/calendar-system-selector";
import { DualCalendarDatePicker } from "@/components/ui/dual-calendar-date-picker";
import { CalendarDateDisplay } from "@/components/ui/calendar-date-display";
import type { CalendarSystem } from "@/utils/calendarUtils";
import { calculateAnnualEndDate } from "@/utils/nationalReportingPeriodUtils";
import {
  Plus,
  Eye,
  Edit,
  Trash2,
  Copy,
  Send,
  Calendar,
  Layers,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Sparkles,
  Lock,
  CalendarPlus,
} from "lucide-react";
import { toast } from "sonner";
import { actionFeedback } from "@/components/action-feedback";

interface NationalPlansTabProps {
  onSelectPlan: (plan: NationalReportingPlan) => void;
}

export function NationalPlansTab({ onSelectPlan }: NationalPlansTabProps) {
  const searchParams = useSearchParams();
  const searchQuery = searchParams.get("search") || "";
  const [statusFilter, setStatusFilter] = useState("all");

  const { data: plans = [], isLoading, refetch } = useGetNationalPlansQuery();

  const [createPlan, { isLoading: isCreating }] = useCreateNationalPlanMutation();
  const [updatePlan, { isLoading: isUpdating }] = useUpdateNationalPlanMutation();
  const [deletePlan] = useDeleteNationalPlanMutation();
  const { canAny } = usePermissions();
  const canInitiate = canAny(["NATIONAL_REPORTING:INITIATE", "NATIONAL_REPORTING:MANAGE"]);
  const canClose = canAny(["NATIONAL_REPORTING:CLOSE", "NATIONAL_REPORTING:MANAGE"]);

  const [duplicatePlan, { isLoading: isDuplicating }] = useDuplicateNationalPlanMutation();
  const [initiatePlan, { isLoading: isInitiating }] = useInitiateNationalPlanMutation();
  const [closePlan, { isLoading: isClosing }] = useCloseNationalPlanMutation();
  const [extendPlan, { isLoading: isExtending }] = useExtendNationalPlanMutation();

  // Dialog states
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<NationalReportingPlan | null>(null);
  const [duplicatingPlan, setDuplicatingPlan] = useState<NationalReportingPlan | null>(null);
  const [initiatingPlan, setInitiatingPlan] = useState<NationalReportingPlan | null>(null);
  const [extendingPlan, setExtendingPlan] = useState<NationalReportingPlan | null>(null);
  const [extendMode, setExtendMode] = useState<"days" | "date">("days");
  const [extendDays, setExtendDays] = useState<string>("30");
  const [extendCustomDate, setExtendCustomDate] = useState<string>("");

  // Form state
  const [createForm, setCreateForm] = useState({
    title: "",
    description: "",
    calendar_system: "EC" as CalendarSystem,
    start_date: "2026-07-08",
    end_date: "2027-07-07",
    duration_years: 1,
  });

  const [editForm, setEditForm] = useState({
    title: "",
    description: "",
    calendar_system: "EC" as CalendarSystem,
    start_date: "",
    end_date: "",
    status: "draft",
  });

  const [duplicateTitle, setDuplicateTitle] = useState("");

  // Filters
  const filteredPlans = useMemo(() => {
    return plans.filter((p) => {
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = p.title?.toLowerCase().includes(q);
        const matchDesc = p.description?.toLowerCase().includes(q);
        if (!matchTitle && !matchDesc) return false;
      }
      return true;
    });
  }, [plans, statusFilter, searchQuery]);

  const handleOpenCreate = () => {
    setCreateForm({
      title: "",
      description: "",
      calendar_system: "EC",
      start_date: "2026-07-08",
      end_date: "2027-07-07",
      duration_years: 1,
    });
    setIsCreateOpen(true);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createForm.title.trim()) {
      toast.error("Plan title is required");
      return;
    }
    try {
      await createPlan({
        title: createForm.title.trim(),
        description: createForm.description.trim() || undefined,
        calendar_system: createForm.calendar_system,
        start_date: createForm.start_date,
        end_date: createForm.end_date,
        duration_years: 1,
        status: "draft",
      }).unwrap();
      toast.success("National Plan created successfully");
      setIsCreateOpen(false);
      refetch();
    } catch (err: any) {
      toast.error(err?.data?.message || err?.message || "Failed to create plan");
    }
  };

  const handleOpenEdit = (plan: NationalReportingPlan) => {
    setEditingPlan(plan);
    setEditForm({
      title: plan.title,
      description: plan.description || "",
      calendar_system: (plan.calendar_system as CalendarSystem) || "EC",
      start_date: plan.start_date,
      end_date: plan.end_date,
      status: plan.status || "draft",
    });
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlan) return;
    try {
      await updatePlan({
        planId: editingPlan.plan_id,
        data: {
          title: editForm.title.trim(),
          description: editForm.description.trim() || null,
          calendar_system: editForm.calendar_system,
          start_date: editForm.start_date,
          end_date: editForm.end_date,
          status: editForm.status,
        },
      }).unwrap();
      toast.success("National Plan updated successfully");
      setEditingPlan(null);
      refetch();
    } catch (err: any) {
      toast.error(err?.data?.message || err?.message || "Failed to update plan");
    }
  };

  const handleOpenDuplicate = (plan: NationalReportingPlan) => {
    setDuplicatingPlan(plan);
    setDuplicateTitle(`Copy of ${plan.title}`);
  };

  const handleDuplicateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!duplicatingPlan) return;
    try {
      await duplicatePlan({
        planId: duplicatingPlan.plan_id,
        data: { title: duplicateTitle.trim() },
      }).unwrap();
      toast.success("Plan duplicated successfully with all KPIs & regional assignments");
      setDuplicatingPlan(null);
      refetch();
    } catch (err: any) {
      toast.error(err?.data?.message || err?.message || "Failed to duplicate plan");
    }
  };

  const handleInitiate = async (plan: NationalReportingPlan) => {
    // Validation check requested by user:
    // Check if all KPIs in the plan are assigned to at least one region
    if (plan.unassigned_kpis && plan.unassigned_kpis > 0) {
      setInitiatingPlan(plan);
      return;
    }

    const confirmed = await actionFeedback.confirm(
      `Initiate "${plan.title}" into the active reporting phase? Regions will be notified to begin confirmation & reporting.`,
      { title: "Initiate National Reporting Plan" }
    );
    if (!confirmed) return;

    try {
      await initiatePlan(plan.plan_id).unwrap();
      toast.success("Plan initiated into active reporting phase successfully");
      refetch();
    } catch (err: any) {
      toast.error(err?.data?.message || err?.message || "Failed to initiate plan");
    }
  };

  const handleClose = async (plan: NationalReportingPlan) => {
    const confirmed = await actionFeedback.confirm(
      `Finish and close "${plan.title}"? All reported data will be saved as past reference and no further updates will be allowed.`,
      { title: "Close National Reporting Plan" }
    );
    if (!confirmed) return;
    try {
      await closePlan(plan.plan_id).unwrap();
      toast.success("Plan closed successfully");
      refetch();
    } catch (err: any) {
      toast.error(err?.data?.message || err?.message || "Failed to close plan");
    }
  };

  const handleExtendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extendingPlan) return;
    try {
      await extendPlan({
        planId: extendingPlan.plan_id,
        ...(extendMode === "days"
          ? { extend_days: parseInt(extendDays, 10) || 0 }
          : { extended_until: extendCustomDate }),
      }).unwrap();
      toast.success("Plan deadline extended successfully");
      setExtendingPlan(null);
      refetch();
    } catch (err: any) {
      toast.error(err?.data?.message || err?.message || "Failed to extend plan");
    }
  };

  const handleDelete = async (plan: NationalReportingPlan) => {
    const confirmed = await actionFeedback.confirm(
      `Permanently delete "${plan.title}" and all its KPIs & assignments? This cannot be undone.`,
      { destructive: true }
    );
    if (!confirmed) return;

    try {
      await deletePlan(plan.plan_id).unwrap();
      toast.success("Plan deleted successfully");
      refetch();
    } catch (err: any) {
      toast.error(err?.data?.message || err?.message || "Failed to delete plan");
    }
  };

  const columns: ColumnDef<NationalReportingPlan>[] = [
    {
      accessorKey: "title",
      header: "Plan Title",
      cell: ({ row }) => {
        const p = row.original;
        return (
          <div className="space-y-1">
            <button
              onClick={() => onSelectPlan(p)}
              className="text-sm font-semibold text-primary hover:underline text-left block"
            >
              {p.title}
            </button>
            <div className="text-xs text-muted-foreground line-clamp-1">
              {p.description || "1-Year National Regional Reporting Master Plan"}
            </div>
          </div>
        );
      },
    },
    {
      accessorKey: "dates",
      header: "Budget Year Range",
      cell: ({ row }) => {
        const p = row.original;
        return (
          <div className="space-y-1 text-xs">
            <div className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
              <Calendar className="h-3.5 w-3.5 text-emerald-600" />
              <span>1 Year ({p.calendar_system || "EC"})</span>
            </div>
            <div className="text-[11px] text-muted-foreground">
              <CalendarDateDisplay
                date={p.start_date}
                endDate={p.end_date}
                calendarSystem={p.calendar_system as any}
                showEquivalent={true}
              />
            </div>
          </div>
        );
      },
    },
    {
      accessorKey: "total_kpis",
      header: "Total KPIs",
      cell: ({ row }) => {
        const p = row.original;
        return (
          <div className="text-center font-mono font-semibold text-xs">
            <Badge variant="outline" className="gap-1 font-mono">
              <Layers className="h-3 w-3 text-slate-500" />
              {p.total_kpis || 0}
            </Badge>
          </div>
        );
      },
    },
    {
      accessorKey: "assignment_status",
      header: "Regional Assignments",
      cell: ({ row }) => {
        const p = row.original;
        const total = p.total_kpis || 0;
        const assigned = p.assigned_kpis || 0;
        const isComplete = total > 0 && assigned === total;
        const rate = p.assignment_completion_rate || 0;

        return (
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-xs">
              {isComplete ? (
                <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300 hover:bg-emerald-100">
                  <CheckCircle2 className="h-3 w-3 mr-1" />
                  100% Assigned ({assigned}/{total})
                </Badge>
              ) : (
                <Badge variant="outline" className="text-amber-700 dark:text-amber-300 border-amber-300 bg-amber-50 dark:bg-amber-950/40">
                  <Clock className="h-3 w-3 mr-1" />
                  {rate}% ({assigned}/{total}) Assigned
                </Badge>
              )}
            </div>
            {p.total_regions_covered ? (
              <div className="text-[10px] text-muted-foreground">
                {p.total_regions_covered} regions participating
              </div>
            ) : null}
          </div>
        );
      },
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => {
        const p = row.original;
        const status = p.status;
        const daysLeft = p.days_left;
        const effEnd = p.extended_until || p.effective_end_date || p.end_date;

        if (status === "closed") {
          return (
            <div className="space-y-0.5">
              <Badge variant="outline" className="border-slate-400 text-slate-600 dark:text-slate-300 font-medium gap-1">
                <Lock className="h-3 w-3" />
                Closed (Reference)
              </Badge>
              <div className="text-[10px] text-muted-foreground">Ended {effEnd}</div>
            </div>
          );
        }
        if (status === "active") {
          return (
            <div className="space-y-0.5">
              <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium">
                Active (Reporting)
              </Badge>
              {daysLeft !== undefined && daysLeft !== null && (
                <div className={`text-[10px] font-medium ${daysLeft <= 14 ? "text-amber-600" : "text-muted-foreground"}`}>
                  {daysLeft >= 0 ? `${daysLeft}d left to close` : "Closing overdue"}
                </div>
              )}
            </div>
          );
        }
        if (status === "under_review") {
          return (
            <Badge className="bg-sky-600 hover:bg-sky-700 text-white font-medium">
              Under Review
            </Badge>
          );
        }
        return (
          <div className="space-y-0.5">
            <Badge variant="secondary" className="font-medium text-slate-600 dark:text-slate-300">
              Draft
            </Badge>
            {daysLeft !== undefined && daysLeft !== null && (
              <div className="text-[10px] text-muted-foreground">
                {daysLeft >= 0 ? `${daysLeft}d in window` : "Past end date"}
              </div>
            )}
          </div>
        );
      },
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => {
        const p = row.original;
        return (
          <div className="flex items-center gap-1 justify-end">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onSelectPlan(p)}
              className="h-8 text-xs gap-1 text-primary hover:bg-primary/10"
              title="Open Plan Catalog & Assignments"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Open</span>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleOpenDuplicate(p)}
              className="h-8 w-8 p-0 text-slate-500 hover:text-primary"
              title="Duplicate Plan for Next Fiscal Year"
            >
              <Copy className="h-3.5 w-3.5" />
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleOpenEdit(p)}
              className="h-8 w-8 p-0 text-slate-500 hover:text-primary"
              title="Edit Plan"
            >
              <Edit className="h-3.5 w-3.5" />
            </Button>

            {p.status === "draft" && canInitiate && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleInitiate(p)}
                disabled={isInitiating}
                className="h-8 text-xs px-2 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 gap-1 font-medium"
                title="Initiate for Review & Reporting Phase"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Initiate</span>
              </Button>
            )}

            {(p.status === "active" || p.status === "closed") && canClose && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setExtendingPlan(p);
                  setExtendMode("days");
                  setExtendDays("30");
                  setExtendCustomDate(p.extended_until || p.end_date);
                }}
                disabled={isExtending}
                className="h-8 text-xs px-2 text-blue-600 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/40 gap-1 font-medium"
                title="Extend reporting deadline"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                <span>Extend</span>
              </Button>
            )}

            {p.status === "active" && canClose && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleClose(p)}
                disabled={isClosing}
                className="h-8 text-xs px-2 text-amber-700 hover:text-amber-800 hover:bg-amber-50 dark:hover:bg-amber-950/40 gap-1 font-medium"
                title="Finish & close plan (read-only archive)"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>Close</span>
              </Button>
            )}

            {p.status === "draft" && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleDelete(p)}
                className="h-8 w-8 p-0 text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40"
                title="Delete Plan"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  const filters: FilterField[] = [
    {
      key: "status",
      label: "Status",
      type: "select",
      value: statusFilter,
      onChange: setStatusFilter,
      options: [
        { label: "All Statuses", value: "all" },
        { label: "Active (Reporting)", value: "active" },
        { label: "Closed (Reference)", value: "closed" },
        { label: "Under Review", value: "under_review" },
        { label: "Draft", value: "draft" },
      ],
    },
  ];

  const actions: ActionButton[] = [
    {
      label: "New National Plan",
      icon: <Plus className="h-4 w-4" />,
      variant: "default",
      onClick: handleOpenCreate,
    },
  ];

  return (
    <div className="space-y-4">
      <TableLayout
        title="National Plan Drafts"
        description="Manage master annual national reporting plans, inherit 1-year calendar ranges, and coordinate regional KPI execution phases."
        filters={filters}
        actions={actions}
      >
        <DataTable
          columns={columns}
          data={filteredPlans}
          isLoading={isLoading}
        />
      </TableLayout>

      {/* Create National Plan Modal */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="sm:max-w-[540px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-emerald-600" />
              Create Annual National Reporting Plan
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleCreateSubmit} className="space-y-3.5 pt-2">
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Plan Draft Title *</Label>
              <Input
                value={createForm.title}
                onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                placeholder="e.g. 2020 BUDGET YEAR SUMMARY REGIONAL PLAN"
                required
                className="text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Calendar System</Label>
                <CalendarSystemSelector
                  value={createForm.calendar_system}
                  onChange={(cal) => {
                    const start = cal === "EC" ? "2026-07-08" : "2026-07-01";
                    const end = calculateAnnualEndDate(start, cal) || "2027-07-07";
                    setCreateForm({
                      ...createForm,
                      calendar_system: cal,
                      start_date: start,
                      end_date: end,
                    });
                  }}
                  size="sm"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Duration</Label>
                <Input value="1 Year (Annual)" disabled className="text-xs bg-slate-50 dark:bg-slate-900" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Start Date ({createForm.calendar_system}) *</Label>
                <DualCalendarDatePicker
                  value={createForm.start_date}
                  calendarSystem={createForm.calendar_system}
                  onChange={(newStart) => {
                    const autoEnd = calculateAnnualEndDate(newStart, createForm.calendar_system);
                    setCreateForm({
                      ...createForm,
                      start_date: newStart,
                      end_date: autoEnd || createForm.end_date,
                    });
                  }}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">End Date ({createForm.calendar_system}) *</Label>
                <DualCalendarDatePicker
                  value={createForm.end_date}
                  calendarSystem={createForm.calendar_system}
                  onChange={(newEnd) => setCreateForm({ ...createForm, end_date: newEnd })}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Description / Strategic Objective</Label>
              <Textarea
                rows={2}
                value={createForm.description}
                onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                placeholder="Scope, regulatory framework, or notes for regional alignment..."
                className="text-xs"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setIsCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={isCreating} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                {isCreating ? "Creating..." : "Create Plan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit National Plan Modal */}
      <Dialog open={!!editingPlan} onOpenChange={() => setEditingPlan(null)}>
        <DialogContent className="sm:max-w-[540px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Edit className="h-5 w-5 text-emerald-600" />
              Edit National Reporting Plan
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleEditSubmit} className="space-y-3.5 pt-2">
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Plan Draft Title *</Label>
              <Input
                value={editForm.title}
                onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                required
                className="text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Status</Label>
                <Select value={editForm.status} onValueChange={(val) => setEditForm({ ...editForm, status: val })}>
                  <SelectTrigger className="text-xs h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="draft">Draft</SelectItem>
                    <SelectItem value="under_review">Under Review</SelectItem>
                    <SelectItem value="active">Active (Reporting)</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Calendar System</Label>
                <CalendarSystemSelector
                  value={editForm.calendar_system}
                  onChange={(cal) => setEditForm({ ...editForm, calendar_system: cal })}
                  size="sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Start Date ({editForm.calendar_system}) *</Label>
                <DualCalendarDatePicker
                  value={editForm.start_date}
                  calendarSystem={editForm.calendar_system}
                  onChange={(newStart) => {
                    const autoEnd = calculateAnnualEndDate(newStart, editForm.calendar_system);
                    setEditForm({
                      ...editForm,
                      start_date: newStart,
                      end_date: autoEnd || editForm.end_date,
                    });
                  }}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">End Date ({editForm.calendar_system}) *</Label>
                <DualCalendarDatePicker
                  value={editForm.end_date}
                  calendarSystem={editForm.calendar_system}
                  onChange={(newEnd) => setEditForm({ ...editForm, end_date: newEnd })}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Description</Label>
              <Textarea
                rows={2}
                value={editForm.description}
                onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                className="text-xs"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setEditingPlan(null)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={isUpdating} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                {isUpdating ? "Saving..." : "Save Changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Duplicate Plan Modal */}
      <Dialog open={!!duplicatingPlan} onOpenChange={() => setDuplicatingPlan(null)}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Copy className="h-5 w-5 text-primary" />
              Duplicate National Plan
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleDuplicateSubmit} className="space-y-3 pt-2">
            <p className="text-xs text-slate-500">
              Duplicating copies all child KPIs, regional assignments, annual targets, and periodic divisions. Historical submissions/reports are excluded so the new plan begins fresh for the upcoming fiscal year.
            </p>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">New Plan Title *</Label>
              <Input
                value={duplicateTitle}
                onChange={(e) => setDuplicateTitle(e.target.value)}
                placeholder="e.g. 2020 BUDGET YEAR SUMMARY REGIONAL PLAN"
                required
                className="text-xs"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setDuplicatingPlan(null)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={isDuplicating} className="bg-primary hover:bg-primary/90 text-white">
                {isDuplicating ? "Duplicating..." : "Duplicate Plan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Initiation Validation Alert Modal (Unassigned KPIs) */}
      <Dialog open={!!initiatingPlan} onOpenChange={() => setInitiatingPlan(null)}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
              <AlertTriangle className="h-5 w-5" />
              Cannot Initiate Plan (Validation Check)
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <p className="text-slate-700 dark:text-slate-300">
              The plan <strong>"{initiatingPlan?.title}"</strong> has{" "}
              <span className="font-bold text-amber-600">{initiatingPlan?.unassigned_kpis} unassigned KPI(s)</span>.
            </p>
            <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg text-amber-800 dark:text-amber-300">
              Before initiating the reporting phase, all KPIs in this plan must be assigned to at least one regional bureau.
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setInitiatingPlan(null)}
            >
              Close
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                const p = initiatingPlan;
                setInitiatingPlan(null);
                if (p) onSelectPlan(p);
              }}
              className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
            >
              <Layers className="h-3.5 w-3.5" />
              Go to KPIs & Assignments
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Extend Plan Deadline Dialog */}
      <Dialog open={Boolean(extendingPlan)} onOpenChange={(o) => !o && setExtendingPlan(null)}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarPlus className="h-5 w-5 text-blue-600" />
              Extend Reporting Plan
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleExtendSubmit} className="space-y-4 text-xs">
            <p className="text-muted-foreground">
              Extend closing date for <strong>{extendingPlan?.title}</strong> (current close:{" "}
              <span className="font-mono">{extendingPlan?.extended_until || extendingPlan?.end_date}</span>).
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant={extendMode === "days" ? "default" : "outline"}
                onClick={() => setExtendMode("days")}
              >
                Extend by Days
              </Button>
              <Button
                type="button"
                size="sm"
                variant={extendMode === "date" ? "default" : "outline"}
                onClick={() => setExtendMode("date")}
              >
                Custom Close Date
              </Button>
            </div>
            {extendMode === "days" ? (
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Additional Days *</Label>
                <Input
                  type="number"
                  min={1}
                  required
                  value={extendDays}
                  onChange={(e) => setExtendDays(e.target.value)}
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">New Close Date *</Label>
                <Input
                  type="date"
                  required
                  value={extendCustomDate}
                  onChange={(e) => setExtendCustomDate(e.target.value)}
                />
              </div>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setExtendingPlan(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isExtending}>
                {isExtending ? "Extending..." : "Apply Extension"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

"use client";

import React, { useMemo, useState } from "react";
import { ColumnDef } from "@tanstack/react-table";
import {
  Plus,
  Calendar,
  Copy,
  Trash2,
  Edit,
  ArrowRight,
  Building2,
  Send,
  Lock,
  CalendarPlus,
} from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import type { ActionButton } from "@/types/tableLayout";
import { CalendarSystemSelector } from "@/components/ui/calendar-system-selector";
import { DualCalendarDatePicker } from "@/components/ui/dual-calendar-date-picker";
import {
  calculateCalendarAnnualEndDate,
  formatDateByCalendar,
  type CalendarSystem,
} from "@/utils/calendarUtils";
import {
  useGetCompanyPlansQuery,
  useCreateCompanyPlanMutation,
  useUpdateCompanyPlanMutation,
  useDeleteCompanyPlanMutation,
  useDuplicateCompanyPlanMutation,
  useInitiateCompanyPlanMutation,
  useCloseCompanyPlanMutation,
  useExtendCompanyPlanMutation,
} from "@/redux/api/productionApi";
import type { CompanyReportingPlan } from "@/redux/types/production";
import { toast } from "sonner";

interface CompanyReportingPlansTabProps {
  onSelectPlan: (plan: CompanyReportingPlan) => void;
}

function addYearsIso(dateStr: string, years = 1): string {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.slice(0, 10).split("-").map(Number);
  const dt = new Date(Date.UTC(y + years, m - 1, d));
  return dt.toISOString().slice(0, 10);
}

export function CompanyReportingPlansTab({
  onSelectPlan,
}: CompanyReportingPlansTabProps) {
  const {
    data: plans = [],
    isLoading,
    isError,
    refetch,
  } = useGetCompanyPlansQuery();
  const [createPlan, { isLoading: isCreating }] = useCreateCompanyPlanMutation();
  const [updatePlan, { isLoading: isUpdating }] = useUpdateCompanyPlanMutation();
  const [deletePlan] = useDeleteCompanyPlanMutation();
  const { canAny } = usePermissions();
  const canInitiate = canAny(["COMPANY_REPORTING_PLANS:INITIATE", "COMPANY_PRODUCTION:MANAGE"]);
  const canClose = canAny(["COMPANY_REPORTING_PLANS:CLOSE", "COMPANY_PRODUCTION:MANAGE"]);

  const [duplicatePlan, { isLoading: isDuplicating }] =
    useDuplicateCompanyPlanMutation();
  const [initiatePlan, { isLoading: isInitiating }] = useInitiateCompanyPlanMutation();
  const [closePlan, { isLoading: isClosing }] = useCloseCompanyPlanMutation();
  const [extendPlan, { isLoading: isExtending }] = useExtendCompanyPlanMutation();

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<CompanyReportingPlan | null>(null);
  const [duplicatingPlan, setDuplicatingPlan] =
    useState<CompanyReportingPlan | null>(null);
  const [extendingPlan, setExtendingPlan] = useState<CompanyReportingPlan | null>(null);
  const [extendMode, setExtendMode] = useState<"days" | "date">("days");
  const [extendDays, setExtendDays] = useState<string>("30");
  const [extendCustomDate, setExtendCustomDate] = useState<string>("");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [calendarSystem, setCalendarSystem] = useState<CalendarSystem>("EC");
  const [durationYears, setDurationYears] = useState<number>(1);
  const [startDate, setStartDate] = useState("2026-07-08");
  const [endDate, setEndDate] = useState("2027-07-07");

  const openCreate = () => {
    setEditingPlan(null);
    setTitle("");
    setDescription("");
    setCalendarSystem("EC");
    setDurationYears(1);
    const defaultStart = "2026-07-08";
    setStartDate(defaultStart);
    setEndDate(calculateCalendarAnnualEndDate(defaultStart, "EC"));
    setIsCreateOpen(true);
  };

  const openEdit = (plan: CompanyReportingPlan) => {
    setEditingPlan(plan);
    setTitle(plan.title);
    setDescription(plan.description || "");
    setCalendarSystem((plan.calendar_system as CalendarSystem) || "EC");
    setDurationYears(plan.duration_years || 1);
    setStartDate(plan.start_date);
    setEndDate(plan.end_date);
    setIsCreateOpen(true);
  };

  const openDuplicate = (plan: CompanyReportingPlan) => {
    const yrs = plan.duration_years || 1;
    setDuplicatingPlan(plan);
    setTitle(`${plan.title} (Next Year)`);
    setDescription(plan.description || "");
    setCalendarSystem((plan.calendar_system as CalendarSystem) || "EC");
    setDurationYears(yrs);
    setStartDate(addYearsIso(plan.start_date, yrs));
    setEndDate(addYearsIso(plan.end_date, yrs));
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !startDate || !endDate) {
      toast.error("Title, start date, and end date are required.");
      return;
    }
    try {
      if (editingPlan) {
        await updatePlan({
          id: editingPlan.plan_id,
          data: {
            title: title.trim(),
            description: description.trim() || null,
            calendar_system: calendarSystem,
            duration_years: durationYears,
            start_date: startDate,
            end_date: endDate,
          },
        }).unwrap();
        toast.success("Annual company reporting plan updated.");
      } else {
        await createPlan({
          title: title.trim(),
          description: description.trim() || null,
          calendar_system: calendarSystem,
          duration_years: durationYears,
          start_date: startDate,
          end_date: endDate,
          status: "draft",
        }).unwrap();
        toast.success("Annual company reporting plan created.");
      }
      setIsCreateOpen(false);
    } catch (err: any) {
      toast.error(err?.data?.message || err?.message || "Failed to save plan.");
    }
  };

  const handleDuplicateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!duplicatingPlan) return;
    try {
      await duplicatePlan({
        id: duplicatingPlan.plan_id,
        title: title.trim(),
        description: description.trim() || undefined,
        calendar_system: calendarSystem,
        duration_years: durationYears,
        start_date: startDate,
        end_date: endDate,
      }).unwrap();
      toast.success("Annual plan duplicated for the next reporting year.");
      setDuplicatingPlan(null);
    } catch (err: any) {
      toast.error(err?.data?.message || err?.message || "Failed to duplicate plan.");
    }
  };

  const handleDelete = async (plan: CompanyReportingPlan) => {
    if (!window.confirm(`Delete plan "${plan.title}"?`)) return;
    try {
      await deletePlan(plan.plan_id).unwrap();
      toast.success("Plan deleted.");
    } catch (err: any) {
      toast.error(err?.data?.message || err?.message || "Failed to delete plan.");
    }
  };

  const handleInitiate = async (plan: CompanyReportingPlan) => {
    if (!window.confirm(`Initiate "${plan.title}"? Companies will now be able to access and submit reports under this plan.`)) return;
    try {
      await initiatePlan(plan.plan_id).unwrap();
      toast.success("Annual company reporting plan initiated.");
      refetch();
    } catch (err: any) {
      toast.error(err?.data?.message || err?.message || "Failed to initiate plan.");
    }
  };

  const handleClose = async (plan: CompanyReportingPlan) => {
    if (!window.confirm(`Finish and close "${plan.title}"? Reported data will be saved as past reference with no further updates.`)) return;
    try {
      await closePlan(plan.plan_id).unwrap();
      toast.success("Annual company reporting plan closed.");
      refetch();
    } catch (err: any) {
      toast.error(err?.data?.message || err?.message || "Failed to close plan.");
    }
  };

  const handleExtendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extendingPlan) return;
    try {
      await extendPlan({
        id: extendingPlan.plan_id,
        ...(extendMode === "days"
          ? { extend_days: parseInt(extendDays, 10) || 0 }
          : { extended_until: extendCustomDate }),
      }).unwrap();
      toast.success("Plan deadline extended.");
      setExtendingPlan(null);
      refetch();
    } catch (err: any) {
      toast.error(err?.data?.message || err?.message || "Failed to extend plan.");
    }
  };

  const columns: ColumnDef<CompanyReportingPlan>[] = useMemo(
    () => [
      {
        accessorKey: "title",
        header: "Annual Companies Report Plan",
        cell: ({ row }) => {
          const p = row.original;
          return (
            <button
              type="button"
              onClick={() => onSelectPlan(p)}
              className="text-left group"
            >
              <div className="font-semibold text-foreground group-hover:text-primary flex items-center gap-2">
                <Building2 className="h-4 w-4 text-teal-600 shrink-0" />
                <span>{p.title}</span>
              </div>
              {p.description && (
                <div className="text-[11px] text-muted-foreground mt-0.5 line-clamp-1">
                  {p.description}
                </div>
              )}
            </button>
          );
        },
      },
      {
        id: "calendar",
        header: "Calendar & Duration",
        cell: ({ row }) => {
          const p = row.original;
          const cal = (p.calendar_system as CalendarSystem) || "EC";
          return (
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5">
                <Badge variant="outline" className="text-[10px] font-mono">
                  {cal}
                </Badge>
                <span className="text-xs font-medium">
                  {p.duration_years || 1} Year{(p.duration_years || 1) > 1 ? "s" : ""}
                </span>
              </div>
              <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                <Calendar className="h-3 w-3 shrink-0" />
                <span>
                  {formatDateByCalendar(p.start_date, cal, { showSuffix: true })} &rarr;{" "}
                  {formatDateByCalendar(p.end_date, cal, { showSuffix: true })}
                </span>
              </div>
            </div>
          );
        },
      },
      {
        id: "assignments",
        header: "Assigned Products",
        cell: ({ row }) => (
          <Badge variant="secondary" className="font-mono text-xs">
            {row.original.assignments_count ?? 0} assignments
          </Badge>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => {
          const p = row.original;
          const daysLeft = p.days_left;
          const effEnd = p.extended_until || p.effective_end_date || p.end_date;
          if (p.status === "closed") {
            return (
              <div className="space-y-0.5">
                <Badge variant="outline" className="text-[10px] border-slate-400 text-slate-600 dark:text-slate-300 gap-1">
                  <Lock className="h-3 w-3" />
                  Closed (Reference)
                </Badge>
                <div className="text-[10px] text-muted-foreground">Ended {effEnd}</div>
              </div>
            );
          }
          if (p.status === "active") {
            return (
              <div className="space-y-0.5">
                <Badge className="capitalize text-[10px] bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30">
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
          return (
            <div className="space-y-0.5">
              <Badge variant="secondary" className="capitalize text-[10px]">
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
        header: () => <div className="text-right">Actions</div>,
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div className="flex items-center justify-end gap-1">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 text-xs gap-1"
                onClick={() => onSelectPlan(p)}
              >
                <span>Open</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
              {p.status === "draft" && canInitiate && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={isInitiating}
                  className="h-8 px-2 text-xs text-emerald-600 hover:bg-emerald-50 gap-1"
                  title="Initiate plan so companies can report"
                  onClick={() => handleInitiate(p)}
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Initiate</span>
                </Button>
              )}
              {(p.status === "active" || p.status === "closed") && canClose && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={isExtending}
                  className="h-8 px-2 text-xs text-blue-600 hover:bg-blue-50 gap-1"
                  title="Extend reporting deadline"
                  onClick={() => {
                    setExtendingPlan(p);
                    setExtendMode("days");
                    setExtendDays("30");
                    setExtendCustomDate(p.extended_until || p.end_date);
                  }}
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  <span>Extend</span>
                </Button>
              )}
              {p.status === "active" && canClose && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={isClosing}
                  className="h-8 px-2 text-xs text-amber-700 hover:bg-amber-50 gap-1"
                  title="Finish & close plan (read-only archive)"
                  onClick={() => handleClose(p)}
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span>Close</span>
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-8 px-2 text-xs text-blue-600 hover:bg-blue-50"
                title="Duplicate plan for next year"
                onClick={() => openDuplicate(p)}
              >
                <Copy className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-8 px-2 text-xs"
                title="Edit plan"
                onClick={() => openEdit(p)}
              >
                <Edit className="h-3.5 w-3.5" />
              </Button>
              {!(p.assignments_count && p.assignments_count > 0) && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-8 px-2 text-xs text-destructive"
                  title="Delete plan"
                  onClick={() => handleDelete(p)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [onSelectPlan]
  );

  const actions: ActionButton[] = [
    {
      label: "Create Annual Plan",
      icon: <Plus className="h-4 w-4" />,
      variant: "default",
      onClick: openCreate,
    },
  ];

  return (
    <>
      <TableLayout
        title="Annual Companies Reporting Plans"
        description="Manage annual company production reporting cycles (EC / GC). Open a plan to assign production items, or duplicate it for the next reporting year."
        actions={actions}
      >
        <DataTable
          columns={columns}
          data={plans}
          isLoading={isLoading}
          isError={isError}
          errorMessage="Failed to load company reporting plans."
          onRetry={refetch}
          defaultPageSize={10}
        />
      </TableLayout>

      {/* Create / Edit Plan Modal */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingPlan ? "Edit Annual Companies Report Plan" : "Create Annual Companies Report Plan"}
            </DialogTitle>
            <DialogDescription>
              Define the fiscal year calendar and date range. All company product assignments under this plan inherit this schedule.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSavePlan} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Plan Title *</Label>
              <Input
                required
                placeholder="e.g. 2019 YEAR COMPANIES PRODUCTION REPORT"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Calendar System</Label>
                <CalendarSystemSelector
                  value={calendarSystem}
                  onChange={(cal) => {
                    setCalendarSystem(cal);
                    if (startDate) {
                      setEndDate(calculateCalendarAnnualEndDate(startDate, cal));
                    }
                  }}
                  size="sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Duration (Years)</Label>
                <Input
                  type="number"
                  min={1}
                  max={5}
                  value={durationYears}
                  onChange={(e) => setDurationYears(parseInt(e.target.value, 10) || 1)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Start Date *</Label>
                <DualCalendarDatePicker
                  value={startDate}
                  onChange={(val) => {
                    setStartDate(val);
                    if (val) {
                      setEndDate(calculateCalendarAnnualEndDate(val, calendarSystem));
                    }
                  }}
                  calendarSystem={calendarSystem}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">End Date *</Label>
                <DualCalendarDatePicker
                  value={endDate}
                  onChange={setEndDate}
                  calendarSystem={calendarSystem}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Description</Label>
              <Textarea
                rows={2}
                placeholder="Optional plan description..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isCreating || isUpdating}>
                {isCreating || isUpdating ? "Saving..." : editingPlan ? "Save Changes" : "Create Plan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Duplicate Plan Modal */}
      <Dialog
        open={Boolean(duplicatingPlan)}
        onOpenChange={(open) => !open && setDuplicatingPlan(null)}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Duplicate Annual Plan for Next Year</DialogTitle>
            <DialogDescription>
              Clones the plan and its active company product assignments into the new fiscal year with fresh targets and reports.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleDuplicateSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">New Plan Title *</Label>
              <Input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Start Date *</Label>
                <DualCalendarDatePicker
                  value={startDate}
                  onChange={(val) => {
                    setStartDate(val);
                    if (val) {
                      setEndDate(calculateCalendarAnnualEndDate(val, calendarSystem));
                    }
                  }}
                  calendarSystem={calendarSystem}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">End Date *</Label>
                <DualCalendarDatePicker
                  value={endDate}
                  onChange={setEndDate}
                  calendarSystem={calendarSystem}
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDuplicatingPlan(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isDuplicating}>
                {isDuplicating ? "Duplicating..." : "Duplicate Plan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {/* Extend Plan Deadline Modal */}
      <Dialog
        open={Boolean(extendingPlan)}
        onOpenChange={(open) => !open && setExtendingPlan(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarPlus className="h-5 w-5 text-blue-600" />
              Extend Reporting Plan
            </DialogTitle>
            <DialogDescription>
              Extend closing date for <strong>{extendingPlan?.title}</strong> (current close:{" "}
              {extendingPlan?.extended_until || extendingPlan?.end_date}).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleExtendSubmit} className="space-y-4">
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
    </>
  );
}

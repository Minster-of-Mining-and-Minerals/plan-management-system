"use client";

import { useState } from "react";
import { ColumnDef } from "@tanstack/react-table";
import {
  Plus,
  Play,
  Lock,
  Copy,
  CalendarPlus,
  Edit,
  Trash2,
  Eye,
  Clock,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DualCalendarDatePicker } from "@/components/ui/dual-calendar-date-picker";
import { formatDateByCalendar, type CalendarSystem } from "@/utils/calendarUtils";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { actionFeedback } from "@/components/action-feedback";
import {
  GclReportingPlan,
  useGetGclReportingPlansQuery,
  useCreateGclReportingPlanMutation,
  useUpdateGclReportingPlanMutation,
  useDeleteGclReportingPlanMutation,
  useInitiateGclReportingPlanMutation,
  useCloseGclReportingPlanMutation,
  useExtendGclReportingPlanMutation,
  useDuplicateGclReportingPlanMutation,
} from "@/redux/api/gclApi";
import type { ActionButton } from "@/types/tableLayout";

export default function GclReportingPlansView() {
  const router = useRouter();
  const { data: plans = [], isLoading, refetch } = useGetGclReportingPlansQuery();
  const [createPlan, { isLoading: isCreating }] = useCreateGclReportingPlanMutation();
  const [updatePlan, { isLoading: isUpdating }] = useUpdateGclReportingPlanMutation();
  const [deletePlan] = useDeleteGclReportingPlanMutation();
  const [initiatePlan] = useInitiateGclReportingPlanMutation();
  const [closePlan] = useCloseGclReportingPlanMutation();
  const [extendPlan, { isLoading: isExtending }] = useExtendGclReportingPlanMutation();
  const [duplicatePlan, { isLoading: isDuplicating }] = useDuplicateGclReportingPlanMutation();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<GclReportingPlan | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [calendarSystem, setCalendarSystem] = useState<"GC" | "EC">("GC");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [extendModalPlan, setExtendModalPlan] = useState<GclReportingPlan | null>(null);
  const [extendDays, setExtendDays] = useState("7");
  const [extendUntil, setExtendUntil] = useState("");

  const [dupModalPlan, setDupModalPlan] = useState<GclReportingPlan | null>(null);
  const [dupTitle, setDupTitle] = useState("");
  const [dupStart, setDupStart] = useState("");
  const [dupEnd, setDupEnd] = useState("");

  const openCreate = () => {
    setEditing(null);
    const todayStr = new Date().toISOString().slice(0, 10);
    const year = new Date().getFullYear();
    setTitle(`${year} GCL Production Reporting Plan`);
    setDescription("");
    setCalendarSystem("GC");
    setStartDate(todayStr);
    setEndDate(todayStr);
    setModalOpen(true);
  };

  const openEdit = (plan: GclReportingPlan) => {
    setEditing(plan);
    setTitle(plan.title);
    setDescription(plan.description || "");
    setCalendarSystem((plan.calendar_system as "GC" | "EC") || "GC");
    setStartDate(plan.start_date);
    setEndDate(plan.end_date);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await updatePlan({
          planId: editing.plan_id,
          data: { title, description, calendar_system: calendarSystem, start_date: startDate, end_date: endDate },
        }).unwrap();
        actionFeedback.success("Reporting plan updated.");
      } else {
        await createPlan({
          title,
          description,
          calendar_system: calendarSystem,
          start_date: startDate,
          end_date: endDate,
        }).unwrap();
        actionFeedback.success("Reporting plan created.");
      }
      setModalOpen(false);
      refetch();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to save reporting plan.");
    }
  };

  const columns: ColumnDef<GclReportingPlan>[] = [
    {
      accessorKey: "title",
      header: "Reporting Plan",
      cell: ({ row }) => {
        const plan = row.original;
        return (
          <button
            type="button"
            onClick={() => router.push(`/admin/gcl-operations/reporting-plans/${plan.plan_id}`)}
            className="text-left group"
          >
            <p className="font-semibold text-primary group-hover:underline">{plan.title}</p>
            {plan.description && (
              <p className="text-xs text-muted-foreground line-clamp-1">{plan.description}</p>
            )}
          </button>
        );
      },
    },
    {
      id: "range",
      header: "Period Range",
      cell: ({ row }) => {
        const plan = row.original;
        return (
          <div className="text-xs space-y-0.5">
            <div className="font-mono">
              {formatDateByCalendar(plan.start_date, (plan.calendar_system as CalendarSystem) || "GC", { showSuffix: true })} →{" "}
              {formatDateByCalendar(plan.extended_until || plan.end_date, (plan.calendar_system as CalendarSystem) || "GC", { showSuffix: true })}
            </div>
            <Badge variant="outline" className="text-[10px]">
              {plan.calendar_system}
            </Badge>
          </div>
        );
      },
    },
    {
      id: "assignments_count",
      header: "Assignments",
      cell: ({ row }) => (
        <Badge variant="secondary" className="font-mono text-xs">
          {row.original.assignments_count ?? 0}
        </Badge>
      ),
    },
    {
      accessorKey: "status",
      header: "Lifecycle Status",
      cell: ({ row }) => {
        const plan = row.original;
        const badgeVariant =
          plan.status === "initiated" ? "default" : plan.status === "closed" ? "secondary" : "outline";
        return (
          <div className="flex items-center gap-2">
            <Badge variant={badgeVariant} className="capitalize text-xs">
              {plan.status}
            </Badge>
            {plan.status === "initiated" && plan.days_left !== null && plan.days_left !== undefined && (
              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                <Clock className="h-3 w-3" />
                {plan.days_left >= 0 ? `${plan.days_left}d left` : "Overdue"}
              </span>
            )}
          </div>
        );
      },
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => {
        const plan = row.original;
        return (
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0"
              title="Open Plan & Assignments"
              onClick={() => router.push(`/admin/gcl-operations/reporting-plans/${plan.plan_id}`)}
            >
              <Eye className="h-4 w-4 text-blue-600" />
            </Button>
            {plan.status === "draft" && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0 text-emerald-600"
                title="Initiate Plan"
                onClick={async () => {
                  if (await actionFeedback.confirm(`Initiate "${plan.title}" so GCL producers can report?`)) {
                    await initiatePlan(plan.plan_id).unwrap();
                    actionFeedback.success("Plan initiated.");
                    refetch();
                  }
                }}
              >
                <Play className="h-4 w-4" />
              </Button>
            )}
            {plan.status === "initiated" && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0 text-amber-600"
                title="Close Plan"
                onClick={async () => {
                  if (await actionFeedback.confirm(`Close "${plan.title}"? No further submissions will be allowed.`)) {
                    await closePlan(plan.plan_id).unwrap();
                    actionFeedback.success("Plan closed.");
                    refetch();
                  }
                }}
              >
                <Lock className="h-4 w-4" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0"
              title="Extend Plan"
              onClick={() => {
                setExtendModalPlan(plan);
                setExtendDays("7");
                setExtendUntil("");
              }}
            >
              <CalendarPlus className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0"
              title="Duplicate Plan"
              onClick={() => {
                setDupModalPlan(plan);
                setDupTitle(`${plan.title} (Next Period)`);
                setDupStart("");
                setDupEnd("");
              }}
            >
              <Copy className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="sm" className="h-8 w-8 p-0" title="Edit" onClick={() => openEdit(plan)}>
              <Edit className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0 text-destructive"
              title="Delete"
              onClick={async () => {
                if (await actionFeedback.confirm("Delete this reporting plan?", { destructive: true })) {
                  await deletePlan(plan.plan_id).unwrap();
                  actionFeedback.success("Plan deleted.");
                  refetch();
                }
              }}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        );
      },
    },
  ];

  const actions: ActionButton[] = [
    {
      label: "New GCL Reporting Plan",
      icon: <Plus className="h-4 w-4" />,
      variant: "default",
      onClick: openCreate,
    },
  ];

  return (
    <div className="space-y-4">
      <TableLayout
        title="GCL Reporting Plans"
        description="Create, initiate, extend, duplicate, and assign production items with reporting frequencies to GCL producers."
        actions={actions}
      >
        <DataTable columns={columns} data={plans} isLoading={isLoading} />
      </TableLayout>

      {/* Create / Edit Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-[540px]">
          <form onSubmit={handleSave} className="space-y-3">
            <DialogHeader>
              <DialogTitle>{editing ? "Edit GCL Reporting Plan" : "Create GCL Reporting Plan"}</DialogTitle>
            </DialogHeader>
            <div className="space-y-1">
              <Label className="text-xs">Plan Title *</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} required className="h-9 text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Calendar System</Label>
              <select
                value={calendarSystem}
                onChange={(e) => {
                  const nextCal = e.target.value as "GC" | "EC";
                  const todayStr = new Date().toISOString().slice(0, 10);
                  setCalendarSystem(nextCal);
                  setStartDate(todayStr);
                  setEndDate(todayStr);
                }}
                className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
              >
                <option value="GC">Gregorian (GC)</option>
                <option value="EC">Ethiopian (EC)</option>
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Start Date *</Label>
                <DualCalendarDatePicker
                  value={startDate}
                  onChange={setStartDate}
                  calendarSystem={calendarSystem}
                  showEquivalent
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">End Date *</Label>
                <DualCalendarDatePicker
                  value={endDate}
                  onChange={setEndDate}
                  calendarSystem={calendarSystem}
                  showEquivalent
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Description</Label>
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className="text-xs" />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={isCreating || isUpdating}>
                {editing ? "Save Changes" : "Create Plan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Extend Modal */}
      <Dialog open={Boolean(extendModalPlan)} onOpenChange={(o) => !o && setExtendModalPlan(null)}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>Extend Reporting Plan</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">Extend by Days</Label>
              <Input type="number" min={1} value={extendDays} onChange={(e) => setExtendDays(e.target.value)} className="h-9 text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Or Custom End Date</Label>
              <Input type="date" value={extendUntil} onChange={(e) => setExtendUntil(e.target.value)} className="h-9 text-xs" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setExtendModalPlan(null)}>Cancel</Button>
            <Button
              size="sm"
              disabled={isExtending}
              onClick={async () => {
                if (!extendModalPlan) return;
                await extendPlan({
                  planId: extendModalPlan.plan_id,
                  ...(extendUntil ? { extended_until: extendUntil } : { days: Number(extendDays || 7) }),
                }).unwrap();
                actionFeedback.success("Plan extended.");
                setExtendModalPlan(null);
                refetch();
              }}
            >
              Extend Plan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Duplicate Modal */}
      <Dialog open={Boolean(dupModalPlan)} onOpenChange={(o) => !o && setDupModalPlan(null)}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Duplicate Reporting Plan</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">New Plan Title</Label>
              <Input value={dupTitle} onChange={(e) => setDupTitle(e.target.value)} className="h-9 text-xs" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Start Date (optional)</Label>
                <Input type="date" value={dupStart} onChange={(e) => setDupStart(e.target.value)} className="h-9 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">End Date (optional)</Label>
                <Input type="date" value={dupEnd} onChange={(e) => setDupEnd(e.target.value)} className="h-9 text-xs" />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setDupModalPlan(null)}>Cancel</Button>
            <Button
              size="sm"
              disabled={isDuplicating}
              onClick={async () => {
                if (!dupModalPlan) return;
                await duplicatePlan({
                  planId: dupModalPlan.plan_id,
                  title: dupTitle,
                  start_date: dupStart || undefined,
                  end_date: dupEnd || undefined,
                  copy_assignments: true,
                }).unwrap();
                actionFeedback.success("Plan duplicated with assignments.");
                setDupModalPlan(null);
                refetch();
              }}
            >
              Duplicate Plan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

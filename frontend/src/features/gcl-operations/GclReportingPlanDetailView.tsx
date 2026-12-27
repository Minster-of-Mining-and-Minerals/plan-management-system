"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { ColumnDef } from "@tanstack/react-table";
import {
  ArrowLeft,
  Plus,
  Building2,
  ChevronDown,
  ChevronRight,
  Lock,
  Unlock,
  Trash2,
  Pencil,
  Clock,
  CheckCircle2,
  CalendarClock,
  Calendar,
  ShieldAlert,
  Timer,
  Globe,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { actionFeedback } from "@/components/action-feedback";
import {
  GclProductionAssignment,
  useGetGclReportingPlansQuery,
  useGetGclProducersQuery,
  useGetGclFacilitiesQuery,
  useGetGclProductionItemsQuery,
  useGetGclFrequenciesQuery,
  useGetGclAssignmentsQuery,
  useCreateGclAssignmentMutation,
  useUpdateGclAssignmentMutation,
  useDeleteGclAssignmentMutation,
  useGetGclAssignmentWindowsQuery,
  useOpenGclAssignmentWindowMutation,
  useLockGclAssignmentWindowMutation,
} from "@/redux/api/gclApi";
import { useGetFrequenciesQuery } from "@/redux/api/productionApi";

const PRIORITY_TIMEZONES = [
  "Africa/Addis_Ababa",
  "Africa/Nairobi",
  "Africa/Djibouti",
  "Africa/Khartoum",
  "Africa/Cairo",
  "Africa/Johannesburg",
  "Africa/Lagos",
  "Africa/Casablanca",
  "Africa/Accra",
  "Africa/Dar_es_Salaam",
  "Africa/Kampala",
  "Africa/Kigali",
  "UTC",
  "Asia/Shanghai",
  "Asia/Dubai",
  "Asia/Riyadh",
  "Europe/London",
  "Europe/Paris",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
];

function getAvailableTimezones(): string[] {
  try {
    const intl = Intl as any;
    if (typeof intl.supportedValuesOf === "function") {
      const all: string[] = intl.supportedValuesOf("timeZone");
      const prioritySet = new Set(PRIORITY_TIMEZONES);
      const rest = all.filter((tz) => !prioritySet.has(tz));
      return [...PRIORITY_TIMEZONES, ...rest];
    }
  } catch {
    // Fallback below
  }
  return PRIORITY_TIMEZONES;
}

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, h) => ({
  value: String(h),
  label: `${String(h).padStart(2, "0")}:00`,
}));

export default function GclReportingPlanDetailView({ planId }: { planId: string }) {
  const { data: plans = [] } = useGetGclReportingPlansQuery();
  const plan = plans.find((p) => p.plan_id === planId);

  const { data: assignments = [], isLoading, refetch } = useGetGclAssignmentsQuery({ plan_id: planId });
  const { data: producers = [] } = useGetGclProducersQuery();
  const { data: items = [] } = useGetGclProductionItemsQuery({ is_active: true });
  const { data: frequencies = [] } = useGetGclFrequenciesQuery({ is_active: true });

  const [createAssignment, { isLoading: isAssigning }] = useCreateGclAssignmentMutation();
  const [updateAssignment, { isLoading: isUpdatingAssignment }] = useUpdateGclAssignmentMutation();
  const [deleteAssignment] = useDeleteGclAssignmentMutation();
  const [openWindow, { isLoading: isOpeningWindow }] = useOpenGclAssignmentWindowMutation();
  const [lockWindow, { isLoading: isLockingWindow }] = useLockGclAssignmentWindowMutation();

  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [selectedProducerId, setSelectedProducerId] = useState("");
  const [selectedFacilityId, setSelectedFacilityId] = useState("");
  const [selectedFrequencyId, setSelectedFrequencyId] = useState("");
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [opHour, setOpHour] = useState("8");
  const [opTimezone, setOpTimezone] = useState("Africa/Addis_Ababa");
  const [notes, setNotes] = useState("");

  // Edit Assignment Modal state
  const [editTarget, setEditTarget] = useState<GclProductionAssignment | null>(null);
  const [editFacilityId, setEditFacilityId] = useState("");
  const [editFrequencyId, setEditFrequencyId] = useState("");
  const [editOpHour, setEditOpHour] = useState("8");
  const [editOpTimezone, setEditOpTimezone] = useState("Africa/Addis_Ababa");
  const [editNotes, setEditNotes] = useState("");
  const [editIsActive, setEditIsActive] = useState(true);

  const timezoneOptions = useMemo(() => getAvailableTimezones(), []);

  const { data: producerFacilities = [] } = useGetGclFacilitiesQuery(
    selectedProducerId ? { producerId: selectedProducerId } : undefined,
    { skip: !selectedProducerId }
  );
  const { data: editProducerFacilities = [] } = useGetGclFacilitiesQuery(
    editTarget?.gcl_producer_id ? { producerId: editTarget.gcl_producer_id } : undefined,
    { skip: !editTarget?.gcl_producer_id }
  );

  // Windows / Lock Modal state
  const [windowModalAssignment, setWindowModalAssignment] = useState<GclProductionAssignment | null>(null);
  const { data: windowRows = [], isLoading: windowsLoading, refetch: refetchWindows } = useGetGclAssignmentWindowsQuery(
    windowModalAssignment?.assignment_id || "",
    { skip: !windowModalAssignment }
  );
  const [openPeriodTarget, setOpenPeriodTarget] = useState<any | null>(null);
  const [windowTargetAction, setWindowTargetAction] = useState<"unlock" | "lock" | null>(null);
  const [selectedDurationDays, setSelectedDurationDays] = useState<number | null>(5);
  const [openUntil, setOpenUntil] = useState("");
  const [openReason, setOpenReason] = useState("");

  const formatDate = (date: Date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  };

  const handleSelectDuration = (days: number) => {
    setSelectedDurationDays(days);
    const d = new Date();
    d.setDate(d.getDate() + days);
    setOpenUntil(formatDate(d));
  };

  const handleOpenWindowAction = (w: any, action: "unlock" | "lock") => {
    setOpenPeriodTarget(w);
    setWindowTargetAction(action);
    if (action === "unlock") {
      setOpenReason("On-demand reporting window opened for GCL producer submission.");
      handleSelectDuration(5);
    } else {
      setOpenReason("On-demand reporting window revoked by administrator.");
      setSelectedDurationDays(null);
      setOpenUntil("");
    }
  };

  const handleCancelWindowAction = () => {
    setOpenPeriodTarget(null);
    setWindowTargetAction(null);
    setOpenUntil("");
    setOpenReason("");
    setSelectedDurationDays(null);
  };

  const groupedByProducer = useMemo(() => {
    const map = new Map<string, { producerName: string; producerCode: string; rows: GclProductionAssignment[] }>();
    for (const a of assignments) {
      const pid = a.gcl_producer_id;
      if (!map.has(pid)) {
        map.set(pid, {
          producerName: a.gclProducer?.name || "GCL Producer",
          producerCode: a.gclProducer?.code || "",
          rows: [],
        });
      }
      map.get(pid)!.rows.push(a);
    }
    return Array.from(map.entries());
  }, [assignments]);

  const toggleItemSelection = (itemId: string) => {
    setSelectedItemIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  };

  const selectAllItems = () => {
    if (selectedItemIds.length === items.length) {
      setSelectedItemIds([]);
    } else {
      setSelectedItemIds(items.map((i) => i.item_id));
    }
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProducerId || !selectedFrequencyId || selectedItemIds.length === 0) {
      actionFeedback.error("Select a GCL producer, reporting frequency, and at least one production item.");
      return;
    }
    try {
      const res = await createAssignment({
        plan_id: planId,
        gcl_producer_id: selectedProducerId,
        facility_id: selectedFacilityId || null,
        production_item_ids: selectedItemIds,
        reporting_frequency_id: selectedFrequencyId,
        operational_day_start_hour: Number(opHour || 8),
        operational_timezone: opTimezone || "Africa/Addis_Ababa",
        notes: notes || undefined,
      }).unwrap();
      actionFeedback.success(`Assigned ${res?.count ?? selectedItemIds.length} production item(s).`);
      setAssignModalOpen(false);
      setSelectedItemIds([]);
      setNotes("");
      refetch();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to create assignments.");
    }
  };

  const assignmentColumns: ColumnDef<GclProductionAssignment>[] = [
    {
      id: "item",
      header: "Production Item",
      accessorFn: (row) => row.productionItem?.name || "",
      cell: ({ row }) => (
        <div>
          <p className="font-medium text-foreground text-xs">{row.original.productionItem?.name}</p>
          <p className="text-[11px] font-mono text-muted-foreground">{row.original.productionItem?.code}</p>
        </div>
      ),
    },
    {
      id: "facility",
      header: "Facility",
      accessorFn: (row) => row.facility?.name || "All Facilities",
      cell: ({ row }) => <span className="text-xs">{row.original.facility?.name || "All Facilities"}</span>,
    },
    {
      id: "frequency",
      header: "Frequency",
      accessorFn: (row) => row.reportingFrequency?.name || "",
      cell: ({ row }) => (
        <div className="space-y-0.5">
          <Badge variant="outline" className="text-[11px]">
            {row.original.reportingFrequency?.name || "—"}
          </Badge>
          <p className="text-[10px] text-muted-foreground">
            {String(row.original.operational_day_start_hour ?? 8).padStart(2, "0")}:00 &middot;{" "}
            {row.original.operational_timezone || "Africa/Addis_Ababa"}
          </p>
        </div>
      ),
    },
    {
      id: "unit",
      header: "Unit",
      accessorFn: (row) => row.defaultUnit?.symbol || row.productionItem?.primaryUnit?.symbol || "",
      cell: ({ row }) => (
        <span className="font-mono text-xs">
          {row.original.defaultUnit?.symbol || row.original.productionItem?.primaryUnit?.symbol || "—"}
        </span>
      ),
    },
    {
      id: "window",
      header: "Current Window",
      accessorFn: (row) => row.window_state?.window_status || "",
      cell: ({ row }) => {
        const ws = row.original.window_state;
        if (!ws) return "—";
        return (
          <div className="flex items-center gap-1.5">
            <Badge variant={ws.is_open ? "default" : "secondary"} className="text-[11px] capitalize">
              {ws.window_status}
            </Badge>
            <span className="text-[11px] text-muted-foreground">{ws.period_label}</span>
          </div>
        );
      },
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => (
        <div className="inline-flex items-center gap-1">
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-[11px] gap-1"
            onClick={() => {
              const a = row.original;
              setEditTarget(a);
              setEditFacilityId(a.facility_id || "");
              setEditFrequencyId(a.reporting_frequency_id || "");
              setEditOpHour(String(a.operational_day_start_hour ?? 8));
              setEditOpTimezone(a.operational_timezone || "Africa/Addis_Ababa");
              setEditNotes(a.notes || "");
              setEditIsActive(a.is_active !== false);
            }}
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-[11px] gap-1"
            onClick={() => {
              handleCancelWindowAction();
              setWindowModalAssignment(row.original);
            }}
          >
            <CalendarClock className="h-3.5 w-3.5" />
            Windows / Lock
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0 text-destructive"
            onClick={async () => {
              if (await actionFeedback.confirm("Remove this assignment?", { destructive: true })) {
                await deleteAssignment(row.original.assignment_id).unwrap();
                actionFeedback.success("Assignment removed.");
                refetch();
              }
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
    },
  ];

  const windowColumns: ColumnDef<any>[] = [
    {
      accessorKey: "period_label",
      header: "Period",
      cell: ({ row }) => <span className="font-medium text-xs">{row.original.period_label}</span>,
    },
    {
      id: "default_window",
      header: "Default Window",
      cell: ({ row }) => (
        <span className="font-mono text-[11px] text-muted-foreground">
          {row.original.window_open_date} → {row.original.window_close_date}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) =>
        row.original.is_open ? (
          <Badge className="text-[11px] gap-1 bg-emerald-600">
            <CheckCircle2 className="h-3 w-3" /> Open
          </Badge>
        ) : (
          <Badge variant="secondary" className="text-[11px] gap-1">
            <Lock className="h-3 w-3" /> Locked
          </Badge>
        ),
    },
    {
      id: "actions",
      header: "Action",
      cell: ({ row }) => {
        const w = row.original;
        return w.is_open ? (
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-[11px] gap-1"
            onClick={async () => {
              if (!windowModalAssignment) return;
              await lockWindow({
                assignmentId: windowModalAssignment.assignment_id,
                period_start_date: w.period_start_date,
              }).unwrap();
              actionFeedback.success("Period window locked.");
              refetchWindows();
              refetch();
            }}
          >
            <Lock className="h-3 w-3" /> Lock
          </Button>
        ) : (
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-[11px] gap-1"
            onClick={() => {
              setOpenPeriodTarget(w);
              const d = new Date();
              d.setDate(d.getDate() + 3);
              setOpenUntil(d.toISOString().slice(0, 10));
              setOpenReason("Back-reporting window opened by administrator");
            }}
          >
            <Unlock className="h-3 w-3" /> Open Window
          </Button>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-card border border-border rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" asChild className="h-7 px-2 text-xs">
              <Link href="/admin/gcl-operations/reporting-plans">
                <ArrowLeft className="h-3.5 w-3.5 mr-1" />
                Reporting Plans
              </Link>
            </Button>
            <span className="text-muted-foreground">/</span>
            <h1 className="text-xl font-bold">{plan?.title || "GCL Reporting Plan"}</h1>
            {plan?.status && (
              <Badge variant={plan.status === "initiated" ? "default" : "secondary"} className="capitalize text-xs">
                {plan.status}
              </Badge>
            )}
          </div>
          {plan && (
            <p className="text-xs text-muted-foreground">
              Range: <span className="font-mono">{plan.start_date} → {plan.extended_until || plan.end_date}</span> ({plan.calendar_system})
            </p>
          )}
        </div>

        <Button
          size="sm"
          className="gap-1.5 text-xs"
          onClick={() => {
            setSelectedProducerId(producers[0]?.producer_id || "");
            setSelectedFacilityId("");
            const dailyFreq = (frequencies as any[]).find((f) => String(f.code).toLowerCase() === "daily");
            setSelectedFrequencyId(dailyFreq?.frequency_id || (frequencies as any[])[0]?.frequency_id || "");
            setSelectedItemIds([]);
            setOpHour("8");
            setOpTimezone("Africa/Addis_Ababa");
            setAssignModalOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          Assign Production Items
        </Button>
      </div>

      {/* Collapsible Producer Groups using DataTable (defaultPageSize = 10) */}
      {isLoading ? (
        <div className="text-sm text-muted-foreground p-6">Loading assignments...</div>
      ) : groupedByProducer.length === 0 ? (
        <div className="bg-card border border-dashed rounded-xl p-10 text-center text-sm text-muted-foreground">
          No production items assigned to any GCL producer under this plan yet.
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByProducer.map(([producerId, group]) => {
            const isCollapsed = Boolean(collapsed[producerId]);
            return (
              <div key={producerId} className="bg-card border border-border rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setCollapsed((p) => ({ ...p, [producerId]: !p[producerId] }))}
                  className="w-full px-4 py-3 bg-muted/40 border-b flex items-center justify-between text-left hover:bg-muted/60 transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    <Building2 className="h-4 w-4 text-primary" />
                    <span className="font-semibold text-sm">{group.producerName}</span>
                    {group.producerCode && (
                      <Badge variant="outline" className="text-[11px] font-mono">{group.producerCode}</Badge>
                    )}
                    <Badge variant="secondary" className="text-[11px]">{group.rows.length} items</Badge>
                  </div>
                </button>

                {!isCollapsed && (
                  <div className="p-3">
                    <DataTable
                      columns={assignmentColumns}
                      data={group.rows}
                      defaultPageSize={10}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Assign Production Items Modal */}
      <Dialog open={assignModalOpen} onOpenChange={setAssignModalOpen}>
        <DialogContent className="sm:max-w-[680px] max-h-[88vh] overflow-y-auto">
          <form onSubmit={handleAssignSubmit} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Assign Production Items to GCL Producer</DialogTitle>
            </DialogHeader>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">GCL Producer *</Label>
                <select
                  value={selectedProducerId}
                  onChange={(e) => {
                    setSelectedProducerId(e.target.value);
                    setSelectedFacilityId("");
                  }}
                  required
                  className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  <option value="">Select GCL Producer...</option>
                  {producers.map((p) => (
                    <option key={p.producer_id} value={p.producer_id}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Facility (Optional)</Label>
                <select
                  value={selectedFacilityId}
                  onChange={(e) => setSelectedFacilityId(e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  <option value="">All / Producer-wide</option>
                  {producerFacilities.map((f) => (
                    <option key={f.facility_id} value={f.facility_id}>{f.name} ({f.code})</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Reporting Frequency *</Label>
                <select
                  value={selectedFrequencyId}
                  onChange={(e) => setSelectedFrequencyId(e.target.value)}
                  required
                  className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  <option value="">Select Frequency...</option>
                  {(frequencies as any[]).map((f) => (
                    <option key={f.frequency_id} value={f.frequency_id}>{f.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Operational Day Start Time (Default 08:00)</Label>
                <select
                  value={opHour}
                  onChange={(e) => setOpHour(e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  {HOUR_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1 md:col-span-2">
                <Label className="text-xs flex items-center gap-1.5">
                  <Globe className="h-3.5 w-3.5 text-muted-foreground" />
                  Operational Timezone (Ethiopian, African &amp; International)
                </Label>
                <select
                  value={opTimezone}
                  onChange={(e) => setOpTimezone(e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  {timezoneOptions.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz === "Africa/Addis_Ababa" ? `${tz} (Ethiopian / EAT, Default)` : tz}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold">Production Items ({selectedItemIds.length} selected)</Label>
                <Button type="button" variant="outline" size="sm" className="h-7 text-[11px]" onClick={selectAllItems}>
                  {selectedItemIds.length === items.length ? "Deselect All" : "Select All ToR Items"}
                </Button>
              </div>
              <div className="border rounded-lg max-h-56 overflow-y-auto divide-y">
                {items.map((item) => {
                  const checked = selectedItemIds.includes(item.item_id);
                  return (
                    <label
                      key={item.item_id}
                      className="flex items-center justify-between px-3 py-2 text-xs hover:bg-muted/30 cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleItemSelection(item.item_id)}
                        />
                        <div>
                          <span className="font-medium">{item.name}</span>
                          <span className="ml-2 text-[11px] font-mono text-muted-foreground">{item.code}</span>
                        </div>
                      </div>
                      <Badge variant="outline" className="text-[10px]">
                        {item.primaryUnit?.symbol || "—"}
                      </Badge>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Notes</Label>
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className="text-xs" />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setAssignModalOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={isAssigning}>Assign Items</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Assignment Modal */}
      <Dialog open={Boolean(editTarget)} onOpenChange={(o) => !o && setEditTarget(null)}>
        <DialogContent className="sm:max-w-[540px]">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!editTarget) return;
              try {
                await updateAssignment({
                  assignmentId: editTarget.assignment_id,
                  data: {
                    facility_id: editFacilityId || null,
                    reporting_frequency_id: editFrequencyId,
                    operational_day_start_hour: Number(editOpHour || 8),
                    operational_timezone: editOpTimezone || "Africa/Addis_Ababa",
                    notes: editNotes || undefined,
                    is_active: editIsActive,
                  },
                }).unwrap();
                actionFeedback.success("Assignment updated successfully.");
                setEditTarget(null);
                refetch();
              } catch (err: any) {
                actionFeedback.error(err?.data?.message || "Failed to update assignment.");
              }
            }}
            className="space-y-4"
          >
            <DialogHeader>
              <DialogTitle>
                Edit Assignment &mdash; {editTarget?.productionItem?.name}
              </DialogTitle>
            </DialogHeader>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <Label className="text-xs">Facility (Optional)</Label>
                <select
                  value={editFacilityId}
                  onChange={(e) => setEditFacilityId(e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  <option value="">All / Producer-wide</option>
                  {editProducerFacilities.map((f) => (
                    <option key={f.facility_id} value={f.facility_id}>
                      {f.name} ({f.code})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Reporting Frequency *</Label>
                <select
                  value={editFrequencyId}
                  onChange={(e) => setEditFrequencyId(e.target.value)}
                  required
                  className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  {(frequencies as any[]).map((f) => (
                    <option key={f.frequency_id} value={f.frequency_id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Operational Day Start Hour</Label>
                <select
                  value={editOpHour}
                  onChange={(e) => setEditOpHour(e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  {HOUR_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Status</Label>
                <select
                  value={editIsActive ? "active" : "inactive"}
                  onChange={(e) => setEditIsActive(e.target.value === "active")}
                  className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
              <div className="space-y-1 md:col-span-2">
                <Label className="text-xs">Operational Timezone</Label>
                <select
                  value={editOpTimezone}
                  onChange={(e) => setEditOpTimezone(e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  {timezoneOptions.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz === "Africa/Addis_Ababa" ? `${tz} (Ethiopian / EAT, Default)` : tz}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1 md:col-span-2">
                <Label className="text-xs">Notes</Label>
                <Textarea
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  rows={2}
                  className="text-xs"
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setEditTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={isUpdatingAssignment}>
                {isUpdatingAssignment ? "Saving..." : "Save Changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Windows / Lock Modal (National KPI Style + Inline Smooth Open on Demand) */}
      <Dialog
        open={Boolean(windowModalAssignment)}
        onOpenChange={(o) => {
          if (!o) {
            handleCancelWindowAction();
            setWindowModalAssignment(null);
          }
        }}
      >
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
                  The current period always stays open per the configured reporting window. Past and future periods are locked until opened on demand for 5, 10, 15, 30, or custom days.
                </p>
              </div>
            </div>
          </DialogHeader>

          {windowModalAssignment && (
            <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-slate-500 font-medium">GCL Producer: </span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {windowModalAssignment.gclProducer?.name || "GCL Producer"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 font-medium">Reporting Cycle: </span>
                  <span className="font-semibold capitalize text-slate-900 dark:text-slate-100">
                    {windowModalAssignment.reportingFrequency?.name || "Daily"}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-slate-500 font-medium">Production Item: </span>
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  {windowModalAssignment.productionItem?.name}
                </span>
                {windowModalAssignment.facility?.name && (
                  <Badge variant="outline" className="text-[10px]">
                    {windowModalAssignment.facility.name}
                  </Badge>
                )}
              </div>
              {plan && (
                <div className="text-slate-500 flex items-center gap-1 font-mono text-[11px]">
                  <Calendar className="h-3.5 w-3.5" />
                  <span>
                    Plan Range: {plan.start_date} to {plan.extended_until || plan.end_date} ({windowRows.length} Periods)
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="space-y-3 mt-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Assigned Periods &amp; Window Locking Status ({windowRows.length} Periods)
              </h4>
              <span className="text-[11px] text-slate-400 font-mono">
                Today: {formatDate(new Date())}
              </span>
            </div>

            {windowsLoading ? (
              <div className="p-6 text-center text-xs text-muted-foreground">
                Loading reporting periods...
              </div>
            ) : (
              <div className="space-y-2">
                {windowRows.map((w: any) => {
                  const isCurrent = Boolean(w.is_current_period);
                  const manualOpening = w.manual_opening;
                  const isOpen = Boolean(w.is_open || isCurrent);
                  const isInlineActive =
                    openPeriodTarget?.period_key === w.period_key && Boolean(windowTargetAction);

                  let badgeText = "Locked";
                  let badgeColor = "bg-amber-100 text-amber-800 border-amber-300";
                  if (manualOpening) {
                    badgeText = `Open on Demand (until ${manualOpening.open_until})`;
                    badgeColor =
                      "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300";
                  } else if (isCurrent || w.window_status === "open") {
                    badgeText = "Active Window (Open)";
                    badgeColor =
                      "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300";
                  } else if (w.window_status === "grace") {
                    badgeText = "Grace Period (Open)";
                    badgeColor =
                      "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 border-amber-300";
                  } else if (w.window_status === "upcoming") {
                    badgeText = "Future Period (Locked)";
                    badgeColor =
                      "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-300";
                  } else {
                    badgeText = "Past Period (Closed)";
                    badgeColor =
                      "bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 border-amber-300";
                  }

                  return (
                    <div key={w.period_key}>
                      {/* Smooth Inline Open on Demand / Lock Form directly above clicked period */}
                      <div
                        className={`grid transition-all duration-300 ease-in-out ${
                          isInlineActive
                            ? "grid-rows-[1fr] opacity-100 mb-2"
                            : "grid-rows-[0fr] opacity-0 pointer-events-none"
                        }`}
                      >
                        <div className="overflow-hidden">
                          {isInlineActive && windowTargetAction && (
                            <div className="p-4 bg-amber-50/70 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl space-y-3 text-xs">
                              <div className="flex items-center justify-between flex-wrap gap-2">
                                <div className="flex items-center gap-2">
                                  {windowTargetAction === "unlock" ? (
                                    <>
                                      <Unlock className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                      <span className="font-bold text-sm text-emerald-900 dark:text-emerald-200">
                                        Open {w.period_label} on Demand
                                      </span>
                                    </>
                                  ) : (
                                    <>
                                      <Lock className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                                      <span className="font-bold text-sm text-rose-900 dark:text-rose-200">
                                        Lock On-Demand Window for {w.period_label}
                                      </span>
                                    </>
                                  )}
                                </div>
                                <Badge variant="outline" className="font-mono text-[11px]">
                                  {w.period_start_date} ~ {w.period_end_date}
                                </Badge>
                              </div>

                              <p className="text-slate-600 dark:text-slate-300">
                                {windowTargetAction === "unlock"
                                  ? `Specify how long to keep ${w.period_label} open for ${windowModalAssignment?.gclProducer?.name || "this producer"}. It will automatically lock itself once the duration expires.`
                                  : `Revoking this on-demand opening returns ${w.period_label} to its scheduled window state.`}
                              </p>

                              {windowTargetAction === "unlock" && (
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
                                      <Label htmlFor={`gcl-unlock-until-${w.period_key}`} className="text-[11px] text-slate-500 block mb-1">
                                        Open Until Date (Inclusive):
                                      </Label>
                                      <Input
                                        id={`gcl-unlock-until-${w.period_key}`}
                                        type="date"
                                        value={openUntil}
                                        onChange={(e) => {
                                          setSelectedDurationDays(null);
                                          setOpenUntil(e.target.value);
                                        }}
                                        className="text-xs bg-card w-44 h-8"
                                      />
                                    </div>
                                    {openUntil && (
                                      <div className="text-[11px] text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 p-2 rounded border border-emerald-200 dark:border-emerald-800 flex-1 min-w-[200px]">
                                        ✓ Period will remain <strong>OPEN</strong> until <strong>{openUntil} 23:59</strong>, then automatically lock itself.
                                      </div>
                                    )}
                                  </div>
                                </div>
                              )}

                              <div className="space-y-1">
                                <Label htmlFor={`gcl-lock-reason-${w.period_key}`} className="text-xs font-semibold">
                                  Administrative Justification / Reason:
                                </Label>
                                <Textarea
                                  id={`gcl-lock-reason-${w.period_key}`}
                                  rows={2}
                                  value={openReason}
                                  onChange={(e) => setOpenReason(e.target.value)}
                                  placeholder="Enter justification for administrative audit trail..."
                                  className="text-xs bg-card"
                                />
                              </div>

                              <div className="flex items-center justify-end gap-2 pt-1">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={handleCancelWindowAction}
                                  disabled={isOpeningWindow || isLockingWindow}
                                  className="h-8 text-xs"
                                >
                                  Cancel
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={isOpeningWindow || isLockingWindow}
                                  onClick={async () => {
                                    if (!windowModalAssignment) return;
                                    try {
                                      if (windowTargetAction === "unlock") {
                                        if (!openUntil) {
                                          actionFeedback.error("Please select an 'Open Until' date.");
                                          return;
                                        }
                                        await openWindow({
                                          assignmentId: windowModalAssignment.assignment_id,
                                          period_start_date: w.period_start_date,
                                          period_end_date: w.period_end_date,
                                          period_label: w.period_label,
                                          open_until: openUntil,
                                          reason: openReason.trim() || "Opened on demand by administrator",
                                        }).unwrap();
                                        actionFeedback.success(`Period ${w.period_label} opened until ${openUntil}.`);
                                      } else {
                                        await lockWindow({
                                          assignmentId: windowModalAssignment.assignment_id,
                                          period_start_date: w.period_start_date,
                                        }).unwrap();
                                        actionFeedback.success(`On-demand opening locked for ${w.period_label}.`);
                                      }
                                      handleCancelWindowAction();
                                      refetchWindows();
                                      refetch();
                                    } catch (err: any) {
                                      actionFeedback.error(err?.data?.message || "Failed to update window.");
                                    }
                                  }}
                                  className={`h-8 text-xs flex items-center gap-1.5 font-semibold text-white ${
                                    windowTargetAction === "unlock"
                                      ? "bg-emerald-600 hover:bg-emerald-700"
                                      : "bg-rose-600 hover:bg-rose-700"
                                  }`}
                                >
                                  {isOpeningWindow || isLockingWindow
                                    ? "Updating..."
                                    : windowTargetAction === "unlock"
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
                          manualOpening
                            ? "bg-emerald-50/30 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800"
                            : "bg-card hover:bg-accent/10"
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                              {w.period_label}
                            </span>
                            <span className="text-slate-500 font-mono text-[11px]">
                              ({w.window_open_date} → {w.window_close_date})
                            </span>
                            <Badge className={`${badgeColor} flex items-center gap-1 font-mono text-[10px]`}>
                              {isOpen ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                              {badgeText}
                            </Badge>
                            {w.report && (
                              <Badge variant="outline" className="text-emerald-700 border-emerald-300 text-[10px] capitalize">
                                {w.report.status}
                              </Badge>
                            )}
                          </div>
                          {manualOpening?.reason && (
                            <p className="text-[11px] text-slate-600 dark:text-slate-400 italic">
                              &bull; {manualOpening.reason}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {manualOpening && !isCurrent ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                isInlineActive && windowTargetAction === "lock"
                                  ? handleCancelWindowAction()
                                  : handleOpenWindowAction(w, "lock")
                              }
                              className="h-7 text-xs border-amber-500 text-amber-700 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-950 flex items-center gap-1 font-semibold"
                            >
                              <Lock className="h-3.5 w-3.5" />
                              {isInlineActive && windowTargetAction === "lock" ? "Close Form" : "Lock Window"}
                            </Button>
                          ) : !isOpen && !isCurrent ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                isInlineActive && windowTargetAction === "unlock"
                                  ? handleCancelWindowAction()
                                  : handleOpenWindowAction(w, "unlock")
                              }
                              className="h-7 text-xs border-emerald-500 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950 flex items-center gap-1 font-semibold"
                            >
                              <Unlock className="h-3.5 w-3.5" />
                              {isInlineActive && windowTargetAction === "unlock" ? "Close Form" : "Open on Demand"}
                            </Button>
                          ) : isCurrent ? (
                            <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium px-2">
                              Current Window Active
                            </span>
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
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                handleCancelWindowAction();
                setWindowModalAssignment(null);
              }}
              className="text-xs"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

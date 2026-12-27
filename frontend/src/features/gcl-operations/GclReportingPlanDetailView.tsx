"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Plus,
  Building2,
  ChevronDown,
  ChevronRight,
  Lock,
  Unlock,
  Trash2,
  Clock,
  CheckCircle2,
  CalendarClock,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  useGetGclAssignmentsQuery,
  useCreateGclAssignmentMutation,
  useDeleteGclAssignmentMutation,
  useGetGclAssignmentWindowsQuery,
  useOpenGclAssignmentWindowMutation,
  useLockGclAssignmentWindowMutation,
} from "@/redux/api/gclApi";
import { useGetFrequenciesQuery } from "@/redux/api/productionApi";

export default function GclReportingPlanDetailView({ planId }: { planId: string }) {
  const { data: plans = [] } = useGetGclReportingPlansQuery();
  const plan = plans.find((p) => p.plan_id === planId);

  const { data: assignments = [], isLoading, refetch } = useGetGclAssignmentsQuery({ plan_id: planId });
  const { data: producers = [] } = useGetGclProducersQuery();
  const { data: items = [] } = useGetGclProductionItemsQuery({ is_active: true });
  const { data: frequencies = [] } = useGetFrequenciesQuery();

  const [createAssignment, { isLoading: isAssigning }] = useCreateGclAssignmentMutation();
  const [deleteAssignment] = useDeleteGclAssignmentMutation();
  const [openWindow, { isLoading: isOpeningWindow }] = useOpenGclAssignmentWindowMutation();
  const [lockWindow] = useLockGclAssignmentWindowMutation();

  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [selectedProducerId, setSelectedProducerId] = useState("");
  const [selectedFacilityId, setSelectedFacilityId] = useState("");
  const [selectedFrequencyId, setSelectedFrequencyId] = useState("");
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [opHour, setOpHour] = useState("8");
  const [notes, setNotes] = useState("");

  const { data: producerFacilities = [] } = useGetGclFacilitiesQuery(
    selectedProducerId ? { producerId: selectedProducerId } : undefined,
    { skip: !selectedProducerId }
  );

  // Windows / Lock Modal state
  const [windowModalAssignment, setWindowModalAssignment] = useState<GclProductionAssignment | null>(null);
  const { data: windowRows = [], refetch: refetchWindows } = useGetGclAssignmentWindowsQuery(
    windowModalAssignment?.assignment_id || "",
    { skip: !windowModalAssignment }
  );
  const [openPeriodTarget, setOpenPeriodTarget] = useState<any | null>(null);
  const [openUntil, setOpenUntil] = useState("");
  const [openReason, setOpenReason] = useState("");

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
            setAssignModalOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          Assign Production Items
        </Button>
      </div>

      {/* Collapsible Producer Groups */}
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
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-muted/20 border-b text-[11px] uppercase text-muted-foreground">
                        <tr>
                          <th className="py-2.5 px-4">Production Item</th>
                          <th className="py-2.5 px-3">Facility</th>
                          <th className="py-2.5 px-3">Frequency</th>
                          <th className="py-2.5 px-3">Unit</th>
                          <th className="py-2.5 px-3">Current Window</th>
                          <th className="py-2.5 px-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {group.rows.map((row) => {
                          const ws = row.window_state;
                          return (
                            <tr key={row.assignment_id} className="hover:bg-muted/20">
                              <td className="py-2.5 px-4">
                                <p className="font-medium text-foreground">{row.productionItem?.name}</p>
                                <p className="text-[11px] font-mono text-muted-foreground">{row.productionItem?.code}</p>
                              </td>
                              <td className="py-2.5 px-3">{row.facility?.name || "All Facilities"}</td>
                              <td className="py-2.5 px-3">
                                <Badge variant="outline" className="text-[11px]">
                                  {row.reportingFrequency?.name || "—"}
                                </Badge>
                              </td>
                              <td className="py-2.5 px-3 font-mono">
                                {row.defaultUnit?.symbol || row.productionItem?.primaryUnit?.symbol || "—"}
                              </td>
                              <td className="py-2.5 px-3">
                                {ws ? (
                                  <div className="flex items-center gap-1.5">
                                    <Badge
                                      variant={ws.is_open ? "default" : "secondary"}
                                      className="text-[11px] capitalize"
                                    >
                                      {ws.window_status}
                                    </Badge>
                                    <span className="text-[11px] text-muted-foreground">{ws.period_label}</span>
                                  </div>
                                ) : (
                                  "—"
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                <div className="inline-flex items-center gap-1">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-7 text-[11px] gap-1"
                                    onClick={() => setWindowModalAssignment(row)}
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
                                        await deleteAssignment(row.assignment_id).unwrap();
                                        actionFeedback.success("Assignment removed.");
                                        refetch();
                                      }
                                    }}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Assign Production Items Modal */}
      <Dialog open={assignModalOpen} onOpenChange={setAssignModalOpen}>
        <DialogContent className="sm:max-w-[640px] max-h-[85vh] overflow-y-auto">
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
                <Label className="text-xs">Operational Day Start Hour (0–23)</Label>
                <Input type="number" min={0} max={23} value={opHour} onChange={(e) => setOpHour(e.target.value)} className="h-9 text-xs" />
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

      {/* Windows / Lock Modal */}
      <Dialog open={Boolean(windowModalAssignment)} onOpenChange={(o) => !o && setWindowModalAssignment(null)}>
        <DialogContent className="sm:max-w-[680px] max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Reporting Windows &amp; Lock Control &mdash; {windowModalAssignment?.productionItem?.name}
            </DialogTitle>
          </DialogHeader>

          <div className="border rounded-lg overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/50 border-b text-[11px] uppercase text-muted-foreground">
                <tr>
                  <th className="py-2 px-3">Period</th>
                  <th className="py-2 px-3">Default Window</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {windowRows.map((w: any) => (
                  <tr key={w.period_key}>
                    <td className="py-2 px-3 font-medium">{w.period_label}</td>
                    <td className="py-2 px-3 font-mono text-[11px] text-muted-foreground">
                      {w.window_open_date} → {w.window_close_date}
                    </td>
                    <td className="py-2 px-3">
                      {w.is_open ? (
                        <Badge className="text-[11px] gap-1 bg-emerald-600">
                          <CheckCircle2 className="h-3 w-3" /> Open
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-[11px] gap-1">
                          <Lock className="h-3 w-3" /> Locked
                        </Badge>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right">
                      {w.is_open ? (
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
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {openPeriodTarget && (
            <div className="border rounded-lg p-3 bg-muted/30 space-y-2">
              <p className="text-xs font-semibold flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                Open Window for {openPeriodTarget.period_label}
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Open Until *</Label>
                  <Input type="date" value={openUntil} onChange={(e) => setOpenUntil(e.target.value)} className="h-8 text-xs" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Reason *</Label>
                  <Input value={openReason} onChange={(e) => setOpenReason(e.target.value)} className="h-8 text-xs" />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="ghost" size="sm" onClick={() => setOpenPeriodTarget(null)}>Cancel</Button>
                <Button
                  size="sm"
                  disabled={isOpeningWindow}
                  onClick={async () => {
                    if (!windowModalAssignment) return;
                    await openWindow({
                      assignmentId: windowModalAssignment.assignment_id,
                      period_start_date: openPeriodTarget.period_start_date,
                      period_end_date: openPeriodTarget.period_end_date,
                      period_label: openPeriodTarget.period_label,
                      open_until: openUntil,
                      reason: openReason,
                    }).unwrap();
                    actionFeedback.success("Reporting window opened.");
                    setOpenPeriodTarget(null);
                    refetchWindows();
                    refetch();
                  }}
                >
                  Confirm Open
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

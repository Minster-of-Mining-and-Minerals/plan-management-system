"use client";

import React, { useMemo, useState } from "react";
import { ColumnDef } from "@tanstack/react-table";
import { Plus, Send, CheckCircle2, RotateCcw } from "lucide-react";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { actionFeedback } from "@/components/action-feedback";
import {
  useGetGclDailyReportsQuery,
  useGetGclProducersQuery,
  useGetGclFacilitiesQuery,
  useCreateGclDailyReportMutation,
  useSubmitGclDailyReportMutation,
  useReviewGclDailyReportMutation,
  type GclDailyReport,
} from "@/redux/api/gclApi";
import type { FilterField, ActionButton } from "@/types/tableLayout";

export function GclDailyReportsView() {
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const { data: reports = [], isLoading, refetch } = useGetGclDailyReportsQuery(
    statusFilter !== "all" ? { status: statusFilter } : undefined
  );
  const { data: producers = [] } = useGetGclProducersQuery();
  const [selectedProducerId, setSelectedProducerId] = useState("");
  const { data: facilities = [] } = useGetGclFacilitiesQuery(
    selectedProducerId ? { producerId: selectedProducerId } : undefined,
    { skip: !selectedProducerId }
  );

  const [createReport, { isLoading: isCreating }] = useCreateGclDailyReportMutation();
  const [submitReport] = useSubmitGclDailyReportMutation();
  const [reviewReport, { isLoading: isReviewing }] = useReviewGclDailyReportMutation();

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [facilityId, setFacilityId] = useState("");
  const [reportDate, setReportDate] = useState(new Date().toISOString().slice(0, 10));
  const [wellheadGas, setWellheadGas] = useState("");
  const [lngProduced, setLngProduced] = useState("");
  const [condensateProduced, setCondensateProduced] = useState("");
  const [lngDispatched, setLngDispatched] = useState("");
  const [lngInventory, setLngInventory] = useState("");
  const [remarks, setRemarks] = useState("");

  const [reviewTargetId, setReviewTargetId] = useState<string | null>(null);
  const [reviewDecision, setReviewDecision] = useState<"approved" | "returned">("approved");
  const [reviewComments, setReviewComments] = useState("");

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createReport({
        gcl_producer_id: selectedProducerId,
        facility_id: facilityId || null,
        report_date: reportDate,
        wellhead_gas_m3: wellheadGas ? Number(wellheadGas) : null,
        lng_produced_ton: lngProduced ? Number(lngProduced) : null,
        condensate_produced_ton: condensateProduced ? Number(condensateProduced) : null,
        lng_delivered_tank_ton: lngDispatched ? Number(lngDispatched) : null,
        lng_inventory_closing_ton: lngInventory ? Number(lngInventory) : null,
        highlights_remarks: remarks || null,
      }).unwrap();
      actionFeedback.success("Daily production report draft created.");
      setIsCreateOpen(false);
      refetch();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to create daily report.");
    }
  };

  const handleSubmit = async (id: string) => {
    try {
      await submitReport(id).unwrap();
      actionFeedback.success("Daily report submitted for Site Project Manager review.");
      refetch();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to submit report.");
    }
  };

  const handleReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTargetId) return;
    try {
      await reviewReport({
        reportId: reviewTargetId,
        decision: reviewDecision,
        comments: reviewComments,
      }).unwrap();
      actionFeedback.success(`Report ${reviewDecision}.`);
      setReviewTargetId(null);
      setReviewComments("");
      refetch();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to review report.");
    }
  };

  const columns = useMemo<ColumnDef<GclDailyReport>[]>(() => [
    {
      accessorKey: "report_date",
      header: "Report Date",
      cell: ({ row }) => <span className="font-mono font-semibold">{row.original.report_date}</span>,
    },
    {
      id: "producer",
      header: "GCL Producer / Facility",
      cell: ({ row }) => (
        <div>
          <div className="font-medium">{row.original.gclProducer?.name || row.original.site?.name || "—"}</div>
          {row.original.facility?.name && (
            <div className="text-xs text-muted-foreground">{row.original.facility.name}</div>
          )}
        </div>
      ),
    },
    {
      accessorKey: "wellhead_gas_m3",
      header: "Wellhead Gas (m³)",
      cell: ({ row }) => <span className="font-mono">{row.original.wellhead_gas_m3 ?? "—"}</span>,
    },
    {
      accessorKey: "lng_produced_ton",
      header: "LNG (Ton)",
      cell: ({ row }) => <span className="font-mono font-semibold">{row.original.lng_produced_ton ?? "—"}</span>,
    },
    {
      accessorKey: "condensate_produced_ton",
      header: "Condensate (Ton)",
      cell: ({ row }) => <span className="font-mono">{row.original.condensate_produced_ton ?? "—"}</span>,
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => {
        const s = row.original.status;
        return (
          <Badge
            variant={s === "approved" ? "default" : s === "returned" ? "destructive" : "secondary"}
            className="capitalize text-[11px]"
          >
            {s}
          </Badge>
        );
      },
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => {
        const r = row.original;
        return (
          <div className="flex items-center gap-1.5">
            {(r.status === "draft" || r.status === "returned") && (
              <Button size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={() => handleSubmit(r.report_id)}>
                <Send className="h-3 w-3" />
                Submit
              </Button>
            )}
            {r.status === "submitted" && (
              <>
                <Button
                  size="sm"
                  className="h-7 text-xs gap-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                  onClick={() => {
                    setReviewTargetId(r.report_id);
                    setReviewDecision("approved");
                  }}
                >
                  <CheckCircle2 className="h-3 w-3" />
                  Approve
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  className="h-7 text-xs gap-1"
                  onClick={() => {
                    setReviewTargetId(r.report_id);
                    setReviewDecision("returned");
                  }}
                >
                  <RotateCcw className="h-3 w-3" />
                  Return
                </Button>
              </>
            )}
          </div>
        );
      },
    },
  ], []);

  const filterFields = useMemo<FilterField[]>(() => [
    {
      key: "status",
      label: "Status",
      type: "select",
      options: [
        { label: "All Statuses", value: "all" },
        { label: "Draft", value: "draft" },
        { label: "Submitted", value: "submitted" },
        { label: "Approved", value: "approved" },
        { label: "Returned", value: "returned" },
      ],
      value: statusFilter,
      onChange: (val) => setStatusFilter(String(val || "all")),
    },
  ], [statusFilter]);

  const actionButtons = useMemo<ActionButton[]>(() => [
    {
      label: "New Daily Report",
      icon: <Plus className="h-4 w-4" />,
      variant: "default",
      onClick: () => setIsCreateOpen(true),
    },
  ], []);

  return (
    <div className="space-y-6">
      <TableLayout
        title="GCL Daily Production Reports"
        description="08:00–08:00 operational day reporting, submission, and Site Project Manager approval."
        filters={filterFields}
        actions={actionButtons}
      >
        <DataTable columns={columns} data={reports} isLoading={isLoading} />
      </TableLayout>

      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="sm:max-w-[550px] max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>New GCL 24-Hour Daily Report (08:00&ndash;08:00)</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">GCL Producer *</Label>
                <select
                  value={selectedProducerId}
                  onChange={(e) => {
                    setSelectedProducerId(e.target.value);
                    setFacilityId("");
                  }}
                  required
                  className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  <option value="">Select Producer...</option>
                  {producers.map((p) => (
                    <option key={p.producer_id} value={p.producer_id}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Facility</Label>
                <select
                  value={facilityId}
                  onChange={(e) => setFacilityId(e.target.value)}
                  disabled={!selectedProducerId}
                  className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  <option value="">All / Producer Level</option>
                  {facilities.map((f) => (
                    <option key={f.facility_id} value={f.facility_id}>{f.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Operational Report Date *</Label>
                <Input type="date" value={reportDate} onChange={(e) => setReportDate(e.target.value)} required className="h-9 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Wellhead Gas (m³)</Label>
                <Input type="number" step="any" value={wellheadGas} onChange={(e) => setWellheadGas(e.target.value)} className="h-9 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">LNG Produced (Ton)</Label>
                <Input type="number" step="any" value={lngProduced} onChange={(e) => setLngProduced(e.target.value)} className="h-9 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Condensate Produced (Ton)</Label>
                <Input type="number" step="any" value={condensateProduced} onChange={(e) => setCondensateProduced(e.target.value)} className="h-9 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">LNG Dispatched (Ton)</Label>
                <Input type="number" step="any" value={lngDispatched} onChange={(e) => setLngDispatched(e.target.value)} className="h-9 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">LNG Closing Inventory (Ton)</Label>
                <Input type="number" step="any" value={lngInventory} onChange={(e) => setLngInventory(e.target.value)} className="h-9 text-xs" />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Highlights &amp; Operational Remarks</Label>
              <Textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} rows={3} className="text-xs" />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setIsCreateOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={isCreating}>Save Draft</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!reviewTargetId} onOpenChange={(o) => !o && setReviewTargetId(null)}>
        <DialogContent className="sm:max-w-[460px] max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{reviewDecision === "approved" ? "Approve Daily Report" : "Return Daily Report for Correction"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleReview} className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">
                Comments {reviewDecision === "returned" ? "*" : "(Optional)"}
              </Label>
              <Textarea
                value={reviewComments}
                onChange={(e) => setReviewComments(e.target.value)}
                required={reviewDecision === "returned"}
                rows={3}
                className="text-xs"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setReviewTargetId(null)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={isReviewing}>
                Confirm {reviewDecision === "approved" ? "Approval" : "Return"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

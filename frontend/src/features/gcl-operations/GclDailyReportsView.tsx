"use client";

import React, { useState } from "react";
import { ClipboardCheck, Plus, Send, CheckCircle2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { actionFeedback } from "@/components/action-feedback";
import Loading01 from "@/features/template/component/Loading/Loading01";
import {
  useGetGclDailyReportsQuery,
  useGetGclSitesQuery,
  useCreateGclDailyReportMutation,
  useSubmitGclDailyReportMutation,
  useReviewGclDailyReportMutation,
} from "@/redux/api/gclApi";

export function GclDailyReportsView() {
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const { data: reports = [], isLoading, refetch } = useGetGclDailyReportsQuery(
    statusFilter !== "all" ? { status: statusFilter } : undefined
  );
  const { data: sites = [] } = useGetGclSitesQuery();

  const [createReport, { isLoading: isCreating }] = useCreateGclDailyReportMutation();
  const [submitReport] = useSubmitGclDailyReportMutation();
  const [reviewReport, { isLoading: isReviewing }] = useReviewGclDailyReportMutation();

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [siteId, setSiteId] = useState("");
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
        site_id: siteId,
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

  if (isLoading) return <Loading01 />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">GCL Daily Production Reports</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            08:00&ndash;08:00 operational day reporting, submission, and Site Project Manager approval.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs"
          >
            <option value="all">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="submitted">Submitted</option>
            <option value="approved">Approved</option>
            <option value="returned">Returned</option>
          </select>
          <Button size="sm" onClick={() => setIsCreateOpen(true)} className="gap-1.5 text-xs">
            <Plus className="h-4 w-4" />
            New Daily Report
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-teal-600" />
            Daily Reports ({reports.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/50 border-b text-[11px] uppercase text-muted-foreground">
                <tr>
                  <th className="py-3 px-4">Report Date</th>
                  <th className="py-3 px-3">Site / Facility</th>
                  <th className="py-3 px-3 text-right">Wellhead Gas (m³)</th>
                  <th className="py-3 px-3 text-right">LNG (Ton)</th>
                  <th className="py-3 px-3 text-right">Condensate (Ton)</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {reports.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-muted-foreground">
                      No daily reports found.
                    </td>
                  </tr>
                ) : (
                  reports.map((r) => (
                    <tr key={r.report_id} className="hover:bg-muted/20">
                      <td className="py-3 px-4 font-mono font-semibold">{r.report_date}</td>
                      <td className="py-3 px-3">
                        <div className="font-medium">{r.site?.name || "—"}</div>
                        {r.facility?.name && <div className="text-[11px] text-muted-foreground">{r.facility.name}</div>}
                      </td>
                      <td className="py-3 px-3 text-right font-mono">{r.wellhead_gas_m3 ?? "—"}</td>
                      <td className="py-3 px-3 text-right font-mono">{r.lng_produced_ton ?? "—"}</td>
                      <td className="py-3 px-3 text-right font-mono">{r.condensate_produced_ton ?? "—"}</td>
                      <td className="py-3 px-3">
                        <Badge
                          variant={r.status === "approved" ? "default" : r.status === "returned" ? "destructive" : "secondary"}
                          className="capitalize text-[10px]"
                        >
                          {r.status}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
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
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>New GCL 24-Hour Daily Report (08:00&ndash;08:00)</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Site *</Label>
                <select
                  value={siteId}
                  onChange={(e) => setSiteId(e.target.value)}
                  required
                  className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  <option value="">Select Site...</option>
                  {sites.map((s) => (
                    <option key={s.site_id} value={s.site_id}>{s.name}</option>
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
        <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto">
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

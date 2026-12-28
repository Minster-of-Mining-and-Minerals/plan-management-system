"use client";

import { useState } from "react";
import { ColumnDef } from "@tanstack/react-table";
import {
  CheckCircle2,
  RotateCcw,
  Unlock,
  AlertTriangle,
  Eye,
  Paperclip,
  User as UserIcon,
} from "lucide-react";
import {
  AttachmentPreviewModal,
  type PreviewableAttachment,
} from "@/components/common/AttachmentPreviewModal";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  useGetGclAssignmentReportsQuery,
  useGetGclProducersQuery,
  useGetGclProductionItemsQuery,
  useReviewGclAssignmentReportMutation,
  useUnlockGclAssignmentReportMutation,
} from "@/redux/api/gclApi";
import type { FilterField } from "@/types/tableLayout";

export default function GclAssignmentReportsReviewView() {
  const [statusFilter, setStatusFilter] = useState("");
  const [producerFilter, setProducerFilter] = useState("");
  const [itemFilter, setItemFilter] = useState("");

  const { data: producers = [] } = useGetGclProducersQuery();
  const { data: productionItems = [] } = useGetGclProductionItemsQuery();

  const { data: reports = [], isLoading, refetch } = useGetGclAssignmentReportsQuery({
    ...(statusFilter ? { status: statusFilter } : {}),
    ...(producerFilter ? { gcl_producer_id: producerFilter } : {}),
    ...(itemFilter ? { production_item_id: itemFilter } : {}),
  });

  const [reviewReport, { isLoading: isReviewing }] = useReviewGclAssignmentReportMutation();
  const [unlockReport] = useUnlockGclAssignmentReportMutation();

  const [returnTarget, setReturnTarget] = useState<any | null>(null);
  const [returnComment, setReturnComment] = useState("");
  const [detailTarget, setDetailTarget] = useState<any | null>(null);
  const [detailActionMode, setDetailActionMode] = useState<"view" | "approve" | "return" | "unlock">("view");
  const [actionReason, setActionReason] = useState("");
  const [previewFile, setPreviewFile] = useState<PreviewableAttachment | null>(null);

  const columns: ColumnDef<any>[] = [
    {
      id: "producer",
      header: "GCL Producer / Facility",
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-xs">{row.original.gclProducer?.name || "—"}</p>
          <p className="text-[11px] text-muted-foreground">{row.original.facility?.name || "All Facilities"}</p>
        </div>
      ),
    },
    {
      id: "metric",
      header: "Production Item",
      cell: ({ row }) => {
        const obs = row.original.observations?.[0];
        return (
          <div>
            <p className="font-medium text-xs">{obs?.productionItem?.name || "—"}</p>
            <p className="text-[11px] font-mono text-muted-foreground">{obs?.productionItem?.code}</p>
          </div>
        );
      },
    },
    {
      id: "period",
      header: "Period / Frequency",
      cell: ({ row }) => (
        <div className="text-xs">
          <p className="font-mono">{row.original.period_key || row.original.report_date}</p>
          <Badge variant="outline" className="text-[10px]">
            {row.original.reportingFrequency?.name || "Daily"}
          </Badge>
        </div>
      ),
    },
    {
      id: "value",
      header: "Reported Value",
      cell: ({ row }) => {
        const obs = row.original.observations?.[0];
        if (!obs) return "—";
        return (
          <div className="space-y-0.5 text-xs">
            {obs.data_state === "numeric" ? (
              <span className="font-mono font-semibold">
                {obs.value_numeric} {obs.sourceUnit?.symbol || ""}
              </span>
            ) : (
              <Badge variant="secondary" className="text-[10px] uppercase">
                {obs.data_state}
              </Badge>
            )}
            {obs.exception_flag && (
              <div className="flex items-center gap-1 text-amber-600 text-[10px]">
                <AlertTriangle className="h-3 w-3" /> Exception
              </div>
            )}
          </div>
        );
      },
    },
    {
      id: "reporter",
      header: "Reporter",
      cell: ({ row }) => {
        const sub = row.original.submitter;
        if (!sub && !row.original.source_sender) return <span className="text-xs text-muted-foreground">—</span>;
        return (
          <div className="text-xs">
            <p className="font-medium text-foreground">{sub?.full_name || row.original.source_sender}</p>
            {sub?.email && <p className="text-[11px] text-muted-foreground">{sub.email}</p>}
          </div>
        );
      },
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => {
        const st = row.original.status;
        return (
          <Badge
            variant={st === "approved" ? "default" : st === "returned" ? "destructive" : "secondary"}
            className="capitalize text-xs"
          >
            {st}
          </Badge>
        );
      },
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => {
        const r = row.original;
        const attCount = Array.isArray(r.attachments_json) ? r.attachments_json.length : r.source_file_path ? 1 : 0;
        return (
          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs gap-1"
              onClick={() => {
                setDetailTarget(r);
                setDetailActionMode("view");
                setActionReason("");
              }}
            >
              <Eye className="h-3.5 w-3.5" />
              Detail
              {attCount > 0 && (
                <Badge variant="secondary" className="ml-0.5 px-1 py-0 text-[10px]">
                  {attCount}
                </Badge>
              )}
            </Button>
            {r.status === "submitted" && (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs text-emerald-600 gap-1"
                  disabled={isReviewing}
                  onClick={() => {
                    setDetailTarget(r);
                    setDetailActionMode("approve");
                    setActionReason("");
                  }}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs text-destructive gap-1"
                  onClick={() => {
                    setDetailTarget(r);
                    setDetailActionMode("return");
                    setActionReason("");
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reject / Return
                </Button>
              </>
            )}
            {r.locked_at && (
              <Button
                size="sm"
                variant="outline"
                className="h-7 px-2 text-xs gap-1"
                onClick={() => {
                  setDetailTarget(r);
                  setDetailActionMode("unlock");
                  setActionReason("Reopened by administrator for revision");
                }}
              >
                <Unlock className="h-3 w-3" /> Reopen
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  const filters: FilterField[] = [
    {
      key: "gcl_producer_id",
      label: "Company (GCL Producer)",
      type: "select",
      placeholder: "All producers",
      value: producerFilter,
      onChange: setProducerFilter,
      options: producers.map((p) => ({
        label: p.name,
        value: p.producer_id,
      })),
    },
    {
      key: "production_item_id",
      label: "Production Item",
      type: "select",
      placeholder: "All production items",
      value: itemFilter,
      onChange: setItemFilter,
      options: productionItems.map((it) => ({
        label: `${it.name} (${it.code})`,
        value: it.item_id,
      })),
    },
    {
      key: "status",
      label: "Status",
      type: "select",
      placeholder: "All statuses",
      value: statusFilter,
      onChange: setStatusFilter,
      options: [
        { label: "Submitted", value: "submitted" },
        { label: "Approved", value: "approved" },
        { label: "Returned", value: "returned" },
        { label: "Draft", value: "draft" },
      ],
    },
  ];

  return (
    <>
      <TableLayout
        title="GCL Assignment Reports Review"
        description="Approve, return with comments, or unlock frequency-based GCL production submissions."
        filters={filters}
        filterColumnsPerRow={3}
      >
        <DataTable columns={columns} data={reports} isLoading={isLoading} />
      </TableLayout>

      {/* Report Detail Modal */}
      <Dialog open={Boolean(detailTarget)} onOpenChange={(o) => !o && setDetailTarget(null)}>
        <DialogContent className="sm:max-w-[640px] max-h-[88vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Report Detail &mdash; {detailTarget?.observations?.[0]?.productionItem?.name || "Production Report"}
            </DialogTitle>
          </DialogHeader>

          {detailTarget && (() => {
            const obs = detailTarget.observations?.[0];
            const atts: any[] = Array.isArray(detailTarget.attachments_json) && detailTarget.attachments_json.length > 0
              ? detailTarget.attachments_json
              : detailTarget.source_file_path
              ? [
                  {
                    file_name: detailTarget.source_file_name || "Attachment",
                    file_path: detailTarget.source_file_path,
                    label: "Evidence",
                    description: "",
                  },
                ]
              : [];
            return (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3 rounded-lg border bg-muted/30 p-3">
                  <div>
                    <p className="text-muted-foreground">GCL Producer</p>
                    <p className="font-semibold">{detailTarget.gclProducer?.name || "—"}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Facility</p>
                    <p className="font-semibold">{detailTarget.facility?.name || "All Facilities"}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Period / Frequency</p>
                    <p className="font-mono font-semibold">
                      {detailTarget.period_key || detailTarget.report_date} ({detailTarget.reportingFrequency?.name || "Daily"})
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Status</p>
                    <Badge
                      variant={
                        detailTarget.status === "approved"
                          ? "default"
                          : detailTarget.status === "returned"
                          ? "destructive"
                          : "secondary"
                      }
                      className="capitalize text-[11px] mt-0.5"
                    >
                      {detailTarget.status}
                    </Badge>
                  </div>
                </div>

                {/* Reporter Card */}
                <div className="rounded-lg border p-3 flex items-center gap-2.5 bg-card">
                  <UserIcon className="h-4 w-4 text-primary shrink-0" />
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                      Reported By
                    </p>
                    <p className="font-medium text-foreground">
                      {detailTarget.submitter?.full_name || detailTarget.source_sender || "—"}
                      {detailTarget.submitter?.email && (
                        <span className="ml-1.5 text-muted-foreground">({detailTarget.submitter.email})</span>
                      )}
                    </p>
                  </div>
                </div>

                {/* Value & Remarks */}
                <div className="rounded-lg border p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Reported Value</span>
                    <span className="font-mono font-bold text-sm">
                      {obs?.data_state === "numeric"
                        ? `${obs.value_numeric} ${obs.sourceUnit?.symbol || ""}`
                        : String(obs?.data_state || "—").toUpperCase()}
                    </span>
                  </div>
                  {obs?.entry_method === "meter_register" && (
                    <div className="text-[11px] text-muted-foreground flex justify-between">
                      <span>Meter Readings (Open → Close)</span>
                      <span className="font-mono">
                        {obs.opening_reading} &rarr; {obs.closing_reading}
                      </span>
                    </div>
                  )}
                  {detailTarget.highlights_remarks && (
                    <div className="pt-1 border-t">
                      <p className="text-muted-foreground mb-0.5">Highlights / Remarks</p>
                      <p className="text-foreground whitespace-pre-wrap">{detailTarget.highlights_remarks}</p>
                    </div>
                  )}
                </div>

                {/* Evidence / Attachments */}
                {atts.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold flex items-center gap-1.5">
                      <Paperclip className="h-3.5 w-3.5 text-primary" />
                      Evidence / Attachments ({atts.length})
                    </p>
                    <div className="space-y-2">
                      {atts.map((att, idx) => (
                        <div
                          key={`${att.file_path}-${idx}`}
                          className="rounded-lg border p-2.5 bg-card flex items-start justify-between gap-3"
                        >
                          <div className="space-y-0.5 min-w-0">
                            <p className="font-semibold text-foreground truncate">
                              {att.label || att.file_name}
                            </p>
                            <p className="text-[11px] text-muted-foreground truncate">
                              File: {att.file_name}
                            </p>
                            {att.description && (
                              <p className="text-[11px] text-muted-foreground">
                                Relation: {att.description}
                              </p>
                            )}
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 text-[11px] gap-1 shrink-0"
                            onClick={() =>
                              setPreviewFile({
                                name: att.file_name,
                                url: att.file_path,
                                mimeType: att.mime_type || null,
                                label: att.label || att.file_name,
                                description: att.description || null,
                              })
                            }
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Preview
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          <DialogFooter className="gap-2 flex-wrap">
            {detailActionMode !== "view" && (
              <div className="w-full space-y-2 border-t pt-3">
                <Label className="text-xs font-semibold">
                  {detailActionMode === "approve"
                    ? "Approval Comment (Optional)"
                    : detailActionMode === "return"
                    ? "Rejection / Return Reason *"
                    : "Reopen Justification *"}
                </Label>
                <Textarea
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                  rows={2}
                  className="text-xs"
                  placeholder={
                    detailActionMode === "approve"
                      ? "Optional approval note..."
                      : detailActionMode === "return"
                      ? "Explain why this report is rejected / returned..."
                      : "Explain why this report is being reopened..."
                  }
                />
              </div>
            )}
            <Button variant="outline" size="sm" onClick={() => setDetailTarget(null)}>
              Close
            </Button>
            {detailActionMode === "approve" && detailTarget && (
              <Button
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                disabled={isReviewing}
                onClick={async () => {
                  await reviewReport({
                    reportId: detailTarget.report_id,
                    decision: "approved",
                    review_comments: actionReason.trim() || undefined,
                  }).unwrap();
                  actionFeedback.success("Report approved.");
                  setDetailTarget(null);
                  refetch();
                }}
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Confirm Approval
              </Button>
            )}
            {detailActionMode === "return" && detailTarget && (
              <Button
                size="sm"
                variant="destructive"
                className="gap-1"
                disabled={!actionReason.trim() || isReviewing}
                onClick={async () => {
                  await reviewReport({
                    reportId: detailTarget.report_id,
                    decision: "returned",
                    review_comments: actionReason.trim(),
                  }).unwrap();
                  actionFeedback.success("Report rejected / returned.");
                  setDetailTarget(null);
                  refetch();
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" /> Confirm Rejection
              </Button>
            )}
            {detailActionMode === "unlock" && detailTarget && (
              <Button
                size="sm"
                className="bg-amber-600 hover:bg-amber-700 text-white gap-1"
                disabled={!actionReason.trim()}
                onClick={async () => {
                  await unlockReport({
                    reportId: detailTarget.report_id,
                    reason: actionReason.trim(),
                  }).unwrap();
                  actionFeedback.success("Report reopened for revision.");
                  setDetailTarget(null);
                  refetch();
                }}
              >
                <Unlock className="h-3.5 w-3.5" /> Confirm Reopen
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AttachmentPreviewModal
        file={previewFile}
        open={Boolean(previewFile)}
        onOpenChange={(o) => !o && setPreviewFile(null)}
      />

      <Dialog open={Boolean(returnTarget)} onOpenChange={(o) => !o && setReturnTarget(null)}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Return Report for Correction</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label className="text-xs">Mandatory Return Comment *</Label>
            <Textarea
              value={returnComment}
              onChange={(e) => setReturnComment(e.target.value)}
              rows={3}
              className="text-xs"
              placeholder="Explain what needs to be corrected..."
            />
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setReturnTarget(null)}>Cancel</Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={!returnComment.trim() || isReviewing}
              onClick={async () => {
                if (!returnTarget) return;
                await reviewReport({
                  reportId: returnTarget.report_id,
                  decision: "returned",
                  review_comments: returnComment,
                }).unwrap();
                actionFeedback.success("Report returned for correction.");
                setReturnTarget(null);
                refetch();
              }}
            >
              Return Report
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

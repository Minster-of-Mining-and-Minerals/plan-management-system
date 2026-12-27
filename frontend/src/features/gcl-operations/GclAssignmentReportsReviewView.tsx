"use client";

import { useState } from "react";
import { ColumnDef } from "@tanstack/react-table";
import { CheckCircle2, RotateCcw, Unlock, AlertTriangle } from "lucide-react";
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
  useReviewGclAssignmentReportMutation,
  useUnlockGclAssignmentReportMutation,
} from "@/redux/api/gclApi";
import type { FilterField } from "@/types/tableLayout";

export default function GclAssignmentReportsReviewView() {
  const [statusFilter, setStatusFilter] = useState("");
  const { data: reports = [], isLoading, refetch } = useGetGclAssignmentReportsQuery(
    statusFilter ? { status: statusFilter } : undefined
  );

  const [reviewReport, { isLoading: isReviewing }] = useReviewGclAssignmentReportMutation();
  const [unlockReport] = useUnlockGclAssignmentReportMutation();

  const [returnTarget, setReturnTarget] = useState<any | null>(null);
  const [returnComment, setReturnComment] = useState("");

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
        return (
          <div className="flex items-center gap-1">
            {r.status === "submitted" && (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs text-emerald-600 gap-1"
                  disabled={isReviewing}
                  onClick={async () => {
                    await reviewReport({ reportId: r.report_id, decision: "approved" }).unwrap();
                    actionFeedback.success("Report approved.");
                    refetch();
                  }}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs text-destructive gap-1"
                  onClick={() => {
                    setReturnTarget(r);
                    setReturnComment("");
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Return
                </Button>
              </>
            )}
            {r.locked_at && (
              <Button
                size="sm"
                variant="outline"
                className="h-7 px-2 text-xs gap-1"
                onClick={async () => {
                  await unlockReport({ reportId: r.report_id, reason: "Unlocked by administrator" }).unwrap();
                  actionFeedback.success("Report unlocked for amendment.");
                  refetch();
                }}
              >
                <Unlock className="h-3 w-3" /> Unlock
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
        filterColumnsPerRow={2}
      >
        <DataTable columns={columns} data={reports} isLoading={isLoading} />
      </TableLayout>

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

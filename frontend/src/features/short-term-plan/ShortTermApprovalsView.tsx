"use client";

import { useState } from "react";
import { Link } from "@/i18n/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Inbox,
  Paperclip,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  useApproveShortTermReportMutation,
  useGetShortTermApprovalsQuery,
  useRejectShortTermReportMutation,
  useValidateShortTermReportMutation,
} from "@/redux/api/shortTermPlanApi";
import type { ShortTermApprovalItem } from "@/redux/types/shortTermPlan";
import Loading01 from "@/features/template/component/Loading/Loading01";
import { cn } from "@/lib/utils";
import { ReportReviewBadge } from "./ReportReviewBadge";
import {
  AttachmentPreviewModal,
  type PreviewableAttachment,
} from "@/components/common/AttachmentPreviewModal";

type StatusTab = "pending_approval" | "approved" | "rejected";

const TABS: Array<{ id: StatusTab; label: string }> = [
  { id: "pending_approval", label: "Waiting for me" },
  { id: "approved", label: "Approved" },
  { id: "rejected", label: "Returned" },
];

function formatDate(value?: string | null) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export function ShortTermApprovalsView() {
  const [tab, setTab] = useState<StatusTab>("pending_approval");
  const { data, isLoading, isFetching, isError, refetch } = useGetShortTermApprovalsQuery({ status: tab });
  const [approve, { isLoading: isApproving }] = useApproveShortTermReportMutation();
  const [validate, { isLoading: isValidating }] = useValidateShortTermReportMutation();
  const [reject, { isLoading: isRejecting }] = useRejectShortTermReportMutation();

  const [dialog, setDialog] = useState<{ mode: "approve" | "validate" | "reject"; report: ShortTermApprovalItem } | null>(null);
  const [comment, setComment] = useState("");
  const [previewFile, setPreviewFile] = useState<PreviewableAttachment | null>(null);

  const openDialog = (mode: "approve" | "validate" | "reject", report: ShortTermApprovalItem) => {
    setComment("");
    setDialog({ mode, report });
  };

  const submitDecision = async () => {
    if (!dialog) return;
    const { mode, report } = dialog;
    if (mode === "reject" && !comment.trim()) {
      toast.error("Add a comment so the reporter knows what to fix.");
      return;
    }
    try {
      if (mode === "approve") {
        await approve({ reportId: report.report_id, comment: comment.trim() || undefined }).unwrap();
        toast.success("Report approved", { description: "Moved to the next review/validation stage." });
      } else if (mode === "validate") {
        await validate({ reportId: report.report_id, comment: comment.trim() || undefined }).unwrap();
        toast.success("Report validated", { description: "It now counts in progress and dashboards." });
      } else {
        await reject({ reportId: report.report_id, comment: comment.trim() }).unwrap();
        toast.success("Report returned to the reporter");
      }
      setDialog(null);
    } catch (err: unknown) {
      const e = err as { data?: { message?: string } };
      toast.error(e?.data?.message || "Could not save your decision");
    }
  };

  if (isLoading) return <Loading01 />;

  const reports = data?.reports ?? [];
  const pendingCount = data?.counts?.pending_approval ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <Link
            href="/short-term-plan"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Short-term plans
          </Link>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-foreground">
            <ClipboardCheck className="h-6 w-6 text-primary" aria-hidden="true" />
            Report approvals &amp; validation
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Reports awaiting department approval or final sector validation wait here. They count in progress,
            dashboards and roll-ups only after final approval and validation.
          </p>
        </div>
      </div>

      {data && !data.can_approve && !data.can_validate ? (
        <div className="rounded-2xl border border-border/70 bg-card p-10 text-center shadow-2xs">
          <Inbox className="mx-auto h-8 w-8 text-muted-foreground/60" aria-hidden="true" />
          <p className="mt-3 font-medium text-foreground">You are not an approver or validator</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Reviewing short-term reports needs &ldquo;Short-term plan: approve&rdquo; (with a department assignment) or
            &ldquo;Short-term plan: validate&rdquo;. Ask your administrator if you should have it.
          </p>
        </div>
      ) : (
        <>
          <div
            role="tablist"
            aria-label="Approval status"
            className="inline-flex flex-wrap gap-1 rounded-2xl border border-border/70 bg-card p-1.5 shadow-2xs"
          >
            {TABS.map((t) => {
              const selected = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setTab(t.id)}
                  className={cn(
                    "inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-medium transition-colors",
                    selected ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  {t.label}
                  {t.id === "pending_approval" && pendingCount > 0 && (
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-xs font-bold",
                        selected ? "bg-white/20 text-white" : "bg-amber-100 text-amber-800"
                      )}
                    >
                      {pendingCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {isError ? (
            <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-center text-sm text-destructive">
              Could not load reports.{" "}
              <button type="button" className="font-semibold underline" onClick={() => refetch()}>
                Try again
              </button>
            </div>
          ) : reports.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border/80 bg-card p-12 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500/70" aria-hidden="true" />
              <p className="mt-3 font-medium text-foreground">
                {tab === "pending_approval" ? "Nothing waiting for you" : "No reports here yet"}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {tab === "pending_approval"
                  ? "New reports from your departments will appear here."
                  : "Reports you decide on will be listed here."}
              </p>
            </div>
          ) : (
            <ul className={cn("space-y-3", isFetching && "opacity-70")}>
              {reports.map((r) => {
                const where =
                  r.assignment?.department?.name || r.assignment?.assignee_label || r.assignment?.sector?.name || "—";
                const isNumeric = r.submission_type !== "narrative_only";
                return (
                  <li key={r.report_id} className="rounded-2xl border border-border/70 bg-card p-5 shadow-2xs">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[11px] font-semibold text-muted-foreground">
                            {r.kpi?.code || "KPI"}
                          </span>
                          <ReportReviewBadge status={r.review_status} />
                          {r.has_approved_snapshot && r.review_status !== "approved" && (
                            <span className="rounded-full bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                              Updated (Prev Approved: {r.approved_reported_actual ?? "—"})
                            </span>
                          )}
                        </div>
                        <h2 className="text-base font-semibold text-foreground">{r.kpi?.title || "Untitled KPI"}</h2>
                        <p className="text-xs text-muted-foreground">
                          {r.kpi?.plan?.title || "Short-term plan"} · <span className="font-medium">{r.period_label}</span> ·{" "}
                          {where}
                        </p>
                      </div>

                      <div className="grid grid-cols-3 gap-3 text-right">
                        <div>
                          <div className="text-[11px] text-muted-foreground">Target</div>
                          <div className="text-sm font-semibold tabular-nums">{r.planned_target ?? "—"}</div>
                        </div>
                        <div>
                          <div className="text-[11px] text-muted-foreground">Reported</div>
                          <div className="text-sm font-semibold tabular-nums">
                            {isNumeric ? (r.reported_actual ?? "—") : "Narrative"}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-muted-foreground">Achievement</div>
                          <div className="text-sm font-semibold tabular-nums">
                            {r.achievement_percent != null ? `${r.achievement_percent}%` : "—"}
                          </div>
                        </div>
                      </div>
                    </div>

                    {r.narrative && (
                      <p className="mt-3 flex gap-2 rounded-xl bg-muted/40 p-3 text-sm text-foreground">
                        <FileText className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span className="whitespace-pre-line">{r.narrative}</span>
                      </p>
                    )}

                    {r.evidence_attachments?.length > 0 && (
                      <ul className="mt-2 flex flex-wrap gap-2">
                        {r.evidence_attachments.map((a, i) => (
                          <li key={`${a.file_path}-${i}`}>
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewFile({
                                  name: a.file_name,
                                  url: a.file_path,
                                  label: a.label,
                                  description: a.description,
                                })
                              }
                              title={a.description}
                              className="inline-flex items-center gap-1 rounded-lg border border-border/70 px-2 py-1 text-xs text-primary hover:bg-primary/5"
                            >
                              <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                              {a.label || a.file_name}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}

                    {r.review_comment && r.review_status !== "pending_approval" && (
                      <p className="mt-2 text-xs text-muted-foreground">
                        <span className="font-semibold">Comment:</span> {r.review_comment}
                      </p>
                    )}

                    {r.reviews && r.reviews.length > 0 && (
                      <div className="mt-3 rounded-xl border border-border/60 bg-muted/20 p-3 space-y-1.5">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Approval Trail ({r.reviews.length})
                        </div>
                        <ul className="space-y-1 text-xs">
                          {r.reviews.map((rev) => (
                            <li key={rev.review_id} className="flex flex-wrap items-center gap-1.5 text-muted-foreground">
                              <span className="font-medium text-foreground">
                                {rev.action === "approved_layer"
                                  ? "Layer Approved"
                                  : rev.action === "approved"
                                  ? "Final Approved"
                                  : rev.action === "validated"
                                  ? "Validated"
                                  : rev.action === "rejected"
                                  ? "Rejected"
                                  : rev.action === "auto_approved"
                                  ? "Auto-Approved"
                                  : "Submitted"}
                              </span>
                              <span>by {rev.actor?.full_name || "System"}</span>
                              {rev.approverDepartment?.name && (
                                <span className="text-[11px]">({rev.approverDepartment.name})</span>
                              )}
                              <span>· {formatDate(rev.created_at)}</span>
                              {rev.comment && (
                                <span className="italic text-foreground/80">— &ldquo;{rev.comment}&rdquo;</span>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3">
                      <span className="text-xs text-muted-foreground">
                        Submitted by <span className="font-medium text-foreground">{r.submittedByUser?.full_name || "—"}</span> on{" "}
                        {formatDate(r.submitted_at)}
                        {r.reviewedByUser && r.review_status !== "pending_approval" && r.review_status !== "pending_validation" && (
                          <>
                            {" "}· {r.review_status === "approved" ? "approved" : "returned"} by{" "}
                            <span className="font-medium text-foreground">{r.reviewedByUser.full_name}</span> on{" "}
                            {formatDate(r.reviewed_at)}
                          </>
                        )}
                        {r.validatedByUser && r.review_status === "approved" && (
                          <>
                            {" "}· validated by{" "}
                            <span className="font-medium text-foreground">{r.validatedByUser.full_name}</span> on{" "}
                            {formatDate(r.validated_at)}
                          </>
                        )}
                      </span>
                      {(r.review_status === "pending_approval" || r.review_status === "pending_validation") && (
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            className="h-10 gap-1.5 border-rose-200 text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                            onClick={() => openDialog("reject", r)}
                          >
                            <XCircle className="h-4 w-4" aria-hidden="true" />
                            Return
                          </Button>
                          {r.review_status === "pending_validation" ? (
                            <Button
                              type="button"
                              className="h-10 gap-1.5 bg-indigo-600 text-white hover:bg-indigo-700"
                              onClick={() => openDialog("validate", r)}
                            >
                              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                              {(r.reviews || []).some((rev) => rev.action === "approved_layer")
                                ? "Validate"
                                : "Approve & Validate"}
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              className="h-10 gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
                              onClick={() => openDialog("approve", r)}
                            >
                              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                              Approve
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      <Dialog open={Boolean(dialog)} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>
              {dialog?.mode === "validate"
                ? "Validate report"
                : dialog?.mode === "approve"
                ? "Approve report"
                : "Return report"}
            </DialogTitle>
            <DialogDescription>
              {dialog?.report.kpi?.title} · {dialog?.report.period_label}
              <br />
              {dialog?.mode === "validate"
                ? "Once validated, it counts in progress, dashboards and roll-ups."
                : dialog?.mode === "approve"
                ? "Approves this layer and forwards it to the next approval or validation stage."
                : "The reporter is notified and can correct and resubmit it."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <label htmlFor="review-comment" className="text-sm font-medium">
              Comment {dialog?.mode === "reject" ? <span className="text-rose-600">(required)</span> : "(optional)"}
            </label>
            <Textarea
              id="review-comment"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={4}
              placeholder={dialog?.mode === "reject" ? "What needs to be corrected?" : "Add a note for the reporter"}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={submitDecision}
              disabled={isApproving || isValidating || isRejecting}
              className={
                dialog?.mode === "validate"
                  ? "bg-indigo-600 text-white hover:bg-indigo-700"
                  : dialog?.mode === "approve"
                  ? "bg-emerald-600 text-white hover:bg-emerald-700"
                  : "bg-rose-600 text-white hover:bg-rose-700"
              }
            >
              {dialog?.mode === "validate"
                ? "Validate"
                : dialog?.mode === "approve"
                ? "Approve"
                : "Return to reporter"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AttachmentPreviewModal
        file={previewFile}
        open={Boolean(previewFile)}
        onOpenChange={(open) => {
          if (!open) setPreviewFile(null);
        }}
      />
    </div>
  );
}

"use client";

import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

/** Review state of a short-term report. Legacy "submitted" rows count as approved. */
export type ShortTermReviewStatus =
  | "pending_approval"
  | "pending_validation"
  | "approved"
  | "rejected"
  | "submitted"
  | string;

const STYLES: Record<string, { label: string; className: string; Icon: typeof Clock }> = {
  pending_approval: {
    label: "Pending approval",
    className: "border-amber-300 bg-amber-50 text-amber-800",
    Icon: Clock,
  },
  pending_validation: {
    label: "Pending validation",
    className: "border-indigo-300 bg-indigo-50 text-indigo-800",
    Icon: Clock,
  },
  approved: {
    label: "Approved",
    className: "border-emerald-300 bg-emerald-50 text-emerald-800",
    Icon: CheckCircle2,
  },
  rejected: {
    label: "Returned",
    className: "border-rose-300 bg-rose-50 text-rose-800",
    Icon: XCircle,
  },
};

export function ReportReviewBadge({
  status,
  className,
  compact = false,
}: {
  status?: ShortTermReviewStatus | null;
  className?: string;
  compact?: boolean;
}) {
  const key = !status || status === "submitted" ? "approved" : status;
  const style = STYLES[key] || STYLES.pending_approval;
  const { Icon } = style;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border font-semibold whitespace-nowrap",
        compact ? "px-1.5 py-0 text-[9px]" : "px-2 py-0.5 text-[11px]",
        style.className,
        className
      )}
    >
      <Icon className={compact ? "h-2.5 w-2.5" : "h-3 w-3"} aria-hidden="true" />
      {style.label}
    </span>
  );
}

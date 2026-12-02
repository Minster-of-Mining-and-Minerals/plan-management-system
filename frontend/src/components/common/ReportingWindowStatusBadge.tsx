"use client";

import { CalendarClock } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ReportingWindowAccessMeta {
  enforce_reporting_window?: boolean;
  window_status?: "OPEN" | "GRACE_PERIOD" | "LOCKED_FUTURE" | "LOCKED_PAST" | null;
  window_open_date?: string | null;
  window_close_date?: string | null;
  days_until_open?: number | null;
  days_remaining?: number | null;
  days_since_closed?: number | null;
}

function formatDaysText(access: ReportingWindowAccessMeta): string | null {
  const { window_status, days_remaining, days_until_open, days_since_closed } = access;
  if (window_status === "OPEN" || window_status === "GRACE_PERIOD") {
    if (days_remaining == null) return null;
    if (days_remaining === 0) return "closes today";
    return `${days_remaining} ${days_remaining === 1 ? "day" : "days"} remaining`;
  }
  if (window_status === "LOCKED_FUTURE") {
    if (days_until_open == null) return null;
    if (days_until_open === 0) return "opens today";
    return `${days_until_open} ${days_until_open === 1 ? "day" : "days"} left until open`;
  }
  if (window_status === "LOCKED_PAST") {
    if (days_since_closed == null) return null;
    if (days_since_closed === 0) return "closed today";
    return `closed ${days_since_closed} ${days_since_closed === 1 ? "day" : "days"} ago`;
  }
  return null;
}

export function ReportingWindowStatusBadge({
  access,
  className,
}: {
  access?: ReportingWindowAccessMeta | null;
  className?: string;
}) {
  if (!access?.enforce_reporting_window || !access.window_status) {
    return null;
  }

  const daysText = formatDaysText(access);

  return (
    <div className={cn("flex flex-wrap items-center gap-1.5 text-[11px]", className)}>
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium border",
          access.window_status === "OPEN" &&
            "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
          access.window_status === "GRACE_PERIOD" &&
            "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
          access.window_status === "LOCKED_FUTURE" &&
            "bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700",
          access.window_status === "LOCKED_PAST" &&
            "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800"
        )}
      >
        <CalendarClock className="h-3 w-3 shrink-0" />
        <span>
          {access.window_status === "OPEN" && "Reporting Window Open"}
          {access.window_status === "GRACE_PERIOD" && "Grace Period Open"}
          {access.window_status === "LOCKED_FUTURE" &&
            `Opens ${access.window_open_date || ""}`}
          {access.window_status === "LOCKED_PAST" &&
            `Closed ${access.window_close_date || ""}`}
          {daysText ? ` · ${daysText}` : ""}
        </span>
      </span>
      {access.window_open_date && access.window_close_date && (
        <span className="text-muted-foreground">
          ({access.window_open_date} to {access.window_close_date})
        </span>
      )}
    </div>
  );
}

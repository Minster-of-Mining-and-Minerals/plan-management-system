"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { ColumnDef } from "@tanstack/react-table";
import { Eye, Clock, Calendar } from "lucide-react";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  GclReportingPlan,
  useGetGclReportingPlansQuery,
} from "@/redux/api/gclApi";
import { formatDateByCalendar, type CalendarSystem } from "@/utils/calendarUtils";

export default function GclPortalReportingPlansView({ producerId }: { producerId: string }) {
  const router = useRouter();
  const { data: plans = [], isLoading } = useGetGclReportingPlansQuery();

  const visiblePlans = useMemo(
    () => plans.filter((p) => p.status === "initiated" || p.status === "closed"),
    [plans]
  );

  const columns: ColumnDef<GclReportingPlan>[] = [
    {
      accessorKey: "title",
      header: "Reporting Plan",
      cell: ({ row }) => {
        const plan = row.original;
        return (
          <button
            type="button"
            onClick={() => router.push(`/gcl-producers/${producerId}/reporting/plans/${plan.plan_id}`)}
            className="text-left group"
          >
            <p className="font-semibold text-primary group-hover:underline text-xs">{plan.title}</p>
            {plan.description && (
              <p className="text-[11px] text-muted-foreground line-clamp-1">{plan.description}</p>
            )}
          </button>
        );
      },
    },
    {
      id: "range",
      header: "Plan Period",
      cell: ({ row }) => {
        const plan = row.original;
        const cal = (plan.calendar_system as CalendarSystem) || "GC";
        return (
          <div className="flex items-center gap-1.5 text-xs">
            <Calendar className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            <span className="font-mono text-[11px]">
              {formatDateByCalendar(plan.start_date, cal, { showSuffix: true })} &rarr;{" "}
              {formatDateByCalendar(plan.extended_until || plan.end_date, cal, { showSuffix: true })}
            </span>
          </div>
        );
      },
    },
    {
      id: "assignments_count",
      header: "Assigned Productions",
      cell: ({ row }) => (
        <Badge variant="secondary" className="font-mono text-xs">
          {row.original.assignments_count ?? 0}
        </Badge>
      ),
    },
    {
      accessorKey: "status",
      header: "Status & Time Left",
      cell: ({ row }) => {
        const plan = row.original;
        return (
          <div className="flex items-center gap-2">
            <Badge variant={plan.status === "initiated" ? "default" : "secondary"} className="capitalize text-xs">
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
      cell: ({ row }) => (
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs gap-1"
          onClick={() => router.push(`/gcl-producers/${producerId}/reporting/plans/${row.original.plan_id}`)}
        >
          <Eye className="h-3.5 w-3.5" />
          Open Plan
        </Button>
      ),
    },
  ];

  return (
    <TableLayout
      title="Production Reporting Plans"
      description="Select an initiated reporting plan to view your assigned production items and submit reports."
    >
      <DataTable columns={columns} data={visiblePlans} isLoading={isLoading} defaultPageSize={10} />
    </TableLayout>
  );
}

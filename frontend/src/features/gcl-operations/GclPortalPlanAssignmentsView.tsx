"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ColumnDef } from "@tanstack/react-table";
import { ArrowLeft, Eye, Clock, Lock, CheckCircle2, Calendar, Send } from "lucide-react";
import { GclDirectReportModal } from "./GclDirectReportModal";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  GclProductionAssignment,
  useGetGclReportingPlansQuery,
  useGetGclAssignmentsQuery,
} from "@/redux/api/gclApi";
import type { FilterField } from "@/types/tableLayout";

export default function GclPortalPlanAssignmentsView({
  producerId,
  planId,
}: {
  producerId: string;
  planId: string;
}) {
  const router = useRouter();
  const { data: plans = [] } = useGetGclReportingPlansQuery();
  const plan = plans.find((p) => p.plan_id === planId);

  const { data: assignments = [], isLoading, refetch } = useGetGclAssignmentsQuery({
    plan_id: planId,
    gcl_producer_id: producerId,
  });

  const [frequencyFilter, setFrequencyFilter] = useState("");
  const [facilityFilter, setFacilityFilter] = useState("");
  const [reportModalAssignment, setReportModalAssignment] = useState<GclProductionAssignment | null>(null);

  const filtered = useMemo(() => {
    return assignments.filter((a) => {
      if (frequencyFilter && a.reporting_frequency_id !== frequencyFilter) return false;
      if (facilityFilter && (a.facility_id || "all") !== facilityFilter) return false;
      return true;
    });
  }, [assignments, frequencyFilter, facilityFilter]);

  const frequencyOptions = useMemo(() => {
    const map = new Map<string, string>();
    assignments.forEach((a) => {
      if (a.reportingFrequency) map.set(a.reportingFrequency.frequency_id, a.reportingFrequency.name);
    });
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [assignments]);

  const facilityOptions = useMemo(() => {
    const map = new Map<string, string>();
    assignments.forEach((a) => {
      map.set(a.facility_id || "all", a.facility?.name || "All Facilities");
    });
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [assignments]);

  const columns: ColumnDef<GclProductionAssignment>[] = [
    {
      id: "item",
      header: "Assigned Production Item",
      accessorFn: (r) => r.productionItem?.name || "",
      cell: ({ row }) => {
        const a = row.original;
        return (
          <button
            type="button"
            onClick={() =>
              router.push(`/gcl-producers/${producerId}/reporting/plans/${planId}/assignments/${a.assignment_id}`)
            }
            className="text-left group"
          >
            <p className="font-semibold text-primary group-hover:underline text-xs">
              {a.productionItem?.name}
            </p>
            <p className="text-[11px] font-mono text-muted-foreground">{a.productionItem?.code}</p>
          </button>
        );
      },
    },
    {
      id: "category",
      header: "Category",
      cell: ({ row }) => (
        <Badge variant="outline" className="text-[11px] capitalize">
          {(row.original.productionItem?.category || "").replace(/_/g, " ")}
        </Badge>
      ),
    },
    {
      id: "facility",
      header: "Facility",
      cell: ({ row }) => <span className="text-xs">{row.original.facility?.name || "All Facilities"}</span>,
    },
    {
      id: "frequency",
      header: "Reporting Frequency",
      cell: ({ row }) => (
        <Badge variant="secondary" className="text-[11px]">
          {row.original.reportingFrequency?.name || "—"}
        </Badge>
      ),
    },
    {
      id: "unit",
      header: "Unit",
      cell: ({ row }) => (
        <span className="font-mono text-xs">
          {row.original.defaultUnit?.symbol || row.original.productionItem?.primaryUnit?.symbol || "—"}
        </span>
      ),
    },
    {
      id: "window_status",
      header: "Current Period Window",
      cell: ({ row }) => {
        const ws = row.original.window_state;
        const rep = row.original.current_report;
        if (rep?.locked_at && rep.status !== "returned") {
          return (
            <Badge className="text-[11px] gap-1 bg-emerald-600">
              <CheckCircle2 className="h-3 w-3" /> {rep.status}
            </Badge>
          );
        }
        if (!ws) return "—";
        if (ws.is_open) {
          return (
            <span className="inline-flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400 font-medium">
              <Clock className="h-3.5 w-3.5" />
              {ws.window_status === "grace" ? "Grace" : "Open"} ({ws.days_until_close}d left)
            </span>
          );
        }
        if (ws.window_status === "upcoming") {
          return (
            <span className="inline-flex items-center gap-1.5 text-xs text-sky-700 dark:text-sky-400 font-medium">
              <Calendar className="h-3.5 w-3.5" />
              Opens in {ws.days_until_open}d
            </span>
          );
        }
        return (
          <Badge variant="secondary" className="text-[11px] gap-1">
            <Lock className="h-3 w-3" /> Locked
          </Badge>
        );
      },
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => {
        const a = row.original;
        const ws = a.window_state;
        const rep = a.current_report;
        const hasActivePeriod = Boolean(
          rep?.status !== "approved" && (ws?.is_open || rep?.status === "returned")
        );
        return (
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              disabled={!hasActivePeriod}
              onClick={() => setReportModalAssignment(a)}
              className="h-7 px-2.5 text-xs font-semibold gap-1 bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50"
              title={
                !hasActivePeriod
                  ? "No active reporting period available"
                  : "Select active period and report directly"
              }
            >
              <Send className="h-3 w-3" />
              Report
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs gap-1"
              onClick={() =>
                router.push(
                  `/gcl-producers/${producerId}/reporting/plans/${planId}/assignments/${a.assignment_id}`
                )
              }
            >
              <Eye className="h-3.5 w-3.5" />
              Open Periods
            </Button>
          </div>
        );
      },
    },
  ];

  const filters: FilterField[] = [
    {
      key: "frequency",
      label: "Frequency",
      type: "select",
      placeholder: "All frequencies",
      value: frequencyFilter,
      onChange: setFrequencyFilter,
      options: frequencyOptions,
    },
    {
      key: "facility",
      label: "Facility",
      type: "select",
      placeholder: "All facilities",
      value: facilityFilter,
      onChange: setFacilityFilter,
      options: facilityOptions,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" asChild className="h-8 px-2 text-xs">
          <Link href={`/gcl-producers/${producerId}/reporting`}>
            <ArrowLeft className="h-3.5 w-3.5 mr-1" />
            Back to Reporting Plans
          </Link>
        </Button>
        <span className="text-muted-foreground">/</span>
        <span className="text-sm font-semibold">{plan?.title || "Plan Assignments"}</span>
      </div>

      <TableLayout
        title="Assigned Production Items"
        description="Open any assigned production item to view its reporting period cards and submit data."
        filters={filters}
        filterColumnsPerRow={2}
      >
        <DataTable columns={columns} data={filtered} isLoading={isLoading} defaultPageSize={10} />
      </TableLayout>

      <GclDirectReportModal
        isOpen={Boolean(reportModalAssignment)}
        onClose={() => setReportModalAssignment(null)}
        assignment={reportModalAssignment}
        onSubmitted={() => refetch()}
      />
    </div>
  );
}

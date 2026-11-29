"use client";

import React, { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useGetRegionalNationalPlansQuery } from "@/redux/api/nationalReportingApi";
import type { NationalReportingPlan } from "@/redux/types/nationalReporting";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import type { FilterField, ActionButton } from "@/types/tableLayout";
import { ColumnDef } from "@tanstack/react-table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CalendarDateDisplay } from "@/components/ui/calendar-date-display";
import {
  Calendar,
  Layers,
  CheckCircle2,
  Eye,
  FileCheck2,
  Clock,
  Sparkles,
  ArrowRight,
} from "lucide-react";

interface RegionalNationalPlansTabProps {
  regionId: string;
  onSelectPlan: (plan: NationalReportingPlan) => void;
}

export function RegionalNationalPlansTab({
  regionId,
  onSelectPlan,
}: RegionalNationalPlansTabProps) {
  const searchParams = useSearchParams();
  const searchQuery = searchParams.get("search") || "";
  const [statusFilter, setStatusFilter] = useState("all");

  const {
    data: plans = [],
    isLoading,
    refetch,
  } = useGetRegionalNationalPlansQuery({ regionId });

  // Filters
  const filteredPlans = useMemo(() => {
    return plans.filter((p) => {
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = p.title?.toLowerCase().includes(q);
        const matchDesc = p.description?.toLowerCase().includes(q);
        if (!matchTitle && !matchDesc) return false;
      }
      return true;
    });
  }, [plans, statusFilter, searchQuery]);

  const columns: ColumnDef<NationalReportingPlan>[] = useMemo(
    () => [
      {
        accessorKey: "title",
        header: "Master National Plan",
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div className="space-y-1">
              <div className="font-semibold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <span>{p.title}</span>
                <Badge
                  variant="outline"
                  className="font-mono text-[10px] bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700"
                >
                  {p.calendar_system || "EC"}
                </Badge>
              </div>
              {p.description && (
                <p className="text-xs text-muted-foreground line-clamp-1">
                  {p.description}
                </p>
              )}
            </div>
          );
        },
      },
      {
        id: "date_range",
        header: "Fiscal Year Timeline",
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div className="space-y-1 text-xs">
              <div className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                <Calendar className="h-3.5 w-3.5 text-emerald-600" />
                <span>1 Year ({p.calendar_system || "EC"})</span>
              </div>
              <div className="text-[11px] text-muted-foreground font-mono">
                <CalendarDateDisplay
                  date={p.start_date}
                  endDate={p.end_date}
                  calendarSystem={p.calendar_system as any}
                  showEquivalent={true}
                />
              </div>
            </div>
          );
        },
      },
      {
        id: "assigned_kpis",
        header: "Assigned KPIs for Region",
        cell: ({ row }) => {
          const p = row.original as any;
          const assigned = p.total_assigned_kpis ?? p.total_kpis ?? 0;
          return (
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Badge
                  variant="secondary"
                  className="font-mono font-semibold text-xs px-2.5 py-0.5 bg-emerald-50 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800"
                >
                  <Layers className="h-3 w-3 mr-1 text-emerald-600" />
                  {assigned} {assigned === 1 ? "KPI" : "KPIs"} Assigned
                </Badge>
              </div>
              <div className="text-[10px] text-slate-500">
                Jurisdiction mandated by Federal Ministry
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "status",
        header: "Reporting Status",
        cell: ({ row }) => {
          const status = row.original.status;
          if (status === "active") {
            return (
              <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1 text-xs">
                <CheckCircle2 className="h-3 w-3" />
                Active Reporting
              </Badge>
            );
          }
          if (status === "review") {
            return (
              <Badge className="bg-amber-500 hover:bg-amber-600 text-white gap-1 text-xs">
                <Clock className="h-3 w-3" />
                Under Review
              </Badge>
            );
          }
          return (
            <Badge variant="secondary" className="capitalize text-xs">
              {status || "Draft"}
            </Badge>
          );
        },
      },
      {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => {
          const plan = row.original;
          return (
            <Button
              size="sm"
              onClick={() => onSelectPlan(plan)}
              className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5 shadow-xs"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Open & Report</span>
              <ArrowRight className="h-3 w-3 ml-0.5" />
            </Button>
          );
        },
      },
    ],
    [onSelectPlan]
  );

  const filters: FilterField[] = [
    {
      key: "status",
      label: "Status",
      type: "select",
      options: [
        { label: "All Statuses", value: "all" },
        { label: "Active Reporting", value: "active" },
        { label: "Under Review", value: "review" },
        { label: "Draft", value: "draft" },
      ],
      value: statusFilter,
      onChange: setStatusFilter,
    },
  ];

  return (
    <div className="space-y-4">
      <TableLayout
        title="National Plan Drafts & Mandates"
        description="Select an annual master national reporting container to configure regional node mappings, track targets, and transmit validated reports."
        filters={filters}
        actions={[]}
      >
        <DataTable
          columns={columns}
          data={filteredPlans}
          isLoading={isLoading}
        />
      </TableLayout>
    </div>
  );
}

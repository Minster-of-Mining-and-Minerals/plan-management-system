"use client";

import React, { useMemo, useState } from "react";
import {
  useGetNationalAssignmentsQuery,
  useUpdateNationalAssignmentMutation,
  useDeleteNationalAssignmentMutation,
  useGetNationalCategoriesQuery,
  useGetPeriodConfigsQuery,
} from "@/redux/api/nationalReportingApi";
import { useReportingTargetUnits } from "./useReportingTargetUnits";
import { NationalReportingAssignment } from "@/redux/types/nationalReporting";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import { ColumnDef } from "@tanstack/react-table";
import type { FilterField, ActionButton } from "@/types/tableLayout";
import { useSearchParams } from "next/navigation";
import { matchesSearchQuery } from "@/utils/tableUtils";
import { RegionalReportingMethodConfigModal } from "./RegionalReportingMethodConfigModal";
import { PeriodLockOverrideModal } from "./PeriodLockOverrideModal";
import { PeriodTargetsConfigModal } from "./PeriodTargetsConfigModal";
import { RegionalDirectFormModal } from "../regional-national-reporting/RegionalDirectFormModal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Edit,
  CheckCircle,
  Settings,
  Layers,
  FileText,
  Lock,
  CalendarRange,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

export function RegionalAssignmentsTab() {
  const searchParams = useSearchParams();
  const searchQuery = searchParams.get("search") || "";

  const [regionFilter, setRegionFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [mandatoryFilter, setMandatoryFilter] = useState("all");
  const [periodFilter, setPeriodFilter] = useState("current_month");
  const [reportingStatusFilter, setReportingStatusFilter] = useState("all");

  const [editingAssignment, setEditingAssignment] = useState<NationalReportingAssignment | null>(null);
  const [statusDraft, setStatusDraft] = useState<"active" | "suspended" | "withdrawn">("active");
  const [annualTargetDraft, setAnnualTargetDraft] = useState<string>("");
  const [isMandatoryDraft, setIsMandatoryDraft] = useState(true);
  const [notesDraft, setNotesDraft] = useState("");
  const [isCustomPhaseDraft, setIsCustomPhaseDraft] = useState(false);
  const [customOpenDaysBeforeDraft, setCustomOpenDaysBeforeDraft] = useState("5");
  const [customCloseDaysAfterDraft, setCustomCloseDaysAfterDraft] = useState("5");
  const [customPhaseNotesDraft, setCustomPhaseNotesDraft] = useState("");
  const [configuringRegion, setConfiguringRegion] = useState<{
    regionId: string;
    regionName: string;
    regionCode?: string;
  } | null>(null);
  const [managingLockAssignment, setManagingLockAssignment] = useState<NationalReportingAssignment | null>(null);
  const [managingPeriodTargetsAssignment, setManagingPeriodTargetsAssignment] = useState<NationalReportingAssignment | null>(null);
  const [submittingDirectFormAssignment, setSubmittingDirectFormAssignment] = useState<NationalReportingAssignment | null>(null);

  const {
    data: assignments = [],
    isLoading,
    isError,
    refetch,
  } = useGetNationalAssignmentsQuery({});

  const { data: regions = [] } = useReportingTargetUnits();
  const { data: customCategories = [] } = useGetNationalCategoriesQuery();
  const { data: periodConfigs = [] } = useGetPeriodConfigsQuery();
  const [updateAssignment, { isLoading: isUpdating }] = useUpdateNationalAssignmentMutation();
  const [deleteAssignment, { isLoading: isDeleting }] = useDeleteNationalAssignmentMutation();

  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const periodCustomNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    const monthlyCfg = (periodConfigs || []).find((c) => c.frequency === "monthly");
    (monthlyCfg?.divisions || []).forEach((d) => {
      if (d.custom_name) {
        map[d.default_name] = d.custom_name;
        map[d.division_key] = d.custom_name;
      }
    });
    return map;
  }, [periodConfigs]);

  const availablePeriodOptions = useMemo(() => {
    const seen = new Map<string, { label: string; start_date: string; end_date: string }>();
    for (const a of assignments) {
      for (const p of a.recurringPeriods || []) {
        if (!seen.has(p.period_label)) {
          seen.set(p.period_label, {
            label: p.period_label,
            start_date: p.start_date,
            end_date: p.end_date,
          });
        }
      }
    }
    return Array.from(seen.values());
  }, [assignments]);

  const resolvePeriodForAssignment = React.useCallback(
    (a: NationalReportingAssignment) => {
      const periods = a.recurringPeriods || [];
      if (!periods.length) return null;
      const curIdx = periods.findIndex(
        (p) => todayStr >= p.start_date && todayStr <= p.end_date
      );
      if (periodFilter === "current_month") {
        return curIdx >= 0 ? periods[curIdx] : periods[0];
      }
      if (periodFilter === "past_month") {
        if (curIdx > 0) return periods[curIdx - 1];
        const past = periods.filter((p) => p.end_date < todayStr);
        return past.length ? past[past.length - 1] : null;
      }
      return periods.find((p) => p.period_label === periodFilter) || null;
    },
    [periodFilter, todayStr]
  );

  const categoryMap = useMemo(() => {
    const map = new Map<string, { code: string; label: string; icon?: string }>();
    (customCategories || []).forEach((c) => {
      map.set(c.code, c);
    });
    return map;
  }, [customCategories]);

  const handleOpenEdit = (a: NationalReportingAssignment) => {
    setEditingAssignment(a);
    setStatusDraft(a.status);
    setAnnualTargetDraft(a.annual_target != null ? String(a.annual_target) : "");
    setIsMandatoryDraft(a.is_mandatory);
    setNotesDraft(a.notes || "");
    const phaseOverride = a.reporting_phase_override;
    if (phaseOverride && phaseOverride.is_custom) {
      setIsCustomPhaseDraft(true);
      setCustomOpenDaysBeforeDraft(String(phaseOverride.open_days_before ?? 5));
      setCustomCloseDaysAfterDraft(String(phaseOverride.close_days_after ?? 5));
      setCustomPhaseNotesDraft(phaseOverride.phase_description || phaseOverride.notes || "");
    } else {
      setIsCustomPhaseDraft(false);
      setCustomOpenDaysBeforeDraft("5");
      setCustomCloseDaysAfterDraft("5");
      setCustomPhaseNotesDraft("");
    }
  };

  const handleSaveEdit = async () => {
    if (!editingAssignment) return;
    try {
      const reportingPhaseOverride = isCustomPhaseDraft
        ? {
            is_custom: true,
            open_days_before: Number(customOpenDaysBeforeDraft) || 0,
            close_days_after: Number(customCloseDaysAfterDraft) || 0,
            allow_grace_period: true,
            phase_description: customPhaseNotesDraft || "Custom Assignment Window",
          }
        : {
            is_custom: false,
            open_days_before: 5,
            close_days_after: 5,
            allow_grace_period: true,
            phase_description: "",
          };

      await updateAssignment({
        assignmentId: editingAssignment.assignment_id,
        data: {
          status: statusDraft,
          annual_target: annualTargetDraft ? Number(annualTargetDraft) : null,
          is_mandatory: isMandatoryDraft,
          notes: notesDraft,
          reporting_phase_override: reportingPhaseOverride,
        },
      }).unwrap();
      toast.success("Assignment updated successfully");
      setEditingAssignment(null);
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to update assignment");
    }
  };

  const handleDeleteAssignment = async (a: NationalReportingAssignment) => {
    const label = `${a.requirement?.code || "KPI"} — ${a.region?.name || "Region"}`;
    if (!confirm(`Remove regional assignment '${label}'?`)) return;
    try {
      const res = await deleteAssignment(a.assignment_id).unwrap();
      toast.success(res?.message || "Assignment removed successfully");
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to remove assignment");
    }
  };

  // Filtered dataset
  const baseFilteredData = useMemo(() => {
    return assignments.filter((a) => {
      if (regionFilter !== "all" && a.region_id !== regionFilter) return false;
      if (statusFilter !== "all" && a.status !== statusFilter) return false;
      if (mandatoryFilter === "mandatory" && !a.is_mandatory) return false;
      if (mandatoryFilter === "optional" && a.is_mandatory) return false;

      const catMeta = categoryMap.get(a.requirement?.category || "");
      return matchesSearchQuery(searchQuery, [
        a.region?.name,
        a.region?.code,
        a.requirement?.code,
        a.requirement?.title,
        a.requirement?.category,
        catMeta?.label,
        a.requirement?.expected_unit,
      ]);
    });
  }, [assignments, regionFilter, statusFilter, mandatoryFilter, searchQuery, categoryMap]);

  const reportingSummary = useMemo(() => {
    let reported = 0;
    let notReported = 0;
    for (const a of baseFilteredData) {
      const p = resolvePeriodForAssignment(a);
      if (p?.status === "published") reported += 1;
      else notReported += 1;
    }
    return { reported, notReported };
  }, [baseFilteredData, resolvePeriodForAssignment]);

  const filteredData = useMemo(() => {
    if (reportingStatusFilter === "all") return baseFilteredData;
    return baseFilteredData.filter((a) => {
      const p = resolvePeriodForAssignment(a);
      const isReported = p?.status === "published";
      return reportingStatusFilter === "reported" ? isReported : !isReported;
    });
  }, [baseFilteredData, reportingStatusFilter, resolvePeriodForAssignment]);

  // Columns definition
  const columns: ColumnDef<NationalReportingAssignment>[] = useMemo(
    () => [
    {
      id: "region",
      header: "Regional State & Method",
      cell: ({ row }) => {
        const a = row.original;
        const isFormEffective = a.region?.national_reporting_method !== "node_mapping";

        return (
          <div className="space-y-1">
            <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <span>{a.region?.name || "Unknown Region"}</span>
              {a.region?.code && (
                <span className="text-xs font-mono text-slate-400">
                  [{a.region.code}]
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {isFormEffective ? (
                <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 text-[10px] font-medium flex items-center gap-1">
                  <FileText className="h-2.5 w-2.5" />
                  Form-Based (Active)
                </Badge>
              ) : (
                <Badge className="bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 text-[10px] font-medium flex items-center gap-1">
                  <Layers className="h-2.5 w-2.5" />
                  Node Mapping (Active)
                </Badge>
              )}
            </div>
          </div>
        );
      },
    },
    {
      id: "requirement",
      header: "National Requirement",
      cell: ({ row }) => {
        const req = row.original.requirement;
        return (
          <div className="space-y-0.5 max-w-sm">
            <div className="font-medium text-slate-800 dark:text-slate-200 text-xs">
              {req?.title}
            </div>
            <div className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
              {req?.code} • {req?.expected_unit}
            </div>
          </div>
        );
      },
    },
    {
      id: "category",
      header: "Category",
      cell: ({ row }) => {
        const catCode = row.original.requirement?.category;
        const catMeta = categoryMap.get(catCode || "");
        return (
          <Badge variant="outline" className="text-xs font-medium border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300">
            {catMeta?.icon || "📊"} {catMeta?.label || catCode}
          </Badge>
        );
      },
    },
    {
      id: "annual_target",
      header: "Preset Annual Target",
      cell: ({ row }) => {
        const a = row.original;
        const target = a.annual_target;
        const unit = a.requirement?.expected_unit || "";
        const periodTargetsCount = a.period_targets ? Object.keys(a.period_targets).length : 0;

        if (target == null || target === undefined) {
          return <span className="text-xs text-slate-400 italic">Not set</span>;
        }
        return (
          <div className="space-y-1">
            <div className="font-mono text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              {Number(target).toLocaleString()}{" "}
              <span className="text-slate-500 dark:text-slate-400 font-normal">{unit}</span>
            </div>
            {periodTargetsCount > 0 ? (
              <Badge
                variant="outline"
                className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300 text-[10px] font-mono py-0 px-1.5 flex items-center gap-1 w-fit cursor-pointer hover:bg-emerald-100"
                onClick={() => setManagingPeriodTargetsAssignment(a)}
                title="Click to view/edit monthly division"
              >
                <CalendarRange className="h-2.5 w-2.5" />
                {periodTargetsCount} Monthly Divided
              </Badge>
            ) : (
              <Badge
                variant="outline"
                className="text-slate-400 border-dashed text-[10px] py-0 px-1.5 flex items-center gap-1 w-fit cursor-pointer hover:border-slate-400"
                onClick={() => setManagingPeriodTargetsAssignment(a)}
                title="Click to configure monthly targets"
              >
                + Set Monthly
              </Badge>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: "is_mandatory",
      header: "Requirement",
      cell: ({ row }) =>
        row.original.is_mandatory ? (
          <Badge className="bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300 border-amber-300 text-xs">
            Mandatory
          </Badge>
        ) : (
          <Badge variant="secondary" className="text-xs">
            Optional
          </Badge>
        ),
    },
    {
      id: "mapping_status",
      header: "Mapping / Node Status",
      cell: ({ row }) => {
        const a = row.original;
        const hasMappings = a.mappings && a.mappings.length > 0;
        const isConfirmed = hasMappings && a.mappings!.some((m) => m.stage === "confirmed");

        if (isConfirmed) {
          return (
            <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300 flex items-center gap-1 w-fit text-xs">
              <CheckCircle className="h-3 w-3" />
              Confirmed (Stage B)
            </Badge>
          );
        }
        if (hasMappings) {
          return (
            <Badge className="bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 border-blue-300 text-xs">
              Potential (Stage A)
            </Badge>
          );
        }
        return (
          <Badge variant="outline" className="text-slate-400 border-dashed text-xs">
            Unmapped
          </Badge>
        );
      },
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => {
        const s = row.original.status;
        if (s === "active") {
          return (
            <Badge className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 text-xs">
              Active
            </Badge>
          );
        }
        if (s === "suspended") {
          return (
            <Badge variant="secondary" className="bg-amber-100 text-amber-800 text-xs">
              Suspended
            </Badge>
          );
        }
        return (
          <Badge variant="outline" className="text-rose-600 border-rose-200 text-xs">
            Withdrawn
          </Badge>
        );
      },
    },
    {
      id: "period_reporting_status",
      header: "Period Reporting",
      cell: ({ row }) => {
        const p = resolvePeriodForAssignment(row.original);
        if (!p) {
          return <span className="text-xs text-muted-foreground italic">No schedule</span>;
        }
        const isReported = p.status === "published";
        const customName = periodCustomNameMap[p.period_label];
        const pTitle = `${customName ? `${p.period_label} (${customName})` : p.period_label}: ${p.start_date} → ${p.end_date}`;
        return isReported ? (
          <div className="space-y-0.5" title={pTitle}>
            <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[11px] gap-1">
              <CheckCircle className="h-3 w-3" />
              Reported
            </Badge>
            <div className="text-[10px] text-muted-foreground font-mono">
              {customName || p.period_label}
            </div>
          </div>
        ) : (
          <div className="space-y-0.5" title={pTitle}>
            <Badge
              variant="outline"
              className="bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border-rose-300 dark:border-rose-800 text-[11px]"
            >
              Not Reported
            </Badge>
            <div className="text-[10px] text-muted-foreground font-mono">
              {customName || p.period_label}
            </div>
          </div>
        );
      },
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => {
        const a = row.original;
        return (
          <div className="flex items-center justify-end gap-1.5">
            {a.region && (
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  setConfiguringRegion({
                    regionId: a.region!.region_id,
                    regionName: a.region!.name,
                    regionCode: a.region!.code,
                  })
                }
                className="text-xs h-8 px-2 border-slate-300 text-slate-700 dark:text-slate-300 hover:bg-slate-100 flex items-center gap-1"
                title="Configure Regional Reporting Method (Form vs Node Mapping)"
              >
                <Settings className="h-3.5 w-3.5 text-slate-500" />
                Configure Method
              </Button>
            )}

            {(() => {
              const hasTargets = Boolean(
                a.period_targets &&
                Object.keys(a.period_targets).length > 0 &&
                Object.values(a.period_targets).some(
                  (v) => v !== null && v !== undefined && !isNaN(Number(v)) && Number(v) > 0
                )
              );
              return (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setManagingPeriodTargetsAssignment(a)}
                  className={`text-xs h-8 px-2 flex items-center gap-1 ${
                    hasTargets
                      ? "border-blue-300 text-blue-700 dark:text-blue-400 dark:border-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950 font-medium"
                      : "border-emerald-300 text-emerald-800 dark:text-emerald-400 dark:border-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950"
                  }`}
                  title={hasTargets ? "Update Monthly Targets (Existing breakdown configured)" : "Configure Monthly Targets"}
                >
                  <CalendarRange
                    className={`h-3.5 w-3.5 ${
                      hasTargets ? "text-blue-600 dark:text-blue-400" : "text-emerald-600 dark:text-emerald-400"
                    }`}
                  />
                  <span>{hasTargets ? "Update Targets" : "Set Targets"}</span>
                </Button>
              );
            })()}

            <Button
              variant="outline"
              size="sm"
              onClick={() => setSubmittingDirectFormAssignment(a)}
              className="text-xs h-8 px-2 border-indigo-300 text-indigo-700 dark:text-indigo-400 dark:border-indigo-700 hover:bg-indigo-50 dark:hover:bg-indigo-950 flex items-center gap-1 font-medium"
              title="Record / Update Direct KPI Submission (Target, Achievement & Narration)"
            >
              <FileText className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>Report Submission</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setManagingLockAssignment(a)}
              className="text-xs h-8 px-2 border-amber-300 text-amber-800 dark:text-amber-400 dark:border-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950 flex items-center gap-1"
              title="Manage Period Windows & Locks"
            >
              <Lock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              Windows / Lock
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={() => handleOpenEdit(a)}
              className="h-8 w-8 text-slate-600 hover:text-slate-900"
              title="Edit Assignment Rules"
            >
              <Edit className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              disabled={isDeleting}
              onClick={() => handleDeleteAssignment(a)}
              className="h-8 w-8 text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              title="Remove Assignment"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        );
      },
    },
  ], [categoryMap, resolvePeriodForAssignment, periodCustomNameMap]);

  // Filters for TableLayout
  const filters: FilterField[] = [
    {
      key: "region",
      label: "Regional State",
      type: "select",
      placeholder: "All Regional States",
      value: regionFilter,
      onChange: setRegionFilter,
      options: [
        { label: "All Regional States", value: "all" },
        ...regions.map((r) => ({ label: r.name, value: r.region_id })),
      ],
    },
    {
      key: "reportingPeriod",
      label: "Reporting Month",
      type: "select",
      placeholder: "This Month (Current)",
      value: periodFilter,
      onChange: setPeriodFilter,
      options: [
        { label: "This Month (Current)", value: "current_month" },
        { label: "Past Month (Previous)", value: "past_month" },
        ...availablePeriodOptions.map((p) => ({
          label: `${periodCustomNameMap[p.label] ? `${p.label} — ${periodCustomNameMap[p.label]}` : p.label} (${p.start_date})`,
          value: p.label,
        })),
      ],
    },
    {
      key: "reportingStatus",
      label: "Reporting Status",
      type: "select",
      placeholder: "All Reporting Statuses",
      value: reportingStatusFilter,
      onChange: setReportingStatusFilter,
      options: [
        { label: "All Reporting Statuses", value: "all" },
        { label: "Reported", value: "reported" },
        { label: "Not Reported", value: "not_reported" },
      ],
    },
    {
      key: "status",
      label: "Assignment Status",
      type: "select",
      placeholder: "All Statuses",
      value: statusFilter,
      onChange: setStatusFilter,
      options: [
        { label: "All Statuses", value: "all" },
        { label: "Active", value: "active" },
        { label: "Suspended", value: "suspended" },
        { label: "Withdrawn", value: "withdrawn" },
      ],
    },
    {
      key: "mandatory",
      label: "Requirement Type",
      type: "select",
      placeholder: "All Types",
      value: mandatoryFilter,
      onChange: setMandatoryFilter,
      options: [
        { label: "All Types", value: "all" },
        { label: "Mandatory Only", value: "mandatory" },
        { label: "Optional Only", value: "optional" },
      ],
    },
  ];

  return (
    <>
      <TableLayout
        title="KPI Assignments & Regional Presets"
        description="Assign national KPIs to regional states, customize per-region annual & period targets, and oversee submission locks."
        filters={filters}
        filterColumnsPerRow={3}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs">
          <div className="flex items-center gap-2">
            <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-xs">
              Reported: {reportingSummary.reported}
            </Badge>
            <Badge
              variant="outline"
              className="bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border-rose-300 text-xs"
            >
              Not Reported: {reportingSummary.notReported}
            </Badge>
          </div>
          <span className="text-[11px] text-muted-foreground">
            Showing monthly submission status for{" "}
            <strong className="text-foreground">
              {periodFilter === "current_month"
                ? "Current Month"
                : periodFilter === "past_month"
                ? "Previous Month"
                : periodCustomNameMap[periodFilter] || periodFilter}
            </strong>
          </span>
        </div>
        <DataTable
          columns={columns}
          data={filteredData}
          isLoading={isLoading}
          isError={isError}
          errorMessage="Failed to load regional assignments."
          onRetry={refetch}
          resetKey={`${searchQuery}-${regionFilter}-${statusFilter}-${mandatoryFilter}-${periodFilter}-${reportingStatusFilter}`}
        />
      </TableLayout>

      {/* Edit Assignment Dialog */}
      <Dialog open={!!editingAssignment} onOpenChange={() => setEditingAssignment(null)}>
        <DialogContent className="w-full max-w-xl sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Edit Regional Assignment</DialogTitle>
          </DialogHeader>

          {editingAssignment && (
            <div className="space-y-4 py-2">
              <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs space-y-1">
                <div>
                  Region: <span className="font-semibold">{editingAssignment.region?.name}</span>
                </div>
                <div>
                  Requirement: <span className="font-semibold">{editingAssignment.requirement?.title}</span>
                </div>
              </div>

              <div>
                <Label htmlFor="edit-status">Assignment Status</Label>
                <Select
                  value={statusDraft}
                  onValueChange={(val: any) => setStatusDraft(val)}
                >
                  <SelectTrigger id="edit-status" className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="suspended">Suspended</SelectItem>
                    <SelectItem value="withdrawn">Withdrawn</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="edit-annual-target">
                  Preset Annual Target ({editingAssignment.requirement?.expected_unit || ""})
                </Label>
                <Input
                  id="edit-annual-target"
                  type="number"
                  placeholder="e.g. 50000"
                  value={annualTargetDraft}
                  onChange={(e) => setAnnualTargetDraft(e.target.value)}
                  className="mt-1 font-mono text-xs"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Preset baseline target for this region. Regional reporting officers will submit period actuals against this target.
                </p>
              </div>

              <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 pt-3">
                <Label htmlFor="edit-mandatory" className="text-sm font-semibold">
                  Mandatory Reporting
                </Label>
                <Switch
                  id="edit-mandatory"
                  checked={isMandatoryDraft}
                  onCheckedChange={setIsMandatoryDraft}
                />
              </div>

              <div>
                <Label htmlFor="edit-notes">Notes / Instructions</Label>
                <Textarea
                  id="edit-notes"
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  rows={2}
                  className="mt-1"
                />
              </div>

              {/* Reporting Phase Submission Window Override */}
              <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <Label className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <CalendarRange className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Custom Reporting Phase Override</span>
                    </Label>
                    <p className="text-[10px] text-slate-500">
                      Override the global schedule window specifically for this regional assignment.
                    </p>
                  </div>
                  <Switch
                    checked={isCustomPhaseDraft}
                    onCheckedChange={setIsCustomPhaseDraft}
                  />
                </div>

                {isCustomPhaseDraft && (
                  <div className="p-3 bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/40 rounded-lg space-y-2.5">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <Label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          Opens (Days Before End)
                        </Label>
                        <Input
                          type="number"
                          min="0"
                          max="60"
                          value={customOpenDaysBeforeDraft}
                          onChange={(e) => setCustomOpenDaysBeforeDraft(e.target.value)}
                          className="h-7 text-xs font-mono font-bold mt-1"
                        />
                      </div>
                      <div>
                        <Label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          Grace Period (Days After End)
                        </Label>
                        <Input
                          type="number"
                          min="0"
                          max="60"
                          value={customCloseDaysAfterDraft}
                          onChange={(e) => setCustomCloseDaysAfterDraft(e.target.value)}
                          className="h-7 text-xs font-mono font-bold mt-1"
                        />
                      </div>
                    </div>
                    <div>
                      <Label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        Override Reason / Notes
                      </Label>
                      <Input
                        type="text"
                        placeholder="e.g. Extended buffer requested for remote field verification"
                        value={customPhaseNotesDraft}
                        onChange={(e) => setCustomPhaseNotesDraft(e.target.value)}
                        className="h-7 text-xs mt-1"
                      />
                    </div>
                  </div>
                )}
              </div>

              <DialogFooter className="pt-2">
                <Button variant="outline" onClick={() => setEditingAssignment(null)}>
                  Cancel
                </Button>
                <Button
                  onClick={handleSaveEdit}
                  disabled={isUpdating}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  {isUpdating ? "Saving..." : "Save Changes"}
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Regional Reporting Method Config Modal */}
      {configuringRegion && (
        <RegionalReportingMethodConfigModal
          isOpen={!!configuringRegion}
          onClose={() => setConfiguringRegion(null)}
          regionId={configuringRegion.regionId}
          regionName={configuringRegion.regionName}
          regionCode={configuringRegion.regionCode}
        />
      )}

      {/* Period Lock Override Modal */}
      {managingLockAssignment && (
        <PeriodLockOverrideModal
          isOpen={!!managingLockAssignment}
          onClose={() => setManagingLockAssignment(null)}
          assignment={managingLockAssignment}
        />
      )}

      {/* Monthly Division & Period Targets Config Modal */}
      {managingPeriodTargetsAssignment && (
        <PeriodTargetsConfigModal
          isOpen={!!managingPeriodTargetsAssignment}
          onClose={() => setManagingPeriodTargetsAssignment(null)}
          assignment={managingPeriodTargetsAssignment}
        />
      )}

      {/* Federal Direct KPI Report Submission Modal */}
      {submittingDirectFormAssignment && submittingDirectFormAssignment.region && (
        <RegionalDirectFormModal
          isOpen={!!submittingDirectFormAssignment}
          onClose={() => setSubmittingDirectFormAssignment(null)}
          assignment={submittingDirectFormAssignment}
          regionId={submittingDirectFormAssignment.region.region_id}
          isFederalOverride={true}
        />
      )}
    </>
  );
}

"use client";

import { useState, useMemo } from "react";
import { ColumnDef } from "@tanstack/react-table";
import { Plus, Edit, Trash2, Clock, CheckCircle2 } from "lucide-react";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  GclFrequency,
  useGetGclFrequenciesQuery,
  useCreateGclFrequencyMutation,
  useUpdateGclFrequencyMutation,
  useDeleteGclFrequencyMutation,
} from "@/redux/api/gclApi";
import type { ActionButton } from "@/types/tableLayout";

const DEFAULT_MONTHLY_EC_LABELS = [
  "Hamle",
  "Nehase & Pagume",
  "Meskerem",
  "Tikimt",
  "Hidar",
  "Tahsas",
  "Tir",
  "Yekatit",
  "Megabit",
  "Miyazya",
  "Ginbot",
  "Sene",
];

function getDivisionSpec(code: string, intervalDays: string): { count: number; defaultPrefix: string } | null {
  const c = String(code || "").trim().toLowerCase();
  const days = Number(intervalDays || 0);
  // Daily, weekly, and custom frequencies do not use fixed division naming
  if (c === "daily" || days === 1 || c === "weekly" || days === 7) return null;
  if (c === "monthly" || days === 30) return { count: 12, defaultPrefix: "Month" };
  if (c === "quarterly" || days === 90) return { count: 4, defaultPrefix: "Quarter" };
  if (c === "semi_annual" || c === "biannual" || days === 180) return { count: 2, defaultPrefix: "Half" };
  if (c === "annual" || days >= 360) return { count: 1, defaultPrefix: "Year" };
  return null;
}

export default function GclFrequenciesConfigView() {
  const { data: frequencies = [], isLoading, refetch } = useGetGclFrequenciesQuery();
  const [createFreq, { isLoading: isCreating }] = useCreateGclFrequencyMutation();
  const [updateFreq, { isLoading: isUpdating }] = useUpdateGclFrequencyMutation();
  const [deleteFreq] = useDeleteGclFrequencyMutation();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<GclFrequency | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [intervalDays, setIntervalDays] = useState("1");
  const [openDaysBefore, setOpenDaysBefore] = useState("0");
  const [closeDaysAfter, setCloseDaysAfter] = useState("1");
  const [allowGrace, setAllowGrace] = useState(true);
  const [phaseDesc, setPhaseDesc] = useState("");
  const [divisionLabels, setDivisionLabels] = useState<string[]>([]);
  const [isActive, setIsActive] = useState(true);

  const divisionSpec = useMemo(() => {
    // Custom creation (not editing an existing standard code and code doesn't match standard) skips fixed divisions
    return getDivisionSpec(code, intervalDays);
  }, [code, intervalDays]);

  const syncDivisionArray = (nextCode: string, nextInterval: string, currentLabels: string[]) => {
    const spec = getDivisionSpec(nextCode, nextInterval);
    if (!spec) {
      setDivisionLabels([]);
      return;
    }
    const next = Array.from({ length: spec.count }, (_, idx) =>
      currentLabels[idx] ||
      (spec.count === 12
        ? DEFAULT_MONTHLY_EC_LABELS[idx]
        : spec.count === 1
        ? "Annual"
        : `${spec.defaultPrefix} ${idx + 1}`)
    );
    setDivisionLabels(next);
  };

  const openCreate = () => {
    setEditing(null);
    setCode("");
    setName("");
    setIntervalDays("1");
    setOpenDaysBefore("0");
    setCloseDaysAfter("1");
    setAllowGrace(true);
    setPhaseDesc("");
    setDivisionLabels([]);
    setIsActive(true);
    setModalOpen(true);
  };

  const openEdit = (f: GclFrequency) => {
    setEditing(f);
    setCode(f.code);
    setName(f.name);
    const intervalStr = f.interval_days !== null && f.interval_days !== undefined ? String(f.interval_days) : "";
    setIntervalDays(intervalStr);
    setOpenDaysBefore(String(f.reporting_phase_open_days_before ?? 0));
    setCloseDaysAfter(String(f.reporting_phase_close_days_after ?? 1));
    setAllowGrace(Boolean(f.allow_grace_period));
    setPhaseDesc(f.phase_description || "");
    setIsActive(f.is_active);
    syncDivisionArray(f.code, intervalStr, f.division_labels_json || []);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        code,
        name,
        interval_days: intervalDays === "" ? null : Number(intervalDays),
        reporting_phase_open_days_before: Number(openDaysBefore || 0),
        reporting_phase_close_days_after: Number(closeDaysAfter || 0),
        allow_grace_period: allowGrace,
        phase_description: phaseDesc || null,
        division_labels_json: divisionSpec ? divisionLabels : [],
        is_active: isActive,
      };
      if (editing) {
        await updateFreq({ frequencyId: editing.frequency_id, data: payload }).unwrap();
        actionFeedback.success("Reporting frequency updated.");
      } else {
        await createFreq(payload).unwrap();
        actionFeedback.success("Reporting frequency created.");
      }
      setModalOpen(false);
      refetch();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to save reporting frequency.");
    }
  };

  const columns: ColumnDef<GclFrequency>[] = [
    {
      accessorKey: "name",
      header: "Custom Frequency Name",
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-xs">{row.original.name}</p>
          <p className="text-[11px] font-mono text-muted-foreground">{row.original.code}</p>
        </div>
      ),
    },
    {
      accessorKey: "interval_days",
      header: "Interval",
      cell: ({ row }) => (
        <span className="text-xs font-mono">
          {row.original.interval_days ? `${row.original.interval_days} day(s)` : "Custom"}
        </span>
      ),
    },
    {
      id: "divisions",
      header: "Divisions",
      cell: ({ row }) => {
        const f = row.original;
        const c = String(f.code || "").toLowerCase();
        if (c === "daily" || f.interval_days === 1) {
          return <span className="text-xs text-muted-foreground">Day 1, Day 2, ...</span>;
        }
        if (c === "weekly" || f.interval_days === 7) {
          return <span className="text-xs text-muted-foreground">Week 1, Week 2, ...</span>;
        }
        const labels = f.division_labels_json || [];
        if (labels.length > 0) {
          return (
            <span className="text-xs text-muted-foreground">
              {labels.length} custom ({labels.slice(0, 2).join(", ")}{labels.length > 2 ? ", ..." : ""})
            </span>
          );
        }
        return <span className="text-xs text-muted-foreground">Default</span>;
      },
    },
    {
      id: "window_rule",
      header: "Reporting Window Rule",
      cell: ({ row }) => {
        const f = row.original;
        return (
          <div className="text-xs space-y-0.5">
            <div className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-primary" />
              <span>
                Opens <strong>{f.reporting_phase_open_days_before}d</strong> before &middot; Grace{" "}
                <strong>{f.allow_grace_period ? `+${f.reporting_phase_close_days_after}d` : "Disabled"}</strong>
              </span>
            </div>
            {f.phase_description && (
              <p className="text-[11px] text-muted-foreground line-clamp-1">{f.phase_description}</p>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: "is_active",
      header: "Status",
      cell: ({ row }) => (
        <Badge variant={row.original.is_active ? "default" : "secondary"}>
          {row.original.is_active ? "Active" : "Inactive"}
        </Badge>
      ),
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => (
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => openEdit(row.original)} title="Configure Frequency">
            <Edit className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0 text-destructive"
            onClick={async () => {
              if (await actionFeedback.confirm(`Delete frequency "${row.original.name}"?`, { destructive: true })) {
                try {
                  await deleteFreq(row.original.frequency_id).unwrap();
                  actionFeedback.success("Frequency deleted.");
                  refetch();
                } catch (err: any) {
                  actionFeedback.error(err?.data?.message || "Cannot delete frequency in use.");
                }
              }
            }}
            title="Delete"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ),
    },
  ];

  const actions: ActionButton[] = [
    {
      label: "New Frequency",
      icon: <Plus className="h-4 w-4" />,
      variant: "default",
      onClick: openCreate,
    },
  ];

  return (
    <div className="space-y-4">
      <TableLayout
        title="GCL Reporting Frequency & Window Configuration"
        description="Customize frequency names, division labels (Monthly 12, Quarterly 4, Semi-Annual 2, Annual 1), and reporting window rules."
        actions={actions}
      >
        <DataTable columns={columns} data={frequencies} isLoading={isLoading} defaultPageSize={10} />
      </TableLayout>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-[560px] max-h-[88vh] overflow-y-auto">
          <form onSubmit={handleSave} className="space-y-3">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-primary" />
                {editing ? "Configure Reporting Frequency" : "New Reporting Frequency"}
              </DialogTitle>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Code *</Label>
                <Input
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value);
                    syncDivisionArray(e.target.value, intervalDays, divisionLabels);
                  }}
                  disabled={Boolean(editing)}
                  required
                  className="h-9 text-xs font-mono"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Interval (Days)</Label>
                <Input
                  type="number"
                  min={1}
                  value={intervalDays}
                  onChange={(e) => {
                    setIntervalDays(e.target.value);
                    syncDivisionArray(code, e.target.value, divisionLabels);
                  }}
                  className="h-9 text-xs"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Custom Frequency Name *</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} required className="h-9 text-xs" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Open Days Before Period Start</Label>
                <Input type="number" min={0} value={openDaysBefore} onChange={(e) => setOpenDaysBefore(e.target.value)} className="h-9 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Grace Days After Period End</Label>
                <Input type="number" min={0} value={closeDaysAfter} onChange={(e) => setCloseDaysAfter(e.target.value)} disabled={!allowGrace} className="h-9 text-xs" />
              </div>
            </div>
            <div className="flex items-center gap-6 text-xs pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={allowGrace} onChange={(e) => setAllowGrace(e.target.checked)} />
                Allow Grace Period
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
                Active
              </label>
            </div>

            {divisionSpec && (
              <div className="space-y-2 border rounded-lg p-3 bg-muted/20">
                <Label className="text-xs font-semibold">
                  Custom Division Names ({divisionSpec.count} divisions)
                </Label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {divisionLabels.map((lbl, idx) => (
                    <Input
                      key={idx}
                      value={lbl}
                      onChange={(e) => {
                        const next = [...divisionLabels];
                        next[idx] = e.target.value;
                        setDivisionLabels(next);
                      }}
                      placeholder={`${divisionSpec.defaultPrefix} ${idx + 1}`}
                      className="h-8 text-xs"
                    />
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1">
              <Label className="text-xs">Window Rule Description</Label>
              <Textarea value={phaseDesc} onChange={(e) => setPhaseDesc(e.target.value)} rows={2} className="text-xs" />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={isCreating || isUpdating}>
                {editing ? "Save Configuration" : "Create Frequency"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useAssignShortTermKpiMutation,
  useUpdateShortTermAssignmentMutation,
} from "@/redux/api/shortTermPlanApi";
import type {
  ShortTermEvaluationMode,
  ShortTermFrequency,
  ShortTermKpi,
} from "@/redux/types/shortTermPlan";
import { Building2, Check, GitBranch, Search, Users, X } from "lucide-react";
import { toast } from "sonner";

interface AssignShortTermKpiModalProps {
  kpi: ShortTermKpi | null;
  planId: string;
  defaultSectorId?: string;
  sectors: Array<{ government_structure_id: string; name: string }>;
  departments: Array<{
    internal_structure_id: string;
    name: string;
    government_structure_id: string;
    level?: number;
    parent_id?: string | null;
  }>;
  users: Array<{
    user_id: string;
    full_name: string;
    email: string;
    government_structure_id?: string | null;
    internal_structure_id?: string | null;
  }>;
  onClose: () => void;
}

export function AssignShortTermKpiModal({
  kpi,
  planId,
  defaultSectorId = "",
  sectors,
  departments,
  users,
  onClose,
}: AssignShortTermKpiModalProps) {
  const [assignKpi, { isLoading: isAssigning }] = useAssignShortTermKpiMutation();
  const [updateAssignment, { isLoading: isUpdatingAssignment }] = useUpdateShortTermAssignmentMutation();

  const existingAssignment = kpi?.assignments?.[0] || null;
  const isUpdating = Boolean(existingAssignment);
  const isSaving = isAssigning || isUpdatingAssignment;

  const [selectedSectorId, setSelectedSectorId] = useState<string>(defaultSectorId);
  const [selectedDeptIds, setSelectedDeptIds] = useState<string[]>([]);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [deptSearch, setDeptSearch] = useState<string>("");
  const [userSearch, setUserSearch] = useState<string>("");
  const [allocatedTarget, setAllocatedTarget] = useState<string>("");
  const [evalModeOverride, setEvalModeOverride] = useState<"" | ShortTermEvaluationMode>("");
  const [freqOverride, setFreqOverride] = useState<"" | ShortTermFrequency>("");

  // Constrain available sectors to Mother Sector and its children
  const allowedSectors = useMemo(() => {
    if (!defaultSectorId) return sectors;
    const directMatch = sectors.find((s) => s.government_structure_id === defaultSectorId);
    const childMatches = sectors.filter((s: any) => s.parent_id === defaultSectorId);
    const combined = directMatch ? [directMatch, ...childMatches] : sectors;
    return combined.length > 0 ? combined : sectors;
  }, [sectors, defaultSectorId]);

  useEffect(() => {
    if (!kpi) return;
    setDeptSearch("");
    setUserSearch("");
    if (existingAssignment) {
      const initSector =
        existingAssignment.government_structure_id ||
        defaultSectorId ||
        sectors[0]?.government_structure_id ||
        "";
      setSelectedSectorId(initSector);

      const initDepts =
        existingAssignment.internal_structure_ids && existingAssignment.internal_structure_ids.length > 0
          ? existingAssignment.internal_structure_ids
          : existingAssignment.internal_structure_id
          ? [existingAssignment.internal_structure_id]
          : [];
      const initUsers =
        existingAssignment.assigned_user_ids && existingAssignment.assigned_user_ids.length > 0
          ? existingAssignment.assigned_user_ids
          : existingAssignment.assigned_user_id
          ? [existingAssignment.assigned_user_id]
          : [];

      setSelectedDeptIds(initDepts);
      setSelectedUserIds(initUsers);

      const targetVal = existingAssignment.allocated_target ?? kpi.total_target;
      setAllocatedTarget(targetVal !== null && targetVal !== undefined ? String(targetVal) : "");
      setEvalModeOverride(existingAssignment.evaluation_mode_override || "");
      setFreqOverride(existingAssignment.reporting_frequency_override || "");
    } else {
      const initSector = defaultSectorId || sectors[0]?.government_structure_id || "";
      setSelectedSectorId(initSector);
      setSelectedDeptIds([]);
      setSelectedUserIds([]);
      setAllocatedTarget(kpi.total_target !== null && kpi.total_target !== undefined ? String(kpi.total_target) : "");
      setEvalModeOverride("");
      setFreqOverride("");
    }
  }, [kpi, existingAssignment, defaultSectorId, sectors]);

  // Departments scoped to selected Sector
  const sectorDepartments = useMemo(() => {
    if (!selectedSectorId) return [];
    return departments.filter((d) => d.government_structure_id === selectedSectorId);
  }, [departments, selectedSectorId]);

  const deptNameById = useMemo(() => {
    const map = new Map<string, string>();
    departments.forEach((d) => map.set(d.internal_structure_id, d.name));
    return map;
  }, [departments]);

  const filteredDepartments = useMemo(() => {
    const q = deptSearch.trim().toLowerCase();
    if (!q) return sectorDepartments;
    return sectorDepartments.filter((d) => d.name.toLowerCase().includes(q));
  }, [sectorDepartments, deptSearch]);

  // Users aggregated across selected Sector -> ALL selected Departments
  const aggregatedUsers = useMemo(() => {
    const deptSet = new Set(selectedDeptIds);
    return users.filter((u) => {
      if (selectedSectorId && u.government_structure_id && u.government_structure_id !== selectedSectorId) {
        return false;
      }
      if (deptSet.size > 0) {
        return Boolean(u.internal_structure_id && deptSet.has(u.internal_structure_id));
      }
      return true;
    });
  }, [users, selectedSectorId, selectedDeptIds]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return aggregatedUsers;
    return aggregatedUsers.filter(
      (u) =>
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.internal_structure_id && (deptNameById.get(u.internal_structure_id) || "").toLowerCase().includes(q))
    );
  }, [aggregatedUsers, userSearch, deptNameById]);

  const handleSectorChange = (sectorId: string) => {
    setSelectedSectorId(sectorId);
    setSelectedDeptIds([]);
    setSelectedUserIds([]);
  };

  const toggleDept = (deptId: string) => {
    setSelectedDeptIds((prev) => {
      const next = prev.includes(deptId) ? prev.filter((id) => id !== deptId) : [...prev, deptId];
      if (next.length > 0) {
        const nextSet = new Set(next);
        setSelectedUserIds((prevUsers) =>
          prevUsers.filter((uid) => {
            const u = users.find((x) => x.user_id === uid);
            return Boolean(u?.internal_structure_id && nextSet.has(u.internal_structure_id));
          })
        );
      }
      return next;
    });
  };

  const toggleUser = (userId: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kpi) return;
    if (!selectedSectorId) {
      toast.error("Please select a Sector first");
      return;
    }

    if (selectedDeptIds.length === 0 && selectedUserIds.length === 0) {
      toast.error("Please select at least one Department or specific User");
      return;
    }

    // Derive departments from selected users if no departments were explicitly picked
    let finalDeptIds = [...selectedDeptIds];
    if (finalDeptIds.length === 0 && selectedUserIds.length > 0) {
      const derived = new Set<string>();
      selectedUserIds.forEach((uid) => {
        const u = users.find((x) => x.user_id === uid);
        if (u?.internal_structure_id) derived.add(u.internal_structure_id);
      });
      finalDeptIds = Array.from(derived);
    }

    const selectedUserObjs = users.filter((u) => selectedUserIds.includes(u.user_id));
    const selectedDeptObjs = departments.filter((d) => finalDeptIds.includes(d.internal_structure_id));

    const assigneeLabel =
      selectedUserObjs.length > 0
        ? selectedUserObjs.map((u) => u.full_name).join(", ")
        : selectedDeptObjs.map((d) => d.name).join(", ");

    const payload = {
      government_structure_id: selectedSectorId,
      internal_structure_id: finalDeptIds[0] || null,
      internal_structure_ids: finalDeptIds,
      assigned_user_id: selectedUserIds[0] || null,
      assigned_user_ids: selectedUserIds,
      assignee_label: assigneeLabel.slice(0, 255),
      allocated_target: allocatedTarget !== "" ? Number(allocatedTarget) : null,
      evaluation_mode_override: evalModeOverride || null,
      reporting_frequency_override: freqOverride || null,
    };

    try {
      if (existingAssignment) {
        await updateAssignment({
          assignmentId: existingAssignment.assignment_id,
          planId,
          ...payload,
        }).unwrap();
        toast.success(
          selectedUserIds.length > 0
            ? `Assignment updated (${selectedUserIds.length} user${selectedUserIds.length > 1 ? "s" : ""})`
            : `Assignment updated (${finalDeptIds.length} department${finalDeptIds.length > 1 ? "s" : ""})`
        );
      } else {
        await assignKpi({
          kpiId: kpi.short_term_kpi_id,
          planId,
          ...payload,
        }).unwrap();
        toast.success(
          selectedUserIds.length > 0
            ? `KPI assigned to ${selectedUserIds.length} user${selectedUserIds.length > 1 ? "s" : ""}`
            : `KPI assigned to ${finalDeptIds.length} department${finalDeptIds.length > 1 ? "s" : ""}`
        );
      }
      onClose();
    } catch (err: any) {
      toast.error(err?.data?.message || (isUpdating ? "Failed to update assignment" : "Failed to assign KPI"));
    }
  };

  return (
    <Dialog open={!!kpi} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-3xl w-[95vw] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-emerald-600" />
            <span>
              {isUpdating ? "Update Assignment" : "Assign Short-Term KPI"} {kpi ? `(${kpi.code})` : ""}
            </span>
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Step 1: Sector Selection */}
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 dark:bg-emerald-950/20 p-3 space-y-2">
            <Label className="text-xs font-semibold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5" />
              Step 1 — Target Sector *
            </Label>
            <Select value={selectedSectorId} onValueChange={handleSectorChange}>
              <SelectTrigger className="bg-white dark:bg-slate-900">
                <SelectValue placeholder="Select Sector" />
              </SelectTrigger>
              <SelectContent>
                {allowedSectors.map((s) => (
                  <SelectItem key={s.government_structure_id} value={s.government_structure_id}>
                    {s.name} {s.government_structure_id === defaultSectorId ? "(Mother Sector)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Step 2A: Multi-Department Selection */}
          <div className="rounded-lg border border-border p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5 text-primary" />
                Step 2 — Assign Department(s) ({selectedDeptIds.length} selected)
              </Label>
              <div className="flex items-center gap-2">
                {sectorDepartments.length > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 text-[11px]"
                    onClick={() => setSelectedDeptIds(sectorDepartments.map((d) => d.internal_structure_id))}
                  >
                    Select All
                  </Button>
                )}
                {selectedDeptIds.length > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 text-[11px] text-rose-600"
                    onClick={() => setSelectedDeptIds([])}
                  >
                    Clear
                  </Button>
                )}
              </div>
            </div>

            {selectedDeptIds.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {selectedDeptIds.map((id) => (
                  <Badge key={id} variant="secondary" className="text-[11px] gap-1 pr-1">
                    <span>{deptNameById.get(id) || id}</span>
                    <button type="button" onClick={() => toggleDept(id)} className="hover:text-rose-600">
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            )}

            <div className="relative">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
              <Input
                value={deptSearch}
                onChange={(e) => setDeptSearch(e.target.value)}
                placeholder="Search departments in selected sector..."
                className="pl-8 h-8 text-xs"
              />
            </div>

            <div className="max-h-40 overflow-y-auto rounded-md border divide-y">
              {filteredDepartments.length === 0 ? (
                <div className="p-3 text-xs text-muted-foreground text-center">
                  No departments found for the selected sector.
                </div>
              ) : (
                filteredDepartments.map((d) => {
                  const checked = selectedDeptIds.includes(d.internal_structure_id);
                  return (
                    <button
                      key={d.internal_structure_id}
                      type="button"
                      onClick={() => toggleDept(d.internal_structure_id)}
                      className={`w-full flex items-center justify-between px-3 py-2 text-left text-xs transition-colors hover:bg-muted/60 ${
                        checked ? "bg-primary/5 font-semibold" : ""
                      }`}
                    >
                      <span className="truncate pr-2">{d.name}</span>
                      <span
                        className={`h-4 w-4 rounded border flex items-center justify-center shrink-0 ${
                          checked ? "bg-primary border-primary text-primary-foreground" : "border-slate-300"
                        }`}
                      >
                        {checked && <Check className="h-3 w-3" />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Step 2B: Multi-User Selection (aggregated across selected departments) */}
          <div className="rounded-lg border border-border p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <Label className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-primary" />
                  Step 3 — Specific User(s) (Optional · {selectedUserIds.length} selected)
                </Label>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {selectedUserIds.length === 0
                    ? "Default: all users in the selected department(s) can access and report."
                    : "Restricted: ONLY the selected user(s) can access and report."}
                </p>
              </div>
              {selectedUserIds.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-[11px] text-rose-600"
                  onClick={() => setSelectedUserIds([])}
                >
                  Clear Users
                </Button>
              )}
            </div>

            {selectedUserIds.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {selectedUserIds.map((uid) => {
                  const u = users.find((x) => x.user_id === uid);
                  return (
                    <Badge key={uid} variant="default" className="text-[11px] gap-1 pr-1">
                      <span>{u?.full_name || uid}</span>
                      <button type="button" onClick={() => toggleUser(uid)} className="hover:opacity-80">
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  );
                })}
              </div>
            )}

            <div className="relative">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
              <Input
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder={
                  selectedDeptIds.length > 0
                    ? `Search users across ${selectedDeptIds.length} selected department(s)...`
                    : "Search users in sector..."
                }
                className="pl-8 h-8 text-xs"
              />
            </div>

            <div className="max-h-44 overflow-y-auto rounded-md border divide-y">
              {filteredUsers.length === 0 ? (
                <div className="p-3 text-xs text-muted-foreground text-center">
                  No users found in the selected department(s).
                </div>
              ) : (
                filteredUsers.map((u) => {
                  const checked = selectedUserIds.includes(u.user_id);
                  const dName = u.internal_structure_id ? deptNameById.get(u.internal_structure_id) : null;
                  return (
                    <button
                      key={u.user_id}
                      type="button"
                      onClick={() => toggleUser(u.user_id)}
                      className={`w-full flex items-center justify-between px-3 py-2 text-left text-xs transition-colors hover:bg-muted/60 ${
                        checked ? "bg-primary/5 font-semibold" : ""
                      }`}
                    >
                      <div className="min-w-0 pr-2">
                        <div className="truncate">{u.full_name}</div>
                        <div className="text-[10px] text-muted-foreground truncate">
                          {u.email}
                          {dName ? ` · ${dName}` : ""}
                        </div>
                      </div>
                      <span
                        className={`h-4 w-4 rounded border flex items-center justify-center shrink-0 ${
                          checked ? "bg-primary border-primary text-primary-foreground" : "border-slate-300"
                        }`}
                      >
                        {checked && <Check className="h-3 w-3" />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Step 4: Target & Evaluation Overrides */}
          <div className="grid grid-cols-3 gap-3 pt-1 border-t">
            <div>
              <Label className="text-xs">Allocated Target</Label>
              <Input
                type="number"
                step="any"
                value={allocatedTarget}
                onChange={(e) => setAllocatedTarget(e.target.value)}
              />
            </div>
            <div>
              <Label className="text-xs">Eval Mode</Label>
              <Select
                value={evalModeOverride || "__default__"}
                onValueChange={(v) =>
                  setEvalModeOverride(v === "__default__" ? "" : (v as ShortTermEvaluationMode))
                }
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__default__">Use KPI Default</SelectItem>
                  <SelectItem value="number">Number</SelectItem>
                  <SelectItem value="percentage">Percentage (%)</SelectItem>
                  <SelectItem value="frequency">Frequency</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Frequency</Label>
              <Select
                value={freqOverride || "__default__"}
                onValueChange={(v) =>
                  setFreqOverride(v === "__default__" ? "" : (v as ShortTermFrequency))
                }
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__default__">Use KPI Default</SelectItem>
                  <SelectItem value="monthly">Monthly</SelectItem>
                  <SelectItem value="weekly">Weekly</SelectItem>
                  <SelectItem value="daily">Daily</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving
                ? isUpdating
                  ? "Updating..."
                  : "Assigning..."
                : isUpdating
                  ? "Update Assignment"
                  : "Confirm Assignment"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

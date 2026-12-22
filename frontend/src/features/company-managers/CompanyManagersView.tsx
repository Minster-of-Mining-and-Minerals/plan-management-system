"use client";

import { useEffect, useState } from "react";
import { ShieldCheck, UserPlus, UserMinus, Lock, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SortableTableHead } from "@/components/common/SortableTableHead";
import { TableSortBar } from "@/components/common/TableSortBar";
import { useTableSorting } from "@/utils/tableSortUtils";
import { ActiveStatusBadge } from "@/components/ui/active-status-badge";
import { actionFeedback } from "@/components/action-feedback";
import Loading01 from "@/features/template/component/Loading/Loading01";
import {
  useGetCompanyManagersQuery,
  useSearchCompanyManagerCandidatesQuery,
  useAddCompanyManagersMutation,
  useRemoveCompanyManagerMutation,
  type CompanyManagerMember,
} from "@/redux/api/companyManagerApi";
import { CompanySupportActivity } from "./CompanySupportActivity";

function useDebounced(value: string, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

function AddManagersDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [search, setSearch] = useState("");
  const debounced = useDebounced(search);
  const [selected, setSelected] = useState<Record<string, CompanyManagerMember>>({});
  const { data: candidates = [], isFetching } = useSearchCompanyManagerCandidatesQuery(debounced, { skip: !open });
  const [addManagers, { isLoading }] = useAddCompanyManagersMutation();

  const toggle = (u: CompanyManagerMember) =>
    setSelected((prev) => {
      const next = { ...prev };
      if (next[u.user_id]) delete next[u.user_id];
      else next[u.user_id] = u;
      return next;
    });

  const close = () => {
    setSelected({});
    setSearch("");
    onOpenChange(false);
  };

  const submit = async () => {
    const ids = Object.keys(selected);
    if (!ids.length) return;
    try {
      const res = await addManagers(ids).unwrap();
      actionFeedback.success(`${res.added} company manager(s) added.`);
      close();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to add company managers.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Add company managers</DialogTitle>
          <DialogDescription>
            Only active federal staff accounts can be added. They get full company management for all companies.
          </DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search by name or email"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="max-h-80 overflow-y-auto rounded-md border border-border">
          {isFetching ? (
            <p className="p-6 text-center text-sm text-muted-foreground">Searching…</p>
          ) : candidates.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">No federal accounts found.</p>
          ) : (
            <Table>
              <TableBody>
                {candidates.map((u) => (
                  <TableRow key={u.user_id} className="cursor-pointer" onClick={() => toggle(u)}>
                    <TableCell className="w-10">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-primary"
                        checked={!!selected[u.user_id]}
                        onChange={() => toggle(u)}
                        onClick={(e) => e.stopPropagation()}
                        aria-label={`Select ${u.full_name}`}
                      />
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{u.full_name}</div>
                      <div className="text-xs text-muted-foreground">{u.email}</div>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {u.government_structure?.name || "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!Object.keys(selected).length || isLoading}>
            <UserPlus className="mr-1 h-4 w-4" />
            Add {Object.keys(selected).length || ""} manager{Object.keys(selected).length === 1 ? "" : "s"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function CompanyManagersView() {
  const { data, isLoading, error } = useGetCompanyManagersQuery();
  const [removeManager, { isLoading: isRemoving }] = useRemoveCompanyManagerMutation();
  const [addOpen, setAddOpen] = useState(false);
  const { sortState, toggleSort, setSort, sortRows } = useTableSorting<CompanyManagerMember>();

  if (isLoading) return <Loading01 />;
  if (error || !data) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-muted-foreground">
          {(error as any)?.data?.message || "Could not load company managers."}
        </CardContent>
      </Card>
    );
  }

  const canManage = data.can_manage_members;

  const remove = async (m: CompanyManagerMember) => {
    if (!confirm(`Remove ${m.full_name} from Company Managers? They lose company management access right away.`)) return;
    try {
      await removeManager(m.user_id).unwrap();
      actionFeedback.success(`${m.full_name} removed from Company Managers.`);
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to remove manager.");
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" /> Company Managers
              <Badge variant="outline" className="ml-1 gap-1 font-normal">
                <Lock className="h-3 w-3" /> Built-in group
              </Badge>
            </CardTitle>
            <CardDescription>
              Federal staff who create, configure, manage and support all companies.
              {canManage
                ? " As Super Admin you add and remove members here."
                : " Only Super Admin can add or remove members."}
            </CardDescription>
          </div>
          {canManage && (
            <Button onClick={() => setAddOpen(true)}>
              <UserPlus className="mr-1 h-4 w-4" /> Add managers
            </Button>
          )}
        </CardHeader>
        <CardContent>
          <TableSortBar
            options={[
              { id: "full_name", label: "Name", mode: "alphabet" },
              { id: "email", label: "Email", mode: "alphabet" },
              { id: "sector", label: "Sector / Department", mode: "alphabet" },
              { id: "is_active", label: "Status", mode: "status" },
            ]}
            sortBy={sortState.key}
            sortOrder={sortState.direction}
            onSortChange={(k, d, m) => setSort(k, d, m)}
          />
          <Table>
            <TableHeader>
              <TableRow>
                <SortableTableHead sortKey="full_name" sortMode="alphabet" sortState={sortState} onSort={toggleSort}>Name</SortableTableHead>
                <SortableTableHead sortKey="email" sortMode="alphabet" sortState={sortState} onSort={toggleSort}>Email</SortableTableHead>
                <SortableTableHead sortKey="sector" sortMode="alphabet" sortState={sortState} onSort={toggleSort}>Sector / Department</SortableTableHead>
                <SortableTableHead sortKey="is_active" sortMode="status" sortState={sortState} onSort={toggleSort}>Status</SortableTableHead>
                {canManage && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.members.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={canManage ? 5 : 4} className="py-10 text-center text-muted-foreground">
                    No company managers yet.
                  </TableCell>
                </TableRow>
              ) : (
                sortRows(data.members, (m, key) => {
                  switch (key) {
                    case "full_name": return m.full_name;
                    case "email": return m.email;
                    case "sector": return m.government_structure?.name || "";
                    case "is_active": return m.is_active;
                    default: return "";
                  }
                }).map((m) => (
                  <TableRow key={m.user_id}>
                    <TableCell className="font-medium">{m.full_name}</TableCell>
                    <TableCell>{m.email}</TableCell>
                    <TableCell>{m.government_structure?.name || "—"}</TableCell>
                    <TableCell>
                      <ActiveStatusBadge isActive={m.is_active} />
                    </TableCell>
                    {canManage && (
                      <TableCell className="text-right">
                        <Button variant="outline" size="sm" disabled={isRemoving} onClick={() => remove(m)}>
                          <UserMinus className="mr-1 h-4 w-4" /> Remove
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <CompanySupportActivity title="Recent company support activity" />

      {canManage && <AddManagersDialog open={addOpen} onOpenChange={setAddOpen} />}
    </div>
  );
}

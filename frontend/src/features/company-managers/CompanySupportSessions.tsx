"use client";

import { useState } from "react";
import { MonitorSmartphone, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SortableTableHead } from "@/components/common/SortableTableHead";
import { TableSortBar } from "@/components/common/TableSortBar";
import { useTableSorting } from "@/utils/tableSortUtils";
import { actionFeedback } from "@/components/action-feedback";
import { usePermissions } from "@/hooks/usePermissions";
import { useGetAdminSessionsQuery, useTerminateAdminSessionMutation } from "@/redux/api/sessionApi";

function formatWhen(iso?: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

/** Login sessions of one company's users, for company managers. */
export function CompanySupportSessions({ companyId }: { companyId: string }) {
  const { canAny } = usePermissions();
  const canEnd = canAny(["COMPANY_SUPPORT:MANAGE", "USER_SESSION:TERMINATE"]);
  const [status, setStatus] = useState<"active" | "">("active");
  const { data, isFetching, error } = useGetAdminSessionsQuery(
    { company_id: companyId, status, limit: 100 },
    { refetchOnMountOrArgChange: true }
  );
  const [terminate, { isLoading }] = useTerminateAdminSessionMutation();
  const rows = data?.data || [];
  const { sortState, toggleSort, setSort, sortRows } = useTableSorting<(typeof rows)[number]>();

  const end = async (sessionId: string, name?: string) => {
    if (!confirm(`End this session${name ? ` for ${name}` : ""}? They will have to log in again.`)) return;
    try {
      await terminate({ sessionId, reason: "company_support_termination" }).unwrap();
      actionFeedback.success("Session ended.");
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to end the session.");
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2">
            <MonitorSmartphone className="h-5 w-5 text-primary" /> Login sessions
          </CardTitle>
          <CardDescription>Where this company&apos;s users are logged in. End a session to sign a device out.</CardDescription>
        </div>
        <div className="flex rounded-lg border border-border p-0.5">
          <Button size="sm" variant={status === "active" ? "default" : "ghost"} onClick={() => setStatus("active")}>
            Active
          </Button>
          <Button size="sm" variant={status === "" ? "default" : "ghost"} onClick={() => setStatus("")}>
            All
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <TableSortBar
          options={[
            { id: "user", label: "User", mode: "alphabet" },
            { id: "device", label: "Device", mode: "alphabet" },
            { id: "ip_address", label: "IP address", mode: "alphabet" },
            { id: "last_activity_at", label: "Last activity", mode: "date" },
            { id: "status", label: "Status", mode: "status" },
          ]}
          sortBy={sortState.key}
          sortOrder={sortState.direction}
          onSortChange={(k, d, m) => setSort(k, d, m)}
        />
        <Table>
          <TableHeader>
            <TableRow>
              <SortableTableHead sortKey="user" sortMode="alphabet" sortState={sortState} onSort={toggleSort}>User</SortableTableHead>
              <SortableTableHead sortKey="device" sortMode="alphabet" sortState={sortState} onSort={toggleSort}>Device</SortableTableHead>
              <SortableTableHead sortKey="ip_address" sortMode="alphabet" sortState={sortState} onSort={toggleSort}>IP address</SortableTableHead>
              <SortableTableHead sortKey="last_activity_at" sortMode="date" sortState={sortState} onSort={toggleSort}>Last activity</SortableTableHead>
              <SortableTableHead sortKey="status" sortMode="status" sortState={sortState} onSort={toggleSort}>Status</SortableTableHead>
              {canEnd && <TableHead className="text-right">Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {error ? (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                  {(error as any)?.data?.message || "Could not load sessions."}
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                  {isFetching ? "Loading…" : "No sessions."}
                </TableCell>
              </TableRow>
            ) : (
              sortRows(rows, (s, key) => {
                switch (key) {
                  case "user": return s.user?.full_name || s.user?.email || "";
                  case "device": return s.device_name || s.device_type || "";
                  case "ip_address": return s.ip_address || "";
                  case "last_activity_at": return s.last_activity_at || "";
                  case "status": return s.status || "";
                  default: return "";
                }
              }).map((s) => (
                <TableRow key={s.session_id}>
                  <TableCell>
                    <div className="font-medium">{s.user?.full_name || "—"}</div>
                    <div className="text-xs text-muted-foreground">{s.user?.email}</div>
                  </TableCell>
                  <TableCell>
                    <div>{s.device_name || s.device_type}</div>
                    <div className="text-xs text-muted-foreground">
                      {[s.browser, s.operating_system].filter(Boolean).join(" · ")}
                    </div>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{s.ip_address}</TableCell>
                  <TableCell className="whitespace-nowrap text-sm">{formatWhen(s.last_activity_at)}</TableCell>
                  <TableCell>
                    <Badge variant={s.status === "active" ? "default" : "outline"} className="capitalize">
                      {s.status}
                    </Badge>
                  </TableCell>
                  {canEnd && (
                    <TableCell className="text-right">
                      {s.status === "active" && (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isLoading}
                          onClick={() => end(s.session_id, s.user?.full_name)}
                        >
                          <LogOut className="mr-1 h-4 w-4" /> End
                        </Button>
                      )}
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

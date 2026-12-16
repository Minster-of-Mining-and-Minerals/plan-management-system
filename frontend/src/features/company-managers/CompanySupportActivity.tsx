"use client";

import { useState } from "react";
import { History, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useGetCompanySupportActivityQuery } from "@/redux/api/companyManagerApi";

function formatWhen(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

/**
 * Changes federal staff made to companies (company support log).
 * With companyId: one company; without: all companies.
 */
export function CompanySupportActivity({
  companyId,
  title = "Support activity",
}: {
  companyId?: string;
  title?: string;
}) {
  const [page, setPage] = useState(1);
  const { data, isFetching, error } = useGetCompanySupportActivityQuery(
    { company_id: companyId, page, limit: 15 },
    { refetchOnMountOrArgChange: true }
  );
  const rows = data?.data || [];
  const totalPages = data?.pagination.totalPages || 1;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <History className="h-5 w-5 text-primary" /> {title}
        </CardTitle>
        <CardDescription>
          Changes made by federal staff{companyId ? " to this company" : " to companies"}, newest first. Field values
          are not stored, only which fields changed.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>When</TableHead>
              <TableHead>Who</TableHead>
              {!companyId && <TableHead>Company</TableHead>}
              <TableHead>What</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {error ? (
              <TableRow>
                <TableCell colSpan={companyId ? 3 : 4} className="py-8 text-center text-muted-foreground">
                  {(error as any)?.data?.message || "Could not load activity."}
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={companyId ? 3 : 4} className="py-8 text-center text-muted-foreground">
                  {isFetching ? "Loading…" : "No activity yet."}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="whitespace-nowrap text-sm">{formatWhen(r.created_at)}</TableCell>
                  <TableCell>
                    <div className="font-medium">{r.user?.full_name || "Unknown user"}</div>
                    <div className="text-xs text-muted-foreground">{r.user?.email}</div>
                  </TableCell>
                  {!companyId && <TableCell>{r.company_name || "—"}</TableCell>}
                  <TableCell>
                    <div>{r.summary}</div>
                    {r.details?.fields && r.details.fields.length > 0 && (
                      <div className="text-xs text-muted-foreground">Fields: {r.details.fields.join(", ")}</div>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        {totalPages > 1 && (
          <div className="flex items-center justify-end gap-2 text-sm">
            <span className="text-muted-foreground">
              Page {page} of {totalPages}
            </span>
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

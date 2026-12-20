"use client";

import { useState } from "react";
import { ColumnDef } from "@tanstack/react-table";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import { useGetCompanySupportActivityQuery } from "@/redux/api/companyManagerApi";

type SupportActivityRow = {
  id: string;
  created_at: string;
  company_name?: string | null;
  summary: string;
  details?: { fields?: string[] } | null;
  user?: { full_name?: string | null; email?: string | null } | null;
};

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
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(10);

  const { data, isFetching, error } = useGetCompanySupportActivityQuery(
    { company_id: companyId, page: pageIndex + 1, limit: pageSize },
    { refetchOnMountOrArgChange: true }
  );

  const rows = (data?.data || []) as SupportActivityRow[];
  const totalRowCount = data?.pagination?.total ?? rows.length;

  const columns: ColumnDef<SupportActivityRow>[] = [
    {
      accessorKey: "created_at",
      header: "When",
      cell: ({ row }) => (
        <span className="whitespace-nowrap text-sm">{formatWhen(row.original.created_at)}</span>
      ),
    },
    {
      id: "who",
      header: "Who",
      cell: ({ row }) => (
        <div>
          <div className="font-medium text-sm">{row.original.user?.full_name || "Unknown user"}</div>
          <div className="text-xs text-muted-foreground">{row.original.user?.email || "—"}</div>
        </div>
      ),
    },
    ...(!companyId
      ? [
          {
            accessorKey: "company_name",
            header: "Company",
            cell: ({ row }: { row: { original: SupportActivityRow } }) => (
              <span className="text-sm">{row.original.company_name || "—"}</span>
            ),
          } satisfies ColumnDef<SupportActivityRow>,
        ]
      : []),
    {
      accessorKey: "summary",
      header: "What",
      cell: ({ row }) => (
        <div>
          <div className="text-sm">{row.original.summary}</div>
          {row.original.details?.fields && row.original.details.fields.length > 0 && (
            <div className="text-xs text-muted-foreground">
              Fields: {row.original.details.fields.join(", ")}
            </div>
          )}
        </div>
      ),
    },
  ];

  return (
    <TableLayout
      title={title}
      description={`Changes made by federal staff${companyId ? " to this company" : " to companies"}, newest first. Field values are not stored, only which fields changed.`}
    >
      <DataTable
        columns={columns}
        data={rows}
        isLoading={isFetching}
        errorMessage={(error as any)?.data?.message || (error ? "Could not load activity." : undefined)}
        paginationMode="server"
        totalRowCount={totalRowCount}
        pageIndex={pageIndex}
        pageSize={pageSize}
        onPaginationChange={(idx, size) => {
          setPageIndex(idx);
          setPageSize(size);
        }}
      />
    </TableLayout>
  );
}

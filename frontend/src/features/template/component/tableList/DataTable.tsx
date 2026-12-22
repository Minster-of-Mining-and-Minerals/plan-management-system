"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ColumnDef,
  SortingState,
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeftIcon,
  ChevronRightIcon,
  Loader2,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DoubleArrowLeftIcon,
  DoubleArrowRightIcon,
} from "@radix-ui/react-icons";
import { getPageCount, getPaginationRange } from "@/utils/tableUtils";
import {
  inferSortMode,
  isEmptySortValue,
  smartTanStackSortingFn,
  type SortDirection,
  type SortOption,
} from "@/utils/tableSortUtils";
import { TableSortBar } from "@/components/common/TableSortBar";
import { cn } from "@/lib/utils";

const PAGE_SIZE_OPTIONS = [10, 20, 30, 40, 50, 100] as const;

interface DataTableBaseProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[];
  data: TData[];
  isLoading?: boolean;
  isError?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  /** Change when filters/search change to reset to page 1 */
  resetKey?: string | number;
  defaultPageSize?: number;
  tableClassName?: string;
  getRowClassName?: (row: TData) => string | undefined;
  /** Enable/disable sorting UI & behavior (defaults to true) */
  enableSorting?: boolean;
  /** Optional custom sort options for the Sort Bar */
  sortOptions?: SortOption[];
  /** Optional server-side sorting state & callback */
  sortBy?: string | null;
  sortOrder?: SortDirection;
  onSortChange?: (sortBy: string | null, sortOrder: SortDirection) => void;
}

interface ClientDataTableProps<TData, TValue> extends DataTableBaseProps<TData, TValue> {
  paginationMode?: "client";
}

interface ServerDataTableProps<TData, TValue> extends DataTableBaseProps<TData, TValue> {
  paginationMode: "server";
  totalRowCount: number;
  pageIndex: number;
  pageSize: number;
  onPaginationChange: (pageIndex: number, pageSize: number) => void;
}

export type DataTableProps<TData, TValue> =
  | ClientDataTableProps<TData, TValue>
  | ServerDataTableProps<TData, TValue>;

export function DataTable<TData, TValue>(props: DataTableProps<TData, TValue>) {
  const {
    columns,
    data,
    isLoading = false,
    isError = false,
    errorMessage = "Failed to load data.",
    onRetry,
    resetKey,
    defaultPageSize = 10,
    tableClassName,
    getRowClassName,
    enableSorting = true,
    sortOptions: customSortOptions,
    sortBy: controlledSortBy,
    sortOrder: controlledSortOrder = "asc",
    onSortChange,
  } = props;

  const isServerMode = props.paginationMode === "server";
  const isManualSorting = Boolean(isServerMode && onSortChange);

  const [clientPageIndex, setClientPageIndex] = useState(0);
  const [clientPageSize, setClientPageSize] = useState(defaultPageSize);
  const [clientSorting, setClientSorting] = useState<SortingState>([]);

  const sorting: SortingState = isManualSorting
    ? controlledSortBy
      ? [{ id: controlledSortBy, desc: controlledSortOrder === "desc" }]
      : []
    : clientSorting;

  const pageIndex = isServerMode ? props.pageIndex : clientPageIndex;
  const pageSize = isServerMode ? props.pageSize : clientPageSize;

  useEffect(() => {
    if (!isServerMode) {
      setClientPageIndex(0);
    }
  }, [resetKey, isServerMode]);

  useEffect(() => {
    if (!isServerMode) {
      const maxPageIndex = Math.max(getPageCount(data.length, pageSize) - 1, 0);
      if (clientPageIndex > maxPageIndex) {
        setClientPageIndex(maxPageIndex);
      }
    }
  }, [data.length, pageSize, clientPageIndex, isServerMode]);

  const totalRows = isServerMode ? props.totalRowCount : data.length;
  const pageCount = Math.max(1, getPageCount(totalRows, pageSize));

  const setPagination = (nextPageIndex: number, nextPageSize: number) => {
    if (isServerMode) {
      props.onPaginationChange(nextPageIndex, nextPageSize);
    } else {
      setClientPageIndex(nextPageIndex);
      setClientPageSize(nextPageSize);
    }
  };

  const normalizedColumns = useMemo<ColumnDef<TData, TValue>[]>(() => {
    return columns.map((col) => {
      const colId =
        col.id ??
        ("accessorKey" in col && typeof col.accessorKey === "string"
          ? col.accessorKey
          : undefined);
      const isNonDataCol =
        colId === "actions" || colId === "action" || colId === "select" || colId === "index";
      const hasAccessor =
        ("accessorKey" in col && Boolean(col.accessorKey)) ||
        ("accessorFn" in col && Boolean(col.accessorFn));
      const canSort =
        enableSorting &&
        col.enableSorting !== false &&
        !isNonDataCol &&
        hasAccessor;

      return {
        ...col,
        enableSorting: canSort,
        sortingFn: col.sortingFn ?? smartTanStackSortingFn,
      };
    });
  }, [columns, enableSorting]);

  const table = useReactTable({
    data,
    columns: normalizedColumns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    ...(enableSorting && !isManualSorting
      ? { getSortedRowModel: getSortedRowModel() }
      : {}),
    manualPagination: isServerMode,
    manualSorting: isManualSorting,
    enableSorting,
    pageCount: isServerMode ? pageCount : undefined,
    state: {
      pagination: {
        pageIndex,
        pageSize,
      },
      sorting,
    },
    onSortingChange: (updater) => {
      const nextSorting =
        typeof updater === "function" ? updater(sorting) : updater;
      if (isManualSorting && onSortChange) {
        const first = nextSorting[0];
        onSortChange(first ? first.id : null, first?.desc ? "desc" : "asc");
      } else {
        setClientSorting(nextSorting);
        setClientPageIndex(0);
      }
    },
    onPaginationChange: (updater) => {
      const nextState =
        typeof updater === "function"
          ? updater({ pageIndex, pageSize })
          : updater;

      setPagination(nextState.pageIndex, nextState.pageSize);
    },
  });

  const derivedSortOptions = useMemo<SortOption[]>(() => {
    if (!enableSorting) return [];
    if (customSortOptions && customSortOptions.length > 0) {
      return customSortOptions;
    }
    const coreRows = table.getCoreRowModel().rows;
    return table
      .getAllLeafColumns()
      .filter((col) => col.getCanSort())
      .map((col) => {
        const headerVal = col.columnDef.header;
        const label =
          typeof headerVal === "string" && headerVal.trim()
            ? headerVal.trim()
            : col.id
                .replace(/_/g, " ")
                .replace(/\b\w/g, (c) => c.toUpperCase());
        let sample: unknown = undefined;
        for (let i = 0; i < Math.min(coreRows.length, 10); i++) {
          const v = coreRows[i]?.getValue(col.id);
          if (!isEmptySortValue(v)) {
            sample = v;
            break;
          }
        }
        return {
          id: col.id,
          label,
          mode: inferSortMode(sample, `${col.id} ${label}`),
        };
      });
  }, [enableSorting, customSortOptions, table, data]);

  const activeSortBy = sorting[0]?.id ?? null;
  const activeSortOrder: SortDirection = sorting[0]?.desc ? "desc" : "asc";

  const { from, to } = getPaginationRange(pageIndex, pageSize, totalRows);
  const rows = table.getPaginationRowModel().rows;

  if (isError) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed py-12 text-center">
        <p className="text-destructive text-sm font-medium">{errorMessage}</p>
        {onRetry && (
          <Button variant="outline" size="sm" onClick={onRetry}>
            Retry
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="overflow-auto w-full">
      {enableSorting && derivedSortOptions.length > 0 && (
        <TableSortBar
          options={derivedSortOptions}
          sortBy={activeSortBy}
          sortOrder={activeSortOrder}
          onSortChange={(nextKey, nextOrder) => {
            if (isManualSorting && onSortChange) {
              onSortChange(nextKey, nextOrder);
            } else {
              setClientSorting(
                nextKey ? [{ id: nextKey, desc: nextOrder === "desc" }] : []
              );
              setClientPageIndex(0);
            }
          }}
        />
      )}
      <Table className={cn("border-separate border-spacing-y-2.5 min-w-full", tableClassName)}>
        <TableHeader>
          {table.getHeaderGroups().map((headerGroup) => (
            <TableRow
              key={headerGroup.id}
              className="bg-table-header hover:bg-table-header-hover rounded-md overflow-clip"
            >
              {headerGroup.headers.map((header) => {
                const canSort = header.column.getCanSort();
                const sorted = header.column.getIsSorted();
                return (
                  <TableHead
                    key={header.id}
                    onClick={
                      canSort
                        ? header.column.getToggleSortingHandler()
                        : undefined
                    }
                    aria-sort={
                      sorted === "asc"
                        ? "ascending"
                        : sorted === "desc"
                        ? "descending"
                        : canSort
                        ? "none"
                        : undefined
                    }
                    className={cn(
                      "text-table-header-foreground font-bold first:rounded-l-md last:rounded-r-md py-5",
                      canSort && "cursor-pointer select-none",
                      header.column.columnDef.meta?.headerClassName
                    )}
                  >
                    {header.isPlaceholder ? null : canSort ? (
                      <div className="inline-flex items-center gap-1.5">
                        {flexRender(
                          header.column.columnDef.header,
                          header.getContext()
                        )}
                        {sorted === "asc" ? (
                          <ArrowUp className="h-3.5 w-3.5 shrink-0" />
                        ) : sorted === "desc" ? (
                          <ArrowDown className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <ArrowUpDown className="h-3.5 w-3.5 shrink-0 opacity-50" />
                        )}
                      </div>
                    ) : (
                      flexRender(
                        header.column.columnDef.header,
                        header.getContext()
                      )
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody className="divide-none max-h-[500px] overflow-y-scroll">
          {isLoading ? (
            <TableRow>
              <TableCell colSpan={columns.length} className="h-24 text-center">
                <div className="flex items-center justify-center gap-2 text-muted-foreground">
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Loading...
                </div>
              </TableCell>
            </TableRow>
          ) : rows.length ? (
            rows.map((row, i) => (
              <TableRow
                key={row.id}
                data-state={row.getIsSelected() ? "selected" : undefined}
                className={cn(
                  "bg-white shadow-sm transition-shadow duration-200 even:bg-[#F7F9FF]",
                  i === 0 ? "first:rounded-t-lg" : "rounded-lg",
                  i === rows.length - 1 ? "last:rounded-b-lg" : "rounded-xl",
                  getRowClassName?.(row.original)
                )}
              >
                {row.getVisibleCells().map((cell) => (
                  <TableCell
                    key={cell.id}
                    className={cn(
                      "px-4 py-3.5",
                      cell.column.columnDef.meta?.cellClassName
                    )}
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </TableCell>
                ))}
              </TableRow>
            ))
          ) : (
            <TableRow>
              <TableCell colSpan={columns.length} className="h-24 text-center">
                No results.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      <div className="flex flex-wrap pb-1 pt-3 justify-between items-center gap-3">
        <div className="text-sm text-muted-foreground">
          {totalRows > 0
            ? `Showing ${from}-${to} of ${totalRows}`
            : "Showing 0 of 0"}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground whitespace-nowrap">
            Rows per page
          </span>
          <Select
            value={`${pageSize}`}
            onValueChange={(value) => {
              setPagination(0, Number(value));
            }}
          >
            <SelectTrigger className="h-8 w-[72px]">
              <SelectValue placeholder={`${pageSize}`} />
            </SelectTrigger>
            <SelectContent className="z-[100]">
              {PAGE_SIZE_OPTIONS.map((size) => (
                <SelectItem key={size} value={`${size}`}>
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="flex min-w-[120px] items-center justify-center text-sm font-medium">
            Page {pageIndex + 1} of {pageCount}
          </div>

          <div className="flex items-center space-x-2">
            <Button
              variant="outline"
              className="hidden h-8 w-8 p-0 lg:flex"
              onClick={() => table.setPageIndex(0)}
              disabled={!table.getCanPreviousPage()}
            >
              <span className="sr-only">Go to first page</span>
              <DoubleArrowLeftIcon className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              className="h-8 w-8 p-0"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
            >
              <span className="sr-only">Go to previous page</span>
              <ChevronLeftIcon className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              className="h-8 w-8 p-0"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
            >
              <span className="sr-only">Go to next page</span>
              <ChevronRightIcon className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              className="hidden h-8 w-8 p-0 lg:flex"
              onClick={() => table.setPageIndex(pageCount - 1)}
              disabled={!table.getCanNextPage()}
            >
              <span className="sr-only">Go to last page</span>
              <DoubleArrowRightIcon className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

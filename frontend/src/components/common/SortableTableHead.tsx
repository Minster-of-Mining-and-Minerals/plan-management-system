"use client";

import React from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { TableHead } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { SortDirection, SortMode, TableSortState } from "@/utils/tableSortUtils";

interface SortableTableHeadProps extends React.ComponentProps<"th"> {
  sortKey: string;
  sortMode?: SortMode;
  sortState: TableSortState;
  onSort: (key: string, mode?: SortMode) => void;
  align?: "left" | "center" | "right";
}

export function SortableTableHead({
  sortKey,
  sortMode = "auto",
  sortState,
  onSort,
  align = "left",
  className,
  children,
  ...props
}: SortableTableHeadProps) {
  const isActive = sortState.key === sortKey;
  const direction: SortDirection | null = isActive ? sortState.direction : null;

  return (
    <TableHead
      className={cn(
        "cursor-pointer select-none transition-colors hover:bg-black/5 dark:hover:bg-white/5",
        align === "right" && "text-right",
        align === "center" && "text-center",
        className
      )}
      onClick={() => onSort(sortKey, sortMode)}
      aria-sort={
        direction === "asc"
          ? "ascending"
          : direction === "desc"
          ? "descending"
          : "none"
      }
      {...props}
    >
      <div
        className={cn(
          "inline-flex items-center gap-1.5",
          align === "right" && "justify-end w-full",
          align === "center" && "justify-center w-full"
        )}
      >
        <span>{children}</span>
        {direction === "asc" ? (
          <ArrowUp className="h-3.5 w-3.5 shrink-0 text-primary" />
        ) : direction === "desc" ? (
          <ArrowDown className="h-3.5 w-3.5 shrink-0 text-primary" />
        ) : (
          <ArrowUpDown className="h-3.5 w-3.5 shrink-0 opacity-45" />
        )}
      </div>
    </TableHead>
  );
}

"use client";

import React from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { SortDirection, SortMode, SortOption } from "@/utils/tableSortUtils";

interface TableSortBarProps {
  options: SortOption[];
  sortBy: string | null;
  sortOrder: SortDirection;
  onSortChange: (sortBy: string | null, sortOrder: SortDirection, mode?: SortMode) => void;
  className?: string;
}

const MODE_BADGE_LABEL: Record<Exclude<SortMode, "auto">, string> = {
  alphabet: "A-Z",
  date: "Date",
  numeric: "1-9",
  status: "Status",
};

export function TableSortBar({
  options,
  sortBy,
  sortOrder,
  onSortChange,
  className,
}: TableSortBarProps) {
  if (!options.length) return null;

  const activeOption = options.find((o) => o.id === sortBy) ?? null;

  return (
    <div className={cn("flex flex-wrap items-center justify-end gap-2 pb-2", className)}>
      <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
        <ArrowUpDown className="h-3.5 w-3.5" />
        Sort by
      </span>

      <Select
        value={sortBy ?? "__default__"}
        onValueChange={(value) => {
          if (value === "__default__") {
            onSortChange(null, "asc", "auto");
            return;
          }
          const picked = options.find((o) => o.id === value);
          onSortChange(value, sortOrder, picked?.mode ?? "auto");
        }}
      >
        <SelectTrigger className="h-8 w-[190px] text-xs bg-background">
          <SelectValue placeholder="Default order" />
        </SelectTrigger>
        <SelectContent className="z-[100]">
          <SelectItem value="__default__">Default order</SelectItem>
          {options.map((option) => (
            <SelectItem key={option.id} value={option.id}>
              <span className="flex items-center gap-2">
                <span>{option.label}</span>
                {option.mode && option.mode !== "auto" && (
                  <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                    ({MODE_BADGE_LABEL[option.mode]})
                  </span>
                )}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-8 px-2.5 text-xs gap-1.5"
        disabled={!sortBy}
        onClick={() => {
          if (!sortBy) return;
          const nextOrder: SortDirection = sortOrder === "asc" ? "desc" : "asc";
          onSortChange(sortBy, nextOrder, activeOption?.mode ?? "auto");
        }}
        title={
          sortOrder === "asc"
            ? "Increasing (click to switch to Decreasing)"
            : "Decreasing (click to switch to Increasing)"
        }
      >
        {sortOrder === "asc" ? (
          <>
            <ArrowUp className="h-3.5 w-3.5 text-primary" />
            <span>Increasing</span>
          </>
        ) : (
          <>
            <ArrowDown className="h-3.5 w-3.5 text-primary" />
            <span>Decreasing</span>
          </>
        )}
      </Button>

      {sortBy && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
          onClick={() => onSortChange(null, "asc", "auto")}
          title="Clear sorting"
        >
          <X className="h-3.5 w-3.5" />
          <span className="sr-only">Clear sorting</span>
        </Button>
      )}
    </div>
  );
}

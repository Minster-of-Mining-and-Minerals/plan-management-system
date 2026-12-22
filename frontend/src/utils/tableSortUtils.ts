import { useCallback, useMemo, useState } from "react";
import type { Row } from "@tanstack/react-table";

export type SortDirection = "asc" | "desc";
export type SortMode = "auto" | "alphabet" | "date" | "numeric" | "status";

export interface SortOption {
  id: string;
  label: string;
  mode?: SortMode;
}

export interface TableSortState {
  key: string | null;
  direction: SortDirection;
  mode: SortMode;
}

const STATUS_RANK: Record<string, number> = {
  draft: 10,
  not_started: 11,
  "not started": 11,
  not_reported: 12,
  "not reported": 12,
  pending: 20,
  open: 22,
  in_progress: 25,
  "in progress": 25,
  submitted: 30,
  reported: 32,
  under_review: 35,
  "under review": 35,
  proposed: 36,
  active: 40,
  approved: 50,
  completed: 55,
  published: 60,
  resolved: 65,
  closed: 70,
  superseded: 75,
  locked: 80,
  expired: 85,
  rejected: 90,
  cancelled: 92,
  canceled: 92,
  inactive: 95,
  suspended: 98,
  // Priorities
  low: 10,
  medium: 20,
  normal: 20,
  high: 30,
  urgent: 40,
  critical: 50,
};

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}(?:[T\s]\d{2}:\d{2}(?::\d{2})?)?/;
const NUMERIC_STRING_RE = /^[+-]?\d[\d,]*(?:\.\d+)?%?$/;

export function isEmptySortValue(value: unknown): boolean {
  return value === null || value === undefined || value === "";
}

export function inferSortMode(value: unknown, columnIdOrHeader?: string): Exclude<SortMode, "auto"> {
  const hint = (columnIdOrHeader ?? "").toLowerCase();
  if (
    hint.includes("date") ||
    hint.includes("_at") ||
    hint.includes("deadline") ||
    hint.includes("expiry") ||
    hint.includes("created") ||
    hint.includes("updated") ||
    hint.includes("last_login") ||
    hint.includes("submitted") ||
    hint.includes("issued")
  ) {
    return "date";
  }
  if (hint.includes("status") || hint.includes("priority") || hint.includes("state")) {
    return "status";
  }

  if (value instanceof Date) return "date";
  if (typeof value === "number") return "numeric";
  if (typeof value === "boolean") return "status";
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (ISO_DATE_RE.test(trimmed)) return "date";
    if (NUMERIC_STRING_RE.test(trimmed)) return "numeric";
  }
  return "alphabet";
}

export function compareAlpha(a: unknown, b: unknown): number {
  return String(a).trim().localeCompare(String(b).trim(), undefined, {
    numeric: true,
    sensitivity: "base",
  });
}

export function parseDateTimestamp(value: unknown): number | null {
  if (value instanceof Date) {
    const t = value.getTime();
    return Number.isNaN(t) ? null : t;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const parsed = Date.parse(trimmed);
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
}

export function compareDate(a: unknown, b: unknown): number {
  const ta = parseDateTimestamp(a);
  const tb = parseDateTimestamp(b);
  if (ta !== null && tb !== null) return ta - tb;
  if (ta !== null) return -1;
  if (tb !== null) return 1;
  return compareAlpha(a, b);
}

export function parseNumericValue(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string") {
    const cleaned = value.trim().replace(/[,%\s]/g, "");
    if (!cleaned) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export function compareNumber(a: unknown, b: unknown): number {
  const na = parseNumericValue(a);
  const nb = parseNumericValue(b);
  if (na !== null && nb !== null) return na - nb;
  if (na !== null) return -1;
  if (nb !== null) return 1;
  return compareAlpha(a, b);
}

export function getStatusRank(value: unknown): number | null {
  if (typeof value === "boolean") return value ? 10 : 90;
  const key = String(value).trim().toLowerCase();
  if (key in STATUS_RANK) return STATUS_RANK[key];
  return null;
}

export function compareStatus(a: unknown, b: unknown): number {
  const ra = getStatusRank(a);
  const rb = getStatusRank(b);
  if (ra !== null && rb !== null) {
    return ra !== rb ? ra - rb : compareAlpha(a, b);
  }
  if (ra !== null) return -1;
  if (rb !== null) return 1;
  return compareAlpha(a, b);
}

export function compareValues(
  a: unknown,
  b: unknown,
  mode: SortMode = "auto",
  direction: SortDirection = "asc",
  columnHint?: string
): number {
  const emptyA = isEmptySortValue(a);
  const emptyB = isEmptySortValue(b);
  if (emptyA && emptyB) return 0;
  if (emptyA) return 1; // Always push empty values to the bottom
  if (emptyB) return -1;

  const resolvedMode: Exclude<SortMode, "auto"> =
    mode === "auto" ? inferSortMode(a, columnHint) : mode;

  let base = 0;
  switch (resolvedMode) {
    case "date":
      base = compareDate(a, b);
      break;
    case "numeric":
      base = compareNumber(a, b);
      break;
    case "status":
      base = compareStatus(a, b);
      break;
    case "alphabet":
    default:
      base = compareAlpha(a, b);
      break;
  }

  return direction === "desc" ? -base : base;
}

/**
 * TanStack Table sortingFn that handles alphabet (natural/locale), dates,
 * numbers, and status values automatically.
 */
export function smartTanStackSortingFn<TData>(
  rowA: Row<TData>,
  rowB: Row<TData>,
  columnId: string
): number {
  const a = rowA.getValue(columnId);
  const b = rowB.getValue(columnId);
  const emptyA = isEmptySortValue(a);
  const emptyB = isEmptySortValue(b);
  if (emptyA && emptyB) return 0;
  if (emptyA) return 1;
  if (emptyB) return -1;

  const mode = inferSortMode(a, columnId);
  switch (mode) {
    case "date":
      return compareDate(a, b);
    case "numeric":
      return compareNumber(a, b);
    case "status":
      return compareStatus(a, b);
    case "alphabet":
    default:
      return compareAlpha(a, b);
  }
}

export function sortItems<T>(
  items: readonly T[],
  sortState: TableSortState,
  getValue: (item: T, key: string) => unknown,
  options?: {
    pinPredicate?: (item: T) => boolean;
  }
): T[] {
  const copy = [...items];
  const { key, direction, mode } = sortState;

  if (!key) {
    if (!options?.pinPredicate) return copy;
    const isPinned = options.pinPredicate;
    return copy.sort((a, b) => Number(isPinned(b)) - Number(isPinned(a)));
  }

  return copy.sort((a, b) => {
    if (options?.pinPredicate) {
      const pinDiff = Number(options.pinPredicate(b)) - Number(options.pinPredicate(a));
      if (pinDiff !== 0) return pinDiff;
    }
    return compareValues(getValue(a, key), getValue(b, key), mode, direction, key);
  });
}

export function useTableSorting<T>(initial?: Partial<TableSortState>) {
  const [sortState, setSortState] = useState<TableSortState>({
    key: initial?.key ?? null,
    direction: initial?.direction ?? "asc",
    mode: initial?.mode ?? "auto",
  });

  const toggleSort = useCallback((key: string, mode: SortMode = "auto") => {
    setSortState((prev) => {
      if (prev.key !== key) {
        return { key, direction: "asc", mode };
      }
      if (prev.direction === "asc") {
        return { key, direction: "desc", mode };
      }
      return { key: null, direction: "asc", mode: "auto" };
    });
  }, []);

  const setSort = useCallback(
    (key: string | null, direction: SortDirection = "asc", mode: SortMode = "auto") => {
      setSortState({ key, direction, mode });
    },
    []
  );

  const resetSort = useCallback(() => {
    setSortState({ key: null, direction: "asc", mode: "auto" });
  }, []);

  const sortRows = useCallback(
    (
      items: readonly T[],
      getValue: (item: T, key: string) => unknown,
      options?: { pinPredicate?: (item: T) => boolean }
    ) => sortItems(items, sortState, getValue, options),
    [sortState]
  );

  return useMemo(
    () => ({
      sortState,
      toggleSort,
      setSort,
      resetSort,
      sortRows,
    }),
    [sortState, toggleSort, setSort, resetSort, sortRows]
  );
}

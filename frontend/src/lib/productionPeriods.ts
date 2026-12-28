import {
  generateCalendarPeriods as generateEcCalendarPeriods,
  calculateCalendarAnnualEndDate,
  formatDateRangeByCalendar,
} from "@/utils/calendarUtils";

/**
 * Ethiopian Calendar (EC) reporting/target periods with Pagume merged into Nehase
 * (12 monthly divisions Hamle–Sene, 4 quarters Q1–Q4, 2 semesters H1–H2, 1 annual).
 * Matches generateCalendarPeriods() in backend/services/production/productionPeriodAccessService.js.
 */

export const MONTHS_BY_PREFIX: Record<string, number> = { M: 1, Q: 3, H: 6, "": 12, Y: 12 };

const FREQ_BY_MONTHS: Record<number, string> = {
  1: "monthly",
  3: "quarterly",
  6: "semi_annually",
  12: "annually",
};

function toIso(d: Date) {
  return d.toISOString().slice(0, 10);
}

export function addMonthsAnchored(anchor: string, months: number): string {
  const [y, m, d] = anchor.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return toIso(target);
}

export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return toIso(new Date(Date.UTC(y, m - 1, d + days)));
}

export interface CalendarPeriod {
  code: string;
  label: string;
  start: string;
  end: string;
}

export function generateCalendarPeriods(
  start: string,
  end: string,
  monthsPerPeriod: number,
  prefix: string,
  calendarSystem: "EC" | "GC" = "EC"
): CalendarPeriod[] {
  const out: CalendarPeriod[] = [];
  const pfx = prefix || "Y";
  const freq = FREQ_BY_MONTHS[monthsPerPeriod];

  if (calendarSystem === "GC" || !freq) {
    for (let i = 0; i < 600; i++) {
      const pStart = addMonthsAnchored(start, i * monthsPerPeriod);
      if (pStart > end) break;
      let pEnd = addDays(addMonthsAnchored(start, (i + 1) * monthsPerPeriod), -1);
      if (pEnd > end) pEnd = end;
      out.push({ code: `${pfx}${i + 1}`, label: `${pfx}${i + 1} (${pStart} ~ ${pEnd})`, start: pStart, end: pEnd });
    }
    return out;
  }

  let cursor = start;
  let globalIdx = 1;
  for (let yr = 0; yr < 50 && cursor <= end; yr++) {
    const yearEnd = calculateCalendarAnnualEndDate(cursor, "EC") || end;
    const sliceEnd = yearEnd < end ? yearEnd : end;
    const ecSlices = generateEcCalendarPeriods(cursor, sliceEnd, freq, "EC");
    if (!ecSlices.length) break;
    for (const s of ecSlices) {
      out.push({
        code: `${pfx}${globalIdx}`,
        label: `${pfx}${globalIdx} (${formatDateRangeByCalendar(s.start_date, s.end_date, "EC", { showSuffix: true })})`,
        start: s.start_date,
        end: s.end_date,
      });
      globalIdx += 1;
    }
    const lastEnd = ecSlices[ecSlices.length - 1].end_date;
    if (lastEnd >= end) break;
    cursor = addDays(lastEnd, 1);
  }
  return out;
}

export interface PlanLikeForTargets {
  plan_id?: string;
  title?: string;
  start_date: string;
  end_date: string;
  calendar_system?: string;
}

export interface GeneratedTargetNode {
  target_period_type: "year" | "month" | "quarter" | "half_year";
  period_label: string;
  period_start_date: string;
  period_end_date: string;
  children: Array<{
    target_period_type: "month" | "quarter" | "half_year";
    period_label: string;
    period_start_date: string;
    period_end_date: string;
  }>;
}

/**
 * Builds root + child target period templates anchored to an Annual Company Reporting Plan's
 * exact start/end dates and calendar system (EC or GC).
 */
export function buildPlanTargetStructure(
  plan: PlanLikeForTargets,
  allocationDepth: string
): GeneratedTargetNode {
  const cal: "EC" | "GC" = String(plan.calendar_system || "EC").toUpperCase() === "GC" ? "GC" : "EC";
  const depth = String(allocationDepth || "quarterly").toLowerCase();

  let monthsPerPeriod = 3;
  let prefix = "Q";
  let childType: "month" | "quarter" | "half_year" = "quarter";

  if (depth === "monthly") {
    monthsPerPeriod = 1;
    prefix = "M";
    childType = "month";
  } else if (depth === "semi_annual" || depth === "half_year") {
    monthsPerPeriod = 6;
    prefix = "H";
    childType = "half_year";
  } else if (depth === "annual" || depth === "year") {
    monthsPerPeriod = 12;
    prefix = "Y";
  }

  const rootLabel =
    plan.title ||
    (cal === "EC"
      ? formatDateRangeByCalendar(plan.start_date, plan.end_date, "EC", { showSuffix: true })
      : `${plan.start_date} – ${plan.end_date}`);

  const children =
    depth === "annual" || depth === "year"
      ? []
      : generateCalendarPeriods(plan.start_date, plan.end_date, monthsPerPeriod, prefix, cal).map((sl) => ({
          target_period_type: childType,
          period_label: sl.label,
          period_start_date: sl.start,
          period_end_date: sl.end,
        }));

  return {
    target_period_type: "year",
    period_label: rootLabel,
    period_start_date: plan.start_date,
    period_end_date: plan.end_date,
    children,
  };
}

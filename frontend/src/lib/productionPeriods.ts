/**
 * Real calendar reporting/target periods, anchored on the schedule start date
 * (e.g. Jul 8 -> Aug 7, Aug 8 -> Sep 7). Must match the backend
 * generateCalendarPeriods() in productionPeriodAccessService.js.
 */

export const MONTHS_BY_PREFIX: Record<string, number> = { M: 1, Q: 3, H: 6, "": 12, Y: 12 };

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

export function generateCalendarPeriods(start: string, end: string, monthsPerPeriod: number, prefix: string): CalendarPeriod[] {
  const out: CalendarPeriod[] = [];
  const pfx = prefix || "Y";
  for (let i = 0; i < 600; i++) {
    const pStart = addMonthsAnchored(start, i * monthsPerPeriod);
    if (pStart > end) break;
    let pEnd = addDays(addMonthsAnchored(start, (i + 1) * monthsPerPeriod), -1);
    if (pEnd > end) pEnd = end;
    out.push({ code: `${pfx}${i + 1}`, label: `${pfx}${i + 1} (${pStart} ~ ${pEnd})`, start: pStart, end: pEnd });
  }
  return out;
}

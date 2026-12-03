/**
 * Date helpers — always respect the business timezone when one is supplied.
 */

/** Format an ISO date/timestamp as YYYY-MM-DD in the given timezone. */
export function toLocalDateString(input: string | Date, timeZone?: string): string {
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return "";
  const opts: Intl.DateTimeFormatOptions = {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  };
  if (timeZone) opts.timeZone = timeZone;
  // en-CA gives YYYY-MM-DD directly.
  return new Intl.DateTimeFormat("en-CA", opts).format(date);
}

/** Today's date in the business timezone, as YYYY-MM-DD. */
export function businessToday(timeZone?: string): string {
  return toLocalDateString(new Date(), timeZone);
}

/** Add n days to a YYYY-MM-DD string. */
export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Start/end bounds (YYYY-MM-DD) for a period, in business-local terms. */
export function periodBounds(
  period: "today" | "yesterday" | "7d" | "30d" | "this_month" | "last_month" | "this_year",
  timeZone?: string,
): { from: string; to: string } {
  const today = businessToday(timeZone);
  switch (period) {
    case "today":
      return { from: today, to: today };
    case "yesterday": {
      const y = addDays(today, -1);
      return { from: y, to: y };
    }
    case "7d":
      return { from: addDays(today, -6), to: today };
    case "30d":
      return { from: addDays(today, -29), to: today };
    case "this_month":
      return { from: `${today.slice(0, 7)}-01`, to: today };
    case "last_month": {
      const first = `${today.slice(0, 7)}-01`;
      const lastOfPrev = addDays(first, -1);
      return { from: `${lastOfPrev.slice(0, 7)}-01`, to: lastOfPrev };
    }
    case "this_year":
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
    default:
      return { from: today, to: today };
  }
}

/** Human-friendly date, e.g. "3 Dec 2026". */
export function formatDate(input: string | Date | null | undefined, timeZone?: string): string {
  if (!input) return "—";
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return "—";
  const opts: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "short",
    year: "numeric",
  };
  if (timeZone) opts.timeZone = timeZone;
  return new Intl.DateTimeFormat("en-GB", opts).format(date);
}

/** Date + time, e.g. "3 Dec 2026, 14:05". */
export function formatDateTime(input: string | Date | null | undefined, timeZone?: string): string {
  if (!input) return "—";
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return "—";
  const opts: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  };
  if (timeZone) opts.timeZone = timeZone;
  return new Intl.DateTimeFormat("en-GB", opts).format(date);
}

/** Short time-ago label for "last sync" style metadata. */
export function timeAgo(input: string | Date | null | undefined): string {
  if (!input) return "never";
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return "never";
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} day${days > 1 ? "s" : ""} ago`;
  return formatDate(date);
}

/** First day (index) of the weekday for a YYYY-MM-DD string. */
export function dayKey(dateStr: string): string {
  return dateStr.slice(0, 10);
}

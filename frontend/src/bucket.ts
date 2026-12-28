import { dateToMinute, minuteToDate, type Range } from "./time";

export type Bucket = "day" | "week" | "month";

export const BUCKETS: Bucket[] = ["day", "week", "month"];

export type BucketTotal = { start: number; label: string; axis: [string, string]; minutes: number };

const MINUTES_PER_DAY = 1440;

function bounds(at: number, bucket: Bucket): [number, number] {
  const d = minuteToDate(at);
  const [y, m, day] = [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()];
  switch (bucket) {
    case "day": {
      const start = dateToMinute(new Date(Date.UTC(y, m, day)));
      return [start, start + MINUTES_PER_DAY];
    }
    case "week": {
      const sinceMonday = (d.getUTCDay() + 6) % 7;
      const start = dateToMinute(new Date(Date.UTC(y, m, day - sinceMonday)));
      return [start, start + 7 * MINUTES_PER_DAY];
    }
    case "month":
      return [dateToMinute(new Date(Date.UTC(y, m, 1))), dateToMinute(new Date(Date.UTC(y, m + 1, 1)))];
  }
}

function label(start: number, bucket: Bucket): string {
  const d = minuteToDate(start);
  const part = (options: Intl.DateTimeFormatOptions) => d.toLocaleDateString(undefined, { ...options, timeZone: "UTC" });
  switch (bucket) {
    case "day":
      return part({ weekday: "short", day: "numeric", month: "short" });
    case "week":
      return `Week of ${part({ day: "numeric", month: "short" })}`;
    case "month":
      return part({ month: "long", year: "numeric" });
  }
}

function axisLabel(start: number, bucket: Bucket): [string, string] {
  const d = minuteToDate(start);
  const part = (options: Intl.DateTimeFormatOptions) => d.toLocaleDateString(undefined, { ...options, timeZone: "UTC" });
  switch (bucket) {
    case "day":
      return [part({ weekday: "narrow" }), String(d.getUTCDate())];
    case "week":
      return [String(d.getUTCDate()), part({ month: "short" })];
    case "month":
      return [part({ month: "short" }), `'${String(d.getUTCFullYear()).slice(2)}`];
  }
}

function overlap(entries: Range[], [start, end]: [number, number]): number {
  return entries.reduce((sum, e) => sum + Math.max(0, Math.min(e.to, end) - Math.max(e.from, start)), 0);
}

export function bucketTotals(entries: Range[], bucket: Bucket, count: number, end: number): BucketTotal[] {
  const totals: BucketTotal[] = [];
  let at = end;
  for (let i = 0; i < count; i++) {
    const range = bounds(at, bucket);
    const start = range[0];
    totals.push({ start, label: label(start, bucket), axis: axisLabel(start, bucket), minutes: overlap(entries, range) });
    at = start - 1;
  }
  return totals.reverse();
}

export function totalInBucket(entries: Range[], bucket: Bucket, at: number): number {
  return overlap(entries, bounds(at, bucket));
}

export function totalMinutes(entries: Range[]): number {
  return entries.reduce((sum, e) => sum + e.to - e.from, 0);
}

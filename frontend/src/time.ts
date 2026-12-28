export type Range = { from: number; to: number };

const MS_PER_MINUTE = 60_000;
const pad = (n: number) => String(n).padStart(2, "0");

export function parseDt(s: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(s.trim());
  if (!m) throw new Error(`invalid datetime '${s}'`);
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) / MS_PER_MINUTE;
}

export function minuteToDate(minute: number): Date {
  return new Date(minute * MS_PER_MINUTE);
}

export function dateToMinute(date: Date): number {
  return date.getTime() / MS_PER_MINUTE;
}

export function fmtDate(minute: number): string {
  const d = minuteToDate(minute);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function fmtDt(minute: number): string {
  const d = minuteToDate(minute);
  return `${fmtDate(minute)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

export function nowMinute(): number {
  const d = new Date();
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()) / MS_PER_MINUTE;
}

export function fmtMinutes(total: number): string {
  return `${Math.floor(total / 60)}h${pad(total % 60)}m`;
}

export function fmtDuration(total: number): string {
  if (total < 60) return `${total}m`;
  return total % 60 === 0 ? `${total / 60}h` : `${Math.floor(total / 60)}h ${pad(total % 60)}m`;
}

export function fmtTime(minute: number): string {
  return fmtDt(minute).slice(11);
}

export function fmtDay(minute: number): string {
  return minuteToDate(minute).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

export function toInputValue(minute: number): string {
  return fmtDt(minute).replace(" ", "T");
}

export function fromInputValue(value: string): string {
  return value.replace("T", " ").slice(0, 16);
}

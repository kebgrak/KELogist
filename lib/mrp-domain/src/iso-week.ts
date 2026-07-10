/**
 * Returns the ISO-8601 week number for the given date, evaluated using the
 * date's own local calendar fields (year/month/day) — the caller is
 * responsible for passing a Date whose local fields already reflect the
 * desired timezone (e.g. via `nowInAppTimezone()` on the frontend, or by
 * relying on the backend process's `TZ` env var for `new Date()`).
 */
export function getISOWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

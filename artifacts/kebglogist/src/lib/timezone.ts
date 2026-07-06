// The application must operate on Central/Eastern European time (UTC+2, UTC+3 in
// summer DST), regardless of the server's or the user's browser timezone.
// This matches the backend's TZ setting (see artifacts/api-server/src/index.ts).
export const APP_TIMEZONE = "Europe/Sofia";

export function nowInAppTimezone(): Date {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: APP_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  const year = Number(get("year"));
  const month = Number(get("month"));
  const day = Number(get("day"));
  const hour = Number(get("hour"));
  const minute = Number(get("minute"));
  const second = Number(get("second"));

  return new Date(Date.UTC(year, month - 1, day, hour, minute, second));
}

export function formatDateInAppTimezone(
  date: Date | string,
  options: Intl.DateTimeFormatOptions = { year: "numeric", month: "2-digit", day: "2-digit" }
): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("bg-BG", { timeZone: APP_TIMEZONE, ...options }).format(d);
}

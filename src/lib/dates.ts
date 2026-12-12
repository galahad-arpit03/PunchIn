const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const pad = (n: number) => String(n).padStart(2, '0');

export type Month = { year: number; month: number };

/** Local calendar day, e.g. 2026-12-11. */
export function dayKey(value: number | Date) {
  const d = new Date(value);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function dateFromKey(key: string) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function timeOn(key: string, hour: number, minute: number) {
  const d = dateFromKey(key);
  d.setHours(hour, minute, 0, 0);
  return d.getTime();
}

export function formatTime(at: number) {
  const d = new Date(at);
  return `${d.getHours() % 12 || 12}:${pad(d.getMinutes())} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
}

export function formatDuration(minutes: number) {
  return `${Math.floor(minutes / 60)}h ${pad(minutes % 60)}m`;
}

export function formatLongDate(value: number | Date) {
  const d = new Date(value);
  return `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function formatShortDate(value: number | Date) {
  const d = new Date(value);
  return `${DAYS[d.getDay()].slice(0, 3)}, ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
}

export const monthName = ({ year, month }: Month) => `${MONTHS[month]} ${year}`;
/** 2026-12 */
export const monthId = ({ year, month }: Month) => `${year}-${pad(month + 1)}`;
export const monthOf = (value: number): Month => ({ year: new Date(value).getFullYear(), month: new Date(value).getMonth() });
export const sameMonth = (a: Month, b: Month) => a.year === b.year && a.month === b.month;

export function shiftMonth({ year, month }: Month, by: number): Month {
  return monthOf(new Date(year, month + by, 1).getTime());
}

export function daysInMonth({ year, month }: Month) {
  const count = new Date(year, month + 1, 0).getDate();
  return Array.from({ length: count }, (_, i) => dayKey(new Date(year, month, i + 1)));
}

/** Turns typed hour and minute fields into a 24-hour time, or null if they are not a real time. */
export function parseClock(hour: string, minute: string, half: 'AM' | 'PM') {
  if (!/^\d{1,2}$/.test(hour) || !/^\d{1,2}$/.test(minute)) return null;
  const h = Number(hour);
  const m = Number(minute);
  if (h < 1 || h > 12 || m > 59) return null;
  return { hour: (h % 12) + (half === 'PM' ? 12 : 0), minute: m };
}

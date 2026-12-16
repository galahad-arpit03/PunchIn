import type { DaySummary, Office, Punch, PunchType, Rules } from './types.ts';

const MINUTE = 60_000;

/** Punches that count. One the admin rejected stays in the timeline only. */
export const counted = (punches: Punch[]) => punches.filter((p) => p.review !== 'rejected');

/**
 * The attendance rule: last punch-out minus first punch-in. Breaks are not deducted.
 * Punches in between (lunch, errands) are kept in the timeline but do not change the total.
 *
 * A work-from-home mark decides the day, whatever was punched. The punches are still kept.
 */
export function summarizeDay(
  punches: Punch[],
  rules: Rules,
  day: { weekday: number; when: 'past' | 'today' | 'future'; wfh?: boolean },
  now: number,
): DaySummary {
  const sorted = counted(punches).sort((a, b) => a.at - b.at);
  const firstIn = sorted.find((p) => p.type === 'in')?.at;
  const last = sorted[sorted.length - 1];
  const isIn = day.when === 'today' && last?.type === 'in';
  const result = judge(sorted, firstIn, isIn, rules, day, now);
  return day.wfh ? { ...result, status: 'wfh' } : result;
}

function judge(
  sorted: Punch[],
  firstIn: number | undefined,
  isIn: boolean,
  rules: Rules,
  day: { weekday: number; when: 'past' | 'today' | 'future' },
  now: number,
): DaySummary {
  const last = sorted[sorted.length - 1];

  if (sorted.length === 0) {
    const off = rules.weeklyOff.includes(day.weekday);
    const status = off ? 'off' : day.when === 'past' ? 'absent' : 'upcoming';
    return { status, minutes: 0, isIn: false };
  }

  const lastOut = last.type === 'out' ? last.at : undefined;

  // A day needs both ends before it can be judged.
  if (firstIn === undefined || (lastOut === undefined && !isIn)) {
    return { status: 'incomplete', firstIn, lastOut, minutes: 0, isIn: false };
  }

  const end = isIn ? now : (lastOut as number);
  const minutes = Math.max(0, Math.floor((end - firstIn) / MINUTE));
  if (minutes >= rules.requiredMinutes) return { status: 'full', firstIn, lastOut, minutes, isIn };
  // Someone out at lunch can still come back, so today is never called a half day early.
  return { status: day.when === 'today' ? 'ongoing' : 'half', firstIn, lastOut, minutes, isIn };
}

/** What the Today screen's colour says: not started, working, left too early, or full day done. */
export type DayTone = 'idle' | 'working' | 'short' | 'done' | 'wfh';

export function dayTone(day: DaySummary): DayTone {
  if (day.status === 'wfh') return 'wfh';
  if (day.firstIn === undefined) return 'idle';
  if (day.status === 'full') return 'done';
  return day.isIn ? 'working' : 'short';
}

/** Readings less certain than this are refused. Keep in step with private.max_accuracy() in the database. */
export const MAX_ACCURACY = 75;

export type Fix = { latitude: number; longitude: number; accuracy: number | null; mocked?: boolean; at: number };

/** Metres between two points along the earth's surface. Same formula as the database. */
export function distanceMetres(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

export type PunchCheck =
  | { ok: true; distance: number }
  | { ok: false; reason: 'mocked' | 'unclear' | 'far'; distance: number };

/** Whether a punch by hand would be accepted. The server makes the same check again. */
export function checkManualPunch(fix: Fix, office: Office): PunchCheck {
  const distance = Math.round(distanceMetres(fix, office));
  if (fix.mocked) return { ok: false, reason: 'mocked', distance };
  if (fix.accuracy === null || fix.accuracy > MAX_ACCURACY) return { ok: false, reason: 'unclear', distance };
  if (distance > office.punchRadius) return { ok: false, reason: 'far', distance };
  return { ok: true, distance };
}

export function formatDistance(metres: number) {
  return metres < 1000 ? `${Math.round(metres / 10) * 10 || metres} m` : `${(metres / 1000).toFixed(1)} km`;
}

export function canPunchManually(distance: number, office: Office) {
  return distance <= office.punchRadius;
}

/**
 * Two boundaries instead of one. Between them the previous answer stands, so GPS drift
 * near the edge of the office cannot flip someone in and out.
 */
export function isInsideZone(wasInside: boolean, distance: number, office: Office) {
  if (distance <= office.punchRadius) return true;
  if (distance > office.exitRadius) return false;
  return wasInside;
}

/**
 * Auto punch reacts only to crossing the boundary. Someone who punches out by hand while
 * still inside therefore stays out until they leave and come back.
 */
export function autoPunchFor(
  wasInside: boolean,
  isInside: boolean,
  lastType: PunchType | undefined,
): PunchType | null {
  if (!wasInside && isInside && lastType !== 'in') return 'in';
  if (wasInside && !isInside && lastType === 'in') return 'out';
  return null;
}

/** Accepts the "19.11, 73.01" format that Google Maps copies. */
export function parseCoordinates(text: string): { latitude: number; longitude: number } | null {
  const match = text.trim().match(/^\(?\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*\)?$/);
  if (!match) return null;
  const latitude = Number(match[1]);
  const longitude = Number(match[2]);
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { autoPunchFor, canPunchManually, checkManualPunch, dayTone, distanceMetres, formatDistance, isInsideZone, parseCoordinates, summarizeDay } from '../src/lib/attendance.ts';
import { parseClock, timeOn } from '../src/lib/dates.ts';
import type { Punch, PunchType } from '../src/lib/types.ts';

const KEY = '2026-12-10';
const rules = { requiredMinutes: 540, weeklyOff: [0, 6] };
const office = { name: 'x', latitude: 0, longitude: 0, punchRadius: 100, exitRadius: 150 };
const at = (h: number, m = 0) => timeOn(KEY, h, m);
const p = (type: PunchType, h: number, m = 0): Punch => ({ id: `${h}${m}`, type, at: at(h, m), source: 'auto' });
const past = { weekday: 4, when: 'past' } as const;
const today = { weekday: 4, when: 'today' } as const;

test('exactly nine hours is a full day, one minute less is a half day', () => {
  assert.equal(summarizeDay([p('in', 9), p('out', 18)], rules, past, 0).status, 'full');
  assert.equal(summarizeDay([p('in', 9), p('out', 17, 59)], rules, past, 0).status, 'half');
});

test('breaks are not deducted', () => {
  const day = summarizeDay([p('in', 9), p('out', 13), p('in', 15), p('out', 18)], rules, past, 0);
  assert.equal(day.minutes, 540);
});

test('a past day with no final punch-out is incomplete, not a half day', () => {
  assert.equal(summarizeDay([p('in', 9), p('out', 13), p('in', 14)], rules, past, 0).status, 'incomplete');
});

test('today counts up while in, and is not called a half day during lunch', () => {
  assert.deepEqual(
    [summarizeDay([p('in', 9)], rules, today, at(12)).minutes, summarizeDay([p('in', 9)], rules, today, at(12)).status],
    [180, 'ongoing'],
  );
  assert.equal(summarizeDay([p('in', 9), p('out', 13)], rules, today, at(13, 30)).status, 'ongoing');
});

test('today goes grey, yellow, red, green', () => {
  const toneOf = (punches: Punch[], now: number) => dayTone(summarizeDay(punches, rules, today, now));
  assert.equal(toneOf([], at(8)), 'idle');
  assert.equal(toneOf([p('in', 9)], at(17, 59)), 'working');
  assert.equal(toneOf([p('in', 9)], at(18)), 'done', 'turns green while still at work');
  assert.equal(toneOf([p('in', 9), p('out', 13)], at(13, 30)), 'short');
  assert.equal(toneOf([p('in', 9), p('out', 13), p('in', 14)], at(14, 5)), 'working');
  assert.equal(toneOf([p('in', 9), p('out', 18)], at(19)), 'done');
});

test('empty days', () => {
  assert.equal(summarizeDay([], rules, past, 0).status, 'absent');
  assert.equal(summarizeDay([], rules, { weekday: 0, when: 'past' }, 0).status, 'off');
  assert.equal(summarizeDay([], rules, today, at(8)).status, 'upcoming');
});

test('a work from home mark decides the day, even with punches', () => {
  assert.equal(summarizeDay([], rules, { ...past, wfh: true }, 0).status, 'wfh');
  assert.equal(summarizeDay([], rules, { ...today, wfh: true }, at(10)).status, 'wfh');
  const mixed = summarizeDay([p('in', 9), p('out', 13)], rules, { ...past, wfh: true }, 0);
  assert.equal(mixed.status, 'wfh');
  assert.equal(mixed.minutes, 240, 'punches are kept');
  assert.equal(dayTone(summarizeDay([p('in', 9)], rules, { ...today, wfh: true }, at(10))), 'wfh');
});

test('an arrival the admin rejected is not counted, one still waiting is', () => {
  const auto = (review: 'waiting' | 'rejected') => ({ ...p('in', 9), review });
  assert.equal(summarizeDay([auto('rejected')], rules, past, 0).status, 'absent');
  assert.equal(summarizeDay([auto('rejected'), p('in', 11), p('out', 18)], rules, past, 0).firstIn, at(11));
  assert.equal(summarizeDay([auto('waiting'), p('out', 18)], rules, past, 0).status, 'full');
});

test('drift between the two boundaries never changes the state', () => {
  assert.equal(isInsideZone(true, 130, office), true);
  assert.equal(isInsideZone(false, 130, office), false);
  assert.equal(isInsideZone(true, 151, office), false);
  assert.equal(canPunchManually(101, office), false);
});

test('auto punch fires only on crossing', () => {
  assert.equal(autoPunchFor(false, true, undefined), 'in');
  assert.equal(autoPunchFor(true, false, 'in'), 'out');
  assert.equal(autoPunchFor(true, true, 'out'), null, 'manual punch-out inside is respected');
  assert.equal(autoPunchFor(true, false, 'out'), null);
});

test('distance and the manual punch check match the server', () => {
  const office19 = { ...office, latitude: 19, longitude: 72.8 };
  const fix = (lat: number, accuracy: number | null = 20, mocked = false) => ({ latitude: lat, longitude: 72.8, accuracy, mocked, at: 0 });
  assert.equal(Math.round(distanceMetres(office19, fix(19.00405))), 450);
  assert.deepEqual(checkManualPunch(fix(19.00027), office19), { ok: true, distance: 30 });
  assert.deepEqual(checkManualPunch(fix(19.00405), office19), { ok: false, reason: 'far', distance: 450 });
  assert.equal(checkManualPunch(fix(19.00027, 76), office19).ok, false);
  assert.equal(checkManualPunch(fix(19.00027, null), office19).ok, false);
  assert.equal(checkManualPunch(fix(19.00027, 10, true), office19).ok, false);
  assert.deepEqual([formatDistance(34), formatDistance(456), formatDistance(2345)], ['30 m', '460 m', '2.3 km']);
});

test('coordinates', () => {
  assert.deepEqual(parseCoordinates('19.0176, 72.8562'), { latitude: 19.0176, longitude: 72.8562 });
  assert.equal(parseCoordinates('95, 10'), null);
  assert.equal(parseCoordinates('Mumbai'), null);
});

test('typed clock times', () => {
  assert.deepEqual(parseClock('12', '05', 'AM'), { hour: 0, minute: 5 });
  assert.deepEqual(parseClock('6', '45', 'PM'), { hour: 18, minute: 45 });
  assert.equal(parseClock('13', '00', 'PM'), null);
});

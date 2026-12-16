import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { before, test } from 'node:test';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/*
 * Runs against the local Supabase only: npx supabase start, then npm run test:db
 * The address is fixed on purpose, so this can never touch the real project.
 */
const URL = 'http://127.0.0.1:54321';
const status = JSON.parse(execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
const run = Date.now();

type User = SupabaseClient & { uid: string };
const client = (key: string) => createClient(URL, key, { auth: { persistSession: false, autoRefreshToken: false } });

async function signUp(name: string): Promise<User> {
  const c = client(status.PUBLISHABLE_KEY);
  const { data, error } = await c.auth.signUp({ email: `${name}.${run}@example.com`, password: 'correct-horse-9' });
  assert.ifError(error);
  return Object.assign(c, { uid: data.user!.id });
}
const call = async (c: SupabaseClient, fn: string, args = {}) => {
  const { data, error } = await c.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data;
};
const rows = async (c: SupabaseClient, table: string) => {
  const { data, error } = await c.from(table).select('*');
  if (error) throw new Error(error.message);
  return data;
};
const dayFromNow = (n: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(Date.now() + n * 86400000);

let boss: User, worker: User, rival: User, stranger: User;
let code: string;

before(async () => {
  [boss, worker, rival, stranger] = await Promise.all(['boss', 'worker', 'rival', 'stranger'].map(signUp));
  await call(boss, 'create_company', { company_name: 'Alpha', person_name: 'Boss One' });
  await call(rival, 'create_company', { company_name: 'Beta', person_name: 'Rival Boss' });
  code = (await rows(boss, 'companies'))[0].code;
  await call(boss, 'save_office', { office_name: 'HQ', lat: 19, lng: 72.8, punch_m: 100, exit_m: 150 });
});

// About 30 m and 450 m north of the office at 19, 72.8
const AT_DESK = { lat: 19.00027, lng: 72.8, accuracy: 20, mocked: false };
const AWAY = { lat: 19.00405, lng: 72.8, accuracy: 20, mocked: false };
type Keys = { auto_key: string; punch_key: string };
const newKeys = (): Keys => ({ auto_key: randomBytes(32).toString('hex'), punch_key: randomBytes(32).toString('hex') });
/** Registers a phone the way the app does, and remembers it as the one this person punches with. */
const keysOf = new Map<SupabaseClient, Keys>();
const register = (c: SupabaseClient, keys: Keys, more = {}) =>
  call(c, 'register_phone', { ...keys, phone_label: 'Test phone', phone_id: keys.auto_key.slice(0, 16), phone_unlock: 'biometric', ...more });
async function setUpPhone(c: SupabaseClient) {
  const keys = newKeys();
  await register(c, keys);
  keysOf.set(c, keys);
  return keys;
}
const punch = (c: SupabaseClient, punch_type: string, where: object = AT_DESK, punch_key = keysOf.get(c)?.punch_key ?? 'none') =>
  call(c, 'punch', { punch_type, punch_key, ...where });
/** An automatic punch: no login, like the phone in the background. */
const auto = (keys: Keys, punch_type: string, where: object = AT_DESK, seconds_ago = 0) =>
  call(client(status.PUBLISHABLE_KEY), 'auto_punch', { device_key: keys.auto_key, punch_type, seconds_ago, ...where });
/** Changes the local test database directly, to make time pass. */
const sql = (text: string) =>
  execFileSync('docker', ['exec', 'supabase_db_punchin-app', 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c', text], { stdio: ['ignore', 'ignore', 'pipe'] });
async function hire(name: string) {
  const c = await signUp(name);
  await call(c, 'join_company', { company_code: code, person_name: name, job_title: '' });
  await call(boss, 'decide_join', { member: c.uid, approve: true });
  return c;
}

test('someone who is not logged in can read and call nothing', async () => {
  const anon = client(status.PUBLISHABLE_KEY);
  for (const t of ['companies', 'offices', 'members', 'punches', 'corrections', 'wfh_days']) {
    await assert.rejects(rows(anon, t), /permission denied/, t);
  }
  await assert.rejects(call(anon, 'create_company', { company_name: 'X1', person_name: 'X1' }), /permission denied/);
  await assert.rejects(call(anon, 'server_time'), /permission denied/);
});

test('joining needs a real code, ignores case and dashes, and waits for approval', async () => {
  await assert.rejects(call(worker, 'join_company', { company_code: 'NOPE-1234', person_name: 'Worker', job_title: '' }), /No company/);
  await call(worker, 'join_company', { company_code: code.toLowerCase().replace('-', ' '), person_name: 'Worker', job_title: 'Tester' });
  assert.equal((await rows(worker, 'members'))[0].status, 'pending');
  await assert.rejects(punch(worker, 'in'), /not active/);
  await assert.rejects(call(worker, 'join_company', { company_code: code, person_name: 'Worker', job_title: '' }), /already belong/);
  await assert.rejects(call(worker, 'create_company', { company_name: 'Gamma', person_name: 'Worker' }), /already belong/);
});

test('nobody can approve themselves, and another company’s admin cannot either', async () => {
  for (const c of [worker, rival, stranger]) {
    await assert.rejects(call(c, 'decide_join', { member: worker.uid, approve: true }));
  }
  await call(boss, 'decide_join', { member: worker.uid, approve: true });
  assert.equal((await rows(worker, 'members'))[0].status, 'active');
  await setUpPhone(worker);
});

test('tables cannot be written directly, even by an admin', async () => {
  for (const c of [worker, boss]) {
    const tries = [
      c.from('members').update({ role: 'admin' }).eq('id', worker.uid),
      c.from('punches').insert({ member_id: worker.uid, company_id: (await rows(boss, 'companies'))[0].id, type: 'in', source: 'manual', day: dayFromNow(0) }),
      c.from('punches').delete().eq('member_id', worker.uid),
      c.from('companies').update({ required_minutes: 60 }).neq('name', ''),
      c.from('wfh_days').delete().eq('member_id', worker.uid),
      c.from('corrections').update({ status: 'approved' }).eq('member_id', worker.uid),
      c.from('wfh_days').update({ status: 'approved' }).eq('member_id', worker.uid),
      c.from('devices').update({ status: 'active' }).eq('member_id', worker.uid),
      c.from('punches').update({ review: 'confirmed' }).eq('member_id', worker.uid),
    ];
    for (const attempt of tries) assert.match((await attempt).error?.message ?? 'ALLOWED', /permission denied/);
  }
});

test('punches alternate, use server time, and a double tap records once', async () => {
  await assert.rejects(punch(worker, 'out'), /already punched out/);
  const both = await Promise.allSettled([1, 2].map(() => punch(worker, 'in')));
  assert.equal(both.filter((r) => r.status === 'fulfilled').length, 1);
  await assert.rejects(punch(worker, 'sideways'), /Unknown punch/);
  await auto(keysOf.get(worker)!, 'out', AWAY, 0);
  const list = await rows(worker, 'punches');
  assert.equal(list.length, 2);
  assert.equal(list[0].day, dayFromNow(0));
  assert.ok(Math.abs(Date.parse(list[0].at) - Date.now()) < 60_000);
  assert.deepEqual([list[0].distance_m, list[1].distance_m], [30, 450], 'only distance is stored');
  assert.ok(!('lat' in list[0]) && !('latitude' in list[0]));
});

test('punches need a clear, real position at the office', async () => {
  await assert.rejects(punch(worker, 'in', AWAY), /450 m from the office. Punching works within 100 m/);
  await assert.rejects(punch(worker, 'in', { ...AT_DESK, accuracy: 76 }), /unclear/);
  await assert.rejects(punch(worker, 'in', { ...AT_DESK, mocked: true }), /fake location/);
  await assert.rejects(punch(worker, 'in', { lat: null, lng: null, accuracy: 10, mocked: false }), /location is missing/);
  await punch(worker, 'in');
  await assert.rejects(punch(worker, 'out', AWAY), /450 m/, 'no punching out by hand from home');
  await punch(worker, 'out');
  assert.equal((await rows(worker, 'punches')).length, 4);
});

test('nobody can punch before the office is set', async () => {
  const solo = await signUp('solo');
  await call(solo, 'create_company', { company_name: 'Solo', person_name: 'Solo Boss' });
  await assert.rejects(punch(solo, 'in'), /hasn’t set the office/);
});

test('work from home: today and later only', async () => {
  await assert.rejects(call(worker, 'set_wfh', { on_day: dayFromNow(-1), marked: true }), /Past days/);
  await call(worker, 'set_wfh', { on_day: dayFromNow(1), marked: true });
  await call(worker, 'set_wfh', { on_day: dayFromNow(1), marked: true });
  assert.equal((await rows(boss, 'wfh_days')).length, 1);
});

test('work from home counts only after the right admin approves it', async () => {
  const day = dayFromNow(1);
  const status = async () => (await rows(worker, 'wfh_days'))[0]?.status;
  const decide = (c: SupabaseClient, approve: boolean) => call(c, 'decide_wfh', { member: worker.uid, on_day: day, approve });
  assert.equal(await status(), 'pending');
  for (const c of [worker, rival]) await assert.rejects(decide(c, true));
  await decide(boss, false);
  assert.equal(await status(), 'rejected');
  await call(worker, 'set_wfh', { on_day: day, marked: true });
  assert.equal(await status(), 'pending', 'asking again after a refusal');
  await decide(boss, true);
  await assert.rejects(decide(boss, false), /no longer waiting/);
  await call(worker, 'set_wfh', { on_day: day, marked: true });
  assert.equal(await status(), 'approved', 'asking again keeps the approval');
  await call(worker, 'set_wfh', { on_day: day, marked: false });
  await call(worker, 'set_wfh', { on_day: day, marked: true });
  assert.equal(await status(), 'pending', 'an approval can’t be reused after removing the day');
});

test('a correction changes attendance only after the right admin approves it', async () => {
  const day = dayFromNow(-2);
  const ask = (type: string, time: string) => call(worker, 'request_correction', { on_day: day, punch_type: type, at_time: time, why: 'Battery died' });
  await assert.rejects(ask('out', '18:30'), /Correct the punch-in first/);
  await assert.rejects(call(worker, 'request_correction', { on_day: dayFromNow(0), punch_type: 'in', at_time: '09:00', why: 'Battery died' }), /Only past days/);
  await ask('in', '09:00');
  await assert.rejects(ask('in', '09:05'), /already waiting/);
  const id = (await rows(boss, 'corrections'))[0].id;
  for (const c of [worker, rival]) await assert.rejects(call(c, 'decide_correction', { correction: id, approve: true }));
  assert.equal((await rows(worker, 'punches')).length, 4);
  await call(boss, 'decide_correction', { correction: id, approve: true });
  await assert.rejects(call(boss, 'decide_correction', { correction: id, approve: true }), /no longer waiting/);
  const added = (await rows(worker, 'punches')).find((p) => p.source === 'corrected');
  assert.equal(added.day, day);
  assert.equal(new Date(added.at).toISOString(), `${day}T03:30:00.000Z`, '9:00 in India');
  await assert.rejects(ask('out', '08:00'), /after the first punch-in/);
});

test('only admins change settings, within limits', async () => {
  const office = { office_name: 'HQ', lat: 19, lng: 72.8, punch_m: 100, exit_m: 150 };
  await assert.rejects(call(worker, 'save_office', office), /Only an admin/);
  await assert.rejects(call(boss, 'save_office', { ...office, exit_m: 110 }), /violates check/);
  await call(boss, 'save_office', { ...office, office_name: 'HQ 2' });
  assert.equal((await rows(worker, 'offices'))[0].name, 'HQ 2');
  await assert.rejects(call(worker, 'save_rules', { full_day_minutes: 60, off_days: [] }), /Only an admin/);
  await call(boss, 'save_rules', { full_day_minutes: 510, off_days: [0] });
});

test('companies never see each other, and employees never see colleagues', async () => {
  const mate = await signUp('mate');
  await call(mate, 'join_company', { company_code: code, person_name: 'Mate', job_title: '' });
  assert.equal((await rows(mate, 'offices')).length, 0, 'not while pending');
  await call(boss, 'decide_join', { member: mate.uid, approve: true });
  assert.equal((await rows(mate, 'members')).length, 1);
  for (const t of ['punches', 'corrections', 'wfh_days']) {
    assert.equal((await rows(mate, t)).length, 0, `colleague ${t}`);
    assert.equal((await rows(rival, t)).length, 0, `rival ${t}`);
    assert.equal((await rows(stranger, t)).length, 0, `stranger ${t}`);
    assert.ok((await rows(boss, t)).length > 0, `boss ${t}`);
  }
  assert.deepEqual((await rows(rival, 'companies')).map((c) => c.name), ['Beta']);
  assert.equal((await rows(rival, 'members')).length, 1);
  assert.equal((await rows(stranger, 'companies')).length, 0);
  assert.equal((await rows(boss, 'members')).length, 3);
});

test('a declined person can try again', async () => {
  const c = await signUp('declined');
  const join = () => call(c, 'join_company', { company_code: code, person_name: 'Again', job_title: '' });
  await join();
  await call(boss, 'decide_join', { member: c.uid, approve: false });
  await join();
  await call(c, 'cancel_join');
  assert.equal((await rows(c, 'members')).length, 0);
});

test('automatic punches: the phone’s key proves who it is, and the uptime clock sets the time', async () => {
  const walker = await hire('walker');
  const keys = await setUpPhone(walker);
  const phone = client(status.PUBLISHABLE_KEY);

  await assert.rejects(auto({ ...keys, auto_key: 'wrong' }, 'in'), /unknown device/);
  await assert.rejects(auto({ ...keys, auto_key: keys.punch_key }, 'in'), /unknown device/, 'the two keys are not interchangeable');
  // The phone retries on 5xx, so refusals that can never succeed must come back as 4xx.
  const httpStatus = async (device_key: string, where = AT_DESK) =>
    (await fetch(`${URL}/rest/v1/rpc/auto_punch`, {
      method: 'POST',
      headers: { apikey: status.PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ device_key, punch_type: 'in', seconds_ago: 0, ...where }),
    })).status;
  assert.equal(await httpStatus('wrong'), 403);
  assert.equal(await httpStatus(keys.auto_key, AWAY), 400);
  await assert.rejects(auto(keys, 'in', AWAY), /not at the office/);
  await assert.rejects(auto(keys, 'in', { ...AT_DESK, mocked: true }), /fake location/);
  await assert.rejects(auto(keys, 'in', { ...AT_DESK, accuracy: 151 }), /unclear/);
  await assert.rejects(auto(keys, 'in', AT_DESK, 13 * 3600), /too old/);
  assert.equal(await auto(keys, 'in', { ...AT_DESK, accuracy: 120 }, 600), 'confirm');
  assert.equal(await auto(keys, 'in', AT_DESK, 60), 'skipped: already in');
  await assert.rejects(auto(keys, 'out'), /still at the office/);
  assert.equal(await auto(keys, 'out', AWAY, 900), 'skipped: a later punch exists', 'an older event never goes after a newer one');
  assert.equal(await auto(keys, 'out', AWAY, 30), 'saved');
  const list = await rows(walker, 'punches');
  assert.deepEqual(list.map((p) => `${p.type}:${p.source}`), ['in:auto', 'out:auto']);
  assert.ok(Math.abs(Date.now() - 600_000 - Date.parse(list[0].at)) < 30_000, 'time comes from seconds_ago');

  // The key can't be used to read anything, and other functions still need a login.
  for (const t of ['punches', 'devices']) await assert.rejects(rows(phone, t), /permission denied/);
  await assert.rejects(register(phone, newKeys()), /permission denied/);
  await assert.rejects(call(phone, 'confirm_arrival', { punch_key: keys.punch_key }), /permission denied/);
});

const phonesOf = async (c: SupabaseClient, uid: string) => {
  const { data, error } = await c.from('devices').select('id, member_id, status, unlock, label, same_phone, shared_with').eq('member_id', uid).in('status', ['active', 'pending']).order('created_at');
  assert.ifError(error);
  return data as { id: string; status: string; same_phone: boolean; shared_with: string | null }[];
};

test('punches come from one phone, and only the admin can move someone to another', async () => {
  const ana = await hire('ana');
  await assert.rejects(punch(ana, 'in'), /isn’t your registered phone/, 'no phone yet');
  const first = await setUpPhone(ana);
  await punch(ana, 'in');

  // A colleague with Ana's password, on another phone.
  const second = newKeys();
  const id = await register(ana, second);
  assert.equal(await register(ana, second), id, 'sending the same keys again changes nothing');
  await assert.rejects(punch(ana, 'out', AT_DESK, second.punch_key), /isn’t your registered phone/);
  await assert.rejects(punch(ana, 'out', AT_DESK, first.auto_key), /isn’t your registered phone/, 'the background key can’t punch by hand');
  await assert.rejects(auto(second, 'out', AWAY), /unknown device/);
  await punch(ana, 'out');
  for (const c of [ana, rival]) await assert.rejects(call(c, 'decide_phone', { phone: id, approve: true }));
  assert.deepEqual((await phonesOf(boss, ana.uid)).map((p) => p.status), ['active', 'pending']);

  await call(boss, 'decide_phone', { phone: id, approve: false });
  await assert.rejects(punch(ana, 'in', AT_DESK, second.punch_key), /isn’t your registered phone/);

  const third = newKeys();
  await call(boss, 'decide_phone', { phone: await register(ana, third), approve: true });
  await punch(ana, 'in', AT_DESK, third.punch_key);
  await assert.rejects(punch(ana, 'out'), /isn’t your registered phone/, 'the old phone stops');
  await assert.rejects(auto(first, 'out', AWAY), /unknown device/);
  assert.equal((await phonesOf(boss, ana.uid)).length, 1);

  // Somebody else's key is worthless with a different login.
  await assert.rejects(punch(worker, 'in', AT_DESK, third.punch_key), /isn’t your registered phone/);
});

test('the admin sees when a phone is shared or only set up again, and nobody sees the keys', async () => {
  const [bo, cy] = [await hire('bo'), await hire('cy')];
  await register(bo, newKeys(), { phone_id: 'shared-phone' });
  await register(cy, newKeys(), { phone_id: 'shared-phone' });
  const [asked] = await phonesOf(boss, cy.uid);
  assert.deepEqual([asked.status, asked.shared_with], ['pending', bo.uid], 'a first phone that a colleague uses needs the admin');
  await register(bo, newKeys(), { phone_id: 'shared-phone' });
  assert.equal((await phonesOf(boss, bo.uid))[1].same_phone, true);

  assert.equal((await phonesOf(bo, cy.uid)).length, 0);
  assert.equal((await phonesOf(rival, bo.uid)).length, 0);
  for (const column of ['key_hash', 'punch_hash', 'android_id']) {
    assert.match((await boss.from('devices').select(column)).error?.message ?? 'ALLOWED', /permission denied/, column);
  }
  await assert.rejects(register(bo, newKeys(), { phone_id: ' ' }), /couldn’t be set up/);
  await assert.rejects(register(bo, { auto_key: 'short', punch_key: 'short2' }), /couldn’t be set up/);
});

test('PIN works only while the admin allows it', async () => {
  const dee = await hire('dee');
  const keys = newKeys();
  const allow = (c: SupabaseClient, allowed: boolean) => call(c, 'set_pin_allowed', { member: dee.uid, allowed });
  await assert.rejects(register(dee, keys, { phone_unlock: 'pin' }), /Ask your admin to allow PIN/);
  await assert.rejects(allow(dee, true), /Only an admin/);
  await assert.rejects(allow(rival, true), /isn’t in your company/);
  await allow(boss, true);
  await register(dee, keys, { phone_unlock: 'pin' });
  await punch(dee, 'in', AT_DESK, keys.punch_key);
  await allow(boss, false);
  await assert.rejects(punch(dee, 'out', AT_DESK, keys.punch_key), /PIN is no longer allowed/);
});

test('an automatic arrival is confirmed in time, or the admin decides', async () => {
  const eve = await hire('eve');
  const keys = await setUpPhone(eve);
  const review = async () => (await rows(eve, 'punches')).sort((a, b) => a.at.localeCompare(b.at)).map((p) => p.review);
  const confirm = (punch_key: string) => call(eve, 'confirm_arrival', { punch_key });

  assert.equal(await auto(keys, 'in', AT_DESK, 3000), 'confirm');
  const [arrival] = await rows(eve, 'punches');
  assert.ok(Math.abs(Date.parse(arrival.confirm_by) - Date.now() - 30 * 60_000) < 30_000, 'half an hour from when the phone is told');
  await assert.rejects(confirm(newKeys().punch_key), /isn’t your registered phone/);
  await assert.rejects(confirm(keys.auto_key), /isn’t your registered phone/);
  await assert.rejects(call(boss, 'decide_arrival', { arrival: arrival.id, approve: false }), /isn’t waiting for you/, 'not before the half hour is over');
  await confirm(keys.punch_key);
  assert.deepEqual(await review(), ['confirmed']);
  // Back from lunch: no second question.
  assert.equal(await auto(keys, 'out', AWAY, 2000), 'saved');
  assert.equal(await auto(keys, 'in', AT_DESK, 1000), 'saved');

  // Somebody who never confirms.
  const fay = await hire('fay');
  const hers = await setUpPhone(fay);
  await auto(hers, 'in', AT_DESK, 60);
  sql(`update public.punches set confirm_by = now() - interval '1 second' where member_id = '${fay.uid}'`);
  const id = (await rows(fay, 'punches'))[0].id;
  await assert.rejects(call(fay, 'confirm_arrival', { punch_key: hers.punch_key }), /time to confirm has passed/);
  for (const c of [fay, rival]) await assert.rejects(call(c, 'decide_arrival', { arrival: id, approve: true }));
  await call(boss, 'decide_arrival', { arrival: id, approve: false });
  assert.equal((await rows(fay, 'punches'))[0].review, 'rejected');
  await assert.rejects(punch(fay, 'out'), /already punched out/, 'a rejected arrival doesn’t count as being in');
  await punch(fay, 'in');
});

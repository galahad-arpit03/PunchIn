import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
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
const punch = (c: SupabaseClient, punch_type: string, punch_source = 'manual', where = AT_DESK) =>
  call(c, 'punch', { punch_type, punch_source, ...where });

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
    ];
    for (const attempt of tries) assert.match((await attempt).error?.message ?? 'ALLOWED', /permission denied/);
  }
});

test('punches alternate, use server time, and a double tap records once', async () => {
  await assert.rejects(punch(worker, 'out'), /already punched out/);
  const both = await Promise.allSettled([1, 2].map(() => punch(worker, 'in')));
  assert.equal(both.filter((r) => r.status === 'fulfilled').length, 1);
  await assert.rejects(punch(worker, 'out', 'corrected'), /Unknown punch/);
  await punch(worker, 'out', 'auto', AWAY);
  const list = await rows(worker, 'punches');
  assert.equal(list.length, 2);
  assert.equal(list[0].day, dayFromNow(0));
  assert.ok(Math.abs(Date.parse(list[0].at) - Date.now()) < 60_000);
  assert.deepEqual([list[0].distance_m, list[1].distance_m], [30, 450], 'only distance is stored');
  assert.ok(!('lat' in list[0]) && !('latitude' in list[0]));
});

test('punches need a clear, real position at the office', async () => {
  await assert.rejects(punch(worker, 'in', 'manual', AWAY), /450 m from the office. Punching works within 100 m/);
  await assert.rejects(punch(worker, 'in', 'auto', AWAY), /450 m/);
  await assert.rejects(punch(worker, 'in', 'manual', { ...AT_DESK, accuracy: 76 }), /unclear/);
  await assert.rejects(punch(worker, 'in', 'manual', { ...AT_DESK, mocked: true }), /fake location/);
  await assert.rejects(call(worker, 'punch', { punch_type: 'in', punch_source: 'manual', lat: null, lng: null, accuracy: 10, mocked: false }), /location is missing/);
  await punch(worker, 'in');
  await assert.rejects(punch(worker, 'out', 'manual', AWAY), /450 m/, 'no punching out by hand from home');
  await assert.rejects(punch(worker, 'out', 'auto'), /still at the office/);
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

test('automatic punches: the device key proves who it is, and the uptime clock sets the time', async () => {
  const walker = await signUp('walker');
  await call(walker, 'join_company', { company_code: code, person_name: 'Walker', job_title: '' });
  await call(boss, 'decide_join', { member: walker.uid, approve: true });
  const key = await call(walker, 'register_device');
  const phone = client(status.PUBLISHABLE_KEY); // no login, like the phone in the background
  const auto = (punch_type: string, where = AT_DESK, seconds_ago = 60, device_key = key) =>
    call(phone, 'auto_punch', { device_key, punch_type, seconds_ago, ...where });

  await assert.rejects(auto('in', AT_DESK, 60, 'wrong'), /unknown device/);
  // The phone retries on 5xx, so refusals that can never succeed must come back as 4xx.
  const httpStatus = async (device_key: string, where = AT_DESK) =>
    (await fetch(`${URL}/rest/v1/rpc/auto_punch`, {
      method: 'POST',
      headers: { apikey: status.PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ device_key, punch_type: 'in', seconds_ago: 0, ...where }),
    })).status;
  assert.equal(await httpStatus('wrong'), 403);
  assert.equal(await httpStatus(key, AWAY), 400);
  await assert.rejects(auto('in', AWAY), /not at the office/);
  await assert.rejects(auto('in', { ...AT_DESK, mocked: true }), /fake location/);
  await assert.rejects(auto('in', { ...AT_DESK, accuracy: 151 }), /unclear/);
  await assert.rejects(auto('in', AT_DESK, 13 * 3600), /too old/);
  assert.equal(await auto('in', { ...AT_DESK, accuracy: 120 }, 600), 'saved');
  assert.equal(await auto('in'), 'skipped: already in');
  await assert.rejects(auto('out'), /still at the office/);
  assert.equal(await auto('out', AWAY, 900), 'skipped: a later punch exists', 'an older event never goes after a newer one');
  assert.equal(await auto('out', AWAY, 30), 'saved');
  const list = await rows(walker, 'punches');
  assert.deepEqual(list.map((p) => `${p.type}:${p.source}`), ['in:auto', 'out:auto']);
  assert.ok(Math.abs(Date.now() - 600_000 - Date.parse(list[0].at)) < 30_000, 'time comes from seconds_ago');
  assert.equal((await rows(boss, 'punches')).filter((p) => p.member_id === walker.uid).length, 2);

  // The key can't be used to read anything, and other functions still need a login.
  for (const t of ['punches', 'devices']) await assert.rejects(rows(phone, t), /permission denied/);
  await assert.rejects(call(phone, 'register_device'), /permission denied/);

  // A new phone replaces the old one, and logging out forgets the key.
  const second = await call(walker, 'register_device');
  await assert.rejects(auto('in'), /unknown device/);
  await call(walker, 'forget_device', { device_key: second });
  await assert.rejects(auto('in', AT_DESK, 60, second), /unknown device/);
});

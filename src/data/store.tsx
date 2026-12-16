import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { counted, summarizeDay, type Fix } from '@/lib/attendance';
import { dateFromKey, dayKey, daysInMonth, formatShortDate, formatTime } from '@/lib/dates';
import { stopAutoPunch } from '@/lib/autopunch';
import { phoneState, setUpPhone, unlockPunchKey } from '@/lib/phone';
import { isConfigured, supabase } from '@/lib/supabase';
import type {
  Arrival, Correction, DaySummary, Member, Office, Phone, PhoneUnlock, Punch, PunchSource, PunchType, Review, Rules, WfhDay,
} from '@/lib/types';

/*
 * Everything the screens know comes from here. Reads go straight to the tables, where the
 * database only returns rows this person may see. Changes go through database functions.
 */

export type Status = 'loading' | 'unconfigured' | 'offline' | 'signedOut' | 'noCompany' | 'pending' | 'employee' | 'admin';

type PunchBook = Record<string, Record<string, Punch[]>>;
type Company = { name: string; code: string };

type Data = {
  me: Member | null;
  company: Company;
  rules: Rules;
  office: Office | null;
  members: Member[];
  corrections: Correction[];
  wfh: WfhDay[];
  phones: Phone[];
  arrivals: Arrival[];
};

const emptyData: Data = {
  me: null, company: { name: '', code: '' }, rules: { requiredMinutes: 540, weeklyOff: [0, 6] },
  office: null, members: [], corrections: [], wfh: [], phones: [], arrivals: [],
};

const REFRESH_EVERY = 30_000;
const PAGE = 1000;
const HISTORY_DAYS = 130;
const PUNCH_COLUMNS = 'id, member_id, type, source, at, day, review, confirm_by';

const daysAgo = (today: string, n: number) => {
  const d = dateFromKey(today);
  d.setDate(d.getDate() - n);
  return dayKey(d);
};

/** The server returns at most 1000 rows at a time, so big companies need several requests. */
async function allRows<Row>(page: (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: { message: string } | null }>) {
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE) return rows;
  }
}

async function fetchPunches(from: string, to: string) {
  return allRows((a, b) =>
    supabase.from('punches').select(PUNCH_COLUMNS).gte('day', from).lte('day', to).order('at').order('id').range(a, b),
  );
}
type PunchRow = Awaited<ReturnType<typeof fetchPunches>>[number];

const toPunch = (r: PunchRow): Punch => ({
  id: r.id, type: r.type as PunchType, source: r.source as PunchSource, at: Date.parse(r.at),
  review: (r.review as Review | null) ?? undefined, confirmBy: r.confirm_by ? Date.parse(r.confirm_by) : undefined,
});

/** Replaces every punch between two days with what the server says. */
function mergePunches(book: PunchBook, rows: PunchRow[], from: string, to: string): PunchBook {
  const next: PunchBook = {};
  for (const [id, days] of Object.entries(book)) {
    next[id] = Object.fromEntries(Object.entries(days).filter(([day]) => day < from || day > to));
  }
  for (const r of rows) {
    const days = (next[r.member_id] ??= {});
    (days[r.day] ??= []).push(toPunch(r));
  }
  return next;
}

export function friendlyError(error: unknown) {
  const message = (error as { message?: string })?.message ?? '';
  if (/fetch|network|timed? ?out|abort/i.test(message)) return 'No connection. Check your internet and try again';
  if (/invalid login/i.test(message)) return 'That email and password don’t match';
  if (/already registered/i.test(message)) return 'That email already has an account. Log in instead';
  if (/email not confirmed/i.test(message)) return 'Confirm your email first, then log in';
  // Supabase's built-in email service: 2 an hour, and only to the project's own team.
  if (/email rate limit|email address .*(not authorized|invalid)|sending .*email/i.test(message)) {
    return 'Sign-up is blocked because Supabase can’t send the confirmation email. Turn off Confirm email in Supabase';
  }
  if (/logins are disabled|signups are disabled|signups not allowed/i.test(message)) return 'Email sign-up is turned off in Supabase';
  if (/rate limit|too many/i.test(message)) return 'Too many tries. Wait a few minutes and try again';
  if (/should be different|same.?password/i.test(message)) return 'Choose a password you haven’t used before';
  if (/reauthenticat|nonce/i.test(message)) return 'For safety, log out and log in again, then change your password';
  if (/weak|password should/i.test(message)) return 'Choose a longer or less common password';
  if (/violates|invalid input/i.test(message)) return 'Some of those values aren’t allowed';
  return message || 'Something went wrong. Try again';
}

/** Everything the admin still has to decide. */
function waitingFor(data: Data, now: number) {
  const pending = <X extends { status: string }>(list: X[]) => list.filter((x) => x.status === 'pending');
  const lists = {
    // Only after the person's own half hour to confirm is over.
    arrivals: data.arrivals.filter((a) => a.review === 'waiting' && a.confirmBy <= now),
    phones: pending(data.phones),
    wfh: pending(data.wfh),
    corrections: pending(data.corrections),
    joins: pending(data.members),
  };
  return { ...lists, count: Object.values(lists).reduce((n, list) => n + list.length, 0) };
}

function useStoreValue() {
  const [uid, setUid] = useState<string | null | undefined>(undefined);
  const [status, setStatus] = useState<Status>(isConfigured ? 'loading' : 'unconfigured');
  const [data, setData] = useState(emptyData);
  const [punches, setPunches] = useState<PunchBook>({});
  const [loadedMonths, setLoadedMonths] = useState<string[]>([]);
  const [toast, setToast] = useState<{ id: number; text: string; problem: boolean } | null>(null);
  const [clock, setClock] = useState(() => ({ real: Date.now(), offset: 0 }));

  const latest = useRef(0);
  const known = useRef({ status: status as Status, decided: '' });
  const toastId = useRef(0);

  const now = clock.real + clock.offset;
  const today = dayKey(now);
  const notify = useCallback((text: string, problem = false) => setToast({ id: ++toastId.current, text, problem }), []);

  useEffect(() => {
    const timer = setInterval(() => setClock((c) => ({ ...c, real: Date.now() })), 5000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!isConfigured) return;
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => setUid(session?.user.id ?? null));
    return () => listener.subscription.unsubscribe();
  }, []);

  const apply = useCallback((next: Status) => {
    known.current.status = next;
    setStatus(next);
  }, []);

  const clear = useCallback(() => {
    latest.current += 1;
    known.current.decided = '';
    setData(emptyData);
    setPunches({});
    setLoadedMonths([]);
  }, []);

  /** Brings everything up to date. Only the newest call may change what is shown. */
  const refresh = useCallback(async () => {
    const turn = ++latest.current;
    const stale = () => turn !== latest.current;
    const { data: auth } = await supabase.auth.getSession();
    if (stale()) return;
    const id = auth.session?.user.id;
    if (!id) return apply('signedOut');

    const mine = await supabase.from('members').select('*').eq('id', id).maybeSingle();
    if (mine.error) throw mine.error;
    if (stale()) return;
    if (!mine.data) {
      if (known.current.status === 'pending') notify('Your request to join was declined', true);
      setData(emptyData);
      return apply('noCompany');
    }

    const toMember = (m: NonNullable<typeof mine.data>): Member => ({
      id: m.id, name: m.name, title: m.title, email: m.email,
      role: m.role as Member['role'], status: m.status as Member['status'], joined: dayKey(Date.parse(m.created_at)), pinAllowed: m.pin_allowed,
    });
    const me = toMember(mine.data);
    const [company, time] = await Promise.all([supabase.from('companies').select('*').single(), supabase.rpc('server_time')]);
    if (company.error) throw company.error;
    if (time.error) throw time.error;
    if (stale()) return;
    const offset = Date.parse(time.data) - Date.now();
    const base = {
      me,
      company: { name: company.data.name, code: company.data.code },
      rules: { requiredMinutes: company.data.required_minutes, weeklyOff: company.data.weekly_off },
    };
    if (me.status === 'pending') {
      setData({ ...emptyData, ...base });
      return apply('pending');
    }

    const day = dayKey(Date.now() + offset);
    const since = daysAgo(day, HISTORY_DAYS);
    const [office, members, corrections, wfh, phones, arrivals, todayRows] = await Promise.all([
      supabase.from('offices').select('*').maybeSingle(),
      allRows((a, b) => supabase.from('members').select('*').order('name').order('id').range(a, b)),
      allRows((a, b) => supabase.from('corrections').select('*').gte('day', since).order('created_at', { ascending: false }).order('id').range(a, b)),
      allRows((a, b) => supabase.from('wfh_days').select('member_id, day, status').gte('day', since).order('day').order('member_id').range(a, b)),
      allRows((a, b) =>
        supabase.from('devices').select('id, member_id, status, unlock, label, same_phone, shared_with')
          .in('status', ['active', 'pending']).order('created_at').order('id').range(a, b),
      ),
      // Confirmed arrivals need nothing more, so only the others are fetched.
      allRows((a, b) =>
        supabase.from('punches').select(PUNCH_COLUMNS).gte('day', since).in('review', ['waiting', 'approved', 'rejected'])
          .order('at').order('id').range(a, b),
      ),
      fetchPunches(day, day),
    ]);
    if (office.error) throw office.error;
    if (stale()) return;

    const o = office.data;
    setClock({ real: Date.now(), offset });
    setData({
      ...base,
      office: o && { name: o.name, latitude: o.latitude, longitude: o.longitude, punchRadius: o.punch_radius, exitRadius: o.exit_radius },
      members: members.map(toMember),
      corrections: corrections.map((c) => ({
        id: c.id, employeeId: c.member_id, dayKey: c.day, type: c.type as PunchType, at: Date.parse(c.at),
        reason: c.reason, status: c.status as Correction['status'],
      })),
      wfh: wfh.map((w) => ({ employeeId: w.member_id, dayKey: w.day, status: w.status as WfhDay['status'] })),
      phones: phones.map((p) => ({
        id: p.id, memberId: p.member_id, status: p.status as Phone['status'], unlock: p.unlock as PhoneUnlock,
        label: p.label, samePhone: p.same_phone, sharedWith: p.shared_with,
      })),
      arrivals: arrivals.map((r) => ({ ...toPunch(r), employeeId: r.member_id, dayKey: r.day }) as Arrival),
    });
    setPunches((book) => mergePunches(book, todayRows, day, day));

    // A decision changes a past day, so months already on the phone must be fetched again.
    const decided = [
      ...corrections.filter((c) => c.status === 'approved').map((c) => c.id),
      ...arrivals.filter((a) => a.review !== 'waiting').map((a) => a.id),
    ].sort().join();
    if (known.current.decided !== decided) setLoadedMonths([]);
    known.current.decided = decided;
    apply(me.role);
  }, [apply, notify]);

  /** For background refreshes: keep showing what we have if the connection drops. */
  const quietRefresh = useCallback(async () => {
    try {
      await refresh();
    } catch {
      if (known.current.status === 'loading') apply('offline');
    }
  }, [refresh, apply]);

  useEffect(() => {
    if (uid === undefined) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state follows the server, not a render
    void quietRefresh();
    if (uid === null) return;
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void quietRefresh();
    }, REFRESH_EVERY);
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        supabase.auth.startAutoRefresh();
        void quietRefresh();
      } else {
        supabase.auth.stopAutoRefresh();
      }
    });
    return () => {
      clearInterval(timer);
      listener.remove();
    };
  }, [uid, quietRefresh]);

  const loadMonth = useCallback(async (id: string) => {
    const [year, month] = id.split('-').map(Number);
    const days = daysInMonth({ year, month: month - 1 });
    const from = days[0];
    const to = days[days.length - 1];
    const person = known.current.status;
    try {
      const rows = await fetchPunches(from, to);
      if (known.current.status !== person) return;
      setPunches((book) => mergePunches(book, rows, from, to));
      setLoadedMonths((list) => (list.includes(id) ? list : [...list, id]));
    } catch (error) {
      notify(friendlyError(error), true);
    }
  }, [notify]);

  /** Runs one change on the server, then shows the result. Returns false, with a message, if it failed. */
  async function change(action: () => PromiseLike<{ error: unknown }>, done?: string) {
    try {
      const { error } = await action();
      if (error) throw error;
    } catch (error) {
      notify(friendlyError(error), true);
      return false;
    }
    if (done) notify(done);
    else setToast(null);
    await quietRefresh();
    return true;
  }

  async function ensureAccount(email: string, password: string) {
    if (uid) return { error: null };
    const { data: auth, error } = await supabase.auth.signUp({ email: email.trim(), password });
    if (error) return { error };
    if (!auth.session) return { error: new Error('Check your inbox to confirm your email, then log in') };
    return { error: null };
  }

  const me = data.me;
  const dayPunches = (id: string, key: string) => punches[id]?.[key] ?? [];
  const wfhBook = useMemo(() => new Map(data.wfh.map((w) => [`${w.employeeId} ${w.dayKey}`, w.status])), [data.wfh]);
  const wfhStatus = (id: string, key: string) => wfhBook.get(`${id} ${key}`);
  /** Only an approved day counts as work from home. */
  const isWfh = (id: string, key: string) => wfhStatus(id, key) === 'approved';
  const phone = me ? phoneState(me.id, data.phones, me.pinAllowed) : 'unsupported';

  const summary = (id: string, key: string): DaySummary => {
    const list = dayPunches(id, key);
    const joined = data.members.find((m) => m.id === id)?.joined;
    if (list.length === 0 && joined && key < joined) return { status: 'before', minutes: 0, isIn: false };
    return summarizeDay(
      list,
      data.rules,
      { weekday: dateFromKey(key).getDay(), when: key < today ? 'past' : key > today ? 'future' : 'today', wfh: isWfh(id, key) },
      now,
    );
  };

  return {
    status,
    signedIn: !!uid,
    now,
    today,
    toast,
    // Screens that use `me` only open once there is a member.
    me: me as Member,
    company: data.company,
    rules: data.rules,
    office: data.office,
    employees: data.members.filter((m) => m.role === 'employee' && m.status === 'active'),
    corrections: data.corrections,
    wfhDays: data.wfh,
    phones: data.phones,
    arrivals: data.arrivals,
    phone,
    waiting: waitingFor(data, now),
    notify,
    dayPunches,
    summary,
    isWfh,
    wfhStatus,
    loadedMonths,
    loadMonth,

    async retry() {
      apply('loading');
      await quietRefresh();
    },
    /** Pull to refresh. Also fetches the visible months again. */
    async reload() {
      try {
        await refresh();
        setLoadedMonths([]);
      } catch (error) {
        notify(friendlyError(error), true);
      }
    },

    logIn: (email: string, password: string) =>
      change(() => supabase.auth.signInWithPassword({ email: email.trim(), password })),
    async logOut() {
      // The phone stays registered to this person: otherwise logging out would be a way around the admin.
      await stopAutoPunch().catch(() => undefined);
      await supabase.auth.signOut({ scope: 'local' });
      clear();
      apply('signedOut');
    },
    changePassword: (password: string) =>
      change(() => supabase.auth.updateUser({ password }), 'Password changed'),
    createCompany: (form: { company: string; name: string; email: string; password: string }) =>
      change(async () => {
        const account = await ensureAccount(form.email, form.password);
        return account.error ? account : supabase.rpc('create_company', { company_name: form.company, person_name: form.name });
      }),
    joinCompany: (form: { code: string; name: string; title: string; email: string; password: string }) =>
      change(async () => {
        const account = await ensureAccount(form.email, form.password);
        return account.error
          ? account
          : supabase.rpc('join_company', { company_code: form.code, person_name: form.name, job_title: form.title });
      }),
    cancelJoin() {
      known.current.status = 'noCompany';
      return change(() => supabase.rpc('cancel_join'));
    },

    /** Asks for a fingerprint or face, then punches. */
    punch(fix: Fix) {
      const type = counted(dayPunches(me?.id ?? '', today)).at(-1)?.type === 'in' ? 'out' : 'in';
      return change(
        async () =>
          supabase.rpc('punch', {
            punch_type: type, lat: fix.latitude, lng: fix.longitude, accuracy: fix.accuracy ?? 9999, mocked: fix.mocked ?? false,
            punch_key: await unlockPunchKey(me!.id, type === 'in' ? 'Punch in' : 'Punch out'),
          }),
        `Punched ${type} at ${formatTime(Date.now() + clock.offset)}`,
      );
    },
    confirmArrival: () =>
      change(
        async () => supabase.rpc('confirm_arrival', { punch_key: await unlockPunchKey(me!.id, 'Confirm you’re at the office') }),
        'Arrival confirmed',
      ),
    /** Registers this phone, or asks the admin to move punching to it. */
    setUpPhone: () =>
      change(async () => {
        await setUpPhone(me!.id, me!.pinAllowed, async (registration) => {
          const { data: id, error } = await supabase.rpc('register_phone', registration);
          if (error) throw error;
          return id;
        });
        return { error: null };
      }),
    async setWfh(key: string, on: boolean) {
      if (!me) return false;
      const before = wfhStatus(me.id, key);
      const show = (status: WfhDay['status'] | undefined) =>
        setData((d) => {
          const others = d.wfh.filter((w) => w.employeeId !== me.id || w.dayKey !== key);
          return { ...d, wfh: status ? [...others, { employeeId: me.id, dayKey: key, status }] : others };
        });
      show(on ? 'pending' : undefined);
      const saved = await change(
        () => supabase.rpc('set_wfh', { on_day: key, marked: on }),
        `Work from home ${on ? 'requested' : 'removed'} for ${key === today ? 'today' : formatShortDate(dateFromKey(key))}`,
      );
      if (!saved) show(before);
      return saved;
    },

    requestCorrection: (key: string, type: PunchType, time: { hour: number; minute: number }, reason: string) =>
      change(
        () => supabase.rpc('request_correction', { on_day: key, punch_type: type, at_time: `${time.hour}:${time.minute}`, why: reason }),
        'Request sent to your admin',
      ),
    decideCorrection: (id: string, approve: boolean) =>
      change(
        () => supabase.rpc('decide_correction', { correction: id, approve }),
        approve ? 'Request approved and attendance updated' : 'Request rejected',
      ),
    decideWfh: (day: WfhDay, approve: boolean) =>
      change(
        () => supabase.rpc('decide_wfh', { member: day.employeeId, on_day: day.dayKey, approve }),
        approve ? 'Work from home approved' : 'Work from home rejected',
      ),
    decidePhone: (id: string, approve: boolean) =>
      change(() => supabase.rpc('decide_phone', { phone: id, approve }), approve ? 'Phone approved' : 'Phone rejected'),
    decideArrival: (id: string, approve: boolean) =>
      change(
        () => supabase.rpc('decide_arrival', { arrival: id, approve }),
        approve ? 'Arrival approved' : 'Arrival rejected and not counted',
      ),
    setPinAllowed: (member: Member, allowed: boolean) =>
      change(
        () => supabase.rpc('set_pin_allowed', { member: member.id, allowed }),
        allowed ? `${member.name} can use a PIN` : `${member.name} needs a fingerprint or face`,
      ),
    decideJoin: (member: Member, approve: boolean) =>
      change(
        () => supabase.rpc('decide_join', { member: member.id, approve }),
        approve ? `${member.name} added to the team` : `${member.name} was not added`,
      ),

    saveOffice: (o: Office) =>
      change(
        () => supabase.rpc('save_office', { office_name: o.name, lat: o.latitude, lng: o.longitude, punch_m: o.punchRadius, exit_m: o.exitRadius }),
        'Office location saved',
      ),
    saveRules: (r: Rules) =>
      change(() => supabase.rpc('save_rules', { full_day_minutes: r.requiredMinutes, off_days: r.weeklyOff }), 'Attendance rules saved'),
  };
}

const StoreContext = createContext<ReturnType<typeof useStoreValue> | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  return <StoreContext.Provider value={useStoreValue()}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore must be used inside StoreProvider');
  return store;
}

/** Tracks whether a change is still being saved, so buttons can show it and ignore extra taps. */
export function useBusy() {
  const [busy, setBusy] = useState(false);
  const run = async <R,>(action: () => Promise<R>) => {
    setBusy(true);
    try {
      return await action();
    } finally {
      setBusy(false);
    }
  };
  return [busy, run] as const;
}

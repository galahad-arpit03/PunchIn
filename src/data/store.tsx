import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { summarizeDay, type Fix } from '@/lib/attendance';
import { dateFromKey, dayKey, daysInMonth, formatShortDate, formatTime } from '@/lib/dates';
import { stopAutoPunch } from '@/lib/autopunch';
import { isConfigured, supabase } from '@/lib/supabase';
import type { Correction, DaySummary, Member, Office, Punch, PunchSource, PunchType, Rules } from '@/lib/types';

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
  wfh: Record<string, string[]>;
};

const emptyData: Data = {
  me: null, company: { name: '', code: '' }, rules: { requiredMinutes: 540, weeklyOff: [0, 6] },
  office: null, members: [], corrections: [], wfh: {},
};

const REFRESH_EVERY = 30_000;
const PAGE = 1000;
const HISTORY_DAYS = 130;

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
    supabase.from('punches').select('id, member_id, type, source, at, day').gte('day', from).lte('day', to).order('at').order('id').range(a, b),
  );
}
type PunchRow = Awaited<ReturnType<typeof fetchPunches>>[number];

/** Replaces every punch between two days with what the server says. */
function mergePunches(book: PunchBook, rows: PunchRow[], from: string, to: string): PunchBook {
  const next: PunchBook = {};
  for (const [id, days] of Object.entries(book)) {
    next[id] = Object.fromEntries(Object.entries(days).filter(([day]) => day < from || day > to));
  }
  for (const r of rows) {
    const days = (next[r.member_id] ??= {});
    (days[r.day] ??= []).push({ id: r.id, type: r.type as PunchType, source: r.source as PunchSource, at: Date.parse(r.at) });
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
      role: m.role as Member['role'], status: m.status as Member['status'], joined: dayKey(Date.parse(m.created_at)),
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
    const [office, members, corrections, wfh, todayRows] = await Promise.all([
      supabase.from('offices').select('*').maybeSingle(),
      allRows((a, b) => supabase.from('members').select('*').order('name').order('id').range(a, b)),
      allRows((a, b) => supabase.from('corrections').select('*').gte('day', since).order('created_at', { ascending: false }).order('id').range(a, b)),
      allRows((a, b) => supabase.from('wfh_days').select('member_id, day').gte('day', since).order('day').order('member_id').range(a, b)),
      fetchPunches(day, day),
    ]);
    if (office.error) throw office.error;
    if (stale()) return;

    const marks: Data['wfh'] = {};
    for (const w of wfh) (marks[w.member_id] ??= []).push(w.day);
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
      wfh: marks,
    });
    setPunches((book) => mergePunches(book, todayRows, day, day));

    // An approval changes a past day, so months already on the phone must be fetched again.
    const decided = corrections.filter((c) => c.status === 'approved').map((c) => c.id).sort().join();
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
  const isWfh = (id: string, key: string) => data.wfh[id]?.includes(key) ?? false;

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

  const recordPunch = (type: PunchType, source: PunchSource, fix: Fix) =>
    change(
      () =>
        supabase.rpc('punch', {
          punch_type: type, punch_source: source,
          lat: fix.latitude, lng: fix.longitude, accuracy: fix.accuracy ?? 9999, mocked: fix.mocked ?? false,
        }),
      `Punched ${type}${source === 'auto' ? ' automatically' : ''} at ${formatTime(Date.now() + clock.offset)}`,
    );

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
    joinRequests: data.members.filter((m) => m.status === 'pending'),
    corrections: data.corrections,
    notify,
    dayPunches,
    summary,
    isWfh,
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
      // Stop automatic punches before the session ends: forgetting the key needs it.
      await stopAutoPunch(me?.id).catch(() => undefined);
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

    punch: (fix: Fix) => recordPunch(dayPunches(me?.id ?? '', today).at(-1)?.type === 'in' ? 'out' : 'in', 'manual', fix),
    async setWfh(key: string, on: boolean) {
      if (!me) return false;
      const flip = (mark: boolean) =>
        setData((d) => {
          const others = (d.wfh[me.id] ?? []).filter((k) => k !== key);
          return { ...d, wfh: { ...d.wfh, [me.id]: mark ? [...others, key] : others } };
        });
      flip(on);
      const saved = await change(
        () => supabase.rpc('set_wfh', { on_day: key, marked: on }),
        `Work from home ${on ? 'marked' : 'removed'} for ${key === today ? 'today' : formatShortDate(dateFromKey(key))}`,
      );
      if (!saved) flip(!on);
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

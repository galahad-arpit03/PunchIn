-- PunchIn database.
-- The app can only READ tables, and only the rows its policies allow.
-- Every change goes through a function below, which checks who is asking.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

/* ---------- Tables ---------- */

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  code text not null unique,
  time_zone text not null default 'Asia/Kolkata',
  required_minutes int not null default 540 check (required_minutes between 60 and 960),
  -- 0 is Sunday
  weekly_off smallint[] not null default '{0,6}' check (weekly_off <@ '{0,1,2,3,4,5,6}'::smallint[]),
  created_at timestamptz not null default now()
);

create table public.offices (
  id uuid primary key default gen_random_uuid(),
  -- One office per company for now. Drop this unique rule to support several.
  company_id uuid not null unique references public.companies on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  punch_radius int not null check (punch_radius between 50 and 250),
  exit_radius int not null check (exit_radius between 80 and 300),
  check (exit_radius >= punch_radius + 30)
);

create table public.members (
  id uuid primary key references auth.users on delete cascade,
  company_id uuid not null references public.companies on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  title text not null default '' check (char_length(title) <= 80),
  email text not null,
  role text not null check (role in ('admin', 'employee')),
  status text not null check (status in ('pending', 'active')),
  created_at timestamptz not null default now()
);
create index on public.members (company_id);

create table public.punches (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members on delete cascade,
  company_id uuid not null references public.companies on delete cascade,
  type text not null check (type in ('in', 'out')),
  source text not null check (source in ('auto', 'manual', 'corrected')),
  at timestamptz not null default now(),
  -- The calendar day in the company's time zone
  day date not null
);
create index on public.punches (company_id, day);
create index on public.punches (member_id, day);

create table public.corrections (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members on delete cascade,
  company_id uuid not null references public.companies on delete cascade,
  day date not null,
  type text not null check (type in ('in', 'out')),
  at timestamptz not null,
  reason text not null check (char_length(reason) between 5 and 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  decided_by uuid references public.members on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.corrections (company_id, status);
create unique index one_pending_correction_per_day on public.corrections (member_id, day) where status = 'pending';

create table public.wfh_days (
  member_id uuid not null references public.members on delete cascade,
  company_id uuid not null references public.companies on delete cascade,
  day date not null,
  created_at timestamptz not null default now(),
  primary key (member_id, day)
);
create index on public.wfh_days (company_id, day);

/* ---------- Who is asking ---------- */

-- These read members without its policies, so the policies can use them without looping.
create function private.my_company() returns uuid
language sql stable security definer set search_path = '' as $$
  select company_id from public.members where id = (select auth.uid());
$$;

create function private.is_active() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where id = (select auth.uid()) and status = 'active');
$$;

create function private.admin_company() returns uuid
language sql stable security definer set search_path = '' as $$
  select company_id from public.members
  where id = (select auth.uid()) and role = 'admin' and status = 'active';
$$;

/* ---------- Reading ---------- */

alter table public.companies enable row level security;
alter table public.offices enable row level security;
alter table public.members enable row level security;
alter table public.punches enable row level security;
alter table public.corrections enable row level security;
alter table public.wfh_days enable row level security;

revoke all on public.companies, public.offices, public.members, public.punches, public.corrections, public.wfh_days
  from public, anon, authenticated;
grant select on public.companies, public.offices, public.members, public.punches, public.corrections, public.wfh_days
  to authenticated;
grant usage on schema private to authenticated;
revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

create policy "own company" on public.companies for select to authenticated
  using (id = (select private.my_company()));

create policy "office of own company" on public.offices for select to authenticated
  using (company_id = (select private.my_company()) and (select private.is_active()));

create policy "self, or admin of the company" on public.members for select to authenticated
  using (id = (select auth.uid()) or company_id = (select private.admin_company()));

create policy "own, or admin of the company" on public.punches for select to authenticated
  using (member_id = (select auth.uid()) or company_id = (select private.admin_company()));

create policy "own, or admin of the company" on public.corrections for select to authenticated
  using (member_id = (select auth.uid()) or company_id = (select private.admin_company()));

create policy "own, or admin of the company" on public.wfh_days for select to authenticated
  using (member_id = (select auth.uid()) or company_id = (select private.admin_company()));

/* ---------- Shared checks ---------- */

create function private.require_active() returns public.members
language plpgsql stable security definer set search_path = '' as $$
declare m public.members;
begin
  select * into m from public.members where id = auth.uid() and status = 'active';
  if not found then raise exception 'Your account is not active in a company yet'; end if;
  return m;
end $$;

create function private.require_admin() returns public.members
language plpgsql stable security definer set search_path = '' as $$
declare m public.members;
begin
  m := private.require_active();
  if m.role <> 'admin' then raise exception 'Only an admin can do this'; end if;
  return m;
end $$;

create function private.local_day(company uuid, moment timestamptz) returns date
language sql stable security definer set search_path = '' as $$
  select (moment at time zone time_zone)::date from public.companies where id = company;
$$;

create function private.require_no_company() returns text
language plpgsql stable security definer set search_path = '' as $$
declare address text;
begin
  select email into address from auth.users where id = auth.uid();
  if address is null then raise exception 'Log in first'; end if;
  if exists (select 1 from public.members where id = auth.uid()) then
    raise exception 'You already belong to a company';
  end if;
  return address;
end $$;

revoke all on function private.require_active(), private.require_admin(), private.local_day(uuid, timestamptz),
  private.require_no_company() from public, anon, authenticated;

/* ---------- Joining ---------- */

create function public.create_company(company_name text, person_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  address text := private.require_no_company();
  -- No 0, O, 1 or I, which people misread
  letters constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  new_code text;
  new_id uuid;
begin
  loop
    select string_agg(substr(letters, 1 + (get_byte(extensions.gen_random_bytes(1), 0) % 32), 1), '')
      into new_code from generate_series(1, 8);
    new_code := substr(new_code, 1, 4) || '-' || substr(new_code, 5);
    exit when not exists (select 1 from public.companies where code = new_code);
  end loop;
  insert into public.companies (name, code) values (trim(company_name), new_code) returning id into new_id;
  insert into public.members (id, company_id, name, title, email, role, status)
    values (auth.uid(), new_id, trim(person_name), 'Admin', address, 'admin', 'active');
end $$;

create function public.join_company(company_code text, person_name text, job_title text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  address text := private.require_no_company();
  target uuid;
begin
  select id into target from public.companies
    where replace(code, '-', '') = upper(regexp_replace(company_code, '[^A-Za-z0-9]', '', 'g'));
  if target is null then raise exception 'No company uses that code. Check it with your admin'; end if;
  insert into public.members (id, company_id, name, title, email, role, status)
    values (auth.uid(), target, trim(person_name), trim(coalesce(job_title, '')), address, 'employee', 'pending');
end $$;

-- Lets someone who typed the wrong company's code start again.
create function public.cancel_join() returns void
language sql security definer set search_path = '' as $$
  delete from public.members where id = auth.uid() and status = 'pending';
$$;

create function public.decide_join(member uuid, approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.members := private.require_admin();
begin
  if approve then
    update public.members set status = 'active' where id = member and company_id = me.company_id and status = 'pending';
  else
    delete from public.members where id = member and company_id = me.company_id and status = 'pending';
  end if;
  if not found then raise exception 'That request is no longer waiting'; end if;
end $$;

/* ---------- Attendance ---------- */

-- The server decides the time, so changing the phone's clock has no effect.
-- Phase 3 adds the phone's position here and checks it against the office.
create function public.punch(punch_type text, punch_source text) returns public.punches
language plpgsql security definer set search_path = '' as $$
declare
  me public.members := private.require_active();
  today date := private.local_day(me.company_id, now());
  last_type text;
  saved public.punches;
begin
  if punch_type not in ('in', 'out') or punch_source not in ('auto', 'manual') then
    raise exception 'Unknown punch';
  end if;
  -- One punch at a time per person, so a double tap cannot record two.
  perform 1 from public.members where id = me.id for update;
  select type into last_type from public.punches where member_id = me.id and day = today order by at desc, id limit 1;
  if punch_type = coalesce(last_type, 'out') then
    raise exception 'You are already punched %', punch_type;
  end if;
  insert into public.punches (member_id, company_id, type, source, at, day)
    values (me.id, me.company_id, punch_type, punch_source, clock_timestamp(), today)
    returning * into saved;
  return saved;
end $$;

create function public.set_wfh(on_day date, marked boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.members := private.require_active();
  today date := private.local_day(me.company_id, now());
begin
  if on_day < today then raise exception 'Past days cannot be changed'; end if;
  if on_day > today + 92 then raise exception 'That day is too far ahead'; end if;
  if marked then
    insert into public.wfh_days (member_id, company_id, day) values (me.id, me.company_id, on_day) on conflict do nothing;
  else
    delete from public.wfh_days where member_id = me.id and day = on_day;
  end if;
end $$;

create function public.request_correction(on_day date, punch_type text, at_time time, why text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.members := private.require_active();
  zone text;
  moment timestamptz;
  first_in timestamptz;
begin
  if punch_type not in ('in', 'out') then raise exception 'Unknown punch'; end if;
  if on_day >= private.local_day(me.company_id, now()) then raise exception 'Only past days can be corrected'; end if;
  if on_day < private.local_day(me.company_id, now()) - 92 then raise exception 'That day is too old to correct'; end if;
  select time_zone into zone from public.companies where id = me.company_id;
  moment := (on_day + at_time) at time zone zone;
  select min(at) into first_in from public.punches where member_id = me.id and day = on_day and type = 'in';
  if punch_type = 'out' and first_in is null then raise exception 'Correct the punch-in first'; end if;
  if punch_type = 'out' and moment <= first_in then raise exception 'Punch-out must be after the first punch-in'; end if;
  insert into public.corrections (member_id, company_id, day, type, at, reason)
    values (me.id, me.company_id, on_day, punch_type, moment, trim(why));
exception when unique_violation then
  raise exception 'A request for that day is already waiting';
end $$;

create function public.decide_correction(correction uuid, approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.members := private.require_admin();
  c public.corrections;
begin
  update public.corrections
    set status = case when approve then 'approved' else 'rejected' end, decided_by = me.id, decided_at = now()
    where id = correction and company_id = me.company_id and status = 'pending'
    returning * into c;
  if not found then raise exception 'That request is no longer waiting'; end if;
  if approve then
    insert into public.punches (member_id, company_id, type, source, at, day)
      values (c.member_id, c.company_id, c.type, 'corrected', c.at, c.day);
  end if;
end $$;

/* ---------- Admin settings ---------- */

create function public.save_office(office_name text, lat double precision, lng double precision, punch_m int, exit_m int) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.members := private.require_admin();
begin
  insert into public.offices (company_id, name, latitude, longitude, punch_radius, exit_radius)
    values (me.company_id, trim(office_name), lat, lng, punch_m, exit_m)
  on conflict (company_id) do update
    set name = excluded.name, latitude = excluded.latitude, longitude = excluded.longitude,
        punch_radius = excluded.punch_radius, exit_radius = excluded.exit_radius;
end $$;

create function public.save_rules(full_day_minutes int, off_days smallint[]) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.members := private.require_admin();
begin
  update public.companies set required_minutes = full_day_minutes, weekly_off = off_days where id = me.company_id;
end $$;

create function public.server_time() returns timestamptz
language sql stable set search_path = '' as $$ select now(); $$;

/* ---------- Who may call what ---------- */

revoke all on function
  public.create_company(text, text), public.join_company(text, text, text), public.cancel_join(),
  public.decide_join(uuid, boolean), public.punch(text, text), public.set_wfh(date, boolean),
  public.request_correction(date, text, time, text), public.decide_correction(uuid, boolean),
  public.save_office(text, double precision, double precision, int, int), public.save_rules(int, smallint[]),
  public.server_time()
from public, anon;
grant execute on function
  public.create_company(text, text), public.join_company(text, text, text), public.cancel_join(),
  public.decide_join(uuid, boolean), public.punch(text, text), public.set_wfh(date, boolean),
  public.request_correction(date, text, time, text), public.decide_correction(uuid, boolean),
  public.save_office(text, double precision, double precision, int, int), public.save_rules(int, smallint[]),
  public.server_time()
to authenticated;

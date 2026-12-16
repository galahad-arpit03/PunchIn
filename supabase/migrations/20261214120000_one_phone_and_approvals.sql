-- Phase 5: making attendance harder to fake.
--   1. Every punch comes from the person's one registered phone. Moving to another needs the admin.
--   2. A manual punch needs a secret the phone releases only after a fingerprint or face check.
--   3. An automatic arrival must be confirmed the same way, or the admin decides.
--   4. Work from home needs the admin's approval.
--
-- Apps older than this migration can no longer punch by hand, and every phone must be set up again.

/* ---------- One phone per person ---------- */

-- For people whose phone has no fingerprint or face unlock. Only an admin can allow it.
alter table public.members add column pin_allowed boolean not null default false;

-- key_hash: the key used in the background, for automatic punches.
-- punch_hash: the key the phone keeps locked behind a fingerprint or face, for everything done by hand.
alter table public.devices
  add column punch_hash text unique,
  -- Phones registered before this migration have no punch key, so they can't be used any more.
  add column status text not null default 'replaced' check (status in ('pending', 'active', 'replaced')),
  add column unlock text not null default 'biometric' check (unlock in ('biometric', 'pin')),
  add column label text not null default '' check (char_length(label) <= 80),
  -- Android's own ID for the phone. The phone reports it, so it is a hint for the admin and not proof.
  add column android_id text,
  -- The person's current phone, set up again. Usually a reinstall or a new fingerprint.
  add column same_phone boolean not null default false,
  -- Somebody else already punches with this phone.
  add column shared_with uuid references public.members on delete set null,
  add check (status = 'replaced' or (punch_hash is not null and android_id is not null));
alter table public.devices alter column status drop default;

create unique index one_active_phone_per_person on public.devices (member_id) where status = 'active';
create unique index one_waiting_phone_per_person on public.devices (member_id) where status = 'pending';
create index on public.devices (company_id, android_id);

-- The hashes and the Android ID stay hidden, even from the admin.
grant select (id, member_id, company_id, status, unlock, label, same_phone, shared_with, created_at, last_seen_at)
  on public.devices to authenticated;
create policy "own, or admin of the company" on public.devices for select to authenticated
  using (member_id = (select auth.uid()) or company_id = (select private.admin_company()));

drop function public.register_device();
drop function public.forget_device(text);

-- The phone makes its own two keys and sends them here once. Sending the same keys again is
-- harmless, so a phone that missed the answer can simply retry.
-- A person's first phone is accepted straight away, unless a colleague already uses it.
create function public.register_phone(
  auto_key text, punch_key text, phone_label text, phone_id text, phone_unlock text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me public.members := private.require_active();
  current_phone public.devices;
  sharer uuid;
  saved uuid;
begin
  if coalesce(char_length(auto_key), 0) < 32 or coalesce(char_length(punch_key), 0) < 32 or auto_key = punch_key
    or coalesce(trim(phone_id), '') = '' or phone_unlock is null or phone_unlock not in ('biometric', 'pin') then
    raise exception 'This phone couldn’t be set up';
  end if;
  if phone_unlock = 'pin' and not me.pin_allowed then
    raise exception 'Ask your admin to allow PIN for you';
  end if;
  perform 1 from public.members where id = me.id for update;

  select id into saved from public.devices
    where member_id = me.id and status in ('active', 'pending')
      and key_hash = private.hash_key(auto_key) and punch_hash = private.hash_key(punch_key);
  if found then return saved; end if;

  select * into current_phone from public.devices where member_id = me.id and status = 'active';
  select member_id into sharer from public.devices
    where company_id = me.company_id and member_id <> me.id and android_id = trim(phone_id) and status in ('active', 'pending')
    limit 1;

  delete from public.devices where member_id = me.id and status = 'pending';
  insert into public.devices (member_id, company_id, key_hash, punch_hash, status, unlock, label, android_id, same_phone, shared_with)
    values (
      me.id, me.company_id, private.hash_key(auto_key), private.hash_key(punch_key),
      case when current_phone.id is null and sharer is null then 'active' else 'pending' end,
      phone_unlock, left(trim(coalesce(phone_label, '')), 80), trim(phone_id),
      coalesce(current_phone.android_id = trim(phone_id), false), sharer
    )
    returning id into saved;
  return saved;
end $$;

create function public.decide_phone(phone uuid, approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.members := private.require_admin();
  asked public.devices;
begin
  select * into asked from public.devices where id = phone and company_id = me.company_id and status = 'pending' for update;
  if not found then raise exception 'That request is no longer waiting'; end if;
  if approve then
    update public.devices set status = 'replaced' where member_id = asked.member_id and status = 'active';
    update public.devices set status = 'active' where id = asked.id;
  else
    delete from public.devices where id = asked.id;
  end if;
end $$;

create function public.set_pin_allowed(member uuid, allowed boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.members := private.require_admin();
begin
  update public.members set pin_allowed = allowed where id = member and company_id = me.company_id;
  if not found then raise exception 'That person isn’t in your company'; end if;
end $$;

-- The phone this punch key belongs to, if it is the person's registered one.
create function private.require_phone(me public.members, punch_key text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare phone public.devices;
begin
  select * into phone from public.devices
    where member_id = me.id and status = 'active' and punch_hash = private.hash_key(coalesce(punch_key, ''));
  if not found then raise exception 'This isn’t your registered phone'; end if;
  if phone.unlock = 'pin' and not me.pin_allowed then
    raise exception 'PIN is no longer allowed for you. Set up this phone again with a fingerprint';
  end if;
  update public.devices set last_seen_at = now() where id = phone.id;
  return phone.id;
end $$;

/* ---------- Confirming an automatic arrival ---------- */

-- Null: nothing to confirm. A rejected punch is kept for the record but never counted.
alter table public.punches
  add column review text check (review in ('waiting', 'confirmed', 'approved', 'rejected')),
  add column confirm_by timestamptz,
  add column reviewed_by uuid references public.members on delete set null,
  add column reviewed_at timestamptz,
  add check (review is null or confirm_by is not null);
create index on public.punches (company_id, review) where review is not null;

create function private.last_punch(member uuid, on_day date) returns public.punches
language sql stable security definer set search_path = '' as $$
  select * from public.punches
  where member_id = member and day = on_day and review is distinct from 'rejected'
  order by at desc, id limit 1;
$$;

revoke all on function private.require_phone(public.members, text), private.last_punch(uuid, date)
  from public, anon, authenticated;

-- Confirms every arrival of this person that is still in time.
create function public.confirm_arrival(punch_key text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.members := private.require_active();
begin
  perform private.require_phone(me, punch_key);
  update public.punches set review = 'confirmed', reviewed_by = me.id, reviewed_at = now()
    where member_id = me.id and review = 'waiting' and confirm_by > now();
  if not found then raise exception 'The time to confirm has passed. Your admin will decide'; end if;
end $$;

create function public.decide_arrival(arrival uuid, approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.members := private.require_admin();
begin
  update public.punches
    set review = case when approve then 'approved' else 'rejected' end, reviewed_by = me.id, reviewed_at = now()
    where id = arrival and company_id = me.company_id and review = 'waiting' and confirm_by <= now();
  if not found then raise exception 'That arrival isn’t waiting for you'; end if;
end $$;

/* ---------- Punching ---------- */

drop function public.punch(text, text, double precision, double precision, double precision, boolean);

-- Punching by hand. Automatic punches go through auto_punch only.
create function public.punch(
  punch_type text, lat double precision, lng double precision, accuracy double precision, mocked boolean, punch_key text
) returns public.punches
language plpgsql security definer set search_path = '' as $$
declare
  me public.members := private.require_active();
  today date := private.local_day(me.company_id, now());
  office public.offices;
  phone uuid;
  away double precision;
  saved public.punches;
begin
  if punch_type is null or punch_type not in ('in', 'out') then raise exception 'Unknown punch'; end if;
  select * into office from public.offices where company_id = me.company_id;
  if not found then raise exception 'Your admin hasn’t set the office location yet'; end if;
  phone := private.require_phone(me, punch_key);
  if lat is null or lng is null or lat not between -90 and 90 or lng not between -180 and 180 then
    raise exception 'Your location is missing. Turn on location and try again';
  end if;
  if coalesce(mocked, false) then raise exception 'A fake location app is on. Turn it off to punch'; end if;
  if accuracy is null or accuracy > private.max_accuracy() then
    raise exception 'Your location is unclear. Move near a window and try again';
  end if;
  away := private.distance_m(office.latitude, office.longitude, lat, lng);
  if away > office.punch_radius then
    raise exception 'You’re % m from the office. Punching works within % m', round(away), office.punch_radius;
  end if;

  -- One punch at a time per person, so a double tap cannot record two.
  perform 1 from public.members where id = me.id for update;
  if punch_type = coalesce((private.last_punch(me.id, today)).type, 'out') then
    raise exception 'You are already punched %', punch_type;
  end if;
  insert into public.punches (member_id, company_id, type, source, at, day, distance_m, accuracy_m, device_id)
    values (me.id, me.company_id, punch_type, 'manual', clock_timestamp(), today, round(away), round(accuracy), phone)
    returning * into saved;
  return saved;
end $$;

-- Same as before, except that only the registered phone counts, rejected punches are ignored,
-- and an arrival nobody has vouched for that day answers 'confirm' instead of 'saved'.
create or replace function public.auto_punch(
  device_key text, punch_type text,
  lat double precision, lng double precision, accuracy double precision, mocked boolean, seconds_ago int
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  device public.devices;
  me public.members;
  office public.offices;
  happened timestamptz;
  on_day date;
  away double precision;
  last public.punches;
  ask boolean;
begin
  select * into device from public.devices where key_hash = private.hash_key(coalesce(device_key, '')) and status = 'active';
  if not found then raise exception 'unknown device' using errcode = 'PT403'; end if;
  select * into me from public.members where id = device.member_id and status = 'active';
  if not found then raise exception 'not active' using errcode = 'PT403'; end if;
  update public.devices set last_seen_at = now() where id = device.id;

  if punch_type is null or punch_type not in ('in', 'out') then raise exception 'unknown punch'; end if;
  if seconds_ago is null or seconds_ago < 0 or seconds_ago > 12 * 3600 then raise exception 'too old'; end if;
  select * into office from public.offices where company_id = me.company_id;
  if not found then raise exception 'no office'; end if;
  if coalesce(mocked, false) then raise exception 'fake location'; end if;
  if lat is null or lng is null or accuracy is null or accuracy > 150 then raise exception 'unclear location'; end if;

  away := private.distance_m(office.latitude, office.longitude, lat, lng);
  -- Background readings are rougher than a tap on the screen, so allow a little more room.
  if punch_type = 'in' and away > office.punch_radius + 50 then raise exception 'not at the office'; end if;
  if punch_type = 'out' and away <= office.punch_radius then raise exception 'still at the office'; end if;

  happened := now() - make_interval(secs => seconds_ago);
  on_day := private.local_day(me.company_id, happened);

  perform 1 from public.members where id = me.id for update;
  last := private.last_punch(me.id, on_day);
  if last.at > happened then return 'skipped: a later punch exists'; end if;
  if punch_type = coalesce(last.type, 'out') then return 'skipped: already ' || punch_type; end if;

  -- Once a day is enough: coming back from lunch doesn't ask again.
  ask := punch_type = 'in' and not exists (
    select 1 from public.punches p
    where p.member_id = me.id and p.day = on_day and p.type = 'in'
      and (p.source = 'manual' or p.review in ('confirmed', 'approved'))
  );
  insert into public.punches (member_id, company_id, type, source, at, day, distance_m, accuracy_m, device_id, review, confirm_by)
    values (
      me.id, me.company_id, punch_type, 'auto', happened, on_day, round(away), round(accuracy), device.id,
      -- The half hour starts when the phone can tell the person, not when they arrived.
      case when ask then 'waiting' end, case when ask then now() + interval '30 minutes' end
    );
  return case when ask then 'confirm' else 'saved' end;
end $$;

-- A rejected arrival must not count as the day's first punch-in here either.
create or replace function public.request_correction(on_day date, punch_type text, at_time time, why text) returns void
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
  select min(at) into first_in from public.punches
    where member_id = me.id and day = on_day and type = 'in' and review is distinct from 'rejected';
  if punch_type = 'out' and first_in is null then raise exception 'Correct the punch-in first'; end if;
  if punch_type = 'out' and moment <= first_in then raise exception 'Punch-out must be after the first punch-in'; end if;
  insert into public.corrections (member_id, company_id, day, type, at, reason)
    values (me.id, me.company_id, on_day, punch_type, moment, trim(why));
exception when unique_violation then
  raise exception 'A request for that day is already waiting';
end $$;

/* ---------- Work from home needs approval ---------- */

-- Days marked before this migration stay approved.
alter table public.wfh_days
  add column status text not null default 'approved' check (status in ('pending', 'approved', 'rejected')),
  add column decided_by uuid references public.members on delete set null,
  add column decided_at timestamptz;
alter table public.wfh_days alter column status set default 'pending';
create index on public.wfh_days (company_id, status);

create or replace function public.set_wfh(on_day date, marked boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.members := private.require_active();
  today date := private.local_day(me.company_id, now());
begin
  if on_day < today then raise exception 'Past days cannot be changed'; end if;
  if on_day > today + 92 then raise exception 'That day is too far ahead'; end if;
  if marked then
    insert into public.wfh_days (member_id, company_id, day) values (me.id, me.company_id, on_day)
    -- Asking again after a refusal is allowed. An approved day stays approved.
    on conflict (member_id, day) do update set status = 'pending', decided_by = null, decided_at = null, created_at = now()
      where wfh_days.status = 'rejected';
  else
    delete from public.wfh_days where member_id = me.id and day = on_day;
  end if;
end $$;

create function public.decide_wfh(member uuid, on_day date, approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.members := private.require_admin();
begin
  update public.wfh_days
    set status = case when approve then 'approved' else 'rejected' end, decided_by = me.id, decided_at = now()
    where member_id = member and day = on_day and company_id = me.company_id and status = 'pending';
  if not found then raise exception 'That request is no longer waiting'; end if;
end $$;

/* ---------- Who may call what ---------- */

revoke all on function
  public.register_phone(text, text, text, text, text), public.decide_phone(uuid, boolean), public.set_pin_allowed(uuid, boolean),
  public.confirm_arrival(text), public.decide_arrival(uuid, boolean), public.decide_wfh(uuid, date, boolean),
  public.punch(text, double precision, double precision, double precision, boolean, text)
from public, anon;
grant execute on function
  public.register_phone(text, text, text, text, text), public.decide_phone(uuid, boolean), public.set_pin_allowed(uuid, boolean),
  public.confirm_arrival(text), public.decide_arrival(uuid, boolean), public.decide_wfh(uuid, date, boolean),
  public.punch(text, double precision, double precision, double precision, boolean, text)
to authenticated;

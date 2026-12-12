-- Phase 4: automatic punches sent by the phone in the background, with the app closed.
-- The login session can't be used there, so each phone gets its own device key.
-- Only a hash of the key is stored. A phone can only punch for its own person.

create table public.devices (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members on delete cascade,
  company_id uuid not null references public.companies on delete cascade,
  key_hash text not null unique,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz
);
create index on public.devices (member_id);
alter table public.devices enable row level security;
revoke all on public.devices from public, anon, authenticated;

alter table public.punches add column device_id uuid references public.devices on delete set null;

create function private.hash_key(device_key text) returns text
language sql immutable set search_path = '' as $$
  select encode(extensions.digest(device_key, 'sha256'), 'hex');
$$;
revoke all on function private.hash_key(text) from public, anon, authenticated;

-- Gives this phone a new key. Any older phone of the same person stops punching automatically.
create function public.register_device() returns text
language plpgsql security definer set search_path = '' as $$
declare
  me public.members := private.require_active();
  device_key text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  delete from public.devices where member_id = me.id;
  insert into public.devices (member_id, company_id, key_hash) values (me.id, me.company_id, private.hash_key(device_key));
  return device_key;
end $$;

create function public.forget_device(device_key text) returns void
language sql security definer set search_path = '' as $$
  delete from public.devices where member_id = auth.uid() and key_hash = private.hash_key(device_key);
$$;

-- Called by the phone itself when it reaches or leaves the office.
-- `seconds_ago` comes from the phone's uptime clock, not its date and time, so changing
-- the phone's clock can't move a punch.
create function public.auto_punch(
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
begin
  select * into device from public.devices where key_hash = private.hash_key(coalesce(device_key, ''));
  if not found then raise exception 'unknown device' using errcode = 'P0401'; end if;
  select * into me from public.members where id = device.member_id and status = 'active';
  if not found then raise exception 'not active' using errcode = 'P0401'; end if;
  update public.devices set last_seen_at = now() where id = device.id;

  if punch_type not in ('in', 'out') then raise exception 'unknown punch'; end if;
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
  select * into last from public.punches where member_id = me.id and day = on_day order by at desc, id limit 1;
  if found and last.at > happened then return 'skipped: a later punch exists'; end if;
  if punch_type = coalesce(last.type, 'out') then return 'skipped: already ' || punch_type; end if;

  insert into public.punches (member_id, company_id, type, source, at, day, distance_m, accuracy_m, device_id)
    values (me.id, me.company_id, punch_type, 'auto', happened, on_day, round(away), round(accuracy), device.id);
  return 'saved';
end $$;

revoke all on function public.register_device(), public.forget_device(text),
  public.auto_punch(text, text, double precision, double precision, double precision, boolean, int)
  from public, anon, authenticated;
grant execute on function public.register_device(), public.forget_device(text) to authenticated;
-- The phone calls this without a login session. The device key is what proves who it is.
grant execute on function public.auto_punch(text, text, double precision, double precision, double precision, boolean, int) to anon, authenticated;

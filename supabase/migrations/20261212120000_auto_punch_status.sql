-- PostgREST answers unknown error codes with HTTP 500, which the phone treats as "try again".
-- An unknown phone or inactive member can never succeed, so answer 403 (SQLSTATE PT403) instead.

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
begin
  select * into device from public.devices where key_hash = private.hash_key(coalesce(device_key, ''));
  if not found then raise exception 'unknown device' using errcode = 'PT403'; end if;
  select * into me from public.members where id = device.member_id and status = 'active';
  if not found then raise exception 'not active' using errcode = 'PT403'; end if;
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

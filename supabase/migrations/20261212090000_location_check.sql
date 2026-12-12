-- Phase 3: a punch must come with the phone's position, and the server checks it.
-- Only the distance from the office is stored, never the coordinates, so nobody's
-- whereabouts outside the office are kept.

alter table public.punches
  add column distance_m int check (distance_m >= 0),
  add column accuracy_m int check (accuracy_m >= 0);

-- Readings less certain than this are refused. Keep in step with MAX_ACCURACY in src/lib/attendance.ts.
create function private.max_accuracy() returns int language sql immutable as $$ select 75 $$;

-- Distance in metres between two points, along the earth's surface.
create function private.distance_m(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns double precision language sql immutable set search_path = '' as $$
  select 2 * 6371000 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
  ));
$$;

revoke all on function private.max_accuracy(), private.distance_m(double precision, double precision, double precision, double precision)
  from public, anon, authenticated;

drop function public.punch(text, text);

create function public.punch(
  punch_type text, punch_source text,
  lat double precision, lng double precision, accuracy double precision, mocked boolean
) returns public.punches
language plpgsql security definer set search_path = '' as $$
declare
  me public.members := private.require_active();
  today date := private.local_day(me.company_id, now());
  office public.offices;
  away double precision;
  last_type text;
  saved public.punches;
begin
  if punch_type not in ('in', 'out') or punch_source not in ('auto', 'manual') then
    raise exception 'Unknown punch';
  end if;
  select * into office from public.offices where company_id = me.company_id;
  if not found then raise exception 'Your admin hasn’t set the office location yet'; end if;
  if lat is null or lng is null or lat not between -90 and 90 or lng not between -180 and 180 then
    raise exception 'Your location is missing. Turn on location and try again';
  end if;
  if coalesce(mocked, false) then raise exception 'A fake location app is on. Turn it off to punch'; end if;
  if accuracy is null or accuracy > private.max_accuracy() then
    raise exception 'Your location is unclear. Move near a window and try again';
  end if;

  away := private.distance_m(office.latitude, office.longitude, lat, lng);
  -- Punching by hand, and arriving, both need the person at the office.
  -- An automatic punch-out needs them to have left it.
  if (punch_source = 'manual' or punch_type = 'in') and away > office.punch_radius then
    raise exception 'You’re % m from the office. Punching works within % m', round(away), office.punch_radius;
  end if;
  if punch_source = 'auto' and punch_type = 'out' and away <= office.punch_radius then
    raise exception 'You’re still at the office';
  end if;

  -- One punch at a time per person, so a double tap cannot record two.
  perform 1 from public.members where id = me.id for update;
  select type into last_type from public.punches where member_id = me.id and day = today order by at desc, id limit 1;
  if punch_type = coalesce(last_type, 'out') then
    raise exception 'You are already punched %', punch_type;
  end if;
  insert into public.punches (member_id, company_id, type, source, at, day, distance_m, accuracy_m)
    values (me.id, me.company_id, punch_type, punch_source, clock_timestamp(), today, round(away), round(accuracy))
    returning * into saved;
  return saved;
end $$;

revoke all on function public.punch(text, text, double precision, double precision, double precision, boolean) from public, anon;
grant execute on function public.punch(text, text, double precision, double precision, double precision, boolean) to authenticated;

-- Pin types for every kind of trip, and public stories that never show want-to-go pins.
alter table public.stops drop constraint if exists stops_category_check;
alter table public.stops add constraint stops_category_check
  check (category in ('place','beach','food','nature','water','stay','city','snow','desert','road','culture'));

create or replace function public.get_shared_trip(token text)
 returns jsonb
 language sql
 stable security definer
 set search_path to ''
as $function$
  select jsonb_build_object(
    'title', t.title,
    'subtitle', t.subtitle,
    'start_date', t.start_date,
    'end_date', t.end_date,
    'status', t.status,
    'travelers', (
      select coalesce(jsonb_agg(p.name order by m.joined_at), '[]'::jsonb)
      from public.trip_members m join public.profiles p on p.id = m.user_id
      where m.trip_id = t.id
    ),
    'stops', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'title', s.title, 'note', s.note, 'category', s.category,
        'lat', s.lat, 'lng', s.lng, 'taken_at', s.taken_at
      ) order by s.taken_at), '[]'::jsonb)
      from public.stops s where s.trip_id = t.id and s.status <> 'planned'
    )
  )
  from public.trips t where t.share_token = token;
$function$;

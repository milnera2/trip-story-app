-- Profile extras: bio, next destination, favorite trip, per-trip privacy, and a friend-safe profile view.
alter table public.profiles add column if not exists bio text not null default '' check (char_length(bio) <= 160);
alter table public.profiles add column if not exists next_destination text not null default '' check (char_length(next_destination) <= 60);
alter table public.profiles add column if not exists favorite_trip_id uuid references public.trips(id) on delete set null;
alter table public.trips add column if not exists privacy text not null default 'friends' check (privacy in ('public', 'friends', 'private'));

-- A person's page as the caller may see it: their own trips that are public (or friends-only when the
-- caller is a friend), plus every trip they share with the caller. Private trips never appear.
create or replace function public.person_profile(person uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  is_friend boolean;
  result jsonb;
begin
  if me is null or person is null or public.profile_is_blocked(person) then return null; end if;
  select exists (
    select 1 from public.friendships f
    where f.accepted and ((f.requester = me and f.recipient = person) or (f.requester = person and f.recipient = me))
  ) into is_friend;
  if person <> me and not is_friend then return null; end if;
  select jsonb_build_object(
    'id', p.id, 'name', p.name, 'handle', p.handle, 'avatar_url', p.avatar_url,
    'bio', p.bio, 'next_destination', p.next_destination,
    'trips', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id, 'title', t.title, 'subtitle', t.subtitle, 'start_date', t.start_date, 'end_date', t.end_date,
        'status', t.status, 'tags', t.tags,
        'together', exists (select 1 from public.trip_members a where a.trip_id = t.id and a.user_id = me)
                    and exists (select 1 from public.trip_members b where b.trip_id = t.id and b.user_id = person),
        'stops', (select count(*) from public.stops s where s.trip_id = t.id and s.status = 'visited'))
        order by t.created_at desc)
      from public.trips t
      where (t.owner_id = person and (t.privacy = 'public' or (t.privacy = 'friends' and is_friend) or person = me))
         or (exists (select 1 from public.trip_members a where a.trip_id = t.id and a.user_id = me)
             and exists (select 1 from public.trip_members b where b.trip_id = t.id and b.user_id = person))
    ), '[]'::jsonb))
  into result from public.profiles p where p.id = person;
  return result;
end;
$$;
revoke execute on function public.person_profile(uuid) from public, anon;
grant execute on function public.person_profile(uuid) to authenticated;

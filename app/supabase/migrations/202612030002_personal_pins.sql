-- Pins you drop while not on a trip belong to you alone: no trip, only their author can see them.
alter table public.stops alter column trip_id drop not null;
alter table public.photos alter column trip_id drop not null;

drop policy if exists "stops personal select" on public.stops;
create policy "stops personal select" on public.stops for select using (trip_id is null and author_id = (select auth.uid()));
drop policy if exists "stops personal insert" on public.stops;
create policy "stops personal insert" on public.stops for insert with check (trip_id is null and author_id = (select auth.uid()));

drop policy if exists "photos personal select" on public.photos;
create policy "photos personal select" on public.photos for select using (trip_id is null and author_id = (select auth.uid()));
drop policy if exists "photos personal insert" on public.photos;
create policy "photos personal insert" on public.photos for insert with check (trip_id is null and author_id = (select auth.uid()));

-- Their photos go in a folder named after the user instead of a trip.
drop policy if exists "trip photos own folder read" on storage.objects;
create policy "trip photos own folder read" on storage.objects for select using (bucket_id = 'trip-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "trip photos own folder upload" on storage.objects;
create policy "trip photos own folder upload" on storage.objects for insert with check (bucket_id = 'trip-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

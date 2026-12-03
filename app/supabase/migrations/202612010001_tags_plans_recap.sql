-- Trip type tags, saved recaps, and "want to go" pins.
alter table public.trips add column if not exists tags text[] not null default '{}';
alter table public.trips add column if not exists recap jsonb;
alter table public.trips add column if not exists ended_at timestamptz;
alter table public.stops add column if not exists status text not null default 'visited' check (status in ('planned', 'visited'));
alter table public.stops add column if not exists was_planned boolean not null default false;
alter table public.stops add column if not exists visited_at timestamptz;

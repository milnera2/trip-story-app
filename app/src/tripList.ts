import type { TripRow } from './store';

export type TripFilter = 'all' | 'pinned' | 'active' | 'done';
export type TripSort = 'newest' | 'oldest' | 'name';

// Trips shown per page in the Trips tab, and in the quick switcher on the map.
export const PAGE_SIZE = 15;
export const SWITCHER_SIZE = 8;
// Search and the filter row only appear once the list is long enough to need them.
export const SEARCH_FROM = 6;

const matches = (t: TripRow, filter: TripFilter, pinned: Set<string>) =>
  filter === 'all' || (filter === 'pinned' ? pinned.has(t.id) : filter === 'active' ? t.status === 'active' : t.status !== 'active');

// Filter by text and group, then sort. Pinned trips always stay on top.
export function listTrips(trips: TripRow[], pinned: Set<string>, o: { query: string; filter: TripFilter; sort: TripSort; types?: string[] }): TripRow[] {
  const q = o.query.trim().toLowerCase();
  const order =
    o.sort === 'name'
      ? (a: TripRow, b: TripRow) => a.title.localeCompare(b.title)
      : o.sort === 'oldest'
        ? (a: TripRow, b: TripRow) => a.start_date.localeCompare(b.start_date)
        : (a: TripRow, b: TripRow) => b.start_date.localeCompare(a.start_date);
  return trips
    .filter((t) => (!o.types?.length || o.types.some((k) => (t.tags ?? []).includes(k))) && matches(t, o.filter, pinned) && (!q || `${t.title} ${t.subtitle ?? ''}`.toLowerCase().includes(q)))
    .sort((a, b) => Number(pinned.has(b.id)) - Number(pinned.has(a.id)) || order(a, b));
}

import { supabase } from './supabase';
import { categories } from './categories';
import type { Recap } from './database.types';

const R = 6371;
export const kmBetween = (aLat: number, aLng: number, bLat: number, bLng: number) => {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(bLat - aLat);
  const dLng = rad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
};

// Names for the trip personality, picked from what the traveller pinned most.
const PERSONALITY: Record<string, { title: string; blurb: string }> = {
  city: { title: 'City hopper', blurb: 'Streets, skylines and side alleys. You read a city by walking it.' },
  food: { title: 'Food crawler', blurb: 'You plan the day around the next meal, and it paid off.' },
  nature: { title: 'Trail chaser', blurb: 'Fresh air, long views and muddy boots.' },
  beach: { title: 'Beach drifter', blurb: 'Salt, sand and no schedule.' },
  snow: { title: 'Snow seeker', blurb: 'The colder the better, as long as the view is white.' },
  desert: { title: 'Dune wanderer', blurb: 'Big skies, long horizons, plenty of water.' },
  road: { title: 'Road tripper', blurb: 'The drive was the destination.' },
  culture: { title: 'Culture buff', blurb: 'Museums, old towns and the story behind every door.' },
  water: { title: 'Water lover', blurb: 'If there was a lake, river or coast, you found it.' },
  stay: { title: 'Cozy sleeper', blurb: 'You know a good bed when you find one.' },
  place: { title: 'Free wanderer', blurb: 'No theme, no plan, just good stops.' },
};

export function personalityOf(stops: { category: string }[], km: number, pins: number) {
  if (pins >= 12) return { key: 'collector', title: 'Pin collector', blurb: 'You pinned almost everything. The map is full of your story.' };
  if (km > 150 && pins <= 6) return { key: 'long', title: 'Long hauler', blurb: 'Big distance, few stops, and every one of them counted.' };
  const count = new Map<string, number>();
  stops.forEach((s) => count.set(s.category, (count.get(s.category) ?? 0) + 1));
  const top = [...count.entries()].filter(([k]) => k !== 'place').sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'place';
  return { key: top, ...PERSONALITY[top] };
}

// Works out the recap once, when the trip ends, and keeps it on the trip so it can be replayed.
export async function buildRecap(tripId: string): Promise<Recap> {
  const [t, s, ph, tp] = await Promise.all([
    supabase.from('trips').select('start_date, tags').eq('id', tripId).single(),
    supabase.from('stops').select('*').eq('trip_id', tripId).order('taken_at'),
    supabase.from('photos').select('stop_id, path, kind').eq('trip_id', tripId),
    supabase.from('track_points').select('user_id, lat, lng, recorded_at').eq('trip_id', tripId).order('recorded_at').limit(5000),
  ]);
  const all = s.data ?? [];
  const visited = all.filter((x) => x.status !== 'planned');
  const planned = all.filter((x) => x.status === 'planned' || x.was_planned);
  const plannedDone = planned.filter((x) => x.status !== 'planned').length;

  // Distance and time on the move come from recorded points, one person at a time.
  let km = 0;
  let ms = 0;
  const byUser = new Map<string, { lat: number; lng: number; t: number }[]>();
  (tp.data ?? []).forEach((p) => {
    const list = byUser.get(p.user_id) ?? [];
    list.push({ lat: p.lat, lng: p.lng, t: new Date(p.recorded_at).getTime() });
    byUser.set(p.user_id, list);
  });
  const longest = [...byUser.values()].sort((a, b) => b.length - a.length)[0] ?? [];
  for (let i = 1; i < longest.length; i++) {
    const gap = longest[i].t - longest[i - 1].t;
    const leg = kmBetween(longest[i - 1].lat, longest[i - 1].lng, longest[i].lat, longest[i].lng);
    km += leg;
    // Dense points count as moving time. Sparse points count only when the pace (over 4 km/h) says you were travelling.
    if (gap < 30 * 60_000 || (gap > 0 && leg / (gap / 3_600_000) > 4)) ms += Math.min(gap, 6 * 3_600_000);
  }
  // No recorded path: fall back to the straight lines between stops and the time they span.
  if (longest.length < 2) {
    for (let i = 1; i < visited.length; i++) km += kmBetween(visited[i - 1].lat, visited[i - 1].lng, visited[i].lat, visited[i].lng);
    if (visited.length > 1) ms = Math.min(new Date(visited[visited.length - 1].taken_at).getTime() - new Date(visited[0].taken_at).getTime(), 14 * 86_400_000);
  }

  const photoRows = (ph.data ?? []).filter((x) => x.kind === 'photo');
  const perStop = new Map<string, number>();
  photoRows.forEach((x) => perStop.set(x.stop_id, (perStop.get(x.stop_id) ?? 0) + 1));
  const topId = [...perStop.entries()].sort((a, b) => b[1] - a[1])[0];
  const top = topId ? visited.find((x) => x.id === topId[0]) : null;

  // Highlights: photos from the busiest stops first.
  const ordered = [...photoRows].sort((a, b) => (perStop.get(b.stop_id) ?? 0) - (perStop.get(a.stop_id) ?? 0));
  const start = new Date((t.data?.start_date ?? new Date().toISOString().slice(0, 10)) + 'T00:00:00').getTime();
  const types = [...new Set([...(t.data?.tags ?? []), ...visited.map((x) => x.category)])].filter((k) => categories.some((c) => c.key === k && k !== 'place'));

  return {
    km: Math.round(km * 10) / 10,
    hours: Math.round((ms / 3_600_000) * 10) / 10,
    pins: visited.length,
    plannedDone,
    plannedTotal: planned.length,
    topSpot: top && topId ? { title: top.title, photos: topId[1] } : null,
    personality: personalityOf(visited, km, visited.length),
    route: visited.map((x) => ({ lat: x.lat, lng: x.lng, title: x.title, category: x.category })),
    photos: ordered.slice(0, 8).map((x) => x.path),
    types,
    days: Math.max(1, Math.ceil((Date.now() - start) / 86_400_000)),
    endedAt: new Date().toISOString(),
  };
}

export async function endTrip(tripId: string): Promise<Recap> {
  const recap = await buildRecap(tripId);
  const { error } = await supabase.from('trips').update({ recap, status: 'completed', ended_at: recap.endedAt, end_date: recap.endedAt.slice(0, 10) }).eq('id', tripId);
  if (error) throw error;
  return recap;
}

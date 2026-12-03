import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';
import { categories } from './categories';
import { kmBetween } from './recap';
import { cityFor } from './cities';
import { countryOf } from './world';

export type Lifetime = {
  loading: boolean;
  trips: number;
  km: number;
  pins: number;
  countries: string[];
  cities: string[];
  citiesPending: boolean;
  byType: Record<string, number>;
  points: { lat: number; lng: number }[];
};

const empty: Lifetime = { loading: true, trips: 0, km: 0, pins: 0, countries: [], cities: [], citiesPending: false, byType: {}, points: [] };

// Everything you have ever pinned, across every trip: the numbers and the places behind the profile.
export function useLifetime(): Lifetime & { reload: () => void } {
  const [data, setData] = useState<Lifetime>(empty);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    let live = true;
    (async () => {
      const [t, s] = await Promise.all([
        supabase.from('trips').select('id, recap, tags'),
        supabase.from('stops').select('trip_id, lat, lng, category, status, taken_at').neq('status', 'planned').order('taken_at'),
      ]);
      const trips = t.data ?? [];
      const stops = s.data ?? [];
      let km = 0;
      for (const trip of trips) {
        const rc = trip.recap as { km?: number } | null;
        if (rc?.km !== undefined) km += rc.km;
        else {
          const own = stops.filter((x) => x.trip_id === trip.id);
          for (let i = 1; i < own.length; i++) km += kmBetween(own[i - 1].lat, own[i - 1].lng, own[i].lat, own[i].lng);
        }
      }
      const byType: Record<string, number> = {};
      stops.forEach((x) => (byType[x.category] = (byType[x.category] ?? 0) + 1));
      // A tagged trip counts toward its type too, so planning ahead still earns progress.
      trips.forEach((x) => (x.tags ?? []).forEach((k: string) => categories.some((c) => c.key === k) && (byType[k] = (byType[k] ?? 0) + 3)));
      const countrySet = new Set<string>();
      stops.forEach((x) => {
        const n = countryOf(x.lat, x.lng);
        if (n) countrySet.add(n);
      });
      const base: Lifetime = { loading: false, trips: trips.length, km: Math.round(km), pins: stops.length, countries: [...countrySet].sort(), cities: [], citiesPending: stops.length > 0, byType, points: stops.map((x) => ({ lat: x.lat, lng: x.lng })) };
      if (!live) return;
      setData(base);
      const names = new Set<string>();
      for (const x of stops) {
        const n = await cityFor(x.lat, x.lng);
        if (!live) return;
        if (n && !names.has(n)) {
          names.add(n);
          setData((d) => ({ ...d, cities: [...names].sort() }));
        }
      }
      if (live) setData((d) => ({ ...d, citiesPending: false }));
    })();
    return () => {
      live = false;
    };
  }, [tick]);

  return { ...data, reload };
}

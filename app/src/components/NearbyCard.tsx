import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { fonts, useColors, useShape } from '../theme';
import { Panel } from './ui';

export type Place = { id: string; name: string; kind: string; group: 'stay' | 'food' | 'fun'; lat: number; lng: number; meters: number };

const GROUPS = [
  { key: 'stay', label: 'Hotels', icon: 'hotel', category: 'stay', color: '#B58B5A' },
  { key: 'food', label: 'Food', icon: 'restaurant', category: 'food', color: '#FF8A3D' },
  { key: 'fun', label: 'Fun', icon: 'local-activity', category: 'culture', color: '#EE5A8E' },
] as const;

const QUERY = (lat: number, lng: number) => `[out:json][timeout:20];(
nwr(around:1200,${lat},${lng})[tourism~"^(hotel|hostel|guest_house|motel|apartment)$"][name];
nwr(around:1000,${lat},${lng})[amenity~"^(restaurant|cafe|bar|pub|fast_food|food_court|ice_cream|marketplace)$"][name];
nwr(around:1600,${lat},${lng})[tourism~"^(attraction|museum|viewpoint|gallery|zoo|theme_park|aquarium)$"][name];
nwr(around:1600,${lat},${lng})[leisure~"^(park|water_park|sports_centre|playground|garden)$"][name];
nwr(around:1600,${lat},${lng})[amenity~"^(theatre|cinema|nightclub|arts_centre)$"][name];
);out center 120;`;

const distance = (aLat: number, aLng: number, bLat: number, bLng: number) => {
  const k = 111320;
  return Math.hypot((bLng - aLng) * k * Math.cos((aLat * Math.PI) / 180), (bLat - aLat) * k);
};

const cache = new Map<string, Place[]>();
const MIRRORS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];

// Free OpenStreetMap data through Overpass. Positions are rounded so a small drift does not refetch.
export async function fetchNearby(lat: number, lng: number, signal?: AbortSignal): Promise<Place[]> {
  const key = `${lat.toFixed(3)},${lng.toFixed(3)}`;
  const hit = cache.get(key);
  if (hit) return hit;
  // The public Overpass servers are often busy, so try a few, each with a short timeout.
  let json: { elements: { id: number; type: string; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }[] } | null = null;
  for (const url of MIRRORS) {
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 5000);
      signal?.addEventListener('abort', () => ctl.abort());
      const res = await fetch(url, { method: 'POST', body: `data=${encodeURIComponent(QUERY(lat, lng))}`, signal: ctl.signal });
      clearTimeout(timer);
      if (res.ok) {
        json = await res.json();
        break;
      }
    } catch {
      if (signal?.aborted) throw new Error('aborted');
    }
  }
  if (!json) {
    // Overpass is down or full: fall back to Nominatim, a different OpenStreetMap service, searching a box around the point.
    const places = await nominatimNearby(lat, lng, signal);
    if (places.length === 0) throw new Error('busy');
    cache.set(key, places);
    return places;
  }
  const places: Place[] = [];
  for (const e of json.elements) {
    const t = e.tags ?? {};
    const plat = e.lat ?? e.center?.lat;
    const plng = e.lon ?? e.center?.lon;
    if (!t.name || plat === undefined || plng === undefined) continue;
    const group: Place['group'] = t.tourism && /hotel|hostel|guest_house|motel|apartment/.test(t.tourism) ? 'stay' : t.amenity && /restaurant|cafe|bar|pub|fast_food|food_court|ice_cream|marketplace/.test(t.amenity) ? 'food' : 'fun';
    const kind = (t.cuisine?.split(';')[0] ?? t.tourism ?? t.amenity ?? t.leisure ?? '').replace(/_/g, ' ');
    places.push({ id: `${e.type}${e.id}`, name: t.name, kind, group, lat: plat, lng: plng, meters: Math.round(distance(lat, lng, plat, plng)) });
  }
  places.sort((a, b) => a.meters - b.meters);
  cache.set(key, places);
  return places;
}

// Fallback source: three small keyword searches inside a box around the point. Slower, but independent of Overpass.
async function nominatimNearby(lat: number, lng: number, signal?: AbortSignal): Promise<Place[]> {
  const d = 0.015;
  const box = `${lng - d},${lat + d},${lng + d},${lat - d}`;
  const asks: [Place['group'], string][] = [['stay', 'hotel'], ['food', 'restaurant'], ['food', 'cafe'], ['fun', 'museum'], ['fun', 'park'], ['fun', 'attraction']];
  const out: Place[] = [];
  for (const [group, q] of asks) {
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=8&bounded=1&viewbox=${box}&q=${encodeURIComponent(q)}`, { signal });
      if (!res.ok) continue;
      const rows = (await res.json()) as { place_id: number; name?: string; lat: string; lon: string; type?: string }[];
      rows.forEach((r) => {
        if (!r.name) return;
        const plat = Number(r.lat);
        const plng = Number(r.lon);
        out.push({ id: `n${r.place_id}`, name: r.name, kind: (r.type ?? q).replace(/_/g, ' '), group, lat: plat, lng: plng, meters: Math.round(distance(lat, lng, plat, plng)) });
      });
    } catch {
      if (signal?.aborted) throw new Error('aborted');
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  const seen = new Set<string>();
  return out.filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true))).sort((a, b) => a.meters - b.meters);
}

export const walk = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);

// A card of hotels, food spots and things to do near a point. Tap one to go there or use it.
export function NearbyCard({ lat, lng, onClose, onPick, actionLabel = 'Go', compact, bare }: { lat: number; lng: number; onClose?: () => void; onPick: (p: Place) => void; actionLabel?: string; compact?: boolean; bare?: boolean }) {
  const c = useColors();
  const shape = useShape();
  const [group, setGroup] = useState<Place['group']>('food');
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const ctl = new AbortController();
    setPlaces(null);
    setFailed(false);
    fetchNearby(lat, lng, ctl.signal)
      .then(setPlaces)
      .catch((e) => {
        if (!ctl.signal.aborted) setFailed(true);
        void e;
      });
    return () => ctl.abort();
  }, [lat, lng, attempt]);

  const list = (places ?? []).filter((p) => p.group === group).slice(0, compact ? 3 : 5);
  const meta = GROUPS.find((g) => g.key === group)!;

  const body = (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <MaterialIcons name="near-me" size={18} color={c.link} />
        <Text style={{ flex: 1, color: c.ink, fontFamily: fonts.title, fontSize: 17 }}>Nearby</Text>
        {onClose ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Close nearby suggestions" onPress={onClose} hitSlop={10} style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>
            <MaterialIcons name="close" size={20} color={c.onSheetVariant} />
          </Pressable>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {GROUPS.map((g) => {
          const on = g.key === group;
          const count = (places ?? []).filter((p) => p.group === g.key).length;
          return (
            <Pressable
              key={g.key}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${g.label}, ${count}`}
              onPress={() => setGroup(g.key)}
              style={{ flex: 1, minHeight: 38, borderRadius: Math.min(shape.chip, 14), flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, backgroundColor: on ? g.color : c.chip, borderWidth: 1, borderColor: on ? g.color : c.glassEdge }}
            >
              <MaterialIcons name={g.icon} size={16} color={on ? '#0B0F12' : g.color} />
              <Text style={{ color: on ? '#0B0F12' : c.ink, fontFamily: fonts.label, fontSize: 13 }}>{g.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {places === null && !failed ? (
        <View style={{ paddingVertical: 14, alignItems: 'center' }}>
          <ActivityIndicator color={c.link} />
        </View>
      ) : failed ? (
        <View style={{ gap: 8 }}>
          <Text style={{ color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 14 }}>The suggestion servers are busy right now.</Text>
          <Pressable accessibilityRole="button" onPress={() => setAttempt((a) => a + 1)} style={{ minHeight: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.chip }}>
            <Text style={{ color: c.link, fontFamily: fonts.label, fontSize: 14 }}>Try again</Text>
          </Pressable>
        </View>
      ) : list.length === 0 ? (
        <Text style={{ color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 14 }}>No {meta.label.toLowerCase()} found close by.</Text>
      ) : (
        list.map((p) => (
          <Pressable
            key={p.id}
            accessibilityRole="button"
            accessibilityLabel={`${p.name}, ${walk(p.meters)} away. ${actionLabel}`}
            onPress={() => onPick(p)}
            style={({ hovered }: { pressed: boolean; hovered?: boolean }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 12, backgroundColor: hovered ? c.chip : 'transparent' }) as object}
          >
            <View style={{ width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: `${meta.color}33` }}>
              <MaterialIcons name={meta.icon} size={18} color={meta.color} />
            </View>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ color: c.ink, fontFamily: fonts.label, fontSize: 15 }}>{p.name}</Text>
              <Text numberOfLines={1} style={{ color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 12, textTransform: 'capitalize' }}>{p.kind ? `${p.kind} · ` : ''}{walk(p.meters)}</Text>
            </View>
            <MaterialIcons name="chevron-right" size={20} color={c.onSheetVariant} />
          </Pressable>
        ))
      )}
    </View>
  );
  return bare ? body : <Panel>{body}</Panel>;
}

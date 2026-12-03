import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { SearchField } from './ui';
import { fonts, useColors } from '../theme';

export type Found = { name: string; detail: string; lat: number; lng: number; category?: string };

// Maps an OpenStreetMap place class to one of the trip types.
const typeOf = (cls?: string, kind?: string): string | undefined => {
  const k = `${cls}:${kind}`;
  if (/amenity:(restaurant|cafe|bar|pub|fast_food|marketplace)/.test(k)) return 'food';
  if (/tourism:(hotel|hostel|guest_house|motel)/.test(k)) return 'stay';
  if (/natural:beach/.test(k)) return 'beach';
  if (/natural:|leisure:(park|nature_reserve)|boundary:national_park/.test(k)) return 'nature';
  if (/tourism:(museum|gallery|attraction)|historic:/.test(k)) return 'culture';
  if (/place:(city|town|suburb)/.test(k)) return 'city';
  return undefined;
};

// Search any place in the world (OpenStreetMap Nominatim, no key). Used to plan "want to go" pins.
// near: two corners of the area on screen (lng,lat,lng,lat), so places close by rank first.
export function PlaceSearch({ onPick, near }: { onPick: (f: Found) => void; near?: () => string | undefined }) {
  const c = useColors();
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<Found[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (q.trim().length < 3) return setRows([]);
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=${encodeURIComponent(q.trim())}${near?.() ? `&viewbox=${near()}` : ''}`, { signal: ctl.signal });
        const j = (await r.json()) as { name?: string; display_name: string; lat: string; lon: string; category?: string; type?: string }[];
        setRows(j.map((x) => ({ name: x.name || x.display_name.split(',')[0], detail: x.display_name, lat: Number(x.lat), lng: Number(x.lon), category: typeOf(x.category, x.type) })));
      } catch {
        /* aborted or offline: keep the old list */
      }
      setBusy(false);
    }, 450);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [q]);

  return (
    <View style={{ gap: 6 }}>
      <SearchField label="Search for a place" placeholder="Search a place, city or landmark" value={q} onChangeText={setQ} />
      {busy ? <ActivityIndicator color={c.link} /> : null}
      {rows.map((r, i) => (
        <Pressable
          key={`${r.lat},${r.lng},${i}`}
          accessibilityRole="button"
          accessibilityLabel={`Use ${r.name}`}
          onPress={() => {
            onPick(r);
            setQ('');
            setRows([]);
          }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12, backgroundColor: c.chip }}
        >
          <MaterialIcons name="place" size={20} color={c.link} />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ color: c.ink, fontFamily: fonts.label, fontSize: 15 }}>{r.name}</Text>
            <Text numberOfLines={1} style={{ color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 12 }}>{r.detail}</Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

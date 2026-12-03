import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'waystory.cities.v1';
let memo: Record<string, string | null> | null = null;
let chain: Promise<unknown> = Promise.resolve();
const cell = (lat: number, lng: number) => `${lat.toFixed(1)},${lng.toFixed(1)}`;

async function load(): Promise<Record<string, string | null>> {
  if (memo) return memo;
  try {
    memo = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}');
  } catch {
    memo = {};
  }
  return memo as Record<string, string | null>;
}

// City names come from OpenStreetMap Nominatim, one lookup per ~10 km cell, at most one a second, and
// are kept on the device so the Profile never asks twice.
export async function cityFor(lat: number, lng: number): Promise<string | null> {
  const store = await load();
  const k = cell(lat, lng);
  if (k in store) return store[k];
  const run = chain.then(async () => {
    if (k in store) return store[k];
    await new Promise((r) => setTimeout(r, 1100));
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&lat=${lat}&lon=${lng}`);
      const j = (await res.json()) as { address?: Record<string, string> };
      const a = j.address ?? {};
      store[k] = a.city || a.town || a.village || a.municipality || a.county || null;
      AsyncStorage.setItem(KEY, JSON.stringify(store)).catch(() => {});
    } catch {
      return null;
    }
    return store[k];
  });
  chain = run.catch(() => null);
  return run;
}

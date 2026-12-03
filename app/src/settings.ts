import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type Appearance = 'light' | 'dark';
export type PaletteKey = 'coral' | 'ocean' | 'moss' | 'sun' | 'rose' | 'slate';
export type Corners = 'round' | 'soft' | 'sharp';
// 'auto' follows the clock; the rest pin the map to one moment of the day.
export type TimeOfDay = 'auto' | 'dawn' | 'day' | 'dusk' | 'night';
export type MapStyle = 'minimal' | 'terrain' | 'satellite';
export type Privacy = 'public' | 'friends' | 'private';
export type TextSize = 'normal' | 'large' | 'xl';

export type Settings = {
  topDown: boolean;
  buildings3d: boolean;
  terrain3d: boolean;
  trail: boolean;
  appearance: Appearance;
  palette: PaletteKey;
  corners: Corners;
  timeOfDay: TimeOfDay;
  nearbyAuto: boolean;
  // Account and trips
  units: 'km' | 'mi';
  defaultPrivacy: Privacy;
  // Light and dark can switch at sunset.
  sunsetSchedule: boolean;
  mapStyle: MapStyle;
  // Tracking
  batterySaver: boolean;
  autoTrack: boolean;
  // Notifications (preferences; the browser permission is asked when one is switched on)
  notifyInvites: boolean;
  notifySharedPins: boolean;
  notifyRecap: boolean;
  // Accessibility
  textSize: TextSize;
  reduceMotion: boolean;
  highContrast: boolean;
  // Offline map areas the traveller saved
  offlineAreas: { id: string; name: string; lat: number; lng: number; tiles: number; at: string }[];
  // Last place the map knew you were, to work out sunset.
  lastLat: number | null;
  // Show every pin you ever dropped, from all trips and outside them, not only the open trip's.
  allPins: boolean;
};

const KEY = 'waytrip.settings';
let current: Settings = {
  topDown: false,
  buildings3d: true,
  terrain3d: true,
  trail: true,
  appearance: 'dark',
  palette: 'coral',
  corners: 'soft',
  timeOfDay: 'auto',
  nearbyAuto: true,
  units: 'km',
  defaultPrivacy: 'friends',
  sunsetSchedule: false,
  mapStyle: 'terrain',
  batterySaver: false,
  autoTrack: false,
  notifyInvites: true,
  notifySharedPins: true,
  notifyRecap: true,
  textSize: 'normal',
  reduceMotion: false,
  highContrast: false,
  offlineAreas: [],
  lastLat: null,
  allPins: true,
};
const listeners = new Set<() => void>();

AsyncStorage.getItem(KEY)
  .then((raw) => {
    if (raw) {
      const saved = JSON.parse(raw);
      set({ ...saved, appearance: saved.appearance === 'light' ? 'light' : 'dark' });
    }
  })
  .catch(() => {});

function set(patch: Partial<Settings>) {
  current = { ...current, ...patch };
  AsyncStorage.setItem(KEY, JSON.stringify(current)).catch(() => {});
  listeners.forEach((l) => l());
}

// Approximate local sunrise/sunset in hours (NOAA low-precision equation), good to a few minutes.
export function sunTimes(lat: number, date = new Date()): { rise: number; set: number } {
  const start = new Date(date.getFullYear(), 0, 0).getTime();
  const day = Math.floor((date.getTime() - start) / 86_400_000);
  const decl = 0.409 * Math.sin(((2 * Math.PI) / 365) * (day - 81));
  const phi = (Math.max(-66, Math.min(66, lat)) * Math.PI) / 180;
  const half = (Math.acos(Math.max(-1, Math.min(1, -Math.tan(phi) * Math.tan(decl)))) * 12) / Math.PI;
  return { rise: 12 - half, set: 12 + half };
}

// The look in effect right now: the saved choice, or dark between sunset and sunrise when scheduled.
export function effectiveAppearance(s: Settings, now = new Date()): Appearance {
  if (!s.sunsetSchedule) return s.appearance;
  const { rise, set: dusk } = sunTimes(s.lastLat ?? 40, now);
  const h = now.getHours() + now.getMinutes() / 60;
  return h >= dusk || h < rise ? 'dark' : 'light';
}

export const getSettings = () => current;
export const updateSettings = set;

// Re-check the schedule once a minute so the app flips at sunset without a reload.
if (typeof setInterval !== 'undefined') {
  setInterval(() => {
    if (current.sunsetSchedule) {
      current = { ...current };
      listeners.forEach((l) => l());
    }
  }, 60_000);
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}

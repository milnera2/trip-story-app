import { useEffect, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import { useSegments } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Usage tracking for the admin panel: app opens, button taps, time on each page, and time spent watching replays.
// Everything stays on this device in AsyncStorage (localStorage on the web).

export type ReplayKind = 'flyover' | 'recap';
export type LogEntry = { t: number; type: 'open' | 'click' | 'page' | 'replay'; name: string; ms?: number };

export type Analytics = {
  since: number;
  opens: number;
  lastOpen: number | null;
  clicks: Record<string, number>;
  pages: Record<string, { ms: number; visits: number }>;
  replays: Record<ReplayKind, { ms: number; count: number }>;
  log: LogEntry[];
};

const KEY = 'waystory.analytics';
const LOG_MAX = 300;
// Coming back after this long in the background counts as opening the app again.
const AWAY_MS = 30 * 60 * 1000;
const fresh = (): Analytics => ({ since: Date.now(), opens: 0, lastOpen: null, clicks: {}, pages: {}, replays: { flyover: { ms: 0, count: 0 }, recap: { ms: 0, count: 0 } }, log: [] });

// Data saved by an older version may lack newer fields.
// A button's name without counts that change, so "Show more (73)" and "Hotels, 7" count as one button each.
const buttonName = (label: string) =>
  label
    .replace(/\s+/g, ' ')
    .replace(/\s*\(\d[\d,.]*\)/g, '')
    .replace(/,\s*\d[\d,.]*$/, '')
    .trim()
    .slice(0, 60);

// Data saved by an older version may lack newer fields, or name buttons with their counts.
function withDefaults(saved: Partial<Analytics>): Analytics {
  const clicks: Record<string, number> = {};
  for (const [k, n] of Object.entries(saved.clicks ?? {})) clicks[buttonName(k)] = (clicks[buttonName(k)] ?? 0) + n;
  const log = (saved.log ?? []).map((e) => (e.type === 'click' ? { ...e, name: buttonName(e.name) } : e));
  return { ...fresh(), ...saved, clicks, log, replays: { ...fresh().replays, ...saved.replays } };
}

let current = fresh();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

// On the web, several tabs share one store. localStorage is synchronous, so every change re-reads the
// saved totals first and writes straight back, and no tab overwrites another's events.
const web = Platform.OS === 'web' && typeof localStorage !== 'undefined';
function sync() {
  if (!web) return;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) current = withDefaults(JSON.parse(raw));
  } catch {
    /* storage blocked: keep counting in memory */
  }
}

if (web) {
  sync();
  // Another tab saved: show its totals here too.
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    sync();
    current = { ...current };
    notify();
  });
} else {
  AsyncStorage.getItem(KEY)
    .then((raw) => {
      if (!raw) return;
      const merged = withDefaults(JSON.parse(raw));
      // Events recorded before storage loaded are added on top of the saved totals.
      merged.opens += current.opens;
      merged.lastOpen = current.lastOpen ?? merged.lastOpen;
      for (const [k, n] of Object.entries(current.clicks)) merged.clicks[k] = (merged.clicks[k] ?? 0) + n;
      for (const [k, p] of Object.entries(current.pages)) {
        const e = merged.pages[k] ?? { ms: 0, visits: 0 };
        merged.pages[k] = { ms: e.ms + p.ms, visits: e.visits + p.visits };
      }
      merged.log = [...current.log, ...merged.log].slice(0, LOG_MAX);
      current = merged;
      emit();
    })
    .catch(() => {});
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function emit() {
  current = { ...current };
  notify();
  if (web) {
    try {
      localStorage.setItem(KEY, JSON.stringify(current));
    } catch {
      /* storage full or blocked */
    }
    return;
  }
  // Taps can come quickly; write at most once a second.
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    AsyncStorage.setItem(KEY, JSON.stringify(current)).catch(() => {});
  }, 1000);
}

function log(entry: LogEntry) {
  current.log = [entry, ...current.log].slice(0, LOG_MAX);
}

function trackOpen() {
  const now = Date.now();
  sync();
  current.opens += 1;
  current.lastOpen = now;
  log({ t: now, type: 'open', name: 'App opened' });
  emit();
}

// One open per launch. On the web a reload in the same tab is not a new open.
let firstOpen = true;
if (Platform.OS === 'web' && typeof sessionStorage !== 'undefined') {
  try {
    firstOpen = !sessionStorage.getItem(KEY);
    sessionStorage.setItem(KEY, '1');
  } catch {
    /* storage blocked: count every load */
  }
}
if (firstOpen) trackOpen();

let hiddenAt: number | null = null;
AppState.addEventListener('change', (state) => {
  if (state !== 'active') hiddenAt ??= Date.now();
  else {
    if (hiddenAt !== null && Date.now() - hiddenAt >= AWAY_MS) trackOpen();
    hiddenAt = null;
  }
});

export function trackClick(name: string) {
  sync();
  current.clicks = { ...current.clicks, [name]: (current.clicks[name] ?? 0) + 1 };
  log({ t: Date.now(), type: 'click', name });
  emit();
}

function trackPageTime(page: string, ms: number, newVisit: boolean) {
  if (ms < 250 && !newVisit) return;
  sync();
  const e = current.pages[page] ?? { ms: 0, visits: 0 };
  current.pages = { ...current.pages, [page]: { ms: e.ms + ms, visits: e.visits + (newVisit ? 1 : 0) } };
  emit();
}

export function trackReplay(kind: ReplayKind, ms: number) {
  if (ms < 250) return;
  sync();
  const e = current.replays[kind];
  current.replays = { ...current.replays, [kind]: { ms: e.ms + ms, count: e.count + 1 } };
  log({ t: Date.now(), type: 'replay', name: kind, ms });
  emit();
}

// Times one replay from start() to stop(); stop() is safe to call when nothing is running.
export function replayTimer(kind: ReplayKind) {
  let started: number | null = null;
  return {
    start() {
      started = Date.now();
    },
    stop() {
      if (started === null) return;
      trackReplay(kind, Date.now() - started);
      started = null;
    },
  };
}

export function resetAnalytics() {
  current = fresh();
  // The page you are on starts counting again from now.
  if (open) {
    open.visit = 0;
    if (open.since !== null) open.since = Date.now();
  }
  emit();
}

export const getAnalytics = () => current;

export function useAnalytics() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}

// The page open right now: when the current stretch of timing began (null while hidden) and the visit so far.
let open: { page: string; since: number | null; visit: number } | null = null;

// Saves the time spent on the page that is open so far, and keeps timing it.
export function flushPage() {
  if (!open || open.since === null) return;
  const now = Date.now();
  trackPageTime(open.page, now - open.since, false);
  open.visit += now - open.since;
  open.since = now;
}

// Ends the visit: saves the remaining time and adds one line for the whole visit to the activity log.
function leavePage() {
  if (!open) return;
  flushPage();
  if (open.visit >= 250) {
    sync();
    log({ t: Date.now(), type: 'page', name: open.page, ms: open.visit });
    emit();
  }
  open = null;
}

// Mounted once in the root layout. Pages are named by route pattern, so every trip counts as /trip/[id].
export function usePageTiming() {
  const segments = useSegments() as string[];
  const page = '/' + segments.filter((s) => !s.startsWith('(')).join('/');
  useEffect(() => {
    open = { page, since: AppState.currentState === 'active' ? Date.now() : null, visit: 0 };
    trackPageTime(page, 0, true);
    return leavePage;
  }, [page]);
  useEffect(() => {
    // Time in a background tab or with the app hidden does not count.
    const sub = AppState.addEventListener('change', (state) => {
      if (!open) return;
      if (state === 'active') open.since ??= Date.now();
      else {
        flushPage();
        open.since = null;
      }
    });
    return () => sub.remove();
  }, []);
}

// On the web every tap on a button or link is counted, named by its accessibility label or its text.
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  document.addEventListener(
    'click',
    (e) => {
      const el = (e.target as Element | null)?.closest?.('button, a, [role="button"], [role="link"], [role="switch"], [role="tab"], [role="checkbox"]');
      if (!el) return;
      const label = el.getAttribute('aria-label') || (el as HTMLElement).innerText || el.getAttribute('title') || '';
      const name = buttonName(label) || el.tagName.toLowerCase();
      trackClick(name);
    },
    true,
  );
  // A reload or closed tab would lose the open page's time, so save it now.
  window.addEventListener('pagehide', leavePage);
}

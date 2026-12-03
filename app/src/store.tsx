import { ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useSession } from './auth';
import { supabase } from './supabase';
import type { Stop, Trip } from './database.types';

export type Member = { user_id: string; role: string; name: string; handle: string; avatar_url: string | null };
export type TrackPoint = { lat: number; lng: number; t: string };

export type TripRow = Trip & { stop_count: number; planned_count: number; planned_done: number };

type Ctx = {
  trips: TripRow[];
  active: TripRow | null;
  setActiveId: (id: string) => void;
  stops: Stop[];
  selectedStopId: string | null;
  setSelectedStopId: (id: string | null) => void;
  loading: boolean;
  reload: () => Promise<void>;
  refreshMembers: () => Promise<void>;
  pinned: Set<string>;
  members: Member[];
  tracks: Record<string, TrackPoint[]>;
  recordPoint: (lat: number, lng: number) => void;
  togglePinned: (tripId: string) => Promise<void>;
  typeFilter: string[];
  setTypeFilter: (types: string[]) => void;
  tickOff: (stopId: string) => Promise<void>;
  // Every pin you dropped yourself: on any trip, or on none.
  myPins: Stop[];
  deletePin: (stopId: string) => Promise<void>;
};

const TripsContext = createContext<Ctx | null>(null);

export function TripsProvider({ children }: { children: ReactNode }) {
  const session = useSession();
  const userId = session.status === 'signedIn' ? session.user.id : null;
  const [trips, setTrips] = useState<TripRow[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [stops, setStops] = useState<Stop[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [tracks, setTracks] = useState<Record<string, TrackPoint[]>>({});
  const [selectedStopId, setSelectedStopId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pinned, setPinned] = useState<Set<string>>(new Set());
  const [typeFilter, setTypeFilter] = useState<string[]>([]);
  const [myPins, setMyPins] = useState<Stop[]>([]);

  const active = useMemo(
    () => trips.find((t) => t.id === activeId) ?? trips.find((t) => t.status === 'active') ?? trips[0] ?? null,
    [trips, activeId],
  );
  const activeTripId = active?.id ?? null;
  const currentTripId = useRef(activeTripId);
  currentTripId.current = activeTripId;

  const loadTrips = useCallback(async () => {
    const { data } = await supabase.from('trips').select('*, stops(status, was_planned)').order('created_at', { ascending: false });
    const rows = (data ?? []) as unknown as (Trip & { stops: { status: string; was_planned: boolean }[] })[];
    setTrips(
      rows.map(({ stops: s, ...t }) => ({
        ...t,
        tags: t.tags ?? [],
        stop_count: (s ?? []).filter((x) => x.status !== 'planned').length,
        planned_count: (s ?? []).filter((x) => x.status === 'planned' || x.was_planned).length,
        planned_done: (s ?? []).filter((x) => x.status !== 'planned' && x.was_planned).length,
      })),
    );
    setLoading(false);
  }, []);

  const loadPinned = useCallback(async () => {
    const { data } = await supabase.from('saved_trips').select('trip_id');
    setPinned(new Set((data ?? []).map((r) => r.trip_id)));
  }, []);

  const togglePinned = useCallback(
    async (tripId: string) => {
      const on = pinned.has(tripId);
      // Flip right away so the bookmark feels instant, then confirm with the database.
      setPinned((prev) => {
        const next = new Set(prev);
        if (on) next.delete(tripId);
        else next.add(tripId);
        return next;
      });
      const { error } = on ? await supabase.from('saved_trips').delete().eq('trip_id', tripId) : await supabase.from('saved_trips').insert({ trip_id: tripId });
      if (error) loadPinned();
    },
    [pinned, loadPinned],
  );

  // Ticking a want-to-go pin off turns it into a real stop, stamped with the time you got there.
  const tickOff = useCallback(
    async (stopId: string) => {
      const now = new Date().toISOString();
      const tick = (prev: Stop[]) => prev.map((x) => (x.id === stopId ? { ...x, status: 'visited' as const, visited_at: now, taken_at: now } : x));
      setStops(tick);
      setMyPins(tick);
      await supabase.from('stops').update({ status: 'visited', visited_at: now, taken_at: now, was_planned: true }).eq('id', stopId);
      void loadTrips();
    },
    [loadTrips],
  );

  const loadMembers = useCallback(async () => {
    if (!activeTripId) return setMembers([]);
    const { data } = await supabase.from('trip_members').select('user_id, role, profiles(name, handle, avatar_url)').eq('trip_id', activeTripId);
    const rows = (data ?? []) as unknown as { user_id: string; role: string; profiles: { name: string; handle: string; avatar_url: string | null } | null }[];
    if (data && currentTripId.current === activeTripId) {
      const updated = rows.map((r) => ({ user_id: r.user_id, role: r.role, name: r.profiles?.name || 'Traveler', handle: r.profiles?.handle ?? '', avatar_url: r.profiles?.avatar_url ?? null }));
      setMembers((previous) => JSON.stringify(previous) === JSON.stringify(updated) ? previous : updated);
    }
  }, [activeTripId]);

  // Load the latest 1,000 points for the active trip.
  const loadTracks = useCallback(async () => {
    if (!activeTripId) return setTracks({});
    const { data } = await supabase.from('track_points').select('user_id, lat, lng, recorded_at').eq('trip_id', activeTripId).order('recorded_at', { ascending: false }).limit(1000);
    if (!data || currentTripId.current !== activeTripId) return;
    const by: Record<string, TrackPoint[]> = {};
    [...(data ?? [])].reverse().forEach((r) => (by[r.user_id] ??= []).push({ lat: r.lat, lng: r.lng, t: r.recorded_at }));
    setTracks(by);
  }, [activeTripId]);

  const recordPoint = useCallback(
    (lat: number, lng: number) => {
      if (activeTripId) supabase.from('track_points').insert({ trip_id: activeTripId, lat, lng }).then(() => {});
    },
    [activeTripId],
  );

  const loadStops = useCallback(async () => {
    if (!activeTripId) return setStops([]);
    const { data } = await supabase.from('stops').select('*').eq('trip_id', activeTripId).order('taken_at');
    if (currentTripId.current === activeTripId) setStops(data ?? []);
  }, [activeTripId]);

  const loadMyPins = useCallback(async () => {
    if (!userId) return setMyPins([]);
    const { data } = await supabase.from('stops').select('*').eq('author_id', userId).order('taken_at');
    if (data) setMyPins(data);
  }, [userId]);

  const reload = useCallback(async () => {
    await Promise.all([loadTrips(), loadStops(), loadMyPins()]);
  }, [loadTrips, loadStops, loadMyPins]);

  // Removes the pin, its photo rows (they cascade) and the stored files.
  const deletePin = useCallback(
    async (stopId: string) => {
      setMyPins((prev) => prev.filter((x) => x.id !== stopId));
      setStops((prev) => prev.filter((x) => x.id !== stopId));
      setSelectedStopId((id) => (id === stopId ? null : id));
      const { data } = await supabase.from('photos').select('path').eq('stop_id', stopId);
      if (data?.length) await supabase.storage.from('trip-photos').remove(data.map((p) => p.path));
      await supabase.from('stops').delete().eq('id', stopId);
      await reload();
    },
    [reload],
  );

  useEffect(() => {
    if (!userId) {
      setTrips([]);
      setStops([]);
      setPinned(new Set());
      setMyPins([]);
      setLoading(session.status === 'loading');
      return;
    }
    loadTrips();
    loadPinned();
    loadMyPins();
  }, [userId, session.status, loadTrips, loadPinned, loadMyPins]);

  useEffect(() => {
    setSelectedStopId(null);
    setMembers([]);
    setTracks({});
    loadStops();
    loadMembers();
    loadTracks();
  }, [loadStops, loadMembers, loadTracks]);

  // Friends add stops while you watch the map, so listen for changes on the open trip.
  useEffect(() => {
    if (!activeTripId) return;
    const channel = supabase
      .channel(`trip-${activeTripId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stops', filter: `trip_id=eq.${activeTripId}` }, () => {
        loadStops();
        loadTrips();
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'track_points', filter: `trip_id=eq.${activeTripId}` }, (payload) => {
        if (currentTripId.current !== activeTripId) return;
        const r = payload.new as { user_id: string; lat: number; lng: number; recorded_at: string };
        setTracks((prev) => ({ ...prev, [r.user_id]: [...(prev[r.user_id] ?? []), { lat: r.lat, lng: r.lng, t: r.recorded_at }] }));
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trip_members', filter: `trip_id=eq.${activeTripId}` }, () => loadMembers())
      // A friend changing their character or its colour shows on your map straight away.
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles' }, () => loadMembers())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [activeTripId, loadStops, loadTrips, loadMembers]);

  const refreshMembers = useCallback(async () => {
    await Promise.all([loadMembers(), loadStops()]);
  }, [loadMembers, loadStops]);

  useEffect(() => {
    if (!activeTripId) return;
    const interval = setInterval(() => void refreshMembers(), 15000);
    return () => clearInterval(interval);
  }, [activeTripId, refreshMembers]);

  const value = useMemo<Ctx>(
    () => ({ trips, active, setActiveId, stops, selectedStopId, setSelectedStopId, loading, reload, refreshMembers, pinned, togglePinned, members, tracks, recordPoint, typeFilter, setTypeFilter, tickOff, myPins, deletePin }),
    [trips, active, stops, selectedStopId, loading, reload, refreshMembers, pinned, togglePinned, members, tracks, recordPoint, typeFilter, tickOff, myPins, deletePin],
  );
  return <TripsContext.Provider value={value}>{children}</TripsContext.Provider>;
}

export function useTrips(): Ctx {
  const ctx = useContext(TripsContext);
  if (!ctx) throw new Error('useTrips needs TripsProvider');
  return ctx;
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';
import { useSession } from '../../auth';
import { useTabBarSpace } from '../../components/TabBar';
import { TripMap } from '../../components/TripMap';
import { ActionButton, Avatar, Panel, Stat, TileButton } from '../../components/ui';
import { PERSON_COLORS } from '../../geo';
import { categoryColor, categoryIcon } from '../../categories';
import { dayNumber, plural } from '../../format';
import { useTrips } from '../../store';
import { useSettings } from '../../settings';
import { signedUrls } from '../../media';
import { supabase } from '../../supabase';
import type { Stop } from '../../database.types';
import { fonts, useColors } from '../../theme';

export default function MapTab() {
  const c = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const session = useSession();
  const meId = session.status === 'signedIn' ? session.user.id : '';
  const { active, stops, selectedStopId, setSelectedStopId, members, tracks, recordPoint, refreshMembers, typeFilter, setTypeFilter, tickOff, myPins, deletePin, trips } = useTrips();
  const { allPins } = useSettings();
  // Dropping a pin within this many metres of an existing one asks whether to add to it instead.
  const [drawer, setDrawer] = useState(false);
  const [near, setNear] = useState<{ stopId: string; lat: number; lng: number } | null>(null);
  const [ownProfile, setOwnProfile] = useState<{ id: string; name: string; avatar_url: string | null } | null>(null);
  useFocusEffect(useCallback(() => {
    void refreshMembers();
    if (!meId) return;
    let current = true;
    supabase.from('profiles').select('id, name, avatar_url').eq('id', meId).single().then(({ data }) => {
      if (current && data) setOwnProfile(data);
    });
    return () => { current = false; };
  }, [meId, refreshMembers]));
  const [cardHeight, setCardHeight] = useState(110);
  const [open, setOpen] = useState(true);
  const [recording, setRecording] = useState(false);
  const [paused, setPaused] = useState(false);
  const stopTrip = () => { setRecording(false); setPaused(false); };
  // Another trip means a fresh start: never keep saving points to the wrong one.
  useEffect(stopTrip, [active?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // The open trip's pins, plus (when "Show all my pins" is on) every other pin you dropped, on a trip or not.
  const tripIds = useMemo(() => new Set(stops.map((s) => s.id)), [stops]);
  const otherPins = useMemo(() => (allPins ? myPins.filter((s) => !tripIds.has(s.id)) : []), [allPins, myPins, tripIds]);
  // A pin picked from the My pins list always shows, even if its trip is hidden.
  const picked = selectedStopId && ![...stops, ...otherPins].some((s) => s.id === selectedStopId) ? myPins.filter((s) => s.id === selectedStopId) : [];
  const mapStops = useMemo(
    () => [...stops, ...otherPins, ...picked].filter((s) => s.id === selectedStopId || typeFilter.length === 0 || typeFilter.includes(s.category)).map(({ id, lat, lng, title, category, status }) => ({ id, lat, lng, title, category, status })),
    [stops, otherPins, typeFilter, selectedStopId, picked.length], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const pickedOther = [...otherPins, ...picked].find((s) => s.id === selectedStopId) ?? null;
  const pinList = useMemo(
    () =>
      [...myPins].reverse().map(({ id, lat, lng, title, category, status, trip_id, taken_at }) => ({
        id, lat, lng, title, category, status, at: taken_at,
        trip: trip_id ? trips.find((t) => t.id === trip_id)?.title ?? 'A trip' : 'Your own pin',
      })),
    [myPins, trips],
  );
  const visitedCount = stops.filter((s) => s.status !== 'planned').length;
  const wishes = stops.filter((s) => s.status === 'planned');
  const people = useMemo(() => {
    const travelers = members.filter((member) => member.user_id !== meId).map((member) => {
      const hue = Number.parseInt(member.user_id.slice(0, 8), 16) % (PERSON_COLORS.length - 1);
      return { id: member.user_id, name: member.name, avatar: member.avatar_url, me: false, color: PERSON_COLORS[hue + 1] };
    });
    if (!meId) return travelers;
    const self = ownProfile?.id === meId ? ownProfile : members.find((member) => member.user_id === meId);
    return [{ id: meId, name: self?.name || 'You', avatar: self?.avatar_url ?? null, me: true, color: c.pin }, ...travelers];
  }, [members, ownProfile, meId, c.pin]);
  const shown = stops.find((s) => s.id === selectedStopId) ?? [...stops].reverse().find((s) => s.status !== 'planned') ?? stops[stops.length - 1];
  const barSpace = useTabBarSpace();
  const bottomInset = barSpace + insets.bottom + (active ? cardHeight + 22 : 12);
  const controlsTop = insets.top + 70;
  const topInset = insets.top + 150;

  const openAdd = (lat?: number, lng?: number, extra: Record<string, string> = {}) =>
    router.push({ pathname: '/add-stop', params: { tripId: active?.id, ...(lat !== undefined ? { lat: String(lat), lng: String(lng) } : {}), ...extra } });
  const addStop = (lat?: number, lng?: number) => {
    if (lat !== undefined && lng !== undefined) {
      const k = 111320;
      let best: { id: string; d: number } | null = null;
      for (const st of [...stops, ...otherPins]) {
        const d = Math.hypot((st.lng - lng) * k * Math.cos((lat * Math.PI) / 180), (st.lat - lat) * k);
        if (d <= 25 && (!best || d < best.d)) best = { id: st.id, d };
      }
      if (best) return setNear({ stopId: best.id, lat, lng });
    }
    openAdd(lat, lng);
  };
  const nearStop = near ? [...stops, ...otherPins].find((x) => x.id === near.stopId) : null;

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <TripMap
        stops={mapStops}
        selectedId={selectedStopId}
        onSelect={setSelectedStopId}
        onLongPress={addStop}
        people={people}
        tracks={tracks}
        onRecord={active ? recordPoint : undefined}
        recording={recording && !paused}
        onDrawer={setDrawer}
        onAutoStart={() => { setPaused(false); setRecording(true); }}
        typeFilter={typeFilter}
        onTypeFilter={setTypeFilter}
        myPins={pinList}
        onEditPin={(id) => openAdd(undefined, undefined, { stopId: id })}
        onDeletePin={(id) => void deletePin(id)}
        onAddPlace={(p) => openAdd(p.lat, p.lng, { title: p.title, category: p.category })}
        onNewTrip={() => router.push('/new-trip')}
        controlsTop={controlsTop}
        topInset={topInset}
        bottomInset={bottomInset}
      />

      <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 12, left: 16, right: 16, alignItems: 'center' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={active ? `Switch trip. Showing ${active.title}` : 'Start a trip'}
          onPress={() => router.push(active ? '/switch-trip' : '/new-trip')}
        >
          <View style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: active ? 16 : 12, paddingRight: 16, maxWidth: 300, borderRadius: 999, backgroundColor: c.glassSolid, borderWidth: 1, borderColor: c.glassEdge, boxShadow: c.lift } as object}>
            {active ? null : <MaterialIcons name="add" size={24} color={c.accent} />}
            <Text numberOfLines={1} style={{ color: c.ink, fontFamily: fonts.wordmark, fontSize: 20, flexShrink: 1, letterSpacing: -0.3 }}>
              {active ? active.title : 'Start a trip'}
            </Text>
            {active ? <MaterialIcons name="keyboard-arrow-down" size={26} color={c.accent} /> : null}
          </View>
        </Pressable>
      </View>

      {pickedOther && !drawer ? <PinCard pin={pickedOther} bottom={insets.bottom + barSpace + 16} onClose={() => setSelectedStopId(null)} onAdd={() => openAdd(undefined, undefined, { stopId: pickedOther.id })} /> : null}

      {active && !drawer && !pickedOther ? (
        <View
          pointerEvents="box-none"
          style={{ position: 'absolute', left: 12, right: 12, bottom: insets.bottom + barSpace + 16, alignItems: 'center' }}
        >
          <Animated.View
            entering={FadeInDown.delay(300).duration(500).reduceMotion(ReduceMotion.System)}
            onLayout={(e) => setCardHeight(e.nativeEvent.layout.height)}
            style={{ width: '100%', maxWidth: 340 }}
          >
            <Panel>
              <View style={{ gap: 8 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={open ? 'Close trip card' : 'Open trip card'}
                  onPress={() => setOpen((o) => !o)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
                >
                  <Text numberOfLines={1} accessibilityRole="header" style={{ flex: 1, color: c.ink, fontFamily: fonts.wordmark, fontSize: 21 }}>
                    {active.title}
                  </Text>
                  <View accessibilityLabel={`${plural(people.length, 'traveler')} on this trip`} style={{ flexDirection: 'row' }}>
                    {people.slice(0, 4).map((p, i) => (
                      <View key={p.id} style={{ marginLeft: i === 0 ? 0 : -10 }}>
                        <Avatar name={p.name} size={26} url={p.avatar} ring={p.color} />
                      </View>
                    ))}
                  </View>
                  <MaterialIcons name={open ? 'keyboard-arrow-down' : 'keyboard-arrow-up'} size={26} color={c.onSheetVariant} />
                </Pressable>
                {open ? (<>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Stat value={dayNumber(active.start_date)} label="Day" />
                  <Stat value={visitedCount} label={visitedCount === 1 ? 'Stop' : 'Stops'} />
                  <Stat value={people.length} label={people.length === 1 ? 'Traveler' : 'Travelers'} />
                </View>
                {shown ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View style={{ width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: `${categoryColor(shown.category)}33`, borderWidth: 1, borderColor: categoryColor(shown.category) }}>
                      <MaterialIcons name={shown.status === 'planned' ? 'flag' : categoryIcon(shown.category)} size={20} color={categoryColor(shown.category)} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={{ color: c.ink, fontFamily: fonts.label, fontSize: 16 }}>
                        {shown.title}
                      </Text>
                      <Text numberOfLines={1} style={{ color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 14 }}>
                        {shown.status === 'planned' ? 'Want to go' : shown.note || 'Latest stop'}
                      </Text>
                    </View>
                    {shown.status === 'planned' ? (
                      <Pressable accessibilityRole="button" accessibilityLabel={`Tick off ${shown.title}`} onPress={() => void tickOff(shown.id)} style={{ minHeight: 40, paddingHorizontal: 12, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: c.accent }}>
                        <MaterialIcons name="check" size={18} color={c.onAccent} />
                        <Text style={{ color: c.onAccent, fontFamily: fonts.label, fontSize: 13 }}>I'm here</Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : (
                  <View style={{ padding: 8, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.tonalEdge }}>
                    <Text style={{ color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 13, lineHeight: 17 }}>No stops yet. Add one, or plan places from the Trips tab.</Text>
                  </View>
                )}
                </>) : null}
                {recording ? (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <ActionButton variant="glass" label={paused ? 'Resume' : 'Pause'} icon={paused ? 'play-arrow' : 'pause'} onPress={() => setPaused((p) => !p)} style={{ flex: 1, minHeight: 48 }} />
                    <ActionButton variant="stop" label="Stop" icon="stop" onPress={stopTrip} style={{ flex: 1, minHeight: 48 }} />
                  </View>
                ) : (
                  <ActionButton variant="go" label="Start your trip" icon="play-arrow" onPress={() => { setPaused(false); setRecording(true); }} style={{ minHeight: 52 }} />
                )}
                <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start', paddingBottom: 4 }}>
                  <ActionButton label="Add stop" icon="add-location-alt" onPress={() => addStop()} style={{ flex: 1, minHeight: 48 }} />
                  {open ? (<>
                  <TileButton height={48} width={50} label="Timeline" icon="timeline" onPress={() => router.push({ pathname: '/trip/[id]', params: { id: active.id } })} />
                  <TileButton height={48} width={50} label="Invite" icon="person-add" onPress={() => router.push({ pathname: '/trip/[id]', params: { id: active.id, invite: '1' } })} />
                  <TileButton height={48} width={50} label="End" a11y="End trip and see recap" icon="flag" tone="danger" onPress={() => router.push({ pathname: '/trip/[id]', params: { id: active.id, end: '1' } })} />
                  </>) : null}
                </View>
              </View>
            </Panel>
          </Animated.View>
        </View>
      ) : null}

      {near && nearStop ? (
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.5)', paddingHorizontal: 20 }}>
          <Pressable accessibilityLabel="Close" onPress={() => setNear(null)} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
          <View style={{ width: '100%', maxWidth: 380 }}>
            <Panel>
              <View style={{ gap: 14, padding: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text accessibilityRole="header" style={{ color: c.ink, fontFamily: fonts.wordmark, fontSize: 22, lineHeight: 26 }}>Add to this pin or make a new one?</Text>
                    <Text numberOfLines={2} style={{ color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 15 }}>Right next to "{nearStop.title}".</Text>
                  </View>
                  <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setNear(null)} hitSlop={10} style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: c.chip }}>
                    <MaterialIcons name="close" size={20} color={c.ink} />
                  </Pressable>
                </View>
                <ActionButton label="Add to this pin" icon="add-photo-alternate" onPress={() => { const id = nearStop.id; setNear(null); openAdd(undefined, undefined, { stopId: id }); }} />
                <ActionButton label="Make a new pin" icon="add-location-alt" variant="glass" onPress={() => { const n = near; setNear(null); openAdd(n.lat, n.lng); }} />
              </View>
            </Panel>
          </View>
        </View>
      ) : null}
    </View>
  );
}

// A pin from another trip, or one dropped outside any trip: its name, note and photos.
function PinCard({ pin, bottom, onClose, onAdd }: { pin: Stop; bottom: number; onClose: () => void; onAdd: () => void }) {
  const c = useColors();
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    let current = true;
    setUrls([]);
    supabase.from('photos').select('path, kind').eq('stop_id', pin.id).eq('kind', 'photo').then(async ({ data }) => {
      const signed = await signedUrls((data ?? []).map((p) => p.path));
      if (current) setUrls(Object.values(signed));
    });
    return () => { current = false; };
  }, [pin.id]);
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 12, right: 12, bottom, alignItems: 'center' }}>
      <View style={{ width: '100%', maxWidth: 340 }}>
        <Panel>
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: `${categoryColor(pin.category)}33`, borderWidth: 1, borderColor: categoryColor(pin.category) }}>
                <MaterialIcons name={pin.status === 'planned' ? 'flag' : categoryIcon(pin.category)} size={20} color={categoryColor(pin.category)} />
              </View>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} accessibilityRole="header" style={{ color: c.ink, fontFamily: fonts.label, fontSize: 16 }}>{pin.title}</Text>
                <Text numberOfLines={2} style={{ color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 14 }}>{pin.note || (pin.trip_id ? 'From another trip' : 'Your own pin')}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Close pin" onPress={onClose} hitSlop={10} style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
                <MaterialIcons name="close" size={20} color={c.onSheetVariant} />
              </Pressable>
            </View>
            {urls.length ? (
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {urls.slice(0, 4).map((u) => <Image key={u} source={{ uri: u }} accessibilityLabel={`Photo at ${pin.title}`} style={{ width: 64, height: 64, borderRadius: 12, backgroundColor: '#000' }} />)}
              </View>
            ) : null}
            <ActionButton label="Add photos or a note" icon="add-a-photo" variant="glass" onPress={onAdd} style={{ minHeight: 46 }} />
          </View>
        </Panel>
      </View>
    </View>
  );
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';
import { useSession } from '../../auth';
import { TAB_BAR_HEIGHT } from '../../components/TabBar';
import { TripMap } from '../../components/TripMap';
import { ActionButton, Avatar, Panel, Stat, TileButton } from '../../components/ui';
import { PERSON_COLORS } from '../../geo';
import { categoryIcon } from '../../categories';
import { dayNumber, plural } from '../../format';
import { useTrips } from '../../store';
import { supabase } from '../../supabase';
import { fonts, useColors } from '../../theme';

export default function MapTab() {
  const c = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const session = useSession();
  const meId = session.status === 'signedIn' ? session.user.id : '';
  const { active, stops, selectedStopId, setSelectedStopId, members, tracks, recordPoint, refreshMembers } = useTrips();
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

  const mapStops = useMemo(() => stops.map(({ id, lat, lng, title, category }) => ({ id, lat, lng, title, category })), [stops]);
  const people = useMemo(() => {
    const travelers = members.filter((member) => member.user_id !== meId).map((member) => {
      const hue = Number.parseInt(member.user_id.slice(0, 8), 16) % (PERSON_COLORS.length - 1);
      return { id: member.user_id, name: member.name, avatar: member.avatar_url, me: false, color: PERSON_COLORS[hue + 1] };
    });
    if (!meId) return travelers;
    const self = ownProfile?.id === meId ? ownProfile : members.find((member) => member.user_id === meId);
    return [{ id: meId, name: self?.name || 'You', avatar: self?.avatar_url ?? null, me: true, color: c.pin }, ...travelers];
  }, [members, ownProfile, meId, c.pin]);
  const shown = stops.find((s) => s.id === selectedStopId) ?? stops[stops.length - 1];
  const bottomInset = TAB_BAR_HEIGHT + insets.bottom + (active ? cardHeight + 22 : 12);
  const controlsTop = insets.top + 70;
  const topInset = insets.top + 150;

  const addStop = (lat?: number, lng?: number) =>
    router.push({ pathname: '/add-stop', params: { tripId: active?.id, ...(lat !== undefined ? { lat: String(lat), lng: String(lng) } : {}) } });

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <TripMap
        stops={mapStops}
        selectedId={selectedStopId}
        onSelect={setSelectedStopId}
        onLongPress={active ? addStop : undefined}
        people={people}
        tracks={tracks}
        onRecord={active ? recordPoint : undefined}
        recording={recording && !paused}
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
          <View style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: active ? 16 : 12, paddingRight: 16, maxWidth: 300, borderRadius: 16, backgroundColor: c.panel, borderWidth: 1, borderColor: c.panelEdge, borderBottomWidth: 3, borderBottomColor: c.tonalLedge, boxShadow: '0 10px 24px rgba(0,0,0,0.4)' } as object}>
            {active ? null : <MaterialIcons name="add" size={24} color={c.accent} />}
            <Text numberOfLines={1} style={{ color: c.ink, fontFamily: fonts.wordmark, fontSize: 22, flexShrink: 1 }}>
              {active ? active.title : 'Start a trip'}
            </Text>
            {active ? <MaterialIcons name="keyboard-arrow-down" size={26} color={c.teal} /> : null}
          </View>
        </Pressable>
      </View>

      {active ? (
        <View
          pointerEvents="box-none"
          style={{ position: 'absolute', left: 12, right: 12, bottom: insets.bottom + TAB_BAR_HEIGHT + 16, alignItems: 'center' }}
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
                  <Stat value={stops.length} label={stops.length === 1 ? 'Stop' : 'Stops'} />
                  <Stat value={people.length} label={people.length === 1 ? 'Traveler' : 'Travelers'} />
                </View>
                {shown ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View style={{ width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: c.tealSoft, borderWidth: 1, borderColor: c.tealEdge }}>
                      <MaterialIcons name={categoryIcon(shown.category)} size={20} color={c.teal} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={{ color: c.ink, fontFamily: fonts.label, fontSize: 16 }}>
                        {shown.title}
                      </Text>
                      <Text numberOfLines={1} style={{ color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 14 }}>
                        {shown.note || 'Latest stop'}
                      </Text>
                    </View>
                  </View>
                ) : (
                  <View style={{ padding: 8, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.tonalEdge }}>
                    <Text style={{ color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 13, lineHeight: 17 }}>No stops yet. Add one, or press and hold the map.</Text>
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
                  </>) : null}
                </View>
              </View>
            </Panel>
          </Animated.View>
        </View>
      ) : null}
    </View>
  );
}

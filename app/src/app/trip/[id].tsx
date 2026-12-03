import { useCallback, useMemo, useState } from 'react';
import { useLeave } from '../../leave';
import { Image, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSession } from '../../auth';
import { Field, Snackbar } from '../../components/controls';
import { Glass } from '../../components/Glass';
import { Still } from '../../components/Still';
import { ActionButton, Avatar, Body, Chip, Eyebrow, Heading } from '../../components/ui';
import { categories, categoryColor, categoryIcon } from '../../categories';
import { endTrip } from '../../recap';
import { dateOf, dayOf, plural, range, timeOf } from '../../format';
import { signedUrls } from '../../media';
import { tripLink } from '../../tripLinks';
import { Video } from '../../components/Video';
import { supabase } from '../../supabase';
import { useTrips } from '../../store';
import type { Photo, Stop, Trip } from '../../database.types';
import { fonts, useColors } from '../../theme';

type Member = { user_id: string; role: string; profiles: { name: string; handle: string; avatar_url: string | null } | null };

export default function TripDetail() {
  const c = useColors();
  const router = useRouter();
  const leave = useLeave();
  const insets = useSafeAreaInsets();
  const { id, invite: openInvite } = useLocalSearchParams<{ id: string; invite?: string; plan?: string; end?: string }>();
  const session = useSession();
  const me = session.status === 'signedIn' ? session.user.id : '';
  const { setActiveId, reload, tickOff } = useTrips();
  const [ending, setEnding] = useState(false);

  const [trip, setTrip] = useState<Trip | null>(null);
  const [stops, setStops] = useState<Stop[]>([]);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [missing, setMissing] = useState(false);
  const [invite, setInvite] = useState(openInvite === '1');
  const [handle, setHandle] = useState('');
  const [busy, setBusy] = useState(false);
  const [snack, setSnack] = useState<string | null>(null);

  const tell = (m: string) => {
    setSnack(m);
    setTimeout(() => setSnack(null), 4000);
  };

  const load = useCallback(async () => {
    const [t, s, p, m] = await Promise.all([
      supabase.from('trips').select('*').eq('id', id).maybeSingle(),
      supabase.from('stops').select('*').eq('trip_id', id).order('taken_at'),
      supabase.from('photos').select('*').eq('trip_id', id),
      supabase.from('trip_members').select('user_id, role, profiles(name, handle, avatar_url)').eq('trip_id', id),
    ]);
    if (!t.data) return setMissing(true);
    setTrip(t.data);
    setStops(s.data ?? []);
    setPhotos(p.data ?? []);
    setMembers((m.data ?? []) as unknown as Member[]);
    setUrls(await signedUrls((p.data ?? []).map((x) => x.path)));
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const owner = members.find((m) => m.user_id === me)?.role === 'owner';
  const nameOf = (uid: string) => members.find((m) => m.user_id === uid)?.profiles?.name || 'Traveler';

  const days = useMemo(() => {
    if (!trip) return [];
    const byDay = new Map<number, Stop[]>();
    stops.filter((s) => s.status !== 'planned').forEach((s) => {
      const d = dayOf(trip.start_date, s.taken_at);
      byDay.set(d, [...(byDay.get(d) ?? []), s]);
    });
    return [...byDay.entries()].sort((a, b) => a[0] - b[0]);
  }, [trip, stops]);

  const copy = async (text: string, done: string) => {
    await Clipboard.setStringAsync(text);
    tell(done);
  };

  const addMember = async () => {
    if (!trip || !handle.trim()) return tell('Type the username first.');
    setBusy(true);
    const { error } = await supabase.rpc('add_member_by_handle', { trip: trip.id, member_handle: handle.trim() });
    setBusy(false);
    if (error) return tell(error.message);
    setHandle('');
    tell('Added to the trip.');
    load();
  };

  if (missing) {
    return (
      <View style={{ flex: 1, backgroundColor: c.page, padding: 24, paddingTop: insets.top + 24, gap: 16 }}>
        <Heading>Trip not found</Heading>
        <Body dim>You may not be on this trip. Ask the owner for an invite link.</Body>
        <ActionButton label="Back" icon="arrow-back" variant="glass" onPress={() => leave()} style={{ alignSelf: 'flex-start' }} />
      </View>
    );
  }
  if (!trip) return <View style={{ flex: 1, backgroundColor: c.page }} />;

  const wishes = stops.filter((x) => x.status === 'planned');
  const visitedCount = stops.filter((x) => x.status !== 'planned').length;
  const plannedTotal = stops.filter((x) => x.status === 'planned' || x.was_planned).length;
  const tags = trip.tags ?? [];
  const setTags = async (next: string[]) => {
    setTrip({ ...trip, tags: next });
    await supabase.from('trips').update({ tags: next }).eq('id', trip.id);
    void reload();
  };
  const setPrivacy = async (privacy: string) => {
    setTrip({ ...trip, privacy: privacy as Trip['privacy'] });
    await supabase.from('trips').update({ privacy }).eq('id', trip.id);
  };
  const finish = async () => {
    setEnding(true);
    try {
      await endTrip(trip.id);
      await reload();
      router.replace({ pathname: '/recap/[id]', params: { id: trip.id } });
    } catch {
      tell('Could not end the trip. Try again.');
      setEnding(false);
    }
  };
  const removeWish = async (sid: string) => {
    await supabase.from('stops').delete().eq('id', sid);
    load();
    void reload();
  };
  const inviteLink = tripLink('join', trip.invite_token);
  const storyLink = tripLink('s', trip.share_token);

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <Still index={3} />
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 60, paddingHorizontal: 16, gap: 16, width: '100%', maxWidth: 560, alignSelf: 'center' }}
      >
        <ActionButton label="Back" icon="arrow-back" variant="glass" small onPress={() => leave()} style={{ alignSelf: 'flex-start' }} />

        <View style={{ gap: 4 }}>
          <Heading size={38}>{trip.title}</Heading>
          {trip.subtitle ? <Body>{trip.subtitle}</Body> : null}
          <Body dim>
            {range(trip.start_date, trip.end_date)} · {plural(visitedCount, 'stop')}
          </Body>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {members.map((m) => (
            <Avatar key={m.user_id} name={m.profiles?.name || 'Traveler'} size={36} url={m.profiles?.avatar_url} />
          ))}
          <Body dim style={{ flexShrink: 1 }}>
            {members.map((m) => m.profiles?.name || 'Traveler').join(', ')}
          </Body>
        </View>

        <ActionButton label="Add stop" icon="add-location-alt" onPress={() => router.push({ pathname: '/add-stop', params: { tripId: trip.id } })} />
        <Glass pad={16}>
          <View style={{ gap: 12 }}>
            <Eyebrow>Trip type</Eyebrow>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {categories.filter((k) => k.key !== 'place').map((k) => (
                <Chip key={k.key} label={k.label} icon={k.icon} color={k.color} on={tags.includes(k.key)} onPress={() => setTags(tags.includes(k.key) ? tags.filter((x) => x !== k.key) : [...tags, k.key])} />
              ))}
            </View>
            {owner ? (
              <>
                <Eyebrow>Who can see this trip</Eyebrow>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {([['public', 'Public', 'public'], ['friends', 'Friends only', 'group'], ['private', 'Private', 'lock']] as const).map(([k, label, icon]) => (
                    <Chip key={k} label={label} icon={icon} on={(trip.privacy ?? 'friends') === k} onPress={() => setPrivacy(k)} />
                  ))}
                </View>
              </>
            ) : null}
          </View>
        </Glass>

        <Glass pad={16}>
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Eyebrow>Want to go</Eyebrow>
              <View style={{ flex: 1 }} />
              {plannedTotal > 0 ? <Text style={{ color: c.onSheetVariant, fontFamily: fonts.label, fontSize: 13 }}>{plannedTotal - wishes.length} of {plannedTotal} ticked off</Text> : null}
            </View>
            {wishes.length === 0 ? <Body dim>Found places you want to hit? Drop them here before the trip. They show on the map, and you tick each one off when you get there.</Body> : null}
            {wishes.map((w) => (
              <View key={w.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderStyle: 'dashed', borderColor: categoryColor(w.category) }}>
                  <MaterialIcons name={categoryIcon(w.category)} size={18} color={categoryColor(w.category)} />
                </View>
                <Text numberOfLines={2} style={{ flex: 1, color: c.ink, fontFamily: fonts.label, fontSize: 16 }}>{w.title}</Text>
                <ActionButton label="Tick off" icon="check" small onPress={() => { void tickOff(w.id).then(load); }} />
                <ActionButton label="Remove" icon="close" small variant="glass" onPress={() => removeWish(w.id)} />
              </View>
            ))}
            <ActionButton label="Add a place I want to go" icon="flag" variant="glass" onPress={() => router.push({ pathname: '/add-stop', params: { tripId: trip.id, planned: '1' } })} />
          </View>
        </Glass>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          <ActionButton
            label="Show on map"
            icon="map"
            variant="glass"
            small
            onPress={() => {
              setActiveId(trip.id);
              router.navigate('/map');
            }}
          />
          <ActionButton label="Invite" icon="person-add" variant="glass" small onPress={() => setInvite((v) => !v)} />
          <ActionButton label="Share story" icon="share" variant="glass" small onPress={() => copy(storyLink, 'Story link copied. Anyone with it can read the trip.')} />
          {trip.recap ? <ActionButton label="Replay recap" icon="auto-awesome" small onPress={() => router.push({ pathname: '/recap/[id]', params: { id: trip.id } })} /> : null}
          {owner && trip.status === 'active' ? <ActionButton label="End trip" icon="flag" small variant="stop" busy={ending} onPress={finish} /> : null}
        </View>

        {invite ? (
          <Glass pad={18}>
            <View style={{ gap: 12 }}>
              <Text style={{ color: c.ink, fontFamily: fonts.title, fontSize: 22 }}>Invite travelers</Text>
              <Body dim>Anyone with this link can join after they sign in.</Body>
              <Text selectable numberOfLines={1} style={{ color: c.link, fontFamily: fonts.body, fontSize: 14 }}>
                {inviteLink}
              </Text>
              <ActionButton label="Copy invite link" icon="content-copy" variant="glass" small onPress={() => copy(inviteLink, 'Invite link copied.')} style={{ alignSelf: 'flex-start' }} />
              {owner ? (
                <>
                  <Field label="Username" value={handle} onChangeText={setHandle} autoCapitalize="none" autoCorrect={false} onSubmitEditing={addMember} />
                  <ActionButton label="Invite by username" icon="person-add" busy={busy} small onPress={addMember} style={{ alignSelf: 'flex-start' }} />
                </>
              ) : null}
            </View>
          </Glass>
        ) : null}

        {days.length === 0 ? (
          <Glass pad={18}>
            <Body dim>No stops yet. Add the first one and it appears here and on the map.</Body>
          </Glass>
        ) : null}

        {days.map(([day, list]) => (
          <View key={day} style={{ gap: 8 }}>
            <Text accessibilityRole="header" style={{ color: c.ink, fontFamily: fonts.wordmark, fontSize: 24, marginTop: 6 }}>
              Day {day} <Text style={{ color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 16 }}>{dateOf(list[0].taken_at)}</Text>
            </Text>
            <Glass pad={18}>
              <View style={{ gap: 18 }}>
                {list.map((s) => (
                  <View key={s.id} style={{ flexDirection: 'row', gap: 12 }}>
                    <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: c.tealSoft, borderWidth: 1, borderColor: c.tealEdge }}>
                      <MaterialIcons name={categoryIcon(s.category)} size={20} color={c.link} />
                    </View>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={{ color: c.ink, fontFamily: fonts.title, fontSize: 20 }}>{s.title}</Text>
                      <Text style={{ color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 14 }}>
                        {timeOf(s.taken_at)}
                        {members.length > 1 ? ` · ${nameOf(s.author_id)}` : ''}
                      </Text>
                      {s.note ? <Body>{s.note}</Body> : null}
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                        {photos
                          .filter((p) => p.stop_id === s.id && urls[p.path])
                          .map((p) => (
                            p.kind === 'video' ? (
                              <Video key={p.id} uri={urls[p.path]} label={`Video from ${s.title}`} />
                            ) : (
                              <Image key={p.id} source={{ uri: urls[p.path] }} accessibilityLabel={`Photo from ${s.title}`} style={{ width: 96, height: 96, borderRadius: 12 }} />
                            )
                          ))}
                      </ScrollView>
                    </View>
                  </View>
                ))}
              </View>
            </Glass>
          </View>
        ))}
      </ScrollView>
      <Snackbar message={snack} onClose={() => setSnack(null)} />
    </View>
  );
}

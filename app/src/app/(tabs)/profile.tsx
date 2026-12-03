import { useCallback, useRef, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSession } from '../../auth';
import { Badges } from '../../components/Badges';
import { CharacterPicker } from '../../components/CharacterPicker';
import { Glass } from '../../components/Glass';
import { ProfilePeople } from '../../components/ProfilePeople';
import { TAB_BAR_HEIGHT } from '../../components/TabBar';
import { WorldMap } from '../../components/WorldMap';
import { ActionButton, Avatar, Body, Chip, Eyebrow, Heading, TextArea } from '../../components/ui';
import { categories, tagsOf } from '../../categories';
import { uploadAvatar } from '../../avatars';
import { distance, plural, range } from '../../format';
import { useLifetime } from '../../lifetime';
import { Corners, PaletteKey, updateSettings, useSettings } from '../../settings';
import { supabase } from '../../supabase';
import { useTrips } from '../../store';
import { PALETTES, fonts, useColors, useShape } from '../../theme';

const half = { flexGrow: 1, flexBasis: '45%' } as const;
const row = { flexDirection: 'row', flexWrap: 'wrap', gap: 10 } as const;
const username = /^[a-z0-9_]{3,24}$/;

type Me = { name: string; handle: string; avatar_url: string | null; bio: string; next_destination: string; favorite_trip_id: string | null };
const SECTIONS = [
  ['top', 'Overview', 'person'],
  ['map', 'Map', 'public'],
  ['badges', 'Badges', 'military-tech'],
  ['look', 'Look', 'palette'],
  ['people', 'Friends', 'group'],
] as const;

export default function ProfileTab() {
  const c = useColors();
  const shape = useShape();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const settings = useSettings();
  const session = useSession();
  const { trips, refreshMembers, reload } = useTrips();
  const life = useLifetime();
  const userId = session.status === 'signedIn' ? session.user.id : null;
  const [profile, setProfile] = useState<Me | null>(null);
  const [editing, setEditing] = useState(false);
  const [picking, setPicking] = useState(false);
  const [choosingFavorite, setChoosingFavorite] = useState(false);
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [bio, setBio] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const scroller = useRef<{ scrollTo: (o: { y: number; animated: boolean }) => void } | null>(null);
  const ys = useRef<Record<string, number>>({});

  useFocusEffect(useCallback(() => {
    if (!userId) return;
    let current = true;
    life.reload();
    supabase.from('profiles').select('name, handle, avatar_url, bio, next_destination, favorite_trip_id').eq('id', userId).single().then(({ data, error }) => {
      if (!current) return;
      if (error) setNotice('Could not load your profile. Reopen this tab to try again.');
      else setProfile(data as Me);
    });
    return () => { current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]));

  const saveIdentity = async () => {
    if (!userId || !profile || busy) return;
    const updatedHandle = handle.trim().replace(/^@/, '').toLowerCase();
    if (!name.trim()) return setNotice('Enter a display name.');
    if (handle !== profile.handle && !username.test(updatedHandle)) {
      return setNotice('Use 3–24 letters, numbers, or underscores for your username.');
    }
    setBusy('identity');
    setNotice('');
    try {
      const { data, error } = await supabase.from('profiles')
        .update({ name: name.trim(), bio: bio.trim().slice(0, 160), next_destination: next.trim().slice(0, 60), ...(handle !== profile.handle ? { handle: updatedHandle } : {}) })
        .eq('id', userId).select('name, handle, avatar_url, bio, next_destination, favorite_trip_id').single();
      if (error) throw error;
      setProfile(data as Me);
      setEditing(false);
      setNotice('Profile saved.');
      void refreshMembers();
    } catch (error) {
      const taken = typeof error === 'object' && error !== null && 'code' in error && error.code === '23505';
      setNotice(taken ? 'That username is taken.' : 'Could not save your profile. Try again.');
    } finally {
      setBusy('');
    }
  };

  const saveFavorite = async (tripId: string | null) => {
    if (!userId || !profile) return;
    setProfile({ ...profile, favorite_trip_id: tripId });
    setChoosingFavorite(false);
    await supabase.from('profiles').update({ favorite_trip_id: tripId }).eq('id', userId);
  };

  const saveCharacter = async (avatar: string) => {
    if (!userId || !profile || busy) return;
    setBusy('photo');
    setNotice('');
    try {
      const { error } = await supabase.from('profiles').update({ avatar_url: avatar }).eq('id', userId);
      if (error) throw error;
      setProfile({ ...profile, avatar_url: avatar });
      setPicking(false);
      setNotice('Your character is saved. It now appears on the map.');
      void refreshMembers();
    } catch {
      setNotice('Could not save your character. Try again.');
    } finally {
      setBusy('');
    }
  };

  const changePhoto = async (remove: boolean) => {
    if (!userId || !profile || busy) return;
    setBusy('photo');
    setNotice('');
    try {
      let url: string | null = null;
      if (remove) {
        const { error } = await supabase.from('profiles').update({ avatar_url: null }).eq('id', userId);
        if (error) throw error;
      } else {
        const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
        if (result.canceled) return;
        const asset = result.assets[0];
        url = await uploadAvatar(userId, asset.uri, asset.mimeType);
      }
      setProfile({ ...profile, avatar_url: url });
      setNotice(remove ? 'Your initials are now shown on the map.' : 'Profile photo updated.');
      void refreshMembers();
    } catch {
      setNotice('Could not update your photo. Try again.');
    } finally {
      setBusy('');
    }
  };

  const favorite = trips.find((t) => t.id === profile?.favorite_trip_id) ?? null;
  const jump = (key: string) => scroller.current?.scrollTo({ y: Math.max(0, (ys.current[key] ?? 0) - insets.top - 70), animated: true });
  const anchor = (key: string) => ({ onLayout: (e: { nativeEvent: { layout: { y: number } } }) => { ys.current[key] = e.nativeEvent.layout.y; } });

  const stat = (value: string | number, label: string, icon: React.ComponentProps<typeof MaterialIcons>['name'], tone: string, hint?: string) => (
    <View key={label} style={{ flexBasis: '47%', flexGrow: 1, padding: 14, gap: 2, borderRadius: shape.card - 6, backgroundColor: c.chip, borderWidth: 1, borderColor: c.glassEdge }}>
      <MaterialIcons name={icon} size={20} color={tone} />
      <Text style={{ color: c.ink, fontFamily: fonts.wordmark, fontSize: 32, letterSpacing: -1 }}>{life.loading ? '–' : value}</Text>
      <Text style={{ color: c.onSheetVariant, fontFamily: fonts.label, fontSize: 12, letterSpacing: 0.8, textTransform: 'uppercase' }}>{label}</Text>
      {hint ? <Text style={{ color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 12 }}>{hint}</Text> : null}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.plain }}>
      <ScrollView
        ref={scroller as never}
        keyboardShouldPersistTaps="handled"
        stickyHeaderIndices={[0]}
        contentContainerStyle={{ paddingBottom: insets.bottom + TAB_BAR_HEIGHT + 40, width: '100%', maxWidth: 600, alignSelf: 'center' }}
      >
        {/* Section nav: sticks to the top so any part of the profile is one tap away. */}
        <View style={{ paddingTop: insets.top + 10, paddingBottom: 10, paddingHorizontal: 16, backgroundColor: c.plain }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {SECTIONS.map(([key, label, icon]) => (
              <Pressable key={key} accessibilityRole="button" accessibilityLabel={`Jump to ${label}`} onPress={() => jump(key)} style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: shape.chip, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.tonal, borderWidth: 1, borderColor: c.tonalEdge }}>
                <MaterialIcons name={icon} size={18} color={c.link} />
                <Text style={{ color: c.ink, fontFamily: fonts.label, fontSize: 14 }}>{label}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        <View style={{ paddingHorizontal: 16, gap: 28 }}>
          {/* Overview */}
          <View {...anchor('top')} style={{ gap: 16 }}>
            {profile ? (
              <Glass pad={20}>
                <View style={{ gap: 14 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                    <Avatar name={profile.name || 'Traveler'} size={76} url={profile.avatar_url} ring={c.accent} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Heading size={30}>{profile.name || 'Traveler'}</Heading>
                      <Body dim>@{profile.handle}</Body>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Edit profile"
                      onPress={() => { setName(profile.name); setHandle(profile.handle); setBio(profile.bio ?? ''); setNext(profile.next_destination ?? ''); setNotice(''); setEditing((v) => !v); }}
                      style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.chip }}
                    >
                      <MaterialIcons name={editing ? 'close' : 'edit'} size={20} color={c.ink} />
                    </Pressable>
                  </View>
                  {profile.bio ? <Body>{profile.bio}</Body> : !editing ? <Body dim>Add a short bio so friends know who you are.</Body> : null}
                  {profile.next_destination ? (
                    <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, backgroundColor: c.chipOn, borderWidth: 1, borderColor: c.chipEdge }}>
                      <MaterialIcons name="flight-takeoff" size={16} color={c.link} />
                      <Text style={{ color: c.ink, fontFamily: fonts.label, fontSize: 14 }}>Next: {profile.next_destination}</Text>
                    </View>
                  ) : null}
                  {editing ? (
                    <View style={{ gap: 10 }}>
                      <TextArea label="Display name" value={name} onChangeText={setName} multiline={false} maxLength={50} autoCapitalize="words" style={{ color: c.ink, minHeight: 34, fontSize: 17 }} />
                      <TextArea label="Username" value={handle} onChangeText={setHandle} multiline={false} maxLength={25} autoCapitalize="none" autoCorrect={false} style={{ color: c.ink, minHeight: 34, fontSize: 17 }} />
                      <TextArea label={`Short bio (${bio.length}/160)`} value={bio} onChangeText={setBio} maxLength={160} style={{ color: c.ink, minHeight: 54, fontSize: 17 }} />
                      <TextArea label="Next destination" value={next} onChangeText={setNext} multiline={false} maxLength={60} placeholder="Lisbon, a road trip, anywhere" style={{ color: c.ink, minHeight: 34, fontSize: 17 }} />
                      <View style={row}>
                        <ActionButton label="Save profile" busy={busy === 'identity'} disabled={!!busy} onPress={() => void saveIdentity()} />
                        <ActionButton label="Cancel" variant="glass" disabled={!!busy} onPress={() => { setEditing(false); setNotice(''); }} />
                      </View>
                    </View>
                  ) : null}
                </View>
              </Glass>
            ) : !notice && <Body dim>Loading your profile…</Body>}
            {notice ? <View accessibilityLiveRegion="polite"><Body>{notice}</Body></View> : null}

            {/* Favorite trip, pinned to the top. */}
            <Glass pad={16}>
              <View style={{ gap: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Eyebrow>Favorite trip</Eyebrow>
                  <View style={{ flex: 1 }} />
                  <Pressable accessibilityRole="button" onPress={() => setChoosingFavorite((v) => !v)}>
                    <Text style={{ color: c.link, fontFamily: fonts.label, fontSize: 14 }}>{favorite ? 'Change' : 'Choose'}</Text>
                  </Pressable>
                </View>
                {favorite ? (
                  <View style={{ gap: 6 }}>
                    <Pressable accessibilityRole="button" accessibilityLabel={`Open ${favorite.title}`} onPress={() => router.push({ pathname: '/trip/[id]', params: { id: favorite.id } })} style={{ gap: 6 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <MaterialIcons name="star" size={22} color="#F2C230" />
                      <Text numberOfLines={1} style={{ flex: 1, color: c.ink, fontFamily: fonts.wordmark, fontSize: 24, letterSpacing: -0.5 }}>{favorite.title}</Text>
                    </View>
                    <Body dim>{range(favorite.start_date, favorite.end_date)} · {plural(favorite.stop_count, 'stop')}</Body>
                    </Pressable>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {tagsOf(favorite).map((k) => {
                        const t = categories.find((x) => x.key === k)!;
                        return <View key={k} style={{ paddingVertical: 3, paddingHorizontal: 9, borderRadius: 999, backgroundColor: `${t.color}26`, borderWidth: 1, borderColor: `${t.color}99` }}><Text style={{ color: c.ink, fontFamily: fonts.label, fontSize: 12 }}>{t.label}</Text></View>;
                      })}
                    </View>
                    {favorite.recap ? <ActionButton label="Replay recap" icon="auto-awesome" small style={{ alignSelf: 'flex-start' }} onPress={() => router.push({ pathname: '/recap/[id]', params: { id: favorite.id } })} /> : null}
                  </View>
                ) : (
                  <Body dim>Pick the trip you are proudest of. It sits right here for friends and for you.</Body>
                )}
                {choosingFavorite ? (
                  <View style={{ gap: 6 }}>
                    {trips.length === 0 ? <Body dim>No trips yet.</Body> : null}
                    {trips.map((t) => (
                      <Pressable key={t.id} accessibilityRole="button" onPress={() => void saveFavorite(t.id)} style={{ padding: 10, borderRadius: 12, backgroundColor: t.id === favorite?.id ? c.chipOn : c.chip }}>
                        <Text style={{ color: c.ink, fontFamily: fonts.label, fontSize: 15 }}>{t.title}</Text>
                      </Pressable>
                    ))}
                    {favorite ? <ActionButton label="Remove favorite" variant="glass" small onPress={() => void saveFavorite(null)} style={{ alignSelf: 'flex-start' }} /> : null}
                  </View>
                ) : null}
              </View>
            </Glass>

            {/* Lifetime stats across every trip. */}
            <View style={{ gap: 10 }}>
              <Eyebrow>Lifetime</Eyebrow>
              <View style={row}>
                {stat(Number(distance(life.km).value).toLocaleString(), `${distance(life.km).unit} traveled`, 'route', c.accent)}
                {stat(life.countries.length, 'Countries', 'public', c.teal)}
                {stat(life.cities.length + (life.citiesPending ? '+' : ''), 'Cities', 'location-city', '#4C9BFF', life.citiesPending ? 'Still looking up names' : undefined)}
                {stat(life.pins, 'Pins', 'place', '#F2C230', plural(life.trips, 'trip'))}
              </View>
            </View>
          </View>

          <View {...anchor('map')} style={{ gap: 12 }}>
            <Eyebrow>Where you have been</Eyebrow>
            <WorldMap visited={life.countries} points={life.points} />
          </View>

          <View {...anchor('badges')} style={{ gap: 12 }}>
            <Eyebrow>Badges</Eyebrow>
            <Badges byType={life.byType} />
          </View>

          <View {...anchor('look')} style={{ gap: 12 }}>
            <Eyebrow>Make it yours</Eyebrow>
            <Glass pad={18}>
              <View style={{ gap: 18 }}>
                <View style={{ gap: 8 }}>
                  <Text style={{ color: c.ink, fontFamily: fonts.title, fontSize: 18 }}>Theme</Text>
                  <View style={row}>
                    <Chip label="Light" icon="light-mode" on={settings.appearance === 'light'} onPress={() => updateSettings({ appearance: 'light' })} />
                    <Chip label="Dark" icon="dark-mode" on={settings.appearance === 'dark'} onPress={() => updateSettings({ appearance: 'dark' })} />
                  </View>
                </View>
                <View style={{ gap: 8 }}>
                  <Text style={{ color: c.ink, fontFamily: fonts.title, fontSize: 18 }}>Accent color</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                    {(Object.keys(PALETTES) as PaletteKey[]).map((k) => {
                      const on = settings.palette === k;
                      return (
                        <Pressable key={k} accessibilityRole="button" accessibilityLabel={`${PALETTES[k].label} accent`} accessibilityState={{ selected: on }} onPress={() => updateSettings({ palette: k })} style={{ alignItems: 'center', gap: 6 }}>
                          <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: PALETTES[k].accent, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: on ? c.ink : 'transparent' }}>
                            {on ? <MaterialIcons name="check" size={24} color={PALETTES[k].on} /> : null}
                          </View>
                          <Text style={{ color: on ? c.ink : c.onSheetVariant, fontFamily: fonts.label, fontSize: 12 }}>{PALETTES[k].label}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
                <View style={{ gap: 8 }}>
                  <Text style={{ color: c.ink, fontFamily: fonts.title, fontSize: 18 }}>Corners</Text>
                  <View style={row}>
                    {([['round', 'Round', 'circle'], ['soft', 'Soft', 'crop-square'], ['sharp', 'Sharp', 'square']] as [Corners, string, React.ComponentProps<typeof MaterialIcons>['name']][]).map(([k, label, icon]) => (
                      <Chip key={k} label={label} icon={icon} on={settings.corners === k} onPress={() => updateSettings({ corners: k })} />
                    ))}
                  </View>
                </View>
                {profile ? (
                  <View style={{ gap: 8 }}>
                    <Text style={{ color: c.ink, fontFamily: fonts.title, fontSize: 18 }}>Profile picture and avatar</Text>
                    <View style={row}>
                      <ActionButton label={profile.avatar_url ? 'Change photo' : 'Add a photo'} icon="photo-camera" variant="glass" busy={busy === 'photo'} small style={half} disabled={!!busy} onPress={() => void changePhoto(false)} />
                      <ActionButton label="3D character" icon="pets" variant="glass" small style={half} disabled={!!busy} onPress={() => { setEditing(false); setPicking(true); setNotice(''); }} />
                      {profile.avatar_url ? <ActionButton label="Use initials" icon="abc" variant="glass" small style={half} disabled={!!busy} onPress={() => void changePhoto(true)} /> : null}
                    </View>
                    {picking ? <CharacterPicker current={profile.avatar_url} busy={busy === 'photo'} onSave={(avatar) => void saveCharacter(avatar)} onCancel={() => setPicking(false)} /> : null}
                  </View>
                ) : null}
              </View>
            </Glass>
          </View>

          <View {...anchor('people')}>{userId ? <ProfilePeople key={userId} /> : null}</View>
        </View>
      </ScrollView>
    </View>
  );
}

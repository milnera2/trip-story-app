import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, Share, Switch, Text, View } from 'react-native';
import * as Location from 'expo-location';
import { useFocusEffect, useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { signOut, useSession } from '../../auth';
import { Field } from '../../components/controls';
import { Glass } from '../../components/Glass';
import { TAB_BAR_HEIGHT } from '../../components/TabBar';
import { ActionButton, Avatar, Body, Chip, Eyebrow, Heading, IconName } from '../../components/ui';
import { MapStyle, Privacy, TextSize, updateSettings, useSettings } from '../../settings';
import { supabase } from '../../supabase';
import { signedUrls } from '../../media';
import { useTrips } from '../../store';
import type { Person } from '../../database.types';
import { fonts, useColors, useShape } from '../../theme';

const SECTIONS = [
  ['account', 'Account', 'manage-accounts'],
  ['alerts', 'Alerts', 'notifications'],
  ['tracking', 'Tracking', 'my-location'],
  ['maps', 'Maps', 'map'],
  ['display', 'Display', 'contrast'],
  ['data', 'Data', 'storage'],
  ['safety', 'Safety', 'shield'],
  ['help', 'Help', 'help'],
] as const;

const FAQ = [
  ['How do I plan a trip before I leave?', 'Open the Trips tab, tap Plan on a trip, and add "want to go" places. They show on the map with a dashed outline. When you get there, tap I\'m here to tick them off.'],
  ['Why is my path not recorded?', 'Tap Start your trip on the map card and allow location in your browser. With Battery saver on, points are saved less often.'],
  ['Who can see my trips?', 'Each trip is Public, Friends only or Private. Private trips never show on your profile. Change it on the trip page, or set the default below.'],
  ['How do I see my recap again?', 'End a trip once. Its recap is saved, and the Recap button on the trip card replays it any time.'],
];

export default function SettingsTab() {
  const c = useColors();
  const shape = useShape();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const session = useSession();
  const user = session.status === 'signedIn' ? session.user : null;
  const s = useSettings();
  const { trips } = useTrips();
  const [name, setName] = useState('');
  const [note, setNote] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [newPass, setNewPass] = useState('');
  const [blocked, setBlocked] = useState<Person[]>([]);
  const [usage, setUsage] = useState<{ trip: string; title: string; bytes: number; count: number; paths: string[] }[] | null>(null);
  const [faq, setFaq] = useState<number | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const scroller = useRef<{ scrollTo: (o: { y: number; animated: boolean }) => void } | null>(null);
  const ys = useRef<Record<string, number>>({});
  const say = (k: string, v: string) => setNote((n) => ({ ...n, [k]: v }));

  useEffect(() => {
    if (!user) return;
    supabase.from('profiles').select('name').eq('id', user.id).single().then(({ data }) => setName(data?.name || user.email?.split('@')[0] || ''));
  }, [user]);

  const loadBlocked = useCallback(async () => {
    const { data } = await supabase.rpc('profile_people');
    setBlocked(((data ?? []) as Person[]).filter((p) => p.relationship === 'blocked'));
  }, []);
  const loadUsage = useCallback(async () => {
    const { data: rows } = await supabase.from('photos').select('path, trip_id');
    const byTrip = new Map<string, { paths: string[]; bytes: number }>();
    for (const r of rows ?? []) {
      const key = r.trip_id ?? 'pins';
      const e = byTrip.get(key) ?? { paths: [], bytes: 0 };
      e.paths.push(r.path);
      byTrip.set(key, e);
    }
    // File sizes come from the storage listing of each stop folder.
    for (const [tripId, e] of byTrip) {
      const dirs = [...new Set(e.paths.map((p) => p.split('/').slice(0, 2).join('/')))];
      for (const d of dirs) {
        const { data } = await supabase.storage.from('trip-photos').list(d, { limit: 100 });
        (data ?? []).forEach((f) => (e.bytes += (f.metadata as { size?: number } | null)?.size ?? 0));
      }
      byTrip.set(tripId, e);
    }
    setUsage([...byTrip.entries()].map(([trip, e]) => ({ trip, title: trip === 'pins' ? 'My own pins' : trips.find((t) => t.id === trip)?.title ?? 'Trip', bytes: e.bytes, count: e.paths.length, paths: e.paths })).sort((a, b) => b.bytes - a.bytes));
  }, [trips]);
  useFocusEffect(useCallback(() => { void loadBlocked(); void loadUsage(); }, [loadBlocked, loadUsage]));

  const jump = (key: string) => scroller.current?.scrollTo({ y: Math.max(0, (ys.current[key] ?? 0) - insets.top - 70), animated: true });
  const anchor = (key: string) => ({ onLayout: (e: { nativeEvent: { layout: { y: number } } }) => { ys.current[key] = e.nativeEvent.layout.y; } });
  const mb = (b: number) => (b > 1_000_000 ? `${(b / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1000))} KB`);

  const toggle = (label: string, hint: string, icon: IconName, on: boolean, onChange: (v: boolean) => void) => (
    <View key={label} style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 12, paddingVertical: 6 }}>
      <MaterialIcons name={icon} size={24} color={c.link} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.ink, fontFamily: fonts.label, fontSize: 16 }}>{label}</Text>
        <Body dim style={{ fontSize: 13, lineHeight: 18 }}>{hint}</Body>
      </View>
      <Switch accessibilityLabel={label} value={on} onValueChange={onChange} trackColor={{ false: c.track, true: c.accent }} thumbColor={c.mode === 'dark' && !on ? '#C9D1D6' : '#fff'} />
    </View>
  );

  const group = (children: React.ReactNode, key?: string) => <Glass pad={6}>{children}</Glass>;

  const askNotify = async (key: 'notifyInvites' | 'notifySharedPins' | 'notifyRecap', on: boolean) => {
    updateSettings({ [key]: on });
    if (on && Platform.OS === 'web' && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      const r = await Notification.requestPermission();
      say('alerts', r === 'granted' ? 'Browser alerts are on.' : 'Alerts are saved, but your browser blocked notifications. Allow them in the address bar to receive them.');
    }
  };

  const savePassword = async () => {
    if (newPass.length < 8) return say('account', 'Use 8 characters or more.');
    setBusy('pass');
    const { error } = await supabase.auth.updateUser({ password: newPass });
    setBusy('');
    setNewPass('');
    say('account', error ? error.message : 'Password changed.');
  };

  const saveName = async () => {
    if (!user || !name.trim()) return;
    setBusy('name');
    const { error } = await supabase.from('profiles').update({ name: name.trim() }).eq('id', user.id);
    setBusy('');
    say('account', error ? error.message : 'Name saved.');
  };

  // Offline maps: warm the tile cache around where you are, at a few zoom levels.
  const saveArea = async () => {
    setBusy('offline');
    say('maps', 'Finding you…');
    const perm = await Location.requestForegroundPermissionsAsync().catch(() => null);
    const pos = perm?.granted ? await Location.getCurrentPositionAsync({}).catch(() => null) : null;
    if (!pos) {
      setBusy('');
      return say('maps', perm?.granted ? 'Could not find your location. Try again outside.' : 'Location is off for WayStory, so there is no area to save.');
    }
    try {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      const meta = (await (await fetch('https://tiles.openfreemap.org/planet')).json()) as { tiles: string[] };
      const cache = typeof caches !== 'undefined' ? await caches.open('waystory-offline') : null;
      let n = 0;
      for (const z of [8, 10, 12, 14]) {
        const x0 = Math.floor(((lng + 180) / 360) * 2 ** z);
        const y0 = Math.floor(((1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** z);
        for (let dx = -1; dx <= 1; dx++) {
          for (let dy = -1; dy <= 1; dy++) {
            const url = meta.tiles[0].replace('{z}', String(z)).replace('{x}', String(x0 + dx)).replace('{y}', String(y0 + dy));
            const res = await fetch(url);
            if (res.ok && cache) await cache.put(url, res.clone());
            n++;
          }
        }
      }
      updateSettings({ offlineAreas: [...s.offlineAreas, { id: String(Date.now()), name: `Area ${s.offlineAreas.length + 1} (${lat.toFixed(2)}, ${lng.toFixed(2)})`, lat, lng, tiles: n, at: new Date().toISOString() }] });
      say('maps', 'Saved the map around you.');
    } catch {
      say('maps', 'Could not save the area. Check your connection and try again.');
    }
    setBusy('');
  };

  const download = (filename: string, text: string, type = 'application/json') => {
    // Phones hand the file's text to the share sheet (save to Files, mail, Drive…).
    if (Platform.OS !== 'web') return void Share.share({ title: filename, message: text }).catch(() => {});
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportTrips = async () => {
    setBusy('export');
    const [t, st, ph] = await Promise.all([supabase.from('trips').select('id, title, subtitle, start_date, end_date, status, tags, privacy, recap'), supabase.from('stops').select('*'), supabase.from('photos').select('*')]);
    download('waystory-trips.json', JSON.stringify({ exportedAt: new Date().toISOString(), trips: t.data ?? [], stops: st.data ?? [], photos: ph.data ?? [] }, null, 2));
    setBusy('');
    say('data', `Exported ${t.data?.length ?? 0} trips, ${st.data?.length ?? 0} stops.`);
  };
  const exportPhotos = async () => {
    setBusy('photos');
    const { data } = await supabase.from('photos').select('path');
    const paths = (data ?? []).map((p) => p.path).slice(0, 25);
    const urls = await signedUrls(paths);
    // Phones share the download links; each opens the original file.
    if (Platform.OS !== 'web') {
      setBusy('');
      const links = paths.map((p) => urls[p]).filter(Boolean);
      if (!links.length) return say('data', 'No photos or videos to export.');
      await Share.share({ title: 'WayStory photos', message: links.join('\n') }).catch(() => {});
      return say('data', `Shared links to ${links.length} files.`);
    }
    for (const p of paths) {
      if (!urls[p]) continue;
      const blob = await (await fetch(urls[p])).blob();
      const href = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = href;
      a.download = p.split('/').pop() ?? 'photo';
      a.click();
      URL.revokeObjectURL(href);
      await new Promise((r) => setTimeout(r, 250));
    }
    setBusy('');
    say('data', paths.length ? `Downloaded ${paths.length} files.` : 'No photos or videos to export.');
  };

  const deleteMedia = async (trip: string, paths: string[]) => {
    setBusy(`del${trip}`);
    await supabase.storage.from('trip-photos').remove(paths);
    const rows = supabase.from('photos').delete();
    await (trip === 'pins' ? rows.is('trip_id', null) : rows.eq('trip_id', trip));
    await loadUsage();
    setBusy('');
  };

  const unblock = async (p: Person) => {
    await supabase.rpc('change_profile_relationship', { person_id: p.id, action: 'unblock' });
    void loadBlocked();
  };

  const msg = (k: string) => (note[k] ? <Body dim style={{ fontSize: 14, paddingHorizontal: 12, paddingBottom: 8 }}>{note[k]}</Body> : null);
  const choice = <T extends string>(items: [T, string, IconName][], value: T, set: (v: T) => void) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 12 }}>
      {items.map(([k, label, icon]) => <Chip key={k} label={label} icon={icon} on={value === k} onPress={() => set(k)} />)}
    </View>
  );
  const title = (t: string) => <Text style={{ color: c.ink, fontFamily: fonts.label, fontSize: 15, paddingHorizontal: 12, paddingTop: 12 }}>{t}</Text>;

  return (
    <View style={{ flex: 1, backgroundColor: c.plain }}>
      <ScrollView ref={scroller as never} keyboardShouldPersistTaps="handled" stickyHeaderIndices={[0]} contentContainerStyle={{ paddingBottom: insets.bottom + TAB_BAR_HEIGHT + 40, width: '100%', maxWidth: 600, alignSelf: 'center' }}>
        <View style={{ paddingTop: insets.top + 10, paddingBottom: 10, paddingHorizontal: 16, backgroundColor: c.plain, gap: 10 }}>
          <Heading size={30}>Settings</Heading>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {SECTIONS.map(([key, label, icon]) => (
              <Pressable key={key} accessibilityRole="button" accessibilityLabel={`Jump to ${label}`} onPress={() => jump(key)} style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: shape.chip, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.tonal, borderWidth: 1, borderColor: c.tonalEdge }}>
                <MaterialIcons name={icon} size={18} color={c.link} />
                <Text style={{ color: c.ink, fontFamily: fonts.label, fontSize: 14 }}>{label}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        <View style={{ paddingHorizontal: 16, gap: 26, paddingTop: 6 }}>
          <View {...anchor('account')} style={{ gap: 10 }}>
            <Eyebrow>Account and sign-in</Eyebrow>
            <Glass pad={16}>
              <View style={{ gap: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Avatar name={name || 'You'} size={44} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: c.ink, fontFamily: fonts.label, fontSize: 16 }}>{user?.email}</Text>
                    <Body dim style={{ fontSize: 13 }}>{user?.last_sign_in_at ? `Last sign-in ${new Date(user.last_sign_in_at).toLocaleString()}` : 'Signed in'}</Body>
                  </View>
                </View>
                <Field label="Display name" value={name} onChangeText={setName} />
                <ActionButton label="Save name" icon="check" small busy={busy === 'name'} disabled={!name.trim()} onPress={saveName} style={{ alignSelf: 'flex-start' }} />
                <Field label="New password" value={newPass} onChangeText={setNewPass} secureToggle autoCapitalize="none" helper="8 characters or more" />
                <ActionButton label="Change password" icon="lock" small variant="glass" busy={busy === 'pass'} disabled={!newPass} onPress={savePassword} style={{ alignSelf: 'flex-start' }} />
                {msg('account')}
                <ActionButton label="Sign out" icon="logout" variant="glass" onPress={() => signOut()} style={{ alignSelf: 'flex-start' }} />
              </View>
            </Glass>
          </View>

          <View {...anchor('alerts')} style={{ gap: 10 }}>
            <Eyebrow>Notifications</Eyebrow>
            {group(<>
              {toggle('Friend invites', 'Requests and trip invites from friends', 'person-add', s.notifyInvites, (v) => void askNotify('notifyInvites', v))}
              {toggle('Pins on shared trips', 'When someone adds a stop to a trip you share', 'add-location-alt', s.notifySharedPins, (v) => void askNotify('notifySharedPins', v))}
              {toggle('Recap reminders', 'A nudge to end a long trip and see its recap', 'auto-awesome', s.notifyRecap, (v) => void askNotify('notifyRecap', v))}
              {msg('alerts')}
            </>)}
          </View>

          <View {...anchor('tracking')} style={{ gap: 10 }}>
            <Eyebrow>Location tracking</Eyebrow>
            {group(<>
              {toggle('Battery saver', 'Less precise location and fewer saved points. Paths get a little rougher.', 'battery-saver', s.batterySaver, (v) => updateSettings({ batterySaver: v }))}
              {toggle('Auto-start on a road trip', 'Start recording when you are moving fast, like in a car', 'directions-car', s.autoTrack, (v) => updateSettings({ autoTrack: v }))}
              {toggle('Nearby suggestions follow me', 'Open the Nearby card when the map follows you', 'near-me', s.nearbyAuto, (v) => updateSettings({ nearbyAuto: v }))}
            </>)}
          </View>

          <View {...anchor('maps')} style={{ gap: 10 }}>
            <Eyebrow>Maps</Eyebrow>
            {group(<>
              {title('Map style')}
              {choice<MapStyle>([['terrain', 'Terrain', 'terrain'], ['minimal', 'Minimal', 'crop-free'], ['satellite', 'Satellite', 'satellite-alt']], s.mapStyle, (v) => updateSettings({ mapStyle: v }))}
              {toggle('3D buildings', 'Raise buildings off the map', 'apartment', s.buildings3d, (v) => updateSettings({ buildings3d: v }))}
              {toggle('3D terrain', 'Show hills and mountains in relief', 'terrain', s.terrain3d, (v) => updateSettings({ terrain3d: v }))}
              {toggle('Show my trail', 'Draw where you have walked', 'timeline', s.trail, (v) => updateSettings({ trail: v }))}
              {title('Map colors by time of day')}
              {choice([['auto', 'Auto', 'schedule'], ['dawn', 'Dawn', 'wb-twilight'], ['day', 'Day', 'wb-sunny'], ['dusk', 'Dusk', 'filter-drama'], ['night', 'Night', 'nights-stay']] as ['auto' | 'dawn' | 'day' | 'dusk' | 'night', string, IconName][], s.timeOfDay, (v) => updateSettings({ timeOfDay: v }))}
            </>)}
            <Glass pad={16}>
              <View style={{ gap: 10 }}>
                <Text style={{ color: c.ink, fontFamily: fonts.title, fontSize: 18 }}>Offline maps</Text>
                <Body dim style={{ fontSize: 14 }}>Save the map around you so it loads fast with a weak signal. This keeps tiles in your browser storage; full offline use comes with the phone app.</Body>
                {s.offlineAreas.map((a) => (
                  <View key={a.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <MaterialIcons name="download-done" size={20} color={c.teal} />
                    <Text style={{ flex: 1, color: c.ink, fontFamily: fonts.label, fontSize: 14 }}>{a.name} · {a.tiles} tiles</Text>
                    <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${a.name}`} onPress={() => updateSettings({ offlineAreas: s.offlineAreas.filter((x) => x.id !== a.id) })}>
                      <MaterialIcons name="delete" size={20} color={c.onSheetVariant} />
                    </Pressable>
                  </View>
                ))}
                <ActionButton label="Save the area around me" icon="download" small busy={busy === 'offline'} onPress={() => void saveArea()} style={{ alignSelf: 'flex-start' }} />
                {msg('maps')}
              </View>
            </Glass>
            <Glass pad={4}>
              {title('Distance units')}
              {choice([['km', 'Kilometers', 'straighten'], ['mi', 'Miles', 'straighten']] as ['km' | 'mi', string, IconName][], s.units, (v) => updateSettings({ units: v }))}
              {title('Default privacy for new trips')}
              {choice<Privacy>([['public', 'Public', 'public'], ['friends', 'Friends only', 'group'], ['private', 'Private', 'lock']], s.defaultPrivacy, (v) => updateSettings({ defaultPrivacy: v }))}
            </Glass>
          </View>

          <View {...anchor('display')} style={{ gap: 10 }}>
            <Eyebrow>Display and accessibility</Eyebrow>
            {group(<>
              {title('Mode')}
              {choice([['light', 'Light', 'light-mode'], ['dark', 'Dark', 'dark-mode']] as ['light' | 'dark', string, IconName][], s.appearance, (v) => updateSettings({ appearance: v }))}
              {toggle('Switch at sunset', 'Dark after sunset, light after sunrise, based on where you are', 'brightness-4', s.sunsetSchedule, (v) => updateSettings({ sunsetSchedule: v }))}
              {title('Text size')}
              {choice<TextSize>([['normal', 'Normal', 'text-fields'], ['large', 'Large', 'text-fields'], ['xl', 'Extra large', 'text-fields']], s.textSize, (v) => updateSettings({ textSize: v }))}
              {toggle('High contrast', 'Stronger text and borders', 'contrast', s.highContrast, (v) => updateSettings({ highContrast: v }))}
              {toggle('Reduce motion', 'Calmer map moves and no flyover easing', 'animation', s.reduceMotion, (v) => updateSettings({ reduceMotion: v }))}
            </>)}
            <Body dim style={{ fontSize: 13 }}>Colors, corners and your avatar live in the Me tab.</Body>
          </View>

          <View {...anchor('data')} style={{ gap: 10 }}>
            <Eyebrow>Storage and export</Eyebrow>
            <Glass pad={16}>
              <View style={{ gap: 10 }}>
                <Text style={{ color: c.ink, fontFamily: fonts.title, fontSize: 18 }}>Photos and videos</Text>
                {usage === null ? <Body dim>Measuring…</Body> : usage.length === 0 ? <Body dim>No photos or videos stored.</Body> : null}
                {usage?.map((u) => (
                  <View key={u.trip} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={{ color: c.ink, fontFamily: fonts.label, fontSize: 15 }}>{u.title}</Text>
                      <Body dim style={{ fontSize: 13 }}>{u.count} {u.count === 1 ? 'file' : 'files'} · {mb(u.bytes)}</Body>
                    </View>
                    {confirmDel === u.trip ? (
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        <ActionButton label="Keep" small variant="glass" onPress={() => setConfirmDel(null)} />
                        <ActionButton label="Delete files" icon="delete-forever" small variant="stop" busy={busy === `del${u.trip}`} onPress={() => { setConfirmDel(null); void deleteMedia(u.trip, u.paths); }} />
                      </View>
                    ) : (
                      <ActionButton label="Delete" icon="delete" small variant="glass" onPress={() => setConfirmDel(u.trip)} />
                    )}
                  </View>
                ))}
                {usage && usage.length ? <Body dim style={{ fontSize: 13 }}>Total {mb(usage.reduce((n, u) => n + u.bytes, 0))}. Deleting removes the files from the trip for everyone on it.</Body> : null}
              </View>
            </Glass>
            <Glass pad={16}>
              <View style={{ gap: 10 }}>
                <Text style={{ color: c.ink, fontFamily: fonts.title, fontSize: 18 }}>Export</Text>
                <Body dim style={{ fontSize: 14 }}>Take your trips with you: every trip, stop and recap as one file, and your photos as files.</Body>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <ActionButton label="Export trips" icon="file-download" small busy={busy === 'export'} onPress={() => void exportTrips()} />
                  <ActionButton label="Export photos" icon="photo-library" small variant="glass" busy={busy === 'photos'} onPress={() => void exportPhotos()} />
                </View>
                {msg('data')}
              </View>
            </Glass>
          </View>

          <View {...anchor('safety')} style={{ gap: 10 }}>
            <Eyebrow>Blocked users and reporting</Eyebrow>
            <Glass pad={16}>
              <View style={{ gap: 10 }}>
                {blocked.length === 0 ? <Body dim>You have not blocked anyone.</Body> : blocked.map((p) => (
                  <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Avatar name={p.name} url={p.avatar_url} size={36} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: c.ink, fontFamily: fonts.label, fontSize: 15 }}>{p.name || 'Traveler'}</Text>
                      <Body dim style={{ fontSize: 13 }}>@{p.handle}</Body>
                    </View>
                    <ActionButton label="Unblock" small variant="glass" onPress={() => void unblock(p)} />
                  </View>
                ))}
                <Body dim style={{ fontSize: 14 }}>To block or report someone, open their entry under Friends in the Me tab and choose Manage. Reports go to the WayStory team.</Body>
                <ActionButton label="Open Friends" icon="group" small variant="glass" onPress={() => router.navigate('/profile')} style={{ alignSelf: 'flex-start' }} />
              </View>
            </Glass>
          </View>

          <View {...anchor('help')} style={{ gap: 10 }}>
            <Eyebrow>Help and feedback</Eyebrow>
            <Glass pad={8}>
              {FAQ.map(([q, a], i) => (
                <Pressable key={q} accessibilityRole="button" accessibilityState={{ expanded: faq === i }} onPress={() => setFaq(faq === i ? null : i)} style={{ padding: 12, gap: 6, borderBottomWidth: i < FAQ.length - 1 ? 1 : 0, borderColor: c.glassEdge }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={{ flex: 1, color: c.ink, fontFamily: fonts.label, fontSize: 15 }}>{q}</Text>
                    <MaterialIcons name={faq === i ? 'expand-less' : 'expand-more'} size={22} color={c.onSheetVariant} />
                  </View>
                  {faq === i ? <Body dim style={{ fontSize: 15 }}>{a}</Body> : null}
                </Pressable>
              ))}
            </Glass>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <ActionButton label="Send feedback" icon="feedback" small onPress={() => void Linking.openURL('https://github.com/milnera2/trip-story-app/issues/new')} />
              <ActionButton label="Copy app info" icon="content-copy" small variant="glass" onPress={async () => { await Clipboard.setStringAsync(`WayStory ${Platform.OS} · ${s.mapStyle} map · ${s.appearance} · ${typeof navigator !== 'undefined' ? navigator.userAgent : ''}`); say('help', 'App info copied. Paste it into your feedback.'); }} />
            </View>
            {msg('help')}
          </View>

          <ActionButton label="Admin panel" icon="admin-panel-settings" variant="glass" onPress={() => router.push('/admin')} style={{ alignSelf: 'center' }} />
        </View>
      </ScrollView>
    </View>
  );
}

import { useEffect, useState } from 'react';
import { useLeave } from '../leave';
import { Image, Pressable, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { MaterialIcons } from '@expo/vector-icons';
import { Field } from '../components/controls';
import { Sheet } from '../components/Sheet';
import { ActionButton, Body, Chip, TextArea } from '../components/ui';
import { categories } from '../categories';
import { NearbyCard } from '../components/NearbyCard';
import { PlaceSearch } from '../components/PlaceSearch';
import { MAX_FILE_BYTES, MAX_VIDEO_SECONDS, Picked, uploadMedia } from '../media';
import { supabase } from '../supabase';
import { useTrips } from '../store';
import { useSession } from '../auth';
import { fonts, useColors } from '../theme';

type Coords = { lat: number; lng: number };

export default function AddStop() {
  const c = useColors();
  const router = useRouter();
  const leave = useLeave();
  const params = useLocalSearchParams<{ tripId?: string; lat?: string; lng?: string; title?: string; category?: string; planned?: string; stopId?: string }>();
  const { active, reload, setSelectedStopId } = useTrips();
  const session = useSession();
  const userId = session.status === 'signedIn' ? session.user.id : '';
  // No trip open: the pin is yours alone, outside any trip.
  const tripId = params.tripId ?? active?.id ?? null;

  const fromMap = params.lat && params.lng ? { lat: Number(params.lat), lng: Number(params.lng) } : null;
  const [coords, setCoords] = useState<Coords | null>(fromMap);
  const [where, setWhere] = useState<'idle' | 'busy' | 'denied'>(fromMap ? 'idle' : 'busy');
  const [title, setTitle] = useState(params.title ?? '');
  // 'Want to go' pins are places you plan to visit; ticking one off later turns it into a stop.
  const [planned, setPlanned] = useState(params.planned === '1');
  const [existing, setExisting] = useState<{ title: string; note: string; trip_id: string | null } | null>(null);
  const [note, setNote] = useState('');
  const [category, setCategory] = useState(params.category ?? 'place');
  const [photos, setPhotos] = useState<Picked[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const locate = async () => {
    setWhere('busy');
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) return setWhere('denied');
      const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setCoords({ lat: p.coords.latitude, lng: p.coords.longitude });
      setWhere('idle');
    } catch {
      setWhere('denied');
    }
  };

  useEffect(() => {
    if (!params.stopId) return;
    supabase.from('stops').select('title, note, trip_id').eq('id', params.stopId).single().then(({ data }) => data && setExisting(data));
  }, [params.stopId]);

  useEffect(() => {
    if (!fromMap && !params.stopId && params.planned !== '1') locate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addMedia = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      quality: 0.8,
      allowsMultipleSelection: true,
      selectionLimit: 4 - photos.length,
      videoMaxDuration: MAX_VIDEO_SECONDS,
    });
    if (r.canceled) return;
    setError('');
    const ok: Picked[] = [];
    for (const x of r.assets) {
      const video = x.type === 'video';
      if (video && x.duration != null && x.duration > (MAX_VIDEO_SECONDS + 0.5) * 1000) {
        setError(`Videos can be up to ${MAX_VIDEO_SECONDS} seconds. Trim it and try again.`);
      } else if (x.fileSize != null && x.fileSize > MAX_FILE_BYTES) {
        setError('That file is over 50 MB.');
      } else {
        ok.push({ uri: x.uri, kind: video ? 'video' : 'photo', mime: x.mimeType });
      }
    }
    setPhotos((p) => [...p, ...ok].slice(0, 4));
  };

  const save = async () => {
    if (params.stopId) {
      setError('');
      setSaving(true);
      try {
        if (note.trim()) {
          const joined = existing?.note ? `${existing.note}\n${note.trim()}` : note.trim();
          const { error: e } = await supabase.from('stops').update({ note: joined }).eq('id', params.stopId);
          if (e) throw e;
        }
        for (const item of photos) {
          const pinTrip = existing?.trip_id ?? null;
          const path = await uploadMedia(pinTrip ?? userId, params.stopId, item);
          await supabase.from('photos').insert({ stop_id: params.stopId, trip_id: pinTrip, path, kind: item.kind });
        }
        await reload();
        setSelectedStopId(params.stopId);
        leave();
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not update the pin.');
        setSaving(false);
      }
      return;
    }
    if (!title.trim()) return setError(planned ? 'Name this place.' : 'Name this stop.');
    if (!coords) return setError(planned ? 'Search for the place, or tap Drop pin on the map.' : 'Choose where this stop is: use your location, or tap Drop pin on the map.');
    setError('');
    setSaving(true);
    try {
      const { data, error: e } = await supabase
        .from('stops')
        .insert({
          trip_id: tripId,
          title: title.trim(),
          note: note.trim(),
          category,
          lat: coords.lat,
          lng: coords.lng,
          ...(planned ? { status: 'planned' as const, was_planned: true } : {}),
        })
        .select('id')
        .single();
      if (e || !data) throw e ?? new Error('Could not save the stop.');
      for (const item of photos) {
        const path = await uploadMedia(tripId ?? userId, data.id, item);
        await supabase.from('photos').insert({ stop_id: data.id, trip_id: tripId, path, kind: item.kind });
      }
      await reload();
      setSelectedStopId(data.id);
      leave();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the stop.');
      setSaving(false);
    }
  };

  const whereText = coords
    ? `Pinned at ${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`
    : where === 'busy'
      ? 'Finding your location'
      : 'No location yet. Allow location, or tap Drop pin on the map to place a stop.';

  return (
    <Sheet title={params.stopId ? 'Add to this pin' : planned ? 'Want to go' : tripId ? 'Add stop' : 'Drop a pin'} onClose={() => leave()}>
      {params.stopId ? (
        <Body>{existing ? `Adding to "${existing.title}". Your note and photos join the ones already there.` : 'Loading the pin…'}</Body>
      ) : (
        <>
          {planned ? (
            <PlaceSearch
              onPick={(r) => {
                setCoords({ lat: r.lat, lng: r.lng });
                setWhere('idle');
                if (!title.trim()) setTitle(r.name);
                if (r.category) setCategory(r.category);
              }}
            />
          ) : null}
          <Field label={planned ? 'Place name' : 'Place name'} value={title} onChangeText={setTitle} autoCapitalize="words" returnKeyType="next" />
        </>
      )}
      <TextArea label="Note" value={note} onChangeText={setNote} />
      {params.stopId ? null : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {categories.map((k) => (
              <Chip key={k.key} label={k.label} icon={k.icon} color={k.color} on={category === k.key} onPress={() => setCategory(k.key)} />
            ))}
          </View>
          <Chip label="Want to go (not visited yet)" icon="flag" on={planned} onPress={() => setPlanned((v) => !v)} />
          {coords && !planned ? (
            <NearbyCard
              compact
              lat={coords.lat}
              lng={coords.lng}
              actionLabel="Use as this stop's name"
              onPick={(pl) => {
                setTitle(pl.name);
                setCategory(pl.group === 'stay' ? 'stay' : pl.group === 'food' ? 'food' : 'culture');
              }}
            />
          ) : null}
        </>
      )}

      <View style={{ gap: 10 }}>
        <Body dim style={{ fontSize: 14, lineHeight: 19 }}>Up to 4 photos or videos. Videos can be 30 seconds.</Body>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          {photos.map(({ uri, kind }) => (
            <View key={uri}>
              <Image source={{ uri }} accessibilityLabel={kind === 'video' ? 'Selected video' : 'Selected photo'} style={{ width: 64, height: 64, borderRadius: 12, backgroundColor: '#000' }} />
              {kind === 'video' ? (
                <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
                  <MaterialIcons name="play-circle-filled" size={28} color="#fff" />
                </View>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={kind === 'video' ? 'Remove video' : 'Remove photo'}
                onPress={() => setPhotos((p) => p.filter((x) => x.uri !== uri))}
                hitSlop={8}
                style={{ position: 'absolute', top: -6, right: -6, width: 24, height: 24, borderRadius: 12, backgroundColor: c.inverseSurface, alignItems: 'center', justifyContent: 'center' }}
              >
                <MaterialIcons name="close" size={16} color={c.inverseOnSurface} />
              </Pressable>
            </View>
          ))}
          {photos.length < 4 ? <ActionButton label="Add photo or video" icon="add-a-photo" variant="glass" small onPress={addMedia} /> : null}
        </View>
      </View>

      {params.stopId ? null : <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <MaterialIcons name="my-location" size={20} color={coords ? c.link : c.onSheetVariant} />
        <Text style={{ flex: 1, color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 15 }}>{whereText}</Text>
        {where !== 'busy' ? <ActionButton label={coords ? 'Update' : 'Use my location'} icon={coords ? 'refresh' : 'gps-fixed'} variant="glass" small onPress={locate} /> : null}
      </View>}

      {error ? (
        <Text accessibilityLiveRegion="polite" style={{ color: c.error, fontFamily: fonts.body, fontSize: 15 }}>
          {error}
        </Text>
      ) : null}
      {!tripId && !params.stopId ? <Body dim>You're not on a trip, so this pin is saved to your own map. Only you can see it.</Body> : null}
      <ActionButton label={params.stopId ? 'Save to pin' : planned ? 'Save to my plan' : tripId ? 'Save stop' : 'Save pin'} icon="check" busy={saving} onPress={save} />
    </Sheet>
  );
}

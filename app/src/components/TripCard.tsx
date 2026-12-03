import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { MaterialIcons } from '@expo/vector-icons';
import { useSession } from '../auth';
import { Glass } from './Glass';
import { ActionButton, Body, IconName } from './ui';
import { plural, range } from '../format';
import { supabase } from '../supabase';
import { TripRow, useTrips } from '../store';
import { tripLink } from '../tripLinks';
import { categories, tagsOf } from '../categories';
import { fonts, useColors, useShape } from '../theme';

// One trip in a list: tap the top to open it, then Pin, Share or Delete underneath.
export function TripCard({ trip }: { trip: TripRow }) {
  const c = useColors();
  const shape = useShape();
  const router = useRouter();
  const session = useSession();
  const { active, pinned, togglePinned, reload } = useTrips();
  const [note, setNote] = useState('');
  const [confirming, setConfirming] = useState(false);
  const isPinned = pinned.has(trip.id);
  const isOwner = session.status === 'signedIn' && session.user.id === trip.owner_id;
  const isActive = trip.status === 'active';
  const onMap = trip.id === active?.id;

  const share = async () => {
    await Clipboard.setStringAsync(tripLink('s', trip.share_token));
    setNote('Story link copied. Anyone with it can read the trip.');
  };

  const remove = async () => {
    const { error } = await supabase.from('trips').delete().eq('id', trip.id);
    if (error) return setNote(error.message);
    setConfirming(false);
    reload();
  };

  const action = (label: string, icon: IconName, on: boolean, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={({ pressed }) =>
        ({
          flex: 1,
          minHeight: 44,
          paddingHorizontal: 8,
          borderRadius: Math.min(shape.chip, 14),
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          borderWidth: 1.5,
          borderColor: on ? c.tealEdge : c.tonalEdge,
          backgroundColor: on ? c.tealSoft : c.tonal,
          transform: [{ scale: pressed ? 0.96 : 1 }],
          transitionProperty: 'transform, background-color, border-color',
          transitionDuration: '160ms',
        }) as object
      }
    >
      <MaterialIcons name={icon} size={20} color={on ? c.teal : c.onSheetVariant} />
      <Text numberOfLines={1} style={{ color: on ? c.teal : c.onSheet, fontFamily: fonts.label, fontSize: 15 }}>
        {label}
      </Text>
    </Pressable>
  );

  return (
    <Glass pad={14} radius={20}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${trip.title}, ${plural(trip.stop_count, 'stop')}, ${onMap ? 'showing on the map' : isActive ? 'active' : 'completed'}`}
        onPress={() => router.push({ pathname: '/trip/[id]', params: { id: trip.id } })}
        style={{ gap: 2, minHeight: 44 }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text numberOfLines={1} style={{ flexShrink: 1, color: c.ink, fontFamily: fonts.wordmark, fontSize: 23 }}>
            {trip.title}
          </Text>
          {isPinned ? <MaterialIcons name="push-pin" size={18} color={c.link} /> : null}
          <View style={{ flex: 1 }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: isActive ? c.accent : c.outline }} />
            <Text style={{ color: isActive ? c.link : c.onSheetVariant, fontFamily: fonts.label, fontSize: 13 }}>{onMap ? 'On map' : isActive ? 'Active' : 'Done'}</Text>
          </View>
        </View>
        {trip.subtitle ? (
          <Body dim style={{ fontSize: 15, lineHeight: 20 }}>
            {trip.subtitle}
          </Body>
        ) : null}
        <Body dim style={{ fontSize: 14, lineHeight: 20 }}>
          {range(trip.start_date, trip.end_date)} · {plural(trip.stop_count, 'stop')}
          {trip.planned_count > 0 ? ` · ${trip.planned_done}/${trip.planned_count} planned done` : ''}
        </Body>
        {tagsOf(trip).length > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingTop: 6 }}>
            {tagsOf(trip).map((k) => {
              const t = categories.find((x) => x.key === k)!;
              return (
                <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 3, paddingHorizontal: 9, borderRadius: 999, backgroundColor: `${t.color}26`, borderWidth: 1, borderColor: `${t.color}99` }}>
                  <MaterialIcons name={t.icon} size={13} color={t.color} />
                  <Text style={{ color: c.ink, fontFamily: fonts.label, fontSize: 12 }}>{t.label}</Text>
                </View>
              );
            })}
          </View>
        ) : null}
      </Pressable>

      {confirming ? (
        <View style={{ marginTop: 10, gap: 10 }}>
          <Body>Delete this trip and all its stops? This cannot be undone.</Body>
          <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'flex-end' }}>
            <ActionButton label="Keep trip" icon="close" variant="glass" small onPress={() => setConfirming(false)} />
            <ActionButton label="Delete" icon="delete" small onPress={remove} />
          </View>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
          {action(isPinned ? 'Unpin' : 'Pin', 'push-pin', isPinned, () => togglePinned(trip.id))}
          {action('Plan', 'flag', false, () => router.push({ pathname: '/trip/[id]', params: { id: trip.id, plan: '1' } }))}
          {trip.recap ? action('Recap', 'auto-awesome', false, () => router.push({ pathname: '/recap/[id]', params: { id: trip.id } })) : null}
          {action('Share', 'share', false, share)}
          {isOwner ? action('Delete', 'delete', false, () => setConfirming(true)) : null}
        </View>
      )}
      {note ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4, marginTop: 8 }}>
          <Text accessibilityLiveRegion="polite" style={{ flexShrink: 1, color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 14, textAlign: 'right' }}>
            {note}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close message" onPress={() => setNote('')} hitSlop={8} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <MaterialIcons name="close" size={18} color={c.onSheetVariant} />
          </Pressable>
        </View>
      ) : null}
    </Glass>
  );
}

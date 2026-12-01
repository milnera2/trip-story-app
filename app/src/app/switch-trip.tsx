import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useLeave } from '../leave';
import { useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { Sheet } from '../components/Sheet';
import { ActionButton, Body, EmptyState, SearchField } from '../components/ui';
import { plural } from '../format';
import { useTrips } from '../store';
import { SWITCHER_SIZE, listTrips } from '../tripList';
import { fonts, useColors } from '../theme';

// Quick switcher: the trip on the map, pinned trips and the newest few. Search reaches the rest.
export default function SwitchTrip() {
  const c = useColors();
  const router = useRouter();
  const leave = useLeave();
  const { trips, active, pinned, setActiveId } = useTrips();
  const [query, setQuery] = useState('');
  const searching = query.trim() !== '';

  const shown = useMemo(() => {
    const ranked = listTrips(trips, pinned, { query, filter: 'all', sort: 'newest' });
    if (searching) return ranked.slice(0, 20);
    const rest = ranked.filter((t) => t.id !== active?.id);
    return (active ? [active, ...rest] : rest).slice(0, SWITCHER_SIZE);
  }, [trips, pinned, query, searching, active]);
  const hidden = searching ? 0 : trips.length - shown.length;

  return (
    <Sheet title="Your trips" onClose={() => leave()}>
      {trips.length > SWITCHER_SIZE ? <SearchField label="Search trips" placeholder="Search by name or place" value={query} onChangeText={setQuery} /> : null}
      {trips.length === 0 ? <Body dim>No trips yet.</Body> : null}
      {trips.length > 0 && shown.length === 0 ? <EmptyState icon="search-off" title="No trips match" body="Try a different word." /> : null}
      {shown.map((t) => {
        const on = t.id === active?.id;
        return (
          <Pressable
            key={t.id}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${t.title}, ${plural(t.stop_count, 'stop')}`}
            onPress={() => {
              setActiveId(t.id);
              leave();
            }}
            style={{
              minHeight: 60,
              borderRadius: 16,
              paddingHorizontal: 16,
              paddingVertical: 10,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              borderWidth: 1,
              borderColor: on ? c.tealEdge : c.tonalEdge,
              backgroundColor: on ? c.tealSoft : c.tonal,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ color: c.ink, fontFamily: fonts.title, fontSize: 20 }}>
                {t.title}
              </Text>
              <Text numberOfLines={1} style={{ color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 14 }}>
                {plural(t.stop_count, 'stop')}
                {t.subtitle ? ` · ${t.subtitle}` : ''}
              </Text>
            </View>
            {pinned.has(t.id) ? <MaterialIcons name="push-pin" size={18} color={c.link} /> : null}
            {on ? <MaterialIcons name="check" size={22} color={c.link} /> : null}
          </Pressable>
        );
      })}
      {hidden > 0 ? (
        <ActionButton label={`See all ${plural(trips.length, 'trip')}`} icon="list" variant="glass" onPress={() => router.replace('/trips')} />
      ) : null}
      <ActionButton label="New trip" icon="add" variant="glass" onPress={() => router.replace('/new-trip')} />
    </Sheet>
  );
}

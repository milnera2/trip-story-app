import { useEffect, useMemo, useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Glass } from '../../components/Glass';
import { TripCard } from '../../components/TripCard';
import { Still } from '../../components/Still';
import { TAB_BAR_HEIGHT } from '../../components/TabBar';
import { ActionButton, Body, Chip, EmptyState, Heading, SearchField } from '../../components/ui';
import { plural } from '../../format';
import { useTrips } from '../../store';
import { categories, tagsOf } from '../../categories';
import { PAGE_SIZE, SEARCH_FROM, TripFilter, TripSort, listTrips } from '../../tripList';
import { useColors } from '../../theme';

const SORTS: TripSort[] = ['newest', 'oldest', 'name'];
const SORT_LABEL: Record<TripSort, string> = { newest: 'Newest first', oldest: 'Oldest first', name: 'A to Z' };

export default function TripsTab() {
  const c = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { trips, pinned, loading, reload } = useTrips();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<TripFilter>('all');
  const [sort, setSort] = useState<TripSort>('newest');
  const [types, setTypes] = useState<string[]>([]);
  const [pages, setPages] = useState(1);
  const [refreshing, setRefreshing] = useState(false);

  const list = useMemo(() => listTrips(trips, pinned, { query, filter, sort, types }), [trips, pinned, query, filter, sort, types]);
  const shown = list.slice(0, pages * PAGE_SIZE);
  const long = trips.length >= SEARCH_FROM;
  const narrowed = query.trim() !== '' || filter !== 'all' || types.length > 0;
  const usedTypes = useMemo(() => categories.filter((k) => trips.some((t) => tagsOf(t).includes(k.key))), [trips]);
  // Back to the first page whenever the search, filter or order changes.
  useEffect(() => setPages(1), [query, filter, sort, types]);

  const counts = useMemo(
    () => ({
      all: trips.length,
      pinned: trips.filter((t) => pinned.has(t.id)).length,
      active: trips.filter((t) => t.status === 'active').length,
      done: trips.filter((t) => t.status !== 'active').length,
    }),
    [trips, pinned],
  );

  const header = (
    <View style={{ gap: 14, paddingBottom: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
        <View style={{ flexShrink: 1, gap: 2 }}>
          <Heading>Your trips</Heading>
          {trips.length > 0 ? <Body dim>{plural(trips.length, 'trip')}</Body> : null}
        </View>
        <ActionButton label="New trip" icon="add" small onPress={() => router.push('/new-trip')} />
      </View>
      {usedTypes.length > 0 ? (
        <View accessibilityLabel="Filter trips by type" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {usedTypes.map((k) => (
            <Chip key={k.key} label={k.label} icon={k.icon} color={k.color} on={types.includes(k.key)} onPress={() => setTypes((p) => (p.includes(k.key) ? p.filter((x) => x !== k.key) : [...p, k.key]))} />
          ))}
        </View>
      ) : null}
      {long ? (
        <>
          <SearchField label="Search trips" placeholder="Search by name or place" value={query} onChangeText={setQuery} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip label={`All ${counts.all}`} icon="apps" on={filter === 'all'} onPress={() => setFilter('all')} />
            <Chip label={`Pinned ${counts.pinned}`} icon="push-pin" on={filter === 'pinned'} onPress={() => setFilter('pinned')} />
            <Chip label={`Active ${counts.active}`} icon="near-me" on={filter === 'active'} onPress={() => setFilter('active')} />
            <Chip label={`Done ${counts.done}`} icon="check-circle" on={filter === 'done'} onPress={() => setFilter('done')} />
            <Chip label={SORT_LABEL[sort]} icon="sort" on={false} onPress={() => setSort(SORTS[(SORTS.indexOf(sort) + 1) % SORTS.length])} />
          </View>
          {narrowed ? <Body dim>{list.length === 1 ? '1 match' : `${list.length} matches`}</Body> : null}
        </>
      ) : null}
    </View>
  );

  const empty = loading ? (
    <View style={{ gap: 12 }}>
      {[0, 1, 2].map((i) => (
        <Glass key={i} pad={14} radius={20}>
          <View style={{ gap: 10 }}>
            <View style={{ height: 22, width: '55%', borderRadius: 8, backgroundColor: c.chip }} />
            <View style={{ height: 14, width: '35%', borderRadius: 7, backgroundColor: c.chip }} />
            <View style={{ height: 44, borderRadius: 22, backgroundColor: c.chip }} />
          </View>
        </Glass>
      ))}
    </View>
  ) : trips.length === 0 ? (
    <Glass pad={8}>
      <EmptyState icon="luggage" title="No trips yet" body="Start one and it shows up here." action={<ActionButton label="Start a trip" icon="add" onPress={() => router.push('/new-trip')} />} />
    </Glass>
  ) : (
    <Glass pad={8}>
      <EmptyState
        icon="search-off"
        title="No trips match"
        body="Try a different word, or clear the filters."
        action={<ActionButton label="Clear filters" icon="close" variant="glass" onPress={() => { setQuery(''); setFilter('all'); setTypes([]); }} />}
      />
    </Glass>
  );

  const more = list.length - shown.length;
  const footer = more > 0 ? (
    <View style={{ gap: 8, alignItems: 'center', paddingTop: 14 }}>
      <ActionButton label={`Show ${Math.min(PAGE_SIZE, more)} more`} icon="expand-more" variant="glass" onPress={() => setPages((p) => p + 1)} />
      <Body dim style={{ fontSize: 14 }}>
        Showing {shown.length} of {list.length}
      </Body>
    </View>
  ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <Still index={0} />
      <FlatList
        data={shown}
        keyExtractor={(t) => t.id}
        renderItem={({ item }) => <TripCard trip={item} />}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={footer ?? undefined}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={8}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={c.link}
            onRefresh={() => {
              setRefreshing(true);
              reload().finally(() => setRefreshing(false));
            }}
          />
        }
        contentContainerStyle={{
          paddingTop: insets.top + 24,
          paddingBottom: insets.bottom + TAB_BAR_HEIGHT + 40,
          paddingHorizontal: 16,
          width: '100%',
          maxWidth: 560,
          alignSelf: 'center',
        }}
      />
    </View>
  );
}

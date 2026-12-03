import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLeave } from '../../leave';
import { Glass } from '../../components/Glass';
import { ActionButton, Avatar, Body, Eyebrow, Heading } from '../../components/ui';
import { categories } from '../../categories';
import { plural, range } from '../../format';
import { supabase } from '../../supabase';
import { fonts, useColors } from '../../theme';

type FriendTrip = { id: string; title: string; subtitle: string; start_date: string; end_date: string | null; status: string; tags: string[]; together: boolean; stops: number };
type Page = { id: string; name: string; handle: string; avatar_url: string | null; bio: string; next_destination: string; trips: FriendTrip[] };

// A friend's page: their bio, where they are headed, the trips they share with you, and the rest of
// their public or friends-only trips. Private trips never come through.
export default function FriendProfile() {
  const c = useColors();
  const leave = useLeave();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [page, setPage] = useState<Page | null>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'none'>('loading');

  useEffect(() => {
    supabase.rpc('person_profile', { person: id }).then(({ data }) => {
      if (data) {
        setPage(data as unknown as Page);
        setState('ok');
      } else setState('none');
    });
  }, [id]);

  const together = page?.trips.filter((t) => t.together) ?? [];
  const others = page?.trips.filter((t) => !t.together) ?? [];

  const tripRow = (t: FriendTrip) => (
    <Pressable key={t.id} accessibilityRole="button" accessibilityLabel={`${t.title}, ${plural(t.stops, 'stop')}`} disabled={!t.together} onPress={() => router.push({ pathname: '/trip/[id]', params: { id: t.id } })} style={{ gap: 4, paddingVertical: 10, borderBottomWidth: 1, borderColor: c.glassEdge }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text numberOfLines={1} style={{ flex: 1, color: c.ink, fontFamily: fonts.title, fontSize: 19 }}>{t.title}</Text>
        {t.together ? <MaterialIcons name="chevron-right" size={22} color={c.onSheetVariant} /> : null}
      </View>
      <Body dim style={{ fontSize: 14 }}>{range(t.start_date, t.end_date)} · {plural(t.stops, 'stop')}</Body>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {(t.tags ?? []).map((k) => {
          const type = categories.find((x) => x.key === k);
          return type ? (
            <View key={k} style={{ paddingVertical: 2, paddingHorizontal: 8, borderRadius: 999, backgroundColor: `${type.color}26`, borderWidth: 1, borderColor: `${type.color}99` }}>
              <Text style={{ color: c.ink, fontFamily: fonts.label, fontSize: 12 }}>{type.label}</Text>
            </View>
          ) : null;
        })}
      </View>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 60, paddingHorizontal: 16, gap: 18, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
        <ActionButton label="Back" icon="arrow-back" variant="glass" small onPress={() => leave()} style={{ alignSelf: 'flex-start' }} />
        {state === 'loading' ? <Body dim>Loading…</Body> : null}
        {state === 'none' ? (
          <Glass pad={18}>
            <Body>This profile is only visible to friends. Send a friend request from the Me tab first.</Body>
          </Glass>
        ) : null}
        {page ? (
          <>
            <Glass pad={20}>
              <View style={{ gap: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                  <Avatar name={page.name} size={76} url={page.avatar_url} ring={c.accent} />
                  <View style={{ flex: 1 }}>
                    <Heading size={30}>{page.name || 'Traveler'}</Heading>
                    <Body dim>@{page.handle}</Body>
                  </View>
                </View>
                {page.bio ? <Body>{page.bio}</Body> : null}
                {page.next_destination ? (
                  <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, backgroundColor: c.chipOn, borderWidth: 1, borderColor: c.chipEdge }}>
                    <MaterialIcons name="flight-takeoff" size={16} color={c.link} />
                    <Text style={{ color: c.ink, fontFamily: fonts.label, fontSize: 14 }}>Next: {page.next_destination}</Text>
                  </View>
                ) : null}
              </View>
            </Glass>
            <Glass pad={16}>
              <View style={{ gap: 4 }}>
                <Eyebrow>Trips together</Eyebrow>
                {together.length === 0 ? <Body dim>No shared trips yet. Invite them to your next one.</Body> : together.map(tripRow)}
              </View>
            </Glass>
            <Glass pad={16}>
              <View style={{ gap: 4 }}>
                <Eyebrow>Their trips</Eyebrow>
                {others.length === 0 ? <Body dim>No trips shared with you.</Body> : others.map(tripRow)}
              </View>
            </Glass>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

import { useState } from 'react';
import { useLeave } from '../leave';
import { Text } from 'react-native';
import { useRouter } from 'expo-router';
import { Field } from '../components/controls';
import { Sheet } from '../components/Sheet';
import { ActionButton, Chip } from '../components/ui';
import { View } from 'react-native';
import { categories } from '../categories';
import { supabase } from '../supabase';
import { useTrips } from '../store';
import { getSettings } from '../settings';
import { fonts, useColors } from '../theme';

export default function NewTrip() {
  const c = useColors();
  const router = useRouter();
  const leave = useLeave();
  const { reload, setActiveId } = useTrips();
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [error, setError] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!title.trim()) return setError('Name your trip.');
    setError('');
    setSaving(true);
    const { data, error: e } = await supabase.from('trips').insert({ title: title.trim(), subtitle: subtitle.trim(), tags, privacy: getSettings().defaultPrivacy, start_date: new Date().toLocaleDateString('en-CA') }).select('id').single();
    if (e || !data) {
      setError(e?.message ?? 'Could not start the trip.');
      return setSaving(false);
    }
    await reload();
    setActiveId(data.id);
    router.replace('/map');
  };

  return (
    <Sheet center title="Name your trip" onClose={() => leave()}>
      <Field label="Trip name" value={title} onChangeText={setTitle} autoCapitalize="words" returnKeyType="next" />
      <Field label="Route or place (optional)" value={subtitle} onChangeText={setSubtitle} autoCapitalize="sentences" returnKeyType="done" onSubmitEditing={save} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }} accessibilityLabel="Trip type">
        {categories.filter((k) => k.key !== 'place').map((k) => (
          <Chip key={k.key} label={k.label} icon={k.icon} color={k.color} on={tags.includes(k.key)} onPress={() => setTags((p) => (p.includes(k.key) ? p.filter((x) => x !== k.key) : [...p, k.key]))} />
        ))}
      </View>
      {error ? (
        <Text accessibilityLiveRegion="polite" style={{ color: c.error, fontFamily: fonts.body, fontSize: 15 }}>
          {error}
        </Text>
      ) : null}
      <ActionButton label="Create trip" icon="flag" busy={saving} onPress={save} />
    </Sheet>
  );
}

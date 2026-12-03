import { Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { categories } from '../categories';
import { fonts, useColors, useShape } from '../theme';

const TIERS = [
  { at: 1, name: 'Bronze' },
  { at: 5, name: 'Silver' },
  { at: 15, name: 'Gold' },
];

// One badge per trip type, earned by pinning that kind of place or tagging trips with it.
export function Badges({ byType }: { byType: Record<string, number> }) {
  const c = useColors();
  const shape = useShape();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {categories.filter((k) => k.key !== 'place').map((k) => {
        const n = byType[k.key] ?? 0;
        const tier = [...TIERS].reverse().find((t) => n >= t.at);
        const next = TIERS.find((t) => n < t.at);
        const on = !!tier;
        return (
          <View
            key={k.key}
            accessibilityLabel={`${k.badge}: ${tier ? tier.name : 'locked'}, ${n} so far`}
            style={{ flexBasis: '47%', flexGrow: 1, padding: 12, gap: 8, borderRadius: shape.card - 6, backgroundColor: on ? `${k.color}1F` : c.chip, borderWidth: 1, borderColor: on ? `${k.color}88` : c.glassEdge }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? k.color : c.track }}>
                <MaterialIcons name={on ? k.icon : 'lock'} size={22} color={on ? '#0B0F12' : c.outline} />
              </View>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ color: on ? c.ink : c.onSheetVariant, fontFamily: fonts.title, fontSize: 15 }}>{k.badge}</Text>
                <Text style={{ color: c.onSheetVariant, fontFamily: fonts.label, fontSize: 12 }}>{tier ? tier.name : 'Locked'}</Text>
              </View>
            </View>
            <View style={{ height: 5, borderRadius: 3, backgroundColor: c.track, overflow: 'hidden' }}>
              <View style={{ height: 5, width: `${Math.min(100, (n / (next ? next.at : Math.max(n, 1))) * 100)}%`, backgroundColor: k.color }} />
            </View>
            <Text style={{ color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 12 }}>{next ? `${n} of ${next.at} for ${next.name}` : 'Top tier reached'}</Text>
          </View>
        );
      })}
    </View>
  );
}

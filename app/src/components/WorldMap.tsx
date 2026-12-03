import { useMemo } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { VIEW_H, VIEW_W, countries, project } from '../world';
import { fonts, useColors, useShape } from '../theme';

// Every country you have pinned in is filled with your accent colour. The rest stay quiet until you go.
export function WorldMap({ visited, points }: { visited: string[]; points: { lat: number; lng: number }[] }) {
  const c = useColors();
  const shape = useShape();
  const all = useMemo(() => countries(), []);
  const set = useMemo(() => new Set(visited), [visited]);
  const dots = useMemo(() => points.map((p) => project(p.lng, p.lat)), [points]);
  return (
    <View style={{ gap: 10 }}>
      <View accessibilityRole="image" accessibilityLabel={`World map. ${visited.length} countries visited.`} style={{ borderRadius: shape.card, overflow: 'hidden', backgroundColor: c.mode === 'dark' ? '#0F1A22' : '#DCEBF3', borderWidth: 1, borderColor: c.panelEdge }}>
        <Svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} width="100%" style={{ aspectRatio: VIEW_W / VIEW_H }}>
          <Rect x={0} y={0} width={VIEW_W} height={VIEW_H} fill="transparent" />
          <G>
            {all.map((k) => (
              <Path key={k.name} d={k.path} fill={set.has(k.name) ? c.accent : c.mode === 'dark' ? '#233039' : '#F4EFE3'} stroke={c.mode === 'dark' ? '#0F1A22' : '#FFFFFF'} strokeWidth={0.6} />
            ))}
          </G>
          {dots.map(([x, y], i) => (
            <Circle key={i} cx={x} cy={y} r={3.2} fill="#FFFFFF" stroke={c.mode === 'dark' ? '#0B0F12' : '#14181C'} strokeWidth={1.2} />
          ))}
        </Svg>
      </View>
      {visited.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {visited.map((n) => (
            <View key={n} style={{ paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, backgroundColor: c.chipOn, borderWidth: 1, borderColor: c.chipEdge }}>
              <Text style={{ color: c.ink, fontFamily: fonts.label, fontSize: 13 }}>{n}</Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={{ color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 15 }}>Your map is empty. Drop a pin and a country lights up.</Text>
      )}
    </View>
  );
}

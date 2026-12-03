import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { MaterialIcons } from '@expo/vector-icons';
import Svg, { Circle, Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLeave } from '../../leave';
import { buildRecap } from '../../recap';
import { signedUrls } from '../../media';
import { supabase } from '../../supabase';
import { categories, categoryColor } from '../../categories';
import { tripLink } from '../../tripLinks';
import { distance } from '../../format';
import type { Recap } from '../../database.types';
import { ForceMode, colorsFor, fonts } from '../../theme';
import { useSettings } from '../../settings';
import { replayTimer } from '../../analytics';

// Count a number up from zero while its card is on screen.
function useCountUp(target: number, run: boolean, ms = 1400) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!run) return setV(0);
    const t0 = Date.now();
    const id = setInterval(() => {
      const k = Math.min(1, (Date.now() - t0) / ms);
      setV(target * (1 - (1 - k) ** 3));
      if (k >= 1) clearInterval(id);
    }, 30);
    return () => clearInterval(id);
  }, [target, run, ms]);
  return v;
}

export default function RecapScreen() {
  return (
    <ForceMode value="dark">
      <Recap />
    </ForceMode>
  );
}

function Recap() {
  const { palette } = useSettings();
  const c = colorsFor('dark', palette);
  const { id } = useLocalSearchParams<{ id: string }>();
  const leave = useLeave();
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const [title, setTitle] = useState('');
  const [recap, setRecap] = useState<Recap | null>(null);
  const [urls, setUrls] = useState<string[]>([]);
  const [missing, setMissing] = useState(false);
  const [index, setIndex] = useState(0);
  const [note, setNote] = useState('');
  const scroller = useRef<{ scrollTo: (o: { x: number; animated: boolean }) => void } | null>(null);
  const W = Math.min(win.width, 460);
  const H = win.height;

  useEffect(() => {
    let live = true;
    (async () => {
      const { data } = await supabase.from('trips').select('title, recap, share_token').eq('id', id).maybeSingle();
      if (!data) return setMissing(true);
      setTitle(data.title);
      let r = data.recap as Recap | null;
      if (!r) {
        r = await buildRecap(id);
        await supabase.from('trips').update({ recap: r }).eq('id', id);
      }
      if (!live) return;
      setRecap(r);
      const map = await signedUrls(r.photos);
      if (live) setUrls(r.photos.map((p) => map[p]).filter(Boolean));
    })();
    return () => {
      live = false;
    };
  }, [id]);

  // Watch time for the admin panel starts once the recap has loaded and ends when the screen closes.
  useEffect(() => {
    if (!recap) return;
    const watched = replayTimer('recap');
    watched.start();
    return () => watched.stop();
  }, [recap]);

  const count = 8;
  const at = useRef(0);
  const animUntil = useRef(0);
  const go = useCallback(
    (i: number) => {
      const n = Math.max(0, Math.min(count - 1, i));
      at.current = n;
      animUntil.current = Date.now() + 500;
      scroller.current?.scrollTo({ x: n * W, animated: true });
      setIndex(n);
    },
    [W],
  );
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(at.current + 1);
      else if (e.key === 'ArrowLeft') go(at.current - 1);
      else if (e.key === 'Escape') leave();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [go, leave]);

  const summary = useMemo(
    () => (recap ? `${title}: ${distance(recap.km, 1).value} ${distance(recap.km).unit}, ${recap.hours} hours on the move, ${recap.pins} pins. I was a ${recap.personality.title}. Made with WayStory.` : ''),
    [recap, title],
  );

  if (missing) {
    return (
      <View style={{ flex: 1, backgroundColor: c.page, alignItems: 'center', justifyContent: 'center', gap: 16 }}>
        <Text style={{ color: c.ink, fontFamily: fonts.title, fontSize: 22 }}>Recap not found</Text>
        <Pressable accessibilityRole="button" onPress={() => leave()}><Text style={{ color: c.link, fontFamily: fonts.label, fontSize: 16 }}>Back</Text></Pressable>
      </View>
    );
  }
  if (!recap) {
    return (
      <View style={{ flex: 1, backgroundColor: c.page, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: c.onSheetVariant, fontFamily: fonts.label, fontSize: 16 }}>Building your recap…</Text>
      </View>
    );
  }

  const share = async () => {
    const text = `${summary} ${tripLink('s', '')}`.trim();
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && 'share' in navigator) {
        await (navigator as Navigator).share({ title, text: summary });
        return;
      }
    } catch {
      /* cancelled: fall through to copy */
    }
    await Clipboard.setStringAsync(text);
    setNote('Summary copied. Paste it anywhere.');
  };

  const cards = [
    <RouteCard key="route" recap={recap} active={index === 0} c={c} W={W} H={H} />,
    <BigStat key="km" active={index === 1} c={c} tone={c.accent} eyebrow="You covered" value={Number(distance(recap.km, 1).value)} unit={distance(recap.km).unit} decimals={1} line={recap.km > 0 ? `That is about ${Math.max(1, Math.round(recap.km / 42.2))} ${Math.round(recap.km / 42.2) === 1 ? 'marathon' : 'marathons'} of ground.` : 'No path was recorded, so this counts the lines between your pins.'} />,
    <BigStat key="hrs" active={index === 2} c={c} tone={c.teal} eyebrow="Time on the move" value={recap.hours} unit="hours" decimals={1} line={`Spread over ${recap.days} ${recap.days === 1 ? 'day' : 'days'}.`} />,
    <BigStat key="pins" active={index === 3} c={c} tone="#F2C230" eyebrow="You dropped" value={recap.pins} unit={recap.pins === 1 ? 'pin' : 'pins'} decimals={0} line={recap.plannedTotal > 0 ? `${recap.plannedDone} of ${recap.plannedTotal} want-to-go spots ticked off.` : 'Tip: plan want-to-go pins before your next trip.'} />,
    <TopSpot key="top" recap={recap} c={c} url={urls[0]} />,
    <Personality key="pers" recap={recap} c={c} />,
    <Reel key="reel" urls={urls} c={c} active={index === 6} />,
    <Summary key="sum" title={title} recap={recap} c={c} onShare={share} onDone={() => leave()} note={note} />,
  ];

  return (
    <View style={{ flex: 1, backgroundColor: '#05080A', alignItems: 'center' }}>
      <View style={{ width: W, flex: 1 }}>
        <ScrollView
          ref={scroller as never}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={(e) => { const n = Math.round(e.nativeEvent.contentOffset.x / W); if (Date.now() > animUntil.current) { at.current = n; setIndex(n); } }}
          style={{ flex: 1 }}
        >
          {cards.map((card, i) => (
            <View key={i} style={{ width: W, height: H }}>
              {card}
            </View>
          ))}
        </ScrollView>

        {/* Story chrome: progress segments, close button and tap zones. */}
        <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 12, left: 16, right: 16, gap: 12 }}>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {cards.map((_, i) => (
              <Pressable key={i} accessibilityRole="button" accessibilityLabel={`Go to card ${i + 1}`} onPress={() => go(i)} style={{ flex: 1, height: 18, justifyContent: 'center' }}>
                <View style={{ height: 4, borderRadius: 2, backgroundColor: i <= index ? c.ink : 'rgba(255,255,255,0.28)' }} />
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text numberOfLines={1} style={{ flex: 1, color: c.ink, fontFamily: fonts.label, fontSize: 14, opacity: 0.85 }}>{title} · recap</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close recap" onPress={() => leave()} hitSlop={12} style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' }}>
              <MaterialIcons name="close" size={22} color={c.ink} />
            </Pressable>
          </View>
        </View>
        {index > 0 ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Previous card" onPress={() => go(index - 1)} style={{ position: 'absolute', left: 0, top: 140, bottom: 120, width: W * 0.22 }} />
        ) : null}
        {index < count - 1 ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Next card" onPress={() => go(index + 1)} style={{ position: 'absolute', right: 0, top: 140, bottom: 120, width: W * 0.22 }} />
        ) : null}
        <View pointerEvents="none" style={{ position: 'absolute', bottom: insets.bottom + 14, left: 0, right: 0, alignItems: 'center' }}>
          <Text style={{ color: c.ink, opacity: 0.55, fontFamily: fonts.small, fontSize: 13 }}>{index < count - 1 ? 'Swipe or tap the edges' : ''}</Text>
        </View>
      </View>
    </View>
  );
}

type C = ReturnType<typeof colorsFor>;

function Backdrop({ tone, children }: { tone: string; children: React.ReactNode }) {
  return (
    <View style={{ flex: 1, backgroundColor: '#0A0F12', overflow: 'hidden', paddingHorizontal: 28, paddingTop: 100, paddingBottom: 56, justifyContent: 'center' }}>
      <View style={{ position: 'absolute', width: 520, height: 520, borderRadius: 260, backgroundColor: tone, opacity: 0.22, top: -170, right: -190 }} />
      <View style={{ position: 'absolute', width: 380, height: 380, borderRadius: 190, backgroundColor: tone, opacity: 0.12, bottom: -150, left: -140 }} />
      {children}
    </View>
  );
}

function BigStat({ eyebrow, value, unit, decimals, line, tone, c, active }: { eyebrow: string; value: number; unit: string; decimals: number; line: string; tone: string; c: C; active: boolean }) {
  const v = useCountUp(value, active);
  return (
    <Backdrop tone={tone}>
      <View style={{ gap: 6 }}>
        <Text style={{ color: tone, fontFamily: fonts.label, fontSize: 14, letterSpacing: 1.6, textTransform: 'uppercase' }}>{eyebrow}</Text>
        <Text adjustsFontSizeToFit numberOfLines={1} style={{ color: c.ink, fontFamily: fonts.wordmark, fontSize: 112, lineHeight: 112, letterSpacing: -4 }}>{v.toFixed(decimals)}</Text>
        <Text style={{ color: c.ink, fontFamily: fonts.title, fontSize: 36 }}>{unit}</Text>
        <Text style={{ color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 18, lineHeight: 26, marginTop: 16 }}>{line}</Text>
      </View>
    </Backdrop>
  );
}

// First card: the whole route as one line that draws itself, every pin popping up in order.
function RouteCard({ recap, active, c, W, H }: { recap: Recap; active: boolean; c: C; W: number; H: number }) {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!active) return setT(0);
    const t0 = Date.now();
    const total = Math.min(6000, 2200 + recap.route.length * 450);
    const id = setInterval(() => {
      const k = Math.min(1, (Date.now() - t0) / total);
      setT(k);
      if (k >= 1) clearInterval(id);
    }, 40);
    return () => clearInterval(id);
  }, [active, recap.route.length]);

  const box = { w: W - 56, h: Math.min(H * 0.5, 420) };
  const pts = useMemo(() => {
    const r = recap.route;
    if (r.length === 0) return [];
    const lngs = r.map((p) => p.lng);
    const lats = r.map((p) => p.lat);
    const minX = Math.min(...lngs);
    const maxX = Math.max(...lngs);
    const minY = Math.min(...lats);
    const maxY = Math.max(...lats);
    const kx = Math.cos((((minY + maxY) / 2) * Math.PI) / 180);
    const spanX = Math.max((maxX - minX) * kx, 1e-5);
    const spanY = Math.max(maxY - minY, 1e-5);
    const s = Math.min((box.w - 40) / spanX, (box.h - 40) / spanY);
    const ox = (box.w - spanX * s) / 2;
    const oy = (box.h - spanY * s) / 2;
    return r.map((p) => ({ x: ox + (p.lng - minX) * kx * s, y: oy + (maxY - p.lat) * s, title: p.title, category: p.category }));
  }, [recap.route, box.w, box.h]);

  const n = pts.length;
  const reached = Math.min(n, Math.floor(t * n * 1.0001));
  const seg = Math.max(0, t * (n - 1));
  // Draw the line up to the current point, interpolating inside the last segment.
  let d = '';
  if (n > 0) {
    d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i <= Math.floor(seg); i++) d += ` L ${pts[i].x} ${pts[i].y}`;
    const i = Math.floor(seg);
    if (i < n - 1) {
      const f = seg - i;
      d += ` L ${pts[i].x + (pts[i + 1].x - pts[i].x) * f} ${pts[i].y + (pts[i + 1].y - pts[i].y) * f}`;
    }
  }
  const current = pts[Math.min(n - 1, Math.max(0, reached - 1))];

  return (
    <Backdrop tone={c.accent}>
      <View style={{ gap: 18 }}>
        <View style={{ gap: 4 }}>
          <Text style={{ color: c.accent, fontFamily: fonts.label, fontSize: 14, letterSpacing: 1.6, textTransform: 'uppercase' }}>Your route</Text>
          <Text style={{ color: c.ink, fontFamily: fonts.wordmark, fontSize: 38, lineHeight: 40, letterSpacing: -1 }}>Where you went, pin by pin</Text>
        </View>
        {n === 0 ? (
          <Text style={{ color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 17 }}>No pins on this trip yet.</Text>
        ) : (
          <View style={{ width: box.w, height: box.h, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' }}>
            <Svg width={box.w} height={box.h}>
              {n > 1 ? <Path d={pts.map((p, i) => `${i ? 'L' : 'M'} ${p.x} ${p.y}`).join(' ')} stroke="rgba(255,255,255,0.14)" strokeWidth={3} strokeDasharray="2 8" strokeLinecap="round" fill="none" /> : null}
              {n > 1 ? <Path d={d} stroke={c.accent} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" fill="none" /> : null}
              {pts.map((p, i) => {
                const pop = Math.max(0, Math.min(1, (t * n - i) * 2.5));
                if (pop <= 0) return null;
                const col = categoryColor(p.category);
                return (
                  <Circle key={i} cx={p.x} cy={p.y} r={4 + 9 * pop * (pop > 0.9 ? 1 : 1.15)} fill={col} stroke="#fff" strokeWidth={3} />
                );
              })}
            </Svg>
            {pts.map((p, i) => {
              const pop = Math.max(0, Math.min(1, (t * n - i) * 2.5));
              return pop > 0.5 ? (
                <Text key={i} style={{ position: 'absolute', left: p.x - 10, top: p.y - 9, width: 20, textAlign: 'center', color: '#0B0F12', fontFamily: fonts.wordmark, fontSize: 12 }}>{i + 1}</Text>
              ) : null;
            })}
          </View>
        )}
        <Text numberOfLines={1} style={{ color: c.ink, fontFamily: fonts.title, fontSize: 22, minHeight: 28 }}>{current ? `${reached}. ${current.title}` : ''}</Text>
      </View>
    </Backdrop>
  );
}

function TopSpot({ recap, c, url }: { recap: Recap; c: C; url?: string }) {
  const spot = recap.topSpot;
  return (
    <Backdrop tone="#EE5A8E">
      <View style={{ gap: 14 }}>
        <Text style={{ color: '#EE5A8E', fontFamily: fonts.label, fontSize: 14, letterSpacing: 1.6, textTransform: 'uppercase' }}>Most photographed</Text>
        {spot ? (
          <>
            {url ? <Image source={{ uri: url }} accessibilityLabel={`Photo from ${spot.title}`} style={{ width: '100%', height: 280, borderRadius: 28 }} /> : null}
            <Text style={{ color: c.ink, fontFamily: fonts.wordmark, fontSize: 44, lineHeight: 46, letterSpacing: -1.5 }}>{spot.title}</Text>
            <Text style={{ color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 18 }}>{spot.photos} {spot.photos === 1 ? 'photo' : 'photos'} taken here. You kept coming back to this one.</Text>
          </>
        ) : (
          <>
            <Text style={{ color: c.ink, fontFamily: fonts.wordmark, fontSize: 40, lineHeight: 42 }}>No photos yet</Text>
            <Text style={{ color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 18 }}>Add photos to your pins next time and your favourite spot shows up here.</Text>
          </>
        )}
      </View>
    </Backdrop>
  );
}

function Personality({ recap, c }: { recap: Recap; c: C }) {
  const tone = categoryColor(recap.personality.key);
  return (
    <Backdrop tone={tone}>
      <View style={{ gap: 14 }}>
        <Text style={{ color: tone, fontFamily: fonts.label, fontSize: 14, letterSpacing: 1.6, textTransform: 'uppercase' }}>Your trip personality</Text>
        <Text style={{ color: c.ink, fontFamily: fonts.wordmark, fontSize: 64, lineHeight: 64, letterSpacing: -2.5 }}>{recap.personality.title}</Text>
        <Text style={{ color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 19, lineHeight: 28 }}>{recap.personality.blurb}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
          {recap.types.map((k) => {
            const t = categories.find((x) => x.key === k)!;
            return (
              <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, backgroundColor: `${t.color}33`, borderWidth: 1, borderColor: t.color }}>
                <MaterialIcons name={t.icon} size={16} color={t.color} />
                <Text style={{ color: c.ink, fontFamily: fonts.label, fontSize: 14 }}>{t.label}</Text>
              </View>
            );
          })}
        </View>
      </View>
    </Backdrop>
  );
}

// Highlight reel: the top photos, one after another.
function Reel({ urls, c, active }: { urls: string[]; c: C; active: boolean }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!active || urls.length < 2) return setI(0);
    const id = setInterval(() => setI((x) => (x + 1) % urls.length), 1800);
    return () => clearInterval(id);
  }, [active, urls.length]);
  return (
    <Backdrop tone="#1CC8D8">
      <View style={{ gap: 14 }}>
        <Text style={{ color: '#1CC8D8', fontFamily: fonts.label, fontSize: 14, letterSpacing: 1.6, textTransform: 'uppercase' }}>Highlight reel</Text>
        {urls.length === 0 ? (
          <Text style={{ color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 18 }}>No photos on this trip. Add some to your pins and they play back here.</Text>
        ) : (
          <>
            <View style={{ height: 360, borderRadius: 28, overflow: 'hidden', backgroundColor: '#000' }}>
              {urls.map((u, k) => (
                <Image key={u} source={{ uri: u }} accessibilityLabel={`Trip photo ${k + 1}`} resizeMode="cover" style={{ position: 'absolute', width: '100%', height: '100%', opacity: k === i ? 1 : 0, transitionProperty: 'opacity', transitionDuration: '600ms' } as object} />
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center' }}>
              {urls.map((_, k) => (
                <View key={k} style={{ width: k === i ? 22 : 8, height: 8, borderRadius: 4, backgroundColor: k === i ? c.ink : 'rgba(255,255,255,0.3)' }} />
              ))}
            </View>
          </>
        )}
      </View>
    </Backdrop>
  );
}

function Summary({ title, recap, c, onShare, onDone, note }: { title: string; recap: Recap; c: C; onShare: () => void; onDone: () => void; note: string }) {
  const tone = categoryColor(recap.personality.key);
  const cell = (value: string, label: string) => (
    <View style={{ flex: 1, minWidth: '45%', padding: 14, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.07)' }}>
      <Text style={{ color: c.ink, fontFamily: fonts.wordmark, fontSize: 30, letterSpacing: -1 }}>{value}</Text>
      <Text style={{ color: c.onSheetVariant, fontFamily: fonts.label, fontSize: 12, letterSpacing: 0.8, textTransform: 'uppercase' }}>{label}</Text>
    </View>
  );
  return (
    <Backdrop tone={tone}>
      <View style={{ gap: 14, padding: 22, borderRadius: 32, backgroundColor: '#12181C', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ width: 26, height: 26, borderRadius: 8, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
            <MaterialIcons name="alt-route" size={16} color={c.onAccent} />
          </View>
          <Text style={{ color: c.ink, fontFamily: fonts.wordmark, fontSize: 16 }}>WayStory</Text>
        </View>
        <Text numberOfLines={2} style={{ color: c.ink, fontFamily: fonts.wordmark, fontSize: 36, lineHeight: 38, letterSpacing: -1 }}>{title}</Text>
        <Text style={{ color: tone, fontFamily: fonts.title, fontSize: 20 }}>{recap.personality.title}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {cell(distance(recap.km, 1).value, distance(recap.km).unit)}
          {cell(`${recap.hours}`, 'hours')}
          {cell(`${recap.pins}`, 'pins')}
          {cell(recap.plannedTotal ? `${recap.plannedDone}/${recap.plannedTotal}` : `${recap.days}`, recap.plannedTotal ? 'wishes ticked' : 'days')}
        </View>
      </View>
      <View style={{ gap: 10, marginTop: 18 }}>
        <Pressable accessibilityRole="button" onPress={onShare} style={{ minHeight: 54, borderRadius: 18, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accent }}>
          <MaterialIcons name="ios-share" size={22} color={c.onAccent} />
          <Text style={{ color: c.onAccent, fontFamily: fonts.label, fontSize: 17 }}>Share with friends</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onDone} style={{ minHeight: 50, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)' }}>
          <Text style={{ color: c.ink, fontFamily: fonts.label, fontSize: 16 }}>Done</Text>
        </Pressable>
        {note ? <Text accessibilityLiveRegion="polite" style={{ color: c.ink, textAlign: 'center', fontFamily: fonts.body, fontSize: 14 }}>{note}</Text> : null}
      </View>
    </Backdrop>
  );
}

import { Animated, PanResponder, Platform, Pressable, Text, View } from 'react-native';
import { ComponentProps, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { Glass } from './Glass';
import type { IconName } from './ui';
import { getSettings } from '../settings';
import { fonts, useColors, useShape } from '../theme';

export const TAB_BAR_HEIGHT = 68;
// Room the small handle takes while the bar is swiped away.
const HANDLE_HEIGHT = 12;

// Swipe the bar down to hide it; a handle stays at the bottom edge to swipe or tap it back.
let hidden = false;
const subs = new Set<() => void>();
const setHidden = (v: boolean) => {
  hidden = v;
  subs.forEach((f) => f());
};
export const useTabBarHidden = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => hidden);
// How much of the bottom the bar covers right now, for screens that place things above it.
export const useTabBarSpace = () => (useTabBarHidden() ? HANDLE_HEIGHT : TAB_BAR_HEIGHT);

type BottomTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const tabs: Record<string, { label: string; icon: IconName }> = {
  map: { label: 'Map', icon: 'explore' },
  trips: { label: 'Trips', icon: 'luggage' },
  profile: { label: 'Me', icon: 'person' },
  settings: { label: 'Settings', icon: 'tune' },
};

const native = Platform.OS !== 'web';
// A drag counts as a swipe once it is clearly vertical, so taps on the tabs still work.
const vertical = (_: unknown, g: { dx: number; dy: number }) => Math.abs(g.dy) > 8 && Math.abs(g.dy) > Math.abs(g.dx) * 1.5;

// Floating bar: the active tab grows a filled accent pill with its word; the others stay quiet icons.
export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const c = useColors();
  const shape = useShape();
  const insets = useSafeAreaInsets();
  const isHidden = useTabBarHidden();
  const away = TAB_BAR_HEIGHT + insets.bottom + 24;
  const y = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(y, { toValue: isHidden ? away : 0, duration: getSettings().reduceMotion ? 0 : 240, useNativeDriver: native }).start();
  }, [isHidden, away, y]);

  const bar = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: vertical,
        onMoveShouldSetPanResponder: vertical,
        onPanResponderMove: (_, g) => y.setValue(Math.max(0, g.dy)),
        onPanResponderRelease: (_, g) => {
          if (g.dy > 36 || g.vy > 0.5) setHidden(true);
          else Animated.spring(y, { toValue: 0, useNativeDriver: native }).start();
        },
        onPanResponderTerminate: () => Animated.spring(y, { toValue: 0, useNativeDriver: native }).start(),
      }),
    [y],
  );
  const handle = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: vertical,
        onPanResponderRelease: (_, g) => g.dy < -16 && setHidden(false),
      }),
    [],
  );

  return (
    <>
      <Animated.View
        {...bar.panHandlers}
        pointerEvents={isHidden ? 'none' : 'box-none'}
        accessibilityActions={[{ name: 'hide', label: 'Hide the tab bar' }]}
        onAccessibilityAction={() => setHidden(true)}
        style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + 10, alignItems: 'center', transform: [{ translateY: y }] }}
      >
        <Glass radius={shape.btn === 999 ? 36 : shape.card} style={{ width: '92%', maxWidth: 440, backgroundColor: c.glassSolid }}>
          <View style={{ height: TAB_BAR_HEIGHT, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, gap: 4 }}>
            {state.routes.map((route, i) => {
              const t = tabs[route.name];
              if (!t) return null;
              const on = state.index === i;
              return (
                <Pressable
                  key={route.key}
                  accessibilityRole="tab"
                  accessibilityLabel={t.label}
                  accessibilityState={{ selected: on }}
                  onPress={() => {
                    const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                    if (!on && !e.defaultPrevented) navigateToTab(route.key);
                  }}
                  style={({ hovered }: { pressed: boolean; hovered?: boolean }) =>
                    ({
                      flex: on ? 1.7 : 1,
                      height: 50,
                      borderRadius: shape.btn === 999 ? 25 : shape.tile,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      ...(on ? c.accentFill : { backgroundColor: hovered ? c.chip : 'transparent' }),
                      transitionProperty: 'flex-grow, background-color',
                      transitionDuration: '220ms',
                    }) as object
                  }
                >
                  <MaterialIcons name={t.icon} size={24} color={on ? c.onAccent : c.onSheetVariant} />
                  {on ? <Text style={{ color: c.onAccent, fontFamily: fonts.label, fontSize: 14 }}>{t.label}</Text> : null}
                </Pressable>
              );
            })}
          </View>
        </Glass>
      </Animated.View>
      {isHidden ? (
        <Pressable
          {...handle.panHandlers}
          accessibilityRole="button"
          accessibilityLabel="Show the tab bar"
          onPress={() => setHidden(false)}
          hitSlop={8}
          style={{ position: 'absolute', bottom: insets.bottom, alignSelf: 'center', width: 120, height: 32, alignItems: 'center', justifyContent: 'center' }}
        >
          <View style={{ width: 56, height: 6, borderRadius: 3, backgroundColor: c.ink, opacity: 0.75, boxShadow: '0 1px 4px rgba(0,0,0,0.45)' } as object} />
        </Pressable>
      ) : null}
    </>
  );
}

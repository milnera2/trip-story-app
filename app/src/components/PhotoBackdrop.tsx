import { memo, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { photos } from '../photos';

export const SLIDE_HOLD_MS = 5200;
const FADE_MS = 1200;

function Slide({ source, still }: { source: number; still: boolean }) {
  const opacity = useSharedValue(still ? 1 : 0);
  const zoom = useSharedValue(1);
  useEffect(() => {
    opacity.value = withTiming(1, { duration: still ? 0 : FADE_MS });
    if (!still) zoom.value = withTiming(1.1, { duration: SLIDE_HOLD_MS + FADE_MS * 2, easing: Easing.linear });
  }, [still, opacity, zoom]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ scale: zoom.value }] }));
  return <Animated.Image source={source} resizeMode="cover" style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }, style]} />;
}

// Full-screen photos that crossfade, with a slow zoom. Only the frame on screen and the one under it
// are mounted, so a long slideshow stays light. Still when reduced motion is on.
function PhotoBackdropBase({ onIndex }: { onIndex?: (i: number) => void }) {
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [prev, setPrev] = useState<number | null>(null);

  useEffect(() => {
    onIndex?.(index);
  }, [index, onIndex]);

  useEffect(() => {
    if (reduceMotion || photos.length < 2) return;
    const id = setInterval(() => {
      setIndex((i) => {
        setPrev(i);
        return (i + 1) % photos.length;
      });
    }, SLIDE_HOLD_MS);
    return () => clearInterval(id);
  }, [reduceMotion]);

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: '#0C1013' }]} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {prev !== null && prev !== index ? <Slide key={`p${prev}`} source={photos[prev]} still />: null}
      <Slide key={`c${index}`} source={photos[index]} still={!!reduceMotion} />
      {/* Left-to-right scrim keeps the headline readable; the right side stays dark enough for the form. */}
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="side" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#05080A" stopOpacity={0.78} />
            <Stop offset="0.5" stopColor="#05080A" stopOpacity={0.3} />
            <Stop offset="1" stopColor="#05080A" stopOpacity={0.72} />
          </LinearGradient>
          <LinearGradient id="vert" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#05080A" stopOpacity={0.5} />
            <Stop offset="0.3" stopColor="#05080A" stopOpacity={0} />
            <Stop offset="0.7" stopColor="#05080A" stopOpacity={0.05} />
            <Stop offset="1" stopColor="#05080A" stopOpacity={0.7} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width="100%" height="100%" fill="url(#side)" />
        <Rect x={0} y={0} width="100%" height="100%" fill="url(#vert)" />
      </Svg>
    </View>
  );
}

export const PhotoBackdrop = memo(PhotoBackdropBase);

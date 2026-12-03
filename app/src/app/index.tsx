import { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import Animated, { FadeIn, FadeInDown, ReduceMotion } from 'react-native-reanimated';
import { useSession } from '../auth';
import { AuthForm, Credentials } from '../components/AuthForm';
import { PhotoBackdrop, SLIDE_HOLD_MS } from '../components/PhotoBackdrop';
import { Snackbar } from '../components/controls';
import { categories } from '../categories';
import { photos } from '../photos';
import { supabase } from '../supabase';
import { ForceMode, colorsFor, fonts } from '../theme';
import { useSettings } from '../settings';

export default function Entry() {
  return (
    <ForceMode value="dark">
      <EntryScreen />
    </ForceMode>
  );
}

// The sign-in shows every kind of trip, so the chips under the headline are the real trip types.
const SHOWN_TYPES = categories.filter((k) => k.key !== 'place' && k.key !== 'stay' && k.key !== 'water');

function EntryScreen() {
  const { palette } = useSettings();
  const c = colorsFor('dark', palette);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const session = useSession();
  const [snack, setSnack] = useState<string | null>(null);
  const [slide, setSlide] = useState(0);
  const onIndex = useCallback((i: number) => setSlide(i), []);

  useEffect(() => {
    if (session.status === 'signedIn') router.replace('/map');
  }, [session.status, router]);

  const compact = height < 720;
  // Wide screens put the headline beside the form.
  const wide = width >= 860;

  const tell = (message: string) => {
    setSnack(message);
    setTimeout(() => setSnack(null), 5000);
  };

  const onSubmit = async ({ mode, name, email, password }: Credentials) => {
    if (mode === 'signUp') {
      const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { name } } });
      if (error) return tell(error.message);
      // No session means the project wants the email confirmed first.
      if (!data.session) tell('Check your email to confirm your account, then sign in.');
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) tell(error.message);
    // On success the session listener in useSession sends you to /map.
  };

  const shadow = { textShadowColor: 'rgba(0,0,0,0.55)', textShadowRadius: 18, textShadowOffset: { width: 0, height: 2 } } as const;

  const brand = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-8deg' }] }}>
        <MaterialIcons name="alt-route" size={24} color={c.onAccent} />
      </View>
      <Text maxFontSizeMultiplier={1.2} accessibilityRole="header" style={{ color: c.ink, fontFamily: fonts.wordmark, fontSize: 26, letterSpacing: -0.5, ...shadow }}>
        WayStory
      </Text>
    </View>
  );

  const headline = (
    <View style={{ gap: compact ? 10 : 18 }}>
      <Text
        maxFontSizeMultiplier={1.15}
        style={{ color: c.ink, fontFamily: fonts.wordmark, fontSize: wide ? 88 : compact ? 38 : 52, lineHeight: wide ? 86 : compact ? 40 : 52, letterSpacing: wide ? -3 : -1.5, ...shadow }}
      >
        {'Go anywhere.\nKeep the story.'}
      </Text>
      {!compact && (
        <Text maxFontSizeMultiplier={1.2} style={{ color: c.ink, opacity: 0.92, fontFamily: fonts.body, fontSize: wide ? 21 : 17, lineHeight: wide ? 30 : 24, maxWidth: 520, ...shadow }}>
          City breaks, road trips, food crawls, desert nights, snow days. Pin the places, map the route, share the story.
        </Text>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, maxWidth: 560 }}>
        {SHOWN_TYPES.map((k) => (
          <View key={k.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, backgroundColor: 'rgba(8,12,15,0.55)', borderWidth: 1, borderColor: `${k.color}99` }}>
            <MaterialIcons name={k.icon} size={16} color={k.color} />
            <Text style={{ color: c.ink, fontFamily: fonts.label, fontSize: 13 }}>{k.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );

  // No box: the form sits straight on the photo, over the scrim, with a hairline accent above it.
  const form = (
    <Animated.View entering={FadeInDown.delay(250).duration(600).reduceMotion(ReduceMotion.System)} style={{ width: '100%', maxWidth: 400, gap: 18 }}>
      <View style={{ width: 44, height: 4, borderRadius: 2, backgroundColor: c.accent }} />
      <AuthForm onSubmit={onSubmit} compact={compact} />
    </Animated.View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <PhotoBackdrop onIndex={onIndex} />
      {session.status === 'signedOut' && (
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }} enabled={Platform.OS !== 'web'}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 56, paddingHorizontal: 24 }}
            showsVerticalScrollIndicator={false}
          >
            <Animated.View entering={FadeIn.duration(500).reduceMotion(ReduceMotion.System)}>{brand}</Animated.View>
            {wide ? (
              <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', maxWidth: 1180, alignSelf: 'center', gap: 72 }}>
                <View style={{ flex: 1 }}>{headline}</View>
                {form}
              </View>
            ) : (
              <View style={{ flex: 1, gap: 28, paddingTop: 28 }}>
                {headline}
                <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>{form}</View>
              </View>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      )}
      {/* Slideshow progress: one segment per photo, the current one fills while it is on screen. */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 24, right: 24, bottom: insets.bottom + 22, flexDirection: 'row', gap: 4, maxWidth: 1180, alignSelf: 'center', width: '100%' }}>
        {photos.map((_, i) => (
          <View key={i} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.22)', overflow: 'hidden' }}>
            <View
              key={i === slide ? `on${slide}` : `off${i}`}
              style={
                {
                  height: 3,
                  width: i < slide ? '100%' : '0%',
                  backgroundColor: c.ink,
                  ...(i === slide ? { animationName: [{ from: { width: '0%' }, to: { width: '100%' } }], animationDuration: `${SLIDE_HOLD_MS}ms`, animationTimingFunction: 'linear', animationFillMode: 'forwards' } : null),
                } as object
              }
            />
          </View>
        ))}
      </View>
      <Snackbar message={snack} onClose={() => setSnack(null)} />
    </View>
  );
}

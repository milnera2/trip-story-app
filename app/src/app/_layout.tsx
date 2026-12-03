import { View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { InstrumentSans_400Regular, InstrumentSans_500Medium, InstrumentSans_600SemiBold } from '@expo-google-fonts/instrument-sans';
import { BricolageGrotesque_700Bold, BricolageGrotesque_800ExtraBold } from '@expo-google-fonts/bricolage-grotesque';
import { TripsProvider } from '../store';
import { useColors } from '../theme';
import { useSettings } from '../settings';
import { CharacterRenderer } from '../characterImage';
import { usePageTiming } from '../analytics';

const sheet = { presentation: 'transparentModal', animation: 'fade', contentStyle: { backgroundColor: 'transparent' } } as const;

export default function RootLayout() {
  const c = useColors();
  const { textSize } = useSettings();
  // Bigger text scales the whole app. Web uses CSS zoom; phones follow the system font size already.
  const zoom = { normal: 1, large: 1.15, xl: 1.3 }[textSize];
  usePageTiming();
  const [loaded] = useFonts({
    InstrumentSans_400Regular,
    InstrumentSans_500Medium,
    InstrumentSans_600SemiBold,
    BricolageGrotesque_700Bold,
    BricolageGrotesque_800ExtraBold,
  });

  if (!loaded) return <View style={{ flex: 1, backgroundColor: c.page }} />;

  return (
    <SafeAreaProvider style={{ zoom } as object}>
      <StatusBar style={c.mode === 'dark' ? 'light' : 'dark'} />
      <TripsProvider>
        <Stack screenOptions={{ headerShown: false, animation: 'fade', contentStyle: { backgroundColor: c.page } }}>
          <Stack.Screen name="add-stop" options={sheet} />
          <Stack.Screen name="new-trip" options={sheet} />
          <Stack.Screen name="switch-trip" options={sheet} />
          <Stack.Screen name="admin" options={{ animation: 'slide_from_right' }} />
        </Stack>
      </TripsProvider>
      <CharacterRenderer />
    </SafeAreaProvider>
  );
}

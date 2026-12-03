import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { SafeAreaInsetsContext, type EdgeInsets } from 'react-native-safe-area-context';
import { TripMap } from '../components/TripMap';
import type { TripMapProps } from '../components/TripMap.types';
import { getSettings, updateSettings, useSettings, type Settings } from '../settings';
import { useColors } from '../theme';

// The map page the phone app shows in a WebView (see TripMap.tsx). The app sends the map's props,
// its settings and the safe-area insets; taps and setting changes go back as messages.
type FromApp = { type: 'props'; props: TripMapProps; has: string[]; settings: Settings; insets: EdgeInsets; geoState: string };

const post = (m: object) => (window as unknown as { ReactNativeWebView?: { postMessage: (s: string) => void } }).ReactNativeWebView?.postMessage(JSON.stringify(m));
// Text size is handled by the phone itself, so it is never copied in or out.
const shared = (s: Settings) => JSON.stringify({ ...s, textSize: 'normal' });

export default function EmbedMap() {
  const c = useColors();
  const settings = useSettings();
  const [msg, setMsg] = useState<FromApp | null>(null);
  const fromApp = useRef('');

  useEffect(() => {
    (window as unknown as { __fromApp: (m: FromApp) => void }).__fromApp = (m) => {
      if (m.type !== 'props') return;
      (window as unknown as { __geoState: string }).__geoState = m.geoState;
      const s = shared(m.settings);
      if (s !== fromApp.current) {
        fromApp.current = s;
        if (s !== shared(getSettings())) updateSettings(JSON.parse(s));
      }
      setMsg(m);
    };
    post({ type: 'ready' });
  }, []);

  // Changes made on the map (time of day, map style, top-down) are saved in the app too.
  useEffect(() => {
    const s = shared(settings);
    if (fromApp.current && s !== fromApp.current) {
      fromApp.current = s;
      const { textSize: _skip, ...rest } = JSON.parse(s) as Settings;
      post({ type: 'settings', settings: rest });
    }
  }, [settings]);

  if (!msg) return <View style={{ flex: 1, backgroundColor: '#050B18' }} />;
  const cb = (name: string) => (msg.has.includes(name) ? (...args: unknown[]) => post({ type: 'cb', name, args: args.map((a) => (a && typeof a === 'object' && 'nativeEvent' in a ? null : a)) }) : undefined);
  return (
    <SafeAreaInsetsContext.Provider value={msg.insets}>
      <View style={{ flex: 1, backgroundColor: c.page }}>
        <TripMap
          {...msg.props}
          onSelect={cb('onSelect')}
          onLongPress={cb('onLongPress')}
          onRecord={cb('onRecord')}
          onNewTrip={cb('onNewTrip')}
          onDrawer={cb('onDrawer')}
          onAutoStart={cb('onAutoStart')}
          onTypeFilter={cb('onTypeFilter')}
          onAddPlace={cb('onAddPlace')}
          onEditPin={cb('onEditPin')}
          onDeletePin={cb('onDeletePin')}
        />
      </View>
    </SafeAreaInsetsContext.Provider>
  );
}

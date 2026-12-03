import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { embedUrl } from '../embedUrl';
import * as Location from 'expo-location';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, useColors } from '../theme';
import { updateSettings, useSettings } from '../settings';
import type { TripMapProps } from './TripMap.types';

export type { MapStop, TripMapProps } from './TripMap.types';

// Phones show the same 3D map as the browser: the web build's /embed-map page runs inside a WebView,
// gets its data from these props and sends taps back as messages. Expo Go has no native MapLibre.
const PAGE = embedUrl('embed-map');

// react-native-webview 14's prop types resolve to never against React Native 0.88's types; the props are checked by hand.
const Web = WebView as unknown as React.ComponentType<Record<string, unknown> & { ref?: React.Ref<WebView> }>;

const CALLBACKS =['onSelect', 'onLongPress', 'onRecord', 'onNewTrip', 'onDrawer', 'onAutoStart', 'onTypeFilter', 'onAddPlace', 'onEditPin', 'onDeletePin'] as const;

// The page is plain http in development, where browsers turn geolocation off, so the WebView's
// navigator.geolocation is replaced by one that asks the app for fixes from expo-location.
const GEO_SHIM = `(function(){
  var watchers = {}, next = 1;
  var post = function(m){ window.ReactNativeWebView.postMessage(JSON.stringify(m)); };
  window.__geoFix = function(pos){ Object.keys(watchers).forEach(function(k){ watchers[k].ok(pos); }); };
  window.__geoErr = function(code){ Object.keys(watchers).forEach(function(k){ var e = watchers[k].err; if (e) e({ code: code, message: code === 1 ? 'denied' : 'unavailable' }); }); };
  var geo = {
    watchPosition: function(ok, err){ var id = next++; watchers[id] = { ok: ok, err: err }; post({ type: 'geo-watch' }); return id; },
    clearWatch: function(id){ delete watchers[id]; if (!Object.keys(watchers).length) post({ type: 'geo-clear' }); },
    getCurrentPosition: function(ok, err){ var id = geo.watchPosition(function(p){ geo.clearWatch(id); ok(p); }, function(e){ geo.clearWatch(id); if (err) err(e); }); }
  };
  Object.defineProperty(navigator, 'geolocation', { value: geo, configurable: true });
  var q = navigator.permissions && navigator.permissions.query ? navigator.permissions.query.bind(navigator.permissions) : null;
  var perms = { query: function(d){ return d && d.name === 'geolocation' ? Promise.resolve({ state: window.__geoState || 'prompt' }) : q ? q(d) : Promise.reject(new Error('unsupported')); } };
  Object.defineProperty(navigator, 'permissions', { value: perms, configurable: true });
})(); true;`;

export function TripMap(props: TripMapProps) {
  const c = useColors();
  const settings = useSettings();
  const insets = useSafeAreaInsets();
  const web = useRef<WebView>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [geoState, setGeoState] = useState<string>('prompt');
  const watch = useRef<Location.LocationSubscription | null>(null);
  const latest = useRef(props);
  latest.current = props;

  useEffect(() => {
    Location.getForegroundPermissionsAsync().then((p) => setGeoState(p.granted ? 'granted' : p.canAskAgain ? 'prompt' : 'denied')).catch(() => {});
    return () => watch.current?.remove();
  }, []);

  const send = (msg: object) => web.current?.injectJavaScript(`window.__fromApp && window.__fromApp(${JSON.stringify(msg)}); true;`);

  // Everything except the callbacks goes to the page; for callbacks it only learns which exist,
  // because some buttons (Drop pin, New trip, the filters) only show when their callback is set.
  const { stops, selectedId, people, tracks, recording, typeFilter, controlsTop, topInset, bottomInset } = props;
  const has = CALLBACKS.filter((k) => props[k]);
  useEffect(() => {
    if (ready) send({ type: 'props', props: { stops, selectedId, people, tracks, recording, typeFilter, controlsTop, topInset, bottomInset }, has, settings, insets, geoState });
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const startWatch = async () => {
    if (watch.current) return;
    const p = await Location.requestForegroundPermissionsAsync().catch(() => null);
    setGeoState(p?.granted ? 'granted' : 'denied');
    if (!p?.granted) return web.current?.injectJavaScript('window.__geoErr && window.__geoErr(1); true;');
    try {
      watch.current = await Location.watchPositionAsync(
        { accuracy: settings.batterySaver ? Location.Accuracy.Balanced : Location.Accuracy.BestForNavigation, distanceInterval: 1, timeInterval: 1000 },
        (l) => {
          const coords = { latitude: l.coords.latitude, longitude: l.coords.longitude, accuracy: l.coords.accuracy ?? 30, heading: l.coords.heading ?? null, speed: l.coords.speed ?? null, altitude: l.coords.altitude ?? null, altitudeAccuracy: null };
          web.current?.injectJavaScript(`window.__geoFix && window.__geoFix(${JSON.stringify({ coords, timestamp: l.timestamp })}); true;`);
        },
      );
    } catch {
      web.current?.injectJavaScript('window.__geoErr && window.__geoErr(2); true;');
    }
  };

  const onMessage = (e: WebViewMessageEvent) => {
    let m: { type: string; name?: string; args?: unknown[]; settings?: object };
    try {
      m = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    if (m.type === 'ready') setReady(true);
    else if (m.type === 'cb' && m.name && (CALLBACKS as readonly string[]).includes(m.name)) (latest.current[m.name as (typeof CALLBACKS)[number]] as ((...a: unknown[]) => void) | undefined)?.(...(m.args ?? []));
    else if (m.type === 'settings' && m.settings) updateSettings(m.settings);
    else if (m.type === 'geo-watch') startWatch();
    else if (m.type === 'geo-clear') {
      watch.current?.remove();
      watch.current = null;
    }
  };

  if (failed) {
    return (
      <View style={{ flex: 1, backgroundColor: c.page, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 }}>
        <Text style={{ color: c.ink, fontFamily: fonts.title, fontSize: 20, textAlign: 'center' }}>The map could not load</Text>
        <Text style={{ color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 15, textAlign: 'center' }}>Check your connection and try again.</Text>
        <Pressable accessibilityRole="button" onPress={() => { setFailed(false); setReady(false); }} style={{ minHeight: 48, paddingHorizontal: 20, borderRadius: 24, backgroundColor: c.accent, justifyContent: 'center' }}>
          <Text style={{ color: c.onAccent, fontFamily: fonts.body, fontSize: 16 }}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <Web
      ref={web}
      source={{ uri: PAGE }}
      originWhitelist={['*']}
      injectedJavaScriptBeforeContentLoaded={GEO_SHIM}
      onMessage={onMessage}
      onError={() => setFailed(true)}
      onHttpError={(e: { nativeEvent: { statusCode: number } }) => e.nativeEvent.statusCode >= 500 && setFailed(true)}
      onContentProcessDidTerminate={() => web.current?.reload()}
      onRenderProcessGone={() => web.current?.reload()}
      onLoadStart={() => setReady(false)}
      javaScriptEnabled
      domStorageEnabled
      allowsInlineMediaPlayback
      bounces={false}
      overScrollMode="never"
      setSupportMultipleWindows={false}
      style={{ flex: 1, backgroundColor: '#050B18' }}
      containerStyle={{ backgroundColor: '#050B18' }}
    />
  );
}

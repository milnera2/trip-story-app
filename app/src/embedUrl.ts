import Constants from 'expo-constants';

// Pages of the web build that the phone app shows in a WebView (the 3D map, the character renderer).
// In development they come from the dev server; a release build uses EXPO_PUBLIC_WEB_URL.
export function embedUrl(page: string) {
  const host = Constants.expoConfig?.hostUri;
  // A LAN address carries a port and is plain http; a tunnel (expo start --tunnel) is a bare https host.
  const base = __DEV__ && host ? `${/:\d+$/.test(host) ? 'http' : 'https'}://${host}` : (process.env.EXPO_PUBLIC_WEB_URL ?? 'https://milnera2.github.io/trip-story-app/waystory');
  return `${base.replace(/\/$/, '')}/${page}`;
}

import { useEffect } from 'react';
import { View } from 'react-native';
import { characterImage } from '../characterImage';
import type { CharacterId } from '../characters';

// Renders 3D characters for the phone app, which shows this page in a hidden WebView (see characterImage.tsx).
const post = (m: object) => (window as unknown as { ReactNativeWebView?: { postMessage: (s: string) => void } }).ReactNativeWebView?.postMessage(JSON.stringify(m));

export default function EmbedCharacter() {
  useEffect(() => {
    (window as unknown as { __render: (key: string) => void }).__render = (key) => {
      const i = key.indexOf(':');
      characterImage(key.slice(0, i) as CharacterId, key.slice(i + 1)).then((uri) => post({ type: 'char', key, uri }), () => post({ type: 'char', key, uri: null }));
    };
    post({ type: 'ready' });
  }, []);
  return <View />;
}

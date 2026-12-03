import { useRef } from 'react';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { embedUrl } from './embedUrl';
import type { CharacterId } from './characters';

// Phones have no three.js renderer, so a hidden WebView runs the web one (/embed-character) and
// sends each character back as a PNG data URL. <CharacterRenderer /> is mounted once in the root layout.
const Web = WebView as unknown as React.ComponentType<Record<string, unknown> & { ref?: React.Ref<WebView> }>;
const cache = new Map<string, Promise<string | null>>();
const waiting = new Map<string, (uri: string | null) => void>();
let send: ((key: string) => void) | null = null;
const queued = new Set<string>();

export function characterImage(id: CharacterId, color: string): Promise<string | null> {
  const key = `${id}:${color}`;
  let hit = cache.get(key);
  if (!hit) {
    hit = new Promise<string | null>((ok) => waiting.set(key, ok)).then((uri) => {
      if (!uri) cache.delete(key);
      return uri;
    });
    cache.set(key, hit);
    if (send) send(key);
    else queued.add(key);
  }
  return hit;
}

export function CharacterRenderer() {
  const web = useRef<WebView>(null);
  const onMessage = (e: WebViewMessageEvent) => {
    let m: { type: string; key?: string; uri?: string | null };
    try {
      m = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    if (m.type === 'ready') {
      send = (key) => web.current?.injectJavaScript(`window.__render && window.__render(${JSON.stringify(key)}); true;`);
      queued.forEach((k) => send?.(k));
      queued.clear();
    } else if (m.type === 'char' && m.key) {
      waiting.get(m.key)?.(m.uri ?? null);
      waiting.delete(m.key);
    }
  };
  return (
    <Web
      ref={web}
      source={{ uri: embedUrl('embed-character') }}
      onMessage={onMessage}
      onLoadStart={() => { send = null; }}
      onContentProcessDidTerminate={() => web.current?.reload()}
      onRenderProcessGone={() => web.current?.reload()}
      javaScriptEnabled
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      style={{ width: 2, height: 2, opacity: 0 }}
      containerStyle={{ position: 'absolute', left: 0, top: 0, width: 2, height: 2, opacity: 0 }}
    />
  );
}

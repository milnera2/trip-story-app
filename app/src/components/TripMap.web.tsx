import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { MaterialIcons } from '@expo/vector-icons';
import { getSettings, updateSettings, useSettings } from '../settings';
import { fonts, useColors, useShape } from '../theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { smooth } from '../geo';
import { characterImage } from '../characterImage';
import { LiveCharacter, MOTION_WORDS, motionFor, type Motion } from '../characterLive.web';
import { parseAvatar } from '../characters';
import { useAvatarImage } from '../useAvatarImage';
import { Chip, Panel, SearchField, TileButton } from './ui';
import { NearbyCard, Place } from './NearbyCard';
import { PlaceSearch } from './PlaceSearch';
import { Tod, applyMapStyle, paintMap, style, todForHour } from './mapStyle';
import { categories, categoryColor, categoryIcon } from '../categories';
import { replayTimer } from '../analytics';
import type { MapStop, TripMapProps } from './TripMap.types';

export type { MapStop, TripMapProps } from './TripMap.types';

const css = `
.maplibregl-ctrl-attrib{background:var(--wt-glass)!important;color:var(--wt-ink)!important;border-radius:10px;font:11px 'InstrumentSans_500Medium',sans-serif}
.maplibregl-ctrl-attrib a{color:var(--wt-link)!important}
.maplibregl-ctrl-attrib:not([open]) .maplibregl-ctrl-attrib-inner{display:none}
.maplibregl-canvas{outline:none}
.wt-pin{position:relative;width:40px;height:52px;padding:0;border:0;background:none;cursor:pointer;touch-action:manipulation}
.wt-pin-body{position:absolute;inset:0;transform-origin:50% 100%;transition:transform .2s ease;filter:drop-shadow(0 6px 5px rgba(0,0,0,.4))}
.wt-pin svg{position:absolute;inset:0;width:40px;height:52px;overflow:visible}
.wt-pin-shape{fill:var(--c);stroke:#fff;stroke-width:2.5}
.wt-pin-dot{fill:rgba(255,255,255,.95)}
.wt-pin-label{position:absolute;left:0;right:0;top:9px;text-align:center;font:700 15px/20px 'BricolageGrotesque_700Bold',sans-serif;color:#14181c}
.wt-pin[data-plan="1"] .wt-pin-shape{fill:var(--wt-glass);stroke:var(--c);stroke-dasharray:5 3}
.wt-pin[data-plan="1"] .wt-pin-dot{fill:none}
.wt-pin[data-plan="1"] .wt-pin-label{color:var(--c);font-size:17px}
.wt-pin[data-plan="1"][data-on="1"] .wt-pin-shape{fill:var(--c);stroke:#fff;stroke-dasharray:none}
.wt-pin[data-plan="1"][data-on="1"] .wt-pin-label{color:#14181c}
.wt-pin-shadow{position:absolute;left:50%;bottom:-3px;width:16px;height:6px;margin-left:-8px;border-radius:50%;background:rgba(0,0,0,.4);filter:blur(1.5px)}
.wt-pin:hover .wt-pin-body{transform:translateY(-3px)}
.wt-pin[data-on="1"] .wt-pin-body{transform:translateY(-4px) scale(1.18)}
.wt-pin:focus-visible{outline:none}
.wt-draft{cursor:grab}.wt-draft:active{cursor:grabbing}
.maplibregl-marker.wt-draft{z-index:5}
.wt-pin:focus-visible .wt-pin-shape{stroke:var(--wt-link);stroke-width:3.5}
.wt-pin[data-new="1"] .wt-pin-body{animation:wt-drop .6s cubic-bezier(.3,.9,.4,1) both}
.wt-pin[data-new="1"] .wt-pin-shadow{animation:wt-land .6s ease-out both}
@keyframes wt-drop{0%{transform:translateY(-70px);opacity:0}50%{transform:translateY(0) scale(1.08,.84);opacity:1}72%{transform:translateY(-9px) scale(.97,1.04)}100%{transform:none}}
@keyframes wt-land{0%{transform:scale(.2);opacity:0}50%{transform:scale(1.2);opacity:1}100%{transform:none}}
.wt-cluster{min-width:46px;height:46px;padding:0 8px;border-radius:23px;display:grid;place-items:center;cursor:pointer;background:var(--wt-pin);color:var(--wt-onpin);
  font:700 17px 'BricolageGrotesque_800ExtraBold',sans-serif;border:3px solid rgba(255,255,255,.9);
  box-shadow:0 0 0 6px color-mix(in srgb,var(--wt-pin) 30%,transparent),0 10px 20px rgba(0,0,0,.4);transition:transform .2s ease}
.wt-cluster:hover{transform:scale(1.08)}
.wt-friend{display:flex;flex-direction:column;align-items:center;gap:3px;pointer-events:none}
.wt-face{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:var(--wt-glass) center/cover;border:3px solid var(--ring);
  font:600 16px 'BricolageGrotesque_700Bold',sans-serif;color:var(--wt-ink);box-shadow:0 6px 14px rgba(0,0,0,.35)}
.wt-face[data-char]{position:relative;width:60px;height:60px;border:0;border-radius:0;background-color:transparent;background-size:contain;background-repeat:no-repeat;background-position:center;box-shadow:none;filter:drop-shadow(0 5px 4px rgba(0,0,0,.4))}
.wt-face[data-char]::after{content:'';position:absolute;left:14%;right:14%;bottom:-3px;height:9px;border-radius:50%;background:var(--ring);opacity:.6;z-index:-1}
.wt-avatar[data-char]{left:12px;top:6px;width:72px;height:72px;border:0;border-radius:0;background-color:transparent;background-size:contain;background-repeat:no-repeat;background-position:center;box-shadow:none;filter:drop-shadow(0 5px 4px rgba(0,0,0,.45))}
.wt-live{position:absolute;left:50%;top:50%;width:120px;height:120px;transform:translate(-50%,-58%);pointer-events:none}
.wt-face .wt-live{width:96px;height:96px}
.wt-face[data-char]:has(.wt-live)::after{bottom:4px}
.wt-tag{font:600 12px 'InstrumentSans_600SemiBold',sans-serif;color:var(--wt-ink);background:var(--wt-glass);border:1px solid var(--wt-edge);border-radius:10px;padding:1px 7px;max-width:90px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wt-me{position:relative;width:96px;height:96px;pointer-events:none}
.wt-cone{position:absolute;inset:0;background:conic-gradient(from -28deg,color-mix(in srgb,var(--wt-pin) 65%,transparent) 0 56deg,transparent 56deg 360deg);
  -webkit-mask:radial-gradient(circle,transparent 12px,#000 14px,transparent 48px);mask:radial-gradient(circle,transparent 12px,#000 14px,transparent 48px)}
.wt-halo{position:absolute;left:34px;top:34px;width:28px;height:28px;border-radius:50%;background:color-mix(in srgb,var(--wt-pin) 40%,transparent);animation:wt-pulse 2s ease-out infinite}
.wt-shadow{position:absolute;left:36px;top:52px;width:24px;height:10px;border-radius:50%;background:rgba(0,0,0,.4);filter:blur(3px)}
.wt-avatar{position:absolute;left:24px;top:24px;width:48px;height:48px;box-sizing:border-box;padding:0;border-radius:50%;background:var(--wt-pin) center/cover;pointer-events:auto;cursor:pointer;touch-action:manipulation;
  display:grid;place-items:center;color:var(--wt-onpin);font:700 13px 'InstrumentSans_600SemiBold',sans-serif;
  border:3px solid #fff;box-shadow:0 0 18px color-mix(in srgb,var(--wt-pin) 85%,transparent),0 4px 8px rgba(0,0,0,.45)}
.wt-avatar:focus-visible{outline:3px solid var(--wt-link);outline-offset:3px}
@keyframes wt-pulse{0%{transform:scale(.8);opacity:.9}100%{transform:scale(2.4);opacity:0}}
@media (prefers-reduced-motion:reduce){.wt-halo,.wt-pin-body,.wt-pin-shadow{animation:none!important}}
`;

const reduced = () => getSettings().reduceMotion || (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

// Metres between two points and the compass bearing from a to b (small distances only).
function move(a: [number, number], b: [number, number]) {
  const k = 111320;
  const dx = (b[0] - a[0]) * k * Math.cos((a[1] * Math.PI) / 180);
  const dy = (b[1] - a[1]) * k;
  return { metres: Math.hypot(dx, dy), bearing: ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360 };
}

function circle([lng, lat]: [number, number], radius: number) {
  const ring = Array.from({ length: 49 }, (_, i) => {
    const t = (i / 48) * 2 * Math.PI;
    return [lng + (radius * Math.sin(t)) / (111320 * Math.cos((lat * Math.PI) / 180)), lat + (radius * Math.cos(t)) / 111320];
  });
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } } as const;
}

const emptyLine = { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [] } } as const;
type Status = 'off' | 'wait' | 'on' | 'blocked';

export function TripMap(props: TripMapProps) {
  const { stops, selectedId, onSelect, onLongPress, controlsTop, topInset, bottomInset, people, tracks, onRecord, recording = false, onNewTrip, typeFilter = [], onTypeFilter } = props;
  const c = useColors();
  const shapeCard = useShape().card;
  const settings = useSettings();
  const host = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const ready = useRef(false);
  const markers = useRef<maplibregl.Marker[]>([]);
  const seenPins = useRef(new Set<string>());
  const [status, setStatus] = useState<Status>('off');
  const [following, setFollowing] = useState(false);
  const [hint, setHint] = useState('');
  const crew = useRef<Map<string, maplibregl.Marker>>(new Map());
  const liveMe = useRef<LiveCharacter | null>(null);
  const perchAt = useRef({ me: 0, crew: 0 });
  const liveCrew = useRef<Map<string, LiveCharacter>>(new Map());
  const crewMotion = useRef<Map<string, { motion: Motion; bearing: number | null }>>(new Map());
  // Latest props for handlers that were attached once.
  const [hour, setHour] = useState(() => new Date().getHours());
  useEffect(() => {
    const id = setInterval(() => setHour(new Date().getHours()), 60000);
    return () => clearInterval(id);
  }, []);
  const tod: Tod = settings.timeOfDay === 'auto' ? todForHour(hour) : settings.timeOfDay;
  const [panel, setPanel] = useState<'none' | 'replay'>('none');
  const panelRef = useRef(panel);
  panelRef.current = panel;
  // Side drawers keep the map clean: Explore (nearby + trip types) slides in from the left, Map tools from the right.
  const [side, setSide] = useState<'none' | 'left' | 'right'>('none');
  const sideRef = useRef(side);
  sideRef.current = side;
  const [tab, setTab] = useState<'nearby' | 'types'>('nearby');
  // A pin you are still placing: it sits on the map and can be dragged until you save it.
  const [draft, setDraft] = useState<{ lat: number; lng: number; title?: string; category?: string } | null>(null);
  const draftMarker = useRef<maplibregl.Marker | null>(null);
  useEffect(() => {
    props.onDrawer?.(side !== 'none' || !!draft);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [side, !!draft]);
  const [nearbyAt, setNearbyAt] = useState<[number, number] | null>(null);
  const [suggestion, setSuggestion] = useState<Place | null>(null);
  // The My pins list in Map tools: a filter for long lists, and which row is asking "delete?".
  const [pinQuery, setPinQuery] = useState('');
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [gallery, setGallery] = useState<MapStop[] | null>(null);
  const [replayUi, setReplayUi] = useState<{ phase: 'intro' | 'run' | 'outro' | 'done'; playing: boolean; progress: number; speed: number } | null>(null);
  const live = useRef({ stops, onSelect, onLongPress, topInset, bottomInset, settings, tod, pin: c.pin, onRecord, recording, people, tracks, onAutoStart: props.onAutoStart });
  live.current = { stops, onSelect, onLongPress, topInset, bottomInset, settings, tod, pin: c.pin, onRecord, recording, people, tracks, onAutoStart: props.onAutoStart };
  const lastSig = useRef('');
  const nearbyRef = useRef<[number, number] | null>(null);
  nearbyRef.current = nearbyAt;
  const insets = useSafeAreaInsets();
  const rp = useRef({ active: false, pts: [] as [number, number][], cum: [] as number[], total: 0, t: 0, playing: true, speed: 1, raf: 0, bearing: 0, timer: 0 as unknown as ReturnType<typeof setTimeout>, zoom: 14 });
  // Watch time for the admin panel: from Play until the flyover ends, is closed, or the map goes away.
  const watched = useRef(replayTimer('flyover')).current;
  // Player state read by the animation loop.
  const me = useRef({
    target: null as [number, number] | null,
    shown: null as [number, number] | null,
    heading: null as number | null,
    accuracy: 0,
    trail: [] as [number, number][],
    following: false,
    manualBearing: false,
    flying: false,
    marker: null as maplibregl.Marker | null,
    cone: null as HTMLElement | null,
    watch: null as number | null,
    followOnFix: false,
    pendingFix: null as GeolocationPosition | null,
    lastSaved: null as [number, number] | null,
    fast: 0,
    // Smoothed speed in m/s and the way of moving it implies, for the animated character.
    speed: 0,
    motion: 'idle' as Motion,
    lastFixAt: 0,
  });

  const setFollow = (on: boolean) => {
    me.current.following = on;
    setFollowing(on);
    // Following you turns the Nearby card on, so hotels, food and things to do are one glance away.
    if (on && live.current.settings.nearbyAuto && me.current.shown && sideRef.current === 'none' && panelRef.current === 'none') {
      setNearbyAt([me.current.shown[1], me.current.shown[0]]);
      setTab('nearby');
      setSide('left');
    }
  };

  const applySettings = () => {
    const m = map.current;
    if (!m || !ready.current) return;
    const s = live.current.settings;
    m.setLayoutProperty('buildings', 'visibility', s.buildings3d && !s.topDown ? 'visible' : 'none');
    m.setLayoutProperty('trail-line', 'visibility', s.trail && !live.current.recording ? 'visible' : 'none');
    m.setTerrain(s.terrain3d && !s.topDown && s.mapStyle !== 'minimal' ? { source: 'dem', exaggeration: 1.3 } : null);
    applyMapStyle(m, s.mapStyle, s.buildings3d && !s.topDown);
  };

  // Photo, 3D character or initial. Characters render asynchronously, so the element remembers which one it is waiting for.
  const paintFace = (face: HTMLElement, avatar: string | null, name: string) => {
    const key = `${avatar ?? ''}|${name}`;
    if (face.dataset.key === key) return;
    face.dataset.key = key;
    const parsed = parseAvatar(avatar);
    face.style.backgroundImage = '';
    face.textContent = '';
    if (parsed.kind === 'character') {
      face.setAttribute('data-char', '1');
      characterImage(parsed.id, parsed.color).then((uri) => {
        if (uri && face.dataset.key === key) face.style.backgroundImage = `url(${uri})`;
      });
      return;
    }
    face.removeAttribute('data-char');
    if (parsed.kind === 'photo') face.style.backgroundImage = `url(${JSON.stringify(parsed.url)})`;
    else face.textContent = (name.trim()[0] ?? '?').toUpperCase();
  };

  // A character avatar becomes a live, animated 3D figure; photos and initials stay as they are.
  const paintLive = (face: HTMLElement, avatar: string | null, name: string, actor: LiveCharacter | null): LiveCharacter | null => {
    const parsed = parseAvatar(avatar);
    let canvas = face.querySelector<HTMLCanvasElement>('canvas.wt-live');
    if (parsed.kind !== 'character') {
      actor?.dispose();
      canvas?.remove();
      paintFace(face, avatar, name);
      return null;
    }
    face.dataset.key = '';
    face.style.backgroundImage = '';
    face.textContent = '';
    face.setAttribute('data-char', '1');
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.className = 'wt-live';
      canvas.setAttribute('aria-hidden', 'true');
    }
    face.append(canvas);
    if (actor) {
      actor.set(parsed.id, parsed.color);
      return actor;
    }
    return new LiveCharacter(canvas, parsed.id, parsed.color);
  };

  const updateOwnMarker = () => {
    const marker = me.current.marker?.getElement();
    const face = marker?.querySelector<HTMLElement>('.wt-avatar');
    if (!face) return;
    const person = live.current.people?.find((p) => p.me);
    liveMe.current = paintLive(face, person?.avatar ?? null, person?.name ?? '', liveMe.current);
  };

  // Saved paths as smooth coloured lines, and a photo marker where each friend was last seen.
  const drawCrew = () => {
    const m = map.current;
    if (!m || !ready.current) return;
    const { people: list = [], tracks: paths = {} } = live.current;
    const features = list
      .filter((p) => (paths[p.id]?.length ?? 0) >= 2)
      .map((p) => ({
        type: 'Feature' as const,
        properties: { color: p.color },
        geometry: { type: 'LineString' as const, coordinates: smooth(paths[p.id].map((t): [number, number] => [t.lng, t.lat])) },
      }));
    (m.getSource('tracks') as maplibregl.GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features });

    const seen = new Set<string>();
    list.forEach((p) => {
      const last = paths[p.id]?.[paths[p.id].length - 1];
      if (p.me || !last) return;
      seen.add(p.id);
      let marker = crew.current.get(p.id);
      if (!marker) {
        const el = document.createElement('div');
        el.className = 'wt-friend';
        el.setAttribute('role', 'img');
        marker = new maplibregl.Marker({ element: el, anchor: 'top', offset: [0, -20] }).setLngLat([last.lng, last.lat]).addTo(m);
        crew.current.set(p.id, marker);
      }
      const el = marker.getElement();
      el.setAttribute('aria-label', `${p.name}, last seen ${new Date(last.t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`);
      el.title = `${p.name} · Last recorded ${new Date(last.t).toLocaleString()}`;
      el.style.setProperty('--ring', p.color);
      let face = el.querySelector<HTMLElement>('.wt-face');
      let tag = el.querySelector<HTMLElement>('.wt-tag');
      if (!face || !tag) {
        face = document.createElement('div');
        face.className = 'wt-face';
        tag = document.createElement('div');
        tag.className = 'wt-tag';
        el.replaceChildren(face, tag);
      }
      tag.textContent = p.name;
      const actor = paintLive(face, p.avatar, p.name, liveCrew.current.get(p.id) ?? null);
      if (actor) liveCrew.current.set(p.id, actor);
      else liveCrew.current.delete(p.id);
      // How they were moving between their last two recorded points; idle once the path goes quiet.
      const prev = paths[p.id]?.[paths[p.id].length - 2];
      const age = (Date.now() - new Date(last.t).getTime()) / 1000;
      const secs = prev ? (new Date(last.t).getTime() - new Date(prev.t).getTime()) / 1000 : 0;
      const step = prev ? move([prev.lng, prev.lat], [last.lng, last.lat]) : null;
      const motion = step && secs > 0 && age < 180 ? motionFor(step.metres / secs) : 'idle';
      crewMotion.current.set(p.id, { motion, bearing: motion === 'idle' || !step ? null : step.bearing });
      el.setAttribute('aria-label', `${p.name}, ${MOTION_WORDS[motion].toLowerCase()}, last seen ${new Date(last.t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`);
      marker.setLngLat([last.lng, last.lat]);
    });
    crew.current.forEach((marker, id) => {
      if (!seen.has(id)) {
        marker.remove();
        crew.current.delete(id);
        liveCrew.current.get(id)?.dispose();
        liveCrew.current.delete(id);
        crewMotion.current.delete(id);
      }
    });
  };

  // Pins merge into a counted bubble when they are closer than a thumb on screen, and split apart again
  // as you zoom in. Every pin keeps its exact coordinates; only the picture is grouped.
  const draw = (force = true) => {
    const m = map.current;
    if (!m || !ready.current) return;
    const { stops: list } = live.current;
    const visited = list.filter((s) => s.status !== 'planned');
    const line = { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: visited.map((s) => [s.lng, s.lat]) } } as const;
    (m.getSource('route') as maplibregl.GeoJSONSource | undefined)?.setData(line);

    const placed = list.map((s) => ({ s, p: m.project([s.lng, s.lat]) }));
    // Merge distance shrinks as you zoom in, so pins a few metres apart always separate at street level.
    const R = m.getZoom() >= 20.5 ? 12 : m.getZoom() >= 18.5 ? 24 : 34;
    const taken = new Set<number>();
    const groups: (typeof placed)[] = [];
    placed.forEach((a, i) => {
      if (taken.has(i)) return;
      taken.add(i);
      const g = [a];
      placed.forEach((b, j) => {
        if (!taken.has(j) && Math.hypot(a.p.x - b.p.x, a.p.y - b.p.y) < R) {
          taken.add(j);
          g.push(b);
        }
      });
      groups.push(g);
    });
    const sig = `${groups.map((g) => g.map((x) => `${x.s.id}:${x.s.status}:${x.s.category}`).join('+')).join('|')}#${selectedId ?? ''}`;
    if (!force && sig === lastSig.current) return;
    lastSig.current = sig;

    markers.current.forEach((k) => k.remove());
    markers.current = groups.map((g) => {
      if (g.length === 1) {
        const s = g[0].s;
        const number = visited.findIndex((v) => v.id === s.id) + 1;
        const el = document.createElement('button');
        el.className = 'wt-pin';
        el.type = 'button';
        el.style.setProperty('--c', categoryColor(s.category));
        el.dataset.plan = s.status === 'planned' ? '1' : '0';
        // A classic map pin: round head with the stop number (or a flag for want-to-go), point on the spot.
        el.innerHTML = `<span class="wt-pin-shadow"></span><span class="wt-pin-body"><svg viewBox="0 0 40 52" aria-hidden="true"><path class="wt-pin-shape" d="M20 2C10.6 2 3 9.5 3 18.9 3 31.4 20 49 20 49S37 31.4 37 18.9C37 9.5 29.4 2 20 2Z"/><circle class="wt-pin-dot" cx="20" cy="19" r="11"/></svg><span class="wt-pin-label"></span></span>`;
        el.querySelector('.wt-pin-label')!.textContent = s.status === 'planned' ? '\u2691' : String(number);
        // Pins that were not on the map before fall into place.
        if (!seenPins.current.has(s.id) && !reduced()) el.dataset.new = '1';
        seenPins.current.add(s.id);
        el.setAttribute('aria-label', s.status === 'planned' ? `Want to go: ${s.title}` : `Stop ${number}: ${s.title}`);
        el.dataset.id = s.id;
        el.dataset.on = s.id === selectedId ? '1' : '0';
        el.onclick = (e) => {
          e.stopPropagation();
          live.current.onSelect?.(s.id);
        };
        return new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([s.lng, s.lat]).addTo(m);
      }
      const members = g.map((x) => x.s);
      const lng = members.reduce((n, x) => n + x.lng, 0) / members.length;
      const lat = members.reduce((n, x) => n + x.lat, 0) / members.length;
      const el = document.createElement('button');
      el.className = 'wt-cluster';
      el.type = 'button';
      el.textContent = String(members.length);
      el.setAttribute('aria-label', `${members.length} pins close together. Tap to zoom in`);
      el.onclick = (e) => {
        e.stopPropagation();
        const bounds = new maplibregl.LngLatBounds();
        members.forEach((x) => bounds.extend([x.lng, x.lat]));
        const sw = bounds.getSouthWest();
        const ne = bounds.getNorthEast();
        const metres = move([sw.lng, sw.lat], [ne.lng, ne.lat]).metres;
        // Pins on the very same spot cannot be pulled apart by zooming: show them as a small gallery.
        if (metres < 1.5) setGallery(members);
        else m.fitBounds(bounds, { padding: 90, maxZoom: 22, duration: reduced() ? 0 : 700 });
      };
      return new maplibregl.Marker({ element: el }).setLngLat([lng, lat]).addTo(m);
    });
  };

  const frame = (animate: boolean) => {
    const m = map.current;
    if (!m || !ready.current || me.current.following || rp.current.active) return;
    const { stops: list, topInset: top, bottomInset: bottom } = live.current;
    const duration = animate && !reduced() ? 2400 : 0;
    const { topDown } = live.current.settings;
    if (list.length === 0) {
      m.easeTo({ center: [-35, 22], zoom: 1, pitch: 0, bearing: 0, duration, padding: { top, bottom, left: 0, right: 0 } });
    } else if (list.length === 1) {
      m.easeTo({ center: [list[0].lng, list[0].lat], zoom: 9.5, pitch: topDown ? 0 : 62, bearing: topDown ? 0 : -25, duration, padding: { top, bottom, left: 0, right: 0 } });
    } else {
      const b = new maplibregl.LngLatBounds();
      list.forEach((s) => b.extend([s.lng, s.lat]));
      // Padding bigger than the screen makes MapLibre throw, so scale it down on short screens.
      const room = m.getContainer().clientHeight - 120;
      let pt = top + 40;
      let pb = bottom + 40;
      if (pt + pb > room) {
        const k = Math.max(room, 40) / (pt + pb);
        pt *= k;
        pb *= k;
      }
      try {
        m.fitBounds(b, { padding: { top: pt, bottom: pb, left: 50, right: 50 }, pitch: topDown ? 0 : 60, bearing: topDown ? 0 : -20, maxZoom: 11, duration });
      } catch {
        m.easeTo({ center: b.getCenter(), zoom: 6, pitch: topDown ? 0 : 60, duration });
      }
    }
  };

  // Camera behind the player: tilted, close, with the player sitting low on the screen.
  const chase = (zoom?: number) => {
    const m = map.current;
    const p = me.current;
    if (!m || !p.shown) return;
    const duration = reduced() ? 0 : 1600;
    m.easeTo({
      center: p.shown,
      zoom: zoom ?? Math.max(m.getZoom(), 16.5),
      pitch: live.current.settings.topDown ? 0 : 66,
      bearing: live.current.settings.topDown ? 0 : m.getBearing(),
      padding: { top: Math.round(m.getContainer().clientHeight * 0.25), bottom: live.current.bottomInset, left: 0, right: 0 },
      duration,
    });
    // Set after easeTo: starting a flight ends the previous move, and that old 'moveend' must not clear this flag.
    p.flying = duration > 0;
  };

  const onFix = (pos: GeolocationPosition) => {
    const m = map.current;
    const p = me.current;
    if (!m || !ready.current) {
      p.pendingFix = pos;
      return;
    }
    const at: [number, number] = [pos.coords.longitude, pos.coords.latitude];
    const prev = p.target;
    const step = prev ? move(prev, at) : null;
    if (typeof pos.coords.heading === 'number' && !Number.isNaN(pos.coords.heading) && (pos.coords.speed ?? 0) > 0.8) p.heading = pos.coords.heading;
    else if (step && step.metres >= 3) p.heading = step.bearing;
    p.target = at;
    p.accuracy = pos.coords.accuracy;
    const now = Date.now();
    const secs = p.lastFixAt ? (now - p.lastFixAt) / 1000 : 0;
    const measured = typeof pos.coords.speed === 'number' && pos.coords.speed >= 0 ? pos.coords.speed : step && secs > 0 ? step.metres / secs : 0;
    p.speed = p.lastFixAt ? p.speed * 0.5 + measured * 0.5 : measured;
    p.lastFixAt = now;
    p.motion = motionFor(p.speed);
    if (Math.abs((getSettings().lastLat ?? 999) - at[1]) > 1) updateSettings({ lastLat: Math.round(at[1] * 10) / 10 });
    // Moving faster than a brisk cycle for a few fixes in a row looks like a drive: start recording.
    const speed = pos.coords.speed ?? 0;
    p.fast = speed > 6 ? p.fast + 1 : 0;
    if (p.fast >= 3 && getSettings().autoTrack && !live.current.recording && live.current.onAutoStart) {
      p.fast = 0;
      live.current.onAutoStart();
    }
    (m.getSource('me-acc') as maplibregl.GeoJSONSource | undefined)?.setData(circle(at, Math.min(p.accuracy, 200)));
    if (!prev || (step && step.metres >= 5)) {
      p.trail.push(at);
      (m.getSource('trail') as maplibregl.GeoJSONSource | undefined)?.setData({ ...emptyLine, geometry: { type: 'LineString', coordinates: p.trail } });
    }
    // While recording, save a point every few metres so friends see the path and it survives a reload.
    if (live.current.recording && live.current.onRecord && (!p.lastSaved || move(p.lastSaved, at).metres >= (getSettings().batterySaver ? 30 : 8))) {
      p.lastSaved = at;
      live.current.onRecord(at[1], at[0]);
    }
    if (!p.marker) {
      p.shown = at;
      const el = document.createElement('div');
      el.className = 'wt-me';
      el.innerHTML = '<div class="wt-cone"></div><div class="wt-halo"></div><div class="wt-shadow"></div><button type="button" class="wt-avatar" aria-label="Go to your location" title="Go to your location"></button>';
      const button = el.querySelector('button');
      button?.addEventListener('pointerdown', (event) => event.stopPropagation());
      button?.addEventListener('click', (event) => {
        event.stopPropagation();
        p.manualBearing = false;
        setFollow(true);
        chase();
      });
      p.cone = el.querySelector('.wt-cone');
      p.marker = new maplibregl.Marker({ element: el }).setLngLat(at).addTo(m);
      updateOwnMarker();
    }
    setStatus('on');
    if (p.followOnFix) {
      p.followOnFix = false;
      setFollow(true);
      chase();
    }
  };

  const locate = () => {
    if (status === 'on') {
      // Tap to follow, tap again to look around freely.
      if (me.current.following) return setFollow(false);
      me.current.manualBearing = false;
      setFollow(true);
      chase();
      return;
    }
    if (status !== 'wait') startLocationWatch(true);
  };

  const startLocationWatch = (follow: boolean) => {
    const p = me.current;
    if (follow) {
      p.followOnFix = true;
      setStatus('wait');
      setHint('');
    }
    if (!('geolocation' in navigator)) {
      if (follow) {
        setStatus('blocked');
        setHint('This browser cannot share your location.');
      }
      return;
    }
    if (p.watch !== null) return;
    p.watch = navigator.geolocation.watchPosition(
      onFix,
      (err) => {
        if (p.watch !== null) navigator.geolocation.clearWatch(p.watch);
        p.watch = null;
        if (!p.followOnFix) {
          setStatus('off');
          return;
        }
        setStatus(err.code === 1 ? 'blocked' : 'off');
        setHint(
          err.code === 1
            ? 'Location is turned off for this site. Allow it in the browser address bar, then tap again.'
            : 'Could not get a location fix. Try again, ideally with a clear view of the sky.',
        );
      },
      { enableHighAccuracy: !getSettings().batterySaver, maximumAge: getSettings().batterySaver ? 15000 : 1000, timeout: 20000 },
    );
  };

  useEffect(() => {
    if (!host.current || map.current) return;
    const tag = document.createElement('style');
    tag.textContent = css;
    document.head.appendChild(tag);

    const m = new maplibregl.Map({
      container: host.current,
      style,
      center: [-35, 22],
      zoom: 1.4,
      maxPitch: 80,
      maxZoom: 22,
      attributionControl: false,
      canvasContextAttributes: { antialias: true },
    });
    m.addControl(new maplibregl.AttributionControl({ compact: true }), 'top-right');
    // Start the credits collapsed so the open box never covers the trip button on a phone.
    const collapseCredits = () => {
      const box = m.getContainer().querySelector('.maplibregl-ctrl-attrib');
      box?.classList.remove('maplibregl-compact-show');
      box?.removeAttribute('open');
    };
    collapseCredits();
    m.once('load', collapseCredits);
    m.once('idle', collapseCredits);
    map.current = m;
    m.on('error', (e) => console.warn('map:', e.error?.message ?? e));
    if (__DEV__) (window as unknown as { __map: maplibregl.Map }).__map = m;

    m.on('load', () => {
      m.addSource('route', { type: 'geojson', data: emptyLine });
      m.addSource('trail', { type: 'geojson', data: emptyLine });
      m.addSource('me-acc', { type: 'geojson', data: circle([0, 0], 0) });
      m.addSource('tracks', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      m.addLayer({ id: 'me-acc-fill', type: 'fill', source: 'me-acc', paint: { 'fill-color': '#f0c48f', 'fill-opacity': 0.14 } });
      m.addLayer({ id: 'route-glow', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#e1a66f', 'line-width': 12, 'line-blur': 9, 'line-opacity': 0.5 } });
      m.addLayer({ id: 'route-line', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#f0c48f', 'line-width': 3.5 } });
      m.addLayer({ id: 'tracks-casing', type: 'line', source: 'tracks', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 8, 'line-opacity': 0.85 } });
      m.addLayer({ id: 'tracks-line', type: 'line', source: 'tracks', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 4.5 } });
      m.addLayer({ id: 'trail-line', type: 'line', source: 'trail', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#7fd6e6', 'line-width': 4, 'line-opacity': 0.85 } });
      m.addSource('replay-line', { type: 'geojson', data: emptyLine });
      m.addSource('replay-pt', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      m.addLayer({ id: 'replay-glow', type: 'line', source: 'replay-line', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#FFD36A', 'line-width': 16, 'line-blur': 10, 'line-opacity': 0.7 } });
      m.addLayer({ id: 'replay-path', type: 'line', source: 'replay-line', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#FFFFFF', 'line-width': 5 } });
      m.addLayer({ id: 'replay-dot', type: 'circle', source: 'replay-pt', paint: { 'circle-radius': 9, 'circle-color': '#FFD36A', 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 3, 'circle-pitch-alignment': 'map' } });
      ready.current = true;
      paintMap(m, live.current.tod, live.current.pin);
      applySettings();
      drawCrew();
      draw();
      frame(true);
      const pending = me.current.pendingFix;
      if (pending) {
        me.current.pendingFix = null;
        onFix(pending);
      }
      if (live.current.people && navigator.permissions) {
        navigator.permissions.query({ name: 'geolocation' }).then(({ state }) => {
          if (state === 'granted' && map.current === m) startLocationWatch(false);
        }).catch(() => {});
      }
    });

    // One finger (or the mouse) drags the map. Press and hold still for a moment, then drag, to turn
    // and tilt the view. Two fingers pinch to zoom.
    m.dragRotate.disable();
    m.touchPitch.disable();
    m.touchZoomRotate.disableRotation();
    const surface = m.getCanvasContainer();
    surface.style.touchAction = 'none';
    const fingers = new Set<number>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let turning: { x: number; y: number } | null = null;
    let start = { x: 0, y: 0 };
    const cancel = () => clearTimeout(timer);
    const down = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest('.wt-pin')) return;
      fingers.add(e.pointerId);
      cancel();
      if (fingers.size !== 1 || live.current.settings.topDown) return;
      start = { x: e.clientX, y: e.clientY };
      timer = setTimeout(() => {
        // Held still: this drag turns the view instead of moving it.
        turning = { ...start };
        m.dragPan.disable();
        surface.style.cursor = 'grabbing';
      }, 300);
    };
    const onMove = (e: PointerEvent) => {
      if (!turning) {
        // Moved before the hold finished: it is a normal drag.
        if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) cancel();
        return;
      }
      const dx = e.clientX - turning.x;
      const dy = e.clientY - turning.y;
      turning = { x: e.clientX, y: e.clientY };
      me.current.manualBearing = true;
      m.jumpTo({ bearing: m.getBearing() - dx * 0.4, pitch: Math.min(80, Math.max(0, m.getPitch() - dy * 0.3)) });
    };
    const up = (e: PointerEvent) => {
      fingers.delete(e.pointerId);
      cancel();
      if (turning) {
        turning = null;
        m.dragPan.enable();
        surface.style.cursor = '';
      }
    };
    surface.addEventListener('pointerdown', down);
    surface.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    // Moving the map by hand stops following you; the Follow button takes it back.
    m.on('dragstart', (e) => {
      if (e.originalEvent && me.current.following) setFollow(false);
    });
    m.on('moveend', () => {
      me.current.flying = false;
      draw(false);
    });

    // Glide the player toward the latest fix every frame so it moves like a game character, not in jumps.
    // Is there a building drawn under this spot? Characters standing still there sit on its roof.
    const onBuilding = (at: [number, number]) => {
      if (!ready.current || !m.getLayer('buildings') || m.getLayoutProperty('buildings', 'visibility') === 'none') return false;
      const pt = m.project(at);
      return m.queryRenderedFeatures([pt.x, pt.y], { layers: ['buildings'] }).length > 0;
    };
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = now - last;
      last = now;
      const p = me.current;
      if (p.target && p.shown && p.marker) {
        const k = 1 - Math.exp(-dt / 220);
        p.shown = [p.shown[0] + (p.target[0] - p.shown[0]) * k, p.shown[1] + (p.target[1] - p.shown[1]) * k];
        p.marker.setLngLat(p.shown);
        const bearing = m.getBearing();
        if (p.cone) p.cone.style.transform = `rotate(${(p.heading ?? bearing) - bearing}deg)`;
        if (p.cone) p.cone.style.opacity = p.heading === null ? '0' : '1';
        const actor = liveMe.current;
        if (actor) {
          // No fix for 20 seconds means you have stopped.
          const motion = Date.now() - p.lastFixAt > 20000 ? 'idle' : p.motion;
          if (motion !== actor.motion) p.marker.getElement().querySelector('.wt-avatar')?.setAttribute('aria-label', `Go to your location. ${MOTION_WORDS[motion]}`);
          actor.motion = motion;
          actor.facing = motion === 'idle' || p.heading === null ? null : p.heading - bearing;
          if (now - perchAt.current.me > 1000) {
            perchAt.current.me = now;
            actor.perch = onBuilding(p.shown) ? 'roof' : 'ground';
          }
        }
        if (p.following && sideRef.current === 'left' && nearbyRef.current && move([nearbyRef.current[1], nearbyRef.current[0]], p.shown).metres > 400) {
          nearbyRef.current = [p.shown[1], p.shown[0]];
          setNearbyAt([p.shown[1], p.shown[0]]);
        }
        if (p.following && !p.flying && !p.manualBearing) {
          const diff = p.heading === null ? 0 : ((p.heading - bearing + 540) % 360) - 180;
          m.jumpTo({
            center: p.shown,
            bearing: live.current.settings.topDown ? 0 : bearing + diff * (1 - Math.exp(-dt / 700)),
          });
        }
      }
      if (liveCrew.current.size) {
        const bearing = m.getBearing();
        liveCrew.current.forEach((actor, id) => {
          const cm = crewMotion.current.get(id);
          actor.motion = cm?.motion ?? 'idle';
          actor.facing = cm?.bearing == null ? null : cm.bearing - bearing;
        });
        if (now - perchAt.current.crew > 1000) {
          perchAt.current.crew = now;
          liveCrew.current.forEach((actor, id) => {
            const at = crew.current.get(id)?.getLngLat();
            if (at) actor.perch = onBuilding([at.lng, at.lat]) ? 'roof' : 'ground';
          });
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancel();
      cancelAnimationFrame(raf);
      cancelAnimationFrame(rp.current.raf);
      clearTimeout(rp.current.timer);
      watched.stop();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (me.current.watch !== null) navigator.geolocation.clearWatch(me.current.watch);
      me.current.watch = null;
      markers.current.forEach((k) => k.remove());
      crew.current.forEach((k) => k.remove());
      crew.current.clear();
      liveMe.current?.dispose();
      liveMe.current = null;
      liveCrew.current.forEach((a) => a.dispose());
      liveCrew.current.clear();
      m.remove();
      map.current = null;
      ready.current = false;
      tag.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Recording needs your position, so start finding you if that has not happened yet.
  useEffect(() => {
    if (!recording) return;
    me.current.lastSaved = null;
    if (status !== 'on' && status !== 'wait') startLocationWatch(true);
  }, [recording]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    applySettings();
    // Satellite labels are repainted by paintMap, so redo the palette after a style change.
    if (map.current && ready.current) {
      paintMap(map.current, live.current.tod, live.current.pin);
      applyMapStyle(map.current, settings.mapStyle, settings.buildings3d && !settings.topDown);
    }
  }, [settings, recording]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(updateOwnMarker, [people]);
  useEffect(drawCrew, [people, tracks]); // eslint-disable-line react-hooks/exhaustive-deps

  // Marker and control colours come from CSS variables so they follow the mode too.
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const vars = { '--wt-glass': c.glassSolid, '--wt-ink': c.ink, '--wt-edge': c.glassEdge, '--wt-pin': c.pin, '--wt-onpin': c.onPin, '--wt-link': c.link };
    Object.entries(vars).forEach(([k, v]) => el.style.setProperty(k, v));
    if (map.current && ready.current) paintMap(map.current, tod, c.pin);
  }, [c, tod]);

  const key = stops.map((s) => `${s.id}${s.status}${s.category}`).join(',');
  useEffect(() => {
    draw();
    frame(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // The trip card opens, closes and gets measured after the map loads: keep the world clear of it.
  useEffect(() => {
    frame(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bottomInset, topInset]);

  useEffect(() => {
    markers.current.forEach((k) => {
      const el = k.getElement();
      el.dataset.on = el.dataset.id === selectedId ? '1' : '0';
    });
    const s = live.current.stops.find((x) => x.id === selectedId);
    if (s && map.current) {
      setFollow(false);
      map.current.easeTo({
        center: [s.lng, s.lat],
        zoom: Math.max(map.current.getZoom(), 15),
        pitch: live.current.settings.topDown ? 0 : 65,
        bearing: live.current.settings.topDown ? 0 : map.current.getBearing(),
        duration: reduced() ? 0 : 1400,
        padding: { top: live.current.topInset, bottom: live.current.bottomInset, left: 0, right: 0 },
      });
    }
  }, [selectedId]);


  // ---- Trip replay: a camera flyover along the recorded path, from the globe down to the street and back.
  const pointAt = (t: number): { at: [number, number]; i: number } => {
    const r = rp.current;
    const d = Math.min(1, Math.max(0, t)) * r.total;
    let lo = 0;
    let hi = r.cum.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (r.cum[mid] <= d) lo = mid;
      else hi = mid;
    }
    const span = r.cum[hi] - r.cum[lo] || 1;
    const f = Math.min(1, Math.max(0, (d - r.cum[lo]) / span));
    const a = r.pts[lo];
    const b = r.pts[hi];
    return { at: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], i: lo };
  };

  const stopReplay = (reframe: boolean) => {
    const r = rp.current;
    cancelAnimationFrame(r.raf);
    clearTimeout(r.timer);
    r.active = false;
    watched.stop();
    const m = map.current;
    if (m && ready.current) {
      (m.getSource('replay-line') as maplibregl.GeoJSONSource | undefined)?.setData(emptyLine);
      (m.getSource('replay-pt') as maplibregl.GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: [] });
    }
    setReplayUi(null);
    if (panelRef.current === 'replay') setPanel('none');
    if (reframe) frame(true);
  };

  const startReplay = () => {
    const m = map.current;
    if (!m || !ready.current) return;
    const { tracks: paths = {}, people: list = [], stops: pins } = live.current;
    const mine = list.find((x) => x.me)?.id;
    const best = (mine && paths[mine]?.length >= 2 ? paths[mine] : Object.values(paths).sort((x, y) => y.length - x.length)[0]) ?? [];
    const walked = best.length >= 2 ? smooth(best.map((t): [number, number] => [t.lng, t.lat]), 4) : null;
    const visited = pins.filter((x) => x.status !== 'planned');
    const pts = walked ?? (visited.length >= 2 ? smooth(visited.map((x): [number, number] => [x.lng, x.lat]), 14) : null);
    if (!pts) {
      setHint('Record a trip or add two stops, then you can replay it.');
      return;
    }
    stopReplay(false);
    const r = rp.current;
    r.pts = pts;
    r.cum = [0];
    for (let i = 1; i < pts.length; i++) r.cum.push(r.cum[i - 1] + move(pts[i - 1], pts[i]).metres);
    r.total = r.cum[r.cum.length - 1] || 1;
    r.zoom = r.total < 2000 ? 16.2 : r.total < 20000 ? 13.6 : r.total < 200000 ? 10.6 : 7.5;
    r.t = 0;
    r.playing = true;
    r.speed = 1;
    r.active = true;
    watched.start();
    setFollow(false);
    setSuggestion(null);
    setSide('none');
    setPanel('replay');
    const first = pointAt(0.02).at;
    r.bearing = move(pts[0], first).bearing;
    const fast = reduced();
    m.jumpTo({ center: pts[0], zoom: 1.6, pitch: 0, bearing: 0, padding: { top: 0, bottom: 0, left: 0, right: 0 } });
    setReplayUi({ phase: 'intro', playing: true, progress: 0, speed: 1 });
    m.easeTo({ center: pts[0], zoom: r.zoom, pitch: live.current.settings.topDown ? 0 : 66, bearing: r.bearing, duration: fast ? 0 : 3200 });
    r.timer = setTimeout(run, fast ? 50 : 3300);
  };

  const run = () => {
    const m = map.current;
    const r = rp.current;
    if (!m || !r.active) return;
    setReplayUi((u) => (u ? { ...u, phase: 'run' } : u));
    let last = performance.now();
    let ui = 0;
    const tick = (now: number) => {
      if (!r.active) return;
      const dt = now - last;
      last = now;
      if (r.playing) r.t = Math.min(1, r.t + (dt * r.speed) / 26000);
      const { at, i } = pointAt(r.t);
      const ahead = pointAt(r.t + 0.025).at;
      if (move(at, ahead).metres > 0.5) {
        const want = move(at, ahead).bearing;
        r.bearing += ((((want - r.bearing) % 360) + 540) % 360 - 180) * 0.06;
      }
      m.jumpTo({ center: at, bearing: r.bearing, pitch: live.current.settings.topDown ? 0 : 66, zoom: r.zoom });
      (m.getSource('replay-line') as maplibregl.GeoJSONSource | undefined)?.setData({ ...emptyLine, geometry: { type: 'LineString', coordinates: [...r.pts.slice(0, i + 1), at] } });
      (m.getSource('replay-pt') as maplibregl.GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: at } }] });
      if (now - ui > 120) {
        ui = now;
        setReplayUi((u) => (u ? { ...u, progress: r.t } : u));
      }
      if (r.t >= 1) {
        setReplayUi((u) => (u ? { ...u, phase: 'outro', progress: 1 } : u));
        const b = new maplibregl.LngLatBounds();
        r.pts.forEach((q) => b.extend(q));
        m.easeTo({ center: b.getCenter(), zoom: 1.7, pitch: 0, bearing: 0, duration: reduced() ? 0 : 3600 });
        r.timer = setTimeout(() => {
          watched.stop();
          setReplayUi((u) => (u ? { ...u, phase: 'done' } : u));
        }, reduced() ? 50 : 3700);
        return;
      }
      r.raf = requestAnimationFrame(tick);
    };
    r.raf = requestAnimationFrame(tick);
  };

  const replayAgain = () => {
    stopReplay(false);
    startReplay();
  };

  // ---- Nearby: hotels, food and things to do around you, the selected pin, or the middle of the map.
  const toggleLeft = () => {
    const m = map.current;
    if (!m) return;
    if (side === 'left') return setSide('none');
    const sel = live.current.stops.find((x) => x.id === selectedId);
    const at: [number, number] = me.current.shown ? [me.current.shown[1], me.current.shown[0]] : sel ? [sel.lat, sel.lng] : [m.getCenter().lat, m.getCenter().lng];
    setNearbyAt(at);
    setSuggestion(null);
    setSide('left');
  };
  const toggleRight = () => setSide((v) => (v === 'right' ? 'none' : 'right'));

  const pickPlace = (place: Place) => {
    setSuggestion(place);
    setFollow(false);
    map.current?.easeTo({ center: [place.lng, place.lat], zoom: Math.max(map.current.getZoom(), 17), pitch: 55, duration: reduced() ? 0 : 1200 });
  };

  const cycleTod = () => {
    const order = ['auto', 'dawn', 'day', 'dusk', 'night'] as const;
    updateSettings({ timeOfDay: order[(order.indexOf(settings.timeOfDay) + 1) % order.length] });
  };
  const todIcon = { dawn: 'wb-twilight', day: 'wb-sunny', dusk: 'filter-drama', night: 'nights-stay' }[tod] as 'wb-sunny';

  const switchView = () => {
    const topDown = !settings.topDown;
    updateSettings({ topDown });
    const m = map.current;
    if (!m) return;
    const duration = reduced() ? 0 : 450;
    m.easeTo({ pitch: topDown ? 0 : 60, bearing: topDown ? 0 : m.getBearing(), duration });
    me.current.flying = duration > 0;
  };

  const ownAvatar = useAvatarImage(people?.find((person) => person.me)?.avatar);
  const label = { off: 'Find me', wait: 'Locating…', on: following ? 'Following you' : 'Follow me', blocked: 'Try again' }[status];
  const short = { off: 'Find me', wait: 'Locating', on: following ? 'Following' : 'Follow', blocked: 'Retry' }[status];
  const icon = { off: 'my-location', wait: 'sync', on: following ? 'navigation' : 'near-me', blocked: 'location-off' }[status] as 'my-location';
  // Pin where you stand if the player is on the map, otherwise the middle of the screen.
  const dropPin = () => {
    const m = map.current;
    if (!m) return;
    const at = me.current.shown ?? m.getCenter().toArray();
    setDraft({ lat: at[1], lng: at[0] });
  };
  const hasDraft = !!draft;
  useEffect(() => {
    const m = map.current;
    if (!m || !draft) {
      draftMarker.current?.remove();
      draftMarker.current = null;
      return;
    }
    if (draftMarker.current) return void draftMarker.current.setLngLat([draft.lng, draft.lat]);
    const el = document.createElement('button');
    el.className = 'wt-pin wt-draft';
    el.type = 'button';
    el.style.setProperty('--c', c.pin);
    if (!reduced()) el.dataset.new = '1';
    el.innerHTML = `<span class="wt-pin-shadow"></span><span class="wt-pin-body"><svg viewBox="0 0 40 52" aria-hidden="true"><path class="wt-pin-shape" d="M20 2C10.6 2 3 9.5 3 18.9 3 31.4 20 49 20 49S37 31.4 37 18.9C37 9.5 29.4 2 20 2Z"/><circle class="wt-pin-dot" cx="20" cy="19" r="11"/></svg><span class="wt-pin-label">+</span></span>`;
    el.setAttribute('aria-label', 'New pin. Drag it, or use the arrow keys, to move it');
    const mk = new maplibregl.Marker({ element: el, anchor: 'bottom', draggable: true }).setLngLat([draft.lng, draft.lat]).addTo(m);
    const sync = () => {
      const p = mk.getLngLat();
      setDraft((d) => (d ? { ...d, lat: p.lat, lng: p.lng } : d));
    };
    mk.on('dragend', sync);
    // Arrow keys nudge the pin for anyone not dragging.
    el.onkeydown = (e) => {
      const step = { ArrowUp: [0, -10], ArrowDown: [0, 10], ArrowLeft: [-10, 0], ArrowRight: [10, 0] }[e.key];
      if (!step) return;
      e.preventDefault();
      const pt = m.project(mk.getLngLat());
      mk.setLngLat(m.unproject([pt.x + step[0], pt.y + step[1]]));
      sync();
    };
    el.onclick = (e) => e.stopPropagation();
    draftMarker.current = mk;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasDraft]);
  const saveDraft = () => {
    if (!draft) return;
    if (draft.title) props.onAddPlace?.({ lat: draft.lat, lng: draft.lng, title: draft.title, category: draft.category ?? 'place' });
    else live.current.onLongPress?.(draft.lat, draft.lng);
    setDraft(null);
  };

  const press = useCallback(locate, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <div ref={host} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, background: '#050B18' }} />
      <View pointerEvents="box-none" style={{ position: 'absolute', top: controlsTop ?? 12, left: 16, right: 16, gap: 8, alignItems: 'center' }}>
        <View pointerEvents="box-none" style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10 }}>
          <TileButton
            label={short}
            a11y={label}
            icon={icon}
            tone={status === 'on' && following ? 'on' : 'tonal'}
            onPress={press}
            lead={ownAvatar.uri ? <Image source={{ uri: ownAvatar.uri }} accessibilityIgnoresInvertColors resizeMode={ownAvatar.character ? 'contain' : 'cover'} style={{ width: 26, height: 26, borderRadius: 13 }} /> : undefined}
          />
          <TileButton
            label={settings.topDown ? '3D view' : 'Top-down'}
            a11y={settings.topDown ? 'Switch to 3D view' : 'Switch to top-down view'}
            icon={settings.topDown ? 'terrain' : 'map'}
            onPress={switchView}
          />
          {onNewTrip ? <TileButton label="New trip" icon="add-road" onPress={onNewTrip} /> : null}
          {onLongPress ? <TileButton label="Drop pin" icon="add-location-alt" tone="accent" onPress={dropPin} /> : null}
        </View>
        {hint ? (
          <View style={{ maxWidth: 300, paddingVertical: 8, paddingLeft: 14, paddingRight: 6, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.glassSolid, borderWidth: 1, borderColor: c.glassEdge }}>
            <Text accessibilityLiveRegion="polite" style={{ flex: 1, color: c.ink, fontFamily: fonts.body, fontSize: 14, lineHeight: 19 }}>{hint}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close message" onPress={() => setHint('')} hitSlop={8} style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
              <MaterialIcons name="close" size={20} color={c.ink} />
            </Pressable>
          </View>
        ) : null}
      </View>

      {/* Two small edge toggles. Everything extra slides out from the sides, so the map stays clean. */}
      {onTypeFilter ? (
        <>
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 10, top: (controlsTop ?? 12) + 80 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={side === 'left' ? 'Close explore panel' : 'Open explore panel: nearby places and trip types'}
          accessibilityState={{ expanded: side === 'left' }}
          onPress={toggleLeft}
          style={({ hovered }: { pressed: boolean; hovered?: boolean }) => ({ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: side === 'left' || typeFilter.length ? c.accent : c.glassSolid, borderWidth: 1, borderColor: c.glassEdge, boxShadow: c.liftSmall, transform: [{ scale: hovered ? 1.06 : 1 }], transitionProperty: 'transform', transitionDuration: '140ms' }) as object}
        >
          <MaterialIcons name="travel-explore" size={24} color={side === 'left' || typeFilter.length ? c.onAccent : c.ink} />
        </Pressable>
      </View>
      <View pointerEvents="box-none" style={{ position: 'absolute', right: 10, top: (controlsTop ?? 12) + 80 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={side === 'right' ? 'Close map tools' : 'Open map tools: time of day, map style, replay'}
          accessibilityState={{ expanded: side === 'right' }}
          onPress={toggleRight}
          style={({ hovered }: { pressed: boolean; hovered?: boolean }) => ({ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: side === 'right' ? c.accent : c.glassSolid, borderWidth: 1, borderColor: c.glassEdge, boxShadow: c.liftSmall, transform: [{ scale: hovered ? 1.06 : 1 }], transitionProperty: 'transform', transitionDuration: '140ms' }) as object}
        >
          <MaterialIcons name="tune" size={24} color={side === 'right' ? c.onAccent : c.ink} />
        </Pressable>
      </View>

        </>
      ) : null}

      {/* Left drawer: Explore */}
      <View
        pointerEvents={side === 'left' ? 'auto' : 'none'}
        accessibilityElementsHidden={side !== 'left'}
        style={{ position: 'absolute', left: 8, top: (controlsTop ?? 12) + 134, bottom: 96, width: 308, maxWidth: '86%', opacity: side === 'left' ? 1 : 0, transform: [{ translateX: side === 'left' ? 0 : -340 }], transitionProperty: 'transform, opacity', transitionDuration: reduced() ? '0ms' : '320ms', transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)' } as object}
      >
        <View style={{ flexShrink: 1, maxHeight: '100%', borderRadius: shapeCard, backgroundColor: c.glassSolid, borderWidth: 1, borderColor: c.glassEdge, boxShadow: c.lift, overflow: 'hidden' } as object}>
          <ScrollView contentContainerStyle={{ padding: 14, gap: 12 }} keyboardShouldPersistTaps="handled">
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text accessibilityRole="header" style={{ flex: 1, color: c.ink, fontFamily: fonts.wordmark, fontSize: 22, letterSpacing: -0.4 }}>Explore</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close explore panel" onPress={() => setSide('none')} hitSlop={10}>
                <MaterialIcons name="close" size={22} color={c.onSheetVariant} />
              </Pressable>
            </View>
            {/* Look up any place or address; suggestions come up while you type. */}
            <PlaceSearch
              near={() => map.current?.getBounds().toArray().flat().join(',')}
              onPick={(f) => {
                setTab('nearby');
                pickPlace({ id: `${f.lat},${f.lng}`, name: f.name, kind: f.category ?? 'place', group: f.category === 'stay' ? 'stay' : f.category === 'food' ? 'food' : 'fun', lat: f.lat, lng: f.lng, meters: 0 });
              }}
            />
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {([['nearby', 'Nearby', 'local-activity'], ['types', typeFilter.length ? `Types (${typeFilter.length})` : 'Types', 'filter-list']] as const).map(([k, label, icon]) => (
                <Pressable key={k} accessibilityRole="button" accessibilityState={{ selected: tab === k }} onPress={() => setTab(k)} style={{ flex: 1, minHeight: 40, borderRadius: 12, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: tab === k ? c.ink : c.chip }}>
                  <MaterialIcons name={icon} size={18} color={tab === k ? c.page : c.ink} />
                  <Text style={{ color: tab === k ? c.page : c.ink, fontFamily: fonts.label, fontSize: 14 }}>{label}</Text>
                </Pressable>
              ))}
            </View>
            {tab === 'nearby' ? (
              nearbyAt ? (
                <>
                  <NearbyCard bare lat={nearbyAt[0]} lng={nearbyAt[1]} onPick={pickPlace} actionLabel="Show on map" />
                  {suggestion ? (
                    <View style={{ gap: 8, padding: 10, borderRadius: 14, backgroundColor: c.chip }}>
                      <Text numberOfLines={2} style={{ color: c.ink, fontFamily: fonts.label, fontSize: 15 }}>{suggestion.name}</Text>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => {
                            setDraft({ lat: suggestion.lat, lng: suggestion.lng, title: suggestion.name, category: categories.some((k) => k.key === suggestion.kind) ? suggestion.kind : suggestion.group === 'stay' ? 'stay' : suggestion.group === 'food' ? 'food' : 'culture' });
                            setSuggestion(null);
                            setSide('none');
                          }}
                          style={{ flex: 1, minHeight: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accent }}
                        >
                          <Text style={{ color: c.onAccent, fontFamily: fonts.label, fontSize: 14 }}>Drop a pin here</Text>
                        </Pressable>
                        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss" onPress={() => setSuggestion(null)} style={{ width: 42, minHeight: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.tonal }}>
                          <MaterialIcons name="close" size={18} color={c.ink} />
                        </Pressable>
                      </View>
                    </View>
                  ) : null}
                </>
              ) : null
            ) : (
              <View style={{ gap: 10 }}>
                <Text style={{ color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 14 }}>Show only pins of these trip types. Leave all off to show everything.</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {categories.map((k) => (
                    <Chip key={k.key} label={k.label} icon={k.icon} color={k.color} on={typeFilter.includes(k.key)} onPress={() => onTypeFilter?.(typeFilter.includes(k.key) ? typeFilter.filter((x) => x !== k.key) : [...typeFilter, k.key])} />
                  ))}
                </View>
                {typeFilter.length ? (
                  <Pressable accessibilityRole="button" onPress={() => onTypeFilter?.([])}>
                    <Text style={{ color: c.link, fontFamily: fonts.label, fontSize: 14 }}>Show every type</Text>
                  </Pressable>
                ) : null}
              </View>
            )}
          </ScrollView>
        </View>
      </View>

      {/* Right drawer: Map tools */}
      <View
        pointerEvents={side === 'right' ? 'auto' : 'none'}
        accessibilityElementsHidden={side !== 'right'}
        style={{ position: 'absolute', right: 8, top: (controlsTop ?? 12) + 134, bottom: 96, width: 300, maxWidth: '86%', opacity: side === 'right' ? 1 : 0, transform: [{ translateX: side === 'right' ? 0 : 340 }], transitionProperty: 'transform, opacity', transitionDuration: reduced() ? '0ms' : '320ms', transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)' } as object}
      >
        <View style={{ flexShrink: 1, maxHeight: '100%', borderRadius: shapeCard, backgroundColor: c.glassSolid, borderWidth: 1, borderColor: c.glassEdge, boxShadow: c.lift, overflow: 'hidden' } as object}>
          <ScrollView contentContainerStyle={{ padding: 14, gap: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text accessibilityRole="header" style={{ flex: 1, color: c.ink, fontFamily: fonts.wordmark, fontSize: 22, letterSpacing: -0.4 }}>Map tools</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close map tools" onPress={() => setSide('none')} hitSlop={10}>
                <MaterialIcons name="close" size={22} color={c.onSheetVariant} />
              </Pressable>
            </View>
            <View style={{ gap: 8 }}>
              <Text style={{ color: c.link, fontFamily: fonts.label, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase' }}>Time of day</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {([['auto', 'Auto', 'schedule'], ['dawn', 'Dawn', 'wb-twilight'], ['day', 'Day', 'wb-sunny'], ['dusk', 'Dusk', 'filter-drama'], ['night', 'Night', 'nights-stay']] as const).map(([k, label, icon]) => (
                  <Chip key={k} label={label} icon={icon} on={settings.timeOfDay === k} onPress={() => updateSettings({ timeOfDay: k })} />
                ))}
              </View>
            </View>
            <View style={{ gap: 8 }}>
              <Text style={{ color: c.link, fontFamily: fonts.label, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase' }}>Map style</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {([['terrain', 'Terrain', 'terrain'], ['minimal', 'Minimal', 'crop-free'], ['satellite', 'Satellite', 'satellite-alt']] as const).map(([k, label, icon]) => (
                  <Chip key={k} label={label} icon={icon} on={settings.mapStyle === k} onPress={() => updateSettings({ mapStyle: k })} />
                ))}
              </View>
            </View>
            <Pressable
              accessibilityRole="checkbox"
              aria-checked={settings.allPins}
              onPress={() => updateSettings({ allPins: !settings.allPins })}
              style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 14, backgroundColor: c.chip }}
            >
              <MaterialIcons name={settings.allPins ? 'check-box' : 'check-box-outline-blank'} size={24} color={settings.allPins ? c.accent : c.onSheetVariant} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.ink, fontFamily: fonts.label, fontSize: 15 }}>Show all my pins</Text>
                <Text style={{ color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 13 }}>Every pin you dropped, on any trip or none. Off shows only this trip.</Text>
              </View>
            </Pressable>
            {props.myPins ? (
              <View style={{ gap: 8 }}>
                <Text style={{ color: c.link, fontFamily: fonts.label, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase' }}>My pins ({props.myPins.length})</Text>
                {props.myPins.length > 5 ? <SearchField label="Find one of my pins" placeholder="Find a pin or trip" value={pinQuery} onChangeText={setPinQuery} /> : null}
                {props.myPins.length === 0 ? <Text style={{ color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 14 }}>No pins yet. Tap Drop pin to add your first.</Text> : null}
                {props.myPins
                  .filter((p) => !pinQuery.trim() || `${p.title} ${p.trip}`.toLowerCase().includes(pinQuery.trim().toLowerCase()))
                  .map((p) =>
                    confirmDel === p.id ? (
                      <View key={p.id} style={{ gap: 8, padding: 10, borderRadius: 14, backgroundColor: c.chip }}>
                        <Text style={{ color: c.ink, fontFamily: fonts.label, fontSize: 14 }}>Delete "{p.title}" and its photos? This can't be undone.</Text>
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          <Pressable accessibilityRole="button" onPress={() => { setConfirmDel(null); props.onDeletePin?.(p.id); }} style={{ flex: 1, minHeight: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.error }}>
                            <Text style={{ color: '#fff', fontFamily: fonts.label, fontSize: 14 }}>Delete</Text>
                          </Pressable>
                          <Pressable accessibilityRole="button" onPress={() => setConfirmDel(null)} style={{ flex: 1, minHeight: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.tonal }}>
                            <Text style={{ color: c.ink, fontFamily: fonts.label, fontSize: 14 }}>Keep</Text>
                          </Pressable>
                        </View>
                      </View>
                    ) : (
                      <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 14, backgroundColor: p.id === selectedId ? c.tonal : c.chip }}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Show ${p.title} on the map, ${p.trip}`}
                          onPress={() => {
                            setSide('none');
                            setFollow(false);
                            live.current.onSelect?.(p.id);
                            map.current?.easeTo({ center: [p.lng, p.lat], zoom: Math.max(map.current.getZoom(), 16), duration: reduced() ? 0 : 1200 });
                          }}
                          style={{ flex: 1, minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 10 }}
                        >
                          <MaterialIcons name={p.status === 'planned' ? 'flag' : categoryIcon(p.category)} size={20} color={categoryColor(p.category)} />
                          <View style={{ flex: 1 }}>
                            <Text numberOfLines={1} style={{ color: c.ink, fontFamily: fonts.label, fontSize: 15 }}>{p.title}</Text>
                            <Text numberOfLines={1} style={{ color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 12 }}>{p.trip} · {new Date(p.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</Text>
                          </View>
                        </Pressable>
                        {props.onEditPin ? (
                          <Pressable accessibilityRole="button" accessibilityLabel={`Add photos, videos or a note to ${p.title}`} onPress={() => props.onEditPin?.(p.id)} style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                            <MaterialIcons name="add-a-photo" size={20} color={c.ink} />
                          </Pressable>
                        ) : null}
                        {props.onDeletePin ? (
                          <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${p.title}`} onPress={() => setConfirmDel(p.id)} style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                            <MaterialIcons name="delete-outline" size={20} color={c.error} />
                          </Pressable>
                        ) : null}
                      </View>
                    ),
                  )}
              </View>
            ) : null}
            <View style={{ gap: 8 }}>
              <Text style={{ color: c.link, fontFamily: fonts.label, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase' }}>Trip replay</Text>
              <Text style={{ color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 14 }}>A camera flyover along your recorded path, from the globe to the street and back.</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Replay the trip as a flyover" onPress={startReplay} style={{ minHeight: 48, borderRadius: 14, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accent }}>
                <MaterialIcons name="movie" size={22} color={c.onAccent} />
                <Text style={{ color: c.onAccent, fontFamily: fonts.label, fontSize: 16 }}>Play replay</Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>

      {draft ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 12, right: 12, bottom: 96, alignItems: 'center' }}>
          <View style={{ width: '100%', maxWidth: 340 }}>
            <Panel>
              <View style={{ gap: 10 }}>
                <View>
                  <Text numberOfLines={1} style={{ color: c.ink, fontFamily: fonts.title, fontSize: 17 }}>{draft.title ?? 'New pin'}</Text>
                  <Text accessibilityLiveRegion="polite" style={{ color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 14 }}>Drag the pin to the exact spot, then save it.</Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Pressable accessibilityRole="button" onPress={saveDraft} style={{ flex: 1, minHeight: 46, borderRadius: 14, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accent }}>
                    <MaterialIcons name="check" size={20} color={c.onAccent} />
                    <Text style={{ color: c.onAccent, fontFamily: fonts.label, fontSize: 15 }}>Save pin here</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" onPress={() => setDraft(null)} style={{ minHeight: 46, paddingHorizontal: 16, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: c.chip }}>
                    <Text style={{ color: c.ink, fontFamily: fonts.label, fontSize: 15 }}>Cancel</Text>
                  </Pressable>
                </View>
              </View>
            </Panel>
          </View>
        </View>
      ) : null}

      {/* The replay controls float on their own while a replay runs, then go away. */}
      {panel === 'replay' && replayUi ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 16, top: (controlsTop ?? 12) + 80, width: 292, maxWidth: '78%' }}>
          <Panel>
            <View style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <MaterialIcons name="movie" size={18} color={c.link} />
                <Text style={{ flex: 1, color: c.ink, fontFamily: fonts.title, fontSize: 16 }}>
                  {replayUi.phase === 'intro' ? 'Flying in' : replayUi.phase === 'outro' ? 'Pulling back' : replayUi.phase === 'done' ? 'Trip replay done' : 'Replaying your trip'}
                </Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Close replay" onPress={() => stopReplay(true)} hitSlop={10} style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>
                  <MaterialIcons name="close" size={20} color={c.onSheetVariant} />
                </Pressable>
              </View>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: c.track, overflow: 'hidden' }}>
                <View style={{ height: 6, width: `${Math.round(replayUi.progress * 100)}%`, backgroundColor: c.accent }} />
              </View>
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                {replayUi.phase === 'done' ? (
                  <Pressable accessibilityRole="button" onPress={replayAgain} style={{ flex: 1, minHeight: 42, borderRadius: 12, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accent }}>
                    <MaterialIcons name="replay" size={20} color={c.onAccent} />
                    <Text style={{ color: c.onAccent, fontFamily: fonts.label, fontSize: 14 }}>Play again</Text>
                  </Pressable>
                ) : (
                  <>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={replayUi.playing ? 'Pause replay' : 'Play replay'}
                      onPress={() => {
                        rp.current.playing = !rp.current.playing;
                        setReplayUi((u) => (u ? { ...u, playing: rp.current.playing } : u));
                      }}
                      style={{ width: 46, minHeight: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accent }}
                    >
                      <MaterialIcons name={replayUi.playing ? 'pause' : 'play-arrow'} size={24} color={c.onAccent} />
                    </Pressable>
                    {[1, 2, 4].map((sp) => (
                      <Pressable
                        key={sp}
                        accessibilityRole="button"
                        accessibilityState={{ selected: replayUi.speed === sp }}
                        accessibilityLabel={`Speed ${sp}x`}
                        onPress={() => {
                          rp.current.speed = sp;
                          setReplayUi((u) => (u ? { ...u, speed: sp } : u));
                        }}
                        style={{ flex: 1, minHeight: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: replayUi.speed === sp ? c.ink : c.chip }}
                      >
                        <Text style={{ color: replayUi.speed === sp ? c.page : c.ink, fontFamily: fonts.label, fontSize: 14 }}>{sp}x</Text>
                      </Pressable>
                    ))}
                  </>
                )}
              </View>
            </View>
          </Panel>
        </View>
      ) : null}

      {gallery ? (
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.45)', paddingHorizontal: 20 }}>
          <Pressable accessibilityLabel="Close gallery" onPress={() => setGallery(null)} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
          <View style={{ width: '100%', maxWidth: 360 }}>
            <Panel>
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={{ flex: 1, color: c.ink, fontFamily: fonts.title, fontSize: 18 }}>{gallery.length} pins on this spot</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel="Close gallery" onPress={() => setGallery(null)} hitSlop={10}>
                    <MaterialIcons name="close" size={22} color={c.onSheetVariant} />
                  </Pressable>
                </View>
                {gallery.map((g) => (
                  <Pressable
                    key={g.id}
                    accessibilityRole="button"
                    onPress={() => {
                      setGallery(null);
                      live.current.onSelect?.(g.id);
                    }}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: 12, backgroundColor: c.chip }}
                  >
                    <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: categoryColor(g.category) }}>
                      <MaterialIcons name={g.status === 'planned' ? 'flag' : 'place'} size={18} color="#0B0F12" />
                    </View>
                    <Text numberOfLines={1} style={{ flex: 1, color: c.ink, fontFamily: fonts.label, fontSize: 15 }}>{g.title}</Text>
                  </Pressable>
                ))}
              </View>
            </Panel>
          </View>
        </View>
      ) : null}
    </View>
  );
}

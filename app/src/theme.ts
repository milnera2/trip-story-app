import { createContext, useContext } from 'react';
import { Corners, PaletteKey, effectiveAppearance, useSettings } from './settings';

type Mode = 'dark' | 'light';

// Accent families the traveller can pick in Settings. Each carries its own second colour.
// A palette with `fill` paints its filled buttons with that background image; text, links and switches keep `accent`.
export const PALETTES: Record<PaletteKey, { label: string; accent: string; on: string; linkDark: string; linkLight: string; second: string; secondLight: string; fill?: string }> = {
  coral: { label: 'Cyan', accent: '#48CAE4', on: '#00232B', linkDark: '#8ADFF0', linkLight: '#00708A', second: '#FFA65C', secondLight: '#A84A00' },
  ocean: { label: 'Ocean', accent: '#2FA8F0', on: '#041E30', linkDark: '#7CCBF7', linkLight: '#0B6AA3', second: '#FFB454', secondLight: '#B66A08' },
  moss: { label: 'Moss', accent: '#6CC070', on: '#08200C', linkDark: '#9BE0A0', linkLight: '#2C7A33', second: '#FF9E66', secondLight: '#B4531B' },
  sun: { label: 'Sun', accent: '#F5B61E', on: '#2A1D00', linkDark: '#FFD065', linkLight: '#8F6500', second: '#4FB6E8', secondLight: '#0B6AA3' },
  rose: { label: 'Rose', accent: '#EE4F86', on: '#2E0412', linkDark: '#FF8FB4', linkLight: '#B8235A', second: '#58D6A8', secondLight: '#0B7A55' },
  slate: { label: 'Slate', accent: '#E8EDF2', on: '#10161C', linkDark: '#C9D5E0', linkLight: '#2A3946', second: '#FF7A59', secondLight: '#C2381A' },
};

const rgba = (hex: string, a: number) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

const fill = (accent: string, image?: string) =>
  (image ? { backgroundColor: accent, backgroundImage: image, backgroundSize: 'cover', backgroundPosition: 'center bottom' } : { backgroundColor: accent }) as object;

function build(mode: Mode, key: PaletteKey) {
  const p = PALETTES[key];
  const dark = mode === 'dark';
  const accent = dark ? p.accent : key === 'slate' ? '#1E2A36' : p.accent;
  const onAccent = dark ? p.on : key === 'slate' ? '#FFFFFF' : p.on;
  const second = dark ? p.second : p.secondLight;
  const link = dark ? p.linkDark : p.linkLight;
  const ink = dark ? '#F4F0E8' : '#14181C';
  const sub = dark ? '#B7C0C7' : '#4A5560';
  const base = {
    mode: mode as Mode,
    page: dark ? '#0C1013' : '#F6F1E7',
    plain: dark ? '#0C1013' : '#F6F1E7',
    glass: dark ? 'rgba(14,19,23,0.78)' : 'rgba(250,246,238,0.86)',
    glassEdge: dark ? 'rgba(255,255,255,0.10)' : 'rgba(20,24,28,0.10)',
    glassTop: dark ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.9)',
    glassSolid: dark ? 'rgba(16,21,26,0.94)' : 'rgba(251,248,241,0.96)',
    glassButton: dark ? 'rgba(255,255,255,0.10)' : 'rgba(20,24,28,0.06)',
    chip: dark ? 'rgba(255,255,255,0.07)' : 'rgba(20,24,28,0.05)',
    track: dark ? 'rgba(255,255,255,0.18)' : 'rgba(20,24,28,0.18)',
    lift: dark ? '0 24px 48px rgba(0,0,0,0.55), 0 2px 6px rgba(0,0,0,0.4)' : '0 20px 44px rgba(40,30,10,0.16), 0 2px 6px rgba(40,30,10,0.10)',
    liftSmall: dark ? '0 10px 24px rgba(0,0,0,0.45)' : '0 8px 20px rgba(40,30,10,0.14)',
    textShadow: dark ? 'rgba(0,0,0,0.6)' : 'transparent',
    field: dark ? 'rgba(255,255,255,0.08)' : 'rgba(20,24,28,0.05)',
    fieldLine: dark ? 'rgba(255,255,255,0.32)' : 'rgba(20,24,28,0.35)',
    ink,
    onSheet: ink,
    onSheetVariant: sub,
    outline: dark ? '#8A949C' : '#6A7580',
    error: dark ? '#FF9C8E' : '#B3261E',
    inverseSurface: dark ? '#F4F0E8' : '#14181C',
    inverseOnSurface: dark ? '#14181C' : '#F6F1E7',
    shadow: '#000000',
    tonal: dark ? '#1A2229' : '#ECE5D6',
    tonalEdge: dark ? '#2A343C' : '#D8CFBC',
    tonalLedge: dark ? '#0A0E11' : '#C9BFA8',
    panel: dark ? '#141A1F' : '#FFFDF8',
    panelEdge: dark ? 'rgba(255,255,255,0.09)' : 'rgba(20,24,28,0.09)',
  };
  return {
    ...base,
    chipOn: rgba(accent, dark ? 0.2 : 0.14),
    chipEdge: rgba(accent, 0.6),
    primary: accent,
    onPrimary: onAccent,
    primaryEdge: rgba(onAccent, 0.25),
    primaryGlow: rgba(accent, 0.34),
    pin: accent,
    onPin: onAccent,
    link,
    accent,
    onAccent,
    // Spread into a filled button's style in place of backgroundColor: accent.
    accentFill: fill(accent, p.fill),
    accentLedge: rgba(onAccent, 0.35),
    accentGlow: rgba(accent, 0.32),
    teal: second,
    tealSoft: rgba(second, dark ? 0.16 : 0.12),
    tealEdge: rgba(second, 0.55),
  };
}

export type Colors = ReturnType<typeof build>;

const cache = new Map<string, Colors>();
export const colorsFor = (mode: Mode, palette: PaletteKey): Colors => {
  const k = `${mode}:${palette}`;
  let v = cache.get(k);
  if (!v) cache.set(k, (v = build(mode, palette)));
  return v;
};

// Screens that sit on a photo (the sign-in) stay dark in both modes so their text stays readable.
const Forced = createContext<Mode | null>(null);
export const ForceMode = Forced.Provider;

export function useColors(): Colors {
  const forced = useContext(Forced);
  const settings = useSettings();
  const hc = settings.highContrast;
  const base = colorsFor(forced ?? effectiveAppearance(settings), settings.palette);
  return hc ? highContrast(base) : base;
}

// High contrast pushes text and edges toward full strength without changing the palette.
const hcCache = new Map<Colors, Colors>();
function highContrast(base: Colors): Colors {
  let v = hcCache.get(base);
  if (!v) {
    const dark = base.mode === 'dark';
    v = { ...base, ink: dark ? '#FFFFFF' : '#000000', onSheet: dark ? '#FFFFFF' : '#000000', onSheetVariant: dark ? '#E4EAEE' : '#1E262C', glassEdge: dark ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.45)', panelEdge: dark ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.45)', tonalEdge: dark ? '#6A7882' : '#6A6350', outline: dark ? '#C0CAD0' : '#3A4248' };
    hcCache.set(base, v);
  }
  return v;
}

// Corner style is a setting too: every button, card, chip and field reads its radii from here.
const SHAPES: Record<Corners, { btn: number; tile: number; card: number; chip: number; field: number; sheet: number }> = {
  round: { btn: 999, tile: 22, card: 28, chip: 999, field: 18, sheet: 32 },
  soft: { btn: 16, tile: 16, card: 22, chip: 12, field: 12, sheet: 26 },
  sharp: { btn: 4, tile: 4, card: 6, chip: 4, field: 4, sheet: 8 },
};
export function useShape() {
  return SHAPES[useSettings().corners];
}

export const fonts = {
  wordmark: 'BricolageGrotesque_800ExtraBold',
  title: 'BricolageGrotesque_700Bold',
  body: 'InstrumentSans_400Regular',
  label: 'InstrumentSans_600SemiBold',
  small: 'InstrumentSans_500Medium',
} as const;

import { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, Image, Pressable, StyleProp, Text, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { fonts, useColors, useShape } from '../theme';
import { useAvatarImage } from '../useAvatarImage';

export type IconName = ComponentProps<typeof MaterialIcons>['name'];

type ButtonProps = {
  label: string;
  onPress: () => void;
  icon?: IconName;
  variant?: 'primary' | 'glass' | 'go' | 'stop';
  small?: boolean;
  busy?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

// Every button carries a word. Primary is a solid accent button with a soft glow, glass (kept as the
// name) is the quiet tonal one. Hover lifts, press settles. Corners follow the Corners setting.
export function ActionButton({ label, onPress, icon, variant = 'primary', small, busy, disabled, style }: ButtonProps) {
  const c = useColors();
  const shape = useShape();
  const solid = variant === 'go' ? { bg: '#2E9E4F', ink: '#FFFFFF' } : variant === 'stop' ? { bg: '#D93025', ink: '#FFFFFF' } : null;
  const primary = variant === 'primary' || !!solid;
  const ink = solid ? solid.ink : primary ? c.onAccent : c.ink;
  const bg = solid ? solid.bg : primary ? c.accent : c.tonal;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled || !!busy, busy: !!busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        {
          minHeight: small ? 44 : 54,
          borderRadius: shape.btn,
          paddingHorizontal: small ? 16 : 22,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          borderWidth: 1,
          borderColor: primary ? 'rgba(255,255,255,0.18)' : c.tonalEdge,
          ...(primary && !solid ? c.accentFill : { backgroundColor: bg }),
          boxShadow: primary && !pressed ? `0 10px 22px ${solid ? 'rgba(0,0,0,0.25)' : c.accentGlow}` : '0 1px 2px rgba(0,0,0,0.12)',
          transform: [{ translateY: pressed ? 1 : hovered ? -2 : 0 }, { scale: pressed ? 0.98 : 1 }],
          opacity: disabled ? 0.5 : 1,
          transitionProperty: 'transform, box-shadow, opacity',
          transitionDuration: '140ms',
        } as object,
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={ink} /> : icon ? <MaterialIcons name={icon} size={small ? 20 : 22} color={ink} /> : null}
      <Text maxFontSizeMultiplier={1.3} style={{ color: ink, fontFamily: fonts.label, fontSize: small ? 15 : 17, letterSpacing: 0.1 }}>
        {label}
      </Text>
    </Pressable>
  );
}

// Icon over a short label, in a block. For rails of map controls and the row under a card.
export function TileButton({ label, icon, onPress, tone = 'tonal', width = 64, height = 56, a11y, lead }: {
  label: string;
  icon: IconName;
  onPress: () => void;
  tone?: 'tonal' | 'accent' | 'white' | 'danger' | 'on' | 'go';
  width?: number;
  height?: number;
  a11y?: string;
  lead?: ReactNode;
}) {
  const c = useColors();
  const shape = useShape();
  const look = {
    tonal: { bg: c.glassSolid, edge: c.glassEdge, ink: c.ink },
    accent: { bg: c.accent, edge: 'rgba(255,255,255,0.2)', ink: c.onAccent },
    white: { bg: '#FFFFFF', edge: 'rgba(0,0,0,0.08)', ink: '#10161C' },
    danger: { bg: '#D93025', edge: 'rgba(255,255,255,0.2)', ink: '#FFFFFF' },
    go: { bg: '#2E9E4F', edge: 'rgba(255,255,255,0.2)', ink: '#FFFFFF' },
    on: { bg: c.teal, edge: c.tealEdge, ink: '#06231D' },
  }[tone];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      onPress={onPress}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) =>
        ({
          width,
          minHeight: height,
          borderRadius: shape.tile,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 2,
          borderWidth: 1,
          borderColor: look.edge,
          ...(tone === 'accent' ? c.accentFill : { backgroundColor: look.bg }),
          boxShadow: tone === 'accent' ? `0 10px 20px ${c.accentGlow}` : c.liftSmall,
          transform: [{ translateY: pressed ? 1 : hovered ? -2 : 0 }, { scale: pressed ? 0.97 : 1 }],
          transitionProperty: 'transform, box-shadow',
          transitionDuration: '140ms',
        }) as object
      }
    >
      {lead ?? <MaterialIcons name={icon} size={24} color={look.ink} />}
      <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={{ color: look.ink, fontFamily: fonts.label, fontSize: 12, letterSpacing: 0.1 }}>
        {label}
      </Text>
    </Pressable>
  );
}

// A big number over a small caps label: the way to show a count so it reads at a glance.
export function Stat({ value, label }: { value: string | number; label: string }) {
  const c = useColors();
  const shape = useShape();
  return (
    <View style={{ flex: 1, paddingVertical: 6, paddingHorizontal: 10, borderRadius: Math.min(shape.chip, 14), backgroundColor: c.chip, borderWidth: 1, borderColor: c.glassEdge }}>
      <Text maxFontSizeMultiplier={1.2} style={{ color: c.ink, fontFamily: fonts.wordmark, fontSize: 20, lineHeight: 22 }}>
        {value}
      </Text>
      <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={{ color: c.onSheetVariant, fontFamily: fonts.label, fontSize: 11, letterSpacing: 0.8, textTransform: 'uppercase' }}>
        {label}
      </Text>
    </View>
  );
}

// A solid card, so it reads as a card and not a floating blur.
export function Panel({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const shape = useShape();
  return (
    <View style={[{ borderRadius: shape.card, backgroundColor: c.glassSolid, borderWidth: 1, borderColor: c.panelEdge, overflow: 'hidden', boxShadow: c.lift } as object, style]}>
      <View style={{ padding: 12 }}>{children}</View>
    </View>
  );
}

// Selectable pill. `color` lets a trip type bring its own accent.
export function Chip({ label, icon, on, onPress, color }: { label: string; icon: IconName; on: boolean; onPress: () => void; color?: string }) {
  const c = useColors();
  const shape = useShape();
  const tint = color ?? c.accent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) =>
        ({
          transform: [{ scale: pressed ? 0.96 : 1 }, { translateY: hovered && !pressed ? -1 : 0 }],
          transitionProperty: 'transform, background-color, border-color',
          transitionDuration: '140ms',
          minHeight: 42,
          paddingHorizontal: 14,
          borderRadius: shape.chip,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          borderWidth: 1.5,
          borderColor: on ? tint : c.tonalEdge,
          // A chip with its own colour (a trip type) keeps it; the rest take the palette fill.
          ...(on && !color ? c.accentFill : { backgroundColor: on ? tint : c.tonal }),
        }) as object
      }
    >
      <MaterialIcons name={on ? 'check' : icon} size={18} color={on ? (color ? '#0B0F12' : c.onAccent) : color ?? c.onSheetVariant} />
      <Text style={{ color: on ? (color ? '#0B0F12' : c.onAccent) : c.onSheet, fontFamily: fonts.label, fontSize: 15 }}>{label}</Text>
    </Pressable>
  );
}

export function TextArea({ label, ...input }: TextInputProps & { label: string }) {
  const c = useColors();
  const shape = useShape();
  return (
    <View style={{ borderRadius: shape.field, backgroundColor: c.field, borderBottomWidth: 1, borderBottomColor: c.fieldLine, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 6 }}>
      <Text style={{ color: c.onSheetVariant, fontFamily: fonts.body, fontSize: 12 }}>{label}</Text>
      <TextInput
        multiline
        accessibilityLabel={label}
        selectionColor={c.primary}
        cursorColor={c.primary}
        placeholderTextColor={c.outline}
        maxFontSizeMultiplier={1.3}
        style={{ minHeight: 76, color: c.onSheet, fontFamily: fonts.body, fontSize: 17, textAlignVertical: 'top', paddingTop: 4, outlineStyle: 'none' } as object}
        {...input}
      />
    </View>
  );
}

// Search box with a clear button. 16px text so phones do not zoom in when it is focused.
export function SearchField({ value, onChangeText, label, placeholder, onSubmit }: { value: string; onChangeText: (text: string) => void; label: string; placeholder?: string; onSubmit?: () => void }) {
  const c = useColors();
  const shape = useShape();
  return (
    <View style={{ minHeight: 48, borderRadius: Math.min(shape.btn, 24), flexDirection: 'row', alignItems: 'center', paddingLeft: 14, backgroundColor: c.field, borderWidth: 1, borderColor: c.glassEdge }}>
      <MaterialIcons name="search" size={22} color={c.onSheetVariant} />
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder ?? label}
        placeholderTextColor={c.outline}
        returnKeyType="search"
        onSubmitEditing={onSubmit}
        autoCapitalize="none"
        autoCorrect={false}
        selectionColor={c.primary}
        cursorColor={c.primary}
        maxFontSizeMultiplier={1.3}
        style={{ flex: 1, minHeight: 46, marginLeft: 8, color: c.onSheet, fontFamily: fonts.body, fontSize: 16, outlineStyle: 'none' } as object}
      />
      {value ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => onChangeText('')} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
          <MaterialIcons name="close" size={20} color={c.onSheetVariant} />
        </Pressable>
      ) : (
        <View style={{ width: 14 }} />
      )}
    </View>
  );
}

// A calm message with an icon, for lists that are empty or have no matches.
export function EmptyState({ icon, title, body, action }: { icon: IconName; title: string; body: string; action?: ReactNode }) {
  const c = useColors();
  return (
    <View style={{ alignItems: 'center', gap: 10, paddingVertical: 28, paddingHorizontal: 12 }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: c.chipOn }}>
        <MaterialIcons name={icon} size={32} color={c.link} />
      </View>
      <Text accessibilityRole="header" style={{ color: c.ink, fontFamily: fonts.title, fontSize: 22, textAlign: 'center' }}>
        {title}
      </Text>
      <Body dim style={{ textAlign: 'center' }}>
        {body}
      </Body>
      {action}
    </View>
  );
}

export function Avatar({ name, size = 40, url, ring }: { name: string; size?: number; url?: string | null; ring?: string }) {
  const c = useColors();
  const { uri, character } = useAvatarImage(url);
  const initial = (name.trim()[0] ?? '?').toUpperCase();
  return (
    <View
      accessibilityLabel={name}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: character ? `${character}38` : c.chipOn,
        borderWidth: ring ? 2 : 1,
        borderColor: ring ?? c.primary,
        overflow: 'hidden',
      }}
    >
      {uri ? (
        <Image source={{ uri }} accessibilityIgnoresInvertColors resizeMode={character ? 'contain' : 'cover'} style={{ width: size, height: size }} />
      ) : (
        <Text style={{ color: c.link, fontFamily: fonts.title, fontSize: size * 0.45 }}>{initial}</Text>
      )}
    </View>
  );
}

export function Heading({ children, size = 34 }: { children: ReactNode; size?: number }) {
  const c = useColors();
  return (
    <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} style={{ color: c.ink, fontFamily: fonts.wordmark, fontSize: size, lineHeight: size + 4, letterSpacing: -0.5 }}>
      {children}
    </Text>
  );
}

export function Body({ children, dim, style }: { children: ReactNode; dim?: boolean; style?: object }) {
  const c = useColors();
  return (
    <Text maxFontSizeMultiplier={1.3} style={[{ color: dim ? c.onSheetVariant : c.ink, fontFamily: fonts.body, fontSize: 16, lineHeight: 23 }, style]}>
      {children}
    </Text>
  );
}

// Small uppercase label that starts a group of settings or cards.
export function Eyebrow({ children }: { children: ReactNode }) {
  const c = useColors();
  return (
    <Text accessibilityRole="header" style={{ color: c.link, fontFamily: fonts.label, fontSize: 12, letterSpacing: 1.4, textTransform: 'uppercase' }}>
      {children}
    </Text>
  );
}

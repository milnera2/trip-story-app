import { ReactNode } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import { useColors } from '../theme';

type Props = {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  radius?: number;
  pad?: number;
  // Kept so callers need no change: every pane is the same solid forest-green card now.
  strong?: boolean;
};

// Solid forest-green card with a thin edge. No blur, no sheen.
export function Glass({ children, style, radius = 24, pad = 0 }: Props) {
  const c = useColors();
  return (
    <View style={[{ borderRadius: radius, backgroundColor: c.panel, borderWidth: 1, borderColor: c.panelEdge, boxShadow: c.lift, overflow: 'hidden' } as object, style]}>
      <View style={{ padding: pad }}>{children}</View>
    </View>
  );
}

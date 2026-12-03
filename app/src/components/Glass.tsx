import { ReactNode } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import { useColors, useShape } from '../theme';

type Props = {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  radius?: number;
  pad?: number;
  // Kept so callers need no change: every pane is the same solid card now.
  strong?: boolean;
};

// Solid card with a hairline edge and a soft lift. The corner radius follows the Corners setting.
export function Glass({ children, style, radius, pad = 0 }: Props) {
  const c = useColors();
  const shape = useShape();
  const r = radius === undefined ? shape.card : Math.min(radius, shape.card + 6);
  return (
    <View style={[{ borderRadius: r, backgroundColor: c.panel, borderWidth: 1, borderColor: c.panelEdge, boxShadow: c.liftSmall, overflow: 'hidden' } as object, style]}>
      <View style={{ padding: pad }}>{children}</View>
    </View>
  );
}

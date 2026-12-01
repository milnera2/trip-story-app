import { StyleSheet, View } from 'react-native';
import { useColors } from '../theme';

// Flat forest-green backdrop for the calm screens. Name kept so the screens that use it need no change.
export function Still(_props: { index?: number }) {
  const c = useColors();
  return <View style={[StyleSheet.absoluteFill, { backgroundColor: c.page }]} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden />;
}

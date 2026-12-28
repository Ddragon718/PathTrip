import type { StyleProp, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { SwipeBackProps } from '../lib/back-gesture';
import { SwipeBack } from './SwipeBack';

export function SwipeScreen({
  children,
  style,
  ...gesture
}: SwipeBackProps & { style: StyleProp<ViewStyle> }) {
  return (
    <SwipeBack {...gesture}>
      <SafeAreaView style={style}>{children}</SafeAreaView>
    </SwipeBack>
  );
}

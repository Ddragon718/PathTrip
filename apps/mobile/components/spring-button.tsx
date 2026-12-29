import {
  Pressable,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { settle } from '../lib/travel-motion';

const Button = Animated.createAnimatedComponent(Pressable);

// Leave hit testing and cancellation to Pressable, including inside scrollers.
export function SpringButton({
  style,
  onPressIn,
  onPressOut,
  disabled,
  ...rest
}: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle> }) {
  const down = useSharedValue(0);
  const feedback = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - down.value * 0.035 }],
    opacity: 1 - down.value * 0.14,
  }));
  return (
    <Button
      hitSlop={2}
      pressRetentionOffset={24}
      unstable_pressDelay={0}
      {...rest}
      disabled={disabled}
      style={[style, !disabled && feedback]}
      onPressIn={(event) => {
        down.value = withTiming(1, { duration: 82 });
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        down.value = withSpring(0, settle);
        onPressOut?.(event);
      }}
    />
  );
}

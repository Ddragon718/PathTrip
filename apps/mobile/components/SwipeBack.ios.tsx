import { useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import { useWindowDimensions } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from 'react-native-gesture-handler';
import {
  backEdge,
  shouldGoBack,
  verticalTolerance,
  type SwipeBackProps,
} from '../lib/back-gesture';
import { settle } from '../lib/travel-motion';

export function SwipeBack({
  children,
  enabled = true,
  inline = false,
  onBack,
}: SwipeBackProps) {
  const { width } = useWindowDimensions();
  const x = useSharedValue(0);
  const settling = useSharedValue(false);
  const handler = useRef(onBack);
  useLayoutEffect(() => {
    handler.current = onBack;
  }, [onBack]);
  const finish = useCallback(() => handler.current(), []);
  useLayoutEffect(() => {
    x.value = 0;
    settling.value = false;
    return () => cancelAnimation(x);
  }, [enabled, inline, width, x, settling]);

  const swipe = useMemo(
    () =>
      Gesture.Pan()
        .enabled(enabled)
        .hitSlop({ left: 0, width: backEdge })
        .maxPointers(1)
        .activeOffsetX(8)
        .failOffsetX(-5)
        .failOffsetY([-verticalTolerance, verticalTolerance])
        .onUpdate(({ translationX }) => {
          if (settling.value) return;
          const travel = Math.min(width, Math.max(0, translationX));
          x.value = inline ? travel * 0.16 : travel;
        })
        .onEnd(({ translationX, translationY, velocityX }, success) => {
          if (settling.value) return;
          settling.value = true;
          const back =
            success &&
            shouldGoBack(width, translationX, translationY, velocityX);
          x.value = withSpring(
            back && !inline ? width : 0,
            {
              ...settle,
              velocity: inline ? 0 : velocityX,
            },
            (finished) => {
              settling.value = false;
              if (finished && back) scheduleOnRN(finish);
            }
          );
        }),
    [enabled, inline, width, finish, settling, x]
  );
  const slide = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }],
  }));
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <GestureDetector gesture={swipe}>
        <Animated.View style={[{ flex: 1 }, slide]}>{children}</Animated.View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}

import { useLayoutEffect, useMemo, useRef } from 'react';
import { Animated, Easing, useWindowDimensions } from 'react-native';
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

export function SwipeBack({
  children,
  enabled = true,
  inline = false,
  onBack,
}: SwipeBackProps) {
  const { width } = useWindowDimensions();
  const x = useRef(new Animated.Value(0)).current;
  const handler = useRef(onBack);
  const settling = useRef(false);
  useLayoutEffect(() => {
    handler.current = onBack;
  }, [onBack]);
  useLayoutEffect(() => {
    x.setValue(0);
    settling.current = false;
    return () => x.stopAnimation();
  }, [enabled, inline, width, x]);

  const swipe = useMemo(
    () =>
      Gesture.Pan()
        .enabled(enabled)
        .hitSlop({ left: 0, width: backEdge })
        .maxPointers(1)
        .activeOffsetX(8)
        .failOffsetX(-5)
        .failOffsetY([-verticalTolerance, verticalTolerance])
        .runOnJS(true)
        .onUpdate(({ translationX }) => {
          if (settling.current) return;
          const travel = Math.min(width, Math.max(0, translationX));
          // In-place forms should not uncover the home screen behind their parent.
          x.setValue(inline ? travel * 0.16 : travel);
        })
        .onEnd(({ translationX, translationY, velocityX }, success) => {
          if (settling.current) return;
          settling.current = true;
          const back =
            success &&
            shouldGoBack(width, translationX, translationY, velocityX);
          Animated.timing(x, {
            toValue: back && !inline ? width : 0,
            duration: back && !inline ? 165 : 125,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }).start(({ finished }) => {
            settling.current = false;
            if (finished && back) handler.current();
          });
        }),
    [enabled, inline, width, x]
  );

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <GestureDetector gesture={swipe}>
        <Animated.View style={{ flex: 1, transform: [{ translateX: x }] }}>
          {children}
        </Animated.View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}

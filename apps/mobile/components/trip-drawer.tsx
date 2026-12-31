import { colors } from '../lib/appearance';
import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { clampPanel, expandPanel, settle } from '../lib/travel-motion';

type Props = {
  visible: boolean;
  travel: number;
  expanded: boolean;
  onExpand: (expand: boolean) => void;
  header: ReactNode;
  children: (
    reveal: ReturnType<typeof useAnimatedStyle<{ opacity: number }>>
  ) => ReactNode;
};

// In the map position the entire panel can be lifted. In the list position
// the fixed header owns the drag so that lists retain native inertial scroll.
export function TripDrawer({
  visible,
  travel,
  expanded,
  onExpand,
  header,
  children,
}: Props) {
  const y = useSharedValue(expanded ? 0 : travel);
  const start = useSharedValue(0);
  const last = useRef({ visible, travel });
  useLayoutEffect(() => {
    // The detail can rotate while this drawer is mounted underneath it.
    // Restore the logical position before exposing the list to touch again.
    const target = expanded ? 0 : travel;
    if (!visible || !last.current.visible || last.current.travel !== travel) {
      cancelAnimation(y);
      y.value = target;
    } else {
      y.value = withSpring(target, settle);
    }
    last.current = { visible, travel };
  }, [expanded, travel, visible, y]);
  const drag = useMemo(
    () =>
      Gesture.Pan()
        .enabled(visible && travel > 0)
        .maxPointers(1)
        .onTouchesDown((event, manager) => {
          if (expanded && (event.allTouches[0]?.y ?? 100) > 64) manager.fail();
        })
        .activeOffsetY([-7, 7])
        .failOffsetX([-12, 12])
        .onStart(() => {
          cancelAnimation(y);
          start.value = y.value;
        })
        .onUpdate((e) => {
          y.value = clampPanel(start.value + e.translationY, travel);
        })
        .onEnd((e, success) => {
          const open = success
            ? expandPanel(y.value, e.velocityY, travel)
            : expanded;
          y.value = withSpring(open ? 0 : travel, {
            ...settle,
            velocity: e.velocityY,
          });
          if (open !== expanded) scheduleOnRN(onExpand, open);
        }),
    [expanded, onExpand, start, travel, visible, y]
  );
  const slide = useAnimatedStyle(() => ({
    transform: [{ translateY: y.value }],
  }));
  const reveal = useAnimatedStyle(() => ({
    opacity: travel ? Math.min(1, Math.max(0, (travel - y.value) / 72)) : 1,
  }));
  return (
    <GestureDetector gesture={drag}>
      <Animated.View style={[s.drawer, slide]}>
        <View>{header}</View>
        {children(reveal)}
      </Animated.View>
    </GestureDetector>
  );
}

const s = StyleSheet.create({
  drawer: {
    flex: 1,
    backgroundColor: colors.paper,
    borderTopLeftRadius: 21,
    borderTopRightRadius: 21,
    borderCurve: 'continuous',
    shadowColor: colors.ink,
    shadowRadius: 18,
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: -3 },
  },
});

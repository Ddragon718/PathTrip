import { colors } from '../lib/appearance';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  Platform,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, {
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
import * as Haptics from 'expo-haptics';
import type { CreatorState } from '../../shared/useCreator';
import { backEdge } from '../lib/back-gesture';
import { channelPage } from '../lib/channel-paging';
import { settle } from '../lib/travel-motion';
import { SpringButton } from './spring-button';

export function ChannelPager({
  c,
  children,
}: {
  c: CreatorState;
  children: ReactNode;
}) {
  const { width } = useWindowDimensions();
  const [track, setTrack] = useState(0);
  const drag = useSharedValue(0);
  const index = c.tabs.findIndex((t) => t.feed === c.panel.feed);
  const count = c.tabs.length;
  const canSwipe = c.root && index >= 0 && !c.busy;
  const choose = useCallback(
    (next: number) => {
      const target = c.tabs[next];
      if (!target || next === index || c.busy) return;
      if (Platform.OS === 'ios') void Haptics.selectionAsync().catch(() => {});
      c.open({ feed: target.feed }, true);
    },
    [c, index]
  );
  const pan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(canSwipe)
        .maxPointers(1)
        .hitSlop({ left: -backEdge })
        .activeOffsetX([-14, 14])
        .failOffsetY([-10, 10])
        .onUpdate((e) => {
          const blocked =
            (index === 0 && e.translationX > 0) ||
            (index === count - 1 && e.translationX < 0);
          drag.value = Math.max(
            -70,
            Math.min(70, e.translationX * (blocked ? 0.07 : 0.28))
          );
        })
        .onEnd((e, success) => {
          const target = channelPage(
            index,
            count,
            width,
            e.translationX,
            e.translationY,
            e.velocityX
          );
          drag.value = withSpring(0, settle);
          if (success && target !== index) scheduleOnRN(choose, target);
        }),
    [canSwipe, index, count, width, drag, choose]
  );
  const body = useAnimatedStyle(() => ({
    transform: [{ translateX: drag.value }],
  }));
  const slot = track / count;
  const selection = useSharedValue(0);
  useEffect(() => {
    selection.value = withSpring(
      Math.max(index, 0) * Math.max(slot, 0),
      settle
    );
  }, [slot, index, selection]);
  const indicator = useAnimatedStyle(() => ({
    transform: [{ translateX: selection.value - drag.value * 0.5 }],
  }));
  return (
    <GestureHandlerRootView style={s.flex}>
      {c.showTabs && (
        <View
          style={s.tabs}
          onLayout={(e) => setTrack(e.nativeEvent.layout.width)}
        >
          {index >= 0 && slot > 0 && (
            <Animated.View
              pointerEvents="none"
              style={[s.indicator, { width: slot }, indicator]}
            />
          )}
          {c.tabs.map((tab, i) => (
            <SpringButton
              key={tab.feed}
              accessibilityRole="tab"
              accessibilityState={{ selected: index === i }}
              hitSlop={0}
              style={s.tab}
              onPress={() => choose(i)}
            >
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[s.label, index === i && s.selected]}
              >
                {tab.label}
              </Text>
            </SpringButton>
          ))}
        </View>
      )}
      <GestureDetector gesture={pan}>
        <Animated.View style={[s.flex, body]}>{children}</Animated.View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  tabs: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    flexDirection: 'row',
  },
  indicator: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    height: 2,
    backgroundColor: colors.ink,
  },
  tab: {
    flex: 1,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1,
  },
  label: { color: colors.muted, fontSize: 15, fontWeight: '500' },
  selected: { color: colors.ink, fontWeight: '700' },
});

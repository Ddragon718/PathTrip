import { colors } from '../lib/appearance';
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Animated, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from 'react-native-gesture-handler';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import type { Place } from '@pathtrip/api-client';
import { dropIndex, holdDelay, scrollStep } from '../../shared/placeOrder';

type Controls = {
  start: (from: number) => void;
  update: (from: number, dy: number) => void;
  finish: (from: number, success: boolean) => void;
  move: (from: number, to: number) => void;
};
function Handle({
  index,
  position,
  name,
  count,
  active,
  enabled,
  controls,
}: {
  index: number;
  position: number;
  name: string;
  count: number;
  active: boolean;
  enabled: boolean;
  controls: Controls;
}) {
  const handlers = useRef(controls);
  useLayoutEffect(() => {
    handlers.current = controls;
  });
  const pan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(enabled)
        .maxPointers(1)
        .activateAfterLongPress(holdDelay)
        .runOnJS(true)
        .onStart(() => handlers.current.start(index))
        .onUpdate(({ translationY }) =>
          handlers.current.update(index, translationY)
        )
        .onFinalize((_, success) => handlers.current.finish(index, success)),
    [index, enabled]
  );
  return (
    <GestureDetector gesture={pan}>
      <View
        accessible
        collapsable={false}
        style={[s.handle, active && s.handleActive]}
        accessibilityRole={enabled ? 'adjustable' : 'text'}
        accessibilityLabel={name + ' 순서'}
        accessibilityValue={{
          min: 1,
          max: count,
          now: position + 1,
          text: position + 1 + '번째',
        }}
        accessibilityHint={
          enabled
            ? '길게 누르고 위아래로 끌거나 위아래로 쓸어 순서를 바꾸세요.'
            : undefined
        }
        accessibilityActions={
          enabled
            ? [
                { name: 'increment', label: '아래로 이동' },
                { name: 'decrement', label: '위로 이동' },
              ]
            : []
        }
        onAccessibilityAction={({ nativeEvent: { actionName } }) => {
          if (
            enabled &&
            (actionName === 'increment' || actionName === 'decrement')
          )
            controls.move(index, index + (actionName === 'increment' ? 1 : -1));
        }}
      >
        <Text style={s.number}>{String(position + 1).padStart(2, '0')}</Text>
        {count > 1 && (
          <Ionicons name="reorder-two" size={18} color={colors.muted} />
        )}
      </View>
    </GestureDetector>
  );
}

type Drag = {
  from: number;
  to: number;
  dy: number;
  startY: number;
  heights: number[];
  top: number;
  frame: number;
};
export function PlaceScroll({
  focus,
  places,
  busy,
  header,
  children,
  renderRow,
  onMove,
}: {
  focus?: { id: number; from: 'map' | 'list' } | null;
  places: Place[];
  busy: boolean;
  header: ReactNode;
  children: ReactNode;
  renderRow: (place: Place, handle: ReactNode) => ReactNode;
  onMove: (from: number, to: number) => void;
}) {
  const scroll = useRef<ScrollView>(null);
  const bounds = useRef({ offset: 0, viewport: 0, top: 0 });
  const sizes = useRef(new Map<number, number>());
  const drag = useRef<Drag | null>(null);
  useEffect(() => {
    if (!focus || drag.current) return;
    const index = places.findIndex((place) => place.id === focus.id);
    if (index < 0) return;
    const target =
      focus.from === 'list'
        ? 0
        : bounds.current.top +
          places
            .slice(0, index)
            .reduce(
              (sum, item) => sum + (sizes.current.get(item.id) ?? 104),
              0
            );
    scroll.current?.scrollTo({ y: Math.max(0, target - 12), animated: true });
  }, [focus]);
  const y = useRef(new Animated.Value(0)).current;
  const [lift, setLift] = useState<{
    from: number;
    to: number;
    height: number;
  } | null>(null);
  useEffect(
    () => () => {
      if (drag.current) cancelAnimationFrame(drag.current.frame);
      drag.current = null;
    },
    []
  );
  const controls: Controls = {
    start(from) {
      if (drag.current || busy) return;
      const heights = places.map((p) => sizes.current.get(p.id) ?? 104);
      const height = heights[from]!;
      const top =
        bounds.current.top + heights.slice(0, from).reduce((a, b) => a + b, 0);
      const bottom = bounds.current.top + heights.reduce((a, b) => a + b, 0);
      const state: Drag = {
        from,
        to: from,
        dy: 0,
        startY: bounds.current.offset,
        heights,
        top,
        frame: 0,
      };
      drag.current = state;
      y.setValue(0);
      setLift({ from, to: from, height });
      void Haptics.selectionAsync().catch(() => {});
      function tick() {
        if (drag.current !== state) return;
        const { viewport, offset } = bounds.current;
        const finger = top - state.startY + height / 2 + state.dy;
        const delta = scrollStep(finger, viewport);
        if (delta && state.dy !== 0) {
          const next = Math.max(0, Math.min(bottom - viewport, offset + delta));
          if (next !== offset && (next - offset) * delta > 0) {
            bounds.current.offset = next;
            scroll.current?.scrollTo({ y: next, animated: false });
            controls.update(from, state.dy);
          }
        }
        state.frame = requestAnimationFrame(tick);
      }
      tick();
    },
    update(from, dy) {
      const d = drag.current;
      if (!d || d.from !== from) return;
      d.dy = dy;
      const offset = dy + bounds.current.offset - d.startY;
      const to = dropIndex(d.heights, from, offset);
      y.setValue(
        Math.max(
          bounds.current.top - d.top,
          Math.min(
            offset,
            d.heights.slice(from + 1).reduce((a, b) => a + b, 0)
          )
        )
      );
      if (d.to !== to) {
        d.to = to;
        setLift({ from, to, height: d.heights[from]! });
        void Haptics.selectionAsync().catch(() => {});
      }
    },
    finish(from, success) {
      const d = drag.current;
      if (!d || d.from !== from) return;
      cancelAnimationFrame(d.frame);
      drag.current = null;
      setLift(null);
      if (success && from !== d.to) onMove(from, d.to);
    },
    move(from, to) {
      if (!busy && !drag.current && to >= 0 && to < places.length)
        onMove(from, to);
    },
  };
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ScrollView
        ref={scroll}
        scrollEnabled={!lift}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={s.content}
        scrollEventThrottle={16}
        onLayout={(e) => {
          bounds.current.viewport = e.nativeEvent.layout.height;
        }}
        onScroll={(e) => {
          bounds.current.offset = e.nativeEvent.contentOffset.y;
        }}
      >
        {header}
        {places.length > 1 && (
          <View style={s.hint}>
            <Ionicons name="swap-vertical" color={colors.text} size={16} />
            <Text style={s.hintText}>
              번호를 꾹 누른 채 위아래로 옮겨 보세요
            </Text>
          </View>
        )}
        <View
          onLayout={(e) => {
            bounds.current.top = e.nativeEvent.layout.y;
          }}
        >
          {places.map((place, index) => {
            const active = lift?.from === index;
            const shift = !lift
              ? 0
              : index > lift.from && index <= lift.to
                ? -1
                : index < lift.from && index >= lift.to
                  ? 1
                  : 0;
            return (
              <Animated.View
                key={place.id}
                onLayout={(e) => {
                  sizes.current.set(place.id, e.nativeEvent.layout.height);
                }}
                style={[
                  {
                    transform: [
                      { translateY: active ? y : shift * (lift?.height ?? 0) },
                    ],
                  },
                  active && s.lifted,
                ]}
              >
                {renderRow(
                  place,
                  <Handle
                    index={index}
                    position={active ? lift.to : index + shift}
                    count={places.length}
                    name={place.name}
                    active={active}
                    enabled={!busy && places.length > 1}
                    controls={controls}
                  />
                )}
              </Animated.View>
            );
          })}
        </View>
        {children}
      </ScrollView>
    </GestureHandlerRootView>
  );
}
const s = StyleSheet.create({
  content: { paddingHorizontal: 18, paddingTop: 14 },
  hint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginHorizontal: 5,
    marginTop: 4,
    marginBottom: 12,
  },
  hintText: {
    fontSize: 12,
    color: colors.text,
    fontWeight: '600',
    flexShrink: 1,
  },
  handle: {
    width: 44,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
    backgroundColor: colors.paper,
  },
  handleActive: { backgroundColor: colors.selected },
  number: {
    fontWeight: '700',
    fontSize: 15,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  lifted: {
    zIndex: 5,
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 7 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 8,
  },
});

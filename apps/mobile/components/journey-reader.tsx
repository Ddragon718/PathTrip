import { colors, textStyle } from '../lib/appearance';
import { useState, type ReactNode } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  FadeIn,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Ionicons from '@expo/vector-icons/Ionicons';
import { channelPage } from '../lib/channel-paging';
import { settle } from '../lib/travel-motion';
import { stopAt, type Journey, type Photo } from '../lib/journeys';
import { SpringButton as Button } from './spring-button';
import { dockSpace } from './travel-nav';

const photos: Record<Photo, number> = {
  lighthouse: require('../assets/jeju/lighthouse.jpg'),
  cliffs: require('../assets/jeju/cliffs.jpg'),
  falls: require('../assets/jeju/falls.jpg'),
  beach: require('../assets/jeju/beach.jpg'),
  sea: require('../assets/jeju/sea.jpg'),
  woods: require('../assets/jeju/woods.jpg'),
};
export const reveal = FadeIn.duration(185).reduceMotion(ReduceMotion.System);

export function JourneyRow({
  item,
  open,
}: {
  item: Journey;
  open: () => void;
}) {
  const photo = item.stops[0]?.photo;
  return (
    <Button
      style={s.row}
      accessibilityRole="button"
      accessibilityLabel={item.title + ' 동선 열기'}
      onPress={open}
    >
      {photo ? <Image source={photos[photo]} style={s.thumbnail} /> : null}
      <View style={s.flex}>
        <Text style={s.rowTitle} numberOfLines={2}>
          {item.title}
        </Text>
        <Text style={s.byline} numberOfLines={1}>
          {item.author} · {photo ? '' : item.region + ' · '}
          {item.stops.length}곳
        </Text>
      </View>
      <Ionicons name="chevron-forward" color="#999E9F" size={16} />
    </Button>
  );
}

type ReaderProps = {
  item: Journey;
  index: number;
  pick: (index: number) => void;
  heading: ReactNode;
};

function Path({ item, index, pick }: Omit<ReaderProps, 'heading'>) {
  const [width, setWidth] = useState(0);
  const count = item.stops.length;
  const pan = Gesture.Pan()
    .activeOffsetX([-5, 5])
    .failOffsetY([-10, 10])
    .onUpdate(({ x }) => {
      const next = stopAt(x, width, count);
      if (index !== next) scheduleOnRN(pick, next);
    });
  const line = (
    <View style={s.rail} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {item.stops.map((stop, i) => (
        <Pressable
          key={i}
          style={[s.stop, count > 3 && s.longStop]}
          onPress={() => pick(i)}
          accessibilityRole="button"
          accessibilityLabel={stop.name}
          accessibilityState={{ selected: i === index }}
        >
          <View style={s.node}>
            {i > 0 && (
              <View style={[s.link, { left: 0 }, i <= index && s.traced]} />
            )}
            {i < count - 1 && (
              <View style={[s.link, { right: 0 }, i < index && s.traced]} />
            )}
            <View style={s.halo}>
              <View style={i === index ? s.activeDot : s.dot} />
            </View>
          </View>
          <Text numberOfLines={2} style={[s.stopName, i === index && s.chosen]}>
            {stop.name}
          </Text>
        </Pressable>
      ))}
    </View>
  );
  return count > 3 ? (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentOffset={{ x: Math.max(0, index - 1) * 128, y: 0 }}
    >
      {line}
    </ScrollView>
  ) : (
    <GestureDetector gesture={pan}>{line}</GestureDetector>
  );
}

export function JourneyCover({
  item,
  index,
  pick,
  heading,
  position,
  count,
  move,
  open,
}: ReaderProps & {
  position: number;
  count: number;
  move: (position: number) => void;
  open: () => void;
}) {
  const { width, height, fontScale } = useWindowDimensions();
  const inset = useSafeAreaInsets();
  const available = height - inset.top - inset.bottom - dockSpace - 61;
  const short = available < 440 || fontScale > 1.25;
  const size = Math.min(
    width * 1.03,
    Math.max(205, available - 230 * Math.max(1, fontScale))
  );
  const stop = item.stops[index]!;
  const length = item.stops.length;
  const offsetX = useSharedValue(0);
  const offsetY = useSharedValue(0);
  const pan = Gesture.Pan()
    .maxPointers(1)
    .minDistance(10)
    .onUpdate((e) => {
      const across = Math.abs(e.translationX) > Math.abs(e.translationY);
      offsetX.value = across ? e.translationX * 0.23 : 0;
      offsetY.value = across ? 0 : e.translationY * 0.21;
    })
    .onEnd((e, ok) => {
      if (!ok) return;
      const { translationX: x, translationY: y } = e;
      const next = channelPage(index, length, width, x, y, e.velocityX);
      const route = channelPage(position, count, size, y, x, e.velocityY);
      if (next !== index) scheduleOnRN(pick, next);
      else if (route !== position) scheduleOnRN(move, route);
    })
    .onFinalize(() => {
      offsetX.value = withSpring(0, settle);
      offsetY.value = withSpring(0, settle);
    });
  const motion = useAnimatedStyle(() => ({
    transform: [{ translateX: offsetX.value }, { translateY: offsetY.value }],
  }));
  const body = (
    <>
      <GestureDetector gesture={pan}>
        <Animated.View style={[{ height: size }, s.cover, motion]}>
          <Pressable
            accessibilityRole="button"
            style={s.flex}
            onPress={() => pick((index + 1) % length)}
            accessibilityLabel={stop.name + ' · 다음 장소'}
            accessibilityHint="옆으로 밀면 장소가 바뀌고 위아래로 밀면 다른 동선이 열려요."
            accessibilityActions={[
              { name: 'increment', label: '다음 동선' },
              { name: 'decrement', label: '이전 동선' },
            ]}
            onAccessibilityAction={({ nativeEvent }) =>
              move(position + (nativeEvent.actionName === 'increment' ? 1 : -1))
            }
          >
            <Animated.View
              entering={reveal}
              key={item.id + '-' + index}
              style={s.flex}
            >
              {stop.photo ? (
                <Image
                  source={photos[stop.photo]}
                  resizeMode="cover"
                  style={s.photo}
                />
              ) : (
                <View style={s.excerpt}>
                  <Text style={s.ordinal}>
                    {String(index + 1).padStart(2, '0')} / {length}
                  </Text>
                  <Text style={s.place} numberOfLines={2}>
                    {stop.name}
                  </Text>
                  <Text style={s.passage} numberOfLines={size < 320 ? 2 : 5}>
                    {item.description}
                  </Text>
                </View>
              )}
            </Animated.View>
          </Pressable>
        </Animated.View>
      </GestureDetector>
      {heading}
      <View style={[s.path, short && { minHeight: 112 }]}>
        <Path item={item} index={index} pick={pick} />
      </View>
      {short && (
        <Button style={s.read} accessibilityRole="button" onPress={open}>
          <Text style={s.chosen}>동선 읽기</Text>
        </Button>
      )}
    </>
  );
  return short ? (
    <ScrollView contentContainerStyle={{ flexGrow: 1 }}>{body}</ScrollView>
  ) : (
    <View style={s.flex}>{body}</View>
  );
}

export function JourneyTimeline({ item, index, pick, heading }: ReaderProps) {
  const { fontScale } = useWindowDimensions();
  const timed = item.id < 0;
  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={s.timeline}
    >
      {heading}
      {!!item.description && (
        <Text selectable style={s.description}>
          {item.description}
        </Text>
      )}
      <View style={s.entries}>
        {item.stops.map((stop, i) => {
          const expanded = i === index;
          const label = stop.time ?? String(i + 1).padStart(2, '0');
          return (
            <Button
              key={i}
              style={s.entry}
              onPress={() => pick(i)}
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              accessibilityLabel={label + ' ' + stop.name}
            >
              <Text
                style={[
                  s.time,
                  { width: (timed ? 51 : 32) * Math.min(fontScale, 1.6) },
                  expanded && s.chosen,
                ]}
                maxFontSizeMultiplier={1.6}
              >
                {label}
              </Text>
              <View style={s.spine}>
                {i > 0 && <View style={[s.vertical, { top: 0, height: 20 }]} />}
                {i < item.stops.length - 1 && (
                  <View style={[s.vertical, { top: 20, bottom: 0 }]} />
                )}
                <View style={s.halo}>
                  <View style={expanded ? s.activeDot : s.dot} />
                </View>
              </View>
              <View style={s.flex}>
                <View style={s.entryHeading}>
                  <Text style={[s.name, expanded && s.chosen]}>
                    {stop.name}
                  </Text>
                  {!expanded && timed && (
                    <Ionicons name="chevron-down" size={15} color="#999E9F" />
                  )}
                </View>
                {expanded && stop.photo && (
                  <Animated.View entering={reveal} style={s.record}>
                    <View style={s.landscape}>
                      <Image
                        source={photos[stop.photo]}
                        style={s.photo}
                        resizeMode="cover"
                        accessibilityLabel={stop.name}
                      />
                    </View>
                    <Text style={s.note}>{stop.note}</Text>
                  </Animated.View>
                )}
              </View>
            </Button>
          );
        })}
      </View>
      {timed && (
        <Text style={s.foot}>
          PathTrip 예시 동선 · 시간은 추천 방문 시각이에요.
        </Text>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  row: {
    flexDirection: 'row',
    gap: 18,
    paddingVertical: 14.5,
    alignItems: 'center',
    minHeight: 88,
  },
  thumbnail: { width: 85, height: 85, borderRadius: 5 },
  rowTitle: textStyle.heading,
  byline: {
    fontSize: 14,
    color: colors.muted,
    letterSpacing: -0.2,
    marginTop: 8,
  },
  cover: { backgroundColor: colors.subtle, overflow: 'hidden' },
  photo: { width: '100%', height: '100%' },
  excerpt: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 12,
  },
  ordinal: { color: '#626869', fontVariant: ['tabular-nums'], fontSize: 14 },
  place: {
    color: colors.ink,
    fontSize: 29,
    letterSpacing: -0.86,
    fontWeight: '600',
  },
  passage: { color: '#404748', fontSize: 16, lineHeight: 25 },
  path: { flex: 1, minHeight: 82, justifyContent: 'center', paddingBottom: 15 },
  rail: { flexDirection: 'row', alignItems: 'flex-start' },
  stop: {
    flex: 1,
    alignItems: 'center',
    minHeight: 68,
    paddingTop: 12,
    gap: 8,
  },
  longStop: { flex: 0, width: 128 },
  node: {
    height: 16,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  link: {
    width: '50%',
    height: 1.2,
    position: 'absolute',
    backgroundColor: colors.line,
  },
  traced: { backgroundColor: colors.ink },
  halo: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: 'white',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#B4BABA' },
  activeDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.ink,
  },
  stopName: {
    fontSize: 14,
    letterSpacing: -0.36,
    textAlign: 'center',
    color: colors.muted,
    paddingHorizontal: 6,
  },
  chosen: { fontWeight: '600', color: colors.ink },
  read: { alignItems: 'center', padding: 15 },
  timeline: { paddingBottom: 26 },
  description: {
    marginTop: 18,
    paddingHorizontal: 22,
    fontSize: 16,
    lineHeight: 25,
    color: '#323738',
  },
  entries: { marginTop: 35, paddingHorizontal: 22 },
  entry: { flexDirection: 'row', minHeight: 81 },
  time: {
    fontVariant: ['tabular-nums'],
    paddingTop: 12,
    color: '#686E6E',
    fontSize: 15,
    letterSpacing: -0.4,
  },
  spine: { width: 18, marginRight: 16, alignItems: 'center', paddingTop: 13 },
  vertical: { position: 'absolute', width: 1, backgroundColor: colors.line },
  entryHeading: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  name: {
    color: colors.ink,
    fontSize: 17.5,
    letterSpacing: -0.4,
    fontWeight: '500',
    flex: 1,
  },
  record: { paddingBottom: 56, gap: 12, paddingTop: 4 },
  landscape: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: 4,
    overflow: 'hidden',
  },
  note: { fontSize: 14, lineHeight: 21, color: '#464D4E', letterSpacing: -0.3 },
  foot: {
    color: '#696F70',
    fontSize: 13,
    marginHorizontal: 22,
    lineHeight: 20,
  },
});

import { useState, type ReactNode } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, {
  FadeIn,
  ReduceMotion,
  useReducedMotion,
} from 'react-native-reanimated';
import type { CreatorPost } from '@pathtrip/api-client';
import { TravelCover } from './travel-cover';
import { SpringButton as Button } from './spring-button';
import { colors, textStyle } from '../lib/appearance';
import { endpoints } from '../lib/travel-art';

const fade = FadeIn.duration(170).reduceMotion(ReduceMotion.System);
export function PostGallery({
  title,
  posts,
  story,
}: {
  title: string;
  posts: CreatorPost[];
  story: (post: CreatorPost, close: () => void) => ReactNode;
}) {
  const { width, fontScale } = useWindowDimensions();
  const [list, setList] = useState(true);
  const [id, setId] = useState<number | null>(null);
  const selected = posts.find((post) => post.id === id);
  const close = () => setId(null);
  const reduce = useReducedMotion();
  const wide = width >= 355 && fontScale < 1.4;
  return (
    <>
      <View style={s.heading}>
        <Text accessibilityRole="header" style={s.title}>
          {title}
        </Text>
        {!!posts.length &&
          [true, false].map((mode) => (
            <Button
              key={String(mode)}
              hitSlop={0}
              accessibilityLabel={mode ? '목록으로 보기' : '격자로 보기'}
              accessibilityRole="button"
              accessibilityState={{ selected: mode === list }}
              onPress={() => setList(mode)}
              style={s.icon}
            >
              <Ionicons
                name={mode ? 'list-outline' : 'grid-outline'}
                size={21}
                color={mode === list ? colors.ink : colors.muted}
              />
            </Button>
          ))}
      </View>
      <Animated.View
        key={list ? 'list' : 'grid'}
        entering={fade}
        style={list ? null : s.grid}
      >
        {posts.map((post) => (
          <View key={post.id} style={!list && [s.cell, wide && s.half]}>
            <Button
              style={list ? s.row : s.tile}
              hitSlop={0}
              accessibilityRole="button"
              accessibilityLabel={post.title + ' 게시물 열기'}
              accessibilityHint={
                post.author.nickname +
                ', ' +
                post.region +
                ', ' +
                post.stops.length +
                '곳'
              }
              onPress={() => setId(post.id)}
            >
              <View style={list ? s.copy : s.tileCopy}>
                <Text style={s.meta} numberOfLines={1}>
                  {post.author.nickname} · {post.region} · {post.stops.length}곳
                </Text>
                <Text
                  style={s.subject}
                  numberOfLines={2}
                  lineBreakStrategyIOS="hangul-word"
                >
                  {post.title}
                </Text>
                {!list && (
                  <View style={s.line}>
                    <TravelCover count={post.stops.length} />
                  </View>
                )}
                <Text style={s.endpoints} numberOfLines={list ? 1 : 2}>
                  {endpoints(post.stops)}
                </Text>
              </View>
              {list && (
                <Ionicons
                  name="chevron-forward"
                  size={17}
                  color={colors.muted}
                />
              )}
            </Button>
          </View>
        ))}
      </Animated.View>
      {!!selected && (
        <Modal
          visible
          animationType={reduce ? 'none' : 'slide'}
          presentationStyle="pageSheet"
          allowSwipeDismissal
          onRequestClose={close}
        >
          <SafeAreaView style={s.detail} edges={['left', 'right', 'bottom']}>
            <View style={s.grab} />
            <View style={s.detailTop}>
              <Text style={s.title}>동선 게시물</Text>
              <Button
                accessibilityRole="button"
                accessibilityLabel="게시물 닫기"
                onPress={close}
                style={s.icon}
              >
                <Ionicons name="close" size={24} color={colors.ink} />
              </Button>
            </View>
            <ScrollView contentContainerStyle={s.detailContent}>
              {story(selected, close)}
            </ScrollView>
          </SafeAreaView>
        </Modal>
      )}
    </>
  );
}
const s = StyleSheet.create({
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginBottom: -7,
  },
  title: { ...textStyle.heading, flex: 1 },
  icon: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 },
  cell: { width: '100%', padding: 5 },
  half: { width: '50%' },
  tile: {
    backgroundColor: colors.subtle,
    borderRadius: 9,
    flexGrow: 1,
    paddingHorizontal: 13,
    paddingVertical: 17,
  },
  row: {
    flexDirection: 'row',
    gap: 14,
    alignItems: 'center',
    borderBottomColor: colors.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 18,
  },
  copy: { flex: 1, gap: 6 },
  tileCopy: { minHeight: 141, gap: 8 },
  line: { marginTop: 'auto', paddingTop: 10 },
  meta: { fontSize: 13, color: colors.muted },
  endpoints: { fontSize: 14, color: colors.text, lineHeight: 20 },
  subject: { ...textStyle.heading, lineHeight: 24 },
  detail: { flex: 1, backgroundColor: colors.paper },
  grab: {
    height: 4,
    width: 40,
    borderRadius: 3,
    marginTop: 10,
    backgroundColor: colors.line,
    alignSelf: 'center',
  },
  detailTop: {
    paddingLeft: 22,
    paddingRight: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  detailContent: { paddingHorizontal: 22, paddingBottom: 28 },
});

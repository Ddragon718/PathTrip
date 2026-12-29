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
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, {
  FadeIn,
  ReduceMotion,
  useReducedMotion,
} from 'react-native-reanimated';
import type { CreatorPost } from '@pathtrip/api-client';
import { TravelCover } from './travel-cover';
import { SpringButton as Button } from './spring-button';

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
  const [list, setList] = useState(false);
  const [id, setId] = useState<number | null>(null);
  const selected = posts.find((post) => post.id === id);
  const close = () => setId(null);
  const reduce = useReducedMotion();
  const columns = fontScale > 1.24 || width < 355 ? 2 : 3;
  return (
    <>
      <View style={s.heading}>
        <Text accessibilityRole="header" style={s.title}>
          {title}
        </Text>
        {!!posts.length &&
          [false, true].map((mode) => (
            <Button
              key={String(mode)}
              hitSlop={0}
              accessibilityLabel={mode ? '목록으로 보기' : '격자로 보기'}
              accessibilityRole="button"
              accessibilityState={{ selected: mode === list }}
              onPress={() => setList(mode)}
              style={[s.icon, mode === list && s.active]}
            >
              <Ionicons
                name={mode ? 'list-outline' : 'grid-outline'}
                size={20}
                color={ink}
              />
            </Button>
          ))}
      </View>
      {list ? (
        <Animated.View key="list" entering={fade} style={s.list}>
          {posts.map((p) => (
            <View key={p.id}>{story(p, close)}</View>
          ))}
        </Animated.View>
      ) : (
        <Animated.View key="grid" entering={fade} style={s.grid}>
          {posts.map((post) => (
            <View
              key={post.id}
              style={{ width: columns === 3 ? '33.333%' : '50%', padding: 2 }}
            >
              <Button
                style={s.tile}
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
                <TravelCover region={post.region} id={post.id} />
                <LinearGradient
                  colors={['transparent', '#0B27236E', '#061F20EB']}
                  locations={[0, 0.36, 1]}
                  style={s.shade}
                />
                <View style={s.copy}>
                  <Text style={s.small} numberOfLines={1}>
                    {post.region} · {post.stops.length}곳
                  </Text>
                  <Text
                    style={s.subject}
                    numberOfLines={2}
                    lineBreakStrategyIOS="hangul-word"
                  >
                    {post.title}
                  </Text>
                </View>
              </Button>
            </View>
          ))}
        </Animated.View>
      )}
      {!!selected && (
        <Modal
          visible
          animationType={reduce ? 'none' : 'slide'}
          presentationStyle="pageSheet"
          allowSwipeDismissal
          onRequestClose={close}
        >
          <SafeAreaView style={s.detail}>
            <View style={s.grab} />
            <View style={s.detailTop}>
              <Text style={s.title}>동선 게시물</Text>
              <Button
                accessibilityRole="button"
                accessibilityLabel="게시물 닫기"
                onPress={close}
                style={[s.icon, s.active]}
              >
                <Ionicons name="close" size={21} color={ink} />
              </Button>
            </View>
            <ScrollView contentContainerStyle={s.detailContent}>
              <View style={s.landscape}>
                <TravelCover id={selected.id} region={selected.region} />
              </View>
              {story(selected, close)}
            </ScrollView>
          </SafeAreaView>
        </Modal>
      )}
    </>
  );
}
const ink = '#173E35';
const s = StyleSheet.create({
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: -6,
    marginTop: 3,
  },
  title: {
    flex: 1,
    color: ink,
    fontWeight: '800',
    letterSpacing: -0.6,
    fontSize: 18,
  },
  list: { gap: 16 },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  active: { backgroundColor: '#E6EFE3' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -12 },
  tile: {
    borderRadius: 13,
    overflow: 'hidden',
    aspectRatio: 0.78,
    backgroundColor: ink,
    borderCurve: 'continuous',
  },
  shade: { position: 'absolute', bottom: 0, left: 0, right: 0, height: '56%' },
  copy: { position: 'absolute', bottom: 11, left: 9, right: 8, gap: 4 },
  small: { fontSize: 11, fontWeight: '600', color: '#E5F4D3' },
  subject: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: '#FFFFFF',
  },
  detail: { flex: 1, backgroundColor: '#F4F6F0' },
  grab: {
    height: 5,
    width: 40,
    borderRadius: 4,
    marginTop: 9,
    backgroundColor: '#BCC9C1',
    alignSelf: 'center',
  },
  detailTop: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },
  landscape: {
    height: 180,
    overflow: 'hidden',
    borderRadius: 22,
    marginBottom: 12,
  },
  detailContent: { paddingHorizontal: 14, paddingBottom: 28 },
});

import { colors, textStyle, field } from '../lib/appearance';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  ScrollView,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import type { CreatorApi } from '../../shared/creator';
import {
  collection,
  guides,
  searchJourneys,
  type Journey,
} from '../lib/journeys';
import { useBookmarks, usePublished } from '../lib/use-journeys';
import { SpringButton as Button } from './spring-button';
import { SwipeScreen } from './SwipeScreen';
import { JourneyCover, JourneyRow, JourneyTimeline } from './journey-reader';
import { TravelNav } from './travel-nav';
import { NeighborhoodEntry } from './neighborhood';
import { JourneyImport, type ImportProps } from './journey-import';
import { ReportPost } from './report-post';

export type HomeTab = 'home' | 'trips' | 'saved';
export type DiscoverProps = ImportProps & {
  isDemo?: boolean;
  account: number | null;
  api: CreatorApi;
  tab: HomeTab;
  select: (tab: HomeTab) => void;
  visible: boolean;
  onCreate: () => void;
  onCreator: (explore?: boolean, author?: number) => void;
};
type Choice = { id: number; index: number };
const first = { id: guides[0]!.id, index: 0 };
export function Discover({
  account,
  api,
  tab,
  select,
  visible,
  onCreate,
  onCreator,
  trips,
  onImported,
}: DiscoverProps) {
  const [cover, setCover] = useState<Choice>(first);
  const [detail, setDetail] = useState<Choice | null>(null);
  const [listing, setListing] = useState(false);
  const [query, setQuery] = useState('');
  const [reverse, setReverse] = useState(false);
  const bookmarks = useBookmarks(account);
  const saved = tab === 'saved';
  const posts = usePublished(
    api,
    visible && tab !== 'trips',
    saved ? bookmarks.ids : null,
    detail?.id ?? (saved || listing ? 0 : cover.id),
    listing ? query.trim() : '',
    listing && reverse
  );
  useEffect(() => {
    // This tab also changes outside Discover (e.g. from the creator screen).
    setDetail(null);
    setQuery('');
    setListing(false);
    setReverse(false);
    setCover(first);
  }, [tab, account]);
  function switchTab(next: HomeTab) {
    setDetail(null);
    setListing(false);
    setQuery('');
    select(next);
  }
  if (tab === 'trips') return null;
  const list = saved || listing;
  const feed = [...guides, ...posts.items];
  const current = detail ?? cover;
  const item = feed.find((j) => j.id === current.id) ?? guides[0]!;
  const index =
    item.id === current.id ? Math.min(current.index, item.stops.length - 1) : 0;
  const marked = bookmarks.ids.includes(item.id);
  const pick = (n: number) =>
    (detail ? setDetail : setCover)({ id: item.id, index: n });
  const move = (n: number) => {
    const next = feed[n];
    if (next) setCover({ id: next.id, index: 0 });
  };
  const open = () => setDetail({ id: item.id, index });
  const home = () => switchTab('home');
  function back() {
    Keyboard.dismiss();
    if (detail) {
      if (!list) setCover(detail);
      setDetail(null);
    } else if (saved) select('trips');
    else home();
  }
  const heading = (
    <View style={s.info}>
      <View style={s.titleRow}>
        {detail ? (
          <Text accessibilityRole="header" style={[s.title, s.flex]}>
            {item.title}
          </Text>
        ) : (
          <Button
            accessibilityRole="button"
            accessibilityLabel="동선 읽기"
            onPress={open}
            style={[s.flex, s.target]}
          >
            <Text style={s.title} numberOfLines={2}>
              {item.title}
            </Text>
          </Button>
        )}
        <Button
          accessibilityRole="button"
          accessibilityLabel={marked ? '저장 취소' : '동선 저장'}
          disabled={!bookmarks.ready}
          accessibilityState={{ selected: marked }}
          style={s.icon}
          onPress={() => void bookmarks.toggle(item.id)}
        >
          <Ionicons
            name={marked ? 'bookmark' : 'bookmark-outline'}
            size={22}
            color={colors.ink}
          />
        </Button>
      </View>
      <View style={s.author}>
        {item.authorId === undefined ? (
          <Text style={s.signature}>{item.author}</Text>
        ) : (
          <Button
            accessibilityRole="button"
            accessibilityLabel={item.author + ' 채널 보기'}
            hitSlop={10}
            onPress={() => onCreator(false, item.authorId)}
            style={{ maxWidth: '50%' }}
          >
            <Text numberOfLines={1} style={s.signature}>
              {item.author}
            </Text>
          </Button>
        )}
        <Text style={s.byline} numberOfLines={1}>
          {' '}
          · {item.region} · {item.stops.length}곳
        </Text>
      </View>
      {!!detail && (
        <>
          <JourneyImport
            api={api}
            trips={trips}
            onImported={onImported}
            stops={item.stops.map((stop) => stop.name)}
            region={item.region}
          />
          {item.id > 0 && item.authorId !== account && (
            <ReportPost key={item.id} api={api} id={item.id} />
          )}
        </>
      )}
    </View>
  );
  function rows(items: Journey[]) {
    return items.map((j) => (
      <JourneyRow
        key={j.id}
        item={j}
        open={() => {
          Keyboard.dismiss();
          setDetail({ id: j.id, index: 0 });
        }}
      />
    ));
  }
  const local = saved
    ? bookmarks.ids.flatMap((id) => feed.filter((j) => j.id === id))
    : searchJourneys(collection, query, reverse);
  const publicRows = saved
    ? []
    : searchJourneys(posts.items, query, account === null && reverse);
  const sub = !!detail || list;
  return (
    <GestureHandlerRootView style={s.page}>
      <SwipeScreen style={s.page} inline enabled={sub} onBack={back}>
        <StatusBar barStyle="dark-content" />
        <View style={s.header}>
          {sub && (
            <Button
              style={s.icon}
              accessibilityRole="button"
              accessibilityLabel="뒤로"
              onPress={back}
            >
              <Ionicons name="chevron-back" size={24} />
            </Button>
          )}
          {detail || saved ? (
            <Text style={s.screen}>{detail ? '여행 동선' : '저장한 동선'}</Text>
          ) : listing ? (
            <TextInput
              value={query}
              onChangeText={setQuery}
              accessibilityLabel="여행 검색"
              maxLength={100}
              clearButtonMode="while-editing"
              placeholder="지역, 장소, 여행자 검색"
              placeholderTextColor="#757A7C"
              style={s.input}
              returnKeyType="search"
            />
          ) : (
            <>
              <Text style={s.logo}>PathTrip</Text>
              <NeighborhoodEntry
                compact
                demo={account === null}
                onBlocked={posts.refresh}
              />
              <Button
                style={s.icon}
                accessibilityRole="button"
                accessibilityLabel="동선 목록과 검색"
                onPress={() => setListing(true)}
              >
                <Ionicons name="search-outline" size={23} />
              </Button>
            </>
          )}
          <Button
            style={s.icon}
            accessibilityRole="button"
            accessibilityLabel="새 여행 만들기"
            onPress={onCreate}
          >
            <Ionicons name="add" size={28} />
          </Button>
        </View>
        {detail ? (
          item.id !== detail.id ? (
            <View style={s.empty}>
              {posts.loading ? (
                <ActivityIndicator />
              ) : (
                <Text style={s.secondary}>
                  {posts.error
                    ? '연결을 확인하고 다시 시도해 주세요.'
                    : '동선을 찾을 수 없어요.'}
                </Text>
              )}
              {posts.error && (
                <Button
                  accessibilityRole="button"
                  style={s.target}
                  onPress={posts.refresh}
                >
                  <Text style={s.signature}>다시 불러오기</Text>
                </Button>
              )}
              {!posts.loading &&
                !posts.error &&
                bookmarks.ids.includes(detail.id) && (
                  <Button
                    accessibilityRole="button"
                    style={s.target}
                    onPress={() => {
                      void bookmarks.toggle(detail.id);
                      back();
                    }}
                  >
                    <Text style={s.secondary}>책갈피에서 지우기</Text>
                  </Button>
                )}
            </View>
          ) : (
            <JourneyTimeline
              item={item}
              index={index}
              pick={pick}
              heading={heading}
            />
          )
        ) : list ? (
          <ScrollView
            refreshControl={
              <RefreshControl
                refreshing={posts.loading}
                onRefresh={posts.refresh}
              />
            }
            contentContainerStyle={s.results}
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
          >
            {!saved && !query.trim() && (
              <NeighborhoodEntry
                demo={account === null}
                onBlocked={posts.refresh}
              />
            )}
            {!saved && (
              <View style={s.order}>
                <Text style={s.section} accessibilityRole="header">
                  {query.trim() ? '검색 결과' : '제주'}
                </Text>
                <Button
                  onPress={() => setReverse(!reverse)}
                  accessibilityRole="button"
                  style={s.sort}
                >
                  <Text style={s.secondary}>
                    {reverse ? '오래된순' : '최신순'}
                  </Text>
                  <Ionicons
                    name="chevron-down"
                    size={14}
                    color={colors.muted}
                  />
                </Button>
              </View>
            )}
            {rows(local)}
            {!saved && !query.trim() && (
              <Text
                style={[s.section, { marginTop: 20 }]}
                accessibilityRole="header"
              >
                여행자 동선
              </Text>
            )}
            {rows(publicRows)}
            {saved &&
              !posts.error &&
              !posts.loading &&
              bookmarks.ids
                .filter((id) => !feed.some((j) => j.id === id))
                .map((id) => (
                  <Button
                    key={id}
                    style={s.target}
                    accessibilityRole="button"
                    onPress={() => void bookmarks.toggle(id)}
                  >
                    <Text style={s.secondary}>
                      삭제되었거나 비공개인 동선 · 책갈피 지우기
                    </Text>
                  </Button>
                ))}
            {!local.length &&
              (!saved || (bookmarks.ready && !bookmarks.ids.length)) &&
              !publicRows.length &&
              !posts.more &&
              !posts.loading &&
              !posts.error && (
                <View style={s.empty}>
                  <Text style={s.secondary}>
                    {saved
                      ? '동선의 책갈피를 누르면 여기에 모여요.'
                      : '일치하는 동선이 없어요.'}
                  </Text>
                  {saved && (
                    <Button
                      accessibilityRole="button"
                      style={s.target}
                      onPress={home}
                    >
                      <Text style={s.signature}>동선 둘러보기</Text>
                    </Button>
                  )}
                </View>
              )}
            {posts.loading ? (
              <ActivityIndicator />
            ) : posts.error || posts.more ? (
              <Button
                accessibilityRole="button"
                style={[s.target, { alignItems: 'center' }]}
                onPress={posts.load}
              >
                <Text style={s.secondary}>
                  {posts.error
                    ? '여행자 동선 다시 불러오기'
                    : '여행자 동선 더 보기'}
                </Text>
              </Button>
            ) : null}
          </ScrollView>
        ) : (
          <JourneyCover
            item={item}
            index={index}
            pick={pick}
            heading={heading}
            position={feed.indexOf(item)}
            count={feed.length}
            move={move}
            open={open}
          />
        )}
        <TravelNav
          current={saved ? 'trips' : 'home'}
          onHome={home}
          onTrips={() => switchTab('trips')}
          onCreator={() => onCreator()}
          busy={false}
        />
      </SwipeScreen>
    </GestureHandlerRootView>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: 'white' },
  flex: { flex: 1 },
  header: {
    height: 61,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    gap: 2,
  },
  logo: { ...textStyle.wordmark, flex: 1, paddingLeft: 11 },
  icon: {
    width: 46,
    minHeight: 46,
    justifyContent: 'center',
    alignItems: 'center',
  },
  screen: {
    flex: 1,
    fontSize: 17,
    fontWeight: '600',
    letterSpacing: -0.45,
    color: colors.ink,
    textAlign: 'center',
  },
  input: { ...field, flex: 1, minHeight: 44, paddingHorizontal: 10 },
  target: { minHeight: 44, justifyContent: 'center' },
  info: { paddingTop: 19, paddingLeft: 22, paddingRight: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: textStyle.title,
  author: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    paddingVertical: 4,
  },
  signature: textStyle.label,
  byline: { fontSize: 14, letterSpacing: -0.25, color: colors.muted, flex: 1 },
  order: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 54,
  },
  sort: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  section: {
    fontWeight: '700',
    fontSize: 25,
    color: colors.ink,
    letterSpacing: -0.8,
  },
  secondary: { fontSize: 14, color: colors.muted },
  empty: {
    minHeight: 155,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 14,
  },
  results: { paddingHorizontal: 22, paddingBottom: 26 },
});

import { useCallback, useRef, useState, type ReactNode } from 'react';
import {
  Keyboard,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import type { Place, Trip } from '@pathtrip/api-client';
import { period, tripLength, homeFeed } from '../../shared/home-feed';
import { useHomeFeed } from '../../shared/use-home-feed';
import type { TripManager } from '../../shared/use-trip-manager';
import { findTrips } from '../lib/home-map';
import { panelTravel } from '../lib/travel-motion';
import { MapBackdrop, StopStrip, useHomeMap } from './home-map';
import { TravelNav, dockSpace } from './travel-nav';
import { TripDrawer } from './trip-drawer';
import { SpringButton as Button } from './spring-button';
import { TravelCover } from './travel-cover';

type Props = {
  trips: Trip[];
  nickname: string;
  badge: string;
  busy: boolean;
  manager: TripManager;
  notice: ReactNode;
  load: (trip: Trip) => Promise<Place[]>;
  open: (trip: Trip) => void;
  onDiscover: () => void;
  onSaved: () => void;
  onCreator: (explore?: boolean) => void;
  onCreate: () => void;
};

export function HomeHub({
  trips,
  nickname,
  badge,
  busy,
  manager,
  notice,
  load,
  open,
  onDiscover,
  onSaved,
  onCreator,
  onCreate,
}: Props) {
  const scroll = useRef<ScrollView>(null);
  const { height, fontScale } = useWindowDimensions();
  const inset = useSafeAreaInsets();
  const [showList, setShowList] = useState(false);
  const [query, setQuery] = useState('');
  const { today, featured, status, sections } = useHomeFeed(trips, false);
  const map = useHomeMap(featured, load);
  const { managing, setManaging } = manager;
  const filtered = findTrips(trips, query);
  const searching = !!query.trim();
  const groups =
    managing || searching ? homeFeed(filtered, today, true).sections : sections;
  const travel = panelTravel(height, inset.top, inset.bottom, fontScale);
  const fixed = !travel || (!featured && trips.length > 0);
  const expanded = fixed || showList || managing;
  const reset = useCallback(() => {
    Keyboard.dismiss();
    setQuery('');
    setManaging(false);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [setManaging]);
  const expand = useCallback(
    (up: boolean) => {
      if (!up) reset();
      setShowList(up);
    },
    [reset]
  );
  function manage() {
    reset();
    setShowList(false);
    setManaging(!managing);
  }
  function leave(action: () => void) {
    Keyboard.dismiss();
    if (managing) reset();
    action();
  }
  const canToggle = !fixed && !managing;
  const heading = managing
    ? '여행 관리'
    : searching
      ? '검색 결과'
      : nickname + '님의 여행';
  const header = (
    <View style={s.header}>
      {canToggle && <View style={s.grab} />}
      <Button
        style={s.switcher}
        accessibilityRole={canToggle ? 'button' : 'header'}
        accessibilityLabel={
          canToggle
            ? expanded
              ? '지도로 돌아가기'
              : '내 여행 목록 펼치기'
            : heading
        }
        accessibilityState={{ expanded }}
        disabled={!canToggle}
        onPress={() => expand(!expanded)}
      >
        <Text style={s.heading} numberOfLines={1}>
          {heading}
        </Text>
        {canToggle && (
          <Ionicons
            name={expanded ? 'chevron-down' : 'chevron-up'}
            size={17}
            color={ink}
          />
        )}
        {!!badge && <Text style={s.badge}>{badge}</Text>}
      </Button>
      {!!trips.length && (
        <Button
          disabled={busy}
          accessibilityRole="button"
          onPress={manage}
          style={s.manage}
        >
          <Text style={s.manageText}>{managing ? '완료' : '여행 관리'}</Text>
        </Button>
      )}
    </View>
  );
  return (
    <GestureHandlerRootView style={s.page}>
      <StatusBar barStyle="dark-content" />
      <MapBackdrop
        map={map}
        expanded={expanded}
        top={inset.top}
        height={inset.top + 68 + travel}
      />
      <View
        style={[
          s.layout,
          {
            paddingTop: inset.top,
            paddingLeft: inset.left,
            paddingRight: inset.right,
          },
        ]}
        pointerEvents="box-none"
      >
        <View style={s.top}>
          {trips.length ? (
            <View style={s.searchShell}>
              <BlurView
                style={s.search}
                intensity={80}
                tint="systemMaterialLight"
              >
                <Ionicons name="search" size={22} color={ink} />
                <TextInput
                  accessibilityLabel="내 여행 검색"
                  placeholder="여행 이름이나 지역 검색"
                  placeholderTextColor="#53665F"
                  style={s.input}
                  value={query}
                  returnKeyType="search"
                  onFocus={() => {
                    setShowList(true);
                    scroll.current?.scrollTo({ y: 0, animated: false });
                  }}
                  onChangeText={(value) => {
                    setQuery(value);
                    setShowList(true);
                    scroll.current?.scrollTo({ y: 0, animated: false });
                  }}
                />
                {query.length > 0 && (
                  <Button
                    style={s.clear}
                    accessibilityRole="button"
                    accessibilityLabel="검색어 지우기"
                    onPress={() => setQuery('')}
                  >
                    <Ionicons name="close-circle" size={19} color="#70837C" />
                  </Button>
                )}
              </BlurView>
            </View>
          ) : (
            <Text style={s.logo}>PathTrip</Text>
          )}
          <Button
            style={s.discover}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel="저장한 동선"
            onPress={() => leave(onSaved)}
          >
            <Ionicons name="bookmark-outline" color={ink} size={21} />
          </Button>
          <Button
            style={s.discover}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel="새 여행 만들기"
            onPress={() => leave(onCreate)}
          >
            <Ionicons name="add" color={ink} size={27} />
          </Button>
        </View>
        <TripDrawer
          travel={fixed || managing ? 0 : travel}
          expanded={expanded}
          onExpand={expand}
          header={header}
        >
          {(reveal) => (
            <ScrollView
              style={s.flex}
              ref={scroll}
              scrollEnabled={expanded}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{
                paddingBottom: inset.bottom + dockSpace,
              }}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              automaticallyAdjustKeyboardInsets
            >
              {featured && !managing && !searching && (
                <>
                  <Button
                    style={s.lead}
                    onPress={() => open(featured)}
                    disabled={busy}
                    accessibilityRole="button"
                    accessibilityLabel={featured.title + ' 여행 계획 열기'}
                    accessibilityHint={[
                      status,
                      featured.region,
                      period(featured, today),
                      tripLength(featured),
                    ].join(', ')}
                  >
                    <View style={s.flex}>
                      <View style={s.row}>
                        <Text numberOfLines={1} style={s.title}>
                          {featured.title}
                        </Text>
                        <Text style={s.day}>
                          {status.split('·').at(-1)?.trim()}
                        </Text>
                      </View>
                      <Text
                        style={s.meta}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                      >
                        {featured.region} · {period(featured, today)}
                        {featured.placeCount != null
                          ? ' · ' + featured.placeCount + '곳'
                          : ''}
                      </Text>
                    </View>
                    <View style={s.next}>
                      <Ionicons name="arrow-forward" color={ink} size={23} />
                    </View>
                  </Button>
                  {travel > 0 ? (
                    <StopStrip
                      map={map}
                      open={() => open(featured)}
                      showMap={() => expand(false)}
                    />
                  ) : null}
                </>
              )}
              {!trips.length && (
                <View style={s.empty}>
                  <Text style={s.title}>첫 여행을 만들어 보세요</Text>
                  <Text style={s.meta}>
                    일정을 정하고 가고 싶은 장소를 담아 보세요.
                  </Text>
                  <Button
                    style={s.goMap}
                    onPress={onCreate}
                    accessibilityRole="button"
                  >
                    <Text style={s.strong}>여행 만들기</Text>
                  </Button>
                </View>
              )}
              <Animated.View
                accessibilityElementsHidden={!expanded}
                importantForAccessibility={
                  expanded ? 'auto' : 'no-hide-descendants'
                }
                pointerEvents={expanded ? 'auto' : 'none'}
                style={[s.list, reveal]}
              >
                {searching && !filtered.length && (
                  <Text style={s.meta}>일치하는 여행이 없어요.</Text>
                )}
                {groups.map((group) => (
                  <View key={group.title}>
                    {!managing && !searching && (
                      <Text accessibilityRole="header" style={s.group}>
                        {group.title} {group.trips.length}
                      </Text>
                    )}
                    {group.trips.map((t) => {
                      const body = (
                        <>
                          <View style={s.thumb}>
                            <TravelCover region={t.region} id={t.id} />
                          </View>
                          <View style={s.flex}>
                            <Text style={s.region} numberOfLines={1}>
                              {t.region} · {tripLength(t)}
                            </Text>
                            <Text style={s.strong} numberOfLines={2}>
                              {t.title}
                            </Text>
                            <Text style={s.date}>{period(t, today)}</Text>
                          </View>
                        </>
                      );
                      return managing ? (
                        <View key={t.id} style={s.trip}>
                          {body}
                          <Button
                            style={s.manage}
                            accessibilityRole="button"
                            accessibilityLabel={t.title + ' 여행 삭제'}
                            onPress={() => manager.select(t)}
                            disabled={busy}
                          >
                            <Text style={s.remove}>삭제</Text>
                          </Button>
                        </View>
                      ) : (
                        <Button
                          key={t.id}
                          style={s.trip}
                          accessibilityRole="button"
                          accessibilityLabel={
                            t.title + ', ' + t.region + ' 여행 열기'
                          }
                          onPress={() => open(t)}
                          disabled={busy}
                        >
                          {body}
                          <Ionicons
                            name="chevron-forward"
                            color={ink}
                            size={19}
                          />
                        </Button>
                      );
                    })}
                  </View>
                ))}
                {!managing && !searching && (
                  <Button
                    style={s.explore}
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => leave(() => onCreator(true))}
                  >
                    <Ionicons name="compass" size={24} color={ink} />
                    <Text style={[s.strong, s.flex]}>
                      여행자들의 동선 둘러보기
                    </Text>
                    <Ionicons name="arrow-forward" size={19} color={ink} />
                  </Button>
                )}
              </Animated.View>
            </ScrollView>
          )}
        </TripDrawer>
      </View>
      <View
        style={{
          position: 'absolute',
          backgroundColor: 'white',
          bottom: 0,
          left: inset.left,
          right: inset.right,
          height: dockSpace + inset.bottom,
        }}
        pointerEvents="box-none"
      >
        <TravelNav
          current="trips"
          onHome={() => leave(onDiscover)}
          onTrips={() => expand(false)}
          onCreator={() => leave(() => onCreator())}
          busy={busy}
        />
      </View>
      {notice && (
        <View style={[s.notice, { top: inset.top + 68 }]}>{notice}</View>
      )}
    </GestureHandlerRootView>
  );
}

const ink = '#173E35';
const softShadow = {
  shadowColor: '#0F3A2F',
  shadowOpacity: 0.16,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 4 },
  elevation: 4,
};
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F0F5EF', overflow: 'hidden' },
  layout: { flex: 1 },
  flex: { flex: 1 },
  top: {
    height: 68,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 10,
  },
  searchShell: {
    ...softShadow,
    flex: 1,
    borderRadius: 26,
    backgroundColor: '#FFFFFFAD',
  },
  search: {
    borderRadius: 26,
    height: 50,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingLeft: 16,
    paddingRight: 5,
    borderWidth: 1,
    borderColor: '#FFFFFFDF',
    backgroundColor: Platform.OS === 'ios' ? '#FFFFFF55' : '#FFFDF9',
  },
  input: {
    flex: 1,
    height: 48,
    fontSize: 16,
    color: ink,
    letterSpacing: -0.3,
    paddingVertical: 0,
  },
  clear: {
    height: 44,
    width: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    flex: 1,
    fontSize: 26,
    fontWeight: '900',
    color: ink,
    letterSpacing: -1,
  },
  discover: {
    ...softShadow,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'white',
  },
  header: {
    paddingTop: 14,
    paddingHorizontal: 21,
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  grab: {
    position: 'absolute',
    top: 9,
    alignSelf: 'center',
    left: '50%',
    marginLeft: -20,
    width: 40,
    height: 5,
    borderRadius: 4,
    backgroundColor: '#C9D2CC',
  },
  switcher: {
    flex: 1,
    minHeight: 46,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
  },
  heading: { fontWeight: '700', color: ink, fontSize: 15, flexShrink: 1 },
  badge: {
    fontSize: 11,
    color: '#426355',
    fontWeight: '600',
    backgroundColor: '#EBF2E4',
    padding: 5,
    borderRadius: 8,
    overflow: 'hidden',
  },
  manage: {
    minHeight: 44,
    minWidth: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  manageText: { color: '#49675D', fontWeight: '600', fontSize: 14 },
  lead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 21,
    paddingBottom: 16,
    paddingTop: 3,
    minHeight: 85,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  title: {
    fontWeight: '800',
    fontSize: 26,
    lineHeight: 34,
    letterSpacing: -1,
    color: '#122F28',
    flexShrink: 1,
  },
  day: {
    color: '#84381E',
    backgroundColor: '#FCE3D6',
    fontSize: 12,
    fontWeight: '800',
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderRadius: 14,
    overflow: 'hidden',
  },
  meta: {
    fontSize: 14,
    fontWeight: '500',
    marginTop: 5,
    lineHeight: 21,
    color: '#4F675F',
  },
  next: {
    height: 46,
    width: 46,
    borderRadius: 24,
    backgroundColor: '#D7EA8A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  goMap: {
    marginHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    justifyContent: 'center',
    backgroundColor: '#EEF3E6',
    padding: 15,
    borderRadius: 18,
  },
  empty: { alignItems: 'center', padding: 15, gap: 8 },
  list: { paddingHorizontal: 20, paddingTop: 8 },
  group: {
    fontSize: 18,
    fontWeight: '800',
    color: ink,
    paddingVertical: 15,
    letterSpacing: -0.6,
  },
  trip: {
    minHeight: 96,
    paddingVertical: 11,
    borderBottomColor: '#DFE7DC',
    borderBottomWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    flexDirection: 'row',
    gap: 13,
  },
  thumb: { borderRadius: 15, overflow: 'hidden', width: 62, height: 72 },
  strong: { fontSize: 16, fontWeight: '700', letterSpacing: -0.5, color: ink },
  region: {
    fontSize: 12,
    color: '#426D59',
    fontWeight: '600',
    marginBottom: 4,
  },
  date: { fontSize: 12, color: '#52675F', marginTop: 4 },
  remove: { fontSize: 15, color: '#B63524', fontWeight: '700' },
  explore: {
    marginTop: 20,
    padding: 18,
    flexDirection: 'row',
    gap: 9,
    alignItems: 'center',
    backgroundColor: '#E5EFE3',
    borderRadius: 18,
  },
  notice: { position: 'absolute', left: 18, right: 18 },
});

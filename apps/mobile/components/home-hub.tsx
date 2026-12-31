import { colors, textStyle } from '../lib/appearance';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  Keyboard,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import type { Place, Trip } from '@pathtrip/api-client';
import { period, tripLength, homeFeed } from '../../shared/home-feed';
import { useHomeFeed } from '../../shared/use-home-feed';
import type { TripManager } from '../../shared/use-trip-manager';
import { findTrips } from '../lib/home-map';
import {
  panelTravel,
  revealDelete,
  settle,
  swipeWidth,
} from '../lib/travel-motion';
import { MapBackdrop, StopStrip, useHomeMap } from './home-map';
import { TravelNav, dockSpace } from './travel-nav';
import { TripDrawer } from './trip-drawer';
import { SpringButton as Button } from './spring-button';

type Props = {
  visible: boolean;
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
  onTrash: () => void;
  onCreator: (explore?: boolean) => void;
  onCreate: () => void;
};

export function HomeHub({
  visible,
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
  onTrash,
  onCreator,
  onCreate,
}: Props) {
  const scroll = useRef<ScrollView>(null);
  const [revealed, setRevealed] = useState<number | null>(null);
  const closeRow = useCallback(() => setRevealed(null), []);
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
  const fixed = !travel || !featured || (!map.pending && !map.all.length);
  const expanded = fixed || showList || managing;
  const reset = useCallback(() => {
    closeRow();
    Keyboard.dismiss();
    setQuery('');
    setManaging(false);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [setManaging, closeRow]);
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
    closeRow();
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
      <Button
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel="삭제 보관함"
        style={s.manage}
        onPress={() => {
          closeRow();
          Keyboard.dismiss();
          onTrash();
        }}
      >
        {managing || !trips.length ? (
          <Text style={s.manageText}>삭제 보관함</Text>
        ) : (
          <Ionicons name="trash-outline" size={20} color={colors.text} />
        )}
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
                  placeholder="내 여행 검색"
                  placeholderTextColor={colors.muted}
                  style={s.input}
                  value={query}
                  returnKeyType="search"
                  onFocus={() => {
                    closeRow();
                    setShowList(true);
                    scroll.current?.scrollTo({ y: 0, animated: false });
                  }}
                  onChangeText={(value) => {
                    closeRow();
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
                    <Ionicons
                      name="close-circle"
                      size={19}
                      color={colors.muted}
                    />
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
          visible={visible}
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
              onScrollBeginDrag={closeRow}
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
                      <Ionicons name="chevron-forward" color={ink} size={21} />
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
                        <View style={s.flex}>
                          <Text style={s.region} numberOfLines={1}>
                            {t.region} · {tripLength(t)}
                          </Text>
                          <Text style={s.strong} numberOfLines={2}>
                            {t.title}
                          </Text>
                          <Text style={s.date}>{period(t, today)}</Text>
                        </View>
                      );
                      if (!managing && t.destinationType === 'INTERNATIONAL') {
                        return (
                          <ArchivedRow
                            key={t.id}
                            trip={t}
                            disabled={busy || !expanded}
                            shown={revealed === t.id}
                            reveal={setRevealed}
                            onDelete={() => manager.select(t)}
                            onOpen={() => open(t)}
                          >
                            {body}
                          </ArchivedRow>
                        );
                      }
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
                    <Ionicons name="chevron-forward" size={19} color={ink} />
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
        <View style={[s.notice, { bottom: inset.bottom + dockSpace }]}>
          {notice}
        </View>
      )}
    </GestureHandlerRootView>
  );
}

function ArchivedRow({
  trip,
  disabled,
  shown,
  reveal,
  onDelete,
  onOpen,
  children,
}: {
  trip: Trip;
  disabled: boolean;
  shown: boolean;
  reveal: (id: number | null) => void;
  onDelete: () => void;
  onOpen: () => void;
  children: ReactNode;
}) {
  const offset = useSharedValue(0);
  const start = useSharedValue(0);
  const id = trip.id;
  useEffect(() => {
    offset.value = withSpring(shown ? swipeWidth : 0, settle);
  }, [shown, offset]);
  const swipe = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!disabled)
        .maxPointers(1)
        .enableTrackpadTwoFingerGesture(true)
        .activeOffsetX([-12, 12])
        .failOffsetY([-10, 10])
        .onStart(() => {
          cancelAnimation(offset);
          start.value = offset.value;
        })
        .onUpdate((e) => {
          offset.value = Math.min(
            swipeWidth,
            Math.max(0, start.value - e.translationX)
          );
        })
        .onEnd((e, success) => {
          const open = success
            ? revealDelete(start.value - e.translationX, e.velocityX)
            : shown;
          offset.value = withSpring(open ? swipeWidth : 0, settle);
          if (open !== shown) scheduleOnRN(reveal, open ? id : null);
        }),
    [disabled, offset, reveal, shown, start, id]
  );
  const action = useAnimatedStyle(() => ({
    transform: [{ translateX: swipeWidth - offset.value }],
  }));
  const row = useAnimatedStyle(() => ({ marginRight: offset.value }));
  const arrow = useAnimatedStyle(() => ({
    opacity: 1 - offset.value / swipeWidth,
  }));
  const remove = () => {
    reveal(null);
    onDelete();
  };
  return (
    <View style={s.archived}>
      <Animated.View
        style={[s.action, action]}
        pointerEvents={shown ? 'auto' : 'none'}
      >
        <Button
          style={s.swipeDelete}
          hitSlop={0}
          accessibilityRole="button"
          accessibilityLabel={trip.title + ' 여행 삭제'}
          accessibilityElementsHidden={!shown}
          importantForAccessibility={shown ? 'yes' : 'no-hide-descendants'}
          disabled={disabled || !shown}
          onPress={remove}
        >
          <Ionicons name="trash-outline" color={colors.paper} size={21} />
          <Text style={s.swipeText}>삭제</Text>
        </Button>
      </Animated.View>
      <GestureDetector gesture={swipe}>
        <Animated.View style={row}>
          <Button
            style={s.trip}
            accessibilityRole="button"
            accessibilityLabel={trip.title + ', ' + trip.region + ' 여행 열기'}
            accessibilityHint="왼쪽으로 밀면 삭제 버튼이 나타나요."
            accessibilityActions={[{ name: 'delete', label: '여행 삭제' }]}
            onAccessibilityAction={({ nativeEvent }) => {
              if (nativeEvent.actionName === 'delete' && !disabled) remove();
            }}
            disabled={disabled}
            onPress={shown ? () => reveal(null) : onOpen}
          >
            {children}
            <Animated.View style={arrow}>
              <Ionicons name="chevron-forward" color={ink} size={19} />
            </Animated.View>
          </Button>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const ink = colors.ink;
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.paper, overflow: 'hidden' },
  layout: { flex: 1 },
  flex: { flex: 1 },
  top: {
    height: 68,
    backgroundColor: colors.paper,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 4,
  },
  searchShell: { flex: 1, backgroundColor: colors.subtle, borderRadius: 10 },
  search: {
    height: 46,
    borderRadius: 10,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingLeft: 13,
    backgroundColor: colors.subtle,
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
  logo: { ...textStyle.wordmark, flex: 1 },
  discover: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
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
    backgroundColor: colors.line,
  },
  switcher: {
    flex: 1,
    minHeight: 46,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
  },
  heading: { fontWeight: '700', color: ink, fontSize: 15, flexShrink: 1 },
  badge: { color: colors.muted, fontSize: 12 },
  manage: {
    minHeight: 44,
    minWidth: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  manageText: { color: colors.text, fontWeight: '600', fontSize: 14 },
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
    fontWeight: '700',
    fontSize: 24,
    lineHeight: 34,
    letterSpacing: -1,
    color: colors.ink,
    flexShrink: 1,
  },
  day: { color: colors.muted, fontSize: 14, fontWeight: '500' },
  meta: { ...textStyle.meta, marginTop: 5 },
  next: {
    height: 44,
    width: 44,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  goMap: {
    marginHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    justifyContent: 'center',
    backgroundColor: colors.subtle,
    padding: 15,
    borderRadius: 10,
  },
  empty: { alignItems: 'center', padding: 15, gap: 8 },
  list: { paddingHorizontal: 20, paddingTop: 8 },
  group: {
    fontSize: 18,
    fontWeight: '700',
    color: ink,
    paddingVertical: 15,
    letterSpacing: -0.6,
  },
  trip: {
    minHeight: 96,
    paddingVertical: 11,
    borderBottomColor: colors.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    flexDirection: 'row',
    gap: 13,
  },
  strong: { fontSize: 16, fontWeight: '700', letterSpacing: -0.5, color: ink },
  region: {
    fontSize: 12,
    color: colors.text,
    fontWeight: '600',
    marginBottom: 4,
  },
  date: { fontSize: 12, color: colors.muted, marginTop: 4 },
  remove: { fontSize: 15, color: colors.danger, fontWeight: '700' },
  archived: { overflow: 'hidden' },
  action: {
    position: 'absolute',
    top: 5,
    bottom: 5,
    right: 0,
    width: swipeWidth,
  },
  swipeDelete: {
    flex: 1,
    backgroundColor: colors.danger,
    gap: 5,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  swipeText: { ...textStyle.label, color: colors.paper },
  explore: {
    marginTop: 20,
    padding: 18,
    flexDirection: 'row',
    gap: 9,
    alignItems: 'center',
    backgroundColor: colors.subtle,
    borderRadius: 10,
  },
  notice: { position: 'absolute', left: 18, right: 18 },
});

import { colors } from '../lib/appearance';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  type Place,
  type PlaceCategory,
  type Trip,
} from '@pathtrip/api-client';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
} from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { mapStops } from '../lib/home-map';
import { TravelMap } from './TravelMap';
import { SpringButton } from './spring-button';

type Category = {
  title: string;
  icon: ComponentProps<typeof Ionicons>['name'];
};
const kinds: Record<PlaceCategory, Category> = {
  TOURIST_SPOT: { title: '관광', icon: 'flag' },
  RESTAURANT: { title: '맛집', icon: 'restaurant' },
  CAFE: { title: '카페', icon: 'cafe' },
  PHOTO_SPOT: { title: '사진', icon: 'camera' },
  HOTEL: { title: '숙소', icon: 'bed' },
  ETC: { title: '기타', icon: 'pin' },
};

type Preview = { trip: Trip; places?: Place[]; failed?: boolean };
export function useHomeMap(
  trip: Trip | undefined,
  load: (trip: Trip) => Promise<Place[]>
) {
  const [preview, setPreview] = useState<Preview>();
  const [attempt, retry] = useState(0);
  const [filter, setFilter] = useState<PlaceCategory | null>(null);
  const [selected, select] = useState<number | null>(null);
  useEffect(() => {
    setFilter(null);
    select(null);
    setPreview(undefined);
    if (
      !trip ||
      trip.destinationType === 'INTERNATIONAL' ||
      trip.placeCount === 0
    )
      return;
    let active = true;
    void load(trip).then(
      (places) => {
        if (active) setPreview({ trip, places });
      },
      () => {
        if (active) setPreview({ trip, failed: true });
      }
    );
    return () => {
      active = false;
    };
  }, [trip, load, attempt]);
  const current = preview?.trip === trip ? preview : undefined;
  const all = useMemo(() => mapStops(current?.places ?? [], null), [current]);
  const points = useMemo(() => mapStops(all, filter), [all, filter]);
  const focused = points.find((p) => p.id === selected);
  const camera = useMemo(
    () =>
      focused
        ? { latitude: focused.latitude, longitude: focused.longitude, level: 4 }
        : undefined,
    [focused]
  );
  return {
    trip,
    points,
    all,
    focused,
    camera,
    filter,
    pending: Boolean(trip && trip.placeCount !== 0 && !current),
    failed: current?.failed,
    reload: () => retry((n) => n + 1),
    filterBy: (category: PlaceCategory | null) => {
      setFilter(category);
      select(null);
    },
    focus: (id: number) => select((prev) => (prev === id ? null : id)),
  };
}

type State = ReturnType<typeof useHomeMap>;
export function MapBackdrop({
  map,
  top,
  height,
  expanded,
}: {
  map: State;
  top: number;
  height: number;
  expanded: boolean;
}) {
  const categories = (Object.keys(kinds) as PlaceCategory[]).filter((k) =>
    map.all.some((p) => p.category === k)
  );
  const visible = map.all.length > 0;
  return (
    <View
      pointerEvents={expanded ? 'none' : 'box-none'}
      accessibilityElementsHidden={expanded}
      importantForAccessibility={expanded ? 'no-hide-descendants' : 'auto'}
      style={[s.map, { height }]}
    >
      {visible ? (
        <View style={[s.surface, { top: top + 68 }]}>
          {/* The SDK reserves the height of a marker above the points. Keep
          the search bar outside its viewport so chips cannot cover a pin. */}
          <TravelMap
            fill
            nativeTopPadding={84}
            provider="KAKAO"
            destination="DOMESTIC"
            points={map.points}
            selectedPlaceId={map.focused?.id}
            onSelectPlace={map.focus}
            initialCamera={map.camera}
          />
        </View>
      ) : null}
      <LinearGradient
        pointerEvents="none"
        colors={[colors.paper, '#FFFFFFA0', '#FFFFFF00']}
        style={[s.wash, { height: top + 115 }]}
      />
      {visible && !expanded && (
        <>
          <View style={[s.filters, { top: top + 76 }]}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={s.chips}
            >
              {[null, ...categories].map((k) => {
                const item = k ? kinds[k] : null;
                const active = map.filter === k;
                return (
                  <SpringButton
                    key={k ?? 'all'}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={item?.title ?? '전체 장소'}
                    hitSlop={0}
                    style={[s.chip, active && s.active]}
                    onPress={() => map.filterBy(active ? null : k)}
                  >
                    <Ionicons
                      name={item?.icon ?? 'layers'}
                      size={15}
                      color={active ? colors.selected : ink}
                    />
                    <Text style={[s.chipText, active && s.inverse]}>
                      {item?.title ?? '전체'}
                    </Text>
                  </SpringButton>
                );
              })}
            </ScrollView>
          </View>
          {map.focused && (
            <SpringButton
              accessibilityRole="button"
              accessibilityLabel="지도에서 모든 장소 보기"
              onPress={() => map.focus(map.focused!.id)}
              style={[s.chip, s.reset]}
            >
              <Ionicons name="scan-outline" color={ink} size={17} />
              <Text style={s.chipText}>전체 보기</Text>
            </SpringButton>
          )}
        </>
      )}
    </View>
  );
}

export function StopStrip({
  map,
  open,
  showMap,
}: {
  map: State;
  open: () => void;
  showMap: () => void;
}) {
  const list = useRef<ScrollView>(null);
  useEffect(() => {
    list.current?.scrollTo({ x: 0, animated: false });
  }, [map.filter, map.trip]);
  useEffect(() => {
    if (!map.focused) return;
    const index = map.points.findIndex((p) => p.id === map.focused?.id);
    if (index >= 0) list.current?.scrollTo({ x: index * 164, animated: true });
  }, [map.focused, map.points]);
  if (map.pending)
    return (
      <View style={s.blank}>
        <ActivityIndicator color={ink} />
      </View>
    );
  if (!map.points.length)
    return (
      <SpringButton
        style={s.blank}
        accessibilityRole="button"
        onPress={map.failed ? map.reload : open}
      >
        <Ionicons
          name={map.failed ? 'refresh' : 'location-outline'}
          size={19}
          color={ink}
        />
        <Text style={s.caption}>
          {map.failed
            ? '장소를 불러오지 못했어요. 다시 시도'
            : map.trip?.placeCount
              ? '저장한 장소 목록 보기'
              : '여행에 첫 장소 담으러 가기'}
        </Text>
        <Ionicons name="chevron-forward" size={16} color={ink} />
      </SpringButton>
    );
  return (
    <ScrollView
      horizontal
      ref={list}
      style={s.strip}
      showsHorizontalScrollIndicator={false}
      snapToInterval={164}
      decelerationRate="fast"
      contentContainerStyle={s.stops}
    >
      {map.points.map((p, i) => {
        const kind = kinds[p.category];
        const active = map.focused?.id === p.id;
        return (
          <SpringButton
            key={p.id}
            accessibilityRole="button"
            accessibilityLabel={p.name + ' 지도에서 보기'}
            accessibilityState={{ selected: active }}
            style={[s.stop, active && s.stopOn]}
            hitSlop={0}
            onPress={() => {
              map.focus(p.id);
              showMap();
            }}
          >
            <View style={s.row}>
              <View style={s.num}>
                <Text style={s.number}>{i + 1}</Text>
              </View>
              <Ionicons name={kind.icon} size={14} color={ink} />
              <Text style={s.category}>
                {kind.title} · {p.stayTimeMinutes}분
              </Text>
            </View>
            <Text numberOfLines={1} style={s.place}>
              {p.name}
            </Text>
          </SpringButton>
        );
      })}
    </ScrollView>
  );
}

const ink = colors.ink;
const s = StyleSheet.create({
  map: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    overflow: 'hidden',
    backgroundColor: colors.subtle,
  },
  surface: { ...StyleSheet.absoluteFill },
  wash: { position: 'absolute', left: 0, right: 0, top: 0 },
  filters: { position: 'absolute', left: 0, right: 0 },
  chips: { paddingHorizontal: 16, gap: 7, paddingBottom: 10 },
  chip: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFFF7',
    shadowColor: ink,
    shadowOpacity: 0.09,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  reset: {
    position: 'absolute',
    right: 16,
    bottom: Platform.OS === 'ios' ? 58 : 28,
  },
  chipText: { color: ink, fontSize: 14, fontWeight: '700' },
  active: { backgroundColor: ink },
  inverse: { color: colors.paper },
  strip: { flexGrow: 0, height: 86 },
  stops: { paddingHorizontal: 20, gap: 10 },
  stop: {
    width: 154,
    height: 82,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    backgroundColor: colors.paper,
    borderRadius: 9,
    padding: 12,
    justifyContent: 'space-between',
  },
  stopOn: {
    backgroundColor: colors.subtle,
    borderColor: colors.ink,
    borderWidth: 1,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  num: {
    width: 23,
    height: 23,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
    backgroundColor: ink,
    marginRight: 2,
  },
  number: { fontSize: 12, color: 'white', fontWeight: '700' },
  place: { fontSize: 16, fontWeight: '700', letterSpacing: -0.4, color: ink },
  category: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.text,
    flexShrink: 1,
  },
  blank: {
    marginHorizontal: 20,
    backgroundColor: colors.subtle,
    borderRadius: 10,
    height: 74,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 10,
  },
  caption: { color: ink, fontWeight: '600', flexShrink: 1 },
});

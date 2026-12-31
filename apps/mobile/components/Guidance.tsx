import { colors } from '../lib/appearance';
import { pinDirections } from '../../shared/mapPin';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useKeepAwake } from 'expo-keep-awake';
import * as Location from 'expo-location';
import * as Speech from 'expo-speech';
import { useEffect, useState } from 'react';
import {
  AppState,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
  useSafeAreaFrame,
} from 'react-native-safe-area-context';
import { locationError, type Device } from '../../shared/guidanceSession';
import { attributionUrl, distance } from '../../shared/routeDisplay';
import {
  guideModes,
  guideNames,
  isTransit,
  type GuideMode,
} from '../../shared/navigation';
import {
  useGuidance,
  useGuideSetup,
  roadNotice,
  transitNotice,
  guidanceNotice,
  type GuidanceProps,
  type ActiveGuidanceProps,
} from '../../shared/useGuidance';
import { AppPressable as Pressable } from './AppPressable';
import { TravelMap } from './TravelMap';

let speechVersion = 0;
const device: Device = {
  async watch(onFix, fail, signal) {
    if (!(await Location.hasServicesEnabledAsync())) {
      fail('아이폰 설정에서 위치 서비스를 켜 주세요.');
      return () => {};
    }
    if (signal.aborted) return () => {};
    const permission = await Location.requestForegroundPermissionsAsync();
    if (signal.aborted) return () => {};
    if (!permission.granted) {
      fail(locationError);
      return () => {};
    }
    const subscription = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.BestForNavigation,
        distanceInterval: 0,
        timeInterval: 1000,
      },
      ({ coords, timestamp }) =>
        onFix({
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracy: coords.accuracy,
          timestamp,
        }),
      () => fail(locationError)
    );
    return () => subscription.remove();
  },
  speak(message) {
    const version = ++speechVersion;
    void Speech.stop()
      .then(() => {
        if (version === speechVersion)
          Speech.speak(message, { language: 'ko-KR', rate: 0.98 });
      })
      .catch(() => {});
  },
  quiet() {
    speechVersion++;
    void Speech.stop().catch(() => {});
  },
};

type Icon = keyof typeof Ionicons.glyphMap;
const symbols: Record<GuideMode, Icon> = {
  CAR: 'car',
  WALK: 'walk',
  BICYCLE: 'bicycle',
  BUS: 'bus',
  SUBWAY: 'subway',
  MIXED: 'git-merge-outline',
};
function IconButton({
  name,
  label,
  tap,
  dark = false,
}: {
  name: Icon;
  label: string;
  tap: () => void;
  dark?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={2}
      style={[s.icon, dark && s.darkIcon]}
      onPress={tap}
    >
      <Ionicons name={name} color={dark ? '#fff' : colors.ink} size={23} />
    </Pressable>
  );
}
export function Guidance(props: GuidanceProps) {
  const setup = useGuideSetup(props);
  const { onClose } = props;
  return (
    <Modal
      visible
      presentationStyle="fullScreen"
      animationType="slide"
      supportedOrientations={['portrait', 'landscape']}
      onRequestClose={onClose}
    >
      <SafeAreaProvider>
        {setup.started ? (
          <ActiveGuide
            key={setup.mode}
            {...props}
            mode={setup.mode}
            walk={setup.walk}
            pause={setup.pause}
            voice={setup.voice}
            setVoice={setup.setVoice}
            onNext={setup.next}
            choose={setup.choose}
          />
        ) : (
          <Choose setup={setup} close={onClose} />
        )}
      </SafeAreaProvider>
    </Modal>
  );
}
function Choose({
  setup,
  close,
}: {
  setup: ReturnType<typeof useGuideSetup>;
  close: () => void;
}) {
  const inset = useSafeAreaInsets();
  const { width, height } = useSafeAreaFrame();
  const wide = width > height;
  const startLabel = setup.paused ? '이어서 안내' : '길안내 시작';
  return (
    <View
      style={[
        s.sheet,
        {
          paddingTop: inset.top + 8,
          paddingBottom: inset.bottom + 10,
          paddingLeft: inset.left + 20,
          paddingRight: inset.right + 20,
        },
      ]}
    >
      <View style={s.row}>
        <View style={s.grow}>
          <Text style={s.meta} numberOfLines={1}>
            현재 위치 → {setup.target.name}
          </Text>
          <Text
            accessibilityRole="header"
            style={[s.title, wide && { fontSize: 22 }]}
          >
            {setup.paused ? '안내를 잠시 멈췄어요' : '어떻게 이동할까요?'}
          </Text>
        </View>
        <IconButton
          label={setup.paused ? '안내 종료' : '이동 수단 선택 닫기'}
          name="close"
          tap={close}
        />
      </View>
      <ScrollView
        style={s.grow}
        contentContainerStyle={{
          paddingTop: wide ? 10 : 24,
          paddingBottom: 14,
        }}
      >
        {setup.paused && (
          <Text style={[s.summary, { marginBottom: 12 }]}>
            위치 확인과 음성 안내를 멈췄어요. 이어서 안내를 누르면 지금 위치에서
            목적지까지 경로를 새로 찾아요.
          </Text>
        )}
        {setup.target.isMapPin && (
          <Text style={[s.summary, { marginBottom: 12 }]}>
            핀 안내 · {pinDirections(setup.target)}
          </Text>
        )}
        <View style={[s.options, { gap: wide ? 8 : 10 }]}>
          {guideModes.map((mode) => {
            const active = mode === setup.mode;
            return (
              <Pressable
                accessibilityLabel={guideNames[mode]}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                onPress={() => setup.select(mode)}
                key={mode}
                hitSlop={0}
                style={[
                  s.option,
                  { width: wide ? '32%' : '48.5%', minHeight: wide ? 62 : 94 },
                  active && s.chosen,
                ]}
              >
                <View style={[s.row, { justifyContent: 'space-between' }]}>
                  <Ionicons
                    name={symbols[mode]}
                    size={wide ? 20 : 26}
                    color={active ? colors.selected : colors.ink}
                  />
                  <Ionicons
                    name={active ? 'checkmark-circle' : 'ellipse-outline'}
                    size={21}
                    color={active ? colors.selected : colors.muted}
                  />
                </View>
                <Text
                  style={[s.choiceName, active && { color: '#fff' }]}
                  numberOfLines={2}
                  adjustsFontSizeToFit
                >
                  {guideNames[mode]}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={[s.note, { marginTop: 18 }]}>
          {isTransit(setup.mode) ? transitNotice : roadNotice}
        </Text>
        <Text style={[s.note, { marginTop: 8 }]}>{guidanceNotice}</Text>
      </ScrollView>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={startLabel}
        onPress={() => {
          if (AppState.currentState !== 'background') setup.start();
        }}
        style={[s.primary, { minHeight: 54 }]}
      >
        <Ionicons name="navigate" size={19} color="#fff" />
        <Text style={s.primaryLabel}>{startLabel}</Text>
      </Pressable>
    </View>
  );
}

function ActiveGuide(props: ActiveGuidanceProps & { pause: () => void }) {
  useKeepAwake();
  const g = useGuidance(props, device);
  const { interrupt } = g;
  const { pause } = props;
  useEffect(() => {
    const stop = () => {
      interrupt();
      pause();
    };
    const sub = AppState.addEventListener('change', (state) => {
      // A temporary 'inactive' transition also occurs for permission prompts.
      if (state === 'background') stop();
    });
    if (AppState.currentState === 'background') stop();
    return () => sub.remove();
  }, [interrupt, pause]);
  const [details, show] = useState(false);
  const inset = useSafeAreaInsets();
  const { width, height } = useSafeAreaFrame();
  const wide = width > height;
  const compact = wide || height < 700;
  const panelWidth = Math.min(
    330,
    Math.max(300, Math.round((width - inset.left - inset.right) * 0.4))
  );
  const offset = wide ? panelWidth + inset.left : 0;
  const tapExternal = (url: string) =>
    void Linking.openURL(url).catch(() => {});
  const { onClose, choose } = props;
  const summary =
    g.shortfall ?? (g.stage && g.stage.text + ' · ' + g.stage.detail);
  const action = g.failed
    ? '다시 시도'
    : g.canWalk
      ? '도보로 다시 찾기'
      : g.checkPosition
        ? '위치 다시 확인'
        : (g.stage?.action ??
          (g.finalStep && g.nextPlace ? '다음 장소 안내' : undefined));
  const advance = () =>
    g.failed || g.checkPosition
      ? g.retry()
      : g.canWalk
        ? props.walk()
        : g.stage
          ? g.moveStage(1)
          : props.onNext();
  const turn = (
    <View
      style={[s.banner, wide && s.sideBanner]}
      accessibilityLiveRegion="polite"
    >
      <View style={s.row}>
        {g.arrow ? (
          <Text style={[s.arrow, compact && { fontSize: 36 }]}>{g.arrow}</Text>
        ) : (
          <Ionicons
            name={
              g.stage?.riding
                ? g.transit?.plan.rides[Math.floor(g.transit.index / 2)]
                    ?.mode === 'BUS'
                  ? 'bus'
                  : 'subway'
                : symbols[props.mode]
            }
            color={colors.selected}
            size={30}
          />
        )}
        <View style={s.grow}>
          {!!g.ahead && (
            <Text style={[s.ahead, compact && { fontSize: 22 }]}>
              {g.ahead}
            </Text>
          )}
          <Text
            style={[s.turn, compact && { fontSize: 18, lineHeight: 23 }]}
            adjustsFontSizeToFit
            numberOfLines={3}
          >
            {g.instruction}
          </Text>
          {!!g.current && !compact && (
            <Text numberOfLines={1} style={s.now}>
              현재 · {g.current}
            </Text>
          )}
        </View>
        {!wide && (
          <IconButton
            dark
            name={g.voice ? 'volume-high' : 'volume-mute'}
            label={g.voice ? '음성 안내 끄기' : '음성 안내 켜기'}
            tap={g.toggleVoice}
          />
        )}
      </View>
    </View>
  );
  const metrics = g.progress && !g.progress.routeEnded && (
    <View style={s.metrics}>
      {[
        [
          g.eta,
          g.toRoadEnd ? '경로 끝 예상' : g.transit ? '도보 도착' : '도착 예정',
        ],
        [g.time, g.transit ? '도보 시간' : '예상 이동'],
        [g.remaining, g.toRoadEnd ? '경로 끝까지' : '남은 거리'],
      ].map(([value, label]) => (
        <View key={label} style={s.metric}>
          <Text numberOfLines={1} adjustsFontSizeToFit style={s.figure}>
            {value}
          </Text>
          <Text style={s.hint}>{label}</Text>
        </View>
      ))}
    </View>
  );
  const controls = (
    <View style={s.row}>
      {!!g.transit?.index && !g.failed && (
        <IconButton
          label="이전 구간"
          name="arrow-undo-outline"
          tap={() => g.moveStage(-1)}
        />
      )}
      <Pressable
        hitSlop={2}
        style={[s.end, !action && s.grow]}
        accessibilityRole="button"
        onPress={onClose}
      >
        <Ionicons name="close-circle-outline" color={colors.danger} size={20} />
        <Text style={s.endLabel}>안내 종료</Text>
      </Pressable>
      {action && (
        <Pressable
          accessibilityRole="button"
          hitSlop={2}
          style={[s.primary, s.grow]}
          onPress={advance}
        >
          <Text numberOfLines={1} adjustsFontSizeToFit style={s.primaryLabel}>
            {action}
          </Text>
        </Pressable>
      )}
    </View>
  );
  const modeLabel =
    wide && props.mode === 'MIXED' ? '버스·지하철' : guideNames[props.mode];
  const heading = (
    <View style={s.row}>
      <View style={s.grow}>
        <Text numberOfLines={2} style={s.meta}>
          {modeLabel} · {props.index + 1}/{props.places.length}
        </Text>
        <Text numberOfLines={1} style={s.place}>
          {g.target.name}
        </Text>
      </View>
      {wide && (
        <IconButton
          name={g.voice ? 'volume-high' : 'volume-mute'}
          label={g.voice ? '음성 안내 끄기' : '음성 안내 켜기'}
          tap={g.toggleVoice}
        />
      )}
      <IconButton
        name="pause"
        label="안내 일시정지"
        tap={() => {
          interrupt();
          pause();
        }}
      />
      <IconButton name="swap-horizontal" label="이동 수단 변경" tap={choose} />
      <IconButton name="list" label="안내 상세 보기" tap={() => show(true)} />
    </View>
  );
  return (
    <View style={[s.page, wide && { flexDirection: 'row-reverse' }]}>
      <View style={s.grow}>
        <TravelMap
          provider="KAKAO"
          destination="DOMESTIC"
          points={g.points}
          paths={g.paths}
          position={g.position}
          fill
        />
        {!wide && <View style={[s.float, { top: inset.top + 6 }]}>{turn}</View>}
        <Text
          accessibilityRole="link"
          onPress={() => tapExternal(attributionUrl)}
          style={[
            s.source,
            { right: inset.right + 8, bottom: wide ? inset.bottom + 3 : 5 },
          ]}
        >
          © OpenStreetMap 기여자
        </Text>
      </View>
      <View
        style={[
          s.dock,
          {
            paddingBottom: Math.max(10, inset.bottom),
            paddingLeft: inset.left + 14,
          },
          wide && { width: offset, paddingTop: Math.max(10, inset.top) },
        ]}
      >
        {heading}
        <ScrollView
          style={wide ? s.grow : { maxHeight: height * 0.26 }}
          contentContainerStyle={{ gap: 9 }}
          showsVerticalScrollIndicator={false}
        >
          {wide && turn}
          {metrics}
          {summary && (
            <Text style={s.summary} numberOfLines={2}>
              {summary}
            </Text>
          )}
          {(g.canWalk || g.checkPosition) && g.target.isMapPin && (
            <Text style={s.note}>핀 안내 · {pinDirections(g.target)}</Text>
          )}
          {g.failed && g.external && (
            <Text
              accessibilityRole="link"
              onPress={() => tapExternal(g.external!)}
              style={s.external}
            >
              카카오맵에 출발·도착지 보내기 ↗
            </Text>
          )}
        </ScrollView>
        {controls}
      </View>
      {details && (
        <View
          style={[
            StyleSheet.absoluteFill,
            s.sheet,
            {
              paddingLeft: inset.left + 20,
              paddingRight: inset.right + 20,
              paddingTop: inset.top + 10,
              paddingBottom: inset.bottom + 10,
            },
          ]}
        >
          <View style={[s.row, { marginBottom: 15 }]}>
            <Text style={[s.title, s.grow]} accessibilityRole="header">
              안내 상세
            </Text>
            <IconButton
              label="안내 상세 닫기"
              name="close"
              tap={() => show(false)}
            />
          </View>
          <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 20 }}>
            <Text style={s.place}>
              {guideNames[props.mode]} · {g.target.name}
            </Text>
            {g.target.isMapPin && (
              <Text style={s.summary}>핀 안내 · {pinDirections(g.target)}</Text>
            )}
            <Text style={s.note}>
              {isTransit(props.mode) ? transitNotice : roadNotice}
            </Text>
            {g.rides?.map((r, i) => (
              <View
                key={i}
                style={[
                  s.ride,
                  r.active && { backgroundColor: colors.selected },
                ]}
              >
                <Text style={s.meta}>
                  {r.walk} · {r.direction}
                </Text>
                <Text style={s.place}>{r.line}</Text>
                <Text style={s.summary}>{r.stops}</Text>
              </View>
            ))}
            {!!g.lastWalk && (
              <Text style={s.summary}>
                도보 {distance(g.lastWalk)} → {g.target.name}
              </Text>
            )}
            {!!g.shortfall && <Text style={s.note}>{g.shortfall}</Text>}
            {g.external && (
              <Text
                accessibilityRole="link"
                onPress={() => tapExternal(g.external!)}
                style={s.external}
              >
                카카오맵에 출발·도착지 보내기 ↗
              </Text>
            )}
            <Text style={s.note}>© OpenStreetMap 기여자</Text>
          </ScrollView>
          <Pressable
            accessibilityRole="button"
            style={s.primary}
            onPress={choose}
          >
            <Text style={s.primaryLabel}>이동 수단 변경</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: colors.paper, gap: 10 },
  page: { flex: 1, backgroundColor: colors.paper },
  grow: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  meta: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 3,
  },
  title: {
    fontSize: 27,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.6,
  },
  options: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  option: {
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: 'white',
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
    justifyContent: 'space-between',
    gap: 6,
  },
  chosen: { backgroundColor: colors.ink, borderColor: colors.ink },
  choiceName: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  note: { color: colors.text, fontSize: 14, lineHeight: 21 },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.subtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  darkIcon: { backgroundColor: colors.text },
  primary: {
    backgroundColor: colors.ink,
    borderRadius: 12,
    minHeight: 48,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
  },
  primaryLabel: { color: 'white', fontSize: 16, fontWeight: '700' },
  float: {
    position: 'absolute',
    left: 12,
    right: 12,
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 4 },
  },
  banner: { padding: 16, backgroundColor: colors.ink, borderRadius: 14 },
  sideBanner: { padding: 12, borderRadius: 16 },
  arrow: { color: colors.selected, fontSize: 48, fontWeight: '700' },
  ahead: {
    fontSize: 28,
    fontWeight: '700',
    color: colors.selected,
    letterSpacing: -0.8,
  },
  turn: {
    fontSize: 21,
    fontWeight: '700',
    lineHeight: 27,
    color: 'white',
    letterSpacing: -0.5,
  },
  now: { fontSize: 13, color: colors.line, marginTop: 6 },
  source: {
    position: 'absolute',
    paddingVertical: 6,
    paddingHorizontal: 8,
    color: colors.ink,
    fontSize: 11,
    fontWeight: '600',
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#FFFFFFEB',
  },
  dock: {
    paddingTop: 12,
    paddingRight: 14,
    backgroundColor: colors.paper,
    gap: 10,
  },
  place: {
    fontSize: 19,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.4,
  },
  metrics: {
    flexDirection: 'row',
    borderRadius: 16,
    backgroundColor: colors.subtle,
    paddingVertical: 11,
    paddingHorizontal: 4,
  },
  metric: { flex: 1, gap: 3, alignItems: 'center', paddingHorizontal: 4 },
  figure: {
    fontSize: 18,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    color: colors.ink,
    letterSpacing: -0.45,
  },
  hint: { fontSize: 12, color: colors.text },
  summary: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '600',
    color: colors.ink,
  },
  end: {
    borderRadius: 24,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: colors.dangerSurface,
    paddingHorizontal: 15,
  },
  endLabel: { fontSize: 16, fontWeight: '700', color: colors.danger },
  external: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.ink,
    textDecorationLine: 'underline',
    paddingVertical: 10,
  },
  ride: {
    gap: 5,
    padding: 16,
    backgroundColor: colors.subtle,
    borderRadius: 12,
  },
});

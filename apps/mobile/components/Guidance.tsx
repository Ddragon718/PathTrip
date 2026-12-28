import Ionicons from '@expo/vector-icons/Ionicons';
import { useKeepAwake } from 'expo-keep-awake';
import * as Location from 'expo-location';
import * as Speech from 'expo-speech';
import { useEffect } from 'react';
import {
  AppState,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { locationError, type Device } from '../../shared/guidanceSession';
import { attributionUrl, roadNames } from '../../shared/routeDisplay';
import { useGuidance, type GuidanceProps } from '../../shared/useGuidance';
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

export function Guidance(props: GuidanceProps) {
  useKeepAwake();
  const g = useGuidance(props, device);
  const { onClose, onNext } = props;
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'background') onClose();
    });
    return () => listener.remove();
  }, [onClose]);
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <SafeAreaProvider>
        <SafeAreaView style={s.page}>
          <View style={s.toolbar}>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={s.hint}>
                {roadNames[props.mode]} · {props.index + 1} /{' '}
                {props.places.length}번째 장소
              </Text>
              <Text numberOfLines={2} style={s.title}>
                {g.target.name}
              </Text>
            </View>
            <Pressable
              accessibilityRole="switch"
              accessibilityLabel="음성 안내"
              accessibilityState={{ checked: g.voice }}
              style={s.toggle}
              onPress={g.toggleVoice}
            >
              <Ionicons
                name={g.voice ? 'volume-high' : 'volume-mute'}
                size={23}
                color="#173E35"
              />
              <Text style={s.toggleLabel}>
                {g.voice ? '음성 켬' : '음성 끔'}
              </Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={s.body}>
            <View style={s.banner} accessibilityLiveRegion="polite">
              {!!g.arrow && <Text style={s.arrow}>{g.arrow}</Text>}
              <View style={{ flex: 1, gap: 3 }}>
                {!!g.ahead && <Text style={s.ahead}>{g.ahead}</Text>}
                <Text style={s.instruction}>{g.instruction}</Text>
              </View>
            </View>
            {!!g.current && <Text style={s.now}>현재 · {g.current}</Text>}
            <TravelMap
              provider="KAKAO"
              destination="DOMESTIC"
              points={g.points}
              paths={g.paths}
              position={g.position}
            />
            <Text
              style={s.source}
              accessibilityRole="link"
              onPress={() => void Linking.openURL(attributionUrl)}
            >
              © OpenStreetMap 기여자
            </Text>
            {g.progress && !g.progress.arrived && (
              <View style={s.metrics}>
                <View style={s.metric}>
                  <Text style={s.figure}>{g.eta}</Text>
                  <Text style={s.hint}>도착 예정</Text>
                </View>
                <View style={s.metric}>
                  <Text style={s.figure}>{g.time}</Text>
                  <Text style={s.hint}>예상 이동</Text>
                </View>
                <View style={s.metric}>
                  <Text style={s.figure}>{g.remaining}</Text>
                  <Text style={s.hint}>남은 거리</Text>
                </View>
              </View>
            )}
            {g.shortfall && <Text style={s.note}>{g.shortfall}</Text>}
            {g.failed && (
              <Pressable
                accessibilityRole="button"
                style={s.action}
                onPress={g.retry}
              >
                <Text style={s.actionLabel}>다시 시도</Text>
              </Pressable>
            )}
            {g.progress?.arrived && g.nextPlace && (
              <Pressable
                accessibilityRole="button"
                style={s.action}
                onPress={onNext}
              >
                <Text style={s.actionLabel}>
                  다음 장소 안내 · {g.nextPlace.name}
                </Text>
              </Pressable>
            )}
            <Text style={s.note}>
              화면을 보는 동안 안내해요. 실시간 교통·신호는 반영되지 않아요.
              현장 표지와 통행 제한을 우선하세요.
            </Text>
          </ScrollView>
          <Pressable
            accessibilityRole="button"
            style={s.close}
            onPress={onClose}
          >
            <Ionicons name="close-circle-outline" size={22} color="#173E35" />
            <Text style={s.closeLabel}>안내 종료</Text>
          </Pressable>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#FFFDF9' },
  body: { paddingHorizontal: 16, paddingBottom: 10 },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 19,
    paddingVertical: 14,
    gap: 14,
  },
  title: { fontWeight: '800', fontSize: 21, color: '#17302A' },
  hint: { fontSize: 13, color: '#4C665F', lineHeight: 19 },
  toggle: {
    minHeight: 54,
    minWidth: 62,
    gap: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: '#F5F1E8',
  },
  toggleLabel: { fontSize: 11, fontWeight: '700', color: '#173E35' },
  banner: {
    flexDirection: 'row',
    gap: 16,
    padding: 18,
    minHeight: 100,
    alignItems: 'center',
    backgroundColor: '#173E35',
    borderRadius: 22,
    marginBottom: 12,
  },
  arrow: { color: '#D7EA8A', fontSize: 52, fontWeight: '800' },
  ahead: { color: '#D7EA8A', fontSize: 22, fontWeight: '800' },
  instruction: {
    fontSize: 21,
    lineHeight: 29,
    fontWeight: '800',
    color: 'white',
  },
  now: {
    color: '#173E35',
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 12,
    fontWeight: '600',
  },
  source: {
    alignSelf: 'flex-end',
    fontSize: 12,
    color: '#35584C',
    textDecorationLine: 'underline',
    marginTop: -10,
    paddingBottom: 12,
  },
  metrics: {
    flexDirection: 'row',
    paddingVertical: 15,
    paddingHorizontal: 5,
    backgroundColor: '#F5F1E8',
    borderRadius: 18,
  },
  metric: { flex: 1, gap: 3, alignItems: 'center' },
  figure: {
    fontWeight: '800',
    fontSize: 16,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    color: '#17302A',
  },
  note: {
    fontSize: 13,
    lineHeight: 20,
    color: '#4C665F',
    marginTop: 12,
    paddingHorizontal: 4,
  },
  action: {
    backgroundColor: '#173E35',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 26,
    padding: 16,
    marginTop: 15,
  },
  actionLabel: { fontSize: 16, fontWeight: '800', color: 'white' },
  close: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    justifyContent: 'center',
    marginHorizontal: 16,
    marginVertical: 8,
    minHeight: 52,
    borderRadius: 26,
    backgroundColor: '#E8EFEB',
  },
  closeLabel: { fontSize: 17, fontWeight: '800', color: '#173E35' },
});

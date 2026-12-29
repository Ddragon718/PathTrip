import { StyleSheet, Text, View } from 'react-native';
import type { PickProps } from '../../shared/mapPin';
import { AppPressable } from './AppPressable';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  mapProviderLabel,
  type DestinationType,
  type MapProvider,
  type GeoPoint,
  type RoutePoint,
} from '@pathtrip/api-client';

export function TravelMap({
  provider,
  onStartPin,
  onPick,
  points,
  paths,
  fill,
}: PickProps & {
  provider: MapProvider;
  destination: DestinationType;
  points: { name: string; latitude: number; longitude: number }[];
  paths?: RoutePoint[][] | undefined;
  position?: GeoPoint | undefined;
  fill?: boolean;
}) {
  return (
    <View
      style={[
        styles.map,
        fill && { flex: 1, height: undefined, marginBottom: 0 },
      ]}
      accessibilityLabel={`${mapProviderLabel[provider]} 앱 미리보기`}
    >
      <View style={styles.icon}>
        <Ionicons name="map-outline" size={28} color="#173E35" />
      </View>
      <Text style={styles.title}>{mapProviderLabel[provider]}</Text>
      <Text style={styles.subtitle}>지도는 실제 iPhone에서 확인해 주세요.</Text>
      <Text style={styles.caption}>
        {onPick
          ? '아래에서 좌표를 직접 입력할 수 있어요.'
          : '이 미리보기에서는 지도 표시를 생략합니다.'}
      </Text>
      {onStartPin && (
        <AppPressable
          accessibilityRole="button"
          accessibilityLabel="지도에 핀 찍기"
          style={{ minHeight: 44, justifyContent: 'center' }}
          onPress={() => onStartPin({})}
        >
          <Text style={styles.badgeText}>＋ 핀 찍기</Text>
        </AppPressable>
      )}
      <View style={styles.badge}>
        <Text style={styles.badgeText}>
          {paths?.length ? '추천 방문 순서' : '담은 장소'} · {points.length}곳
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  map: {
    height: 240,
    borderRadius: 20,
    backgroundColor: '#ECEEE4',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
    padding: 20,
  },
  icon: {
    width: 60,
    height: 60,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#D7EA8A',
    marginBottom: 12,
  },
  title: { fontSize: 17, fontWeight: '700', color: '#173E35', marginBottom: 8 },
  subtitle: { fontSize: 12, color: '#53685E' },
  caption: { fontSize: 11, color: '#718078', marginTop: 5 },
  badge: {
    marginTop: 16,
    backgroundColor: '#FFFDF9',
    borderRadius: 14,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  badgeText: { fontSize: 11, fontWeight: '600', color: '#173E35' },
});

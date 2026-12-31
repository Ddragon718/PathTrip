import { colors } from '../lib/appearance';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import { WebView } from 'react-native-webview';
import { AppPressable as Pressable } from './AppPressable';
import {
  mapProviderLabel,
  type DestinationType,
  type MapProvider,
  type GeoPoint,
  type RoutePoint,
} from '@pathtrip/api-client';

import { pinCamera, type PickProps } from '../../shared/mapPin';
import type { Region } from 'react-native-maps';

export type MapCamera = (GeoPoint & { level: number }) | Region;
type Point = {
  id?: number;
  number?: number;
  name: string;
  latitude: number;
  longitude: number;
  googlePlaceId?: string;
  locationUnavailable?: boolean;
};
const emptyPaths: RoutePoint[][] = [];
const webBase =
  process.env.EXPO_PUBLIC_MAP_WEB_BASE_URL ?? 'http://localhost:3000';

function NativeMap({
  focus,
  onChoose,
  onPick,
  initialPin,
  initialCamera,
  onExpand,
  onCamera,
  nativeTopPadding = 45,
  google = false,
  points,
  paths,
  position,
  destination,
}: PickProps & {
  focus: number;
  onChoose?: ((indices: number[]) => void) | undefined;
  nativeTopPadding?: number | undefined;
  initialCamera?: MapCamera | undefined;
  onExpand?: (() => void) | undefined;
  onCamera?: ((camera: MapCamera) => void) | undefined;
  google?: boolean;
  points: Point[];
  paths: RoutePoint[][];
  position?: GeoPoint | undefined;
  destination: DestinationType;
}) {
  const ref = useRef<MapView>(null);
  const [selected, setSelected] = useState(initialPin);
  const [region, setRegion] = useState<Region | undefined>();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const groups = useMemo(() => {
    const result: { point: Point; indices: number[] }[] = [];
    const order = points.map((_, index) => index);
    if (focus >= 0) order.unshift(...order.splice(focus, 1));
    for (const i of order) {
      const point = points[i]!;
      const group =
        onChoose &&
        result.find(({ point: other }) => {
          const dx = point.longitude - other.longitude;
          const dy = point.latitude - other.latitude;
          if (!dx && !dy) return true;
          if (!region || !size.width || !size.height) return false;
          return (
            Math.hypot(
              (dx * size.width) / region.longitudeDelta,
              (dy * size.height) / region.latitudeDelta
            ) < 44
          );
        });
      if (group) group.indices.push(i);
      else result.push({ point, indices: [i] });
    }
    return result;
  }, [points, focus, !!onChoose, region, size]);
  const lines = useMemo(
    () =>
      paths.map((path) =>
        path.map(([longitude, latitude]) => ({ longitude, latitude }))
      ),
    [paths]
  );
  const fit = () => {
    if (position) {
      ref.current?.animateToRegion(
        { ...position, latitudeDelta: 0.005, longitudeDelta: 0.005 },
        200
      );
      return;
    }
    if (points[focus]) {
      ref.current?.animateToRegion(
        { ...points[focus], latitudeDelta: 0.005, longitudeDelta: 0.005 },
        200
      );
      return;
    }
    if (initialCamera && 'latitudeDelta' in initialCamera) {
      ref.current?.animateToRegion(initialCamera, 0);
      return;
    }
    if (initialCamera && 'level' in initialCamera) {
      const delta = 0.005 * 2 ** (initialCamera.level - 3);
      ref.current?.animateToRegion(
        { ...initialCamera, latitudeDelta: delta, longitudeDelta: delta },
        0
      );
      return;
    }
    if (
      lines.length ||
      points.some(
        (point) =>
          point.latitude !== points[0]?.latitude ||
          point.longitude !== points[0]?.longitude
      )
    )
      ref.current?.fitToCoordinates([...points, ...lines.flat()], {
        edgePadding: { top: nativeTopPadding, right: 35, bottom: 45, left: 35 },
        animated: false,
      });
    else if (points[0])
      ref.current?.animateToRegion(
        { ...points[0], latitudeDelta: 0.04, longitudeDelta: 0.04 },
        200
      );
  };
  useEffect(fit, [
    points,
    lines,
    position,
    initialCamera,
    nativeTopPadding,
    focus,
  ]);
  return (
    <MapView
      ref={ref}
      {...(google ? { provider: PROVIDER_GOOGLE } : {})}
      style={styles.fill}
      onMapReady={fit}
      onLongPress={() => onExpand?.()}
      onPress={({ nativeEvent }) => {
        if (!onPick) return;
        setSelected(nativeEvent.coordinate);
        onPick(nativeEvent.coordinate);
      }}
      onLayout={({ nativeEvent }) => setSize(nativeEvent.layout)}
      onRegionChangeComplete={(region) => {
        if (onChoose) setRegion(region);
        onCamera?.(region);
      }}
      initialRegion={
        destination === 'DOMESTIC'
          ? {
              latitude: 36.2,
              longitude: 127.8,
              latitudeDelta: 6,
              longitudeDelta: 6,
            }
          : {
              latitude: 20,
              longitude: 0,
              latitudeDelta: 100,
              longitudeDelta: 180,
            }
      }
      showsUserLocation={false}
      accessibilityLabel={
        google ? 'Google Maps 여행 지도' : 'Apple 지도 · 카카오맵 연결 대기 중'
      }
    >
      {groups.map(({ point, indices }) => {
        const index = indices[0]!;
        const number = point.number ?? index + 1;
        return (
          <Marker
            key={`${index}-${point.latitude}-${point.longitude}`}
            coordinate={point}
            title={`${number}. ${point.name}`}
            {...(onChoose ? { onPress: () => onChoose(indices) } : {})}
            zIndex={index === focus ? 15 : 1}
          >
            <View
              style={[
                styles.pin,
                !!onChoose && styles.interactive,
                index === focus && styles.active,
              ]}
            >
              <Text style={styles.pinText}>
                {indices.length > 1 && index !== focus
                  ? indices.length + '곳'
                  : number}
              </Text>
            </View>
          </Marker>
        );
      })}
      {lines.map((coordinates, i) => (
        <Polyline
          key={i}
          coordinates={coordinates}
          strokeWidth={5}
          strokeColor="#E35529"
        />
      ))}
      {position && (
        <Marker coordinate={position} title="내 위치" pinColor="#1974E5" />
      )}
      {onPick && selected && (
        <Marker coordinate={selected} pinColor="#EA5D33" />
      )}
    </MapView>
  );
}

export function TravelMap({
  selectedPlaceId,
  onSelectPlace,
  onStartPin,
  onPick,
  initialPin,
  provider,
  destination,
  points,
  paths = emptyPaths,
  position,
  fill,
  nativeTopPadding,
  onCamera,
  onExpand,
  initialCamera,
}: PickProps & {
  selectedPlaceId?: number | undefined;
  onSelectPlace?: ((id: number) => void) | undefined;
  provider: MapProvider;
  destination: DestinationType;
  points: Point[];
  paths?: RoutePoint[][] | undefined;
  fill?: boolean;
  onCamera?: (view: MapCamera) => void;
  onExpand?: (camera?: MapCamera) => void;
  nativeTopPadding?: number | undefined;
  initialCamera?: MapCamera | undefined;
  position?: GeoPoint | undefined;
}) {
  const web = useRef<WebView>(null);
  const camera = useRef<MapCamera | undefined>(undefined);
  const cameraChanged = (value: MapCamera) => {
    camera.current = value;
    onCamera?.(value);
  };
  const expand = () => onExpand?.(camera.current);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const visiblePoints = useMemo(
    () =>
      points
        .map((point, index) => ({ ...point, number: index + 1 }))
        .filter(
          (point) =>
            !point.locationUnavailable &&
            (provider === 'GOOGLE' || !point.googlePlaceId)
        ),
    [points, provider]
  );
  const [overlap, setOverlap] = useState<Point[]>([]);
  const selectable = !!onSelectPlace && !onPick && !position;
  const focus =
    selectable && selectedPlaceId !== undefined
      ? visiblePoints.findIndex((p) => p.id === selectedPlaceId)
      : -1;
  const choose = (indices: number[]) => {
    if (
      !selectable ||
      !indices.length ||
      indices.length > visiblePoints.length ||
      !indices.every(
        (i) => Number.isInteger(i) && visiblePoints[i]?.id !== undefined
      )
    )
      return;
    const group = indices.map((i) => visiblePoints[i]!);
    if (group.length === 1) onSelectPlace?.(group[0]!.id!);
    else setOverlap(group.sort((a, b) => a.number - b.number));
  };
  useEffect(() => setOverlap([]), [visiblePoints, focus]);
  const payload = useMemo(
    () =>
      JSON.stringify({
        type: 'PATHTRIP_MAP_DATA',
        camera: initialCamera,
        picking: !!onPick,
        initialPin,
        selectable,
        focus,
        points: visiblePoints.map(({ name, latitude, longitude, number }) => ({
          number,
          name,
          latitude,
          longitude,
        })),
        paths: visiblePoints.length === points.length ? paths : [],
      }),
    [
      visiblePoints,
      points.length,
      paths,
      initialCamera,
      onPick,
      initialPin,
      selectable,
      focus,
    ]
  );
  const send = () => web.current?.postMessage(payload);
  const gps = JSON.stringify({
    type: 'PATHTRIP_MAP_POSITION',
    position: position ?? null,
  });
  useEffect(() => {
    send();
  }, [payload]);
  useEffect(() => {
    if (state === 'ready') web.current?.postMessage(gps);
  }, [gps, payload, state]);
  useEffect(() => {
    setState('loading');
  }, [provider, destination]);
  useEffect(() => {
    if (provider !== 'KAKAO' || state !== 'loading') return;
    const timeout = setTimeout(() => setState('failed'), 16000);
    return () => clearTimeout(timeout);
  }, [state, provider, attempt]);
  const retry = () => {
    setState('loading');
    setAttempt((value) => value + 1);
  };
  const googleConfigured =
    Platform.OS === 'ios' &&
    Boolean(process.env.EXPO_PUBLIC_GOOGLE_MAPS_IOS_API_KEY);
  const uri = `${webBase.replace(/\/+$/, '')}/maps/view?provider=${provider}&destination=${destination}`;
  let origin: string;
  try {
    origin = new URL(webBase).origin;
  } catch {
    origin = '';
  }

  return (
    <View style={fill ? styles.fill : styles.container}>
      {visiblePoints.length !== points.length && (
        <Text style={styles.statusText}>
          일부 장소는 위치 확인이 필요하거나 Google Maps에서만 표시됩니다.
        </Text>
      )}
      {provider === 'GOOGLE' && googleConfigured ? (
        <NativeMap
          focus={focus}
          onChoose={selectable ? choose : undefined}
          google
          initialCamera={initialCamera}
          onCamera={cameraChanged}
          onExpand={expand}
          key={destination}
          points={visiblePoints}
          paths={visiblePoints.length === points.length ? paths : []}
          position={position}
          destination={destination}
        />
      ) : provider === 'GOOGLE' ? (
        <View style={styles.status}>
          <Text style={styles.statusText}>
            Google Maps 연결을 준비 중이에요. 장소 목록은 계속 이용할 수 있어요.
          </Text>
        </View>
      ) : !origin || state === 'failed' ? (
        Platform.OS === 'ios' ? (
          <>
            <NativeMap
              focus={focus}
              onChoose={selectable ? choose : undefined}
              nativeTopPadding={nativeTopPadding ?? (onPick ? 45 : 105)}
              initialCamera={initialCamera}
              onPick={onPick}
              initialPin={initialPin}
              onCamera={cameraChanged}
              onExpand={expand}
              points={visiblePoints}
              paths={visiblePoints.length === points.length ? paths : []}
              position={position}
              destination={destination}
            />
            <View style={styles.fallback}>
              <Text style={styles.fallbackText}>Apple 지도로 표시 중</Text>
              <Pressable accessibilityRole="button" onPress={retry} hitSlop={0}>
                <Text style={styles.retry}>카카오맵 재시도</Text>
              </Pressable>
            </View>
          </>
        ) : (
          <View style={styles.status}>
            <Text style={styles.statusText}>카카오맵을 불러오지 못했어요.</Text>
            <Pressable accessibilityRole="button" onPress={retry}>
              <Text style={styles.retry}>다시 불러오기</Text>
            </Pressable>
          </View>
        )
      ) : (
        <WebView
          key={`${provider}-${destination}-${attempt}`}
          ref={web}
          source={{ uri }}
          style={styles.fill}
          originWhitelist={[origin]}
          onShouldStartLoadWithRequest={(request) =>
            request.url === 'about:blank' ||
            request.url.startsWith(`${origin}/`)
          }
          javaScriptEnabled
          allowsLinkPreview={false}
          scrollEnabled={false}
          automaticallyAdjustContentInsets={false}
          setSupportMultipleWindows={false}
          startInLoadingState
          renderLoading={() => (
            <View style={[StyleSheet.absoluteFill, styles.status]}>
              <ActivityIndicator color={colors.ink} />
            </View>
          )}
          onLoadEnd={send}
          onError={() => setState('failed')}
          onHttpError={() => setState('failed')}
          onContentProcessDidTerminate={() => setState('failed')}
          onMessage={(event) => {
            try {
              const {
                type,
                camera: view,
                point,
                indices,
              } = JSON.parse(event.nativeEvent.data);
              if (
                type === 'PATHTRIP_MAP_SELECT' &&
                Array.isArray(indices) &&
                event.nativeEvent.url?.startsWith(origin + '/')
              ) {
                choose(indices);
                return;
              }
              if (
                type === 'PATHTRIP_MAP_PIN' &&
                event.nativeEvent.url?.startsWith(origin + '/') &&
                onPick &&
                Number.isFinite(point?.latitude) &&
                Number.isFinite(point?.longitude)
              ) {
                onPick({
                  latitude: point.latitude,
                  longitude: point.longitude,
                });
                return;
              }
              if (
                type === 'PATHTRIP_MAP_CAMERA' ||
                type === 'PATHTRIP_MAP_EXPAND'
              ) {
                if (
                  view &&
                  Number.isFinite(view.latitude) &&
                  Number.isFinite(view.longitude) &&
                  Number.isInteger(view.level)
                )
                  cameraChanged(view);
                if (type === 'PATHTRIP_MAP_EXPAND') expand();
                return;
              }
              if (type === 'PATHTRIP_MAP_READY') {
                setState('ready');
                send();
              } else if (type === 'PATHTRIP_MAP_ERROR') {
                setState('failed');
              }
            } catch {
              /* Ignore unrelated page events. */
            }
          }}
          accessibilityLabel={`${mapProviderLabel[provider]} 여행 지도`}
        />
      )}
      {onStartPin && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="지도에 핀 찍기"
          style={[
            styles.addPin,
            fill && { top: undefined, bottom: 55, left: 16 },
          ]}
          onPress={() => onStartPin({ camera: pinCamera(camera.current) })}
        >
          <Text style={styles.addPinText}>＋ 핀 찍기</Text>
        </Pressable>
      )}
      {!!onExpand && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="지도 전체 화면"
          onPress={expand}
          style={styles.expand}
        >
          <Text style={styles.expandText}>⤢ 크게 보기</Text>
        </Pressable>
      )}
      {overlap.length > 0 && (
        <View style={[styles.choices, fill && { top: '25%', bottom: '20%' }]}>
          <View style={styles.choiceHeader}>
            <Text style={styles.expandText}>겹친 장소 {overlap.length}곳</Text>
            <Pressable
              onPress={() => setOverlap([])}
              accessibilityRole="button"
              hitSlop={0}
            >
              <Text style={styles.retry}>닫기</Text>
            </Pressable>
          </View>
          <ScrollView nestedScrollEnabled>
            {overlap.map((item) => (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                hitSlop={0}
                style={styles.choice}
                onPress={() => {
                  setOverlap([]);
                  onSelectPlace?.(item.id!);
                }}
              >
                <Text style={styles.expandText}>
                  {item.number} · {item.name}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 260,
    borderRadius: 9,
    overflow: 'hidden',
    backgroundColor: colors.paper,
    marginBottom: 18,
  },
  fill: { flex: 1 },
  addPin: {
    position: 'absolute',
    top: 10,
    left: 10,
    minHeight: 44,
    borderRadius: 12,
    paddingHorizontal: 15,
    justifyContent: 'center',
    backgroundColor: colors.ink,
  },
  addPinText: { fontSize: 14, color: '#fff', fontWeight: '700' },
  expand: {
    position: 'absolute',
    top: 10,
    right: 10,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colors.paper,
    shadowColor: colors.ink,
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  expandText: { fontSize: 14, fontWeight: '700', color: colors.ink },
  status: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  statusText: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 21,
    textAlign: 'center',
  },
  fallback: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.paper,
    paddingLeft: 14,
    flexWrap: 'wrap',
  },
  fallbackText: { color: colors.text, fontSize: 13, fontWeight: '600' },
  retry: { color: colors.ink, fontWeight: '700', padding: 14 },
  pin: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.ink,
    borderWidth: 3,
    borderColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  interactive: { width: 44, height: 44, borderRadius: 22 },
  active: { backgroundColor: '#C94720' },
  choices: {
    position: 'absolute',
    top: 8,
    bottom: 8,
    left: 8,
    right: 8,
    borderRadius: 12,
    paddingHorizontal: 14,
    backgroundColor: colors.paper,
  },
  choiceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  choice: {
    minHeight: 48,
    justifyContent: 'center',
    borderTopWidth: 1,
    borderColor: colors.line,
  },
});

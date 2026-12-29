import type {
  DiscoveryPlace,
  GeoPoint,
  Place,
  PlaceCategory,
} from '@pathtrip/api-client';

export type PinCamera = GeoPoint & { level: number };
export type PinStart = { camera?: PinCamera | undefined; place?: Place };
export interface PickProps {
  onPick?: ((point: GeoPoint) => void) | undefined;
  initialPin?: GeoPoint | undefined;
  onStartPin?: ((start: PinStart) => void) | undefined;
}
export const accessHint =
  '예) 공영 주차장 옆 나무 계단을 지나 전망대까지 걸어서 5분. 비가 오면 출입이 제한돼요.';
export const pinWarning =
  '핀까지 길이 이어지지 않을 수 있어요. 현장 표지와 출입 제한을 확인하세요.';
export function pinLabel(point: GeoPoint) {
  return point.latitude.toFixed(6) + ', ' + point.longitude.toFixed(6);
}

export function pinPosition(raw: unknown): GeoPoint | null {
  if (!raw || typeof raw !== 'object') return null;
  const { latitude, longitude } = raw as GeoPoint;
  return Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= 32.9 &&
    latitude <= 38.7 &&
    longitude >= 124.5 &&
    longitude <= 132.1
    ? { latitude, longitude }
    : null;
}
export function pinCamera(raw: unknown): PinCamera | undefined {
  const point = pinPosition(raw);
  const level = (raw as PinCamera | undefined)?.level;
  if (point && level && Number.isInteger(level) && level > 0 && level <= 14)
    return { ...point, level };
}
export function parsePin(value: string) {
  const pair = value
    .trim()
    .match(/^(\d+(?:\.\d+)?)\s*[,，]\s*(\d+(?:\.\d+)?)$/);
  return pair
    ? pinPosition({ latitude: Number(pair[1]), longitude: Number(pair[2]) })
    : null;
}

export function pinItem(
  point: GeoPoint,
  category: PlaceCategory,
  name: string,
  address: string,
  note: string
): DiscoveryPlace {
  return {
    id: 'pin:' + pinLabel(point) + ':' + name.trim(),
    source: 'PIN',
    name: name.trim(),
    address: address.trim(),
    category,
    latitude: point.latitude,
    longitude: point.longitude,
    ...(note.trim() ? { accessNote: note.trim() } : {}),
    rating: null,
    reviewCount: null,
    attributions: [],
    sourceUrl: null,
  };
}

export function pinDirections(place?: Place) {
  return place?.isMapPin ? place.accessNote || pinWarning : '';
}

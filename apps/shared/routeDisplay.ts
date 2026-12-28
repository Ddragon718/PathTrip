import type {
  RouteRecommendation,
  RoadMode,
  RoadLeg,
  RecommendedPlace,
} from '@pathtrip/api-client';

export const attributionUrl = 'https://www.openstreetmap.org/copyright';
export const roadNames: Record<RoadMode, string> = {
  CAR: '자동차',
  WALK: '도보',
  BICYCLE: '자전거',
};

export function distance(meters: number) {
  return meters < 1000
    ? Math.round(meters) + 'm'
    : (meters / 1000).toFixed(2) + 'km';
}
export function duration(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return (
    (hours ? hours + '시간 ' : '') +
    (hours || minutes ? minutes + '분 ' : '') +
    (seconds % 60) +
    '초'
  );
}

// Korean trips use KST even if the device is in a different time zone.
export function arrival(
  time: string | number,
  start: string | number,
  seconds = true
) {
  const kst = (value: string | number) =>
    new Date(new Date(value).getTime() + 9 * 3600000).toISOString();
  const date = kst(time);
  return (
    (date.slice(0, 10) !== kst(start).slice(0, 10)
      ? date.slice(5, 10).replace('-', '/') + ' '
      : '') + date.slice(11, seconds ? 19 : 16)
  );
}
export function routeNote(route: RouteRecommendation, demo: boolean) {
  if (demo)
    return '미리보기용 예시 동선이에요. 로그인 후 실제 경로를 확인하세요.';
  if (!route.transportType)
    return '대중교통 · 직선거리로 추산한 시간이에요. 노선과 시간표는 반영하지 않아요.';
  return (
    roadNames[route.transportType] +
    ' · 첫 장소부터 이동한 거리와 시간이에요. 도착 예정 시각에는 체류 시간이 포함되며 실시간 교통과 신호 대기는 반영하지 않아요.'
  );
}
export function visitTime(route: RouteRecommendation, place: RecommendedPlace) {
  const clock = arrival(
    place.estimatedArrivalTime,
    route.recommendedPlaces[0]!.estimatedArrivalTime,
    !!route.legs
  );
  if (place.visitOrder === 1) return clock + ' · 첫 장소';
  const time =
    place.moveTimeFromPreviousSeconds === undefined
      ? place.moveTimeFromPreviousMinutes + '분'
      : duration(place.moveTimeFromPreviousSeconds);
  return (
    clock +
    ' 도착 예정 · ' +
    distance(place.distanceFromPreviousMeters) +
    ' / ' +
    time
  );
}
export function gapNote(leg: RoadLeg) {
  return [
    leg.startGapMeters > 30
      ? '출발지에서 경로까지 ' + distance(leg.startGapMeters)
      : '',
    leg.endGapMeters > 30
      ? '경로 끝에서 목적지까지 ' + distance(leg.endGapMeters)
      : '',
  ]
    .filter(Boolean)
    .join(' · ');
}
export function routePaths(route: RouteRecommendation) {
  return route.legs?.map((leg) => leg.points).filter((line) => line.length > 1);
}
export function routePayload(route: RouteRecommendation) {
  const {
    transportType,
    totalMoveTimeSeconds,
    totalDistanceMeters,
    totalMoveTimeMinutes,
  } = route;
  return {
    ...(transportType && totalMoveTimeSeconds !== undefined
      ? { transportType, totalMoveTimeSeconds }
      : {}),
    totalDistanceMeters,
    totalMoveTimeMinutes,
    places: route.recommendedPlaces.map(({ name, ...place }) => place),
  };
}

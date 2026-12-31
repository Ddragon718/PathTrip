import type {
  GeoPoint,
  TransitMode,
  TransitPlan,
  RoadLeg,
  RoadMode,
  RoutePoint,
} from '@pathtrip/api-client';

export type GuideMode = RoadMode | TransitMode;
export const guideModes = [
  'CAR',
  'WALK',
  'BICYCLE',
  'BUS',
  'SUBWAY',
  'MIXED',
] as const;
export const guideNames: Record<GuideMode, string> = {
  CAR: '자동차',
  WALK: '도보',
  BICYCLE: '자전거',
  BUS: '도보 + 버스',
  SUBWAY: '도보 + 지하철',
  MIXED: '도보 + 버스 + 지하철',
};
export function isTransit(mode: GuideMode): mode is TransitMode {
  return mode === 'BUS' || mode === 'SUBWAY' || mode === 'MIXED';
}
export function transitLink(
  origin: GeoPoint,
  target: GeoPoint & { name: string }
) {
  const point = (name: string, p: GeoPoint) =>
    [
      encodeURIComponent(name.replaceAll(',', ' ')),
      p.latitude,
      p.longitude,
    ].join(',');
  return (
    'https://map.kakao.com/link/by/traffic/' +
    point('현재 위치', origin) +
    '/' +
    point(target.name, target)
  );
}
export function lineName(ride: TransitPlan['rides'][number]) {
  return ride.mode === 'BUS' ? '버스 ' + ride.line : ride.line;
}
export function transitStages(plan: TransitPlan) {
  return plan.rides.flatMap((ride, i) => {
    const line = lineName(ride);
    const direction = ride.direction + ' 방면';
    const walk = plan.walks[i] ?? null;
    return [
      {
        stop: ride.from,
        text: ride.from.name + '에서 ' + line + ' 승차',
        detail: direction,
        action: '승차했어요',
        walk,
        riding: false,
      },
      {
        stop: ride.to,
        text: ride.to.name + '에서 하차',
        detail: line + ' · ' + direction,
        action: '하차했어요',
        walk: null,
        riding: true,
      },
    ];
  });
}

export type Fix = GeoPoint & { accuracy: number | null; timestamp: number };
export function usableFix(fix: Fix, now: number) {
  return (
    Number.isFinite(fix.latitude) &&
    Math.abs(fix.latitude) <= 90 &&
    Number.isFinite(fix.longitude) &&
    Math.abs(fix.longitude) <= 180 &&
    fix.accuracy !== null &&
    fix.accuracy >= 0 &&
    fix.accuracy <= 35 &&
    Math.abs(now - fix.timestamp) < 15000
  );
}

const latitudeScale = (Math.PI * 6371000) / 180;
const longitudeScale = (lat: number) =>
  latitudeScale * Math.cos((lat * Math.PI) / 180);
function meters(a: RoutePoint, b: RoutePoint) {
  return Math.hypot(
    (a[0] - b[0]) * longitudeScale((a[1] + b[1]) / 2),
    (a[1] - b[1]) * latitudeScale
  );
}

export function preparePath(leg: RoadLeg) {
  const offsets = [0];
  for (let i = 1; i < leg.points.length; i++) {
    offsets.push(offsets[i - 1]! + meters(leg.points[i - 1]!, leg.points[i]!));
  }
  const times = [0];
  for (const step of leg.steps)
    times.push(times[times.length - 1]! + step.durationSeconds);
  return { leg, offsets, times };
}
type Path = ReturnType<typeof preparePath>;

// Project onto each segment. Prefer continuity at crossings and on return loops.
function locate({ leg, offsets }: Path, fix: GeoPoint, previous: number) {
  const xScale = longitudeScale(fix.latitude);
  let offset = 0,
    gap = meters([fix.longitude, fix.latitude], leg.points[0]!);
  let best = Infinity;
  for (let i = 1; i < leg.points.length; i++) {
    const a = leg.points[i - 1]!,
      b = leg.points[i]!;
    const x = (a[0] - fix.longitude) * xScale,
      y = (a[1] - fix.latitude) * latitudeScale;
    const dx = (b[0] - a[0]) * xScale,
      dy = (b[1] - a[1]) * latitudeScale;
    const t = Math.min(
      1,
      Math.max(0, -(x * dx + y * dy) / (dx * dx + dy * dy || 1))
    );
    const lateral = Math.hypot(x + dx * t, y + dy * t);
    const along = offsets[i - 1]! + t * (offsets[i]! - offsets[i - 1]!);
    const score = lateral + Math.min(17, Math.abs(along - previous) * 0.05);
    if (score < best) {
      best = score;
      offset = along;
      gap = lateral;
    }
  }
  return { offset, gap };
}

// The road graph may snap a destination hundreds of metres from its pin.
// Check the live fix against the requested stop separately from path progress.
export function destinationStatus(
  fix: Fix,
  target?: GeoPoint,
  fallback?: number
) {
  const gap = target
    ? meters([fix.longitude, fix.latitude], [target.longitude, target.latitude])
    : fallback;
  return {
    meters: gap !== undefined && Number.isFinite(gap) ? Math.round(gap) : null,
    near:
      gap !== undefined &&
      gap <= 30 &&
      fix.accuracy !== null &&
      fix.accuracy <= 30,
  };
}

export function progress(
  path: Path,
  fix: Fix,
  mode: RoadMode,
  previous = 0,
  target?: GeoPoint
) {
  const { leg, offsets, times } = path;
  const { offset, gap } = locate(path, fix, previous);
  const length = offsets[offsets.length - 1]!;
  const roadLeft = Math.max(0, length - offset);
  const radius = mode === 'CAR' ? 32 : 18;
  const tolerance = Math.max(
    mode === 'CAR' ? 55 : 32,
    (fix.accuracy ?? 0) * 1.6
  );
  const offRoute = gap > tolerance || previous - offset > tolerance;
  // Both tests matter when the road goes past the destination before a U-turn.
  const routeEnded =
    !offRoute &&
    roadLeft <= radius &&
    meters([fix.longitude, fix.latitude], leg.points[leg.points.length - 1]!) <=
      radius;
  const destination = destinationStatus(fix, target, leg.endGapMeters);
  const arrived = routeEnded && destination.near;
  let next = 1;
  while (
    next < leg.steps.length - 1 &&
    offset > offsets[leg.steps[next]!.index]! + 3
  )
    next++;
  next = Math.min(next, leg.steps.length - 1);
  const turn = leg.steps[next]!;
  const current = leg.steps[Math.max(0, next - 1)]!;
  const turnAt = offsets[turn.index]!;
  const nextMeters = Math.round(Math.max(0, turnAt - offset));
  const span = turnAt - offsets[current.index]!;
  const fraction =
    span > 0 ? Math.min(1, Math.max(0, (turnAt - offset) / span)) : 0;
  const total = times[leg.steps.length]!;
  const timeLeft = total - times[next]! + current.durationSeconds * fraction;
  const remainingSeconds = routeEnded
    ? 0
    : Math.round(
        leg.durationSeconds *
          (total ? timeLeft / total : length ? roadLeft / length : 0)
      );
  return {
    offset,
    gap,
    offRoute,
    arrived,
    routeEnded,
    destination,
    turn,
    current,
    next,
    nextMeters,
    remainingSeconds,
    remainingMeters:
      routeEnded || !length
        ? 0
        : Math.round((leg.distanceMeters * roadLeft) / length),
  };
}
export type Progress = ReturnType<typeof progress>;

// Keep the completed maneuver out of the current street caption.
export function turnText(text: string) {
  if (text === '계속') return '길을 따라 이동';
  return text
    .replace(/\(으\)로 계속 이동$/, ' 따라 이동')
    .replace(/(로|길|대로)로 (좌회전|우회전)$/, '$1 방면 $2');
}
export function currentStreet(p: Progress) {
  if (p.current.text === '계속') return '길을 따라 이동';
  const text = turnText(p.current.text);
  const named = text.match(/^(.+) (?:방면 (?:좌회전|우회전)|따라 이동)$/);
  if (named) return named[1];
  return p.current.sign === 0 ? text : '길을 따라 이동';
}
export function turnArrow(sign: number) {
  switch (sign) {
    case -8:
    case 8:
      return '↶';
    case -3:
    case -2:
      return '←';
    case -7:
    case -1:
      return '↖';
    case 1:
    case 7:
      return '↗';
    case 2:
    case 3:
      return '→';
    case 4:
      return '⚑';
    case 6:
    case -6:
      return '⟳';
    default:
      return '↑';
  }
}
export function spokenCue(p: Progress, mode: RoadMode) {
  if (p.arrived)
    return {
      key: 'end',
      text: '목적지 부근에 도착했습니다. 실제 출입구를 확인해 주세요.',
    };
  if (p.routeEnded)
    return {
      key: 'road-end',
      text:
        '안내 경로가 끝났습니다. ' +
        (p.destination.meters !== null
          ? '목적지까지 직선거리 약 ' + p.destination.meters + '미터입니다. '
          : '') +
        '실제 위치와 통행 가능한 길을 확인해 주세요.',
    };
  const soon = p.nextMeters <= (mode === 'CAR' ? 48 : 15);
  const approaching = p.nextMeters <= (mode === 'CAR' ? 250 : 65);
  const stage = soon ? 'now' : approaching ? 'near' : 'far';
  const text =
    (soon ? '잠시 후 ' : p.nextMeters + '미터 앞에서 ') +
    (p.turn.sign === 4 ? '안내 경로가 끝납니다.' : turnText(p.turn.text));
  return { key: p.next + '-' + stage, text };
}

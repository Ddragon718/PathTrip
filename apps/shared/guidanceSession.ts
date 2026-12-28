import {
  ApiError,
  type GeoPoint,
  type RoadLeg,
  type PathTripClient,
  type RoadMode,
} from '@pathtrip/api-client';
import {
  preparePath,
  progress,
  spokenCue,
  turnText,
  usableFix,
  type Progress,
  type Fix,
} from './navigation';

export type Device = {
  watch: (
    onFix: (fix: Fix) => void,
    fail: (message: string) => void,
    signal: AbortSignal
  ) => Promise<() => void>;
  speak: (message: string) => void;
  quiet: () => void;
};
export type Target = {
  tripId: number;
  placeId: number;
  transportType: RoadMode;
};
export type Snapshot = {
  position?: GeoPoint;
  leg?: RoadLeg;
  progress?: Progress;
  message?: string;
  failed?: boolean;
  updated?: number;
};
export const searching: Snapshot = { message: '현재 위치를 찾고 있어요…' };
export const locationError =
  '위치를 확인할 수 없어요. 위치 서비스와 정확한 위치 권한을 확인해 주세요.';

export function startGuidance(
  api: Pick<PathTripClient, 'navigate'>,
  device: Device,
  target: Target,
  publish: (state: Snapshot) => void,
  voice: boolean
) {
  const controller = new AbortController();
  const { signal } = controller;
  let removeWatch: (() => void) | undefined;
  let path: ReturnType<typeof preparePath> | undefined;
  let latest: Fix | undefined;
  let furthest = 0,
    misses = 0,
    lastReroute = -Infinity;
  let fetching = false;
  let cue: string | undefined;
  const announced = new Set<string>();
  let expiry: ReturnType<typeof setTimeout> | undefined;
  const stopWatching = () => {
    controller.abort();
    clearTimeout(expiry);
    removeWatch?.();
    removeWatch = undefined;
  };
  const fail = (message: string) => {
    if (signal.aborted) return;
    stopWatching();
    device.quiet();
    cue = undefined;
    publish({ failed: true, message });
  };
  function announce(key: string, message: string) {
    cue = message;
    if (voice && !announced.has(key)) {
      device.speak(message);
      announced.add(key);
    }
  }
  function weakSignal() {
    if (signal.aborted) return;
    misses = 0;
    cue = undefined;
    device.quiet();
    publish({
      message: 'GPS 신호가 약해요. 위치가 정확해지면 안내를 재개해요.',
      ...(path ? { leg: path.leg } : {}),
    });
  }
  async function route(position: GeoPoint) {
    fetching = true;
    const rerouting = !!path;
    if (rerouting) {
      lastReroute = Date.now();
      if (voice) device.speak('경로를 다시 찾습니다.');
    }
    cue = undefined;
    publish({
      position,
      message: rerouting
        ? '경로를 다시 찾고 있어요…'
        : '목적지까지 길을 찾고 있어요…',
    });
    const timeout = setTimeout(
      () => fail('길찾기 응답이 늦어지고 있어요. 연결을 확인해 주세요.'),
      12000
    );
    const clearDeadline = () => clearTimeout(timeout);
    signal.addEventListener('abort', clearDeadline, { once: true });
    try {
      const { tripId, placeId, transportType } = target;
      const leg = await api.navigate(
        tripId,
        { placeId, transportType, origin: position },
        signal
      );
      if (signal.aborted) return;
      path = preparePath(leg);
      furthest = misses = 0;
      fetching = false;
      announced.clear();
      if (latest && usableFix(latest, Date.now())) update(latest);
      else weakSignal();
    } catch (error) {
      fail(
        error instanceof ApiError
          ? error.message
          : '경로를 받지 못했어요. 네트워크를 확인해 주세요.'
      );
    } finally {
      signal.removeEventListener('abort', clearDeadline);
      clearDeadline();
    }
  }
  function update(fix: Fix) {
    const position = { latitude: fix.latitude, longitude: fix.longitude };
    if (!path) {
      void route(position);
      return;
    }
    const p = progress(path, fix, target.transportType, furthest);
    // A car park or building entrance can be some distance from the first routable point.
    if (
      furthest === 0 &&
      p.offset < 12 &&
      path.leg.startGapMeters > 25 &&
      p.gap > 25 &&
      p.gap <= path.leg.startGapMeters + 12
    ) {
      misses = 0;
      const message =
        '경로 시작점까지 약 ' +
        Math.round(p.gap) +
        'm 떨어져 있어요. 통행 가능한 길을 확인하세요.';
      publish({ leg: path.leg, position, message });
      announce('approach', message);
      return;
    }
    if (p.offRoute) {
      cue = undefined;
      device.quiet();
      if (++misses >= 2 && Date.now() - lastReroute >= 10000)
        void route(position);
      else
        publish({
          leg: path.leg,
          position,
          message: '경로에서 벗어났는지 확인 중이에요…',
        });
      return;
    }
    misses = 0;
    furthest = Math.max(furthest, p.offset);
    publish({ position, leg: path.leg, progress: p, updated: Date.now() });
    const { key, text } = spokenCue(p, target.transportType);
    const start =
      !announced.size && !p.arrived && p.nextMeters > 40
        ? turnText(p.current.text) + '. '
        : '';
    announce(key, start + text);
    if (p.arrived) stopWatching();
  }
  function receive(fix: Fix) {
    if (signal.aborted || (latest && fix.timestamp <= latest.timestamp)) return;
    if (!usableFix(fix, Date.now())) {
      latest = undefined;
      weakSignal();
      return;
    }
    latest = fix;
    clearTimeout(expiry);
    expiry = setTimeout(weakSignal, 30000);
    if (!fetching) update(fix);
  }
  publish(searching);
  expiry = setTimeout(() => fail(locationError), 30000);
  void device
    .watch(receive, fail, signal)
    .then((remove) => {
      if (signal.aborted) remove();
      else removeWatch = remove;
    })
    .catch(() => fail(locationError));
  return {
    setVoice(enabled: boolean) {
      voice = enabled;
      if (!enabled) device.quiet();
      else if (cue) device.speak(cue);
    },
    close() {
      stopWatching();
      device.quiet();
    },
  };
}

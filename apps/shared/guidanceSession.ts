import {
  ApiError,
  type GeoPoint,
  type RoadLeg,
  type PathTripClient,
  type TransitPlan,
} from '@pathtrip/api-client';
import {
  destinationStatus,
  preparePath,
  progress,
  spokenCue,
  turnText,
  usableFix,
  type Progress,
  type GuideMode,
  isTransit,
  transitStages,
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
  transportType: GuideMode;
  destination?: GeoPoint;
};
export type Snapshot = {
  lastStop?: ReturnType<typeof destinationStatus>;
  transit?: {
    plan: TransitPlan;
    stages: ReturnType<typeof transitStages>;
    index: number;
  };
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
  api: Pick<PathTripClient, 'navigate' | 'transit'>,
  device: Device,
  target: Target,
  emit: (state: Snapshot) => void,
  voice: boolean
) {
  const controller = new AbortController();
  const { signal } = controller;
  let removeWatch: (() => void) | undefined;
  let path: ReturnType<typeof preparePath> | undefined;
  let latest: Fix | undefined;
  let transit: Snapshot['transit'];
  function publish(state: Snapshot) {
    emit(transit ? { ...state, transit } : state);
  }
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
    const position = latest && {
      latitude: latest.latitude,
      longitude: latest.longitude,
    };
    publish({ failed: true, message, ...(position ? { position } : {}) });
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
      if (isTransit(transportType)) {
        const plan = await api.transit(
          tripId,
          { placeId, transportType, origin: position },
          signal
        );
        if (signal.aborted) return;
        fetching = false;
        transit = { plan, index: 0, stages: transitStages(plan) };
        setStage(0);
        return;
      }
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
  function setStage(index: number) {
    if (
      !transit ||
      signal.aborted ||
      index < 0 ||
      index > transit.stages.length
    )
      return;
    transit = { ...transit, index };
    const stage = transit.stages[index];
    const leg = stage ? stage.walk : transit.plan.walks.at(-1);
    path = leg ? preparePath(leg) : undefined;
    furthest = 0;
    announced.clear();
    cue = undefined;
    device.quiet();
    if (latest && usableFix(latest, Date.now())) update(latest);
    else weakSignal();
  }
  function transitUpdate(fix: Fix, position: GeoPoint) {
    const stage = transit!.stages[transit!.index];
    if (!path) {
      if (stage) {
        publish({ position, message: stage.text });
        announce('stage', stage.detail + '. ' + stage.text);
        return;
      }
      // Tapping '하차했어요' says nothing about proximity to the final pin.
      const lastStop = destinationStatus(fix, target.destination);
      const message = lastStop.near
        ? '목적지 부근에 도착했어요. 출입구를 확인하세요.'
        : '마지막 도보 경로가 없어요. 현재 위치와 목적지를 확인하세요.';
      publish({ position, message, lastStop });
      announce(lastStop.near ? 'near' : 'no-walk', message);
      return;
    }
    const p = progress(
      path,
      fix,
      'WALK',
      furthest,
      stage?.stop ?? target.destination
    );
    const base = { position, leg: path.leg };
    if (p.offRoute) {
      const message =
        '도보 경로와 떨어져 있어요. 출입구와 현재 위치를 확인하세요.';
      publish({ ...base, message });
      announce('off', message);
      return;
    }
    furthest = Math.max(furthest, p.offset);
    publish({ ...base, progress: p, updated: Date.now() });
    if (p.arrived && stage) announce('board', stage.detail + '. ' + stage.text);
    else {
      const spoken = spokenCue(p, 'WALK');
      announce(spoken.key, spoken.text);
    }
  }
  function update(fix: Fix) {
    const position = { latitude: fix.latitude, longitude: fix.longitude };
    if (transit) return transitUpdate(fix, position);
    // A walk can be restarted beside a pin well beyond the routable graph.
    // Never send the walker away from it to reach a snapped starting point.
    // Once a path is active its progress check still protects loops and U-turns.
    if (!path && target.transportType === 'WALK' && target.destination) {
      const lastStop = destinationStatus(fix, target.destination);
      if (lastStop.near) {
        const message =
          '현재 위치가 목적지와 가까워요. 실제 출입구를 확인하세요.';
        publish({ position, lastStop, message });
        announce('near', message);
        stopWatching();
        return;
      }
    }
    if (!path || isTransit(target.transportType)) {
      void route(position);
      return;
    }
    const p = progress(
      path,
      fix,
      target.transportType,
      furthest,
      target.destination
    );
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
      !announced.size && !p.routeEnded && p.nextMeters > 40
        ? turnText(p.current.text) + '. '
        : '';
    announce(key, start + text);
    if (p.arrived || (p.routeEnded && path.leg.endGapMeters > 30))
      stopWatching();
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
    moveStage(delta: number) {
      if (transit) setStage(transit.index + delta);
    },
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

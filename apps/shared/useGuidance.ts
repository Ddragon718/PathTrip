import { useEffect, useMemo, useRef, useState } from 'react';
import type { PathTripClient, Place } from '@pathtrip/api-client';
import { startGuidance, searching, type Device } from './guidanceSession';
import { arrival, distance, duration } from './routeDisplay';
import {
  turnArrow,
  turnText,
  currentStreet,
  type GuideMode,
  transitLink,
  isTransit,
  lineName,
} from './navigation';

export type GuidanceProps = {
  api: PathTripClient;
  tripId: number;
  mode: GuideMode;
  places: Place[];
  index: number;
  onNext: () => void;
  onClose: () => void;
};
export const guidanceNotice =
  '안내 중에만 위치를 사용하며, 시작·재탐색 시 현재 위치를 서버에 보내 경로를 계산합니다. 이동 기록은 저장하지 않아요.';
export const transitNotice =
  '정류장 정보로 찾은 후보예요. 운행 여부와 시간표는 탑승 전에 확인하세요. 승하차할 때 직접 다음 구간으로 넘겨 주세요.';
export const roadNotice =
  '실시간 교통과 신호 대기는 반영하지 않아요. 화면을 보는 동안 안내하며 현장 표지와 통행 제한을 우선하세요.';

export function useGuideSetup(props: GuidanceProps) {
  const [mode, select] = useState(props.mode);
  const [voice, setVoice] = useState(true);
  const [phase, setPhase] = useState<'choose' | 'running' | 'paused'>('choose');
  return {
    mode,
    voice,
    setVoice,
    select,
    started: phase === 'running',
    paused: phase === 'paused',
    target: props.places[props.index]!,
    start: () => setPhase('running'),
    pause: () => setPhase('paused'),
    walk: () => select('WALK'),
    choose: () => setPhase('choose'),
    next: () => {
      setPhase('choose');
      props.onNext();
    },
  };
}

export type ActiveGuidanceProps = GuidanceProps &
  Pick<
    ReturnType<typeof useGuideSetup>,
    'choose' | 'voice' | 'setVoice' | 'walk'
  >;
export function useGuidance(
  { api, tripId, mode, places, index, voice, setVoice }: ActiveGuidanceProps,
  device: Device
) {
  const target = places[index]!;
  const [state, setState] = useState(searching);
  const transit = state.transit;
  const stage = transit?.stages[transit.index];
  const points = useMemo(() => [stage?.stop ?? target], [target, stage]);
  const paths = useMemo(
    () => (state.leg && state.leg.points.length > 1 ? [state.leg.points] : []),
    [state.leg]
  );
  const [retry, setRetry] = useState(0);
  const voiceRef = useRef(voice);
  const session = useRef<ReturnType<typeof startGuidance> | null>(null);
  // AppState may suspend the UI before React runs unmount effects.
  // Stop the active GPS subscription, voice and in-flight request synchronously.
  const interrupt = useMemo(() => () => session.current?.close(), []);
  useEffect(() => {
    const current = startGuidance(
      api,
      device,
      {
        tripId,
        placeId: target.id,
        transportType: mode,
        destination: { latitude: target.latitude, longitude: target.longitude },
      },
      setState,
      voiceRef.current
    );
    session.current = current;
    return () => {
      current.close();
      session.current = null;
    };
  }, [
    api,
    device,
    tripId,
    target.id,
    target.latitude,
    target.longitude,
    mode,
    retry,
  ]);
  const p = state.progress;
  const updated = state.updated ?? 0;
  const gap = state.leg?.endGapMeters ?? 0;
  const turn = p?.turn;
  const destination = p?.routeEnded ? p.destination : state.lastStop;
  const short = destination && !destination.near;
  return {
    ...state,
    interrupt,
    points,
    paths,
    target,
    nextPlace: places[index + 1],
    stage,
    finalStep: !stage && !state.failed && !!destination?.near,
    canWalk: !stage && !!short && mode !== 'WALK',
    checkPosition: !stage && !!short && mode === 'WALK',
    toRoadEnd: gap > 30,
    moveStage: (delta: number) => session.current?.moveStage(delta),
    external:
      state.position && isTransit(mode)
        ? transitLink(state.position, target)
        : undefined,
    rides: transit?.plan.rides.map((ride, i) => ({
      line: lineName(ride),
      direction: ride.direction + ' 방면',
      stops: ride.from.name + ' → ' + ride.to.name,
      walk: transit.plan.walks[i]
        ? '도보 ' + distance(transit.plan.walks[i]!.distanceMeters)
        : i === 0
          ? '승차 지점'
          : '환승 표지 확인',
      active: Math.floor(transit.index / 2) === i,
    })),
    lastWalk: transit?.plan.walks.at(-1)?.distanceMeters,
    voice,
    toggleVoice() {
      voiceRef.current = !voiceRef.current;
      setVoice(voiceRef.current);
      session.current?.setVoice(voiceRef.current);
    },
    retry: () => setRetry((n) => n + 1),
    arrow: p?.arrived
      ? '⚑'
      : turn && turn.sign !== 4
        ? turnArrow(turn.sign)
        : '',
    ahead:
      p && !p.routeEnded
        ? p.nextMeters <= 8
          ? '잠시 후'
          : distance(p.nextMeters) + ' 앞'
        : '',
    instruction:
      state.message ??
      (p?.arrived
        ? (stage?.text ?? '목적지 부근에 도착했어요')
        : p?.routeEnded
          ? '안내 경로가 끝났어요. 실제 위치를 확인하세요.'
          : turn?.sign === 4
            ? (stage?.stop.name ?? '안내 경로 끝')
            : turn
              ? turnText(turn.text)
              : undefined),
    current: p && !p.routeEnded ? currentStreet(p) : undefined,
    shortfall:
      short && destination.meters !== null
        ? (stage ? '정류장까지' : '목적지까지') +
          ' 직선 약 ' +
          distance(destination.meters) +
          ' · 실제 통행 가능한 길을 확인하세요.'
        : gap > 30 && !p?.arrived
          ? '경로 끝에서 장소까지 직선 ' +
            distance(gap) +
            ' · 출입구를 확인하세요.'
          : undefined,
    remaining: p ? distance(p.remainingMeters) : '',
    time: p ? duration(p.remainingSeconds) : '',
    eta: p ? arrival(updated + p.remainingSeconds * 1000, updated) : '',
  };
}

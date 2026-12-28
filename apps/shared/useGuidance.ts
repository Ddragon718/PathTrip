import { useEffect, useMemo, useRef, useState } from 'react';
import type { PathTripClient, Place, RoadMode } from '@pathtrip/api-client';
import { startGuidance, searching, type Device } from './guidanceSession';
import { arrival, distance, duration } from './routeDisplay';
import { turnArrow, turnText, currentStreet } from './navigation';

export type GuidanceProps = {
  api: PathTripClient;
  tripId: number;
  mode: RoadMode;
  places: Place[];
  index: number;
  onNext: () => void;
  onClose: () => void;
};
export const guidanceNotice =
  '안내 중에만 위치를 사용하며, 시작·재탐색 시 현재 위치를 서버에 보내 경로를 계산합니다. 이동 기록은 저장하지 않아요.';
export function useGuidance(
  { api, tripId, mode, places, index }: GuidanceProps,
  device: Device
) {
  const target = places[index]!;
  const [state, setState] = useState(searching);
  const points = useMemo(() => [target], [target]);
  const paths = useMemo(
    () => (state.leg && state.leg.points.length > 1 ? [state.leg.points] : []),
    [state.leg]
  );
  const [retry, setRetry] = useState(0);
  const [voice, setVoice] = useState(true);
  const voiceRef = useRef(true);
  const session = useRef<ReturnType<typeof startGuidance> | null>(null);
  useEffect(() => {
    const current = startGuidance(
      api,
      device,
      { tripId, placeId: target.id, transportType: mode },
      setState,
      voiceRef.current
    );
    session.current = current;
    return () => {
      current.close();
      session.current = null;
    };
  }, [api, device, tripId, target.id, mode, retry]);
  const p = state.progress;
  const updated = state.updated ?? 0;
  const gap = state.leg?.endGapMeters ?? 0;
  const turn = p?.turn;
  return {
    ...state,
    points,
    paths,
    target,
    nextPlace: places[index + 1],
    voice,
    toggleVoice() {
      voiceRef.current = !voiceRef.current;
      setVoice(voiceRef.current);
      session.current?.setVoice(voiceRef.current);
    },
    retry: () => setRetry((n) => n + 1),
    arrow: p?.arrived ? '⚑' : turn ? turnArrow(turn.sign) : '',
    ahead:
      p && !p.arrived
        ? p.nextMeters <= 8
          ? '잠시 후'
          : distance(p.nextMeters) + ' 앞'
        : '',
    instruction:
      state.message ??
      (p?.arrived
        ? '목적지 부근에 도착했어요'
        : turn?.sign === 4
          ? '목적지 부근'
          : turn
            ? turnText(turn.text)
            : undefined),
    current: p && !p.arrived ? currentStreet(p) : undefined,
    shortfall:
      gap > 30
        ? '경로 끝에서 장소까지 직선 ' +
          distance(gap) +
          ' · 출입구를 확인하세요.'
        : undefined,
    remaining: p ? distance(p.remainingMeters) : '',
    time: p ? duration(p.remainingSeconds) : '',
    eta: p ? arrival(updated + p.remainingSeconds * 1000, updated) : '',
  };
}

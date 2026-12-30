import { ApiError, type PathTripClient, type Trip } from '@pathtrip/api-client';
import { useEffect, useRef, useState } from 'react';

export function deletionWarning(trip: Trip) {
  const message =
    '삭제 보관함에서 여행과 담은 장소, 동선을 함께 복원할 수 있어요.';
  return trip.destinationType === 'INTERNATIONAL'
    ? message
    : message + ' 복원 전까지 관련 채널 게시물은 숨겨져요.';
}

export function useTripManager(
  api: Pick<PathTripClient, 'deleteTrip'>,
  demo: boolean,
  onRemoved: (id: number, message: string) => void
) {
  const [managing, setManaging] = useState(false);
  const [candidate, setCandidate] = useState<Trip | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      request.current?.abort();
      request.current = null;
    },
    []
  );

  function select(trip: Trip | null) {
    if (request.current) return;
    setError('');
    setCandidate(trip);
  }

  async function confirm() {
    if (!candidate || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    const timer = setTimeout(() => controller.abort(), 12000);
    setPending(true);
    setError('');
    let message = '삭제 보관함으로 옮겼어요.';
    try {
      if (!demo) await api.deleteTrip(candidate.id, controller.signal);
    } catch (cause) {
      if (request.current !== controller) return;
      // A previous request may have succeeded while its response was lost.
      if (
        cause instanceof ApiError &&
        cause.status === 404 &&
        cause.code === 'TRIP_NOT_FOUND'
      ) {
        message = '이미 삭제된 여행을 목록에서 정리했어요.';
      } else {
        setError(
          cause instanceof ApiError && cause.status === 403
            ? '내가 만든 여행만 삭제할 수 있어요.'
            : '삭제 결과를 확인하지 못했어요. 연결을 확인한 뒤 다시 시도해 주세요.'
        );
        return;
      }
    } finally {
      clearTimeout(timer);
      if (request.current === controller) {
        request.current = null;
        setPending(false);
      }
    }
    if (!controller.signal.aborted) {
      setCandidate(null);
      setManaging(false);
      onRemoved(candidate.id, message);
    }
  }

  return { managing, setManaging, candidate, select, pending, error, confirm };
}

export type TripManager = ReturnType<typeof useTripManager>;

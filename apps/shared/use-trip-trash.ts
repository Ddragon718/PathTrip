import {
  ApiError,
  type DeletedTrip,
  type PathTripClient,
  type Trip,
} from '@pathtrip/api-client';
import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';

type TrashApi = Pick<
  PathTripClient,
  'listDeletedTrips' | 'restoreTrip' | 'getTrip'
>;
type Phase = 'closed' | 'loading' | 'failed' | 'ready';

export const restoreWarning =
  '담은 장소와 동선이 복원돼요. 이 여행으로 공개했던 채널 게시물도 다시 보여요.';

export function useTripTrash(
  api: TrashApi,
  account: number | undefined,
  demo: boolean,
  trips: Trip[],
  setTrips: Dispatch<SetStateAction<Trip[]>>
) {
  const [phase, setPhase] = useState<Phase>('closed');
  const [items, setItems] = useState<DeletedTrip[]>([]);
  const [restoring, setRestoring] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const request = useRef<AbortController | null>(null);
  const preview = useRef<DeletedTrip[]>([]);

  useEffect(() => {
    setPhase('closed');
    setItems([]);
    setRestoring(null);
    return () => {
      request.current?.abort();
      request.current = null;
      preview.current = [];
    };
  }, [account, demo]);

  function removed(id: number) {
    const trip = trips.find((t) => t.id === id);
    if (demo && trip) {
      preview.current = [
        { ...trip, deletedAt: new Date().toISOString() },
        ...preview.current.filter((t) => t.id !== id),
      ];
    }
    setTrips((current) => current.filter((t) => t.id !== id));
  }

  function close() {
    if (restoring !== null) return;
    request.current?.abort();
    request.current = null;
    setPhase('closed');
    setItems([]);
  }

  async function open() {
    if (request.current) return;
    setError('');
    setNotice('');
    if (demo) {
      setItems(preview.current);
      setPhase('ready');
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    const timer = setTimeout(() => controller.abort(), 15000);
    setPhase('loading');
    try {
      const rows = new Map<number, DeletedTrip>();
      for (let page = 1; ; page++) {
        const result = await api.listDeletedTrips(page, 100, controller.signal);
        if (request.current !== controller) return;
        if (controller.signal.aborted) throw new Error('timeout');
        for (const row of result.items) rows.set(row.id, row);
        if (page >= result.meta.totalPages || !result.items.length) break;
      }
      setItems([...rows.values()]);
      setPhase('ready');
    } catch {
      if (request.current === controller) {
        setError('삭제한 여행을 불러오지 못했어요. 연결을 확인해 주세요.');
        setPhase('failed');
      }
    } finally {
      clearTimeout(timer);
      if (request.current === controller) request.current = null;
    }
  }

  async function restore(item: DeletedTrip) {
    if (request.current || phase !== 'ready') return;
    const controller = new AbortController();
    request.current = controller;
    const timer = setTimeout(() => controller.abort(), 12000);
    setRestoring(item.id);
    setError('');
    setNotice('');
    const { deletedAt, ...trip } = item;
    try {
      let active: Trip = trip;
      if (!demo) {
        try {
          await api.restoreTrip(trip.id, controller.signal);
        } catch (cause) {
          // A retry can arrive after the first restore succeeded without a response.
          if (
            !(
              cause instanceof ApiError &&
              cause.status === 404 &&
              cause.code === 'TRIP_NOT_FOUND'
            )
          )
            throw cause;
          if (request.current !== controller) return;
          const detail = await api.getTrip(trip.id);
          active = { ...detail, placeCount: detail.places.length };
        }
      }
      if (request.current !== controller) return;
      if (controller.signal.aborted) throw new Error('timeout');
      const remaining = items.filter((t) => t.id !== trip.id);
      if (demo) preview.current = remaining;
      setItems(remaining);
      setTrips((current) => [
        ...current.filter((t) => t.id !== active.id),
        active,
      ]);
      setNotice('‘' + active.title + '’ 복원을 완료했어요.');
    } catch {
      if (request.current === controller)
        setError('복원 결과를 확인하지 못했어요. 다시 시도해 주세요.');
    } finally {
      clearTimeout(timer);
      if (request.current === controller) {
        request.current = null;
        setRestoring(null);
      }
    }
  }

  return {
    phase,
    items,
    error,
    notice,
    restoring,
    open,
    close,
    restore,
    removed,
  };
}

export type TripTrash = ReturnType<typeof useTripTrash>;

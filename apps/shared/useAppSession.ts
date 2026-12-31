import { useCallback, useEffect, useState } from 'react';
import type { PathTripClient, Trip, User } from '@pathtrip/api-client';

export const restoreTitle = '로그인을 확인할 수 없어요';
export const restoreHint =
  '저장된 로그인 정보는 그대로예요. 네트워크 연결을 확인하고 다시 시도해 주세요.';
export const offlineLogoutHint =
  '이 기기에서 로그아웃했어요. 서버에 연결되지 않아 서버의 세션 종료는 확인하지 못했어요.';

// Home must include every trip, even when the first page is full of past ones.
export async function loadHomeTrips(
  api: Pick<PathTripClient, 'listTrips'>,
  signal?: AbortSignal
): Promise<Trip[]> {
  const trips = new Map<number, Trip>();
  for (let page = 1; ; page++) {
    const { items, meta } = await api.listTrips(page, 100, signal);
    for (const trip of items) trips.set(trip.id, trip);
    if (page >= meta.totalPages || !items.length || signal?.aborted) break;
  }
  return Array.from(trips.values());
}

export function useAppSession(
  api: PathTripClient,
  preview: boolean,
  onReady: (user: User, trips: Trip[]) => void,
  onExpired: () => void
) {
  const [phase, setPhase] = useState<'checking' | 'retry' | 'ready'>(
    preview ? 'ready' : 'checking'
  );
  const [attempt, setAttempt] = useState(0);
  const [tripsFailed, setTripsFailed] = useState(false);
  const check = useCallback(() => {
    setPhase('checking');
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    if (preview && !attempt) return;
    const controller = new AbortController();
    const { signal } = controller;
    let profileLoaded = false;
    const retry = () => {
      if (signal.aborted) return;
      controller.abort();
      setTripsFailed(profileLoaded);
      setPhase('retry');
    };
    const unsubscribe = api.onSessionExpired(() => {
      controller.abort();
      setPhase('ready');
      onExpired();
    });
    const timeout = setTimeout(retry, 20000);
    async function restore() {
      try {
        const saved = await api.restoreSession();
        if (signal.aborted) return;
        if (saved) {
          const user = await api.me(signal);
          if (signal.aborted) return;
          profileLoaded = true;
          const trips = await loadHomeTrips(api, signal);
          if (signal.aborted) return;
          onReady(user, trips);
        }
        setPhase('ready');
      } catch {
        // Only the session manager can confirm expiry. Connectivity problems are retryable.
        retry();
      } finally {
        clearTimeout(timeout);
      }
    }
    void restore();
    return () => {
      unsubscribe();
      clearTimeout(timeout);
      controller.abort();
    };
  }, [api, preview, attempt, onReady, onExpired]);

  const resume = useCallback(() => {
    if (phase === 'retry') check();
    else if (phase === 'ready')
      void api.resumeSession().catch(() => {
        /* Keep the current view when offline. */
      });
  }, [phase, check, preview, api]);
  function logout() {
    setPhase('ready');
    return api.logout();
  }
  return { phase, check, resume, logout, tripsFailed };
}

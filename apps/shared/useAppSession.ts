import { useCallback, useEffect, useRef, useState } from 'react';
import type { PathTripClient, Trip, User } from '@pathtrip/api-client';

export const restoreTitle = '로그인을 확인할 수 없어요';
export const restoreHint =
  '저장된 로그인 정보는 그대로예요. 네트워크 연결을 확인하고 다시 시도해 주세요.';
export const offlineLogoutHint =
  '이 기기에서 로그아웃했어요. 서버에 연결되지 않아 서버의 세션 종료는 확인하지 못했어요.';

// Home must include every trip, even when the first page is full of past ones.
export async function loadHomeTrips(
  api: Pick<PathTripClient, 'listTrips'>,
  signal?: AbortSignal,
  trips = new Map<number, Trip>()
): Promise<Trip[]> {
  for (let page = 1; ; page++) {
    const { items, meta } = await api.listTrips(page, 100, signal);
    if (signal?.aborted) break;
    for (const trip of items) trips.set(trip.id, trip);
    if (page >= meta.totalPages || !items.length) break;
  }
  return Array.from(trips.values());
}

export function useAppSession(
  api: PathTripClient,
  preview: boolean,
  onReady: (user: User, trips: Trip[], partial: boolean) => void,
  onExpired: () => void
) {
  const [phase, setPhase] = useState<'checking' | 'retry' | 'ready'>(
    preview ? 'ready' : 'checking'
  );
  const [attempt, setAttempt] = useState(0);
  const [tripsFailed, setTripsFailed] = useState(false);
  const [partial, setPartial] = useState(false);
  const partialOwner = useRef<User | null>(null);
  const current = useRef<AbortController | null>(null);
  const check = useCallback(() => {
    current.current?.abort();
    setPhase('checking');
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    if (preview && !attempt) return;
    const controller = new AbortController();
    current.current = controller;
    const { signal } = controller;
    const pages = new Map<number, Trip>();
    let profile: User | null = null;
    const expire = () => {
      if (current.current !== controller) return;
      current.current = null;
      controller.abort();
      partialOwner.current = null;
      setPartial(false);
      setPhase('ready');
      onExpired();
    };
    const retry = () => {
      if (signal.aborted) return;
      controller.abort();
      // A retry must not replay a stale prefix over an edited or deleted trip.
      // Wait for a complete fresh list before replacing an existing partial one.
      if (
        partialOwner.current &&
        (!profile || profile.id === partialOwner.current.id)
      ) {
        setPhase('ready');
        return;
      }
      if (profile && pages.size) {
        partialOwner.current = profile;
        setPartial(true);
        onReady(profile, Array.from(pages.values()), true);
        setPhase('ready');
        return;
      }
      setTripsFailed(!!profile);
      setPhase('retry');
    };
    const unsubscribe = api.onSessionExpired(expire);
    const timeout = setTimeout(retry, 20000);
    async function restore() {
      try {
        const saved = await api.restoreSession();
        if (signal.aborted) return;
        if (saved) {
          profile = await api.me(signal);
          if (signal.aborted) return;
          const trips = await loadHomeTrips(api, signal, pages);
          if (signal.aborted) return;
          onReady(profile, trips, false);
        } else if (partialOwner.current) {
          expire();
          return;
        }
        partialOwner.current = null;
        setPartial(false);
        setPhase('ready');
      } catch (error) {
        if ((error as { status?: number } | null)?.status === 401) expire();
        else retry();
      } finally {
        clearTimeout(timeout);
      }
    }
    void restore();
    return () => {
      unsubscribe();
      if (current.current === controller) current.current = null;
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
    current.current?.abort();
    current.current = null;
    partialOwner.current = null;
    setPartial(false);
    setPhase('ready');
    return api.logout();
  }
  return {
    phase,
    check,
    resume,
    logout,
    tripsFailed,
    partial,
    retryPartial: check,
  };
}

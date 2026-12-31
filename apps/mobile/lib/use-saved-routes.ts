import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ApiError,
  type PathTripClient,
  type Place,
  type RouteRecommendation,
  type SavedRoute,
} from '@pathtrip/api-client';
import { orderedStops } from '../../shared/itinerary';

type Scope = { api: PathTripClient; tripId: number; enabled: boolean };
type Session = {
  scope: Scope;
  routes: SavedRoute[];
  read: number;
  writes: Set<number>;
};
type View = Pick<Session, 'scope' | 'routes'> & {
  loading: boolean;
  error: string;
};

export function useSavedRoutes(
  api: PathTripClient,
  tripId: number,
  enabled: boolean,
  onRoutesChange?: (routes: SavedRoute[]) => void
) {
  const scope = useMemo(
    () => ({ api, tripId, enabled }),
    [api, tripId, enabled]
  );
  const active = useRef<Session | null>(null);
  const notify = useRef(onRoutesChange);
  const [view, setView] = useState<View | null>(null);
  useEffect(() => {
    notify.current = onRoutesChange;
  }, [onRoutesChange]);

  const publish = useCallback((session: Session, routes: SavedRoute[]) => {
    if (active.current !== session) return;
    // A read started before a successful edit must not undo it in the cache.
    session.read++;
    session.routes = routes;
    setView({ scope: session.scope, routes, loading: false, error: '' });
    notify.current?.(routes);
  }, []);

  const refresh = useCallback(async () => {
    const session = active.current;
    if (!session || session.scope !== scope) return;
    const token = ++session.read;
    setView({ scope, routes: session.routes, loading: true, error: '' });
    let routes: SavedRoute[];
    try {
      routes = await scope.api.listRoutes(scope.tripId);
    } catch (err) {
      if (active.current === session && token === session.read) {
        setView({
          scope,
          routes: session.routes,
          loading: false,
          error:
            err instanceof ApiError
              ? err.message
              : '저장한 동선을 불러오지 못했어요. 연결을 확인한 뒤 다시 시도해 주세요.',
        });
      }
      return;
    }
    if (token === session.read) publish(session, routes);
  }, [scope, publish]);

  useEffect(() => {
    if (!scope.enabled) return;
    active.current = { scope, routes: [], read: 0, writes: new Set() };
    void refresh();
    return () => {
      active.current = null;
    };
  }, [scope, refresh]);

  const change = useCallback(
    async (id: number, name?: string) => {
      const session = active.current;
      if (
        !session ||
        session.scope !== scope ||
        !session.routes.some((r) => r.id === id)
      )
        throw new ApiError(
          '저장한 동선을 다시 불러와 주세요.',
          404,
          'NOT_FOUND'
        );
      if (session.writes.has(id))
        throw new ApiError('이 동선의 변경을 처리하고 있어요.', 409);
      session.writes.add(id);
      try {
        if (name === undefined) {
          await scope.api.deleteRoute(scope.tripId, id);
          publish(
            session,
            session.routes.filter((route) => route.id !== id)
          );
        } else {
          await scope.api.renameRoute(scope.tripId, id, name);
          publish(
            session,
            session.routes.map((route) =>
              route.id === id ? { ...route, name } : route
            )
          );
        }
      } finally {
        session.writes.delete(id);
      }
    },
    [scope, publish]
  );

  const rename = useCallback(
    (route: SavedRoute, name: string) => change(route.id, name.trim()),
    [change]
  );
  const remove = useCallback((route: SavedRoute) => change(route.id), [change]);
  // Never show the previous trip while the new effect is waiting to run.
  const current = view?.scope === scope ? view : null;
  return {
    routes: current?.routes ?? [],
    loading: current?.loading ?? enabled,
    error: current?.error ?? '',
    refresh,
    rename,
    remove,
  };
}

export async function reopenRoute(
  api: PathTripClient,
  tripId: number,
  saved: SavedRoute,
  places: Place[]
): Promise<{ route: RouteRecommendation; message: string }> {
  const stops = orderedStops(saved, places);
  const rows = saved.places.slice().sort((a, b) => a.visitOrder - b.visitOrder);
  const placeIds = stops.map((p) => p.id);
  if (
    stops.length < 2 ||
    new Set(placeIds).size !== rows.length ||
    rows.some((p, i) => p.visitOrder !== i + 1)
  )
    throw new ApiError(
      '삭제되었거나 위치를 확인할 수 없는 장소가 있어요. 여행을 다시 열어 확인해 주세요.',
      404,
      'PLACE_NOT_FOUND'
    );

  // Older records can contain null arrival times despite the current client type.
  // Anchor estimates to a saved visit when one exists, even if it isn't the first.
  const elapsed = rows.map((row, i) =>
    i === 0
      ? 0
      : (stops[i - 1]!.stayTimeMinutes ?? 0) * 60000 +
        (row.moveTimeFromPreviousSeconds ??
          (row.moveTimeFromPreviousMinutes ?? 0) * 60) *
          1000
  );
  const valid = (time: string) => !!time && Number.isFinite(Date.parse(time));
  const anchor = rows.findIndex((row) => valid(row.estimatedArrivalTime));
  let time =
    anchor < 0
      ? Date.now()
      : Date.parse(rows[anchor]!.estimatedArrivalTime) -
        elapsed.slice(0, anchor + 1).reduce((total, value) => total + value, 0);
  const notes: string[] = [];
  if (anchor < 0)
    notes.push('저장된 도착 시각이 없어 지금 출발하는 예시로 표시해요.');
  else if (rows.some((row) => !valid(row.estimatedArrivalTime)))
    notes.push('비어 있는 시각만 이동·체류 시간으로 추정했어요.');

  const recommendedPlaces = rows.map((row, i) => {
    time = valid(row.estimatedArrivalTime)
      ? Date.parse(row.estimatedArrivalTime)
      : time + elapsed[i]!;
    return {
      ...row,
      name: stops[i]!.name,
      estimatedArrivalTime: valid(row.estimatedArrivalTime)
        ? row.estimatedArrivalTime
        : new Date(time).toISOString(),
      moveTimeFromPreviousMinutes:
        row.moveTimeFromPreviousMinutes ??
        Math.ceil((row.moveTimeFromPreviousSeconds ?? 0) / 60),
      distanceFromPreviousMeters: row.distanceFromPreviousMeters ?? 0,
    };
  });
  const route: RouteRecommendation = {
    recommendedPlaces,
    totalDistanceMeters: saved.totalDistanceMeters,
    totalMoveTimeMinutes: saved.totalMoveTimeMinutes,
    ...(saved.transportType ? { transportType: saved.transportType } : {}),
    ...(saved.totalMoveTimeSeconds != null
      ? { totalMoveTimeSeconds: saved.totalMoveTimeSeconds }
      : {}),
  };
  if (saved.transportType) {
    try {
      const fresh = await api.recommendRoute(tripId, {
        placeIds,
        startTime: recommendedPlaces[0]!.estimatedArrivalTime,
        transportType: saved.transportType,
        optimizationType: 'MANUAL',
      });
      // Geometry is not saved. Never attach legs from a changed or optimized order.
      if (
        fresh.legs?.length === stops.length - 1 &&
        fresh.recommendedPlaces.length === stops.length &&
        fresh.recommendedPlaces.every((p, i) => p.placeId === placeIds[i])
      ) {
        route.legs = fresh.legs;
      }
    } catch (error) {
      // A deleted stop, missing trip or revoked access is not an offline preview.
      if (
        error instanceof ApiError &&
        error.status >= 400 &&
        error.status < 500 &&
        error.code !== 'ROUTE_NOT_FOUND' &&
        error.status !== 422
      )
        throw error;
    }
    notes.push(
      route.legs
        ? '경로는 현재 도로 기준이며 거리와 이동 시간은 저장 당시 기준이에요.'
        : '도로 경로를 불러오지 못해 저장한 방문 순서만 지도에 표시해요.'
    );
  }
  return { route, message: notes.join(' ') };
}

import {
  haversineDistanceMeters,
  initialSort,
  priorityMultiplier,
  preferenceCategory,
  type RoutablePlace,
  type OptimizationType,
} from '../../constants/route-policy.js';
import {
  estimate,
  leg,
  noPath,
  roadRequest,
  type RoadMode,
  type RoadRequest,
  type RoadLeg,
} from './road.client.js';

async function pool<T, R>(
  items: T[],
  task: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  let next = 0;
  const results: R[] = [];
  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await task(items[i]!, i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, items.length) }, worker));
  return results;
}

// Directed open path with a fixed starting stop. Turn restrictions make A→B and B→A different.
function bestOrder(costs: number[][]) {
  const n = costs.length;
  const memo = new Map<number, { cost: number; next: number }>();
  function visit(at: number, pending: number): { cost: number; next: number } {
    if (!pending) return { cost: 0, next: -1 };
    const key = pending * n + at;
    const cached = memo.get(key);
    if (cached) return cached;
    let best = { cost: Infinity, next: -1 };
    for (let j = 1; j < n; j++) {
      if (!(pending & (1 << j))) continue;
      const cost = costs[at]![j]! + visit(j, pending ^ (1 << j)).cost;
      if (cost < best.cost) best = { cost, next: j };
    }
    memo.set(key, best);
    return best;
  }
  let mask = (1 << n) - 2,
    at = 0;
  const order = [at];
  while (mask) {
    at = visit(at, mask).next;
    if (at < 0) throw noPath();
    order.push(at);
    mask ^= 1 << at;
  }
  return order;
}

async function orderStops(
  places: RoutablePlace[],
  kind: OptimizationType,
  request: RoadRequest
) {
  const weight = (p: RoutablePlace) =>
    priorityMultiplier[p.priority] *
    (p.category === preferenceCategory[kind] ? 0.7 : 1);
  async function score(from: RoutablePlace, to: RoutablePlace) {
    const result = await estimate(request, from, to);
    return result
      ? (kind === 'DISTANCE' ? result.distanceMeters : result.durationSeconds) *
          weight(to)
      : Infinity;
  }
  if (places.length <= 2) return places;
  if (places.length <= 10) {
    const costs = places.map(() => Array<number>(places.length).fill(Infinity));
    const pairs = places.flatMap((from, i) =>
      places.flatMap((to, j) => (i === j || !j ? [] : [{ from, to, i, j }]))
    );
    await pool(pairs, async ({ from, to, i, j }) => {
      costs[i]![j] = await score(from, to);
    });
    return bestOrder(costs).map((i) => places[i]!);
  }
  // For longer itineraries shortlist nearby stops, then compare actual road costs.
  const [start, ...remaining] = places;
  const ordered = [start!];
  while (remaining.length) {
    const here = ordered.at(-1)!;
    remaining.sort(
      (a, b) =>
        haversineDistanceMeters(here, a) * weight(a) -
        haversineDistanceMeters(here, b) * weight(b)
    );
    let best = -1;
    for (let i = 0; i < remaining.length && best < 0; i += 4) {
      const group = remaining.slice(i, i + 4);
      const costs = await pool(group, (p) => score(here, p));
      const value = Math.min(...costs);
      if (Number.isFinite(value)) best = i + costs.indexOf(value);
    }
    if (best < 0) throw noPath();
    ordered.push(remaining.splice(best, 1)[0]!);
  }
  return ordered;
}

export async function planRoadTrip(
  places: RoutablePlace[],
  start: Date,
  mode: RoadMode,
  kind: OptimizationType,
  request: RoadRequest = roadRequest(mode, AbortSignal.timeout(15000)),
  fixedOriginId?: number
) {
  const order =
    kind === 'MANUAL'
      ? places
      : await orderStops(
          initialSort(places, kind, fixedOriginId),
          kind,
          request
        );
  const legs: RoadLeg[] = await pool(order.slice(1), (place, i) =>
    leg(request, order[i]!, place)
  );
  let totalDistanceMeters = 0,
    totalMoveTimeSeconds = 0,
    arrival = start.getTime();
  const recommendedPlaces = order.map((p, i) => {
    const section = legs[i - 1];
    const seconds = section?.durationSeconds ?? 0;
    const distance = section?.distanceMeters ?? 0;
    totalDistanceMeters += distance;
    totalMoveTimeSeconds += seconds;
    arrival += seconds * 1000 + (order[i - 1]?.stayTimeMinutes ?? 0) * 60000;
    return {
      placeId: p.id,
      name: p.name,
      visitOrder: i + 1,
      estimatedArrivalTime: new Date(arrival).toISOString(),
      moveTimeFromPreviousMinutes: Math.ceil(seconds / 60),
      moveTimeFromPreviousSeconds: seconds,
      distanceFromPreviousMeters: distance,
    };
  });
  return {
    transportType: mode,
    legs,
    recommendedPlaces,
    totalMoveTimeSeconds,
    totalMoveTimeMinutes: Math.ceil(totalMoveTimeSeconds / 60),
    totalDistanceMeters,
  };
}

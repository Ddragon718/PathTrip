import { readFile } from 'node:fs/promises';
import { haversineDistanceMeters as meters } from '../../constants/route-policy.js';
import { ERROR_CODE } from '../../constants/error-code.js';
import { AppError } from '../../utils/AppError.js';
import {
  leg,
  roadRequest,
  type Position,
  type RoadLeg,
} from './road.client.js';
import type { TransitInput } from './route.validator.js';

type Stop = Position & { name: string; board: boolean; exit: boolean };
export type Line = {
  mode: 'BUS' | 'SUBWAY';
  line: string;
  direction: string;
  stops: Stop[];
};
type Ride = Omit<Line, 'stops'> & { from: Stop; to: Stop };
type Candidate = { at: Position; cost: number; mask: number; rides: Ride[] };
const bit = { BUS: 1, SUBWAY: 2, MIXED: 3 };
const missing = () =>
  new AppError(
    422,
    ERROR_CODE.ROUTE_NOT_FOUND,
    '선택한 조합으로 연결되는 정류장을 찾지 못했어요. 다른 수단을 선택하거나 카카오맵에서 확인해 주세요.'
  );

// Round-based search. Costs rank stop sequences only, they are never shown as scheduled times.
export function transitIndex(lines: Line[]) {
  type Entry = { line: Line; index: number };
  const grid = new Map<string, Entry[]>();
  const cell = (n: number) => Math.floor(n * 200);
  for (const line of lines) {
    line.stops.forEach((stop, index) => {
      if (!stop.board || index === line.stops.length - 1) return;
      const id = cell(stop.latitude) + ',' + cell(stop.longitude);
      const entries = grid.get(id) ?? [];
      entries.push({ line, index });
      grid.set(id, entries);
    });
  }
  return (
    from: Position,
    to: Position,
    mode: TransitInput['transportType']
  ) => {
    const wanted = bit[mode];
    let frontier: Candidate[] = [{ at: from, cost: 0, mask: 0, rides: [] }];
    const result: Candidate[] = [];
    for (let round = 0; round < 3 && frontier.length; round++) {
      const radius = round ? 350 : 1300;
      const cells = Math.ceil(radius / 400);
      const boardings = new Map<Line, Map<number, Map<number, Candidate>>>();
      for (const c of frontier) {
        const x = cell(c.at.latitude),
          y = cell(c.at.longitude);
        for (let i = x - cells; i <= x + cells; i++)
          for (let j = y - cells; j <= y + cells; j++) {
            const entries = grid.get(i + ',' + j);
            if (!entries) continue;
            for (const { line, index } of entries) {
              if (!(wanted & bit[line.mode])) continue;
              const last = c.rides.at(-1);
              if (last && last.line === line.line && last.mode === line.mode)
                continue;
              const stop = line.stops[index]!;
              const walk = meters(c.at, stop);
              if (walk > radius) continue;
              const mask = c.mask | bit[line.mode];
              const byMode =
                boardings.get(line) ??
                new Map<number, Map<number, Candidate>>();
              const options = byMode.get(mask) ?? new Map<number, Candidate>();
              const cost = c.cost + walk * 5 + 1200;
              if (cost >= (options.get(index)?.cost ?? Infinity)) continue;
              options.set(index, { at: stop, rides: c.rides, mask, cost });
              byMode.set(mask, options);
              boardings.set(line, byMode);
            }
          }
      }
      const next = new Map<string, Candidate>();
      for (const [route, byMode] of boardings)
        for (const [mask, options] of byMode) {
          const { stops, mode, line, direction } = route;
          let best: Candidate | undefined, board: Stop | undefined;
          for (let i = 0; i < stops.length; i++) {
            const stop = stops[i]!;
            if (best && board) {
              const delta = meters(stops[i - 1]!, stop);
              best = {
                ...best,
                cost: best.cost + delta * (mode === 'BUS' ? 1.5 : 1) + 100,
              };
              if (stop.exit && meters(board, stop) > 100) {
                const ride = { mode, line, direction, from: board, to: stop };
                const candidate = {
                  at: stop,
                  mask,
                  cost: best.cost,
                  rides: [...best.rides, ride],
                };
                const finish = meters(stop, to);
                if (mask === wanted && finish <= 1300)
                  result.push({
                    ...candidate,
                    cost: candidate.cost + finish * 5,
                  });
                const id = [stop.latitude, stop.longitude, mask].join('/');
                if (candidate.cost < (next.get(id)?.cost ?? Infinity))
                  next.set(id, candidate);
              }
            }
            const option = options.get(i);
            if (option && option.cost < (best?.cost ?? Infinity)) {
              best = option;
              board = stop;
            }
          }
        }
      frontier = [...next.values()];
    }
    return result.sort((a, b) => a.cost - b.cost).map((c) => c.rides);
  };
}
let network: Promise<ReturnType<typeof transitIndex>> | undefined;
function loadNetwork() {
  network ??= readFile('temp/routing/transit.json', 'utf8')
    .then((data) => transitIndex(JSON.parse(data) as Line[]))
    .catch(() => {
      network = undefined;
      throw new AppError(
        503,
        ERROR_CODE.ROUTING_UNAVAILABLE,
        '대중교통 노선 준비 중이에요. 카카오맵에서 길을 확인해 주세요.'
      );
    });
  return network;
}

export async function transitPlan(input: TransitInput, target: Position) {
  const search = await loadNetwork();
  const paths = search(input.origin, target, input.transportType);
  const signal = AbortSignal.timeout(6500);
  const walk = roadRequest('WALK', signal);
  const cache = new Map<string, Promise<RoadLeg>>();
  for (const rides of paths.slice(0, 6)) {
    try {
      const walks = await Promise.all(
        [...rides.map((r) => r.from), target].map(async (end, i) => {
          const start = i === 0 ? input.origin : rides[i - 1]!.to;
          // Changing buses at the same platform requires no routing request.
          if (meters(start, end) < 1) return null;
          // Pedestrian streets do not model the passageways between platforms.
          const previous = rides[i - 1],
            next = rides[i];
          if (
            previous?.mode === 'SUBWAY' &&
            next?.mode === 'SUBWAY' &&
            previous.to.name === next.from.name &&
            meters(start, end) <= 200
          )
            return null;
          const key = [
            start.latitude,
            start.longitude,
            end.latitude,
            end.longitude,
          ].join('/');
          const promise = cache.get(key) ?? leg(walk, start, end);
          cache.set(key, promise);
          const path = await promise;
          if (
            path.startGapMeters > (i === 0 ? 100 : 160) ||
            path.endGapMeters > 160 ||
            path.distanceMeters > (i === 0 || i === rides.length ? 2200 : 800)
          )
            throw missing();
          return path;
        })
      );
      return { rides, walks };
    } catch (e) {
      if (!(e instanceof AppError) || e.code !== ERROR_CODE.ROUTE_NOT_FOUND)
        throw e;
    }
  }
  throw missing();
}

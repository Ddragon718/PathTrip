import { z } from 'zod';
import { env } from '../../config/env.js';
import { ERROR_CODE } from '../../constants/error-code.js';
import { haversineDistanceMeters } from '../../constants/route-policy.js';
import { AppError } from '../../utils/AppError.js';

const profiles = { CAR: 'car', WALK: 'foot', BICYCLE: 'bike' } as const;
export type RoadMode = keyof typeof profiles;
export type Position = { latitude: number; longitude: number };
export interface Cost {
  distanceMeters: number;
  durationSeconds: number;
}
export interface RoadLeg extends Cost {
  points: [number, number][];
  steps: {
    text: string;
    sign: number;
    index: number;
    distanceMeters: number;
    durationSeconds: number;
  }[];
  startGapMeters: number;
  endGapMeters: number;
}

const metric = z.number().finite().nonnegative();
const costSchema = z.object({ distance: metric, time: metric });
const point = z.tuple([
  z.number().min(-180).max(180),
  z.number().min(-90).max(90),
]);
const index = z.number().int().nonnegative();
const detailSchema = costSchema.extend({
  points: z.object({ coordinates: z.array(point).min(1) }),
  instructions: z
    .array(
      costSchema.extend({
        text: z.string(),
        sign: z.number().int(),
        interval: z.tuple([index, index]),
      })
    )
    .min(1),
});
const coordinates = ({ longitude, latitude }: Position) => [
  longitude,
  latitude,
];
const position = ([longitude, latitude]: [number, number]): Position => ({
  latitude,
  longitude,
});
const cost = (path: z.infer<typeof costSchema>): Cost => ({
  durationSeconds: Math.round(path.time / 1000),
  distanceMeters: Math.round(path.distance),
});
export const unavailable = () =>
  new AppError(
    503,
    ERROR_CODE.ROUTING_UNAVAILABLE,
    '길찾기 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.'
  );
export const noPath = () =>
  new AppError(
    422,
    ERROR_CODE.ROUTE_NOT_FOUND,
    '선택한 이동 수단으로 연결되는 길을 찾지 못했어요. 섬이나 출입구 위치를 확인하거나 이동 수단을 변경해 주세요.'
  );

export function parseLeg(
  input: unknown,
  from: Position,
  to: Position
): RoadLeg {
  const parsed = detailSchema.safeParse(input);
  if (!parsed.success) throw unavailable();
  const path = parsed.data;
  const points = path.points.coordinates;
  let cursor = 0;
  const steps = path.instructions.map((i) => {
    const [start, end] = i.interval;
    if (start !== cursor || end < start || end >= points.length)
      throw unavailable();
    cursor = end;
    return { ...cost(i), index: start, text: i.text, sign: i.sign };
  });
  if (cursor !== points.length - 1 || steps.at(-1)?.sign !== 4)
    throw unavailable();
  const startGapMeters = Math.round(
    haversineDistanceMeters(from, position(points[0]!))
  );
  const endGapMeters = Math.round(
    haversineDistanceMeters(to, position(points.at(-1)!))
  );
  if (Math.max(startGapMeters, endGapMeters) > 800) throw noPath();
  return { ...cost(path), points, steps, startGapMeters, endGapMeters };
}

export type RoadRequest = (
  from: Position,
  to: Position,
  detail: boolean
) => Promise<unknown>;
export function roadRequest(mode: RoadMode, signal: AbortSignal): RoadRequest {
  return async (from, to, detail) => {
    try {
      const response = await fetch(
        'http://127.0.0.1:' + env.ROUTING_PORT + '/route',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          redirect: 'error',
          signal: AbortSignal.any([signal, AbortSignal.timeout(5500)]),
          body: JSON.stringify({
            profile: profiles[mode],
            points: [coordinates(from), coordinates(to)],
            locale: 'ko',
            instructions: detail,
            calc_points: detail,
            points_encoded: false,
            way_point_max_distance: 0.5,
            elevation: false,
          }),
        }
      );
      if (!response.ok) {
        await response.body?.cancel();
        if (response.status === 400 || response.status === 404) return null;
        throw unavailable();
      }
      const data = (await response.json()) as { paths?: unknown[] };
      return data.paths?.[0];
    } catch {
      throw unavailable();
    }
  };
}
export async function leg(request: RoadRequest, from: Position, to: Position) {
  const data = await request(from, to, true);
  if (data === null) throw noPath();
  return parseLeg(data, from, to);
}
export async function estimate(
  request: RoadRequest,
  from: Position,
  to: Position
): Promise<Cost | null> {
  const data = await request(from, to, false);
  if (data === null) return null;
  const result = costSchema.safeParse(data);
  if (!result.success) throw unavailable();
  return cost(result.data);
}

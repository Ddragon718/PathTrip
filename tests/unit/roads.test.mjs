import { strict as assert } from 'node:assert';
import test from 'node:test';
import { planRoadTrip } from '../../dist/modules/routes/road.plan.js';
import { parseLeg, leg } from '../../dist/modules/routes/road.client.js';
import {
  navigationSchema,
  saveRouteSchema,
} from '../../dist/modules/routes/route.validator.js';
const stops = [1, 2, 3].map((id) => ({
  id,
  latitude: 37.3,
  longitude: 126.5 + id / 100,
  priority: 'MEDIUM',
  stayTimeMinutes: 5,
  name: '장소' + id,
  category: 'CAFE',
}));
const start = new Date('2026-12-01T01:00:00Z');
const path = (a, b) => {
  const seconds = a.id === 1 && b.id === 2 ? 210 : 61.25;
  const distance = Math.round(Math.abs(a.id - b.id) * 900);
  return {
    distance,
    time: seconds * 1000,
    points: {
      coordinates: [
        [a.longitude, a.latitude],
        [126.518, 37.304],
        [b.longitude, b.latitude],
      ],
    },
    instructions: [
      { text: '출발', sign: 0, distance: 300, time: 10000, interval: [0, 1] },
      {
        text: '우회전',
        sign: 2,
        distance: distance - 300,
        time: seconds * 1000 - 10000,
        interval: [1, 2],
      },
      { text: '도착', sign: 4, distance: 0, time: 0, interval: [2, 2] },
    ],
  };
};

test('도로별 시간과 거리로 순서를 따로 계산하고 체류 시간과 초 단위 이동을 더한다', async () => {
  const fast = await planRoadTrip(stops, start, 'CAR', 'TIME', path);
  const near = await planRoadTrip(stops, start, 'WALK', 'DISTANCE', path);
  assert.deepEqual(
    fast.recommendedPlaces.map((p) => p.placeId),
    [1, 3, 2]
  );
  assert.deepEqual(
    near.recommendedPlaces.map((p) => p.placeId),
    [1, 2, 3]
  );
  assert.equal(fast.totalMoveTimeSeconds, 122);
  assert.equal(fast.totalDistanceMeters, 2700);
  assert.equal(
    fast.recommendedPlaces[2].estimatedArrivalTime,
    '2026-12-01T01:12:02.000Z'
  );
  assert.equal(fast.legs[0].steps[1].text, '우회전');
  assert.deepEqual(fast.legs[1].points[1], [126.518, 37.304]);
  const input = {
    ...fast,
    places: fast.recommendedPlaces.map(({ name, ...place }) => place),
    optimizationType: 'TIME',
  };
  delete input.legs;
  delete input.recommendedPlaces;
  assert.equal(saveRouteSchema.safeParse(input).success, true);
  assert.equal(
    saveRouteSchema.safeParse({ ...input, totalMoveTimeSeconds: 200 }).success,
    false
  );
});

test('도로가 끊겼거나 손상된 응답은 가짜 직선으로 잇지 않는다', async () => {
  await assert.rejects(
    planRoadTrip(stops, start, 'WALK', 'TIME', async () => null),
    { statusCode: 422 }
  );
  await assert.rejects(
    leg(async () => null, stops[0], stops[1]),
    { statusCode: 422 }
  );
  const p = path(stops[0], stops[1]);
  p.instructions[1].interval = [1, 10];
  assert.throws(() => parseLeg(p, stops[0], stops[1]), { statusCode: 503 });
  assert.throws(
    () =>
      parseLeg(path(stops[0], stops[1]), stops[0], {
        ...stops[1],
        longitude: 129,
      }),
    { statusCode: 422 }
  );
});

test('현재 위치는 유효한 좌표와 이동 수단, 목적지만 허용한다', () => {
  const a = {
    origin: { latitude: 37.4, longitude: 126.7 },
    placeId: 2,
    transportType: 'WALK',
  };
  assert.ok(navigationSchema.safeParse(a).success);
  for (const input of [
    { ...a, transportType: 'PUBLIC_TRANSIT' },
    { ...a, origin: { ...a.origin, latitude: 999 } },
    { ...a, userId: 1 },
  ])
    assert.equal(navigationSchema.safeParse(input).success, false);
});

test('담은 순서대로 계산하면 우선순위나 최단 경로가 방문 순서를 바꾸지 않는다', async () => {
  const ordered = [stops[2], stops[0], { ...stops[1], priority: 'HIGH' }];
  const route = await planRoadTrip(ordered, start, 'CAR', 'MANUAL', path);
  assert.deepEqual(
    route.recommendedPlaces.map((p) => p.placeId),
    [3, 1, 2]
  );
  assert.equal(route.totalMoveTimeSeconds, 271);
  assert.equal(route.legs.length, 2);
  const { legs, recommendedPlaces, ...totals } = route;
  assert.ok(
    saveRouteSchema.safeParse({
      ...totals,
      optimizationType: 'MANUAL',
      places: recommendedPlaces.map(({ name, ...p }) => p),
    }).success
  );
});

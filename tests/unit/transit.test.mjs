import test from 'node:test';
import assert from 'node:assert/strict';
import { transitIndex } from '../../dist/modules/routes/transit.js';
import { transitSchema } from '../../dist/modules/routes/route.validator.js';
const stop = (name, longitude) => ({
  name,
  latitude: 37,
  longitude,
  board: true,
  exit: true,
});
const a = stop('출발', 126.1),
  b = stop('환승', 126.14),
  c = stop('하차', 126.18);
const bus = { mode: 'BUS', line: '20', direction: b.name, stops: [a, b] };
const train = {
  mode: 'SUBWAY',
  line: '2호선',
  direction: c.name,
  stops: [b, c],
};
const search = transitIndex([bus, train]);
test('이동 수단을 섞지 않고 혼합에서만 같은 승강장 버스와 전철을 연결한다', () => {
  assert.equal(search(a, b, 'BUS')[0][0].line, '20');
  assert.equal(search(b, c, 'SUBWAY')[0][0].line, '2호선');
  for (const mode of ['BUS', 'SUBWAY'])
    assert.deepEqual(search(a, c, mode), []);
  assert.deepEqual(
    search(a, c, 'MIXED')[0].map((r) => r.mode),
    ['BUS', 'SUBWAY']
  );
  assert.deepEqual(search(a, b, 'MIXED'), []);
  assert.deepEqual(search(c, a, 'MIXED'), []);
});
test('멀리 떨어진 환승과 하차 전용 정류장 승차, 승차 전용 정류장 하차를 막는다', () => {
  for (const stops of [
    [{ ...b, longitude: 126.15 }, c],
    [{ ...b, board: false }, c],
    [b, { ...c, exit: false }],
  ]) {
    assert.deepEqual(
      transitIndex([bus, { ...train, stops }])(a, c, 'MIXED'),
      []
    );
  }
});
test('혼합 모드는 전철을 먼저 타도 되며 없는 노선이나 잘못된 위치를 허용하지 않는다', () => {
  const choices = transitIndex([
    { ...train, stops: [a, b] },
    { ...bus, stops: [b, c] },
  ]);
  assert.deepEqual(
    choices(a, c, 'MIXED')[0].map((r) => r.mode),
    ['SUBWAY', 'BUS']
  );
  const body = {
    origin: { latitude: 37, longitude: 126 },
    placeId: 1,
    transportType: 'MIXED',
  };
  assert.ok(transitSchema.safeParse(body).success);
  assert.equal(
    transitSchema.safeParse({ ...body, transportType: 'CAR' }).success,
    false
  );
  assert.equal(
    transitSchema.safeParse({
      ...body,
      origin: { latitude: 91, longitude: 126 },
    }).success,
    false
  );
  assert.equal(transitSchema.safeParse({ ...body, stop: c }).success, false);
});

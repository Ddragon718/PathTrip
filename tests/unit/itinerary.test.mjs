import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const context = { exports: {} };
vm.runInNewContext(
  ts.transpileModule(readFileSync('apps/shared/itinerary.ts', 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText,
  context
);
const {
  dayStart,
  parseTime,
  applySchedule,
  resizeTrip,
  reorderDay,
  timedRoute,
  orderedStops,
} = context.exports;
const a = { id: 1, visitDay: 1, stayTimeMinutes: 50 },
  b = { id: 2, visitDay: 2, stayTimeMinutes: 15, reservationMinute: 600 },
  c = { id: 3, visitDay: 1, stayTimeMinutes: 10 };
const trip = {
  startDate: '2028-02-28',
  endDate: '2028-03-01',
  places: [a, b, c],
};
test('윤일과 한국 시각을 기준으로 일차를 계산하고, 기간이 줄면 일정을 미정으로 돌린다', () => {
  assert.equal(dayStart(trip, 2, 540), '2028-02-29T09:00:00+09:00');
  assert.equal(parseTime('2400'), null);
  assert.equal(parseTime('09:15'), 555);
  const changed = applySchedule(trip, {
    kind: 'departure',
    day: 2,
    startMinute: 480,
    originId: 1,
  });
  const resized = resizeTrip(changed, {
    endDate: trip.startDate,
    startDate: trip.startDate,
  });
  assert.equal(resized.days.length, 0);
  assert.equal(resized.places[1].visitDay, null);
  assert.equal(resized.places[1].reservationMinute, null);
  assert.deepEqual(reorderDay(trip.places, [a, c], 0, 1), [c, b, a]);
});
test('숙소 출발·이동·예약 대기를 구분하고 지각하면 예상 시각을 앞당기지 않는다', () => {
  const route = {
    recommendedPlaces: [
      { placeId: 1, moveTimeFromPreviousSeconds: 0 },
      { placeId: 2, moveTimeFromPreviousSeconds: 600 },
    ],
  };
  const result = timedRoute(route, trip.places, dayStart(trip, 2, 540), 1);
  assert.equal(result.stay, 15);
  assert.equal(result.waiting, 50);
  assert.equal(result.end, '2028-02-29T01:15:00.000Z');
  assert.match(
    timedRoute(route, trip.places, dayStart(trip, 2, 600), 1).warnings[0],
    /10분/
  );
});
test('저장된 방문 순서를 복원하고 사라진 장소가 있는 경로는 임의로 줄이지 않는다', () => {
  const route = {
    places: [
      { placeId: 1, visitOrder: 2 },
      { placeId: 2, visitOrder: 1 },
    ],
  };
  assert.deepEqual(orderedStops(route, trip.places), [b, a]);
  assert.equal(orderedStops(route, [a]).length, 0);
});

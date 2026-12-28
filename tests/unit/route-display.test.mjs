import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
const { outputText } = ts.transpileModule(
  readFileSync(
    new URL('../../apps/shared/routeDisplay.ts', import.meta.url),
    'utf8'
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }
);
const ctx = { exports: {} };
vm.runInNewContext(outputText, ctx);
const { arrival, duration, routePayload, routeNote, gapNote, routePaths } =
  ctx.exports;
test('한국 시각으로 다음 날 도착과 초 단위 시간을 구분한다', () => {
  assert.equal(duration(3605), '1시간 0분 5초');
  assert.equal(
    arrival('2026-05-01T15:00:05Z', '2026-05-01T14:55:00Z'),
    '05/02 00:00:05'
  );
  assert.match(routeNote({}, false), /대중교통/);
  assert.match(routeNote({}, true), /미리보기/);
  assert.equal(
    gapNote({ startGapMeters: 8, endGapMeters: 123 }),
    '경로 끝에서 목적지까지 123m'
  );
});
test('추천 결과 저장 요청은 초 단위와 수단을 유지하고 표시 전용 이름과 길 좌표를 제외한다', () => {
  const route = {
    transportType: 'WALK',
    totalMoveTimeSeconds: 32,
    totalMoveTimeMinutes: 1,
    totalDistanceMeters: 36,
    legs: [
      { points: [[126, 37]] },
      {
        points: [
          [126, 37],
          [126.1, 37],
        ],
      },
    ],
    recommendedPlaces: [
      { name: '목적지', placeId: 2, moveTimeFromPreviousSeconds: 32 },
    ],
  };
  const saved = routePayload(route);
  assert.ok(!('name' in saved.places[0]));
  assert.equal(saved.places[0].moveTimeFromPreviousSeconds, 32);
  assert.equal(saved.transportType, 'WALK');
  assert.equal(saved.totalMoveTimeSeconds, 32);
  assert.ok(!('legs' in saved));
  assert.equal(routePaths(route).length, 1);
  assert.equal(routePaths({}), undefined);
});

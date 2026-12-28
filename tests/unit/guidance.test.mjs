import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { ApiError } from '../../packages/api-client/dist/index.js';

function load(name, imports = {}) {
  const { outputText } = ts.transpileModule(
    readFileSync(
      new URL('../../apps/shared/' + name + '.ts', import.meta.url),
      'utf8'
    ),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }
  );
  const ctx = {
    exports: {},
    require: (id) => imports[id],
    Date,
    setTimeout,
    clearTimeout,
    AbortController,
  };
  vm.runInNewContext(outputText, ctx);
  return ctx.exports;
}
const nav = load('navigation');
const { startGuidance } = load('guidanceSession', {
  './navigation': nav,
  '@pathtrip/api-client': { ApiError },
});
const { preparePath, progress, usableFix, spokenCue } = nav;
const leg = {
  points: [
    [126, 37],
    [126.001, 37],
    [126.002, 37],
    [126.002, 37.002],
  ],
  steps: [
    {
      index: 0,
      text: '직진',
      sign: 0,
      distanceMeters: 178,
      durationSeconds: 30,
    },
    {
      index: 2,
      text: '좌회전',
      sign: -2,
      distanceMeters: 222,
      durationSeconds: 90,
    },
    { index: 3, text: '도착', sign: 4, distanceMeters: 0, durationSeconds: 0 },
  ],
  durationSeconds: 120,
  distanceMeters: 400,
  startGapMeters: 0,
  endGapMeters: 0,
};
let seq = 0;
const fix = (longitude = 126, latitude = 37) => ({
  latitude,
  longitude,
  accuracy: 6,
  timestamp: Date.now() + ++seq,
});
test('좌회전 지점까지 길을 따라 거리를 구하고 구간별 속도로 남은 시간을 계산한다', () => {
  const path = preparePath(leg);
  const p = progress(path, fix(126.001), 'WALK');
  assert.equal(p.turn.sign, -2);
  assert.equal(p.nextMeters, 89);
  assert.equal(p.remainingSeconds, 105);
  assert.equal(p.remainingMeters, 311);
  assert.match(spokenCue(p, 'WALK').text, /89미터.*좌회전/);
  const after = progress(path, fix(126.002, 37.001), 'WALK', p.offset);
  assert.equal(after.turn.sign, 4);
  assert.equal(after.remainingSeconds, 45);
  assert.ok(progress(path, fix(126.002, 37.002), 'WALK', after.offset).arrived);
  assert.ok(progress(path, fix(), 'WALK', after.offset).offRoute);
});
test('교차점과 출발지로 돌아오는 고리에서 마지막 구간으로 건너뛰지 않는다', () => {
  const loop = preparePath({
    ...leg,
    points: [
      [126, 37],
      [126.001, 37],
      [126.001, 37.001],
      [126, 37],
    ],
  });
  assert.equal(progress(loop, fix(), 'WALK', 0).arrived, false);
  assert.equal(progress(loop, fix(), 'WALK', 345).arrived, true);
  const same = preparePath({
    ...leg,
    durationSeconds: 0,
    distanceMeters: 0,
    points: [[126, 37]],
    steps: [{ ...leg.steps[2], index: 0 }],
  });
  assert.equal(progress(same, fix(), 'CAR').arrived, true);
});
test('정확도가 낮거나 오래된 위치는 길안내에 쓰지 않는다', () => {
  for (const change of [
    { accuracy: null },
    { accuracy: 70 },
    { accuracy: -1 },
    { timestamp: Date.now() - 18000 },
    { longitude: 300 },
  ])
    assert.equal(usableFix({ ...fix(), ...change }, Date.now()), false);
});

const flush = () => new Promise((resolve) => setImmediate(resolve));
function session(navigate = async () => leg) {
  const calls = [],
    spoken = [],
    states = [];
  let emit,
    failed,
    removed = 0;
  const controller = startGuidance(
    {
      navigate: (...args) => {
        calls.push(args);
        return navigate(...args);
      },
    },
    {
      async watch(onFix, fail) {
        emit = onFix;
        failed = fail;
        return () => removed++;
      },
      speak(text) {
        spoken.push(text);
      },
      quiet() {},
    },
    { tripId: 3, placeId: 5, transportType: 'WALK' },
    (s) => states.push(s),
    true
  );
  return {
    calls,
    spoken,
    states,
    emit,
    failed,
    controller,
    removed: () => removed,
  };
}
test('첫 위치만 전송하고 연속 이탈에만 재탐색한다. 음소거와 종료 후에는 안내하지 않는다', async (t) => {
  const s = session();
  t.after(() => s.controller.close());
  s.emit({ ...fix(), accuracy: 90 });
  assert.equal(s.calls.length, 0);
  s.emit(fix());
  await flush();
  s.emit(fix(126.0001));
  assert.equal(s.spoken.length, 1);
  assert.deepEqual(Object.keys(s.calls[0][1].origin).sort(), [
    'latitude',
    'longitude',
  ]);
  s.controller.setVoice(false);
  s.emit(fix(126.0017));
  assert.equal(s.spoken.length, 1);
  s.emit(fix(126.005));
  s.emit(fix(126.0018));
  s.emit(fix(126.005));
  assert.equal(s.calls.length, 1);
  s.emit(fix(126.0051));
  await flush();
  assert.equal(s.calls.length, 2);
  assert.equal(s.calls[1][1].origin.longitude, 126.0051);
  s.emit(fix(126.0052));
  assert.equal(s.calls.length, 2);
  s.controller.close();
  assert.equal(s.removed(), 1);
  assert.ok(s.calls[1][2].aborted);
  s.emit(fix());
  assert.equal(s.spoken.length, 1);
});
test('목적지 도착과 권한 거절 시 구독을 정리하고 중단된 응답은 버린다', async () => {
  const s = session();
  s.emit(fix());
  await flush();
  s.emit(fix(126.002, 37.002));
  assert.equal(s.removed(), 1);
  assert.equal(s.states.at(-1).progress.arrived, true);
  const denied = session();
  denied.failed('권한 확인');
  await flush();
  assert.equal(denied.removed(), 1);
  assert.equal(denied.states.at(-1).failed, true);
  let resolve;
  const stopped = session(
    () =>
      new Promise((r) => {
        resolve = r;
      })
  );
  stopped.emit(fix());
  stopped.controller.close();
  resolve(leg);
  await flush();
  assert.equal(stopped.removed(), 1);
  assert.equal(stopped.spoken.length, 0);
  assert.equal(stopped.states.at(-1).progress, undefined);
});

test('경로 시작점과 떨어진 주차장에서 재탐색을 반복하지 않고 도로 진입 후 안내한다', async (t) => {
  const s = session(async () => ({ ...leg, startGapMeters: 45 }));
  t.after(() => s.controller.close());
  s.emit(fix(126, 37.0004));
  await flush();
  s.emit(fix(126, 37.00042));
  assert.match(s.states.at(-1).message, /경로 시작점/);
  assert.equal(s.calls.length, 1);
  s.emit(fix());
  assert.equal(s.states.at(-1).progress.turn.sign, -2);
});
test('길찾기 오류가 발생하면 구독을 해제하고 사용자에게 거부 이유를 표시한다', async () => {
  const s = session(async () => {
    throw new ApiError('연결된 길 없음', 422, 'ROUTE_NOT_FOUND');
  });
  s.emit(fix());
  await flush();
  assert.equal(s.removed(), 1);
  assert.equal(s.states.at(-1).message, '연결된 길 없음');
  assert.ok(!s.states.at(-1).leg);
});

test('지나온 방향은 현재 도로명으로 표시하고 다음 회전만 안내한다', () => {
  const p = progress(preparePath(leg), fix(126.002, 37.001), 'WALK');
  assert.equal(nav.currentStreet(p), '길을 따라 이동');
  assert.equal(
    nav.currentStreet({ ...p, current: { sign: 0, text: '계속' } }),
    '길을 따라 이동'
  );
  assert.equal(nav.turnText('구월로로 좌회전'), '구월로 방면 좌회전');
  assert.equal(
    nav.currentStreet({
      ...p,
      current: { sign: 2, text: '구월로115번길로 우회전' },
    }),
    '구월로115번길'
  );
  assert.equal(nav.turnText('주안로(으)로 계속 이동'), '주안로 따라 이동');
});

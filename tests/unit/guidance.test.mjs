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
function session(
  navigate = async () => leg,
  transportType = 'WALK',
  destination
) {
  const calls = [],
    spoken = [],
    states = [];
  let emit,
    failed,
    removed = 0;
  const controller = startGuidance(
    {
      transit: (...args) => {
        calls.push(['transit', ...args]);
        return navigate(...args);
      },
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
    { tripId: 3, placeId: 5, transportType, destination },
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

test('자동차·도보·자전거 선택은 해당 도로 프로필로만 길찾기를 요청한다', async () => {
  for (const mode of ['CAR', 'WALK', 'BICYCLE']) {
    const s = session(undefined, mode);
    s.emit(fix());
    await flush();
    s.controller.close();
    assert.equal(s.calls.length, 1);
    assert.equal(s.calls[0][1].transportType, mode);
  }
});
const start = { name: '정류장', latitude: 37, longitude: 126 };
const transfer = { name: '환승역', latitude: 37, longitude: 126.01 };
const end = { name: '도착역', latitude: 37, longitude: 126.02 };
const bus = {
  mode: 'BUS',
  from: start,
  to: transfer,
  line: '25',
  direction: '환승역',
};
const subway = {
  mode: 'SUBWAY',
  from: transfer,
  to: end,
  line: '2호선',
  direction: '종점',
};
test('혼합 안내는 승하차를 확인한 뒤 다음 구간으로 넘어가고 이전 구간으로 돌아갈 수 있다', async (t) => {
  const s = session(
    async () => ({ rides: [bus, subway], walks: [leg, null, leg] }),
    'MIXED'
  );
  t.after(() => s.controller.close());
  s.emit(fix());
  await flush();
  const latest = () => s.states.at(-1);
  assert.equal(s.calls.length, 1);
  assert.equal(s.calls[0][0], 'transit');
  assert.equal(s.calls[0][2].transportType, 'MIXED');
  assert.equal(latest().leg, leg);
  assert.ok(latest().progress);
  assert.equal(latest().transit.index, 0);
  s.controller.moveStage(1);
  assert.equal(latest().progress, undefined);
  assert.equal(latest().leg, undefined);
  assert.match(latest().message, /환승역에서 하차/);
  s.emit({ ...fix(), accuracy: 90 });
  assert.match(latest().message, /GPS/);
  s.controller.moveStage(1);
  assert.equal(latest().transit.index, 2);
  s.emit(fix());
  assert.match(latest().message, /2호선 승차/);
  assert.equal(latest().leg, undefined);
  s.controller.moveStage(-1);
  assert.equal(latest().transit.index, 1);
  for (let i = 0; i < 4; i++) s.controller.moveStage(1);
  assert.equal(latest().transit.index, 4);
  assert.equal(latest().leg, leg);
  assert.equal(s.calls.length, 1);
});
test('버스와 지하철은 자동차 길안내로 대체하지 않고 취소 시 늦은 노선 응답도 버린다', async () => {
  for (const mode of ['BUS', 'SUBWAY']) {
    const pending = Promise.withResolvers();
    const s = session(() => pending.promise, mode);
    s.emit(fix());
    await flush();
    assert.equal(s.calls[0][0], 'transit');
    assert.equal(s.calls[0][2].transportType, mode);
    const previous = s.states.length;
    s.controller.close();
    pending.resolve({ rides: [bus], walks: [leg, leg] });
    await flush();
    assert.equal(s.states.length, previous);
    assert.equal(s.removed(), 1);
  }
});
test('카카오 대중교통 링크는 선택한 출발점과 목적지만 인코딩한다', () => {
  const link = nav.transitLink(start, { ...end, name: '공원/정문?x=1#지도' });
  const url = new URL(link);
  assert.equal(url.origin, 'https://map.kakao.com');
  assert.ok(url.pathname.startsWith('/link/by/traffic/'));
  assert.equal(url.pathname.split('/').length, 6);
  assert.equal(url.search + url.hash, '');
  assert.ok(link.endsWith(',37,126.02'));
});

test('출발 전 수단 선택과 다음 장소 확인 중에는 GPS가 시작되지 않고 음성 설정을 유지한다', () => {
  const state = [];
  let index = 0;
  const { useGuideSetup } = load('useGuidance', {
    react: {
      useState(initial) {
        const slot = index++;
        if (!(slot in state)) state[slot] = initial;
        return [
          state[slot],
          (v) => {
            state[slot] = v;
          },
        ];
      },
    },
    './navigation': nav,
    './guidanceSession': {
      startGuidance: () => assert.fail('시작 버튼 확인 전 GPS 요청'),
    },
  });
  const props = {
    mode: 'CAR',
    places: [{ id: 1 }, { id: 2 }],
    index: 0,
    onNext: () => {
      props.index++;
    },
  };
  const render = () => {
    index = 0;
    return useGuideSetup(props);
  };
  assert.equal(render().started, false);
  render().select('MIXED');
  assert.equal(render().mode, 'MIXED');
  assert.equal(render().started, false);
  render().start();
  assert.equal(render().started, true);
  render().setVoice(false);
  render().walk();
  assert.equal(render().started, true);
  assert.equal(render().mode, 'WALK');
  assert.equal(render().target.id, 1);
  render().choose();
  assert.equal(render().started, false);
  render().select('WALK');
  render().start();
  render().next();
  assert.equal(render().target.id, 2);
  assert.equal(render().started, false);
  assert.equal(render().mode, 'WALK');
  assert.equal(render().voice, false);
});

test('차량 경로가 핀보다 538m 앞에서 끝나면 도착 안내를 하지 않고 직선거리를 구분한다', async (t) => {
  const target = { latitude: 37.00684, longitude: 126.002 };
  const s = session(async () => ({ ...leg, endGapMeters: 538 }), 'CAR', target);
  t.after(() => s.controller.close());
  s.emit(fix());
  await flush();
  s.emit(fix(126.002, 37.001));
  assert.doesNotMatch(s.spoken.at(-1), /도착/);
  s.emit(fix(126.002, 37.002));
  const p = s.states.at(-1).progress;
  assert.equal(p.arrived, false);
  assert.equal(p.routeEnded, true);
  assert.equal(p.destination.meters, 538);
  assert.match(s.spoken.at(-1), /직선거리 약 538미터/);
  assert.doesNotMatch(s.spoken.at(-1), /도착/);
  assert.equal(s.removed(), 1);
  assert.deepEqual(Object.keys(s.calls[0][1]).sort(), [
    'origin',
    'placeId',
    'transportType',
  ]);
});

test('경로 끝과 목적지 좌표가 일치해도 오차가 크면 도착을 단정하지 않는다', () => {
  const path = preparePath(leg);
  const end = fix(126.002, 37.002);
  const uncertain = progress(path, { ...end, accuracy: 35 }, 'CAR', 0, end);
  assert.equal(uncertain.routeEnded, true);
  assert.equal(uncertain.arrived, false);
  assert.equal(progress(path, end, 'CAR', 0, end).arrived, true);
});

test('하차 후 마지막 도보 경로가 없어도 목적지 근처에서만 도착으로 안내한다', async (t) => {
  const s = session(
    async () => ({ rides: [bus], walks: [null, null] }),
    'BUS',
    end
  );
  t.after(() => s.controller.close());
  s.emit(fix());
  await flush();
  s.controller.moveStage(1);
  s.controller.moveStage(1);
  assert.equal(s.states.at(-1).lastStop.near, false);
  assert.doesNotMatch(s.spoken.at(-1), /도착/);
  s.emit(fix(end.longitude, end.latitude));
  assert.equal(s.states.at(-1).lastStop.near, true);
  assert.match(s.spoken.at(-1), /도착/);
});

test('위치 약화와 앱 종료 시 궤적을 저장하거나 경로 선택을 임의로 바꾸지 않는다', async () => {
  const s = session(async () => ({ rides: [bus], walks: [leg, leg] }), 'BUS');
  s.emit({ ...fix(), timestamp: Date.now() - 60000 });
  assert.equal(s.calls.length, 0);
  s.emit(fix());
  await flush();
  s.emit({ ...fix(), accuracy: 100 });
  assert.equal(s.states.at(-1).position, undefined);
  s.controller.close();
  const size = s.states.length;
  s.controller.moveStage(1);
  s.emit(fix());
  assert.equal(s.states.length, size);
  assert.equal(s.calls.length, 1);
});

test('도보 재개 시 이미 실제 핀에 있다면 먼 도로로 되돌리는 경로를 요청하지 않는다', async (t) => {
  const s = session(assert.fail, 'WALK', {
    latitude: 37.002,
    longitude: 126.002,
  });
  t.after(() => s.controller.close());
  s.emit({ ...fix(126.002, 37.002), accuracy: 90 });
  assert.equal(s.states.at(-1).lastStop, undefined);
  s.emit(fix(126.002, 37.002));
  await flush();
  assert.equal(s.calls.length, 0);
  assert.equal(s.removed(), 1);
  assert.equal(s.states.at(-1).lastStop.near, true);
  assert.match(s.spoken.at(-1), /출입구/);
});

test('일시정지와 복귀 시 목적지, 이동 수단, 음소거를 유지하고 사용자가 이어서 안내를 눌러야 GPS를 재시작한다', async () => {
  const state = [];
  let cursor = 0;
  const cleanups = [];
  const react = {
    useState(initial) {
      const slot = cursor++;
      if (!(slot in state)) state[slot] = initial;
      return [
        state[slot],
        (value) => {
          state[slot] = value;
        },
      ];
    },
    useMemo: (make) => make(),
    useRef: (value) => ({ current: value }),
    useEffect: (run) => cleanups.push(run()),
  };
  const hooks = load('useGuidance', {
    react,
    './navigation': nav,
    './guidanceSession': {
      startGuidance,
      searching: { message: '위치 확인 중' },
    },
  });
  const fixes = [];
  const requests = [];
  let released = 0;
  const device = {
    async watch(onFix) {
      fixes.push(onFix);
      return () => released++;
    },
    speak: () => assert.fail('음소거 유지'),
    quiet() {},
  };
  const props = {
    api: {
      async navigate(trip, input, signal) {
        requests.push({ trip, input, signal });
        return leg;
      },
    },
    mode: 'CAR',
    tripId: 7,
    places: [{ id: 1 }, { id: 2, latitude: 37.002, longitude: 126.002 }],
    index: 1,
  };
  function setup() {
    cursor = 0;
    return hooks.useGuideSetup(props);
  }
  function active() {
    const next = setup();
    assert.ok(next.started);
    // Pausing unmounts the map and its local state, retaining only setup.
    state.length = cursor;
    return hooks.useGuidance({ ...props, ...next }, device);
  }
  setup().select('WALK');
  setup().setVoice(false);
  setup().start();
  const first = active();
  fixes[0](fix());
  await flush();
  first.interrupt();
  setup().pause();
  assert.equal(released, 1);
  assert.equal(requests[0].signal.aborted, true);
  assert.equal(setup().started, false);
  assert.equal(setup().paused, true);
  assert.equal(setup().voice, false);
  assert.equal(setup().target.id, 2);
  assert.equal(setup().mode, 'WALK');
  fixes[0](fix(126.01));
  cleanups.shift()();
  assert.equal(fixes.length, 1);
  assert.equal(requests.length, 1);
  setup().start();
  active();
  assert.equal(fixes.length, 2);
  assert.equal(requests.length, 1);
  fixes[1](fix(126.001));
  await flush();
  assert.equal(requests[1].input.origin.longitude, 126.001);
  assert.equal(requests[1].input.transportType, 'WALK');
  assert.equal(requests[1].input.placeId, 2);
  cleanups.shift()();
  assert.equal(released, 2);
});

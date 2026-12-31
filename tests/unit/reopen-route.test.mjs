import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { ApiError } from '../../packages/api-client/dist/index.js';

function load(path, imports = {}) {
  const source = readFileSync(
    new URL('../../apps/' + path + '.ts', import.meta.url),
    'utf8'
  );
  const code = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const context = { exports: {}, require: (id) => imports[id] };
  vm.runInNewContext(code, context);
  return context.exports;
}
const react = {};
const { reopenRoute, useSavedRoutes } = load('mobile/lib/use-saved-routes', {
  react,
  '@pathtrip/api-client': { ApiError },
  '../../shared/itinerary': load('shared/itinerary'),
});
const places = [
  { id: 1, name: '새 이름', stayTimeMinutes: 35 },
  { id: 2, name: '카페', stayTimeMinutes: 15 },
  { id: 3, name: '추가 장소', stayTimeMinutes: 30 },
];
const saved = {
  id: 101,
  name: '오전 산책',
  transportType: 'WALK',
  optimizationType: 'DISTANCE',
  totalDistanceMeters: 760,
  totalMoveTimeSeconds: 721,
  totalMoveTimeMinutes: 13,
  places: [
    {
      placeId: 1,
      visitOrder: 2,
      name: '옛 이름',
      estimatedArrivalTime: '2027-04-25T01:00:00.000Z',
      distanceFromPreviousMeters: 760,
      moveTimeFromPreviousSeconds: 721,
      moveTimeFromPreviousMinutes: 13,
    },
    {
      placeId: 2,
      visitOrder: 1,
      name: '카페',
      estimatedArrivalTime: '2027-04-25T00:00:00.000Z',
      distanceFromPreviousMeters: 0,
      moveTimeFromPreviousSeconds: 0,
      moveTimeFromPreviousMinutes: 0,
    },
  ],
};
const leg = {
  points: [
    [126, 37],
    [126.02, 37.01],
  ],
  steps: [],
};
const fresh = {
  transportType: 'WALK',
  legs: [leg],
  totalDistanceMeters: 800,
  recommendedPlaces: [{ placeId: 2 }, { placeId: 1 }],
};
const flush = () => new Promise((resolve) => setImmediate(resolve));

test('저장한 방문 순서만 MANUAL로 보내고 변경한 이름과 도로를 반영해도 저장 시각과 수치는 보존한다', async () => {
  const calls = [];
  const { route, message } = await reopenRoute(
    {
      async recommendRoute(tripId, input) {
        calls.push([tripId, JSON.parse(JSON.stringify(input))]);
        return fresh;
      },
    },
    5,
    saved,
    places
  );
  assert.deepEqual(calls, [
    [
      5,
      {
        placeIds: [2, 1],
        optimizationType: 'MANUAL',
        transportType: 'WALK',
        startTime: saved.places[1].estimatedArrivalTime,
      },
    ],
  ]);
  assert.equal(route.legs[0], leg);
  assert.equal(route.totalDistanceMeters, 760);
  assert.equal(route.totalMoveTimeSeconds, 721);
  assert.equal(
    route.recommendedPlaces[1].estimatedArrivalTime,
    saved.places[0].estimatedArrivalTime
  );
  assert.equal(route.recommendedPlaces[1].name, '새 이름');
  assert.equal(saved.places[0].name, '옛 이름');
  assert.equal(saved.places[0].visitOrder, 2);
  assert.match(message, /저장 당시/);
});

test('통신·도로 오류나 응답 순서 불일치 시 선을 만들지 않으며, 권한과 삭제 오류는 숨기지 않는다', async () => {
  for (const recommendRoute of [
    async () => {
      throw new TypeError('offline');
    },
    async () => {
      throw new ApiError('없음', 422, 'ROUTE_NOT_FOUND');
    },
    async () => ({
      ...fresh,
      recommendedPlaces: fresh.recommendedPlaces.slice().reverse(),
    }),
    async () => ({ ...fresh, legs: [] }),
  ]) {
    const { route, message } = await reopenRoute(
      { recommendRoute },
      5,
      saved,
      places
    );
    assert.equal(route.legs, undefined);
    assert.equal(route.recommendedPlaces.length, 2);
    assert.match(message, /방문 순서/);
  }
  for (const status of [401, 403, 404]) {
    const error = new ApiError('없음', status);
    await assert.rejects(
      reopenRoute(
        {
          async recommendRoute() {
            throw error;
          },
        },
        5,
        saved,
        places
      ),
      error
    );
  }
  let calls = 0;
  for (const current of [
    places.slice(1),
    [{ ...places[0], locationUnavailable: true }, places[1]],
    [places[0], { ...places[1], googlePlaceId: 'x' }],
  ]) {
    await assert.rejects(
      reopenRoute(
        {
          recommendRoute: () => {
            calls++;
          },
        },
        5,
        saved,
        current
      ),
      { code: 'PLACE_NOT_FOUND' }
    );
  }
  assert.equal(calls, 0);
});

test('이전 버전의 빈 도착 시각은 첫 유효 시각 기준으로 보충하고 전부 없으면 현재 출발 예시로 표시한다', async () => {
  const partial = {
    ...saved,
    places: [
      saved.places[0],
      { ...saved.places[1], estimatedArrivalTime: null },
    ],
  };
  const first = await reopenRoute(
    { recommendRoute: async () => fresh },
    5,
    partial,
    places
  );
  assert.equal(
    first.route.recommendedPlaces[0].estimatedArrivalTime,
    '2027-04-25T00:32:59.000Z'
  );
  assert.equal(
    first.route.recommendedPlaces[1].estimatedArrivalTime,
    saved.places[0].estimatedArrivalTime
  );
  assert.match(first.message, /추정/);
  let calls = 0;
  const old = {
    ...saved,
    transportType: undefined,
    totalMoveTimeSeconds: null,
    places: saved.places.map((r) => ({ ...r, estimatedArrivalTime: null })),
  };
  const now = Date.now();
  const second = await reopenRoute(
    {
      recommendRoute: () => {
        calls++;
      },
    },
    5,
    old,
    places
  );
  const times = second.route.recommendedPlaces.map((p) =>
    Date.parse(p.estimatedArrivalTime)
  );
  assert.ok(times[0] >= now);
  assert.equal(times[1] - times[0], 1621000);
  assert.equal(calls, 0);
  assert.match(second.message, /예시/);
});

// Minimal hook driver retaining dependencies and effect cleanup across trip changes.
function mount(api, initial = 5) {
  let cursor, effects;
  const slots = [];
  const updates = [];
  const slot = () => (slots[cursor++] ??= {});
  const changed = (s, deps) =>
    !s.deps || deps.some((dep, i) => dep !== s.deps[i]);
  react.useState = (initial) => {
    const s = slot();
    if (!('value' in s)) s.value = initial;
    return [
      s.value,
      (next) => {
        s.value = next;
      },
    ];
  };
  react.useRef = (value) => {
    const s = slot();
    if (!('current' in s)) s.current = value;
    return s;
  };
  react.useMemo = (fn, deps) => {
    const s = slot();
    if (changed(s, deps)) {
      s.value = fn();
      s.deps = deps;
    }
    return s.value;
  };
  react.useCallback = (fn, deps) => react.useMemo(() => fn, deps);
  react.useEffect = (fn, deps) => {
    const s = slot();
    if (changed(s, deps))
      effects.push(() => {
        s.cleanup?.();
        s.cleanup = fn();
        s.deps = deps;
      });
  };
  function render(id = initial, enabled = true) {
    cursor = 0;
    effects = [];
    const hook = useSavedRoutes(api, id, enabled, (rows) =>
      updates.push({ id, rows })
    );
    effects.forEach((run) => run());
    return hook;
  }
  return {
    render,
    updates,
    unmount: () => slots.forEach((s) => s.cleanup?.()),
  };
}

test('자동 조회와 새로 고침의 늦은 응답은 현재 여행, 변경된 목록, 오프라인 캐시를 덮지 않는다', async () => {
  const reads = [];
  const calls = [];
  const { render, updates, unmount } = mount({
    listRoutes(id) {
      const p = Promise.withResolvers();
      reads.push({ id, ...p });
      return p.promise;
    },
    async renameRoute(...args) {
      calls.push(args);
    },
    async deleteRoute(...args) {
      calls.push(args);
    },
  });
  await render(5, false).refresh();
  assert.equal(reads.length, 0);
  assert.equal(render().loading, true);
  const reload = render().refresh();
  reads[1].resolve([saved]);
  await reload;
  reads[0].reject(new Error('늦은 실패'));
  await flush();
  assert.equal(render().error, '');
  assert.equal(render().routes[0], saved);
  const old = render().refresh();
  await render().rename(saved, '  새 이름 ');
  reads[2].resolve([saved]);
  await old;
  assert.equal(render().routes[0].name, '새 이름');
  await render().remove(saved);
  assert.equal(render().routes.length, 0);
  assert.deepEqual(calls, [
    [5, 101, '새 이름'],
    [5, 101],
  ]);
  assert.equal(updates.length, 3);
  assert.equal(updates[2].rows.length, 0);
  const beforeSwitch = render().refresh();
  assert.equal(render(6).routes.length, 0);
  reads[3].resolve([saved]);
  await beforeSwitch;
  assert.equal(render(6).loading, true);
  assert.equal(updates.length, 3);
  unmount();
  reads[4].resolve([saved]);
  await flush();
  assert.equal(updates.length, 3);
});

test('읽기 실패는 기존 동선을 남기고 변경 실패는 호출자에게 전달하며 이전 여행의 쓰기 결과를 무시한다', async () => {
  const failure = new ApiError('연결 불가', 503);
  const pending = Promise.withResolvers();
  let reads = 0;
  const { render, updates } = mount({
    async listRoutes() {
      if (++reads === 2) throw failure;
      return [saved];
    },
    async renameRoute() {
      throw failure;
    },
    deleteRoute: () => pending.promise,
  });
  render();
  await flush();
  await render().refresh();
  assert.equal(render().error, '연결 불가');
  assert.equal(render().loading, false);
  await assert.rejects(render().rename(saved, '변경'), failure);
  assert.equal(render().routes[0], saved);
  const removal = render().remove(saved);
  await assert.rejects(render().remove(saved), { status: 409 });
  render(6);
  await flush();
  pending.resolve();
  await removal;
  assert.equal(render(6).routes[0], saved);
  assert.deepEqual(
    updates.map((u) => u.id),
    [5, 6]
  );
});

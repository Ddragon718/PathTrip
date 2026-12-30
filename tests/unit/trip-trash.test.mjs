import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { ApiError } from '../../packages/api-client/dist/index.js';

const { outputText } = ts.transpileModule(
  readFileSync('apps/shared/use-trip-trash.ts', 'utf8'),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }
);

const trip = {
  id: 17,
  title: '휴양지로 여행',
  region: '오키나와',
  destinationType: 'INTERNATIONAL',
  placeCount: 2,
};
const item = { ...trip, deletedAt: '2026-12-30T00:00:00Z' };
const page = (items, totalPages = 1) => ({ items, meta: { totalPages } });

function mount(api, initial = [], demo = false) {
  const state = [];
  let cursor, cleanup;
  let trips = initial;
  const react = {
    useState(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = initial;
      return [
        state[index],
        (value) => {
          state[index] = value;
        },
      ];
    },
    useRef(initial) {
      return react.useState({ current: initial })[0];
    },
    useEffect(effect) {
      cleanup ??= effect();
    },
  };
  const context = {
    exports: {},
    require: (id) => (id === 'react' ? react : { ApiError }),
    AbortController,
    setTimeout,
    clearTimeout,
  };
  vm.runInNewContext(outputText, context);
  function render() {
    cursor = 0;
    return context.exports.useTripTrash(api, 1, demo, trips, (update) => {
      trips = update(trips);
    });
  }
  render();
  return { render, trips: () => Array.from(trips), unmount: cleanup };
}

test('미리보기는 마지막 여행도 서버 요청 없이 보관하고 상세 장소와 순서를 복원한다', async () => {
  const places = [{ id: 5 }, { id: 2 }];
  const { render, trips } = mount({}, [{ ...trip, places }], true);
  render().removed(trip.id);
  assert.equal(trips().length, 0);
  await render().open();
  render().close();
  await render().open();
  const row = render().items[0];
  assert.equal(row.id, trip.id);
  assert.ok(Date.parse(row.deletedAt));
  await render().restore(row);
  assert.equal(trips()[0].places, places);
  assert.equal('deletedAt' in trips()[0], false);
  render().close();
  await render().open();
  assert.equal(render().items.length, 0);
});

test('조회 실패 후 재시도하면 모든 페이지의 중복 없는 삭제 목록을 표시한다', async () => {
  let fail = true;
  const { render } = mount({
    listDeletedTrips: async (n, limit) => {
      assert.equal(limit, 100);
      if (n === 1) return page([item], 2);
      if (fail) throw new TypeError();
      return page([item, { ...item, id: 19 }], 2);
    },
  });
  await render().open();
  assert.equal(render().phase, 'failed');
  assert.equal(render().items.length, 0);
  fail = false;
  await render().open();
  assert.equal(render().phase, 'ready');
  assert.deepEqual(
    Array.from(render().items, (t) => t.id),
    [17, 19]
  );
});

test('복원 중 연속 탭과 닫기를 막고 서버가 수락한 여행만 홈으로 옮긴다', async (t) => {
  const gate = Promise.withResolvers();
  const restoreTrip = t.mock.fn(() => gate.promise);
  const { render, trips } = mount({
    listDeletedTrips: async () => page([item, { ...item, id: 19 }]),
    restoreTrip,
  });
  await render().open();
  const row = render();
  const pending = row.restore(item);
  await row.restore(item);
  render().close();
  assert.equal(render().phase, 'ready');
  assert.equal(render().restoring, 17);
  assert.equal(restoreTrip.mock.callCount(), 1);
  assert.equal(trips().length, 0);
  gate.resolve();
  await pending;
  assert.equal(render().items[0].id, 19);
  assert.equal(render().items.length, 1);
  assert.equal(trips()[0].id, 17);
  assert.equal('deletedAt' in trips()[0], false);
  assert.ok(render().notice);
});

test('복원 응답이 유실된 경우 다시 조회한 본인 여행만 중복 없이 반영한다', async () => {
  const failures = [new TypeError(), new ApiError('', 404, 'TRIP_NOT_FOUND')];
  const { render, trips } = mount(
    {
      listDeletedTrips: async () => page([item]),
      restoreTrip: async () => {
        throw failures.shift();
      },
      getTrip: async (id) => ({
        ...trip,
        id,
        title: '수정한 여행',
        places: [{ id: 2 }],
      }),
    },
    [trip]
  );
  await render().open();
  await render().restore(item);
  assert.ok(render().error);
  assert.equal(render().items.length, 1);
  assert.equal(render().restoring, null);
  await render().restore(item);
  assert.equal(trips().length, 1);
  assert.equal(trips()[0].title, '수정한 여행');
  assert.equal(trips()[0].placeCount, 1);
  assert.equal(render().error, '');
});

test('닫은 보관함의 늦은 응답과 이전 계정의 복원 결과를 무시한다', async () => {
  const read = Promise.withResolvers();
  const write = Promise.withResolvers();
  let first = true,
    readSignal,
    writeSignal;
  const { render, trips, unmount } = mount({
    listDeletedTrips: async (n, limit, signal) => {
      if (!first) return page([item]);
      first = false;
      readSignal = signal;
      return read.promise;
    },
    restoreTrip: async (id, signal) => {
      writeSignal = signal;
      return write.promise;
    },
  });
  const loading = render().open();
  render().close();
  assert.equal(readSignal.aborted, true);
  await render().open();
  read.resolve(page([]));
  await loading;
  assert.equal(render().items.length, 1);
  const pending = render().restore(item);
  unmount();
  assert.equal(writeSignal.aborted, true);
  write.resolve();
  await pending;
  assert.equal(trips().length, 0);
});

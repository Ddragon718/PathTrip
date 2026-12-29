import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { ApiError } from '../../packages/api-client/dist/index.js';

const { outputText } = ts.transpileModule(
  readFileSync('apps/shared/use-trip-manager.ts', 'utf8'),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }
);

function mount(t, remove, demo = false) {
  const state = [];
  let cursor, cleanup;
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
  const api = { deleteTrip: t.mock.fn(remove) };
  const done = t.mock.fn();
  function render() {
    cursor = 0;
    return context.exports.useTripManager(api, demo, done);
  }
  render().setManaging(true);
  render().select({ id: 17, title: '서해안' });
  return { render, done, remove: api.deleteTrip, unmount: cleanup };
}

test('삭제 확인을 취소하면 요청하지 않으며 미리보기는 계정을 건드리지 않는다', async (t) => {
  const { render, done, remove } = mount(t, async () => {}, true);
  render().select(null);
  await render().confirm();
  assert.equal(done.mock.callCount(), 0);
  render().select({ id: 4 });
  await render().confirm();
  assert.equal(remove.mock.callCount(), 0);
  assert.equal(done.mock.calls[0].arguments[0], 4);
  assert.equal(render().managing, false);
});

test('연속 탭과 취소를 차단하고 응답이 도착한 다음에만 확정한 여행을 뺀다', async (t) => {
  const gate = Promise.withResolvers();
  const { render, done, remove } = mount(t, () => gate.promise);
  const sheet = render();
  const pending = sheet.confirm();
  await sheet.confirm();
  render().select(null);
  assert.equal(render().candidate.id, 17);
  assert.equal(render().pending, true);
  assert.equal(remove.mock.callCount(), 1);
  assert.equal(remove.mock.calls[0].arguments[0], 17);
  assert.equal(done.mock.callCount(), 0);
  gate.resolve();
  await pending;
  assert.equal(done.mock.calls[0].arguments[0], 17);
  assert.equal(render().candidate, null);
});

test('연결 실패나 권한 거부 시 보존하고 재시도에서 이미 삭제된 여행만 정리한다', async (t) => {
  const failures = [
    new TypeError(),
    new ApiError('', 403, 'FORBIDDEN'),
    new ApiError('', 404, 'NOT_FOUND'),
    new ApiError('', 404, 'TRIP_NOT_FOUND'),
  ];
  const { render, done, remove } = mount(t, async () => {
    throw failures.shift();
  });
  for (let i = 1; i <= 3; i++) {
    await render().confirm();
    assert.equal(remove.mock.callCount(), i);
    assert.equal(done.mock.callCount(), 0);
    assert.ok(render().error);
    assert.equal(render().candidate.id, 17);
    assert.equal(render().pending, false);
  }
  await render().confirm();
  assert.match(done.mock.calls[0].arguments[1], /이미 삭제/);
});

test('화면을 벗어나면 이전 계정의 삭제 응답은 새 목록에 영향을 주지 않는다', async (t) => {
  const gate = Promise.withResolvers();
  const { render, done, remove, unmount } = mount(t, () => gate.promise);
  const pending = render().confirm();
  unmount();
  assert.equal(remove.mock.calls[0].arguments[1].aborted, true);
  gate.resolve();
  await pending;
  assert.equal(done.mock.callCount(), 0);
});

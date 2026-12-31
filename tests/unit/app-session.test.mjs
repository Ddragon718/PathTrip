import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import vm from 'node:vm';
import ts from 'typescript';

const { outputText } = ts.transpileModule(
  readFileSync(
    new URL('../../apps/shared/useAppSession.ts', import.meta.url),
    'utf8'
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }
);

// Re-render after state changes. Only a new attempt reruns the restore effect.
function mount(t, overrides = {}, preview = false) {
  const state = [];
  let cursor, effect, cleanup, expire, timeout;
  const react = {
    useState(initial) {
      const i = cursor++;
      if (!(i in state)) state[i] = initial;
      return [
        state[i],
        (value) => {
          state[i] = typeof value === 'function' ? value(state[i]) : value;
        },
      ];
    },
    useCallback: (fn) => fn,
    useEffect(fn) {
      effect = fn;
    },
  };
  const context = {
    exports: {},
    require: () => react,
    AbortController,
    setTimeout(fn) {
      timeout = fn;
      return fn;
    },
    clearTimeout(fn) {
      if (timeout === fn) timeout = undefined;
    },
  };
  vm.runInNewContext(outputText, context);
  const ready = t.mock.fn();
  const expired = t.mock.fn();
  const api = {
    restoreSession: t.mock.fn(async () => true),
    me: async () => 'user',
    listTrips: async () => ({ items: ['trip'], meta: { totalPages: 1 } }),
    onSessionExpired(fn) {
      expire = fn;
      return () => {
        expire = undefined;
      };
    },
    logout: t.mock.fn(async () => true),
    ...overrides,
  };
  const render = () => {
    cursor = 0;
    return context.exports.useAppSession(api, preview, ready, expired);
  };
  function attempt() {
    render();
    cleanup?.();
    cleanup = effect();
  }
  attempt();
  t.after(() => cleanup?.());
  return {
    render,
    attempt,
    ready,
    expired,
    api,
    expire: () => expire(),
    timeout: () => timeout(),
  };
}

test('여행 조회 실패 후 로그인 정보를 지우지 않고 연결이 돌아오면 복원한다', async (t) => {
  let offline = true;
  const app = mount(t, {
    async listTrips() {
      if (offline) throw new Error('network');
      return { items: ['trip'], meta: { totalPages: 1 } };
    },
    async resumeSession() {
      throw new Error('offline');
    },
  });
  await setImmediate();
  assert.equal(app.render().phase, 'retry');
  assert.equal(app.render().tripsFailed, true);
  offline = false;
  app.render().resume();
  assert.equal(app.render().phase, 'checking');
  app.attempt();
  await setImmediate();
  const [user, trips] = app.ready.mock.calls[0].arguments;
  assert.equal(user, 'user');
  assert.deepEqual([...trips], ['trip']);
  app.render().resume();
  await setImmediate();
  assert.equal(app.render().phase, 'ready');
  assert.equal(app.api.logout.mock.callCount(), 0);
  assert.equal(app.expired.mock.callCount(), 0);
});

test('회원 정보를 확인하지 못한 경우에는 여행 조회 실패와 구분한다', async (t) => {
  const app = mount(t, {
    me: async () => {
      throw new Error('network');
    },
  });
  await setImmediate();
  assert.equal(app.render().phase, 'retry');
  assert.equal(app.render().tripsFailed, false);
});

test('홈에서 마지막 페이지의 여행까지 관리하고 페이지가 겹쳐도 중복하지 않는다', async (t) => {
  const calls = [];
  const app = mount(t, {
    async listTrips(page, limit, signal) {
      calls.push([page, limit, signal.aborted]);
      return {
        items: [{ id: page }, { id: page + 1 }],
        meta: { totalPages: 2 },
      };
    },
  });
  await setImmediate();
  assert.deepEqual(calls, [
    [1, 100, false],
    [2, 100, false],
  ]);
  assert.deepEqual(
    Array.from(app.ready.mock.calls[0].arguments[1], (trip) => trip.id),
    [1, 2, 3]
  );
});

test('세션 만료 통지를 받으면 늦게 도착한 내 정보로 로그인 화면을 덮지 않는다', async (t) => {
  const profile = Promise.withResolvers();
  const app = mount(t, { me: () => profile.promise });
  await setImmediate();
  app.expire();
  profile.resolve('previous user');
  await setImmediate();
  assert.equal(app.render().phase, 'ready');
  assert.equal(app.expired.mock.callCount(), 1);
  assert.equal(app.ready.mock.callCount(), 0);
});

test('복원 시간이 초과되면 재시도 화면에서 로그아웃할 수 있다', async (t) => {
  const trips = Promise.withResolvers();
  const app = mount(t, { listTrips: () => trips.promise });
  await setImmediate();
  app.timeout();
  assert.equal(app.render().phase, 'retry');
  await app.render().logout();
  trips.resolve({ items: ['previous trip'], meta: { totalPages: 1 } });
  await setImmediate();
  assert.equal(app.api.logout.mock.callCount(), 1);
  assert.equal(app.render().phase, 'ready');
  assert.equal(app.ready.mock.callCount(), 0);
});

test('미리보기는 저장한 계정을 불러오지 않고 로그인 후에만 복원한다', async (t) => {
  const app = mount(t, {}, true);
  assert.equal(app.render().phase, 'ready');
  assert.equal(app.api.restoreSession.mock.callCount(), 0);
  app.render().check();
  app.attempt();
  await setImmediate();
  assert.equal(app.ready.mock.callCount(), 1);
});

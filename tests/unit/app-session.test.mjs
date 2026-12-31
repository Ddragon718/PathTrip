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
    useRef: (current) => react.useState({ current })[0],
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

test('둘째 페이지 실패 시 첫 페이지를 열고, 재시도는 새 목록이 완성되면 교체한다', async (t) => {
  let attempt = 0;
  const app = mount(t, {
    me: async () => ({ id: 11 }),
    listTrips: async (page) => {
      if (page === 1) attempt++;
      if (page === 2 && attempt < 3) throw new Error('offline');
      return {
        items: [{ id: page, title: '조회' + attempt }],
        meta: { totalPages: 2 },
      };
    },
  });
  await setImmediate();
  assert.equal(app.render().phase, 'ready');
  assert.equal(app.render().partial, true);
  const [profile, first, partial] = app.ready.mock.calls[0].arguments;
  assert.equal(profile.id, 11);
  assert.equal(partial, true);
  assert.equal(first[0].title, '조회1');
  app.render().retryPartial();
  app.attempt();
  await setImmediate();
  assert.equal(app.render().partial, true);
  assert.equal(app.ready.mock.callCount(), 1);
  app.render().retryPartial();
  app.attempt();
  await setImmediate();
  assert.equal(app.render().partial, false);
  assert.equal(app.ready.mock.callCount(), 2);
  assert.deepEqual(
    Array.from(app.ready.mock.calls[1].arguments[1], (t) => t.title),
    ['조회3', '조회3']
  );
});

test('둘째 페이지 시간 초과 뒤 늦은 응답은 현재 목록을 덮지 않는다', async (t) => {
  const later = Promise.withResolvers();
  const app = mount(t, {
    listTrips: async (page) =>
      page === 1
        ? { items: [{ id: 1 }], meta: { totalPages: 2 } }
        : later.promise,
  });
  await setImmediate();
  app.timeout();
  assert.equal(app.render().partial, true);
  assert.equal(app.ready.mock.calls[0].arguments[1].length, 1);
  later.resolve({ items: [{ id: 2 }], meta: { totalPages: 2 } });
  await setImmediate();
  assert.equal(app.ready.mock.callCount(), 1);
  app.expire();
  assert.equal(app.render().partial, false);
  assert.equal(app.expired.mock.callCount(), 1);
});

test('두 번째 페이지가 401이면 받은 여행도 보여 주지 않는다', async (t) => {
  const app = mount(t, {
    listTrips: async (page) => {
      if (page === 2)
        throw Object.assign(new Error('expired'), { status: 401 });
      return { items: [{ id: 1 }], meta: { totalPages: 2 } };
    },
  });
  await setImmediate();
  assert.equal(app.ready.mock.callCount(), 0);
  assert.equal(app.render().partial, false);
  assert.equal(app.expired.mock.callCount(), 1);
});

test('목록 로딩 중 로그아웃하면 실패한 페이지와 타이머 모두 이전 계정을 표시하지 않는다', async (t) => {
  const later = Promise.withResolvers();
  const app = mount(t, {
    listTrips: async (page) =>
      page === 1
        ? { items: [{ id: 1 }], meta: { totalPages: 2 } }
        : later.promise,
  });
  await setImmediate();
  await app.render().logout();
  app.timeout();
  later.reject(new Error('offline'));
  await setImmediate();
  assert.equal(app.ready.mock.callCount(), 0);
  assert.equal(app.render().partial, false);
  assert.equal(app.render().phase, 'ready');
});

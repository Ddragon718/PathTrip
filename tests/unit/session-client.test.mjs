import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createPathTripClient } from '../../packages/api-client/dist/index.js';

const url = 'https://api.example.test';
const ok = (data) => Response.json({ success: true, data });
const expired = () =>
  Response.json({ success: false, code: 'UNAUTHORIZED' }, { status: 401 });
const fake = () => ({
  accessToken: randomUUID(),
  refreshToken: randomUUID(),
  sessionId: randomUUID(),
  user: { id: 1 },
});
function setup(t, client = 'mobile') {
  let saved = null,
    total = 0,
    invalidations = 0;
  const store = {
    client,
    async read() {
      return saved;
    },
    async write(value) {
      saved = value;
    },
    async clear() {
      saved = null;
    },
  };
  const open = () => {
    const api = createPathTripClient({ baseUrl: url, sessionStore: store });
    api.onSessionExpired(() => invalidations++);
    return api;
  };
  const login = fake();
  const calls = [];
  let respond = () => ok({ accessToken: randomUUID() });
  let serve = () => ok({ id: 1 });
  t.mock.method(global, 'fetch', async (path, opts) => {
    calls.push({ path, opts });
    if (path.endsWith('/auth/login')) return ok(login);
    if (path.endsWith('/auth/refresh')) {
      total++;
      return respond(opts);
    }
    if (path.endsWith('/auth/logout'))
      return new Response(null, { status: 204 });
    return serve(path, opts);
  });
  return {
    api: open(),
    open,
    store,
    login,
    calls,
    refreshes: () => total,
    invalidations: () => invalidations,
    refresh: (fn) => {
      respond = fn;
    },
    serve: (fn) => {
      serve = fn;
    },
  };
}
const creds = { email: 'test@example.test', password: randomUUID() };

test('재실행 후 웹에는 세션 ID만 보존하고 iPhone은 갱신 키를 함께 사용한다', async (t) => {
  for (const client of ['mobile', 'web']) {
    await t.test(client, async (t) => {
      const x = setup(t, client);
      const result = await x.api.login(creds);
      const expected = { sessionId: x.login.sessionId };
      if (client === 'mobile') expected.refreshToken = x.login.refreshToken;
      assert.deepEqual(JSON.parse(await x.store.read()), expected);
      assert.ok(!('refreshToken' in result));
      const restored = x.open();
      assert.ok(await restored.restoreSession());
      await Promise.all([restored.me(), restored.listTrips()]);
      assert.equal(x.refreshes(), 1);
      const request = x.calls[1].opts;
      assert.equal(request.headers['X-PathTrip-Client'], client);
      assert.equal(request.credentials, client === 'web' ? 'include' : 'omit');
      assert.deepEqual(JSON.parse(request.body), expected);
      assert.ok(
        x.calls
          .slice(2)
          .every(
            (c) =>
              c.opts.headers.Authorization &&
              !c.opts.headers['X-PathTrip-Client']
          )
      );
      assert.ok(await restored.logout());
      assert.equal(await x.store.read(), null);
      assert.ok(x.calls.at(-1).path.endsWith('/auth/logout'));
      assert.equal(await x.open().restoreSession(), false);
    });
  }
});

test('여행과 내 정보 요청이 동시에 만료되어도 갱신 한 번으로 각각 한 번만 재시도한다', async (t) => {
  const x = setup(t);
  await x.api.login(creds);
  x.serve((path, opts) => {
    if (opts.headers.Authorization === 'Bearer ' + x.login.accessToken)
      return expired();
    return path.includes('trips?')
      ? Response.json({ success: true, data: [], meta: { total: 0 } })
      : ok({ id: 1 });
  });
  const [user, trips] = await Promise.all([x.api.me(), x.api.listTrips()]);
  assert.equal(user.id, 1);
  assert.equal(trips.meta.total, 0);
  assert.equal(x.refreshes(), 1);
  assert.equal(x.calls.length, 6);
  assert.equal(x.invalidations(), 0);
});

test('연결 끊김, 잘못된 응답, 요청 제한 및 서버 장애에는 인증을 버리거나 쓰기를 자동 재전송하지 않는다', async (t) => {
  const x = setup(t);
  await x.api.login(creds);
  const saved = await x.store.read();
  for (const bad of [
    () => {
      throw new TypeError('offline');
    },
    () => new Response('proxy', { status: 401 }),
    () => new Response(null, { status: 429 }),
    () => new Response(null, { status: 503 }),
  ]) {
    x.serve(bad);
    const count = x.calls.length;
    await assert.rejects(x.api.createTrip({}));
    assert.equal(x.calls.length, count + 1);
    const restarted = x.open();
    assert.ok(await restarted.restoreSession());
    x.refresh(bad);
    await assert.rejects(restarted.me());
    assert.equal(await x.store.read(), saved);
    assert.equal(x.invalidations(), 0);
    x.refresh(() => ok({ accessToken: randomUUID() }));
    x.serve(() => ok({ id: 1 }));
    assert.equal((await restarted.me()).id, 1);
  }
});

test('실제 세션 만료에만 저장소를 비우고 병렬 요청에서 한 번만 로그인 화면으로 보낸다', async (t) => {
  const x = setup(t);
  await x.api.login(creds);
  x.serve(expired);
  x.refresh(expired);
  const results = await Promise.allSettled([x.api.me(), x.api.listTrips()]);
  assert.ok(results.every((r) => r.status === 'rejected'));
  assert.equal(x.invalidations(), 1);
  assert.equal(await x.store.read(), null);
  assert.equal(x.refreshes(), 1);
});

test('로그아웃 전 요청의 갱신 응답이 새 계정의 인증을 바꾸지 않는다', async (t) => {
  const x = setup(t);
  await x.api.login(creds);
  let release;
  const waiting = new Promise((resolve) => {
    release = resolve;
  });
  let started;
  const refreshStarted = new Promise((resolve) => {
    started = resolve;
  });
  x.serve(expired);
  x.refresh(() => {
    started();
    return waiting;
  });
  const old = x.api.me();
  await refreshStarted;
  await x.api.logout();
  Object.assign(x.login, fake());
  await x.api.login(creds);
  release(expired());
  await assert.rejects(old);
  assert.equal(x.invalidations(), 0);
  assert.equal(JSON.parse(await x.store.read()).sessionId, x.login.sessionId);
  assert.equal(x.calls.filter((c) => c.path.endsWith('/users/me')).length, 1);
});

test('오래된 빌드의 JWT는 원래 만료 시점까지만 사용하며 인증 실패 시 갱신하지 않는다', async (t) => {
  const x = setup(t);
  await x.store.write('legacy.fixture.value');
  await x.api.restoreSession();
  await x.api.me();
  x.serve(expired);
  await assert.rejects(x.api.me());
  assert.equal(x.refreshes(), 0);
  assert.equal(x.invalidations(), 1);
  assert.equal(await x.store.read(), null);
});

test('여행 상세와 채널은 일시적인 통신 장애나 502 뒤 한 번만 복구하고 로그인을 유지한다', async (t) => {
  const x = setup(t);
  await x.api.login(creds);
  const saved = await x.store.read();
  let detail = 0,
    channel = 0;
  x.serve((path) => {
    if (path.endsWith('/trips/8')) {
      if (!detail++) throw new Error('The network connection was lost.');
      return ok({ id: 8 });
    }
    if (!channel++) return new Response(null, { status: 502 });
    return ok({ id: 1 });
  });
  const [trip, profile] = await Promise.all([
    x.api.getTrip(8),
    x.api.creatorProfile(1),
  ]);
  assert.equal(trip.id, 8);
  assert.equal(profile.id, 1);
  assert.equal(detail, 2);
  assert.equal(channel, 2);
  assert.equal(await x.store.read(), saved);
  assert.equal(x.invalidations(), 0);
});

test('로컬 서버가 꺼져 있어도 대기를 종료하고 채널과 여행 조회만 한 차례 더 요청한다', async (t) => {
  const api = createPathTripClient({ baseUrl: 'http://pathtrip.local:3113' });
  const counts = new Map();
  t.mock.method(global, 'fetch', async (path) => {
    counts.set(path, (counts.get(path) ?? 0) + 1);
    throw new TypeError('Network request failed');
  });
  await Promise.all(
    [
      api.getTrip(7),
      api.creatorPosts('following'),
      api.creatorPeople(1, 'followers'),
    ].map((p) =>
      assert.rejects(p, { code: 'NETWORK_UNAVAILABLE', message: /Mac/ })
    )
  );
  assert.deepEqual([...counts.values()], [2, 2, 2]);
  await assert.rejects(api.publishPost({}));
  await assert.rejects(api.addPlaces(7, []));
  assert.deepEqual([...counts.values()], [2, 2, 2, 1, 1]);
});

test('여행 상세 조회의 시간 제한이 지나면 요청을 중단하고 재시도에도 별도 제한을 둔다', async (t) => {
  const api = createPathTripClient({ baseUrl: url });
  const signals = [];
  const delays = [];
  t.mock.method(global, 'setTimeout', (cb, ms) => {
    delays.push(ms);
    queueMicrotask(cb);
  });
  t.mock.method(
    global,
    'fetch',
    (_path, { signal }) =>
      new Promise((_, reject) => {
        signals.push(signal);
        signal.addEventListener('abort', () => reject(new Error('cancelled')));
      })
  );
  await assert.rejects(api.getTrip(3), {
    code: 'REQUEST_TIMEOUT',
    message: /서버 응답/,
  });
  assert.deepEqual(delays, [6000, 400, 6000]);
  assert.ok(signals.every((s) => s.aborted));
  assert.notEqual(signals[0], signals[1]);
});

test('권한·삭제·요청 한도와 외부 주소 조회는 네트워크 재시도 대상에서 제외한다', async (t) => {
  const api = createPathTripClient({ baseUrl: url });
  let count = 0,
    status;
  t.mock.method(global, 'fetch', async () => {
    count++;
    return new Response(null, { status });
  });
  for (status of [401, 403, 404, 429])
    await assert.rejects(api.getTrip(7), { status });
  status = 503;
  await assert.rejects(api.pinAddress({ latitude: 37.4, longitude: 126.6 }), {
    status,
  });
  assert.equal(count, 5);
});

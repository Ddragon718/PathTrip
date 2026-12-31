import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const { outputText } = ts.transpileModule(
  readFileSync('apps/mobile/lib/offline-trips.ts', 'utf8'),
  {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }
);
const { createOfflineTrips } = await import(
  'data:text/javascript;charset=utf-8,' + encodeURIComponent(outputText)
);
function mount() {
  const data = new Map([
    [
      'login',
      JSON.stringify({ sessionId: 'session-a', refreshToken: 'do-not-copy' }),
    ],
  ]);
  const store = {
    getItemAsync: async (key) => data.get(key) ?? null,
    setItemAsync: async (key, value) => {
      data.set(key, value);
    },
    deleteItemAsync: async (key) => {
      data.delete(key);
    },
  };
  const start = () => createOfflineTrips(store, 'login');
  return { data, store, start, cache: start() };
}
const trip = {
  id: 1,
  title: '겨울 바다',
  region: '경주',
  startDate: '2027-01-01',
  endDate: '2027-01-02',
  days: [{ day: 2, startMinute: 540, originId: 2 }],
  places: [
    {
      id: 2,
      name: '촬영 포인트',
      address: '경주시 해변로',
      latitude: 37,
      longitude: 127,
      accessNote: '🚏 해변 쪽 입구로 이동하세요. '.repeat(90),
      visitDay: 2,
      reservationMinute: 610,
      stayTimeMinutes: 30,
    },
    {
      id: 3,
      name: 'google-name',
      googlePlaceId: 'provider-id',
      address: 'google-address',
    },
  ],
};
const route = {
  id: 4,
  name: '추천 동선',
  totalDistanceMeters: 3500,
  totalMoveTimeMinutes: 15,
  places: [{ placeId: 2, estimatedArrivalTime: '2027-01-02T01:10:00Z' }],
};

test('앱 재실행 후 주소·예약·핀 설명·동선을 복원하고 Google 데이터·좌표·인증정보는 복사하지 않는다', async () => {
  const { cache, start, data } = mount();
  await cache.bind(7, [trip]);
  await cache.remember(7, trip);
  await cache.routes(7, 1, [route]);
  const [saved] = await start().recent();
  assert.equal(saved.places[0].accessNote, trip.places[0].accessNote);
  assert.equal(saved.places[0].address, trip.places[0].address);
  assert.equal(saved.places[0].reservationMinute, 610);
  assert.deepEqual(saved.days, trip.days);
  assert.equal(saved.routes[0].stops[0].id, 2);
  for (const [key, value] of data) {
    if (key === 'login') continue;
    assert.ok(Buffer.byteLength(value) < 2048);
    assert.doesNotMatch(
      value,
      /google-|provider-id|latitude|longitude|do-not-copy/
    );
  }
  await cache.remember(7, { ...trip, places: [] });
  assert.deepEqual((await cache.recent(7))[0].routes, []);
});

test('세션과 계정이 일치할 때만 열며 로그아웃과 늦은 응답이 겹쳐도 자료를 남기지 않는다', async () => {
  const { cache, start, data } = mount();
  await cache.bind(7, [trip]);
  await cache.remember(7, trip);
  assert.deepEqual(await cache.recent(9), []);
  data.set('login', JSON.stringify({ sessionId: 'session-b' }));
  assert.deepEqual(await start().recent(), []);
  await cache.bind(9, [trip]);
  await cache.remember(7, trip);
  assert.deepEqual(await cache.recent(9), []);
  await Promise.all([
    cache.remember(9, trip),
    cache.clear(),
    cache.remember(9, trip),
  ]);
  assert.deepEqual([...data.keys()], ['login']);
});

test('최근 다섯 건만 유지하고 여행 삭제와 다음 로그인 시 서버 목록을 반영한다', async () => {
  const { cache } = mount();
  await cache.bind(7, []);
  for (let id = 1; id <= 6; id++) await cache.remember(7, { ...trip, id });
  assert.deepEqual(
    (await cache.recent()).map((t) => t.id),
    [6, 5, 4, 3, 2]
  );
  await cache.remove(7, 5);
  await cache.routes(7, 5, [route]);
  assert.deepEqual(
    (await cache.recent()).map((t) => t.id),
    [6, 4, 3, 2]
  );
  await cache.bind(7, [{ id: 4 }]);
  assert.deepEqual(
    (await cache.recent()).map((t) => t.id),
    [4]
  );
});

test('저장 중 중단되면 이전 일정을 유지하고 로그아웃으로 미완성 조각까지 지운다', async () => {
  const { cache, data, store } = mount();
  await cache.bind(7, [trip]);
  await cache.remember(7, trip);
  const write = store.setItemAsync;
  store.setItemAsync = async (key, value) => {
    if (key === 'pathtrip-recent-v1') throw new Error('interrupted');
    await write(key, value);
  };
  await cache.remember(7, { ...trip, title: '변경' });
  assert.equal((await cache.recent())[0].title, trip.title);
  await cache.clear();
  assert.deepEqual([...data.keys()], ['login']);
});
test('일부 페이지만 불러왔을 때 다른 페이지의 저장본을 지우지 않는다', async () => {
  const { cache } = mount();
  await cache.bind(7, [trip]);
  await cache.remember(7, trip);
  await cache.bind(7, [], true);
  assert.equal((await cache.recent(7)).length, 1);
  await cache.bind(7, [], false);
  assert.equal((await cache.recent(7)).length, 0);
});

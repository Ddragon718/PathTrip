import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import test from 'node:test';
import assert from 'node:assert/strict';
import { env } from '../../dist/config/env.js';
import { createApp } from '../../dist/app.js';
import { prisma } from '../../dist/lib/prisma.js';
import { createPathTripClient } from '../../packages/api-client/dist/index.js';

test('여러 장소는 소유자 승인 후 한 번만 저장하고 유효하지 않은 요청은 전체 거절한다', async (t) => {
  const db = new URL(env.DATABASE_URL);
  assert.ok(
    env.NODE_ENV === 'development' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(db.hostname) &&
      !db.searchParams.has('host')
  );
  const server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = 'http://127.0.0.1:' + server.address().port;
  const accounts = [];
  t.after(async () => {
    server.close();
    await prisma.user.deleteMany({ where: { id: { in: accounts } } });
    await prisma.$disconnect();
  });
  const guest = createPathTripClient({ baseUrl });
  async function member() {
    const email = randomUUID() + '@example.test';
    const password = randomUUID() + '☆';
    const user = await guest.signup({
      email,
      password,
      nickname: email.slice(0, 20),
    });
    accounts.push(user.id);
    const { accessToken } = await guest.login({ email, password });
    return createPathTripClient({ baseUrl, getAccessToken: () => accessToken });
  }
  const owner = await member();
  const other = await member();

  const trip = await prisma.trip.create({
    data: {
      userId: accounts[0],
      title: '테스트',
      region: '인천',
      startDate: new Date(),
      endDate: new Date(),
    },
  });
  const a = {
    name: '공원',
    latitude: 37.3,
    longitude: 126.6,
    category: 'TOURIST_SPOT',
  };
  const b = {
    ...a,
    name: '카페',
    address: '카페 주소',
    category: 'CAFE',
    stayTimeMinutes: 30,
  };
  const c = { ...b, longitude: 126.7 };
  const add = (places) => owner.addPlaces(trip.id, places);
  await assert.rejects(guest.addPlaces(trip.id, [a]), { status: 401 });
  await assert.rejects(other.addPlaces(trip.id, [a]), { status: 403 });
  for (const invalid of [
    [],
    [a, { ...b, latitude: 91 }],
    [a, { ...b, googlePlaceId: 'test' }],
    [a, { ...c, tripId: trip.id }],
    Array(501).fill(a),
  ]) {
    await assert.rejects(add(invalid), { status: 400 });
  }
  assert.equal((await owner.getTrip(trip.id)).places.length, 0);
  const batch = [a, b, { ...a, name: ' 공원 ', category: 'ETC' }, c];
  const [first, retry] = await Promise.all([add(batch), add(batch)]);
  assert.deepEqual([first.addedCount, retry.addedCount].sort(), [0, 3]);
  assert.deepEqual(first.places, retry.places);
  assert.deepEqual(
    first.places.map((p) => [p.name, p.stayTimeMinutes]),
    [
      ['공원', 60],
      ['카페', 30],
      ['카페', 30],
    ]
  );
  assert.deepEqual((await owner.getTrip(trip.id)).places, first.places);
  assert.equal(
    (await owner.history('travel')).items.filter((r) => r.action === 'PLACE')
      .length,
    3
  );
  await owner.deletePlace(first.places[0].id);
  assert.equal((await add([a, b])).addedCount, 1);
  await prisma.trip.update({
    where: { id: trip.id },
    data: { destinationType: 'INTERNATIONAL' },
  });
  await assert.rejects(add([a]), { status: 400 });
});

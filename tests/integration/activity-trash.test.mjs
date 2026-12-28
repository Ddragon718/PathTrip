import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import test from 'node:test';
import assert from 'node:assert/strict';
import { env } from '../../dist/config/env.js';
import { createApp } from '../../dist/app.js';
import { prisma } from '../../dist/lib/prisma.js';
import { purgeExpiredHistory } from '../../dist/modules/users/history.repository.js';
import { createPathTripClient } from '../../packages/api-client/dist/index.js';

test('활동 기록만 30일 보관 후 영구 삭제하며 만료 전 복원과 계정별 권한을 보장한다', async (t) => {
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
      title: '테스트 여행',
      region: '제주',
      startDate: new Date(),
      endDate: new Date(),
      places: {
        create: {
          name: '테스트 카페',
          category: 'CAFE',
          latitude: 33,
          longitude: 126,
        },
      },
      routes: { create: { totalDistanceMeters: 1, totalMoveTimeMinutes: 2 } },
    },
  });
  await assert.rejects(guest.deleteHistory('travel', 1), { status: 401 });
  await assert.rejects(owner.deleteHistory('travel', -1), { status: 400 });
  await assert.rejects(owner.deleteHistory('unknown', 1), { status: 400 });
  const day = 86400000;
  for (const kind of ['travel', 'account']) {
    const model = kind === 'travel' ? prisma.travelEvent : prisma.accountEvent;
    const list = async (api, trash = false) =>
      (await api.history(kind, 1, trash)).items;
    const entries = await list(owner);
    assert.equal(entries.length, kind === 'travel' ? 3 : 1);
    for (const { id } of entries) {
      await assert.rejects(other.deleteHistory(kind, id), { status: 404 });
      const before = Date.now();
      const { purgeAt } = await owner.deleteHistory(kind, id);
      assert.ok(
        Date.parse(purgeAt) >= before + 30 * day &&
          Date.parse(purgeAt) <= Date.now() + 30 * day
      );
      await assert.rejects(owner.deleteHistory(kind, id), { status: 404 });
      await assert.rejects(other.restoreHistory(kind, id), { status: 404 });
      assert.deepEqual(await list(other, true), []);
      assert.equal((await list(owner, true))[0].purgeAt, purgeAt);
      assert.ok(!(await list(owner)).some((row) => row.id === id));
      await model.update({
        where: { id },
        data: { purgeAt: new Date(Date.now() + day) },
      });
      await purgeExpiredHistory();
      assert.deepEqual(await owner.restoreHistory(kind, id), { purgeAt: null });
      assert.ok((await list(owner)).some((row) => row.id === id));
      await owner.deleteHistory(kind, id);
      await model.update({ where: { id }, data: { purgeAt: new Date() } });
      assert.deepEqual(await list(owner, true), []);
      await assert.rejects(owner.restoreHistory(kind, id), { status: 404 });
      await purgeExpiredHistory();
      assert.equal(await model.findUnique({ where: { id } }), null);
    }
    assert.deepEqual(await list(owner), []);
  }
  const original = await prisma.trip.findUniqueOrThrow({
    where: { id: trip.id },
    include: { places: true, routes: true },
  });
  assert.equal(original.deletedAt, null);
  assert.equal(original.places[0].name, '테스트 카페');
  assert.equal(original.routes.length, 1);
  await prisma.trip.update({
    where: { id: trip.id },
    data: { title: '여행 수정' },
  });
  assert.deepEqual((await owner.history('travel')).items, []);
});

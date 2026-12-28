import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import test from 'node:test';
import assert from 'node:assert/strict';
import { env } from '../../dist/config/env.js';
import { createApp } from '../../dist/app.js';
import { prisma } from '../../dist/lib/prisma.js';
import { createPathTripClient } from '../../packages/api-client/dist/index.js';

test('인천 실도로의 차량·도보 경로, 재탐색, 소유권과 초 단위 저장', async (t) => {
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
    await prisma.$transaction([
      prisma.route.deleteMany({
        where: { trip: { userId: { in: accounts } } },
      }),
      prisma.user.deleteMany({ where: { id: { in: accounts } } }),
    ]);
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
  const { places } = await owner.addPlaces(
    trip.id,
    [
      [126.7052, 37.4562],
      [126.6811, 37.4645],
      [126.6995, 37.4504],
    ].map(([longitude, latitude], i) => ({
      longitude,
      latitude,
      name: '인천 ' + i,
      category: 'CAFE',
      stayTimeMinutes: 10,
    }))
  );
  const origin = { latitude: 37.4562, longitude: 126.7052 };
  const target = { placeId: places[1].id, transportType: 'CAR', origin };
  await assert.rejects(other.navigate(trip.id, target), { status: 403 });
  await assert.rejects(guest.navigate(trip.id, target), { status: 401 });
  await assert.rejects(
    owner.navigate(trip.id, { ...target, placeId: 2147483647 }),
    { status: 404 }
  );
  const bus = { ...target, transportType: 'BUS' };
  await assert.rejects(other.transit(trip.id, bus), { status: 403 });
  await assert.rejects(guest.transit(trip.id, bus), { status: 401 });
  await assert.rejects(owner.transit(trip.id, target), { status: 400 });
  if (existsSync('temp/routing/transit.json')) {
    const transitOrigin = { latitude: 37.4562, longitude: 126.7531 };
    const { places: extra } = await owner.addPlaces(trip.id, [
      {
        ...transitOrigin,
        name: '인천대공원',
        category: 'TOURIST_SPOT',
        stayTimeMinutes: 10,
      },
    ]);
    for (const mode of ['BUS', 'SUBWAY', 'MIXED']) {
      const plan = await owner.transit(trip.id, {
        origin,
        placeId: extra[0].id,
        transportType: mode,
      });
      assert.deepEqual(
        [...new Set(plan.rides.map((r) => r.mode))].sort(),
        mode === 'MIXED' ? ['BUS', 'SUBWAY'] : [mode]
      );
      assert.equal(plan.walks.length, plan.rides.length + 1);
      assert.ok(plan.walks[0].points.length > 1);
      assert.ok(plan.walks.at(-1).points.length > 1);
      assert.ok(
        plan.rides.every((r) => r.from.name && r.to.name && r.direction)
      );
    }
    await owner.deletePlace(extra[0].id);
  }
  const car = await owner.navigate(trip.id, target);
  const walk = await owner.navigate(trip.id, {
    ...target,
    transportType: 'WALK',
  });
  assert.ok(walk.durationSeconds > car.durationSeconds);
  assert.notDeepEqual(car.points, walk.points);
  const reroute = await owner.navigate(trip.id, {
    ...target,
    origin: { latitude: 37.4504, longitude: 126.6995 },
  });
  assert.notDeepEqual(car.points[0], reroute.points[0]);
  for (const transportType of ['CAR', 'WALK', 'BICYCLE']) {
    const route = await owner.recommendRoute(trip.id, {
      transportType,
      optimizationType: 'TIME',
      startTime: new Date().toISOString(),
    });
    assert.equal(route.legs.length, 2);
    for (const section of route.legs) {
      assert.ok(section.points.length > 2);
      assert.equal(section.steps.at(-1).sign, 4);
      assert.ok(section.steps.some((s) => /[가-힣]/.test(s.text)));
    }
    assert.equal(
      route.totalMoveTimeSeconds,
      route.legs.reduce((n, s) => n + s.durationSeconds, 0)
    );
    await owner.saveRoute(trip.id, {
      transportType,
      optimizationType: 'TIME',
      totalDistanceMeters: route.totalDistanceMeters,
      totalMoveTimeSeconds: route.totalMoveTimeSeconds,
      totalMoveTimeMinutes: route.totalMoveTimeMinutes,
      places: route.recommendedPlaces.map(({ name, ...p }) => p),
    });
    const saved = (await owner.listRoutes(trip.id))[0];
    assert.equal(saved.transportType, transportType);
    assert.equal(saved.totalMoveTimeSeconds, route.totalMoveTimeSeconds);
    assert.equal(
      saved.places[1].moveTimeFromPreviousSeconds,
      route.legs[0].durationSeconds
    );
  }
});

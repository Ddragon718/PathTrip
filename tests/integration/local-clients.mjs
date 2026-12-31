import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createApp } from '../../dist/app.js';
import { prisma } from '../../dist/lib/prisma.js';
import { createPathTripClient } from '../../packages/api-client/dist/index.js';

// Exercise the public HTTP contract on loopback with fresh accounts only.
export async function withLocalClients(run) {
  const db = new URL(process.env.DATABASE_URL);
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(db.hostname));
  assert.equal(process.env.ALLOW_LOCAL_DB_TESTS, 'true');
  const server = createApp().listen(0, '127.0.0.1');
  const emails = [];
  try {
    await once(server, 'listening');
    const baseUrl = 'http://127.0.0.1:' + server.address().port;
    async function account() {
      const nickname = 'pt' + randomUUID().slice(0, 12);
      const email = nickname + '@example.test';
      const password = randomUUID() + '1A!';
      const guest = createPathTripClient({ baseUrl });
      await guest.signup({ email, password, nickname });
      emails.push(email);
      const { user, accessToken } = await guest.login({ email, password });
      const api = createPathTripClient({
        baseUrl,
        getAccessToken: () => accessToken,
      });
      return { user, api, deleteFixture: () => api.deleteAccount(password) };
    }
    const owner = await account();
    const other = await account();
    const { tripId } = await owner.api.createTrip({
      title: '비공개 여행 제목',
      region: '인천',
      startDate: '2027-01-10',
      endDate: '2027-01-11',
    });
    const { places } = await owner.api.addPlaces(
      tripId,
      ['공원', '카페', '바다'].map((name, i) => ({
        name,
        category: 'CAFE',
        latitude: 37.42 + i / 100,
        longitude: 126.69,
        address: '비공개 상세 주소',
      }))
    );
    await run({ baseUrl, owner, other, tripId, places, account });
  } finally {
    server.close();
    // RoutePlace restricts deletion of its place until the route has gone.
    const fixtures = { email: { in: emails } };
    await prisma.$transaction([
      prisma.route.deleteMany({ where: { trip: { user: fixtures } } }),
      prisma.user.deleteMany({ where: fixtures }),
    ]);
    await prisma.$disconnect();
  }
}

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { createPathTripClient } from '../../packages/api-client/dist/index.js';
import { createApp } from '../../dist/app.js';
import { env } from '../../dist/config/env.js';
import { prisma } from '../../dist/lib/prisma.js';

test('짧은 JWT가 만료되고 앱을 재시작해도 로그인 한 번으로 내 여행을 복구한다', async (t) => {
  const db = new URL(env.DATABASE_URL);
  assert.ok(
    env.NODE_ENV === 'development' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(db.hostname) &&
      !db.searchParams.has('host')
  );
  const server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = 'http://127.0.0.1:' + server.address().port;
  const email = randomUUID() + '@example.test',
    password = randomUUID() + '☆';
  const guest = createPathTripClient({ baseUrl });
  const { id: userId } = await guest.signup({
    email,
    password,
    nickname: email.slice(0, 20),
  });
  const lifetime = env.ACCESS_EXPIRES_IN;
  t.after(async () => {
    env.ACCESS_EXPIRES_IN = lifetime;
    server.close();
    await prisma.user.delete({ where: { id: userId } });
    await prisma.$disconnect();
  });
  let key = null;
  const store = {
    client: 'mobile',
    async read() {
      return key;
    },
    async write(v) {
      key = v;
    },
    async clear() {
      key = null;
    },
  };
  const connect = () => createPathTripClient({ baseUrl, sessionStore: store });
  const phone = connect();
  env.ACCESS_EXPIRES_IN = '1s';
  const { accessToken } = await phone.login({ email, password });
  env.ACCESS_EXPIRES_IN = lifetime;
  await delay(1050);
  const stale = createPathTripClient({
    baseUrl,
    getAccessToken: () => accessToken,
  });
  await assert.rejects(stale.me(), { status: 401 });
  const [user, trips] = await Promise.all([phone.me(), phone.listTrips()]);
  assert.equal(user.id, userId);
  assert.equal(trips.items.length, 0);
  const reboot = connect();
  assert.equal(await reboot.restoreSession(), true);
  assert.equal((await reboot.me()).id, userId);
  assert.equal(
    await prisma.accountEvent.count({ where: { userId, action: 'LOGIN' } }),
    1
  );
  assert.equal(await reboot.logout(), true);
  assert.equal(await connect().restoreSession(), false);
  await assert.rejects(phone.me(), { status: 401 });
});

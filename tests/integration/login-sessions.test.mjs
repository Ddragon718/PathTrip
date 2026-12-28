import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { createApp } from '../../dist/app.js';
import { env } from '../../dist/config/env.js';
import { prisma } from '../../dist/lib/prisma.js';
import { createPathTripClient } from '../../packages/api-client/dist/index.js';

const day = 86400000;
test('기기별 로그인 연장, 웹 쿠키, 로그아웃 및 비밀번호 변경에 따른 전체 폐기', async (t) => {
  const db = new URL(env.DATABASE_URL);
  assert.ok(
    env.NODE_ENV === 'development' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(db.hostname) &&
      !db.searchParams.has('host')
  );
  const server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = 'http://127.0.0.1:' + server.address().port;
  const guest = createPathTripClient({ baseUrl });
  const email = randomUUID() + '@example.test',
    password = randomUUID() + '☆';
  const { id: userId } = await guest.signup({
    email,
    password,
    nickname: email.slice(0, 20),
  });
  t.after(async () => {
    server.close();
    await prisma.user.delete({ where: { id: userId } });
    await prisma.$disconnect();
  });
  const login = { email, password };
  const origin = env.CLIENT_URL.split(',')[0].trim();
  const post = (path, body, client = 'mobile', headers = {}) =>
    fetch(baseUrl + '/api/v1/auth/' + path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-PathTrip-Client': client,
        ...headers,
      },
      body: JSON.stringify(body),
    });
  const getUser = (token) =>
    fetch(baseUrl + '/api/v1/users/me', {
      headers: { Authorization: 'Bearer ' + token },
    }).then((r) => r.status);
  const data = async (res) => {
    assert.equal(res.status, 200);
    return (await res.json()).data;
  };
  const mobile = await data(await post('login', login));
  const { sessionId, refreshToken } = mobile;
  const input = { sessionId, refreshToken };
  const sessions = prisma.loginSession;
  const where = { id: sessionId };
  const stored = await sessions.findUniqueOrThrow({ where });
  assert.ok(stored.expiresAt.getTime() > Date.now() + 30 * day - 30000);
  assert.notEqual(stored.tokenHash, refreshToken);
  assert.equal(await getUser(mobile.accessToken), 200);

  const browser = await post('login', login, 'web', { origin });
  const web = await data(browser);
  assert.equal(web.refreshToken, undefined);
  const set = browser.headers.get('set-cookie');
  assert.match(set, /HttpOnly/i);
  assert.match(set, /SameSite=Strict/i);
  assert.match(set, /Max-Age=2592000/);
  assert.match(set, /Path=\/api\/v1\/auth/);
  const cookie = set.split(';')[0];
  const webInput = { sessionId: web.sessionId };
  const webHeaders = { cookie, origin };
  assert.equal(
    (
      await post('refresh', webInput, 'web', {
        cookie,
        origin: 'https://unrelated.invalid',
      })
    ).status,
    403
  );
  assert.equal(
    (await post('refresh', webInput, 'web', { origin })).status,
    401
  );
  assert.equal(
    (await post('refresh', webInput, 'mobile', { cookie })).status,
    401
  );
  assert.equal((await post('refresh', input, 'web', webHeaders)).status, 401);
  assert.equal(
    (await post('refresh', { ...input, sessionId: web.sessionId })).status,
    401
  );
  const refreshedWeb = await post('refresh', webInput, 'web', webHeaders);
  assert.match(refreshedWeb.headers.get('set-cookie'), /Max-Age=2592000/);
  const webAccess = (await data(refreshedWeb)).accessToken;
  assert.equal(await getUser(webAccess), 200);

  // Advance the stored deadline without changing the host's clock.
  await sessions.update({
    where,
    data: { expiresAt: new Date(Date.now() + 5000) },
  });
  const renewed = await data(await post('refresh', input));
  const extended = await sessions.findUniqueOrThrow({ where });
  assert.ok(extended.expiresAt.getTime() > Date.now() + 30 * day - 30000);
  assert.equal(await getUser(renewed.accessToken), 200);
  assert.equal(
    await prisma.accountEvent.count({ where: { userId, action: 'LOGIN' } }),
    2
  );
  assert.equal((await post('logout', input)).status, 204);
  assert.equal((await post('logout', input)).status, 204);
  assert.equal((await post('refresh', input)).status, 401);
  assert.equal(await getUser(mobile.accessToken), 401);
  assert.equal(await getUser(renewed.accessToken), 401);
  assert.equal(await getUser(webAccess), 200);

  const expired = await data(await post('login', login));
  await sessions.update({
    where: { id: expired.sessionId },
    data: { expiresAt: new Date(Date.now() - 1) },
  });
  assert.equal(await getUser(expired.accessToken), 401);
  assert.equal(
    (
      await post('refresh', {
        sessionId: expired.sessionId,
        refreshToken: expired.refreshToken,
      })
    ).status,
    401
  );

  const other = await data(await post('login', login));
  const client = createPathTripClient({
    baseUrl,
    getAccessToken: () => other.accessToken,
  });
  await client.changePassword({
    currentPassword: password,
    password: randomUUID() + '☆',
  });
  assert.equal(await sessions.count({ where: { userId } }), 0);
  assert.equal(await getUser(other.accessToken), 401);
  assert.equal(await getUser(web.accessToken), 401);
  assert.equal(
    (await post('refresh', webInput, 'web', webHeaders)).status,
    401
  );
  assert.equal(
    (
      await post('refresh', {
        sessionId: other.sessionId,
        refreshToken: other.refreshToken,
      })
    ).status,
    401
  );
});

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import test from 'node:test';
import { createApp } from '../../dist/app.js';
import { env } from '../../dist/config/env.js';
import { prisma } from '../../dist/lib/prisma.js';
import { recoveryMail } from '../../dist/modules/auth/recovery.mail.js';
import { createPathTripClient } from '../../packages/api-client/dist/index.js';

test('로컬 계정 복구에서 발송 제한, 만료, 동시 소비와 기존 세션 폐기를 검증한다', async (t) => {
  const db = new URL(env.DATABASE_URL);
  assert.ok(
    env.NODE_ENV === 'development' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(db.hostname) &&
      !db.searchParams.has('host')
  );
  env.RECOVERY_DELIVERY = 'local';
  const server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = 'http://127.0.0.1:' + server.address().port;
  const email = 'check-' + randomUUID() + '@example.test';
  const nickname = email.slice(0, 24);
  const password = randomUUID() + '☆';
  const nextPassword = randomUUID() + '☆';
  let token;
  const api = createPathTripClient({ baseUrl, getAccessToken: () => token });
  const mail = [];
  t.mock.method(recoveryMail, 'send', async (to, subject, body) =>
    mail.push({ to, subject, body })
  );
  t.after(async () => {
    server.close();
    await prisma.user.deleteMany({ where: { email, nickname } });
    await prisma.$disconnect();
  });
  await assert.rejects(api.signup({ email, nickname, password: 'nosymbols' }), {
    status: 400,
  });
  await api.signup({ email, nickname, password });
  await assert.rejects(api.signup({ email, nickname, password }), {
    code: 'EMAIL_ALREADY_EXISTS',
  });
  const persistent = await fetch(baseUrl + '/api/v1/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-PathTrip-Client': 'mobile',
    },
    body: JSON.stringify({ email, password }),
  });
  const { accessToken, sessionId, refreshToken } = (await persistent.json())
    .data;
  token = accessToken;
  assert.equal((await api.me()).nickname, nickname);
  const received = async (count) => {
    for (let i = 0; i < 100 && mail.length < count; i++)
      await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(mail.length, count);
    assert.equal(mail[count - 1].to, email);
    return mail[count - 1].body;
  };
  assert.deepEqual(
    await api.findId({
      nickname: nickname.toUpperCase(),
      emailPrefix: 'check-',
    }),
    {
      delivery: 'local',
    }
  );
  assert.ok((await received(1)).includes(email));
  const response = await api.requestPasswordReset(email);
  assert.deepEqual(response, { delivery: 'local' });
  assert.deepEqual(
    await api.requestPasswordReset('missing-' + email),
    response
  );
  const code = (await received(2)).match(/\d{8}/)[0];
  await api.requestPasswordReset(email);
  const reset = (number) =>
    api.resetPassword({ email, code: number, password: nextPassword });
  const invalid = { code: 'INVALID_RESET_CODE' };
  for (let i = 0; i < 5; i++)
    await assert.rejects(
      reset(code === '11111111' ? '22222222' : '11111111'),
      invalid
    );
  await assert.rejects(reset(code), invalid);
  assert.equal(mail.length, 2);
  await prisma.user.update({
    where: { email },
    data: { resetExpiresAt: new Date(0), resetAttempts: 0 },
  });
  await assert.rejects(reset(code), invalid);
  await api.requestPasswordReset(email);
  const fresh = (await received(3)).match(/\d{8}/)[0];
  const results = await Promise.allSettled([reset(fresh), reset(fresh)]);
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(
    results.find((r) => r.status === 'rejected').reason.code,
    invalid.code
  );
  await assert.rejects(reset(fresh), invalid);
  await assert.rejects(api.me(), { status: 401 });
  const renewal = await fetch(baseUrl + '/api/v1/auth/refresh', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-PathTrip-Client': 'mobile',
    },
    body: JSON.stringify({ sessionId, refreshToken }),
  });
  assert.equal(renewal.status, 401);
  await assert.rejects(api.login({ email, password }), { status: 401 });
  token = (await api.login({ email, password: nextPassword })).accessToken;
  assert.equal((await api.me()).email, email);
  assert.deepEqual(
    (await api.history('account')).items.map((item) => item.action),
    ['LOGIN', 'PASSWORD_RESET', 'LOGIN']
  );
});

import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import test from 'node:test';
import assert from 'node:assert/strict';
import { env } from '../../dist/config/env.js';
import { createApp } from '../../dist/app.js';
import { prisma } from '../../dist/lib/prisma.js';
import { createPathTripClient } from '../../packages/api-client/dist/index.js';

test('마이페이지는 본인 기록만 표시하고 프로필 저장과 비밀번호 변경 이력을 보관한다', async (t) => {
  const db = new URL(env.DATABASE_URL);
  assert.ok(
    env.NODE_ENV === 'development' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(db.hostname) &&
      !db.searchParams.has('host')
  );
  const server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = 'http://127.0.0.1:' + server.address().port;
  const email = randomUUID() + '@example.test';
  const other = randomUUID() + '@example.test';
  const password = randomUUID() + '☆';
  const replacement = randomUUID() + '@';
  let token;
  const api = createPathTripClient({ baseUrl, getAccessToken: () => token });
  t.after(async () => {
    server.close();
    await prisma.user.deleteMany({ where: { email: { in: [email, other] } } });
    await prisma.$disconnect();
  });
  await assert.rejects(api.history('account'), { status: 401 });
  const nickname = 'Path' + email.slice(0, 12);
  const occupied = 'Trip' + other.slice(0, 12);
  const user = await api.signup({ email, nickname, password });
  assert.equal(user.nicknameKey, undefined);
  const conflict = { status: 409, code: 'NICKNAME_ALREADY_EXISTS' };
  await assert.rejects(
    api.signup({
      email: other,
      nickname: ' Ｐ' + nickname.slice(1).toUpperCase() + ' ',
      password,
    }),
    conflict
  );
  await api.signup({ email: other, nickname: occupied, password });
  token = (await api.login({ email, password })).accessToken;
  const input = { nickname: '여행' + nickname, avatar: 'camera' };
  await assert.rejects(
    api.updateProfile({ ...input, nickname: occupied.toLowerCase() }),
    conflict
  );
  assert.equal((await api.me()).nickname, nickname);
  await assert.rejects(api.updateProfile({ ...input, role: 'ADMIN' }), {
    status: 400,
  });
  await assert.rejects(api.updateProfile({ ...input, avatar: 'unknown' }), {
    status: 400,
  });
  const updated = await api.updateProfile(input);
  assert.equal(updated.email, email);
  assert.equal(updated.nickname, input.nickname);
  assert.equal((await api.me()).avatar, 'camera');
  assert.equal(updated.passwordHash, undefined);
  await api.updateProfile(input);
  assert.deepEqual(
    (await api.history('account')).items.map((item) => item.action),
    ['PROFILE_UPDATED', 'LOGIN']
  );
  const photo =
    'data:image/jpeg;base64,' +
    (
      await sharp({
        create: { width: 400, height: 520, channels: 3, background: '#b7e191' },
      })
        .withExif({ IFD0: { Artist: 'not stored' } })
        .jpeg()
        .toBuffer()
    ).toString('base64');
  const profile = {
    nickname: input.nickname,
    avatar: null,
    profilePhoto: photo,
  };
  for (const invalid of [
    'https://example.test/avatar.jpg',
    'data:image/svg+xml;base64,AAAA',
    'data:image/jpeg;base64,/9j/',
    'x'.repeat(524289),
  ]) {
    await assert.rejects(
      api.updateProfile({ ...profile, profilePhoto: invalid }),
      { status: 400 }
    );
  }
  await assert.rejects(api.updateProfile({ ...profile, avatar: 'tent' }), {
    status: 400,
  });
  assert.equal((await api.me()).avatar, 'camera');
  const saved = await api.updateProfile(profile);
  const metadata = await sharp(
    Buffer.from(saved.profilePhoto.split(',')[1], 'base64')
  ).metadata();
  assert.deepEqual(
    [metadata.format, metadata.width, metadata.height, metadata.exif],
    ['jpeg', 320, 320, undefined]
  );
  const renamed = await api.updateProfile({
    avatar: null,
    nickname: input.nickname + '2',
  });
  assert.equal(renamed.profilePhoto, saved.profilePhoto);
  assert.equal(
    (await api.login({ email, password })).user.profilePhoto,
    saved.profilePhoto
  );
  assert.equal((await api.me()).profilePhoto, saved.profilePhoto);
  assert.equal(
    (await api.updateProfile({ ...profile, profilePhoto: null })).profilePhoto,
    null
  );
  await api.updateProfile(profile);
  assert.equal((await api.updateProfile(input)).profilePhoto, null);
  await prisma.trip.create({
    data: {
      userId: user.id,
      title: '여행 기록',
      region: '제주',
      startDate: new Date(),
      endDate: new Date(),
      places: {
        create: Array.from({ length: 21 }, (_, i) => ({
          name: '보관 ' + i,
          category: 'CAFE',
          latitude: 33,
          longitude: 126,
          deletedAt: i === 0 ? new Date() : null,
        })),
      },
      routes: { create: { totalDistanceMeters: 5, totalMoveTimeMinutes: 2 } },
    },
  });
  const first = await api.history('travel');
  const second = await api.history('travel', 2);
  const all = [...first.items, ...second.items];
  assert.ok(first.hasMore && !second.hasMore);
  assert.equal(all.length, 22);
  assert.equal(new Set(all.map((i) => i.action + i.id)).size, 22);
  assert.ok(!all.some((i) => i.title === '보관 0'));
  assert.ok(all.some((i) => i.action === 'ROUTE'));
  token = (await api.login({ email: other, password })).accessToken;
  assert.deepEqual((await api.history('travel')).items, []);
  assert.deepEqual(
    (await api.history('account')).items.map((i) => i.action),
    ['LOGIN']
  );
  token = (await api.login({ email, password })).accessToken;
  await assert.rejects(
    api.changePassword({ currentPassword: replacement, password }),
    { status: 400 }
  );
  await assert.rejects(
    api.changePassword({ currentPassword: password, password: 'notstrong' }),
    { status: 400 }
  );
  await assert.rejects(
    api.changePassword({ currentPassword: password, password }),
    { status: 400 }
  );
  await api.changePassword({
    currentPassword: password,
    password: replacement,
  });
  await assert.rejects(api.me(), { status: 401 });
  token = (await api.login({ email, password: replacement })).accessToken;
  const events = (await api.history('account')).items;
  assert.equal(events[1].action, 'PASSWORD_CHANGED');
  assert.deepEqual(Object.keys(events[1]).sort(), [
    'action',
    'createdAt',
    'id',
  ]);
});

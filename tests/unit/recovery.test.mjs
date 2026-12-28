import assert from 'node:assert/strict';
import test from 'node:test';
import bcrypt from 'bcrypt';
import { recoveryService } from '../../dist/modules/auth/recovery.service.js';
import {
  recoveryDelivery,
  recoveryMail,
} from '../../dist/modules/auth/recovery.mail.js';
import { recoveryRepository as repo } from '../../dist/modules/auth/recovery.repository.js';
import { env } from '../../dist/config/env.js';

const email = 'member@example.com';
const password = 'unittest☆123';
const invalid = { code: 'INVALID_RESET_CODE' };

test('메일 설정이 없거나 운영·원격 DB에서 로컬 메일함을 요청하면 차단한다', () => {
  const config = {
    ...env,
    NODE_ENV: 'development',
    DATABASE_URL: 'postgresql://localhost/test',
    RECOVERY_DELIVERY: 'local',
  };
  assert.equal(recoveryDelivery(config), 'local');
  for (const options of [
    { NODE_ENV: 'production' },
    { RECOVERY_DELIVERY: 'disabled' },
    { DATABASE_URL: 'postgresql://db.example.org/db' },
    { RECOVERY_DELIVERY: 'smtp', SMTP_HOST: '' },
  ]) {
    assert.throws(() => recoveryDelivery({ ...config, ...options }), {
      code: 'RECOVERY_UNAVAILABLE',
    });
  }
});

test('아이디는 서버가 확인한 주소에만 안내하고 중복 닉네임은 발송하지 않는다', async (t) => {
  const lookup = t.mock.method(
    repo,
    'reminderRecipient',
    async () => undefined
  );
  const send = t.mock.method(recoveryMail, 'send', async () => {});
  await recoveryService.remind({ nickname: '여행자' });
  assert.equal(send.mock.callCount(), 0);
  lookup.mock.mockImplementation(async () => email);
  await recoveryService.remind({ nickname: '여행자', emailPrefix: 'me' });
  assert.equal(send.mock.calls[0].arguments[0], email);
});

test('인증번호는 메일로만 전달하며 틀린 번호는 차감하고 동시 변경 시 하나만 허용한다', async (t) => {
  const issue = t.mock.method(repo, 'issue', async () => true);
  const send = t.mock.method(recoveryMail, 'send', async () => {});
  assert.equal(await recoveryService.request(email), undefined);
  const code = send.mock.calls[0].arguments[2].match(/\d{8}/)[0];
  const resetDigest = issue.mock.calls[0].arguments[1];
  assert.match(resetDigest, /^[0-9a-f]{64}$/);
  const active = t.mock.method(repo, 'activeChallenge', async () => ({
    id: 3,
    resetDigest,
  }));
  const failed = t.mock.method(repo, 'recordFailure', async () => {});
  const consume = t.mock.method(repo, 'consume', async () => false);
  await assert.rejects(
    recoveryService.reset({
      email,
      password,
      code: code === '00000000' ? '00000001' : '00000000',
    }),
    invalid
  );
  assert.equal(failed.mock.callCount(), 1);
  assert.equal(consume.mock.callCount(), 0);
  await assert.rejects(
    recoveryService.reset({ email, password, code }),
    invalid
  );
  consume.mock.mockImplementation(async () => true);
  await recoveryService.reset({ email, password, code });
  const [id, hash, converted] = consume.mock.calls[1].arguments;
  assert.equal(id, 3);
  assert.equal(hash, resetDigest);
  assert.ok(await bcrypt.compare(password, converted));
  active.mock.mockImplementation(async () => null);
  await assert.rejects(
    recoveryService.reset({ email, password, code }),
    invalid
  );
});

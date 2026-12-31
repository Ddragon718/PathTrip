import test from 'node:test';
import assert from 'node:assert/strict';
import { createPathTripClient } from '../../packages/api-client/dist/index.js';

test('계정 요청은 시간 초과 시 중단하고 변경 요청을 자동 재전송하지 않는다', async (t) => {
  const api = createPathTripClient({ baseUrl: 'https://example.test' });
  t.mock.method(globalThis, 'setTimeout', (abort) => queueMicrotask(abort));
  const fetch = t.mock.method(globalThis, 'fetch', async (_url, { signal }) => {
    assert.ok(signal);
    if (signal.aborted) throw signal.reason;
    return new Promise((_, reject) =>
      signal.addEventListener('abort', () => reject(signal.reason))
    );
  });
  for (const task of [
    () =>
      api.signup({
        nickname: '테스트',
        email: 'member@example.test',
        password: 'stub',
      }),
    () => api.requestPasswordReset('member@example.test'),
    () => api.history('account', 1),
    () => api.updateProfile({ nickname: '수정', avatar: null }),
  ]) {
    await assert.rejects(task, { code: 'REQUEST_TIMEOUT' });
  }
  assert.equal(fetch.mock.callCount(), 4);
});

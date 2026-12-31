import assert from 'node:assert/strict';
import test from 'node:test';
import { withLocalClients } from './local-clients.mjs';

test('현재 비밀번호로 본인만 탈퇴하고 저장 동선과 세션을 함께 지운다', () =>
  withLocalClients(async ({ owner, other, tripId, places }) => {
    const { api } = owner;
    await api.saveRoute(tripId, {
      optimizationType: 'MANUAL',
      totalDistanceMeters: 300,
      totalMoveTimeMinutes: 5,
      places: places.map(({ id }, i) => ({ placeId: id, visitOrder: i + 1 })),
    });
    await assert.rejects(api.deleteAccount('wrong-password!'), {
      status: 400,
      code: 'INVALID_CREDENTIALS',
    });
    assert.equal((await api.getTrip(tripId)).id, tripId);
    await owner.deleteFixture();
    await assert.rejects(api.me(), { status: 401 });
    assert.equal((await other.api.me()).id, other.user.id);
  }));

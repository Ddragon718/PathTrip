import assert from 'node:assert/strict';
import test from 'node:test';
import { withLocalClients } from './local-clients.mjs';

const missing = { status: 404, code: 'TRIP_NOT_FOUND' };

test('삭제 보관함은 계정마다 분리하고 해외 여행·장소를 함께 복원한다', () =>
  withLocalClients(async ({ baseUrl, owner, other, tripId, places }) => {
    const { api } = owner;
    const trash = baseUrl + '/api/v1/trips/trash';
    assert.equal((await fetch(trash)).status, 401);
    await assert.rejects(api.listDeletedTrips(0), { status: 400 });
    await assert.rejects(api.restoreTrip(0), { status: 400 });
    await assert.rejects(api.restoreTrip(tripId), missing);
    await api.updateTrip(tripId, { destinationType: 'INTERNATIONAL' });
    const before = await api.getTrip(tripId);
    const { tripId: second } = await api.createTrip({
      title: '지난 여행',
      region: '제주',
      startDate: '2025-01-01',
      endDate: '2025-01-02',
    });
    await api.deleteTrip(tripId);
    await api.deleteTrip(second);
    assert.equal((await api.listTrips()).meta.total, 0);
    await assert.rejects(api.getTrip(tripId), missing);
    assert.equal((await other.api.listDeletedTrips()).meta.total, 0);
    await assert.rejects(other.api.restoreTrip(tripId), missing);
    const first = await api.listDeletedTrips(1, 1);
    assert.equal(first.meta.totalPages, 2);
    assert.equal(first.items[0].id, second);
    const {
      items: [item],
    } = await api.listDeletedTrips(2, 1);
    assert.equal(item.id, tripId);
    assert.equal(item.destinationType, 'INTERNATIONAL');
    assert.equal(item.placeCount, places.length);
    assert.ok(Number.isFinite(Date.parse(item.deletedAt)));
    assert.equal('places' in item, false);
    assert.equal('userId' in item, false);
    const attempts = await Promise.allSettled([
      api.restoreTrip(tripId),
      api.restoreTrip(tripId),
    ]);
    assert.equal(attempts.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(
      attempts.find((r) => r.status === 'rejected').reason.code,
      missing.code
    );
    assert.deepEqual(await api.getTrip(tripId), before);
    const active = await api.listTrips();
    assert.equal(active.meta.total, 1);
    assert.equal('deletedAt' in active.items[0], false);
    assert.equal((await api.listDeletedTrips()).meta.total, 1);
  }));

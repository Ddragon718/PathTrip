import assert from 'node:assert/strict';
import test from 'node:test';
import { withLocalClients } from './local-clients.mjs';

test('국내 장소 순서를 원자적으로 바꾸고 재시도, 동시 수정, 추가, 삭제를 구분한다', () =>
  withLocalClients(async ({ owner: { api }, other, tripId, places }) => {
    const ids = (items) => items.map((p) => p.id);
    const original = ids(places);
    const moved = [...original].reverse();
    await assert.rejects(other.api.reorderPlaces(tripId, original, moved), {
      status: 403,
    });
    await assert.rejects(
      api.reorderPlaces(tripId, original, [...moved.slice(1), 999999]),
      { status: 400 }
    );
    const requests = await Promise.allSettled(
      [moved, [original[1], original[0], original[2]]].map((order) =>
        api.reorderPlaces(tripId, original, order)
      )
    );
    assert.equal(requests.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(
      requests.find((r) => r.status === 'rejected').reason.code,
      'PLACE_ORDER_CHANGED'
    );
    const order = requests.find((r) => r.status === 'fulfilled').value.placeIds;
    await api.reorderPlaces(tripId, original, order);
    const detail = await api.getTrip(tripId);
    assert.equal(detail.hasCustomOrder, true);
    assert.deepEqual(ids(detail.places), order);
    assert.deepEqual(ids(await api.listPlaces(tripId)), order);
    const route = await api.recommendRoute(tripId, {
      optimizationType: 'MANUAL',
      transportType: 'PUBLIC_TRANSIT',
      startTime: new Date().toISOString(),
    });
    assert.deepEqual(
      route.recommendedPlaces.map((p) => p.placeId),
      order
    );
    const added = await api.addPlaces(tripId, [
      { name: '시장', category: 'ETC', latitude: 37.45, longitude: 126.7 },
    ]);
    assert.deepEqual(ids(added.places).slice(0, 3), order);
    await assert.rejects(api.reorderPlaces(tripId, order, original), {
      status: 409,
    });
    await api.deletePlace(order[1]);
    assert.deepEqual(ids((await api.getTrip(tripId)).places), [
      order[0],
      order[2],
      added.places[3].id,
    ]);
  }));

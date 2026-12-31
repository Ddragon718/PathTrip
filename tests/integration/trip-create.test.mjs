import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { withLocalClients } from './local-clients.mjs';

test('동일한 여행 생성 요청은 사용자별로 한 번만 저장한다', () =>
  withLocalClients(async ({ owner, other }) => {
    const key = randomUUID();
    const input = {
      title: '동시 생성',
      region: '서울',
      startDate: '2027-03-01',
      endDate: '2027-03-02',
    };
    const [first, replay] = await Promise.all([
      owner.api.createTrip(input, key),
      owner.api.createTrip(input, key),
    ]);
    assert.equal(replay.tripId, first.tripId);
    const { items } = await owner.api.listTrips();
    assert.equal(items.filter((t) => t.title === input.title).length, 1);
    assert.notEqual(
      (await other.api.createTrip(input, key)).tripId,
      first.tripId
    );
    await assert.rejects(
      owner.api.createTrip({ ...input, region: '부산' }, key),
      { status: 409 }
    );
    await owner.api.deleteTrip(first.tripId);
    await assert.rejects(owner.api.createTrip(input, key), { status: 409 });
  }));

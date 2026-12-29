import assert from 'node:assert/strict';
import test from 'node:test';
import { withLocalClients } from './local-clients.mjs';
import { mapsClient } from '../../dist/modules/maps/maps.client.js';

test('이름 없는 위치도 승인 후 재조회하고 동선에 포함하며 소유자만 설명과 주소를 바꾼다', (t) =>
  withLocalClients(
    async ({ owner: { api }, other, tripId, places, baseUrl }) => {
      const reverse = t.mock.method(mapsClient, 'reverse', async () => ({
        address: null,
      }));
      const pin = {
        isMapPin: true,
        name: '갯벌 전망대',
        latitude: 37.52311,
        longitude: 126.69312,
        category: 'PHOTO_SPOT',
        accessNote: '  정문에서 왼쪽\n공사 중에는 출입 금지  ',
      };
      assert.deepEqual(await api.pinAddress(pin), { address: null });
      await assert.rejects(api.pinAddress({ ...pin, latitude: 0 }), {
        status: 400,
      });
      const unauth = await fetch(baseUrl + '/api/v1/maps/reverse', {
        method: 'POST',
      });
      assert.equal(unauth.status, 401);
      assert.equal(reverse.mock.callCount(), 1);
      const added = await api.addPlaces(tripId, [pin, pin]);
      assert.equal(added.addedCount, 1);
      const saved = (await api.getTrip(tripId)).places.at(-1);
      assert.equal(saved.isMapPin, true);
      assert.equal(saved.address, null);
      assert.equal(saved.latitude, pin.latitude);
      assert.equal(saved.accessNote, pin.accessNote.trim());
      await assert.rejects(
        other.api.updatePin(saved.id, { accessNote: '수정' }),
        { status: 403 }
      );
      await assert.rejects(
        api.updatePin(places[0].id, { accessNote: '수정' }),
        { status: 400 }
      );
      await assert.rejects(api.updatePin(saved.id, { longitude: 0 }), {
        status: 400,
      });
      await api.updatePin(saved.id, {
        address: '인천 근처',
        accessNote: '서문 이용',
      });
      const list = await api.listPlaces(tripId);
      assert.equal(list.at(-1).address, '인천 근처');
      assert.equal(list.at(-1).accessNote, '서문 이용');
      const route = await api.recommendRoute(tripId, {
        optimizationType: 'MANUAL',
        transportType: 'PUBLIC_TRANSIT',
        startTime: new Date().toISOString(),
      });
      assert.equal(route.recommendedPlaces.at(-1).placeId, saved.id);
      await api.updatePin(saved.id, { accessNote: null });
      assert.equal((await api.listPlaces(tripId)).at(-1).accessNote, null);
    }
  ));

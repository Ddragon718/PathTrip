import assert from 'node:assert/strict';
import test from 'node:test';
import { env } from '../../dist/config/env.js';
import { apiUsageService } from '../../dist/modules/api-usage/api-usage.service.js';
import { mapsClient } from '../../dist/modules/maps/maps.client.js';
import {
  batchPlaceSchema,
  createPlaceSchema,
} from '../../dist/modules/places/place.validator.js';
import { discoveryPlaceInput } from '../../packages/api-client/dist/index.js';

const pin = {
  name: '해변 돌계단',
  category: 'PHOTO_SPOT',
  latitude: 37.42,
  longitude: 126.69,
  accessNote: '공영 주차장에서 산책로로 진입',
};
test('핀의 이름, 좌표와 설명을 보존하고 해외 좌표 및 다른 공급자 정보 혼합을 거부한다', () => {
  const input = discoveryPlaceInput({ ...pin, source: 'PIN', address: '' });
  assert.equal(input.isMapPin, true);
  assert.equal(input.accessNote, pin.accessNote);
  assert.equal('address' in input, false);
  assert.ok(batchPlaceSchema.safeParse({ places: [input] }).success);
  for (const change of [
    { name: '  ' },
    { latitude: 26 },
    { longitude: 0 },
    { googlePlaceId: 'id' },
    { isMapPin: undefined },
    { accessNote: '가'.repeat(1001) },
  ])
    assert.equal(
      createPlaceSchema.safeParse({ ...input, ...change }).success,
      false
    );
});

test('카카오는 경도 x, 위도 y로 조회하고 도로명, 지번, 주소 없음 순으로 처리한다', async (t) => {
  const before = env.KAKAO_MAP_REST_API_KEY;
  env.KAKAO_MAP_REST_API_KEY = 'test';
  t.after(() => {
    env.KAKAO_MAP_REST_API_KEY = before;
  });
  const reserve = t.mock.method(apiUsageService, 'reserve', async (service) =>
    assert.equal(service, 'KAKAO_LOCAL')
  );
  const docs = [
    [
      {
        road_address: { address_name: '도로명' },
        address: { address_name: '지번' },
      },
    ],
    [{ road_address: null, address: { address_name: '지번' } }],
    [],
    [{}],
  ];
  t.mock.method(globalThis, 'fetch', async (input) => {
    const url = new URL(input);
    assert.equal(url.pathname, '/v2/local/geo/coord2address.json');
    assert.equal(url.searchParams.get('x'), '126.69');
    assert.equal(url.searchParams.get('y'), '37.42');
    return Response.json({ documents: docs.shift() });
  });
  for (const address of ['도로명', '지번', null, null])
    assert.deepEqual(await mapsClient.reverse(pin.latitude, pin.longitude), {
      address,
    });
  assert.equal(reserve.mock.callCount(), 4);
});

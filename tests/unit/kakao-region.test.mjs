import assert from 'node:assert/strict';
import test from 'node:test';
import { regionClient } from '../../dist/modules/community/region.client.js';
import { env } from '../../dist/config/env.js';
import { apiUsageService } from '../../dist/modules/api-usage/api-usage.service.js';

const region = (province, district, code, extra = {}) => ({
  address_type: 'REGION',
  address: {
    address_name: [province, district].filter(Boolean).join(' '),
    region_1depth_name: province,
    region_2depth_name: district,
    region_3depth_name: '',
    b_code: code,
    ...extra,
  },
});
const search = (documents, is_end = true) => ({ meta: { is_end }, documents });
const reverse = (code, province, district, type = 'B') => ({
  code,
  region_type: type,
  region_1depth_name: province,
  region_2depth_name: district,
  region_3depth_name: '삼평동',
});
function setup(t, response) {
  const original = env.KAKAO_MAP_REST_API_KEY;
  env.KAKAO_MAP_REST_API_KEY = 'test-only-key';
  t.after(() => {
    env.KAKAO_MAP_REST_API_KEY = original;
  });
  let reserved = false;
  const reserve = t.mock.method(apiUsageService, 'reserve', async (service) => {
    assert.equal(service, 'KAKAO_LOCAL');
    reserved = true;
  });
  const request = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(reserved, true);
    assert.equal(new URL(url).hostname, 'dapi.kakao.com');
    assert.equal(options.headers.Authorization, 'KakaoAK test-only-key');
    return Response.json(response);
  });
  return { reserve, request };
}

test('카카오 국내 지역은 시도 약칭과 정식명에 관계없이 같은 ID를 반환한다', async (t) => {
  const { request } = setup(
    t,
    search([region('경기', '성남시 분당구', '4113500000')])
  );
  const target = await regionClient.resolve('경기 성남시 분당구');
  const cityResponse = search([region('경기', '성남시', '4113000000')]);
  request.mock.mockImplementation(async () => Response.json(cityResponse));
  const city = await regionClient.resolve('성남시');
  request.mock.mockImplementation(async (url) => {
    assert.equal(new URL(url).searchParams.get('x'), '127.1086228');
    assert.equal(new URL(url).searchParams.get('y'), '37.4012191');
    return Response.json({
      documents: [reverse('4113510900', '경기도', '성남시 분당구')],
    });
  });
  const ids = await regionClient.reverse(37.4012191, 127.1086228);
  assert.equal(ids.includes(target.id), true);
  assert.equal(ids.includes(city.id), true);
  assert.equal(ids.includes('kr_41'), true);
  assert.equal(ids.length, 3);
  assert.equal(target.label, '경기 성남시 분당구');
});

test('동명 구는 시도가 다르면 다른 인증 지역이다', async (t) => {
  const { request } = setup(t, search([region('서울', '중구', '1114000000')]));
  const target = await regionClient.resolve('서울 중구');
  request.mock.mockImplementation(async () =>
    Response.json({ documents: [reverse('2611010100', '부산광역시', '중구')] })
  );
  assert.equal(
    (await regionClient.reverse(35.1, 129.0)).includes(target.id),
    false
  );
});

test('모호한 지역·추가 검색 결과·해외·세부 주소는 인증 지역으로 선택하지 않는다', async (t) => {
  const { request } = setup(t, search([]));
  for (const response of [
    search([]),
    search([
      region('서울', '중구', '1114000000'),
      region('부산', '중구', '2611000000'),
    ]),
    search([region('서울', '', '1100000000')], false),
    search([
      {
        ...region('서울', '종로구', '1111000000'),
        address_type: 'REGION_ADDR',
      },
    ]),
    search([
      region('경기', '성남시 분당구', '4113510900', {
        region_3depth_name: '삼평동',
      }),
    ]),
    search([region('제주', '', 'bad-code')]),
  ]) {
    request.mock.mockImplementation(async () => Response.json(response));
    await assert.rejects(() => regionClient.resolve('지역'), {
      code: 'REGION_NOT_FOUND',
    });
  }
});

test('행정동 코드나 바다 응답으로 방문 인증 지역을 발급하지 않는다', async (t) => {
  setup(t, {
    documents: [
      reverse('4113565500', '경기도', '성남시 분당구', 'H'),
      reverse('0000000000', '', ''),
    ],
  });
  assert.deepEqual(await regionClient.reverse(37, 127), []);
});

test('공급자 오류와 잘못된 응답은 인증 성공으로 처리하지 않는다', async (t) => {
  const { request } = setup(t, { documents: [{ code: 123 }] });
  await assert.rejects(() => regionClient.reverse(37, 127), {
    code: 'MAP_API_ERROR',
    statusCode: 502,
  });
  request.mock.mockImplementation(async () =>
    Response.json({}, { status: 429 })
  );
  await assert.rejects(() => regionClient.resolve('제주'), {
    code: 'MAP_API_ERROR',
    statusCode: 502,
  });
});

test('키 누락과 무료 사용 한도 초과는 외부 요청 전에 멈춘다', async (t) => {
  const { reserve, request } = setup(t, search([]));
  env.KAKAO_MAP_REST_API_KEY = '';
  await assert.rejects(() => regionClient.resolve('제주'), { statusCode: 503 });
  assert.equal(reserve.mock.callCount(), 0);
  env.KAKAO_MAP_REST_API_KEY = 'test-only-key';
  reserve.mock.mockImplementation(async () => {
    throw Object.assign(new Error(), { code: 'MAP_USAGE_LIMIT_REACHED' });
  });
  await assert.rejects(() => regionClient.reverse(33, 126), {
    code: 'MAP_USAGE_LIMIT_REACHED',
  });
  assert.equal(request.mock.callCount(), 0);
});

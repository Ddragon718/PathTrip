import assert from 'node:assert/strict';
import test from 'node:test';
import { communityService } from '../../dist/modules/community/community.service.js';
import { communityRepository } from '../../dist/modules/community/community.repository.js';
import { regionClient } from '../../dist/modules/community/region.client.js';
import { userService } from '../../dist/modules/users/user.service.js';
import { boardService } from '../../dist/modules/community/board.service.js';
import { boardRepository } from '../../dist/modules/community/board.repository.js';
import {
  boardHome,
  boardAnswer,
  boardQuestion,
  visitSchema,
  recommendationSchema,
  communityQuerySchema,
} from '../../dist/modules/community/community.dto.js';

test('동네와 글의 입력 범위를 제한하고 작성자가 인증 표시를 직접 넣지 못하게 한다', () => {
  const regionId = 'kr_28';
  assert.ok(boardHome.safeParse({ regionId: null }).success);
  assert.equal(boardHome.safeParse({ regionId, label: '인천' }).success, false);
  for (const body of [' 가 ', '가'.repeat(1001), 'abc\0']) {
    assert.equal(boardQuestion.safeParse({ regionId, body }).success, false);
    assert.equal(boardAnswer.safeParse({ body }).success, false);
  }
  for (const key of ['local', 'visited', 'mine', 'userId', 'canDelete']) {
    assert.equal(
      boardAnswer.safeParse({ body: '테스트', [key]: true }).success,
      false
    );
  }
  assert.equal(boardAnswer.parse({ body: '  질문  ' }).body, '질문');
  assert.equal(
    boardQuestion.parse({ regionId, body: '가'.repeat(1000) }).body.length,
    1000
  );
});

test('답변에 공개 작성자 ID만 노출하고 다른 동네 설정 및 인증 원본은 공개하지 않는다', async (t) => {
  const region = { id: 'kr_28', label: '인천' };
  t.mock.method(userService, 'getMe', async () => ({ role: 'USER' }));
  t.mock.method(boardRepository, 'question', async () => ({ region }));
  t.mock.method(boardRepository, 'answers', async () => [
    {
      id: 3,
      body: '답변 내용',
      createdAt: new Date(0),
      userId: 2,
      user: {
        nickname: '여행자',
        homeRegionId: 'kr_11',
        _count: { regionVisits: 1 },
      },
    },
  ]);
  const result = await boardService.answers(1, 9, 1);
  assert.deepEqual(result, {
    hasMore: false,
    items: [
      {
        id: 3,
        body: '답변 내용',
        createdAt: new Date(0).toISOString(),
        userId: 2,
        author: '여행자',
        region,
        answerCount: 0,
        mine: false,
        canDelete: false,
        local: false,
        visited: true,
      },
    ],
  });
});

const freshLocation = () => ({
  regionId: 'okinawa',
  latitude: 26.33,
  longitude: 127.8,
  accuracy: 25,
  capturedAt: new Date().toISOString(),
});
const post = {
  regionId: 'okinawa',
  category: 'CAFE',
  placeName: '방문한 카페',
  note: '조용하게 쉬기 좋은 곳이었어요.',
};

test('방문 인증은 허용 정확도와 최근 위치를 요구하고 다른 지역을 거부한다', async (t) => {
  assert.equal(
    visitSchema.safeParse({ ...freshLocation(), accuracy: 101 }).success,
    false
  );
  assert.equal(
    visitSchema.safeParse({ ...freshLocation(), latitude: 999 }).success,
    false
  );
  assert.equal(
    visitSchema.safeParse({ ...freshLocation(), verified: true }).success,
    false
  );
  t.mock.method(userService, 'getMe', async () => ({ id: 7 }));
  const reverse = t.mock.method(regionClient, 'reverse', async () => ['jeju']);
  const save = t.mock.method(communityRepository, 'verify', async () => ({}));
  await assert.rejects(
    () =>
      communityService.verify(7, {
        ...freshLocation(),
        capturedAt: new Date(Date.now() - 121_000).toISOString(),
      }),
    { code: 'LOCATION_EXPIRED' }
  );
  await assert.rejects(
    () =>
      communityService.verify(7, {
        ...freshLocation(),
        capturedAt: new Date(Date.now() + 60_000).toISOString(),
      }),
    { code: 'LOCATION_EXPIRED' }
  );
  assert.equal(reverse.mock.callCount(), 0);
  await assert.rejects(() => communityService.verify(7, freshLocation()), {
    code: 'LOCATION_NOT_IN_REGION',
  });
  assert.equal(save.mock.callCount(), 0);
});

test('방문 인증은 좌표를 저장하지 않고 서버 시각 기준 24시간만 유효하다', async (t) => {
  t.mock.method(userService, 'getMe', async () => ({ id: 7 }));
  t.mock.method(regionClient, 'reverse', async () => ['okinawa', 'naha']);
  const save = t.mock.method(communityRepository, 'verify', async () => ({}));
  const result = await communityService.verify(7, freshLocation());
  assert.equal(
    Date.parse(result.expiresAt) - Date.parse(result.verifiedAt),
    86400000
  );
  assert.deepEqual(save.mock.calls[0].arguments, [
    7,
    'okinawa',
    new Date(result.verifiedAt),
    new Date(result.expiresAt),
  ]);
});

test('추천 등록은 같은 지역의 유효한 서버 인증이 있어야 하며 클라이언트 인증 필드를 거부한다', async (t) => {
  t.mock.method(userService, 'getMe', async () => ({ id: 7 }));
  assert.equal(
    recommendationSchema.safeParse({
      ...post,
      verifiedAt: new Date().toISOString(),
    }).success,
    false
  );
  assert.equal(
    recommendationSchema.safeParse({ ...post, note: '짧음' }).success,
    false
  );
  const visit = t.mock.method(
    communityRepository,
    'findVisit',
    async () => null
  );
  const create = t.mock.method(communityRepository, 'create', async () => ({
    id: 8,
  }));
  await assert.rejects(() => communityService.create(7, post), {
    code: 'VISIT_VERIFICATION_REQUIRED',
  });
  visit.mock.mockImplementation(async () => ({
    expiresAt: new Date(Date.now() - 1),
    verifiedAt: new Date(),
  }));
  await assert.rejects(() => communityService.create(7, post), {
    code: 'VISIT_VERIFICATION_REQUIRED',
  });
  assert.equal(create.mock.callCount(), 0);
  const verifiedAt = new Date();
  visit.mock.mockImplementation(async (userId, regionId) => {
    assert.equal(regionId, 'okinawa');
    return { verifiedAt, expiresAt: new Date(Date.now() + 100000) };
  });
  assert.deepEqual(await communityService.create(7, post), { id: 8 });
  assert.equal(create.mock.calls[0].arguments[2], verifiedAt);
});

test('탈퇴한 계정은 위치 인증과 글 등록에 사용할 수 없다', async (t) => {
  t.mock.method(userService, 'getMe', async () => {
    throw Object.assign(new Error(), { statusCode: 404 });
  });
  const write = t.mock.method(communityRepository, 'create', async () => ({}));
  await assert.rejects(() => communityService.create(7, post), {
    statusCode: 404,
  });
  await assert.rejects(() => communityService.verify(7, freshLocation()), {
    statusCode: 404,
  });
  assert.equal(write.mock.callCount(), 0);
});

test('추천은 본인 또는 DB에서 확인한 관리자만 삭제한다', async (t) => {
  const user = t.mock.method(userService, 'getMe', async () => ({
    id: 7,
    role: 'USER',
  }));
  t.mock.method(communityRepository, 'findById', async () => ({ userId: 8 }));
  const remove = t.mock.method(communityRepository, 'remove', async () => ({}));
  await assert.rejects(() => communityService.remove(7, 1), {
    statusCode: 404,
  });
  assert.equal(remove.mock.callCount(), 0);
  user.mock.mockImplementation(async () => ({ id: 7, role: 'ADMIN' }));
  await communityService.remove(7, 1);
  assert.equal(remove.mock.callCount(), 1);
});

test('지역별 목록에 원래 인증 시각·삭제 권한을 표시하고 만료 인증은 숨긴다', async (t) => {
  t.mock.method(userService, 'getMe', async () => ({ id: 7, role: 'USER' }));
  t.mock.method(communityRepository, 'findVisit', async () => ({
    expiresAt: new Date(0),
  }));
  t.mock.method(communityRepository, 'list', async (query, viewer) => {
    assert.equal(viewer, 7);
    assert.equal(query.regionId, 'okinawa');
    assert.equal(query.category, 'CAFE');
    return {
      total: 21,
      items: [
        {
          ...post,
          id: 1,
          userId: 8,
          user: { nickname: '방문자' },
          verifiedAt: new Date(1000),
          createdAt: new Date(2000),
          address: null,
        },
      ],
    };
  });
  const result = await communityService.list(
    7,
    communityQuerySchema.parse({ regionId: 'okinawa', category: 'CAFE' })
  );
  assert.equal(result.verification, null);
  assert.equal(result.totalPages, 2);
  assert.equal(result.items[0].canDelete, false);
  assert.equal(result.items[0].verifiedAt, new Date(1000).toISOString());
  assert.equal(result.items[0].userId, 8);
  assert.equal(result.items[0].mine, false);
  assert.equal(result.items[0].user, undefined);
  assert.equal(result.items[0].homeRegionId, undefined);
});

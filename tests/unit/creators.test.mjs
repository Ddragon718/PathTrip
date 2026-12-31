import assert from 'node:assert/strict';
import test from 'node:test';
import {
  publishPost,
  postText,
  bioSchema,
  postsQuery,
  reportQuery,
  reportResolution,
  peopleQuery,
} from '../../dist/modules/creators/creator.dto.js';
import { creatorService } from '../../dist/modules/creators/creator.service.js';

test('공개할 장소 이름과 ID만 허용하고 위치·비공개 필드·공백 글을 거절한다', () => {
  const input = {
    tripId: 1,
    region: '부산',
    title: '제목',
    description: '설명',
    stops: [
      { placeId: 1, name: '바다' },
      { placeId: 2, name: '산' },
    ],
  };
  assert.ok(publishPost.safeParse(input).success);
  for (const change of [
    { description: '  ' },
    { title: '가'.repeat(81) },
    { tripId: 0 },
    { authorId: 1 },
    { stops: [input.stops[0]] },
    { stops: input.stops.map((s) => ({ ...s, latitude: 35 })) },
  ]) {
    assert.equal(publishPost.safeParse({ ...input, ...change }).success, false);
  }
  assert.equal(postText.safeParse(input).success, false);
  assert.equal(bioSchema.safeParse({ bio: '가'.repeat(121) }).success, false);
  assert.equal(
    postsQuery.safeParse({ scope: 'following', authorId: 1 }).success,
    false
  );
  assert.equal(
    peopleQuery.safeParse({ kind: 'followers', limit: 10000 }).success,
    false
  );
});
test('자기 자신을 팔로우하거나 해제할 수 없다', async () => {
  for (const following of [false, true])
    await assert.rejects(creatorService.follow(3, 3, following), {
      statusCode: 400,
    });
});

test('책갈피는 양의 DB ID로 한 번에 최대 30개만 조회한다', () => {
  assert.deepEqual(postsQuery.parse({ ids: '111,1,4' }).ids, [111, 1, 4]);
  for (const ids of [
    '',
    '1,',
    '-1',
    '0',
    '2147483648',
    'a',
    Array(31).fill('1').join(','),
  ]) {
    assert.equal(postsQuery.safeParse({ ids }).success, false);
  }
});

test('공개 동선 검색 조건과 관리자 신고 검토 값은 명시한 범위만 받는다', () => {
  assert.equal(postsQuery.parse({ q: '  방파제 ', order: 'asc' }).q, '방파제');
  assert.equal(
    postsQuery.safeParse({ q: '방파제', authorId: 1 }).success,
    false
  );
  assert.equal(
    postsQuery.safeParse({ q: '방파제', ids: '3,4' }).success,
    false
  );
  assert.equal(postsQuery.safeParse({ order: 'invalid' }).success, false);
  assert.equal(reportQuery.parse({}).scope, 'mine');
  assert.equal(
    reportQuery.safeParse({ scope: 'pending', reporterId: 999 }).success,
    false
  );
  assert.equal(
    reportResolution.safeParse({ decision: 'REMOVED' }).success,
    true
  );
  assert.equal(
    reportResolution.safeParse({ decision: 'PENDING' }).success,
    false
  );
  assert.equal(
    reportResolution.safeParse({ decision: 'REMOVED', targetId: 42 }).success,
    false
  );
});

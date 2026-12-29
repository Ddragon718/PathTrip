import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const { outputText } = ts.transpileModule(
  readFileSync('apps/shared/creator.ts', 'utf8'),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }
);
const ctx = { exports: {} };
vm.runInNewContext(outputText, ctx);
const { getSources, publicPost, previewCreators } = ctx.exports;
const places = [2, 3, 1].map((id) => ({
  id,
  name: '장소' + id,
  address: '상세 주소',
  latitude: 37,
  longitude: 127,
}));
const trip = {
  id: 1,
  title: '개인 여행 제목',
  region: '인천',
  places,
  startDate: '2027-01-02',
};
const routes = [
  {
    id: 17,
    name: '개인 동선 제목',
    places: [
      { placeId: 1, visitOrder: 2 },
      { placeId: 3, visitOrder: 1 },
    ],
  },
  {
    id: 18,
    places: [
      { placeId: 1, visitOrder: 1 },
      { placeId: 4, visitOrder: 2 },
    ],
  },
];
test('직접 정한 순서와 유효한 저장 동선을 구분하고 미리 본 이름만 보낸다', () => {
  const choices = getSources(trip, routes);
  assert.equal(choices.length, 2);
  assert.deepEqual(
    Array.from(choices[0].stops, (s) => s.placeId),
    [2, 3, 1]
  );
  assert.equal(choices[0].routeId, undefined);
  const post = publicPost(choices[1], ' 새 제목 ', ' 설명 ');
  assert.deepEqual(JSON.parse(JSON.stringify(post)), {
    title: '새 제목',
    description: '설명',
    region: '인천',
    tripId: 1,
    routeId: 17,
    stops: [
      { placeId: 3, name: '장소3' },
      { placeId: 1, name: '장소1' },
    ],
  });
  assert.equal(
    getSources({ ...trip, destinationType: 'INTERNATIONAL' }, routes).length,
    0
  );
  assert.equal(
    getSources(
      { ...trip, places: [places[0], { ...places[1], googlePlaceId: 'ref' }] },
      []
    ).length,
    0
  );
});
test('미리보기 안에서 팔로우·목록·피드와 내 게시물 작성부터 삭제까지 외부 요청 없이 확인한다', async () => {
  const user = {
    id: 0,
    nickname: '동백',
    email: 'local@example.test',
    profilePhoto: 'private',
  };
  const api = previewCreators(user, [trip], places);
  const author = (await api.creatorPosts()).items[0].author;
  assert.equal((await api.creatorPosts('following')).items.length, 0);
  await api.setFollowing(author.id, true);
  const following = (await api.creatorPosts('following')).items;
  assert.equal(following.length, 6);
  assert.equal(
    (await api.creatorProfile(author.id)).postCount,
    following.length
  );
  assert.equal(new Set(following.map((p) => p.id)).size, following.length);
  assert.ok(
    following.every(
      (p) => p.author.id === author.id && !('profilePhoto' in p.author)
    )
  );
  assert.equal((await api.creatorProfile(author.id)).followerCount, 1);
  assert.equal(
    (await api.creatorPeople(user.id, 'following')).items[0].id,
    author.id
  );
  assert.equal(
    (await api.creatorPeople(author.id, 'followers')).items[0].id,
    user.id
  );
  await api.setFollowing(author.id, false);
  assert.equal((await api.creatorProfile(user.id)).followingCount, 0);
  const source = getSources(await api.getTrip(1), [])[0];
  const { id } = await api.publishPost(publicPost(source, '인천', '바다 산책'));
  await api.editPost(id, { title: '수정한 인천', description: '설명' });
  const [item] = (await api.creatorPosts(user.id)).items;
  assert.equal(item.title, '수정한 인천');
  assert.equal('email' in item.author, false);
  assert.equal('profilePhoto' in item.author, false);
  await api.deletePost(id);
  assert.equal((await api.creatorProfile(user.id)).postCount, 0);
});

test('현재 동선에서 고른 핀 설명만 공개 글에 순서대로 붙이고 좌표와 주소는 제외한다', () => {
  const { postDescription } = ctx.exports;
  const [source, route] = getSources(
    {
      ...trip,
      places: places.map((p) => ({
        ...p,
        isMapPin: true,
        accessNote: '입구' + p.id + '\n우천 시 통제',
      })),
    },
    routes
  );
  assert.equal(postDescription(source, ' 산책 ', []), '산책');
  assert.equal(postDescription(undefined, '산책', [2]), '산책');
  const text = postDescription(route, '산책', [1, 2, 3]);
  assert.equal(
    text,
    '산책\n\n장소3 · 입구3\n우천 시 통제\n\n장소1 · 입구1\n우천 시 통제'
  );
  const published = publicPost(route, '제목', text);
  assert.equal(published.description, text);
  assert.doesNotMatch(
    JSON.stringify(published),
    /latitude|longitude|주소|accessNote|pinNotes|입구2/
  );
  assert.doesNotMatch(
    JSON.stringify(publicPost(source, '제목', '산책')),
    /입구/
  );
});

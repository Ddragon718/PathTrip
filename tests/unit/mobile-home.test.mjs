import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

async function load(name) {
  const { outputText } = ts.transpileModule(
    readFileSync('apps/mobile/lib/' + name + '.ts', 'utf8'),
    {
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
      },
    }
  );
  return import(
    'data:text/javascript;charset=utf-8,' + encodeURIComponent(outputText)
  );
}

const { expandPanel, clampPanel, panelTravel, revealDelete, swipeWidth } =
  await load('travel-motion');
const { mapStops, findTrips } = await load('home-map');

test('해외 여행을 왼쪽으로 밀면 삭제 버튼만 열리고 짧은 이동과 반대 방향은 닫는다', () => {
  assert.equal(revealDelete(9, -2000), false);
  assert.equal(revealDelete(30, -450), true);
  assert.equal(revealDelete(45, 0), true);
  assert.equal(revealDelete(swipeWidth - 20, 600), false);
  assert.equal(revealDelete(-20, 0), false);
});

test('패널의 위치와 손을 뗀 속도로 펼침을 결정하고 역방향은 취소한다', () => {
  assert.equal(clampPanel(-15, 400), 0);
  assert.equal(clampPanel(560, 400), 400);
  assert.equal(expandPanel(350, -50, 400), false);
  assert.equal(expandPanel(305, -750, 400), true);
  assert.equal(expandPanel(110, 650, 400), false);
  assert.equal(expandPanel(110, 0, 400), true);
  assert.equal(expandPanel(395, -4500, 400), false);
});
test('안전 영역과 큰 글씨를 고려하고 낮은 화면은 바로 목록으로 연다', () => {
  assert.equal(panelTravel(844, 47, 34, 1), 360);
  assert.ok(panelTravel(844, 47, 34, 1.3) < 360);
  assert.equal(panelTravel(390, 0, 21, 1), 0);
  assert.equal(expandPanel(0, 0, 0), true);
});
test('제목과 지역 검색은 원본을 보존하며 한글 정규화와 공백을 처리한다', () => {
  const trips = [
    { title: '서해안', region: '인천' },
    { title: 'J e j u', region: '제주 특별자치도' },
  ];
  assert.deepEqual(findTrips(trips, '서 해'.normalize('NFD')), [trips[0]]);
  assert.deepEqual(findTrips(trips, '제주특'), [trips[1]]);
  assert.deepEqual(findTrips(trips, 'JEJU'), [trips[1]]);
  assert.deepEqual(findTrips(trips, '부산'), []);
  assert.equal(findTrips(trips, '   '), trips);
});
test('지도와 가로 목록의 필터 순서가 일치하고 숨긴 좌표와 Google 전용 장소는 제외한다', () => {
  const base = { category: 'CAFE', latitude: 33.5, longitude: 126.5 };
  const all = [
    base,
    { ...base, category: 'PHOTO_SPOT' },
    { ...base, googlePlaceId: 'unavailable' },
    { ...base, locationUnavailable: true },
    { ...base, latitude: NaN },
    { ...base, longitude: 200 },
    { ...base, latitude: 35 },
  ];
  assert.deepEqual(mapStops(all, null), [all[0], all[1], all[6]]);
  assert.deepEqual(mapStops(all, 'CAFE'), [all[0], all[6]]);
  assert.equal(mapStops([], null).length, 0);
});

const { guides, collection, published, searchJourneys, stopAt, bookmarkIds } =
  await load('journeys');

test('제주 사진과 시각은 예시 동선에만 붙으며 공개 동선은 이름과 방문 순서를 보존한다', () => {
  assert.equal(new Set(guides.map((j) => j.id)).size, 5);
  assert.ok(guides.every((j) => j.id < 0));
  for (const stop of guides.flatMap((j) => j.stops)) {
    assert.match(stop.time, /^\d\d:\d\d$/);
    assert.ok(
      readFileSync('apps/mobile/assets/jeju/' + stop.photo + '.jpg').length > 0
    );
    assert.ok(stop.note.length);
  }
  const post = published({
    id: 1,
    author: { id: 2, nickname: '여행자', private: '개인' },
    region: '제주',
    title: '하루',
    stops: ['비자림', '해변', '비자림'],
    description: '걷기',
    createdAt: '비공개',
  });
  assert.deepEqual(post, {
    id: 1,
    author: '여행자',
    authorId: 2,
    region: '제주',
    title: '하루',
    description: '걷기',
    stops: [{ name: '비자림' }, { name: '해변' }, { name: '비자림' }],
  });
});

test('제목과 장소 및 작성자를 검색하고 정렬해도 표지 순서와 기존 목록이 변하지 않는다', () => {
  assert.deepEqual(
    searchJourneys(collection, '서 귀 포'.normalize('NFD'), true).map(
      (j) => j.id
    ),
    [-5, -1]
  );
  assert.deepEqual(
    searchJourneys(collection, '주상 절리', false).map((j) => j.id),
    [-1, -5]
  );
  assert.deepEqual(
    searchJourneys(collection, 'pathtrip', true),
    [...collection].reverse()
  );
  assert.equal(guides[0].id, -1);
  assert.equal(collection[0].id, -3);
});

test('연결선 양쪽 끝과 중앙 및 비정상적인 책갈피 저장값을 처리한다', () => {
  assert.deepEqual(
    [-10, 0, 129, 130, 260, 412].map((x) => stopAt(x, 390, 3)),
    [0, 0, 0, 1, 2, 2]
  );
  assert.equal(stopAt(1, 0, 0), 0);
  assert.deepEqual(bookmarkIds('[1,1,-1,null,0,"1",7.5,{}]'), [1, -1]);
  assert.deepEqual(bookmarkIds('incomplete'), []);
  assert.deepEqual(bookmarkIds(null), []);
});

test('첫 화면에 없는 책갈피도 저장 순으로 조회하고 비공개 게시물과 예시는 서버 조회에서 분리한다', async () => {
  const { lookupJourneys } = await load('journeys');
  const ids = Array.from({ length: 63 }, (_, i) => i + 101);
  const calls = [];
  const lookup = async (chunk) => {
    calls.push(chunk);
    return {
      items: chunk
        .filter((id) => id !== 112)
        .reverse()
        .map((id) => ({
          id,
          author: { id: 9, nickname: '산책' },
          stops: ['숲길'],
        })),
    };
  };
  const rows = await lookupJourneys(
    [-1, ...ids, 101, 0, 2147483648],
    lookup,
    () => true
  );
  assert.deepEqual(
    calls.map((chunk) => chunk.length),
    [30, 30, 3]
  );
  assert.deepEqual(
    rows.map((row) => row.id),
    ids.filter((id) => id !== 112)
  );
  assert.deepEqual(await lookupJourneys(ids, lookup, () => false), []);
});

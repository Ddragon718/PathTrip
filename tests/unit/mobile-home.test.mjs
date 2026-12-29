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

const { expandPanel, clampPanel, panelTravel } = await load('travel-motion');
const { mapStops, findTrips } = await load('home-map');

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

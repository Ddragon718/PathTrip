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
const { channelPage } = await load('channel-paging');
const { routeMark, endpoints } = await load('travel-art');

test('좌우 스와이프는 거리와 속도에 따라 한 탭씩 이동하고 양 끝에서 멈춘다', () => {
  for (const width of [320, 393, 430, 852]) {
    const swipe = (at, x, v = 0) => channelPage(at, 3, width, x, 5, v);
    assert.equal(swipe(0, -width * 0.3), 1);
    assert.equal(swipe(1, -width), 2);
    assert.equal(swipe(2, -width), 2);
    assert.equal(swipe(0, width), 0);
    assert.equal(swipe(1, 40, 640), 0);
    assert.equal(swipe(2, 42, 140), 2);
  }
});
test('세로 스크롤, 가벼운 터치, 되돌리는 동작과 다른 채널은 전환을 취소한다', () => {
  assert.equal(channelPage(1, 3, 390, 140, 200, 200), 1);
  assert.equal(channelPage(1, 3, 390, -12, 0, -780), 1);
  assert.equal(channelPage(1, 3, 390, 150, 0, -450), 1);
  assert.equal(channelPage(-1, 3, 390, -110, 0, -100), -1);
});
test('채널은 공개한 장소의 출발지와 도착지를 순서대로 표시한다', () => {
  assert.equal(endpoints(['함덕', '우도', '성산']), '함덕 → 성산');
  assert.equal(endpoints(['제주']), '제주');
  assert.equal(endpoints([]), '');
  assert.equal(endpoints(['공원', '해변', '공원']), '공원 → 공원');
});
test('격자 동선 그림은 시작과 끝을 구분하고 긴 글에도 표시 개수를 제한한다', () => {
  assert.deepEqual(routeMark(0), []);
  assert.deepEqual(routeMark(3), [
    { x: 5, end: true },
    { x: 50, end: false },
    { x: 95, end: true },
  ]);
  const markers = routeMark(500);
  assert.equal(markers.length, 6);
  assert.equal(markers.filter((m) => m.end).length, 2);
  assert.ok(markers.every((m, i) => !i || markers[i - 1].x < m.x));
});

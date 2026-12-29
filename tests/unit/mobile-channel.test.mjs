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
const { coverIndex, covers } = await load('travel-art');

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
test('커버 선택은 지역과 공개 ID만 사용하고 외부 사진을 요청하지 않는다', () => {
  assert.equal(coverIndex('제주도', 1), coverIndex('제주도', 999));
  assert.notEqual(coverIndex('경주', 1), coverIndex('서울', 1));
  const regions = ['제주도', '경주', '평창', '서울', '부산', '보성'];
  assert.equal(
    new Set(regions.map((name, i) => coverIndex(name, i + 1))).size,
    6
  );
  assert.ok(covers[coverIndex('울산', 398)]);
  assert.equal(covers.length, 6);
  for (const svg of covers) {
    assert.match(svg, /^<svg/);
    assert.doesNotMatch(svg, /<image|href=|<script|<foreignObject/i);
  }
});

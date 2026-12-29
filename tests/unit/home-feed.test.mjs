import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const { outputText } = ts.transpileModule(
  readFileSync('apps/shared/home-feed.ts', 'utf8'),
  {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }
);
const { homeFeed, koreaDate, period, tripLength } = await import(
  'data:text/javascript;charset=utf-8,' + encodeURIComponent(outputText)
);
const west = { id: 3, startDate: '2026-12-31', endDate: '2027-01-02' };
const east = { id: 5, startDate: '2027-01-14', endDate: '2027-01-14' };
const stored = {
  ...east,
  id: 9,
  destinationType: 'INTERNATIONAL',
  startDate: '2026-12-24',
};
const list = [stored, east, west];

test('한국 자정 기준으로 가장 가까운 국내 여행을 한 번만 보여주고 해외 일정은 보관한다', () => {
  const today = koreaDate(Date.parse('2026-12-28T15:00:00Z'));
  assert.equal(today, '2026-12-29');
  const { featured, sections, status } = homeFeed(list, today);
  assert.equal(featured, west);
  assert.match(status, /D-2$/);
  assert.deepEqual(
    sections.map((s) => s.trips),
    [[east], [stored]]
  );
  assert.equal(period(west, today), '12월 31일 – 1월 2일');
  assert.equal(tripLength(west), '2박 3일');
  assert.equal(tripLength(east), '당일치기');
  assert.equal(period(east, today), '2027년 1월 14일');
  assert.deepEqual(list, [stored, east, west]);
});

test('여행 마지막 날까지 여행 중이며 종료 후에는 다음 일정으로 넘어간다', () => {
  assert.match(homeFeed(list, '2026-12-31').status, /1일차$/);
  assert.match(homeFeed(list, '2027-01-02').status, /3일차$/);
  const { featured, sections } = homeFeed(list, '2027-01-03');
  assert.equal(featured, east);
  assert.deepEqual(sections.at(-1), { title: '지난 여행', trips: [west] });
  const after = homeFeed(list, '2027-02-01');
  assert.equal(after.featured, undefined);
  assert.equal(after.status, '');
  assert.deepEqual(after.sections.at(-1).trips, [east, west]);
});

test('관리 목록에 대표·해외·지난 여행을 모두 넣고 삭제된 여행은 대표로 남지 않는다', () => {
  const today = '2026-12-29';
  const manage = homeFeed(list, today, true);
  assert.equal(manage.featured, undefined);
  assert.deepEqual(manage.sections[0].trips, [west, east, stored]);
  assert.equal(homeFeed([east, stored], today).featured, east);
  assert.equal(homeFeed([stored], today).featured, undefined);
  assert.deepEqual(homeFeed([], today).sections, []);
});

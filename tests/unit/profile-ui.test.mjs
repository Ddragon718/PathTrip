import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import * as apiClient from '../../packages/api-client/dist/index.js';

const require = createRequire(import.meta.url);
const { outputText } = ts.transpileModule(
  readFileSync(
    new URL('../../apps/shared/useMyPage.ts', import.meta.url),
    'utf8'
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }
);
const context = {
  exports: {},
  require: (name) =>
    name === '@pathtrip/api-client' ? apiClient : require(name),
};
vm.runInNewContext(outputText, context);
const { avatarText, choices, historyText } = context.exports;

test('앨범 사진은 가로와 세로 모두 중앙 정사각형을 사용한다', () => {
  const crop = { exports: {} };
  const script = ts.transpileModule(
    readFileSync(
      new URL('../../apps/shared/photoCrop.ts', import.meta.url),
      'utf8'
    ),
    { compilerOptions: { module: ts.ModuleKind.CommonJS } }
  ).outputText;
  vm.runInNewContext(script, crop);
  const { squareCrop } = crop.exports;
  assert.deepEqual(
    { ...squareCrop(400, 301) },
    { originX: 49, originY: 0, width: 301, height: 301 }
  );
  assert.deepEqual(
    { ...squareCrop(300, 500) },
    { originX: 0, originY: 100, width: 300, height: 300 }
  );
  assert.throws(() => squareCrop(0, 100));
});

test('아이콘을 해제하면 닉네임의 첫 글자로 돌아간다', () => {
  assert.equal(avatarText(' 나비 ', null), '나');
  assert.equal(avatarText('🦋여행', null), '🦋');
  for (const avatar of choices.filter(Boolean))
    assert.ok(avatarText('', avatar));
});
test('휴지통에만 서버가 지정한 영구 삭제 예정 시각을 표시한다', () => {
  const event = { id: 1, action: 'LOGIN', createdAt: '2026-01-01T00:00:00Z' };
  assert.equal(historyText(event).deadline, '');
  const row = historyText({ ...event, purgeAt: '2026-12-12T03:00:00Z' });
  assert.match(row.deadline, /2026.*12.*영구 삭제 예정/);
  assert.notEqual(row.date, row.deadline);
});

test('여행과 장소의 번호가 같아도 구분하고 계정 기록에는 여행 정보를 붙이지 않는다', () => {
  const base = { id: 3, createdAt: '2026-12-01T06:30:00.000Z' };
  const trip = historyText({
    ...base,
    action: 'TRIP',
    title: '겨울 제주',
    tripTitle: '겨울 제주',
  });
  const place = historyText({
    ...base,
    action: 'PLACE',
    title: '함덕',
    tripTitle: '겨울 제주',
  });
  assert.notEqual(trip.key, place.key);
  assert.equal(place.trip, trip.title);
  assert.equal(trip.trip, '');
  for (const action of [
    'LOGIN',
    'PASSWORD_RESET',
    'PROFILE_UPDATED',
    'PASSWORD_CHANGED',
  ]) {
    const row = historyText({ ...base, action });
    assert.ok(row.title);
    assert.equal(row.trip, '');
  }
});

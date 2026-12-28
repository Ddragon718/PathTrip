import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const code = ts.transpileModule(
  readFileSync('apps/shared/placeOrder.ts', 'utf8'),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }
).outputText;
const ctx = { exports: {} };
vm.runInNewContext(code, ctx);
const { moveItem, dropIndex, scrollStep, savePlaceOrder, previewOrder } =
  ctx.exports;
const trip = {
  id: 8,
  places: [1, 2, 3].map((id) => ({ id, name: '장소' + id })),
};

test('높이가 다른 카드와 화면 양 끝에서 삽입 위치를 계산하고 가장자리만 스크롤한다', () => {
  const h = [100, 150, 90, 80];
  assert.equal(dropIndex(h, 0, 74), 0);
  assert.equal(dropIndex(h, 0, 75), 1);
  assert.equal(dropIndex(h, 0, 196), 2);
  assert.equal(dropIndex(h, 3, -176), 1);
  assert.equal(dropIndex(h, 3, -900), 0);
  assert.equal(dropIndex(h, 0, 900), 3);
  assert.equal(scrollStep(300, 600), 0);
  assert.ok(scrollStep(22, 600) < 0);
  assert.ok(scrollStep(590, 600) > 0);
  assert.deepEqual(moveItem([1, 2, 3, 4], 0, 2), [2, 3, 1, 4]);
  assert.deepEqual(moveItem([1, 2, 3, 4], 3, 1), [1, 4, 2, 3]);
});
test('드롭 한 번에 전체 순서를 한 번 저장하고 실패하면 지도의 원래 순서로 복원한다', async () => {
  const snapshots = [];
  const calls = [];
  const api = {
    async reorderPlaces(...args) {
      calls.push(args);
      throw Error('offline');
    },
  };
  const save = (a, b, demo = false) =>
    savePlaceOrder(api, demo, trip, a, b, (t) => snapshots.push(t));
  await save(0, 0);
  await save(0, -1);
  assert.equal(calls.length, 0);
  assert.equal(snapshots.length, 0);
  await assert.rejects(save(2, 0), /offline/);
  assert.equal(snapshots[0].hasCustomOrder, true);
  assert.deepEqual(calls, [[8, [1, 2, 3], [3, 1, 2]]]);
  assert.equal(snapshots[1], trip);
  await save(0, 2, true);
  assert.equal(calls.length, 1);
  assert.deepEqual(
    previewOrder(snapshots.at(-1).places).recommendedPlaces.map(
      (p) => p.placeId
    ),
    [2, 3, 1]
  );
});

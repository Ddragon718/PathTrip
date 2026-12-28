import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import * as client from '../../packages/api-client/dist/index.js';

const { outputText } = ts.transpileModule(
  readFileSync(
    new URL('../../apps/shared/usePlaceBasket.ts', import.meta.url),
    'utf8'
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }
);
const [mountain, sea, park] = client.previewDiscovery({
  region: '제주',
  category: 'TOURIST_SPOT',
}).items;
const [cafe] = client.previewDiscovery({
  region: '제주',
  category: 'CAFE',
}).items;
const trip = {
  id: 7,
  places: [{ ...client.discoveryPlaceInput(park), id: 10 }],
};

function mount({ demo = false, addPlaces = assert.fail } = {}) {
  const state = [];
  const saved = [];
  let cursor = 0;
  const react = {
    useState(initial) {
      const i = cursor++;
      if (!(i in state)) state[i] = initial;
      return [
        state[i],
        (next) => {
          state[i] = typeof next === 'function' ? next(state[i]) : next;
        },
      ];
    },
    useRef(value) {
      return (state[cursor++] ??= { current: value });
    },
  };
  const context = {
    exports: {},
    require: (name) => (name === 'react' ? react : client),
  };
  vm.runInNewContext(outputText, context);
  const basket = () => {
    cursor = 0;
    return context.exports.usePlaceBasket(trip, { addPlaces }, demo, (next) =>
      saved.push(next)
    );
  };
  return { basket, saved };
}

test('추천과 검색에서 담은 장소를 합치고 최종 확인 전에는 여행을 수정하지 않는다', async () => {
  let requests = 0;
  const { basket, saved } = mount({
    addPlaces: () => {
      requests++;
    },
  });
  basket().reviewItems();
  assert.equal(basket().review, false);
  const existing = {
    ...park,
    id: 'search',
    name: ' ' + park.name.normalize('NFD') + ' ',
  };
  assert.equal(basket().picker.status(existing), 'saved');
  basket().picker.toggle(existing);
  assert.equal(basket().size, 0);
  basket().picker.toggle(mountain);
  basket().picker.toggle(cafe);
  assert.equal(basket().size, 2);
  assert.equal(basket().duration, '2시간');
  const otherCategory = {
    ...mountain,
    id: 'same-spot',
    category: 'PHOTO_SPOT',
  };
  assert.equal(basket().picker.status(otherCategory), 'selected');
  basket().picker.toggle(otherCategory);
  assert.equal(basket().size, 1);
  await basket().approve();
  basket().reviewItems();
  assert.ok(basket().review);
  basket().browse();
  assert.equal(basket().picker.status(cafe), 'selected');
  basket().reviewItems();
  basket().remove(cafe);
  assert.equal(basket().review, false);
  assert.equal(basket().size, 0);
  assert.equal(requests, 0);
  assert.equal(saved.length, 0);
});

test('목록에서 빼고 더 담은 결과만 순서대로 한 번 전송하고 재시도 중 중복 승인을 막는다', async () => {
  const calls = [];
  const places = [...trip.places, sea, cafe];
  const { basket, saved } = mount({
    async addPlaces(id, inputs) {
      calls.push({ id, inputs });
      if (calls.length === 1) throw new Error('timeout');
      return { addedCount: 2, places };
    },
  });
  basket().picker.toggle(mountain);
  basket().picker.toggle(sea);
  basket().reviewItems();
  basket().remove(mountain);
  basket().browse();
  basket().picker.toggle(cafe);
  basket().reviewItems();
  assert.equal(calls.length, 0);
  await basket().approve();
  assert.match(basket().error, /다시 시도/);
  assert.ok(basket().review);
  assert.equal(basket().size, 2);
  assert.equal(saved.length, 0);
  const request = basket().approve();
  assert.ok(basket().saving);
  basket().remove(cafe);
  basket().browse();
  assert.ok(basket().review);
  assert.equal(basket().size, 2);
  await basket().approve();
  await request;
  assert.equal(calls.length, 2);
  for (const call of calls) {
    assert.equal(call.id, trip.id);
    assert.deepEqual(
      Array.from(call.inputs),
      [sea, cafe].map(client.discoveryPlaceInput)
    );
  }
  assert.equal(saved.length, 1);
  assert.equal(saved[0].places, places);
});

test('미리보기는 승인 뒤 화면에만 선택한 여러 장소를 반영한다', async () => {
  const { basket, saved } = mount({ demo: true });
  basket().picker.toggle(mountain);
  basket().picker.toggle(cafe);
  basket().reviewItems();
  assert.equal(saved.length, 0);
  await basket().approve();
  assert.equal(saved.length, 1);
  assert.deepEqual(
    Array.from(saved[0].places, (p) => p.name),
    [park.name, mountain.name, cafe.name]
  );
  assert.equal(new Set(saved[0].places.map((p) => p.id)).size, 3);
  assert.equal(trip.places.length, 1);
});

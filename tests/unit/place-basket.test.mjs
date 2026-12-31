import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import * as client from '../../packages/api-client/dist/index.js';

function compileModule(module) {
  return ts.transpileModule(
    readFileSync(
      new URL('../../apps/shared/' + module + '.ts', import.meta.url),
      'utf8'
    ),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }
  ).outputText;
}
const outputText = compileModule('usePlaceBasket');
const mapCode = compileModule('mapPin');
const editorCode = compileModule('useMapPin');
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

function mount({
  demo = false,
  addPlaces = assert.fail,
  pinAddress = assert.fail,
  start = true,
  updatePin = assert.fail,
} = {}) {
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
  const editor = (basket) => {
    const helpers = { exports: {} };
    vm.runInNewContext(mapCode, helpers);
    const modules = {
      react,
      '@pathtrip/api-client': client,
      './mapPin': helpers.exports,
      './usePlaceBasket': context.exports,
    };
    const hooks = { exports: {}, require: (key) => modules[key] };
    vm.runInNewContext(editorCode, hooks);
    return () =>
      hooks.exports.useMapPin(
        start,
        trip,
        { pinAddress, updatePin },
        demo,
        basket(),
        (next) => saved.push(next),
        assert.fail
      );
  };
  return { basket, saved, pin: editor(basket) };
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

test('검색한 장소와 핀을 하나의 확인 목록에 담고 최종 승인한 핀만 반영한다', async () => {
  const { basket, saved } = mount({ demo: true });
  const pin = {
    id: 'pin:1',
    source: 'PIN',
    name: '해변',
    category: 'PHOTO_SPOT',
    address: '',
    latitude: 37.4,
    longitude: 126.7,
    accessNote: '나무 계단\n만조 때 통제',
  };
  basket().picker.toggle(sea);
  basket().reviewPin(pin);
  assert.equal(basket().review, true);
  assert.equal(basket().size, 2);
  assert.equal(saved.length, 0);
  basket().browse();
  basket().reviewPin(pin);
  assert.equal(basket().size, 2);
  basket().reviewPin({ ...pin, id: 'pin:2', name: '삭제할 핀' });
  basket().remove(basket().items[2]);
  await basket().approve();
  const places = saved[0].places;
  assert.equal(places.length, trip.places.length + 2);
  assert.equal(places.at(-2).name, sea.name);
  assert.equal(places.at(-1).isMapPin, true);
  assert.equal(places.at(-1).address, null);
  assert.equal(places.at(-1).accessNote, pin.accessNote);
});

test('핀 확정 때만 주소를 조회하고 늦게 온 주소와 범위 밖 좌표를 거른다', async () => {
  const requests = [];
  const { pin, basket } = mount({
    pinAddress: (point) =>
      new Promise((resolve) => requests.push({ point, resolve })),
  });
  pin().begin();
  assert.equal(pin().disabled, true);
  pin().choose({ latitude: 37.456, longitude: 126.755 });
  pin().choose({ latitude: 37.47, longitude: 126.7 });
  assert.equal(requests.length, 0);
  const slow = pin().confirm();
  assert.equal(requests[0].point.latitude, 37.47);
  assert.ok(pin().locating);
  pin().setNote('  왼쪽 진입로\n야간 통제  ');
  pin().enterMap();
  pin().enterCoords();
  pin().setManual('127, 37');
  await pin().confirm();
  assert.ok(pin().error);
  assert.equal(requests.length, 1);
  pin().setManual('37.404, 126.601');
  const fast = pin().confirm();
  requests[1].resolve({ address: '새 위치' });
  await fast;
  requests[0].resolve({ address: '이전 위치' });
  await slow;
  assert.equal(pin().address, '새 위치');
  pin().setAddress('입구 표지판');
  pin().setName(' 해변 ');
  pin().enterMap();
  pin().choose({ latitude: 37.5, longitude: 127 });
  pin().back();
  assert.equal(pin().point.latitude, 37.404);
  assert.equal(pin().address, '입구 표지판');
  await pin().save();
  assert.equal(basket().items[0].category, 'PHOTO_SPOT');
  assert.equal(basket().items[0].accessNote, '왼쪽 진입로\n야간 통제');
  assert.equal(basket().items[0].address, '입구 표지판');
  assert.equal(basket().review, true);
});

test('주소 조회 실패나 주소 없음은 이름과 좌표로 저장할 수 있다', async () => {
  for (const result of [null, new Error('offline')]) {
    const { pin, basket } = mount({
      start: {},
      pinAddress: async () => {
        if (result) throw result;
        return { address: null };
      },
    });
    pin().choose({ latitude: 37.4, longitude: 126.6 });
    await pin().confirm();
    assert.equal(pin().address, '');
    assert.ok(pin().status);
    assert.equal(pin().disabled, true);
    pin().setName('등대');
    assert.equal(pin().disabled, false);
    await pin().save();
    assert.equal(basket().items[0].name, '등대');
  }
});

test('핀 뒤로가기는 지금 화면에서 지워질 변경만 확인한다', async () => {
  const { pin } = mount({ demo: true });
  pin().begin();
  assert.equal(pin().discard, null);
  pin().enterCoords();
  pin().setManual('37.4, 126.7');
  assert.equal(pin().discard, '입력한 좌표');
  await pin().confirm();
  pin().setNote('계단을 지나 왼쪽');
  assert.equal(pin().discard, '작성 중인 핀 정보');
  pin().enterMap();
  assert.equal(pin().discard, null);
  pin().choose({ latitude: 37.3, longitude: 126.8 });
  assert.equal(pin().discard, '선택한 위치');
  pin().back();
  assert.equal(pin().note, '계단을 지나 왼쪽');
  assert.equal(pin().point.latitude, 37.4);
  const edit = mount({
    start: {
      place: {
        name: '도로',
        category: 'OTHER',
        latitude: 37.4,
        longitude: 126.7,
      },
    },
  }).pin;
  assert.equal(edit().discard, null);
  edit().setName('새 도로');
  assert.equal(edit().discard, '작성 중인 핀 정보');
});

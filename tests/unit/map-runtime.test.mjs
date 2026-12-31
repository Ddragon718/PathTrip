import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const source = readFileSync(
  new URL('../../apps/web/public/map-runtime.js', import.meta.url),
  'utf8'
);

// A tiny SDK/DOM harness: no external map requests, credentials or browser state.
function harness(
  provider,
  key = 'fake-test-key',
  disabledMessage = '',
  native = false,
  protocol = 'https:',
  destination = 'INTERNATIONAL'
) {
  const status = {
    hidden: false,
    textContent: '',
    appendChild(button) {
      this.button = button;
    },
  };
  let retried = false;
  const nativeMessages = [];
  const scripts = [];
  const messages = [];
  const listeners = {};
  const events = {};
  const pointer = {};
  let hold;
  const overlays = [];
  const maps = [];
  const parent = { postMessage: (message) => messages.push(message) };
  class Map {
    constructor(_, options) {
      this.options = options;
      maps.push(this);
    }
    setCenter(center) {
      this.center = center;
    }
    setLevel(level) {
      this.level = level;
    }
    setZoom(zoom) {
      this.zoom = zoom;
    }
    setBounds(bounds, top) {
      this.topPadding = top;
      this.bounds = bounds;
    }
    fitBounds(bounds) {
      this.bounds = bounds;
    }
  }
  class Overlay {
    constructor(options) {
      Object.assign(this, options);
      overlays.push(this);
    }
    setPosition(position) {
      this.position = position;
    }
    setMap(map) {
      this.map = map;
    }
  }
  class AdvancedMarker {
    constructor(options) {
      Object.assign(this, options);
      overlays.push(this);
    }
  }
  class Bounds {
    points = [];
    extend(point) {
      this.points.push(point);
    }
  }
  const config = {
    provider,
    key,
    disabledMessage,
    destination,
    mapId: 'DEMO_MAP_ID',
  };
  const window = {
    parent,
    ReactNativeWebView: native
      ? { postMessage: (msg) => nativeMessages.push(JSON.parse(msg)) }
      : undefined,
    location: {
      protocol,
      origin: protocol + '//pathtrip.test',
      reload: () => {
        retried = true;
      },
    },
    addEventListener: (name, handler) => {
      listeners[name] = handler;
    },
    kakao: {
      maps: {
        Map,
        event: {
          addListener: (_, name, callback) => {
            events[name] = callback;
          },
        },
        CustomOverlay: Overlay,
        Polyline: Overlay,
        LatLngBounds: Bounds,
        LatLng: class {
          constructor(lat, lng) {
            this.lat = lat;
            this.lng = lng;
          }
        },
        load: (fn) => fn(),
      },
    },
    google: {
      maps: {
        Map,
        Polyline: Overlay,
        LatLngBounds: Bounds,
        importLibrary: async () => ({ AdvancedMarkerElement: AdvancedMarker }),
      },
    },
  };
  const document = {
    getElementById: (id) =>
      id === 'map-config'
        ? { textContent: JSON.stringify(config) }
        : id === 'status'
          ? status
          : {},
    createElement: (tagName) => ({ tagName }),
    addEventListener: (name, listener) => {
      pointer[name] = listener;
    },
    head: { appendChild: (script) => scripts.push(script) },
  };
  vm.runInNewContext(source, {
    window,
    document,
    setTimeout: (fn, time) => {
      if (time === 500) hold = fn;
      return fn;
    },
    clearTimeout: (fn) => {
      if (hold === fn) hold = undefined;
    },
  });
  return {
    status,
    pointer,
    events,
    held: () => hold?.(),
    nativeMessages,
    didRetry: () => retried,
    scripts,
    messages,
    overlays,
    maps,
    ready: () =>
      provider === 'GOOGLE'
        ? window.pathtripGoogleReady()
        : scripts.find((child) => child.tagName === 'script').onload(),
    receive: (points, extra = {}) =>
      listeners.message({
        source: parent,
        origin: window.location.origin,
        data: {
          type: 'PATHTRIP_MAP_DATA',
          points,
          paths:
            points.length > 1
              ? [
                  [
                    [126, 37],
                    [126.1, 37.1],
                    [126.2, 37.2],
                  ],
                ]
              : [],
        },
        ...extra,
      }),
  };
}

test('지도 롱 프레스는 정지한 한 손가락만 인식하고 드래그·핀치·취소와 구분한다', async () => {
  const m = harness('KAKAO', 'test', '', true);
  await m.ready();
  const start = { button: 0, isPrimary: true, clientX: 50, clientY: 100 };
  for (const cancel of [
    'pointerup',
    'pointercancel',
    'pointermove',
    'pointerdown',
  ]) {
    m.pointer.pointerdown(start);
    m.pointer[cancel]({ ...start, isPrimary: false, clientX: 75 });
    m.held();
  }
  assert.equal(m.messages.length, 1);
  m.pointer.pointerdown(start);
  m.pointer.pointermove({ ...start, clientX: 54 });
  m.held();
  assert.equal(m.messages.at(-1).type, 'PATHTRIP_MAP_EXPAND');
  assert.equal(m.nativeMessages.at(-1).type, 'PATHTRIP_MAP_EXPAND');
  m.pointer.keydown({ key: 'Escape' });
  assert.equal(m.messages.at(-1).type, 'PATHTRIP_MAP_CLOSE');
});

test('전체 지도는 선택한 카카오 중심과 확대 수준을 복원한다', async () => {
  const m = harness('KAKAO');
  await m.ready();
  m.receive([], {
    data: {
      type: 'PATHTRIP_MAP_DATA',
      points: [{ name: '인천', latitude: 37, longitude: 126 }],
      camera: { latitude: 37.46, longitude: 126.7, level: 3 },
    },
  });
  assert.equal(m.maps[0].level, 3);
  assert.equal(m.maps[0].center.lat, 37.46);
});

test('로컬 HTTP 지도는 카카오 SDK 로드 전에 후속 리소스를 HTTPS로 요청한다', async () => {
  const map = harness('KAKAO', 'demo', '', true, 'http:');
  const [policy, sdk] = map.scripts;
  assert.equal(policy.tagName, 'meta');
  assert.equal(policy.httpEquiv, 'Content-Security-Policy');
  assert.equal(policy.content, 'upgrade-insecure-requests');
  assert.equal(new URL(sdk.src).origin, 'https://dapi.kakao.com');
  await map.ready();
  assert.equal(map.nativeMessages.at(-1).type, 'PATHTRIP_MAP_READY');
  assert.equal(harness('KAKAO').scripts.length, 1);
  assert.equal(harness('KAKAO', '', '', true, 'http:').scripts.length, 0);
});

test('카카오 SDK 로드 실패 시 웹은 재시도하고 앱에는 지도 전환 신호를 보낸다', () => {
  const browser = harness('KAKAO');
  browser.scripts[0].onerror();
  assert.equal(browser.status.button.textContent, '다시 불러오기');
  browser.status.button.onclick();
  assert.equal(browser.didRetry(), true);
  const phone = harness('KAKAO', 'test', '', true);
  phone.scripts[0].onerror();
  assert.deepEqual(phone.nativeMessages, [{ type: 'PATHTRIP_MAP_ERROR' }]);
  assert.equal(phone.status.button, undefined);
});

const points = [
  { name: '<script>not HTML</script>', latitude: 35.7148, longitude: 139.7967 },
  { name: 'Tokyo Station', latitude: 35.6812, longitude: 139.7671 },
];

test('방문점만으로 선을 만들지 않으며 내 위치 변화는 기존 지도와 경로를 유지한다', async () => {
  const map = harness('KAKAO');
  await map.ready();
  map.receive(points, {
    data: { type: 'PATHTRIP_MAP_DATA', points, connect: true },
  });
  assert.equal(map.overlays.length, 2);
  map.receive(points, {
    data: {
      type: 'PATHTRIP_MAP_DATA',
      points,
      paths: [
        [
          [126, 37],
          [126, 99],
        ],
      ],
    },
  });
  assert.equal(map.overlays.length, 2);
  for (const position of points)
    map.receive([], { data: { type: 'PATHTRIP_MAP_POSITION', position } });
  assert.equal(map.overlays.length, 3);
  assert.equal(map.overlays[2].content.className, 'gps');
  assert.equal(map.overlays[2].position, map.maps[0].center);
  map.receive([], { data: { type: 'PATHTRIP_MAP_POSITION', position: null } });
  assert.equal(map.overlays[2].map, null);
});

for (const provider of ['KAKAO', 'GOOGLE']) {
  test(`${provider}: 비용 보호 중에는 키가 있어도 SDK 스크립트와 지도를 생성하지 않는다`, () => {
    const map = harness(provider, 'fake-test-key', '비용 보호 중');
    assert.equal(map.scripts.length, 0);
    assert.equal(map.maps.length, 0);
    assert.equal(map.status.textContent, '비용 보호 중');
    assert.equal(map.messages[0].type, 'PATHTRIP_MAP_ERROR');
  });

  test(`${provider}: 키 누락 시 외부 SDK를 요청하지 않고 안내한다`, () => {
    const map = harness(provider, '');
    assert.equal(map.scripts.length, 0);
    assert.equal(map.status.hidden, false);
    assert.match(map.status.textContent, /연결을 준비/);
    assert.equal(map.messages[0].type, 'PATHTRIP_MAP_ERROR');
  });

  test(`${provider}: 준비 전 좌표를 보관하고 마커·연결선을 교체하며 외부 메시지는 거부한다`, async () => {
    const map = harness(provider);
    map.receive(points);
    assert.equal(map.overlays.length, 0);
    await map.ready();
    assert.equal(map.status.hidden, true);
    assert.equal(map.messages.at(-1).type, 'PATHTRIP_MAP_READY');
    assert.equal(map.overlays.length, 3);
    assert.equal(map.maps[0].bounds.points.length, 5);
    assert.equal(map.overlays[2].path.length, 3);
    assert.equal(map.overlays[0].content.textContent, '1');
    assert.equal(map.overlays[0].content.innerHTML, undefined);
    map.receive([points[0]], { origin: 'https://untrusted.test' });
    map.receive([{ ...points[0], latitude: 999 }]);
    assert.equal(map.overlays.length, 3);
    map.receive([points[0]], {
      source: null,
      data: JSON.stringify({
        type: 'PATHTRIP_MAP_DATA',
        points: [points[0]],
        connect: false,
      }),
    });
    assert.equal(map.overlays.length, 4);
    assert.ok(
      map.overlays.slice(0, 3).every((overlay) => overlay.map === null)
    );
    assert.ok(map.maps[0].center);
    map.receive([]);
    assert.equal(map.overlays[3].map, null);
  });
}

test('국내 핀 선택 중에만 터치를 전달하고 빈 지도에서도 선택 표시를 한 개만 유지한다', async () => {
  const location = { latitude: 37.46, longitude: 126.71 };
  const data = {
    type: 'PATHTRIP_MAP_DATA',
    picking: true,
    points: [],
    camera: { ...location, level: 4 },
  };
  const click = {
    latLng: {
      getLat: () => location.latitude,
      getLng: () => location.longitude,
    },
  };
  for (const destination of ['DOMESTIC', 'INTERNATIONAL']) {
    const map = harness('KAKAO', 'test', '', true, 'https:', destination);
    await map.ready();
    const picks = () =>
      map.nativeMessages.filter((m) => m.type === 'PATHTRIP_MAP_PIN');
    map.events.click(click);
    map.receive([], { data, origin: 'https://other.example' });
    map.events.click(click);
    assert.equal(picks().length, 0);
    map.receive([], { data });
    map.events.click(click);
    if (destination === 'INTERNATIONAL') {
      assert.equal(picks().length, 0);
      continue;
    }
    assert.equal(map.maps[0].level, 4);
    assert.deepEqual(picks()[0].point, location);
    assert.equal(map.overlays[0].content.className, 'selected-pin');
    map.events.click(click);
    assert.equal(map.overlays[0].map, null);
    assert.equal(map.overlays[1].map, map.maps[0]);
    map.receive([]);
    assert.equal(map.overlays[1].map, null);
    map.events.click(click);
    assert.equal(picks().length, 2);
  }
});

test('카카오 지도는 상단 버튼 아래에 장소 번호가 들어오며 핀 선택 화면은 지도를 넓게 쓴다', async () => {
  const m = harness('KAKAO', 'test', '', false, 'https:', 'DOMESTIC');
  await m.ready();
  const points = [
    { name: '첫 장소', latitude: 37.46, longitude: 126.7 },
    { name: '둘째 장소', latitude: 37.42, longitude: 126.72 },
  ];
  m.receive(points);
  assert.ok(m.maps[0].topPadding >= 12 + 44 + 36);
  m.receive([], { data: { type: 'PATHTRIP_MAP_DATA', points, picking: true } });
  assert.equal(m.maps[0].topPadding, 45);
});

test('첫 장소만 있을 때 확대하고, 한 건물의 핀을 묶어 목록 순서와 연결한다', async () => {
  const m = harness('KAKAO', 'test', '', true, 'https:', 'DOMESTIC');
  await m.ready();
  const first = { name: '시장', latitude: 37, longitude: 126, number: 2 };
  const second = { ...first, name: '식당', number: 3 };
  const update = (points, focus = -1) =>
    m.receive([], {
      data: { type: 'PATHTRIP_MAP_DATA', selectable: true, points, focus },
    });
  update([first]);
  const view = m.maps[0];
  assert.equal(view.center.lat, 37);
  assert.equal(view.level, 4);
  assert.equal(m.overlays.at(-1).content.textContent, '2');
  update([first, second]);
  const grouped = m.overlays.at(-1);
  assert.equal(grouped.content.textContent, '2곳');
  grouped.content.onclick();
  assert.deepEqual(m.nativeMessages.at(-1), {
    type: 'PATHTRIP_MAP_SELECT',
    indices: [0, 1],
  });
  update([first, second], 1);
  assert.equal(grouped.map, null);
  assert.equal(view.level, 3);
  assert.equal(m.overlays.at(-1).content.textContent, '3');
  update([]);
  assert.ok(m.overlays.every((overlay) => !overlay.map));
});

test('카카오맵의 확대 후 떨어진 마커는 개별 선택할 수 있고 지도를 다시 맞추지 않는다', async () => {
  const m = harness('KAKAO', 'test', '', true, 'https:', 'DOMESTIC');
  await m.ready();
  let scale = 1;
  const view = m.maps[0];
  view.getProjection = () => ({
    containerPointFromCoords: (p) => ({ x: p.lat * scale, y: 0 }),
  });
  m.receive([], {
    data: { type: 'PATHTRIP_MAP_DATA', selectable: true, points },
  });
  assert.equal(m.overlays.length, 1);
  const initial = view.bounds;
  scale = 10000;
  m.events.idle();
  assert.equal(m.overlays.length, 3);
  assert.equal(m.overlays[0].map, null);
  assert.equal(view.bounds, initial);
  m.overlays[2].content.onclick();
  assert.deepEqual(m.nativeMessages.at(-1).indices, [1]);
});

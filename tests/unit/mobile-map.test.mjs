import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const source = readFileSync(
  new URL('../../apps/mobile/components/TravelMap.tsx', import.meta.url),
  'utf8'
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    jsx: ts.JsxEmit.ReactJSX,
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;

test('iPhone 카카오 SDK 오류 시 저장한 좌표를 기본 지도에 표시하고 카카오맵으로 재시도한다', () => {
  const state = [];
  let i = 0;
  const theme = { exports: {} };
  vm.runInNewContext(
    ts.transpileModule(
      readFileSync(
        new URL('../../apps/mobile/lib/appearance.ts', import.meta.url),
        'utf8'
      ),
      {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
        },
      }
    ).outputText,
    theme
  );
  const mocks = {
    '../lib/appearance': theme.exports,
    react: {
      useRef: () => ({ current: null }),
      useState: (initial) => {
        const index = i++;
        if (!(index in state)) state[index] = initial;
        return [
          state[index],
          (v) => {
            state[index] = typeof v === 'function' ? v(state[index]) : v;
          },
        ];
      },
      useMemo: (fn) => fn(),
      useEffect: () => {},
    },
    'react-native': {
      Platform: { OS: 'ios' },
      View: 'View',
      Text: 'Text',
      StyleSheet: { create: (s) => s },
    },
    'react-native-maps': {
      default: 'Map',
      Marker: 'Marker',
      Polyline: 'Polyline',
      PROVIDER_GOOGLE: 'google',
    },
    'react-native-webview': { WebView: 'WebView' },
    '../../shared/mapPin': { pinCamera: (v) => v },
    './AppPressable': { AppPressable: 'Pressable' },
    '@pathtrip/api-client': { mapProviderLabel: { KAKAO: '카카오맵' } },
  };
  const ctx = {
    exports: {},
    process: { env: {} },
    URL,
    require: (id) => mocks[id] ?? require(id),
  };
  vm.runInNewContext(compiled, ctx);
  const points = Array.from({ length: 7 }, (_, n) => ({
    name: '장소' + n,
    latitude: 37 + n / 100,
    longitude: 126,
  }));
  const picked = [];
  function render() {
    i = 0;
    const view = ctx.exports.TravelMap({
      onPick: (point) => picked.push(point),
      provider: 'KAKAO',
      destination: 'DOMESTIC',
      points,
      paths: [
        [
          [126, 37],
          [126.003, 37.002],
          [126, 37.01],
        ],
      ],
      position: { latitude: 37, longitude: 126 },
    });
    return view.props.children[1];
  }
  const first = render();
  assert.equal(first.type, 'WebView');
  const data = JSON.stringify({
    type: 'PATHTRIP_MAP_PIN',
    point: { latitude: 37.4, longitude: 126.7 },
  });
  first.props.onMessage({
    nativeEvent: { data, url: 'http://localhost:3000.other.example/' },
  });
  assert.equal(picked.length, 0);
  first.props.onMessage({
    nativeEvent: { data, url: 'http://localhost:3000/maps/view' },
  });
  assert.equal(picked[0].latitude, 37.4);
  first.props.onMessage({
    nativeEvent: { data: '{"type":"PATHTRIP_MAP_ERROR"}' },
  });
  const [native, bar] = render().props.children;
  const map = native.type(native.props);
  assert.equal(map.type, 'Map');
  assert.equal(map.props.provider, undefined);
  assert.equal(map.props.children[0].length, 7);
  assert.equal(map.props.children[1][0].props.coordinates.length, 3);
  assert.equal(
    map.props.children[1][0].props.coordinates[1].longitude,
    126.003
  );
  assert.equal(map.props.children[2].props.title, '내 위치');
  map.props.onPress({
    nativeEvent: { coordinate: { latitude: 37.5, longitude: 126.6 } },
  });
  assert.equal(picked[1].longitude, 126.6);
  bar.props.children[1].props.onPress();
  const next = render();
  assert.equal(next.type, 'WebView');
  assert.notEqual(first.key, next.key);
  next.props.onMessage({
    nativeEvent: { data: '{"type":"PATHTRIP_MAP_READY"}' },
  });
  assert.equal(render().type, 'WebView');
});

test('홈 지도에서 선택한 장소를 같은 번호의 가로 목록으로 이동한다', () => {
  const source = readFileSync('apps/mobile/components/home-map.tsx', 'utf8');
  const code = ts.transpileModule(source, {
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const scroll = [];
  const mocks = {
    '../lib/appearance': { colors: {} },
    'react-native': {
      Platform: { OS: 'ios', select: () => ({}) },
      StyleSheet: { create: (s) => s },
    },
    './TravelMap': { TravelMap: 'TravelMap' },
    react: {
      useRef: () => ({ current: { scrollTo: ({ x }) => scroll.push(x) } }),
      useEffect: (fn) => fn(),
    },
    'react/jsx-runtime': require('react/jsx-runtime'),
  };
  const ctx = { exports: {}, require: (id) => mocks[id] ?? {} };
  vm.runInNewContext(code, ctx);
  const places = [1, 2, 3].map((id) => ({
    id,
    name: '카페 ' + id,
    category: 'CAFE',
  }));
  const map = {
    all: places,
    points: places,
    focus: (id) => {
      map.focused = places.find((p) => p.id === id);
    },
  };
  const surface = () =>
    ctx.exports.MapBackdrop({ map, top: 0, height: 300, expanded: false }).props
      .children[0].props.children.props;
  surface().onSelectPlace(3);
  assert.equal(surface().selectedPlaceId, 3);
  const strip = ctx.exports.StopStrip({ map });
  assert.equal(scroll.at(-1), 2 * strip.props.snapToInterval);
  assert.equal(strip.props.children[2].props.accessibilityState.selected, true);
});

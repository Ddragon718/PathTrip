import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import ts from 'typescript';

async function loadLocationReader(file, globals) {
  const source = await readFile(
    new URL(`../../${file}`, import.meta.url),
    'utf8'
  );
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const context = vm.createContext({ exports: {}, ...globals });
  vm.runInContext(compiled, context);
  return context.exports.getVisitLocation;
}

test('iPhone은 위치 권한 거부 시 측정을 중단하고 유효한 정확도만 허용한다', async (t) => {
  const coords = { latitude: 37.5, longitude: 127, accuracy: 100 };
  const position = { coords, timestamp: 1000 };
  const location = {
    Accuracy: { High: 4 },
    requestForegroundPermissionsAsync: t.mock.fn(async () => ({
      status: 'denied',
    })),
    getCurrentPositionAsync: t.mock.fn(async () => position),
  };
  const read = await loadLocationReader('apps/mobile/lib/visit-location.ts', {
    require: (name) => {
      assert.equal(name, 'expo-location');
      return location;
    },
    setTimeout,
    clearTimeout,
  });
  assert.equal(location.requestForegroundPermissionsAsync.mock.callCount(), 0);
  await assert.rejects(read(), /위치 권한/);
  assert.equal(location.getCurrentPositionAsync.mock.callCount(), 0);

  location.requestForegroundPermissionsAsync.mock.mockImplementation(
    async () => ({ status: 'granted' })
  );
  assert.deepEqual(
    { ...(await read()) },
    {
      ...coords,
      capturedAt: '1970-01-01T00:00:01.000Z',
    }
  );
  for (const accuracy of [-1, 101, null, NaN, Infinity]) {
    coords.accuracy = accuracy;
    await assert.rejects(read(), /100m/);
  }
  coords.accuracy = 15;
  position.mocked = true;
  await assert.rejects(read(), /모의 위치/);
});

for (const file of [
  'apps/mobile/lib/visit-location.web.ts',
  'apps/web/src/lib/visit-location.ts',
]) {
  test(`${file}: 호출 전에는 위치 요청을 하지 않고 현재 측정값만 전달한다`, async () => {
    let calls = 0;
    const context = {
      navigator: {
        geolocation: {
          getCurrentPosition(success, _failure, options) {
            calls++;
            assert.equal(options.maximumAge, 0);
            assert.equal(options.enableHighAccuracy, true);
            assert.ok(options.timeout <= 25000);
            success({
              coords: { latitude: 26.3, longitude: 127.8, accuracy: 15 },
              timestamp: 1000,
            });
          },
        },
      },
    };
    const read = await loadLocationReader(file, context);
    assert.equal(calls, 0);
    const value = await read();
    assert.equal(calls, 1);
    assert.deepEqual(JSON.parse(JSON.stringify(value)), {
      latitude: 26.3,
      longitude: 127.8,
      accuracy: 15,
      capturedAt: '1970-01-01T00:00:01.000Z',
    });
    context.navigator.geolocation.getCurrentPosition = (_success, fail) =>
      fail({ code: 1 });
    await assert.rejects(read(), /위치 권한/);
    context.navigator.geolocation.getCurrentPosition = (success) =>
      success({
        coords: { latitude: 26, longitude: 127, accuracy: 1000 },
        timestamp: 1000,
      });
    await assert.rejects(read(), /100m/);
  });
}

test('iOS 위치 설정은 foreground 설명만 사용하고 배경 위치를 켜지 않는다', async () => {
  const config = JSON.parse(
    await readFile(
      new URL('../../apps/mobile/app.json', import.meta.url),
      'utf8'
    )
  );
  const [, options] = config.expo.plugins.find(
    (plugin) => Array.isArray(plugin) && plugin[0] === 'expo-location'
  );
  assert.ok(options.locationWhenInUsePermission.includes('방문 인증'));
  assert.equal(options.locationAlwaysAndWhenInUsePermission, false);
  assert.equal(options.locationAlwaysPermission, false);
  assert.equal(options.motionUsagePermission, false);
  assert.equal(options.isIosBackgroundLocationEnabled, false);
  assert.equal(options.isAndroidBackgroundLocationEnabled, false);
});

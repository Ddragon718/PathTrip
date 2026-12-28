import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const {
  updateAppDelegate,
} = require('../../apps/mobile/plugins/withSceneLifecycle.cjs');

test('Expo와 iOS 실기기 빌드는 같은 로컬 네트워크 권한 안내를 사용한다', () => {
  const { infoPlist } = require('../../apps/mobile/app.json').expo.ios;
  const native = readFileSync(
    new URL('../../apps/mobile/ios/PathTrip/Info.plist', import.meta.url),
    'utf8'
  );
  const description = native.match(
    /<key>NSLocalNetworkUsageDescription<\/key>\s*<string>([^<]+)<\/string>/
  )?.[1];
  assert.ok(description?.trim());
  assert.equal(description, infoPlist.NSLocalNetworkUsageDescription);
});

test('전체 지도와 길안내만 회전할 수 있도록 일반 화면은 세로로 유지한다', () => {
  const native = readFileSync(
    new URL('../../apps/mobile/ios/PathTrip/Info.plist', import.meta.url),
    'utf8'
  );
  for (const side of ['Left', 'Right'])
    assert.ok(native.includes('UIInterfaceOrientationLandscape' + side));
  const code = updateAppDelegate(
    'class AppDelegate: ExpoAppDelegate {}\nclass ReactNativeDelegate: ExpoReactNativeFactoryDelegate {\n}'
  );
  assert.match(
    code,
    /override var supportedInterfaceOrientations: UIInterfaceOrientationMask \{ \.portrait \}/
  );
  assert.equal(updateAppDelegate(code), code);
});

const legacy = `class AppDelegate: ExpoAppDelegate {
  var window: UIWindow?
  var reactNativeFactory: RCTReactNativeFactory?
  func launch() {
#if os(iOS) || os(tvOS)
    window = UIWindow(frame: UIScreen.main.bounds)
    factory.startReactNative(
      withModuleName: "main",
      in: window,
      launchOptions: launchOptions)
#endif
    GMSServices.provideAPIKey("test-key")
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }
}`;

test('iOS scene이 앱 창을 생성하도록 전환하고 지도 초기화는 보존한다', () => {
  const result = updateAppDelegate(legacy);
  assert.match(result, /ExpoAppDelegate, ExpoReactNativeFactoryProvider/);
  assert.doesNotMatch(result, /factory\.startReactNative|UIScreen\.main/);
  assert.match(result, /GMSServices\.provideAPIKey\("test-key"\)/);
  assert.match(result, /var reactNativeFactory: RCTReactNativeFactory\?/);
  assert.equal(updateAppDelegate(result), result);
});

test('알 수 없는 네이티브 시작 코드는 조용히 덮어쓰지 않는다', () => {
  assert.throws(
    () => updateAppDelegate('class CustomDelegate {}'),
    /unsupported/
  );
  assert.throws(
    () =>
      updateAppDelegate(
        'class AppDelegate: ExpoAppDelegate { factory.startReactNative(custom) }'
      ),
    /review the custom/
  );
});

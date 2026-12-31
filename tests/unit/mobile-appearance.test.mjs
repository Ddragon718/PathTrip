import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import sharp from 'sharp';
import ts from 'typescript';

function load(path, imports = {}) {
  const context = { exports: {}, require: (id) => imports[id] };
  const { outputText } = ts.transpileModule(
    readFileSync('apps/mobile/' + path, 'utf8'),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }
  );
  vm.runInNewContext(outputText, context);
  return context.exports;
}
const theme = load('lib/appearance.ts');
const { colors, textStyle, field } = theme;
const { discoveryStyles: s } = load('components/discovery-styles.ts', {
  '../lib/appearance': theme,
  'react-native': { StyleSheet: { create: (x) => x, hairlineWidth: 0.5 } },
});

function luminance(hex) {
  const channels = hex.slice(1).split('');
  const full =
    channels.length === 3
      ? channels.map((c) => c + c)
      : hex.slice(1).match(/../g);
  const [r, g, b] = full
    .map((c) => Number.parseInt(c, 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

test('앱의 본문, 부가 정보와 선택된 장소 버튼은 배경과 충분한 명도 차이를 둔다', () => {
  for (const [a, b] of [
    ...Object.values(textStyle).map((style) => [style.color, colors.paper]),
    [colors.danger, colors.dangerSurface],
    [colors.muted, colors.subtle],
    [field.color, field.backgroundColor],
    [s.white.color, s.button.backgroundColor],
    [s.white.color, s.filled.backgroundColor],
    [s.chipText.color, s.active.backgroundColor],
    [s.chipText.color, s.chip.backgroundColor],
  ]) {
    const [lo, hi] = [a, b].map(luminance).sort((x, y) => x - y);
    assert.ok((hi + 0.05) / (lo + 0.05) >= 4.5, a + ' / ' + b);
  }
});

test('입력란과 장소 분류 및 담기 버튼의 최소 터치 높이를 유지한다', () => {
  for (const control of [
    field,
    s.input,
    s.tab,
    s.button,
    s.chip,
    s.link,
    s.smallChip,
  ])
    assert.ok(control.minHeight >= 44);
  assert.notEqual(s.chip.backgroundColor, s.filled.backgroundColor);
  assert.notEqual(s.selected.borderBottomColor, s.tab.borderBottomColor);
});

test('Expo와 iOS의 앱 아이콘과 시작 로고는 같은 흰 바탕과 순검정 경로를 사용한다', async () => {
  const { expo } = JSON.parse(readFileSync('apps/mobile/app.json', 'utf8'));
  const root = 'apps/mobile/ios/PathTrip/Images.xcassets/';
  const master = sharp('apps/mobile/' + expo.icon);
  assert.equal((await master.metadata()).hasAlpha, false);
  async function checkPalette(image) {
    const rgb = await image.clone().flatten().raw().toBuffer();
    // 안티앨리어싱으로 생기는 회색은 허용하고 유색 픽셀은 걸러낸다.
    for (let i = 0; i < rgb.length; i += 3) {
      if (rgb[i] !== rgb[i + 1] || rgb[i] !== rgb[i + 2]) {
        assert.fail(`아이콘에 유색 픽셀이 있습니다 (위치 ${i / 3}).`);
      }
    }
    assert.ok(rgb.includes(0));
    assert.ok(rgb.includes(255));
  }
  await checkPalette(master);
  const reference = await master.resize(160, 160).raw().toBuffer();
  for (const set of ['AppIcon.appiconset', 'SplashScreenLogo.imageset']) {
    const folder = root + set + '/';
    const { images } = JSON.parse(
      readFileSync(folder + 'Contents.json', 'utf8')
    );
    assert.equal(images.length, set === 'AppIcon.appiconset' ? 1 : 3);
    for (const { filename, scale } of images) {
      const asset = sharp(folder + filename);
      const { width, height, hasAlpha } = await asset.metadata();
      const size = scale ? 160 * parseInt(scale, 10) : 1024;
      assert.equal(width, size);
      assert.equal(height, size);
      if (!scale) assert.equal(hasAlpha, false);
      await checkPalette(asset);
      const pixels = await asset.flatten().resize(160, 160).raw().toBuffer();
      // Allow small antialiasing differences between native sizes.
      const delta = pixels.reduce(
        (sum, v, i) => sum + Math.abs(v - reference[i]),
        0
      );
      assert.ok(delta / pixels.length < 1, filename);
    }
  }
});

test('앱 시작 배경은 Expo와 iOS에서 첫 화면의 흰 바탕과 일치한다', () => {
  const { expo } = JSON.parse(readFileSync('apps/mobile/app.json', 'utf8'));
  const splash = expo.plugins.find(
    (item) => Array.isArray(item) && item[0] === 'expo-splash-screen'
  );
  assert.equal(splash[1].backgroundColor, colors.paper);
  const palette = JSON.parse(
    readFileSync(
      'apps/mobile/ios/PathTrip/Images.xcassets/SplashScreenBackground.colorset/Contents.json',
      'utf8'
    )
  );
  const { components } = palette.colors[0].color;
  const hex = ['red', 'green', 'blue']
    .map((key) =>
      Math.round(255 * Number(components[key]))
        .toString(16)
        .padStart(2, '0')
    )
    .join('');
  assert.equal('#' + hex.toUpperCase(), colors.paper);
});

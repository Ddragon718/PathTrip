import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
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

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const source = readFileSync(
  new URL('../../apps/mobile/components/AppPressable.tsx', import.meta.url),
  'utf8'
);
const compiled = ts.transpileModule(source, {
  compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS },
}).outputText;
const context = {
  exports: {},
  require: (id) =>
    id === 'react-native'
      ? {
          Pressable: 'NativePressable',
          StyleSheet: { create: (styles) => styles },
        }
      : require(id),
};
vm.runInNewContext(compiled, context);
const { AppPressable } = context.exports;

test('터치 영역을 확장하고 지연 없이 누름 피드백을 제공한다', () => {
  let calls = 0;
  const element = AppPressable({ onPress: () => calls++ });
  assert.equal(element.props.hitSlop, 8);
  assert.equal(element.props.pressRetentionOffset, 24);
  assert.equal(element.props.unstable_pressDelay, 0);
  assert.equal(element.props.style({ pressed: true })[1].opacity, 0.75);
  assert.equal(element.props.onPressIn, undefined);
  assert.equal(calls, 0);
  element.props.onPress();
  assert.equal(calls, 1);
});

test('비활성 버튼과 모달 배경의 터치 범위 설정을 보존한다', () => {
  const element = AppPressable({ disabled: true, hitSlop: 0 });
  assert.equal(element.props.disabled, true);
  assert.equal(element.props.hitSlop, 0);
  assert.equal(element.props.style({ pressed: true })[1], false);
});

const gestureSource = readFileSync(
  new URL('../../apps/mobile/lib/back-gesture.ts', import.meta.url),
  'utf8'
);
const gesture = { exports: {} };
vm.runInNewContext(
  ts.transpileModule(gestureSource, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText,
  gesture
);
const { shouldGoBack } = gesture.exports;

test('iPhone은 화면 폭에 맞는 드래그와 짧고 빠른 오른쪽 밀기를 인식한다', () => {
  for (const width of [320, 390, 430]) {
    assert.equal(shouldGoBack(width, width * 0.35, 12, 10), true);
    assert.equal(shouldGoBack(width, width * 0.25, 0, 10), false);
    assert.equal(shouldGoBack(width, 53, -8, 750), true);
  }
});

test('살짝 건드리거나 세로로 스크롤하거나 왼쪽으로 되돌리면 뒤로 가지 않는다', () => {
  assert.equal(shouldGoBack(390, 12, 0, 800), false);
  assert.equal(shouldGoBack(390, -175, 3, -600), false);
  assert.equal(shouldGoBack(390, 160, -190, 700), false);
  assert.equal(shouldGoBack(390, 200, 8, -290), false);
  assert.equal(shouldGoBack(0, 170, 4, 500), false);
});

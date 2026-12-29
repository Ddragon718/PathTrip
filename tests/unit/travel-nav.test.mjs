import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { Children } from 'react';
import * as jsx from 'react/jsx-runtime';
import ts from 'typescript';

function load(path, imports = {}) {
  const { outputText } = ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  });
  const context = {
    exports: {},
    require: (id) => (id === 'react/jsx-runtime' ? jsx : imports[id]),
  };
  vm.runInNewContext(outputText, context);
  return context.exports;
}
const labels = load('apps/shared/travel-nav.ts');
const mobile = load('apps/mobile/components/travel-nav.tsx', {
  '../../shared/travel-nav': labels,
  'react-native': {
    Platform: { OS: 'ios' },
    StyleSheet: { create: (styles) => styles },
    View: 'view',
    Text: 'text',
  },
  './spring-button': { SpringButton: 'pressable' },
  '@expo/vector-icons/Ionicons': { default: 'icon' },
  'expo-blur': { BlurView: 'blur' },
  'expo-haptics': { selectionAsync: async () => {} },
});
const web = load('apps/web/src/components/travel-nav.tsx', {
  '../../../shared/travel-nav': labels,
  './Icons': { HomeIcon: 'home', PeopleIcon: 'people', PlusIcon: 'plus' },
});

function visible(node) {
  if (typeof node === 'string') return node;
  return Children.toArray(node?.props?.children).map(visible).join('');
}

for (const [name, component] of [
  ['iPhone', mobile],
  ['웹', web],
]) {
  test(
    name + ' 하단에는 홈, 새 여행, 아이콘 전용 채널을 순서대로 제공한다',
    () => {
      const calls = [];
      for (const current of ['home', 'creator']) {
        const bar = component.TravelNav({
          current,
          busy: false,
          onHome: () => calls.push('home'),
          onCreate: () => calls.push('create'),
          onCreator: () => calls.push('creator'),
        });
        const items = Children.toArray(bar.props.children.props.children);
        const names = items.map(
          (b) =>
            b.props.accessibilityLabel ?? b.props['aria-label'] ?? visible(b)
        );
        assert.deepEqual(names, ['홈', '새 여행 만들기', '여행 크리에이터']);
        assert.deepEqual(items.map(visible), ['', '새 여행 만들기', '']);
        const selected = items.filter(
          (b) =>
            b.props.accessibilityState?.selected ||
            b.props['aria-current'] === 'page'
        );
        assert.deepEqual(selected, [items[current === 'home' ? 0 : 2]]);
        for (const b of items) (b.props.onPress ?? b.props.onClick)();
      }
      assert.deepEqual(calls, [
        'home',
        'create',
        'creator',
        'home',
        'create',
        'creator',
      ]);
    }
  );
}

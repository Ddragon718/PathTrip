import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const { outputText } = ts.transpileModule(
  readFileSync(
    new URL('../../apps/shared/travelArchive.ts', import.meta.url),
    'utf8'
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }
);
const context = { exports: {} };
vm.runInNewContext(outputText, context);
const { archiveTitle, archiveDescription } = context.exports;

test('해외 여행 보관함은 장소가 없으면 일정만 안내하고 저장 장소가 있으면 개수를 표시한다', () => {
  assert.match(archiveTitle(0), /일정/);
  assert.doesNotMatch(archiveTitle(0), /장소/);
  assert.match(archiveTitle(12), /장소 12곳/);
  assert.match(archiveDescription, /국내 여행/);
  assert.match(archiveDescription, /해외 장소 검색과 지도는 준비 중/);
});

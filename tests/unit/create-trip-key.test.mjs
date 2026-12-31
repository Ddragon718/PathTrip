import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const { outputText } = ts.transpileModule(
  readFileSync('apps/shared/create-trip-key.ts', 'utf8'),
  {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }
);
const { createTripKey } = await import(
  'data:text/javascript;charset=utf-8,' + encodeURIComponent(outputText)
);

test('여행 생성 창 안에서는 동일 입력에 같은 키를, 새 여행에는 다른 키를 사용한다', () => {
  const sheet = createTripKey();
  const input = {
    title: '서울 나들이',
    region: '서울',
    startDate: '2027-03-01',
    endDate: '2027-03-02',
  };
  const first = sheet(input);
  assert.match(first, /^[a-zA-Z0-9_-]{16,64}$/);
  assert.notEqual(first, sheet({ ...input, title: '다른 일정' }));
  assert.equal(first, sheet({ ...input }));
  assert.equal(
    first,
    sheet({ ...input, region: '  서울 ', title: '서울 나들이   ' })
  );
  assert.notEqual(first, sheet({ ...input, endDate: '2027-03-03' }));
  assert.notEqual(first, createTripKey()(input));
});

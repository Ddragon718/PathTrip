import test from 'node:test';
import assert from 'node:assert/strict';
import {
  snapshotKey,
  routeRepository,
} from '../../dist/modules/routes/route.repository.js';
import { routeService } from '../../dist/modules/routes/route.service.js';
import { renameRouteSchema } from '../../dist/modules/routes/route.validator.js';
test('동선 저장 재전송은 표시명과 입력 배열 순서에 영향받지 않고, 일정 변경은 구분한다', () => {
  const places = [
    { placeId: 8, visitOrder: 1 },
    { placeId: 3, visitOrder: 2, moveTimeFromPreviousSeconds: 5 },
  ];
  const input = { optimizationType: 'MANUAL', places };
  assert.equal(
    snapshotKey(input),
    snapshotKey({
      ...input,
      name: '다시 시도',
      places: places.slice().reverse(),
    })
  );
  assert.notEqual(
    snapshotKey(input),
    snapshotKey({ ...input, transportType: 'WALK' })
  );
  assert.notEqual(
    snapshotKey(input),
    snapshotKey({
      ...input,
      places: [places[0], { ...places[1], moveTimeFromPreviousSeconds: 6 }],
    })
  );
  assert.equal(renameRouteSchema.safeParse({ name: '  ' }).success, false);
});
test('저장 경로의 수정과 삭제는 여행·계정·동선이 일치할 때만 성공한다', async (t) => {
  const change = t.mock.method(routeRepository, 'change', async () => ({
    count: 0,
  }));
  await assert.rejects(routeService.change(8, 2, 7, '수정'), {
    statusCode: 404,
  });
  assert.deepEqual(change.mock.calls[0].arguments, [8, 2, 7, '수정']);
  await assert.rejects(routeService.change(8, 2, 7), { statusCode: 404 });
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { withLocalClients } from './local-clients.mjs';

test(
  '날짜별 장소와 출발지 · 저장 동선의 권한 및 여행 단축',
  { skip: process.env.ALLOW_LOCAL_DB_TESTS !== 'true' },
  () =>
    withLocalClients(async ({ owner, other, tripId, places }) => {
      const { api } = owner;
      const [origin, a, b] = places.map((p) => p.id);
      const departure = {
        kind: 'departure',
        day: 2,
        startMinute: 570,
        originId: origin,
      };
      await assert.rejects(other.api.setSchedule(tripId, departure), {
        status: 404,
      });
      await assert.rejects(api.setSchedule(tripId, { ...departure, day: 3 }), {
        status: 400,
      });
      await assert.rejects(
        api.setSchedule(tripId, { ...departure, originId: 2147483647 }),
        { status: 404 }
      );
      await api.setSchedule(tripId, departure);
      await api.setSchedule(tripId, {
        kind: 'assign',
        day: 1,
        placeIds: [a, b],
      });
      const edit = {
        kind: 'visit',
        day: 2,
        placeId: b,
        stayTimeMinutes: 20,
        priority: 'HIGH',
        reservationMinute: 720,
      };
      await assert.rejects(api.setSchedule(tripId, { ...edit, day: null }), {
        status: 400,
      });
      await api.setSchedule(tripId, edit);
      const trip = await api.getTrip(tripId);
      assert.deepEqual(trip.days, [
        { day: 2, startMinute: 570, originId: origin },
      ]);
      const stop = trip.places.find((p) => p.id === b);
      assert.deepEqual(
        [
          stop.visitDay,
          stop.stayTimeMinutes,
          stop.priority,
          stop.reservationMinute,
        ],
        [2, 20, 'HIGH', 720]
      );
      const settings = {
        transportType: 'PUBLIC_TRANSIT',
        optimizationType: 'TIME',
        placeIds: [b, origin],
        originId: origin,
        startTime: '2027-01-11T09:30:00+09:00',
      };
      const plan = await api.recommendRoute(tripId, settings);
      assert.deepEqual(
        plan.recommendedPlaces.map((p) => p.placeId),
        [origin, b]
      );
      assert.ok(plan.totalMoveTimeMinutes > 0);
      assert.equal(
        Date.parse(plan.recommendedPlaces[1].estimatedArrivalTime) -
          Date.parse(settings.startTime),
        plan.totalMoveTimeMinutes * 60000
      );
      await assert.rejects(
        api.recommendRoute(tripId, { ...settings, placeIds: [a, 2147483647] }),
        { status: 404 }
      );
      const { recommendedPlaces, ...totals } = plan;
      const payload = {
        ...totals,
        places: recommendedPlaces.map(({ name, ...p }) => p),
        optimizationType: 'TIME',
      };
      const [{ routeId }, second] = await Promise.all([
        api.saveRoute(tripId, payload),
        api.saveRoute(tripId, payload),
      ]);
      assert.equal(second.routeId, routeId);
      await api.renameRoute(tripId, routeId, '이튿날');
      const [saved] = await api.listRoutes(tripId);
      assert.equal(saved.name, '이튿날');
      assert.deepEqual(
        saved.places.map((p) => p.placeId),
        [origin, b]
      );
      await api.deleteRoute(tripId, routeId);
      assert.deepEqual(await api.listRoutes(tripId), []);
      await api.updateTrip(tripId, {
        title: '일정 변경',
        endDate: trip.startDate,
      });
      const changed = await api.getTrip(tripId);
      assert.equal(changed.title, '일정 변경');
      assert.equal(changed.days?.length ?? 0, 0);
      assert.equal(changed.places.length, 3);
      assert.equal(changed.places.find((p) => p.id === a).visitDay, 1);
      assert.equal(
        changed.places.find((p) => p.id === b).visitDay ?? null,
        null
      );
      assert.equal(
        changed.places.find((p) => p.id === b).reservationMinute ?? null,
        null
      );
    })
);

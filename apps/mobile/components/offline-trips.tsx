import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { arrival, distance } from '../../shared/routeDisplay';
import { colors, textStyle } from '../lib/appearance';
import type { OfflineTrip } from '../lib/offline-trips';
import { AppPressable } from './AppPressable';
import { SwipeScreen } from './SwipeScreen';

const time = (minute: number) =>
  String(Math.floor(minute / 60)).padStart(2, '0') +
  ':' +
  String(minute % 60).padStart(2, '0');

function Itinerary({ trip }: { trip: OfflineTrip }) {
  const name = (id: number) =>
    trip.places.find((place) => place.id === id)?.name ?? '장소 정보 없음';
  const days = Array.from(
    new Set([
      ...trip.days.map((d) => d.day),
      ...trip.places.map((p) => p.visitDay ?? Infinity),
    ])
  ).sort((a, b) => a - b);
  return (
    <>
      <Text style={s.title} accessibilityRole="header">
        {trip.title}
      </Text>
      <Text style={s.meta}>
        {trip.region} · {trip.startDate} – {trip.endDate}
      </Text>
      <Text style={s.meta}>
        기기에 저장한 시각 · {new Date(trip.savedAt).toLocaleString('ko-KR')}
      </Text>
      {!trip.places.length && (
        <Text style={s.heading}>담은 장소가 없어요.</Text>
      )}
      {days.map((day) => {
        const plan = trip.days.find((d) => d.day === day);
        return (
          <View key={day}>
            <Text style={s.heading} accessibilityRole="header">
              {day === Infinity ? '날짜 미정' : day + '일차'}
            </Text>
            {plan && (
              <Text style={s.meta}>
                {time(plan.startMinute)} 출발
                {plan.originId ? ' · ' + name(plan.originId) : ''}
              </Text>
            )}
            {trip.places
              .filter((p) => (p.visitDay ?? Infinity) === day)
              .map((place, i) => (
                <View style={s.row} key={place.id}>
                  <Text style={s.label}>
                    {i + 1}. {place.name}
                  </Text>
                  <Text style={s.meta}>
                    {place.reservationMinute != null
                      ? time(place.reservationMinute) + ' 예약 · '
                      : ''}
                    {place.stayTimeMinutes}분 체류
                  </Text>
                  {!!place.address && (
                    <Text selectable style={s.body}>
                      {place.address}
                    </Text>
                  )}
                  {!!place.accessNote && (
                    <Text selectable style={s.memo}>
                      찾아가는 길 · {place.accessNote}
                    </Text>
                  )}
                </View>
              ))}
          </View>
        );
      })}
      {!!trip.routes.length && (
        <Text style={s.heading} accessibilityRole="header">
          저장한 동선
        </Text>
      )}
      {trip.routes.map((r, i) => (
        <View key={r.id} style={s.row}>
          <Text style={s.label}>{r.name || '동선 ' + (i + 1)}</Text>
          <Text style={s.meta}>
            {distance(r.totalDistanceMeters)} · 약 {r.totalMoveTimeMinutes}분
            이동
          </Text>
          {r.stops.map((stop, n) => (
            <Text style={s.body} key={n}>
              {n + 1}. {name(stop.id)}
              {stop.time && Number.isFinite(Date.parse(stop.time))
                ? '  ' + arrival(stop.time, trip.startDate, false)
                : ''}
            </Text>
          ))}
        </View>
      ))}
    </>
  );
}

export function OfflineTrips({
  trips,
  initialId,
  onClose,
  onRetry,
}: {
  trips: OfflineTrip[];
  initialId: number;
  onClose: () => void;
  onRetry: () => void;
}) {
  const [selected, select] = useState(initialId);
  const trip = trips.find((t) => t.id === selected);
  const back = () => (trip ? select(0) : onClose());
  return (
    <SwipeScreen style={s.root} inline onBack={back}>
      <View style={s.bar}>
        <AppPressable
          accessibilityRole="button"
          style={s.button}
          onPress={back}
        >
          <Text style={s.label}>{trip ? '‹ 저장한 일정' : '닫기'}</Text>
        </AppPressable>
        <AppPressable
          accessibilityRole="button"
          style={s.button}
          onPress={onRetry}
        >
          <Text style={s.label}>다시 연결</Text>
        </AppPressable>
      </View>
      <ScrollView key={selected} contentContainerStyle={s.content}>
        <Text style={s.memo}>
          오프라인 · 읽기 전용{'\n'}마지막으로 저장한 내용이에요. 편집과
          길안내는 연결 후 이용해 주세요.
        </Text>
        {trip ? (
          <Itinerary trip={trip} />
        ) : (
          <>
            <Text accessibilityRole="header" style={s.title}>
              최근 열어 본 여행
            </Text>
            {trips.map((item) => (
              <AppPressable
                accessibilityRole="button"
                key={item.id}
                style={s.row}
                onPress={() => select(item.id)}
              >
                <Text style={s.label}>{item.title} ›</Text>
                <Text style={s.meta}>
                  {item.region} · {item.startDate} – {item.endDate}
                </Text>
              </AppPressable>
            ))}
          </>
        )}
      </ScrollView>
    </SwipeScreen>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.paper },
  bar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
  },
  button: { minHeight: 48, justifyContent: 'center' },
  content: { padding: 18, paddingBottom: 50, gap: 8 },
  title: { ...textStyle.title, marginTop: 16 },
  heading: { ...textStyle.heading, marginTop: 22, marginBottom: 6 },
  label: { ...textStyle.label, fontSize: 16 },
  meta: textStyle.meta,
  body: { ...textStyle.meta, color: colors.text },
  memo: {
    ...textStyle.meta,
    color: colors.text,
    backgroundColor: colors.subtle,
    padding: 14,
    borderRadius: 10,
  },
  row: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    paddingVertical: 15,
    gap: 6,
  },
});

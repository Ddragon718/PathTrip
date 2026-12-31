import type { TripDetail } from '@pathtrip/api-client';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View, VirtualizedList } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { dayDate, daysIn, departure, hhmm } from '../../shared/itinerary';
import { colors, textStyle } from '../lib/appearance';
import { AppPressable as Pressable } from './AppPressable';
import type { ItineraryEdit } from './itinerary-editor';

// -1 shows all places, 0 shows unassigned places. Dates start at 1.
export function ItineraryDays({
  trip,
  day,
  onDay,
  onEdit,
}: {
  trip: TripDetail;
  day: number;
  onDay: (day: number) => void;
  onEdit: (edit: ItineraryEdit) => void;
}) {
  const count = daysIn(trip);
  const [width, setWidth] = useState(0);
  const pending = trip.places.filter((p) => !p.visitDay);
  const list = useRef<VirtualizedList<number>>(null);
  const plan = departure(trip, day);
  const origin = trip.places.find((p) => p.id === plan.originId);
  useEffect(() => {
    if (count > 1 && width > 0) {
      const offset = Math.max(0, (day + 1) * 100 + 60 - width / 2);
      list.current?.scrollToOffset({ offset, animated: false });
    }
  }, [day, count, width]);
  return (
    <View>
      {count > 1 && (
        <VirtualizedList<number>
          ref={list}
          onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0 }}
          contentContainerStyle={{ paddingHorizontal: 10 }}
          data={count}
          getItemCount={(n) => n + 2}
          getItem={(_, i) => i - 1}
          getItemLayout={(_, i) => ({ length: 100, offset: 100 * i, index: i })}
          keyExtractor={(n) => String(n)}
          extraData={day}
          renderItem={({ item: n }) => {
            const label =
              n === -1
                ? '전체 ' + trip.places.length
                : n === 0
                  ? '날짜 미정 ' + pending.length
                  : n + '일차 ' + dayDate(trip, n).slice(5).replace('-', '/');
            return (
              <Pressable
                style={s.date}
                hitSlop={0}
                accessibilityLabel={label}
                accessibilityRole="tab"
                accessibilityState={{ selected: n === day }}
                onPress={() => onDay(n)}
              >
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={[s.dateText, n === day && s.active]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          }}
        />
      )}
      {day > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="출발 시각과 출발지 수정"
          style={s.row}
          onPress={() => onEdit({ kind: 'departure', day })}
        >
          <Ionicons name="time-outline" size={18} color={colors.ink} />
          <Text style={s.label} numberOfLines={1}>
            {hhmm(plan.startMinute)} 출발 · {origin?.name ?? '첫 장소에서'}
          </Text>
          <Text style={textStyle.meta}>변경</Text>
        </Pressable>
      )}
      {day <= 0 && pending.length > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={'미정 ' + pending.length + '곳 날짜 함께 정하기'}
          style={s.row}
          onPress={() =>
            onEdit({ kind: 'assign', placeIds: pending.map((p) => p.id) })
          }
        >
          <Ionicons name="calendar-outline" size={17} color={colors.ink} />
          <Text style={s.label}>미정 {pending.length}곳 날짜 함께 정하기</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.muted} />
        </Pressable>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  date: {
    width: 100,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 46,
  },
  dateText: {
    ...textStyle.label,
    color: colors.muted,
    borderRadius: 10,
    overflow: 'hidden',
    paddingHorizontal: 7,
    paddingVertical: 7,
    fontSize: 13,
  },
  active: { color: colors.paper, backgroundColor: colors.ink },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 19,
    minHeight: 44,
  },
  label: { ...textStyle.label, flex: 1 },
});

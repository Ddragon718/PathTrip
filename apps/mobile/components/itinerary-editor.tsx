import {
  ApiError,
  type Place,
  type ScheduleChange,
  type Trip,
  type TripDetail,
} from '@pathtrip/api-client';
import { useRef, useState } from 'react';
import {
  Keyboard,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  dayDate,
  daysIn,
  departure,
  hhmm,
  parseTime,
} from '../../shared/itinerary';
import { colors, field, textStyle } from '../lib/appearance';
import { Alert } from '../lib/dialogs';
import DatePicker from './AppDatePicker';
import { SpringButton as Button } from './spring-button';

export type ItineraryEdit =
  | { kind: 'trip' }
  | { kind: 'departure'; day: number }
  | { kind: 'visit'; place: Place }
  | { kind: 'assign'; placeIds: number[] };

type Props = {
  trip: TripDetail;
  edit: ItineraryEdit;
  onClose: () => void;
  onSchedule: (change: ScheduleChange) => Promise<void>;
  onEditTrip: (
    change: Pick<Trip, 'title' | 'region' | 'startDate' | 'endDate'>
  ) => Promise<void>;
};
const headings = {
  trip: '여행 수정',
  departure: '출발 설정',
  visit: '방문 설정',
  assign: '날짜에 배정',
};
const priorityOptions = [
  ['HIGH', '꼭 가기'],
  ['MEDIUM', '가고 싶어요'],
  ['LOW', '여유가 되면'],
] as const;
const localDate = (day: string) => new Date(day + 'T12:00:00');
const dateValue = (date: Date) =>
  [
    String(date.getFullYear()).padStart(4, '0'),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');

function Calendar({
  title,
  value,
  min,
  max,
  select,
}: {
  title: string;
  value: string;
  min?: string;
  max?: string;
  select: (value: string) => void;
}) {
  return (
    <View style={s.row}>
      <Text style={[textStyle.label, s.grow]}>{title}</Text>
      <DatePicker
        locale="ko-KR"
        accessibilityLabel={title}
        value={localDate(value)}
        display={Platform.OS === 'ios' ? 'compact' : 'default'}
        mode="date"
        accentColor={colors.ink}
        {...(min && { minimumDate: localDate(min) })}
        {...(max && { maximumDate: localDate(max) })}
        onChange={(_, date) => {
          if (!date || !Number.isFinite(date.getTime())) return;
          const next = dateValue(date);
          if (
            next.length === 10 &&
            (!min || next >= min) &&
            (!max || next <= max)
          )
            select(next);
        }}
      />
    </View>
  );
}

function OriginPicker({
  places,
  selected,
  onSelect,
}: {
  places: Place[];
  selected: number | null;
  onSelect: (value: number | null) => void;
}) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const items = places.filter(
    (p) =>
      !p.locationUnavailable &&
      !p.googlePlaceId &&
      p.name.toLowerCase().includes(search.trim().toLowerCase())
  );
  const start = page * 8;
  return (
    <>
      <Text style={textStyle.label}>
        출발지 ·{' '}
        {places.find((p) => p.id === selected)?.name ?? '첫 번째 방문 장소'}
      </Text>
      {places.length > 8 && (
        <TextInput
          style={field}
          value={search}
          onChangeText={(v) => {
            setSearch(v);
            setPage(0);
          }}
          accessibilityLabel="출발지 검색"
          placeholder="숙소 또는 담은 장소 검색"
        />
      )}
      {[null, ...items.slice(start, start + 8)].map((p) => {
        const id = p?.id ?? null;
        return (
          <Button
            accessibilityRole="radio"
            key={id ?? 'first'}
            accessibilityState={{ checked: id === selected }}
            onPress={() => onSelect(id)}
            style={[s.option, id === selected && s.active]}
          >
            <Text style={[textStyle.label, id === selected && s.white]}>
              {p
                ? (p.category === 'HOTEL' ? '숙소 · ' : '') + p.name
                : '첫 번째 방문 장소'}
            </Text>
          </Button>
        );
      })}
      {items.length > 8 && (
        <View style={s.row}>
          <Button
            accessibilityRole="button"
            disabled={!page}
            style={s.option}
            onPress={() => setPage(page - 1)}
          >
            <Text style={page ? textStyle.label : textStyle.meta}>이전</Text>
          </Button>
          <Text style={textStyle.meta}>
            {page + 1} / {Math.ceil(items.length / 8)}
          </Text>
          <Button
            accessibilityRole="button"
            disabled={start + 8 >= items.length}
            style={s.option}
            onPress={() => setPage(page + 1)}
          >
            <Text
              style={
                start + 8 < items.length ? textStyle.label : textStyle.meta
              }
            >
              다음
            </Text>
          </Button>
        </View>
      )}
    </>
  );
}

export function ItineraryEditor({
  trip,
  edit,
  onClose,
  onSchedule,
  onEditTrip,
}: Props) {
  const place = edit.kind === 'visit' ? edit.place : null;
  const plan = departure(trip, edit.kind === 'departure' ? edit.day : 1);
  const [title, setTitle] = useState(trip.title);
  const [region, setRegion] = useState(trip.region);
  const [startDate, setStart] = useState(trip.startDate);
  const [endDate, setEnd] = useState(trip.endDate);
  const [startTime, setTime] = useState(hhmm(plan.startMinute));
  const [origin, setOrigin] = useState(plan.originId);
  const [day, setDay] = useState<number | null>(
    edit.kind === 'assign' ? 1 : (place?.visitDay ?? null)
  );
  const [reservation, setReservation] = useState(
    place?.reservationMinute != null ? hhmm(place.reservationMinute) : ''
  );
  const [stay, setStay] = useState(String(place?.stayTimeMinutes ?? 60));
  const [priority, setPriority] = useState<Place['priority']>(
    place?.priority ?? 'MEDIUM'
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const shorter = daysIn({ startDate, endDate }) < daysIn(trip);
  const warning =
    '줄어든 날짜의 장소는 날짜 미정으로 옮기고, 해당 날짜의 예약 시각과 출발 설정은 지워요.';
  const close = () => {
    if (!pending.current) onClose();
  };

  async function save() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      switch (edit.kind) {
        case 'trip':
          if (!title.trim() || !region.trim())
            return setError('여행 이름과 지역을 입력해 주세요.');
          await onEditTrip({
            title: title.trim(),
            region: region.trim(),
            startDate,
            endDate,
          });
          break;
        case 'departure': {
          const startMinute = parseTime(startTime);
          if (startMinute === null)
            return setError('출발 시각을 09:30처럼 입력해 주세요.');
          await onSchedule({
            kind: 'departure',
            day: edit.day,
            startMinute,
            originId: origin,
          });
          break;
        }
        case 'assign':
          if (!day || !edit.placeIds.length)
            return setError('배정할 날짜와 장소를 확인해 주세요.');
          await onSchedule({ kind: 'assign', day, placeIds: edit.placeIds });
          break;
        case 'visit': {
          const reservationMinute = day ? parseTime(reservation) : null;
          if (day && reservation.trim() && reservationMinute === null)
            return setError('예약 시각을 13:30처럼 입력하거나 비워 주세요.');
          if (!/^\d{1,4}$/.test(stay.trim()) || Number(stay) > 1440)
            return setError(
              '체류 시간은 0~1440분 사이의 정수로 입력해 주세요.'
            );
          await onSchedule({
            kind: 'visit',
            placeId: edit.place.id,
            day,
            reservationMinute,
            stayTimeMinutes: Number(stay),
            priority,
          });
        }
      }
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : '저장 결과를 확인하지 못했어요. 연결을 확인해 주세요.'
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  function submit() {
    Keyboard.dismiss();
    if (edit.kind === 'trip' && shorter) {
      Alert.alert('여행 기간을 줄일까요?', warning, [
        { text: '취소', style: 'cancel' },
        { text: '기간 변경', style: 'destructive', onPress: () => void save() },
      ]);
    } else void save();
  }
  return (
    <Modal
      visible
      presentationStyle="pageSheet"
      animationType="slide"
      allowSwipeDismissal={!busy}
      onRequestClose={close}
    >
      <SafeAreaProvider>
        <SafeAreaView style={s.page} edges={['left', 'right', 'bottom']}>
          <View style={s.top}>
            <Button
              accessibilityRole="button"
              onPress={close}
              disabled={busy}
              style={s.button}
            >
              <Text style={textStyle.label}>취소</Text>
            </Button>
            <Text accessibilityRole="header" style={textStyle.heading}>
              {headings[edit.kind]}
            </Text>
            <Button
              accessibilityRole="button"
              onPress={submit}
              disabled={busy}
              style={s.button}
            >
              <Text style={textStyle.label}>{busy ? '저장 중' : '저장'}</Text>
            </Button>
          </View>
          {!!error && (
            <Text style={s.error} accessibilityRole="alert">
              {error}
            </Text>
          )}
          <ScrollView
            contentContainerStyle={s.content}
            keyboardDismissMode="on-drag"
            automaticallyAdjustKeyboardInsets
            keyboardShouldPersistTaps="handled"
            pointerEvents={busy ? 'none' : 'auto'}
          >
            {edit.kind === 'trip' ? (
              <>
                <Text style={textStyle.label}>여행 이름</Text>
                <TextInput
                  style={field}
                  accessibilityLabel="여행 이름"
                  value={title}
                  onChangeText={setTitle}
                  maxLength={100}
                />
                <Text style={textStyle.label}>여행 지역</Text>
                <TextInput
                  style={field}
                  accessibilityLabel="여행 지역"
                  value={region}
                  onChangeText={setRegion}
                  maxLength={100}
                />
                <Calendar
                  title="출발일"
                  value={startDate}
                  select={(value) => {
                    setStart(value);
                    if (value > endDate) setEnd(value);
                  }}
                />
                <Calendar
                  title="돌아오는 날"
                  value={endDate}
                  min={startDate}
                  select={setEnd}
                />
                {shorter && <Text style={s.warning}>{warning}</Text>}
              </>
            ) : edit.kind === 'departure' ? (
              <>
                <Text style={textStyle.heading}>
                  {edit.day}일차 · {dayDate(trip, edit.day)}
                </Text>
                <Text style={textStyle.label}>출발 시각 · 한국 시간</Text>
                <TextInput
                  style={field}
                  accessibilityLabel="출발 시각"
                  placeholder="09:00"
                  value={startTime}
                  keyboardType="numbers-and-punctuation"
                  onChangeText={setTime}
                  maxLength={5}
                />
                <OriginPicker
                  places={trip.places}
                  selected={origin}
                  onSelect={setOrigin}
                />
              </>
            ) : (
              <>
                <Text style={textStyle.heading}>
                  {edit.kind === 'assign'
                    ? edit.placeIds.length + '곳을 함께 배정해요'
                    : edit.place.name}
                </Text>
                {edit.kind === 'visit' && (
                  <View style={s.row}>
                    {['날짜 미정', '날짜 지정'].map((name, i) => (
                      <Button
                        key={name}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: !!day === !!i }}
                        onPress={() =>
                          setDay(i ? (day ?? place?.visitDay ?? 1) : null)
                        }
                        style={[s.option, s.grow, !!day === !!i && s.active]}
                      >
                        <Text
                          style={[textStyle.label, !!day === !!i && s.white]}
                        >
                          {name}
                        </Text>
                      </Button>
                    ))}
                  </View>
                )}
                {day !== null && (
                  <Calendar
                    title={day + '일차'}
                    value={dayDate(trip, day)}
                    min={trip.startDate}
                    max={trip.endDate}
                    select={(next) =>
                      setDay(
                        daysIn({ startDate: trip.startDate, endDate: next })
                      )
                    }
                  />
                )}
                {edit.kind === 'visit' && (
                  <>
                    {day !== null ? (
                      <>
                        <Text style={textStyle.label}>
                          예약 시각 · 한국 시간 (선택)
                        </Text>
                        <TextInput
                          style={field}
                          accessibilityLabel="예약 시각"
                          value={reservation}
                          placeholder="예를 들어 13:30"
                          keyboardType="numbers-and-punctuation"
                          maxLength={5}
                          onChangeText={setReservation}
                        />
                      </>
                    ) : (
                      place?.reservationMinute != null && (
                        <Text style={s.warning}>
                          날짜 미정으로 저장하면 예약 시각이 지워져요.
                        </Text>
                      )
                    )}
                    <Text style={textStyle.label}>체류 시간 · 분</Text>
                    <TextInput
                      style={field}
                      accessibilityLabel="체류 시간(분)"
                      keyboardType="number-pad"
                      value={stay}
                      onChangeText={setStay}
                      maxLength={4}
                    />
                    <Text style={textStyle.label}>방문 우선순위</Text>
                    {priorityOptions.map(([value, name]) => (
                      <Button
                        key={value}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: priority === value }}
                        onPress={() => setPriority(value)}
                        style={[s.option, priority === value && s.active]}
                      >
                        <Text
                          style={[
                            textStyle.label,
                            priority === value && s.white,
                          ]}
                        >
                          {name}
                        </Text>
                      </Button>
                    ))}
                  </>
                )}
              </>
            )}
          </ScrollView>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.paper },
  grow: { flex: 1 },
  top: {
    paddingHorizontal: 12,
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomColor: colors.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  button: {
    minWidth: 52,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    minHeight: 48,
    alignItems: 'center',
    gap: 10,
    justifyContent: 'space-between',
  },
  content: { padding: 20, paddingBottom: 52, gap: 14 },
  option: {
    minHeight: 46,
    backgroundColor: colors.subtle,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  active: { backgroundColor: colors.ink },
  white: { color: colors.paper },
  warning: { ...textStyle.meta, color: colors.danger },
  error: {
    ...textStyle.meta,
    color: colors.danger,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
});

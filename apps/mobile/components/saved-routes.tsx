import { ApiError, type Place, type SavedRoute } from '@pathtrip/api-client';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { orderedStops } from '../../shared/itinerary';
import {
  arrival,
  distance,
  duration,
  roadNames,
} from '../../shared/routeDisplay';
import { colors, field, textStyle } from '../lib/appearance';
import { Alert } from '../lib/dialogs';
import { SpringButton as Button } from './spring-button';

type Props = {
  routes: SavedRoute[];
  places: Place[];
  loading: boolean;
  error: string;
  onRefresh: () => void;
  onOpen: (route: SavedRoute) => void;
  onGuide: (route: SavedRoute, index: number) => void;
  onRename: (route: SavedRoute, title: string) => Promise<void>;
  onDelete: (route: SavedRoute) => Promise<void>;
};

const label = (route: SavedRoute) => route.name || '저장한 동선 ' + route.id;
const validTime = (time?: string | null): time is string =>
  !!time && Number.isFinite(Date.parse(time));
const date = (time: string) =>
  new Date(time).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul' });

export function SavedRoutes({
  routes,
  places,
  loading,
  error,
  onRefresh,
  onOpen,
  onGuide,
  onRename,
  onDelete,
}: Props) {
  const [expanded, setExpanded] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [start, setStart] = useState(0);
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const busy = loading || saving;

  function toggle(id: number) {
    setExpanded(expanded === id ? null : id);
    setEditing(false);
    setStart(0);
    setNotice('');
  }

  async function change(route: SavedRoute, action: 'rename' | 'delete') {
    if (pending.current || busy) return;
    pending.current = true;
    setSaving(true);
    setNotice('');
    try {
      if (action === 'rename') {
        await onRename(route, name.trim());
      } else {
        await onDelete(route);
        setExpanded(null);
      }
      setEditing(false);
    } catch (cause) {
      setNotice(
        cause instanceof ApiError
          ? cause.message
          : '변경 결과를 확인할 수 없어요. 동선을 다시 불러와 확인해 주세요.'
      );
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  function confirmDelete(route: SavedRoute) {
    Alert.alert(
      '저장한 동선을 삭제할까요?',
      '‘' +
        label(route) +
        '’ 동선이 목록에서 사라져요. 여행에 담은 장소는 그대로 남아요.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '동선 삭제',
          style: 'destructive',
          onPress: () => void change(route, 'delete'),
        },
      ]
    );
  }

  return (
    <ScrollView
      style={s.fill}
      contentContainerStyle={s.list}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets
    >
      <View style={s.row}>
        <Text accessibilityRole="header" style={[textStyle.heading, s.fill]}>
          저장한 동선 {routes.length}
        </Text>
        {busy ? (
          <ActivityIndicator
            color={colors.ink}
            accessibilityLabel="동선 처리 중"
          />
        ) : (
          <Button
            accessibilityRole="button"
            accessibilityLabel="저장한 동선 다시 불러오기"
            onPress={() => {
              setNotice('');
              onRefresh();
            }}
            style={s.refresh}
          >
            <Ionicons name="refresh-outline" size={22} color={colors.ink} />
          </Button>
        )}
      </View>
      {!!error && (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      )}
      {!routes.length && !busy && !error && (
        <Text style={s.hint}>
          추천 동선에서 마음에 드는 경로를 저장하면 여기에서 다시 열 수 있어요.
        </Text>
      )}
      {routes.map((route) => {
        const open = route.id === expanded;
        const rows = route.places
          .slice()
          .sort((a, b) => a.visitOrder - b.visitOrder);
        const stops = orderedStops(route, places);
        const first = rows[0]?.estimatedArrivalTime;
        const minutes =
          route.totalMoveTimeSeconds != null
            ? duration(route.totalMoveTimeSeconds)
            : route.totalMoveTimeMinutes + '분';
        return (
          <View key={route.id} style={s.item}>
            <Button
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              disabled={busy}
              onPress={() => toggle(route.id)}
              style={s.row}
            >
              <View style={[s.fill, s.stack]}>
                <Text style={textStyle.meta}>
                  {validTime(route.createdAt)
                    ? date(route.createdAt) + ' 저장 · '
                    : ''}
                  {route.transportType
                    ? roadNames[route.transportType]
                    : '대중교통'}
                </Text>
                <Text
                  style={textStyle.heading}
                  numberOfLines={open ? undefined : 2}
                >
                  {label(route)}
                </Text>
                <Text style={textStyle.meta}>
                  {rows.length}곳 · {distance(route.totalDistanceMeters)} · 이동{' '}
                  {minutes}
                </Text>
                {!open && !!stops.length && (
                  <Text numberOfLines={1} style={s.preview}>
                    {stops.map((p) => p.name).join(' → ')}
                  </Text>
                )}
              </View>
              <Ionicons
                name={open ? 'chevron-up' : 'chevron-down'}
                color={colors.muted}
                size={19}
              />
            </Button>
            {open && (
              <View style={s.details}>
                {editing ? (
                  <>
                    <TextInput
                      autoFocus
                      style={field}
                      value={name}
                      onChangeText={setName}
                      maxLength={150}
                      editable={!busy}
                      accessibilityLabel="동선 이름"
                      placeholder="동선 이름"
                      returnKeyType="done"
                      onSubmitEditing={() => {
                        if (name.trim()) void change(route, 'rename');
                      }}
                    />
                    <View style={s.row}>
                      <Button
                        style={s.action}
                        accessibilityRole="button"
                        disabled={busy}
                        onPress={() => {
                          setEditing(false);
                          setNotice('');
                        }}
                      >
                        <Text style={textStyle.label}>취소</Text>
                      </Button>
                      <Button
                        style={[s.action, !name.trim() && s.disabled]}
                        accessibilityRole="button"
                        disabled={busy || !name.trim()}
                        onPress={() => void change(route, 'rename')}
                      >
                        <Text style={textStyle.label}>이름 저장</Text>
                      </Button>
                    </View>
                  </>
                ) : (
                  <View style={s.row}>
                    <Button
                      style={s.action}
                      accessibilityRole="button"
                      disabled={busy}
                      onPress={() => {
                        setName(label(route));
                        setEditing(true);
                        setNotice('');
                      }}
                    >
                      <Text style={textStyle.label}>이름 변경</Text>
                    </Button>
                    <Button
                      style={s.action}
                      accessibilityRole="button"
                      disabled={busy}
                      onPress={() => confirmDelete(route)}
                    >
                      <Text style={[textStyle.label, { color: colors.danger }]}>
                        동선 삭제
                      </Text>
                    </Button>
                  </View>
                )}
                {!!notice && (
                  <Text accessibilityRole="alert" style={s.error}>
                    {notice}
                  </Text>
                )}
                {!stops.length ? (
                  <Text style={s.hint}>
                    삭제됐거나 위치를 확인할 수 없는 장소가 있어요. 담은 장소를
                    확인하고 동선을 새로 만들어 주세요.
                  </Text>
                ) : (
                  <>
                    <Text style={textStyle.meta}>
                      {validTime(first) ? date(first) + ' 예정 · ' : ''}길안내를
                      시작할 장소를 선택하세요.
                    </Text>
                    {stops.map((place, index) => {
                      const time = rows[index]?.estimatedArrivalTime;
                      const selected = index === start;
                      return (
                        <Button
                          key={place.id}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: selected }}
                          disabled={busy || editing}
                          onPress={() => setStart(index)}
                          style={s.row}
                        >
                          <Ionicons
                            name={
                              selected ? 'radio-button-on' : 'radio-button-off'
                            }
                            color={selected ? colors.ink : colors.muted}
                            size={20}
                          />
                          <Text style={[textStyle.label, s.fill]}>
                            {index + 1}. {place.name}
                          </Text>
                          {validTime(time) && (
                            <Text style={textStyle.meta}>
                              {arrival(
                                time,
                                validTime(first) ? first : time,
                                false
                              )}
                            </Text>
                          )}
                        </Button>
                      );
                    })}
                    {!editing && (
                      <View style={s.row}>
                        <Button
                          disabled={busy}
                          style={s.action}
                          accessibilityRole="button"
                          onPress={() => onOpen(route)}
                        >
                          <Text style={textStyle.label}>동선 열기</Text>
                        </Button>
                        <Button
                          disabled={busy || !stops[start]}
                          style={[s.action, s.primary]}
                          accessibilityRole="button"
                          onPress={() => onGuide(route, start)}
                        >
                          <Text style={[textStyle.label, s.primaryText]}>
                            {start + 1}번부터 길안내
                          </Text>
                        </Button>
                      </View>
                    )}
                  </>
                )}
              </View>
            )}
          </View>
        );
      })}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 64 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46 },
  refresh: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  item: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
    paddingVertical: 20,
  },
  stack: { gap: 5 },
  details: { marginTop: 14, gap: 8 },
  action: {
    flex: 1,
    minHeight: 46,
    backgroundColor: colors.subtle,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    padding: 10,
  },
  primary: { backgroundColor: colors.ink },
  primaryText: { color: colors.paper, textAlign: 'center' },
  preview: { ...textStyle.meta, color: colors.text },
  disabled: { opacity: 0.45 },
  hint: { ...textStyle.meta, paddingVertical: 16 },
  error: { ...textStyle.meta, color: colors.danger, paddingVertical: 8 },
});

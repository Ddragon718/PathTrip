import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { koreaDate, period } from '../../shared/home-feed';
import { restoreWarning, type TripTrash } from '../../shared/use-trip-trash';
import { colors, textStyle } from '../lib/appearance';
import { Alert } from '../lib/dialogs';
import { SwipeScreen } from './SwipeScreen';
import { SpringButton as Button } from './spring-button';

export function TripTrashScreen({ trash }: { trash: TripTrash }) {
  const busy = trash.restoring !== null;
  const today = koreaDate();
  return (
    <Modal visible animationType="fade" onRequestClose={trash.close}>
      <SafeAreaProvider>
        <SwipeScreen style={s.page} enabled={!busy} onBack={trash.close}>
          <View style={s.header}>
            <Button
              style={s.back}
              accessibilityRole="button"
              accessibilityLabel="내 여행으로 돌아가기"
              disabled={busy}
              onPress={trash.close}
            >
              <Ionicons name="chevron-back" size={24} color={colors.ink} />
            </Button>
            <Text accessibilityRole="header" style={textStyle.heading}>
              삭제 보관함
            </Text>
          </View>
          <ScrollView contentContainerStyle={s.list}>
            {trash.phase === 'loading' && (
              <ActivityIndicator
                accessibilityLabel="삭제한 여행 불러오는 중"
                color={colors.ink}
              />
            )}
            {trash.error ? (
              <Text accessibilityRole="alert" style={s.error}>
                {trash.error}
              </Text>
            ) : null}
            {trash.phase === 'failed' && (
              <Button
                style={s.action}
                accessibilityRole="button"
                onPress={trash.open}
              >
                <Text style={textStyle.label}>다시 불러오기</Text>
              </Button>
            )}
            {!!trash.notice && (
              <Text accessibilityRole="alert" style={s.notice}>
                {trash.notice}
              </Text>
            )}
            {trash.phase === 'ready' &&
              (trash.items.length ? (
                <>
                  <Text style={textStyle.meta}>
                    여행을 복원하면 담은 장소와 동선도 내 여행에 다시 표시돼요.
                  </Text>
                  {trash.items.map((trip) => (
                    <View key={trip.id} style={s.row}>
                      <View style={s.info}>
                        <Text style={textStyle.meta}>
                          {trip.region} ·{' '}
                          {koreaDate(Date.parse(trip.deletedAt))} 삭제
                        </Text>
                        <Text style={s.title}>{trip.title}</Text>
                        <Text style={textStyle.meta}>
                          {period(trip, today)} · {trip.placeCount ?? 0}곳
                        </Text>
                      </View>
                      <Button
                        style={s.action}
                        accessibilityRole="button"
                        disabled={busy}
                        accessibilityLabel={trip.title + ' 여행 복원'}
                        onPress={() => {
                          const restore = () => void trash.restore(trip);
                          if (trip.destinationType === 'INTERNATIONAL')
                            return restore();
                          Alert.alert(
                            '‘' + trip.title + '’ 일정을 복원할까요?',
                            restoreWarning,
                            [
                              { text: '취소', style: 'cancel' },
                              { text: '복원', onPress: restore },
                            ]
                          );
                        }}
                      >
                        <Text style={textStyle.label}>
                          {trash.restoring === trip.id ? '복원 중…' : '복원'}
                        </Text>
                      </Button>
                    </View>
                  ))}
                </>
              ) : (
                <View style={s.empty}>
                  <Ionicons
                    name="trash-outline"
                    color={colors.muted}
                    size={30}
                  />
                  <Text style={textStyle.heading}>삭제한 여행이 없어요</Text>
                  <Button
                    style={s.action}
                    accessibilityRole="button"
                    onPress={trash.close}
                  >
                    <Text style={textStyle.label}>내 여행 보기</Text>
                  </Button>
                </View>
              ))}
          </ScrollView>
        </SwipeScreen>
      </SafeAreaProvider>
    </Modal>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.paper },
  header: {
    minHeight: 58,
    paddingHorizontal: 64,
    alignItems: 'center',
    justifyContent: 'center',
  },
  back: {
    position: 'absolute',
    left: 10,
    width: 46,
    height: 46,
    justifyContent: 'center',
    alignItems: 'center',
  },
  list: { paddingHorizontal: 21, paddingTop: 16, paddingBottom: 32, gap: 12 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  info: { flex: 1, gap: 4 },
  title: { ...textStyle.heading, fontSize: 17 },
  action: {
    backgroundColor: colors.subtle,
    borderRadius: 10,
    paddingHorizontal: 17,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: { paddingTop: 70, gap: 18, alignItems: 'center' },
  notice: {
    ...textStyle.label,
    padding: 14,
    backgroundColor: colors.subtle,
    borderRadius: 10,
  },
  error: { ...textStyle.meta, color: colors.danger },
});

import { useRef, useState } from 'react';
import { ApiError } from '@pathtrip/api-client';
import * as storage from '../lib/token-store';
import { colors, textStyle, field } from '../lib/appearance';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  Image,
  Modal,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AppPressable as Pressable } from './AppPressable';
import {
  avatarText,
  choices,
  historyTabs,
  historyWarning,
  trashHint,
  historyText,
  iconLabel,
  useMyPage,
  type MyPageProps,
} from '../../shared/useMyPage';
import { SwipeScreen } from './SwipeScreen';
import { Alert } from '../lib/dialogs';
import { chooseProfilePhoto } from '../lib/profile-photo';
import { passwordHint } from '../../shared/useAuthForm';

export function TravelBack({
  onPress,
  disabled = false,
  label = '내 여행',
}: {
  onPress: () => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <Pressable
      accessibilityLabel={
        label === '뒤로' ? '이전 화면' : label + '으로 돌아가기'
      }
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={s.back}
    >
      <Ionicons name="chevron-back" size={23} color={colors.ink} />
      <Text style={s.buttonText}>{label}</Text>
    </Pressable>
  );
}

function DeleteAccount({ api, user, onLogout }: MyPageProps) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submitting = useRef(false);
  function close() {
    if (submitting.current) return;
    setPassword('');
    setError('');
    setOpen(false);
  }
  async function remove() {
    if (submitting.current || !password) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20_000);
    try {
      await api.deleteAccount(password, controller.signal);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : '탈퇴 여부를 확인하지 못했어요. 연결을 확인하고 다시 로그인해 주세요.'
      );
      submitting.current = false;
      setBusy(false);
      return;
    } finally {
      clearTimeout(timer);
      setPassword('');
    }
    await storage
      .deleteItemAsync('pathtrip.bookmarks.' + user.id)
      .catch(() => {});
    setOpen(false);
    onLogout();
    Alert.alert('회원 탈퇴가 완료됐어요.');
  }
  return (
    <>
      <Pressable
        accessibilityRole="button"
        style={s.more}
        onPress={() => setOpen(true)}
      >
        <Text style={s.hint}>회원 탈퇴</Text>
      </Pressable>
      {open && (
        <Modal
          visible
          presentationStyle="pageSheet"
          animationType="slide"
          onRequestClose={close}
        >
          <ScrollView
            contentContainerStyle={s.scroll}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
          >
            <View style={s.card}>
              <Text accessibilityRole="header" style={s.title}>
                회원 탈퇴
              </Text>
              <Text style={s.body}>
                {user.nickname}님의 계정과 모든 여행, 휴지통, 활동 기록, 채널,
                질문과 답변이 즉시 삭제돼요. 다른 회원이 내 질문에 남긴 답변도
                함께 삭제돼요. 복구할 수 없어요.
              </Text>
              <TextInput
                style={s.field}
                accessibilityLabel="탈퇴 확인용 현재 비밀번호"
                placeholder="현재 비밀번호"
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                value={password}
                onChangeText={setPassword}
                editable={!busy}
              />
              {!!error && (
                <Text accessibilityRole="alert" style={s.error}>
                  {error}
                </Text>
              )}
              <View style={s.row}>
                <Pressable
                  accessibilityRole="button"
                  style={s.button}
                  disabled={busy}
                  onPress={close}
                >
                  <Text style={s.buttonText}>취소</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  style={s.button}
                  disabled={busy || !password}
                  onPress={() =>
                    Alert.alert(
                      '계정을 영구 삭제할까요?',
                      '탈퇴 후에는 복구할 수 없어요.',
                      [
                        { text: '취소', style: 'cancel' },
                        {
                          text: '영구 삭제',
                          style: 'destructive',
                          onPress: () => void remove(),
                        },
                      ]
                    )
                  }
                >
                  <Text
                    style={[
                      s.buttonText,
                      {
                        color: busy || !password ? colors.muted : colors.danger,
                      },
                    ]}
                  >
                    {busy ? '삭제 중…' : '회원 탈퇴'}
                  </Text>
                </Pressable>
              </View>
            </View>
          </ScrollView>
        </Modal>
      )}
    </>
  );
}

export function MyPage(props: MyPageProps) {
  const m = useMyPage(props);
  const { user, isDemo } = props;
  const profile = m.panel === 'profile';
  const passwordFields = [
    ['현재 비밀번호', m.current, m.setCurrent],
    ['새 비밀번호', m.password, m.setPassword],
    ['새 비밀번호 확인', m.confirm, m.setConfirm],
  ] as const;
  return (
    <SwipeScreen
      style={s.screen}
      enabled={!m.busy}
      inline={!!m.panel || m.trash}
      onBack={m.back}
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={s.bar}>
          <TravelBack
            onPress={m.back}
            label={m.panel || m.trash ? '뒤로' : '설정'}
            disabled={m.busy}
          />
          <Text accessibilityRole="header" style={s.pageTitle}>
            마이페이지
          </Text>
          <View style={{ width: 72 }} />
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={s.scroll}
        >
          <View style={s.card}>
            <View style={s.identity}>
              {m.photo ? (
                <Image
                  source={{ uri: m.photo }}
                  style={{ width: 62, height: 62, borderRadius: 31 }}
                  accessibilityLabel="프로필 사진"
                />
              ) : (
                <Text style={s.avatar}>
                  {avatarText(
                    profile ? m.nickname : user.nickname,
                    profile ? m.avatar : user.avatar
                  )}
                </Text>
              )}
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={s.title}>{user.nickname}</Text>
                <Text style={s.hint}>{isDemo ? '미리보기' : user.email}</Text>
              </View>
            </View>
            {isDemo ? (
              <Text style={s.body}>
                로그인하면 프로필과 비밀번호를 바꾸고 내 활동 기록을 볼 수
                있어요.
              </Text>
            ) : !m.panel ? (
              <View style={s.row}>
                <Pressable
                  style={s.button}
                  accessibilityRole="button"
                  onPress={() => m.edit('profile')}
                >
                  <Text style={s.buttonText}>프로필 수정</Text>
                </Pressable>
                <Pressable
                  style={s.button}
                  accessibilityRole="button"
                  onPress={() => m.edit('security')}
                >
                  <Text style={s.buttonText}>비밀번호 변경</Text>
                </Pressable>
              </View>
            ) : (
              <>
                {profile ? (
                  <>
                    <View style={s.row}>
                      <Pressable
                        style={[s.button, { flexDirection: 'row', gap: 6 }]}
                        accessibilityRole="button"
                        disabled={m.busy}
                        onPress={() => m.pickPhoto(chooseProfilePhoto)}
                      >
                        <Ionicons
                          name="images-outline"
                          size={19}
                          color={colors.ink}
                        />
                        <Text style={s.buttonText}>
                          {m.picking ? '사진 준비 중…' : '앨범에서 선택'}
                        </Text>
                      </Pressable>
                      {m.photo && (
                        <Pressable
                          style={s.button}
                          accessibilityRole="button"
                          disabled={m.busy}
                          onPress={() => m.chooseIcon(null)}
                        >
                          <Text style={s.buttonText}>사진 제거</Text>
                        </Pressable>
                      )}
                    </View>
                    <Text style={s.buttonText}>프로필 아이콘</Text>
                    <View style={s.choices}>
                      {choices.map((key) => (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={
                            key ? iconLabel[key] : '이름 첫 글자'
                          }
                          accessibilityState={{
                            selected: !m.photo && key === m.avatar,
                          }}
                          key={key ?? 'default'}
                          hitSlop={0}
                          disabled={m.busy}
                          style={[
                            s.choice,
                            !m.photo && key === m.avatar && s.selected,
                          ]}
                          onPress={() => m.chooseIcon(key)}
                        >
                          <Text style={s.symbol}>
                            {avatarText(m.nickname, key)}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                    <Text style={s.buttonText}>닉네임</Text>
                    <TextInput
                      accessibilityLabel="닉네임"
                      style={s.field}
                      maxLength={30}
                      value={m.nickname}
                      onChangeText={m.setNickname}
                      placeholder="중복 없이 2~30자 입력"
                      editable={!m.busy}
                    />
                  </>
                ) : (
                  <>
                    <Text style={s.hint}>
                      {passwordHint}
                      {'\n'}변경하면 모든 기기에서 다시 로그인해야 해요.
                    </Text>
                    {passwordFields.map(([label, value, set], i) => (
                      <View key={label} style={{ gap: 7 }}>
                        <Text style={s.buttonText}>{label}</Text>
                        <TextInput
                          accessibilityLabel={label}
                          style={s.field}
                          value={value}
                          onChangeText={set}
                          secureTextEntry
                          textContentType={i === 0 ? 'password' : 'newPassword'}
                          autoCapitalize="none"
                          autoCorrect={false}
                        />
                      </View>
                    ))}
                  </>
                )}
                {m.error ? (
                  <Text accessibilityRole="alert" style={s.error}>
                    {m.error}
                  </Text>
                ) : null}
                <View style={s.row}>
                  <Pressable
                    disabled={m.busy}
                    style={s.button}
                    onPress={() => m.edit(null)}
                    accessibilityRole="button"
                  >
                    <Text style={s.buttonText}>취소</Text>
                  </Pressable>
                  <Pressable
                    disabled={m.busy}
                    style={[s.button, s.save]}
                    onPress={m.save}
                    accessibilityRole="button"
                  >
                    <Text style={[s.buttonText, { color: 'white' }]}>
                      {m.picking
                        ? '사진 준비 중…'
                        : m.busy
                          ? '저장 중…'
                          : profile
                            ? '프로필 저장'
                            : '비밀번호 변경'}
                    </Text>
                  </Pressable>
                </View>
              </>
            )}
            {m.feedback ? (
              <Text accessibilityRole="alert" style={s.body}>
                {m.feedback}
              </Text>
            ) : null}
          </View>
          {!isDemo && (
            <>
              <View style={s.sectionHeading}>
                <Text style={s.title} accessibilityRole="header">
                  {m.trash ? '휴지통' : '활동 기록'}
                </Text>
                <Pressable
                  style={s.toggle}
                  accessibilityRole="button"
                  disabled={m.busy}
                  onPress={m.toggleTrash}
                >
                  <Ionicons
                    name={m.trash ? 'chevron-back' : 'trash-outline'}
                    size={18}
                    color={colors.ink}
                  />
                  <Text style={s.buttonText}>
                    {m.trash ? '활동 기록' : '휴지통'}
                  </Text>
                </Pressable>
              </View>
              <View style={s.tabs}>
                {(['travel', 'account'] as const).map((key) => (
                  <Pressable
                    key={key}
                    hitSlop={0}
                    style={[s.button, key === m.kind && s.active]}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: key === m.kind }}
                    disabled={m.busy}
                    onPress={() => m.select(key)}
                  >
                    <Text style={s.buttonText}>{historyTabs[key]}</Text>
                  </Pressable>
                ))}
              </View>
              {m.trash ? (
                <Text style={s.hint}>{trashHint}</Text>
              ) : (
                m.kind === 'account' && (
                  <Text style={s.hint}>
                    기록 기능을 시작한 이후의 로그인과 변경 내역이에요.
                  </Text>
                )
              )}
              {!!m.historyNote && (
                <Text accessibilityRole="alert" style={s.body}>
                  {m.historyNote}
                </Text>
              )}
              <View style={s.card}>
                {m.rows.map((item) => {
                  const row = historyText(item);
                  return (
                    <View key={row.key} style={s.event}>
                      <View style={s.eventIcon}>
                        <Ionicons
                          name={
                            item.action === 'PLACE'
                              ? 'location-outline'
                              : item.action === 'ROUTE'
                                ? 'map-outline'
                                : item.action === 'TRIP'
                                  ? 'bag-outline'
                                  : item.action === 'LOGIN'
                                    ? 'log-in-outline'
                                    : item.action === 'PROFILE_UPDATED'
                                      ? 'person-outline'
                                      : 'lock-closed-outline'
                          }
                          color={colors.ink}
                          size={19}
                        />
                      </View>
                      <View style={{ flex: 1, gap: 4 }}>
                        {m.kind === 'travel' && (
                          <Text style={s.hint}>
                            {row.label}
                            {row.trip ? ' · ' + row.trip : ''}
                          </Text>
                        )}
                        <Text style={s.eventName}>{row.title}</Text>
                        <Text style={s.hint}>{row.date}</Text>
                        {!!row.deadline && (
                          <Text style={s.error}>{row.deadline}</Text>
                        )}
                      </View>
                      <Pressable
                        hitSlop={0}
                        disabled={m.busy || m.loading}
                        style={s.move}
                        accessibilityRole="button"
                        accessibilityLabel={
                          row.title +
                          ' ' +
                          row.date +
                          (m.trash ? ' 복원' : ' 기록 삭제')
                        }
                        onPress={() => {
                          if (m.trash) return void m.move(item);
                          Alert.alert(row.title, historyWarning, [
                            { text: '취소', style: 'cancel' },
                            {
                              text: '휴지통으로 이동',
                              style: 'destructive',
                              onPress: () => void m.move(item),
                            },
                          ]);
                        }}
                      >
                        {m.trash ? (
                          <Text style={s.buttonText}>복원</Text>
                        ) : (
                          <Ionicons
                            name="trash-outline"
                            size={20}
                            color={colors.danger}
                          />
                        )}
                      </Pressable>
                    </View>
                  );
                })}
                {m.loading ? (
                  <Text style={s.hint}>기록을 불러오고 있어요…</Text>
                ) : m.historyError ? (
                  <Text style={s.error}>{m.historyError}</Text>
                ) : !m.rows.length ? (
                  <Text style={s.hint}>
                    {m.trash
                      ? '이 분류의 휴지통이 비어 있어요.'
                      : '아직 기록이 없어요.'}
                  </Text>
                ) : null}
                {!m.loading && (m.more || m.historyError) ? (
                  <Pressable
                    style={s.more}
                    accessibilityRole="button"
                    disabled={m.busy}
                    onPress={m.historyError ? m.retry : m.next}
                  >
                    <Text style={s.buttonText}>
                      {m.historyError ? '다시 시도' : '이전 기록 더 보기'}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </>
          )}
          <Pressable
            accessibilityRole="button"
            style={s.more}
            disabled={m.busy}
            onPress={props.onLogout}
          >
            <Text style={[s.buttonText, !isDemo && { color: colors.danger }]}>
              {isDemo ? '로그인으로 이동' : '로그아웃'}
            </Text>
          </Pressable>
          {!isDemo && !m.panel && !m.trash && !m.busy && (
            <DeleteAccount {...props} />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SwipeScreen>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    minHeight: 61,
  },
  pageTitle: { ...textStyle.heading, textAlign: 'center', flex: 1 },
  back: {
    minHeight: 48,
    minWidth: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  scroll: { paddingHorizontal: 22, paddingTop: 8, paddingBottom: 35, gap: 15 },
  card: {
    gap: 16,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: {
    fontSize: 28,
    fontWeight: '700',
    color: colors.paper,
    backgroundColor: colors.ink,
    width: 62,
    lineHeight: 62,
    textAlign: 'center',
    borderRadius: 31,
    overflow: 'hidden',
  },
  title: textStyle.heading,
  body: { color: colors.ink, fontSize: 15, lineHeight: 22 },
  hint: { color: colors.text, fontSize: 13, lineHeight: 19 },
  row: { flexDirection: 'row', gap: 10 },
  button: {
    flex: 1,
    backgroundColor: colors.subtle,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 5,
  },
  buttonText: {
    fontSize: 15,
    color: colors.ink,
    fontWeight: '700',
    textAlign: 'center',
  },
  choices: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  choice: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 48,
    height: 48,
    backgroundColor: colors.subtle,
    borderRadius: 24,
  },
  selected: {
    backgroundColor: colors.selected,
    borderWidth: 2,
    borderColor: colors.ink,
  },
  symbol: { fontSize: 23, color: colors.ink },
  field,
  error: { fontSize: 14, lineHeight: 20, color: colors.danger },
  save: { backgroundColor: colors.ink, flex: 1.6 },
  tabs: {
    backgroundColor: colors.subtle,
    padding: 4,
    borderRadius: 12,
    flexDirection: 'row',
  },
  active: { backgroundColor: '#fff' },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  toggle: {
    minHeight: 44,
    paddingHorizontal: 13,
    backgroundColor: colors.subtle,
    borderRadius: 10,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
  },
  move: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 44,
    minHeight: 44,
  },
  event: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
    paddingBottom: 13,
  },
  eventIcon: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 19,
    backgroundColor: colors.subtle,
  },
  eventName: { fontSize: 16, color: colors.ink, fontWeight: '700' },
  more: { minHeight: 48, justifyContent: 'center', alignItems: 'center' },
});

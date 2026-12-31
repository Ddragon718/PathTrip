import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  ApiError,
  type CommunityRegion,
  type NeighborhoodPost,
  type PathTripClient,
} from '@pathtrip/api-client';
import { colors, field, textStyle } from '../lib/appearance';
import { Alert } from '../lib/dialogs';
import { SpringButton as Button } from './spring-button';
import { SwipeScreen } from './SwipeScreen';
import { CommunityActions } from './report-post';

const Client = createContext<PathTripClient | null>(null);
export function NeighborhoodProvider({
  api,
  children,
}: {
  api: PathTripClient;
  children: ReactNode;
}) {
  return <Client.Provider value={api}>{children}</Client.Provider>;
}

export function NeighborhoodEntry({
  demo,
  compact = false,
  onBlocked,
}: {
  demo: boolean;
  compact?: boolean;
  onBlocked: () => void;
}) {
  const api = useContext(Client);
  const [open, setOpen] = useState(false);
  function show() {
    Keyboard.dismiss();
    if (demo || !api) {
      Alert.alert(
        '동네에 물어보기',
        '로그인하면 내 동네를 설정하거나 여행할 지역을 검색해 질문과 답변을 남길 수 있어요.'
      );
      return;
    }
    setOpen(true);
  }
  return (
    <>
      <Button
        accessibilityRole="button"
        accessibilityLabel="동네에 물어보기"
        style={compact ? s.icon : s.entry}
        onPress={show}
      >
        <Ionicons name="chatbubbles-outline" size={23} color={colors.ink} />
        {!compact && (
          <>
            <View style={s.flex}>
              <Text style={textStyle.label}>동네에 물어보기</Text>
              <Text style={textStyle.meta}>여행지 소식과 이웃의 답변</Text>
            </View>
            <Ionicons name="chevron-forward" size={17} color={colors.muted} />
          </>
        )}
      </Button>
      {open && api && !demo && (
        <Board api={api} close={() => setOpen(false)} onBlocked={onBlocked} />
      )}
    </>
  );
}

type Region = CommunityRegion;
type Post = NeighborhoodPost;
type Page = { items: Post[]; hasMore: boolean };
const message = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : '연결을 확인한 뒤 다시 시도해 주세요.';

function Control({
  label,
  onPress,
  primary = false,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
}) {
  return (
    <Button
      accessibilityRole="button"
      style={[s.control, primary && s.primary, disabled && s.disabled]}
      disabled={disabled}
      onPress={onPress}
    >
      <Text style={[textStyle.label, primary && s.white]}>{label}</Text>
    </Button>
  );
}
function Author({ item, answer = false }: { item: Post; answer?: boolean }) {
  return (
    <View style={s.wrap}>
      <Text style={textStyle.meta}>
        {item.author}
        {item.mine ? ' · 나' : ''} ·{' '}
        {new Date(item.createdAt).toLocaleDateString('ko-KR')}
      </Text>
      {answer && item.local && <Text style={s.badge}>내 동네 설정</Text>}
      {answer && item.visited && <Text style={s.badge}>최근 방문 인증</Text>}
    </View>
  );
}

function Board({
  api,
  close,
  onBlocked,
}: {
  api: PathTripClient;
  close: () => void;
  onBlocked: () => void;
}) {
  const [home, setHome] = useState<Region | null>(null);
  const [area, setArea] = useState<Region | null>(null);
  const [query, setQuery] = useState('');
  const [mine, setMine] = useState(false);
  const [question, setQuestion] = useState<Post | null>(null);
  const [page, setPage] = useState(1);
  const [answerPage, setAnswerPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [data, setData] = useState<Page | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [composer, setComposer] = useState(false);
  const [body, setBody] = useState('');
  const writing = useRef(false);
  const [busy, setBusy] = useState(false);
  const refresh = () => setVersion((v) => v + 1);
  const hasBoard = !!(question || mine || area);
  const current = question ? answerPage : page;
  const step = question ? setAnswerPage : setPage;

  useEffect(() => {
    let active = true;
    setError('');
    setData(null);
    async function read() {
      if (!ready) {
        const region = await api.myNeighborhood();
        if (active) {
          setArea(region);
          setHome(region);
          setReady(true);
        }
        return;
      }
      const result = question
        ? await api.answers(question.id, current)
        : mine
          ? await api.myQuestions(current)
          : area
            ? await api.questions(area.id, current)
            : null;
      if (!active) return;
      if (result && !result.items.length && current > 1) step(current - 1);
      else setData(result);
    }
    void read().catch((e) => {
      if (!active) return;
      if (question && e instanceof ApiError && e.status === 404) {
        setQuestion(null);
        setComposer(false);
        setBody('');
        Alert.alert('질문을 볼 수 없어요', message(e));
      } else setError(message(e));
    });
    return () => {
      active = false;
    };
  }, [api, ready, area, mine, current, question, version, step]);

  async function write(task: () => Promise<void>) {
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    Keyboard.dismiss();
    try {
      await task();
    } catch (e) {
      Alert.alert('처리하지 못했어요', message(e));
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }
  function board(region: Region | null, own = false) {
    setData(null);
    setQuery('');
    setArea(region);
    setMine(own);
    setQuestion(null);
    setPage(1);
    refresh();
  }
  function back() {
    if (busy) return;
    Keyboard.dismiss();
    if (composer) {
      const cancel = () => {
        setBody('');
        setComposer(false);
      };
      if (!body.trim()) return cancel();
      Alert.alert('작성하던 글을 지울까요?', '아직 등록되지 않았어요.', [
        { text: '계속 작성', style: 'cancel' },
        { text: '지우기', style: 'destructive', onPress: cancel },
      ]);
    } else if (question) {
      setData(null);
      setQuestion(null);
    } else if (mine) board(area);
    else close();
  }
  function search() {
    if (!query.trim()) return;
    void write(async () => board(await api.searchNeighborhood(query.trim())));
  }
  function changeHome(region: Region | null) {
    Alert.alert(
      region
        ? '내 동네로 설정할까요? · ' + region.label
        : '내 동네 설정을 해제할까요?',
      '내 동네는 직접 선택하는 정보예요. 해당 지역의 답변에는 ‘내 동네 설정’ 표시가 붙어요. 거주지 인증은 아니에요.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: region ? '설정' : '해제',
          onPress: () =>
            void write(async () => {
              await api.setNeighborhood(region?.id ?? null);
              setHome(region);
              refresh();
            }),
        },
      ]
    );
  }
  function submit() {
    const text = body.trim();
    if (text.length < 2 || (!question && !area)) return;
    Alert.alert(
      question ? '답변을 등록할까요?' : '질문을 등록할까요?',
      question
        ? '닉네임과 답변을 회원에게 공개해요. 이 지역을 내 동네로 설정했거나 유효한 방문 인증이 있으면 해당 표시도 함께 보여요.'
        : '닉네임과 질문이 이 지역의 회원과 여행자에게 보여요. 내 동네 설정은 질문에 표시되지 않아요.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '등록',
          onPress: () =>
            void write(async () => {
              if (question) await api.answerQuestion(question.id, text);
              else if (area) await api.askQuestion(area.id, text);
              setBody('');
              setComposer(false);
              step(1);
              refresh();
            }),
        },
      ]
    );
  }
  function remove(item: Post, answer: boolean) {
    Alert.alert(
      answer ? '답변을 삭제할까요?' : '질문을 삭제할까요?',
      answer
        ? '삭제한 답변은 되돌릴 수 없어요.'
        : '이 질문에 달린 답변도 볼 수 없게 돼요.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '삭제',
          style: 'destructive',
          onPress: () =>
            void write(async () => {
              await api.deleteCommunityPost(
                answer ? 'ANSWER' : 'QUESTION',
                item.id
              );
              if (!answer) setQuestion(null);
              refresh();
            }),
        },
      ]
    );
  }
  function controls(item: Post, answer: boolean) {
    return (
      <>
        <CommunityActions
          api={api}
          item={item}
          kind={answer ? 'ANSWER' : 'QUESTION'}
          onBlocked={(id) => {
            setData(null);
            if (question?.userId === id) setQuestion(null);
            refresh();
            onBlocked();
          }}
        />
        {item.canDelete && (
          <Button
            accessibilityRole="button"
            style={s.destructive}
            disabled={busy}
            onPress={() => remove(item, answer)}
          >
            <Text style={s.danger}>{answer ? '답변 삭제' : '질문 삭제'}</Text>
          </Button>
        )}
      </>
    );
  }
  const label = question?.region.label ?? (mine ? '내 질문' : area?.label);
  const loading = !error && (!ready || (hasBoard && !data));
  return (
    <Modal
      visible
      presentationStyle="fullScreen"
      animationType="slide"
      onRequestClose={back}
    >
      <SwipeScreen style={s.page} inline enabled={!busy} onBack={back}>
        <View style={s.header}>
          <Button
            accessibilityRole="button"
            accessibilityLabel="뒤로"
            disabled={busy}
            onPress={back}
            style={s.icon}
          >
            <Ionicons name="chevron-back" size={24} color={colors.ink} />
          </Button>
          <Text accessibilityRole="header" style={textStyle.heading}>
            {composer
              ? question
                ? '답변 쓰기'
                : '질문 쓰기'
              : question
                ? '동네 답변'
                : '동네에 물어보기'}
          </Text>
          <Button
            accessibilityRole="button"
            accessibilityLabel="새로고침"
            disabled={busy || loading || composer}
            onPress={refresh}
            style={s.icon}
          >
            {!composer &&
              (busy || loading ? (
                <ActivityIndicator color={colors.ink} />
              ) : (
                <Ionicons name="refresh-outline" size={22} color={colors.ink} />
              ))}
          </Button>
        </View>
        <ScrollView
          key={[question?.id, current, mine, composer, area?.id].join('-')}
          contentContainerStyle={s.body}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
          {!question && !composer && ready && (
            <>
              <View style={s.row}>
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  editable={!busy}
                  maxLength={100}
                  onSubmitEditing={search}
                  returnKeyType="search"
                  accessibilityLabel="동네 검색"
                  placeholder="시·군·구 검색  예) 경북 경주시"
                  placeholderTextColor={colors.muted}
                  style={[field, s.flex]}
                />
                <Control
                  label="검색"
                  primary
                  disabled={busy || !query.trim()}
                  onPress={search}
                />
              </View>
              <View style={s.wrap}>
                {home && (
                  <Control
                    label={'내 동네 · ' + home.label}
                    disabled={busy}
                    onPress={() => board(home)}
                  />
                )}
                <Control
                  label="내 질문"
                  primary={mine}
                  disabled={busy}
                  onPress={() => board(area, true)}
                />
              </View>
              {!area && !mine && (
                <View style={s.empty}>
                  <Text style={textStyle.title}>어디가 궁금하세요?</Text>
                  <Text style={textStyle.meta}>
                    여행할 지역을 검색해 자유롭게 물어보세요. 자주 보는 지역은
                    내 동네로 설정할 수 있어요.
                  </Text>
                </View>
              )}
            </>
          )}
          {!!label && (
            <View style={s.wrap}>
              <Text style={textStyle.title}>{label}</Text>
              {!mine && !question && !composer && area && (
                <Control
                  label={
                    home?.id === area.id ? '내 동네 해제' : '내 동네로 설정'
                  }
                  disabled={busy}
                  onPress={() => changeHome(home?.id === area.id ? null : area)}
                />
              )}
            </View>
          )}
          {question && (
            <View style={s.item}>
              <Author item={question} />
              <Text selectable style={s.question}>
                {question.body}
              </Text>
              {!composer && controls(question, false)}
            </View>
          )}
          {composer ? (
            <View style={s.compose}>
              <TextInput
                autoFocus
                multiline
                editable={!busy}
                maxLength={1000}
                value={body}
                onChangeText={setBody}
                accessibilityLabel={question ? '답변 내용' : '질문 내용'}
                style={[field, s.input]}
                textAlignVertical="top"
                placeholder={
                  question
                    ? '직접 아는 여행 팁을 들려주세요.'
                    : '예) 아이와 함께 가기 좋은 산책길이 있을까요?'
                }
                placeholderTextColor={colors.muted}
              />
              <Text style={textStyle.meta}>
                집 주소나 연락처는 적지 마세요. {body.length} / 1,000자
              </Text>
              <Control
                label={busy ? '등록 중…' : question ? '답변 등록' : '질문 등록'}
                primary
                disabled={busy || body.trim().length < 2}
                onPress={submit}
              />
            </View>
          ) : (
            <>
              {ready && ((!mine && area) || question) && (
                <Control
                  label={question ? '답변 쓰기' : '질문 쓰기'}
                  primary
                  disabled={busy || loading || !!error}
                  onPress={() => setComposer(true)}
                />
              )}
              {question && <Text style={textStyle.heading}>답변 · 최신순</Text>}
              {!!error && (
                <>
                  <Text accessibilityRole="alert" style={s.danger}>
                    {error}
                  </Text>
                  <Control label="다시 불러오기" onPress={refresh} />
                </>
              )}
              {data && !data.items.length && (
                <Text style={textStyle.meta}>
                  {question
                    ? '아직 답변이 없어요.'
                    : mine
                      ? '아직 작성한 질문이 없어요.'
                      : '첫 질문을 남겨 보세요.'}
                </Text>
              )}
              {data?.items.map((item) =>
                question ? (
                  <View key={item.id} style={s.item}>
                    <Author item={item} answer />
                    <Text selectable style={s.text}>
                      {item.body}
                    </Text>
                    {controls(item, true)}
                  </View>
                ) : (
                  <Button
                    key={item.id}
                    style={s.item}
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => {
                      setData(null);
                      setQuestion(item);
                      setAnswerPage(1);
                    }}
                  >
                    <Author item={item} />
                    <Text style={s.question} numberOfLines={4}>
                      {item.body}
                    </Text>
                    <Text style={textStyle.meta}>
                      {mine ? item.region.label + ' · ' : ''}답변{' '}
                      {item.answerCount}개
                    </Text>
                  </Button>
                )
              )}
              {data && (current > 1 || data.hasMore) && (
                <View style={s.row}>
                  <Control
                    label="이전"
                    disabled={busy || current === 1}
                    onPress={() => step(current - 1)}
                  />
                  <Text style={textStyle.meta}>{current}페이지</Text>
                  <Control
                    label="다음"
                    disabled={busy || !data.hasMore}
                    onPress={() => step(current + 1)}
                  />
                </View>
              )}
            </>
          )}
        </ScrollView>
      </SwipeScreen>
    </Modal>
  );
}
const s = StyleSheet.create({
  flex: { flex: 1 },
  page: { flex: 1, backgroundColor: colors.paper },
  icon: {
    width: 46,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  entry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    marginVertical: 10,
    backgroundColor: colors.subtle,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    justifyContent: 'space-between',
    minHeight: 60,
  },
  body: { paddingHorizontal: 21, paddingBottom: 38, gap: 16 },
  row: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  control: {
    minHeight: 46,
    paddingHorizontal: 15,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.subtle,
    borderRadius: 11,
  },
  primary: { backgroundColor: colors.ink },
  white: { color: colors.paper },
  disabled: { opacity: 0.45 },
  item: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    gap: 10,
    paddingVertical: 15,
  },
  empty: { gap: 14, marginTop: 52 },
  compose: { gap: 12 },
  input: { paddingVertical: 16, minHeight: 166, lineHeight: 24 },
  question: {
    fontSize: 18,
    fontWeight: '600',
    lineHeight: 26,
    color: colors.ink,
  },
  text: { fontSize: 16, lineHeight: 25, color: colors.text },
  destructive: {
    alignSelf: 'flex-end',
    minHeight: 44,
    justifyContent: 'center',
  },
  danger: { ...textStyle.meta, color: colors.danger },
  badge: {
    ...textStyle.label,
    borderRadius: 6,
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: colors.subtle,
  },
});

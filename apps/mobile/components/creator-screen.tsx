import { useEffect, useState, type ComponentProps } from 'react';
import {
  ActivityIndicator,
  AppState,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import type {
  CreatorIdentity,
  CreatorPost,
  CreatorProfile,
} from '@pathtrip/api-client';
import { avatarText } from '../../shared/useMyPage';
import {
  useCreator,
  usePostEditor,
  type CreatorProps,
  type CreatorState,
} from '../../shared/useCreator';
import {
  deleteQuestion,
  visibility,
  postNotice,
  pinNotice,
  type CreatorApi,
} from '../../shared/creator';
import { Alert } from '../lib/dialogs';
import { SwipeScreen } from './SwipeScreen';
import { TravelNav, dockSpace } from './travel-nav';
import { MyPage } from './MyPage';
import { AppPressable as Pressable } from './AppPressable';

const ink = '#173E35',
  lime = '#D7EA8A',
  paper = '#FFFDF9';
function Action({
  title,
  onPress,
  icon,
  disabled = false,
  soft = false,
}: {
  title: string;
  onPress: () => void;
  icon?: ComponentProps<typeof Ionicons>['name'];
  disabled?: boolean;
  soft?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      hitSlop={2}
      style={[s.action, soft && s.soft, disabled && s.disabled]}
      disabled={disabled}
      onPress={onPress}
    >
      {icon && <Ionicons name={icon} size={17} color={soft ? ink : paper} />}
      <Text style={[s.actionText, soft && s.green]}>{title}</Text>
    </Pressable>
  );
}
function Avatar({
  person,
  big = false,
}: {
  person: CreatorIdentity;
  big?: boolean;
}) {
  return (
    <View style={[s.avatar, big && s.bigAvatar]}>
      <Text style={[s.initial, big && { fontSize: 25 }]}>
        {avatarText(person.nickname, person.avatar)}
      </Text>
    </View>
  );
}

function Channel({
  profile: p,
  c,
}: {
  profile: CreatorProfile;
  c: CreatorState;
}) {
  return (
    <View style={s.channel}>
      <LinearGradient
        colors={['#173E35', '#235A48']}
        style={s.banner}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      >
        <View style={s.arc} />
        <View style={[s.arc, { top: -125, right: -107 }]} />
        <View style={s.row}>
          <Avatar person={p} big />
          <View style={s.flex}>
            <Text style={s.eyebrow}>
              {c.mine ? '나의 여행 채널' : '여행 채널'}
            </Text>
            <Text
              style={s.name}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.72}
              accessibilityLabel={p.nickname}
            >
              {p.nickname}
            </Text>
          </View>
        </View>
        {!!p.bio && <Text style={s.bio}>{p.bio}</Text>}
        <View style={s.stats}>
          <View style={s.stat}>
            <Text style={s.value}>{p.postCount}</Text>
            <Text style={s.label}>게시물</Text>
          </View>
          {(['followers', 'following'] as const).map((kind) => {
            const name = kind === 'followers' ? '팔로워' : '팔로잉';
            const count =
              kind === 'followers' ? p.followerCount : p.followingCount;
            return (
              <Pressable
                key={kind}
                accessibilityRole="button"
                accessibilityLabel={name + ' ' + count + '명'}
                hitSlop={0}
                style={[s.stat, s.border]}
                onPress={() => c.open({ feed: p.id, people: kind })}
              >
                <Text style={s.value}>{count}</Text>
                <Text style={s.label}>{name}</Text>
              </Pressable>
            );
          })}
        </View>
      </LinearGradient>
      {c.mine ? (
        <View style={s.toolbar}>
          <View style={s.flex}>
            <Action
              title="소개 수정"
              icon="pencil-outline"
              onPress={c.showBio}
              soft
            />
          </View>
          <View style={{ flex: 1.35 }}>
            <Action
              title="동선 게시하기"
              icon="add"
              onPress={() => c.compose()}
            />
          </View>
        </View>
      ) : (
        <View style={s.toolbar}>
          <View style={s.flex}>
            <Action
              title={p.isFollowing ? '팔로우 취소' : '팔로우'}
              disabled={c.busy}
              soft={p.isFollowing}
              onPress={() => {
                if (p.isFollowing) c.follow();
                else
                  Alert.alert('팔로우할까요?', visibility, [
                    { text: '취소', style: 'cancel' },
                    {
                      text: '팔로우',
                      onPress: () => {
                        void c.follow();
                      },
                    },
                  ]);
              }}
            />
          </View>
        </View>
      )}
    </View>
  );
}
function Stops({
  stops,
  region,
  preview = false,
}: {
  stops: string[];
  region: string;
  preview?: boolean;
}) {
  const [all, setAll] = useState(false);
  const visible = all || preview ? stops : stops.slice(0, 4);
  return (
    <View style={s.stops}>
      <View style={s.row}>
        <Ionicons name="map-outline" size={17} color={ink} />
        <Text style={[s.strong, s.flex]}>
          {region} · {stops.length}곳
        </Text>
      </View>
      {visible.map((name, i) => (
        <View style={s.stop} key={i}>
          <View style={s.rail}>
            {i < visible.length - 1 && <View style={s.line} />}
            <View style={[s.dot, i === 0 && { backgroundColor: lime }]}>
              <Text style={s.digit}>{i + 1}</Text>
            </View>
          </View>
          <Text style={s.stopName}>{name}</Text>
        </View>
      ))}
      {!preview && stops.length > 4 && (
        <Action
          soft
          title={all ? '접기' : '나머지 ' + (stops.length - 4) + '곳 보기'}
          onPress={() => setAll(!all)}
        />
      )}
    </View>
  );
}
function Story({
  post,
  c,
  own,
}: {
  post: CreatorPost;
  c: CreatorState;
  own: boolean;
}) {
  return (
    <View style={s.card}>
      <View style={s.row}>
        <Pressable
          style={[s.row, s.flex]}
          accessibilityRole="button"
          accessibilityLabel={post.author.nickname + ' 채널 보기'}
          disabled={c.panel.feed === post.author.id}
          onPress={() => c.showProfile(post.author.id)}
        >
          <Avatar person={post.author} />
          <Text style={[s.strong, s.flex]}>{post.author.nickname}</Text>
        </Pressable>
        <Text style={s.note}>
          {new Date(post.createdAt).toLocaleDateString('ko-KR')}
        </Text>
      </View>
      <Text style={s.title}>{post.title}</Text>
      <Text selectable style={s.body}>
        {post.description}
      </Text>
      <Stops region={post.region} stops={post.stops} />
      {own && (
        <View style={[s.row, { justifyContent: 'flex-end' }]}>
          <Action
            title="수정"
            soft
            disabled={c.busy}
            onPress={() => c.compose(post)}
          />
          <Action
            title="삭제"
            soft
            disabled={c.busy}
            onPress={() =>
              Alert.alert('게시물 삭제', deleteQuestion, [
                { text: '취소', style: 'cancel' },
                {
                  text: '삭제',
                  style: 'destructive',
                  onPress: () => {
                    void c.remove(post.id);
                  },
                },
              ])
            }
          />
        </View>
      )}
    </View>
  );
}
function Field({
  label,
  value,
  set,
  limit,
  hint,
  large = false,
}: {
  label: string;
  value: string;
  set: (v: string) => void;
  limit: number;
  hint: string;
  large?: boolean;
}) {
  return (
    <View style={{ gap: 8 }}>
      <View style={s.row}>
        <Text style={[s.strong, s.flex]}>{label}</Text>
        <Text style={s.note}>
          {value.length} / {limit}
        </Text>
      </View>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={set}
        placeholder={hint}
        placeholderTextColor="#77837B"
        multiline={large}
        maxLength={limit}
        style={[s.input, large && s.large]}
      />
    </View>
  );
}
function PostEditor({
  api,
  c,
  post,
}: {
  api: CreatorApi;
  c: CreatorState;
  post: CreatorPost | undefined;
}) {
  const e = usePostEditor(api, post, c.write);
  return (
    <View style={s.card}>
      {!post && (
        <>
          <Text style={s.strong}>내 여행 선택</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={s.row}
          >
            {e.trips.map((t) => (
              <Action
                key={t.id}
                title={t.title}
                soft={t.id !== e.tripId}
                onPress={() => e.choose(t.id)}
              />
            ))}
          </ScrollView>
          {e.loading ? (
            <ActivityIndicator color={ink} />
          ) : e.error ? (
            <>
              <Text style={s.error}>{e.error}</Text>
              <Action soft title="다시 시도" onPress={e.retry} />
            </>
          ) : !e.sources.length ? (
            <Text style={s.note}>{e.empty}</Text>
          ) : (
            e.sources.length > 1 && (
              <>
                <Text style={s.strong}>방문 순서 선택</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={s.row}
                >
                  {e.sources.map((source, i) => (
                    <Action
                      key={i}
                      title={source.label}
                      soft={i !== e.index}
                      onPress={() => e.setIndex(i)}
                    />
                  ))}
                </ScrollView>
              </>
            )
          )}
        </>
      )}
      <Field
        label="게시물 제목"
        value={e.title}
        set={e.setTitle}
        limit={80}
        hint="예) 인천 바다를 따라 걷는 오후"
      />
      <Field
        label="동선 설명"
        value={e.description}
        set={e.setDescription}
        large
        limit={1500}
        hint="이 순서로 다녀온 이유와 장소마다 기억에 남은 순간을 적어 보세요."
      />
      {e.pinNotes.length > 0 && (
        <View style={s.stops}>
          <Text style={s.strong}>핀 설명 함께 올리기</Text>
          <Text style={s.note}>{pinNotice}</Text>
          {e.pinNotes.map((p) => {
            const checked = e.selected.includes(p.placeId);
            return (
              <Pressable
                key={p.placeId}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                disabled={c.busy}
                style={[s.row, { minHeight: 52, paddingVertical: 6 }]}
                hitSlop={0}
                onPress={() => e.togglePin(p.placeId)}
              >
                <Ionicons
                  name={checked ? 'checkbox' : 'square-outline'}
                  color={ink}
                  size={23}
                />
                <View style={s.flex}>
                  <Text style={s.strong}>{p.name}</Text>
                  <Text style={s.note}>{p.note}</Text>
                </View>
              </Pressable>
            );
          })}
          <Text
            accessibilityLiveRegion="polite"
            style={e.tooLong ? s.error : s.note}
          >
            {e.lengthHint}
          </Text>
        </View>
      )}
      <Text style={s.note}>
        {postNotice} {visibility}
      </Text>
      {e.region && <Stops stops={e.stops} region={e.region} preview />}
      {!!c.error && (
        <>
          <Text accessibilityRole="alert" style={s.error}>
            {c.error}
          </Text>
          {!post && <Action title="동선 다시 확인" soft onPress={e.retry} />}
        </>
      )}
      <Action
        title={post ? '수정 저장' : '회원에게 게시하기'}
        onPress={e.save}
        disabled={!e.ready || c.busy}
      />
    </View>
  );
}

function Settings({ c }: { c: CreatorState }) {
  return (
    <View style={s.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="마이페이지"
        accessibilityHint="프로필, 비밀번호, 활동 기록을 관리합니다."
        style={[s.row, s.setting]}
        onPress={c.openAccount}
      >
        <Ionicons name="person-circle-outline" size={27} color={ink} />
        <View style={s.flex}>
          <Text style={s.strong}>마이페이지</Text>
          <Text style={s.note}>프로필 · 비밀번호 · 활동 기록</Text>
        </View>
        <Ionicons name="chevron-forward" size={19} color={ink} />
      </Pressable>
      {c.profile && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="채널 소개 수정"
          onPress={c.showBio}
          style={[s.row, s.setting]}
        >
          <Ionicons name="create-outline" size={27} color={ink} />
          <View style={s.flex}>
            <Text style={s.strong}>채널 소개 수정</Text>
            <Text style={s.note}>회원에게 보여 줄 한 줄 소개</Text>
          </View>
          <Ionicons name="chevron-forward" size={19} color={ink} />
        </Pressable>
      )}
    </View>
  );
}

export function CreatorScreen(props: CreatorProps) {
  const c = useCreator(props);
  useEffect(() => {
    if (!c.resumeOnReconnect) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') c.reload();
    });
    return () => subscription.remove();
  }, [c.resumeOnReconnect, c.reload]);
  const accountOpen = c.settings === 'account';
  const contentKey = [
    c.panel.feed,
    c.panel.people,
    c.settings,
    c.editor?.kind,
    c.page,
  ].join('-');
  const channel = (
    <SwipeScreen
      style={c.root ? s.tabsPage : s.page}
      enabled={!c.busy && !accountOpen}
      onBack={c.back}
      inline={!c.root}
    >
      <View style={s.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={c.root ? '내 여행으로 돌아가기' : '이전 화면'}
          disabled={c.busy}
          style={s.back}
          onPress={c.back}
        >
          <Ionicons name="chevron-back" color={ink} size={24} />
        </Pressable>
        <Text accessibilityRole="header" style={s.heading}>
          {c.heading}
        </Text>
        {c.canOpenSettings ? (
          <Pressable
            style={s.back}
            accessibilityRole="button"
            accessibilityLabel="설정"
            disabled={c.busy}
            onPress={c.openSettings}
          >
            <Ionicons name="settings-outline" color={ink} size={23} />
          </Pressable>
        ) : !c.editor && !c.settings ? (
          <Pressable
            style={s.back}
            accessibilityRole="button"
            accessibilityLabel="새로고침"
            disabled={c.busy}
            onPress={c.reload}
          >
            <Ionicons name="refresh" color={ink} size={21} />
          </Pressable>
        ) : (
          <View style={{ width: 44 }} />
        )}
      </View>
      {c.showTabs && (
        <View style={s.tabs}>
          {c.tabs.map((tab) => (
            <Pressable
              key={tab.feed}
              onPress={() => c.open({ feed: tab.feed }, true)}
              accessibilityRole="tab"
              accessibilityState={{ selected: c.panel.feed === tab.feed }}
              hitSlop={0}
              style={[s.tab, c.panel.feed === tab.feed && s.selected]}
            >
              <Text style={s.strong}>{tab.label}</Text>
            </Pressable>
          ))}
        </View>
      )}
      <KeyboardAvoidingView
        style={s.page}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          key={contentKey}
          refreshControl={
            c.canOpenSettings && !c.busy ? (
              <RefreshControl
                refreshing={c.loading}
                onRefresh={c.reload}
                tintColor={ink}
              />
            ) : undefined
          }
          contentContainerStyle={[
            s.content,
            c.root && { paddingBottom: dockSpace },
          ]}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
        >
          {props.account.isDemo && !c.settings && (
            <Text style={s.note}>
              미리보기 · 게시물과 팔로우는 다른 회원에게 보이지 않아요.
            </Text>
          )}
          {c.editor?.kind === 'post' ? (
            <PostEditor api={props.api} post={c.editor.post} c={c} />
          ) : c.editor?.kind === 'bio' ? (
            <View style={s.card}>
              <Field
                label="한 줄 소개"
                value={c.bio}
                set={c.setBio}
                limit={120}
                hint="어떤 여행을 좋아하세요?"
                large
              />
              <Text style={s.note}>{visibility}</Text>
              {!!c.error && <Text style={s.error}>{c.error}</Text>}
              <Action title="소개 저장" onPress={c.saveBio} disabled={c.busy} />
            </View>
          ) : c.settings ? (
            <Settings c={c} />
          ) : c.loading ? (
            <ActivityIndicator color={ink} />
          ) : (
            <>
              {!!c.error && (
                <View style={s.card}>
                  <Text accessibilityRole="alert" style={s.error}>
                    {c.error}
                  </Text>
                  <Action title="다시 불러오기" soft onPress={c.reload} />
                </View>
              )}
              {c.profile && !c.panel.people && (
                <Channel profile={c.profile} c={c} />
              )}
              {c.panel.people ? (
                c.users.map((person) => (
                  <Pressable
                    key={person.id}
                    accessibilityRole="button"
                    style={[s.card, s.row]}
                    onPress={() => c.showProfile(person.id)}
                  >
                    <Avatar person={person} />
                    <Text style={[s.strong, s.flex]}>{person.nickname}</Text>
                    <Ionicons name="chevron-forward" size={18} color={ink} />
                  </Pressable>
                ))
              ) : (
                <>
                  {(!c.error || c.posts.length > 0) && (
                    <Text style={s.sub}>{c.feedTitle}</Text>
                  )}
                  {c.posts.map((post) => (
                    <Story
                      key={post.id}
                      post={post}
                      c={c}
                      own={post.author.id === props.account.user.id}
                    />
                  ))}
                </>
              )}
              {!c.error && !c.users.length && !c.posts.length && (
                <View style={[s.card, s.empty]}>
                  <Ionicons name="trail-sign-outline" color={ink} size={30} />
                  <Text style={[s.body, { textAlign: 'center' }]}>
                    {c.empty}
                  </Text>
                  {c.panel.feed === 'following' && (
                    <Action
                      title="동선 둘러보기"
                      soft
                      onPress={() => c.open({ feed: 'all' }, true)}
                    />
                  )}
                </View>
              )}
              {c.pages > 1 && (
                <View style={[s.row, { justifyContent: 'center' }]}>
                  <Action
                    soft
                    title="이전"
                    disabled={c.page === 1}
                    onPress={() => c.changePage(c.page - 1)}
                  />
                  <Text style={s.note}>
                    {c.page} / {c.pages}
                  </Text>
                  <Action
                    soft
                    title="다음"
                    disabled={c.page === c.pages}
                    onPress={() => c.changePage(c.page + 1)}
                  />
                </View>
              )}
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
      {c.root && (
        <TravelNav
          current="creator"
          busy={c.busy}
          onHome={props.onBack}
          onCreate={props.onCreateTrip}
          onCreator={() => c.open({ feed: props.account.user.id }, true)}
        />
      )}
    </SwipeScreen>
  );
  // Keep the settings menu visible underneath an interactive iOS back swipe.
  if (!accountOpen) return channel;
  return (
    <View style={s.flex}>
      <View
        style={s.flex}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {channel}
      </View>
      <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
        <MyPage {...props.account} onBack={c.back} />
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F5F1E8' },
  tabsPage: { flex: 1, backgroundColor: paper },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  setting: { minHeight: 60, gap: 14 },
  header: {
    backgroundColor: paper,
    paddingHorizontal: 16,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
  },
  back: {
    minHeight: 44,
    width: 44,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F5F1E8',
    borderRadius: 22,
  },
  heading: {
    fontSize: 19,
    color: ink,
    fontWeight: '800',
    textAlign: 'center',
    flex: 1,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: paper,
    paddingHorizontal: 20,
    gap: 10,
  },
  tab: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    minHeight: 48,
    borderBottomColor: 'transparent',
    borderBottomWidth: 3,
  },
  selected: { borderBottomColor: '#ED734B' },
  content: { padding: 16, gap: 14, paddingBottom: 55 },
  channel: { borderRadius: 24, backgroundColor: paper, overflow: 'hidden' },
  banner: { padding: 21, gap: 16, overflow: 'hidden' },
  arc: {
    position: 'absolute',
    width: 230,
    height: 230,
    borderRadius: 115,
    borderColor: '#FFFFFF18',
    borderWidth: 1,
    right: -80,
    top: -113,
  },
  toolbar: { padding: 13, gap: 9, flexDirection: 'row' },
  avatar: {
    height: 38,
    width: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: lime,
  },
  bigAvatar: { height: 60, width: 60, borderRadius: 30, marginRight: 5 },
  initial: { fontSize: 16, fontWeight: '800', color: ink },
  eyebrow: { fontSize: 12, color: lime, fontWeight: '700' },
  name: { fontSize: 22, color: paper, fontWeight: '800', marginTop: 3 },
  bio: { fontSize: 14, color: paper, lineHeight: 21 },
  stats: {
    flexDirection: 'row',
    paddingTop: 16,
    borderTopWidth: 1,
    borderColor: '#FFFFFF35',
  },
  stat: { alignItems: 'center', gap: 5, flex: 1, minHeight: 48 },
  border: { borderLeftWidth: 1, borderColor: '#FFFFFF35' },
  value: {
    fontSize: 22,
    fontWeight: '800',
    color: paper,
    fontVariant: ['tabular-nums'],
  },
  label: { fontSize: 13, color: '#E1EDE5', fontWeight: '600' },
  action: {
    minHeight: 46,
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 15,
    backgroundColor: ink,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 5,
  },
  soft: { backgroundColor: '#EAF0EA' },
  disabled: { opacity: 0.5 },
  actionText: { fontWeight: '800', color: paper, fontSize: 14, flexShrink: 1 },
  green: { color: ink },
  strong: { fontSize: 15, fontWeight: '700', color: ink },
  sub: {
    fontSize: 18,
    fontWeight: '800',
    color: ink,
    marginLeft: 4,
    marginTop: 8,
  },
  body: { fontSize: 15, color: '#364E44', lineHeight: 24 },
  note: { fontSize: 13, color: '#52695E', lineHeight: 20 },
  card: { padding: 18, backgroundColor: paper, borderRadius: 21, gap: 13 },
  empty: { alignItems: 'center', paddingHorizontal: 30, paddingVertical: 32 },
  title: { fontSize: 21, fontWeight: '800', lineHeight: 29, color: ink },
  stops: {
    borderRadius: 16,
    padding: 16,
    paddingBottom: 11,
    backgroundColor: '#F1F4ED',
    gap: 8,
  },
  stop: { flexDirection: 'row', gap: 10 },
  rail: { width: 28, alignItems: 'center' },
  line: {
    position: 'absolute',
    width: 1.5,
    top: 15,
    bottom: -15,
    backgroundColor: '#ADBFAD',
  },
  dot: {
    minWidth: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: paper,
    justifyContent: 'center',
    alignItems: 'center',
  },
  digit: { fontSize: 12, fontWeight: '800', color: ink },
  stopName: {
    fontSize: 14,
    color: ink,
    fontWeight: '600',
    lineHeight: 22,
    flex: 1,
    paddingVertical: 3,
  },
  input: {
    backgroundColor: '#FFFFFF',
    minHeight: 48,
    padding: 12,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#D2D8CE',
    borderRadius: 14,
    color: ink,
  },
  large: { minHeight: 124, textAlignVertical: 'top', lineHeight: 23 },
  error: { fontSize: 14, lineHeight: 22, color: '#A53417' },
});

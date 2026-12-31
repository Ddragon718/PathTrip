import { colors, textStyle, field } from '../lib/appearance';
import { useEffect, useState, type ComponentProps } from 'react';
import {
  ActivityIndicator,
  Image,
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
import { SpringButton as Pressable } from './spring-button';
import { ChannelPager } from './channel-pager';
import { PostGallery } from './post-gallery';
import { JourneyImport, type ImportProps } from './journey-import';
import { ReportCenter } from './report-center';
import { ReportPost } from './report-post';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const { ink, paper } = colors;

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
      <Text style={[s.actionText, soft && s.softLabel]}>{title}</Text>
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
  photo,
  c,
}: {
  profile: CreatorProfile;
  photo: string | null;
  c: CreatorState;
}) {
  return (
    <View style={s.channel}>
      <View style={s.identity}>
        <View style={s.flex}>
          <Text accessibilityRole="header" style={s.name}>
            {p.nickname}
          </Text>
          {!!p.bio && <Text style={s.bio}>{p.bio}</Text>}
        </View>
        {photo ? (
          <Image
            source={{ uri: photo }}
            style={s.bigAvatar}
            accessibilityLabel="내 프로필 사진"
          />
        ) : (
          <Avatar person={p} big />
        )}
      </View>
      <View style={s.stats}>
        <View style={s.stat}>
          <Text style={s.label}>게시물</Text>
          <Text style={s.value}>{p.postCount}</Text>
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
              style={s.stat}
              onPress={() => c.open({ feed: p.id, people: kind })}
            >
              <Text style={s.label}>{name}</Text>
              <Text style={s.value}>{count}</Text>
            </Pressable>
          );
        })}
      </View>
      {c.mine && (
        <Text style={s.note}>
          {p.channelPrivate
            ? '비공개 채널 · 설정에서 공개할 수 있어요.'
            : p.channelJoined === false
              ? '소개 저장, 팔로우 또는 첫 게시 때 채널이 공개돼요. 설정에서 비공개로 바꿀 수 있어요.'
              : '공개 채널 · 프로필 사진은 나만 볼 수 있어요.'}
        </Text>
      )}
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
              disabled={!!p.channelPrivate}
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
          {c.block && (
            <Action
              soft
              disabled={c.busy}
              title="차단"
              onPress={() =>
                Alert.alert(
                  p.nickname + '님을 차단할까요?',
                  '서로의 채널과 동네 글이 보이지 않고 팔로우가 해제돼요.',
                  [
                    { text: '취소', style: 'cancel' },
                    {
                      text: '차단',
                      style: 'destructive',
                      onPress: () => void c.block?.(p.id),
                    },
                  ]
                )
              }
            />
          )}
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
            <View style={[s.dot, i === 0 && { backgroundColor: ink }]}>
              <Text style={[s.digit, i === 0 && { color: paper }]}>
                {i + 1}
              </Text>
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
  close,
  trips,
  onImported,
}: ImportProps & {
  post: CreatorPost;
  c: CreatorState;
  own: boolean;
  close: () => void;
}) {
  return (
    <View style={s.card}>
      <View style={s.row}>
        <Pressable
          style={[s.row, s.flex]}
          accessibilityRole="button"
          accessibilityLabel={post.author.nickname + ' 채널 보기'}
          disabled={c.panel.feed === post.author.id}
          onPress={() => {
            close();
            c.showProfile(post.author.id);
          }}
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
      <JourneyImport
        trips={trips}
        onImported={onImported}
        api={c.api}
        region={post.region}
        stops={post.stops}
      />
      {!own && <ReportPost key={post.id} api={c.api} id={post.id} />}
      {own && (
        <View style={[s.row, { justifyContent: 'flex-end' }]}>
          <Action
            title="수정"
            soft
            disabled={c.busy}
            onPress={() => {
              close();
              c.compose(post);
            }}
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
        placeholderTextColor={colors.muted}
        multiline={large}
        maxLength={limit}
        style={[s.input, large && s.large]}
      />
    </View>
  );
}
function PostEditor({
  onDraftChange,
  api,
  c,
  post,
}: {
  api: CreatorApi;
  c: CreatorState;
  post: CreatorPost | undefined;
  onDraftChange: (dirty: boolean) => void;
}) {
  const e = usePostEditor(api, post, c.write);
  const dirty =
    e.title !== (post?.title ?? '') ||
    e.description !== (post?.description ?? '') ||
    e.selected.length > 0;
  useEffect(() => {
    onDraftChange(dirty);
    return () => onDraftChange(false);
  }, [onDraftChange, dirty]);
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

function Settings({ c, admin }: { c: CreatorState; admin: boolean }) {
  const [blocked, setBlocked] = useState<CreatorIdentity[]>([]);
  const [failure, setFailure] = useState(false);
  const api = c.api;
  useEffect(() => {
    if (!api.blockedUsers || c.busy) return;
    let active = true;
    setFailure(false);
    void api
      .blockedUsers()
      .then((users) => {
        if (active) setBlocked(users);
      })
      .catch(() => {
        if (active) setFailure(true);
      });
    return () => {
      active = false;
    };
  }, [api, c.busy, c.loading]);
  const hidden = c.profile?.channelPrivate;
  function toggle() {
    Alert.alert(
      hidden ? '채널을 공개할까요?' : '채널을 비공개로 바꿀까요?',
      hidden
        ? '기존 게시물, 소개와 팔로우 관계도 회원에게 다시 보여요.'
        : '회원에게 채널과 게시물, 팔로우 관계를 숨겨요. 동네 질문과 답변, 방문자 추천 글은 그대로 보여요.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: hidden ? '공개' : '비공개',
          onPress: () => void c.write(() => api.updateChannelPrivacy!(!hidden)),
        },
      ]
    );
  }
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
      {api.updateChannelPrivacy && c.profile && (
        <>
          <Text style={s.note}>
            비공개 채널에서는 기존 글과 팔로우 관계도 나만 볼 수 있어요. 동네
            글은 별도로 관리해 주세요.
          </Text>
          <Action
            soft
            title={hidden ? '채널 공개하기' : '채널 비공개로 전환'}
            disabled={c.busy}
            onPress={toggle}
          />
        </>
      )}
      {c.loading && <ActivityIndicator />}
      {!!c.error && (
        <Text accessibilityRole="alert" style={s.error}>
          {c.error}
        </Text>
      )}
      {failure && (
        <Text accessibilityRole="alert" style={s.error}>
          차단 목록을 불러오지 못했어요.
        </Text>
      )}
      {(failure || !!c.error) && (
        <Action soft title="다시 불러오기" onPress={c.reload} />
      )}
      <ReportCenter api={api} admin={admin} />
      {blocked.length > 0 && <Text style={s.strong}>차단한 회원</Text>}
      {blocked.map((person) => (
        <View key={person.id} style={s.row}>
          <Text style={[s.strong, s.flex]}>{person.nickname}</Text>
          <Action
            soft
            title="차단 해제"
            disabled={c.busy}
            onPress={() =>
              Alert.alert(
                '차단을 해제할까요?',
                '팔로우는 자동으로 복구되지 않아요.',
                [
                  { text: '취소', style: 'cancel' },
                  {
                    text: '해제',
                    onPress: () =>
                      void c.write(() => api.setBlocked!(person.id, false)),
                  },
                ]
              )
            }
          />
        </View>
      ))}
    </View>
  );
}

export function CreatorScreen(
  props: CreatorProps &
    ImportProps & { onHome: () => void; onTrips: () => void }
) {
  const c = useCreator(props);
  const [postDirty, setPostDirty] = useState(false);
  function back() {
    if (c.busy) return;
    const dirty =
      c.editor?.kind === 'post'
        ? postDirty
        : c.editor?.kind === 'bio' && c.bio !== (c.profile?.bio ?? '');
    if (!dirty) return c.back();
    Alert.alert(
      '작성한 내용을 버릴까요?',
      '저장하지 않은 변경 사항이 사라져요.',
      [
        { text: '계속 작성', style: 'cancel' },
        { text: '버리기', style: 'destructive', onPress: c.back },
      ]
    );
  }
  const inset = useSafeAreaInsets();
  useEffect(() => {
    if (c.editor || c.settings) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') c.reload();
    });
    return () => subscription.remove();
  }, [c.editor, c.settings, c.reload]);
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
      style={s.page}
      enabled={!c.busy && !accountOpen}
      onBack={back}
      inline={!c.root}
    >
      <View style={s.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="이전 화면"
          disabled={c.busy}
          style={s.back}
          onPress={back}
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
      <ChannelPager c={c}>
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
              c.root && { paddingBottom: dockSpace + 22 },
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
              <PostEditor
                onDraftChange={setPostDirty}
                api={props.api}
                post={c.editor.post}
                c={c}
              />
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
                <Action
                  title="소개 저장"
                  onPress={c.saveBio}
                  disabled={c.busy}
                />
              </View>
            ) : c.settings ? (
              <Settings c={c} admin={props.account.user.role === 'ADMIN'} />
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
                  <Channel
                    profile={c.profile}
                    photo={
                      c.mine ? (props.account.user.profilePhoto ?? null) : null
                    }
                    c={c}
                  />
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
                      <PostGallery
                        title={c.feedTitle}
                        posts={c.posts}
                        story={(post, close) => (
                          <Story
                            post={post}
                            trips={props.trips}
                            onImported={props.onImported}
                            close={close}
                            c={c}
                            own={post.author.id === props.account.user.id}
                          />
                        )}
                      />
                    )}
                  </>
                )}
                {!c.error && !c.users.length && !c.posts.length && (
                  <View style={[s.card, s.empty]}>
                    <Ionicons name="trail-sign-outline" color={ink} size={30} />
                    <Text style={[s.body, { textAlign: 'center' }]}>
                      {c.empty}
                    </Text>
                    {(c.panel.feed === 'following' || c.mine) &&
                      !c.panel.people && (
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
      </ChannelPager>
      {c.root && (
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            height: dockSpace,
            left: inset.left,
            right: inset.right,
            bottom: inset.bottom,
          }}
        >
          <TravelNav
            current="creator"
            busy={c.busy}
            onHome={props.onHome}
            onTrips={props.onTrips}
            onCreator={() => c.open({ feed: props.account.user.id }, true)}
          />
        </View>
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
  page: { flex: 1, backgroundColor: colors.paper },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  setting: {
    minHeight: 68,
    gap: 14,
    borderBottomColor: colors.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  header: {
    paddingHorizontal: 10,
    minHeight: 61,
    flexDirection: 'row',
    alignItems: 'center',
  },
  back: {
    height: 46,
    width: 46,
    justifyContent: 'center',
    alignItems: 'center',
  },
  heading: { ...textStyle.heading, textAlign: 'center', flex: 1 },
  content: {
    paddingHorizontal: 21,
    paddingTop: 14,
    gap: 14,
    paddingBottom: 50,
  },
  channel: {
    gap: 8,
    paddingTop: 8,
    paddingBottom: 17,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  toolbar: { paddingVertical: 6, gap: 9, flexDirection: 'row' },
  avatar: {
    height: 38,
    width: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.subtle,
  },
  bigAvatar: {
    height: 60,
    width: 60,
    borderRadius: 30,
    backgroundColor: colors.subtle,
  },
  initial: { fontSize: 16, fontWeight: '600', color: ink },
  name: textStyle.title,
  bio: { fontSize: 15, color: colors.text, lineHeight: 22, marginTop: 6 },
  stats: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 17,
    flexWrap: 'wrap',
  },
  stat: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 44,
  },
  value: {
    fontSize: 15,
    fontWeight: '600',
    color: ink,
    fontVariant: ['tabular-nums'],
  },
  label: { fontSize: 14, color: colors.muted },
  action: {
    minHeight: 46,
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: ink,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 5,
  },
  soft: { backgroundColor: colors.subtle },
  disabled: { opacity: 0.5 },
  actionText: { fontWeight: '600', color: paper, fontSize: 14, flexShrink: 1 },
  softLabel: { color: ink },
  strong: { fontSize: 15, fontWeight: '700', color: ink },
  body: { fontSize: 15, color: colors.text, lineHeight: 24 },
  note: { fontSize: 13, color: colors.text, lineHeight: 20 },
  card: { paddingVertical: 6, gap: 16 },
  empty: {
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 38,
  },
  title: { ...textStyle.title, lineHeight: 31 },
  stops: {
    paddingVertical: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    gap: 9,
  },
  stop: { flexDirection: 'row', gap: 10 },
  rail: { width: 28, alignItems: 'center' },
  line: {
    position: 'absolute',
    width: 1.5,
    top: 15,
    bottom: -15,
    backgroundColor: colors.line,
  },
  dot: {
    minWidth: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.subtle,
    justifyContent: 'center',
    alignItems: 'center',
  },
  digit: { fontSize: 12, fontWeight: '700', color: ink },
  stopName: {
    fontSize: 14,
    color: ink,
    fontWeight: '600',
    lineHeight: 22,
    flex: 1,
    paddingVertical: 3,
  },
  input: { ...field, paddingVertical: 12 },
  large: { minHeight: 124, textAlignVertical: 'top', lineHeight: 23 },
  error: { fontSize: 14, lineHeight: 22, color: colors.danger },
});

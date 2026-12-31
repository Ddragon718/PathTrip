import { useEffect, useRef, useState } from 'react';
import {
  ApiError,
  canRetryRead,
  type CreatorFeed,
  type CreatorPost,
  type CreatorIdentity,
  type CreatorProfile,
  type PeopleKind,
  type Trip,
} from '@pathtrip/api-client';
import {
  getSources,
  postDescription,
  publicPost,
  type CreatorApi,
  type Source,
} from './creator';
import type { MyPageProps } from './useMyPage';

type Panel = { feed: CreatorFeed; people?: PeopleKind };
type Editor = { kind: 'bio' } | { kind: 'post'; post?: CreatorPost };
export interface CreatorProps {
  api: CreatorApi;
  explore?: boolean;
  initialAuthor?: number | undefined;
  account: Omit<MyPageProps, 'onBack'>;
  onBack: () => void;
  onCreateTrip: () => void;
}
const message = (e: unknown) =>
  e instanceof ApiError ? e.message : '연결을 확인한 뒤 다시 시도해 주세요.';
export function useCreator({
  api,
  account,
  onBack,
  explore,
  initialAuthor,
}: CreatorProps) {
  const userId = account.user.id;
  const [panels, setPanels] = useState<Panel[]>([
    { feed: initialAuthor ?? (explore ? 'all' : userId) },
  ]);
  const panel = panels[panels.length - 1]!;
  const { feed, people } = panel;
  const [profile, setProfile] = useState<CreatorProfile | null>(null);
  const [posts, setPosts] = useState<CreatorPost[]>([]);
  const [users, setUsers] = useState<CreatorIdentity[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [connectionFailed, setConnectionFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [settings, setSettings] = useState<'menu' | 'account' | null>(null);
  const [bio, setBio] = useState('');
  const writing = useRef(false);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setConnectionFailed(false);
    setError('');
    async function load() {
      const [creator, result] = await Promise.all([
        typeof feed === 'number' ? api.creatorProfile(feed) : null,
        people && typeof feed === 'number'
          ? api
              .creatorPeople(feed, people, page)
              .then((r) => ({ users: r.items, posts: [], meta: r.meta }))
          : api
              .creatorPosts(feed, page)
              .then((r) => ({ users: [], posts: r.items, meta: r.meta })),
      ]);
      if (!current) return;
      setProfile(creator);
      setPosts(result.posts);
      setUsers(result.users);
      setPages(result.meta.totalPages);
    }
    void load()
      .catch((e) => {
        if (current) {
          setProfile(null);
          setUsers([]);
          setPosts([]);
          setConnectionFailed(canRetryRead(e));
          setError(message(e));
        }
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [api, feed, people, page, refresh]);
  function refreshPanel() {
    setError('');
    setConnectionFailed(false);
    setLoading(true);
    setRefresh((n) => n + 1);
  }
  function reset() {
    setProfile(null);
    setPosts([]);
    setUsers([]);
    setPage(1);
    setPages(1);
    refreshPanel();
  }
  function open(next: Panel, root = false) {
    if (writing.current) return;
    reset();
    setPanels((stack) => (root ? [next] : [...stack, next]));
  }
  function back() {
    if (writing.current) return;
    if (editor) {
      setError('');
      setEditor(null);
      return;
    }
    if (settings) {
      if (settings === 'account') {
        setSettings('menu');
        // Reload the channel after a possible nickname or icon change.
        setRefresh((n) => n + 1);
      } else setSettings(null);
      return;
    }
    if (panels.length === 1) {
      onBack();
      return;
    }
    reset();
    setPanels((previous) => previous.slice(0, -1));
  }
  async function write(operation: () => Promise<unknown>) {
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    setError('');
    try {
      await operation();
      setEditor(null);
      reset();
    } catch (e) {
      setError(message(e));
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }
  const mine = feed === userId;
  const root = panels.length === 1 && !editor && !settings;
  const showTabs = !editor && !people && !settings;
  const heading =
    editor?.kind === 'bio'
      ? '소개 수정'
      : editor?.kind === 'post'
        ? editor.post
          ? '게시물 수정'
          : '동선 게시하기'
        : settings
          ? '설정'
          : people === 'followers'
            ? '팔로워'
            : people === 'following'
              ? '팔로잉'
              : '여행 채널';
  return {
    api,
    block: api.setBlocked
      ? (id: number) =>
          write(async () => {
            await api.setBlocked!(id, true);
            setPanels([{ feed: 'all' }]);
          })
      : null,
    panel,
    profile,
    posts,
    users,
    loading,
    error,
    busy,
    editor,
    bio,
    setBio,
    open,
    root,
    settings,
    showTabs,
    canOpenSettings: showTabs && mine,
    openSettings: () => {
      if (showTabs && mine && !writing.current) setSettings('menu');
    },
    openAccount: () => {
      if (settings === 'menu' && !editor) setSettings('account');
    },
    mine,
    heading,
    back,
    page,
    pages,
    changePage: (n: number) => {
      if (!writing.current && n > 0 && n <= pages && n !== page) {
        setPosts([]);
        setUsers([]);
        setPage(n);
      }
    },
    reload: () => {
      if (!writing.current && !loading) refreshPanel();
    },
    resumeOnReconnect:
      connectionFailed && !!error && !busy && !loading && !editor && !settings,
    feedTitle:
      feed === 'following'
        ? '팔로우한 여행자의 동선'
        : feed === 'all'
          ? '새로 올라온 동선'
          : '동선 게시물',
    tabs: [
      { label: '내 채널', feed: userId },
      { label: '둘러보기', feed: 'all' },
      { label: '팔로잉', feed: 'following' },
    ] as const,
    showProfile: (id: number) => {
      if (people || feed !== id) open({ feed: id });
    },
    showBio: () => {
      setError('');
      setBio(profile?.bio ?? '');
      setEditor({ kind: 'bio' });
    },
    saveBio: () => write(() => api.updateCreatorBio(bio.trim())),
    compose: (post?: CreatorPost) => {
      setError('');
      setEditor(post ? { kind: 'post', post } : { kind: 'post' });
    },
    remove: (id: number) => write(() => api.deletePost(id)),
    follow: () =>
      profile &&
      write(() => api.setFollowing(profile.id, !profile.isFollowing)),
    write,
    empty: people
      ? '아직 목록이 비어 있어요.'
      : mine
        ? '내 여행에서 동선을 골라 첫 이야기를 남겨 보세요.'
        : feed === 'following'
          ? '둘러보기에서 마음에 드는 여행자를 팔로우해 보세요.'
          : '아직 공개된 동선이 없어요.',
  };
}
export type CreatorState = ReturnType<typeof useCreator>;

export function usePostEditor(
  api: CreatorApi,
  post: CreatorPost | undefined,
  write: CreatorState['write']
) {
  const [title, setTitle] = useState(post?.title ?? '');
  const [description, setDescription] = useState(post?.description ?? '');
  const [trips, setTrips] = useState<Trip[]>([]);
  const [tripId, selectTrip] = useState<number | null>(null);
  const [sources, setSources] = useState<Source[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [index, setIndex] = useState(0);
  const [loading, setLoading] = useState(!post);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (post) return;
    let current = true;
    async function load() {
      setError('');
      setLoading(true);
      setSources([]);
      setIndex(0);
      setSelected([]);
      if (tripId === null) {
        const all: Trip[] = [];
        for (let page = 1; current; page++) {
          const result = await api.listTrips(page, 100);
          all.push(
            ...result.items.filter((t) => t.destinationType !== 'INTERNATIONAL')
          );
          if (page >= result.meta.totalPages) break;
        }
        if (current) {
          setTrips(all);
          selectTrip(all[0]?.id ?? null);
        }
      } else {
        const [trip, routes] = await Promise.all([
          api.getTrip(tripId),
          api.listRoutes(tripId),
        ]);
        if (current) setSources(getSources(trip, routes));
      }
    }
    void load()
      .catch((e) => {
        if (current) setError(message(e));
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [api, tripId, post, revision]);
  const source = sources[index];
  const text = postDescription(source, description, selected);
  const tooLong = text.length > 1500;
  const ready = !!(
    title.trim() &&
    text &&
    !tooLong &&
    (post || source) &&
    !loading
  );
  function save() {
    if (!ready) return;
    if (post)
      void write(() =>
        api.editPost(post.id, {
          title: title.trim(),
          description: description.trim(),
        })
      );
    else if (source)
      void write(() => api.publishPost(publicPost(source, title, text)));
  }
  return {
    title,
    setTitle,
    description,
    setDescription,
    trips,
    tripId,
    choose: (id: number) => {
      if (id !== tripId) {
        setSources([]);
        selectTrip(id);
      }
    },
    sources,
    index,
    setIndex: (next: number) => {
      if (next !== index) {
        setIndex(next);
        setSelected([]);
      }
    },
    pinNotes: source?.pinNotes ?? [],
    selected,
    togglePin: (id: number) =>
      setSelected((ids) =>
        ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id]
      ),
    lengthHint: tooLong
      ? '글이 ' +
        (text.length - 1500) +
        '자 초과됐어요. 설명을 줄이거나 선택을 해제해 주세요.'
      : '공개 글 ' + text.length + ' / 1,500자',
    tooLong,
    ready,
    save,
    error,
    loading,
    retry: () => setRevision((n) => n + 1),
    stops: post?.stops ?? source?.stops.map((s) => s.name) ?? [],
    region: post?.region ?? source?.region,
    empty: trips.length
      ? '공유할 수 있는 장소를 두 곳 이상 담아 주세요.'
      : '먼저 국내 여행을 만들고 장소를 담아 주세요.',
  };
}

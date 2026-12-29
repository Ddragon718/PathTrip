import { useEffect, useState } from 'react';
import {
  ApiError,
  type Avatar,
  type HistoryItem,
  type HistoryKind,
  type User,
  type createPathTripClient,
} from '@pathtrip/api-client';

export const icons: Record<Avatar, string> = {
  plane: '✈️',
  camera: '📷',
  island: '🏝️',
  mountain: '⛰️',
  compass: '🧭',
  tent: '⛺',
};
export const choices = [null, ...(Object.keys(icons) as Avatar[])];
export const iconLabel = {
  plane: '비행기',
  camera: '카메라',
  island: '섬',
  mountain: '산',
  compass: '나침반',
  tent: '텐트',
};
export const avatarText = (name: string, key?: Avatar | null) =>
  key ? icons[key] : (Array.from(name.trim())[0] ?? '여');
const labels = {
  TRIP: '여행 생성',
  PLACE: '장소 저장',
  ROUTE: '동선 저장',
  LOGIN: '로그인',
  PROFILE_UPDATED: '프로필 변경',
  PASSWORD_CHANGED: '비밀번호 변경',
  PASSWORD_RESET: '비밀번호 재설정',
};
export const historyTabs = { travel: '여행·장소', account: '계정 활동' };
export const historyWarning =
  '이 활동 기록만 휴지통으로 옮길까요? 여행과 장소는 그대로 남아요. 30일 이내에 복원할 수 있고 이후에는 영구 삭제돼요.';
export const trashHint =
  '삭제한 기록은 30일 동안 복원할 수 있어요. 표시된 시각이 지나면 영구 삭제돼요.';
export const historyText = (row: HistoryItem) => ({
  key: row.action + '-' + row.id,
  label: labels[row.action],
  title: 'title' in row ? row.title : labels[row.action],
  trip: 'tripTitle' in row && row.action !== 'TRIP' ? row.tripTitle : '',
  deadline: row.purgeAt
    ? new Date(row.purgeAt).toLocaleString('ko-KR', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }) + ' 영구 삭제 예정'
    : '',
  date: new Date(row.createdAt).toLocaleString('ko-KR', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }),
});

export interface MyPageProps {
  user: User;
  api: ReturnType<typeof createPathTripClient>;
  isDemo: boolean;
  onBack: () => void;
  onUpdate: (profile: User) => void;
  onLogout: () => void;
  onPasswordChanged: () => void;
}

const message = (err: unknown) =>
  err instanceof ApiError ? err.message : '연결을 확인하고 다시 시도해 주세요.';

export function useMyPage({
  user,
  api,
  isDemo,
  onBack,
  onUpdate,
  onPasswordChanged,
}: MyPageProps) {
  const [panel, setPanel] = useState<'profile' | 'security' | null>(null);
  const [nickname, setNickname] = useState(user.nickname);
  const [avatar, setAvatar] = useState<Avatar | null>(user.avatar ?? null);
  const [photo, setPhoto] = useState(user.profilePhoto ?? null);
  const [picking, setPicking] = useState(false);
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [kind, setKind] = useState<HistoryKind>('travel');
  const [trash, setTrash] = useState(false);
  const [moving, setMoving] = useState(false);
  const [historyNote, setHistoryNote] = useState('');
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [rows, setRows] = useState<HistoryItem[]>([]);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(!isDemo);
  const [historyError, setHistoryError] = useState('');
  useEffect(() => {
    if (isDemo) return;
    let ignore = false;
    setLoading(true);
    setHistoryError('');
    api
      .history(kind, page, trash)
      .then((result) => {
        if (ignore) return;
        setRows((previous) => {
          if (page === 1) return result.items;
          const keys = new Set(previous.map((r) => r.action + '-' + r.id));
          return [
            ...previous,
            ...result.items.filter((r) => !keys.has(r.action + '-' + r.id)),
          ];
        });
        setMore(result.hasMore);
      })
      .catch((err) => {
        if (!ignore) setHistoryError(message(err));
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [api, isDemo, kind, page, reload, trash]);
  function select(tab: HistoryKind, bin = trash) {
    setTrash(bin);
    setHistoryNote('');
    setKind(tab);
    setRows([]);
    setPage(1);
    setMore(false);
    setLoading(true);
    setReload((v) => v + 1);
  }
  async function move(row: HistoryItem) {
    if (isDemo || loading || moving || busy || picking) return;
    setMoving(true);
    setHistoryNote('');
    try {
      if (trash) await api.restoreHistory(kind, row.id);
      else await api.deleteHistory(kind, row.id);
      setRows((prev) => prev.filter((r) => r.id !== row.id));
      setHistoryNote(
        trash
          ? '기록을 복원했어요.'
          : '휴지통으로 옮겼어요. 30일 이내에 복원할 수 있어요.'
      );
      // Refill the current page, since moving a row shifts the following pages.
      if (more) setReload((v) => v + 1);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) select(kind);
      setHistoryNote(message(err));
    } finally {
      setMoving(false);
    }
  }
  function edit(next: typeof panel) {
    setPanel(next);
    setError('');
    setFeedback('');
    setNickname(user.nickname);
    setAvatar(user.avatar ?? null);
    setPhoto(user.profilePhoto ?? null);
    setCurrent('');
    setPassword('');
    setConfirm('');
  }
  function chooseIcon(key: Avatar | null) {
    setPhoto(null);
    setAvatar(key);
    setError('');
  }
  async function pickPhoto(pick: () => Promise<string | null>) {
    if (panel !== 'profile' || busy || picking || isDemo) return;
    setPicking(true);
    setError('');
    try {
      const next = await pick();
      if (next) {
        setPhoto(next);
        setAvatar(null);
      }
    } catch {
      setError(
        '사진을 불러오지 못했어요. 사진 접근 권한을 확인하거나 다른 사진을 선택해 주세요.'
      );
    } finally {
      setPicking(false);
    }
  }
  async function save() {
    if (!panel || busy || picking || isDemo) return;
    setError('');
    setBusy(true);
    try {
      if (panel === 'profile') {
        const result = await api.updateProfile({
          nickname,
          avatar,
          ...(photo !== (user.profilePhoto ?? null)
            ? { profilePhoto: photo }
            : {}),
        });
        onUpdate(result);
        edit(null);
        setFeedback('프로필을 저장했어요.');
        if (kind === 'account') select('account');
      } else {
        if (!current || !password || !confirm)
          return setError('비밀번호를 모두 입력해 주세요.');
        if (password !== confirm)
          return setError('새 비밀번호가 일치하지 않아요.');
        await api.changePassword({ currentPassword: current, password });
        edit(null);
        onPasswordChanged();
      }
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }
  return {
    panel,
    back: () => {
      if (busy || picking || moving) return;
      if (panel) edit(null);
      else if (trash) select(kind, false);
      else onBack();
    },
    edit,
    save,
    nickname,
    setNickname,
    avatar,
    photo: panel === 'profile' ? photo : (user.profilePhoto ?? null),
    pickPhoto,
    picking,
    chooseIcon,
    current,
    setCurrent,
    password,
    setPassword,
    confirm,
    setConfirm,
    busy: busy || picking || moving,
    trash,
    toggleTrash: () => select(kind, !trash),
    move,
    historyNote,
    error,
    feedback,
    kind,
    select,
    rows,
    loading,
    more,
    historyError,
    retry: () => setReload((v) => v + 1),
    next: () => setPage((v) => v + 1),
  };
}

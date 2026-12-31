'use client';
import {
  attributionUrl,
  distance,
  duration,
  gapNote,
  routeNote,
  routePaths,
  routePayload,
  visitTime,
} from '../../../shared/routeDisplay';
import {
  useAppSession,
  restoreTitle,
  restoreHint,
  offlineLogoutHint,
} from '../../../shared/useAppSession';
import { createTripKey } from '../../../shared/create-trip-key';
import {
  useTripManager,
  deletionWarning,
  type TripManager,
} from '../../../shared/use-trip-manager';
import { useAuthForm, passwordHint } from '../../../shared/useAuthForm';
import {
  archiveTitle,
  archiveDescription,
} from '../../../shared/travelArchive';
import { OrderedPlaces } from './ordered-places';
import { useTripTrash, type TripTrash } from '../../../shared/use-trip-trash';
import { ArchivedTrip, TripTrashDialog } from './trip-trash';
import { savePlaceOrder, previewOrder } from '../../../shared/placeOrder';
import { previewCreators } from '../../../shared/creator';
import { TravelNav } from './travel-nav';
import { CreatorScreen } from './creator-screen';
import { period, previewTrips, tripLength } from '../../../shared/home-feed';
import { useHomeFeed } from '../../../shared/use-home-feed';
import { usePlaceBasket, visitMinutes } from '../../../shared/usePlaceBasket';
import { PinEditor } from './pin-editor';
import { pinLabel, pinDirections, type PinStart } from '../../../shared/mapPin';
import { useMapPin } from '../../../shared/useMapPin';
import { PlaceExplorer } from './PlaceExplorer';

import {
  ApiError,
  canRetryRead,
  createPathTripClient,
  type CreateTripInput,
  type MapProvider,
  type OptimizationType,
  type Place,
  type PlaceCategory,
  type RouteRecommendation,
  type TransportType,
  type Trip,
  type TripDetail,
  type User,
} from '@pathtrip/api-client';
import {
  type FormEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArrowIcon,
  BackIcon,
  CalendarIcon,
  ClockIcon,
  CloseIcon,
  LogOutIcon,
  MapIcon,
  PinIcon,
  PlusIcon,
  RouteIcon,
  SparkIcon,
  TrashIcon,
} from './Icons';
import { Guidance } from './Guidance';
import { turnText } from '../../../shared/navigation';
import { TravelMap } from './TravelMap';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:3113';
const SESSION_KEY = 'pathtrip-session';
const OLD_TOKEN_KEY = 'pathtrip-access-token';

function sameSiteApi() {
  if (typeof window === 'undefined') return API_BASE_URL;
  const url = new URL(API_BASE_URL, window.location.origin);
  const loopback = ['localhost', '127.0.0.1'];
  if (
    loopback.includes(window.location.hostname) &&
    loopback.includes(url.hostname)
  )
    url.hostname = window.location.hostname;
  return url.toString();
}

const api = createPathTripClient({
  baseUrl: sameSiteApi(),
  sessionStore: {
    client: 'web',
    read: async () =>
      window.localStorage.getItem(SESSION_KEY) ??
      window.localStorage.getItem(OLD_TOKEN_KEY),
    write: async (value) => {
      window.localStorage.setItem(SESSION_KEY, value);
      window.localStorage.removeItem(OLD_TOKEN_KEY);
    },
    clear: async () => {
      window.localStorage.removeItem(SESSION_KEY);
      window.localStorage.removeItem(OLD_TOKEN_KEY);
    },
  },
});

const demoPlaces: Place[] = [
  {
    id: 101,
    name: '함덕 해수욕장',
    category: 'TOURIST_SPOT',
    address: '제주시 조천읍 조함해안로 525',
    latitude: 33.5434,
    longitude: 126.6698,
    priority: 'HIGH',
    stayTimeMinutes: 90,
  },
  {
    id: 102,
    name: '도토리 키친',
    category: 'RESTAURANT',
    address: '제주시 북성로 59',
    latitude: 33.5147,
    longitude: 126.5238,
    priority: 'MEDIUM',
    stayTimeMinutes: 60,
  },
  {
    id: 103,
    name: '아베베 베이커리',
    category: 'CAFE',
    address: '제주시 동문로6길 4',
    latitude: 33.5117,
    longitude: 126.5264,
    priority: 'HIGH',
    stayTimeMinutes: 40,
  },
  {
    id: 104,
    name: '사려니숲길',
    category: 'PHOTO_SPOT',
    address: '제주시 조천읍 교래리 산137-1',
    latitude: 33.4085,
    longitude: 126.6264,
    priority: 'MEDIUM',
    stayTimeMinutes: 120,
  },
];

const categoryLabel: Record<PlaceCategory, string> = {
  RESTAURANT: '맛집',
  CAFE: '카페',
  TOURIST_SPOT: '관광',
  HOTEL: '숙소',
  PHOTO_SPOT: '사진',
  ETC: '기타',
};

const optimizationLabel: Record<OptimizationType, string> = {
  MANUAL: '담은 순서대로',
  DISTANCE: '짧은 거리',
  TIME: '빠른 이동',
  FOOD: '맛집 중심',
  CAFE: '카페 중심',
  TOUR: '관광 중심',
  PHOTO: '사진 중심',
};

const transportLabel: Record<TransportType, string> = {
  CAR: '자동차',
  PUBLIC_TRANSIT: '대중교통',
  BICYCLE: '자전거',
  WALK: '도보',
};

const formatDate = (value: string) => {
  const date = new Date(`${value}T00:00:00+09:00`);
  if (!Number.isFinite(date.getTime())) return '날짜 확인 필요';
  return new Intl.DateTimeFormat('ko-KR', {
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  }).format(date);
};

const errorMessage = (error: unknown) => {
  if (error instanceof ApiError) return error.message;
  if (error instanceof TypeError)
    return '서버에 연결할 수 없습니다. API 서버 주소와 실행 상태를 확인해 주세요.';
  return '예상하지 못한 문제가 발생했습니다.';
};

export function PathTripApp() {
  const [screen, setScreen] = useState<
    'landing' | 'auth' | 'dashboard' | 'trip' | 'creator'
  >('landing');
  const [showCreate, setShowCreate] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [retryTrip, setRetryTrip] = useState<Trip | null>(null);
  const opening = useRef(false);
  const [selectedTrip, setSelectedTrip] = useState<TripDetail | null>(null);
  const [isDemo, setIsDemo] = useState(false);
  const trash = useTripTrash(api, user?.id, isDemo, trips, setTrips);
  const [isBusy, setIsBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [explore, setExplore] = useState(false);
  const creatorApi = useMemo(
    () => (isDemo && user ? previewCreators(user, trips, demoPlaces) : api),
    [isDemo, user, trips]
  );

  const resetAccount = useCallback(() => {
    setShowCreate(false);
    setUser(null);
    setTrips([]);
    setSelectedTrip(null);
    setRetryTrip(null);
    setIsDemo(false);
    setNotice(null);
    setScreen('auth');
  }, []);
  const enter = useCallback((profile: User, items: Trip[]) => {
    setUser(profile);
    setTrips(items);
    setScreen('dashboard');
  }, []);
  const session = useAppSession(api, false, enter, resetAccount);
  useEffect(() => {
    const visible = () => {
      if (!document.hidden) session.resume();
    };
    const accountChanged = (event: StorageEvent) => {
      if (
        event.key === SESSION_KEY ||
        event.key === OLD_TOKEN_KEY ||
        event.key === null
      )
        window.location.reload();
    };
    window.addEventListener('storage', accountChanged);
    window.addEventListener('online', visible);
    document.addEventListener('visibilitychange', visible);
    return () => {
      window.removeEventListener('storage', accountChanged);
      window.removeEventListener('online', visible);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [session.resume]);

  const openDemo = () => {
    setIsDemo(true);
    setUser({ id: 0, email: 'preview@pathtrip.kr', nickname: '여행자' });
    setTrips(previewTrips());
    setScreen('dashboard');
    setNotice('미리보기 모드입니다. 데이터는 저장되지 않아요.');
  };

  const openTrip = async (trip: Trip) => {
    if (opening.current) return;
    opening.current = true;
    setRetryTrip(null);
    setIsBusy(true);
    setNotice(null);
    try {
      const detail = isDemo
        ? {
            ...trip,
            places:
              (trip as TripDetail).places ?? (trip.id === 1 ? demoPlaces : []),
          }
        : await api.getTrip(trip.id);
      setSelectedTrip(detail);
      setScreen('trip');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      if (canRetryRead(error)) setRetryTrip(trip);
      setNotice(errorMessage(error));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      opening.current = false;
      setIsBusy(false);
    }
  };

  const logOut = () => {
    resetAccount();
    setScreen('landing');
    if (!isDemo)
      void session
        .logout()
        .then((revoked) => {
          if (revoked === false) window.alert(offlineLogoutHint);
        })
        .catch(() =>
          window.alert(
            '저장된 로그인 정보를 지우지 못했어요. 브라우저의 사이트 데이터 설정을 확인하세요.'
          )
        );
  };

  if (session.phase !== 'ready') {
    return (
      <main className="boot-screen">
        <Logo />
        {session.phase === 'checking' ? (
          <span className="loader" />
        ) : (
          <section className="session-retry">
            <h1>
              {session.tripsFailed
                ? '여행 목록을 불러오지 못했어요'
                : restoreTitle}
            </h1>
            <p role="status">
              {session.tripsFailed
                ? '로그인은 확인했어요. 연결을 확인하고 목록을 다시 불러오세요.'
                : restoreHint}
            </p>
            <button className="button button-primary" onClick={session.check}>
              다시 시도
            </button>
            <button className="back-link" onClick={logOut}>
              로그아웃
            </button>
          </section>
        )}
      </main>
    );
  }

  if (screen === 'landing') {
    return <Landing onStart={() => setScreen('auth')} onDemo={openDemo} />;
  }

  if (screen === 'auth') {
    return (
      <AuthScreen
        onBack={() => setScreen('landing')}
        onAuthenticated={session.check}
      />
    );
  }

  if (screen === 'trip' && selectedTrip) {
    return (
      <TripWorkspace
        trip={selectedTrip}
        isDemo={isDemo}
        onBack={() => {
          setScreen('dashboard');
          setNotice(null);
        }}
        onLogout={logOut}
        onTripChanged={(nextTrip) => {
          setSelectedTrip(nextTrip);
          setTrips((current) =>
            current.map((trip) =>
              trip.id === nextTrip.id
                ? { ...trip, ...nextTrip, placeCount: nextTrip.places.length }
                : trip
            )
          );
        }}
      />
    );
  }

  const openCreate = () => setShowCreate(true);
  function openHome() {
    setScreen('dashboard');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  return (
    <>
      <div inert={showCreate}>
        {screen === 'creator' && user ? (
          <CreatorScreen
            explore={explore}
            api={creatorApi}
            onCreateTrip={openCreate}
            account={{
              user,
              isDemo,
              api,
              onUpdate: setUser,
              onLogout: logOut,
              onPasswordChanged: () => {
                logOut();
                setScreen('auth');
                window.alert(
                  '비밀번호를 변경했어요. 새 비밀번호로 로그인해 주세요.'
                );
              },
            }}
            onBack={openHome}
          />
        ) : (
          <Dashboard
            user={user}
            trash={trash}
            trips={trips}
            isDemo={isDemo}
            isBusy={isBusy}
            notice={notice}
            reloadPartial={session.partial ? session.retryPartial : undefined}
            onRetry={retryTrip ? () => void openTrip(retryTrip) : undefined}
            onDismissNotice={() => {
              setNotice(null);
              setRetryTrip(null);
            }}
            onOpenTrip={openTrip}
            onRemoved={(id, message) => {
              trash.removed(id);
              setSelectedTrip((trip) => (trip?.id === id ? null : trip));
              setRetryTrip(null);
              setNotice(message);
            }}
            onCreator={(discover = false) => {
              setExplore(discover);
              setScreen('creator');
            }}
            onCreate={openCreate}
            onLogout={logOut}
          />
        )}
      </div>
      {showCreate && (
        <CreateTripModal
          onClose={() => setShowCreate(false)}
          onSubmit={async (input, key, signal) => {
            setNotice(null);
            const { tripId } = isDemo
              ? { tripId: Date.now() }
              : await api.createTrip(input, key, signal);
            if (signal.aborted) throw new Error('aborted');
            setTrips((current) => [
              { ...input, id: tripId, placeCount: 0 },
              ...current.filter((trip) => trip.id !== tripId),
            ]);
            setRetryTrip(null);
            setNotice(input.title + ' 여행을 만들었어요.');
            setShowCreate(false);
            openHome();
          }}
        />
      )}
    </>
  );
}

function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`logo ${compact ? 'logo-compact' : ''}`}>
      <span className="logo-mark">
        <RouteIcon />
      </span>
      <span>PathTrip</span>
    </div>
  );
}

function Landing({
  onStart,
  onDemo,
}: {
  onStart: () => void;
  onDemo: () => void;
}) {
  return (
    <main className="landing">
      <header className="landing-nav page-shell">
        <Logo />
        <nav aria-label="주요 메뉴">
          <a href="#how">이용 방법</a>
          <a href="#features">주요 기능</a>
        </nav>
        <button className="button button-ghost nav-button" onClick={onStart}>
          로그인
        </button>
      </header>

      <section className="hero page-shell">
        <div className="hero-copy">
          <span className="eyebrow">
            <SparkIcon /> 여행 준비의 새로운 기준
          </span>
          <h1>
            헤매지 말고,
            <br />
            <em>여행하세요.</em>
          </h1>
          <p>
            가고 싶은 곳만 담아주세요. PathTrip이 이동 시간과 취향을 계산해 가장
            자연스러운 하루를 완성합니다.
          </p>
          <div className="hero-actions">
            <button
              className="button button-primary button-large"
              onClick={onStart}
            >
              내 여행 만들기 <ArrowIcon />
            </button>
            <button
              className="button button-text button-large"
              onClick={onDemo}
            >
              미리 둘러보기
            </button>
          </div>
          <div className="hero-proof">
            <div className="avatar-stack" aria-hidden="true">
              <span>민</span>
              <span>J</span>
              <span>윤</span>
            </div>
            <p>
              <strong>여행 계획 시간 72% 절약</strong>
              <br />
              먼저 다녀온 여행자들의 평균이에요
            </p>
          </div>
        </div>

        <div className="hero-visual" aria-label="제주 여행 동선 미리보기">
          <div className="sun-disc" />
          <div className="map-card">
            <div className="map-topbar">
              <span>
                <b>제주 · 첫째 날</b>
                <small>10월 24일 토요일</small>
              </span>
              <span className="map-weather">맑음&nbsp; 21°</span>
            </div>
            <div className="map-canvas">
              <svg
                className="route-drawing"
                viewBox="0 0 500 420"
                aria-hidden="true"
              >
                <path d="M82 88 C150 42, 191 155, 245 134 S315 186, 350 224 S397 302, 432 330" />
              </svg>
              {['08:30', '11:10', '13:00', '15:40'].map((time, index) => (
                <span className={`map-pin map-pin-${index + 1}`} key={time}>
                  <b>{index + 1}</b>
                  <small>{time}</small>
                </span>
              ))}
              <span className="map-label label-one">함덕 해수욕장</span>
              <span className="map-label label-two">도토리 키친</span>
              <span className="map-label label-three">사려니숲길</span>
            </div>
            <div className="route-summary">
              <span>
                <RouteIcon />
                <b>47.8 km</b>
                <small>총 이동 거리</small>
              </span>
              <span>
                <ClockIcon />
                <b>1시간 22분</b>
                <small>예상 이동</small>
              </span>
              <button aria-label="동선 열기">
                <ArrowIcon />
              </button>
            </div>
          </div>
          <div className="floating-note">
            <SparkIcon />
            <span>
              <b>동선을 다시 정리했어요</b>
              <small>이동 시간 34분을 아꼈어요</small>
            </span>
          </div>
        </div>
      </section>

      <section className="how-section page-shell" id="how">
        <div className="section-heading">
          <span className="eyebrow">아주 간단하게</span>
          <h2>여행 계획은 세 단계면 충분해요</h2>
        </div>
        <div className="steps-grid">
          <FeatureCard
            number="01"
            icon={<CalendarIcon />}
            title="여행을 만들고"
            text="지역과 날짜를 정해 여행의 시작점을 만들어 보세요."
          />
          <FeatureCard
            number="02"
            icon={<PinIcon />}
            title="장소를 담으면"
            text="맛집, 카페, 꼭 가고 싶은 스팟을 우선순위와 함께 담아요."
          />
          <FeatureCard
            number="03"
            icon={<RouteIcon />}
            title="동선이 완성돼요"
            text="이동 거리와 취향을 고려한 방문 순서를 바로 추천해 드려요."
          />
        </div>
      </section>

      <section className="feature-band" id="features">
        <div className="page-shell feature-band-inner">
          <div>
            <span className="eyebrow eyebrow-light">PathTrip이 계산할게요</span>
            <h2>
              당신은 여행만
              <br />
              기대하면 돼요.
            </h2>
          </div>
          <div className="stat-card">
            <strong>
              47.8<small>km</small>
            </strong>
            <span>복잡한 동선을 한눈에</span>
            <div className="mini-route">
              <i />
              <i />
              <i />
              <i />
            </div>
          </div>
          <div className="stat-card accent">
            <SparkIcon />
            <strong>
              34<small>분</small>
            </strong>
            <span>평균 이동 시간 절약</span>
          </div>
        </div>
      </section>

      <footer className="landing-footer page-shell">
        <Logo compact />
        <p>여행의 순간에 더 오래 머물 수 있도록.</p>
        <span>© 2026 PathTrip</span>
      </footer>
    </main>
  );
}

function FeatureCard({
  number,
  icon,
  title,
  text,
}: {
  number: string;
  icon: ReactNode;
  title: string;
  text: string;
}) {
  return (
    <article className="feature-card">
      <span className="feature-number">{number}</span>
      <span className="feature-icon">{icon}</span>
      <h3>{title}</h3>
      <p>{text}</p>
    </article>
  );
}

function AuthScreen({
  onBack,
  onAuthenticated,
}: {
  onBack: () => void;
  onAuthenticated: () => void;
}) {
  const form = useAuthForm(api, onAuthenticated);
  const {
    mode,
    change,
    submit,
    busy,
    nickname,
    setNickname,
    email,
    setEmail,
    password,
    setPassword,
    error,
    notice,
  } = form;
  return (
    <main className="auth-layout">
      <section className="auth-story">
        <button
          className="icon-button auth-back"
          onClick={onBack}
          aria-label="홈으로"
        >
          <BackIcon />
        </button>
        <Logo />
        <div className="auth-quote">
          <span className="eyebrow eyebrow-light">Plan less. Travel more.</span>
          <h1>
            좋은 여행은
            <br />
            좋은 흐름에서
            <br />
            시작됩니다.
          </h1>
          <p>
            가고 싶은 마음이 길을 잃지 않도록,
            <br />
            PathTrip이 순서를 찾아드릴게요.
          </p>
        </div>
        <div className="auth-route-art">
          <i />
          <i />
          <i />
          <i />
        </div>
      </section>
      <section className="auth-panel">
        <div className="auth-form-wrap">
          <span className="auth-kicker">
            {form.account
              ? mode === 'login'
                ? '다시 만나 반가워요'
                : '여행을 시작해 볼까요?'
              : '내 계정'}
          </span>
          <h2>{form.title}</h2>
          <p>{form.help}</p>
          {form.account ? (
            <div className="segmented-control">
              {(['login', 'signup'] as const).map((key) => (
                <button
                  key={key}
                  className={mode === key ? 'active' : ''}
                  aria-pressed={mode === key}
                  disabled={busy}
                  onClick={() => change(key)}
                >
                  {key === 'login' ? '로그인' : '회원가입'}
                </button>
              ))}
            </div>
          ) : (
            <div className="auth-links">
              <button disabled={busy} onClick={() => change('login')}>
                <BackIcon /> 로그인으로
              </button>
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
            className="form-stack"
          >
            {(mode === 'signup' || mode === 'id') && (
              <Field label="닉네임">
                <input
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  minLength={2}
                  maxLength={30}
                  placeholder="여행에서 불릴 이름"
                  required
                />
              </Field>
            )}
            {mode === 'id' ? (
              <Field label="이메일 앞부분 (선택)">
                <input
                  value={form.prefix}
                  onChange={(e) => form.setPrefix(e.target.value)}
                  placeholder="기억나는 앞 글자"
                  maxLength={64}
                />
              </Field>
            ) : (
              <Field label="이메일">
                <input
                  type="email"
                  autoComplete="username"
                  value={email}
                  readOnly={mode === 'reset'}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                />
              </Field>
            )}
            {notice && (
              <div role="status" className="account-notice">
                {notice}
              </div>
            )}
            {mode === 'reset' && (
              <Field label="인증번호">
                <input
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={form.code}
                  onChange={(e) => form.setCode(e.target.value)}
                  maxLength={8}
                  pattern="[0-9]{8}"
                  placeholder="메일로 받은 8자리"
                  required
                />
              </Field>
            )}
            {(form.account || mode === 'reset') && (
              <Field label={mode === 'reset' ? '새 비밀번호' : '비밀번호'}>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={
                    mode === 'login' ? 'current-password' : 'new-password'
                  }
                  placeholder={
                    mode === 'login'
                      ? '비밀번호 입력'
                      : '특수문자를 포함한 8자 이상'
                  }
                  required
                />
                {mode !== 'login' && <small>{passwordHint}</small>}
              </Field>
            )}
            {mode === 'reset' && (
              <Field label="새 비밀번호 확인">
                <input
                  type="password"
                  value={form.confirm}
                  onChange={(e) => form.setConfirm(e.target.value)}
                  placeholder="한 번 더 입력해 주세요"
                  autoComplete="new-password"
                  required
                />
              </Field>
            )}
            {error && (
              <div className="form-error" role="alert">
                {error}
              </div>
            )}
            <button
              className="button button-primary button-full"
              disabled={busy}
            >
              {form.label} <ArrowIcon />
            </button>
          </form>
          {form.account ? (
            <div className="auth-links">
              <button disabled={busy} onClick={() => change('id')}>
                아이디 찾기
              </button>
              <button disabled={busy} onClick={() => change('password')}>
                비밀번호 찾기
              </button>
            </div>
          ) : mode === 'reset' ? (
            <div className="auth-links">
              <button disabled={busy} onClick={() => change('password')}>
                이메일 수정 · 1분 후 재요청
              </button>
            </div>
          ) : null}
        </div>
      </section>
    </main>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

type NewTripInput = CreateTripInput;

function Dashboard({
  user,
  trash,
  trips,
  isDemo,
  isBusy,
  notice,
  reloadPartial,
  onDismissNotice,
  onRetry,
  onOpenTrip,
  onRemoved,
  onCreator,
  onLogout,
  onCreate,
}: {
  user: User | null;
  trash: TripTrash;
  trips: Trip[];
  isDemo: boolean;
  isBusy: boolean;
  notice: string | null;
  reloadPartial: (() => void) | undefined;
  onDismissNotice: () => void;
  onRetry?: () => void;
  onOpenTrip: (trip: Trip) => void;
  onRemoved: (id: number, message: string) => void;
  onCreator: (discover?: boolean) => void;
  onLogout: () => void;
  onCreate: () => void;
}) {
  const manager = useTripManager(api, isDemo, (id, message) => {
    onRemoved(id, message);
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
  const { today, featured, status, action, sections } = useHomeFeed(
    trips,
    manager.managing
  );
  function manage(enabled: boolean) {
    onDismissNotice();
    manager.setManaging(enabled);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  return (
    <main className="app-background">
      <AppHeader isDemo={isDemo} onLogout={onLogout}>
        {trips.length > 0 && (
          <button
            className="manage-trips"
            disabled={isBusy}
            onClick={() => manage(!manager.managing)}
          >
            {manager.managing ? '완료' : '여행 관리'}
          </button>
        )}
      </AppHeader>
      <section className="dashboard page-shell">
        {reloadPartial && (
          <div className="notice" role="status">
            <span>
              일부 여행만 불러왔어요. 연결을 확인한 뒤 다시 시도해 주세요.
            </span>
            <button
              className="retry-trip"
              disabled={isBusy || manager.pending || trash.phase !== 'closed'}
              onClick={reloadPartial}
            >
              전체 다시 불러오기
            </button>
          </div>
        )}
        {notice && (
          <Notice text={notice} onClose={onDismissNotice} onRetry={onRetry} />
        )}
        {!manager.managing && (
          <h1 className="home-heading">
            {user?.nickname ?? '여행자'}님의 여행
          </h1>
        )}
        {featured && (
          <button
            className="next-trip-card"
            onClick={() => onOpenTrip(featured)}
            disabled={isBusy}
          >
            <span className="next-trip-copy">
              <span className="trip-status">
                <i />
                {status}
              </span>
              <strong>{featured.title}</strong>
              <span>
                {featured.region} · {tripLength(featured)}
              </span>
              <span>{period(featured, today)}</span>
            </span>
            <span className="next-trip-art" aria-hidden="true">
              <span className="art-sun" />
              <span className="art-island" />
              <span className="art-route">
                <i />
                <i />
                <i />
              </span>
            </span>
            <span className="next-trip-footer">
              <span>
                <PinIcon />
                {featured.placeCount == null
                  ? featured.region
                  : '담은 장소 ' + featured.placeCount + '곳'}
              </span>
              <b>
                {action}
                <ArrowIcon />
              </b>
            </span>
          </button>
        )}
        {trips.length === 0 && (
          <div className="empty-state">
            <span>
              <MapIcon />
            </span>
            <h3>아직 만든 여행이 없어요</h3>
            <p>첫 여행을 만들고 가고 싶은 장소를 하나씩 담아보세요.</p>
            <button className="button button-secondary" onClick={onCreate}>
              <PlusIcon /> 여행 만들기
            </button>
          </div>
        )}
        {sections.map((section) => (
          <section key={section.title}>
            <div className="list-heading">
              {manager.managing ? (
                <h1>{section.title}</h1>
              ) : (
                <h2>{section.title}</h2>
              )}
              <span>{section.trips.length}</span>
            </div>
            <div className="trip-grid">
              {section.trips.map((trip) => (
                <TripCard
                  key={trip.id}
                  trip={trip}
                  today={today}
                  onSwipeDelete={() => manager.select(trip)}
                  onRemove={
                    manager.managing ? () => manager.select(trip) : null
                  }
                  onClick={() => onOpenTrip(trip)}
                />
              ))}
            </div>
          </section>
        ))}
        <button
          className="open-trip-trash"
          onClick={() => {
            onDismissNotice();
            void trash.open();
          }}
          disabled={isBusy}
          aria-haspopup="dialog"
        >
          <TrashIcon /> 삭제 보관함
        </button>
        {!manager.managing && (
          <button
            className="home-explore"
            disabled={isBusy}
            onClick={() => onCreator(true)}
          >
            <span>
              <MapIcon />
            </span>
            <span>
              <strong>여행자들의 동선 둘러보기</strong>
              <small>다른 여행자는 어디를 다녀왔을까요?</small>
            </span>
            <ArrowIcon />
          </button>
        )}
      </section>
      <TravelNav
        current="home"
        onHome={() =>
          manager.managing
            ? manage(false)
            : window.scrollTo({ top: 0, behavior: 'smooth' })
        }
        onCreate={() => {
          manager.setManaging(false);
          onCreate();
        }}
        onCreator={() => onCreator()}
        busy={isBusy}
      />
      {manager.candidate && (
        <DeleteTripDialog trip={manager.candidate} manager={manager} />
      )}
      {trash.phase !== 'closed' && (
        <TripTrashDialog trash={trash} today={today} />
      )}
    </main>
  );
}

function AppHeader({
  isDemo,
  onLogout,
  children,
}: {
  isDemo: boolean;
  onLogout: () => void;
  children?: ReactNode;
}) {
  return (
    <header className="app-header">
      <div className="page-shell app-header-inner">
        <Logo compact />
        <div className="app-header-actions">
          {isDemo && <span className="demo-badge">미리보기</span>}
          {children}
          <button
            className="icon-button"
            onClick={onLogout}
            aria-label="로그아웃"
          >
            <LogOutIcon />
          </button>
        </div>
      </div>
    </header>
  );
}

function TripCard({
  trip,
  today,
  onClick,
  onRemove,
  onSwipeDelete,
}: {
  trip: Trip;
  today: string;
  onClick: () => void;
  onRemove: (() => void) | null;
  onSwipeDelete: () => void;
}) {
  const palettes = ['orange', 'blue', 'rose', 'green'];
  const contents = (
    <>
      <span
        className={`trip-thumbnail ${palettes[(trip.id - 1) % palettes.length]}`}
      >
        <span className="thumbnail-sun" />
        <span className="thumbnail-land" />
      </span>
      <span className="trip-card-body">
        <small>
          {trip.region} · {tripLength(trip)}
        </small>
        <b>{trip.title}</b>
        <span>{period(trip, today)}</span>
      </span>
    </>
  );
  if (onRemove)
    return (
      <article className="trip-card managing">
        {contents}
        <button
          className="remove-trip"
          aria-haspopup="dialog"
          aria-label={`${trip.title} 여행 삭제`}
          onClick={onRemove}
        >
          <TrashIcon /> 삭제
        </button>
      </article>
    );
  const card = (
    <button className="trip-card" onClick={onClick}>
      {contents}
      <ArrowIcon className="trip-card-arrow" />
    </button>
  );
  return trip.destinationType === 'INTERNATIONAL' ? (
    <ArchivedTrip title={trip.title} onDelete={onSwipeDelete}>
      {card}
    </ArchivedTrip>
  ) : (
    card
  );
}

function DeleteTripDialog({
  trip,
  manager,
}: {
  trip: Trip;
  manager: TripManager;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const cancel = () => manager.select(null);
  return (
    <dialog
      ref={dialog}
      className="delete-trip-dialog"
      aria-labelledby="delete-trip-title"
      aria-describedby="delete-trip-info"
      onCancel={(event) => {
        event.preventDefault();
        cancel();
      }}
    >
      <h2 id="delete-trip-title">여행을 삭제할까요?</h2>
      <div id="delete-trip-info">
        <strong>{trip.title}</strong>
        <small>
          {trip.region} · {trip.startDate} – {trip.endDate}
        </small>
        <p>{deletionWarning(trip)}</p>
      </div>
      {manager.error && <p role="alert">{manager.error}</p>}
      <footer>
        <button disabled={manager.pending} onClick={cancel}>
          취소
        </button>
        <button disabled={manager.pending} onClick={manager.confirm}>
          {manager.pending ? '삭제 중…' : '여행 삭제'}
        </button>
      </footer>
    </dialog>
  );
}

function CreateTripModal({
  onClose,
  onSubmit,
}: {
  onClose: () => void;
  onSubmit: (
    input: NewTripInput,
    key: string,
    signal: AbortSignal
  ) => Promise<void>;
}) {
  const [title, setTitle] = useState('');
  const [region, setRegion] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [requestKey] = useState(createTripKey);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onClose();
    };
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('keydown', escape);
    };
  }, [busy, onClose]);
  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (!busy && event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-trip-title"
      >
        <button
          className="icon-button modal-close"
          aria-label="새 여행 창 닫기"
          disabled={busy}
          onClick={onClose}
        >
          <CloseIcon />
        </button>
        <span className="modal-icon">
          <CalendarIcon />
        </span>
        <span className="eyebrow">새로운 여정</span>
        <h2 id="new-trip-title">어디로 떠나나요?</h2>
        <p>대략적인 일정만 정해도 괜찮아요. 나중에 언제든 바꿀 수 있어요.</p>
        <form
          className="form-stack"
          onSubmit={async (event) => {
            event.preventDefault();
            if (pending.current) return;
            const form = new FormData(event.currentTarget);
            const submittedStart = String(form.get('startDate') ?? '');
            const submittedEnd = String(form.get('endDate') ?? '');
            const validDate = (value: string) => {
              const date = new Date(`${value}T00:00:00Z`);
              return (
                /^\d{4}-\d{2}-\d{2}$/.test(value) &&
                Number.isFinite(date.getTime()) &&
                date.toISOString().slice(0, 10) === value
              );
            };
            if (
              !validDate(submittedStart) ||
              !validDate(submittedEnd) ||
              submittedEnd < submittedStart
            ) {
              setFormError('출발일과 돌아오는 날을 올바르게 선택해 주세요.');
              return;
            }
            if (!title.trim() || !region.trim()) {
              setFormError('여행 이름과 지역을 입력해 주세요.');
              return;
            }
            const input: NewTripInput = {
              title: title.trim(),
              region: region.trim(),
              startDate: submittedStart,
              endDate: submittedEnd,
              destinationType: 'DOMESTIC',
              mapPreference: 'KAKAO',
            };
            const controller = new AbortController();
            pending.current = controller;
            const timer = setTimeout(() => controller.abort(), 15000);
            setFormError(null);
            setBusy(true);
            try {
              await onSubmit(input, requestKey(input), controller.signal);
            } catch (err) {
              setFormError(
                err instanceof ApiError && err.status >= 400 && err.status < 500
                  ? errorMessage(err)
                  : '저장 결과를 확인하지 못했어요. 연결을 확인하고 이 창에서 그대로 다시 시도해 주세요.'
              );
            } finally {
              clearTimeout(timer);
              pending.current = null;
              setBusy(false);
            }
          }}
        >
          {formError && <p role="alert">{formError}</p>}
          <Field label="여행 이름">
            <input
              autoFocus
              disabled={busy}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={100}
              placeholder="예: 느리게 걷는 제주"
              required
            />
          </Field>
          <p className="discovery-note">
            국내 여행 · 카카오맵으로 함께 떠나요.
          </p>
          <Field label="여행 지역">
            <input
              disabled={busy}
              value={region}
              onChange={(event) => setRegion(event.target.value)}
              maxLength={100}
              placeholder="예: 제주도"
              required
            />
          </Field>
          <div className="field-row">
            <Field label="출발일">
              <input
                type="date"
                disabled={busy}
                name="startDate"
                value={startDate}
                onInput={(event) => setStartDate(event.currentTarget.value)}
                onChange={(event) => setStartDate(event.target.value)}
                required
              />
            </Field>
            <Field label="돌아오는 날">
              <input
                type="date"
                disabled={busy}
                name="endDate"
                value={endDate}
                onInput={(event) => setEndDate(event.currentTarget.value)}
                min={startDate}
                onChange={(event) => setEndDate(event.target.value)}
                required
              />
            </Field>
          </div>
          <button className="button button-primary button-full" disabled={busy}>
            {busy ? '만드는 중…' : '여행 만들기'} <ArrowIcon />
          </button>
        </form>
      </section>
    </div>
  );
}

function TripWorkspace({
  trip,
  isDemo,
  onBack,
  onLogout,
  onTripChanged,
}: {
  trip: TripDetail;
  isDemo: boolean;
  onBack: () => void;
  onLogout: () => void;
  onTripChanged: (trip: TripDetail) => void;
}) {
  const [tab, setTab] = useState<'places' | 'route'>('places');
  const [showPlaceForm, setShowPlaceForm] = useState<boolean | PinStart>(false);
  const [recommendation, setRecommendation] =
    useState<RouteRecommendation | null>(
      isDemo && trip.id === 1 ? previewOrder(trip.places) : null
    );
  const [transport, setTransport] = useState<TransportType>('CAR');
  const [optimization, setOptimization] = useState<OptimizationType>(
    trip.hasCustomOrder ? 'MANUAL' : 'TIME'
  );
  const [isBusy, setIsBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const provider: MapProvider = 'KAKAO';
  if (trip.destinationType === 'INTERNATIONAL')
    return (
      <main className="app-background">
        <AppHeader isDemo={isDemo} onLogout={onLogout} />
        <section className="workspace page-shell archive">
          <div className="archive-header">
            <button className="back-link" onClick={onBack}>
              <BackIcon /> 내 여행
            </button>
            <span>해외 여행 · 보관함</span>
          </div>
          <h1>{trip.title}</h1>
          <div className="archive-info">
            <MapIcon />
            <div>
              <strong>{archiveTitle(trip.places.length)}</strong>
              <p>{archiveDescription}</p>
            </div>
          </div>
          <h2>저장한 장소 · {trip.places.length}</h2>
          {!trip.places.length && <p>이 여행에는 저장한 장소가 없어요.</p>}
          {trip.places.map((place, i) => (
            <article key={place.id}>
              <b>{i + 1}</b>
              <div>
                <strong>{place.name}</strong>
                {place.address && <p>{place.address}</p>}
              </div>
            </article>
          ))}
        </section>
      </main>
    );

  const recommend = async () => {
    setIsBusy(true);
    setNotice(null);
    try {
      const result = isDemo
        ? previewOrder(trip.places)
        : await api.recommendRoute(trip.id, {
            startTime: new Date().toISOString(),
            transportType: transport,
            optimizationType: optimization,
          });
      setRecommendation(result);
      setTab('route');
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setIsBusy(false);
    }
  };

  const save = async () => {
    if (!recommendation || isDemo) {
      setNotice(
        isDemo
          ? '미리보기에서는 서버에 저장되지 않아요.'
          : '먼저 동선을 추천받아 주세요.'
      );
      return;
    }
    setIsBusy(true);
    setNotice(null);
    try {
      await api.saveRoute(trip.id, {
        name:
          trip.title + (optimization === 'MANUAL' ? ' 내 동선' : ' 추천 동선'),
        optimizationType: optimization,
        ...routePayload(recommendation),
      });
      setNotice('추천 동선을 여행에 저장했습니다.');
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <main className="app-background workspace-background">
      <AppHeader isDemo={isDemo} onLogout={onLogout} />
      <section className="workspace page-shell">
        <button className="back-link" onClick={onBack}>
          <BackIcon /> 모든 여행
        </button>
        {notice && <Notice text={notice} onClose={() => setNotice(null)} />}
        <div className="workspace-title">
          <div>
            <span className="eyebrow">
              {trip.region} · {tripLength(trip)}
            </span>
            <h1>{trip.title}</h1>
            <p>
              <CalendarIcon /> {formatDate(trip.startDate)} —{' '}
              {formatDate(trip.endDate)}
            </p>
          </div>
          <button
            className="button button-secondary"
            disabled={isBusy}
            onClick={() => setShowPlaceForm(true)}
          >
            <PlusIcon /> 장소 추가
          </button>
        </div>
        <div className="map-preferences">
          <p>국내 여행 · 카카오맵에서 장소를 찾고 여행에 담아보세요.</p>
        </div>
        <div className="workspace-tabs">
          <button
            className={tab === 'places' ? 'active' : ''}
            onClick={() => setTab('places')}
          >
            담은 장소 <span>{trip.places.length}</span>
          </button>
          <button
            className={tab === 'route' ? 'active' : ''}
            onClick={() => setTab('route')}
          >
            추천 동선 {recommendation && <i />}
          </button>
        </div>

        {tab === 'places' ? (
          <div className="workspace-grid">
            <section className="places-panel">
              <div className="places-map">
                <TravelMap
                  onStartPin={setShowPlaceForm}
                  provider={provider}
                  destination={trip.destinationType ?? 'DOMESTIC'}
                  points={trip.places}
                />
              </div>
              {trip.places.length === 0 ? (
                <div className="empty-state small">
                  <span>
                    <PinIcon />
                  </span>
                  <h3>가고 싶은 곳을 담아보세요</h3>
                  <p>동선을 추천하려면 최소 두 곳이 필요해요.</p>
                  <button
                    className="button button-secondary"
                    disabled={isBusy}
                    onClick={() => setShowPlaceForm(true)}
                  >
                    <PlusIcon /> 첫 장소 추가
                  </button>
                </div>
              ) : (
                <OrderedPlaces
                  places={trip.places}
                  busy={isBusy}
                  onMove={async (from, to) => {
                    if (isBusy) return;
                    setIsBusy(true);
                    setNotice(null);
                    setRecommendation(null);
                    try {
                      await savePlaceOrder(
                        api,
                        isDemo,
                        trip,
                        from,
                        to,
                        onTripChanged
                      );
                      setOptimization('MANUAL');
                    } catch (error) {
                      setNotice(errorMessage(error));
                    } finally {
                      setIsBusy(false);
                    }
                  }}
                  renderRow={(place, handle) => (
                    <PlaceRow
                      key={place.id}
                      place={place}
                      handle={handle}
                      onEditPin={() => setShowPlaceForm({ place })}
                      onDelete={async () => {
                        setIsBusy(true);
                        try {
                          if (!isDemo) await api.deletePlace(place.id);
                          onTripChanged({
                            ...trip,
                            places: trip.places.filter(
                              (item) => item.id !== place.id
                            ),
                          });
                          setRecommendation(null);
                        } catch (error) {
                          setNotice(errorMessage(error));
                        } finally {
                          setIsBusy(false);
                        }
                      }}
                    />
                  )}
                />
              )}
            </section>
            <aside className="route-control-card">
              <span className="control-icon">
                <SparkIcon />
              </span>
              <h2>
                {optimization === 'MANUAL' ? (
                  '이 순서로 이동할까요?'
                ) : (
                  <>
                    최적의 순서를
                    <br />
                    찾아볼까요?
                  </>
                )}
              </h2>
              <p>
                {trip.places.length < 2
                  ? `장소를 ${2 - trip.places.length}곳 더 추가하면 동선을 만들 수 있어요.`
                  : optimization === 'MANUAL'
                    ? '방문 순서를 유지하고 구간별 거리와 시간을 계산해요.'
                    : `${trip.places.length}개 장소의 거리와 우선순위를 계산합니다.`}
              </p>
              <Field label="이동 수단">
                <select
                  value={transport}
                  disabled={isBusy}
                  onChange={(event) => {
                    setTransport(event.target.value as TransportType);
                    setRecommendation(null);
                  }}
                >
                  {Object.entries(transportLabel).map(([value, label]) => (
                    <option value={value} key={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="여행 스타일">
                <select
                  value={optimization}
                  disabled={isBusy}
                  onChange={(event) => {
                    setOptimization(event.target.value as OptimizationType);
                    setRecommendation(null);
                  }}
                >
                  {Object.entries(optimizationLabel).map(([value, label]) => (
                    <option value={value} key={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
              <button
                className="button button-primary button-full"
                onClick={recommend}
                disabled={trip.places.length < 2 || isBusy}
              >
                {isBusy
                  ? '계산 중…'
                  : optimization === 'MANUAL'
                    ? '이 순서로 동선 보기'
                    : '동선 추천받기'}{' '}
                <ArrowIcon />
              </button>
            </aside>
          </div>
        ) : (
          <RouteView
            isDemo={isDemo}
            trip={trip}
            recommendation={recommendation}
            optimization={optimization}
            isBusy={isBusy}
            onRecommend={recommend}
            onSave={save}
          />
        )}
      </section>
      {showPlaceForm && (
        <AddPlaceModal
          start={showPlaceForm}
          trip={trip}
          provider={provider}
          isDemo={isDemo}
          onClose={() => setShowPlaceForm(false)}
          onSaved={(next) => {
            onTripChanged(next);
            setRecommendation(null);
            setShowPlaceForm(false);
            setNotice(null);
          }}
        />
      )}
    </main>
  );
}

function PlaceRow({
  onEditPin,
  place,
  handle,
  onDelete,
}: {
  place: Place;
  handle: ReactNode;
  onEditPin: () => void;
  onDelete: () => void;
}) {
  return (
    <article className="place-row">
      {handle}
      <span className={`place-symbol category-${place.category.toLowerCase()}`}>
        <PinIcon />
      </span>
      <div className="place-copy">
        <span>
          {categoryLabel[place.category]} ·{' '}
          {place.priority === 'HIGH'
            ? '꼭 가기'
            : place.priority === 'MEDIUM'
              ? '가고 싶어요'
              : '시간 되면'}
        </span>
        <h3>{place.name}</h3>
        {place.googlePlaceId && (
          <span className="google-attribution" translate="no">
            Google Maps
          </span>
        )}
        {place.attributions?.map((attribution, i) => (
          <span className="discovery-note" key={i}>
            {attribution.provider}
          </span>
        ))}
        <p>
          {place.address || (place.isMapPin ? pinLabel(place) : '주소 미입력')}{' '}
          · 약 {place.stayTimeMinutes}분
        </p>
        {place.isMapPin && (
          <>
            {place.accessNote && <p className="pin-note">{place.accessNote}</p>}
            <button
              type="button"
              className="pin-link"
              aria-label={place.name + ' 핀 보기 및 수정'}
              onClick={onEditPin}
            >
              핀 보기 · 수정
            </button>
          </>
        )}
      </div>
      <button
        className="icon-button delete-button"
        onClick={onDelete}
        aria-label={`${place.name} 삭제`}
      >
        <TrashIcon />
      </button>
    </article>
  );
}

function AddPlaceModal({
  start,
  trip,
  provider,
  isDemo,
  onClose,
  onSaved,
}: {
  start: true | PinStart;
  trip: TripDetail;
  provider: MapProvider;
  isDemo: boolean;
  onClose: () => void;
  onSaved: (trip: TripDetail) => void;
}) {
  const basket = usePlaceBasket(trip, api, isDemo, onSaved);
  const pin = useMapPin(start, trip, api, isDemo, basket, onSaved, onClose);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [basket.review, pin.step]);

  function close() {
    if (basket.saving || pin.saving) return;
    if (pin.step) return pin.back();
    if (basket.review) return basket.browse();
    if (!basket.size || window.confirm(basket.discardMessage)) onClose();
  }

  return (
    <dialog
      ref={dialog}
      className="modal modal-wide place-picker"
      aria-labelledby="discovery-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <header className="basket-header">
        <div>
          <h2 id="discovery-title" ref={heading} tabIndex={-1}>
            {pin.step
              ? pin.title
              : basket.review
                ? '담은 장소 확인'
                : '어디에 가고 싶나요?'}
          </h2>
          {basket.review && <span>{trip.title}</span>}
        </div>
        <button
          className="icon-button"
          disabled={basket.saving || pin.saving}
          aria-label={
            pin.step
              ? '이전으로'
              : basket.review
                ? '장소 선택으로 돌아가기'
                : '닫기'
          }
          onClick={close}
        >
          {pin.step || basket.review ? <BackIcon /> : <CloseIcon />}
        </button>
      </header>
      <div className="basket-content" hidden={basket.review || !!pin.step}>
        <button className="button pin-browse" onClick={pin.begin}>
          <PinIcon /> 지도에 핀 찍기
        </button>
        {(start === true || (!pin.step && !basket.review)) && (
          <PlaceExplorer
            region={trip.region}
            provider={provider}
            isDemo={isDemo}
            api={api}
            picker={basket.picker}
          />
        )}
      </div>
      {pin.step && <PinEditor pin={pin} places={trip.places} />}
      {basket.review && (
        <div className="basket-content">
          <section className="place-receipt">
            <h3>추가할 장소 {basket.size}곳</h3>
            <p>목록을 확인하고 아래에서 여행에 추가해 주세요.</p>
            <ol>
              {basket.items.map((item, index) => (
                <li key={item.id}>
                  <span aria-hidden="true">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <div>
                    <small>
                      {categoryLabel[item.category]} · {visitMinutes(item)}분
                    </small>
                    <strong>{item.name}</strong>
                    {item.address && <p>{item.address}</p>}
                    {item.source === 'PIN' && <p>핀 · {pinLabel(item)}</p>}
                    {item.accessNote && (
                      <p className="pin-note">{item.accessNote}</p>
                    )}
                  </div>
                  <button
                    className="icon-button"
                    aria-label={item.name + ' 목록에서 빼기'}
                    disabled={basket.saving}
                    onClick={() => basket.remove(item)}
                  >
                    <TrashIcon />
                  </button>
                </li>
              ))}
            </ol>
            <div className="basket-total">
              예상 체류 시간 <strong>{basket.duration}</strong>
            </div>
            <p>이동 시간은 포함되지 않아요.</p>
          </section>
        </div>
      )}
      {!pin.step && (
        <footer className="basket-footer">
          {basket.error && <p role="alert">{basket.error}</p>}
          {basket.review ? (
            <>
              <button
                className="button button-secondary"
                disabled={basket.saving}
                onClick={basket.browse}
              >
                더 담기
              </button>
              <button
                className="button button-forest"
                disabled={basket.saving}
                onClick={basket.approve}
              >
                {basket.saving ? '저장 중…' : basket.size + '곳 여행에 추가'}
              </button>
            </>
          ) : (
            <button
              className="button button-forest"
              disabled={!basket.size}
              onClick={basket.reviewItems}
            >
              <span aria-live="polite">
                {basket.size
                  ? '담은 장소 ' + basket.size + '곳 확인'
                  : '여러 장소를 담고 한 번에 추가하세요'}
              </span>
              {!!basket.size && <ArrowIcon />}
            </button>
          )}
        </footer>
      )}
    </dialog>
  );
}

function RouteView({
  isDemo,
  trip,
  recommendation,
  optimization,
  isBusy,
  onRecommend,
  onSave,
}: {
  trip: TripDetail;
  recommendation: RouteRecommendation | null;
  optimization: OptimizationType;
  isDemo: boolean;
  isBusy: boolean;
  onRecommend: () => void;
  onSave: () => void;
}) {
  const [guiding, setGuiding] = useState<number | null>(null);
  const closeGuidance = useCallback(() => setGuiding(null), []);
  if (!recommendation)
    return (
      <div className="empty-state route-empty">
        <span>
          <RouteIcon />
        </span>
        <h3>아직 추천 동선이 없어요</h3>
        <p>장소 두 곳 이상을 담고 가장 자연스러운 방문 순서를 찾아보세요.</p>
        <button
          className="button button-primary"
          onClick={onRecommend}
          disabled={trip.places.length < 2 || isBusy}
        >
          동선 추천받기 <SparkIcon />
        </button>
      </div>
    );
  const stops = recommendation.recommendedPlaces.flatMap((item) =>
    trip.places.filter((place) => place.id === item.placeId)
  );
  const mode =
    !isDemo && stops.length === recommendation.recommendedPlaces.length
      ? (recommendation.transportType ?? 'MIXED')
      : undefined;
  return (
    <div className="route-layout">
      {mode && guiding !== null && (
        <Guidance
          api={api}
          tripId={trip.id}
          places={stops}
          mode={mode}
          index={guiding}
          onNext={() => setGuiding(guiding + 1)}
          onClose={closeGuidance}
        />
      )}
      <section className="route-map">
        <TravelMap
          provider="KAKAO"
          destination={trip.destinationType ?? 'DOMESTIC'}
          paths={routePaths(recommendation)}
          points={stops}
        />
      </section>
      <aside className="route-result">
        <span className="eyebrow">
          <SparkIcon /> {optimizationLabel[optimization]}
          {optimization === 'MANUAL' ? '' : ' 추천'}
        </span>
        <h2>오늘의 동선</h2>
        <p className="map-estimate-note">
          {routeNote(recommendation, isDemo)}{' '}
          {recommendation.legs && (
            <a href={attributionUrl} target="_blank" rel="noreferrer">
              © OpenStreetMap 기여자
            </a>
          )}
        </p>
        <div className="route-metrics">
          <span>
            <b>{distance(recommendation.totalDistanceMeters)}</b>
            <small>총 이동 거리</small>
          </span>
          <span>
            <b>
              {recommendation.totalMoveTimeSeconds == null
                ? recommendation.totalMoveTimeMinutes + '분'
                : duration(recommendation.totalMoveTimeSeconds)}
            </b>
            <small>예상 이동</small>
          </span>
        </div>
        {mode && (
          <>
            <button
              className="button button-primary button-full"
              disabled={isBusy}
              onClick={() => setGuiding(0)}
            >
              길안내 · 이동 수단 선택 <ArrowIcon />
            </button>
            <p className="guide-note">
              현재 위치 → {stops[0]?.name} · 구간마다 이동 수단을 바꿀 수
              있어요.
            </p>
          </>
        )}
        <div className="timeline">
          {recommendation.recommendedPlaces.map((item, index) => (
            <div className="timeline-item" key={item.placeId}>
              <span className="timeline-dot">{item.visitOrder}</span>
              <div>
                <small>{visitTime(recommendation, item)}</small>
                <b>{item.name}</b>
                {stops[index]?.isMapPin && (
                  <p className="pin-note">{pinDirections(stops[index])}</p>
                )}
                {mode && index > 0 && (
                  <button
                    className="guide-link"
                    aria-label={item.name + '까지 안내'}
                    disabled={isBusy}
                    onClick={() => setGuiding(index)}
                  >
                    이곳으로 안내 ↗
                  </button>
                )}
                {recommendation.legs?.[index] && (
                  <>
                    {!!gapNote(recommendation.legs[index]) && (
                      <small>
                        {gapNote(recommendation.legs[index])} · 예상 이동에서
                        제외
                      </small>
                    )}
                    <details>
                      <summary>다음 장소까지 길 보기</summary>
                      <ol>
                        {recommendation.legs[index].steps.map((step, i) => (
                          <li key={i}>
                            {turnText(step.text)}
                            {step.sign !== 4 && (
                              <small>
                                {distance(step.distanceMeters)} ·{' '}
                                {duration(step.durationSeconds)}
                              </small>
                            )}
                          </li>
                        ))}
                      </ol>
                    </details>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
        <button
          className="button button-primary button-full"
          onClick={onSave}
          disabled={isBusy}
        >
          {isBusy ? '저장 중…' : '이 동선 저장하기'} <ArrowIcon />
        </button>
      </aside>
    </div>
  );
}

function Notice({
  text,
  onClose,
  onRetry,
}: {
  text: string;
  onClose: () => void;
  onRetry?: () => void;
}) {
  return (
    <div className="notice" role="status">
      <span>{text}</span>
      {onRetry && (
        <button className="retry-trip" onClick={onRetry}>
          다시 시도
        </button>
      )}
      <button onClick={onClose} aria-label="알림 닫기">
        <CloseIcon />
      </button>
    </div>
  );
}

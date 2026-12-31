import type { SavedRoute } from '@pathtrip/api-client';
import { arrival } from '../shared/routeDisplay';
import {
  applySchedule,
  dayStart,
  daysIn,
  departure,
  hhmm,
  orderedStops,
  reorderDay,
  resizeTrip,
  timedRoute,
} from '../shared/itinerary';
import {
  ItineraryEditor,
  type ItineraryEdit,
} from './components/itinerary-editor';
import { ItineraryDays } from './components/itinerary-days';
import { SavedRoutes } from './components/saved-routes';
import { useSavedRoutes, reopenRoute } from './lib/use-saved-routes';
import { NeighborhoodProvider } from './components/neighborhood';
import { colors, textStyle, field } from './lib/appearance';
import {
  ApiError,
  canRetryRead,
  createPathTripClient,
  mapProviderLabel,
  type CreateTripInput,
  type DestinationType,
  type MapProvider,
  type OptimizationType,
  type Place,
  discoveryCategories,
  type RouteRecommendation,
  type TransportType,
  type Trip,
  type TripDetail,
  type User,
} from '@pathtrip/api-client';
import {
  attributionUrl,
  distance,
  duration,
  gapNote,
  routeNote,
  routePaths,
  routePayload,
  visitTime,
} from '../shared/routeDisplay';
import { turnText } from '../shared/navigation';
import { Guidance } from './components/Guidance';
import { SwipeScreen } from './components/SwipeScreen';
import { SwipeBack } from './components/SwipeBack';
import { TravelBack } from './components/MyPage';
import { archiveTitle, archiveDescription } from '../shared/travelArchive';
import {
  useAppSession,
  restoreTitle,
  restoreHint,
  offlineLogoutHint,
} from '../shared/useAppSession';
import {
  useTripManager,
  deletionWarning,
  type TripManager,
} from '../shared/use-trip-manager';
import { useAuthForm, passwordHint } from '../shared/useAuthForm';
import DateTimePicker from './components/AppDatePicker';
import { PlaceScroll } from './components/place-scroll';
import { previewOrder } from '../shared/placeOrder';
import { previewCreators } from '../shared/creator';
import {
  Discover,
  type HomeTab,
  type DiscoverProps,
} from './components/discover';
import { HomeHub } from './components/home-hub';
import { createTripKey } from './lib/create-trip-key';
import { TripTrashScreen } from './components/trip-trash-screen';
import { useTripTrash } from '../shared/use-trip-trash';
import { CreatorScreen } from './components/creator-screen';
import { previewTrips, tripLength } from '../shared/home-feed';
import Animated, { FadeInRight, ReduceMotion } from 'react-native-reanimated';
import { usePlaceBasket } from '../shared/usePlaceBasket';
import { PlaceReceipt, PlaceBasketBar } from './components/PlaceBasket';
import { PinButton, PinEditor, PinFooter } from './components/pin-editor';
import { pinLabel, pinDirections, type PinStart } from '../shared/mapPin';
import { useMapPin } from '../shared/useMapPin';
import { PlaceExplorer } from './components/PlaceExplorer';
import { AppPressable as Pressable } from './components/AppPressable';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { SpringButton } from './components/spring-button';
import * as SecureStore from './lib/token-store';
import { createOfflineTrips, type OfflineTrip } from './lib/offline-trips';
import { OfflineTrips } from './components/offline-trips';
import { Alert } from './lib/dialogs';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  ActivityIndicator,
  AppState,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ExpandableMap } from './components/ExpandableMap';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://localhost:3113';
const TOKEN_KEY = 'pathtrip-access-token';
const offline = createOfflineTrips(SecureStore, TOKEN_KEY);

const api = createPathTripClient({
  baseUrl: API_BASE_URL,
  sessionStore: {
    client: 'mobile',
    read: () => SecureStore.getItemAsync(TOKEN_KEY),
    write: async (value) => {
      await offline.clear();
      await SecureStore.setItemAsync(TOKEN_KEY, value);
    },
    clear: async () => {
      await Promise.all([
        SecureStore.deleteItemAsync(TOKEN_KEY),
        offline.clear(),
      ]);
    },
  },
});

const transports: Array<{ value: TransportType; label: string }> = [
  { value: 'CAR', label: '자동차' },
  { value: 'PUBLIC_TRANSIT', label: '대중교통' },
  { value: 'BICYCLE', label: '자전거' },
  { value: 'WALK', label: '도보' },
];

const optimizations: Array<{ value: OptimizationType; label: string }> = [
  { value: 'MANUAL', label: '담은 순서대로' },
  { value: 'TIME', label: '빠른 이동' },
  { value: 'DISTANCE', label: '짧은 거리' },
  { value: 'FOOD', label: '맛집 중심' },
  { value: 'CAFE', label: '카페 중심' },
  { value: 'TOUR', label: '관광 중심' },
  { value: 'PHOTO', label: '사진 중심' },
];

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

const apiErrorText = (error: unknown) => {
  if (error instanceof ApiError) return error.message;
  if (error instanceof TypeError)
    return '서버에 연결하지 못했어요. API 주소와 실행 상태를 확인해 주세요.';
  return '잠시 후 다시 시도해 주세요.';
};

const toDateInput = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const lightTap = () => {
  if (Platform.OS === 'web') return;
  void Haptics.selectionAsync().catch(() => {});
};

const successTap = () => {
  if (Platform.OS === 'web') return;
  void Haptics.notificationAsync(
    Haptics.NotificationFeedbackType.Success
  ).catch(() => {});
};

type Screen = 'auth' | 'home' | 'trip' | 'creator';

const arrive = FadeInRight.duration(240).reduceMotion(ReduceMotion.System);

function AppContent({ preview = false }: { preview?: boolean }) {
  const [screen, setScreen] = useState<Screen>(preview ? 'home' : 'auth');
  const [user, setUser] = useState<User | null>(
    preview ? { id: 0, email: 'preview@pathtrip.kr', nickname: '여행자' } : null
  );
  const [trips, setTrips] = useState<Trip[]>(() =>
    preview ? previewTrips() : []
  );
  const [selectedTrip, setSelectedTrip] = useState<TripDetail | null>(null);
  const [recent, setRecent] = useState<OfflineTrip[]>([]);
  const [offlineId, setOfflineId] = useState<number | null>(null);
  const accountGeneration = useRef(0);
  const [isDemo, setIsDemo] = useState(preview);
  const trash = useTripTrash(api, user?.id, isDemo, trips, setTrips);
  const [loading, setLoading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const [tab, select] = useState<HomeTab>('home');
  const [author, setAuthor] = useState<number>();
  const [explore, setExplore] = useState(false);
  const creatorApi = useMemo(
    () => (isDemo && user ? previewCreators(user, trips, demoPlaces) : api),
    [isDemo, user, trips]
  );
  const opening = useRef(false);
  const creating = useRef<AbortController | null>(null);
  const [createdId, setCreatedId] = useState<number | null>(null);

  const resetAccount = useCallback(() => {
    accountGeneration.current++;
    setOfflineId(null);
    setRecent([]);
    creating.current?.abort();
    creating.current = null;
    setCreatedId(null);
    setShowCreate(false);
    setUser(null);
    setTrips([]);
    setSelectedTrip(null);
    setIsDemo(false);
    setLoading(false);
    setMessage(null);
    select('home');
    setScreen('auth');
  }, []);
  const enter = useCallback((profile: User, items: Trip[], partial = false) => {
    void offline.bind(profile.id, items, partial);
    setOfflineId(null);
    setRecent([]);
    setSelectedTrip(null);
    setUser(profile);
    setTrips(items);
    setScreen('home');
  }, []);
  const session = useAppSession(api, preview, enter, resetAccount);
  const accountId = isDemo ? undefined : user?.id;
  const detailId = selectedTrip?.id;
  const onRoutesChange = useCallback(
    (routes: import('@pathtrip/api-client').SavedRoute[]) => {
      if (accountId && detailId)
        void offline.routes(accountId, detailId, routes);
    },
    [accountId, detailId]
  );
  useEffect(() => {
    if (accountId && selectedTrip)
      void offline.remember(accountId, selectedTrip);
  }, [accountId, selectedTrip]);
  useEffect(() => {
    if (session.phase !== 'retry' || isDemo) return;
    let active = true;
    void offline.recent(accountId).then((items) => {
      if (active) setRecent(items);
    });
    return () => {
      active = false;
    };
  }, [session.phase, accountId, isDemo]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (
        state === 'active' &&
        (offlineId === null || session.phase === 'ready')
      )
        session.resume();
    });
    return () => subscription.remove();
  }, [session.resume, session.phase, offlineId]);

  const showDemo = () => {
    successTap();
    setIsDemo(true);
    setUser({ id: 0, email: 'preview@pathtrip.kr', nickname: '여행자' });
    setTrips(previewTrips());
    setScreen('home');
    setMessage(null);
  };

  const openTrip = async (trip: Trip) => {
    if (opening.current) return;
    const generation = accountGeneration.current;
    opening.current = true;
    lightTap();
    setLoading(true);
    try {
      const detail: TripDetail = isDemo
        ? {
            ...trip,
            places:
              (trip as TripDetail).places ?? (trip.id === 1 ? demoPlaces : []),
          }
        : await api.getTrip(trip.id);
      if (generation !== accountGeneration.current) return;
      setSelectedTrip(detail);
      setScreen('trip');
    } catch (error) {
      if (generation !== accountGeneration.current) return;
      if (canRetryRead(error)) {
        const saved = accountId ? await offline.recent(accountId) : [];
        if (generation !== accountGeneration.current) return;
        if (saved.some((item) => item.id === trip.id)) {
          setRecent(saved);
          setOfflineId(trip.id);
          return;
        }
        Alert.alert(trip.title + ' 여행을 열 수 없어요', apiErrorText(error), [
          { text: '닫기', style: 'cancel' },
          { text: '다시 시도', onPress: () => void openTrip(trip) },
        ]);
      } else if (
        !(
          error instanceof ApiError &&
          error.status === 401 &&
          error.code === 'UNAUTHORIZED'
        )
      ) {
        if (
          accountId &&
          error instanceof ApiError &&
          [403, 404].includes(error.status)
        )
          void offline.remove(accountId, trip.id);
        Alert.alert('여행을 열지 못했어요', apiErrorText(error));
      }
    } finally {
      opening.current = false;
      setLoading(false);
    }
  };

  const logout = () => {
    resetAccount();
    if (!isDemo)
      void session
        .logout()
        .then((revoked) => {
          if (revoked === false) Alert.alert('로그아웃', offlineLogoutHint);
        })
        .catch(() =>
          Alert.alert(
            '로그아웃 확인 필요',
            '저장된 로그인 정보를 지우지 못했어요. 기기 잠금을 해제한 뒤 다시 시도해 주세요.'
          )
        );
  };

  if (session.phase === 'checking' || (loading && !user))
    return <LoadingScreen />;
  if (offlineId !== null && recent.length)
    return (
      <OfflineTrips
        trips={recent}
        initialId={offlineId}
        onClose={() => setOfflineId(null)}
        onRetry={() => {
          setOfflineId(null);
          session.check();
        }}
      />
    );
  if (session.phase === 'retry')
    return (
      <SafeAreaView style={styles.loadingScreen}>
        <Brand />
        <View style={{ padding: 24, width: '100%' }}>
          <EmptyState
            icon="↻"
            title={
              session.tripsFailed
                ? '여행 목록을 불러오지 못했어요'
                : restoreTitle
            }
            text={
              session.tripsFailed
                ? '로그인은 확인했어요. 연결을 확인하고 목록을 다시 불러오세요.'
                : restoreHint
            }
            action="다시 시도"
            onPress={session.check}
          />
          {!!recent.length && (
            <Pressable
              accessibilityRole="button"
              style={styles.smallButton}
              onPress={() => setOfflineId(0)}
            >
              <Text style={styles.turnLabel}>
                오프라인 일정 {recent.length}개 보기
              </Text>
            </Pressable>
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          style={styles.smallButton}
          onPress={logout}
        >
          <Text style={styles.turnLabel}>로그아웃</Text>
        </Pressable>
      </SafeAreaView>
    );

  if (screen === 'auth') {
    return <AuthScreen onDemo={showDemo} onAuthenticated={session.check} />;
  }

  function updateTrip(nextTrip: TripDetail) {
    setSelectedTrip(nextTrip);
    setTrips((current) =>
      current.map((trip) =>
        trip.id === nextTrip.id
          ? { ...trip, ...nextTrip, placeCount: nextTrip.places.length }
          : trip
      )
    );
  }
  function onImported(nextTrip: TripDetail) {
    updateTrip(nextTrip);
    select('trips');
    setScreen('trip');
  }
  const detail =
    screen === 'creator' && user ? (
      <CreatorScreen
        {...{ trips, onImported }}
        explore={explore}
        initialAuthor={author}
        onHome={() => {
          select('home');
          setScreen('home');
        }}
        onTrips={() => {
          select('trips');
          setScreen('home');
        }}
        api={creatorApi}
        onCreateTrip={() => setShowCreate(true)}
        account={{
          user,
          api,
          isDemo,
          onUpdate: setUser,
          onLogout: logout,
          onPasswordChanged: () => {
            logout();
            Alert.alert(
              '비밀번호를 변경했어요',
              '새 비밀번호로 다시 로그인해 주세요.'
            );
          },
        }}
        onBack={() => setScreen('home')}
      />
    ) : screen === 'trip' && selectedTrip ? (
      <TripScreen
        trip={selectedTrip}
        onRoutesChange={onRoutesChange}
        isDemo={isDemo}
        onBack={() => setScreen('home')}
        onChange={updateTrip}
      />
    ) : null;

  const home = (
    <NeighborhoodProvider api={api}>
      {session.partial && screen === 'home' && tab === 'trips' && (
        <SafeAreaView
          edges={['top']}
          style={{ backgroundColor: colors.subtle }}
        >
          <Pressable
            accessibilityRole="button"
            onPress={session.retryPartial}
            style={{
              minHeight: 44,
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            <Text style={textStyle.label}>
              일부 여행만 불러왔어요 · 다시 불러오기
            </Text>
          </Pressable>
        </SafeAreaView>
      )}
      <HomeScreen
        key={user?.id}
        createdId={createdId}
        user={user}
        api={creatorApi}
        tab={tab}
        select={select}
        visible={screen === 'home'}
        trips={trips}
        isDemo={isDemo}
        loading={loading}
        message={message}
        onDismissMessage={() => setMessage(null)}
        onOpenTrip={openTrip}
        onImported={onImported}
        trash={trash}
        onRemoved={(id, notice) => {
          if (accountId) void offline.remove(accountId, id);
          trash.removed(id);
          setSelectedTrip((trip) => (trip?.id === id ? null : trip));
          setMessage(notice);
          successTap();
        }}
        onCreator={(discover = false, id) => {
          setAuthor(id);
          setExplore(discover);
          setScreen('creator');
        }}
        onCreate={() => setShowCreate(true)}
      />
    </NeighborhoodProvider>
  );

  const create = (
    <CreateTripModal
      visible={showCreate}
      onClose={() => setShowCreate(false)}
      onSubmit={async (input, requestId) => {
        if (creating.current) return;
        const controller = new AbortController();
        creating.current = controller;
        const timer = setTimeout(() => controller.abort(), 15000);
        setLoading(true);
        try {
          const { tripId } = isDemo
            ? { tripId: Date.now() }
            : await api.createTrip(input, requestId, controller.signal);
          if (creating.current !== controller) return;
          const next: TripDetail = {
            id: tripId,
            ...input,
            placeCount: 0,
            places: [],
          };
          setTrips((current) => [
            next,
            ...current.filter((t) => t.id !== tripId),
          ]);
          setSelectedTrip(next);
          setCreatedId(tripId);
          successTap();
          setShowCreate(false);
          select('trips');
          setScreen('trip');
        } catch (error) {
          if (creating.current !== controller) return;
          if (
            error instanceof ApiError &&
            error.status >= 400 &&
            error.status < 500
          ) {
            Alert.alert('여행을 만들지 못했어요', apiErrorText(error));
          } else {
            Alert.alert(
              '저장 결과를 확인하지 못했어요',
              '연결을 확인하고 이 창에서 그대로 다시 시도해 주세요. 같은 여행은 한 번만 저장돼요.'
            );
          }
        } finally {
          clearTimeout(timer);
          if (creating.current === controller) {
            creating.current = null;
            setLoading(false);
          }
        }
      }}
    />
  );

  if (Platform.OS !== 'ios')
    return (
      <>
        <View style={[styles.flex, detail && { display: 'none' }]}>{home}</View>
        {detail}
        {create}
      </>
    );
  // Preserve the list's scroll position and reveal it as the detail is dragged.
  return (
    <View style={styles.flex}>
      <View
        style={styles.flex}
        pointerEvents={detail ? 'none' : 'auto'}
        accessibilityElementsHidden={!!detail}
      >
        {home}
      </View>
      {detail && (
        <Animated.View
          entering={arrive}
          style={StyleSheet.absoluteFill}
          accessibilityViewIsModal
        >
          {detail}
        </Animated.View>
      )}
      {create}
    </View>
  );
}

export default function App({ preview = false }: { preview?: boolean }) {
  return (
    <SafeAreaProvider>
      <AppContent preview={preview} />
    </SafeAreaProvider>
  );
}

function LoadingScreen() {
  return (
    <SafeAreaView style={styles.loadingScreen}>
      <StatusBar barStyle="dark-content" />
      <Brand />
      <ActivityIndicator color={colors.ink} style={styles.loadingIndicator} />
    </SafeAreaView>
  );
}

function Brand() {
  return <Text style={textStyle.wordmark}>PathTrip</Text>;
}

function AuthScreen({
  onAuthenticated,
  onDemo,
}: {
  onAuthenticated: () => void;
  onDemo: () => void;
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
    <SwipeScreen
      style={styles.authScreen}
      inline
      enabled={!busy && mode !== 'login'}
      onBack={() => change(mode === 'reset' ? 'password' : 'login')}
    >
      <StatusBar barStyle="dark-content" />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.authScroll}
          keyboardShouldPersistTaps="handled"
        >
          {form.account && (
            <View style={styles.authIntro}>
              <Brand />
              <Text accessibilityRole="header" style={styles.authTitle}>
                {mode === 'login' ? '여행을 이어가세요' : '첫 여행을 준비해요'}
              </Text>
            </View>
          )}
          <View style={styles.authFormCard}>
            {form.account ? (
              <View style={styles.segmented}>
                {(['login', 'signup'] as const).map((key) => (
                  <Pressable
                    key={key}
                    disabled={busy}
                    hitSlop={0}
                    style={[
                      styles.segment,
                      mode === key && styles.segmentActive,
                    ]}
                    onPress={() => change(key)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: mode === key }}
                  >
                    <Text
                      style={[
                        styles.segmentText,
                        mode === key && styles.segmentTextActive,
                      ]}
                    >
                      {key === 'login' ? '로그인' : '회원가입'}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : (
              <>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => change('login')}
                  style={styles.authBack}
                >
                  <Ionicons name="chevron-back" color={colors.ink} size={20} />
                  <Text style={styles.authLinkText}>로그인으로</Text>
                </Pressable>
                <Text accessibilityRole="header" style={styles.recoveryTitle}>
                  {form.title}
                </Text>
                <Text style={styles.accountHint}>{form.help}</Text>
              </>
            )}
            {(mode === 'signup' || mode === 'id') && (
              <Input
                label="닉네임"
                value={nickname}
                onChangeText={setNickname}
                placeholder="여행에서 불릴 이름"
                maxLength={30}
              />
            )}
            {mode === 'id' ? (
              <Input
                label="이메일 앞부분 (선택)"
                placeholder="기억나는 앞 글자"
                value={form.prefix}
                onChangeText={form.setPrefix}
                autoCapitalize="none"
                autoCorrect={false}
              />
            ) : (
              <Input
                label="이메일"
                value={email}
                onChangeText={setEmail}
                editable={mode !== 'reset'}
                placeholder="you@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="username"
              />
            )}
            {notice ? (
              <Text accessibilityRole="alert" style={styles.accountNotice}>
                {notice}
              </Text>
            ) : null}
            {mode === 'reset' && (
              <Input
                label="인증번호"
                value={form.code}
                onChangeText={form.setCode}
                placeholder="메일로 받은 8자리"
                textContentType="oneTimeCode"
                keyboardType="number-pad"
                maxLength={8}
              />
            )}
            {(form.account || mode === 'reset') && (
              <Input
                label={mode === 'reset' ? '새 비밀번호' : '비밀번호'}
                value={password}
                onChangeText={setPassword}
                placeholder={
                  mode === 'login'
                    ? '비밀번호 입력'
                    : '특수문자를 포함한 8자 이상'
                }
                secureTextEntry
                textContentType={mode === 'login' ? 'password' : 'newPassword'}
                returnKeyType={mode === 'reset' ? 'next' : 'go'}
                onSubmitEditing={() => {
                  if (mode !== 'reset') void submit();
                }}
              />
            )}
            {(mode === 'signup' || mode === 'reset') && (
              <Text style={styles.accountHint}>{passwordHint}</Text>
            )}
            {mode === 'reset' && (
              <Input
                label="새 비밀번호 확인"
                value={form.confirm}
                onChangeText={form.setConfirm}
                secureTextEntry
                textContentType="newPassword"
                placeholder="한 번 더 입력해 주세요"
                returnKeyType="go"
                onSubmitEditing={() => void submit()}
              />
            )}
            {error ? (
              <Text accessibilityRole="alert" style={styles.errorText}>
                {error}
              </Text>
            ) : null}
            <PrimaryButton
              label={form.label}
              onPress={submit}
              disabled={busy}
            />
            {form.account ? (
              <View style={styles.authLinks}>
                <Pressable
                  style={styles.authLink}
                  disabled={busy}
                  accessibilityRole="button"
                  onPress={() => change('id')}
                >
                  <Text style={styles.authLinkText}>아이디 찾기</Text>
                </Pressable>
                <View style={styles.authSeparator} />
                <Pressable
                  style={styles.authLink}
                  disabled={busy}
                  accessibilityRole="button"
                  onPress={() => change('password')}
                >
                  <Text style={styles.authLinkText}>비밀번호 찾기</Text>
                </Pressable>
              </View>
            ) : mode === 'password' && email.trim() ? (
              <Pressable
                style={styles.authLink}
                disabled={busy}
                accessibilityRole="button"
                onPress={() => change('reset')}
              >
                <Text style={styles.authLinkText}>이미 받은 인증번호 입력</Text>
              </Pressable>
            ) : mode === 'reset' ? (
              <Pressable
                style={styles.authLink}
                disabled={busy}
                accessibilityRole="button"
                onPress={() => change('password')}
              >
                <Text style={styles.authLinkText}>
                  이메일 수정 · 1분 후 재요청
                </Text>
              </Pressable>
            ) : null}
            {form.account && (
              <Pressable
                onPress={onDemo}
                accessibilityLabel="미리 둘러보기"
                accessibilityHint="미리보기에서는 변경 사항이 저장되지 않아요."
                disabled={busy}
                style={styles.demoLink}
                accessibilityRole="button"
              >
                <Text style={styles.demoLinkText}>미리 둘러보기</Text>
                <Text style={styles.previewHint}>
                  미리보기에서는 변경 사항이 저장되지 않아요.
                </Text>
              </Pressable>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SwipeScreen>
  );
}

function HomeScreen({
  api: feedApi,
  createdId,
  tab,
  select,
  visible,
  user,
  trips,
  isDemo,
  loading,
  message,
  onDismissMessage,
  onOpenTrip,
  onImported,
  trash,
  onRemoved,
  onCreator,
  onCreate,
}: {
  user: User | null;
  createdId: number | null;
  trips: Trip[];
  isDemo: boolean;
  loading: boolean;
  message: string | null;
  onDismissMessage: () => void;
  onOpenTrip: (trip: Trip) => void;
  onImported: (trip: TripDetail) => void;
  trash: ReturnType<typeof useTripTrash>;
  onRemoved: (id: number, message: string) => void;
} & Omit<DiscoverProps, 'account'>) {
  const manager = useTripManager(api, isDemo, onRemoved);
  const load = useCallback(
    async (trip: Trip) =>
      isDemo
        ? ((trip as TripDetail).places ?? (trip.id === 1 ? demoPlaces : []))
        : api.listPlaces(trip.id),
    [isDemo]
  );
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(onDismissMessage, 3200);
    return () => clearTimeout(timer);
  }, [message, onDismissMessage]);
  return (
    <View style={styles.flex}>
      <Discover
        {...{ trips, isDemo, onImported }}
        api={feedApi}
        account={isDemo ? null : (user?.id ?? null)}
        tab={tab}
        select={select}
        visible={visible}
        onCreator={onCreator}
        onCreate={onCreate}
      />
      {tab === 'trips' && (
        <HomeHub
          key={createdId}
          visible={visible}
          onDiscover={() => select('home')}
          onSaved={() => select('saved')}
          trips={trips}
          nickname={user?.nickname ?? '여행자'}
          badge={isDemo ? '미리보기' : user?.role === 'ADMIN' ? '관리자' : ''}
          manager={manager}
          onTrash={() => {
            onDismissMessage();
            void trash.open();
          }}
          open={onOpenTrip}
          load={load}
          busy={loading}
          onCreator={onCreator}
          onCreate={onCreate}
          notice={
            message && <Notice text={message} onClose={onDismissMessage} />
          }
        />
      )}
      {trash.phase !== 'closed' && <TripTrashScreen trash={trash} />}
      {manager.candidate && (
        <DeleteTripSheet trip={manager.candidate} manager={manager} />
      )}
      {loading && (
        <View style={styles.busyOverlay}>
          <ActivityIndicator color={colors.ink} />
        </View>
      )}
    </View>
  );
}

function DeleteTripSheet({
  trip,
  manager,
}: {
  trip: Trip;
  manager: TripManager;
}) {
  const cancel = () => manager.select(null);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={cancel}>
      <SafeAreaProvider style={styles.removeBackdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          accessible={false}
          onPress={cancel}
        />
        <SafeAreaView
          edges={['bottom']}
          style={styles.removeSheet}
          accessibilityViewIsModal
        >
          <ScrollView bounces={false} style={{ flexGrow: 0 }}>
            <Text style={styles.sectionTitle} accessibilityRole="header">
              여행을 삭제할까요?
            </Text>
            <Text style={styles.removeName}>{trip.title}</Text>
            <Text style={styles.removeMeta}>
              {trip.region} · {trip.startDate} – {trip.endDate}
            </Text>
            <Text style={styles.removeWarning}>{deletionWarning(trip)}</Text>
            {manager.error && (
              <Text accessibilityRole="alert" style={styles.removeError}>
                {manager.error}
              </Text>
            )}
          </ScrollView>
          <View style={styles.removeButtons}>
            <Pressable
              accessibilityRole="button"
              disabled={manager.pending}
              onPress={cancel}
              hitSlop={0}
              style={styles.removeAction}
            >
              <Text style={styles.manageTripsLabel}>취소</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={manager.pending}
              onPress={manager.confirm}
              hitSlop={0}
              style={[styles.removeAction, styles.removeConfirm]}
            >
              <Text style={styles.primaryButtonText}>
                {manager.pending ? '삭제 중…' : '여행 삭제'}
              </Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

function TripScreen({
  trip,
  isDemo,
  onBack,
  onChange,
  onRoutesChange,
}: {
  trip: TripDetail;
  onRoutesChange?: (routes: SavedRoute[]) => void;
  isDemo: boolean;
  onBack: () => void;
  onChange: (trip: TripDetail) => void;
}) {
  const [tab, setTab] = useState<'places' | 'route' | 'saved'>('places');
  const [focus, setFocus] = useState<{
    id: number;
    from: 'map' | 'list';
  } | null>(null);
  const [showPlace, setShowPlace] = useState<boolean | PinStart>(false);
  const [recommendation, setRecommendation] =
    useState<RouteRecommendation | null>(null);
  const [transport, setTransport] = useState<TransportType>('CAR');
  const [optimization, setOptimization] = useState<OptimizationType>(
    trip.hasCustomOrder ? 'MANUAL' : 'TIME'
  );
  const [busy, setBusy] = useState(false);
  const [day, setDay] = useState(daysIn(trip) === 1 ? 1 : -1);
  const [editor, setEditor] = useState<ItineraryEdit | null>(null);
  const [guidance, setGuidance] = useState<{
    places: Place[];
    index: number;
    mode: 'CAR' | 'BICYCLE' | 'WALK' | 'MIXED';
  } | null>(null);
  const [details, setDetails] = useState<ReturnType<typeof timedRoute> | null>(
    null
  );
  const [savedTitle, setSavedTitle] = useState('');
  const [savedMessage, setSavedMessage] = useState('');
  const saved = useSavedRoutes(
    api,
    trip.id,
    !isDemo && trip.destinationType !== 'INTERNATIONAL',
    onRoutesChange
  );
  const visible = useMemo(
    () =>
      day < 0 || daysIn(trip) === 1
        ? trip.places
        : trip.places.filter((p) => (p.visitDay ?? 0) === day),
    [trip, day]
  );
  const plan = departure(trip, day);
  const origin = trip.places.find((p) => p.id === plan.originId);
  const stops = origin
    ? [origin, ...visible.filter((p) => p.id !== origin.id)]
    : visible;
  const canRecommend = day > 0 && stops.length > 1;
  function clearPlan() {
    setRecommendation(null);
    setSavedTitle('');
    setSavedMessage('');
    setDetails(null);
  }
  function switchDay(n: number) {
    if (n === day) return;
    setDay(n);
    setFocus(null);
    clearPlan();
  }
  function direct(place: Place) {
    if (isDemo) {
      Alert.alert(
        '미리보기 모드',
        '로그인 후 현재 위치에서 길안내를 시작할 수 있어요.'
      );
      return;
    }
    setGuidance({
      places: [place],
      index: 0,
      mode: transport === 'PUBLIC_TRANSIT' ? 'MIXED' : transport,
    });
  }
  async function openSaved(route: SavedRoute) {
    if (busy) return;
    setBusy(true);
    try {
      const result = await reopenRoute(api, trip.id, route, trip.places);
      setRecommendation(result.route);
      setDetails(null);
      setSavedTitle(route.name || '저장한 동선');
      setSavedMessage(result.message);
      setTab('route');
    } catch (error) {
      Alert.alert('동선을 열지 못했어요', apiErrorText(error));
    } finally {
      setBusy(false);
    }
  }
  const provider: MapProvider = 'KAKAO';
  if (trip.destinationType === 'INTERNATIONAL')
    return (
      <SwipeScreen
        onBack={onBack}
        style={{ flex: 1, backgroundColor: colors.paper }}
      >
        <View style={styles.archiveHeader}>
          <TravelBack onPress={onBack} />
          <Text style={styles.archiveBadge}>해외 여행 · 보관함</Text>
        </View>
        <ScrollView contentContainerStyle={styles.archiveContent}>
          <Text accessibilityRole="header" style={styles.archiveTitle}>
            {trip.title}
          </Text>
          <View style={styles.archiveNotice}>
            <Ionicons name="bookmark" size={21} color={colors.ink} />
            <View style={{ flex: 1, gap: 7 }}>
              <Text style={styles.archiveStrong}>
                {archiveTitle(trip.places.length)}
              </Text>
              <Text style={styles.archiveBody}>{archiveDescription}</Text>
            </View>
          </View>
          <Text accessibilityRole="header" style={styles.archiveSubhead}>
            저장한 장소 · {trip.places.length}
          </Text>
          {!trip.places.length && (
            <Text style={styles.archiveBody}>
              이 여행에는 저장한 장소가 없어요.
            </Text>
          )}
          {trip.places.map((place, i) => (
            <View key={place.id} style={styles.archiveLocation}>
              <Text style={styles.archiveIndex}>{i + 1}</Text>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.archiveStrong}>{place.name}</Text>
                {place.address ? (
                  <Text style={styles.archiveBody}>{place.address}</Text>
                ) : null}
              </View>
            </View>
          ))}
        </ScrollView>
      </SwipeScreen>
    );

  const recommendationLabel =
    optimizations.find((item) => item.value === optimization)?.label ?? '추천';

  const recommend = async () => {
    if (!canRecommend || busy) {
      setTab('places');
      return;
    }
    setBusy(true);
    try {
      const startTime = dayStart(trip, day, plan.startMinute);
      const result = isDemo
        ? previewOrder(stops)
        : await api.recommendRoute(trip.id, {
            startTime,
            placeIds: stops.map((p) => p.id),
            ...(origin ? { originId: origin.id } : {}),
            transportType: transport,
            optimizationType: optimization,
          });
      const schedule = timedRoute(result, stops, startTime, origin?.id);
      setSavedTitle('');
      setSavedMessage('');
      setDetails(schedule);
      setRecommendation(schedule.route);
      setTab('route');
      successTap();
    } catch (error) {
      Alert.alert('동선을 만들지 못했어요', apiErrorText(error));
    } finally {
      setBusy(false);
    }
  };
  const saveRoute = async () => {
    if (!recommendation) return;
    if (isDemo) {
      Alert.alert(
        '미리보기 모드',
        '실제 계정으로 로그인하면 동선을 저장할 수 있어요.'
      );
      return;
    }
    setBusy(true);
    try {
      await api.saveRoute(trip.id, {
        name:
          trip.title +
          ' ' +
          day +
          '일차' +
          (optimization === 'MANUAL' ? ' 내 동선' : ' 추천 동선'),
        optimizationType: optimization,
        ...routePayload(recommendation),
      });
      successTap();
      setSavedTitle(day + '일차 동선');
      setTab('saved');
      void saved.refresh();
    } catch (error) {
      Alert.alert('저장하지 못했어요', apiErrorText(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SwipeScreen
      enabled={!busy && !showPlace && !guidance && !editor}
      onBack={onBack}
      style={styles.screen}
    >
      <StatusBar barStyle="dark-content" />
      <View style={styles.tripHeader}>
        <Pressable
          style={styles.circleButton}
          onPress={onBack}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="여행 목록으로 돌아가기"
        >
          <Ionicons name="chevron-back" size={22} color={colors.ink} />
        </Pressable>
        <Pressable
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={trip.title + ' 여행 이름과 날짜 수정'}
          style={[styles.tripHeaderCopy, { minHeight: 44 }]}
          onPress={() => setEditor({ kind: 'trip' })}
        >
          <Text style={styles.tripHeaderRegion} numberOfLines={1}>
            {trip.region} · {tripLength(trip)}
          </Text>
          <Text style={styles.tripHeaderTitle} numberOfLines={2}>
            {trip.title}{' '}
            <Ionicons name="pencil-outline" size={14} color={colors.muted} />
          </Text>
        </Pressable>
        <Pressable
          style={styles.circleButton}
          onPress={() => setShowPlace(true)}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="장소 추가"
        >
          <Ionicons name="add" size={24} color={colors.ink} />
        </Pressable>
      </View>
      <View style={styles.tabs}>
        <Pressable
          style={[styles.tab, tab === 'places' && styles.tabActive]}
          onPress={() => setTab('places')}
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === 'places' }}
        >
          <Text
            style={[styles.tabText, tab === 'places' && styles.tabTextActive]}
          >
            담은 장소 {trip.places.length}
          </Text>
        </Pressable>
        <Pressable
          style={[styles.tab, tab === 'route' && styles.tabActive]}
          onPress={() => setTab('route')}
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === 'route' }}
        >
          <Text
            style={[styles.tabText, tab === 'route' && styles.tabTextActive]}
          >
            추천 동선
          </Text>
        </Pressable>
        <Pressable
          style={[styles.tab, tab === 'saved' && styles.tabActive]}
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === 'saved' }}
          onPress={() => setTab('saved')}
        >
          <Text
            style={[styles.tabText, tab === 'saved' && styles.tabTextActive]}
          >
            저장 동선{saved.routes.length ? ' ' + saved.routes.length : ''}
          </Text>
        </Pressable>
      </View>

      {tab === 'saved' ? (
        <SavedRoutes
          routes={saved.routes}
          places={trip.places}
          loading={saved.loading}
          error={saved.error}
          onRefresh={saved.refresh}
          onOpen={openSaved}
          onRename={saved.rename}
          onDelete={saved.remove}
          onGuide={(route, index) => {
            const places = orderedStops(route, trip.places);
            if (places[index])
              setGuidance({
                places,
                index,
                mode: route.transportType ?? 'MIXED',
              });
          }}
        />
      ) : tab === 'places' ? (
        <>
          <ItineraryDays
            trip={trip}
            day={day}
            onDay={switchDay}
            onEdit={setEditor}
          />
          <PlaceScroll
            focus={focus}
            key={day}
            places={visible}
            busy={busy}
            onMove={async (from, to) => {
              if (busy) return;
              setBusy(true);
              clearPlan();
              try {
                const places = reorderDay(trip.places, visible, from, to);
                if (!isDemo)
                  await api.reorderPlaces(
                    trip.id,
                    trip.places.map((p) => p.id),
                    places.map((p) => p.id)
                  );
                onChange({ ...trip, places, hasCustomOrder: true });
                setOptimization('MANUAL');
                successTap();
              } catch (error) {
                Alert.alert('순서를 저장하지 못했어요', apiErrorText(error));
              } finally {
                setBusy(false);
              }
            }}
            header={
              <ExpandableMap
                selectedPlaceId={focus?.id}
                onSelectPlace={(id) => setFocus({ id, from: 'map' })}
                onStartPin={setShowPlace}
                provider={provider}
                destination={trip.destinationType ?? 'DOMESTIC'}
                points={visible}
              />
            }
            renderRow={(place, handle) => (
              <PlaceCard
                key={place.id}
                place={place}
                handle={handle}
                selected={focus?.id === place.id}
                onFocus={() => setFocus({ id: place.id, from: 'list' })}
                actions={
                  !place.locationUnavailable &&
                  !place.googlePlaceId && (
                    <View
                      style={{
                        flexDirection: 'row',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        columnGap: 13,
                      }}
                    >
                      <Pressable
                        hitSlop={0}
                        accessibilityRole="button"
                        accessibilityLabel={
                          place.name + ' 방문 날짜와 시간 수정'
                        }
                        style={styles.turnToggle}
                        onPress={() => setEditor({ kind: 'visit', place })}
                      >
                        <Ionicons
                          name="calendar-outline"
                          color={colors.ink}
                          size={16}
                        />
                        <Text style={styles.turnLabel}>
                          {place.visitDay
                            ? place.visitDay + '일차'
                            : daysIn(trip) === 1
                              ? '일정 수정'
                              : '날짜 정하기'}
                          {place.reservationMinute != null
                            ? ' · ' + hhmm(place.reservationMinute) + ' 예약'
                            : ''}
                        </Text>
                      </Pressable>
                      <Pressable
                        hitSlop={0}
                        accessibilityRole="button"
                        accessibilityLabel={
                          '현재 위치에서 ' + place.name + '까지 길안내'
                        }
                        style={styles.turnToggle}
                        onPress={() => direct(place)}
                      >
                        <Ionicons
                          name="navigate-outline"
                          color={colors.ink}
                          size={16}
                        />
                        <Text style={styles.turnLabel}>
                          {visible.length === 1
                            ? '현재 위치에서 여기로'
                            : '길안내'}
                        </Text>
                      </Pressable>
                    </View>
                  )
                }
                onEditPin={() => setShowPlace({ place })}
                onDelete={async () => {
                  setBusy(true);
                  try {
                    if (!isDemo) await api.deletePlace(place.id);
                    onChange({
                      ...trip,
                      days: (trip.days ?? []).map((d) =>
                        d.originId === place.id ? { ...d, originId: null } : d
                      ),
                      places: trip.places.filter(
                        (item) => item.id !== place.id
                      ),
                    });
                    setFocus(null);
                    clearPlan();
                  } catch (error) {
                    const fresh = await api.getTrip(trip.id).catch(() => null);
                    if (fresh && !fresh.places.some((p) => p.id === place.id)) {
                      onChange(fresh);
                      setFocus(null);
                      clearPlan();
                      return;
                    }
                    Alert.alert(
                      '장소 삭제를 확인하지 못했어요',
                      apiErrorText(error)
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
              />
            )}
          >
            {visible.length === 0 && (
              <EmptyState
                icon="⌖"
                title={
                  day > 0
                    ? day + '일차에 갈 곳을 정해 보세요'
                    : '가고 싶은 곳을 담아보세요'
                }
                text={
                  trip.places.length
                    ? '전체에서 장소별 방문 날짜를 바꿀 수 있어요.'
                    : '한 곳만 담아도 현재 위치에서 길안내를 받을 수 있어요.'
                }
                action={trip.places.length ? '전체 장소 보기' : '첫 장소 추가'}
                onPress={() =>
                  trip.places.length ? switchDay(-1) : setShowPlace(true)
                }
              />
            )}
            {visible.length > 0 && !canRecommend && (
              <Text style={[styles.mapHelpText, { paddingHorizontal: 20 }]}>
                {day <= 0
                  ? '날짜를 정한 뒤 해당 일차를 선택하면 하루 동선을 계산할 수 있어요.'
                  : '지금 바로 안내받거나 출발지를 지정해 첫 이동 구간을 계산하세요.'}
              </Text>
            )}
            {canRecommend && (
              <View style={styles.routeBuilder}>
                <Text style={styles.routeBuilderTitle}>
                  {optimization === 'MANUAL'
                    ? '이 순서로 이동할까요?'
                    : '최적의 순서를 찾아볼까요?'}
                </Text>
                <Text style={styles.routeBuilderDescription}>
                  {optimization === 'MANUAL'
                    ? '방문 순서를 유지하고 구간별 거리와 시간을 계산해요.'
                    : `${stops.length}개 장소의 거리와 우선순위를 계산해요.`}
                </Text>
                <Text style={styles.inputLabel}>이동 수단</Text>
                <View style={styles.chipRow}>
                  {transports.map((item) => (
                    <ChoiceChip
                      key={item.value}
                      label={item.label}
                      active={transport === item.value}
                      onPress={() => {
                        if (!busy && item.value !== transport) {
                          setTransport(item.value);
                          clearPlan();
                        }
                      }}
                    />
                  ))}
                </View>
                <Text style={styles.inputLabel}>여행 스타일</Text>
                <View style={styles.chipRow}>
                  {optimizations.map((item) => (
                    <ChoiceChip
                      key={item.value}
                      label={item.label}
                      active={optimization === item.value}
                      onPress={() => {
                        if (!busy && item.value !== optimization) {
                          setOptimization(item.value);
                          clearPlan();
                        }
                      }}
                    />
                  ))}
                </View>
                <PrimaryButton
                  label={
                    busy
                      ? '계산 중…'
                      : optimization === 'MANUAL'
                        ? '이 순서로 동선 보기'
                        : '동선 추천받기'
                  }
                  onPress={recommend}
                  disabled={busy}
                />
              </View>
            )}
            <View style={styles.bottomSpace} />
          </PlaceScroll>
        </>
      ) : (
        <RouteResult
          tripId={trip.id}
          isDemo={isDemo}
          provider={provider}
          destination={trip.destinationType ?? 'DOMESTIC'}
          places={trip.places}
          recommendation={recommendation}
          recommendationLabel={recommendationLabel}
          savedTitle={savedTitle}
          savedMessage={savedMessage}
          onEdit={() => setTab('places')}
          onSaved={() => setTab('saved')}
          day={day}
          details={details}
          origin={origin}
          startTime={day > 0 ? dayStart(trip, day, plan.startMinute) : ''}
          canRecommend={canRecommend}
          busy={busy}
          onRecommend={recommend}
          onSave={saveRoute}
        />
      )}
      {busy && (
        <View style={styles.busyOverlay}>
          <ActivityIndicator color={colors.ink} />
        </View>
      )}
      {guidance && (
        <Guidance
          api={api}
          tripId={trip.id}
          {...guidance}
          onClose={() => setGuidance(null)}
          onNext={() =>
            setGuidance((current) =>
              current && current.index + 1 < current.places.length
                ? { ...current, index: current.index + 1 }
                : null
            )
          }
        />
      )}
      {editor && (
        <ItineraryEditor
          trip={trip}
          edit={editor}
          onClose={() => setEditor(null)}
          onSchedule={async (change) => {
            if (!isDemo) await api.setSchedule(trip.id, change);
            onChange(applySchedule(trip, change));
            clearPlan();
            setFocus(null);
            setTab('places');
            setDay(daysIn(trip) === 1 ? 1 : (change.day ?? 0));
            setEditor(null);
            successTap();
          }}
          onEditTrip={async (change) => {
            if (!isDemo) await api.updateTrip(trip.id, change);
            const next = resizeTrip(trip, change);
            onChange(next);
            clearPlan();
            setDay(daysIn(next) === 1 ? 1 : day > daysIn(next) ? 0 : day);
            setFocus(null);
            setTab('places');
            setEditor(null);
            successTap();
          }}
        />
      )}
      {showPlace && (
        <AddPlaceModal
          start={showPlace}
          trip={trip}
          provider={provider}
          isDemo={isDemo}
          onClose={() => setShowPlace(false)}
          onSaved={(next) => {
            const latest =
              next.places.find(
                (p) => !trip.places.some((old) => p.id === old.id)
              ) ?? (showPlace !== true ? showPlace.place : undefined);
            setFocus(latest ? { id: latest.id, from: 'list' } : null);
            if (
              day >= 0 &&
              daysIn(next) > 1 &&
              latest &&
              (latest.visitDay ?? 0) !== day
            )
              setDay(-1);
            onChange(next);
            successTap();
            clearPlan();
            setShowPlace(false);
          }}
        />
      )}
    </SwipeScreen>
  );
}

function PlaceCard({
  selected,
  onFocus,
  actions,
  onEditPin,
  place,
  handle,
  onDelete,
}: {
  selected?: boolean;
  onFocus?: () => void;
  actions?: ReactNode;
  place: Place;
  handle: ReactNode;
  onEditPin: () => void;
  onDelete: () => void;
}) {
  const category = discoveryCategories.find(
    (item) => item.value === place.category
  );
  return (
    <View
      style={[styles.placeCard, selected && { backgroundColor: colors.subtle }]}
    >
      {handle}
      <View style={styles.placeCopy}>
        <Pressable
          disabled={
            !onFocus || !!place.locationUnavailable || !!place.googlePlaceId
          }
          accessibilityRole="button"
          accessibilityLabel={place.name + ' 지도에서 보기'}
          accessibilityState={{ selected: !!selected }}
          hitSlop={0}
          style={{ minHeight: 44, justifyContent: 'center' }}
          onPress={onFocus}
        >
          <Text style={styles.placeCategory}>
            {category?.label ?? '장소'} ·{' '}
            {place.priority === 'HIGH'
              ? '꼭 가기'
              : place.priority === 'LOW'
                ? '시간이 되면'
                : '가고 싶어요'}
          </Text>
          <Text style={styles.placeName}>
            {place.name}{' '}
            {onFocus && !place.locationUnavailable && !place.googlePlaceId && (
              <Ionicons
                name={selected ? 'location' : 'location-outline'}
                color={selected ? colors.ink : colors.muted}
                size={16}
              />
            )}
          </Text>
        </Pressable>
        {place.googlePlaceId && (
          <Text style={{ color: '#5E5E5E', fontSize: 12, fontWeight: '400' }}>
            Google Maps
          </Text>
        )}
        {place.attributions?.map((attribution, i) => (
          <Text key={i} style={styles.placeAddress}>
            {attribution.provider}
          </Text>
        ))}
        <Text numberOfLines={1} style={styles.placeAddress}>
          {place.address || (place.isMapPin ? pinLabel(place) : '주소 미입력')}{' '}
          · {place.stayTimeMinutes}분
        </Text>
        {place.isMapPin && (
          <>
            {!!place.accessNote && (
              <Text style={styles.pinNote} numberOfLines={2}>
                {place.accessNote}
              </Text>
            )}
            <Pressable
              hitSlop={0}
              accessibilityRole="button"
              accessibilityLabel={place.name + ' 핀 보기 및 수정'}
              onPress={onEditPin}
              style={styles.turnToggle}
            >
              <Ionicons name="location-outline" color={colors.ink} size={17} />
              <Text style={styles.turnLabel}>핀 보기 · 수정</Text>
            </Pressable>
          </>
        )}
        {actions}
      </View>
      <Pressable
        onPress={() =>
          Alert.alert('장소 삭제', `${place.name}을(를) 삭제할까요?`, [
            { text: '취소', style: 'cancel' },
            { text: '삭제', style: 'destructive', onPress: onDelete },
          ])
        }
        hitSlop={8}
        style={styles.smallButton}
        accessibilityRole="button"
        accessibilityLabel={`${place.name} 삭제`}
      >
        <Ionicons name="close" size={20} color={colors.muted} />
      </Pressable>
    </View>
  );
}

function RouteResult({
  tripId,
  isDemo,
  provider,
  destination,
  places,
  recommendation,
  recommendationLabel,
  savedTitle,
  savedMessage,
  onEdit,
  onSaved,
  day,
  details,
  origin,
  startTime,
  canRecommend,
  busy,
  onRecommend,
  onSave,
}: {
  provider: MapProvider;
  destination: DestinationType;
  places: Place[];
  recommendation: RouteRecommendation | null;
  isDemo: boolean;
  tripId: number;
  recommendationLabel: string;
  savedTitle: string;
  savedMessage: string;
  onEdit: () => void;
  onSaved: () => void;
  day: number;
  details: ReturnType<typeof timedRoute> | null;
  origin: Place | undefined;
  startTime: string;
  canRecommend: boolean;
  busy: boolean;
  onRecommend: () => void;
  onSave: () => void;
}) {
  const [guiding, setGuiding] = useState<number | null>(null);
  const [openLeg, setOpenLeg] = useState<number | null>(null);
  const [marker, setMarker] = useState<number>();
  const scroll = useRef<ScrollView>(null);
  const rail = useRef(0);
  const rows = useRef(new Map<number, number>());
  useEffect(() => {
    setMarker(undefined);
    setOpenLeg(null);
  }, [recommendation]);
  const routeCoordinates = useMemo(() => {
    if (!recommendation) return [];
    return recommendation.recommendedPlaces.flatMap((recommendedPlace) => {
      const place = places.find((item) => item.id === recommendedPlace.placeId);
      return place ? [place] : [];
    });
  }, [places, recommendation]);

  if (!recommendation) {
    return (
      <ScrollView contentContainerStyle={styles.routeEmptyWrap}>
        <EmptyState
          icon="↝"
          title="아직 추천 동선이 없어요"
          text={
            canRecommend
              ? day + '일차에 갈 장소의 이동 시간을 계산해요.'
              : '방문 날짜를 정해 주세요. 한 곳이면 담은 장소에서 바로 길안내를 받을 수 있어요.'
          }
          action={canRecommend ? '동선 추천받기' : '담은 장소 보기'}
          onPress={canRecommend ? onRecommend : onEdit}
          disabled={busy}
        />
      </ScrollView>
    );
  }
  const first =
    details && origin ? recommendation.recommendedPlaces[1] : undefined;
  const firstSeconds = first
    ? (first.moveTimeFromPreviousSeconds ??
      first.moveTimeFromPreviousMinutes * 60)
    : 0;
  const totalSeconds =
    recommendation.totalMoveTimeSeconds ??
    recommendation.totalMoveTimeMinutes * 60;
  const approximate = !recommendation.transportType;
  const mode =
    !isDemo &&
    routeCoordinates.length === recommendation.recommendedPlaces.length
      ? (recommendation.transportType ?? 'MIXED')
      : undefined;
  return (
    <>
      {mode && guiding !== null && (
        <Guidance
          api={api}
          tripId={tripId}
          mode={mode}
          index={guiding}
          places={routeCoordinates}
          onClose={() => setGuiding(null)}
          onNext={() => setGuiding(guiding + 1)}
        />
      )}
      <ScrollView
        ref={scroll}
        contentContainerStyle={styles.routeResultContent}
        showsVerticalScrollIndicator={false}
      >
        <ExpandableMap
          provider={provider}
          destination={destination}
          points={routeCoordinates}
          selectedPlaceId={marker}
          onSelectPlace={(id) => {
            setMarker(id);
            const top = rows.current.get(id);
            if (top !== undefined)
              scroll.current?.scrollTo({
                y: rail.current + top - 16,
                animated: true,
              });
          }}
          paths={routePaths(recommendation)}
        />
        {recommendation.legs && (
          <Text
            accessibilityRole="link"
            style={styles.sourceLink}
            onPress={() => void Linking.openURL(attributionUrl)}
          >
            © OpenStreetMap 기여자
          </Text>
        )}
        <Text style={styles.mapHelpText}>
          {routeNote(recommendation, isDemo)}
        </Text>
        <Text style={styles.kicker}>
          {savedTitle
            ? '저장한 동선'
            : recommendationLabel === '담은 순서대로'
              ? recommendationLabel
              : recommendationLabel + ' 추천'}
        </Text>
        <Text style={styles.routeTitle}>
          {savedTitle || (details ? day + '일차 동선' : '예시 동선')}
        </Text>
        {!!savedMessage && (
          <Text style={styles.mapHelpText}>{savedMessage}</Text>
        )}
        <View style={styles.metrics}>
          <View style={styles.metric}>
            <Text style={styles.metricValue}>
              {approximate ? '약 ' : ''}
              {distance(recommendation.totalDistanceMeters)}
            </Text>
            <Text style={styles.metricLabel}>
              {details && origin ? '출발지 포함 거리' : '장소 간 거리'}
            </Text>
          </View>
          <View style={styles.metric}>
            <Text style={styles.metricValue}>
              {recommendation.totalMoveTimeSeconds == null
                ? '약 ' + recommendation.totalMoveTimeMinutes + '분'
                : duration(recommendation.totalMoveTimeSeconds)}
            </Text>
            <Text style={styles.metricLabel}>
              {approximate
                ? isDemo
                  ? '예시 이동'
                  : '대중교통 · 직선 추산'
                : '예상 이동'}
            </Text>
          </View>
        </View>
        {details && (
          <View style={{ gap: 6, paddingBottom: 18 }}>
            <Text style={textStyle.heading}>
              {arrival(startTime, startTime, false)} 출발 · 약{' '}
              {arrival(details.end, startTime, false)} 종료
            </Text>
            <Text style={textStyle.meta}>
              {origin
                ? origin.name + ' → 첫 방문지 ' + duration(firstSeconds) + ' · '
                : '첫 장소까지 이동은 제외돼요. '}
              장소 간 {duration(Math.max(0, totalSeconds - firstSeconds))}
            </Text>
            <Text style={textStyle.meta}>
              체류 {details.stay}분 · 예약 대기 {details.waiting}분
            </Text>
            {details.warnings.map((label, i) => (
              <Text key={i} style={[textStyle.label, { color: colors.danger }]}>
                {label}
              </Text>
            ))}
          </View>
        )}
        {mode && (
          <View style={{ marginBottom: 18 }}>
            <PrimaryButton
              label="길안내 · 이동 수단 선택"
              onPress={() => setGuiding(details && origin ? 1 : 0)}
              disabled={busy}
            />
            <Text style={styles.mapHelpText}>
              현재 위치 → {routeCoordinates[details && origin ? 1 : 0]?.name} ·
              구간마다 이동 수단을 바꿀 수 있어요.
            </Text>
          </View>
        )}
        <View
          style={styles.timeline}
          onLayout={(event) => {
            rail.current = event.nativeEvent.layout.y;
          }}
        >
          {recommendation.recommendedPlaces.map((place, index) => (
            <View
              key={place.placeId}
              style={styles.timelineRow}
              onLayout={(event) => {
                rows.current.set(place.placeId, event.nativeEvent.layout.y);
              }}
            >
              <View style={styles.timelineRail}>
                <View style={styles.timelineDot}>
                  <Text style={styles.timelineDotText}>{place.visitOrder}</Text>
                </View>
                {index < recommendation.recommendedPlaces.length - 1 && (
                  <View style={styles.timelineLine} />
                )}
              </View>
              <View style={styles.timelineCopy}>
                <Text style={styles.timelineTime}>
                  {visitTime(recommendation, place)}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  hitSlop={0}
                  accessibilityLabel={place.name + ' 동선 지도에서 보기'}
                  accessibilityState={{ selected: marker === place.placeId }}
                  style={{ minHeight: 44, justifyContent: 'center' }}
                  onPress={() => {
                    setMarker((current) =>
                      current === place.placeId ? undefined : place.placeId
                    );
                    scroll.current?.scrollTo({ y: 0, animated: true });
                  }}
                >
                  <Text style={styles.timelineName}>
                    {place.name}{' '}
                    <Ionicons
                      name={
                        marker === place.placeId
                          ? 'location'
                          : 'location-outline'
                      }
                      size={17}
                      color={colors.ink}
                    />
                  </Text>
                </Pressable>
                {routeCoordinates[index]?.isMapPin && (
                  <Text style={styles.pinNote}>
                    {pinDirections(routeCoordinates[index])}
                  </Text>
                )}
                {mode && index > 0 && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={place.name + '까지 안내'}
                    disabled={busy}
                    style={styles.turnToggle}
                    onPress={() => setGuiding(index)}
                  >
                    <Ionicons name="navigate" size={16} color={colors.ink} />
                    <Text style={styles.turnLabel}>이곳으로 안내</Text>
                  </Pressable>
                )}
                {recommendation.legs?.[index] && (
                  <View style={styles.turnDetails}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ expanded: openLeg === index }}
                      style={styles.turnToggle}
                      onPress={() =>
                        setOpenLeg(openLeg === index ? null : index)
                      }
                    >
                      <Ionicons
                        name="trail-sign-outline"
                        size={17}
                        color={colors.ink}
                      />
                      <Text style={styles.turnLabel}>
                        다음 장소까지 길 보기
                      </Text>
                      <Ionicons
                        name={openLeg === index ? 'chevron-up' : 'chevron-down'}
                        size={16}
                        color={colors.ink}
                      />
                    </Pressable>
                    {!!gapNote(recommendation.legs[index]) && (
                      <Text style={styles.timelineTime}>
                        {gapNote(recommendation.legs[index])} · 예상 이동에서
                        제외
                      </Text>
                    )}
                    {openLeg === index &&
                      recommendation.legs[index].steps.map((step, i) => (
                        <View style={styles.stepRow} key={i}>
                          <Text style={styles.stepText}>
                            {turnText(step.text)}
                          </Text>
                          {step.sign !== 4 && (
                            <Text style={styles.timelineTime}>
                              {distance(step.distanceMeters)} ·{' '}
                              {duration(step.durationSeconds)}
                            </Text>
                          )}
                        </View>
                      ))}
                  </View>
                )}
              </View>
            </View>
          ))}
        </View>
        <PrimaryButton
          label={
            savedTitle
              ? '저장 동선 목록으로'
              : busy
                ? '저장 중…'
                : '이 동선 저장하기'
          }
          onPress={savedTitle ? onSaved : onSave}
          disabled={busy}
        />
        <View style={styles.bottomSpace} />
      </ScrollView>
    </>
  );
}

function CreateTripModal({
  visible,
  onClose,
  onSubmit,
}: {
  visible: boolean;
  onClose: () => void;
  onSubmit: (input: CreateTripInput, requestId: string) => Promise<void>;
}) {
  const initialStart = useMemo(() => {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    return date;
  }, []);
  const initialEnd = useMemo(() => {
    const date = new Date();
    date.setDate(date.getDate() + 3);
    return date;
  }, []);
  const [title, setTitle] = useState('');
  const [region, setRegion] = useState('');
  const [startDate, setStartDate] = useState(initialStart);
  const [endDate, setEndDate] = useState(initialEnd);
  const [busy, setBusy] = useState(false);
  const request = useRef(createTripKey());

  useEffect(() => {
    if (visible) return;
    request.current = createTripKey();
    const nextStart = new Date();
    nextStart.setDate(nextStart.getDate() + 1);
    const nextEnd = new Date();
    nextEnd.setDate(nextEnd.getDate() + 3);
    setTitle('');
    setRegion('');
    setStartDate(nextStart);
    setEndDate(nextEnd);
    setBusy(false);
  }, [visible]);

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      busy={busy}
      title="어디로 떠나나요?"
      subtitle="국내 여행을 카카오맵으로 준비해 드려요."
    >
      <Input
        label="여행 이름"
        value={title}
        onChangeText={setTitle}
        placeholder="느리게 걷는 제주"
        returnKeyType="next"
      />
      <Input
        label="여행 지역"
        value={region}
        onChangeText={setRegion}
        placeholder="제주도"
        returnKeyType="done"
      />
      <DateField
        label="출발일"
        value={startDate}
        minimumDate={new Date()}
        onChange={(date) => {
          setStartDate(date);
          if (date > endDate) setEndDate(date);
        }}
      />
      <DateField
        label="돌아오는 날"
        value={endDate}
        minimumDate={startDate}
        onChange={setEndDate}
      />
      <PrimaryButton
        label={busy ? '만드는 중…' : '여행 만들기'}
        disabled={busy || !title.trim() || !region.trim()}
        onPress={async () => {
          if (busy) return;
          setBusy(true);
          const input: CreateTripInput = {
            title: title.trim(),
            region: region.trim(),
            startDate: toDateInput(startDate),
            endDate: toDateInput(endDate),
            destinationType: 'DOMESTIC',
            mapPreference: 'KAKAO',
          };
          try {
            await onSubmit(input, request.current(input));
          } finally {
            setBusy(false);
          }
        }}
      />
    </Sheet>
  );
}

function DateField({
  label,
  value,
  minimumDate,
  onChange,
}: {
  label: string;
  value: Date;
  minimumDate: Date;
  onChange: (date: Date) => void;
}) {
  return (
    <View style={styles.dateField}>
      <Text style={textStyle.label}>{label}</Text>
      <DateTimePicker
        locale="ko-KR"
        accessibilityLabel={label}
        value={value}
        mode="date"
        display={Platform.OS === 'ios' ? 'compact' : 'default'}
        minimumDate={minimumDate}
        accentColor={colors.ink}
        onChange={(_, date) => {
          if (date) onChange(date);
        }}
      />
    </View>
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
  const fields = useRef<ScrollView>(null);
  function close() {
    if (basket.saving || pin.saving) return;
    if (pin.discard) {
      Alert.alert(
        `${pin.discard}를 버릴까요?`,
        '저장하지 않은 변경 사항이 사라져요.',
        [
          { text: '계속 작성', style: 'cancel' },
          { text: '버리기', style: 'destructive', onPress: pin.back },
        ]
      );
      return;
    }
    if (pin.step) return pin.back();
    if (basket.review) return basket.browse();
    if (!basket.size) return onClose();
    Alert.alert('담은 장소를 비울까요?', basket.discardMessage, [
      { text: '계속 담기', style: 'cancel' },
      { text: '비우고 닫기', style: 'destructive', onPress: onClose },
    ]);
  }
  return (
    <Sheet
      visible
      onClose={close}
      busy={basket.saving || pin.saving}
      title={
        pin.step
          ? pin.title
          : basket.review
            ? '담은 장소 확인'
            : '어디에 가고 싶나요?'
      }
      subtitle={
        pin.step === 'map'
          ? '지도를 움직여 원하는 위치를 눌러 주세요.'
          : pin.step || basket.review
            ? trip.title
            : trip.region +
              ' · ' +
              (isDemo ? '미리보기 샘플' : mapProviderLabel[provider])
      }
      panel={pin.step}
      fields={fields}
      receipt={
        pin.step ? (
          <PinEditor pin={pin} places={trip.places} fields={fields} />
        ) : basket.review ? (
          <PlaceReceipt basket={basket} />
        ) : null
      }
      footer={
        pin.step ? <PinFooter pin={pin} /> : <PlaceBasketBar basket={basket} />
      }
    >
      <PinButton onPress={pin.begin} />
      {(start === true || (!pin.step && !basket.review)) && (
        <PlaceExplorer
          region={trip.region}
          provider={provider}
          isDemo={isDemo}
          api={api}
          picker={basket.picker}
        />
      )}
    </Sheet>
  );
}

function Sheet({
  fields,
  panel,
  receipt,
  footer,
  busy,
  visible,
  onClose,
  title,
  subtitle,
  children,
}: {
  fields?: React.RefObject<ScrollView | null>;
  busy: boolean;
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle: string;
  panel?: string | null;
  receipt?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={() => {
        if (!busy) onClose();
      }}
    >
      <SwipeBack inline enabled={visible && !busy} onBack={onClose}>
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable
            disabled={busy}
            style={styles.modalDismissArea}
            hitSlop={0}
            accessible={false}
            onPress={onClose}
          />
          <SafeAreaView style={styles.sheet} edges={['bottom']}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <View style={styles.flex}>
                <Text style={styles.sheetTitle}>{title}</Text>
                <Text style={styles.sheetSubtitle}>{subtitle}</Text>
              </View>
              <Pressable
                disabled={busy}
                style={styles.sheetClose}
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel={
                  panel
                    ? '이전으로'
                    : receipt
                      ? '장소 선택으로 돌아가기'
                      : '닫기'
                }
              >
                <Ionicons
                  name={receipt ? 'chevron-back' : 'close'}
                  size={20}
                  color={colors.muted}
                />
              </Pressable>
            </View>
            <ScrollView
              style={receipt ? { display: 'none' } : undefined}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.sheetContent}
            >
              {children}
            </ScrollView>
            {receipt && (
              <ScrollView
                key={panel ?? 'receipt'}
                ref={fields}
                keyboardDismissMode="on-drag"
                scrollEnabled={panel !== 'map'}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.sheetContent}
              >
                {receipt}
              </ScrollView>
            )}
            {footer}
          </SafeAreaView>
        </KeyboardAvoidingView>
      </SwipeBack>
    </Modal>
  );
}

function Input(
  props: React.ComponentProps<typeof TextInput> & { label: string }
) {
  const { label, style, ...inputProps } = props;
  return (
    <View style={styles.inputGroup}>
      <Text style={styles.inputLabel}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        style={[styles.input, style]}
        {...inputProps}
      />
    </View>
  );
}

function PrimaryButton({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <SpringButton
      style={[styles.primaryButton, disabled && styles.buttonDisabled]}
      onPress={() => {
        lightTap();
        onPress();
      }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
    >
      <Text style={styles.primaryButtonText}>{label}</Text>
      <Ionicons name="arrow-forward" size={18} color={colors.paper} />
    </SpringButton>
  );
}

function ChoiceChip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={[styles.choiceChip, active && styles.choiceChipActive]}
      onPress={() => {
        lightTap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
    >
      <Text
        style={[styles.choiceChipText, active && styles.choiceChipTextActive]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function EmptyState({
  icon,
  title,
  text,
  action,
  onPress,
  disabled = false,
}: {
  icon: string;
  title: string;
  text: string;
  action: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Text style={styles.emptyIconText}>{icon}</Text>
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyText}>{text}</Text>
      <Pressable
        style={[styles.emptyButton, disabled && styles.buttonDisabled]}
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityState={{ disabled }}
      >
        <Text style={styles.emptyButtonText}>{action}</Text>
      </Pressable>
    </View>
  );
}

function Notice({ text, onClose }: { text: string; onClose: () => void }) {
  return (
    <View style={styles.notice}>
      <Text style={styles.noticeText}>{text}</Text>
      <Pressable
        onPress={onClose}
        style={styles.smallButton}
        accessibilityRole="button"
        accessibilityLabel="안내 닫기"
      >
        <Text style={styles.noticeClose}>×</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  mapHelpText: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 19,
    marginVertical: 8,
  },
  flex: { flex: 1 },
  smallButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  screen: { flex: 1, backgroundColor: colors.paper },
  loadingScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.paper,
  },
  loadingIndicator: { marginTop: 26 },
  authScreen: { flex: 1, backgroundColor: colors.paper },
  authScroll: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  authIntro: { paddingHorizontal: 22, paddingTop: 17, gap: 62 },
  authTitle: { ...textStyle.title, fontSize: 27 },
  recoveryTitle: {
    fontSize: 26,
    fontWeight: '700',
    color: colors.ink,
    marginVertical: 16,
  },
  accountNotice: {
    backgroundColor: colors.selected,
    color: colors.ink,
    fontSize: 14,
    lineHeight: 21,
    padding: 14,
    borderRadius: 12,
    marginBottom: 16,
  },
  accountHint: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 16,
  },
  authBack: {
    minHeight: 48,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  authLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  authLink: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 17,
  },
  authLinkText: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  authSeparator: { height: 13, width: 1, backgroundColor: colors.line },
  authFormCard: { paddingHorizontal: 22, paddingTop: 26, paddingBottom: 32 },
  segmented: {
    flexDirection: 'row',
    borderBottomColor: colors.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 26,
    marginBottom: 30,
  },
  segment: {
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  segmentActive: { borderBottomColor: colors.ink },
  segmentText: { fontSize: 16, color: colors.muted, fontWeight: '500' },
  segmentTextActive: { fontWeight: '600', color: colors.ink },
  inputGroup: { marginBottom: 20 },
  inputLabel: { ...textStyle.label, marginBottom: 9 },
  input: field,
  errorText: {
    color: colors.danger,
    backgroundColor: colors.dangerSurface,
    borderRadius: 9,
    padding: 11,
    marginBottom: 15,
    fontSize: 12,
    lineHeight: 18,
  },
  primaryButton: {
    minHeight: 54,
    borderRadius: 12,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    backgroundColor: colors.ink,
  },
  primaryButtonText: {
    fontWeight: '600',
    fontSize: 16,
    color: colors.paper,
    flexShrink: 1,
  },
  buttonDisabled: { opacity: 0.44 },
  demoLink: { alignItems: 'center', paddingVertical: 18 },
  demoLinkText: textStyle.label,
  previewHint: { color: colors.muted, fontSize: 13, marginTop: 7 },
  manageTripsLabel: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  removeBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,.38)',
  },
  removeSheet: {
    maxHeight: '90%',
    backgroundColor: colors.paper,
    padding: 24,
    borderTopLeftRadius: 21,
    borderTopRightRadius: 21,
  },
  removeName: {
    marginTop: 20,
    fontSize: 18,
    fontWeight: '700',
    color: colors.ink,
  },
  removeMeta: { marginTop: 5, fontSize: 13, color: colors.muted },
  removeWarning: {
    marginTop: 18,
    fontSize: 15,
    lineHeight: 23,
    color: colors.ink,
  },
  removeError: {
    marginTop: 12,
    fontSize: 14,
    lineHeight: 20,
    color: colors.danger,
  },
  removeButtons: { marginTop: 22, gap: 10, flexDirection: 'row' },
  removeAction: {
    minHeight: 52,
    flex: 1,
    padding: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.subtle,
  },
  removeConfirm: { flex: 1.5, backgroundColor: colors.danger },
  kicker: { ...textStyle.meta, marginTop: 10 },
  sectionTitle: {
    color: colors.ink,
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.7,
  },
  bottomSpace: { height: 35 },
  notice: {
    minHeight: 42,
    marginBottom: 20,
    borderRadius: 11,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFF3DC',
  },
  noticeText: { color: '#785627', flex: 1, fontSize: 13, fontWeight: '700' },
  noticeClose: { color: '#785627', fontSize: 20 },
  empty: {
    minHeight: 238,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 30,
  },
  emptyIcon: {
    width: 55,
    height: 55,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.paper,
  },
  emptyIconText: { color: colors.ink, fontSize: 25, fontWeight: '700' },
  emptyTitle: {
    color: colors.ink,
    fontSize: 18,
    fontWeight: '700',
    marginTop: 16,
  },
  emptyText: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 7,
    marginBottom: 17,
  },
  emptyButton: {
    minHeight: 46,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.line,
  },
  emptyButtonText: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  busyOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,.54)',
    zIndex: 50,
  },
  tripHeader: {
    minHeight: 65,
    paddingHorizontal: 10,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  circleButton: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tripHeaderCopy: { alignItems: 'center', flex: 1, gap: 3 },
  tripHeaderRegion: { color: colors.muted, fontSize: 13 },
  tripHeaderTitle: { ...textStyle.heading, textAlign: 'center' },
  tabs: {
    minHeight: 50,
    paddingHorizontal: 20,
    flexDirection: 'row',
    gap: 22,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  tab: {
    justifyContent: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: { borderBottomColor: colors.ink },
  tabText: { color: colors.muted, fontSize: 15, fontWeight: '500' },
  tabTextActive: { color: colors.ink, fontWeight: '600' },
  mapCredit: {
    alignSelf: 'center',
    marginLeft: 'auto',
    color: colors.muted,
    fontSize: 12,
    flexShrink: 1,
  },
  archiveHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  archiveBadge: { color: colors.text, fontWeight: '700', fontSize: 14 },
  archiveContent: { padding: 20, paddingBottom: 48, gap: 12 },
  archiveTitle: {
    color: colors.ink,
    fontSize: 25,
    fontWeight: '700',
    marginBottom: 6,
  },
  archiveNotice: {
    flexDirection: 'row',
    gap: 11,
    backgroundColor: colors.subtle,
    borderRadius: 12,
    padding: 17,
  },
  archiveStrong: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 23,
  },
  archiveBody: { color: colors.text, fontSize: 14, lineHeight: 22 },
  archiveSubhead: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.ink,
    marginTop: 16,
    marginBottom: 2,
  },
  archiveLocation: {
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
    backgroundColor: colors.paper,
    borderRadius: 16,
    flexDirection: 'row',
    gap: 13,
  },
  archiveIndex: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.ink,
    backgroundColor: colors.paper,
    textAlign: 'center',
    lineHeight: 32,
    minWidth: 32,
    height: 32,
    borderRadius: 16,
    overflow: 'hidden',
  },
  placeCard: {
    minHeight: 94,
    paddingVertical: 15,
    backgroundColor: colors.paper,
    borderBottomColor: colors.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  placeCopy: { flex: 1, gap: 4 },
  placeCategory: { color: colors.muted, fontSize: 12 },
  placeName: { ...textStyle.heading, fontSize: 17 },
  pinNote: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.ink,
    marginTop: 7,
  },
  placeAddress: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  routeBuilder: { paddingVertical: 28, paddingHorizontal: 4 },
  routeBuilderTitle: textStyle.title,
  routeBuilderDescription: {
    ...textStyle.meta,
    marginTop: 9,
    marginBottom: 24,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    paddingBottom: 20,
  },
  choiceChip: {
    minHeight: 44,
    minWidth: 44,
    borderRadius: 10,
    paddingHorizontal: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.subtle,
  },
  choiceChipActive: { backgroundColor: colors.ink },
  choiceChipText: { ...textStyle.label },
  choiceChipTextActive: { color: colors.paper },
  routeEmptyWrap: { flexGrow: 1, padding: 18, justifyContent: 'center' },
  routeResultContent: { paddingHorizontal: 20, paddingVertical: 16 },
  routeTitle: { ...textStyle.title, marginTop: 5, marginBottom: 18 },
  metrics: {
    flexDirection: 'row',
    gap: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    paddingVertical: 18,
  },
  metric: { flex: 1, gap: 5 },
  metricValue: { ...textStyle.heading, fontVariant: ['tabular-nums'] },
  metricLabel: textStyle.meta,
  timeline: { paddingVertical: 4, marginBottom: 20 },
  timelineRow: { minHeight: 69, flexDirection: 'row' },
  timelineRail: { width: 36, alignItems: 'center' },
  timelineDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  timelineDotText: { color: colors.paper, fontSize: 13, fontWeight: '600' },
  timelineLine: { width: 1, flex: 1, backgroundColor: colors.line },
  timelineCopy: { flex: 1, paddingLeft: 8, paddingTop: 1 },
  timelineTime: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 19,
    fontVariant: ['tabular-nums'],
  },
  sourceLink: {
    color: colors.ink,
    fontSize: 12,
    alignSelf: 'flex-end',
    textDecorationLine: 'underline',
    paddingVertical: 8,
  },
  turnDetails: { marginBottom: 18 },
  turnLabel: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  turnToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
  },
  stepText: {
    fontSize: 15,
    lineHeight: 21,
    color: colors.ink,
    fontWeight: '600',
  },
  stepRow: {
    backgroundColor: colors.paper,
    padding: 12,
    borderRadius: 12,
    marginTop: 5,
    gap: 4,
  },
  timelineName: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '600',
    marginTop: 4,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,.38)',
  },
  modalDismissArea: { flex: 1 },
  sheet: {
    maxHeight: '88%',
    backgroundColor: colors.paper,
    borderTopLeftRadius: 21,
    borderTopRightRadius: 21,
    paddingTop: 10,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.line,
    alignSelf: 'center',
    marginBottom: 15,
  },
  sheetHeader: {
    paddingHorizontal: 22,
    paddingBottom: 19,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  sheetTitle: textStyle.title,
  sheetSubtitle: { ...textStyle.meta, marginTop: 6 },
  sheetClose: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetContent: { paddingHorizontal: 22, paddingBottom: 28 },
  dateField: {
    minHeight: 62,
    marginBottom: 12,
    paddingHorizontal: 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
});

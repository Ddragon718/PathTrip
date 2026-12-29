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
  type PlaceCategory,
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
  loadHomeTrips,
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
import { savePlaceOrder, previewOrder } from '../shared/placeOrder';
import { previewCreators } from '../shared/creator';
import { TravelNav } from './components/travel-nav';
import { CreatorScreen } from './components/creator-screen';
import { period, previewTrips, tripLength } from '../shared/home-feed';
import { useHomeFeed } from '../shared/use-home-feed';
import { usePlaceBasket } from '../shared/usePlaceBasket';
import { PlaceReceipt, PlaceBasketBar } from './components/PlaceBasket';
import { PinButton, PinEditor, PinFooter } from './components/pin-editor';
import { pinLabel, pinDirections, type PinStart } from '../shared/mapPin';
import { useMapPin } from '../shared/useMapPin';
import { PlaceExplorer } from './components/PlaceExplorer';
import { AppPressable as Pressable } from './components/AppPressable';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import * as SecureStore from './lib/token-store';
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

const palette = {
  forest: '#173E35',
  forestSoft: '#28584C',
  ink: '#17302A',
  cream: '#F5F1E8',
  paper: '#FFFDF9',
  orange: '#ED734B',
  orangeSoft: '#FBE3D9',
  lime: '#D7EA8A',
  muted: '#718078',
  line: '#DFDED7',
  white: '#FFFFFF',
  danger: '#B34B31',
};

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://localhost:3113';
const TOKEN_KEY = 'pathtrip-access-token';

const api = createPathTripClient({
  baseUrl: API_BASE_URL,
  sessionStore: {
    client: 'mobile',
    read: () => SecureStore.getItemAsync(TOKEN_KEY),
    write: (value) => SecureStore.setItemAsync(TOKEN_KEY, value),
    clear: () => SecureStore.deleteItemAsync(TOKEN_KEY),
  },
});

const categories: Array<{ value: PlaceCategory; label: string; icon: string }> =
  [
    { value: 'TOURIST_SPOT', label: '관광', icon: '◒' },
    { value: 'RESTAURANT', label: '맛집', icon: '◇' },
    { value: 'CAFE', label: '카페', icon: '○' },
    { value: 'PHOTO_SPOT', label: '사진', icon: '✦' },
    { value: 'HOTEL', label: '숙소', icon: '⌂' },
    { value: 'ETC', label: '기타', icon: '·' },
  ];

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

function AppContent({ preview = false }: { preview?: boolean }) {
  const [screen, setScreen] = useState<Screen>(preview ? 'home' : 'auth');
  const [user, setUser] = useState<User | null>(
    preview ? { id: 0, email: 'preview@pathtrip.kr', nickname: '여행자' } : null
  );
  const [trips, setTrips] = useState<Trip[]>(() =>
    preview ? previewTrips() : []
  );
  const [selectedTrip, setSelectedTrip] = useState<TripDetail | null>(null);
  const [isDemo, setIsDemo] = useState(preview);
  const [loading, setLoading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const [explore, setExplore] = useState(false);
  const creatorApi = useMemo(
    () => (isDemo && user ? previewCreators(user, trips, demoPlaces) : api),
    [isDemo, user, trips]
  );
  const opening = useRef(false);
  const loadTrips = useCallback(async () => {
    setTrips(await loadHomeTrips(api));
  }, []);

  const resetAccount = useCallback(() => {
    setShowCreate(false);
    setUser(null);
    setTrips([]);
    setSelectedTrip(null);
    setIsDemo(false);
    setLoading(false);
    setMessage(null);
    setScreen('auth');
  }, []);
  const enter = useCallback((profile: User, items: Trip[]) => {
    setUser(profile);
    setTrips(items);
    setScreen('home');
  }, []);
  const session = useAppSession(api, preview, enter, resetAccount);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') session.resume();
    });
    return () => subscription.remove();
  }, [session.resume]);

  const showDemo = () => {
    successTap();
    setIsDemo(true);
    setUser({ id: 0, email: 'preview@pathtrip.kr', nickname: '여행자' });
    setTrips(previewTrips());
    setScreen('home');
    setMessage('미리보기 모드 · 데이터는 저장되지 않아요');
  };

  const openTrip = async (trip: Trip) => {
    if (opening.current) return;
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
      setSelectedTrip(detail);
      setScreen('trip');
    } catch (error) {
      if (canRetryRead(error)) {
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
  if (session.phase === 'retry')
    return (
      <SafeAreaView style={styles.loadingScreen}>
        <Brand />
        <View style={{ padding: 24, width: '100%' }}>
          <EmptyState
            icon="↻"
            title={restoreTitle}
            text={restoreHint}
            action="다시 시도"
            onPress={session.check}
          />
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

  const detail =
    screen === 'creator' && user ? (
      <CreatorScreen
        explore={explore}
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
        isDemo={isDemo}
        onBack={() => setScreen('home')}
        onChange={(nextTrip) => {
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
    ) : null;

  const home = (
    <HomeScreen
      user={user}
      trips={trips}
      isDemo={isDemo}
      loading={loading}
      message={message}
      onDismissMessage={() => setMessage(null)}
      onOpenTrip={openTrip}
      onRemoved={(id, notice) => {
        setTrips((current) => current.filter((trip) => trip.id !== id));
        setSelectedTrip((trip) => (trip?.id === id ? null : trip));
        setMessage(notice);
        successTap();
      }}
      onCreator={(discover = false) => {
        setExplore(discover);
        setScreen('creator');
      }}
      onCreate={() => setShowCreate(true)}
    />
  );

  const create = (
    <CreateTripModal
      visible={showCreate}
      onClose={() => setShowCreate(false)}
      onSubmit={async (input) => {
        setLoading(true);
        try {
          if (isDemo) {
            setTrips((current) => [
              { id: Date.now(), ...input, placeCount: 0 },
              ...current,
            ]);
          } else {
            await api.createTrip(input);
            await loadTrips();
          }
          successTap();
          setShowCreate(false);
          setScreen('home');
        } catch (error) {
          Alert.alert('여행을 만들지 못했어요', apiErrorText(error));
        } finally {
          setLoading(false);
        }
      }}
    />
  );

  if (Platform.OS !== 'ios')
    return (
      <>
        {detail ?? home}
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
        <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
          {detail}
        </View>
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
      <ActivityIndicator
        color={palette.orange}
        style={styles.loadingIndicator}
      />
    </SafeAreaView>
  );
}

function Brand({ light = false }: { light?: boolean }) {
  return (
    <View style={styles.brandRow}>
      <View style={[styles.brandMark, light && styles.brandMarkLight]}>
        <Text
          style={[styles.brandMarkText, light && styles.brandMarkTextLight]}
        >
          ↝
        </Text>
      </View>
      <Text style={[styles.brandText, light && styles.textWhite]}>
        PathTrip
      </Text>
    </View>
  );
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
      <StatusBar barStyle="light-content" />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.authScroll}
          keyboardShouldPersistTaps="handled"
        >
          {form.account && (
            <View style={styles.authHero}>
              <Brand light />
              <View style={styles.authSun} />
              <View style={styles.authPath}>
                <View style={styles.authPathDot} />
                <View style={[styles.authPathDot, styles.authPathDotTwo]} />
                <View style={[styles.authPathDot, styles.authPathDotThree]} />
              </View>
              <View style={styles.authHeadlineWrap}>
                <Text style={styles.kickerLight}>PLAN LESS · TRAVEL MORE</Text>
                <Text style={styles.authHeadline}>
                  헤매지 말고,{`\n`}여행하세요.
                </Text>
                <Text style={styles.authSubtitle}>
                  가고 싶은 곳을 담으면 가장 자연스러운 하루를 만들어 드려요.
                </Text>
              </View>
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
                  <Ionicons
                    name="chevron-back"
                    color={palette.forest}
                    size={20}
                  />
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
                disabled={busy}
                style={styles.demoLink}
                accessibilityRole="button"
              >
                <Text style={styles.demoLinkText}>먼저 미리 둘러보기 →</Text>
              </Pressable>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SwipeScreen>
  );
}

function HomeScreen({
  user,
  trips,
  isDemo,
  loading,
  message,
  onDismissMessage,
  onOpenTrip,
  onRemoved,
  onCreator,
  onCreate,
}: {
  user: User | null;
  trips: Trip[];
  isDemo: boolean;
  loading: boolean;
  message: string | null;
  onDismissMessage: () => void;
  onOpenTrip: (trip: Trip) => void;
  onRemoved: (id: number, message: string) => void;
  onCreator: (discover?: boolean) => void;
  onCreate: () => void;
}) {
  const list = useRef<ScrollView>(null);
  const manager = useTripManager(api, isDemo, (id, notice) => {
    list.current?.scrollTo({ y: 0, animated: false });
    onRemoved(id, notice);
  });
  const { today, featured, status, action, sections } = useHomeFeed(
    trips,
    manager.managing
  );
  function manage(enabled: boolean) {
    manager.setManaging(enabled);
    onDismissMessage();
    list.current?.scrollTo({ y: 0, animated: false });
  }
  return (
    <SafeAreaView style={styles.homeScreen}>
      <StatusBar barStyle="dark-content" />
      <Header user={user} isDemo={isDemo}>
        {trips.length > 0 && (
          <Pressable
            accessibilityRole="button"
            style={styles.manageTrips}
            disabled={loading}
            onPress={() => manage(!manager.managing)}
          >
            <Text style={styles.manageTripsLabel}>
              {manager.managing ? '완료' : '여행 관리'}
            </Text>
          </Pressable>
        )}
      </Header>
      <ScrollView
        ref={list}
        style={styles.screen}
        contentContainerStyle={styles.homeContent}
        showsVerticalScrollIndicator={false}
      >
        {message && <Notice text={message} onClose={onDismissMessage} />}
        {!manager.managing && (
          <Text accessibilityRole="header" style={styles.pageTitle}>
            {user?.nickname ?? '여행자'}님의 여행
          </Text>
        )}
        {featured && (
          <HeroTrip
            trip={featured}
            today={today}
            status={status}
            action={action}
            onPress={() => onOpenTrip(featured)}
          />
        )}
        {!trips.length && (
          <EmptyState
            icon="⌁"
            title="첫 여행을 만들어 보세요"
            text="날짜와 지역을 정하고 가고 싶은 장소를 담아보세요."
            action="여행 만들기"
            onPress={onCreate}
          />
        )}
        {sections.map((section) => (
          <View key={section.title}>
            <View
              style={[
                styles.sectionHeader,
                manager.managing && { marginTop: 0 },
              ]}
            >
              <Text accessibilityRole="header" style={styles.sectionTitle}>
                {section.title}
              </Text>
              <Text style={styles.sectionCount}>{section.trips.length}</Text>
            </View>
            {section.trips.map((trip) => (
              <TripListCard
                key={trip.id}
                trip={trip}
                today={today}
                onRemove={manager.managing ? () => manager.select(trip) : null}
                onPress={() => onOpenTrip(trip)}
              />
            ))}
          </View>
        ))}
        {!manager.managing && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="여행자들의 동선 둘러보기"
            style={styles.exploreTrips}
            disabled={loading}
            onPress={() => onCreator(true)}
          >
            <View style={styles.exploreIcon}>
              <Ionicons name="map-outline" size={22} color={palette.forest} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.exploreTitle}>여행자들의 동선 둘러보기</Text>
              <Text style={styles.exploreDetail}>
                다른 여행자는 어디를 다녀왔을까요?
              </Text>
            </View>
            <Ionicons name="arrow-forward" size={20} color={palette.forest} />
          </Pressable>
        )}
        <View style={styles.bottomSpace} />
      </ScrollView>
      <TravelNav
        current="home"
        onHome={() =>
          manager.managing
            ? manage(false)
            : list.current?.scrollTo({ y: 0, animated: true })
        }
        onCreate={() => {
          manager.setManaging(false);
          onCreate();
        }}
        onCreator={() => {
          manager.setManaging(false);
          onCreator();
        }}
        busy={loading}
      />
      {manager.candidate && (
        <DeleteTripSheet trip={manager.candidate} manager={manager} />
      )}
      {loading && (
        <View style={styles.busyOverlay}>
          <ActivityIndicator color={palette.orange} />
        </View>
      )}
    </SafeAreaView>
  );
}

function Header({
  user,
  isDemo,
  children,
}: {
  user: User | null;
  isDemo: boolean;
  children: ReactNode;
}) {
  return (
    <View style={styles.header}>
      <Brand />
      <View style={styles.headerRight}>
        {isDemo && <Text style={styles.previewBadge}>미리보기</Text>}
        {!isDemo && user?.role === 'ADMIN' && (
          <Text style={styles.previewBadge}>관리자</Text>
        )}
        {children}
      </View>
    </View>
  );
}

function HeroTrip({
  trip,
  today,
  status,
  action,
  onPress,
}: {
  trip: Trip;
  today: string;
  status: string;
  action: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${trip.title} 여행 계획 열기`}
      accessibilityHint={[
        status,
        trip.region,
        period(trip, today),
        trip.placeCount != null ? '담은 장소 ' + trip.placeCount + '곳' : null,
      ]
        .filter(Boolean)
        .join(', ')}
    >
      <LinearGradient
        colors={[palette.forest, '#24594C']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroTrip}
      >
        <View style={styles.heroBody}>
          <View style={styles.heroScenery} pointerEvents="none">
            <View style={styles.heroTripSun} />
            <View style={styles.heroTripLand} />
            <View style={styles.heroNearLand} />
            <View style={styles.heroTripPath}>
              {[0, 1, 2].map((i) => (
                <View key={i} style={styles.routeDot} />
              ))}
            </View>
          </View>
          <View style={styles.heroCopy}>
            <Text style={styles.heroTripStatus}>● {status}</Text>
            <Text numberOfLines={2} style={styles.heroTripTitle}>
              {trip.title}
            </Text>
            <Text numberOfLines={2} style={styles.heroTripMeta}>
              {trip.region} · {tripLength(trip)}
            </Text>
            <Text style={styles.heroTripMeta}>{period(trip, today)}</Text>
          </View>
        </View>
        <View style={styles.heroFooter}>
          <View style={styles.heroAction}>
            <Ionicons name="location-outline" size={17} color={palette.lime} />
            <Text style={styles.heroTripCount}>
              {trip.placeCount == null
                ? trip.region
                : '담은 장소 ' + trip.placeCount + '곳'}
            </Text>
          </View>
          <View style={styles.heroAction}>
            <Text style={styles.heroTripLink}>{action}</Text>
            <Ionicons name="arrow-forward" size={18} color={palette.lime} />
          </View>
        </View>
      </LinearGradient>
    </Pressable>
  );
}

function TripListCard({
  trip,
  today,
  onPress,
  onRemove,
}: {
  trip: Trip;
  today: string;
  onPress: () => void;
  onRemove: (() => void) | null;
}) {
  const colors = ['#E9C5A5', '#BAD7DC', '#EBC2B6', '#B8CDBC'];
  const contents = (
    <>
      <View
        style={[
          styles.tripThumb,
          { backgroundColor: colors[(trip.id - 1) % colors.length] },
        ]}
      >
        <View style={styles.tripThumbSun} />
        <View style={styles.tripThumbLand} />
      </View>
      <View style={styles.tripListCopy}>
        <Text numberOfLines={1} style={styles.tripNights}>
          {trip.region} · {tripLength(trip)}
        </Text>
        <Text numberOfLines={2} style={styles.tripListTitle}>
          {trip.title}
        </Text>
        <Text style={styles.tripListDate}>{period(trip, today)}</Text>
      </View>
    </>
  );
  if (onRemove)
    return (
      <View style={styles.tripListCard}>
        {contents}
        <Pressable
          accessibilityRole="button"
          hitSlop={0}
          style={styles.deleteTrip}
          accessibilityLabel={`${trip.title} 여행 삭제`}
          onPress={onRemove}
        >
          <Ionicons name="trash-outline" size={18} color={palette.danger} />
          <Text style={styles.deleteTripLabel}>삭제</Text>
        </Pressable>
      </View>
    );
  return (
    <Pressable
      style={styles.tripListCard}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${trip.title}, ${trip.region} 여행 열기`}
    >
      {contents}
      <Text style={styles.chevron}>›</Text>
    </Pressable>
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
      <View style={styles.removeBackdrop}>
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
            <Text style={styles.removeWarning}>{deletionWarning}</Text>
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
      </View>
    </Modal>
  );
}

function TripScreen({
  trip,
  isDemo,
  onBack,
  onChange,
}: {
  trip: TripDetail;
  isDemo: boolean;
  onBack: () => void;
  onChange: (trip: TripDetail) => void;
}) {
  const [tab, setTab] = useState<'places' | 'route'>('places');
  const [showPlace, setShowPlace] = useState<boolean | PinStart>(false);
  const [recommendation, setRecommendation] =
    useState<RouteRecommendation | null>(
      isDemo && trip.id === 1 ? previewOrder(trip.places) : null
    );
  const [transport, setTransport] = useState<TransportType>('CAR');
  const [optimization, setOptimization] = useState<OptimizationType>(
    trip.hasCustomOrder ? 'MANUAL' : 'TIME'
  );
  const [busy, setBusy] = useState(false);
  const provider: MapProvider = 'KAKAO';
  if (trip.destinationType === 'INTERNATIONAL')
    return (
      <SwipeScreen
        onBack={onBack}
        style={{ flex: 1, backgroundColor: palette.cream }}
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
            <Ionicons name="bookmark" size={21} color={palette.forest} />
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
    if (trip.places.length < 2) {
      Alert.alert(
        '장소가 더 필요해요',
        '동선 추천을 위해 최소 두 곳을 담아주세요.'
      );
      return;
    }
    setBusy(true);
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
          trip.title + (optimization === 'MANUAL' ? ' 내 동선' : ' 추천 동선'),
        optimizationType: optimization,
        ...routePayload(recommendation),
      });
      successTap();
      Alert.alert('저장했어요', '추천 동선을 여행에 저장했습니다.');
    } catch (error) {
      Alert.alert('저장하지 못했어요', apiErrorText(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SwipeScreen
      enabled={!busy && !showPlace}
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
          <Ionicons name="chevron-back" size={22} color={palette.forest} />
        </Pressable>
        <View style={styles.tripHeaderCopy}>
          <Text style={styles.tripHeaderRegion}>
            {trip.region} · {tripLength(trip)}
          </Text>
          <Text style={styles.tripHeaderTitle}>{trip.title}</Text>
        </View>
        <Pressable
          style={styles.circleButton}
          onPress={() => setShowPlace(true)}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="장소 추가"
        >
          <Ionicons name="add" size={24} color={palette.forest} />
        </Pressable>
      </View>
      <View style={styles.mapSettingsButton}>
        <Ionicons name="map-outline" size={17} color={palette.forest} />
        <Text style={styles.mapSettingsText}>카카오맵 · 국내 여행</Text>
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
            추천 동선{recommendation ? '  ●' : ''}
          </Text>
        </Pressable>
      </View>

      {tab === 'places' ? (
        <PlaceScroll
          places={trip.places}
          busy={busy}
          onMove={async (from, to) => {
            if (busy) return;
            setBusy(true);
            setRecommendation(null);
            try {
              await savePlaceOrder(api, isDemo, trip, from, to, onChange);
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
              onStartPin={setShowPlace}
              provider={provider}
              destination={trip.destinationType ?? 'DOMESTIC'}
              points={trip.places}
            />
          }
          renderRow={(place, handle) => (
            <PlaceCard
              key={place.id}
              place={place}
              handle={handle}
              onEditPin={() => setShowPlace({ place })}
              onDelete={async () => {
                setBusy(true);
                try {
                  if (!isDemo) await api.deletePlace(place.id);
                  onChange({
                    ...trip,
                    places: trip.places.filter((item) => item.id !== place.id),
                  });
                  setRecommendation(null);
                } catch (error) {
                  Alert.alert('삭제하지 못했어요', apiErrorText(error));
                } finally {
                  setBusy(false);
                }
              }}
            />
          )}
        >
          {trip.places.length === 0 && (
            <EmptyState
              icon="⌖"
              title="가고 싶은 곳을 담아보세요"
              text="동선을 추천하려면 최소 두 곳이 필요해요."
              action="첫 장소 추가"
              onPress={() => setShowPlace(true)}
            />
          )}
          <View style={styles.routeBuilder}>
            <Text style={styles.routeBuilderSpark}>✦</Text>
            <Text style={styles.routeBuilderTitle}>
              {optimization === 'MANUAL'
                ? '이 순서로 이동할까요?'
                : '최적의 순서를 찾아볼까요?'}
            </Text>
            <Text style={styles.routeBuilderDescription}>
              {trip.places.length < 2
                ? `장소를 ${2 - trip.places.length}곳 더 추가해 주세요.`
                : optimization === 'MANUAL'
                  ? '방문 순서를 유지하고 구간별 거리와 시간을 계산해요.'
                  : `${trip.places.length}개 장소의 거리와 우선순위를 계산해요.`}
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
                      setRecommendation(null);
                    }
                  }}
                />
              ))}
            </View>
            <Text style={styles.inputLabel}>여행 스타일</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
            >
              {optimizations.map((item) => (
                <ChoiceChip
                  key={item.value}
                  label={item.label}
                  active={optimization === item.value}
                  onPress={() => {
                    if (!busy && item.value !== optimization) {
                      setOptimization(item.value);
                      setRecommendation(null);
                    }
                  }}
                />
              ))}
            </ScrollView>
            <PrimaryButton
              label={
                busy
                  ? '계산 중…'
                  : optimization === 'MANUAL'
                    ? '이 순서로 동선 보기'
                    : '동선 추천받기'
              }
              onPress={recommend}
              disabled={busy || trip.places.length < 2}
            />
          </View>
          <View style={styles.bottomSpace} />
        </PlaceScroll>
      ) : (
        <RouteResult
          tripId={trip.id}
          isDemo={isDemo}
          provider={provider}
          destination={trip.destinationType ?? 'DOMESTIC'}
          places={trip.places}
          recommendation={recommendation}
          recommendationLabel={recommendationLabel}
          canRecommend={trip.places.length >= 2}
          busy={busy}
          onRecommend={recommend}
          onSave={saveRoute}
        />
      )}
      {busy && (
        <View style={styles.busyOverlay}>
          <ActivityIndicator color={palette.orange} />
        </View>
      )}
      {showPlace && (
        <AddPlaceModal
          start={showPlace}
          trip={trip}
          provider={provider}
          isDemo={isDemo}
          onClose={() => setShowPlace(false)}
          onSaved={(next) => {
            onChange(next);
            successTap();
            setRecommendation(null);
            setShowPlace(false);
          }}
        />
      )}
    </SwipeScreen>
  );
}

function PlaceCard({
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
  const category = categories.find((item) => item.value === place.category);
  return (
    <View style={styles.placeCard}>
      {handle}
      <View style={styles.placeIcon}>
        <Text style={styles.placeIconText}>{category?.icon ?? '·'}</Text>
      </View>
      <View style={styles.placeCopy}>
        <Text style={styles.placeCategory}>
          {category?.label ?? '장소'} ·{' '}
          {place.priority === 'HIGH' ? '꼭 가기' : '가고 싶어요'}
        </Text>
        <Text style={styles.placeName}>{place.name}</Text>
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
              <Ionicons
                name="location-outline"
                color={palette.forest}
                size={17}
              />
              <Text style={styles.turnLabel}>핀 보기 · 수정</Text>
            </Pressable>
          </>
        )}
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
        <Ionicons name="close" size={20} color="#9AA39E" />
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
  canRecommend: boolean;
  busy: boolean;
  onRecommend: () => void;
  onSave: () => void;
}) {
  const [guiding, setGuiding] = useState<number | null>(null);
  const [openLeg, setOpenLeg] = useState<number | null>(null);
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
          text="담은 장소를 가장 자연스러운 순서로 정리해 드릴게요."
          action="동선 추천받기"
          onPress={onRecommend}
          disabled={!canRecommend || busy}
        />
      </ScrollView>
    );
  }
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
        contentContainerStyle={styles.routeResultContent}
        showsVerticalScrollIndicator={false}
      >
        <ExpandableMap
          provider={provider}
          destination={destination}
          points={routeCoordinates}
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
          ✦{' '}
          {recommendationLabel === '담은 순서대로'
            ? recommendationLabel
            : recommendationLabel + ' 추천'}
        </Text>
        <Text style={styles.routeTitle}>오늘의 동선</Text>
        <View style={styles.metrics}>
          <View style={styles.metric}>
            <Text style={styles.metricValue}>
              {distance(recommendation.totalDistanceMeters)}
            </Text>
            <Text style={styles.metricLabel}>총 이동 거리</Text>
          </View>
          <View style={styles.metric}>
            <Text style={styles.metricValue}>
              {recommendation.totalMoveTimeSeconds == null
                ? recommendation.totalMoveTimeMinutes + '분'
                : duration(recommendation.totalMoveTimeSeconds)}
            </Text>
            <Text style={styles.metricLabel}>예상 이동</Text>
          </View>
        </View>
        {mode && (
          <View style={{ marginBottom: 18 }}>
            <PrimaryButton
              label="길안내 · 이동 수단 선택"
              onPress={() => setGuiding(0)}
              disabled={busy}
            />
            <Text style={styles.mapHelpText}>
              현재 위치 → {routeCoordinates[0]?.name} · 구간마다 이동 수단을
              바꿀 수 있어요.
            </Text>
          </View>
        )}
        <View style={styles.timeline}>
          {recommendation.recommendedPlaces.map((place, index) => (
            <View key={place.placeId} style={styles.timelineRow}>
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
                <Text style={styles.timelineName}>{place.name}</Text>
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
                    <Ionicons
                      name="navigate"
                      size={16}
                      color={palette.forest}
                    />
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
                        color={palette.forest}
                      />
                      <Text style={styles.turnLabel}>
                        다음 장소까지 길 보기
                      </Text>
                      <Ionicons
                        name={openLeg === index ? 'chevron-up' : 'chevron-down'}
                        size={16}
                        color={palette.forest}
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
          label={busy ? '저장 중…' : '이 동선 저장하기'}
          onPress={onSave}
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
  onSubmit: (input: CreateTripInput) => Promise<void>;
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

  useEffect(() => {
    if (visible) return;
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
        placeholder="예: 느리게 걷는 제주"
        returnKeyType="next"
      />
      <Input
        label="여행 지역"
        value={region}
        onChangeText={setRegion}
        placeholder="예: 제주도"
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
          setBusy(true);
          await onSubmit({
            title: title.trim(),
            region: region.trim(),
            startDate: toDateInput(startDate),
            endDate: toDateInput(endDate),
            destinationType: 'DOMESTIC',
            mapPreference: 'KAKAO',
          });
          setBusy(false);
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
      <View>
        <Text style={styles.inputLabel}>{label}</Text>
        <Text style={styles.dateValue}>
          {new Intl.DateTimeFormat('ko-KR', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            weekday: 'short',
          }).format(value)}
        </Text>
      </View>
      <DateTimePicker
        accessibilityLabel={label}
        value={value}
        mode="date"
        display={Platform.OS === 'ios' ? 'compact' : 'default'}
        minimumDate={minimumDate}
        accentColor={palette.orange}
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
  function close() {
    if (basket.saving || pin.saving) return;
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
      receipt={
        pin.step ? (
          <PinEditor pin={pin} places={trip.places} />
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
                  color={palette.muted}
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
        placeholderTextColor="#818E86"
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
    <Pressable
      style={({ pressed }) => [
        styles.primaryButton,
        disabled && styles.buttonDisabled,
        pressed && !disabled && styles.buttonPressed,
      ]}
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
      <Ionicons name="arrow-forward" size={18} color={palette.white} />
    </Pressable>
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
  mapSettingsButton: {
    minHeight: 46,
    paddingHorizontal: 22,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: palette.paper,
  },
  mapSettingsText: {
    flex: 1,
    color: palette.forest,
    fontSize: 13,
    fontWeight: '700',
  },
  mapOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 15,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: palette.line,
    marginBottom: 10,
  },
  mapOptionActive: { backgroundColor: '#EEF5F1', borderColor: palette.forest },
  mapOptionTitle: { color: palette.ink, fontWeight: '800', fontSize: 15 },
  mapHelpText: {
    color: palette.muted,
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
  screen: { flex: 1, backgroundColor: palette.cream },
  loadingScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.cream,
  },
  loadingIndicator: { marginTop: 26 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  brandMark: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.forest,
  },
  brandMarkLight: { backgroundColor: palette.lime },
  brandMarkText: {
    color: palette.lime,
    fontSize: 19,
    fontWeight: '800',
    lineHeight: 21,
  },
  brandMarkTextLight: { color: palette.forest },
  brandText: {
    color: palette.forest,
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.8,
  },
  textWhite: { color: palette.white },
  authScreen: { flex: 1, backgroundColor: palette.forest },
  authScroll: { flexGrow: 1, backgroundColor: palette.paper },
  authHero: {
    height: 390,
    paddingHorizontal: 25,
    paddingTop: 18,
    paddingBottom: 32,
    backgroundColor: palette.forest,
    overflow: 'hidden',
  },
  authSun: {
    position: 'absolute',
    width: 210,
    height: 210,
    borderRadius: 105,
    backgroundColor: palette.orange,
    opacity: 0.78,
    right: -65,
    top: 55,
  },
  authPath: {
    position: 'absolute',
    height: 1,
    borderTopWidth: 2,
    borderStyle: 'dashed',
    borderColor: 'rgba(215,234,138,.4)',
    width: 330,
    right: -15,
    top: 210,
    transform: [{ rotate: '-24deg' }],
  },
  authPathDot: {
    position: 'absolute',
    width: 13,
    height: 13,
    borderRadius: 7,
    borderWidth: 3,
    borderColor: palette.lime,
    backgroundColor: palette.forest,
    left: 0,
    top: -8,
  },
  authPathDotTwo: { left: 155 },
  authPathDotThree: { left: 310 },
  authHeadlineWrap: { marginTop: 'auto', zIndex: 2 },
  kickerLight: {
    color: palette.lime,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.6,
  },
  authHeadline: {
    color: palette.white,
    fontSize: 43,
    lineHeight: 48,
    fontWeight: '800',
    letterSpacing: -2,
    marginTop: 10,
  },
  authSubtitle: {
    color: 'rgba(255,255,255,.62)',
    fontSize: 13,
    lineHeight: 21,
    width: 270,
    marginTop: 12,
  },
  recoveryTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: palette.ink,
    marginVertical: 16,
  },
  accountNotice: {
    backgroundColor: '#E6F0E9',
    color: palette.forest,
    fontSize: 14,
    lineHeight: 21,
    padding: 14,
    borderRadius: 12,
    marginBottom: 16,
  },
  accountHint: {
    color: palette.forestSoft,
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
  authLinkText: { color: palette.forest, fontSize: 14, fontWeight: '700' },
  authSeparator: { height: 13, width: 1, backgroundColor: palette.line },
  authFormCard: {
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 45,
    backgroundColor: palette.paper,
  },
  segmented: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 13,
    backgroundColor: palette.cream,
    marginBottom: 20,
  },
  segment: {
    flex: 1,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  segmentActive: {
    backgroundColor: palette.white,
    shadowColor: palette.forest,
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
  },
  segmentText: { color: palette.muted, fontSize: 13, fontWeight: '700' },
  segmentTextActive: { color: palette.forest },
  inputGroup: { marginBottom: 15 },
  inputLabel: {
    color: palette.ink,
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 7,
  },
  input: {
    height: 50,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 11,
    paddingHorizontal: 14,
    color: palette.ink,
    fontSize: 14,
    backgroundColor: palette.white,
  },
  errorText: {
    color: palette.danger,
    backgroundColor: '#FFF0EA',
    borderRadius: 9,
    padding: 11,
    marginBottom: 15,
    fontSize: 12,
    lineHeight: 18,
  },
  primaryButton: {
    minHeight: 54,
    borderRadius: 27,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: palette.orange,
    shadowColor: palette.orange,
    shadowOpacity: 0.22,
    shadowRadius: 13,
    shadowOffset: { width: 0, height: 7 },
  },
  primaryButtonText: { color: palette.white, fontSize: 14, fontWeight: '800' },
  primaryButtonArrow: { color: palette.white, fontSize: 18 },
  buttonDisabled: { opacity: 0.45 },
  buttonPressed: { transform: [{ scale: 0.985 }], opacity: 0.92 },
  demoLink: { alignItems: 'center', paddingVertical: 18 },
  demoLinkText: { color: palette.muted, fontSize: 12, fontWeight: '700' },
  header: {
    height: 66,
    backgroundColor: palette.paper,
    paddingHorizontal: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.line,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  manageTrips: {
    minHeight: 44,
    minWidth: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  manageTripsLabel: { color: palette.forest, fontSize: 15, fontWeight: '700' },
  deleteTrip: {
    minHeight: 46,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  deleteTripLabel: { fontSize: 14, fontWeight: '700', color: palette.danger },
  removeBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(10,32,26,0.45)',
  },
  removeSheet: {
    maxHeight: '90%',
    backgroundColor: palette.paper,
    padding: 24,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  removeName: {
    marginTop: 20,
    fontSize: 18,
    fontWeight: '800',
    color: palette.ink,
  },
  removeMeta: { marginTop: 5, fontSize: 13, color: '#546760' },
  removeWarning: {
    marginTop: 18,
    fontSize: 15,
    lineHeight: 23,
    color: palette.ink,
  },
  removeError: {
    marginTop: 12,
    fontSize: 14,
    lineHeight: 20,
    color: palette.danger,
  },
  removeButtons: { marginTop: 22, gap: 10, flexDirection: 'row' },
  removeAction: {
    minHeight: 52,
    flex: 1,
    padding: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: '#EAF0EB',
  },
  removeConfirm: { flex: 1.5, backgroundColor: palette.danger },
  previewBadge: {
    color: palette.orange,
    fontSize: 9,
    fontWeight: '800',
    backgroundColor: palette.orangeSoft,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 9,
  },
  homeScreen: { flex: 1, backgroundColor: palette.paper },
  homeContent: { paddingHorizontal: 18, paddingTop: 24 },
  kicker: {
    color: palette.orange,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.4,
  },
  pageTitle: {
    color: palette.ink,
    fontSize: 27,
    lineHeight: 35,
    letterSpacing: -1.2,
    fontWeight: '800',
    marginBottom: 17,
  },
  heroTrip: {
    borderRadius: 24,
    backgroundColor: palette.forest,
    overflow: 'hidden',
  },
  heroBody: {
    minHeight: 171,
    overflow: 'hidden',
  },
  heroCopy: { paddingVertical: 22, paddingLeft: 20, paddingRight: '36%' },
  heroScenery: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 138,
    height: 171,
    overflow: 'hidden',
  },
  heroTripSun: {
    position: 'absolute',
    right: 17,
    bottom: 56,
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: palette.orange,
  },
  heroTripLand: {
    position: 'absolute',
    right: -85,
    bottom: -39,
    width: 198,
    height: 126,
    borderRadius: 80,
    backgroundColor: '#90B4A3',
    transform: [{ rotate: '-17deg' }],
  },
  heroNearLand: {
    position: 'absolute',
    right: -48,
    bottom: -68,
    width: 176,
    height: 122,
    borderRadius: 64,
    backgroundColor: '#508578',
    transform: [{ rotate: '12deg' }],
  },
  heroTripPath: {
    position: 'absolute',
    right: 10,
    bottom: 43,
    width: 104,
    height: 2,
    backgroundColor: '#FFFDF9',
    transform: [{ rotate: '-24deg' }],
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  routeDot: {
    width: 10,
    height: 10,
    borderWidth: 2,
    borderColor: palette.paper,
    borderRadius: 5,
    backgroundColor: palette.orange,
  },
  heroTripStatus: { color: palette.lime, fontSize: 13, fontWeight: '800' },
  heroTripTitle: {
    color: palette.white,
    fontSize: 29,
    lineHeight: 36,
    fontWeight: '800',
    letterSpacing: -1.1,
    marginTop: 13,
    marginBottom: 4,
  },
  heroTripMeta: {
    color: '#EFF5EC',
    fontSize: 14,
    lineHeight: 20,
    marginTop: 3,
  },
  heroFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'space-between',
    minHeight: 56,
    paddingVertical: 12,
    paddingHorizontal: 20,
    backgroundColor: '#12382F',
  },
  heroAction: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  heroTripLink: { color: palette.lime, fontSize: 14, fontWeight: '800' },
  heroTripCount: { color: palette.paper, fontSize: 14, fontWeight: '600' },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 26,
    marginBottom: 12,
  },
  sectionTitle: {
    color: palette.ink,
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.7,
  },
  sectionCount: { color: '#597268', fontSize: 15, fontWeight: '700' },
  tripListCard: {
    minHeight: 96,
    marginBottom: 10,
    padding: 12,
    borderRadius: 18,
    backgroundColor: palette.paper,
    flexDirection: 'row',
    alignItems: 'center',
  },
  tripThumb: { width: 70, height: 72, borderRadius: 12, overflow: 'hidden' },
  tripThumbSun: {
    position: 'absolute',
    width: 32,
    height: 32,
    borderRadius: 16,
    right: 9,
    top: 10,
    backgroundColor: palette.orange,
  },
  tripThumbLand: {
    position: 'absolute',
    width: 100,
    height: 60,
    left: -6,
    bottom: -31,
    borderRadius: 50,
    backgroundColor: palette.forestSoft,
    transform: [{ rotate: '-13deg' }],
  },
  tripListCopy: { flex: 1, paddingHorizontal: 12 },
  tripNights: { color: '#49685E', fontSize: 12, fontWeight: '600' },
  tripListTitle: {
    color: palette.ink,
    fontSize: 17,
    fontWeight: '800',
    marginTop: 4,
  },
  tripListDate: { color: '#546760', fontSize: 12, marginTop: 5 },
  chevron: { color: palette.muted, fontSize: 25, paddingHorizontal: 4 },
  exploreTrips: {
    backgroundColor: '#E3EAE0',
    borderRadius: 18,
    marginTop: 18,
    minHeight: 82,
    padding: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  exploreIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.lime,
  },
  exploreTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: palette.forest,
    letterSpacing: -0.4,
  },
  exploreDetail: {
    fontSize: 12,
    lineHeight: 18,
    color: '#49685E',
    marginTop: 4,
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
    minHeight: 260,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 30,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#C8CDC8',
    borderRadius: 19,
  },
  emptyIcon: {
    width: 55,
    height: 55,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.paper,
  },
  emptyIconText: { color: palette.orange, fontSize: 25, fontWeight: '700' },
  emptyTitle: {
    color: palette.ink,
    fontSize: 18,
    fontWeight: '800',
    marginTop: 16,
  },
  emptyText: {
    color: palette.muted,
    fontSize: 11,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 7,
    marginBottom: 17,
  },
  emptyButton: {
    height: 40,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    backgroundColor: palette.white,
    borderWidth: 1,
    borderColor: palette.line,
  },
  emptyButtonText: { color: palette.forest, fontSize: 11, fontWeight: '800' },
  busyOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,253,249,.54)',
    zIndex: 50,
  },
  tripHeader: {
    minHeight: 90,
    paddingHorizontal: 18,
    paddingVertical: 13,
    backgroundColor: palette.paper,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  circleButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: palette.cream,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleButtonText: { color: palette.forest, fontSize: 25, lineHeight: 28 },
  tripHeaderCopy: { alignItems: 'center', flex: 1, paddingHorizontal: 8 },
  tripHeaderRegion: { color: palette.orange, fontSize: 9, fontWeight: '800' },
  tripHeaderTitle: {
    color: palette.ink,
    fontSize: 20,
    fontWeight: '800',
    marginTop: 3,
  },
  tabs: {
    height: 52,
    paddingHorizontal: 20,
    flexDirection: 'row',
    gap: 25,
    backgroundColor: palette.paper,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.line,
  },
  tab: {
    justifyContent: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: { borderBottomColor: palette.orange },
  tabText: { color: palette.muted, fontSize: 12, fontWeight: '700' },
  tabTextActive: { color: palette.ink },
  archiveHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  archiveBadge: { color: palette.forestSoft, fontWeight: '700', fontSize: 14 },
  archiveContent: { padding: 20, paddingBottom: 48, gap: 12 },
  archiveTitle: {
    color: palette.ink,
    fontSize: 25,
    fontWeight: '800',
    marginBottom: 6,
  },
  archiveNotice: {
    flexDirection: 'row',
    gap: 11,
    backgroundColor: '#E4ECD8',
    borderRadius: 18,
    padding: 17,
  },
  archiveStrong: {
    color: palette.ink,
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 23,
  },
  archiveBody: { color: '#395449', fontSize: 14, lineHeight: 22 },
  archiveSubhead: {
    fontSize: 17,
    fontWeight: '800',
    color: palette.ink,
    marginTop: 16,
    marginBottom: 2,
  },
  archiveLocation: {
    padding: 16,
    backgroundColor: palette.paper,
    borderRadius: 16,
    flexDirection: 'row',
    gap: 13,
  },
  archiveIndex: {
    fontSize: 14,
    fontWeight: '800',
    color: palette.forest,
    backgroundColor: palette.cream,
    textAlign: 'center',
    lineHeight: 32,
    minWidth: 32,
    height: 32,
    borderRadius: 16,
    overflow: 'hidden',
  },
  placeCard: {
    minHeight: 95,
    marginBottom: 9,
    paddingLeft: 11,
    paddingRight: 7,
    paddingVertical: 13,
    borderRadius: 16,
    backgroundColor: palette.paper,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  placeIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF3F0',
  },
  placeIconText: { color: palette.forestSoft, fontSize: 19, fontWeight: '700' },
  placeCopy: { flex: 1 },
  placeCategory: { color: palette.orange, fontSize: 8, fontWeight: '800' },
  placeName: {
    color: palette.ink,
    fontSize: 16,
    fontWeight: '800',
    marginTop: 3,
  },
  pinNote: {
    fontSize: 13,
    lineHeight: 19,
    color: palette.forest,
    marginTop: 7,
  },
  placeAddress: { color: palette.muted, fontSize: 9, marginTop: 5 },
  deleteText: { color: '#9AA39E', fontSize: 23, paddingHorizontal: 4 },
  routeBuilder: {
    marginTop: 18,
    padding: 22,
    borderRadius: 20,
    backgroundColor: palette.forest,
  },
  routeBuilderSpark: { color: palette.lime, fontSize: 26 },
  routeBuilderTitle: {
    color: palette.white,
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.8,
    marginTop: 11,
  },
  routeBuilderDescription: {
    color: 'rgba(255,255,255,.6)',
    fontSize: 10,
    lineHeight: 17,
    marginTop: 7,
    marginBottom: 20,
  },
  chipRow: { flexDirection: 'row', gap: 7, paddingBottom: 13 },
  choiceChip: {
    minHeight: 44,
    minWidth: 44,
    borderRadius: 22,
    paddingHorizontal: 13,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.paper,
  },
  choiceChipActive: {
    backgroundColor: palette.lime,
    borderColor: palette.lime,
  },
  choiceChipText: { color: palette.muted, fontSize: 10, fontWeight: '700' },
  choiceChipTextActive: { color: palette.forest, fontWeight: '900' },
  routeEmptyWrap: { flexGrow: 1, padding: 18, justifyContent: 'center' },
  routeResultContent: { padding: 17 },
  routeMap: {
    height: 260,
    overflow: 'hidden',
    borderRadius: 21,
    backgroundColor: '#E3E4D6',
    marginBottom: 26,
  },
  nativeMap: { ...StyleSheet.absoluteFill },
  mapMarker: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.forest,
    borderWidth: 3,
    borderColor: palette.paper,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 3 },
  },
  mapMarkerText: { color: palette.white, fontSize: 11, fontWeight: '900' },
  mapBadge: {
    position: 'absolute',
    left: 12,
    bottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: 'rgba(255,253,249,.94)',
  },
  mapBadgeText: { color: palette.forest, fontSize: 9, fontWeight: '800' },
  mapFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  mapFallbackText: { color: palette.muted, fontSize: 11 },
  routeTitle: {
    color: palette.ink,
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -1.1,
    marginTop: 5,
    marginBottom: 17,
  },
  metrics: { flexDirection: 'row', gap: 9, marginBottom: 23 },
  metric: {
    flex: 1,
    padding: 14,
    borderRadius: 13,
    backgroundColor: palette.paper,
  },
  metricValue: { color: palette.ink, fontSize: 18, fontWeight: '800' },
  metricLabel: { color: palette.muted, fontSize: 12, marginTop: 4 },
  timeline: { paddingVertical: 4, marginBottom: 20 },
  timelineRow: { minHeight: 69, flexDirection: 'row' },
  timelineRail: { width: 36, alignItems: 'center' },
  timelineDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: palette.forest,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  timelineDotText: { color: palette.white, fontSize: 9, fontWeight: '900' },
  timelineLine: {
    width: 1,
    flex: 1,
    borderLeftWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#ACB5B0',
  },
  timelineCopy: { flex: 1, paddingLeft: 8, paddingTop: 1 },
  timelineTime: {
    color: '#4C665F',
    fontSize: 13,
    lineHeight: 19,
    fontVariant: ['tabular-nums'],
  },
  sourceLink: {
    color: palette.forest,
    fontSize: 12,
    alignSelf: 'flex-end',
    textDecorationLine: 'underline',
    paddingVertical: 8,
  },
  turnDetails: { marginBottom: 18 },
  turnLabel: { color: palette.forest, fontSize: 14, fontWeight: '700' },
  turnToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
  },
  stepText: {
    fontSize: 15,
    lineHeight: 21,
    color: palette.ink,
    fontWeight: '600',
  },
  stepRow: {
    backgroundColor: palette.paper,
    padding: 12,
    borderRadius: 12,
    marginTop: 5,
    gap: 4,
  },
  timelineName: {
    color: palette.ink,
    fontSize: 15,
    fontWeight: '800',
    marginTop: 4,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(12,33,28,.54)',
  },
  modalDismissArea: { flex: 1 },
  sheet: {
    maxHeight: '88%',
    backgroundColor: palette.paper,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 10,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CDD1CE',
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
  sheetTitle: {
    color: palette.ink,
    fontSize: 25,
    fontWeight: '800',
    letterSpacing: -0.8,
  },
  sheetSubtitle: {
    color: palette.forestSoft,
    fontSize: 13,
    lineHeight: 16,
    marginTop: 6,
  },
  sheetClose: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: palette.cream,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetCloseText: { color: palette.muted, fontSize: 23, lineHeight: 25 },
  sheetContent: { paddingHorizontal: 22, paddingBottom: 28 },
  modalFieldRow: { flexDirection: 'row', gap: 10 },
  dateField: {
    minHeight: 72,
    marginBottom: 13,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 13,
    backgroundColor: palette.white,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  dateValue: { color: palette.ink, fontSize: 13, fontWeight: '700' },
  searchRow: { flexDirection: 'row', gap: 8, marginBottom: 9 },
  searchInputWrap: {
    flex: 1,
    height: 50,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 12,
    backgroundColor: palette.white,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    color: palette.ink,
    fontSize: 14,
    paddingVertical: 0,
  },
  searchButton: {
    width: 58,
    height: 50,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.forest,
  },
  searchButtonText: { color: palette.white, fontSize: 12, fontWeight: '800' },
  searchError: {
    color: palette.danger,
    fontSize: 10,
    lineHeight: 15,
    marginBottom: 10,
  },
  searchResults: {
    marginBottom: 14,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: palette.white,
  },
  searchResult: {
    minHeight: 62,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.line,
  },
  searchResultIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.orangeSoft,
  },
  searchResultCopy: { flex: 1 },
  searchResultName: { color: palette.ink, fontSize: 13, fontWeight: '800' },
  searchResultAddress: { color: palette.muted, fontSize: 9, marginTop: 4 },
  selectedPlace: {
    minHeight: 60,
    marginBottom: 16,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 13,
    backgroundColor: '#EEF5F1',
  },
  selectedPlaceName: { color: palette.ink, fontSize: 13, fontWeight: '800' },
  selectedPlaceAddress: { color: palette.muted, fontSize: 9, marginTop: 3 },
  coordinateNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 17,
  },
  coordinateNoteText: { color: palette.muted, fontSize: 10, flex: 1 },
});

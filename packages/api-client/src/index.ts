import { connectionFailure, loadView } from './connection.js';
export { canRetryRead } from './connection.js';
import { ApiError, createSession, type SessionStore } from './session.js';
export { ApiError, type SessionStore };

export type PlaceCategory =
  | 'RESTAURANT'
  | 'CAFE'
  | 'TOURIST_SPOT'
  | 'HOTEL'
  | 'PHOTO_SPOT'
  | 'ETC';

export type PlacePriority = 'HIGH' | 'MEDIUM' | 'LOW';
export type TransportType = 'CAR' | 'PUBLIC_TRANSIT' | 'BICYCLE' | 'WALK';
export type OptimizationType =
  | 'MANUAL'
  | 'DISTANCE'
  | 'TIME'
  | 'FOOD'
  | 'CAFE'
  | 'TOUR'
  | 'PHOTO';

export type Avatar =
  | 'plane'
  | 'camera'
  | 'island'
  | 'mountain'
  | 'compass'
  | 'tent';
export type HistoryKind = 'travel' | 'account';
export type HistoryItem = {
  id: number;
  createdAt: string;
  purgeAt?: string;
} & (
  | {
      action: 'TRIP' | 'PLACE' | 'ROUTE';
      tripId: number;
      title: string;
      tripTitle: string;
    }
  | {
      action:
        | 'LOGIN'
        | 'PROFILE_UPDATED'
        | 'PASSWORD_CHANGED'
        | 'PASSWORD_RESET';
    }
);

export interface User {
  id: number;
  email: string;
  nickname: string;
  avatar?: Avatar | null;
  profilePhoto?: string | null;
  role?: 'USER' | 'ADMIN';
}

export type CreatorIdentity = Pick<User, 'id' | 'nickname' | 'avatar'>;
export type ReportTarget = 'POST' | 'QUESTION' | 'ANSWER' | 'RECOMMENDATION';
export type ReportDecision = 'REMOVED' | 'DISMISSED';
export interface SocialReport {
  id: number;
  targetType: ReportTarget;
  targetId: number;
  reason: string;
  createdAt: string;
  resolvedAt: string | null;
  status: 'PENDING' | ReportDecision;
  content?: string | null;
}
export interface CreatorProfile extends CreatorIdentity {
  channelPrivate?: boolean;
  channelJoined?: boolean;
  bio: string;
  isFollowing: boolean;
  postCount: number;
  followerCount: number;
  followingCount: number;
}
export type PeopleKind = 'followers' | 'following';
export type CreatorFeed = 'all' | 'following' | number;
export interface PostText {
  title: string;
  description: string;
}
export interface CreatorPost extends PostText {
  id: number;
  author: CreatorIdentity;
  createdAt: string;
  region: string;
  stops: string[];
}
export interface PublishPost extends PostText {
  tripId: number;
  routeId?: number;
  region: string;
  stops: Array<{ placeId: number; name: string }>;
}

export interface Trip {
  id: number;
  title: string;
  region: string;
  placeCount?: number;
  startDate: string;
  endDate: string;
  destinationType?: DestinationType;
  mapPreference?: MapPreference;
}

export interface DeletedTrip extends Trip {
  deletedAt: string;
}

export type DestinationType = 'DOMESTIC' | 'INTERNATIONAL';
export type MapProvider = 'KAKAO' | 'GOOGLE';
export type MapPreference = 'AUTO' | MapProvider;
export const mapProviderLabel: Record<MapProvider, string> = {
  KAKAO: '카카오맵',
  GOOGLE: 'Google Maps',
};
export function resolveMapProvider(
  trip: Pick<Trip, 'destinationType' | 'mapPreference'>
): MapProvider {
  if (trip.mapPreference === 'KAKAO' || trip.mapPreference === 'GOOGLE')
    return trip.mapPreference;
  return trip.destinationType === 'INTERNATIONAL' ? 'GOOGLE' : 'KAKAO';
}

export interface DayPlan {
  day: number;
  startMinute: number;
  originId: number | null;
}
export type ScheduleChange =
  | ({ kind: 'departure' } & DayPlan)
  | { kind: 'assign'; day: number | null; placeIds: number[] }
  | {
      kind: 'visit';
      day: number | null;
      placeId: number;
      stayTimeMinutes: number;
      reservationMinute: number | null;
      priority: PlacePriority;
    };
export interface Place {
  visitDay?: number | null;
  reservationMinute?: number | null;
  id: number;
  isMapPin?: boolean;
  accessNote?: string | null;
  name: string;
  category: PlaceCategory;
  address: string | null;
  latitude: number;
  longitude: number;
  priority: PlacePriority;
  stayTimeMinutes: number;
  googlePlaceId?: string;
  locationUnavailable?: boolean;
  attributions?: Array<{ provider: string; providerUri?: string }>;
}

export interface TripDetail extends Trip {
  days?: DayPlan[];
  hasCustomOrder?: boolean;
  places: Place[];
}

export type TransitMode = 'BUS' | 'SUBWAY' | 'MIXED';
export interface TransitPlan {
  rides: Array<{
    mode: Exclude<TransitMode, 'MIXED'>;
    line: string;
    direction: string;
    from: GeoPoint & { name: string };
    to: GeoPoint & { name: string };
  }>;
  walks: (RoadLeg | null)[];
}
export type RoadMode = Exclude<TransportType, 'PUBLIC_TRANSIT'>;
export type GeoPoint = { latitude: number; longitude: number };
export type RoutePoint = [longitude: number, latitude: number];
export interface Direction {
  text: string;
  sign: number;
  index: number;
  distanceMeters: number;
  durationSeconds: number;
}
export interface RoadLeg {
  points: RoutePoint[];
  steps: Direction[];
  startGapMeters: number;
  endGapMeters: number;
  distanceMeters: number;
  durationSeconds: number;
}
interface RoadTiming {
  transportType?: RoadMode;
  totalMoveTimeSeconds?: number;
}
export interface RecommendedPlace {
  placeId: number;
  name: string;
  visitOrder: number;
  estimatedArrivalTime: string;
  moveTimeFromPreviousSeconds?: number;
  moveTimeFromPreviousMinutes: number;
  distanceFromPreviousMeters: number;
}

export interface RouteRecommendation extends RoadTiming {
  legs?: RoadLeg[];
  recommendedPlaces: RecommendedPlace[];
  totalMoveTimeMinutes: number;
  totalDistanceMeters: number;
}

export interface SavedRoute extends RoadTiming {
  createdAt?: string;
  id: number;
  name: string | null;
  optimizationType: OptimizationType;
  totalDistanceMeters: number;
  totalMoveTimeMinutes: number;
  places: RecommendedPlace[];
}

export interface MapSearchResult {
  name: string;
  address: string;
  latitude: number;
  longitude: number;
}

export interface DiscoveryInput {
  region: string;
  category: PlaceCategory;
  provider: MapProvider;
  sort?: 'REVIEWS' | 'RATING' | 'RELEVANCE';
  q?: string;
}
export interface DiscoveryPlace extends MapSearchResult {
  id: string;
  category: PlaceCategory;
  source: MapProvider | 'DEMO' | 'PIN';
  accessNote?: string;
  googlePlaceId?: string;
  rating: number | null;
  reviewCount: number | null;
  sourceUrl: string | null;
  attributions: Array<{ provider: string; providerUri?: string }>;
}
export interface DiscoveryResult {
  items: DiscoveryPlace[];
  sort: 'REVIEWS' | 'RATING' | 'RELEVANCE';
  note: string;
}

export interface VisitLocation {
  latitude: number;
  longitude: number;
  accuracy: number;
  capturedAt: string;
}
export interface VisitVerification {
  verifiedAt: string;
  expiresAt: string;
}
export interface CommunityRegion {
  id: string;
  label: string;
}
export interface NeighborhoodPost {
  id: number;
  body: string;
  createdAt: string;
  userId: number;
  author: string;
  mine: boolean;
  canDelete: boolean;
  local: boolean;
  visited: boolean;
  answerCount: number;
  region: CommunityRegion;
}
export interface NeighborhoodFeed {
  items: NeighborhoodPost[];
  hasMore: boolean;
}
export interface VisitorRecommendation {
  userId: number;
  mine: boolean;
  id: number;
  placeName: string;
  address: string | null;
  category: PlaceCategory;
  note: string;
  author: string;
  verifiedAt: string;
  createdAt: string;
  canDelete: boolean;
}
export interface VisitorRecommendationList {
  items: VisitorRecommendation[];
  page: number;
  totalPages: number;
  total: number;
  verification: { expiresAt: string } | null;
}
export interface CreateVisitorRecommendation {
  regionId: string;
  category: PlaceCategory;
  placeName: string;
  address?: string;
  note: string;
}

export interface CreateTripInput {
  title: string;
  region: string;
  startDate: string;
  endDate: string;
  destinationType?: DestinationType;
  mapPreference?: MapPreference;
}

export interface CreatePlaceInput {
  isMapPin?: true;
  accessNote?: string;
  googlePlaceId?: string;
  name: string;
  category: PlaceCategory;
  address?: string;
  latitude: number;
  longitude: number;
  priority?: PlacePriority;
  stayTimeMinutes?: number;
}

export function discoveryPlaceInput(place: DiscoveryPlace): CreatePlaceInput {
  const metadata = {
    category: place.category,
    priority: 'MEDIUM' as const,
    stayTimeMinutes: 60,
  };
  if (place.googlePlaceId)
    return {
      ...metadata,
      googlePlaceId: place.googlePlaceId,
      name: 'Google Maps 장소',
      latitude: 0,
      longitude: 0,
    };
  return {
    ...metadata,
    ...(place.source === 'PIN'
      ? {
          isMapPin: true as const,
          ...(place.accessNote ? { accessNote: place.accessNote } : {}),
        }
      : {}),
    name: place.name,
    ...(place.address ? { address: place.address } : {}),
    latitude: place.latitude,
    longitude: place.longitude,
  };
}

export interface RecommendRouteInput {
  placeIds?: number[];
  originId?: number;
  startTime: string;
  transportType: TransportType;
  optimizationType: OptimizationType;
}

interface SuccessResponse<T> {
  success: true;
  data: T;
}

interface ListResponse<T> {
  success: true;
  data: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

interface ErrorResponse {
  success: false;
  code?: string;
  message?: string;
  details?: { path: string; message: string }[];
}

export type RecoveryDelivery = { delivery: 'local' | 'email' };

export interface PathTripClientOptions {
  baseUrl: string;
  getAccessToken?: () => string | null | Promise<string | null>;
  sessionStore?: SessionStore;
}

const withoutTrailingSlash = (value: string) => value.replace(/\/+$/, '');

export const createPathTripClient = ({
  baseUrl,
  getAccessToken,
  sessionStore,
}: PathTripClientOptions) => {
  const send = async <T>(
    path: string,
    options: RequestInit,
    token: string | null
  ): Promise<SuccessResponse<T>> => {
    const response = await fetch(`${withoutTrailingSlash(baseUrl)}${path}`, {
      ...options,
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    }).catch((error: unknown) => {
      if (
        options.signal?.aborted ||
        (options.method && path !== '/api/v1/auth/refresh')
      )
        throw error;
      throw connectionFailure(baseUrl);
    });

    if (response.status === 204) return { success: true, data: undefined as T };

    const payload = (await response.json().catch(() => null)) as
      | SuccessResponse<T>
      | ErrorResponse
      | null;

    if (!response.ok || !payload || payload.success === false) {
      const error = payload && payload.success === false ? payload : null;
      const validation =
        (path.startsWith('/api/v1/auth/') ||
          path.startsWith('/api/v1/users/me')) &&
        Array.isArray(error?.details)
          ? error.details.find((issue) =>
              [
                'email',
                'password',
                'currentPassword',
                'nickname',
                'profilePhoto',
                'code',
              ].includes(issue?.path)
            )?.message
          : undefined;
      throw new ApiError(
        validation ??
          error?.message ??
          ([502, 503, 504].includes(response.status)
            ? '서버가 일시적으로 응답하지 않아요. 잠시 후 다시 시도해 주세요.'
            : '서버 요청을 처리하지 못했습니다.'),
        response.status,
        error?.code
      );
    }

    return payload;
  };

  async function auth<T>(name: string, body: unknown) {
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      name === 'logout' ? 5000 : 15000
    );
    try {
      const result = await send<T>(
        '/api/v1/auth/' + name,
        {
          method: 'POST',
          body: JSON.stringify(body),
          signal: controller.signal,
          credentials: sessionStore?.client === 'web' ? 'include' : 'omit',
          headers: sessionStore
            ? { 'X-PathTrip-Client': sessionStore.client }
            : {},
        },
        null
      );
      return result.data;
    } catch (error) {
      if (name === 'refresh' && controller.signal.aborted)
        throw connectionFailure(baseUrl, true);
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }
  const session = sessionStore
    ? createSession(sessionStore, {
        refresh: (input) => auth<{ accessToken: string }>('refresh', input),
        revoke: (input) => auth<void>('logout', input),
      })
    : null;

  const protectedRequest = async <T>(path: string, options: RequestInit) => {
    const recover =
      !options.method &&
      !options.signal &&
      (path.startsWith('/api/v1/creators/') ||
        /^\/api\/v1\/trips\/\d+$/.test(path));
    const execute = (token: string | null) =>
      recover
        ? loadView(baseUrl, (signal) =>
            send<T>(path, { ...options, signal }, token)
          )
        : send<T>(path, options, token);
    if (path.startsWith('/api/v1/auth/') || path === '/health')
      return execute(null);
    if (session) return session.run(execute);
    return execute((await getAccessToken?.()) ?? null);
  };
  const request = async <T>(path: string, options: RequestInit = {}) =>
    (await protectedRequest<T>(path, options)).data;

  const accountRequest = async <T>(path: string, options: RequestInit = {}) => {
    if (options.signal) return request<T>(path, options);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      return await request<T>(path, { ...options, signal: controller.signal });
    } catch (error) {
      if (controller.signal.aborted) throw connectionFailure(baseUrl, true);
      if (error instanceof TypeError) throw connectionFailure(baseUrl);
      throw error;
    } finally {
      clearTimeout(timer);
    }
  };

  const list = async <T>(path: string, signal?: AbortSignal) => {
    const result = (await protectedRequest<T[]>(
      path,
      signal ? { signal } : {}
    )) as ListResponse<T>;
    return { items: result.data, meta: result.meta };
  };
  const creators = '/api/v1/creators';
  return {
    deleteAccount: (currentPassword: string, signal?: AbortSignal) =>
      request<void>('/api/v1/users/me', {
        method: 'DELETE',
        body: JSON.stringify({ currentPassword }),
        ...(signal ? { signal } : {}),
      }),
    reports: (scope: 'mine' | 'pending' = 'mine', page = 1) =>
      list<SocialReport>(
        creators + '/reports?scope=' + scope + '&page=' + page
      ),
    resolveReport: (id: number, decision: ReportDecision) =>
      accountRequest<void>(creators + '/reports/' + id, {
        method: 'PATCH',
        body: JSON.stringify({ decision }),
      }),
    creatorPostLookup: (ids: number[]) =>
      list<CreatorPost>(creators + '/posts?limit=30&ids=' + ids.join(',')),
    updateChannelPrivacy: (channelPrivate: boolean) =>
      accountRequest<CreatorProfile>(creators + '/me/privacy', {
        method: 'PATCH',
        body: JSON.stringify({ channelPrivate }),
      }),
    blockedUsers: () => request<CreatorIdentity[]>(creators + '/me/blocks'),
    setBlocked: (id: number, enabled: boolean) =>
      accountRequest<void>(creators + '/' + id + '/block', {
        method: enabled ? 'PUT' : 'DELETE',
      }),
    reportContent: (
      targetType: ReportTarget,
      targetId: number,
      reason: string
    ) =>
      accountRequest<void>(creators + '/reports', {
        method: 'POST',
        body: JSON.stringify({ targetType, targetId, reason }),
      }),
    creatorProfile: (id: number) =>
      request<CreatorProfile>(creators + '/' + id),
    updateCreatorBio: (bio: string) =>
      request<CreatorProfile>(creators + '/me', {
        method: 'PATCH',
        body: JSON.stringify({ bio }),
      }),
    setFollowing: (id: number, enabled: boolean) =>
      request<{ isFollowing: boolean }>(creators + '/' + id + '/follow', {
        method: enabled ? 'PUT' : 'DELETE',
      }),
    creatorPeople: (id: number, kind: PeopleKind, page = 1) =>
      list<CreatorIdentity>(
        creators + '/' + id + '/people?kind=' + kind + '&page=' + page
      ),
    creatorPosts: (
      feed: CreatorFeed = 'all',
      page = 1,
      options?: { query: string; oldest: boolean }
    ) =>
      list<CreatorPost>(
        creators +
          '/posts?page=' +
          page +
          '&' +
          (typeof feed === 'number' ? 'authorId=' + feed : 'scope=' + feed) +
          (options?.query.trim()
            ? '&q=' + encodeURIComponent(options.query.trim())
            : '') +
          (options?.oldest ? '&order=asc' : '')
      ),
    publishPost: (input: PublishPost) =>
      request<{ id: number }>(creators + '/posts', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    editPost: (id: number, input: PostText) =>
      request<{ id: number }>(creators + '/posts/' + id, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    deletePost: (id: number) =>
      request<void>(creators + '/posts/' + id, { method: 'DELETE' }),
    restoreSession: async () =>
      session ? session.restore() : !!(await getAccessToken?.()),
    resumeSession: async () => session?.resume(),
    onSessionExpired: (fn: () => void) => session?.onExpired(fn) ?? (() => {}),
    logout: async () => session?.logout(),
    health: () => request<{ status: string; timestamp: string }>('/health'),
    signup: (input: { email: string; password: string; nickname: string }) =>
      accountRequest<User>('/api/v1/auth/signup', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    login: async (input: { email: string; password: string }) => {
      const sendLogin = () =>
        auth<{
          accessToken: string;
          user: User;
          sessionId?: string;
          refreshToken?: string;
        }>('login', input);
      const { accessToken, user } = session
        ? await session.login(sendLogin)
        : await sendLogin();
      return { accessToken, user };
    },
    findId: (input: { nickname: string; emailPrefix?: string }) =>
      accountRequest<RecoveryDelivery>('/api/v1/auth/recovery/id', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    requestPasswordReset: (email: string) =>
      accountRequest<RecoveryDelivery>('/api/v1/auth/recovery/password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      }),
    resetPassword: (input: { email: string; code: string; password: string }) =>
      accountRequest<{ changed: true }>('/api/v1/auth/recovery/reset', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    me: (signal?: AbortSignal) =>
      accountRequest<User>('/api/v1/users/me', signal ? { signal } : {}),
    updateProfile: (input: {
      nickname: string;
      avatar: Avatar | null;
      profilePhoto?: string | null;
    }) =>
      accountRequest<User>('/api/v1/users/me', {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    changePassword: (input: { currentPassword: string; password: string }) =>
      accountRequest<{ changed: true }>('/api/v1/users/me/password', {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    history: (kind: HistoryKind, page = 1, trash = false) =>
      accountRequest<{ items: HistoryItem[]; hasMore: boolean }>(
        `/api/v1/users/me/history?kind=${kind}&page=${page}${trash ? '&trash=true' : ''}`
      ),
    deleteHistory: (kind: HistoryKind, id: number) =>
      accountRequest<{ purgeAt: string }>(
        `/api/v1/users/me/history/${kind}/${id}`,
        {
          method: 'DELETE',
        }
      ),
    restoreHistory: (kind: HistoryKind, id: number) =>
      accountRequest<{ purgeAt: null }>(
        `/api/v1/users/me/history/${kind}/${id}/restore`,
        { method: 'POST' }
      ),
    listTrips: (page = 1, limit = 20, signal?: AbortSignal) =>
      list<Trip>('/api/v1/trips?page=' + page + '&limit=' + limit, signal),
    listDeletedTrips: (page = 1, limit = 20, signal?: AbortSignal) =>
      list<DeletedTrip>(
        `/api/v1/trips/trash?page=${page}&limit=${limit}`,
        signal
      ),
    restoreTrip: (tripId: number, signal?: AbortSignal) =>
      request<void>(`/api/v1/trips/${tripId}/restore`, {
        method: 'POST',
        ...(signal ? { signal } : {}),
      }),
    createTrip: (
      input: CreateTripInput,
      createRequestId?: string,
      signal?: AbortSignal
    ) =>
      request<{ tripId: number }>('/api/v1/trips', {
        method: 'POST',
        body: JSON.stringify({ ...input, createRequestId }),
        ...(signal ? { signal } : {}),
      }),
    getTrip: (tripId: number) => request<TripDetail>(`/api/v1/trips/${tripId}`),
    updateTrip: (tripId: number, input: Partial<CreateTripInput>) =>
      request<Trip>(`/api/v1/trips/${tripId}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    deleteTrip: (tripId: number, signal?: AbortSignal) =>
      request<void>(`/api/v1/trips/${tripId}`, {
        method: 'DELETE',
        ...(signal ? { signal } : {}),
      }),
    setSchedule: (tripId: number, input: ScheduleChange) =>
      request<void>(`/api/v1/trips/${tripId}/schedule`, {
        method: 'PUT',
        body: JSON.stringify(input),
      }),
    listPlaces: (tripId: number) =>
      request<Place[]>(`/api/v1/trips/${tripId}/places`),
    createPlace: (tripId: number, input: CreatePlaceInput) =>
      request<{ placeId: number }>(`/api/v1/trips/${tripId}/places`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    addPlaces: (tripId: number, places: CreatePlaceInput[]) =>
      request<{ addedCount: number; places: Place[] }>(
        `/api/v1/trips/${tripId}/places/batch`,
        {
          method: 'POST',
          body: JSON.stringify({ places }),
        }
      ),
    reorderPlaces: (
      tripId: number,
      previousPlaceIds: number[],
      placeIds: number[]
    ) =>
      request<{ placeIds: number[] }>(`/api/v1/trips/${tripId}/places/order`, {
        method: 'PUT',
        body: JSON.stringify({ previousPlaceIds, placeIds }),
      }),
    deletePlace: (placeId: number) =>
      request<void>(`/api/v1/places/${placeId}`, { method: 'DELETE' }),
    updatePin: (
      placeId: number,
      input: Partial<
        Pick<
          Place,
          | 'address'
          | 'category'
          | 'name'
          | 'accessNote'
          | 'latitude'
          | 'longitude'
        >
      >
    ) =>
      request<Place>(`/api/v1/places/${placeId}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    pinAddress: ({ latitude, longitude }: GeoPoint) =>
      request<{ address: string | null }>('/api/v1/maps/reverse', {
        method: 'POST',
        body: JSON.stringify({ latitude, longitude }),
      }),
    searchPlaces: (query: string, provider: MapProvider = 'KAKAO') =>
      request<MapSearchResult[]>(
        `/api/v1/maps/search?q=${encodeURIComponent(query)}&provider=${provider}`
      ),
    discoverPlaces: (input: DiscoveryInput) =>
      request<DiscoveryResult>(
        `/api/v1/discovery?${new URLSearchParams({ region: input.region, category: input.category, provider: input.provider, sort: input.sort ?? 'REVIEWS', q: input.q ?? '' })}`
      ),
    myNeighborhood: () =>
      accountRequest<CommunityRegion | null>('/api/v1/community/board/home'),
    setNeighborhood: (regionId: string | null) =>
      accountRequest<void>('/api/v1/community/board/home', {
        method: 'PUT',
        body: JSON.stringify({ regionId }),
      }),
    searchNeighborhood: (query: string) =>
      accountRequest<CommunityRegion>('/api/v1/community/board/search', {
        method: 'POST',
        body: JSON.stringify({ query }),
      }),
    questions: (regionId: string, page = 1) =>
      accountRequest<NeighborhoodFeed>(
        '/api/v1/community/board/questions?regionId=' +
          encodeURIComponent(regionId) +
          '&page=' +
          page
      ),
    myQuestions: (page = 1) =>
      accountRequest<NeighborhoodFeed>(
        '/api/v1/community/board/mine?page=' + page
      ),
    answers: (questionId: number, page = 1) =>
      accountRequest<NeighborhoodFeed>(
        '/api/v1/community/board/questions/' +
          questionId +
          '/answers?page=' +
          page
      ),
    askQuestion: (regionId: string, body: string) =>
      accountRequest<{ id: number }>('/api/v1/community/board/questions', {
        method: 'POST',
        body: JSON.stringify({ regionId, body }),
      }),
    answerQuestion: (questionId: number, body: string) =>
      accountRequest<{ id: number }>(
        '/api/v1/community/board/questions/' + questionId + '/answers',
        { method: 'POST', body: JSON.stringify({ body }) }
      ),
    deleteCommunityPost: (kind: 'QUESTION' | 'ANSWER', id: number) =>
      accountRequest<void>('/api/v1/community/board/posts/' + kind + '/' + id, {
        method: 'DELETE',
      }),
    resolveCommunityRegion: (query: string) =>
      request<CommunityRegion>(
        `/api/v1/community/regions?query=${encodeURIComponent(query)}`
      ),
    verifyRegionVisit: (regionId: string, location: VisitLocation) =>
      request<VisitVerification>('/api/v1/community/visits', {
        method: 'POST',
        body: JSON.stringify({ regionId, ...location }),
      }),
    listVisitorRecommendations: (
      regionId: string,
      category: PlaceCategory,
      page = 1
    ) =>
      request<VisitorRecommendationList>(
        `/api/v1/community/recommendations?${new URLSearchParams({ regionId, category, page: String(page) })}`
      ),
    createVisitorRecommendation: (input: CreateVisitorRecommendation) =>
      request<{ id: number }>('/api/v1/community/recommendations', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    deleteVisitorRecommendation: (id: number) =>
      request<void>(`/api/v1/community/recommendations/${id}`, {
        method: 'DELETE',
      }),
    navigate: (
      tripId: number,
      input: { placeId: number; transportType: RoadMode; origin: GeoPoint },
      signal?: AbortSignal
    ) =>
      request<RoadLeg>(`/api/v1/trips/${tripId}/routes/navigate`, {
        method: 'POST',
        body: JSON.stringify(input),
        ...(signal ? { signal } : {}),
      }),
    transit: (
      tripId: number,
      input: { placeId: number; transportType: TransitMode; origin: GeoPoint },
      signal?: AbortSignal
    ) =>
      request<TransitPlan>(`/api/v1/trips/${tripId}/routes/transit`, {
        method: 'POST',
        body: JSON.stringify(input),
        ...(signal ? { signal } : {}),
      }),
    recommendRoute: (tripId: number, input: RecommendRouteInput) =>
      request<RouteRecommendation>(`/api/v1/trips/${tripId}/routes/recommend`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    saveRoute: (
      tripId: number,
      input: RoadTiming & {
        name?: string;
        optimizationType: OptimizationType;
        totalDistanceMeters: number;
        totalMoveTimeMinutes: number;
        places: Omit<RecommendedPlace, 'name'>[];
      }
    ) =>
      request<{ routeId: number }>(`/api/v1/trips/${tripId}/routes`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    renameRoute: (tripId: number, routeId: number, name: string) =>
      request<void>(`/api/v1/trips/${tripId}/routes/${routeId}`, {
        method: 'PATCH',
        body: JSON.stringify({ name }),
      }),
    deleteRoute: (tripId: number, routeId: number) =>
      request<void>(`/api/v1/trips/${tripId}/routes/${routeId}`, {
        method: 'DELETE',
      }),
    listRoutes: (tripId: number) =>
      request<SavedRoute[]>(`/api/v1/trips/${tripId}/routes`),
  };
};

export type PathTripClient = ReturnType<typeof createPathTripClient>;
export { discoveryCategories, previewDiscovery } from './discovery-preview.js';

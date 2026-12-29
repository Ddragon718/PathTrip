import type {
  CreatorIdentity,
  CreatorPost,
  CreatorProfile,
  PathTripClient,
  Place,
  PublishPost,
  SavedRoute,
  Trip,
  TripDetail,
  User,
} from '@pathtrip/api-client';

export type CreatorApi = Pick<
  PathTripClient,
  | 'listTrips'
  | 'getTrip'
  | 'listRoutes'
  | 'creatorProfile'
  | 'creatorPeople'
  | 'creatorPosts'
  | 'publishPost'
  | 'editPost'
  | 'deletePost'
  | 'updateCreatorBio'
  | 'setFollowing'
>;
export type Source = Pick<
  PublishPost,
  'tripId' | 'routeId' | 'region' | 'stops'
> & {
  label: string;
  pinNotes: { placeId: number; name: string; note: string }[];
};

export const visibility = '회원에게 닉네임·아이콘·소개와 팔로우 관계가 보여요.';
export const postNotice =
  '제목·설명과 아래 지역·장소 순서를 공개해요. 날짜와 상세 주소는 포함하지 않아요.';
export const pinNotice =
  '선택한 설명만 글 끝에 붙어요. 좌표와 주소는 자동으로 공개되지 않아요. 설명에 적은 개인정보는 확인해 주세요.';
export const deleteQuestion =
  '이 게시물을 삭제할까요? 내 여행과 저장한 동선은 그대로 남아요.';
export function getSources(trip: TripDetail, routes: SavedRoute[]): Source[] {
  if (trip.destinationType === 'INTERNATIONAL') return [];
  const places = new Map(
    trip.places.filter((p) => !p.googlePlaceId).map((p) => [p.id, p])
  );
  const sources: Source[] = [];
  function add(label: string, ids: number[], routeId?: number) {
    if (ids.length < 2 || ids.length > 500 || ids.some((id) => !places.has(id)))
      return;
    sources.push({
      label,
      tripId: trip.id,
      region: trip.region,
      ...(routeId ? { routeId } : {}),
      stops: ids.map((placeId) => ({
        placeId,
        name: places.get(placeId)!.name,
      })),
      pinNotes: ids.flatMap((placeId) => {
        const place = places.get(placeId)!;
        return place.isMapPin && place.accessNote
          ? [{ placeId, name: place.name, note: place.accessNote }]
          : [];
      }),
    });
  }
  add(
    '담은 장소 순서',
    trip.places.map((p) => p.id)
  );
  for (const [i, route] of routes.entries()) {
    add(
      '저장 동선 ' +
        (i + 1) +
        ' · ' +
        (route.name || route.places[0]?.name || trip.region),
      [...route.places]
        .sort((a, b) => a.visitOrder - b.visitOrder)
        .map((p) => p.placeId),
      route.id
    );
  }
  return sources;
}
export function postDescription(
  source: Source | undefined,
  body: string,
  selected: number[]
) {
  const notes =
    source?.pinNotes
      .filter((p) => selected.includes(p.placeId))
      .map((p) => p.name + ' · ' + p.note) ?? [];
  return [body.trim(), ...notes].filter(Boolean).join('\n\n');
}
export function publicPost(
  source: Source,
  title: string,
  description: string
): PublishPost {
  return {
    tripId: source.tripId,
    ...(source.routeId ? { routeId: source.routeId } : {}),
    region: source.region,
    stops: source.stops,
    title: title.trim(),
    description: description.trim(),
  };
}

const pageOf = <T>(items: T[]) => ({
  items,
  meta: { page: 1, total: items.length, totalPages: 1, limit: items.length },
});

// Preview is scoped to this screen. No server access or private account fields.
export function previewCreators(
  user: User,
  trips: Trip[],
  sample: Place[]
): CreatorApi {
  const me: CreatorIdentity = {
    id: user.id,
    nickname: user.nickname,
    avatar: user.avatar ?? null,
  };
  const author: CreatorIdentity = {
    id: 1,
    nickname: '파도산책',
    avatar: 'island',
  };
  let bio = '';
  let following = false;
  let serial = 1;
  let posts: CreatorPost[] = [
    {
      id: 1,
      author,
      title: '바다에서 숲으로, 제주 반나절',
      region: '제주도',
      createdAt: '2026-10-24T01:30:00.000Z',
      description:
        '아침에는 함덕에서 바다를 보고, 점심 무렵에는 그늘진 숲길을 걸어요. 서우봉에 오르면 해변이 한눈에 보여요.',
      stops: ['함덕해수욕장', '서우봉', '사려니숲길'],
    },
  ];
  async function creatorProfile(id: number): Promise<CreatorProfile> {
    const mine = id === me.id;
    return {
      ...(mine ? me : author),
      bio: mine ? bio : '제주를 천천히 걸으며 만난 풍경을 기록해요.',
      postCount: posts.filter((p) => p.author.id === id).length,
      followerCount: !mine && following ? 1 : 0,
      followingCount: mine && following ? 1 : 0,
      isFollowing: !mine && following,
    };
  }
  return {
    creatorProfile,
    async updateCreatorBio(value) {
      bio = value;
      return creatorProfile(me.id);
    },
    async setFollowing(_, value) {
      following = value;
      return { isFollowing: value };
    },
    async creatorPeople(id, kind) {
      const person =
        kind === 'followers' && id === author.id
          ? me
          : kind === 'following' && id === me.id
            ? author
            : null;
      return pageOf(following && person ? [person] : []);
    },
    async creatorPosts(feed = 'all') {
      return pageOf(
        posts.filter(
          (p) =>
            feed === 'all' ||
            (feed === 'following'
              ? following && p.author.id === author.id
              : p.author.id === feed)
        )
      );
    },
    async publishPost({ title, description, region, stops }) {
      const id = ++serial;
      posts = [
        {
          id,
          title,
          description,
          region,
          stops: stops.map((p) => p.name),
          author: me,
          createdAt: new Date().toISOString(),
        },
        ...posts,
      ];
      return { id };
    },
    async editPost(id, input) {
      posts = posts.map((p) =>
        p.id === id && p.author.id === me.id ? { ...p, ...input } : p
      );
      return { id };
    },
    async deletePost(id) {
      posts = posts.filter((p) => p.id !== id || p.author.id !== me.id);
    },
    async listTrips() {
      return pageOf(trips);
    },
    async getTrip(id) {
      const trip = trips.find((t) => t.id === id)!;
      return {
        ...trip,
        places: (trip as TripDetail).places ?? (id === 1 ? sample : []),
      };
    },
    async listRoutes() {
      return [];
    },
  };
}

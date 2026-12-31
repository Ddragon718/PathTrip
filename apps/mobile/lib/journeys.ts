import type { CreatorPost } from '@pathtrip/api-client';

const names = {
  lighthouse: '빨간 등대',
  cliffs: '주상절리대',
  falls: '천제연폭포',
  sea: '함덕해변',
  woods: '비자림',
  beach: '곽지해변',
};
export type Photo = keyof typeof names;
export type Stop = {
  name: string;
  photo?: Photo;
  time?: string;
  note?: string;
};
export type Journey = {
  id: number;
  title: string;
  author: string;
  authorId?: number;
  region: string;
  description?: string;
  stops: Stop[];
};

// Examples use negative, stable IDs so a saved guide never shadows a member post.
function guide(
  id: number,
  title: string,
  region: string,
  rows: [Photo, string, string][]
): Journey {
  return {
    id,
    title,
    region,
    author: 'PathTrip',
    stops: rows.map(([photo, time, note]) => ({
      name: names[photo],
      photo,
      time,
      note,
    })),
  };
}
export const guides = [
  guide(-1, '서귀포에서 보낸 오후', '서귀포', [
    ['lighthouse', '13:20', '방파제 건너 빨간 등대를 바라보며 잠시 쉬어 가요.'],
    ['cliffs', '14:10', '바위에 파도가 부딪히는 순간을 기다려 보세요.'],
    ['falls', '15:30', '마지막은 폭포 아래 그늘에서 마무리해요.'],
  ]),
  guide(-2, '제주 동쪽 드라이브', '제주 동쪽', [
    ['sea', '09:10', '이른 아침 함덕의 물가를 걸어 보세요.'],
    ['woods', '11:00', '점심 전에는 비자나무 사이를 한 바퀴 돌아요.'],
  ]),
  guide(-3, '숲길에서 바다까지', '제주 동쪽', [
    ['woods', '10:00', '비가 그친 날엔 숲에서 짙은 흙냄새가 나요.'],
    ['sea', '11:40', '숲에서 나와 바다를 보며 조금 늦은 아침을 먹어요.'],
  ]),
  guide(-4, '곽지에서 함덕까지', '제주 북쪽', [
    ['beach', '08:30', '곽지의 고운 모래를 밟으며 하루를 시작해요.'],
    [
      'sea',
      '10:40',
      '함덕에서는 한 걸음 물러나 야자수와 바다를 함께 담아 보세요.',
    ],
  ]),
  guide(-5, '중문에서 만난 풍경', '서귀포', [
    ['falls', '14:00', '계단을 내려가면 폭포 소리가 가까워져요.'],
    ['cliffs', '15:30', '길 끝에서 여러 겹 쌓인 돌기둥을 찾아보세요.'],
    ['lighthouse', '17:00', '해 질 무렵 하늘과 등대를 한 장에 담아 보세요.'],
  ]),
];
// Publication order in the Jeju collection is separate from the cover order.
export const collection = [
  guides[2]!,
  guides[0]!,
  guides[4]!,
  guides[1]!,
  guides[3]!,
];

export function published(post: CreatorPost): Journey {
  return {
    id: post.id,
    title: post.title,
    region: post.region,
    author: post.author.nickname,
    authorId: post.author.id,
    description: post.description,
    stops: post.stops.map((name) => ({ name })),
  };
}

export function searchJourneys(
  rows: Journey[],
  query: string,
  reverse: boolean
) {
  const clean = (value: string) =>
    value.normalize('NFC').replace(/\s/g, '').toLowerCase();
  const term = clean(query);
  const matches = rows.filter(
    (j) =>
      !term ||
      [
        j.title,
        j.region,
        j.author,
        j.id < 0 ? '제주' : '',
        ...j.stops.map((s) => s.name),
      ].some((v) => clean(v).includes(term))
  );
  return reverse ? matches.reverse() : matches;
}

export function bookmarkIds(raw: string | null): number[] {
  try {
    const ids: unknown = JSON.parse(raw ?? '[]');
    if (Array.isArray(ids))
      return [
        ...new Set(
          ids.filter((id): id is number => Number.isSafeInteger(id) && id !== 0)
        ),
      ];
  } catch {
    /* Invalid local data can be replaced by the next explicit save. */
  }
  return [];
}

export function stopAt(x: number, width: number, count: number) {
  'worklet';
  return width > 0 && count > 0
    ? Math.max(0, Math.min(count - 1, Math.floor((x * count) / width)))
    : 0;
}

// Only positive IDs belong to the API. Keep reads bounded and preserve the
// local save order even if the server sorts by publication date.
export async function lookupJourneys(
  ids: number[],
  lookup: (ids: number[]) => Promise<{ items: CreatorPost[] }>,
  active: () => boolean
) {
  const requested = [
    ...new Set(
      ids.filter((id) => Number.isInteger(id) && id > 0 && id <= 2147483647)
    ),
  ];
  const found = new Map<number, Journey>();
  for (let i = 0; i < requested.length && active(); i += 30) {
    const response = await lookup(requested.slice(i, i + 30));
    for (const post of response.items)
      if (post.stops.length) found.set(post.id, published(post));
  }
  return requested.flatMap((id) => found.get(id) ?? []);
}

import type { Trip } from '@pathtrip/api-client';

const DAY = 86400000;
const KST = 9 * 3600000;

export function koreaDate(now = Date.now()): string {
  return new Date(now + KST).toISOString().slice(0, 10);
}

const dayNumber = (value: string) => Date.parse(value + 'T00:00:00Z') / DAY;

export function tripLength(trip: Trip): string {
  const nights = dayNumber(trip.endDate) - dayNumber(trip.startDate);
  return nights ? nights + '박 ' + (nights + 1) + '일' : '당일치기';
}

export function period(trip: Trip, today: string): string {
  const year = today.slice(0, 4);
  const startYear = trip.startDate.slice(0, 4);
  const endYear = trip.endDate.slice(0, 4);
  function date(value: string, showYear: boolean) {
    return (
      (showYear ? value.slice(0, 4) + '년 ' : '') +
      Number(value.slice(5, 7)) +
      '월 ' +
      Number(value.slice(8)) +
      '일'
    );
  }
  const start = date(trip.startDate, startYear !== year);
  return trip.startDate === trip.endDate
    ? start
    : start +
        ' – ' +
        date(trip.endDate, startYear !== endYear && startYear !== year);
}

export function homeFeed(
  trips: readonly Trip[],
  today: string,
  managing = false
) {
  const byStart = (a: Trip, b: Trip) =>
    a.startDate.localeCompare(b.startDate) || a.id - b.id;
  const domestic = trips.filter((t) => t.destinationType !== 'INTERNATIONAL');
  const active = domestic
    .filter((t) => t.startDate <= today && t.endDate >= today)
    .sort(byStart);
  const upcoming = domestic.filter((t) => t.startDate > today).sort(byStart);
  const past = domestic
    .filter((t) => t.endDate < today)
    .sort((a, b) => b.endDate.localeCompare(a.endDate) || byStart(a, b));
  const archived = trips
    .filter((t) => t.destinationType === 'INTERNATIONAL')
    .sort(byStart);
  const current = !managing && active.length > 0;
  const featured = managing
    ? undefined
    : current
      ? active.shift()
      : upcoming.shift();
  const sections = managing
    ? [
        {
          title: '여행 관리',
          trips: [...active, ...upcoming, ...archived, ...past],
        },
      ]
    : [
        { title: '여행 중', trips: active },
        { title: '다가오는 여행', trips: upcoming },
        { title: '보관 중인 해외 여행', trips: archived },
        { title: '지난 여행', trips: past },
      ];
  const offset = featured
    ? dayNumber(featured.startDate) - dayNumber(today)
    : 0;
  return {
    featured,
    status: !featured
      ? ''
      : current
        ? '여행 중  ·  ' + (1 - offset) + '일차'
        : '다음 여행  ·  D-' + offset,
    action: current ? '일정 보기' : '계획 이어가기',
    sections: sections.filter((section) => section.trips.length > 0),
  };
}

export function previewTrips(): Trip[] {
  const now = Date.now();
  const date = (days: number) => koreaDate(now + days * DAY);
  return [
    {
      id: 1,
      title: '느리게 걷는 제주',
      region: '제주도',
      startDate: date(2),
      endDate: date(5),
      placeCount: 4,
    },
    {
      id: 2,
      title: '가을의 경주',
      region: '경상북도 경주',
      startDate: date(20),
      endDate: date(22),
      placeCount: 0,
    },
    {
      id: 3,
      title: '휴양지로 여행',
      region: '오키나와',
      destinationType: 'INTERNATIONAL',
      startDate: date(25),
      endDate: date(31),
      placeCount: 0,
    },
  ];
}

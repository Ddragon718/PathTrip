export type TravelNavProps = {
  current: 'home' | 'creator';
  onHome: () => void;
  onCreate: () => void;
  onCreator: () => void;
  busy: boolean;
};

export const navLabels = {
  home: '홈',
  create: '새 여행 만들기',
  creator: '여행 크리에이터',
};

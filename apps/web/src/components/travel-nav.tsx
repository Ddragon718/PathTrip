import { navLabels, type TravelNavProps } from '../../../shared/travel-nav';
import { HomeIcon, PeopleIcon, PlusIcon } from './Icons';

export function TravelNav({
  current,
  onHome,
  onCreate,
  onCreator,
  busy,
}: TravelNavProps) {
  return (
    <nav className="travel-nav" aria-label="주 메뉴">
      <div>
        <button
          aria-label={navLabels.home}
          aria-current={current === 'home' ? 'page' : undefined}
          onClick={onHome}
          disabled={busy}
        >
          <HomeIcon />
        </button>
        <button
          className="travel-create"
          aria-haspopup="dialog"
          onClick={onCreate}
          disabled={busy}
        >
          <PlusIcon />
          {navLabels.create}
        </button>
        <button
          aria-label={navLabels.creator}
          aria-current={current === 'creator' ? 'page' : undefined}
          onClick={onCreator}
          disabled={busy}
        >
          <PeopleIcon />
        </button>
      </div>
    </nav>
  );
}

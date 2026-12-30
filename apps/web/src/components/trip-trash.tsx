import { useEffect, useRef, useState, type ReactNode } from 'react';
import { koreaDate, period } from '../../../shared/home-feed';
import { restoreWarning, type TripTrash } from '../../../shared/use-trip-trash';
import { TrashIcon } from './Icons';

export function ArchivedTrip({
  title,
  onDelete,
  children,
}: {
  title: string;
  onDelete: () => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  return (
    <div
      className="archived-trip"
      onKeyDown={(event) => {
        if (event.key === 'Escape') setOpen(false);
      }}
    >
      <button
        className="swipe-remove"
        aria-label={title + ' 여행 삭제'}
        aria-haspopup="dialog"
        disabled={!open}
        onClick={() => {
          setOpen(false);
          onDelete();
        }}
      >
        <TrashIcon /> 삭제
      </button>
      <div
        className="archived-content"
        data-revealed={open}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;
          start.current = { x: event.clientX, y: event.clientY };
          swiped.current = false;
        }}
        onPointerCancel={() => {
          start.current = null;
        }}
        onPointerMove={(event) => {
          if (!start.current || !event.isPrimary || !event.buttons) return;
          const dx = event.clientX - start.current.x;
          const dy = event.clientY - start.current.y;
          if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 10) {
            start.current = null;
          } else if (Math.abs(dx) > 12) {
            swiped.current = true;
            event.currentTarget.setPointerCapture(event.pointerId);
          }
        }}
        onPointerUp={(event) => {
          if (!start.current || !event.isPrimary) return;
          const dx = event.clientX - start.current.x;
          if (swiped.current && Math.abs(dx) >= 36) setOpen(dx < 0);
          start.current = null;
        }}
        onClickCapture={(event) => {
          if (!event.detail) return;
          if (swiped.current || open) {
            event.stopPropagation();
            if (!swiped.current) setOpen(false);
            swiped.current = false;
          }
        }}
      >
        {children}
      </div>
    </div>
  );
}

export function TripTrashDialog({
  trash,
  today,
}: {
  trash: TripTrash;
  today: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const busy = trash.restoring !== null;
  return (
    <dialog
      ref={ref}
      className="trip-trash"
      aria-labelledby="trip-trash-title"
      onCancel={(event) => {
        event.preventDefault();
        trash.close();
      }}
    >
      <div className="trash-heading">
        <h2 id="trip-trash-title">삭제 보관함</h2>
        <button onClick={trash.close} disabled={busy}>
          닫기
        </button>
      </div>
      {trash.phase === 'loading' && (
        <p role="status">삭제한 여행을 불러오고 있어요.</p>
      )}
      {trash.error && <p role="alert">{trash.error}</p>}
      {trash.phase === 'failed' && (
        <button onClick={trash.open}>다시 불러오기</button>
      )}
      {trash.notice && <p role="status">{trash.notice}</p>}
      {trash.phase === 'ready' && (
        <p>
          {trash.items.length
            ? '여행을 복원하면 담은 장소와 동선도 내 여행에 다시 표시돼요.'
            : '삭제한 여행이 없어요.'}
        </p>
      )}
      {trash.items.map((item) => (
        <article key={item.id}>
          <div>
            <small>
              {item.region} · {koreaDate(Date.parse(item.deletedAt))} 삭제
            </small>
            <strong>{item.title}</strong>
            <small>
              {period(item, today)} · {item.placeCount ?? 0}곳
            </small>
          </div>
          <button
            disabled={busy}
            aria-label={item.title + ' 여행 복원'}
            onClick={() => {
              if (
                item.destinationType === 'INTERNATIONAL' ||
                window.confirm(
                  item.title + ' 여행을 복원할까요?\n\n' + restoreWarning
                )
              ) {
                void trash.restore(item);
              }
            }}
          >
            {item.id === trash.restoring ? '복원 중…' : '복원'}
          </button>
        </article>
      ))}
    </dialog>
  );
}

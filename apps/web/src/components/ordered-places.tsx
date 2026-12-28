'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Place } from '@pathtrip/api-client';
import { dropIndex, holdDelay, scrollStep } from '../../../shared/placeOrder';

type Drag = {
  pointer: number;
  from: number;
  to: number;
  start: number;
  y: number;
  scroll: number;
  ready: boolean;
  timer: number;
  frame: number;
};
export function OrderedPlaces({
  places,
  busy,
  onMove,
  renderRow,
}: {
  places: Place[];
  busy: boolean;
  onMove: (from: number, to: number) => void;
  renderRow: (place: Place, handle: ReactNode) => ReactNode;
}) {
  const rows = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [lift, setLift] = useState<{
    from: number;
    to: number;
    offset: number;
    height: number;
  } | null>(null);
  function cancel() {
    if (drag.current) {
      clearTimeout(drag.current.timer);
      cancelAnimationFrame(drag.current.frame);
      drag.current = null;
    }
  }
  useEffect(() => cancel, []);
  function finish(pointer: number, apply = false) {
    const d = drag.current;
    if (!d || d.pointer !== pointer) return;
    cancel();
    setLift(null);
    if (apply && d.ready && d.from !== d.to && !busy) onMove(d.from, d.to);
  }
  return (
    <>
      {places.length > 1 && (
        <p className="order-hint">
          번호를 꾹 누르고 끌거나 ↑ ↓ 키로 순서를 바꿔 보세요.
        </p>
      )}
      <div ref={rows}>
        {places.map((place, index) => {
          const active = lift?.from === index;
          const shift = !lift
            ? 0
            : index > lift.from && index <= lift.to
              ? -1
              : index < lift.from && index >= lift.to
                ? 1
                : 0;
          const position = (active ? lift.to : index + shift) + 1;
          const offset = active ? lift.offset : shift * (lift?.height ?? 0);
          return (
            <div
              key={place.id}
              className={'order-row' + (active ? ' lifted' : '')}
              style={{ transform: 'translateY(' + offset + 'px)' }}
            >
              {renderRow(
                place,
                <button
                  type="button"
                  className="place-order"
                  disabled={busy || places.length < 2}
                  aria-label={place.name + ' 순서 ' + position + '번째'}
                  aria-keyshortcuts="ArrowUp ArrowDown"
                  onKeyDown={(e) => {
                    if (e.key === 'Escape' && drag.current)
                      finish(drag.current.pointer);
                    if (
                      (e.key === 'ArrowUp' || e.key === 'ArrowDown') &&
                      !drag.current
                    ) {
                      e.preventDefault();
                      const to = index + (e.key === 'ArrowUp' ? -1 : 1);
                      if (to >= 0 && to < places.length) onMove(index, to);
                    }
                  }}
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    if (
                      e.button !== 0 ||
                      !e.isPrimary ||
                      drag.current ||
                      !rows.current
                    )
                      return;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    const heights = Array.from(
                      rows.current.children,
                      (el) => el.getBoundingClientRect().height
                    );
                    const d: Drag = {
                      from: index,
                      to: index,
                      pointer: e.pointerId,
                      start: e.clientY,
                      y: e.clientY,
                      scroll: window.scrollY,
                      ready: false,
                      timer: 0,
                      frame: 0,
                    };
                    drag.current = d;
                    const min = -heights
                      .slice(0, index)
                      .reduce((a, b) => a + b, 0);
                    const max = heights
                      .slice(index + 1)
                      .reduce((a, b) => a + b, 0);
                    function draw() {
                      if (drag.current !== d) return;
                      d.ready = true;
                      const delta = d.y - d.start + window.scrollY - d.scroll;
                      const offset = Math.min(max, Math.max(min, delta));
                      d.to = dropIndex(heights, index, offset);
                      setLift((old) =>
                        old?.offset === offset
                          ? old
                          : {
                              from: index,
                              to: d.to,
                              offset,
                              height: heights[index]!,
                            }
                      );
                      const step = scrollStep(d.y, window.innerHeight);
                      if (
                        d.start !== d.y &&
                        ((step > 0 && offset < max) ||
                          (step < 0 && offset > min))
                      )
                        window.scrollBy(0, step);
                      d.frame = requestAnimationFrame(draw);
                    }
                    d.timer = window.setTimeout(draw, holdDelay);
                  }}
                  onPointerMove={(e) => {
                    const d = drag.current;
                    if (!d || d.pointer !== e.pointerId) return;
                    d.y = e.clientY;
                    if (!d.ready && Math.abs(d.y - d.start) > 10)
                      finish(e.pointerId);
                  }}
                  onPointerUp={(e) => finish(e.pointerId, true)}
                  onPointerCancel={(e) => finish(e.pointerId)}
                  onLostPointerCapture={(e) => finish(e.pointerId)}
                >
                  {String(position).padStart(2, '0')}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

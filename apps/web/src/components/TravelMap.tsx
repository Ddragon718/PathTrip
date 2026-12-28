'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { attributionUrl } from '../../../shared/routeDisplay';
import {
  mapProviderLabel,
  type DestinationType,
  type MapProvider,
  type GeoPoint,
  type RoutePoint,
} from '@pathtrip/api-client';

export type MapPoint = {
  name: string;
  latitude: number;
  longitude: number;
  googlePlaceId?: string;
  locationUnavailable?: boolean;
};

export function TravelMap({
  provider,
  destination,
  points,
  paths = [],
  position,
  fill,
}: {
  provider: MapProvider;
  destination: DestinationType;
  points: MapPoint[];
  paths?: RoutePoint[][] | undefined;
  position?: GeoPoint | undefined;
  fill?: boolean;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const surface = useRef<HTMLDialogElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);
  const resize = (full: boolean) => {
    const el = surface.current;
    if (!el || el.matches(':modal') === full) return;
    el.close();
    if (full) el.showModal();
    else el.open = true;
    setExpanded(full);
    toggle.current?.focus({ preventScroll: true });
  };
  const lastPosition = useRef<GeoPoint | undefined>(position);
  const sendPosition = () =>
    frame.current?.contentWindow?.postMessage(
      { type: 'PATHTRIP_MAP_POSITION', position: lastPosition.current ?? null },
      window.location.origin
    );
  useEffect(() => {
    lastPosition.current = position;
    sendPosition();
  }, [position]);
  const payload = useMemo(
    () =>
      JSON.stringify({
        type: 'PATHTRIP_MAP_DATA',
        points: points.filter(
          (point) =>
            !point.locationUnavailable &&
            (provider === 'GOOGLE' || !point.googlePlaceId)
        ),
        paths: points.every(
          (p) =>
            !p.locationUnavailable &&
            (provider === 'GOOGLE' || !p.googlePlaceId)
        )
          ? paths
          : [],
      }),
    [points, provider, paths]
  );
  useEffect(() => {
    const send = () => {
      frame.current?.contentWindow?.postMessage(
        JSON.parse(payload),
        window.location.origin
      );
      sendPosition();
    };
    const receive = (event: MessageEvent) => {
      if (
        event.source === frame.current?.contentWindow &&
        event.origin === window.location.origin
      ) {
        if (event.data?.type === 'PATHTRIP_MAP_READY') send();
        if (event.data?.type === 'PATHTRIP_MAP_EXPAND') resize(true);
        if (event.data?.type === 'PATHTRIP_MAP_CLOSE') resize(false);
      }
    };
    window.addEventListener('message', receive);
    send();
    return () => window.removeEventListener('message', receive);
  }, [payload, provider, destination]);
  const panel = (
    <iframe
      ref={frame}
      key={`${provider}-${destination}`}
      className="travel-map"
      title={`${mapProviderLabel[provider]} 여행 지도`}
      src={`/maps/view?provider=${provider}&destination=${destination}`}
      onLoad={() =>
        frame.current?.contentWindow?.postMessage(
          JSON.parse(payload),
          window.location.origin
        )
      }
    />
  );
  if (fill) return panel;
  return (
    <>
      {points.some(
        (point) =>
          point.locationUnavailable ||
          (provider === 'KAKAO' && point.googlePlaceId)
      ) && (
        <p className="discovery-note">
          일부 장소는 위치 확인이 필요하거나 Google Maps에서만 표시됩니다.
        </p>
      )}
      <dialog
        open
        ref={surface}
        className="map-surface"
        aria-label="여행 지도"
        onCancel={(event) => {
          event.preventDefault();
          resize(false);
        }}
      >
        {panel}
        <button
          type="button"
          ref={toggle}
          className="map-resize"
          onClick={() => resize(!expanded)}
          aria-expanded={expanded}
          aria-label={expanded ? '전체 지도 닫기' : '지도 전체 화면'}
        >
          {expanded ? '✕　닫기' : '⤢　크게 보기'}
        </button>
        {expanded && !!paths.length && (
          <a
            className="map-source"
            href={attributionUrl}
            target="_blank"
            rel="noreferrer"
          >
            © OpenStreetMap 기여자
          </a>
        )}
      </dialog>
    </>
  );
}

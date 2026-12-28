'use client';

import { useEffect, useMemo, useRef } from 'react';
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
}: {
  provider: MapProvider;
  destination: DestinationType;
  points: MapPoint[];
  paths?: RoutePoint[][] | undefined;
  position?: GeoPoint | undefined;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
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
        event.origin === window.location.origin &&
        event.data?.type === 'PATHTRIP_MAP_READY'
      )
        send();
    };
    window.addEventListener('message', receive);
    send();
    return () => window.removeEventListener('message', receive);
  }, [payload, provider, destination]);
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
    </>
  );
}

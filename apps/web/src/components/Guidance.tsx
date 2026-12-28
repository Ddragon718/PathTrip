'use client';
import { useEffect, useRef } from 'react';
import { locationError, type Device } from '../../../shared/guidanceSession';
import { useGuidance, type GuidanceProps } from '../../../shared/useGuidance';
import { attributionUrl, roadNames } from '../../../shared/routeDisplay';
import { TravelMap } from './TravelMap';

const device: Device = {
  async watch(onFix, fail) {
    if (!window.isSecureContext || !navigator.geolocation) {
      fail('위치 안내는 HTTPS 또는 이 기기의 localhost에서 이용할 수 있어요.');
      return () => {};
    }
    const id = navigator.geolocation.watchPosition(
      ({ coords, timestamp }) =>
        onFix({
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracy: coords.accuracy,
          timestamp,
        }),
      () => fail(locationError),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  },
  speak(text) {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ko-KR';
    window.speechSynthesis.speak(utterance);
  },
  quiet() {
    window.speechSynthesis?.cancel();
  },
};
export function Guidance(props: GuidanceProps) {
  const g = useGuidance(props, device);
  const dialog = useRef<HTMLDialogElement>(null);
  const { onClose, onNext } = props;
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    const hide = () => {
      if (document.hidden) onClose();
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      el.close();
    };
  }, [onClose]);
  return (
    <dialog
      ref={dialog}
      className="guidance"
      aria-labelledby="guide-title"
      onCancel={onClose}
    >
      <header>
        <div>
          <small>
            {roadNames[props.mode]} · {props.index + 1} / {props.places.length}
            번째 장소
          </small>
          <h2 id="guide-title">{g.target.name}</h2>
        </div>
        {'speechSynthesis' in window && (
          <button
            className="guide-voice"
            aria-pressed={g.voice}
            onClick={g.toggleVoice}
          >
            {g.voice ? '음성 켬' : '음성 끔'}
          </button>
        )}
        <button className="button button-primary" onClick={onClose}>
          안내 종료
        </button>
      </header>
      <div className="guide-turn" role="status">
        {g.arrow && <span aria-hidden="true">{g.arrow}</span>}
        <div>
          <strong>{g.ahead}</strong>
          {g.instruction}
        </div>
      </div>
      {g.current && <div className="guide-now">현재 · {g.current}</div>}
      <TravelMap
        fill
        provider="KAKAO"
        destination="DOMESTIC"
        points={g.points}
        paths={g.paths}
        position={g.position}
      />
      <a href={attributionUrl} target="_blank" rel="noreferrer">
        © OpenStreetMap 기여자
      </a>
      {g.progress && !g.progress.arrived && (
        <div className="route-metrics">
          <span>
            <b>{g.eta}</b>
            <small>도착 예정</small>
          </span>
          <span>
            <b>{g.time}</b>
            <small>예상 이동</small>
          </span>
          <span>
            <b>{g.remaining}</b>
            <small>남은 거리</small>
          </span>
        </div>
      )}
      {g.shortfall && <p>{g.shortfall}</p>}
      {g.failed && (
        <button className="button button-primary" onClick={g.retry}>
          다시 시도
        </button>
      )}
      {g.progress?.arrived && g.nextPlace && (
        <button className="button button-primary button-full" onClick={onNext}>
          다음 장소 안내 · {g.nextPlace.name}
        </button>
      )}
      <p>
        이 탭을 보는 동안 안내해요. 실시간 교통·신호는 반영되지 않아요. 현장
        표지와 통행 제한을 우선하세요.
      </p>
    </dialog>
  );
}

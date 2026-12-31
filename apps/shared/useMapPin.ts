import { useRef, useState } from 'react';
import {
  ApiError,
  type GeoPoint,
  type PathTripClient,
  type PlaceCategory,
  type TripDetail,
} from '@pathtrip/api-client';
import {
  pinItem,
  pinLabel,
  pinPosition,
  parsePin,
  type PinStart,
} from './mapPin';
import { identity, type PlaceBasket } from './usePlaceBasket';

type Step = 'map' | 'coords' | 'details';
export function useMapPin(
  start: PinStart | true,
  trip: TripDetail,
  api: PathTripClient,
  demo: boolean,
  basket: PlaceBasket,
  onSaved: (trip: TripDetail) => void,
  onClose: () => void
) {
  const edit = start === true ? undefined : start.place;
  const [step, setStep] = useState<Step | null>(
    edit ? 'details' : start === true ? null : 'map'
  );
  const [name, setName] = useState(edit?.name ?? '');
  const [note, setNote] = useState(edit?.accessNote ?? '');
  const [address, setAddress] = useState(edit?.address ?? '');
  const [category, setCategory] = useState<PlaceCategory>(
    edit?.category ?? 'PHOTO_SPOT'
  );
  const [point, setPoint] = useState<GeoPoint | null>(pinPosition(edit));
  const [confirmed, setConfirmed] = useState<GeoPoint | null>(point);
  const [initial, setInitial] = useState<GeoPoint | undefined>();
  const [manual, setManual] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  const request = useRef(0);
  // Ask only about the changes the current back action would actually discard.
  // Returning from the map to the details keeps the name and access note.
  const discard =
    step === 'coords'
      ? manual !== (point ? pinLabel(point) : '')
        ? '입력한 좌표'
        : null
      : step === 'map'
        ? (point ? pinLabel(point) : '') !==
          (confirmed ? pinLabel(confirmed) : '')
          ? '선택한 위치'
          : null
        : step === 'details' &&
            (!edit ||
              name !== edit.name ||
              address !== (edit.address ?? '') ||
              note !== (edit.accessNote ?? '') ||
              category !== edit.category ||
              (point && pinLabel(point) !== pinLabel(edit)))
          ? '작성 중인 핀 정보'
          : null;
  function choose(raw: GeoPoint) {
    const picked = pinPosition(raw);
    setError(picked ? '' : '국내 지도 범위에서 위치를 선택해 주세요.');
    setPoint(picked);
  }
  function enterMap() {
    setInitial(point ?? undefined);
    setStep('map');
    setError('');
  }
  async function confirm() {
    const next = step === 'coords' ? parsePin(manual) : point;
    if (!next) return setError('국내 위도와 경도를 확인해 주세요.');
    setError('');
    setPoint(next);
    setStep('details');
    if (confirmed && pinLabel(confirmed) === pinLabel(next)) return;
    setConfirmed(next);
    setAddress('');
    setStatus('');
    if (demo) {
      setStatus('미리보기에서는 주소를 직접 입력해 주세요.');
      return;
    }
    const id = ++request.current;
    setLocating(true);
    try {
      const result = await api.pinAddress(next);
      if (id !== request.current) return;
      setAddress(result.address ?? '');
      setStatus(
        result.address
          ? '핀 위치로 찾은 주소예요. 필요하면 수정하세요.'
          : '주소가 없는 위치예요. 좌표만으로도 저장할 수 있어요.'
      );
    } catch {
      if (id === request.current)
        setStatus(
          '주소를 불러오지 못했어요. 직접 입력하거나 좌표만 저장하세요.'
        );
    } finally {
      if (id === request.current) setLocating(false);
    }
  }
  function back() {
    if (saving) return;
    setError('');
    if (step === 'coords') return enterMap();
    if (step === 'map' && confirmed) {
      setPoint(confirmed);
      setStep('details');
      return;
    }
    request.current++;
    if (edit || (start !== true && !basket.size)) return onClose();
    setStep(null);
    setLocating(false);
  }
  function begin() {
    setConfirmed(null);
    setPoint(null);
    setInitial(undefined);
    setStep('map');
    setName('');
    setAddress('');
    setCategory('PHOTO_SPOT');
    setNote('');
    setStatus('');
    setError('');
  }
  async function save() {
    if (!point || !name.trim() || locating || submitting.current) return;
    const item = pinItem(point, category, name, address, note);
    const duplicate = trip.places.some(
      (p) => p.id !== edit?.id && identity(p) === identity(item)
    );
    if (duplicate || (!edit && basket.picker.status(item) !== 'available'))
      return setError('같은 이름과 위치로 담은 장소가 있어요.');
    if (!edit) {
      basket.reviewPin(item);
      setStep(null);
      return;
    }
    const change = {
      name: item.name,
      category,
      address: item.address || null,
      accessNote: item.accessNote ?? null,
      latitude: item.latitude,
      longitude: item.longitude,
    };
    submitting.current = true;
    setSaving(true);
    setError('');
    try {
      const next = demo
        ? { ...edit, ...change }
        : await api.updatePin(edit.id, change);
      onSaved({
        ...trip,
        places: trip.places.map((p) => (p.id === edit.id ? next : p)),
      });
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : '수정하지 못했어요. 연결을 확인해 주세요.'
      );
      setSaving(false);
      submitting.current = false;
    }
  }
  return {
    discard,
    step,
    edit,
    name,
    setName,
    note,
    setNote,
    category,
    setCategory,
    address,
    setAddress,
    manual,
    setManual,
    point,
    initial,
    error,
    status,
    locating,
    saving,
    begin,
    choose,
    back,
    confirm,
    enterMap,
    save,
    enterCoords: () => {
      setError('');
      setManual(point ? pinLabel(point) : '');
      setStep('coords');
    },
    camera: initial
      ? { ...initial, level: 3 }
      : start !== true
        ? start.camera
        : undefined,
    title:
      step === 'map'
        ? '지도에 핀 찍기'
        : step === 'coords'
          ? '좌표 직접 입력'
          : edit
            ? '핀 수정'
            : '핀 정보',
    action:
      step === 'details'
        ? saving
          ? '저장 중…'
          : edit
            ? '변경 저장'
            : '담은 목록에 추가'
        : '이 위치 선택',
    disabled:
      step === 'details'
        ? !name.trim() || saving || locating
        : step === 'coords'
          ? !manual.trim()
          : !point,
  };
}
export type MapPinState = ReturnType<typeof useMapPin>;

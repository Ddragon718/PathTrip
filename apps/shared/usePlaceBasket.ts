import { useRef, useState } from 'react';
import {
  ApiError,
  discoveryCategories,
  discoveryPlaceInput,
  type PathTripClient,
  type DiscoveryPlace,
  type Place,
  type TripDetail,
} from '@pathtrip/api-client';

type Location = Pick<
  Place,
  'name' | 'latitude' | 'longitude' | 'googlePlaceId'
>;

// A single venue can be returned by more than one category or search.
export function identity(place: Location) {
  return place.googlePlaceId
    ? 'google:' + place.googlePlaceId
    : [
        place.name.normalize('NFKC').trim().toLowerCase(),
        place.latitude.toFixed(5),
        place.longitude.toFixed(5),
      ].join('|');
}
export interface PlacePicker {
  status: (place: DiscoveryPlace) => 'saved' | 'selected' | 'available';
  toggle: (place: DiscoveryPlace) => void;
}

export const categoryLabel = (place: DiscoveryPlace) =>
  discoveryCategories.find((c) => c.value === place.category)?.label ?? '기타';

export const visitMinutes = (item: DiscoveryPlace) =>
  discoveryPlaceInput(item).stayTimeMinutes ?? 60;

export function usePlaceBasket(
  trip: TripDetail,
  api: Pick<PathTripClient, 'addPlaces'>,
  isDemo: boolean,
  onSaved: (trip: TripDetail) => void
) {
  const [items, setItems] = useState<DiscoveryPlace[]>([]);
  const [review, setReview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const submitting = useRef(false);
  const saved = new Set(trip.places.map(identity));
  const same = (a: DiscoveryPlace, b: DiscoveryPlace) =>
    a.id === b.id || identity(a) === identity(b);
  const picker: PlacePicker = {
    status: (place) =>
      saved.has(identity(place))
        ? 'saved'
        : items.some((item) => same(item, place))
          ? 'selected'
          : 'available',
    toggle(place) {
      if (review || submitting.current || saved.has(identity(place))) return;
      setError('');
      setItems((previous) =>
        previous.some((item) => same(item, place))
          ? previous.filter((item) => !same(item, place))
          : [...previous, place]
      );
    },
  };

  async function approve() {
    if (!review || !items.length || submitting.current) return;
    submitting.current = true;
    setSaving(true);
    setError('');
    try {
      const inputs = items.map(discoveryPlaceInput);
      const places = isDemo
        ? [
            ...trip.places,
            ...inputs.map((data, index) => ({
              ...data,
              id: Date.now() + index,
              address: data.address ?? null,
              priority: data.priority ?? 'MEDIUM',
              stayTimeMinutes: data.stayTimeMinutes ?? 60,
            })),
          ]
        : (await api.addPlaces(trip.id, inputs)).places;
      onSaved({ ...trip, places });
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : '저장 여부를 확인하지 못했어요. 목록을 유지했으니 다시 시도해 주세요.'
      );
      submitting.current = false;
      setSaving(false);
    }
  }
  function browse() {
    if (!submitting.current) {
      setReview(false);
      setError('');
    }
  }
  const size = items.length;
  const minutes = items.reduce((total, item) => total + visitMinutes(item), 0);
  return {
    picker,
    items,
    size,
    saving,
    error,
    review,
    browse,
    approve,
    reviewPin: (item: DiscoveryPlace) => {
      if (
        review ||
        submitting.current ||
        item.source !== 'PIN' ||
        picker.status(item) !== 'available'
      )
        return;
      setError('');
      setItems((previous) => [...previous, item]);
      setReview(true);
    },
    reviewItems: () => {
      if (size && !submitting.current) setReview(true);
    },
    remove: (item: DiscoveryPlace) => {
      if (submitting.current || !items.includes(item)) return;
      setError('');
      setItems((previous) => previous.filter((entry) => entry !== item));
      if (size === 1) browse();
    },
    duration: [
      Math.floor(minutes / 60) ? Math.floor(minutes / 60) + '시간' : '',
      minutes % 60 ? (minutes % 60) + '분' : '',
    ]
      .filter(Boolean)
      .join(' '),
    discardMessage:
      '담아 둔 ' +
      size +
      '곳은 아직 여행에 저장되지 않았어요. 목록을 비우고 닫을까요?',
  };
}

export type PlaceBasket = ReturnType<typeof usePlaceBasket>;

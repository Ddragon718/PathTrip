import {
  useEffect,
  useState,
  useRef,
  useImperativeHandle,
  type Ref,
} from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ApiError,
  type DiscoveryPlace,
  type PathTripClient,
  type Trip,
  type TripDetail,
} from '@pathtrip/api-client';
import type { CreatorApi } from '../../shared/creator';
import { usePlaceBasket } from '../../shared/usePlaceBasket';
import { colors, textStyle } from '../lib/appearance';
import { Alert } from '../lib/dialogs';
import { SpringButton as Button } from './spring-button';
import { PlaceBasketBar, PlaceReceipt } from './PlaceBasket';

export interface ImportProps {
  trips?: Trip[] | undefined;
  onImported?: ((trip: TripDetail) => void) | undefined;
}
interface RouteNames {
  region: string;
  stops: string[];
}
type ImportApi = Pick<
  PathTripClient,
  'addPlaces' | 'discoverPlaces' | 'getTrip'
>;
const errorText = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : '연결을 확인한 뒤 다시 시도해 주세요.';

export function JourneyImport({
  api,
  trips,
  onImported,
  region,
  stops,
}: ImportProps & RouteNames & { api: CreatorApi }) {
  const [open, setOpen] = useState(false);
  if (!onImported || !api.addPlaces || !api.discoverPlaces) return null;
  return (
    <>
      <Button
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        style={s.button}
      >
        <Text style={textStyle.label}>내 여행에 장소 담기</Text>
      </Button>
      {open && (
        <Destination
          api={{
            getTrip: api.getTrip,
            discoverPlaces: api.discoverPlaces,
            addPlaces: api.addPlaces,
          }}
          region={region}
          stops={stops}
          trips={(trips ?? []).filter(
            (t) => t.destinationType !== 'INTERNATIONAL'
          )}
          close={() => setOpen(false)}
          done={(t) => {
            setOpen(false);
            onImported(t);
          }}
        />
      )}
    </>
  );
}

interface PickProps extends RouteNames {
  api: ImportApi;
  done: (trip: TripDetail) => void;
  close: () => void;
}
function Destination({ trips, ...props }: PickProps & { trips: Trip[] }) {
  const [selected, setSelected] = useState<TripDetail | null>(null);
  const [request, setRequest] = useState<number | null>(null);
  const [error, setError] = useState('');
  const get = props.api.getTrip;
  const guard = useRef<() => void>(null);
  useEffect(() => {
    if (request === null) return;
    let active = true;
    setError('');
    void get(request)
      .then((trip) => {
        if (active) {
          if (trip.destinationType === 'INTERNATIONAL')
            setError('국내 여행을 선택해 주세요.');
          else setSelected(trip);
        }
      })
      .catch((err) => {
        if (active) setError(errorText(err));
      })
      .finally(() => {
        if (active) setRequest(null);
      });
    return () => {
      active = false;
    };
  }, [request, get]);
  return (
    <Modal
      visible
      presentationStyle="pageSheet"
      animationType="slide"
      onRequestClose={() => (selected ? guard.current?.() : props.close())}
    >
      {selected ? (
        <Picker
          {...props}
          trip={selected}
          change={() => setSelected(null)}
          guard={guard}
        />
      ) : (
        <SafeAreaView style={s.page} edges={['left', 'right', 'bottom']}>
          <View style={s.top}>
            <Text style={[textStyle.heading, s.flex]}>
              어느 여행에 담을까요?
            </Text>
            <Button
              accessibilityRole="button"
              style={s.close}
              onPress={props.close}
            >
              <Text style={textStyle.label}>닫기</Text>
            </Button>
          </View>
          <ScrollView contentContainerStyle={s.body}>
            {!trips.length && (
              <Text style={textStyle.meta}>
                먼저 새 국내 여행을 만들어 주세요.
              </Text>
            )}
            {!!error && (
              <Text style={s.error} accessibilityRole="alert">
                {error}
              </Text>
            )}
            {trips.map((trip) => (
              <Button
                key={trip.id}
                accessibilityRole="button"
                style={s.row}
                disabled={request !== null}
                onPress={() => setRequest(trip.id)}
              >
                <Text style={textStyle.label}>{trip.title}</Text>
                <Text style={textStyle.meta}>
                  {trip.region} · {trip.startDate.slice(0, 10)}
                </Text>
                {request === trip.id && <ActivityIndicator />}
              </Button>
            ))}
          </ScrollView>
        </SafeAreaView>
      )}
    </Modal>
  );
}

function Picker({
  guard,
  trip,
  api,
  done,
  close,
  change,
  region,
  stops,
}: PickProps & {
  trip: TripDetail;
  change: () => void;
  guard: Ref<() => void>;
}) {
  const basket = usePlaceBasket(trip, api, false, done);
  const [selected, setSelected] = useState<number | null>(null);
  const [results, setResults] = useState<DiscoveryPlace[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const search = api.discoverPlaces;
  const name = selected === null ? undefined : stops[selected];
  useEffect(() => {
    if (!name) return;
    let active = true;
    setError('');
    setLoading(true);
    // Only the public name and region are available. A candidate always
    // needs an explicit choice, even when Kakao returns just one result.
    void search({
      region,
      q: name.slice(0, 100),
      provider: 'KAKAO',
      sort: 'RELEVANCE',
      category: 'ETC',
    })
      .then((response) => {
        if (active)
          setResults(
            response.items.filter(
              (p) => p.source === 'KAKAO' && !p.googlePlaceId
            )
          );
      })
      .catch((err) => {
        if (active) setError(errorText(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [search, name, region, selected]);
  function leave(action: () => void) {
    if (basket.saving) return;
    if (!basket.size) return action();
    Alert.alert('목록을 비울까요?', basket.discardMessage, [
      { text: '계속 담기', style: 'cancel' },
      { text: '비우기', style: 'destructive', onPress: action },
    ]);
  }
  useImperativeHandle(guard, () => () => leave(close));
  return (
    <SafeAreaView style={s.page} edges={['bottom', 'left', 'right']}>
      <View style={s.top}>
        <Button
          disabled={basket.saving}
          style={s.flex}
          accessibilityRole="button"
          onPress={() => leave(change)}
        >
          <Text style={textStyle.heading}>{trip.title}</Text>
          <Text style={textStyle.meta}>담을 여행 변경</Text>
        </Button>
        <Button
          accessibilityRole="button"
          disabled={basket.saving}
          style={s.close}
          onPress={() => leave(close)}
        >
          <Text style={textStyle.label}>닫기</Text>
        </Button>
      </View>
      <ScrollView
        key={basket.review ? 'review' : 'list'}
        contentContainerStyle={s.body}
      >
        {basket.review ? (
          <PlaceReceipt basket={basket} />
        ) : (
          <>
            <Text style={textStyle.heading}>{region} · 가져올 장소 선택</Text>
            <Text style={textStyle.meta}>
              장소 이름을 누르면 카카오맵에서 검색해요. 원래 위치와 다를 수
              있어요. 주소를 확인하고 원하는 순서대로 담아 주세요.
            </Text>
            {stops.map((stop, i) => (
              <View key={i}>
                <Button
                  accessibilityRole="button"
                  accessibilityState={{ expanded: selected === i }}
                  style={s.row}
                  onPress={() => {
                    setResults([]);
                    setError('');
                    setSelected(selected === i ? null : i);
                  }}
                >
                  <Text style={textStyle.label}>
                    {i + 1}. {stop} {selected === i ? '−' : '+'}
                  </Text>
                </Button>
                {selected === i && (
                  <View style={s.results}>
                    {loading ? (
                      <ActivityIndicator />
                    ) : error ? (
                      <Text accessibilityRole="alert" style={s.error}>
                        {error}
                      </Text>
                    ) : !results.length ? (
                      <Text style={textStyle.meta}>
                        같은 이름의 장소를 찾지 못했어요. 직접 찍은 핀은
                        검색되지 않을 수 있어요.
                      </Text>
                    ) : (
                      results.map((place) => {
                        const state = basket.picker.status(place);
                        return (
                          <Button
                            accessibilityRole="checkbox"
                            accessibilityState={{
                              checked: state !== 'available',
                            }}
                            key={place.id}
                            style={s.row}
                            disabled={state === 'saved'}
                            onPress={() => basket.picker.toggle(place)}
                          >
                            <Text style={textStyle.label}>
                              {state === 'saved'
                                ? '이미 저장됨'
                                : state === 'selected'
                                  ? '✓ 선택'
                                  : '선택하기'}{' '}
                              · {place.name}
                            </Text>
                            <Text style={textStyle.meta}>
                              {place.address || '주소 정보 없음'}
                            </Text>
                          </Button>
                        );
                      })
                    )}
                  </View>
                )}
              </View>
            ))}
          </>
        )}
      </ScrollView>
      <PlaceBasketBar basket={basket} />
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.paper },
  flex: { flex: 1 },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  close: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  button: {
    borderRadius: 10,
    backgroundColor: colors.subtle,
    paddingHorizontal: 12,
    minHeight: 46,
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 7,
  },
  body: { paddingHorizontal: 20, paddingBottom: 25, gap: 8 },
  row: {
    minHeight: 50,
    paddingVertical: 12,
    gap: 6,
    justifyContent: 'center',
    borderBottomColor: colors.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  results: {
    backgroundColor: colors.subtle,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
  },
  error: { ...textStyle.meta, color: colors.danger },
});

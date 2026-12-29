import Ionicons from '@expo/vector-icons/Ionicons';
import { discoveryCategories, type Place } from '@pathtrip/api-client';
import {
  Keyboard,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { accessHint, pinLabel, pinWarning } from '../../shared/mapPin';
import type { MapPinState } from '../../shared/useMapPin';
import { AppPressable as Pressable } from './AppPressable';
import { TravelMap } from './TravelMap';

export function PinButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      style={s.start}
      hitSlop={0}
      onPress={() => {
        Keyboard.dismiss();
        onPress();
      }}
    >
      <Ionicons name="location-outline" size={21} color="#173E35" />
      <Text style={s.label}>지도에 핀 찍기</Text>
      <Ionicons name="chevron-forward" size={16} color="#173E35" />
    </Pressable>
  );
}

export function PinEditor({
  pin: p,
  places,
}: {
  pin: MapPinState;
  places: Place[];
}) {
  const { height } = useWindowDimensions();
  if (p.step === 'map')
    return (
      <View>
        <View style={[s.map, { height: Math.min(440, height * 0.43) }]}>
          <TravelMap
            fill
            points={places}
            provider="KAKAO"
            destination="DOMESTIC"
            initialCamera={p.camera}
            onPick={p.choose}
            initialPin={p.initial}
          />
        </View>
        <View style={s.row}>
          <Text style={[s.help, { flex: 1 }]} accessibilityLiveRegion="polite">
            {p.point ? pinLabel(p.point) : '선택한 위치가 없어요'}
          </Text>
          <Pressable
            accessibilityRole="button"
            style={s.link}
            onPress={p.enterCoords}
          >
            <Text style={s.label}>좌표 직접 입력</Text>
          </Pressable>
        </View>
      </View>
    );
  if (p.step === 'coords')
    return (
      <View style={s.fields}>
        <Text style={s.label}>위도, 경도</Text>
        <TextInput
          accessibilityLabel="위도, 경도"
          style={s.field}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={60}
          value={p.manual}
          onChangeText={p.setManual}
          placeholder="예) 37.45631, 126.70521"
        />
        <Text style={s.help}>위도와 경도를 쉼표로 구분해 입력하세요.</Text>
      </View>
    );
  return (
    <View style={s.fields}>
      <View style={s.row}>
        <Ionicons name="location" color="#DF532D" size={20} />
        <Text style={[s.help, { flex: 1 }]}>
          {p.point && pinLabel(p.point)}
        </Text>
        <Pressable
          disabled={p.saving}
          accessibilityRole="button"
          style={s.link}
          onPress={() => {
            Keyboard.dismiss();
            p.enterMap();
          }}
        >
          <Text style={s.label}>위치 변경</Text>
        </Pressable>
      </View>
      <Text style={s.label}>장소 이름</Text>
      <TextInput
        accessibilityLabel="장소 이름"
        style={s.field}
        value={p.name}
        onChangeText={p.setName}
        editable={!p.saving}
        placeholder="예) 방파제 끝 노을 스팟"
        maxLength={150}
      />
      <View style={s.categories}>
        {discoveryCategories.map((c) => (
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ checked: c.value === p.category }}
            disabled={p.saving}
            key={c.value}
            hitSlop={0}
            onPress={() => p.setCategory(c.value)}
            style={[s.chip, p.category === c.value && s.active]}
          >
            <Text style={s.label}>{c.label}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={s.label}>주소 (선택)</Text>
      <TextInput
        accessibilityLabel="주소"
        style={s.field}
        value={p.address}
        editable={!p.locating && !p.saving}
        maxLength={300}
        onChangeText={p.setAddress}
        placeholder={
          p.locating
            ? '주소를 찾고 있어요…'
            : '주소 없이도 핀을 저장할 수 있어요'
        }
      />
      {p.status ? (
        <Text style={s.help} accessibilityLiveRegion="polite">
          {p.status}
        </Text>
      ) : null}
      <View style={s.row}>
        <Text style={[s.label, { flex: 1 }]}>
          찾아가는 방법과 주의사항 (선택)
        </Text>
        <Text style={s.help}>{p.note.length}/1000</Text>
      </View>
      <TextInput
        accessibilityLabel="찾아가는 방법과 주의사항"
        style={[s.field, s.note]}
        value={p.note}
        editable={!p.saving}
        multiline
        maxLength={1000}
        onChangeText={p.setNote}
        placeholderTextColor="#64776F"
        placeholder={accessHint}
      />
      <Text style={s.warning}>{pinWarning}</Text>
    </View>
  );
}
export function PinFooter({ pin: p }: { pin: MapPinState }) {
  return (
    <View style={s.footer}>
      {p.error ? (
        <Text accessibilityRole="alert" style={s.error}>
          {p.error}
        </Text>
      ) : null}
      <Pressable
        accessibilityRole="button"
        style={[s.submit, p.disabled && s.inactive]}
        disabled={p.disabled}
        hitSlop={0}
        onPress={() => {
          Keyboard.dismiss();
          if (p.step === 'details') void p.save();
          else void p.confirm();
        }}
      >
        <Text style={[s.cta, p.disabled && { color: '#52665C' }]}>
          {p.action}
        </Text>
      </Pressable>
    </View>
  );
}
const s = StyleSheet.create({
  start: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EBF1EB',
    borderRadius: 15,
    minHeight: 50,
    gap: 8,
    marginBottom: 14,
  },
  map: { borderRadius: 18, overflow: 'hidden', backgroundColor: '#F4F1EB' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fields: { gap: 10 },
  link: { minHeight: 44, justifyContent: 'center' },
  label: { color: '#173E35', fontWeight: '700', fontSize: 14 },
  help: { color: '#53685E', fontSize: 13, lineHeight: 19 },
  field: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#DADDD5',
    minHeight: 50,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#173E35',
    fontSize: 16,
  },
  note: {
    minHeight: 120,
    maxHeight: 250,
    lineHeight: 23,
    textAlignVertical: 'top',
  },
  categories: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 8,
  },
  chip: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    flexGrow: 1,
    paddingHorizontal: 9,
    borderRadius: 24,
    backgroundColor: '#F4F1EB',
  },
  active: { backgroundColor: '#D7EA8A' },
  warning: {
    fontSize: 13,
    lineHeight: 20,
    color: '#724624',
    backgroundColor: '#FFF2E5',
    padding: 12,
    borderRadius: 12,
  },
  footer: {
    paddingHorizontal: 22,
    paddingBottom: 12,
    paddingTop: 10,
    gap: 8,
    borderTopColor: '#EFECE6',
    borderTopWidth: 1,
  },
  error: { color: '#A43B27', fontSize: 14 },
  submit: {
    minHeight: 54,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 28,
    backgroundColor: '#173E35',
  },
  inactive: { backgroundColor: '#EBF1EB' },
  cta: { fontSize: 16, fontWeight: '800', color: '#fff' },
});

import { pinLabel } from '../../shared/mapPin';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Keyboard, StyleSheet, Text, View } from 'react-native';
import {
  categoryLabel,
  visitMinutes,
  type PlaceBasket,
} from '../../shared/usePlaceBasket';
import { AppPressable as Pressable } from './AppPressable';

export function PlaceReceipt({ basket: b }: { basket: PlaceBasket }) {
  return (
    <View style={s.ticket}>
      <View style={s.line}>
        <Ionicons name="receipt-outline" size={20} color="#173E35" />
        <Text style={s.heading}>추가할 장소 {b.size}곳</Text>
      </View>
      <Text style={s.help}>목록을 확인하고 아래에서 여행에 추가해 주세요.</Text>
      <View style={s.divider} />
      {b.items.map((item, index) => (
        <View key={item.id} style={s.line}>
          <Text style={s.number}>{String(index + 1).padStart(2, '0')}</Text>
          <View style={s.copy}>
            <Text style={s.kind}>
              {categoryLabel(item)} · {visitMinutes(item)}분
            </Text>
            <Text style={s.name}>{item.name}</Text>
            {item.address ? <Text style={s.help}>{item.address}</Text> : null}
            {item.source === 'PIN' && (
              <Text style={s.help}>핀 · {pinLabel(item)}</Text>
            )}
            {item.accessNote && <Text style={s.help}>{item.accessNote}</Text>}
          </View>
          <Pressable
            style={s.remove}
            accessibilityRole="button"
            accessibilityLabel={item.name + ' 목록에서 빼기'}
            hitSlop={0}
            disabled={b.saving}
            onPress={() => b.remove(item)}
          >
            <Ionicons name="remove-circle-outline" size={23} color="#A43B27" />
          </Pressable>
        </View>
      ))}
      <View style={s.divider} />
      <View style={s.line}>
        <Text style={[s.help, { flex: 1 }]}>예상 체류 시간</Text>
        <Text style={s.heading}>{b.duration}</Text>
      </View>
      <Text style={s.help}>이동 시간은 포함되지 않아요.</Text>
    </View>
  );
}

export function PlaceBasketBar({ basket: b }: { basket: PlaceBasket }) {
  return (
    <View style={s.bar}>
      {b.error ? (
        <Text accessibilityRole="alert" style={s.error}>
          {b.error}
        </Text>
      ) : null}
      {b.review ? (
        <View style={s.line}>
          <Pressable
            accessibilityRole="button"
            style={s.more}
            disabled={b.saving}
            hitSlop={0}
            onPress={b.browse}
          >
            <Text style={s.moreLabel}>더 담기</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              b.saving ? '저장 중' : b.size + '곳 여행에 추가'
            }
            style={s.primary}
            disabled={b.saving}
            hitSlop={0}
            onPress={b.approve}
          >
            <Text style={s.cta}>
              {b.saving ? '저장 중…' : b.size + '곳 여행에 추가'}
            </Text>
            {!b.saving && <Ionicons name="checkmark" color="#fff" size={19} />}
          </Pressable>
        </View>
      ) : (
        <View style={s.line}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={'담은 장소 ' + b.size + '곳 확인'}
            disabled={!b.size}
            style={[s.primary, !b.size && s.disabled]}
            hitSlop={0}
            onPress={() => {
              Keyboard.dismiss();
              b.reviewItems();
            }}
          >
            <Ionicons
              name="bag-handle-outline"
              size={20}
              color={b.size ? 'white' : '#52665C'}
            />
            <Text style={[s.cta, !b.size && s.help]}>
              {b.size
                ? '담은 장소 ' + b.size + '곳 확인'
                : '여러 장소를 담고 한 번에 추가하세요'}
            </Text>
            {b.size > 0 && (
              <Ionicons name="arrow-forward" size={19} color="white" />
            )}
          </Pressable>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  ticket: {
    backgroundColor: 'white',
    borderColor: '#DFDED7',
    borderWidth: 1,
    borderRadius: 20,
    padding: 17,
    gap: 12,
  },
  heading: { fontSize: 17, fontWeight: '800', color: '#173E35' },
  help: { fontSize: 13, lineHeight: 19, color: '#52665C' },
  divider: { borderTopWidth: 1, borderColor: '#BDC8BE', borderStyle: 'dashed' },
  line: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  copy: { flex: 1, gap: 3 },
  kind: { fontSize: 12, color: '#98502C', fontWeight: '700' },
  name: { fontSize: 16, fontWeight: '700', color: '#17302A' },
  number: {
    fontVariant: ['tabular-nums'],
    fontSize: 14,
    fontWeight: '700',
    color: '#52665C',
  },
  remove: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bar: {
    borderTopColor: '#E3E4DB',
    borderTopWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 20,
    backgroundColor: '#FFFDF9',
    gap: 8,
  },
  primary: {
    flex: 1,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    borderRadius: 18,
    paddingHorizontal: 10,
    backgroundColor: '#173E35',
  },
  cta: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '800',
    flexShrink: 1,
    textAlign: 'center',
  },
  disabled: { backgroundColor: '#EEF1E8' },
  more: {
    minHeight: 52,
    justifyContent: 'center',
    paddingHorizontal: 17,
    borderRadius: 18,
    backgroundColor: '#E9EFE5',
  },
  moreLabel: { color: '#173E35', fontWeight: '700', fontSize: 15 },
  error: { fontSize: 14, color: '#A43B27' },
});

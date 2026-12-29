import { Platform, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { navLabels, type TravelNavProps } from '../../shared/travel-nav';
import { AppPressable as Pressable } from './AppPressable';

const forest = '#173E35';
export function TravelNav({
  current,
  onHome,
  onCreate,
  onCreator,
  busy,
}: TravelNavProps) {
  function tap(action: () => void) {
    if (Platform.OS === 'ios') void Haptics.selectionAsync().catch(() => {});
    action();
  }
  const home = current === 'home';
  return (
    <View style={s.bar}>
      <View style={s.row}>
        <Pressable
          accessibilityRole="tab"
          accessibilityLabel={navLabels.home}
          accessibilityState={{ selected: home }}
          style={s.tab}
          hitSlop={0}
          disabled={busy}
          onPress={() => tap(onHome)}
        >
          <Ionicons
            name={home ? 'home' : 'home-outline'}
            size={26}
            color={forest}
          />
          {home && <View style={s.dot} />}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={navLabels.create}
          style={s.add}
          hitSlop={2}
          disabled={busy}
          onPress={() => tap(onCreate)}
        >
          <Ionicons name="add" color="#D7EA8A" size={23} />
          <Text style={s.label} numberOfLines={1} adjustsFontSizeToFit>
            {navLabels.create}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="tab"
          accessibilityLabel={navLabels.creator}
          accessibilityState={{ selected: !home }}
          style={s.tab}
          hitSlop={0}
          disabled={busy}
          onPress={() => tap(onCreator)}
        >
          <Ionicons
            name={home ? 'people-outline' : 'people'}
            size={29}
            color={forest}
          />
          {!home && <View style={s.dot} />}
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  bar: {
    backgroundColor: '#FFFDF9',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#D5DCD3',
    paddingVertical: 6,
  },
  row: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    gap: 4,
  },
  tab: {
    flex: 1,
    minWidth: 48,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    position: 'absolute',
    bottom: 2,
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#ED734B',
  },
  add: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 46,
    paddingVertical: 8,
    paddingLeft: 16,
    paddingRight: 21,
    borderRadius: 32,
    backgroundColor: forest,
    maxWidth: '60%',
  },
  label: {
    flexShrink: 1,
    color: '#FFFDF9',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: -0.25,
  },
});

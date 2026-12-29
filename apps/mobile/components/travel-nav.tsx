import { Platform, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { SpringButton as Pressable } from './spring-button';

export const dockSpace = 54;
type Props = {
  current: 'home' | 'trips' | 'creator';
  onHome: () => void;
  onTrips: () => void;
  onCreator: () => void;
  busy: boolean;
};
export function TravelNav({
  current,
  onHome,
  onTrips,
  onCreator,
  busy,
}: Props) {
  const tabs = [
    ['home', '둘러보기 홈', 'compass', 'compass-outline', onHome],
    ['trips', '내 여행', 'map', 'map-outline', onTrips],
    ['creator', '내 채널 열기', 'person', 'person-outline', onCreator],
  ] as const;
  return (
    <View style={s.bar}>
      <View style={s.row}>
        {tabs.map(([id, label, active, inactive, action]) => {
          const selected = id === current;
          return (
            <Pressable
              key={id}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected, disabled: busy }}
              style={s.tab}
              hitSlop={0}
              disabled={busy}
              onPress={() => {
                if (Platform.OS === 'ios')
                  void Haptics.selectionAsync().catch(() => {});
                action();
              }}
            >
              <Ionicons
                name={selected ? active : inactive}
                size={id === 'home' ? 26 : 22}
                color={selected ? '#121313' : '#727677'}
              />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  bar: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: '#D5D7D8',
    height: dockSpace,
  },
  row: {
    flex: 1,
    width: '95%',
    maxWidth: 550,
    alignSelf: 'center',
    flexDirection: 'row',
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});

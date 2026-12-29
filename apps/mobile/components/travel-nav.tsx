import { Platform, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { navLabels, type TravelNavProps } from '../../shared/travel-nav';
import { SpringButton as Pressable } from './spring-button';

const forest = '#173E35';
export const dockSpace = 90;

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
    <View style={s.bar} pointerEvents="box-none">
      <BlurView tint="systemMaterialLight" intensity={86} style={s.row}>
        <Pressable
          accessibilityRole="tab"
          accessibilityLabel={navLabels.home}
          accessibilityState={{ selected: home }}
          style={[s.tab, home && s.selected]}
          hitSlop={0}
          disabled={busy}
          onPress={() => tap(onHome)}
        >
          <Ionicons
            name={home ? 'home' : 'home-outline'}
            size={23}
            color={forest}
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={navLabels.create}
          style={s.add}
          hitSlop={0}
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
          style={[s.tab, !home && s.selected]}
          hitSlop={0}
          disabled={busy}
          onPress={() => tap(onCreator)}
        >
          <Ionicons
            name={home ? 'people-outline' : 'people'}
            size={26}
            color={forest}
          />
        </Pressable>
      </BlurView>
    </View>
  );
}

const s = StyleSheet.create({
  bar: {
    position: 'absolute',
    bottom: 9,
    width: '90%',
    maxWidth: 368,
    alignSelf: 'center',
    borderRadius: 36,
    backgroundColor: '#FFFDF982',
    shadowColor: '#07261C',
    shadowOpacity: 0.17,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 5 },
    elevation: 7,
  },
  row: {
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    padding: 7,
    gap: 6,
    borderRadius: 36,
    borderColor: '#FFFFFFEA',
    borderWidth: 1,
    backgroundColor: Platform.OS === 'ios' ? '#FFFDF959' : '#FFFDF9F2',
  },
  tab: {
    flex: 1,
    minWidth: 48,
    height: 48,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: { backgroundColor: '#DDEBCB' },
  add: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 48,
    paddingHorizontal: 16,
    borderRadius: 25,
    backgroundColor: forest,
    maxWidth: '57%',
  },
  label: {
    flexShrink: 1,
    color: '#FFFDF9',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: -0.25,
  },
});

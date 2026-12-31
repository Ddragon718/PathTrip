import { colors } from '../lib/appearance';
import { useMemo, useRef, useState, type ComponentProps } from 'react';
import { Linking, Modal, Platform, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import type { PinStart } from '../../shared/mapPin';
import { attributionUrl } from '../../shared/routeDisplay';
import { AppPressable as Pressable } from './AppPressable';
import { TravelMap, type MapCamera } from './TravelMap';

type Props = ComponentProps<typeof TravelMap>;

export function ExpandableMap(props: Props) {
  const [expanded, setExpanded] = useState<{
    camera?: MapCamera | undefined;
  } | null>(null);
  const pending = useRef<PinStart | null>(null);
  const close = () => setExpanded(null);
  const afterClose = () => {
    const start = pending.current;
    pending.current = null;
    if (start) props.onStartPin?.(start);
  };
  // WKWebView may cancel DOM pointer events as soon as the map starts tracking a touch.
  const cameraRef = useRef<MapCamera | undefined>(undefined);
  const hold = useMemo(
    () =>
      Gesture.LongPress()
        .minDuration(500)
        .maxDistance(10)
        .numberOfPointers(1)
        .runOnJS(true)
        .onTouchesDown((event, manager) => {
          if (event.numberOfTouches > 1) manager.fail();
        })
        .onStart(() => setExpanded({ camera: cameraRef.current })),
    []
  );
  return (
    <>
      <GestureDetector gesture={hold}>
        <View collapsable={false}>
          <TravelMap
            {...props}
            onCamera={(view) => {
              cameraRef.current = view;
            }}
            onExpand={(camera) => setExpanded({ camera })}
          />
        </View>
      </GestureDetector>
      <Modal
        visible={!!expanded}
        onDismiss={afterClose}
        presentationStyle="fullScreen"
        supportedOrientations={['portrait', 'landscape']}
        animationType="fade"
        onRequestClose={close}
      >
        <SafeAreaProvider>
          {expanded && (
            <FullMap
              {...props}
              initialCamera={expanded.camera}
              onSelectPlace={
                props.onSelectPlace
                  ? (id) => {
                      close();
                      props.onSelectPlace?.(id);
                    }
                  : undefined
              }
              close={close}
              onStartPin={
                props.onStartPin
                  ? (start) => {
                      pending.current = start;
                      close();
                      if (Platform.OS !== 'ios') afterClose();
                    }
                  : undefined
              }
            />
          )}
        </SafeAreaProvider>
      </Modal>
    </>
  );
}

function FullMap({ close, ...props }: Props & { close: () => void }) {
  const inset = useSafeAreaInsets();
  return (
    <View
      style={[
        s.page,
        {
          paddingBottom: inset.bottom,
          paddingLeft: inset.left,
          paddingRight: inset.right,
        },
      ]}
    >
      <TravelMap {...props} fill />
      <View
        pointerEvents="box-none"
        style={[
          s.row,
          {
            top: inset.top + 10,
            left: inset.left + 14,
            right: inset.right + 14,
          },
        ]}
      >
        <Text style={s.label}>
          {props.paths?.length ? '추천 동선' : '담은 장소'} ·{' '}
          {props.points.length}곳
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="전체 지도 닫기"
          style={s.close}
          onPress={close}
        >
          <Ionicons name="close" size={25} color={colors.ink} />
        </Pressable>
      </View>
      {!!props.paths?.length && (
        <Text
          accessibilityRole="link"
          onPress={() => void Linking.openURL(attributionUrl)}
          style={s.source}
        >
          © OpenStreetMap 기여자
        </Text>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.paper },
  row: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    color: colors.paper,
    backgroundColor: colors.ink,
    fontWeight: '700',
    paddingVertical: 12,
    paddingHorizontal: 17,
    borderRadius: 24,
    overflow: 'hidden',
  },
  close: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.paper,
    shadowColor: colors.ink,
    shadowOpacity: 0.22,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  source: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    fontSize: 12,
    textAlign: 'right',
    textDecorationLine: 'underline',
    color: colors.text,
  },
});

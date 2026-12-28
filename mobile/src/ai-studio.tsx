import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Modal, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useSharedValue, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import { coverPhoto, type Product } from './api';
import { GradientFill } from './gradient';
import { MotionPress as Pressable, Reveal, useReducedMotion } from './motion';

export function StudioArt() {
  return <View pointerEvents="none" style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants">
    <GradientFill horizontal colors={['#102966', '#1959C3', '#4534A3']} />
    <Svg width="100%" height="100%" viewBox="0 0 430 330" preserveAspectRatio="none">
      <Path d="M-20 6Q142 115 451 11V-15H0Z" fill="#6AA5FF" opacity={.17}/>
      <Path d="M76 -4L-40 295H220L180 0Z" fill="#58CFFF" opacity={.14}/>
      <Path d="M365 -10L458 269H222L273 -10Z" fill="#BC8AFF" opacity={.22}/>
      <Ellipse cx={208} cy={289} rx={295} ry={62} fill="#83D7FF" opacity={.15}/>
      <Ellipse cx={215} cy={267} rx={155} ry={21} fill="#DEEFFF" opacity={.18}/>
      <Ellipse cx={215} cy={261} rx={142} ry={18} stroke="#B4EBFF" strokeWidth={1} fill="#63CFFF" opacity={.42}/>
      <Path d="M-10 231C125 341 362 261 450 84M-30 180Q151 379 460 144" stroke="#BBE9FF" strokeWidth={1} opacity={.33} fill="none"/>
      <Path d="M67 94Q67 110 81 110Q67 110 67 126Q67 110 53 110Q67 110 67 94M375 171Q375 179 383 179Q375 179 375 187Q375 179 367 179Q375 179 375 171" fill="#FFDC8B"/>
      <Path d="M349 51Q349 64 361 64Q349 64 349 77Q349 64 337 64Q349 64 349 51" fill="#B6FAFF"/>
      <Circle cx={80} cy={90} r={2} fill="#ACF7FF" /><Circle cx={332} cy={49} r={2} fill="#FFE09A"/>
    </Svg>
  </View>;
}

export function StudioRack({ items, compare, open }: { items: Product[]; compare: boolean; open: (url: string) => void }) {
  const cards = compare ? [items[0], items[1]] : items;
  return <View style={s.stage}>
    {!items.length && !compare ? <View style={s.empty}>
      <Ionicons name="shirt-outline" color="white" size={44}/>
      <Text style={s.prompt}>Chọn trang phục bên dưới để bắt đầu</Text>
    </View> : cards.map((item, i) => {
      const src = item && coverPhoto(item);
      return <Reveal key={item?.id ?? i} enabled distance={8} zoom={.965}
        style={[s.frame, cards.length === 1 && s.solo, !item && s.missing]}>
        <Pressable disabled={!src} onPress={() => src && open(src)} accessibilityRole="button"
          accessibilityLabel={item ? 'Phóng to ' + item.name : 'Chọn thêm một mẫu'} style={s.fill}>
          {src ? <Image source={src} style={s.fill} contentFit="contain" cachePolicy="memory-disk" /> :
            <View style={s.empty}><Ionicons name="add-circle-outline" size={28} color="white" /><Text style={s.prompt}>Chọn thêm mẫu</Text></View>}
          {(compare || cards.length > 1) && <Text style={s.letter}>{compare ? 'AB'[i] : i + 1}</Text>}
        </Pressable>
      </Reveal>;
    })}
  </View>;
}

// Pan the clip and counter-translate the photo, keeping both images stationary.
export function StudioZoom({ after, before, close, personal }: {
  after: string; before?: string; close: () => void; personal?: boolean;
}) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const ratio = useSharedValue(before ? .5 : 0);
  const start = useSharedValue(0);
  const pan = usePanGesture({
    enabled: !!before, activeOffsetX: [-5, 5],
    onActivate: () => { start.set(ratio.get()); },
    onUpdate: e => { ratio.set(Math.max(0, Math.min(1, start.get() + e.translationX / width))); },
  });
  const clip = useAnimatedStyle(() => ({ transform: [{ translateX: (ratio.get() - 1) * width }] }));
  const inside = useAnimatedStyle(() => ({ transform: [{ translateX: (1 - ratio.get()) * width }] }));
  const handle = useAnimatedStyle(() => ({ transform: [{ translateX: ratio.get() * width }] }));
  return <Modal visible onRequestClose={close} animationType={reduced ? 'none' : 'fade'}>
    <GestureHandlerRootView style={[s.zoom, { paddingTop: Math.max(8, insets.top), paddingBottom: Math.max(18, insets.bottom) }]}>
      <View style={s.top}>
        <Text style={s.title}>{before ? 'Đối chiếu ảnh' : 'Xem toàn màn hình'}</Text>
        <Pressable accessibilityLabel="Đóng ảnh" onPress={close} style={s.close}><Ionicons name="close" size={24} color="white" /></Pressable>
      </View>
      <GestureDetector gesture={pan}>
        <View style={s.photos}>
          <Image source={after} style={s.fill} cachePolicy="none" contentFit="contain"/>
          {before && <>
            <Animated.View style={[s.photos, s.fill, clip]}>
              <Animated.View style={[s.fill, inside]}>
                <Image source={before} style={s.fill} cachePolicy="none" contentFit="contain"/>
              </Animated.View>
            </Animated.View>
            <Animated.View style={[s.handle, handle]}>
              <View style={s.knob}><Ionicons name="swap-horizontal" size={24} color="#1747BB" /></View>
            </Animated.View>
          </>}
        </View>
      </GestureDetector>
      {!!before && <View style={s.top}>
        {[personal ? 'Ảnh gốc' : 'Sản phẩm', 'Kéo so sánh', 'Mặc thử'].map((label, i) =>
          <Pressable key={label} style={s.control} onPress={() => ratio.set(withTiming(1 - i / 2, { duration: reduced ? 0 : 180 }))}>
            <Text style={s.prompt}>{label}</Text>
          </Pressable>)}
      </View>}
    </GestureHandlerRootView>
  </Modal>;
}

const s = StyleSheet.create({
  stage: { flex: 1, flexDirection: 'row', gap: 9, paddingHorizontal: 15, paddingTop: 46, paddingBottom: 62, justifyContent: 'center', alignItems: 'center' },
  frame: { flex: 1, height: '94%', maxWidth: 190, borderRadius: 19, borderWidth: 3, borderColor: 'white', backgroundColor: 'white',
    overflow: 'hidden', boxShadow: '0 12px 25px #030E483D' },
  solo: { height: '100%', maxWidth: 224, borderRadius: 20 },
  missing: { borderWidth: 1, borderStyle: 'dashed', borderColor: '#ABCDFF', backgroundColor: '#051A6533' },
  fill: { ...StyleSheet.absoluteFill },
  letter: { position: 'absolute', left: 5, top: 5, borderRadius: 8, backgroundColor: '#102561E6', overflow: 'hidden', color: 'white', paddingHorizontal: 8, paddingVertical: 4, fontWeight: '800' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  prompt: { fontSize: 13, fontWeight: '600', color: 'white', textAlign: 'center' },
  zoom: { flex: 1, backgroundColor: '#071332' },
  photos: { flex: 1, overflow: 'hidden', backgroundColor: '#071332' },
  top: { paddingHorizontal: 16, paddingVertical: 8, gap: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  close: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  title: { color: 'white', fontSize: 18, fontWeight: '700' },
  handle: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 2, backgroundColor: 'white', justifyContent: 'center', alignItems: 'center' },
  knob: { backgroundColor: 'white', width: 40, height: 40, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  control: { flex: 1, paddingVertical: 13, borderRadius: 16, backgroundColor: '#173364' },
});

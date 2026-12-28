import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { GradientFill } from './gradient';
import { useMotionLoop, useReducedMotion } from './motion';

export function Skeleton({ kind = 'rows' }: { kind?: 'rows' | 'grid' | 'product' }) {
  const reduced = useReducedMotion();
  const sweep = useMotionLoop(1250);
  const { width } = useWindowDimensions();
  const light = useAnimatedStyle(() => ({ transform: [{ translateX: -145 + (width + 145) * sweep.get() }] }));

  return <View accessible accessibilityLabel="Đang tải" accessibilityState={{ busy: true }} style={s.clip}>
    {kind === 'product' && <View style={[s.block, { height: Math.min(width, 490) }]} />}
    <View style={kind === 'grid' ? s.grid : s.rows}>
      {Array.from({ length: kind === 'grid' ? 4 : 3 }, (_, i) =>
        <View key={i} style={[s.item, kind === 'grid' ? s.card : s.row]}>
          {kind !== 'product' && <View style={[s.block, kind === 'grid' ? s.cover : s.square]} />}
          <View style={s.copy}>
            <View style={[s.block, s.line]} />
            <View style={[s.block, s.short]} />
          </View>
        </View>)}
    </View>
    {!reduced && <Animated.View pointerEvents="none" style={[s.light, light]}>
      <GradientFill horizontal colors={['#FFFFFF00', '#FFFFFFAA', '#FFFFFF00']} />
    </Animated.View>}
  </View>;
}

const s = StyleSheet.create({
  clip: { width: '100%', overflow: 'hidden' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10, padding: 8 },
  rows: { gap: 8, paddingVertical: 8 },
  item: { backgroundColor: '#FFF', borderRadius: 11, gap: 10, padding: 10 },
  card: { width: '49%' },
  row: { flexDirection: 'row', alignItems: 'center' },
  copy: { flex: 1, gap: 10, minHeight: 33 },
  block: { borderRadius: 6, backgroundColor: '#E5ECF5' },
  line: { height: 12, width: '86%' },
  short: { height: 11, width: '52%' },
  square: { width: 72, height: 72 },
  cover: { width: '100%', aspectRatio: 1 },
  light: { position: 'absolute', top: 0, bottom: 0, left: 0, width: 142 },
});

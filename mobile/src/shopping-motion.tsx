import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useEffect, useLayoutEffect, useRef, type ComponentRef, type ReactNode, type RefObject } from 'react';
import {
  StyleSheet, Text, View,
  type StyleProp, type TextStyle, type ViewStyle,
} from 'react-native';
import Animated, {
  cancelAnimation, FadeOut, interpolate, LinearTransition, useAnimatedStyle, useSharedValue, withSpring, withTiming,
} from 'react-native-reanimated';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import { scheduleOnRN } from 'react-native-worklets';
import { easeMove, easeOut, MotionPress as Pressable, useChangePhase, useReducedMotion } from './motion';
import { projectedDistance } from './motion-math';

type Anchor = RefObject<ComponentRef<typeof View> | null>;

export function CartFlight({ image, source, target, layer }: { image: string; source: Anchor; target: Anchor; layer: Anchor }) {
  const flight = useSharedValue(0);
  const arc = useSharedValue({ x: 0, y: 0, dx: 0, dy: 0 });
  const reduced = useReducedMotion();
  useLayoutEffect(() => {
    if (reduced) return;
    const parent = layer.current?.getBoundingClientRect();
    const from = source.current?.getBoundingClientRect();
    const to = target.current?.getBoundingClientRect();
    if (!parent || !from || !to || !from.width || !to.width) return;
    const x = from.left + from.width / 2, y = from.top + from.height / 2;
    arc.set({ x: x - parent.left, y: y - parent.top,
      dx: to.left + to.width / 2 - x, dy: to.top + to.height / 2 - y });
    flight.set(withTiming(1, { duration: 285, easing: easeMove }));
    return () => cancelAnimation(flight);
  }, [reduced, source, target, layer, arc, flight]);

  const fly = useAnimatedStyle(() => {
    const p = flight.get(), line = arc.get();
    return {
      opacity: interpolate(p, [0, .08, .87, 1], [0, 1, 1, 0]),
      transform: [
        { translateX: line.x - 24 + line.dx * p * (.25 + .75 * p) },
        { translateY: line.y - 24 + line.dy * p },
        { scale: 1 - .54 * p },
      ],
    };
  });
  return <View pointerEvents="none" style={s.layer}>
    {!reduced && <Animated.View style={[s.thumb, fly]}>
      <Image source={image} contentFit="cover" cachePolicy="memory-disk" style={StyleSheet.absoluteFill} />
    </Animated.View>}
  </View>;
}

export function CartBadge({ count, style, delay = 0 }: { count: number; style: StyleProp<TextStyle>; delay?: number }) {
  const phase = useChangePhase(count, 180, delay, count > 0);
  const badge = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(phase.get(), [0, .62, 1], [1, 1.22, 1]) }],
  }));
  return count > 0 ? <Animated.Text style={[style, badge]}>{count > 99 ? '99+' : count}</Animated.Text> : null;
}

export function FeedbackToast({ message, onClose, top }: { message: string; onClose: () => void; top: number }) {
  const reduced = useReducedMotion();
  const show = useSharedValue(reduced ? 1 : 0);
  const shift = useSharedValue(0);
  const start = useSharedValue(0);
  const close = useRef(onClose);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useLayoutEffect(() => { close.current = onClose; }, [onClose]);
  function clearTimer() { clearTimeout(timer.current); }
  function dismiss() { clearTimer(); close.current(); }
  function arm() {
    clearTimer();
    timer.current = setTimeout(() => {
      show.set(withTiming(0, { duration: 135, easing: easeOut }, done => {
        if (done) scheduleOnRN(dismiss);
      }));
    }, 2300);
  }
  useEffect(() => {
    show.set(withTiming(1, { duration: 180, easing: easeOut }));
    arm();
    return () => { clearTimer(); cancelAnimation(show); cancelAnimation(shift); };
  }, [show, shift]);

  const pan = usePanGesture({
    minDistance: 9,
    onActivate: () => {
      scheduleOnRN(clearTimer);
      cancelAnimation(shift);
      start.set(shift.get());
      show.set(1);
    },
    onUpdate: e => { shift.set(start.get() + e.translationX); },
    onDeactivate: e => {
      const end = shift.get() + projectedDistance(e.velocityX);
      if (!e.canceled && (Math.abs(end) > 70 || e.translationY + projectedDistance(e.velocityY) < -50)) {
        show.set(withTiming(0, { duration: 125, easing: easeOut }, done => {
          if (done) scheduleOnRN(dismiss);
        }));
      } else {
        shift.set(withSpring(0, { duration: 400, dampingRatio: .8, velocity: e.velocityX }));
        scheduleOnRN(arm);
      }
    },
  });
  const move = useAnimatedStyle(() => ({
    opacity: show.get() * (1 - Math.min(.55, Math.abs(shift.get()) / 360)),
    transform: [{ translateY: reduced ? 0 : -16 * (1 - show.get()) }, { translateX: reduced ? 0 : shift.get() }],
  }));
  return <GestureDetector gesture={pan}><Animated.View style={[s.toast, { top }, move]}>
    <Ionicons name="checkmark-circle" size={19} color="#74E8BB" />
    <Text accessibilityLiveRegion="polite" style={s.message}>{message}</Text>
    <Pressable hitSlop={10} accessibilityRole="button" accessibilityLabel="Đóng thông báo" onPress={dismiss}>
      <Ionicons name="close" size={17} color="#FFFFFF" />
    </Pressable>
  </Animated.View></GestureDetector>;
}

const reflow = LinearTransition.duration(200).easing(easeOut);
const fade = FadeOut.duration(140);
export function SwipeCartRow({ children, style, editing, busy, remove, name }: {
  children: ReactNode; style: StyleProp<ViewStyle>; editing: boolean; busy: boolean; remove: () => void; name: string;
}) {
  const scroll = useRef<SwipeableMethods>(null);
  const reduced = useReducedMotion();
  useEffect(() => { scroll.current?.reset(); }, [editing]);
  return <Animated.View layout={reduced ? undefined : reflow} exiting={reduced ? undefined : fade}>
    <Swipeable ref={scroll} childrenContainerStyle={s.lineSurface} enabled={!editing && !busy} rightThreshold={39}
      dragOffsetFromRight={-14} overshootRight={false} overshootLeft={false}
      renderRightActions={editing ? undefined : () => (
        <Pressable accessibilityRole="button" accessibilityLabel={'Xóa ' + name}
          disabled={busy} onPress={() => {
            if (reduced) scroll.current?.reset();
            else scroll.current?.close();
            remove();
          }} style={s.remove}>
          <Ionicons name="trash-outline" size={21} color="white" />
          <Text style={s.removeText}>Xóa</Text>
        </Pressable>
      )}>
      <View style={style}>{children}</View>
    </Swipeable>
  </Animated.View>;
}

const s = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, zIndex: 10 },
  thumb: { position: 'absolute', left: 0, top: 0, width: 48, height: 48, borderWidth: 2, borderColor: '#2875FF',
    borderRadius: 24, overflow: 'hidden', backgroundColor: '#E6F1FF', elevation: 6 },
  toast: { alignSelf: 'center', position: 'absolute', maxWidth: '93%', zIndex: 11, flexDirection: 'row', gap: 9,
    alignItems: 'center', borderRadius: 15, backgroundColor: '#142949', padding: 13, elevation: 4 },
  message: { flexShrink: 1, color: 'white', fontSize: 14, lineHeight: 19 },
  lineSurface: { backgroundColor: '#FFFFFF' },
  remove: { width: 78, justifyContent: 'center', alignItems: 'center', gap: 5, backgroundColor: '#CC2549' },
  removeText: { color: 'white', fontSize: 13, fontWeight: '600' },
});

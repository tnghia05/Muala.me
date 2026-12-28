import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useIsFocused } from 'expo-router';
import {
  AccessibilityInfo, AppState, Pressable, StyleSheet, View,
  type PressableProps, type StyleProp, type TextProps, type ViewStyle,
} from 'react-native';
import Animated, {
  cancelAnimation, cubicBezier, Easing, interpolate, useAnimatedStyle, useReducedMotion as useSystemMotion,
  useSharedValue, withDelay, withRepeat, withTiming, type SharedValue,
} from 'react-native-reanimated';

export const easeOut = Easing.bezier(0.23, 1, 0.32, 1);
export const easeMove = Easing.bezier(0.77, 0, 0.175, 1);
export const easeSheet = Easing.bezier(0.32, 0.72, 0, 1);
const Reduced = createContext(true);
const Foreground = createContext(true);
export const useReducedMotion = () => useContext(Reduced);

export function MotionProvider({ children }: { children: ReactNode }) {
  const initial = useSystemMotion();
  const [reduced, setReduced] = useState(initial);
  const [active, setActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const change = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    const app = AppState.addEventListener('change', state => setActive(state === 'active'));
    return () => { change.remove(); app.remove(); };
  }, []);
  return <Reduced.Provider value={reduced}><Foreground.Provider value={active}>{children}</Foreground.Provider></Reduced.Provider>;
}

// A hidden tab or a backgrounded app should never spend frames on a decorative loop.
export function useMotionLoop(duration: number, enabled = true, reverse = false) {
  const active = useContext(Foreground);
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const phase = useSharedValue(0);
  useEffect(() => {
    phase.set(0);
    if (active && focused && enabled && !reduced) {
      phase.set(withRepeat(withTiming(1, { duration, easing: reverse ? easeMove : Easing.linear }), -1, reverse));
    }
    return () => cancelAnimation(phase);
  }, [active, focused, enabled, reduced, phase, duration, reverse]);
  return phase;
}

const NativePress = Animated.createAnimatedComponent(Pressable);
const pressCurve = cubicBezier(0.23, 1, 0.32, 1);

// Preserve Pressable semantics, including TalkBack, nested controls and cancelled presses.
export function MotionPress({ style, onPressIn, onPressOut, depth = .97, row, ...props }: PressableProps & {
  depth?: number; row?: boolean;
}) {
  const reduced = useReducedMotion();
  const [down, setDown] = useState(false);
  const pressed = down && !props.disabled;
  const base = typeof style === 'function' ? style({ pressed }) : style;
  const highlight = reduced || row || props.accessibilityRole === 'tab';
  return <NativePress pressRetentionOffset={16} {...props}
    onPressIn={e => { setDown(true); onPressIn?.(e); }}
    onPressOut={e => { setDown(false); onPressOut?.(e); }}
    style={[base, highlight ? pressed && s.highlight : {
      transitionProperty: 'transform', transitionDuration: 120, transitionTimingFunction: pressCurve,
      transform: [{ scale: pressed ? Math.max(.97, depth) : 1 }],
    }]} />;
}

// Recycle the same shared value on a rapid second action. Restored data starts at rest.
export function useChangePhase(value: string | number | boolean, duration = 160, delay = 0, enabled = true) {
  const reduced = useReducedMotion();
  const phase = useSharedValue(1);
  const previous = useRef(value);
  useEffect(() => {
    const changed = previous.current !== value;
    previous.current = value;
    if (reduced || !enabled || !changed) { phase.set(1); return; }
    phase.set(0);
    phase.set(withDelay(delay, withTiming(1, { duration, easing: easeOut })));
    return () => cancelAnimation(phase);
  }, [phase, reduced, value, enabled, delay, duration]);
  return phase;
}

export function Reveal({ children, style, accessibilityViewIsModal, delay = 0, distance = 9, zoom = 1, enabled = true, duration = 200 }: {
  children: ReactNode; style?: StyleProp<ViewStyle>; accessibilityViewIsModal?: boolean; delay?: number; distance?: number; zoom?: number; enabled?: boolean; duration?: number;
}) {
  const reduced = useReducedMotion();
  const phase = useSharedValue(reduced || !enabled ? 1 : 0);
  useEffect(() => {
    if (reduced || !enabled) { phase.set(1); return; }
    phase.set(withDelay(delay, withTiming(1, { duration, easing: easeOut })));
    return () => cancelAnimation(phase);
  }, [phase, duration, delay, reduced, enabled]);
  const show = useAnimatedStyle(() => {
    const p = phase.get();
    return { opacity: p, transform: [
      { translateY: (1 - p) * distance }, { scale: 1 - (1 - p) * (1 - Math.max(.9, zoom)) },
    ] };
  });
  return <Animated.View accessibilityViewIsModal={accessibilityViewIsModal} style={[style, show]}>{children}</Animated.View>;
}

function Spark({ index, phase }: { index: number; phase: SharedValue<number> }) {
  const angle = 2 * Math.PI * index / 7;
  const style = useAnimatedStyle(() => {
    const p = phase.get(), r = 7 + 13 * p;
    return { opacity: interpolate(p, [0, .45, 1], [0, 1, 0]),
      transform: [{ translateX: r * Math.cos(angle) }, { translateY: r * Math.sin(angle) }] };
  });
  return <Animated.View style={[s.particle, style]} />;
}

export function Pulse({ children, active, burst, stamp, delay = 0 }: {
  children: ReactNode; active: boolean | number; burst?: boolean; stamp?: boolean; delay?: number;
}) {
  const reduced = useReducedMotion();
  const phase = useChangePhase(active, burst ? 275 : 180, delay, !!active);
  const [spark, setSpark] = useState(false);
  const previous = useRef(active);
  useEffect(() => {
    const changed = previous.current !== active;
    previous.current = active;
    if (reduced || !burst || !changed || !active) { setSpark(false); return; }
    setSpark(true);
    const timer = setTimeout(() => setSpark(false), 300 + delay);
    return () => clearTimeout(timer);
  }, [burst, active, reduced, delay]);
  const style = useAnimatedStyle(() => {
    const p = phase.get();
    return { transform: [{ scale: stamp ? 1.15 - .15 * p : interpolate(p, [0, .68, 1], [.92, 1.13, 1]) },
      { rotate: (stamp ? (p - 1) * 8 : 0) + 'deg' }] };
  });
  return <View style={s.center} pointerEvents="none">
    <Animated.View style={style}>{children}</Animated.View>
    {spark && Array.from({ length: 7 }, (_, i) => <Spark key={i} index={i} phase={phase} />)}
  </View>;
}

// Move the confirmed amount, never interpolate the price itself.
export function RollingText({ children, style, ...rest }: TextProps & { children: string }) {
  const phase = useChangePhase(children, 160);
  const roll = useAnimatedStyle(() => ({
    opacity: .6 + .4 * phase.get(), transform: [{ translateY: 6 * (1 - phase.get()) }],
  }));
  return <Animated.Text {...rest} style={[style, roll]}>{children}</Animated.Text>;
}

const s = StyleSheet.create({
  highlight: { opacity: .82 },
  center: { alignItems: 'center', justifyContent: 'center' },
  particle: { position: 'absolute', width: 4, height: 4, borderRadius: 2, backgroundColor: '#F43F69' },
});

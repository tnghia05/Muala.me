import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import Animated, { cubicBezier, interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { GradientFill } from './gradient';
import { RollingText, useMotionLoop, useReducedMotion } from './motion';

const switchIcon = {
  transitionProperty: 'all',
  transitionDuration: 140,
  transitionTimingFunction: cubicBezier(0.23, 1, 0.32, 1),
} as const;

// Keep both glyphs in the same touch target as the arrow hands off to Stop.
export function SendGlyph({ pending, enabled }: { pending: boolean; enabled: boolean }) {
  const reduced = useReducedMotion();
  const transition = !reduced && switchIcon;
  return <>
    <GradientFill horizontal colors={enabled || pending ? ['#115AF4', '#4D3BDE'] : ['#D9E6FF', '#DDDFFF']} />
    <Animated.View style={[s.glyph, transition, { opacity: pending ? 0 : 1, transform: [{ translateY: pending ? -17 : 0 }] }]}>
      <Ionicons name="arrow-up" size={23} color={enabled || pending ? '#FFFFFF' : '#5B71AC'} />
    </Animated.View>
    <Animated.View style={[s.glyph, transition, { opacity: pending ? 1 : 0, transform: [{ translateY: pending ? 0 : 10 }] }]}>
      <Ionicons name="stop" size={17} color="#FFFFFF" />
    </Animated.View>
  </>;
}

// This layer only exists during a request. A single phase drives the glint and the light trail.
export function ReplyActivity() {
  const phase = useMotionLoop(1650);
  const star = useAnimatedStyle(() => {
    const glow = interpolate(phase.get(), [0, .18, .52, 1], [0, 1, 0, 0]);
    return { opacity: .78 + .22 * glow, transform: [{ scale: 1 + .18 * glow }, { rotate: (glow * 10) + 'deg' }] };
  });
  const sweep = useAnimatedStyle(() => ({
    transform: [{ translateX: `${phase.get() * 200 - 100}%` as const }],
  }));
  return <>
    <Animated.View style={star}><Ionicons name="sparkles" size={14} color="#5863ED" /></Animated.View>
    <View style={s.track}>
      <Animated.View style={[StyleSheet.absoluteFill, sweep]}>
        <GradientFill horizontal colors={[
          { offset: '0%', color: '#59CCFF', opacity: 0 }, '#59CCFF', '#4358F5', '#AA81FF',
          { offset: '100%', color: '#AA81FF', opacity: 0 },
        ]} />
      </Animated.View>
    </View>
  </>;
}

function Dot({ phase, index }: { phase: SharedValue<number>; index: number }) {
  const reduced = useReducedMotion();
  const style = useAnimatedStyle(() => {
    const p = interpolate(phase.get() - index * .13, [0, .28, .63], [0, 1, 0], 'clamp');
    return { opacity: reduced ? .4 + index * .3 : .32 + .68 * p,
      transform: [{ translateY: reduced ? 0 : -3 * p }, { scale: reduced ? 1 : .92 + .14 * p }] };
  });
  return <Animated.View style={[s.dot, {backgroundColor: ['#1570F7', '#514CDE', '#8841CD'][index]}, style]} />;
}

function TypingDots() {
  const phase = useMotionLoop(1050);
  return <View style={s.dots} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
    {[0, 1, 2].map(i => <Dot key={i} phase={phase} index={i} />)}
  </View>;
}

export function ChatProgress({ label }: { label: string }) {
  return <View style={s.bubble} accessible accessibilityLabel={label} accessibilityLiveRegion="polite">
    <TypingDots />
    <RollingText style={s.label} textBreakStrategy="balanced" lineBreakStrategyIOS="standard">
      {label.replace('Google Search', 'Google\u00a0Search')}
    </RollingText>
  </View>;
}

const s = StyleSheet.create({
  glyph: { ...StyleSheet.absoluteFill, justifyContent: 'center', alignItems: 'center' },
  track: { flex: 1, height: 2, marginHorizontal: 5, borderRadius: 1, backgroundColor: '#496ED31F', overflow: 'hidden' },
  bubble: { flexDirection: 'row', alignSelf: 'stretch', alignItems: 'center',
    gap: 11, minHeight: 62, paddingVertical: 10, paddingHorizontal: 15, backgroundColor: '#FFFFFF',
    borderRadius: 19, borderTopLeftRadius: 6, borderWidth: 1, borderColor: '#D6E5FC',
    boxShadow: '0 4px 14px #194BA010' },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { height: 7, width: 7, backgroundColor: '#315EE7', borderRadius: 4 },
  label: { flexShrink: 1, color: '#354C77', fontSize: 13.5, lineHeight: 20 },
});

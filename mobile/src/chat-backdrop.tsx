import { memo, useId } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { GradientFill } from './gradient';

type SkyProps = { phase: SharedValue<number> };
const turn = 2 * Math.PI;
const decoration = {
  pointerEvents: 'none',
  importantForAccessibility: 'no-hide-descendants',
  accessibilityElementsHidden: true,
} as const;

function Glint({ phase, position, offset }: SkyProps & { position: ViewStyle; offset: number }) {
  const shimmer = useAnimatedStyle(() => {
    const angle = turn * phase.get();
    const light = .5 + .5 * Math.sin(3 * angle + offset);
    return {
      opacity: .46 + .54 * light,
      transform: [
        { translateX: 5 * Math.sin(angle + offset) },
        { translateY: 3 * Math.sin(2 * angle + offset) },
        { scale: .82 + .29 * light },
        { rotate: (light * 24 - 12) + 'deg' },
      ],
    };
  });
  return <Animated.View style={[s.glint, position, shimmer]}>
    <Svg width="100%" height="100%" viewBox="0 0 20 20">
      <Circle cx="10" cy="10" r="9" fill="#FFFFFF" opacity={.12} />
      <Path d="M10 1Q11 9 19 10Q11 11 10 19Q9 11 1 10Q9 9 10 1" fill="#FFFFFF" />
    </Svg>
  </Animated.View>;
}

// Move fixed vector layers on the UI thread. The gradient and the header controls stay still.
export const ChatSky = memo(function ChatSky({ phase }: SkyProps) {
  const id = 'chat' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const drift = useAnimatedStyle(() => {
    const angle = turn * phase.get();
    return { transform: [{ translateX: 17 * Math.sin(angle) }, { translateY: 3 * Math.sin(2 * angle) }] };
  });
  const streak = useAnimatedStyle(() => {
    // Travel along the crest once per cycle. At rest and across the loop seam the trail is hidden.
    const t = interpolate(phase.get(), [.09, .30], [0, 1], 'clamp');
    return {
      opacity: interpolate(t, [0, .22, .73, 1], [0, .93, .93, 0]),
      transform: [{ translateX: `${31 * t}%` as const }, { translateY: `${-120 * t}%` as const }],
    };
  });

  return <View {...decoration} style={s.clip}>
    <GradientFill horizontal colors={['#102D92', '#114ED4', '#3448DF', '#572AC2']} />
    <Svg width="100%" height="100%" viewBox="0 0 428 90" preserveAspectRatio="none">
      <Path d="M190 100C324 22 376 41 456 109V80C389 3 302 40 190 100Z" fill="#E6AAFF" opacity={.25} />
      <Path d="M173 96C261 77 337 -21 448 74M260 110Q371 39 431 95" fill="none" stroke="#BCD8FF" opacity={.56} />
      <Circle cx="223" cy="22" r="1.6" fill="#fff" opacity={.85} />
      <Circle cx="242" cy="72" r="1.5" fill="#FFE9A8" />
      <Circle cx="174" cy="59" r="1.3" fill="#FFF" opacity={.7} />
    </Svg>
    <Animated.View style={[s.ribbon, drift]}>
      <Svg width="100%" height="100%" viewBox="-20 -6 468 102" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={id} x1="0" y1="1" x2="1" y2="0">
            <Stop stopColor="#3B82FF" stopOpacity=".05" />
            <Stop offset=".48" stopColor="#71F4FF" stopOpacity=".6" />
            <Stop offset="1" stopColor="#B3ABFF" stopOpacity=".1" />
          </LinearGradient>
        </Defs>
        <Path d="M-26 65C55 91 117 133 241 55S379 -23 460 -8V-40C286 -17 254 11 190 56S39 65 -26 35Z" fill={'url(#' + id + ')'} opacity={.65} />
        <Path d="M91 94C224 95 243 -13 386 -9" fill="none" stroke="#A2EFFA" strokeOpacity={.56} strokeWidth={1.1} />
        <Path d="M136 103C251 74 301 -17 460 17L460 73C369 -7 304 55 221 90Z" fill={'url(#' + id + ')'} />
      </Svg>
    </Animated.View>
    <Animated.View style={[StyleSheet.absoluteFill, streak]}>
      <Svg width={80} height={48} viewBox="0 0 80 48" style={s.comet}>
        <Path d="M0 47Q34 37 72 6Q48 31 0 47" fill="#9CEEFF" />
        <Path d="M24 36L72 5Q53 23 24 36" fill="#FFFFFF" />
        <Circle cx="72" cy="6" r="6" fill="#B9FCFF" opacity={.33} />
        <Circle cx="72" cy="6" r="2.6" fill="#FFF" />
      </Svg>
    </Animated.View>
    <Glint phase={phase} position={s.skyStar} offset={.7} />
    <Glint phase={phase} position={s.smallStar} offset={3.8} />
  </View>;
});

// Clip to the chat viewport. Keep the large center clear and animate only the two edge bands.
export const ChatBackdrop = memo(function ChatBackdrop({ phase }: SkyProps) {
  const upper = useAnimatedStyle(() => {
    const angle = turn * phase.get();
    return { transform: [{ translateX: -22 * Math.sin(angle) }, { translateY: 8 * Math.sin(angle * 2) }] };
  });
  const lower = useAnimatedStyle(() => {
    const angle = turn * phase.get();
    return { transform: [{ translateX: 22 * Math.sin(angle) }, { translateY: -10 * Math.sin(angle) }] };
  });

  return <View {...decoration} style={s.clip}>
    <GradientFill colors={['#D5E7FF', '#EEF4FF', '#F4F6FF', '#E7EEFF']} />
    <Animated.View style={[s.band, s.top, upper]}>
      <Svg width="100%" height="100%" viewBox="0 0 480 230" preserveAspectRatio="none">
        <Path d="M0 0H480V145C337 36 236 132 0 85Z" fill="#8CDFFF" opacity={.34} />
        <Path d="M0 0H480V44C360 13 122 190 0 224Z" fill="#F5FAFF" opacity={.56} />
        <Path d="M0 221Q252 79 480 32M0 118C197 89 336 -18 480 131" stroke="#FFF" strokeWidth={1.2} fill="none" opacity={.82} />
        <Circle cx="155" cy="51" r="2" fill="#FFF" />
        <Circle cx="60" cy="117" r="1.8" fill="#7CB0FF" opacity={.65} />
      </Svg>
    </Animated.View>
    <Animated.View style={[s.band, s.bottom, lower]}>
      <Svg width="100%" height="100%" viewBox="0 0 480 270" preserveAspectRatio="none">
        <Path d="M0 48Q274 260 480 11V270H0Z" fill="#B9B5FF" opacity={.21} />
        <Path d="M0 220C230 229 329 89 480 152V270H0Z" fill="#8BCBFF" opacity={.13} />
        <Path d="M40 270C294 98 312 281 480 90" fill="none" stroke="#FFF" strokeWidth={1.4} opacity={.84} />
      </Svg>
    </Animated.View>
    <Glint phase={phase} position={s.leftStar} offset={2.1} />
    <Glint phase={phase} position={s.rightStar} offset={5.3} />
  </View>;
});

const s = StyleSheet.create({
  clip: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  ribbon: { position: 'absolute', top: -6, bottom: -6, left: -20, right: -20 },
  comet: { position: 'absolute', left: '45%', top: '106%', marginLeft: -72, marginTop: -6 },
  glint: { position: 'absolute', width: 18, height: 18 },
  skyStar: { left: '44%', top: '34%' },
  smallStar: { left: '61%', top: '64%', width: 13, height: 13 },
  band: { position: 'absolute', left: -30, right: -30 },
  top: { top: -12, height: '37%' },
  bottom: { bottom: -14, height: '41%' },
  leftStar: { left: '9%', top: '6%', width: 22, height: 22 },
  rightStar: { right: '7%', bottom: '32%' },
});

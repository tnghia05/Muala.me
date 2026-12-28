import { memo, useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

export const homeCanvas = '#EFF5FF';

const decorative = {
  pointerEvents: 'none',
  importantForAccessibility: 'no-hide-descendants',
  accessibilityElementsHidden: true,
} as const;

type Phase = Pick<SharedValue<number>, 'get'>;
const turn = 2 * Math.PI;

function Silk({ id }: { id: string }) {
  return (
    <LinearGradient id={id} x1="0%" y1="0%" x2="100%" y2="0%">
      <Stop offset="0%" stopColor="#37DBFF" />
      <Stop offset="46%" stopColor="#2983FF" />
      <Stop offset="100%" stopColor="#AD83FF" />
    </LinearGradient>
  );
}

// Animate the cached SVG layers, leaving the gradient at the join and all touch targets stationary.
export const HomeBackdrop = memo(function HomeBackdrop({ phase, pinned = false }: { phase: Phase; pinned?: boolean }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const drift = useAnimatedStyle(() => {
    const angle = turn * phase.get();
    return {
      transform: [
        { translateX: (pinned ? -10 : 14) * Math.sin(angle) },
        { translateY: pinned ? 0 : 3 * Math.sin(2 * angle) },
      ],
    };
  });

  return (
    <View {...decorative} style={pinned ? StyleSheet.absoluteFill : styles.waves}>
      <Svg width="100%" height="100%" viewBox={pinned ? '0 0 450 71' : '0 0 450 368'} preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={`sky${id}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor="#102FA2" />
            <Stop offset="43%" stopColor="#115CE0" />
            <Stop offset="72%" stopColor="#3144D7" />
            <Stop offset="100%" stopColor="#4521AD" />
          </LinearGradient>
        </Defs>
        <Rect width="450" height="100%" fill={`url(#sky${id})`} />
        {pinned ? (
          <Path d="M0 0H322Q218 48 0 67Z" fill="#061B86" opacity={0.36} />
        ) : (
          <G>
            <Defs>
              <Silk id={`silk${id}`} />
              <LinearGradient id={`dawn${id}`} x1="0%" y1="0%" x2="0%" y2="100%">
                <Stop offset="0%" stopColor="#589CFF" />
                <Stop offset="78%" stopColor="#C6DEFF" />
                <Stop offset="100%" stopColor={homeCanvas} />
              </LinearGradient>
            </Defs>
            <Path d="M0 117C123 175 251 17 450 81V207H0Z" fill="#101B91" opacity={0.32} />
            <Path d="M0 138C159 247 313 61 450 98V185C283 120 184 270 0 155Z" fill="#568CFF" opacity={0.23} />
            <Path d="M0 172Q135 225 327 137Q410 98 450 117V130Q413 109 324 149Q150 226 0 182Z" fill="#C1E4FF" opacity={0.1} />
            <Path d="M0 173C109 237 312 206 450 174V368H0Z" fill={`url(#silk${id})`} />
            <Path d="M0 193C124 153 267 262 450 182V368H0Z" fill={`url(#dawn${id})`} />
          </G>
        )}
      </Svg>
      <Animated.View style={[styles.ribbon, pinned ? styles.bar : styles.band, drift]}>
        <Svg width="100%" height="100%" viewBox={pinned ? '0 0 450 71' : '0 0 450 155'} preserveAspectRatio="none">
          <Defs><Silk id={`light${id}`} /></Defs>
          {pinned ? (
            <G>
              <Path d="M48 0H315Q191 50 0 67V58Q149 39 197 0Z" fill={`url(#light${id})`} opacity={0.55} />
              <Path d="M13 60Q150 42 204 0" fill="none" stroke="#88EAFF" strokeOpacity={0.55} />
              <Path d="M218 0Q379 2 450 57V16Q401 0 358 0Z" fill="#938DFF" opacity={0.36} />
            </G>
          ) : (
            <G>
              <Path d="M0 39C159 96 234 -2 450 17V111C286 34 132 173 0 92Z" fill={`url(#light${id})`} opacity={0.31} />
              <Path d="M0 66C99 175 276 4 450 40V89C220 27 130 207 0 108Z" fill={`url(#light${id})`} opacity={0.75} />
              <Path d="M0 86C108 189 276 3 450 61" fill="none" stroke="#95EDFF" strokeOpacity={0.65} />
            </G>
          )}
        </Svg>
      </Animated.View>
      {!pinned && <WaveGlint phase={phase} />}
    </View>
  );
});

function WaveGlint({ phase }: { phase: Phase }) {
  const glimmer = useAnimatedStyle(() => {
    const angle = turn * phase.get();
    return {
      opacity: .74 + .26 * Math.cos(3 * angle),
      transform: [{ translateX: 5 * Math.sin(2 * angle) }, { translateY: -1.5 * Math.sin(angle) }],
    };
  });
  return (
    <Animated.View style={[styles.glint, glimmer]}>
      <Svg width="100%" height="100%" viewBox="0 166 450 45" preserveAspectRatio="none">
        <Path d="M0 178Q88 212 159 195M321 204Q396 191 450 179" stroke="#E1F8FF" strokeWidth={1.3} fill="none" />
        <Path d="M16 179l1.4 4 4 1.4-4 1.4-1.4 4-1.4-4-4-1.4 4-1.4Z" fill="#FFE7A2" />
      </Svg>
    </Animated.View>
  );
}

function BagStars({ phase, right = false }: { phase: Phase; right?: boolean }) {
  const twinkle = useAnimatedStyle(() => {
    const angle = turn * phase.get();
    const shine = right ? -Math.sin(4 * angle) : Math.sin(3 * angle);
    return {
      opacity: .74 + .26 * shine,
      transform: [{ translateY: -1.6 * shine }, { scale: 1 + .2 * shine }],
    };
  });
  return (
    <Animated.View style={[StyleSheet.absoluteFill, right ? styles.east : styles.west, twinkle]}>
      <Svg width="100%" height="100%" viewBox="0 0 110 40">
        <Path fill="#FFF5B8" d={right
          ? 'M86 18Q87 23 92 24Q87 25 86 30Q85 25 80 24Q85 23 86 18'
          : 'M30 6Q31 12 37 13Q31 14 30 20Q29 14 23 13Q29 12 30 6'} />
        <Path fill="#ACF1FF" d={right
          ? 'M98 9l1 3 3 1-3 1-1 3-1-3-3-1 3-1Z'
          : 'M16 19l1 2 2 1-2 1-1 2-1-2-2-1 2-1Z'} />
      </Svg>
    </Animated.View>
  );
}

// The illustration fits only the space left over after the address and saved count.
export const HomeBag = memo(function HomeBag({ phase }: { phase: Phase }) {
  return (
    <View {...decorative} style={styles.space}>
      <View style={styles.art}>
        <Svg width="100%" height="100%" viewBox="0 0 110 40">
          <Path d="M2 32Q56 23 92 4Q60 26 2 32" fill="#FFE298" />
          <Path d="M19 36Q61 28 78 17Q64 29 19 36" fill="#7CDBFF" />
          <G transform="rotate(12 57 20)">
            <Path d="M44 12H67L72 31L66 34H44Q41 34 42 31Z" fill="#F19119" />
            <Path d="M44 12H66L68 31Q68 33 66 33H43Q41 33 41 31Z" fill="#FFCC56" />
            <Path d="M44 12H66L66.5 17Q52 16 42 26Z" fill="#FFE592" />
            <Path d="M49 15V11A6 6 0 0 1 61 11V15" fill="none" stroke="white" strokeWidth={2.6} strokeLinecap="round" />
            <Path d="M51 19L59 27M59 19L51 27" stroke="#1743B9" strokeWidth={3.4} strokeLinecap="round" />
          </G>
        </Svg>
        <BagStars phase={phase} />
        <BagStars phase={phase} right />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  // The top half tracks the shortcut strip. The lower half fades behind the banners.
  waves: { ...StyleSheet.absoluteFill, bottom: '-100%', overflow: 'hidden' },
  // Extra width keeps the ribbon ends outside the viewport at both extremes.
  ribbon: { position: 'absolute', top: 0, left: -16, right: -16 },
  bar: { height: '100%' },
  band: { height: '42%' },
  glint: { position: 'absolute', top: '45%', height: '12.25%', left: -6, right: -6 },
  space: { flex: 1, alignSelf: 'stretch', marginLeft: -4 },
  art: { position: 'absolute', left: '10%', right: 0, top: -2, height: 40 },
  west: { transformOrigin: '27% 32%' },
  east: { transformOrigin: '78% 60%' },
});

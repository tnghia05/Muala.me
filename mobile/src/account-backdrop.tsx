import { memo, useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Circle, Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';
import { GradientFill } from './gradient';
import { useMotionLoop } from './motion';

export const accountCanvas = '#EFF4FF';
export const accountSky = ['#102E9F', '#1153D8', '#303DD1', '#4523AD'];

const decoration = {
  pointerEvents: 'none',
  importantForAccessibility: 'no-hide-descendants',
  accessibilityElementsHidden: true,
} as const;

// The lower half extends behind the first card, independent of the number of order rows.
export const AccountBackdrop = memo(function AccountBackdrop() {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const phase = useMotionLoop(10800);
  const drift = useAnimatedStyle(() => {
    const angle = phase.get() * 2 * Math.PI;
    return { transform: [{ translateX: 12 * Math.sin(angle) }, { translateY: 2 * Math.sin(2 * angle) }] };
  });
  const glint = useAnimatedStyle(() => {
    const angle = phase.get() * 2 * Math.PI;
    return { opacity: .87 + .13 * Math.cos(3 * angle),
      transform: [{ translateX: 3 * Math.sin(angle) }, { translateY: -1.2 * Math.sin(2 * angle) }] };
  });

  return (
    <View {...decoration} style={s.sky}>
      <GradientFill horizontal colors={accountSky} />
      <Svg width="100%" height="100%" viewBox="0 0 450 234" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={`wash${id}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#87B8FF" />
            <Stop offset="46%" stopColor="#E0EAFF" />
            <Stop offset="100%" stopColor={accountCanvas} />
          </LinearGradient>
          <LinearGradient id={`rim${id}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor="#72E7FF" />
            <Stop offset="50%" stopColor="#4C8DFF" />
            <Stop offset="100%" stopColor="#BBA4FF" />
          </LinearGradient>
        </Defs>
        <Path d="M0 12C55 69 160 110 302 40Q397 -6 450 11V108H0Z" fill="#5984FF" opacity={.24} />
        <Path d="M0 32Q74 94 208 70T450 61V149H0Z" fill="#081C83" opacity={.33} />
        <Path d="M0 90C142 172 272 71 450 97V234H0Z" fill={`url(#rim${id})`} />
        <Path d="M0 105C159 156 264 87 450 113V234H0Z" fill={`url(#wash${id})`} />
        <Path d="M0 101C144 153 287 81 450 109" stroke="#E5F6FF" strokeWidth={1.2} fill="none" opacity={.8} />
      </Svg>
      <Animated.View style={[s.ribbons, drift]}>
        <Svg width="100%" height="100%" viewBox="0 0 450 124" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id={`silk${id}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor="#3AD9FF" />
              <Stop offset="45%" stopColor="#4486FF" />
              <Stop offset="100%" stopColor="#BB8AFF" />
            </LinearGradient>
          </Defs>
          <Path d="M0 9C63 116 227 119 340 53Q401 22 450 40V56Q405 41 334 67C214 140 44 115 0 53Z"
            fill={`url(#silk${id})`} opacity={.63} />
          <Path d="M0 45C100 119 245 92 335 65Q407 43 450 51" stroke="#9DEBFF" strokeWidth={1.2} fill="none" opacity={.58} />
          <Path d="M0 80Q108 124 286 70Q389 40 450 65V83Q396 65 283 93Q95 132 0 88Z"
            fill={`url(#silk${id})`} opacity={.85} />
          <Path d="M0 86Q113 130 289 79T450 76" stroke="#D4EEFF" fill="none" opacity={.52} />
        </Svg>
      </Animated.View>
      <Animated.View style={[s.star, glint]}>
        <Svg width="100%" height="100%" viewBox="0 0 104 22">
          <Path d="M0 13Q43 17 82 8Q59 18 0 13" fill="#FFD57B" />
          <Path d="M25 16Q65 17 79 13Q61 20 25 16" fill="#98EEFF" />
          <G transform="rotate(13 82 10)">
            <Path d="M82 1L85 7 92 8 87 13 88 20 82 16.5 76 20 77 13 72 8 79 7Z" fill="#FFB62F" />
            <Path d="M82 1L85 7 92 8 82 11 72 8 79 7Z" fill="#FFF1A5" />
            <Path d="M82 1V11L76 20 77 13 72 8 79 7Z" fill="#FFDC5E" />
            <Path d="M82 11L88 20 82 16.5Z" fill="#F08A1B" />
          </G>
          <Path d="M58 3Q59 7 63 8Q59 9 58 13Q57 9 53 8Q57 7 58 3M99 10L100 13 103 14 100 15 99 18 98 15 95 14 98 13Z" fill="#FFF9D5" />
          <Circle cx="44" cy="10" r="1.3" fill="#97E9FF" />
        </Svg>
      </Animated.View>
    </View>
  );
});

export const AvatarHalo = memo(function AvatarHalo() {
  return <View style={s.halo} {...decoration}>
    <Svg width={64} height={64} viewBox="0 0 64 64">
      <Circle cx="32" cy="32" r="28" stroke="#C9EEFF" strokeOpacity={.49} fill="#82D7FF" fillOpacity={.23} />
      <Path d="M6 22A28 28 0 0 1 46 8M58 42A28 28 0 0 1 23 59" stroke="#9BFAFF" strokeWidth={1.6} strokeLinecap="round" fill="none" />
      <Path d="M12 5Q13 11 19 12Q13 13 12 19Q11 13 5 12Q11 11 12 5" fill="#FFF1AE" />
      <Circle cx="54" cy="49" r="2.5" fill="#FFE175" />
    </Svg>
  </View>;
});

export const CampaignBackdrop = memo(function CampaignBackdrop() {
  return <View {...decoration} style={StyleSheet.absoluteFill}>
    <Svg width="100%" height="100%" viewBox="0 0 430 124" preserveAspectRatio="none">
      <Path d="M0 55Q47 89 156 40T388 0H0Z" fill="#38BEFF" opacity={.16} />
      <Path d="M0 90Q46 73 96 95T244 124H0Z" fill="#071872" opacity={.2} />
      <Path d="M155 0Q259 80 430 8V0Z" fill="#BB92FF" opacity={.23} />
      <Path d="M200 0Q294 68 432 9" stroke="#C6D7FF" opacity={.48} fill="none" />
      <Path d="M300 0Q390 14 430 92V0Z" fill="#F590FF" opacity={.22} />
      <Path d="M326 0Q408 18 430 71" stroke="#FFC0F5" opacity={.68} fill="none" />
      <Path d="M374 6Q375 16 385 17Q375 18 374 28Q373 18 363 17Q373 16 374 6" fill="#FFE285" />
      <Path d="M347 18L348 23 353 24 348 25 347 30 346 25 341 24 346 23Z" fill="#ABEFFF" />
      <Circle cx="394" cy="12" r="2" fill="white" />
      <Circle cx="126" cy="46" r="1.6" fill="#AFF7FF" />
      <Path d="M16 66L17 71 22 72 17 73 16 78 15 73 10 72 15 71Z" fill="#ADEBFF" />
      <Path d="M413 83L414 88 419 89 414 90 413 95 412 90 407 89 412 88Z" fill="#F7C0FF" />
    </Svg>
  </View>;
});

const s = StyleSheet.create({
  sky: { ...StyleSheet.absoluteFill, bottom: '-100%', overflow: 'hidden' },
  ribbons: { position: 'absolute', left: -15, right: -15, top: 0, height: '53%' },
  star: { position: 'absolute', top: 0, right: 94, width: 104, height: 22 },
  halo: { position: 'absolute', left: -8, top: '50%', marginTop: -32 },
});

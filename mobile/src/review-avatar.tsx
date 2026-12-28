import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';

// The public API only provides a display name. Keep the same illustration across pages.
const themes = [
  ['#DAF1FF', '#9BC8FF', '#3471CB'],
  ['#FEE3F2', '#FFB2C1', '#D56883'],
  ['#EAE5FF', '#C4B1FF', '#8460D8'],
  ['#FFEED5', '#FFBF73', '#E77B2F'],
  ['#DAF8EF', '#82DFCC', '#078C83'],
  ['#FFEDCC', '#F4CA86', '#A9663F'],
];
const ink = '#202F4E';

export const ReviewAvatar = memo(function ReviewAvatar({ name }: { name: string }) {
  let seed = 7;
  for (const c of name) seed = (Math.imul(seed, 31) + c.charCodeAt(0)) >>> 0;
  const [bg, fur, accent] = themes[seed % themes.length];
  const kind = Math.floor(seed / themes.length) % 3;
  const cat = kind === 0;
  const rabbit = kind === 1;
  return <View style={[s.clip, { backgroundColor: bg }]} accessible={false}>
    <Svg width={42} height={42} viewBox="0 0 64 64">
      <G rotation={seed % 2 ? -7 : 7} origin="32,32">
        <Ellipse cx={32} cy={68} rx={23} ry={17} fill={accent} />
        {cat ? <Path d="M9 33 Q7 8 13 10 L30 20 L37 20 L52 10 Q58 9 55 33 Z" fill={fur} />
          : rabbit ? <>
            <Ellipse cx={21} cy={18} rx={7.5} ry={17} rotation={-12} origin="21,18" fill="white" />
            <Ellipse cx={43} cy={18} rx={7.5} ry={17} rotation={12} origin="43,18" fill="white" />
            <Path d="M20 10 L23 22 M44 10 L41 22" stroke={fur} strokeWidth={6} strokeLinecap="round" />
          </> : <>
            <Circle cx={15} cy={20} r={10} fill={fur} /><Circle cx={49} cy={20} r={10} fill={fur} />
            <Circle cx={15} cy={20} r={5.5} fill={accent} /><Circle cx={49} cy={20} r={5.5} fill={accent} />
          </>}
        <Path d="M6 39 C6 24 17 16 32 16 S58 24 58 39 Q58 56 32 56 Q6 56 6 39" fill={rabbit ? 'white' : fur} />
        {cat && <Path d="M30 16 L32 22 L34 16 M24 17 L26 21 L27 16 M37 16 L38 21 L40 17" fill={accent} />}
        {!rabbit && <Ellipse cx={32} cy={43} rx={12} ry={9} fill="#FFFFFF" opacity={0.78} />}
        <Ellipse cx={15} cy={42} rx={4} ry={2.5} fill="#F38088" opacity={0.64} />
        <Ellipse cx={49} cy={42} rx={4} ry={2.5} fill="#F38088" opacity={0.64} />
        {[22, 42].map(x => <G key={x}>
          <Ellipse cx={x} cy={35} rx={2.6} ry={3.5} fill={ink} />
          <Circle cx={x - .7} cy={34} r={.85} fill="#FFF" />
        </G>)}
        <Path d="M29 39 Q32 37 35 39 Q32 44 29 39" fill={ink} />
        <Path d="M27 43 Q29 46 32 42 Q35 46 37 43" stroke={ink} strokeWidth={1.6} strokeLinecap="round" fill="none" />
      </G>
    </Svg>
  </View>;
});

const s = StyleSheet.create({
  clip: { height: 42, width: 42, borderRadius: 21, overflow: 'hidden' },
});

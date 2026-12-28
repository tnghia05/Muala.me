import { memo, useId } from 'react';
import { Reveal } from './motion';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

// A wrapped MIXI parcel and a stamped check. Only shown for confirmed payments.
export const PaidParcel = memo(function PaidParcel() {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const paint = (key: string) => 'url(#' + id + key + ')';
  return (
    <Reveal distance={9} zoom={.96} style={{ width: 220, height: 126 }}>
    <Svg width={220} height={126} viewBox="0 0 220 126" accessible={false}>
      <Defs>
        <LinearGradient id={id + 'box'} x2="22%" y2="100%">
          <Stop stopColor="#63BAFF" /><Stop offset=".5" stopColor="#2580FF" /><Stop offset="1" stopColor="#0C50E1" />
        </LinearGradient>
        <LinearGradient id={id + 'side'} x2="75%" y2="90%">
          <Stop stopColor="#257BFF" /><Stop offset="1" stopColor="#0831B7" />
        </LinearGradient>
        <LinearGradient id={id + 'lid'} x2="100%" y2="80%">
          <Stop stopColor="#D7F5FF" /><Stop offset="1" stopColor="#52B4FF" />
        </LinearGradient>
        <LinearGradient id={id + 'tape'} x2="28%" y2="100%">
          <Stop stopColor="#FFDF62" /><Stop offset="1" stopColor="#FF9711" />
        </LinearGradient>
      </Defs>
      <Ellipse cx={113} cy={114} rx={61} ry={6} fill="#408CF6" opacity={.12} />
      <Ellipse cx={110} cy={66} rx={93} ry={30} rotation={-13} origin="110,66" fill="none" stroke="#FFF" strokeWidth={1.8} opacity={.9} />
      <Path d="M35 34q1 10 10 11-9 1-10 11-1-10-10-11 9-1 10-11M181 68q1 6 7 7-6 1-7 7-1-6-7-7 6-1 7-7" fill="#FFAC10" />
      <Path d="M160 17q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9M45 80q1 6 6 7-5 1-6 7-1-6-6-7 5-1 6-7" fill="#4A93FF" />
      <Circle cx={187} cy={44} r={3.5} fill="#4CDCC0" />
      <Circle cx={53} cy={22} r={3} fill="#70AAFF" />
      <G transform="rotate(-8 105 66)">
        <Path d="M61 42h90v48q0 6-6 8l-31 12q-5 2-10 0L66 96q-5-2-5-7Z" fill={paint('side')} />
        <Path d="M61 42l48 16v53l-5-1-38-14q-5-2-5-7Z" fill={paint('box')} />
        <Path d="M58 38l46 16q5 2 10 0l40-15v12q0 3-4 5l-36 13q-5 2-10 0L62 54q-4-1-4-5Z" fill="#163ED1" opacity={.45} />
        <Path d="M58 37l51 17v13L61 50q-3-1-3-4Z" fill="#4199FF" />
        <Path d="M109 54l45-16v10q0 3-4 4l-41 15Z" fill="#2261EC" />
        <Path d="M60 35l39-14q5-2 10 0l43 15q5 2 0 4l-39 14q-4 2-9 0L60 39q-4-2 0-4" fill={paint('lid')} />
        <Path d="M77 29l13-5 50 18-13 5Z" fill="#FFB316" />
        <Path d="M127 47l13-5v14l-13 5Z" fill="#F68B0D" />
        <Path d="M78 45l47-18 14 5-47 18Z" fill="#FFE17B" />
        <Path d="M78 45l14 5v23l-7-7-7 2Z" fill={paint('tape')} />
        <Path d="M106 37C88 39 77 29 82 20c5-10 20-3 24 17ZM106 37c2-19 15-29 22-21 9 11-5 22-22 21Z"
          stroke="#F39710" strokeWidth={7} fill="none" />
        <Path d="M106 35C88 37 77 27 82 18c5-10 20-3 24 17ZM106 35c2-19 15-29 22-21 9 11-5 22-22 21Z"
          stroke={paint('tape')} strokeWidth={6} fill="none" />
        <Rect x={99} y={29} width={15} height={12} rx={5} fill="#FFB418" />
        <Path d="M73 79q7 15 23 9" stroke="white" strokeWidth={3.7} strokeLinecap="round" fill="none" />
      </G>
    </Svg>
    <Reveal distance={0} delay={115} zoom={.9} style={{ position: 'absolute', left: 117, top: 64 }}>
      <Svg width={52} height={52} viewBox="117 64 52 52" accessible={false}>
        <Defs>
        <LinearGradient id={id + 'tick'} x2="38%" y2="100%">
          <Stop stopColor="#34E3B0" /><Stop offset="1" stopColor="#00A777" />
        </LinearGradient>
        </Defs>
      <Circle cx={143} cy={90} r={26} fill="white" />
      <Circle cx={143} cy={90} r={22} fill={paint('tick')} />
      <Path d="M133 90l7 7 14-15" fill="none" stroke="white" strokeLinecap="round" strokeLinejoin="round" strokeWidth={5} />
      </Svg>
    </Reveal>
    </Reveal>
  );
});

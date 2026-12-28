import { memo, useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { Mixi } from './chat-welcome';

// Keep the storefront wordmark available during a cold start without a network request.
export const MixiWordmark = memo(function MixiWordmark() {
  return <Svg width={100} height={32} viewBox="0 0 206 64" fill="none" accessible accessibilityLabel="MIXI">
    <G strokeWidth={14} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M14 52V14L41 37L68 14V52 M94 14V52 M186 24V52" stroke="#1269FF" />
      <Path d="M120 14L160 52" stroke="#FF8900" />
      <Path d="M135 28.5L145 38" stroke="#CE6011" opacity={.32} />
      <Path d="M160 14L120 52" stroke="#FFBD08" />
    </G>
    <Circle cx={186} cy={10.5} r={5.5} fill="#FFAC00" />
  </Svg>;
});

function Shine({ x, y, scale = 1, color = '#FFFFFF' }: { x: number; y: number; scale?: number; color?: string }) {
  return <Path transform={'translate(' + x + ' ' + y + ') scale(' + scale + ')'}
    fill={color} d="M0 -10 Q1 -1 9 0 Q1 1 0 10 Q-1 1 -9 0 Q-1 -1 0 -10" />;
}

export const WelcomeArt = memo(function WelcomeArt({ width, register }: { width: number; register: boolean }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const fill = (key: string) => 'url(#' + id + key + ')';
  const size = width / 360;
  return <View style={{ width, height: 190 * size }} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants">
    <Svg width="100%" height="100%" viewBox="0 0 360 190" style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id={id + 'ticket'} x2="100%" y2="100%">
          <Stop stopColor="#FFDF75" /><Stop offset="50%" stopColor="#FFB31B" /><Stop offset="100%" stopColor="#FF7824" />
        </LinearGradient>
        <LinearGradient id={id + 'heart'} x2="80%" y2="100%">
          <Stop stopColor="#FF9BBD" /><Stop offset="100%" stopColor="#FF456A" />
        </LinearGradient>
      </Defs>
      <Ellipse cx={181} cy={113} rx={118} ry={76} fill="white" opacity={.3} />
      <Ellipse cx={179} cy={109} rx={158} ry={51} rotation={-14} origin="179,109" stroke="white" strokeWidth={1.6} fill="none" opacity={.9} />
      <Ellipse cx={188} cy={173} rx={110} ry={10} fill="#4785EB" opacity={.15} />
      <Shine x={33} y={95} scale={.8} />
      <Shine x={320} y={47} color="#FFAF0E" scale={.85} />
      <Shine x={95} y={120} color="#4CC4FA" scale={.65} />
      <Circle cx={271} cy={30} r={3} fill="#92B8FF" />
      <Circle cx={52} cy={138} r={3.6} fill="#FFBB36" />
      <Circle cx={326} cy={102} r={4.5} fill="#679CF9" />
      <G transform="rotate(-22 76 74)">
        <Path d="M53 54H99Q105 54 105 60V67C96 67 96 79 105 79V86Q105 92 99 92H53Q47 92 47 86V79C56 79 56 67 47 67V60Q47 54 53 54" fill="#EA781C" />
        <Path d="M53 51H99Q105 51 105 57V64C96 64 96 76 105 76V83Q105 89 99 89H53Q47 89 47 83V76C56 76 56 64 47 64V57Q47 51 53 51" fill={fill('ticket')} />
        <Path d="M55 53H97M91 57V84" stroke="#FFF0B7" strokeWidth={1.5} strokeDasharray="3 3" />
        <G stroke="#FFF" strokeWidth={3} fill="none" strokeLinecap="round">
          <Circle cx={66} cy={64} r={3.2} /><Circle cx={79} cy={76} r={3.2} />
          <Path d="M66 78L79 62" />
        </G>
      </G>
      <G transform="rotate(17 280 68)">
        <Path d="M280 87C263 76 256 67 260 57C264 48 274 48 280 55C286 48 296 48 300 57C304 67 297 76 280 87" fill={fill('heart')} />
        <Path d="M265 61Q267 55 272 56" fill="none" stroke="white" strokeWidth={3} strokeLinecap="round" opacity={.8} />
      </G>
      <Path d="M117 105L142 95H232L250 111L228 147H128Z" fill="#184ED2" />
    </Svg>
    <View style={{ position: 'absolute', top: -2 * size, left: 99 * size, transform: [{ rotate: register ? '-15deg' : '-3deg' }] }}>
      <Mixi size={162 * size} />
    </View>
    <Svg width="100%" height="100%" viewBox="0 0 360 190" style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id={id + 'bag'} x1="10%" x2="75%" y2="100%">
          <Stop stopColor="#53BBFF" /><Stop offset="50%" stopColor="#2079FF" /><Stop offset="100%" stopColor="#1643D6" />
        </LinearGradient>
        <LinearGradient id={id + 'box'} x2="100%" y2="100%">
          <Stop stopColor="#FFE88B" /><Stop offset="100%" stopColor="#FF9A15" />
        </LinearGradient>
      </Defs>
      <Path d="M115 105L135 98L151 165L123 171Z" fill="#175AE8" />
      <Path d="M234 106L246 99L257 167L231 174Z" fill="#153DB6" />
      <Path d="M115 105Q116 101 122 102L242 102Q248 102 246 108L239 169Q239 176 231 176H130Q123 176 122 169Z" fill={fill('bag')} />
      <Path d="M120 105L241 105" stroke="#90DAFF" strokeWidth={2.5} strokeLinecap="round" />
      <Path d="M130 119L135 162" stroke="#FFF" opacity={.18} strokeWidth={3} strokeLinecap="round" />
      {[153, 207].map(x => <Circle key={x} cx={x} cy={120} r={5} fill="#1039B5" />)}
      <Path d="M153 123C155 161 205 161 207 123" fill="none" stroke="#073EB2" strokeWidth={6} strokeLinecap="round" opacity={.5} />
      <Path d="M153 120C155 158 205 158 207 120" fill="none" stroke="#FFF" strokeWidth={5} strokeLinecap="round" />
      <G transform="rotate(8 262 150)">
        <Path d="M260 129C228 123 243 102 254 116L261 126L268 112C281 101 293 123 260 129" fill="none" stroke="#FF8228" strokeWidth={6} strokeLinecap="round" />
        <Rect x={232} y={129} width={58} height={45} rx={6} fill={fill('box')} />
        <Rect x={232} y={133} width={58} height={9} fill="#E78414" opacity={.5} />
        <Rect x={228} y={125} width={66} height={13} rx={4} fill="#FFD34D" />
        <Path d="M231 127H290" stroke="#FFF2AD" strokeWidth={2} />
        <Rect x={254} y={125} width={13} height={49} fill="#FF8228" />
        <Rect x={254} y={125} width={13} height={13} fill="#FF9B42" />
      </G>
      <Shine x={76} y={146} scale={1.3} />
      <Shine x={225} y={122} scale={.72} />
      <Shine x={304} y={129} scale={.72} />
    </Svg>
  </View>;
});

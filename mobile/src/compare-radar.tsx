import { MotionPress as Pressable } from './motion';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polygon, Text as SvgText } from 'react-native-svg';
import { colors } from './ui';

export const series = ['#225AE8', '#C04D0F', '#007864'];
export interface RadarData {
  radarAxes: string[];
  radarAxisLabels: Record<string, string>;
  products: { id: string; name: string; radarScores: Record<string, number> }[];
}

export function CompareRadar({ data }: { data: RadarData }) {
  const [focus, setFocus] = useState<number>();
  const { radarAxes: axes, products } = data;
  if (axes.length < 3 || products.some((p) => !p.radarScores)) return null;
  function point(index: number, size: number) {
    const angle = 2 * Math.PI * index / axes.length;
    return { x: 175 + size * Math.sin(angle), y: 126 - size * Math.cos(angle) };
  }
  function points(score: (key: string) => number) {
    return axes.map((axis, i) => {
      const { x, y } = point(i, Math.max(0, Math.min(100, score(axis) || 0)) * .85);
      return x + ',' + y;
    }).join(' ');
  }
  return <View>
    {products.length > 1 && <View style={s.legend}>
      {products.map((p, index) => <Pressable accessibilityRole="button" accessibilityState={{ selected: focus === index }}
        key={p.id} onPress={() => setFocus(focus === index ? undefined : index)}
        style={[s.chip, focus === index && { borderColor: series[index], backgroundColor: series[index] + '0D' }]}>
        <View style={[s.dot, { backgroundColor: series[index] }]} />
        <Text style={s.name}>Mẫu {'ABC'[index]}</Text>
      </Pressable>)}
    </View>}
    {focus != null && products[focus] && <Text style={s.focus} numberOfLines={2}>{products[focus].name}</Text>}
    <Svg width="100%" viewBox="0 0 350 254" style={{ aspectRatio: 350 / 254 }}>
      {[100, 75, 50, 25].map((level) => <Polygon key={level} points={points(() => level)}
        stroke="#D6E1F4" strokeWidth="1" fill={level === 100 ? '#F8FBFF' : 'none'} />)}
      {axes.map((key, index) => {
        const outer = point(index, 85);
        return <Line key={key} x1={175} y1={129} x2={outer.x} y2={outer.y} stroke="#D8E1F2" />;
      })}
      {products.map((p, index) => <Polygon key={p.id} points={points((axis) => p.radarScores[axis])}
        stroke={series[index]} strokeWidth={focus === index ? 3 : 2}
        fill={series[index]} fillOpacity={focus === index ? .24 : .10}
        opacity={focus == null || focus === index ? 1 : .15} />)}
      {axes.map((axis, i) => {
        const { x, y } = point(i, 122);
        const label = data.radarAxisLabels?.[axis] ?? axis;
        const px = Math.min(309, Math.max(41, x));
        return <SvgText key={axis} x={px} y={Math.max(15, y + 4)} textAnchor="middle" fontSize={label.length > 13 ? 9.5 : 11.7} fill="#273755">{label}</SvgText>;
      })}
      {products.map((p, index) => (focus == null || index === focus) && axes.map((axis, i) => {
        const score = p.radarScores[axis];
        if (score == null) return null;
        const { x, y } = point(i, Math.min(100, Math.max(score, 0)) * .85);
        return <Circle key={p.id + axis} cx={x} cy={y} r={focus === index ? 4 : 3}
          fill={series[index]} stroke="white" strokeWidth="1.2" />;
      }))}
    </Svg>
    {focus != null && products[focus] && <View style={s.scores}>
      {axes.map((axis) => <Text style={s.score} key={axis}>
        {data.radarAxisLabels?.[axis] ?? axis} <Text style={{ fontWeight: '700', color: series[focus] }}>{products[focus].radarScores[axis] ?? '—'}</Text>
      </Text>)}
    </View>}
    {products.length > 1 && <Text style={s.hint}>Điểm trên thang 100. Chạm tên mẫu để xem riêng từng tiêu chí.</Text>}
  </View>;
}

const s = StyleSheet.create({
  legend: { flexDirection: 'row', gap: 7 },
  chip: { flex: 1, borderRadius: 6, borderWidth: 1, borderColor: colors.line, flexDirection: 'row', gap: 6,
    alignItems: 'center', justifyContent: 'center', minHeight: 35 },
  dot: { height: 9, width: 9, borderRadius: 5 },
  name: { fontSize: 12, color: colors.navy, fontWeight: '600' },
  focus: { marginTop: 9, textAlign: 'center', color: colors.navy, fontSize: 12.5, lineHeight: 17 },
  hint: { fontSize: 12, lineHeight: 17, color: '#59667B', textAlign: 'center', marginTop: 7 },
  scores: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  score: { fontSize: 12, borderRadius: 4, backgroundColor: '#F4F7FD', paddingHorizontal: 6, paddingVertical: 4, color: colors.ink },
});

import { useId } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

export interface GradientStop {
  offset: string;
  color: string;
  opacity?: number;
}

export function GradientFill({
  colors: stops,
  horizontal = false,
  style,
}: {
  colors: Array<string | GradientStop>;
  horizontal?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const normalized: GradientStop[] = stops.map((entry, idx) =>
    typeof entry === 'string'
      ? { offset: `${Math.round((idx / Math.max(1, stops.length - 1)) * 100)}%`, color: entry, opacity: 1 }
      : entry,
  );
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient
            id={`g_${id}`}
            x1="0%"
            y1="0%"
            x2={horizontal ? '100%' : '0%'}
            y2={horizontal ? '0%' : '100%'}
          >
            {normalized.map((s, i) => (
              <Stop key={i} offset={s.offset} stopColor={s.color} stopOpacity={s.opacity ?? 1} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#g_${id})`} />
      </Svg>
    </View>
  );
}

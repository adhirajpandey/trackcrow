import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polygon, Polyline } from 'react-native-svg';
import { formatCurrency } from '../../lib/format';
import { pacePoints, type Pace } from '../../lib/pace';
import { colors } from '../../theme';
import { type } from '../ui';

const HEIGHT = 112;
/** Room for the line's width and the marker at the edges. */
const EDGE = 8;

/** This month's running total as a solid line, last month's as a dashed one behind it. */
export function PaceChart({
  pace,
  month,
  previousMonth,
  onPress,
}: {
  pace: Pace;
  month: string;
  previousMonth: string;
  onPress: () => void;
}) {
  const [width, setWidth] = useState(0);
  const inner = { width: Math.max(0, width - EDGE), height: HEIGHT - EDGE * 2 };
  const place = (totals: number[]) =>
    pacePoints(totals, pace, inner.width, inner.height).map(({ x, y }) => ({ x, y: y + EDGE }));
  const join = (points: { x: number; y: number }[]) => points.map(({ x, y }) => `${x},${y}`).join(' ');
  const current = place(pace.current);
  const previous = pace.previous.at(-1) ? place(pace.previous) : [];
  const today = current.at(-1);
  const base = HEIGHT - EDGE;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Spending so far in ${month}: ${formatCurrency(pace.current.at(-1) ?? 0)}.${previous.length ? ` ${previousMonth} ended at ${formatCurrency(pace.previous.at(-1) ?? 0)}.` : ''}`}
      accessibilityHint="Opens Insights"
      onPress={onPress}
      style={styles.chart}
    >
      <View style={styles.plot} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {width && today ? (
          <Svg width={width} height={HEIGHT}>
            <Line x1={0} x2={width} y1={base} y2={base} stroke={colors.line} strokeWidth={1} />
            <Polygon points={`0,${base} ${join(current)} ${today.x},${base}`} fill={colors.primary} fillOpacity={0.22} />
            {previous.length ? (
              <Polyline
                points={join(previous)}
                fill="none"
                stroke={colors.field}
                strokeWidth={2}
                strokeDasharray="4 5"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ) : null}
            <Polyline
              points={join(current)}
              fill="none"
              stroke={colors.foreground}
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <Circle cx={today.x} cy={today.y} r={6} fill={colors.primary} stroke={colors.foreground} strokeWidth={2} />
          </Svg>
        ) : null}
      </View>
      <View style={styles.axis}>
        <Text style={type.caption}>1 {month.slice(0, 3)}</Text>
        {previous.length ? <Text style={type.caption}>Dashed line: {previousMonth}</Text> : null}
        <Text style={type.caption}>{pace.days}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chart: { marginTop: 14 },
  plot: { height: HEIGHT },
  axis: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginTop: 2 },
});

import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';
import type { CategorySpend } from '../../lib/api/dashboard';
import { formatCurrency } from '../../lib/format';
import {
  chartAxisTicks,
  chartBucketTitle,
  chartScale,
  formatCompactCurrency,
  formatWholePercent,
  paymentCountLabel,
  placeCapLabels,
  scaledBarHeight,
} from '../../lib/insights-copy';
import type { Granularity, TrendBucket } from '../../lib/insights-ranges';
import { categoryVisual, colors, fonts, radii } from '../../theme';
import { CategoryMark } from '../category-mark';
import { Group, HeaderIconButton, ListRow, MARK_INSET, Panel, ripple, type } from '../ui';

const CHART_HEIGHT = 136;
const BAR_MAX_HEIGHT = 128;
const MAX_FIT_BARS = 32;
const SCROLL_SLOT_WIDTH = 22;

export function SpendingChart({
  buckets,
  granularity,
  onSelectBucket,
}: {
  buckets: TrendBucket[];
  granularity: Granularity;
  onSelectBucket: (bucket: TrendBucket) => void;
}) {
  const [width, setWidth] = useState(0);
  const fontScale = Math.max(1, useWindowDimensions().fontScale);
  const scale = chartScale(buckets.map((bucket) => bucket.totalSpend));
  const peakIndex =
    scale.max > 0
      ? buckets.findIndex((bucket) => bucket.totalSpend === scale.max)
      : Math.max(0, buckets.length - 1);
  const [chosen, setChosen] = useState<number | null>(null);
  const selected = chosen !== null && chosen < buckets.length ? chosen : peakIndex;
  const bucket = buckets[selected];

  const scrollable = buckets.length > MAX_FIT_BARS;
  const slot = width > 0 ? (scrollable ? SCROLL_SLOT_WIDTH : width / Math.max(1, buckets.length)) : 0;
  const innerWidth = scrollable ? slot * buckets.length : width;
  const barWidth = Math.max(4, Math.min(20, Math.floor(slot * 0.58)));
  const ticks = chartAxisTicks(buckets, granularity);
  const capLabels = scale.capped
    ? placeCapLabels(
        scale.cappedIndices.map((index) => {
          const label = formatCompactCurrency(buckets[index].totalSpend);
          return {
            index,
            label,
            weight: index === selected ? Infinity : buckets[index].totalSpend,
            center: (index + 0.5) * slot,
            width: Math.ceil((label.length * 7.8 + 8) * fontScale),
          };
        }),
        innerWidth,
      )
    : [];
  const capLabelHeight = Math.ceil(18 * fontScale);

  const plotContent = width > 0 ? (
    <View style={{ width: innerWidth }}>
      {scale.capped ? (
        <View
          style={[styles.capLabels, { height: capLabelHeight }]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {capLabels.map((item) => (
            <Text
              key={item.index}
              numberOfLines={1}
              style={[
                type.caption,
                styles.capLabel,
                item.index === selected && styles.capLabelSelected,
                { left: item.left, width: item.width },
              ]}
            >
              {item.label}
            </Text>
          ))}
        </View>
      ) : null}
      <View style={styles.plot}>
        {buckets.map((item, index) => {
          const isSelected = index === selected;
          const scaled = scale.bars[index];
          const hasSpend = scaled.value > 0;
          const height = scaledBarHeight(scaled, BAR_MAX_HEIGHT);
          const radius = Math.min(4, barWidth / 2, height / 2);
          const fill = isSelected
            ? colors.foreground
            : hasSpend
              ? colors.active
              : colors.well;
          return (
            <Pressable
              key={item.period}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`${chartBucketTitle(item, granularity)}, ${formatCurrency(item.totalSpend)}, ${paymentCountLabel(item.transactionCount)}`}
              onPress={() => setChosen(index)}
              style={[styles.slot, { width: slot }]}
            >
              <View
                style={{
                  width: barWidth,
                  height,
                  backgroundColor: fill,
                  borderTopLeftRadius: radius,
                  borderTopRightRadius: radius,
                }}
              >
                {scaled.capped ? (
                  <Svg
                    width={barWidth + 2}
                    height={10}
                    style={styles.barBreak}
                    pointerEvents="none"
                  >
                    <Polygon
                      points={`0,6 ${barWidth + 2},0 ${barWidth + 2},4 0,10`}
                      fill={colors.background}
                    />
                  </Svg>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.axis} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {ticks.map((tick) => {
          const isFirst = tick.index === 0;
          const isLast = tick.index === buckets.length - 1;
          const center = (tick.index + 0.5) * slot;
          const alignStyle =
            isFirst && !isLast
              ? styles.axisFirst
              : isLast && !isFirst
                ? styles.axisLast
                : { left: Math.max(0, Math.min(innerWidth - 56, center - 28)), width: 56, textAlign: 'center' as const };
          return (
            <Text key={`${tick.index}:${tick.label}`} numberOfLines={1} style={[type.caption, styles.axisLabel, alignStyle]}>
              {tick.label}
            </Text>
          );
        })}
      </View>
    </View>
  ) : null;

  return (
    <View style={styles.chartWrap}>
      <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {scrollable ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {plotContent}
          </ScrollView>
        ) : (
          plotContent
        )}
      </View>
      {bucket ? (
        <Panel tone="paper" style={styles.detail}>
          {/* The bars are narrower than a finger, so the days can also be stepped through. */}
          <HeaderIconButton
            icon={ChevronLeft}
            label={`Previous ${granularity}`}
            disabled={selected === 0}
            onPress={() => setChosen(selected - 1)}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${chartBucketTitle(bucket, granularity)}, ${formatCurrency(bucket.totalSpend)}, ${paymentCountLabel(bucket.transactionCount)}${bucket.transactionCount > 0 ? '. Open these payments' : ''}`}
            accessibilityState={{ disabled: bucket.transactionCount === 0 }}
            android_ripple={bucket.transactionCount > 0 ? ripple : undefined}
            disabled={bucket.transactionCount === 0}
            onPress={() => onSelectBucket(bucket)}
            style={styles.detailRow}
          >
            <View style={styles.detailTitle}>
              <Text style={type.strong}>{chartBucketTitle(bucket, granularity)}</Text>
              <Text style={type.muted}>{paymentCountLabel(bucket.transactionCount)}</Text>
            </View>
            <View style={styles.detailMeta}>
              <Text style={type.number}>{formatCurrency(bucket.totalSpend)}</Text>
              {bucket.transactionCount > 0 ? <Text style={type.link}>See</Text> : null}
            </View>
          </Pressable>
          <HeaderIconButton
            icon={ChevronRight}
            label={`Next ${granularity}`}
            disabled={selected === buckets.length - 1}
            onPress={() => setChosen(selected + 1)}
          />
        </Panel>
      ) : null}
    </View>
  );
}

/** "₹820 more", or nothing when there is no earlier period to compare with. */
function change(row: CategorySpend, previous: CategorySpend[] | undefined) {
  if (!previous?.length || row.category === 'Uncategorized') return null;
  const difference = Math.round(row.totalSpend - (previous.find(({ category }) => category === row.category)?.totalSpend ?? 0));
  return difference ? `${formatCurrency(Math.abs(difference))} ${difference > 0 ? 'more' : 'less'}` : 'the same';
}

export function CategoryBreakdown({
  spending,
  previous,
  onSelect,
}: {
  spending: CategorySpend[];
  /** The same categories in the period before. */
  previous?: CategorySpend[];
  onSelect: (category: string) => void;
}) {
  const sorted = [...spending].sort((a, b) => b.totalSpend - a.totalSpend);
  const total = sorted.reduce((sum, row) => sum + row.totalSpend, 0);
  const segments = sorted.filter((row) => row.totalSpend > 0);
  return (
    <View style={styles.categories}>
      {segments.length > 0 ? (
        <View
          style={styles.stackedTrack}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {segments.map((row) => (
            <View
              key={row.category}
              style={[
                styles.stackedSegment,
                { flex: row.totalSpend, backgroundColor: categoryVisual(row.category).bar },
              ]}
            />
          ))}
        </View>
      ) : null}
      <Group inset={MARK_INSET}>
        {sorted.map((row) => {
          const isUncategorized = row.category === 'Uncategorized';
          const label = isUncategorized ? 'To file' : row.category;
          const pct = formatWholePercent(row.totalSpend, total);
          const count = paymentCountLabel(row.transactionCount);
          return (
            <ListRow
              key={row.category}
              leading={<CategoryMark category={isUncategorized ? null : row.category} />}
              title={label}
              subtitle={[count, change(row, previous)].filter(Boolean).join(', ')}
              value={formatCurrency(row.totalSpend)}
              valueNote={pct}
              accessibilityLabel={`${label}, ${formatCurrency(row.totalSpend)}, ${pct}, ${[count, change(row, previous)].filter(Boolean).join(', ')}. ${isUncategorized ? 'Open payments to file' : `Open ${label} payments`}`}
              onPress={() => onSelect(row.category)}
            />
          );
        })}
      </Group>
    </View>
  );
}

const styles = StyleSheet.create({
  chartWrap: { gap: 12 },
  capLabels: { position: 'relative', marginBottom: 2 },
  capLabel: {
    position: 'absolute',
    bottom: 0,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
    color: colors.mutedForeground,
  },
  capLabelSelected: { fontFamily: fonts.semibold, color: colors.foreground },
  plot: {
    height: CHART_HEIGHT,
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderBottomWidth: 1,
    borderColor: colors.line,
  },
  slot: { height: '100%', alignItems: 'center', justifyContent: 'flex-end' },
  barBreak: { position: 'absolute', top: 12, left: -1 },
  axis: { position: 'relative', height: 22, marginTop: 4 },
  axisLabel: { position: 'absolute', top: 0, fontVariant: ['tabular-nums'] },
  axisFirst: { left: 0 },
  axisLast: { right: 0 },
  detail: { flexDirection: 'row', alignItems: 'center' },
  detailRow: {
    flex: 1,
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 4,
    paddingVertical: 12,
  },
  detailTitle: { flexShrink: 1 },
  detailMeta: { alignItems: 'flex-end' },
  categories: { gap: 12 },
  stackedTrack: {
    height: 12,
    flexDirection: 'row',
    gap: 2,
    borderRadius: radii.sm,
    overflow: 'hidden',
  },
  stackedSegment: { height: '100%' },
});

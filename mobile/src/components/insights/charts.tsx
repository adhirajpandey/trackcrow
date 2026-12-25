import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { CategorySpend } from '../../lib/api/dashboard';
import { formatCurrency } from '../../lib/format';
import {
  chartAxisTicks,
  chartBucketTitle,
  formatWholePercent,
  paymentCountLabel,
} from '../../lib/insights-copy';
import type { Granularity, TrendBucket } from '../../lib/insights-ranges';
import { categoryVisual, colors, radii } from '../../theme';
import { CategoryMark } from '../category-mark';
import { Group, HeaderIconButton, ListRow, MARK_INSET, Panel, ripple, type } from '../ui';

const CHART_HEIGHT = 144;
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
  const maximum = Math.max(0, ...buckets.map((bucket) => bucket.totalSpend));
  const peakIndex =
    maximum > 0
      ? buckets.findIndex((bucket) => bucket.totalSpend === maximum)
      : Math.max(0, buckets.length - 1);
  const [chosen, setChosen] = useState<number | null>(null);
  const selected = chosen !== null && chosen < buckets.length ? chosen : peakIndex;
  const bucket = buckets[selected];

  const scrollable = buckets.length > MAX_FIT_BARS;
  const slot = width > 0 ? (scrollable ? SCROLL_SLOT_WIDTH : width / Math.max(1, buckets.length)) : 0;
  const innerWidth = scrollable ? slot * buckets.length : width;
  const barWidth = Math.max(4, Math.min(20, Math.floor(slot * 0.58)));
  const ticks = chartAxisTicks(buckets, granularity);

  const plotContent = width > 0 ? (
    <View style={{ width: innerWidth }}>
      <View style={styles.plot}>
        {buckets.map((item, index) => {
          const isSelected = index === selected;
          const hasSpend = item.totalSpend > 0 && maximum > 0;
          const height = hasSpend
            ? Math.max(8, Math.round((item.totalSpend / maximum) * (CHART_HEIGHT - 8)))
            : 4;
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
                style={[
                  styles.bar,
                  {
                    width: barWidth,
                    height,
                    backgroundColor: fill,
                    borderTopLeftRadius: Math.min(4, barWidth / 2),
                    borderTopRightRadius: Math.min(4, barWidth / 2),
                  },
                ]}
              />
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
              accessibilityLabel={`${label}, ${formatCurrency(row.totalSpend)}, ${pct}, ${[count, change(row, previous)].filter(Boolean).join(', ')}. ${isUncategorized ? 'Open payments to file' : 'Open filtered payments'}`}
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
  plot: {
    height: CHART_HEIGHT,
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderBottomWidth: 1,
    borderColor: colors.line,
  },
  slot: { height: '100%', alignItems: 'center', justifyContent: 'flex-end' },
  bar: { minHeight: 4 },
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
  detailMeta: { flexDirection: 'row', alignItems: 'center', gap: 12 },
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

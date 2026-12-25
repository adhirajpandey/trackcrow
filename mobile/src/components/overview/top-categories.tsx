import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { CategorySpend } from '../../lib/api/dashboard';
import { categoryVisual } from '../../lib/category-visuals';
import { formatCurrency } from '../../lib/format';
import { encodeFilters } from '../../lib/transaction-filters';
import { colors, radii } from '../../theme';
import { CategoryMark } from '../category-mark';
import { Group, MARK_INSET, ripple, type } from '../ui';

const SHOWN = 4;

/** Where the month went, largest first. Payments still to file belong to the review card instead. */
export function TopCategories({
  spending,
  period,
}: {
  spending: CategorySpend[];
  period: { startDate: string; endDate: string };
}) {
  const top = spending
    .filter((row) => row.category !== 'Uncategorized')
    .sort((a, b) => b.totalSpend - a.totalSpend)
    .slice(0, SHOWN);
  const largest = top[0]?.totalSpend ?? 0;
  return (
    <Group inset={MARK_INSET}>
      {top.map((row) => (
        <Pressable
          key={row.category}
          accessibilityRole="button"
          accessibilityLabel={`${row.category}, ${formatCurrency(row.totalSpend)}, ${row.transactionCount} ${row.transactionCount === 1 ? 'payment' : 'payments'}`}
          android_ripple={ripple}
          onPress={() =>
            router.navigate({
              pathname: '/(tabs)/transactions',
              params: encodeFilters({ ...period, category: [row.category] }),
            })
          }
          style={styles.row}
        >
          <CategoryMark category={row.category} />
          <View style={styles.body}>
            <View style={styles.line}>
              <Text style={[type.strong, styles.name]} numberOfLines={1}>
                {row.category}
              </Text>
              <Text style={type.number}>{formatCurrency(row.totalSpend)}</Text>
            </View>
            <View style={styles.track}>
              <View
                style={[
                  styles.fill,
                  {
                    width: `${largest ? (row.totalSpend / largest) * 100 : 0}%`,
                    backgroundColor: categoryVisual(row.category).bar,
                  },
                ]}
              />
            </View>
          </View>
        </Pressable>
      ))}
    </Group>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  body: { flex: 1, gap: 7 },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  name: { flexShrink: 1 },
  track: { height: 8, borderRadius: radii.pill, backgroundColor: colors.muted, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radii.pill },
});

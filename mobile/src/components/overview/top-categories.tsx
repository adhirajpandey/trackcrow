import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { CategorySpend } from '../../lib/api/dashboard';
import { formatCurrency } from '../../lib/format';
import { encodeFilters } from '../../lib/transaction-filters';
import { categoryVisual, colors, radii } from '../../theme';
import { CategoryMark } from '../category-mark';
import { Group, MARK_INSET, ripple, type } from '../ui';

const SHOWN = 4;
const label = (row: CategorySpend) => (row.category === 'Uncategorized' ? 'To file' : row.category);

/** Where the month went, largest first. The rows always add up to the month's total. */
export function TopCategories({
  spending,
  period,
}: {
  spending: CategorySpend[];
  period: { startDate: string; endDate: string };
}) {
  const filed = spending
    .filter((row) => row.category !== 'Uncategorized')
    .sort((a, b) => b.totalSpend - a.totalSpend);
  // A row for one more category takes no more room than its name would.
  const top = filed.length === SHOWN + 1 ? filed : filed.slice(0, SHOWN);
  const rest = filed.slice(top.length);
  const toFile = spending.find((row) => row.category === 'Uncategorized' && row.transactionCount > 0);
  const largest = Math.max(top[0]?.totalSpend ?? 0, toFile?.totalSpend ?? 0);
  return (
    <Group inset={MARK_INSET}>
      {(toFile ? [...top, toFile] : top).map((row) => (
        <Pressable
          key={row.category}
          accessibilityRole="button"
          accessibilityLabel={`${label(row)}, ${formatCurrency(row.totalSpend)}, ${row.transactionCount} ${row.transactionCount === 1 ? 'payment' : 'payments'}`}
          android_ripple={ripple}
          onPress={() =>
            row === toFile
              ? router.push({ pathname: '/review', params: encodeFilters(period) })
              : router.push({ pathname: '/payments', params: encodeFilters({ ...period, category: [row.category] }) })
          }
          style={styles.row}
        >
          <CategoryMark category={row.category} />
          <View style={styles.body}>
            <View style={styles.line}>
              <Text style={[type.strong, styles.name]} numberOfLines={2}>
                {label(row)}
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
      {rest.length ? (
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Opens Insights"
          android_ripple={ripple}
          onPress={() => router.navigate('/(tabs)/insights')}
          style={[styles.row, styles.rest]}
        >
          <Text style={[type.body, styles.name]}>{rest.length} more categories</Text>
          <Text style={type.number}>{formatCurrency(rest.reduce((sum, row) => sum + row.totalSpend, 0))}</Text>
        </Pressable>
      ) : null}
    </Group>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  rest: { minHeight: 52, flexWrap: 'wrap' },
  body: { flex: 1, gap: 7 },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12 },
  name: { flexGrow: 1, flexBasis: '40%' },
  track: { height: 8, borderRadius: radii.pill, backgroundColor: colors.muted, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radii.pill },
});

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * Payments that stand out above the rest of the same payee's, such as 240 among 90s, so filing them all at once
 * can leave them for a second look. Three or more compare with the median; a pair needs a much wider gap.
 */
export function amountOutliers(payments: { uuid: string; amount: number }[]): Set<string> {
  if (payments.length === 2) {
    const [low, high] = [...payments].sort((a, b) => a.amount - b.amount);
    return new Set(high.amount >= low.amount * 2.5 && high.amount - low.amount >= 100 ? [high.uuid] : []);
  }
  const usual = median(payments.map(({ amount }) => amount));
  return new Set(
    payments.length < 3
      ? []
      : payments.filter(({ amount }) => amount >= usual * 1.8 && amount - usual >= 50).map(({ uuid }) => uuid),
  );
}

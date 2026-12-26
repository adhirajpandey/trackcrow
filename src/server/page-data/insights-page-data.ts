import "server-only";

import {
  getDashboardPatternsActivity,
  getDashboardRecipientsActivity,
  getRecentLargeTransactions,
} from "@/server/modules/dashboard/service";

import {
  emptySpendingBase,
  loadSpendingBase,
  resolveSpendingContext,
  type DashboardPatternCell,
  type DashboardRecipientActivity,
  type DashboardTransactionDto,
  type SpendingPageBase,
  type SpendingPageOptions,
} from "./dashboard-page-data";

export const INSIGHTS_TABS = ["calendar", "recipients", "patterns"] as const;
export type InsightsTab = (typeof INSIGHTS_TABS)[number];

export type InsightsPageData = SpendingPageBase & {
  tab: InsightsTab;
  /** Day to open in the calendar, from a dashboard link. */
  focusDay: string | null;
  /** Every recipient paid in the range, largest total first. */
  recipients: DashboardRecipientActivity[];
  patterns: DashboardPatternCell[];
  largestTransactions: DashboardTransactionDto[];
};

type SearchParams = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export function parseInsightsTab(value: string | string[] | undefined): InsightsTab {
  const tab = first(value);
  return INSIGHTS_TABS.includes(tab as InsightsTab) ? (tab as InsightsTab) : "calendar";
}

export async function getInsightsPageData(
  searchParams: SearchParams,
  options: SpendingPageOptions = {}
): Promise<InsightsPageData> {
  const context = await resolveSpendingContext(searchParams, options);
  const tab = parseInsightsTab(searchParams.tab);
  const day = first(searchParams.day);
  const focusDay = day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null;

  if (tab === "recipients") {
    const [base, recipients, largest] = await Promise.all([
      loadSpendingBase(context),
      getDashboardRecipientsActivity(context.rangeInput),
      getRecentLargeTransactions({ ...context.rangeInput, take: 6 }),
    ]);

    if (!base || !recipients.ok || !largest.ok) {
      return {
        ...emptySpendingBase(context),
        tab,
        focusDay,
        recipients: [],
        patterns: [],
        largestTransactions: [],
      };
    }

    return {
      ...base,
      tab,
      focusDay,
      recipients: recipients.data,
      patterns: [],
      largestTransactions: largest.data,
    };
  }

  if (tab === "patterns") {
    const [base, patterns] = await Promise.all([
      loadSpendingBase(context),
      getDashboardPatternsActivity(context.rangeInput),
    ]);

    if (!base || !patterns.ok) {
      return {
        ...emptySpendingBase(context),
        tab,
        focusDay,
        recipients: [],
        patterns: [],
        largestTransactions: [],
      };
    }

    return {
      ...base,
      tab,
      focusDay,
      recipients: [],
      patterns: patterns.data,
      largestTransactions: [],
    };
  }

  const base = await loadSpendingBase(context);
  if (!base) {
    return {
      ...emptySpendingBase(context),
      tab,
      focusDay,
      recipients: [],
      patterns: [],
      largestTransactions: [],
    };
  }

  return {
    ...base,
    tab,
    focusDay,
    recipients: [],
    patterns: [],
    largestTransactions: [],
  };
}

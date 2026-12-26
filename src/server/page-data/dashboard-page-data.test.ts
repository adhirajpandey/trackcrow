jest.mock("@/server/auth/session", () => ({
  requirePageSessionUser: jest.fn(),
}));

jest.mock("@/server/modules/dashboard/service", () => ({
  getDashboardDailyActivity: jest.fn(),
  getDashboardPatternsActivity: jest.fn(),
  getDashboardRecipientsActivity: jest.fn(),
  getDashboardSummary: jest.fn(),
  getDashboardSummaryWithUncategorized: jest.fn(),
  getDashboardTopRecipients: jest.fn(),
  getRecentLargeTransactions: jest.fn(),
  getRecentTransactions: jest.fn(),
}));

jest.mock("@/server/modules/categories/service", () => ({
  listCategoriesForUser: jest.fn(),
}));

import { requirePageSessionUser } from "@/server/auth/session";
import { listCategoriesForUser } from "@/server/modules/categories/service";
import {
  getDashboardDailyActivity,
  getDashboardPatternsActivity,
  getDashboardRecipientsActivity,
  getDashboardSummary,
  getDashboardSummaryWithUncategorized,
  getDashboardTopRecipients,
  getRecentLargeTransactions,
  getRecentTransactions,
} from "@/server/modules/dashboard/service";

import { getDashboardPageData, getIstToday } from "./dashboard-page-data";
import { getInsightsPageData, parseInsightsTab } from "./insights-page-data";

const mockRequirePageSessionUser = jest.mocked(requirePageSessionUser);
const mockGetDashboardSummary = jest.mocked(getDashboardSummary);
const mockGetDashboardSummaryWithUncategorized = jest.mocked(getDashboardSummaryWithUncategorized);
const mockGetDashboardDailyActivity = jest.mocked(getDashboardDailyActivity);
const mockGetDashboardTopRecipients = jest.mocked(getDashboardTopRecipients);
const mockGetDashboardRecipientsActivity = jest.mocked(getDashboardRecipientsActivity);
const mockGetDashboardPatternsActivity = jest.mocked(getDashboardPatternsActivity);
const mockGetRecentLargeTransactions = jest.mocked(getRecentLargeTransactions);
const mockGetRecentTransactions = jest.mocked(getRecentTransactions);
const mockListCategoriesForUser = jest.mocked(listCategoriesForUser);

const summary = {
  totalSpend: 300.5,
  transactionCount: 2,
  categorizedCount: 1,
  uncategorizedCount: 1,
  averageSpend: 150.25,
};
const summaryWithUncategorized = { ...summary, uncategorizedAmount: 60.25 };
const previousSummary = {
  ...summary,
  totalSpend: 120,
  transactionCount: 1,
  uncategorizedCount: 0,
};
const recipient = (name: string, totalAmount: number, uncategorizedAmount = 0) => ({
  recipientUuid: `rcp-${name}`,
  recipient: name,
  transactionCount: 1,
  totalAmount,
  uncategorizedCount: uncategorizedAmount ? 1 : 0,
  uncategorizedAmount,
  categories: [] as string[],
  days: [["2026-06-20", totalAmount]] as Array<[string, number]>,
});
const days = [{ day: "2026-06-20", totalSpend: 300.5, transactionCount: 2, uncategorizedCount: 1 }];
const allRecipients = ["A", "B", "C", "D", "E", "F"].map((name, index) =>
  recipient(name, 60 - index * 5, index === 0 ? 60.25 : 0)
);
const patterns = [
  {
    weekday: 5,
    hour: 10,
    totalSpend: 300.5,
    transactionCount: 2,
    topRecipients: [{ recipient: "A", totalSpend: 300.5, transactionCount: 2 }],
  },
];
const transaction = {
  uuid: "txn-1",
  recipient: "Grocer",
  category: null,
  subcategory: null,
  amount: 200,
  timestamp: "2026-06-20T05:00:00.000Z",
  source: "SMS",
};

describe("spending page data", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRequirePageSessionUser.mockResolvedValue({
      userUuid: "user-1",
      name: "Asha",
      email: "asha@example.com",
      image: null,
    });
    mockGetDashboardSummaryWithUncategorized.mockResolvedValue({
      ok: true,
      data: summaryWithUncategorized,
    });
    mockGetDashboardSummary.mockResolvedValue({ ok: true, data: previousSummary });
    mockGetDashboardDailyActivity.mockResolvedValue({ ok: true, data: days });
    mockGetDashboardTopRecipients.mockResolvedValue({
      ok: true,
      data: {
        recipients: allRecipients.slice(0, 5).map((entry) => ({ ...entry, days: [] })),
        totalRecipientCount: 6,
      },
    });
    mockGetDashboardRecipientsActivity.mockResolvedValue({ ok: true, data: allRecipients });
    mockGetDashboardPatternsActivity.mockResolvedValue({ ok: true, data: patterns });
    mockGetRecentLargeTransactions.mockResolvedValue({ ok: true, data: [transaction] });
    mockGetRecentTransactions.mockResolvedValue({ ok: true, data: [transaction] });
    mockListCategoriesForUser.mockResolvedValue({
      ok: true,
      data: [{ uuid: "cat-9", name: "Food", subcategories: [{ uuid: "sub-10", name: "Lunch" }] }],
    });
  });

  it("gives the dashboard a SQL-aggregated slim read: top five recipients, daily totals, largest uncategorized and latest transactions", async () => {
    const data = await getDashboardPageData(
      { range: "last-month" },
      { now: new Date("2026-06-21T10:00:00.000Z") }
    );

    expect(data).toMatchObject({
      status: "ready",
      today: "2026-06-21",
      range: { value: "last-month", startDate: "2026-05-01", endDate: "2026-05-31" },
      summary,
      uncategorizedAmount: 60.25,
      days,
      recipientCount: 6,
      needsCategory: [transaction],
      latestTransactions: [transaction],
    });
    expect(data.topRecipients.map((entry) => entry.recipient)).toEqual(["A", "B", "C", "D", "E"]);
    expect(mockGetDashboardTopRecipients).toHaveBeenCalledWith(
      expect.objectContaining({ userUuid: "user-1", take: 5 })
    );
    expect(mockGetDashboardRecipientsActivity).not.toHaveBeenCalled();
    expect(mockGetDashboardPatternsActivity).not.toHaveBeenCalled();
    expect(mockGetRecentLargeTransactions).toHaveBeenCalledWith(
      expect.objectContaining({ take: 3, uncategorizedOnly: true })
    );
    expect(mockGetRecentTransactions).toHaveBeenCalledWith(expect.objectContaining({ take: 5 }));
  });

  it("defaults first-time users to this month and honours a persisted range only without a URL range", async () => {
    const now = new Date("2026-06-21T10:00:00.000Z");
    await expect(getDashboardPageData({}, { now })).resolves.toMatchObject({
      range: { value: "this-month", startDate: "2026-06-01", endDate: "2026-06-21" },
    });
    await expect(
      getDashboardPageData({}, { persistedRange: "last-3-months", now })
    ).resolves.toMatchObject({ range: { value: "last-3-months" } });
    await expect(
      getDashboardPageData({ range: "last-month" }, { persistedRange: "last-3-months", now })
    ).resolves.toMatchObject({ range: { value: "last-month" } });
  });

  it("has no comparison for all time and skips comparison summary query", async () => {
    await expect(getDashboardPageData({ range: "all-time" })).resolves.toMatchObject({
      comparison: null,
    });
    expect(mockGetDashboardSummary).not.toHaveBeenCalled();
  });

  it("returns a safe error when a read fails", async () => {
    mockGetDashboardDailyActivity.mockResolvedValueOnce({ ok: false, error: "INTERNAL_ERROR" });
    await expect(
      getDashboardPageData({ range: "last-month" }, { now: new Date("2026-06-21T10:00:00.000Z") })
    ).resolves.toMatchObject({
      status: "error",
      message: "Couldn’t load your spending.",
      topRecipients: [],
      needsCategory: [],
    });
  });

  it("scopes Insights reads cleanly to the active tab", async () => {
    const now = new Date("2026-06-21T10:00:00.000Z");

    const calendarData = await getInsightsPageData({ range: "last-month", tab: "calendar", day: "2026-05-04" }, { now });
    expect(calendarData).toMatchObject({
      status: "ready",
      tab: "calendar",
      focusDay: "2026-05-04",
      days,
      recipients: [],
      patterns: [],
      largestTransactions: [],
    });
    expect(mockGetDashboardRecipientsActivity).not.toHaveBeenCalled();
    expect(mockGetDashboardPatternsActivity).not.toHaveBeenCalled();
    expect(mockGetRecentLargeTransactions).not.toHaveBeenCalled();

    jest.clearAllMocks();
    const recipientsData = await getInsightsPageData({ range: "last-month", tab: "recipients" }, { now });
    expect(recipientsData).toMatchObject({
      status: "ready",
      tab: "recipients",
      recipients: allRecipients,
      patterns: [],
      largestTransactions: [transaction],
    });
    expect(mockGetDashboardRecipientsActivity).toHaveBeenCalledTimes(1);
    expect(mockGetRecentLargeTransactions).toHaveBeenCalledWith(expect.objectContaining({ take: 6 }));
    expect(mockGetDashboardPatternsActivity).not.toHaveBeenCalled();

    jest.clearAllMocks();
    const patternsData = await getInsightsPageData({ range: "last-month", tab: "patterns", day: "2026-05-04" }, { now });
    expect(patternsData).toMatchObject({
      status: "ready",
      tab: "patterns",
      focusDay: "2026-05-04",
      patterns,
      recipients: [],
      largestTransactions: [],
    });
    expect(mockGetDashboardPatternsActivity).toHaveBeenCalledTimes(1);
    expect(mockGetDashboardRecipientsActivity).not.toHaveBeenCalled();
    expect(mockGetRecentLargeTransactions).not.toHaveBeenCalled();

    await expect(getInsightsPageData({ tab: "nope", day: "yesterday" })).resolves.toMatchObject({
      tab: "calendar",
      focusDay: null,
    });
  });

  it("parses tabs and reports today in IST around IST midnight", () => {
    expect(parseInsightsTab(["recipients"])).toBe("recipients");
    expect(parseInsightsTab(undefined)).toBe("calendar");
    expect(getIstToday(new Date("2026-10-30T18:29:59.999Z"))).toBe("2026-10-30");
    expect(getIstToday(new Date("2026-10-30T18:30:00.000Z"))).toBe("2026-10-31");
    expect(getIstToday(new Date("2026-10-30T19:01:00.000Z"))).toBe("2026-10-31");
  });
});

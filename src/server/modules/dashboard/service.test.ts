jest.mock("@/lib/prisma-rewrite", () => ({
  __esModule: true,
  default: ((globalThis as any).__dashboardPrismaMock = {
    $queryRaw: jest.fn(),
    category: {
      findMany: jest.fn(),
    },
    subcategory: {
      findMany: jest.fn(),
    },
    transaction: {
      aggregate: jest.fn(),
      count: jest.fn(),
      findMany: jest.fn(),
      groupBy: jest.fn(),
    },
    rawMessage: {
      count: jest.fn(),
    },
  }),
}));

import { Prisma } from "@/generated/prisma-rewrite";

import {
  getDashboardActivity,
  getDashboardDailyActivity,
  getDashboardPatternsActivity,
  getDashboardRecipientsActivity,
  getDashboardSummary,
  getDashboardSummaryWithUncategorized,
  getDashboardTopRecipients,
  getFrequentRecipients,
  getLargeTransactionCount,
  getRecentLargeTransactions,
  getRecentTransactions,
  getSpendingByCategory,
  getSpendingByPeriod,
} from "./service";

const mockPrisma = (globalThis as any).__dashboardPrismaMock;

describe("dashboard service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("computes summary metrics in a single SQL aggregate query with date range filters", async () => {
    const startDate = new Date("2026-06-01T00:00:00.000Z");
    const endDate = new Date("2026-06-30T23:59:59.000Z");
    mockPrisma.$queryRaw.mockResolvedValueOnce([
      {
        totalSpend: new Prisma.Decimal("600.75"),
        averageSpend: new Prisma.Decimal("200.25"),
        transactionCount: 3,
        categorizedCount: 2,
        uncategorizedAmount: new Prisma.Decimal("150.25"),
      },
    ]);

    const result = await getDashboardSummary({
      userUuid: "user-1",
      startDate,
      endDate,
    });

    expect(result).toEqual({
      ok: true,
      data: {
        totalSpend: 600.75,
        transactionCount: 3,
        categorizedCount: 2,
        uncategorizedCount: 1,
        averageSpend: 200.25,
      },
    });
    expect(mockPrisma.$queryRaw).toHaveBeenCalledTimes(1);
    const query = mockPrisma.$queryRaw.mock.calls[0][0];
    expect(query.sql).toContain("SUM(t.\"amount\") FILTER (WHERE t.\"category_id\" IS NULL)");
    expect(query.values).toEqual(["user-1", startDate, endDate]);
  });

  it("returns uncategorizedAmount alongside summary metrics and handles empty ranges", async () => {
    mockPrisma.$queryRaw.mockResolvedValueOnce([
      {
        totalSpend: new Prisma.Decimal("0"),
        averageSpend: new Prisma.Decimal("0"),
        transactionCount: 0,
        categorizedCount: 0,
        uncategorizedAmount: new Prisma.Decimal("0"),
      },
    ]);

    await expect(
      getDashboardSummaryWithUncategorized({ userUuid: "user-1" })
    ).resolves.toEqual({
      ok: true,
      data: {
        totalSpend: 0,
        transactionCount: 0,
        categorizedCount: 0,
        uncategorizedCount: 0,
        averageSpend: 0,
        uncategorizedAmount: 0,
      },
    });
  });

  it("groups spending by category with Prisma groupBy, paise accuracy, Uncategorized label, and tie-breaking", async () => {
    mockPrisma.transaction.groupBy.mockResolvedValueOnce([
      { categoryId: 1, subcategoryId: 10, _sum: { amount: new Prisma.Decimal("100.10") }, _count: { _all: 1 } },
      { categoryId: 1, subcategoryId: 11, _sum: { amount: new Prisma.Decimal("100.10") }, _count: { _all: 2 } },
      { categoryId: 1, subcategoryId: 12, _sum: { amount: new Prisma.Decimal("100.10") }, _count: { _all: 2 } },
      { categoryId: null, subcategoryId: null, _sum: { amount: new Prisma.Decimal("50.25") }, _count: { _all: 1 } },
      { categoryId: 2, subcategoryId: null, _sum: { amount: new Prisma.Decimal("50.25") }, _count: { _all: 1 } },
    ]);
    mockPrisma.category.findMany.mockResolvedValueOnce([
      { id: 1, name: "Food" },
      { id: 2, name: "Travel" },
    ]);
    mockPrisma.subcategory.findMany.mockResolvedValueOnce([
      { id: 10, name: "Breakfast" },
      { id: 11, name: "Dinner" },
      { id: 12, name: "Cafe" },
    ]);

    await expect(
      getSpendingByCategory({ userUuid: "user-1" })
    ).resolves.toEqual({
      ok: true,
      data: [
        {
          category: "Food",
          totalSpend: 300.3,
          transactionCount: 5,
          topSubcategory: {
            // Cafe and Dinner tie on spend (100.10) and count (2); alphabetical tie-break selects Cafe.
            name: "Cafe",
            totalSpend: 100.1,
            transactionCount: 2,
          },
        },
        {
          category: "Travel",
          totalSpend: 50.25,
          transactionCount: 1,
          topSubcategory: null,
        },
        {
          category: "Uncategorized",
          totalSpend: 50.25,
          transactionCount: 1,
          topSubcategory: null,
        },
      ],
    });
    expect(mockPrisma.transaction.findMany).not.toHaveBeenCalled();
  });

  it("returns empty array without extra label lookups when category spending range is empty", async () => {
    mockPrisma.transaction.groupBy.mockResolvedValueOnce([]);

    await expect(getSpendingByCategory({ userUuid: "user-1" })).resolves.toEqual({
      ok: true,
      data: [],
    });
    expect(mockPrisma.category.findMany).not.toHaveBeenCalled();
    expect(mockPrisma.subcategory.findMany).not.toHaveBeenCalled();
  });

  it("groups spending by month, day, Monday-week, and year in IST via parameterized SQL", async () => {
    mockPrisma.$queryRaw.mockResolvedValueOnce([
      { period: "2026-06", totalSpend: new Prisma.Decimal("175.50"), transactionCount: 2 },
    ]);
    await expect(getSpendingByPeriod({ userUuid: "user-1" })).resolves.toEqual({
      ok: true,
      data: [{ period: "2026-06", totalSpend: 175.5, transactionCount: 2 }],
    });
    expect(mockPrisma.$queryRaw.mock.calls[0][0].sql).toContain(
      "date_trunc('month', t.\"timestamp\" AT TIME ZONE 'Asia/Kolkata')"
    );

    mockPrisma.$queryRaw.mockResolvedValueOnce([
      { period: "2026-06-30", totalSpend: new Prisma.Decimal("150"), transactionCount: 2 },
    ]);
    await expect(
      getSpendingByPeriod({ userUuid: "user-1", granularity: "day" })
    ).resolves.toEqual({
      ok: true,
      data: [{ period: "2026-06-30", totalSpend: 150, transactionCount: 2 }],
    });
    expect(mockPrisma.$queryRaw.mock.calls[1][0].sql).toContain(
      "date_trunc('day', t.\"timestamp\" AT TIME ZONE 'Asia/Kolkata')"
    );

    mockPrisma.$queryRaw.mockResolvedValueOnce([
      { period: "2026-06-01", totalSpend: new Prisma.Decimal("175"), transactionCount: 2 },
    ]);
    await expect(
      getSpendingByPeriod({ userUuid: "user-1", granularity: "week" })
    ).resolves.toEqual({
      ok: true,
      data: [{ period: "2026-06-01", totalSpend: 175, transactionCount: 2 }],
    });
    expect(mockPrisma.$queryRaw.mock.calls[2][0].sql).toContain(
      "date_trunc('week', t.\"timestamp\" AT TIME ZONE 'Asia/Kolkata')"
    );

    mockPrisma.$queryRaw.mockResolvedValueOnce([
      { period: "2025", totalSpend: new Prisma.Decimal("100"), transactionCount: 1 },
      { period: "2026", totalSpend: new Prisma.Decimal("75"), transactionCount: 1 },
    ]);
    await expect(
      getSpendingByPeriod({ userUuid: "user-1", granularity: "year" })
    ).resolves.toEqual({
      ok: true,
      data: [
        { period: "2025", totalSpend: 100, transactionCount: 1 },
        { period: "2026", totalSpend: 75, transactionCount: 1 },
      ],
    });
    expect(mockPrisma.$queryRaw.mock.calls[3][0].sql).toContain(
      "date_trunc('year', t.\"timestamp\" AT TIME ZONE 'Asia/Kolkata')"
    );
  });

  it("computes IST daily activity and top-N recipients with total count directly in SQL", async () => {
    const startDate = new Date("2026-10-01T18:30:00.000Z");
    const endDate = new Date("2026-10-31T18:29:59.999Z");

    mockPrisma.$queryRaw.mockResolvedValueOnce([
      {
        day: "2026-10-02",
        totalSpend: new Prisma.Decimal("26890.50"),
        transactionCount: 4,
        uncategorizedCount: 2,
      },
    ]);
    await expect(
      getDashboardDailyActivity({ userUuid: "user-1", startDate, endDate })
    ).resolves.toEqual({
      ok: true,
      data: [
        {
          day: "2026-10-02",
          totalSpend: 26890.5,
          transactionCount: 4,
          uncategorizedCount: 2,
        },
      ],
    });
    expect(mockPrisma.$queryRaw.mock.calls[0][0].sql).toContain(
      "date_trunc('day', t.\"timestamp\" AT TIME ZONE 'Asia/Kolkata')"
    );

    mockPrisma.$queryRaw.mockResolvedValueOnce([
      {
        recipientUuid: "rcp-1",
        recipient: "Biraj Borah",
        transactionCount: 3,
        totalAmount: new Prisma.Decimal("350.50"),
        uncategorizedCount: 1,
        uncategorizedAmount: new Prisma.Decimal("100.25"),
        totalRecipientCount: 1350,
      },
    ]);
    await expect(
      getDashboardTopRecipients({ userUuid: "user-1", startDate, endDate, take: 5 })
    ).resolves.toEqual({
      ok: true,
      data: {
        recipients: [
          {
            recipientUuid: "rcp-1",
            recipient: "Biraj Borah",
            transactionCount: 3,
            totalAmount: 350.5,
            uncategorizedCount: 1,
            uncategorizedAmount: 100.25,
            categories: [],
            days: [],
          },
        ],
        totalRecipientCount: 1350,
      },
    });
    expect(mockPrisma.$queryRaw.mock.calls[1][0].sql).toContain("COUNT(*) OVER()");
    expect(mockPrisma.$queryRaw.mock.calls[1][0].sql).toContain(
      'ORDER BY g."totalAmount" DESC, g."recipientId" ASC'
    );

    mockPrisma.$queryRaw.mockResolvedValueOnce([]);
    await expect(
      getDashboardTopRecipients({ userUuid: "user-1", take: 5 })
    ).resolves.toEqual({
      ok: true,
      data: { recipients: [], totalRecipientCount: 0 },
    });
  });

  it("builds recipient activity and weekday-hour patterns from SQL aggregates with deterministic ties", async () => {
    mockPrisma.$queryRaw
      .mockResolvedValueOnce([
        {
          recipientId: 2,
          recipientUuid: "rcp-2",
          recipient: "Cafe B",
          day: "2026-10-01",
          transactionCount: 1,
          totalAmount: new Prisma.Decimal("100.10"),
          uncategorizedCount: 0,
          uncategorizedAmount: new Prisma.Decimal("0"),
        },
        {
          recipientId: 1,
          recipientUuid: "rcp-1",
          recipient: "Cafe A",
          day: "2026-10-01",
          transactionCount: 1,
          totalAmount: new Prisma.Decimal("40.05"),
          uncategorizedCount: 1,
          uncategorizedAmount: new Prisma.Decimal("40.05"),
        },
        {
          recipientId: 1,
          recipientUuid: "rcp-1",
          recipient: "Cafe A",
          day: "2026-10-02",
          transactionCount: 1,
          totalAmount: new Prisma.Decimal("60.05"),
          uncategorizedCount: 0,
          uncategorizedAmount: new Prisma.Decimal("0"),
        },
      ])
      .mockResolvedValueOnce([
        { recipientId: 1, categoryName: "Food" },
        { recipientId: 2, categoryName: "Shopping" },
      ]);

    await expect(getDashboardRecipientsActivity({ userUuid: "user-1" })).resolves.toEqual({
      ok: true,
      data: [
        // Both total 100.10; stable recipientId ASC places Cafe A (id 1) before Cafe B (id 2).
        {
          recipientUuid: "rcp-1",
          recipient: "Cafe A",
          transactionCount: 2,
          totalAmount: 100.1,
          uncategorizedCount: 1,
          uncategorizedAmount: 40.05,
          categories: ["Food"],
          days: [
            ["2026-10-01", 40.05],
            ["2026-10-02", 60.05],
          ],
        },
        {
          recipientUuid: "rcp-2",
          recipient: "Cafe B",
          transactionCount: 1,
          totalAmount: 100.1,
          uncategorizedCount: 0,
          uncategorizedAmount: 0,
          categories: ["Shopping"],
          days: [["2026-10-01", 100.1]],
        },
      ],
    });

    mockPrisma.$queryRaw.mockResolvedValueOnce([
      { weekday: 4, hour: 10, recipient: "Zara", transactionCount: 2, totalSpend: new Prisma.Decimal("200") },
      { weekday: 4, hour: 10, recipient: "Alpha", transactionCount: 2, totalSpend: new Prisma.Decimal("200") },
      { weekday: 4, hour: 10, recipient: "Beta", transactionCount: 1, totalSpend: new Prisma.Decimal("500") },
      { weekday: 4, hour: 10, recipient: "Gamma", transactionCount: 1, totalSpend: new Prisma.Decimal("50") },
    ]);

    await expect(getDashboardPatternsActivity({ userUuid: "user-1" })).resolves.toEqual({
      ok: true,
      data: [
        {
          weekday: 4,
          hour: 10,
          totalSpend: 950,
          transactionCount: 6,
          topRecipients: [
            { recipient: "Alpha", totalSpend: 200, transactionCount: 2 },
            { recipient: "Zara", totalSpend: 200, transactionCount: 2 },
            { recipient: "Beta", totalSpend: 500, transactionCount: 1 },
          ],
        },
      ],
    });
  });

  it("counts large transactions using the provided threshold", async () => {
    mockPrisma.transaction.count.mockResolvedValueOnce(4);

    await expect(
      getLargeTransactionCount({
        userUuid: "user-1",
        minimumAmount: 10000,
      })
    ).resolves.toEqual({
      ok: true,
      data: 4,
    });

    expect(mockPrisma.transaction.count).toHaveBeenCalledWith({
      where: {
        userUuid: "user-1",
        amount: {
          gte: 10000,
        },
      },
    });
  });

  it("lists recent and largest transactions with deterministic id tie-breakers", async () => {
    const startDate = new Date("2026-06-01T00:00:00.000Z");
    const endDate = new Date("2026-06-30T23:59:59.000Z");
    mockPrisma.transaction.findMany.mockResolvedValueOnce([
      {
        uuid: "txn-2",
        amount: 900,
        timestamp: new Date("2026-06-20T10:00:00.000Z"),
        source: "SMS",
        recipientName: null,
        recipientRaw: "vivek.pandey5@oksbi",
        recipient: { displayName: "Vivek Pandey" },
        category: { name: "Food" },
      },
      {
        uuid: "txn-1",
        amount: 2500,
        timestamp: new Date("2026-06-18T10:00:00.000Z"),
        source: "EMAIL",
        recipientName: "Power bill",
        recipientRaw: "POWER BILL",
        recipient: { displayName: "Utility" },
        category: null,
      },
    ]);

    await expect(
      getRecentTransactions({
        userUuid: "user-1",
        startDate,
        endDate,
        take: 10,
      })
    ).resolves.toEqual({
      ok: true,
      data: [
        {
          uuid: "txn-2",
          recipient: "Vivek Pandey",
          category: "Food",
          subcategory: null,
          amount: 900,
          timestamp: "2026-06-20T10:00:00.000Z",
          source: "SMS",
        },
        {
          uuid: "txn-1",
          recipient: "Utility",
          category: null,
          subcategory: null,
          amount: 2500,
          timestamp: "2026-06-18T10:00:00.000Z",
          source: "EMAIL",
        },
      ],
    });

    expect(mockPrisma.transaction.findMany).toHaveBeenCalledWith({
      where: {
        userUuid: "user-1",
        timestamp: { gte: startDate, lte: endDate },
      },
      orderBy: [{ timestamp: "desc" }, { id: "desc" }],
      take: 10,
      select: {
        uuid: true,
        amount: true,
        timestamp: true,
        source: true,
        recipientName: true,
        recipientRaw: true,
        recipient: { select: { displayName: true } },
        category: { select: { name: true } },
        subcategory: { select: { name: true } },
      },
    });

    mockPrisma.transaction.findMany.mockResolvedValueOnce([]);
    await getRecentLargeTransactions({ userUuid: "user-1", take: 3, uncategorizedOnly: true });
    expect(mockPrisma.transaction.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { userUuid: "user-1", categoryId: null },
        orderBy: [{ amount: "desc" }, { timestamp: "desc" }, { id: "desc" }],
        take: 3,
      })
    );
  });

  it("groups frequent recipients by payment count and total amount", async () => {
    mockPrisma.transaction.findMany.mockResolvedValueOnce([
      {
        amount: 900,
        recipientName: null,
        recipientRaw: "vivek.pandey5@oksbi",
        recipient: { uuid: "rcp-vivek", displayName: "Vivek Pandey" },
      },
      {
        amount: 250,
        recipientName: "Power bill",
        recipientRaw: "POWER BILL",
        recipient: { uuid: "rcp-power", displayName: "Utility" },
      },
      {
        amount: 600,
        recipientName: null,
        recipientRaw: "vivek.pandey5@oksbi",
        recipient: { uuid: "rcp-vivek", displayName: "Vivek Pandey" },
      },
    ]);

    await expect(
      getFrequentRecipients({
        userUuid: "user-1",
        take: 5,
      })
    ).resolves.toEqual({
      ok: true,
      data: [
        {
          recipientUuid: "rcp-vivek",
          recipient: "Vivek Pandey",
          paymentCount: 2,
          totalAmount: 1500,
        },
        {
          recipientUuid: "rcp-power",
          recipient: "Utility",
          paymentCount: 1,
          totalAmount: 250,
        },
      ],
    });
  });

  it("builds IST day totals and recipient activity from one read", async () => {
    mockPrisma.transaction.findMany.mockResolvedValueOnce([
      // 18:45 UTC is 00:15 IST the next day.
      { amount: 100, timestamp: new Date("2026-10-01T18:45:00.000Z"), categoryId: null, category: null, recipientName: null, recipientRaw: "BIRAJ", recipient: { uuid: "rcp-1", displayName: "Biraj Borah" } },
      { amount: 50, timestamp: new Date("2026-10-02T05:00:00.000Z"), categoryId: 3, category: { name: "Food" }, recipientName: null, recipientRaw: "BIRAJ", recipient: { uuid: "rcp-1", displayName: "Biraj Borah" } },
      { amount: 200, timestamp: new Date("2026-10-02T06:00:00.000Z"), categoryId: 4, category: { name: "Shopping" }, recipientName: null, recipientRaw: "BIRAJ", recipient: { uuid: "rcp-1", displayName: "Biraj Borah" } },
      { amount: 26540, timestamp: new Date("2026-10-02T13:19:00.000Z"), categoryId: null, category: null, recipientName: "NAVJYOT SINGH", recipientRaw: "NAVJYOT", recipient: null },
    ]);

    const result = await getDashboardActivity({ userUuid: "user-1" });

    expect(result).toEqual({
      ok: true,
      data: {
        days: [{ day: "2026-10-02", totalSpend: 26890, transactionCount: 4, uncategorizedCount: 2 }],
        patterns: [
          // 2 Oct 2026 is a Friday (weekday 4): 00:15, 10:30, 11:30 and 18:49 IST.
          { weekday: 4, hour: 0, totalSpend: 100, transactionCount: 1, topRecipients: [{ recipient: "Biraj Borah", totalSpend: 100, transactionCount: 1 }] },
          { weekday: 4, hour: 10, totalSpend: 50, transactionCount: 1, topRecipients: [{ recipient: "Biraj Borah", totalSpend: 50, transactionCount: 1 }] },
          { weekday: 4, hour: 11, totalSpend: 200, transactionCount: 1, topRecipients: [{ recipient: "Biraj Borah", totalSpend: 200, transactionCount: 1 }] },
          { weekday: 4, hour: 18, totalSpend: 26540, transactionCount: 1, topRecipients: [{ recipient: "NAVJYOT SINGH", totalSpend: 26540, transactionCount: 1 }] },
        ],
        recipients: [
          { recipientUuid: null, recipient: "NAVJYOT SINGH", transactionCount: 1, totalAmount: 26540, uncategorizedCount: 1, uncategorizedAmount: 26540, categories: [], days: [["2026-10-02", 26540]] },
          { recipientUuid: "rcp-1", recipient: "Biraj Borah", transactionCount: 3, totalAmount: 350, uncategorizedCount: 1, uncategorizedAmount: 100, categories: ["Food", "Shopping"], days: [["2026-10-02", 350]] },
        ],
      },
    });
    expect(mockPrisma.transaction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userUuid: "user-1" }, orderBy: { timestamp: "asc" } })
    );
  });

  it("reports a failed activity read without throwing", async () => {
    mockPrisma.transaction.findMany.mockRejectedValueOnce(new Error("db down"));

    await expect(getDashboardActivity({ userUuid: "user-1" })).resolves.toEqual({ ok: false, error: "INTERNAL_ERROR" });
  });
});

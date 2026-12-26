jest.mock("@/lib/prisma-rewrite", () => ({
  __esModule: true,
  default: ((globalThis as any).__transactionsPrismaMock = {
    category: {
      findFirst: jest.fn(),
    },
    subcategory: {
      findFirst: jest.fn(),
    },
    account: { findFirst: jest.fn() },
    rule: { findMany: jest.fn() },
    transaction: {
      aggregate: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      delete: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
    },
  }),
}));

jest.mock("@/server/modules/recipients/service", () => ({
  resolveRecipient: jest.fn(),
}));

import { ClassificationSource, RuleActionType, TransactionSource, TransactionType } from "@/generated/prisma-rewrite";
import { resolveRecipient } from "@/server/modules/recipients/service";

import {
  createTransaction,
  deleteTransaction,
  getTransactionById,
  listTransactions,
  suggestTransactionCategory,
  updateTransactionCategory,
  updateTransaction,
} from "./service";

const mockPrisma = (globalThis as any).__transactionsPrismaMock;
const resolveRecipientMock = resolveRecipient as jest.Mock;

function amount(value: number) {
  return { toNumber: () => value };
}

function transactionRecord(overrides: Record<string, unknown> = {}) {
  const now = new Date("2026-06-14T10:00:00.000Z");
  return {
    id: 1,
    uuid: "txn-1",
    userUuid: "user-1",
    amount: amount(100),
    currency: "INR",
    type: TransactionType.UPI,
    source: TransactionSource.MANUAL,
    recipientId: 30,
    recipientRaw: "merchant@upi",
    recipientName: "Merchant",
    reference: null,
    accountId: null,
    remarks: null,
    locationRaw: null,
    timestamp: now,
    createdAt: now,
    updatedAt: now,
    categoryId: 10,
    subcategoryId: 20,
    classificationSource: ClassificationSource.MANUAL,
    classificationRuleId: null,
    classificationChangedAt: now,
    classificationRule: null,
    account: null,
    recipient: { uuid: "rcp-30", displayName: "Merchant" },
    category: { uuid: "cat-food", name: "Food" },
    subcategory: { uuid: "sub-dinner", name: "Dinner" },
    ...overrides,
  };
}

describe("transaction service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("validates category and subcategory ownership before create", async () => {
    mockPrisma.category.findFirst.mockResolvedValueOnce(null);

    const missingCategory = await createTransaction({
      userUuid: "user-1",
      amount: 25,
      recipientRaw: "merchant@upi",
      categoryUuid: "cat-food",
      type: TransactionType.UPI,
      timestamp: new Date(),
      source: TransactionSource.MANUAL,
    });

    expect(missingCategory).toMatchObject({
      ok: false,
      error: "VALIDATION_ERROR",
      details: [{ path: ["categoryUuid"], message: "Unknown category" }],
    });
    expect(resolveRecipientMock).not.toHaveBeenCalled();

    mockPrisma.category.findFirst.mockResolvedValueOnce({ id: 10 });
    mockPrisma.subcategory.findFirst.mockResolvedValueOnce(null);

    const missingSubcategory = await createTransaction({
      userUuid: "user-1",
      amount: 25,
      recipientRaw: "merchant@upi",
      categoryUuid: "cat-food",
      subcategoryUuid: "sub-dinner",
      type: TransactionType.UPI,
      timestamp: new Date(),
      source: TransactionSource.MANUAL,
    });

    expect(missingSubcategory).toMatchObject({
      ok: false,
      error: "VALIDATION_ERROR",
      details: [{ path: ["subcategoryUuid"], message: "Unknown subcategory" }],
    });
  });

  it("resolves an owned account UUID before creating", async () => {
    mockPrisma.account.findFirst.mockResolvedValueOnce({ id: 44 });
    resolveRecipientMock.mockResolvedValueOnce({
      ok: true,
      data: { recipientId: 30, recipientUuid: "rcp-30", displayName: "Merchant" },
    });
    mockPrisma.rule.findMany.mockResolvedValueOnce([]);
    mockPrisma.transaction.create.mockResolvedValueOnce({ id: 1, uuid: "txn-1" });

    await expect(createTransaction({
      userUuid: "user-1",
      amount: 25,
      recipientRaw: "merchant@upi",
      accountUuid: "550e8400-e29b-41d4-a716-446655440001",
      type: TransactionType.UPI,
      timestamp: new Date(),
      source: TransactionSource.SMS,
    })).resolves.toEqual({ ok: true, data: { ignored: false, uuid: "txn-1" } });

    expect(mockPrisma.account.findFirst).toHaveBeenCalledWith({
      where: { uuid: "550e8400-e29b-41d4-a716-446655440001", userUuid: "user-1" },
      select: { id: true },
    });
    expect(mockPrisma.transaction.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ accountId: 44 }),
    }));
  });

  it("rejects an unknown or foreign account before creating", async () => {
    mockPrisma.account.findFirst.mockResolvedValueOnce(null);
    await expect(createTransaction({
      userUuid: "user-1",
      amount: 25,
      recipientRaw: "merchant@upi",
      accountUuid: "550e8400-e29b-41d4-a716-446655440002",
      type: TransactionType.UPI,
      timestamp: new Date(),
      source: TransactionSource.SMS,
    })).resolves.toEqual({ ok: false, error: "VALIDATION_ERROR" });
    expect(resolveRecipientMock).not.toHaveBeenCalled();
    expect(mockPrisma.transaction.create).not.toHaveBeenCalled();
  });

  it("rejects a subcategory UUID that belongs to a different category", async () => {
    mockPrisma.category.findFirst.mockResolvedValueOnce({ id: 10 });
    mockPrisma.subcategory.findFirst.mockResolvedValueOnce({ id: 20, categoryId: 99 });

    await expect(
      createTransaction({
        userUuid: "user-1",
        amount: 25,
        recipientRaw: "merchant@upi",
        categoryUuid: "cat-food",
        subcategoryUuid: "sub-utilities",
        type: TransactionType.UPI,
        timestamp: new Date(),
        source: TransactionSource.MANUAL,
      })
    ).resolves.toMatchObject({
      ok: false,
      error: "VALIDATION_ERROR",
      details: [
        {
          path: ["subcategoryUuid"],
          message: "Subcategory does not belong to category",
        },
      ],
    });
    expect(resolveRecipientMock).not.toHaveBeenCalled();
  });

  it("trims nullable text fields before creating a transaction", async () => {
    mockPrisma.category.findFirst.mockResolvedValueOnce({ id: 10 });
    mockPrisma.subcategory.findFirst.mockResolvedValueOnce({ id: 20, categoryId: 10 });
    resolveRecipientMock.mockResolvedValueOnce({
      ok: true,
      data: { recipientId: 30, displayName: "Merchant" },
    });
    mockPrisma.transaction.create.mockResolvedValueOnce({ id: 1, uuid: "txn-1" });

    const timestamp = new Date("2026-06-14T10:00:00.000Z");
    const result = await createTransaction({
      userUuid: "user-1",
      amount: 25,
      recipientRaw: " merchant@upi ",
      recipientName: " Merchant ",
      categoryUuid: "cat-food",
      subcategoryUuid: "sub-dinner",
      type: TransactionType.UPI,
      remarks: " dinner ",
      timestamp,
      reference: " ref ",
      locationRaw: " office ",
      source: TransactionSource.MANUAL,
    });

    expect(result).toEqual({ ok: true, data: { ignored: false, uuid: "txn-1" } });
    expect(mockPrisma.transaction.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        recipientRaw: "merchant@upi",
        recipientName: "Merchant",
        reference: "ref",
        accountId: null,
        remarks: "dinner",
        locationRaw: "office",
      }),
      select: { id: true, uuid: true },
    });
  });

  it("distinguishes omitted auto-classification from explicit manual Uncategorized", async () => {
    resolveRecipientMock
      .mockResolvedValueOnce({ ok: true, data: { recipientId: 30, recipientUuid: "rcp-30", displayName: "Merchant" } })
      .mockResolvedValueOnce({ ok: true, data: { recipientId: 30, recipientUuid: "rcp-30", displayName: "Merchant" } });
    mockPrisma.rule.findMany.mockResolvedValueOnce([{
      id: 7,
      uuid: "rule-7",
      actionType: RuleActionType.CATEGORIZE,
      categoryId: 10,
      subcategoryId: 20,
      recipient: { uuid: "rcp-30" },
    }]);
    mockPrisma.transaction.create
      .mockResolvedValueOnce({ id: 1, uuid: "txn-auto" })
      .mockResolvedValueOnce({ id: 2, uuid: "txn-none" });

    const base = {
      userUuid: "user-1",
      amount: 25,
      recipientRaw: "merchant@upi",
      type: TransactionType.UPI,
      timestamp: new Date(),
      source: TransactionSource.SMS,
    };
    await createTransaction(base);
    expect(mockPrisma.transaction.create).toHaveBeenNthCalledWith(1, expect.objectContaining({
      data: expect.objectContaining({
        categoryId: 10,
        subcategoryId: 20,
        classificationSource: ClassificationSource.RULE,
        classificationRuleId: 7,
        classificationChangedAt: expect.any(Date),
      }),
    }));

    await createTransaction({ ...base, categoryUuid: null });
    expect(mockPrisma.rule.findMany).toHaveBeenCalledTimes(1);
    expect(mockPrisma.transaction.create).toHaveBeenNthCalledWith(2, expect.objectContaining({
      data: expect.objectContaining({
        categoryId: null,
        classificationSource: ClassificationSource.MANUAL,
        classificationRuleId: null,
        classificationChangedAt: expect.any(Date),
      }),
    }));
  });

  it("skips the transaction entirely when an import honors a matching IGNORE rule", async () => {
    resolveRecipientMock.mockResolvedValueOnce({
      ok: true,
      data: { recipientId: 30, recipientUuid: "rcp-30", displayName: "Me" },
    });
    mockPrisma.rule.findMany.mockResolvedValueOnce([{
      id: 8,
      uuid: "rule-8",
      actionType: RuleActionType.IGNORE,
      categoryId: null,
      subcategoryId: null,
      recipient: { uuid: "rcp-30" },
    }]);

    const result = await createTransaction({
      userUuid: "user-1",
      amount: 25,
      recipientRaw: "me@upi",
      type: TransactionType.UPI,
      timestamp: new Date(),
      source: TransactionSource.SMS,
      honorIgnoreRules: true,
    });

    expect(result).toEqual({ ok: true, data: { ignored: true, ruleUuid: "rule-8" } });
    expect(mockPrisma.transaction.create).not.toHaveBeenCalled();
  });

  it("still creates an uncategorized transaction when the caller does not honor IGNORE rules", async () => {
    resolveRecipientMock.mockResolvedValueOnce({
      ok: true,
      data: { recipientId: 30, recipientUuid: "rcp-30", displayName: "Me" },
    });
    mockPrisma.rule.findMany.mockResolvedValueOnce([{
      id: 8,
      uuid: "rule-8",
      actionType: RuleActionType.IGNORE,
      categoryId: null,
      subcategoryId: null,
      recipient: { uuid: "rcp-30" },
    }]);
    mockPrisma.transaction.create.mockResolvedValueOnce({ id: 5, uuid: "txn-manual" });

    const result = await createTransaction({
      userUuid: "user-1",
      amount: 25,
      recipientRaw: "me@upi",
      type: TransactionType.UPI,
      timestamp: new Date(),
      source: TransactionSource.MANUAL,
    });

    expect(result).toEqual({ ok: true, data: { ignored: false, uuid: "txn-manual" } });
    expect(mockPrisma.transaction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          categoryId: null,
          subcategoryId: null,
          classificationSource: null,
          classificationRuleId: null,
          classificationChangedAt: null,
        }),
      })
    );
  });

  it("maps list filters, pagination, search, deterministic amount sorting, and filteredTotal", async () => {
    const first = new Date("2026-06-01T00:00:00.000Z");
    const last = new Date("2026-06-30T00:00:00.000Z");
    mockPrisma.transaction.findFirst
      .mockResolvedValueOnce({ timestamp: first })
      .mockResolvedValueOnce({ timestamp: last });
    mockPrisma.transaction.aggregate.mockResolvedValueOnce({
      _count: { _all: 2 },
      _sum: { amount: 500.75 },
    });
    mockPrisma.transaction.findMany.mockResolvedValueOnce([
      transactionRecord({ id: 2, amount: amount(250) }),
    ]);

    const result = await listTransactions({
      userUuid: "user-1",
      page: 2,
      size: 1,
      q: "250",
      sortBy: "amount",
      sortOrder: "asc",
      categories: ["Food", "uncategorized"],
      subcategories: ["Dinner"],
      startDate: first,
      endDate: last,
    });

    expect(result).toMatchObject({
      ok: true,
      data: {
        page: 2,
        pageSize: 1,
        total: 2,
        filteredTotal: 500.75,
        totalPages: 2,
        hasNext: false,
        hasPrev: true,
        firstTxnDate: first.toISOString(),
        lastTxnDate: last.toISOString(),
      },
    });
    expect(mockPrisma.transaction.aggregate).toHaveBeenCalledWith({
      where: expect.objectContaining({
        userUuid: "user-1",
        AND: expect.arrayContaining([
          expect.objectContaining({ OR: expect.any(Array) }),
          expect.objectContaining({ OR: expect.any(Array) }),
          { subcategory: { name: { in: ["Dinner"] } } },
          { timestamp: { gte: first, lte: last } },
        ]),
      }),
      _count: { _all: true },
      _sum: { amount: true },
    });
    expect(mockPrisma.transaction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          userUuid: "user-1",
          AND: expect.arrayContaining([
            expect.objectContaining({ OR: expect.any(Array) }),
            expect.objectContaining({ OR: expect.any(Array) }),
            { subcategory: { name: { in: ["Dinner"] } } },
            { timestamp: { gte: first, lte: last } },
          ]),
        }),
        orderBy: [{ amount: "asc" }, { timestamp: "asc" }, { id: "asc" }],
        skip: 1,
        take: 1,
      })
    );
  });

  it("includes recipient UUIDs in transaction DTOs for detail and list flows", async () => {
    mockPrisma.transaction.findFirst.mockResolvedValueOnce(transactionRecord({ id: 7, recipientId: 44 }));

    await expect(
      getTransactionById({ userUuid: "user-1", transactionUuid: "txn-7" })
    ).resolves.toEqual({
      ok: true,
      data: expect.objectContaining({
        uuid: "txn-1",
        recipientUuid: "rcp-30",
      }),
    });

    const first = new Date("2026-06-01T00:00:00.000Z");
    const last = new Date("2026-06-30T00:00:00.000Z");
    mockPrisma.transaction.findFirst
      .mockResolvedValueOnce({ timestamp: first })
      .mockResolvedValueOnce({ timestamp: last });
    mockPrisma.transaction.aggregate.mockResolvedValueOnce({
      _count: { _all: 1 },
      _sum: { amount: 100 },
    });
    mockPrisma.transaction.findMany.mockResolvedValueOnce([
      transactionRecord({ id: 8, recipientId: 52 }),
    ]);

    await expect(
      listTransactions({
        userUuid: "user-1",
      })
    ).resolves.toEqual({
      ok: true,
      data: expect.objectContaining({
        filteredTotal: 100,
        transactions: [expect.objectContaining({ uuid: "txn-1", recipientUuid: "rcp-30" })],
      }),
    });
  });

  it("returns NOT_FOUND for cross-user get, update, and delete operations", async () => {
    mockPrisma.transaction.findFirst.mockResolvedValue(null);

    await expect(
      getTransactionById({ userUuid: "user-1", transactionUuid: "txn-other-user" })
    ).resolves.toMatchObject({ ok: false, error: "NOT_FOUND" });
    await expect(
      updateTransaction({
        userUuid: "user-1",
        transactionUuid: "txn-other-user",
        amount: 25,
        type: TransactionType.UPI,
        timestamp: new Date(),
        source: TransactionSource.MANUAL,
      })
    ).resolves.toMatchObject({ ok: false, error: "NOT_FOUND" });
    await expect(
      deleteTransaction({ userUuid: "user-1", transactionUuid: "txn-other-user" })
    ).resolves.toMatchObject({ ok: false, error: "NOT_FOUND" });
    expect(mockPrisma.transaction.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { uuid: "txn-other-user", userUuid: "user-1" },
      })
    );
  });

  it("updates only the transaction category and clears subcategory on change", async () => {
    mockPrisma.transaction.findFirst.mockResolvedValueOnce({ id: 1, categoryId: 10 });
    mockPrisma.category.findFirst.mockResolvedValueOnce({ id: 11 });
    mockPrisma.transaction.update.mockResolvedValueOnce({
      id: 1,
      uuid: "txn-1",
      categoryId: 11,
      subcategoryId: null,
      classificationSource: ClassificationSource.MANUAL,
      category: { uuid: "cat-shopping", name: "Shopping" },
      subcategory: null,
    });

    await expect(
      updateTransactionCategory({
        userUuid: "user-1",
        transactionUuid: "txn-1",
        categoryUuid: "cat-shopping",
      })
    ).resolves.toEqual({
      ok: true,
      data: {
        uuid: "txn-1",
        categoryUuid: "cat-shopping",
        category: "Shopping",
        subcategoryUuid: null,
        subcategory: null,
        classificationSource: ClassificationSource.MANUAL,
      },
    });

    expect(mockPrisma.transaction.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: {
        categoryId: 11,
        subcategoryId: null,
        classificationSource: ClassificationSource.MANUAL,
        classificationRuleId: null,
        classificationChangedAt: expect.any(Date),
      },
      include: {
        category: { select: { uuid: true, name: true } },
        subcategory: { select: { uuid: true, name: true } },
      },
    });
  });

  it("validates ownership for transaction category updates", async () => {
    mockPrisma.transaction.findFirst.mockResolvedValueOnce(null);

    await expect(
      updateTransactionCategory({
        userUuid: "user-1",
        transactionUuid: "txn-missing",
        categoryUuid: "cat-shopping",
      })
    ).resolves.toMatchObject({ ok: false, error: "NOT_FOUND" });

    mockPrisma.transaction.findFirst.mockResolvedValueOnce({ id: 1, categoryId: null });
    mockPrisma.category.findFirst.mockResolvedValueOnce(null);

    await expect(
      updateTransactionCategory({
        userUuid: "user-1",
        transactionUuid: "txn-1",
        categoryUuid: "cat-missing",
      })
    ).resolves.toMatchObject({
      ok: false,
      error: "VALIDATION_ERROR",
      details: [{ path: ["categoryUuid"], message: "Unknown category" }],
    });
  });

  it("preserves provenance and skips suggestion work when the category pair is unchanged", async () => {
    mockPrisma.transaction.findFirst.mockResolvedValueOnce({
      id: 1,
      uuid: "txn-1",
      categoryId: 10,
      subcategoryId: 20,
      classificationSource: ClassificationSource.RULE,
      category: { uuid: "cat-food", name: "Food" },
      subcategory: { uuid: "sub-dinner", name: "Dinner" },
    });
    mockPrisma.category.findFirst.mockResolvedValueOnce({ id: 10 });
    mockPrisma.subcategory.findFirst.mockResolvedValueOnce({ id: 20, categoryId: 10 });

    await expect(updateTransactionCategory({
      userUuid: "user-1",
      transactionUuid: "txn-1",
      categoryUuid: "cat-food",
      subcategoryUuid: "sub-dinner",
      classificationIntent: "SUGGESTION",
    })).resolves.toEqual({
      ok: true,
      data: {
        uuid: "txn-1",
        categoryUuid: "cat-food",
        category: "Food",
        subcategoryUuid: "sub-dinner",
        subcategory: "Dinner",
        classificationSource: ClassificationSource.RULE,
      },
    });
    expect(mockPrisma.transaction.update).not.toHaveBeenCalled();
    expect(mockPrisma.transaction.findMany).not.toHaveBeenCalled();
  });

  it("rejects a stale suggestion before writing", async () => {
    mockPrisma.transaction.findFirst
      .mockResolvedValueOnce({ id: 1, uuid: "txn-1", categoryId: null, subcategoryId: null, category: null, subcategory: null })
      .mockResolvedValueOnce({ id: 1, recipientId: 30 });
    mockPrisma.category.findFirst.mockResolvedValueOnce({ id: 10 });
    mockPrisma.subcategory.findFirst.mockResolvedValueOnce({ id: 20, categoryId: 10 });
    mockPrisma.transaction.findMany.mockResolvedValueOnce([]);

    await expect(updateTransactionCategory({
      userUuid: "user-1",
      transactionUuid: "txn-1",
      categoryUuid: "cat-food",
      subcategoryUuid: "sub-dinner",
      classificationIntent: "SUGGESTION",
    })).resolves.toMatchObject({
      ok: false,
      error: "TRANSACTION_SUGGESTION_CONFLICT",
    });
    expect(mockPrisma.transaction.update).not.toHaveBeenCalled();
  });

  it("suggests the most frequent category and subcategory with deterministic ties", async () => {
    mockPrisma.transaction.findFirst.mockResolvedValueOnce({ id: 99, recipientId: 30 });
    mockPrisma.transaction.findMany.mockResolvedValueOnce([
      { category: { uuid: "cat-shopping", name: "Shopping" }, subcategory: { uuid: "sub-gifts", name: "Gifts" } },
      { category: { uuid: "cat-food", name: "Food" }, subcategory: { uuid: "sub-dinner", name: "Dinner" } },
      { category: { uuid: "cat-food", name: "Food" }, subcategory: { uuid: "sub-lunch", name: "Lunch" } },
      { category: { uuid: "cat-shopping", name: "Shopping" }, subcategory: { uuid: "sub-apparel", name: "Apparel" } },
    ]);

    const result = await suggestTransactionCategory({
      userUuid: "user-1",
      transactionUuid: "txn-99",
    });

    expect(result).toEqual({
      ok: true,
      data: {
        suggestedCategory: "Food",
        suggestedSubCategory: "Dinner",
        suggestedCategoryUuid: "cat-food",
        suggestedSubcategoryUuid: "sub-dinner",
      },
    });
    expect(mockPrisma.transaction.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: { not: 99 } }),
    }));
  });
});


it("includes linked recipient notes in user-scoped transaction search", async () => {
  mockPrisma.transaction.aggregate.mockResolvedValueOnce({
    _count: { _all: 0 },
    _sum: { amount: null },
  });
  mockPrisma.transaction.findMany.mockResolvedValueOnce([]);
  const result = await listTransactions({ userUuid: "user-1", q: "football turf" });
  expect(result).toMatchObject({ ok: true, data: { total: 0, filteredTotal: 0 } });
  expect(mockPrisma.transaction.aggregate).toHaveBeenCalledWith({
    where: expect.objectContaining({
      userUuid: "user-1",
      AND: expect.arrayContaining([expect.objectContaining({ OR: expect.arrayContaining([
        { recipient: { note: { contains: "football turf", mode: "insensitive" } } },
      ]) })]),
    }),
    _count: { _all: true },
    _sum: { amount: true },
  });
});

it("orders equal transaction timestamps and amounts by deterministic ID ties and scopes every list read to its owner", async () => {
  jest.clearAllMocks();
  mockPrisma.transaction.findFirst.mockResolvedValue(null);
  mockPrisma.transaction.aggregate.mockResolvedValue({
    _count: { _all: 2 },
    _sum: { amount: 200 },
  });
  mockPrisma.transaction.findMany.mockResolvedValue([
    transactionRecord({ id: 2, uuid: "second" }), transactionRecord({ id: 1, uuid: "first" }),
  ]);
  const result = await listTransactions({ userUuid: "user-1", page: 1, size: 50, sortBy: "timestamp", sortOrder: "desc" });
  expect(result).toMatchObject({ ok: true, data: { total: 2, filteredTotal: 200 } });
  expect(mockPrisma.transaction.findMany).toHaveBeenCalledWith(expect.objectContaining({
    where: { userUuid: "user-1" }, orderBy: [{ timestamp: "desc" }, { id: "desc" }], take: 50, skip: 0,
  }));
  expect(mockPrisma.transaction.aggregate).toHaveBeenCalledWith({
    where: { userUuid: "user-1" },
    _count: { _all: true },
    _sum: { amount: true },
  });
  for (const [args] of mockPrisma.transaction.findFirst.mock.calls) {
    expect(args.where).toEqual({ userUuid: "user-1" });
  }

  await listTransactions({ userUuid: "user-1", page: 1, size: 50, sortBy: "amount", sortOrder: "desc" });
  expect(mockPrisma.transaction.findMany).toHaveBeenLastCalledWith(expect.objectContaining({
    orderBy: [{ amount: "desc" }, { timestamp: "desc" }, { id: "desc" }],
  }));
});

describe("transaction list recipient filter", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockPrisma.transaction.findFirst.mockResolvedValue(null);
  });

  it("combines the recipient with ownership, search, category, date, and pagination", async () => {
    mockPrisma.transaction.aggregate.mockResolvedValue({
      _count: { _all: 3 },
      _sum: { amount: 950.5 },
    });
    mockPrisma.transaction.findMany.mockResolvedValue([transactionRecord()]);
    const startDate = new Date("2026-09-01T00:00:00Z");
    const result = await listTransactions({
      userUuid: "user-1", recipientUuid: "rcp-30", q: "Merchant",
      categories: ["Uncategorized"], startDate, page: 2, size: 1,
    });
    expect(result).toMatchObject({ ok: true, data: { total: 3, filteredTotal: 950.5, page: 2, totalPages: 3, hasNext: true } });
    const expectedWhere = {
      userUuid: "user-1", recipient: { uuid: "rcp-30" },
      AND: [expect.objectContaining({ OR: expect.any(Array) }), { OR: [{ categoryId: null }] }, { timestamp: { gte: startDate } }],
    };
    expect(mockPrisma.transaction.aggregate).toHaveBeenCalledWith({
      where: expectedWhere,
      _count: { _all: true },
      _sum: { amount: true },
    });
    expect(mockPrisma.transaction.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expectedWhere, skip: 1, take: 1 }));
    // Date bounds continue to describe the user's entire ledger.
    expect(mockPrisma.transaction.findFirst).toHaveBeenNthCalledWith(1, expect.objectContaining({ where: { userUuid: "user-1" } }));
  });

  it("returns an empty page for an unknown or another user's recipient", async () => {
    mockPrisma.transaction.aggregate.mockResolvedValue({
      _count: { _all: 0 },
      _sum: { amount: null },
    });
    await expect(listTransactions({ userUuid: "user-1", recipientUuid: "foreign-recipient" })).resolves.toMatchObject({
      ok: true, data: { transactions: [], total: 0, filteredTotal: 0, totalPages: 0 },
    });
    expect(mockPrisma.transaction.aggregate).toHaveBeenCalledWith({
      where: { userUuid: "user-1", recipient: { uuid: "foreign-recipient" } },
      _count: { _all: true },
      _sum: { amount: true },
    });
    expect(mockPrisma.transaction.findMany).not.toHaveBeenCalled();
  });

  it("keeps the unfiltered list when the recipient UUID is omitted", async () => {
    mockPrisma.transaction.aggregate.mockResolvedValue({
      _count: { _all: 1 },
      _sum: { amount: 100 },
    });
    mockPrisma.transaction.findMany.mockResolvedValue([transactionRecord()]);
    await listTransactions({ userUuid: "user-1" });
    expect(mockPrisma.transaction.aggregate).toHaveBeenCalledWith({
      where: { userUuid: "user-1" },
      _count: { _all: true },
      _sum: { amount: true },
    });
    expect(mockPrisma.transaction.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userUuid: "user-1" } }));
  });
});

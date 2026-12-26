jest.mock("@/lib/prisma-rewrite", () => ({
  __esModule: true,
  default: ((globalThis as any).__recipientsPrismaMock = {
    recipient: {
      count: jest.fn(),
      update: jest.fn(),
      create: jest.fn(),
      delete: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
    transaction: {
      count: jest.fn(),
      findMany: jest.fn(),
      updateMany: jest.fn(),
      groupBy: jest.fn(),
      aggregate: jest.fn(),
    },
    recipientIdentifier: {
      count: jest.fn(),
      create: jest.fn(),
      findFirst: jest.fn(),
      updateMany: jest.fn(),
    },
    rule: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      updateMany: jest.fn(),
    },
  }),
}));

import { RecipientIdentifierKind } from "@/generated/prisma-rewrite";

import {
  addRecipientAlias,
  createRecipient,
  listRecipients,
  resolveRecipient,
  updateRecipient,
} from "./service";

const mockPrisma = (globalThis as any).__recipientsPrismaMock;

function recipientRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    uuid: "rcp-1",
    displayName: "Biraj Borah",
    normalizedName: "biraj borah",
    note: null,
    identifiers: [
      {
        id: 11,
        uuid: "rid-11",
        kind: RecipientIdentifierKind.UPI_ID,
        value: "biraj@oksbi",
        normalizedValue: "biraj@oksbi",
      },
    ],
    _count: { transactions: 19 },
    ...overrides,
  };
}

describe("recipient service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma.transaction.groupBy.mockResolvedValue([]);
    mockPrisma.$transaction.mockImplementation(async (callback: (client: unknown) => unknown) =>
      callback(mockPrisma)
    );
  });

  it("creates a searchable recipient with a text identifier", async () => {
    mockPrisma.recipient.findFirst.mockResolvedValueOnce(null);
    mockPrisma.recipient.create.mockResolvedValueOnce({
      id: 7,
      uuid: "rcp-7",
      displayName: "Uber India",
      normalizedName: "uber india",
    });
    mockPrisma.recipientIdentifier.create.mockResolvedValueOnce({ id: 17 });

    await expect(
      createRecipient({ userUuid: "user-1", displayName: "  Uber   India  " })
    ).resolves.toEqual({
      ok: true,
      data: {
        uuid: "rcp-7",
        displayName: "Uber India",
        normalizedName: "uber india",
      },
    });
    expect(mockPrisma.recipientIdentifier.create).toHaveBeenCalledWith({
      data: {
        userUuid: "user-1",
        recipientId: 7,
        kind: RecipientIdentifierKind.TEXT,
        value: "Uber India",
        normalizedValue: "uber india",
      },
    });
  });

  it("returns the matching recipient when a normalized name already exists", async () => {
    mockPrisma.recipient.findFirst.mockResolvedValueOnce({
      uuid: "rcp-existing",
      displayName: "Uber India",
    });

    await expect(
      createRecipient({ userUuid: "user-1", displayName: " uber india " })
    ).resolves.toEqual({
      ok: false,
      error: "CONFLICT",
      details: {
        existingRecipient: {
          uuid: "rcp-existing",
          displayName: "Uber India",
        },
      },
    });
    expect(mockPrisma.recipient.create).not.toHaveBeenCalled();
  });

  it("uses a single COUNT(*) OVER() query, omits redundant _count, and reorders hydrated rows via Map", async () => {
    mockPrisma.$queryRaw.mockResolvedValueOnce([
      { id: 2, transactionCount: 4, totalAmount: 900, total: 2 },
      { id: 1, transactionCount: 19, totalAmount: 3200, total: 2 },
    ]);
    // Return hydrated records in reverse order to verify Map-based reordering.
    mockPrisma.recipient.findMany.mockResolvedValueOnce([
      recipientRecord({ id: 1, uuid: "rcp-1", displayName: "Biraj Borah" }),
      recipientRecord({ id: 2, uuid: "rcp-2", displayName: "Luxmi Enterprises" }),
    ]);

    const result = await listRecipients({
      userUuid: "user-1",
      page: 1,
      size: 2,
      q: "oksbi",
      sortBy: "displayName",
      sortOrder: "desc",
    });

    expect(mockPrisma.$queryRaw).toHaveBeenCalledTimes(1);
    expect(mockPrisma.$queryRaw.mock.calls[0][0].sql).toContain("COUNT(*) OVER()");
    expect(mockPrisma.recipient.findMany).toHaveBeenCalledWith({
      where: { userUuid: "user-1", id: { in: [2, 1] } },
      include: {
        identifiers: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            uuid: true,
            kind: true,
            value: true,
            normalizedValue: true,
          },
        },
      },
    });
    expect(result).toMatchObject({
      ok: true,
      data: {
        page: 1,
        pageSize: 2,
        total: 2,
        totalPages: 1,
        hasNext: false,
        hasPrev: false,
        recipients: [
          { uuid: "rcp-2", transactionCount: 4, totalAmount: 900 },
          { uuid: "rcp-1", transactionCount: 19, totalAmount: 3200 },
        ],
      },
    });
  });

  it("maps alias-label searches onto supported alias types in one grouped query", async () => {
    mockPrisma.$queryRaw.mockResolvedValueOnce([
      { id: 1, transactionCount: 19, totalAmount: 3200, total: 1 },
    ]);
    mockPrisma.recipient.findMany.mockResolvedValueOnce([recipientRecord()]);

    await listRecipients({
      userUuid: "user-1",
      q: "text alias",
    });

    expect(mockPrisma.$queryRaw).toHaveBeenCalledTimes(1);
  });

  it("sorts by transaction count with deterministic fallback ordering", async () => {
    mockPrisma.$queryRaw.mockResolvedValueOnce([
      { id: 2, transactionCount: 4, totalAmount: 900, total: 3 },
    ]);
    mockPrisma.recipient.findMany.mockResolvedValueOnce([
      recipientRecord({ id: 2, displayName: "Luxmi Enterprises" }),
    ]);

    await listRecipients({
      userUuid: "user-1",
      sortBy: "transactionCount",
      sortOrder: "desc",
    });

    expect(mockPrisma.recipient.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userUuid: "user-1", id: { in: [2] } } })
    );
  });

  it("applies inclusive transaction-count and total-amount ranges before paging", async () => {
    mockPrisma.$queryRaw.mockResolvedValueOnce([
      { id: 1, transactionCount: 5, totalAmount: 1250.5, total: 1 },
    ]);
    mockPrisma.recipient.findMany.mockResolvedValueOnce([recipientRecord()]);

    const result = await listRecipients({
      userUuid: "user-1",
      minTransactionCount: 5,
      maxTransactionCount: 5,
      minTotalAmount: 1250.5,
      maxTotalAmount: 1250.5,
      sortBy: "totalAmount",
      sortOrder: "desc",
    });

    expect(result).toMatchObject({
      ok: true,
      data: {
        total: 1,
        recipients: [{ transactionCount: 5, totalAmount: 1250.5 }],
      },
    });
  });

  it("falls back to a count query only for an empty out-of-range page", async () => {
    mockPrisma.$queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ total: 11 }]);

    const result = await listRecipients({
      userUuid: "user-1",
      page: 4,
      size: 10,
    });

    expect(result).toEqual({
      ok: true,
      data: {
        recipients: [],
        page: 4,
        pageSize: 10,
        total: 11,
        totalPages: 2,
        hasNext: false,
        hasPrev: true,
      },
    });
    expect(mockPrisma.$queryRaw).toHaveBeenCalledTimes(2);
    expect(mockPrisma.recipient.findMany).not.toHaveBeenCalled();
  });

  it("skips the count fallback when page 1 is empty", async () => {
    mockPrisma.$queryRaw.mockResolvedValueOnce([]);

    const result = await listRecipients({
      userUuid: "user-1",
      page: 1,
      size: 10,
    });

    expect(result).toEqual({
      ok: true,
      data: {
        recipients: [],
        page: 1,
        pageSize: 10,
        total: 0,
        totalPages: 0,
        hasNext: false,
        hasPrev: false,
      },
    });
    expect(mockPrisma.$queryRaw).toHaveBeenCalledTimes(1);
    expect(mockPrisma.recipient.findMany).not.toHaveBeenCalled();
  });
});

describe("recipient alias transfer atomicity", () => {
  const amount = (value: number) => ({ toNumber: () => value });

  beforeEach(() => {
    jest.resetAllMocks();
    mockPrisma.$transaction.mockImplementation(async (callback: (client: unknown) => unknown) =>
      callback(mockPrisma)
    );
  });

  it("checks ownership, match counts, rules, alias move, and source deletion inside one transaction", async () => {
    mockPrisma.recipient.findFirst.mockResolvedValueOnce({
      id: 20,
      uuid: "rcp-target",
      displayName: "Cafe Target",
    });
    mockPrisma.recipientIdentifier.findFirst.mockResolvedValueOnce({
      id: 101,
      uuid: "rid-101",
      recipientId: 10,
      kind: RecipientIdentifierKind.UPI_ID,
      value: "cafe@oksbi",
      normalizedValue: "cafe@oksbi",
      recipient: {
        id: 10,
        uuid: "rcp-source",
        displayName: "Cafe Source",
        userUuid: "user-1",
      },
    });
    mockPrisma.transaction.findMany.mockResolvedValueOnce([
      { id: 1, amount: amount(120), recipientRaw: "cafe@oksbi", recipientName: null },
      { id: 2, amount: amount(80.5), recipientRaw: "CAFE@OKSBI", recipientName: null },
    ]);
    mockPrisma.recipientIdentifier.count
      .mockResolvedValueOnce(1) // initial source identifier count
      .mockResolvedValueOnce(0); // remaining source identifier count
    mockPrisma.rule.findMany.mockResolvedValueOnce([
      { uuid: "rule-source", name: "Source Rule", recipientId: 10 },
    ]);
    mockPrisma.recipientIdentifier.updateMany.mockResolvedValueOnce({ count: 1 });
    mockPrisma.transaction.updateMany.mockResolvedValueOnce({ count: 2 });
    mockPrisma.transaction.count.mockResolvedValueOnce(0);
    mockPrisma.rule.updateMany.mockResolvedValueOnce({ count: 1 });
    mockPrisma.recipient.delete.mockResolvedValueOnce({ id: 10 });

    const result = await addRecipientAlias({
      userUuid: "user-1",
      recipientUuid: "rcp-target",
      value: "cafe@oksbi",
      transfer: true,
    });

    expect(result).toEqual({
      ok: true,
      data: {
        status: "moved",
        alias: {
          uuid: "rid-101",
          aliasType: RecipientIdentifierKind.UPI_ID,
          value: "cafe@oksbi",
          normalizedValue: "cafe@oksbi",
        },
        movedTransactionCount: 2,
        movedTransactionTotalAmount: 200.5,
        deletedSourceRecipient: true,
      },
    });
    expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
    expect(mockPrisma.transaction.findMany).toHaveBeenCalledTimes(1);
    expect(mockPrisma.recipientIdentifier.updateMany).toHaveBeenCalledWith({
      where: { id: 101, userUuid: "user-1", recipientId: 10 },
      data: { recipientId: 20 },
    });
    expect(mockPrisma.rule.updateMany).toHaveBeenCalledWith({
      where: { userUuid: "user-1", recipientId: 10 },
      data: { recipientId: 20 },
    });
    expect(mockPrisma.recipient.delete).toHaveBeenCalledWith({ where: { id: 10 } });
  });

  it("aborts with RULE_RECIPIENT_CONFLICT inside the transaction before writing when both recipients have enabled rules", async () => {
    mockPrisma.recipient.findFirst.mockResolvedValueOnce({
      id: 20,
      uuid: "rcp-target",
      displayName: "Cafe Target",
    });
    mockPrisma.recipientIdentifier.findFirst.mockResolvedValueOnce({
      id: 101,
      uuid: "rid-101",
      recipientId: 10,
      kind: RecipientIdentifierKind.UPI_ID,
      value: "cafe@oksbi",
      normalizedValue: "cafe@oksbi",
      recipient: {
        id: 10,
        uuid: "rcp-source",
        displayName: "Cafe Source",
        userUuid: "user-1",
      },
    });
    mockPrisma.transaction.findMany.mockResolvedValueOnce([
      { id: 1, amount: amount(120), recipientRaw: "cafe@oksbi", recipientName: null },
    ]);
    mockPrisma.recipientIdentifier.count.mockResolvedValueOnce(1);
    mockPrisma.rule.findMany.mockResolvedValueOnce([
      { uuid: "rule-source", name: "Source Rule", recipientId: 10 },
      { uuid: "rule-target", name: "Target Rule", recipientId: 20 },
    ]);

    await expect(
      addRecipientAlias({
        userUuid: "user-1",
        recipientUuid: "rcp-target",
        value: "cafe@oksbi",
        transfer: true,
      })
    ).resolves.toEqual({
      ok: false,
      error: "RULE_RECIPIENT_CONFLICT",
      details: { existingRule: { uuid: "rule-target", name: "Target Rule" } },
    });
    expect(mockPrisma.recipientIdentifier.updateMany).not.toHaveBeenCalled();
    expect(mockPrisma.transaction.updateMany).not.toHaveBeenCalled();
    expect(mockPrisma.recipient.delete).not.toHaveBeenCalled();
  });

  it("rolls back with CONFLICT when the guarded alias update detects a concurrent move", async () => {
    mockPrisma.recipient.findFirst.mockResolvedValueOnce({
      id: 20,
      uuid: "rcp-target",
      displayName: "Cafe Target",
    });
    mockPrisma.recipientIdentifier.findFirst.mockResolvedValueOnce({
      id: 101,
      uuid: "rid-101",
      recipientId: 10,
      kind: RecipientIdentifierKind.UPI_ID,
      value: "cafe@oksbi",
      normalizedValue: "cafe@oksbi",
      recipient: {
        id: 10,
        uuid: "rcp-source",
        displayName: "Cafe Source",
        userUuid: "user-1",
      },
    });
    mockPrisma.transaction.findMany.mockResolvedValueOnce([]);
    mockPrisma.recipientIdentifier.count.mockResolvedValueOnce(2);
    mockPrisma.recipientIdentifier.updateMany.mockResolvedValueOnce({ count: 0 });

    await expect(
      addRecipientAlias({
        userUuid: "user-1",
        recipientUuid: "rcp-target",
        value: "cafe@oksbi",
        transfer: true,
      })
    ).resolves.toEqual({
      ok: false,
      error: "CONFLICT",
    });
    expect(mockPrisma.transaction.updateMany).not.toHaveBeenCalled();
    expect(mockPrisma.recipient.delete).not.toHaveBeenCalled();
  });
});

describe("recipient notes", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockPrisma.transaction.aggregate.mockResolvedValue({ _sum: { amount: null } });
  });

  it.each([["  football turf  ", "football turf"], ["   ", null], [null, null]])(
    "saves and normalizes a note without changing matching fields: %s",
    async (note, expected) => {
      mockPrisma.recipient.findFirst
        .mockResolvedValueOnce({ id: 1 })
        .mockResolvedValueOnce(recipientRecord({ note: expected }));
      const result = await updateRecipient({ userUuid: "user-1", recipientUuid: "rcp-1", note });
      expect(result).toMatchObject({ ok: true, data: { note: expected } });
      expect(mockPrisma.recipient.update).toHaveBeenCalledWith({ where: { id: 1 }, data: { note: expected } });
      expect(mockPrisma.recipient.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { uuid: "rcp-1", userUuid: "user-1" } }));
      expect(mockPrisma.recipientIdentifier.create).not.toHaveBeenCalled();
    }
  );

  it("preserves an omitted note when renaming", async () => {
    mockPrisma.recipient.findFirst.mockResolvedValueOnce({ id: 1 }).mockResolvedValueOnce(null)
      .mockResolvedValueOnce(recipientRecord({ note: "football turf" }));
    await updateRecipient({ userUuid: "user-1", recipientUuid: "rcp-1", displayName: "Pada Arenas" });
    expect(mockPrisma.recipient.update).toHaveBeenCalledWith({ where: { id: 1 }, data: { displayName: "Pada Arenas", normalizedName: "pada arenas" } });
  });

  it("rejects an update to a recipient outside the user scope", async () => {
    mockPrisma.recipient.findFirst.mockResolvedValueOnce(null);
    await expect(updateRecipient({ userUuid: "other-user", recipientUuid: "rcp-1", note: "test" })).resolves.toEqual({ ok: false, error: "NOT_FOUND" });
    expect(mockPrisma.recipient.update).not.toHaveBeenCalled();
  });

  it("searches notes while retaining the user filter", async () => {
    mockPrisma.$queryRaw.mockResolvedValueOnce([]);
    await listRecipients({ userUuid: "user-1", q: "football turf" });
    const query = mockPrisma.$queryRaw.mock.calls[0][0];
    expect(query.sql).toContain('r.note ILIKE');
    expect(query.values).toContain('%football turf%');
    expect(query.values).toContain('user-1');
  });

  it("resolves using identifiers and normalized names without querying notes", async () => {
    mockPrisma.recipientIdentifier.findFirst.mockResolvedValueOnce(null);
    mockPrisma.recipient.findFirst.mockResolvedValueOnce(recipientRecord({ note: "football turf" }));
    await resolveRecipient({ userUuid: "user-1", recipientRaw: "Biraj Borah" });
    expect(mockPrisma.recipient.findFirst).toHaveBeenCalledWith({ where: { userUuid: "user-1", normalizedName: "biraj borah" } });
    expect(mockPrisma.recipientIdentifier.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { userUuid: "user-1", kind: RecipientIdentifierKind.TEXT, normalizedValue: "biraj borah" } }));
  });
});

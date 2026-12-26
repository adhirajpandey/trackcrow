import { Prisma, RecipientIdentifierKind } from "@/generated/prisma-rewrite";
import prisma from "@/lib/prisma-rewrite";
import { logger } from "@/lib/logger";
import { fail, ok, type ServiceResult } from "@/server/shared/result";

import type {
  RecipientApiDetailDto,
  RecipientDetailDto,
  RecipientDetailTransactionDto,
  RecipientDto,
  RecipientAliasTransferImpact,
  RecipientAliasWriteInput,
  RecipientAliasWriteResult,
  RecipientListInput,
  RecipientListResult,
  RecipientCreateInput,
  RecipientCreateResult,
  RecipientLookupInput,
  RecipientUpdateInput,
  RecipientUpdateResult,
  ResolveRecipientInput,
} from "./types";

type RecipientAggregateRow = {
  id: number;
  transactionCount: number | bigint | string;
  totalAmount: Prisma.Decimal | number | string | null;
  total: number | bigint | string;
};

type RecipientAggregateCountRow = {
  total: number | bigint | string;
};

class AliasTransferRollbackError extends Error {
  readonly code: "RULE_RECIPIENT_CONFLICT" | "CONFLICT" | "NOT_FOUND";
  readonly details?: Record<string, unknown>;

  constructor(
    code: "RULE_RECIPIENT_CONFLICT" | "CONFLICT" | "NOT_FOUND",
    details?: Record<string, unknown>
  ) {
    super(code);
    this.code = code;
    this.details = details;
  }
}

function toRecipientDto(record: {
  id: number;
  uuid: string;
  displayName: string;
  note: string | null;
  normalizedName: string;
  totalAmount: number;
  identifiers: Array<{
    uuid: string;
    kind: string;
    value: string;
    normalizedValue: string;
  }>;
  _count: { transactions: number };
}): RecipientDto {
  return {
    uuid: record.uuid,
    displayName: record.displayName,
    note: record.note,
    normalizedName: record.normalizedName,
    transactionCount: record._count.transactions,
    totalAmount: record.totalAmount,
    aliases: record.identifiers.map(toAliasDto),
  };
}

function toRecipientDetailTransactionDto(record: {
  id: number;
  uuid: string;
  amount: { toNumber(): number };
  currency: string;
  type: string;
  source: string;
  recipientRaw: string;
  recipientName: string | null;
  timestamp: Date;
  categoryId: number | null;
  subcategoryId: number | null;
  category: { uuid: string; name: string } | null;
  subcategory: { uuid: string; name: string } | null;
}): RecipientDetailTransactionDto {
  return {
    uuid: record.uuid,
    amount: record.amount.toNumber(),
    currency: record.currency,
    type: record.type,
    source: record.source,
    recipientRaw: record.recipientRaw,
    recipientName: record.recipientName,
    timestamp: record.timestamp.toISOString(),
    category: record.category?.name ?? null,
    subcategory: record.subcategory?.name ?? null,
    categoryUuid: record.category?.uuid ?? null,
    subcategoryUuid: record.subcategory?.uuid ?? null,
  };
}

function toRecipientDetailDto(record: {
  id: number;
  uuid: string;
  displayName: string;
  note: string | null;
  normalizedName: string;
  createdAt: Date;
  updatedAt: Date;
  identifiers: Array<{
    uuid: string;
    kind: string;
    value: string;
    normalizedValue: string;
  }>;
  transactions: Array<{
    id: number;
    uuid: string;
    amount: { toNumber(): number };
    currency: string;
    type: string;
    source: string;
    recipientRaw: string;
    recipientName: string | null;
    timestamp: Date;
    categoryId: number | null;
    subcategoryId: number | null;
    category: { uuid: string; name: string } | null;
    subcategory: { uuid: string; name: string } | null;
  }>;
}): RecipientDetailDto {
  return {
    uuid: record.uuid,
    displayName: record.displayName,
    note: record.note,
    normalizedName: record.normalizedName,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    transactionCount: record.transactions.length,
    aliases: record.identifiers.map(toAliasDto),
    linkedTransactions: record.transactions.map(toRecipientDetailTransactionDto),
  };
}

function normalizeValue(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function normalizeDisplayName(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

async function findRecipientNameConflict(userUuid: string, normalizedName: string) {
  return prisma.recipient.findFirst({
    where: { userUuid, normalizedName },
    select: { uuid: true, displayName: true },
  });
}

export async function createRecipient(
  input: RecipientCreateInput
): Promise<RecipientCreateResult> {
  const displayName = normalizeDisplayName(input.displayName);
  const normalizedName = normalizeValue(displayName);

  try {
    const duplicate = await findRecipientNameConflict(input.userUuid, normalizedName);
    if (duplicate) {
      return fail("CONFLICT", { existingRecipient: duplicate });
    }

    const recipient = await prisma.$transaction(async (transaction) => {
      const created = await transaction.recipient.create({
        data: {
          userUuid: input.userUuid,
          displayName,
          normalizedName,
        },
        select: {
          id: true,
          uuid: true,
          displayName: true,
          normalizedName: true,
        },
      });

      await transaction.recipientIdentifier.create({
        data: {
          userUuid: input.userUuid,
          recipientId: created.id,
          kind: RecipientIdentifierKind.TEXT,
          value: displayName,
          normalizedValue: normalizedName,
        },
      });

      return created;
    });

    logger.info({
      event: "recipient.created",
      userId: input.userUuid,
      recipientId: recipient.id,
    });

    return ok({
      uuid: recipient.uuid,
      displayName: recipient.displayName,
      normalizedName: recipient.normalizedName,
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const duplicate = await findRecipientNameConflict(input.userUuid, normalizedName);
      if (duplicate) {
        return fail("CONFLICT", { existingRecipient: duplicate });
      }
    }

    logger.error(
      {
        event: "recipient.create.db_failed",
        userId: input.userUuid,
        message: "Failed to create recipient",
      },
      error
    );
    return fail("INTERNAL_ERROR");
  }
}

function detectAliasType(value: string): RecipientIdentifierKind {
  const trimmed = value.trim();
  if (trimmed.includes("@")) {
    return RecipientIdentifierKind.UPI_ID;
  }

  if (trimmed === trimmed.toUpperCase() && trimmed.length > 4) {
    return RecipientIdentifierKind.CARD_MERCHANT;
  }

  return RecipientIdentifierKind.TEXT;
}

function toAliasDto(identifier: {
  uuid: string;
  kind: string;
  value: string;
  normalizedValue: string;
}) {
  return {
    uuid: identifier.uuid,
    aliasType: identifier.kind,
    value: identifier.value,
    normalizedValue: identifier.normalizedValue,
  };
}

function transactionMatchesAlias(
  transaction: { recipientRaw: string; recipientName: string | null },
  alias: { kind: string; normalizedValue: string }
) {
  return (
    detectAliasType(transaction.recipientRaw) === alias.kind &&
    normalizeValue(transaction.recipientRaw) === alias.normalizedValue
  );
}

async function buildAliasTransferImpact(input: {
  userUuid: string;
  targetRecipient: { id: number; uuid: string; displayName: string };
  sourceRecipient: { id: number; uuid: string; displayName: string };
  alias: {
    id: number;
    uuid: string;
    kind: string;
    value: string;
    normalizedValue: string;
  };
}): Promise<RecipientAliasTransferImpact> {
  const transactions = await prisma.transaction.findMany({
    where: {
      userUuid: input.userUuid,
      recipientId: input.sourceRecipient.id,
    },
    select: {
      amount: true,
      recipientRaw: true,
      recipientName: true,
    },
  });
  const matchingTransactions = transactions.filter((transaction) =>
    transactionMatchesAlias(transaction, input.alias)
  );
  const totalAmount = matchingTransactions.reduce(
    (sum, transaction) => sum + transaction.amount.toNumber(),
    0
  );

  return {
    sourceRecipient: {
      uuid: input.sourceRecipient.uuid,
      displayName: input.sourceRecipient.displayName,
    },
    targetRecipient: {
      uuid: input.targetRecipient.uuid,
      displayName: input.targetRecipient.displayName,
    },
    alias: toAliasDto(input.alias),
    transactionCount: matchingTransactions.length,
    totalAmount,
  };
}

export async function listRecipients(
  input: RecipientListInput
): Promise<RecipientListResult> {
  const page = input.page ? Math.max(1, Math.floor(input.page)) : 1;
  const pageSize = input.size ? Math.max(1, Math.min(100, Math.floor(input.size))) : 20;
  const skip = (page - 1) * pageSize;
  const q = input.q?.trim() ?? "";
  const sortBy = input.sortBy ?? "displayName";
  const sortOrder = input.sortOrder === "desc" ? "desc" : "asc";

  const normalizedSearch = normalizeValue(q);
  const kindMatches = new Set<RecipientIdentifierKind>();
  if (normalizedSearch.includes("upi")) {
    kindMatches.add(RecipientIdentifierKind.UPI_ID);
  }
  if (normalizedSearch.includes("card")) {
    kindMatches.add(RecipientIdentifierKind.CARD_MERCHANT);
  }
  if (normalizedSearch.includes("text") || normalizedSearch.includes("alias")) {
    kindMatches.add(RecipientIdentifierKind.TEXT);
  }

  try {
    const searchClause = q
      ? Prisma.sql`
          AND (
            r."displayName" ILIKE ${`%${q}%`}
            OR r.note ILIKE ${`%${q}%`}
            OR r."normalized_name" ILIKE ${`%${normalizedSearch}%`}
            OR EXISTS (
              SELECT 1
              FROM "recipient_identifier" ri
              WHERE ri."recipient_id" = r.id
                AND (
                  ri.value ILIKE ${`%${q}%`}
                  OR ri."normalized_value" ILIKE ${`%${normalizedSearch}%`}
                  ${
                    kindMatches.size > 0
                      ? Prisma.sql`OR ri.kind IN (${Prisma.join(
                          [...kindMatches].map((kind) => Prisma.sql`${kind}`)
                        )})`
                      : Prisma.empty
                  }
                )
            )
          )
        `
      : Prisma.empty;
    const havingConditions: Prisma.Sql[] = [];
    if (input.minTransactionCount !== undefined) {
      havingConditions.push(Prisma.sql`COUNT(t.id) >= ${input.minTransactionCount}`);
    }
    if (input.maxTransactionCount !== undefined) {
      havingConditions.push(Prisma.sql`COUNT(t.id) <= ${input.maxTransactionCount}`);
    }
    if (input.minTotalAmount !== undefined) {
      havingConditions.push(
        Prisma.sql`COALESCE(SUM(t.amount), 0) >= ${input.minTotalAmount}`
      );
    }
    if (input.maxTotalAmount !== undefined) {
      havingConditions.push(
        Prisma.sql`COALESCE(SUM(t.amount), 0) <= ${input.maxTotalAmount}`
      );
    }
    const havingClause =
      havingConditions.length > 0
        ? Prisma.sql`HAVING ${Prisma.join(havingConditions, " AND ")}`
        : Prisma.empty;
    const aggregateCandidates = Prisma.sql`
      SELECT
        r.id,
        r."displayName",
        COUNT(t.id)::int AS "transactionCount",
        COALESCE(SUM(t.amount), 0) AS "totalAmount"
      FROM "recipient" r
      LEFT JOIN "transaction" t
        ON t."recipient_id" = r.id
        AND t."user_uuid" = r."user_uuid"
      WHERE
        r."user_uuid" = ${input.userUuid}
        AND (
          EXISTS (
            SELECT 1
            FROM "recipient_identifier" ri_non_empty
            WHERE ri_non_empty."recipient_id" = r.id
          )
          OR EXISTS (
            SELECT 1
            FROM "transaction" t_non_empty
            WHERE t_non_empty."recipient_id" = r.id
              AND t_non_empty."user_uuid" = r."user_uuid"
          )
        )
        ${searchClause}
      GROUP BY r.id, r."displayName"
      ${havingClause}
    `;
    const orderClause =
      sortBy === "displayName"
        ? Prisma.sql`candidates."displayName" ${Prisma.raw(sortOrder.toUpperCase())}, candidates.id ASC`
        : sortBy === "totalAmount"
          ? Prisma.sql`candidates."totalAmount" ${Prisma.raw(sortOrder.toUpperCase())}, candidates."displayName" ASC, candidates.id ASC`
          : Prisma.sql`candidates."transactionCount" ${Prisma.raw(sortOrder.toUpperCase())}, candidates."displayName" ASC, candidates.id ASC`;
    const aggregateRows = await prisma.$queryRaw<RecipientAggregateRow[]>(Prisma.sql`
      SELECT
        candidates.id,
        candidates."transactionCount",
        candidates."totalAmount",
        COUNT(*) OVER()::int AS total
      FROM (${aggregateCandidates}) candidates
      ORDER BY ${orderClause}
      OFFSET ${skip}
      LIMIT ${pageSize}
    `);

    let total = 0;
    if (aggregateRows.length > 0) {
      total = Number(aggregateRows[0]?.total ?? 0);
    } else if (page > 1) {
      const countRows = await prisma.$queryRaw<RecipientAggregateCountRow[]>(Prisma.sql`
        SELECT COUNT(*)::int AS total
        FROM (${aggregateCandidates}) candidates
      `);
      total = Number(countRows[0]?.total ?? 0);
    }
    const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
    const aggregateTotalsByRecipientId = new Map(
      aggregateRows.map((row) => [row.id, Number(row.totalAmount ?? 0)])
    );
    const aggregateCountsByRecipientId = new Map(
      aggregateRows.map((row) => [row.id, Number(row.transactionCount ?? 0)])
    );
    const aggregateSortedRecipientIds = aggregateRows.map((row) => row.id);
    const recipients =
      aggregateSortedRecipientIds.length > 0
        ? await prisma.recipient.findMany({
            where: {
              userUuid: input.userUuid,
              id: { in: aggregateSortedRecipientIds },
            },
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
          })
        : [];
    const recipientsById = new Map(
      recipients.map((recipient) => [recipient.id, recipient])
    );
    const orderedRecipients = aggregateSortedRecipientIds
      .map((recipientId) => recipientsById.get(recipientId))
      .filter((recipient): recipient is (typeof recipients)[number] => Boolean(recipient));

    return ok({
      recipients: orderedRecipients.map((recipient) =>
        toRecipientDto({
          ...recipient,
          totalAmount: aggregateTotalsByRecipientId.get(recipient.id) ?? 0,
          _count: {
            transactions: aggregateCountsByRecipientId.get(recipient.id) ?? 0,
          },
        })
      ),
      page,
      pageSize,
      total,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1 && totalPages > 0,
    });
  } catch (error) {
    logger.error(
      {
        event: "recipient.list.db_failed",
        userId: input.userUuid,
        message: "Failed to list recipients",
      },
      error
    );
    return fail("INTERNAL_ERROR");
  }
}

export async function getRecipient(
  input: RecipientLookupInput
): Promise<ServiceResult<RecipientDto, "NOT_FOUND" | "INTERNAL_ERROR">> {
  try {
    const recipient = await prisma.recipient.findFirst({
      where: { uuid: input.recipientUuid, userUuid: input.userUuid },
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
        _count: {
          select: { transactions: true },
        },
      },
    });

    if (!recipient) {
      return fail("NOT_FOUND");
    }

    const totals = await prisma.transaction.aggregate({
      where: {
        userUuid: input.userUuid,
        recipientId: recipient.id,
      },
      _sum: {
        amount: true,
      },
    });

    return ok(
      toRecipientDto({
        ...recipient,
        totalAmount: totals._sum.amount?.toNumber() ?? 0,
      })
    );
  } catch (error) {
    logger.error(
      {
        event: "recipient.read.db_failed",
        userId: input.userUuid,
        recipientUuid: input.recipientUuid,
        message: "Failed to get recipient",
      },
      error
    );
    return fail("INTERNAL_ERROR");
  }
}

export async function getRecipientDetail(
  input: RecipientLookupInput
): Promise<ServiceResult<RecipientDetailDto, "NOT_FOUND" | "INTERNAL_ERROR">> {
  try {
    const recipient = await prisma.recipient.findFirst({
      where: { uuid: input.recipientUuid, userUuid: input.userUuid },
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
        transactions: {
          orderBy: [{ timestamp: "desc" }, { id: "desc" }],
          select: {
            id: true,
            uuid: true,
            amount: true,
            currency: true,
            type: true,
            source: true,
            recipientRaw: true,
            recipientName: true,
            timestamp: true,
            categoryId: true,
            subcategoryId: true,
            category: {
              select: { uuid: true, name: true },
            },
            subcategory: {
              select: { uuid: true, name: true },
            },
          },
        },
      },
    });

    if (!recipient) {
      return fail("NOT_FOUND");
    }

    return ok(toRecipientDetailDto(recipient));
  } catch (error) {
    logger.error(
      {
        event: "recipient.detail.db_failed",
        userId: input.userUuid,
        recipientUuid: input.recipientUuid,
        message: "Failed to get recipient detail",
      },
      error
    );
    return fail("INTERNAL_ERROR");
  }
}

export async function getRecipientApiDetail(
  input: RecipientLookupInput
): Promise<ServiceResult<RecipientApiDetailDto, "NOT_FOUND" | "INTERNAL_ERROR">> {
  const result = await getRecipientDetail(input);
  if (!result.ok) return result;

  try {
    const recipient = result.data;
    const existingRule = await prisma.rule.findFirst({
      where: {
        userUuid: input.userUuid,
        recipient: { uuid: input.recipientUuid },
        deletedAt: null,
      },
      orderBy: [{ isEnabled: "desc" }, { updatedAt: "desc" }, { uuid: "asc" }],
      select: { uuid: true },
    });
    const categories = new Map<string, NonNullable<RecipientApiDetailDto["dominantCategory"]>>();
    let totalAmount = 0;
    let uncategorizedCount = 0;
    for (const transaction of recipient.linkedTransactions) {
      totalAmount += transaction.amount;
      if (!transaction.categoryUuid) {
        uncategorizedCount += 1;
        continue;
      }
      const category = categories.get(transaction.categoryUuid) ?? {
        uuid: transaction.categoryUuid,
        name: transaction.category!,
        transactionCount: 0,
        totalAmount: 0,
      };
      category.transactionCount += 1;
      category.totalAmount += transaction.amount;
      categories.set(category.uuid, category);
    }
    const dominantCategory = [...categories.values()].sort(
      (left, right) => right.transactionCount - left.transactionCount ||
        right.totalAmount - left.totalAmount || left.uuid.localeCompare(right.uuid)
    )[0] ?? null;

    return ok({
      ...recipient,
      stats: {
        totalAmount,
        averagePayment: recipient.transactionCount > 0 ? totalAmount / recipient.transactionCount : 0,
        uncategorizedCount,
        firstPaidAt: recipient.linkedTransactions.at(-1)?.timestamp ?? null,
        lastPaidAt: recipient.linkedTransactions[0]?.timestamp ?? null,
      },
      existingRuleUuid: existingRule?.uuid ?? null,
      dominantCategory,
    });
  } catch (error) {
    logger.error({
      event: "recipient.api_detail.db_failed",
      userId: input.userUuid,
      recipientUuid: input.recipientUuid,
      message: "Failed to get recipient API detail",
    }, error);
    return fail("INTERNAL_ERROR");
  }
}

export async function updateRecipient(
  input: RecipientUpdateInput
): Promise<RecipientUpdateResult> {
  const displayName = input.displayName?.trim();
  const normalizedName = displayName === undefined ? undefined : normalizeValue(displayName);

  try {
    const existing = await prisma.recipient.findFirst({
      where: { uuid: input.recipientUuid, userUuid: input.userUuid },
      select: { id: true },
    });
    if (!existing) {
      return fail("NOT_FOUND");
    }

    const duplicate = normalizedName === undefined ? null : await prisma.recipient.findFirst({
      where: {
        userUuid: input.userUuid,
        normalizedName,
        id: { not: existing.id },
      },
      select: { id: true },
    });
    if (duplicate) {
      return fail("CONFLICT");
    }

    await prisma.recipient.update({
      where: { id: existing.id },
      data: {
        ...(displayName !== undefined ? { displayName, normalizedName } : {}),
        ...(input.note !== undefined ? { note: input.note?.trim() || null } : {}),
      },
    });

    return getRecipient(input);
  } catch (error) {
    logger.error(
      {
        event: "recipient.update.db_failed",
        userId: input.userUuid,
        recipientUuid: input.recipientUuid,
        message: "Failed to update recipient",
      },
      error
    );
    return fail("INTERNAL_ERROR");
  }
}

export async function addRecipientAlias(
  input: RecipientAliasWriteInput
): Promise<RecipientAliasWriteResult> {
  const value = input.value.trim();
  const normalizedValue = normalizeValue(value);
  const kind =
    input.aliasType && input.aliasType !== "AUTO" ? input.aliasType : detectAliasType(value);

  try {
    if (!input.transfer) {
      const targetRecipient = await prisma.recipient.findFirst({
        where: { uuid: input.recipientUuid, userUuid: input.userUuid },
        select: { id: true, uuid: true, displayName: true },
      });
      if (!targetRecipient) {
        return fail("NOT_FOUND");
      }

      const existingIdentifier = await prisma.recipientIdentifier.findFirst({
        where: {
          userUuid: input.userUuid,
          kind,
          normalizedValue,
        },
        include: {
          recipient: {
            select: { id: true, uuid: true, displayName: true },
          },
        },
      });

      if (!existingIdentifier) {
        const created = await prisma.recipientIdentifier.create({
          data: {
            userUuid: input.userUuid,
            recipientId: targetRecipient.id,
            kind,
            value,
            normalizedValue,
          },
          select: {
            id: true,
            uuid: true,
            kind: true,
            value: true,
            normalizedValue: true,
          },
        });

        logger.info({
          event: "recipient.alias_added",
          userId: input.userUuid,
          recipientId: targetRecipient.id,
          aliasType: kind,
          status: "created",
        });

        return ok({
          status: "created",
          alias: toAliasDto(created),
          movedTransactionCount: 0,
          movedTransactionTotalAmount: 0,
          deletedSourceRecipient: false,
        });
      }

      if (existingIdentifier.recipientId === targetRecipient.id) {
        return ok({
          status: "already_linked",
          alias: toAliasDto(existingIdentifier),
          movedTransactionCount: 0,
          movedTransactionTotalAmount: 0,
          deletedSourceRecipient: false,
        });
      }

      const sourceRecipient = {
        id: existingIdentifier.recipient.id,
        uuid: existingIdentifier.recipient.uuid,
        displayName: existingIdentifier.recipient.displayName,
      };
      const impact = await buildAliasTransferImpact({
        userUuid: input.userUuid,
        targetRecipient,
        sourceRecipient,
        alias: existingIdentifier,
      });

      return fail("CONFLICT", impact);
    }

    const txOutcome = await prisma.$transaction(async (tx) => {
      const targetRecipient = await tx.recipient.findFirst({
        where: { uuid: input.recipientUuid, userUuid: input.userUuid },
        select: { id: true, uuid: true, displayName: true },
      });
      if (!targetRecipient) {
        throw new AliasTransferRollbackError("NOT_FOUND");
      }

      const existingIdentifier = await tx.recipientIdentifier.findFirst({
        where: {
          userUuid: input.userUuid,
          kind,
          normalizedValue,
        },
        include: {
          recipient: {
            select: { id: true, uuid: true, displayName: true, userUuid: true },
          },
        },
      });

      if (!existingIdentifier) {
        const created = await tx.recipientIdentifier.create({
          data: {
            userUuid: input.userUuid,
            recipientId: targetRecipient.id,
            kind,
            value,
            normalizedValue,
          },
          select: {
            id: true,
            uuid: true,
            kind: true,
            value: true,
            normalizedValue: true,
          },
        });

        return {
          status: "created" as const,
          targetRecipientId: targetRecipient.id,
          identifier: created,
          movedTransactionCount: 0,
          movedTransactionTotalAmount: 0,
          deletedSourceRecipient: false,
        };
      }

      if (existingIdentifier.recipientId === targetRecipient.id) {
        return {
          status: "already_linked" as const,
          targetRecipientId: targetRecipient.id,
          identifier: existingIdentifier,
          movedTransactionCount: 0,
          movedTransactionTotalAmount: 0,
          deletedSourceRecipient: false,
        };
      }

      const sourceRecipient = existingIdentifier.recipient;
      if (sourceRecipient.userUuid !== input.userUuid) {
        throw new AliasTransferRollbackError("NOT_FOUND");
      }

      const [sourceTransactions, sourceIdentifierCount] = await Promise.all([
        tx.transaction.findMany({
          where: {
            userUuid: input.userUuid,
            recipientId: sourceRecipient.id,
          },
          select: {
            id: true,
            amount: true,
            recipientRaw: true,
            recipientName: true,
          },
        }),
        tx.recipientIdentifier.count({
          where: { userUuid: input.userUuid, recipientId: sourceRecipient.id },
        }),
      ]);

      const matchingTransactions = sourceTransactions.filter((transaction) =>
        transactionMatchesAlias(transaction, {
          kind,
          normalizedValue,
        })
      );
      const matchingTransactionIds = matchingTransactions.map((transaction) => transaction.id);
      const movedTransactionTotalAmount = matchingTransactions.reduce(
        (sum, transaction) => sum + transaction.amount.toNumber(),
        0
      );
      const sourceWillBeDeleted =
        sourceIdentifierCount === 1 &&
        matchingTransactionIds.length === sourceTransactions.length;

      if (sourceWillBeDeleted) {
        const enabledRules = await tx.rule.findMany({
          where: {
            userUuid: input.userUuid,
            deletedAt: null,
            isEnabled: true,
            recipientId: { in: [sourceRecipient.id, targetRecipient.id] },
          },
          select: { uuid: true, name: true, recipientId: true },
        });
        const sourceRule = enabledRules.find((rule) => rule.recipientId === sourceRecipient.id);
        const targetRule = enabledRules.find((rule) => rule.recipientId === targetRecipient.id);
        if (sourceRule && targetRule) {
          throw new AliasTransferRollbackError("RULE_RECIPIENT_CONFLICT", {
            existingRule: { uuid: targetRule.uuid, name: targetRule.name },
          });
        }
      }

      const movedAlias = await tx.recipientIdentifier.updateMany({
        where: {
          id: existingIdentifier.id,
          userUuid: input.userUuid,
          recipientId: sourceRecipient.id,
        },
        data: { recipientId: targetRecipient.id },
      });
      if (movedAlias.count !== 1) {
        throw new AliasTransferRollbackError("CONFLICT");
      }

      let movedTransactionCount = 0;
      if (matchingTransactionIds.length > 0) {
        const movedTransactions = await tx.transaction.updateMany({
          where: {
            userUuid: input.userUuid,
            recipientId: sourceRecipient.id,
            id: { in: matchingTransactionIds },
          },
          data: { recipientId: targetRecipient.id },
        });
        movedTransactionCount = movedTransactions.count;
      }

      const [remainingIdentifiers, remainingTransactions] = await Promise.all([
        tx.recipientIdentifier.count({
          where: {
            userUuid: input.userUuid,
            recipientId: sourceRecipient.id,
          },
        }),
        tx.transaction.count({
          where: {
            userUuid: input.userUuid,
            recipientId: sourceRecipient.id,
          },
        }),
      ]);

      const deletedSourceRecipient =
        remainingIdentifiers === 0 && remainingTransactions === 0;

      if (deletedSourceRecipient) {
        if (!sourceWillBeDeleted) {
          const enabledRules = await tx.rule.findMany({
            where: {
              userUuid: input.userUuid,
              deletedAt: null,
              isEnabled: true,
              recipientId: { in: [sourceRecipient.id, targetRecipient.id] },
            },
            select: { uuid: true, name: true, recipientId: true },
          });
          const sourceRule = enabledRules.find((rule) => rule.recipientId === sourceRecipient.id);
          const targetRule = enabledRules.find((rule) => rule.recipientId === targetRecipient.id);
          if (sourceRule && targetRule) {
            throw new AliasTransferRollbackError("RULE_RECIPIENT_CONFLICT", {
              existingRule: { uuid: targetRule.uuid, name: targetRule.name },
            });
          }
        }

        await tx.rule.updateMany({
          where: { userUuid: input.userUuid, recipientId: sourceRecipient.id },
          data: { recipientId: targetRecipient.id },
        });
        await tx.recipient.delete({
          where: { id: sourceRecipient.id },
        });
      }

      return {
        status: "moved" as const,
        targetRecipientId: targetRecipient.id,
        identifier: {
          id: existingIdentifier.id,
          uuid: existingIdentifier.uuid,
          kind: existingIdentifier.kind,
          value: existingIdentifier.value,
          normalizedValue: existingIdentifier.normalizedValue,
        },
        movedTransactionCount,
        movedTransactionTotalAmount,
        deletedSourceRecipient,
      };
    });

    if (txOutcome.status === "created" || txOutcome.status === "moved") {
      logger.info({
        event: "recipient.alias_added",
        userId: input.userUuid,
        recipientId: txOutcome.targetRecipientId,
        aliasType: kind,
        status: txOutcome.status,
        ...(txOutcome.status === "moved"
          ? { movedTransactionCount: txOutcome.movedTransactionCount }
          : {}),
      });
    }

    return ok({
      status: txOutcome.status,
      alias: toAliasDto(txOutcome.identifier),
      movedTransactionCount: txOutcome.movedTransactionCount,
      movedTransactionTotalAmount: txOutcome.movedTransactionTotalAmount,
      deletedSourceRecipient: txOutcome.deletedSourceRecipient,
    });
  } catch (error) {
    if (error instanceof AliasTransferRollbackError) {
      return fail(error.code, error.details);
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const targetRecipient = await prisma.recipient.findFirst({
        where: { uuid: input.recipientUuid, userUuid: input.userUuid },
        select: { id: true },
      });
      const existingRule = targetRecipient
        ? await prisma.rule.findFirst({
            where: {
              userUuid: input.userUuid,
              recipientId: targetRecipient.id,
              isEnabled: true,
              deletedAt: null,
            },
            select: { uuid: true, name: true },
          })
        : null;
      if (existingRule) {
        return fail("RULE_RECIPIENT_CONFLICT", { existingRule });
      }
    }
    logger.error(
      {
        event: "recipient.alias_add.db_failed",
        userId: input.userUuid,
        recipientUuid: input.recipientUuid,
        aliasType: kind,
        message: "Failed to add recipient alias",
      },
      error
    );
    return fail("INTERNAL_ERROR");
  }
}

/** Resolves or creates a recipient and identifier within the supplied database transaction. */
export async function resolveRecipient(
  input: ResolveRecipientInput,
  db: Prisma.TransactionClient = prisma
): Promise<
  ServiceResult<
    {
      recipientId: number;
      recipientUuid: string;
      displayName: string;
    },
    "INTERNAL_ERROR"
  >
> {
  const recipientRaw = input.recipientRaw.trim();
  const normalizedRaw = normalizeValue(recipientRaw);
  const displayName = (input.recipientName?.trim() || recipientRaw).trim();
  const normalizedName = normalizeValue(displayName);
  const aliasType = detectAliasType(recipientRaw);

  try {
    const existingIdentifier = await db.recipientIdentifier.findFirst({
      where: {
        userUuid: input.userUuid,
        kind: aliasType,
        normalizedValue: normalizedRaw,
      },
      include: {
        recipient: true,
      },
    });

    if (existingIdentifier) {
      return ok({
        recipientId: existingIdentifier.recipientId,
        recipientUuid: existingIdentifier.recipient.uuid,
        displayName: existingIdentifier.recipient.displayName,
      });
    }

    const existingRecipient = await db.recipient.findFirst({
      where: {
        userUuid: input.userUuid,
        normalizedName,
      },
    });

    const recipient =
      existingRecipient ??
      (await db.recipient.create({
        data: {
          userUuid: input.userUuid,
          displayName,
          normalizedName,
        },
      }));

    await db.recipientIdentifier.create({
      data: {
        userUuid: input.userUuid,
        recipientId: recipient.id,
        kind: aliasType,
        value: recipientRaw,
        normalizedValue: normalizedRaw,
      },
    });

    return ok({
      recipientId: recipient.id,
      recipientUuid: recipient.uuid,
      displayName: recipient.displayName,
    });
  } catch (error) {
    logger.error(
      {
        event: "recipient.resolve.db_failed",
        userId: input.userUuid,
        message: "Failed to resolve recipient",
      },
      error
    );
    return fail("INTERNAL_ERROR");
  }
}

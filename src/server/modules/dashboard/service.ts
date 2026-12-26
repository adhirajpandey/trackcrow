import { Prisma } from "@/generated/prisma-rewrite";
import prisma from "@/lib/prisma-rewrite";
import { logger } from "@/lib/logger";
import { fail, ok, type ServiceResult } from "@/server/shared/result";

import type { DashboardRangeInput, SpendingByPeriodInput } from "./types";

const IST_OFFSET_MINUTES = 330;

type DashboardSummaryRow = {
  totalSpend: Prisma.Decimal | number | string | null;
  averageSpend: Prisma.Decimal | number | string | null;
  transactionCount: number | bigint | string;
  categorizedCount: number | bigint | string;
  uncategorizedAmount: Prisma.Decimal | number | string | null;
};

type PeriodSpendingRow = {
  period: string;
  totalSpend: Prisma.Decimal | number | string | null;
  transactionCount: number | bigint | string;
};

type DailyActivityRow = {
  day: string;
  totalSpend: Prisma.Decimal | number | string | null;
  transactionCount: number | bigint | string;
  uncategorizedCount: number | bigint | string;
};

type TopRecipientRow = {
  recipientUuid: string | null;
  recipient: string;
  transactionCount: number | bigint | string;
  totalAmount: Prisma.Decimal | number | string | null;
  uncategorizedCount: number | bigint | string;
  uncategorizedAmount: Prisma.Decimal | number | string | null;
  totalRecipientCount: number | bigint | string;
};

type RecipientDayActivityRow = {
  recipientId: number;
  recipientUuid: string | null;
  recipient: string;
  day: string;
  transactionCount: number | bigint | string;
  totalAmount: Prisma.Decimal | number | string | null;
  uncategorizedCount: number | bigint | string;
  uncategorizedAmount: Prisma.Decimal | number | string | null;
};

type RecipientCategoryRow = {
  recipientId: number;
  categoryName: string;
};

type PatternSlotRecipientRow = {
  weekday: number | bigint | string;
  hour: number | bigint | string;
  recipient: string;
  transactionCount: number | bigint | string;
  totalSpend: Prisma.Decimal | number | string | null;
};

function toDecimal(value: Prisma.Decimal | number | string | null | undefined) {
  return new Prisma.Decimal(value ?? 0);
}

function buildRawTimestampFilter(input: { startDate?: Date; endDate?: Date }) {
  const parts: Prisma.Sql[] = [];
  if (input.startDate) {
    parts.push(Prisma.sql`AND t."timestamp" >= ${input.startDate}`);
  }
  if (input.endDate) {
    parts.push(Prisma.sql`AND t."timestamp" <= ${input.endDate}`);
  }
  return parts.length > 0 ? Prisma.join(parts, " ") : Prisma.empty;
}

function buildDateFilter(input: { startDate?: Date; endDate?: Date }) {
  return {
    ...(input.startDate || input.endDate
      ? {
          timestamp: {
            ...(input.startDate ? { gte: input.startDate } : {}),
            ...(input.endDate ? { lte: input.endDate } : {}),
          },
        }
      : {}),
  };
}

function buildRawMessageDateFilter(input: { startDate?: Date; endDate?: Date }) {
  return {
    ...(input.startDate || input.endDate
      ? {
          receivedAt: {
            ...(input.startDate ? { gte: input.startDate } : {}),
            ...(input.endDate ? { lte: input.endDate } : {}),
          },
        }
      : {}),
  };
}

function getIstDateParts(date: Date) {
  const istDate = new Date(date.getTime() + IST_OFFSET_MINUTES * 60 * 1000);

  return {
    year: istDate.getUTCFullYear(),
    month: istDate.getUTCMonth() + 1,
    day: istDate.getUTCDate(),
  };
}

function formatPeriodPart(value: number) {
  return String(value).padStart(2, "0");
}

function getPeriodKey(date: Date, granularity: NonNullable<SpendingByPeriodInput["granularity"]>) {
  const ist = getIstDateParts(date);

  if (granularity === "day") {
    return `${ist.year}-${formatPeriodPart(ist.month)}-${formatPeriodPart(ist.day)}`;
  }

  if (granularity === "week") {
    const istMidnight = new Date(Date.UTC(ist.year, ist.month - 1, ist.day));
    const day = istMidnight.getUTCDay();
    const daysSinceMonday = (day + 6) % 7;
    const monday = new Date(istMidnight);
    monday.setUTCDate(monday.getUTCDate() - daysSinceMonday);
    return monday.toISOString().slice(0, 10);
  }

  if (granularity === "year") {
    return String(ist.year);
  }

  return `${ist.year}-${formatPeriodPart(ist.month)}`;
}

function getCanonicalRecipientLabel(input: {
  recipientDisplayName?: string | null;
  recipientName?: string | null;
  recipientRaw?: string | null;
  fallbackLabel: string;
}) {
  return (
    input.recipientDisplayName?.trim() ||
    input.recipientName?.trim() ||
    input.recipientRaw?.trim() ||
    input.fallbackLabel
  );
}

async function queryDashboardSummary(input: DashboardRangeInput) {
  const rows = await prisma.$queryRaw<DashboardSummaryRow[]>(Prisma.sql`
    SELECT
      COALESCE(SUM(t."amount"), 0) AS "totalSpend",
      COALESCE(AVG(t."amount"), 0) AS "averageSpend",
      COUNT(*)::int AS "transactionCount",
      COUNT(t."category_id")::int AS "categorizedCount",
      COALESCE(SUM(t."amount") FILTER (WHERE t."category_id" IS NULL), 0) AS "uncategorizedAmount"
    FROM "transaction" t
    WHERE t."user_uuid" = ${input.userUuid}
      ${buildRawTimestampFilter(input)}
  `);

  const row = rows[0];
  const transactionCount = Number(row?.transactionCount ?? 0);
  const categorizedCount = Number(row?.categorizedCount ?? 0);

  return {
    totalSpend: Number(row?.totalSpend ?? 0),
    transactionCount,
    categorizedCount,
    uncategorizedCount: transactionCount - categorizedCount,
    averageSpend: Number(row?.averageSpend ?? 0),
    uncategorizedAmount: Number(row?.uncategorizedAmount ?? 0),
  };
}

export async function getDashboardSummary(
  input: DashboardRangeInput
): Promise<
  ServiceResult<
    {
      totalSpend: number;
      transactionCount: number;
      categorizedCount: number;
      uncategorizedCount: number;
      averageSpend: number;
    },
    "INTERNAL_ERROR"
  >
> {
  try {
    const summary = await queryDashboardSummary(input);
    return ok({
      totalSpend: summary.totalSpend,
      transactionCount: summary.transactionCount,
      categorizedCount: summary.categorizedCount,
      uncategorizedCount: summary.uncategorizedCount,
      averageSpend: summary.averageSpend,
    });
  } catch (error) {
    logger.error(
      {
        event: "dashboard.summary.db_failed",
        userId: input.userUuid,
        message: "Failed to load dashboard summary",
      },
      error
    );
    return fail("INTERNAL_ERROR");
  }
}

export async function getDashboardSummaryWithUncategorized(
  input: DashboardRangeInput
): Promise<
  ServiceResult<
    {
      totalSpend: number;
      transactionCount: number;
      categorizedCount: number;
      uncategorizedCount: number;
      averageSpend: number;
      uncategorizedAmount: number;
    },
    "INTERNAL_ERROR"
  >
> {
  try {
    return ok(await queryDashboardSummary(input));
  } catch (error) {
    logger.error(
      {
        event: "dashboard.summary.db_failed",
        userId: input.userUuid,
        message: "Failed to load dashboard summary",
      },
      error
    );
    return fail("INTERNAL_ERROR");
  }
}

export async function getSpendingByCategory(
  input: DashboardRangeInput
): Promise<
  ServiceResult<
    Array<{
      category: string;
      totalSpend: number;
      transactionCount: number;
      topSubcategory: {
        name: string;
        totalSpend: number;
        transactionCount: number;
      } | null;
    }>,
    "INTERNAL_ERROR"
  >
> {
  const where = {
    userUuid: input.userUuid,
    ...buildDateFilter(input),
  };

  try {
    const grouped = await prisma.transaction.groupBy({
      by: ["categoryId", "subcategoryId"],
      where,
      _sum: { amount: true },
      _count: { _all: true },
    });

    if (grouped.length === 0) {
      return ok([]);
    }

    const categoryIds = [
      ...new Set(
        grouped
          .map((row) => row.categoryId)
          .filter((id): id is number => id !== null)
      ),
    ];
    const subcategoryIds = [
      ...new Set(
        grouped
          .map((row) => row.subcategoryId)
          .filter((id): id is number => id !== null)
      ),
    ];

    const [categories, subcategories] = await Promise.all([
      categoryIds.length > 0
        ? prisma.category.findMany({
            where: { userUuid: input.userUuid, id: { in: categoryIds } },
            select: { id: true, name: true },
          })
        : Promise.resolve([]),
      subcategoryIds.length > 0
        ? prisma.subcategory.findMany({
            where: { userUuid: input.userUuid, id: { in: subcategoryIds } },
            select: { id: true, name: true },
          })
        : Promise.resolve([]),
    ]);

    const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
    const subcategoryNames = new Map(
      subcategories.map((subcategory) => [subcategory.id, subcategory.name])
    );

    const groups = new Map<
      string,
      {
        totalSpend: Prisma.Decimal;
        transactionCount: number;
        subcategories: Map<
          string,
          { totalSpend: Prisma.Decimal; transactionCount: number }
        >;
      }
    >();

    for (const row of grouped) {
      const categoryName =
        row.categoryId !== null ? (categoryNames.get(row.categoryId) ?? null) : null;
      const subcategoryName =
        row.subcategoryId !== null
          ? (subcategoryNames.get(row.subcategoryId) ?? null)
          : null;
      const key = categoryName ?? "Uncategorized";
      const amount = toDecimal(row._sum.amount);
      const count = row._count._all;

      const current = groups.get(key) ?? {
        totalSpend: new Prisma.Decimal(0),
        transactionCount: 0,
        subcategories: new Map<
          string,
          { totalSpend: Prisma.Decimal; transactionCount: number }
        >(),
      };
      current.totalSpend = current.totalSpend.plus(amount);
      current.transactionCount += count;

      if (categoryName && subcategoryName) {
        const subcategory = current.subcategories.get(subcategoryName) ?? {
          totalSpend: new Prisma.Decimal(0),
          transactionCount: 0,
        };
        subcategory.totalSpend = subcategory.totalSpend.plus(amount);
        subcategory.transactionCount += count;
        current.subcategories.set(subcategoryName, subcategory);
      }

      groups.set(key, current);
    }

    return ok(
      [...groups.entries()]
        .map(([category, data]) => {
          const topSubcategory =
            [...data.subcategories.entries()]
              .map(([name, subcategory]) => ({
                name,
                totalSpend: subcategory.totalSpend.toNumber(),
                transactionCount: subcategory.transactionCount,
              }))
              .sort((left, right) => {
                if (right.totalSpend !== left.totalSpend) {
                  return right.totalSpend - left.totalSpend;
                }

                if (right.transactionCount !== left.transactionCount) {
                  return right.transactionCount - left.transactionCount;
                }

                return left.name.localeCompare(right.name);
              })[0] ?? null;

          return {
            category,
            totalSpend: data.totalSpend.toNumber(),
            transactionCount: data.transactionCount,
            topSubcategory,
          };
        })
        .sort((left, right) => {
          if (right.totalSpend !== left.totalSpend) {
            return right.totalSpend - left.totalSpend;
          }

          return left.category.localeCompare(right.category);
        })
    );
  } catch (error) {
    logger.error(
      {
        event: "dashboard.category_spending.db_failed",
        userId: input.userUuid,
        message: "Failed to load spending by category",
      },
      error
    );
    return fail("INTERNAL_ERROR");
  }
}

export async function getSpendingByPeriod(
  input: SpendingByPeriodInput
): Promise<
  ServiceResult<
    Array<{
      period: string;
      totalSpend: number;
      transactionCount: number;
    }>,
    "INTERNAL_ERROR"
  >
> {
  const granularity = input.granularity ?? "month";
  const periodExpression =
    granularity === "day"
      ? Prisma.sql`to_char(date_trunc('day', t."timestamp" AT TIME ZONE 'Asia/Kolkata'), 'YYYY-MM-DD')`
      : granularity === "week"
        ? Prisma.sql`to_char(date_trunc('week', t."timestamp" AT TIME ZONE 'Asia/Kolkata'), 'YYYY-MM-DD')`
        : granularity === "year"
          ? Prisma.sql`to_char(date_trunc('year', t."timestamp" AT TIME ZONE 'Asia/Kolkata'), 'YYYY')`
          : Prisma.sql`to_char(date_trunc('month', t."timestamp" AT TIME ZONE 'Asia/Kolkata'), 'YYYY-MM')`;

  try {
    const rows = await prisma.$queryRaw<PeriodSpendingRow[]>(Prisma.sql`
      SELECT
        ${periodExpression} AS "period",
        COALESCE(SUM(t."amount"), 0) AS "totalSpend",
        COUNT(*)::int AS "transactionCount"
      FROM "transaction" t
      WHERE t."user_uuid" = ${input.userUuid}
        ${buildRawTimestampFilter(input)}
      GROUP BY 1
      ORDER BY 1 ASC
    `);

    return ok(
      rows.map((row) => ({
        period: row.period,
        totalSpend: Number(row.totalSpend ?? 0),
        transactionCount: Number(row.transactionCount ?? 0),
      }))
    );
  } catch (error) {
    logger.error(
      {
        event: "dashboard.period_spending.db_failed",
        userId: input.userUuid,
        message: "Failed to load spending by period",
      },
      error
    );
    return fail("INTERNAL_ERROR");
  }
}

export async function getImportHealth(
  input: DashboardRangeInput
): Promise<
  ServiceResult<
    {
      parsedCount: number;
      failedCount: number;
      unparseableCount: number;
      ignoredCount: number;
    },
    "INTERNAL_ERROR"
  >
> {
  const where = {
    userUuid: input.userUuid,
    ...buildRawMessageDateFilter(input),
  };

  try {
    const [parsedCount, failedCount, unparseableCount, ignoredCount] = await Promise.all([
      prisma.rawMessage.count({ where: { ...where, parseStatus: "PARSED" } }),
      prisma.rawMessage.count({ where: { ...where, parseStatus: "FAILED" } }),
      prisma.rawMessage.count({ where: { ...where, parseStatus: "UNPARSEABLE" } }),
      prisma.rawMessage.count({ where: { ...where, parseStatus: "IGNORED" } }),
    ]);

    return ok({ parsedCount, failedCount, unparseableCount, ignoredCount });
  } catch (error) {
    logger.error(
      {
        event: "dashboard.import_health.db_failed",
        userId: input.userUuid,
        message: "Failed to load import health",
      },
      error
    );
    return fail("INTERNAL_ERROR");
  }
}

export async function getLargeTransactionCount(
  input: DashboardRangeInput & { minimumAmount: number }
): Promise<ServiceResult<number, "INTERNAL_ERROR">> {
  const where = {
    userUuid: input.userUuid,
    ...buildDateFilter(input),
    amount: {
      gte: input.minimumAmount,
    },
  };

  try {
    const count = await prisma.transaction.count({ where });
    return ok(count);
  } catch (error) {
    logger.error(
      {
        event: "dashboard.large_transaction_count.db_failed",
        userId: input.userUuid,
        minimumAmount: input.minimumAmount,
        message: "Failed to load large transaction count",
      },
      error
    );
    return fail("INTERNAL_ERROR");
  }
}

export async function getRecentLargeTransactions(
  input: DashboardRangeInput & { take?: number; uncategorizedOnly?: boolean }
): Promise<
  ServiceResult<
    Array<{
      uuid: string;
      recipient: string;
      category: string | null;
      subcategory: string | null;
      amount: number;
      timestamp: string;
      source: string;
    }>,
    "INTERNAL_ERROR"
  >
> {
  const where = {
    userUuid: input.userUuid,
    ...buildDateFilter(input),
    ...(input.uncategorizedOnly ? { categoryId: null } : {}),
  };

  try {
    const transactions = await prisma.transaction.findMany({
      where,
      orderBy: [{ amount: "desc" }, { timestamp: "desc" }, { id: "desc" }],
      take: input.take ?? 5,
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

    return ok(
      transactions.map((transaction) => ({
        uuid: transaction.uuid,
        recipient: getCanonicalRecipientLabel({
          recipientName: transaction.recipientName,
          recipientDisplayName: transaction.recipient?.displayName,
          recipientRaw: transaction.recipientRaw,
          fallbackLabel: "Unknown merchant",
        }),
        category: transaction.category?.name ?? null,
        subcategory: transaction.subcategory?.name ?? null,
        amount: Number(transaction.amount),
        timestamp: transaction.timestamp.toISOString(),
        source: transaction.source,
      }))
    );
  } catch (error) {
    logger.error(
      {
        event: "dashboard.recent_large_transactions.db_failed",
        userId: input.userUuid,
        message: "Failed to load recent large transactions",
      },
      error
    );
    return fail("INTERNAL_ERROR");
  }
}

export async function getRecentTransactions(
  input: DashboardRangeInput & { take?: number }
): Promise<
  ServiceResult<
    Array<{
      uuid: string;
      recipient: string;
      category: string | null;
      subcategory: string | null;
      amount: number;
      timestamp: string;
      source: string;
    }>,
    "INTERNAL_ERROR"
  >
> {
  const where = {
    userUuid: input.userUuid,
    ...buildDateFilter(input),
  };

  try {
    const transactions = await prisma.transaction.findMany({
      where,
      orderBy: [{ timestamp: "desc" }, { id: "desc" }],
      take: input.take ?? 10,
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

    return ok(
      transactions.map((transaction) => ({
        uuid: transaction.uuid,
        recipient: getCanonicalRecipientLabel({
          recipientName: transaction.recipientName,
          recipientDisplayName: transaction.recipient?.displayName,
          recipientRaw: transaction.recipientRaw,
          fallbackLabel: "Unknown merchant",
        }),
        category: transaction.category?.name ?? null,
        subcategory: transaction.subcategory?.name ?? null,
        amount: Number(transaction.amount),
        timestamp: transaction.timestamp.toISOString(),
        source: transaction.source,
      }))
    );
  } catch (error) {
    logger.error(
      {
        event: "dashboard.recent_transactions.db_failed",
        userId: input.userUuid,
        message: "Failed to load recent transactions",
      },
      error
    );
    return fail("INTERNAL_ERROR");
  }
}

export async function getFrequentRecipients(
  input: DashboardRangeInput & { take?: number }
): Promise<
  ServiceResult<
    Array<{
      recipientUuid: string | null;
      recipient: string;
      paymentCount: number;
      totalAmount: number;
    }>,
    "INTERNAL_ERROR"
  >
> {
  const where = {
    userUuid: input.userUuid,
    ...buildDateFilter(input),
  };

  try {
    const transactions = await prisma.transaction.findMany({
      where,
      select: {
        amount: true,
        recipientName: true,
        recipientRaw: true,
        recipient: { select: { uuid: true, displayName: true } },
      },
    });

    const groups = new Map<
      string,
      { recipientUuid: string | null; recipient: string; paymentCount: number; totalAmount: number }
    >();
    for (const transaction of transactions) {
      const recipient = getCanonicalRecipientLabel({
        recipientName: transaction.recipientName,
        recipientDisplayName: transaction.recipient?.displayName,
        recipientRaw: transaction.recipientRaw,
        fallbackLabel: "Unknown payee",
      });
      const key = transaction.recipient?.uuid
        ? `uuid:${transaction.recipient.uuid}`
        : `label:${recipient}`;
      const current = groups.get(key) ?? {
        recipientUuid: transaction.recipient?.uuid ?? null,
        recipient,
        paymentCount: 0,
        totalAmount: 0,
      };
      current.paymentCount += 1;
      current.totalAmount += Number(transaction.amount);
      groups.set(key, current);
    }

    return ok(
      [...groups.values()]
        .sort((left, right) => {
          if (right.paymentCount !== left.paymentCount) {
            return right.paymentCount - left.paymentCount;
          }

          return right.totalAmount - left.totalAmount;
        })
        .slice(0, input.take ?? 5)
    );
  } catch (error) {
    logger.error(
      {
        event: "dashboard.frequent_recipients.db_failed",
        userId: input.userUuid,
        message: "Failed to load frequent recipients",
      },
      error
    );
    return fail("INTERNAL_ERROR");
  }
}

export type DashboardDayActivity = {
  day: string;
  totalSpend: number;
  transactionCount: number;
  uncategorizedCount: number;
};

export type DashboardRecipientActivity = {
  recipientUuid: string | null;
  recipient: string;
  transactionCount: number;
  totalAmount: number;
  uncategorizedCount: number;
  uncategorizedAmount: number;
  categories: string[];
  /** IST day and the amount paid to this recipient that day, oldest first. */
  days: Array<[string, number]>;
};

export type DashboardPatternCell = {
  /** Monday is 0. */
  weekday: number;
  /** Hour of day in IST, 0–23. */
  hour: number;
  totalSpend: number;
  transactionCount: number;
  /** Up to three recipients paid most often in this slot. */
  topRecipients: Array<{ recipient: string; totalSpend: number; transactionCount: number }>;
};

export async function getDashboardDailyActivity(
  input: DashboardRangeInput
): Promise<ServiceResult<DashboardDayActivity[], "INTERNAL_ERROR">> {
  try {
    const rows = await prisma.$queryRaw<DailyActivityRow[]>(Prisma.sql`
      SELECT
        to_char(date_trunc('day', t."timestamp" AT TIME ZONE 'Asia/Kolkata'), 'YYYY-MM-DD') AS "day",
        COALESCE(SUM(t."amount"), 0) AS "totalSpend",
        COUNT(*)::int AS "transactionCount",
        COUNT(*) FILTER (WHERE t."category_id" IS NULL)::int AS "uncategorizedCount"
      FROM "transaction" t
      WHERE t."user_uuid" = ${input.userUuid}
        ${buildRawTimestampFilter(input)}
      GROUP BY 1
      ORDER BY 1 ASC
    `);

    return ok(
      rows.map((row) => ({
        day: row.day,
        totalSpend: Number(row.totalSpend ?? 0),
        transactionCount: Number(row.transactionCount ?? 0),
        uncategorizedCount: Number(row.uncategorizedCount ?? 0),
      }))
    );
  } catch (error) {
    logger.error(
      {
        event: "dashboard.daily_activity.db_failed",
        userId: input.userUuid,
        message: "Failed to load dashboard daily activity",
      },
      error
    );
    return fail("INTERNAL_ERROR");
  }
}

export async function getDashboardTopRecipients(
  input: DashboardRangeInput & { take?: number }
): Promise<
  ServiceResult<
    { recipients: DashboardRecipientActivity[]; totalRecipientCount: number },
    "INTERNAL_ERROR"
  >
> {
  const take = Math.max(1, Math.min(100, Math.floor(input.take ?? 5)));

  try {
    const rows = await prisma.$queryRaw<TopRecipientRow[]>(Prisma.sql`
      WITH grouped AS (
        SELECT
          r.id AS "recipientId",
          r.uuid AS "recipientUuid",
          COALESCE(
            NULLIF(BTRIM(r."displayName"), ''),
            NULLIF(BTRIM(MAX(t."recipient_name")), ''),
            NULLIF(BTRIM(MAX(t."recipient_raw")), ''),
            'Unknown payee'
          ) AS "recipient",
          COUNT(t.id)::int AS "transactionCount",
          COALESCE(SUM(t."amount"), 0) AS "totalAmount",
          COUNT(*) FILTER (WHERE t."category_id" IS NULL)::int AS "uncategorizedCount",
          COALESCE(SUM(t."amount") FILTER (WHERE t."category_id" IS NULL), 0) AS "uncategorizedAmount"
        FROM "transaction" t
        INNER JOIN "recipient" r
          ON r.id = t."recipient_id"
         AND r."user_uuid" = t."user_uuid"
        WHERE t."user_uuid" = ${input.userUuid}
          ${buildRawTimestampFilter(input)}
        GROUP BY r.id, r.uuid, r."displayName"
      )
      SELECT
        g."recipientUuid",
        g."recipient",
        g."transactionCount",
        g."totalAmount",
        g."uncategorizedCount",
        g."uncategorizedAmount",
        COUNT(*) OVER()::int AS "totalRecipientCount"
      FROM grouped g
      ORDER BY g."totalAmount" DESC, g."recipientId" ASC
      LIMIT ${take}
    `);

    return ok({
      recipients: rows.map((row) => ({
        recipientUuid: row.recipientUuid,
        recipient: row.recipient,
        transactionCount: Number(row.transactionCount ?? 0),
        totalAmount: Number(row.totalAmount ?? 0),
        uncategorizedCount: Number(row.uncategorizedCount ?? 0),
        uncategorizedAmount: Number(row.uncategorizedAmount ?? 0),
        categories: [],
        days: [],
      })),
      totalRecipientCount: Number(rows[0]?.totalRecipientCount ?? 0),
    });
  } catch (error) {
    logger.error(
      {
        event: "dashboard.top_recipients.db_failed",
        userId: input.userUuid,
        message: "Failed to load dashboard top recipients",
      },
      error
    );
    return fail("INTERNAL_ERROR");
  }
}

export async function getDashboardRecipientsActivity(
  input: DashboardRangeInput
): Promise<ServiceResult<DashboardRecipientActivity[], "INTERNAL_ERROR">> {
  try {
    const [dayRows, categoryRows] = await Promise.all([
      prisma.$queryRaw<RecipientDayActivityRow[]>(Prisma.sql`
        SELECT
          r.id AS "recipientId",
          r.uuid AS "recipientUuid",
          COALESCE(
            NULLIF(BTRIM(r."displayName"), ''),
            NULLIF(BTRIM(MAX(t."recipient_name")), ''),
            NULLIF(BTRIM(MAX(t."recipient_raw")), ''),
            'Unknown payee'
          ) AS "recipient",
          to_char(date_trunc('day', t."timestamp" AT TIME ZONE 'Asia/Kolkata'), 'YYYY-MM-DD') AS "day",
          COUNT(t.id)::int AS "transactionCount",
          COALESCE(SUM(t."amount"), 0) AS "totalAmount",
          COUNT(*) FILTER (WHERE t."category_id" IS NULL)::int AS "uncategorizedCount",
          COALESCE(SUM(t."amount") FILTER (WHERE t."category_id" IS NULL), 0) AS "uncategorizedAmount"
        FROM "transaction" t
        INNER JOIN "recipient" r
          ON r.id = t."recipient_id"
         AND r."user_uuid" = t."user_uuid"
        WHERE t."user_uuid" = ${input.userUuid}
          ${buildRawTimestampFilter(input)}
        GROUP BY r.id, r.uuid, r."displayName", 4
        ORDER BY 4 ASC, r.id ASC
      `),
      prisma.$queryRaw<RecipientCategoryRow[]>(Prisma.sql`
        SELECT DISTINCT
          t."recipient_id" AS "recipientId",
          c."name" AS "categoryName"
        FROM "transaction" t
        INNER JOIN "category" c
          ON c.id = t."category_id"
         AND c."user_uuid" = t."user_uuid"
        WHERE t."user_uuid" = ${input.userUuid}
          AND t."category_id" IS NOT NULL
          ${buildRawTimestampFilter(input)}
        ORDER BY t."recipient_id" ASC, c."name" ASC
      `),
    ]);

    const categoriesByRecipientId = new Map<number, string[]>();
    for (const row of categoryRows) {
      const list = categoriesByRecipientId.get(row.recipientId) ?? [];
      list.push(row.categoryName);
      categoriesByRecipientId.set(row.recipientId, list);
    }

    const recipients = new Map<
      number,
      {
        recipientId: number;
        recipientUuid: string | null;
        recipient: string;
        transactionCount: number;
        totalAmount: Prisma.Decimal;
        uncategorizedCount: number;
        uncategorizedAmount: Prisma.Decimal;
        days: Array<[string, number]>;
      }
    >();

    for (const row of dayRows) {
      const amount = toDecimal(row.totalAmount);
      const uncategorizedAmount = toDecimal(row.uncategorizedAmount);
      const entry = recipients.get(row.recipientId) ?? {
        recipientId: row.recipientId,
        recipientUuid: row.recipientUuid,
        recipient: row.recipient,
        transactionCount: 0,
        totalAmount: new Prisma.Decimal(0),
        uncategorizedCount: 0,
        uncategorizedAmount: new Prisma.Decimal(0),
        days: [],
      };
      entry.transactionCount += Number(row.transactionCount ?? 0);
      entry.totalAmount = entry.totalAmount.plus(amount);
      entry.uncategorizedCount += Number(row.uncategorizedCount ?? 0);
      entry.uncategorizedAmount = entry.uncategorizedAmount.plus(uncategorizedAmount);
      entry.days.push([row.day, amount.toNumber()]);
      recipients.set(row.recipientId, entry);
    }

    return ok(
      [...recipients.values()]
        .map((entry) => ({
          recipientId: entry.recipientId,
          recipientUuid: entry.recipientUuid,
          recipient: entry.recipient,
          transactionCount: entry.transactionCount,
          totalAmount: entry.totalAmount.toNumber(),
          uncategorizedCount: entry.uncategorizedCount,
          uncategorizedAmount: entry.uncategorizedAmount.toNumber(),
          categories: [...(categoriesByRecipientId.get(entry.recipientId) ?? [])].sort(),
          days: entry.days,
        }))
        .sort(
          (left, right) =>
            right.totalAmount - left.totalAmount || left.recipientId - right.recipientId
        )
        .map((entry) => ({
          recipientUuid: entry.recipientUuid,
          recipient: entry.recipient,
          transactionCount: entry.transactionCount,
          totalAmount: entry.totalAmount,
          uncategorizedCount: entry.uncategorizedCount,
          uncategorizedAmount: entry.uncategorizedAmount,
          categories: entry.categories,
          days: entry.days,
        }))
    );
  } catch (error) {
    logger.error(
      {
        event: "dashboard.recipients_activity.db_failed",
        userId: input.userUuid,
        message: "Failed to load dashboard recipients activity",
      },
      error
    );
    return fail("INTERNAL_ERROR");
  }
}

export async function getDashboardPatternsActivity(
  input: DashboardRangeInput
): Promise<ServiceResult<DashboardPatternCell[], "INTERNAL_ERROR">> {
  try {
    const rows = await prisma.$queryRaw<PatternSlotRecipientRow[]>(Prisma.sql`
      SELECT
        (EXTRACT(ISODOW FROM (t."timestamp" AT TIME ZONE 'Asia/Kolkata'))::int - 1) AS "weekday",
        EXTRACT(HOUR FROM (t."timestamp" AT TIME ZONE 'Asia/Kolkata'))::int AS "hour",
        COALESCE(
          NULLIF(BTRIM(r."displayName"), ''),
          NULLIF(BTRIM(MAX(t."recipient_name")), ''),
          NULLIF(BTRIM(MAX(t."recipient_raw")), ''),
          'Unknown payee'
        ) AS "recipient",
        COUNT(t.id)::int AS "transactionCount",
        COALESCE(SUM(t."amount"), 0) AS "totalSpend"
      FROM "transaction" t
      LEFT JOIN "recipient" r
        ON r.id = t."recipient_id"
       AND r."user_uuid" = t."user_uuid"
      WHERE t."user_uuid" = ${input.userUuid}
        ${buildRawTimestampFilter(input)}
      GROUP BY 1, 2, r.id, r."displayName"
      ORDER BY 1 ASC, 2 ASC
    `);

    const cells = new Map<
      number,
      {
        weekday: number;
        hour: number;
        totalSpend: Prisma.Decimal;
        transactionCount: number;
        recipients: Map<string, { totalSpend: Prisma.Decimal; transactionCount: number }>;
      }
    >();

    for (const row of rows) {
      const weekday = Number(row.weekday);
      const hour = Number(row.hour);
      const key = weekday * 24 + hour;
      const spend = toDecimal(row.totalSpend);
      const count = Number(row.transactionCount ?? 0);

      const cell = cells.get(key) ?? {
        weekday,
        hour,
        totalSpend: new Prisma.Decimal(0),
        transactionCount: 0,
        recipients: new Map<string, { totalSpend: Prisma.Decimal; transactionCount: number }>(),
      };
      cell.totalSpend = cell.totalSpend.plus(spend);
      cell.transactionCount += count;

      const paid = cell.recipients.get(row.recipient) ?? {
        totalSpend: new Prisma.Decimal(0),
        transactionCount: 0,
      };
      paid.totalSpend = paid.totalSpend.plus(spend);
      paid.transactionCount += count;
      cell.recipients.set(row.recipient, paid);
      cells.set(key, cell);
    }

    return ok(
      [...cells.values()]
        .sort((left, right) => left.weekday * 24 + left.hour - (right.weekday * 24 + right.hour))
        .map(({ recipients, totalSpend, ...cell }) => ({
          weekday: cell.weekday,
          hour: cell.hour,
          totalSpend: totalSpend.toNumber(),
          transactionCount: cell.transactionCount,
          topRecipients: [...recipients.entries()]
            .map(([recipient, totals]) => ({
              recipient,
              totalSpend: totals.totalSpend.toNumber(),
              transactionCount: totals.transactionCount,
            }))
            .sort(
              (left, right) =>
                right.transactionCount - left.transactionCount ||
                right.totalSpend - left.totalSpend ||
                left.recipient.localeCompare(right.recipient)
            )
            .slice(0, 3),
        }))
    );
  } catch (error) {
    logger.error(
      {
        event: "dashboard.patterns_activity.db_failed",
        userId: input.userUuid,
        message: "Failed to load dashboard patterns activity",
      },
      error
    );
    return fail("INTERNAL_ERROR");
  }
}

/** Daily totals, per-recipient activity and weekday-by-hour patterns for one range, from a single read of its transactions. */
export async function getDashboardActivity(
  input: DashboardRangeInput
): Promise<
  ServiceResult<
    { days: DashboardDayActivity[]; recipients: DashboardRecipientActivity[]; patterns: DashboardPatternCell[] },
    "INTERNAL_ERROR"
  >
> {
  const where = {
    userUuid: input.userUuid,
    ...buildDateFilter(input),
  };

  try {
    const transactions = await prisma.transaction.findMany({
      where,
      select: {
        amount: true,
        timestamp: true,
        categoryId: true,
        category: { select: { name: true } },
        recipientName: true,
        recipientRaw: true,
        recipient: { select: { uuid: true, displayName: true } },
      },
      orderBy: { timestamp: "asc" },
    });

    const days = new Map<string, DashboardDayActivity>();
    const patterns = new Map<number, Omit<DashboardPatternCell, "topRecipients"> & { recipients: Map<string, { totalSpend: number; transactionCount: number }> }>();
    const recipients = new Map<
      string,
      Omit<DashboardRecipientActivity, "categories" | "days"> & {
        categories: Set<string>;
        days: Map<string, number>;
      }
    >();

    for (const transaction of transactions) {
      const amount = Number(transaction.amount);
      const day = getPeriodKey(transaction.timestamp, "day");
      const uncategorized = transaction.categoryId === null;

      const dayEntry = days.get(day) ?? { day, totalSpend: 0, transactionCount: 0, uncategorizedCount: 0 };
      dayEntry.totalSpend += amount;
      dayEntry.transactionCount += 1;
      if (uncategorized) dayEntry.uncategorizedCount += 1;
      days.set(day, dayEntry);

      const label = getCanonicalRecipientLabel({
        recipientName: transaction.recipientName,
        recipientDisplayName: transaction.recipient?.displayName,
        recipientRaw: transaction.recipientRaw,
        fallbackLabel: "Unknown payee",
      });
      const key = transaction.recipient?.uuid ? `uuid:${transaction.recipient.uuid}` : `label:${label}`;
      const recipient = recipients.get(key) ?? {
        recipientUuid: transaction.recipient?.uuid ?? null,
        recipient: label,
        transactionCount: 0,
        totalAmount: 0,
        uncategorizedCount: 0,
        uncategorizedAmount: 0,
        categories: new Set<string>(),
        days: new Map<string, number>(),
      };
      recipient.transactionCount += 1;
      recipient.totalAmount += amount;
      if (uncategorized) {
        recipient.uncategorizedCount += 1;
        recipient.uncategorizedAmount += amount;
      } else if (transaction.category?.name) {
        recipient.categories.add(transaction.category.name);
      }
      recipient.days.set(day, (recipient.days.get(day) ?? 0) + amount);
      recipients.set(key, recipient);

      const ist = new Date(transaction.timestamp.getTime() + IST_OFFSET_MINUTES * 60 * 1000);
      const weekday = (ist.getUTCDay() + 6) % 7;
      const hour = ist.getUTCHours();
      const cell = patterns.get(weekday * 24 + hour) ?? { weekday, hour, totalSpend: 0, transactionCount: 0, recipients: new Map() };
      cell.totalSpend += amount;
      cell.transactionCount += 1;
      const paid = cell.recipients.get(label) ?? { totalSpend: 0, transactionCount: 0 };
      paid.totalSpend += amount;
      paid.transactionCount += 1;
      cell.recipients.set(label, paid);
      patterns.set(weekday * 24 + hour, cell);
    }

    return ok({
      days: [...days.values()],
      recipients: [...recipients.values()]
        .map((recipient) => ({
          ...recipient,
          categories: [...recipient.categories].sort(),
          days: [...recipient.days.entries()],
        }))
        .sort((left, right) => right.totalAmount - left.totalAmount),
      patterns: [...patterns.values()]
        .sort((left, right) => left.weekday * 24 + left.hour - (right.weekday * 24 + right.hour))
        .map(({ recipients: paid, ...cell }) => ({
          ...cell,
          topRecipients: [...paid.entries()]
            .map(([recipient, totals]) => ({ recipient, ...totals }))
            .sort((left, right) => right.transactionCount - left.transactionCount || right.totalSpend - left.totalSpend)
            .slice(0, 3),
        })),
    });
  } catch (error) {
    logger.error(
      {
        event: "dashboard.activity.db_failed",
        userId: input.userUuid,
        message: "Failed to load dashboard activity",
      },
      error
    );
    return fail("INTERNAL_ERROR");
  }
}

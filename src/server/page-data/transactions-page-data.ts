import "server-only";

import {
  buildTransactionsErrorQueryResult,
  buildTransactionsQueryResult,
  getTransactionsPageState,
  isSameTransactionsQuery,
  type TransactionsSearchParams,
} from "@/features/transactions/query-state";
import type {
  TransactionsApiQuery,
  TransactionsPageInitialData,
} from "@/features/transactions/types";
import { requirePageSessionUser } from "@/server/auth/session";
import { toCategoryOption } from "@/server/modules/categories/helpers";
import { listCategoriesForUser } from "@/server/modules/categories/service";
import { listTransactionsQuerySchema } from "@/server/modules/transactions/schemas";
import { listTransactions } from "@/server/modules/transactions/service";

const FALLBACK_ERROR_MESSAGE =
  "Transactions are temporarily unavailable. Try again in a moment.";

async function fetchTransactionsForQuery(
  userUuid: string,
  query: TransactionsApiQuery
) {
  const parsed = listTransactionsQuerySchema.safeParse({
    page: query.page,
    size: query.pageSize,
    q: query.q || undefined,
    sortBy: query.sortBy,
    sortOrder: query.sortOrder,
    startDate: query.startDate ?? undefined,
    endDate: query.endDate ?? undefined,
    recipientUuid: query.recipientUuid ?? undefined,
    categories: query.categories.length > 0 ? query.categories : undefined,
    subcategories:
      query.subcategories.length > 0 ? query.subcategories : undefined,
    classificationSources:
      query.classificationSources.length > 0
        ? query.classificationSources
        : undefined,
  });

  if (!parsed.success) {
    return { ok: false as const, error: "INVALID_QUERY" as const };
  }

  return listTransactions({
    userUuid,
    ...parsed.data,
  });
}

export async function getTransactionsPageData(
  searchParams: TransactionsSearchParams,
  options: { persistedRange?: string | null } = {}
): Promise<TransactionsPageInitialData> {
  const sessionUser = await requirePageSessionUser();
  const initialState = getTransactionsPageState(searchParams, {
    persistedRange: options.persistedRange,
  });

  const [categoriesResult, initialTransactionsResult] = await Promise.all([
    listCategoriesForUser({ userUuid: sessionUser.userUuid }).catch(() => null),
    fetchTransactionsForQuery(sessionUser.userUuid, initialState.query).catch(
      () => null
    ),
  ]);

  const categories =
    categoriesResult && categoriesResult.ok
      ? categoriesResult.data.map(toCategoryOption)
      : [];

  const state = getTransactionsPageState(searchParams, {
    persistedRange: options.persistedRange,
    categories,
  });

  const transactionsResult = isSameTransactionsQuery(
    initialState.query,
    state.query
  )
    ? initialTransactionsResult
    : await fetchTransactionsForQuery(sessionUser.userUuid, state.query).catch(
        () => null
      );

  if (transactionsResult && transactionsResult.ok) {
    return {
      initialTransactionsQuery: state.query,
      initialTransactionsData: buildTransactionsQueryResult({
        transactions: transactionsResult.data,
      }),
      initialCategoriesData: categories,
    };
  }

  return {
    initialTransactionsQuery: state.query,
    initialTransactionsData: buildTransactionsErrorQueryResult(
      state.query,
      FALLBACK_ERROR_MESSAGE
    ),
    initialCategoriesData: categories,
  };
}

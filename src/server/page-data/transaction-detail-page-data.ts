import "server-only";

import { notFound } from "next/navigation";

import type { TransactionDetailPageInitialData } from "@/features/transactions/types";
import { requirePageSessionUser } from "@/server/auth/session";
import { listAccounts } from "@/server/modules/accounts/service";
import { toCategoryOption } from "@/server/modules/categories/helpers";
import { listCategoriesForUser } from "@/server/modules/categories/service";
import { getTransactionById } from "@/server/modules/transactions/service";

export async function getTransactionDetailPageData(
  transactionUuid: string
): Promise<TransactionDetailPageInitialData> {
  const sessionUser = await requirePageSessionUser();

  const [transactionResult, categoriesResult, accountsResult] = await Promise.all([
    getTransactionById({
      userUuid: sessionUser.userUuid,
      transactionUuid,
    }),
    listCategoriesForUser({ userUuid: sessionUser.userUuid }).catch(() => null),
    listAccounts({ userUuid: sessionUser.userUuid }).catch(() => null),
  ]);

  if (!transactionResult.ok) {
    if (transactionResult.error === "NOT_FOUND") {
      notFound();
    }

    throw new Error("Transaction is temporarily unavailable.");
  }

  return {
    transactionUuid,
    initialTransactionData: transactionResult.data,
    initialCategoriesData:
      categoriesResult && categoriesResult.ok
        ? categoriesResult.data.map(toCategoryOption)
        : [],
    initialAccountsData:
      accountsResult && accountsResult.ok ? accountsResult.data : [],
  };
}

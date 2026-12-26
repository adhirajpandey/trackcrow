import "server-only";

import type { TransactionCreatePageInitialData } from "@/features/transactions/types";
import { requirePageSessionUser } from "@/server/auth/session";
import { listAccounts } from "@/server/modules/accounts/service";
import { toCategoryOption } from "@/server/modules/categories/helpers";
import { listCategoriesForUser } from "@/server/modules/categories/service";
import { listRecipients } from "@/server/modules/recipients/service";

export type TransactionCreatePageData = TransactionCreatePageInitialData & {
  initialLoadError: string | null;
};

function formatResourceList(resources: string[]) {
  if (resources.length <= 1) {
    return resources[0] ?? "";
  }
  if (resources.length === 2) {
    return `${resources[0]} and ${resources[1]}`;
  }
  return `${resources.slice(0, -1).join(", ")}, and ${resources[resources.length - 1]}`;
}

export async function getTransactionCreatePageData(): Promise<TransactionCreatePageData> {
  const sessionUser = await requirePageSessionUser();

  const [categoriesResult, recipientsResult, accountsResult] = await Promise.all([
    listCategoriesForUser({ userUuid: sessionUser.userUuid }).catch(() => null),
    listRecipients({
      userUuid: sessionUser.userUuid,
      page: 1,
      size: 10,
      sortBy: "transactionCount",
      sortOrder: "desc",
    }).catch(() => null),
    listAccounts({ userUuid: sessionUser.userUuid }).catch(() => null),
  ]);

  const failedResources: string[] = [];

  const initialCategoriesData =
    categoriesResult && categoriesResult.ok
      ? categoriesResult.data.map(toCategoryOption)
      : (failedResources.push("categories"), []);

  const initialRecipientsData =
    recipientsResult && recipientsResult.ok
      ? recipientsResult.data.recipients
      : (failedResources.push("recipients"), []);

  const initialAccountsData =
    accountsResult && accountsResult.ok
      ? accountsResult.data
      : (failedResources.push("accounts"), []);

  const initialLoadError =
    failedResources.length > 0
      ? `Unable to load ${formatResourceList(failedResources)}. Refresh or try again before creating a transaction.`
      : null;

  return {
    initialCategoriesData,
    initialRecipientsData,
    initialAccountsData,
    initialLoadError,
  };
}

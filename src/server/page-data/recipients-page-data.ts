import "server-only";

import {
  buildRecipientsErrorQueryResult,
  buildRecipientsQueryResult,
  getRecipientsPageState,
  type RecipientsSearchParams,
} from "@/features/recipients/query-state";
import type { RecipientsPageInitialData } from "@/features/recipients/types";
import { requirePageSessionUser } from "@/server/auth/session";
import { listRecipientsQuerySchema } from "@/server/modules/recipients/schemas";
import { listRecipients } from "@/server/modules/recipients/service";

const FALLBACK_ERROR_MESSAGE =
  "Recipients are temporarily unavailable. Try again in a moment.";

export async function getRecipientsPageData(
  searchParams: RecipientsSearchParams
): Promise<RecipientsPageInitialData> {
  const sessionUser = await requirePageSessionUser();
  const state = getRecipientsPageState(searchParams);

  const parsed = listRecipientsQuerySchema.safeParse({
    page: state.query.page,
    size: state.query.pageSize,
    q: state.query.q || undefined,
    sortBy: state.query.sortBy,
    sortOrder: state.query.sortOrder,
    minTransactionCount: state.query.minTransactionCount ?? undefined,
    maxTransactionCount: state.query.maxTransactionCount ?? undefined,
    minTotalAmount: state.query.minTotalAmount ?? undefined,
    maxTotalAmount: state.query.maxTotalAmount ?? undefined,
  });

  if (!parsed.success) {
    return {
      initialRecipientsQuery: state.query,
      initialRecipientsData: buildRecipientsErrorQueryResult(
        state.query,
        parsed.error.issues[0]?.message ?? FALLBACK_ERROR_MESSAGE
      ),
    };
  }

  try {
    const result = await listRecipients({
      userUuid: sessionUser.userUuid,
      ...parsed.data,
    });

    if (!result.ok) {
      return {
        initialRecipientsQuery: state.query,
        initialRecipientsData: buildRecipientsErrorQueryResult(
          state.query,
          FALLBACK_ERROR_MESSAGE
        ),
      };
    }

    return {
      initialRecipientsQuery: state.query,
      initialRecipientsData: buildRecipientsQueryResult({
        recipients: result.data,
      }),
    };
  } catch {
    return {
      initialRecipientsQuery: state.query,
      initialRecipientsData: buildRecipientsErrorQueryResult(
        state.query,
        FALLBACK_ERROR_MESSAGE
      ),
    };
  }
}

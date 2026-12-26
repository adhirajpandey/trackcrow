import "server-only";

import { notFound } from "next/navigation";

import type { RecipientDetailPageInitialData } from "@/features/recipients/types";
import prisma from "@/lib/prisma-rewrite";
import { requirePageSessionUser } from "@/server/auth/session";
import { toCategoryOption } from "@/server/modules/categories/helpers";
import { listCategoriesForUser } from "@/server/modules/categories/service";
import { getRecipientDetail } from "@/server/modules/recipients/service";

import { buildRecipientDetailPageData } from "@/app/(app)/recipients/[id]/_components/recipient-detail-model";

export async function getRecipientDetailPageData(
  recipientUuid: string
): Promise<RecipientDetailPageInitialData> {
  const sessionUser = await requirePageSessionUser();
  const [categoriesResult, result] = await Promise.all([
    listCategoriesForUser({ userUuid: sessionUser.userUuid }).catch(() => null),
    getRecipientDetail({
      userUuid: sessionUser.userUuid,
      recipientUuid,
    }),
  ]);

  if (!result.ok) {
    if (result.error === "NOT_FOUND") {
      notFound();
    }

    throw new Error("Recipient detail is temporarily unavailable.");
  }

  // Prefer the enabled rule; otherwise open the most recently updated saved rule.
  const existingRule = await prisma.rule.findFirst({
    where: {
      userUuid: sessionUser.userUuid,
      recipient: { uuid: recipientUuid },
      deletedAt: null,
    },
    orderBy: [{ isEnabled: "desc" }, { updatedAt: "desc" }, { uuid: "asc" }],
    select: { uuid: true },
  });

  return {
    existingRuleUuid: existingRule?.uuid ?? null,
    initialRecipientDetailData: buildRecipientDetailPageData(result.data),
    initialCategoriesData:
      categoriesResult && categoriesResult.ok
        ? categoriesResult.data.map(toCategoryOption)
        : [],
  };
}

import "server-only";

import prisma from "@/lib/prisma-rewrite";
import type { RulesPageInitialData } from "@/features/rules/types";
import { getRulesQuery } from "@/features/rules/query-state";
import { requirePageSessionUser } from "@/server/auth/session";
import { listCategoriesForUser } from "@/server/modules/categories/service";
import { getRecipient, listRecipients } from "@/server/modules/recipients/service";
import { getRule, listRules } from "@/server/modules/rules/service";

export const RULES_PAGE_ERROR = "Rules are temporarily unavailable. Try again in a moment.";

const INITIAL_PICKER_RECIPIENT_SIZE = 20;

export async function getRulesPageData(
  params: Record<string, string | string[] | undefined>
): Promise<RulesPageInitialData> {
  const { userUuid } = await requirePageSessionUser();
  const query = getRulesQuery(params);
  const create = Array.isArray(params.create) ? params.create[0] : params.create;
  const edit = Array.isArray(params.edit) ? params.edit[0] : params.edit;
  const recipientUuid = Array.isArray(params.recipient) ? params.recipient[0] : params.recipient;
  const categoryUuid = Array.isArray(params.category) ? params.category[0] : params.category;
  const subcategoryUuid = Array.isArray(params.subcategory) ? params.subcategory[0] : params.subcategory;
  const needsEditorData = create === "1" || Boolean(edit) || Boolean(recipientUuid);

  const [rules, categories, recipients, editedRule] = await Promise.all([
    listRules({ userUuid, page: query.page, size: query.pageSize, q: query.q, status: query.status }),
    needsEditorData ? listCategoriesForUser({ userUuid }) : Promise.resolve(null),
    needsEditorData
      ? listRecipients({
          userUuid,
          page: 1,
          size: INITIAL_PICKER_RECIPIENT_SIZE,
          sortBy: "transactionCount",
          sortOrder: "desc",
        })
      : Promise.resolve(null),
    edit ? getRule({ userUuid, ruleUuid: edit }) : Promise.resolve(null),
  ]);

  const emptyRules = {
    rules: [],
    page: query.page,
    pageSize: query.pageSize,
    total: 0,
    totalPages: 0,
    hasNext: false,
    hasPrev: false,
  };

  if (!rules.ok || (editedRule && !editedRule.ok && editedRule.error === "INTERNAL_ERROR")) {
    return {
      status: "error",
      message: RULES_PAGE_ERROR,
      initialRules: emptyRules,
      initialQuery: query,
      categories: [],
      recipients: [],
      createMode: false,
      initialForm: null,
      initialPrefill: null,
    };
  }

  let initialPrefill: RulesPageInitialData["initialPrefill"] = null;
  const recipientOptions = recipients && recipients.ok ? [...recipients.data.recipients] : [];

  if (editedRule && editedRule.ok) {
    const editedRecipientUuid = editedRule.data.recipient.uuid;
    if (!recipientOptions.some((option) => option.uuid === editedRecipientUuid)) {
      const editedRecipient = await getRecipient({ userUuid, recipientUuid: editedRecipientUuid });
      if (editedRecipient.ok) {
        recipientOptions.push(editedRecipient.data);
      }
    }
  }

  if (recipientUuid) {
    const [recipient, category, subcategory] = await Promise.all([
      getRecipient({ userUuid, recipientUuid }),
      categoryUuid
        ? prisma.category.findFirst({ where: { userUuid, uuid: categoryUuid }, select: { id: true, uuid: true } })
        : null,
      categoryUuid && subcategoryUuid
        ? prisma.subcategory.findFirst({ where: { userUuid, uuid: subcategoryUuid }, select: { uuid: true, categoryId: true } })
        : null,
    ]);
    if (recipient.ok) {
      if (!recipientOptions.some((option) => option.uuid === recipient.data.uuid)) {
        recipientOptions.push(recipient.data);
      }
      initialPrefill = {
        recipientUuid,
        categoryUuid: category?.uuid ?? null,
        subcategoryUuid: category && subcategory?.categoryId === category.id ? subcategory.uuid : null,
      };
    }
  }

  return {
    status: "ready",
    message: null,
    initialRules: rules.data,
    initialQuery: query,
    categories:
      categories && categories.ok
        ? categories.data.map((category) => ({
            ...category,
            subcategories: category.subcategories.map((subcategory) => ({
              ...subcategory,
              categoryUuid: category.uuid,
            })),
          }))
        : [],
    recipients: recipientOptions,
    createMode: create === "1",
    initialForm: editedRule && editedRule.ok ? editedRule.data : null,
    initialPrefill,
  };
}

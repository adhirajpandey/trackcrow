jest.mock("@/server/auth/session", () => ({ requirePageSessionUser: jest.fn() }));
jest.mock("@/server/modules/categories/service", () => ({
  listCategoriesForUser: jest.fn(),
}));
jest.mock("@/server/modules/recipients/service", () => ({ getRecipientDetail: jest.fn() }));
jest.mock("@/app/(app)/recipients/[id]/_components/recipient-detail-model", () => ({
  buildRecipientDetailPageData: jest.fn(() => ({ recipientUuid: "recipient-1" })),
}));
jest.mock("@/lib/prisma-rewrite", () => ({
  __esModule: true,
  default: { rule: { findFirst: jest.fn() } },
}));

import prisma from "@/lib/prisma-rewrite";
import { requirePageSessionUser } from "@/server/auth/session";
import { listCategoriesForUser } from "@/server/modules/categories/service";
import { getRecipientDetail } from "@/server/modules/recipients/service";
import { getRecipientDetailPageData } from "./recipient-detail-page-data";

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(requirePageSessionUser).mockResolvedValue({
    userUuid: "user-1",
    name: null,
    email: null,
    image: null,
  });
  jest.mocked(listCategoriesForUser).mockResolvedValue({
    ok: true,
    data: [{ uuid: "cat-1", name: "Food", subcategories: [{ uuid: "sub-1", name: "Coffee" }] }],
  });
  jest.mocked(getRecipientDetail).mockResolvedValue({ ok: true, data: {} } as never);
});

it("opens an existing recipient rule and scopes lookups to the current user", async () => {
  jest.mocked(prisma.rule.findFirst).mockResolvedValue({ uuid: "rule-1" } as never);
  expect(await getRecipientDetailPageData("recipient-1")).toMatchObject({
    existingRuleUuid: "rule-1",
    initialCategoriesData: [
      {
        uuid: "cat-1",
        name: "Food",
        subcategories: [{ uuid: "sub-1", name: "Coffee", categoryUuid: "cat-1" }],
      },
    ],
  });
  expect(listCategoriesForUser).toHaveBeenCalledWith({ userUuid: "user-1" });
  expect(prisma.rule.findFirst).toHaveBeenCalledWith({
    where: { userUuid: "user-1", recipient: { uuid: "recipient-1" }, deletedAt: null },
    orderBy: [{ isEnabled: "desc" }, { updatedAt: "desc" }, { uuid: "asc" }],
    select: { uuid: true },
  });
});

it("allows creation when no saved recipient rule exists", async () => {
  jest.mocked(prisma.rule.findFirst).mockResolvedValue(null);
  expect(await getRecipientDetailPageData("recipient-1")).toMatchObject({
    existingRuleUuid: null,
  });
});

it("degrades gracefully to empty categories when category lookup fails", async () => {
  jest.mocked(listCategoriesForUser).mockResolvedValue({ ok: false, error: "INTERNAL_ERROR" });
  jest.mocked(prisma.rule.findFirst).mockResolvedValue(null);
  expect(await getRecipientDetailPageData("recipient-1")).toMatchObject({
    initialCategoriesData: [],
  });
});

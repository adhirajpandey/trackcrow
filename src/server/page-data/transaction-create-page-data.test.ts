jest.mock("@/server/auth/session", () => ({ requirePageSessionUser: jest.fn() }));
jest.mock("@/server/modules/categories/service", () => ({
  listCategoriesForUser: jest.fn(),
}));
jest.mock("@/server/modules/recipients/service", () => ({
  listRecipients: jest.fn(),
}));
jest.mock("@/server/modules/accounts/service", () => ({
  listAccounts: jest.fn(),
}));

import { requirePageSessionUser } from "@/server/auth/session";
import { listAccounts } from "@/server/modules/accounts/service";
import { listCategoriesForUser } from "@/server/modules/categories/service";
import { listRecipients } from "@/server/modules/recipients/service";

import { getTransactionCreatePageData } from "./transaction-create-page-data";

describe("getTransactionCreatePageData", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(requirePageSessionUser).mockResolvedValue({
      userUuid: "user-1",
      name: null,
      email: null,
      image: null,
    });
  });

  it("loads categories, recipients, and accounts directly with no error", async () => {
    jest.mocked(listCategoriesForUser).mockResolvedValueOnce({
      ok: true,
      data: [{ uuid: "cat-1", name: "Food", subcategories: [] }],
    });
    jest.mocked(listRecipients).mockResolvedValueOnce({
      ok: true,
      data: {
        recipients: [
          {
            uuid: "rcp-1",
            displayName: "Cafe",
            note: null,
            normalizedName: "cafe",
            transactionCount: 3,
            totalAmount: 450,
            aliases: [],
          },
        ],
        page: 1,
        pageSize: 10,
        total: 1,
        totalPages: 1,
        hasNext: false,
        hasPrev: false,
      },
    });
    jest.mocked(listAccounts).mockResolvedValueOnce({
      ok: true,
      data: [{ uuid: "acc-1", name: "HDFC Bank" }],
    });

    const data = await getTransactionCreatePageData();

    expect(data).toEqual({
      initialCategoriesData: [{ uuid: "cat-1", name: "Food", subcategories: [] }],
      initialRecipientsData: [expect.objectContaining({ uuid: "rcp-1", displayName: "Cafe" })],
      initialAccountsData: [{ uuid: "acc-1", name: "HDFC Bank" }],
      initialLoadError: null,
    });
  });

  it("surfaces an explicit error state when categories or accounts fail to load", async () => {
    jest.mocked(listCategoriesForUser).mockResolvedValueOnce({
      ok: false,
      error: "INTERNAL_ERROR",
    });
    jest.mocked(listRecipients).mockResolvedValueOnce({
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
    jest.mocked(listAccounts).mockRejectedValueOnce(new Error("db offline"));

    const data = await getTransactionCreatePageData();

    expect(data.initialCategoriesData).toEqual([]);
    expect(data.initialAccountsData).toEqual([]);
    expect(data.initialLoadError).toContain("categories and accounts");
  });
});

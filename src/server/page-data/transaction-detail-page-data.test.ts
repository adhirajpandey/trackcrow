const notFoundMock = jest.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});

jest.mock("next/navigation", () => ({
  notFound: () => notFoundMock(),
}));
jest.mock("@/server/auth/session", () => ({ requirePageSessionUser: jest.fn() }));
jest.mock("@/server/modules/transactions/service", () => ({
  getTransactionById: jest.fn(),
}));
jest.mock("@/server/modules/categories/service", () => ({
  listCategoriesForUser: jest.fn(),
}));
jest.mock("@/server/modules/accounts/service", () => ({
  listAccounts: jest.fn(),
}));

import { requirePageSessionUser } from "@/server/auth/session";
import { listAccounts } from "@/server/modules/accounts/service";
import { listCategoriesForUser } from "@/server/modules/categories/service";
import { getTransactionById } from "@/server/modules/transactions/service";

import { getTransactionDetailPageData } from "./transaction-detail-page-data";

describe("getTransactionDetailPageData", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(requirePageSessionUser).mockResolvedValue({
      userUuid: "user-1",
      name: null,
      email: null,
      image: null,
    });
    jest.mocked(listCategoriesForUser).mockResolvedValue({ ok: true, data: [] });
    jest.mocked(listAccounts).mockResolvedValue({ ok: true, data: [] });
  });

  it("loads transaction, categories, and accounts directly", async () => {
    const txn = { uuid: "txn-1", amount: 120 } as never;
    jest.mocked(getTransactionById).mockResolvedValueOnce({ ok: true, data: txn });

    const data = await getTransactionDetailPageData("txn-1");

    expect(data).toEqual({
      transactionUuid: "txn-1",
      initialTransactionData: txn,
      initialCategoriesData: [],
      initialAccountsData: [],
    });
  });

  it("calls notFound when the transaction does not exist", async () => {
    jest.mocked(getTransactionById).mockResolvedValueOnce({ ok: false, error: "NOT_FOUND" });

    await expect(getTransactionDetailPageData("missing")).rejects.toThrow("NEXT_NOT_FOUND");
    expect(notFoundMock).toHaveBeenCalledTimes(1);
  });

  it("throws on internal errors", async () => {
    jest.mocked(getTransactionById).mockResolvedValueOnce({ ok: false, error: "INTERNAL_ERROR" });

    await expect(getTransactionDetailPageData("txn-1")).rejects.toThrow(
      "Transaction is temporarily unavailable."
    );
  });
});

jest.mock("@/server/auth/session", () => ({ requirePageSessionUser: jest.fn() }));
jest.mock("@/server/modules/categories/service", () => ({
  listCategoriesForUser: jest.fn(),
}));
jest.mock("@/server/modules/transactions/service", () => ({
  listTransactions: jest.fn(),
}));

import { requirePageSessionUser } from "@/server/auth/session";
import { listCategoriesForUser } from "@/server/modules/categories/service";
import { listTransactions } from "@/server/modules/transactions/service";

import { getTransactionsPageData } from "./transactions-page-data";

const mockListCategories = jest.mocked(listCategoriesForUser);
const mockListTransactions = jest.mocked(listTransactions);

const emptyListResponse = {
  transactions: [],
  page: 1,
  pageSize: 10,
  total: 0,
  totalPages: 0,
  hasNext: false,
  hasPrev: false,
  filteredTotal: 0,
  firstTxnDate: null,
  lastTxnDate: null,
};

describe("getTransactionsPageData", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(requirePageSessionUser).mockResolvedValue({
      userUuid: "user-1",
      name: null,
      email: null,
      image: null,
    });
  });

  it("runs categories and transactions queries in parallel without a waterfall", async () => {
    let resolveCategories!: (value: Awaited<ReturnType<typeof listCategoriesForUser>>) => void;
    const categoriesPromise = new Promise<Awaited<ReturnType<typeof listCategoriesForUser>>>(
      (resolve) => {
        resolveCategories = resolve;
      }
    );

    mockListCategories.mockReturnValueOnce(categoriesPromise);
    mockListTransactions.mockResolvedValueOnce({
      ok: true,
      data: emptyListResponse,
    });

    const pageDataPromise = getTransactionsPageData({});
    await Promise.resolve();

    // listTransactions must already be started while categories is still pending.
    expect(mockListCategories).toHaveBeenCalledTimes(1);
    expect(mockListTransactions).toHaveBeenCalledTimes(1);

    resolveCategories({
      ok: true,
      data: [{ uuid: "cat-1", name: "Food", subcategories: [{ uuid: "sub-1", name: "Lunch" }] }],
    });

    const data = await pageDataPromise;
    expect(data.initialTransactionsData.status).toBe("ready");
    expect(data.initialCategoriesData).toEqual([
      {
        uuid: "cat-1",
        name: "Food",
        subcategories: [{ uuid: "sub-1", name: "Lunch", categoryUuid: "cat-1" }],
      },
    ]);
    expect(mockListTransactions).toHaveBeenCalledTimes(1);
  });

  it("re-queries with pruned subcategories when URL subcategory does not belong to selected category", async () => {
    mockListCategories.mockResolvedValueOnce({
      ok: true,
      data: [{ uuid: "cat-1", name: "Food", subcategories: [{ uuid: "sub-1", name: "Lunch" }] }],
    });
    mockListTransactions
      .mockResolvedValueOnce({ ok: true, data: emptyListResponse })
      .mockResolvedValueOnce({ ok: true, data: emptyListResponse });

    const data = await getTransactionsPageData({
      category: "Food",
      subcategory: "Flights",
    });

    expect(data.initialTransactionsQuery.subcategories).toEqual([]);
    expect(mockListTransactions).toHaveBeenCalledTimes(2);
    expect(mockListTransactions).toHaveBeenLastCalledWith(
      expect.objectContaining({
        userUuid: "user-1",
        categories: ["Food"],
        subcategories: undefined,
      })
    );
  });

  it("forwards recipientUuid and custom dates from drilldown links into SSR initial reads", async () => {
    const recipientUuid = "11111111-1111-4111-8111-111111111111";
    mockListCategories.mockResolvedValueOnce({ ok: true, data: [] });
    mockListTransactions.mockResolvedValueOnce({ ok: true, data: emptyListResponse });

    const data = await getTransactionsPageData(
      {
        startDate: "2026-12-01",
        endDate: "2026-12-26",
        recipientUuid,
      },
      { persistedRange: "this-week" }
    );

    expect(data.initialTransactionsQuery.recipientUuid).toBe(recipientUuid);
    expect(mockListTransactions).toHaveBeenCalledWith(
      expect.objectContaining({
        userUuid: "user-1",
        recipientUuid,
        startDate: new Date("2026-11-30T18:30:00.000Z"),
        endDate: new Date("2026-12-26T18:29:59.999Z"),
      })
    );
  });

  it("returns an explicit error result when listing transactions fails", async () => {
    mockListCategories.mockResolvedValueOnce({ ok: true, data: [] });
    mockListTransactions.mockResolvedValueOnce({ ok: false, error: "INTERNAL_ERROR" });

    const data = await getTransactionsPageData({});

    expect(data.initialTransactionsData.status).toBe("error");
    expect(data.initialTransactionsData.message).toBe(
      "Transactions are temporarily unavailable. Try again in a moment."
    );
  });
});

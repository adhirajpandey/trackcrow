import { ApiClientError } from "@/lib/api/client";

import { getTransactionsPageState, isSameTransactionsQuery } from "./query-state";
import {
  getTransactionQueryData,
  getTransactionSuggestionData,
  getTransactionsQueryData,
} from "./queries";

describe("transactions queries", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.clearAllMocks();
  });

  it("fetches transactions page query data using the browser API client", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            transactions: [
              {
                uuid: "txn-1",
                userUuid: "user-1",
                amount: 2500,
                currency: "INR",
                type: "UPI",
                source: "MANUAL",
                recipientUuid: "rcp-18",
                recipientRaw: "ACME RENT",
                recipientName: "Acme Rent",
                recipientDisplayName: "Acme Rent",
                reference: null,
                accountUuid: null,
                accountName: null,
                remarks: null,
                locationRaw: null,
                timestamp: "2026-06-10T10:00:00.000Z",
                createdAt: "2026-06-10T10:00:00.000Z",
                updatedAt: "2026-06-10T10:00:00.000Z",
                category: "Housing",
                subcategory: null,
                categoryUuid: "cat-12",
                subcategoryUuid: null,
              },
            ],
            page: 1,
            pageSize: 10,
            total: 1,
            totalPages: 1,
            hasNext: false,
            hasPrev: false,
            firstTxnDate: "2026-06-10T10:00:00.000Z",
            lastTxnDate: "2026-06-10T10:00:00.000Z",
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" },
          }
        )
      )
      ;

    const state = getTransactionsPageState({
      range: "all-time",
      transaction: "txn-1",
      sortBy: "amount",
      sortOrder: "asc",
      category: "Housing",
    });
    const data = await getTransactionsQueryData(state.query);

    expect(data.rows).toEqual([
      expect.objectContaining({
        uuid: "txn-1",
        recipient: "Acme Rent",
        category: "Housing",
        subcategory: null,
      }),
    ]);
    expect(data.pagination).toMatchObject({
      page: 1,
      pageSize: 10,
    });
    expect(global.fetch).toHaveBeenNthCalledWith(
      1,
      "/api/transactions?category=Housing&page=1&size=10&sortBy=amount&sortOrder=asc",
      expect.objectContaining({
        method: "GET",
        credentials: "include",
      })
    );
  });

  it("surfaces ApiClientError when the browser request fails", async () => {
    global.fetch = jest.fn().mockImplementation(async () =>
      new Response(JSON.stringify({ message: "Unauthorized" }), {
        status: 401,
        headers: { "content-type": "application/json" },
      })
    );

    const state = getTransactionsPageState({ range: "all-time" });
    const request = getTransactionsQueryData(state.query);

    await expect(request).rejects.toBeInstanceOf(ApiClientError);
    await expect(request).rejects.toMatchObject({
      status: 401,
      message: "Unauthorized",
    });
  });

  it("fetches one transaction detail through the browser API client", async () => {
    global.fetch = jest.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          uuid: "txn-42",
          userUuid: "user-1",
          amount: 1063,
          currency: "INR",
          type: "UPI",
          source: "SMS",
          recipientUuid: "rcp-30",
          recipientRaw: "742810776@kotakbank",
          recipientName: "Kotak Bank UPI",
          recipientDisplayName: "Kotak Bank UPI",
          reference: null,
          accountUuid: null,
          accountName: null,
          remarks: null,
          locationRaw: null,
          timestamp: "2026-06-24T17:31:00.000Z",
          createdAt: "2026-06-24T17:32:00.000Z",
          updatedAt: "2026-06-24T17:35:00.000Z",
          category: null,
          subcategory: null,
          categoryUuid: null,
          subcategoryUuid: null,
        }),
        {
          status: 200,
          headers: { "content-type": "application/json" },
        }
      )
    );

    const data = await getTransactionQueryData("txn-42");

    expect(data).toMatchObject({
      uuid: "txn-42",
      source: "SMS",
      recipientUuid: "rcp-30",
    });
    expect(global.fetch).toHaveBeenCalledWith(
      "/api/transactions/txn-42",
      expect.objectContaining({
        method: "GET",
        credentials: "include",
      })
    );
  });

  it("fetches transaction category suggestions by uuid", async () => {
    global.fetch = jest.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          suggestedCategory: "Food",
          suggestedSubCategory: "Dinner",
        }),
        {
          status: 200,
          headers: { "content-type": "application/json" },
        }
      )
    );

    await expect(getTransactionSuggestionData("txn-42")).resolves.toEqual({
      suggestedCategory: "Food",
      suggestedSubCategory: "Dinner",
    });
    expect(global.fetch).toHaveBeenCalledWith(
      "/api/transactions/txn-42/suggest",
      expect.objectContaining({
        method: "GET",
        credentials: "include",
      })
    );
  });

  it("normalizes category ordering before comparing initial queries", () => {
    const initial = getTransactionsPageState({
      range: "all-time",
      category: ["Travel", "Food"],
    }).query;
    const current = getTransactionsPageState({
      range: "all-time",
      category: "Food,Travel",
    }).query;

    expect(isSameTransactionsQuery(initial, current)).toBe(true);
  });

  it("forwards recipientUuid and custom date boundaries to /api/transactions", async () => {
    const recipientUuid = "550e8400-e29b-41d4-a716-446655440000";
    global.fetch = jest.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          transactions: [],
          page: 1,
          pageSize: 10,
          total: 0,
          filteredTotal: 0,
          totalPages: 0,
          hasNext: false,
          hasPrev: false,
          firstTxnDate: null,
          lastTxnDate: null,
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );

    const state = getTransactionsPageState(
      {
        range: "custom",
        startDate: "2026-10-01",
        endDate: "2026-10-31",
        recipientUuid,
      },
      { persistedRange: "this-month" }
    );
    await getTransactionsQueryData(state.query);

    expect(global.fetch).toHaveBeenCalledWith(
      `/api/transactions?recipientUuid=${recipientUuid}&startDate=2026-10-01&endDate=2026-10-31&page=1&size=10&sortBy=timestamp&sortOrder=desc`,
      expect.objectContaining({
        method: "GET",
        credentials: "include",
      })
    );
  });
});

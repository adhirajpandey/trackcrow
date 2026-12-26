import { transactionsQueryKeys } from "./query-keys";
import type { TransactionsApiQuery } from "./types";

const query: TransactionsApiQuery = {
  q: "rent",
  recipientUuid: "550e8400-e29b-41d4-a716-446655440000",
  startDate: null,
  endDate: null,
  categories: ["Food"],
  subcategories: [],
  classificationSources: [],
  page: 2,
  pageSize: 10,
  sortBy: "amount",
  sortOrder: "asc",
};

describe("transactions query keys", () => {
  it("uses hierarchical feature-owned tuples", () => {
    expect(transactionsQueryKeys.all).toEqual(["transactions"]);
    expect(transactionsQueryKeys.lists).toEqual(["transactions", "list"]);
    expect(transactionsQueryKeys.details).toEqual(["transactions", "detail"]);
  });

  it("includes the normalized filters in the list key", () => {
    expect(transactionsQueryKeys.list(query)).toEqual([
      "transactions",
      "list",
      { query },
    ]);
  });

  it("keeps detail keys separate from list keys", () => {
    expect(transactionsQueryKeys.detail("txn-42")).toEqual([
      "transactions",
      "detail",
      "txn-42",
    ]);
  });
});

import {
  buildTransactionsApiSearchParams,
  getTransactionsPageState,
  isSameTransactionsQuery,
  transactionsPageSize,
} from "./query-state";

describe("transactions query state", () => {
  it("falls back to all-time when range is missing or invalid", () => {
    expect(getTransactionsPageState({}).query).toMatchObject({
      page: 1,
      pageSize: 10,
      sortBy: "timestamp",
      sortOrder: "desc",
      categories: [],
      subcategories: [],
    });
    expect(getTransactionsPageState({}).view).toMatchObject({
      range: "all-time",
      rangeLabel: "All time",
    });

    expect(
      getTransactionsPageState({
        range: "custom",
        startDate: "2026-06-10",
        endDate: "bad-date",
      }).view.range
    ).toBe("all-time");
  });

  it("normalizes query state for custom ranges, categories, and uncategorized drilldowns", () => {
    const state = getTransactionsPageState({
      q: "  rent ",
      range: "custom",
      startDate: "2026-06-01",
      endDate: "2026-06-21",
      category: ["Food", "Food", "Travel"],
      subcategory: ["Lunch", "Dinner"],
      page: "3",
      sortBy: "amount",
      sortOrder: "asc",
      transaction: "txn-12",
      review: "large",
      status: "uncategorized",
    }, {
      categories: [
        {
          uuid: "cat-1",
          name: "Food",
          subcategories: [
            { uuid: "sub-10", name: "Lunch", categoryUuid: "cat-1" },
            { uuid: "sub-11", name: "Dinner", categoryUuid: "cat-1" },
          ],
        },
        {
          uuid: "cat-2",
          name: "Travel",
          subcategories: [{ uuid: "sub-20", name: "Cab", categoryUuid: "cat-2" }],
        },
      ],
    });

    expect(state.query).toEqual({
      q: "rent",
      recipientUuid: null,
      startDate: "2026-06-01",
      endDate: "2026-06-21",
      categories: ["Food", "Travel", "Uncategorized"].sort(),
      subcategories: ["Dinner", "Lunch"],
      classificationSources: [],
      page: 3,
      pageSize: 10,
      sortBy: "amount",
      sortOrder: "asc",
    });
    expect(state.view).toEqual({
      range: "custom",
      rangeLabel: "2026-06-01 to 2026-06-21",
      selectedTransactionUuid: "txn-12",
      review: "large",
      status: "uncategorized",
    });
  });

  it("honors persisted transaction ranges when range is absent", () => {
    expect(getTransactionsPageState({}, { persistedRange: "last-30-days" }).view).toMatchObject({
      range: "last-30-days",
      rangeLabel: "Last 30 days",
    });
  });

  it("ignores the retired review queue mode", () => {
    expect(getTransactionsPageState({ review: "queue" }).view.review).toBeNull();
    expect(getTransactionsPageState({ review: "large" }).view.review).toBe("large");
  });

  it("clears subcategories that are incompatible with selected categories", () => {
    const state = getTransactionsPageState(
      {
        range: "all-time",
        category: "Food",
        subcategory: ["Lunch", "Cab"],
      },
      {
        categories: [
          {
            uuid: "cat-1",
            name: "Food",
            subcategories: [{ uuid: "sub-10", name: "Lunch", categoryUuid: "cat-1" }],
          },
          {
            uuid: "cat-2",
            name: "Travel",
            subcategories: [{ uuid: "sub-20", name: "Cab", categoryUuid: "cat-2" }],
          },
        ],
      }
    );

    expect(state.query.subcategories).toEqual(["Lunch"]);
  });

  it("normalizes equivalent category input states to the same filters", () => {
    const fromRepeatedParams = getTransactionsPageState({
      range: "all-time",
      category: ["Food", "Travel"],
    });
    const fromCsv = getTransactionsPageState({
      range: "all-time",
      category: "Food,Travel",
    });

    expect(fromRepeatedParams.query).toEqual(fromCsv.query);
    expect(fromRepeatedParams.view).toEqual(fromCsv.view);
  });

  it("preserves explicit date links and recipientUuid even when a conflicting saved range exists", () => {
    const recipientUuid = "550e8400-e29b-41d4-a716-446655440000";
    const fromBareDates = getTransactionsPageState(
      {
        startDate: "2026-10-01",
        endDate: "2026-10-31",
        recipientUuid,
        status: "uncategorized",
      },
      { persistedRange: "this-month" }
    );

    expect(fromBareDates.view).toMatchObject({
      range: "custom",
      rangeLabel: "2026-10-01 to 2026-10-31",
      status: "uncategorized",
    });
    expect(fromBareDates.query).toMatchObject({
      startDate: "2026-10-01",
      endDate: "2026-10-31",
      recipientUuid,
      categories: ["Uncategorized"],
    });

    const fromCanonical = getTransactionsPageState(
      {
        range: "custom",
        startDate: "2026-10-01",
        endDate: "2026-10-31",
        recipientUuid,
      },
      { persistedRange: "last-30-days" }
    );
    expect(fromCanonical.view).toMatchObject({
      range: "custom",
      rangeLabel: "2026-10-01 to 2026-10-31",
    });
    expect(fromCanonical.query).toMatchObject({
      startDate: "2026-10-01",
      endDate: "2026-10-31",
      recipientUuid,
    });

    expect(
      getTransactionsPageState({
        range: "all-time",
        recipientUuid: "not-a-uuid",
      }).query.recipientUuid
    ).toBeNull();
  });

  it("preserves single-sided explicit date links without a conflicting persisted range overriding them", () => {
    const startOnly = getTransactionsPageState(
      { startDate: "2026-10-15" },
      { persistedRange: "last-30-days" }
    );
    expect(startOnly.view).toMatchObject({
      range: "custom",
      rangeLabel: "From 2026-10-15",
    });
    expect(startOnly.query).toMatchObject({
      startDate: "2026-10-15",
      endDate: null,
    });

    const endOnly = getTransactionsPageState(
      { endDate: "2026-10-31" },
      { persistedRange: "this-month" }
    );
    expect(endOnly.view).toMatchObject({
      range: "custom",
      rangeLabel: "Until 2026-10-31",
    });
    expect(endOnly.query).toMatchObject({
      startDate: null,
      endDate: "2026-10-31",
    });
  });

  it("builds API search params from normalized backend-effective filters", () => {
    const recipientUuid = "550e8400-e29b-41d4-a716-446655440000";
    const params = buildTransactionsApiSearchParams({
      q: "rent",
      recipientUuid,
      startDate: "2026-06-01",
      endDate: "2026-06-21",
      categories: ["Food", "Uncategorized"],
      subcategories: ["Lunch"],
      classificationSources: [],
      page: 2,
      pageSize: transactionsPageSize,
      sortBy: "amount",
      sortOrder: "asc",
    });

    expect(params.toString()).toBe(
      `q=rent&recipientUuid=${recipientUuid}&startDate=2026-06-01&endDate=2026-06-21&category=Food&category=Uncategorized&subcategory=Lunch&page=2&size=10&sortBy=amount&sortOrder=asc`
    );
  });

  it("compares exact normalized backend-effective queries", () => {
    const recipientUuid = "550e8400-e29b-41d4-a716-446655440000";
    const base = getTransactionsPageState({
      range: "all-time",
      q: "rent",
      recipientUuid,
      page: "2",
      sortBy: "amount",
      sortOrder: "asc",
      category: ["Travel", "Food"],
    }).query;
    const same = getTransactionsPageState({
      range: "all-time",
      q: "rent",
      recipientUuid,
      page: "2",
      sortBy: "amount",
      sortOrder: "asc",
      category: "Food,Travel",
    }).query;
    const differentPage = getTransactionsPageState({
      range: "all-time",
      q: "rent",
      recipientUuid,
      page: "3",
      sortBy: "amount",
      sortOrder: "asc",
      category: "Food,Travel",
    }).query;
    const differentRecipient = getTransactionsPageState({
      range: "all-time",
      q: "rent",
      recipientUuid: "550e8400-e29b-41d4-a716-446655440001",
      page: "2",
      sortBy: "amount",
      sortOrder: "asc",
      category: "Food,Travel",
    }).query;

    expect(isSameTransactionsQuery(base, same)).toBe(true);
    expect(isSameTransactionsQuery(base, differentPage)).toBe(false);
    expect(isSameTransactionsQuery(base, differentRecipient)).toBe(false);
  });
});

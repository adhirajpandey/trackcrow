import type { CategoryOption } from "@/common/types";
import type { DashboardRangeValue } from "@/features/dashboard/query-state";
import type {
  TransactionsControlState,
  TransactionsPageData,
} from "@/features/transactions/types";
import { formatDate, toDate } from "@/common/utils";
import { formatCurrency } from "@/app/(app)/dashboard/_components/dashboard-view-model";

type LinkValue = string | number | null | undefined;

const timeFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function formatTime(value: string) {
  return timeFormatter.format(toDate(value));
}

function getBaseParams(
  filters: TransactionsControlState,
  overrides: Partial<
    Pick<
      TransactionsControlState,
      | "q"
      | "recipientUuid"
      | "range"
      | "startDate"
      | "endDate"
      | "categories"
      | "subcategories"
      | "classificationSources"
      | "selectedTransactionUuid"
      | "review"
      | "status"
    >
  > = {}
) {
  const nextFilters = {
    ...filters,
    ...overrides,
  };
  const params = new URLSearchParams();

  params.set("range", nextFilters.range);
  if (nextFilters.q) {
    params.set("q", nextFilters.q);
  }
  if (nextFilters.recipientUuid) {
    params.set("recipientUuid", nextFilters.recipientUuid);
  }
  if (nextFilters.range === "custom" && nextFilters.startDate) {
    params.set("startDate", nextFilters.startDate);
  }
  if (nextFilters.range === "custom" && nextFilters.endDate) {
    params.set("endDate", nextFilters.endDate);
  }
  for (const category of nextFilters.categories) {
    params.append("category", category);
  }
  for (const subcategory of nextFilters.subcategories) {
    params.append("subcategory", subcategory);
  }
  for (const source of nextFilters.classificationSources) {
    params.append("classificationSource", source);
  }
  if (nextFilters.selectedTransactionUuid) {
    params.set("transaction", nextFilters.selectedTransactionUuid);
  }
  if (nextFilters.review) {
    params.set("review", nextFilters.review);
  }
  if (nextFilters.status) {
    params.set("status", nextFilters.status);
  }

  return params;
}

function toHref(params: URLSearchParams) {
  const query = params.toString();
  return query ? `/transactions?${query}` : "/transactions";
}

export function buildPageHref(
  filters: TransactionsControlState,
  page: number
) {
  const params = getBaseParams(filters);
  params.set("page", String(page));
  params.set("size", String(filters.pageSize));
  params.set("sortBy", filters.sortBy);
  params.set("sortOrder", filters.sortOrder);
  return toHref(params);
}

export function buildSortHref(
  filters: TransactionsControlState,
  sortBy: TransactionsControlState["sortBy"]
) {
  const params = getBaseParams(filters);
  params.set("page", "1");
  params.set("size", String(filters.pageSize));
  if (filters.sortBy === sortBy) {
    params.set("sortBy", sortBy);
    params.set("sortOrder", filters.sortOrder === "asc" ? "desc" : "asc");
  } else {
    params.set("sortBy", sortBy);
    params.set("sortOrder", "desc");
  }

  return toHref(params);
}

export function buildSearchHref(filters: TransactionsControlState, q: string) {
  const params = getBaseParams(filters, {
    q: q.trim() || undefined,
  });
  params.set("page", "1");
  params.set("size", String(filters.pageSize));
  params.set("sortBy", filters.sortBy);
  params.set("sortOrder", filters.sortOrder);
  return toHref(params);
}

export function buildPaginationItems(currentPage: number, totalPages: number) {
  if (totalPages <= 1) {
    return [1];
  }

  const pages = new Set<number>([
    1,
    totalPages,
    currentPage - 1,
    currentPage,
    currentPage + 1,
  ]);
  const normalizedPages = [...pages]
    .filter((page) => page >= 1 && page <= totalPages)
    .sort((a, b) => a - b);
  const items: Array<number | "ellipsis"> = [];

  normalizedPages.forEach((page, index) => {
    const previous = normalizedPages[index - 1];
    if (index > 0 && previous && page - previous > 1) {
      items.push("ellipsis");
    }
    items.push(page);
  });

  return items;
}

export function buildFooterSummary(pagination: TransactionsPageData["pagination"]) {
  if (pagination.total === 0) {
    return "Showing 0 to 0 of 0 transactions";
  }

  const start = (pagination.page - 1) * pagination.pageSize + 1;
  const end = Math.min(pagination.page * pagination.pageSize, pagination.total);
  return `Showing ${start} to ${end} of ${pagination.total} transactions`;
}

export function getSortDirection(
  filters: TransactionsControlState,
  column: TransactionsControlState["sortBy"]
) {
  return filters.sortBy === column ? filters.sortOrder : null;
}

export function buildCategoryOptions(categories: CategoryOption[]) {
  return categories.map((category) => ({
    value: category.name,
    label: category.name,
  }));
}

export function buildSubcategoryOptions(
  categories: CategoryOption[],
  filters: Pick<TransactionsControlState, "categories">
) {
  const selectedCategories = [
    ...new Set(
      filters.categories
        .filter((category) => category.toLowerCase() !== "uncategorized")
        .map((category) => category.toLowerCase())
    ),
  ];

  if (selectedCategories.length !== 1) {
    return [];
  }

  const selectedCategory = selectedCategories[0];
  if (!selectedCategory) {
    return [];
  }

  const options = categories
    .filter((category) => category.name.toLowerCase() === selectedCategory)
    .flatMap((category) =>
      category.subcategories.map((subcategory) => ({
        value: subcategory.name,
        label: subcategory.name,
      }))
    );

  return [...new Map(options.map((option) => [option.value, option])).values()].sort((left, right) =>
    left.label.localeCompare(right.label, undefined, { sensitivity: "base" })
  );
}

export function hasSingleSubcategoryCategorySelection(
  filters: Pick<TransactionsControlState, "categories">
) {
  const selectedCategories = new Set(
    filters.categories
      .filter((category) => category.toLowerCase() !== "uncategorized")
      .map((category) => category.toLowerCase())
  );

  return selectedCategories.size === 1;
}

export function buildCategoryTriggerLabel(filters: TransactionsControlState) {
  if (filters.categories.length === 0) {
    return "All categories";
  }

  if (filters.categories.length === 1) {
    return filters.categories[0] ?? "All categories";
  }

  return `${filters.categories.length} categories`;
}

export function buildSubcategoryTriggerLabel(filters: TransactionsControlState) {
  if (filters.subcategories.length === 0) {
    return "All subcategories";
  }

  if (filters.subcategories.length === 1) {
    return filters.subcategories[0] ?? "All subcategories";
  }

  return `${filters.subcategories.length} subcategories`;
}

function getValidSubcategoriesForCategories(
  categories: CategoryOption[] | undefined,
  selectedCategories: string[],
  selectedSubcategories: string[]
) {
  if (!categories) {
    return selectedSubcategories;
  }

  const validOptions = new Set(
    buildSubcategoryOptions(categories, { categories: selectedCategories }).map(
      (option) => option.value
    )
  );

  return selectedSubcategories.filter((subcategory) => validOptions.has(subcategory));
}

function buildCategoryHref(
  filters: TransactionsControlState,
  categories: string[],
  categoryOptions?: CategoryOption[]
) {
  const nextStatus =
    filters.status === "uncategorized" &&
    categories.some((category) => category.toLowerCase() === "uncategorized")
      ? "uncategorized"
      : null;

  const params = getBaseParams(filters, {
    categories,
    subcategories: getValidSubcategoriesForCategories(
      categoryOptions,
      categories,
      filters.subcategories
    ),
    status: nextStatus,
  });
  params.set("page", "1");
  params.set("size", String(filters.pageSize));
  params.set("sortBy", filters.sortBy);
  params.set("sortOrder", filters.sortOrder);
  return toHref(params);
}

export function buildClearCategoriesHref(filters: TransactionsControlState) {
  return buildCategoryHref(filters, [], []);
}

export function buildToggleCategoryHref(
  filters: TransactionsControlState,
  category: string,
  categoryOptions?: CategoryOption[]
) {
  const nextCategories = filters.categories.includes(category)
    ? filters.categories.filter((value) => value !== category)
    : [...filters.categories, category];

  return buildCategoryHref(filters, nextCategories, categoryOptions);
}

function buildSubcategoryHref(
  filters: TransactionsControlState,
  subcategories: string[]
) {
  const params = getBaseParams(filters, {
    subcategories,
  });
  params.set("page", "1");
  params.set("size", String(filters.pageSize));
  params.set("sortBy", filters.sortBy);
  params.set("sortOrder", filters.sortOrder);
  return toHref(params);
}

export function buildApplyFiltersHref(filters: TransactionsControlState) {
  const params = getBaseParams(filters, {
    q: filters.q.trim() || undefined,
  });
  params.set("page", "1");
  params.set("size", String(filters.pageSize));
  params.set("sortBy", filters.sortBy);
  params.set("sortOrder", filters.sortOrder);
  return toHref(params);
}

export function buildResetFilterState(
  filters: TransactionsControlState
): TransactionsControlState {
  return {
    ...filters,
    q: "",
    recipientUuid: null,
    page: 1,
    sortBy: "timestamp",
    sortOrder: "desc",
    categories: [],
    subcategories: [],
    classificationSources: [],
    selectedTransactionUuid: null,
    review: null,
    status: null,
  };
}

export function buildClearSubcategoriesHref(filters: TransactionsControlState) {
  return buildSubcategoryHref(filters, []);
}

export function buildToggleSubcategoryHref(
  filters: TransactionsControlState,
  subcategory: string
) {
  const nextSubcategories = filters.subcategories.includes(subcategory)
    ? filters.subcategories.filter((value) => value !== subcategory)
    : [...filters.subcategories, subcategory];

  return buildSubcategoryHref(filters, nextSubcategories);
}

export function formatTransactionDateLabel(timestamp: string) {
  return formatDate(timestamp);
}

export function formatTransactionTimeLabel(timestamp: string) {
  return formatTime(timestamp);
}

export function formatTransactionAmount(amount: number) {
  return formatCurrency(amount);
}

export function buildResetHref(filters: Pick<TransactionsControlState, "range" | "startDate" | "endDate">) {
  const params = new URLSearchParams();
  params.set("range", filters.range);
  if (filters.range === "custom" && filters.startDate) {
    params.set("startDate", filters.startDate);
  }
  if (filters.range === "custom" && filters.endDate) {
    params.set("endDate", filters.endDate);
  }
  params.set("sortBy", "timestamp");
  params.set("sortOrder", "desc");
  return toHref(params);
}

export function buildFilterFormHiddenParams(filters: TransactionsControlState) {
  const hiddenParams: Array<{ name: string; value: LinkValue }> = [];
  hiddenParams.push({ name: "range", value: filters.range });
  hiddenParams.push({ name: "size", value: filters.pageSize });
  hiddenParams.push({ name: "sortBy", value: filters.sortBy });
  hiddenParams.push({ name: "sortOrder", value: filters.sortOrder });
  if (filters.range === "custom") {
    hiddenParams.push({ name: "startDate", value: filters.startDate });
    hiddenParams.push({ name: "endDate", value: filters.endDate });
  }
  if (filters.recipientUuid) {
    hiddenParams.push({ name: "recipientUuid", value: filters.recipientUuid });
  }
  if (filters.selectedTransactionUuid) {
    hiddenParams.push({ name: "transaction", value: filters.selectedTransactionUuid });
  }
  if (filters.review) {
    hiddenParams.push({ name: "review", value: filters.review });
  }
  if (filters.status) {
    hiddenParams.push({ name: "status", value: filters.status });
  }
  for (const category of filters.categories) {
    hiddenParams.push({ name: "category", value: category });
  }
  for (const subcategory of filters.subcategories) {
    hiddenParams.push({ name: "subcategory", value: subcategory });
  }
  for (const source of filters.classificationSources) {
    hiddenParams.push({ name: "classificationSource", value: source });
  }
  return hiddenParams;
}

export function buildTransactionsRangeHref(
  filters: TransactionsControlState,
  range: DashboardRangeValue,
  startDate?: string,
  endDate?: string
) {
  const params = getBaseParams(filters, {
    range,
    startDate: range === "custom" ? startDate ?? null : null,
    endDate: range === "custom" ? endDate ?? null : null,
  });
  params.set("page", "1");
  params.set("size", String(filters.pageSize));
  params.set("sortBy", filters.sortBy);
  params.set("sortOrder", filters.sortOrder);

  return toHref(params);
}

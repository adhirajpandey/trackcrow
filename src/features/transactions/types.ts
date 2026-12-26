import type {
  CategoryOption,
  TransactionListResponse,
  TransactionRecord,
  TransactionType,
} from "@/common/types";
import type { DashboardRangeValue } from "@/features/dashboard/query-state";

export type TransactionSortBy = "timestamp" | "amount";
export type TransactionSortOrder = "asc" | "desc";
export type TransactionReview = "large";
export type TransactionStatus = "uncategorized";

export type TransactionsQueryRow = {
  uuid: string;
  recipientUuid: string;
  recipient: string;
  amount: number;
  category: string | null;
  subcategory: string | null;
  source: TransactionRecord["source"];
  classificationSource: TransactionRecord["classificationSource"];
  timestamp: string;
};

export type TransactionsPageRow = TransactionsQueryRow & {
  isSelected: boolean;
};

export type TransactionsApiQuery = {
  q: string;
  recipientUuid: string | null;
  startDate: string | null;
  endDate: string | null;
  categories: string[];
  subcategories: string[];
  classificationSources: import("@/common/types").ClassificationSource[];
  page: number;
  pageSize: number;
  sortBy: TransactionSortBy;
  sortOrder: TransactionSortOrder;
};

export type TransactionsViewState = {
  range: DashboardRangeValue;
  rangeLabel: string;
  selectedTransactionUuid: string | null;
  review: TransactionReview | null;
  status: TransactionStatus | null;
};

export type TransactionsControlState = TransactionsApiQuery & {
  range: DashboardRangeValue;
  rangeLabel: string;
  selectedTransactionUuid: string | null;
  review: TransactionReview | null;
  status: TransactionStatus | null;
};

export type TransactionsPagination = Pick<
  TransactionListResponse,
  "page" | "pageSize" | "total" | "totalPages" | "hasNext" | "hasPrev"
>;

export type TransactionsQueryResult = {
  status: "ready" | "error";
  message: string | null;
  rows: TransactionsQueryRow[];
  pagination: TransactionsPagination;
};

export type TransactionsPageData = {
  status: "ready" | "error";
  message: string | null;
  rows: TransactionsPageRow[];
  categories: CategoryOption[];
  filters: TransactionsControlState;
  pagination: TransactionsPagination;
};

export type TransactionsPageInitialData = {
  initialTransactionsQuery: TransactionsApiQuery;
  initialTransactionsData: TransactionsQueryResult;
  initialCategoriesData: CategoryOption[];
};

export type TransactionDetailSuggestion = {
  suggestedCategory: string | null;
  suggestedSubCategory: string | null;
  suggestedCategoryUuid: string | null;
  suggestedSubcategoryUuid: string | null;
};

export type TransactionDetailPageInitialData = {
  transactionUuid: string;
  initialTransactionData: TransactionRecord;
  initialCategoriesData: CategoryOption[];
  initialAccountsData: import("@/common/types").AccountOption[];
};

export type TransactionCreatePageInitialData = {
  initialCategoriesData: CategoryOption[];
  initialRecipientsData: import("@/features/recipients/types").RecipientListItemDto[];
  initialAccountsData: import("@/common/types").AccountOption[];
};

export type TransactionCreateInput = {
  amount: number;
  recipientUuid: string;
  categoryUuid?: string | null;
  subcategoryUuid?: string | null;
  type: TransactionType;
  remarks?: string | null;
  timestamp: string;
  reference?: string | null;
  accountUuid?: string | null;
  locationRaw?: string | null;
};

export type TransactionMutationInput = {
  amount: number;
  categoryUuid?: string | null;
  subcategoryUuid?: string | null;
  type: TransactionType;
  remarks?: string | null;
  timestamp: string;
  reference?: string | null;
  accountUuid?: string | null;
  locationRaw?: string | null;
};

export type UpdateTransactionInput = TransactionMutationInput & {
  transactionUuid: string;
  classificationIntent?: "SUGGESTION";
};

export type UpdateTransactionCategoryInput = {
  transactionUuid: string;
  categoryUuid?: string | null;
  subcategoryUuid?: string | null;
  classificationIntent?: "SUGGESTION";
};

export type TransactionDetailFormValues = {
  amount: string;
  categoryUuid: string;
  subcategoryUuid: string;
  type: TransactionType;
  timestamp: string;
  reference: string;
  accountUuid: string;
  remarks: string;
  locationRaw: string;
};

export type TransactionCreateFormValues = TransactionDetailFormValues & {
  recipientUuid: string;
};

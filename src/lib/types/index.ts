export type Frequency =
  | "daily"
  | "weekly"
  | "biweekly"
  | "monthly"
  | "quarterly"
  | "annual";

export type IncomeType = "salary" | "freelance" | "investment" | "other";

export type AccountType = "checking" | "savings" | "investment";

export type ExpenseType =
  | "housing"
  | "utilities"
  | "food"
  | "transportation"
  | "entertainment"
  | "healthcare"
  | "insurance"
  | "debt"
  | "savings"
  | "other";

export type FinanceNodeKind = "income" | "account" | "expense";

export interface IncomeData {
  kind: "income";
  label: string;
  type: IncomeType;
  amount: number;
  frequency: Frequency;
}

export interface AccountData {
  kind: "account";
  label: string;
  type: AccountType;
  balance: number;
  interestRate: number;
  goal: number;
  overflowAccountId?: string;
}

export interface ExpenseData {
  kind: "expense";
  label: string;
  type: ExpenseType;
  amount: number;
  frequency: Frequency;
}

export type FinanceNodeData = IncomeData | AccountData | ExpenseData;

export function isActiveAt(
  activeFrom: number | undefined,
  activeTo: number | undefined,
  month: number
): boolean {
  if (activeFrom !== undefined && month < activeFrom) return false;
  if (activeTo !== undefined && month > activeTo) return false;
  return true;
}

/**
 * Per-edge flow configuration. The edge is a "pipe" that carries a portion
 * of what flows through its source into its target.
 *
 * - mode "percent": value is a 0..100 percent of the source's periodic flow
 *   (for flow-based sources: income, or the inflow a given account receives).
 *   For expenses, percent means the portion of the expense's cost that comes
 *   from this source.
 * - mode "dollar": value is a fixed dollar amount per `frequency` period.
 *
 * When mode is "dollar", `frequency` is required. When mode is "percent",
 * `frequency` is ignored (the flow inherits the source's or expense's cadence).
 */
export interface FlowEdgeData {
  mode: "percent" | "dollar";
  value: number;
  frequency?: Frequency;
  activeFrom?: number;
  activeTo?: number;
}

export const DEFAULT_INCOME_TO_ACCOUNT_EDGE: FlowEdgeData = {
  mode: "percent",
  value: 100,
};

export const DEFAULT_ACCOUNT_TO_EXPENSE_EDGE: FlowEdgeData = {
  mode: "percent",
  value: 100,
};

export const DEFAULT_ACCOUNT_TO_ACCOUNT_EDGE: FlowEdgeData = {
  mode: "percent",
  value: 10,
  frequency: "monthly",
};

export const DEFAULT_INCOME_TO_EXPENSE_EDGE: FlowEdgeData = {
  mode: "percent",
  value: 100,
};

export const DEFAULT_EXPENSE_TO_EXPENSE_EDGE: FlowEdgeData = {
  mode: "percent",
  value: 100,
};

export const FREQUENCIES: Frequency[] = [
  "daily",
  "weekly",
  "biweekly",
  "monthly",
  "quarterly",
  "annual",
];

export const INCOME_TYPES: IncomeType[] = [
  "salary",
  "freelance",
  "investment",
  "other",
];

export const ACCOUNT_TYPES: AccountType[] = [
  "checking",
  "savings",
  "investment",
];

export const EXPENSE_TYPES: ExpenseType[] = [
  "housing",
  "utilities",
  "food",
  "transportation",
  "entertainment",
  "healthcare",
  "insurance",
  "debt",
  "savings",
  "other",
];

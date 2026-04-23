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
}

export interface ExpenseData {
  kind: "expense";
  label: string;
  type: ExpenseType;
  amount: number;
  frequency: Frequency;
}

export type FinanceNodeData = IncomeData | AccountData | ExpenseData;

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

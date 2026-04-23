import Decimal from "decimal.js";
import type { Frequency } from "@/lib/types";

const MONTHS_PER_YEAR = 12;
const WEEKS_PER_YEAR = 52;
const DAYS_PER_YEAR = 365;

const ANNUAL_FACTORS: Record<Frequency, number> = {
  daily: DAYS_PER_YEAR,
  weekly: WEEKS_PER_YEAR,
  biweekly: WEEKS_PER_YEAR / 2,
  monthly: MONTHS_PER_YEAR,
  quarterly: 4,
  annual: 1,
};

export function toAnnual(amount: number, frequency: Frequency): Decimal {
  return new Decimal(amount).mul(ANNUAL_FACTORS[frequency]);
}

export function toMonthly(amount: number, frequency: Frequency): Decimal {
  return toAnnual(amount, frequency).div(MONTHS_PER_YEAR);
}

export function convert(
  amount: number,
  from: Frequency,
  to: Frequency
): Decimal {
  return toAnnual(amount, from).div(ANNUAL_FACTORS[to]);
}

export function compoundAnnual(
  principal: number,
  annualRatePercent: number,
  years: number
): Decimal {
  const rate = new Decimal(annualRatePercent).div(100);
  const factor = rate.plus(1).pow(years);
  return new Decimal(principal).mul(factor);
}

export function formatCurrency(value: number | Decimal): string {
  const n = value instanceof Decimal ? value.toNumber() : value;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(n);
}

"use client";

import { TrendingUp, Wallet, TrendingDown } from "lucide-react";
import Decimal from "decimal.js";
import { useEditorStore } from "@/lib/store/editor";
import { cn } from "@/lib/utils/cn";
import { formatCurrency, toMonthly } from "@/lib/calculations";
import { useProjection } from "@/lib/calculations/useProjection";
import type { FinanceNodeKind } from "@/lib/types";

interface PaletteCard {
  kind: FinanceNodeKind;
  title: string;
  description: string;
  icon: typeof TrendingUp;
  accent: string;
}

const CARDS: PaletteCard[] = [
  {
    kind: "income",
    title: "Income",
    description: "Salary, freelance, investments",
    icon: TrendingUp,
    accent: "border-l-income text-income",
  },
  {
    kind: "account",
    title: "Account",
    description: "Checking, savings, investment",
    icon: Wallet,
    accent: "border-l-account text-account",
  },
  {
    kind: "expense",
    title: "Expense",
    description: "Housing, food, transportation",
    icon: TrendingDown,
    accent: "border-l-expense text-expense",
  },
];

export function NodePalette() {
  const addNode = useEditorStore((s) => s.addNode);
  const nodes = useEditorStore((s) => s.nodes);
  const projectedMonth = useEditorStore((s) => s.projectedMonth);
  const projection = useProjection();

  const summary = nodes.reduce(
    (acc, n) => {
      if (n.data.kind === "income") {
        acc.income = acc.income.plus(
          toMonthly(n.data.amount, n.data.frequency)
        );
      } else if (n.data.kind === "expense") {
        acc.expense = acc.expense.plus(
          toMonthly(n.data.amount, n.data.frequency)
        );
      }
      return acc;
    },
    { income: new Decimal(0), expense: new Decimal(0) }
  );
  const net = summary.income.minus(summary.expense);
  const totalBalance = projection.total[projectedMonth] ?? 0;

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-border bg-panel">
      <div className="border-b border-border px-4 py-3">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Add Node
        </h2>
      </div>
      <div className="flex flex-col gap-2 p-3">
        {CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.kind}
              onClick={() => addNode(card.kind)}
              className={cn(
                "group flex items-start gap-3 rounded-md border border-border border-l-4 bg-node p-3 text-left transition-colors hover:bg-canvas",
                card.accent
              )}
            >
              <Icon className="mt-0.5 h-5 w-5 shrink-0" />
              <div className="min-w-0">
                <div className="text-sm font-medium text-foreground">
                  {card.title}
                </div>
                <div className="truncate text-xs text-muted-foreground">
                  {card.description}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="mt-auto border-t border-border px-4 py-3">
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Monthly Summary
        </h3>
        <dl className="space-y-1 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Income</dt>
            <dd className="text-income">{formatCurrency(summary.income)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Expenses</dt>
            <dd className="text-expense">{formatCurrency(summary.expense)}</dd>
          </div>
          <div className="flex justify-between border-t border-border pt-1">
            <dt className="font-medium text-foreground">Net</dt>
            <dd
              className={cn(
                "font-semibold",
                net.gte(0) ? "text-income" : "text-expense"
              )}
            >
              {formatCurrency(net)}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">
              {projectedMonth === 0
                ? "Total balance"
                : `Balance in ${projectedMonth}mo`}
            </dt>
            <dd className="text-account">{formatCurrency(totalBalance)}</dd>
          </div>
        </dl>
      </div>
    </aside>
  );
}

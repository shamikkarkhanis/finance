"use client";

import { memo } from "react";
import { TrendingDown } from "lucide-react";
import type { NodeProps } from "reactflow";
import { BaseNode } from "./BaseNode";
import { formatCurrency, toMonthly } from "@/lib/calculations";
import type { ExpenseData } from "@/lib/types";

function ExpenseNodeComponent({ data, selected }: NodeProps<ExpenseData>) {
  const monthly = toMonthly(data.amount, data.frequency);
  return (
    <BaseNode
      title={data.label}
      subtitle={data.type}
      accent="expense"
      icon={<TrendingDown className="h-4 w-4" />}
      selected={selected}
      showSource={false}
    >
      <div className="flex items-center justify-between">
        <span className="text-muted-foreground">
          {formatCurrency(data.amount)}/{data.frequency}
        </span>
        <span className="font-medium text-expense">
          {formatCurrency(monthly)}/mo
        </span>
      </div>
    </BaseNode>
  );
}

export const ExpenseNode = memo(ExpenseNodeComponent);

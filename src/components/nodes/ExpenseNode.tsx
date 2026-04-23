"use client";

import { memo } from "react";
import { Split, TrendingDown } from "lucide-react";
import type { NodeProps } from "reactflow";
import { BaseNode } from "./BaseNode";
import { formatCurrency, toMonthly } from "@/lib/calculations";
import { useNodeThroughput } from "@/lib/calculations/useProjection";
import type { ExpenseData } from "@/lib/types";

function ExpenseNodeComponent({ id, data, selected }: NodeProps<ExpenseData>) {
  const isRouter = data.amount === 0;
  const throughput = useNodeThroughput(id);
  const explicitMonthly = toMonthly(data.amount, data.frequency);

  return (
    <BaseNode
      title={data.label}
      subtitle={data.type}
      accent="expense"
      icon={
        isRouter ? <Split className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />
      }
      selected={selected}
    >
      {isRouter ? (
        <div className="flex items-center justify-between">
          <span className="text-muted-foreground">router</span>
          <span className="font-medium text-expense">
            {formatCurrency(throughput)}/mo
          </span>
        </div>
      ) : (
        <div className="flex items-center justify-between">
          <span className="text-muted-foreground">
            {formatCurrency(data.amount)}/{data.frequency}
          </span>
          <span className="font-medium text-expense">
            {formatCurrency(explicitMonthly)}/mo
          </span>
        </div>
      )}
    </BaseNode>
  );
}

export const ExpenseNode = memo(ExpenseNodeComponent);

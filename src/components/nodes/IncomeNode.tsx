"use client";

import { memo } from "react";
import { TrendingUp } from "lucide-react";
import type { NodeProps } from "reactflow";
import { BaseNode } from "./BaseNode";
import { formatCurrency, toMonthly } from "@/lib/calculations";
import type { IncomeData } from "@/lib/types";

function IncomeNodeComponent({ data, selected }: NodeProps<IncomeData>) {
  const monthly = toMonthly(data.amount, data.frequency);
  return (
    <BaseNode
      title={data.label}
      subtitle={data.type}
      accent="income"
      icon={<TrendingUp className="h-4 w-4" />}
      selected={selected}
      showTarget={false}
    >
      <div className="flex items-center justify-between">
        <span className="text-muted-foreground">
          {formatCurrency(data.amount)}/{data.frequency}
        </span>
        <span className="font-medium text-income">
          {formatCurrency(monthly)}/mo
        </span>
      </div>
    </BaseNode>
  );
}

export const IncomeNode = memo(IncomeNodeComponent);

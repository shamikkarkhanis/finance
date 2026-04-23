"use client";

import { memo } from "react";
import { Wallet, PiggyBank, LineChart } from "lucide-react";
import type { NodeProps } from "reactflow";
import { BaseNode } from "./BaseNode";
import { formatCurrency } from "@/lib/calculations";
import { useProjectedAccountBalance } from "@/lib/calculations/useProjection";
import { useEditorStore } from "@/lib/store/editor";
import { cn } from "@/lib/utils/cn";
import type { AccountData } from "@/lib/types";

function AccountNodeComponent({ id, data, selected }: NodeProps<AccountData>) {
  const Icon =
    data.type === "savings"
      ? PiggyBank
      : data.type === "investment"
        ? LineChart
        : Wallet;

  const projectedMonth = useEditorStore((s) => s.projectedMonth);
  const displayBalance = useProjectedAccountBalance(id, data.balance);
  const isProjected = projectedMonth > 0;
  const delta = displayBalance - data.balance;
  const deltaTone =
    delta > 0.005 ? "text-income" : delta < -0.005 ? "text-expense" : "";
  const hasGoal = data.goal > 0;
  const hitGoal = hasGoal && displayBalance >= data.goal;
  const hasOverflow = !!data.overflowAccountId;

  return (
    <BaseNode
      title={data.label}
      subtitle={data.type}
      accent="account"
      icon={<Icon className="h-4 w-4" />}
      selected={selected}
      className={hitGoal ? "border-income shadow-[0_0_0_1px_hsl(var(--income))]" : undefined}
    >
      <div className="flex items-center justify-between">
        <span className="font-medium text-account">
          {formatCurrency(displayBalance)}
        </span>
        {data.interestRate > 0 && (
          <span className="text-muted-foreground">
            {data.interestRate.toFixed(2)}% APY
          </span>
        )}
      </div>
      {hasGoal && (
        <div className="mt-1 flex items-center justify-between text-[10px] text-muted-foreground">
          <span>Goal</span>
          <span className={cn("tabular-nums", hitGoal && "text-income")}>
            {formatCurrency(data.goal)}
          </span>
        </div>
      )}
      {hasOverflow && (
        <div className="mt-1 flex items-center justify-between text-[10px] text-muted-foreground">
          <span>Overflow</span>
          <span className="tabular-nums">Auto</span>
        </div>
      )}
      {isProjected && (
        <div className="mt-1 flex items-center justify-between text-[10px] text-muted-foreground">
          <span>+{projectedMonth}mo</span>
          <span className={cn("tabular-nums", deltaTone)}>
            {delta >= 0 ? "+" : ""}
            {formatCurrency(delta)}
          </span>
        </div>
      )}
    </BaseNode>
  );
}

export const AccountNode = memo(AccountNodeComponent);

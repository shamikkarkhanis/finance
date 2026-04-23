"use client";

import { memo } from "react";
import { Wallet, PiggyBank, LineChart } from "lucide-react";
import type { NodeProps } from "reactflow";
import { BaseNode } from "./BaseNode";
import { formatCurrency } from "@/lib/calculations";
import type { AccountData } from "@/lib/types";

function AccountNodeComponent({ data, selected }: NodeProps<AccountData>) {
  const Icon =
    data.type === "savings"
      ? PiggyBank
      : data.type === "investment"
        ? LineChart
        : Wallet;
  return (
    <BaseNode
      title={data.label}
      subtitle={data.type}
      accent="account"
      icon={<Icon className="h-4 w-4" />}
      selected={selected}
    >
      <div className="flex items-center justify-between">
        <span className="font-medium text-account">
          {formatCurrency(data.balance)}
        </span>
        {data.interestRate > 0 && (
          <span className="text-muted-foreground">
            {data.interestRate.toFixed(2)}% APY
          </span>
        )}
      </div>
    </BaseNode>
  );
}

export const AccountNode = memo(AccountNodeComponent);

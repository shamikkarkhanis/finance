"use client";

import { useMemo } from "react";
import Decimal from "decimal.js";
import { useEditorStore } from "@/lib/store/editor";
import { projectBalances, type ProjectionSeries } from "./projection";
import { toMonthly } from "./index";

/**
 * Memoized projection for the full current graph. Recomputes only when nodes,
 * edges, or projectedMonth change. Every AccountNode calls this — relying on
 * React's per-component useMemo is fine for dozens of accounts; if the scene
 * ever grows much larger, move this into a store-level derived value.
 */
export function useProjection(): ProjectionSeries {
  const nodes = useEditorStore((s) => s.nodes);
  const edges = useEditorStore((s) => s.edges);
  const projectedMonth = useEditorStore((s) => s.projectedMonth);

  return useMemo(
    () => projectBalances(nodes, edges, projectedMonth),
    [nodes, edges, projectedMonth]
  );
}

export function useProjectedAccountBalance(
  accountId: string,
  fallback: number
): number {
  const series = useProjection();
  const projectedMonth = useEditorStore((s) => s.projectedMonth);
  const entry = series.perAccount[accountId];
  if (!entry) return fallback;
  return entry.balances[projectedMonth] ?? fallback;
}

export function useNodeThroughput(nodeId: string): number {
  const series = useProjection();
  return series.nodeThroughput[nodeId] ?? 0;
}

export function useMonthlyNodeSummary(): {
  income: Decimal;
  expense: Decimal;
} {
  const nodes = useEditorStore((s) => s.nodes);

  return useMemo(
    () =>
      nodes.reduce(
        (acc, node) => {
          if (node.data.kind === "income") {
            acc.income = acc.income.plus(
              toMonthly(node.data.amount, node.data.frequency)
            );
          } else if (node.data.kind === "expense") {
            acc.expense = acc.expense.plus(
              toMonthly(node.data.amount, node.data.frequency)
            );
          }
          return acc;
        },
        { income: new Decimal(0), expense: new Decimal(0) }
      ),
    [nodes]
  );
}

export function useTotalIncomeMonthly(): number {
  const summary = useMonthlyNodeSummary();
  return summary.income.toNumber();
}

export function useIncomeAllocationSummary(): {
  totalIncome: number;
  allocatedIncome: number;
  unallocatedIncome: number;
  unallocatedPercent: number;
} {
  const nodes = useEditorStore((s) => s.nodes);
  const edges = useEditorStore((s) => s.edges);
  const series = useProjection();

  return useMemo(() => {
    const incomeIds = new Set(
      nodes.filter((node) => node.data.kind === "income").map((node) => node.id)
    );

    const totalIncome = nodes.reduce((total, node) => {
      if (node.data.kind !== "income") return total;
      return total + (series.nodeThroughput[node.id] ?? 0);
    }, 0);

    const allocatedIncome = edges.reduce((total, edge) => {
      if (!incomeIds.has(edge.source)) return total;
      return total + (series.edgeFlows[edge.id] ?? 0);
    }, 0);

    const unallocatedIncome = Math.max(0, totalIncome - allocatedIncome);
    const unallocatedPercent =
      totalIncome > 0 ? (unallocatedIncome / totalIncome) * 100 : 0;

    return {
      totalIncome,
      allocatedIncome,
      unallocatedIncome,
      unallocatedPercent,
    };
  }, [edges, nodes, series.edgeFlows, series.nodeThroughput]);
}

"use client";

import { useMemo } from "react";
import { useEditorStore } from "@/lib/store/editor";
import { projectBalances, type ProjectionSeries } from "./projection";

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

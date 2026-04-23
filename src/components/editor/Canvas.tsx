"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import ReactFlow, {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  type Connection,
  type Edge,
} from "reactflow";
import "reactflow/dist/style.css";
import { useEditorStore } from "@/lib/store/editor";
import { nodeTypes } from "@/components/nodes";
import { useProjection } from "@/lib/calculations/useProjection";
import { formatCurrency, toMonthly } from "@/lib/calculations";
import { isActiveAt, type FlowEdgeData } from "@/lib/types";

function freqSuffix(freq: string | undefined): string {
  switch (freq) {
    case "daily":
      return "/d";
    case "weekly":
      return "/wk";
    case "biweekly":
      return "/2wk";
    case "monthly":
      return "/mo";
    case "quarterly":
      return "/qtr";
    case "annual":
      return "/yr";
    default:
      return "/mo";
  }
}

function formatEdgeLabel(data: FlowEdgeData | undefined): string {
  if (!data) return "";
  if (data.mode === "percent") {
    return `${data.value}%`;
  }
  const n = Number(data.value) || 0;
  const str = Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`;
  return `${str}${freqSuffix(data.frequency)}`;
}

export function Canvas() {
  const nodes = useEditorStore((s) => s.nodes);
  const edges = useEditorStore((s) => s.edges);
  const selectedEdgeId = useEditorStore((s) => s.selectedEdgeId);
  const projectedMonth = useEditorStore((s) => s.projectedMonth);
  const onNodesChange = useEditorStore((s) => s.onNodesChange);
  const onEdgesChange = useEditorStore((s) => s.onEdgesChange);
  const onConnect = useEditorStore((s) => s.onConnect);
  const selectNode = useEditorStore((s) => s.selectNode);
  const selectEdge = useEditorStore((s) => s.selectEdge);
  const series = useProjection();
  const [flash, setFlash] = useState<string | null>(null);

  const handleConnect = useCallback(
    (c: Connection) => {
      const result = onConnect(c);
      if (!result.ok && result.error) {
        setFlash(result.error);
      }
    },
    [onConnect]
  );

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 2000);
    return () => clearTimeout(t);
  }, [flash]);

  const decoratedEdges = useMemo<Edge[]>(
    () =>
      edges.map((e) => {
        const selected = e.id === selectedEdgeId;
        const active = isActiveAt(
          e.data?.activeFrom,
          e.data?.activeTo,
          projectedMonth
        );
        const target = nodes.find((n) => n.id === e.target);
        const explicitExpenseMonthly =
          target?.data.kind === "expense" && target.data.amount > 0
            ? toMonthly(target.data.amount, target.data.frequency).toNumber()
            : null;
        const sourceMonthly = series.nodeThroughput[e.source] ?? 0;
        const derivedLabel =
          explicitExpenseMonthly === null
            ? formatEdgeLabel(e.data)
            : sourceMonthly > 0
              ? `${((explicitExpenseMonthly / sourceMonthly) * 100).toFixed(1)}%`
              : `${formatCurrency(explicitExpenseMonthly)}/mo`;
        return {
          ...e,
          label: derivedLabel,
          labelBgPadding: [6, 3],
          labelBgBorderRadius: 4,
          labelStyle: {
            fill: "hsl(0 0% 96%)",
            fontSize: 11,
            fontWeight: 600,
          },
          labelBgStyle: {
            fill: "hsl(0 0% 16%)",
            stroke: selected ? "hsl(346 79% 61%)" : "hsl(0 0% 22%)",
            strokeWidth: selected ? 1.5 : 1,
          },
          style: {
            stroke: selected
              ? "hsl(346 79% 61%)"
              : "hsl(var(--muted-foreground))",
            strokeWidth: selected ? 2.5 : 2,
            opacity: active ? 1 : 0.35,
          },
          animated: true,
        };
      }),
    [edges, nodes, projectedMonth, selectedEdgeId, series.nodeThroughput]
  );

  return (
    <div className="relative flex-1 bg-canvas">
      <ReactFlow
        nodes={nodes}
        edges={decoratedEdges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={handleConnect}
        onNodeClick={(_, node) => selectNode(node.id)}
        onEdgeClick={(_, edge) => selectEdge(edge.id)}
        onPaneClick={() => {
          selectNode(null);
          selectEdge(null);
        }}
        fitView
        proOptions={{ hideAttribution: true }}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={20}
          size={1}
          color="hsl(var(--border))"
        />
        <Controls
          className="!rounded-md !border !border-border !bg-panel [&_button]:!border-border [&_button]:!bg-node [&_button]:!text-foreground hover:[&_button]:!bg-canvas"
        />
        <MiniMap
          pannable
          zoomable
          className="!rounded-md !border !border-border !bg-panel"
          nodeColor={(n) => {
            if (n.type === "income") return "hsl(var(--income))";
            if (n.type === "account") return "hsl(var(--account))";
            if (n.type === "expense") return "hsl(var(--expense))";
            return "#888";
          }}
          maskColor="rgba(0,0,0,0.5)"
        />
      </ReactFlow>
      {flash && (
        <div className="pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 rounded-md border border-expense bg-node px-3 py-1.5 text-xs text-expense shadow-lg">
          {flash}
        </div>
      )}
    </div>
  );
}

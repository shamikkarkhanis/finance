"use client";

import { useCallback, useEffect, useState } from "react";
import ReactFlow, {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  type Connection,
} from "reactflow";
import "reactflow/dist/style.css";
import { useEditorStore } from "@/lib/store/editor";
import { nodeTypes } from "@/components/nodes";

export function Canvas() {
  const nodes = useEditorStore((s) => s.nodes);
  const edges = useEditorStore((s) => s.edges);
  const onNodesChange = useEditorStore((s) => s.onNodesChange);
  const onEdgesChange = useEditorStore((s) => s.onEdgesChange);
  const onConnect = useEditorStore((s) => s.onConnect);
  const selectNode = useEditorStore((s) => s.selectNode);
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

  return (
    <div className="relative flex-1 bg-canvas">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={handleConnect}
        onNodeClick={(_, node) => selectNode(node.id)}
        onPaneClick={() => selectNode(null)}
        fitView
        proOptions={{ hideAttribution: true }}
        defaultEdgeOptions={{
          animated: true,
          style: { stroke: "hsl(var(--muted-foreground))", strokeWidth: 2 },
        }}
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

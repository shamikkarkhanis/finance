"use client";

import { useEffect } from "react";
import { ReactFlowProvider } from "reactflow";
import { useEditorStore } from "@/lib/store/editor";
import { Toolbar } from "./Toolbar";
import { TimeSlider } from "./TimeSlider";
import { NodePalette } from "./NodePalette";
import { Canvas } from "./Canvas";
import { PropertiesPanel } from "./PropertiesPanel";

export function Editor() {
  const hydrate = useEditorStore((s) => s.hydrate);
  useEffect(() => {
    hydrate();
  }, [hydrate]);

  return (
    <ReactFlowProvider>
      <div className="flex h-screen flex-col bg-canvas">
        <Toolbar />
        <TimeSlider />
        <div className="flex flex-1 overflow-hidden">
          <NodePalette />
          <Canvas />
          <PropertiesPanel />
        </div>
      </div>
    </ReactFlowProvider>
  );
}

"use client";

import { Clock, RotateCcw } from "lucide-react";
import { MAX_PROJECTED_MONTHS, useEditorStore } from "@/lib/store/editor";
import { cn } from "@/lib/utils/cn";

function formatMonthLabel(month: number): string {
  if (month === 0) return "Now";
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() + month, 1);
  const dateStr = d.toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
  });
  const years = Math.floor(month / 12);
  const remMonths = month % 12;
  let rel = "";
  if (years === 0) rel = `+${month}mo`;
  else if (remMonths === 0)
    rel = years === 1 ? "+1 year" : `+${years} years`;
  else rel = `+${years}y ${remMonths}mo`;
  return `${dateStr} · ${rel}`;
}

export function TimeSlider() {
  const projectedMonth = useEditorStore((s) => s.projectedMonth);
  const setProjectedMonth = useEditorStore((s) => s.setProjectedMonth);

  const isNow = projectedMonth === 0;

  return (
    <div className="flex h-11 items-center gap-4 border-b border-border bg-panel px-4">
      <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        <Clock className="h-4 w-4 text-primary" />
        Time Travel
      </div>
      <input
        type="range"
        min={0}
        max={MAX_PROJECTED_MONTHS}
        step={1}
        value={projectedMonth}
        onChange={(e) => setProjectedMonth(Number(e.target.value))}
        className="flex-1 accent-primary"
        aria-label="Months in the future"
      />
      <div
        className={cn(
          "min-w-[11rem] text-right text-xs tabular-nums",
          isNow ? "text-muted-foreground" : "text-foreground"
        )}
      >
        {formatMonthLabel(projectedMonth)}
      </div>
      <button
        type="button"
        onClick={() => setProjectedMonth(0)}
        disabled={isNow}
        className={cn(
          "inline-flex h-7 items-center gap-1 rounded-md border border-border bg-node px-2 text-xs text-foreground transition-colors",
          isNow
            ? "opacity-40"
            : "hover:bg-canvas"
        )}
        aria-label="Reset to now"
      >
        <RotateCcw className="h-3.5 w-3.5" /> Reset
      </button>
    </div>
  );
}

"use client";

import type { ReactNode } from "react";
import { Handle, Position } from "reactflow";
import { cn } from "@/lib/utils/cn";

interface BaseNodeProps {
  title: string;
  subtitle?: string;
  accent: "income" | "account" | "expense";
  icon: ReactNode;
  selected?: boolean;
  showSource?: boolean;
  showTarget?: boolean;
  inactive?: boolean;
  children?: ReactNode;
  className?: string;
}

const ACCENT_CLASSES: Record<BaseNodeProps["accent"], string> = {
  income: "border-l-income",
  account: "border-l-account",
  expense: "border-l-expense",
};

const ACCENT_TEXT: Record<BaseNodeProps["accent"], string> = {
  income: "text-income",
  account: "text-account",
  expense: "text-expense",
};

const HANDLE_BG: Record<BaseNodeProps["accent"], string> = {
  income: "!bg-income",
  account: "!bg-account",
  expense: "!bg-expense",
};

export function BaseNode({
  title,
  subtitle,
  accent,
  icon,
  selected,
  showSource = true,
  showTarget = true,
  inactive = false,
  children,
  className,
}: BaseNodeProps) {
  return (
    <div
      className={cn(
        "relative min-w-[200px] rounded-md border border-border border-l-4 bg-node shadow-md transition-all",
        ACCENT_CLASSES[accent],
        selected && "ring-2 ring-primary ring-offset-2 ring-offset-canvas",
        inactive && "opacity-40 grayscale",
        className
      )}
    >
      {showTarget && (
        <Handle
          type="target"
          position={Position.Left}
          className={cn(
            "!h-3 !w-3 !border-2 !border-panel",
            HANDLE_BG[accent]
          )}
        />
      )}
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <span className={cn("flex h-6 w-6 items-center justify-center", ACCENT_TEXT[accent])}>
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-foreground">
            {title}
          </div>
          {subtitle && (
            <div className="truncate text-xs text-muted-foreground">
              {subtitle}
            </div>
          )}
        </div>
      </div>
      {children && <div className="px-3 py-2 text-xs">{children}</div>}
      {showSource && (
        <Handle
          type="source"
          position={Position.Right}
          className={cn(
            "!h-3 !w-3 !border-2 !border-panel",
            HANDLE_BG[accent]
          )}
        />
      )}
    </div>
  );
}

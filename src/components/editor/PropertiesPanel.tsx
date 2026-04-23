"use client";

import { useEffect } from "react";
import { Trash2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEditorStore, type FlowEdge } from "@/lib/store/editor";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Label } from "@/components/ui/Label";
import { formatCurrency } from "@/lib/calculations";
import { useProjection } from "@/lib/calculations/useProjection";
import {
  ACCOUNT_TYPES,
  EXPENSE_TYPES,
  FREQUENCIES,
  INCOME_TYPES,
  type AccountData,
  type FinanceNodeData,
  type FlowEdgeData,
} from "@/lib/types";
import { flowEdgeDataSchema, nodeDataSchema } from "@/lib/validators";

export function PropertiesPanel() {
  const selectedNodeId = useEditorStore((s) => s.selectedNodeId);
  const selectedEdgeId = useEditorStore((s) => s.selectedEdgeId);
  const node = useEditorStore((s) =>
    s.nodes.find((n) => n.id === selectedNodeId) ?? null
  );
  const edge = useEditorStore((s) =>
    s.edges.find((e) => e.id === selectedEdgeId) ?? null
  );
  const updateNodeData = useEditorStore((s) => s.updateNodeData);
  const updateEdgeData = useEditorStore((s) => s.updateEdgeData);
  const deleteNode = useEditorStore((s) => s.deleteNode);
  const deleteEdge = useEditorStore((s) => s.deleteEdge);

  return (
    <aside className="flex w-80 shrink-0 flex-col border-l border-border bg-panel">
      <div className="border-b border-border px-4 py-3">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Properties
        </h2>
      </div>
      <div className="flex-1 overflow-y-auto p-4">
        {node ? (
          <NodeForm
            key={node.id}
            nodeId={node.id}
            initial={node.data}
            onSubmit={(data) => updateNodeData(node.id, data)}
            onDelete={() => deleteNode(node.id)}
          />
        ) : edge ? (
          <EdgeForm
            key={edge.id}
            edge={edge}
            onSubmit={(data) => updateEdgeData(edge.id, data)}
            onDelete={() => deleteEdge(edge.id)}
          />
        ) : (
          <p className="text-sm text-muted-foreground">
            Select a node or edge to edit its properties.
          </p>
        )}
      </div>
    </aside>
  );
}

interface NodeFormProps {
  nodeId: string;
  initial: FinanceNodeData;
  onSubmit: (data: FinanceNodeData) => void;
  onDelete: () => void;
}

function NodeForm({ nodeId, initial, onSubmit, onDelete }: NodeFormProps) {
  const nodes = useEditorStore((s) => s.nodes);
  const edges = useEditorStore((s) => s.edges);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<FinanceNodeData>({
    resolver: zodResolver(nodeDataSchema),
    defaultValues: initial,
  });

  useEffect(() => {
    reset(initial);
  }, [initial, reset]);

  const overflowOptions =
    initial.kind === "account"
      ? nodes
          .filter((node): node is typeof node & { data: AccountData } => {
            return (
              node.id !== nodeId &&
              node.data.kind === "account" &&
              edges.some(
                (edge) =>
                  edge.source === nodeId &&
                  edge.target === node.id &&
                  node.type === "account"
              )
            );
          })
          .map((node) => ({
            id: node.id,
            label: node.data.label,
          }))
      : [];

  return (
    <form
      onSubmit={handleSubmit((data) => {
        const clean =
          data.kind === "account" && !data.overflowAccountId
            ? { ...data, overflowAccountId: undefined }
            : data;
        onSubmit(clean);
        reset(clean);
      })}
      className="space-y-4"
    >
      <input type="hidden" value={initial.kind} {...register("kind")} />

      <div className="space-y-1.5">
        <Label htmlFor="label">Label</Label>
        <Input id="label" {...register("label")} />
        {errors.label && (
          <p className="text-xs text-expense">{errors.label.message}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="type">Type</Label>
        <Select id="type" {...register("type")}>
          {typeOptions(initial.kind).map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </Select>
      </div>

      {initial.kind === "account" ? (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="balance">Balance (USD)</Label>
            <Input
              id="balance"
              type="number"
              step="0.01"
              {...register("balance")}
            />
            {"balance" in errors && errors.balance && (
              <p className="text-xs text-expense">
                {(errors as Record<string, { message?: string }>).balance?.message}
              </p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="interestRate">Interest rate (% APY)</Label>
            <Input
              id="interestRate"
              type="number"
              step="0.01"
              {...register("interestRate")}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="goal">Goal (USD)</Label>
            <Input
              id="goal"
              type="number"
              min="0"
              step="0.01"
              {...register("goal")}
            />
            {"goal" in errors && errors.goal && (
              <p className="text-xs text-expense">
                {(errors as Record<string, { message?: string }>).goal?.message}
              </p>
            )}
            <p className="text-[10px] leading-snug text-muted-foreground">
              When the projected balance reaches this number, the account node is
              outlined in green. If an overflow destination is set, any projected
              balance above the goal is swept there automatically.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="overflowAccountId">Overflow destination</Label>
            <Select id="overflowAccountId" {...register("overflowAccountId")}>
              <option value="">None</option>
              {overflowOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </Select>
            <p className="text-[10px] leading-snug text-muted-foreground">
              Select an account connected by an outgoing account-to-account edge.
            </p>
          </div>
        </>
      ) : (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="amount">Amount (USD)</Label>
            <Input
              id="amount"
              type="number"
              step="0.01"
              {...register("amount")}
            />
            {"amount" in errors && errors.amount && (
              <p className="text-xs text-expense">
                {(errors as Record<string, { message?: string }>).amount?.message}
              </p>
            )}
            {initial.kind === "expense" && (
              <p className="text-[10px] leading-snug text-muted-foreground">
                Leave at 0 to make this a router — its cost will equal the sum of
                incoming flows.
              </p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="frequency">Frequency</Label>
            <Select id="frequency" {...register("frequency")}>
              {FREQUENCIES.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </Select>
          </div>
        </>
      )}

      <div className="flex items-center justify-between pt-2">
        <Button type="submit" disabled={!isDirty}>
          Save Changes
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onDelete}
          aria-label="Delete node"
        >
          <Trash2 className="h-4 w-4 text-expense" />
        </Button>
      </div>
    </form>
  );
}

interface EdgeFormProps {
  edge: FlowEdge;
  onSubmit: (data: FlowEdgeData) => void;
  onDelete: () => void;
}

function EdgeForm({ edge, onSubmit, onDelete }: EdgeFormProps) {
  const nodes = useEditorStore((s) => s.nodes);
  const series = useProjection();
  const srcNode = nodes.find((n) => n.id === edge.source);
  const tgtNode = nodes.find((n) => n.id === edge.target);
  const initial: FlowEdgeData = edge.data ?? {
    mode: "percent",
    value: 100,
  };

  const {
    register,
    watch,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<FlowEdgeData>({
    resolver: zodResolver(flowEdgeDataSchema),
    defaultValues: initial,
  });

  useEffect(() => {
    reset(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edge.id]);

  const mode = watch("mode");
  const sourceMonthly = series.nodeThroughput[edge.source] ?? 0;
  const edgeMonthly = series.edgeFlows[edge.id] ?? 0;
  const derivedPercent =
    sourceMonthly > 0 ? (edgeMonthly / sourceMonthly) * 100 : null;
  const lockToExpenseAmount =
    tgtNode?.data.kind === "expense" && tgtNode.data.amount > 0;
  const showFrequency = !lockToExpenseAmount && mode === "dollar";

  const srcKind = srcNode?.type;
  const tgtKind = tgtNode?.type;
  const hint = edgeHint(srcKind, tgtKind, lockToExpenseAmount ? "percent" : mode);

  return (
    <form
        onSubmit={handleSubmit((data) => {
        const period =
          data.activeFrom === undefined && data.activeTo === undefined
            ? {}
            : {
                activeFrom: data.activeFrom,
                activeTo: data.activeTo,
              };
        // Strip frequency when mode is percent; it's meaningless.
        const clean: FlowEdgeData = lockToExpenseAmount
          ? {
              ...(edge.data ?? initial),
              ...period,
            }
          : data.mode === "percent"
            ? { mode: "percent", value: Number(data.value), ...period }
            : {
                mode: "dollar",
                value: Number(data.value),
                frequency: data.frequency ?? "monthly",
                ...period,
              };
        onSubmit(clean);
        reset(clean);
      })}
      className="space-y-4"
    >
      <div className="rounded-md border border-border bg-node p-3">
        <div className="text-xs uppercase tracking-wide text-muted-foreground">
          Edge
        </div>
        <div className="mt-1 text-sm text-foreground">
          {srcNode ? edgeLabel(srcNode.data) : "?"}
          <span className="mx-1 text-muted-foreground">→</span>
          {tgtNode ? edgeLabel(tgtNode.data) : "?"}
        </div>
      </div>

      {lockToExpenseAmount ? (
        <div className="space-y-2 rounded-md border border-border bg-canvas p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Resolved Flow
          </p>
          <p className="text-sm text-foreground">
            {formatCurrency(edgeMonthly)}/mo in the selected month
          </p>
          <p className="text-[10px] leading-snug text-muted-foreground">
            {derivedPercent === null
              ? "A source-based percent will appear once the source has monthly flow."
              : `Currently ${derivedPercent.toFixed(1)}% of the source node's monthly flow.`}
          </p>
        </div>
      ) : (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="mode">Flow type</Label>
            <Select id="mode" {...register("mode")}>
              <option value="percent">Percent of upstream flow</option>
              <option value="dollar">Fixed dollar amount</option>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="value">
              {mode === "percent" ? "Percent (%)" : "Amount (USD)"}
            </Label>
            <Input
              id="value"
              type="number"
              step="0.01"
              min="0"
              {...register("value")}
            />
            {errors.value && (
              <p className="text-xs text-expense">{errors.value.message}</p>
            )}
          </div>
        </>
      )}

      {showFrequency && (
        <div className="space-y-1.5">
          <Label htmlFor="frequency">Frequency</Label>
          <Select id="frequency" {...register("frequency")}>
            {FREQUENCIES.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </Select>
          {errors.frequency && (
            <p className="text-xs text-expense">{errors.frequency.message}</p>
          )}
        </div>
      )}

      <div className="space-y-3 rounded-md border border-border bg-canvas p-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Active Period
          </p>
          <p className="mt-1 text-[10px] leading-snug text-muted-foreground">
            Leave blank to keep this edge active for all projected months.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="activeFrom">Active from (mo)</Label>
            <Input
              id="activeFrom"
              type="number"
              min="0"
              max="60"
              step="1"
              placeholder="0"
              {...register("activeFrom")}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="activeTo">Active until (mo)</Label>
            <Input
              id="activeTo"
              type="number"
              min="0"
              max="60"
              step="1"
              placeholder="∞"
              {...register("activeTo")}
            />
          </div>
        </div>
        {errors.activeTo && (
          <p className="text-xs text-expense">{errors.activeTo.message}</p>
        )}
      </div>

      {hint && (
        <p className="rounded-md border border-border bg-canvas p-2 text-xs leading-relaxed text-muted-foreground">
          {hint}
        </p>
      )}

      <div className="flex items-center justify-between pt-2">
        <Button type="submit" disabled={!isDirty}>
          Save Changes
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onDelete}
          aria-label="Delete edge"
        >
          <Trash2 className="h-4 w-4 text-expense" />
        </Button>
      </div>
    </form>
  );
}

function edgeLabel(data: FinanceNodeData): string {
  return data.label || data.kind;
}

function edgeHint(
  srcKind: string | undefined,
  tgtKind: string | undefined,
  mode: "percent" | "dollar"
): string | null {
  if (!srcKind || !tgtKind) return null;
  if (tgtKind === "expense") {
    return mode === "percent"
      ? "Explicit expenses resolve from their own amount and are shown as a share of the source node's monthly flow."
      : "This edge moves a fixed amount toward the expense.";
  }
  if (srcKind === "income" || srcKind === "account") {
    return mode === "percent"
      ? "This edge routes this percent of the source's monthly flow to the target."
      : "This edge moves a fixed amount at the chosen frequency from source to target.";
  }
  return null;
}

function typeOptions(kind: FinanceNodeData["kind"]): readonly string[] {
  if (kind === "income") return INCOME_TYPES;
  if (kind === "account") return ACCOUNT_TYPES;
  return EXPENSE_TYPES;
}

"use client";

import { useEffect } from "react";
import { Trash2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEditorStore } from "@/lib/store/editor";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Label } from "@/components/ui/Label";
import {
  ACCOUNT_TYPES,
  EXPENSE_TYPES,
  FREQUENCIES,
  INCOME_TYPES,
  type FinanceNodeData,
} from "@/lib/types";
import { nodeDataSchema } from "@/lib/validators";

export function PropertiesPanel() {
  const selectedId = useEditorStore((s) => s.selectedNodeId);
  const node = useEditorStore((s) =>
    s.nodes.find((n) => n.id === selectedId) ?? null
  );
  const updateNodeData = useEditorStore((s) => s.updateNodeData);
  const deleteNode = useEditorStore((s) => s.deleteNode);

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
            initial={node.data}
            onSubmit={(data) => updateNodeData(node.id, data)}
            onDelete={() => deleteNode(node.id)}
          />
        ) : (
          <p className="text-sm text-muted-foreground">
            Select a node to edit its properties.
          </p>
        )}
      </div>
    </aside>
  );
}

interface NodeFormProps {
  initial: FinanceNodeData;
  onSubmit: (data: FinanceNodeData) => void;
  onDelete: () => void;
}

function NodeForm({ initial, onSubmit, onDelete }: NodeFormProps) {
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

  return (
    <form
      onSubmit={handleSubmit((data) => {
        onSubmit(data);
        reset(data);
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

function typeOptions(kind: FinanceNodeData["kind"]): readonly string[] {
  if (kind === "income") return INCOME_TYPES;
  if (kind === "account") return ACCOUNT_TYPES;
  return EXPENSE_TYPES;
}

import { z } from "zod";
import {
  ACCOUNT_TYPES,
  EXPENSE_TYPES,
  FREQUENCIES,
  INCOME_TYPES,
} from "@/lib/types";

export const frequencySchema = z.enum(
  FREQUENCIES as [string, ...string[]]
);

export const incomeSchema = z.object({
  kind: z.literal("income"),
  label: z.string().min(1, "Label is required").max(64),
  type: z.enum(INCOME_TYPES as [string, ...string[]]),
  amount: z.coerce.number().min(0, "Must be ≥ 0"),
  frequency: frequencySchema,
});

export const accountSchema = z.object({
  kind: z.literal("account"),
  label: z.string().min(1, "Label is required").max(64),
  type: z.enum(ACCOUNT_TYPES as [string, ...string[]]),
  balance: z.coerce.number(),
  interestRate: z.coerce.number().min(0).max(100),
});

export const expenseSchema = z.object({
  kind: z.literal("expense"),
  label: z.string().min(1, "Label is required").max(64),
  type: z.enum(EXPENSE_TYPES as [string, ...string[]]),
  amount: z.coerce.number().min(0, "Must be ≥ 0"),
  frequency: frequencySchema,
});

export const nodeDataSchema = z.discriminatedUnion("kind", [
  incomeSchema,
  accountSchema,
  expenseSchema,
]);

export const positionSchema = z.object({
  x: z.number(),
  y: z.number(),
});

export const savedNodeSchema = z.object({
  id: z.string(),
  type: z.enum(["income", "account", "expense"]),
  position: positionSchema,
  data: nodeDataSchema,
});

export const flowEdgeDataSchema = z
  .object({
    mode: z.enum(["percent", "dollar"]),
    value: z.coerce.number().min(0),
    frequency: frequencySchema.optional(),
  })
  .superRefine((d, ctx) => {
    if (d.mode === "percent" && d.value > 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Percent must be ≤ 100",
        path: ["value"],
      });
    }
    if (d.mode === "dollar" && !d.frequency) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Frequency is required for dollar flows",
        path: ["frequency"],
      });
    }
  });

export const savedEdgeSchema = z.object({
  id: z.string(),
  source: z.string(),
  target: z.string(),
  sourceHandle: z.string().nullable().optional(),
  targetHandle: z.string().nullable().optional(),
  data: flowEdgeDataSchema.optional(),
});

export const savedStateSchema = z.object({
  version: z.literal(1),
  nodes: z.array(savedNodeSchema),
  edges: z.array(savedEdgeSchema),
});

export type SavedState = z.infer<typeof savedStateSchema>;

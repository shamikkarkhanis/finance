"use client";

import { create } from "zustand";
import {
  type Connection,
  type Edge,
  type EdgeChange,
  type Node,
  type NodeChange,
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
} from "reactflow";
import type {
  AccountData,
  ExpenseData,
  FinanceNodeData,
  FinanceNodeKind,
  FlowEdgeData,
  IncomeData,
} from "@/lib/types";
import {
  DEFAULT_ACCOUNT_TO_ACCOUNT_EDGE,
  DEFAULT_ACCOUNT_TO_EXPENSE_EDGE,
  DEFAULT_EXPENSE_TO_EXPENSE_EDGE,
  DEFAULT_INCOME_TO_ACCOUNT_EDGE,
  DEFAULT_INCOME_TO_EXPENSE_EDGE,
} from "@/lib/types";
import { savedStateSchema, type SavedState } from "@/lib/validators";

const STORAGE_KEY = "finance-editor-state-v1";
const SAVE_DEBOUNCE_MS = 2000;

export type FinanceNode = Node<FinanceNodeData> & { type: FinanceNodeKind };

export const MAX_PROJECTED_MONTHS = 60;

export type FlowEdge = Edge<FlowEdgeData>;

interface EditorState {
  nodes: FinanceNode[];
  edges: FlowEdge[];
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  hydrated: boolean;
  lastSavedAt: number | null;
  projectedMonth: number;

  hydrate: () => void;
  onNodesChange: (changes: NodeChange[]) => void;
  onEdgesChange: (changes: EdgeChange[]) => void;
  onConnect: (connection: Connection) => { ok: boolean; error?: string };
  addNode: (kind: FinanceNodeKind, position?: { x: number; y: number }) => void;
  updateNodeData: (id: string, data: FinanceNodeData) => void;
  updateEdgeData: (id: string, data: FlowEdgeData) => void;
  selectNode: (id: string | null) => void;
  selectEdge: (id: string | null) => void;
  deleteNode: (id: string) => void;
  deleteEdge: (id: string) => void;
  clear: () => void;
  save: () => void;
  exportJson: () => string;
  importJson: (json: string) => { ok: boolean; error?: string };
  setProjectedMonth: (month: number) => void;
}

function defaultEdgeDataFor(
  srcKind: FinanceNodeKind,
  tgtKind: FinanceNodeKind
): FlowEdgeData {
  if (srcKind === "income" && tgtKind === "account")
    return { ...DEFAULT_INCOME_TO_ACCOUNT_EDGE };
  if (srcKind === "income" && tgtKind === "expense")
    return { ...DEFAULT_INCOME_TO_EXPENSE_EDGE };
  if (srcKind === "account" && tgtKind === "expense")
    return { ...DEFAULT_ACCOUNT_TO_EXPENSE_EDGE };
  if (srcKind === "expense" && tgtKind === "expense")
    return { ...DEFAULT_EXPENSE_TO_EXPENSE_EDGE };
  return { ...DEFAULT_ACCOUNT_TO_ACCOUNT_EDGE };
}

type LegacyRangeCarrier = {
  activeFrom?: number;
  activeTo?: number;
};

function mergeActiveRange(
  ...ranges: Array<LegacyRangeCarrier | undefined>
): Pick<FlowEdgeData, "activeFrom" | "activeTo"> {
  let activeFrom: number | undefined;
  let activeTo: number | undefined;

  for (const range of ranges) {
    if (!range) continue;
    if (range.activeFrom !== undefined) {
      activeFrom =
        activeFrom === undefined
          ? range.activeFrom
          : Math.max(activeFrom, range.activeFrom);
    }
    if (range.activeTo !== undefined) {
      activeTo =
        activeTo === undefined
          ? range.activeTo
          : Math.min(activeTo, range.activeTo);
    }
  }

  return {
    ...(activeFrom !== undefined ? { activeFrom } : {}),
    ...(activeTo !== undefined ? { activeTo } : {}),
  };
}

function stripLegacyNodeRange(data: FinanceNodeData): FinanceNodeData {
  if (data.kind === "account") return data;
  const { activeFrom: _activeFrom, activeTo: _activeTo, ...rest } =
    data as FinanceNodeData & LegacyRangeCarrier;
  return rest as FinanceNodeData;
}

function normalizeImportedState(raw: unknown): SavedState | null {
  if (!raw || typeof raw !== "object") return null;

  const payload = raw as {
    version?: unknown;
    nodes?: Array<{
      id?: unknown;
      type?: unknown;
      position?: unknown;
      data?: FinanceNodeData & LegacyRangeCarrier;
    }>;
    edges?: Array<{
      id?: unknown;
      source?: unknown;
      target?: unknown;
      sourceHandle?: unknown;
      targetHandle?: unknown;
      data?: FlowEdgeData;
    }>;
  };

  const nodes = Array.isArray(payload.nodes) ? payload.nodes : [];
  const edges = Array.isArray(payload.edges) ? payload.edges : [];
  const nodeById = new Map(
    nodes
      .filter((node): node is NonNullable<typeof node> & { id: string; data: FinanceNodeData & LegacyRangeCarrier } =>
        typeof node?.id === "string" && !!node.data
      )
      .map((node) => [node.id, node.data])
  );

  return {
    version: payload.version === 1 ? 1 : 1,
    nodes: nodes.map((node) => ({
      ...node,
      data: stripLegacyNodeRange(node.data as FinanceNodeData),
    })) as SavedState["nodes"],
    edges: edges.map((edge) => {
      const src = nodeById.get(edge.source as string);
      const tgt = nodeById.get(edge.target as string);
      const legacyRange = mergeActiveRange(
        src?.kind === "income" || src?.kind === "expense" ? src : undefined,
        tgt?.kind === "expense" ? tgt : undefined
      );

      return {
        ...edge,
        data: {
          ...(edge.data ?? {}),
          ...legacyRange,
        },
      };
    }) as SavedState["edges"],
  };
}

function defaultDataFor(kind: FinanceNodeKind): FinanceNodeData {
  if (kind === "income") {
    const d: IncomeData = {
      kind: "income",
      label: "New income",
      type: "salary",
      amount: 0,
      frequency: "monthly",
    };
    return d;
  }
  if (kind === "account") {
    const d: AccountData = {
      kind: "account",
      label: "New account",
      type: "checking",
      balance: 0,
      interestRate: 0,
      goal: 0,
      overflowAccountId: undefined,
    };
    return d;
  }
  const d: ExpenseData = {
    kind: "expense",
    label: "New expense",
    type: "other",
    amount: 0,
    frequency: "monthly",
  };
  return d;
}

function makeId(kind: FinanceNodeKind): string {
  return `${kind}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36)}`;
}

// BFS to detect if adding source->target would create a cycle.
function wouldCreateCycle(
  edges: Edge[],
  source: string,
  target: string
): boolean {
  if (source === target) return true;
  const adjacency = new Map<string, string[]>();
  for (const e of edges) {
    if (!adjacency.has(e.source)) adjacency.set(e.source, []);
    adjacency.get(e.source)!.push(e.target);
  }
  const stack = [target];
  const seen = new Set<string>();
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur === source) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    const nexts = adjacency.get(cur);
    if (nexts) stack.push(...nexts);
  }
  return false;
}

function validateConnection(
  nodes: FinanceNode[],
  edges: Edge[],
  connection: Connection
): { ok: boolean; error?: string } {
  const { source, target } = connection;
  if (!source || !target) return { ok: false, error: "Invalid connection" };
  if (source === target) return { ok: false, error: "Cannot connect node to itself" };

  const srcNode = nodes.find((n) => n.id === source);
  const tgtNode = nodes.find((n) => n.id === target);
  if (!srcNode || !tgtNode) return { ok: false, error: "Node not found" };

  const srcKind = srcNode.type;
  const tgtKind = tgtNode.type;

  const allowed: Array<[FinanceNodeKind, FinanceNodeKind]> = [
    ["income", "account"],
    ["income", "expense"],
    ["account", "expense"],
    ["account", "account"],
    ["expense", "expense"],
  ];
  const ok = allowed.some(([s, t]) => s === srcKind && t === tgtKind);
  if (!ok) {
    return {
      ok: false,
      error: `Cannot connect ${srcKind} → ${tgtKind}`,
    };
  }

  const duplicate = edges.some(
    (e) => e.source === source && e.target === target
  );
  if (duplicate) return { ok: false, error: "Connection already exists" };

  if (wouldCreateCycle(edges, source, target)) {
    return { ok: false, error: "Would create a cycle" };
  }

  return { ok: true };
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleSave(get: () => EditorState) {
  if (typeof window === "undefined") return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    get().save();
  }, SAVE_DEBOUNCE_MS);
}

export const useEditorStore = create<EditorState>((set, get) => ({
  nodes: [],
  edges: [],
  selectedNodeId: null,
  selectedEdgeId: null,
  hydrated: false,
  lastSavedAt: null,
  projectedMonth: 0,

  hydrate: () => {
    if (typeof window === "undefined") return;
    if (get().hydrated) return;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = normalizeImportedState(JSON.parse(raw));
        const result = savedStateSchema.safeParse(parsed);
        if (result.success) {
          const { nodes, edges } = result.data;
          const hydratedEdges: FlowEdge[] = edges.map((e) => {
            if (e.data) return e as FlowEdge;
            // Backfill missing edge data using the source/target kinds.
            const srcNode = nodes.find((n) => n.id === e.source);
            const tgtNode = nodes.find((n) => n.id === e.target);
            if (!srcNode || !tgtNode) return e as FlowEdge;
            return {
              ...e,
              data: defaultEdgeDataFor(
                srcNode.type as FinanceNodeKind,
                tgtNode.type as FinanceNodeKind
              ),
            } as FlowEdge;
          });
          set({
            nodes: nodes as FinanceNode[],
            edges: hydratedEdges,
            hydrated: true,
          });
          return;
        }
      }
    } catch {
      // fall through — treat as fresh
    }
    set({ hydrated: true });
  },

  onNodesChange: (changes) => {
    set({ nodes: applyNodeChanges(changes, get().nodes) as FinanceNode[] });
    scheduleSave(get);
  },

  onEdgesChange: (changes) => {
    set({ edges: applyEdgeChanges(changes, get().edges) as FlowEdge[] });
    scheduleSave(get);
  },

  onConnect: (connection) => {
    const { nodes, edges } = get();
    const check = validateConnection(nodes, edges, connection);
    if (!check.ok) return check;
    const srcNode = nodes.find((n) => n.id === connection.source)!;
    const tgtNode = nodes.find((n) => n.id === connection.target)!;
    const data = defaultEdgeDataFor(srcNode.type, tgtNode.type);
    set({
      edges: addEdge(
        { ...connection, animated: true, data },
        edges
      ) as FlowEdge[],
    });
    scheduleSave(get);
    return { ok: true };
  },

  addNode: (kind, position) => {
    const id = makeId(kind);
    const pos = position ?? {
      x: 120 + Math.random() * 400,
      y: 120 + Math.random() * 300,
    };
    const node: FinanceNode = {
      id,
      type: kind,
      position: pos,
      data: defaultDataFor(kind),
    };
    set({ nodes: [...get().nodes, node], selectedNodeId: id });
    scheduleSave(get);
  },

  updateNodeData: (id, data) => {
    set({
      nodes: get().nodes.map((n) =>
        n.id === id ? ({ ...n, data } as FinanceNode) : n
      ),
    });
    scheduleSave(get);
  },

  updateEdgeData: (id, data) => {
    set({
      edges: get().edges.map((e) =>
        e.id === id ? ({ ...e, data } as FlowEdge) : e
      ),
    });
    scheduleSave(get);
  },

  selectNode: (id) =>
    set({ selectedNodeId: id, selectedEdgeId: id ? null : get().selectedEdgeId }),

  selectEdge: (id) =>
    set({ selectedEdgeId: id, selectedNodeId: id ? null : get().selectedNodeId }),

  deleteNode: (id) => {
    set({
      nodes: get().nodes.filter((n) => n.id !== id),
      edges: get().edges.filter((e) => e.source !== id && e.target !== id),
      selectedNodeId: get().selectedNodeId === id ? null : get().selectedNodeId,
    });
    scheduleSave(get);
  },

  deleteEdge: (id) => {
    set({
      edges: get().edges.filter((e) => e.id !== id),
      selectedEdgeId: get().selectedEdgeId === id ? null : get().selectedEdgeId,
    });
    scheduleSave(get);
  },

  clear: () => {
    set({ nodes: [], edges: [], selectedNodeId: null, selectedEdgeId: null });
    scheduleSave(get);
  },

  save: () => {
    if (typeof window === "undefined") return;
    const { nodes, edges } = get();
    const payload: SavedState = {
      version: 1,
      nodes: nodes.map((n) => ({
        id: n.id,
        type: n.type,
        position: n.position,
        data: n.data,
      })),
      edges: edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: e.sourceHandle ?? null,
        targetHandle: e.targetHandle ?? null,
        data: e.data,
      })),
    };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      set({ lastSavedAt: Date.now() });
    } catch {
      // storage may be full or blocked — silently ignore
    }
  },

  exportJson: () => {
    const { nodes, edges } = get();
    const payload: SavedState = {
      version: 1,
      nodes: nodes.map((n) => ({
        id: n.id,
        type: n.type,
        position: n.position,
        data: n.data,
      })),
      edges: edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: e.sourceHandle ?? null,
        targetHandle: e.targetHandle ?? null,
        data: e.data,
      })),
    };
    return JSON.stringify(payload, null, 2);
  },

  setProjectedMonth: (month) => {
    const clamped = Math.max(0, Math.min(MAX_PROJECTED_MONTHS, Math.round(month)));
    set({ projectedMonth: clamped });
  },

  importJson: (json) => {
    try {
      const parsed = normalizeImportedState(JSON.parse(json));
      const result = savedStateSchema.safeParse(parsed);
      if (!result.success) {
        return { ok: false, error: "Invalid file format" };
      }
      const importedEdges: FlowEdge[] = result.data.edges.map((e) => {
        if (e.data) return e as FlowEdge;
        const srcNode = result.data.nodes.find((n) => n.id === e.source);
        const tgtNode = result.data.nodes.find((n) => n.id === e.target);
        if (!srcNode || !tgtNode) return e as FlowEdge;
        return {
          ...e,
          data: defaultEdgeDataFor(
            srcNode.type as FinanceNodeKind,
            tgtNode.type as FinanceNodeKind
          ),
        } as FlowEdge;
      });
      set({
        nodes: result.data.nodes as FinanceNode[],
        edges: importedEdges,
        selectedNodeId: null,
        selectedEdgeId: null,
      });
      scheduleSave(get);
      return { ok: true };
    } catch {
      return { ok: false, error: "Could not parse JSON" };
    }
  },
}));

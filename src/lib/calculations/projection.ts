import Decimal from "decimal.js";
import type { FinanceNode, FlowEdge } from "@/lib/store/editor";
import type { AccountData, ExpenseData, FlowEdgeData, IncomeData } from "@/lib/types";
import { isActiveAt } from "@/lib/types";
import { toMonthly } from "./index";

const ACCOUNT_PALETTE = [
  "hsl(213 90% 60%)",
  "hsl(142 70% 50%)",
  "hsl(45 90% 55%)",
  "hsl(280 70% 65%)",
  "hsl(180 65% 55%)",
  "hsl(25 85% 60%)",
];

export interface ProjectionAccountSeries {
  label: string;
  color: string;
  balances: number[];
}

export interface ProjectionSeries {
  months: Date[];
  perAccount: Record<string, ProjectionAccountSeries>;
  total: number[];
  /** Monthly-dollar throughput for each edge (absolute $, monthly-equivalent). */
  edgeFlows: Record<string, number>;
  /** Monthly-dollar throughput per node (for debugging / display). */
  nodeThroughput: Record<string, number>;
  meta: {
    horizonMonths: number;
    accountCount: number;
  };
}

/**
 * Convert an edge's flow config into a monthly-equivalent dollar amount.
 *
 * - percent: (value/100) × sourceMonthly
 * - dollar: toMonthly(value, edge.frequency ?? "monthly")
 */
function edgeMonthlyDraw(edge: FlowEdgeData, sourceMonthly: Decimal): Decimal {
  if (edge.mode === "percent") {
    return sourceMonthly.mul(new Decimal(edge.value).div(100));
  }
  return toMonthly(edge.value, edge.frequency ?? "monthly");
}

function isExplicitExpenseNode(
  node: FinanceNode | undefined
): node is FinanceNode & { data: ExpenseData } {
  return !!node && node.data.kind === "expense" && node.data.amount > 0;
}

/**
 * Project account balances forward using a pipe/flow model.
 *
 * Model:
 *   • Every node has a monthly throughput.
 *     - income: toMonthly(amount, frequency).
 *     - explicit expense (amount > 0): toMonthly(amount, frequency).
 *     - router expense (amount == 0): equals the sum of its inflows, so it
 *       acts purely as a splitter (e.g. "Taxes" that routes withholdings
 *       into Federal/State).
 *     - account: not used as a throughput basis directly — accounts
 *       accumulate (inflow − outflow) per month rather than pass through.
 *   • Every outgoing edge draws a share of its source's throughput.
 *     Percent edges scale with throughput; dollar edges are absolute.
 *   • An edge terminating on an account increases that account's monthlyNet.
 *   • An edge originating from an account decreases that account's monthlyNet.
 *   • An edge from income/expense to another expense has no direct effect on
 *     any account — the money was already debited at the source (for an
 *     account→expense edge upstream) or is "unbooked" (for an
 *     income→expense edge representing withholding).
 *   • Every percent edge is "% of the source's gross throughput" — edges do
 *     not compete for a shrinking pool. To model pre-tax withholding, a
 *     user wires income → Taxes at 30% and income → Checking at 70%; the
 *     percentages are explicit and unambiguous.
 *
 * Order per month: flows first (applied as monthlyNet to each account),
 * then interest at the effective monthly rate (1 + APY/100)^(1/12) - 1.
 */
export function projectBalances(
  nodes: FinanceNode[],
  edges: FlowEdge[],
  horizonMonths: number
): ProjectionSeries {
  const accounts = nodes.filter(
    (n): n is FinanceNode & { data: AccountData } => n.data.kind === "account"
  );
  const incomes = nodes.filter(
    (n): n is FinanceNode & { data: IncomeData } => n.data.kind === "income"
  );
  const expenses = nodes.filter(
    (n): n is FinanceNode & { data: ExpenseData } => n.data.kind === "expense"
  );

  const nodeKind = new Map<string, "income" | "account" | "expense">();
  for (const n of nodes) nodeKind.set(n.id, n.data.kind);
  const accountById = new Map(accounts.map((account) => [account.id, account]));

  const outgoing = new Map<string, FlowEdge[]>();
  const incoming = new Map<string, FlowEdge[]>();
  for (const e of edges) {
    if (!e.data) continue;
    if (!outgoing.has(e.source)) outgoing.set(e.source, []);
    outgoing.get(e.source)!.push(e);
    if (!incoming.has(e.target)) incoming.set(e.target, []);
    incoming.get(e.target)!.push(e);
  }

  // Topological order. The graph is acyclic by construction (validated at
  // connect time). Kahn's algorithm over all configured edges.
  const indeg = new Map<string, number>();
  for (const n of nodes) indeg.set(n.id, 0);
  for (const e of edges) {
    if (!e.data) continue;
    indeg.set(e.target, (indeg.get(e.target) ?? 0) + 1);
  }
  const queue: string[] = [];
  for (const [id, d] of indeg) if (d === 0) queue.push(id);
  const topo: string[] = [];
  while (queue.length) {
    const id = queue.shift()!;
    topo.push(id);
    for (const e of outgoing.get(id) ?? []) {
      const next = (indeg.get(e.target) ?? 0) - 1;
      indeg.set(e.target, next);
      if (next === 0) queue.push(e.target);
    }
  }

  // Pre-index nodes by id for fast lookup inside the per-month loop.
  const nodeById = new Map<string, FinanceNode>();
  for (const n of nodes) nodeById.set(n.id, n);

  // Compute throughput, edge flows, and monthlyNet for a single month,
  // gating contributions from inactive income/expense nodes.
  function computeNets(month: number): {
    throughput: Map<string, Decimal>;
    edgeFlow: Map<string, Decimal>;
    monthlyNet: Map<string, Decimal>;
  } {
    const throughput = new Map<string, Decimal>();
    for (const n of nodes) throughput.set(n.id, new Decimal(0));

    // Base throughput per node (before any upstream routing effects).
    for (const inc of incomes) {
      throughput.set(inc.id, toMonthly(inc.data.amount, inc.data.frequency));
    }
    // Router expenses start at 0 and accumulate their inflows during the pass.
    // Explicit expenses keep their toMonthly value (when active).
    for (const exp of expenses) {
      if (exp.data.amount > 0) {
        throughput.set(exp.id, toMonthly(exp.data.amount, exp.data.frequency));
      }
    }

    const edgeFlow = new Map<string, Decimal>();
    const monthlyNet = new Map<string, Decimal>();
    for (const a of accounts) monthlyNet.set(a.id, new Decimal(0));

    for (const nodeId of topo) {
      const kind = nodeKind.get(nodeId);
      if (!kind) continue;
      const srcNode = nodeById.get(nodeId);
      if (!srcNode) continue;

      const outs = outgoing.get(nodeId) ?? [];
      for (const e of outs) {
        if (!e.data) continue;
        if (!isActiveAt(e.data.activeFrom, e.data.activeTo, month)) {
          edgeFlow.set(e.id, new Decimal(0));
          continue;
        }
        const tgtKind = nodeKind.get(e.target);
        const tgtNode = nodeById.get(e.target);

        const srcMonthly = throughput.get(nodeId) ?? new Decimal(0);

        // Explicit expense targets consume their own monthly amount. The edge
        // is interpreted as "this expense is this share of its source" rather
        // than "this source covers this share of the expense."
        const draw = isExplicitExpenseNode(tgtNode)
          ? throughput.get(e.target) ?? new Decimal(0)
          : edgeMonthlyDraw(e.data, srcMonthly);
        edgeFlow.set(e.id, draw);

        // Account book-keeping.
        if (tgtKind === "account") {
          throughput.set(
            e.target,
            (throughput.get(e.target) ?? new Decimal(0)).plus(draw)
          );
          monthlyNet.set(
            e.target,
            (monthlyNet.get(e.target) ?? new Decimal(0)).plus(draw)
          );
        }
        if (kind === "account") {
          monthlyNet.set(
            nodeId,
            (monthlyNet.get(nodeId) ?? new Decimal(0)).minus(draw)
          );
        }

        // Router expense accumulation — its inflows become its throughput,
        // which its own outgoing edges will reference when they evaluate
        // (topological order guarantees this happens before).
        if (
          tgtNode &&
          tgtNode.data.kind === "expense" &&
          tgtNode.data.amount === 0
        ) {
          throughput.set(
            e.target,
            (throughput.get(e.target) ?? new Decimal(0)).plus(draw)
          );
        }
      }
    }

    return { throughput, edgeFlow, monthlyNet };
  }

  // Effective monthly interest rate per account.
  const monthlyRate = new Map<string, Decimal>();
  for (const a of accounts) {
    const annual = new Decimal(a.data.interestRate).div(100);
    const m = annual.plus(1).pow(new Decimal(1).div(12)).minus(1);
    monthlyRate.set(a.id, m);
  }
  const onePlusRate = new Map<string, Decimal>();
  for (const [id, r] of monthlyRate) onePlusRate.set(id, r.plus(1));

  const overflowTargets = new Map<string, string>();
  for (const account of accounts) {
    const targetId = account.data.overflowAccountId;
    if (!targetId || targetId === account.id) continue;
    const isConnected = edges.some(
      (edge) =>
        edge.source === account.id &&
        edge.target === targetId &&
        nodeKind.get(edge.source) === "account" &&
        nodeKind.get(edge.target) === "account"
    );
    if (!isConnected || !accountById.has(targetId)) continue;
    overflowTargets.set(account.id, targetId);
  }

  // Month axis.
  const now = new Date();
  const base = new Date(now.getFullYear(), now.getMonth(), 1);
  const months: Date[] = [];
  for (let t = 0; t <= horizonMonths; t++) {
    months.push(new Date(base.getFullYear(), base.getMonth() + t, 1));
  }

  // Running balances per account.
  const running = new Map<string, Decimal>();
  const perAccount: Record<string, ProjectionAccountSeries> = {};
  accounts.forEach((a, idx) => {
    running.set(a.id, new Decimal(a.data.balance));
    perAccount[a.id] = {
      label: a.data.label,
      color: ACCOUNT_PALETTE[idx % ACCOUNT_PALETTE.length],
      balances: new Array(horizonMonths + 1),
    };
    perAccount[a.id].balances[0] = a.data.balance;
  });

  // Per-month loop: recompute net flows (gating inactive nodes), advance
  // balances by net + interest. Capture the cursor-month flows for display.
  let cursorThroughput: Map<string, Decimal> = new Map();
  let cursorEdgeFlow: Map<string, Decimal> = new Map();
  for (let t = 1; t <= horizonMonths; t++) {
    const { monthlyNet, throughput, edgeFlow } = computeNets(t);
    const balancesBeforeInterest = new Map<string, Decimal>();
    for (const a of accounts) {
      const net = monthlyNet.get(a.id) ?? new Decimal(0);
      balancesBeforeInterest.set(
        a.id,
        (running.get(a.id) ?? new Decimal(0)).plus(net)
      );
    }

    for (const a of accounts) {
      const goal = new Decimal(a.data.goal);
      if (goal.lte(0)) continue;
      const targetId = overflowTargets.get(a.id);
      if (!targetId) continue;
      const current = balancesBeforeInterest.get(a.id) ?? new Decimal(0);
      const excess = current.minus(goal);
      if (excess.lte(0)) continue;
      balancesBeforeInterest.set(a.id, current.minus(excess));
      balancesBeforeInterest.set(
        targetId,
        (balancesBeforeInterest.get(targetId) ?? new Decimal(0)).plus(excess)
      );
    }

    for (const a of accounts) {
      const rate = onePlusRate.get(a.id) ?? new Decimal(1);
      const next = (balancesBeforeInterest.get(a.id) ?? new Decimal(0)).mul(rate);
      running.set(a.id, next);
      perAccount[a.id].balances[t] = next.toNumber();
    }
    if (t === horizonMonths) {
      cursorThroughput = throughput;
      cursorEdgeFlow = edgeFlow;
    }
  }

  // If horizonMonths is 0, compute a cursor snapshot at month 0 so that
  // edge labels and throughput overlays reflect the "now" state.
  if (horizonMonths === 0) {
    const snap = computeNets(0);
    cursorThroughput = snap.throughput;
    cursorEdgeFlow = snap.edgeFlow;
  }

  const total: number[] = new Array(horizonMonths + 1).fill(0);
  for (const id of Object.keys(perAccount)) {
    const bal = perAccount[id].balances;
    for (let t = 0; t <= horizonMonths; t++) total[t] += bal[t];
  }

  const edgeFlows: Record<string, number> = {};
  for (const [id, d] of cursorEdgeFlow) edgeFlows[id] = d.toNumber();

  const nodeThroughput: Record<string, number> = {};
  for (const [id, d] of cursorThroughput) nodeThroughput[id] = d.toNumber();

  return {
    months,
    perAccount,
    total,
    edgeFlows,
    nodeThroughput,
    meta: {
      horizonMonths,
      accountCount: accounts.length,
    },
  };
}

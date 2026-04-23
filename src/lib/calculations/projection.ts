import Decimal from "decimal.js";
import type { FinanceNode, FlowEdge } from "@/lib/store/editor";
import type { AccountData, ExpenseData, FlowEdgeData, IncomeData } from "@/lib/types";
import { toMonthly } from "./index";

/**
 * Palette of account line colors, cycled by account index.
 */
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
  /** Monthly-dollar flow routed through each edge (absolute $, monthly-equivalent). */
  edgeFlows: Record<string, number>;
  meta: {
    horizonMonths: number;
    accountCount: number;
  };
}

/**
 * Convert an edge's flow config into a monthly-equivalent dollar amount,
 * given the source's monthly throughput.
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

/**
 * Project account balances forward month-by-month using a flow-routing model.
 *
 * Pipeline:
 *   1. Compute each income's monthly throughput from (amount, frequency).
 *   2. Topologically walk income → accounts → accounts → expenses.
 *   3. For each node, sum inflows from upstream edges. For each outgoing
 *      edge, compute what it routes (percent of throughput, or a fixed
 *      monthly-equivalent dollar amount).
 *   4. Accounts retain (inflow - sum of outflows). Compound interest is
 *      applied monthly using the effective monthly rate (1+APY)^(1/12)-1.
 *
 * Expense edges represent a draw *against* the expense's cost
 * (toMonthly(amount, frequency)). A percent-mode edge into an expense takes
 * that share of the expense's cost from the source account. A dollar-mode
 * edge debits the source a fixed monthly-equivalent amount (which may or may
 * not cover the full cost).
 *
 * Order per month: flows first, then interest.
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

  // Group edges by source node for topological flow.
  const outgoing = new Map<string, FlowEdge[]>();
  const incoming = new Map<string, FlowEdge[]>();
  for (const e of edges) {
    if (!e.data) continue; // skip un-configured edges
    if (!outgoing.has(e.source)) outgoing.set(e.source, []);
    outgoing.get(e.source)!.push(e);
    if (!incoming.has(e.target)) incoming.set(e.target, []);
    incoming.get(e.target)!.push(e);
  }

  // Topological order: income → accounts (DAG via acyclicity) → expenses.
  // We already know the graph is acyclic (enforced at connect time) among
  // non-expense nodes, so a straightforward Kahn's algorithm works.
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

  // Monthly throughput per node:
  //  - income: its monthly amount
  //  - account: sum of inflows routed in from upstream edges
  //  - expense: its monthly cost (used as the basis for percent edges drawing
  //    into it)
  const throughput = new Map<string, Decimal>();
  for (const n of nodes) throughput.set(n.id, new Decimal(0));

  for (const inc of incomes) {
    throughput.set(inc.id, toMonthly(inc.data.amount, inc.data.frequency));
  }
  for (const exp of expenses) {
    throughput.set(exp.id, toMonthly(exp.data.amount, exp.data.frequency));
  }

  // Edge flow is how many $/month this edge actually transports.
  const edgeFlow = new Map<string, Decimal>();

  // First pass: determine each edge's draw. For expense edges, the "source
  // monthly" used for percent is the *expense's* monthly cost (i.e. the
  // share of the expense that this account pays). For all other edges, the
  // "source monthly" is the source node's throughput.
  //
  // We must compute flows in topological order so that account inflows are
  // known before account outflows.
  const monthlyNet = new Map<string, Decimal>();
  for (const a of accounts) monthlyNet.set(a.id, new Decimal(0));

  for (const nodeId of topo) {
    const kind = nodeKind.get(nodeId);
    if (!kind) continue;
    const outs = outgoing.get(nodeId) ?? [];

    for (const e of outs) {
      if (!e.data) continue;
      const tgtKind = nodeKind.get(e.target);
      let draw: Decimal;

      if (tgtKind === "expense") {
        // Draw is against the expense's cost, not the source's throughput.
        const expenseMonthly = throughput.get(e.target) ?? new Decimal(0);
        draw = edgeMonthlyDraw(e.data, expenseMonthly);
      } else {
        // Draw routes a share of the source's throughput to the target.
        const sourceMonthly = throughput.get(nodeId) ?? new Decimal(0);
        draw = edgeMonthlyDraw(e.data, sourceMonthly);
      }

      edgeFlow.set(e.id, draw);

      // Book-keeping: add inflow to target if target is an account; add
      // outflow from source if source is an account.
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
    }
  }

  // Effective monthly interest rate per account.
  const monthlyRate = new Map<string, Decimal>();
  for (const a of accounts) {
    const annual = new Decimal(a.data.interestRate).div(100);
    const m = annual.plus(1).pow(new Decimal(1).div(12)).minus(1);
    monthlyRate.set(a.id, m);
  }

  // Month axis.
  const now = new Date();
  const base = new Date(now.getFullYear(), now.getMonth(), 1);
  const months: Date[] = [];
  for (let t = 0; t <= horizonMonths; t++) {
    months.push(new Date(base.getFullYear(), base.getMonth() + t, 1));
  }

  // Project balances.
  const perAccount: Record<string, ProjectionAccountSeries> = {};
  accounts.forEach((a, idx) => {
    const balances: number[] = new Array(horizonMonths + 1);
    let balance = new Decimal(a.data.balance);
    balances[0] = balance.toNumber();
    const net = monthlyNet.get(a.id) ?? new Decimal(0);
    const rate = monthlyRate.get(a.id) ?? new Decimal(0);
    const onePlusRate = rate.plus(1);
    for (let t = 1; t <= horizonMonths; t++) {
      balance = balance.plus(net).mul(onePlusRate);
      balances[t] = balance.toNumber();
    }
    perAccount[a.id] = {
      label: a.data.label,
      color: ACCOUNT_PALETTE[idx % ACCOUNT_PALETTE.length],
      balances,
    };
  });

  const total: number[] = new Array(horizonMonths + 1).fill(0);
  for (const id of Object.keys(perAccount)) {
    const bal = perAccount[id].balances;
    for (let t = 0; t <= horizonMonths; t++) total[t] += bal[t];
  }

  const edgeFlows: Record<string, number> = {};
  for (const [id, d] of edgeFlow) edgeFlows[id] = d.toNumber();

  return {
    months,
    perAccount,
    total,
    edgeFlows,
    meta: {
      horizonMonths,
      accountCount: accounts.length,
    },
  };
}

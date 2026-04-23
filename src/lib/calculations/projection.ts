import Decimal from "decimal.js";
import type { FinanceNode, FlowEdge } from "@/lib/store/editor";
import type { AccountData, ExpenseData, FlowEdgeData, IncomeData } from "@/lib/types";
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

  // Base throughput per node (before any upstream routing effects).
  const throughput = new Map<string, Decimal>();
  for (const n of nodes) throughput.set(n.id, new Decimal(0));
  for (const inc of incomes) {
    throughput.set(inc.id, toMonthly(inc.data.amount, inc.data.frequency));
  }
  // Router expenses start at 0 and accumulate their inflows during the pass.
  // Explicit expenses keep their toMonthly value.
  for (const exp of expenses) {
    if (exp.data.amount > 0) {
      throughput.set(exp.id, toMonthly(exp.data.amount, exp.data.frequency));
    } else {
      throughput.set(exp.id, new Decimal(0));
    }
  }

  const edgeFlow = new Map<string, Decimal>();
  const monthlyNet = new Map<string, Decimal>();
  for (const a of accounts) monthlyNet.set(a.id, new Decimal(0));

  for (const nodeId of topo) {
    const kind = nodeKind.get(nodeId);
    if (!kind) continue;
    const outs = outgoing.get(nodeId) ?? [];

    for (const e of outs) {
      if (!e.data) continue;
      const tgtKind = nodeKind.get(e.target);

      // Determine the basis for percent edges.
      //   • edges into an account: basis = source throughput.
      //   • edges into a router expense (amount=0): basis = source throughput.
      //   • edges into an explicit expense: basis = that expense's cost.
      //   • edges out of an expense (into another expense): basis = source
      //     expense's throughput.
      let basisMonthly: Decimal;
      if (tgtKind === "expense") {
        const tgtNode = nodes.find((n) => n.id === e.target);
        const isRouter =
          tgtNode && tgtNode.data.kind === "expense" && tgtNode.data.amount === 0;
        basisMonthly = isRouter
          ? throughput.get(nodeId) ?? new Decimal(0)
          : throughput.get(e.target) ?? new Decimal(0);
      } else {
        basisMonthly = throughput.get(nodeId) ?? new Decimal(0);
      }

      const draw = edgeMonthlyDraw(e.data, basisMonthly);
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
      if (tgtKind === "expense") {
        const tgtNode = nodes.find((n) => n.id === e.target);
        if (tgtNode && tgtNode.data.kind === "expense" && tgtNode.data.amount === 0) {
          throughput.set(
            e.target,
            (throughput.get(e.target) ?? new Decimal(0)).plus(draw)
          );
        }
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

  const nodeThroughput: Record<string, number> = {};
  for (const [id, d] of throughput) nodeThroughput[id] = d.toNumber();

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

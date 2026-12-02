// Farm-plan generator: deterministic, concrete, costed plans.
//
// Every ranked protocol gets a plan built from its own snapshot fields --
// name, category, chains, TVL -- never from a hand-kept list of names. A
// plan is a sequence of steps drawn from a shared template bank (below),
// chosen by the protocol's category playbook. Each step names what to do,
// what it costs in gas/fees, and how long it takes; the plan totals the
// cost and the hours, and scores the farm in expected dollars per hour:
//
//   expected_farmer_value = implied_value * launch_odds * 0.000025
//   usd_per_hour = expected_farmer_value / farm_hours
//
// The 0.0025% farmer share is an explicit, stated assumption: a 5%
// airdrop pool split among about 2,000 farmers. One farmer's slice of a
// launch is unknowable from the snapshot, so the board shows the
// assumption next to the number instead of hiding it. Verdict bands:
//
//   >= $50/h Strong | $10-50/h Worth it | $2-10/h Marginal | < $2/h Skip
//
// Gas tiers are rough per-transaction estimates by chain, labelled "est."
// on the board. Deposit sizes are test sizes scaled to the protocol's TVL,
// not recommendations to ape in: the first step of every plan is a check
// that the protocol still records no token and a warning to keep the farm
// wallet separate from everything else.

// Transactions and minutes per template: fixed per template by design, so
// the browser page can derive a step's gas and time from its template
// reference and the farm chain alone, and the dashboard payload stays
// small. The same literal lists live in dashboard/app.js; scripts/check.mjs
// verifies the two copies agree.

// __FARM_NUMBERS_BEGIN__
export const TXS_PER_TEMPLATE: number[] = [0, 1, 1, 3, 2, 3, 2, 3, 2, 1, 1, 2, 2, 2, 1, 1, 2, 2, 2, 1, 1, 4, 3, 1, 1, 1, 0, 2, 0];
export const MINS_PER_TEMPLATE: number[] = [10, 15, 15, 30, 20, 30, 20, 25, 25, 15, 15, 20, 25, 20, 15, 20, 25, 25, 20, 15, 10, 60, 30, 20, 15, 10, 10, 20, 10];
// __FARM_NUMBERS_END__

// Per-transaction gas estimate in USD, by chain. Unknown chains use 0.50.
// __FARM_GAS_BEGIN__
export const GAS_TIER: Record<string, number> = {
  Ethereum: 4.2,
  Arbitrum: 0.15,
  Optimism: 0.15,
  Base: 0.12,
  Unichain: 0.12,
  "zkSync Era": 0.25,
  Polygon: 0.05,
  Binance: 0.3,
  Avalanche: 0.4,
  Solana: 0.02,
  Sui: 0.03,
  Aptos: 0.03,
  Bitcoin: 1.5,
  Tron: 0.5,
  Fantom: 0.1,
  Celo: 0.05,
  Linea: 0.2,
  Scroll: 0.2,
  Blast: 0.1,
  Mantle: 0.1,
  Mode: 0.1,
  Sonic: 0.05,
  Berachain: 0.1,
  Monad: 0.05,
  MegaETH: 0.05,
  Hyperliquid: 0.05,
  "X Layer": 0.1,
  Sei: 0.05,
  Movement: 0.05,
};
// __FARM_GAS_END__

export function gasPerTx(chain: string): number {
  return GAS_TIER[chain] ?? 0.5;
}

export function primaryChain(chains: string[]): string {
  if (chains.length === 0) return "Ethereum";
  // Prefer the cheapest chain the protocol runs on for the farm wallet.
  let best = chains[0] as string;
  for (const c of chains) {
    if (gasPerTx(c) < gasPerTx(best)) best = c;
  }
  return best;
}

/** Test deposit size in USD, scaled to the protocol's TVL. */
export function sizeTier(tvlUsd: number): number {
  if (tvlUsd >= 1_000_000_000) return 2000;
  if (tvlUsd >= 250_000_000) return 1000;
  if (tvlUsd >= 50_000_000) return 500;
  return 250;
}

function money(n: number): string {
  if (n >= 100) return "$" + Math.round(n).toLocaleString("en-US");
  if (n >= 1) return "$" + n.toFixed(2);
  return "$" + n.toFixed(2);
}

// ---------------------------------------------------------------- template bank
//
// Slots: {name} protocol name, {chain} farm chain, {size} test size in $,
// {gas} this step's gas estimate, {mins} this step's minutes. The same
// literal list lives in dashboard/app.js (the page expands step references
// with it); scripts/check.mjs verifies the two copies are identical, so the
// board's farm_steps and the page's detail view can never disagree.

// __FARM_TEMPLATES_BEGIN__
export const FARM_TEMPLATES: string[] = [
  "Open {name} on {chain} and check it still records no token and no points page; if it does, stop here and move to the next row. Use a fresh wallet kept separate from your main funds. (est. gas {gas}, ~{mins} min)",
  "Bridge {size} in stablecoins to {chain} for the {name} farm, plus {gas} extra for gas; keep the rest of your funds in a separate wallet so one bad approval cannot drain you. (est. gas {gas}, ~{mins} min)",
  "Supply {size} to {name} on {chain} as a lender, then leave it earning for at least two weeks; do not withdraw early, snapshots reward time in the pool. (est. gas {gas}, ~{mins} min)",
  "Borrow against your {name} supply on {chain} at under 50% loan-to-value, swap the borrowed asset back in, and re-supply it once to loop the position without ever crossing 65% health. (est. gas {gas}, ~{mins} min)",
  "Repay the {name} loan on {chain} in full and unwind the loop before any announced snapshot date, keeping the borrow window short so interest never eats the farming edge. (est. gas {gas}, ~{mins} min)",
  "Swap {size} across two pairs on {name} on {chain}, splitting the volume over three separate days so the activity reads as real use rather than one wash trade. (est. gas {gas}, ~{mins} min)",
  "Add {size} as liquidity to the busiest {name} pool on {chain}, set a narrow range if it offers one, and collect fees for at least two weeks before touching it. (est. gas {gas}, ~{mins} min)",
  "Remove half the {name} liquidity on {chain} after two weeks, re-add it in the next fee tier, and keep a log of every add and remove with dates for any snapshot. (est. gas {gas}, ~{mins} min)",
  "Open a {size} perpetual position on {name} on {chain} at 2x leverage or less, hold it through one funding cycle, then close it; never chase a losing trade to farm volume. (est. gas {gas}, ~{mins} min)",
  "Provide {size} as margin to {name} on {chain} and keep the position open for a full week, checking funding rates daily and closing if the rate turns against you for two days running. (est. gas {gas}, ~{mins} min)",
  "Deposit {size} into the {name} vault on {chain}, enable auto-compound if it offers one, and let the yield stack for at least a month before harvesting anything. (est. gas {gas}, ~{mins} min)",
  "Harvest the {name} yield on {chain}, swap the harvest to stables, and re-deposit it the same day so compounding never pauses for more than a day. (est. gas {gas}, ~{mins} min)",
  "Rotate {size} between the top two {name} vaults on {chain} every two weeks, moving only when the new vault beats the old one by a full point of APY after fees. (est. gas {gas}, ~{mins} min)",
  "Lock {size} of collateral in {name} on {chain} and mint stables against it at under 40% of the limit, then use the stables elsewhere while the collateral keeps earning. (est. gas {gas}, ~{mins} min)",
  "Repay the {name} mint on {chain} and free the collateral before any snapshot window, leaving a small dust position so the wallet still shows as active. (est. gas {gas}, ~{mins} min)",
  "Buy {size} of the tokenized asset on {name} on {chain}, hold it through one full redemption cycle, and record the purchase receipt in case the launch rewards early holders. (est. gas {gas}, ~{mins} min)",
  "Redeem half the {name} position on {chain} after a month to prove the exit works, then re-enter with the proceeds so the farm never sits empty. (est. gas {gas}, ~{mins} min)",
  "Bridge {size} into {chain} through {name} and back out a week later on a different route, keeping both receipts; bridges reward repeat users, not one-off volume. (est. gas {gas}, ~{mins} min)",
  "Provide {size} of bridge liquidity on {name} on {chain} for two weeks, then withdraw and re-provide once, so the position spans two reward epochs instead of one. (est. gas {gas}, ~{mins} min)",
  "Restake {size} through {name} on {chain}, delegate to an operator with no slashing history, and leave the stake untouched for a month. (est. gas {gas}, ~{mins} min)",
  "Check the {name} restaking rewards on {chain} weekly, claim only when the claim covers its own gas three times over, and restake the claim the same day. (est. gas {gas}, ~{mins} min)",
  "Use {name} on {chain} for one real task a week for a month -- a swap, a deposit, a vote, a claim -- and space the tasks out, since a month of weekly use beats a day of ten transactions. (est. gas {gas}, ~{mins} min)",
  "Place {size} of prediction positions on {name} on {chain} across three different markets, never more than a third of the farm on one outcome, and settle each one before opening the next. (est. gas {gas}, ~{mins} min)",
  "Buy {size} of cover from {name} on {chain} for a position you already hold, keep the policy active for its full term, and file nothing unless a real loss occurs. (est. gas {gas}, ~{mins} min)",
  "Deposit {size} as underwriting capital to {name} on {chain}, leave it for the full lock period, and check the pool's loss ratio before renewing for another term. (est. gas {gas}, ~{mins} min)",
  "Vote on one live {name} proposal on {chain} with your farming wallet, then take part in the forum thread for it, since governance activity is the cheapest signal a snapshot can read. (est. gas {gas}, ~{mins} min)",
  "Every 14 days, re-check {name} for a token or points announcement, log your positions with dates, and stop adding funds if TVL halves or the team goes silent for 30 days. (est. gas {gas}, ~{mins} min)",
  "If {name} announces no token, launches with no retroactive reward, or a snapshot passes without you in it, unwind the position, keep the receipts, and move the {size} to the next row on this board. (est. gas {gas}, ~{mins} min)",
  "Write down the {name} wallet address, the {chain} transaction hashes, and the dates of every step above, so you can prove each action if a snapshot or claim form asks for it. (est. gas {gas}, ~{mins} min)",
];
// __FARM_TEMPLATES_END__

// ---------------------------------------------------------------- playbooks
//
// Each playbook is a list of steps: template index, transactions (for gas),
// minutes. Playbooks are chosen by category; unknown categories fall back
// to the generic weekly-use playbook. Every plan opens with the verify step
// (template 0) and closes with the monitor step (26) and the exit step (27),
// so every plan carries its own disqualification rule.

interface PlanStep {
  template: number;
}

const OPEN: PlanStep = { template: 0 };
const FUND: PlanStep = { template: 1 };
const MONITOR: PlanStep = { template: 26 };
const EXIT: PlanStep = { template: 27 };
const RECEIPTS: PlanStep = { template: 28 };

const PLAYBOOKS: Record<string, PlanStep[]> = {
  Lending: [
    { template: 2 },
    { template: 3 },
    { template: 25 },
    { template: 4 },
  ],
  "Uncollateralized Lending": [
    { template: 2 },
    { template: 25 },
    { template: 4 },
  ],
  Dexs: [
    { template: 5 },
    { template: 6 },
    { template: 7 },
    { template: 25 },
  ],
  Derivatives: [
    { template: 8 },
    { template: 9 },
    { template: 25 },
    { template: 8 },
  ],
  "Perps": [
    { template: 8 },
    { template: 9 },
    { template: 25 },
  ],
  Yield: [
    { template: 10 },
    { template: 11 },
    { template: 12 },
    { template: 25 },
  ],
  "Yield Aggregator": [
    { template: 10 },
    { template: 12 },
    { template: 25 },
  ],
  CDP: [
    { template: 13 },
    { template: 25 },
    { template: 14 },
  ],
  RWA: [
    { template: 15 },
    { template: 16 },
    { template: 25 },
  ],
  "Cross Chain": [
    { template: 17 },
    { template: 18 },
    { template: 25 },
  ],
  Bridge: [
    { template: 17 },
    { template: 18 },
  ],
  "Liquid Restaking": [
    { template: 19 },
    { template: 20 },
    { template: 25 },
  ],
  "Risk Curators": [
    { template: 19 },
    { template: 20 },
    { template: 25 },
  ],
  "Onchain Capital Allocator": [
    { template: 10 },
    { template: 25 },
    { template: 11 },
  ],
  "Prediction Market": [
    { template: 22 },
    { template: 25 },
  ],
  Insurance: [
    { template: 23 },
    { template: 24 },
    { template: 25 },
  ],
  Chain: [
    { template: 21 },
    { template: 25 },
  ],
  "Leveraged Farming": [
    { template: 2 },
    { template: 3 },
    { template: 4 },
  ],
};

const GENERIC: PlanStep[] = [
  { template: 21 },
  { template: 25 },
];

// ---------------------------------------------------------------- builder

export interface FarmPlan {
  steps: string[];
  stepRefs: number[];
  stepGasUsd: number[];
  stepMins: number[];
  costUsd: number;
  hours: number;
  usdPerHour: number;
  verdict: string;
  sizeUsd: number;
  chain: string;
}

export function verdictFor(usdPerHour: number): string {
  if (usdPerHour >= 50) return "Strong";
  if (usdPerHour >= 10) return "Worth it";
  if (usdPerHour >= 2) return "Marginal";
  return "Skip unless already using";
}

export function fillTemplate(template: string, slots: Record<string, string>): string {
  let out = template;
  for (const [key, value] of Object.entries(slots)) {
    out = out.split("{" + key + "}").join(value);
  }
  return out;
}

export function buildFarmPlan(
  name: string,
  category: string | null,
  chains: string[],
  tvlUsd: number,
  impliedValueUsd: number,
  launchOdds: number,
): FarmPlan {
  const chain = primaryChain(chains);
  const size = sizeTier(tvlUsd);
  const perTx = gasPerTx(chain);
  const middle = PLAYBOOKS[category ?? ""] ?? GENERIC;
  const spec: PlanStep[] = [OPEN, FUND, ...middle, MONITOR, EXIT, RECEIPTS];
  const steps: string[] = [];
  const stepRefs: number[] = [];
  const stepGasUsd: number[] = [];
  const stepMins: number[] = [];
  let cost = 0;
  let minutes = 0;
  for (const step of spec) {
    const txs = TXS_PER_TEMPLATE[step.template] as number;
    const mins = MINS_PER_TEMPLATE[step.template] as number;
    const gas = txs * perTx;
    cost += gas;
    minutes += mins;
    stepGasUsd.push(Math.round(gas * 100) / 100);
    stepMins.push(mins);
    const text = fillTemplate(FARM_TEMPLATES[step.template] as string, {
      name,
      chain,
      size: size.toLocaleString("en-US"),
      gas: money(gas),
      mins: String(mins),
    });
    steps.push(text);
    stepRefs.push(step.template);
  }
  const hours = Math.round((minutes / 60) * 10) / 10;
  const expectedFarmer = impliedValueUsd * launchOdds * 0.000025;
  const usdPerHour = hours > 0 ? expectedFarmer / hours : 0;
  return {
    steps,
    stepRefs,
    stepGasUsd,
    stepMins,
    costUsd: Math.round(cost * 100) / 100,
    hours,
    usdPerHour: Math.round(usdPerHour * 100) / 100,
    verdict: verdictFor(usdPerHour),
    sizeUsd: size,
    chain,
  };
}

// Token-launch radar: value model, fitted on the sealed snapshot alone.
//
// The model answers one question per protocol: if this protocol launched a
// token today, what would the market pay for it, and how likely is a launch
// at all? Two pieces, both fitted on the snapshot's own figures:
//
//   1. Comps curve: log(market cap) = a + b * log(TVL), OLS over the
//      protocols that already record a token with a positive market cap.
//      A 7-day-growth term was tested and DROPPED: it lost to the base
//      curve on both held-out tests (see validateComps), so v1 ships the
//      base curve only. Terms are kept only if they win held-out.
//   2. Launch odds: the empirical share of protocols that already record a
//      token, by category x age bucket, shrunk hierarchically toward the
//      category rate and then the global rate, so small buckets cannot
//      claim 0% or 100%.
//
//   implied_value_usd = round(fitted_mcap * launch_odds)
//
// Everything here is deterministic: no clock, no randomness, sorted
// iteration. The snapshot's as_of date is the only date used.

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** A protocol records a token when any of its token fields is set. */
export function hasToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd !== null || p.gecko_id !== null || p.symbol !== null;
}

/** A protocol records no token at all: the pre-token universe. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return !hasToken(p);
}

/** Days from the protocol's listing to the snapshot date; null when unlisted. */
export function ageDays(p: SnapshotProtocol, asOf: string): number | null {
  if (p.listed_at === null) return null;
  const listed = Date.parse(p.listed_at + "T00:00:00Z");
  const asOfMs = Date.parse(asOf + "T00:00:00Z");
  if (Number.isNaN(listed) || Number.isNaN(asOfMs)) return null;
  return Math.max(0, Math.round((asOfMs - listed) / 86400000));
}

export type AgeBucket = "<180d" | "180-365d" | "1-2y" | "2-3y" | ">3y" | "unknown";

export function ageBucket(age: number | null): AgeBucket {
  if (age === null) return "unknown";
  if (age < 180) return "<180d";
  if (age < 365) return "180-365d";
  if (age < 730) return "1-2y";
  if (age < 1100) return "2-3y";
  return ">3y";
}

export const AGE_BUCKETS: AgeBucket[] = ["<180d", "180-365d", "1-2y", "2-3y", ">3y", "unknown"];

// ---------------------------------------------------------------- exclusions
//
// A pre-token protocol is excluded from the ranked board when it looks like
// a wrapped / staked / bridged product of a token that already trades, or a
// renamed version of one. This mirrors the watchlist rule in the snapshot:
// excluded categories, version-marked names, wrapped/staked words, and
// exchange-prefixed names. The reason is returned so the board can account
// for every excluded protocol instead of silently dropping it.

const EXCLUDED_CATEGORIES = new Set([
  "Bridge",
  "Canonical Bridge",
  "Liquid Staking",
  "Liquid Restaking",
  "Restaked BTC",
  "CEX",
]);

const EXCHANGE_PREFIXES = ["Binance", "Coinbase", "Bybit", "Kraken", "Bitget", "OKX", "Bitfinex", "Gemini"];

export function exclusionReason(p: SnapshotProtocol): string | null {
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return "excluded-category:" + p.category;
  if (/\s(v\d+|V\d+)\s*$/.test(p.name) || /\s\d+\.\d+\s*$/.test(p.name)) return "version-marked-name";
  if (/\bwrapped\b/i.test(p.name) || /\bstaked\b/i.test(p.name) || /\bstaking\b/i.test(p.name)) return "wrapped-or-staked-name";
  for (const prefix of EXCHANGE_PREFIXES) {
    if (p.name.startsWith(prefix)) return "exchange-prefixed-name";
  }
  return null;
}

// ---------------------------------------------------------------- comps fit

export interface CompsFit {
  intercept: number;
  slope: number;
  rSquared: number;
  n: number;
  /** Protocols used in the fit (positive mcap and TVL). */
  fitted: SnapshotProtocol[];
  /** Median absolute log error in-sample, for the integrity strip. */
  medianAbsLogError: number;
}

/** OLS on log(mcap) ~ log(tvl). Protocols with mcap <= 0 cannot take a log and are left out. */
export function fitComps(protocols: SnapshotProtocol[]): CompsFit {
  const fitted = protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const xs = fitted.map((p) => Math.log(p.tvl_usd));
  const ys = fitted.map((p) => Math.log(p.mcap_usd as number));
  const n = xs.length;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let sst = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] as number - meanX) * (ys[i] as number - meanY);
    sxx += (xs[i] as number - meanX) * (xs[i] as number - meanX);
    sst += (ys[i] as number - meanY) * (ys[i] as number - meanY);
  }
  const slope = sxy / sxx;
  const intercept = meanY - slope * meanX;
  let ssr = 0;
  const absErr: number[] = [];
  for (let i = 0; i < n; i++) {
    const e = (ys[i] as number) - (intercept + slope * (xs[i] as number));
    ssr += e * e;
    absErr.push(Math.abs(e));
  }
  absErr.sort((a, b) => a - b);
  return {
    intercept,
    slope,
    rSquared: 1 - ssr / sst,
    n,
    fitted,
    medianAbsLogError: absErr[Math.floor(absErr.length / 2)] as number,
  };
}

export function fittedMcap(fit: CompsFit, tvlUsd: number): number {
  return Math.exp(fit.intercept + fit.slope * Math.log(Math.max(1, tvlUsd)));
}

/** 7-day growth, clipped to [-50, +200]%, as a regression term (tested, see below). */
function growthTerm(p: SnapshotProtocol): number {
  const g = p.change_7d === null ? 0 : p.change_7d;
  return Math.max(-50, Math.min(200, g)) / 100;
}

// ---------------------------------------------------------------- validation
//
// A term is kept only if it beats the base curve on BOTH held-out tests:
// leave-one-out over the fitted protocols, and a time split (fit on
// protocols listed before 2025-01-01, tested on those listed after). The
// baseline for the time split is the category-median mcap/TVL multiple.
// Median absolute log error is the score; a multiple of e^1.22 is about x3.4,
// which is the honest precision of this curve and is shown on the board.

export interface HeldOutResult {
  test: string;
  baseMedianAbsLogError: number;
  growthMedianAbsLogError: number;
  baselineMedianAbsLogError: number | null;
  growthKept: boolean;
  nTest: number;
}

function solveLinear(matrix: number[][], rhs: number[]): number[] {
  const n = rhs.length;
  const m = matrix.map((row, i) => [...row, rhs[i] as number]);
  for (let i = 0; i < n; i++) {
    let pivot = i;
    for (let r = i + 1; r < n; r++) {
      if (Math.abs(m[r]![i] as number) > Math.abs(m[pivot]![i] as number)) pivot = r;
    }
    const tmp = m[i]!;
    m[i] = m[pivot]!;
    m[pivot] = tmp;
    for (let r = i + 1; r < n; r++) {
      const f = (m[r]![i] as number) / (m[i]![i] as number);
      for (let c = i; c <= n; c++) m[r]![c] = (m[r]![c] as number) - f * (m[i]![c] as number);
    }
  }
  const out = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = m[i]![n] as number;
    for (let j = i + 1; j < n; j++) s -= (m[i]![j] as number) * (out[j] as number);
    out[i] = s / (m[i]![i] as number);
  }
  return out;
}

function fitWithGrowth(rows: SnapshotProtocol[], useGrowth: boolean): number[] {
  const k = useGrowth ? 3 : 2;
  const a: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const b: number[] = new Array<number>(k).fill(0);
  for (const p of rows) {
    const v = [1, Math.log(p.tvl_usd)];
    if (useGrowth) v.push(growthTerm(p));
    const y = Math.log(p.mcap_usd as number);
    for (let i = 0; i < k; i++) {
      b[i] = (b[i] as number) + (v[i] as number) * y;
      for (let j = 0; j < k; j++) a[i]![j] = (a[i]![j] as number) + (v[i] as number) * (v[j] as number);
    }
  }
  return solveLinear(a, b);
}

function predictWithGrowth(coef: number[], p: SnapshotProtocol, useGrowth: boolean): number {
  let out = (coef[0] as number) + (coef[1] as number) * Math.log(p.tvl_usd);
  if (useGrowth) out += (coef[2] as number) * growthTerm(p);
  return out;
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)] as number;
}

export function validateComps(fit: CompsFit): HeldOutResult[] {
  const rows = fit.fitted;
  // Leave-one-out.
  const looBase: number[] = [];
  const looGrowth: number[] = [];
  for (let i = 0; i < rows.length; i++) {
    const rest = rows.filter((_, j) => j !== i);
    const target = rows[i] as SnapshotProtocol;
    const y = Math.log(target.mcap_usd as number);
    looBase.push(Math.abs(y - predictWithGrowth(fitWithGrowth(rest, false), target, false)));
    looGrowth.push(Math.abs(y - predictWithGrowth(fitWithGrowth(rest, true), target, true)));
  }
  // Time split: listed before 2025-01-01 trains, listed on/after tests.
  const train = rows.filter((p) => p.listed_at !== null && p.listed_at < "2025-01-01");
  const test = rows.filter((p) => p.listed_at !== null && p.listed_at >= "2025-01-01");
  const coefBase = fitWithGrowth(train, false);
  const coefGrowth = fitWithGrowth(train, true);
  const tsBase = test.map((p) => Math.abs(Math.log(p.mcap_usd as number) - predictWithGrowth(coefBase, p, false)));
  const tsGrowth = test.map((p) => Math.abs(Math.log(p.mcap_usd as number) - predictWithGrowth(coefGrowth, p, true)));
  // Category-median baseline on the same split.
  const byCat = new Map<string, number[]>();
  for (const p of train) {
    const key = p.category ?? "none";
    const list = byCat.get(key) ?? [];
    list.push((p.mcap_usd as number) / p.tvl_usd);
    byCat.set(key, list);
  }
  const globalMed = median(train.map((p) => (p.mcap_usd as number) / p.tvl_usd));
  const catMed = new Map<string, number>();
  for (const [key, list] of byCat) catMed.set(key, median(list));
  const tsBaseline = test.map((p) => {
    const mult = catMed.get(p.category ?? "none") ?? globalMed;
    return Math.abs(Math.log(p.mcap_usd as number) - Math.log(p.tvl_usd * mult));
  });
  const looMedBase = median(looBase);
  const looMedGrowth = median(looGrowth);
  const tsMedBase = median(tsBase);
  const tsMedGrowth = median(tsGrowth);
  const growthKept = looMedGrowth < looMedBase && tsMedGrowth < tsMedBase;
  return [
    {
      test: "leave-one-out",
      baseMedianAbsLogError: looMedBase,
      growthMedianAbsLogError: looMedGrowth,
      baselineMedianAbsLogError: null,
      growthKept,
      nTest: rows.length,
    },
    {
      test: "time-split (listed before 2025-01-01 trains, on/after tests)",
      baseMedianAbsLogError: tsMedBase,
      growthMedianAbsLogError: tsMedGrowth,
      baselineMedianAbsLogError: median(tsBaseline),
      growthKept,
      nTest: test.length,
    },
  ];
}

// ---------------------------------------------------------------- launch odds

export interface CohortTable {
  globalRate: number;
  /** category -> bucket -> {withToken, total, odds} */
  cells: Record<string, Record<string, { withToken: number; total: number; odds: number }>>;
}

/**
 * Empirical launch odds by category x age bucket, with hierarchical
 * shrinkage: a cell is pulled toward its category rate (prior weight 8
 * protocols), which is itself pulled toward the global rate (weight 8).
 * Cell weight is 10. Odds are clamped to [0.02, 0.85]: no cohort is
 * certain, and no live cohort is written off.
 */
export function cohortOdds(protocols: SnapshotProtocol[], asOf: string): CohortTable {
  const total = protocols.length;
  const withToken = protocols.filter(hasToken).length;
  const globalRate = withToken / total;
  const catCounts = new Map<string, { with: number; total: number }>();
  const cellCounts = new Map<string, { with: number; total: number }>();
  for (const p of protocols) {
    const cat = p.category ?? "Uncategorized";
    const cell = cat + "\u0000" + ageBucket(ageDays(p, asOf));
    const cc = catCounts.get(cat) ?? { with: 0, total: 0 };
    cc.total += 1;
    if (hasToken(p)) cc.with += 1;
    catCounts.set(cat, cc);
    const cl = cellCounts.get(cell) ?? { with: 0, total: 0 };
    cl.total += 1;
    if (hasToken(p)) cl.with += 1;
    cellCounts.set(cell, cl);
  }
  const cells: CohortTable["cells"] = {};
  const categories = [...catCounts.keys()].sort();
  for (const cat of categories) {
    const cc = catCounts.get(cat) as { with: number; total: number };
    const catRate = (cc.with + 8 * globalRate) / (cc.total + 8);
    cells[cat] = {};
    for (const bucket of AGE_BUCKETS) {
      const cl = cellCounts.get(cat + "\u0000" + bucket) ?? { with: 0, total: 0 };
      const odds = (cl.with + 10 * catRate) / (cl.total + 10);
      cells[cat]![bucket] = { withToken: cl.with, total: cl.total, odds: Math.min(0.85, Math.max(0.02, odds)) };
    }
  }
  return { globalRate, cells };
}

export function launchOdds(table: CohortTable, category: string | null, age: number | null): number {
  const cat = category ?? "Uncategorized";
  const bucket = ageBucket(age);
  const row = table.cells[cat];
  if (row !== undefined && row[bucket] !== undefined) return (row[bucket] as { odds: number }).odds;
  return Math.min(0.85, Math.max(0.02, table.globalRate));
}

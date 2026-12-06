// Token Launch Radar — static page logic. No network: all data is in
// data.js, generated offline from the sealed snapshot by main.ts.
//
// Row layout in data.js (array per row):
// [slug, name, catIdx, chains, tvl, chg7d, ageDays, odds, implied,
//  watchlist, lane, stepRefs[], farmChain, farmSizeUsd]
// A step's gas and minutes are NOT stored per row: they follow from the
// step's template (TXS / MINS below) and the farm chain (GAS_TIER), the
// same tables lib/farm.ts uses. Cost, hours, $/h and the verdict are
// derived the same way, so the page and the board can never disagree.

// __FARM_TEMPLATES_BEGIN__
const FARM_TEMPLATES = [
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

// __FARM_NUMBERS_BEGIN__
const TXS = [0, 1, 1, 3, 2, 3, 2, 3, 2, 1, 1, 2, 2, 2, 1, 1, 2, 2, 2, 1, 1, 4, 3, 1, 1, 1, 0, 2, 0];
const MINS = [10, 15, 15, 30, 20, 30, 20, 25, 25, 15, 15, 20, 25, 20, 15, 20, 25, 25, 20, 15, 10, 60, 30, 20, 15, 10, 10, 20, 10];
// __FARM_NUMBERS_END__

// __FARM_GAS_BEGIN__
const GAS_TIER = {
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

function gasPerTx(chain) { return GAS_TIER[chain] === undefined ? 0.5 : GAS_TIER[chain]; }
function stepCost(r) {
  const perTx = gasPerTx(r[12]);
  let cost = 0;
  let mins = 0;
  for (const t of r[11]) { cost += TXS[t] * perTx; mins += MINS[t]; }
  const hours = Math.round((mins / 60) * 10) / 10;
  return { cost: Math.round(cost * 100) / 100, hours };
}
function usdPerHour(r) {
  const c = stepCost(r);
  if (c.hours <= 0) return 0;
  return Math.round(((r[8] * r[7] * 0.000025) / c.hours) * 100) / 100;
}
function verdictOf(r) {
  const v = usdPerHour(r);
  if (v >= 50) return "Strong";
  if (v >= 10) return "Worth it";
  if (v >= 2) return "Marginal";
  return "Skip unless already using";
}

const D = window.RADAR_DATA;
const M = D.meta;
const $ = (id) => document.getElementById(id);

function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function fmtUsd(n) {
  if (n >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
  if (n >= 1e6) return "$" + (n / 1e6).toFixed(1) + "M";
  if (n >= 1e3) return "$" + (n / 1e3).toFixed(1) + "K";
  return "$" + Math.round(n);
}
function fmtMoney(n) {
  return "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
}
function fmtFull(n) {
  return "$" + Math.round(n).toLocaleString("en-US");
}
// Range honesty (v2): the comps curve's leave-one-out median log error is
// M.intervalLogError, so the honest precision of any implied value is
// x/div M.intervalMultiple (about x3.40). The range is computed from the
// point value and that single factor — the ranking still uses the point.
function rangeOf(v) {
  const f = M.intervalMultiple;
  return [Math.max(1, Math.round(v / f)), Math.round(v * f)];
}
function fmtRange(v) {
  const r = rangeOf(v);
  return fmtUsd(r[0]) + "–" + fmtUsd(r[1]);
}
function fill(tpl, slots) {
  let out = tpl;
  for (const k of Object.keys(slots)) out = out.split("{" + k + "}").join(slots[k]);
  return out;
}
function ageLabel(age) {
  if (age === null || age === undefined) return "—";
  if (age < 365) return age + "d";
  return (age / 365).toFixed(1) + "y";
}
function verdictClass(v) {
  if (v === "Strong") return "verdict-Strong";
  if (v === "Worth it") return "verdict-Worth";
  if (v === "Marginal") return "verdict-Marginal";
  return "";
}

// Field index per table column (th data-k), with default direction.
// "usdph" and "verdict" are derived, not stored.
const SORTS = { 0: [8, -1], 1: [1, 1], 2: [2, 1], 3: [3, 1], 4: [4, -1], 5: [5, -1], 6: [6, -1], 7: [7, -1], 8: [8, -1], 9: ["usdph", -1], 10: ["verdict", 1] };
function sortKey(r, field) {
  if (field === "usdph") return usdPerHour(r);
  if (field === "verdict") return verdictOf(r);
  return r[field];
}
let sortK = 0;
let sortDir = -1;
let selectedSlug = null;

function filteredRows() {
  const q = $("f-q").value.trim().toLowerCase();
  const cat = $("f-cat").value;
  const chain = $("f-chain").value;
  const verdict = $("f-verdict").value;
  const minTvl = parseFloat($("f-tvl").value) || 0;
  const minImp = parseFloat($("f-imp").value) || 0;
  const wlOnly = $("f-wl").checked;
  return D.rows.filter((r) => {
    if (q && !(r[1].toLowerCase().includes(q) || r[0].toLowerCase().includes(q))) return false;
    if (cat !== "" && D.cats[r[2]] !== cat) return false;
    if (chain !== "" && !r[3].split("+").includes(chain)) return false;
    if (verdict !== "" && verdictOf(r) !== verdict) return false;
    if (r[4] < minTvl) return false;
    if (r[8] < minImp) return false;
    if (wlOnly && r[9] !== 1) return false;
    return true;
  });
}

function renderTable() {
  const rows = filteredRows();
  const [field] = SORTS[sortK];
  const dir = sortDir;
  const sorted = rows.slice().sort((a, b) => {
    const av = sortKey(a, field);
    const bv = sortKey(b, field);
    if (av === bv) return a[8] === b[8] ? (a[0] < b[0] ? -1 : 1) : b[8] - a[8];
    if (av === null || av === undefined) return 1;
    if (bv === null || bv === undefined) return -1;
    return (av < bv ? -1 : 1) * dir;
  });
  const tb = $("rows");
  tb.innerHTML = sorted.map((r) => {
    const rank = D.rows.indexOf(r) + 1;
    const chg = r[5] === null ? "—" : (r[5] > 0 ? "+" : "") + r[5].toFixed(1) + "%";
    const verdict = verdictOf(r);
    return "<tr data-slug=\"" + esc(r[0]) + "\" class=\"" + (r[0] === selectedSlug ? "sel" : "") + "\">" +
      "<td class=\"num\">" + rank + "</td>" +
      "<td><b>" + esc(r[1]) + "</b><br><span class=\"slug\">" + esc(r[0]) + "</span>" +
      (r[9] === 1 ? "<span class=\"wl\">watchlist</span>" : "") +
      (r[10] === 1 ? "<span class=\"flag\">version-flagged</span>" : "") + "</td>" +
      "<td>" + esc(D.cats[r[2]]) + "</td>" +
      "<td>" + esc(r[3].split("+").slice(0, 3).join(", ")) + (r[3].split("+").length > 3 ? " +" + (r[3].split("+").length - 3) : "") + "</td>" +
      "<td class=\"num\">" + fmtUsd(r[4]) + "</td>" +
      "<td class=\"num\">" + chg + "</td>" +
      "<td class=\"num\">" + ageLabel(r[6]) + "</td>" +
      "<td class=\"num\">" + (r[7] * 100).toFixed(0) + "%</td>" +
      "<td class=\"num\"><b>" + fmtRange(r[8]) + "</b><br><span class=\"pt\">point " + fmtUsd(r[8]) + "</span></td>" +
      "<td class=\"num\">" + fmtMoney(usdPerHour(r)) + "</td>" +
      "<td class=\"" + verdictClass(verdict) + "\">" + esc(verdict) + "</td></tr>";
  }).join("");
  $("count").textContent = "Showing " + sorted.length + " of " + D.rows.length + " ranked rows · " +
    M.watchlistRanked + "/" + M.watchlistTotal + " watchlist · " + M.totalProtocols + " protocols accounted for · Click a row for its detail view.";
  tb.querySelectorAll("tr").forEach((tr) => tr.addEventListener("click", () => showDetail(tr.getAttribute("data-slug"))));
  document.querySelectorAll("#board th").forEach((th) => {
    th.classList.toggle("sorted", parseInt(th.getAttribute("data-k"), 10) === sortK);
  });
}

function expandSteps(r) {
  const name = r[1];
  const chain = r[12];
  const size = Number(r[13]).toLocaleString("en-US");
  const perTx = gasPerTx(chain);
  return r[11].map((tplIdx) => {
    const gas = TXS[tplIdx] * perTx;
    return fill(FARM_TEMPLATES[tplIdx], {
      name,
      chain,
      size,
      gas: "$" + gas.toFixed(2),
      mins: String(MINS[tplIdx]),
    });
  });
}

function closeDetail() {
  selectedSlug = null;
  $("detail").classList.remove("open");
  renderTable();
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete("slug");
    window.history.replaceState(null, "", url.toString());
  } catch (e) { /* ignore */ }
}

function showDetail(slug) {
  const r = D.rows.find((x) => x[0] === slug);
  if (!r) return;
  selectedSlug = slug;
  const rank = D.rows.indexOf(r) + 1;
  const fitted = Math.round(r[8] / r[7]);
  const steps = expandSteps(r);
  const cat = D.cats[r[2]];
  const totals = stepCost(r);
  const perHour = usdPerHour(r);
  const bucket = r[6] === null ? "unknown" : r[6] < 180 ? "<180d" : r[6] < 365 ? "180-365d" : r[6] < 730 ? "1-2y" : r[6] < 1100 ? "2-3y" : ">3y";
  const cohortRow = D.cohort[cat];
  const bucketIdx = ["<180d", "180-365d", "1-2y", "2-3y", ">3y", "unknown"].indexOf(bucket);
  const cell = cohortRow ? cohortRow[bucketIdx] : null;
  $("detail").innerHTML =
    "<button type=\"button\" class=\"d-close\" id=\"d-close\">Close</button>" +
    "<h2>" + esc(r[1]) + "</h2>" +
    "<p class=\"meta\">Rank #" + rank + " · " + esc(r[0]) + " · " + esc(cat) + " · " + esc(r[3].split("+").join(", ")) +
    (r[9] === 1 ? " · <span class=\"wl\">watchlist</span>" : "") +
    (r[10] === 1 ? " · <span class=\"flag\">version-flagged: odds halved</span>" : "") + "</p>" +
    "<h3>Snapshot figures</h3><dl>" +
    "<dt>TVL</dt><dd>" + fmtFull(r[4]) + "</dd>" +
    "<dt>7-day TVL change</dt><dd>" + (r[5] === null ? "not reported" : (r[5] > 0 ? "+" : "") + r[5].toFixed(2) + "%") + "</dd>" +
    "<dt>Age at snapshot</dt><dd>" + (r[6] === null ? "listed date unknown" : r[6] + " days") + "</dd>" +
    "<dt>Token recorded</dt><dd>none (no market cap, no id, no symbol)</dd></dl>" +
    "<h3>Model breakdown</h3><dl>" +
    "<dt>Fitted market cap</dt><dd>" + fmtFull(fitted) + "</dd>" +
    "<dt>Fitted range</dt><dd>" + fmtRange(fitted) + "</dd>" +
    "<dt>Launch odds</dt><dd>" + (r[7] * 100).toFixed(1) + "%" + (cell ? " (" + cat + " · " + bucket + ": " + cell[0] + " of " + cell[1] + " peers record a token)" : "") + "</dd>" +
    "<dt>Implied value</dt><dd><b>" + fmtFull(r[8]) + "</b></dd>" +
    "<dt>Implied range</dt><dd><b>" + fmtRange(r[8]) + "</b></dd></dl>" +
    "<p class=\"meta\">Implied = fitted market cap × launch odds. Fitted from log(market cap) = " +
    M.intercept + " + " + M.slope + " × log(TVL), R² = " + M.rSquared + " on " + M.fitN + " tokened protocols. " +
    "The range is the point ×/÷ " + M.intervalMultiple.toFixed(2) + " — the leave-one-out median error (" + M.intervalLogError + " in log terms) — " +
    "so the true launch value typically lands inside the range, not on the point.</p>" +
    "<h3>Farm plan — " + steps.length + " steps</h3><ol>" +
    steps.map((s) => "<li>" + esc(s) + "</li>").join("") + "</ol>" +
    "<div class=\"totals\">Farm on <b>" + esc(r[12]) + "</b> · test size <b>" + fmtMoney(Number(r[13])) +
    "</b> · total gas <b>" + fmtMoney(totals.cost) + "</b> · total time <b>" + totals.hours + "h</b> · " +
    "expected <b>" + fmtMoney(perHour) + "/h</b> · verdict <b>" + esc(verdictOf(r)) + "</b></div>" +
    "<p class=\"meta\">$/h assumes one farmer captures 0.0025% of the launch's implied value (a 5% airdrop pool split among about 2,000 farmers) — a stated guess, not a promise. " +
    "Gas figures are rough per-transaction estimates for " + esc(r[12]) + ".</p>";
  $("detail").classList.add("open");
  $("d-close").addEventListener("click", closeDetail);
  renderTable();
  try {
    const url = new URL(window.location.href);
    url.searchParams.set("slug", slug);
    window.history.replaceState(null, "", url.toString());
  } catch (e) { /* file URLs may not allow it; the panel still works */ }
}

function renderStatic() {
  const top = D.rows[0];
  $("kpis").innerHTML =
    "<div class=\"kpi\"><b>" + D.rows.length + "</b><span>ranked rows</span></div>" +
    "<div class=\"kpi\"><b>" + M.watchlistRanked + "/" + M.watchlistTotal + "</b><span>watchlist covered</span></div>" +
    "<div class=\"kpi\"><b>" + fmtRange(top[8]) + "</b><span>top implied value (range)</span></div>" +
    "<div class=\"kpi\"><b>" + M.totalProtocols + "</b><span>protocols accounted</span></div>";
  $("integrity-text").textContent =
    "Comps: log(market cap) = " + M.intercept + " + " + M.slope + " × log(TVL), R² = " + M.rSquared +
    " on n = " + M.fitN + " tokened protocols (" + M.fitExcluded + " with mcap ≤ 0 left out). " +
    "Leave-one-out median |log error| = " + M.looMed + " (about ×" + Math.exp(M.looMed).toFixed(2) + "). " +
    "Time-split median |log error| = " + M.tsMed + " vs category-median baseline " + M.tsBaselineMed + ". " +
    "7-day growth term tested and DROPPED — it lost both held-out tests. " +
    "Every implied value on this board is shown as a range, the point ×/÷ " + M.intervalMultiple.toFixed(2) +
    " (leave-one-out median error " + M.intervalLogError + "). Snapshot " + M.asOf + ".";
  $("model-text").innerHTML =
    "<p>Implied value = fitted market cap × launch odds. The fitted cap comes from an OLS curve of log market cap on log TVL, " +
    "fitted on the " + M.fitN + " protocols in the snapshot that already record a token with a positive market cap. " +
    "Launch odds are the empirical share of protocols that already record a token, by category × age bucket, shrunk toward the " +
    "category rate and then the global rate (" + (M.globalRate * 100).toFixed(1) + "%), clamped to 2–85%. " +
    "Because the curve's median error is ×" + M.intervalMultiple.toFixed(2) + ", every implied value is shown as a range " +
    "(point ÷ " + M.intervalMultiple.toFixed(2) + " to point × " + M.intervalMultiple.toFixed(2) + "), not a false point — " +
    "the ranking still uses the point value. " +
    "A protocol's rank is its implied value, highest first; ties break by slug. No protocol name is hardcoded anywhere — " +
    "re-run the program on a new snapshot and the board re-ranks from the new figures.</p>";
  $("tests").innerHTML =
    "<thead><tr><th>Held-out test</th><th>n</th><th>Base curve</th><th>With 7d growth</th><th>Baseline</th><th>Growth kept?</th></tr></thead><tbody>" +
    "<tr><td>Leave-one-out</td><td>" + M.fitN + "</td><td>" + M.looMed + "</td><td>" + M.looGrowthMed + "</td><td>—</td><td>No</td></tr>" +
    "<tr><td>Time-split (listed before 2025-01-01 trains)</td><td>" + M.tsN + "</td><td>" + M.tsMed + "</td><td>" + M.tsGrowthMed + "</td><td>" + M.tsBaselineMed + "</td><td>No</td></tr>" +
    "</tbody>";
  const testsNote = document.createElement("p");
  testsNote.className = "meta";
  testsNote.textContent = "Scores are median absolute log error; lower is better. The base curve beats the category-median baseline out of sample, the growth term does not beat the base curve.";
  $("tests").after(testsNote);
  const buckets = ["<180d", "180-365d", "1-2y", "2-3y", ">3y", "unknown"];
  let cohortHtml = "<thead><tr><th>Category</th>" + buckets.map((b) => "<th>" + b + "</th>").join("") + "</tr></thead><tbody>";
  for (const cat of Object.keys(D.cohort).sort()) {
    cohortHtml += "<tr><td>" + esc(cat) + "</td>" + D.cohort[cat].map((c) => "<td>" + c[0] + "/" + c[1] + " (" + Math.round(c[2] * 100) + "%)</td>").join("") + "</tr>";
  }
  $("cohort").innerHTML = cohortHtml + "</tbody>";
  const reasons = Object.entries(M.excludedByReason).map(([k, v]) => esc(k) + ": " + v).join(" · ");
  const rankable = M.rankedRows - M.versionFlaggedRows;
  $("accounting").textContent =
    M.totalProtocols + " protocols = " + rankable + " rankable pre-token protocols (ranked as " + M.rankedRows +
    " rows with " + M.versionFlaggedRows + " version-flagged rows carried separately) + " + M.hasToken +
    " already recording a token + " + M.excludedPreToken + " excluded pre-token protocols (" + reasons + "). " +
    "Watchlist: " + M.watchlistRanked + " of " + M.watchlistTotal + " on the board.";
}

function initFilters() {
  const catSel = $("f-cat");
  D.cats.slice().sort().forEach((c) => {
    const o = document.createElement("option");
    o.value = c;
    o.textContent = c;
    catSel.appendChild(o);
  });
  const chains = new Set();
  D.rows.forEach((r) => r[3].split("+").forEach((c) => chains.add(c)));
  const chainSel = $("f-chain");
  [...chains].sort().forEach((c) => {
    const o = document.createElement("option");
    o.value = c;
    o.textContent = c;
    chainSel.appendChild(o);
  });
  ["f-q", "f-cat", "f-chain", "f-verdict", "f-tvl", "f-imp", "f-wl"].forEach((id) => {
    $(id).addEventListener("input", renderTable);
    $(id).addEventListener("change", renderTable);
  });
  $("f-reset").addEventListener("click", () => {
    ["f-q", "f-tvl", "f-imp"].forEach((id) => { $(id).value = ""; });
    ["f-cat", "f-chain", "f-verdict"].forEach((id) => { $(id).value = ""; });
    $("f-wl").checked = false;
    renderTable();
  });
  document.querySelectorAll("#board th").forEach((th) => {
    th.addEventListener("click", () => {
      const k = parseInt(th.getAttribute("data-k"), 10);
      if (sortK === k) sortDir = -sortDir;
      else { sortK = k; sortDir = SORTS[k][1]; }
      renderTable();
    });
  });
}

function initFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const slug = params.get("slug");
  const cat = params.get("cat");
  const q = params.get("q");
  const wl = params.get("watchlist");
  const verdict = params.get("verdict");
  if (cat) $("f-cat").value = cat;
  if (q) $("f-q").value = q;
  if (wl === "1") $("f-wl").checked = true;
  if (verdict) $("f-verdict").value = verdict;
  renderStatic();
  renderTable();
  if (slug) showDetail(slug);
}

initFilters();
initFromUrl();

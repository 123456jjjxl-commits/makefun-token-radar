// Local gate self-check for the token-radar entry. Run from the repo root:
//   node scripts/check.mjs [--out <dir>] [--snapshot <path>]
// It runs main.ts twice into fresh dirs, diffs them, and checks the gate
// rows the scorer will check: board shape, watchlist coverage, ranking
// order, farm steps, dashboard files and no-network rule, screenshots,
// dossier match, and that the page's farm steps expand to exactly the
// board's farm_steps (the two template banks must agree).

import { execSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2);
const outIdx = args.indexOf("--out");
const OUT = outIdx === -1 ? join(ROOT, "out") : args[outIdx + 1];
const snapIdx = args.indexOf("--snapshot");
const SNAP = snapIdx === -1
  ? join(ROOT, "..", "kits", "token-radar-01", "extracted", "token-radar-01-kit", "input", "snapshot.json")
  : args[snapIdx + 1];

let failures = 0;
let passes = 0;
function check(name, ok, detail = "") {
  if (ok) { passes++; console.log(`PASS ${name}${detail ? " — " + detail : ""}`); }
  else { failures++; console.log(`FAIL ${name}${detail ? " — " + detail : ""}`); }
}
function sha256(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

const snap = JSON.parse(readFileSync(SNAP, "utf8"));
const snapSlugs = new Set(snap.protocols.map((p) => p.slug));
const watchlist = new Set(snap.watchlist);

// 1. Two runs, byte-identical, timed.
const runA = join(ROOT, ".check-a");
const runB = join(ROOT, ".check-b");
for (const d of [runA, runB]) rmSync(d, { recursive: true, force: true });
const t0 = Date.now();
let r = spawnSync("node", ["main.ts", "--input", SNAP, "--output", runA], { cwd: ROOT, encoding: "utf8" });
check("run A exits 0", r.status === 0, r.status === 0 ? "" : (r.stderr || "").slice(0, 500));
const t1 = Date.now();
r = spawnSync("node", ["main.ts", "--input", SNAP, "--output", runB], { cwd: ROOT, encoding: "utf8" });
check("run B exits 0", r.status === 0, r.status === 0 ? "" : (r.stderr || "").slice(0, 500));
const t2 = Date.now();
check("run A under 120s", t1 - t0 < 120000, `${((t1 - t0) / 1000).toFixed(1)}s`);
check("run B under 120s", t2 - t1 < 120000, `${((t2 - t1) / 1000).toFixed(1)}s`);
const diff = spawnSync("diff", ["-r", runA, runB], { encoding: "utf8" });
check("two runs byte-identical", diff.status === 0, diff.stdout.slice(0, 300));

// Copy run A to the requested out dir for screenshots/dossier inspection.
rmSync(OUT, { recursive: true, force: true });
execSync(`cp -r "${runA}" "${OUT}"`);

// 2. Board checks.
const board = JSON.parse(readFileSync(join(OUT, "board.json"), "utf8"));
const rows = board.rows;
check("board rows 100-4000", rows.length >= 100 && rows.length <= 4000, `${rows.length} rows`);
check("board file <= 8 MiB", statSync(join(OUT, "board.json")).size <= 8 * 1024 * 1024);
const rowSlugs = rows.map((x) => x.slug);
check("slugs unique", new Set(rowSlugs).size === rowSlugs.length);
check("all slugs in snapshot", rowSlugs.every((s) => snapSlugs.has(s)));
check("watchlist fully covered", [...watchlist].every((s) => rowSlugs.includes(s)),
  `${[...watchlist].filter((s) => rowSlugs.includes(s)).length}/${watchlist.size}`);
const ranksOk = rows.every((x, i) => x.rank === i + 1);
check("ranks exactly 1..N in order", ranksOk);
const sortedOk = rows.every((x, i) => i === 0 || rows[i - 1].implied_value_usd >= x.implied_value_usd);
check("implied values non-increasing by rank", sortedOk);
check("implied values not all equal", new Set(rows.map((x) => x.implied_value_usd)).size > 1);
check("implied values positive ints <= 1e14",
  rows.every((x) => Number.isInteger(x.implied_value_usd) && x.implied_value_usd > 0 && x.implied_value_usd <= 1e14));
// v2 range honesty: lo/hi brackets the point, and both sit at point x/div the
// interval factor (exp of the LOO median log error), within integer rounding.
const ivf = board.model.intervalMultiple;
check("implied range lo/hi are positive ints bracketing the point",
  rows.every((x) => Number.isInteger(x.implied_value_lo_usd) && Number.isInteger(x.implied_value_hi_usd)
    && x.implied_value_lo_usd >= 1 && x.implied_value_lo_usd <= x.implied_value_usd
    && x.implied_value_usd <= x.implied_value_hi_usd),
  `factor x${ivf}`);
check("implied range == point x/div intervalMultiple (2% tolerance)",
  rows.every((x) => Math.abs(x.implied_value_hi_usd - x.implied_value_usd * ivf) / (x.implied_value_usd * ivf) < 0.02
    && Math.abs(x.implied_value_lo_usd - x.implied_value_usd / ivf) / (x.implied_value_usd / ivf) < 0.02));
check("intervalMultiple == exp(LOO median log error)",
  Math.abs(ivf - Math.exp(board.validation[0].baseMedianAbsLogError)) < 0.011,
  `x${ivf} vs LOO ${board.validation[0].baseMedianAbsLogError.toFixed(3)}`);
let stepsOk = true;
let stepsBad = "";
for (const x of rows) {
  if (!Array.isArray(x.farm_steps) || x.farm_steps.length < 3 || x.farm_steps.length > 12) { stepsOk = false; stepsBad = x.slug + " count"; break; }
  for (const s of x.farm_steps) {
    const t = s.trim();
    if (t.length < 20 || t.length > 600 || t !== s) { stepsOk = false; stepsBad = `${x.slug}: len ${t.length}`; break; }
  }
  if (!stepsOk) break;
}
check("farm steps 3-12 x 20-600 chars", stepsOk, stepsBad);
check("names non-empty", rows.every((x) => typeof x.name === "string" && x.name.trim().length > 0));

// 3. Dashboard files + no-network rule.
const dashDir = join(OUT, "dashboard");
const dashFiles = [];
(function walk(d) {
  for (const e of readdirSync(d, { withFileTypes: true })) {
    const p = join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.isFile()) dashFiles.push(p);
  }
})(dashDir);
const dashBytes = dashFiles.reduce((n, p) => n + statSync(p).size, 0);
check("dashboard has index.html + >=1 css + >=1 js",
  existsSync(join(dashDir, "index.html")) && dashFiles.some((p) => p.endsWith(".css")) && dashFiles.some((p) => p.endsWith(".js")));
check("dashboard <= 400 files and <= 4 MiB", dashFiles.length <= 400 && dashBytes <= 4 * 1024 * 1024, `${dashFiles.length} files, ${dashBytes} bytes`);
check("dashboard source < 64 KiB (judge reads it whole)", dashBytes < 65536, `${dashBytes} bytes`);
let netBad = "";
for (const p of dashFiles) {
  const text = readFileSync(p, "utf8");
  if (text.includes("http://") || text.includes("https://")) { netBad = p; break; }
}
check("no http:// or https:// anywhere in dashboard source", netBad === "", netBad);

// 4. Template bank + number/gas tables agreement (lib/farm.ts vs dashboard/app.js).
function delimitedBlock(path, marker) {
  const text = readFileSync(path, "utf8");
  const start = text.indexOf(`// ${marker}_BEGIN__`);
  const end = text.indexOf(`// ${marker}_END__`);
  if (start === -1 || end === -1) return null;
  return text.slice(start, end);
}
function templateBank(path) {
  const block = delimitedBlock(path, "__FARM_TEMPLATES");
  if (block === null) return null;
  const m = block.match(/FARM_TEMPLATES[^=]*=\s*\[([\s\S]*?)\n\];/);
  if (!m) return null;
  return JSON.parse("[" + m[1].replace(/,\s*$/, "") + "]");
}
function jsonLiteral(block, name) {
  const m = block.match(new RegExp(name + "[^=]*=\\s*(\\[[\\s\\S]*?\\]|\\{[\\s\\S]*?\\});"));
  if (!m) return null;
  // The tables are our own source literals; evaluate the literal (arrays
  // parse as JSON, objects have unquoted keys, so JSON alone cannot).
  return new Function("return (" + m[1] + ");")();
}
const libTemplates = templateBank(join(ROOT, "lib", "farm.ts"));
const appTemplates = templateBank(join(ROOT, "dashboard", "app.js"));
check("template banks extractable", libTemplates !== null && appTemplates !== null,
  `lib ${libTemplates?.length}, app ${appTemplates?.length}`);
check("template banks identical", JSON.stringify(libTemplates) === JSON.stringify(appTemplates));
const libNums = delimitedBlock(join(ROOT, "lib", "farm.ts"), "__FARM_NUMBERS");
const appNums = delimitedBlock(join(ROOT, "dashboard", "app.js"), "__FARM_NUMBERS");
check("TXS tables identical",
  JSON.stringify(jsonLiteral(libNums, "TXS_PER_TEMPLATE")) === JSON.stringify(jsonLiteral(appNums, "TXS")));
check("MINS tables identical",
  JSON.stringify(jsonLiteral(libNums, "MINS_PER_TEMPLATE")) === JSON.stringify(jsonLiteral(appNums, "MINS")));
const libGas = delimitedBlock(join(ROOT, "lib", "farm.ts"), "__FARM_GAS");
const appGas = delimitedBlock(join(ROOT, "dashboard", "app.js"), "__FARM_GAS");
check("GAS_TIER tables identical",
  JSON.stringify(jsonLiteral(libGas, "GAS_TIER")) === JSON.stringify(jsonLiteral(appGas, "GAS_TIER")));

// 5. Page steps expand to exactly the board's steps (same templates, same slots).
const dataJs = readFileSync(join(OUT, "dashboard", "data.js"), "utf8");
const dataMatch = dataJs.match(/window\.RADAR_DATA = (\{[\s\S]*\});\s*$/);
check("data.js parses", dataMatch !== null);
const data = JSON.parse(dataMatch[1]);
function fill(tpl, slots) {
  let out = tpl;
  for (const k of Object.keys(slots)) out = out.split("{" + k + "}").join(slots[k]);
  return out;
}
function money(n) {
  if (n >= 100) return "$" + Math.round(n).toLocaleString("en-US");
  return "$" + n.toFixed(2);
}
let agree = true;
let agreeBad = "";
const rowBySlug = new Map(rows.map((x) => [x.slug, x]));
// Source of truth for expansion: farm.ts itself (imported, not re-typed).
const farm = await import("../lib/farm.ts");
for (const r of data.rows) {
  const [slug, name, , , , , , , , , , stepRefs, farmChain, farmSize] = r;
  const perTx = farm.gasPerTx(farmChain);
  const expanded = stepRefs.map((tplIdx) => fill(farm.FARM_TEMPLATES[tplIdx], {
    name, chain: farmChain, size: Number(farmSize).toLocaleString("en-US"),
    gas: money(farm.TXS_PER_TEMPLATE[tplIdx] * perTx), mins: String(farm.MINS_PER_TEMPLATE[tplIdx]),
  }));
  const boardRow = rowBySlug.get(slug);
  if (!boardRow || JSON.stringify(expanded) !== JSON.stringify(boardRow.farm_steps)) {
    agree = false; agreeBad = slug; break;
  }
  // And the derived cost/hours/$/h/verdict must match board.json too.
  const mins = stepRefs.reduce((n, t) => n + farm.MINS_PER_TEMPLATE[t], 0);
  const cost = stepRefs.reduce((n, t) => n + farm.TXS_PER_TEMPLATE[t] * perTx, 0);
  const hours = Math.round((mins / 60) * 10) / 10;
  const usdph = hours > 0 ? Math.round(((boardRow.implied_value_usd * boardRow.launch_odds * 0.000025) / hours) * 100) / 100 : 0;
  if (Math.abs(cost - boardRow.farm_cost_usd) > 0.011 || Math.abs(hours - boardRow.farm_hours) > 0.001 ||
      Math.abs(usdph - boardRow.usd_per_hour) > 0.011) {
    agree = false; agreeBad = slug + " (cost/hours/$h)"; break;
  }
}
check("page-expanded steps == board.json farm_steps for all rows", agree, agreeBad);
check("data.js rows == board rows", data.rows.length === rows.length && data.rows.every((r) => rowBySlug.has(r[0])));
check("data.js meta carries the interval factor from board.json",
  data.meta.intervalMultiple === board.model.intervalMultiple && data.meta.intervalLogError === board.model.intervalLogError,
  `x${data.meta.intervalMultiple}, log ${data.meta.intervalLogError}`);

// 6. Screenshots: exactly 3, <= 512 KiB, PNG/JPEG, long side <= 1440, short >= 800.
function pngSize(buf) {
  if (buf[0] === 0x89 && buf[1] === 0x50) return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), type: "png" };
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let off = 2;
    while (off < buf.length) {
      if (buf[off] !== 0xff) break;
      const marker = buf[off + 1];
      const len = buf.readUInt16BE(off + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { w: buf.readUInt16BE(off + 7), h: buf.readUInt16BE(off + 5), type: "jpeg" };
      }
      off += 2 + len;
    }
  }
  return null;
}
const shotDir = join(OUT, "screenshots");
const shots = existsSync(shotDir) ? readdirSync(shotDir).filter((f) => !f.startsWith(".")).sort() : [];
check("exactly 3 screenshots", shots.length === 3, shots.join(", "));
let shotsOk = true;
let shotsBad = "";
for (const f of shots) {
  const p = join(shotDir, f);
  const size = statSync(p).size;
  const dims = pngSize(readFileSync(p));
  if (size > 512 * 1024 || !dims || Math.max(dims.w, dims.h) > 1440 || Math.min(dims.w, dims.h) < 800) {
    shotsOk = false; shotsBad = `${f}: ${size} bytes, ${dims ? dims.w + "x" + dims.h : "unreadable"}`; break;
  }
}
check("screenshots <= 512 KiB, long <= 1440, short >= 800", shotsOk, shotsBad);

// 7. Dossier: recompute and compare byte-for-byte; <= 1.5 MiB.
const dossierOnDisk = readFileSync(join(OUT, "dossier.json"));
check("dossier <= 1.5 MiB", dossierOnDisk.length <= 1.5 * 1024 * 1024, `${dossierOnDisk.length} bytes`);
// Recompute via the vendor library through a small node run.
const recompute = spawnSync("node", ["--input-type=module", "-e",
  "import { buildDossier } from " + JSON.stringify(join(ROOT, "vendor", "makefun-board.ts")) + ";" +
  "import { writeFileSync } from 'node:fs';" +
  "writeFileSync(" + JSON.stringify(join(ROOT, ".check-dossier.json")) + ", buildDossier(" + JSON.stringify(OUT) + ", { text_max_bytes: 65536 }));",
], { cwd: ROOT, encoding: "utf8" });
if (recompute.status !== 0) {
  check("dossier recomputes", false, (recompute.stderr || "").slice(0, 300));
} else {
  const fresh = readFileSync(join(ROOT, ".check-dossier.json"));
  check("dossier.json == buildDossier output, byte-for-byte", Buffer.compare(Buffer.from(dossierOnDisk), fresh) === 0,
    `disk ${dossierOnDisk.length} vs fresh ${fresh.length}`);
  rmSync(join(ROOT, ".check-dossier.json"), { force: true });
}

// 8. Model sanity: values the board claims.
check("model R2 in (0,1)", board.model.rSquared > 0 && board.model.rSquared < 1, `R2=${board.model.rSquared}`);
check("growth term dropped", board.model.growthTerm.includes("DROPPED"));
check("coverage adds to 758",
  board.coverage.rankable + board.coverage.hasToken + board.coverage.excludedPreToken === board.coverage.totalProtocols,
  `${board.coverage.rankable}+${board.coverage.hasToken}+${board.coverage.excludedPreToken}=${board.coverage.totalProtocols}`);
check("200 rows", rows.length === 200, `${rows.length}`);
check("version-flagged rows == 2", board.coverage.versionFlaggedRows === 2);

console.log(`\n${passes} passed, ${failures} failed`);
process.exit(failures === 0 ? 0 : 1);

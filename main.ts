// Token launch radar: entrypoint (Node 22, standard library only).
//
// Reads the sealed snapshot, fits the value model, ranks the board, and
// writes the deliverables. Deterministic: no clock, no randomness, no
// network, sorted iteration everywhere, so two runs over the same bytes
// write byte-identical output.
//
//   node main.ts [--input <snapshot.json>] [--output <dir>]
//
// Paths resolve in this order: CLI flags, then the grader's environment
// (MAKEFUN_INPUT_DIR / MAKEFUN_OUTPUT_DIR / MAKEFUN_BOT_DIR), then the
// local defaults (input/snapshot.json and out/ beside this file).

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, chmodSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildBoard, buildDashboardData } from "./lib/board.ts";
import type { Snapshot } from "./lib/model.ts";
import { buildDossier } from "./vendor/makefun-board.ts";

const BOT_DIR = process.env["MAKEFUN_BOT_DIR"] ?? dirname(fileURLToPath(import.meta.url));

function flagValue(argv: string[], name: string): string | null {
  const i = argv.indexOf(name);
  if (i === -1 || i + 1 >= argv.length) return null;
  return argv[i + 1] as string;
}

function resolveInput(argv: string[]): string {
  const fromFlag = flagValue(argv, "--input");
  if (fromFlag !== null) return resolve(fromFlag);
  if (process.env["MAKEFUN_INPUT_DIR"] !== undefined) return join(process.env["MAKEFUN_INPUT_DIR"], "snapshot.json");
  const local = join(BOT_DIR, "input", "snapshot.json");
  if (existsSync(local)) return local;
  return "/input/snapshot.json";
}

function resolveOutput(argv: string[]): string {
  const fromFlag = flagValue(argv, "--output");
  if (fromFlag !== null) return resolve(fromFlag);
  if (process.env["MAKEFUN_OUTPUT_DIR"] !== undefined) return process.env["MAKEFUN_OUTPUT_DIR"];
  return join(BOT_DIR, "out");
}

function copyTree(src: string, dst: string): void {
  mkdirSync(dst, { recursive: true });
  for (const entry of readdirSync(src, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const from = join(src, entry.name);
    const to = join(dst, entry.name);
    if (entry.isDirectory()) {
      copyTree(from, to);
    } else if (entry.isFile()) {
      copyFileSync(from, to);
      chmodSync(to, 0o644);
    }
  }
  chmodSync(dst, 0o755);
}

function main(): void {
  const argv = process.argv.slice(2);
  const inputPath = resolveInput(argv);
  const outputDir = resolveOutput(argv);
  const snapshot = JSON.parse(readFileSync(inputPath, "utf8")) as Snapshot;
  if (!Array.isArray(snapshot.protocols) || !Array.isArray(snapshot.watchlist)) {
    throw new Error("snapshot.json is not the expected shape: missing protocols/watchlist arrays");
  }
  const board = buildBoard(snapshot);

  mkdirSync(outputDir, { recursive: true });
  mkdirSync(join(outputDir, "dashboard"), { recursive: true });
  mkdirSync(join(outputDir, "screenshots"), { recursive: true });

  // dashboard/ and screenshots/ from the repo, then the generated data.
  copyTree(join(BOT_DIR, "dashboard"), join(outputDir, "dashboard"));
  copyTree(join(BOT_DIR, "screenshots"), join(outputDir, "screenshots"));

  const boardPath = join(outputDir, "board.json");
  writeFileSync(boardPath, JSON.stringify(board, null, 2) + "\n", "utf8");
  chmodSync(boardPath, 0o644);

  const data = buildDashboardData(board, snapshot);
  const dataPath = join(outputDir, "dashboard", "data.js");
  writeFileSync(dataPath, "window.RADAR_DATA = " + JSON.stringify(data) + ";\n", "utf8");
  chmodSync(dataPath, 0o644);

  const dossier = buildDossier(outputDir, { text_max_bytes: 65536 });
  const dossierPath = join(outputDir, "dossier.json");
  writeFileSync(dossierPath, dossier);
  chmodSync(dossierPath, 0o644);

  const m = board.model;
  const loo = board.validation[0] as { baseMedianAbsLogError: number };
  const ts = board.validation[1] as { baseMedianAbsLogError: number; baselineMedianAbsLogError: number | null };
  console.log(`rows=${board.rows.length} watchlist=${board.coverage.watchlistRanked}/${board.coverage.watchlistTotal}`);
  console.log(`comps: log(mcap) = ${m.intercept} + ${m.slope}*log(tvl), R2=${m.rSquared}, n=${m.fitN}`);
  console.log(`held-out: LOO median |log err|=${loo.baseMedianAbsLogError.toFixed(3)}, time-split=${ts.baseMedianAbsLogError.toFixed(3)} (baseline ${ts.baselineMedianAbsLogError === null ? "n/a" : ts.baselineMedianAbsLogError.toFixed(3)})`);
  console.log(`growth term: ${m.growthTerm}`);
  // Range honesty (v2): the board shows every implied value as its range.
  console.log(`range: implied values shown as point x/div ${m.intervalMultiple} (LOO median |log err|=${m.intervalLogError})`);
  console.log(`top row: ${board.rows[0]?.name} implied ${board.rows[0]?.implied_value_usd} (range ${board.rows[0]?.implied_value_lo_usd}–${board.rows[0]?.implied_value_hi_usd})`);
  console.log(`accounted: ${board.coverage.totalProtocols} protocols = ${board.coverage.rankable} rankable + ${board.coverage.hasToken} with token + ${board.coverage.excludedPreToken} excluded pre-token (${board.coverage.rankedRows} rows incl. ${board.coverage.versionFlaggedRows} version-flagged)`);
  console.log(`wrote ${boardPath}, ${dataPath}, ${dossierPath}`);
}

main();

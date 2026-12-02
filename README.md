# makefun-token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/123456jjjxl-commits/makefun-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/123456jjjxl-commits/makefun-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Launch Radar — a static dashboard that ranks 200 pre-token DeFi protocols by what their token launch would be worth, and shows how to farm each one. The value model is fitted on the sealed DefiLlama snapshot alone (2026-11-14, 758 protocols): a log-log comps curve, log(market cap) = 6.9646 + 0.5223 × log(TVL), R² = 0.1939 on the 128 protocols that already record a token, times empirical launch odds by category × age cohort (global rate 54.9%, shrunk toward the category rate, clamped 2–85%). Every term is kept only if it wins held-out: the 7-day-growth term was tested and dropped — it lost both leave-one-out (1.327 vs 1.224 median |log error|) and the time-split test (1.144 vs 1.124; the base curve beats the category-median baseline 1.614). All 40 watchlist protocols are covered; all 758 protocols are accounted for (198 rankable + 416 already recording a token + 144 excluded pre-token, with reasons). Every farm plan is generated from the protocol's own category, chains and TVL, with gas costs and time per step and a $/hour verdict (Strong 27 · Worth it 117 · Marginal 44 · Skip 12). `main.ts` (Node 22, standard library only) reads the snapshot, writes `board.json`, the dashboard data, and `dossier.json`, deterministically — two runs are byte-identical.

## Run it

```sh
node main.ts --input /input/snapshot.json --output out
```

Locally, drop the sealed snapshot at `input/snapshot.json` and run `node main.ts --output out` (or pass `--input <snapshot.json>`). Then open `out/dashboard/index.html` — no network needed. `node scripts/check.mjs` re-runs the program twice and checks the gate: board shape, watchlist coverage, ranking order, farm steps, dashboard size and no-network rule, screenshots, dossier match, and that the page's farm steps expand to exactly the board's.

---

<sub>Entered on [make.fun](https://make.fun/?ref=b9pvspgr&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>

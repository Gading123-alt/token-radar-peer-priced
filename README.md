# token-radar-peer-priced

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Gading123-alt/token-radar-peer-priced/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Gading123-alt/token-radar-peer-priced/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

**Token Radar — protocols with no token yet, priced by the neighbours whose token already trades.**
180 pre-token protocols ranked by implied value, all 40 watchlist protocols covered, 140 finds
below the $50M floor. The model is one line: TVL × the median mcap/TVL of token-trading peers
in the same category (winsorised, shrunk toward the global 0.205× median when a category has
few peers) × 7-day growth × years-tokenless × chain reach — every input from the sealed
DefiLlama snapshot, no name hardcoded. Each row carries a six-step farm plan with capital,
clock and cost; protocols whose token already trades are shown separately as the peer set
that sets the price and are never ranked.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

Writes `board.json` (180 rows), `dashboard/` (board, filter, per-protocol detail with farm
plan), `screenshots/` and `dossier.json`. Two runs are byte-identical.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>

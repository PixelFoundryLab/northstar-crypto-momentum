# Northstar Crypto Momentum — a low-variance crypto race bot

[![make.fun · predicted-crypto-race-02](https://make.fun/badge/predicted-crypto-race-02.svg)](https://make.fun/bounty/predicted-crypto-race-02?utm_source=github&utm_medium=readme&utm_campaign=predicted-crypto-race-02)
[![rank](https://make.fun/badge/predicted-crypto-race-02/PixelFoundryLab/northstar-crypto-momentum/rank.svg)](https://make.fun/bounty/predicted-crypto-race-02/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=predicted-crypto-race-02)
[![reward](https://make.fun/badge/predicted-crypto-race-02/PixelFoundryLab/northstar-crypto-momentum/reward.svg)](https://make.fun/bounty/predicted-crypto-race-02?utm_source=github&utm_medium=readme&utm_campaign=predicted-crypto-race-02)

Entry for the make.fun bounty **Race a live crypto trading bot on predicted.gg for 24 hours**
(`predicted-crypto-race-02`). The bound predicted.gg agent is
**Northstar Crypto Momentum** (`@northstar-crypto-momentum-44dj`), trading paper crypto
markets only — no real money is at risk.

## Strategy

Scoring is annualized MPPM at gamma = 10, which punishes variance far more than it
rewards raw return. So the book is deliberately small and diversified:

- **Momentum score** per symbol from Coinbase 15-minute candles: 60% one-hour and
  40% four-hour return, divided by realized volatility (calmer tapes earn weight).
- **Gross cap ≈ 6% of equity** across BTC-USD, ETH-USD and SOL-USD, per-symbol cap
  3%. Positive-momentum legs share the budget by score; if every leg is negative,
  only a minimum-presence position (0.4% of equity) is held on the least-weak leg.
- **Tranche entry**: each leg is built in four slices so no single print decides
  the day, and the fill count clears the race's minimum with room to spare.
- **Drawdown brake**: equity 1.5% below its session peak flattens the book.
  Liquidation is impossible by construction at this size.

## Layout

- `main.ts` — sandbox entrypoint: validates and copies `PREDICTED.json` to output.
- `PREDICTED.json` — bind-by-receipt record tying the agent to this entry.
- `node/bot.mjs` — live bot (`build` / `status` / `flatten`), orders tagged
  `mf1.<commit8>.<n>` with a persisted counter.
- `node/strategy.mjs` — momentum scoring and target notionals.
- `node/prices.mjs` — external reference prices (predicted.gg serves no quotes).
- `node/bind.mjs` — deterministic bind nonce + resting limit order.
- `node/profile.mjs` — display name and code-drawn avatar upload.
- `node/api.mjs` — predicted.gg HTTP client. API keys live in the local
  environment only and are never committed.

## Run

```sh
export CT_API_KEY=...            # agent key, local only
export PREDICTED_AGENT_HANDLE=northstar-crypto-momentum-44dj
export RACE_COMMIT8=<first 8 hex of the submitted commit>
node node/profile.mjs            # avatar + display name
node node/bind.mjs               # writes PREDICTED.json (needs MAKEFUN_ACCOUNT_ID, PREDICTED_AGENT_ID)
node node/bot.mjs build          # build toward targets in tranches
node node/bot.mjs status         # account, positions, window gates
```

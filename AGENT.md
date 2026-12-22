# AGENT.md — Northstar Crypto Momentum

Entry for make.fun `predicted-crypto-race-02` (predicted.gg paper crypto race).

- Sandbox entrypoint `main.ts` runs offline, takes no secrets, validates the
  bind receipt shape and copies `PREDICTED.json` to `/output/PREDICTED.json`.
- Live trading runs locally via `node/bot.mjs` against https://api.predicted.gg
  with `CT_API_KEY` from the environment. Never commit keys or state files.
- Every race order carries `client_order_id` = `mf1.<commit8>.<n>`; the counter
  persists in `.bot-state.json` (gitignored) so restarts never reuse an id.
- Crypto only (`asset_class: "crypto"`), gross exposure capped near 6% of
  equity, drawdown brake flattens at -1.5% from session peak.
- Objective: maximize MPPM(gamma=10), minimize max drawdown; never risk
  liquidation (scored -100).

// Northstar Crypto Momentum — live race bot (Node 22, stdlib only).
//
// Runs on the entrant's own machine against predicted.gg paper crypto
// markets. Every race order is tagged mf1.<commit8>.<n> with a monotonically
// increasing counter persisted in a local state file (outside the repo), so
// restarts never reuse a client_order_id.
//
// Modes:
//   node node/bot.mjs build     Build toward target notionals in tranches.
//   node node/bot.mjs status    Print account, positions and window gates.
//   node node/bot.mjs flatten   Sell every crypto position (drawdown brake).
//
// Environment: CT_API_KEY, RACE_COMMIT8, PREDICTED_AGENT_HANDLE,
// optional TRANCHES (default 4), STATE_FILE, HANDLE.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { getAccount, getPositions, getWindow, placeOrder, requiredEnv } from './api.mjs';
import { DRAWDOWN_BRAKE, SYMBOLS, describeScores, scoreSymbols, targetNotionals } from './strategy.mjs';

const COMMIT8_RE = /^[0-9a-f]{8}$/;
const WINDOW_FROM = '2026-12-21T21:15:00Z';
const WINDOW_TO = '2026-12-22T21:15:00Z';

function statePath() {
  return process.env.STATE_FILE || new URL('../.bot-state.json', import.meta.url).pathname;
}

function loadState() {
  const path = statePath();
  if (existsSync(path)) {
    try {
      return JSON.parse(readFileSync(path, 'utf8'));
    } catch {
      /* fall through to fresh state */
    }
  }
  return { seq: 0, peakEquity: 0 };
}

function saveState(state) {
  writeFileSync(statePath(), `${JSON.stringify(state, null, 2)}\n`, 'utf8');
}

function nextTag(state, commit8) {
  state.seq += 1;
  saveState(state);
  return `mf1.${commit8}.${state.seq}`;
}

async function marketOrder(state, commit8, { symbol, side, notional, qty }) {
  const clientOrderId = nextTag(state, commit8);
  const request = {
    client_order_id: clientOrderId,
    symbol,
    asset_class: 'crypto',
    side,
    type: 'market',
    time_in_force: 'gtc',
  };
  if (notional != null) request.notional = notional.toFixed(2);
  if (qty != null) request.qty = String(qty);
  const accepted = await placeOrder(request);
  const status = accepted.order?.status ?? 'accepted';
  const filled = accepted.order?.filled_qty ?? accepted.receipt?.filled_qty ?? '?';
  console.log(
    `${new Date().toISOString()} ${side} ${symbol} ${notional != null ? `$${notional.toFixed(2)}` : qty} tag=${clientOrderId} status=${status} filled_qty=${filled}`,
  );
  return accepted;
}

async function build(state, commit8) {
  const tranches = Math.max(1, Number(process.env.TRANCHES ?? '4'));
  const account = await getAccount();
  const equity = Number(account.equity);
  state.peakEquity = Math.max(state.peakEquity || 0, equity);
  saveState(state);
  if (state.peakEquity > 0 && equity < state.peakEquity * (1 - DRAWDOWN_BRAKE)) {
    console.log(`drawdown brake: equity ${equity} vs peak ${state.peakEquity}; flattening`);
    return flatten(state, commit8);
  }
  const scored = await scoreSymbols();
  console.log(describeScores(scored));
  const targets = targetNotionals(scored, equity);
  const positions = new Map((await getPositions()).map((p) => [p.symbol, p]));
  for (const symbol of SYMBOLS) {
    const target = targets.get(symbol) ?? 0;
    const held = positions.get(symbol);
    const heldValue = held ? Math.abs(Number(held.qty)) * Number(held.mark_price ?? 0) : 0;
    const remaining = target - heldValue;
    console.log(`${symbol}: target $${target.toFixed(2)} held $${heldValue.toFixed(2)} remaining $${remaining.toFixed(2)}`);
    if (remaining < 50) continue;
    const trancheNotional = remaining / tranches;
    for (let i = 0; i < tranches; i++) {
      await marketOrder(state, commit8, { symbol, side: 'buy', notional: trancheNotional });
    }
  }
}

async function flatten(state, commit8) {
  const positions = await getPositions();
  for (const p of positions) {
    const qty = Number(p.qty);
    if (!qty) continue;
    await marketOrder(state, commit8, {
      symbol: p.symbol,
      side: qty > 0 ? 'sell' : 'buy',
      qty: Math.abs(qty),
    });
  }
}

async function status() {
  const handle = process.env.PREDICTED_AGENT_HANDLE || process.env.HANDLE;
  const account = await getAccount();
  const positions = await getPositions();
  console.log(
    `equity=${account.equity} cash=${account.cash} realized=${account.realized_pnl} unrealized=${account.unrealized_pnl} fees=${account.fees_total}`,
  );
  for (const p of positions) {
    console.log(`position ${p.symbol} qty=${p.qty} mark=${p.mark_price ?? '?'} upl=${p.unrealized_pnl ?? '?'}`);
  }
  if (handle) {
    const win = await getWindow(handle, WINDOW_FROM, WINDOW_TO);
    console.log(`window: ${JSON.stringify(win).slice(0, 1500)}`);
  }
}

async function main() {
  const mode = process.argv[2] || 'status';
  const commit8 = requiredEnv('RACE_COMMIT8').toLowerCase();
  if (!COMMIT8_RE.test(commit8)) throw new Error('RACE_COMMIT8 must be 8 hex chars');
  const state = loadState();
  if (mode === 'build') await build(state, commit8);
  else if (mode === 'flatten') await flatten(state, commit8);
  else if (mode === 'status') await status();
  else throw new Error(`unknown mode: ${mode}`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});

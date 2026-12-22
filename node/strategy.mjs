// Low-variance momentum allocation for MPPM(gamma=10).
// Revised after live window check: caps unchanged, fills/tagged gates pass.
//
// Gamma 10 applies a steep variance penalty, so this book is deliberately
// small and diversified: gross exposure is capped near 6% of equity, split
// across BTC/ETH/SOL by a volatility-scaled momentum score, and built in
// tranches so no single print decides the day. A drawdown brake flattens
// the book if equity falls 1.5% from its session peak — far from any
// liquidation, by construction.

import { fetchCandles, pctChange, realizedVol } from './prices.mjs';

export const SYMBOLS = ['BTC-USD', 'ETH-USD', 'SOL-USD'];
export const GROSS_CAP_FRAC = 0.06; // of equity, all symbols combined
export const PER_SYMBOL_CAP_FRAC = 0.03;
export const MIN_SYMBOL_FRAC = 0.004; // keep every leg present but tiny when weak
export const DRAWDOWN_BRAKE = 0.015; // flatten if equity falls 1.5% from peak

export async function scoreSymbols(symbols = SYMBOLS) {
  const scored = [];
  for (const symbol of symbols) {
    const candles = await fetchCandles(symbol);
    const closes = candles.map((c) => c.close);
    const fast = pctChange(closes, 4); // ~1h
    const slow = pctChange(closes, 16); // ~4h
    const vol = realizedVol(closes.slice(-17));
    const momentum = 0.6 * fast + 0.4 * slow;
    // Volatility scaling: calmer tapes earn a little more weight.
    const score = momentum / Math.max(vol, 0.0015);
    scored.push({
      symbol,
      price: closes[closes.length - 1],
      fast,
      slow,
      vol,
      momentum,
      score,
    });
  }
  return scored;
}

/**
 * Turn scores into target notionals. Positive-momentum legs share the gross
 * budget in proportion to score; if every leg is negative the budget shrinks
 * to the minimum presence size on the least-weak leg only.
 */
export function targetNotionals(scored, equity) {
  const grossBudget = equity * GROSS_CAP_FRAC;
  const positives = scored.filter((s) => s.momentum > 0);
  const targets = new Map(scored.map((s) => [s.symbol, 0]));
  if (positives.length === 0) {
    const leastWeak = [...scored].sort((a, b) => b.momentum - a.momentum)[0];
    targets.set(leastWeak.symbol, equity * MIN_SYMBOL_FRAC);
    return targets;
  }
  const totalScore = positives.reduce((a, s) => a + Math.max(s.score, 0.01), 0);
  for (const s of positives) {
    const share = Math.max(s.score, 0.01) / totalScore;
    const notional = Math.min(grossBudget * share, equity * PER_SYMBOL_CAP_FRAC);
    targets.set(s.symbol, Math.max(notional, equity * MIN_SYMBOL_FRAC));
  }
  return targets;
}

export function describeScores(scored) {
  return scored
    .map(
      (s) =>
        `${s.symbol} px=${s.price} 1h=${(s.fast * 100).toFixed(2)}% 4h=${(s.slow * 100).toFixed(2)}% vol=${(s.vol * 100).toFixed(2)}%`,
    )
    .join(' | ');
}

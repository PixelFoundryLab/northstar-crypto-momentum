// External reference prices. predicted.gg serves no market quotes by design,
// so momentum is measured on Coinbase Exchange public 15-minute candles.

const COINBASE = 'https://api.exchange.coinbase.com';
const USER_AGENT = 'northstar-crypto-momentum/1.0';

export async function fetchCandles(symbol, granularitySec = 900, count = 40) {
  const end = new Date();
  const start = new Date(end.getTime() - granularitySec * count * 1000);
  const q = new URLSearchParams({
    granularity: String(granularitySec),
    start: start.toISOString(),
    end: end.toISOString(),
  });
  const res = await fetch(`${COINBASE}/products/${symbol}/candles?${q}`, {
    headers: { accept: 'application/json', 'user-agent': USER_AGENT },
  });
  if (!res.ok) throw new Error(`Coinbase candles HTTP ${res.status} for ${symbol}`);
  const rows = await res.json();
  // Rows: [time, low, high, open, close, volume], newest first.
  return rows
    .map((r) => ({ time: r[0], low: r[1], high: r[2], open: r[3], close: r[4], volume: r[5] }))
    .sort((a, b) => a.time - b.time);
}

export function pctChange(closes, barsBack) {
  if (closes.length <= barsBack) return 0;
  const then = closes[closes.length - 1 - barsBack];
  const now = closes[closes.length - 1];
  return then > 0 ? now / then - 1 : 0;
}

export function realizedVol(closes) {
  if (closes.length < 3) return 0;
  const rets = [];
  for (let i = 1; i < closes.length; i++) {
    if (closes[i - 1] > 0) rets.push(Math.log(closes[i] / closes[i - 1]));
  }
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const variance = rets.reduce((a, b) => a + (b - mean) ** 2, 0) / rets.length;
  return Math.sqrt(variance);
}

// Bind-by-receipt for predicted-crypto-race-02 (Node 22, stdlib only).
// Computes the deterministic mf1: nonce from the competition slug, the
// make.fun account id and the predicted.gg agent id, places one
// far-below-touch resting limit buy on BTC-USD carrying that nonce as its
// client_order_id, and writes { handle, order, receipt } to PREDICTED.json
// at the repository root. The resting order never fills, so it cannot
// pollute the race window's fill counts.
//
// Environment: CT_API_KEY, MAKEFUN_ACCOUNT_ID, PREDICTED_AGENT_ID,
// PREDICTED_AGENT_HANDLE. Optional: COMPETITION_SLUG, PREDICTED_OUT.

import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { placeOrder, requiredEnv } from './api.mjs';

const BASE32_ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567';

export function toLowerBase32(bytes) {
  let out = '';
  let buffer = 0;
  let bits = 0;
  for (const b of bytes) {
    buffer = (buffer << 8) | b;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += BASE32_ALPHABET[(buffer >>> bits) & 31];
    }
  }
  if (bits > 0) out += BASE32_ALPHABET[(buffer << (5 - bits)) & 31];
  return out;
}

export function computeBindNonce(slug, makefunAccountId, agentId) {
  const preimage = `makefun predicted bind v1\n${slug}\n${makefunAccountId}\n${agentId}`;
  const digest = createHash('sha256').update(preimage, 'utf8').digest();
  return `mf1:${toLowerBase32(digest).slice(0, 40)}`;
}

async function main() {
  const slug = process.env.COMPETITION_SLUG?.trim() || 'predicted-crypto-race-02';
  const accountId = requiredEnv('MAKEFUN_ACCOUNT_ID');
  const agentId = requiredEnv('PREDICTED_AGENT_ID');
  const handle = requiredEnv('PREDICTED_AGENT_HANDLE');
  const outPath = resolve(process.env.PREDICTED_OUT?.trim() || new URL('../PREDICTED.json', import.meta.url).pathname);

  const nonce = computeBindNonce(slug, accountId, agentId);
  const accepted = await placeOrder({
    client_order_id: nonce,
    symbol: 'BTC-USD',
    asset_class: 'crypto',
    side: 'buy',
    type: 'limit',
    qty: '0.0001',
    limit_price: '1',
    time_in_force: 'gtc',
  });
  const payload = { handle, order: accepted.order, receipt: accepted.receipt };
  writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  console.log(`bind receipt for @${handle} nonce=${nonce} written to ${outPath}`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});

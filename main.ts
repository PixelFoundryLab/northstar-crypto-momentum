// Northstar Crypto Momentum — sandbox entrypoint (Node 22, stdlib only).
// The make.fun sandbox is network-isolated and takes no secrets: this program
// validates the bind receipt's shape, then copies PREDICTED.json byte-for-byte
// from the repository root (/bot) to /output/PREDICTED.json. Live trading
// runs on the entrant's own machine via node/bot.mjs.

import { copyFileSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const BOT_DIR = process.env.MAKEFUN_BOT_DIR ?? '/bot';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const MAX_BIND_BYTES = 16384;
const NONCE_RE = /^mf1:[a-z2-7]{40}$/;

function fail(message: string): never {
  console.error(`northstar-crypto-momentum: ${message}`);
  process.exit(1);
}

const source = join(BOT_DIR, 'PREDICTED.json');
let raw: string;
try {
  const size = statSync(source).size;
  if (size > MAX_BIND_BYTES) fail(`PREDICTED.json is ${size} bytes, over the ${MAX_BIND_BYTES} cap`);
  raw = readFileSync(source, 'utf8');
} catch (err) {
  fail(`cannot read ${source}: ${(err as Error).message}`);
}

let doc: any;
try {
  doc = JSON.parse(raw!);
} catch {
  fail('PREDICTED.json is not valid JSON');
}
if (!doc || typeof doc !== 'object') fail('PREDICTED.json must be a JSON object');
if (typeof doc.handle !== 'string' || doc.handle.length === 0) fail('PREDICTED.json needs a handle');
if (!doc.order || typeof doc.order !== 'object') fail('PREDICTED.json needs an order object');
if (!doc.receipt || typeof doc.receipt !== 'object') fail('PREDICTED.json needs a receipt object');
if (typeof doc.receipt.signature !== 'string' || doc.receipt.signature.length === 0) {
  fail('receipt.signature is missing');
}
const nonce = doc.order.client_order_id;
if (typeof nonce !== 'string' || !NONCE_RE.test(nonce)) {
  fail('order.client_order_id is not a mf1: bind nonce');
}
if (doc.order.asset_class !== 'crypto') fail('bind order asset_class must be crypto');

mkdirSync(OUTPUT_DIR, { recursive: true });
copyFileSync(source, join(OUTPUT_DIR, 'PREDICTED.json'));
console.log(`northstar-crypto-momentum: bind receipt for @${doc.handle} copied to output`);

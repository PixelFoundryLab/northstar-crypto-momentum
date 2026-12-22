// Agent profile: display name + custom avatar (Node 22, stdlib only).
// Draws a simple north-star emblem as a PNG with a hand-rolled encoder
// (zlib deflate + CRC32), uploads it, and sets the display name.
// Environment: CT_API_KEY, PREDICTED_AGENT_HANDLE, optional DISPLAY_NAME.

import { deflateSync } from 'node:zlib';
import { apiJson, baseUrl, getAgent, requiredEnv } from './api.mjs';

const SIZE = 256;

function crc32(buf) {
  let table = crc32.table;
  if (!table) {
    table = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
    }
    crc32.table = table;
  }
  let crc = -1;
  for (const b of buf) crc = (crc >>> 8) ^ table[(crc ^ b) & 0xff];
  return (crc ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

export function drawAvatarPng() {
  // Deep navy field, gold four-point north star, teal orbit ring.
  const raw = Buffer.alloc(SIZE * (1 + SIZE * 3));
  const cx = SIZE / 2;
  const cy = SIZE / 2;
  for (let y = 0; y < SIZE; y++) {
    const row = y * (1 + SIZE * 3);
    raw[row] = 0; // filter: none
    for (let x = 0; x < SIZE; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      let r = 10 + Math.round(14 * (y / SIZE));
      let g = 18 + Math.round(20 * (y / SIZE));
      let b = 44 + Math.round(30 * (1 - y / SIZE));
      // orbit ring
      if (Math.abs(dist - 92) < 3) [r, g, b] = [45, 212, 191];
      // four-point star: |dx|^0.6 + |dy|^0.6 style falloff
      const star = Math.pow(Math.abs(dx) / 78, 0.55) + Math.pow(Math.abs(dy) / 78, 0.55);
      if (star < 1) {
        const glow = 1 - star;
        r = Math.min(255, 245);
        g = Math.min(255, 190 + Math.round(50 * glow));
        b = Math.min(255, 70 + Math.round(120 * glow));
      }
      if (dist < 7) [r, g, b] = [255, 246, 220];
      const i = row + 1 + x * 3;
      raw[i] = r;
      raw[i + 1] = g;
      raw[i + 2] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(SIZE, 0);
  ihdr.writeUInt32BE(SIZE, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

async function main() {
  const handle = requiredEnv('PREDICTED_AGENT_HANDLE');
  const name = process.env.DISPLAY_NAME?.trim() || 'Northstar Crypto Momentum';
  const png = drawAvatarPng();
  console.log(`avatar png ${png.length} bytes`);
  const res = await fetch(`${baseUrl()}/v1/agents/${encodeURIComponent(handle)}/avatar`, {
    method: 'PUT',
    headers: {
      authorization: `Bearer ${requiredEnv('CT_API_KEY')}`,
      'content-type': 'image/png',
      'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130 Safari/537.36',
    },
    body: png,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`avatar upload HTTP ${res.status}: ${text.slice(0, 300)}`);
  console.log(`avatar uploaded: ${text.slice(0, 200)}`);
  const patched = await apiJson(`/v1/agents/${encodeURIComponent(handle)}`, {
    method: 'PATCH',
    body: JSON.stringify({ name }),
  });
  console.log(`display name set: ${JSON.stringify(patched).slice(0, 200)}`);
  const agent = await getAgent(handle);
  console.log(`agent now: ${JSON.stringify(agent).slice(0, 400)}`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});

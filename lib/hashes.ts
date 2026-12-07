// CRC32 (IEEE 802.3) and MD5 (RFC 1321) for short UTF-8 strings. Book ch. 8 p.7, Table 8-2 compares them with SHA-1 (lib/sha1.ts).
// Synchronous on purpose: the chapter 8 sandbox hashes a few hundred URLs per render (memoized in lib/model.ts).
// Checked against Node's zlib.crc32 and crypto.createHash('md5'), including the book's Table 8-2 URL.

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();

export function crc32Num(msg:string): number {
  let c = 0xffffffff;
  for (const b of new TextEncoder().encode(msg)) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
export const crc32 = (msg:string) => crc32Num(msg).toString(16).padStart(8, '0');

const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0);
const rotl = (x:number, n:number) => (x << n) | (x >>> (32 - n));

export function md5(msg:string): string {
  const bytes = new TextEncoder().encode(msg);
  const len = bytes.length;
  const blocks = ((len + 8) >> 6) + 1;              // room for 0x80 and the 64-bit length
  const words = new Uint32Array(blocks * 16);
  for (let i = 0; i < len; i++) words[i >> 2] |= bytes[i] << ((i & 3) * 8);   // little-endian
  words[len >> 2] |= 0x80 << ((len & 3) * 8);
  words[blocks * 16 - 2] = (len * 8) >>> 0;
  words[blocks * 16 - 1] = Math.floor(len * 8 / 2 ** 32);

  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  for (let b = 0; b < blocks; b++) {
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F:number, g:number;
      if (i < 16) { F = (B & C) | (~B & D); g = i; }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
      else { F = C ^ (B | ~D); g = (7 * i) % 16; }
      F = (F + A + K[i] + words[b * 16 + g]) >>> 0;
      A = D; D = C; C = B; B = (B + rotl(F, S[(i >> 4) * 4 + (i & 3)])) >>> 0;
    }
    a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
  }
  return [a0, b0, c0, d0].map(h => [0, 8, 16, 24].map(s => ((h >>> s) & 0xff).toString(16).padStart(2, '0')).join('')).join('');
}

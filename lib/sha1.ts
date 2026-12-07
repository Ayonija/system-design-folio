// SHA-1 (FIPS 180-4) for short UTF-8 strings. Book ch. 5 p.5 uses SHA-1 as the ring's hash function.
// Synchronous on purpose: the sandbox hashes thousands of keys per render (memoized in lib/model.ts).
// Checked against Node's crypto.createHash('sha1') for the strings the chapter uses.

const rotl = (x:number, n:number) => (x << n) | (x >>> (32 - n));

export function sha1(msg:string): string {
  const bytes = new TextEncoder().encode(msg);
  const len = bytes.length;
  const blocks = ((len + 8) >> 6) + 1;              // room for 0x80 and the 64-bit length
  const words = new Uint32Array(blocks * 16);
  for (let i = 0; i < len; i++) words[i >> 2] |= bytes[i] << (24 - (i & 3) * 8);
  words[len >> 2] |= 0x80 << (24 - (len & 3) * 8);
  words[blocks * 16 - 1] = (len * 8) >>> 0;
  words[blocks * 16 - 2] = Math.floor(len * 8 / 2 ** 32);

  let h0 = 0x67452301, h1 = 0xefcdab89, h2 = 0x98badcfe, h3 = 0x10325476, h4 = 0xc3d2e1f0;
  const w = new Uint32Array(80);
  for (let b = 0; b < blocks; b++) {
    for (let t = 0; t < 16; t++) w[t] = words[b * 16 + t];
    for (let t = 16; t < 80; t++) w[t] = rotl(w[t - 3] ^ w[t - 8] ^ w[t - 14] ^ w[t - 16], 1);
    let a = h0, bb = h1, c = h2, d = h3, e = h4;
    for (let t = 0; t < 80; t++) {
      const [f, k] = t < 20 ? [(bb & c) | (~bb & d), 0x5a827999]
        : t < 40 ? [bb ^ c ^ d, 0x6ed9eba1]
        : t < 60 ? [(bb & c) | (bb & d) | (c & d), 0x8f1bbcdc]
        : [bb ^ c ^ d, 0xca62c1d6];
      const tmp = (rotl(a, 5) + f + e + k + w[t]) >>> 0;
      e = d; d = c; c = rotl(bb, 30) >>> 0; bb = a; a = tmp;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + bb) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0; h4 = (h4 + e) >>> 0;
  }
  return [h0, h1, h2, h3, h4].map(h => h.toString(16).padStart(8, '0')).join('');
}

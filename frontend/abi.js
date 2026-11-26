// Minimal keccak256 + ABI encode/decode. No dependencies, so nothing is loaded from a CDN.
(function (root) {
  "use strict";
  const MASK = (1n << 64n) - 1n;
  const RC = [
    0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an, 0x8000000080008000n,
    0x000000000000808bn, 0x0000000080000001n, 0x8000000080008081n, 0x8000000000008009n,
    0x000000000000008an, 0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an,
    0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n,
    0x8000000000008002n, 0x8000000000000080n, 0x000000000000800an, 0x800000008000000an,
    0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n,
  ];
  const ROT = [0, 1, 62, 28, 27, 36, 44, 6, 55, 20, 3, 10, 43, 25, 39, 41, 45, 15, 21, 8, 18, 2, 61, 56, 14];
  const rotl = (x, n) => (n === 0 ? x : ((x << BigInt(n)) | (x >> BigInt(64 - n))) & MASK);

  function keccakF(s) {
    for (let r = 0; r < 24; r++) {
      const C = [0, 1, 2, 3, 4].map((x) => s[x] ^ s[x + 5] ^ s[x + 10] ^ s[x + 15] ^ s[x + 20]);
      for (let x = 0; x < 5; x++) {
        const d = C[(x + 4) % 5] ^ rotl(C[(x + 1) % 5], 1);
        for (let y = 0; y < 25; y += 5) s[x + y] ^= d;
      }
      const B = new Array(25);
      for (let x = 0; x < 5; x++)
        for (let y = 0; y < 5; y++) B[y + 5 * ((2 * x + 3 * y) % 5)] = rotl(s[x + 5 * y], ROT[x + 5 * y]);
      for (let x = 0; x < 5; x++)
        for (let y = 0; y < 25; y += 5) s[x + y] = B[x + y] ^ (~B[((x + 1) % 5) + y] & MASK & B[((x + 2) % 5) + y]);
      s[0] ^= RC[r];
    }
  }

  function keccak256(bytes) {
    const rate = 136;
    const padLen = rate - (bytes.length % rate);
    const msg = new Uint8Array(bytes.length + padLen);
    msg.set(bytes);
    msg[bytes.length] ^= 0x01;
    msg[msg.length - 1] ^= 0x80;
    const s = new Array(25).fill(0n);
    for (let off = 0; off < msg.length; off += rate) {
      for (let i = 0; i < rate / 8; i++) {
        let v = 0n;
        for (let b = 7; b >= 0; b--) v = (v << 8n) | BigInt(msg[off + i * 8 + b]);
        s[i] ^= v;
      }
      keccakF(s);
    }
    const out = new Uint8Array(32);
    for (let i = 0; i < 4; i++) for (let b = 0; b < 8; b++) out[i * 8 + b] = Number((s[i] >> BigInt(8 * b)) & 0xffn);
    return out;
  }

  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const toHex = (u8) => Array.from(u8, (b) => b.toString(16).padStart(2, "0")).join("");
  const fromHex = (h) => {
    h = h.replace(/^0x/, "");
    const u = new Uint8Array(h.length / 2);
    for (let i = 0; i < u.length; i++) u[i] = parseInt(h.substr(i * 2, 2), 16);
    return u;
  };
  const keccakHex = (str) => "0x" + toHex(keccak256(enc.encode(str)));
  const selector = (sig) => toHex(keccak256(enc.encode(sig))).slice(0, 8);

  const word = (n) => BigInt(n).toString(16).padStart(64, "0");
  const isDynamic = (t) => t === "string" || t === "bytes";

  function encodeStatic(type, v) {
    if (type === "address") {
      if (!/^0x[0-9a-fA-F]{40}$/.test(v)) throw new Error("Invalid address: " + v);
      return v.slice(2).toLowerCase().padStart(64, "0");
    }
    if (type === "bool") return word(v ? 1 : 0);
    if (type === "bytes32") return v.replace(/^0x/, "").padEnd(64, "0");
    if (type.startsWith("uint")) {
      const n = BigInt(v);
      if (n < 0n) throw new Error("Negative numbers are not allowed");
      return word(n);
    }
    throw new Error("Unsupported type: " + type);
  }

  function encodeDynamic(v) {
    const b = typeof v === "string" ? enc.encode(v) : v;
    const padded = Math.ceil(b.length / 32) * 32;
    const body = new Uint8Array(padded);
    body.set(b);
    return word(b.length) + toHex(body);
  }

  function encode(types, values) {
    let head = "", tail = "";
    const headSize = 32 * types.length;
    types.forEach((t, i) => {
      if (isDynamic(t)) {
        head += word(headSize + tail.length / 2);
        tail += encodeDynamic(values[i]);
      } else head += encodeStatic(t, values[i]);
    });
    return head + tail;
  }

  function encodeCall(sig, types, values) {
    return "0x" + selector(sig) + encode(types, values);
  }

  // decode(types, hex, base) where hex has no 0x. Supports static types and string.
  function decode(types, hex, base = 0) {
    hex = hex.replace(/^0x/, "");
    const readWord = (pos) => hex.substr(pos * 2, 64);
    return types.map((t, i) => {
      const w = readWord(base + i * 32);
      if (t === "address") return "0x" + w.slice(24);
      if (t === "bool") return BigInt("0x" + w) !== 0n;
      if (t === "bytes32") return "0x" + w;
      if (t.startsWith("uint")) return BigInt("0x" + w);
      if (t === "string") {
        const off = base + Number(BigInt("0x" + w));
        const len = Number(BigInt("0x" + readWord(off)));
        return dec.decode(fromHex(hex.substr((off + 32) * 2, len * 2)));
      }
      throw new Error("Unsupported type: " + t);
    });
  }

  root.ABI = { keccak256, keccakHex, selector, encode, encodeCall, decode, toHex, fromHex };
})(typeof window !== "undefined" ? window : globalThis);

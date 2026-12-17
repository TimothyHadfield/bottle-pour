// Bottle Pour online: the game in the shape the shared online kit wants (js/online.js = _online/online.js).
// The pour physics and match rules are pour.mjs (the same ones the one-phone and vs-computer games use).
//
// Two seats, each on their own phone. A round:
//   ready: each taps Start round (both in = the round starts on both phones: 3-2-1, Pour!)
//   pour:  each phone runs the pour itself, from its own finger, with the shared physics. When its pour is
//          over it sends only a LOCK: a SHA-256 of "ml|spill|salt". The amount never leaves the phone yet.
//   open:  once both are locked, each phone sends its amount + salt; the host checks it against the lock.
//          A pour can't be changed after the other side is known, and no phone (not even the host's, which
//          holds the room) gets the other amount before its own is locked in.
//   then the point is scored (pour.mjs endRound) and both phones show the same fill-up reveal.
// Lag can't change a result: each amount comes from that phone's own hold, timed on that phone, and the
// result is worked out only when both amounts are in, in whatever order they arrive.
// A seat the kit hands to a computer (its person was away) pours a blind share and never presses
// Play again for the people.
import { CFG, EMPTY, newMatch, endRound } from "./pour.mjs";

const clean = (s, n) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, n);
export const r3 = (x) => Math.round(x * 1000) / 1000;

// ------------------------------------------------------------------ SHA-256 (sync, so the host's apply can check)
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
export function sha256(str) {
  const bytes = Array.from(new TextEncoder().encode(String(str)));
  const bits = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 7; i >= 0; i--) bytes.push(i >= 4 ? 0 : (bits >>> (i * 8)) & 0xff);
  const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const W = new Uint32Array(64), rot = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < bytes.length; o += 64) {
    for (let t = 0; t < 16; t++) W[t] = (bytes[o + 4 * t] << 24) | (bytes[o + 4 * t + 1] << 16) | (bytes[o + 4 * t + 2] << 8) | bytes[o + 4 * t + 3];
    for (let t = 16; t < 64; t++) {
      const s0 = rot(W[t - 15], 7) ^ rot(W[t - 15], 18) ^ (W[t - 15] >>> 3), s1 = rot(W[t - 2], 17) ^ rot(W[t - 2], 19) ^ (W[t - 2] >>> 10);
      W[t] = W[t - 16] + s0 + W[t - 7] + s1;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let t = 0; t < 64; t++) {
      const t1 = (h + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[t] + W[t]) >>> 0;
      const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  return Array.from(H, (x) => x.toString(16).padStart(8, "0")).join("");
}

// ------------------------------------------------------------------ what a phone sends
// the sealed pour: what the phone keeps (ml, spill, salt) and the lock it sends (only the hash)
export function sealPour(ml, spilled, salt) {
  const p = { ml: r3(Math.max(0, ml)), sp: !!spilled, salt: String(salt) };
  return { secret: p, lock: { t: "lock", h: sha256(`${p.ml}|${p.sp ? 1 : 0}|${p.salt}`) } };
}
export const openAction = (secret) => ({ t: "open", ml: secret.ml, sp: secret.sp, salt: secret.salt });

// a blind share of the bottle for a computer sitting in for an away player (like the Easy computer)
function botPour(bottle, rng) {
  if (bottle <= EMPTY) return 0;
  return Math.min(bottle, CFG.cap * (0.45 + 0.4 * rng()));
}

function newRoundIn(s) {
  s.phase = s.m.over ? "over" : "ready";
  s.ready = [false, false]; s.lock = [null, null]; s.pour = [null, null]; s.skip = [];
}
function score(s) {
  const r = { sides: s.pour.map((p, i) => ({ poured: p.ml, spilled: p.sp, bottle: Math.max(0, s.m.bottles[i] - p.ml) })) };
  const w = endRound(s.m, r);
  s.last = { ml: s.pour.map((p) => Math.round(p.ml)), spilled: s.pour.map((p) => p.sp), w, k: s.m.hist.length };
  newRoundIn(s);
}
// a pour the host accepts: not more than was in the bottle, and a cup over the brim is a spill
function legalPour(s, seat, ml, sp) {
  return typeof ml === "number" && isFinite(ml) && ml >= 0 && ml <= s.m.bottles[seat] + 0.01 && typeof sp === "boolean" && (sp || ml <= CFG.cap);
}
function afterOpen(s) { if (s.pour.every(Boolean)) score(s); }

export const game = {
  id: "bottle-pour", minSeats: 2, maxSeats: 2,

  setup(n, options, rng, seats) {
    const s = { v: 1, names: [0, 1].map((i) => clean(seats && seats[i] && seats[i].name, 12) || "Player " + (i + 1)),
      m: newMatch(), last: null, gameNo: 1 };
    newRoundIn(s);
    return s;
  },

  toAct(s) {
    if (s.phase === "ready") return [0, 1].filter((i) => !s.ready[i]);
    if (s.phase === "pour") return [0, 1].filter((i) => !s.lock[i]);
    if (s.phase === "open") return [0, 1].filter((i) => !s.pour[i]);
    return [0, 1].filter((i) => !s.skip.includes(i));            // over: either may start again
  },

  apply(s, seat, a, rng) {
    if (!a || !game.toAct(s).includes(seat)) throw new Error("Not your turn.");
    if (a.t === "ready" && s.phase === "ready") {
      s.ready[seat] = true;
      if (s.ready.every(Boolean)) s.phase = "pour";
      return s;
    }
    if (a.t === "lock" && s.phase === "pour") {
      if (typeof a.h !== "string" || !/^[0-9a-f]{64}$/.test(a.h)) throw new Error("Bad pour.");
      s.lock[seat] = a.h;
      if (s.lock.every(Boolean)) s.phase = "open";
      return s;
    }
    // a computer sitting in for an away player pours straight in (it runs on the host anyway)
    if (a.t === "auto" && s.phase === "pour") {
      const ml = r3(botPour(s.m.bottles[seat], rng));
      s.lock[seat] = "auto"; s.pour[seat] = { ml, sp: false };
      if (s.lock.every(Boolean)) { s.phase = "open"; afterOpen(s); }
      return s;
    }
    if (a.t === "open" && s.phase === "open") {
      const ml = a.ml, sp = a.sp;
      if (!legalPour(s, seat, ml, sp) || sha256(`${ml}|${sp ? 1 : 0}|${a.salt}`) !== s.lock[seat]) throw new Error("That pour doesn't match its lock.");
      s.pour[seat] = { ml, sp };
      afterOpen(s);
      return s;
    }
    // the phone lost its sealed pour (or a computer stands in after the lock): the pour is lost as a spill,
    // and a cupful leaves the bottle, so not opening is never better than opening
    if (a.t === "void" && s.phase === "open") {
      s.pour[seat] = { ml: Math.min(s.m.bottles[seat], CFG.cap), sp: true };
      afterOpen(s);
      return s;
    }
    if (a.t === "again" && s.phase === "over") {
      s.m = newMatch(); s.last = null; s.gameNo++; newRoundIn(s);
      return s;
    }
    if (a.t === "pass" && s.phase === "over") { s.skip.push(seat); return s; }
    throw new Error("That move isn't allowed now.");
  },

  // what both phones may see: whether each is ready / locked in, never an amount before both are opened
  publicView(s) {
    return { names: s.names, m: s.m, phase: s.phase, ready: s.ready.slice(), opened: s.pour.map(Boolean), locked: s.lock.map(Boolean), last: s.last, gameNo: s.gameNo };
  },
  privateView() { return {}; },                                // each phone keeps its own sealed pour itself

  bot(ctx) {
    const p = ctx.pub;
    if (p.phase === "ready") return { t: "ready" };
    if (p.phase === "pour") return { t: "auto" };
    if (p.phase === "open") return { t: "void" };
    return { t: "pass" };
  },

  isOver() { return false; },   // after the last point the table stays open for Play again
};

// ------------------------------------------------------------------ this phone's side of the table
// The page draws "me" on the left, whatever my seat: flip a seat-order match so index 0 is me.
export function persp(m, me) {
  if (me !== 1) return JSON.parse(JSON.stringify(m));
  const f = (a) => [a[1], a[0]], fw = (w) => (w >= 0 ? 1 - w : w);
  return { ...m, bottles: f(m.bottles), points: f(m.points), winner: m.winner == null ? null : fw(m.winner),
    hist: m.hist.map((h) => ({ ml: f(h.ml), spilled: f(h.spilled), w: fw(h.w) })) };
}
export function perspLast(last, me) {
  if (!last || me !== 1) return last ? JSON.parse(JSON.stringify(last)) : null;
  return { ml: [last.ml[1], last.ml[0]], spilled: [last.spilled[1], last.spilled[0]], w: last.w >= 0 ? 1 - last.w : last.w, k: last.k };
}

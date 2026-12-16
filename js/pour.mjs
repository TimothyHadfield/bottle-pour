// Bottle Pour: the physics of a pour, one round, and the match rules. Pure: shared by the page, the tests
// and the arena. Both sides use the very same numbers and the same fixed time step, so it is fair.

export const CFG = Object.freeze({
  cap: 300,        // ml the cup holds (there is no line on it)
  bottle: 900,     // ml in each bottle for the whole game (3 cups)
  r0: 50,          // ml/s the moment you press
  rmax: 170,       // ml/s once you have held for `ramp` seconds
  ramp: 1.5,       // s from the first drop to full speed
  dribble: 0.3,    // s the stream takes to die away after letting go (it fades evenly)
  limit: 8,        // s per round, counted from "Pour!"
  win: 5,          // points to win
  dt: 1 / 120,     // s per physics step
});
export const EMPTY = 0.5;          // a bottle with less than half a ml shows 0 and can't pour

export const rateAt = (held, c = CFG) => c.r0 + (c.rmax - c.r0) * Math.min(1, held / c.ramp);
export const dribbleOf = (rate, c = CFG) => rate * c.dribble / 2;   // ml still to come after letting go at `rate`

// ------------------------------------------------------------------ one side of one round
// st: "wait" (not pressed yet) -> "pour" (held) -> "drip" (let go, stream fading) -> "done"
export function newSide(bottle) {
  return { bottle, poured: 0, st: bottle > EMPTY ? "wait" : "done", held: 0, rate: 0, rel: 0, drip: 0, spilled: false };
}
export function press(s) {
  if (s.st !== "wait" || s.bottle <= EMPTY) return false;
  s.st = "pour"; s.held = 0; return true;
}
export function release(s) {
  if (s.st !== "pour") return false;
  s.st = "drip"; s.rel = s.rate; s.drip = 0; return true;
}
export function stepSide(s, dt, c = CFG) {
  if (s.st === "pour") { s.held += dt; s.rate = rateAt(s.held, c); }
  else if (s.st === "drip") {
    s.drip += dt;
    s.rate = s.rel * Math.max(0, 1 - s.drip / c.dribble);
    if (s.drip >= c.dribble) { s.rate = 0; s.st = "done"; }
  } else s.rate = 0;
  let v = s.rate * dt;
  if (v > s.bottle) v = s.bottle;
  s.bottle -= v; s.poured += v;
  if (s.bottle <= 1e-9 && (s.st === "pour" || s.st === "drip")) { s.bottle = 0; s.rate = 0; s.st = "done"; }
  if (s.poured > c.cap) s.spilled = true;
  return v;
}
// what the cup counts for: nothing if it spilled, else the whole ml shown
export const scoreOf = (s) => (s.spilled ? 0 : Math.round(s.poured));
// 0 or 1 = that side gets the point, -1 = no point (same ml shown, both spilled, both empty)
export function roundWinner(a, b) {
  const x = scoreOf(a), y = scoreOf(b);
  return x > y ? 0 : y > x ? 1 : -1;
}

// ------------------------------------------------------------------ a round
export function newRound(m) { return { t: 0, sides: [newSide(m.bottles[0]), newSide(m.bottles[1])], over: false }; }
export function stepRound(r, dt, c = CFG) {
  if (r.over) return;
  r.t += dt;
  for (const s of r.sides) stepSide(s, dt, c);
  if (r.t >= c.limit) for (const s of r.sides) { if (s.st === "pour") release(s); else if (s.st === "wait") s.st = "done"; }
  if (r.sides.every((s) => s.st === "done")) r.over = true;
}

// ------------------------------------------------------------------ what the screen may show of one side
// The cups are covered until both have finished: `revealed` false means no cup level, no ml and no spill.
// The bottle drains in plain sight (players judge their pour by how far it drops). r may be null (no round).
// `hidden` (the computer's side until the reveal; Tim 2026-12-16: "we shouldn't even be able to see how much
// water the computer puts in. it should be a 100% blind reveal by the end"): its bottle stays as it was at
// the round's start, it never tips, and it never shows "Done", so nothing tells how much or how long it poured.
export function shownSide(r, m, i, revealed, hidden = false) {
  if (hidden) return { bottle: m.bottles[i], tipped: false, rate: 0, done: false, cup: null };
  const s = r ? r.sides[i] : null;
  return {
    bottle: s ? s.bottle : m.bottles[i],
    tipped: !!s && (s.st === "pour" || s.st === "drip"),
    rate: s ? s.rate : 0,
    done: !!s && s.held > 0 && (s.st === "drip" || s.st === "done"),
    cup: revealed && s ? { ml: s.poured, spilled: s.spilled } : null,
  };
}

// ------------------------------------------------------------------ after a round: how close, and records
// last = { ml: [a, b], spilled: [x, y], w }. How many whole ml the point was won by, or null when there was
// no point or the loser spilled (then the gap means nothing).
export function marginOf(last) {
  if (!last || last.w < 0 || last.spilled[1 - last.w]) return null;
  return Math.round(last.ml[last.w]) - Math.round(last.ml[1 - last.w]);
}
// a new best pour: more whole ml in the cup than the best so far, without spilling
export const isBest = (prev, ml, spilled) => !spilled && Math.round(ml) > Math.max(0, prev || 0);

// ------------------------------------------------------------------ the match
export function newMatch(c = CFG) {
  return { v: 2, bottles: [c.bottle, c.bottle], points: [0, 0], round: 1, hist: [], over: false, winner: null };
}
// winner: 0 / 1, or -1 for a draw
export function endRound(m, r, c = CFG) {
  const w = roundWinner(r.sides[0], r.sides[1]);
  m.bottles = r.sides.map((s) => Math.max(0, s.bottle));
  if (w >= 0) m.points[w]++;
  m.hist.push({ ml: r.sides.map((s) => Math.round(s.poured)), spilled: r.sides.map((s) => s.spilled), w });
  if (m.points[0] >= c.win || m.points[1] >= c.win) { m.over = true; m.winner = m.points[0] >= c.win ? 0 : 1; }
  else if (m.bottles.every((b) => b <= EMPTY)) {
    m.over = true; m.winner = m.points[0] > m.points[1] ? 0 : m.points[1] > m.points[0] ? 1 : -1;
  } else m.round++;
  return w;
}

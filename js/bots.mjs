// Bottle Pour: the computer. It pours blind, like a player: the cups are covered until both have finished,
// so each step it gets only `seen` below: the clock, its own bottle as it drains (read against the marks,
// with its own error), how long it has held, the other bottle as it stood at the start of the round, the
// points, and the revealed results of past rounds. Never a cup's level mid-round, never your plan.
import { CFG, rateAt, dribbleOf } from "./pour.mjs";

export const LEVELS = [{ id: "easy", name: "Easy" }, { id: "hard", name: "Hard" }];
export const LEVEL_NAME = { easy: "Easy", hard: "Hard" };

// what a player can know, in cups (1 = a full cup)
export function seen(r, m, i, c = CFG) {
  const me = r.sides[i];
  return {
    t: r.t, win: c.win,
    my: { st: me.st, held: me.st === "pour" ? me.held : 0, bottle: me.bottle / c.cap, bottle0: m.bottles[i] / c.cap },
    op: { bottle0: m.bottles[1 - i] / c.cap },
    pts: [m.points[i], m.points[1 - i]],
    hist: m.hist.map((h) => ({ my: h.ml[i] / c.cap, op: h.ml[1 - i] / c.cap, mySpill: h.spilled[i], opSpill: h.spilled[1 - i] })),
  };
}

// see: how far off its reading of its own bottle can be (share, 1 sd); react: s from deciding to letting go;
// start: s after "Pour!" before it presses; comp: how much of the after-pour it allows for (1 = all of it)
const P = {
  easy: { see: 0.08, react: [0.2, 0.4], start: [0.3, 1.2], comp: 0.5, aim: [0.5, 1.7] },
  hard: { see: 0.025, react: [0.15, 0.25], start: [0.2, 0.6], comp: 1 },
};
const SAFE = 0.9, MARGIN = 0.07, SAVE = 0.1;

export function makeBot(level, rng = Math.random) {
  const p = P[level] || P.easy;
  const U = (a, b) => a + (b - a) * rng();
  const N = () => { let u = 0; while (u === 0) u = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng()); };
  let R = null;
  // Hard: plan the round from what earlier rounds showed and from both bottles
  function hardTarget(v) {
    if (v.op.bottle0 * CFG.cap <= 0.5) return 0.05;                    // they can't pour: any water wins
    const need = v.win - v.pts[0];                                     // rounds it still has to win
    const budget = Math.max(0.15, Math.min(SAFE, v.my.bottle0 / Math.max(1, need * 1.15)));
    const chase = Math.min(SAFE, budget * 1.35 + 0.05);               // the most it will spend to win a round
    const theirs = v.hist.filter((h) => !h.opSpill && h.op > 0).slice(-3).map((h) => h.op);
    const opBudget = v.op.bottle0 / Math.max(1, (v.win - v.pts[1]) * 1.15);
    const guess = Math.min(v.op.bottle0, theirs.length ? 0.5 * (theirs.reduce((a, b) => a + b, 0) / theirs.length) + 0.5 * opBudget : opBudget);
    const want = guess + MARGIN;
    return want <= chase ? Math.max(want, Math.min(budget, chase)) : SAVE;   // can't beat it cheaply: save the water
  }
  return {
    level,
    // called at the start of each round, before "Pour!"
    round() { R = { start: U(...p.start), react: U(...p.react), bias: N() * p.see, aim: p.aim ? U(...p.aim) : 0, target: null, relAt: null }; },
    // returns "press", "release" or null
    tick(v) {
      if (!R) this.round();
      const my = v.my;
      if (my.st === "done" || my.st === "drip") return null;
      if (R.relAt != null) return v.t >= R.relAt ? "release" : null;
      if (my.st === "wait") {
        if (v.t < R.start) return null;
        // Easy: a rough share of what is left for the rounds it still needs, off by a lot either way
        const easy = () => Math.max(0.08, Math.min(0.92, R.aim * my.bottle0 / Math.max(1, (v.win - v.pts[0]) * 1.1)));
        R.target = Math.min(level === "hard" ? hardTarget(v) : easy(), my.bottle0);
        return R.target > 0 ? "press" : null;
      }
      const out = (my.bottle0 - my.bottle) * (1 + R.bias);                // how far its bottle has dropped, as it reads it
      const rate = rateAt(my.held + R.react) / CFG.cap;
      const coming = p.comp * (rate * R.react + dribbleOf(rate * CFG.cap) / CFG.cap);
      if (out + coming >= R.target) R.relAt = v.t + R.react;
      return null;
    },
  };
}

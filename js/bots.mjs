// Bottle Pour: the computer. It plays fair: each step it gets only what a player sees on the screen
// (`seen` below: how full each cup looks, whether a stream is running, how full each bottle looks, the
// points and the clock) and it judges levels with its own error and reacts with a human-like delay.
import { CFG } from "./pour.mjs";

export const LEVELS = [{ id: "easy", name: "Easy" }, { id: "hard", name: "Hard" }];
export const LEVEL_NAME = { easy: "Easy", hard: "Hard" };

// what a player can see, in cups (1 = a full cup). Never the exact ml, never the other side's plan.
export function seen(r, m, i, c = CFG) {
  const me = r.sides[i], op = r.sides[1 - i];
  return {
    t: r.t, win: c.win,
    my: { fill: Math.min(1, me.poured / c.cap), spilled: me.spilled, st: me.st, flow: me.rate / c.cap, bottle: me.bottle / c.cap },
    op: { fill: Math.min(1, op.poured / c.cap), spilled: op.spilled, pouring: op.st === "pour" || op.st === "drip", started: op.st !== "wait", flow: op.rate / c.cap, bottle: op.bottle / c.cap },
    pts: [m.points[i], m.points[1 - i]],
  };
}

// see: how far off its reading of a level can be (share of a cup); react: s from deciding to letting go;
// start: s after "Pour!" before it presses; comp: how much of the after-pour it allows for (1 = all of it)
const P = {
  easy: { see: 0.07, react: [0.2, 0.4], start: [0.3, 1.2], comp: 0.5, aim: [0.5, 0.92] },
  hard: { see: 0.025, react: [0.15, 0.25], start: [0.2, 0.5], comp: 1 },
};
const SAFE = 0.9, MARGIN = 0.07;

export function makeBot(level, rng = Math.random) {
  const p = P[level] || P.easy;
  const U = (a, b) => a + (b - a) * rng();
  const N = () => { let u = 0; while (u === 0) u = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng()); };
  let R = null;
  function hardTarget(v) {
    const op = v.op.fill * (1 + R.obias);
    // water per round it can afford: rounds left if nobody ties, a little under the most possible
    const left = Math.max(1, 0.8 * (2 * v.win - 1 - v.pts[0] - v.pts[1]));
    const budget = Math.max(0.3, Math.min(SAFE, v.my.bottle / left));
    const chase = Math.min(SAFE, budget * 1.3 + 0.1);               // the most it will spend to win a round
    if (v.op.spilled) return 0.06;                                  // any water wins it
    if (v.op.started && !v.op.pouring) {                             // they have finished
      if (v.op.fill <= 0.001) return 0.06;
      const t = op + MARGIN;
      return t > Math.min(SAFE, chase + 0.1) ? 0 : t;                // can't beat it cheaply: save the water
    }
    // they are still pouring: keep going as far as it is willing to, and stop once they stop (above)
    if (v.op.pouring) return op + MARGIN > chase ? 0 : chase;
    return budget;
  }
  return {
    level,
    round() { R = { start: U(...p.start), react: U(...p.react), bias: N() * p.see, obias: N() * p.see, aim: p.aim ? U(...p.aim) : 0, relAt: null }; },
    // returns "press", "release" or null
    tick(v) {
      if (!R) this.round();
      const my = v.my;
      if (my.st === "done" || my.st === "drip") return null;
      if (R.relAt != null) return v.t >= R.relAt ? "release" : null;
      const target = level === "hard" ? hardTarget(v) : R.aim;
      if (my.st === "wait") {
        if (target <= 0 || v.t < R.start) return null;
        if (level === "hard" && !v.op.started && v.t < R.start + 2.2) return null;   // let them go first
        return "press";
      }
      const mine = my.fill * (1 + R.bias);
      const coming = p.comp * my.flow * (R.react + CFG.dribble / 2);
      if (mine + coming >= target) R.relAt = v.t + R.react;
      return null;
    },
  };
}

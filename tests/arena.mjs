// Bottle Pour arena: computer against computer, headless, with the page's own physics and fixed time step.
//   node tests/arena.mjs [games=2000] [--write]     --write saves the numbers to js/strength-data.mjs
// Sides swap every game (the rules are the same for both sides anyway). Seeded, so a run can be repeated.
import { writeFileSync } from "node:fs";
import { CFG, newMatch, newRound, stepRound, press, release, endRound } from "../js/pour.mjs";
import { makeBot, seen } from "../js/bots.mjs";

const args = process.argv.slice(2);
const GAMES = Math.max(10, parseInt(args.find((a) => /^\d+$/.test(a)) || "2000", 10));
const WRITE = args.includes("--write");

function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function playGame(lv0, lv1, rng, c = CFG) {
  const bots = [makeBot(lv0, rng), makeBot(lv1, rng)];
  const m = newMatch(c);
  const st = { spills: [0, 0], pours: [0, 0], ml: [0, 0] };
  for (let guard = 0; !m.over && guard < 60; guard++) {
    const r = newRound(m);
    bots.forEach((b) => b.round());
    while (!r.over) {
      for (let i = 0; i < 2; i++) {
        const a = bots[i].tick(seen(r, m, i, c));
        if (a === "press") press(r.sides[i]); else if (a === "release") release(r.sides[i]);
      }
      stepRound(r, c.dt, c);
    }
    r.sides.forEach((s, i) => { if (s.poured > 0) { st.pours[i]++; st.ml[i] += s.poured; } if (s.spilled) st.spills[i]++; });
    endRound(m, r, c);
  }
  return { m, st };
}

function pairing(a, b, games, seed) {
  const rng = mulberry32(seed);
  let wa = 0, wb = 0, dr = 0, rounds = 0, dry = 0, spill = { [a]: 0, [b]: 0 }, pours = { [a]: 0, [b]: 0 };
  const lens = [];
  for (let g = 0; g < games; g++) {
    const swap = g % 2 === 1, l0 = swap ? b : a, l1 = swap ? a : b;
    const { m, st } = playGame(l0, l1, rng);
    const winA = m.winner === (swap ? 1 : 0), winB = m.winner === (swap ? 0 : 1);
    if (winA) wa++; else if (winB) wb++; else dr++;
    rounds += m.hist.length; lens.push(m.hist.length);
    if (Math.max(...m.points) < CFG.win) dry++;
    spill[l0] += st.spills[0]; spill[l1] += st.spills[1]; pours[l0] += st.pours[0]; pours[l1] += st.pours[1];
  }
  lens.sort((x, y) => x - y);
  const q = (f) => lens[Math.min(lens.length - 1, Math.floor(f * lens.length))];
  return { a, b, games, aWins: wa / games, bWins: wb / games, draws: dr / games, avgRounds: rounds / games,
    medRounds: q(0.5), p10: q(0.1), p90: q(0.9), dryEnds: dry / games,
    spillRate: { [a]: spill[a] / Math.max(1, pours[a]), [b]: spill[b] / Math.max(1, pours[b]) } };
}

const t0 = Date.now();
const res = {
  hardVsEasy: pairing("hard", "easy", GAMES, 1),
  hardVsHard: pairing("hard", "hard", GAMES, 2),
  easyVsEasy: pairing("easy", "easy", GAMES, 3),
};
const pc = (x) => (x * 100).toFixed(1) + "%";
for (const [k, r] of Object.entries(res)) {
  console.log(`${k}: ${r.a} wins ${pc(r.aWins)}, ${r.b} wins ${pc(r.bWins)}, draws ${pc(r.draws)} | rounds avg ${r.avgRounds.toFixed(2)} median ${r.medRounds} (10-90%: ${r.p10}-${r.p90}) | ended dry ${pc(r.dryEnds)} | spills per pour ${Object.entries(r.spillRate).map(([l, v]) => l + " " + pc(v)).join(", ")}`);
}
console.log(`${GAMES} games per pairing, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
if (WRITE) {
  const out = { date: new Date().toISOString().slice(0, 10), games: GAMES, cfg: { cap: CFG.cap, bottle: CFG.bottle }, ...res };
  writeFileSync(new URL("../js/strength-data.mjs", import.meta.url), "// Written by tests/arena.mjs --write. Do not edit by hand.\nexport const STRENGTH = " + JSON.stringify(out, null, 1) + ";\n");
  console.log("wrote js/strength-data.mjs");
}

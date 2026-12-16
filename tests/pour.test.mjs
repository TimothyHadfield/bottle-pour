// Rules and physics of Bottle Pour. Run: npm test (node --test).
import test from "node:test";
import assert from "node:assert/strict";
import { CFG, EMPTY, newMatch, newRound, newSide, press, release, stepSide, stepRound, endRound, roundWinner, scoreOf, rateAt, dribbleOf } from "../js/pour.mjs";

// a finished side with this much in the cup
const side = (ml, spilled = ml > CFG.cap) => ({ ...newSide(1000), poured: ml, spilled, st: "done" });
// play one round where each side holds for the given seconds (null = never presses)
function playRound(m, hold0, hold1, c = CFG) {
  const r = newRound(m), hold = [hold0, hold1];
  hold.forEach((h, i) => { if (h != null) press(r.sides[i]); });
  while (!r.over) {
    hold.forEach((h, i) => { if (h != null && r.sides[i].st === "pour" && r.t >= h - 1e-9) release(r.sides[i]); });
    stepRound(r, c.dt, c);
  }
  return r;
}

test("more water wins the point", () => {
  assert.equal(roundWinner(side(240), side(180)), 0);
  assert.equal(roundWinner(side(120), side(299)), 1);
});
test("spilling scores nothing, even against a nearly empty cup", () => {
  assert.equal(roundWinner(side(301), side(10)), 1);
  assert.equal(roundWinner(side(12), side(300.6)), 0);
  assert.equal(scoreOf(side(350)), 0);
  assert.equal(roundWinner(side(301), side(0)), -1, "a spill against an empty cup is 0 against 0");
});
test("exactly full is not a spill", () => {
  const s = newSide(1000); s.poured = 299.9; s.st = "done"; stepSide(s, CFG.dt);
  assert.equal(s.spilled, false);
  assert.equal(scoreOf(s), 300);
  assert.equal(roundWinner(side(300, false), side(299, false)), 0);
});
test("a pour just over the brim spills", () => {
  const s = newSide(1000); s.poured = 300.4; s.st = "done"; stepSide(s, CFG.dt);
  assert.equal(s.spilled, true);
  assert.equal(scoreOf(s), 0);
});
test("pressing with less than half a ml left does nothing", () => {
  const s = newSide(1000); s.bottle = 0.3;
  assert.equal(press(s), false);
  assert.equal(s.st, "wait");
});
test("the same ml shown is no point", () => {
  assert.equal(roundWinner(side(200.2), side(199.8)), -1);
  assert.equal(roundWinner(side(200.4), side(199.6)), -1);
  assert.equal(roundWinner(side(200.6), side(199.4)), 0, "201 against 199");
});
test("both spill: no point", () => {
  const m = newMatch();
  const r = { sides: [side(320), side(305)], over: true };
  assert.equal(endRound(m, r), -1);
  assert.deepEqual(m.points, [0, 0]);
});
test("pour speed ramps up and both sides pour exactly the same for the same hold", () => {
  assert.equal(rateAt(0), CFG.r0);
  assert.equal(rateAt(CFG.ramp), CFG.rmax);
  assert.ok(rateAt(CFG.ramp / 2) > CFG.r0 && rateAt(CFG.ramp / 2) < CFG.rmax);
  const r = playRound(newMatch(), 1.2, 1.2);
  assert.equal(r.sides[0].poured, r.sides[1].poured);
  // held 1.2 s: integral of the ramp, plus the dribble (to within the step size)
  const h = 1.2, ramp = CFG.r0 * h + (CFG.rmax - CFG.r0) * h * h / (2 * CFG.ramp);
  assert.ok(Math.abs(r.sides[0].poured - (ramp + dribbleOf(rateAt(h)))) < 2.5, `poured ${r.sides[0].poured}`);
});
test("water keeps coming after letting go (the dribble)", () => {
  const s = newSide(1000); press(s);
  for (let t = 0; t < 1; t += CFG.dt) stepSide(s, CFG.dt);
  const at = s.poured; release(s);
  for (let i = 0; i < 200; i++) stepSide(s, CFG.dt);
  assert.equal(s.st, "done");
  assert.ok(s.poured - at > 10, `dribble ${s.poured - at}`);
  assert.ok(Math.abs(s.poured - at - dribbleOf(s.rel)) < 1.5);
});
test("an empty bottle can't pour, and a bottle runs dry mid-pour", () => {
  const e = newSide(0);
  assert.equal(e.st, "done");
  assert.equal(press(e), false);
  const s = newSide(40); press(s);
  for (let i = 0; i < 600; i++) stepSide(s, CFG.dt);
  assert.equal(s.bottle, 0);
  assert.ok(Math.abs(s.poured - 40) < 1e-9);
  assert.equal(s.st, "done");
  assert.ok(newSide(EMPTY / 2).st === "done");
});
test("what you pour is gone from the bottle, and cups start empty each round", () => {
  const m = newMatch();
  const r = playRound(m, 1, 0.5);
  endRound(m, r);
  assert.ok(Math.abs(m.bottles[0] - (CFG.bottle - r.sides[0].poured)) < 1e-9);
  assert.ok(Math.abs(m.bottles[1] - (CFG.bottle - r.sides[1].poured)) < 1e-9);
  const r2 = newRound(m);
  assert.equal(r2.sides[0].poured, 0);
  assert.equal(r2.sides[0].bottle, m.bottles[0]);
});
test("the round stops at the time limit", () => {
  const r = playRound(newMatch(), 100, null);
  assert.ok(r.t <= CFG.limit + CFG.dribble + 2 * CFG.dt, `ended at ${r.t}`);
  assert.equal(r.sides[1].poured, 0);
  assert.ok(r.sides[0].spilled, "held 8 s overflows");
});
test("a round where nobody presses ends at the time limit with no point", () => {
  const m = newMatch(); const r = playRound(m, null, null);
  assert.ok(Math.abs(r.t - CFG.limit) < 2 * CFG.dt);
  assert.equal(endRound(m, r), -1);
});
test("first to 5 points wins", () => {
  const m = newMatch();
  for (let i = 0; i < 4; i++) { endRound(m, { sides: [side(200), side(100)], over: true }); assert.equal(m.over, false); }
  endRound(m, { sides: [side(150), side(250)], over: true });
  assert.equal(m.over, false);
  endRound(m, { sides: [side(200), side(100)], over: true });
  assert.equal(m.over, true);
  assert.equal(m.winner, 0);
  assert.deepEqual(m.points, [5, 1]);
  assert.equal(m.hist.length, 6);
});
test("both bottles dry: most points wins, equal points is a draw", () => {
  const dry = (a, b) => { const s = [side(a), side(b)]; s.forEach((x) => { x.bottle = 0; }); return { sides: s, over: true }; };
  const m = newMatch(); m.points = [2, 3];
  endRound(m, dry(100, 50));
  assert.equal(m.over, true); assert.equal(m.winner, -1); assert.deepEqual(m.points, [3, 3]);
  const m2 = newMatch(); m2.points = [1, 3];
  endRound(m2, dry(100, 50));
  assert.equal(m2.over, true); assert.equal(m2.winner, 1);
});
test("one dry bottle: the game goes on", () => {
  const m = newMatch();
  const s = [side(100), side(50)]; s[0].bottle = 0;
  endRound(m, { sides: s, over: true });
  assert.equal(m.over, false);
  assert.equal(newRound(m).sides[0].st, "done");
});

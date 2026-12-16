// Rules and physics of Bottle Pour. Run: npm test (node --test).
import test from "node:test";
import assert from "node:assert/strict";
import { CFG, EMPTY, newMatch, newRound, newSide, press, release, stepSide, stepRound, endRound, roundWinner, scoreOf, rateAt, dribbleOf } from "../js/pour.mjs";
import * as Pour from "../js/pour.mjs";
import * as Bots from "../js/bots.mjs";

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
// ------------------------------------------------------------------ the cups stay covered until the reveal
// a live round, part way: side 0 still pouring, side 1 has let go
function midRound() {
  const m = newMatch(), r = newRound(m);
  press(r.sides[0]); press(r.sides[1]);
  for (let k = 0; k < 120; k++) stepRound(r, CFG.dt);     // 1 s
  release(r.sides[1]);
  for (let k = 0; k < 12; k++) stepRound(r, CFG.dt);
  return { m, r };
}
test("while pouring, the screen shows no cup level, ml or spill; the bottles drain in sight", () => {
  assert.equal(typeof Pour.shownSide, "function", "pour.mjs must say what the screen may show");
  const { m, r } = midRound();
  for (let i = 0; i < 2; i++) {
    const v = Pour.shownSide(r, m, i, false);
    assert.equal(v.cup, null, "cup hidden mid-round, side " + i);
    assert.ok(Math.abs(v.bottle - r.sides[i].bottle) < 1e-9 && v.bottle < CFG.bottle, "bottle drains live");
    assert.ok(!JSON.stringify(v).includes(String(Math.round(r.sides[i].poured))), "no ml anywhere in what is shown");
  }
  assert.equal(Pour.shownSide(r, m, 0, false).done, false, "still pouring");
  assert.equal(Pour.shownSide(r, m, 1, false).done, true, "let go: Done");
  while (!r.over) stepRound(r, CFG.dt);
  const pouredNow = r.sides.map((s) => s.poured);
  endRound(m, r);
  for (let i = 0; i < 2; i++) {
    const v = Pour.shownSide(r, m, i, true);
    assert.ok(v.cup && Math.abs(v.cup.ml - pouredNow[i]) < 1e-9, "revealed: the cup shows its ml");
  }
});
test("the computer's side is 100% blind until the reveal: same view whatever it poured, pouring or not", () => {
  const { m, r } = midRound();
  const fresh = newRound(m);                                   // the same round before anyone pressed
  for (let i = 0; i < 2; i++) {
    const a = Pour.shownSide(r, m, i, false, true), b = Pour.shownSide(fresh, m, i, false, true);
    assert.deepEqual(a, b, "hidden side " + i + " shows the same mid-pour as before the pour");
    assert.equal(a.bottle, m.bottles[i], "bottle stays at the round's start");
    assert.equal(a.tipped, false); assert.equal(a.done, false); assert.equal(a.cup, null);
  }
});
test("the computer can't see either cup mid-round, only its own bottle and past reveals", () => {
  const { m, r } = midRound();
  for (let i = 0; i < 2; i++) {
    const a = JSON.stringify(Bots.seen(r, m, i));
    // change both cups (ml and spill) without touching the bottles: what it sees must not change
    const keep = r.sides.map((s) => ({ poured: s.poured, spilled: s.spilled }));
    r.sides.forEach((s) => { s.poured += 77; s.spilled = !s.spilled; });
    assert.equal(JSON.stringify(Bots.seen(r, m, i)), a, "seen() leaks a cup, side " + i);
    // and the other side's live bottle is not shown to it either
    r.sides[1 - i].bottle -= 50;
    assert.equal(JSON.stringify(Bots.seen(r, m, i)), a, "seen() leaks the other side's pour, side " + i);
    r.sides[1 - i].bottle += 50;
    r.sides.forEach((s, k) => Object.assign(s, keep[k]));
  }
});

test("one dry bottle: the game goes on", () => {
  const m = newMatch();
  const s = [side(100), side(50)]; s[0].bottle = 0;
  endRound(m, { sides: s, over: true });
  assert.equal(m.over, false);
  assert.equal(newRound(m).sides[0].st, "done");
});

test("after a round: won by how many ml, and a new best pour only without a spill", () => {
  const { marginOf, isBest } = Pour;
  assert.equal(typeof marginOf, "function"); assert.equal(typeof isBest, "function");
  // real shapes: endRound's hist entries
  const m = newMatch(), r = newRound(m);
  r.sides[0].poured = 296.4; r.sides[1].poured = 291.6; r.sides[0].st = r.sides[1].st = "done";
  endRound(m, r);
  const last = { ml: r.sides.map((s) => s.poured), spilled: r.sides.map((s) => s.spilled), w: m.hist[0].w };
  assert.equal(last.w, 0);
  assert.equal(marginOf(last), 4, "296 vs 292 shown: won by 4 ml");
  assert.equal(marginOf({ ml: [120, 301], spilled: [false, true], w: 0 }), null, "the other spilled: no margin");
  assert.equal(marginOf({ ml: [200, 200.2], spilled: [false, false], w: -1 }), null, "no point: no margin");
  assert.equal(marginOf({ ml: [0, 150], spilled: [false, false], w: 1 }), 150);
  assert.equal(isBest(0, 250, false), true);
  assert.equal(isBest(250, 250.4, false), false, "the same whole ml is not a new best");
  assert.equal(isBest(250, 251, false), true);
  assert.equal(isBest(250, 320, true), false, "a spill is never a best");
  assert.equal(isBest(null, 0.3, false), false, "nothing poured is not a best");
});
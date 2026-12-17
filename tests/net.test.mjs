// Online play rules (js/net.mjs, the kit-shaped game). Run: npm test.
import test from "node:test";
import assert from "node:assert/strict";
import { CFG, newMatch, newRound, press, release, stepRound, endRound } from "../js/pour.mjs";
import { game, sha256, sealPour, openAction, persp, perspLast } from "../js/net.mjs";

const rngOf = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const copy = (x) => JSON.parse(JSON.stringify(x));
const fresh = () => game.setup(2, {}, rngOf(7), [{ kind: "human", name: "Ana" }, { kind: "human", name: "Ben" }]);
const act = (s, seat, a) => game.apply(copy(s), seat, a, rngOf(3));
const bothReady = (s) => act(act(s, 0, { t: "ready" }), 1, { t: "ready" });
// a real pour with the page's physics: press at "Pour!", let go after `hold` seconds
function pourOf(bottle, hold) {
  const m = newMatch(); m.bottles = [bottle, bottle];
  const r = newRound(m); press(r.sides[0]); r.sides[1].st = "done";
  while (!r.over) { if (r.sides[0].st === "pour" && r.t >= hold - 1e-9) release(r.sides[0]); stepRound(r, CFG.dt); }
  return r.sides[0];
}
// everything a phone (or someone reading the network) could look at for `seat`
const visible = (s, seat) => JSON.stringify(game.publicView(s)) + JSON.stringify(game.privateView(s, seat));

test("sha256 matches the standard test vectors", () => {
  assert.equal(sha256(""), "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  assert.equal(sha256("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  assert.equal(sha256("a".repeat(1000)).length, 64);
});

test("the other phone never sees a pour before both are locked and opened", () => {
  let s = bothReady(fresh());
  assert.equal(s.phase, "pour");
  const a = sealPour(287.4561, false, "s4lt-ana"), b = sealPour(203.25, false, "s4lt-ben");
  // what Ana's phone sends while Ben is still pouring: only the hash
  assert.ok(!/287/.test(JSON.stringify(a.lock)), "the lock carries no amount");
  s = act(s, 0, a.lock);
  for (const seat of [0, 1]) assert.ok(!/287/.test(visible(s, seat)), "no amount anywhere after Ana locks");
  assert.throws(() => act(s, 0, openAction(a.secret)), "can't open before both are locked");
  s = act(s, 1, b.lock);
  assert.equal(s.phase, "open");
  s = act(s, 0, openAction(a.secret));
  for (const seat of [0, 1]) assert.ok(!/287/.test(visible(s, seat)) && !/203/.test(visible(s, seat)), "nothing shown while only one is open");
  assert.equal(game.publicView(s).last, null);
  s = act(s, 1, openAction(b.secret));
  const pub = game.publicView(s);
  assert.deepEqual(pub.last.ml, [287, 203]);
  assert.equal(pub.last.w, 0);
  assert.deepEqual(pub.m.points, [1, 0]);
  assert.equal(pub.phase, "ready");
});

test("a pour can't be changed after its lock", () => {
  let s = bothReady(fresh());
  const a = sealPour(150, false, "x"), b = sealPour(160, false, "y");
  s = act(act(s, 0, a.lock), 1, b.lock);
  assert.throws(() => act(s, 0, { t: "open", ml: 170, sp: false, salt: "x" }));
  assert.throws(() => act(s, 0, { t: "open", ml: 150, sp: false, salt: "z" }));
  assert.throws(() => act(s, 0, { t: "lock", h: sha256("170|0|x") }), "no second lock");
});

test("a pour must fit the bottle, and over the brim is a spill", () => {
  let s = bothReady(fresh());
  const over = sealPour(320, false, "q"), big = sealPour(CFG.bottle + 50, true, "r"), b = sealPour(100, false, "y");
  s = act(act(s, 0, over.lock), 1, b.lock);
  assert.throws(() => act(s, 0, openAction(over.secret)), "320 ml claimed as no spill");
  let t = bothReady(fresh());
  t = act(act(t, 0, big.lock), 1, b.lock);
  assert.throws(() => act(t, 0, openAction(big.secret)), "more than the bottle");
});

test("lag can't change the result: any order of locks and opens gives the same game", () => {
  for (const [h0, h1] of [[1.2, 1.6], [2.4, 0.8], [1.9, 1.9], [3.1, 2.2]]) {
    const p0 = pourOf(CFG.bottle, h0), p1 = pourOf(CFG.bottle, h1);
    const A = sealPour(p0.poured, p0.spilled, "a"), B = sealPour(p1.poured, p1.spilled, "b");
    const outs = [];
    for (const lockFirst of [0, 1]) for (const openFirst of [0, 1]) {
      let s = bothReady(fresh());
      const L = [A.lock, B.lock], O = [openAction(A.secret), openAction(B.secret)];
      s = act(act(s, lockFirst, L[lockFirst]), 1 - lockFirst, L[1 - lockFirst]);
      s = act(act(s, openFirst, O[openFirst]), 1 - openFirst, O[1 - openFirst]);
      outs.push(JSON.stringify([s.m, s.last]));
    }
    assert.equal(new Set(outs).size, 1, `holds ${h0}/${h1}`);
    // and the same as the one-phone game with those two pours
    const m = newMatch(), r = { sides: [p0, p1] };
    endRound(m, r);
    const got = JSON.parse(outs[0])[0];
    assert.deepEqual(got.points, m.points);
    assert.deepEqual(got.hist, m.hist);
    got.bottles.forEach((v, i) => assert.ok(Math.abs(v - m.bottles[i]) < 0.002));
  }
});

test("a lost sealed pour counts as a spill and costs a cupful", () => {
  let s = bothReady(fresh());
  const a = sealPour(120, false, "a"), b = sealPour(140, false, "b");
  s = act(act(s, 0, a.lock), 1, b.lock);
  s = act(act(s, 0, { t: "void" }), 1, openAction(b.secret));
  assert.deepEqual(s.last.spilled, [true, false]);
  assert.equal(s.last.w, 1);
  assert.equal(s.m.bottles[0], CFG.bottle - CFG.cap);
});

test("a computer standing in plays a whole game blind, and Play again starts over", () => {
  let s = fresh(), rng = rngOf(11), n = 0;
  while (s.phase !== "over" && n++ < 500) {
    const seat = game.toAct(s)[0], a = game.bot({ pub: game.publicView(s), mine: {}, state: s }, seat, rng);
    s = game.apply(copy(s), seat, a, rng);
    if (s.last) assert.ok(!s.last.spilled.some(Boolean), "the stand-in never spills");
  }
  assert.equal(s.phase, "over");
  assert.ok(s.m.over);
  s = act(s, 1, { t: "again" });
  assert.equal(s.phase, "ready"); assert.deepEqual(s.m.points, [0, 0]); assert.equal(s.gameNo, 2);
});

test("each phone sees itself on the left", () => {
  const m = { ...newMatch(), bottles: [500, 700], points: [2, 3], winner: 1, hist: [{ ml: [100, 200], spilled: [false, true], w: 0 }] };
  const p = persp(m, 1);
  assert.deepEqual(p.bottles, [700, 500]); assert.deepEqual(p.points, [3, 2]); assert.equal(p.winner, 0);
  assert.deepEqual(p.hist[0], { ml: [200, 100], spilled: [true, false], w: 1 });
  assert.deepEqual(persp(m, 0), m);
  assert.deepEqual(perspLast({ ml: [1, 2], spilled: [false, false], w: -1, k: 3 }, 1), { ml: [2, 1], spilled: [false, false], w: -1, k: 3 });
});

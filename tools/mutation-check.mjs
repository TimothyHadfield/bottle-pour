// Breaks the rules in js/pour.mjs and js/net.mjs (online) on purpose, one at a time, and checks that
// `node --test` catches each.
//   node tools/mutation-check.mjs
// The files are restored after every break (and on any error).
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const POUR = new URL("../js/pour.mjs", import.meta.url), NET = new URL("../js/net.mjs", import.meta.url);
const TESTS = ["tests/pour.test.mjs", "tests/net.test.mjs"];
const BREAKS = [
  ["spill scores nothing", "(s.spilled ? 0 : Math.round(s.poured))", "(Math.round(s.poured))"],
  ["spill threshold", "if (s.poured > c.cap) s.spilled = true;", "if (s.poured >= c.cap + 1) s.spilled = true;"],
  ["exactly full spills", "if (s.poured > c.cap) s.spilled = true;", "if (s.poured >= c.cap - 0.2) s.spilled = true;"],
  ["tie compares raw ml", "const x = scoreOf(a), y = scoreOf(b);", "const x = a.spilled ? 0 : a.poured, y = b.spilled ? 0 : b.poured;"],
  ["tie goes to side 0", "return x > y ? 0 : y > x ? 1 : -1;", "return x >= y ? 0 : 1;"],
  ["both spill gives a point", "return x > y ? 0 : y > x ? 1 : -1;", "return a.spilled && b.spilled ? 0 : x > y ? 0 : y > x ? 1 : -1;"],
  ["empty bottle can pour", "if (s.st !== \"wait\" || s.bottle <= EMPTY) return false;", "if (s.st !== \"wait\") return false;"],
  ["empty bottle side waits", "st: bottle > EMPTY ? \"wait\" : \"done\"", "st: \"wait\""],
  ["bottle can go below zero", "if (v > s.bottle) v = s.bottle;", ""],
  ["first to 4", "if (m.points[0] >= c.win || m.points[1] >= c.win)", "if (m.points[0] >= c.win - 1 || m.points[1] >= c.win - 1)"],
  ["dry bottles don't end it", "else if (m.bottles.every((b) => b <= EMPTY))", "else if (false)"],
  ["dry tie is not a draw", "m.points[1] > m.points[0] ? 1 : -1", "m.points[1] > m.points[0] ? 1 : 0"],
  ["one dry bottle ends it", "m.bottles.every((b) => b <= EMPTY)", "m.bottles.some((b) => b <= EMPTY)"],
  ["no dribble", "s.st = \"drip\"; s.rel = s.rate; s.drip = 0;", "s.st = \"done\"; s.rel = 0; s.rate = 0;"],
  ["no ramp", "c.r0 + (c.rmax - c.r0) * Math.min(1, held / c.ramp)", "c.rmax"],
  ["no time limit", "if (r.t >= c.limit)", "if (r.t >= c.limit * 100)"],
  ["bottle not carried over", "m.bottles = r.sides.map((s) => Math.max(0, s.bottle));", ""],
  ["margin despite the loser's spill", "if (!last || last.w < 0 || last.spilled[1 - last.w]) return null;", "if (!last || last.w < 0) return null;"],
  ["margin on raw ml", "return Math.round(last.ml[last.w]) - Math.round(last.ml[1 - last.w]);", "return last.ml[last.w] - last.ml[1 - last.w];"],
  ["a spill can be a best", "!spilled && Math.round(ml)", "Math.round(ml)"],
  ["the same ml is a new best", "Math.round(ml) > Math.max(0, prev || 0)", "Math.round(ml) >= Math.max(0, prev || 0)"],
].map((b) => [POUR, ...b]).concat([
  ["online: pours shown before the reveal", "locked: s.lock.map(Boolean), last", "locked: s.lock.map(Boolean), pour: s.pour, last"],
  ["online: open not checked against its lock", "|| sha256(`${ml}|${sp ? 1 : 0}|${a.salt}`) !== s.lock[seat]) throw", ") throw"],
  ["online: lock carries the amount", "lock: { t: \"lock\", h: sha256", "lock: { t: \"lock\", ml: p.ml, h: sha256"],
  ["online: open before both locked", "if (s.lock.every(Boolean)) s.phase = \"open\";", "s.phase = \"open\";"],
  ["online: scored on the first open", "function afterOpen(s) { if (s.pour.every(Boolean)) score(s); }", "function afterOpen(s) { if (s.pour.some(Boolean)) { s.pour = s.pour.map((p) => p || { ml: 0, sp: false }); score(s); } }"],
  ["online: over the brim not a spill", "(sp || ml <= CFG.cap)", "true"],
  ["online: more than the bottle", "ml <= s.m.bottles[seat] + 0.01", "true"],
  ["online: void keeps the water", "ml: Math.min(s.m.bottles[seat], CFG.cap), sp: true", "ml: 0, sp: true"],
  ["online: no left/right flip", "if (me !== 1) return JSON.parse(JSON.stringify(m));", "return JSON.parse(JSON.stringify(m));"],
].map((b) => [NET, ...b]));
const orig = new Map([[POUR, readFileSync(POUR, "utf8")], [NET, readFileSync(NET, "utf8")]]);
let caught = 0;
try {
  for (const [file, name, from, to] of BREAKS) {
    const src = orig.get(file);
    if (!src.includes(from)) { console.log(`SKIP ${name}: text not found`); continue; }
    writeFileSync(file, src.replace(from, to));
    const r = spawnSync(process.execPath, ["--test", "--test-reporter=tap", ...TESTS], { cwd: new URL("..", import.meta.url), encoding: "utf8" });
    writeFileSync(file, src);
    const fails = (r.stdout.match(/^# fail (\d+)/m) || [])[1];
    const ok = r.status !== 0;
    if (ok) caught++;
    console.log(`${ok ? "caught" : "MISSED"}  ${name}  (${fails || "?"} failing)`);
  }
} finally { for (const [f, s] of orig) writeFileSync(f, s); }
console.log(`${caught} of ${BREAKS.length} breaks caught`);
process.exit(caught === BREAKS.length ? 0 : 1);

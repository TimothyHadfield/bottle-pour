// Breaks the rules in js/pour.mjs on purpose, one at a time, and checks that `node --test` catches each.
//   node tools/mutation-check.mjs
// The file is restored after every break (and on any error).
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const FILE = new URL("../js/pour.mjs", import.meta.url);
const orig = readFileSync(FILE, "utf8");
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
];
let caught = 0;
try {
  for (const [name, from, to] of BREAKS) {
    if (!orig.includes(from)) { console.log(`SKIP ${name}: text not found`); continue; }
    writeFileSync(FILE, orig.replace(from, to));
    const r = spawnSync(process.execPath, ["--test", "--test-reporter=tap", "tests/pour.test.mjs"], { cwd: new URL("..", import.meta.url), encoding: "utf8" });
    const fails = (r.stdout.match(/^# fail (\d+)/m) || [])[1];
    const ok = r.status !== 0;
    if (ok) caught++;
    console.log(`${ok ? "caught" : "MISSED"}  ${name}  (${fails || "?"} failing)`);
  }
} finally { writeFileSync(FILE, orig); }
console.log(`${caught} of ${BREAKS.length} breaks caught`);
process.exit(caught === BREAKS.length ? 0 : 1);

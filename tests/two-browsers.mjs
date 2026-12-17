// Two phones in one online room, on the REAL shared Firestore project (like _online/test/two-browsers.mjs).
// node tests/two-browsers.mjs <url> [outDir] [--engine webkit|chromium]
// Host makes a room (2-digit code), the friend finds it with "Find players" and joins with one tap, the host
// starts. Each round both tap Start round, then each pours on their own phone at the same time. Checked:
// while one is still pouring, the other phone holds no trace of its amount (snapshot, screen, cup drawing);
// both phones show the same result, equal to what each phone poured; a reload after locking in keeps the
// pour; first to 5 plays out; Play again resets both; the host leaves (the kit's expiry sweeps the room).
import { createRequire } from "node:module"; import path from "node:path"; import os from "node:os"; import fs from "node:fs";
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), ".claude/tools/node_modules/playwright"));
const url = process.argv[2] || "http://127.0.0.1:8951/bottle-pour/", out = process.argv[3] && !process.argv[3].startsWith("--") ? process.argv[3] : null;
const engine = process.argv.includes("--engine") ? process.argv[process.argv.indexOf("--engine") + 1] : "webkit";
if (out) fs.mkdirSync(out, { recursive: true });
const bad = [], ok = (c, t) => { console.log((c ? "ok   " : "FAIL ") + t); if (!c) bad.push(t); };
const b = await pw[engine].launch();
const dev = { ...pw.devices["iPhone 15"], viewport: { width: 393, height: 659 } };
if (engine !== "webkit") delete dev.isMobile;
// WebKit logs Firestore's own retried channel requests as resource errors; they are network noise, not page errors
const noise = (t) => /access control checks|Fetch API cannot load|due to access control|Failed sending data to the peer|rewinding of the data stream/.test(t);
const mk = async (tag) => {
  const ctx = await b.newContext(dev), page = await ctx.newPage(); page.setDefaultTimeout(30000);
  const errs = []; page.on("pageerror", (e) => { if (!noise(e.message)) errs.push(e.message); }); page.on("console", (m) => { if (m.type() === "error" && !noise(m.text())) errs.push(m.text()); if (m.type() === "warning" && /Bottle Pour/.test(m.text())) console.log("     (" + tag + ") " + m.text()); });
  await page.goto(url); await page.waitForFunction(() => window.PourApp); return { page, errs, tag };
};
const shot = (p, n) => (out ? p.page.screenshot({ path: path.join(out, `${p.tag}-${n}.png`) }) : null);
const phase = (p) => p.page.evaluate(() => PourApp.G && PourApp.G.phase);
const waitPhase = (p, ph, t = 30000) => p.page.waitForFunction((x) => PourApp.G && x.includes(PourApp.G.phase), ph, { timeout: t });
const myPour = async (p) => { await waitPhase(p, ["sent", "reveal", "result", "over"]); return p.page.evaluate(() => PourApp.mine); };   // this phone's sealed pour
// hold this phone's side for `ms` (real pointer down/up on the left pad; null = never press)
async function pour(p, ms) {
  if (ms == null) return;
  const box = await p.page.locator('.pad[data-side="0"]').boundingBox();
  await p.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await p.page.mouse.down(); await p.page.waitForTimeout(ms); await p.page.mouse.up();
}
const H = await mk("host"), F = await mk("friend");
let code = "";
try {
  // home: the two shared choices
  const ways = await H.page.$$eval("[data-way]", (els) => els.map((e) => e.firstChild.textContent.trim()));
  ok(ways.join("|") === "Together: one phone|Online: your own phones", "home choices: " + ways.join(" / "));
  await shot(H, "0-home");
  await H.page.click("[data-way=net]"); await H.page.fill("#netName", "Hosty"); await H.page.click("[data-act=netcreate]");
  await H.page.waitForSelector("#netCodeShow"); code = (await H.page.textContent("#netCodeShow")).trim();
  ok(/^[1-9][0-9]$/.test(code), "room made, 2-digit code " + code);
  await shot(H, "1-lobby-alone");
  await F.page.click("[data-way=net]"); await F.page.fill("#netName", "Frendo");
  await F.page.waitForSelector("[data-online-find]");
  ok(await F.page.evaluate(() => { const f = document.querySelector("[data-online-find]").getBoundingClientRect(); return f.bottom <= innerHeight; }), "Find players visible without scrolling");
  await shot(F, "1-online-form");
  await F.page.click("[data-online-find]");
  await F.page.waitForSelector(`[data-room="${code}"]`, { timeout: 30000 });
  ok(true, "Find players lists the host's room");
  await shot(F, "1-find");
  await F.page.click(`[data-room="${code}"]`);
  await H.page.waitForFunction(() => /Frendo/.test(document.querySelector(".net-people").textContent));
  ok(true, "one tap joined: the friend shows in the host's lobby");
  await shot(H, "2-lobby");
  await H.page.click("[data-act=netstart]");
  await Promise.all([H.page.waitForSelector(".pad"), F.page.waitForSelector(".pad")]);
  ok(await H.page.textContent('.pad[data-side="0"] .nm') === "Hosty" && await F.page.textContent('.pad[data-side="0"] .nm') === "Frendo", "each phone has its own side on the left");

  // rounds: [host hold ms, friend hold ms]; round 2 the friend reloads after locking in
  const plan = [[1300, 700], [1300, 500], [1300, 600], [1300, 450], [1000, 250], [900, 200], [900, 200]];
  let k = 0, sawSecret = false;
  for (const [hh, fh] of plan) {
    k++;
    for (const p of [H, F]) { await p.page.waitForSelector("[data-act=go]"); await p.page.click("[data-act=go]"); }
    await Promise.all([waitPhase(H, ["live"]), waitPhase(F, ["live"])]);
    if (k === 1) await shot(H, "3-pour-start");
    // the friend pours (short) while the host keeps holding
    const hostHold = (async () => { await H.page.waitForTimeout(150); await pour(H, hh); })();
    await pour(F, fh);
    await waitPhase(F, ["sent", "reveal", "result", "over"]);
    const fp = await F.page.evaluate((key) => { const ks = Object.keys(localStorage).filter((x) => x.startsWith("pour:net:")); const v = ks.map((x) => JSON.parse(localStorage.getItem(x))).find((v) => v.secret); return v ? v.secret : null; });
    if (k === 1 || k === 3) {
      // the host is still pouring: nothing on the host's phone may hold the friend's amount
      const hp = await phase(H);
      if (hp === "live" && fp) {
        sawSecret = true;
        const leak = await H.page.evaluate((ml) => {
          const s = JSON.stringify(PourApp.snap) + JSON.stringify(PourApp.G) + document.body.innerText;
          const cw = document.querySelector('.pad[data-side="1"] [data-k="cw"]').getAttribute("points");
          return { inText: s.includes(String(ml)) || s.includes(Math.round(ml) + " ml"), cup: cw, covered: document.querySelector('.pad[data-side="1"]').classList.contains("covered") };
        }, fp.ml);
        ok(!leak.inText && leak.cup === "" && leak.covered, `round ${k}: friend locked ${fp.ml} ml; host (still pouring) has no trace of it ` + JSON.stringify(leak));
        if (k === 1) { await shot(H, "4-host-pouring"); await shot(F, "4-friend-waiting"); }
      }
    }
    if (k === 2) {                                             // reload after locking in: the pour must stand
      await F.page.reload(); await F.page.waitForFunction(() => window.PourApp && PourApp.G && PourApp.G.mode === "net", null, { timeout: 30000 });
      ok(["sent", "reveal", "result"].includes(await phase(F)), "friend reloaded after locking in: still in (" + (await phase(F)) + ")");
    }
    await hostHold;
    const hpour = await myPour(H);
    if (k === 1) { await waitPhase(H, ["reveal"]); await H.page.waitForTimeout(900); await shot(H, "5-filling"); }
    await Promise.all([waitPhase(H, ["result", "over"]), waitPhase(F, ["result", "over"])]);
    const [hl, fl] = await Promise.all([H.page.evaluate(() => PourApp.G.last), F.page.evaluate(() => PourApp.G.last)]);
    ok(hl.ml[0] === fl.ml[1] && hl.ml[1] === fl.ml[0] && hl.w === (fl.w < 0 ? -1 : 1 - fl.w), `round ${k}: same result on both ${JSON.stringify(hl)} / ${JSON.stringify(fl)}`);
    ok(hl.ml[0] === Math.round(hpour.ml) && (!fp || hl.ml[1] === Math.round(fp.ml)), `round ${k}: result = what each phone poured (host ${hpour.ml.toFixed(2)}, friend ${fp && fp.ml})`);
    if (k === 1) { await shot(H, "6-result"); await shot(F, "6-result"); }
    const hpts = await H.page.evaluate(() => PourApp.G.m.points);
    if (Math.max(...hpts) >= 5) break;
  }
  ok(sawSecret, "secrecy checked mid-pour at least once");
  for (const p of [H, F]) await p.page.waitForFunction(() => PourApp.G && PourApp.G.m.over, null, { timeout: 30000 });
  const [hm, fm] = await Promise.all([H.page.evaluate(() => PourApp.G.m), F.page.evaluate(() => PourApp.G.m)]);
  ok(hm.points.join() === fm.points.slice().reverse().join() && hm.winner === 0, "game over, same score on both " + JSON.stringify([hm.points, fm.points]));
  await H.page.waitForTimeout(1500); await shot(H, "7-over"); await shot(F, "7-over");
  await F.page.evaluate(() => { const s = document.querySelector(".sheet-back"); if (s) s.remove(); });
  await F.page.click(".actions [data-act=again]");
  for (const p of [H, F]) await p.page.waitForFunction(() => PourApp.G && !PourApp.G.m.over && PourApp.G.m.points.join() === "0,0" && PourApp.G.phase === "ready", null, { timeout: 30000 });
  ok(true, "Play again: a fresh game on both");
  for (const p of [H, F]) ok(await p.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), p.tag + ": no sideways scroll");
} catch (e) { ok(false, String(e.message).split("\n")[0]); if (out) { await shot(H, "x"); await shot(F, "x"); } }
try { for (const p of [F, H]) { await p.page.click("#tabs [data-tab=settings]"); await p.page.click("[data-act=netleave]"); } await H.page.waitForTimeout(1500); } catch (e) { /* ignore */ }
for (const p of [H, F]) ok(!p.errs.length, p.tag + ": no page errors " + p.errs.slice(0, 2).join(" | "));
await b.close();
console.log(bad.length ? `\n${bad.length} FAILED` : "\nall ok"); process.exitCode = bad.length ? 1 : 0;

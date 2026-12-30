// Back button, Give up and the other fixes from the 2026-12-30 new-user test, headless: iPhone size (WebKit) and laptop (Chromium).
// node tests/back-ui.mjs [url | game folder] [shotDir]     (default: this folder, served from here; nothing reaches Firebase)
// The same file in all eight mini games; the parts for one game run only there.
import { createRequire } from "node:module"; import path from "node:path"; import os from "node:os"; import fs from "node:fs"; import http from "node:http"; import { fileURLToPath } from "node:url";
const pw = createRequire(import.meta.url)(path.join(os.homedir(), ".claude/tools/node_modules/playwright"));
const arg = process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), out = process.argv[3] || null;
if (out) fs.mkdirSync(out, { recursive: true });
let url = arg, server = null;
if (!/^https?:/.test(arg)) {
  const T = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png" };
  server = http.createServer((q, r) => { const f = path.join(arg, decodeURIComponent(new URL(q.url, "http://x").pathname).replace(/\/$/, "/index.html")); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { "content-type": T[path.extname(f)] || "text/plain", "cache-control": "no-store" }); r.end(e ? "no" : b); }); });
  await new Promise((r) => server.listen(0, "127.0.0.1", r)); url = `http://127.0.0.1:${server.address().port}/`;
}
const APPS = { CanIBring: "canibring", ForeheadWord: "foreheadword", PoisonApp: "poison", WordLadder: "wordladder", PourApp: "pour", SameWord: "sameword", DontSay: "dontsay", OneWordHints: "owh" };
const bad = []; let n = 0;
const ok = (c, t) => { n++; console.log((c ? "ok   " : "FAIL ") + t); if (!c) bad.push(t); };

async function run(tag, engine, opt) {
  const b = await pw[engine].launch(), ctx = await b.newContext({ ...opt, serviceWorkers: "block" }), page = await ctx.newPage();
  await ctx.route(/googleapis|gstatic|firebase/, (r) => r.abort());
  page.setDefaultTimeout(8000);
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  const shot = (k) => (out ? page.screenshot({ path: path.join(out, `${app}-${tag}-${k}.png`) }) : null);
  const wait = (ms) => page.waitForTimeout(ms);
  const ready = () => page.waitForFunction((a) => a.find((k) => window[k]), Object.keys(APPS));
  // the entry is added just after the tap (a 0 ms timer): a script can press Back sooner than that, a person can't
  const back = async () => { await wait(150); await page.evaluate(() => new Promise((r) => { addEventListener("popstate", r, { once: true }); setTimeout(r, 4000); history.back(); })).catch(() => {}); await wait(600); };
  const here = () => page.url() === url;
  const seen = (s) => page.locator(s).first().isVisible();
  const tap = (s) => page.locator(s + ":visible").first().click();
  const onPlay = () => page.evaluate(() => document.querySelector("#v-play").classList.contains("on"));
  const fresh = async () => { await page.goto(url + "icon.svg"); await page.goto(url); await ready(); await page.evaluate(() => localStorage.clear()); await page.reload(); await ready(); };
  // each part on its own fresh visit, so one failure can't hide the next
  const part = async (name, fn) => { try { await fresh(); await fn((c, t) => ok(c, `${tag}: ${t}`)); } catch (e) { ok(false, `${tag}: ${name}: ${String(e.message).split("\n")[0]}`); await shot("fail-" + name.replace(/\W+/g, "-")); } };
  await page.goto(url); const app = await (await ready()).jsonValue();
  const START = await page.evaluate(() => (document.querySelector("#v-play [data-act=local]") ? "[data-act=local]" : "[data-act=play]"));
  const playing = () => page.evaluate((a) => { const x = window[a]; return !!(x.L || x.G); }, app);
  const sheet = () => page.evaluate(() => (document.querySelector(".sheet-back .bsheet") || { textContent: "" }).textContent.replace(/\s+/g, " ").trim());

  // the same picture with and without clipping: the box doesn't cut the letters
  const whole = async (box, css) => { const a = await page.locator(box).first().screenshot({ animations: "disabled" }); await page.addStyleTag({ content: css + " { overflow: visible !important }" }); return a.equals(await page.locator(box).first().screenshot({ animations: "disabled" })); };
  await part("button text", async (ok) => { await page.evaluate((s) => { document.querySelector("#v-play " + s + " .sub").textContent = "guess, pay, jump"; }, START); ok(await whole("#v-play " + START, ".btn .sub"), "the small line on the buttons keeps its letter tails"); });
  await part("rules", async (ok) => {
    await tap("[data-act=rules]"); ok(await seen(".bsheet"), "the rules open");
    await back(); ok(here() && !(await seen(".sheet-back")), "Back closes the rules and stays on the site");
    if (!here()) return;
    await tap("[data-act=rules]"); await tap(".bsheet [data-act=close]"); await back();
    ok(!here(), "with nothing open, one Back leaves (no dead press after the Close button)");
  });
  if (await page.evaluate(() => !!window.Profile)) await part("My stats", async (ok) => {
    await tap("[data-act=stats]"); ok(await seen(".pf-ov"), "My stats opens");
    await back(); ok(here() && !(await seen(".pf-ov")), "Back closes My stats");
  });
  await part("Settings", async (ok) => {
    await page.click("#tabs [data-tab=settings]"); await tap("#v-settings [data-act=rules]");
    await back(); ok(here() && !(await seen(".sheet-back")) && !(await onPlay()), "Back closes the rules opened from Settings, Settings stays");
    await back(); ok(here() && (await onPlay()), "the next Back goes from Settings to the game");
    await back(); ok(!here(), "and the next one leaves");
  });
  const sub = await page.evaluate(() => 0).then(() => ["CanIBring", "ForeheadWord", "WordLadder", "SameWord", "DontSay", "OneWordHints"].includes(app) ? "[data-act=online]" : app === "PoisonApp" ? "[data-mode=net]" : null);
  if (sub) await part("Online screen", async (ok) => {
    await tap(sub); ok(await seen("#netCode"), "the Online screen opens");
    await back(); ok(here() && (await seen(START)), "Back goes to the game's first screen");
  });
  await part("running game", async (ok) => {
    await tap(START); ok(await playing(), "a game starts");
    await back(); ok(here() && /^Quit this (game|puzzle)\?/.test(await sheet()), `Back asks before leaving the game: "${await sheet()}"`);
    await shot("quit");
    if (!here()) return;
    await tap(".bsheet [data-act=close]"); ok(await playing() && !(await sheet()), "Keep playing goes on with it");
    await page.click("#tabs [data-tab=settings]"); await back(); ok(here() && await onPlay() && !(await sheet()), "Back from Settings returns to the game without a question");
    await page.reload(); await ready(); ok(await playing(), "a reload keeps the game");
    await back(); ok(here() && /^Quit this/.test(await sheet()), "Back asks after a reload too");
    await tap(".bsheet [data-act=quit]"); ok(here() && !(await playing()) && (await seen(START)), "Quit goes to the first screen");
    await back(); ok(!here(), "then Back leaves");
  });

  if (app === "CanIBring") {
    const turn = () => page.textContent(".phase"), err = () => page.textContent(".say-err");
    const words = () => page.evaluate(() => window.CanIBring.L.s.test.words.join());
    await part("guess can be undone", async (ok) => {
      await tap(START); const who = await turn(); await page.click("[data-act=guess]"); const w = await words();
      await shot("guess"); ok(await seen("[data-act=unguess]"), "the test has a Back button");
      await page.click("[data-act=unguess]"); ok(await seen("#word") && (await turn()) === who, "it returns to asking, same player");
      await page.click("[data-act=guess]"); ok((await words()) === w, "guessing again gives the same 6 words");
      await page.click("[data-act=unguess]"); await page.fill("#word", "zebra"); await page.click("[data-act=ask]"); ok((await turn()) !== who, "asking still passes the turn");
    });
    await part("friend's rule: guess can be undone", async (ok) => {
      await tap("[data-who=friend]"); await tap(START); await page.click("[data-act=uncover]"); await page.fill("#rule", "Green things"); await page.click("[data-act=setrule]");
      const who = await turn(); await page.click("[data-act=guess]"); ok(await seen("[data-act=verdict]"), "the friend is asked Right or Wrong");
      await page.click("[data-act=unguess]"); ok(await seen("#word") && (await turn()) === who, "Back returns to asking, same player");
    });
    await part("Give up", async (ok) => {
      await tap(START); await page.click("[data-act=giveup]");
      ok(await seen("#word") && /^Give up\?/.test(await sheet()), "one tap on Give up only asks"); await shot("giveup");
      await tap(".bsheet [data-act=close]"); ok(await seen("#word"), "Keep playing keeps the round");
      await page.click("[data-act=giveup]"); await tap(".bsheet [data-act=giveup-yes]"); ok(await seen(".rule-box") && !(await sheet()), "Give up shows the rule");
    });
    await part("same mistake twice", async (ok) => {
      await tap(START); await page.fill("#word", "horse"); await page.click("[data-act=ask]");
      await page.fill("#word", "horse"); await page.click("[data-act=ask]"); const one = await err(); ok(/Already asked/.test(one), "a repeat is refused with a message");
      await page.fill("#word", ""); ok(!(await err()), "typing clears it"); await page.fill("#word", "horse"); await page.click("[data-act=ask]");
      ok((await err()) === one, "the same mistake again shows the message again");
    });
  }
  if (app === "ForeheadWord") {
    const hold = async (w) => {
      await tap(START);
      for (let k = 0; k < 8 && (await seen("[data-act=uncover]")); k++) { await page.click("[data-act=uncover]"); await page.fill("#word", w); await page.click("[data-act=lock]"); }
      await page.click("[data-act=forehead]"); await page.waitForSelector(".fore-word");
    };
    for (const w of ["Spaghetti", "Jumping jellyfish", "Gypsy"]) await part("letters " + w, async (ok) => {
      await hold(w); await wait(300); await shot("fore-" + w.split(" ")[0]);
      ok(await whole(".fore", ".fore-word, .fore-word span"), `"${w}" is drawn whole (nothing clipped)`);
      ok(await page.evaluate(() => { const r = document.querySelector(".fore-word span").getBoundingClientRect(), o = document.querySelector(".fore-word").getBoundingClientRect(); return r.top >= o.top - 1 && r.bottom <= o.bottom + 1 && document.querySelector(".fore-x").getBoundingClientRect().bottom <= innerHeight; }), `"${w}" fits its space, buttons on screen`);
    });
    await part("Give up", async (ok) => {
      await hold("Piano"); await tap(".fore-x"); ok(await seen(".fore") && /^Give up\?/.test(await sheet()), "one tap on Give up only asks"); await wait(200); await shot("giveup");
      await tap(".bsheet [data-act=close]"); ok(await seen(".fore") && !(await sheet()), "Keep playing keeps the word up");
      await tap(".fore-x"); await tap(".bsheet [data-act=give-yes]"); ok(!(await seen(".fore")) && (await page.evaluate(() => window.ForeheadWord.L.s.out.length + window.ForeheadWord.L.s.done.length)) > 0, "Give up gives up");
    });
    await part("word on the forehead", async (ok) => {
      await hold("Piano"); await back(); ok(here() && !(await seen(".fore")) && await playing(), "Back takes the word down, the game goes on");
    });
  }
  if (app === "PoisonApp") await part("First to", async (ok) => {
    await page.click("#tabs [data-tab=settings]"); await shot("settings");
    const w = await page.$$eval("#v-settings [data-win]", (l) => l.map((x) => Math.round(x.getBoundingClientRect().width)));
    ok(w.length === 3 && Math.min(...w) >= 40, `the First to buttons are ${w.join(", ")} px wide`);
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Settings doesn't scroll sideways");
    ok(await page.$$eval("#v-settings .seg button", (l) => l.every((x) => { const r = document.createRange(); r.selectNodeContents(x); const t = r.getBoundingClientRect(), b = x.getBoundingClientRect(); return t.left - b.left >= 6 && b.right - t.right >= 6; })), "every choice keeps room around its word");
  });
  if (app === "WordLadder") await part("stale message", async (ok) => {
    await page.click("[data-level=custom]"); await tap(START); const red = () => page.locator("#v-play p.bad").count();
    ok((await red()) === 1, "Start with no words shows the red message");
    await page.fill("#from", "cold"); await page.fill("#to", "warm"); await shot("custom");
    ok((await red()) === 0 && (await seen("#check .good")), "two good words take it away");
  });
  ok(!errs.length, `${tag}: no page errors ${errs.slice(0, 2).join(" | ")}`);
  await b.close();
}
const only = process.env.ONLY;
if (only !== "1280") await run("393", "webkit", { ...pw.devices["iPhone 15"], viewport: { width: 393, height: 659 } });
if (only !== "393") await run("1440", "chromium", { viewport: { width: 1440, height: 900 } });
if (server) { server.closeAllConnections(); server.close(); }
console.log(bad.length ? `\n${bad.length} of ${n} FAILED` : `\nall ${n} ok`); process.exitCode = bad.length ? 1 : 0;

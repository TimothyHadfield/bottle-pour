// Bottle Pour: the page. Setup, the two-sided table, the computer, results, odds, settings.
import { CFG, EMPTY, newMatch, newRound, stepRound, press, release, endRound, dribbleOf, shownSide, marginOf, isBest } from "./pour.mjs";
import { makeBot, seen, LEVELS, LEVEL_NAME } from "./bots.mjs";
import { STRENGTH } from "./strength-data.mjs";

const FX = window.FX;
const $ = (sel, root = document) => root.querySelector(sel);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const BUILD = (document.querySelector("script[data-version]") || { dataset: {} }).dataset.version || "0";
const ml = (v) => Math.round(v).toLocaleString() + " ml";
const pct = (x) => (x == null ? "" : (x * 100).toFixed(1) + "%");

// ------------------------------------------------------------------ storage (always try/catch)
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
};
const SET_DEF = { mode: "two", level: "easy", names: ["", ""], buzz: true };
const settings = Object.assign({}, SET_DEF, store.get("pour:settings", {}));
if (!["two", "cpu"].includes(settings.mode)) settings.mode = "two";
if (!LEVEL_NAME[settings.level]) settings.level = "easy";
if (!Array.isArray(settings.names)) settings.names = ["", ""];
const saveSettings = () => store.set("pour:settings", settings);
const bestPour = () => +store.get("pour:best", 0) || 0;          // most ml in a cup without spilling, on this phone
const buzz = (p) => { if (settings.buzz && navigator.vibrate) try { navigator.vibrate(p); } catch (e) { /* not supported */ } };

if (FX && FX.define) FX.define("pour", (k) => {
  k.noise({ f: k.rnd(550, 800), f2: k.rnd(400, 600), q: 1.4, dur: 0.16, a: 0.03, vol: 0.32 });
  for (let i = 0; i < 2; i++) { const f = k.rnd(450, 800); k.tone({ f, f2: f * k.rnd(1.4, 1.9), dur: 0.05, vol: 0.05, at: k.rnd(0, 0.1) }); }
}, "moves");

// ------------------------------------------------------------------ game holder
// G: { gid, mode, level, names, m (match), phase: ready | count | live | reveal | result | over }
// RUN: the round being played (not saved: a reload mid-round replays that round with the same bottles)
let G = null, RUN = null, tab = "play", gen = 0;
const isCpu = (i) => !!G && G.mode === "cpu" && i === 1;
const savedPhase = (p) => (p === "count" || p === "live" ? "ready" : p === "reveal" ? (G.m.over ? "over" : "result") : p);
function saveGame() { if (G) store.set("pour:game", { ...G, phase: savedPhase(G.phase) }); }

function startGame() {
  gen++; stopLoop(); RUN = null;
  const cpu = settings.mode === "cpu";
  const names = cpu ? ["You", "Computer"] : [0, 1].map((i) => (settings.names[i] || "").trim() || "Player " + (i + 1));
  G = { gid: Date.now(), mode: settings.mode, level: settings.level, names, m: newMatch(), phase: "ready" };
  saveGame(); renderPlay();
}
function quitGame() { gen++; stopLoop(); RUN = null; G = null; store.del("pour:game"); closeSheet(); setTab("play"); }

// ------------------------------------------------------------------ a round: countdown, live loop, result
const held = [false, false];
function startRound() {
  if (!G || G.m.over || G.phase === "count" || G.phase === "live" || G.phase === "reveal") return;
  const my = ++gen;
  RUN = { r: newRound(G.m), bots: [0, 1].map((i) => (isCpu(i) ? makeBot(G.level) : null)), acc: 0, last: 0, raf: 0, snd: [0, 0], lifted: false };
  RUN.bots.forEach((b) => b && b.round());
  G.phase = "count"; renderGame();
  let n = 3;
  const tick = () => {
    if (my !== gen) return;
    if (n > 0) { bigMsg(String(n)); FX && FX.play("tick"); n--; setTimeout(tick, 750); return; }
    bigMsg("Pour!", "go"); FX && FX.play("turn"); buzz(25);
    G.phase = "live";
    for (let i = 0; i < 2; i++) if (held[i] && !isCpu(i)) press(RUN.r.sides[i]);
    renderGame();
    RUN.last = performance.now(); RUN.raf = requestAnimationFrame(frame);
    setTimeout(() => { if (my === gen) bigMsg(""); }, 650);
  };
  tick();
}
// run the physics up to `now` (ms). Called every frame and also right before a press or a let-go, so a
// finger's timing counts to the step (1/120 s) however slowly the screen redraws.
function advance(now) {
  const R = RUN, r = R.r;
  R.acc += Math.max(0, Math.min(1, (now - R.last) / 1000)); R.last = Math.max(R.last, now);   // a long stall (tab away) is not counted
  while (R.acc >= CFG.dt && !r.over) { stepOnce(); R.acc -= CFG.dt; }
  // Once every person is done, the computer's pour is played out at once: it pours blind (it never sees
  // the other side), so this gives the same pour, and waiting for it would tell you it is still pouring.
  if (!r.over && r.sides.every((s, i) => isCpu(i) || s.st === "done")) while (!r.over) stepOnce();
}
function stepOnce() {
  const R = RUN, r = R.r;
  for (let i = 0; i < 2; i++) if (R.bots[i]) {
    const a = R.bots[i].tick(seen(r, G.m, i));
    if (a === "press") press(r.sides[i]); else if (a === "release") release(r.sides[i]);
  }
  stepRound(r, CFG.dt);
}
function frame(now) {
  if (!RUN || !G || G.phase !== "live") return;
  const R = RUN, r = R.r;
  now = performance.now(); advance(now);
  for (let i = 0; i < 2; i++) {
    const s = r.sides[i];
    if (s.rate > 0 && !isCpu(i) && now - R.snd[i] > 120) { R.snd[i] = now; FX && FX.play("pour", { pan: i ? 0.6 : -0.6, vol: 0.4 + 0.6 * s.rate / CFG.rmax }); }
  }
  drawScenes(); drawPhase(); drawDone();
  if (r.over) finishRound(); else R.raf = requestAnimationFrame(frame);
}
function stopLoop() { if (RUN && RUN.raf) cancelAnimationFrame(RUN.raf); }
// both have finished (or time ran out): score it now, show it after the covers lift together.
// The covers lift, then both cups fill up side by side (the ml count up with them), so the bigger pour
// is the one still rising at the end; a spill runs over the brim as it passes the top.
const LIFT_AT = 450, FILL_MS = 900, SHOW_AT = LIFT_AT + FILL_MS + 150;
const easeOut = (f) => 1 - (1 - f) * (1 - f);
function fillShown(i) {                                         // ml shown in cup i during the fill-up
  if (!RUN || !RUN.fill0 || !G.last) return null;
  const f = Math.min(1, (performance.now() - RUN.fill0) / FILL_MS), full = Math.max(...G.last.ml, 1);
  return Math.min(G.last.ml[i], full * easeOut(f));            // the same speed on both sides: the smaller stops first
}
function finishRound() {
  const r = RUN.r, m = G.m, my = gen;
  const prevBest = bestPour();
  const w = endRound(m, r);
  G.last = { ml: r.sides.map((s) => s.poured), spilled: r.sides.map((s) => s.spilled), w };
  G.timeUp = r.t >= CFG.limit;
  // a new best pour on this phone (people only, never the computer)
  const nb = [0, 1].filter((i) => !isCpu(i) && isBest(prevBest, G.last.ml[i], G.last.spilled[i]));
  G.best = nb.length ? nb.reduce((a, b) => (G.last.ml[b] > G.last.ml[a] ? b : a)) : -1;
  if (G.best >= 0) store.set("pour:best", Math.round(G.last.ml[G.best]));
  G.phase = "reveal"; saveGame(); renderGame();
  setTimeout(() => {
    if (my !== gen || !G || G.phase !== "reveal") return;
    RUN.lifted = true; RUN.fill0 = performance.now(); updatePad(0); updatePad(1);
    FX && FX.play("pour", { vol: 0.5 });
    const splashed = [false, false];
    const step = () => {
      if (my !== gen || !G || G.phase !== "reveal") return;
      drawScenes(); drawDone();
      G.last.spilled.forEach((sp, i) => { if (sp && !splashed[i] && fillShown(i) >= CFG.cap) { splashed[i] = true; FX && FX.play("splash", { pan: i ? 0.6 : -0.6 }); if (!isCpu(i)) buzz([30, 40, 30]); } });
      if (performance.now() - RUN.fill0 < FILL_MS + 30) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, LIFT_AT);
  setTimeout(() => {
    if (my !== gen || !G || G.phase !== "reveal") return;
    G.phase = m.over ? "over" : "result"; saveGame();
    if (w >= 0) { FX && FX.play("coins", { pan: w ? 0.5 : -0.5 }); buzz(60); } else FX && FX.play("miss");
    renderGame();
    if (m.over) setTimeout(() => {
      if (my !== gen || !G || !G.m.over) return;
      const iWon = G.mode === "cpu" ? m.winner === 0 : m.winner >= 0;
      FX && FX.play(iWon ? "win" : "lose"); FX && FX.celebrate && FX.celebrate({ kind: iWon ? "win" : "lose" });
      openResults();
    }, 900);
  }, SHOW_AT);
}
// "Done ✓" under a cup once that side has let go (no amount)
function drawDone() {
  for (let i = 0; i < 2; i++) {
    const res = $(`.pad[data-side="${i}"] .res`); if (!res) continue;
    const t = resHTML(i);
    if (res.dataset.t !== t) { res.dataset.t = t; res.innerHTML = t; res.classList.toggle("done", t === DONE); }
  }
}
function setHeld(i, on) {
  if (held[i] === on || isCpu(i)) return;
  held[i] = on;
  const pad = $(`.pad[data-side="${i}"]`); if (pad) pad.classList.toggle("held", on);
  if (!RUN || !G || G.phase !== "live" || RUN.r.over) return;
  advance(performance.now());
  if (on) { if (press(RUN.r.sides[i])) FX && FX.unlock && FX.unlock(); } else release(RUN.r.sides[i]);
}

// ------------------------------------------------------------------ drawing one side (cup and bottle)
// Cup and bottle are drawn to the same scale: SC square units per ml, so equal areas hold equal water.
// The bottle body is a plain 60-wide tube (its height comes from CFG.bottle), with a tick every 100 ml and
// a long mark every cupful. The tube is the same from either end, so the marks read right upright or tipped.
const CUP = { top: 240, bot: 300, wt: 68, wb: 52, cx: 175 };
const SC = ((CUP.wt + CUP.wb) / 2) * (CUP.bot - CUP.top) / CFG.cap;
const BOT = { x: 75, w: 60, base: 300 };
BOT.len = CFG.bottle * SC / BOT.w; BOT.top = BOT.base - BOT.len;
const MOUTH0 = { x: BOT.x, y: BOT.top - 30 }, MOUTH = { x: CUP.cx - 6, y: CUP.top - 30 }, ANG_POUR = 140;
// the turning point that puts the tipped bottle's mouth over the cup
const PIV = (() => {
  const a = ANG_POUR * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const rx = MOUTH0.x * c - MOUTH0.y * s, ry = MOUTH0.x * s + MOUTH0.y * c;
  const bx = MOUTH.x - rx, by = MOUTH.y - ry, det = 2 - 2 * c;
  return { x: ((1 - c) * bx - s * by) / det, y: (s * bx + (1 - c) * by) / det };
})();
const BOTTLE_PATH = (() => {
  const x = BOT.x, h = BOT.w / 2, t = BOT.top, b = BOT.base;
  return `M${x - h},${t} L${x - h},${b - 5} Q${x - h},${b} ${x - h + 5},${b} L${x + h - 5},${b} Q${x + h},${b} ${x + h},${b - 5} L${x + h},${t} Q${x + h},${t - 10} ${x + 12},${t - 16} L${x + 12},${t - 30} L${x - 12},${t - 30} L${x - 12},${t - 16} Q${x - h},${t - 10} ${x - h},${t} Z`;
})();
const VIEW = (() => {                                         // what both bottle positions and the cup cover
  const a = ANG_POUR * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), h = BOT.w / 2;
  const pts = [[BOT.x - h, BOT.base], [BOT.x + h, BOT.base], [BOT.x - h, BOT.top - 36], [BOT.x + h, BOT.top - 36]];
  const turned = pts.map(([x, y]) => [PIV.x + (x - PIV.x) * c - (y - PIV.y) * s, PIV.y + (x - PIV.x) * s + (y - PIV.y) * c]);
  const all = pts.concat(turned, [[CUP.cx + 46, CUP.bot + 10], [CUP.cx - 46, CUP.top - 8]]);
  const x0 = Math.min(...all.map((p) => p[0])) - 4, x1 = Math.max(...all.map((p) => p[0])) + 4;
  const y0 = Math.min(...all.map((p) => p[1])) - 4, y1 = Math.max(...all.map((p) => p[1])) + 2;
  return `${x0.toFixed(0)} ${y0.toFixed(0)} ${(x1 - x0).toFixed(0)} ${(y1 - y0).toFixed(0)}`;
})();
function bottleMarks() {
  let out = "";
  for (let v = 100; v < CFG.bottle - 1; v += 100) {
    const y = (BOT.base - v * SC / BOT.w).toFixed(1), cup = v % CFG.cap === 0;
    out += cup ? `<line class="mark cupmark" x1="${BOT.x - BOT.w / 2}" y1="${y}" x2="${BOT.x + BOT.w / 2}" y2="${y}"/>`
      : `<line class="mark" x1="${BOT.x - BOT.w / 2}" y1="${y}" x2="${BOT.x - BOT.w / 2 + 13}" y2="${y}"/>`;
  }
  return out;
}
function cupLevel(f) {                                       // water height for a share of the cup (by area)
  const H = CUP.bot - CUP.top, a = (CUP.wt - CUP.wb) / (2 * H), full = CUP.wb * H + a * H * H;
  return f <= 0 ? 0 : (-CUP.wb + Math.sqrt(CUP.wb * CUP.wb + 4 * a * f * full)) / (2 * a);
}
const halfW = (y) => (CUP.wb + (CUP.wt - CUP.wb) * (CUP.bot - y) / (CUP.bot - CUP.top)) / 2;
function sceneSVG(i) {
  const L = CUP.cx - CUP.wt / 2, Rr = CUP.cx + CUP.wt / 2, bl = CUP.cx - CUP.wb / 2, br = CUP.cx + CUP.wb / 2;
  return `<svg class="scene" viewBox="${VIEW}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
    <defs><clipPath id="bc${i}"><rect x="${BOT.x - BOT.w / 2}" y="${BOT.top}" width="${BOT.w}" height="${BOT.len}" rx="5"/></clipPath></defs>
    <line class="table-line" x1="${BOT.x - BOT.w / 2 - 6}" y1="303" x2="${CUP.cx + 44}" y2="303"/>
    <ellipse class="spillw" data-k="puddle" cx="${CUP.cx}" cy="304" rx="0" ry="4"/>
    <rect class="stream" data-k="stream" x="${MOUTH.x - 2}" y="${MOUTH.y}" width="4" height="0" rx="2"/>
    <polygon class="cupwater" data-k="cw" points=""/>
    <polygon class="spillw" data-k="dl" points="${L - 3},${CUP.top - 1} ${L + 1},${CUP.top - 1} ${bl + 6},${CUP.bot + 1} ${bl},${CUP.bot + 2}" opacity="0"/>
    <polygon class="spillw" data-k="dr" points="${Rr + 3},${CUP.top - 1} ${Rr - 1},${CUP.top - 1} ${br - 6},${CUP.bot + 1} ${br},${CUP.bot + 2}" opacity="0"/>
    <path class="glass" d="M${L - 2},${CUP.top - 2} L${Rr + 2},${CUP.top - 2} L${br + 1},${CUP.bot + 1} L${bl - 1},${CUP.bot + 1} Z"/>
    <g class="sleeve-g" data-k="sleeve">
      <path class="sleeve" d="M${L - 6},${CUP.top - 6} L${Rr + 6},${CUP.top - 6} L${br + 4},${CUP.bot + 2} L${bl - 4},${CUP.bot + 2} Z"/>
      <line class="sleeve-band" x1="${L - 4}" y1="${CUP.top + 4}" x2="${Rr + 4}" y2="${CUP.top + 4}"/>
      <text class="sleeve-q" x="${CUP.cx}" y="${CUP.top + 44}" text-anchor="middle"${i ? ` transform="translate(${2 * CUP.cx},0) scale(-1,1)"` : ""}>?</text>
    </g>
    <g class="bottle-g" data-k="bottle" style="transform-origin:${PIV.x.toFixed(2)}px ${PIV.y.toFixed(2)}px;transform:rotate(0deg)">
      <rect class="water" data-k="bw" x="${BOT.x - BOT.w / 2}" y="${BOT.top}" width="${BOT.w}" height="0" clip-path="url(#bc${i})"/>
      ${bottleMarks()}
      <path class="glass" d="${BOTTLE_PATH}"/>
      <rect class="cap" x="${BOT.x - 13}" y="${BOT.top - 35}" width="26" height="6" rx="1.5"/>
    </g>
  </svg>`;
}
// v: what the screen may show of this side (shownSide); the cup is null while it is covered
function drawScene(i, v) {
  const svg = $(`.pad[data-side="${i}"] svg.scene`); if (!svg) return;
  const k = (n) => svg.querySelector(`[data-k="${n}"]`);
  // bottle: tipped while pouring (water at the mouth end), upright at rest (water at the bottom)
  k("bottle").style.transform = `rotate(${v.tipped ? ANG_POUR : 0}deg)`;
  const bh = BOT.len * Math.max(0, Math.min(1, v.bottle / CFG.bottle)), bw = k("bw");
  bw.setAttribute("height", bh.toFixed(1));
  bw.setAttribute("y", (v.tipped ? BOT.top : BOT.base - bh).toFixed(1));
  // cup water: only once uncovered
  const poured = v.cup ? v.cup.ml : 0, spilled = !!(v.cup && v.cup.spilled);
  const h = cupLevel(Math.min(1, poured / CFG.cap)), y = CUP.bot - h, cw = k("cw");
  if (h > 0.2) cw.setAttribute("points", `${CUP.cx - halfW(y)},${y} ${CUP.cx + halfW(y)},${y} ${CUP.cx + CUP.wb / 2},${CUP.bot} ${CUP.cx - CUP.wb / 2},${CUP.bot}`);
  else cw.setAttribute("points", "");
  // stream from the mouth into the cup (under the cover while it is on)
  const st = k("stream"), w = v.rate > 0 ? 1.5 + 4.5 * v.rate / CFG.rmax : 0;
  st.setAttribute("width", w.toFixed(2)); st.setAttribute("x", (MOUTH.x - w / 2).toFixed(2));
  st.setAttribute("height", w > 0 ? Math.max(0, (v.cup ? y : CUP.top + 6) - MOUTH.y).toFixed(1) : "0");
  // spill: water down the outside and a puddle
  const over = spilled ? Math.min(1, (poured - CFG.cap) / 40 + 0.35) : 0;
  k("dl").setAttribute("opacity", over.toFixed(2)); k("dr").setAttribute("opacity", over.toFixed(2));
  k("puddle").setAttribute("rx", (spilled ? 26 + 22 * Math.min(1, (poured - CFG.cap) / 120) : 0).toFixed(1));
}
const revealed = () => G.phase === "reveal" || G.phase === "result" || G.phase === "over";
const covered = () => G.phase === "count" || G.phase === "live" || (G.phase === "reveal" && !(RUN && RUN.lifted));
function drawScenes() {
  const r = RUN && RUN.r, open = revealed() && !covered();       // nothing of a cup (not even a puddle) until the covers lift
  for (let i = 0; i < 2; i++) {
    const v = shownSide(r, G.m, i, open, isCpu(i) && !open);
    if (open && !v.cup && G.last) v.cup = { ml: G.last.ml[i], spilled: G.last.spilled[i] };   // after a reload
    if (open && G.phase === "reveal" && v.cup) { const s = fillShown(i); if (s != null) v.cup = { ml: s, spilled: v.cup.spilled && s >= CFG.cap }; }
    drawScene(i, v);
  }
}

// ------------------------------------------------------------------ the table
function phaseText() {
  const m = G.m, nm = G.names;
  if (G.phase === "ready") return m.hist.length ? "Cups emptied" : "First to " + CFG.win;
  if (G.phase === "count") return "Get ready";
  if (G.phase === "live") { const left = Math.max(0, Math.ceil(CFG.limit - RUN.r.t)); return `Pour! ${left} s`; }
  if (G.phase === "reveal") return G.timeUp ? "Time! Lifting the cups" : "Both done! Lifting the cups";
  const w = G.last ? G.last.w : -1;
  if (G.phase === "over") return m.winner < 0 ? "Draw" : (G.mode === "cpu" && m.winner === 0 ? "You win!" : nm[m.winner] + " wins!");
  if (w < 0) return G.last && G.last.spilled.every(Boolean) ? "Both spilled: no point" : G.last && !G.last.spilled.some(Boolean) && Math.round(G.last.ml[0]) > 0 ? "Dead level: no point" : "No point";
  const who = G.mode === "cpu" && w === 0 ? "you" : nm[w], by = G.last ? marginOf(G.last) : null;
  if (by == null) return "Point to " + who + (G.last && G.last.spilled[1 - w] ? " · spill" : "");
  return by <= 5 ? `Photo finish! ${G.mode === "cpu" && w === 0 ? "You" : nm[w]} by ${by} ml` : `Point to ${who} · by ${by} ml`;
}
function drawPhase() { const p = $(".phase"); if (p) p.textContent = phaseText(); }
const DONE = "Done ✓";
function resHTML(i) {
  if (G.phase === "reveal" && RUN && RUN.fill0 && G.last) {    // counting up with the water
    const s = fillShown(i);
    return G.last.spilled[i] && s >= CFG.cap ? "Spilled!" : ml(s);
  }
  if ((G.phase === "live" || G.phase === "reveal") && RUN) return shownSide(RUN.r, G.m, i, false, isCpu(i)).done ? DONE : "";
  if (!(G.phase === "result" || G.phase === "over") || !G.last) return "";
  const plus = G.last.w === i ? `<span class="plus">+1</span>` : "";
  const best = G.best === i ? `<span class="best">Best pour!</span>` : "";
  return G.last.spilled[i] ? `Spilled!${plus}` : `${ml(G.last.ml[i])}${plus}${best}`;
}
// the pads are built once per game and then only updated, so a finger held on one is never cut off
function padHTML(i) {
  const cpu = isCpu(i), nm = cpu ? "Computer" : G.names[i];
  return `<div class="pad p${i}${cpu ? " cpu" : ""}" data-side="${i}" ${cpu ? "" : `role="button" aria-label="Hold to pour, ${esc(nm)}"`}>
    <div class="who"><span class="nm">${esc(nm)}</span><span class="pips">${Array.from({ length: CFG.win }, () => "<i></i>").join("")}</span></div>
    <div class="bml"></div>
    ${sceneSVG(i)}
    <div class="res"></div>
    ${cpu ? "" : `<div class="hint">Hold to pour<kbd>${i ? "L" : "A"}</kbd></div>`}
  </div>`;
}
function updatePad(i) {
  const pad = $(`.pad[data-side="${i}"]`); if (!pad) return;
  const m = G.m, cpu = isCpu(i), pts = m.points[i], done = G.phase === "result" || G.phase === "over";
  pad.classList.toggle("held", held[i] && !cpu);
  pad.classList.toggle("covered", covered());
  pad.classList.toggle("won", done && !!G.last && G.last.w === i);
  pad.querySelectorAll(".pips i").forEach((el, k) => el.classList.toggle("on", k < pts));
  pad.querySelector(".pips").setAttribute("aria-label", pts + " points");
  pad.querySelector(".bml").textContent = "Bottle " + (m.bottles[i] <= EMPTY ? "empty" : ml(m.bottles[i]));
  const res = pad.querySelector(".res"), t = resHTML(i);
  res.dataset.t = t; res.innerHTML = t; res.classList.toggle("done", t === DONE);
  res.classList.toggle("spill", done && !!G.last && G.last.spilled[i]);
  const hint = pad.querySelector(".hint"); if (hint) hint.hidden = !(G.phase === "ready" || G.phase === "count");
}
function actionsHTML() {
  const m = G.m;
  if (G.phase === "ready") return `<button class="btn big warm" data-act="go">Start round ${m.round}<span class="sub">3-2-1, then hold your side</span></button>`;
  if (G.phase === "count" || G.phase === "live") return `<div class="wait">Hold to pour · let go to stop</div>`;
  if (G.phase === "reveal") return `<div class="wait">Lifting the cups…</div>`;
  if (G.phase === "result") return `<button class="btn big warm" data-act="go">Next round<span class="sub">round ${m.round}</span></button>`;
  return `<button class="btn big" data-act="results">Results</button><button class="btn big warm" data-act="again">New game</button>`;
}
function renderGame() {
  const v = $("#v-play"); if (!G) return renderSetup();
  const game = $(".game", v);
  if (!game || game.dataset.gid !== String(G.gid)) {
    v.innerHTML = `<div class="game" data-gid="${G.gid}">
      <div class="topbar"><span class="rnd">Round<b></b></span><span class="phase"></span><button class="q" data-act="rules" aria-label="Rules">?</button></div>
      <div class="field">${padHTML(0)}${padHTML(1)}<div class="big-msg" id="bigMsg"></div></div>
      <div class="actions"></div>
    </div>`;
  }
  $(".rnd b", v).textContent = revealed() ? G.m.hist.length : G.m.round;
  drawPhase();
  updatePad(0); updatePad(1);
  $(".actions", v).innerHTML = actionsHTML();
  drawScenes();
}
function bigMsg(t, cls) { const b = $("#bigMsg"); if (b) b.innerHTML = t ? `<span class="${cls || ""}">${esc(t)}</span>` : ""; }

// ------------------------------------------------------------------ setup screen
function renderSetup() {
  const v = $("#v-play"), cpu = settings.mode === "cpu";
  v.innerHTML = `<div class="setup">
    <div class="hero"><img src="icon.svg" alt=""><h1>Bottle Pour</h1></div>
    <p class="tagline">Pour the most without spilling. Your bottle has to last the whole game.</p>
    <div class="lbl-row"><span class="label">Play</span><button class="q" data-act="rules" aria-label="Rules">?</button></div>
    <div class="seg"><button data-mode="two" aria-pressed="${!cpu}">2 players</button><button data-mode="cpu" aria-pressed="${cpu}">Vs computer</button></div>
    ${cpu ? `<div class="lbl-row"><span class="label">Computer</span><button class="q" data-pop="${esc(levelBlurb())}" aria-label="How strong is it?">?</button></div>
    <div class="seg">${LEVELS.map((l) => `<button data-level="${l.id}" aria-pressed="${settings.level === l.id}">${l.name}</button>`).join("")}</div>`
    : `<div class="names">${[0, 1].map((i) => `<input class="txt" data-name="${i}" maxlength="12" placeholder="Player ${i + 1}" value="${esc(settings.names[i] || "")}" aria-label="Name of player ${i + 1}">`).join("")}</div>`}
    <div class="starts"><button class="btn big warm" data-act="play">Play<span class="sub">${cpu ? "you on the left" : "phone flat between you"}</span></button></div>
    ${bestPour() ? `<div class="muted small center">Best pour: <b class="good">${bestPour()} ml</b> of ${CFG.cap}</div>` : ""}
    <div class="links"><button class="btn small ghost" data-act="rules">Rules</button><a class="btn small ghost" href="../">All games</a></div>
  </div>`;
}
function levelBlurb() {
  const how = "Both pour blind like you: they see their own bottle drop and the cups from past rounds, never a cup mid-pour. Easy guesses roughly how much water it can spare and misreads its bottle. Hard reads its bottle well and plans from how much you poured before and how much water each bottle has left.";
  const m = STRENGTH && STRENGTH.hardVsEasy;
  return m ? `${how} Measured over ${STRENGTH.games.toLocaleString()} games: Hard beats Easy ${pct(m.aWins)} of the time.` : how;
}
function renderPlay() { if (G) renderGame(); else renderSetup(); }

// ------------------------------------------------------------------ results, odds, settings
function openResults() {
  if (!G) return;
  const m = G.m, nm = G.names;
  const title = m.winner < 0 ? "Draw" : G.mode === "cpu" ? (m.winner === 0 ? "You win!" : "The computer wins") : nm[m.winner] + " wins!";
  const why = Math.max(...m.points) >= CFG.win ? "" : `<p class="muted small">Both bottles ran dry, so most points ${m.winner < 0 ? "is level" : "wins"}.</p>`;
  const rows = m.hist.map((h, k) => `<tr><td>${k + 1}</td>${[0, 1].map((i) => `<td class="${h.w === i ? "" : "muted"}">${h.spilled[i] ? '<span class="bad">spilled</span>' : ml(h.ml[i])}${h.w === i ? " <b>+1</b>" : ""}</td>`).join("")}</tr>`).join("");
  openSheet(`<div class="row"><h3 class="grow">${esc(title)}</h3><button class="btn small" data-act="close">Close</button></div>
    <div class="final"><span class="a">${m.points[0]}</span><span class="d">–</span><span class="b">${m.points[1]}</span></div>
    ${why}
    <table class="nums"><thead><tr><th>Round</th><th>${esc(nm[0])}</th><th>${esc(nm[1])}</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="row"><button class="btn grow" data-act="close">See the cups</button><button class="btn warm grow" data-act="again">New game</button></div>`);
}
function renderOdds() {
  const S = STRENGTH;
  const row = (name, r, a) => `<tr><td>${name}</td><td>${a ? `<b>${pct(r.aWins)}</b>` : ""}</td><td>${pct(r.draws)}</td><td>${r.avgRounds.toFixed(1)} <span class="muted">(${r.p10}–${r.p90})</span></td><td>${pct(r.dryEnds)}</td></tr>`;
  const lv = S ? `<div class="panel"><span class="label">Computer levels · ${S.games.toLocaleString()} games each</span>
      <table class="nums"><thead><tr><th>Game</th><th>Hard wins</th><th>Draws</th><th>Rounds</th><th>Ran dry</th></tr></thead><tbody>
      ${row("Hard vs Easy", S.hardVsEasy, true)}${row("Hard vs Hard", S.hardVsHard, false)}${row("Easy vs Easy", S.easyVsEasy, false)}
      </tbody></table>
      <span class="muted small">Spills per pour: Easy ${pct(S.hardVsEasy.spillRate.easy)}, Hard ${pct(S.hardVsEasy.spillRate.hard)}. Rounds: average (most games). Ran dry: both bottles emptied before anyone had ${CFG.win}. Measured ${esc(S.date)} by computer against computer with the page's own physics, both pouring blind.</span></div>` : '<div class="panel"><span class="muted">The computers are being measured.</span></div>';
  $("#v-odds").innerHTML = `<div class="page">
    <div class="odds-grid">${lv}
    <div class="panel"><span class="label">How it pours</span>
      <table class="nums"><tbody>
        <tr><td>Cup</td><td><b>${CFG.cap} ml</b></td></tr>
        <tr><td>Each bottle, whole game</td><td><b>${CFG.bottle.toLocaleString()} ml</b> (${(CFG.bottle / CFG.cap).toFixed(0)} cups)</td></tr>
        <tr><td>Pour speed</td><td>${CFG.r0} → ${CFG.rmax} ml/s over ${CFG.ramp} s</td></tr>
        <tr><td>Still to come after letting go</td><td>up to ${Math.round(dribbleOf(CFG.rmax))} ml (${CFG.dribble} s)</td></tr>
        <tr><td>Time per round</td><td>${CFG.limit} s</td></tr>
      </tbody></table>
      <span class="muted small">The same for both sides, worked out ${Math.round(1 / CFG.dt)} times a second.</span></div></div>
  </div>`;
}
function renderSettings() {
  $("#v-settings").innerHTML = `<div class="page settings">
    <span class="label">Play</span>
    <div class="set-row"><span class="grow">Vibration <button class="q" data-pop="A short buzz on Pour!, a spill and a point, on phones that allow it. iPhones don't let web pages vibrate." aria-label="What is this?">?</button></span><label class="switch"><input type="checkbox" id="setBuzz" ${settings.buzz ? "checked" : ""}><span></span></label></div>
    <span class="label">Sound and motion</span><div id="fxset"></div>
    <span class="label">More</span>
    <div class="row wrap"><button class="btn small" data-act="rules">Rules</button><a class="btn small" href="../">All games</a></div>
    ${G && !G.m.over ? `<button class="btn danger" data-act="quit">Quit this game</button>` : ""}
    <span class="muted small">Build ${esc(BUILD)}</span>
  </div>`;
  if (FX && FX.renderSettings) FX.renderSettings($("#fxset"));
}

// ------------------------------------------------------------------ sheets, pop-ups
function openSheet(html) {
  closeSheet();
  const b = document.createElement("div"); b.className = "sheet-back"; b.innerHTML = `<div class="bsheet" role="dialog" aria-modal="true">${html}</div>`;
  b.addEventListener("click", (e) => { if (e.target === b) closeSheet(); });
  document.body.appendChild(b);
}
function closeSheet() { const b = $(".sheet-back"); if (b) b.remove(); }
let popEl = null;
function closePop() { if (popEl) { popEl.remove(); popEl = null; } }
function openPop(btn, text) {
  closePop();
  popEl = document.createElement("div"); popEl.className = "pop"; popEl.textContent = text; document.body.appendChild(popEl);
  const r = btn.getBoundingClientRect(), w = popEl.offsetWidth, hh = popEl.offsetHeight;
  popEl.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px";
  popEl.style.top = (r.bottom + hh + 12 > innerHeight ? Math.max(8, r.top - hh - 8) : r.bottom + 8) + "px";
}
function openRules() {
  openSheet(`<div class="row"><h3 class="grow">How to play</h3><button class="btn small" data-act="close">Close</button></div>
    <p>Each player has a bottle and a cup. Lay the phone flat between you: the left half is one player, the right half the other.</p>
    <ul><li>After 3-2-1, <b>hold your half</b> to pour. Let go to stop. One pour each per round.</li>
    <li><b>Both cups are covered while you pour.</b> Judge your pour by how far your bottle drops: each long mark on the bottle is one cupful (${CFG.cap} ml), each short one 100 ml.</li>
    <li>The longer you hold, the faster it pours, and a little more comes after you let go.</li>
    <li>When both have let go, the covers lift together. Most water in the cup wins the point. <b>Spill over and you score nothing.</b> Same amount: no point.</li>
    <li>The bottle holds only ${(CFG.bottle / CFG.cap).toFixed(0)} cups and has to last the whole game. What you pour is gone.</li>
    <li><b>First to ${CFG.win} points wins.</b> If both bottles run dry first, most points wins.</li></ul>
    <p class="small muted">On a laptop: hold A (left) and L (right). A round ends when both have let go, or after ${CFG.limit} seconds.</p>`);
}

// ------------------------------------------------------------------ tabs + events
function setTab(t) {
  tab = t; closePop();
  if (t !== "play") { setHeld(0, false); setHeld(1, false); }
  document.querySelectorAll("#tabs [data-tab]").forEach((b) => b.classList.toggle("on", b.dataset.tab === t));
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("on", v.id === "v-" + t));
  if (t === "play") renderPlay(); else if (t === "odds") renderOdds(); else renderSettings();
}
// pouring: pointer down / up on a half (several fingers at once are fine)
const fingers = [new Set(), new Set()];
document.addEventListener("pointerdown", (e) => {
  const pad = e.target.closest(".pad[data-side]"); if (!pad || !G) return;
  const i = +pad.dataset.side; if (isCpu(i)) return;
  e.preventDefault();
  try { pad.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  fingers[i].add(e.pointerId); setHeld(i, true);
});
const lift = (e) => { for (let i = 0; i < 2; i++) if (fingers[i].delete(e.pointerId) && fingers[i].size === 0) setHeld(i, false); };
document.addEventListener("pointerup", lift);
document.addEventListener("pointercancel", lift);
document.addEventListener("contextmenu", (e) => { if (e.target.closest(".pad")) e.preventDefault(); });
const KEY = { a: 0, l: 1 };
document.addEventListener("keydown", (e) => {
  if (e.target.closest && e.target.closest("input, textarea")) return;
  if (e.key === "Escape") { closePop(); closeSheet(); return; }
  if (!G || tab !== "play" || $(".sheet-back")) return;
  let i = KEY[e.key.toLowerCase()];
  if (e.key === " " && G.mode === "cpu") i = 0;
  if (i != null) { e.preventDefault(); if (!e.repeat) setHeld(i, true); return; }
  if (e.key === "Enter") { const b = $("[data-act=go]"); if (b) { e.preventDefault(); b.click(); } }
});
document.addEventListener("keyup", (e) => {
  let i = KEY[(e.key || "").toLowerCase()];
  if (e.key === " " && G && G.mode === "cpu") i = 0;
  if (i != null) setHeld(i, false);
});
document.addEventListener("visibilitychange", () => { if (document.hidden) { fingers.forEach((f) => f.clear()); setHeld(0, false); setHeld(1, false); } });
document.addEventListener("click", (e) => {
  const q = e.target.closest("[data-pop]");
  if (q) { e.stopPropagation(); if (popEl && popEl._for === q) { closePop(); return; } openPop(q, q.dataset.pop); popEl._for = q; return; }
  closePop();
  const tb = e.target.closest("#tabs [data-tab]"); if (tb) { setTab(tb.dataset.tab); return; }
  const md = e.target.closest("[data-mode]"); if (md) { settings.mode = md.dataset.mode; saveSettings(); renderSetup(); return; }
  const lv = e.target.closest("[data-level]"); if (lv) { settings.level = lv.dataset.level; saveSettings(); renderSetup(); return; }
  const b = e.target.closest("[data-act]"); if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "rules") openRules();
  else if (a === "close") closeSheet();
  else if (a === "play") { startGame(); }
  else if (a === "go") startRound();
  else if (a === "results") openResults();
  else if (a === "again") { closeSheet(); G = null; store.del("pour:game"); renderSetup(); }
  else if (a === "quit") quitGame();
});
document.addEventListener("input", (e) => { const n = e.target.closest("[data-name]"); if (n) { settings.names[+n.dataset.name] = n.value.slice(0, 12); saveSettings(); } });
document.addEventListener("change", (e) => { if (e.target.id === "setBuzz") { settings.buzz = e.target.checked; saveSettings(); if (settings.buzz) buzz(30); } });

// ------------------------------------------------------------------ boot
function boot() {
  if (FX) FX.init({ game: "bottle-pour", accent: "#f0b354" });
  const saved = store.get("pour:game", null);
  if (saved && saved.m && saved.m.v === 2 && Array.isArray(saved.m.bottles) && Array.isArray(saved.names)) G = saved;
  else store.del("pour:game");
  setTab("play");
  if (window.PWA) PWA.safeToReload = () => (!G || G.m.over) && !$(".sheet-back") && !(document.activeElement && document.activeElement.closest && document.activeElement.closest("input"));
  window.PourApp = { get G() { return G; }, get RUN() { return RUN; }, settings, setHeld };
}
boot();

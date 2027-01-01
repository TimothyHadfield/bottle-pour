# Bottle Pour: chat log

## 2026-12-16: first build (builder from the manager's brief)
- Started the site: handoff files and direction; repo + Pages.
- Built physics/rules (`js/pour.mjs`), computer (`js/bots.mjs`), page (`js/app.mjs`), arena, tests, mutation check; kits copied from `_fx` and `_pwa`.
- Arena found two computer bugs before shipping: Hard read the other side as "finished" on the tick it pressed, and Hard's water budget grew for the leader (snowball). Fixed; Hard now beats Easy 75%.
- Page bugs found by measuring: the round clock lost time when frames came slowly (rAF stamp earlier than the GO time; then a 0.25 s clamp). Build 3 runs the physics up to the moment of every press and let-go.
- Live builds 1, 2, 3 pushed; PWA check 18/18; phone-view at 393, landscape and 1440.

## 2026-12-16: build 4, hidden pours + bottle to scale (builder from the manager's brief)
- Tim: pours hidden until both are done, then revealed together; bottle a bigger limit than the cup and drawn in proportion to it.
- Cups covered during the round, "Done ✓" per side, reveal phase (covers lift, then ml + point). Bottle 1,500 -> 900 ml, drawn to the cup's scale with 100 ml ticks and a long mark per cupful; bottles drain live.
- Computers pour blind (own bottle + past reveals only). First try: Easy wasted water (Hard won 99.9%); Easy now paces by its bottle. Arena 4,000: Hard beats Easy 81.0%.
- New tests seen failing on build 3 first; 18 pass; mutation 17/17; pwa-check 18/18; WebKit screenshots at 393 portrait, landscape, 1440 mid-pour and at the reveal. Port 8765 was taken by another project's server (used 8793).

## 2026-12-16: polish pass (builder, minigames-polish brief)
- Played it headless; review in `docs/review-2026-12-16.md` (flat reveal, no sense of how close, no record to beat; a puddle could show under a cover).
- Build 5: fill-up reveal with counting ml, "by N ml" / "Photo finish!", best pour per phone, home line. Tests 19, mutation 21/21, pwa 18/18; no rule/physics change so the arena numbers stand.

## 2026-12-16: build 7, online mode (builder, minigames-inperson-remote brief)
- Tim: "for the mini games, could you make each one supported so that you can play in person well and easily, but also a remot option?" Bottle Pour was the only one-phone-only game.
- Added online play with the `_online` kit (Find players, 2-digit codes), wired like Poison Pick: `js/net.mjs` is the kit game. Each phone pours its own side; pours are sealed (SHA-256 lock first, open after both are locked), so even the host's browser never holds the other amount before its own is in. Reveal is the same fill-up on both phones.
- Home: "Together: one phone" / "Online: your own phones" (shared wording for all 8 mini games), one-line note each.
- Two-phone test on the real project passed a whole game (secrecy mid-pour checked, reload after locking in kept the pour, Play again). Tests 28, mutation 30/30, pwa 18/18.

## 2026-12-30: new-user fix, build 9 (builder, manager's brief)
- Asked: Back left the site while a panel or a game was open. Fixed; `js/back.mjs` and `tests/back-ui.mjs` are the same files in all 8 mini games.

## 2027-01-01: shared kits, build 16 (builder rollout-C)
- online e980ca45, fx 1.0.4; Back calls off a join in progress, no message after leaving one.
# Bottle Pour: progress

## START HERE
Built 2026-12-16 by one builder from the manager's brief (`Code Projects/manager-data/briefs/pour-game-brief-2026-12-16.md`). **Live, build 3** (Settings shows "Build 3"); code commit `f3c07ba`.

- Live: https://timothyhadfield.github.io/bottle-pour/ (repo TimothyHadfield/bottle-pour, Pages from main / root)
- Tim's intent: `direction.md`. First of a new "mini games" kind (social-media trend games made digital).
- Reference site for look, structure, kits: `Board and Card Games/Yacht_Dice`.

## What is built
- **2 players on one phone**: left half / right half, press and hold to pour, let go to stop (laptop: hold A and L). Several fingers at once work (pointer events per finger).
- **Physics** (`js/pour.mjs`, shared by page, tests, arena): cup 300 ml with no line; bottle 1,500 ml (5 cups) for the whole game; pour speed 50 -> 170 ml/s over 1.5 s of holding; after letting go the stream fades over 0.3 s (up to 26 ml more); 8 s per round; fixed 1/120 s steps, identical for both sides.
- **Rules**: one pour each per round. Spill = 0. More ml (whole ml shown) wins the point; same ml = no point; both spill = no point. First to 5. Both bottles dry = most points wins, equal = draw. One dry bottle: the game goes on (that side can't pour).
- **Round flow**: Start round -> 3-2-1 -> "Pour!" (holding through the countdown starts the pour at "Pour!") -> ends when both are done or at 8 s -> ml shown under each cup (only after the round), "+1", Next round. Results sheet at the end (score + every round).
- **Vs computer**: Easy and Hard (`js/bots.mjs`). Fair: it gets only what a player sees (how full each cup looks, whether a stream runs, how full the bottles look, points, clock), with its own reading error and reaction delay. Hard waits for you to start, follows your cup, and keeps water for later rounds.
- Odds tab (measured numbers + the physics), Settings (vibration switch, sound and motion kit, rules, all games, quit, build stamp), PWA kit (offline, update pill, auto-update when no game is running), `_fx` sounds (custom "pour" sound, splash, coins, win/lose), vibration where the phone supports it.

## Numbers (2026-12-16, `node tests/arena.mjs 4000 --write`, 4,000 games per pairing, sides swapped every game)
| Pairing | Result | Draws | Rounds avg (10-90%) | Both bottles dry |
|---|---|---|---|---|
| Hard vs Easy | Hard wins 75.0% | 0.0% | 7.7 (6-9) | 0.0% |
| Hard vs Hard | 36.4% / 36.0% | 27.7% | 7.8 (7-8) | 71.3% |
| Easy vs Easy | 45.6% / 43.6% | 10.7% | 6.5 (6-7) | 67.6% |
Spills per pour: Easy 10.8%, Hard 0.0%. Bottle sizes tried (1,000 games each): 1,350 ml and 1,800 ml; 1,800 cut "dry" endings to about 35% but games ran 7-9 rounds. Kept 1,500 (brief: 4-5 cups).

## Checks run (all 2026-12-16)
- `npm test`: 16 pass. `node tools/mutation-check.mjs`: 17 of 17 rule breaks caught (spill, exact-full, tie to the ml, both spill, empty bottle, first to 5, dry-bottle end and draw, one dry bottle, dribble, ramp, time limit, bottle carried over). Two breaks were missed at first; tests added for them and seen to catch them.
- `node tools/pwa-check.mjs` (WebKit 393): 18/18, builds 2 and 3.
- phone-view (WebKit iPhone 15 393x659, iPhone 15 landscape, 1440x900), local: setup, ready, mid-pour, result with a spill, full game vs Hard, Odds, Settings. No console errors, no sideways overflow, no page scroll on the game screen.
- Real input path: synthetic touch pointer events on both halves (two fingers), pointer cancel, and A/L keys: right sides pour and stop.
- Timing: measured hold 1.40 s -> 172 ml and 1.56 s -> 200-202 ml in the page, model says 172.5 and ~200 (build 3). Build 1-2 lost time when frames were slow (fixed in build 3).
- Live build 2: a whole 2-player game played by script, no errors; live build 3 checked after push (see chat.md).

## NOT verified
- A real iPhone: multi-touch with two real thumbs, long-press callouts, the feel of the pour speed and dribble, sound. iPhones don't let web pages vibrate (navigator.vibrate is missing in Safari), so vibration is Android only.
- Real people's game length (the 6-9 rounds figure is computer against computer).
- Home-screen install.

## Decisions waiting for Tim (defaults are in place)
1. Name "Bottle Pour" (repo `bottle-pour`).
2. One pour per round (you can't press again after letting go).
3. Amounts are hidden while pouring and shown after the round (the bottle's ml label also updates only between rounds).
4. Cup 300 ml, bottle 1,500 ml (5 cups), 8 s rounds, pour speed and dribble as above.
5. A spill against an empty cup (someone who didn't pour) is 0 against 0: no point.
6. Level names Easy / Hard; the computer always sits on the right.
7. Tabs Play / Odds / Settings like Yacht; player colours amber (left) and blue (right); icon (bottle pouring into a cup).

## Cut
- `_profile` game log (optional in the brief), online friend rooms.

## Standing instructions
- Kit files are unchanged copies (list in CLAUDE.md).
- A physics or rule constant change means `node tests/arena.mjs 4000 --write` again.
- Bump `data-version` and the `?v=` tags in `index.html` on every deploy that changes files.

## Traps
- The parent folder is not a repo: run git only inside `Bottle_Pour` (or its worktree).
- The game screen's pads are built once per game and only updated after that (`updatePad`): rebuilding them mid-round would cut off a finger that is down.
- `advance()` must run before every press/let-go (setHeld) so timing doesn't depend on the frame rate.
- `PWA.safeToReload` is true only with no game or a finished game (the kit's check expects mid-game = not safe).
- Headless WebKit on this laptop sometimes draws at about 5 frames a second; timing tests must compare held time against poured ml, not assume 60 fps.

## Rejected
- (none yet)

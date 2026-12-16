# Bottle Pour: progress

## START HERE
Built 2026-12-16 by one builder from the manager's brief (`Code Projects/manager-data/briefs/pour-game-brief-2026-12-16.md`). **Build 5** (Settings shows "Build 5"): polish pass (brief `manager-data/briefs/minigames-polish-brief-2026-12-16.md`, review `docs/review-2026-12-16.md`) on top of build 4 (hidden cups + 900 ml bottle).

## Build 6 (2026-12-16): computer's pour 100% blind
Tim (verbatim): "with the bottle pour game, we shouldn't even be able to see how much water the computer puts in. it should be a 100% blind reveal by the end."
- Vs computer, until the covers lift: the computer's bottle stays at the round's start level, never tips, no stream, no pour sound, no "Done ✓" (`shownSide(..., hidden)` in pour.mjs; `isCpu(i) && !open` in app.mjs).
- Once every person is done, the computer's pour is played out at once (`advance` → `stepOnce` loop): it pours blind, so same result, and you can't tell it's still pouring. Round ends ~0.1–0.5 s after your dribble.
- 2 players on one phone unchanged (each player must see their own bottle drain; can't hide one side from one person). Flag for Tim.
- Checked: `npm test` 20/20 (new hidden-side test failed on build-5 pour.mjs); headless WebKit 393 + 1440, 2 rounds vs Hard each: computer bottle level/tilt/stream/"Done" constant mid-round, round ends < 0.5 s after let-go, new level shown after reveal, no page errors (26/26, script in session scratchpad `pour-blind.mjs`). No rule/physics change, arena not rerun.

## Build 5 (2026-12-16, polish pass; no rule or physics change, arena not rerun)
- **Fill-up reveal**: covers lift at 0.45 s, then both cups fill at the same speed for 0.9 s with the ml counting up (`fillShown`); the smaller stops first; a spill overflows and splashes as it passes the brim. Result at 1.5 s (`SHOW_AT`). Nothing of a cup (also no puddle) is drawn while covered.
- **How close** in the top line: "Point to Ana · by 23 ml", "Photo finish! Ana by 3 ml" (≤ 5 ml), "Dead level: no point", "Point to Ana · spill" (`marginOf` in pour.mjs).
- **Best pour** per phone, people only (`pour:best`, `isBest`): "Best pour!" over the ml on a new record; "Best pour: N ml of 300" on the home screen.
- Home line under the title.

Tim's words for build 4 (verbatim, 2026-12-16): "for the bottle pour, I meant that each pour is hidden until both users are done with their pour and then they are both revealed and the point is given." and "also for the bottle pour, the bottle should be a bigger limiting factor than the cup. And the volume in the bottle should be proportional to the volume in the cup so that you have a good idea how much you can fill. using your bottle."

- Live: https://timothyhadfield.github.io/bottle-pour/ (repo TimothyHadfield/bottle-pour, Pages from main / root)
- Tim's intent: `direction.md`. First of a new "mini games" kind (social-media trend games made digital).
- Reference site for look, structure, kits: `Board and Card Games/Yacht_Dice`.

## What is built
- **2 players on one phone**: left half / right half, press and hold to pour, let go to stop (laptop: hold A and L). Several fingers at once work (pointer events per finger).
- **Build 4, hidden pours**: from 3-2-1 until both have let go (or 8 s), each cup wears an opaque cover with a "?" (`.sleeve-g`, class `covered` on the pad). No cup level, ml or spill is drawn (`shownSide(r, m, i, revealed)` in `pour.mjs` is what the screen may show; `drawScenes` uses it). Each side shows "Done ✓" once it lets go. Then phase `reveal`: "Both done! / Time! Lifting the cups", covers lift together at 0.45 s (splash sound for a spill), ml + point at 1.15 s, then as before.
- **Build 4, bottle to scale**: cup and bottle drawn with the same area per ml (`SC`); bottle body is a plain 60-wide tube, tick every 100 ml, long mark every cupful (300 ml). Bottles drain live in sight (that's how you judge the pour). The "Bottle N ml" label still updates only between rounds. Bottle stands upright at rest, tips 140° over the cup while pouring; turning point computed (`PIV`), viewBox computed (`VIEW`). 900 ml keeps the marks right whether upright or tipped (bottle a multiple of the cup).
- **Physics** (`js/pour.mjs`, shared by page, tests, arena): cup 300 ml with no line; bottle 900 ml (3 cups) for the whole game (was 1,500 until build 3); pour speed 50 -> 170 ml/s over 1.5 s of holding; after letting go the stream fades over 0.3 s (up to 26 ml more); 8 s per round; fixed 1/120 s steps, identical for both sides.
- **Rules**: one pour each per round. Spill = 0. More ml (whole ml shown) wins the point; same ml = no point; both spill = no point. First to 5. Both bottles dry = most points wins, equal = draw. One dry bottle: the game goes on (that side can't pour).
- **Round flow**: Start round -> 3-2-1 (covers drop on) -> "Pour!" (holding through the countdown starts the pour at "Pour!") -> ends when both are done or at 8 s -> reveal (covers lift) -> ml under each cup, "+1", Next round. Results sheet at the end (score + every round). Save format `m.v` = 2 (build-3 saved games with 1,500 ml bottles are dropped).
- **Vs computer**: Easy and Hard (`js/bots.mjs`), both pour blind. `seen()` gives only: clock, its own hold time, its own bottle draining live, both bottles as at the round's start, points, past rounds' revealed ml/spills. Never a cup mid-round, never the other side's live bottle. Easy: a rough share of its water for the rounds it still needs (x0.5-1.7), reads its bottle with 8% error, half-allows for the after-pour. Hard: plans from your past revealed pours + both bottles, reads its bottle with 2.5% error; saves water (pours 0.1 cup) when your likely pour is too dear to beat.
- Odds tab (measured numbers + the physics), Settings (vibration switch, sound and motion kit, rules, all games, quit, build stamp), PWA kit (offline, update pill, auto-update when no game is running), `_fx` sounds (custom "pour" sound, splash, coins, win/lose), vibration where the phone supports it.

## Numbers (build 4, 2026-12-16, `node tests/arena.mjs 4000 --write`, 4,000 games per pairing, sides swapped every game, blind computers, bottle 900)
| Pairing | Result | Draws | Rounds avg (10-90%) | Both bottles dry |
|---|---|---|---|---|
| Hard vs Easy | Hard wins 81.0% (Easy 18.6%) | 0.4% | 7.5 (5-9) | 0.4% |
| Hard vs Hard | 49.6% / 50.4% | 0.0% | 5.2 (5-6) | 0.0% |
| Easy vs Easy | 40.2% / 40.1% | 19.7% | 7.5 (5-9) | 26.9% |
Spills per pour: Easy 2.6%, Hard 0.0%. Also tried 800 ml (1,000 games): about the same (Easy vs Easy dry 35.9%, Hard vs Easy 79.3%); kept 900 so the cup marks line up. Build 3 (1,500 ml, sighted computers): Hard beat Easy 75.0%, Hard vs Hard 71% dry. First blind try kept Easy's old fixed aim (0.45-0.92 cup): it ran dry in ~4 rounds and Hard won 99.9%, so Easy now paces by its bottle.

## Checks run (all 2026-12-16)
- Build 5: `npm test` 19 pass (new: margin + best pour, seen failing on the build-4 pour.mjs). Mutation check 21/21 (4 new). `pwa-check` 18/18. Headless play at 393 and 1440 (2-player rounds with a spill, a whole game vs Hard): fill-up mid-way, result with "Best pour!", home with the best, no console errors, no sideways overflow.
- Build 4: `npm test` 18 pass. The 2 new tests (screen shows no cup mid-round; computer's `seen()` unchanged when both cups or the other bottle change) were run on the build-3 code first: both failed, the other 16 passed. Mutation check 17/17. `pwa-check` 18/18 (build 4). Headless WebKit script (iPhone 15 393 portrait, iPhone 15 landscape, 1440x900): mid-pour no cup water drawn on either side, covers on (opacity 1), bottles draining, "Done ✓" on the side that let go (2-player); reveal then ml + point; no console errors, no sideways overflow, no page scroll. Odds and Rules looked at at 393.
- Build 3: `npm test`: 16 pass. `node tools/mutation-check.mjs`: 17 of 17 rule breaks caught (spill, exact-full, tie to the ml, both spill, empty bottle, first to 5, dry-bottle end and draw, one dry bottle, dribble, ramp, time limit, bottle carried over). Two breaks were missed at first; tests added for them and seen to catch them.
- `node tools/pwa-check.mjs` (WebKit 393): 18/18, builds 2 and 3.
- phone-view (WebKit iPhone 15 393x659, iPhone 15 landscape, 1440x900), local: setup, ready, mid-pour, result with a spill, full game vs Hard, Odds, Settings. No console errors, no sideways overflow, no page scroll on the game screen.
- Real input path: synthetic touch pointer events on both halves (two fingers), pointer cancel, and A/L keys: right sides pour and stop.
- Timing: measured hold 1.40 s -> 172 ml and 1.56 s -> 200-202 ml in the page, model says 172.5 and ~200 (build 3). Build 1-2 lost time when frames were slow (fixed in build 3).
- Live build 2: a whole 2-player game played by script, no errors; live build 3 checked after push (see chat.md).

## NOT verified
- A real iPhone: multi-touch with two real thumbs, long-press callouts, the feel of the pour speed and dribble, sound. iPhones don't let web pages vibrate (navigator.vibrate is missing in Safari), so vibration is Android only.
- Real people's game length (the 6-9 rounds figure is computer against computer).
- Home-screen install.
- Build 4: whether people can actually judge their pour from the bottle marks (feel), and whether 900 ml gives good games between people (numbers are computer vs computer). The landscape scene is small (about 125 px tall on an iPhone 15 on its side).

## Decisions waiting for Tim (defaults are in place)
1. Name "Bottle Pour" (repo `bottle-pour`).
2. One pour per round (you can't press again after letting go).
3. Cups covered while pouring (dark cover with a "?" and a coloured band), lifted together at the reveal; bottles drain in sight; the "Bottle N ml" label updates only between rounds.
4. Cup 300 ml, bottle 900 ml (3 cups), 8 s rounds, pour speed and dribble as above. Bottle marks: tick every 100 ml, long mark every cupful.
8. The computer doesn't watch your bottle drain or your stream mid-round (brief: it knows only its own bottle and past reveals). Letting it watch would make Hard stronger.
9. Reveal timing: covers lift 0.45 s after both are done, result at 1.15 s.
5. A spill against an empty cup (someone who didn't pour) is 0 against 0: no point.
6. Level names Easy / Hard; the computer always sits on the right.
7. Tabs Play / Odds / Settings like Yacht; player colours amber (left) and blue (right); icon (bottle pouring into a cup).
10. (build 5) Fill-up reveal 0.9 s (result now at 1.5 s instead of 1.15 s); "Photo finish" at 5 ml or less; best pour counts people only, per phone; home line wording.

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

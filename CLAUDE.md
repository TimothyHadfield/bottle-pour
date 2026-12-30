# Bottle Pour (two-player pour-the-most mini game)

Live: https://timothyhadfield.github.io/bottle-pour/ (repo TimothyHadfield/bottle-pour, Pages from main / root).
Read progress.md first. Tim's global rules and Code Projects/CLAUDE.md apply. Tim's intent: direction.md.

- Plain static site, no build step. `npm test` runs the rules and physics tests (node --test, seconds). `node tools/mutation-check.mjs` confirms the tests can fail. `node tests/arena.mjs [games]` measures the computer levels and writes `js/strength-data.mjs` (never edit that by hand).
- `js/pour.mjs` physics + round + match rules (pure, shared by node and the page). `js/bots.mjs` the computers. `js/app.mjs` the page.
- Shared kit copies are UNCHANGED copies: js/online.js, js/fx.js, js/pwa.js, sw.js, tools/make-icons.mjs, tools/pwa-check.mjs. Don't edit them here; update from the kit. online.js is loaded as `online.js?v=<stamp>` (`node _online/tools/stamp.mjs`).
- Online: shared kit `_online`, Firestore `th-board-games`, gameId `bottle-pour`; `js/net.mjs` is the kit-shaped game (sealed pours: lock = SHA-256, then open). `node tests/two-browsers.mjs <url>` = two phones on the real project (throwaway room). Never write to live Firestore from unit tests.
- A physics or rule constant change (cup, bottle, flow, dribble, time limit) means re-running the arena.
- `js/back.mjs` = the phone's Back button, `tests/back-ui.mjs` its check (`node tests/back-ui.mjs`): the same two files in all 8 mini games, so change them everywhere together.
- Bump `data-version` on the pwa.js script tag in index.html (and the ?v= on css/js) on every deploy that changes files.

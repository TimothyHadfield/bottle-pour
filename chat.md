# Bottle Pour: chat log

## 2026-12-16: first build (builder from the manager's brief)
- Started the site: handoff files and direction; repo + Pages.
- Built physics/rules (`js/pour.mjs`), computer (`js/bots.mjs`), page (`js/app.mjs`), arena, tests, mutation check; kits copied from `_fx` and `_pwa`.
- Arena found two computer bugs before shipping: Hard read the other side as "finished" on the tick it pressed, and Hard's water budget grew for the leader (snowball). Fixed; Hard now beats Easy 75%.
- Page bugs found by measuring: the round clock lost time when frames came slowly (rAF stamp earlier than the GO time; then a 0.25 s clamp). Build 3 runs the physics up to the moment of every press and let-go.
- Live builds 1, 2, 3 pushed; PWA check 18/18; phone-view at 393, landscape and 1440.

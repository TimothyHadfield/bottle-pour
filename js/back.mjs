// The phone's Back button closes what is open, one thing at a time, and asks before leaving a running game,
// instead of leaving the site. The same file in all eight mini games.
//
// layers: [isOpen(), close()] pairs, the top one first. close() may also ask first (an askHTML sheet).
// Each open layer gets one browser history entry. They are added right after a tap, because Chrome's Back skips
// entries a page added without one. Closing something with its own button leaves an entry behind: Back steps over it.
export function backButton(layers) {
  const open = () => layers.filter(([isOpen]) => isOpen());
  let depth = (history.state && history.state.depth) || 0;   // a reload keeps the entries
  const sync = () => { while (open().length > depth) history.pushState({ depth: ++depth }, ""); };
  addEventListener("click", () => setTimeout(sync, 0), true);
  addEventListener("keydown", (e) => { if (e.key === "Enter") setTimeout(sync, 0); }, true);
  addEventListener("popstate", (e) => {
    const from = depth; depth = (e.state && e.state.depth) || 0;
    if (depth >= from) return;                                // Forward
    if (open().length <= depth) { history.back(); return; }   // nothing open for this entry any more
    for (let k = from - depth, o; k > 0 && (o = open()).length > depth; k--) o[0][1]();
  });
}

// The layers every mini game has. app: { Profile, closeSheet, tab(), setTab() }
export const panels = (app) => {
  const $ = (s) => document.querySelector(s);
  return [
    [() => $(".pf-ask"), () => $('.pf-ask [data-a="0"]').click()],          // "Quit this challenge game?": keep playing
    [() => $(".pf-ov:not(.pf-ask)"), () => app.Profile.closePanel()],       // My stats
    [() => $("#online-find"), () => $("#online-find").click()],             // Find players (a tap beside it closes it)
    [() => $(".sheet-back"), app.closeSheet],                               // rules and questions
    [() => app.tab() !== "play", () => app.setTab("play")],                 // Settings, Odds
  ];
};

// A question for openSheet(): keep playing, or do `act` (a data-act name).
export const askHTML = (title, yes, act) => `<h3>${title}</h3>
    <div class="row"><button class="btn grow" data-act="close">Keep playing</button><button class="btn danger grow" data-act="${act}">${yes}</button></div>`;

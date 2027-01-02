// The guide: how to play, in five short chapters shown as tabs.
// It is read two ways from the same pages:
//  - the tour (Menu > Help & feedback > Tutorial wizard, and a new player's first visit to the planning screen) floats over the planning
//    screen and rings the real button for pages about something already on screen;
//  - the book (new lords read Basics before choosing a hero, from the Muster Hall) is a normal sheet.
// Pages about screens a new player can't see yet (an invitation, a betrayal, the morning report) show a screenshot instead,
// with numbered gold boxes baked in; the numbered lines under it say what each box is. The screenshots live in guide/ and are
// made by tools/guide-shots.mjs: run it again whenever one of those screens changes.
// Exact numbers (prices, pay, limits) belong in the page "i" notes (js/ui/help.js), not here: the guide teaches the ideas.
//
// A page: { sel, act, ring, t, p, hl, shot, keys, mode }. sel: what to ring on the planning screen in the tour. act: in the tour, the action that
// opens the screen the page is about (it opens behind the card, which moves to the bottom), and ring: what to ring on it. hl: [[title, text], ...]
// highlighted core rules shown in a gold callout box. shot: a file in guide/.
// keys: one line per numbered box in the shot. mode: "tour" or "book" to show the page in only one of them.
const GUIDE = [
  { id: "basics", name: "Basics", pages: [
    { t: "Welcome, m'lord", p: "I am Aldric, your steward. A war lasts seven battles. You choose how to fight before each one. Once the armies march, they fight automatically." },
    { t: "How to win", p: "Every battle is a fight to knock out rival castles. Last lord standing wins the day, and most points after seven battles wins the war.",
      hl: [
        ["Destroy enemy castles", "When a castle falls, that lord is knocked out (their remaining army keeps fighting without a base)."],
        ["Top 3 castles standing", "Only the top 3 castles standing score placement points (3, 2, 1 on Days 1–6; 5, 3, 2 on the Day 7 Finale). Everyone can also score by razing castles, claiming the Hill, contracts, or betrayals."],
        ["5-minute Sudden Death", "If more than one side still stands at 5:00, castles, towers, and armies from destroyed castles sit out while remaining armies fight in the centre ring (capped at 2 minutes, no hero respawns)."],
      ] },
    { t: "Playing with friends", p: "Open Your wars to preview an invitation or start a group. Join, enter both names and choose a hero to register. Other players see both names. Your hero stays secret until registration closes." },
    { t: "Finding your war", p: "Use the first menu button to return to your war. Find invitations and seats in the Muster Hall or Current war. Open Patch notes from the main menu to see what’s changed. For a separate game against bots, choose Help & feedback → Practice against bots." },
    { t: "Each day", p: "Follow Today to place your army, spend skill points, choose a contract and confirm targets. Fallen soldiers return at full health each day. Heroes can respawn twice per battle." },
    { mode: "book", t: "Your screen", p: "Everything you need is on one screen.", shot: "plan",
      keys: ["Top bar: day, gold, army, ritual, Rank, Log, and Menu", "Map: your castle, Defend (blue) and Attack (red) zones, and rivals", "Unit strip: stats and actions for whatever you tap", "Today checklist and menus: Base, Army, Hero, Orders, Allies", "Seal your orders when ready"] },
    { mode: "tour", sel: ".topchips", t: "The top bar", p: "Tap your army count to place reserves or recruit. Rank shows standings and Log opens the last report. Look for the i button on a page for its rules." },
    { mode: "tour", sel: "#map", t: "The map", p: "Drag to pan, pinch to zoom, and tap Home to return. Blue Defend tiles round your castle protect home; red Attack tiles march on your targets." },
    { mode: "tour", sel: ".pdock", t: "The unit strip", p: "Tap any soldier, hero, castle, defence, or rival to see its stats and quick actions here." },
    { sel: '.sealbar[data-v="seal"]', t: "Seal your orders", p: "Try Rehearse on the map. Open Seal Orders to check your plan. Tap a row’s button to make changes and use Back to return. Press the seal and wait for confirmation. Saving a new draft pauses auto-advance. Your previous seal stands at the deadline until you seal again." },
    { t: "When does battle start?", p: "The host can turn on auto-advance during registration. The last human seal then starts the battle. Against bots alone, that’s yours. By default there’s no wait between battles, though the host can optionally set a minimum wait in war settings. If anyone is still planning, battle starts at the scheduled deadline." },
  ] },
  { id: "army", name: "Army", pages: [
    { sel: '#cmdbar [data-act="opencastle"][data-v="keep"]', act: ["opencastle", "keep"], ring: "#sheet .tabs", t: "Base", p: "Upgrade your castle for more health, daily gold, and stronger units. Forge upgrades in Armoury and build walls, traps and towers under Defences. Follow the castle’s wave link to Army → Deploy." },
    { sel: '#cmdbar [data-act="opencastle"][data-v="recruit"]', act: ["opencastle", "recruit"], ring: "#sheet .tabs", t: "Army", p: "Recruit soldiers, unlock Tier 1 and Tier 2 unit-type perks in Upgrades, and manage your field deployment and reinforcement waves in Deploy." },
    { sel: '.topchips [data-act="opencastle"]', act: ["opencastle", "deployment"], ring: "#sheet .dp-field", t: "Placing soldiers", p: "Field holds 6 places and Reserve holds 6 separate bench slots. Reserve soldiers sit out. Tap a soldier and then a destination, or hold and drag. Choose an occupied place to review a swap." },
    { t: "Attack vs Defend zones", p: "Blue Defend tiles round your castle stay home to protect it. Red Attack tiles march out on your targets. In Deploy, you can also promote one field soldier to Captain for +30% stats and an item slot, or move soldiers to the Attack zone." },
    { t: "Reinforcement waves", p: "Waves unlock free as you upgrade your castle (Castle, Fortress, Citadel). Each sends a free Footman, even when empty. Open a wave in Deploy to set Send when. Rush lets it leave early if your castle is hurt. Any wave can go first. They defend home before joining the Attack." },
  ] },
  { id: "hero", name: "Hero", pages: [
    { sel: '#cmdbar [data-act="openhero"]', act: ["openhero", "abilities"], ring: "#sheet .tabs", t: "Your hero", p: "Gains 3–4 levels per battle (1 skill point each). Spend 1 point in your base skill to unlock all three trees; ultimates open at level 12. Skills cast automatically." },
    { sel: "#shopbtn", act: ["shop"], ring: "#sheet .shopg", t: "The shop", p: "Tap Shop on the map edge to buy up to 6 hero items (tap an item to inspect its refund or sale price). Watch for free item Gifts on Days 2 and 5." },
    { sel: "#campbtn", act: ["opencamp"], ring: "#sheet .fb-tabs", t: "The Tavern", p: "Tap Tavern below Shop to wager gold in 25g steps on the Day Winner or First Knocked Out (revealed publicly before battle and paid out at the end), and hire mercenaries from Day 4." },
  ] },
  { id: "battle", name: "Battle", pages: [
    { sel: '#cmdbar [data-act="openorders"][data-v="ord"]', act: ["openorders", "ord"], ring: "#sheet .tabs", t: "Orders", p: "Choose an Attack plan and confirm your targets in Strategy. Set temper and priorities in Combat. Take a daily challenge in Contracts. Review your automatic ultimate and pick a weekly blessing in Rituals." },
    { t: "The battleground", p: "Target The Hill in Orders → Strategy to fight for the centre.", shot: "hill", keys: ["Accumulate 30s uncontested to claim +3 pts (+5 on Day 7); heroes on the hill also earn +25% gold and XP"] },
    { t: "Scoring", p: "Most points after seven battles wins the war. Every battle rewards active sieges, hill control, and survival:",
      hl: [
        ["Last 3 castles standing", "3, 2, and 1 pts on Days 1–6 (4th+ score 0). Day 7 Finale pays 5, 3, and 2."],
        ["King of the Hill", "+3 pts (+5 on Day 7) for 30s cumulative uncontested capture (fallback: highest ≥10s)."],
        ["Castles razed & Kingslayer", "+1 pt per enemy castle destroyed (max 2), plus +2 Kingslayer every day for destroying the 1st-place leader's castle."],
        ["Contracts & Betrayals", "Contracts pay +1 / +1 / +2 pts (+60g / +120g / +160g; +1 pt on Day of Glory). Knocking out a betrayed ally pays +1 plus 1 per prior day allied (max 4)."],
      ] },
    { t: "The live battle", p: "Watch live or from the beginning. Drag to pan, pinch to zoom or tap the house to follow your hero. Pause, rewind or speed up to catch up. Go live takes you to the current moment. You can finish watching even after results unlock." },
    { t: "The morning report", p: "If you miss a battle, watch before seeing the scores. Tap your ultimate in the report to see the cast. Open a rival’s build to see theirs.", shot: "report",
      keys: ["Watch the battle unspoiled, play highlights, or skip to the scoreboard", "Watch your ultimate at its cast time", "Tavern payouts", "Every lord's results — tap one for details"] },
    { t: "Watching the battle", p: "Daily highlights always include your ultimate if you cast it. Tap a hero in a replay to check their ultimate.", shot: "replay",
      keys: ["Camera follows your hero; tap any fighter or castle to inspect", "Play, pause, speed, or open stats and report", "Ultimate status and cast time"] },
  ] },
  { id: "rivals", name: "Allies", pages: [
    { t: "Contracts and twists", p: "Take one daily contract for bonus points and gold. Open the Daily Noticeboard on the map for the twist, alliance news and shortcuts.", shot: "contracts",
      keys: ["Three daily contracts: easy, hard, and rival", "Today's twist"] },
    { sel: '#cmdbar [data-act="openorders"][data-v="alli"]', act: ["openorders", "alli"], ring: "#sheet .sec", t: "Allies", p: "No one starts allied. Up to 3 lords can ally if everyone agrees; winning allies share top places (on Day 7, the last alliance breaks so one lord wins)." },
    { t: "Sending an invitation", p: "Open Allies and tap Invite next to a lord or Request to join a 2-lord alliance. Approvals and declines happen live before tonight's battle.", shot: "invite",
      keys: ["Approvals happen live during planning", "Withdraw before approval if you change your mind", "Newly formed alliances appear under Starting tonight"] },
    { t: "Leaving and betrayal", p: "Leave now to find new allies before battle. Your former allies are notified. In a trio you can privately invite the other ally to stay with you when you betray one lord.", shot: "betray",
      keys: ["Leave immediately, even with sealed orders", "Choose a base or hero betrayal against a returning ally"] },
    { t: "The lone wolf", p: "If only one lord stands outside all alliances, they gain a battle boost.", shot: "wolf",
      keys: ["Every active alliance", "Lords standing alone", "Lone Wolf bonus: +10% damage and health per allied lord (capped at +30%)"] },
    { t: "The Tavern", p: "Open Tavern below Shop to place wagers every day and hire mercenaries from Day 4 onward.", shot: "camp",
      keys: ["Betting: wager in 25g steps on Day Winner or First Knocked Out", "Public Tavern Book before battle and animated payouts at the end", "Mercenaries: ascending proxy auctions from Day 4 (set your max bid; hired bands march out 10 seconds in)"] },
  ] },
];
const GUIDE_MODES_PAGE = {
  t: "War modes & maps",
  p: "Hosts can pick different war modes and battlefield maps during registration.",
  hl: [
    ["Ranked Climb", "Castles move daily by standings rank (defences return to reserve for free redeployment) and razing higher-ranked keeps pays escalating Climb bonuses (+2, +4, +6…)."],
    ["Fixed-team modes", "Teams of 2, Teams of 3, Two Sides (3 lanes), and Rich vs Poor lock teams all week including Day 7 with no betrayal."],
    ["Battlefield maps", "Timberwall, Three Trails (no Hill), Linear Ladder (no Hill), Two Sides (3 lanes + Hill), and Figure-8 (Dual Hills)."],
  ],
};
const guidePages = mode => {
  const showModes = typeof anyEventFeatureActive === "function" && (anyEventFeatureActive("allowWarModes") || anyEventFeatureActive("allowCustomMaps"));
  return GUIDE.flatMap(c => {
    const base = c.pages.filter(p => !p.mode || p.mode === mode).map(p => Object.assign({ ch: c.id }, p));
    if (showModes && c.id === "battle") base.push(Object.assign({ ch: c.id }, GUIDE_MODES_PAGE));
    return base;
  });
};
const guideRead = () => { try { return JSON.parse(localStorage.getItem("ds.guide.read")) || []; } catch (e) { return []; } };
function guideMarkRead(ch) { const r = guideRead(); if (r.includes(ch)) return; r.push(ch); try { localStorage.setItem("ds.guide.read", JSON.stringify(r)); } catch (e) {} }
const guideFind = sel => guidePages("tour").findIndex(p => p.sel === sel);
// the chapter tabs: data-act for the book (a sheet action), data-gch for the tour (wired by hand)
function guideTabsHTML(cur, book) {
  const read = guideRead();
  return `<div class="gtabs" role="tablist">${GUIDE.map(c => `<button role="tab" aria-selected="${c.id === cur}" class="${c.id === cur ? "on" : ""}${read.includes(c.id) ? " read" : ""}" ${book ? `data-act="gch" data-v="${c.id}"` : `data-gch="${c.id}"`}>${read.includes(c.id) ? "✓ " : ""}${c.name}</button>`).join("")}</div>`;
}
function guideShotHTML(pg) {
  if (!pg.shot) return "";
  return `<figure class="gshot"><img src="guide/${pg.shot}.webp" alt="${esc(pg.t)}: ${esc((pg.keys || []).join(". "))}" loading="lazy">
    ${pg.keys && pg.keys.length ? `<ol class="gkeys">${pg.keys.map(k => `<li>${esc(k)}</li>`).join("")}</ol>` : ""}</figure>`;
}
function guideCalloutHTML(pg) {
  if (!pg.hl || !pg.hl.length) return "";
  return `<div class="gcall" role="note">${pg.hl.map(([hd, tx]) => `<div class="gcall-item"><b>${esc(hd)}</b><span>${esc(tx)}</span></div>`).join("")}</div>`;
}
// where a page sits in its chapter, and the label for the Next button
function guidePos(list, i) {
  const pg = list[i], inCh = list.filter(p => p.ch === pg.ch), k = inCh.indexOf(pg), nxt = list[i + 1];
  const ch = GUIDE.find(c => c.id === pg.ch), nch = nxt && nxt.ch !== pg.ch ? GUIDE.find(c => c.id === nxt.ch) : null;
  return { pg, k, n: inCh.length, ch, next: !nxt ? null : nch ? `Next: ${nch.name} →` : "Next →" };
}

// ----- the tour: a floating card over the planning screen -----
function startWizard(force, at) {
  try { if (!force && localStorage.getItem("ds.wizard")) return; localStorage.setItem("ds.wizard", "1"); } catch (e) {}
  const list = guidePages("tour");
  let i = Math.max(0, Math.min(list.length - 1, at || 0)); const old = document.getElementById("wiz"); if (old) old.remove(); document.getElementById("wizring")?.remove();
  const el = document.createElement("div"); el.id = "wiz"; document.body.appendChild(el);
  const ring = document.createElement("div"); ring.id = "wizring"; document.body.appendChild(ring);
  // the highlight is a floating ring that follows the target, so it survives the game redrawing its buttons
  const place = () => { const sel = list[i].act ? list[i].ring : list[i].sel, tg = sel && document.querySelector(sel), r = tg && tg.getBoundingClientRect();
    if (!r || !r.width) { ring.style.display = "none"; return; }
    Object.assign(ring.style, { display: "block", left: r.left - 4 + "px", top: r.top - 4 + "px", width: r.width + 8 + "px", height: r.height + 8 + "px" }); };
  const timer = setInterval(() => { if (!document.getElementById("wiz")) { clearInterval(timer); ring.remove(); } else place(); }, 250);
  const paint = () => { const { pg, k, n, ch, next } = guidePos(list, i);
    if (k === n - 1) guideMarkRead(ch.id);
    const dots = Array.from({ length: n }, (_, j) => `<i class="${j === k ? "on" : j < k ? "done" : ""}"></i>`).join("");
    el.innerHTML = `<div class="wiz-card${pg.shot ? " wide" : ""}${pg.hl ? " key" : ""}">${guideTabsHTML(ch.id, false)}<div class="wiz-main"><div class="wiz-face"><img alt="" src="${spriteURL("c-mage")}"></div><div class="wiz-msg"><h3>${esc(pg.t)}</h3><p>${esc(pg.p)}</p></div></div>${guideCalloutHTML(pg)}${guideShotHTML(pg)}<div class="wiz-dots">${dots}</div><div class="wiz-row"><small>${k + 1} of ${n}</small><button class="btn small" id="wskip">${next ? "Skip" : "Close"}</button><button class="btn small" id="wback"${i ? "" : " disabled"}>← Back</button><button class="btn wax small" id="wnext">${next || "Done"}</button></div></div>`;
    // pages about a screen open it behind the card, so the player sees the real thing; the others show the planning screen
    if (pg.act && typeof A === "object" && A[pg.act[0]]) { A[pg.act[0]](pg.act[1]); render(false); } else if (sheet) { sheet = null; render(); }
    place(); const tg0 = pg.sel && document.querySelector(pg.sel), r0 = tg0 && tg0.getBoundingClientRect();
    if (pg.act) { el.style.top = "auto"; el.style.bottom = "12px"; } // the screen fills the top: the card sits at the bottom
    else { el.style.bottom = ""; el.style.top = r0 && pg.sel !== "#map" && r0.top < innerHeight * .3 ? Math.round(r0.bottom + 14) + "px" : "70px"; }
    el.querySelector("#wskip").onclick = end; el.querySelector("#wback").onclick = () => { if (i > 0) { i--; paint(); } };
    el.querySelector("#wnext").onclick = () => { if (i < list.length - 1) { i++; paint(); } else end(); };
    el.querySelectorAll("[data-gch]").forEach(b => { b.onclick = () => { i = Math.max(0, list.findIndex(p => p.ch === b.dataset.gch)); paint(); }; }); };
  function end() { clearInterval(timer); ring.remove(); el.remove(); if (sheet) { sheet = null; render(); } }
  paint();
}

// ----- the book: the same pages as a sheet. New lords read Basics here before choosing a hero -----
function guideSheet() {
  const first = typeof S !== "undefined" && S && S.ob === 1, list = guidePages("book").filter(p => !first || p.ch === "basics");
  const i = Math.max(0, Math.min(list.length - 1, sheet.pg || 0)), { pg, k, n, ch, next } = guidePos(list, i);
  if (k === n - 1) guideMarkRead(ch.id);
  const dots = Array.from({ length: n }, (_, j) => `<i class="${j === k ? "on" : ""}"></i>`).join("");
  return head(null, "How to play", first ? `Basics · page ${k + 1} of ${n}` : `${ch.name} · page ${k + 1} of ${n}`) + `<div class="body guide-body">
    ${first ? "" : guideTabsHTML(ch.id, true)}<h3>${esc(pg.t)}</h3><p>${esc(pg.p)}</p>${guideCalloutHTML(pg)}${guideShotHTML(pg)}
    <div class="dots">${dots}</div>
    ${first && !next ? `<p class="muted">Read the full guide in Menu → Help &amp; feedback → How to play.</p>` : ""}
    <div class="row guide-nav"><button class="btn" data-act="gpage" data-v="-1" ${i === 0 ? "disabled" : ""}>← Back</button>${next ? `<button class="btn wood" data-act="gpage" data-v="1">${next}</button>` : `<button class="btn wax" data-act="gdone">${first ? "Choose my hero →" : "Got it"}</button>`}${first ? `<button class="btn small" data-act="gdone">Skip</button>` : ""}</div></div>`;
}

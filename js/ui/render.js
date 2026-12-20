// render(), open() and close()

// A dropdown whose list is open closes if the sheet is rebuilt underneath it, and in the friends game the sheet
// is rebuilt whenever the shared game data changes (any player saving, every 30 seconds). So from the moment a
// dropdown on a sheet is pressed until an option is picked or it loses focus, sheet redraws wait, then catch up.
let heldSelect = null, sheetBehind = false;
function releaseSelect() { if (!heldSelect) return; heldSelect = null; if (sheetBehind) { sheetBehind = false; renderSheet(); } }
document.addEventListener("pointerdown", e => { const s = e.target.closest && e.target.closest("#sheet select"); heldSelect = s && !s.disabled ? s : null; }, true);
document.addEventListener("change", e => { if (e.target === heldSelect) { heldSelect = null; sheetBehind = false; } }, true); // the change handler re-renders anyway
document.addEventListener("focusout", e => { if (e.target === heldSelect) setTimeout(releaseSelect); }, true);
document.addEventListener("keydown", e => { if (heldSelect && (e.key === "Escape" || e.key === "Tab")) setTimeout(releaseSelect); }, true);

function renderSheet() {
  { const ae = document.activeElement; if (ae && ((ae.id === "mynick" || ae.id === "myreal") && !document.getElementById("lobby")?.contains(ae) || ae.dataset && (ae.dataset.fbInput || ae.dataset.admInput || ae.dataset.allyInput))) return; } // don't wipe text being typed
  if (heldSelect && sheet && document.contains(heldSelect)) { sheetBehind = true; return; } // don't close a dropdown that's open
  const sh = document.getElementById("sheet"), veil = document.getElementById("veil");
  if (sheet && sheet.type === "spin" && !(S && S.spin)) sheet = null; // the gift was claimed, dropped or belongs to another save (a live update can arrive after the game state changes): nothing to show
  if (!sheet) { sh.hidden = veil.hidden = true; return; }
  const p = document.getElementById("paper"), scroll = p.querySelector(".body")?.scrollTop || 0;
  const html = { castle: castleSheet, champ: champSheet, unit: () => unitSheet(sheet.id), trap: () => trapSheet(sheet.id), rival: () => rivalSheet(sheet.id),
    title: titleSheet, menu: menuSheet, settings: settingsSheet, feedback: feedbackSheet, admin: adminSheet, bcheck: bcheckSheet, patch: patchSheet, gold: goldSheet, bounties: bountiesSheet, day: daySheet, board: boardSheet, report: () => reportSheet(sheet.id), daycurtain: () => dayCurtainSheet(sheet.id), invites: inviteSheet, parted: partedSheet, apptip: appTipSheet, whatsnew: newsSheet, santaevent: santaEventSheet, tavernopen: tavernOpenSheet, announcement: () => customAnnSheet(sheet.draft || sheet.id), camp: campSheet, lineup: lineupSheet, wars: warsSheet, warend: warEndSheet, warcurtain: warCurtainSheet, hall: hallSheet, spin: spinSheet, rhero: () => rivalHeroSheet(sheet.id), guide: guideSheet, spells: spellsSheet, wall: () => wallSheet(sheet.id),
    council: councilSheet, uorder: () => uorderSheet(sheet.id), game: gameSheet, install: installSheet, orders: ordersSheet, seal: sealSheet, results: resultsSheet, lab: labSheet, balance: balanceSheet, deploy: () => deploySheet(sheet.id), sellunit: () => sellUnitSheet(sheet.id), resetplan: resetPlanSheet }[sheet.type]();
  if (sheet.type === "spin" && p.dataset.spin === html && !sh.hidden) return; // the reels are mid-spin: a redraw with the same markup must not restart them
  p.dataset.spin = sheet.type === "spin" ? html : "";
  p.innerHTML = html; sh.hidden = veil.hidden = false; sh.classList.toggle("splash", sheet.type === "title" && sheet.tab !== "test"); sh.classList.toggle("pop", sheet.type === "menu" || sheet.type === "settings" || sheet.type === "sellunit" || sheet.type === "resetplan");
  decorateHelp(p);
  const b = p.querySelector(".body"); if (b && sheet.keep) b.scrollTop = scroll;
}
function render(keepScroll = true) {
  // after a war: spoiler-free Day 7 curtain first, then the Crowning Ceremony followed by the War Results
  try { if (!sheet && !reportBack && warEndDue()) { if (!warReportFirst()) { openWarEnd(); return; } } } catch (e) {}
  const noSheet = mode === "plan" && !sheet; let tipK = null, annId = null; try { if (mode === "plan" && !sheet && !reportBack && !document.getElementById("wizring") && S && !S.ob) { const ub = unseenBattle(); if (ub) { if (LIVE.stateLoaded) { try { localStorage.setItem(seenKey(), ub); } catch (e) {} reportBack = ub; sheet = { type: "report", id: ub }; queueBattlePrep(ub); } } else if (typeof customAnnDue === "function" && (annId = customAnnDue())) { sheet = { type: "announcement", id: annId }; } else if (typeof santaEventDue === "function" && santaEventDue()) { sheet = { type: "santaevent" }; } else if (spinCheck()) { sheet = { type: "spin" }; } else if (inviteDue()) { S.invSeen = planDayKey(); sheet = { type: "invites" }; } else if (partDue()) { S.partSeen = latestBattleKey(); sheet = { type: "parted" }; } else if (typeof tavernOpenDue === "function" && tavernOpenDue()) { sheet = { type: "tavernopen" }; } else if ((tipK = appTipDue())) { sheet = { type: "apptip", k: tipK }; } else if (!appTipBlocksNews() && newsDue()) { sheet = { type: "whatsnew" }; } else if (mercDue()) { S.mercSeen = mercSeenKey(); S.mercIntro = true; sheet = { type: "camp", news: true }; } } } catch (e) {}
  if (noSheet && sheet && sheet.type !== "apptip") notePopup(); // our install/alerts cards only ever come first on an open
  if (sheet) sheet.keep = keepScroll;
  syncAppBadge();
  const rp = mode === "replay";
  document.getElementById("hint").hidden = rp; document.getElementById("tray").hidden = rp;
  document.getElementById("rbar").hidden = !rp; document.getElementById("commands").hidden = rp;
  const inReel = !!(rp && replay && replay.reel);
  document.body.classList.toggle("inreplay", rp); document.body.classList.toggle("inreel", inReel); document.querySelector(".ribbon").hidden = rp; document.getElementById("ud").hidden = !rp || inReel; try { resize(); } catch (e) {} // in a replay the unit panel owns the bottom of the screen and the map is shorter
  try { updateCastleTrack(); updateReplayGold(); } catch (e) {}
  renderTop(); renderHint(); renderTray(); renderPlanDock(); fitMapToStrip(); renderSheet(); save();
  // First visit to the planning screen in a real war: launch the interactive tour once (skipping intro text if Basics was already read in the lobby).
  try {
    if (!wizQueued && mode === "plan" && !sheet && !reportBack && !document.getElementById("wiz") && S && !S.ob && !inLobby() && !noWarBoard() && isLive() && LIVE.stateLoaded && !localStorage.getItem("ds.wizard")) {
      wizQueued = true;
      const at = guideRead().includes("basics") ? Math.max(0, guideFind(".topchips")) : 0;
      setTimeout(() => { wizQueued = false; if (mode === "plan" && !sheet && !inLobby() && !document.getElementById("wiz")) startWizard(false, at); }, 350);
    }
  } catch (e) {}
  try { MUSIC.sync(); } catch (e) {}
}
let wizCtx = null, wizQueued = false, menuOrigin = "title", sheetStack = []; // sheetStack: navigation history for consistent ← Back buttons
// Save the browser's native window.open before assigning our sheet opener (Firebase signInWithPopup calls window.open).
const _browserOpen = typeof window !== "undefined" && typeof window.open === "function" ? window.open.bind(window) : null;
window.open = function (type, id) {
  if (_browserOpen && (arguments.length > 2 || typeof type !== "string" || !/^[a-z]+$/.test(type))) return _browserOpen.apply(window, arguments);
  if (sheet && sheet.type === "whatsnew" && typeof markNewsSeen === "function") markNewsSeen();
  if ((type === "title" || type === "menu") && sheet && sheet.type !== "title" && sheet.type !== "menu") wizCtx = { type: sheet.type, grp: sheet.grp, tab: sheet.tab }; else if (type !== "title" && type !== "menu") wizCtx = null;
  if (type === "title") { menuOrigin = "title"; sheetStack.length = 0; }
  else if (type === "menu") { menuOrigin = "menu"; sheetStack.length = 0; }
  else if (sheet && (sheet.type !== type || sheet.id !== id)) { sheetStack.push(Object.assign({}, sheet)); if (sheetStack.length > 12) sheetStack.shift(); }
  sheet = { type, id }; render(false);
};
function wizStartStep() { const c = wizCtx; wizCtx = null; if (!c) return 0; // opened from the title screen: start at the beginning
  const k = c.type === "castle" && c.tab === "shop" ? "#shopbtn" : c.type === "castle" ? (c.grp === "army" || c.tab === "recruit" || c.tab === "train" ? '[data-act="opencastle"][data-v="recruit"]' : '[data-act="opencastle"][data-v="keep"]')
    : c.type === "champ" ? '[data-act="openhero"]' : c.type === "orders" ? (c.grp === "alli" ? '[data-act="openorders"][data-v="alli"]' : '[data-act="openorders"][data-v="ord"]')
    : ["gold", "day", "board", "rep"].includes(c.type) ? ".topchips" : null;
  const i = k ? guideFind(k.startsWith("[") ? "#cmdbar " + k : k) : 0; return i < 0 ? 0 : i; }
// signed in but in no war (say the host just deleted it): the board behind the sheets is the local practice game, which isn't a real war,
// so closing a screen goes to the friends game screen (set up a war, or register for one) instead of showing it
const noWarBoard = () => mode === "plan" && !PRACTICE_PICKED && !!(window.DS && DS.user) && LIVE.configLoaded && !PREVIEW && !isLive() && !inLobby();
function close() { if (sheet && sheet.type === "title" && sheet.tab !== "test") { if (sheet.tab === "menu") { sheet = { type: "title" }; render(false); } return; } if (sheet && sheet.type === "whatsnew" && typeof markNewsSeen === "function") markNewsSeen(); if (sheet && sheet.type === "santaevent" && typeof markSantaEventSeen === "function") markSantaEventSeen(); if (sheet && sheet.type === "tavernopen" && typeof markTavernOpenSeen === "function") markTavernOpenSeen(); if (sheet && sheet.type === "announcement" && sheet.id && !sheet.preview && typeof markCustomAnnSeen === "function") markCustomAnnSeen(sheet.id); if (sheet && sheet.type === "daycurtain" && sheet.id) { try { localStorage.setItem(seenKey(), sheet.id); } catch (e) {} } sheetStack.length = 0; sheet = null; if (mode === "plan") reportBack = null; if (mode === "plan" && typeof WAR_VIEW !== "undefined" && WAR_VIEW && !WAR_REEL) { endPrevView(); return; } if (typeof finishHeldRollover === "function" && finishHeldRollover()) return; if (noWarBoard()) { open("game"); return; } render(); }

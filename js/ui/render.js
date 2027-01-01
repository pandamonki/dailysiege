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

// A child holds the actual screen it came from. No game data goes in browser history.
let renderedSheet = null, dismissingHistory = false;
function syncSheetHistory() {
  if (typeof history === "undefined" || dismissingHistory) return;
  const active = !!(sheet && (sheet.parentSheet || sheet.type === "menu" || sheet.type === "admin" || sheet.type === "warpanel" || (sheet.type === "title" && sheet.tab)));
  try {
    if (active && !history.state?.siegeMenu) history.pushState({ siegeMenu: true }, "");
    if (!active && history.state?.siegeMenu) { dismissingHistory = true; history.back(); }
  } catch (_) { dismissingHistory = false; }
}
function openSheet(type, extras = {}) {
  const parentSheet = sheet;
  if (parentSheet) {
    const p = document.getElementById("paper");
    parentSheet.backScroll = p.querySelector(".body, .pop-card")?.scrollTop || 0;
    parentSheet.backFocus = [...p.querySelectorAll("[data-act]")].indexOf(document.activeElement);
  }
  sheet = { type, parentSheet, ...extras };
  render(false);
}
function canDismissSheet(allowDiscard = false) {
  if (sheet?.type === "admin" && typeof adminCanClose === "function" && !adminCanClose()) return false;
  if (sheet?.type === "warpanel" && typeof canCloseWarSheet === "function" && !canCloseWarSheet(allowDiscard)) return false;
  return true;
}
function menuBack() {
  if (!canDismissSheet()) return;
  sheet = sheet?.parentSheet || (menuOrigin === "title" ? { type: "title", tab: "menu" } : { type: "menu" });
  render(false);
}
function sheetBack() {
  if (!sheet) return;
  if (sheet.help) { sheet.help = false; render(); return; }
  if (sheet.type === "admin" && typeof adminBack === "function" && adminBack()) { render(false); return; }
  if (sheet.parentSheet) menuBack(); else close();
}
function handleGameBack() {
  if (LIVE.stream) return;
  if (dismissingHistory) { dismissingHistory = false; syncSheetHistory(); return; }
  if (history.state?.siegeMenu) return;
  sheetBack();
  syncSheetHistory();
}
function renderSheet() {
  syncSheetHistory();
  { const ae = document.activeElement; if (ae && ((ae.id === "mynick" || ae.id === "myreal") && !document.getElementById("lobby")?.contains(ae) || ae.dataset && (ae.dataset.fbInput || ae.dataset.admInput || ae.dataset.warInput))) return; } // don't wipe text being typed
  if (heldSelect && sheet && document.contains(heldSelect)) { sheetBehind = true; return; } // don't close a dropdown that's open
  const sh = document.getElementById("sheet"), veil = document.getElementById("veil");
  if (sheet && sheet.type === "spin" && !(S && S.spin)) sheet = null; // the gift was claimed, dropped or belongs to another save (a live update can arrive after the game state changes): nothing to show
  if (!sheet) { renderedSheet = null; sh.hidden = veil.hidden = true; return; }
  const p = document.getElementById("paper"), scroll = p.querySelector(".body")?.scrollTop || 0;
  const html = { castle: castleSheet, champ: champSheet, unit: () => unitSheet(sheet.id), trap: () => trapSheet(sheet.id), rival: () => rivalSheet(sheet.id),
    title: titleSheet, menu: menuSheet, settings: settingsSheet, support: supportSheet, warpanel: () => warPanelSheet(), feedback: feedbackSheet, admin: adminSheet, bcheck: bcheckSheet, patch: patchSheet, gold: goldSheet, bounties: bountiesSheet, day: daySheet, board: boardSheet, report: () => reportSheet(sheet.id), daycurtain: () => dayCurtainSheet(sheet.id), invites: inviteSheet, parted: partedSheet, apptip: appTipSheet, whatsnew: newsSheet, santaevent: santaEventSheet, tavernopen: tavernOpenSheet, announcement: () => customAnnSheet(sheet.draft || sheet.id), camp: campSheet, lineup: lineupSheet, wars: warsSheet, warend: warEndSheet, warcurtain: warCurtainSheet, hall: hallSheet, spin: spinSheet, rhero: () => rivalHeroSheet(sheet.id), guide: guideSheet, spells: spellsSheet, wall: () => wallSheet(sheet.id),
    council: councilSheet, uorder: () => uorderSheet(sheet.id), game: gameSheet, install: installSheet, orders: ordersSheet, seal: sealSheet, results: resultsSheet, lab: labSheet, balance: balanceSheet, deploy: () => deploySheet(sheet.id), sellunit: () => sellUnitSheet(sheet.id), resetplan: resetPlanSheet }[sheet.type]();
  if (sheet.type === "spin" && p.dataset.spin === html && !sh.hidden) return; // the reels are mid-spin: a redraw with the same markup must not restart them
  p.dataset.spin = sheet.type === "spin" ? html : "";
  p.innerHTML = html; sh.hidden = veil.hidden = false;
  sh.classList.toggle("splash", sheet.type === "title" && sheet.tab !== "test");
  // Keep sheet-wide decisions in reach while the details scroll. Decisions inside
  // a card (e.g. an invitation or a wave) stay with that card.
  const footer = p.querySelector(":scope > .body > .decision-footer:last-child");
  if (footer) p.append(footer);
  const longForm = (sheet.type === "admin" && sheet.tab === "editor") ||
    (sheet.type === "warpanel" && ["schedule", "create"].includes(sheet.page));
  sh.classList.toggle("pop", ["menu", "settings", "support", "sellunit", "resetplan"].includes(sheet.type) || (!!footer && !longForm));
  decorateHelp(p);
  const header = p.querySelector("header");
  if (header && sheet.parentSheet && !(sheet.type === "admin" && !p.querySelector('[data-act="menuback"]'))) {
    p.querySelectorAll('[data-act="menuback"]').forEach(btn => btn.remove());
    const label = sheet.parentSheet.type === "seal" ? "Return to seal review" : "Back";
    header.insertAdjacentHTML("afterbegin", `<button class="way-back" data-act="menuback" aria-label="${label}">‹</button>`);
  }
  const b = p.querySelector(".body, .pop-card");
  const restoring = sheet.backScroll != null;
  if (b) b.scrollTop = restoring ? sheet.backScroll : sheet.keep && renderedSheet === sheet ? scroll : 0;
  if (b && !restoring && sheet.focusPatch) {
    const target = [...b.querySelectorAll("[data-patch]")].find(el => el.dataset.patch === sheet.focusPatch);
    if (target) b.scrollTop = Math.max(0, target.getBoundingClientRect().top - b.getBoundingClientRect().top + b.scrollTop - 8);
    delete sheet.focusPatch;
  }
  if (restoring) {
    p.querySelectorAll("[data-act]")[sheet.backFocus]?.focus({ preventScroll: true });
    delete sheet.backFocus; delete sheet.backScroll;
  }
  renderedSheet = sheet;
}
function render(keepScroll = true) {
  if (LIVE.stream) return;
  // after a war: spoiler-free Day 7 curtain first, then the Crowning Ceremony followed by the War Results
  try { if (!sheet && !reportBack && warEndDue()) { if (!warReportFirst()) { openWarEnd(); return; } } } catch (e) {}
  const noSheet = mode === "plan" && !sheet; let tipK = null, annId = null; try { if (mode === "plan" && !sheet && !reportBack && !document.getElementById("wizring") && S && !S.ob && !(typeof liveStreamAvailable === "function" && liveStreamAvailable())) { const ub = unseenBattle(); if (ub) { if (LIVE.stateLoaded) { reportBack = ub; sheet = { type: "daycurtain", id: ub }; queueBattlePrep(ub); } } else if (typeof customAnnDue === "function" && (annId = customAnnDue())) { sheet = { type: "announcement", id: annId }; } else if (typeof santaEventDue === "function" && santaEventDue()) { sheet = { type: "santaevent" }; } else if (spinCheck()) { sheet = { type: "spin" }; } else if (inviteDue()) { S.invSeen = planDayKey(); sheet = { type: "invites" }; } else if (unseenDepartures().length) { const events = unseenDepartures(); S.seenDepartures = liveDiplomacy().filter(d => d.type === "left").map(d => d.id); sheet = { type: "parted", events }; } else if (typeof tavernOpenDue === "function" && tavernOpenDue()) { sheet = { type: "tavernopen" }; } else if ((tipK = appTipDue())) { sheet = { type: "apptip", k: tipK }; } else if (!appTipBlocksNews() && newsDue()) { sheet = { type: "whatsnew" }; } else if (mercDue()) { S.mercSeen = mercSeenKey(); S.mercIntro = true; sheet = { type: "camp", news: true }; } } } catch (e) {}
  if (noSheet && sheet && sheet.type !== "apptip") notePopup(); // our install/alerts cards only ever come first on an open
  if (sheet) sheet.keep = keepScroll;
  syncAppBadge();
  const rp = mode === "replay";
  // Only pairs already visible on this player's Diplomacy screen belong on the map.
  if (!rp) {
    const meId = isLive() ? LIVE.uid : "you", ord = [meId, ...(RIVALS || []).map(r => r.id)];
    planningSilks = allianceSilks(allianceGroups(S ? allyPairsWithLive() : [], ord, meId));
  }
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
let wizCtx = null, wizQueued = false, menuOrigin = "title"; // the screen the player was on before opening Options, so the tour can start there
// Save the browser's native window.open before assigning our sheet opener (Firebase signInWithPopup calls window.open).
const _browserOpen = typeof window !== "undefined" && typeof window.open === "function" ? window.open.bind(window) : null;
window.open = function (type, id) {
  if (_browserOpen && (arguments.length > 2 || typeof type !== "string" || !/^[a-z]+$/.test(type))) return _browserOpen.apply(window, arguments);
  if (LIVE.stream) return;
  if (sheet && sheet.type === "whatsnew" && typeof markNewsSeen === "function") markNewsSeen();
  if (type === "title" || type === "menu") {
    wizCtx = sheet && !["title", "menu"].includes(sheet.type) ? { type: sheet.type, grp: sheet.grp, tab: sheet.tab } : null;
    menuOrigin = type; sheet = { type, id }; render(false); return;
  }
  if (sheet && ["title", "menu", "support", "settings", "wars", "game", "warpanel", "hall", "apptip"].includes(sheet.type)) {
    openSheet(type, { id }); return;
  }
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
function close() {
  if (!canDismissSheet(true)) return;
  if (sheet?.fromProfile) return menuBack(); // The profile can hold unsaved taunts.
  if (sheet?.type === "castle" && sheet.lobby) renderLobby();
  let root = sheet;
  while (root?.parentSheet || (root?.type === "admin" && root.parent)) root = root.parentSheet || root.parent;
  if (root?.type === "title" && root !== sheet) { sheet = { type: "title", tab: "menu" }; render(false); return; }
  if (sheet && sheet.type === "title" && sheet.tab !== "test") { if (sheet.tab === "menu") { sheet = { type: "title" }; render(false); } return; } const wasType = sheet?.type; if (sheet && sheet.type === "whatsnew" && typeof markNewsSeen === "function") markNewsSeen(); if (sheet && sheet.type === "santaevent" && typeof markSantaEventSeen === "function") markSantaEventSeen(); if (sheet && sheet.type === "tavernopen" && typeof markTavernOpenSeen === "function") markTavernOpenSeen(); if (sheet && sheet.type === "announcement" && sheet.id && !sheet.preview && typeof markCustomAnnSeen === "function") markCustomAnnSeen(sheet.id); if (sheet && sheet.type === "daycurtain" && sheet.id) { try { localStorage.setItem(seenKey(), sheet.id); } catch (e) {} } sheet = null; if (mode === "plan") reportBack = null; if (mode === "plan" && typeof WAR_VIEW !== "undefined" && WAR_VIEW && !WAR_REEL) { endPrevView(); return; } if (typeof finishHeldRollover === "function" && finishHeldRollover()) return; if (noWarBoard()) { if (wasType === "game" || wasType === "wars") { sheet = { type: "title" }; render(false); } else open("game"); return; } render(); }

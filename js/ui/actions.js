// Button actions and document-level event handlers

// ================= actions =================
let idc = Date.now(), PLACE_Q = [], TWIST_POP = false; // PLACE_Q: more pieces to place one after another (several walls built at once)
const A = {
  open: (v, k) => open(v, k),
  close: () => close(),
  audiomute: () => { if (typeof MUSIC !== "undefined" && MUSIC.toggleMute) MUSIC.toggleMute(); },
  audiosfx: () => { if (typeof MUSIC !== "undefined" && MUSIC.toggleSfx) MUSIC.toggleSfx(); },
  diagcopy: () => { diagCopy(); },
  battle: () => { if (isLive() && (LIVE.readOnly || !S)) return; sheet = null; startBattle(); }, // in the friends game this is a rehearsal: my orders against what I know of my rivals
  titlemenu: () => { menuOrigin = "title"; sheet = { type: "title", tab: "menu" }; },
  titleback: () => { sheet = { type: "title" }; },
  menuback: () => menuBack(),
  reviewclean: () => { sheet.cleanup = !sheet.cleanup; },
  testmenu: () => openSheet("title", { tab: "test" }),
  testgo: () => { PRACTICE_PICKED = true; if (gameMode !== "practice") setMode("practice"); sheet = null; render(); },
  testnext: () => { PRACTICE_PICKED = true; if (gameMode !== "practice") setMode("practice"); A.nextday(); sheet = null; render(); },
  playgo: () => { if (LIVE.db && LIVE.uid && LIVE.players && LIVE.players[LIVE.uid] && LIVE.config) { if (gameMode !== "friends") setMode("friends"); if (isLive() || inLobby()) { menuOrigin = "menu"; sheet = null; render(); return; } } open("game"); },
  copyinvite: () => { const u = GAME_URL(); const fb = () => toast("Copy this link: " + u); try { navigator.clipboard.writeText(u).then(() => toast("Invite link copied."), fb); } catch (e) { fb(); } },
  copycode: () => { const c = GAME_CODE(); if (!c) return; const fb = () => toast("War code: " + c); try { navigator.clipboard.writeText(c).then(() => toast("War code copied: " + c), fb); } catch (e) { fb(); } },
  mode: v => { setMode(v); sheet = null; },
  waropen: page => openWarPanel(page),
  hallmode: v => { if (sheet && sheet.type === "hall") { sheet.statMode = v; render(); } },
  warselect: id => {
    if (id === warGroupId()) { if (lobbyOpen(LIVE.config) && LIVE.players[LIVE.uid]) A.playgo(); else openSheet("game"); return; }
    if (window.DS?.switchWar) DS.switchWar(id);
    else openWarPanel("switch", { target: id });
  },
  warreview: op => warReview(op),
  warconfirm: () => confirmWarAction(),
  warcancel: () => { if (!sheet.saving) { if (sheet.parentSheet) menuBack(); else close(); } },
  warrefresh: () => loadWarAccounts(sheet),
  wardiscard: () => { if (!sheet.saving) { sheet.draft = JSON.parse(sheet.initial); sheet.warn = false; } },
  warbanner: () => {
    if (!warPanelValid(sheet) || sheet.saving || !isLive() || !canBanner()) return;
    if (document.activeElement?.dataset?.warInput) document.activeElement.blur();
    openSheet("castle", { tab: "banner", fromProfile: true });
  },
  wptab: tab => {
    document.activeElement?.blur();
    sheet.tauntTab = tab;
    sheet.which = tab === "targets" ? "tc" : "tv";
  },
  wpclear: key => {
    const el = document.getElementById("wp-" + key);
    el.value = ""; warInput(el); el.focus();
  },
  wpkeep: () => { sheet.warn = false; },
  wpdiscard: () => { sheet = sheet.parentSheet; },
  wpsave: () => submitWarTaunts(),
  warreport: day => { if (LIVE.battles[day]) openSheet("report", { id: day }); },
  lobbyhero: () => { showHeroPick(() => { renderLobby(); }); },
  lobbyban: () => { sheet = { type: "castle", tab: "banner", lobby: true }; },
  lobbydone: () => {
    if (sheet.fromProfile) { sheet = sheet.parentSheet; return; }
    if (S.ob === 3) S.ob = 0;
    sheet = null; renderLobby();
  },
  lobbyproceed: () => { if (!inLobby()) return; LIVE.lobbyPage = "muster"; LIVE.lobbyPageWar = curWarNo(); renderLobby(); document.getElementById("lobby")?.scrollTo({ top: 0 }); },
  lobbyhall: () => { if (!inLobby()) return; LIVE.lobbyPage = "hall"; LIVE.lobbyPageWar = curWarNo(); renderLobby(); document.getElementById("lobby")?.scrollTo({ top: 0 }); },
  lobbymodeinfo: () => { if (!inLobby()) return; LIVE.lobbyModeInfo = !LIVE.lobbyModeInfo; renderLobby(); },
  lobbysave: () => saveWarSetup(),
  lobbybegin: () => saveWarSetup(true),
  lobbyready: async () => {
    if (!inLobby() || !LIVE.players[LIVE.uid] || DS_BUSY()) return;
    const w = curWarNo(), me = LIVE.players[LIVE.uid];
    const nextReady = Number(me.readyWar) === w ? 0 : w;
    if (nextReady && !heroSetForWar(S)) { toast("Choose your hero in your profile first."); return; }
    me.readyWar = nextReady; me.sitOutWar = 0;
    renderLobby();
    if (window.DS && DS.setLobbyReady) await DS.setLobbyReady(nextReady, 0);
    else queueSave(true);
  },
  lobbyteam: async v => {
    if (!inLobby() || !LIVE.players[LIVE.uid] || DS_BUSY()) return;
    const val = String(v || "").slice(0, 16);
    LIVE.players[LIVE.uid].team = val;
    renderLobby();
    if (window.DS && DS.setLobbyTeam) await DS.setLobbyTeam(val);
    else queueSave(true);
  },
  lobbysitout: async () => {
    if (!inLobby() || !LIVE.players[LIVE.uid] || DS_BUSY()) return;
    const w = curWarNo(), me = LIVE.players[LIVE.uid];
    const nextSit = Number(me.sitOutWar) === w ? 0 : w;
    me.sitOutWar = nextSit; me.readyWar = 0;
    renderLobby();
    if (window.DS && DS.setLobbyReady) await DS.setLobbyReady(0, nextSit);
    else queueSave(true);
  },
  lobbyremind: async () => {
    if (!inLobby() || !LIVE.players[LIVE.uid] || DS_BUSY()) return;
    if (window.DS && DS.remindLobbyUnready) await DS.remindLobbyUnready();
  },
  expandwar: () => warReview("expand"),
  claimbot: async () => {
    if (!window.DS || !DS.claimBotSeat) return;
    const nEl = document.getElementById("mynick"), rEl = document.getElementById("myreal");
    const me = LIVE.players[LIVE.uid] || {};
    const nick = cleanName(nEl ? nEl.value : NAME_DRAFT.mynick ?? me.nick, NICK_MAX);
    const real = cleanName(rEl ? rEl.value : NAME_DRAFT.myreal ?? me.real, REAL_MAX);
    if (!nick || !real) { toast(!nick && !real ? "Enter a nickname and your actual name." : !nick ? "Enter a nickname." : "Enter your actual name."); (!nick ? nEl : rEl)?.focus(); return; }
    const cls = (document.getElementById("claimcls") || {}).value || "warrior";
    const botId = (document.getElementById("claimbot") || {}).value || null;
    const res = await DS.claimBotSeat({ botId, nick, real, cls });
    if (res && res.ok) {
      delete NAME_DRAFT.mynick; delete NAME_DRAFT.myreal;
      sheet = null;
      setTimeout(() => { setMode("friends"); render(); }, 150);
    }
  },
  joingame: () => { joinGame(); },
  tipinstall: async () => { await PWA.install(); if (sheet && sheet.type === "apptip") { sheet = null; render(); } }, // the install card's one-tap Install (Android Chrome)
  tipalerts: async () => { if (!window.DS || !DS.enablePush) return; const k = sheet && (sheet.k || sheet.id); await DS.enablePush(); if (sheet && sheet.type === "apptip" && k !== "menu" && alertState() === "on") { sheet = null; render(); } },
  npglobal: v => { if (!window.DS || !DS.setNotifyPref || !v) return; const cur = !(DS.notifyPrefs && DS.notifyPrefs[v] === false); DS.setNotifyPref("global", v, !cur); },
  npwar: (v, k) => { if (!window.DS || !DS.setNotifyPref || !v || !k) return; const p = warNotifyState(v); DS.setNotifyPref(v, k, !p[k]); },
  pwainstall: () => { if (PWA.hasPrompt()) { PWA.install(); return; } open("install"); },
  savename: () => { saveName(); return false; },
  register: () => { registerMe(); },
  lobbyedit: () => { if (!inLobby()) setMode("friends"); if (inLobby()) { sheet = null; editLobby(); } },
  lobbyback: () => {
    if (LIVE.registering) return;
    finishLobbyEdit(true);
    if (LIVE.players[LIVE.uid]?.pending) { setMode("practice"); sheet = { type: "game" }; }
    else renderLobby();
  },
  watchday: v => { watchLiveBattle(v); },
  lab: () => { if (!isLive()) open("lab"); },
  balredo: () => { BAL_RPT = null; }, // the balance report: work everything out again
  types: () => { if (isLive()) return; open("lab"); sheet.tab = "types"; },
  labrun: v => { runLab(+v); },
  labcopy: () => { const txt = labCSV(), box = document.getElementById("csvbox");
    const fallback = () => { box.hidden = false; box.value = txt; box.select(); toast("Selected. Copy it from the box."); };
    try { navigator.clipboard.writeText(txt).then(() => toast("Telemetry copied."), fallback); } catch (e) { fallback(); } },
  rplay: () => { const tot = typeof replayTotalDur === "function" ? replayTotalDur(replay.res) : replay.res.duration; if ((replay.vtime ?? replay.time) >= tot) { replay.vtime = 0; replay.time = 0; replay.camLock = null; replay.done = false; } replay.playing = !replay.playing; },
  rauto: () => { if (!replay) return; const onHero = replay.auto && replay.follow == null && replay.camLock !== "keep" && replay.camMode !== "base"; if (onHero) replay.camLock = "keep"; else { replay.follow = null; replay.camLock = null; replay.auto = true; } replay.camMode = null; replay.inspectKey = null; autoCam(); updateReplayUI(); },
  rspeed: () => { replay.speed = replay.speed >= 4 ? 1 : replay.speed * 2; },
  rrestart: () => { replay.time = replay.vtime = 0; replay.playing = true; replay.done = false; sheet = null; },
  rreport: () => open("results"),
  reel: () => startReel(false),
  reelrec: () => startReel(true),
  reelskip: () => { const r = replay && replay.reel; if (!r) return; if (r.phase === "outro") stopReel(!r.rec); else nextClip(r); },
  reelstop: () => { if (WAR_REEL) { WAR_REEL = null; stopReel(false); leaveBattle(); return; } stopReel(true); },
  rjump: v => { replay.time = +v; replay.vtime = replayVirtualTime(replay.res, replay.time); replay.playing = true; replay.done = false; sheet = null; },
  rfollow: v => { if (!replay) return; const k = +v, R = replay.res; replay.follow = R.meta[k] && R.meta[k].pid === R.me ? null : k; replay.sel = k; replay.tip = null; replay.auto = true; replay.camLock = null; replay.camMode = null; replay.inspectKey = null; autoCam(); updateReplayUI(); }, // follow any hero with the camera
  rlook: v => { if (!replay) return; const k = +v, m = replay.res.meta[k]; if (!m || !m.tile) return; replay.sel = k; replay.tip = null; replay.auto = false; replay.camLock = null; flyTo((m.tile[1] + .5) * ts, m.tile[0] * ts, 1.35); updateReplayUI(); },
  unselect: () => { if (replay) { replay.sel = null; replay.tip = null; } },
  dtip: v => { if (replay) replay.tip = replay.tip === v ? null : v; },
  rexit: () => leaveBattle(),
  rejoinstream: () => { if (typeof syncBattleStream === "function") syncBattleStream(true); },
  gear: k => { const nx = GEAR[k][S.gear[k]]; if (nx && avail() >= nx.cost && ctNow() >= UPGRADE_NEEDS[k][S.gear[k]]) { S.gold -= nx.cost; S.gear[k]++; toast(`${nx.name} forged.`); } },
  defend: k => { const lv = S.defences[k] || 0, nx = DEFENCES[k] && DEFENCES[k][lv]; if (nx && avail() >= nx.cost && ctNow() >= UPGRADE_NEEDS[k][lv]) { S.gold -= nx.cost; S.defences[k] = lv + 1; toast(`${nx.name} built.`); } },
  zin: () => { if (replay && replay.auto) { autoZoomBy(AUTO_ZOOM_STEP); return; } camTarget = null; const { top, bottom } = hudInsets(); zoomAt(vw / 2, top + Math.max(180, vh - top - bottom) / 2, cam.z * 1.35); },
  zout: () => { if (replay && replay.auto) { autoZoomBy(1 / AUTO_ZOOM_STEP); return; } camTarget = null; const { top, bottom } = hudInsets(); zoomAt(vw / 2, top + Math.max(180, vh - top - bottom) / 2, cam.z / 1.35); },
  zall: () => { if (replay) { replay.auto = false; replay.camLock = null; updateReplayUI(); } flyTo(W / 2, W / 2, 0); },
  zhome: () => { if (replay && !replay.reel) { replay.follow = null; replay.auto = true; replay.camLock = null; replay.camMode = null; autoCam(); updateReplayUI(); return; } home(); }, // in a replay the home button follows your hero again
  cancel: () => { sel = null; PLACE_Q = []; WALL_BUILD = null; },
  trainunit: id => {
    const u = findUnit(id);
    S.phase = "muster"; sel = null;
    const upk = u && UNIT_UPGRADES[u.type] ? u.type : UNIT_UP_KEYS[0];
    if (sheet?.tab === "deployment") {
      clearDeployChoice();
      sheet = { ...sheet, tab: "garrison", upk };
    } else sheet = { type: "castle", tab: "garrison", grp: "army", upk };
  },
  opencastle: (v, k) => { S.phase = "muster"; sel = null; WALL_BUILD = null; sheet = { type: "castle", tab: v, grp: ["recruit", "garrison", "deployment"].includes(v) ? "army" : "base" }; if (v === "armoury") sheet.tab = "keep"; if (k) sheet.dsel = k; }, // k: a tower to open on, from its Upgrade button
  openhero: v => { S.phase = "muster"; sel = null; open("champ", "champ"); if (v === "items" || v === "abilities" || v === "stats") sheet.tab = v; },
  rhero: (v, k) => { sheet = { type: "rhero", id: v, tab: k === "items" ? "items" : "abilities" }; },
  openorders: v => { S.phase = "orders"; sel = null; ensureDip(); sheet = { type: "orders", grp: v === "alli" ? "alli" : "ord" }; },
  wizard: () => { const at = wizStartStep(); sheet = null; render(); setTimeout(() => startWizard(true, at), 100); },
  ulti: () => { S.phase = "orders"; ensureDip(); sheet = { type: "orders", tab: "rituals", grp: "ord" }; },
  upick: v => { sheet.pick = v; },
  upk: v => { sheet.upk = v; }, dsel: v => { sheet.dsel = v; sheet.tpick = null; }, tpick: v => { sheet.tpick = v; }, rkit: v => { const o = sheet.rkit || (sheet.rkit = {}); if (v === "*") { const ids = (reportData(sheet.id || (isLive() ? latestBattleKey() : "practice")) || { results: [] }).results.map(r => r.pid), all = ids.every(k => o[k]); ids.forEach(k => { o[k] = !all; }); } else o[v] = !o[v]; }, ish: v => { sheet.ish = v; if (ITEMS[v]) sheet.itier = ITEMS[v].tier || 1; sheet.ipg = null; }, itier: v => { sheet.itier = +v; sheet.ish = null; sheet.ipg = 0; }, ipg: v => { sheet.ipg = +v; },
  ultarm: () => { S.ultArm = !S.ultArm; },
  bless: v => { S.bless = v || null; },
  ctab: v => { if (sheet.tab === "deployment") clearDeployChoice(); sheet.tab = v; sheet.keep = false; },
  pick: v => { if (!armyLocked() && !fixedDefence(v)) sel = sel === v ? null : v; },
  move: v => {
    if (armyLocked() || fixedDefence(v) || (v !== "champ" && !findUnit(v) && !findWall(v) && !findTrap(v))) return;
    if (inGarrison(v) && fieldCount() >= FIELD_MAX) { toast(FIELD_FULL); return; }
    psel = null;
    PSELL = WALL_BUILD = null; PLACE_Q = [];
    sel = v; sheet = null; toast("Tap a glowing tile.");
  },
  usellask: id => { if (armyLocked() || !findUnit(id)) return; sheet = { type: "sellunit", id, prev: sheet && sheet.type !== "sellunit" ? sheet : null }; },
  usellno: () => { sheet = (sheet && sheet.prev) || null; },
  usell: id => { const u = findUnit(id); if (armyLocked() || !u) return; const full = isSameDayUnit(u), price = unitSellPrice(u); S.sells = (S.sells || 0) + 1; const k = placedAt(id); if (k) delete S.place[k]; unGarrison(id); if (S.uorders) delete S.uorders[id]; if (S.captain === id) S.captain = null; S.owned = S.owned.filter(x => x.id !== id); S.gold += price; const prev = sheet && sheet.prev; sheet = prev && prev.type === "castle" ? prev : (sheet && sheet.type === "castle" ? sheet : null); if (sheet && sheet.tsel === id) sheet.tsel = null; if (psel && psel.t === "unit" && psel.id === id) psel = null; toast(`${UNITS[u.type].name} ${full ? "refunded" : "sold"} for ${price}g.`); },
  resetplanask: () => {
    if (!S || S.locked || !hasPlanChanges()) return;
    sheet = { type: "resetplan", start: S.daySnap };
  },
  resetplan: () => {
    if (sheet?.type === "resetplan" && sheet.start !== S?.daySnap) {
      sheet = null;
      return toast("Your plan changed. Review it before resetting.");
    }
    if (!S || S.locked || !hasPlanChanges()) return;
    const problem = isLive() && resetPlanProblem();
    if (problem) { sheet = null; return toast(problem); }
    restorePlan(S.daySnap);
    sanitizePlace(); ensureDip();
    sel = null; psel = null; WALL_BUILD = null; PLACE_Q = []; sheet = null;
    if (isLive()) queueSave(true);
    toast("Plan reset to the start of today's planning phase.");
  },
  bench: v => { if (armyLocked() || fixedDefence(v)) return; if (findUnit(v)) { const reason = reserveUnit(v); if (reason) return toast(reason); } else setMapTile(v, null); if (!sheet || sheet.type !== "castle") sheet = null; },
  deploy: (v, k) => {
    if (armyLocked()) return;
    const err = placeOnMap(v, k);
    if (err) toast(err); else sheet = null;
  },
  cls: v => {
    if (v === S.cls) return;
    if (isLive()) { toast("Your hero is fixed for this war."); return; }
    S.cls = v; S.ranks = { a1: 0, a2: 0, a3: 0, ult: 0 }; S.tree = emptyTree(); S.picks = {};
    // A new practice hero cannot inherit the previous class's skills on reset.
    if (S.daySnap) Object.assign(S.daySnap, planSnapshot({ ranks: S.ranks, tree: S.tree, picks: S.picks }));
    toast(`${CLASSES[v].name} chosen. Skill points refunded.`);
  },
  rank: (_, k) => { if (canRank(k)) S.ranks[k] = (S.ranks[k] || 0) + 1; },
  choose: (v, k) => { S.picks[k] = v; },
  buy: k => {
    if (armyLocked() || !UNIT_UP_KEYS.includes(k) || supplyFull(k) || formationIssue()) return;
    const u = UNITS[k], sl = unitSlots(k);
    const fitsField = fieldCount() + sl <= FIELD_MAX;
    const dest = !fitsField ? firstWavePlace(sl) : null;
    const toRes = !fitsField && !dest && reserveCount() + sl <= RESERVE_MAX;
    if (avail() < u.cost || ctNow() < UNIT_TIER[k] || (!fitsField && !dest && !toRes)) return;
    let id;
    do { id = "u" + idc++; } while (findUnit(id));
    S.owned.push({ id, type: k, hp: 1, boughtDay: planDayTag() });
    if (dest) {
      const err = moveSoldier(id, dest);
      if (err) { S.owned.pop(); return toast(err); }
      sel = null; toast(`${u.name} recruited into Wave ${Number(dest.split(":")[1]) + 1}.`);
    } else if (toRes) {
      sel = null; toast(`${u.name} recruited into Reserve.`);
    } else { sel = id; sheet = null; toast(`${u.name} recruited. Tap a glowing tile.`); }
    S.gold -= u.cost;
  },
  unitup: k => { if (armyLocked()) return; S.unitUp = S.unitUp || {}; const cur = unitUpTier(S.unitUp, k), def = cur < 2 ? unitUpDef(k, cur + 1) : null; if (!def || ctNow() < def.tier || avail() < def.cost) return; S.gold -= def.cost; S.unitUp[k] = cur + 1; toast(`${UNITS[k].name}: ${def.name} unlocked!`); },
  trap: k => { const t = TRAPS[k]; if (avail() < t.cost) return; if (!trapRoom(k)) { toast(`You can own ${k === "tower" ? TOWER_CAP + " towers" : TRAP_CAP + " traps"}. Sell one first.`); return; } S.gold -= t.cost; const id = "t" + idc++, tag = planDayTag(); S.traps.push({ id, type: k, boughtDay: tag, todayDay: tag, todaySpent: t.cost }); sel = id; sheet = null; toast(`${t.name} bought. Tap a glowing tile.`); },
  help: () => { sheet.help = !sheet.help; },
  shop: () => { open("castle"); sheet.tab = "shop"; },
  gdone: () => { if (S.ob === 1) { S.ob = 2; sheet = null; showHeroPick(() => { A.obnext(); render(); }); } else if (sheet?.parentSheet) menuBack(); else sheet = null; },
  obnext: () => { if (inLobby()) { S.ob = 0; sheet = null; save(); renderLobby(); render(false); const l = document.getElementById("lobby"); if (l) { l.scrollTo({ top: 0 }); }
      toast("Now set your name, army colour and coat of arms, then tap Register."); return; }
    S.ob = 3; open("castle"); sheet.tab = "banner"; },
  obdone: () => { S.ob = 0; sheet = null; if (inLobby()) { save(); renderLobby(); toast("You are registered. The war begins when registration closes."); return; } toast("Your army awaits. Recruit at the castle and place your soldiers."); home(); setTimeout(() => startWizard(false), 400); },
  pvstart: () => { startPreview(); },
  pvexit: () => { endPreview(); },
  pvbegin: () => { if (!PREVIEW || !inLobby()) return; saveConfig({ lobbyEnds: Date.now() }, "Registration is locked in."); },
  newgame: () => { if (!sheet.confirm) { sheet.confirm = true; return; }
    if (gameMode === "friends" && S && S.week) LIVE_S = S;
    const keepMode = S && S.pMode ? S.pMode : "classic", keepMap = S && S.pMap ? S.pMap : "classic";
    try { localStorage.setItem("lastbanner.pday", "1"); localStorage.setItem("lastbanner.mode", "practice"); } catch (e) {}
    PRACTICE_PICKED = true; gameMode = "practice"; PRACTICE_S = newPlayerState();
    PRACTICE_S.pMode = keepMode; PRACTICE_S.pMap = typeof validMapForMode === "function" ? validMapForMode(keepMap, keepMode) : keepMap;
    if (typeof modeEconomyFor === "function") {
      const econ = modeEconomyFor("you", ["you", ...BOTS.map(b => b.id)], keepMode);
      if (econ.startMul !== 1) PRACTICE_S.gold = Math.round(START_GOLD * econ.startMul);
    }
    LASTP = null; reportBack = null; mode = "plan"; replay = null; sel = null;
    enterPractice(); home(); sheet = null; render(); setTimeout(() => startWizard(true), 300); toast("A new game begins on day 1."); },
  nextday: () => { if (isLive()) return; if (DAY >= 7) { S.pWarEnd = true; sheet = null; openWarEnd(true); return; }
    const startingGold = S.gold;
    const pEcon = typeof modeEconomyFor === "function" && typeof practiceModeId === "function" ? modeEconomyFor("you", ["you", ...BOTS.map(b => b.id)], practiceModeId()) : { baseMul: 1 };
    const dayBase = pEcon.baseMul === 1 ? baseIncome(DAY) : Math.round(baseIncome(DAY) * pEcon.baseMul);
    S.gold += dayBase + CASTLE_INCOME[ctNow() - 1] + ((LASTP && LASTP.gold && LASTP.gold.you) || 0);
    if (LASTP) {
      (LASTP.transfers || []).forEach(t => { if (t.from === "you") S.gold -= t.gold; if (t.to === "you") S.gold += t.gold; });
      payBattleItems(S, "you", LASTP);
      (LASTP.rapiers || []).forEach(r => {
        if (r.from === "neutral" && r.to && r.to !== "neutral") S.santaRapier = false;
        if (r.to === "neutral") S.santaRapier = true;
        if (r.from === "center" && r.to && r.to !== "center") S.centerRapiers = Math.max(0, (S.centerRapiers || 0) - 1);
        if (r.to === "center") S.centerRapiers = Math.min(1, (S.centerRapiers || 0) + 1);
      });
      S.pairs = LASTP.pairsEnd.slice();
      S.leftPairs = [];
      S.feuds = Array.from(new Set((S.feuds || []).concat(LASTP.feudsNew || [])));
    }
    S.bets = {}; S.livePacts = []; S.liveDip = []; S.ignoredBacking = []; S.pactAct = {}; S.pactMode = {}; S.pactTaunt = {}; S.pactAsk = null;
    if (typeof settlePlayerBounties === "function") {
      const sb = settlePlayerBounties(LASTP, S.bounties && S.bounties.active, S.bounties && S.bounties.pending);
      S.bounties = { active: sb.nextActive, added: sb.nextAdded, pending: {}, myPending: {} };
    }
    if (LASTP) {
      if ((LASTP.ults || []).includes("you")) S.ultLast = DAY;
      if (LASTP.blessed) S.blessDone = DAY;
      if (LASTP.mercs) {
        ensureDip(); S.mercHist[DAY] = LASTP.mercs;
        Object.values(LASTP.mercs).forEach(h => { if (h.pid === "you") S.gold -= h.gold; });
      }
    }
    S.ultArm = false; S.bless = null; S.contract = null; S.bids = {}; S.itemBought = {}; S.captainItemBought = null; S.gain = S.gold - startingGold;
    { const mg = MIN_GAIN_V2, g = LASTP && LASTP.gain && LASTP.gain.you != null ? LASTP.gain.you : mg; S.lvl = Math.min(heroMaxLvl(), (S.lvl || DAY) + Math.max(mg, g)); S.xp = (LASTP && LASTP.xp && LASTP.xp.you) || 0; } DAY++; pickReset(); S.locked = false; S.phase = "muster"; S.offers = Object.fromEntries(Object.entries(S.offers || {}).filter(([, o]) => o.day === DAY - 1)); S.replies = {}; S.owned.forEach(u => { u.hp = 1; });
    S.owned.forEach(u => { if (UNITS[u.type].cool) { if (placedAt(u.id)) { u.cool = UNITS[u.type].cool; delete S.place[placedAt(u.id)]; } else u.cool = Math.max(0, (u.cool || 0) - 1); } });
    LASTP = null;
    try { localStorage.setItem("lastbanner.pday", String(DAY)); } catch (e) {}
    const prevCastle = CASTLE && CASTLE.slice();
    const hadDefs = (S.walls || []).some(w => !!placedAt(w.id)) || (S.traps || []).some(t => !!placedAt(t.id));
    setupPractice(); sanitizePlace(); ensureDaySnap(true); if (typeof home === "function") home();
    const climbMoved = !!(typeof modeDef === "function" && typeof practiceModeId === "function" && modeDef(practiceModeId()).rankedSeats && prevCastle && CASTLE && (prevCastle[0] !== CASTLE[0] || prevCastle[1] !== CASTLE[1]));
    toast(climbMoved
      ? `Day ${DAY}. ${S.gain >= 0 ? "+" : ""}${S.gain} gold. Castle moved by rank${hadDefs ? " — defences returned to reserve" : ""}.`
      : `Day ${DAY}. ${S.gain >= 0 ? "+" : ""}${S.gain} gold.`); sheet = null; },
  castleup: () => { const nx = CASTLE_TIERS[ctNow()]; if (nx && avail() >= nx.cost) { S.gold -= nx.cost; S.castle = ctNow() + 1; ensureGarrison(); toast(`${nx.name} raised! Wave ${ctNow()} unlocked free. Daily income is now ${baseIncome(curDayNo()) + CASTLE_INCOME[ctNow() - 1]} gold.`); } },
  spinpick: k => {
    const sp = S.spin; if (!sp || !sp.offer.includes(k)) return;
    if (ownsHeroItem(S, k)) { toast("You already own that item. Pick another gift."); return; }
    if (S.items.length >= ITEM_SLOTS) { sheet.pend = k; return; }
    S.items.push(k); keepGiftOnReset(k);
    toast(`${ITEMS[k].name} added to your hero.`); endSpin();
  },
  spinrep: j => {
    const sp = S.spin, k = sheet && sheet.pend; if (!sp || !sp.offer.includes(k) || ownsHeroItem(S, k) || !S.items.includes(j) || (j === "rapier" && S.rapierPack)) return;
    S.items = S.items.filter(x => x !== j); S.gold += itemRefund(j);
    if (S.itemBought) delete S.itemBought[j];
    S.items.push(k); keepGiftOnReset(k, j);
    toast(`${ITEMS[k].name} replaces ${ITEMS[j].name}.`); endSpin();
  },
  spinno: () => { if (sheet) sheet.pend = null; },
  spinopen: () => spinOpen(),
  spinroll: () => { if (sheet && sheet.type === "spin" && S.spin && !S.spin.rolled) sheet.stage = "spin"; },
  spinstop: () => { if (!sheet || sheet.type !== "spin" || !S.spin || S.spin.rolled) return; S.spin.rolled = true; sheet.t0 = Date.now(); setTimeout(() => { if (sheet && sheet.type === "spin") render(); }, REEL_SETTLE * 1000 + 60); }, // the reels slow and land; then redraw once so the item buttons work
  spinsel: v => { if (sheet && sheet.type === "spin" && S.spin && S.spin.offer.includes(v)) sheet.sel = v; },
  spingold: () => { if (!spinGoldAvailable()) return; S.gold += SPIN_GOLD; for (const snap of planBackups()) snap.gold += SPIN_GOLD; toast(`+${SPIN_GOLD} gold.`); endSpin(); },
  wallbuy: v => { const n = Math.max(1, Math.min(+v || 1, wallLimit(ctNow()) - S.walls.length, Math.floor(avail() / WALL_COST))); if (S.walls.length >= wallLimit(ctNow()) || avail() < WALL_COST) return; const ids = [];
    for (let i = 0; i < n; i++) { S.gold -= WALL_COST; const id = "w" + idc++; S.walls.push({ id, dir: "h", boughtDay: planDayTag() }); ids.push(id); }
    sel = ids.shift(); PLACE_Q = ids; sheet = null; toast(n > 1 ? `${n} walls built. Tap a glowing tile for each one in turn.` : "Wall built. Tap a glowing tile to place it. Tap it afterwards to turn it."); },
  wn: v => { sheet.wn = Math.max(1, (sheet.wn || 1) + +v); },
  wbuild: () => { if (S.locked) return; sel = null; psel = null; sheet = null; WALL_BUILD = { dir: "h" }; toast(`Tap tiles in your field to build walls, ${WALL_COST} gold each.`); },
  wpick: () => {
    if (armyLocked() || sealPending()) return;
    sheet = sel = PSELL = psel = null;
    WALL_BUILD = { sell: true };
    home();
  },
  psell: id => { PSELL = id; }, // the map strip's Sell: the first tap asks, the second (Sure?) sells
  pswitch: () => { const other = sharedTileSelection(psel); if (other) { sel = PSELL = null; psel = other; } },
  wturn: () => { if (WALL_BUILD) WALL_BUILD.dir = WALL_BUILD.dir === "h" ? "v" : "h"; },
  wdone: () => { WALL_BUILD = null; sheet = { type: "castle", tab: "traps", grp: "base" }; },
  wrot: id => { const w = findWall(id), k = placedAt(id), nd = w.dir === "h" ? "v" : "h"; if (k) { const [r, c] = k.split(",").map(Number); if (!wallFree(r, c, nd, id)) { toast("It doesn't fit that way round."); return; } } w.dir = nd; },
  tsell: id => { const t = findTrap(id); if (armyLocked() || !t) return; const full = isSameDayTrap(t), price = trapSellPrice(t), name = t.type === "tower" ? UNITS[towerKey(t)].name : TRAPS[t.type].name; setMapTile(id, null); S.traps = S.traps.filter(x => x.id !== id); S.gold += price; if (!sheet || sheet.type !== "castle") sheet = null; toast(`${name} ${full ? "refunded" : "sold"} (+${price}g).`); },
  tup: (id, to) => { const t = findTrap(id); if (!t || t.type !== "tower" || S.locked) return; const up = TOWER_UP[towerKey(t)]; if (!up || !up.to.includes(to) || avail() < up.cost || ctNow() < up.tier) return; S.gold -= up.cost; t.tk = to; const tag = planDayTag(); t.todaySpent = (t.todayDay === tag ? (t.todaySpent || 0) : 0) + up.cost; t.todayDay = tag; toast(`${UNITS[to].name} built.`); },
  wsell: id => { const w = findWall(id); if (!w || armyLocked() || sealPending()) return; const full = isSameDayWall(w), price = wallSellPrice(w); const k = placedAt(id); if (k) delete S.place[k]; S.walls = S.walls.filter(x => x.id !== id); S.gold += price; sheet = psel = PSELL = null; toast(full ? `Wall refunded (+${price}g).` : `Wall sold (+${price}g).`); },
  shellat: v => { if (!S.locked) S.shellAt = Math.max(1, Math.min(10, (S.shellAt || 2) + +v)); },
  ibuy: k => { if (S.locked) return; const it = ITEMS[k]; if (!it || ownsHeroItem(S, k) || S.items.length >= ITEM_SLOTS || avail() < buyCost(k)) return; const paid = buyCost(k); S.gold -= paid; S.items.push(k); S.itemBought = S.itemBought || {}; S.itemBought[k] = { day: planDayTag(), paid }; toast(`${it.name} bought.`); },
  hitem: k => { sheet.hit = sheet.hit === k ? null : k; }, // hero screen: show (or hide) an item's details
  isell: k => {
    const it = ITEMS[k]; if (S.locked || !it || !ownsHeroItem(S, k)) return;
    const full = itemBoughtToday(k), refund = itemRefund(k);
    const returned = S.rapierPack && S.rapierPack !== k ? S.rapierPack : null;
    if (returned) S.items[S.items.indexOf(k)] = returned;
    else S.items = S.items.filter(x => x !== k);
    delete S.rapierPack;
    if (S.itemBought) delete S.itemBought[k];
    S.gold += refund;
    toast(`${it.name} ${full ? "refunded" : "sold"} (+${refund}g).${returned ? " " + ITEMS[returned].name + " equipped." : ""}`);
  },
  bset: (v, k) => { if (!canBanner()) { toast("Banners are designed on Day 1."); return; }
    if (v === "em" && k === "gpenis" && !canUseGoldenPenis()) return;
    if (v === "c1") {
      if (gameMode !== "friends") { if (takenColours()[k]) { toast("That colour belongs to " + takenColours()[k] + "."); return; } S.banner = { ...(S.banner || defaultBanner()), c1: k === YOU_COLOR ? null : k }; return; }
      if (!inLobby()) { toast("Team colours are fixed once the war begins."); return; }
      const who = takenColours()[k]; if (who) { toast(`${TEAM_COLOR_NAMES[k] || "That colour"} is taken by ${who}.`); return; }
      S.banner = { ...(S.banner || defaultBanner()), c1: k }; MY_COLOR = k; save(); renderLobby(); return; }
    S.banner = { ...(S.banner || defaultBanner()), [v]: k === "seat" ? null : k }; },
  pleave: () => { S.pactAsk = currentPartners().join("|"); },
  pleaveyes: async () => {
    const partners = currentPartners();
    if (!partners.length || S.pactAsk !== partners.join("|")) return;
    S.pactAsk = null;
    if (isLive()) {
      const res = await DS.diplomacy({ action: "leave", partners, day: planDayKey() });
      if (!res || res.status !== "left") return;
    } else {
      S.leftPairs = [...new Set([...(S.leftPairs || []), ...partners.map(id => [id, "you"].sort().join("|"))])];
      S.pairs = pairsAfterDepartures(S.pairs || [], ["you"]);
      S.livePacts = livePactsNow().map(p => remainingPact(p, ["you"])).filter(p => p.members.length > 1);
      S.liveDip = liveDiplomacy().filter(d => !(d.visibleTo || []).includes("you"));
    }
    S.pactAct = {}; S.pactMode = {}; S.pactTaunt = {};
    syncBetrayTargets();
    toast("Alliance left. You can join another before battle.");
  },
  backinvite: async (target, partner) => {
    const targets = betrayLockedTargets(), trio = currentPartners();
    if (targets.length !== 1 || targets[0] !== target || trio.length !== 2 || !trio.includes(partner) || target === partner) return;
    if (isLive()) {
      const reply = await DS.diplomacy({ action: "inviteBacking", target, partner, day: planDayKey(), war: LIVE.config.war || 1 });
      if (!reply) return;
      toast(reply.status === "accepted" ? "Your ally agreed to stay with you." : "Private invitation sent.");
    } else {
      S.liveDip = liveDiplomacy().concat({ type: "backing", id: "practice-backing", inviter: "you", target, partner,
        status: "accepted", visibleTo: ["you", partner], public: false });
      toast("Your ally agreed to stay with you.");
    }
  },
  backreply: async (action, invitationId) => {
    // Dismiss only in the recipient’s private state. The shared invitation stays open.
    if (action === "ignoreBacking") {
      if (!pendingBacking().some(d => d.id === invitationId)) return;
      S.ignoredBacking = [...(S.ignoredBacking || []), invitationId];
      if (isLive()) queueSave(true);
      toast("Invitation ignored.");
      return;
    }
    if (isLive()) {
      const reply = await DS.diplomacy({ action, invitationId, day: planDayKey(), war: LIVE.config.war || 1 });
      if (!reply) return;
    } else if (action === "withdrawBacking") {
      S.liveDip = liveDiplomacy().filter(d => d.id !== invitationId);
    }
    toast(action === "acceptBacking" ? "Support agreed. Your orders are unchanged." : "Agreement withdrawn.");
  },
  pbetrayopen: () => { ensureDip(); S.pactAsk = null; const ids = carriedPartners(); if (!ids.length) return; S.pactTime = normBetrayTime(S.pactTime); ids.forEach((id, i) => { S.pactAct[id] = i === 0 ? "betray" : "keep"; if (i === 0) S.pactMode[id] = S.pactMode[id] || "base"; else delete S.pactMode[id]; }); S.tgtOk = true; syncBetrayTargets(); },
  ptime: v => { ensureDip(); S.pactTime = normBetrayTime(v); },
  pbetraycancel: () => { ensureDip(); S.pactAsk = null; carriedPartners().forEach(id => { S.pactAct[id] = "keep"; delete S.pactMode[id]; delete S.pactTaunt[id]; }); syncBetrayTargets(); },
  pbtgt: v => { ensureDip(); S.pactAsk = null; const ids = carriedPartners(); if (!ids.length) return;
    const prevTaunt = ids.map(id => (S.pactTaunt || {})[id]).find(Boolean) || "";
    if (v === "both") {
      ids.forEach(id => { S.pactAct[id] = "betray"; S.pactMode[id] = "base"; if (prevTaunt) S.pactTaunt[id] = prevTaunt; });
    } else if (ids.includes(v)) {
      ids.forEach(id => { S.pactAct[id] = id === v ? "betray" : "keep"; if (id === v) { S.pactMode[id] = S.pactMode[id] || "base"; if (prevTaunt && !S.pactTaunt[id]) S.pactTaunt[id] = prevTaunt; } else { delete S.pactMode[id]; } });
    }
    S.tgtOk = true; syncBetrayTargets(); },
  pall: v => { ensureDip(); S.pactAsk = null; if (v === "on") { carriedPartners().forEach(id => { S.pactAct[id] = "betray"; S.pactMode[id] = "base"; }); S.tgtOk = true; } else { carriedPartners().forEach(id => { S.pactAct[id] = "keep"; delete S.pactMode[id]; }); } syncBetrayTargets(); }, // betray both allied bases
  pmode: (v, k) => { ensureDip(); if (v !== "base" && v !== "hero") return; S.pactAct[k] = "betray"; S.pactMode[k] = v;
    if (v === "hero") carriedPartners().forEach(id => { if (id !== k && S.pactAct[id] === "betray") { S.pactAct[id] = "keep"; delete S.pactMode[id]; } });
    S.tgtOk = true; syncBetrayTargets(); },
  pactno: () => { S.pactAsk = null; },
  bcopy: () => { const t = window.__bcheck || ""; try { navigator.clipboard.writeText(t).then(() => toast("Copied. Paste it into your message."), () => toast("Couldn't copy. Take a screenshot instead.")); } catch (e) { toast("Couldn't copy. Take a screenshot instead."); } },
  gpage: v => { sheet.pg = (sheet.pg || 0) + (+v); },
  gch: v => { const first = S && S.ob === 1, list = guidePages("book").filter(p => !first || p.ch === "basics"); sheet.pg = Math.max(0, list.findIndex(p => p.ch === v)); },
  rep: () => { reportBack = isLive() ? latestBattleKey() : (LASTP ? "practice" : null); open("report", reportBack || undefined); },
  dayrep: v => { openReportFor(v); },
  rwatch: id => watchReport(id, "play"),
  rreelm: id => watchReport(id, "reel"),
  rult: (id, pid) => { if (replay) jumpToUltimate(pid); else watchReport(id, { cast: pid }); },
  rshare: v => { shareDay(v); return false; },
  rsb: () => { sheet.sb = !sheet.sb; }, rday: v => { sheet.id = v; sheet.insp = null; }, rinsp: v => { sheet = { ...sheet, insp: v }; }, rinspx: () => { sheet = { ...sheet, insp: null }; },
  rclose: () => { reportBack = null; sheet = null; if (typeof WAR_VIEW !== "undefined" && WAR_VIEW && !WAR_REEL) { endPrevView(); return; } if (typeof finishHeldRollover === "function") finishHeldRollover(); }, // the finished war's day 7 report goes on to the war results
  stance: v => { S.stance = v; },
  formation: () => { S.formation = S.formation === false; },
  heading: v => { S.strategy.heading = v; },
  zfront: v => { if (FRONT_PLANS.includes(v)) S.strategy.front = v; },
  ztemper: v => { if (TEMPERS.includes(v)) S.strategy.temper = v; },
  zlane: v => { if (["top", "mid", "bot"].includes(v)) { S.strategy = S.strategy || {}; S.strategy.lane = v; } },
  aplan: v => { if (ARMY_PLANS.includes(v)) S.strategy.plan = v; }, fback: v => { if (FALL_BACKS.includes(v)) S.strategy.fallback = v; },
  hillfirst: () => { S.strategy.heading = S.strategy.heading === "centre" ? "castle" : "centre"; },
  gtoggle: (_, k) => { sheet.gopen = sheet.gopen === k ? null : k; },
  heropick: () => { showHeroPick(null); },
  dippropose: async (_, k) => { ensureDip(); const r = RIVALS.find(x => x.id === k); if (!r) return;
    if (isLive() && window.DS && DS.diplomacy) {
      const res = await DS.diplomacy({ action: "propose", targetUid: k });
      if (!res) return;
      if (res.status === "accepted") { (res.members || []).forEach(id => { S.lists.hostile = S.lists.hostile.filter(x => x !== id); }); toast(`Alliance formed with ${r.name} for tonight's battle!`); }
      else if (res.status === "declined") toast(`${r.name} declined your alliance proposal.`);
      else toast(`Alliance proposal sent to ${r.name}.`);
      return;
    }
    // Practice mode: instant live bot house evaluation
    const me = "you", myG = allyGroup(me, allyPairsWithLive()), theirG = allyGroup(k, allyPairsWithLive());
    if (myG.includes(k)) { toast("You are already allied."); return; }
    if (myG.length + theirG.length > BLOC_MAX) { toast(`An alliance holds at most ${BLOC_MAX} lords.`); return; }
    if ((S.feuds || []).some(f => { const [a, b] = f.split("|"); return (myG.includes(a) && theirG.includes(b)) || (myG.includes(b) && theirG.includes(a)); })) { toast("Bad blood after a betrayal: you can never ally again."); return; }
    const ok = theirG.every(uid => { const t = botTerms(uid, me); return t.mode !== "refuse"; });
    if (!ok) { toast(`${r.name} declined your proposal.`); return; }
    const members = [...new Set([...myG, ...theirG])].sort(), pairs = [];
    for (let i = 0; i < members.length; i++) for (let j = i + 1; j < members.length; j++) pairs.push([members[i], members[j]].sort().join("|"));
    S.livePacts = (S.livePacts || []).concat([{ members, pairs, transfers: [] }]);
    members.forEach(id => { S.lists.hostile = S.lists.hostile.filter(x => x !== id); });
    toast(`Alliance formed with ${r.name} for tonight's battle!`); },
  dipact: async (v, k) => { ensureDip();
    if (isLive() && window.DS && DS.diplomacy) {
      const res = await DS.diplomacy({ action: v, proposalId: k });
      if (!res) return;
      if (res.status === "accepted") { (res.members || []).forEach(id => { S.lists.hostile = S.lists.hostile.filter(x => x !== id); }); toast("Alliance formed for tonight's battle!"); }
      else if (v === "approve") toast("Approved. Waiting for the rest of the alliance.");
      else if (v === "decline") toast("Proposal declined.");
      else if (v === "withdraw") toast("Proposal withdrawn.");
    } },
  invite: (_, k) => { ensureDip(); if (S.offers[k]) return; if (carriedPartners().includes(k)) { toast("You are already allied."); return; }
    const me = allyLords().me, grp = allyGroup(k).filter(x => x !== me && !S.offers[x]), mine = allyGroup(me).filter(x => x !== me); // inviting one member of an alliance invites them all
    if (allyGroup(k).length + allyGroup(me).length > BLOC_MAX) { toast(`An alliance holds at most ${BLOC_MAX} lords.`); return; }
    if (Object.keys(S.offers).length + grp.length > MAX_INVITES) { toast(grp.length > 1 ? "Joining their alliance needs an invitation to each member, and only 2 can be open at once." : "Only 2 invitations can be open at once."); return; }
    grp.forEach(x => { S.offers[x] = { gold: 0, day: planDayKey() }; }); if (sheet && sheet.type === "orders") sheet.tab = "alliances";
    const nmOf = x => (RIVALS.find(r => r.id === x) || {}).name || "your ally";
    toast(grp.length > 1 ? `Invitations drafted to ${grp.map(nmOf).join(" and ")}: every member of their alliance must agree.` : mine.length ? `Invitation drafted. Your ally ${mine.map(nmOf).join(" and ")} must invite them too.` : "Invitation drafted."); },
  uninvite: (_, k) => { const o = S.offers[k]; if (o && o.day === planDayKey()) delete S.offers[k]; },
  ireply: (v, k) => { ensureDip(); S.replies[k] = v; if (!isLive()) { if (v === "reject") S.declined[k] = true; else delete S.declined[k]; }
    toast(v === "accept" ? "Accepted. You ally at the start of tonight's battle." : "Declined."); if (sheet && sheet.type === "invites" && !pendingInvites().length) sheet = null; },
  idismiss: () => { sheet = null; },
  opentoday: () => { S.phase = "orders"; sel = null; ensureDip(); sheet = { type: "orders", grp: "ord", tab: "contracts" }; },
  twistpop: () => { TWIST_POP = !TWIST_POP; if (S) { S.twSeen = planDayKey(); if (typeof mercOpen === "function" && mercOpen()) S.mercSeen = mercSeenKey(); } },
  sealgo: v => {
    sel = null;
    if (v === "map") { S.phase = "muster"; sheet = null; return; }
    const visit = (type, extras = {}) => {
      if (sheet?.type === "seal") openSheet(type, extras);
      else sheet = { type, ...extras };
    };
    if (["strategy", "contracts", "alliances", "rituals"].includes(v)) {
      S.phase = "orders"; ensureDip(); visit("orders", { grp: v === "alliances" ? "alli" : "ord", tab: v });
    } else if (v === "hero") visit("champ", { id: "champ" });
    else if (v === "deploy" || v === "recruit") { S.phase = "muster"; visit("castle", { tab: v === "deploy" ? "deployment" : "recruit", grp: "army" }); }
    else if (v === "castle") visit("castle", { tab: "keep", grp: "base" });
    else if (v === "camp") { if (S && typeof mercOpen === "function" && mercOpen()) S.mercSeen = mercSeenKey(); visit("camp", { tab: "mercs" }); }
  },
  placepiece: v => {
    if (S.locked || isLive() && LIVE.readOnly) return;
    const id = unplaced().find(p => v === "hero" ? p === "champ" : p !== "champ" && !findUnit(p));
    if (id) { S.phase = "muster"; WALL_BUILD = null; A.move(id); }
  },
  cxpick: v => { if (S.locked || (isLive() && LIVE.readOnly)) return; S.contract = v && myOffers().includes(v) ? v : null; if (S.contract) toast("Contract taken. Seal your orders to keep it."); },
  opencamp: () => { if (typeof markTavernOpenSeen === "function") markTavernOpenSeen(); if (S && typeof mercOpen === "function" && mercOpen()) S.mercSeen = mercSeenKey(); sel = null; sheet = { type: "camp", tab: "betting" }; },
  openbounties: () => { TWIST_POP = false; if (typeof markTavernOpenSeen === "function") markTavernOpenSeen(); sel = null; sheet = { type: "camp", tab: "bounties" }; },
  openmercs: () => { TWIST_POP = false; if (typeof markTavernOpenSeen === "function") markTavernOpenSeen(); if (S && typeof mercOpen === "function" && mercOpen()) S.mercSeen = mercSeenKey(); sel = null; sheet = { type: "camp", tab: "mercs" }; },
  santafocus: () => { if (typeof markSantaEventSeen === "function") markSantaEventSeen(); sel = null; sheet = null; psel = { t: "santa" }; const z = Math.max(cam.z, 1.35); camTarget = { x: MID - vw / 2 / z, y: MID - vh * .45 / z, z }; },
  tvtab: v => { if (sheet && sheet.type === "camp") { sheet.tab = v === "mercs" ? "mercs" : v === "bounties" ? "bounties" : "betting"; sheet.news = false; sheet.btyConfirm = null; if (sheet.tab === "mercs" && S && typeof mercOpen === "function" && mercOpen()) S.mercSeen = mercSeenKey(); } },
  btypick: v => { if (sheet && sheet.type === "camp" && v) { sheet.btyPick = v; sheet.btyConfirm = null; } },
  btystep: v => {
    if (!sheet || sheet.type !== "camp") return;
    const cur = bountyDraftGold(), room = Math.min(BOUNTY_BOARD_MAX, avail());
    const next = Math.max(BOUNTY_BOARD_MIN, Math.min(BOUNTY_BOARD_MAX, cur + BOUNTY_BOARD_STEP * Math.sign(+v)));
    if (next > cur && next > room) { toast(cur >= BOUNTY_BOARD_MAX ? `Max ${BOUNTY_BOARD_MAX}g per posting.` : "Not enough free gold."); return; }
    sheet.btyGold = next; sheet.btyConfirm = null;
  },
  btycancel: () => { if (sheet && sheet.type === "camp") sheet.btyConfirm = null; },
  btysubmit: async v => {
    if (!sheet || sheet.type !== "camp" || !v || (typeof mercDayNo === "function" && mercDayNo() >= 7)) return;
    if (isLive() && LIVE.readOnly) return;
    const meId = isLive() ? LIVE.uid : "you";
    if (v === meId) { toast("You can't place a bounty on your own castle."); return; }
    const amt = Math.min(BOUNTY_BOARD_MAX, Math.floor(bountyDraftGold() / BOUNTY_BOARD_STEP) * BOUNTY_BOARD_STEP);
    if (amt < BOUNTY_BOARD_MIN || amt > avail()) { toast("Not enough free gold."); return; }
    if (!sheet.btyConfirm || sheet.btyConfirm.pid !== v || sheet.btyConfirm.gold !== amt) {
      sheet.btyConfirm = { pid: v, gold: amt };
      return;
    }
    sheet.btyConfirm = null;
    const today = planDayKey();
    if (isLive()) {
      sheet.btyBusy = true; render();
      const res = window.DS && DS.placeBounty ? await DS.placeBounty(v, amt) : null;
      if (sheet && sheet.type === "camp") sheet.btyBusy = false;
      if (res && res.ok) {
        S.gold = Math.max(0, S.gold - amt);
        keepBountyOnReset(amt);
        S.bounties = S.bounties || {};
        S.bounties.myPending = S.bounties.myPending || {};
        S.bounties.myPending[today] = S.bounties.myPending[today] || {};
        S.bounties.myPending[today][v] = (S.bounties.myPending[today][v] || 0) + amt;
        toast(`Anonymous ${amt}g bounty posted for tomorrow.`);
      }
      render();
      return;
    }
    S.gold = Math.max(0, S.gold - amt);
    keepBountyOnReset(amt);
    S.bounties = S.bounties || { active: {}, added: {}, pending: {}, myPending: {} };
    S.bounties.pending = S.bounties.pending || {};
    S.bounties.pending[v] = (S.bounties.pending[v] || 0) + amt;
    S.bounties.myPending = S.bounties.myPending || {};
    S.bounties.myPending[today] = S.bounties.myPending[today] || {};
    S.bounties.myPending[today][v] = (S.bounties.myPending[today][v] || 0) + amt;
    toast(`Anonymous ${amt}g bounty posted — announced next planning phase.`);
  },
  bmkt: v => { if (sheet && sheet.type === "camp" && BET_MARKETS[v]) sheet.bm = v; },
  bpick: (v, k) => { if (sheet && sheet.type === "camp" && BET_MARKETS[k] && v) { (sheet.bpick || (sheet.bpick = {}))[k] = v; } },
  bstep: (v, k) => {
    if (!sheet || sheet.type !== "camp" || !BET_MARKETS[k]) return;
    const cur = betDraftStake(k), active = myBets()[k];
    const room = Math.min(BET_MAX, avail() + (active ? active.gold : 0));
    const next = Math.max(BET_STEP, Math.min(BET_MAX, cur + BET_STEP * Math.sign(+v)));
    if (next > cur && next > room) { toast(cur >= BET_MAX ? `Max wager is ${BET_MAX}g per market.` : "Not enough free gold."); return; }
    (sheet.betStake || (sheet.betStake = {}))[k] = next;
  },
  bsubmit: (v, k) => {
    if (S.locked || !BET_MARKETS[k] || !v || (typeof mercDayNo === "function" && mercDayNo() >= 7)) return;
    const meId = isLive() ? LIVE.uid : "you";
    if (k === "firstout" && v === meId) { toast("You can't bet on yourself to be knocked out first."); return; }
    const stake = Math.min(BET_MAX, Math.floor(betDraftStake(k) / BET_STEP) * BET_STEP);
    const cur = myBets()[k], room = avail() + (cur ? cur.gold : 0);
    if (stake < BET_STEP || stake > room) { toast("Not enough free gold."); return; }
    S.bets = S.bets || {};
    S.bets[k] = { pid: v, gold: stake, day: planDayKey() };
    toast(`Wager placed: ${stake}g.`);
  },
  bclear: v => {
    if (S.locked || !BET_MARKETS[v]) return;
    if (S.bets) delete S.bets[v];
    if (sheet && sheet.betStake) delete sheet.betStake[v];
    toast("Wager cleared.");
  },
  mbid: (v, k) => { ensureDip(); const m = MERCS[k]; if (!m || mercWait(k) || !mercToday().open.includes(k)) return; const b = S.bids[k] && S.bids[k].day === planDayKey() ? S.bids[k].gold : 0, step = MERC_BID_STEP;
    const lo = mercMin(k), next = +v > 0 ? (b ? b + step : lo) : (b - step < lo ? 0 : b - step);
    const moved = next ? myBids().filter(([id]) => id !== k) : [], freed = moved.reduce((a, [, x]) => a + x.gold, 0); // one group a day: a new bid replaces the old one
    if (next - b > avail() + freed) { toast("Not enough gold."); return; }
    if (moved.length) { moved.forEach(([id]) => delete S.bids[id]); toast(`Max bid moved to the ${m.name}: one group a day.`); }
    if (next) S.bids[k] = { gold: next, day: planDayKey() }; else delete S.bids[k]; },
  // headliner camp: + and - change your max bid (in MERC_BID_STEP steps from the group's minimum); reserved upfront until the auction resolves
  mstep: (v, k) => { if (!sheet || sheet.type !== "camp" || !MERCS[k]) return; const lo = mercMin(k), cur = mercDraft(k), next = Math.max(lo, cur + MERC_BID_STEP * Math.sign(+v)), room = avail() + bidsReserved();
    if (next > cur && next > room) { toast("Not enough gold."); return; } (sheet.bidDraft || (sheet.bidDraft = {}))[k] = next; },
  msubmit: (_, k) => { ensureDip(); const m = MERCS[k]; if (!m || mercWait(k) || !mercToday().open.includes(k)) return; const amt = mercDraft(k), b = S.bids[k] && S.bids[k].day === planDayKey() ? S.bids[k].gold : 0;
    const moved = myBids().filter(([id]) => id !== k), freed = moved.reduce((a, [, x]) => a + x.gold, 0);
    if (amt - b > avail() + freed) { toast("Not enough gold."); return; }
    if (moved.length) { moved.forEach(([id]) => delete S.bids[id]); toast(`Max bid moved to the ${m.name}: one group a day.`); } else toast(b ? `Max bid changed to ${amt}g.` : `Max bid of ${amt}g set aside.`);
    S.bids[k] = { gold: amt, day: planDayKey() }; },
  mpick: v => { if (sheet && sheet.type === "camp" && MERCS[v]) sheet.pick = v; },
  mclear: (_, k) => { ensureDip(); delete S.bids[k]; if (sheet && sheet.bidDraft) delete sheet.bidDraft[k]; },
  topen: (_, k) => { S.terms[k].mode = S.terms[k].mode === "refuse" ? "accept" : "refuse"; },
  tbet: (_, k) => { S.terms[k].mode = S.terms[k].mode === "betray" ? "accept" : "betray"; },
  pup: v => { const i = +v; [S.prio[i - 1], S.prio[i]] = [S.prio[i], S.prio[i - 1]]; },
  pdown: v => { const i = +v; [S.prio[i + 1], S.prio[i]] = [S.prio[i], S.prio[i + 1]]; },
  radd: () => { if (opUsed() < OP_MAX) S.rules.push({ if: IFS[1], then: THENS[1] }); },
  rdel: v => { S.rules.splice(+v, 1); },
  abil: v => { sheet.ab = v; },
  tnode: v => { sheet.tn = v; },
  rtip: v => { sheet.rtip = sheet.rtip === v ? null : v; },
  tinfo: v => { sheet.tinfo = sheet.tinfo === v ? null : v; },
  tlearn: v => { const [bi, i] = v.split(".").map(Number); TREE_NAME_CLS = S.cls; if (bi === 3) { if (!S.locked && treeCanLearnBase(S.tree, level())) { S.tree.base = (S.tree.base | 0) + 1; sheet.tn = v; } return; } if (!S.locked && treeCanLearn(S.tree, TREE_BKEY[bi], i, level())) { S.tree[TREE_BKEY[bi]][i]++; sheet.tn = v; } },
  gsel: v => { sheet.gear = v; },
  rvopen: v => { sheet.rv = sheet.rv === v ? null : v; },
  rvset: (v, k) => { ensureDip(); const lk = typeof betrayLockedTargets === "function" ? betrayLockedTargets() : []; if (v === "hostile" && S.lists.hostile.includes(k)) { if (!lk.includes(k)) { S.lists.hostile = [...lk, k, ...S.lists.hostile.filter(x => !lk.includes(x) && x !== k)]; S.tgtOk = true; toast("Main target set."); } return; } A.lmove(v, k); },
  phase: v => { S.phase = v; sel = null; sheet = null; if (v === "orders") { ensureDip(); open("orders"); } },
  tgtkeep: () => { if (S.locked) return; S.tgtOk = true; toast("Targets kept for today."); },
  lmove: (v, k) => { ensureDip(); S.tgtOk = true; const lk = typeof betrayLockedTargets === "function" ? betrayLockedTargets() : []; if (v !== "hostile" && lk.includes(k)) { toast("Cancel the betrayal in Alliances to unlock this target slot."); return; } if (v === "hostile" && allyShielded(k)) { toast(livePactPartners().includes(k) ? `${tgtName(k)} is joining your alliance tonight.` : `${tgtName(k)} is your ally. Set the pact to Betray in Alliances to target them.`); return; } if (v === "hostile" && !S.lists.hostile.includes(k) && S.lists.hostile.length >= pickMax()) { toast(`You can pick up to ${PICK_MAX} targets a day.`); return; } ["hostile", "neutral"].forEach(l => { S.lists[l] = S.lists[l].filter(x => x !== k); }); if (PICK_ROLES[k] && v !== "hostile") return; S.lists[v === "hostile" ? "hostile" : "neutral"].push(k); syncBetrayTargets(); }, // a general role is only ever on the attack list
  lup: (_, k) => { const L = S.lists.hostile, lk = typeof betrayLockedTargets === "function" ? betrayLockedTargets().length : 0, i = L.indexOf(k); if (i > lk) { [L[i - 1], L[i]] = [L[i], L[i - 1]]; S.tgtOk = true; } },
  ldown: (_, k) => { const L = S.lists.hostile, lk = typeof betrayLockedTargets === "function" ? betrayLockedTargets().length : 0, i = L.indexOf(k); if (i >= lk && i < L.length - 1) { [L[i + 1], L[i]] = [L[i], L[i + 1]]; S.tgtOk = true; } },
  preset: v => { ensureDip(); const lk = typeof betrayLockedTargets === "function" ? betrayLockedTargets() : []; const pick = RIVALS.filter(r => sideOf(r) === v).sort((a, b) => Math.hypot(a.pos[0] - CASTLE[0], a.pos[1] - CASTLE[1]) - Math.hypot(b.pos[0] - CASTLE[0], b.pos[1] - CASTLE[1]))[0];
    if (!pick) return; S.lists.neutral = S.lists.neutral.filter(x => x !== pick.id);
    S.lists.hostile = [...lk, ...(lk.includes(pick.id) ? [] : [pick.id]), ...S.lists.hostile.filter(x => !lk.includes(x) && x !== pick.id)].slice(0, pickMax()); S.tgtOk = true; toast(`Main attack: ${pick.name}.`); },
  term: (v, k) => { S.terms[k].mode = v; },
  uorder: (v, k) => { if (v === "army") delete S.uorders[k]; else S.uorders[k] = v; sheet = null; },
  seal: () => { const issue = formationIssue(); if (issue) { toast(issue); return; } if (!targetsReady()) { toast("Pick at least one target first (Strategy)."); return; } sel = null; if (isLive()) return sealLiveOrders(); S.locked = true; noteSealed(); },
  unseal: () => { S.locked = false; },
  copy: () => { const txt = planJSON(); try { navigator.clipboard.writeText(txt).then(() => toast("Plan copied."), selectPlan); } catch (e) { selectPlan(); } },
  reset: () => { if (isLive()) return; S = freshState(); sanitizePlace(); ensureDip(); ensureDaySnap(true); sel = null; sheet = null; toast("Back to the example setup."); },
  fbcompose: () => { if (!sheet || sheet.type !== "feedback") return; sheet.compose = !sheet.compose; },
  fbsubmit: async () => {
    if (!sheet || sheet.type !== "feedback" || !window.DS || typeof DS.addFeedback !== "function") return;
    const tEl = document.getElementById("fb-title"), bEl = document.getElementById("fb-body");
    const title = tEl ? tEl.value : FB_DRAFT.title, body = bEl ? bEl.value : FB_DRAFT.body;
    if (document.activeElement && document.activeElement.dataset && document.activeElement.dataset.fbInput) document.activeElement.blur();
    const ok = await DS.addFeedback(fbKind(), title, body);
    if (ok) { FB_DRAFT.title = ""; FB_DRAFT.body = ""; if (sheet && sheet.type === "feedback") { sheet.compose = false; render(); } }
  },
  fbvote: v => { if (window.DS && typeof DS.voteFeedback === "function") DS.voteFeedback(v); },
  fbmanage: v => {
    if (!sheet || sheet.type !== "feedback") return;
    sheet.delConfirm = null;
    if (sheet.manage === v) { sheet.manage = null; FB_DRAFT.noteId = null; FB_DRAFT.noteText = ""; }
    else {
      sheet.manage = v;
      const it = window.DS && DS.feedback && (DS.feedback.items || []).find(x => x.id === v);
      FB_DRAFT.noteId = v; FB_DRAFT.noteText = (it && it.adminNote) || "";
    }
  },
  fbstatus: (v, k) => { if (window.DS && typeof DS.updateFeedback === "function") DS.updateFeedback(v, { status: k }); },
  fbnotesave: async v => {
    if (!window.DS || typeof DS.updateFeedback !== "function") return;
    const nEl = document.getElementById("fb-note");
    const note = nEl ? nEl.value : FB_DRAFT.noteText;
    if (document.activeElement && document.activeElement.dataset && document.activeElement.dataset.fbInput) document.activeElement.blur();
    const ok = await DS.updateFeedback(v, { adminNote: note });
    if (ok) { toast("Note saved."); render(); }
  },
  fbdel: async v => {
    if (!sheet || sheet.type !== "feedback" || !window.DS || typeof DS.deleteFeedback !== "function") return;
    if (sheet.delConfirm !== v) { sheet.delConfirm = v; return; }
    sheet.delConfirm = null;
    const ok = await DS.deleteFeedback(v);
    if (ok && sheet && sheet.type === "feedback" && sheet.manage === v) { sheet.manage = null; render(); }
  },
  fbshare: () => {
    if (!sheet || sheet.type !== "feedback") return;
    const kind = fbKind(), meta = FB_META[kind], url = fbShareURL(kind);
    const copy = () => {
      const fb = () => toast("Copy this link: " + url);
      try { navigator.clipboard.writeText(url).then(() => toast(`${meta.title} link copied.`), fb); } catch (e) { fb(); }
    };
    if (navigator.share) {
      navigator.share({ title: `Daily Siege — ${meta.title}`, url }).catch(e => { if (!e || e.name !== "AbortError") copy(); });
    } else copy();
    return false;
  },
  fbsignin: () => {
    try { localStorage.setItem("ds.board", (FB_META[fbKind()] || FB_META.idea).tab); } catch (e) {}
    open("game");
  },
  fbretry: () => { if (window.DS && typeof DS.retryFeedback === "function") DS.retryFeedback(); },
  admtab: tab => adminList(tab),
  admback: () => adminBack(),
  admrefresh: () => adminLoad(),
  admfilter: filter => adminLoad({ filter, page: 0 }),
  admsearch: () => adminLoad({ query: sheet.search || "", page: 0 }),
  admpage: n => adminLoad({ page: +n }),
  admwar: id => adminInspect(id),
  admpanel: panel => { sheet.panel = panel; adminScroll(0); },
  admcontacts: () => adminLoad({ contacts: !sheet.data?.contacts }),
  admend: id => adminReviewWar("end", id),
  admdel: id => adminReviewWar("deleteGroup", id),
  admconfirmwar: id => adminConfirmWar(id),
  admnew: () => adminEdit(),
  admeditann: id => adminEdit(id),
  admdupann: id => adminEdit(id, true),
  admview: id => adminView(id, "view"),
  admreview: (id, action) => adminView(id, action),
  admconfirmann: () => adminConfirmNotice(),
  admclearimg: () => { sheet.draft.image = ""; },
  admstep: () => adminStep(),
  admsavedraft: () => adminSubmit(true),
  admsaveann: () => adminSubmit(false),
  admbalrefresh: () => admBalLoad(),
  admbalcat: v => { if (sheet?.tab === "balance") { sheet.balCat = v; sheet.balItem = ""; adminScroll(0); } },
  admbalcls: v => { if (sheet?.tab === "balance") { sheet.balCls = v; sheet.balNode = "0.0"; adminScroll(0); } },
  admbalnode: v => { if (sheet?.tab === "balance") { sheet.balNode = v; } },
  admbalitem: v => { if (sheet?.tab === "balance") { sheet.balItem = v; adminScroll(0); } },
  admbalview: v => { if (sheet?.tab === "balance") { sheet.balView = v; sheet.error = ""; if (v === "json") sheet.balJsonText = JSON.stringify(validateBalanceOverrides(sheet.balDraft || {}).clean, null, 2); adminScroll(0); } },
  admbalreset1: v => { if (sheet?.tab === "balance" && sheet.balDraft) { delete sheet.balDraft[v]; if (DS.localBalancePreview) applyBalanceOverrides(validateBalanceOverrides(sheet.balDraft).clean); } },
  admbalresetall: () => admBalResetAll(),
  admbalpreview: () => admBalTogglePreview(),
  admbalpublish: () => admBalPublish(),
  admevrefresh: () => admEvLoad(),
  admevtoggle: v => admEvToggleQuick(v),
  admevedit: v => admEvEdit(v),
  admevnew: () => admEvNew(),
  admevdel: v => admEvDelete(v),
  admevlist: () => admEvCloseEdit(),
  admevclear: v => { if (sheet?.tab === "events" && sheet.evDraft?.[sheet.evEditId] && (v === "startDate" || v === "endDate")) { sheet.evDraft[sheet.evEditId][v] = ""; sheet.error = ""; } },
  admevdiscard: () => admEvDiscard(),
  admevsave: () => admEvSave(),
  admbalcopy: () => {
    const txt = JSON.stringify(validateBalanceOverrides(sheet?.balDraft || {}).clean, null, 2);
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(txt).then(() => toast("Copied JSON to clipboard.")).catch(() => toast("Select and copy the text box."));
    else toast("Select and copy the text box.");
  },
  admbalimport: () => {
    if (sheet?.tab !== "balance") return;
    try {
      const parsed = JSON.parse(sheet.balJsonText || "{}");
      const { clean, errors } = validateBalanceOverrides(parsed);
      if (errors.length) { toast(errors[0]); return; }
      sheet.balDraft = { ...clean };
      sheet.balView = "edit";
      toast(`Loaded ${Object.keys(clean).length} override(s) into draft.`);
    } catch { toast("Invalid JSON."); }
  },
  anncta: (v, k) => {
    if (k && typeof markCustomAnnSeen === "function") markCustomAnnSeen(k);
    if (v === "tavern") sheet = { type: "camp" };
    else if (v === "shop") sheet = { type: "castle", tab: "shop" };
    else if (v === "alli") sheet = { type: "orders", grp: "alli" };
    else if (v === "orders") sheet = { type: "orders", grp: "ord" };
    else if (v === "patch") sheet = { type: "patch" };
    else if (typeof v === "string" && /^patch:v\d+(?:\.\d+){1,3}$/.test(v)) {
      const ver = v.slice(6);
      sheet = { type: "patch", focusPatch: ver, highlightPatch: ver };
    } else sheet = null;
  },
  allytoggleplans: () => {
    if (!S) return;
    S.useAllyPlans = S.useAllyPlans === false ? true : false;
    toast(S.useAllyPlans ? "Allies' shared plans will be used in Rehearse." : "Allies' shared plans paused for Rehearse.");
  },
  allyshareplan: async () => {
    if (!window.DS || !DS.allianceBoard || !isLive()) return;
    const snap = mySnapshot();
    const hidden = new Set([...currentPartners(), ...Object.keys(snap.pbetray || {})]);
    const safe = { ...snap, targets: snap.targets.filter(id => !hidden.has(id)),
      pbetray: {}, betrayAll: false, breaks: [], offers: {}, replies: {}, terms: {}, bids: {}, bets: {} };
    delete safe.pbetrayTaunt;
    delete safe.sealedPlan;
    const units = (safe.pieces || []).filter(p => p.kind === "unit").length;
    const summary = `${CLASSES[safe.cls] ? CLASSES[safe.cls].name : safe.cls} · ${units} soldier${units === 1 ? "" : "s"} · ${safe.front || "assault"}`;
    const r = await DS.allianceBoard({ action: "sharePlan", plan: safe, summary });
    if (r && r.ok) toast("Battle plan shared with your allies for Rehearse.");
  },
  allypostnote: async () => {
    if (!window.DS || !DS.allianceBoard || !isLive()) return;
    const inp = document.getElementById("ally-note-in");
    const text = (inp ? inp.value : "").trim();
    if (!text) { toast("Write a message first."); return; }
    if (inp) inp.blur();
    const r = await DS.allianceBoard({ action: "postNote", text });
    if (r && r.ok) { if (inp) inp.value = ""; toast("Posted to Alliance Notice Board."); }
  },
  allydelpost: async v => {
    if (!window.DS || !DS.allianceBoard || !v) return;
    const r = await DS.allianceBoard({ action: "deletePost", postId: v });
    if (r && r.ok) toast("Removed from Alliance Notice Board.");
  },
};
function selectPlan() { const el = document.getElementById("plan"); if (!el) return; const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r); toast("Plan selected. Copy it from here."); }

document.addEventListener("click", e => {
  if (LIVE.stream) {
    // Playback handles its own bar clicks. Map camera and unit inspector buttons use ordinary actions.
    if (replay?.stream) {
      const b = e.target.closest(".zoom button, #rauto, #ud [data-act]");
      if (b && !b.disabled && ["zin", "zout", "zall", "zhome", "rauto", "dtip", "rfollow"].includes(b.dataset.act)) {
        A[b.dataset.act](b.dataset.v, b.dataset.k);
        updateInspector();
      } else if (replay.tip && !e.target.closest("#ud, #udtip")) {
        replay.tip = null;
        updateInspector();
      }
    }
    return;
  }
  if (TWIST_POP && !e.target.closest("#twistbtn")) { TWIST_POP = false; renderHint(); }
  if (e.target.id === "veil") { close(); return; }
  const b = e.target.closest("[data-act]"); if (!b || b.tagName === "SELECT" || b.disabled) return;
  const f = A[b.dataset.act]; if (!f) return;
  const before = sheet; f(b.dataset.v, b.dataset.k);
  // Back already restored the parent’s scroll and focus.
  if (b.dataset.act === "menuback") return;
  render(sheet === before && b.dataset.act !== "ctab");
});
// Native details toggles do not bubble. Keep the choice only for this visit to Orders.
document.addEventListener("toggle", e => {
  if (sheet?.type === "orders" && e.target.matches("#sheet .tgtfold")) sheet.targetsOpen = e.target.open;
}, true);
document.addEventListener("change", e => {
  if (LIVE.stream) return;
  if (typeof warInput === "function") warInput(e.target);
  if (e.target.matches("input[type=checkbox][data-war-field], input[type=text][data-war-field], select[data-war-field='modeId'], select[data-war-field='mapId']")) { render(); return; }
  const cb = e.target.closest("input[type=checkbox][data-act]"); if (cb) { const f = A[cb.dataset.act]; if (f && !S.locked) { f(cb.dataset.v, cb.dataset.k); render(); } return; }
  const s = e.target.closest("select[data-act]"); if (!s) return;
  const { act, v, k } = s.dataset;
  if (act === "pracmode" && typeof normModeId === "function") {
    const target = gameMode === "practice" ? S : PRACTICE_S;
    if (target) {
      const modes = typeof selectableModes === "function" ? selectableModes() : MODE_IDS;
      const picked = normModeId(s.value);
      const prevMode = target.pMode || "classic";
      target.pMode = modes.includes(picked) ? picked : (modes[0] || "classic");
      const maps = typeof selectableMapsForMode === "function" ? selectableMapsForMode(target.pMode) : mapsForMode(target.pMode);
      target.pMap = maps.includes(target.pMap) ? target.pMap : (maps[0] || validMapForMode(target.pMap, target.pMode));
      if (target.pMode !== prevMode && typeof modeEconomyFor === "function") {
        const untouchedDay1 = (gameMode === "practice" ? DAY : practiceDay()) === 1
          && !(target.owned && target.owned.length) && !(target.items && target.items.length)
          && !(target.walls && target.walls.length) && !(target.traps && target.traps.length)
          && (target.castle || 1) === 1;
        if (untouchedDay1) {
          const econ = modeEconomyFor("you", ["you", ...BOTS.map(b => b.id)], target.pMode);
          target.gold = Math.round(START_GOLD * econ.startMul);
        }
      }
      if (gameMode === "practice") {
        setupPractice();
        if (typeof allyPairsNow === "function" && target.lists && Array.isArray(target.lists.hostile)) {
          const mates = new Set(allyGroup("you"));
          target.lists.hostile = target.lists.hostile.filter(id => !mates.has(id));
        }
        sanitizePlace(); save(); home();
      }
    }
    render(); return;
  }
  if (act === "pracmap" && typeof validMapForMode === "function") {
    const target = gameMode === "practice" ? S : PRACTICE_S;
    if (target) {
      const maps = typeof selectableMapsForMode === "function" ? selectableMapsForMode(target.pMode) : mapsForMode(target.pMode);
      const picked = validMapForMode(s.value, target.pMode);
      target.pMap = maps.includes(picked) ? picked : (maps[0] || "classic");
      if (gameMode === "practice") { setupPractice(); sanitizePlace(); save(); home(); }
    }
    render(); return;
  }
  if (act === "wtime") waveTiming(+k, s.value);
  if (act === "trig") S.triggers[k] = s.value;
  if (act === "rif") S.rules[+v].if = s.value;
  if (act === "rthen") S.rules[+v].then = s.value;
  if (act === "twhen") S.terms[k].when = s.value;
  if (act === "tmode") S.terms[k].mode = s.value;
  if (act === "tmodeset") S.strategy.mode = s.value;
  if (act === "prioset") S.prio[+v] = s.value;
  if (act === "gprioset" && !S.locked) { const l = S.gprio[k].slice(); l[+v] = s.value; S.gprio[k] = cleanGprio({ ...S.gprio, [k]: l.filter(Boolean) })[k]; }
  if (act === "pactset") { ensureDip(); S.pactAct[k] = s.value; if (s.value === "keep") S.lists.hostile = S.lists.hostile.filter(x => x !== k); if (s.value === "betray") S.pactMode[k] = S.pactMode[k] || "base"; }
  if (act === "tmin") S.terms[k].min = +s.value;
  render();
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && sheet && !e.defaultPrevented && !heldSelect) sheetBack(); });
document.addEventListener("focusin", e => { if (e.target.matches(".wp-field textarea")) warInput(e.target); });
// drag the grip on an attack-list row to reorder lords
document.addEventListener("pointerdown", e => {
  const g = e.target.closest(".grip"); if (!g || S.locked) return; const li = g.closest("li.tgt"), ol = li && li.parentNode; if (!ol) return;
  e.preventDefault(); li.classList.add("drag");
  const move = ev => { for (const o of [...ol.children].filter(x => x !== li)) { const r = o.getBoundingClientRect(); if (ev.clientY < r.top + r.height / 2) { if (li.nextSibling !== o) ol.insertBefore(li, o); return; } } ol.appendChild(li); };
  const up = () => { document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up); document.removeEventListener("pointercancel", up); S.lists.hostile = [...ol.children].map(x => x.dataset.k).filter(Boolean); S.tgtOk = true; if (typeof syncBetrayTargets === "function") syncBetrayTargets(); render(); };
  document.addEventListener("pointermove", move); document.addEventListener("pointerup", up); document.addEventListener("pointercancel", up);
});
document.addEventListener("input", e => {
  if (LIVE.stream) return;
  if (typeof warInput === "function") warInput(e.target);
  if (e.target.id === "rscrub" && replay) {
    replay.vtime = +e.target.value;
    replay.time = replayTimelineAt(replay.res, replay.vtime).simT;
    updateReplayUI();
  }
  if (e.target.dataset && e.target.dataset.act === "ptaunt" && e.target.dataset.k && !S.locked) {
    S.pactTaunt = S.pactTaunt || {};
    const val = String(e.target.value || "").slice(0, 60);
    if (e.target.dataset.k === "both") carriedPartners().forEach(id => { S.pactTaunt[id] = val; });
    else S.pactTaunt[e.target.dataset.k] = val;
    save();
  }
  if (e.target.id === "mvol" && typeof MUSIC !== "undefined" && MUSIC.setVol) {
    MUSIC.setVol(e.target.value);
    const mute = document.querySelector('#paper [data-act="audiomute"]');
    if (mute) {
      const muted = MUSIC.get().muted;
      mute.textContent = muted ? "Unmute all" : "Mute all";
      mute.setAttribute("aria-pressed", String(muted));
      renderTop();
    }
    const v = document.getElementById("mvol-val"); if (v) v.textContent = e.target.value + "%";
  }
  if (e.target.id === "fb-title" && typeof FB_DRAFT !== "undefined") FB_DRAFT.title = e.target.value;
  if (e.target.id === "fb-body" && typeof FB_DRAFT !== "undefined") FB_DRAFT.body = e.target.value;
  if (e.target.id === "fb-note" && typeof FB_DRAFT !== "undefined") FB_DRAFT.noteText = e.target.value;
});

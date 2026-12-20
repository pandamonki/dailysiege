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
  menuback: () => {
    if (typeof sheetStack !== "undefined" && sheetStack.length) { sheet = sheetStack.pop(); render(false); return; }
    if (sheet && ["rival", "bcheck"].includes(sheet.type)) { close(); return; }
    if (menuOrigin === "title") sheet = { type: "title", tab: "menu" }; else open("menu");
  },
  testmenu: () => { if (window.DS && DS.user && (!DS.isAdmin || !DS.isAdmin())) { toast("Practice mode is restricted to admins."); return; } sheet = { type: "admin", tab: "practice" }; },
  testgo: () => { if (window.DS && DS.user && (!DS.isAdmin || !DS.isAdmin())) { toast("Practice mode is restricted to admins."); return; } PRACTICE_PICKED = true; if (gameMode !== "practice") setMode("practice"); sheet = null; render(); },
  testnext: () => { if (window.DS && DS.user && (!DS.isAdmin || !DS.isAdmin())) { toast("Practice mode is restricted to admins."); return; } if (gameMode !== "practice") setMode("practice"); A.nextday(); sheet = null; render(); },
  playgo: () => { if (LIVE.db && LIVE.uid && LIVE.players && LIVE.players[LIVE.uid] && LIVE.config) { if (gameMode !== "friends") setMode("friends"); if (isLive() || inLobby()) { menuOrigin = "menu"; sheet = null; render(); return; } } open("game"); },
  copyinvite: () => { const u = GAME_URL(); const fb = () => toast("Copy this link: " + u); try { navigator.clipboard.writeText(u).then(() => toast("Invite link copied."), fb); } catch (e) { fb(); } },
  copycode: () => { const c = GAME_CODE(); if (!c) return; const fb = () => toast("War code: " + c); try { navigator.clipboard.writeText(c).then(() => toast("War code copied: " + c), fb); } catch (e) { fb(); } },
  mode: v => { setMode(v); sheet = null; },
  startgame: () => { const h = +(document.getElementById("lockhour") || {}).value || 20, n = +(document.getElementById("lobbyclose") || {}).value || 0, pub = +((document.getElementById("lobbyallyvis") || {}).value || 0) === 1; createGame(h, n, pub); },
  lobbyhero: () => { showHeroPick(() => { save(); renderLobby(); }); },
  lobbyban: () => { sheet = { type: "castle", tab: "banner", lobby: true }; },
  lobbydone: () => { if (S.ob === 3) S.ob = 0; sheet = null; renderLobby(); },
  lobbysave: () => { const c = document.getElementById("lobbyclose").value, h = +document.getElementById("lobbyhour").value, patch = { lockHour: h }, seats = +(document.getElementById("lobbyseats") || {}).value, nx = document.getElementById("lobbynext"), av = document.getElementById("lobbyallyvis"); if (nx) patch.nextClose = +nx.value || 0; if (av) patch.publicAlliances = +av.value === 1; if (c !== "") patch.lobbyEnds = +c ? Date.now() + +c * 36e5 : null; if (seats >= 2 && seats <= MAX_LORDS) patch.maxPlayers = seats; saveConfig(patch); },
  lobbybegin: () => { if (!LIVE.beginConfirm) { LIVE.beginConfirm = true; renderLobby(); return; } LIVE.beginConfirm = false; saveConfig({ lobbyEnds: Date.now() }, "Registration is locked in."); },
  restartgame: () => { if (!sheet.rconfirm) { sheet.rconfirm = true; return; } restartGame(); },
  expandwar: async () => {
    const selEl = document.getElementById("expandseats");
    const seats = selEl ? +selEl.value : 0;
    if (!seats || seats > MAX_LORDS) return;
    if (!sheet || sheet.econfirm !== seats) { if (sheet) sheet.econfirm = seats; return; }
    sheet.econfirm = null;
    if (window.DS && DS.expandWar) await DS.expandWar(seats);
  },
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
  pwainstall: () => { if (PWA.hasPrompt()) { PWA.install(); return; } open("install"); },
  savename: () => { saveName(); return false; },
  register: () => { registerMe(); },
  lobbyedit: () => { LIVE.lobbyEdit = true; renderLobby(); document.getElementById("lobby")?.scrollTo({ top: 0 }); },
  lobbyback: () => { LIVE.lobbyEdit = false; delete NAME_DRAFT.mynick; delete NAME_DRAFT.myreal; renderLobby(); },
  cfgsave: () => saveConfig({ lockHour: +document.getElementById("cfghour").value, nextClose: +((document.getElementById("cfgnext") || {}).value || 0) }),
  cfgtz: () => saveConfig({ tz: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC" }),
  watchday: v => { watchLiveBattle(v); },
  lab: () => { if (!isLive()) open("lab"); },
  balredo: () => { BAL_RPT = null; }, // the balance report: work everything out again
  types: () => { if (isLive()) return; open("lab"); sheet.tab = "types"; },
  labrun: v => { runLab(+v); },
  labcopy: () => { const txt = labCSV(), box = document.getElementById("csvbox");
    const fallback = () => { box.hidden = false; box.value = txt; box.select(); toast("Selected. Copy it from the box."); };
    try { navigator.clipboard.writeText(txt).then(() => toast("Telemetry copied."), fallback); } catch (e) { fallback(); } },
  rplay: () => { if (replay.time >= replay.res.duration) replay.time = 0; replay.playing = !replay.playing; },
  rauto: () => { if (!replay) return; const onHero = replay.auto && replay.follow == null && replay.camLock !== "keep" && replay.camMode !== "base"; if (onHero) replay.camLock = "keep"; else { replay.follow = null; replay.camLock = null; replay.auto = true; } replay.camMode = null; replay.inspectKey = null; autoCam(); updateReplayUI(); },
  rspeed: () => { replay.speed = replay.speed >= 4 ? 1 : replay.speed * 2; },
  rrestart: () => { replay.time = 0; replay.playing = true; replay.done = false; sheet = null; },
  rreport: () => open("results"),
  reel: () => startReel(false),
  reelrec: () => startReel(true),
  reelskip: () => { const r = replay && replay.reel; if (!r) return; if (r.phase === "outro") stopReel(!r.rec); else nextClip(r); },
  reelstop: () => { if (WAR_REEL) { WAR_REEL = null; stopReel(false); leaveBattle(); return; } stopReel(true); },
  rjump: v => { replay.time = +v; replay.playing = true; replay.done = false; sheet = null; },
  rfollow: v => { if (!replay) return; const k = +v, R = replay.res; replay.follow = R.meta[k] && R.meta[k].pid === R.me ? null : k; replay.sel = k; replay.tip = null; replay.auto = true; replay.camLock = null; replay.camMode = null; replay.inspectKey = null; autoCam(); updateReplayUI(); }, // follow any hero with the camera
  rlook: v => { if (!replay) return; const k = +v, m = replay.res.meta[k]; if (!m || !m.tile) return; replay.sel = k; replay.tip = null; replay.auto = false; replay.camLock = null; flyTo((m.tile[1] + .5) * ts, m.tile[0] * ts, 1.35); updateReplayUI(); },
  unselect: () => { if (replay) { replay.sel = null; replay.tip = null; } },
  dtip: v => { if (replay) replay.tip = replay.tip === v ? null : v; },
  rexit: () => leaveBattle(),
  gear: k => { const nx = GEAR[k][S.gear[k]]; if (nx && avail() >= nx.cost && ctNow() >= UPGRADE_NEEDS[k][S.gear[k]]) { S.gold -= nx.cost; S.gear[k]++; toast(`${nx.name} forged.`); } },
  defend: k => { const nx = DEFENCES[k][S.defences[k]]; if (nx && avail() >= nx.cost && ctNow() >= UPGRADE_NEEDS[k][S.defences[k]]) { S.gold -= nx.cost; S.defences[k]++; toast(`${nx.name} built.`); } },
  zin: () => { if (replay && replay.auto) { autoZoomBy(AUTO_ZOOM_STEP); return; } camTarget = null; const { top, bottom } = hudInsets(); zoomAt(vw / 2, top + Math.max(180, vh - top - bottom) / 2, cam.z * 1.35); },
  zout: () => { if (replay && replay.auto) { autoZoomBy(1 / AUTO_ZOOM_STEP); return; } camTarget = null; const { top, bottom } = hudInsets(); zoomAt(vw / 2, top + Math.max(180, vh - top - bottom) / 2, cam.z / 1.35); },
  zall: () => { if (replay) { replay.auto = false; replay.camLock = null; updateReplayUI(); } flyTo(W / 2, W / 2, 0); },
  zhome: () => { if (replay && !replay.reel) { replay.follow = null; replay.auto = true; replay.camLock = null; replay.camMode = null; autoCam(); updateReplayUI(); return; } home(); }, // in a replay the home button follows your hero again
  cancel: () => { sel = null; PLACE_Q = []; WALL_BUILD = null; },
  trainunit: id => { const u = findUnit(id); S.phase = "muster"; sel = null; sheet = { type: "castle", tab: "garrison", grp: "army", upk: u && UNIT_UPGRADES[u.type] ? u.type : UNIT_UP_KEYS[0] }; }, // the unit strip's Upgrades button: open Upgrades on that unit type
  opencastle: (v, k) => { S.phase = "muster"; sel = null; WALL_BUILD = null; sheet = { type: "castle", tab: v, grp: v === "recruit" ? "army" : "base" }; if (v === "armoury") sheet.tab = "keep"; if (k) sheet.dsel = k; }, // k: a tower to open on, from its Upgrade button
  openhero: v => { S.phase = "muster"; sel = null; open("champ", "champ"); if (v === "items" || v === "abilities" || v === "stats") sheet.tab = v; },
  rhero: (v, k) => { sheet = { type: "rhero", id: v, tab: k === "items" ? "items" : "abilities" }; },
  openorders: v => { S.phase = "orders"; sel = null; ensureDip(); sheet = { type: "orders", grp: v === "alli" ? "alli" : "ord" }; },
  wizard: () => { const at = wizStartStep(); sheet = null; render(); setTimeout(() => startWizard(true, at), 100); },
  ulti: () => { S.phase = "orders"; ensureDip(); sheet = { type: "orders", tab: "rituals", grp: "ord" }; },
  upick: v => { sheet.pick = v; },
  csel: v => { sheet.csel = v; }, tsel: v => { sheet.tsel = v; }, upk: v => { sheet.upk = v; }, dsel: v => { sheet.dsel = v; sheet.tpick = null; }, tpick: v => { sheet.tpick = v; }, rkit: v => { const o = sheet.rkit || (sheet.rkit = {}); if (v === "*") { const ids = (reportData(sheet.id || (isLive() ? latestBattleKey() : "practice")) || { results: [] }).results.map(r => r.pid), all = ids.every(k => o[k]); ids.forEach(k => { o[k] = !all; }); } else o[v] = !o[v]; }, ish: v => { sheet.ish = v; sheet.ipg = null; }, ipg: v => { sheet.ipg = +v; },
  ultarm: () => { S.ultArm = !S.ultArm; },
  bless: v => { S.bless = v || null; },
  ctab: v => { sheet.tab = v; sheet.keep = false; },
  pick: v => { sel = sel === v ? null : v; },
  move: v => { psel = null; if (inGarrison(v)) { if (fieldCount() >= S.slots) { toast("Your field supply is full."); return; } unGarrison(v); } sel = v; sheet = null; toast("Tap a glowing tile."); },
  usellask: id => { if (!findUnit(id)) return; sheet = { type: "sellunit", id, prev: sheet && sheet.type !== "sellunit" ? sheet : null }; },
  usellno: () => { sheet = (sheet && sheet.prev) || null; },
  usell: id => { const u = findUnit(id); if (!u) return; const full = isSameDayUnit(u), price = unitSellPrice(u); S.sells = (S.sells || 0) + 1; const k = placedAt(id); if (k) delete S.place[k]; unGarrison(id); S.owned = S.owned.filter(x => x.id !== id); S.gold += price; const prev = sheet && sheet.prev; sheet = prev && prev.type === "castle" ? prev : (sheet && sheet.type === "castle" ? sheet : null); if (sheet && sheet.tsel === id) sheet.tsel = null; if (psel && psel.t === "unit" && psel.id === id) psel = null; toast(`${UNITS[u.type].name} ${full ? "refunded" : "sold"} for ${price}g.`); },
  resetplanask: () => { if (!S || S.locked || !hasPlanChanges()) return; sheet = { type: "resetplan" }; },
  resetplan: () => {
    if (!S || S.locked || !S.daySnap || S.daySnap._tag !== planDayTag()) return;
    if (typeof isCorruptBaselineSnap === "function" && isCorruptBaselineSnap(S.daySnap)) {
      S.daySnap = Object.assign(planSnapshot(S), { _tag: planDayTag() });
      sheet = null;
      if (isLive()) queueSave(true);
      toast("Reset blocked: your start-of-day snapshot was outdated and has been repaired.");
      return;
    }
    const keep = {};
    SNAP_SKIP.forEach(k => { if (S[k] !== undefined) keep[k] = S[k]; });
    keep.sells = (S.sells || 0) + 1;
    const restored = JSON.parse(JSON.stringify(S.daySnap)); delete restored._tag; delete restored._v;
    Object.keys(S).forEach(k => delete S[k]);
    Object.assign(S, restored, keep);
    S.locked = false;
    sanitizePlace(); ensureDip();
    sel = null; psel = null; WALL_BUILD = null; sheet = null;
    if (isLive()) queueSave(true);
    toast("Plan reset to the start of today's planning phase.");
  },
  bench: v => { const k = placedAt(v); if (k) delete S.place[k]; if (!sheet || sheet.type !== "castle") sheet = null; },
  deploy: (v, k) => { { const cu = findUnit(v); if (cu && UNITS[cu.type].cool && cu.cool > 0) { toast(`${UNITS[cu.type].name} is recharging for ${cu.cool} more day${cu.cool > 1 ? "s" : ""}.`); return; } }
    { const [r0, c0] = k.split(",").map(Number), wl0 = findWall(v); if (wl0 && !wallFree(r0, c0, wl0.dir, v)) { toast("That tile isn't free."); return; } if (wl0 && !routeOpen(k, v)) { toast(NO_BLOCK); return; } }
    if (inGarrison(v)) { if (fieldCount() >= S.slots) { toast("Your field supply is full."); return; } unGarrison(v); }
    const old = placedAt(v); if (old) delete S.place[old]; S.place[k] = v; sheet = null; },
  cls: v => { if (v === S.cls) return; if (isLive()) { toast("Your hero is fixed for this war."); return; } S.cls = v; S.ranks = { a1: 0, a2: 0, a3: 0, ult: 0 }; S.tree = emptyTree(); S.picks = {}; toast(`${CLASSES[v].name} chosen. Skill points refunded.`); },
  rank: (_, k) => { if (canRank(k)) S.ranks[k] = (S.ranks[k] || 0) + 1; },
  choose: (v, k) => { S.picks[k] = v; },
  buy: k => { const u = UNITS[k]; if (avail() < u.cost || supplyFull() || ctNow() < UNIT_TIER[k]) return; ensureGarrison(); const toGar = fieldCount() >= S.slots; if (toGar && garrisonCount() >= garrisonCap()) { toast(supplyV2Now() && wavesOpen() < WAVE_COUNT ? "Your field is full. Unlock a reinforcement wave for more soldiers." : "Your field supply and garrison are full."); return; } S.gold -= u.cost; const id = "u" + idc++; S.owned.push({ id, type: k, hp: 1, boughtDay: planDayTag() }); if (toGar) { toGarrison(id); sel = null; toast(`${u.name} recruited into your garrison.`); } else { sel = id; sheet = null; toast(`${u.name} recruited. Tap a glowing tile.`); } },
  unitup: k => { S.unitUp = S.unitUp || {}; const cur = unitUpTier(S.unitUp, k), def = cur < 2 ? unitUpDef(k, cur + 1) : null; if (!def || ctNow() < def.tier || avail() < def.cost) return; S.gold -= def.cost; S.unitUp[k] = cur + 1; toast(`${UNITS[k].name}: ${def.name} unlocked!`); },
  wunlock: () => { if (S.locked) { toast("Draft new orders to change your army."); return; } ensureGarrison(); const c = waveUnlockCost(); if (!supplyV2Now() || c == null) return; if (avail() < c) { toast("Not enough gold."); return; } S.gold -= c; S.wavesOpen = wavesOpen() + 1; toast(`Wave ${S.wavesOpen} unlocked: ${WAVE_SLOTS} more soldiers can march out later in the battle.`); },
  slot: () => { if (supplyV2Now()) return; const c = slotCost(S.slots); if (avail() >= c && S.slots < SLOT_MAX) { S.gold -= c; S.slots++; } },
  trap: k => { const t = TRAPS[k]; if (avail() < t.cost) return; if (!trapRoom(k)) { toast(`You can own ${k === "tower" ? TOWER_CAP + " towers" : TRAP_CAP + " traps"}. Sell one first.`); return; } S.gold -= t.cost; const id = "t" + idc++; S.traps.push({ id, type: k }); sel = id; sheet = null; toast(`${t.name} bought. Tap a glowing tile.`); },
  help: () => { sheet.help = !sheet.help; },
  shop: () => { open("castle"); sheet.tab = "shop"; },
  gdone: () => { if (S.ob === 1) { S.ob = 2; sheet = null; showHeroPick(() => { A.obnext(); render(); }); } else sheet = null; },
  obnext: () => { if (inLobby()) { S.ob = 0; sheet = null; save(); renderLobby(); render(false); const l = document.getElementById("lobby"); if (l) { l.scrollTo({ top: 0 }); }
      toast("Now set your name, army colour and coat of arms, then tap Register."); return; }
    S.ob = 3; open("castle"); sheet.tab = "banner"; },
  obdone: () => { S.ob = 0; sheet = null; if (inLobby()) { save(); renderLobby(); toast("You are registered. The war begins when registration closes."); return; } toast("Your army awaits. Recruit at the castle and place your soldiers."); home(); setTimeout(() => startWizard(false), 400); },
  pvstart: () => { startPreview(); },
  pvexit: () => { endPreview(); },
  pvbegin: () => { if (!PREVIEW || !inLobby()) return; saveConfig({ lobbyEnds: Date.now() }, "Registration is locked in."); },
  newgame: () => { if (!sheet.confirm) { sheet.confirm = true; return; }
    if (gameMode === "friends" && S && S.week) LIVE_S = S;
    try { localStorage.setItem("lastbanner.pday", "1"); localStorage.setItem("lastbanner.mode", "practice"); } catch (e) {}
    gameMode = "practice"; PRACTICE_S = newPlayerState(); LASTP = null; PRAC_BET = []; reportBack = null; mode = "plan"; replay = null; sel = null;
    enterPractice(); home(); sheet = null; render(); setTimeout(() => startWizard(true), 300); toast("A new game begins on day 1."); },
  nextday: () => { if (isLive()) return; if (DAY >= 7) { S.pWarEnd = true; sheet = null; openWarEnd(true); return; }
    const inc = baseIncome(DAY) + CASTLE_INCOME[ctNow() - 1] + ((LASTP && LASTP.gold && LASTP.gold.you) || 0);
    if (LASTP && LASTP.santaKill && LASTP.santaKill.pid === "you" && LASTP.santaKill.item && ITEMS[LASTP.santaKill.item]) {
      const skIt = LASTP.santaKill.item;
      if (S.items.length < ITEM_SLOTS && !S.items.includes(skIt)) S.items.push(skIt);
      else S.gold += itemCost(skIt);
    }
    if (LASTP) { if ((LASTP.ults || []).includes("you")) S.ultLast = DAY; if (LASTP.blessed) S.blessDone = DAY; } S.ultArm = false; S.contract = null; S.gold += inc; S.gain = inc; if (LASTP && LASTP.mercs) { ensureDip(); S.mercHist[DAY] = LASTP.mercs; Object.values(LASTP.mercs).forEach(h => { if (h.pid === "you") S.gold -= h.gold; }); } S.bids = {}; { const mg = lvlV2Now() ? MIN_GAIN_V2 : MIN_GAIN, g = LASTP && LASTP.gain && LASTP.gain.you != null ? LASTP.gain.you : mg; S.lvl = Math.min(Math.max(MAX_HERO_LVL, heroMaxLvl(heroV3Now(), lvlV2Now())), (S.lvl || DAY) + Math.max(mg, g)); S.xp = (LASTP && LASTP.xp && LASTP.xp.you) || 0; } DAY++; pickReset(); S.locked = false; S.phase = "muster"; S.offers = Object.fromEntries(Object.entries(S.offers || {}).filter(([, o]) => o.day === DAY - 1)); S.replies = {}; S.owned.forEach(u => { u.hp = 1; });
    S.owned.forEach(u => { if (UNITS[u.type].cool) { if (placedAt(u.id)) { u.cool = UNITS[u.type].cool; delete S.place[placedAt(u.id)]; } else u.cool = Math.max(0, (u.cool || 0) - 1); } });
    LASTP = null;
    try { localStorage.setItem("lastbanner.pday", String(DAY)); } catch (e) {}
    setupPractice(); ensureDaySnap(true);
    toast(`Day ${DAY}. +${inc} gold.`); sheet = null; },
  castleup: () => { const nx = CASTLE_TIERS[ctNow()]; if (nx && avail() >= nx.cost) { S.gold -= nx.cost; S.castle = ctNow() + 1; toast(`${nx.name} raised. Daily income is now ${baseIncome(curDayNo()) + CASTLE_INCOME[ctNow() - 1]} gold.`); } },
  spinpick: k => { const sp = S.spin; if (!sp || !sp.offer.includes(k)) return; if (S.items.length >= ITEM_SLOTS) { sheet.pend = k; return; } S.items.push(k); if (S.daySnap && S.daySnap._tag === planDayTag() && !(S.daySnap.items || []).includes(k)) { S.daySnap.items = (S.daySnap.items || []).concat(k); } toast(`${ITEMS[k].name} added to your hero.`); endSpin(); },
  spinrep: j => { const sp = S.spin, k = sheet && sheet.pend; if (!sp || !k || !S.items.includes(j)) return; S.items = S.items.filter(x => x !== j); const refund = itemRefund(j); if (S.itemBought) delete S.itemBought[j]; S.gold += refund; S.items.push(k); if (S.daySnap && S.daySnap._tag === planDayTag()) { S.daySnap.items = (S.daySnap.items || []).filter(x => x !== j).concat(k); S.daySnap.gold = (S.daySnap.gold || 0) + refund; } toast(`${ITEMS[k].name} replaces ${ITEMS[j].name}.`); endSpin(); },
  spinno: () => { if (sheet) sheet.pend = null; },
  spinopen: () => spinOpen(),
  spinroll: () => { if (sheet && sheet.type === "spin" && S.spin && !S.spin.rolled) sheet.stage = "spin"; },
  spinstop: () => { if (!sheet || sheet.type !== "spin" || !S.spin || S.spin.rolled) return; S.spin.rolled = true; sheet.t0 = Date.now(); setTimeout(() => { if (sheet && sheet.type === "spin") render(); }, REEL_SETTLE * 1000 + 60); }, // the reels slow and land; then redraw once so the item buttons work
  spinsel: v => { if (sheet && sheet.type === "spin" && S.spin && S.spin.offer.includes(v)) sheet.sel = v; },
  spingold: () => { if (!S.spin || S.items.length < ITEM_SLOTS) return; S.gold += SPIN_GOLD; if (S.daySnap && S.daySnap._tag === planDayTag()) S.daySnap.gold = (S.daySnap.gold || 0) + SPIN_GOLD; toast(`+${SPIN_GOLD} gold.`); endSpin(); },
  wallbuy: v => { const n = Math.max(1, Math.min(+v || 1, wallLimit(ctNow()) - S.walls.length, Math.floor(avail() / WALL_COST))); if (S.walls.length >= wallLimit(ctNow()) || avail() < WALL_COST) return; const ids = [];
    for (let i = 0; i < n; i++) { S.gold -= WALL_COST; const id = "w" + idc++; S.walls.push({ id, dir: "h", boughtDay: planDayTag() }); ids.push(id); }
    sel = ids.shift(); PLACE_Q = ids; sheet = null; toast(n > 1 ? `${n} walls built. Tap a glowing tile for each one in turn.` : "Wall built. Tap a glowing tile to place it. Tap it afterwards to turn it."); },
  wn: v => { sheet.wn = Math.max(1, (sheet.wn || 1) + +v); },
  wbuild: () => { if (S.locked) return; sel = null; psel = null; sheet = null; WALL_BUILD = { dir: "h" }; toast(`Tap tiles in your field to build walls, ${WALL_COST} gold each.`); },
  psell: id => { PSELL = id; }, // the map strip's Sell: the first tap asks, the second (Sure?) sells
  wturn: () => { if (WALL_BUILD) WALL_BUILD.dir = WALL_BUILD.dir === "h" ? "v" : "h"; },
  wdone: () => { WALL_BUILD = null; },
  wrot: id => { const w = findWall(id), k = placedAt(id), nd = w.dir === "h" ? "v" : "h"; if (k) { const [r, c] = k.split(",").map(Number); if (!wallFree(r, c, nd, id)) { toast("It doesn't fit that way round."); return; } } w.dir = nd; },
  tsell: id => { const t = findTrap(id); if (!t) return; const k = placedAt(id); if (k) delete S.place[k]; S.traps = S.traps.filter(x => x.id !== id); S.gold += Math.floor((t.type === "tower" ? towerSpent(towerKey(t)) : TRAPS[t.type].cost) / 2); if (!sheet || sheet.type !== "castle") sheet = null; },
  tup: (id, to) => { const t = findTrap(id); if (!t || t.type !== "tower" || S.locked) return; const up = TOWER_UP[towerKey(t)]; if (!up || !up.to.includes(to) || avail() < up.cost || ctNow() < up.tier) return; S.gold -= up.cost; t.tk = to; toast(`${UNITS[to].name} built.`); },
  wsell: id => { const w = findWall(id); if (!w) return; const full = isSameDayWall(w), price = wallSellPrice(w); const k = placedAt(id); if (k) delete S.place[k]; S.walls = S.walls.filter(x => x.id !== id); S.gold += price; sheet = null; toast(full ? `Wall refunded (+${price}g).` : `Wall sold (+${price}g).`); },
  shellat: v => { if (!S.locked) S.shellAt = Math.max(1, Math.min(10, (S.shellAt || 2) + +v)); },
  ibuy: k => { if (S.locked) return; const it = ITEMS[k]; if (!it || S.items.includes(k) || S.items.length >= ITEM_SLOTS || avail() < buyCost(k)) return; const paid = buyCost(k); S.gold -= paid; S.items.push(k); S.itemBought = S.itemBought || {}; S.itemBought[k] = { day: planDayTag(), paid }; toast(`${it.name} bought.`); },
  hitem: k => { sheet.hit = sheet.hit === k ? null : k; }, // hero screen: show (or hide) an item's details
  isell: k => { if (S.locked) return; const it = ITEMS[k]; if (!it || !S.items.includes(k)) return; const full = itemBoughtToday(k), refund = itemRefund(k); S.items = S.items.filter(x => x !== k); if (S.itemBought) delete S.itemBought[k]; S.gold += refund; toast(full ? `${it.name} refunded (+${refund}g).` : `${it.name} sold (+${refund}g).`); },
  bset: (v, k) => { if (!canBanner()) { toast("Banners are designed on Day 1."); return; }
    if (v === "c1") {
      if (gameMode !== "friends") { if (takenColours()[k]) { toast("That colour belongs to " + takenColours()[k] + "."); return; } S.banner = { ...(S.banner || defaultBanner()), c1: k === YOU_COLOR ? null : k }; return; }
      if (!inLobby()) { toast("Team colours are fixed once the war begins."); return; }
      const who = takenColours()[k]; if (who) { toast(`${TEAM_COLOR_NAMES[k] || "That colour"} is taken by ${who}.`); return; }
      S.banner = { ...(S.banner || defaultBanner()), c1: k }; MY_COLOR = k; save(); renderLobby(); return; }
    S.banner = { ...(S.banner || defaultBanner()), [v]: k === "seat" ? null : k }; },
  pall: v => { ensureDip(); if (v === "on") { S.pactAll = betrayDefault(); S.pactAsk = null; carriedPartners().forEach(id => { S.pactAct[id] = "betray"; S.pactWhen[id] = S.pactAll; }); } else { S.pactAll = null; carriedPartners().forEach(id => { S.pactAct[id] = "keep"; }); } }, // betray the whole alliance
  pact: (v, k) => { ensureDip(); S.pactAll = null; if (v === "break" && breakV2Now() && S.pactAct[k] !== "break") { S.pactAsk = k; return; } S.pactAsk = null; // disbanding asks "are you sure?" first
    S.pactAct[k] = v; if (v === "keep" || (v === "break" && breakV2Now())) S.lists.hostile = S.lists.hostile.filter(x => x !== k); if (v === "betray") S.pactWhen[k] = S.pactWhen[k] || betrayDefault(); },
  pactyes: (v, k) => { ensureDip(); S.pactAct[k] = "break"; S.pactAsk = null; S.lists.hostile = S.lists.hostile.filter(x => x !== k); },
  pactno: () => { S.pactAsk = null; },
  bcopy: () => { const t = window.__bcheck || ""; try { navigator.clipboard.writeText(t).then(() => toast("Copied. Paste it into your message."), () => toast("Couldn't copy. Take a screenshot instead.")); } catch (e) { toast("Couldn't copy. Take a screenshot instead."); } },
  gpage: v => { sheet.pg = (sheet.pg || 0) + (+v); },
  gch: v => { const first = S && S.ob === 1, list = guidePages("book").filter(p => !first || p.ch === "basics"); sheet.pg = Math.max(0, list.findIndex(p => p.ch === v)); },
  rep: () => { reportBack = isLive() ? latestBattleKey() : (LASTP ? "practice" : null); open("report", reportBack || undefined); },
  dayrep: v => { openReportFor(v); },
  rwatch: v => { if (v && v !== "practice") { try { localStorage.setItem(seenKey(), v); } catch (e) {} } reportBack = v; if (v === "practice") withPrepNote(startBattle); else watchLiveBattle(v, "play"); },
  rreelm: v => { if (v && v !== "practice") { try { localStorage.setItem(seenKey(), v); } catch (e) {} } reportBack = v; if (v === "practice") withPrepNote(() => { startBattle(); startReel(false); }); else watchLiveBattle(v, "reel"); },
  rshare: v => { shareDay(v); return false; },
  rsb: () => { sheet.sb = !sheet.sb; }, rday: v => { sheet.id = v; sheet.insp = null; }, rinsp: v => { sheet.insp = v; }, rinspx: () => { sheet.insp = null; },
  rclose: () => { reportBack = null; sheet = null; if (typeof WAR_VIEW !== "undefined" && WAR_VIEW && !WAR_REEL) { endPrevView(); return; } if (typeof finishHeldRollover === "function") finishHeldRollover(); }, // the finished war's day 7 report goes on to the war results
  stance: v => { S.stance = v; },
  formation: () => { S.formation = S.formation === false; },
  heading: v => { S.strategy.heading = v; },
  zfront: v => { if (FRONT_PLANS.includes(v)) S.strategy.front = v; },
  ztemper: v => { if (TEMPERS.includes(v)) S.strategy.temper = v; },
  aplan: v => { if (ARMY_PLANS.includes(v)) S.strategy.plan = v; }, fback: v => { if (FALL_BACKS.includes(v)) S.strategy.fallback = v; },
  hillfirst: () => { S.strategy.heading = S.strategy.heading === "centre" ? "castle" : "centre"; },
  gtoggle: (_, k) => { sheet.gopen = sheet.gopen === k ? null : k; },
  heropick: () => { showHeroPick(null); },
  dipgold: v => { ensureDip(); const cur = S.dipGold || 0, next = stepGold(cur, +v); if (next > avail()) { toast("Not enough free gold."); return; } S.dipGold = next; },
  dippropose: async (_, k) => { ensureDip(); const gold = Math.min(S.dipGold || 0, avail()), r = RIVALS.find(x => x.id === k); if (!r) return;
    if (isLive() && window.DS && DS.diplomacy) {
      const res = await DS.diplomacy({ action: "propose", targetUid: k, gold });
      if (!res) return;
      S.dipGold = 0;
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
    const ok = theirG.every(uid => { const t = botTerms(uid, me); return t.mode !== "refuse" && gold >= (t.min || 0); });
    S.dipGold = 0;
    if (!ok) { toast(`${r.name} declined your proposal${gold < 200 ? " — try offering a higher dowry." : "."}`); return; }
    const members = [...new Set([...myG, ...theirG])].sort(), pairs = [];
    for (let i = 0; i < members.length; i++) for (let j = i + 1; j < members.length; j++) pairs.push([members[i], members[j]].sort().join("|"));
    S.livePacts = (S.livePacts || []).concat([{ members, pairs, transfers: gold > 0 ? [{ from: me, to: k, gold }] : [] }]);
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
    const me = allyLords().me, grp = allyV2Now() ? allyGroup(k).filter(x => x !== me && !S.offers[x]) : [k], mine = allyV2Now() ? allyGroup(me).filter(x => x !== me) : []; // v2: inviting one member of an alliance invites them all
    if (allyV2Now() && allyGroup(k).length + allyGroup(me).length > BLOC_MAX) { toast(`An alliance holds at most ${BLOC_MAX} lords.`); return; }
    if (Object.keys(S.offers).length + grp.length > MAX_INVITES) { toast(grp.length > 1 ? "Joining their alliance needs an invitation to each member, and only 2 can be open at once." : "Only 2 invitations can be open at once."); return; }
    grp.forEach(x => { S.offers[x] = { gold: 0, day: planDayKey() }; }); if (sheet && sheet.type === "orders") sheet.tab = "alliances";
    const nmOf = x => (RIVALS.find(r => r.id === x) || {}).name || "your ally";
    toast(grp.length > 1 ? `Invitations drafted to ${grp.map(nmOf).join(" and ")}: every member of their alliance must agree.` : mine.length ? `Invitation drafted. Your ally ${mine.map(nmOf).join(" and ")} must invite them too.` : "Invitation drafted. Set a dowry if you like."); },
  uninvite: (_, k) => { const o = S.offers[k]; if (o && o.day === planDayKey()) delete S.offers[k]; },
  ireply: (v, k) => { ensureDip(); S.replies[k] = v; if (!isLive()) { if (v === "reject") S.declined[k] = true; else delete S.declined[k]; }
    toast(v === "accept" ? "Accepted. You ally at the start of tonight's battle." : "Declined."); if (sheet && sheet.type === "invites" && !pendingInvites().length) sheet = null; },
  idismiss: () => { sheet = null; },
  opentoday: () => { S.phase = "orders"; sel = null; ensureDip(); sheet = { type: "orders", grp: "ord", tab: "contracts" }; },
  twistpop: () => { TWIST_POP = !TWIST_POP; if (S) S.twSeen = planDayKey(); },
  sealgo: v => { sel = null; if (["strategy", "contracts", "alliances", "rituals"].includes(v)) { S.phase = "orders"; ensureDip(); sheet = { type: "orders", grp: v === "alliances" ? "alli" : "ord", tab: v }; }
    else if (v === "hero") open("champ", "champ"); else if (v === "deploy") sheet = { type: "castle", tab: "deployment", grp: "army" }; else if (v === "castle") sheet = { type: "castle", tab: "keep", grp: "base" }; else if (v === "camp") sheet = { type: "camp" }; else if (v === "map") { S.phase = "muster"; sheet = null; } },
  cxpick: v => { if (S.locked || (isLive() && LIVE.readOnly)) return; S.contract = v && myOffers().includes(v) ? v : null; if (S.contract) toast("Contract taken. Seal your orders to keep it."); },
  opencamp: () => { if (typeof markTavernOpenSeen === "function") markTavernOpenSeen(); sel = null; sheet = { type: "camp", tab: "betting" }; },
  santafocus: () => { if (typeof markSantaEventSeen === "function") markSantaEventSeen(); sel = null; sheet = null; psel = { t: "santa" }; const z = Math.max(cam.z, 1.35); camTarget = { x: MID - vw / 2 / z, y: MID - vh * .45 / z, z }; },
  tvtab: v => { if (sheet && sheet.type === "camp") { sheet.tab = v === "mercs" ? "mercs" : "betting"; sheet.news = false; } },
  bmkt: v => { if (sheet && sheet.type === "camp" && BET_MARKETS[v]) sheet.bm = v; },
  bpick: (v, k) => { if (sheet && sheet.type === "camp" && BET_MARKETS[k] && v) { (sheet.bpick || (sheet.bpick = {}))[k] = v; } },
  bstep: (v, k) => {
    if (!sheet || sheet.type !== "camp" || !BET_MARKETS[k]) return;
    const cur = betDraftStake(k), active = myBets()[k];
    const room = avail() + (active ? active.gold : 0);
    const next = Math.max(BET_STEP, cur + BET_STEP * Math.sign(+v));
    if (next > cur && next > room) { toast("Not enough free gold."); return; }
    (sheet.betStake || (sheet.betStake = {}))[k] = next;
  },
  bsubmit: (v, k) => {
    if (S.locked || !BET_MARKETS[k] || !v) return;
    const meId = isLive() ? LIVE.uid : "you";
    if (k === "firstout" && v === meId) { toast("You can't bet on yourself to be knocked out first."); return; }
    const stake = Math.floor(betDraftStake(k) / BET_STEP) * BET_STEP;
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
  mbid: (v, k) => { ensureDip(); const m = MERCS[k]; if (!m || mercWait(k) || (mercV2Now() && !mercToday().open.includes(k))) return; const b = S.bids[k] && S.bids[k].day === planDayKey() ? S.bids[k].gold : 0, step = 10;
    const lo = mercMin(k, mercV2Now()), next = +v > 0 ? (b ? b + step : lo) : (b - step < lo ? 0 : b - step);
    const moved = next && mercV2Now() ? myBids().filter(([id]) => id !== k) : [], freed = moved.reduce((a, [, x]) => a + x.gold, 0); // one group a day: a new bid replaces the old one
    if (next - b > avail() + freed) { toast("Not enough gold."); return; }
    if (moved.length) { moved.forEach(([id]) => delete S.bids[id]); toast(`Bid moved to the ${m.name}: one group a day.`); }
    if (next) S.bids[k] = { gold: next, day: planDayKey() }; else delete S.bids[k]; },
  // headliner camp: + and - change the amount you are about to bid (from the group's minimum), and nothing is bid until you press the bid button
  mstep: (v, k) => { if (!sheet || sheet.type !== "camp" || !MERCS[k]) return; const lo = mercMin(k, mercV2Now()), cur = mercDraft(k), next = Math.max(lo, cur + 10 * Math.sign(+v)), room = avail() + bidsReserved();
    if (next > cur && next > room) { toast("Not enough gold."); return; } (sheet.bidDraft || (sheet.bidDraft = {}))[k] = next; },
  msubmit: (_, k) => { ensureDip(); const m = MERCS[k]; if (!m || mercWait(k) || (mercV2Now() && !mercToday().open.includes(k))) return; const amt = mercDraft(k), b = S.bids[k] && S.bids[k].day === planDayKey() ? S.bids[k].gold : 0;
    const moved = myBids().filter(([id]) => id !== k), freed = moved.reduce((a, [, x]) => a + x.gold, 0);
    if (amt - b > avail() + freed) { toast("Not enough gold."); return; }
    if (moved.length) { moved.forEach(([id]) => delete S.bids[id]); toast(`Bid moved to the ${m.name}: one group a day.`); } else toast(b ? `Bid changed to ${amt}g.` : `Bid of ${amt}g placed.`);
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
  rvset: (v, k) => { ensureDip(); if (v === "hostile" && S.lists.hostile.includes(k)) { S.lists.hostile = [k, ...S.lists.hostile.filter(x => x !== k)]; toast("Main target set."); return; } A.lmove(v, k); },
  phase: v => { S.phase = v; sel = null; sheet = null; if (v === "orders") { ensureDip(); open("orders"); } },
  tgtkeep: () => { if (S.locked) return; S.tgtOk = true; toast("Targets kept for today."); },
  lmove: (v, k) => { ensureDip(); S.tgtOk = true; if (v === "hostile" && allyShielded(k)) { toast(livePactPartners().includes(k) ? `${tgtName(k)} is joining your alliance tonight.` : `${tgtName(k)} is your ally. Set the pact to Betray in Alliances to target them.`); return; } if (v === "hostile" && pickV1Now() && !S.lists.hostile.includes(k) && S.lists.hostile.length >= pickMax()) { toast(`You can pick up to ${PICK_MAX} targets a day.`); return; } ["hostile", "neutral"].forEach(l => { S.lists[l] = S.lists[l].filter(x => x !== k); }); if (PICK_ROLES[k] && v !== "hostile") return; S.lists[v === "hostile" ? "hostile" : "neutral"].push(k); }, // a general role is only ever on the attack list
  lup: (_, k) => { const L = S.lists.hostile, i = L.indexOf(k); if (i > 0) [L[i - 1], L[i]] = [L[i], L[i - 1]]; },
  ldown: (_, k) => { const L = S.lists.hostile, i = L.indexOf(k); if (i > -1 && i < L.length - 1) [L[i + 1], L[i]] = [L[i], L[i + 1]]; },
  preset: v => { ensureDip(); const pick = RIVALS.filter(r => sideOf(r) === v).sort((a, b) => Math.hypot(a.pos[0] - CASTLE[0], a.pos[1] - CASTLE[1]) - Math.hypot(b.pos[0] - CASTLE[0], b.pos[1] - CASTLE[1]))[0];
    if (!pick) return; S.lists.neutral = S.lists.neutral.filter(x => x !== pick.id);
    S.lists.hostile = [pick.id, ...S.lists.hostile.filter(x => x !== pick.id)]; toast(`Main attack: ${pick.name}.`); },
  term: (v, k) => { S.terms[k].mode = v; },
  tmin: (v, k) => { S.terms[k].min = stepGold(S.terms[k].min, +v); },
  ogold: (v, k) => { const o = S.offers[k]; if (!o || o.day !== planDayKey()) { toast("Already sent. The dowry is locked."); return; } const next = stepGold(o.gold, +v); if (next - o.gold > avail()) { toast("Not enough free gold."); return; } o.gold = next; },
  uorder: (v, k) => { if (v === "army") delete S.uorders[k]; else S.uorders[k] = v; sheet = null; },
  seal: () => { if (!targetsReady()) { toast("Pick at least one target first (Strategy)."); return; } S.locked = true; sel = null; noteSealed(); if (isLive()) { const snap = mySnapshot(); delete snap.sealedPlan; S.sealedSnap = JSON.parse(JSON.stringify(snap)); queueSave(true); } }, // a copy of what was sealed: it stays in effect while new orders are drafted, until they are sealed
  unseal: () => { S.locked = false; },
  copy: () => { const txt = planJSON(); try { navigator.clipboard.writeText(txt).then(() => toast("Plan copied."), selectPlan); } catch (e) { selectPlan(); } },
  reset: () => { if (isLive()) return; S = freshState(); ensureDip(); sel = null; sheet = null; toast("Back to the example setup."); },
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
  admrefresh: () => { if (window.DS && DS.adminLoadWars) DS.adminLoadWars(); },
  admwar: v => { if (!v) return; sheet = { type: "admin", warId: v }; if (window.DS && DS.adminLoadWar) DS.adminLoadWar(v); },
  admrefreshwar: v => { if (v && window.DS && DS.adminLoadWar) DS.adminLoadWar(v); },
  admback: () => { sheet = { type: "admin" }; },
  admend: async v => {
    if (!sheet || sheet.type !== "admin" || !v) return;
    if (sheet.endArm !== v) { sheet.endArm = v; sheet.delArm = null; return; }
    sheet.endArm = null;
    if (window.DS && DS.adminEndWar) await DS.adminEndWar(v);
  },
  admdel: async v => {
    if (!sheet || sheet.type !== "admin" || !v) return;
    if (sheet.delArm !== v) { sheet.delArm = v; sheet.endArm = null; return; }
    sheet.delArm = null;
    if (window.DS && DS.adminDeleteWar) {
      const ok = await DS.adminDeleteWar(v);
      if (ok && sheet && sheet.type === "admin") { sheet = { type: "admin" }; render(); }
    }
  },
  admtab: v => {
    const t = v === "notifs" ? "notifs" : v === "practice" ? "practice" : "wars";
    sheet = { type: "admin", tab: t };
    if (t === "notifs" && window.DS && DS.adminLoadAnnouncements) DS.adminLoadAnnouncements();
  },
  admnewann: () => {
    if (typeof resetAdmDraft === "function") resetAdmDraft();
    if (sheet && sheet.type === "admin") sheet.annCompose = true;
    render(false);
    const b = document.querySelector("#paper .body"); if (b) b.scrollTop = 0;
  },
  admbacknotifs: () => {
    if (typeof resetAdmDraft === "function") resetAdmDraft();
    if (sheet && sheet.type === "admin") sheet.annCompose = false;
    render(false);
  },
  admrefreshanns: () => { if (window.DS && DS.adminLoadAnnouncements) DS.adminLoadAnnouncements(); },
  admclearimg: () => { if (typeof ADM_DRAFT === "object") { ADM_DRAFT.image = ""; render(); } },
  admcancelann: () => { if (typeof resetAdmDraft === "function") resetAdmDraft(); if (sheet && sheet.type === "admin") sheet.annCompose = false; render(false); },
  admfilter: v => { if (sheet && sheet.type === "admin") sheet.annFilter = v || "all"; },
  admeditann: v => {
    const a = ((window.DS && DS.admin && DS.admin.anns) || []).find(x => x.id === v);
    if (!a || typeof ADM_DRAFT !== "object") return;
    Object.assign(ADM_DRAFT, {
      id: a.id, title: a.title || "", sub: a.sub || "", body: a.body || "", image: a.image || "",
      category: a.category || "announcement", showPopup: a.showPopup !== false, inPatchNotes: a.inPatchNotes !== false,
      pinned: !!a.pinned, ctaTarget: a.ctaTarget || "", ctaLabel: a.ctaLabel || "",
      publishAt: typeof toLocalInput === "function" ? toLocalInput(a.publishAt) : "",
      expiresAt: typeof toLocalInput === "function" ? toLocalInput(a.expiresAt) : "",
      sendPush: !!a.pendingPush, pushBody: a.pushBody || "", reannounce: false,
    });
    if (sheet && sheet.type === "admin") sheet.annCompose = true;
    render(false);
    const b = document.querySelector("#paper .body"); if (b) b.scrollTop = 0;
  },
  admdupann: v => {
    const a = ((window.DS && DS.admin && DS.admin.anns) || []).find(x => x.id === v);
    if (!a || typeof ADM_DRAFT !== "object") return;
    Object.assign(ADM_DRAFT, {
      id: "", title: (a.title || "") + " (Copy)", sub: a.sub || "", body: a.body || "", image: a.image || "",
      category: a.category || "announcement", showPopup: a.showPopup !== false, inPatchNotes: a.inPatchNotes !== false,
      pinned: !!a.pinned, ctaTarget: a.ctaTarget || "", ctaLabel: a.ctaLabel || "",
      publishAt: "", expiresAt: "", sendPush: false, pushBody: a.pushBody || "", reannounce: false,
    });
    if (sheet && sheet.type === "admin") sheet.annCompose = true;
    toast("Copied into editor as a new draft.");
    render(false);
    const b = document.querySelector("#paper .body"); if (b) b.scrollTop = 0;
  },
  admpreviewann: v => {
    if (v) {
      const a = ((window.DS && DS.admin && DS.admin.anns) || []).find(x => x.id === v);
      if (a) sheet = { type: "announcement", id: a.id, draft: a, preview: true };
      return;
    }
    if (typeof ADM_DRAFT === "object") {
      if (!ADM_DRAFT.title.trim() || !ADM_DRAFT.body.trim()) { toast("Enter a title and message to preview."); return; }
      sheet = { type: "announcement", draft: Object.assign({}, ADM_DRAFT), preview: true };
    }
  },
  admsaveann: async v => {
    if (typeof ADM_DRAFT !== "object" || !window.DS || !DS.adminSaveAnnouncement) return;
    if (!ADM_DRAFT.title.trim() || !ADM_DRAFT.body.trim()) { toast("Enter a title and message first."); return; }
    if (document.activeElement && document.activeElement.dataset && document.activeElement.dataset.admInput) document.activeElement.blur();
    const parseLocal = s => { if (!s) return null; const t = new Date(s).getTime(); return Number.isFinite(t) ? t : null; };
    const payload = Object.assign({}, ADM_DRAFT, {
      mode: v || "publish",
      publishAt: parseLocal(ADM_DRAFT.publishAt),
      expiresAt: parseLocal(ADM_DRAFT.expiresAt),
    });
    const res = await DS.adminSaveAnnouncement(payload);
    if (res && typeof resetAdmDraft === "function") { resetAdmDraft(); if (sheet && sheet.type === "admin") sheet.annCompose = false; render(false); }
  },
  admtoggleann: async v => {
    const a = ((window.DS && DS.admin && DS.admin.anns) || []).find(x => x.id === v);
    if (!a || !window.DS || !DS.adminSaveAnnouncement) return;
    await DS.adminSaveAnnouncement({
      id: a.id, title: a.title, sub: a.sub, body: a.body, image: a.image,
      category: a.category, showPopup: a.showPopup !== false, inPatchNotes: a.inPatchNotes !== false,
      pinned: !!a.pinned, ctaTarget: a.ctaTarget || "", ctaLabel: a.ctaLabel || "",
      expiresAt: a.expiresAt || null, mode: a.status === "published" ? "hide" : "publish", sendPush: false,
    });
  },
  anncta: (v, k) => {
    if (k && typeof markCustomAnnSeen === "function") markCustomAnnSeen(k);
    if (v === "tavern") sheet = { type: "camp" };
    else if (v === "shop") sheet = { type: "castle", tab: "shop" };
    else if (v === "alli") sheet = { type: "orders", grp: "alli" };
    else if (v === "orders") sheet = { type: "orders", grp: "ord" };
    else if (v === "patch") sheet = { type: "patch" };
    else sheet = null;
  },
  admdelann: async v => {
    if (!sheet || sheet.type !== "admin" || !v) return;
    if (sheet.delAnnArm !== v) { sheet.delAnnArm = v; sheet.pushAnnArm = null; return; }
    sheet.delAnnArm = null;
    if (window.DS && DS.adminDeleteAnnouncement) await DS.adminDeleteAnnouncement(v);
  },
  admpushann: async v => {
    if (!sheet || sheet.type !== "admin" || !v) return;
    if (sheet.pushAnnArm !== v) { sheet.pushAnnArm = v; sheet.delAnnArm = null; return; }
    sheet.pushAnnArm = null;
    if (window.DS && DS.adminSendAnnouncementPush) await DS.adminSendAnnouncementPush(v);
  },
  allytoggleplans: () => {
    if (!S) return;
    S.useAllyPlans = S.useAllyPlans === false ? true : false;
    toast(S.useAllyPlans ? "Allies' shared plans will be used in Rehearse." : "Allies' shared plans paused for Rehearse.");
  },
  allyshareplan: async () => {
    if (!window.DS || !DS.allianceBoard || !isLive()) return;
    const snap = mySnapshot();
    const safe = Object.assign({}, snap, { pbetray: {}, betrayAll: false, breaks: [], offers: {}, replies: {}, terms: {}, bids: {}, bets: {} });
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
  if (TWIST_POP && !e.target.closest("#twistbtn")) { TWIST_POP = false; renderHint(); }
  if (e.target.id === "veil") { close(); return; }
  const b = e.target.closest("[data-act]"); if (!b || b.tagName === "SELECT" || b.disabled) return;
  const f = A[b.dataset.act]; if (!f) return;
  const before = sheet; f(b.dataset.v, b.dataset.k);
  render(sheet === before && b.dataset.act !== "ctab");
});
document.addEventListener("change", e => {
  const cb = e.target.closest("input[type=checkbox][data-act]"); if (cb) { const f = A[cb.dataset.act]; if (f && !S.locked) { f(cb.dataset.v, cb.dataset.k); render(); } return; }
  const s = e.target.closest("select[data-act]"); if (!s) return;
  const { act, v, k } = s.dataset;
  if (act === "trig") S.triggers[k] = s.value;
  if (act === "rif") S.rules[+v].if = s.value;
  if (act === "rthen") S.rules[+v].then = s.value;
  if (act === "twhen") S.terms[k].when = s.value;
  if (act === "pwhen") { ensureDip(); S.pactWhen[k] = s.value; }
  if (act === "tmode") S.terms[k].mode = s.value;
  if (act === "tmodeset") S.strategy.mode = s.value;
  if (act === "prioset") S.prio[+v] = s.value;
  if (act === "gprioset" && !S.locked) { const l = S.gprio[k].slice(); l[+v] = s.value; S.gprio[k] = cleanGprio({ ...S.gprio, [k]: l.filter(Boolean) })[k]; }
  if (act === "pallwhen") { S.pactAll = s.value; carriedPartners().forEach(id => { S.pactWhen[id] = s.value; }); }
  if (act === "pactset") { ensureDip(); S.pactAct[k] = s.value; if (s.value === "keep") S.lists.hostile = S.lists.hostile.filter(x => x !== k); if (s.value === "betray") S.pactWhen[k] = S.pactWhen[k] || betrayDefault(); }
  if (act === "tmin") S.terms[k].min = +s.value;
  render();
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && sheet) close(); });
// drag the grip on an attack-list row to reorder lords
document.addEventListener("pointerdown", e => {
  const g = e.target.closest(".grip"); if (!g || S.locked) return; const li = g.closest("li.tgt"), ol = li && li.parentNode; if (!ol) return;
  e.preventDefault(); li.classList.add("drag");
  const move = ev => { for (const o of [...ol.children].filter(x => x !== li)) { const r = o.getBoundingClientRect(); if (ev.clientY < r.top + r.height / 2) { if (li.nextSibling !== o) ol.insertBefore(li, o); return; } } ol.appendChild(li); };
  const up = () => { document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up); document.removeEventListener("pointercancel", up); S.lists.hostile = [...ol.children].map(x => x.dataset.k).filter(Boolean); render(); };
  document.addEventListener("pointermove", move); document.addEventListener("pointerup", up); document.addEventListener("pointercancel", up);
});
document.addEventListener("input", e => {
  if (e.target.id === "rscrub" && replay) { replay.time = +e.target.value; updateReplayUI(); }
  if (e.target.id === "mvol" && typeof MUSIC !== "undefined" && MUSIC.setVol) {
    MUSIC.setVol(e.target.value);
    const v = document.getElementById("mvol-val"); if (v) v.textContent = e.target.value + "%";
  }
  if (e.target.id === "fb-title" && typeof FB_DRAFT !== "undefined") FB_DRAFT.title = e.target.value;
  if (e.target.id === "fb-body" && typeof FB_DRAFT !== "undefined") FB_DRAFT.body = e.target.value;
  if (e.target.id === "fb-note" && typeof FB_DRAFT !== "undefined") FB_DRAFT.noteText = e.target.value;
});

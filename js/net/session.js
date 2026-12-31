// Entering, refreshing and saving the friends game

// ----- entering and refreshing the friends game -----
function refreshLiveWorld() {
  const ck = liveClock(), mapId = typeof wMapId === "function" ? wMapId(LIVE) : "classic";
  const roster = typeof wSeatRoster === "function" ? wSeatRoster(LIVE, ck.week, ck.planDay) : rosterFor(ck.week);
  const me = roster.findIndex(p => p.uid === LIVE.uid);
  DAY = ck.dayNo;
  const L = seatLayout(roster.length, true, mapId);
  const TC = teamColours(); MY_COLOR = TC[LIVE.uid] || SEAT_COLORS[me]; MY_NAME = (LIVE.names[LIVE.uid] && LIVE.names[LIVE.uid].name) || "You";
  const prev = ck.dayNo > 1 ? addDays(ck.planDay, -1) : null, pts = standings(ck.week);
  RIVALS = roster.map((p, i) => ({ p, i })).filter(x => x.i !== me).map(({ p, i }) => {
    const source = prev ? wPlanSource(LIVE, p, prev, true) : null;
    let seen = source ? endOfDayBuild(source.plan, LIVE.battles[source.day]) : null;
    const pos = L.castles[i], z = zoneFor(pos, L.N, L.castles, L.v2, mapId);
    if (seen && Array.isArray(seen.pieces) && seen.pieces.length && typeof remapPiecesToCastle === "function") {
      const oc = seen.castle || null, oN = seen.mapN || null;
      if (oc && (oc[0] !== pos[0] || oc[1] !== pos[1] || (oN && oN !== L.N))) {
        seen = Object.assign({}, seen, { pieces: remapPiecesToCastle(seen.pieces, oc, oN || L.N, pos, L.N, z), castle: pos, mapN: L.N });
      }
    }
    const trust = !seen ? "Unknown" : (seen.targets || [])[0] === LIVE.uid ? "Alarmed" : (seen.offers || {})[LIVE.uid] ? "Loyal" : (seen.targets || []).includes(LIVE.uid) ? "Wary" : "Uneasy";
    return { id: p.uid, name: nameOf(p.uid), lvl: heroState(p.uid, ck.week, ck.planDay).lvl, cls: seen ? seen.cls : ((p.state && CLASSES[p.state.cls] && p.state.cls) || null), pos, color: TC[p.uid] || SEAT_COLORS[i], trust, seen, points: pts[p.uid] || 0, live: p, banner: (seen && seen.banner) || (p.state && p.state.banner) || null, ctier: seen ? (seen.castleTier || 1) : 1 };
  });
  RARMY = []; RWALLS = [];
  RIVALS.forEach(rv => {
    const z = zoneFor(rv.pos, L.N, L.castles, L.v2, mapId);
    if (rv.seen && (rv.seen.pieces || []).length) {
      rv.seen.pieces.forEach(pc => {
        if (pc.kind === "wall") { if (wallTiles(pc.r, pc.c, pc.dir).every(([a, b]) => z.has(`${a},${b}`))) RWALLS.push({ rid: rv.id, r: pc.r, c: pc.c, dir: pc.dir }); return; }
        if (pc.kind === "trap") {
          if (pc.type === "tower" && z.has(`${pc.r},${pc.c}`)) RARMY.push({ rid: rv.id, r: pc.r, c: pc.c, champ: false, key: pc.tk || "tower", lvl: 1, hp: 1 });
          return;
        }
        if (!z.has(`${pc.r},${pc.c}`)) return;
        RARMY.push({ rid: rv.id, r: pc.r, c: pc.c, champ: pc.kind === "champ", key: pc.kind === "champ" ? "c-" + rv.seen.cls : pc.type, lvl: pc.lvl, hp: 1 });
      });
    } else if (rv.cls && CLASSES[rv.cls]) {
      const sp = armySpots(rv.pos, L.N, mapId).champ;
      if (z.has(`${sp[0]},${sp[1]}`)) RARMY.push({ rid: rv.id, r: sp[0], c: sp[1], champ: true, key: "c-" + rv.cls, lvl: rv.lvl, hp: 1 });
    }
  });
  ensureDip();
  applyLayout(L.N, L.castles[me], RIVALS.map(r => r.pos), L.v2, { mapId });
}
function payDays(ck) { // base pay once per day; spoils, catch-up, gold transfers and unit health once per battle, even if the result arrives late
  if (!S.paid) { S.paid = {}; for (let d = ck.week; d < S.day; d = addDays(d, 1)) { const b = LIVE.battles[d]; S.paid[d] = b && b.at < PAGE_T0 ? 2 : 1; } }
  // A late result belongs to every version of today's plan. Apply the same
  // payout to each inventory independently (a full pack can earn extra gold).
  const balances = [S, ...planBackups()];
  let changed = false;
  for (let d = ck.week; d < ck.planDay; d = addDays(d, 1)) {
    const st = S.paid[d] || 0, b = LIVE.battles[d];
    if (st === 2 || (!b && st === 1)) continue;
    const inc = incomeFor(LIVE.uid, ck.week, d);
    const pay = (st === 0 ? inc.base + inc.castle : 0) + inc.settlement;
    const mine = b?.units?.[LIVE.uid];
    for (const state of balances) {
      state.gold += pay;
      if (!b) continue;
      payBattleItems(state, LIVE.uid, b);
      for (const u of state.owned) {
        u.hp = 1;
        if (!UNITS[u.type].cool) continue;
        if (mine?.[u.id] !== undefined) {
          u.cool = UNITS[u.type].cool;
          const tile = Object.keys(state.place).find(k => state.place[k] === u.id);
          if (tile) delete state.place[tile];
        } else u.cool = Math.max(0, (u.cool || 0) - 1);
      }
    }
    S.paid[d] = b ? 2 : 1;
    changed = true;
  }
  return changed;
}
// A player can sell items and units, but cannot unlearn a skill or sell
// permanent upgrades from an earlier day. Stand-in heroes spend points automatically.
function keepsBattleUpgrades(start, prior) {
  if (!prior || prior.noOrders) return true;
  if ((start.castle || 1) < (prior.castleTier || 1)) return false;
  if (prior.tree && ((start.tree.base || 0) < (prior.tree.base || 0) ||
      TREE_BKEY.some(k => prior.tree[k]?.some((n, i) => (start.tree[k][i] || 0) < n)))) return false;
  return ["gear", "defences", "unitUp"].every(k =>
    Object.entries(prior[k] || {}).every(([key, tier]) => (start[k]?.[key] || 0) >= tier));
}
// Validate against the orders that actually fought. Today's purchase receipts
// alone cannot tell us whether a player bought back an earlier missing item.
function keepsOpeningBuild(start, source) {
  const day = addDays(S.day, -1), battle = LIVE.battles[day];
  const prior = battle?.inputs?.plans?.find(p => p.pid === LIVE.uid) || source?.plan;
  if (!prior || prior.noOrders) return true;
  if (!keepsBattleUpgrades(start, prior)) return false;
  const expected = settleBattleItems(prior.items, LIVE.uid, battle, prior.rapierPack);
  const owned = expected.rapierPack ? [...expected.items, expected.rapierPack] : expected.items;
  // A permanent gift can legitimately replace a previous purchase, even if
  // a player filled the rest of the pack with new purchases before the swap.
  for (const swap of S.giftSwaps || []) {
    if (swap.day < (source?.day || day)) continue;
    const i = owned.indexOf(swap.sold);
    if (i >= 0) owned[i] = swap.gift;
  }
  return owned.every(k => ownsHeroItem(start, k));
}
function resetPlanProblem() {
  const start = S.daySnap;
  if (battlePending()) return "Wait for the last battle result before resetting. Your plan is unchanged.";
  const source = wPlanSource(LIVE, LIVE.players[LIVE.uid], S.day, false);
  if (!validPlanSnapshot(start, S.day) ||
      (S.day !== S.week && !keepsOpeningBuild(start, source)) ||
      (start.items.length < ITEM_SLOTS && S.items.some(k => !itemBoughtToday(k) && !start.items.includes(k)))) {
    return "Today's starting plan is missing earlier progress. Your gear and gold are unchanged. Check your build and seal the plan you want to keep.";
  }
  return "";
}
function standingStart() {
  if (validPlanSnapshot(S.sealedStart, S.day)) return S.sealedStart;
  if (!S.sealedSnap && validPlanSnapshot(S.daySnap, S.day)) {
    const source = wPlanSource(LIVE, LIVE.players[LIVE.uid], S.day, false);
    if (source?.plan.sealed && keepsOpeningBuild(S.daySnap, source)) return S.daySnap;
  }
  return null;
}
function rollover() {
  const ck = liveClock();
  if (!S) { const sv = LIVE.players[LIVE.uid] && LIVE.players[LIVE.uid].state; if (sv && sv.week === ck.week) { S = JSON.parse(JSON.stringify(sv)); LIVE_S = S; } } // never start fresh when this week's saved state exists
  // Auto-registered players need not visit the lobby. Keep their registration choices
  // even if their saved army is from another war playing on the same calendar date.
  if (!S || S.war !== (LIVE.config.war || 1) || S.week !== ck.week || S.lobbyPrep) {
    const old = S || LIVE.players[LIVE.uid]?.state;
    S = freshLiveState(ck);
    if (old) {
      S.cls = CLASSES[old.cls] ? old.cls : "warrior";
      S.banner = old.banner || S.banner;
      S.ob = old.ob || 0;
    }
    LIVE_S = S;
    return true;
  }
  if (S.day === ck.planDay || sealPending()) return false;
  // The battle runs the last seal, even after the player reopens or resets
  // their draft. Carry its matching private inventory and balance into payout.
  // With an earlier standing seal but none today, the day's opening position
  // already includes prior payouts. A player who never sealed keeps the draft.
  const prior = standingStart();
  if (prior) restorePlan(prior);
  // Reconcile items with the orders that actually fought S.day so a stale sealed
  // snapshot can never resurrect a Rapier or sold item across rollover.
  const foughtPlan = LIVE.battles[S.day]?.inputs?.plans?.find(p => p.pid === LIVE.uid);
  if (foughtPlan && !foughtPlan.noOrders && Array.isArray(foughtPlan.items)) {
    applyBattleInventory(S, rapierInventory(foughtPlan.items, foughtPlan.items.includes("rapier"), foughtPlan.rapierPack));
  }
  S.sealedStart = null;
  const g0 = S.gold;
  payDays(ck);
  S.ultArm = false; S.bless = null; S.locked = false; S.sealedSnap = null; S.contract = null; S.offers = Object.fromEntries(Object.entries(S.offers || {}).filter(([, o]) => o.day === addDays(ck.planDay, -1))); S.replies = {}; S.bids = {}; S.bets = {}; S.itemBought = {}; S.livePacts = []; S.liveDip = []; S.ignoredBacking = []; S.phase = "muster"; Object.values(S.diplo).forEach(d => { d.clues = []; });
  S.gain = S.gold - g0; S.day = ck.planDay; S.pactAct = {}; S.pactMode = {}; S.pactTaunt = {}; S.pactAsk = null; pickReset();
  { const hs = heroState(LIVE.uid, ck.week, ck.planDay); S.lvl = hs.lvl; S.xp = hs.xp; }
  return true;
}
function enterLobbyState() {
  const mine = LIVE.players[LIVE.uid] || {}, war = (LIVE.config && LIVE.config.war) || 1;
  if (LIVE_S && LIVE_S.lobbyPrep && LIVE_S.war === war) S = LIVE_S;
  else if (!S || !S.lobbyPrep || S.war !== war) {
    const st = mine.state ? JSON.parse(JSON.stringify(mine.state)) : null;
    const sameWarPrep = !!(st && st.lobbyPrep && st.war === war);
    const base = freshLiveState(liveClock());
    S = sameWarPrep ? Object.assign(base, st) : Object.assign(base, { war, cls: (st && st.cls) || "warrior", banner: (st && st.banner) || defaultBanner(), ob: 0, lobbyPrep: true, heroWar: 0 });
  }
  if (mine.fromWeek && mine.fromWeek !== "0000-00-00" && LIVE.db) { // an old "next week" sign-up: pull it into this war so the roster includes them when registration closes
    mine.fromWeek = "0000-00-00"; myWrite(r => r.update({ fromWeek: "0000-00-00" })).catch(() => {}); }
  LIVE.stateLoaded = true; LIVE_S = S; MY_COLOR = teamColour(LIVE.uid); MY_NAME = (LIVE.names[LIVE.uid] && LIVE.names[LIVE.uid].name) || "You";
}
function holdingDayRollover() {
  if (gameMode !== "friends" || !isLive() || !S) return false;
  const ck = liveClock();
  if (S.war !== (LIVE.config.war || 1) || S.week !== ck.week || S.lobbyPrep || !(S.day < ck.planDay)) return false;
  if (sealPending() || mode === "battle" || (sheet && (sheet.type === "daycurtain" || sheet.type === "report"))) return true;
  return !!(unseenBattle() && (!sheet || AUTO_POPS.includes(sheet.type)));
}
function finishHeldRollover() {
  if (gameMode !== "friends" || !isLive() || !S) return false;
  const ck = liveClock();
  if (S.week !== ck.week || S.lobbyPrep || !(S.day < ck.planDay) || holdingDayRollover()) return false;
  liveChanged();
  return true;
}
function enterLive() {
  if (inLobby()) { enterLobbyState(); return true; }
  if (!isLive()) return false;
  const mine = LIVE.players[LIVE.uid];
  if (!LIVE.stateLoaded) { S = mine.state ? JSON.parse(JSON.stringify(mine.state)) : null; LIVE.stateLoaded = true; } else if (LIVE_S) S = LIVE_S;
  if (S) (S.owned || []).forEach(u => { u.hp = 1; }); // soldiers always start planning at full health
  resolveBattles(); // works out any missed battles first, so overnight results reach the rollover
  if (holdingDayRollover()) {
    refreshLiveWorld();
    if (S && S.day) DAY = wWeekdayOf(S.day, LIVE.config);
    sanitizePlace();
    return true;
  }
  const changed = rollover();
  refreshLiveWorld(); sanitizePlace(); ensureDaySnap(changed);
  if (changed) queueSave(true);
  return true;
}
function enterPractice() {
  if (PRACTICE_S) S = PRACTICE_S;
  else { try { S = JSON.parse(localStorage.getItem(STORE)) || freshState(); } catch (e) { S = freshState(); } migrateS(S); }
  PRACTICE_S = S; DAY = practiceDay(); MY_COLOR = YOU_COLOR; MY_NAME = "You";
  setupPractice(); sanitizePlace(); ensureDip(); ensureDaySnap(false);
}
function setMode(m) {
  if (LIVE.stream) return;
  if (gameMode === "practice") PRACTICE_S = S; else if (S && S.week) LIVE_S = S;
  gameMode = m; try { localStorage.setItem("lastbanner.mode", m); } catch (e) {}
  if (m === "friends" && syncBattleStream(true)) return;
  if (m === "friends" && enterLive()) { home(); toast("Friends game"); }
  else { gameMode = "practice"; enterPractice(); home(); }
  syncLobby();
}

// ----- saving my orders to the shared game -----
// All writes to my own player doc go through one queue: the database allows one write at a time per doc,
// so overlapping saves (a colour tap's autosave while Register is pressed) used to fail. Transient rejections retry.
let MY_WRITES = Promise.resolve();
function myWrite(op) {
  const { db, uid } = LIVE;
  const run = async () => { for (let i = 0; ; i++) {
    if (db !== LIVE.db || uid !== LIVE.uid) throw new Error("The active game changed.");
    try { return await op(db.doc("players/" + uid)); }
    catch (e) { const c = e && e.code; console.warn("Daily Siege save", i, c || e); if (i >= 4 || c === "invalid_argument" || c === "permission_denied" || c === "not_found") throw e; await new Promise(r => setTimeout(r, 300 * 2 ** i)); } } };
  const p = MY_WRITES.then(run, run); MY_WRITES = p.catch(() => {}); return p;
}
// A profile edit can follow a seal in the write queue, but never submits an order.
async function saveWarTaunts(draft) {
  const { db, uid, config } = LIVE;
  if (!isLive() || !db || LIVE.readOnly || WAR_VIEW || replay?.planningMap) throw new Error("Open your current war to save taunts.");
  const day = liveClock().planDay, war = config.war || 1, lines = wProfileTaunts(draft);
  const changed = () => db !== LIVE.db || uid !== LIVE.uid || !isLive() || (LIVE.config.war || 1) !== war ||
    day !== S.day || day !== liveClock().planDay || (db.serverBattles && LIVE.config.planDay !== day);
  const wait = "The battle is changing over. Reopen War profile once the next day is ready.";
  if (changed()) throw new Error(wait);
  try {
    await myWrite(ref => {
      if (changed()) throw Object.assign(new Error(wait), { code: "permission_denied" });
      return ref.saveTaunts(lines, war, day);
    });
  } catch (e) {
    if (changed() || e.code === "permission_denied") throw new Error(wait);
    throw new Error("Couldn’t save your taunts. Check your connection and try again.");
  }
  if (changed()) return;
  S.banner = { ...S.banner, ...lines };
  const state = LIVE.players[uid].state;
  if (state) state.banner = { ...state.banner, ...lines };
}
// Safeguard: never let a brand-new or emptied state overwrite a saved army. If the shared copy of this week has soldiers and ours has none
// without a sale in between, our copy is the broken one, so we take the saved one back instead of writing.
function stateGuard() {
  const cur = LIVE.players[LIVE.uid], sv = cur && cur.state;
  if (!S || !sv || sv.war !== S.war || sv.week !== S.week || !(sv.owned || []).length || (S.owned || []).length || (S.sells || 0) > (sv.sells || 0)) return false;
  console.warn("Daily Siege: blocked a save that would have wiped the army; restoring the saved state");
  S = JSON.parse(JSON.stringify(sv)); LIVE_S = S; try { const hs = heroState(LIVE.uid, liveClock().week, liveClock().planDay); S.lvl = hs.lvl; S.xp = hs.xp; } catch (e) {}
  toast("Your saved army was restored."); try { render(); } catch (e) {} return true;
}
function queueSave(full) {
  if (LIVE.stream) return;
  if (inLobby() && (LIVE.lobbyEdit || LIVE.registering)) return;
  if (inLobby()) { clearTimeout(saveTimer); saveTimer = setTimeout(async () => { saveTimer = null; if (stateGuard()) return; try { await myWrite(r => r.update({ state: S })); } catch (e) { toast("Couldn't save your choices. Check your connection."); } }, 500); return; }
  if (!isLive() || LIVE.readOnly || sealPending()) return;
  clearTimeout(saveTimer); saveTimer = null;
  // An idle redraw must not mark this device as editing and block a newer save
  // from another phone. The delayed write also checks the order itself.
  const cur = LIVE.players[LIVE.uid];
  if (!full && cur.plans?.[S.day] && LIVE.db.same?.(cur.state, S)) return;
  if (full) writeMine(true); else saveTimer = setTimeout(() => { saveTimer = null; writeMine(false); }, 1200);
}
function flushSave() {
  if (!saveTimer) return;
  clearTimeout(saveTimer); saveTimer = null;
  if (inLobby()) { if (!stateGuard()) myWrite(r => r.update({ state: S })).catch(() => {}); }
  else if (isLive() && !LIVE.readOnly) writeMine(true);
}
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flushSave(); });
}
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", flushSave);
  window.addEventListener("online", () => {
    if (lastSaveErrSig && isLive() && !LIVE.readOnly && S) { lastSaveErrSig = null; queueSave(true); }
  });
}
let lastSaveErrAt = 0, lastSaveErrSig = null, pendingSeal = null;
const sealPending = () => !!pendingSeal && pendingSeal.state === S && pendingSeal.day === S.day;
function sendPlan(ck, state, snap) {
  const cur = LIVE.players[LIVE.uid], plans = {};
  // The local preview stores all plans together. Firestore writes only this day's document.
  if (!LIVE.db.serverBattles) for (const [d, p] of Object.entries(cur.plans || {})) {
    if (d >= ck.week && d < ck.planDay) plans[d] = p;
  }
  plans[ck.planDay] = snap;
  // Freeze the payload before queueing. A later edit, rollover or account switch
  // must not change an in-flight order or its matching private state.
  const doc = JSON.parse(JSON.stringify({ fromWeek: cur.fromWeek || ck.week, joinedAt: cur.joinedAt || Date.now(),
    nick: cur.nick || "", real: cur.real || "", state, plans }));
  return myWrite(ref => ref.set(doc, ck.planDay));
}
async function sealLiveOrders() {
  if (LIVE.stream || sealPending() || LIVE.readOnly || stateGuard()) return;
  if (typeof liveStreamAvailable === "function" && liveStreamAvailable()) {
    toast("Today's battle is still in progress. Orders cannot be saved until it completes.");
    return;
  }
  const ck = liveClock();
  if (S.day !== ck.planDay || holdingDayRollover()) { toast("The day changed. Review today's orders first."); liveChanged(); return; }
  clearTimeout(saveTimer); saveTimer = null;
  const snap = { ...mySnapshot(), sealed: true };
  delete snap.sealedPlan;
  // This copy includes reserves and purchase prices. It stays in private/state,
  // never in the battle orders that other lords can read after the fight.
  const start = { ...planSnapshot(S), _tag: ck.planDay };
  const request = pendingSeal = { state: S, day: ck.planDay, start };
  const sealedSnap = JSON.parse(JSON.stringify(snap));
  const savedAt = Math.max((S.savedAt || 0) + 1, Date.now());
  try {
    await sendPlan(ck, { ...S, locked: true, sealedSnap, sealedStart: start, savedAt }, sealedSnap);
    if (pendingSeal !== request || !sealPending() || !isLive()) return;
    S.sealedStart = start;
    const current = { ...mySnapshot(), sealed: true }; delete current.sealedPlan;
    S.sealedSnap = sealedSnap;
    S.savedAt = savedAt;
    S.locked = JSON.stringify(current) === JSON.stringify(sealedSnap);
    if (S.locked) {
      noteSealed();
      if (typeof autoStartStarting === "function" && autoStartStarting() && window.DS && typeof DS.triggerAutoStart === "function") {
        DS.triggerAutoStart(ck.planDay, LIVE.config?.war || 1);
      }
    }
    else toast("Orders saved. Seal again to include your latest edits.");
  } catch (e) {
    if (pendingSeal === request && sealPending()) toast("Couldn't seal your orders. Check the battle time and connection, then try again.");
    diagLog("seal-failed", e.code || e.message);
  } finally {
    if (pendingSeal === request) {
      const advance = sealPending() && isLive() && liveClock().planDay !== ck.planDay;
      pendingSeal = null;
      if (advance) liveChanged();
      else if (isLive()) render();
    }
  }
}
async function writeMine(full) {
  if (LIVE.stream || WAR_VIEW || replay?.planningMap || !isLive() || sealPending()) return; // a delayed autosave can fire after this device has left the game (signed out, removed, reconnecting)
  if (typeof liveStreamAvailable === "function" && liveStreamAvailable()) {
    if (full) toast("Today's battle is still in progress. Orders cannot be saved until it completes.");
    return;
  }
  if (holdingDayRollover()) { if (full) toast("Close the battle report first so today's orders can save."); return; } // don't overwrite state while waiting for the player to finish the previous day's replay/scoreboard
  if (saving) { saveAgain = true; return; }
  if (stateGuard()) return;
  const ck = liveClock(), cur = LIVE.players[LIVE.uid];
  if (S.day !== ck.planDay) return;
  const snap = S.locked && S.sealedSnap ? S.sealedSnap : mySnapshot();
  const same = LIVE.db.same || ((a, b) => JSON.stringify(a) === JSON.stringify(b));
  // A listener redraw is not a game edit. Compare before advancing savedAt, or a
  // timestamp-only write triggers the next listener redraw and saves indefinitely.
  if (same(cur.state, S) && same(cur.plans?.[ck.planDay], snap)) return;
  const sig = JSON.stringify([{ ...S, savedAt: null }, snap]);
  if (!full && lastSaveErrSig && sig === lastSaveErrSig) return; // don't spam retries on idle renders for the exact same failed payload
  S.savedAt = Math.max((S.savedAt || 0) + 1, Date.now());
  saving = true;
  try {
    await sendPlan(ck, S, snap);
    lastSaveErrSig = null; lastSaveErrAt = 0;
  } catch (e) {
    lastSaveErrSig = sig;
    const now = Date.now(), code = e && e.code;
    if (code === "invalid_argument") { LIVE.readOnly = true; toast("You can watch this game but not play. Ask the host to add you as an Editor."); }
    else if (now - lastSaveErrAt > 30000) {
      lastSaveErrAt = now;
      if (code === "permission-denied" || code === "permission_denied") toast("Orders are locked while the battle runs.");
      else toast("Couldn't save your orders. They'll retry on your next change.");
    }
    diagLog("save-failed", (e && (e.code || e.message)) || e);
  }
  saving = false;
  if (saveAgain) { saveAgain = false; writeMine(false); }
}

// ----- connecting -----
let liveTimer = null;
// the newest battle of this war that this device hasn't shown yet: its report comes before any other pop-up
function unseenBattle() {
  if (gameMode !== "friends" || !isLive()) return null;
  const ck = liveClock(), newest = Object.keys(LIVE.battles).filter(k => LIVE.battles[k].week === ck.week).sort().pop();
  let seen = null; try { seen = localStorage.getItem(seenKey()); } catch (e) {}
  return newest && newest !== seen ? newest : null;
}
// screens the battle report may replace when the result lands while one is open (an earlier pop-up, or orders left open
// overnight); the replaced pop-ups are marked unseen again so they follow the report
const AUTO_POPS = ["spin", "invites", "camp", "seal", "orders"];
function yieldToReport() { if (!sheet) return; if (sheet.type === "camp" && S) { S.mercSeen = null; S.mercIntro = false; } if (sheet.type === "invites" && S) S.invSeen = null; }
function liveChanged() {
  if (typeof syncBattleStream === "function" && syncBattleStream()) return;
  if (WAR_VIEW || replay?.planningMap) return; // Catch up after the saved map has been put away.
  syncLobby();
  if (gameMode === "friends" && isLive()) {
    if (!LIVE.stateLoaded) { if (enterLive()) home(); }
    else { const before = S.day;
      const sv = LIVE.players[LIVE.uid] && LIVE.players[LIVE.uid].state;
      // A taunt saved on another device does not advance the army's savedAt.
      if (sv?.banner && sv.war === S.war && sv.week === S.week) syncProfileTaunts(S, sv.banner);
      if (sv && !sv.lobbyPrep && sv.war === S.war && sv.week === S.week && sv.day === S.day && !saving && !saveTimer && !sealPending() && (sv.savedAt || 0) > (S.savedAt || 0)) {
        S = JSON.parse(JSON.stringify(sv)); LIVE_S = S;
      } else if (sv && sv.war === S.war && sv.week === S.week && (sv.mapRev || 0) > (S.mapRev || 0)) {
        // The private document and the new roster can arrive in either order.
        // Keep local edits and remap once the new layout is actually active.
        S.mapRev = sv.mapRev;
      }
      resolveBattles();
      if (!holdingDayRollover()) {
        const rolled = rollover();
        if (!rolled && S.day === liveClock().planDay && payDays(liveClock())) queueSave(true);
        if (S.day === liveClock().planDay) { const hs2 = heroState(LIVE.uid, liveClock().week, liveClock().planDay); if (S.lvl !== hs2.lvl || S.xp !== hs2.xp) { S.lvl = hs2.lvl; S.xp = hs2.xp; queueSave(true); } }
        refreshLiveWorld(); sanitizePlace(); ensureDaySnap(rolled || S.day !== before); if (rolled || S.day !== before) { queueSave(true); if (mode === "plan" && typeof home === "function") home(); }
      } }
    const newest = unseenBattle();
    if (newest && mode === "plan" && (!sheet || AUTO_POPS.includes(sheet.type)) && LIVE.stateLoaded) { yieldToReport(); openCurtainFor(newest); return; }
  }
  render();
}
let _namesKey = "";
async function refreshNames() {
  if (!LIVE.user) return; const who = LIVE.user;
  const ids = Object.keys(LIVE.players).sort(); if (!ids.length) return;
  const key = (who.uid || "") + "|" + ids.join(",");
  if (LIVE.namesLoaded && key === _namesKey) { applyNicks(); return; }
  try { const nm = await who.profiles(ids); if (who !== LIVE.user) return; LIVE.names = nm; LIVE.namesLoaded = true; _namesKey = key; } catch (e) {}
  applyNicks();
  if (replay && replay.day && replay.res.names) Object.keys(replay.res.names).forEach(pid => { if (pid !== LIVE.uid) replay.res.names[pid] = nameOf(pid); });
  liveChanged();
}

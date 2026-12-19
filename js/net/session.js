// Entering, refreshing and saving the friends game

// ----- entering and refreshing the friends game -----
function refreshLiveWorld() {
  const ck = liveClock(), roster = rosterFor(ck.week), me = roster.findIndex(p => p.uid === LIVE.uid);
  DAY = ck.dayNo;
  const L = seatLayout(roster.length, mapV2For(ck.week));
  const TC = teamColours(); MY_COLOR = TC[LIVE.uid] || SEAT_COLORS[me]; MY_NAME = (LIVE.names[LIVE.uid] && LIVE.names[LIVE.uid].name) || "You";
  const prev = ck.dayNo > 1 ? addDays(ck.planDay, -1) : null, pts = standings(ck.week);
  RIVALS = roster.map((p, i) => ({ p, i })).filter(x => x.i !== me).map(({ p, i }) => {
    let seen = prev ? latestPlan(p, prev, true) : null;
    const pos = L.castles[i], z = zoneFor(pos, L.N, L.castles, L.v2);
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
    const z = zoneFor(rv.pos, L.N, L.castles, L.v2);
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
      const sp = armySpots(rv.pos, L.N).champ;
      if (z.has(`${sp[0]},${sp[1]}`)) RARMY.push({ rid: rv.id, r: sp[0], c: sp[1], champ: true, key: "c-" + rv.cls, lvl: rv.lvl, hp: 1 });
    }
  });
  ensureDip();
  applyLayout(L.N, L.castles[me], RIVALS.map(r => r.pos), L.v2);
}
function payDays(ck) { // base pay once per day; spoils, catch-up, gold transfers and unit health once per battle, even if the result arrives late
  if (!S.paid) { S.paid = {}; for (let d = ck.week; d < S.day; d = addDays(d, 1)) { const b = LIVE.battles[d]; S.paid[d] = b && b.at < PAGE_T0 ? 2 : 1; } }
  const g0 = S.gold;
  let changed = false;
  for (let d = ck.week; d < ck.planDay; d = addDays(d, 1)) {
    const st = S.paid[d] || 0, b = LIVE.battles[d];
    if (st === 2 || (!b && st === 1)) continue;
    const inc = incomeFor(LIVE.uid, ck.week, d);
    S.gold += (st === 0 ? inc.base + inc.castle : 0) + (b ? inc.spoils + inc.catchUp : 0);
    if (b) {
      const mine = b.units && b.units[LIVE.uid];
      (b.transfers || []).forEach(tr => { if (tr.from === LIVE.uid) S.gold -= tr.gold; if (tr.to === LIVE.uid) S.gold += tr.gold; });
      Object.values(b.mercs || {}).forEach(h => { if (h.pid === LIVE.uid) S.gold -= h.gold; });
      if (b.rapier) { // the Divine Rapier changes hands with whoever carried it off the field
        if (b.rapier.from === LIVE.uid) S.items = (S.items || []).filter(k => k !== "rapier");
        if (b.rapier.to === LIVE.uid && !(S.items || []).includes("rapier")) { S.items = S.items || []; if (S.items.length >= ITEM_SLOTS) { const gone = S.items.shift(); S.gold += Math.floor(itemCost(gone) / 2); } S.items.push("rapier"); }
      }
      if (b.santaKill && b.santaKill.pid === LIVE.uid && b.santaKill.item && ITEMS[b.santaKill.item]) {
        const skIt = b.santaKill.item; S.items = S.items || [];
        if (S.items.length < ITEM_SLOTS && !S.items.includes(skIt)) {
          S.items.push(skIt);
          if (S.daySnap && S.daySnap._tag === S.day && !(S.daySnap.items || []).includes(skIt)) S.daySnap.items = (S.daySnap.items || []).concat(skIt);
        } else S.gold += itemCost(skIt);
      }
      S.owned.forEach(u => { u.hp = 1; });
      S.owned.forEach(u => { if (UNITS[u.type].cool) { if (mine && mine[u.id] !== undefined) { u.cool = UNITS[u.type].cool; const k = placedAt(u.id); if (k) delete S.place[k]; } else u.cool = Math.max(0, (u.cool || 0) - 1); } });
      S.paid[d] = 2;
    } else S.paid[d] = 1;
    changed = true;
  }
  if (changed && S.daySnap && S.daySnap._tag === S.day) S.daySnap.gold = (S.daySnap.gold || 0) + (S.gold - g0);
  return changed;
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
  if (S.day === ck.planDay) return false;
  const g0 = S.gold;
  payDays(ck);
  S.ultArm = false; S.locked = false; S.sealedSnap = null; S.contract = null; S.offers = Object.fromEntries(Object.entries(S.offers || {}).filter(([, o]) => o.day === addDays(ck.planDay, -1))); S.replies = {}; S.bids = {}; S.bets = {}; S.itemBought = {}; S.livePacts = []; S.liveDip = []; S.phase = "muster"; Object.values(S.diplo).forEach(d => { d.clues = []; });
  S.gain = S.gold - g0; S.day = ck.planDay; S.pactAct = {}; S.pactWhen = {}; S.pactAll = null; pickReset();
  { const hs = heroState(LIVE.uid, ck.week, ck.planDay); S.lvl = hs.lvl; S.xp = hs.xp; }
  return true;
}
function enterLobbyState() {
  const mine = LIVE.players[LIVE.uid] || {};
  if (LIVE_S && LIVE_S.lobbyPrep) S = LIVE_S;
  else if (!S || !S.lobbyPrep) { const st = mine.state ? JSON.parse(JSON.stringify(mine.state)) : null;
    S = (st && st.lobbyPrep) ? st : Object.assign(freshLiveState(liveClock()), { cls: (st && st.cls) || "warrior", banner: (st && st.banner) || defaultBanner(), ob: 0, lobbyPrep: true }); }
  if (mine.fromWeek && mine.fromWeek !== "0000-00-00" && LIVE.db) { // an old "next week" sign-up: pull it into this war so the roster includes them when registration closes
    mine.fromWeek = "0000-00-00"; myWrite(r => r.update({ fromWeek: "0000-00-00" })).catch(() => {}); }
  LIVE.stateLoaded = true; LIVE_S = S; MY_COLOR = teamColour(LIVE.uid); MY_NAME = (LIVE.names[LIVE.uid] && LIVE.names[LIVE.uid].name) || "You";
}
function holdingDayRollover() {
  if (gameMode !== "friends" || !isLive() || !S) return false;
  const ck = liveClock();
  if (S.war !== (LIVE.config.war || 1) || S.week !== ck.week || S.lobbyPrep || !(S.day < ck.planDay)) return false;
  if (mode === "battle" || (sheet && (sheet.type === "daycurtain" || sheet.type === "report"))) return true;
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
  if (gameMode === "practice") PRACTICE_S = S; else if (S && S.week) LIVE_S = S;
  gameMode = m; try { localStorage.setItem("lastbanner.mode", m); } catch (e) {}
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
  if (sealPending() || LIVE.readOnly || stateGuard()) return;
  const ck = liveClock();
  if (S.day !== ck.planDay || holdingDayRollover()) { toast("The day changed. Review today's orders first."); liveChanged(); return; }
  clearTimeout(saveTimer); saveTimer = null;
  const snap = { ...mySnapshot(), sealed: true };
  delete snap.sealedPlan;
  const request = pendingSeal = { state: S, day: ck.planDay };
  const sealedSnap = JSON.parse(JSON.stringify(snap));
  const savedAt = Math.max((S.savedAt || 0) + 1, Date.now());
  try {
    await sendPlan(ck, { ...S, locked: true, sealedSnap, savedAt }, sealedSnap);
    if (pendingSeal !== request || !sealPending() || !isLive() || liveClock().planDay !== ck.planDay) return;
    const current = { ...mySnapshot(), sealed: true }; delete current.sealedPlan;
    S.sealedSnap = sealedSnap;
    S.savedAt = savedAt;
    S.locked = JSON.stringify(current) === JSON.stringify(sealedSnap);
    if (S.locked) noteSealed();
    else toast("Orders saved. Seal again to include your latest edits.");
  } catch (e) {
    if (pendingSeal === request && sealPending()) toast("Couldn't seal your orders. Check the battle time and connection, then try again.");
    diagLog("seal-failed", e.code || e.message);
  } finally {
    if (pendingSeal === request) { pendingSeal = null; if (isLive()) render(); }
  }
}
async function writeMine(full) {
  if (WAR_VIEW || !isLive() || sealPending()) return; // a delayed autosave can fire after this device has left the game (signed out, removed, reconnecting)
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
  if (typeof WAR_VIEW !== "undefined" && WAR_VIEW) return; // a finished war's battle is on screen: catch up when it closes
  syncLobby();
  if (gameMode === "friends" && isLive()) {
    if (!LIVE.stateLoaded) { if (enterLive()) home(); }
    else { const before = S.day;
      const sv = LIVE.players[LIVE.uid] && LIVE.players[LIVE.uid].state;
      if (sv && sv.war === S.war && sv.week === S.week && sv.day === S.day && !saving && !saveTimer && !sealPending() && (sv.savedAt || 0) > (S.savedAt || 0)) {
        S = JSON.parse(JSON.stringify(sv)); LIVE_S = S;
      } else if (sv && sv.war === S.war && sv.week === S.week && (sv.mapRev || 0) > (S.mapRev || 0)) {
        S.place = JSON.parse(JSON.stringify(sv.place || {}));
        if (sv.walls) S.walls = JSON.parse(JSON.stringify(sv.walls));
        if (sv.placeCastle) S.placeCastle = sv.placeCastle.slice();
        if (sv.placeN) S.placeN = sv.placeN;
        if (sv.sealedSnap) S.sealedSnap = JSON.parse(JSON.stringify(sv.sealedSnap));
        S.mapRev = sv.mapRev;
        if (sv.daySnap && S.daySnap && S.daySnap._tag === sv.daySnap._tag && sv.daySnap.place) S.daySnap.place = JSON.parse(JSON.stringify(sv.daySnap.place));
      }
      resolveBattles();
      if (!holdingDayRollover()) {
        const rolled = rollover(); if (!rolled && S.day === liveClock().planDay && payDays(liveClock())) { const hs = heroState(LIVE.uid, liveClock().week, liveClock().planDay); queueSave(true); }
        if (S.day === liveClock().planDay) { const hs2 = heroState(LIVE.uid, liveClock().week, liveClock().planDay); if (S.lvl !== hs2.lvl || S.xp !== hs2.xp) { S.lvl = hs2.lvl; S.xp = hs2.xp; if (S.daySnap && S.daySnap._tag === S.day) { S.daySnap.lvl = S.lvl; S.daySnap.xp = S.xp; } queueSave(true); } }
        refreshLiveWorld(); sanitizePlace(); ensureDaySnap(rolled || S.day !== before); if (S.day !== before) queueSave(true);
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

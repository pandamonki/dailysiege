// Fighting the daily battles on the server.
//
// When a game's lock time has passed, read everyone's orders (which only the server can do), fight
// the battle with the game's own code, save the result, and move the game on to the next day.
const { Timestamp, FieldPath, FieldValue } = require("firebase-admin/firestore");
const { isDeepStrictEqual } = require("node:util");
const { loadGame, SIM_FILES, WORLD_FILES } = require("./game");
const { currentEngine } = require("./replay-engine");
const { startDate, STREAM_GRACE_MS } = require("./clock");
const { notifyBattle, deliverBattleBatch, remindUnsealed } = require("./notify");

let game;
const g = () => game || (game = loadGame([...SIM_FILES, ...WORLD_FILES]));
// Battles are saved by date. Testing skips can carry one war's dates past the next war's start, so from the second war a battle is
// saved as "date~wN" and dates never clash between wars. (Wars that began before this kept plain dates: both are read.)
const battleId = (day, war) => ((war || 1) > 1 ? `${day}~w${war}` : day), dayOf = id => String(id).split("~")[0];
async function battleSaved(gameRef, day, war) {
  if ((await gameRef.collection("battles").doc(battleId(day, war)).get()).exists) return true;
  if ((war || 1) > 1) { const p = await gameRef.collection("battles").doc(day).get(); return p.exists && (p.get("war") || 1) === war; }
  return false;
}
const plain = v => JSON.parse(JSON.stringify(v)); // drops undefined, which the database refuses

// Capture the engine alongside both ordinary and recovered results. Only the
// digest is stored with a battle, regardless of how many wars use that engine.
let engineId;
async function loadBalanceOverrides(db) {
  try {
    const snap = await db.collection("config").doc("balance").get();
    const ov = snap.exists && snap.data()?.overrides;
    return (ov && typeof ov === "object" && !Array.isArray(ov) && Object.keys(ov).length) ? ov : null;
  } catch {
    return null;
  }
}
async function loadEventConfig(db) {
  try {
    const snap = await db.collection("config").doc("events").get();
    const ev = snap.exists && snap.data()?.events;
    return (ev && typeof ev === "object" && !Array.isArray(ev)) ? ev : null;
  } catch {
    return null;
  }
}
function battleRecord(W, day, now, war, balanceOverrides = null, eventConfig = null) {
  engineId ||= currentEngine().id;
  const apply = g().get("applyBalanceOverrides");
  const applied = typeof apply === "function" ? plain(apply(balanceOverrides || null)) : {};
  const applyEv = g().get("applyEventConfig");
  if (typeof applyEv === "function") applyEv(eventConfig || null);
  const rec = { ...plain(g().get("fightDay")(W, day, now)), war, engineId };
  if (applied && Object.keys(applied).length && rec.inputs) rec.inputs.balanceOverrides = applied;
  return rec;
}

// Everything the battle needs, in the shape the game's own code expects (see js/net/world.js).
const battleDiplomacy = (gameRef, war, day) => gameRef.collection("diplomacy")
  .where("war", "==", war).where("day", "==", day);
const battleAgreements = snap => snap.docs.filter(d => d.get("type") !== "proposal" &&
  (d.get("type") !== "backing" || d.get("status") === "accepted")).map(d => d.data());
async function loadWorld(gameRef, cfg, day, profiles = null) {
  const config = Object.assign({}, cfg, { startDate: startDate(cfg) }), war = cfg.war || 1;
  const week = g().get("wWeekOf")({ config }, day), byDay = FieldPath.documentId(); // documents are named by their date
  const profileTaunts = g().get("wProfileTaunts");
  const [pubs, battles, pacts] = await Promise.all([
    profiles || gameRef.collection("players").get(),
    gameRef.collection("battles").where(byDay, ">=", week).get(),
    battleDiplomacy(gameRef, war, day).get(),
  ]);
  const W = { config, players: {}, battles: {}, diplomacy: battleAgreements(pacts) };
  battles.forEach(d => { const b = d.data(), k = dayOf(d.id); if ((b.war || 1) === war && k < day) W.battles[k] = b; });
  // bots made before bots had a class saved fought as Warriors: give each a class, nobody else's where possible, and save it so it stays put
  const enabledFn = g().get("enabledClasses"), heroes = typeof enabledFn === "function" ? enabledFn(day) : Object.keys(g().get("CLASSES")), taken = {}; pubs.docs.forEach(d => { const c = d.get("cls"); if (c) taken[c] = (taken[c] || 0) + 1; });
  const bots = pubs.docs.filter(d => d.get("bot") && !d.get("left")).sort((a, b) => (a.get("joinedAt") || 0) - (b.get("joinedAt") || 0) || (a.id < b.id ? -1 : 1)), seen = new Set();
  const noCls = bots.filter(d => { const c = d.get("cls"), ok = heroes.includes(c) && (!seen.has(c) || seen.size >= heroes.length); if (ok) seen.add(c); return !ok; }); // no class, or a repeat while some class is unused
  noCls.forEach(d => { const c = d.get("cls"); if (taken[c]) taken[c]--; }); // their old class no longer counts as taken
  const botCls = {}; noCls.forEach((d, i) => { const c = heroes.map((h, j) => [h, taken[h] || 0, (j - i + heroes.length * 9) % heroes.length]).sort((a, b) => a[1] - b[1] || a[2] - b[2])[0][0]; taken[c] = (taken[c] || 0) + 1; botCls[d.id] = c; d.ref.update({ cls: c }).catch(e => console.warn("Daily Siege: saving a bot's class failed", d.id, e && e.message)); });
  await Promise.all(pubs.docs.map(async d => {
    const pub = d.data();
    if (pub.left || pub.pending) return; // not fighting: no need to read their orders
    const mid = pub.startLvl > 1 ? { startLvl: pub.startLvl, startLvlWeek: pub.startLvlWeek || null, startDay: pub.startDay || null } : {};
    const teamF = pub.team ? { team: pub.team } : {};
    if (pub.bot) { W.players[d.id] = { fromWeek: pub.fromWeek, joinedAt: pub.joinedAt, nick: pub.nick || "", real: pub.real || "", bot: true, ...teamF, ...mid, state: { cls: botCls[d.id] || pub.cls || "warrior", banner: pub.banner || null }, plans: {} }; return; } // a bot has no saved state or orders: the game works its orders out
    const [state, orders] = await Promise.all([d.ref.collection("private").doc("state").get(), d.ref.collection("orders").where(byDay, ">=", week).get()]);
    const plans = {}; orders.forEach(o => { const p = o.data(); if ((p.war || 1) === war && o.id <= day) plans[o.id] = p; });
    const st = state.exists ? state.data() : {};
    // Only the public profile is locked at the deadline. Never pick up speech
    // from a private draft, even if the player cleared the entire public banner.
    const banner = { ...(st.banner || pub.banner), ...plain(profileTaunts(pub.banner)) };
    W.players[d.id] = { fromWeek: pub.fromWeek, joinedAt: pub.joinedAt, nick: pub.nick || "", real: pub.real || "", ...teamF, ...mid, state: Object.assign({}, st, { cls: pub.cls || st.cls, banner }), plans };
  }));
  const gcock = typeof g().get("wGoldenCock") === "function" ? g().get("wGoldenCock")(config.hall, W.players) : null;
  if (gcock && W.players[gcock] && W.players[gcock].state) {
    const b0 = W.players[gcock].state.banner || g().get("defaultBanner")();
    W.players[gcock].state.banner = { ...b0, em: "gpenis" };
  }
  return W;
}

// Lock the war's lords: everyone registered (not still joining, not removed) when registration closed, bots included.
// Also publish each human lord's chosen hero from their private state so every hero appears on the map as soon as
// the war begins, without waiting for each player to open the app.
// Written once per war; a war already under way without one gets it the first time the server looks at it.
async function lockRoster(gameRef, cfg, { now = Date.now() } = {}) {
  const war = cfg.war || 1, week = startDate(cfg);
  if (!week || cfg.lobby && !cfg.startDate && !(cfg.lobbyEnds && now >= cfg.lobbyEnds)) return cfg; // registration still open
  const hasRoster = !!(cfg.roster && (cfg.roster.war || 1) === war && cfg.roster.week === week);
  if (hasRoster && cfg.roster.heroes) return cfg;
  const pubs = await gameRef.collection("players").get();
  const active = pubs.docs.filter(d => !d.get("left") && !d.get("pending") && Number(d.get("sitOutWar")) !== war);
  if (!hasRoster && !cfg.startDate && active.some(d => !d.get("bot") && Number(d.get("readyWar")) !== war)) return cfg; // wait until all seated human lords are ready before starting
  const uids = active.map(d => d.id).sort();
  const roster = hasRoster ? Object.assign({}, cfg.roster, { heroes: true }) : { war, week, uids, at: now, heroes: true };
  const classes = g().get("CLASSES");
  const states = await Promise.all(active.map(d => (d.get("bot") ? null : d.ref.collection("private").doc("state").get())));
  const batch = gameRef.firestore.batch();
  batch.update(gameRef, { roster, ...(cfg.startDate ? {} : { startDate: week }) });
  active.forEach((d, i) => {
    if (d.get("bot")) return;
    const st = states[i], cls = st && st.exists ? st.get("cls") : null;
    if (cls && classes[cls] && d.get("cls") !== cls) batch.update(d.ref, { cls });
  });
  await batch.commit();
  console.log("Daily Siege: roster locked", gameRef.id, war, week, roster.uids.length);
  return Object.assign({}, cfg, { roster, ...(cfg.startDate ? {} : { startDate: week }) });
}

// Lock rosters and reveal heroes for any game whose registration closing time has passed (when nobody tapped Begin).
async function lockClosedLobbies(db, { now = Date.now() } = {}) {
  const snap = await db.collection("games").where("lobbyEnds", "<=", now).get(), locked = [];
  for (const d of snap.docs) {
    const cfg = d.data(), war = cfg.war || 1, week = startDate(cfg);
    if (!week || (cfg.roster && (cfg.roster.war || 1) === war && cfg.roster.week === week && cfg.roster.heroes)) continue;
    try { await lockRoster(d.ref, cfg, { now }); locked.push(d.id); }
    catch (e) { console.error("Daily Siege: locking closed lobby failed", d.id, e); }
  }
  return locked;
}

// A seal event can arrive late or twice. Only consider its own planning day, after
// registration has actually closed (the lobby flag itself stays set during play).
function checkEarlyAutoStart(db, gameId, { day, war, now, send, notifyBatch = null } = {}) {
  return resolveDue(db, gameId, { now, send, maxDays: 1, early: { day, war }, notifyBatch });
}

function autoStartNextAt(cfg) {
  const gap = Number(cfg && cfg.autoStartGap) || 0;
  if (!(gap > 0) || !cfg.resolvedAt) return 0;
  // Day 1 of a new war has no prior battle in this war, so never wait on a previous war's resolvedAt.
  if (cfg.startDate && cfg.planDay === cfg.startDate) return 0;
  const ms = typeof cfg.resolvedAt.toMillis === "function" ? cfg.resolvedAt.toMillis() : Number(cfg.resolvedAt) || 0;
  return ms > 0 ? ms + gap * 36e5 : 0;
}

function canAutoStart(cfg, event, now) {
  if (cfg.autoStart !== true || !cfg.planDay || cfg.clockWar !== cfg.war) return false;
  if (event.day !== undefined && event.day !== cfg.planDay) return false;
  if (event.war !== undefined && event.war !== cfg.war) return false;
  const nextAt = autoStartNextAt(cfg);
  if (nextAt && now < nextAt) return false;
  // A scheduled close can precede the next roster sweep by up to five minutes.
  if (cfg.startDate) return true;
  return cfg.lobbyEnds && cfg.lobbyEnds <= now && startDate(cfg) === cfg.planDay;
}

// Use the same seats as the simulator. A public seal is a cheap way to rule out
// incomplete turns before loading private orders, never proof of a saved order.
function readyRoster(cfg, profiles) {
  const players = {};
  for (const d of profiles.docs) if (!d.get("left") && !d.get("pending")) players[d.id] = d.data();
  const seats = g().get("wRoster")({ config: cfg, players }, cfg.startDate);
  const humans = seats.filter(p => !p.bot);
  if (seats.length < 2 || !humans.length || !humans.every(p => p.sealedFor === cfg.planDay && p.war === cfg.war)) return null;
  return seats.map(p => ({ uid: p.uid, bot: !!p.bot }));
}

/**
 * Fight every battle of this game that is due at `now`, oldest first.
 * Safe to call at any time and from several places at once: each day is claimed in a transaction,
 * so a battle is fought and saved exactly once.
 * @returns {Promise<{ day: string, fought: boolean, lords: number }[]>} the days moved past
 */
// force (testing mode only): fight the day being planned now, whatever the time, and move the game's clock a day ahead (testSkew)
async function resolveDue(db, gameId, { now: fixedTime, maxDays = 8, send = null, force = false, early = null, notifyBatch = null } = {}) {
  const now = fixedTime ?? Date.now();
  const gameRef = db.collection("games").doc(gameId), done = [];
  const { addDays, lockInstant, wRoster, wWeekOf } = { addDays: g().get("addDays"), lockInstant: g().get("lockInstant"), wRoster: g().get("wRoster"), wWeekOf: g().get("wWeekOf") };
  for (let i = 0; i < maxDays; i++) {
    const snap = await gameRef.get(); if (!snap.exists) break;
    const settings = snap.data();
    if (settings.battleStream?.war === (settings.war || 1) && now < settings.battleStream.endsAt.toMillis()) break;
    if (early && !canAutoStart(settings, early, now)) break;
    const cfg = await lockRoster(gameRef, settings, { now }), day = cfg.planDay;
    if (!day) break;
    // the lock is worked out from the game's own settings, so a stored lock time that is missing or has drifted cannot hold a battle back
    const sk = (cfg.testSkew || 0) * 864e5, lockAt = cfg.tz && cfg.lockHour !== undefined ? lockInstant(day, cfg.tz, cfg.lockHour) - sk : cfg.nextLockAt ? cfg.nextLockAt.toMillis() : null;
    if (!early && !(force && i === 0) && (lockAt === null || now < lockAt)) break; // nothing due
    let profiles, seats;
    if (early) {
      if (wWeekOf({ config: cfg }, day) !== cfg.startDate) break; // day seven has already resolved
      profiles = await gameRef.collection("players").get();
      seats = readyRoster(cfg, profiles);
      if (!seats) break;
    }
    const [W, balOv, evCfg, saved] = await Promise.all([
      loadWorld(gameRef, cfg, day, profiles),
      loadBalanceOverrides(db),
      loadEventConfig(db),
      battleSaved(gameRef, day, cfg.war || 1),
    ]);
    const lords = wRoster(W, wWeekOf(W, day)).length;
    const humans = early && seats.filter(s => !s.bot);
    if (early && !humans.every(({ uid }) => W.players[uid].plans[day]?.sealed === true)) break;
    // a battle needs two lords; with fewer, the day simply passes
    const doc = lords >= 2 ? battleRecord(W, day, now, cfg.war || 1, balOv, evCfg) : null;
    const next = addDays(day, 1), after = addDays(day, 2);
    const claimed = await db.runTransaction(async tx => {
      const cur = (await tx.get(gameRef)).data();
      if (!cur || cur.planDay !== day || (cur.war || 1) !== (cfg.war || 1)) return false; // someone else fought it, or a new war began
      // A live departure or signing can race the simulation, especially at auto-start.
      const currentDip = await tx.get(battleDiplomacy(gameRef, cfg.war || 1, day));
      if (!isDeepStrictEqual(battleAgreements(currentDip), W.diplomacy)) return "retry";
      if (early) {
        // Simulation runs outside the transaction. If someone reopened, replaced
        // orders or changed seats during it, don't commit a stale battle.
        if (cur.autoStart !== true || cur.startDate !== cfg.startDate || cur.clockWar !== cur.war) return false;
        const nextAt = autoStartNextAt(cur);
        if (nextAt && now < nextAt) return false;
        const players = gameRef.collection("players"), current = await tx.get(players);
        if (!isDeepStrictEqual(readyRoster(cur, current), seats)) return false;
        const orders = await tx.getAll(...humans.map(({ uid }) => players.doc(uid).collection("orders").doc(day)));
        if (!orders.every((o, j) => isDeepStrictEqual(o.data(), W.players[humans[j].uid].plans[day]))) return false;
        // Speech can change during simulation without changing the battle result.
        // Copy nested hero taunts from the simulator VM into plain Firestore values.
        const profileTaunts = g().get("wProfileTaunts");
        for (const { uid } of humans) {
          const banner = current.docs.find(d => d.id === uid).get("banner");
          const plan = doc.inputs.plans.find(p => p.pid === uid);
          plan.banner = { ...plan.banner, ...plain(profileTaunts(banner)) };
        }
      }
      let skew = (cur.testSkew || 0) + (force ? 1 : 0);
      if (early && cur.tz && cur.lockHour !== undefined) {
        const nextLock = lockInstant(next, cur.tz, cur.lockHour);
        // Pull the next day's fallback deadline back to the next daily battle slot (at least 3h ahead so nobody is rushed).
        while (nextLock - (skew + 1) * 864e5 > now + 3 * 36e5) skew++;
      }
      const sk2 = skew * 864e5;
      const battleRef = gameRef.collection("battles").doc(battleId(day, cur.war || 1));
      const bountyQRef = gameRef.collection("server").doc("bounties");
      const bqSnap = await tx.get(bountyQRef);
      const curWarNo = cur.war || 1;
      const curActiveB = cur.bounties && cur.bounties.war === curWarNo ? (cur.bounties.active || {}) : {};
      const qData = bqSnap.exists && bqSnap.data().war === curWarNo ? bqSnap.data() : null;
      const curPendingB = (qData && qData.pending && qData.pending[day]) || {};
      const settlePB = g().get("settlePlayerBounties");
      const nextB = typeof settlePB === "function" ? settlePB(doc || {}, curActiveB, curPendingB) : { nextActive: {}, nextAdded: {} };
      const hasNextB = Object.keys(nextB.nextActive).length > 0;
      const bountyUpdate = hasNextB ? { bounties: { war: curWarNo, day: next, active: plain(nextB.nextActive), added: plain(nextB.nextAdded) } } : (cur.bounties ? { bounties: FieldValue.delete() } : {});
      if (qData && qData.pending && Object.prototype.hasOwnProperty.call(qData.pending, day)) {
        const restPending = { ...qData.pending };
        delete restPending[day];
        tx.set(bountyQRef, { war: curWarNo, pending: restPending });
      }
      let battleStream = FieldValue.delete();
      if (doc && !saved && !(await tx.get(battleRef)).exists) {
        tx.create(battleRef, doc);
        // Give viewers a brief beat to load the fight after publication. The saved
        // duration includes slow motion so planning stays closed until the last frame.
        // A delayed recovery or a host's test skip must not interrupt today's planning.
        const published = fixedTime ?? Date.now();
        if (!force && lockAt !== null && published < lockAt + STREAM_GRACE_MS) {
          const starts = published + 1000;
          battleStream = { day, war: doc.war, startsAt: Timestamp.fromMillis(starts),
            endsAt: Timestamp.fromMillis(starts + Math.round(doc.duration * 1000)) };
        }
      }
      tx.update(gameRef, { battleStream, ...bountyUpdate, ...(doc ? {} : { skipDays: FieldValue.arrayUnion(day) }), planDay: next, nextPlanDay: after, nextLockAt: Timestamp.fromMillis(lockInstant(next, cur.tz, cur.lockHour) - sk2), lockAfter: Timestamp.fromMillis(lockInstant(after, cur.tz, cur.lockHour) - sk2), clockWar: cur.war || 1, resolvedAt: Timestamp.fromMillis(now), ...(skew !== (cur.testSkew || 0) ? { testSkew: skew } : {}) });
      return true;
    });
    if (claimed === "retry") { i--; continue; }
    if (!claimed) break;
    const last = g().get("wWeekdayOf")(day, Object.assign({}, cfg, { startDate: startDate(cfg) })) === 7;
    if (force) { done.push({ day, fought: !!doc, lords }); if (last) await endWar(db, gameRef, now).catch(e => console.error("Daily Siege: ending the war failed", gameId, e)); break; }
    done.push({ day, fought: !!doc, lords });
    // tell the lords (only the newest battle when catching up on several days); a failed notification never fails the battle
    if (doc && send && now < lockInstant(next, cfg.tz, cfg.lockHour) - ((cfg.testSkew || 0) + (force ? 1 : 0)) * 864e5) {
      if (Array.isArray(notifyBatch)) notifyBatch.push({ gameRef, gameId, warName: cfg.name || "", dayKey: day, doc });
      else await notifyBattle(db, gameRef, day, doc, send, { warName: cfg.name || "" }).catch(e => console.error("Daily Siege: notifications failed", gameId, e));
    }
    if (last) { await endWar(db, gameRef, now).catch(e => console.error("Daily Siege: ending the war failed", gameId, e)); break; } // day 7 was the last battle of the war
  }
  return done;
}

function warBronson(stats, names, war) {
  const cmp = g().get("compareStandings");
  const ranked = Object.keys(stats).sort((a, b) => cmp(a, b, stats, "war" + war));
  const bronPid = ranked.length >= 2 && ranked.some(pid => stats[pid].pts > 0) ? ranked[ranked.length - 1] : null;
  return { ranked, bronson: bronPid ? { pid: bronPid, name: names[bronPid] || "A lord", pts: stats[bronPid].pts } : null };
}

function buildWarHallSummary(warBattles, names, war, modeId = null) {
  const s = g().get("buildWarHallSummary")(warBattles, names, war, modeId);
  return s ? plain(s) : null;
}

function hallVisualFromSummary(summary, pid) {
  const r = summary && Array.isArray(summary.rank) ? summary.rank.find(x => x && x.pid === pid) : null;
  if (!r) return {};
  return {
    ...(r.color ? { color: r.color } : {}),
    ...(r.banner ? { banner: r.banner } : {}),
    ...(r.cls ? { cls: r.cls } : {}),
  };
}

function pubFullNames(pubs) {
  const label = g().get("lordLabel");
  const short = {}, full = {};
  pubs.forEach(d => {
    const p = d.data();
    short[d.id] = p.nick || p.real || "A lord";
    full[d.id] = (label && label(p)) || short[d.id];
  });
  return { short, full };
}

/**
 * The war is over (its 7th battle has been fought): record the winner in the game's hall of fame and open registration for the next war,
 * the same way the host's "Start a new war" does. Everyone stays registered (with their hero and banner); the host decides whether
 * registration closes by itself (cfg.nextClose hours after the war, e.g. 24) or when they press Begin (0, the default).
 */
async function endWar(db, gameRef, now) {
  const snap = await gameRef.get(); if (!snap.exists) return; const cfg = snap.data(), war = cfg.war || 1;
  if ((cfg.hall || []).some(h => h.war === war && (!h.frontId || h.frontId === gameRef.id))) return; // already ended
  const [battles, pubs] = await Promise.all([gameRef.collection("battles").get(), gameRef.collection("players").get()]);
  const warBattles = {}, stats = {};
  battles.forEach(d => {
    const b = d.data();
    if ((b.war || 1) !== war) return;
    warBattles[dayOf(d.id)] = b;
    (b.results || []).forEach(r => {
      const s = stats[r.pid] || (stats[r.pid] = { pts: 0, wins: 0, castles: 0, kills: 0, dmg: 0 });
      s.pts += r.points || 0; if (r.place === 1) s.wins += 1; s.castles += r.castles || 0; s.kills += r.kills || 0; s.dmg += r.dmg || 0;
    });
  });
  const { short: names, full: fullNames } = pubFullNames(pubs);
  const { ranked, bronson: rawBronson } = warBronson(stats, names, war);
  const summary = buildWarHallSummary(warBattles, fullNames, war, cfg.modeId || null);
  const top = ranked.slice(0, 3).map(pid => ({ pid, name: names[pid] || "A lord", pts: stats[pid].pts, ...hallVisualFromSummary(summary, pid) }));
  const bronson = rawBronson ? { ...rawBronson, ...hallVisualFromSummary(summary, rawBronson.pid) } : null;
  const warGC = g().get("warGoldenCock");
  const goldenCock = typeof warGC === "function" ? plain(warGC(summary)) : null;
  const entry = top.length ? { war, at: now, top, ...(bronson ? { bronson } : {}), ...(goldenCock ? { goldenCock } : {}), ...(summary ? { summary } : {}) } : null;
  const hall = (cfg.hall || []).concat(entry ? [entry] : []).slice(-50);
  const close = +cfg.nextClose > 0 ? +cfg.nextClose : 0, b = db.batch();
  b.update(gameRef, { war: war + 1, lobby: true, lobbyEnds: close ? now + close * 36e5 : FieldValue.delete(), createdAt: now, hall });
  pubs.forEach(d => {
    const p = d.data();
    if (p.left) return;
    const patch = { fromWeek: "0000-00-00" };
    if (goldenCock && goldenCock.pid) {
      if (d.id === goldenCock.pid) patch["banner.em"] = "gpenis";
      else if (p.banner && p.banner.em === "gpenis") patch["banner.em"] = "none";
    }
    b.update(d.ref, patch);
  });
  await b.commit();
}

// One-off idempotent backfill: populates missing `bronson` entries on past wars in `hall` from saved battle results.
async function backfillBronsonHall(db, { now = Date.now() } = {}) {
  const markerRef = db.collection("config").doc("bronsonBackfill");
  const marker = await markerRef.get();
  if (marker.exists && marker.data()?.done) return { skipped: true };
  const games = await db.collection("games").get();
  let updatedGames = 0, updatedWars = 0;
  for (const gd of games.docs) {
    const cfg = gd.data() || {}, hall = Array.isArray(cfg.hall) ? cfg.hall : [];
    if (!hall.some(h => h && h.war && !h.bronson)) continue;
    const [battles, pubs] = await Promise.all([gd.ref.collection("battles").get(), gd.ref.collection("players").get()]);
    const names = {}; pubs.forEach(d => { const p = d.data(); names[d.id] = p.nick || p.real || "A lord"; });
    const byWar = {};
    battles.forEach(d => {
      const b = d.data(), w = b.war || 1;
      const stats = byWar[w] || (byWar[w] = {});
      (b.results || []).forEach(r => {
        const s = stats[r.pid] || (stats[r.pid] = { pts: 0, wins: 0, castles: 0, kills: 0, dmg: 0 });
        s.pts += r.points || 0; if (r.place === 1) s.wins += 1; s.castles += r.castles || 0; s.kills += r.kills || 0; s.dmg += r.dmg || 0;
      });
    });
    let changed = false;
    const nextHall = hall.map(h => {
      if (!h || !h.war || h.bronson) return h;
      const stats = byWar[h.war];
      if (!stats) return h;
      const { bronson } = warBronson(stats, names, h.war);
      if (!bronson) return h;
      changed = true; updatedWars++;
      return { ...h, bronson };
    });
    if (changed) { await gd.ref.update({ hall: nextHall }); updatedGames++; }
  }
  await markerRef.set({ done: true, at: now, updatedGames, updatedWars });
  return { updatedGames, updatedWars };
}

// One-off idempotent backfill: freezes full-war stats, banners, colours & awards onto past `hall` entries from saved
// battle results so scores, colours and prizes never drift as older battles age past the client's 10-day recording window.
async function backfillWarSummaryHall(db, { now = Date.now() } = {}) {
  const markerRef = db.collection("config").doc("warSummaryBackfill");
  const marker = await markerRef.get();
  if (marker.exists && marker.data()?.done) return { skipped: true };
  const games = await db.collection("games").get();
  let updatedGames = 0, updatedWars = 0;
  for (const gd of games.docs) {
    const cfg = gd.data() || {}, hall = Array.isArray(cfg.hall) ? cfg.hall : [];
    const needsEntry = h => h && h.war && (
      !h.summary
      || !Array.isArray(h.summary.prizes)
      || (Array.isArray(h.top) && h.top.some(t => t && !t.color))
      || (h.bronson && !h.bronson.color)
    );
    if (!hall.some(needsEntry)) continue;
    const [battles, pubs] = await Promise.all([gd.ref.collection("battles").get(), gd.ref.collection("players").get()]);
    const { full: fullNames } = pubFullNames(pubs);
    const byWar = {};
    battles.forEach(d => {
      const b = d.data(), w = b.war || 1;
      const map = byWar[w] || (byWar[w] = {});
      map[dayOf(d.id)] = b;
    });
    let changed = false;
    const nextHall = hall.map(h => {
      if (!needsEntry(h)) return h;
      const summary = h.summary && Array.isArray(h.summary.prizes) ? h.summary : buildWarHallSummary(byWar[h.war], fullNames, h.war);
      if (!summary) return h;
      const top = Array.isArray(h.top)
        ? h.top.map(t => (t && t.pid ? { ...hallVisualFromSummary(summary, t.pid), ...t } : t))
        : h.top;
      const bronson = h.bronson && h.bronson.pid
        ? { ...hallVisualFromSummary(summary, h.bronson.pid), ...h.bronson }
        : h.bronson;
      changed = true; updatedWars++;
      return { ...h, top, ...(bronson ? { bronson } : {}), summary };
    });
    if (changed) { await gd.ref.update({ hall: nextHall }); updatedGames++; }
  }
  await markerRef.set({ done: true, at: now, updatedGames, updatedWars });
  return { updatedGames, updatedWars };
}

// Every game whose lock time has passed, plus auto-advance games whose cooldown has now elapsed.
async function resolveAllDue(db, { now, send = null } = {}) {
  const at = now ?? Date.now();
  const notifyBatch = send ? [] : null;
  const due = await db.collection("games").where("nextLockAt", "<=", Timestamp.fromMillis(at)).get(), out = {};
  for (const d of due.docs) { try { out[d.id] = await resolveDue(db, d.id, { now: at, send, notifyBatch }); } catch (e) { console.error("Daily Siege: battle failed for game", d.id, e); out[d.id] = { error: String((e && e.message) || e) }; } }
  const auto = await db.collection("games").where("autoStart", "==", true).get();
  for (const d of auto.docs) {
    if (out[d.id]?.length) continue;
    const cfg = d.data();
    if (!canAutoStart(cfg, {}, at)) continue;
    try {
      const res = await checkEarlyAutoStart(db, d.id, { day: cfg.planDay, war: cfg.war, now: at, send, notifyBatch });
      if (res.length) out[d.id] = res;
    } catch (e) {
      console.error("Daily Siege: delayed auto-start failed for game", d.id, e);
      out[d.id] = { error: String((e && e.message) || e) };
    }
  }
  if (send && notifyBatch && notifyBatch.length) {
    await deliverBattleBatch(db, notifyBatch, send).catch(e => console.error("Daily Siege: grouped battle notifications failed", e));
  }
  return out;
}

/**
 * Give a lord's castle to that lord's new account (lost phone, or signed in with a different address).
 * Nothing about the castle changes: its army, gold, orders and its place in every past battle stay
 * exactly as they are, under the same seat id. Only who may play it changes: the new account's
 * membership is pointed at the seat, and the old account is shut out.
 */
async function reassignSeat(db, gameId, seatId, toUid, { war, owner } = {}) {
  const ref = db.collection("games").doc(gameId), members = ref.collection("members"), players = ref.collection("players");
  // Read the ownership mapping and both profiles under one lock. Two hosts on
  // separate devices cannot give a castle away twice from the same review.
  await db.runTransaction(async tx => {
    const [cfg, seat, target, signup, holders] = await Promise.all([
      tx.get(ref), tx.get(players.doc(seatId)), tx.get(members.doc(toUid)), tx.get(players.doc(toUid)), tx.get(members.where("seat", "==", seatId))
    ]);
    if (!cfg.exists || (cfg.get("war") || 1) !== war || !cfg.get("startDate") || !cfg.get("planDay"))
      throw new Error("The war changed. Review the castle again.");
    const roster = cfg.get("roster");
    if (!seat.exists || seat.get("left") || seat.get("pending") || seat.get("bot") || (roster?.war === war && !roster.uids.includes(seatId)))
      throw new Error("That lord is not in this war.");
    if (seatId === cfg.get("host") || toUid === cfg.get("host")) throw new Error("The host cannot be moved.");
    if (holders.size > 1 || (holders.docs[0]?.id || seatId) !== owner) throw new Error("The owner changed. Review the castle again.");
    if (!target.exists) throw new Error("The new account has not opened the invite link yet.");
    if (target.get("seat")) throw new Error("The new account already plays another lord's castle.");
    const queued = signup.exists && String(signup.get("fromWeek") || "") > cfg.get("planDay");
    if (signup.exists && (signup.get("left") || (!signup.get("pending") && !queued))) throw new Error("Choose a new account without a castle.");
    tx.set(target.ref, { seat: seatId }, { merge: true });
    for (const uid of new Set([seatId, owner])) {
      tx.delete(members.doc(uid)); tx.set(ref.collection("banned").doc(uid), { at: Date.now(), why: "replaced" });
    }
    if (signup.exists) tx.update(signup.ref, { left: true });
  });
}

// "Orders lock in an hour" for every game that is due one, counting only lords who are in this week's war.
function remindAll(db, send, { now = Date.now() } = {}) {
  const wRoster = g().get("wRoster"), wWeekOf = g().get("wWeekOf");
  return remindUnsealed(db, send, { now, wRoster: (pubs, cfg) => { const W = { config: Object.assign({}, cfg, { startDate: startDate(cfg) }), players: pubs, battles: {} }; return wRoster(W, wWeekOf(W, cfg.planDay)).map(p => p.uid); } });
}

// Recovery: fight any earlier day of this war that was passed without a saved result.
// Returns the days fought, and a plain-words reason for any day that could not be.
async function fightMissing(db, gameId, { now = Date.now() } = {}) {
  const gameRef = db.collection("games").doc(gameId), snap = await gameRef.get(); if (!snap.exists) return { days: [], why: "" };
  const cfg = await lockRoster(gameRef, snap.data()), planDay = cfg.planDay; if (!planDay) return { days: [], why: "" };
  const { addDays, wRoster, wWeekOf } = { addDays: g().get("addDays"), wRoster: g().get("wRoster"), wWeekOf: g().get("wWeekOf") };
  const week = wWeekOf({ config: Object.assign({}, cfg, { startDate: startDate(cfg) }) }, planDay), days = [], war = cfg.war || 1; let why = "";
  for (let d = week; d < planDay; d = addDays(d, 1)) {
    const ref = gameRef.collection("battles").doc(battleId(d, war)); if (await battleSaved(gameRef, d, war)) continue;
    const W = await loadWorld(gameRef, cfg, d), lords = wRoster(W, wWeekOf(W, d)).length;
    if (lords < 2) { why = `Only ${lords} lord${lords === 1 ? "" : "s"} counted for ${d}, and a battle needs two.`; continue; }
    const balOv = await loadBalanceOverrides(db);
    await ref.create(battleRecord(W, d, now, war, balOv)); days.push({ day: d, fought: true, lords });
  }
  return { days, why };
}

// Why nothing is due, in plain words, for the host's button.
async function explainNotDue(db, gameId, { now = Date.now() } = {}) {
  const snap = await db.collection("games").doc(gameId).get(); if (!snap.exists) return "This game was not found.";
  const cfg = snap.data(), day = cfg.planDay; if (!day) return "The war has not started yet, so there is no battle to fight.";
  const lockInstant = g().get("lockInstant"), at = cfg.tz && cfg.lockHour !== undefined ? lockInstant(day, cfg.tz, cfg.lockHour) - (cfg.testSkew || 0) * 864e5 : cfg.nextLockAt ? cfg.nextLockAt.toMillis() : null;
  if (at === null) return "The game has no battle time saved.";
  const when = new Date(at).toLocaleString("en-AU", { timeZone: cfg.tz || "UTC", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  return now < at ? `The server's next battle is for ${day} at ${when}.` : `The server is already planning ${day}.`;
}

// The host's "Battle check": what the server sees for this game, in plain facts, so a battle that never shows up can be explained.
async function diagnose(db, gameId, { now = Date.now() } = {}) {
  const gameRef = db.collection("games").doc(gameId), snap = await gameRef.get(); if (!snap.exists) return { error: "This game was not found." };
  const cfg = snap.data(), war = cfg.war || 1, day = cfg.planDay || null, sd = startDate(cfg);
  const { addDays, lockInstant, wRoster, wWeekOf } = { addDays: g().get("addDays"), lockInstant: g().get("lockInstant"), wRoster: g().get("wRoster"), wWeekOf: g().get("wWeekOf") };
  const out = { now: new Date(now).toISOString(), war, planDay: day, startDate: sd || null, tz: cfg.tz || null, lockHour: cfg.lockHour ?? null, testSkew: cfg.testSkew || 0, lobby: !!cfg.lobby, maxPlayers: cfg.maxPlayers || null, capFrom: cfg.capFrom || null, capPrev: cfg.capPrev || null, roster: cfg.roster ? `war ${cfg.roster.war || 1}, from ${cfg.roster.week}: ${(cfg.roster.uids || []).length} lords` : "not locked", skipped: (cfg.skipDays || []).join(", ") || "none" };
  if (day && cfg.tz && cfg.lockHour !== undefined) out.lockAt = new Date(lockInstant(day, cfg.tz, cfg.lockHour) - (cfg.testSkew || 0) * 864e5).toISOString();
  const bs = await gameRef.collection("battles").get(); out.battles = bs.docs.map(d => `${d.id} (war ${d.get("war") || 1}${d.get("results") ? ", " + d.get("results").length + " lords" : ""})`).sort().slice(-12);
  const pubs = await gameRef.collection("players").get();
  const ords = await Promise.all(pubs.docs.map(async d => { if (d.get("bot") || d.get("left")) return ""; try { const o = await d.ref.collection("orders").get(); return o.docs.length ? " · orders: " + o.docs.map(x => `${x.id.slice(5)} w${x.get("war") || 1}${x.get("sealed") ? " sealed" : " draft"} ${(x.get("pieces") || []).length}p`).sort().join(", ") : " · orders: none"; } catch { return ""; } }));
  out.players = pubs.docs.map((d, i) => { const p = d.data(); return `${p.nick || d.id}${p.bot ? " (bot" + (p.cls ? ", " + p.cls : ", no class") + ")" : ""}: from ${p.fromWeek || "none"}${p.pending ? ", pending" : ""}${p.left ? ", left" : ""}${p.war ? ", war " + p.war : ""}${ords[i]}`; });
  if (day) { const week = wWeekOf({ config: Object.assign({}, cfg, { startDate: sd }) }, day); out.week = week; out.counted = {};
    for (let d = week; d <= day; d = addDays(d, 1)) { const W = await loadWorld(gameRef, cfg, d); out.counted[d] = wRoster(W, wWeekOf(W, d)).length; } }
  return out;
}

const testMode = () => !!g().get("TEST_MODE");
module.exports = { endWar, buildWarHallSummary, backfillBronsonHall, backfillWarSummaryHall, testMode, fightMissing, explainNotDue, diagnose, lockRoster, lockClosedLobbies, resolveDue, resolveAllDue, checkEarlyAutoStart, autoStartNextAt, canAutoStart, reassignSeat, loadWorld, remindAll };

// Bot lords: seats the host fills with computer-played lords while registration is open,
// plus mid-war expansion (opening new seats with bots) and friends claiming a bot seat.
//
// A bot is a public player profile with { bot: true }. It has no account, no private state and no saved orders;
// the game works its orders out each day (lordBotPlan in js/sim/bots.js), the same on the server and on every phone.
const { FieldValue } = require("firebase-admin/firestore");
const { loadGame, SIM_FILES, WORLD_FILES } = require("./game");
const { startDate, battleInProgress } = require("./clock");
const { lockRoster, loadWorld } = require("./resolve");

let game;
const g = () => game || (game = loadGame([...SIM_FILES, ...WORLD_FILES]));
const isBot = p => !!(p && p.bot);
const seedOf = s => [...String(s)].reduce((a, ch) => a + ch.charCodeAt(0), 0); // a different starting hero in each game
const plainErr = msg => Object.assign(new Error(msg), { plain: true });
const plain = v => JSON.parse(JSON.stringify(v));

function pickBotProfile({ gameId, pubsDocs, liveDocs, k, now, cfg, extra }) {
  const { SEAT_COLORS, CLASSES, BOT_LORD_NAMES, BOT_LORD_BANNERS, BOT_TAUNTS_TV, BOT_TAUNTS_TE } = Object.fromEntries(
    ["SEAT_COLORS", "CLASSES", "BOT_LORD_NAMES", "BOT_LORD_BANNERS", "BOT_TAUNTS_TV", "BOT_TAUNTS_TE"].map(key => [key, g().get(key)])
  );
  const ids = new Set(pubsDocs.map(d => d.id));
  const names = new Set(liveDocs.map(d => d.get("nick")));
  const colours = new Set(liveDocs.map(d => (d.get("banner") || {}).c1).filter(Boolean));
  const enabledFn = g().get("enabledClasses");
  const heroes = typeof enabledFn === "function" ? enabledFn() : Object.keys(CLASSES);
  const used = pubsDocs.filter(d => isBot(d.data())).length;
  const taken = {};
  liveDocs.forEach(d => { const c = d.get("cls"); if (c) taken[c] = (taken[c] || 0) + 1; });
  const out = [];
  for (let j = 0, n = 1; j < k; j++) {
    while (ids.has("bot_" + n)) n++;
    const id = "bot_" + n, nick = BOT_LORD_NAMES.find(x => !names.has(x)) || "Bot " + n, c1 = SEAT_COLORS.find(c => !colours.has(c)) || null, i = used + j;
    ids.add(id); names.add(nick); if (c1) colours.add(c1);
    const start = seedOf(gameId) + i * 3;
    const cls = heroes.map((h, idx) => [h, taken[h] || 0, (idx - start % heroes.length + heroes.length) % heroes.length]).sort((a, b) => a[1] - b[1] || a[2] - b[2])[0][0];
    taken[cls] = (taken[cls] || 0) + 1;
    out.push({
      id,
      doc: Object.assign({
        bot: true,
        fromWeek: "0000-00-00",
        joinedAt: now + j,
        nick,
        real: "Bot",
        pending: false,
        cls,
        week: null,
        war: cfg.war || 1,
        banner: plain(Object.assign({}, BOT_LORD_BANNERS[i % BOT_LORD_BANNERS.length], {
          c1,
          tv: BOT_TAUNTS_TV[(seedOf(gameId) + i * 3) % BOT_TAUNTS_TV.length],
          te: BOT_TAUNTS_TE[(seedOf(gameId) + i * 5) % BOT_TAUNTS_TE.length],
        })),
      }, extra || {}),
    });
  }
  return out;
}

/**
 * Make the number of bots in a game `want`, within the seats people have not taken.
 * Only while registration is open. Adds bots with the next free names, colours and heroes; removes the newest first, or one named bot with `removeId`.
 * @returns {Promise<{ bots: number, humans: number, seats: number } | { removed: string }>}
 */
async function setBots(db, gameId, want, { now = Date.now(), removeId = null } = {}) {
  const gameRef = db.collection("games").doc(gameId), snap = await gameRef.get();
  if (!snap.exists) throw new Error("That game does not exist.");
  const cfg = snap.data();
  if (!cfg.lobby || (cfg.lobbyEnds && now >= cfg.lobbyEnds)) throw new Error("Bots can only be added or removed while registration is open.");
  if (removeId) { // take out one particular bot (the minus on its seat)
    const ref = gameRef.collection("players").doc(removeId), d = await ref.get();
    if (!d.exists || !isBot(d.data())) throw new Error("That seat is not a bot.");
    await ref.delete(); return { removed: removeId };
  }
  const MAX_LORDS = g().get("MAX_LORDS");
  const seats = Math.min(MAX_LORDS, cfg.maxPlayers || 8), pubs = await gameRef.collection("players").get();
  const live = pubs.docs.filter(d => !d.get("left")), humans = live.filter(d => !isBot(d.data()) && !d.get("pending")).length;
  const bots = live.filter(d => isBot(d.data())).sort((a, b) => (b.get("joinedAt") || 0) - (a.get("joinedAt") || 0) || (a.id < b.id ? -1 : 1)); // newest first
  const target = Math.max(0, Math.min(Math.floor(Number(want)) || 0, seats - humans));
  const batch = db.batch();
  if (target < bots.length) bots.slice(0, bots.length - target).forEach(d => batch.delete(d.ref));
  else if (target > bots.length) {
    const added = pickBotProfile({ gameId, pubsDocs: pubs.docs, liveDocs: live, k: target - bots.length, now, cfg });
    added.forEach(b => batch.set(gameRef.collection("players").doc(b.id), b.doc));
  }
  await batch.commit();
  return { bots: target, humans, seats };
}

function averageHeroLevel(W, curRoster, week, planDay) {
  const wHeroState = g().get("wHeroState");
  if (!curRoster.length) return 1;
  const sum = curRoster.reduce((acc, p) => acc + wHeroState(W, p.uid, week, planDay).lvl, 0);
  return Math.max(1, Math.round(sum / curRoster.length));
}

function averageGoldForDay(W, curRoster, week, planDay) {
  const START_GOLD = g().get("START_GOLD");
  const addDays = g().get("addDays");
  const wWeekdayOf = g().get("wWeekdayOf");
  const baseIncome = g().get("baseIncome");
  const CASTLE_INCOME = g().get("CASTLE_INCOME");
  const catchUpGold = g().get("catchUpGold");
  const wLatestPlan = g().get("wLatestPlan");
  const wStandings = g().get("wStandings");
  if (!curRoster.length || planDay <= week) return START_GOLD;
  const ids = curRoster.map(p => p.uid);
  const totals = curRoster.map(p => {
    let gold = START_GOLD;
    for (let d = week; d < planDay; d = addDays(d, 1)) {
      const b = W.battles[d];
      const dayNo = wWeekdayOf(d, W.config);
      const base = baseIncome(dayNo);
      const plan = wLatestPlan(W, p, d, true);
      const ctier = (plan && plan.castleTier) || 1;
      const castle = CASTLE_INCOME[Math.max(0, Math.min(2, ctier - 1))] || 0;
      const spoils = (b && b.gold && b.gold[p.uid]) || 0;
      let catchUp = 0;
      if (b) {
        const pts = wStandings(W, week, d);
        const order = ids.slice().sort((x, y) => (pts[x] || 0) - (pts[y] || 0));
        const idx = order.indexOf(p.uid);
        if (idx > -1) catchUp = catchUpGold(order.length, idx);
      }
      gold += base + castle + spoils + catchUp;
    }
    return gold;
  });
  const avg = totals.reduce((a, v) => a + v, 0) / totals.length;
  return Math.max(START_GOLD, Math.round(avg / 5) * 5);
}

/**
 * Host action: expand an active war to `targetSeats` (up to MAX_LORDS), restructure the map,
 * shift existing lords' placed pieces to their new castle coordinates, and insert bot lords in the new seats.
 */
async function expandWar(db, gameId, targetSeats, { now = Date.now() } = {}) {
  const gameRef = db.collection("games").doc(gameId), snap = await gameRef.get();
  if (!snap.exists) throw plainErr("That game does not exist.");
  let cfg = snap.data();
  if (cfg.lobby && !cfg.startDate) throw plainErr("Registration is still open. Adjust seats in the Muster Hall instead.");
  const planDay = cfg.planDay;
  if (!planDay || !startDate(cfg)) throw plainErr("The war has not started yet.");
  cfg = await lockRoster(gameRef, cfg, { now });

  const MAX_LORDS = g().get("MAX_LORDS");
  const wWeekOf = g().get("wWeekOf");
  const wRoster = g().get("wRoster");
  const mapV2For = g().get("mapV2For");
  const seatLayout = g().get("seatLayout");
  const zoneFor = g().get("zoneFor");
  const remapPlanningState = g().get("remapPlanningState");
  const remapSavedOrder = g().get("remapSavedOrder");

  const W = await loadWorld(gameRef, cfg, planDay);
  const week = wWeekOf(W, planDay);
  const curRoster = wRoster(W, week);
  const oldCount = curRoster.length;
  const want = Math.floor(Number(targetSeats));
  if (!Number.isFinite(want) || want <= oldCount || want > MAX_LORDS) {
    throw plainErr(`Choose between ${oldCount + 1} and ${MAX_LORDS} seats.`);
  }

  const addCount = want - oldCount;
  const avgLvl = averageHeroLevel(W, curRoster, week, planDay);
  const pubs = await gameRef.collection("players").get();
  const live = pubs.docs.filter(d => !d.get("left"));
  const extra = Object.assign({ week }, avgLvl > 1 ? { startLvl: avgLvl, startLvlWeek: week, startDay: planDay } : {});
  const newBots = pickBotProfile({ gameId, pubsDocs: pubs.docs, liveDocs: live, k: addCount, now, cfg, extra });

  const v2 = mapV2For(week);
  const L0 = seatLayout(oldCount, v2);
  const L1 = seatLayout(want, v2);
  const newUids = curRoster.map(p => p.uid).concat(newBots.map(b => b.id));
  const war = cfg.war || 1;

  // Read human players' current state & today's orders so we can remap their placed pieces
  const humanEntries = curRoster.map((p, i) => ({ p, i })).filter(({ p }) => !p.bot);
  const reads = await Promise.all(humanEntries.map(async ({ p, i }) => {
    const pRef = gameRef.collection("players").doc(p.uid);
    const [stSnap, ordSnap] = await Promise.all([
      pRef.collection("private").doc("state").get(),
      pRef.collection("orders").doc(planDay).get(),
    ]);
    return { p, i, pRef, stSnap, ordSnap };
  }));

  const batch = db.batch();
  newBots.forEach(b => batch.set(gameRef.collection("players").doc(b.id), b.doc));

  for (const { i, pRef, stSnap, ordSnap } of reads) {
    const oldCastle = L0.castles[i], newCastle = L1.castles[i];
    const newZone = zoneFor(newCastle, L1.N, L1.castles, L1.v2);
    const move = [oldCastle, L0.N, newCastle, L1.N, newZone];
    if (stSnap.exists) {
      const st = plain(stSnap.data());
      remapPlanningState(st, ...move);
      st.mapRev = (st.mapRev || 0) + 1;
      if (st.daySnap) st.daySnap.mapRev = st.mapRev;
      batch.update(pRef.collection("private").doc("state"), st, { lastUpdateTime: stSnap.updateTime });
    }
    if (ordSnap.exists && (ordSnap.get("war") || 1) === war) {
      const ord = plain(ordSnap.data());
      remapSavedOrder(ord, ...move);
      remapSavedOrder(ord.sealedPlan, ...move);
      batch.update(pRef.collection("orders").doc(planDay), ord, { lastUpdateTime: ordSnap.updateTime });
    }
  }

  batch.update(gameRef, {
    maxPlayers: want,
    capFrom: FieldValue.delete(),
    capPrev: FieldValue.delete(),
    roster: { war, week, uids: newUids, at: now, heroes: true, ordered: true },
  });
  await batch.commit();
  return { seats: want, added: addCount, avgLvl };
}

/**
 * Friend action: claim an active bot lord's seat mid-war.
 * Starts at 0 points (last place), with average hero level and average cumulative gold for the current day.
 */
async function claimBotSeat(db, gameId, uid, { botId = null, nick, real, cls, banner = null, now = Date.now() } = {}) {
  const gameRef = db.collection("games").doc(gameId);
  const [snap, memSnap, banSnap] = await Promise.all([
    gameRef.get(),
    gameRef.collection("members").doc(uid).get(),
    gameRef.collection("banned").doc(uid).get(),
  ]);
  if (!snap.exists) throw plainErr("That game does not exist.");
  if (!memSnap.exists || banSnap.exists) throw plainErr("You need a valid invite to join this war.");
  let cfg = snap.data();
  if (battleInProgress(cfg, now)) throw plainErr("Wait for the battle to finish.");
  if (cfg.lobby && !cfg.startDate) throw plainErr("Registration is still open. Register in the Muster Hall instead.");
  const planDay = cfg.planDay;
  if (!planDay || !startDate(cfg)) throw plainErr("The war has not started yet.");
  cfg = await lockRoster(gameRef, cfg, { now });

  const CLASSES = g().get("CLASSES");
  const SEAT_COLORS = g().get("SEAT_COLORS");
  const NICK_MAX = g().get("NICK_MAX");
  const REAL_MAX = g().get("REAL_MAX");
  const cleanName = g().get("cleanName");
  const addDays = g().get("addDays");
  const wWeekOf = g().get("wWeekOf");
  const wRoster = g().get("wRoster");
  const mapV2For = g().get("mapV2For");
  const seatLayout = g().get("seatLayout");
  const zoneFor = g().get("zoneFor");
  const zoneSpots = g().get("zoneSpots");
  const armySpots = g().get("armySpots");
  let buildingSpots = null, BUILDING_KEYS = [];
  try { buildingSpots = g().get("buildingSpots"); BUILDING_KEYS = g().get("BUILDING_KEYS") || []; } catch { /* buildings not enabled on this branch */ }
  const emptyTree = g().get("emptyTree");
  const TRIGGERS = g().get("TRIGGERS");
  const PRIORITIES = g().get("PRIORITIES");
  const SLOT_START = g().get("SLOT_START");
  const defaultBanner = g().get("defaultBanner");

  const cleanNick = cleanName(nick, NICK_MAX), cleanReal = cleanName(real, REAL_MAX);
  if (!cleanNick || !cleanReal) throw plainErr("Enter a nickname and your actual name.");
  const heroCls = CLASSES[cls] ? cls : "warrior";

  const W = await loadWorld(gameRef, cfg, planDay);
  const week = wWeekOf(W, planDay);
  const curRoster = wRoster(W, week);
  if (curRoster.some(p => p.uid === uid)) throw plainErr("You are already fighting in this war.");
  const bot = botId ? curRoster.find(p => p.uid === botId && p.bot) : curRoster.find(p => p.bot);
  if (!bot) throw plainErr("No bot seats are open to claim.");

  const avgLvl = averageHeroLevel(W, curRoster, week, planDay);
  const avgGold = averageGoldForDay(W, curRoster, week, planDay);
  const idx = curRoster.findIndex(p => p.uid === bot.uid);
  const newUids = curRoster.map(p => p.uid);
  newUids[idx] = uid;
  const war = cfg.war || 1;

  // Pick a non-colliding team colour
  const usedColours = new Set(curRoster.filter(p => p.uid !== bot.uid).map(p => (p.state && p.state.banner && p.state.banner.c1) || (p.banner && p.banner.c1)).filter(Boolean));
  const wantedC1 = banner && banner.c1 && SEAT_COLORS.includes(banner.c1) && !usedColours.has(banner.c1) ? banner.c1 : null;
  const botC1 = (bot.state && bot.state.banner && bot.state.banner.c1) || null;
  const c1 = wantedC1 || (botC1 && !usedColours.has(botC1) ? botC1 : SEAT_COLORS.find(c => !usedColours.has(c)) || SEAT_COLORS[idx % SEAT_COLORS.length]);
  // A callable writes through the Admin SDK, so apply the same limits as a profile save.
  const lines = plain(g().get("wProfileTaunts")(banner));
  lines.th = lines.th.filter(row => row.uid !== uid && newUids.includes(row.uid));
  const cleanBanner = { ...defaultBanner(), ...lines, c1 };
  for (const key of ["pat", "em", "c2"]) {
    if (typeof banner?.[key] === "string") cleanBanner[key] = banner[key];
  }

  // Build starting castle placement on this exact seat
  const L = seatLayout(newUids.length, mapV2For(week));
  const castle = L.castles[idx];
  const zone = zoneFor(castle, L.N, L.castles, L.v2);
  const sp = zone && zone.size ? zoneSpots(castle, L.N, zone, []) : armySpots(castle, L.N);
  const place = { [sp.champ.join(",")]: "champ" };
  if (buildingSpots && BUILDING_KEYS.length) {
    const usedTiles = new Set(Object.keys(place));
    const bSpots = buildingSpots(castle, L.N, zone, usedTiles);
    BUILDING_KEYS.forEach(bk => {
      const pt = bSpots[bk];
      if (pt && !place[pt.join(",")]) { place[pt.join(",")] = "b-" + bk; usedTiles.add(pt.join(",")); }
      else {
        const fb = [...zone].find(tk => !place[tk]);
        if (fb) { place[fb] = "b-" + bk; usedTiles.add(fb); }
      }
    });
  }

  const paid = {};
  for (let d = week; d < planDay; d = addDays(d, 1)) paid[d] = 2;

  const state = {
    war,
    week,
    day: planDay,
    gold: avgGold,
    cls: heroCls,
    ranks: { a1: 0, a2: 0, a3: 0, ult: 0 },
    tree: emptyTree(),
    picks: {},
    triggers: { a1: TRIGGERS[1], a2: TRIGGERS[2], a3: TRIGGERS[0], ult: TRIGGERS[1] },
    owned: [],
    slots: SLOT_START,
    traps: [],
    place,
    stance: "skirmish",
    prio: PRIORITIES.slice(),
    rules: [],
    diplo: {},
    locked: false,
    phase: "muster",
    gear: { weapon: 0, armour: 0, charm: 0 },
    defences: { walls: 0, tower: 0 },
    unitUp: {},
    lvl: avgLvl,
    xp: 0,
    castle: 1,
    buildings: { barracks: 1, blacksmith: 1, shop: 1 },
    items: [],
    walls: [],
    banner: cleanBanner,
    pairs: [],
    pactAct: {},
    pactWhen: {},
    ob: 0,
    paid,
    mapRev: 1,
  };

  const pub = {
    fromWeek: week,
    joinedAt: now,
    nick: cleanNick,
    real: cleanReal,
    pending: false,
    left: false,
    cls: heroCls,
    week,
    war,
    banner: cleanBanner,
    hasRapier: false,
    sealedFor: null,
    allyReplies: { day: planDay, r: {} },
    ...(avgLvl > 1 ? { startLvl: avgLvl, startLvlWeek: week, startDay: planDay } : {}),
  };

  const batch = db.batch();
  batch.update(gameRef.collection("players").doc(bot.uid), { left: true });
  batch.set(gameRef.collection("players").doc(uid), pub);
  batch.set(gameRef.collection("players").doc(uid).collection("private").doc("state"), state);
  batch.update(gameRef, {
    roster: { war, week, uids: newUids, at: now, heroes: true, ordered: true },
  });
  await batch.commit();
  return { ok: true, seat: idx, avgLvl, avgGold, replacedBot: bot.nick || bot.uid };
}

module.exports = { setBots, expandWar, claimBotSeat };

// Alliance Notice Board & Shared Rehearsal Battle Plans.
//
// Stored under games/{g}/allianceBoard/{docId} (server-written only, readable only by seats in `visibleTo`).
//   - type: "note" — short tactical message visible to current alliance members
//   - type: "plan" — sanitized battle-plan snapshot (betrayals, bids, and bets stripped)
//                    so teammates can load each other's plans into Rehearse simulations.
const { loadGame, SIM_FILES, WORLD_FILES } = require("./game");
const { startDate, battleInProgress } = require("./clock");

let game;
const g = () => game || (game = loadGame([...SIM_FILES, ...WORLD_FILES]));
const dayOf = id => String(id).split("~")[0];
const failed = msg => Object.assign(new Error(msg), { plain: true });

const ALLOWED_PLAN_KEYS = [
  "cls", "tree", "ranks", "picks", "triggers", "gear", "defences", "unitUp",
  "items", "rapierPack", "castleTier", "banner", "stance", "prio", "gprio", "engage",
  "waves", "rules", "pieces", "targets", "tmode", "heading", "armyPlan",
  "fallback", "front", "temper", "formation", "ultArm", "shellAt", "blessing",
  "castle", "mapN",
];

function sanitizeSharedPlan(raw, members = []) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw failed("Invalid battle plan.");
  const out = {};
  for (const k of ALLOWED_PLAN_KEYS) {
    if (raw[k] !== undefined) out[k] = raw[k];
  }
  // Betrayals also pin the victim to the ordinary target list. Check against
  // the server's alliance, even if the client already omitted the betrayal.
  const hidden = new Set([...members, ...Object.keys(raw.pbetray || {})]);
  if (out.targets !== undefined) out.targets = Array.isArray(raw.targets)
    ? raw.targets.filter(id => typeof id === "string" && !hidden.has(id)) : [];
  out.pbetray = {};
  out.betrayAll = false;
  out.breaks = [];
  out.offers = {};
  out.replies = {};
  out.terms = {};
  out.bids = {};
  out.bets = {};
  const size = Buffer.byteLength(JSON.stringify(out), "utf8");
  if (size > 60000) throw failed("Battle plan is too large to share.");
  return out;
}

function activeAllianceMembers(rosterIds, pairs, seat) {
  const adj = Object.fromEntries(rosterIds.map(id => [id, new Set()]));
  for (const s of pairs) {
    const [a, b] = String(s).split("|");
    if (adj[a] && adj[b] && a !== b) { adj[a].add(b); adj[b].add(a); }
  }
  if (!adj[seat]) return [seat];
  const seen = new Set([seat]), q = [seat];
  while (q.length) {
    const x = q.shift();
    for (const y of adj[x]) if (!seen.has(y)) { seen.add(y); q.push(y); }
  }
  return [...seen].sort();
}

async function allianceBoardAction(db, gameId, callerUid, payload = {}, { now = Date.now() } = {}) {
  const action = String(payload.action || "");
  if (!["postNote", "sharePlan", "deletePost"].includes(action)) throw failed("Unknown alliance board action.");

  const gameRef = db.collection("games").doc(gameId);
  const [gameSnap, memSnap] = await Promise.all([
    gameRef.get(),
    gameRef.collection("members").doc(callerUid).get(),
  ]);
  if (!gameSnap.exists) throw failed("This game was not found.");
  if (!memSnap.exists) throw failed("You are not in this game.");

  const cfg0 = gameSnap.data();
  const war = cfg0.war || 1;
  const planDay = cfg0.planDay;
  if (!planDay || !startDate(cfg0) || (cfg0.clockWar || war) !== war) throw failed("The war has not started yet.");
  const checkPlanning = cfg => {
    if (!cfg || cfg.planDay !== planDay || (cfg.war || 1) !== war) throw failed("Planning has moved on.");
    if (battleInProgress(cfg, now)) throw failed("Wait for the battle to finish.");
  };
  checkPlanning(cfg0);

  const seat = memSnap.get("seat") || callerUid;
  const boardCol = gameRef.collection("allianceBoard");

  if (action === "deletePost") {
    const postId = String(payload.postId || "");
    if (!postId || postId.length > 120) throw failed("Missing post id.");
    const ref = boardCol.doc(postId);
    return db.runTransaction(async tx => {
      const [current, snap] = await tx.getAll(gameRef, ref);
      checkPlanning(current.data());
      if (!snap.exists) return { ok: true };
      if (snap.get("uid") !== seat) throw failed("You can only remove your own posts.");
      tx.delete(ref);
      return { ok: true };
    });
  }

  // Compute caller's current active alliance members for planDay
  const { FieldPath } = require("firebase-admin/firestore");
  const config = Object.assign({}, cfg0, { startDate: startDate(cfg0) });
  const week = g().get("wWeekOf")({ config }, planDay);
  const byDay = FieldPath.documentId();
  const [playersSnap, battlesSnap] = await Promise.all([
    gameRef.collection("players").get(),
    gameRef.collection("battles").where(byDay, ">=", week).get(),
  ]);
  const players = {};
  playersSnap.forEach(d => { players[d.id] = d.data(); });
  const battles = {};
  battlesSnap.forEach(d => {
    const b = d.data();
    if ((b.war || 1) === war) battles[dayOf(d.id)] = b;
  });
  const W = { config, players, battles };
  const roster = g().get("wRoster")(W, week);
  const rosterIds = roster.map(r => r.uid);
  if (!rosterIds.includes(seat)) throw failed("You are not seated in this war.");

  // Serialize posts with departures so a stale audience cannot regain access.
  return db.runTransaction(async tx => {
    const current = await tx.get(gameRef);
    checkPlanning(current.data());
    const dip = await tx.get(gameRef.collection("diplomacy").where("war", "==", war).where("day", "==", planDay));
    W.diplomacy = dip.docs.map(d => d.data());
    const carried = g().get("wActivePairs")(W, planDay);
    const livePairs = W.diplomacy.filter(d => d.type === "pact").flatMap(d => d.pairs);
    const members = activeAllianceMembers(rosterIds, [...new Set(carried.concat(livePairs))], seat);
    if (members.length < 2) throw failed("Join an alliance first to use the notice board.");

    if (action === "postNote") {
      const text = String(payload.text || "").trim().replace(/\s+/g, " ").slice(0, 280);
      if (!text) throw failed("Write a message first.");
      const ref = boardCol.doc();
      tx.set(ref, {
        type: "note",
        war,
        day: planDay,
        uid: seat,
        text,
        visibleTo: members,
        createdAt: now,
      });
      return { ok: true, id: ref.id };
    }

    // action === "sharePlan"
    const plan = sanitizeSharedPlan(payload.plan, members);
    const summary = String(payload.summary || "").trim().slice(0, 120);
    const docId = `plan_${war}_${planDay}_${seat}`;
    tx.set(boardCol.doc(docId), {
      type: "plan",
      war,
      day: planDay,
      uid: seat,
      plan,
      summary,
      visibleTo: members,
      createdAt: now,
    });
    return { ok: true, id: docId };
  });
}

module.exports = { allianceBoardAction, sanitizeSharedPlan, activeAllianceMembers };

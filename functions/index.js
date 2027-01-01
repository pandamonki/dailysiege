// Daily Siege server functions.
//
//   keepGameClock       keeps each game's planning day and lock times right when its settings change
//   onPlayerSeal        starts an opted-in battle once all playing humans have saved their orders
//   resolveDueBattles   every 5 minutes: fights the battle of every game whose lock time has passed
//   resolveNow          the host's "Resolve now" button: the same, at once, for one game (for recovery)
//   setBots             the host fills or empties seats with bot lords while registration is open
//   reassignSeat        the host gives a lord's castle to that lord's new account (lost phone)
//   endWarNow           the host ends the war under way early (hall of fame from the battles so far; registration reopens)
//   cleanBrokenWars     removes leftover broken wars the caller hosts
//   deleteGame          the host deletes the whole game, for everyone (cannot be undone)
//   leaveGame           a lord leaves a game: out from the next battle, and off their list
const { onDocumentWritten } = require("firebase-functions/v2/firestore");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { setGlobalOptions } = require("firebase-functions/v2");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, Timestamp, FieldValue } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");
const { clockFor, battleInProgress } = require("./lib/clock");
const { getMessaging } = require("firebase-admin/messaging");
const { resolveDue, resolveAllDue, checkEarlyAutoStart, explainNotDue, fightMissing, reassignSeat, remindAll, testMode, diagnose, lockRoster, lockClosedLobbies, backfillBronsonHall, backfillWarSummaryHall } = require("./lib/resolve");
const { setBots, expandWar, claimBotSeat } = require("./lib/bots");
const { endWarNow, deleteGame, leaveGame, cleanBrokenWars } = require("./lib/wars");
const { remindLobbyUnready } = require("./lib/notify");
const { diplomacyAction } = require("./lib/diplomacy");
const { allianceBoardAction } = require("./lib/allianceBoard");
const { placeBounty } = require("./lib/bounties");
const { isAdminAuth, listAllWars, getWarDetail, checkWarAction, listAnnouncements, saveAnnouncement, deleteAnnouncement, sendAnnouncementPush, publishDueAnnouncements, getBalanceConfig, saveBalanceConfig, getEventsConfig, saveEventsConfig } = require("./lib/admin");
const { REGION, TRIGGER_REGION } = require("./region");

initializeApp();
// maxInstances keeps a runaway bug from scaling up costs; this game needs one instance at a time.
setGlobalOptions({ region: REGION, maxInstances: 2, memory: "512MiB", timeoutSeconds: 120 });

// (remindedFor, set when the day's reminder goes out, is also server-owned but is not part of the clock)
const CLOCK_KEYS = ["planDay", "nextPlanDay", "nextLockAt", "lockAfter", "clockWar", "startDate", "testSkew"];

// Keeps a game's clock fields right whenever its settings change (war begins, battle time moved,
// new war started). Players cannot write these fields; the security rules use them to freeze orders.
exports.keepGameClock = onDocumentWritten({ document: "games/{gameId}", region: TRIGGER_REGION, memory: "256MiB", timeoutSeconds: 60 }, async event => {
  const after = event.data && event.data.after && event.data.after.exists ? event.data.after.data() : null;
  if (!after) return;
  const before = event.data.before && event.data.before.exists ? event.data.before.data() : null;
  const want = clockFor(after, { planDay: after.planDay, clockWar: after.clockWar }, { before });
  const patch = {};
  if (!want) { for (const k of CLOCK_KEYS) if (after[k] !== undefined) patch[k] = FieldValue.delete(); }
  else {
    const ms = v => (v && typeof v.toMillis === "function" ? v.toMillis() : v);
    for (const k of CLOCK_KEYS) { const v = want[k]; if (v === undefined) { if (k === "startDate" && after[k] !== undefined) patch[k] = FieldValue.delete(); continue; } if (ms(after[k]) !== v) patch[k] = k === "nextLockAt" || k === "lockAfter" ? Timestamp.fromMillis(v) : v; }
  }
  if (Object.keys(patch).length) {
    // A delayed scheduled-close event must never restore its forecast over a manual start
    // or over a newly resolved battle. A newer write generates its own clock event.
    try { await event.data.after.ref.update(patch, { lastUpdateTime: event.data.after.updateTime }); }
    catch (e) { if (e.code === 9 || e.code === 5) return; throw e; }
  }
  if (want && want.startDate) await lockRoster(getFirestore().doc(event.data.after.ref.path), Object.assign({}, after, patch, { startDate: want.startDate })).catch(e => console.error("Daily Siege: locking the roster failed", e)); // registration has closed: fix the war's lords
  // After a stalled lock, tomorrow's orders may already be sealed when the clock catches up.
  if (after.autoStart && after.startDate && before && (before.planDay !== after.planDay || !before.startDate)) {
    await checkEarlyAutoStart(getFirestore(), event.params.gameId, { day: after.planDay, war: after.war, send });
  }
});

// One push notification to one device. The message is data only; the game's service worker turns it into a notification.
const send = (token, msg) => getMessaging().send({ token, data: { title: msg.title, body: msg.body, tag: msg.war ? msg.tag + "-" + msg.war : msg.tag, link: msg.link }, webpush: { headers: { Urgency: "high", TTL: "43200" } } });

// The client saves the public seal and private orders in one batch. A departure
// can also leave everyone still playing ready to fight.
exports.onPlayerSeal = onDocumentWritten({ document: "games/{gameId}/players/{uid}", region: TRIGGER_REGION, memory: "512MiB", timeoutSeconds: 60 }, async event => {
  const before = event.data?.before.data(), after = event.data?.after.data();
  if (!after || after.bot) return;
  const left = after.left && before && !before.left;
  const sealed = !after.left && !after.pending && after.sealedFor &&
    (after.sealedFor !== before?.sealedFor || after.war !== before?.war);
  if (!sealed && !left) return;
  // An inactive lord removed by the host may still have last war's public profile.
  const turn = sealed ? { day: after.sealedFor, war: after.war } : {};
  await checkEarlyAutoStart(getFirestore(), event.params.gameId, { ...turn, send });
});

// Direct fast-path for auto-advance: when the last human seals, calling this skips Eventarc's
// multi-second event delivery delay. resolveDue is transaction-safe so racing onPlayerSeal is harmless.
exports.triggerAutoStart = onCall({ memory: "512MiB", timeoutSeconds: 60 }, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first.");
  const gameId = String(request.data?.gameId || "");
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(gameId)) throw new HttpsError("invalid-argument", "Which game?");
  const db = getFirestore();
  const mem = await db.collection("games").doc(gameId).collection("members").doc(request.auth.uid).get();
  if (!mem.exists) throw new HttpsError("permission-denied", "Not a member of this war.");
  const day = typeof request.data?.day === "string" ? request.data.day : undefined;
  const war = Number.isFinite(Number(request.data?.war)) ? Number(request.data.war) : undefined;
  const days = await checkEarlyAutoStart(db, gameId, { day, war, send });
  return { days };
});

// The one scheduled job: runs on clock-aligned 5-minute marks (:00, :05, :10, ...) so whole-hour and half-hour
// battles resolve right on time within seconds, closed lobbies lock, and unsealed lords get reminders.
exports.resolveDueBattles = onSchedule({ schedule: "*/5 * * * *", retryCount: 0 }, async () => {
  const bf = await backfillBronsonHall(getFirestore()).catch(e => { console.error("Daily Siege: Bronson backfill failed", e); return null; });
  if (bf && !bf.skipped) console.log("Daily Siege Bronson backfill", JSON.stringify(bf));
  const bfs = await backfillWarSummaryHall(getFirestore()).catch(e => { console.error("Daily Siege: War summary backfill failed", e); return null; });
  if (bfs && !bfs.skipped) console.log("Daily Siege War summary backfill", JSON.stringify(bfs));
  const locked = await lockClosedLobbies(getFirestore()).catch(e => { console.error("Daily Siege closed lobbies failed", e); return []; });
  if (locked.length) console.log("Daily Siege lobbies locked", JSON.stringify(locked));
  const out = await resolveAllDue(getFirestore(), { send });
  if (Object.keys(out).length) console.log("Daily Siege battles", JSON.stringify(out));
  const rem = await remindAll(getFirestore(), send).catch(e => { console.error("Daily Siege reminders failed", e); return {}; });
  if (Object.keys(rem).length) console.log("Daily Siege reminders", JSON.stringify(rem));
  const pubAnns = await publishDueAnnouncements(getFirestore(), send).catch(e => { console.error("Daily Siege scheduled announcements failed", e); return []; });
  if (pubAnns.length) console.log("Daily Siege published announcements", JSON.stringify(pubAnns));
});

async function hostOnly(request, { recovery = false } = {}) {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first.");
  const gameId = String((request.data && request.data.gameId) || "");
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(gameId)) throw new HttpsError("invalid-argument", "Which game?");
  const snap = await getFirestore().collection("games").doc(gameId).get();
  if (!snap.exists || snap.get("host") !== request.auth.uid) throw new HttpsError("permission-denied", "Only the host can do that.");
  if (!recovery && battleInProgress(snap.data())) throw new HttpsError("failed-precondition", "Wait for the battle to finish.");
  return gameId;
}

exports.resolveNow = onCall(async request => {
  const gameId = await hostOnly(request, { recovery: true });
  try { let days = await resolveDue(getFirestore(), gameId, { send }), note = "";
    if (!days.length) { const m = await fightMissing(getFirestore(), gameId); days = m.days; note = days.length ? "" : (m.why + " " + await explainNotDue(getFirestore(), gameId)).trim(); }
    const diag = await diagnose(getFirestore(), gameId).catch(e => ({ error: (e && e.message) || "error" })); // what the server sees, for the host's Battle check
    return { days, note, diag }; }
  catch (e) { console.error("resolveNow", gameId, e); throw new HttpsError("internal", "The battle could not be fought: " + ((e && e.message) || "error")); }
});

// Testing mode only (TEST_MODE in js/config/balance.js): the host's "Begin battle now". Fights the day being planned at once and
// moves the game's clock a day ahead; the normal schedule then carries on from the new day.
exports.testSkipDay = onCall(async request => {
  const gameId = await hostOnly(request);
  if (!testMode()) throw new HttpsError("failed-precondition", "Testing mode is off.");
  try { const days = await resolveDue(getFirestore(), gameId, { send, force: true }); return { days }; }
  catch (e) { console.error("testSkipDay", gameId, e); throw new HttpsError("internal", "The battle could not be fought: " + ((e && e.message) || "error")); }
});

// A code preview needs no membership write. Return aggregate availability only,
// never an account ID, a roster or any private player data.
exports.previewInvite = onCall(async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first.");
  const code = String(request.data?.code || "");
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(code)) throw new HttpsError("invalid-argument", "Check the invitation code.");
  const db = getFirestore(), invite = await db.collection("invites").doc(code).get();
  const missing = new HttpsError("not-found", "This invitation has expired. Ask the host for a new code.");
  if (!invite.exists) throw missing;
  const ref = db.collection("games").doc(invite.get("gameId")), uid = request.auth.uid;
  const [game, ban, member] = await Promise.all([ref.get(), ref.collection("banned").doc(uid).get(), ref.collection("members").doc(uid).get()]);
  if (!game.exists || game.get("inviteCode") !== code) throw missing;
  if (ban.exists) throw new HttpsError("permission-denied", "This account cannot join that group.");
  const cfg = game.data(), players = await ref.collection("players").get(), capacity = cfg.maxPlayers || 8;
  const active = players.docs.filter(d => !d.get("left") && !d.get("pending"));
  const people = active.filter(d => !d.get("bot")).length, free = Math.max(0, capacity - people);
  const lobby = !!cfg.lobby && (!cfg.lobbyEnds || cfg.lobbyEnds > Date.now());
  const roster = cfg.roster?.war === (cfg.war || 1) && !lobby ? cfg.roster.uids : null;
  const bots = active.filter(d => d.get("bot") && (!roster || roster.includes(d.id))).length;
  return { gameId: ref.id, member: member.exists, name: cfg.name || "", frontName: cfg.frontName || "", host: players.docs.find(d => d.id === cfg.host)?.get("nick") || "A friend",
    war: cfg.war || 1, tz: cfg.tz, lockHour: cfg.lockHour, autoStart: !!cfg.autoStart, autoStartGap: Number(cfg.autoStartGap) || 0, lobby, lobbyEnds: cfg.lobbyEnds || null, capacity, people, free, bots: roster ? bots : Math.min(free, bots) };
});

exports.reassignSeat = onCall(async request => {
  const gameId = await hostOnly(request), { fromUid, toUid } = request.data || {}; // fromUid: the seat (the lord as listed in the game)
  if (typeof fromUid !== "string" || typeof toUid !== "string" || !fromUid || !toUid || fromUid === toUid) throw new HttpsError("invalid-argument", "Choose the lord and their new account.");
  try { await reassignSeat(getFirestore(), gameId, fromUid, toUid, request.data); return { ok: true }; }
  catch (e) { throw new HttpsError("failed-precondition", (e && e.message) || "Could not move the seat."); }
});

exports.setBots = onCall(async request => {
  const gameId = await hostOnly(request), data = request.data || {}, n = Number(data.count), removeId = typeof data.removeId === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(data.removeId) ? data.removeId : null;
  if (!removeId && (!Number.isFinite(n) || n < 0 || n > 12)) throw new HttpsError("invalid-argument", "How many bots?");
  try { return await setBots(getFirestore(), gameId, n, { removeId }); }
  catch (e) { throw new HttpsError("failed-precondition", (e && e.message) || "Could not change the bots."); }
});

exports.expandWar = onCall(async request => {
  const gameId = await hostOnly(request), data = request.data || {}, seats = Number(data.seats);
  if (!Number.isFinite(seats) || seats < 2 || seats > 12) throw new HttpsError("invalid-argument", "Choose a valid number of seats.");
  return expandWar(getFirestore(), gameId, seats).catch(warErr("expandWar", gameId));
});

exports.claimBotSeat = onCall(async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first.");
  const data = request.data || {}, gameId = String(data.gameId || "");
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(gameId)) throw new HttpsError("invalid-argument", "Which game?");
  const botId = typeof data.botId === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(data.botId) ? data.botId : null;
  return claimBotSeat(getFirestore(), gameId, request.auth.uid, {
    botId,
    nick: data.nick,
    real: data.real,
    cls: data.cls,
    banner: data.banner || null,
  }).catch(warErr("claimBotSeat", gameId));
});

// a plain-words failure from lib/wars.js goes back to the player as it is; anything else is logged and reported briefly
const warErr = (what, gameId) => e => { if (e && e.plain) throw new HttpsError("failed-precondition", e.message); console.error(what, gameId, e); throw new HttpsError("internal", "Something went wrong. Try again."); };

exports.endWarNow = onCall(async request => {
  const gameId = await hostOnly(request);
  return endWarNow(getFirestore(), gameId).catch(warErr("endWarNow", gameId));
});

exports.deleteGame = onCall(async request => {
  const gameId = await hostOnly(request);
  if (!request.data || request.data.confirm !== "DELETE") throw new HttpsError("invalid-argument", "Deleting needs confirming.");
  return deleteGame(getFirestore(), gameId).catch(warErr("deleteGame", gameId));
});

exports.cleanBrokenWars = onCall(async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first.");
  return cleanBrokenWars(getFirestore(), request.auth.uid).catch(warErr("cleanBrokenWars", request.auth.uid));
});

exports.leaveGame = onCall(async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first.");
  const gameId = String((request.data && request.data.gameId) || "");
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(gameId)) throw new HttpsError("invalid-argument", "Which game?");
  return leaveGame(getFirestore(), gameId, request.auth.uid).catch(warErr("leaveGame", gameId));
});

exports.diplomacyAction = onCall(async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first.");
  const data = request.data || {}, gameId = String(data.gameId || "");
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(gameId)) throw new HttpsError("invalid-argument", "Which game?");
  return diplomacyAction(getFirestore(), gameId, request.auth.uid, data, { send }).catch(warErr("diplomacyAction", gameId));
});

function adminOnly(request) {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first.");
  if (!isAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Admin access required.");
}

exports.adminListWars = onCall(async request => {
  adminOnly(request);
  return listAllWars(getFirestore(), request.data || {}).catch(warErr("adminListWars", "all"));
});

exports.adminWarDetail = onCall(async request => {
  adminOnly(request);
  const gameId = String((request.data && request.data.gameId) || "");
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(gameId)) throw new HttpsError("invalid-argument", "Which game?");
  return getWarDetail(getFirestore(), getAuth(), gameId, request.data.contacts === true).catch(warErr("adminWarDetail", gameId));
});

exports.adminEndWar = onCall(async request => {
  adminOnly(request);
  const gameId = await checkWarAction(getFirestore(), request.data || {}, "END").catch(warErr("adminEndWar", "review"));
  return endWarNow(getFirestore(), gameId).catch(warErr("adminEndWar", gameId));
});

exports.adminDeleteWar = onCall(async request => {
  adminOnly(request);
  const gameId = await checkWarAction(getFirestore(), request.data || {}, "DELETE").catch(warErr("adminDeleteWar", "review"));
  return deleteGame(getFirestore(), gameId).catch(warErr("adminDeleteWar", gameId));
});

exports.adminBroadcastPush = onCall(async request => {
  adminOnly(request);
  throw new HttpsError("failed-precondition", "Review and send pushes from a live announcement.");
});

exports.adminListAnnouncements = onCall(async request => {
  adminOnly(request);
  return listAnnouncements(getFirestore(), request.data || {}).catch(warErr("adminListAnnouncements", "all"));
});

exports.adminSaveAnnouncement = onCall(async request => {
  adminOnly(request);
  return saveAnnouncement(getFirestore(), send, request.data || {}).catch(warErr("adminSaveAnnouncement", "save"));
});

exports.adminDeleteAnnouncement = onCall(async request => {
  adminOnly(request);
  const id = String((request.data && request.data.id) || "");
  return deleteAnnouncement(getFirestore(), request.data || {}).catch(warErr("adminDeleteAnnouncement", id));
});

exports.adminSendAnnouncementPush = onCall(async request => {
  adminOnly(request);
  const d = request.data || {}, id = String(d.id || "");
  return sendAnnouncementPush(getFirestore(), send, d).catch(warErr("adminSendAnnouncementPush", id));
});

exports.adminGetBalance = onCall(async request => {
  adminOnly(request);
  return getBalanceConfig(getFirestore()).catch(warErr("adminGetBalance", "balance"));
});

exports.adminSaveBalance = onCall(async request => {
  adminOnly(request);
  const actor = String((request.auth && request.auth.token && request.auth.token.email) || "");
  return saveBalanceConfig(getFirestore(), request.data || {}, actor).catch(warErr("adminSaveBalance", "balance"));
});

exports.adminGetEvents = onCall(async request => {
  adminOnly(request);
  return getEventsConfig(getFirestore()).catch(warErr("adminGetEvents", "events"));
});

exports.adminSaveEvents = onCall(async request => {
  adminOnly(request);
  const actor = String((request.auth && request.auth.token && request.auth.token.email) || "");
  return saveEventsConfig(getFirestore(), request.data || {}, actor).catch(warErr("adminSaveEvents", "events"));
});

exports.allianceBoardAction = onCall(async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first.");
  const d = request.data || {}, gameId = String(d.gameId || "");
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(gameId)) throw new HttpsError("invalid-argument", "Which game?");
  return allianceBoardAction(getFirestore(), gameId, request.auth.uid, d).catch(warErr("allianceBoardAction", gameId));
});

exports.placeBounty = onCall(async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first.");
  const d = request.data || {}, gameId = String(d.gameId || "");
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(gameId)) throw new HttpsError("invalid-argument", "Which game?");
  return placeBounty(getFirestore(), gameId, request.auth.uid, d).catch(warErr("placeBounty", gameId));
});

exports.remindLobbyUnready = onCall(async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first.");
  const d = request.data || {}, gameId = String(d.gameId || "");
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(gameId)) throw new HttpsError("invalid-argument", "Which game?");
  return remindLobbyUnready(getFirestore(), gameId, request.auth.uid, send).catch(warErr("remindLobbyUnready", gameId));
});

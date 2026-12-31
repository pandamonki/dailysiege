// Hosted wars and battle resolution, run against the Firestore emulator with the server's own code.
//   firebase emulators:exec --only firestore --project demo-dailysiege "node --test emulator-tests/wars.spec.mjs"
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(new URL("../functions/package.json", import.meta.url)); // the server's own packages
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, Timestamp } = require("firebase-admin/firestore");
let db, wars, resolve;

before(() => { initializeApp({ projectId: "demo-dailysiege" }); db = getFirestore(); wars = require("./lib/wars.js"); resolve = require("./lib/resolve.js"); });

// a game in the middle of war 1: a host, two lords (one playing from a replacement account), a bot, a fought battle and an invite
async function makeGame(id) {
  const g = db.collection("games").doc(id), b = db.batch();
  b.set(g, { host: "host1", war: 1, lobby: true, lobbyEnds: 1, planDay: "2026-11-20", startDate: "2026-11-18", clockWar: 1, inviteCode: "code" + id, tz: "UTC", lockHour: 20 }); // as a real war: the lobby flag stays set once registration closes
  for (const uid of ["host1", "lordA", "lordB", "bot1"]) b.set(g.collection("players").doc(uid), { nick: uid, joinedAt: 1, fromWeek: "2026-11-18", ...(uid === "bot1" ? { bot: true } : {}) });
  for (const uid of ["host1", "lordA", "lordB"]) b.set(g.collection("members").doc(uid), { invite: "code" + id, at: 1 });
  b.set(g.collection("members").doc("lordB2"), { invite: "code" + id, at: 2, seat: "lordB" }); // lordB's new phone
  b.set(g.collection("players").doc("lordA").collection("private").doc("state"), { gold: 100 });
  b.set(g.collection("battles").doc("2026-11-18"), { war: 1, results: [{ pid: "host1", points: 9 }, { pid: "lordA", points: 5 }, { pid: "lordB", points: 3 }] });
  b.set(db.collection("invites").doc("code" + id), { gameId: id, createdAt: 1 });
  for (const uid of ["host1", "lordA", "lordB", "lordB2"]) b.set(db.collection("users").doc(uid), { games: [id, "other-game"], gameId: id }, { merge: true });
  await b.commit(); return g;
}

test("leaving: the castle is out, every account on that seat loses access, and the war is off the list", async () => {
  const g = await makeGame("leave-game-1");
  await wars.leaveGame(db, "leave-game-1", "lordB2"); // leaving from the replacement account
  assert.equal((await g.collection("players").doc("lordB").get()).get("left"), true);
  assert.equal((await g.collection("players").doc("lordB").get()).get("kicked"), undefined, "leaving is not being removed");
  assert.equal((await g.collection("members").doc("lordB2").get()).exists, false);
  assert.equal((await g.collection("members").doc("lordB").get()).exists, false, "the seat's other account goes too");
  const u = (await db.collection("users").doc("lordB2").get()).data();
  assert.deepEqual(u.games, ["other-game"]); assert.equal(u.gameId, undefined);
  assert.equal((await g.collection("battles").doc("2026-11-18").get()).exists, true, "battles stay");
  assert.equal((await g.collection("members").doc("lordA").get()).exists, true, "other lords are untouched");
});

test("leaving is refused for the host and for someone not in the game", async () => {
  await makeGame("leave-game-2");
  await assert.rejects(wars.leaveGame(db, "leave-game-2", "host1"), /host/);
  await assert.rejects(wars.leaveGame(db, "leave-game-2", "stranger"), /not in this game/);
  await assert.rejects(wars.leaveGame(db, "no-such-game", "lordA"), /not found/);
});

test("ending is refused while registration is open", async () => {
  const g = await makeGame("end-game-0"); await g.update({ startDate: null, planDay: null, lobbyEnds: Date.now() + 864e5 });
  await assert.rejects(wars.endWarNow(db, "end-game-0"), /No war is under way/);
});

test("ending early: the hall of fame comes from the battles so far, registration reopens, nothing is deleted", async () => {
  const g = await makeGame("end-game-1");
  assert.deepEqual(await wars.endWarNow(db, "end-game-1", { now: 5000 }), { ended: 1 });
  const cfg = (await g.get()).data();
  assert.equal(cfg.war, 2); assert.equal(cfg.lobby, true);
  assert.deepEqual(cfg.hall.map(h => [h.war, h.top.map(t => t.pid), h.bronson && h.bronson.pid]), [[1, ["host1", "lordA", "lordB"], "lordB"]]);
  assert.equal(cfg.hall[0].summary.day, 1);
  assert.deepEqual(cfg.hall[0].summary.days, ["2026-11-18"]);
  assert.deepEqual(cfg.hall[0].summary.rank.map(r => [r.pid, r.pts]), [["host1", 9], ["lordA", 5], ["lordB", 3]]);
  assert.ok(Array.isArray(cfg.hall[0].summary.prizes));
  assert.equal((await g.collection("battles").doc("2026-11-18").get()).exists, true);
  assert.equal((await g.collection("players").doc("lordA").collection("private").doc("state").get()).exists, true);
  await assert.rejects(wars.endWarNow(db, "end-game-1"), /No war is under way/, "a second tap can't end the next war (its clock is still the old one's)");
  await g.update({ startDate: null, planDay: null }); // once the clock is cleared: registration is open
  await assert.rejects(wars.endWarNow(db, "end-game-1"), /No war is under way/);
});

test("one-off Bronson backfill populates missing past war bronson entries once and skips thereafter", async () => {
  const g = await makeGame("backfill-bronson-1");
  await g.update({
    war: 2, lobby: true, startDate: null, planDay: null,
    hall: [{ war: 1, at: 4000, top: [{ pid: "host1", name: "host1", pts: 9 }, { pid: "lordA", name: "lordA", pts: 5 }, { pid: "lordB", name: "lordB", pts: 3 }] }],
  });
  const first = await resolve.backfillBronsonHall(db, { now: 9000 });
  assert.ok(first.updatedGames >= 1 && first.updatedWars >= 1);
  const cfg = (await g.get()).data();
  assert.deepEqual(cfg.hall[0].bronson, { pid: "lordB", name: "lordB", pts: 3 });
  assert.deepEqual(await resolve.backfillBronsonHall(db, { now: 9500 }), { skipped: true });
});

test("one-off war summary backfill populates frozen past war summaries once and skips thereafter", async () => {
  const g = await makeGame("backfill-summary-1");
  await g.update({
    war: 2, lobby: true, startDate: null, planDay: null,
    hall: [{ war: 1, at: 4000, top: [{ pid: "host1", name: "host1", pts: 9 }, { pid: "lordA", name: "lordA", pts: 5 }, { pid: "lordB", name: "lordB", pts: 3 }], bronson: { pid: "lordB", name: "lordB", pts: 3 } }],
  });
  const first = await resolve.backfillWarSummaryHall(db, { now: 9100 });
  assert.ok(first.updatedGames >= 1 && first.updatedWars >= 1);
  const cfg = (await g.get()).data();
  assert.equal(cfg.hall[0].summary.day, 1);
  assert.deepEqual(cfg.hall[0].summary.days, ["2026-11-18"]);
  assert.deepEqual(cfg.hall[0].summary.rank.map(r => [r.pid, r.pts]), [["host1", 9], ["lordA", 5], ["lordB", 3]]);
  assert.ok(Array.isArray(cfg.hall[0].summary.prizes));
  assert.deepEqual(await resolve.backfillWarSummaryHall(db, { now: 9600 }), { skipped: true });
});

test("deleting: the game and everything in it is gone, the invite is dead, and it is off every list", async () => {
  const g = await makeGame("del-game-1");
  const r = await wars.deleteGame(db, "del-game-1");
  assert.equal(r.deleted, true);
  assert.equal((await g.get()).exists, false);
  for (const sub of ["players", "members", "battles"]) assert.equal((await g.collection(sub).get()).size, 0, sub);
  assert.equal((await g.collection("players").doc("lordA").collection("private").doc("state").get()).exists, false, "private state too");
  assert.equal((await db.collection("invites").doc("codedel-game-1").get()).exists, false);
  for (const uid of ["host1", "lordA", "lordB", "lordB2"]) { const u = (await db.collection("users").doc(uid).get()).data(); assert.deepEqual(u.games, ["other-game"], uid); assert.equal(u.gameId, undefined, uid); }
  assert.equal((await db.collection("games").doc("leave-game-1").get()).exists, true, "other games are untouched");
  await assert.rejects(wars.deleteGame(db, "del-game-1"), /not found/);
});

test("cleaning up: a broken war (no host membership, no battles) goes, real wars and other hosts' wars stay", async () => {
  await makeGame("clean-real-1");
  await db.collection("games").doc("clean-broken-1").set({ host: "hostX", war: 1, planDay: "2026-11-22", startDate: "2026-11-18" }); // half-empty: no members, no battles
  await db.collection("games").doc("clean-broken-1").collection("players").doc("hostX").set({ nick: "x" });
  await db.collection("games").doc("clean-other-1").set({ host: "someoneElse", war: 1 });
  await db.collection("users").doc("hostX").set({ games: ["clean-broken-1", "clean-real-1"], gameId: "clean-broken-1" });
  assert.deepEqual(await wars.cleanBrokenWars(db, "hostX"), { removed: 1 });
  assert.equal((await db.collection("games").doc("clean-broken-1").get()).exists, false);
  assert.equal((await db.collection("games").doc("clean-broken-1").collection("players").get()).size, 0);
  assert.equal((await db.collection("games").doc("clean-other-1").get()).exists, true, "another host's war is untouched");
  assert.equal((await db.collection("games").doc("clean-real-1").get()).exists, true);
  assert.deepEqual(await wars.cleanBrokenWars(db, "host1"), { removed: 0 }, "a real war is never removed");
  const u = (await db.collection("users").doc("hostX").get()).data(); assert.deepEqual(u.games, ["clean-real-1"]); assert.equal(u.gameId, undefined);
});

test("locking the roster publishes every registered lord's hero from private state, including timed lobby closes", async () => {
  const now = Date.UTC(2026, 10, 18, 12, 0, 0), g = db.collection("games").doc("lock-heroes-1"), open = db.collection("games").doc("lock-heroes-open");
  const b = db.batch();
  b.set(g, { host: "host1", war: 1, lobby: true, lobbyEnds: now - 1000, tz: "UTC", lockHour: 20, inviteCode: "codehero1" });
  b.set(g.collection("players").doc("host1"), { nick: "Host", joinedAt: 1, fromWeek: "0000-00-00", readyWar: 1 });
  b.set(g.collection("players").doc("lordA"), { nick: "Alice", joinedAt: 2, fromWeek: "0000-00-00", readyWar: 1 });
  b.set(g.collection("players").doc("lordB"), { nick: "Bob", joinedAt: 3, fromWeek: "0000-00-00", cls: "warrior", readyWar: 1 }); // stale class from an earlier war
  b.set(g.collection("players").doc("pending1"), { nick: "Late", joinedAt: 4, fromWeek: "0000-00-00", pending: true });
  b.set(g.collection("players").doc("bot1"), { nick: "Bot", joinedAt: 5, fromWeek: "0000-00-00", bot: true, cls: "archer" });
  b.set(g.collection("players").doc("host1").collection("private").doc("state"), { cls: "shaman", gold: 300 });
  b.set(g.collection("players").doc("lordA").collection("private").doc("state"), { cls: "mage", gold: 300 });
  b.set(g.collection("players").doc("lordB").collection("private").doc("state"), { cls: "rogue", gold: 300 });
  b.set(g.collection("players").doc("pending1").collection("private").doc("state"), { cls: "warrior", gold: 300 });
  // another game whose registration is still open: must not be touched
  b.set(open, { host: "host2", war: 1, lobby: true, lobbyEnds: now + 3600e3, tz: "UTC", lockHour: 20, inviteCode: "codehero2" });
  b.set(open.collection("players").doc("host2"), { nick: "Host2", joinedAt: 1, fromWeek: "0000-00-00" });
  b.set(open.collection("players").doc("host2").collection("private").doc("state"), { cls: "shaman", gold: 300 });
  await b.commit();

  const locked = await resolve.lockClosedLobbies(db, { now });
  assert.ok(locked.includes("lock-heroes-1"), "closed lobby was locked");
  assert.ok(!locked.includes("lock-heroes-open"), "open lobby was not locked");

  const cfg = (await g.get()).data();
  assert.equal(cfg.startDate, "2026-11-18");
  assert.deepEqual(cfg.roster.uids, ["bot1", "host1", "lordA", "lordB"]);
  assert.equal((await g.collection("players").doc("host1").get()).get("cls"), "shaman");
  assert.equal((await g.collection("players").doc("lordA").get()).get("cls"), "mage");
  assert.equal((await g.collection("players").doc("lordB").get()).get("cls"), "rogue", "updated from stale class");
  assert.equal((await g.collection("players").doc("bot1").get()).get("cls"), "archer", "bot class preserved");
  assert.equal((await g.collection("players").doc("pending1").get()).get("cls"), undefined, "pending player stays hidden");
  assert.equal((await open.collection("players").doc("host2").get()).get("cls"), undefined, "open lobby stays hidden");
  const world = await resolve.loadWorld(g, cfg, cfg.startDate);
  const { loadGame, SIM_FILES, WORLD_FILES } = require("./lib/game.js");
  const { plans } = loadGame([...SIM_FILES, ...WORLD_FILES]).get("buildBattleInputs")(world, cfg.startDate);
  for (const [uid, cls] of [["host1", "shaman"], ["lordA", "mage"], ["lordB", "rogue"]]) {
    const p = plans.find(q => q.pid === uid);
    assert.equal(p.noOrders, true);
    assert.equal(p.cls, cls, "a registered hero fights as published without needing a seal");
  }
});

test("expansion updates the draft, reset position and prior seal from their own saved layouts", async () => {
  const g = await makeGame("expand-game-1");
  await g.update({ maxPlayers: 4, roster: { ordered: true, war: 1, heroes: true, week: "2026-11-18", uids: ["host1", "lordA", "bot1", "lordB"] } });
  const lord = g.collection("players").doc("lordB"), st = lord.collection("private").doc("state"), ord = lord.collection("orders").doc("2026-11-20");
  const placement = { placeCastle: [8, 15], placeN: 17, place: { "8,13": "champ" } };
  const draft = { castle: [8, 15], mapN: 17, pieces: [{ kind: "champ", r: 8, c: 13 }] };
  const prior = { ...draft, sealed: true, pieces: [{ kind: "champ", r: 8, c: 14 }] };
  await st.set({ ...placement, daySnap: placement, sealedSnap: prior });
  await ord.set({ ...draft, war: 1, sealed: false, sealedPlan: prior });
  await require("./lib/bots.js").expandWar(db, g.id, 6);
  const state = (await st.get()).data(), order = (await ord.get()).data();
  for (const x of [state, state.daySnap]) {
    assert.deepEqual(x.placeCastle, [1, 9]);
    assert.equal(x.placeN, 19);
    assert.deepEqual(x.place, { "3,9": "champ" });
  }
  for (const x of [order, order.sealedPlan, state.sealedSnap]) {
    assert.deepEqual(x.castle, [1, 9]);
    assert.equal(x.mapN, 19);
    assert.deepEqual(x.pieces, [{ kind: "champ", r: x.sealed ? 2 : 3, c: 9 }]);
  }
});

// War 2 can reuse a date from war 1. Both the public seal and the saved orders must belong to this war.
const day = "2026-12-18", tomorrow = "2026-12-19", now = Date.parse(day + "T12:00:00Z"), lock = Date.parse(day + "T20:00:00Z");
async function planningGame(id, uids, settings = {}) {
  const g = db.collection("games").doc(id), b = db.batch(), week = settings.startDate || day;
  b.set(g, {
    host: "host1", war: 2, lobby: true, lobbyEnds: Date.parse(week + "T10:00:00Z"), startDate: week, tz: "UTC", lockHour: 20,
    clockWar: 2, planDay: day, nextPlanDay: tomorrow, nextLockAt: Timestamp.fromMillis(lock), lockAfter: Timestamp.fromMillis(lock + 864e5),
    roster: { war: 2, week, uids, heroes: true }, ...settings,
  });
  uids.forEach((uid, i) => b.set(g.collection("players").doc(uid), {
    nick: uid, joinedAt: i + 1, fromWeek: week, war: 2, ...(uid.startsWith("bot") ? { bot: true, cls: uid === "bot1" ? "archer" : "rogue" } : {}),
  }));
  await b.commit();
  return g;
}
async function seal(g, uid, forDay = day) {
  const p = g.collection("players").doc(uid), b = db.batch();
  b.update(p, { sealedFor: forDay, war: 2 });
  b.set(p.collection("orders").doc(forDay), { sealed: true, war: 2, cls: "mage", pieces: [] });
  await b.commit();
}
const checkEarly = (g, options) => resolve.checkEarlyAutoStart(db, g.id, { now, day, war: 2, ...options });
async function assertStream(g, published, forDay = day) {
  const stream = (await g.get()).get("battleStream");
  const battle = await g.collection("battles").doc(forDay + "~w2").get();
  assert.equal(stream.day, forDay);
  assert.equal(stream.war, 2);
  assert.equal(stream.startsAt.toMillis(), published + 1000);
  assert.ok(battle.get("duration") > 0);
  assert.equal(stream.endsAt.toMillis() - stream.startsAt.toMillis(), Math.round(battle.get("duration") * 1000));
  return stream.endsAt.toMillis();
}

test("auto-start waits for every active human's public seal and saved orders for this day and war", async () => {
  const g = await planningGame("early-seals", ["host1", "lordA", "bot1"], { autoStart: true });
  const lord = g.collection("players").doc("lordA"), order = lord.collection("orders").doc(day);
  const waiting = async reason => assert.deepEqual(await checkEarly(g), [], reason);
  await seal(g, "host1");
  await waiting("another human is still planning");
  await lord.update({ sealedFor: day });
  await waiting("the public seal alone is insufficient");
  await order.set({ sealed: true, war: 1 });
  await waiting("same date in the previous war");
  await order.set({ sealed: false, war: 2, sealedPlan: { sealed: true } });
  await waiting("reopened orders still have a copy for the scheduled lock");
  await seal(g, "lordA");
  await lord.update({ war: 1 });
  await waiting("public seal from the previous war");
  await lord.update({ war: 2, sealedFor: tomorrow });
  await waiting("a seal for another day");
  await lord.update({ sealedFor: day });
  assert.deepEqual(await checkEarly(g, { war: 1 }), [], "a delayed event from the previous war");
  assert.equal((await g.collection("battles").get()).size, 0);

  await g.collection("players").doc("late").set({ joinedAt: 10, fromWeek: tomorrow });
  await g.collection("members").doc("host1").set({ at: 1 });
  await db.collection("users").doc("host1").set({ fcmTokens: ["host-phone"] }, { merge: true });
  const pushes = [], send = async token => pushes.push(token);
  const results = await Promise.all([checkEarly(g, { send }), checkEarly(g, { send })]);
  assert.deepEqual(results.flat(), [{ day, fought: true, lords: 3 }], "concurrent triggers claim the day once");
  assert.deepEqual(pushes, ["host-phone"]);
  const battles = await g.collection("battles").get();
  assert.deepEqual(battles.docs.map(d => d.id), [day + "~w2"]);
  const plans = battles.docs[0].get("inputs.plans");
  assert.deepEqual(plans.map(p => p.pid).sort(), ["bot1", "host1", "lordA"]);
  assert.equal(plans.find(p => p.pid === "lordA").cls, "mage", "the last seal is included in the replay");
  assert.equal((await g.get()).get("planDay"), tomorrow);
  await assertStream(g, now);
});

test("auto-start snapshots taunts saved after sealing, even during the fight calculation", async () => {
  const g = await planningGame("early-taunts", ["host1", "lordA"], { autoStart: true });
  await seal(g, "host1");
  await seal(g, "lordA");
  const player = g.collection("players").doc("host1"), order = player.collection("orders").doc(day);
  const banner = { pat: "cross", em: "tower", tv: "Old", te: "Stale", tc: "Old castle", th: [{ uid: "lordA", line: "Old hero" }] };
  await order.update({ banner });
  await player.collection("private").doc("state").set({ banner });
  const profile = { ...banner, tv: "New", te: "Changed", tc: "Mind the moat", th: [{ uid: "lordA", line: "Duck!" }] };
  await player.update({ banner: profile });
  const W = await resolve.loadWorld(g, (await g.get()).data(), day);
  assert.deepEqual(W.players.host1.state.banner, profile);

  // Deliver one more profile save between the simulation and the server claiming the day.
  const racing = {
    collection: name => db.collection(name),
    async runTransaction(commit) {
      await player.update({ "banner.tv": "Last word!", "banner.te": "", "banner.tc": "", "banner.th": [{ uid: "lordA", line: "Too late!" }] });
      return db.runTransaction(commit);
    },
  };
  await resolve.checkEarlyAutoStart(racing, g.id, { now, day, war: 2 });
  const battle = await g.collection("battles").doc(day + "~w2").get();
  const saved = { ...banner, tv: "Last word!", te: "", tc: "", th: [{ uid: "lordA", line: "Too late!" }] };
  assert.deepEqual(battle.get("inputs.plans").find(p => p.pid === "host1").banner, saved);
  await player.update({ "banner.th": [], "banner.tc": "New castle" });
  await seal(g, "host1", tomorrow);
  await seal(g, "lordA", tomorrow);
  await resolve.checkEarlyAutoStart(db, g.id, { now: await assertStream(g, now), day: tomorrow, war: 2 });
  const next = await g.collection("battles").doc(tomorrow + "~w2").get();
  const nextBanner = next.get("inputs.plans").find(p => p.pid === "host1").banner;
  assert.deepEqual(nextBanner.th, []);
  assert.equal(nextBanner.tc, "New castle");
  assert.deepEqual((await battle.ref.get()).get("inputs.plans").find(p => p.pid === "host1").banner, saved);
  assert.deepEqual((await order.get()).get("banner"), banner);
});

test("auto-start is off by default and can start another battle as soon as the stream ends", async () => {
  const g = await planningGame("early-solo", ["host1", "bot1", "lordA"]);
  await g.collection("players").doc("lordA").update({ left: true });
  await seal(g, "host1");
  assert.deepEqual(await checkEarly(g), [], "default settings");
  await g.update({ autoStart: false });
  assert.deepEqual(await checkEarly(g), [], "explicitly disabled");
  await g.update({ autoStart: true });
  assert.deepEqual(await checkEarly(g), [{ day, fought: true, lords: 2 }]);
  const cfg = (await g.get()).data();
  assert.equal(cfg.planDay, tomorrow);
  assert.equal(cfg.nextLockAt.toMillis(), lock, "early auto-advance pulls the next deadline to the next daily slot");
  const end = await assertStream(g, now);
  await seal(g, "host1", tomorrow);
  assert.deepEqual(await checkEarly(g, { now: end - 1, day: tomorrow }), [], "another seal cannot cut off a stream");
  assert.deepEqual(await checkEarly(g, { now: end }), [], "a delayed duplicate cannot fight the next day");
  assert.deepEqual(await checkEarly(g, { now: end, day: tomorrow }), [{ day: tomorrow, fought: true, lords: 2 }]);
  await assertStream(g, end, tomorrow);
  assert.equal((await g.collection("battles").get()).size, 2);
});

test("auto-start needs an active war, a human and an opponent", async () => {
  assert.deepEqual(await checkEarly(db.collection("games").doc("early-deleted")), [], "the game has been deleted");
  const g = await planningGame("early-lobby", ["host1", "bot1"], { autoStart: true, startDate: null, lobbyEnds: now + 3600e3 });
  await seal(g, "host1");
  assert.deepEqual(await checkEarly(g), [], "registration is still open");
  await g.collection("players").doc("host1").update({ readyWar: 2 });
  await g.update({ lobbyEnds: now - 1, roster: null });
  assert.deepEqual(await checkEarly(g), [{ day, fought: true, lords: 2 }], "a scheduled close needs no wait for the roster sweep");
  assert.equal((await g.get()).get("startDate"), day);
  const bots = await planningGame("early-bots", ["bot1", "bot2"], { autoStart: true });
  assert.deepEqual(await checkEarly(bots), [], "bots alone cannot advance the clock");
  const solo = await planningGame("early-alone", ["host1"], { autoStart: true });
  await seal(solo, "host1");
  assert.deepEqual(await checkEarly(solo), [], "a lone player cannot skip the day");
});

test("the scheduled lock still resolves an auto-start war when a player misses the day", async () => {
  const g = await planningGame("early-fallback", ["host1", "lordA"], { autoStart: true });
  await seal(g, "host1");
  assert.deepEqual(await checkEarly(g), []);
  assert.deepEqual(await resolve.resolveDue(db, g.id, { now: lock }), [{ day, fought: true, lords: 2 }]);
  assert.deepEqual(await checkEarly(g, { now: lock + 1 }), []);
  assert.equal((await g.get()).get("planDay"), tomorrow);
  await assertStream(g, lock);
});

test("late recovery, forced tests and a day without an opponent never open a stream", async () => {
  for (const [id, opts, fought] of [
    ["late", { now: lock + 60 * 60_000 }, true],
    ["forced", { now, force: true }, true],
    ["alone", { now: lock }, false],
  ]) {
    const g = await planningGame("stream-" + id, fought ? ["host1", "bot1"] : ["host1"]);
    assert.deepEqual(await resolve.resolveDue(db, g.id, opts), [{ day, fought, lords: fought ? 2 : 1 }]);
    assert.equal((await g.get()).get("battleStream"), undefined);
  }
});

test("an early final battle ends the war once and reopens registration", async () => {
  const g = await planningGame("early-final", ["host1", "bot1"], { autoStart: true, startDate: "2026-12-12" });
  await seal(g, "host1");
  assert.deepEqual(await checkEarly(g), [{ day, fought: true, lords: 2 }]);
  assert.deepEqual(await checkEarly(g), []);
  const cfg = (await g.get()).data();
  assert.equal(cfg.war, 3);
  assert.equal(cfg.lobbyEnds, undefined);
  assert.deepEqual(cfg.hall.map(h => h.war), [2]);
  await assertStream(g, now);
});

test("the alliance board and diplomacy reopen at the shared stream end", async () => {
  const { diplomacyAction } = require("./lib/diplomacy.js");
  const { allianceBoardAction } = require("./lib/allianceBoard.js");
  const g = await makeGame("battle-stream-alliances");
  const propose = at => diplomacyAction(db, g.id, "lordA", { action: "propose", targetUid: "host1" }, { now: at });
  const remove = at => allianceBoardAction(db, g.id, "lordA", { action: "deletePost", postId: "note" }, { now: at });
  const note = g.collection("allianceBoard").doc("note");
  await note.set({ uid: "lordA", text: "Ready" });
  await g.update({ nextLockAt: Timestamp.fromMillis(5000) });
  await assert.rejects(remove(5000), /battle/);
  await g.update({ nextLockAt: Timestamp.fromMillis(5000 + 864e5), battleStream: {
    day: "2026-11-19", war: 1, startsAt: Timestamp.fromMillis(8000), endsAt: Timestamp.fromMillis(60000),
  } });
  for (const at of [5000, 59999]) {
    await assert.rejects(propose(at), /locked/);
    await assert.rejects(remove(at), /battle/);
  }
  assert.ok((await note.get()).exists);
  await remove(60000);
  assert.equal((await note.get()).exists, false);
  assert.ok((await propose(60000)).proposalId);
});

test("leave a carried house, notify allies, then sign a new pact before the same lock", async () => {
  const { diplomacyAction } = require("./lib/diplomacy.js");
  const { allianceBoardAction } = require("./lib/allianceBoard.js");
  const g = await makeGame("switch-house"), day = "2026-11-20", sent = [];
  const act = (uid, action, data = {}) => diplomacyAction(db, g.id, uid, { action, ...data },
    { now: 5000, send: (token, msg) => sent.push([token, msg.body]) });
  const board = uid => allianceBoardAction(db, g.id, uid, { action: "sharePlan", plan: { cls: "mage", targets: ["lordA", "lordB", "host1"] } });
  await g.collection("battles").doc("2026-11-19").set({ week: "2026-11-18", pairsEnd: ["lordA|lordB"] });
  await db.collection("users").doc("lordA").set({ fcmTokens: ["a"] }, { merge: true });
  const a = await board("lordA"), b = await board("lordB2");
  for (const post of [a, b]) {
    const shared = await g.collection("allianceBoard").doc(post.id).get();
    assert.deepEqual(shared.get("plan.targets"), ["host1"], "the server strips allies even without betrayal metadata");
  }
  const invite = await act("lordA", "propose", { targetUid: "host1", gold: 100 });
  await assert.rejects(act("lordB2", "leave", { partners: ["host1"] }), /changed/);
  await act("lordB2", "leave", { partners: ["lordA"], day });
  assert.equal(sent.filter(([t, msg]) => t === "a" && msg.includes("lordB left")).length, 1);
  await assert.rejects(act("lordB2", "approve", { proposalId: invite.proposalId }), /no longer open/);
  await assert.rejects(board("lordB2"), /Join an alliance/);
  for (const [post, uid] of [[a, "lordA"], [b, "lordB"]]) {
    assert.deepEqual((await g.collection("allianceBoard").doc(post.id).get()).get("visibleTo"), [uid]);
  }
  const next = await act("lordB2", "propose", { targetUid: "host1" });
  await act("host1", "approve", { proposalId: next.proposalId });
  const W = await resolve.loadWorld(g, (await g.get()).data(), day);
  const { loadGame, SIM_FILES, WORLD_FILES } = require("./lib/game.js");
  const game = loadGame([...SIM_FILES, ...WORLD_FILES]);
  const { plans } = game.get("buildBattleInputs")(W, day);
  assert.deepEqual([...plans.find(p => p.pid === "lordB").pacts], ["host1"]);
  assert.equal(plans.find(p => p.pid === "lordB").leftAlliance, true);
  assert.deepEqual(W.diplomacy.filter(d => d.public).map(d => d.type), ["split"]);
  await g.update({ nextLockAt: Timestamp.fromMillis(5000) });
  await assert.rejects(act("lordB2", "leave"), /locked/);
});

test("leaving overlapping private agreements preserves the other pair and alerts each ally once", async () => {
  const { diplomacyAction } = require("./lib/diplomacy.js");
  const g = await makeGame("private-trio"), sent = [];
  const act = (uid, action, data = {}) => diplomacyAction(db, g.id, uid, { action, ...data },
    { now: 5000, send: (token, msg) => sent.push([token, msg.body]) });
  for (const uid of ["lordA", "lordB"]) await db.collection("users").doc(uid).set({ fcmTokens: [uid] }, { merge: true });
  const first = await act("host1", "propose", { targetUid: "lordA", gold: 100 });
  await act("lordA", "approve", first);
  const third = await act("host1", "propose", { targetUid: "lordB", gold: 200 });
  await act("lordA", "approve", third);
  await act("lordB", "approve", third);
  sent.length = 0;
  await act("host1", "leave");
  assert.deepEqual(sent.map(([t]) => t).sort(), ["lordA", "lordB"]);
  const docs = (await g.collection("diplomacy").get()).docs.map(d => d.data());
  assert.ok(docs.every(d => !d.public));
  assert.deepEqual(docs.filter(d => d.type === "pact").map(d => [d.pairs, d.transfers]), [[["lordA|lordB"], []]]);
  await assert.rejects(act("host1", "leave"), /standing alone/);
});

test("backing is private, conditional on the trio, and never edits orders", async () => {
  const { diplomacyAction } = require("./lib/diplomacy.js");
  const g = await makeGame("backing-trio"), day = "2026-11-20", sent = [];
  await g.update({ publicAlliances: true });
  const act = (uid, action, data = {}) => diplomacyAction(db, g.id, uid, { action, day, war: 1, ...data },
    { now: 5000, send: (token, msg) => sent.push([token, msg.body]) });
  const req = { target: "host1", partner: "lordB" };
  const ref = g.collection("battles").doc("2026-11-19");
  await ref.set({ week: "2026-11-18", pairsEnd: ["host1|lordA"] });
  await assert.rejects(act("lordA", "inviteBacking", req), /existing ally/);
  await ref.update({ pairsEnd: ["host1|lordA", "host1|lordB", "lordA|lordB"] });
  for (const uid of ["lordA", "lordB", "host1"]) await db.collection("users").doc(uid).set({ fcmTokens: [uid] }, { merge: true });
  const sealed = g.collection("players").doc("lordB").collection("orders").doc(day);
  await sealed.set({ sealed: true, targets: ["bot1"] });
  await assert.rejects(act("lordA", "inviteBacking", { ...req, partner: "host1" }), /existing ally/);
  await assert.rejects(act("lordA", "inviteBacking", { ...req, day: "2026-11-19" }), /locked/);
  const offer = await act("lordA", "inviteBacking", req);
  assert.equal(offer.status, "open");
  const invitation = g.collection("diplomacy").doc(offer.invitationId);
  assert.deepEqual((await invitation.get()).get("visibleTo"), ["lordA", "lordB"]);
  assert.equal((await invitation.get()).get("public"), false);
  await assert.rejects(act("host1", "acceptBacking", offer), /available/);
  await assert.rejects(act("lordA", "acceptBacking", offer), /cannot change/);
  await assert.rejects(act("lordA", "inviteBacking", req), /Withdraw/);
  assert.equal((await act("lordB2", "acceptBacking", offer)).status, "accepted");
  assert.deepEqual((await sealed.get()).data(), { sealed: true, targets: ["bot1"] });
  assert.deepEqual(sent.map(([token]) => token), ["lordB", "lordA"]);
  assert.ok(sent.every(([, body]) => !/host1|lordA|lordB|betray/i.test(body)));
  const world = await resolve.loadWorld(g, (await g.get()).data(), day);
  assert.equal(world.diplomacy.find(d => d.type === "backing").status, "accepted");
  await act("lordB", "withdrawBacking", offer);
  await assert.rejects(act("lordB", "acceptBacking", offer), /available/);
  const second = await act("lordA", "inviteBacking", req);
  await act("lordB", "acceptBacking", second);
  await act("host1", "leave");
  assert.equal((await g.collection("diplomacy").doc(second.invitationId).get()).get("status"), "expired");
  await assert.rejects(act("lordB", "acceptBacking", second), /available/);
});

test("a new third member cannot be targeted or reveal an ignored invitation to the sender", async () => {
  const { diplomacyAction } = require("./lib/diplomacy.js");
  const g = await makeGame("backing-newcomer"), day = "2026-11-20";
  const act = (uid, action, data = {}) => diplomacyAction(db, g.id, uid, { action, day, war: 1, ...data }, { now: 5000 });
  await g.collection("battles").doc("2026-11-19").set({ week: "2026-11-18", pairsEnd: ["host1|lordA"] });
  const invite = await act("host1", "propose", { targetUid: "lordB" });
  await act("lordA", "approve", invite);
  await act("lordB", "approve", invite);
  await assert.rejects(act("host1", "inviteBacking", { partner: "lordA", target: "lordB" }), /existing ally/);
  const request = { partner: "lordB", target: "lordA" };
  const offer = await act("host1", "inviteBacking", request);
  await assert.rejects(act("lordB", "declineBacking", offer), /Unknown diplomacy action/);
  await assert.rejects(act("lordB", "ignoreBacking", offer), /Unknown diplomacy action/);
  await assert.rejects(act("lordB", "withdrawBacking", offer), /cannot change/);
  assert.equal((await g.collection("diplomacy").doc(offer.invitationId).get()).get("status"), "open");
  await assert.rejects(act("host1", "inviteBacking", request), /Withdraw/);
  assert.ok(!(await resolve.loadWorld(g, (await g.get()).data(), day)).diplomacy.some(d => d.type === "backing"));
});

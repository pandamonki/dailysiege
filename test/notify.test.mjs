import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { wantsNotification, deliverBattleBatch, remindUnsealed, remindLobbyUnready } = require("../functions/lib/notify.js");
const { broadcastPush } = require("../functions/lib/admin.js");

const mkDoc = (id, data, ref) => ({ id, exists: data !== undefined, data: () => data, get: k => data && data[k], ref });

function makeGameDb({ games, users }) {
  const gameRef = id => ({
    id,
    update: async patch => Object.assign(games[id].cfg, patch),
    collection: name => {
      const map = name === "players" ? games[id].players : games[id].members;
      return {
        doc: docId => ({ get: async () => mkDoc(docId, map[docId]) }),
        get: async () => ({ docs: Object.entries(map).map(([docId, d]) => mkDoc(docId, d)) }),
      };
    },
  });
  const query = {
    where() { return query; },
    async get() {
      return { docs: Object.entries(games).map(([id, g]) => mkDoc(id, g.cfg, gameRef(id))) };
    },
  };
  return {
    collection: name => {
      if (name === "games") return { doc: id => gameRef(id), where: () => query };
      if (name === "users") {
        return {
          doc: id => ({ get: async () => mkDoc(id, users[id]) }),
          select: () => ({ get: async () => ({ docs: Object.entries(users).map(([id, d]) => mkDoc(id, d)) }) }),
        };
      }
      throw new Error("unexpected collection " + name);
    },
    runTransaction: async fn => {
      const id = Object.keys(games)[0];
      return fn({
        get: async () => mkDoc(id, games[id].cfg),
        update: (_, patch) => Object.assign(games[id].cfg, patch),
      });
    },
  };
}

test("wantsNotification defaults to true and respects muted, per-war categories, and global announcements", () => {
  assert.equal(wantsNotification(null, "w1", "battle"), true);
  assert.equal(wantsNotification({}, "w1", "lobby"), true);
  assert.equal(wantsNotification({ announcements: false }, null, "announcement"), false);
  assert.equal(wantsNotification({ announcements: true }, null, "announcement"), true);

  const prefs = {
    announcements: true,
    wars: {
      bots: { muted: true, battle: true, reminder: true },
      friends: { muted: false, lobby: true, reminder: false, battle: true, diplomacy: false },
    },
  };
  assert.equal(wantsNotification(prefs, "bots", "battle"), false);
  assert.equal(wantsNotification(prefs, "bots", "reminder"), false);
  assert.equal(wantsNotification(prefs, "friends", "lobby"), true);
  assert.equal(wantsNotification(prefs, "friends", "reminder"), false);
  assert.equal(wantsNotification(prefs, "friends", "battle"), true);
  assert.equal(wantsNotification(prefs, "friends", "diplomacy"), false);
  assert.equal(wantsNotification(prefs, "other", "battle"), true);
});

test("deliverBattleBatch groups multiple wars into one alert and skips muted wars", async () => {
  const games = {
    friends: {
      cfg: { name: "The Boys" },
      players: { alice: { nick: "Alice" }, bob: { nick: "Bob" } },
      members: { alice: { seat: "alice" }, bob: { seat: "bob" } },
    },
    friday: {
      cfg: { name: "Friday Siege" },
      players: { alice: { nick: "Alice" }, bob: { nick: "Bob" } },
      members: { alice: { seat: "alice" }, bob: { seat: "bob" } },
    },
    bots: {
      cfg: { name: "Bot Practice" },
      players: { alice: { nick: "Alice" } },
      members: { alice: { seat: "alice" } },
    },
  };
  const users = {
    // Alice gets friends + friday (grouped into 1), mutes bots
    alice: { fcmTokens: ["tok-alice"], notifyPrefs: { wars: { bots: { muted: true } } } },
    // Bob disables battle alerts for friday, so he gets 1 single-war alert for friends
    bob: { fcmTokens: ["tok-bob"], notifyPrefs: { wars: { friday: { battle: false } } } },
  };
  const db = makeGameDb({ games, users });
  const sent = [];
  const send = async (token, msg) => { sent.push({ token, msg }); };

  const mkBattle = (day, pids, offers = {}) => ({
    day,
    inputs: { plans: pids.map(pid => ({ pid, offers: offers[pid] || {} })) },
    results: pids.map(pid => ({ pid })),
  });
  const items = [
    { gameRef: db.collection("games").doc("friends"), gameId: "friends", warName: "The Boys", dayKey: "2027-01-02", doc: mkBattle(3, ["alice", "bob"], { bob: { alice: { day: "2027-01-02" } } }) },
    { gameRef: db.collection("games").doc("friday"), gameId: "friday", warName: "Friday Siege", dayKey: "2027-01-02", doc: mkBattle(2, ["alice", "bob"]) },
    { gameRef: db.collection("games").doc("bots"), gameId: "bots", warName: "Bot Practice", dayKey: "2027-01-02", doc: mkBattle(1, ["alice"]) },
  ];

  const count = await deliverBattleBatch(db, items, send);
  assert.equal(count, 2);

  const aliceMsg = sent.find(s => s.token === "tok-alice")?.msg;
  assert.ok(aliceMsg);
  assert.equal(aliceMsg.tag, "battle-multi");
  assert.equal(aliceMsg.title, "Daily Siege: 2 battle reports ready");
  assert.match(aliceMsg.body, /The Boys and Friday Siege/);
  assert.match(aliceMsg.body, /alliance invitation/);
  assert.doesNotMatch(aliceMsg.body, /Bot Practice/);

  const bobMsg = sent.find(s => s.token === "tok-bob")?.msg;
  assert.ok(bobMsg);
  assert.equal(bobMsg.tag, "battle");
  assert.equal(bobMsg.war, "friends");
  assert.equal(bobMsg.link, "/?war=friends");
  assert.equal(bobMsg.title, "Daily Siege: The Boys — day 3 battle ready");
});

test("remindUnsealed groups multi-war reminders and respects per-war reminder/muted toggles", async () => {
  const now = 1_700_000_000_000;
  const ts = ms => ({ toMillis: () => ms });
  const games = {
    w1: {
      cfg: { name: "The Boys", planDay: "2027-01-02", nextLockAt: ts(now + 45 * 60000) },
      players: { alice: { nick: "Alice" }, bob: { nick: "Bob" } },
      members: { alice: { seat: "alice" }, bob: { seat: "bob" } },
    },
    w2: {
      cfg: { name: "Weekend War", planDay: "2027-01-02", nextLockAt: ts(now + 58 * 60000) },
      players: { alice: { nick: "Alice" }, bob: { nick: "Bob" } },
      members: { alice: { seat: "alice" }, bob: { seat: "bob" } },
    },
    w3: {
      cfg: { name: "Bot Sandbox", planDay: "2027-01-02", nextLockAt: ts(now + 30 * 60000) },
      players: { alice: { nick: "Alice" }, bot1: { nick: "Bot", bot: true } },
      members: { alice: { seat: "alice" } },
    },
  };
  const users = {
    alice: { fcmTokens: ["tok-alice"], notifyPrefs: { wars: { w3: { muted: true } } } },
    bob: { fcmTokens: ["tok-bob"], notifyPrefs: { wars: { w1: { reminder: false }, w2: { reminder: false } } } },
  };
  const db = makeGameDb({ games, users });
  const sent = [];
  const send = async (token, msg) => { sent.push({ token, msg }); };

  await remindUnsealed(db, send, { now, Timestamp: { fromMillis: ms => ts(ms) } });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].token, "tok-alice");
  assert.equal(sent[0].msg.tag, "reminder-multi");
  assert.equal(sent[0].msg.title, "Daily Siege: orders lock soon (2 wars)");
  assert.match(sent[0].msg.body, /The Boys and Weekend War/);
  assert.match(sent[0].msg.body, /45 minutes/);
});

test("remindLobbyUnready and broadcastPush respect notifyPrefs", async () => {
  const games = {
    w1: {
      cfg: { host: "host", name: "Friends", war: 1, lobby: true },
      players: { host: { nick: "Host", readyWar: 1 }, p1: { nick: "P1", readyWar: 0 }, p2: { nick: "P2", readyWar: 0 } },
      members: { host: { seat: "host" }, p1: { seat: "p1" }, p2: { seat: "p2" } },
    },
  };
  const users = {
    host: { fcmTokens: ["tok-host"], notifyPrefs: { announcements: false } },
    p1: { fcmTokens: ["tok-p1"], notifyPrefs: { wars: { w1: { lobby: false } } } },
    p2: { fcmTokens: ["tok-p2"], notifyPrefs: { wars: { w1: { lobby: true } } } },
  };
  const db = makeGameDb({ games, users });

  const lobbySent = [];
  const res = await remindLobbyUnready(db, "w1", "host", async (token, msg) => { lobbySent.push({ token, msg }); }, { now: 1_700_000_000_000 });
  assert.equal(res.sent, 1);
  assert.deepEqual(lobbySent.map(s => s.token), ["tok-p2"]);

  const annSent = [];
  const ann = await broadcastPush(db, async (token, msg) => { annSent.push({ token, msg }); }, { title: "Update", body: "New patch" });
  assert.equal(ann.sent, 2);
  assert.deepEqual(annSent.map(s => s.token).sort(), ["tok-p1", "tok-p2"]);
});

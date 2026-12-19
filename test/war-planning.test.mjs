import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { loadSim, WORLD_FILES } from "../tools/load-sim.mjs";

const { clockFor } = createRequire(import.meta.url)("../functions/lib/clock.js");
const first = "2026-12-19", now = Date.parse(first + "T10:00:00Z");
const base = { war: 1, lobby: true, lockHour: 20, tz: "UTC", lobbyEnds: now };
function phone(config, at = now) {
  const g = loadSim({ extraFiles: WORLD_FILES });
  g.context.LIVE = { config, db: { serverBattles: true }, uid: "A", players: { A: { fromWeek: first } }, battles: {} };
  g.context.Date = class extends Date {
    constructor(...args) { super(...(args.length ? args : [at])); }
    static now() { return at; }
  };
  return g;
}

test("changing a scheduled lobby close drops its forecast until day one is pinned", () => {
  const schedule = { ...base, lobbyEnds: now + 2 * 864e5 };
  const before = { ...schedule, ...clockFor(schedule, null, { now }) };
  assert.equal(before.planDay, "2026-12-21");
  const earlier = { ...before, lobbyEnds: now + 864e5 };
  assert.equal(clockFor(earlier, before, { now, before }).planDay, "2026-12-20");
  const begin = { ...before, lobbyEnds: now };
  assert.equal(phone(begin).run("liveClock().planDay"), first);
  const clock = clockFor(begin, before, { now, before });
  assert.equal(clock.startDate, first);
  assert.equal(clock.planDay, first);
  assert.equal(clock.nextLockAt, Date.parse(first + "T20:00:00Z"));
  assert.equal(clockFor(begin, begin, { now, before: begin }).planDay, first, "a second settings event still drops the forecast");
  assert.equal(clockFor({ ...begin, startDate: first }, begin, { now, before: begin }).planDay, first, "the roster job can publish startDate first");
  const nextWar = { ...begin, ...clock, war: 2 };
  assert.equal(phone(nextWar).run("lobbyOpen(LIVE.config)"), true, "an old clock cannot start another war");
});

test("after the 7pm lock a change to 9pm cannot reopen a resolved day", () => {
  const at = Date.parse(first + "T19:30:00Z");
  const before = { ...base, startDate: first, lockHour: 19, planDay: "2026-12-20", clockWar: 1 };
  const changed = { ...before, lockHour: 21 };
  const server = clockFor(changed, before, { now: at, before });
  const clk = phone({ ...changed, ...server }, at).run("liveClock()");
  assert.equal(clk.planDay, before.planDay);
  assert.equal(clk.minsToLock, 1530);
  assert.equal(at + clk.minsToLock * 6e4, server.nextLockAt);
  const pending = phone({ ...before, planDay: first }, at);
  assert.equal(pending.run("liveClock().planDay"), before.planDay, "tomorrow's draft stays available during settlement");
});

test("a new war keeps the registered class and banner, including when the dates overlap", () => {
  const g = phone({ ...base, startDate: first, war: 2 });
  g.context.document = { addEventListener() {} };
  g.context.defaultPlace = () => ({});
  for (const file of ["roster", "session"]) g.run(readFileSync(new URL("../js/net/" + file + ".js", import.meta.url), "utf8"));
  for (const cls of ["mage", "shaman"]) {
    const banner = { c1: "#123456" };
    const old = { cls, banner, war: 1, day: first, week: first, gold: 5000, owned: [{ type: "ram" }], locked: true };
    g.context.LIVE.players.A.state = old;
    const plan = g.run('buildBattleInputs(LIVE, "' + first + '").plans[0]');
    assert.equal(plan.cls, cls);
    assert.equal(plan.noOrders, true);
    g.context.S = old;
    assert.equal(g.run("rollover()"), true);
    const state = g.get("S");
    assert.equal(state.war, 2);
    assert.equal(state.cls, cls);
    assert.deepEqual(state.banner, banner);
    assert.equal(state.owned.length, 0);
    assert.equal(state.gold, g.get("START_GOLD"));
    assert.equal(state.locked, false);
    assert.equal(g.run("rollover()"), false);
  }
});

function planningPhone() {
  const g = phone({ ...base, startDate: first, planDay: first });
  Object.assign(g.context, {
    document: { addEventListener() {} }, defaultPlace: () => ({ "1,1": "champ" }), pickReset() {},
    RIVALS: [], WAR_VIEW: null, replay: null, saving: false, saveAgain: false, toast() {}, diagLog() {},
    gameMode: "friends", clearTimeout, saveTimer: null, noteSealed() {}, render() {},
  });
  for (const file of ["net/roster", "net/session", "ui/sheets/council"]) g.run(readFileSync(new URL("../js/" + file + ".js", import.meta.url), "utf8"));
  g.run("S = freshLiveState(liveClock()); ensureDip(); ensureDaySnap(true)");
  const { LIVE } = g.context;
  LIVE.players.A.plans = {};
  LIVE.db.doc = () => ({ set({ state, plans }) {
    LIVE.players.A.state = state;
    Object.assign(LIVE.players.A.plans, plans);
  } });
  return g;
}

test("a refused seal keeps the prior saved plan and leaves the draft editable", async () => {
  const g = planningPhone();
  const prior = { sealed: true, targets: ["B"] }, messages = [];
  const priorStart = { ...g.run("planSnapshot(S)"), _tag: first, gold: 180, items: ["boots"] };
  Object.assign(g.context.S, { sealedSnap: prior, sealedStart: priorStart, gold: 70 });
  Object.assign(g.context, {
    mySnapshot: () => ({ targets: ["C"], sealedPlan: prior }),
    console: { warn() {} }, toast: msg => messages.push(msg),
  });
  let attempted;
  g.context.LIVE.db.doc = () => ({
    async set(doc, day) {
      attempted = { doc, day };
      throw Object.assign(new Error("closed"), { code: "permission_denied" });
    },
  });
  const pending = g.run("sealLiveOrders()");
  assert.equal(g.run("sealPending()"), true);
  assert.equal(g.context.S.locked, false);
  await pending;
  assert.equal(attempted.day, first);
  assert.equal(attempted.doc.plans[first].targets[0], "C");
  assert.equal(attempted.doc.plans[first].sealedPlan, undefined);
  assert.equal(attempted.doc.plans[first].sealedStart, undefined);
  assert.equal(attempted.doc.state.sealedStart.gold, 70);
  assert.equal(attempted.doc.state.sealedStart.sealedStart, undefined);
  assert.equal(g.run("sealPending()"), false);
  assert.equal(g.context.S.locked, false);
  assert.equal(g.context.S.sealedSnap, prior);
  assert.equal(g.context.S.sealedStart, priorStart);
  assert.match(messages[0], /Couldn't seal/);
});

test("a delayed seal cannot confirm a later edit, or a different day's draft", async () => {
  const g = planningPhone();
  let accept, sent;
  const saved = new Promise(resolve => { accept = resolve; });
  const s = Object.assign(g.context.S, { targets: ["B"], items: ["boots"] });
  g.context.mySnapshot = () => ({ targets: s.targets });
  g.context.LIVE.db.doc = () => ({ set(doc) { sent = doc; return saved; } });
  const pending = g.run("sealLiveOrders()");
  s.targets[0] = "C";
  s.items.push("jerkin");
  accept();
  await pending;
  assert.equal(sent.plans[first].targets[0], "B");
  assert.equal(s.sealedSnap.targets[0], "B");
  assert.deepEqual([...s.sealedStart.items], ["boots"]);
  assert.equal(s.targets[0], "C");
  assert.equal(s.locked, false);
  const second = g.run("sealLiveOrders()");
  s.day = "2026-12-20";
  s.sealedSnap = null;
  s.sealedStart = null;
  await second;
  assert.equal(s.sealedSnap, null);
  assert.equal(s.sealedStart, null);
  assert.equal(s.locked, false);
});

test("the latest accepted seal survives a reopened draft, reload, and a later missed seal", async () => {
  const g = planningPhone(), { LIVE } = g.context;
  await g.run("sealLiveOrders()");
  g.run(`S.locked = false; S.gold = 45; S.castle = 2; S.tree.base = 1; S.gear.weapon = 1; S.items.push("boots");
    S.owned.push({ type: "footman", id: "a" }); S.place["2,1"] = "a";`);
  await g.run("sealLiveOrders()");
  const saved = LIVE.players.A.state;
  assert.equal(saved.sealedStart._tag, first);
  assert.equal(saved.sealedStart.gold, 45);
  assert.equal(saved.sealedStart.sealedStart, undefined);
  // Reopen, clear today's purchases, then reload that draft without replacing the seal.
  await g.run("S.locked = false; restorePlan(S.daySnap); writeMine(true)");
  assert.equal(LIVE.players.A.state.owned.length, 0);
  assert.equal(LIVE.players.A.plans[first].sealedPlan.sealed, true);
  assert.equal(LIVE.players.A.plans[first].sealedStart, undefined);
  g.context.S = null;
  LIVE.config.planDay = "2026-12-20";
  assert.equal(g.run("rollover()"), true);
  const s = g.get("S");
  assert.equal(s.gold, 45 + g.get("baseIncome(1) + CASTLE_INCOME[1]"));
  assert.equal(s.tree.base, 1);
  assert.equal(s.gear.weapon, 1);
  assert.deepEqual([...s.items], ["boots"]);
  assert.equal(s.owned[0].id, s.place["2,1"]);
  assert.equal(s.castle, 2);
  assert.ok(!s.sealedStart && !s.sealedSnap);
  g.run("ensureDaySnap(true)");
  const balance = s.gold;
  s.items.length = 0;
  s.gold += 100;
  s.tree.b1[0] = 1;
  await g.run("writeMine(true)");
  LIVE.config.planDay = "2026-12-21";
  assert.equal(g.run("rollover()"), true);
  assert.deepEqual([...s.items], ["boots"]);
  assert.equal(s.tree.base, 1);
  assert.equal(s.tree.b1[0], 0);
  assert.equal(s.gold, balance + g.get("baseIncome(2) + CASTLE_INCOME[1]"));
});

test("a player who never sealed keeps their latest draft when the day changes", () => {
  const g = planningPhone(), { S, LIVE } = g.context;
  S.items.push("boots");
  S.gold = 200;
  LIVE.players.A.plans[first] = { sealed: false, items: ["boots"] };
  LIVE.config.planDay = "2026-12-20";
  assert.equal(g.run("rollover()"), true);
  assert.deepEqual([...S.items], ["boots"]);
  assert.equal(S.gold, 200 + g.get("baseIncome(1)"));
});

test("late battle rewards survive the next seal and settle exactly once", async () => {
  const g = planningPhone(), { S, LIVE } = g.context;
  LIVE.config.planDay = "2026-12-20";
  g.run("rollover(); ensureDaySnap(true)");
  assert.equal(S.paid[first], 1);
  const gold = S.gold;
  await g.run("sealLiveOrders()");
  S.locked = false;
  S.gold -= 50;
  LIVE.battles[first] = { week: first, day: 1, gold: { A: 70 }, rapiers: [{ from: "B", to: "A" }], santaKill: { pid: "A", item: "boots" } };
  g.run("payDays(liveClock())");
  assert.equal(S.paid[first], 2);
  assert.equal(S.daySnap.gold, gold + 70);
  assert.deepEqual([...S.daySnap.items], ["rapier", "boots"]);
  LIVE.config.planDay = "2026-12-21";
  g.run("rollover()");
  assert.deepEqual([...S.items], ["rapier", "boots"]);
  assert.equal(S.gold, gold + 70 + g.get("baseIncome(2)"));
  assert.equal(g.run("payDays(liveClock())"), false);
});

test("repeated phone redraws move a local edit, the reset position and the last seal once", () => {
  const g = loadSim({ extraFiles: ["js/core/state.js"] });
  g.run(`
    S = { placeCastle: [8,15], placeN: 17, place: {"8,13":"champ","8,12":"A"},
      daySnap: {placeCastle: [8,15], placeN: 17, place: {"8,13":"champ"}},
      sealedStart: {placeCastle: [8,15], placeN: 17, place: {"8,14":"champ"}},
      sealedSnap: {castle: [8,15], mapN: 17, pieces: [{kind:"champ",r:8,c:14}]}
    };
    const expanded = seatLayout(6, true);
    CASTLE = expanded.castles[3]; N = expanded.N;
    zoneSet = zoneFor(CASTLE, N, expanded.castles, true);
    sanitizePlace();
    sanitizePlace();
  `);
  const s = JSON.parse(JSON.stringify(g.get("S")));
  assert.deepEqual(s.place, { "3,9": "champ", "4,9": "A" });
  assert.deepEqual(s.daySnap.place, { "3,9": "champ" });
  assert.deepEqual(s.sealedStart.place, { "2,9": "champ" });
  assert.deepEqual(s.sealedStart.placeCastle, [1, 9]);
  assert.deepEqual(s.sealedSnap.pieces, [{ kind: "champ", r: 2, c: 9 }]);
  assert.deepEqual(s.sealedSnap.castle, [1, 9]);
});

test("every 2–12 player expansion preserves jobs and legal placements for the hero, soldiers and wall", () => {
  const g = loadSim({ strict: true });
  const layout = g.get("seatLayout"), field = g.get("zoneFor"), spots = g.get("zoneSpots"), job = g.get("zoneOfTile");
  const move = g.get("remapPiecesToCastle"), moveMap = g.get("remapPlaceMap");
  let checked = 0;
  for (let n = 2; n < 12; ++n) for (let m = n + 1; m <= 12; ++m) for (let i = 0; i < n; ++i) {
    const a = layout(n, true), b = layout(m, true), from = a.castles[i], to = b.castles[i];
    const oldZone = field(from, a.N, a.castles, true), zone = field(to, b.N, b.castles, true);
    const { champ, units } = spots(from, a.N, oldZone, ["guard", "front", "front"]);
    const pieces = [champ, ...units].map(([r, c], k) => ({ r, c, kind: ["champ", "unit", "unit", "wall"][k], id: ["champ", "A", "B", "W"][k] }));
    pieces[3].dir = "h";
    const map = arr => Object.fromEntries(arr.map(p => [[p.r, p.c].join(","), p.id]));
    const args = [from, a.N, to, b.N, zone];
    const moved = move(pieces, ...args);
    const placed = moveMap(map(pieces.slice().reverse()), [{ id: "W", dir: "h" }], ...args);
    assert.equal(moved.length, pieces.length);
    assert.equal(Object.keys(placed).length, pieces.length);
    assert.deepEqual({ ...placed }, map(moved));
    moved.forEach((p, index) => {
      const old = pieces[index];
      assert.ok(zone.has([p.r, p.c].join(",")));
      assert.equal(job(...to, p.r, p.c), job(...from, old.r, old.c), [n, m, i, p.id].join("/"));
    });
    checked++;
  }
  assert.equal(checked, 275);
});

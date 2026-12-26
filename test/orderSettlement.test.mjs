import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadSim, ROOT, WORLD_FILES } from "../tools/load-sim.mjs";

const sim = loadSim({ extraFiles: WORLD_FILES });
const plain = value => JSON.parse(JSON.stringify(value));
const D1 = "2026-12-21", D2 = "2026-12-22", D3 = "2026-12-23";
const ids = ["a", "b", "c", "d"];
const build = sim.get("buildBattleInputs"), fight = sim.get("fightDay");
const mine = (b, id = "a") => b.plans.find(p => p.pid === id);
const pack = ["boots", "jerkin", "herbs", "buckler", "net", "salve"];
const withRapier = ["boots", "rapier", "herbs", "buckler", "net", "salve"];
function world() {
  const players = {};
  ids.forEach((id, i) => {
    players[id] = { fromWeek: D1, joinedAt: i + 1, state: { week: D1, cls: "warrior" },
      plans: { [D1]: { sealed: true, cls: "warrior", pieces: [], targets: ["d"], items: [] } } };
  });
  return { config: { tz: "UTC", lockHour: 20, startDate: D1 }, players, battles: {} };
}

test("a reopened seal stands for the day, but two missed days never replay wagers or powers", () => {
  const w = world(), orders = w.players.a.plans;
  const sealedPlan = { ...orders[D1], blessing: "bastion", ultArm: true, bets: { winner: { pid: "b", gold: 100, day: D1 } } };
  orders[D1] = { sealed: false, sealedPlan, targets: ["c"] };
  w.battles[D1] = fight(w, D1, 1);
  const first = mine(w.battles[D1].inputs);
  assert.equal(first.blessing, "bastion");
  assert.equal(first.ultArm, true);
  assert.equal(w.battles[D1].wagers[0].stake, 100);
  for (const day of [D2, D3]) {
    const result = w.battles[day] = fight(w, day, 2);
    const plan = mine(result.inputs);
    assert.deepEqual(plain(plan.targets), ["d"]);
    assert.equal(plan.blessing, null);
    assert.equal(plan.ultArm, true);
    assert.deepEqual(plain(plan.bets), {});
    assert.equal(result.wagers, undefined);
  }
  assert.equal(sealedPlan.ultArm, true);
  assert.equal(sealedPlan.blessing, "bastion");
});

test("a fresh seal cannot reuse a ritual, while ultimates stay active every day on cooldown", () => {
  const w = world(), orders = w.players.a.plans;
  w.battles[D1] = { week: D1, ults: { a: 1 }, inputs: { plans: [{ pid: "a", blessing: "bastion" }] } };
  orders[D2] = orders[D3] = { ...orders[D1], ultArm: true, blessing: "bastion" };
  assert.equal(mine(build(w, D2)).ultArm, true);
  assert.equal(mine(build(w, D2)).blessing, null);
  w.battles[D2] = { week: D1 };
  assert.equal(mine(build(w, D3)).ultArm, true);
  assert.equal(mine(build(w, D3)).blessing, null);
});

test("wager settlement only charges dated bets for this battle in both modes", () => {
  const settle = sim.get("settleBets");
  for (const [old, today] of [[D1, D2], [1, 2]]) {
    const winner = { pid: "b", gold: 100 };
    const run = day => settle({ results: [{ pid: "a", place: 1 }] }, { a: { winner: { ...winner, day } } }, {}, ids, today);
    assert.deepEqual(plain(run(old).wagers), []);
    assert.deepEqual(plain(run().wagers), []);
    assert.equal(run(today).delta.a, -100);
  }
});

test("both Rapier transfers affect standing orders, never a fresh inventory or a later carry of it", () => {
  const w = world(), p = w.players;
  p.a.plans[D1].items = p.c.plans[D1].items = ["rapier"];
  p.b.plans[D1].items = pack;
  const rapiers = [{ from: "a", to: "b" }, { from: "c", to: "d" }];
  w.battles[D1] = { week: D1, rapiers };
  const standing = build(w, D2);
  assert.deepEqual(plain(mine(standing).items), []);
  assert.deepEqual(plain(mine(standing, "b").items), withRapier);
  assert.equal(mine(standing, "b").rapierPack, "jerkin");
  assert.deepEqual(plain(mine(standing, "c").items), []);
  assert.deepEqual(plain(mine(standing, "d").items), ["rapier"]);
  p.a.plans[D2] = { ...p.a.plans[D1], items: ["boots", "rapier"] }; // bought a replacement
  p.b.plans[D2] = { sealed: false, sealedPlan: { ...p.b.plans[D1], items: pack } }; // sold it before sealing
  for (const day of [D2, D3]) {
    const battle = build(w, day);
    assert.deepEqual(plain(mine(battle).items), ["boots", "rapier"]);
    assert.deepEqual(plain(mine(battle, "b").items), pack);
  }
  const state = { items: pack, gold: 0 }, pay = sim.get("payBattleItems");
  pay(state, "b", { rapiers });
  assert.deepEqual(plain(state.items), withRapier);
  assert.equal(state.rapierPack, "jerkin");
  assert.equal(state.gold, 0);
  const swapped = { items: ["rapier", "boots"], gold: 0 };
  pay(swapped, "a", { rapiers: [{ from: "a", to: "b" }, { from: "c", to: "a" }] });
  assert.deepEqual(plain(swapped.items), ["rapier", "boots"]);
  assert.equal(swapped.gold, 0);
});

test("a full inventory keeps its cheapest item through a Rapier trade and restores it before Santa pays out", () => {
  const pay = sim.get("payBattleItems"), state = { items: pack, gold: 0 };
  pay(state, "b", { rapiers: [{ from: "a", to: "b" }] });
  pay(state, "b", { rapiers: [{ from: "b", to: "d" }, { from: "c", to: "b" }] });
  assert.deepEqual(plain(state), { items: withRapier, rapierPack: "jerkin", gold: 0 });
  const loss = { rapiers: [{ from: "b", to: "neutral" }], santaKill: { pid: "b", item: "thornmail" } };
  pay(state, "b", loss);
  assert.deepEqual(plain(state), { items: pack, gold: sim.get("itemCost")("thornmail") });
  const tie = { items: ["boots", "whetstone", "jerkin", "salve", "net", "herbs"], gold: 0 };
  pay(tie, "b", { rapiers: [{ from: "center", to: "b" }] });
  assert.equal(tie.rapierPack, "whetstone", "equal prices use the first equipped slot");
  assert.deepEqual(plain(tie.items), ["boots", "rapier", "jerkin", "salve", "net", "herbs"]);
});

test("missed days and new seals restore the stored item on a Rapier loss in battles and rehearsals", () => {
  const w = world(), a = w.players.a.plans, opts = { uid: "d", test: { mine: w.players.d.plans[D1] } };
  a[D1].items = pack;
  w.battles[D1] = { week: D1, gain: { a: 2 }, rapiers: [{ from: "center", to: "a" }] };
  w.battles[D2] = { week: D1, gain: { a: 2 }, rapiers: [{ from: "a", to: "b" }] };
  for (const fresh of [false, true]) {
    if (fresh) a[D2] = { ...a[D1], items: withRapier, rapierPack: "jerkin" };
    for (const mode of [{}, opts]) {
      const end = mine(build(w, D3, mode));
      assert.deepEqual(plain(end.items), pack);
      assert.equal(end.rapierPack, undefined);
    }
  }
  assert.equal(a[D2].rapierPack, "jerkin", "the sealed order stays unchanged");
});

test("missed days and rehearsals carry gifts once, leaving new seals and shared builds alone", () => {
  const w = world(), a = w.players.a.plans, opts = { uid: "d", test: { mine: w.players.d.plans[D1] } };
  a[D1].items = ["rapier", ...pack.slice(1)];
  w.battles[D1] = { week: D1, gain: { a: 2 }, rapiers: [{ from: "a", to: "b" }], santaKill: { pid: "a", item: "thornmail" } };
  const end = [...pack.slice(1), "thornmail"];
  assert.deepEqual(plain(mine(build(w, D2, opts)).items), end);
  assert.deepEqual(plain(mine(build(w, D2)).items), end);
  w.battles[D2] = { week: D1, gain: { a: 2 }, santaKill: { pid: "a", item: "boots" } };
  assert.deepEqual(plain(mine(build(w, D3)).items), end);
  assert.equal(a[D1].items[0], "rapier");
  a[D2] = { ...a[D1], items: ["herbs"] };
  assert.deepEqual(plain(mine(build(w, D2)).items), ["herbs"]);
  assert.deepEqual(plain(mine(build(w, D3)).items), ["herbs", "boots"]);
  opts.test.sharedPlans = { a: a[D2] };
  assert.deepEqual(plain(mine(build(w, D2, opts)).items), ["herbs"]);
  a[D2].inventoryPending = [D1];
  assert.deepEqual(plain(mine(build(w, D2)).items), ["herbs", "thornmail"]);
});

test("public builds settle Rapier transfers before gifts and retain the original replay inputs", () => {
  const builds = sim.get("endOfDayBuilds");
  const battle = {
    inputs: { plans: [
      { pid: "a", level: 12, items: ["rapier", ...pack.slice(1)] },
      { pid: "b", level: 10, items: pack.slice() },
    ] },
    gain: { a: 2, b: 3 }, rapiers: [{ from: "a", to: "b" }], santaKill: { pid: "a", item: "thornmail" },
  };
  const original = plain(battle);
  const expected = [
    { pid: "a", level: 14, items: [...pack.slice(1), "thornmail"] },
    { pid: "b", level: 13, items: withRapier, rapierPack: "jerkin" },
  ];
  assert.deepEqual(plain(builds(battle)), expected);
  assert.deepEqual(plain(builds(battle)), expected);
  assert.deepEqual(battle, original);
  battle.santaKill.pid = "b"; // No room after the pickup. The gift pays gold instead.
  assert.deepEqual(plain(builds(battle)[1]), expected[1]);
  const state = { items: pack, gold: 0 };
  sim.get("payBattleItems")(state, "b", battle);
  assert.equal(state.gold, sim.get("itemCost")("thornmail"));
  battle.santaKill = { pid: "a", item: "jerkin" };
  assert.deepEqual(plain(builds(battle)[0].items), pack.slice(1));
});

// Exercise the actual practice actions and snapshots. No browser rendering is required.
function practice() {
  const game = loadSim({ extraFiles: [...WORLD_FILES, "js/core/practice.js", "js/core/state.js", "js/sim/plans.js",
    "js/ui/sheets/council.js", "js/ui/sheets/today.js", "js/ui/sheets/camp.js", "js/ui/sheets/spin.js"] });
  game.run('const document = { addEventListener() {} }, window = {}, gameMode = "practice"');
  game.run(readFileSync(ROOT + "/js/net/roster.js", "utf8"));
  game.run(`const toast = () => {};
    let WALL_BUILD, psel, LASTP;
    const BOUNTY_CACHE = {}, ctNow = () => S.castle, practiceReport = b => b || null;
    DAY = 5; setupPractice();
    S = newPlayerState(); S.ob = 0; S.spinSeed = 312; S.gold = 1400; ensureDip();`);
  game.run(readFileSync(ROOT + "/js/ui/actions.js", "utf8"));
  return game;
}

test("a seal made during late settlement receives the missing Rapier without changing the saved orders", () => {
  const game = practice(), w = world();
  game.run(`S.day = "${D2}"; S.paid = { "${D1}": 1 }; S.locked = true;`);
  const early = plain(game.run("mySnapshot()"));
  assert.deepEqual(early.inventoryPending, [D1]);
  w.players.a.plans[D2] = early;
  w.battles[D1] = { week: D1, rapiers: [{ from: "b", to: "a" }] };
  assert.deepEqual(plain(mine(build(w, D2)).items), ["rapier"]);
  assert.deepEqual(early.items, []);
  game.run(`S.paid["${D1}"] = 2;`);
  const later = plain(game.run("mySnapshot()"));
  assert.equal(later.inventoryPending, undefined);
  w.players.a.plans[D2] = later;
  assert.deepEqual(plain(mine(build(w, D2)).items), []);
});

test("practice and sealed inventories retain the stored item across reload, reset and a later Rapier loss", () => {
  const game = practice();
  game.context.startItems = pack;
  game.run(`S.items = startItems.slice();
    payBattleItems(S, "you", { rapiers: [{ from: "p1", to: "you" }] });
    ensureDaySnap(true);
    S = JSON.parse(JSON.stringify(S));`);
  for (const build of game.run("[mySnapshot(), buildPlans()[0]]")) {
    assert.deepEqual(plain(build.items), withRapier);
    assert.equal(build.rapierPack, "jerkin");
  }
  game.run(`payBattleItems(S, "you", { rapiers: [{ from: "you", to: "p1" }] });`);
  assert.deepEqual(plain(game.get("S.items")), pack);
  assert.equal(game.get("S.rapierPack"), undefined);
  game.run("A.resetplan()");
  assert.deepEqual(plain(game.get("S.items")), withRapier);
  assert.equal(game.get("S.rapierPack"), "jerkin");
  game.run(`S.pHist = { day1: { rapiers: [{ from: "you", to: "p1" }] }, day2: { rapiers: [{ from: "p1", to: "p2" }] } };
    const bot = { items: startItems.slice() }; applyPracticeBotHistory(bot, "p1");`);
  assert.deepEqual(plain(game.get("bot")), { items: pack });
});

test("selling a Rapier re-equips its item and a permanent gift can replace it in the opening backpack", () => {
  const game = practice();
  game.context.startItems = pack;
  game.run(`S.items = startItems.slice();
    payBattleItems(S, "you", { rapiers: [{ from: "p1", to: "you" }] });
    ensureDaySnap(true); spinCheck();
    const gift = S.spin.offer[0]; sheet = {type: "spin"};
    A.spinpick(gift); A.spinrep("rapier");`);
  assert.deepEqual(plain(game.get("S.items")), withRapier, "a gift cannot replace an occupied Rapier slot");
  game.run('A.isell("rapier")');
  assert.deepEqual(plain(game.get("S.items")), pack);
  assert.equal(game.get("S.rapierPack"), undefined);
  game.run('A.spinrep("jerkin"); A.resetplan()');
  assert.deepEqual(plain(game.get("S.items")), withRapier);
  assert.equal(game.get("S.rapierPack"), game.get("gift"));
  assert.equal(game.get("S.gold"), game.get('1400 + itemRefund("jerkin")'));
});

test("reset after a reload undoes only today's draft, leaving earlier skills, items and live changes intact", () => {
  const game = practice();
  game.run(`sanitizePlace(); S.tree.base = 1; S.items = ["boots"]; ensureDaySnap(true);
    S.savedAt = 500; S.banner.tv = "Hold the line"; S.xp = 30; S.lvl = 3;
    S.liveDip = [{ id: "accepted" }]; S.pairs = ["p1|you"]; S.mercHist = { 4: ["company"] };`);
  assert.equal(game.get("hasPlanChanges()"), false);
  game.run(`A.ibuy("jerkin"); S.tree.b1[0]++; S.place = {};
    S = JSON.parse(JSON.stringify(S)); A.resetplanask();`);
  assert.equal(game.get("sheet.type"), "resetplan");
  game.run("A.resetplan(); A.resetplan()");
  assert.deepEqual(plain(game.get("S.items")), ["boots"]);
  assert.equal(game.get("S.gold"), 1400);
  assert.equal(game.get("S.tree.base"), 1);
  assert.equal(game.get("S.tree.b1[0]"), 0);
  assert.equal(game.get('Object.values(S.place).includes("champ")'), true);
  assert.deepEqual(plain(game.get("[S.savedAt, S.banner.tv, S.xp, S.lvl, S.liveDip[0].id, S.pairs[0], S.mercHist[4][0]]")),
    [500, "Hold the line", 30, 3, "accepted", "p1|you", "company"]);
  assert.equal(game.get("hasPlanChanges()"), false);
});

test("a stale confirmation or incomplete snapshot cannot roll back another plan", () => {
  const game = practice();
  game.run(`ensureDaySnap(true); A.ibuy("boots"); A.resetplanask(); ensureDaySnap(true);
    A.ibuy("jerkin"); A.resetplan();`);
  assert.deepEqual(plain(game.get("S.items")), ["boots", "jerkin"]);
  game.run("delete S.daySnap.tree; A.resetplan()");
  assert.deepEqual(plain(game.get("S.items")), ["boots", "jerkin"]);
});

test("changing practice heroes cannot restore the old hero's skills on reset", () => {
  const game = practice();
  game.run(`S.tree.base = 1; ensureDaySnap(true); A.cls("rogue"); A.ibuy("boots"); A.resetplan()`);
  assert.equal(game.get("S.cls"), "rogue");
  assert.equal(game.get("treeSpentAll(S.tree)"), 0);
  assert.deepEqual(plain(game.get("S.items")), []);
});

test("a gift replacement refunds a new purchase once and an older item at half price through reload and reset", () => {
  for (const boughtToday of [true, false]) {
    const game = practice();
    game.run('S.gold = 3200; S.items = ["boots", "jerkin", "herbs", "buckler", "net"]');
    if (!boughtToday) game.run('S.items.push("rapier")');
    game.run("ensureDaySnap(true); spinCheck()");
    if (boughtToday) game.run('A.ibuy("rapier")');
    const price = game.get('itemCost("rapier")');
    assert.equal(game.get('itemRefund("rapier")'), boughtToday ? price : Math.floor(price / 2));
    game.run("S.sealedStart = { ...planSnapshot(S), _tag: planDayTag() }");
    game.run('sheet = {type: "spin"}; const gift = S.spin.offer[0]; A.spinpick(gift); A.spinrep("rapier")');
    const expected = 3200 + (boughtToday ? 0 : Math.floor(price / 2));
    for (let i = 0; i < 3; i++) {
      assert.equal(game.get("S.gold"), expected);
      assert.equal(game.get("S.sealedStart.gold"), expected);
      assert.deepEqual(plain(game.get("S.sealedStart.items")), plain(game.get("S.items")));
      assert.equal(game.get('S.items.length === 6 && S.items.includes(gift) && !S.items.includes("rapier")'), true);
      game.run("S = JSON.parse(JSON.stringify(S)); A.resetplan()");
    }
  }
});

test("practice scouts see the completed battle even when bots rebuild for the next day", () => {
  const game = practice();
  game.run(`S.pHist = { day4: {
    inputs: { plans: [{ pid: "p1", cls: "mage", level: 9, items: ["boots"] }] },
    results: [], gain: { p1: 3 }, rapiers: [{ from: "you", to: "p1" }]
  } };
  setupPractice();
  const rival = RIVALS.find(r => r.id === "p1");
  rival._plan.items = ["jerkin"];`);
  assert.deepEqual(plain(game.get("rival.seen.items")), ["boots", "rapier"]);
  assert.equal(game.get("rival.seen.level"), 12);
  assert.deepEqual(plain(game.get("S.pHist.day4.inputs.plans[0].items")), ["boots"]);
});

test("practice rollover clears bets, pays the dowry, carries the Rapier and honours a group departure", () => {
  const game = practice();
  game.run(`S.pairs = ["p1|you","p2|you","p1|p2"];
    A.pleave(); A.pleaveyes();
    S.bets = { winner: { pid: "p1", gold: 100, day: DAY - 1 } };
    const plans = buildPlans();
    LASTP = { plans, pairsEnd: S.pairs, transfers: [{ from: "you", to: "p1", gold: 100 }], rapiers: [{ from: "p2", to: "you" }] };`);
  assert.deepEqual(plain(game.get("plans[0].bets")), {});
  assert.deepEqual(plain(game.get("plans[0].pacts")), []);
  assert.ok(game.get('!allyShielded("p1") && !allyShielded("p2")'));
  game.run("A.nextday()");
  assert.deepEqual(plain(game.get("S.pairs")), ["p1|p2"]);
  assert.deepEqual(plain(game.get("S.bets")), {});
  assert.deepEqual(plain(game.get("S.items")), ["rapier"]);
  assert.equal(game.get("S.gold"), game.get("1300 + baseIncome(5)"));
  assert.equal(game.get("S.gain"), game.get("baseIncome(5) - 100"));
  assert.equal(game.get("LASTP"), null);
});

test("live rollover reconciles items with the fought battle so a stale snapshot cannot resurrect a Rapier or sold item", () => {
  const game = loadSim({ extraFiles: [...WORLD_FILES, "js/core/state.js"] });
  game.run('const document = { addEventListener() {} }, window = { addEventListener() {} };');
  game.run(readFileSync(ROOT + "/js/net/roster.js", "utf8"));
  game.run(readFileSync(ROOT + "/js/net/session.js", "utf8"));
  game.run(`
    gameMode = "friends"; LIVE_S = null; DAY = 6; const PAGE_T0 = 0;
    const pickReset = () => {};
    LIVE = {
      uid: "a",
      config: { war: 1, tz: "UTC", lockHour: 20, startDate: "${D1}", planDay: "${D3}", clockWar: 1 },
      players: {
        a: { fromWeek: "${D1}", joinedAt: 1, state: { cls: "warrior" }, plans: {} },
        b: { fromWeek: "${D1}", joinedAt: 2, state: { cls: "mage" }, plans: {} },
      },
      battles: {
        "${D2}": {
          week: "${D1}", day: 2, at: 100,
          inputs: { plans: [{ pid: "a", items: ["vanguard", "daedalus", "evasion"], castleTier: 1 }, { pid: "b", items: [], castleTier: 1 }] },
          results: [{ pid: "a", place: 1, points: 10 }, { pid: "b", place: 2, points: 5 }],
          rapiers: [], gold: { a: 100, b: 50 }, gain: { a: 2, b: 1 }, xp: { a: 0, b: 0 },
        },
      },
      diplomacy: [],
      db: { serverBattles: true },
    };
    const ck = { week: "${D1}", planDay: "${D3}", dayNo: 3, minsToLock: 60 };
    liveClock = () => ck;
    S = freshLiveState({ week: "${D1}", planDay: "${D2}", dayNo: 2 });
    S.day = "${D2}";
    S.paid = { "${D1}": 2 };
    S.items = ["vanguard", "daedalus", "evasion"];
    // Stale sealedStart still holds a removed Rapier and a sold item.
    S.sealedStart = { ...planSnapshot(S), _tag: "${D2}", items: ["vanguard", "daedalus", "evasion", "rapier", "boots"] };
    rollover();
  `);
  assert.deepEqual(plain(game.get("S.items")), ["vanguard", "daedalus", "evasion"]);
  assert.equal(game.get("S.rapierPack"), undefined);
});

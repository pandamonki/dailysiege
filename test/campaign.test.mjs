import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

function loadInfoHelpers({ live = true, hall = [], pracBoard = {}, rivals = [], day = 2 } = {}) {
  const src = fs.readFileSync(new URL("../js/ui/sheets/info.js", import.meta.url), "utf8");
  const ctx = vm.createContext({
    LIVE: { uid: "p1", config: { hall }, battles: {}, players: {}, names: {} },
    practiceBoard: () => pracBoard,
    RIVALS: rivals,
    DAY: day,
    MY_COLOR: "#d4402f",
    S: { banner: {}, cls: "warrior" },
    gameMode: live ? "live" : "practice",
    isLive: () => live,
    seeArmies: () => true,
    heroMaxLvl: () => 25,
    heroV3Now: () => true,
    lvlV2Now: () => true,
    pracLvl: d => d * 3,
    level: () => day * 3,
    bountyGold: () => 50,
    ATK_TYPES: {},
    ARMOUR_TYPES: {},
    TYPE_TABLE: {},
    CLASSES: {},
    UNITS: {},
    ITEMS: {},
    TRAPS: {},
    GEAR: {},
    GEAR_SLOTS: [],
    DEFENCES: {},
    CASTLE_TIERS: [],
    WALL_COST: 35,
    HERO_GUARD: 0.9,
    TREACHERY_PTS: 2,
    TREE_BKEY: [],
    TREE_MAX: [],
    BASE_NODE: {},
    BASE_MAX: 3,
    TREES: {},
  });
  vm.runInContext(fs.readFileSync(new URL("../js/net/world.js", import.meta.url), "utf8"), ctx);
  vm.runInContext(src, ctx);
  return ctx;
}

test("campaignStandings awards 3/2/1 points across wars and picks KING with tiebreaks", () => {
  const hall = [
    { war: 1, at: 1000, top: [{ pid: "a", name: "Alice", pts: 50 }, { pid: "b", name: "Bob", pts: 45 }, { pid: "c", name: "Cara", pts: 40 }] },
    { war: 2, at: 2000, top: [{ pid: "b", name: "Bob", pts: 52 }, { pid: "c", name: "Cara", pts: 44 }, { pid: "a", name: "Alice", pts: 38 }] },
  ];
  const ctx = loadInfoHelpers({ hall });
  const rows = ctx.campaignStandings();
  assert.deepEqual(Array.from(rows, r => [r.pid, r.pts, r.w1, r.w2, r.w3]), [
    ["b", 5, 1, 1, 0],
    ["a", 4, 1, 0, 1],
    ["c", 3, 0, 1, 1],
  ]);
  assert.equal(ctx.campaignKing(), "b");

  // Tiebreak: same points -> most 1st-place wins wins; same 1sts -> most recent war win wins
  const tiedHall = [
    { war: 1, at: 1000, top: [{ pid: "a", name: "Alice", pts: 50 }, { pid: "b", name: "Bob", pts: 40 }] },
    { war: 2, at: 2000, top: [{ pid: "b", name: "Bob", pts: 50 }, { pid: "a", name: "Alice", pts: 40 }] },
  ];
  assert.equal(ctx.campaignKing(tiedHall), "b"); // both 5 pts, 1 win, 1 second; Bob won more recently (war 2)
  assert.equal(ctx.campaignKing([]), null);
});

test("bronsonStandings awards 1 point per war finished with Bronson and breaks ties by most recent war", () => {
  const hall = [
    { war: 1, at: 1000, top: [{ pid: "a", name: "Alice", pts: 50 }], bronson: { pid: "d", name: "Dan", pts: 5 } },
    { war: 2, at: 2000, top: [{ pid: "b", name: "Bob", pts: 52 }], bronson: { pid: "c", name: "Cara", pts: 8 } },
    { war: 3, at: 3000, top: [{ pid: "a", name: "Alice", pts: 48 }], bronson: { pid: "d", name: "Dan II", pts: 4 } },
    { war: 4, at: 4000, top: [{ pid: "b", name: "Bob", pts: 40 }] }, // legacy entry without bronson
  ];
  const ctx = loadInfoHelpers({ hall });
  const rows = ctx.bronsonStandings();
  assert.deepEqual(Array.from(rows, r => [r.pid, r.name, r.pts, Array.from(r.wars)]), [
    ["d", "Dan II", 2, [1, 3]],
    ["c", "Cara", 1, [2]],
  ]);

  // Tiebreak: same points -> most recent Bronson war ranks first
  const tiedHall = [
    { war: 1, at: 1000, top: [], bronson: { pid: "a", name: "Alice", pts: 3 } },
    { war: 2, at: 2000, top: [], bronson: { pid: "b", name: "Bob", pts: 2 } },
  ];
  assert.deepEqual(Array.from(ctx.bronsonStandings(tiedHall), r => r.pid), ["b", "a"]);
  assert.deepEqual(Array.from(ctx.bronsonStandings([])), []);
});

test("weekBronson is null on Day 1 (0 points) and tracks the daily bottom lord", () => {
  const rivals = [
    { id: "r1", name: "Rival 1", color: "#44f" },
    { id: "r2", name: "Rival 2", color: "#4f4" },
  ];
  const day1 = loadInfoHelpers({ live: false, rivals, pracBoard: { you: 0, r1: 0, r2: 0 }, day: 1 });
  assert.equal(day1.weekBronson(), null);

  const day2 = loadInfoHelpers({ live: false, rivals, pracBoard: { you: 12, r1: 9, r2: 4 }, day: 2 });
  assert.equal(day2.weekBronson(), "r2");
  assert.equal(day2.lordTagsHTML("r2").includes('class="lordtag bronson"'), true);
  assert.equal(day2.lordTagsHTML("r1"), "");

  // Updates when someone else drops to bottom on Day 3
  const day3 = loadInfoHelpers({ live: false, rivals, pracBoard: { you: 14, r1: 20, r2: 18 }, day: 3 });
  assert.equal(day3.weekBronson(), "you");
});

test("tied lords keep seat order for Tavern prices, targets and bounties, regardless of level", () => {
  const ctx = loadInfoHelpers({ live: false });
  vm.runInContext(fs.readFileSync(new URL("../js/ui/sheets/camp.js", import.meta.url), "utf8"), ctx);
  const rows = Array.from({ length: 10 }, (_, i) => ({
    id: "p" + i, pts: i < 2 ? 20 : i >= 8 ? 1 : 20 - i, lvl: i + 1,
  }));
  ctx.boardRows = () => rows;
  assert.equal(vm.runInContext('bountyRank("p0")', ctx), 1);
  assert.equal(vm.runInContext('bountyRank("p1")', ctx), 2);
  assert.equal(ctx.weekBronson(), "p9");
  const ranks = ctx.rankMap(Object.fromEntries(rows.map(r => [r.id, r.pts])), rows.map(r => r.id));
  for (const r of ctx.betBoardData()) assert.equal(r.rank, ranks[r.id]);
  rows.forEach(r => { r.pts = 0; });
  assert.ok(ctx.betBoardData().every(r => r.rank === 0));
});

test("a replay includes the settled wager and hire once even when the roster changes (dowries removed)", () => {
  const ctx = loadInfoHelpers();
  Object.assign(ctx, { document: { addEventListener() {} }, CASTLE_INCOME: [0, 90, 170],
    baseIncome: () => 280, catchUpGold: () => 0 });
  for (const file of ["roster", "battles"]) {
    vm.runInContext(fs.readFileSync(new URL("../js/net/" + file + ".js", import.meta.url), "utf8"), ctx);
  }
  const day = "2026-12-19", b = ctx.LIVE.battles[day] = {
    week: day, day: 1, results: [{ pid: "p1", points: 2 }], gold: { p1: -53 },
    inputs: { plans: [{ pid: "p1", castleTier: 2 }, { pid: "p2" }] },
    mercs: { troll: { pid: "p1", gold: 125 }, scout: { pid: "p2", gold: 175 } },
    wagers: [{ bettor: "p1", stake: 100, won: false }],
  };
  const res = { results: [{ pid: "p1", gold: 47 }] };
  ctx.applySavedContracts(res, b);
  assert.equal(res.results[0].gold, -53);
  assert.equal(ctx.incomeFor("p1", day, day).total, 280 + 90 - 53 - 125);
});

test("the last alliance split ends both directions of friendship with fallen survivors in replay clips", () => {
  const ctx = loadInfoHelpers();
  const R = { pacts0: ["a|b", "a|c", "b|c"], hl: [{ kind: "split", t: 27, pid: "a", others: ["b"] }] };
  assert.equal(ctx.replayPairs(R, 26).length, 3);
  assert.equal(ctx.replayPairs(R, 27).length, 0);
});

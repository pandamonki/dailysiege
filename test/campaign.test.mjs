import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

function loadInfoHelpers({ live = true, hall = [], pracBoard = {}, rivals = [], day = 2 } = {}) {
  const src = fs.readFileSync(new URL("../js/ui/sheets/info.js", import.meta.url), "utf8");
  const ctx = vm.createContext({
    LIVE: { uid: "p1", config: { hall }, battles: {}, players: {}, names: {} },
    PRACTICE_BOARD: pracBoard,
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

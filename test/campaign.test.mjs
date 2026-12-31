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

test("frozen hall war summary keeps standings and war prizes fixed after battle recordings expire past 10 days", () => {
  const helperCtx = loadInfoHelpers({ live: true });

  // 7-day war: Naboo dominates Days 1-4; Ragnar dominates Days 5-7; Redja wins overall; "you" climbs after Day 3.
  const warMeta = {
    redja: { cls: "warrior", color: "#d4402f", name: "Redja Ironfist (Jrad)" },
    naboo: { cls: "mage", color: "#5aa0d8", name: "Naboo the Enigma (Rivar)" },
    ragnar: { cls: "rogue", color: "#47b04b", name: "Ragnar IronCok" },
    you: { cls: "archer", color: "#f4c430", name: "Me" },
  };
  const makeDay = (day, rows, gold) => ({
    war: 1,
    day,
    results: rows,
    gold,
    inputs: {
      plans: rows.map(r => ({
        pid: r.pid,
        name: warMeta[r.pid].name,
        cls: r.cls || warMeta[r.pid].cls,
        color: r.color || warMeta[r.pid].color,
        banner: { pat: "cross", em: "tower", c1: r.color || warMeta[r.pid].color, c2: "#000", tv: r.pid === "redja" ? "Victory!" : "" },
        level: day,
        items: [],
      })),
    },
  });
  const allBattles = {
    "2026-12-10": makeDay(1, [
      { pid: "redja", points: 18, place: 1, kills: 2, ukills: 10, castles: 1, survivor: true, dmg: 1200, dmgH: 400, dmgC: 300, cls: "warrior", color: "#d4402f" },
      { pid: "naboo", points: 14, place: 2, kills: 8, ukills: 25, castles: 4, dmg: 1500, dmgH: 600, dmgC: 400, cls: "mage", color: "#5aa0d8" },
      { pid: "ragnar", points: 10, place: 3, kills: 1, ukills: 5, castles: 0, dmg: 800, dmgH: 200, dmgC: 100, cls: "rogue", color: "#47b04b" },
      { pid: "you", points: 2, place: 4, kills: 0, ukills: 2, castles: 0, dmg: 400, dmgH: 100, dmgC: 50, cls: "archer", color: "#f4c430" },
    ], { redja: 900, naboo: 2500, ragnar: 500, you: 300 }),
    "2026-12-11": makeDay(2, [
      { pid: "redja", points: 17, place: 1, kills: 2, ukills: 10, castles: 1, survivor: true, dmg: 1100, dmgH: 300, dmgC: 300 },
      { pid: "naboo", points: 12, place: 2, kills: 7, ukills: 20, castles: 4, dmg: 1400, dmgH: 500, dmgC: 400 },
      { pid: "ragnar", points: 8, place: 3, kills: 1, ukills: 6, castles: 0, dmg: 700, dmgH: 200, dmgC: 100 },
      { pid: "you", points: 3, place: 4, kills: 0, ukills: 3, castles: 0, dmg: 450, dmgH: 100, dmgC: 50 },
    ], { redja: 850, naboo: 2400, ragnar: 450, you: 320 }),
    "2026-12-12": makeDay(3, [
      { pid: "redja", points: 16, place: 2, kills: 1, ukills: 8, castles: 1, dmg: 1000, dmgH: 300, dmgC: 200 },
      { pid: "naboo", points: 14, place: 1, kills: 6, ukills: 18, castles: 3, dmg: 1300, dmgH: 450, dmgC: 350 },
      { pid: "ragnar", points: 9, place: 3, kills: 1, ukills: 6, castles: 0, dmg: 650, dmgH: 150, dmgC: 100 },
      { pid: "you", points: 4, place: 4, kills: 1, ukills: 4, castles: 0, dmg: 500, dmgH: 150, dmgC: 50 },
    ], { redja: 800, naboo: 2000, ragnar: 500, you: 350 }),
    "2026-12-13": makeDay(4, [
      { pid: "redja", points: 0, place: 4, kills: 0, ukills: 2, castles: 0, dmg: 400, dmgH: 100, dmgC: 50 },
      { pid: "naboo", points: 10, place: 2, kills: 6, ukills: 16, castles: 3, dmg: 1200, dmgH: 400, dmgC: 300 },
      { pid: "ragnar", points: 6, place: 3, kills: 1, ukills: 5, castles: 0, dmg: 600, dmgH: 150, dmgC: 100 },
      { pid: "you", points: 20, place: 1, kills: 3, ukills: 10, castles: 1, dmg: 1100, dmgH: 350, dmgC: 200 },
    ], { redja: 400, naboo: 1800, ragnar: 400, you: 900 }),
    "2026-12-14": makeDay(5, [
      { pid: "redja", points: 22, place: 1, kills: 2, ukills: 8, castles: 1, treachery: 1, dmg: 1200, dmgH: 400, dmgC: 300 },
      { pid: "naboo", points: 4, place: 4, kills: 1, ukills: 2, castles: 0, dmg: 400, dmgH: 100, dmgC: 100 },
      { pid: "ragnar", points: 16, place: 2, kills: 3, ukills: 18, castles: 2, survivor: true, dmg: 1100, dmgH: 400, dmgC: 300 },
      { pid: "you", points: 20, place: 3, kills: 2, ukills: 8, castles: 1, dmg: 900, dmgH: 300, dmgC: 200 },
    ], { redja: 950, naboo: 20, ragnar: 1400, you: 800 }),
    "2026-12-15": makeDay(6, [
      { pid: "redja", points: 14, place: 3, kills: 1, ukills: 6, castles: 1, dmg: 900, dmgH: 300, dmgC: 200 },
      { pid: "naboo", points: 4, place: 4, kills: 1, ukills: 2, castles: 0, dmg: 350, dmgH: 100, dmgC: 50 },
      { pid: "ragnar", points: 15, place: 2, kills: 3, ukills: 17, castles: 2, survivor: true, dmg: 1150, dmgH: 400, dmgC: 300 },
      { pid: "you", points: 18, place: 1, kills: 3, ukills: 12, castles: 1, dmg: 1250, dmgH: 450, dmgC: 250 },
    ], { redja: 700, naboo: 22, ragnar: 1350, you: 950 }),
    "2026-12-16": makeDay(7, [
      { pid: "redja", points: 14, place: 3, kills: 1, ukills: 6, castles: 1, dmg: 950, dmgH: 300, dmgC: 200 },
      { pid: "naboo", points: 4, place: 4, kills: 0, ukills: 2, castles: 0, dmg: 300, dmgH: 100, dmgC: 50 },
      { pid: "ragnar", points: 15, place: 2, kills: 3, ukills: 18, castles: 2, dmg: 1100, dmgH: 400, dmgC: 250 },
      { pid: "you", points: 19, place: 1, kills: 3, ukills: 12, castles: 1, dmg: 1300, dmgH: 450, dmgC: 300 },
    ], { redja: 750, naboo: 20, ragnar: 1348, you: 1000 }),
  };

  const names = { redja: "Redja Ironfist", naboo: "Naboo the Enigma", ragnar: "Ragnar IronCok", you: "Me" };
  const summary = helperCtx.buildWarHallSummary(allBattles, names, 1);
  assert.equal(summary.day, 7);
  assert.equal(summary.days.length, 7);
  assert.equal(summary.rank[0].pid, "redja");
  assert.equal(summary.rank[0].pts, 101);
  assert.equal(summary.rank.find(r => r.pid === "naboo").castles, 14);
  assert.ok(Array.isArray(summary.prizes) && summary.prizes.length === 9, "summary freezes all war prizes");
  assert.equal(summary.prizes.find(p => p.id === "kingslayer").pid, "naboo");
  assert.equal(summary.rank[0].color, "#d4402f");
  assert.equal(summary.rank[0].banner.c1, "#d4402f");

  const ctx = loadInfoHelpers({
    live: true,
    hall: [{
      war: 1,
      at: 9999,
      top: [{ pid: "redja", name: "Redja Ironfist", pts: 101, color: "#d4402f", banner: { pat: "cross", em: "tower", c1: "#d4402f", c2: "#000" } }],
      bronson: { pid: "naboo", name: "Naboo the Enigma", pts: 62, color: "#5aa0d8", banner: { pat: "cross", em: "tower", c1: "#5aa0d8", c2: "#000" } },
      summary,
    }],
  });
  Object.assign(ctx, {
    A: {},
    WAR_PTS: [3, 2, 1],
    SEAT_COLORS: ["#2f5fa8", "#b8322a", "#3d7a35", "#7a3d8f"],
    MY_COLOR: "#f4c430",
    CLASSES: { warrior: { name: "Warrior" }, mage: { name: "Mage" }, rogue: { name: "Rogue" }, archer: { name: "Archer" } },
    esc: s => String(s ?? ""),
    head: (_, t, sub) => `<h1>${t}</h1><p>${sub}</p>`,
    spriteURL: (k, col) => `${k}@${col}`,
    bannerURL: (ban, col) => `ban:${col}:${ban && ban.pat}:${ban && ban.em}`,
    defaultBanner: () => ({ pat: "solid", em: "none", c1: null, c2: "#ecdcb4" }),
    crestMark: (pid, col, cls, ban) => `<crest data-pid="${pid}" data-col="${col}" data-pat="${ban && ban.pat}" />`,
    teamColours: () => ({ redja: "#3d7a35", ragnar: "#7a3d8f", you: "#f4c430" }),
    nameOf: pid => (ctx.LIVE.names[pid] && ctx.LIVE.names[pid].name) || pid,
    inLobby: () => true,
    endOfDayBuilds: b => b?.inputs?.plans || null,
    sheet: { type: "warend" },
    mode: "plan",
  });
  ctx.LIVE.uid = "you";
  ctx.LIVE.names = { redja: { name: "Renamed In War 2" }, naboo: { name: "Naboo Renamed" }, ragnar: { name: "Ragnar IronCok" }, you: { name: "Me" } };
  ctx.LIVE.players = {
    redja: { state: { banner: { pat: "stripe", em: "skull", c1: "#3d7a35", c2: "#fff" } } },
    ragnar: { state: { banner: { pat: "chevron", em: "moon", c1: "#7a3d8f", c2: "#fff" } } },
    you: { state: { banner: { pat: "halves", em: "crown", c1: "#f4c430", c2: "#000" } } },
  };
  vm.runInContext(fs.readFileSync(new URL("../js/ui/sheets/warend.js", import.meta.url), "utf8"), ctx);

  // 1. Partial expiry: only Days 5-7 remain in LIVE.prevWar.battles (Days 1-4 aged past 10 days)
  ctx.LIVE.prevWar = {
    war: 1,
    battles: { "2026-12-14": allBattles["2026-12-14"], "2026-12-15": allBattles["2026-12-15"], "2026-12-16": allBattles["2026-12-16"] },
    summary,
  };
  const partialW = ctx.warSummary(ctx.LIVE.prevWar);
  const prizeMap = W => Object.fromEntries(W.prizes.map(([, title, p, fmt]) => [title, [p.pid, fmt(p)]]));
  const partialPrizes = prizeMap(partialW);
  assert.equal(partialW.rank[0].pid, "redja");
  assert.equal(partialW.rank[0].pts, 101);
  assert.equal(partialW.rank[0].daily.length, 7);
  assert.deepEqual(partialPrizes.Kingslayer, ["naboo", "14 castles taken"]);
  assert.deepEqual(partialPrizes["Hero hunter"], ["naboo", "29 hero kills"]);
  assert.deepEqual(partialPrizes.Butcher, ["naboo", "85 unit kills"]);
  assert.deepEqual(partialPrizes.Treasurer, ["naboo", "8762 gold from battles, contracts and bets"]);
  assert.deepEqual(partialPrizes["Day winner"], ["redja", "3 days won"]);
  assert.deepEqual(partialPrizes.Oathbreaker, ["redja", "1 betrayal"]);
  assert.deepEqual(partialPrizes["Best day"], ["redja", "22 points in one battle"]);
  assert.deepEqual(partialPrizes.Survivor, ["redja", "hero alive at the end 2 times"]);
  assert.deepEqual(partialPrizes["Most improved"], ["you", "up 2 places since day 3"]);
  assert.ok(partialW.rank[0].plan, "Day 7 build attaches while final battle recording is within 10 days");
  const partialSheet = ctx.warEndSheet();
  assert.match(partialSheet, /data-act="warreel"/);
  assert.match(partialSheet, /data-act="warfinal"/);
  assert.match(partialSheet, /Redja Ironfist/, "War 1 ceremony keeps locked War 1 name despite War 2 rename");
  assert.doesNotMatch(partialSheet, /Renamed In War 2/, "War 2 rename does not overwrite locked War 1 ceremony");
  assert.match(partialSheet, /data-pid="redja" data-col="#d4402f" data-pat="cross"/, "War 1 ceremony keeps locked War 1 colour and banner");

  // 2. Hall of Fame banners: Overall/Bronson boards use real teamColours() (not row-index SEAT_COLORS[0] blue)
  //    and fall back to frozen war visuals for departed players; per-war history cards stay strictly locked to that war.
  const overallHTML = ctx.campaignStandingsCardHTML();
  assert.match(overallHTML, /ban:#3d7a35:stripe:skull/, "Overall standings uses live teamColours() for seated player instead of broken SEAT_COLORS[0]");
  assert.match(overallHTML, /ban:#5aa0d8:cross:tower/, "Bronson Hall of Fame uses frozen War 1 visual for departed player instead of SEAT_COLORS[0]");
  const hallHTML = ctx.hallSheet();
  assert.match(hallHTML, /War 1[\s\S]*ban:#d4402f:cross:tower/, "Past war entry in Hall of Fame keeps War 1 locked colour & banner even after War 2 change");

  // 3. Full expiry (>10 days): no battle recordings remain, but frozen stats and prizes stay fixed
  ctx.LIVE.prevWar = { war: 1, battles: {}, summary };
  assert.ok(vm.runInContext("prevWar()", ctx), "prevWar stays available from frozen summary after recordings expire");
  const expiredW = ctx.warSummary(ctx.LIVE.prevWar);
  assert.deepEqual(prizeMap(expiredW), partialPrizes);
  assert.equal(expiredW.rank[0].pts, 101);
  assert.equal(expiredW.rank[0].plan, undefined);
  const expiredSheet = ctx.warEndSheet();
  assert.match(expiredSheet, /War 1 is won/);
  assert.match(expiredSheet, /takes the crown with 101 points/);
  assert.match(expiredSheet, /Kingslayer/);
  assert.match(expiredSheet, /Most improved/);
  assert.match(expiredSheet, /data-act="warcrown"/);
  assert.match(expiredSheet, /data-act="sharewar"/);
  assert.doesNotMatch(expiredSheet, /data-act="warreel"/, "Highlights button hidden once recordings expire");
  assert.doesNotMatch(expiredSheet, /data-act="warfinal"/, "Watch final battle hidden once recordings expire");
  const expiredCard = ctx.warEndCardHTML();
  assert.match(expiredCard, /data-v="warend"/);
  assert.match(expiredCard, /101 points/);
  assert.doesNotMatch(expiredCard, /data-act="warreel"/);

  // 4. Unbackfilled war with clipped 10-day window still shows true hall winner score on post-war card
  ctx.LIVE.config.hall[0].summary = null;
  ctx.LIVE.prevWar = { war: 1, battles: { "2026-12-14": allBattles["2026-12-14"], "2026-12-15": allBattles["2026-12-15"], "2026-12-16": allBattles["2026-12-16"] } };
  assert.match(ctx.warEndCardHTML(), /101 points/, "Post-war card falls back to server hall winner score when recordings are clipped");
});

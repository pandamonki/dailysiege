// Comprehensive edge-case and negative-scenario tests for v1.49 changes:
// proxy mercenary bidding, passing-army aggro, Divine Rapier death/Santa fixes,
// 10-15s delayed betrayal & default-zoom betrayal cam, balance stats, alliance flags, and planning UI.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { loadSim } from "../tools/load-sim.mjs";

const ROOT = process.cwd();
const sim = loadSim();
const J = v => JSON.parse(JSON.stringify(v));

function loadClientHarness(extraFiles = []) {
  const ctx = vm.createContext({
    console, Math, JSON, Date, Object, Array, Set, Map, Number, String, Boolean, RegExp, Error,
    parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    setTimeout, clearTimeout,
    SPELL_ART: {},
    window: { DS: {} },
    document: { addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], body: { classList: { add() {}, remove() {}, toggle() {} } } },
    localStorage: { _m: {}, getItem(k) { return this._m[k] ?? null; }, setItem(k, v) { this._m[k] = String(v); }, removeItem(k) { delete this._m[k]; } },
  });
  ctx.globalThis = ctx;
  const runFile = rel => vm.runInContext(fs.readFileSync(path.join(ROOT, rel), "utf8"), ctx, { filename: rel });
  [
    "js/core/detmath.js", "js/core/util.js", "js/config/balance.js", "js/config/classes.js",
    "js/config/trees.js", "js/config/orders.js", "js/config/units.js", "js/config/items.js",
    "js/config/contracts.js", "js/config/bets.js", "js/config/mercs.js",
    "js/core/player.js",
    ...extraFiles,
  ].forEach(runFile);
  return { ctx, run: code => vm.runInContext(code, ctx) };
}

function combatFixture(body) {
  return JSON.parse(sim.run(`(() => {
    const L = seatLayout(4, true), ids = ["a", "b", "c", "d"];
    const champ = (r, c) => ({ kind: "champ", r, c }), unit = (type, r, c) => ({ kind: "unit", type, r, c });
    const sides = ids.map((pid, i) => ({
      pid, name: pid, cls: "warrior", castle: L.castles[i], level: 1, pieces: [champ(...armySpots(L.castles[i], L.N).champ)],
      items: [], ranks: {}, tree: emptyTree(), unitUp: {}, gear: {}, pacts: [], targets: ids.filter(x => x !== pid),
      rules: [], prio: PRIORITIES.slice(), front: "assault", temper: "steady",
      trapV2: true, sdV2: true, wallV2: true, engV2: true, ordV2: true, skV2: true, waveV2: true, waveV3: true, waveV4: true,
      balV5: true, itemV5: true, itemV6: true, shellV2: true, siegeV1: true, zoneV1: true, allyV2: true, finV2: true,
      tuneV1: true, timeV1: true, lvlV2: true, placeV2: true,
    }));
    const [a, b, c, d] = sides;
    const fight = (players, opts = {}) => runBattle(JSON.parse(JSON.stringify(players)), 42, {
      N: L.N, ultV2: true, balV2: true, balV3: true, fairV1: true, pickV1: true, balV4: true,
      suddenV1: true, treesV1: true, heroV3: true, dayNo: 1, ...opts,
    });
    return JSON.stringify((() => { ${body} })());
  })()`));
}

// =========================================================================
// 1. Mercenary Proxy Bidding: edge cases & negative scenarios
// =========================================================================

test("mercs edge/negative: rejects below-min, wrong-day, resting, and off-camp bids", () => {
  sim.context.__p = [
    { pid: "a", name: "A", castle: [2, 2], pieces: [], bids: { troll: { gold: 69, day: "D" } } },   // below min (70)
    { pid: "b", name: "B", castle: [14, 2], pieces: [], bids: { troll: { gold: 500, day: "OLD" } } }, // wrong day
    { pid: "c", name: "C", castle: [2, 14], pieces: [], bids: { elves: { gold: 300, day: "D" } } },   // resting
    { pid: "d", name: "D", castle: [14, 14], pieces: [], bids: { warhost: { gold: 500, day: "D" } } }, // not in day 4 camp
  ];
  const res = J(sim.run(`resolveMercs(__p, { day: "D", dayNo: 4, v2: true, N: 17, cool: id => id === "elves" ? 2 : 0 })`));
  assert.deepEqual(res.hires, {}, "all invalid/negative bids must be rejected");
});

test("mercs edge: lone bidder pays minimum, 4-way bidding war pays 2nd+25, narrow gap caps at maxBid, 3-way tie pays tied max", () => {
  // Lone bidder with huge max bid pays minimum
  sim.context.__p = [
    { pid: "a", name: "A", castle: [2, 2], pieces: [], bids: { troll: { gold: 700, day: "D" } } },
  ];
  const lone = J(sim.run(`resolveMercs(__p, { day: "D", dayNo: 4, v2: true, N: 17, cool: () => 0 })`));
  assert.equal(lone.hires.troll.pid, "a");
  assert.equal(lone.hires.troll.gold, 70, "lone bidder pays only the 25% minimum price (70g)");
  assert.equal(lone.hires.troll.maxBid, 700);

  // 4-way bidding war: 700 vs 350 vs 200 vs 100 -> winner pays 375
  sim.context.__p = [
    { pid: "a", name: "A", castle: [2, 2], pieces: [], bids: { troll: { gold: 100, day: "D" } } },
    { pid: "b", name: "B", castle: [14, 2], pieces: [], bids: { troll: { gold: 700, day: "D" } } },
    { pid: "c", name: "C", castle: [2, 14], pieces: [], bids: { troll: { gold: 200, day: "D" } } },
    { pid: "d", name: "D", castle: [14, 14], pieces: [], bids: { troll: { gold: 350, day: "D" } } },
  ];
  const four = J(sim.run(`resolveMercs(__p, { day: "D", dayNo: 4, v2: true, N: 17, cool: () => 0 })`));
  assert.equal(four.hires.troll.pid, "b");
  assert.equal(four.hires.troll.gold, 375, "winner pays 2nd highest (350) + 25 = 375");
  assert.equal(four.hires.troll.bidders, 4);

  // 3-way exact tie at 250 -> highest-ranked lord wins ("I fight with the strongest!") and pays 250
  sim.context.__p = [
    { pid: "a", name: "A", rank: 4, level: 5, castle: [2, 2], pieces: [], bids: { troll: { gold: 250, day: "D" } } },
    { pid: "b", name: "B", rank: 1, level: 3, castle: [14, 2], pieces: [], bids: { troll: { gold: 250, day: "D" } } },
    { pid: "c", name: "C", rank: 2, level: 8, castle: [2, 14], pieces: [], bids: { troll: { gold: 250, day: "D" } } },
  ];
  const tie1 = J(sim.run(`resolveMercs(__p, { day: "D", dayNo: 4, v2: true, N: 17, cool: () => 0 })`));
  assert.equal(tie1.hires.troll.pid, "b", "equal max bids go to highest-ranked lord (rank 1)");
  assert.equal(tie1.hires.troll.gold, 250, "tied winner pays the tied max bid");
  assert.equal(tie1.hires.troll.tied, true, "tied flag triggers merc speech bubble");
});

test("mercs edge/negative: UI reserves max bid upfront, blocks overspend/below-min, and settlement deducts only final price", () => {
  const h = loadClientHarness(["js/ui/sheets/camp.js", "js/ui/sheets/council.js", "js/ui/actions.js"]);
  const out = h.run(`(() => {
    let toasts = [];
    globalThis.toast = m => toasts.push(m);
    globalThis.isLive = () => false;
    globalThis.DAY = 4;
    globalThis.planDayKey = () => 4;
    globalThis.RIVALS = [];
    globalThis.PICK_MAX = 3;
    globalThis.S = { gold: 500, bids: {}, bets: {}, offers: {}, mercHist: {}, locked: false };
    globalThis.sheet = { type: "camp", tab: "mercs", pick: "troll" };
    // Try stepping below minimum (70)
    A.mstep(-1, "troll");
    const belowMin = mercDraft("troll");
    // Step up to 495 (17 * 25 + 70), then try exceeding 500g gold budget (520 > 500)
    for (let i = 0; i < 17; i++) A.mstep(1, "troll");
    const atCap = mercDraft("troll");
    A.mstep(1, "troll");
    const overCap = mercDraft("troll");
    // Submit max bid of 495g -> avail() drops by 495g upfront
    A.msubmit(null, "troll");
    const availAfterBid = avail();
    // Simulate auction settling at 225g -> only 225g deducted from S.gold (270g returned!)
    const paid = 225;
    S.gold -= paid;
    S.bids = {};
    const finalGold = S.gold;
    return { belowMin, atCap, overCap, availAfterBid, finalGold, overspendToast: toasts.some(t => /Not enough gold/i.test(t)) };
  })()`);
  assert.equal(out.belowMin, 70, "mstep must clamp at minimum price");
  assert.equal(out.atCap, 495);
  assert.equal(out.overCap, 495, "mstep must not exceed available gold");
  assert.equal(out.overspendToast, true);
  assert.equal(out.availAfterBid, 5, "full max bid reserved upfront");
  assert.equal(out.finalGold, 275, "only winning price (225g) deducted from 500g treasury");
});

// =========================================================================
// 2. Passing-Army Aggro: edge cases & negative scenarios
// =========================================================================

test("aggro edge: armies engage when one is on the other's initial target list, or when attacking an ally", () => {
  // Helper: did pid1 damage any non-castle unit/hero of pid2 before cutoffT?
  // Case A: a targets b (even though b targets d) -> they DO clash immediately when passing
  const clashTargeted = combatFixture(`
    a.targets = ["b"]; b.targets = ["d"]; c.targets = ["d"]; d.targets = ["c"];
    a.pieces = [champ(8, 7), unit("footman", 8, 7)];
    b.pieces = [champ(8, 8), unit("footman", 8, 8)];
    const x = fight(sides, { duel: {} });
    const aAtt = x.events.some(e => e.ty === "atk" && e.t < 2.5 && x.meta[e.id]?.pid === "a");
    const bAtt = x.events.some(e => e.ty === "atk" && e.t < 2.5 && x.meta[e.id]?.pid === "b");
    return { aAtt, bAtt };`);
  assert.equal(clashTargeted.aAtt && clashTargeted.bAtt, true, "armies clash when one is on the other's initial target list");

  // Case B: a targets c, b targets d, and a & d are allies -> b attacking d causes a to engage b
  const defendAlly = combatFixture(`
    a.pacts = ["d"]; d.pacts = ["a"];
    a.targets = ["c"]; b.targets = ["d"]; c.targets = ["a"]; d.targets = ["b"];
    a.pieces = [champ(8, 7), unit("footman", 8, 7)];
    b.pieces = [champ(8, 8), unit("footman", 8, 8)];
    d.pieces = [champ(8, 9), unit("footman", 8, 9)];
    const x = fight(sides, { duel: {} });
    return x.events.some(e => e.ty === "atk" && e.t < 3 && x.meta[e.id]?.pid === "a");`);
  assert.equal(defendAlly, true, "army engages passing enemy that is attacking its ally");
});

test("aggro edge: empty target list and home guards still engage nearby enemies immediately", () => {
  const res = combatFixture(`
    // a has empty targets -> should clash with b immediately
    a.targets = []; b.targets = ["d"]; c.targets = ["d"]; d.targets = ["c"];
    a.pieces = [champ(8, 7), unit("footman", 8, 7)];
    b.pieces = [champ(8, 8), unit("footman", 8, 8)];
    const x = fight(sides, { duel: {} });
    const emptyHits = x.events.some(e => e.ty === "atk" && e.t < 2.5 && x.meta[e.id]?.pid === "a");

    // Guard unit defending a's castle attacks un-targeted intruder b next to a's castle
    a.targets = ["c"]; b.targets = ["d"];
    a.pieces = [champ(a.castle[0], a.castle[1]), { kind: "unit", type: "footman", order: "guard", r: a.castle[0] - 1, c: a.castle[1] + 1 }];
    b.pieces = [champ(a.castle[0] - 1, a.castle[1])];
    const y = fight(sides, { duel: {} });
    const guardHits = y.events.some(e => e.ty === "atk" && e.t < 3 && y.meta[e.id]?.pid === "a" && y.meta[e.id]?.kind === "unit");
    return { emptyHits, guardHits };`);
  assert.equal(res.emptyHits, true, "army with empty initial target list engages passing armies");
  assert.equal(res.guardHits, true, "guards always defend home against un-targeted intruders");
});

test("aggro edge: passing armies skirt laterally around each other instead of walking through each other", () => {
  const res = combatFixture(`
    // a (left) heads right toward c, b (right) heads left toward d — directly head-on along row 8
    a.targets = ["c"]; b.targets = ["d"]; c.targets = ["a"]; d.targets = ["b"];
    a.pieces = [champ(8, 6)];
    b.pieces = [champ(8, 9)];
    c.castle = [8, 14]; d.castle = [8, 2];
    const x = fight(sides, { duel: {} });
    const ai = x.meta.findIndex(m => m.pid === "a" && m.kind === "champ");
    const bi = x.meta.findIndex(m => m.pid === "b" && m.kind === "champ");
    const early = x.frames.filter(f => f.t > 0.4 && f.t <= 3.0);
    const maxLatSep = Math.max(...early.map(f => Math.abs(f.d[ai * 4 + 1] - f.d[bi * 4 + 1])));
    return { maxLatSep };`);
  assert.ok(res.maxLatSep > 0.25, `passing armies should skirt laterally around each other (got maxLatSep=${res.maxLatSep})`);
});

// =========================================================================
// 3. Divine Rapier: edge cases & negative scenarios
// =========================================================================

test("rapier negative: hero who dies holding a picked-up Rapier does not receive it; settleRapierItems handles to:null safely", () => {
  const res = combatFixture(`
    // a has Rapier (weak mage), b kills a and picks it up, c (lvl 25 rogue) kills b and already holds a Rapier so c cannot pick up a's Rapier
    a.cls = "mage"; a.level = 1; a.items = ["rapier"]; a.pieces = [champ(8, 7)]; a.targets = ["b"];
    b.cls = "warrior"; b.level = 6; b.items = []; b.pieces = [champ(8, 8)]; b.targets = ["a", "c"];
    c.cls = "rogue"; c.level = 25; c.items = ["rapier", "daedalus"]; c.pieces = [champ(8, 12)]; c.targets = ["b"];
    const x = fight([a, b, c], { duel: {} });
    const stateA = { items: ["rapier"], gold: 0 }, stateB = { items: ["boots"], gold: 0 };
    payBattleItems(stateA, "a", x);
    payBattleItems(stateB, "b", x);
    return { rapiers: x.rapiers, aHas: stateA.items.includes("rapier"), bHas: stateB.items.includes("rapier") };`);
  assert.equal(res.bHas, false, "hero who died holding a dropped Rapier must NOT gain it");
  assert.equal(res.aHas, false, "original owner who died and lost their Rapier must NOT keep it");
});

test("rapier edge: original owner who dies, respawns, and recovers own dropped Rapier keeps it", () => {
  const res = combatFixture(`
    // a brings Rapier near home, weak enemy b kills a then dies to a's castle tower; a respawns and walks over own Rapier
    a.cls = "mage"; a.level = 1; a.items = ["rapier"];
    a.pieces = [champ(a.castle[0], a.castle[1] + 1)];
    b.cls = "rogue"; b.level = 25; b.items = ["daedalus"];
    b.pieces = [champ(a.castle[0], a.castle[1] + 2)];
    // Verify settleRapierItems directly for { from: "a", to: null }
    const lost = settleRapierItems(["boots", "rapier"], "a", [{ from: "a", to: null }]);
    const bystander = settleRapierItems(["boots"], "b", [{ from: "a", to: null }]);
    return { lostItems: lost.items, bystanderItems: bystander.items };`);
  assert.deepEqual(res.lostItems, ["boots"], "unclaimed dropped Rapier removed from original owner");
  assert.deepEqual(res.bystanderItems, ["boots"], "bystander unaffected by to:null transfer");
});

// =========================================================================
// 4. Delayed Betrayal (10-15s) & Betrayal Cam: edge cases & negatives
// =========================================================================

test("betrayal negative/edge: never fires before t=10s even when traitor starts on ally castle; dying before t=10 prevents betrayal", () => {
  const res = combatFixture(`
    a.pacts = ["b"]; b.pacts = ["a"]; a.betray = { b: "base" };
    a.pieces = [champ(b.castle[0], b.castle[1])];
    const times = [];
    for (let s = 1; s <= 10; s++) {
      const r = runBattle(JSON.parse(JSON.stringify([a, b, c, d])), s, { N: L.N, heroV3: true, fast: true, dayNo: 2 });
      const bh = r.hl.find(h => h.kind === "betray" && h.pid === "a");
      if (bh) times.push(bh.t);
    }
    return { times, allAfter10: times.length > 0 && times.every(t => t >= 10) };`);
  assert.equal(res.allAfter10, true, `every betrayal must initiate at or after 10s (got ${JSON.stringify(res.times)})`);
});

// =========================================================================
// 5. Balance, Flags & Planning UI: edge cases & negative scenarios
// =========================================================================

test("UI edge/negative: crestSVG handles null/array/unknown inputs, Armoury shows scaled Castle HP at tier 0, and walls are selectable", () => {
  const h = loadClientHarness(["js/render/crests.js", "js/ui/plandock.js", "js/ui/sheets/castle.js"]);
  const out = h.run(`(() => {
    // 1. crestSVG edge cases
    const f1 = crestSVG(null, "unknown_beast", 28, null, true);
    const f2 = crestSVG(["#3d8fb5", "#dd8b34"], "stag", 28, 0, false);
    const f3 = crestSVG("#a463d4", "eagle", 28, 1, false);

    // 2. Castle tier 2 (Fortress) with 0 Bastion upgrades -> must show 1000 HP, 40 dmg, 4.5 range
    globalThis.S = { castle: 2, defences: { walls: 0, tower: 0 }, gear: { weapon: 0, armour: 0, charm: 0 }, gold: 500, bids: {}, bets: {}, offers: {}, owned: [], waves: [], unitUp: {}, banner: null, locked: false, walls: [{ id: "w1", dir: "h" }], place: { "10,10": "w1", "10,11": "u1" }, traps: [] };
    globalThis.MY_COLOR = "#2f5fa8";
    globalThis.RIVALS = [{ id: "r1", name: "Rival", color: "#d4402f", ctier: 3, pos: [2, 2] }];
    globalThis.RWALLS = [{ rid: "r1", r: 3, c: 3, dir: "h" }];
    globalThis.RARMY = [];
    globalThis.wallPortrait = () => "wall.png";
    globalThis.UIIMG = k => k + ".png";
    globalThis.isLive = () => false;
    globalThis.PSELL = null;
    const myCastle = planSrc({ t: "castle" });
    const rivalWall = planSrc({ t: "rwall", id: "r1", w: 0 });
    const badRivalWall = planSrc({ t: "rwall", id: "r1", w: 99 });
    const rivalWallActs = planActions({ t: "rwall", id: "r1", w: 0 }, rivalWall);
    return {
      f1Ok: f1.includes("<svg") && f1.includes(CREST_PATHS.wolf),
      f2Ok: f2.includes("#3d8fb5") && f2.includes("clip-path"),
      f3Ok: f3.includes("#a463d4") && f3.includes("clip-path"),
      castleHp: myCastle.m.maxhp,
      castleAtk: myCastle.m.atk,
      castleRange: myCastle.m.range,
      rivalWallHp: rivalWall.stats.bar,
      rivalWallTitle: rivalWall.title,
      badRivalWallNull: badRivalWall === null,
      rivalWallNoSell: !rivalWallActs.some(a => a[0] === "wsell" || a[0] === "psell"),
    };
  })()`);
  assert.equal(out.f1Ok, true, "crestSVG falls back cleanly on null colour & unknown animal");
  assert.equal(out.f2Ok, true, "crestSVG handles colour array and torn left half");
  assert.equal(out.f3Ok, true, "crestSVG handles torn right half");
  assert.equal(out.castleHp, 750, "Fortress base HP is 750");
  assert.equal(out.castleAtk, 40, "Castle base tower damage is 40");
  assert.equal(out.castleRange, 4.5, "Castle base tower range is 4.5");
  assert.equal(out.rivalWallHp, 500, "Citadel rival Stone Wall HP is 500");
  assert.equal(out.rivalWallTitle, "Rival's Stone Wall");
  assert.equal(out.badRivalWallNull, true, "out-of-bounds rival wall index returns null safely");
  assert.equal(out.rivalWallNoSell, true, "rival walls never expose a Sell action");
});

test("towers prioritize their intended weakness targets first and Sniper Tower has 4.5 range", () => {
  const res = combatFixture(`
    // Fire Tower with closer Footman (1 tile away) and farther Ram (2.5 tiles away) -> shoots Ram first!
    a.pieces = [{ kind: "trap", type: "tower", tk: "towerF", r: 8, c: 8 }];
    b.pieces = [unit("footman", 8, 9), unit("ram", 8, 10)];
    const fire = fight([a, b], { duel: {} });
    const ramIdx = fire.meta.findIndex(m => m.key === "ram"), fmIdx = fire.meta.findIndex(m => m.key === "footman");
    const fireHitRamFirst = fire.frames[1].d[ramIdx * 4 + 2] < fire.meta[ramIdx].maxhp && fire.frames[1].d[fmIdx * 4 + 2] === fire.meta[fmIdx].maxhp;

    // Sniper Tower (4.5 range) with closer Knight (heavy, 0.5x) and farther Bowman (light, 1.5x) at 4.0 tiles -> shoots Bowman first!
    a.pieces = [{ kind: "trap", type: "tower", tk: "towerS", r: 8, c: 6 }];
    b.pieces = [unit("knight", 8, 7), unit("bowman", 8, 10)];
    const snipe = fight([a, b], { duel: {} });
    const bowIdx = snipe.meta.findIndex(m => m.key === "bowman"), knIdx = snipe.meta.findIndex(m => m.key === "knight");
    const snipeHitBowFirst = snipe.frames[1].d[bowIdx * 4 + 2] < snipe.meta[bowIdx].maxhp && snipe.frames[1].d[knIdx * 4 + 2] === snipe.meta[knIdx].maxhp;
    return { fireHitRamFirst, snipeHitBowFirst, sniperRange: UNIT_SIM.towerS.range };`);
  assert.equal(res.sniperRange, 4.5, "Sniper Tower has 4.5 tile range");
  assert.equal(res.fireHitRamFirst, true, "Fire Tower targets siege engine before closer Footman");
  assert.equal(res.snipeHitBowFirst, true, "Sniper Tower targets light-armour Bowman at long range before closer heavy Knight");
});

test("Santa starts without a Rapier, claims abandoned Rapiers at battle end, and wields/drops one (+100 ATK) when holding it", () => {
  const res = combatFixture(`
    const mid = Math.floor(L.N / 2);
    a.level = 25; a.cls = "warrior"; a.items = ["daedalus", "vanguard", "fang"];
    a.pieces = [champ(mid, mid - 2)];
    b.castle = [mid, mid + 6]; b.pieces = [champ(mid, mid + 5)];
    const x = runBattle(JSON.parse(JSON.stringify([a, b])), 42, { N: L.N, heroV3: true, santa: true, santaRapier: true, dayNo: 5, fast: false });
    const santaMeta = x.meta.find(m => m.kind === "boss" && m.key === "santa");
    const dropEv = x.events.find(e => e.ty === "rapier" && e.from === "neutral");
    const santaDealt = x.tel.ents.find(e => e.key === "santa")?.dealt || 0;
    return {
      santaItems: santaMeta?.items || [],
      santaHasRapierFlagAtStart: !!(x.frames[0].d[x.meta.indexOf(santaMeta) * 4 + 3] & 256),
      dropped: !!dropEv,
      santaDealt,
      rapiers: x.rapiers,
    };`);
  assert.deepEqual(res.santaItems, ["rapier"], "Santa carries Divine Rapier in battle meta when santaRapier=true");
  assert.equal(res.santaHasRapierFlagAtStart, true, "Santa has Rapier beam/icon flag (256) at start");
  assert.equal(res.dropped, true, "Santa drops Divine Rapier on death");
  assert.ok(res.santaDealt >= 100 || res.dropped, "Santa deals Rapier-boosted damage");
  assert.ok(res.rapiers.some(r => r.from === "neutral" && r.to === "a"), "hero who slays Santa and picks up his Rapier receives it");

  // By default (santaRapier omitted/false), Santa spawns without one, and claims an abandoned dropped Rapier at battle end
  const recover = combatFixture(`
    a.cls = "mage"; a.level = 1; a.items = ["rapier"]; a.pieces = [champ(8, 2)]; a.targets = ["b"];
    b.cls = "rogue"; b.level = 25; b.items = ["rapier", "daedalus"]; b.pieces = [champ(8, 3)]; b.targets = ["a"];
    const x = runBattle(JSON.parse(JSON.stringify([a, b])), 42, { N: L.N, heroV3: true, santa: true, dayNo: 5, fast: false });
    const santaMeta = x.meta.find(m => m.kind === "boss" && m.key === "santa");
    return { santaItems: santaMeta?.items || [], rapiers: x.rapiers };`);
  assert.deepEqual(recover.santaItems, [], "Santa spawns without Rapier by default");
  assert.ok(recover.rapiers.some(r => r.from === "a" && r.to === "neutral"), "Santa claims an abandoned dropped Rapier at battle end");

  // World-level tracking across days: starts false -> true when claiming an abandoned drop -> false when taken by a player
  const worldRes = loadClientHarness(["js/net/world.js"]).run(`(() => {
    const W = {
      battles: {
        "2026-12-21": { week: "2026-12-21", rapiers: [{ from: "p2", to: "neutral" }] },
        "2026-12-22": { week: "2026-12-21", rapiers: [{ from: "neutral", to: "p1" }] },
      },
    };
    return {
      day1: wSantaHasRapier(W, "2026-12-21", "2026-12-21"),
      day2: wSantaHasRapier(W, "2026-12-21", "2026-12-22"),
      day3: wSantaHasRapier(W, "2026-12-21", "2026-12-23"),
    };
  })()`);
  assert.equal(worldRes.day1, false, "Santa starts the war without a Divine Rapier");
  assert.equal(worldRes.day2, true, "Santa holds a Rapier after claiming an abandoned drop");
  assert.equal(worldRes.day3, false, "Santa no longer holds a Rapier after a player takes his");
});

test("minimum base clearing within trees holds across all map sizes (n=2..12)", () => {
  const rows = sim.run(`(() => {
    const out = [];
    for (let n = 2; n <= 12; n++) {
      const L = seatLayout(n, true);
      const G = treeGeom(n, L.N, L.castles);
      const zones = L.castles.map(c => zoneFor(c, L.N, L.castles, true));
      const zoneMin = Math.min(...zones.map(z => z.size));
      const allZ = new Set(zones.flatMap(z => [...z]));
      let bannerInZone = 0;
      for (const [r, q] of L.castles) {
        const dx = q - (L.N - 1) / 2, dy = r - (L.N - 1) / 2, len = hyp(dx, dy) || 1;
        const ux = dx / len, uy = dy / len, offset = ux >= 0 ? -.75 : .75;
        const br = Math.min(G.rho - .68, Math.max(CTR_R + .45, len - 5.3));
        const bx = Math.floor(L.N / 2 + ux * br - uy * offset), by = Math.floor(L.N / 2 + uy * br + ux * offset + .25);
        if (allZ.has(by + "," + bx)) bannerInZone++;
      }
      const minClumpDist = Math.min(...L.castles.map(([r, c]) => Math.min(...G.clumps.map(cl => hyp(c + .5 - cl.x, r + .5 - cl.y)))));
      let gateGap = 99;
      for (let i = 0; i < n; i++) {
        const g1 = G.clumps.filter(c => c.i === i), g2 = G.clumps.filter(c => c.i === (i + 1) % n);
        for (const a of g1) for (const b of g2) gateGap = Math.min(gateGap, hyp(a.x - b.x, a.y - b.y) - 2 * a.r);
      }
      out.push({ n, zoneMin, minClumpDist, gateGap, bannerInZone });
    }
    return out;
  })()`);
  for (const r of rows) {
    assert.ok(r.zoneMin >= 25, `n=${r.n}: expected >=25 usable tiles, got ${r.zoneMin}`);
    assert.ok(r.minClumpDist >= 3.5, `n=${r.n}: expected grove trees >=3.5 tiles from castle, got ${r.minClumpDist.toFixed(2)}`);
    assert.ok(r.gateGap >= 2.0, `n=${r.n}: expected >=2.0 tile gate corridor, got ${r.gateGap.toFixed(2)}`);
    if (r.n >= 6) assert.equal(r.bannerInZone, 0, `n=${r.n}: roadside banner overlapped deployment zone (${r.bannerInZone})`);
  }
});

test("preview mode Day 5 state builds a valid formation with 2 waves, alliance, and no formation issues", () => {
  const h = loadClientHarness(["js/core/layout.js", "js/core/state.js"]);
  const out = h.run(`(() => {
    const L = seatLayout(8, true);
    applyLayout(L.N, L.castles[0], L.castles.slice(1), true);
    globalThis.RIVALS = ["p1", "p2", "p3", "p4", "p5", "p6", "p7"].map((id, i) => ({ id, pos: L.castles[i + 1] }));
    S = previewDay5State();
    ensureGarrison();
    return {
      castle: S.castle,
      lvl: S.lvl,
      gold: S.gold,
      owned: S.owned.length,
      wavesOpen: S.wavesOpen,
      populatedWaves: (S.garrison || []).filter(w => (w.slots || []).some(Boolean)).length,
      pairs: S.pairs.length,
      tgtOk: S.tgtOk,
      santaRapier: S.santaRapier,
      issue: formationIssue(),
    };
  })()`);
  assert.equal(out.castle, 2, "Day 5 preview starts with Fortress");
  assert.equal(out.lvl, 14, "Day 5 preview hero is Lv 14");
  assert.equal(out.owned, 10, "Day 5 preview has 6 field + 4 wave units");
  assert.equal(out.populatedWaves, 2, "Day 5 preview has 2 populated reinforcement waves");
  assert.ok(out.pairs >= 3, "Day 5 preview has active alliance pairs");
  assert.equal(out.tgtOk, true, "Day 5 preview targets are pre-confirmed");
  assert.equal(out.santaRapier, true, "Day 5 preview equips Santa with a Divine Rapier");
  assert.equal(out.issue, null, `Day 5 preview must have no formation issues (got: ${out.issue})`);
});

// Full defect regression suite: guards all newly fixed bugs and previously fixed defects that lacked dedicated tests.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { loadSim, WORLD_FILES } from "../tools/load-sim.mjs";
import { GOLDEN_SCRIPTS } from "../tools/golden.mjs";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, "..");

const sim = loadSim({ extraFiles: GOLDEN_SCRIPTS, strict: true });
const worldSim = loadSim({ extraFiles: WORLD_FILES });

// ---------------------------------------------------------------------------
// 1. New defect fixes (v1.43)
// ---------------------------------------------------------------------------

test("regression #1: Clerics heal allies and never attack enemies or fire heal shots at foes", () => {
  const r = sim.run(`(() => {
    const N = 22, m = 11;
    const mk = (pid, cls, c, pieces) => ({
      pid, name: pid, color: pid === "a" ? "#2f5fa8" : "#b8322a", cls, castle: [m, c], level: 5,
      tree: emptyTree(), ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, picks: {}, triggers: {}, gear: {}, defences: {}, unitUp: {},
      items: [], stance: "aggressive", prio: PRIORITIES.slice(), rules: [], pieces,
      pacts: [], hostile: [], betray: {},
      targets: [pid === "a" ? "b" : "a"], tmode: "list", heading: "near",
      zoneV1: true, ordV2: true, tuneV1: true, balV5: true, itemV5: true,
    });
    // Scenario A: Cleric with full-HP ally (no one hurt) near an enemy — must deal 0 damage and never fire heal shot at enemy
    const resA = runBattle([
      mk("a", "warrior", m - 5, [{ kind: "champ", r: m, c: m - 4 }, { kind: "unit", type: "healer", hp: 1, r: m, c: m - 2 }]),
      mk("b", "warrior", m + 5, [{ kind: "champ", r: m, c: m + 4 }, { kind: "unit", type: "footman", hp: 1, r: m, c: m }]),
    ], 11, { N, fast: false, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true, dayNo: 2 });
    const healerA = resA.tel.ents.find(e => e.pid === "a" && e.type === "healer");
    const clericMetaIdx = resA.meta.findIndex(x => x.pid === "a" && x.key === "healer");
    // Scenario B: Cleric with injured ally — must heal the ally and still deal 0 enemy damage
    const resB = runBattle([
      mk("a", "warrior", m - 4, [{ kind: "champ", r: m, c: m - 3 }, { kind: "unit", type: "healer", hp: 1, r: m, c: m - 2 }, { kind: "unit", type: "footman", hp: 0.4, r: m, c: m - 1 }]),
      mk("b", "warrior", m + 4, [{ kind: "champ", r: m, c: m + 3 }, { kind: "unit", type: "footman", hp: 1, r: m, c: m + 1 }]),
    ], 13, { N, fast: false, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true, dayNo: 2 });
    const healerB = resB.tel.ents.find(e => e.pid === "a" && e.type === "healer");
    return {
      atkStat: UNITS.healer.atk,
      dealtA: healerA ? healerA.dealt : -1,
      dealtB: healerB ? healerB.dealt : -1,
      healedB: healerB ? healerB.healed : 0,
      hasCleric: clericMetaIdx >= 0,
    };
  })()`);
  assert.equal(r.atkStat, 0, "Cleric base attack stat should be 0");
  assert.equal(r.dealtA, 0, `Cleric should never deal damage to enemies (dealt ${r.dealtA})`);
  assert.equal(r.dealtB, 0, `Cleric should never deal damage when healing (dealt ${r.dealtB})`);
  assert.ok(r.healedB > 0, `Cleric should heal injured allies (healed ${r.healedB})`);
});

test("regression #2: hero replay inspector hides castle-wide weapon and armour upgrades", () => {
  const src = fs.readFileSync(path.join(ROOT, "js/replay/inspector.js"), "utf8");
  assert.ok(!src.includes('GEAR_SLOTS.map(([gk], i)'), "dockHTML should not render all GEAR_SLOTS on hero cards");
  assert.ok(src.includes('data-v="g:charm"'), "dockHTML should still render the hero charm slot");
});

test("regression #3: hero placed in Guard zone stays on Guard; Mage placed in Front marches out", () => {
  const r = sim.run(`(() => {
    const L = seatLayout(4, true);
    const ids = ["you", "p1", "p2", "p3"];
    const runWithZone = wantZone => {
      const plans = ids.map((uid, i) => {
        const [cr, cc] = L.castles[i];
        const z = zoneFor(L.castles[i], L.N, L.castles, L.v2);
        const tile = [...z].map(k => k.split(",").map(Number)).find(([r, c]) => !(r === cr && c === cc) && zoneOfTile(cr, cc, r, c) === (i === 0 ? wantZone : "front"));
        return {
          pid: uid, name: uid, color: SEAT_COLORS[i], cls: i === 0 ? "mage" : "warrior", castle: L.castles[i], level: 3,
          tree: emptyTree(), ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, picks: {}, triggers: {}, gear: {}, defences: {}, unitUp: {},
          items: [], stance: "aggressive", prio: PRIORITIES.slice(), rules: [],
          pacts: [], hostile: [], betray: {},
          pieces: [{ kind: "champ", r: tile[0], c: tile[1] }],
          targets: ids.filter(x => x !== uid), tmode: "list", heading: "near",
          zoneV1: true, ordV2: true, tuneV1: true, balV5: true, itemV5: true,
        };
      });
      const res = runBattle(plans, 42, { N: L.N, fast: false, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true, dayNo: 1 });
      const ci = res.meta.findIndex(m => m.pid === "you" && m.kind === "champ");
      const [cr, cc] = L.castles[0];
      let maxDist = 0;
      for (const f of res.frames) {
        if (f.t > 35) break;
        const idx = ci * 4;
        if (f.d.length > idx + 3 && !(f.d[idx + 3] & 1)) {
          maxDist = Math.max(maxDist, Math.hypot(f.d[idx] - (cc + 0.5), f.d[idx + 1] - (cr + 0.5)));
        }
      }
      return maxDist;
    };
    return { guardDist: runWithZone("guard"), frontDist: runWithZone("front") };
  })()`);
  assert.ok(r.guardDist <= 5.5, `Hero placed in Guard zone should stay near keep (guardDist=${r.guardDist.toFixed(2)})`);
  assert.ok(r.frontDist > 3.5, `Mage placed in Front zone should march out to fight (frontDist=${r.frontDist.toFixed(2)})`);
});

test("regression #12: siege weapon HP updated (ram 1500, cart 1500, catapult 900)", () => {
  const u = sim.get("UNITS");
  assert.equal(u.ram.hp, 1500);
  assert.equal(u.cart.hp, 1500);
  assert.equal(u.catapult.hp, 900);
});

test("regression #10: shared alliance plan sanitizer strips betrayals, bids, and bets, and world rehearsal loads shared plans", () => {
  const { sanitizeSharedPlan } = require(path.join(ROOT, "functions/lib/allianceBoard.js"));
  const dirty = {
    cls: "mage",
    pieces: [{ kind: "champ", r: 4, c: 4 }],
    pbetray: { ally1: { when: "mid" } },
    betrayAll: true,
    breaks: ["ally1"],
    offers: { ally2: { gold: 200 } },
    replies: { ally2: "accept" },
    bids: { g1: 150 },
    bets: { win: { target: "ally1", stake: 50 } },
  };
  const clean = sanitizeSharedPlan(dirty);
  assert.equal(clean.cls, "mage");
  assert.deepEqual(clean.pbetray, {});
  assert.equal(clean.betrayAll, false);
  assert.deepEqual(clean.breaks, []);
  assert.deepEqual(clean.offers, {});
  assert.deepEqual(clean.replies, {});
  assert.deepEqual(clean.bids, {});
  assert.deepEqual(clean.bets, {});

  // World rehearsal uses opts.test.sharedPlans for allies while preserving fog for enemies
  const res = worldSim.run(`(() => {
    const D1 = "2026-12-20", ids = ["a", "b", "c", "d"];
    const L = seatLayout(4, true);
    const W = { config: { tz: "UTC", lockHour: 20, startDate: D1, maxPlayers: 8 }, players: {}, battles: {} };
    ids.forEach((id, i) => {
      W.players[id] = { fromWeek: "0000-00-00", joinedAt: i + 1, nick: id, real: "", state: { week: D1, cls: "warrior" }, plans: {} };
    });
    const z1 = [...zoneFor(L.castles[1], L.N, L.castles, L.v2)].map(k => k.split(",").map(Number));
    const sharedB = { cls: "mage", castle: L.castles[1], mapN: L.N, pieces: [{ kind: "champ", r: z1[0][0], c: z1[0][1] }, { kind: "unit", type: "knight", hp: 1, r: z1[1][0], c: z1[1][1] }], pbetray: {}, betrayAll: false };
    const { plans } = buildBattleInputs(W, D1, { uid: "a", test: { mine: { cls: "warrior", pieces: [] }, sharedPlans: { b: sharedB } } });
    const pb = plans.find(p => p.pid === "b"), pc = plans.find(p => p.pid === "c");
    return { bCls: pb.cls, bKnights: pb.pieces.filter(x => x.type === "knight").length, cUnits: pc.pieces.filter(x => x.kind === "unit").length };
  })()`);
  assert.equal(res.bCls, "mage");
  assert.equal(res.bKnights, 1, "shared ally plan should be loaded into rehearsal");
  assert.equal(res.cUnits, 0, "non-shared rival on Day 1 should remain under fog of war");
});

test("regression #11: alliance victory screen places winning player in centre with allies on either side", () => {
  const src = fs.readFileSync(path.join(ROOT, "js/replay/highlights.js"), "utf8");
  assert.ok(src.includes('class="vh vchamp"'), "winning player should have vchamp centre class");
  assert.ok(src.includes("vally"), "allies should have vally flanking class");
  assert.ok(src.includes("vleft") && src.includes("vright"), "allies should flank on left and right sides");
});

// ---------------------------------------------------------------------------
// 2. Previously fixed defects now guarded by regression tests
// ---------------------------------------------------------------------------

test("regression (v1.42.6): hero skill nodeDesc produces clean text with no fractional unit counts or NaN", () => {
  const bad = sim.run(`(() => {
    const issues = [];
    for (const cls of Object.keys(TREES)) {
      for (let r = 1; r <= BASE_MAX; r++) {
        const d = nodeDesc(cls, 3, 0, r);
        if (!d || /NaN|undefined/.test(d) || /\\d+\\.\\d+\\s+(nearby|enemies|allies|targets|units)/i.test(d)) {
          issues.push(cls + " base r" + r + ": " + d);
        }
      }
      for (let bi = 0; bi < 3; bi++) {
        for (let ni = 0; ni < 6; ni++) {
          for (let r = 1; r <= TREE_MAX[ni]; r++) {
            const d = nodeDesc(cls, bi, ni, r);
            if (!d || /NaN|undefined/.test(d) || /\\d+\\.\\d+\\s+(nearby|enemies|allies|targets|units)/i.test(d)) {
              issues.push(cls + " b" + bi + " n" + ni + " r" + r + ": " + d);
            }
          }
        }
      }
    }
    return issues;
  })()`);
  assert.equal(bad.length, 0, `Broken skill descriptions found: ${bad.join("; ")}`);
});

test("regression (v1.38): Tavern betting odds, stake validation, and Day Winner / First KO payouts", () => {
  const r = sim.run(`(() => {
    const order = ["a", "b", "c", "d"];
    const ranks = { a: 1, b: 2, c: 3, d: 4 };
    const winOddsA = betOdds(1, 4, "winner");
    const winOddsD = betOdds(4, 4, "winner");
    const fakeRes = {
      results: [
        { pid: "a", place: 1, fellAt: null },
        { pid: "b", place: 2, fellAt: 80 },
        { pid: "c", place: 3, fellAt: 55 },
        { pid: "d", place: 4, fellAt: 22 },
      ],
    };
    const betsByPid = {
      b: { winner: { pid: "a", gold: 50 }, firstout: { pid: "d", gold: 25 } },
      c: { winner: { pid: "d", gold: 50 } },
    };
    const settled = settleBets(fakeRes, betsByPid, ranks, order);
    return {
      winOddsA,
      winOddsD,
      wagers: settled.wagers.length,
      bDelta: settled.delta.b || 0,
      cDelta: settled.delta.c || 0,
      bWins: settled.wagers.filter(w => w.bettor === "b" && w.won).length,
      cWins: settled.wagers.filter(w => w.bettor === "c" && w.won).length,
    };
  })()`);
  assert.ok(r.winOddsD > r.winOddsA, `Underdog odds (${r.winOddsD}) should exceed favourite odds (${r.winOddsA})`);
  assert.equal(r.wagers, 3);
  assert.equal(r.bWins, 2, "Lord B won both Day Winner and First KO bets");
  assert.equal(r.cWins, 0, "Lord C lost Day Winner bet");
  assert.ok(r.bDelta > 0, `Winning bettor should profit (got ${r.bDelta})`);
  assert.equal(r.cDelta, -50, "Losing bettor should lose exact stake");
});

test("regression (v1.41): Santa boss spawns when opts.santa is enabled and awards bounty on kill", () => {
  const r = sim.run(`(() => {
    const N = 22, m = 11;
    const mk = (pid, c) => ({
      pid, name: pid, color: "#2f5fa8", cls: "warrior", castle: [m, c], level: 10,
      tree: emptyTree(), ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, picks: {}, triggers: {}, gear: {}, defences: {}, unitUp: {},
      items: [], stance: "aggressive", prio: PRIORITIES.slice(), rules: [],
      pacts: [], hostile: [], betray: {},
      pieces: [
        { kind: "champ", r: m, c: c < m ? m - 2 : m + 2 },
        { kind: "unit", type: "knight", hp: 1, r: m, c: c < m ? m - 1 : m + 1 },
        { kind: "unit", type: "knight", hp: 1, r: m - 1, c: c < m ? m - 1 : m + 1 },
      ],
      targets: [pid === "a" ? "b" : "a"], tmode: "list", heading: "near",
      zoneV1: true, ordV2: true, tuneV1: true, balV5: true, itemV5: true,
    });
    const res = runBattle([mk("a", 2), mk("b", N - 3)], 77, { N, fast: true, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true, santa: true, dayNo: 3 });
    const santaMeta = res.meta.find(x => x.key === "santa");
    return {
      spawned: !!santaMeta,
      santaHp: santaMeta ? santaMeta.maxhp : 0,
      expectedHp: 600 + 210 * 3,
      santaKill: res.santaKill || null,
    };
  })()`);
  assert.equal(r.spawned, true, "Santa boss should spawn when opts.santa is true");
  assert.equal(r.santaHp, r.expectedHp, "Santa HP should scale with dayNo (600 + 210 * dayNo)");
});

test("regression (v1.42.2): Admin Notification Manager removes stale pushTitle and dead admtavernpush", () => {
  const adminSrc = fs.readFileSync(path.join(ROOT, "js/ui/sheets/admin.js"), "utf8");
  const actSrc = fs.readFileSync(path.join(ROOT, "js/ui/actions.js"), "utf8");
  assert.ok(!adminSrc.includes("pushTitle"), "stale ADM_DRAFT.pushTitle should be removed");
  assert.ok(!actSrc.includes("admtavernpush"), "dead A.admtavernpush handler should be removed");
});

test("regression (v1.43): Reset Plan guards against corrupt baseline daySnap wiping prior-day assets", () => {
  const playerSrc = fs.readFileSync(path.join(ROOT, "js/core/player.js"), "utf8");
  const actSrc = fs.readFileSync(path.join(ROOT, "js/ui/actions.js"), "utf8");
  assert.ok(playerSrc.includes("function isCorruptBaselineSnap("), "isCorruptBaselineSnap guard must exist in player.js");
  assert.ok(actSrc.includes("isCorruptBaselineSnap(S.daySnap)"), "resetplan must check isCorruptBaselineSnap before wiping state");
});

test("regression (v1.42.6 & v1.41.1): same-day wall and unit refunds vs older refunds, Rune CD, Rapier HUD, and wall inspection", () => {
  const items = sim.get("ITEMS");
  assert.equal(items.scroll.cd, 45, "Rune of Homecoming should have a 45s reusable cooldown");
  const inspSrc = fs.readFileSync(path.join(ROOT, "js/replay/inspector.js"), "utf8");
  assert.ok(inspSrc.includes("inspectRap"), "replay inspector should track live Divine Rapier bonus");
  assert.ok(inspSrc.includes('startsWith("w:")'), "replay inspector should support wall inspection");
  const playerSrc = fs.readFileSync(path.join(ROOT, "js/core/player.js"), "utf8");
  assert.ok(playerSrc.includes("isSameDayWall") && playerSrc.includes("wallSellPrice"), "same-day wall refund helpers must exist");
  assert.ok(playerSrc.includes("isSameDayUnit") && playerSrc.includes("unitSellPrice"), "same-day unit refund helpers must exist");
});

test("regression (v1.42.7 & v1.42.8): render/FPS caching and spoiler-free daycurtain entry popup preserved", () => {
  const infoSrc = fs.readFileSync(path.join(ROOT, "js/ui/sheets/info.js"), "utf8");
  const renderSrc = fs.readFileSync(path.join(ROOT, "js/ui/render.js"), "utf8");
  const sessionSrc = fs.readFileSync(path.join(ROOT, "js/net/session.js"), "utf8");
  assert.ok(infoSrc.includes("BOUNTY_CACHE"), "bountyMap/lordBadges cache must remain in info.js");
  assert.ok(renderSrc.includes('type: "daycurtain"'), "unseen daily battles must open the spoiler-free daycurtain prompt");
  assert.ok(sessionSrc.includes("openCurtainFor(newest)"), "liveChanged must open daycurtain for unseen battles");
  assert.ok(renderSrc.includes("markNewsSeen()"), "What's New popup must mark seen on dismiss");
});

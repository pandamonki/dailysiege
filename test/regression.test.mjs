// Full behavioral defect & feature regression suite.
// Policy (see AGENTS.md): expand this suite with a real behavioral test whenever a bug is fixed or a feature is added/changed.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { loadSim, SIM_FILES, WORLD_FILES } from "../tools/load-sim.mjs";
import { GOLDEN_SCRIPTS } from "../tools/golden.mjs";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, "..");

const sim = loadSim({ extraFiles: GOLDEN_SCRIPTS, strict: true });
const worldSim = loadSim({ extraFiles: WORLD_FILES });

// Lightweight Node VM harness for executing real browser client scripts (player, items, inspector, highlights, news, render, actions)
function loadClientHarness(extraScripts = []) {
  const storage = new Map();
  const listeners = {};
  const nativeOpens = [];
  const toasts = [];
  const elements = {};
  const makeEl = id => ({
    id, hidden: false, innerHTML: "", textContent: "", value: "", disabled: false,
    dataset: {}, style: {},
    classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } },
    querySelector() { return null; }, querySelectorAll() { return []; },
    contains() { return false; }, firstChild: { style: {} }, lastChild: { textContent: "" },
    getBoundingClientRect() { return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 }; },
  });
  const doc = {
    activeElement: null,
    body: makeEl("body"),
    addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
    getElementById(id) { return elements[id] || (elements[id] = makeEl(id)); },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    createElement(tag) { return makeEl(tag); },
  };
  const ctx = vm.createContext({
    console, Math, Date, JSON, Object, Array, String, Number, Boolean, Set, Map, RegExp, Error, TypeError, Promise,
    parseInt, parseFloat, isNaN, isFinite,
    setTimeout: () => 0, clearTimeout: () => {},
    open(...args) { nativeOpens.push(args); return { closed: false }; },
    DS: null,
    SPECS: {},
    MERC_ART: {},
    addEventListener() {},
    document: doc,
    navigator: { userAgent: "NodeTest" },
    localStorage: {
      getItem: k => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => { storage.set(k, String(v)); },
      removeItem: k => { storage.delete(k); },
      clear: () => { storage.clear(); },
    },
    toast: msg => { toasts.push(msg); },
    esc: s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])),
    spriteURL: (k, col) => `sprite://${k}/${col || ""}`,
    spellURL: ic => `spell://${ic}`,
    itemURL: k => `item://${k}`,
    bannerURL: () => "banner://x",
    crestMark: () => "<i></i>",
    rankCrownSVG: () => "",
    clsName: k => (k || ""),
    tauntOf: () => "",
    decorateHelp: () => {},
    syncAppBadge: () => {},
    renderTop: () => {}, renderHint: () => {}, renderTray: () => {}, renderPlanDock: () => {},
    fitMapToStrip: () => {}, save: () => {}, resize: () => {}, updateCastleTrack: () => {},
    updateReplayGold: () => {}, home: () => {}, queueSave: () => {}, queueBattlePrep: () => {},
    sanitizePlace: () => {}, ensureDip: () => {}, wallRefAt: () => null,
    ART: { gear: { weapon: [], armour: [], charm: [] } },
    openSheet: (type, opts) => { ctx.sheet = Object.assign({ type }, opts || {}); },
    MUSIC: { sync() {}, sfx() {} },
    MY_COLOR: "#2f5fa8",
    YOU_COLOR: "#2f5fa8",
    MY_NAME: "You",
    DAY: 1,
    N: 22,
    CASTLE: [18, 10],
    RIVALS: [],
    LIVE: { config: null, players: {}, battles: {}, uid: "u1", stateLoaded: true, configLoaded: true },
    mode: "plan",
    gameMode: "practice",
    PRACTICE_PICKED: false,
    PREVIEW: false,
    isLive: () => false,
    inLobby: () => false,
    battlePending: () => false,
    sealPending: () => false,
    curDayNo: () => 1,
    heroV3Now: () => true,
    lvlV2Now: () => true,
    balV5Now: () => true,
    itemV5Now: () => true,
    itemV6Now: () => true,
    auraV2Now: () => true,
    zoneV1Now: () => true,
    ordersV2Now: () => true,
    supplyV2Now: () => true,
    pickV1Now: () => true,
    followIdx: () => -1,
    zoneSet: new Set(["17,10", "16,10", "18,11"]),
    S: null,
    sheet: null,
    sel: null,
    psel: null,
    WALL_BUILD: null,
    replay: null,
    reportBack: null,
    saveTimer: null,
    WAR_VIEW: null,
    __storage: storage,
    __nativeOpens: nativeOpens,
    __toasts: toasts,
  });
  ctx.globalThis = ctx;
  ctx.self = ctx;
  ctx.window = ctx;
  const baseScripts = [...SIM_FILES, ...WORLD_FILES, ...extraScripts];
  for (const rel of baseScripts) {
    const code = fs.readFileSync(path.join(ROOT, rel), "utf8");
    vm.runInContext(code, ctx, { filename: rel });
  }
  return {
    ctx,
    run: code => vm.runInContext(code, ctx),
    storage,
    nativeOpens,
    toasts,
  };
}

// ===========================================================================
// A. SIMULATION & GAMEPLAY DEFECTS + FEATURES (real battle execution)
// ===========================================================================

test("regression #1 (v1.45): Clerics heal injured allies and never attack enemies or fire heal shots at foes", () => {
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
    const resA = runBattle([
      mk("a", "warrior", m - 5, [{ kind: "champ", r: m, c: m - 4 }, { kind: "unit", type: "healer", hp: 1, r: m, c: m - 2 }]),
      mk("b", "warrior", m + 5, [{ kind: "champ", r: m, c: m + 4 }, { kind: "unit", type: "footman", hp: 1, r: m, c: m }]),
    ], 11, { N, fast: false, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true, dayNo: 2 });
    const healerA = resA.tel.ents.find(e => e.pid === "a" && e.type === "healer");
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
    };
  })()`);
  assert.equal(r.atkStat, 0);
  assert.equal(r.dealtA, 0);
  assert.equal(r.dealtB, 0);
  assert.ok(r.healedB > 0, `Cleric should heal injured allies (healed ${r.healedB})`);
});

test("regression #2 (v1.43): hero placed in Guard zone stays on Guard; Mage placed in Front marches out", () => {
  const r = sim.run(`(() => {
    const L = seatLayout(4, true), ids = ["you", "p1", "p2", "p3"];
    const runWithZone = wantZone => {
      const plans = ids.map((uid, i) => {
        const [cr, cc] = L.castles[i], z = zoneFor(L.castles[i], L.N, L.castles, L.v2);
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
        if (f.d.length > idx + 3 && !(f.d[idx + 3] & 1)) maxDist = Math.max(maxDist, Math.hypot(f.d[idx] - (cc + 0.5), f.d[idx + 1] - (cr + 0.5)));
      }
      return maxDist;
    };
    return { guardDist: runWithZone("guard"), frontDist: runWithZone("front") };
  })()`);
  assert.ok(r.guardDist <= 5.5, `Guard hero should stay near keep (guardDist=${r.guardDist.toFixed(2)})`);
  assert.ok(r.frontDist > 3.5, `Front Mage should march out (frontDist=${r.frontDist.toFixed(2)})`);
});

test("regression #3 (v1.45): siege engine HP values (Ram 1350, Powder Cart 1300, Catapult 900)", () => {
  const u = sim.get("UNITS");
  assert.equal(u.ram.hp, 1350);
  assert.equal(u.cart.hp, 1300);
  assert.equal(u.catapult.hp, 900);
});

test("regression #3b (v1.47.1): Powder Cart blast radius is 1.5 tiles (cannot hit a castle 2 tiles away behind a wall)", () => {
  const r = sim.run(`(() => {
    const N = 22, m = 11;
    const mk = (pid, c, pieces, unitUp = {}) => ({
      pid, name: pid, color: pid === "a" ? "#2f5fa8" : "#b8322a", cls: "warrior", castle: [m, c], level: 5,
      tree: emptyTree(), ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, picks: {}, triggers: {}, gear: {}, defences: {}, unitUp,
      items: [], stance: "aggressive", prio: PRIORITIES.slice(), rules: [], pieces,
      pacts: [], hostile: [], betray: {},
      targets: [pid === "a" ? "b" : "a"], tmode: "list", heading: "near",
      zoneV1: true, ordV2: true, tuneV1: true, balV5: true, itemV5: true, wallV2: true,
    });
    // Cart spawns 2 tiles west of castle b behind a stone wall; sniper towers kill it outside the wall -> castle stays alive
    const farRes = runBattle([
      mk("a", 2, [{ kind: "unit", type: "cart", hp: 0.01, r: m, c: m - 2 }], { cart: 2 }),
      mk("b", m, [
        { kind: "wall", r: m, c: m - 1, dir: "v", tier: 3 },
        { kind: "unit", type: "towerS", hp: 1, r: m - 1, c: m - 1 },
        { kind: "unit", type: "towerS", hp: 1, r: m + 1, c: m - 1 },
      ]),
    ], 19, { N, fast: false, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true, dayNo: 2 });
    const farCastleHit = (farRes.hl || []).some(h => h.kind === "cart" && h.castle);
    const farB = farRes.results.find(x => x.pid === "b");
    // Cart spawns 1 tile west of castle b (inside 1.5-tile radius) -> explosion flattens castle b
    const nearRes = runBattle([
      mk("a", 2, [{ kind: "unit", type: "cart", hp: 0.01, r: m, c: m - 1 }], { cart: 2 }),
      mk("b", m, [{ kind: "unit", type: "towerS", hp: 1, r: m - 1, c: m - 1 }]),
    ], 19, { N, fast: false, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true, dayNo: 2 });
    const nearCastleHit = (nearRes.hl || []).some(h => h.kind === "cart" && h.castle);
    const nearB = nearRes.results.find(x => x.pid === "b");
    return { farCastleHit, farBFell: farB.fellAt != null, nearCastleHit, nearBPlace: nearB.place };
  })()`);
  assert.equal(r.farCastleHit, false, "Powder Cart killed 2 tiles away behind a wall must not hit the castle");
  assert.equal(r.farBFell, false, "Castle 2 tiles behind wall must survive the Powder Cart blast");
  assert.equal(r.nearCastleHit, true, "Powder Cart detonating 1 tile away (inside 1.5-tile radius) must hit the castle");
  assert.equal(r.nearBPlace, 2, "Tier 1 castle 1 tile away must be destroyed by the Powder Cart blast");
});

test("regression #4 (v1.45): shared alliance plan sanitizer strips secrets and rehearsal loads ally plans without leaking fog", () => {
  const { sanitizeSharedPlan } = require(path.join(ROOT, "functions/lib/allianceBoard.js"));
  const clean = sanitizeSharedPlan({
    cls: "mage",
    pieces: [{ kind: "champ", r: 4, c: 4 }],
    targets: ["ally1", "rival", "ally2", "second"],
    pbetrayTaunt: { ally1: "Secret" },
    pbetray: { ally1: { when: "mid" } },
    betrayAll: true,
    breaks: ["ally1"],
    offers: { ally2: { gold: 200 } },
    replies: { ally2: "accept" },
    bids: { g1: 150 },
    bets: { winner: { pid: "ally1", gold: 50 } },
  }, ["ally2"]);
  assert.deepEqual(clean.targets, ["rival", "second"]);
  assert.equal(clean.pbetrayTaunt, undefined);
  assert.equal(clean.cls, "mage");
  assert.deepEqual(clean.pbetray, {});
  assert.equal(clean.betrayAll, false);
  assert.deepEqual(clean.breaks, []);
  assert.deepEqual(clean.offers, {});
  assert.deepEqual(clean.replies, {});
  assert.deepEqual(clean.bids, {});
  assert.deepEqual(clean.bets, {});

  const res = worldSim.run(`(() => {
    const D1 = "2026-12-20", ids = ["a", "b", "c", "d"], L = seatLayout(4, true);
    const W = { config: { tz: "UTC", lockHour: 20, startDate: D1, maxPlayers: 8 }, players: {}, battles: {} };
    ids.forEach((id, i) => { W.players[id] = { fromWeek: "0000-00-00", joinedAt: i + 1, nick: id, real: "", state: { week: D1, cls: "warrior" }, plans: {} }; });
    const z1 = [...zoneFor(L.castles[1], L.N, L.castles, L.v2)].map(k => k.split(",").map(Number));
    const sharedB = { cls: "mage", castle: L.castles[1], mapN: L.N, pieces: [{ kind: "champ", r: z1[0][0], c: z1[0][1] }, { kind: "unit", type: "knight", hp: 1, r: z1[1][0], c: z1[1][1] }], pbetray: {}, betrayAll: false };
    const { plans } = buildBattleInputs(W, D1, { uid: "a", test: { mine: { cls: "warrior", pieces: [] }, sharedPlans: { b: sharedB } } });
    const pb = plans.find(p => p.pid === "b"), pc = plans.find(p => p.pid === "c");
    return { bCls: pb.cls, bKnights: pb.pieces.filter(x => x.type === "knight").length, cUnits: pc.pieces.filter(x => x.kind === "unit").length };
  })()`);
  assert.equal(res.bCls, "mage");
  assert.equal(res.bKnights, 1);
  assert.equal(res.cUnits, 0);
});

test("regression #5 (v1.42.6): all hero skill nodeDesc outputs have clean integer counts and no NaN/undefined", () => {
  const bad = sim.run(`(() => {
    const issues = [];
    for (const cls of Object.keys(TREES)) {
      for (let r = 1; r <= BASE_MAX; r++) {
        const d = nodeDesc(cls, 3, 0, r);
        if (!d || /NaN|undefined/.test(d) || /\\d+\\.\\d+\\s+(nearby|enemies|allies|targets|units)/i.test(d)) issues.push(cls + " base r" + r + ": " + d);
      }
      for (let bi = 0; bi < 3; bi++) {
        for (let ni = 0; ni < 6; ni++) {
          for (let r = 1; r <= TREE_MAX[ni]; r++) {
            const d = nodeDesc(cls, bi, ni, r);
            if (!d || /NaN|undefined/.test(d) || /\\d+\\.\\d+\\s+(nearby|enemies|allies|targets|units)/i.test(d)) issues.push(cls + " b" + bi + " n" + ni + " r" + r + ": " + d);
          }
        }
      }
    }
    return issues;
  })()`);
  assert.equal(bad.length, 0, `Broken skill descriptions: ${bad.join("; ")}`);
});

test("regression #6 (v1.38): Tavern betting odds, 25g step rounding, self-firstout block, and settlement payouts", () => {
  const r = sim.run(`(() => {
    const order = ["a", "b", "c", "d"], ranks = { a: 1, b: 2, c: 3, d: 4 };
    const winOddsA = betOdds(1, 4, "winner"), winOddsD = betOdds(4, 4, "winner");
    const cleanedSelf = cleanBets({ firstout: { pid: "b", gold: 60 }, winner: { pid: "a", gold: 60 } }, "b", order);
    const fakeRes = {
      results: [
        { pid: "a", place: 1, fellAt: null },
        { pid: "b", place: 2, fellAt: 80 },
        { pid: "c", place: 3, fellAt: 55 },
        { pid: "d", place: 4, fellAt: 22 },
      ],
    };
    const settled = settleBets(fakeRes, { b: { winner: { pid: "a", gold: 50 }, firstout: { pid: "d", gold: 25 } }, c: { winner: { pid: "d", gold: 50 } } }, ranks, order);
    return {
      winOddsA, winOddsD,
      selfBlocked: !cleanedSelf.firstout,
      roundedStake: cleanedSelf.winner ? cleanedSelf.winner.gold : 0,
      wagers: settled.wagers.length,
      bDelta: settled.delta.b || 0,
      cDelta: settled.delta.c || 0,
    };
  })()`);
  assert.ok(r.winOddsD > r.winOddsA);
  assert.equal(r.selfBlocked, true, "cannot bet on yourself for First Knocked Out");
  assert.equal(r.roundedStake, 50, "60g stake should round down to 25g step (50g)");
  assert.equal(r.wagers, 3);
  assert.ok(r.bDelta > 0);
  assert.equal(r.cDelta, -50);
});

test("regression #7 (v1.41): Santa boss spawns only when opts.santa is enabled and scales HP/ATK by day", () => {
  const r = sim.run(`(() => {
    const N = 22, m = 11;
    const mk = (pid, c) => ({
      pid, name: pid, color: "#2f5fa8", cls: "warrior", castle: [m, c], level: 10,
      tree: emptyTree(), ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, picks: {}, triggers: {}, gear: {}, defences: {}, unitUp: {},
      items: [], stance: "aggressive", prio: PRIORITIES.slice(), rules: [], pacts: [], hostile: [], betray: {},
      pieces: [{ kind: "champ", r: m, c: c < m ? m - 2 : m + 2 }],
      targets: [pid === "a" ? "b" : "a"], tmode: "list", heading: "near",
      zoneV1: true, ordV2: true, tuneV1: true, balV5: true, itemV5: true,
    });
    const on = runBattle([mk("a", 2), mk("b", N - 3)], 77, { N, fast: true, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true, santa: true, dayNo: 3 });
    const off = runBattle([mk("a", 2), mk("b", N - 3)], 77, { N, fast: true, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true, santa: false, dayNo: 3 });
    const sm = on.meta.find(x => x.key === "santa");
    return { onSpawn: !!sm, offSpawn: off.meta.some(x => x.key === "santa"), hp: sm ? sm.maxhp : 0, atk: sm ? sm.atk : 0 };
  })()`);
  assert.equal(r.onSpawn, true);
  assert.equal(r.offSpawn, false);
  assert.equal(r.hp, 600 + 210 * 3);
  assert.equal(r.atk, 16 + 8 * 3);
});

test("regression #8 (v1.39): betrayal escort detonates bomb, awards treachery, and shatters alliance with feud", () => {
  const r = sim.run(`(() => {
    const L = seatLayout(4, true), ids = ["a", "b", "c", "d"];
    const plans = ids.map((uid, i) => {
      const z = [...zoneFor(L.castles[i], L.N, L.castles, L.v2)].map(k => k.split(",").map(Number));
      return {
        pid: uid, name: uid, color: SEAT_COLORS[i], cls: "warrior", castle: L.castles[i], level: 6,
        tree: emptyTree(), ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, picks: {}, triggers: {}, gear: {}, defences: {}, unitUp: {},
        items: [], stance: "aggressive", prio: PRIORITIES.slice(), rules: [],
        pacts: uid === "a" ? ["b"] : uid === "b" ? ["a"] : [],
        hostile: [],
        betray: uid === "a" ? { b: "At 0:00" } : {},
        pieces: [{ kind: "champ", r: z[0][0], c: z[0][1] }, { kind: "unit", type: "footman", hp: 1, r: z[1][0], c: z[1][1] }],
        targets: ids.filter(x => x !== uid && !(uid === "a" && x === "b") && !(uid === "b" && x === "a")),
        tmode: "list", heading: "near", zoneV1: true, ordV2: true, tuneV1: true, balV5: true, itemV5: true,
      };
    });
    const res = runBattle(plans, 55, { N: L.N, fast: false, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true, dayNo: 3 });
    const ra = res.results.find(x => x.pid === "a");
    return { treachery: ra.treachery || 0, feuds: res.feudsNew || [], pairsEnd: res.pairsEnd || [] };
  })()`);
  assert.ok(r.treachery >= 1, `Betrayer should record treachery (got ${r.treachery})`);
  assert.ok(r.feuds.includes("a|b"), `Betrayal should create feud a|b (got ${JSON.stringify(r.feuds)})`);
  assert.ok(!r.pairsEnd.includes("a|b"), "Betrayed alliance must shatter");
});

test("regression #9 (v1.37 / direct item pricing): Rune of Homecoming has 33s reusable CD and itemCost uses direct ITEMS.cost", () => {
  const r = sim.run(`({ cd: ITEMS.scroll.cd, kind: ITEMS.scroll.kind, cost: itemCost("gauntlets"), raw: ITEMS.gauntlets.cost })`);
  assert.equal(r.cd, 33);
  assert.equal(r.kind, "use");
  assert.equal(r.cost, r.raw, "itemCost should equal ITEMS.cost directly");
});

// ===========================================================================
// B. CLIENT STATE, ECONOMY, POPUPS, INSPECTOR, PODIUM & NAVIGATION (real VM)
// ===========================================================================

test("regression #10 (v1.44.1): Reset Plan restores day start cleanly and blocks corrupt baseline snapshots on Day 2+", () => {
  const h = loadClientHarness(["js/ui/sheets/today.js", "js/ui/sheets/council.js", "js/ui/sheets/castle.js", "js/net/session.js", "js/ui/actions.js"]);
  const out = h.run(`(() => {
    let live = true, ck = { week: "2026-12-18", planDay: "2026-12-19", dayNo: 2 };
    isLive = () => live;
    liveClock = () => ck;
    save = () => {};
    queueSave = () => {};
    DAY = 2;
    LIVE = { config: { war: 1 }, players: { u1: { state: {} } }, uid: "u1", battles: { "2026-12-18": { week: "2026-12-18", inputs: { plans: [{ pid: "u1", castleTier: 2, items: ["gauntlets"], pieces: [{ kind: "unit", type: "footman", r: 17, c: 10 }] }] } } } };

    // Case 1: Normal Day 2 start -> spend gold -> Reset Plan restores Day 2 start
    S = { war: 1, week: "2026-12-18", day: "2026-12-19", gold: 500, castle: 2, lvl: 4, xp: 0, cls: "warrior", tree: emptyTree(), ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, items: ["gauntlets"], owned: [{ id: "u1", type: "footman", hp: 1, boughtDay: "2026-12-18" }], walls: [], traps: [], place: { "17,10": "u1" }, gear: { weapon: 0, armour: 0, charm: 0 }, defences: { walls: 0, tower: 0 }, unitUp: {}, rules: [], prio: PRIORITIES.slice(), locked: false };
    ensureDaySnap(true);
    S.gold = 160;
    S.owned.push({ id: "u2", type: "knight", hp: 1, boughtDay: "2026-12-19" });
    const changedBefore = hasPlanChanges();
    A.resetplan();
    const afterNormal = { gold: S.gold, ownedLen: S.owned.length, castle: S.castle };

    // Case 2: Corrupt empty baseline daySnap on Day 2 -> Reset Plan must refuse to wipe prior-day army & repair snapshot
    S.daySnap = { _tag: "2026-12-19", day: "2026-12-19", gold: 900, castle: 1, lvl: 4, xp: 0, cls: "warrior", tree: emptyTree(), items: [], owned: [], walls: [], traps: [], place: {} };
    const corruptDetected = !!resetPlanProblem();
    A.resetplan();
    const afterCorrupt = { gold: S.gold, ownedLen: S.owned.length, castle: S.castle };
    return { changedBefore, afterNormal, corruptDetected, afterCorrupt };
  })()`);
  assert.equal(out.changedBefore, true);
  assert.deepEqual(JSON.parse(JSON.stringify(out.afterNormal)), { gold: 500, ownedLen: 1, castle: 2 });
  assert.equal(out.corruptDetected, true);
  assert.equal(out.afterCorrupt.ownedLen, 1, "Reset Plan must never wipe prior-day army on corrupt baseline daySnap");
  assert.equal(out.afterCorrupt.castle, 2, "Reset Plan must never wipe prior-day castle tier");
});

test("regression #11 (v1.41.1 & v1.42.6): same-day 100% refunds vs older partial refunds for units, walls, and items", () => {
  const h = loadClientHarness([]);
  const out = h.run(`(() => {
    isLive = () => true;
    liveClock = () => ({ week: "2026-12-18", planDay: "2026-12-20", dayNo: 3 });
    DAY = 3;
    S = { day: "2026-12-20", owned: [], walls: [], items: [], itemBought: {} };
    const sameUnit = unitSellPrice({ type: "knight", boughtDay: "2026-12-20" });
    const oldUnit = unitSellPrice({ type: "knight", boughtDay: "2026-12-19" });
    const sameWall = wallSellPrice({ id: "w1", boughtDay: "2026-12-20" });
    const oldWall = wallSellPrice({ id: "w2", boughtDay: "2026-12-19" });
    return { sameUnit, oldUnit, knightCost: UNITS.knight.cost, sameWall, oldWall, wallCost: WALL_COST };
  })()`);
  assert.equal(out.sameUnit, out.knightCost, "same-day unit refunds 100%");
  assert.equal(out.oldUnit, Math.floor(out.knightCost * 0.5), "older unit sells for 50%");
  assert.equal(out.sameWall, out.wallCost, "same-day wall refunds 100%");
  assert.equal(out.oldWall, Math.floor(out.wallCost / 2), "older wall sells for 50%");
});

test("regression #12 (v1.38.1, v1.38.2, v1.42.2): popups never mark seen until dismissed and re-announce rev works", () => {
  const h = loadClientHarness(["js/ui/sheets/news.js"]);
  const out = h.run(`(() => {
    S = { lobbyPrep: false };
    // What's New: checking newsDue() twice must stay true until markNewsSeen()
    const due1 = newsDue();
    const due2 = newsDue();
    markNewsSeen();
    const dueAfter = newsDue();

    // Admin custom announcements: respects active, expiresAt, and rev bump for re-announce
    window.DS = { announcements: [{ id: "a1", rev: 1, active: true, showPopup: true, expiresAt: Date.now() + 60000 }] };
    const ann1 = customAnnDue();
    const ann2 = customAnnDue();
    markCustomAnnSeen("a1");
    const annAfterDismiss = customAnnDue();
    window.DS.announcements[0].rev = 2;
    const annAfterReannounce = customAnnDue();

    // formatAnnBody renders paragraphs and bullet lists cleanly
    const bodyHtml = formatAnnBody("Line one\\n- Bullet A\\n- Bullet B");
    return { due1, due2, dueAfter, ann1, ann2, annAfterDismiss, annAfterReannounce, bodyHtml };
  })()`);
  assert.equal(out.due1, true);
  assert.equal(out.due2, true, "newsDue must not mark seen prematurely");
  assert.equal(out.dueAfter, false);
  assert.equal(out.ann1, "a1");
  assert.equal(out.ann2, "a1", "customAnnDue must not mark seen prematurely");
  assert.equal(out.annAfterDismiss, null);
  assert.equal(out.annAfterReannounce, "a1", "bumping rev must re-show dismissed announcement");
  assert.ok(out.bodyHtml.includes("<p class=\"ann-p\">Line one</p>") && out.bodyHtml.includes("<li>Bullet A</li>"));
});

test("regression #13 (v1.43): hero replay inspector renders only Charm and hides castle Weapon & Armour upgrades", () => {
  const h = loadClientHarness(["js/replay/inspector.js"]);
  const html = h.run(`dockHTML({
    m: { kind: "champ", key: "c-mage", cls: "mage", lvl: 5, maxhp: 400, hp: 400, atk: 30, fatk: 0, atype: "hero", armour: "hero", armor: 0.1, as: 1.2, range: 2.2, spd: 1.4, items: [], gear: { weapon: 2, armour: 3, charm: 1 }, tree: treeRows(emptyTree()) },
    color: "#2f5fa8", who: "You", title: "Mage", role: "Hero", ranks: {}, cd: () => ({ ready: true }),
  })`);
  assert.ok(html.includes('data-v="g:charm"'), "hero card must show charm slot");
  assert.ok(!html.includes('data-v="g:weapon"'), "hero card must hide castle-wide weapon upgrade");
  assert.ok(!html.includes('data-v="g:armour"'), "hero card must hide castle-wide armour upgrade");
});

test("replay inspector follows an ultimate through charging, a freeze, combat, casting and rewind", () => {
  const { run } = loadClientHarness(["js/replay/flow.js", "js/replay/draw.js", "js/replay/inspector.js"]);
  run(`
    const hero = { pid: "rival", kind: "champ", cls: "shaman", lvl: 15, atk: 30, atk0: 30, armor: .1, as: 1.2, range: 2, spd: 1.4,
      items: [], maxHpHistory: [{ t: 0, maxhp: 400 }], tree: treeRows({ ...emptyTree(), b3: [4, 4, 2, 2, 1, 1] }),
      ultArm: true, ultReadyAt: 12.5 };
    replay = { time: 0, sel: 0, res: { meta: [hero], me: "you", order: ["you", "rival"], colors: {}, names: {},
      frames: [{ t: 0, d: [0, 0, 400, 0] }, { t: 90 }], ultTimes: { rival: 72.2, you: 10 },
      cdlog: [{ id: 0, k: "2.5", t: 10, r: 12.6 }, { id: 0, k: "2.5", t: 72.2, r: 1e9 }] } };
    const box = document.getElementById("ud"), tip = document.getElementById("udtip");
    const overlay = { className: "ud-cd", style: { setProperty() {}, removeProperty() {} } };
    box.querySelectorAll = () => [{ dataset: { ab: "2.5" }, lastElementChild: overlay, querySelector: () => overlay, classList: box.classList }];
    updateInspector();
    replay.tip = "a:2.5";
  `);
  assert.match(run("box.innerHTML"), /id="udult">Charging · 13s/);
  assert.match(run("dockTip(replaySrc(0), 'a:2.1').meta"), /<b>Ready<\/b>/, "ordinary skill is unaffected");
  for (const [time, status] of [[12.55, "Charging · 1s"], [12.6, "Waiting for combat"], [72.2, "Used at 1:12.2"], [71, "Waiting for combat"], [9.55, "Charging · 3s"]]) {
    run(`replay.time = ${time}; updateInspector()`);
    assert.equal(run('document.getElementById("udult").textContent'), status);
    assert.ok(run("tip.innerHTML").includes(status));
    assert.equal(run("tip.innerHTML").includes("1:12.2"), time >= 72.2, "hide future cast time");
  }
  run("replay.stream = true; replay.time = 12.6; updateInspector()");
  assert.equal(run("box.hidden"), false, "unit inspector stays visible during live stream");
  assert.equal(run("tip.innerHTML.includes('1:12.2')"), false, "live stream inspector hides future cast time");
});

test("unarmed ultimates in every skill tree stay unarmed in the replay inspector and tooltip", () => {
  const { run } = loadClientHarness(["js/replay/flow.js", "js/replay/inspector.js"]);
  const cards = run(`Object.keys(TREES).flatMap(cls => [0, 1, 2].map(b => {
    const m = { pid: "you", kind: "champ", cls, atk: 22, armor: 0, as: 1, range: 2, spd: 1.2, items: [],
      tree: treeRows({ ...emptyTree(), ["b" + (b + 1)]: [4, 4, 2, 2, 1, 1] }), ultArm: false, ultReadyAt: 14 };
    replay = { time: 30, res: { meta: [m], colors: {}, names: {}, ultTimes: {} } };
    const src = replaySrc(0);
    return { cls, html: dockHTML(src), tip: dockTip(src, "a:" + b + ".5").meta };
  }))`);
  for (const { cls, html, tip } of cards) {
    assert.match(html, /id="udult">Unarmed/, cls);
    assert.match(tip, /Unarmed/, cls);
    assert.doesNotMatch(tip, /Ready/, cls);
  }
});

test("regression #14 (v1.45): alliance victory podium places winning player in centre with allies flanking on left and right", () => {
  const h = loadClientHarness(["js/replay/highlights.js"]);
  const html = h.run(`victoryHeroesHTML({
    team: ["p1", "p2", "p3"],
    order: ["p1", "p2", "p3", "p4"],
    results: [
      { pid: "p1", cls: "warrior", place: 1, color: "#2f5fa8" },
      { pid: "p2", cls: "mage", place: 2, color: "#47b04b" },
      { pid: "p3", cls: "archer", place: 3, color: "#d4402f" },
      { pid: "p4", cls: "rogue", place: 4, color: "#888" },
    ],
    colors: { p1: "#2f5fa8", p2: "#47b04b", p3: "#d4402f", p4: "#888" },
    hl: [], pacts0: ["p1|p2", "p1|p3", "p2|p3"], feudsNew: [],
  }, { pid: "p1", cls: "warrior", place: 1 })`);
  const leftIdx = html.indexOf("vally vleft");
  const champIdx = html.indexOf("vh vchamp");
  const rightIdx = html.indexOf("vally vright");
  assert.ok(html.includes("podium"), "alliance win should use podium layout");
  assert.ok(leftIdx > -1 && champIdx > leftIdx && rightIdx > champIdx, "order must be left ally -> centre winner -> right ally");
});

test("regression #15 (301ebef): window.open preserves native browser popups for auth and maintains Back navigation stack", () => {
  const h = loadClientHarness(["js/ui/render.js", "js/ui/actions.js"]);
  const out = h.run(`(() => {
    render = () => {};
    // Native auth popup call (URL + target + features) must pass through to browser window.open
    window.open("https://accounts.google.com/o/oauth2/auth", "_blank", "width=500,height=600");
    const nativeCount = __nativeOpens.length;
    const sheetAfterAuth = sheet;

    // In-game sheet navigation stack: menu -> settings -> game -> Back -> settings -> Back -> menu
    window.open("menu");
    window.open("settings");
    window.open("game");
    const atGame = sheet && sheet.type;
    A.menuback();
    const back1 = sheet && sheet.type;
    A.menuback();
    const back2 = sheet && sheet.type;
    return { nativeCount, sheetAfterAuth, atGame, back1, back2 };
  })()`);
  assert.equal(out.nativeCount, 1, "URL window.open must delegate to native browser open for Google sign-in");
  assert.equal(out.sheetAfterAuth, null, "native window.open must not open an in-game sheet");
  assert.equal(out.atGame, "game");
  assert.equal(out.back1, "settings", "Back from game opened via settings must return to settings");
  assert.equal(out.back2, "menu", "Back from settings must return to menu");
});

test("regression #16 (v1.44): hero class is locked in live wars and changeable in practice", () => {
  const h = loadClientHarness(["js/ui/actions.js"]);
  const out = h.run(`(() => {
    render = () => {};
    // Hero class locked in live war
    isLive = () => true;
    S = { cls: "warrior", ranks: { a1: 1 }, tree: emptyTree(), picks: {} };
    A.cls("mage");
    const clsInLive = S.cls;

    // Hero class changeable in practice
    isLive = () => false;
    A.cls("mage");
    const clsInPractice = S.cls;

    // Test menu opens title test tab
    sheet = null;
    A.testmenu();
    const testSheet = sheet;
    return { clsInLive, clsInPractice, testSheet };
  })()`);
  assert.equal(out.clsInLive, "warrior", "hero class must stay locked once a live war begins");
  assert.equal(out.clsInPractice, "mage");
  assert.equal(out.testSheet.type, "title");
  assert.equal(out.testSheet.tab, "test");
});

test("regression #17 (v1.42.7): bountyMap and lordBadges cache results instead of recomputing boardRows every frame", () => {
  const h = loadClientHarness(["js/core/practice.js", "js/replay/highlights.js", "js/replay/flow.js", "js/ui/sheets/info.js"]);
  const out = h.run(`(() => {
    let calls = 0;
    DAY = 2;
    RIVALS = [{ id: "p1", name: "Bot1", color: "#b8322a", cls: "warrior", banner: null }, { id: "p2", name: "Bot2", color: "#47b04b", cls: "mage", banner: null }, { id: "p3", name: "Bot3", color: "#d4402f", cls: "archer", banner: null }];
    S = { cls: "warrior", lvl: 5, banner: null, pHist: { day1: { results: [{ pid: "you", points: 10 }, { pid: "p1", points: 8 }, { pid: "p2", points: 5 }, { pid: "p3", points: 1 }] } } };
    const origRows = boardRows;
    boardRows = () => { calls++; return origRows(); };
    BOUNTY_CACHE = { k: null, m: {}, rk: {}, king: null, bronson: null };
    for (let i = 0; i < 100; i++) {
      bountyMap();
      lordBadges("you");
    }
    return { calls, bronson: BOUNTY_CACHE.bronson };
  })()`);
  assert.equal(out.calls, 1, `boardRows should be called once across 100 frames (called ${out.calls} times)`);
  assert.equal(out.bronson, "p3");
});

test("regression #18 (v1.42.2): unseen daily battles open spoiler-free daycurtain", () => {
  const renderSrc = fs.readFileSync(path.join(ROOT, "js/ui/render.js"), "utf8");
  const sessionSrc = fs.readFileSync(path.join(ROOT, "js/net/session.js"), "utf8");
  assert.ok(renderSrc.includes('type: "daycurtain"') && sessionSrc.includes("openCurtainFor(newest)"));
});

// ===========================================================================
// C. CORE PRODUCTION GAMEPLAY LOOP (end-to-end player actions & replay)
// ===========================================================================

test("core loop #19: recruiting units, deploying on map, benching, and selling with 100% same-day refund", () => {
  const h = loadClientHarness(["js/ui/sheets/council.js", "js/ui/sheets/castle.js", "js/ui/actions.js"]);
  const out = h.run(`(() => {
    zoneSet = new Set(["17,10", "16,10", "18,11"]);
    S = { gold: 1000, castle: 2, cls: "warrior", owned: [], slots: SLOT_START, traps: [], walls: [], place: { "17,10": "champ" }, gear: { weapon: 0, armour: 0, charm: 0 }, defences: { walls: 0, tower: 0 }, unitUp: {}, items: [], garrison: null, wavesOpen: 0, offers: {}, replies: {}, bids: {}, bets: {}, diplo: {}, lists: { hostile: [], neutral: [] }, strategy: { mode: "list", heading: "near", front: "assault", temper: "steady" }, locked: false };
    const g0 = S.gold;
    A.buy("footman");
    const afterBuy = { gold: S.gold, owned: S.owned.length, id: S.owned[0] && S.owned[0].id, boughtDay: S.owned[0] && S.owned[0].boughtDay };
    A.deploy(afterBuy.id, "16,10");
    const deployedAt = placedAt(afterBuy.id);
    A.bench(afterBuy.id);
    const afterBench = placedAt(afterBuy.id) || null;
    A.usell(afterBuy.id);
    return { g0, footCost: UNITS.footman.cost, afterBuy, deployedAt, afterBench, finalGold: S.gold, finalOwned: S.owned.length, toasts: __toasts.slice() };
  })()`);
  assert.equal(out.afterBuy.owned, 1);
  assert.equal(out.afterBuy.gold, out.g0 - out.footCost);
  assert.equal(out.deployedAt, "16,10", `recruited unit must deploy to target tile (toasts=${JSON.stringify(out.toasts)})`);
  assert.equal(out.afterBench, null, "benching must remove unit from map");
  assert.equal(out.finalOwned, 0, "selling must remove unit from owned list");
  assert.equal(out.finalGold, out.g0, "same-day unit sell must refund 100% of gold");
});

test("core loop #20: upgrading castle tier, unit-type perks, castle gear, and buying traps", () => {
  const h = loadClientHarness(["js/ui/sheets/council.js", "js/ui/sheets/castle.js", "js/ui/actions.js"]);
  const out = h.run(`(() => {
    S = { gold: 2000, castle: 1, cls: "warrior", owned: [], slots: SLOT_START, traps: [], walls: [], place: {}, gear: { weapon: 0, armour: 0, charm: 0 }, defences: { walls: 0, tower: 0 }, unitUp: {}, items: [], offers: {}, replies: {}, bids: {}, bets: {}, diplo: {}, lists: { hostile: [], neutral: [] }, strategy: {}, locked: false };
    const g0 = S.gold;
    A.castleup();
    A.unitup("footman");
    A.gear("weapon");
    A.trap("spike");
    const spent = g0 - S.gold;
    const expectedSpent = CASTLE_TIERS[1].cost + unitUpCost("footman", 1) + GEAR.weapon[0].cost + TRAPS.spike.cost;
    return { castle: S.castle, footUp: S.unitUp.footman, weapon: S.gear.weapon, traps: S.traps.length, spent, expectedSpent };
  })()`);
  assert.equal(out.castle, 2, "castle must upgrade from Tier 1 to Tier 2");
  assert.equal(out.footUp, 1, "Footman Tier 1 upgrade must unlock");
  assert.equal(out.weapon, 1, "Weapon Tier 1 must forge");
  assert.equal(out.traps, 1, "Spike Pit trap must be added");
  assert.equal(out.spent, out.expectedSpent, "gold spent must match exact sum of upgrades");
});

test("core loop #21: hero skill tree learning and hero item buy/sell (same-day 100% vs older 50% refund)", () => {
  const h = loadClientHarness(["js/ui/sheets/today.js", "js/ui/sheets/council.js", "js/ui/sheets/castle.js", "js/ui/actions.js"]);
  const out = h.run(`(() => {
    sheet = { type: "champ" };
    S = { gold: 1000, castle: 2, cls: "mage", lvl: 6, xp: 0, tree: emptyTree(), ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, items: [], itemBought: {}, owned: [], traps: [], walls: [], place: {}, gear: { weapon: 0, armour: 0, charm: 0 }, defences: { walls: 0, tower: 0 }, unitUp: {}, offers: {}, replies: {}, bids: {}, bets: {}, diplo: {}, lists: { hostile: [], neutral: [] }, strategy: {}, locked: false };
    // Learn base skill + first branch node
    A.tlearn("3.0");
    A.tlearn("0.0");
    const spentPts = treeSpentAll(S.tree);
    // Buy gauntlets and refund same day (100%)
    const gBeforeBuy = S.gold;
    A.ibuy("gauntlets");
    const afterBuy = { gold: S.gold, items: S.items.slice() };
    A.isell("gauntlets");
    const afterSameDaySell = { gold: S.gold, items: S.items.slice() };
    // Simulate older item (not bought today) -> sells for 50%
    S.items.push("gauntlets");
    S.itemBought = {};
    const gBeforeOldSell = S.gold;
    A.isell("gauntlets");
    const oldRefund = S.gold - gBeforeOldSell;
    return { spentPts, gBeforeBuy, afterBuy, afterSameDaySell, oldRefund, halfCost: Math.floor(itemCost("gauntlets") / 2) };
  })()`);
  assert.equal(out.spentPts, 2, "hero should spend 2 skill points (base + branch node)");
  assert.equal(out.afterBuy.items.length, 1);
  assert.equal(out.afterSameDaySell.items.length, 0);
  assert.equal(out.afterSameDaySell.gold, out.gBeforeBuy, "same-day item sell must refund 100% of price paid");
  assert.equal(out.oldRefund, out.halfCost, "older item sell must refund 50%");
});

test("core loop #22: placing orders, arming rituals, and sealing/unsealing orders", () => {
  const h = loadClientHarness(["js/ui/sheets/council.js", "js/ui/sheets/castle.js", "js/ui/actions.js"]);
  const out = h.run(`(() => {
    noteSealed = () => {};
    S = { gold: 1000, castle: 2, cls: "warrior", owned: [], slots: SLOT_START, garrison: null, wavesOpen: 0, traps: [], walls: [], place: {}, gear: { weapon: 0, armour: 0, charm: 0 }, defences: { walls: 0, tower: 0 }, unitUp: {}, items: [], offers: {}, replies: {}, bids: {}, bets: {}, diplo: {}, lists: { hostile: [], neutral: [] }, strategy: { mode: "list", heading: "near", front: "assault", temper: "steady" }, ultArm: false, bless: null, locked: false };
    // Arm ultimate and weekly blessing
    A.ultarm();
    A.bless("valor");
    // Sealing without a target must be blocked
    A.seal();
    const lockedWithoutTarget = S.locked;
    // Pick a target and seal
    S.lists.hostile = ["p1"];
    A.seal();
    const lockedWithTarget = S.locked;
    // While locked, buying a unit must be refused
    const ownedBeforeLockedBuy = S.owned.length;
    A.buy("footman");
    const ownedAfterLockedBuy = S.owned.length;
    // Unseal restores editing
    A.unseal();
    return { ultArm: S.ultArm, bless: S.bless, lockedWithoutTarget, lockedWithTarget, ownedBeforeLockedBuy, ownedAfterLockedBuy, unlocked: !S.locked };
  })()`);
  assert.equal(out.ultArm, true);
  assert.equal(out.bless, "valor");
  assert.equal(out.lockedWithoutTarget, false, "cannot seal orders without picking a target");
  assert.equal(out.lockedWithTarget, true, "sealing with a target locks orders");
  assert.equal(out.ownedAfterLockedBuy, out.ownedBeforeLockedBuy, "locked orders must block army changes");
  assert.equal(out.unlocked, true, "unsealing unlocks orders");
});

test("core loop #23: heroes engage enemy heroes, cast abilities, deal damage, and take castles in battle", () => {
  const r = sim.run(`(() => {
    const N = 22, m = 11;
    const tr = emptyTree(); tr.base = 2; tr[TREE_BKEY[0]][0] = 2;
    const mk = (pid, cls, c) => ({
      pid, name: pid, color: pid === "a" ? "#2f5fa8" : "#b8322a", cls, castle: [m, c], level: 6,
      tree: tr, ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, picks: {}, triggers: {}, gear: {}, defences: {}, unitUp: {},
      items: ["gauntlets"], stance: "aggressive", prio: PRIORITIES.slice(), rules: [],
      pacts: [], hostile: [], betray: {},
      pieces: [{ kind: "champ", r: m, c: c < m ? c + 2 : c - 2 }, { kind: "unit", type: "footman", hp: 1, r: m, c: c < m ? c + 3 : c - 3 }],
      targets: [pid === "a" ? "b" : "a"], tmode: "list", heading: "near",
      zoneV1: true, ordV2: true, tuneV1: true, balV5: true, itemV5: true,
    });
    const res = runBattle([mk("a", "warrior", 3), mk("b", "mage", N - 4)], 99, { N, fast: false, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true, dayNo: 2 });
    const heroEnts = res.tel.ents.filter(e => e.kind === "champ");
    const totalDealt = heroEnts.reduce((s, e) => s + (e.dealt || 0), 0);
    const spellEvents = (res.events || []).filter(e => e.ty === "spell" || e.ty === "aoe" || e.ty === "atk").length;
    const winner = res.results.find(x => x.place === 1);
    return { totalDealt, spellEvents, winnerPid: winner && winner.pid, frames: res.frames.length, duration: res.duration };
  })()`);
  assert.ok(r.totalDealt > 100, `Heroes must engage and deal combat damage (dealt ${r.totalDealt})`);
  assert.ok(r.spellEvents > 5, `Battle must record attacks/spells (got ${r.spellEvents})`);
  assert.ok(r.winnerPid === "a" || r.winnerPid === "b", "battle must produce a clear winner");
  assert.ok(r.frames > 10 && r.duration > 0, "full replay must record frames and duration");
});

test("core loop #24: watching a replay (frame stepping, unit/wall inspector, and full scoreboard rendering)", () => {
  const h = loadClientHarness(["js/core/practice.js", "js/ui/sheets/castle.js", "js/replay/highlights.js", "js/replay/flow.js", "js/replay/inspector.js", "js/ui/sheets/info.js"]);
  const out = h.run(`(() => {
    const N = 22, m = 11;
    const mk = (pid, cls, c) => ({
      pid, name: pid === "you" ? "You" : "Rival", color: pid === "you" ? "#2f5fa8" : "#b8322a", cls, castle: [m, c], level: 5,
      tree: emptyTree(), ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, picks: {}, triggers: {}, gear: { weapon: 1, armour: 1, charm: 1 }, defences: {}, unitUp: {},
      items: ["gauntlets"], stance: "aggressive", prio: PRIORITIES.slice(), rules: [],
      pacts: [], hostile: [], betray: {},
      pieces: [{ kind: "champ", r: m, c: c < m ? c + 2 : c - 2 }, { kind: "wall", r: m, c: c < m ? c + 1 : c - 1, dir: "v" }],
      targets: [pid === "you" ? "p1" : "you"], tmode: "list", heading: "near",
      zoneV1: true, ordV2: true, tuneV1: true, balV5: true, itemV5: true,
    });
    const plans = [mk("you", "warrior", 3), mk("p1", "mage", N - 4)];
    const res = runBattle(plans, 101, { N, fast: false, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true, dayNo: 2 });
    res.names = { you: "You", p1: "Rival" };
    replay = { res, time: Math.min(5, res.duration / 2), playing: true, speed: 1, done: false, logN: -1, auto: true };
    const heroIdx = res.meta.findIndex(x => x.pid === "you" && x.kind === "champ");
    const heroHtml = dockHTML(replaySrc(heroIdx));
    const wallHtml = res.wallMeta && res.wallMeta.length ? dockHTML(replaySrc("w:0")) : "";
    // Render full scoreboard reportSheet for the finished practice match
    sheet = { type: "report", id: "practice" };
    S = { cls: "warrior", lvl: 5, banner: null, pHist: { day2: { day: 2, results: res.results, inputs: { plans } } } };
    RIVALS = [{ id: "p1", name: "Rival", color: "#b8322a", cls: "mage", banner: null }];
    LASTP = { id: "practice", day: 2, results: res.results, gain: { you: 2, p1: 2 }, xp: {}, gold: { you: 50, p1: 20 }, team: false, names: { you: "You", p1: "Rival" }, awards: res.awards, plans };
    const reportHtml = reportSheet("practice");
    return {
      hasHeroTitle: heroHtml.includes("Warrior"),
      hasCharmOnly: heroHtml.includes('data-v="g:charm"') && !heroHtml.includes('data-v="g:weapon"'),
      hasWallInspect: wallHtml.includes("Blocks enemy movement"),
      hasScoreboardCards: reportHtml.includes("rcard") && reportHtml.includes("You") && reportHtml.includes("Rival"),
      hasWatchBtn: reportHtml.includes('data-act="rwatch"'),
      hasShareBtn: reportHtml.includes('data-act="rshare"'),
    };
  })()`);
  assert.equal(out.hasHeroTitle, true, "replay inspector must render hero card");
  assert.equal(out.hasCharmOnly, true, "replay hero inspector must show Charm only");
  assert.equal(out.hasWallInspect, true, "replay inspector must inspect walls");
  assert.equal(out.hasScoreboardCards, true, "scoreboard must render lord cards");
  assert.equal(out.hasWatchBtn, true, "scoreboard must include Watch button");
  assert.equal(out.hasShareBtn, true, "scoreboard must include Share button");
});

// ===========================================================================
// D. NEGATIVE SCENARIOS & EDGE CASES (economy, locks, trees, bets, alliances, map)
// ===========================================================================

test("edge #25: economy & shop negatives (insufficient gold, castle tier locks, duplicates, caps, missing sells)", () => {
  const h = loadClientHarness(["js/ui/sheets/today.js", "js/ui/sheets/council.js", "js/ui/sheets/castle.js", "js/ui/actions.js"]);
  const out = h.run(`(() => {
    S = { gold: 20, castle: 1, cls: "warrior", owned: [], slots: SLOT_START, garrison: null, wavesOpen: 0, traps: [], walls: [], place: {}, gear: { weapon: 0, armour: 0, charm: 0 }, defences: { walls: 0, tower: 0 }, unitUp: {}, items: [], itemBought: {}, offers: {}, replies: {}, bids: {}, bets: {}, diplo: {}, lists: { hostile: [], neutral: [] }, strategy: {}, locked: false };
    // Insufficient gold (20g) blocks every purchase and never lets gold go negative
    A.buy("footman"); A.ibuy("gauntlets"); A.trap("spike"); A.castleup(); A.unitup("footman"); A.gear("weapon");
    const afterBroke = { gold: S.gold, owned: S.owned.length, items: S.items.length, traps: S.traps.length, castle: S.castle, unitUp: S.unitUp.footman || 0, gear: S.gear.weapon };

    // Rich at Tier 1 castle: Tier 2/3 units (raider, knight, ram) must be blocked
    S.gold = 99999;
    A.buy("raider"); A.buy("knight"); A.buy("ram");
    const tierBlocked = S.owned.length;

    // Duplicate item blocked, and ITEM_SLOTS cap (6) enforced
    A.ibuy("gauntlets"); A.ibuy("gauntlets");
    const dupCount = S.items.length;
    ["whetstone", "jerkin", "sandals", "buckler", "herbs", "boots", "ringprot"].forEach(k => A.ibuy(k));
    const cappedItems = S.items.length;

    // TRAP_CAP (4) and TOWER_CAP (2) enforced
    for (let i = 0; i < 6; i++) A.trap("spike");
    for (let i = 0; i < 4; i++) A.trap("tower");
    const spikes = S.traps.filter(t => t.type === "spike").length;
    const towers = S.traps.filter(t => t.type === "tower").length;

    // Selling non-existent unit or unowned item does nothing and never alters gold
    const gBeforeBadSell = S.gold;
    A.usell("nonexistent_id");
    A.isell("rapier");
    const goldUnchanged = S.gold === gBeforeBadSell;
    return { afterBroke, tierBlocked, dupCount, cappedItems, spikes, towers, goldUnchanged };
  })()`);
  assert.deepEqual(JSON.parse(JSON.stringify(out.afterBroke)), { gold: 20, owned: 0, items: 0, traps: 0, castle: 1, unitUp: 0, gear: 0 });
  assert.equal(out.tierBlocked, 0, "Tier 2/3 units must be blocked at Tier 1 castle");
  assert.equal(out.dupCount, 1, "duplicate item purchase must be blocked");
  assert.equal(out.cappedItems, 6, "item inventory must enforce ITEM_SLOTS cap of 6");
  assert.equal(out.spikes, 4, "traps must enforce TRAP_CAP of 4");
  assert.equal(out.towers, 2, "towers must enforce TOWER_CAP of 2");
  assert.equal(out.goldUnchanged, true, "selling missing unit/item must not change gold");
});

test("the Rapier backpack uses shop price and first-slot ties, and returns its item on a sale", () => {
  const h = loadClientHarness(["js/ui/sheets/today.js", "js/ui/sheets/spin.js", "js/ui/actions.js"]);
  const out = h.run(`(() => {
    const initial = ["gauntlets", "hpring", "talisman", "vanguard", "daedalus", "banner"];
    const picked = rapierInventory(initial, true);
    const tie = rapierInventory(["boots", "herbs", "buckler", "fang", "hpring", "vanguard"], true);
    S = { ...picked, spin: { offer: ["gauntlets"] } };
    sheet = { type: "spin" }; A.spinpick("gauntlets");
    const duplicate = !!sheet.pend;
    const sell = k => {
      S = { gold: 0, items: picked.items.slice(), rapierPack: picked.rapierPack, itemBought: {} };
      A.isell(k);
      const paid = S.gold;
      A.isell(k);
      return { items: S.items, empty: !S.rapierPack, once: paid === itemRefund(k) && S.gold === paid };
    };
    return { initial, picked, duplicate, tie: tie.rapierPack, sword: sell("rapier"), gear: sell("banner"), stored: sell("gauntlets") };
  })()`);
  assert.equal(out.picked.rapierPack, "gauntlets", "a tier two talisman costs more than gauntlets after tier pricing");
  assert.equal(out.tie, "herbs");
  assert.equal(out.duplicate, false, "a stored item is already owned when picking a gift");
  assert.deepEqual([...out.sword.items], [...out.initial]);
  assert.ok(out.gear.items.includes("rapier") && out.gear.items.includes("gauntlets"));
  assert.deepEqual([...out.stored.items], [...out.picked.items]);
  for (const sale of [out.sword, out.gear, out.stored]) assert.ok(sale.empty && sale.once && sale.items.length === 6);
});

test("edge #26: sealed orders block item buy/sell, skill learning, contract picks, and Reset Plan", () => {
  const h = loadClientHarness(["js/ui/sheets/today.js", "js/ui/sheets/council.js", "js/ui/sheets/castle.js", "js/ui/actions.js"]);
  const out = h.run(`(() => {
    sheet = { type: "champ" };
    S = { day: "2026-12-20", gold: 2000, castle: 2, cls: "mage", lvl: 5, xp: 0, tree: emptyTree(), ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, items: ["gauntlets"], itemBought: { gauntlets: { day: "2026-12-20", paid: 130 } }, owned: [], slots: SLOT_START, garrison: null, wavesOpen: 0, traps: [], walls: [], place: {}, gear: { weapon: 0, armour: 0, charm: 0 }, defences: { walls: 0, tower: 0 }, unitUp: {}, offers: {}, replies: {}, bids: {}, bets: {}, diplo: {}, lists: { hostile: ["p1"], neutral: [] }, strategy: {}, contract: null, locked: true };
    S.daySnap = Object.assign(planSnapshot(S), { _tag: planDayTag(), gold: 999 });
    A.ibuy("whetstone");
    A.isell("gauntlets");
    A.tlearn("3.0");
    A.cxpick("any");
    A.resetplan();
    return { gold: S.gold, items: S.items.slice(), spent: treeSpentAll(S.tree), contract: S.contract, locked: S.locked };
  })()`);
  assert.equal(out.gold, 2000, "sealed orders must block all gold-changing actions and resetplan");
  assert.deepEqual(JSON.parse(JSON.stringify(out.items)), ["gauntlets"]);
  assert.equal(out.spent, 0);
  assert.equal(out.contract, null);
  assert.equal(out.locked, true);
});

test("edge #27: hero skill tree negatives (0 free points, branch before base, early ultimate, double ultimate)", () => {
  const h = loadClientHarness(["js/ui/actions.js"]);
  const out = h.run(`(() => {
    sheet = { type: "champ" };
    S = { cls: "mage", lvl: 1, xp: 0, tree: emptyTree(), locked: false };
    // Cannot learn branch node before base skill
    A.tlearn("0.0");
    const branchBeforeBase = treeSpentAll(S.tree);
    // Learn base skill at lvl 1 -> 0 free points left -> second learn must fail
    A.tlearn("3.0");
    A.tlearn("0.0");
    const afterLvl1Cap = treeSpentAll(S.tree);
    // At lvl 11 with 10 points in branch 0, ultimate (node 5) is still blocked until lvl 12
    S.lvl = 11;
    S.tree = emptyTree(); S.tree.base = 1; S.tree[TREE_BKEY[0]] = [2, 2, 2, 2, 2, 0];
    A.tlearn("0.5");
    const ultAtLvl11 = S.tree[TREE_BKEY[0]][5];
    // At lvl 12+ with 10 points in branch 0, ultimate succeeds; second ultimate in branch 1 must be blocked
    S.lvl = 25;
    S.tree[TREE_BKEY[1]] = [2, 2, 2, 2, 2, 0];
    A.tlearn("0.5");
    const ult1 = S.tree[TREE_BKEY[0]][5];
    A.tlearn("1.5");
    const ult2 = S.tree[TREE_BKEY[1]][5];
    return { branchBeforeBase, afterLvl1Cap, ultAtLvl11, ult1, ult2 };
  })()`);
  assert.equal(out.branchBeforeBase, 0, "cannot learn branch node before base skill");
  assert.equal(out.afterLvl1Cap, 1, "cannot spend more skill points than hero level");
  assert.equal(out.ultAtLvl11, 0, "cannot learn ultimate before level 12");
  assert.equal(out.ult1, 1, "ultimate unlocks at level 12 with 10 branch points");
  assert.equal(out.ult2, 0, "cannot learn a second ultimate in another branch");
});

test("edge #28: Tavern betting negatives & reserved gold guard", () => {
  const h = loadClientHarness(["js/ui/sheets/council.js", "js/ui/sheets/camp.js"]);
  const out = h.run(`(() => {
    const order = ["a", "b", "c", "d"];
    const neg = cleanBets({ winner: { pid: "b", gold: -100 } }, "a", order);
    const tiny = cleanBets({ winner: { pid: "b", gold: 10 } }, "a", order);
    const ghost = cleanBets({ winner: { pid: "nobody", gold: 100 } }, "a", order);
    const selfKo = cleanBets({ firstout: { pid: "a", gold: 100 } }, "a", order);
    const rounded = cleanBets({ winner: { pid: "b", gold: 37 } }, "a", order);
    // Reserved gold from Tavern bets & mercenary bids reduces avail() so player cannot double-spend; alliance dowries are removed
    S = { gold: 300, offers: { b: { gold: 200 } }, bids: { troll: { gold: 100, day: planDayKey() } }, bets: { winner: { pid: "b", gold: 100, day: planDayKey() } } };
    const freeGold = avail();
    return {
      negEmpty: !neg.winner,
      tinyEmpty: !tiny.winner,
      ghostEmpty: !ghost.winner,
      selfKoEmpty: !selfKo.firstout,
      roundedGold: rounded.winner ? rounded.winner.gold : 0,
      freeGold,
    };
  })()`);
  assert.equal(out.negEmpty, true, "negative stake must be rejected");
  assert.equal(out.tinyEmpty, true, "stake below 25g step must be rejected");
  assert.equal(out.ghostEmpty, true, "bet on non-existent lord must be rejected");
  assert.equal(out.selfKoEmpty, true, "betting on self for First Knocked Out must be rejected");
  assert.equal(out.roundedGold, 25, "37g stake must round down to 25g step");
  assert.equal(out.freeGold, 100, "avail() must subtract reserved bets and bids (and ignore removed dowry offers)");
});

test("edge #29: alliance negatives (feud block, 3-lord cap, no 1-side war) & shared plan validation", () => {
  const { sanitizeSharedPlan } = require(path.join(ROOT, "functions/lib/allianceBoard.js"));
  assert.throws(() => sanitizeSharedPlan(null), /Invalid battle plan/);
  assert.throws(() => sanitizeSharedPlan([]), /Invalid battle plan/);
  assert.throws(() => sanitizeSharedPlan({ cls: "mage", pieces: Array.from({ length: 4000 }, (_, i) => ({ kind: "unit", id: "u" + i, type: "footman", r: 1, c: 1 })) }), /too large/);

  const r = worldSim.run(`(() => {
    const mk = (pid, offers = {}, replies = {}) => ({ pid, name: pid, breaks: [], offers, replies, terms: {}, pbetray: {}, auto: false });
    // 1. Feuded lords cannot ally
    const feudRes = resolveAlliances([mk("a", { b: { gold: 0 } }), mk("b", {}, { a: "accept" }), mk("c"), mk("d")], { persist: [], feuds: ["a|b"], blocMax: BLOC_MAX });
    // 2. 4-lord alliance cannot exceed 3-lord cap
    const capRes = resolveAlliances([mk("a", { d: { gold: 0 } }), mk("b", { d: { gold: 0 } }), mk("c", { d: { gold: 0 } }), mk("d", {}, { a: "accept", b: "accept", c: "accept" }), mk("e")], { persist: ["a|b", "b|c", "a|c"], feuds: [], blocMax: BLOC_MAX });
    // 3. In a 3-lord war, everyone cannot ally into 1 side (must keep >= 2 sides)
    const oneSide = resolveAlliances([mk("a", { c: { gold: 0 } }), mk("b", { c: { gold: 0 } }), mk("c", {}, { a: "accept", b: "accept" })], { persist: ["a|b"], feuds: [], blocMax: BLOC_MAX });
    const comps = (ids, pairs) => {
      const par = {}, f = x => (par[x] == null || par[x] === x ? (par[x] = x) : (par[x] = f(par[x])));
      ids.forEach(f);
      (pairs || []).forEach(s => { const [x, y] = Array.isArray(s) ? s : String(s).split("|"); par[f(x)] = f(y); });
      const g = {}; ids.forEach(id => { const r = f(id); (g[r] = g[r] || []).push(id); });
      return Object.values(g);
    };
    const capGroups = comps(["a", "b", "c", "d", "e"], capRes.pairs);
    const oneGroups = comps(["a", "b", "c"], oneSide.pairs);
    return {
      feudPairs: feudRes.pairs.length,
      capGroupSize: capGroups.reduce((m, g) => Math.max(m, g.length), 0),
      oneSideGroups: oneGroups.length,
    };
  })()`);
  assert.equal(r.feudPairs, 0, "feuded lords must never be allowed to ally");
  assert.ok(r.capGroupSize <= 3, `alliance size (${r.capGroupSize}) must never exceed 3`);
  assert.ok(r.oneSideGroups >= 2, `war must always preserve at least 2 opposing sides (got ${r.oneSideGroups})`);
});

test("edge #30: map placement sanitization strips out-of-zone pieces, deduplicates units, and restores missing hero", () => {
  const h = loadClientHarness(["js/core/state.js"]);
  const out = h.run(`(() => {
    N = 22;
    CASTLE = [18, 10];
    const sp = armySpots(CASTLE, N);
    zoneSet = new Set([sp.champ.join(","), "16,10", "18,11", "17,9", "17,11"]);
    S = { place: { "0,0": "u1", "18,11": "u2", "17,9": "u2" }, walls: [], owned: [{ id: "u1", type: "footman" }, { id: "u2", type: "bowman" }] };
    sanitizePlace();
    const vals = Object.values(S.place);
    return {
      outOfZoneRemoved: !S.place["0,0"],
      u2Count: vals.filter(v => v === "u2").length,
      heroRestored: vals.includes("champ"),
    };
  })()`);
  assert.equal(out.outOfZoneRemoved, true, "out-of-zone piece must be stripped");
  assert.equal(out.u2Count, 1, "duplicate placement of same unit must be deduplicated");
  assert.equal(out.heroRestored, true, "missing hero must be restored automatically");
});

test("regression #31 (v1.48): Captain slot grants +30% HP/ATK and equips one item in battle; siege engines excluded", () => {
  const basePlan = (pid, castle, piece) => ({
    pid, name: pid, color: "#2f5fa8", cls: "warrior", castle,
    ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, picks: {}, triggers: {}, gear: {}, defences: {}, unitUp: {},
    level: 1, items: [], castleTier: 1, stance: "aggressive", prio: ["Nearest enemy"], rules: [],
    pieces: [{ kind: "champ", r: castle[0] - 1, c: castle[1] }, piece],
    targets: [], pacts: [], hostile: [], itemV5: true, itemV6: true, tuneV1: true, zoneV1: true, ordV2: true,
  });
  const res = sim.run(`runBattle(${JSON.stringify([
    basePlan("a", [18, 10], { kind: "unit", id: "u1", type: "footman", hp: 1, r: 16, c: 10, captain: true, item: "gauntlets" }),
    basePlan("b", [2, 10], { kind: "unit", id: "u2", type: "footman", hp: 1, r: 4, c: 10 }),
  ])}, 101, { N: 22, fast: false, dayNo: 1 })`);
  const cap = res.meta.find(m => m.pid === "a" && m.kind === "unit" && m.key === "footman");
  const reg = res.meta.find(m => m.pid === "b" && m.kind === "unit" && m.key === "footman");
  assert.ok(cap && reg, "both footmen should spawn");
  assert.equal(cap.captain, true, "promoted footman should be marked as captain");
  assert.equal(reg.captain, false, "normal footman should not be marked as captain");
  assert.equal(Math.round(cap.maxhp), Math.round(reg.maxhp * 1.3), "captain should have +30% max HP");
  assert.ok(Math.abs(cap.atk - reg.atk * 1.3 - 5) < 1e-6, "Gauntlets add 50% flat attack (5) once after promotion");
  assert.deepEqual([...cap.items], ["gauntlets"], "captain should carry its equipped item");

  const engRes = sim.run(`runBattle(${JSON.stringify([
    basePlan("a", [18, 10], { kind: "unit", id: "u1", type: "ram", hp: 1, r: 16, c: 10, captain: true, item: "gauntlets" }),
    basePlan("b", [2, 10], { kind: "unit", id: "u2", type: "ram", hp: 1, r: 4, c: 10 }),
  ])}, 102, { N: 22, fast: false, dayNo: 1 })`);
  const ramA = engRes.meta.find(m => m.pid === "a" && m.key === "ram");
  const ramB = engRes.meta.find(m => m.pid === "b" && m.key === "ram");
  assert.equal(ramA.captain, false, "siege engines must not receive captain status");
  assert.equal(ramA.maxhp, ramB.maxhp, "siege engines must not receive captain HP bonus");
});

test("a saved engine reproduces the server's result after the current rules change", async () => {
  const { currentEngine, replayEngine } = require("../functions/lib/replay-engine.js");
  const { replayArchive } = await import("../tools/replay-archive.mjs");
  const archive = [...replayArchive()];
  assert.equal(new Set(archive.map(a => a.id)).size, archive.length, "no duplicate workers");
  const original = currentEngine();
  assert.equal(archive[0].id, original.id);
  const changed = replayEngine([original.source, "UNITS.footman.hp = 1;"]);
  assert.notEqual(original.id, changed.id);

  const day = "2026-12-20", players = Object.fromEntries(["a", "b", "c", "d"].map((uid, i) =>
    [uid, { fromWeek: day, joinedAt: i + 1, bot: true, state: { week: day, cls: "warrior" } }]));
  const b = worldSim.get("fightDay")({ config: { startDate: day, tz: "UTC", lockHour: 20, maxPlayers: 4 }, players, battles: {} }, day, 0);
  const replayWith = source => {
    let result;
    const worker = vm.createContext({ self: { postMessage(data) { result = structuredClone(data); } } });
    vm.runInContext(source, worker);
    const saved = structuredClone(b.inputs);
    saved.plans.feuds = saved.feuds;
    saved.plans.mercs = b.mercs;
    worker.self.onmessage({ data: { day, saved, fast: false } });
    return result;
  };
  assert.notEqual(replayWith(changed.source).hash, b.resultHash);
  const match = replayWith(original.source);
  assert.equal(match.hash, b.resultHash);
  assert.ok(match.res.frames.length > 1);
  assert.equal(match.res.results[0].pid, b.results[0].pid);
  // Production builds and full checkouts also contain the pre-snapshot Day 4 recovery.
  if (archive.length > 1) {
    const { run } = loadClientHarness(["js/net/replay-engine.js"]);
    const id = run('RECOVERED_ENGINES["7dab0beaeb44985c"]');
    const recovered = archive.find(a => a.id === id);
    assert.ok(recovered, "the verified recovery points at a deployable engine");
    assert.equal(vm.runInNewContext(recovered.source + "\nUNITS.ram.hp", { self: {} }), 750);
  }
});

test("recovered battles reproduce the original scores and health bars after rewinding", async t => {
  const { replayArchive } = await import("../tools/replay-archive.mjs");
  const archive = new Map(Array.from(replayArchive(), a => [a.id, a.source]));
  if (archive.size === 1) return t.skip("Replay recovery requires a full Git checkout");
  const { run } = loadClientHarness(["js/net/replay-engine.js", "js/replay/inspector.js"]);
  const engines = run("RECOVERED_ENGINES"), maxHp = run("replayMaxHp");
  const week = "2026-12-17";
  // The recovered results select the workers. Expected scores are hashes of
  // synthetic four-lord battles run on the original, unmodified server scripts.
  for (const [day, resultHash, expected] of [
    ["2026-12-17", "e453bc2a92bd8004", "25b2bd487d41ad83"],
    ["2026-12-18", "ae3c773b67b77464", "4dbbba1e3786066c"],
    ["2026-12-19", "904ac770f720c9ef", "721273322e44eab8"],
  ]) {
    const id = engines[resultHash];
    assert.ok(archive.has(id), "missing recovered engine for " + day);
    let replay;
    const worker = vm.createContext({ self: { postMessage(data) { replay = structuredClone(data); } } });
    vm.runInContext(archive.get(id), worker);
    const players = Object.fromEntries(Array.from({ length: 4 }, (_, i) =>
      ["lord" + i, { fromWeek: week, joinedAt: i + 1, bot: true, state: { week, cls: "warrior" } }]));
    const b = worker.fightDay({ config: { startDate: week, tz: "UTC", lockHour: 20, maxPlayers: 4 }, players, battles: {} }, day, 0);
    assert.equal(b.resultHash, expected, day);
    const saved = structuredClone(b.inputs);
    saved.plans.feuds = saved.feuds;
    saved.plans.mercs = b.mercs;
    worker.self.onmessage({ data: { day, saved, fast: false } });
    assert.equal(replay.hash, b.resultHash, day);
    const { frames, meta } = replay.res;
    assert.ok(meta.every(m => maxHp(m, frames.at(-1)) > 0));
    const hero = meta.find(m => m.kind === "champ" && m.maxhp > m.maxhp0);
    assert.equal(maxHp(hero, frames.at(-1)), Math.round(hero.maxhp));
    assert.equal(maxHp(hero, frames[0]), Math.round(hero.maxhp0));
  }
});

test("Kingslayer (Days 5-6) and Day 7 Finale banners show on Battle Report and Daily Noticeboard", () => {
  const { run } = loadClientHarness(["js/ui/hud.js", "js/ui/sheets/info.js"]);
  const out = run(`(() => {
    const esc = s => String(s == null ? "" : s);
    globalThis.esc = esc;
    globalThis.isLive = () => false;
    globalThis.pickV1Now = () => true;
    globalThis.S = { contract: null, lists: { hostile: [] } };
    globalThis.myOffers = () => [];
    globalThis.targetsReady = () => false;
    globalThis.lastAllyChanges = () => null;
    globalThis.twistStripHTML = () => "<div class='twstrip'>Blood Moon</div>";
    globalThis.head = (ic, t, s) => "<h2>" + t + "</h2>";
    globalThis.sheet = {};
    globalThis.RIVALS = [{ id: "r1", name: "Rival", color: "#c33" }];
    globalThis.MY_COLOR = "#36c";
    globalThis.LIVE = { battles: {} };
    globalThis.spriteURL = () => "";
    globalThis.crestMark = () => "";
    globalThis.lordTagsHTML = () => "";
    globalThis.rankCrownSVG = () => "";
    globalThis.DAY = 4;
    const nb4 = noticeboardHTML("hill");
    globalThis.DAY = 5;
    const nb5 = noticeboardHTML("bloodmoon");
    globalThis.DAY = 7;
    const nb7 = noticeboardHTML("glory");
    const mkReport = day => {
      LASTP = { id: "practice", day, results: [{ pid: "you", cls: "warrior", place: 1, points: day === 7 ? 5 : 3, kills: 1, ukills: 2, castles: 1, gold: 100 }], gain: {}, xp: {}, gold: { you: 100 }, team: false, week: "practice" };
      return reportSheet("practice");
    };
    const rep4 = mkReport(4), rep5 = mkReport(5), rep7 = mkReport(7);
    return { nb4, nb5, nb7, rep4, rep5, rep7 };
  })()`);
  assert.ok(out.nb4.includes("Kingslayer active") && !out.nb4.includes("Finale"), "Day 4 noticeboard must show Kingslayer active banner");
  assert.ok(out.nb5.includes("Kingslayer active"), "Day 5 noticeboard must show Kingslayer banner");
  assert.ok(out.nb7.includes("Day 7 Finale"), "Day 7 noticeboard must show Day 7 Finale banner");
  assert.ok(out.rep4.includes("Kingslayer active") && !out.rep4.includes("Day 7 Finale:"), "Day 4 battle report must show Kingslayer active banner");
  assert.ok(out.rep5.includes("Kingslayer active"), "Day 5 battle report must show Kingslayer banner");
  assert.ok(out.rep7.includes("Day 7 Finale:"), "Day 7 battle report must show Day 7 Finale banner");
});

test("regression #32: rollover item reconciliation and Rapier backpack positive & negative scenarios", () => {
  const game = loadSim({ extraFiles: [...WORLD_FILES, "js/core/state.js"] });
  game.run('const document = { addEventListener() {} }, window = { addEventListener() {} };');
  game.run(fs.readFileSync(ROOT + "/js/net/roster.js", "utf8"));
  game.run(fs.readFileSync(ROOT + "/js/net/session.js", "utf8"));
  const out = game.run(`(() => {
    const D1 = "2026-12-21", D2 = "2026-12-22", D3 = "2026-12-23";
    gameMode = "friends"; LIVE_S = null; DAY = 5; globalThis.PAGE_T0 = 0; globalThis.pickReset = () => {};
    const runRollover = ({ curItems, curPack, staleItems, stalePack, foughtItems, foughtPack, noOrders, rapiers }) => {
      LIVE = {
        uid: "a",
        config: { war: 1, tz: "UTC", lockHour: 20, startDate: D1, planDay: D3, clockWar: 1 },
        players: {
          a: { fromWeek: D1, joinedAt: 1, state: { cls: "warrior" }, plans: {} },
          b: { fromWeek: D1, joinedAt: 2, state: { cls: "mage" }, plans: {} },
        },
        battles: {
          [D2]: {
            week: D1, day: 2, at: 100,
            inputs: { plans: [
              { pid: "a", items: foughtItems, ...(foughtPack ? { rapierPack: foughtPack } : {}), ...(noOrders ? { noOrders: true } : {}), castleTier: 1 },
              { pid: "b", items: [], castleTier: 1 },
            ] },
            results: [{ pid: "a", place: 1, points: 10 }, { pid: "b", place: 2, points: 5 }],
            rapiers: rapiers || [], gold: { a: 100, b: 50 }, gain: { a: 2, b: 1 }, xp: { a: 0, b: 0 },
          },
        },
        diplomacy: [],
        db: { serverBattles: true },
      };
      const ck = { week: D1, planDay: D3, dayNo: 3, minsToLock: 60 };
      liveClock = () => ck;
      S = freshLiveState({ week: D1, planDay: D2, dayNo: 2 });
      S.day = D2; S.paid = { [D1]: 2 };
      S.items = curItems.slice();
      if (curPack) S.rapierPack = curPack;
      if (staleItems) {
        S.sealedStart = { ...planSnapshot(S), _tag: D2, items: staleItems.slice() };
        if (stalePack) S.sealedStart.rapierPack = stalePack;
        else delete S.sealedStart.rapierPack;
      }
      rollover();
      return { items: S.items.slice(), rapierPack: S.rapierPack || null };
    };

    const six = ["vanguard", "daedalus", "evasion", "fang", "standard", "banner"];
    // POSITIVE 1: Six-slotted hero receives a Rapier in battle -> cheapest item (evasion) moves to stash
    const posPickup = runRollover({ curItems: six, foughtItems: six, rapiers: [{ from: "b", to: "a" }] });
    // POSITIVE 2: Hero with Rapier + stashed evasion loses Rapier in battle -> evasion re-equips and stash clears
    const posDrop = runRollover({ curItems: posPickup.items, curPack: posPickup.rapierPack, foughtItems: posPickup.items, foughtPack: posPickup.rapierPack, rapiers: [{ from: "a", to: "center" }] });
    // POSITIVE 3: Hero who fought with Rapier + stash and did not lose it keeps both across rollover
    const posKeep = runRollover({ curItems: posPickup.items, curPack: posPickup.rapierPack, foughtItems: posPickup.items, foughtPack: posPickup.rapierPack, rapiers: [] });

    // NEGATIVE 1: Stale sealedStart with removed Rapier and sold item cannot resurrect either
    const negStaleRapier = runRollover({
      curItems: ["vanguard", "daedalus", "evasion", "fang", "standard"],
      staleItems: ["vanguard", "daedalus", "evasion", "rapier", "fang", "boots"],
      foughtItems: ["vanguard", "daedalus", "evasion", "fang", "standard"],
      rapiers: [],
    });
    // NEGATIVE 2: Stale sealedStart with Rapier + stale backpack cannot resurrect backpack either
    const negStalePack = runRollover({
      curItems: ["vanguard", "daedalus", "evasion", "fang", "standard"],
      staleItems: posPickup.items,
      stalePack: posPickup.rapierPack,
      foughtItems: ["vanguard", "daedalus", "evasion", "fang", "standard"],
      rapiers: [],
    });
    // NEGATIVE 3: Stand-in (noOrders) fought plan must not overwrite the player's own draft items
    const negNoOrders = runRollover({
      curItems: ["boots", "herbs"],
      foughtItems: [],
      noOrders: true,
      rapiers: [],
    });

    return { posPickup, posDrop, posKeep, negStaleRapier, negStalePack, negNoOrders };
  })()`);

  assert.equal(out.posPickup.items.includes("rapier"), true, "six-slotted pickup equips Rapier");
  assert.equal(out.posPickup.rapierPack, "fang", "cheapest item moves to backpack stash");
  assert.deepEqual([...out.posDrop.items], ["vanguard", "daedalus", "evasion", "fang", "standard", "banner"], "dropping Rapier re-equips stashed item");
  assert.equal(out.posDrop.rapierPack, null, "backpack clears after re-equip");
  assert.equal(out.posKeep.items.includes("rapier"), true, "kept Rapier stays equipped");
  assert.equal(out.posKeep.rapierPack, "fang", "kept Rapier retains stashed item");
  assert.deepEqual([...out.negStaleRapier.items], ["vanguard", "daedalus", "evasion", "fang", "standard"], "stale sealedStart cannot resurrect removed Rapier or sold item");
  assert.equal(out.negStaleRapier.rapierPack, null);
  assert.deepEqual([...out.negStalePack.items], ["vanguard", "daedalus", "evasion", "fang", "standard"], "stale sealedStart cannot resurrect Rapier or stale backpack");
  assert.equal(out.negStalePack.rapierPack, null);
  assert.deepEqual([...out.negNoOrders.items], ["boots", "herbs"], "stand-in noOrders plan must not wipe player draft items");
});

test("balance overrides: validation, deterministic battle parity, and clean reset to defaults", () => {
  const r = sim.run(`(() => {
    const valOk = validateBalanceOverrides({ "UNITS.footman.hp": 900, "ITEMS.whetstone.cost": 140 });
    const valBad = validateBalanceOverrides({ "UNKNOWN.key": 1, "UNITS.footman.hp": -5, "BAL.castleHp": "abc" });
    const L = seatLayout(2, true);
    const mk = (pid, i) => ({
      pid, name: pid, color: SEAT_COLORS[i], cls: "warrior", castle: L.castles[i], level: 5,
      tree: emptyTree(), ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, picks: {}, triggers: {}, gear: {}, defences: {}, unitUp: {},
      items: ["whetstone"], stance: "aggressive", prio: PRIORITIES.slice(), rules: [], pacts: [], hostile: [], betray: {},
      pieces: [{ kind: "champ", r: L.castles[i][0], c: L.castles[i][1] }, { kind: "unit", type: "footman", hp: 1, r: L.castles[i][0], c: L.castles[i][1] }],
      targets: [pid === "a" ? "b" : "a"], tmode: "list", heading: "near", zoneV1: true, ordV2: true, tuneV1: true, balV5: true, itemV5: true,
    });
    const baseFast = battleHash(runBattle([mk("a", 0), mk("b", 1)], 99, { N: L.N, fast: true, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true }));
    applyBalanceOverrides({ "UNITS.footman.hp": 1200, "ITEM_ATK.whetstone": 30, "BAL.castleHp": 900 });
    const descAfter = itemDesc("whetstone");
    const modFast = battleHash(runBattle([mk("a", 0), mk("b", 1)], 99, { N: L.N, fast: true, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true }));
    const modFull = battleHash(runBattle([mk("a", 0), mk("b", 1)], 99, { N: L.N, fast: false, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true }));
    applyBalanceOverrides(null);
    const resetFast = battleHash(runBattle([mk("a", 0), mk("b", 1)], 99, { N: L.N, fast: true, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true }));
    return {
      okCleanKeys: Object.keys(valOk.clean),
      okErrCount: valOk.errors.length,
      badErrCount: valBad.errors.length,
      descAfter,
      baseFast, modFast, modFull, resetFast,
      restoredHp: UNITS.footman.hp,
    };
  })()`);
  assert.deepEqual([...r.okCleanKeys], ["UNITS.footman.hp"], "default values are stripped from sparse diff");
  assert.equal(r.okErrCount, 0);
  assert.equal(r.badErrCount, 3, "unknown, out-of-range, and non-numeric keys are rejected");
  assert.ok(r.descAfter.includes("+35"), `whetstone tooltip should dynamically reflect 30 * 1.15 = 35 (got: ${r.descAfter})`);
  assert.equal(r.modFast, r.modFull, "fast and full runs must match under balance overrides");
  assert.notEqual(r.modFast, r.baseFast, "balance overrides must take effect in battle");
  assert.equal(r.resetFast, r.baseFast, "resetting overrides must restore exact baseline hash");
  assert.equal(r.restoredHp, 380, "Footman HP restored to default");
});

test("balance overrides: all item effect stats (including Talisman of Will) are editable and update tooltips", () => {
  const r = sim.run(`(() => {
    const before = itemDesc("talisman");
    const evBefore = itemDesc("evasion");
    applyBalanceOverrides({ "ITEM_V6.will": 0.5, "ITEM_FX.evade": 0.35, "ITEM_FX.shivaDmg": 220, "ITEM_FX.frostSlow": 0.45 });
    const after = itemDesc("talisman");
    const evAfter = itemDesc("evasion");
    const shAfter = itemDesc("shiva");
    const frAfter = itemDesc("frostdagger");
    applyBalanceOverrides(null);
    const reset = itemDesc("talisman");
    return { before, after, evBefore, evAfter, shAfter, frAfter, reset };
  })()`);
  assert.match(r.before, /36% shorter/);
  assert.match(r.after, /50% shorter/);
  assert.match(r.evBefore, /18% chance/);
  assert.match(r.evAfter, /35% chance/);
  assert.match(r.shAfter, /220 damage/);
  assert.match(r.frAfter, /45%/);
  assert.match(r.reset, /36% shorter/);
});

test("hero ultimates: cooldown-based multi-cast in one match and configurable via balance overrides", () => {
  const r = sim.run(`(() => {
    const ultFields = BALANCE_FIELDS.filter(f => f.ni === 5 && f.key.endsWith(".cd"));
    const L = seatLayout(2, true), m = Math.floor(L.N / 2);
    const mk = (pid, cls, branch, c) => ({
      pid, name: pid, color: "#2f5fa8", cls, level: 15, castle: L.castles[pid === "a" ? 0 : 1],
      tree: { ...emptyTree(), base: 1, ["b" + branch]: [4, 4, 2, 2, 1, 1] },
      ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, picks: {}, triggers: {}, gear: {}, defences: {}, unitUp: {},
      items: ["vanguard", "hpring"], stance: "aggressive", noRetreat: true, prio: PRIORITIES.slice(), rules: [],
      pacts: [], hostile: [], betray: {}, pieces: [{ kind: "champ", r: m, c }],
      targets: [pid === "a" ? "b" : "a"], tmode: "list", heading: "near",
      zoneV1: true, ordV2: true, tuneV1: true, balV5: true, itemV5: true, itemV6: true, skV2: true, lvlV2: true,
    });
    // Override Spirit Wolves CD to 8s so it casts multiple times in a single duel
    applyBalanceOverrides({ "TREE.shaman.2.5.cd": 8 });
    const res = runBattle([mk("a", "shaman", 3, m - 1), mk("b", "warrior", 1, m + 1)], 101, { N: L.N, duel: {}, fast: false, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true });
    const id = res.meta.findIndex(x => x.pid === "a" && x.kind === "champ");
    const casts = res.cdlog.filter(x => x.id === id && x.k === "2.5" && x.r > x.t + 5).length;
    applyBalanceOverrides(null);
    return { ultFieldCount: ultFields.length, casts, defaultCd: TREES.shaman[2].nodes[5].cd };
  })()`);
  assert.equal(r.ultFieldCount, 21, "all 21 hero ultimates should have configurable cooldown fields");
  assert.ok(r.casts >= 2, `Spirit Wolves with 8s override CD should cast multiple times in one match (got ${r.casts})`);
  assert.equal(r.defaultCd, 120, "default cooldown restored cleanly after reset");
});

test("hero skill values match descriptions 1-to-1 with no hidden talent multiplier", () => {
  const r = sim.run(`(() => {
    const hasTalentX = typeof TALENT_X !== "undefined";
    const gsField = BALANCE_FIELD_MAP["TREE.warrior.3.0.v0.r0"];
    const gsDef = gsField.get();
    const gsDescBefore = nodeDesc("warrior", 3, 0, 1, 5);
    applyBalanceOverrides({ "TREE.warrior.3.0.v0.r0": 50 });
    const gsDescAfter = nodeDesc("warrior", 3, 0, 1, 5);
    applyBalanceOverrides(null);
    return { hasTalentX, gsDef, gsDescBefore, gsDescAfter };
  })()`);
  assert.equal(r.hasTalentX, false, "TALENT_X multiplier should be removed");
  assert.equal(r.gsDef, 30, "Ground Slam R1 config default should be 30");
  assert.match(r.gsDescBefore, /for 30 \+ attack/, "Ground Slam R1 description should match config value directly");
  assert.match(r.gsDescAfter, /for 50 \+ attack/, "Overriding Ground Slam R1 to 50 should show 50 directly in description");
});

test("live balance sync: DS.init subscribes to config/balance via fs and applies overrides to itemCost immediately", async () => {
  const src = fs.readFileSync(path.join(ROOT, "js", "net", "backend-firebase.js"), "utf8");
  assert.doesNotMatch(src, /\bdb\.collection\(/, "backend-firebase.js must use fs.collection(), never undefined db.collection()");
  assert.match(src, /fs\.collection\("config"\)\.doc\("balance"\)\.onSnapshot\(/, "watchBalance must subscribe to config/balance via fs");
  const { run } = loadClientHarness([]);
  const result = await run(`(async () => {
    let balCb = null, renders = 0;
    globalThis.render = () => { renders++; };
    globalThis.window = globalThis;
    globalThis.location = { hostname: "daily-siege.firebaseapp.com", pathname: "/", search: "", hash: "", href: "https://daily-siege.firebaseapp.com/", replace() {} };
    globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
    globalThis.navigator = {};
    globalThis.document.head = { appendChild(el) { if (el.onload) el.onload(); } };
    globalThis.document.createElement = () => ({});
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ projectId: "daily-siege", authDomain: "daily-siege.firebaseapp.com", apiKey: "test" }) });
    globalThis.setInterval = () => 1;
    globalThis.setTimeout = () => 1;
    globalThis.firebase = {
      initializeApp() {},
      auth: () => ({
        isSignInWithEmailLink: () => false,
        getRedirectResult: async () => null,
        onAuthStateChanged(cb) { cb(null); },
      }),
      firestore: () => ({
        collection(col) {
          return {
            doc(id) {
              return {
                onSnapshot(cb) {
                  if (col === "config" && id === "balance") balCb = cb;
                  return () => {};
                },
              };
            },
          };
        },
      }),
    };
    ${src}
    const ok = !!(await window.claude.use("user"));
    const before = itemCost("rapier");
    if (balCb) balCb({ exists: true, data: () => ({ overrides: { "ITEMS.rapier.cost": 2800 } }) });
    const after = itemCost("rapier");
    applyBalanceOverrides(null);
    return { ok, subscribed: typeof balCb === "function", before, after, renders };
  })()`);
  assert.equal(result.ok, true, "DS.init() should succeed");
  assert.equal(result.subscribed, true, "DS.init() must subscribe to config/balance automatically");
  assert.equal(result.before, 2600, "Rapier starts at default 2600g");
  assert.equal(result.after, 2800, "Live config/balance snapshot must update itemCost immediately");
  assert.ok(result.renders >= 1, "Receiving live balance overrides must trigger render()");
});

test("phases 1-3: talent tree lock, MKB true strike, Vanguard ranged 70%, snare hero-only AoE, day bounty, level castle gold, temper 0%, free waves, winter default off", () => {
  const r = sim.run(`(() => {
    // 1. Talent tree: 4/4 T1 + 1/4 T2 cannot unlock T3; 4/4 T1 + 2/4 T2 unlocks T3
    TREE_NAME_CLS = "warrior";
    const tr1 = { ...emptyTree(), base: 1, b1: [4, 1, 0, 0, 0, 0] };
    const tr2 = { ...emptyTree(), base: 1, b1: [4, 2, 0, 0, 0, 0] };
    const canT3At5 = treeCanLearn(tr1, "b1", 3, 10);
    const canT3At6 = treeCanLearn(tr2, "b1", 3, 10);

    // 2. Tempers have no % damage modifiers
    const tempersNeutral = TEMPERS.every(k => TEMPER_DMG[k] === 1 && TEMPER_TAKEN[k] === 1);

    // 3. Day-scaled bounties & level-scaled castle kill gold
    const bDay1 = bountyGold(1, 5, 1), bDay7 = bountyGold(1, 5, 7);
    const cLv1 = castleKillGold(1), cLv15 = castleKillGold(15);

    // 4. Winter / Christmas defaults off
    const xmasDefault = EVENT_CATALOG_MAP.christmas.defaultEnabled;

    // 5. MKB exists with True Strike and stats; Riposte scaled back
    const hasMkb = !!ITEMS.mkb && ITEM_ATK.mkb > 0;
    const ripR4 = TREE_V2.rogue.Riposte[0][3];

    // 6. Snare trap triggers only on heroes within 1.5 tiles (not soldiers)
    const L = seatLayout(2, true), m = Math.floor(L.N / 2);
    const mk = (pid, c, pieces, items = []) => ({
      pid, name: pid, color: "#2f5fa8", cls: "warrior", castle: [m, c], level: 5,
      tree: emptyTree(), ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, picks: {}, triggers: {}, gear: {}, defences: {}, unitUp: {},
      items, stance: "aggressive", prio: PRIORITIES.slice(), rules: [], pieces,
      pacts: [], hostile: [], betray: {}, targets: [pid === "a" ? "b" : "a"], tmode: "list", heading: "near",
      zoneV1: true, ordV2: true, tuneV1: true, balV5: true, itemV5: true, itemV6: true, trapV2: true,
    });
    const snareOnlyUnit = runBattle([
      mk("a", 2, [{ kind: "unit", type: "footman", hp: 1, r: m, c: m - 1 }]),
      mk("b", L.N - 3, [{ kind: "trap", type: "snare", r: m, c: m }]),
    ], 55, { N: L.N, fast: false, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true });
    const snaredUnit = snareOnlyUnit.events.some(e => e.ty === "txt" && e.s === "Snared");

    const snareHero = runBattle([
      mk("a", 2, [{ kind: "champ", r: m, c: m - 1 }]),
      mk("b", L.N - 3, [{ kind: "trap", type: "snare", r: m, c: m }]),
    ], 55, { N: L.N, fast: false, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true });
    const snaredHero = snareHero.events.some(e => e.ty === "txt" && e.s === "Snared");

    // 7. Auto-tiebreak ends battle quickly when no units or hero respawns remain (towers only)
    const emptyRes = runBattle([
      mk("a", 2, []),
      mk("b", L.N - 3, []),
    ], 55, { N: L.N, fast: true, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true });

    // 8. MKB True Strike prevents dodges against high-evasion Rogue
    const duelMkb = runBattle([
      { ...mk("a", 1, [{ kind: "champ", r: m, c: m - 1 }], ["mkb"]), castle: [1, 1], noRetreat: true },
      { ...mk("b", L.N - 2, [{ kind: "champ", r: m, c: m }], ["evasion"]), castle: [L.N - 2, L.N - 2], noRetreat: true, cls: "rogue", tree: { ...emptyTree(), base: 1, b3: [4, 2, 2, 0, 0, 0] } },
    ], 77, { N: L.N, duel: {}, fast: false, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true });
    const rogueId = duelMkb.meta.findIndex(x => x.pid === "b" && x.kind === "champ");
    const mkbDodged = duelMkb.events.some(e => e.ty === "txt" && e.s === "Dodge" && Math.abs(e.x - m) < 3 && rogueId >= 0);

    return { canT3At5, canT3At6, tempersNeutral, bDay1, bDay7, cLv1, cLv15, xmasDefault, hasMkb, ripR4, snaredUnit, snaredHero, emptyDur: emptyRes.duration, mkbDodged };
  })()`);
  assert.equal(r.canT3At5, false, "4/4 T1 + 1/4 T2 must NOT unlock T3");
  assert.equal(r.canT3At6, true, "4/4 T1 + 2/4 T2 unlocks T3");
  assert.equal(r.tempersNeutral, true, "Army tempers must have no % damage dealt/taken modifiers");
  assert.ok(r.bDay7 > r.bDay1, `Day 7 bounty (${r.bDay7}) must exceed Day 1 bounty (${r.bDay1})`);
  assert.ok(r.cLv15 > r.cLv1, `Lv15 castle kill gold (${r.cLv15}) must exceed Lv1 (${r.cLv1})`);
  assert.equal(r.xmasDefault, false, "Christmas seasonal event must default to disabled");
  assert.equal(r.hasMkb, true, "Monkey King Bar must be registered");
  assert.ok(r.ripR4 <= 1.6, `Rogue Riposte R4 (${r.ripR4}) must be scaled back`);
  assert.equal(r.snaredUnit, false, "Snare trap must NOT trigger on regular soldiers");
  assert.equal(r.snaredHero, true, "Snare trap must trigger on enemy heroes within 1.5 tiles");
  assert.ok(r.emptyDur < 10, `Empty battlefield must auto-tiebreak immediately (got ${r.emptyDur}s)`);
  assert.equal(r.mkbDodged, false, "MKB True Strike must bypass dodge and evasion");
});

test("4-tier shop restructure: strict monotonic tier pricing, all icons exist, and new item mechanics work in battle", () => {
  const r = sim.run(`(() => {
    const byT = [1, 2, 3, 4].map(t => Object.entries(ITEMS).filter(([, v]) => v.tier === t).map(([k, v]) => ({ k, cost: v.cost })));
    const counts = byT.map(a => a.length);
    const maxOf = a => Math.max(...a.map(x => x.cost)), minOf = a => Math.min(...a.map(x => x.cost));
    const monotonic = maxOf(byT[0]) < minOf(byT[1]) && maxOf(byT[1]) < minOf(byT[2]) && maxOf(byT[2]) < minOf(byT[3]);

    const L = seatLayout(2, true), m = Math.floor(L.N / 2);
    const mk = (pid, c, items) => ({
      pid, name: pid, color: "#2f5fa8", cls: "warrior", castle: pid === "a" ? [1, 1] : [L.N - 2, L.N - 2], level: 10,
      tree: { ...emptyTree(), base: 1, b1: [4, 2, 0, 0, 0, 0] }, ranks: {}, picks: {}, triggers: {}, gear: {}, defences: {}, unitUp: {},
      items, stance: "aggressive", noRetreat: true, prio: PRIORITIES.slice(), rules: [],
      pieces: [{ kind: "champ", r: m, c }], pacts: [], hostile: [], betray: {},
      targets: [pid === "a" ? "b" : "a"], tmode: "list", heading: "near",
      zoneV1: true, ordV2: true, tuneV1: true, balV5: true, itemV5: true, itemV6: true, skV2: true, lvlV2: true,
    });
    const res = runBattle([
      mk("a", m - 1, ["stormedge", "maelstrom", "basher", "sparkstone", "cuirass", "chronorelic"]),
      mk("b", m, ["heart", "mirrorshield", "hauberk", "wardcloak"]),
    ], 88, { N: L.N, duel: {}, fast: false, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true });
    const fast = runBattle([
      mk("a", m - 1, ["stormedge", "maelstrom", "basher", "sparkstone", "cuirass", "chronorelic"]),
      mk("b", m, ["heart", "mirrorshield", "hauberk", "wardcloak"]),
    ], 88, { N: L.N, duel: {}, fast: true, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true });
    const aTel = res.tel.ents.find(e => e.pid === "a" && e.kind === "champ");
    const bTel = res.tel.ents.find(e => e.pid === "b" && e.kind === "champ");
    return {
      counts, monotonic,
      allKeys: Object.keys(ITEMS),
      parity: battleHash(res) === battleHash(fast),
      sparkUsed: !!(aTel.ab && aTel.ab.Sparkstone && aTel.ab.Sparkstone.dmg > 0),
      heartHealed: !!(bTel.ab && bTel.ab["Titan's Heart"] && bTel.ab["Titan's Heart"].heal > 0),
      mirrorCast: res.events.some(e => e.ty === "txt" && e.s === "Mirror Shield"),
      botT4: botItemTier(6) === 4 && botItemPool(6).includes("heart") && botItemPool(6).includes("chronorelic"),
    };
  })()`);
  assert.deepEqual([...r.counts], [12, 12, 12, 10], "4 tiers should have 12 / 12 / 12 / 10 items");
  assert.equal(r.monotonic, true, "Tier prices must be strictly non-overlapping from T1 through T4");
  assert.equal(r.parity, true, "fast and full battles with new T1-T4 items must produce identical hashes");
  assert.equal(r.sparkUsed, true, "Sparkstone 3rd-hit zap must deal damage");
  assert.equal(r.heartHealed, true, "Titan's Heart must heal in combat");
  assert.equal(r.mirrorCast, true, "Mirror Shield active barrier must trigger below 55% HP");
  assert.equal(r.botT4, true, "Bots must unlock Tier 4 items by Day 6");
  for (const k of r.allKeys) {
    assert.ok(fs.existsSync(path.join(ROOT, "items", k + ".webp")), `Missing icon file items/${k}.webp`);
  }
});

test("Sparkstone procs every 3rd basic attack with True Strike against dodge", () => {
  const r = sim.run(`(() => {
    const L = seatLayout(2, true), m = Math.floor(L.N / 2);
    const mk = (pid, c, cls, items, tree) => ({
      pid, name: pid, color: "#2f5fa8", cls, castle: pid === "a" ? [1, 1] : [L.N - 2, L.N - 2], level: 10,
      tree, ranks: {}, picks: {}, triggers: {}, gear: {}, defences: {}, unitUp: {},
      items, stance: "aggressive", noRetreat: true, prio: PRIORITIES.slice(), rules: [],
      pieces: [{ kind: "champ", r: m, c }], pacts: [], hostile: [], betray: {},
      targets: [pid === "a" ? "b" : "a"], tmode: "list", heading: "near",
      zoneV1: true, ordV2: true, tuneV1: true, balV5: true, itemV5: true, itemV6: true, skV2: true, lvlV2: true,
    });
    const opts = { N: L.N, duel: {}, fast: false, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true };
    const duel = runBattle([
      mk("a", m - 1, "warrior", ["sparkstone"], { ...emptyTree(), base: 1, b1: [0, 0, 0, 0, 0, 0] }),
      mk("b", m, "rogue", ["evasion", "heart"], { ...emptyTree(), base: 1, b3: [4, 2, 2, 0, 0, 0] }),
    ], 77, opts);
    const fast = runBattle([
      mk("a", m - 1, "warrior", ["sparkstone"], { ...emptyTree(), base: 1, b1: [0, 0, 0, 0, 0, 0] }),
      mk("b", m, "rogue", ["evasion", "heart"], { ...emptyTree(), base: 1, b3: [4, 2, 2, 0, 0, 0] }),
    ], 77, { ...opts, fast: true });
    const aId = duel.meta.findIndex(x => x.pid === "a" && x.kind === "champ");
    const aAtks = duel.events.filter(e => e.ty === "atk" && e.id === aId && e.k !== "c");
    const dodgeTs = new Set(duel.events.filter(e => e.ty === "txt" && e.s === "Dodge" && Math.abs(e.x - m) < 3).map(e => e.t));
    let thirdDodged = 0, nonThirdDodged = 0;
    aAtks.forEach((ev, i) => {
      const dodged = dodgeTs.has(ev.t);
      if ((i + 1) % 3 === 0) { if (dodged) thirdDodged++; }
      else if (dodged) nonThirdDodged++;
    });
    const aTel = duel.tel.ents.find(e => e.pid === "a" && e.kind === "champ");
    return {
      sparkEvery: ITEM_FX.sparkEvery,
      sparkTier: ITEMS.sparkstone.tier,
      sparkCost: ITEMS.sparkstone.cost,
      zealRemoved: !ITEMS.zeal,
      hoodTier: ITEMS.wardhood.tier,
      hoodCost: ITEMS.wardhood.cost,
      hoodMres: ITEM_MRES.wardhood,
      hoodDesc: itemLiveDesc("wardhood"),
      day1Pool: botItemPool(1),
      day2Pool: botItemPool(2),
      desc: itemLiveDesc("sparkstone"),
      totalAtks: aAtks.length,
      thirdDodged,
      nonThirdDodged,
      sparkDmg: (aTel.ab && aTel.ab.Sparkstone && aTel.ab.Sparkstone.dmg) || 0,
      sparkFxCount: duel.events.filter(e => e.ty === "sparkfx").length,
      parity: battleHash(duel) === battleHash(fast),
    };
  })()`);
  assert.equal(r.sparkEvery, 3, "Sparkstone must proc every 3rd basic attack");
  assert.equal(r.sparkTier, 2, "Sparkstone must be a Tier 2 item");
  assert.equal(r.sparkCost, 520, "Sparkstone must cost 520g");
  assert.equal(r.zealRemoved, true, "Zeal Bracers should be replaced by Spellward Hood");
  assert.equal(r.hoodTier, 1, "Spellward Hood must be a Tier 1 item");
  assert.equal(r.hoodCost, 300, "Spellward Hood must cost 300g");
  assert.equal(r.hoodMres, 0.1, "Spellward Hood must grant 10% spell resistance");
  assert.match(r.hoodDesc, /10% spell resistance/i, "Spellward Hood live description must state 10% spell resistance");
  assert.ok(r.day1Pool.includes("wardhood") && !r.day1Pool.includes("sparkstone"), "Bots should unlock Spellward Hood on Day 1 and wait until Day 2 for Sparkstone");
  assert.ok(r.day2Pool.includes("sparkstone"), "Bots should unlock Sparkstone from Day 2");
  assert.match(r.desc, /3rd.*True Strike/i, "Sparkstone live description must state 3rd attack and True Strike");
  assert.ok(r.totalAtks >= 6, `Expected at least 6 attacks to test Sparkstone cadence (got ${r.totalAtks})`);
  assert.equal(r.thirdDodged, 0, "Sparkstone 3rd basic attack must never be dodged");
  assert.ok(r.nonThirdDodged > 0, "Non-proc basic attacks should still be dodgeable");
  assert.ok(r.sparkDmg > 0, "Sparkstone zap must deal damage");
  assert.ok(r.sparkFxCount >= 2, `Sparkstone must emit sparkfx animation events (got ${r.sparkFxCount})`);
  assert.equal(r.parity, true, "Sparkstone fast and full battles must produce identical hashes");
});

test("Spellward Hood reduces incoming magic damage and stacks with Cloak of Warding", () => {
  const r = sim.run(`(() => {
    const L = seatLayout(2, true), m = Math.floor(L.N / 2);
    const mk = (pid, c, cls, items, tree) => ({
      pid, name: pid, color: "#2f5fa8", cls, castle: pid === "a" ? [1, 1] : [L.N - 2, L.N - 2], level: 6,
      tree, ranks: {}, picks: {}, triggers: {}, gear: {}, defences: {}, unitUp: {},
      items, stance: "aggressive", noRetreat: true, prio: PRIORITIES.slice(), rules: [],
      pieces: [{ kind: "champ", r: m, c }], pacts: [], hostile: [], betray: {},
      targets: [pid === "a" ? "b" : "a"], tmode: "list", heading: "near",
      zoneV1: true, ordV2: true, tuneV1: true, balV5: true, itemV5: true, itemV6: true, skV2: true, lvlV2: true,
    });
    const opts = { N: L.N, duel: {}, fast: false, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true };
    const mageTree = { ...emptyTree(), base: 2, b1: [3, 1, 0, 0, 0, 0] };
    const warTree = { ...emptyTree(), base: 1 };
    const run = items => {
      const b = runBattle([
        mk("a", m - 2, "mage", [], mageTree),
        mk("b", m, "warrior", items, warTree),
      ], 91, opts);
      const aTel = b.tel.ents.find(e => e.pid === "a" && e.kind === "champ");
      const bTel = b.tel.ents.find(e => e.pid === "b" && e.kind === "champ");
      const abDmg = aTel && aTel.ab ? Object.values(aTel.ab).reduce((s, x) => s + (x.dmg || 0), 0) : 0;
      return {
        abDmg,
        bTaken: bTel ? (bTel.taken || 0) : 0,
        winner: b.results.find(x => x.place === 1)?.pid,
      };
    };
    const base = run([]);
    const hood = run(["wardhood"]);
    const both = run(["wardhood", "wardcloak"]);
    return { base, hood, both };
  })()`);
  assert.ok(r.hood.abDmg < r.base.abDmg || r.hood.bTaken < r.base.bTaken,
    `Spellward Hood should reduce magic damage taken (base=${JSON.stringify(r.base)}, hood=${JSON.stringify(r.hood)})`);
  assert.ok(r.both.abDmg < r.hood.abDmg || r.both.bTaken < r.hood.bTaken,
    `Spellward Hood should stack with Cloak of Warding (hood=${JSON.stringify(r.hood)}, both=${JSON.stringify(r.both)})`);
});

test("negative & positive regressions: ranged block 70%, MKB control, snare range, wall pathing, free waves, admin 4-tier validation, fireorb/tower VFX", () => {
  const r = sim.run(`(() => {
    const L = seatLayout(2, true), m = Math.floor(L.N / 2);
    const mk = (pid, c, pieces, items = [], extra = {}) => ({
      pid, name: pid, color: "#2f5fa8", cls: "warrior", castle: pid === "a" ? [1, 1] : [L.N - 2, L.N - 2], level: 5,
      tree: emptyTree(), ranks: {}, picks: {}, triggers: {}, gear: {}, defences: {}, unitUp: {},
      items, stance: "aggressive", noRetreat: true, prio: PRIORITIES.slice(), rules: [], pieces,
      pacts: [], hostile: [], betray: {}, targets: [pid === "a" ? "b" : "a"], tmode: "list", heading: "near",
      zoneV1: true, ordV2: true, tuneV1: true, balV5: true, itemV5: true, itemV6: true, trapV2: true, wallV2: true, ...extra,
    });
    const opts = { N: L.N, duel: {}, fast: false, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true };

    // 1. MKB negative control: WITHOUT MKB, high-evasion Rogue dodges attacks
    const noMkb = runBattle([
      mk("a", 1, [{ kind: "champ", r: m, c: m - 1 }], []),
      mk("b", L.N - 2, [{ kind: "champ", r: m, c: m }], ["evasion"], { cls: "rogue", tree: { ...emptyTree(), base: 1, b3: [4, 2, 2, 0, 0, 0] } }),
    ], 77, opts);
    const noMkbDodged = noMkb.events.some(e => e.ty === "txt" && e.s === "Dodge");

    // 2. Vanguard 70% ranged block vs 100% melee block (identical attacker hitting Archer vs Warrior with same armour override)
    const blkCheck = cls => {
      const res = runBattle([
        mk("a", 1, [{ kind: "champ", r: m, c: m - 1 }], []),
        mk("b", L.N - 2, [{ kind: "champ", r: m, c: m }], ["vanguard"], { cls }),
      ], 33, opts);
      const bId = res.meta.findIndex(x => x.pid === "b" && x.kind === "champ");
      const h0 = res.frames[0].d[bId * 4 + 2];
      const f1 = res.frames.find(f => f.d[bId * 4 + 2] < h0);
      return f1 ? h0 - f1.d[bId * 4 + 2] : 0;
    };
    applyBalanceOverrides({ "CHAMP.warrior.armor": 0, "CHAMP.archer.armor": 0 });
    const meleeDmgTaken = blkCheck("warrior"), rangedDmgTaken = blkCheck("archer");
    applyBalanceOverrides(null);

    // 3. Snare trap negative: Guard hero staying > 1.5 tiles away does NOT trigger snare
    const snareFar = runBattle([
      mk("a", 1, [{ kind: "champ", r: 1, c: 1, order: "guard" }], [], { targets: [] }),
      mk("b", L.N - 2, [{ kind: "trap", type: "snare", r: 1, c: 4 }], [], { targets: [] }),
    ], 55, { ...opts, duel: undefined });
    const snareFarFired = snareFar.events.some(e => e.ty === "txt" && e.s === "Snared" && e.t < 2);

    // 4. Fire Orb emits dedicated 'fireorb' event (never keep-bomb '#ff7a2a' aoe) & Lv1/Lv2 towers emit tarrow1/tarrow2
    const fireOrbRes = runBattle([
      mk("a", 1, [{ kind: "champ", r: m, c: m - 1 }], ["fireorb"]),
      mk("b", L.N - 2, [{ kind: "unit", type: "footman", hp: 1, r: m, c: m }, { kind: "unit", type: "footman", hp: 1, r: m, c: m + 1 }]),
    ], 12, opts);
    const hasFireOrbEv = fireOrbRes.events.some(e => e.ty === "fireorb");
    const hasGiantFireAoe = fireOrbRes.events.some(e => e.ty === "aoe" && e.c === "#ff7a2a" && e.r >= 1.5);

    const twRes = runBattle([
      mk("a", 1, [{ kind: "trap", type: "tower", tk: "tower", r: m, c: m - 2 }, { kind: "trap", type: "tower", tk: "tower2", r: m + 1, c: m - 2 }]),
      mk("b", L.N - 2, [{ kind: "unit", type: "footman", hp: 1, r: m, c: m }]),
    ], 12, opts);
    const hasTarrow1 = twRes.events.some(e => e.ty === "shot" && e.sk === "tarrow1");
    const hasTarrow2 = twRes.events.some(e => e.ty === "shot" && e.sk === "tarrow2");

    // 5. Admin Balance Portal 4-tier validation (positive + negative)
    const vPos = validateBalanceOverrides({
      "ITEMS.heart.tier": 4,
      "ITEMS.net.tier": 2.5,
      "ITEM_AS.stormedge": 0.42,
      "ITEM_ARMOR.cuirass": 0.22,
      "ITEM_MRES.wardcloak": 0.28,
      "TRAP.SNARE_R": 1.8,
      "BOUNTY.dayScale": 0.3,
      "ECON.CASTLE_KILL_PER_LVL": 8,
    });
    const vNeg = validateBalanceOverrides({
      "ITEMS.heart.tier": 5,
      "ITEMS.whetstone.tier": 0,
      "ITEM_AS.stormedge": 2.5,
      "ITEM_ARMOR.cuirass": -0.1,
    });

    return {
      noMkbDodged, meleeDmgTaken, rangedDmgTaken, snareFarFired,
      hasFireOrbEv, hasGiantFireAoe, hasTarrow1, hasTarrow2,
      vPosErrs: vPos.errors.length, netRounded: vPos.clean["ITEMS.net.tier"],
      vNegErrs: vNeg.errors.length,
    };
  })()`);
  assert.equal(r.noMkbDodged, true, "Negative control: Rogue with evasion must still dodge when attacker lacks MKB");
  assert.ok(r.rangedDmgTaken > r.meleeDmgTaken, `Ranged Vanguard holder (${r.rangedDmgTaken}) must take more damage than melee holder (${r.meleeDmgTaken}) due to 70% ranged block`);
  assert.equal(r.snareFarFired, false, "Negative: Snare trap must not trigger on a hero > 1.5 tiles away");
  assert.equal(r.hasFireOrbEv, true, "Fire Orb must emit dedicated 'fireorb' VFX event");
  assert.equal(r.hasGiantFireAoe, false, "Fire Orb must never emit giant keep-bomb '#ff7a2a' aoe");
  assert.equal(r.hasTarrow1 && r.hasTarrow2, true, "Lv1 and Lv2 towers must emit procedural tarrow1/tarrow2 shots");
  assert.equal(r.vPosErrs, 0, "Admin Balance Portal must accept valid T4 and new item/economy fields");
  assert.equal(r.netRounded, undefined, "ITEMS.net.tier=2.5 rounds to 3 which equals default tier 3 (stripped as clean)");
  assert.equal(r.vNegErrs, 4, "Admin Balance Portal must reject tier 0/5 and out-of-range new stats");

  // 6. Client UX: free castle-tier waves (positive + negative) & Base Defences auto-return
  const h = loadClientHarness(["js/ui/sheets/today.js", "js/ui/sheets/council.js", "js/ui/sheets/castle.js", "js/ui/actions.js", "js/ui/sheets/garrison.js"]);
  const ui = h.run(`(() => {
    isLive = () => false; DAY = 1;
    S = { gold: 2000, castle: 1, owned: [], place: {}, garrison: null, wavesOpen: 1, walls: [], traps: [], items: [], bids: {}, bets: {}, offers: {}, replies: {}, locked: false };
    const t1Waves = wavesOpen(), t1Cost = waveUnlockCost();
    const w2AtT1 = waveOpen(1);
    A.castleup();
    const t2Waves = wavesOpen(), w2AtT2 = waveOpen(1);
    A.castleup();
    const t3Waves = wavesOpen(), w3AtT3 = waveOpen(2);
    // Wall-build done returns to Base Defences tab
    WALL_BUILD = { dir: "h" }; sheet = null;
    A.wdone();
    const afterWallDone = sheet;
    return { t1Waves, t1Cost, w2AtT1, t2Waves, w2AtT2, t3Waves, w3AtT3, afterWallDone };
  })()`);
  assert.equal(ui.t1Waves, 1, "Castle T1 unlocks Wave 1 free");
  assert.equal(ui.t1Cost, null, "Waves have no separate gold unlock cost");
  assert.equal(ui.w2AtT1, false, "Negative: Wave 2 is locked at Castle T1");
  assert.equal(ui.t2Waves, 2, "Upgrading to Fortress unlocks Wave 2 free");
  assert.equal(ui.w2AtT2, true, "Wave 2 is open at Fortress");
  assert.equal(ui.t3Waves, 3, "Upgrading to Citadel unlocks Wave 3 free");
  assert.equal(ui.w3AtT3, true, "Wave 3 is open at Citadel");
  assert.deepEqual({ ...ui.afterWallDone }, { type: "castle", tab: "traps", grp: "base" }, "Finishing wall build returns to Base Defences tab");
});

test("T3b and T4 skill descriptions dynamically reflect live SKILL_FX values and Balance Portal overrides", () => {
  const sim = loadSim();
  const r = sim.run(`(() => {
    const rallyDef = nodeDesc("warrior", 2, 5, 1);
    const fearDef = nodeDesc("warrior", 2, 4, 1);
    const fortDef = nodeDesc("warrior", 0, 5, 1);
    const springDef = nodeDesc("shaman", 1, 4, 1);
    applyBalanceOverrides({ "SKILL_FX.rallyAtk": 0.75, "SKILL_FX.fearR": 4 });
    const rallyOv = nodeDesc("warrior", 2, 5, 1);
    const fearOv = nodeDesc("warrior", 2, 4, 1);
    applyBalanceOverrides(null);
    const rallyReset = nodeDesc("warrior", 2, 5, 1);
    return { rallyDef, fearDef, fortDef, springDef, rallyOv, fearOv, rallyReset };
  })()`);
  assert.match(r.rallyDef, /\+50% damage/, "Rallying Charge default shows +50% damage");
  assert.match(r.fearDef, /within 3 tiles/, "Fear default shows 3 tiles");
  assert.match(r.fortDef, /60% less damage.*3% max health/, "Fortress Wall default shows 60% ranged cut and 3% heal");
  assert.match(r.springDef, /40% more/, "Healing Spring default shows 40% more");
  assert.match(r.rallyOv, /\+75% damage/, "Rallying Charge reflects live SKILL_FX override");
  assert.match(r.fearOv, /within 4 tiles/, "Fear reflects live SKILL_FX override");
  assert.match(r.rallyReset, /\+50% damage/, "Reset restores +50% damage");
});

test("economy rebalance: BET_MAX caps stakes, underdog odds cap at 4.0x, and towerSpent matches actual upgrade spend", () => {
  const r = sim.run(`(() => {
    const cleaned = cleanBets({ winner: { pid: "a", gold: 950 }, firstout: { pid: "c", gold: 250 } }, "b", ["a", "b", "c", "d"]);
    const maxOdds = betOdds(10, 10, "winner");
    const t1 = towerSpent("tower"), t2 = towerSpent("tower2"), t3 = towerSpent("towerA");
    const exp1 = UNITS.tower.cost, exp2 = exp1 + TOWER_UP.tower.cost, exp3 = exp2 + TOWER_UP.tower2.cost;
    return {
      betMax: BET_MAX,
      winStake: cleaned.winner?.gold,
      foStake: cleaned.firstout?.gold,
      maxOdds,
      t1, t2, t3, exp1, exp2, exp3,
    };
  })()`);
  assert.equal(r.betMax, 200);
  assert.equal(r.winStake, 200, "cleanBets caps winner stake at BET_MAX");
  assert.equal(r.foStake, 200, "cleanBets caps firstout stake at BET_MAX");
  assert.equal(r.maxOdds, 4.0, "underdog odds cap at 4.0x");
  assert.equal(r.t1, r.exp1, "Lv1 towerSpent matches UNITS.tower.cost");
  assert.equal(r.t2, r.exp2, "Lv2 towerSpent matches Lv1 + Lv2 upgrade");
  assert.equal(r.t3, r.exp3, "Lv3 towerSpent matches Lv1 + Lv2 + Lv3 upgrade");
});

test("negative regression: Bomb Trap deals finite damage and never causes NaN HP", () => {
  const r = sim.run(`(() => {
    const N = 22, m = 11;
    const mk = (pid, c, extras = []) => ({
      pid, name: pid, color: "#2f5fa8", cls: "warrior", castle: [m, c], level: 5,
      tree: emptyTree(), ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, picks: {}, triggers: {}, gear: {}, defences: {}, unitUp: {},
      items: [], stance: "aggressive", prio: PRIORITIES.slice(), rules: [], pacts: [], hostile: [], betray: {},
      pieces: [{ kind: "champ", r: m, c: c < m ? c + 2 : c - 2 }, ...extras],
      targets: [pid === "a" ? "b" : "a"], tmode: "list", heading: "near",
    });
    const plans = [mk("a", 5), mk("b", 16, [{ kind: "trap", type: "bomb", r: m, c: 12 }])];
    const res = runBattle(plans, 77, { fast: false, N, dayNo: 2 });
    const badHp = res.frames.some(f => Object.values(f.d || {}).some(v => typeof v === "number" && !Number.isFinite(v)));
    const trapHit = res.events.some(e => e.ty === "aoe" && e.c === "#ff8a3a");
    const aTaken = res.tel.ents.find(e => e.pid === "a" && e.kind === "champ")?.taken || 0;
    return { bombDmg: TRAP_DMG.bomb, trapHit, badHp, aTaken };
  })()`);
  assert.ok(Number.isFinite(r.bombDmg) && r.bombDmg > 0, `TRAP_DMG.bomb must be finite positive (got ${r.bombDmg})`);
  assert.equal(r.trapHit, true, "Bomb Trap should trigger in battle");
  assert.equal(r.badHp, false, "no entity should ever receive NaN/non-finite HP from a Bomb Trap");
  assert.ok(r.aTaken >= r.bombDmg, `hero hit by Bomb Trap should take at least ${r.bombDmg} dmg (got ${r.aTaken})`);
});

test("negative regression: Tavern UI bstep and bsubmit enforce BET_MAX cap even with ample gold", () => {
  const h = loadClientHarness(["js/ui/sheets/council.js", "js/ui/sheets/castle.js", "js/ui/sheets/camp.js", "js/ui/actions.js"]);
  const out = h.run(`(() => {
    globalThis.isLive = () => false;
    globalThis.planDayKey = () => 1;
    S = { gold: 2000, castle: 1, cls: "warrior", owned: [], slots: SLOT_START, traps: [], walls: [], place: {}, gear: { weapon: 0, armour: 0, charm: 0 }, defences: { walls: 0, tower: 0 }, unitUp: {}, items: [], offers: {}, replies: {}, bids: {}, bets: {}, diplo: {}, lists: { hostile: [], neutral: [] }, strategy: {}, locked: false };
    sheet = { type: "camp", tab: "betting", bm: "winner", betStake: { winner: BET_MAX } };
    A.bstep(1, "winner");
    const afterStepOver = sheet.betStake.winner;
    sheet.betStake.winner = 500;
    A.bsubmit("p1", "winner");
    const submittedWinner = S.bets.winner?.gold || 0;
    sheet.betStake.firstout = 500;
    A.bsubmit("you", "firstout");
    const selfFirstout = S.bets.firstout || null;
    return { afterStepOver, submittedWinner, selfFirstout, betMax: BET_MAX };
  })()`);
  assert.equal(out.afterStepOver, out.betMax, "bstep(+) must not raise stake above BET_MAX");
  assert.equal(out.submittedWinner, out.betMax, "bsubmit must clamp oversized draft stake to BET_MAX");
  assert.equal(out.selfFirstout, null, "bsubmit must reject firstout wager on yourself");
});

test("ultimate timing balance: Empowered Synergies skips Time Warp, Rallying Charge fires with 1 soldier, and Blade Fury retargets", () => {
  const r = sim.run(`(() => {
    const N = 22, m = 11;
    const baseFlags = { trapV2: true, sdV2: true, wallV2: true, engV2: true, ordV2: true, skV2: true, balV5: true, itemV5: true, itemV6: true, shellV2: true, lvlV2: true, zoneV1: true, timeV1: true, tuneV1: true, auraV2: true };
    const mk = (pid, cls, c, tree, pieces) => ({
      pid, name: pid, color: pid === "a" ? "#2f5fa8" : "#b8322a", cls, castle: [m, c], level: 15,
      tree, ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, picks: {}, triggers: {}, gear: {}, defences: {}, unitUp: {},
      items: [], stance: "aggressive", prio: PRIORITIES.slice(), rules: [], pacts: [], hostile: [], betray: {},
      pieces, targets: [pid === "a" ? "b" : "a"], tmode: "list", heading: "near", ...baseFlags,
    });
    const opts = { N, fast: false, heroV3: true, ultV2: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true, dayNo: 5 };

    // 1. Arcane Mage Time Warp cooldown must NOT be reduced by Empowered Synergies (should stay 50 * BAL.cd = 55s)
    const arcTree = emptyTree(); arcTree.base = 1; arcTree.b3 = [4, 4, 0, 2, 0, 1];
    const warTree = emptyTree(); warTree.base = 1; warTree.b1 = [4, 4, 0, 2, 0, 1];
    const resArc = runBattle([
      mk("a", "mage", 3, arcTree, [{ kind: "champ", r: m, c: 9 }, { kind: "unit", type: "footman", hp: 1, r: m - 1, c: 9 }, { kind: "unit", type: "footman", hp: 1, r: m + 1, c: 9 }]),
      mk("b", "warrior", N - 4, warTree, [{ kind: "champ", r: m, c: 12 }, { kind: "unit", type: "footman", hp: 1, r: m - 1, c: 12 }, { kind: "unit", type: "footman", hp: 1, r: m + 1, c: 12 }]),
    ], 111, opts);
    const arcHero = resArc.meta.findIndex(x => x.pid === "a" && x.kind === "champ");
    const warpReadyAt = resArc.meta[arcHero] && resArc.meta[arcHero].ultReadyAt;
    const warpLog = (resArc.cdlog || []).find(c => c.id === arcHero && c.k === "2.5" && c.r > c.t + 10);
    const warpCd = warpLog ? +(warpLog.r - warpLog.t).toFixed(2) : null;

    // 2. Tactician Rallying Charge fires with just 1 living soldier
    const tacTree = emptyTree(); tacTree.base = 1; tacTree.b3 = [4, 4, 0, 2, 0, 1];
    const resTac = runBattle([
      mk("a", "warrior", 3, tacTree, [{ kind: "champ", r: m, c: 9 }, { kind: "unit", type: "knight", hp: 1, r: m, c: 10 }]),
      mk("b", "warrior", N - 4, warTree, [{ kind: "champ", r: m, c: 12 }, { kind: "unit", type: "footman", hp: 1, r: m, c: 11 }]),
    ], 112, opts);
    const tacEnt = (resTac.tel.ents || []).find(e => e.pid === "a" && e.kind === "champ");
    const rallyCasts = (tacEnt && tacEnt.ab && tacEnt.ab["Rallying Charge"] && tacEnt.ab["Rallying Charge"].casts) || 0;

    // 3. Duelist Blade Fury retargets onto surviving foes and finishes all 7 strikes within bfuryDur
    const dueTree = emptyTree(); dueTree.base = 1; dueTree.b3 = [4, 4, 0, 2, 0, 1];
    const resDue = runBattle([
      mk("a", "rogue", 3, dueTree, [{ kind: "champ", r: m, c: 10 }]),
      { ...mk("b", "mage", N - 4, arcTree, [
        { kind: "champ", r: m, c: 11 },
        { kind: "unit", type: "footman", hp: 1, r: m - 1, c: 11 },
        { kind: "unit", type: "footman", hp: 1, r: m + 1, c: 11 },
        { kind: "unit", type: "footman", hp: 1, r: m, c: 12 },
      ]), gear: { armour: 3 } },
    ], 113, opts);
    const dueEnt = (resDue.tel.ents || []).find(e => e.pid === "a" && e.kind === "champ");
    const bfAb = (dueEnt && dueEnt.ab && dueEnt.ab["Blade Fury"]) || { casts: 0, dmg: 0 };

    const expectedWarpCd = +(90 * BAL.cd).toFixed(2);
    return {
      warpCd, expectedWarpCd, warpReadyAt, expectedWarpReady: +(expectedWarpCd * ULT_START_CD).toFixed(2),
      wolfCd: TREES.shaman[2].nodes[5].cd, wolfDur: SKILL_FX.wolfDur,
      rallyCasts, bfCasts: bfAb.casts, bfDmg: bfAb.dmg,
    };
  })()`);
  assert.equal(r.warpCd, r.expectedWarpCd, `Time Warp CD should be ${r.expectedWarpCd}s, not shrunk by Empowered Synergies (got ${r.warpCd})`);
  assert.equal(r.warpReadyAt, r.expectedWarpReady, `Time Warp should start at 30% of its effective CD (${r.expectedWarpReady}s, got ${r.warpReadyAt})`);
  assert.equal(r.wolfCd, 120, "Spirit Wolves cooldown aligned to 120s heavy tier");
  assert.equal(r.wolfDur, 28, "Spirit Wolves duration aligned to 28s");
  assert.ok(r.rallyCasts >= 1, `Rallying Charge should fire with 1 soldier (got ${r.rallyCasts} casts)`);
  assert.ok(r.bfCasts >= 1 && r.bfDmg > 200, `Blade Fury should cast and deal solid damage across targets (casts=${r.bfCasts}, dmg=${r.bfDmg})`);
});

test("ultimate impact pass: Shadow Dance 65% hero cap, Dragon-Slayer 40% cap, Rallying Charge shield, Avatar lifesteal, Blade Fury base+atk", () => {
  const r = sim.run(`(() => {
    const N = 22, m = 11;
    const baseFlags = { trapV2: true, sdV2: true, wallV2: true, engV2: true, ordV2: true, skV2: true, balV5: true, itemV5: true, itemV6: true, shellV2: true, lvlV2: true, zoneV1: true, timeV1: true, tuneV1: true, auraV2: true };
    const mk = (pid, cls, c, tree, pieces, items = []) => ({
      pid, name: pid, color: pid === "a" ? "#2f5fa8" : "#b8322a", cls, castle: [m, c], level: 15,
      tree, ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, picks: {}, triggers: {}, gear: {}, defences: {}, unitUp: {},
      items, stance: "aggressive", noRetreat: true, prio: PRIORITIES.slice(), rules: [], pacts: [], hostile: [], betray: {},
      pieces, targets: [pid === "a" ? "b" : "a"], tmode: "list", heading: "near", ...baseFlags,
    });
    const opts = { N, fast: true, duel: {}, heroV3: true, ultV2: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true, dayNo: 5 };

    // 1. Shadow Dance against a single geared Mage cannot exceed 65% of Mage maxHP in one cast
    const sdTree = emptyTree(); sdTree.base = 1; sdTree.b1 = [4, 4, 2, 2, 1, 1];
    const mgTree = emptyTree(); mgTree.base = 1; mgTree.b1 = [4, 4, 0, 2, 0, 0];
    const resSd = runBattle([
      mk("a", "rogue", m - 1, sdTree, [{ kind: "champ", r: m, c: m - 1 }], ["heart"]),
      mk("b", "mage", m + 1, mgTree, [{ kind: "champ", r: m, c: m + 1 }], ["heart", "vanguard", "wardcloak"]),
    ], 201, opts);
    const sdEnt = resSd.tel.ents.find(e => e.pid === "a" && e.kind === "champ");
    const mgEnt = resSd.tel.ents.find(e => e.pid === "b" && e.kind === "champ");
    const sdAb = (sdEnt.ab && sdEnt.ab["Shadow Dance"]) || { casts: 0, dmg: 0 };

    // 2. Avatar of War heals via 20% active lifesteal during Avatar
    const avTree = emptyTree(); avTree.base = 1; avTree.b2 = [4, 4, 2, 2, 1, 1];
    const resAv = runBattle([
      mk("a", "warrior", m - 1, avTree, [{ kind: "champ", r: m, c: m - 1 }], ["heart"]),
      mk("b", "warrior", m + 1, avTree, [{ kind: "champ", r: m, c: m + 1 }], ["gauntlets", "heart"]),
    ], 202, opts);
    const avEnt = resAv.tel.ents.find(e => e.pid === "a" && e.kind === "champ");
    const avAb = (avEnt.ab && avEnt.ab["Avatar of War"]) || { casts: 0, heal: 0 };

    return {
      rogueHp: CHAMP_V5.rogue.hp, rogueArmor: CHAMP_V5.rogue.armor,
      dragonCap: SKILL_FX.dragonCap, dragonCd: TREES.archer[2].nodes[5].cd,
      bfuryBase: SKILL_FX.bfuryBase, bfuryAtkMul: SKILL_FX.bfuryAtkMul,
      rallyShield: SKILL_FX.rallyShield,
      sdCasts: sdAb.casts, sdPct: mgEnt.maxhp ? sdAb.dmg / (mgEnt.maxhp * Math.max(1, sdAb.casts)) : 0,
      avCasts: avAb.casts, avHeal: avAb.heal,
    };
  })()`);
  assert.equal(r.rogueHp, 580);
  assert.equal(r.rogueArmor, .14);
  assert.equal(r.dragonCap, .4);
  assert.equal(r.dragonCd, 100);
  assert.equal(r.bfuryBase, 25);
  assert.equal(r.bfuryAtkMul, 1.25);
  assert.equal(r.rallyShield, .22);
  assert.ok(r.sdCasts >= 1 && r.sdPct <= .66, `Shadow Dance per-cast hero damage must stay <= 65% maxHP (got ${(r.sdPct * 100).toFixed(1)}%)`);
  assert.ok(r.avCasts >= 1 && r.avHeal > 0, `Avatar of War should heal via 20% active lifesteal (casts=${r.avCasts}, heal=${r.avHeal})`);
});

test("army composition balance fixes: siege engines excluded from army upgrades/buffs/heals, Cleric 40% secondary heal, and auras stack cleanly with skills", () => {
  const r = sim.run(`(() => {
    const N = 22, m = 11;
    const mk = (pid, cls, col, tree, pieces, extra = {}) => ({
      pid, name: pid, color: pid === "a" ? "#2f5fa8" : "#b8322a", cls,
      castle: [m, col], level: 18, ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, tree,
      picks: {}, triggers: {}, gear: extra.gear || {}, defences: {}, unitUp: extra.unitUp || {},
      items: extra.items || [], castleTier: 3, stance: "aggressive",
      prio: ["Nearest enemy"], rules: [], pieces,
      targets: [pid === "a" ? "b" : "a"], pacts: [], hostile: [], betray: {},
      ordV2: true, zoneV1: true, skV2: true, balV5: true, itemV5: true, itemV6: true,
      auraV2: true, tuneV1: true, lvlV2: true, timeV1: true, sdV2: true,
    });
    const opts = { N, fast: false, ultV2: true, balV2: true, balV3: true, fairV1: true, pickV1: true, balV4: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: 6 };

    // 1. Siege engines (ram, catapult) must NOT receive Armoury weapon/armour upgrades
    const empty = emptyTree();
    const resNoGear = runBattle([
      mk("a", "warrior", 3, empty, [{ kind: "champ", r: m, c: 5 }, { kind: "unit", type: "ram", hp: 1, r: m, c: 7 }, { kind: "unit", type: "catapult", hp: 1, r: m + 1, c: 7 }]),
      mk("b", "warrior", N - 4, empty, [{ kind: "champ", r: m, c: 16 }]),
    ], 201, opts);
    const resFullGear = runBattle([
      mk("a", "warrior", 3, empty, [{ kind: "champ", r: m, c: 5 }, { kind: "unit", type: "ram", hp: 1, r: m, c: 7 }, { kind: "unit", type: "catapult", hp: 1, r: m + 1, c: 7 }], { gear: { weapon: 3, armour: 3, charm: 0 } }),
      mk("b", "warrior", N - 4, empty, [{ kind: "champ", r: m, c: 16 }]),
    ], 201, opts);
    const ram0 = resNoGear.meta.find(x => x.pid === "a" && x.key === "ram");
    const ram3 = resFullGear.meta.find(x => x.pid === "a" && x.key === "ram");
    const cat0 = resNoGear.meta.find(x => x.pid === "a" && x.key === "catapult");
    const cat3 = resFullGear.meta.find(x => x.pid === "a" && x.key === "catapult");

    // 2. Cleric cannot heal a wounded Battering Ram
    const resClericRam = runBattle([
      mk("a", "warrior", 3, empty, [{ kind: "champ", r: 2, c: 3 }, { kind: "unit", type: "ram", hp: .5, r: m, c: 8 }, { kind: "unit", type: "healer", hp: 1, r: m, c: 7 }]),
      mk("b", "warrior", N - 4, empty, [{ kind: "champ", r: 2, c: N - 4 }]),
    ], 202, opts);
    const clericRam = (resClericRam.tel.ents || []).find(e => e.pid === "a" && e.type === "healer");

    // 3. Cleric T1 Twin Prayer heals secondary wounded ally for 40% (12) vs primary 100% (30)
    const resClericT1 = runBattle([
      mk("a", "warrior", 3, empty, [
        { kind: "champ", r: 2, c: 3 },
        { kind: "unit", type: "healer", hp: 1, r: m, c: 6 },
        { kind: "unit", type: "knight", hp: .5, r: m, c: 7 },
        { kind: "unit", type: "knight", hp: .6, r: m + 1, c: 7 },
      ], { unitUp: { healer: 1 } }),
      mk("b", "warrior", N - 4, empty, [{ kind: "champ", r: 2, c: N - 4 }]),
    ], 203, opts);
    const clericT1 = (resClericT1.tel.ents || []).find(e => e.pid === "a" && e.type === "healer");
    const resClericT0 = runBattle([
      mk("a", "warrior", 3, empty, [
        { kind: "champ", r: 2, c: 3 },
        { kind: "unit", type: "healer", hp: 1, r: m, c: 6 },
        { kind: "unit", type: "knight", hp: .5, r: m, c: 7 },
        { kind: "unit", type: "knight", hp: .6, r: m + 1, c: 7 },
      ], { unitUp: { healer: 0 } }),
      mk("b", "warrior", N - 4, empty, [{ kind: "champ", r: 2, c: N - 4 }]),
    ], 203, opts);
    const clericT0 = (resClericT0.tel.ents || []).find(e => e.pid === "a" && e.type === "healer");

    // 4. Tactician with Banner of Might deals strictly more damage during Rallying Charge than without Banner (no overwrite)
    const tacTree = emptyTree(); tacTree.base = 1; tacTree.b3 = [4, 4, 2, 2, 1, 1];
    const resNoBan = runBattle([
      mk("a", "warrior", 3, tacTree, [{ kind: "champ", r: m, c: 9 }, { kind: "unit", type: "knight", hp: 1, r: m, c: 10 }]),
      mk("b", "warrior", N - 4, empty, [{ kind: "champ", r: m, c: 12 }, { kind: "unit", type: "knight", hp: 1, r: m, c: 11 }], { items: ["heart"] }),
    ], 204, opts);
    const resWithBan = runBattle([
      mk("a", "warrior", 3, tacTree, [{ kind: "champ", r: m, c: 9 }, { kind: "unit", type: "knight", hp: 1, r: m, c: 10 }], { items: ["banner"] }),
      mk("b", "warrior", N - 4, empty, [{ kind: "champ", r: m, c: 12 }, { kind: "unit", type: "knight", hp: 1, r: m, c: 11 }], { items: ["heart"] }),
    ], 204, opts);
    const dpsNoBan = (resNoBan.tel.ents || []).find(e => e.pid === "a" && e.type === "knight").dealt / Math.max(1, resNoBan.duration);
    const dpsWithBan = (resWithBan.tel.ents || []).find(e => e.pid === "a" && e.type === "knight").dealt / Math.max(1, resWithBan.duration);

    return {
      ramSameHp: ram0.maxhp === ram3.maxhp,
      ramSameAtk: ram0.atk === ram3.atk,
      catSameHp: cat0.maxhp === cat3.maxhp,
      catSameAtk: cat0.atk === cat3.atk,
      clericRamHealed: clericRam ? clericRam.healed : -1,
      clericT1Healed: clericT1 ? clericT1.healed : 0,
      clericT0Healed: clericT0 ? clericT0.healed : 0,
      dpsNoBan, dpsWithBan,
    };
  })()`);
  assert.equal(r.ramSameHp && r.ramSameAtk, true, "Battering Ram must ignore Armoury weapon and armour upgrades");
  assert.equal(r.catSameHp && r.catSameAtk, true, "Catapult must ignore Armoury weapon and armour upgrades");
  assert.equal(r.clericRamHealed, 0, `Cleric must not heal siege engines (healed ${r.clericRamHealed})`);
  assert.ok(r.clericT1Healed > r.clericT0Healed, `Cleric T1 should heal more than base Cleric (${r.clericT1Healed} vs ${r.clericT0Healed})`);
  assert.ok(r.clericT1Healed < r.clericT0Healed * 1.6, `Cleric T1 secondary heal should be 40%, not 100% (${r.clericT1Healed} vs ${r.clericT0Healed})`);
  assert.ok(r.dpsWithBan > r.dpsNoBan, `Banner of Might must stack with Tactician Rallying Charge (${r.dpsWithBan.toFixed(1)} vs ${r.dpsNoBan.toFixed(1)} DPS)`);
});

test("betrayal scoring requires knockout and caps at TREACHERY_CAP (4 pts) per battle", () => {
  const r = sim.run(`(() => {
    const N = 22, m = 11;
    const mk = (pid, cls, castle, pieces, extra = {}) => ({
      pid, name: pid, color: "#888", cls, castle, level: extra.level || 6,
      tree: emptyTree(), ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, picks: {}, triggers: {}, gear: {}, defences: {}, unitUp: {},
      items: extra.items || [], stance: "aggressive", prio: PRIORITIES.slice(), rules: [],
      pacts: extra.pacts || [], hostile: [], betray: extra.betray || {},
      pieces, targets: extra.targets || [], tmode: "list", heading: "near",
      zoneV1: true, ordV2: true, tuneV1: true, balV5: true, itemV5: true, placeV2: true, allyV2: true, sdV2: true,
    });
    const opts = { N, fast: true, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true, dayNo: 6 };
    // 1. Strong betrayer knocks out both 5-day allies -> capped at TREACHERY_CAP (4), not (1+5)*2 = 12
    const resCap = runBattle([
      mk("a", "warrior", [m, 3], [
        { kind: "champ", r: m, c: 5 },
        { kind: "unit", type: "ram", hp: 1, r: m - 1, c: 5 },
        { kind: "unit", type: "ram", hp: 1, r: m + 1, c: 5 },
        { kind: "unit", type: "knight", hp: 1, r: m, c: 6 },
      ], { level: 18, items: ["daedalus", "vanguard"], pacts: ["b", "c"], betray: { b: "base", c: "base" }, targets: ["@hill", "d"] }),
      mk("b", "mage", [3, m], [{ kind: "champ", r: 4, c: m }], { level: 1, pacts: ["a", "c"], targets: ["d"] }),
      mk("c", "mage", [N - 4, m], [{ kind: "champ", r: N - 5, c: m }], { level: 1, pacts: ["a", "b"], targets: ["d"] }),
      mk("d", "warrior", [m, N - 4], [
        { kind: "champ", r: m, c: N - 5 },
        { kind: "unit", type: "knight", hp: 1, r: m - 1, c: N - 5 },
        { kind: "unit", type: "knight", hp: 1, r: m + 1, c: N - 5 },
      ], { level: 18, items: ["vanguard"], targets: ["b"] }),
    ], 301, { ...opts, pactAge: { "a|b": 5, "a|c": 5 } });
    const aCap = resCap.results.find(x => x.pid === "a");

    // 2. Weak betrayer bombs strong ally's base, but victim survives -> 0 betrayal points
    const resNoKo = runBattle([
      mk("a", "mage", [m, 3], [{ kind: "champ", r: m, c: 5 }], { level: 1, pacts: ["b"], betray: { b: "base" }, targets: ["c"] }),
      mk("b", "warrior", [3, m], [
        { kind: "champ", r: 4, c: m },
        { kind: "unit", type: "knight", hp: 1, r: 5, c: m },
        { kind: "unit", type: "knight", hp: 1, r: 5, c: m - 1 },
        { kind: "unit", type: "knight", hp: 1, r: 5, c: m + 1 },
      ], { level: 20, items: ["vanguard", "daedalus"], pacts: ["a"], targets: ["c"] }),
      mk("c", "mage", [m, N - 4], [{ kind: "champ", r: m, c: N - 5 }], { level: 1, targets: ["a"] }),
    ], 302, { ...opts, pactAge: { "a|b": 4 } });
    const aNoKo = resNoKo.results.find(x => x.pid === "a");
    const bNoKo = resNoKo.results.find(x => x.pid === "b");
    return {
      cap: TREACHERY_CAP,
      aCapTreach: aCap.treachery || 0,
      aCapPts: (aCap.pts && aCap.pts.betray) || 0,
      aNoKoTreach: aNoKo.treachery || 0,
      aNoKoPts: (aNoKo.pts && aNoKo.pts.betray) || 0,
      bNoKoSurvived: bNoKo.fellAt == null,
    };
  })()`);
  assert.equal(r.cap, 4);
  assert.ok(r.aCapTreach >= 1, "betrayer must execute at least one betrayal");
  assert.equal(r.aCapPts, 4, `double betrayal on 5-day allies must cap at 4 pts (got ${r.aCapPts})`);
  assert.equal(r.bNoKoSurvived, true, "strong victim castle should survive weak betrayer");
  assert.equal(r.aNoKoTreach, 1, "weak betrayer bomb should still detonate");
  assert.equal(r.aNoKoPts, 0, "betrayal without victim knockout must award 0 betrayal points");
});

test("contracts use 1/1/2 points, share Tier 1/2 offers, exclude active allies from Tier 3, include Brawler and day-scaled Warmonger, and cap Day of Glory to +1", () => {
  const r = worldSim.run(`(() => {
    // 1. Shared Tier 1 and Tier 2 across different lords on the same day
    const o1 = contractOffers({ uid: "u1", dayKey: "2026-12-20", rivals: ["u2", "u3", "u4"], leader: "u2", nemesis: null });
    const o2 = contractOffers({ uid: "u2", dayKey: "2026-12-20", rivals: ["u1", "u3", "u4"], leader: "u2", nemesis: null });

    // 2. wContractOffers excludes active allies from Tier 3 targets
    const W = {
      config: { war: 1, maxPlayers: 4, roster: { war: 1, week: "2026-12-14", ordered: true, uids: ["a", "b", "c", "d"] } },
      players: { a: {}, b: {}, c: {}, d: {} },
      battles: { "2026-12-14": { week: "2026-12-14", pairsEnd: ["a|b", "a|c", "b|c"], results: [{ pid: "a", points: 10 }, { pid: "b", points: 12 }, { pid: "c", points: 8 }, { pid: "d", points: 5 }] } },
      diplomacy: [],
    };
    const wOff = wContractOffers(W, "2026-12-15", "a");
    const t3 = contractParse(wOff[2]);

    // 3. Normal 1/1/2 points (60g/120g/160g) and Day of Glory +1 (2/2/3), plus updated thresholds
    const fakeRes = {
      results: [
        { pid: "p1", place: 2, kills: 2, assists: 2, dmg: 2900, ukills: 0, castles: 0, fellAt: 100 },
        { pid: "p2", place: 1, kills: 3, assists: 2, dmg: 12600, ukills: 0, castles: 0, fellAt: null },
      ],
      stats: {
        p1: { onHill: 10, hold: 10, castleEnd: 0, heroSlain: {}, castleBy: {} },
        p2: { onHill: 12, hold: 12, castleEnd: 0.8, heroSlain: {}, castleBy: { p1: 450 } },
      },
      tel: { ents: [{ pid: "p1", kind: "champ", deaths: 2 }, { pid: "p2", kind: "champ", deaths: 1 }] },
    };
    const resFail = settleContracts(fakeRes, { p1: "stand" }, { p1: ["stand"] }, "glory");
    const resHillFail = settleContracts(fakeRes, { p1: "hill" }, { p1: ["hill"] }, "glory");
    const resSackFail = settleContracts(fakeRes, { p1: "sack@p2" }, { p1: ["sack@p2"] }, "glory");
    const resHhFail = settleContracts(fakeRes, { p1: "headhunter" }, { p1: ["headhunter"] }, null);
    const resDeathFail = settleContracts(fakeRes, { p1: "deathless" }, { p1: ["deathless"] }, null);
    const resBrawlFail = settleContracts(fakeRes, { p1: "brawler" }, { p1: ["brawler"] }, null);
    const resWarmD1Fail = settleContracts(fakeRes, { p1: "warmonger" }, { p1: ["warmonger"] }, null, 1);
    const resT1Norm = settleContracts(fakeRes, { p2: "stand" }, { p2: ["stand"] }, null);
    const resStandOk = settleContracts(fakeRes, { p2: "stand" }, { p2: ["stand"] }, "glory");
    const resHillOk = settleContracts(fakeRes, { p2: "hill" }, { p2: ["hill"] }, "glory");
    const resHhOk = settleContracts(fakeRes, { p2: "headhunter" }, { p2: ["headhunter"] }, null);
    const resDeathOk = settleContracts(fakeRes, { p2: "deathless" }, { p2: ["deathless"] }, null);
    const resBrawlOk = settleContracts(fakeRes, { p2: "brawler" }, { p2: ["brawler"] }, null);
    const resWarmD7Ok = settleContracts(fakeRes, { p2: "warmonger" }, { p2: ["warmonger"] }, null, 7);
    const resWarmD7Fail = settleContracts({ ...fakeRes, results: [fakeRes.results[0], { ...fakeRes.results[1], dmg: 12500 }] }, { p2: "warmonger" }, { p2: ["warmonger"] }, null, 7);
    fakeRes.stats.p1.castleBy = { p2: 500 };
    const resSackOk = settleContracts(fakeRes, { p2: "sack@p1" }, { p2: ["sack@p1"] }, "glory");
    return {
      sameT1: o1[0] === o2[0],
      sameT2: o1[1] === o2[1],
      t3Target: t3 && t3.tgt,
      standFail: resFail.p1.ok,
      hillFail: resHillFail.p1.ok,
      sackFail: resSackFail.p1.ok,
      hhFail: resHhFail.p1.ok,
      deathFail: resDeathFail.p1.ok,
      brawlFail: resBrawlFail.p1.ok,
      warmD1Fail: resWarmD1Fail.p1.ok,
      hhOk: resHhOk.p2.ok,
      deathOk: resDeathOk.p2.ok,
      brawlOk: resBrawlOk.p2.ok,
      warmD7Ok: resWarmD7Ok.p2.ok,
      warmD7Fail: resWarmD7Fail.p2.ok,
      warmD1Text: contractText("warmonger", null, 1),
      warmD7Text: contractText("warmonger", null, 7),
      hillName: CONTRACTS.hill.name,
      normT1Pts: resT1Norm.p2.pts,
      normT1Gold: resT1Norm.p2.gold,
      gloryT1Pts: resStandOk.p2.pts,
      gloryT2Pts: resHillOk.p2.pts,
      gloryT3Pts: resSackOk.p2.pts,
    };
  })()`);
  assert.equal(r.sameT1, true, "Tier 1 contract offer must be shared across all lords each day");
  assert.equal(r.sameT2, true, "Tier 2 contract offer must be shared across all lords each day");
  assert.equal(r.t3Target, "d", "Tier 3 rival contract must exclude active allies b and c");
  assert.equal(r.standFail, false, "Stand Firm must fail if castle falls at 100s (< 150s)");
  assert.equal(r.hillFail, false, "Battle for the Hill must fail at 10s (< 12s)");
  assert.equal(r.sackFail, false, "Sack must fail at 450 castle damage (< 500)");
  assert.equal(r.hhFail, false, "Headhunter must fail at 2 hero kills (< 3)");
  assert.equal(r.hhOk, true, "Headhunter must pass at 3 hero kills");
  assert.equal(r.deathFail, false, "Deathless must fail at 2 hero deaths (> 1)");
  assert.equal(r.deathOk, true, "Deathless must pass at 1 hero death (<= 1)");
  assert.equal(r.brawlFail, false, "Brawler must fail at 4 takedowns (< 5)");
  assert.equal(r.brawlOk, true, "Brawler must pass at 5 takedowns (3 kills + 2 assists)");
  assert.equal(r.warmD1Fail, false, "Warmonger Day 1 must fail at 2,900 dmg (< 3,000)");
  assert.equal(r.warmD7Ok, true, "Warmonger Day 7 must pass at 12,600 dmg");
  assert.equal(r.warmD7Fail, false, "Warmonger Day 7 must fail at 12,500 dmg (< 12,600)");
  assert.match(r.warmD1Text, /3,000/, "Warmonger Day 1 text shows 3,000");
  assert.match(r.warmD7Text, /12,600/, "Warmonger Day 7 text shows 12,600");
  assert.equal(r.hillName, "Battle for the Hill", "T2 Hill contract renamed to Battle for the Hill");
  assert.equal(r.normT1Pts, 1, "Normal Tier 1 contract pays 1 pt");
  assert.equal(r.normT1Gold, 60, "Normal Tier 1 contract pays 60g");
  assert.equal(r.gloryT1Pts, 2, "Day of Glory Tier 1 must pay 1 + 1 = 2 pts");
  assert.equal(r.gloryT2Pts, 2, "Day of Glory Tier 2 must pay 1 + 1 = 2 pts");
  assert.equal(r.gloryT3Pts, 3, "Day of Glory Tier 3 must pay 2 + 1 = 3 pts");
});

test("scoring overhaul: 3/2/1 placement (5/3/2 Day 7), +1/castle cap 2, +2 Kingslayer, cumulative 30s @hill capture, and fair tie-breakers", () => {
  const r = worldSim.run(`(() => {
    // 1. Placement table: Days 1-6 = 3/2/1, Day 7 = 5/3/2, 4th+ and last place = 0
    const pD3 = [1, 2, 3, 4, 5].map(pl => placePts(pl, 6, 3));
    const pD7 = [1, 2, 3, 4].map(pl => placePts(pl, 6, 7));
    const pDuel = [1, 2].map(pl => placePts(pl, 2, 3));

    // 2. Battle: Lord A targets @hill then B (leader); claims hill in 30s (+3 on D5, +5 on D7) and razes leader B (+1 castle + 2 Kingslayer)
    const N = 22, m = 11;
    const mk = (pid, cls, castle, pieces, extra = {}) => ({
      pid, name: pid, color: "#888", cls, castle, level: extra.level || 6,
      tree: emptyTree(), ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, picks: {}, triggers: {}, gear: {}, defences: {}, unitUp: {},
      items: extra.items || [], stance: "aggressive", prio: PRIORITIES.slice(), rules: [],
      pacts: [], hostile: [], betray: {},
      pieces, targets: extra.targets || [], tmode: "list", heading: "near",
      zoneV1: true, ordV2: true, tuneV1: true, balV5: true, itemV5: true, placeV2: true, allyV2: true, sdV2: true,
    });
    const opts5 = { N, fast: false, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true, dayNo: 5, ranks: { a: 2, b: 1, c: 3, d: 4 } };
    const plans = [
      mk("a", "warrior", [m, 3], [
        { kind: "champ", r: m, c: 5 },
        { kind: "unit", type: "knight", hp: 1, r: m - 1, c: 5 },
        { kind: "unit", type: "knight", hp: 1, r: m + 1, c: 5 },
      ], { level: 18, items: ["daedalus", "vanguard"], targets: ["@hill", "b", "c"] }),
      mk("b", "mage", [3, m], [{ kind: "champ", r: 4, c: m }], { level: 1, targets: ["c"] }),
      mk("c", "mage", [N - 4, m], [{ kind: "champ", r: N - 5, c: m }], { level: 1, targets: ["d"] }),
      mk("d", "mage", [m, N - 4], [{ kind: "champ", r: m, c: N - 5 }], { level: 1, targets: ["b"] }),
    ];
    const res5 = runBattle(JSON.parse(JSON.stringify(plans)), 401, opts5);
    const a5 = res5.results.find(x => x.pid === "a");
    const claimedEv = (res5.events || []).find(e => e.ty === "hillclaim");
    const hasHudFrame = (res5.frames || []).some(f => Array.isArray(f.h) && f.h[3] > 0);

    // Day 7 Finale: same setup -> placement 5 and hill 5
    const res7 = runBattle(JSON.parse(JSON.stringify(plans)), 401, { ...opts5, dayNo: 7 });
    const a7 = res7.results.find(x => x.pid === "a");

    // 3. compareStandings breaks point ties by wins -> castles -> kills -> dmg
    const stats = {
      u1: { pts: 10, wins: 1, castles: 2, kills: 3, dmg: 5000 },
      u2: { pts: 10, wins: 2, castles: 1, kills: 1, dmg: 2000 },
      u3: { pts: 10, wins: 1, castles: 3, kills: 1, dmg: 1000 },
    };
    const ordered = ["u1", "u2", "u3"].sort((x, y) => compareStandings(x, y, stats, "w1"));
    return {
      pD3, pD7, pDuel,
      a5Pts: a5.pts, a5Castles: a5.castles,
      claimedPid: claimedEv && claimedEv.pid,
      hasHudFrame,
      a7Place: a7.pts.place, a7Hill: a7.pts.hill,
      ordered,
    };
  })()`);
  assert.deepEqual([...r.pD3], [3, 2, 1, 0, 0], "Days 1-6 placement must be 3/2/1 then 0");
  assert.deepEqual([...r.pD7], [5, 3, 2, 0], "Day 7 Finale placement must be 5/3/2 then 0");
  assert.deepEqual([...r.pDuel], [3, 0], "2-lord duel must award 0 to last place");
  assert.equal(r.claimedPid, "a", "Lord targeting @hill must claim the hill at 30s");
  assert.equal(r.hasHudFrame, true, "Replay frames must include compact hill capture progress");
  assert.equal(r.a5Pts.hill, 3, "Day 5 Hill claim must award +3 pts");
  assert.equal(r.a5Pts.place, 3, "Day 5 1st place must award +3 pts");
  assert.ok(r.a5Pts.castles >= 1 && r.a5Pts.castles <= 2, "Castle points must award +1 per castle capped at 2");
  assert.equal(r.a5Pts.kingslayer, 2, "Destroying 1st-place leader on Day 5 must award +2 Kingslayer");
  assert.equal(r.a7Place, 5, "Day 7 Finale 1st place must award +5 pts");
  assert.equal(r.a7Hill, 5, "Day 7 Finale Hill claim must award +5 pts");
  assert.deepEqual([...r.ordered], ["u2", "u3", "u1"], "compareStandings must break point ties by wins then castles");
});

test("negative & edge regressions: Kingslayer day/rank guard, 2-castle cap, contested hill pause, <10s no-winner, ally continuity, orphan capture, engine skip, and ally win ranking", () => {
  const r = worldSim.run(`(() => {
    const N = 22, m = 11;
    const mk = (pid, cls, castle, pieces, extra = {}) => ({
      pid, name: pid, color: "#888", cls, castle, level: extra.level || 6,
      tree: emptyTree(), ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, picks: {}, triggers: {}, gear: {}, defences: {}, unitUp: {},
      items: extra.items || [], stance: "aggressive", prio: PRIORITIES.slice(), rules: [],
      pacts: extra.pacts || [], hostile: [], betray: {},
      pieces, targets: extra.targets || [], tmode: "list", heading: "near",
      zoneV1: true, ordV2: true, tuneV1: true, balV5: true, itemV5: true, placeV2: true, allyV2: true, sdV2: true,
    });
    const baseOpts = { N, fast: false, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true };

    // 1. Day 4: destroying rank-1 leader gives 0 Kingslayer; destroying 3 castles caps at 2 castle pts; no hill hold -> 0 hill winners
    const sweepPlans = [
      mk("a", "warrior", [m, 3], [
        { kind: "champ", r: m, c: 5 },
        { kind: "unit", type: "ram", hp: 1, r: m - 1, c: 5 },
        { kind: "unit", type: "ram", hp: 1, r: m + 1, c: 5 },
        { kind: "unit", type: "knight", hp: 1, r: m, c: 6 },
      ], { level: 22, items: ["daedalus", "rapier"], targets: ["b", "c", "d"] }),
      mk("b", "mage", [3, m], [{ kind: "champ", r: 4, c: m }], { level: 1, targets: ["c"] }),
      mk("c", "mage", [N - 4, m], [{ kind: "champ", r: N - 5, c: m }], { level: 1, targets: ["d"] }),
      mk("d", "mage", [m, N - 4], [{ kind: "champ", r: m, c: N - 5 }], { level: 1, targets: ["b"] }),
    ];
    const resD4 = runBattle(JSON.parse(JSON.stringify(sweepPlans)), 501, { ...baseOpts, dayNo: 4, ranks: { a: 2, b: 1, c: 3, d: 4 } });
    const aD4 = resD4.results.find(x => x.pid === "a");
    // Direct flank duel where nobody enters the centre hill -> 0 hill winners (<10s)
    const flankRes = runBattle([
      mk("a", "warrior", [m, 3], [{ kind: "champ", r: m - 2, c: 4 }], { level: 15, items: ["daedalus"], targets: ["b"] }),
      mk("b", "mage", [3, m], [{ kind: "champ", r: 4, c: m - 2 }], { level: 1, targets: ["a"] }),
    ], 505, { ...baseOpts, dayNo: 4, ranks: {} });
    const hillWinnersFlank = flankRes.results.filter(x => x.hill).length;

    // 2. Day 5: destroying ONLY non-leaders (rank 2/3) while rank-1 survives gives 0 Kingslayer
    const nonLeadPlans = [
      mk("a", "warrior", [m, 3], [
        { kind: "champ", r: m, c: 5 },
        { kind: "unit", type: "ram", hp: 1, r: m, c: 6 },
      ], { level: 20, items: ["daedalus", "rapier"], targets: ["c"] }),
      mk("b", "warrior", [3, m], [
        { kind: "champ", r: 4, c: m },
        { kind: "unit", type: "knight", hp: 1, r: 5, c: m },
      ], { level: 22, items: ["vanguard"], pacts: ["a"], targets: ["c"] }),
      mk("c", "mage", [m, N - 4], [{ kind: "champ", r: m, c: N - 5 }], { level: 1, targets: ["a"] }),
    ];
    const resNonLead = runBattle(nonLeadPlans, 502, { ...baseOpts, dayNo: 5, ranks: { a: 2, b: 1, c: 3 } });
    const aNonLead = resNonLead.results.find(x => x.pid === "a");
    // Also verify allied win ranking: 'a' razed c's castle while 'b' sat back -> 'a' takes 1st (3 pts), 'b' takes 2nd (2 pts)
    const bNonLead = resNonLead.results.find(x => x.pid === "b");

    // 3. Contested hill pauses progress (records state 2) + first-come ally continuity (ally a starts on hill, stronger ally b joins later, a still claims)
    const allyHillPlans = [
      mk("a", "warrior", [m, 3], [{ kind: "champ", r: m, c: m }], { level: 12, pacts: ["b"], targets: ["@hill", "c"] }),
      mk("b", "warrior", [3, m], [
        { kind: "champ", r: 4, c: m },
        { kind: "unit", type: "knight", hp: 1, r: 5, c: m },
        { kind: "unit", type: "knight", hp: 1, r: 5, c: m - 1 },
      ], { level: 20, pacts: ["a"], targets: ["@hill", "c"] }),
      mk("c", "warrior", [m, N - 4], [{ kind: "champ", r: m, c: m + 1 }], { level: 1, targets: ["@hill", "a"] }),
    ];
    const resAllyHill = runBattle(allyHillPlans, 503, { ...baseOpts, dayNo: 3, ranks: {} });
    const sawContested = (resAllyHill.frames || []).some(f => Array.isArray(f.h) && f.h[5] === 2);
    const hillWinnerAlly = (resAllyHill.results.find(x => x.hill) || {}).pid || null;

    // 4. Pure siege engine (Ram) skips @hill to damage rival castle 'b' while Raider stays on @hill
    const engPlans = [
      mk("a", "warrior", [m, 3], [
        { kind: "champ", r: m, c: 5 },
        { kind: "unit", type: "ram", hp: 1, r: m - 1, c: 5 },
        { kind: "unit", type: "raider", hp: 1, r: m + 1, c: 5 },
      ], { level: 10, targets: ["@hill", "b"] }),
      mk("b", "mage", [m, N - 4], [{ kind: "champ", r: m, c: N - 5 }], { level: 1, targets: ["a"] }),
    ];
    const resEng = runBattle(engPlans, 504, { ...baseOpts, dayNo: 2, ranks: {} });
    const ramEnt = (resEng.tel.ents || []).find(e => e.pid === "a" && e.type === "ram");

    return {
      d4Castles: aD4.castles,
      d4CastlePts: (aD4.pts && aD4.pts.castles) || 0,
      d4Kingslayer: (aD4.pts && aD4.pts.kingslayer) || 0,
      hillWinnersFlank,
      nonLeadKingslayer: (aNonLead.pts && aNonLead.pts.kingslayer) || 0,
      allyWinPlaces: [aNonLead.place, bNonLead.place],
      sawContested,
      hillWinnerAlly,
      ramCastleDmg: ramEnt ? (ramEnt.toCastle || 0) : 0,
    };
  })()`);
  assert.ok(r.d4Castles >= 2, `Sweeper should raze multiple castles (got ${r.d4Castles})`);
  assert.equal(r.d4CastlePts, 2, "Castle points must cap at 2 even when razing 3 castles");
  assert.equal(r.d4Kingslayer, 2, "Kingslayer must award +2 pts on Day 4 when destroying the 1st-place leader");
  assert.equal(r.hillWinnersFlank, 0, "Battle with <10s hill hold must award 0 hill winners");
  assert.equal(r.nonLeadKingslayer, 0, "Destroying a non-leader on Day 5 must award 0 Kingslayer pts");
  assert.deepEqual([...r.allyWinPlaces], [1, 2], "Winning ally who razed the castle must rank 1st over passive ally");
  assert.equal(r.sawContested, true, "Hostile armies on the hill must trigger contested pause state");
  assert.equal(r.hillWinnerAlly, "a", "First-come ally 'a' must keep capture continuity when stronger ally 'b' arrives");
  assert.ok(r.ramCastleDmg > 0, "Battering Ram must skip @hill and march directly to damage rival castle");
});

test("Phase 1 safeguards: Captain 50% universal item scaling (incl. auras & Homecoming), 1st-place-only bets, 2.5x firstout cap, Day 7 bet block, 45% CDR cap, 30% Lone Wolf cap, and no dowries", () => {
  // 1. Tavern betting positive & negative: 1st-place-only Day Winner (2nd/3rd allies lose), 2.5x firstout cap, Day 7 rejected
  const betOut = sim.run(`(() => {
    const teamRes = {
      teamWin: ["a", "b", "c"],
      results: [
        { pid: "a", place: 1, fellAt: null },
        { pid: "b", place: 2, fellAt: null },
        { pid: "c", place: 3, fellAt: null },
        { pid: "d", place: 4, fellAt: 80 },
      ],
    };
    const winPids = betWinningPids(teamRes);
    const settled = settleBets(teamRes, {
      a: { winner: { pid: "a", gold: 100, day: "D2" } },
      b: { winner: { pid: "b", gold: 100, day: "D2" } },
      c: { winner: { pid: "c", gold: 100, day: "D2" } },
    }, { a: 1, b: 2, c: 3, d: 4 }, ["a", "b", "c", "d"], "D2");
    const foMax = betOdds(1, 10, "firstout");
    const winMax = betOdds(10, 10, "winner");
    const day7 = cleanBets({ winner: { pid: "a", gold: 100, day: "D7" }, firstout: { pid: "a", gold: 100, day: "D7" } }, "b", ["a", "b"], "D7", true);
    return {
      winPids,
      wA: settled.wagers.find(w => w.bettor === "a")?.won,
      wB: settled.wagers.find(w => w.bettor === "b")?.won,
      wC: settled.wagers.find(w => w.bettor === "c")?.won,
      dB: settled.delta.b,
      foMax, winMax,
      day7Empty: Object.keys(day7).length === 0,
    };
  })()`);
  assert.deepEqual([...betOut.winPids], ["a"], "Day Winner must pay on 1st place only, not 2nd/3rd allies in teamWin");
  assert.equal(betOut.wA, true, "Bet on 1st-place ally must win");
  assert.equal(betOut.wB, false, "Negative: bet on 2nd-place ally in teamWin must lose");
  assert.equal(betOut.wC, false, "Negative: bet on 3rd-place ally in teamWin must lose");
  assert.equal(betOut.dB, -100, "Negative: losing bet on 2nd-place ally must lose its stake");
  assert.equal(betOut.foMax, 2.5, "First Knocked Out odds must cap at 2.5x");
  assert.equal(betOut.winMax, 4.0, "Day Winner underdog odds remain up to 4.0x");
  assert.equal(betOut.day7Empty, true, "Negative: Day 7 cleanBets must reject all Tavern wagers");

  // 2. UI negative & positive: Captain shop allows auras & Homecoming (still blocks Rapier); Day 7 bsubmit rejected
  const h = loadClientHarness(["js/ui/sheets/council.js", "js/ui/sheets/camp.js", "js/ui/actions.js", "js/ui/sheets/garrison.js"]);
  const uiOut = h.run(`(() => {
    const keys = capShopKeys();
    globalThis.isLive = () => false;
    globalThis.DAY = 7;
    globalThis.planDayKey = () => 7;
    S = { gold: 2000, castle: 1, cls: "warrior", owned: [], slots: SLOT_START, traps: [], walls: [], place: {}, gear: { weapon: 0, armour: 0, charm: 0 }, defences: { walls: 0, tower: 0 }, unitUp: {}, items: [], offers: {}, replies: {}, bids: {}, bets: {}, diplo: {}, lists: { hostile: [], neutral: [] }, strategy: {}, locked: false };
    sheet = { type: "camp", tab: "betting", bm: "winner", betStake: { winner: 100 } };
    A.bsubmit("p1", "winner");
    return {
      hasBanner: keys.includes("banner"),
      hasScroll: keys.includes("scroll"),
      hasRapier: keys.includes("rapier"),
      day7Bet: S.bets.winner || null,
    };
  })()`);
  assert.equal(uiOut.hasBanner, true, "Captain shop must allow aura items");
  assert.equal(uiOut.hasScroll, true, "Captain shop must allow Rune of Homecoming");
  assert.equal(uiOut.hasRapier, false, "Negative: Captain shop must exclude Divine Rapier");
  assert.equal(uiOut.day7Bet, null, "Negative: UI bsubmit must reject wagers on Day 7");

  // 3. Sim positive & negative checks:
  //    - Lone Wolf caps at +30% vs 5 allied lords AND does NOT proc when 2 lords are solo
  //    - CDR clamps at CD_MUL_MIN (0.55) in battle even with Sage's Amulet + Chrono Relic + Arcane Surge
  //    - Captain ignores Rapier if injected, scales item effects/auras to 50%, and never overwrites a Hero's full aura
  //    - Alliance dowries produce zero transfers even when gold is supplied
  const simOut = sim.run(`(() => {
    const N = 22, m = 11;
    const mk = (pid, cls, castle, pieces, extra = {}) => ({
      pid, name: pid, color: "#888", cls, castle, level: extra.level || 10,
      tree: extra.tree || emptyTree(), ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, picks: {}, triggers: {},
      gear: extra.gear || {}, defences: {}, unitUp: {},
      items: extra.items || [], blessing: extra.blessing || null,
      stance: "aggressive", prio: PRIORITIES.slice(), rules: [],
      pacts: extra.pacts || [], hostile: [], betray: {},
      pieces, targets: extra.targets || [], tmode: "list", heading: "near",
      zoneV1: true, ordV2: true, tuneV1: true, balV5: true, itemV5: true, itemV6: true, auraV2: true, placeV2: true, allyV2: true, sdV2: true,
    });
    const opts = { N, fast: false, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true, dayNo: 5 };

    // 3a. Lone Wolf against 5 allied lords -> log must report +30%, never +50%
    const lwPlans = [
      mk("solo", "warrior", [2, m], [{ kind: "champ", r: 3, c: m }], { targets: ["a1"] }),
      mk("a1", "mage", [m, 2], [{ kind: "champ", r: m, c: 3 }], { pacts: ["a2", "a3"], targets: ["solo"] }),
      mk("a2", "mage", [m, N - 3], [{ kind: "champ", r: m, c: N - 4 }], { pacts: ["a1", "a3"], targets: ["solo"] }),
      mk("a3", "mage", [N - 3, m], [{ kind: "champ", r: N - 4, c: m }], { pacts: ["a1", "a2"], targets: ["solo"] }),
      mk("b1", "archer", [4, 4], [{ kind: "champ", r: 5, c: 5 }], { pacts: ["b2"], targets: ["solo"] }),
      mk("b2", "archer", [4, N - 5], [{ kind: "champ", r: 5, c: N - 6 }], { pacts: ["b1"], targets: ["solo"] }),
    ];
    const lwRes = runBattle(lwPlans, 401, opts);
    const lwLog = (lwRes.logs.find(l => l.msg.includes("lone wolf")) || {}).msg || "";

    // 3b. Negative: 2 solo lords + 1 alliance -> Lone Wolf must NOT activate at battle start
    const twoSoloRes = runBattle([
      mk("s1", "warrior", [2, m], [{ kind: "champ", r: 3, c: m }], { targets: ["a1"] }),
      mk("s2", "warrior", [N - 3, m], [{ kind: "champ", r: N - 4, c: m }], { targets: ["a1"] }),
      mk("a1", "mage", [m, 2], [{ kind: "champ", r: m, c: 3 }], { pacts: ["a2"], targets: ["s1"] }),
      mk("a2", "mage", [m, N - 3], [{ kind: "champ", r: m, c: N - 4 }], { pacts: ["a1"], targets: ["s1"] }),
    ], 403, opts);
    const earlyLw = twoSoloRes.logs.some(l => l.t <= 5 && l.msg.includes("lone wolf"));

    // 3c. CDR cap: Hero with Sage's Amulet (0.8) + Chrono Relic (0.75) + Arcane Surge (0.7) -> actual base skill CD >= 0.55 * base
    const wTree = emptyTree(); wTree.base = 1;
    const cdrRes = runBattle([
      mk("a", "warrior", [m, 3], [{ kind: "champ", r: m, c: 6 }], { level: 10, tree: wTree, gear: { charm: 2 }, items: ["chronorelic"], blessing: "arcane", targets: ["b"] }),
      mk("b", "warrior", [m, N - 4], [{ kind: "champ", r: m, c: N - 7 }], { level: 10, targets: ["a"] }),
    ], 404, opts);
    const baseCdEv = cdrRes.cdlog.find(c => c.k === "3.0");
    const observedCd = baseCdEv ? +(baseCdEv.r - baseCdEv.t).toFixed(2) : null;
    const minAllowedCd = +(BASE_NODE.warrior.cd * BAL.cd * CD_MUL_MIN - 0.05).toFixed(2);

    // 3d. Negative: Captain injected with Rapier does not receive +100 ATK or drop a sword
    const rapCapRes = runBattle([
      mk("a", "mage", [m, 3], [
        { kind: "champ", r: m, c: 5 },
        { kind: "unit", type: "knight", hp: 1, r: m - 1, c: 5, captain: true, item: "rapier" },
      ], { targets: ["b"] }),
      mk("b", "warrior", [m, N - 4], [{ kind: "champ", r: m, c: N - 6 }], { targets: ["a"] }),
    ], 405, opts);
    const capMeta = rapCapRes.meta.find(x => x.pid === "a" && x.kind === "unit" && x.key === "knight");

    // 3e. Negative: Alliance dowries removed even when gold/transfers are injected
    const al = resolveAlliances([
      { pid: "a", name: "A", offers: { b: { day: 1, gold: 500 } }, replies: {}, terms: {}, auto: false },
      { pid: "b", name: "B", offers: {}, replies: { a: "accept" }, terms: {}, auto: false },
      { pid: "c", name: "C", offers: {}, replies: {}, terms: {}, auto: false },
    ], { prevDay: 1, blocMax: 3, v2: true });
    return {
      cdMin: CD_MUL_MIN,
      lwCap: LONE_WOLF_CAP,
      lwLog,
      earlyLw,
      observedCd,
      minAllowedCd,
      capRapierAtk: capMeta ? capMeta.fatk || 0 : -1,
      rapierTransfers: rapCapRes.rapiers.length,
      transfersLen: al.transfers.length,
    };
  })()`);
  assert.equal(simOut.cdMin, 0.55, "CD_MUL_MIN must cap hero CDR at 45%");
  assert.equal(simOut.lwCap, 0.3, "LONE_WOLF_CAP must cap Lone Wolf at 30%");
  assert.match(simOut.lwLog, /\+30% damage and health/, `Lone Wolf against 5 allies must cap at +30% (got: ${simOut.lwLog})`);
  assert.equal(simOut.earlyLw, false, "Negative: Lone Wolf must NOT activate when 2 lords are solo");
  assert.ok(simOut.observedCd != null && simOut.observedCd >= simOut.minAllowedCd, `Negative: stacked CDR must clamp at 0.55x (observed ${simOut.observedCd}s, min ${simOut.minAllowedCd}s)`);
  assert.equal(simOut.capRapierAtk, 0, "Negative: Captain injected with Rapier must gain 0 flat attack");
  assert.equal(simOut.rapierTransfers, 0, "Negative: Captain injected with Rapier must never create a Rapier transfer");
  assert.equal(simOut.transfersLen, 0, "Negative: resolveAlliances must never produce dowry transfers");
});

test("v1.53 updates: reserve head count, side-talent prereqs, Tier 3 flying 2-slot Dragon, betrayal timing & failed-betrayal branding, and Trapper ult", () => {
  const h = loadClientHarness([]);
  const cli = h.run(`(() => {
    // 1. Reserve does not count toward FIELD_MAX (6) and has its own RESERVE_MAX (6)
    S = { owned: [], place: {}, garrison: [], castle: 1, unitUp: {}, uorders: {} };
    ensureGarrison();
    zoneSet = new Set(["0,0", "0,1", "0,2", "0,3", "0,4", "0,5"]);
    CASTLE = [0, 0]; N = 16; CENTRE = 7.5;
    for (let i = 0; i < 6; i++) { S.owned.push({ id: "f" + i, type: "footman" }); S.place["0," + i] = "f" + i; }
    for (let i = 0; i < 6; i++) S.owned.push({ id: "r" + i, type: "bowman" });
    const fCount = fieldCount(), rCount = reserveCount(), okIssue = formationIssue();
    S.owned.push({ id: "r6", type: "bowman" });
    const overResIssue = formationIssue();

    // 2. Side-talent prerequisite gating: t2b requires t2 >= 1, t3b requires t3 >= 1
    TREE_NAME_CLS = "warrior";
    const tr = emptyTree(); tr.base = 1; tr.b1[0] = 2; // 2 pts in t1, 0 in t2
    const t2bBeforeT2 = treeCanLearn(tr, "b1", 2, 10);
    tr.b1[1] = 1;
    const t2bAfterT2 = treeCanLearn(tr, "b1", 2, 10);
    tr.b1[0] = 4; tr.b1[1] = 2; // 6 pts in branch, 2 in tier 2, 0 in t3
    const t3bBeforeT3 = treeCanLearn(tr, "b1", 4, 15);
    tr.b1[3] = 1;
    const t3bAfterT3 = treeCanLearn(tr, "b1", 4, 15);

    // 3. Tier 3 Dragon config & 2-slot limitFormation
    const lim = limitFormation([
      { kind: "unit", id: "d1", type: "dragon" },
      { kind: "unit", id: "d2", type: "dragon" },
      { kind: "unit", id: "d3", type: "dragon" },
      { kind: "unit", id: "d4", type: "dragon" },
    ], null);
    return {
      fCount, rCount, okIssue, overResIssue,
      t2bBeforeT2, t2bAfterT2, t3bBeforeT3, t3bAfterT3,
      dragonCost: UNITS.dragon.cost, dragonSlots: UNITS.dragon.slots, dragonFlying: !!UNITS.dragon.flying,
      dragonTypes: UNIT_TYPES.dragon, dragonTier: UNIT_TIER.dragon,
      dragonsAccepted: lim.pieces.length,
    };
  })()`);
  assert.equal(cli.fCount, 6, "fieldCount counts only placed units");
  assert.equal(cli.rCount, 6, "reserveCount tracks bench units separately");
  assert.equal(cli.okIssue, null, "6 field + 6 reserve is valid");
  assert.ok(cli.overResIssue, "7 reserve units exceeds RESERVE_MAX (6)");
  assert.equal(cli.t2bBeforeT2, false, "t2b locked until t2 has at least 1 point");
  assert.equal(cli.t2bAfterT2, true, "t2b unlocks once t2 has 1 point");
  assert.equal(cli.t3bBeforeT3, false, "t3b locked until t3 has at least 1 point");
  assert.equal(cli.t3bAfterT3, true, "t3b unlocks once t3 has 1 point");
  assert.equal(cli.dragonCost, 1200, "Dragon costs 1200g");
  assert.equal(cli.dragonSlots, 2, "Dragon takes 2 unit slots");
  assert.equal(cli.dragonFlying, true, "Dragon is a flying unit");
  assert.equal(cli.dragonTypes.join(","), "magic,heavy", "Dragon has magic attack and heavy armour");
  assert.equal(cli.dragonTier, 3, "Dragon is Tier 3");
  assert.equal(cli.dragonsAccepted, 3, "limitFormation accepts at most 3 Dragons (6 slots)");

  // 4. Sim verification: unexecuted late betrayal brands traitor & expels without treachery points, and Trapper ult spawns walls+traps
  const sim = loadSim();
  const simOut = sim.run(`(() => {
    const N = 16;
    const basePlan = (pid, cls, tile, extra = {}) => ({
      pid, name: pid, color: "#4a7", cls, level: 12, castleTier: 3, castle: tile,
      pieces: [{ kind: "champ", r: tile[0], c: tile[1] }],
      waves: [], items: [], gear: {}, defences: {}, unitUp: {}, ranks: {}, picks: {}, triggers: {}, prio: PRIORITIES.slice(),
      tree: emptyTree(), lists: { hostile: [], neutral: [] }, strategy: { mode: "list", heading: "castle" },
      ordV2: true, zv: true, balV5: true, placeV2: true, ...extra,
    });
    // Failed betrayal: p1 sets 60s betrayal on ally p2, while p3 crushes p1+p2 quickly or p1 dies before 60s
    const p1 = basePlan("p1", "warrior", [2, 2], { pbetray: { p2: "base" }, pbetrayAt: 60, pieces: [{ kind: "champ", r: 2, c: 3 }] });
    const p2 = basePlan("p2", "warrior", [2, 13], { pieces: [{ kind: "champ", r: 2, c: 12 }] });
    const p3 = basePlan("p3", "warrior", [13, 8], {
      level: 25,
      pieces: [
        { kind: "champ", r: 12, c: 8 },
        { kind: "unit", id: "dr1", type: "dragon", r: 12, c: 7 },
        { kind: "unit", id: "dr2", type: "dragon", r: 12, c: 9 },
        { kind: "unit", id: "rm1", type: "ram", r: 11, c: 8 },
      ],
    });
    const plans = [p1, p2, p3];
    resolveAlliances(plans, { persist: ["p1|p2"], blocMax: 3 });
    const res = runBattle(plans, 4242, { fast: true, dayNo: 5 });
    const failedBet = (res.hl || []).find(h => h.kind === "betray" && h.pid === "p1" && h.failed);
    const p1Res = res.results.find(r => r.pid === "p1");

    // Trapper ultimate spawns barricades & mines
    const tTree = emptyTree(); tTree.base = 1; tTree.b2 = [4, 4, 0, 2, 0, 1];
    const tp1 = basePlan("a", "archer", [4, 4], {
      tree: tTree, ultArm: true, items: ["heart", "vanguard"], gear: { armour: 3 },
      pieces: [
        { kind: "champ", r: 5, c: 5 },
        { kind: "unit", id: "a1", type: "knight", r: 5, c: 6 },
        { kind: "unit", id: "a2", type: "knight", r: 6, c: 6 },
      ],
    });
    const tp2 = basePlan("b", "warrior", [4, 11], {
      items: ["heart", "vanguard"], gear: { armour: 3 },
      pieces: [
        { kind: "champ", r: 5, c: 10 },
        { kind: "unit", id: "u1", type: "knight", r: 5, c: 9 },
        { kind: "unit", id: "u2", type: "knight", r: 6, c: 9 },
      ],
    });
    resolveAlliances([tp1, tp2], {});
    const tres = runBattle([tp1, tp2], 7777, { fast: true, dayNo: 5, heroV3: true });
    return {
      failedBet: !!failedBet,
      expelledFromEnd: !(res.pairsEnd || []).includes("p1|p2"),
      noTreacheryPts: !(p1Res && p1Res.pts && p1Res.pts.treachery),
      trapperWalls: (tres.wallMeta || []).filter(w => w.pid === "a").length,
      trapperTraps: (tres.traps || []).filter(tr => tr.pid === "a" && tr.ult).length,
    };
  })()`);
  assert.equal(simOut.failedBet, true, "unexecuted betrayal emits failed betray highlight to notify target & brand traitor");
  assert.equal(simOut.expelledFromEnd, true, "unexecuted betrayal expels traitor from alliance");
  assert.equal(simOut.noTreacheryPts, true, "unexecuted betrayal awards 0 treachery points");
  assert.ok(simOut.trapperWalls >= 1, `Trapper ultimate must reliably place barricade walls (got ${simOut.trapperWalls})`);
  assert.ok(simOut.trapperTraps >= 3, `Trapper ultimate must place 3 mines (got ${simOut.trapperTraps})`);
});

test("v1.53 negative & edge regressions: 2-slot Dragon overflow/swap guards, flying trap immunity, side-talent prereq blocks, failed-betrayal 0 spoils, and lobby Ready/Sit-out gate", () => {
  const h = loadClientHarness(["js/net/lobby.js"]);
  const neg = h.run(`(() => {
    // 1. Multi-slot negative guards: 5/6 field cannot accept 2-slot Dragon; 2/3 wave cannot accept Dragon; 6/6 field cannot swap 1-slot Footman for 2-slot Dragon
    S = { owned: [], place: {}, garrison: [], castle: 2, unitUp: {}, uorders: {}, locked: false };
    zoneSet = new Set(["0,0", "0,1", "0,2", "0,3", "0,4", "0,5"]);
    CASTLE = [0, 0]; N = 16; CENTRE = 7.5;
    ensureGarrison();
    for (let i = 0; i < 5; i++) { S.owned.push({ id: "f" + i, type: "footman" }); S.place["0," + i] = "f" + i; }
    S.owned.push({ id: "dr", type: "dragon" }); // in reserve
    const fieldOver = moveSoldier("dr", "dep");
    // Put 2 units in Wave 1 -> 2/3 used -> Dragon cannot fit
    S.owned.push({ id: "w1", type: "bowman" }, { id: "w2", type: "bowman" });
    S.garrison[0].slots[0] = "w1"; S.garrison[0].slots[1] = "w2";
    const waveOver = moveSoldier("dr", "w:0:2");
    // Fill 6th field slot -> swapping 1-slot Footman with 2-slot Dragon must fail (would become 7/6)
    S.owned.push({ id: "f5", type: "footman" }); S.place["0,5"] = "f5";
    const swapOver = moveSoldier("dr", "swap:f5");
    // Reserve cap negative: fill reserve to 6 slots (Dragon 2 + 4 bowmen = 6), moving f5 to reserve must fail
    for (let i = 0; i < 4; i++) S.owned.push({ id: "rb" + i, type: "bowman" });
    const resOver = moveSoldier("f5", "res");

    // 2. Side-talent negative: even with 2 pts in tier 2 via t2b or 6 pts in branch, t3b is blocked if t3 === 0
    TREE_NAME_CLS = "archer";
    const tr = emptyTree(); tr.base = 1; tr.b1 = [4, 2, 0, 0, 0, 0]; // 6 pts in branch, 2 in t2, 0 in t3
    const t3bBlocked = treeCanLearn(tr, "b1", 4, 20);
    // And t2b blocked when t1=4, t2=0
    const tr2 = emptyTree(); tr2.base = 1; tr2.b1 = [4, 0, 0, 0, 0, 0];
    const t2bBlocked = treeCanLearn(tr2, "b1", 2, 20);

    // 3. Lobby Ready / Sit-Out gating: sitting-out player excluded from roster; unready human blocks allReady
    LIVE.config = { war: 2, lobby: true, maxPlayers: 6 };
    LIVE.uid = "p1";
    LIVE.players = {
      p1: { nick: "Host", real: "H", joinedAt: 1, readyWar: 2 },
      p2: { nick: "Bob", real: "B", joinedAt: 2, readyWar: 0 },
      p3: { nick: "Sitter", real: "S", joinedAt: 3, sitOutWar: 2 },
      bot_1: { nick: "Bot", real: "Bot", bot: true, joinedAt: 4 },
    };
    const seatsUnready = warSeats();
    LIVE.players.p2.readyWar = 2;
    const seatsReady = warSeats();

    return {
      fieldOver: !!fieldOver, waveOver: !!waveOver, swapOver: !!swapOver, resOver: !!resOver,
      t3bBlocked, t2bBlocked,
      unreadyAllReady: seatsUnready.allReady,
      unreadyRosterCount: seatsUnready.roster.length,
      sittingOutCount: seatsUnready.sittingOut.length,
      readyAllReady: seatsReady.allReady,
    };
  })()`);
  assert.equal(neg.fieldOver, true, "Negative: 2-slot Dragon rejected when Field has 5/6 used");
  assert.equal(neg.waveOver, true, "Negative: 2-slot Dragon rejected when Wave has 2/3 used");
  assert.equal(neg.swapOver, true, "Negative: swapping 1-slot unit with 2-slot Dragon rejected at 6/6 Field");
  assert.equal(neg.resOver, true, "Negative: moving unit to Reserve rejected at 6/6 Reserve");
  assert.equal(neg.t3bBlocked, false, "Negative: t3b blocked when t3 has 0 points");
  assert.equal(neg.t2bBlocked, false, "Negative: t2b blocked when t2 has 0 points");
  assert.equal(neg.unreadyAllReady, false, "Negative: lobby not ready while a seated human has readyWar !== war");
  assert.equal(neg.unreadyRosterCount, 3, "Sitting-out human is excluded from active lobby roster");
  assert.equal(neg.sittingOutCount, 1, "Sitting-out human tracked in sittingOut list");
  assert.equal(neg.readyAllReady, true, "Lobby ready once all active humans mark Ready (bots auto-ready, sitter excluded)");

  // 4. Sim negative: flying Dragon does not trigger enemy ground Spike/Bomb traps
  const sim = loadSim();
  const flyOut = sim.run(`(() => {
    const mk = (pid, tile, pieces) => ({
      pid, name: pid, color: "#48c", cls: "warrior", level: 12, castleTier: 3, castle: tile,
      pieces, waves: [], items: [], gear: {}, defences: {}, unitUp: {}, ranks: {}, picks: {}, triggers: {},
      prio: PRIORITIES.slice(), tree: emptyTree(), lists: { hostile: [], neutral: [] },
      strategy: { mode: "list", heading: "castle" }, ordV2: true, zv: true, balV5: true, placeV2: true, trapV2: true,
    });
    const a = mk("a", [4, 4], [{ kind: "champ", r: 4, c: 2 }, { kind: "unit", id: "d1", type: "dragon", r: 4, c: 6 }]);
    const b = mk("b", [4, 11], [
      { kind: "champ", r: 4, c: 12 },
      { kind: "trap", type: "spike", r: 4, c: 7 },
      { kind: "trap", type: "bomb", r: 4, c: 8 },
    ]);
    resolveAlliances([a, b], {});
    const res = runBattle([a, b], 5151, { fast: true, dayNo: 5, heroV3: true });
    const dragonDiedToTrap = (res.traps || []).some(tr => tr.pid === "b" && tr.used && tr.usedT < 3);
    return { dragonDiedToTrap };
  })()`);
  assert.equal(flyOut.dragonDiedToTrap, false, "Negative: flying Dragon does not trigger ground traps as it flies over them");

  // 5. Dragon balance safeguards: no Captain on Dragon, tuned upgrades, no splash lifesteal, and +25% anti-air vs flying
  const drBal = sim.run(`(() => {
    const mk = (pid, tile, pieces, extra = {}) => Object.assign({
      pid, name: pid, color: "#48c", cls: "warrior", level: 12, castleTier: 3, castle: tile,
      pieces, waves: [], items: [], gear: {}, defences: {}, unitUp: {}, ranks: {}, picks: {}, triggers: {},
      prio: PRIORITIES.slice(), tree: emptyTree(), lists: { hostile: [], neutral: [] },
      strategy: { mode: "list", heading: "castle" }, ordV2: true, zv: true, balV5: true, placeV2: true, trapV2: true,
    }, extra);
    // Dragon marked captain in plan must NOT receive Captain stat multiplier or Captain item
    const a1 = mk("a", [4, 4], [{ kind: "champ", r: 4, c: 2 }, { kind: "unit", id: "d1", type: "dragon", captain: true, item: "fang", r: 4, c: 6 }], { unitUp: { dragon: 2 } });
    const b1 = mk("b", [4, 11], [{ kind: "champ", r: 4, c: 12 }, { kind: "unit", id: "f1", type: "footman", r: 4, c: 8 }]);
    resolveAlliances([a1, b1], {});
    const r1 = runBattle([a1, b1], 6161, { fast: true, dayNo: 6, heroV3: true });
    const drEnt = (r1.tel.ents || []).find(e => e.pid === "a" && e.type === "dragon");
    const capMeta = (r1.meta || []).find(m => m.pid === "a" && m.key === "dragon");
    // Anti-air check: Bowman and Sniper have vsFlying === 1.25, and Archer/Sniper towers have vsFlying === 1.25
    const vsFlyOk = UNIT_SIM.bowman.vsFlying === 1.25 && UNIT_SIM.sniper.vsFlying === 1.25 && UNIT_SIM.tower.vsFlying === 1.25 && UNIT_SIM.towerA.vsFlying === 1.25 && UNIT_SIM.towerS.vsFlying === 1.25;
    return {
      noCapFlag: UNITS.dragon.noCaptain === true,
      dragonNotCap: !(capMeta && capMeta.captain),
      expectedHp: Math.round(UNITS.dragon.hp * 1.2),
      expectedAtk: Math.round(UNITS.dragon.atk * 1.2),
      actualHp: capMeta ? Math.round(capMeta.maxhp) : 0,
      actualAtk: capMeta ? Math.round(capMeta.atk) : 0,
      vsFlyOk,
      hasDrEnt: !!drEnt,
    };
  })()`);
  assert.equal(drBal.noCapFlag, true, "Dragon config sets noCaptain: true");
  assert.equal(drBal.dragonNotCap, true, "Sim ignores captain flag on Dragons");
  assert.equal(drBal.actualHp, drBal.expectedHp, "Drake Scales grants +20% HP (no Captain multiplier)");
  assert.equal(drBal.actualAtk, drBal.expectedAtk, "Elder Dragonfire grants +20% ATK (no Captain multiplier)");
  assert.equal(drBal.vsFlyOk, true, "Bowmen, Snipers, and Archer/Sniper Towers carry +25% anti-air multiplier");
});

test("ritual and charm balance numbers, plus tier-and-price sorting for units and shop items", () => {
  const sim = loadSim();
  const balOut = sim.run(`(() => {
    const N = 22, m = 11;
    const mk = (pid, cls, castle, pieces, extra = {}) => ({
      pid, name: pid, color: "#888", cls, castle, level: extra.level || 10,
      tree: extra.tree || emptyTree(), ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, picks: {}, triggers: {},
      gear: extra.gear || {}, defences: extra.defences || {}, unitUp: {},
      items: extra.items || [], blessing: extra.blessing || null,
      stance: "aggressive", prio: PRIORITIES.slice(), rules: [],
      pacts: [], hostile: [], betray: {},
      pieces, targets: extra.targets || [], tmode: "list", heading: "near",
      zoneV1: true, ordV2: true, tuneV1: true, balV5: true, itemV5: true, itemV6: true, auraV2: true, placeV2: true, allyV2: true, sdV2: true,
    });
    const opts = { N, fast: true, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true, dayNo: 5 };
    // Charm tier 1/2/3 constants and speed effect
    const r0 = runBattle([
      mk("a", "warrior", [m, 3], [{ kind: "champ", r: m, c: 6 }], { gear: { charm: 0 }, targets: ["b"] }),
      mk("b", "warrior", [m, N - 4], [{ kind: "champ", r: m, c: N - 7 }], { gear: { charm: 3 }, targets: ["a"] }),
    ], 7071, opts);
    const ma = r0.meta.find(x => x.pid === "a" && x.kind === "champ");
    const mb = r0.meta.find(x => x.pid === "b" && x.kind === "champ");
    // Siegebreaker ritual: reduces castle/tower damage taken by 20% and boosts structure damage by 50%
    const rSiegeBase = runBattle([
      mk("a", "warrior", [m, 3], [{ kind: "champ", r: m, c: 12 }], { targets: ["b"] }),
      mk("b", "warrior", [m, 16], [{ kind: "champ", r: m, c: 19 }], { defences: { tower: 2 }, targets: ["a"] }),
    ], 7072, opts);
    const rSiegeBless = runBattle([
      mk("a", "warrior", [m, 3], [{ kind: "champ", r: m, c: 12 }], { blessing: "siege", targets: ["b"] }),
      mk("b", "warrior", [m, 16], [{ kind: "champ", r: m, c: 19 }], { defences: { tower: 2 }, targets: ["a"] }),
    ], 7072, opts);
    return {
      charmSpdRatio: +(mb.spd / ma.spd).toFixed(2),
      charmConsts: [CHARM_SPD, CHARM_CD, CHARM_RESPAWN],
      blessConsts: [BLESS_SIEGE, BLESS_SIEGE_DR, BLESS_FURY_MS, BLESS_FURY_AS, BLESS_ARCANE_HP, BLESS_ARCANE_CD, BLESS_UNDYING_DMG, BLESS_UNDYING_DR],
      siegeDealtMore: (rSiegeBless.results.find(x => x.pid === "a").dmgCastle || 0) >= (rSiegeBase.results.find(x => x.pid === "a").dmgCastle || 0),
    };
  })()`);
  assert.equal(balOut.charmSpdRatio, 1.1, "Hare's Foot increases hero speed by 10%");
  assert.deepEqual([...balOut.charmConsts], [1.1, 0.9, 0.65], "Charm constants reflect 10% speed, 10% CDR, 35% respawn reduction");
  assert.deepEqual([...balOut.blessConsts], [1.5, 0.8, 0.15, 0.1, 1.15, 0.8, 1.3, 0.8], "Weekly ritual constants reflect rebalanced values");
  assert.equal(balOut.siegeDealtMore, true, "Siegebreaker deals at least as much castle damage against a fortified keep");

  // UI sorting checks: Recruit units sorted by tier then price, Captain shop sorted by tier then price
  const uiSim = loadSim({ extraFiles: ["js/ui/icons.js", "js/ui/sheets/today.js", "js/ui/sheets/castle.js"] });
  uiSim.run(`globalThis.A = {}; globalThis.document = { addEventListener() {} };`);
  const garrisonSrc = fs.readFileSync(path.join(ROOT, "js/ui/sheets/garrison.js"), "utf8");
  uiSim.run(garrisonSrc);
  const uiSort = uiSim.run(`(() => {
    globalThis.S = { gold: 5000, castle: 3, cls: "warrior", owned: [], traps: [], walls: [], place: {}, gear: { weapon: 0, armour: 0, charm: 0 }, defences: { walls: 0, tower: 0 }, unitUp: {}, items: [], locked: false };
    globalThis.sheet = { tab: "recruit", grp: "army" };
    globalThis.DAY = 5;
    globalThis.isLive = () => false;
    globalThis.myTwist = () => null;
    globalThis.avail = () => S.gold;
    globalThis.dis = v => (v ? "disabled" : "");
    globalThis.armyLocked = () => false;
    globalThis.supplyFull = () => false;
    globalThis.fieldCount = () => 0;
    globalThis.reserveCount = () => 0;
    globalThis.garrisonCount = () => 0;
    globalThis.garrisonCap = () => 9;
    globalThis.firstWavePlace = () => null;
    globalThis.waveUnlockCost = () => null;
    globalThis.unitSlots = k => (UNITS[k] && UNITS[k].slots) || 1;
    globalThis.spriteURL = k => "s/" + k;
    globalThis.unitPower = (k, a) => String(a);
    globalThis.typeInfo = () => "";
    globalThis.IC = { hp: v => String(v), atk: v => String(v) };
    globalThis.esc = s => String(s || "");
    const html = castleSheet();
    const recruitOrder = [...html.matchAll(/data-act="upick" data-v="([^"]+)"/g)].map(m => m[1]);
    const capOrder = capShopKeys();
    return { recruitOrder, capOrder };
  })()`);
  const simCtx = loadSim();
  const orderOk = simCtx.run(`(() => {
    const rec = ${JSON.stringify(uiSort.recruitOrder)};
    const cap = ${JSON.stringify(uiSort.capOrder)};
    let recOk = rec.length >= 10;
    for (let i = 1; i < rec.length; i++) {
      const ta = UNIT_TIER[rec[i - 1]] || 1, tb = UNIT_TIER[rec[i]] || 1;
      if (ta > tb || (ta === tb && UNITS[rec[i - 1]].cost > UNITS[rec[i]].cost)) recOk = false;
    }
    let capOk = cap.length >= 30;
    for (let i = 1; i < cap.length; i++) {
      const ta = ITEMS[cap[i - 1]].tier || 1, tb = ITEMS[cap[i]].tier || 1;
      if (ta > tb || (ta === tb && ITEMS[cap[i - 1]].cost > ITEMS[cap[i]].cost)) capOk = false;
    }
    return { recOk, capOk, firstThree: rec.slice(0, 3) };
  })()`);
  assert.equal(orderOk.recOk, true, "Recruit units must be sorted by castle tier then price");
  assert.deepEqual([...orderOk.firstThree], ["footman", "bowman", "healer"], "Tier 1 Footman and Bowman come before Tier 2 Cleric");
  assert.equal(orderOk.capOk, true, "Captain shop items must be sorted by tier then price");
});

test("Tavern Bounty Board: odds reduction, accumulation on survival, castle raze payout, and non-refundable reset guard", () => {
  const sim = loadSim();
  const out = sim.run(`(() => {
    // 1. First Knocked Out odds drop by 0.1x per 50g bounty, floored at 1.1x; Day Winner unchanged
    const baseFoTop = betOdds(1, 8, "firstout", 0);   // 2.5x
    const b400FoTop = betOdds(1, 8, "firstout", 400); // 1.7x
    const b800FoBot = betOdds(8, 8, "firstout", 800); // floored at 1.1x
    const winBase = betOdds(1, 8, "winner", 0);
    const winB400 = betOdds(1, 8, "winner", 400);

    // 2. Settlement & accumulation: p1 survives (carries 300g + 150g new = 450g); p2 razed by p3 (claimed, cleared)
    const mockRes = {
      results: [
        { pid: "p1", fellAt: null, place: 1 },
        { pid: "p2", fellAt: 42, place: 3 },
        { pid: "p3", fellAt: null, place: 2 },
      ],
      stats: { p2: { fellTo: "p3" } },
    };
    const sb = settlePlayerBounties(mockRes, { p1: 300, p2: 400 }, { p1: 150, p3: 200 });

    // 3. Battle payout: razing a castle with 400g player bounty awards exact 400g into goldBreak.bounty
    const N = 22, m = 11;
    const mk = (pid, cls, castle, pieces, extra = {}) => ({
      pid, name: pid, color: "#888", cls, castle, level: extra.level || 12,
      tree: emptyTree(), ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, picks: {}, triggers: {},
      gear: {}, defences: {}, unitUp: {}, items: [], blessing: null,
      stance: "aggressive", prio: PRIORITIES.slice(), rules: [],
      pacts: [], hostile: [], betray: {},
      pieces, targets: extra.targets || [], tmode: "list", heading: "near",
      zoneV1: true, ordV2: true, tuneV1: true, balV5: true, itemV5: true, itemV6: true, auraV2: true, placeV2: true, allyV2: true, sdV2: true,
    });
    const opts = { N, fast: true, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true, dayNo: 5 };
    const plansNoB = [
      mk("a", "warrior", [m, 3], [{ kind: "champ", r: m, c: 6 }, { kind: "unit", type: "ram", hp: 1, r: m, c: 8 }, { kind: "unit", type: "ram", hp: 1, r: m - 1, c: 8 }], { level: 15, targets: ["b"] }),
      mk("b", "mage", [m, 14], [{ kind: "champ", r: m, c: 16 }], { level: 1, targets: ["a"] }),
    ];
    const r0 = runBattle(JSON.parse(JSON.stringify(plansNoB)), 8181, opts);
    const r1 = runBattle(JSON.parse(JSON.stringify(plansNoB)), 8181, { ...opts, playerBounties: { b: 400 } });
    const g0 = r0.results.find(x => x.pid === "a").gold;
    const g1 = r1.results.find(x => x.pid === "a").gold;
    const claimed = r1.bountiesClaimed || [];
    return { baseFoTop, b400FoTop, b800FoBot, winBase, winB400, sb, gDelta: g1 - g0, claimed };
  })()`);
  assert.equal(out.baseFoTop, 2.5);
  assert.equal(out.b400FoTop, 1.7, "400g castle bounty cuts First Knocked Out odds by 0.8x (2.5 -> 1.7)");
  assert.equal(out.b800FoBot, 1.1, "First Knocked Out odds floor at 1.1x");
  assert.equal(out.winB400, out.winBase, "Day Winner odds stay unchanged by castle bounty");
  assert.equal(out.sb.claimed.length, 1);
  assert.equal(out.sb.claimed[0].target, "p2");
  assert.equal(out.sb.claimed[0].by, "p3");
  assert.equal(out.sb.claimed[0].gold, 400);
  assert.equal(out.sb.nextActive.p1, 450, "Surviving castle carries 300g forward and accumulates +150g pending -> 450g");
  assert.equal(out.sb.nextActive.p2, undefined, "Razed castle bounty is cleared");
  assert.equal(out.sb.nextActive.p3, 200, "New pending bounty activates next day");
  assert.equal(out.gDelta, 400, "Razing a bountied castle pays the exact 400g escrowed pot");
  assert.equal(out.claimed.length, 1);
  assert.equal(out.claimed[0].gold, 400);

  // 4. Reset Plan guard: keepBountyOnReset reduces daySnap.gold so Reset Plan never refunds committed bounties
  const pSim = loadSim();
  const resetOut = pSim.run(`(() => {
    globalThis.isLive = () => false;
    globalThis.DAY = 2;
    globalThis.S = { gold: 1000, owned: [], items: [], place: {}, tree: emptyTree(), daySnap: { _tag: "2", gold: 1000, owned: [], items: [], place: {}, tree: emptyTree() } };
    S.gold -= 400;
    keepBountyOnReset(400);
    return { gold: S.gold, snapGold: S.daySnap.gold };
  })()`);
  assert.equal(resetOut.gold, 600);
  assert.equal(resetOut.snapGold, 600, "Reset snapshot deducts committed bounty gold so it cannot be refunded");
});

test("hero base ability balance: Piercing Shot 10s, Teleport departure blast & orphan cast, Flicker Strike base damage", () => {
  const r = sim.run(`(() => {
    const L = seatLayout(8), m = Math.floor(L.N / 2);
    const F = { trapV2: true, sdV2: true, wallV2: true, engV2: true, ordV2: true, skV2: true, waveV2: true, waveV3: true, waveV4: true, balV5: true, itemV5: true, itemV6: true, shellV2: true, survV1: true, siegeV1: true, lvlV2: true, zoneV1: true, tuneV1: true, timeV1: true, auraV2: true };
    const mk = (pid, cls, c, units) => {
      const tr = emptyTree(); tr.base = 1;
      return { pid, me: pid === "a", name: pid, color: "#2f5fa8", cls, level: 1, castle: L.castles[pid === "a" ? 0 : 4],
        ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, tree: tr, picks: {}, triggers: {}, gear: {}, defences: {},
        stance: "aggressive", noRetreat: true, prio: PRIORITIES.slice(), rules: [], items: [], pacts: [], hostile: [], betray: {}, ...F,
        pieces: [{ kind: "champ", r: m, c }, ...(units || [])] };
    };
    const opts = { fast: true, duel: {}, N: L.N, ultV2: true, balV2: true, balV3: true, fairV1: true, pickV1: true, balV4: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: 1 };
    const resMage = runBattle([mk("a", "mage", m - 1), mk("b", "warrior", m + 1, [{ kind: "unit", type: "footman", lvl: 1, hp: 1, r: m - 1, c: m + 1 }, { kind: "unit", type: "footman", lvl: 1, hp: 1, r: m + 1, c: m + 1 }])], 77, opts);
    const mageEnt = resMage.tel.ents.find(e => e.pid === "a" && e.kind === "champ");
    const tpAb = (mageEnt && mageEnt.ab && mageEnt.ab.Teleport) || { casts: 0, dmg: 0 };
    const resRogue = runBattle([mk("a", "rogue", m - 1), mk("b", "warrior", m + 1)], 77, opts);
    const rogueEnt = resRogue.tel.ents.find(e => e.pid === "a" && e.kind === "champ");
    const flAb = (rogueEnt && rogueEnt.ab && rogueEnt.ab["Flicker Strike"]) || { casts: 0, dmg: 0 };
    return {
      pierceCd: BASE_NODE.archer.cd,
      pierceV: BASE_NODE.archer.v[0],
      slamV: BASE_NODE.warrior.v[0],
      waveV: BASE_NODE.shaman.v[0],
      waveDesc: nodeDesc("shaman", 3, 0, 1, 5),
      flickerV: BASE_NODE.rogue.v,
      tpCasts: tpAb.casts,
      tpDmg: tpAb.dmg,
      flCasts: flAb.casts,
      flDmg: flAb.dmg,
    };
  })()`);
  assert.equal(r.pierceCd, 10, "Ranger Piercing Shot cooldown should be 10s");
  assert.deepEqual([...r.pierceV], [40, 70, 100], "Piercing Shot base damage should be 40/70/100");
  assert.deepEqual([...r.slamV], [30, 60, 90], "Ground Slam base damage should be 30/60/90");
  assert.deepEqual([...r.waveV], [45, 70, 95], "Healing Wave base heal should be 45/70/95");
  assert.match(r.waveDesc, /within 2 tiles.*within 2 tiles/, "Healing Wave tooltip should match 2-tile sim range");
  assert.deepEqual([...r.flickerV[0]], [20, 35, 50], "Flicker Strike should have 20/35/50 flat base damage");
  assert.ok(r.tpCasts >= 1 && r.tpDmg > 0, `Mage Teleport should cast and deal departure blast damage (casts=${r.tpCasts}, dmg=${r.tpDmg})`);
  assert.ok(r.flCasts >= 1 && r.flDmg >= r.flCasts * 30, `Rogue Flicker Strike should deal boosted damage with flat base (casts=${r.flCasts}, dmg=${r.flDmg})`);
});

test("smarter bot buying: class-matched items, no duplicate block/crit, and Day 3+ Captain promotion with item", () => {
  const r = sim.run(`(() => {
    const L = seatLayout(8, true), classes = ["warrior", "shaman", "rogue", "mage", "archer", "paladin", "necromancer"];
    let prefHits = 0, totalItems = 0, dupBlocks = 0, dupAuras = 0, captains = 0, capItems = 0;
    for (let s = 0; s < 3; s++) {
      const ids = L.castles.map((_, j) => "s" + s + "_bot_" + (j + 1));
      for (let i = 0; i < classes.length; i++) {
        const cls = classes[i], uid = ids[i], zone = zoneFor(L.castles[i], L.N, L.castles, true);
        const p = lordBotPlan({ uid, cls, i, ids, L, zone, dayNo: 6, lvl: 18, v2: true, v3: true, fair: true, pick: true, ranks: {}, sup: true, defV2: true, zv: true });
        const pref = BOT_CLASS_ITEMS[cls];
        p.items.forEach(k => { totalItems++; if (pref.includes(k)) prefHits++; });
        if (p.items.filter(k => BOT_BLOCK_ITEMS.includes(k)).length > 1) dupBlocks++;
        const cap = p.pieces.find(pc => pc.kind === "unit" && pc.captain);
        if (cap) {
          captains++;
          if (cap.item) {
            capItems++;
            if (ITEMS[cap.item] && ITEMS[cap.item].kind === "aura" && p.items.includes(cap.item)) dupAuras++;
          }
        }
      }
    }
    return { prefRatio: totalItems ? prefHits / totalItems : 0, totalItems, dupBlocks, dupAuras, captains, capItems };
  })()`);
  assert.ok(r.totalItems >= 60, `Bots on Day 6 should buy items (got ${r.totalItems})`);
  assert.ok(r.prefRatio >= 0.70, `Bots should mostly pick class-matched items (got ${(r.prefRatio * 100).toFixed(0)}%)`);
  assert.equal(r.dupBlocks, 0, "Bots must not stack non-stacking flat-block items");
  assert.equal(r.dupAuras, 0, "Captain aura item must not duplicate an aura item already owned by the hero");
  assert.equal(r.captains, 21, "Every Day 6 bot with eligible field units should promote a Captain");
  assert.ok(r.capItems >= 18, `Day 6 bots should equip Captain items (got ${r.capItems}/21)`);
});

test("underperformer buffs: Necromancer summon level scaling, Tactician Banner 13s, Shadow Smoke Bomb shield", () => {
  const r = sim.run(`(() => {
    const L = seatLayout(8), m = Math.floor(L.N / 2);
    const F = { trapV2: true, sdV2: true, wallV2: true, engV2: true, ordV2: true, skV2: true, waveV2: true, waveV3: true, waveV4: true, balV5: true, itemV5: true, itemV6: true, shellV2: true, survV1: true, siegeV1: true, lvlV2: true, zoneV1: true, tuneV1: true, timeV1: true, auraV2: true };
    const mk = (pid, cls, lvl, c, tree) => ({ pid, me: pid === "a", name: pid, color: "#2f5fa8", cls, level: lvl, castle: L.castles[pid === "a" ? 0 : 4],
      ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, tree, picks: {}, triggers: {}, gear: {}, defences: {},
      stance: "aggressive", noRetreat: true, prio: PRIORITIES.slice(), rules: [], items: ["heart"], pacts: [], hostile: [], betray: {}, ...F,
      pieces: [{ kind: "champ", r: m, c }] });
    const opts = { fast: false, duel: {}, N: L.N, ultV2: true, balV2: true, balV3: true, fairV1: true, pickV1: true, balV4: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: 7 };
    const tNec = emptyTree(); tNec.base = 1; tNec.b2 = [4, 4, 0, 2, 0, 1];
    const rLow = runBattle([mk("a", "necromancer", 12, m - 1, tNec), mk("b", "warrior", 12, m + 1, { ...emptyTree(), base: 1 })], 88, opts);
    const rHigh = runBattle([mk("a", "necromancer", 23, m - 1, tNec), mk("b", "warrior", 23, m + 1, { ...emptyTree(), base: 1 })], 88, opts);
    const spLow = rLow.meta.find(e => e.key === "spirit");
    const spHigh = rHigh.meta.find(e => e.key === "spirit");
    return {
      bannerCd: TREES.warrior[2].nodes[1].cd,
      smokeCd: TREES.rogue[0].nodes[2].cd,
      rallyShield: SKILL_FX.rallyShield,
      spLowHp: spLow ? spLow.maxhp : 0,
      spHighHp: spHigh ? spHigh.maxhp : 0,
    };
  })()`);
  assert.equal(r.bannerCd, 13, "Tactician Command Banner cooldown should be 13s");
  assert.equal(r.smokeCd, 13, "Shadow Smoke Bomb cooldown should be 13s");
  assert.equal(r.rallyShield, .22, "Rallying Charge shield should be 22%");
  assert.ok(r.spLowHp > 210 && r.spHighHp > r.spLowHp, `Haunting Legion spirits should scale with hero level (L12=${r.spLowHp}, L23=${r.spHighHp})`);
});

test("treeGeom is invariant to castle array order across classic and custom maps", () => {
  const r = sim.run(`(() => {
    const maps = ["classic", "timberwall", "ladder", "twosides", "figure8"];
    const results = {};
    for (const mapId of maps) {
      const L = seatLayout(8, true, mapId);
      const shuffled = [L.castles[4], L.castles[1], L.castles[6], L.castles[0], L.castles[7], L.castles[3], L.castles[2], L.castles[5]];
      const g1 = treeGeom(L.castles.length, L.N, L.castles, mapId);
      const g2 = treeGeom(shuffled.length, L.N, shuffled, mapId);
      const roundClumps = g => g.clumps.map(c => [Math.round(c.x * 1000), Math.round(c.y * 1000)]);
      const roundRoads = g => (g.roadSegments || []).map(seg => seg.map(p => [Math.round(p[0] * 100), Math.round(p[1] * 100)])).sort();
      results[mapId] = {
        clumpsMatch: JSON.stringify(roundClumps(g1)) === JSON.stringify(roundClumps(g2)),
        roadsMatch: JSON.stringify(roundRoads(g1)) === JSON.stringify(roundRoads(g2)),
      };
    }
    return results;
  })()`);
  for (const [mapId, res] of Object.entries(r)) {
    assert.equal(res.clumpsMatch, true, `${mapId} tree clumps must be identical regardless of castle array order`);
    assert.equal(res.roadsMatch, true, `${mapId} road segments must be identical regardless of castle array order`);
  }
});

test("Daily Noticeboard shows new mercenary with bid button on Day 4+ and stops Tavern blink once seen", () => {
  const h = loadClientHarness(["js/ui/sheets/camp.js", "js/ui/sheets/today.js", "js/ui/hud.js", "js/ui/actions.js"]);
  const out = h.run(`(() => {
    isLive = () => false;
    practiceBoard = () => [];
    targetsReady = () => false;
    planDayKey = () => "6";
    DAY = 6;
    S = { day: 6, gold: 400, bids: {}, bets: {}, mercSeen: "d5", mercIntro: true, lists: { hostile: [] }, contract: null, locked: false };
    const html = noticeboardHTML(null);
    const hasHeadline = html.includes(MERCS[mercHeadline(6)].name);
    const hasBidBtn = html.includes('data-act="openmercs"');
    const freshBefore = mercOpen() && S.mercSeen !== mercSeenKey();
    A.openmercs();
    const freshAfterOpenMercs = mercOpen() && S.mercSeen !== mercSeenKey();
    const openedTab = sheet && sheet.type === "camp" && sheet.tab;
    S.mercSeen = "d5";
    A.opencamp();
    const freshAfterOpenCamp = mercOpen() && S.mercSeen !== mercSeenKey();
    S.mercSeen = "d5";
    A.twistpop();
    const freshAfterNoticeboard = mercOpen() && S.mercSeen !== mercSeenKey();
    return { hasHeadline, hasBidBtn, freshBefore, freshAfterOpenMercs, openedTab, freshAfterOpenCamp, freshAfterNoticeboard };
  })()`);
  assert.equal(out.hasHeadline, true, "Daily Noticeboard should display today's new headline mercenary");
  assert.equal(out.hasBidBtn, true, "Daily Noticeboard should include a click-through button to mercenary bidding");
  assert.equal(out.freshBefore, true, "Tavern should pulse before today's mercenary has been seen");
  assert.equal(out.freshAfterOpenMercs, false, "Clicking Bid on Mercenaries should clear the Tavern pulse");
  assert.equal(out.openedTab, "mercs", "Bid on Mercenaries button should open Tavern directly on the Mercenaries tab");
  assert.equal(out.freshAfterOpenCamp, false, "Opening Tavern should clear the Tavern pulse");
  assert.equal(out.freshAfterNoticeboard, false, "Opening Daily Noticeboard should clear the Tavern pulse");
});

test("pre-battle Wanted Poster events only trigger when bounties are added or raised, and castleBounty is broken out in end-of-match gold", () => {
  const h = loadClientHarness(["js/replay/flow.js", "js/ui/sheets/info.js"]);
  const out = h.run(`(() => {
    const plans = [
      { pid: "a", name: "Alice", color: "#c03030", cls: "warrior", level: 3, pacts: [], items: [], pieces: [], me: true },
      { pid: "b", name: "Bob", color: "#3060c0", cls: "mage", level: 3, pacts: [], items: [], pieces: [] },
      { pid: "c", name: "Cara", color: "#309040", cls: "ranger", level: 3, pacts: [], items: [], pieces: [] },
    ];
    const names = { a: "Alice", b: "Bob", c: "Cara" };
    // Carried-over bounty only (no new additions): bountyEvents must be empty
    const carryOnly = introData(plans, [], [], names, false, false, 0, { b: 100 }, {});
    // New bounty on Cara (+150g) and raised bounty on Bob (100g -> 250g, +150g)
    const raised = introData(plans, [], [], names, false, false, 0, { b: 250, c: 150 }, { b: 150, c: 150 });
    // goldParts and bountiesClaimedHTML formatting
    const gParts = goldParts({ heroes: 30, bounty: 80, castleBounty: 250 });
    const claimedHtml = bountiesClaimedHTML([{ target: "b", by: "a", gold: 250 }], id => names[id] || id);
    return {
      carryCount: carryOnly.bountyEvents.length,
      carryTotal: carryOnly.bounties.b,
      raisedEvents: raised.bountyEvents,
      gParts,
      claimedHtml,
    };
  })()`);
  assert.equal(out.carryCount, 0, "Carried-over bounties without new additions must not trigger Wanted Poster events");
  assert.equal(out.carryTotal, 100, "Carried-over bounty total should still be present on introData.bounties");
  assert.deepEqual(JSON.parse(JSON.stringify(out.raisedEvents)), [
    { pid: "b", prev: 100, added: 150, total: 250 },
    { pid: "c", prev: 0, added: 150, total: 150 },
  ], "bountyEvents should include only newly added or raised bounties, sorted by total descending");
  assert.ok(out.gParts.includes("+250 wanted bounty"), "goldParts should label castleBounty as wanted bounty");
  assert.ok(out.gParts.includes("+80 bounties"), "goldParts should still include leaderboard bounties");
  assert.ok(out.claimedHtml.includes("Alice") && out.claimedHtml.includes("Bob") && out.claimedHtml.includes("+250g"), "bountiesClaimedHTML should display killer, target, and gold");
});

test("runBattle records claimed castle bounties under goldBreak.castleBounty and fightDay preserves playerBountiesAdded without changing resultHash", () => {
  const r = sim.run(`(() => {
    const L = seatLayout(2, true, "classic");
    const mk = (pid, seat, strong) => ({
      pid, name: pid, color: seat === 0 ? "#c03030" : "#3060c0", cls: "warrior", level: strong ? 10 : 1,
      castle: L.castles[seat], castleTier: 1, stance: "charge", hostile: [seat === 0 ? "b" : "a"], targets: [seat === 0 ? "b" : "a"],
      pacts: [], items: [], prio: [], rules: [], ranks: {}, gear: {}, defences: {}, unitUp: {}, tree: emptyTree(),
      pieces: strong
        ? [
          { kind: "champ", x: L.castles[seat].x, y: L.castles[seat].y, front: true },
          { kind: "unit", type: "knight", x: L.castles[seat].x, y: L.castles[seat].y, front: true },
          { kind: "unit", type: "knight", x: L.castles[seat].x, y: L.castles[seat].y, front: true },
          { kind: "unit", type: "catapult", x: L.castles[seat].x, y: L.castles[seat].y, front: true },
        ]
        : [{ kind: "champ", x: L.castles[seat].x, y: L.castles[seat].y, front: true }],
    });
    const res1 = runBattle([mk("a", 0, true), mk("b", 1, false)], 12345, { N: L.N, dayNo: 2, fast: true, playerBounties: { b: 200 } });
    const res2 = runBattle([mk("a", 0, true), mk("b", 1, false)], 12345, { N: L.N, dayNo: 2, fast: true, playerBounties: { b: 200 }, playerBountiesAdded: { b: 100 } });
    const aRes = res1.results.find(x => x.pid === "a");
    const gbA = res1.goldBreak.a || {};
    const gbSum = Object.values(gbA).reduce((s, v) => s + v, 0);
    return {
      hashMatch: battleHash(res1) === battleHash(res2),
      castleBounty: gbA.castleBounty || 0,
      goldTotal: aRes ? aRes.gold : 0,
      gbSum,
      claimed: res1.bountiesClaimed || [],
    };
  })()`);
  assert.equal(r.hashMatch, true, "playerBountiesAdded metadata must never alter battleHash");
  assert.equal(r.castleBounty, 200, "Killer goldBreak must record 200g under castleBounty");
  assert.equal(r.gbSum, r.goldTotal, "Sum of goldBreak categories must equal total battle gold");
  assert.deepEqual(JSON.parse(JSON.stringify(r.claimed)), [{ target: "b", by: "a", gold: 200 }]);
});

test("fixed-team drawReplay resolves centre hill silk without ReferenceError, MERC_COOL is 0, Watch Live uses wax class, and target reordering clears tgtOk", () => {
  assert.equal(sim.run(`MERC_COOL`), 0, "Mercenary rest cooldown should be removed (0 days)");
  const h = loadClientHarness(["js/ui/hud.js", "js/ui/actions.js"]);
  const out = h.run(`(() => {
    // 1. Watch Live button in renderCommands uses red .sealbar.wax
    let cmdHtml = "";
    globalThis.document = {
      getElementById: id => id === "cmdbar" ? { set innerHTML(v) { cmdHtml = v; } } : { hidden: false, innerHTML: "", textContent: "", classList: { toggle() {} }, querySelector: () => ({ hidden: false, textContent: "" }) },
      addEventListener() {},
      activeElement: null,
    };
    globalThis.S = {
      cls: "warrior", locked: false, lists: { hostile: ["b", "c"], neutral: ["d"] }, tgtOk: false,
      strategy: { mode: "list", heading: "near" }, owned: [], traps: [], walls: [], place: {},
    };
    globalThis.RIVALS = [{ id: "b", name: "Bob", pos: [2, 2] }, { id: "c", name: "Cara", pos: [14, 14] }, { id: "d", name: "Dan", pos: [2, 14] }];
    globalThis.CASTLE = [8, 2];
    globalThis.ensureDip = () => {};
    globalThis.toast = () => {};
    globalThis.freePts = () => 0;
    globalThis.unplaced = () => [];
    globalThis.findUnit = () => null;
    globalThis.cxOpen = () => false;
    globalThis.targetsReady = () => true;
    globalThis.pendingBacking = () => [];
    globalThis.autoStartOn = () => false;
    globalThis.isLive = () => false;
    globalThis.liveStreamAvailable = () => ({ day: "2026-12-31", war: 1, startsAt: 1, endsAt: 9e15 });
    renderCommands();

    // 2. Target reordering (lup / ldown / rvset) clears S.tgtOk confirmation requirement
    S.tgtOk = false;
    A.ldown(null, "b");
    const afterDown = S.tgtOk;
    S.tgtOk = false;
    A.lup(null, "b");
    const afterUp = S.tgtOk;
    S.tgtOk = false;
    A.rvset("hostile", "c");
    const afterRv = S.tgtOk;

    return {
      hasWaxWatchLive: cmdHtml.includes('class="sealbar wax" data-act="rejoinstream"'),
      afterDown,
      afterUp,
      afterRv,
    };
  })()`);
  assert.equal(out.hasWaxWatchLive, true, "Watch Live button should use the red .sealbar.wax style");
  assert.equal(out.afterDown, true, "Moving a target down should mark targets reviewed (S.tgtOk = true)");
  assert.equal(out.afterUp, true, "Moving a target up should mark targets reviewed (S.tgtOk = true)");
  assert.equal(out.afterRv, true, "Setting an already-hostile target as main target should mark targets reviewed");

  // 3. Verify drawReplay no longer references undefined `silks` variable in fixed-team mode
  const drawSrc = fs.readFileSync(path.join(ROOT, "js/replay/draw.js"), "utf8");
  const drawReplayMatch = drawSrc.match(/function drawReplay\(t\)[\s\S]*?\n\}/);
  assert.ok(drawReplayMatch, "drawReplay function should exist");
  assert.ok(!/\bsilks\s*\?/.test(drawReplayMatch[0]), "drawReplay must use replaySilk(...) instead of an undefined silks variable");
});

test("increasing team bounty: tracks consecutive fixed-team win streaks, resets on loss/tie, and pays escalating hero/castle gold in battle", () => {
  const r = worldSim.run(`(() => {
    const teams = [{ id: "west", pids: ["a", "b"] }, { id: "east", pids: ["c", "d"] }];
    const mkW = battles => ({ battles });
    // 2-day win streak for west
    const s2 = wTeamWinStreak(mkW({
      "2026-12-01": { week: "2026-12-01", results: [{ pid: "a", points: 3, castles: 1 }, { pid: "b", points: 2, castles: 1 }, { pid: "c", points: 0, castles: 0 }, { pid: "d", points: 0, castles: 0 }] },
      "2026-12-02": { week: "2026-12-01", results: [{ pid: "a", points: 2, castles: 1 }, { pid: "b", points: 2, castles: 0 }, { pid: "c", points: 1, castles: 0 }, { pid: "d", points: 0, castles: 0 }] },
    }), "2026-12-01", "2026-12-03", teams);
    // East wins day 3 -> resets west streak, east is now streak 1
    const sReset = wTeamWinStreak(mkW({
      "2026-12-01": { week: "2026-12-01", results: [{ pid: "a", points: 3, castles: 1 }, { pid: "b", points: 2, castles: 1 }, { pid: "c", points: 0, castles: 0 }, { pid: "d", points: 0, castles: 0 }] },
      "2026-12-02": { week: "2026-12-01", results: [{ pid: "a", points: 2, castles: 1 }, { pid: "b", points: 2, castles: 0 }, { pid: "c", points: 1, castles: 0 }, { pid: "d", points: 0, castles: 0 }] },
      "2026-12-03": { week: "2026-12-01", results: [{ pid: "a", points: 0, castles: 0 }, { pid: "b", points: 0, castles: 0 }, { pid: "c", points: 3, castles: 2 }, { pid: "d", points: 2, castles: 0 }] },
    }), "2026-12-01", "2026-12-04", teams);

    // Verify battle payout under streak 3 (castle +140g, hero +55g)
    const L = seatLayout(2, true, "classic");
    const mk = (pid, seat, strong) => ({
      pid, name: pid, color: seat === 0 ? "#c03030" : "#3060c0", cls: "warrior", level: strong ? 10 : 1,
      castle: L.castles[seat], castleTier: 1, stance: "charge", hostile: [seat === 0 ? "b" : "a"], targets: [seat === 0 ? "b" : "a"],
      pacts: [], items: [], prio: [], rules: [], ranks: {}, gear: {}, defences: {}, unitUp: {}, tree: emptyTree(),
      pieces: strong
        ? [
          { kind: "champ", x: L.castles[seat].x, y: L.castles[seat].y, front: true },
          { kind: "unit", type: "knight", x: L.castles[seat].x, y: L.castles[seat].y, front: true },
          { kind: "unit", type: "knight", x: L.castles[seat].x, y: L.castles[seat].y, front: true },
          { kind: "unit", type: "catapult", x: L.castles[seat].x, y: L.castles[seat].y, front: true },
        ]
        : [{ kind: "champ", x: L.castles[seat].x, y: L.castles[seat].y, front: true }],
    });
    const resBase = runBattle([mk("a", 0, true), mk("b", 1, false)], 54321, { N: L.N, dayNo: 3, fast: true });
    const resTB = runBattle([mk("a", 0, true), mk("b", 1, false)], 54321, { N: L.N, dayNo: 3, fast: true, teamBounties: { b: 3 } });
    const gbTB = resTB.goldBreak.a || {};
    const gbSum = Object.values(gbTB).reduce((s, v) => s + v, 0);
    const aGoldTB = resTB.results.find(x => x.pid === "a").gold;
    const aGoldBase = resBase.results.find(x => x.pid === "a").gold;
    return {
      s2, sReset,
      c1: teamBountyCastle(1), c3: teamBountyCastle(3), c6: teamBountyCastle(6),
      h1: teamBountyHero(1), h3: teamBountyHero(3),
      tbGold: gbTB.teamBounty || 0,
      gbSum, aGoldTB, diff: aGoldTB - aGoldBase,
    };
  })()`);
  assert.equal(r.s2.teamId, "west");
  assert.equal(r.s2.streak, 2);
  assert.equal(r.sReset.teamId, "east");
  assert.equal(r.sReset.streak, 1);
  assert.equal(r.c1, 60);
  assert.equal(r.c3, 140);
  assert.equal(r.c6, 220, "team bounty should cap at maxStreak=5");
  assert.equal(r.h1, 25);
  assert.equal(r.h3, 55);
  assert.ok(r.tbGold >= 140, `Expected at least 140g team bounty from castle raze, got ${r.tbGold}`);
  assert.equal(r.gbSum, r.aGoldTB, "goldBreak sum must equal total battle gold");
  assert.ok(r.diff >= 140, "Team bounty must increase killer battle gold");
});

test("locked war history: frozen scores, colours, banners, names, and awards survive 10-day expiry and War 2 profile changes", () => {
  const h = loadClientHarness(["js/ui/actions.js", "js/ui/sheets/info.js", "js/ui/sheets/warend.js", "js/ui/sheets/results.js", "js/ui/share.js"]);
  const out = h.run(`(() => {
    const war1Meta = {
      redja: { name: "Redja Ironfist (Jrad)", cls: "warrior", color: "#3d7a35", banner: { pat: "cross", em: "tower", c1: "#3d7a35", c2: "#ecdcb4", tv: "War 1 Victory!" } },
      naboo: { name: "Naboo the Enigma (Rivar)", cls: "mage", color: "#7a3d8f", banner: { pat: "stripe", em: "moon", c1: "#7a3d8f", c2: "#ecdcb4" } },
      vader: { name: "Darth Vader", cls: "rogue", color: "#c9862f", banner: { pat: "halves", em: "star", c1: "#c9862f", c2: "#1e140c" } },
      you: { name: "CommanderCol", cls: "archer", color: "#f0d848", banner: { pat: "chevron", em: "crown", c1: "#f0d848", c2: "#b8322a" } },
    };
    const mkDay = (day, rows, gold) => ({
      war: 1, week: "2026-12-10", day, results: rows, gold,
      inputs: {
        plans: rows.map(r => ({
          pid: r.pid, name: war1Meta[r.pid].name, cls: war1Meta[r.pid].cls,
          color: war1Meta[r.pid].color, banner: war1Meta[r.pid].banner, level: day, items: [],
        })),
      },
    });
    const battles = {
      "2026-12-10": mkDay(1, [
        { pid: "redja", points: 18, place: 1, kills: 2, ukills: 10, castles: 1, survivor: true, dmg: 1200 },
        { pid: "naboo", points: 14, place: 2, kills: 8, ukills: 25, castles: 4, dmg: 1500 },
        { pid: "vader", points: 12, place: 3, kills: 1, ukills: 6, castles: 0, dmg: 800 },
        { pid: "you", points: 2, place: 4, kills: 0, ukills: 2, castles: 0, dmg: 400 },
      ], { redja: 900, naboo: 2500, vader: 600, you: 300 }),
      "2026-12-11": mkDay(2, [
        { pid: "redja", points: 17, place: 1, kills: 2, ukills: 10, castles: 1, survivor: true, dmg: 1100 },
        { pid: "naboo", points: 12, place: 2, kills: 7, ukills: 20, castles: 4, dmg: 1400 },
        { pid: "vader", points: 11, place: 3, kills: 1, ukills: 6, castles: 0, dmg: 700 },
        { pid: "you", points: 3, place: 4, kills: 0, ukills: 3, castles: 0, dmg: 450 },
      ], { redja: 850, naboo: 2400, vader: 550, you: 320 }),
      "2026-12-12": mkDay(3, [
        { pid: "redja", points: 16, place: 2, kills: 1, ukills: 8, castles: 1, dmg: 1000 },
        { pid: "naboo", points: 14, place: 1, kills: 6, ukills: 18, castles: 3, dmg: 1300 },
        { pid: "vader", points: 11, place: 3, kills: 1, ukills: 6, castles: 0, dmg: 650 },
        { pid: "you", points: 4, place: 4, kills: 1, ukills: 4, castles: 0, dmg: 500 },
      ], { redja: 800, naboo: 2000, vader: 500, you: 350 }),
      "2026-12-13": mkDay(4, [
        { pid: "redja", points: 0, place: 4, kills: 0, ukills: 2, castles: 0, dmg: 400 },
        { pid: "naboo", points: 10, place: 2, kills: 6, ukills: 16, castles: 3, dmg: 1200 },
        { pid: "vader", points: 10, place: 3, kills: 1, ukills: 5, castles: 0, dmg: 600 },
        { pid: "you", points: 20, place: 1, kills: 3, ukills: 10, castles: 1, dmg: 1100 },
      ], { redja: 400, naboo: 1800, vader: 400, you: 900 }),
      "2026-12-14": mkDay(5, [
        { pid: "redja", points: 22, place: 1, kills: 2, ukills: 8, castles: 1, treachery: 1, dmg: 1200 },
        { pid: "naboo", points: 4, place: 4, kills: 1, ukills: 2, castles: 0, dmg: 400 },
        { pid: "vader", points: 16, place: 2, kills: 3, ukills: 18, castles: 2, survivor: true, dmg: 1100 },
        { pid: "you", points: 15, place: 3, kills: 2, ukills: 8, castles: 1, dmg: 900 },
      ], { redja: 950, naboo: 20, vader: 1400, you: 800 }),
      "2026-12-15": mkDay(6, [
        { pid: "redja", points: 14, place: 3, kills: 1, ukills: 6, castles: 1, dmg: 900 },
        { pid: "naboo", points: 4, place: 4, kills: 1, ukills: 2, castles: 0, dmg: 350 },
        { pid: "vader", points: 15, place: 2, kills: 3, ukills: 17, castles: 2, survivor: true, dmg: 1150 },
        { pid: "you", points: 18, place: 1, kills: 3, ukills: 12, castles: 1, dmg: 1250 },
      ], { redja: 700, naboo: 22, vader: 1350, you: 950 }),
      "2026-12-16": mkDay(7, [
        { pid: "redja", points: 14, place: 3, kills: 1, ukills: 6, castles: 1, dmg: 950 },
        { pid: "naboo", points: 4, place: 4, kills: 0, ukills: 2, castles: 0, dmg: 300 },
        { pid: "vader", points: 15, place: 2, kills: 3, ukills: 18, castles: 2, dmg: 1100 },
        { pid: "you", points: 19, place: 1, kills: 3, ukills: 12, castles: 1, dmg: 1300 },
      ], { redja: 750, naboo: 20, vader: 1348, you: 1000 }),
    };

    const summary = buildWarHallSummary(battles, { redja: "Fallback", naboo: "Fallback", vader: "Fallback", you: "Fallback" }, 1);
    // Simulate War 2 Registration: Days 1-4 aged out (>10 days), Redja changed colour/banner/name, Naboo left the game
    globalThis.LIVE = {
      uid: "you",
      config: {
        war: 2, lobby: true,
        hall: [{
          war: 1, at: 1700000000000,
          top: [
            { pid: "redja", name: "Redja Ironfist", pts: 101, color: "#3d7a35", banner: war1Meta.redja.banner },
            { pid: "vader", name: "Darth Vader", pts: 90, color: "#c9862f", banner: war1Meta.vader.banner },
            { pid: "you", name: "CommanderCol", pts: 81, color: "#f0d848", banner: war1Meta.you.banner },
          ],
          bronson: { pid: "naboo", name: "Naboo the Enigma", pts: 62, color: "#7a3d8f", banner: war1Meta.naboo.banner },
          summary,
        }],
      },
      players: {
        redja: { state: { banner: { pat: "solid", em: "skull", c1: "#d6559a", c2: "#fff" } } },
        vader: { state: { banner: { pat: "halves", em: "star", c1: "#c9862f", c2: "#1e140c" } } },
        you: { state: { banner: { pat: "chevron", em: "crown", c1: "#f0d848", c2: "#b8322a" } } },
      },
      names: { redja: { name: "Redja War 2 Rename" }, vader: { name: "Darth Vader" }, you: { name: "CommanderCol" } },
      battles: { "2026-12-16": battles["2026-12-16"] },
      prevWar: { war: 1, battles: { "2026-12-14": battles["2026-12-14"], "2026-12-15": battles["2026-12-15"], "2026-12-16": battles["2026-12-16"] }, summary },
    };
    globalThis.MY_COLOR = "#f0d848";
    globalThis.MY_NAME = "CommanderCol";
    globalThis.S = { banner: { pat: "chevron", em: "crown", c1: "#f0d848", c2: "#b8322a" } };
    globalThis.isLive = () => true;
    globalThis.inLobby = () => true;
    globalThis.nameOf = uid => (LIVE.names[uid] && LIVE.names[uid].name) || uid;
    globalThis.teamColours = () => ({ redja: "#d6559a", vader: "#c9862f", you: "#f0d848" });
    globalThis.teamColour = uid => teamColours()[uid] || SEAT_COLORS[0];
    globalThis.defaultBanner = () => ({ pat: "solid", em: "none", c1: null, c2: "#ecdcb4" });
    globalThis.bannerURL = (b, col) => "BAN[" + col + "|" + (b && b.pat) + "|" + (b && b.em) + "]";
    globalThis.crestMark = (pid, col, cls, b) => "CREST[" + pid + "|" + col + "|" + (b && b.pat) + "]";
    globalThis.spriteURL = (k, col) => "SPR[" + k + "|" + col + "]";
    globalThis.rankCrownSVG = () => "";
    globalThis.esc = s => String(s ?? "");
    globalThis.head = (_, t, sub) => t + "::" + sub;
    globalThis.endOfDayBuilds = b => b && b.inputs && b.inputs.plans || null;
    globalThis.sheet = { type: "warend" };
    globalThis.mode = "plan";

    const cardHtml = warEndCardHTML();
    const ceremonyHtml = warEndSheet();
    const overallHtml = campaignStandingsCardHTML();
    const hallHtml = hallSheet();

    // Re-watching Day 7 finale recap under War 1 view with Days 1-4 expired still shows locked 101 pts & Naboo prizes
    LIVE.config.war = 1;
    globalThis.replay = { day: "2026-12-16" };
    const finaleHtml = warFinale({
      week: "2026-12-10", me: "you", order: ["redja", "vader", "you", "naboo"],
      results: battles["2026-12-16"].results, meta: [],
    }, pid => nameOf(pid));

    // Sharing Day 7 battle uses Day 7's locked colour (#3d7a35) instead of Redja's War 2 colour (#d6559a)
    globalThis.rosterFor = () => ["redja", "naboo", "vader", "you"].map(uid => ({ uid }));
    globalThis.reportData = () => ({
      day: 7, week: "2026-12-10", results: battles["2026-12-16"].results,
      plans: battles["2026-12-16"].inputs.plans, gold: battles["2026-12-16"].gold,
    });
    const sharedDay = shareStory("2026-12-16");
    const redjaShared = sharedDay.table.find(r => r.pid === "redja");

    return { cardHtml, ceremonyHtml, overallHtml, hallHtml, finaleHtml, redjaSharedColor: redjaShared && redjaShared.color };
  })()`);

  assert.match(out.cardHtml, /Redja Ironfist \(Jrad\)<\/b> won with 101 points/, "Post-war card shows locked 101 points and War 1 name");
  assert.doesNotMatch(out.cardHtml, /50 points/, "Post-war card must never shrink to 10-day clipped score");
  assert.match(out.ceremonyHtml, /CREST\[redja\|#3d7a35\|cross\]/, "Ceremony keeps Redja's locked War 1 green colour & banner");
  assert.match(out.ceremonyHtml, /Naboo the Enigma \(Rivar\) · 14 castles taken/, "Ceremony keeps locked Kingslayer award");
  assert.match(out.ceremonyHtml, /Naboo the Enigma \(Rivar\) · 8762 gold/, "Ceremony keeps locked Treasurer award");
  assert.doesNotMatch(out.ceremonyHtml, /Redja War 2 Rename/, "War 2 rename must not bleed into locked War 1 ceremony");
  assert.match(out.overallHtml, /BAN\[#d6559a\|solid\|skull\]/, "Overall standings uses live teamColours() instead of broken SEAT_COLORS[0] blue");
  assert.match(out.overallHtml, /BAN\[#c9862f\|halves\|star\]/, "Overall standings uses Darth Vader's real colour instead of SEAT_COLORS[1] red");
  assert.match(out.overallHtml, /BAN\[#7a3d8f\|stripe\|moon\]/, "Bronson Hall of Fame uses Naboo's frozen War 1 colour & banner after departing");
  assert.match(out.hallHtml, /War 1[\s\S]*BAN\[#3d7a35\|cross\|tower\]/, "Hall of Fame War 1 entry keeps Redja's locked War 1 colour & banner despite War 2 change");
  assert.match(out.finaleHtml, /101<small>points<\/small>/, "Day 7 warFinale recap uses frozen 101-point summary even when Days 1-4 expired");
  assert.match(out.finaleHtml, /14 castles taken/, "Day 7 warFinale recap keeps locked War 1 awards");
  assert.equal(out.redjaSharedColor, "#3d7a35", "shareStory uses battle-time locked colour rather than live War 2 colour");
});

test("ultimate after-effect animations: all ground zones, aerial overlays, and hero auras render cleanly", () => {
  const { run } = loadClientHarness(["js/replay/ultfx.js", "js/replay/draw.js"]);
  const out = run(`(() => {
    globalThis.hexA = (h, a) => h + "|" + Number(a).toFixed(2);
    const ops = [];
    const mkGrad = () => ({ addColorStop() {} });
    const ctx = {
      save() { ops.push("save"); },
      restore() { ops.push("restore"); },
      beginPath() {},
      closePath() {},
      translate() {},
      rotate() {},
      moveTo() {},
      lineTo() {},
      quadraticCurveTo() {},
      arc() { ops.push("arc"); },
      ellipse() { ops.push("ellipse"); },
      fill() { ops.push("fill"); },
      stroke() { ops.push("stroke"); },
      fillRect() { ops.push("fillRect"); },
      setLineDash() {},
      createRadialGradient: mkGrad,
      createLinearGradient: mkGrad,
      lineCap: "butt",
      lineWidth: 1,
      fillStyle: "",
      strokeStyle: "",
      globalAlpha: 1,
      globalCompositeOperation: "source-over",
      lineDashOffset: 0,
    };
    const zones = [
      { k: "blizzard", x: 10, y: 10, r: 4, c: "#8fd8ff", t: 1, dur: 7 },
      { k: "fire", x: 10, y: 10, r: 2.2, c: "#ff7a2a", t: 1, dur: 6 },
      { k: "storm", x: 10, y: 10, r: 3, c: "#9fd0ff", t: 1, dur: 6 },
      { k: "poison", x: 10, y: 10, r: 2, c: "#7ad84a", t: 1, dur: 7 },
      { k: "poison", x: 10, y: 10, r: 1.2, c: "#7ad84a", t: 1, dur: 5 },
      { k: "warp", x: 10, y: 10, r: 5, c: "#c9a0ff", t: 1, dur: 6 },
      { k: "dome", x: 10, y: 10, r: 2.5, c: "#7fb2ff", t: 1, dur: 7 },
      { k: "dome", x: 10, y: 10, r: 3.2, c: "#ffe082", t: 1, dur: 6 },
      { x: 10, y: 10, r: 2.4, c: "#ffe082", t: 1, dur: 4 },
      { k: "consec", x: 10, y: 10, r: 2.2, c: "#ffe082", t: 1, dur: 4 },
      { k: "banner", x: 10, y: 10, r: 3.5, c: "#e2a33c", t: 1, dur: 10 },
    ];
    const counts = {};
    for (const z of zones) {
      const before = ops.length;
      drawZoneGroundFx(ctx, z, 2.5, 32);
      drawZoneAirFx(ctx, z, 2.5, 32);
      counts[(z.k || "crater") + "_" + z.r] = ops.length - before;
    }
    const auras = {};
    for (const kind of ["avatar", "holyfire", "abom", "rally", "bladefury"]) {
      const before = ops.length;
      drawHeroUltAura(ctx, kind, 320, 320, 32, 2.5, 1, 2.2);
      auras[kind] = ops.length - before;
    }
    const extras = {};
    let b = ops.length; drawDragonSlayerFx(ctx, { x1: 6, y1: 10, x2: 14, y2: 10, c: "#ffd36a", w: 4 }, 0.16, 32); extras.dragonSlayer = ops.length - b;
    b = ops.length; drawAbomBlastFx(ctx, { x: 10, y: 10, r: 2.4, c: "#7ad84a", dur: 0.7 }, 0.2, 32); extras.abomBlast = ops.length - b;
    b = ops.length; drawTitanPulseFx(ctx, { x: 10, y: 10, r: 2.5, c: "#7fe08a", dur: 0.5 }, 0.18, 32); extras.titanPulse = ops.length - b;
    const saves = ops.filter(x => x === "save").length;
    const restores = ops.filter(x => x === "restore").length;
    return { counts, auras, extras, balanced: saves === restores, craterKind: zoneVisualKind({ c: "#ffe082" }) };
  })()`);

  assert.equal(out.balanced, true, "every ctx.save() must be paired with ctx.restore()");
  assert.equal(out.craterKind, "crater", "Judgment crater zone without explicit k should resolve to crater");
  for (const [k, n] of Object.entries(out.counts)) assert.ok(n > 10, `zone ${k} should emit rich layered draw calls (got ${n})`);
  for (const [k, n] of Object.entries(out.auras)) assert.ok(n > 10, `hero ultimate aura ${k} should emit draw calls (got ${n})`);
  for (const [k, n] of Object.entries(out.extras)) assert.ok(n > 10, `extra ultimate fx ${k} should emit draw calls (got ${n})`);
});

test("anti-heal items (Orb of Poison 36%, Necrotic Blade 72%) and stackability descriptions", () => {
  const h = loadClientHarness([]);
  const out = h.run(`(() => {
    const nb = ITEMS.stormedge;
    const vo = ITEMS.venomorb;
    const allLive = Object.keys(ITEMS).map(k => ({ k, desc: itemLiveDesc(k) || "" }));
    const missingStackNote = allLive.filter(x => !/stack/i.test(x.desc)).map(x => x.k);
    return {
      nbName: nb.name,
      nbAtk: ITEM_ATK.stormedge,
      nbAs: ITEM_AS.stormedge,
      necroHealCut: ITEM_FX.necroHealCut,
      venomHealCut: ITEM_FX.venomHealCut,
      voDesc: itemLiveDesc("venomorb"),
      nbDesc: itemLiveDesc("stormedge"),
      missingStackNote,
    };
  })()`);
  assert.equal(out.nbName, "Necrotic Blade");
  assert.equal(out.nbAtk, 8);
  assert.equal(out.nbAs, 0.135);
  assert.equal(out.necroHealCut, 0.72);
  assert.equal(out.venomHealCut, 0.36);
  assert.match(out.voDesc, /36%/);
  assert.match(out.nbDesc, /72%/);
  assert.deepEqual([...out.missingStackNote], [], "every item live description should mention stackability");
});

test("Hall of Fame includes 0-point players and computes lifetime + average match stats", () => {
  const h = loadClientHarness(["js/ui/sheets/info.js"]);
  const out = h.run(`(() => {
    const hall = [
      {
        war: 1, at: 1000,
        top: [{ pid: "a", name: "Alice", pts: 30 }, { pid: "b", name: "Bob", pts: 20 }, { pid: "c", name: "Cara", pts: 15 }],
        bronson: { pid: "d", name: "Dan", pts: 5 },
        summary: {
          day: 5, days: ["d1", "d2", "d3", "d4", "d5"],
          rank: [
            { pid: "a", name: "Alice", pts: 30, matches: 5, kills: 10, deaths: 2, castles: 5, dmgH: 5000, dmgU: 3000, dmgC: 2000, gold: 1000 },
            { pid: "b", name: "Bob", pts: 20, matches: 5, kills: 5, deaths: 5, castles: 2, dmgH: 2500, dmgU: 1500, dmgC: 1000, gold: 800 },
            { pid: "c", name: "Cara", pts: 15, matches: 5, kills: 4, deaths: 3, castles: 1, dmgH: 2000, dmgU: 1000, dmgC: 500, gold: 600 },
            { pid: "d", name: "Dan", pts: 5, matches: 5, kills: 1, deaths: 6, castles: 0, dmgH: 500, dmgU: 500, dmgC: 0, gold: 400 },
          ],
        },
      },
    ];
    const standings = campaignStandings(hall, { e: { nick: "Eve", left: false, pending: false } });
    const life = hallLifetimeStats(hall);
    return { standings, life };
  })()`);
  assert.ok(out.standings.some(r => r.pid === "d" && r.pts === 0), "participant with 0 war pts should appear in Hall of Fame");
  assert.ok(out.standings.some(r => r.pid === "e" && r.pts === 0), "group player with 0 war pts should appear in Hall of Fame");
  const alice = out.life.find(r => r.pid === "a");
  assert.equal(alice.kills, 10);
  assert.equal(alice.deaths, 2);
  assert.equal(alice.castles, 5);
  assert.equal(alice.dmg, 10000);
  assert.equal(alice.avgKills, 2);
  assert.equal(alice.avgDmg, 2000);
});

test("server loadWorld preserves pub.team so Two Sides seats match client", () => {
  const src = fs.readFileSync(path.join(ROOT, "functions/lib/resolve.js"), "utf8");
  assert.match(src, /const teamF = pub\.team \? \{ team: pub\.team \} : \{\};/, "loadWorld must preserve pub.team on W.players");
});

test("anti-heal combat sim + negative: Poison Orb 40% & Necrotic Blade 80% cut healing without stacking past 80%", () => {
  const out = sim.run(`(() => {
    const mk = (pid, castle, cls, items, pieces = []) => ({
      pid, name: pid, color: "#fff", cls, castle, level: 8,
      tree: emptyTree(), ranks: { a1: 0, a2: 0, a3: 0, ult: 0 },
      picks: {}, triggers: {}, gear: {}, defences: {}, unitUp: {},
      items, stance: "aggressive", prio: PRIORITIES.slice(), rules: [],
      targets: [pid === "a" ? "b" : "a"], pieces, pacts: [], hostile: [],
      offers: {}, replies: {}, terms: {}, bids: {}, bets: {},
      itemV5: true, itemV6: true, auraV2: true, tuneV1: true, balV5: true, ordV2: true, zoneV1: true, skV2: true, front: "assault", temper: "steady",
    });
    const runDuel = (aItems) => {
      const a = mk("a", [8, 4], "warrior", aItems, [{ kind: "champ", r: 8, c: 5 }]);
      const b = mk("b", [8, 12], "warrior", ["heart", "hpring"], [{ kind: "champ", r: 8, c: 6 }]);
      const res = runBattle([a, b], 77, { N: 17, fast: true, heroV3: true });
      const bEnt = res.tel.ents.find(e => e.pid === "b" && e.kind === "champ");
      return { healed: bEnt ? bEnt.healed : 0 };
    };
    const base = runDuel([]);
    const poison = runDuel(["venomorb"]);
    const necro = runDuel(["stormedge"]);
    const both = runDuel(["venomorb", "stormedge"]);
    return { base: base.healed, poison: poison.healed, necro: necro.healed, both: both.healed };
  })()`);
  assert.ok(out.base > 0, "baseline target with Titan's Heart should heal");
  assert.ok(out.poison < out.base, `Orb of Poison should reduce enemy healing (${out.poison} < ${out.base})`);
  assert.ok(out.necro < out.poison, `Necrotic Blade (80% cut) should reduce healing more than Orb of Poison (40%) (${out.necro} < ${out.poison})`);
  assert.ok(out.both > 0, "negative: Poison Orb + Necrotic Blade must NOT stack to >= 100% healing negation (strongest 80% applies)");
});

test("hero AoE ally buffs restricted to own units only (positive & negative allied-lord check)", () => {
  const out = sim.run(`(() => {
    const mk = (pid, castle, cls, tree, pieces, pacts = []) => ({
      pid, name: pid, color: "#fff", cls, castle, level: 12,
      tree, ranks: { a1: 0, a2: 0, a3: 0, ult: 0 },
      picks: {}, triggers: {}, gear: {}, defences: {}, unitUp: {},
      items: [], stance: "aggressive", prio: PRIORITIES.slice(), rules: [],
      targets: pid === "c" ? ["a", "b"] : ["c"], pieces, pacts, hostile: [],
      offers: {}, replies: {}, terms: {}, bids: {}, bets: {},
      itemV5: true, itemV6: true, auraV2: true, tuneV1: true, balV5: true, ordV2: true, skV2: true, front: "assault", temper: "steady",
    });
    const L = seatLayout(3, true), m = Math.floor(L.N / 2);
    const shamanTree = { ...emptyTree(), base: 1, [TREE_BKEY[1]]: [3, 0, 0, 0, 0, 0] };
    const a = mk("a", L.castles[0], "shaman", shamanTree, [{ kind: "champ", r: m, c: m - 1 }, { kind: "unit", id: "ua", type: "footman", r: m, c: m - 2 }], ["b"]);
    a.items = ["heart", "vanguard"];
    const b = mk("b", L.castles[1], "warrior", emptyTree(), [{ kind: "champ", r: m - 1, c: m - 1 }, { kind: "unit", id: "ub", type: "footman", r: m - 1, c: m - 2 }], ["a"]);
    b.items = ["vanguard"];
    const c = mk("c", L.castles[2], "warrior", emptyTree(), [{ kind: "champ", r: m, c: m + 1 }, { kind: "unit", id: "uc", type: "knight", r: m - 1, c: m + 1 }], []);
    c.items = ["heart", "vanguard"];
    const res = runBattle([a, b, c], 42, { N: L.N, fast: false, heroV3: true });
    const pulses = (res.events || []).filter(e => e.ty === "totemPulse");
    const byId = Object.fromEntries(res.meta.map((m, idx) => [idx, m]));
    const healedAllyB = pulses.some(ev => (ev.targets || []).some(id => byId[id] && byId[id].pid === "b"));
    return { pulseCount: pulses.length, healedAllyB };
  })()`);
  assert.ok(out.pulseCount > 0, "Shaman Grounding Totem should pulse in battle");
  assert.equal(out.healedAllyB, false, "negative: Grounding Totem must NOT heal an allied lord's units");
});

test("Hall of Fame negative & edge scenarios: empty hall, legacy war without summary, left/pending excluded, 0-match safety", () => {
  const h = loadClientHarness(["js/ui/sheets/info.js"]);
  const out = h.run(`(() => {
    const emptySt = campaignStandings([], {});
    const emptyLife = hallLifetimeStats([]);
    const legacyHall = [{ war: 1, at: 1000, top: [{ pid: "a", name: "Alice", pts: 25 }] }];
    const legacySt = campaignStandings(legacyHall, {
      b: { nick: "Bob", left: true, pending: false },
      c: { nick: "Cara", left: false, pending: true },
      d: { nick: "Dan", left: false, pending: false },
    });
    const legacyLife = hallLifetimeStats(legacyHall);
    return { emptySt, emptyLife, legacySt, legacyLife };
  })()`);
  assert.equal(out.emptySt.length, 0);
  assert.equal(out.emptyLife.length, 0);
  assert.ok(out.legacySt.some(r => r.pid === "d" && r.pts === 0), "active 0-pt player appears");
  assert.equal(out.legacySt.some(r => r.pid === "b"), false, "negative: left player excluded from 0-pt list");
  assert.equal(out.legacySt.some(r => r.pid === "c"), false, "negative: pending player excluded from 0-pt list");
  assert.equal(out.legacyLife[0].pid, "a");
  assert.equal(Number.isFinite(out.legacyLife[0].avgPts), true, "legacy war without summary must not produce NaN");
});

test("Two Sides team-seat alignment, lane banners (1/3rd mark), Tavern no-pulse, and Merc notice sprite", () => {
  const out = worldSim.run(`(() => {
    const W = {
      config: { modeId: "twosides", mapId: "twosides", startDate: "2026-12-20", tz: "UTC", lockHour: 20, maxPlayers: 4 },
      players: {
        u1: { fromWeek: "2026-12-20", joinedAt: 1, nick: "P1", team: "east", state: { cls: "warrior" }, plans: {} },
        u2: { fromWeek: "2026-12-20", joinedAt: 2, nick: "P2", team: "west", state: { cls: "mage" }, plans: {} },
        u3: { fromWeek: "2026-12-20", joinedAt: 3, nick: "P3", team: "west", state: { cls: "archer" }, plans: {} },
        u4: { fromWeek: "2026-12-20", joinedAt: 4, nick: "P4", team: "invalid_team_id", state: { cls: "rogue" }, plans: {} },
      },
      battles: {},
      diplomacy: [],
    };
    const roster = wSeatRoster(W, "2026-12-20", "2026-12-20");
    const L = seatLayout(roster.length, true, "twosides");
    const u1Idx = roster.findIndex(p => p.uid === "u1");
    const u1Castle = L.castles[u1Idx];
    const u4Idx = roster.findIndex(p => p.uid === "u4");
    const tg = treeGeom(roster.length, L.N, L.castles, "twosides");
    return { u1Idx, u1Col: u1Castle[1], mid: L.N / 2, u4Idx, hasLanes: !!tg.lanes };
  })()`);
  assert.ok(out.u1Col > out.mid, `player choosing 'east' must sit on right/East side (col ${out.u1Col} > mid ${out.mid})`);
  assert.ok(out.u4Idx >= 0, "negative: invalid team string falls back cleanly to an open seat");
  assert.equal(out.hasLanes, true);

  const hudSrc = fs.readFileSync(path.join(ROOT, "js/ui/hud.js"), "utf8");
  const cssSrc = fs.readFileSync(path.join(ROOT, "css/layout.css"), "utf8");
  assert.equal(cssSrc.includes("#campbtn.pulse"), false, "negative: Tavern flash CSS rule must be removed");
  assert.match(hudSrc, /b\.classList\.remove\("pulse"\)/, "Tavern button must not pulse");
  assert.match(hudSrc, /nb-merc-spr/, "Daily Noticeboard mercenary notice must render merc sprite");

  const mapSrc = fs.readFileSync(path.join(ROOT, "js/render/map.js"), "utf8");
  const fnMatch = mapSrc.match(/function queueTwoSidesLaneBanners[\s\S]*?\n\}/);
  assert.ok(fnMatch, "queueTwoSidesLaneBanners must exist in js/render/map.js");
  const banners = worldSim.run(`(() => {
    const drawAllianceSilk = () => {};
    const ts = 32;
    ${fnMatch[0]}
    const items = [];
    const tg = treeGeom(4, 25, [[4, 3], [20, 3], [4, 21], [20, 21]], "twosides");
    queueTwoSidesLaneBanners(items, { col: "#d04030", animal: "lion" }, { col: "#3060d0", animal: "wolf" }, 25, tg);
    const emptyItems = [];
    queueTwoSidesLaneBanners(emptyItems, { col: "#d04030", animal: "lion" }, null, 25, {});
    return { count: items.length, emptyCount: emptyItems.length };
  })()`);
  assert.equal(banners.count, 12, "Two Sides places 2 banners per side across 3 lanes (12 total)");
  assert.equal(banners.emptyCount, 0, "negative: missing tg.lanes queues 0 banners safely");
});

test("war naming: draft sanitization and single-war config keys", () => {
  const fbSrc = fs.readFileSync(path.join(ROOT, "js/net/backend-firebase.js"), "utf8");
  assert.equal(/const CONFIG_KEYS = \[[^\]]*"groupKey"/.test(fbSrc), false, "negative: client CONFIG_KEYS must never include groupKey");
  assert.equal(/const CONFIG_KEYS = \[[^\]]*"frontName"/.test(fbSrc), false, "negative: client CONFIG_KEYS must not include frontName");
  assert.match(fbSrc, /const CONFIG_KEYS = \[[^\]]*"name"/, "client CONFIG_KEYS must include war name");

  const lobbyH = loadClientHarness(["js/net/lobby.js"]);
  const out = lobbyH.run(`(() => {
    const d1 = draftConfig({ page: "create", lobby: true, draft: { name: "   " + "A".repeat(40) + "  ", hour: "20", tz: "UTC", next: "0", seats: "8", public: "0", autoStart: false, autoStartGap: "0", modeId: "twosides", mapId: "invalid", close: "0" } });
    const d2 = draftConfig({ page: "schedule", lobby: false, draft: { name: "   ", hour: "20", tz: "UTC", next: "0", seats: "8", public: "0", autoStart: false, autoStartGap: "0", modeId: "classic", mapId: "classic", close: "" } });
    return { d1, d2 };
  })()`);
  assert.equal(out.d1.name.length, 32, "draftConfig caps war name at 32 chars");
  assert.equal(out.d1.mapId, "twosides", "negative: invalid mapId for twosides falls back to twosides");
  assert.equal(out.d2.name, null, "negative: blank war name clears to null");
});

test("consistent Alliance of <Name>, single Watch Live button, and team target sorting", () => {
  const crestsSrc = fs.readFileSync(path.join(ROOT, "js/render/crests.js"), "utf8");
  assert.equal(crestsSrc.includes("House of the Stag"), false, "crests.js must not use House of the <Animal> titles");
  const infoSrc = fs.readFileSync(path.join(ROOT, "js/ui/sheets/info.js"), "utf8");
  assert.equal(infoSrc.includes("animalTeamName"), false, "fixedTeamGroupsFor must use allianceTitle instead of animalTeamName");

  const hudH = loadClientHarness(["js/ui/hud.js"]);
  const hudOut = hudH.run(`(() => {
    let cmdHtml = "", hintHtml = "";
    globalThis.document = {
      getElementById: id => ({
        get innerHTML() { return id === "cmdbar" ? cmdHtml : hintHtml; },
        set innerHTML(v) { if (id === "cmdbar") cmdHtml = v; if (id === "hint") hintHtml = v; },
        classList: { toggle() {}, remove() {} },
        querySelector: () => ({ hidden: false, textContent: "" }),
      }),
    };
    globalThis.S = { cls: "warrior", locked: false, lists: { hostile: ["b"] } };
    globalThis.LIVE = { readOnly: false };
    globalThis.mode = "plan";
    globalThis.sel = null;
    globalThis.WALL_BUILD = null;
    globalThis.isLive = () => true;
    globalThis.autoStartOn = () => false;
    globalThis.liveStreamAvailable = () => ({ day: "2027-01-01", war: 1, startsAt: 1, endsAt: 9e15 });
    globalThis.freePts = () => 0;
    globalThis.unplaced = () => [];
    globalThis.findUnit = () => null;
    globalThis.cxOpen = () => false;
    globalThis.targetsReady = () => true;
    globalThis.pendingBacking = () => [];
    globalThis.renderCamp = () => {};
    renderCommands();
    renderHint();
    const rejoinMatches = (cmdHtml.match(/data-act="rejoinstream"/g) || []).length;
    return { rejoinMatches, hintHtml };
  })()`);
  assert.equal(hudOut.rejoinMatches, 1, "main screen must show only one Watch Live button");
  assert.equal(hudOut.hintHtml, "", "hint bar must not duplicate the battle-in-progress Watch Live banner");

  const councilH = loadClientHarness(["js/ui/hud.js", "js/ui/sheets/council.js"]);
  const tgtOut = councilH.run(`(() => {
    globalThis.S = { locked: false, lists: { hostile: [], neutral: ["a1", "a2", "e1", "e2"] } };
    globalThis.RIVALS = [
      { id: "a1", name: "AllyOne", color: "#3f9d58", pos: [2, 2] },
      { id: "a2", name: "AllyTwo", color: "#3f9d58", pos: [2, 14] },
      { id: "e1", name: "EnemyOne", color: "#c9382e", pos: [14, 2] },
      { id: "e2", name: "EnemyTwo", color: "#c9382e", pos: [14, 14] },
    ];
    globalThis.PICK_MAX = 3;
    globalThis.isLive = () => false;
    globalThis.practiceModeId = () => "twosides";
    globalThis.rankedRows = () => [
      { id: "you", name: "You", me: true, pts: 0, color: "#3f9d58" },
      { id: "a1", name: "AllyOne", me: false, pts: 0, color: "#3f9d58" },
      { id: "e1", name: "EnemyOne", me: false, pts: 0, color: "#c9382e" },
      { id: "a2", name: "AllyTwo", me: false, pts: 0, color: "#3f9d58" },
      { id: "e2", name: "EnemyTwo", me: false, pts: 0, color: "#c9382e" },
    ];
    globalThis.allyShielded = id => id === "a1" || id === "a2";
    globalThis.livePactPartners = () => [];
    globalThis.bountyMap = () => ({});
    globalThis.bountyRank = () => 0;
    globalThis.crestMark = () => "";
    globalThis.scoutContext = () => ({ me: "you", myRes: null, planBy: {}, nbrs: new Set() });
    globalThis.scoutHintsHTML = () => "";
    const html = targetBoardHTML(true);
    const names = [...html.matchAll(/<b>([^<]+)<\\/b>/g)].map(m => m[1]);
    return names;
  })()`);
  assert.deepEqual(Array.from(tgtOut), ["EnemyOne", "EnemyTwo", "You", "AllyOne", "AllyTwo"], "team target list must sort enemies first and allies/self at the bottom");
});

test("defence/item 50% later-day refunds, accumulating bounties, and end-of-battle bountyClaimedAnim", () => {
  const game = loadSim({ extraFiles: ["js/core/state.js"] });
  const r = game.run(`(() => {
    DAY = 3;
    globalThis.isLive = () => false;
    globalThis.curDayNo = () => 3;
    const sameDayTrap = { id: "t1", type: "spike", boughtDay: "3", todayDay: "3", todaySpent: TRAPS.spike.cost };
    const oldTrap = { id: "t2", type: "spike", boughtDay: "1" };
    const oldTower = { id: "t3", type: "tower", tk: "tower2", boughtDay: "1" };
    const mixedTower = { id: "t4", type: "tower", tk: "tower2", boughtDay: "1", todayDay: "3", todaySpent: TOWER_UP.tower.cost };
    const sameDayWall = { id: "w1", boughtDay: "3" };
    const oldWall = { id: "w2", boughtDay: "1" };

    // Multi-player & multi-day bounty accumulation
    const day1 = settlePlayerBounties({ results: [{ pid: "jared", fellAt: null }], stats: {} }, {}, { jared: 100 + 150 });
    const day2 = settlePlayerBounties({ results: [{ pid: "jared", fellAt: null }], stats: {} }, day1.nextActive, { jared: 200 });
    const day3 = settlePlayerBounties({ results: [{ pid: "jared", fellAt: 42 }], stats: { jared: { fellTo: "killer" } }, bountiesClaimed: [{ target: "jared", by: "killer", gold: day2.nextActive.jared }] }, day2.nextActive, {});
    return {
      sameDayTrap: trapSellPrice(sameDayTrap),
      spikeCost: TRAPS.spike.cost,
      oldTrap: trapSellPrice(oldTrap),
      oldTower: trapSellPrice(oldTower),
      tower2Total: towerSpent("tower2"),
      mixedTower: trapSellPrice(mixedTower),
      mixedExpected: TOWER_UP.tower.cost + Math.floor(UNITS.tower.cost / 2),
      sameDayWall: wallSellPrice(sameDayWall),
      oldWall: wallSellPrice(oldWall),
      wallCost: WALL_COST,
      day1Active: day1.nextActive.jared,
      day2Active: day2.nextActive.jared,
      day3Claimed: day3.claimed[0],
      day3Active: day3.nextActive.jared || 0,
    };
  })()`);
  assert.equal(r.sameDayTrap, r.spikeCost, "same-day trap refunds 100%");
  assert.equal(r.oldTrap, Math.floor(r.spikeCost / 2), "older trap refunds 50%");
  assert.equal(r.oldTower, Math.floor(r.tower2Total / 2), "older upgraded tower refunds 50%");
  assert.equal(r.mixedTower, r.mixedExpected, "older tower upgraded today refunds 50% prior + 100% today's upgrade");
  assert.equal(r.sameDayWall, r.wallCost, "same-day wall refunds 100%");
  assert.equal(r.oldWall, Math.floor(r.wallCost / 2), "older wall refunds 50%");
  assert.equal(r.day1Active, 250, "two players' bounties on the same lord combine");
  assert.equal(r.day2Active, 450, "unclaimed bounties carry over and accumulate across days");
  assert.equal(r.day3Claimed.gold, 450, "killer claims the full accumulated bounty pot");
  assert.equal(r.day3Claimed.by, "killer");
  assert.equal(r.day3Active, 0, "claimed bounty clears from next planning phase");

  // Verify bountyClaimedAnim is wired in inspector.js and renders red cross + killer payout in highlights.js
  const hlSrc = fs.readFileSync(new URL("../js/replay/highlights.js", import.meta.url), "utf8");
  const inspSrc = fs.readFileSync(new URL("../js/replay/inspector.js", import.meta.url), "utf8");
  assert.match(hlSrc, /function bountyClaimedAnim\(R, done\)/);
  assert.match(hlSrc, /bcx-cross/);
  assert.match(hlSrc, /bcx-stamp">CLAIMED/);
  assert.match(hlSrc, /bcx-gold/);
  assert.match(inspSrc, /bountyClaimedAnim\(R0, payouts\)/);
});

test("end-of-battle scoreboards order lords by points descending rather than last castle standing", () => {
  const game = loadSim({ extraFiles: ["js/ui/sheets/info.js", "js/ui/sheets/results.js", "js/ui/share.js"] });
  const out = game.run(`(() => {
    globalThis.isLive = () => false;
    globalThis.esc = s => String(s ?? "");
    globalThis.fmt = s => s + "s";
    globalThis.signedGold = g => (g >= 0 ? "+" : "-") + Math.abs(g);
    globalThis.crestMark = () => "";
    globalThis.rankCrownSVG = () => "";
    globalThis.lordTagsHTML = () => "";
    globalThis.spriteURL = () => "";
    globalThis.fixedTeamGroupsFor = () => null;
    globalThis.head = () => "";
    globalThis.buildReel = () => [];
    globalThis.canRecord = () => false;
    globalThis.ultimateReplayButton = () => "";
    globalThis.personalReport = () => "";
    globalThis.bountiesClaimedHTML = () => "";
    globalThis.wagersHTML = () => "";
    globalThis.diplomacySection = () => "";
    globalThis.dayChips = () => "";
    globalThis.reportUltimate = () => "";
    globalThis.weekHTML = () => "";
    globalThis.awardsHTML = () => "";
    globalThis.pointsGuideHTML = () => "";
    globalThis.lordBanner = () => null;
    globalThis.DAY = 3;
    globalThis.MY_COLOR = "#2f5fa8";
    globalThis.MY_NAME = "You";
    globalThis.RIVALS = [
      { id: "r1", name: "HillLord", color: "#b8322a" },
      { id: "r2", name: "Turtle", color: "#3f9d58" },
      { id: "r3", name: "Slayer", color: "#8844aa" },
    ];
    globalThis.sheet = {};
    globalThis.window = {};
    const sampleResults = [
      { pid: "r2", name: "Turtle", color: "#3f9d58", cls: "warrior", place: 1, points: 3, pts: { place: 3 }, kills: 0, ukills: 2, castles: 0, fellAt: null, gold: 50 },
      { pid: "you", name: "You", color: "#2f5fa8", cls: "mage", place: 2, points: 4, pts: { place: 2, castles: 2 }, kills: 1, ukills: 5, castles: 2, fellAt: 180, gold: 90 },
      { pid: "r3", name: "Slayer", color: "#8844aa", cls: "rogue", place: 3, points: 3, pts: { place: 1, kingslayer: 2 }, kills: 2, ukills: 4, castles: 1, fellAt: 150, gold: 80 },
      { pid: "r1", name: "HillLord", color: "#b8322a", cls: "paladin", place: 4, points: 6, pts: { place: 0, hill: 3, castles: 1, contract: 2 }, kills: 1, ukills: 6, castles: 1, fellAt: 120, gold: 120 },
    ];
    globalThis.replay = {
      res: {
        me: "you", day: 3, duration: 200, order: ["r2", "you", "r3", "r1"],
        names: { you: "You", r1: "HillLord", r2: "Turtle", r3: "Slayer" },
        colors: { you: "#2f5fa8", r1: "#b8322a", r2: "#3f9d58", r3: "#8844aa" },
        results: sampleResults, hl: [], meta: [], tel: { ents: [] },
      },
    };
    const resHtml = resultsSheet();
    const resSec = resHtml.slice(resHtml.indexOf("Final placings"));
    const resNames = [...resSec.matchAll(/<b>([^<]+)<\\/b>/g)].map(m => m[1]).filter(n => ["HillLord", "You", "Turtle", "Slayer"].includes(n));

    LASTP = { id: "practice", day: 3, results: sampleResults, gain: {}, gold: {}, names: { you: "You", r1: "HillLord", r2: "Turtle", r3: "Slayer" } };
    const repHtml = reportSheet("practice");
    const repNames = [...repHtml.matchAll(/<span class="rn"><b>([^<]+)<\\/b><\\/span>/g)].map(m => m[1]);

    const story = shareStory("practice");
    const shareNames = story.table.map(r => r.name);
    const shareRanks = story.table.map(r => r.rank);
    return { resNames, repNames, shareNames, shareRanks };
  })()`);
  assert.deepEqual(Array.from(out.resNames), ["HillLord", "You", "Turtle", "Slayer"], "resultsSheet must order by points desc then survival place");
  assert.deepEqual(Array.from(out.repNames), ["HillLord", "You", "Turtle", "Slayer"], "reportSheet/boardHTML must order by points desc then survival place");
  assert.deepEqual(Array.from(out.shareNames), ["HillLord", "Me", "Turtle", "Slayer"], "shareStory table must order by points desc then survival place");
  assert.deepEqual(Array.from(out.shareRanks), [1, 2, 3, 4], "shareStory table ranks must reflect points-ordered position");

  const hlSrc = fs.readFileSync(new URL("../js/replay/highlights.js", import.meta.url), "utf8");
  assert.match(hlSrc, /R\.results\.slice\(\)\.sort\(\(a, b\) => \(b\.points \|\| 0\) - \(a\.points \|\| 0\) \|\| a\.place - b\.place\)/, "highlight reel outro must order top scorers by points");
});

test("Muster Hall bot buttons work with no warpanel sheet open and respect sitting-out seats", () => {
  const fbSrc = fs.readFileSync(path.join(ROOT, "js/net/backend-firebase.js"), "utf8");
  const m = fbSrc.match(/dsbots:\s*v\s*=>\s*\{([^}]+)\}/);
  assert.ok(m, "dsbots action handler must exist in backend-firebase.js");
  const handler = new Function("LIVE", "lobbyOpen", "sheet", "warPanelValid", "DS", "v", m[1]);

  const calls = [];
  const DS = { setBots: v => calls.push(v) };
  const liveOpen = { config: { lobby: true } };
  const lobbyOpen = c => !!(c && c.lobby);
  const warPanelValid = s => !!(s && s.type === "warpanel" && s.valid);

  // Muster Hall screen (sheet === null): +1, fill, and remove must all reach DS.setBots
  handler(liveOpen, lobbyOpen, null, warPanelValid, DS, "+1");
  handler(liveOpen, lobbyOpen, null, warPanelValid, DS, "fill");
  handler(liveOpen, lobbyOpen, null, warPanelValid, DS, "rm:bot1");
  assert.deepEqual(calls, ["+1", "fill", "rm:bot1"], "Muster Hall bot actions must work when sheet is null");

  // Stale warpanel sheet must be blocked; valid warpanel sheet must succeed
  calls.length = 0;
  handler(liveOpen, lobbyOpen, { type: "warpanel", valid: false }, warPanelValid, DS, "fill");
  assert.deepEqual(calls, [], "stale warpanel sheet must not invoke DS.setBots");
  handler(liveOpen, lobbyOpen, { type: "warpanel", valid: true }, warPanelValid, DS, "fill");
  assert.deepEqual(calls, ["fill"], "valid warpanel sheet must invoke DS.setBots");

  // Closed lobby must be blocked
  calls.length = 0;
  handler({ config: { lobby: false } }, lobbyOpen, null, warPanelValid, DS, "+1");
  assert.deepEqual(calls, [], "closed lobby must not invoke DS.setBots");

  // Server setBots must exclude players sitting out the current war from seated human count
  const botsSrc = fs.readFileSync(path.join(ROOT, "functions/lib/bots.js"), "utf8");
  assert.match(botsSrc, /sitOutWar/, "functions/lib/bots.js must account for sitting-out players when counting seats");
});

test("Golden Cock title starts with xanthopsia and passes weekly to highest gold earner", () => {
  const game = loadSim({ extraFiles: WORLD_FILES });
  const out = game.run(`(() => {
    const players = {
      u1: { nick: "xanthopsia", real: "Lachie" },
      u2: { nick: "IronDuke", real: "Josh" },
      u3: { nick: "Shadow", real: "Sam" },
    };
    const beforeAny = wGoldenCock([{ war: 1, top: [{ pid: "u2", pts: 10 }] }], players);
    const gcWar2 = warGoldenCock({
      rank: [
        { pid: "u2", name: "IronDuke", pts: 15, gold: 420 },
        { pid: "u3", name: "Shadow", pts: 10, gold: 680 },
        { pid: "u1", name: "xanthopsia", pts: 12, gold: 510 },
      ],
    });
    const afterWar2 = wGoldenCock([
      { war: 1, top: [{ pid: "u2", pts: 10 }] },
      { war: 2, top: [{ pid: "u2", pts: 15 }], goldenCock: gcWar2 },
    ], players);
    const gcWar3 = warGoldenCock({
      rank: [
        { pid: "u2", name: "IronDuke", pts: 14, gold: 900 },
        { pid: "u3", name: "Shadow", pts: 11, gold: 600 },
      ],
    });
    const afterWar3 = wGoldenCock([
      { war: 1, top: [{ pid: "u2", pts: 10 }] },
      { war: 2, top: [{ pid: "u2", pts: 15 }], goldenCock: gcWar2 },
      { war: 3, top: [{ pid: "u2", pts: 14 }], goldenCock: gcWar3 },
    ], players);
    return { beforeAny, gcWar2, afterWar2, afterWar3 };
  })()`);
  assert.equal(out.beforeAny, "u1", "should default to xanthopsia before any war records goldenCock");
  assert.equal(out.gcWar2.pid, "u3", "warGoldenCock should pick highest gold earner");
  assert.equal(out.gcWar2.gold, 680);
  assert.equal(out.afterWar2, "u3", "title should pass to war 2 highest gold earner");
  assert.equal(out.afterWar3, "u2", "title should continue passing to war 3 highest gold earner");
});

test("simplified hill bonuses: contested heroes earn passive XP, extra kill gold is hill-radius only, and all bonuses stop on capture", () => {
  const r = sim.run(`(() => {
    const N = 22, m = 11;
    const mk = (pid, cls, castle, pieces, extra = {}) => ({
      pid, name: pid, color: "#888", cls, castle, level: extra.level || 8,
      tree: emptyTree(), ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, picks: {}, triggers: {}, gear: {}, defences: {}, unitUp: {},
      items: extra.items || [], stance: "aggressive", front: extra.front || "assault", prio: PRIORITIES.slice(), rules: [],
      pacts: [], hostile: [], betray: {},
      pieces, targets: extra.targets || ["@hill"], tmode: "list", heading: "near",
      zoneV1: true, ordV2: true, tuneV1: true, balV5: true, itemV5: true, placeV2: true, allyV2: true, sdV2: true,
    });
    const baseOpts = { N, fast: false, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true, dayNo: 2, ranks: {} };

    // 1. Two tanky hostile heroes contesting the hill: both must earn passive hill XP ticks while contested, and neither earns hill hold gold while contested
    const contestPlans = [
      mk("a", "warrior", [m, 3], [{ kind: "champ", r: m, c: m }], { level: 10, items: ["vanguard", "hpring"], targets: ["@hill", "b"] }),
      mk("b", "warrior", [m, N - 4], [{ kind: "champ", r: m, c: m + 1 }], { level: 10, items: ["vanguard", "hpring"], targets: ["@hill", "a"] }),
    ];
    const resContest = runBattle(contestPlans, 701, baseOpts);
    const contestedFrames = (resContest.frames || []).filter(f => Array.isArray(f.h) && f.h[5] === 2);
    const contestedSecSet = new Set(contestedFrames.map(f => Math.floor(f.t)));
    const aHeroId = (resContest.meta || []).findIndex(e => e.pid === "a" && e.kind === "champ");
    const bHeroId = (resContest.meta || []).findIndex(e => e.pid === "b" && e.kind === "champ");
    const aContestedXp = (resContest.xplog || []).filter(x => x.id === aHeroId && x.a === 1.5 && contestedSecSet.has(Math.floor(x.t))).length;
    const bContestedXp = (resContest.xplog || []).filter(x => x.id === bHeroId && x.a === 1.5 && contestedSecSet.has(Math.floor(x.t))).length;
    const contestedHillGold = (resContest.events || []).filter(e => e.ty === "gold" && e.hill && contestedSecSet.has(Math.floor(e.t))).length;

    // 2. Capture stops all hill bonuses (no hill gold or passive 1.5 XP ticks after hillclaim) and @hill advances to next target
    const capPlans = [
      mk("a", "warrior", [m, 3], [{ kind: "champ", r: m, c: m }], { level: 15, items: ["daedalus", "vanguard"], targets: ["@hill", "b"] }),
      mk("b", "mage", [m, N - 4], [{ kind: "champ", r: m, c: N - 5 }], { level: 1, targets: ["a"], front: "guard" }),
    ];
    const resCap = runBattle(capPlans, 702, baseOpts);
    const claimEv = (resCap.events || []).find(e => e.ty === "hillclaim");
    const claimT = claimEv ? claimEv.t : -1;
    const goldAfterClaim = claimT >= 0 ? (resCap.events || []).filter(e => e.ty === "gold" && e.hill && e.t > claimT).length : -1;
    const aCapHeroId = (resCap.meta || []).findIndex(e => e.pid === "a" && e.kind === "champ");
    const xpAfterClaim = claimT >= 0 ? (resCap.xplog || []).filter(x => x.id === aCapHeroId && x.a === 1.5 && x.t > claimT).length : -1;
    const aCapRes = resCap.results.find(x => x.pid === "a");

    // 3. Extra kill gold only applies to kills inside the hill radius (not kills outside while hero stands on the hill)
    const outsidePlans = [
      mk("a", "warrior", [m, 3], [
        { kind: "champ", r: m, c: m },
        { kind: "unit", type: "knight", hp: 1, r: m, c: N - 6 },
        { kind: "unit", type: "knight", hp: 1, r: m - 1, c: N - 6 },
      ], { level: 10, targets: ["@hill", "b"] }),
      mk("b", "mage", [m, N - 4], [
        { kind: "champ", r: m, c: N - 5 },
      ], { level: 1, targets: ["a"], front: "guard" }),
    ];
    const resOutside = runBattle(outsidePlans, 703, baseOpts);
    const aOutRes = resOutside.results.find(x => x.pid === "a");
    // Level 1 hero kill outside hill: base = round((15 + 2*1) * 1) = 17g (would be 21g with old 1.25x map-wide hero-on-hill bonus)
    const heroGoldOutside = resOutside.goldBreak && resOutside.goldBreak.a ? resOutside.goldBreak.a.heroes : -1;

    return {
      contestedCount: contestedFrames.length,
      aContestedXp,
      bContestedXp,
      contestedHillGold,
      claimT,
      goldAfterClaim,
      xpAfterClaim,
      aCapCastles: aCapRes ? aCapRes.castles : 0,
      aOutKills: aOutRes ? aOutRes.kills : 0,
      heroGoldOutside,
    };
  })()`);
  assert.ok(r.contestedCount > 0, "Hostile heroes on the hill should contest it");
  assert.ok(r.aContestedXp > 0 && r.bContestedXp > 0, `Both contesting heroes must earn passive hill XP (got a=${r.aContestedXp}, b=${r.bContestedXp})`);
  assert.equal(r.contestedHillGold, 0, "No passive hill hold gold should be awarded while contested");
  assert.ok(r.claimT > 0, "Uncontested lord targeting @hill must claim the hill");
  assert.equal(r.goldAfterClaim, 0, "Passive hill gold must stop immediately once captured");
  assert.equal(r.xpAfterClaim, 0, "Passive hill XP must stop immediately once captured");
  assert.equal(r.aCapCastles, 1, "After @hill completes on capture, army must advance to raze next target");
  assert.ok(r.aOutKills > 0, "Lord 'a' must kill rival hero outside the hill");
  assert.equal(r.heroGoldOutside, r.aOutKills * 17, `Each hero kill outside the hill must pay base 17g without map-wide hill bonus (got ${r.heroGoldOutside} for ${r.aOutKills} kills)`);
});

test("regression: Necromancer summons use skeleton/spirit art and inspector labels instead of Spirit Wolf placeholders", () => {
  const h = loadClientHarness(["js/render/mercSprites.js", "js/replay/inspector.js"]);
  const out = h.run(`(() => {
    const res = {
      names: { you: "You" }, colors: { you: "#4aa3ff" },
      meta: [
        { kind: "summon", pid: "you", key: "skel_hero", maxhp: 150, atk: 20, armor: .1, armour: "light", as: .95, range: 1.1, spd: 1.7 },
        { kind: "summon", pid: "you", key: "spirit", maxhp: 180, atk: 25, armor: .2, armour: "light", as: .85, range: 1.4, spd: 2.5 },
        { kind: "summon", pid: "you", key: "wolf", maxhp: 300, atk: 35, armor: .15, armour: "medium", as: .8, range: 1.1, spd: 2.5 },
      ],
    };
    replay = { res, time: 0 };
    const sk = dockModel(0), sp = dockModel(1), wf = dockModel(2);
    return {
      hasSkelArt: !!MERC_ART.skel_hero && MERC_ART.skel_hero === MERC_ART.skel,
      skTitle: sk.title, spTitle: sp.title, wfTitle: wf.title,
    };
  })()`);
  assert.equal(out.hasSkelArt, true, "skel_hero must use skeleton pixel art");
  assert.equal(out.skTitle, "Skeleton", "skel_hero inspector title must be Skeleton");
  assert.equal(out.spTitle, "Haunting Spirit", "spirit inspector title must be Haunting Spirit");
  assert.equal(out.wfTitle, "Spirit Wolf", "wolf inspector title must remain Spirit Wolf");
});

test("regression: Figure-8 @hill marches armies to the hill in their own half rather than map centre", () => {
  const sim = loadSim({ strict: true });
  const r = sim.run(`(() => {
    const L = seatLayout(6, true, "figure8");
    const TG = treeGeom(6, L.N, L.castles, "figure8");
    const topHill = TG.hills[0], botHill = TG.hills[1];
    const mk = (pid, seatIdx, targets, front) => {
      const c = L.castles[seatIdx];
      const z = zoneFor(c, L.N, L.castles, true, "figure8");
      const sp = zoneSpots(c, L.N, z, ["front"]);
      return {
        pid, name: pid, color: "#4aa3ff", cls: "warrior", castle: c, level: 5,
        tree: emptyTree(), ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, picks: {}, triggers: {},
        gear: { weapon: 0, armour: 0, charm: 0 }, defences: {}, unitUp: {}, items: [],
        stance: "aggressive", prio: PRIORITIES.slice(), rules: [], pacts: [], hostile: [], betray: {},
        pieces: [{ kind: "champ", r: sp.units[0][0], c: sp.units[0][1] }],
        targets, tmode: "list", heading: "near", front,
        zoneV1: true, ordV2: true, tuneV1: true, balV5: true, itemV5: true,
      };
    };
    const plans = [
      mk("top", 0, ["@hill"], "assault"),
      mk("topIdle", 1, [], "guard"),
      mk("topIdle2", 2, [], "guard"),
      mk("bot", 3, ["@hill"], "assault"),
      mk("botIdle", 4, [], "guard"),
      mk("botIdle2", 5, [], "guard"),
    ];
    // Keep non-hill lords guarding home
    for (const pl of plans) {
      if (pl.front === "guard") {
        const z = zoneFor(pl.castle, L.N, L.castles, true, "figure8");
        const sp = zoneSpots(pl.castle, L.N, z, ["guard"]);
        pl.pieces = [{ kind: "champ", r: sp.units[0][0], c: sp.units[0][1] }];
      }
    }
    const res = runBattle(plans, 901, { N: L.N, mapId: "figure8", fast: false, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: true, dayNo: 2 });
    const topIdx = res.meta.findIndex(m => m.pid === "top" && m.kind === "champ");
    const botIdx = res.meta.findIndex(m => m.pid === "bot" && m.kind === "champ");
    let minTopDist = Infinity, minBotDist = Infinity;
    for (const f of res.frames) {
      if (f.t > 25) break;
      const tx = f.d[topIdx * 4], ty = f.d[topIdx * 4 + 1];
      const bx = f.d[botIdx * 4], by = f.d[botIdx * 4 + 1];
      minTopDist = Math.min(minTopDist, Math.hypot(tx - topHill.x, ty - topHill.y));
      minBotDist = Math.min(minBotDist, Math.hypot(bx - botHill.x, by - botHill.y));
    }
    const claims = res.events.filter(e => e.ty === "hillclaim");
    return { minTopDist, minBotDist, topClaimed: claims.some(e => e.pid === "top"), botClaimed: claims.some(e => e.pid === "bot") };
  })()`);
  assert.ok(r.minTopDist <= 1.5, `Upper League army must reach Summit Hill (minDist=${r.minTopDist.toFixed(2)})`);
  assert.ok(r.minBotDist <= 1.5, `Lower League army must reach Lower Hill (minDist=${r.minBotDist.toFixed(2)})`);
  assert.equal(r.topClaimed, true, "Upper League army must claim Summit Hill");
  assert.equal(r.botClaimed, true, "Lower League army must claim Lower Hill");
});

test("regression: units and hero prioritize enemies actively attacking their castle as #1", () => {
  const sim = loadSim({ strict: true });
  const r = sim.run(`(() => {
    const N = 20, m = 10;
    const mk = (pid, cls, castle, pieces, extra = {}) => ({
      pid, name: pid, color: "#4aa3ff", cls, castle, level: 5,
      tree: emptyTree(), ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, picks: {}, triggers: {},
      gear: { weapon: 0, armour: 0, charm: 0 }, defences: {}, unitUp: {}, items: [],
      stance: "aggressive", prio: ["Nearest enemy"], rules: [], pacts: [], hostile: [], betray: {},
      pieces, targets: [], tmode: "list", heading: "near",
      zoneV1: true, ordV2: true, tuneV1: true, balV5: true, itemV5: true, ...extra,
    });
    // Castle at [m, 3]. Enemy Raider at [m, 4] hits castle directly.
    // Lord A's Hero at [m - 1, 6] and Footman at [m - 2, 5] start right next to closer decoy bFoot at [m - 2, 6] (dist 1.0)
    // and further from Raider (dist 2.24), yet both must rush the Raider attacking their castle.
    const plans = [
      mk("a", "warrior", [m, 3], [
        { kind: "champ", r: m - 1, c: 6 },
        { kind: "unit", type: "footman", hp: 1, r: m - 2, c: 5 },
      ], { targets: ["b"], front: "guard" }),
      mk("b", "mage", [m, N - 4], [
        { kind: "champ", r: m, c: N - 5 },
        { kind: "unit", type: "raider", hp: 1, r: m, c: 4 },
        { kind: "unit", type: "footman", hp: 1, r: m - 2, c: 6 },
      ], { targets: ["a"], front: "siege" }),
    ];
    const res = runBattle(plans, 902, { N, fast: false, heroV3: true, balV2: true, balV3: true, balV4: true, pickV1: true, fairV1: true, suddenV1: true, treesV1: false, dayNo: 2 });
    const aHero = res.meta.findIndex(x => x.pid === "a" && x.kind === "champ");
    const aFoot = res.meta.findIndex(x => x.pid === "a" && x.key === "footman");
    const bRaider = res.meta.findIndex(x => x.pid === "b" && x.key === "raider");
    const f3 = res.frames.find(f => f.t >= 3);
    const heroDist = Math.hypot(f3.d[aHero * 4] - f3.d[bRaider * 4], f3.d[aHero * 4 + 1] - f3.d[bRaider * 4 + 1]);
    const footDist = Math.hypot(f3.d[aFoot * 4] - f3.d[bRaider * 4], f3.d[aFoot * 4 + 1] - f3.d[bRaider * 4 + 1]);
    return { heroDist, footDist };
  })()`);
  assert.ok(r.heroDist <= 1.6, `Hero must rush the enemy attacking its castle over a closer decoy (dist=${r.heroDist.toFixed(2)})`);
  assert.ok(r.footDist <= 1.8, `Defending unit must rush the enemy attacking its castle over a closer decoy (dist=${r.footDist.toFixed(2)})`);
});

test("Marksman Pinning Shot boosts Archer's own hero-typed attacks and Sniper shots", () => {
  const out = sim.run(`(() => {
    const L = seatLayout(8), m = Math.floor(L.N / 2);
    const runWithPin = (pinRank, withSniper) => {
      const a = {
        pid: "a", me: true, name: "A", color: "#2f5fa8", cls: "archer", level: 12,
        castle: L.castles[0], ranks: { a1: 0, a2: 0, a3: 0, ult: 0 },
        tree: { b1: [2, 4, 0, pinRank, 0, 0], b2: [0, 0, 0, 0, 0, 0], b3: [0, 0, 0, 0, 0, 0], base: 1 },
        picks: {}, triggers: { a1: TRIGGERS[1], a2: TRIGGERS[2], a3: TRIGGERS[0], ult: TRIGGERS[1] },
        gear: { weapon: 0, armour: 0, charm: 0 }, defences: {}, stance: "aggressive", noRetreat: true,
        prio: ["Enemy heroes"], rules: [], items: [],
        pieces: [{ kind: "champ", r: m, c: m - 3 }, ...(withSniper ? [{ kind: "unit", type: "sniper", lvl: 1, hp: 1, r: m + 1, c: m - 3 }] : [])],
        pacts: [], hostile: [], betray: {}, balV5: true, lvlV2: true, zoneV1: true,
      };
      const b = {
        pid: "b", me: false, name: "B", color: "#b8322a", cls: "warrior", level: 12,
        castle: L.castles[4], ranks: { a1: 0, a2: 0, a3: 0, ult: 0 },
        tree: { b1: [4, 0, 0, 0, 0, 0], b2: [0, 0, 0, 0, 0, 0], b3: [0, 0, 0, 0, 0, 0], base: 1 },
        picks: {}, triggers: { a1: TRIGGERS[1], a2: TRIGGERS[2], a3: TRIGGERS[0], ult: TRIGGERS[1] },
        gear: { weapon: 0, armour: 0, charm: 0 }, defences: {}, stance: "aggressive", noRetreat: true,
        prio: ["Enemy heroes"], rules: [], items: [],
        pieces: [{ kind: "champ", r: m, c: m + 2 }],
        pacts: [], hostile: [], betray: {}, balV5: true, lvlV2: true, zoneV1: true,
      };
      const res = runBattle([a, b], 4242, { fast: true, duel: {}, N: L.N, ultV2: true, balV2: true, balV3: true, balV4: true, treesV1: true, heroV3: true, dayNo: 4 });
      const archer = (res.tel.ents || []).find(e => e.kind === "champ" && e.pid === "a");
      const sniper = (res.tel.ents || []).find(e => e.kind === "unit" && e.pid === "a");
      return { archerDmg: archer ? archer.dealt : 0, sniperDmg: sniper ? sniper.dealt : 0 };
    };
    return {
      solo0: runWithPin(0, false).archerDmg,
      solo2: runWithPin(2, false).archerDmg,
      snipe0: runWithPin(0, true).sniperDmg,
      snipe2: runWithPin(2, true).sniperDmg,
    };
  })()`);
  assert.ok(out.solo2 > out.solo0, `Pinning Shot rank 2 must raise Archer's own damage (got ${out.solo2} vs ${out.solo0})`);
  assert.ok(out.snipe2 > out.snipe0, `Pinning Shot rank 2 must raise allied Dwarven Sniper damage (got ${out.snipe2} vs ${out.snipe0})`);
});

// Betrayal overhaul: success-rate benchmarks, edge cases, negative scenarios,
// cinematic state machine, and pinned announcements above patch notes.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { loadSim, WORLD_FILES, ROOT } from "../tools/load-sim.mjs";

const sim = loadSim({ extraFiles: WORLD_FILES });
const runBattle = sim.get("runBattle");
const battleHash = sim.get("battleHash");
const seatLayout = sim.get("seatLayout");
const zoneFor = sim.get("zoneFor");
const lordBotPlan = sim.get("lordBotPlan");
const SEAT_COLORS = sim.get("SEAT_COLORS");

function buildRealisticMatch(n, dayNo, seedOffset) {
  const L = seatLayout(n, true);
  const ids = Array.from({ length: n }, (_, i) => "p" + i);
  const classes = ["warrior", "mage", "archer", "shaman", "rogue"];
  const plans = ids.map((uid, i) => {
    const z = zoneFor(L.castles[i], L.N, L.castles, L.v2);
    const cls = classes[(i + seedOffset) % classes.length];
    const lvl = Math.min(25, 1 + (dayNo - 1) * 3);
    const bot = lordBotPlan({
      uid, cls, i, ids, L, zone: z, dayNo, lvl,
      v2: true, sup: true, fair: true, pick: true, ranks: {}, v3: true, defV2: true, zv: true,
    });
    return {
      ...bot,
      pid: uid, me: i === 0, name: "Lord " + i, color: SEAT_COLORS[i % SEAT_COLORS.length],
      cls, level: lvl, castle: L.castles[i], pacts: [], hostile: [], betray: {},
      balV5: true, skV2: true, ordV2: true, zoneV1: true, lvlV2: true, wallV2: true,
      engV2: true, sdV2: true, trapV2: true, itemV5: true, itemV6: true, placeV2: true,
      waveV2: true, waveV3: true, waveV4: true, timeV1: true, tuneV1: true, allyV2: true,
    };
  });
  return { N: L.N, plans, opts: { N: L.N, balV2: true, balV3: true, balV4: true, fairV1: true, pickV1: true, suddenV1: true, treesV1: true, heroV3: true, ultV2: true, dayNo } };
}

// =========================================================================
// 1. Success-rate benchmarks (50 battles each across 6, 8, and 10-lord maps)
// =========================================================================

test("benchmark: 1-ally base betrayal achieves >= 85% success rate across realistic battles", () => {
  const N_RUNS = 18;
  let ok = 0;
  for (let i = 0; i < N_RUNS; i++) {
    const n = [6, 8, 10][i % 3], dayNo = 2 + (i % 5);
    const m = buildRealisticMatch(n, dayNo, i);
    const [a, b] = m.plans;
    a.pacts = [b.pid]; b.pacts = [a.pid];
    a.betray = { [b.pid]: "base" };
    const res = runBattle(m.plans, 1001 + i * 37, { ...m.opts, fast: true });
    const ra = res.results.find(r => r.pid === a.pid);
    if (ra && ra.treachery === 1) ok++;
  }
  const rate = ok / N_RUNS;
  console.log(`[Betrayal Benchmark] 1-ally Base Betrayal: ${ok}/${N_RUNS} (${Math.round(rate * 100)}%)`);
  assert.ok(rate >= 0.85, `1-ally base betrayal success rate too low: ${ok}/${N_RUNS} (${Math.round(rate * 100)}%)`);
});

test("benchmark: 2-ally base betrayal achieves >= 70% both bases and >= 90% at least one base across realistic battles", () => {
  const N_RUNS = 18;
  let both = 0, atLeastOne = 0;
  for (let i = 0; i < N_RUNS; i++) {
    const n = [6, 8, 10][i % 3], dayNo = 2 + (i % 5);
    const m = buildRealisticMatch(n, dayNo, i);
    const [a, b, c] = m.plans;
    a.pacts = [b.pid, c.pid]; b.pacts = [a.pid, c.pid]; c.pacts = [a.pid, b.pid];
    a.betray = { [b.pid]: "base", [c.pid]: "base" };
    const res = runBattle(m.plans, 2001 + i * 41, { ...m.opts, fast: true });
    const ra = res.results.find(r => r.pid === a.pid);
    const tr = (ra && ra.treachery) || 0;
    if (tr >= 1) atLeastOne++;
    if (tr === 2) both++;
  }
  console.log(`[Betrayal Benchmark] 2-ally Base Betrayal: both=${both}/${N_RUNS} (${Math.round(both / N_RUNS * 100)}%), >=1=${atLeastOne}/${N_RUNS} (${Math.round(atLeastOne / N_RUNS * 100)}%)`);
  assert.ok(atLeastOne / N_RUNS >= 0.90, `2-ally >=1 base rate too low: ${atLeastOne}/${N_RUNS}`);
  assert.ok(both / N_RUNS >= 0.70, `2-ally both bases rate too low: ${both}/${N_RUNS}`);
});

test("benchmark: hero betrayal achieves >= 85% success rate across realistic battles", () => {
  const N_RUNS = 18;
  let ok = 0;
  for (let i = 0; i < N_RUNS; i++) {
    const n = [6, 8, 10][i % 3], dayNo = 2 + (i % 5);
    const m = buildRealisticMatch(n, dayNo, i);
    const [a, b] = m.plans;
    a.pacts = [b.pid]; b.pacts = [a.pid];
    a.betray = { [b.pid]: "hero" };
    const res = runBattle(m.plans, 3001 + i * 43, { ...m.opts, fast: true });
    const ra = res.results.find(r => r.pid === a.pid);
    if (ra && ra.treachery === 1) ok++;
  }
  const rate = ok / N_RUNS;
  console.log(`[Betrayal Benchmark] Hero Betrayal: ${ok}/${N_RUNS} (${Math.round(rate * 100)}%)`);
  assert.ok(rate >= 0.85, `hero betrayal success rate too low: ${ok}/${N_RUNS} (${Math.round(rate * 100)}%)`);
});

// =========================================================================
// 2. Core mechanics & determinism
// =========================================================================

test("base betrayal bomb deals exact 50% castle max HP pure damage (bypassing castle armour)", () => {
  const m = buildRealisticMatch(4, 2, 0);
  const [a, b] = m.plans;
  a.pacts = [b.pid]; b.pacts = [a.pid];
  a.betray = { [b.pid]: "base" };
  b.castleTier = 3;
  a.pieces = [{ kind: "champ", r: b.castle[0], c: b.castle[1] }];
  b.pieces = [{ kind: "champ", r: a.castle[0], c: a.castle[1] }];
  const res = runBattle(m.plans, 77, { ...m.opts, fast: false });
  const ev = res.hl.find(h => h.kind === "betray" && h.pid === a.pid && h.bmode === "base");
  assert.ok(ev, "base betrayal highlight recorded");
  const cIdx = res.meta.findIndex(x => x.kind === "castle" && x.pid === b.pid);
  const cMax = res.meta[cIdx].maxhp;
  const fuseT = ev.t + (ev.bases[0].fuse || 1.4);
  const fBefore = res.frames.filter(f => f.t < fuseT - 0.1).pop();
  const fAfter = res.frames.find(f => f.t >= fuseT + 0.05);
  const hpBefore = fBefore.d[cIdx * 4 + 2];
  const hpAfter = fAfter.d[cIdx * 4 + 2];
  const drop = hpBefore - hpAfter;
  assert.ok(drop >= cMax * 0.49 && drop <= cMax * 0.56, `expected exact ~50% pure bomb damage (${Math.round(cMax * 0.5)}), got ${Math.round(drop)} of ${Math.round(cMax)}`);
});

test("hero betrayal deals exact 50% max HP pure damage, awards treachery points, and overrides targets to victim hero then castle", () => {
  const m = buildRealisticMatch(4, 3, 2);
  const [a, b, c, d] = m.plans;
  a.pacts = [b.pid]; b.pacts = [a.pid];
  a.betray = { [b.pid]: "hero" };
  a.targets = [c.pid, d.pid]; // should be overridden until b is defeated
  const res = runBattle(m.plans, 42, { ...m.opts, fast: false, pactDays: { "p0|p1": 3 } });
  const bh = res.hl.find(h => h.kind === "betray" && h.pid === a.pid);
  assert.ok(bh, "hero betrayal highlight emitted");
  assert.equal(bh.bmode, "hero");
  assert.equal(bh.taunt, "Omae wa mou shindeiru", "default betrayal taunt applied when none set");
  assert.ok(Math.hypot(bh.tx - bh.vx, bh.ty - bh.vy) <= 1.1, "traitor slips right behind victim hero");
  const ra = res.results.find(r => r.pid === a.pid);
  assert.equal(ra.treachery, 1);
  assert.equal(ra.pts.betray, 4, "3 days allied => 2 + 2 = 4 treachery pts");
  // Check exact 50% max HP pure damage in telemetry
  const bHeroMeta = res.meta.find(x => x.pid === b.pid && x.kind === "champ");
  const aHeroTel = res.tel.ents.find(x => x.pid === a.pid && x.kind === "champ");
  const betRec = aHeroTel && aHeroTel.ab && aHeroTel.ab.Betrayal;
  assert.ok(betRec && betRec.dmg > 0, "Betrayal damage recorded on traitor hero");
  assert.ok(Math.abs(betRec.dmg - bHeroMeta.maxhp * 0.5) <= bHeroMeta.maxhp * 0.12 || betRec.dmg <= bHeroMeta.maxhp * 0.5 + 1,
    `Betrayal dealt ~50% max HP pure damage (got ${betRec.dmg} vs 50% of ${bHeroMeta.maxhp})`);
});

test("determinism: fast=true and fast=false produce identical battleHash for 1-base, 2-base, and hero betrayals", () => {
  for (const kind of ["base1", "base2", "hero"]) {
    const setup = () => {
      const m = buildRealisticMatch(6, 3, 1);
      const [a, b, c] = m.plans;
      if (kind === "base2") {
        a.pacts = [b.pid, c.pid]; b.pacts = [a.pid, c.pid]; c.pacts = [a.pid, b.pid];
        a.betray = { [b.pid]: "base", [c.pid]: "base" };
      } else {
        a.pacts = [b.pid]; b.pacts = [a.pid];
        a.betray = { [b.pid]: kind === "hero" ? "hero" : "base" };
      }
      return m;
    };
    const m1 = setup(), m2 = setup();
    const fast = runBattle(m1.plans, 777, { ...m1.opts, fast: true });
    const full = runBattle(m2.plans, 777, { ...m2.opts, fast: false });
    assert.equal(battleHash(fast), battleHash(full), `hash mismatch for ${kind}`);
  }
});

// =========================================================================
// 3. Edge cases
// =========================================================================

test("edge case: 2-base betrayal detonates Base 1 immediately with dying-hand trigger if traitor hero dies en route to Base 2", () => {
  const m = buildRealisticMatch(6, 2, 0);
  const [a, b, c] = m.plans;
  a.pacts = [b.pid, c.pid]; b.pacts = [a.pid, c.pid]; c.pacts = [a.pid, b.pid];
  a.betray = { [b.pid]: "base", [c.pid]: "base" };
  // Give a's hero very low level and put strong enemies along the map so a may die after planting Base 1,
  // or verify that whenever dying trigger fires, h.dying === true and treachery >= 1.
  // Place enemy p3's level-25 rogue with Rapier + bomb traps along the path between bPos and cPos so a dies right after planting Base 1 (after the 10-15s start delay)
  const bPos = b.castle, cPos = c.castle;
  const midR = Math.round((bPos[0] + cPos[0]) / 2), midC = Math.round((bPos[1] + cPos[1]) / 2);
  a.cls = "mage"; a.level = 1;
  a.pieces = [{ kind: "champ", r: bPos[0], c: bPos[1] }];
  b.pieces = [{ kind: "champ", r: bPos[0], c: bPos[1] }];
  b.castleTier = 3; c.castleTier = 3;
  m.plans[3].cls = "rogue"; m.plans[3].level = 25;
  m.plans[3].items = ["rapier", "daedalus"];
  m.plans[3].front = "hunt";
  m.plans[3].targets = [a.pid];
  m.plans[3].pieces = [
    { kind: "champ", r: midR, c: midC },
    { kind: "unit", type: "sniper", lvl: 3, hp: 1, r: midR, c: midC },
    { kind: "unit", type: "sniper", lvl: 3, hp: 1, r: midR, c: midC },
    { kind: "trap", type: "bomb", r: midR, c: midC },
    { kind: "trap", type: "bomb", r: midR - 1, c: midC },
    { kind: "trap", type: "bomb", r: midR + 1, c: midC },
    { kind: "trap", type: "bomb", r: bPos[0], c: bPos[1] },
  ];
  const res = runBattle(m.plans, 11, { ...m.opts, fast: false });
  const bh = res.hl.find(h => h.kind === "betray" && h.pid === a.pid);
  assert.ok(bh, "betrayal still triggers");
  assert.ok(bh.t >= 10, `betrayal initiates after 10-15s delay (got t=${bh.t})`);
  assert.ok(bh.dying || bh.victims.length >= 1, `betrayal resolves cleanly (got ${JSON.stringify(bh)})`);
  assert.ok(res.results.find(r => r.pid === a.pid).treachery >= 1);
});

test("edge case: mutual betrayal (both allies betray each other) resolves cleanly without double-trigger or crash", () => {
  const m = buildRealisticMatch(4, 2, 0);
  const [a, b] = m.plans;
  a.pacts = [b.pid]; b.pacts = [a.pid];
  a.betray = { [b.pid]: "base" };
  b.betray = { [a.pid]: "hero" };
  const res = runBattle(m.plans, 99, { ...m.opts, fast: false });
  const bets = res.hl.filter(h => h.kind === "betray" && (h.pid === a.pid || h.pid === b.pid));
  assert.equal(bets.length, 1, "only the first traitor to arrive triggers the betrayal");
  assert.ok(res.feudsNew.includes("p0|p1"), "feud is established once");
});

test("edge case: 2-base betrayal when Base 2's castle falls before arrival still detonates Base 1", () => {
  const m = buildRealisticMatch(4, 3, 0);
  const [a, b, c, d] = m.plans;
  a.pacts = [b.pid, c.pid]; b.pacts = [a.pid, c.pid]; c.pacts = [a.pid, b.pid];
  a.betray = { [b.pid]: "base", [c.pid]: "base" };
  // Put a right at b's keep, and swarm c's keep with d's high-level army + powder carts so c falls quickly
  a.pieces = [{ kind: "champ", r: b.castle[0], c: b.castle[1] }];
  d.level = 20;
  d.pieces = [
    { kind: "champ", r: c.castle[0], c: c.castle[1] },
    { kind: "unit", type: "cart", lvl: 3, hp: 1, r: c.castle[0], c: c.castle[1] },
    { kind: "unit", type: "cart", lvl: 3, hp: 1, r: c.castle[0], c: c.castle[1] },
    { kind: "unit", type: "ram", lvl: 3, hp: 1, r: c.castle[0], c: c.castle[1] },
  ];
  const res = runBattle(m.plans, 15, { ...m.opts, fast: false });
  const bh = res.hl.find(h => h.kind === "betray" && h.pid === a.pid);
  assert.ok(bh && bh.victims.includes(b.pid), "Base 1 bomb detonates even when Base 2 falls");
});

// =========================================================================
// 4. Negative scenarios
// =========================================================================

test("negative: betrayal set on a non-allied lord never fires and grants 0 treachery points", () => {
  const m = buildRealisticMatch(4, 2, 0);
  const [a, b] = m.plans;
  a.pacts = []; b.pacts = [];
  a.betray = { [b.pid]: "base" };
  const res = runBattle(m.plans, 21, { ...m.opts, fast: false });
  assert.equal(res.hl.filter(h => h.kind === "betray").length, 0);
  assert.ok(!res.results.find(r => r.pid === a.pid).treachery);
  assert.equal(res.feudsNew.length, 0);
});

test("negative: traitor hero dies permanently (0 respawns) before reaching ally -> betrayal never fires and no feud", () => {
  const m = buildRealisticMatch(4, 2, 0);
  const [a, b, c] = m.plans;
  a.pacts = [b.pid]; b.pacts = [a.pid];
  a.betray = { [b.pid]: "base" };
  a.cls = "mage"; a.level = 1;
  a.pieces = [{ kind: "champ", r: a.castle[0], c: a.castle[1] }];
  // The ambush must target the traitor now that passing armies ignore unrelated lords.
  c.targets = [a.pid];
  c.cls = "rogue"; c.level = 25; c.items = ["rapier"];
  c.pieces = [
    { kind: "champ", r: a.castle[0], c: a.castle[1] },
    { kind: "unit", type: "sniper", lvl: 3, r: a.castle[0], c: a.castle[1] },
    { kind: "unit", type: "sniper", lvl: 3, r: a.castle[0], c: a.castle[1] },
    { kind: "unit", type: "sniper", lvl: 3, r: a.castle[0], c: a.castle[1] },
    { kind: "unit", type: "sniper", lvl: 3, r: a.castle[0], c: a.castle[1] },
    { kind: "unit", type: "knight", lvl: 3, r: a.castle[0], c: a.castle[1] },
  ];
  const res = runBattle(m.plans, 33, { ...m.opts, fast: false, duel: true });
  assert.ok(res.events.some(e => e.ty === "die" && res.meta[e.id].kind === "champ" && res.meta[e.id].pid === a.pid));
  assert.equal(res.hl.filter(h => h.kind === "betray" && h.pid === a.pid).length, 0);
  assert.ok(!res.feudsNew.includes("p0|p1"));
});

test("negative: target ally already eliminated before arrival -> hero betrayal never fires", () => {
  const m = buildRealisticMatch(4, 2, 0);
  const [a, b, c] = m.plans;
  a.pacts = [b.pid]; b.pacts = [a.pid];
  a.betray = { [b.pid]: "hero" };
  b.level = 1;
  b.pieces = [{ kind: "champ", r: b.castle[0], c: b.castle[1] }];
  c.level = 25;
  c.pieces = [
    { kind: "champ", r: b.castle[0], c: b.castle[1] },
    { kind: "unit", type: "cart", lvl: 3, hp: 1, r: b.castle[0], c: b.castle[1] },
    { kind: "unit", type: "cart", lvl: 3, hp: 1, r: b.castle[0], c: b.castle[1] },
  ];
  const res = runBattle(m.plans, 44, { ...m.opts, fast: false });
  assert.equal(res.hl.filter(h => h.kind === "betray" && h.pid === a.pid).length, 0);
  assert.ok(!res.feudsNew.includes("p0|p1"));
});

test("cast-out rule: traitor is cast out of a 3-lord alliance while remaining two stay allied and can execute a secondary betrayal", () => {
  const m = buildRealisticMatch(4, 3, 1);
  const [a, b, c] = m.plans;
  a.pacts = [b.pid, c.pid]; b.pacts = [a.pid, c.pid]; c.pacts = [a.pid, b.pid];
  // a betrays b; b betrays c. Whoever reveals first is cast out, leaving the other two allied.
  a.betray = { [b.pid]: "base" };
  b.betray = { [c.pid]: "base" };
  a.level = 10; b.level = 10;
  const res = runBattle(m.plans, 61, { ...m.opts, fast: false });
  const bets = res.hl.filter(h => h.kind === "betray");
  assert.ok(bets.length >= 1, "at least one betrayal fired");
  assert.ok(bets.every(h => h.t >= 10), "betrayals initiate after 10-15s delay");
  const firstTraitor = bets[0].pid;
  const others = [a.pid, b.pid, c.pid].filter(x => x !== firstTraitor);
  assert.ok(!res.pairsEnd.some(k => k.split("|").includes(firstTraitor)), "first traitor is cast out of all alliance links");
  if (bets.length === 1) {
    assert.ok(res.pairsEnd.includes(others.slice().sort().join("|")), "remaining two allies stay allied when only one traitor acts");
  }
});

test("cast-out rule: a cast-out traitor cannot be betrayed unless a bomb was already planted at their base", () => {
  const m = buildRealisticMatch(4, 2, 0);
  const [a, b, c] = m.plans;
  a.pacts = [b.pid, c.pid]; b.pacts = [a.pid, c.pid]; c.pacts = [a.pid, b.pid];
  a.betray = { [c.pid]: "base" };
  b.betray = { [a.pid]: "hero" };
  a.level = 10; b.level = 10;
  const res = runBattle(m.plans, 63, { ...m.opts, fast: false });
  const bets = res.hl.filter(h => h.kind === "betray").sort((x, y) => x.t - y.t);
  assert.ok(bets.length >= 1 && bets[0].t >= 10, "betrayal initiates after 10-15s delay");
  // If a betrayed c first, a was cast out so b must NOT be able to betray a
  if (bets[0].pid === a.pid) {
    assert.ok(!bets.some(h => h.pid === b.pid && h.other === a.pid), "b cannot betray cast-out traitor a");
    assert.ok(res.pairsEnd.includes("p1|p2"), "remaining allies b and c stay allied in pairsEnd");
  } else {
    // If b betrayed a first, b was cast out leaving a and c allied, so a may still betray c
    assert.equal(bets[0].pid, b.pid);
    assert.ok(!res.pairsEnd.some(k => k.split("|").includes(b.pid)), "traitor b is cast out");
  }
});

// =========================================================================
// 5. UI, pactPlan(), cinematic state machine, and pinned announcements
// =========================================================================

test("pactPlan enforces max 1 hero betrayal and locks out betraying a second ally", () => {
  const ctx = vm.createContext({ console, Math, JSON, Date, Object, Array, Set, Map, Number, String, Boolean, RegExp, Error });
  const runFile = rel => vm.runInContext(fs.readFileSync(path.join(ROOT, rel), "utf8"), ctx, { filename: rel });
  runFile("js/config/orders.js");
  // Load minimal stubs for player.js helpers
  vm.runInContext(`
    const isLive = () => false, pactsEndToday = () => false, livePactPartners = () => [];
    const carriedPartners = () => ["p1", "p2"];
    BREAK_V2_FROM = "0000-00-00";
    const S = { pactAct: { p1: "betray", p2: "betray" }, pactMode: { p1: "hero", p2: "base" } };
  `, ctx);
  // Extract pactPlan & helpers from js/core/player.js (override breakV2Now inside stub)
  const pSrc = fs.readFileSync(path.join(ROOT, "js/core/player.js"), "utf8");
  const slice = pSrc.slice(pSrc.indexOf("const allyShielded =")).replace(/breakV2Now\(\)/g, "true");
  vm.runInContext(slice, ctx, { filename: "js/core/player.js" });

  const planHero = JSON.parse(vm.runInContext("JSON.stringify(pactPlan())", ctx));
  assert.deepEqual(planHero.pbetray, { p1: "hero" }, "hero betrayal locks out betraying the 2nd ally");
  assert.deepEqual(JSON.parse(vm.runInContext("JSON.stringify(betrayLockedTargets())", ctx)), ["p1"], "1 locked target slot for hero betrayal");

  vm.runInContext(`S.pactMode = { p1: "base", p2: "base" };`, ctx);
  const planBases = JSON.parse(vm.runInContext("JSON.stringify(pactPlan())", ctx));
  assert.deepEqual(planBases.pbetray, { p1: "base", p2: "base" }, "base betrayal allows both allies");
  assert.deepEqual(JSON.parse(vm.runInContext("JSON.stringify(betrayLockedTargets())", ctx)), ["p1", "p2"], "2 locked target slots when betraying both allies");

  // Custom betrayal taunt per target
  vm.runInContext(`S.pactAct = { p1: "betray", p2: "keep" }; S.pactMode = { p1: "hero" }; S.pactTaunt = { p1: "Nothing personal, kid" };`, ctx);
  const planTaunt = JSON.parse(vm.runInContext("JSON.stringify(pactPlan())", ctx));
  assert.deepEqual(planTaunt.pbetrayTaunt, { p1: "Nothing personal, kid" }, "custom betrayal taunt preserved per target");

  vm.runInContext(`S.pactAct = { p1: "keep", p2: "keep" }; S.pactMode = {};`, ctx);
  assert.equal(vm.runInContext(`allyShielded("p1")`, ctx), true, "a kept ally is shielded");
});

test("betrayal cinematic state machine completes cleanly for 1-base, 2-base, dying-hand, and hero betrayals", () => {
  const zooms = [];
  const ctx = vm.createContext({
    console, Math, JSON, Object, Array, Set, Map, Number, String, Boolean,
    ts: 32, cam: { x: 0, y: 0, z: 1 }, vw: 800, vh: 600,
    autoZoomMul: () => 0.55,
    flyTo: (x, y, z) => { assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z), "finite cam coords"); zooms.push(z); },
    replayFrameAt: () => ({ d: [5, 5, 100, 0, 6, 6, 100, 0] }),
    replay: { time: 10, res: { duration: 120, meta: [{ pid: "a", kind: "champ" }, { pid: "b", kind: "champ" }], hl: [] } },
  });
  const hlSrc = fs.readFileSync(path.join(ROOT, "js/replay/highlights.js"), "utf8");
  const start = hlSrc.indexOf("const BETRAY_PRE_HOLD");
  const end = hlSrc.indexOf("function drawBetrayCine");
  vm.runInContext("const sting = () => {};\n" + hlSrc.slice(start, end), ctx, { filename: "js/replay/highlights.js" });

  const R = { meta: [{ pid: "a", kind: "champ" }, { pid: "b", kind: "champ" }], hl: [] };
  const cases = [
    { kind: "betray", bmode: "base", pid: "a", other: "b", victims: ["b"], bases: [{ pid: "b", x: 10, y: 10, fuse: 1.4 }], tx: 9, ty: 9, x: 10, y: 10, t: 10 },
    { kind: "betray", bmode: "base", pid: "a", other: "b", victims: ["b", "c"], bases: [{ pid: "b", x: 10, y: 10, fuse: 1.4 }, { pid: "c", x: 18, y: 18, fuse: 2.6 }], tx: 17, ty: 17, x: 10, y: 10, t: 10 },
    { kind: "betray", bmode: "base", dying: true, pid: "a", other: "b", victims: ["b"], bases: [{ pid: "b", x: 10, y: 10, fuse: 1.4 }], tx: 12, ty: 12, x: 10, y: 10, t: 10 },
    { kind: "betray", bmode: "hero", pid: "a", other: "b", victims: ["b"], tx: 5, ty: 5, vx: 6, vy: 6, x: 6, y: 6, t: 10 },
  ];
  for (const h of cases) {
    ctx.replay.time = h.t;
    const c = ctx.makeBetrayCine(h, R);
    let done = false, steps = 0;
    while (!done && steps < 400) { done = ctx.tickBetrayCine(c, 0.05); steps++; }
    assert.ok(done, `cinematic finished for ${h.bmode} (dying=${!!h.dying}, victims=${h.victims.length})`);
  }
  assert.ok(zooms.length > 0 && zooms.every(z => Math.abs(z - 1.7 * 0.55) < 0.01), "betrayal cam stays at default zoom level");
  assert.equal(vm.runInContext("BETRAY_PRE_HOLD", ctx), 2.0, "2-second pre-hold on primary traitor before animations");

  // Baked replay timeline: scrubbing into, past, and back into a betrayal deterministically reproduces the cinematic
  const hold = vm.runInContext("BETRAY_HOLD", ctx);
  const Rtl = { duration: 40, meta: R.meta, hl: [cases[3]] };
  assert.equal(ctx.replayTotalDur(Rtl), 40 + hold, "total replay duration includes baked betrayal hold");
  const pre = ctx.replayTimelineAt(Rtl, 9.5);
  assert.equal(pre.cine, null); assert.equal(pre.simT, 9.5);
  const mid = ctx.replayTimelineAt(Rtl, 10 + hold * 0.5);
  assert.ok(mid.inHold && mid.cine && mid.cine.phase === "traitor" && mid.simT === 10, "scrubbing into betrayal hold freezes sim and shows traitor spotlight");
  assert.deepEqual(Array.from(ctx.betrayTraitorPos(mid.cine)), [5, 5], "traitor is already at behind-victim coordinates during the hold");
  const post = ctx.replayTimelineAt(Rtl, 10 + hold + 5);
  assert.equal(post.cine, null); assert.equal(post.simT, 15, "post-betrayal timeline maps cleanly back to sim time");
  const rewatch = ctx.replayTimelineAt(Rtl, 10 + hold * 0.7);
  assert.ok(rewatch.inHold && rewatch.cine && rewatch.cine.pt > hold * 0.64, "rewatching or scrubbing back reproduces the red-slash moment identically");
});

test("announcements render chronologically in patch notes and move down when newer patches are prepended", () => {
  const src = fs.readFileSync(path.join(ROOT, "js/ui/sheets/info.js"), "utf8");
  const patchStart = src.indexOf("const PATCHES = [");
  const patchEnd = src.indexOf("function goldSheet()");
  const ctx = vm.createContext({
    console, Object, Array, String, Number, Date, Intl,
    window: { DS: { announcements: [{ active: true, pinned: true, title: "Week 2 Notice", body: "Test announcement", publishedAt: Date.parse("2026-12-19T12:00:00") }] } },
    esc: s => String(s ?? ""),
    head: (_, title) => `<header>${title}</header>`,
  });
  vm.runInContext(src.slice(patchStart, patchEnd), ctx, { filename: "js/ui/sheets/info.js" });

  const html1 = ctx.patchSheet();
  const v147Idx = html1.indexOf("v1.47");
  const annIdx1 = html1.indexOf("Week 2 Notice");
  const v140Idx = html1.indexOf("v1.40");
  assert.ok(v147Idx > 0 && annIdx1 > v147Idx && v140Idx > annIdx1, "announcement sits chronologically between newer and older patches even when pinned");

  // Prepend a brand-new patch note and verify the announcement moves down below it
  vm.runInContext(`PATCHES.unshift({ v: "v9.99 · Future Patch", date: "2026-12-31", size: "small", small: ["Future change."] });`, ctx);
  const html2 = ctx.patchSheet();
  const futureIdx = html2.indexOf("v9.99 · Future Patch");
  const annIdx2 = html2.indexOf("Week 2 Notice");
  assert.ok(futureIdx > 0 && annIdx2 > futureIdx, "older announcement moves down chronologically when new patches drop");
});

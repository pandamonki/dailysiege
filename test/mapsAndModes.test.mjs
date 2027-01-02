import test from "node:test";
import assert from "node:assert/strict";
import { loadSim, WORLD_FILES } from "../tools/load-sim.mjs";

const ALL_MAPS = ["classic", "timberwall", "organic3", "ladder", "twosides", "figure8"];

test("all 6 maps produce valid, non-overlapping castle layouts and usable deploy zones for 2..12 lords", () => {
  const sim = loadSim({ strict: true });
  const seatLayout = sim.get("seatLayout");
  const zoneFor = sim.get("zoneFor");
  for (const mapId of ALL_MAPS) {
    for (let n = 2; n <= 12; n++) {
      const L = seatLayout(n, true, mapId);
      assert.equal(L.castles.length, n, `${mapId} n=${n}: castle count`);
      const seen = new Set();
      for (const [r, c] of L.castles) {
        assert.ok(r >= 1 && r < L.N - 1 && c >= 1 && c < L.N - 1, `${mapId} n=${n}: castle [${r},${c}] in bounds (N=${L.N})`);
        const k = `${r},${c}`;
        assert.ok(!seen.has(k), `${mapId} n=${n}: duplicate castle at ${k}`);
        seen.add(k);
        const z = zoneFor([r, c], L.N, L.castles, true, mapId);
        assert.ok(z.size >= 4, `${mapId} n=${n}: castle [${r},${c}] has enough deploy tiles (got ${z.size})`);
      }
    }
  }
});

test("every map runs deterministically with identical fast vs full battleHash", () => {
  const sim = loadSim({ strict: true });
  const seatLayout = sim.get("seatLayout");
  const zoneFor = sim.get("zoneFor");
  const lordBotPlan = sim.get("lordBotPlan");
  const SEAT_COLORS = sim.get("SEAT_COLORS");
  const runBattle = sim.get("runBattle");
  const battleHash = sim.get("battleHash");

  for (const mapId of ALL_MAPS) {
    const n = 8;
    const L = seatLayout(n, true, mapId);
    const ids = Array.from({ length: n }, (_, i) => `p${i + 1}`);
    const classes = ["warrior", "rogue", "mage", "shaman", "archer", "paladin", "necromancer", "warrior"];
    const makePlans = () => ids.map((uid, i) => {
      const z = zoneFor(L.castles[i], L.N, L.castles, true, mapId);
      const pl = lordBotPlan({
        uid, cls: classes[i], i, ids, L, zone: z, dayNo: 2, lvl: 4,
        v2: true, v3: true, fair: true, pick: true, ranks: {}, sup: true, defV2: true, zv: true, mapId,
      });
      return {
        ...pl, pid: uid, name: uid, color: SEAT_COLORS[i], castle: L.castles[i], level: 4,
        itemV5: true, trapV2: true, sdV2: true, wallV2: true, engV2: true, ordV2: true, skV2: true,
        shellV2: true, itemV6: true, auraV2: true, allyV2: true, placeV2: true, waveV2: true,
        waveV3: true, waveV4: true, balV5: true, finV2: true, lvlV2: true, zoneV1: true, timeV1: true, tuneV1: true,
      };
    });
    const opts = { N: L.N, mapId, treesV1: true, suddenV1: true, balV2: true, balV3: true, fairV1: true, pickV1: true, balV4: true, heroV3: true, dayNo: 2 };
    const full = runBattle(makePlans(), 4242, { ...opts, fast: false });
    const fast = runBattle(makePlans(), 4242, { ...opts, fast: true });
    assert.equal(battleHash(full), battleHash(fast), `${mapId}: fast vs full hash parity`);
    assert.equal(full.results.length, n, `${mapId}: all lords scored`);
  }
});

test("Ranked Climb mode reorders seats by rank on day 2+ and has dedicated map pool", () => {
  const sim = loadSim({ extraFiles: WORLD_FILES });
  const mapsForMode = sim.get("mapsForMode");
  const rankOrderedRoster = sim.get("rankOrderedRoster");
  const pool = mapsForMode("ranked_climb");
  assert.ok(pool.includes("ladder") && pool.includes("figure8") && pool.includes("classic"));
  assert.ok(!mapsForMode("classic").includes("ladder"));
  assert.ok(!mapsForMode("classic").includes("figure8"));

  const roster = [{ uid: "a" }, { uid: "b" }, { uid: "c" }, { uid: "d" }];
  const pts = { a: 5, b: 14, c: 2, d: 9 };
  const day1 = rankOrderedRoster(roster, 1, pts, null, "2026-12-01", "ranked_climb");
  assert.deepEqual(Array.from(day1, x => x.uid), ["a", "b", "c", "d"], "Day 1 keeps base order");
  const day2 = rankOrderedRoster(roster, 2, pts, null, "2026-12-01", "ranked_climb");
  assert.deepEqual(Array.from(day2, x => x.uid), ["b", "d", "a", "c"], "Day 2 orders strictly by rank");
});

test("escalating Climb bonus awards +2, +4, +6 only when climbBonus is enabled", () => {
  const sim = loadSim({ strict: true });
  const seatLayout = sim.get("seatLayout");
  const armySpots = sim.get("armySpots");
  const SEAT_COLORS = sim.get("SEAT_COLORS");
  const PRIORITIES = sim.get("PRIORITIES");
  const emptyTree = sim.get("emptyTree");
  const runBattle = sim.get("runBattle");

  const L = seatLayout(4, true, "ladder");
  const ids = ["p1", "p2", "p3", "p4"];
  const makePlans = () => ids.map((uid, i) => {
    const sp = armySpots(L.castles[i], L.N, "ladder");
    const strong = uid === "p4";
    return {
      pid: uid, name: uid, color: SEAT_COLORS[i], cls: "warrior", castle: L.castles[i],
      level: strong ? 15 : 1, castleTier: 1,
      ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, tree: emptyTree(),
      items: strong ? ["daedalus", "rapier"] : [],
      gear: { weapon: strong ? 3 : 0, armour: 0, charm: 0 }, defences: {}, unitUp: {},
      pieces: strong
        ? [{ kind: "champ", r: sp.champ[0], c: sp.champ[1] }, { kind: "unit", type: "ram", lvl: 1, hp: 1, r: sp.units[0][0], c: sp.units[0][1] }, { kind: "unit", type: "knight", lvl: 1, hp: 1, r: sp.units[1][0], c: sp.units[1][1] }]
        : [{ kind: "champ", r: sp.champ[0], c: sp.champ[1] }],
      targets: strong ? ["p3", "p2", "p1"] : ["p4"],
      tmode: "list", heading: "near", stance: "aggressive", prio: PRIORITIES.slice(), rules: [],
      pacts: [], offers: {}, replies: {}, terms: {}, bids: {}, bets: {},
      itemV5: true, trapV2: true, sdV2: true, wallV2: true, engV2: true, ordV2: true, skV2: true,
      shellV2: true, itemV6: true, auraV2: true, allyV2: true, placeV2: true, waveV2: true,
      waveV3: true, waveV4: true, balV5: true, finV2: true, lvlV2: true, zoneV1: true, timeV1: true, tuneV1: true,
    };
  });
  const ranks = { p1: 1, p2: 2, p3: 3, p4: 4 };
  const baseOpts = { N: L.N, mapId: "ladder", treesV1: true, suddenV1: true, balV2: true, balV3: true, fairV1: true, pickV1: true, balV4: true, heroV3: true, dayNo: 2, ranks, fast: true };
  const withClimb = runBattle(makePlans(), 777, { ...baseOpts, climbBonus: true });
  const noClimb = runBattle(makePlans(), 777, { ...baseOpts, climbBonus: false });
  const rWith = withClimb.results.find(r => r.pid === "p4");
  const rNo = noClimb.results.find(r => r.pid === "p4");
  assert.ok(rWith.castles >= 2, `p4 should raze multiple higher-ranked castles (got ${rWith.castles})`);
  const expectedClimb = rWith.castles * (rWith.castles + 1); // 2 + 4 + ... + 2k = k*(k+1)
  assert.equal(rWith.pts.climb, expectedClimb, `escalating climb bonus should be ${expectedClimb}`);
  assert.equal(rNo.pts.climb || 0, 0, "climb bonus must be 0 when disabled");
});

test("fixed team modes (teams2, teams3, twosides, richpoor) lock teams and apply Rich vs Poor economy", () => {
  const sim = loadSim({ extraFiles: WORLD_FILES });
  const modeTeams = sim.get("modeTeams");
  const modeEconomyFor = sim.get("modeEconomyFor");
  const resolveAlliances = sim.get("resolveAlliances");
  const uids = ["u1", "u2", "u3", "u4", "u5", "u6", "u7", "u8"];

  const t2 = modeTeams(uids, "teams2");
  assert.equal(t2.length, 4);
  assert.deepEqual(Array.from(t2, t => t.pids.length), [2, 2, 2, 2]);

  const t3 = modeTeams(uids, "teams3");
  assert.equal(t3.length, 3);
  assert.equal(t3.reduce((s, t) => s + t.pids.length, 0), 8);

  const ts = modeTeams(uids, "twosides");
  assert.equal(ts.length, 2);
  assert.deepEqual(Array.from(ts, t => t.pids.length), [4, 4]);

  const rp = modeTeams(uids, "richpoor");
  assert.equal(rp.length, 2);
  assert.equal(rp[0].role, "rich");
  assert.equal(rp[1].role, "poor");
  assert.equal(rp[0].pids.length, 2);
  assert.equal(rp[1].pids.length, 6);

  const richEcon = modeEconomyFor("u1", uids, "richpoor");
  const poorEcon = modeEconomyFor("u8", uids, "richpoor");
  assert.equal(richEcon.startMul, 2.0);
  assert.equal(poorEcon.startMul, 0.65);

  const plans = uids.map(pid => ({ pid, name: pid, offers: {}, replies: {}, terms: {}, pbetray: {} }));
  const { pairs } = resolveAlliances(plans, { fixedTeams: ts, blocMax: 3, v2: true });
  assert.equal(pairs.length, 12, "two teams of 4 produce 6 + 6 = 12 allied pairs");

  // Lobby player team choices are respected up to each team's cap and remaining lords auto-fill
  const chosen = modeTeams(uids, "twosides", { u1: "east", u2: "east", u8: "west" });
  assert.ok(chosen[0].pids.includes("u8"), "u8 chose West team");
  assert.ok(chosen[1].pids.includes("u1") && chosen[1].pids.includes("u2"), "u1 and u2 chose East team");
  assert.equal(chosen[0].pids.length, 4);
  assert.equal(chosen[1].pids.length, 4);
});

test("Figure-8 enforces strict cliff-ledge and stair-side boundaries and keeps stairs out of deploy zones", () => {
  const sim = loadSim({ strict: true });
  const seatLayout = sim.get("seatLayout");
  const treeGeom = sim.get("treeGeom");
  const mapTreeHit = sim.get("mapTreeHit");
  const zoneFor = sim.get("zoneFor");
  const L = seatLayout(8, true, "figure8");
  const TG = treeGeom(8, L.N, L.castles, "figure8");
  const f = TG.fig8;
  // Stairs centre is walkable; left & right sides off the stairs are strictly blocked
  assert.equal(mapTreeHit(TG, f.cx, (f.stairY0 + f.stairY1) / 2), null, "stairs centre must be walkable");
  assert.ok(mapTreeHit(TG, f.cx - f.waistHalfW - 1.0, (f.stairY0 + f.stairY1) / 2), "left of stairs must be blocked");
  assert.ok(mapTreeHit(TG, f.cx + f.waistHalfW + 1.0, (f.stairY0 + f.stairY1) / 2), "right of stairs must be blocked");
  // Sky corners above upper plateau are strictly blocked
  assert.ok(mapTreeHit(TG, 2, 2), "upper-left sky/cliff drop must be blocked");
  assert.ok(mapTreeHit(TG, L.N - 2, 2), "upper-right sky/cliff drop must be blocked");
  // Every deploy tile for every Figure-8 castle must be strictly inside walkable plateau/valley and never on the stairs
  for (const c of L.castles) {
    const z = zoneFor(c, L.N, L.castles, true, "figure8");
    for (const k of z) {
      const [r, q] = k.split(",").map(Number);
      assert.equal(mapTreeHit(TG, q + 0.5, r + 0.5), null, `deploy tile ${k} must be inside walkable plateau/valley`);
      assert.ok(r < f.stairY0 - 0.5 || r > f.stairY1 - 0.5, `deploy tile ${k} must not lie on the stairs`);
    }
  }
  // Across all 2..12 players: enforce >= 6-tile minimum spacing, mirror symmetry, and equal deploy zone sizes
  const hyp = sim.get("hyp");
  for (let n = 2; n <= 12; n++) {
    const Ln = seatLayout(n, true, "figure8");
    const TGn = treeGeom(n, Ln.N, Ln.castles, "figure8");
    const ctrCol = (Ln.N - 1) / 2;
    for (let i = 0; i < n; i++) {
      const [ri, ci] = Ln.castles[i];
      assert.equal(mapTreeHit(TGn, ci + 0.5, ri + 0.5), null, `figure8 n=${n}: castle ${i} must be inside plateau/valley`);
      // Mirror partner must exist at [ri, 2*ctrCol - ci]
      const mirrorCol = Math.round(2 * ctrCol - ci);
      assert.ok(Ln.castles.some(([r, c]) => r === ri && c === mirrorCol), `figure8 n=${n}: castle [${ri},${ci}] must have mirror partner at [${ri},${mirrorCol}]`);
      for (let j = i + 1; j < n; j++) {
        const d = hyp(ri - Ln.castles[j][0], ci - Ln.castles[j][1]);
        assert.ok(d >= 6, `figure8 n=${n}: castles ${i} and ${j} too close (${d.toFixed(2)} < 6)`);
      }
    }
    const sizes = new Set(Ln.castles.map(cs => zoneFor(cs, Ln.N, Ln.castles, true, "figure8").size));
    assert.equal(sizes.size, 1, `figure8 n=${n}: all players must have equal deploy zone sizes (got ${[...sizes].join(",")})`);
  }
});

test("Three Trails honeycomb has dense forest cover and 3 pathways per base for 4..12 lords", () => {
  const sim = loadSim({ strict: true });
  const seatLayout = sim.get("seatLayout");
  const treeGeom = sim.get("treeGeom");
  const mapTreeHit = sim.get("mapTreeHit");
  for (const n of [4, 6, 8, 10, 12]) {
    const L = seatLayout(n, true, "organic3");
    const TG = treeGeom(n, L.N, L.castles, "organic3");
    assert.ok(TG.forestCarve && TG.forestCarve.corridors.length >= n, `organic3 n=${n}: has honeycomb corridors`);
    let blocked = 0;
    for (let r = 0; r < L.N; r++) for (let c = 0; c < L.N; c++) {
      if (mapTreeHit(TG, c + 0.5, r + 0.5)) blocked++;
    }
    const forestRatio = blocked / (L.N * L.N);
    assert.ok(forestRatio >= 0.30, `organic3 n=${n}: dense forest ratio should be >= 30% (got ${(forestRatio * 100).toFixed(1)}%)`);
  }
});

test("negative & regression cases: invalid IDs fallback safely, incompatible maps coerced, no-hill maps award no hill points, and fixed teams hold on Day 7", () => {
  const sim = loadSim({ strict: true });
  const normMapId = sim.get("normMapId");
  const normModeId = sim.get("normModeId");
  const validMapForMode = sim.get("validMapForMode");
  const seatLayout = sim.get("seatLayout");
  const treeGeom = sim.get("treeGeom");
  const armySpots = sim.get("armySpots");
  const SEAT_COLORS = sim.get("SEAT_COLORS");
  const PRIORITIES = sim.get("PRIORITIES");
  const emptyTree = sim.get("emptyTree");
  const resolveAlliances = sim.get("resolveAlliances");
  const runBattle = sim.get("runBattle");

  // 1. Invalid / null / unknown IDs fallback safely to classic
  assert.equal(normMapId("nonexistent"), "classic");
  assert.equal(normMapId(null), "classic");
  assert.equal(normModeId("bogus"), "classic");
  assert.equal(normModeId(undefined), "classic");

  // 2. Incompatible map for mode is coerced to that mode's default map (Two Sides is a locked pair)
  assert.equal(validMapForMode("ladder", "classic"), "classic");
  assert.equal(validMapForMode("figure8", "classic"), "classic");
  assert.equal(validMapForMode("figure8", "twosides"), "twosides");
  assert.equal(validMapForMode("classic", "twosides"), "twosides");
  assert.equal(validMapForMode("twosides", "classic"), "classic");
  assert.equal(validMapForMode("twosides", "richpoor"), "classic");
  assert.equal(validMapForMode("twosides", "ranked_climb"), "ladder");

  // 3. No-hill maps (organic3, ladder) have 0 hills; Figure-8 has 2 independent hills
  for (const noHillMap of ["organic3", "ladder"]) {
    const L = seatLayout(6, true, noHillMap);
    const TG = treeGeom(6, L.N, L.castles, noHillMap);
    assert.equal(TG.hills.length, 0, `${noHillMap} must have 0 hills`);
  }
  const L8 = seatLayout(8, true, "figure8");
  const TG8 = treeGeom(8, L8.N, L8.castles, "figure8");
  assert.equal(TG8.hills.length, 2, "figure8 must have 2 claimable hills");

  // 4. Negative Climb bonus test: Rank 1 razing lower-ranked castles gets 0 climb bonus even when climbBonus is true
  const L4 = seatLayout(4, true, "ladder");
  const ids = ["p1", "p2", "p3", "p4"];
  const makeRank1Strong = () => ids.map((uid, i) => {
    const sp = armySpots(L4.castles[i], L4.N, "ladder");
    const strong = uid === "p1";
    return {
      pid: uid, name: uid, color: SEAT_COLORS[i], cls: "warrior", castle: L4.castles[i],
      level: strong ? 15 : 1, castleTier: 1,
      ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, tree: emptyTree(),
      items: strong ? ["daedalus", "rapier"] : [],
      gear: { weapon: strong ? 3 : 0, armour: 0, charm: 0 }, defences: {}, unitUp: {},
      pieces: strong
        ? [{ kind: "champ", r: sp.champ[0], c: sp.champ[1] }, { kind: "unit", type: "ram", lvl: 1, hp: 1, r: sp.units[0][0], c: sp.units[0][1] }]
        : [{ kind: "champ", r: sp.champ[0], c: sp.champ[1] }],
      targets: strong ? ["p2", "p3", "p4"] : ["p1"],
      tmode: "list", heading: "near", stance: "aggressive", prio: PRIORITIES.slice(), rules: [],
      pacts: [], offers: {}, replies: {}, terms: {}, bids: {}, bets: {},
      itemV5: true, trapV2: true, sdV2: true, wallV2: true, engV2: true, ordV2: true, skV2: true,
      shellV2: true, itemV6: true, auraV2: true, allyV2: true, placeV2: true, waveV2: true,
      waveV3: true, waveV4: true, balV5: true, finV2: true, lvlV2: true, zoneV1: true, timeV1: true, tuneV1: true,
    };
  });
  const resR1 = runBattle(makeRank1Strong(), 888, {
    N: L4.N, mapId: "ladder", treesV1: true, suddenV1: true, balV2: true, balV3: true,
    fairV1: true, pickV1: true, balV4: true, heroV3: true, dayNo: 2,
    ranks: { p1: 1, p2: 2, p3: 3, p4: 4 }, climbBonus: true, fast: true,
  });
  const r1 = resR1.results.find(r => r.pid === "p1");
  assert.ok(r1.castles >= 1, "Rank 1 should raze lower-ranked castles");
  assert.equal(r1.pts.climb || 0, 0, "Rank 1 razing lower-ranked castles must earn 0 climb bonus");
  assert.equal(resR1.results.some(r => r.hill), false, "Ladder (no-hill map) must never award hill points");

  // 5. Fixed teams ignore betrayal attempts and do not break on Day 7
  const teamPlans = ids.map((uid, i) => {
    const sp = armySpots(L4.castles[i], L4.N, "classic");
    return {
      pid: uid, name: uid, color: SEAT_COLORS[i], cls: "warrior", castle: L4.castles[i],
      level: 5, castleTier: 1, ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, tree: emptyTree(),
      items: [], gear: {}, defences: {}, unitUp: {},
      pieces: [{ kind: "champ", r: sp.champ[0], c: sp.champ[1] }],
      targets: i < 2 ? ["p3", "p4"] : ["p1", "p2"],
      tmode: "list", heading: "near", stance: "aggressive", prio: PRIORITIES.slice(), rules: [],
      pacts: [], offers: {}, replies: {}, terms: {}, bids: {}, bets: {},
      pbetray: i === 0 ? { p2: "base" } : {},
      itemV5: true, trapV2: true, sdV2: true, wallV2: true, engV2: true, ordV2: true, skV2: true,
      shellV2: true, itemV6: true, auraV2: true, allyV2: true, placeV2: true, waveV2: true,
      waveV3: true, waveV4: true, balV5: true, finV2: true, lvlV2: true, zoneV1: true, timeV1: true, tuneV1: true,
    };
  });
  resolveAlliances(teamPlans, { fixedTeams: [{ id: "a", pids: ["p1", "p2"] }, { id: "b", pids: ["p3", "p4"] }], v2: true });
  assert.deepEqual(Array.from(teamPlans[0].pacts), ["p2"], "fixed team ally linked");
  assert.equal(Object.keys(teamPlans[0].betray || {}).length, 0, "betrayals ignored in fixed teams");
  const day7Fixed = runBattle(teamPlans, 999, {
    N: L4.N, mapId: "classic", fixedTeams: true, finalDay: true, treesV1: true, suddenV1: true,
    balV2: true, balV3: true, fairV1: true, pickV1: true, balV4: true, heroV3: true, dayNo: 7, fast: true,
  });
  assert.equal(day7Fixed.lastAlly || null, null, "fixed teams must NOT break on Day 7");
  assert.equal(day7Fixed.fixedTeams, true, "battle result preserves fixedTeams flag");
});

test("Two Sides has evenly aligned castles, rectangular deploy zones, 3-lane dividers, and excludes castle guards from Sudden Death", () => {
  const sim = loadSim({ strict: true });
  const seatLayout = sim.get("seatLayout");
  const treeGeom = sim.get("treeGeom");
  const zoneFor = sim.get("zoneFor");
  const nodeDescScaled = sim.get("nodeDescScaled");
  const armySpots = sim.get("armySpots");
  const SEAT_COLORS = sim.get("SEAT_COLORS");
  const PRIORITIES = sim.get("PRIORITIES");
  const emptyTree = sim.get("emptyTree");
  const runBattle = sim.get("runBattle");

  // Even castle alignment for 10 & 12 lords (5-6 per side)
  for (const n of [4, 6, 8, 10, 12]) {
    const L = seatLayout(n, true, "twosides");
    const leftN = Math.ceil(n / 2);
    const westCols = new Set(L.castles.slice(0, leftN).map(c => c[1]));
    const eastCols = new Set(L.castles.slice(leftN).map(c => c[1]));
    assert.equal(westCols.size, 1, `twosides n=${n}: West castles evenly aligned on one column`);
    assert.equal(eastCols.size, 1, `twosides n=${n}: East castles evenly aligned on one column`);
    const TG = treeGeom(n, L.N, L.castles, "twosides");
    assert.ok(TG.lanes && TG.lanes.divTopY < TG.lanes.midY && TG.lanes.midY < TG.lanes.divBotY, `twosides n=${n}: defines 3 lanes`);
    assert.ok(TG.clumps.length >= 16, `twosides n=${n}: horizontal tree dividers form distinct lanes (got ${TG.clumps.length} trees)`);
  }

  // Rectangular deploy zones (every castle on twosides gets a clean rectangle)
  const L8 = seatLayout(8, true, "twosides");
  for (const [r, c] of L8.castles) {
    const z = zoneFor([r, c], L8.N, L8.castles, true, "twosides");
    const coords = [...z].map(k => k.split(",").map(Number));
    const minR = Math.min(...coords.map(p => p[0])), maxR = Math.max(...coords.map(p => p[0]));
    const minC = Math.min(...coords.map(p => p[1])), maxC = Math.max(...coords.map(p => p[1]));
    const expectedTiles = (maxR - minR + 1) * (maxC - minC + 1) - 1; // minus castle tile
    assert.equal(z.size, expectedTiles, `twosides castle [${r},${c}]: deploy zone is a crisp rectangle`);
  }

  // Ability scaling text shows slash-separated values (e.g. 10/15/18.75) without duplication
  const scaled = nodeDescScaled("mage", 0, 0, 2);
  assert.ok(scaled.includes("/"), `nodeDescScaled should include slash-separated rank scaling (got: ${scaled})`);

  // Castle guards are excluded from Sudden Death
  const L2 = seatLayout(2, true, "classic");
  const makeSlowDuel = () => ["p1", "p2"].map((uid, i) => {
    const sp = armySpots(L2.castles[i], L2.N, "classic");
    return {
      pid: uid, name: uid, color: SEAT_COLORS[i], cls: "paladin", castle: L2.castles[i],
      level: 1, castleTier: 3, ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, tree: emptyTree(),
      items: [], gear: {}, defences: {}, unitUp: {},
      pieces: [{ kind: "champ", r: sp.champ[0], c: sp.champ[1] }],
      targets: [i === 0 ? "p2" : "p1"],
      tmode: "list", heading: "near", stance: "cautious", prio: PRIORITIES.slice(), rules: [],
      pacts: [], offers: {}, replies: {}, terms: {}, bids: {}, bets: {},
      itemV5: true, trapV2: true, sdV2: true, wallV2: true, engV2: true, ordV2: true, skV2: true,
      shellV2: true, itemV6: true, auraV2: true, allyV2: true, placeV2: true, waveV2: true,
      waveV3: true, waveV4: true, balV5: true, finV2: true, lvlV2: true, zoneV1: true, timeV1: true, tuneV1: true,
    };
  });
  const sdRes = runBattle(makeSlowDuel(), 101, {
    N: L2.N, mapId: "classic", treesV1: true, suddenV1: true, balV2: true, balV3: true,
    fairV1: true, pickV1: true, balV4: true, heroV3: true, dayNo: 1, fast: false,
  });
  if (sdRes.sudden) {
    const sdFrame = sdRes.frames.find(f => f.t >= sdRes.sudden.t0 + 0.5);
    assert.ok(sdFrame, "sudden death frame exists");
    sdRes.meta.forEach((m, idx) => {
      if (m.kind === "unit" && m.type === "guard") {
        const deadFlag = sdFrame.d[idx * 4 + 3] & 1;
        assert.equal(deadFlag, 1, `castle guard ${idx} must be excluded (dead) in Sudden Death`);
      }
    });
  }
});

test("Rich vs Poor economy respects lobby teamChoices, No-Hill maps exclude Hill twists/contracts, and Figure-8 serializes dual-hill replay frames", () => {
  const sim = loadSim({ strict: true });
  const modeEconomyFor = sim.get("modeEconomyFor");
  const dayTwist = sim.get("dayTwist");
  const contractOffers = sim.get("contractOffers");
  const seatLayout = sim.get("seatLayout");
  const armySpots = sim.get("armySpots");
  const SEAT_COLORS = sim.get("SEAT_COLORS");
  const PRIORITIES = sim.get("PRIORITIES");
  const emptyTree = sim.get("emptyTree");
  const runBattle = sim.get("runBattle");

  // 1. Rich vs Poor economy respects lobby teamChoices (seat 5 choosing "rich" gets Rich econ)
  const uids = ["u1", "u2", "u3", "u4", "u5", "u6"];
  const choices = { u5: "rich", u6: "rich" };
  assert.equal(modeEconomyFor("u5", uids, "richpoor", choices).role, "rich", "u5 picking Rich receives Rich economy");
  assert.equal(modeEconomyFor("u5", uids, "richpoor", choices).startMul, 2.0);
  assert.equal(modeEconomyFor("u1", uids, "richpoor", choices).role, "poor", "u1 bumped to Rebels receives Poor economy");
  assert.equal(modeEconomyFor("u1", uids, "richpoor", choices).baseMul, 0.7);

  // 2. No-Hill maps (organic3, ladder) never roll Golden Hill twist or Battle for the Hill contract
  for (const noHillMap of ["organic3", "ladder"]) {
    for (let d = 2; d <= 7; d++) {
      for (const wk of ["2027-01-04", "2027-01-11", "2027-01-18", "practice"]) {
        assert.notEqual(dayTwist(wk, d, noHillMap), "hill", `${noHillMap} must never roll Golden Hill twist`);
      }
    }
    for (let d = 1; d <= 30; d++) {
      const offers = contractOffers({ uid: "u1", dayKey: `2027-01-${String(d).padStart(2, "0")}`, rivals: ["u2", "u3"], mapId: noHillMap });
      assert.equal(offers.some(k => k.startsWith("hill")), false, `${noHillMap} must never offer Battle for the Hill contract`);
    }
  }

  // 3. Figure-8 Dual Hills serializes independent hill progress in replay frames (fr.hs)
  const L4 = seatLayout(4, true, "figure8");
  const figPlans = ["p1", "p2", "p3", "p4"].map((uid, i) => {
    const sp = armySpots(L4.castles[i], L4.N, "figure8");
    return {
      pid: uid, name: uid, color: SEAT_COLORS[i], cls: "warrior", castle: L4.castles[i],
      level: 5, castleTier: 1, ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, tree: emptyTree(),
      items: [], gear: {}, defences: {}, unitUp: {},
      pieces: [{ kind: "champ", r: sp.champ[0], c: sp.champ[1] }],
      targets: ["@hill"],
      tmode: "list", heading: "near", stance: "aggressive", prio: PRIORITIES.slice(), rules: [],
      pacts: [], offers: {}, replies: {}, terms: {}, bids: {}, bets: {},
      itemV5: true, trapV2: true, sdV2: true, wallV2: true, engV2: true, ordV2: true, skV2: true,
      shellV2: true, itemV6: true, auraV2: true, allyV2: true, placeV2: true, waveV2: true,
      waveV3: true, waveV4: true, balV5: true, finV2: true, lvlV2: true, zoneV1: true, timeV1: true, tuneV1: true,
    };
  });
  const figRes = runBattle(figPlans, 4242, {
    N: L4.N, mapId: "figure8", treesV1: true, suddenV1: true, balV2: true, balV3: true,
    fairV1: true, pickV1: true, balV4: true, heroV3: true, dayNo: 1, fast: false,
  });
  const hsFrames = figRes.frames.filter(f => Array.isArray(f.hs) && f.hs.length === 2);
  assert.ok(hsFrames.length > 0, "Figure-8 replay frames serialize dual-hill progress in fr.hs");
  assert.ok(hsFrames.some(f => f.hs.some(h => h && h[3] > 0)), "Figure-8 fr.hs records non-zero capture progress");
});

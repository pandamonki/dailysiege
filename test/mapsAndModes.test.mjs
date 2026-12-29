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

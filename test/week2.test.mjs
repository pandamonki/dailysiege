// Week 2 ("A Battle of Good & Evil") feature invariants:
// pari-mutuel betting, 5-tile Guard zone, base buildings, Spear Thrower, Goblin Sappers, Raider HP floor, Santa boss, Paladin & Necromancer.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadSim } from "../tools/load-sim.mjs";

const sim = loadSim({ strict: true });

test("pari-mutuel betting splits the losing pot among winners with zero gold inflation", () => {
  const out = JSON.parse(sim.run(`JSON.stringify(settleBets(
    { results: [{ pid: "a", place: 1, fellAt: null }, { pid: "b", place: 2, fellAt: 80 }, { pid: "c", place: 3, fellAt: 40 }] },
    {
      a: { winner: { pid: "a", gold: 100 } },
      b: { winner: { pid: "a", gold: 50 } },
      c: { winner: { pid: "b", gold: 150 } },
    },
    { a: 1, b: 2, c: 3 },
    ["a", "b", "c"]
  ))`));
  // Losing pot = 150g; a staked 100/150 (+100g), b staked 50/150 (+50g), c lost -150g. Net sum = 0!
  assert.equal(out.delta.a, 100);
  assert.equal(out.delta.b, 50);
  assert.equal(out.delta.c, -150);
  assert.equal(out.delta.a + out.delta.b + out.delta.c, 0);
});

test("guard zone is reduced to exactly 5 symmetric tiles around every castle", () => {
  const counts = JSON.parse(sim.run(`JSON.stringify((() => {
    const L = seatLayout(8, true);
    return L.castles.map(([cr, cc]) => {
      let g = 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        if (zoneOfTile(cr, cc, cr + dr, cc + dc, L.N) === "guard") g++;
      }
      return g;
    });
  })())`));
  assert.ok(counts.every(n => n === 5), `guard tile counts: ${JSON.stringify(counts)}`);
});

test("Raider HP matches Footman 380 HP floor, Spear Thrower is Tier 2, and Goblin Sappers detonate", () => {
  assert.equal(sim.run(`UNITS.raider.hp`), 380);
  assert.ok(sim.run(`UNITS.raider.hp >= UNITS.footman.hp`));
  assert.equal(sim.run(`UNIT_TIER.spearman`), 2);
  assert.equal(sim.run(`UNIT_SIM.goblin.suicideBlast`), 1);
});

test("Paladin and Necromancer are off by default and run deterministically when enabled", () => {
  assert.deepEqual(JSON.parse(sim.run(`JSON.stringify(enabledClasses({}))`)), ["warrior", "mage", "archer", "shaman", "rogue"]);
  assert.deepEqual(JSON.parse(sim.run(`JSON.stringify(enabledClasses({ allowPaladin: true, allowNecromancer: true }))`)), ["warrior", "mage", "archer", "shaman", "rogue", "paladin", "necromancer"]);
  const h = sim.run(`(() => {
    const L = seatLayout(2, true), m = Math.floor(L.N / 2);
    const mk = (pid, cls, c) => ({
      pid, name: pid, color: "#2f5fa8", cls, level: 15, castle: L.castles[pid === "p" ? 0 : 1],
      tree: { b1: [4, 4, 2, 2, 1, 1], b2: [0, 0, 0, 0, 0, 0], b3: [0, 0, 0, 0, 0, 0], base: 1 },
      ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, picks: {}, triggers: { a1: TRIGGERS[0], a2: TRIGGERS[0], a3: TRIGGERS[0], ult: TRIGGERS[0] },
      gear: { weapon: 1, armour: 1, charm: 0 }, defences: {}, stance: "aggressive", prio: PRIORITIES.slice(), rules: [], items: [],
      pieces: [{ kind: "champ", r: m, c }, { kind: "unit", type: "spearman", lvl: 1, hp: 1, r: m + 1, c }, { kind: "building", btype: "barracks", tier: 2, r: L.castles[pid === "p" ? 0 : 1][0], c: Math.max(0, L.castles[pid === "p" ? 0 : 1][1] - 1) }],
      pacts: [], hostile: [], betray: {}, balV5: true, skV2: true, ordV2: true, zoneV1: true, lvlV2: true, wallV2: true,
    });
    const r1 = runBattle([mk("p", "paladin", m - 2), mk("n", "necromancer", m + 2)], 42, { N: L.N, fast: true, heroV3: true, balV4: true, suddenV1: true, dayNo: 4 });
    const r2 = runBattle([mk("p", "paladin", m - 2), mk("n", "necromancer", m + 2)], 42, { N: L.N, fast: false, heroV3: true, balV4: true, suddenV1: true, dayNo: 4 });
    return { same: battleHash(r1) === battleHash(r2), results: r1.results.length, hasSanta: r2.meta.some(e => e.key === "santa") };
  })()`);
  assert.equal(h.same, true);
  assert.equal(h.results, 2);
  assert.equal(h.hasSanta, true);
});

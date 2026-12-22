// Flat items (plans stamped itemV5): stat items add flat amounts to the hero; without the stamp, battles are fought as before
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadSim } from "../tools/load-sim.mjs";
import { GOLDEN_SCRIPTS } from "../tools/golden.mjs";

const sim = loadSim({ extraFiles: GOLDEN_SCRIPTS, strict: true });
sim.run(`globalThis.__hero = (items, v5) => { const c = goldenCase(1), pl = JSON.parse(JSON.stringify(c.plans)); pl.forEach(p => { p.cls = "mage"; p.ranks = { a1: 0, a2: 0, a3: 0, ult: 0 }; p.tree = emptyTree(); }); pl[0].items = items; if (v5) pl.forEach(p => { p.itemV5 = true; });
  const bare = JSON.parse(JSON.stringify(pl)); bare[0].items = [];
  const at = (plans) => { const r = runBattle(plans, c.seed, Object.assign({}, c.opts, { fast: true, heroV3: true })); return r.meta.find(m => m.pid === plans[0].pid && m.kind === "champ"); };
  // Different kills can leave the two mages at different levels. Compare at
  // the equipped mage's level, scaling only the unequipped mage's base stats.
  const a = at(pl), b = at(bare), v4 = !!pl[0].lvlV2;
  const atk = b.atk * atkLvV3(a.lvlTo, v4) / atkLvV3(b.lvlTo, v4);
  const hp = b.maxhp * hpLvV3(a.lvlTo, v4) / hpLvV3(b.lvlTo, v4);
  return { startAtk: a.atk0 - b.atk0, startHp: a.maxhp0 - b.maxhp0, atk: a.atk - atk, hp: a.maxhp - hp, ratio: a.atk / atk }; };`);

test("flat items: Gauntlets add 12 attack and a Ring of Health 140 health, whatever the hero's level", () => {
  const g = sim.run(`__hero(["gauntlets"], true)`), h = sim.run(`__hero(["hpring"], true)`);
  assert.ok(Math.abs(g.startAtk - 12) < 1e-6 && Math.abs(h.startHp - 140) < 1e-6, "flat bonuses apply at deployment");
  assert.ok(Math.abs(g.atk - 12) < 1e-6, `gauntlets +${g.atk}`);
  assert.ok(Math.abs(h.hp - 140) < 1e-6, `ring +${h.hp}`);
});
test("without the stamp, Gauntlets are still a percentage", () => {
  const g = sim.run(`__hero(["gauntlets"], false)`);
  assert.ok(g.ratio > 1.1, `ratio ${g.ratio}`);
});
test("the Iron Standard aura gives 18% with flat items", () => {
  assert.equal(sim.get("STANDARD_V5"), .18);
});

test("the shop and replay explain crit priority, lifesteal and duplicate auras", () => {
  const desc = sim.get("itemDesc");
  for (const day of [undefined, "2026-12-19"]) {
    assert.match(desc("crystalys", day), /25%.*1\.8×.*Daedalus overrides Crystalys/i);
    assert.match(desc("daedalus", day), /\+14 attack.*25%.*2\.4×.*overrides Crystalys/i);
    assert.match(desc("fang", day), /13\.8%.*health.*spells and poison/i);
    assert.doesNotMatch(desc("fang", day), /overkill|stack|Rogue|Spirit Leech/i);
    for (const aura of ["banner", "standard", "pipe", "mender"]) assert.match(desc(aura, day), /do not stack/);
  }
});

const itemDuel = sim.run(`(items, survV1 = false) => {
  const { plans, N } = goldenCase(0), mid = Math.floor(N / 2);
  plans.forEach((p, i) => Object.assign(p, {
    cls: "warrior", level: 8, gear: {}, items: i ? [] : items, tree: emptyTree(), blessing: null,
    pieces: [{ kind: "champ", r: mid, c: mid + i }],
    timeV1: true, itemV5: true, itemV6: true, tuneV1: true, balV5: true, lvlV2: true, survV1,
  }));
  return runBattle(plans, 77, { N, duel: {}, heroV3: true, balV4: true, dayNo: 4 });
}`);

test("the shop, planning and battle use the same whole attack bonuses", () => {
  const attack = items => itemDuel(items).meta.find(m => m.kind === "champ");
  const base = attack([]).atk0;
  for (const [items, bonus] of [
    [["whetstone"], 7], [["gauntlets"], 14], [["daedalus"], 14],
    [["whetstone", "gauntlets", "daedalus"], 35],
  ]) {
    const hero = attack(items);
    if (items.length === 1) assert.ok(sim.get("itemDesc")(items[0]).startsWith(`+${bonus} attack`), items[0]);
    assert.ok(sim.get("atkSplit")(base, hero.fatk).includes(`<span class="iatk">+${bonus}</span>`), `display for ${items}`);
    assert.equal(sim.get("itemAtk")(items), bonus, `planning bonus for ${items}`);
    assert.ok(Math.abs(hero.atk0 - base - bonus) < 1e-6, `starting attack for ${items}`);
    assert.equal(hero.fatk, bonus, `replay bonus for ${items}`);
  }
});

test("Daedalus replaces Crystalys in either equipment order", () => {
  const fight = items => itemDuel(items).tel.ents[1].diedAt;
  const single = fight(["daedalus"]);
  // Gauntlets give the same flat attack, so this also checks that the crit multiplier matters.
  assert.ok(single > 0 && single < fight(["gauntlets", "crystalys"]));
  assert.equal(fight(["daedalus", "crystalys"]), single);
  assert.equal(fight(["crystalys", "daedalus"]), single);
});

test("the current matchup chart includes the fortified magic bonus and Hero damage", () => {
  const multiplier = sim.get("typeMultiplier");
  assert.equal(multiplier("magic", "fortified"), .6);
  assert.equal(multiplier("magic", "fortified", false), .35);
  for (const armour of ["light", "medium", "heavy"]) assert.equal(multiplier("hero", armour), 1.45);
  for (const armour of ["hero", "fortified"]) assert.equal(multiplier("hero", armour), .85);
});

test("survivor: records whether the hero lived to the end without adding extra leaderboard points", () => {
  // A duel ends with one living hero. In a siege, both sides can lose every hero.
  const plain = itemDuel(["rapier"]), tracked = itemDuel(["rapier"], true);
  const holder = tracked.meta.find(m => m.kind === "champ" && m.items.includes("rapier"));
  for (const r of tracked.results) {
    assert.equal(!!r.survivor, r.pid === holder.pid);
    assert.equal(r.points, plain.results.find(p => p.pid === r.pid).points);
  }
});

test("bigger fields (MAP_V2): the map is 4 tiles larger and the field grows; earlier wars keep the old layout", () => {
  const r = JSON.parse(sim.run(`JSON.stringify((() => { const a = seatLayout(8), b = seatLayout(8, true); return { a: a.N, b: b.N, za: [...zoneFor(a.castles[0], a.N, a.castles)].filter(k => { const [x, y] = k.split(",").map(Number); return !treeTile(x, y, 8, a.N); }).length, zb: zoneFor(b.castles[0], b.N, b.castles, true).size, v: [mapV2For("2026-11-16"), mapV2For("2026-11-23")] }; })())`));
  assert.equal(r.a, 17); assert.equal(r.b, 21); assert.ok(r.zb > r.za + 5, `field ${r.za} -> ${r.zb}`); assert.deepEqual(r.v, [false, true]);
});
test("siege engines (plans stamped siegeV1) batter down walls in their way", () => {
  const wh = st => sim.run(`(() => { const c = goldenCase(3), N0 = c.opts.N, pl = JSON.parse(JSON.stringify(c.plans));
    pl.forEach(p => { const ctr = (N0 - 1) / 2, dy = ctr - p.castle[0], dx = ctr - p.castle[1], L = Math.hypot(dx, dy) || 1, uy = dy / L, ux = dx / L, at = (f, s) => [Math.round(p.castle[0] + uy * f - ux * s), Math.round(p.castle[1] + ux * f + uy * s)];
      p.pieces = p.pieces.filter(q => q.kind !== "wall"); [-1, 0, 1].forEach(s => { const [r, cc] = at(1.6, s); p.pieces.push({ kind: "wall", r, c: cc, dir: Math.abs(uy) >= Math.abs(ux) ? "h" : "v" }); });
      const [rr, rc] = at(2.6, 0); p.pieces.push({ kind: "unit", type: "ram", lvl: 1, hp: 1, r: rr, c: rc }); if (${st}) p.siegeV1 = true; });
    const r = runBattle(pl, c.seed, Object.assign({}, c.opts, { fast: true })); let w = 0; Object.values(r.stats || {}).forEach(s => { w += s.wallHit || 0; }); return w; })()`);
  assert.ok(wh(true) > wh(false) * 1.5, `wall damage ${wh(false)} -> ${wh(true)}`);
});
test("bigger fields are equal: every lord in a war has the same number of tiles to build on", () => {
  const r = JSON.parse(sim.run(`JSON.stringify([...Array(11)].map((_, i) => { const n = i + 2, L = seatLayout(n, true); return new Set(L.castles.map(c => [...zoneFor(c, L.N, L.castles, true)].filter(k => { const [a, b] = k.split(",").map(Number); return !treeTile(a, b, n, L.N); }).length)).size; }))`));
  assert.ok(r.every(x => x === 1), JSON.stringify(r));
});

// Aura items v2 (plans stamped auraV2): late-game prices, no aura above 30%, Mender's Charms do not stack
test("auraV2: the Banner, Iron Standard and Pipe are late-game items (400-500g before 18 Dec, +30% after)", () => {
  for (const k of ["banner", "standard", "pipe"]) {
    const cOld = sim.run(`itemCost(${JSON.stringify(k)}, "2026-12-17")`), c = sim.run(`itemCost(${JSON.stringify(k)})`), tier = sim.run(`ITEMS.${k}.tier`);
    assert.equal(tier, 3, `${k} tier`);
    assert.ok(cOld >= 400 && cOld <= 500, `${k} old cost ${cOld}`);
    assert.ok(c >= 520 && c <= 650, `${k} costs ${c}`);
  }
});
test("auraV2: no aura item is stronger than 30%", () => {
  const cap = sim.get("AURA_V2").cap; assert.equal(cap, .3);
  assert.ok(sim.get("STANDARD_V5") <= cap, "Iron Standard"); assert.ok(.12 * sim.get("AURA_BOOST") <= cap, "Banner of Might");
  assert.match(sim.run(`itemDesc("pipe", "2026-11-27")`), /30% less damage/);
  assert.match(sim.run(`itemDesc("mender", "2026-11-27")`), /do not stack/);
});
test("auraV2 starts on its battle day, so earlier battles replay as fought", () => {
  assert.equal(sim.run(`auraV2For("2026-11-26")`), false); assert.equal(sim.run(`auraV2For("2026-11-27")`), true);
});
test("auraV2: a battle where every hero carries all four aura items still runs", () => {
  const r = sim.run(`(() => { const c = goldenCase(2), run = v => { const pl = JSON.parse(JSON.stringify(c.plans)); pl.forEach(p => { p.items = ["banner", "standard", "pipe", "mender"]; p.auraV2 = v; });
    const b = runBattle(pl, c.seed, Object.assign({}, c.opts, { fast: true })); return b.meta.filter(m => m.kind === "champ").reduce((a, m) => a + (m.tel ? m.tel.healed : 0), 0); }; return { old: run(false), now: run(true) }; })()`);
  assert.ok(Number.isFinite(r.now) && Number.isFinite(r.old), JSON.stringify(r));
});

test("itemHp/itemAtk/itemSpd and itemDesc reflect ITEM_X (tuneV1) and meta records starting hero stats", () => {
  const r = sim.run(`(() => {
    const hp = itemHp(["vanguard"], "2026-12-01"), atk = itemAtk(["gauntlets"], "2026-12-01"), spd = itemSpd(["boots"], "2026-12-01");
    const desc = itemDesc("vanguard", "2026-12-01");
    const c = goldenCase(1), pl = JSON.parse(JSON.stringify(c.plans));
    pl.forEach(p => { p.cls = "shaman"; p.level = 1; p.tree = emptyTree(); p.itemV5 = true; p.itemV6 = true; p.balV5 = true; p.lvlV2 = true; p.tuneV1 = true; });
    pl[0].items = ["vanguard"];
    const res = runBattle(pl, c.seed, Object.assign({}, c.opts, { fast: true, heroV3: true }));
    const m = res.meta.find(x => x.pid === pl[0].pid && x.kind === "champ");
    return { hp, atk, spd, desc, maxhp0: m.maxhp0, fhp: m.fhp, atk0: m.atk0, maxhpEnd: m.maxhp };
  })()`);
  assert.ok(Math.abs(r.hp - 299) < 1e-6, `vanguard hp ${r.hp}`);
  assert.equal(r.atk, 14, `gauntlets atk ${r.atk}`);
  assert.ok(Math.abs(r.spd - 0.483) < 1e-6, `boots spd ${r.spd}`);
  assert.match(r.desc, /\+299 health/);
  assert.ok(Math.abs(r.maxhp0 - 839) < 1e-6, `starting shaman+vanguard maxhp0 ${r.maxhp0}`);
  assert.ok(Math.abs(r.fhp - 299) < 1e-6, `fhp ${r.fhp}`);
  assert.ok(Math.abs(r.atk0 - 25) < 1e-6, `atk0 ${r.atk0}`);
});

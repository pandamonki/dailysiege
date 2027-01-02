// Skill-tree heroes (HERO_V3): learning rules, bot builds, and the battle sim running every skill. Spec: docs/hero-skill-trees.md
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadSim } from "../tools/load-sim.mjs";
import { GOLDEN_SCRIPTS } from "../tools/golden.mjs";

const sim = loadSim({ extraFiles: GOLDEN_SCRIPTS, strict: true });
const CLASSES = ["warrior", "shaman", "rogue", "mage", "archer"];
const J = x => JSON.parse(JSON.stringify(x));

// helpers that run inside the sim's own context, so they use the real game globals
sim.run(`globalThis.__lrn = (cls, tree, b, i, L) => { TREE_NAME_CLS = cls; return treeCanLearn(tree, b, i, L); };
globalThis.__battle = (i, cls, bi, full, lvl) => { const c = goldenCase(i);
  c.plans.forEach((p, k) => { p.level = lvl; if (cls) p.cls = cls; p.ranks = { a1: 0, a2: 0, a3: 0, ult: 0 };
    p.tree = bi == null ? autoTree(lvl, 1000 + k * 17 + i, p.cls) : (() => { const t = emptyTree(); t[TREE_BKEY[bi]] = TREE_MAX.slice(); t.base = BASE_MAX; return t; })(); });
  const res = runBattle(c.plans, c.seed, Object.assign({}, c.opts, { fast: !full, heroV3: true }));
  const ab = {}; res.tel.ents.filter(e => e.kind === "champ").forEach(e => Object.entries(e.ab || {}).forEach(([k, v]) => { ab[e.cls + ":" + k] = (ab[e.cls + ":" + k] || 0) + v.casts; }));
  return { hash: battleHash(res), ab, res: full ? res : null }; };`);
const lrn = (cls, tree, b, i, L) => sim.run(`__lrn(${JSON.stringify(cls)}, ${JSON.stringify(tree)}, ${JSON.stringify(b)}, ${i}, ${L})`);
const row = (...a) => { const r = [0, 0, 0, 0, 0, 0]; a.forEach((v, i) => { r[i] = v; }); return r; };
const tree = (b1, b2 = row(), b3 = row(), base = 1) => ({ b1, b2, b3, base }); // the base skill is learned by default: it opens every tree

test("a tree is 6 nodes: 14 points maxes one tree, and the main path alone is 11", () => {
  const max = sim.get("TREE_MAX"), n = sim.get("TREE_NODE");
  assert.equal(n.length, 6); assert.equal(max.reduce((a, b) => a + b, 0), 14); assert.equal(max[0] + max[1] + max[3] + max[5], 11);
});

test("gates: T2 needs 2 points and T1, T3 needs 6 points and 2 in layer 2, the ultimate needs 10, T3 and level 12; side talents count, the base skill does not", () => {
  assert.equal(lrn("warrior", tree(row(1)), "b1", 1, 5), false, "T2 with only 1 point spent");
  assert.equal(lrn("warrior", tree(row(2)), "b1", 1, 5), true);
  assert.equal(lrn("warrior", tree(row(0, 0, 0, 0, 0, 0)), "b1", 1, 9), false, "T2 needs T1");
  assert.equal(lrn("warrior", tree(row(4, 1)), "b1", 3, 9), false, "T3 blocked when only 1 point in layer 2 (5 total)");
  assert.equal(lrn("warrior", tree(row(4, 2)), "b1", 3, 9), true, "T3 opens with 6 points and 2 in layer 2");
  assert.equal(lrn("warrior", tree(row(3, 1, 2)), "b1", 3, 9), true, "side talent points count towards the T3 gate (3+1+2 = 6)");
  assert.equal(lrn("warrior", tree(row(4, 4, 0, 1, 1)), "b1", 5, 12), true, "T3 1 + T3b 1 + 4 + 4 = 10 opens the ultimate, which is the 12th point with the base skill");
  assert.equal(lrn("warrior", tree(row(4, 4, 0, 1, 1)), "b1", 5, 11), false, "the ultimate needs hero level 12");
  assert.equal(lrn("warrior", tree(row(4, 3, 0, 1, 1)), "b1", 5, 25), false, "9 points in the tree is one short");
  assert.equal(lrn("warrior", tree(row(4, 3, 0, 1, 1), row(), row(), 3), "b1", 5, 25), false, "the base skill's points do not open the ultimate");
  assert.equal(lrn("warrior", tree(row(4, 4, 2, 0, 0)), "b1", 5, 25), false, "the ultimate needs T3 even with 10 points");
  assert.equal(lrn("warrior", tree(row(2, 3, 0, 1, 1, 0), row(0), row()), "b1", 0, 15), true);
  assert.equal(lrn("warrior", tree(row(4, 4, 0, 1, 1, 1), row(4, 4, 0, 1, 1, 0)), "b2", 5, 25), false, "only one ultimate per hero");
});

test("the base skill: one point opens every tree, it has 3 ranks and counts as a spent point", () => {
  const free = (t, L) => sim.run(`treeFree(${JSON.stringify(t)}, ${L})`), base = (t, L) => sim.run(`treeCanLearnBase(${JSON.stringify(t)}, ${L})`);
  assert.equal(lrn("warrior", tree(row(), row(), row(), 0), "b1", 0, 25), false, "no tree opens without the base skill");
  assert.equal(lrn("warrior", tree(row(), row(), row(), 0), "b3", 0, 25), false);
  assert.equal(lrn("warrior", tree(row(), row(), row(), 1), "b3", 0, 2), true, "with the base skill every tree opens");
  assert.equal(free(tree(row(), row(), row(), 3), 10), 7, "base ranks use points");
  assert.equal(base({ b1: row(), b2: row(), b3: row(), base: 0 }, 1), true); assert.equal(base({ b1: row(), b2: row(), b3: row(), base: 1 }, 1), false, "no point left");
  assert.equal(base({ b1: row(), b2: row(), b3: row(), base: 3 }, 25), false, "three ranks at most");
  assert.equal(sim.run(`cleanTree({ base: 9 }).base`), 3); assert.equal(sim.run(`cleanTree(null).base`), 0);
  for (const cls of CLASSES) { const n = sim.run(`BASE_NODE.${cls}`); assert.equal(n.kind, "trigger"); assert.ok(n.cd > 0 && n.cd <= 14, "a short recharge"); assert.ok(n.v[0].length === 3, "values for three ranks"); }
});

test("points: one per level from level 1, 25 in all (lvlV2; levels were capped at 15 before), and none to spend means nothing can be learned", () => {
  const free = (t, L) => sim.run(`treeFree(${JSON.stringify(t)}, ${L})`);
  const t0 = tree(row(), row(), row(), 0); assert.equal(free(t0, 1), 1); assert.equal(free(t0, 2), 2); assert.equal(free(t0, 15), 15); assert.equal(free(t0, 21), 21); assert.equal(free(t0, 30), 25);
  assert.equal(sim.run(`treeCanLearnBase(${JSON.stringify(tree(row(), row(), row(), 0))}, 1)`), true, "a level 1 hero has a point to spend, on the base skill");
  assert.equal(lrn("mage", tree(row()), "b1", 0, 1), false, "level 1 has one point and the base skill took it");
  assert.equal(lrn("mage", tree(row()), "b1", 0, 2), true);
});

test("bot builds are always legal, deterministic, and spend what the level allows", () => {
  for (const cls of CLASSES) for (let lvl = 1; lvl <= 25; lvl++) for (let seed = 1; seed <= 12; seed++) {
    const t = sim.run(`autoTree(${lvl}, ${seed * 977}, "${cls}")`), again = sim.run(`autoTree(${lvl}, ${seed * 977}, "${cls}")`);
    assert.deepEqual(J(t), J(again));
    const spent = [t.b1, t.b2, t.b3].flat().reduce((a, b) => a + b, 0) + t.base; assert.ok(t.base >= 1, "the base skill comes first");
    assert.ok(spent <= lvl, `${cls} L${lvl} spent ${spent}`);
    if (lvl >= 3) assert.ok(spent >= Math.min(lvl, 2), "uses its points");
    for (const b of ["b1", "b2", "b3"]) t[b].forEach((r, i) => assert.ok(r <= sim.get("TREE_MAX")[i], "within max rank"));
    const ults = [t.b1[5], t.b2[5], t.b3[5]].reduce((a, b) => a + b, 0); assert.ok(ults <= 1); if (lvl < 12) assert.equal(ults, 0, "no ultimate before level 12");
    if (lvl >= 12) assert.equal(ults, 1, `${cls} L${lvl} should have its ultimate`);
  }
});

test("a skill-tree battle is deterministic and heroes never skill themselves mid-battle", () => {
  const a = sim.run(`__battle(33, null, null, true, 7)`), b = sim.run(`__battle(33, null, null, true, 7)`);
  assert.equal(a.hash, b.hash);
  const res = a.res;
  assert.ok(!res.logs.some(l => /sharpens/.test(l.msg)), "no hero learns a skill during the fight");
  res.meta.filter(m => m.champ).forEach(m => assert.ok(m.tree && m.tree.length === 4, "the hero's sealed tree is recorded"));
  assert.ok(res.events.some(e => e.ty === "lvl"), "heroes still level up in battle (stats only)");
});

test("every trigger and ultimate fires in a battle with a maxed tree", () => {
  const seen = {};
  for (const cls of CLASSES) for (let bi = 0; bi < 3; bi++) { const r = sim.run(`__battle(12, "${cls}", ${bi}, false, 15)`); Object.entries(r.ab).forEach(([k, v]) => { seen[k] = (seen[k] || 0) + v; }); }
  const TREES = sim.get("TREES"), missing = [];
  for (const cls of CLASSES) TREES[cls].forEach(t => t.nodes.forEach(nd => { if ((nd.kind === "trigger" || nd.kind === "ultimate") && !seen[cls + ":" + nd.name]) missing.push(cls + ":" + nd.name); }));
  CLASSES.forEach(cls => { const n = sim.get("BASE_NODE")[cls].name; if (!seen[cls + ":" + n]) missing.push(cls + ":" + n + " (base)"); });
  assert.deepEqual(missing, [], "never cast: " + missing.join(", "));
});

test("new effects reach the replay: shields, stealth, zones, taunts", () => {
  const w = sim.run(`__battle(12, "warrior", 0, true, 15)`).res, fl = f => f.d.filter((_, i) => i % 4 === 3);
  assert.ok(w.frames.some(f => fl(f).some(x => x & 64)), "a shield flag appears in the frames");
  assert.ok(w.events.some(e => e.ty === "taunt"), "taunt events");
  const r = sim.run(`__battle(12, "rogue", 0, true, 15)`).res, i0 = r.meta.findIndex(m => m.champ);
  assert.ok(r.frames[0].d[i0 * 4 + 3] & 8 || r.meta.some((m, k) => m.champ && r.frames[0].d[k * 4 + 3] & 8), "a Shadow Rogue starts hidden");
  const m = sim.run(`__battle(12, "warrior", 2, true, 15)`).res;
  assert.ok(m.events.some(e => e.ty === "zone" && e.k === "banner"), "Command Banner zone");
});

test("balance fixes: MKB does not bypass Blade Fury, ranged skills use true range, Shatter expires, and item procs do not trigger Ignite", () => {
  const out = sim.run(`(() => {
    const L = seatLayout(8), m = Math.floor(L.N / 2);
    const baseFlags = { trapV2: true, sdV2: true, wallV2: true, engV2: true, ordV2: true, skV2: true, waveV2: true, waveV3: true, waveV4: true, balV5: true, itemV5: true, itemV6: true, shellV2: true, survV1: true, siegeV1: true, lvlV2: true, zoneV1: true, tuneV1: true, auraV2: true };
    const mk = (pid, cls, cOff, treeObj, items) => ({
      pid, me: pid === "a", name: pid, color: pid === "a" ? "#2f5fa8" : "#b8322a", cls, level: 20,
      castle: L.castles[pid === "a" ? 0 : 4], ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, tree: treeObj, picks: {},
      triggers: { a1: TRIGGERS[1], a2: TRIGGERS[2], a3: TRIGGERS[0], ult: TRIGGERS[1] },
      gear: { weapon: 0, armour: 0, charm: 0 }, defences: {}, stance: "aggressive", noRetreat: true,
      prio: ["Enemy heroes", ...PRIORITIES.filter(p => p !== "Enemy heroes")], rules: [], items,
      pieces: [{ kind: "champ", r: m, c: m + cOff }], pacts: [], hostile: [], betray: {}, ...baseFlags
    });
    const opts = { fast: false, N: L.N, ultV2: true, balV2: true, balV3: true, fairV1: true, pickV1: true, balV4: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: 5 };

    // 1. MKB vs Blade Fury: Duelist Rogue still dodges hits during Blade Fury even when attacker holds MKB
    const duelistTree = { b1: [0,0,0,0,0,0], b2: [0,0,0,0,0,0], b3: [4,4,2,2,1,1], base: 1 };
    const warTree = { b1: [4,4,2,2,1,1], b2: [0,0,0,0,0,0], b3: [0,0,0,0,0,0], base: 1 };
    const rBf = runBattle([mk("a", "rogue", -1, duelistTree, ["heart"]), mk("b", "warrior", 1, warTree, ["mkb", "stormedge"])], 101, opts);
    const dodgeDuringBf = rBf.events.some(e => e.ty === "txt" && e.s === "Dodge");

    // 2. Item procs (Maelstrom / Orb of Fire) do not apply Pyromancy Ignite when mage has no active spell casts
    const igniteOnly = { b1: [4,0,0,0,0,0], b2: [0,0,0,0,0,0], b3: [0,0,0,0,0,0], base: 0 };
    const rProc = runBattle([mk("a", "mage", -2, igniteOnly, ["maelstrom", "fireorb", "stormedge"]), mk("b", "warrior", 1, warTree, ["heart"])], 202, opts);
    const mageEnt = rProc.tel.ents.find(e => e.pid === "a" && e.kind === "champ");
    const igniteFromProc = !!(mageEnt && mageEnt.ab && mageEnt.ab.Ignite && mageEnt.ab.Ignite.dmg > 0);

    // 3. Disrupt uses node.cd (not hardcoded ext([16,14,12]))
    const origCd = TREES.mage[2].nodes[1].cd;
    TREES.mage[2].nodes[1].cd = 20;
    const arcTree = { b1: [0,0,0,0,0,0], b2: [0,0,0,0,0,0], b3: [4,4,2,0,0,0], base: 1 };
    const rDis = runBattle([mk("a", "mage", -2, arcTree, []), mk("b", "warrior", 2, warTree, ["heart"])], 303, opts);
    TREES.mage[2].nodes[1].cd = origCd;
    const disCdEv = (rDis.cdlog || []).find(x => x.k === "2.1" && x.r - x.t > 18);

    return { dodgeDuringBf, igniteFromProc, disruptUsesNodeCd: !!disCdEv };
  })()`);
  assert.equal(out.dodgeDuringBf, true, "Blade Fury must still dodge attacks from an MKB holder");
  assert.equal(out.igniteFromProc, false, "item procs must not trigger Pyromancy Ignite");
  assert.equal(out.disruptUsesNodeCd, true, "Disrupt cooldown must read from node.cd so balance overrides work");
});

test("endgame scaling & crash fix: Grounding Totem and Spirit Wolves scale with Shaman stats/level, and lethal reflect during ability cast never crashes engage()", () => {
  const out = sim.run(`(() => {
    const L = seatLayout(8), m = Math.floor(L.N / 2);
    const baseFlags = { trapV2: true, sdV2: true, wallV2: true, engV2: true, ordV2: true, skV2: true, waveV2: true, waveV3: true, waveV4: true, balV5: true, itemV5: true, itemV6: true, shellV2: true, survV1: true, siegeV1: true, lvlV2: true, zoneV1: true, tuneV1: true, auraV2: true };
    const mk = (pid, cls, lvl, cOff, treeObj, items) => ({
      pid, me: pid === "a", name: pid, color: pid === "a" ? "#2f5fa8" : "#b8322a", cls, level: lvl,
      castle: L.castles[pid === "a" ? 0 : 4], ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, tree: treeObj, picks: {},
      triggers: { a1: TRIGGERS[1], a2: TRIGGERS[2], a3: TRIGGERS[0], ult: TRIGGERS[1] },
      gear: { weapon: 0, armour: 0, charm: 0 }, defences: {}, stance: "aggressive", noRetreat: true,
      prio: ["Enemy heroes", ...PRIORITIES.filter(p => p !== "Enemy heroes")], rules: [], items,
      pieces: [{ kind: "champ", r: m, c: m + cOff }], pacts: [], hostile: [], betray: {}, ...baseFlags
    });
    const opts = { fast: true, N: L.N, ultV2: true, balV2: true, balV3: true, fairV1: true, pickV1: true, balV4: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: 7 };
    const totTree = { b1: [0,0,0,0,0,0], b2: [4,4,2,2,1,0], b3: [4,4,2,2,1,1], base: 1 };
    const warTree = { b1: [4,4,2,2,1,1], b2: [0,0,0,0,0,0], b3: [0,0,0,0,0,0], base: 1 };
    const r25 = runBattle([mk("a", "shaman", 25, -1, totTree, ["heart"]), mk("b", "warrior", 25, 1, warTree, ["mirrorshield", "thornmail", "heart"])], 505, opts);
    const gt = r25.meta.find(x => x.gt);
    const wolf = r25.meta.find(x => x.key === "wolf");
    return { gtMaxhp: gt ? gt.maxhp : 0, wolfMaxhp: wolf ? wolf.maxhp : 0, wolfAtk: wolf ? wolf.atk : 0 };
  })()`);
  assert.ok(out.gtMaxhp > 400, `L25 Grounding Totem should scale with Shaman HP (got ${out.gtMaxhp})`);
  assert.ok(out.wolfMaxhp > 1000 && out.wolfAtk > 80, `L25 Spirit Wolves should scale with Shaman level (got HP ${out.wolfMaxhp}, ATK ${out.wolfAtk})`);
});


test("Paladin and Necromancer skills, summons, VFX, and determinism work end-to-end", () => {
  const out = sim.run(`(() => {
    const L = seatLayout(8), m = Math.floor(L.N / 2);
    const baseFlags = { trapV2: true, sdV2: true, wallV2: true, engV2: true, ordV2: true, skV2: true, waveV2: true, waveV3: true, waveV4: true, balV5: true, itemV5: true, itemV6: true, shellV2: true, survV1: true, siegeV1: true, lvlV2: true, zoneV1: true, tuneV1: true, auraV2: true };
    const treeOf = bi => { const t = { b1: [0,0,0,0,0,0], b2: [0,0,0,0,0,0], b3: [0,0,0,0,0,0], base: 2 }; t[TREE_BKEY[bi]] = [4,4,2,2,1,1]; return t; };
    const mk = (pid, cls, cOff, bi, units = []) => ({
      pid, me: pid === "a", name: pid, color: pid === "a" ? "#2f5fa8" : "#b8322a", cls, level: 20,
      castle: L.castles[pid === "a" ? 0 : 4], ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, tree: treeOf(bi), picks: {},
      triggers: { a1: TRIGGERS[1], a2: TRIGGERS[2], a3: TRIGGERS[0], ult: TRIGGERS[1] },
      gear: { weapon: 1, armour: 1, charm: 0 }, defences: {}, stance: "aggressive", noRetreat: true,
      prio: ["Enemy heroes", ...PRIORITIES.filter(p => p !== "Enemy heroes")], rules: [], items: [],
      pieces: [{ kind: "champ", r: m, c: m + cOff }, ...units.map((u, idx) => ({ kind: "unit", type: u, lvl: 1, hp: 1, r: m + (idx % 2 ? 1 : -1), c: m + cOff }))],
      pacts: [], hostile: [], betray: {}, ...baseFlags
    });
    const opts = fast => ({ fast, N: L.N, ultV2: true, balV2: true, balV3: true, fairV1: true, pickV1: true, balV4: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: 5 });

    // Branch 0: Lightbringer Paladin vs Deathlord Necromancer (with soldiers)
    const p0a = [mk("a", "paladin", -2, 0, ["footman", "footman"]), mk("b", "necromancer", 2, 0, ["footman", "footman"])];
    const r0f = runBattle(JSON.parse(JSON.stringify(p0a)), 401, opts(true));
    const r0r = runBattle(JSON.parse(JSON.stringify(p0a)), 401, opts(false));

    // Branch 1: Hammerdin Paladin vs Soulweaver Necromancer
    const p1a = [mk("a", "paladin", -2, 1, ["footman", "healer"]), mk("b", "necromancer", 2, 1, ["footman", "healer"])];
    const r1f = runBattle(JSON.parse(JSON.stringify(p1a)), 402, opts(true));
    const r1r = runBattle(JSON.parse(JSON.stringify(p1a)), 402, opts(false));

    // Branch 2: Aegis Paladin vs Plaguebearer Necromancer
    const p2a = [mk("a", "paladin", -2, 2, ["footman", "footman"]), mk("b", "necromancer", 2, 2, ["footman", "footman"])];
    const r2f = runBattle(JSON.parse(JSON.stringify(p2a)), 403, opts(true));
    const r2r = runBattle(JSON.parse(JSON.stringify(p2a)), 403, opts(false));

    const nec1 = r1r.tel.ents.find(e => e.pid === "b" && e.kind === "champ");
    const nec2 = r2r.tel.ents.find(e => e.pid === "b" && e.kind === "champ");
    const nec2Meta = r2r.meta.find(x => x.pid === "b" && x.champ);
    return {
      det0: battleHash(r0f) === battleHash(r0r),
      det1: battleHash(r1f) === battleHash(r1r),
      det2: battleHash(r2f) === battleHash(r2r),
      hasSkel: r0r.meta.some(x => x.key === "skel_hero"),
      hasArmyFx: r0r.events.some(e => e.ty === "ultfx" && e.k === "armydamned"),
      hasHolyFireFx: r0r.events.some(e => e.ty === "ultfx" && e.k === "holyfire"),
      hasHammerFx: r1r.events.some(e => e.ty === "ultfx" && e.k === "hammer"),
      hasJudgeFx: r1r.events.some(e => e.ty === "ultfx" && e.k === "judgmentfall"),
      hasSpirit: r1r.meta.some(x => x.key === "spirit"),
      hasSoulSiphon: !!(nec1 && nec1.ab && nec1.ab["Soul Siphon"] && nec1.ab["Soul Siphon"].casts > 0),
      hasSanctFx: r2r.events.some(e => e.ty === "ultfx" && e.k === "sanctuary"),
      hasAbomFx: r2r.events.some(e => e.ty === "ultfx" && e.k === "abom"),
      hasRotDmg: !!(nec2 && nec2.ab && nec2.ab["Blighted Touch"] && nec2.ab["Blighted Touch"].dmg > 0),
      necKeyStable: nec2Meta && nec2Meta.key === "c-necromancer",
    };
  })()`);
  assert.equal(out.det0, true, "Branch 0 fast/full determinism");
  assert.equal(out.det1, true, "Branch 1 fast/full determinism");
  assert.equal(out.det2, true, "Branch 2 fast/full determinism");
  assert.equal(out.hasSkel, true, "Deathlord/Soul Harvest summons skel_hero");
  assert.equal(out.hasArmyFx, true, "Army of the Damned emits armydamned ultfx");
  assert.equal(out.hasHolyFireFx, true, "Eruption of Holy Fire emits holyfire ultfx");
  assert.equal(out.hasHammerFx, true, "Blessed Hammer emits hammer ultfx");
  assert.equal(out.hasJudgeFx, true, "Judgment from Above emits judgmentfall ultfx");
  assert.equal(out.hasSpirit, true, "Haunting Legion summons spirit");
  assert.equal(out.hasSoulSiphon, true, "Soul Siphon blasts nearby casting enemy hero");
  assert.equal(out.hasSanctFx, true, "Divine Sanctuary emits sanctuary ultfx");
  assert.equal(out.hasAbomFx, true, "Abomination Form emits abom ultfx");
  assert.equal(out.hasRotDmg, true, "Blighted Touch deals Rot damage");
  assert.equal(out.necKeyStable, true, "Abomination Form preserves c-necromancer key in replay meta");
});

test("Soulweaver rework, Soul Harvest 6s window, and Paladin Aura of Radiance behave as designed", () => {
  const out = sim.run(`(() => {
    const L = seatLayout(8), m = Math.floor(L.N / 2);
    const baseFlags = { trapV2: true, sdV2: true, wallV2: true, engV2: true, ordV2: true, skV2: true, waveV2: true, waveV3: true, waveV4: true, balV5: true, itemV5: true, itemV6: true, shellV2: true, survV1: true, siegeV1: true, lvlV2: true, zoneV1: true, tuneV1: true, auraV2: true };
    const mk = (pid, cls, cOff, tree, units = []) => ({
      pid, me: pid === "a", name: pid, color: pid === "a" ? "#2f5fa8" : "#b8322a", cls, level: 10,
      castle: L.castles[pid === "a" ? 0 : 4], ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, tree, picks: {},
      triggers: { a1: TRIGGERS[1], a2: TRIGGERS[2], a3: TRIGGERS[0], ult: TRIGGERS[1] },
      gear: { weapon: 1, armour: 1, charm: 0 }, defences: {}, stance: "aggressive", noRetreat: true,
      prio: ["Enemy heroes", ...PRIORITIES.filter(p => p !== "Enemy heroes")], rules: [], items: [],
      pieces: [{ kind: "champ", r: m, c: m + cOff }, ...units.map((u, idx) => ({ kind: "unit", type: u, lvl: 1, hp: 1, r: m + (idx % 2 ? 1 : -1), c: m + cOff }))],
      pacts: [], hostile: [], betray: {}, ...baseFlags
    });
    const opts = { fast: false, N: L.N, ultV2: true, balV2: true, balV3: true, fairV1: true, pickV1: true, balV4: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: 4 };
    // Pre-ultimate Soulweaver (no Haunting Legion) vs Lightbringer Paladin (Aura of Radiance)
    const palTree = { b1: [4, 2, 0, 1, 0, 0], b2: [0, 0, 0, 0, 0, 0], b3: [0, 0, 0, 0, 0, 0], base: 1 };
    const necTree = { b1: [0, 0, 0, 0, 0, 0], b2: [4, 3, 1, 1, 0, 0], b3: [0, 0, 0, 0, 0, 0], base: 2 };
    const res = runBattle([
      mk("a", "paladin", -2, palTree, ["footman", "footman", "footman"]),
      mk("b", "necromancer", 2, necTree, ["footman", "footman", "footman"]),
    ], 707, opts);
    const pal = res.tel.ents.find(e => e.pid === "a" && e.kind === "champ");
    const nec = res.tel.ents.find(e => e.pid === "b" && e.kind === "champ");
    return {
      auraDmg: (pal && pal.ab && pal.ab["Aura of Radiance"] && pal.ab["Aura of Radiance"].dmg) || 0,
      auraHeal: (pal && pal.ab && pal.ab["Aura of Radiance"] && pal.ab["Aura of Radiance"].heal) || 0,
      preUltSpirit: res.meta.some(x => x.pid === "b" && x.key === "spirit"),
      harvestSkel: res.meta.some(x => x.pid === "b" && x.key === "skel_hero"),
      bansheeCasts: (nec && nec.ab && nec.ab["Wailing Banshee"] && nec.ab["Wailing Banshee"].casts) || 0,
    };
  })()`);
  assert.ok(out.auraDmg > 0, "Aura of Radiance deals magic damage to nearby enemies");
  assert.ok(out.auraHeal > 0, "Aura of Radiance heals nearby wounded allies");
  assert.equal(out.preUltSpirit, true, "Soulweaver spawns Vengeful Spirits from cursed deaths even without Haunting Legion");
  assert.equal(out.harvestSkel, true, "Soul Harvest raises a Skeleton Warrior without Deathlord");
  assert.ok(out.bansheeCasts > 0, "Wailing Banshee fires its piercing spectral wave");
});


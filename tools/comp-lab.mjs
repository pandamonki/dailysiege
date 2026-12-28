#!/usr/bin/env node
// Army Composition, Support Hero, Aura & Mercenary Balance Lab.
// Uses worker threads to run equal-gold 8-lord battles under current live rules.
// Usage:
//   node tools/comp-lab.mjs [suite] [samples]
//   suite: all (default), archetypes, support, auras, mercs
//   samples: override battles per config (defaults tuned for fast, low-SE runs)
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import os from "node:os";
import { performance } from "node:perf_hooks";
import { loadSim } from "./load-sim.mjs";

const LIVE_FLAGS = {
  trapV2: true, sdV2: true, wallV2: true, engV2: true, ordV2: true, skV2: true,
  waveV2: true, waveV3: true, waveV4: true, balV5: true, itemV5: true, itemV6: true,
  auraV2: true, shellV2: true, survV1: true, siegeV1: true, lvlV2: true,
  timeV1: true, tuneV1: true, zoneV1: true, finV2: true,
};

// Equal-gold budgets (matching realistic cumulative income + modest spoils)
const DAY4_BUDGET = 2150;
const DAY6_BUDGET = 4500;

// Archetype definitions: each specifies castle tier, gear, field units, wave units, unit upgrades,
// hero items, optional captain config, armyPlan, and fallback.
// The builder trims/caps purchases strictly to the day's gold budget and reports exact gold spent.
const ARCHETYPES_DAY4 = {
  footman_swarm_d4: {
    tier: 2, gear: { weapon: 1, armour: 2, charm: 0 },
    field: ["footman", "footman", "footman", "footman", "footman", "footman"],
    waves: [["footman", "footman", "footman"], ["footman", "footman"]],
    unitUp: { footman: 2 }, items: ["vanguard", "boots"], plan: "assault",
  },
  bowman_mass_d4: {
    tier: 2, gear: { weapon: 2, armour: 1, charm: 0 },
    field: ["bowman", "bowman", "bowman", "bowman", "bowman", "bowman"],
    waves: [["bowman", "bowman"], ["bowman", "bowman"]],
    unitUp: { bowman: 2 }, items: ["gauntlets", "boots"], plan: "assault",
  },
  cleric_wall_d4: {
    tier: 2, gear: { weapon: 0, armour: 2, charm: 0 },
    field: ["footman", "footman", "healer", "healer", "healer", "healer"],
    waves: [["footman", "healer"], ["footman", "healer"]],
    unitUp: { healer: 1, footman: 1 }, items: ["hpring", "buckler"], plan: "assault",
  },
  raider_rush_d4: {
    tier: 2, gear: { weapon: 2, armour: 0, charm: 0 },
    field: ["raider", "raider", "raider", "raider", "raider", "raider"],
    waves: [["raider"], ["raider"]],
    unitUp: { raider: 1 }, items: ["boots", "whetstone"], plan: "siege",
  },
  mage_splash_d4: {
    tier: 2, gear: { weapon: 2, armour: 0, charm: 0 },
    field: ["mage", "mage", "mage", "mage", "mage", "mage"],
    waves: [["mage"], ["mage"]],
    unitUp: { mage: 1 }, items: ["boots", "gauntlets"], plan: "assault",
  },
  balanced_d4: {
    tier: 2, gear: { weapon: 1, armour: 1, charm: 0 },
    field: ["footman", "footman", "bowman", "bowman", "mage", "healer"],
    waves: [["footman", "bowman"], ["footman", "bowman"]],
    unitUp: { footman: 1, bowman: 1 }, items: ["hauberk", "boots"], plan: "assault",
  },
  mage_peel_d4: {
    tier: 2, gear: { weapon: 1, armour: 1, charm: 0 },
    field: ["footman", "footman", "footman", "mage", "mage", "mage"],
    waves: [["footman", "mage"], ["footman"]],
    unitUp: { footman: 1, mage: 1 }, items: ["hpring", "boots"], plan: "assault",
  },
  hero_carry_d4: {
    tier: 1, gear: { weapon: 0, armour: 0, charm: 0 },
    field: ["footman", "footman"],
    waves: [],
    unitUp: {}, items: ["vanguard", "fang", "boots"], plan: "hunt",
  },
  captain_item_d4: {
    tier: 2, gear: { weapon: 1, armour: 1, charm: 0 },
    field: ["footman", "footman", "bowman", "bowman", "healer", "footman"],
    waves: [["footman", "bowman"], ["footman"]],
    unitUp: { footman: 1 }, captain: { idx: 0, item: "hauberk" },
    items: ["gauntlets", "boots"], plan: "assault",
  },
};

const ARCHETYPES_DAY6 = {
  footman_swarm: {
    tier: 3, gear: { weapon: 3, armour: 3, charm: 0 },
    field: ["footman", "footman", "footman", "footman", "footman", "footman"],
    waves: [["footman", "footman", "footman"], ["footman", "footman", "footman"], ["footman", "footman", "footman"]],
    unitUp: { footman: 2 }, items: ["banner", "standard"], plan: "assault",
  },
  bowman_mass: {
    tier: 3, gear: { weapon: 3, armour: 2, charm: 0 },
    field: ["bowman", "bowman", "bowman", "bowman", "bowman", "bowman"],
    waves: [["bowman", "bowman", "bowman"], ["bowman", "bowman", "bowman"], ["bowman", "bowman"]],
    unitUp: { bowman: 2 }, items: ["banner", "cuirass"], plan: "assault",
  },
  cleric_wall: {
    tier: 3, gear: { weapon: 0, armour: 3, charm: 0 },
    field: ["knight", "knight", "healer", "healer", "healer", "healer"],
    waves: [["footman", "healer", "healer"], ["footman", "healer"], ["footman"]],
    unitUp: { healer: 2, knight: 1 }, items: ["mender", "standard"], plan: "assault",
  },
  cleric_pure_stall: {
    tier: 3, gear: { weapon: 0, armour: 3, charm: 0 },
    field: ["knight", "healer", "healer", "healer", "healer", "healer"],
    waves: [["healer", "healer", "healer"], ["healer", "healer"], ["footman"]],
    unitUp: { healer: 2, knight: 1 }, captain: { idx: 0, item: "heart" },
    items: ["mender", "standard"], plan: "assault",
  },
  raider_rush: {
    tier: 3, gear: { weapon: 3, armour: 2, charm: 0 },
    field: ["raider", "raider", "raider", "raider", "raider", "raider"],
    waves: [["raider", "raider", "raider"], ["raider", "raider"], ["raider"]],
    unitUp: { raider: 2 }, items: ["banner", "boots"], plan: "siege",
  },
  mage_splash: {
    tier: 3, gear: { weapon: 3, armour: 2, charm: 0 },
    field: ["mage", "mage", "mage", "mage", "mage", "mage"],
    waves: [["mage", "mage", "mage"], ["mage", "mage"], ["mage"]],
    unitUp: { mage: 2 }, items: ["banner", "pipe"], plan: "assault",
  },
  sniper_squad: {
    tier: 3, gear: { weapon: 3, armour: 1, charm: 0 },
    field: ["sniper", "sniper", "sniper", "sniper", "sniper", "sniper"],
    waves: [["sniper", "sniper"], ["sniper"], ["footman"]],
    unitUp: { sniper: 2 }, items: ["banner", "boots"], plan: "assault",
  },
  knight_heavy: {
    tier: 3, gear: { weapon: 3, armour: 3, charm: 0 },
    field: ["knight", "knight", "knight", "knight", "knight", "knight"],
    waves: [["knight", "knight"], ["knight"], ["footman"]],
    unitUp: { knight: 2 }, items: ["mender", "boots"], plan: "assault",
  },
  ram_siege: {
    tier: 3, gear: { weapon: 1, armour: 2, charm: 0 },
    field: ["ram", "ram", "ram", "ram", "footman", "footman"],
    waves: [["footman", "footman", "ram"], ["footman", "footman"], ["footman"]],
    unitUp: { ram: 2, footman: 1 }, items: ["banner", "standard"], plan: "siege",
  },
  catapult_artillery: {
    tier: 3, gear: { weapon: 1, armour: 2, charm: 0 },
    field: ["catapult", "catapult", "catapult", "catapult", "footman", "footman"],
    waves: [["footman", "footman", "catapult"], ["footman", "footman"], ["footman"]],
    unitUp: { catapult: 2, footman: 1 }, items: ["standard", "cuirass"], plan: "siege",
  },
  cart_bomb: {
    tier: 3, gear: { weapon: 0, armour: 1, charm: 0 },
    field: ["cart", "cart", "cart", "cart", "cart", "footman"],
    waves: [["cart", "cart", "footman"], ["cart", "footman"], ["footman"]],
    unitUp: { cart: 2 }, items: ["banner", "standard"], plan: "siege",
  },
  balanced_classic: {
    tier: 3, gear: { weapon: 3, armour: 3, charm: 0 },
    field: ["knight", "knight", "footman", "bowman", "sniper", "healer"],
    waves: [["footman", "bowman", "healer"], ["footman", "bowman"], ["footman"]],
    unitUp: { knight: 1, bowman: 1, healer: 1 }, items: ["banner", "standard"], plan: "assault",
  },
  tank_healer_deathball: {
    tier: 3, gear: { weapon: 2, armour: 3, charm: 0 },
    field: ["knight", "knight", "knight", "healer", "healer", "healer"],
    waves: [["knight", "healer", "healer"], ["knight", "healer"], ["footman"]],
    unitUp: { knight: 2, healer: 2 }, items: ["mender", "standard"], plan: "assault",
  },
  mage_peel: {
    tier: 3, gear: { weapon: 3, armour: 2, charm: 0 },
    field: ["footman", "footman", "footman", "mage", "mage", "mage"],
    waves: [["footman", "mage", "mage"], ["footman", "mage"], ["footman"]],
    unitUp: { footman: 2, mage: 2 }, items: ["banner", "pipe"], plan: "assault",
  },
  siege_push: {
    tier: 3, gear: { weapon: 2, armour: 2, charm: 0 },
    field: ["knight", "knight", "ram", "ram", "catapult", "catapult"],
    waves: [["footman", "footman", "ram"], ["footman", "footman"], ["footman"]],
    unitUp: { ram: 2, catapult: 1 }, items: ["banner", "standard"], plan: "siege",
  },
  hero_hypercarry: {
    tier: 2, gear: { weapon: 0, armour: 0, charm: 1 },
    field: ["footman", "footman"],
    waves: [],
    unitUp: {}, items: ["daedalus", "heart", "vanguard", "fang", "boots"], plan: "hunt",
  },
  captain_carry: {
    tier: 3, gear: { weapon: 3, armour: 3, charm: 0 },
    field: ["knight", "knight", "healer", "healer", "sniper", "sniper"],
    waves: [["footman", "healer"], ["footman"], ["footman"]],
    unitUp: { knight: 2, healer: 1 }, captain: { idx: 0, item: "daedalus" },
    items: ["vanguard", "boots"], plan: "assault",
  },
  captain_aura_split: {
    tier: 3, gear: { weapon: 2, armour: 3, charm: 0 },
    field: ["knight", "knight", "footman", "healer", "healer", "bowman"],
    waves: [["footman", "healer"], ["footman", "bowman"], ["footman"]],
    unitUp: { knight: 1, healer: 2 }, captain: { idx: 0, item: "standard" },
    items: ["banner", "cuirass", "mender"], plan: "assault",
  },
};

const SUPPORT_HEROES = [
  { id: "war_tactician", cls: "warrior", branch: 2, role: "support" },
  { id: "war_vanguard",  cls: "warrior", branch: 0, role: "support" },
  { id: "sha_totemic",   cls: "shaman",  branch: 1, role: "support" },
  { id: "sha_ancestral", cls: "shaman",  branch: 2, role: "support" },
  { id: "mag_arcane",    cls: "mage",    branch: 2, role: "support" },
  { id: "mag_frost",     cls: "mage",    branch: 1, role: "amp" },
  { id: "arc_marksman",  cls: "archer",  branch: 0, role: "amp" },
  { id: "sha_storm",     cls: "shaman",  branch: 0, role: "amp" },
  { id: "rog_venom",     cls: "rogue",   branch: 1, role: "amp" },
  { id: "war_berserker", cls: "warrior", branch: 1, role: "carry" },
  { id: "rog_duelist",   cls: "rogue",   branch: 2, role: "carry" },
  { id: "mag_pyro",      cls: "mage",    branch: 0, role: "carry" },
];

const SUPPORT_COMPS = [
  "footman_swarm", "tank_healer_deathball", "bowman_mass", "mage_splash",
  "raider_rush", "knight_heavy", "ram_siege", "cart_bomb",
];

const AURA_CONFIGS = [
  { id: "none",             heroItems: [],                                             capItem: null },
  { id: "banner",           heroItems: ["banner"],                                     capItem: null },
  { id: "standard",         heroItems: ["standard"],                                   capItem: null },
  { id: "cuirass",          heroItems: ["cuirass"],                                    capItem: null },
  { id: "mender",           heroItems: ["mender"],                                     capItem: null },
  { id: "pipe",             heroItems: ["pipe"],                                       capItem: null },
  { id: "off_trio",         heroItems: ["banner", "cuirass", "corruptorb"],            capItem: null },
  { id: "def_trio",         heroItems: ["standard", "mender", "pipe"],                 capItem: null },
  { id: "full_5_auras",     heroItems: ["banner", "standard", "cuirass", "mender", "pipe"], capItem: null },
  { id: "cap_standard",     heroItems: [],                                             capItem: "standard" },
  { id: "cap_cuirass",      heroItems: [],                                             capItem: "cuirass" },
  { id: "cap_mender",       heroItems: [],                                             capItem: "mender" },
  { id: "split_hero_cap",   heroItems: ["banner", "cuirass", "mender"],                capItem: "standard" },
  { id: "hero_non_aura_eq", heroItems: ["vanguard", "broadsword"],                     capItem: null },
];

const MERC_IDS = ["troll", "orcs", "centaur", "elves", "ogre", "necro", "warhost"];

// Helper script injected into the VM inside each worker thread
const VM_HELPERS = `
globalThis.COMP_FLAGS = ${JSON.stringify(LIVE_FLAGS)};

// Legal skill tree builder that maxes a specific branch (including T3 synergy, T3b side talent, and T4 ultimate)
globalThis.buildTreeFor = function (cls, mainIdx, lvl) {
  const tr = emptyTree();
  const L = Math.min(lvl, MAX_HERO_LVL_V4);
  const bk = TREE_BKEY[mainIdx];
  const alt = TREE_BKEY[(mainIdx + 1) % 3];
  TREE_NAME_CLS = cls;
  if (treeCanLearnBase(tr, L)) tr.base++;
  // Spend 10 pts in main tree: T1(2), T2(3), T2b(2), T3(2), T3b(1) -> T4(1)
  const seq = [
    [bk, 0], [bk, 0], [bk, 1], [bk, 1], [bk, 1], [bk, 2], [bk, 2],
    [bk, 3], [bk, 3], [bk, 4], [bk, 5],
    [bk, 0], [bk, 0], [bk, 1],
    [alt, 0], [alt, 0], [alt, 1], [alt, 1], [alt, 2], [alt, 2], [alt, 3],
  ];
  for (const [b, i] of seq) {
    if (treeCanLearn(tr, b, i, L)) tr[b][i]++;
  }
  while (treeCanLearnBase(tr, L)) tr.base++;
  return tr;
};

// Build a strictly equal-gold-budgeted focal plan from an archetype spec
globalThis.buildArchPlan = function ({ spec, uid, i, ids, L, dayNo, lvl, budget, clsOverride, branchOverride, itemsOverride, capItemOverride }) {
  const zone = zoneFor(L.castles[i], L.N, L.castles, L.v2);
  const cls = clsOverride || ["warrior", "shaman", "mage", "archer", "rogue"][(i + dayNo) % 5];
  const base = lordBotPlan({ uid, cls, i, ids, L, zone, dayNo, lvl, v2: true, v3: true, fair: true, pick: true, ranks: {}, sup: true, defV2: true, zv: true });

  let gold = budget;
  let spent = 0;
  const spend = c => {
    if (c <= 0) return true;
    if (gold >= c) { gold -= c; spent += c; return true; }
    return false;
  };

  // 1. Castle tier
  let castleTier = 1;
  const wantTier = Math.min(3, spec.tier || 1);
  while (castleTier < wantTier) {
    const cost = CASTLE_TIERS[castleTier].cost;
    if (!spend(cost)) break;
    castleTier++;
  }
  const wavesOpen = Math.min(WAVE_COUNT, castleTier);

  // 2. Armoury gear (respecting castle tier gates)
  const gear = { weapon: 0, armour: 0, charm: 0 };
  for (const slot of ["weapon", "armour", "charm"]) {
    const want = (spec.gear && spec.gear[slot]) || 0;
    for (let g = 0; g < want; g++) {
      if (UPGRADE_NEEDS[slot][g] > castleTier) break;
      if (!spend(GEAR[slot][g].cost)) break;
      gear[slot] = g + 1;
    }
  }

  // 3. Field units (up to FIELD_MAX = 6)
  const fieldTypes = [];
  for (const t of (spec.field || []).slice(0, FIELD_MAX)) {
    if (!UNITS[t] || (UNIT_TIER[t] || 1) > castleTier) continue;
    if (spend(UNITS[t].cost)) fieldTypes.push(t);
  }

  // 4. Unit-type upgrades (T1/T2)
  const unitUp = {};
  for (const [t, wantLv] of Object.entries(spec.unitUp || {})) {
    for (let lv = 1; lv <= Math.min(2, wantLv); lv++) {
      const def = unitUpDef(t, lv);
      if (!def || def.tier > castleTier) break;
      if (!spend(def.cost)) break;
      unitUp[t] = lv;
    }
  }

  // 5. Hero items (and optional Captain item)
  const items = [];
  const wantItems = itemsOverride !== undefined ? itemsOverride : (spec.items || []);
  for (const k of wantItems) {
    if (items.length >= ITEM_SLOTS || !ITEMS[k] || items.includes(k)) continue;
    const cost = itemsOverride !== undefined ? 0 : itemCost(k); // paired aura trials bypass budget trimming
    if (spend(cost)) items.push(k);
  }

  let capIdx = spec.captain ? spec.captain.idx : -1;
  let capItem = capItemOverride !== undefined ? capItemOverride : (spec.captain ? spec.captain.item : null);
  if (capItem && itemsOverride === undefined) {
    if (!spend(itemCost(capItem))) capItem = null;
  }
  // If paired test wants a captain item on an archetype without a captain, promote the first non-engine unit
  if (capItem && capIdx < 0) {
    capIdx = fieldTypes.findIndex(t => !UNITS[t].engine);
  }

  // 6. Wave units (up to wavesOpen waves, 3 units each; free wave Footman is added by battle.js/waves)
  const waves = [];
  for (let w = 0; w < wavesOpen; w++) {
    const wUnits = [];
    const wantW = (spec.waves && spec.waves[w]) || [];
    for (const t of wantW.slice(0, WAVE_SLOTS)) {
      if (!UNITS[t] || (UNIT_TIER[t] || 1) > castleTier) continue;
      if (spend(UNITS[t].cost)) wUnits.push({ type: t, lvl: 1, hp: 1 });
    }
    waves.push({ when: w === 0 ? "enemy_hero" : w === 1 ? "castle_hit" : "timer", at: 40 + w * 20, order: "default", units: wUnits });
  }

  // Place hero + field units in valid front deployment tiles
  const sp = armySpots(L.castles[i], L.N);
  const frontTiles = [...zone].map(k => k.split(",").map(Number)).filter(([r, c]) => !(r === L.castles[i][0] && c === L.castles[i][1]));
  const heroPos = sp.champ;
  const used = new Set([heroPos.join(","), L.castles[i].join(",")]);
  const spots = sp.units.concat(frontTiles).filter(([r, c]) => {
    const k = r + "," + c;
    if (used.has(k) || !zone.has(k)) return false;
    used.add(k);
    return true;
  });

  const pieces = [{ kind: "champ", r: heroPos[0], c: heroPos[1], job: "front" }];
  fieldTypes.forEach((t, idx) => {
    const [r, c] = spots[idx] || heroPos;
    const isCap = idx === capIdx && !UNITS[t].engine;
    pieces.push({
      kind: "unit", type: t, lvl: 1, hp: 1, r, c, job: "front",
      ...(isCap ? { captain: true, ...(capItem ? { item: capItem } : {}) } : {}),
    });
  });

  const tree = branchOverride != null ? buildTreeFor(cls, branchOverride, lvl) : autoTree(lvl, 1000 + i * 31 + dayNo, cls, i);
  const plan = Object.assign(base, {
    pid: uid, name: uid, color: SEAT_COLORS[i % SEAT_COLORS.length], castle: L.castles[i],
    cls, level: lvl, castleTier, gear, unitUp, items, pieces, waves, tree,
    armyPlan: spec.plan || "assault", frontPlan: spec.plan || "assault",
    fallback: "none", temper: "steady", pacts: [], hostile: [], betray: {},
    ...COMP_FLAGS,
  });
  return { plan, spent, leftover: gold };
};

globalThis.makeBotField = function (gameSeed, dayNo, lvl, nLords, skipSeat) {
  const L = seatLayout(nLords, true);
  const ids = Array.from({ length: nLords }, (_, k) => "p" + k);
  const clsList = ["warrior", "shaman", "mage", "archer", "rogue"];
  const plans = ids.map((uid, i) => {
    if (i === skipSeat) return null;
    const cls = clsList[(gameSeed + i) % clsList.length];
    const zone = zoneFor(L.castles[i], L.N, L.castles, L.v2);
    const p = lordBotPlan({ uid, cls, i, ids, L, zone, dayNo, lvl, v2: true, v3: true, fair: true, pick: true, ranks: {}, sup: true, defV2: true, zv: true });
    return Object.assign(p, {
      pid: uid, name: uid, color: SEAT_COLORS[i % SEAT_COLORS.length], castle: L.castles[i],
      level: lvl, pacts: [], hostile: [], betray: {}, ...COMP_FLAGS,
    });
  });
  return { L, ids, plans };
};

globalThis.extractMetrics = function (res, pid) {
  const r = res.results.find(x => x.pid === pid);
  const ents = res.tel.ents || [];
  const hero = ents.find(e => e.kind === "champ" && e.pid === pid) || {};
  const myUnits = ents.filter(e => e.pid === pid && (e.kind === "unit" || e.kind === "summon"));
  const unitDmg = myUnits.reduce((s, e) => s + (e.dealt || 0), 0);
  const heroDmg = hero.dealt || 0;
  const totalDmg = heroDmg + unitDmg;
  const castleDmg = (hero.toCastle || 0) + myUnits.reduce((s, e) => s + (e.toCastle || 0), 0);
  const healTotal = ents.filter(e => e.pid === pid).reduce((s, e) => s + (e.healed || 0), 0);
  const enemyFalls = res.results.filter(x => x.pid !== pid && x.fellAt != null).map(x => x.fellAt);
  const firstFall = enemyFalls.length ? Math.min(...enemyFalls) : res.duration;
  return {
    win: r.place === 1 ? 1 : 0,
    top3: r.place <= 3 ? 1 : 0,
    place: r.place,
    pts: r.points,
    surv: r.fellAt == null ? 1 : 0,
    kills: r.kills || 0,
    heroDeaths: hero.deaths || 0,
    dur: res.duration,
    sd: res.duration >= SD_AT ? 1 : 0,
    timeout: res.duration >= TMAX ? 1 : 0,
    heroShare: totalDmg > 0 ? heroDmg / totalDmg : 0,
    castleDmg,
    healTotal,
    firstFall,
  };
};
`;

function aggMetrics(rows) {
  const n = rows.length || 1;
  const sum = k => rows.reduce((s, r) => s + (r[k] || 0), 0);
  const ptsMean = sum("pts") / n;
  const ptsVar = rows.reduce((s, r) => s + (r.pts - ptsMean) ** 2, 0) / n;
  return {
    n: rows.length,
    win: +(sum("win") / n * 100).toFixed(1),
    top3: +(sum("top3") / n * 100).toFixed(1),
    pts: +ptsMean.toFixed(2),
    se: +(Math.sqrt(ptsVar / n)).toFixed(2),
    place: +(sum("place") / n).toFixed(2),
    surv: +(sum("surv") / n * 100).toFixed(1),
    dur: +(sum("dur") / n).toFixed(0),
    sd: +(sum("sd") / n * 100).toFixed(1),
    timeout: +(sum("timeout") / n * 100).toFixed(1),
    heroShare: +(sum("heroShare") / n * 100).toFixed(0),
    castleDmg: Math.round(sum("castleDmg") / n),
    heal: Math.round(sum("healTotal") / n),
  };
}

function aggDelta(baseRows, testRows) {
  const n = baseRows.length || 1;
  let dWin = 0, dTop3 = 0, dPts = 0, dPtsSq = 0, dPlace = 0, dSurv = 0, dDur = 0, dSd = 0;
  for (let i = 0; i < baseRows.length; i++) {
    const b = baseRows[i], t = testRows[i], dp = t.pts - b.pts;
    dWin += t.win - b.win;
    dTop3 += t.top3 - b.top3;
    dPts += dp;
    dPtsSq += dp * dp;
    dPlace += b.place - t.place;
    dSurv += t.surv - b.surv;
    dDur += t.dur - b.dur;
    dSd += t.sd - b.sd;
  }
  const m = dPts / n;
  const se = Math.sqrt(Math.max(0, dPtsSq / n - m * m) / n);
  return {
    n: baseRows.length,
    dWin: +(dWin / n * 100).toFixed(1),
    dTop3: +(dTop3 / n * 100).toFixed(1),
    dPts: +m.toFixed(2),
    se: +se.toFixed(2),
    dPlace: +(dPlace / n).toFixed(2),
    dSurv: +(dSurv / n * 100).toFixed(1),
    dDur: +(dDur / n).toFixed(1),
    dSd: +(dSd / n * 100).toFixed(1),
  };
}

function runWorkerTask(task, sim) {

  if (task.kind === "archetype") {
    const { archId, spec, dayNo, lvl, budget, trials, seedBase } = task;
    const rows = [];
    let spentSample = 0;
    for (let k = 0; k < trials; k++) {
      const seat = k % 8;
      const gSeed = seedBase + k * 41;
      const cls = ["warrior", "shaman", "mage", "archer", "rogue"][k % 5];
      const out = sim.run(`(() => {
        const { L, ids, plans } = makeBotField(${gSeed}, ${dayNo}, ${lvl}, 8, ${seat});
        const built = buildArchPlan({ spec: ${JSON.stringify(spec)}, uid: ids[${seat}], i: ${seat}, ids, L, dayNo: ${dayNo}, lvl: ${lvl}, budget: ${budget}, clsOverride: ${JSON.stringify(cls)} });
        plans[${seat}] = built.plan;
        const res = runBattle(plans, ${91000 + gSeed}, { N: L.N, fast: true, ultV2: true, balV2: true, balV3: true, fairV1: true, pickV1: true, balV4: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: ${dayNo} });
        return { m: extractMetrics(res, ids[${seat}]), spent: built.spent };
      })()`);
      rows.push(out.m);
      spentSample = out.spent;
    }
    return { kind: task.kind, archId, dayNo, spent: spentSample, rows };
  }

  if (task.kind === "meta_ffa") {
    const { archIds, specs, trials, seedBase } = task;
    const byArch = Object.fromEntries(archIds.map(id => [id, []]));
    for (let k = 0; k < trials; k++) {
      const gSeed = seedBase + k * 53;
      const out = sim.run(`(() => {
        const L = seatLayout(8, true);
        const ids = Array.from({ length: 8 }, (_, i) => "p" + i);
        const archIds = ${JSON.stringify(archIds)};
        const specs = ${JSON.stringify(specs)};
        const clsList = ["warrior", "shaman", "mage", "archer", "rogue"];
        const plans = ids.map((uid, i) => {
          const aid = archIds[(i + ${k}) % archIds.length];
          const cls = clsList[(i + ${k} * 3) % clsList.length];
          return buildArchPlan({ spec: specs[aid], uid, i, ids, L, dayNo: 6, lvl: 18, budget: ${DAY6_BUDGET}, clsOverride: cls }).plan;
        });
        const res = runBattle(plans, ${120000 + gSeed}, { N: L.N, fast: true, ultV2: true, balV2: true, balV3: true, fairV1: true, pickV1: true, balV4: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: 6 });
        return ids.map((uid, i) => ({ aid: archIds[(i + ${k}) % archIds.length], m: extractMetrics(res, uid) }));
      })()`);
      out.forEach(x => byArch[x.aid].push(x.m));
    }
    return { kind: task.kind, byArch };
  }

  if (task.kind === "support") {
    const { hero, compId, spec, trials, seedBase } = task;
    const rows = [];
    for (let k = 0; k < trials; k++) {
      const seat = k % 8;
      const gSeed = seedBase + k * 47;
      const out = sim.run(`(() => {
        const { L, ids, plans } = makeBotField(${gSeed}, 6, 18, 8, ${seat});
        const built = buildArchPlan({ spec: ${JSON.stringify(spec)}, uid: ids[${seat}], i: ${seat}, ids, L, dayNo: 6, lvl: 18, budget: ${DAY6_BUDGET}, clsOverride: ${JSON.stringify(hero.cls)}, branchOverride: ${hero.branch} });
        plans[${seat}] = built.plan;
        const res = runBattle(plans, ${200000 + gSeed}, { N: L.N, fast: true, ultV2: true, balV2: true, balV3: true, fairV1: true, pickV1: true, balV4: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: 6 });
        return extractMetrics(res, ids[${seat}]);
      })()`);
      rows.push(out);
    }
    return { kind: task.kind, heroId: hero.id, compId, rows };
  }

  if (task.kind === "aura_pair") {
    const { compId, spec, hero, configs, trials, seedBase } = task;
    const baseRows = [];
    const testByCfg = Object.fromEntries(configs.map(c => [c.id, []]));
    for (let k = 0; k < trials; k++) {
      const seat = k % 8;
      const gSeed = seedBase + k * 59;
      const cls = hero ? hero.cls : ["warrior", "shaman", "mage", "archer", "rogue"][k % 5];
      const br = hero ? hero.branch : null;
      const resMap = sim.run(`(() => {
        const out = {};
        const cfgs = ${JSON.stringify(configs)};
        const field = makeBotField(${gSeed}, 6, 18, 8, ${seat});
        const basePlansJson = JSON.stringify(field.plans);
        for (const cfg of cfgs) {
          const plans = JSON.parse(basePlansJson);
          const built = buildArchPlan({
            spec: ${JSON.stringify(spec)}, uid: field.ids[${seat}], i: ${seat}, ids: field.ids, L: field.L, dayNo: 6, lvl: 18, budget: ${DAY6_BUDGET},
            clsOverride: ${JSON.stringify(cls)}, branchOverride: ${br === null ? "null" : br},
            itemsOverride: cfg.heroItems, capItemOverride: cfg.capItem,
          });
          plans[${seat}] = built.plan;
          const res = runBattle(plans, ${300000 + gSeed}, { N: field.L.N, fast: true, ultV2: true, balV2: true, balV3: true, fairV1: true, pickV1: true, balV4: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: 6 });
          out[cfg.id] = extractMetrics(res, field.ids[${seat}]);
        }
        return out;
      })()`);
      baseRows.push(resMap.none);
      for (const cfg of configs) testByCfg[cfg.id].push(resMap[cfg.id]);
    }
    return { kind: task.kind, compId, heroId: hero ? hero.id : "mixed", baseRows, testByCfg };
  }

  if (task.kind === "merc_pair") {
    const { mercId, profile, trials, seedBase } = task;
    const baseRows = [];
    const testRows = [];
    for (let k = 0; k < trials; k++) {
      const seat = k % 8;
      const gSeed = seedBase + k * 67;
      const pair = sim.run(`(() => {
        const field = makeBotField(${gSeed}, 6, 18, 8, ${seat});
        const basePlansJson = JSON.stringify(field.plans);
        const runOne = withMerc => {
          const plans = JSON.parse(basePlansJson);
          const built = buildArchPlan({
            spec: ${JSON.stringify(profile.spec)}, uid: field.ids[${seat}], i: ${seat}, ids: field.ids, L: field.L, dayNo: 6, lvl: 18, budget: ${DAY6_BUDGET},
            clsOverride: ${JSON.stringify(profile.cls)}, branchOverride: ${profile.branch},
            itemsOverride: ${JSON.stringify(profile.items)}, capItemOverride: null,
          });
          const p = built.plan;
          if (withMerc) {
            const m = MERCS[${JSON.stringify(mercId)}];
            const used = new Set(p.pieces.map(pc => pc.r + "," + pc.c));
            const sp = mercSpots(p.castle, field.L.N, used);
            m.units.forEach((type, idx) => {
              const q = sp[idx % Math.max(1, sp.length)] || p.castle;
              p.pieces.push({ kind: "unit", type, lvl: 1, hp: 1, r: q[0], c: q[1], merc: ${JSON.stringify(mercId)}, job: "front" });
            });
          }
          plans[${seat}] = p;
          const res = runBattle(plans, ${400000 + gSeed}, { N: field.L.N, fast: true, ultV2: true, balV2: true, balV3: true, fairV1: true, pickV1: true, balV4: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: 6 });
          return extractMetrics(res, field.ids[${seat}]);
        };
        return { base: runOne(false), test: runOne(true) };
      })()`);
      baseRows.push(pair.base);
      testRows.push(pair.test);
    }
    return { kind: task.kind, mercId, profileId: profile.id, baseRows, testRows };
  }

  throw new Error("Unknown task kind: " + task.kind);
}

// Persistent worker pool: loads the sim VM once per CPU core and processes tasks over message passing
async function runPool(tasks) {
  const nWorkers = Math.min(tasks.length, Math.max(1, os.cpus().length - 1));
  const results = new Array(tasks.length);
  let next = 0;
  await Promise.all(Array.from({ length: nWorkers }, () => new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { persistent: true } });
    let curIdx = -1;
    const sendNext = () => {
      if (next >= tasks.length) {
        w.postMessage({ quit: true });
        return;
      }
      curIdx = next++;
      w.postMessage({ task: tasks[curIdx] });
    };
    w.on("message", msg => {
      results[curIdx] = msg;
      sendNext();
    });
    w.on("error", reject);
    w.on("exit", code => {
      if (code !== 0) reject(new Error(`Worker exited with ${code}`));
      else resolve();
    });
    sendNext();
  })));
  return results;
}

if (!isMainThread) {
  const sim = loadSim();
  sim.run(VM_HELPERS);
  if (workerData && workerData.persistent) {
    parentPort.on("message", msg => {
      if (msg.quit) process.exit(0);
      parentPort.postMessage(runWorkerTask(msg.task, sim));
    });
  } else {
    parentPort.postMessage(runWorkerTask(workerData, sim));
  }
} else {
  const suite = process.argv[2] || "all";
  const overrideN = +process.argv[3] || 0;
  const t0 = performance.now();
  const report = {};

  const runSuites = suite === "all" ? ["archetypes", "support", "auras", "mercs"] : [suite];

  if (runSuites.includes("archetypes")) {
    const nArch = overrideN || 120;
    const tasks = [];
    let sIdx = 1;
    for (const [archId, spec] of Object.entries(ARCHETYPES_DAY4)) {
      tasks.push({ kind: "archetype", archId, spec, dayNo: 4, lvl: 11, budget: DAY4_BUDGET, trials: nArch, seedBase: 1000 + sIdx++ * 500 });
    }
    for (const [archId, spec] of Object.entries(ARCHETYPES_DAY6)) {
      tasks.push({ kind: "archetype", archId, spec, dayNo: 6, lvl: 18, budget: DAY6_BUDGET, trials: nArch, seedBase: 1000 + sIdx++ * 500 });
    }
    console.error(`[Suite A] Running ${tasks.length} archetype benchmarks (${nArch} battles each)...`);
    const res = await runPool(tasks);
    const d4 = res.filter(r => r.dayNo === 4).map(r => ({ id: r.archId, spent: r.spent, ...aggMetrics(r.rows) })).sort((a, b) => b.pts - a.pts);
    const d6 = res.filter(r => r.dayNo === 6).map(r => ({ id: r.archId, spent: r.spent, ...aggMetrics(r.rows) })).sort((a, b) => b.pts - a.pts);

    // Head-to-head Meta FFA of Top 8 Day 6 archetypes
    const top8 = d6.slice(0, 8).map(x => x.id);
    const ffaN = overrideN || 160;
    const ffaSpecs = Object.fromEntries(top8.map(id => [id, ARCHETYPES_DAY6[id]]));
    const chunks = Math.min(8, Math.max(1, os.cpus().length - 1));
    const ffaTasks = Array.from({ length: chunks }, (_, c) => ({
      kind: "meta_ffa", archIds: top8, specs: ffaSpecs,
      trials: Math.ceil(ffaN / chunks), seedBase: 50000 + c * 1000,
    }));
    console.error(`[Suite A-FFA] Running Top-8 Meta FFA (${ffaN} battles)...`);
    const ffaRes = await runPool(ffaTasks);
    const mergedFfa = Object.fromEntries(top8.map(id => [id, []]));
    ffaRes.forEach(r => top8.forEach(id => mergedFfa[id].push(...r.byArch[id])));
    const metaFfa = top8.map(id => ({ id, ...aggMetrics(mergedFfa[id]) })).sort((a, b) => b.pts - a.pts);

    report.archetypes = { day4: d4, day6: d6, metaFfa };
  }

  if (runSuites.includes("support")) {
    const nSup = overrideN || 48;
    const tasks = [];
    let sIdx = 1;
    for (const hero of SUPPORT_HEROES) {
      for (const compId of SUPPORT_COMPS) {
        tasks.push({
          kind: "support", hero, compId, spec: ARCHETYPES_DAY6[compId],
          trials: nSup, seedBase: 70000 + sIdx++ * 200,
        });
      }
    }
    console.error(`[Suite B] Running ${tasks.length} Support Hero x Comp matchups (${nSup} battles each)...`);
    const res = await runPool(tasks);
    const byHero = {};
    const matrix = [];
    for (const r of res) {
      const m = aggMetrics(r.rows);
      matrix.push({ hero: r.heroId, comp: r.compId, ...m });
      (byHero[r.heroId] = byHero[r.heroId] || []).push(...r.rows);
    }
    const heroSummary = Object.entries(byHero).map(([id, rows]) => ({
      id, role: SUPPORT_HEROES.find(h => h.id === id).role, ...aggMetrics(rows),
    })).sort((a, b) => b.pts - a.pts);
    matrix.sort((a, b) => b.pts - a.pts);
    report.support = { heroSummary, topCombos: matrix.slice(0, 15), bottomCombos: matrix.slice(-15).reverse(), allMatrix: matrix };
  }

  if (runSuites.includes("auras")) {
    const nAura = overrideN || 16;
    const targets = [
      { compId: "footman_swarm", hero: { id: "war_tactician", cls: "warrior", branch: 2 } },
      { compId: "tank_healer_deathball", hero: { id: "sha_totemic", cls: "shaman", branch: 1 } },
      { compId: "balanced_classic", hero: null },
    ];
    // Split each target into 3 chunks so all CPU cores stay busy
    const chunksPerTarget = 3;
    const tasks = [];
    targets.forEach((t, idx) => {
      const baseChunk = Math.floor(nAura / chunksPerTarget);
      let rem = nAura % chunksPerTarget;
      for (let c = 0; c < chunksPerTarget; c++) {
        const tr = baseChunk + (rem-- > 0 ? 1 : 0);
        if (tr <= 0) continue;
        tasks.push({
          kind: "aura_pair", compId: t.compId, spec: ARCHETYPES_DAY6[t.compId],
          hero: t.hero, configs: AURA_CONFIGS, trials: tr, seedBase: 90000 + idx * 10000 + c * 1000,
        });
      }
    });
    console.error(`[Suite C] Running paired Aura & Captain lab (${targets.length} comps x ${AURA_CONFIGS.length} configs x ${nAura} trials)...`);
    const rawRes = await runPool(tasks);
    const mergedMap = {};
    for (const r of rawRes) {
      const k = r.compId + "|" + r.heroId;
      if (!mergedMap[k]) {
        mergedMap[k] = { compId: r.compId, heroId: r.heroId, baseRows: [], testByCfg: Object.fromEntries(AURA_CONFIGS.map(c => [c.id, []])) };
      }
      mergedMap[k].baseRows.push(...r.baseRows);
      for (const c of AURA_CONFIGS) mergedMap[k].testByCfg[c.id].push(...r.testByCfg[c.id]);
    }
    const res = Object.values(mergedMap);
    const sim = loadSim();
    const cfgCost = cfg => {
      let c = 0;
      for (const k of cfg.heroItems) c += sim.run(`itemCost(${JSON.stringify(k)})`);
      if (cfg.capItem) c += sim.run(`itemCost(${JSON.stringify(cfg.capItem)})`);
      return c;
    };
    const costs = Object.fromEntries(AURA_CONFIGS.map(c => [c.id, cfgCost(c)]));
    report.auras = res.map(r => ({
      comp: r.compId,
      hero: r.heroId,
      baseline: aggMetrics(r.baseRows),
      deltas: AURA_CONFIGS.filter(c => c.id !== "none").map(c => {
        const d = aggDelta(r.baseRows, r.testByCfg[c.id]);
        const cost = costs[c.id] || 1;
        return { id: c.id, cost, ptsPer100g: +(d.dPts / cost * 100).toFixed(3), ...d };
      }).sort((a, b) => b.dPts - a.dPts),
    }));
  }

  if (runSuites.includes("mercs")) {
    const nMerc = overrideN || 64;
    const profiles = [
      { id: "tactician_auras", cls: "warrior", branch: 2, spec: ARCHETYPES_DAY6.balanced_classic, items: ["banner", "standard", "cuirass"] },
      { id: "totemic_auras",   cls: "shaman",  branch: 1, spec: ARCHETYPES_DAY6.tank_healer_deathball, items: ["standard", "mender", "cuirass"] },
      { id: "duelist_carry",   cls: "rogue",   branch: 2, spec: ARCHETYPES_DAY6.balanced_classic, items: ["daedalus", "fang", "vanguard"] },
    ];
    const tasks = [];
    let sIdx = 1;
    for (const profile of profiles) {
      for (const mercId of MERC_IDS) {
        tasks.push({ kind: "merc_pair", mercId, profile, trials: nMerc, seedBase: 110000 + sIdx++ * 500 });
      }
    }
    console.error(`[Suite D] Running Day 6 Mercenary x Support/Aura synergy lab (${tasks.length} pairs x ${nMerc} trials)...`);
    const res = await runPool(tasks);
    report.mercs = res.map(r => ({
      profile: r.profileId,
      merc: r.mercId,
      ...aggDelta(r.baseRows, r.testRows),
    })).sort((a, b) => b.dPts - a.dPts);
  }

  report.elapsedSec = +((performance.now() - t0) / 1000).toFixed(1);
  console.log(JSON.stringify(report, null, 2));
}

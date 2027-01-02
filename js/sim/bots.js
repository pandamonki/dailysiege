// Rival AI personalities, auto skill ranks and bot items

const RIVAL_AI = {
  p1: { stance: "aggressive", offers: { you: { gold: 0 } }, terms: { you: { mode: "accept" } } },
  p2: { stance: "skirmish", offers: { p3: { gold: 0 } }, terms: { you: { mode: "betray", bmode: "base" } } },
  p3: { stance: "aggressive", offers: { p2: { gold: 0, rigged: true } }, terms: { you: { mode: "accept" } } },
  p4: { stance: "cautious", hostile: ["p5"], offers: { you: { gold: 0, rigged: true } }, terms: { you: { mode: "accept" } } },
  p5: { stance: "aggressive", hostile: ["you"], terms: { you: { mode: "refuse" } } },
  p6: { stance: "cautious", offers: { p7: { gold: 0 } }, terms: { you: { mode: "accept" } } },
  p7: { stance: "skirmish", offers: { p6: { gold: 0 } }, terms: { you: { mode: "betray", bmode: "hero" } } },
};

function autoRanks(lvl, seed) {
  const r = { a1: 0, a2: 0, a3: 0, ult: 0, a4: 0 }, order = ["a1", "a2", "a3"].sort((a, b) => hash(seed, a.charCodeAt(1)) - hash(seed, b.charCodeAt(1)));
  for (let p = 0; p < lvl; p++) {
    if (canRankAt("ult", r.ult, lvl)) { r.ult++; continue; }
    const ks = order.filter(k => canRankAt(k, r[k], lvl)).sort((x, y) => r[x] - r[y]);
    if (ks.length) r[ks[0]]++; else if (canRankAt("a4", r.a4, lvl)) r.a4++;
  }
  return r;
}

// A bot's skill-tree build (heroes from HERO_V3_FROM): the base skill, one main tree filled to its ultimate (the 12th point), then, by seed, either depth (more of the main tree) or breadth (a second tree).
// Roughly a third of builds take a side talent on the way. The same seed, level and class always give the same build.
function autoTree(lvl, seed, cls, slot) { // slot: the bot's place in the roster; it rotates the main tree so lords in one game spread across all three
  const tr = emptyTree(), main = (Math.floor(hash(seed, 3, 91) * 3) + (slot || 0)) % 3, other = (main + 1 + Math.floor(hash(seed, 4, 91) * 2)) % 3, depth = hash(seed, 5, 91) < .5, sides = hash(seed, 6, 91) < .34;
  // the base skill first (it opens the branches), then ten points in the main tree and its ultimate as the 12th point
  const seq = [[0, 0], [0, 0], [0, 1], [0, 1], [0, 1], [0, 0], [0, 1], [0, 3], [0, 3], [0, sides ? 4 : 0], [0, 5]];
  if (depth) seq.push([0, 0], [0, 0], [1, 0], [1, 0], [1, 1], [1, 1]); else seq.push([1, 0], [1, 0], [1, 1], [1, 1], [1, 1], [1, 0]);
  seq.push([0, 2], [0, 2], [0, 4], [1, 3], [1, 1], [1, 0], [1, 3], [1, 2], [1, 4]);
  const bk = [main, other], L = Math.min(lvl, MAX_HERO_LVL_V4);
  TREE_NAME_CLS = cls || "warrior";
  if (treeCanLearnBase(tr, L)) tr.base++;
  seq.forEach(([w, i]) => { if (treeCanLearn(tr, TREE_BKEY[bk[w]], i, L)) tr[TREE_BKEY[bk[w]]][i]++; });
  [1, 2].forEach(() => { if (treeCanLearnBase(tr, L)) tr.base++; }); // spare points deepen the base skill
  return tr;
}

const BOT_ITEM_POOL = [
  "sandals", "whetstone", "jerkin", "buckler", "herbs", "boots", "gauntlets", "gloves", "salve", "elixir", "wardhood", "ringprot",
  "frostdagger", "venomorb", "fireorb", "corruptorb", "broadsword", "hauberk", "sparkstone", "hpring", "scroll", "crystalys", "fang", "talisman",
  "thornmail", "evasion", "warblade", "vanguard", "wardcloak", "net", "antimagic", "maelstrom", "mender", "banner", "standard", "pipe",
  "mkb", "stormedge", "basher", "shiva", "heart", "mirrorshield", "daedalus", "cuirass", "chronorelic",
];
// Class-matched preferred items and units (70/30 smart-mix: bots mostly buy synergistic gear and troops while keeping variety).
const BOT_CLASS_ITEMS = {
  warrior:     ["buckler", "jerkin", "whetstone", "gauntlets", "herbs", "wardhood", "hauberk", "hpring", "fang", "broadsword", "talisman", "vanguard", "thornmail", "standard", "banner", "warblade", "antimagic", "heart", "cuirass", "shiva", "mirrorshield", "basher"],
  shaman:      ["herbs", "jerkin", "boots", "gloves", "wardhood", "ringprot", "hpring", "hauberk", "frostdagger", "corruptorb", "fireorb", "mender", "pipe", "standard", "wardcloak", "antimagic", "maelstrom", "chronorelic", "cuirass", "shiva", "heart"],
  rogue:       ["whetstone", "gauntlets", "gloves", "boots", "sparkstone", "elixir", "crystalys", "fang", "broadsword", "venomorb", "corruptorb", "evasion", "warblade", "maelstrom", "antimagic", "daedalus", "stormedge", "mkb", "basher"],
  mage:        ["boots", "sandals", "jerkin", "salve", "wardhood", "sparkstone", "gloves", "frostdagger", "fireorb", "corruptorb", "hpring", "talisman", "wardcloak", "pipe", "maelstrom", "net", "antimagic", "chronorelic", "shiva", "mirrorshield", "stormedge"],
  archer:      ["whetstone", "gauntlets", "gloves", "boots", "sparkstone", "elixir", "crystalys", "broadsword", "frostdagger", "corruptorb", "fireorb", "warblade", "maelstrom", "evasion", "net", "daedalus", "stormedge", "mkb", "basher"],
  paladin:     ["buckler", "jerkin", "herbs", "gauntlets", "wardhood", "ringprot", "hauberk", "hpring", "talisman", "broadsword", "vanguard", "mender", "standard", "banner", "pipe", "thornmail", "wardcloak", "cuirass", "heart", "mirrorshield", "shiva"],
  necromancer: ["herbs", "jerkin", "boots", "salve", "sparkstone", "hpring", "venomorb", "corruptorb", "fireorb", "hauberk", "wardcloak", "pipe", "mender", "antimagic", "maelstrom", "chronorelic", "shiva", "heart", "mirrorshield"],
};
const BOT_CLASS_UNITS = {
  warrior:     ["footman", "healer", "knight", "raider", "bowman"],
  shaman:      ["footman", "bowman", "knight", "mage", "healer"],
  rogue:       ["footman", "raider", "knight", "sniper", "bowman"],
  mage:        ["footman", "knight", "healer", "mage", "bowman"],
  archer:      ["footman", "knight", "bowman", "sniper", "healer"],
  paladin:     ["footman", "knight", "healer", "raider", "bowman"],
  necromancer: ["footman", "knight", "mage", "healer", "bowman"],
};
const BOT_CAPTAIN_ITEMS = ["banner", "standard", "mender", "pipe", "cuirass", "hauberk", "fang", "hpring", "fireorb", "corruptorb", "frostdagger", "wardhood", "gauntlets", "buckler"];
const BOT_BLOCK_ITEMS = ["buckler", "ringprot", "vanguard"];
// a bot's items follow the 4-tier week curve: T1 on day 1, T2 from day 2, T3 from day 4, T4 from day 6
const botItemTier = dayNo => dayNo >= 6 ? 4 : dayNo >= 4 ? 3 : dayNo >= 2 ? 2 : 1;
const botItemPool = dayNo => BOT_ITEM_POOL.filter(k => ITEMS[k] && (ITEMS[k].tier || 1) <= botItemTier(dayNo));
function botItems(i, dayNo) { const P = botItemPool(dayNo), n = Math.floor(hash(i, 6, 31) * 4), out = []; for (let j = 0; j < n; j++) { const k = P[Math.floor(hash(i, j + 1, 32) * P.length)]; if (!out.includes(k)) out.push(k); } return out; }

// ----- Bot lords: seats in a real game that play themselves -----
// A host can fill empty seats with bots. A bot is an ordinary registered lord with { bot: true } on its public profile.
// It has no account and saves no orders: every day its orders are worked out here from nothing but who it is, where its
// castle stands and what day it is, so the server and every phone get exactly the same ones. They grow more capable as the week goes on.
const BOT_LORD_NAMES = ["Ser Gareth", "Lady Maren", "Baron Voss", "Dame Agnes", "Lord Corvin", "Ser Tamsin", "Count Rurik", "Lady Hild", "Baron Thale", "Ser Odric", "Dame Brynn", "Lord Bramwell"]; // nicknames, 16 characters at most
const BOT_LORD_BANNERS = [{ pat: "halves", c2: "#ecdcb4", em: "crown" }, { pat: "stripe", c2: "#1e140c", em: "skull" }, { pat: "cross", c2: "#ecdcb4", em: "star" }, { pat: "chevron", c2: "#e2b33c", em: "sun" }, { pat: "quarters", c2: "#ecdcb4", em: "none" }, { pat: "solid", c2: "#ecdcb4", em: "moon" }, { pat: "stripe", c2: "#e2b33c", em: "tower" }];
const BOT_TAUNTS_TV = ["GG", "Ez.", "GG EZ", "Get gud.", "Too easy.", "Better luck next time.", "Sit down.", "Gracias, GG."], BOT_TAUNTS_TE = ["Pwnd!", "Noob.", "Ez.", "Get gud.", "Get rekt!", "L + ratio", "Sit down.", "Next!"];
const BOT_STANCES = ["aggressive", "skirmish", "cautious", "aggressive"];
const botSeed = uid => { let h = 7; for (let k = 0; k < uid.length; k++) h = (h * 31 + uid.charCodeAt(k)) % 99991; return h; };

// How a bot fights (battles from 12 Nov 2026): one of five styles, fixed for the war by its seed, using the same combat groups a player sets.
// Each style gives its hero, melee soldiers, ranged soldiers and healers their priorities, plus a reach and a way of marching.
const BOT_STYLES = [
  { name: "hunter",   heading: "hero",   gprio: { hero: ["hero", "ranged", "melee"], melee: ["ranged", "hero", "melee"], ranged: ["hero", "melee", "ranged"], heal: ["hero", "lowhp", "any"] } },
  { name: "brawler",  heading: "castle", gprio: { hero: ["melee", "hero", "ranged"], melee: ["melee", "ranged", "hero"], ranged: ["ranged", "melee", "hero"], heal: ["melee", "wounded", "any"] } },
  { name: "sniper",   heading: "castle", gprio: { hero: ["ranged", "hero", "healer"], melee: ["ranged", "healer", "any"], ranged: ["hero", "ranged", "healer"], heal: ["hero", "wounded", "ranged"] } },
  { name: "assassin", heading: "castle", gprio: { hero: ["healer", "hero", "lowhp"], melee: ["healer", "ranged", "lowhp"], ranged: ["healer", "hero", "lowhp"], heal: ["hero", "lowhp", "any"] } },
  { name: "balanced", heading: "castle", gprio: { hero: ["hero", "ranged", "melee"], melee: ["melee", "ranged", "hero"], ranged: ["hero", "ranged", "melee"], heal: ["hero", "wounded", "any"] } },
];
const BOT_WAVES = { hunter: [["enemy_hero", 0, "hero"], ["hero_dies", 0, "default"], ["timer", 180, "hero"]], brawler: [["castle_hit", 0, "default"], ["timer", 120, "castle"], ["army_dead", 0, "castle"]], sniper: [["ult", 0, "default"], ["castle_low", 0, "nearest"], ["timer", 210, "default"]], assassin: [["enemy_hero", 0, "hero"], ["timer", 90, "castle"], ["hero_dies", 0, "default"]], balanced: [["castle_hit", 0, "default"], ["hero_dies", 0, "default"], ["timer", 240, "castle"]] };
// a bot keeps some of its soldiers back in the garrison, more as the week goes on: up to 3 a wave, filled wave by wave
// sup (supply rules from SUPPLY_V2_FROM): a bot unlocks waves as a player would, Wave 1 on day 2, Wave 2 on day 4 and Wave 3 on day 6, and fills only those
const botWavesOpen = dayNo => (dayNo >= 6 ? 3 : dayNo >= 4 ? 2 : dayNo >= 2 ? 1 : 0);
const botWaves = (seed, kinds, dayNo, sup, extra = 0, lvlUp = 0) => { const st = BOT_STYLES[(seed >> 1) % BOT_STYLES.length].name, n = Math.max(0, Math.min(sup ? WAVE_SLOTS * botWavesOpen(dayNo) : GARRISON_SOLDIERS, Math.floor(dayNo * 1.5) + extra)), ulvl = Math.min(3, 1 + Math.floor((dayNo - 1) / 2) + lvlUp); // extra, lvlUp: a bot's build trades reinforcements and training against items and defences
  return BOT_WAVES[st].slice(0, sup ? botWavesOpen(dayNo) : WAVE_COUNT).map(([when, at, order], i) => ({ when, at: at || 60, order, units: [...Array(Math.max(0, Math.min(WAVE_SLOTS, n - i * WAVE_SLOTS)))].map((_, k) => ({ type: kinds[Math.floor(hash(seed, i * 3 + k, 41 + dayNo) * kinds.length)], lvl: ulvl, id: null, hp: 1 })) })); };
const botCombat = seed => { const st = BOT_STYLES[(seed >> 1) % BOT_STYLES.length]; return { gprio: cleanGprio(st.gprio), heading: st.heading }; };

// One bot lord's orders for one day. uid: its seat id; cls: its hero; i: its place in the roster (its castle is L.castles[i]);
// ids: everyone in the roster, in order; L: the seat layout; zone: the tiles it may deploy on; dayNo: 1 to 7; lvl: its hero's level that day.
// Pick-your-targets bots (PICK_V1): up to three lords a day, chosen by the bot's fighting style from the board going into the day.
// ranks: { uid: place } (empty on day 1); near: rivals nearest first. The same inputs always give the same picks.
function botPicks(uid, seed, near, ranks) {
  const st = BOT_STYLES[(seed >> 1) % BOT_STYLES.length].name, my = ranks && ranks[uid];
  if (!my) return near.slice(0, st === "brawler" ? 3 : 2);
  const at = r => Object.keys(ranks).find(q => ranks[q] === r && q !== uid) || null, above = k => my - k >= 1 ? at(my - k) : at(my + k), top = my === 1 ? at(2) : at(1);
  const want = { hunter: [top, above(1), near[0]], brawler: [near[0], near[1], above(1)], sniper: [above(1), above(2), near[0]], assassin: ["@weakcastle", above(1), near[0]], balanced: [above(1), near[0], top] }[st] || [above(1), near[0]];
  return want.concat(near).filter((q, k, a) => q && q !== uid && (near.includes(q) || !!PICK_ROLES[q]) && a.indexOf(q) === k).slice(0, PICK_MAX);
}
// How a bot spends its gold (from TRAPS_V2_FROM): one of four builds, so a game mixes lords who go heavy on soldiers, on hero items, on defences, or a bit of each.
// Gold spent on one is gold not spent on the others: a fortress fields fewer soldiers and items, a warband more soldiers but few defences, a champion more items.
const BOT_BUILDS = {
  warband:  { units: 1,  items: -1, traps: d => d >= 3 ? 1 : 0,             towers: () => 0,                         walls: () => 0 },
  fortress: { units: -2, items: -1, traps: d => Math.min(TRAP_CAP, d - 1),   towers: d => d >= 4 ? 2 : d >= 2 ? 1 : 0, walls: d => Math.min(4, d) },
  champion: { units: -1, items: 2,  traps: d => d >= 4 ? 1 : 0,             towers: () => 0,                         walls: () => 0 },
  mixed:    { units: -1, items: 0,  traps: d => Math.min(2, Math.floor(d / 2)), towers: d => d >= 3 ? 1 : 0,       walls: d => d >= 2 ? 2 : 0 },
};
const BOT_ORDERS = { warband: ["slayer", "none"], fortress: ["conquest", "castle"], champion: ["hunt", "herodies"], mixed: ["siege", "siege"] }; // orders v2: each build's army plan and fall-back condition
const BOT_BUILD_KEYS = ["warband", "fortress", "champion", "mixed"];
const botBuild = (slot, offset) => BOT_BUILD_KEYS[((slot || 0) + (offset || 0)) % 4]; // by seat, turned by a number fixed for the game, so every game has each build about equally often
const botArmy = (B, dayNo) => ({ waves: B.units * 2, lvl: B.units > 0 && dayNo >= 3 ? 1 : 0 }); // a warband sends more and better-trained reinforcements; the others fewer
const botItemsN = (seed, n, dayNo) => { const P = botItemPool(dayNo), out = []; for (let j = 0; out.length < n && j < 40; j++) { const k = P[Math.floor(hash(seed, j + 1, 32) * P.length)]; if (!out.includes(k)) out.push(k); } return out; };
// a tower's stage by day: an Archer Tower Lv1, Lv2 once the castle reaches the tier for it (day 3), and one of the five level 3 towers from day 5
const botTowerKey = (seed, k, dayNo, tier) => { if (dayNo < 3 || tier < TOWER_UP.tower.tier) return "tower"; if (dayNo < 5 || tier < TOWER_UP.tower2.tier) return "tower2"; const to = TOWER_UP.tower2.to; return to[Math.floor(hash(seed, k, 63) * to.length)]; };
// A bot's defences for a day, placed on the way in from the middle: a wall line across the approach with a gap in it, a trap in the gap and more just behind,
// and towers beside the castle facing out. taken: tiles already used (it adds its own). The same inputs always give the same pieces.
function botDefencePieces({ seed, build, dayNo, me, N, zone, taken, tier, lords }) { // lords: how many castles, for where the trees stand
  const B = BOT_BUILDS[build] || BOT_BUILDS.mixed, out = [], ctr = (N - 1) / 2, dy = ctr - me[0], dx = ctr - me[1], len = hyp(dx, dy) || 1, uy = dy / len, ux = dx / len, py = -ux, px = uy;
  const at = (d, o) => [Math.round(me[0] + uy * d + py * o), Math.round(me[1] + ux * d + px * o)];
  const free = ([r, c]) => zone.has(`${r},${c}`) && !taken.has(`${r},${c}`) && !(lords && treeTile(r, c, lords, N)), use = ([r, c], pc) => { taken.add(`${r},${c}`); out.push({ ...pc, r, c }); };
  const nw = B.walls(dayNo), dir = Math.abs(dy) >= Math.abs(dx) ? "h" : "v";
  [[3, -1], [3, 1], [3, -2], [3, 2]].slice(0, nw).forEach(([d, o]) => { const t = at(d, o); if (free(t)) use(t, { kind: "wall", dir }); });
  const nt = B.traps(dayNo), kinds = dayNo >= 5 ? ["spike", "bomb", "blade", "snare", "sand"] : dayNo >= 3 ? ["spike", "snare", "blade"] : ["spike", "snare"];
  [[3, 0], [2, 0], [4, 0], [2, 1], [2, -1], [4, 1]].filter(t => free(at(...t))).slice(0, nt).forEach(([d, o], k) => use(at(d, o), { kind: "trap", type: k === 0 && nw ? "spike" : kinds[Math.floor(hash(seed, k, 71 + dayNo) * kinds.length)] }));
  const nT = B.towers(dayNo);
  [[1, 1], [1, -1], [2, 2], [2, -2], [1, 2], [1, -2]].filter(t => free(at(...t))).slice(0, nT).forEach(([d, o], k) => use(at(d, o), { kind: "trap", type: "tower", tk: botTowerKey(seed, k, dayNo, tier) }));
  return out;
}
// A bot lord's castle tier by day: tier 1 for the first two days, tier 2 on day 3, and tier 3 from day 4, so it can field tier 3 soldiers (knights, snipers, siege engines) for the rest of the week.
const botTier = dayNo => dayNo >= 4 ? 3 : dayNo >= 3 ? 2 : 1;
// zones v1: each build's Front plan (a bot's shape, below, decides how many soldiers it keeps in the Guard)
const BOT_ZONES = { warband: { front: "assault" }, fortress: { front: "assault", hill: true }, champion: { front: "hunt" }, mixed: { front: "siege" } };
const BOT_TEMPER = { aggressive: "reckless", skirmish: "steady", cautious: "wary" };
// zones v1: how a bot shapes its army, fixed for the war by its seed, so a war mixes lords who send everything at their target with lords
// who keep some at home. jobs: where each soldier stands, in order. Waves always join the Front. The hero always leads the Front.
const BOT_SHAPES = [
  { name: "spearhead", jobs: ["front", "front", "front", "front", "front"] },
  { name: "anchored", jobs: ["front", "front", "guard", "front", "front"] },
  { name: "turtle", jobs: ["front", "guard", "front", "guard", "front"] },
];
const botShape = uid => BOT_SHAPES[Math.floor(hash(botSeed(uid), 9, 57) * BOT_SHAPES.length)];
// Gold-budgeted bot progression: simulates day 1..dayNo using the exact same gold income, costs, caps and castle-tier gates as a human player.
function botBudgetBuild({ seed, cls = "warrior", build, dayNo, sup, defV2, defenceSlots = Infinity, wallSlots = Infinity, econ = null }) {
  const startMul = (econ && econ.startMul) || 1, baseMul = (econ && econ.baseMul) || 1;
  let gold = startMul === 1 ? START_GOLD : Math.round(START_GOLD * startMul), tier = 1, wavesOpen = 1, wallsCount = 0, capItem = null;
  const gear = { weapon: 0, armour: 0, charm: 0 }, defences = { traps: 0, tower: 0 }, unitUp = {};
  const items = [], fieldUnits = [], waveUnits = [], traps = [], towers = [];
  const prefItems = BOT_CLASS_ITEMS[cls] || BOT_CLASS_ITEMS.warrior;
  const prefUnits = BOT_CLASS_UNITS[cls] || BOT_CLASS_UNITS.warrior;
  const hasDefenceSlot = () => wallsCount + traps.length + towers.length < defenceSlots;
  const spend = cost => (cost > 0 && gold >= cost ? (gold -= cost, true) : false);
  const pick = (arr, s1, s2) => arr[Math.floor(hash(seed, s1, s2) * arr.length)];
  const smartPick = (pool, pref, s1, s2) => {
    const good = pool.filter(k => pref.includes(k));
    const use = good.length && hash(seed, s1, s2 + 50) < .7 ? good : pool;
    return pick(use, s1, s2);
  };
  let step = 0;

  const buyCastle = () => {
    if (tier >= 3) return false;
    const cost = CASTLE_TIERS[tier].cost;
    if (spend(cost)) { tier++; wavesOpen = Math.min(WAVE_COUNT, tier); return true; }
    return false;
  };
  const slotSum = list => list.reduce((n, u) => n + ((UNITS[u.type] && UNITS[u.type].slots) || 1), 0);
  const buyFieldUnit = d => {
    const cap = sup ? FIELD_MAX : 8, used = slotSum(fieldUnits);
    if (used >= cap) return false;
    const kinds = UTYPES.filter(k => !UNITS[k].cool && (UNIT_TIER[k] || 1) <= tier && used + (UNITS[k].slots || 1) <= cap);
    const engPool = ENGINES.filter(k => (UNIT_TIER[k] || 1) <= tier && used + (UNITS[k].slots || 1) <= cap);
    const haveEng = fieldUnits.filter(u => UNITS[u.type].engine).length;
    const wantEng = engPool.length && ((d >= 6 && haveEng < 2 && build !== "fortress") || (d >= 4 && haveEng < 1));
    const pool = (wantEng ? engPool : kinds).filter(k => UNITS[k].cost <= gold);
    if (!pool.length) return false;
    const type = wantEng ? pick(pool, ++step, 11 + d) : smartPick(pool, prefUnits, ++step, 11 + d);
    if (!spend(UNITS[type].cost)) return false;
    fieldUnits.push({ type, lvl: 1 });
    return true;
  };
  const buyWaveUnlock = () => false; // waves unlock free with each castle tier
  const buyWaveUnit = d => {
    const cap = sup ? wavesOpen * WAVE_SLOTS : GARRISON_SOLDIERS, used = slotSum(waveUnits);
    if (used >= cap) return false;
    const kinds = UTYPES.filter(k => !UNITS[k].cool && !UNITS[k].engine && (UNIT_TIER[k] || 1) <= tier && UNITS[k].cost <= gold && used + (UNITS[k].slots || 1) <= cap);
    if (!kinds.length) return false;
    const type = smartPick(kinds, prefUnits, ++step, 41 + d);
    if (!spend(UNITS[type].cost)) return false;
    waveUnits.push({ type, lvl: 1 });
    return true;
  };
  const trainUnit = () => {
    const cnt = {};
    fieldUnits.concat(waveUnits).forEach(u => { cnt[u.type] = (cnt[u.type] || 0) + 1; });
    const cand = Object.keys(cnt).map(k => { const cur = unitUpTier(unitUp, k), def = cur < 2 ? unitUpDef(k, cur + 1) : null; return def && tier >= def.tier && def.cost <= gold ? { k, cur, def, n: cnt[k] } : null; }).filter(Boolean);
    if (!cand.length) return false;
    cand.sort((a, b) => (b.n - a.n) || (a.cur - b.cur) || (a.k < b.k ? -1 : 1));
    const best = cand[0];
    if (!spend(best.def.cost)) return false;
    unitUp[best.k] = best.cur + 1;
    return true;
  };
  const buyGear = k => {
    const lv = gear[k], list = GEAR[k];
    if (lv >= list.length || tier < UPGRADE_NEEDS[k][lv]) return false;
    if (!spend(list[lv].cost)) return false;
    gear[k]++;
    return true;
  };
  const buyDef = k => {
    const lv = defences[k], list = DEFENCES[k];
    if (lv >= list.length || tier < UPGRADE_NEEDS[k][lv]) return false;
    if (!spend(list[lv].cost)) return false;
    defences[k]++;
    return true;
  };
  const buyItem = d => {
    if (items.length >= ITEM_SLOTS) return false;
    const hasBlock = items.some(x => BOT_BLOCK_ITEMS.includes(x)), hasDaed = items.includes("daedalus");
    const pool = botItemPool(d).filter(k => !items.includes(k) && !(hasBlock && BOT_BLOCK_ITEMS.includes(k)) && !(hasDaed && k === "crystalys") && itemCost(k) <= gold);
    if (!pool.length) return false;
    const k = smartPick(pool, prefItems, ++step, 32 + d);
    if (!spend(itemCost(k))) return false;
    items.push(k);
    return true;
  };
  const capEligible = u => u && UNITS[u.type] && !UNITS[u.type].engine && !UNITS[u.type].noCaptain;
  const buyCaptainItem = d => {
    if (d < 3 || capItem || !fieldUnits.some(capEligible)) return false;
    const pool = BOT_CAPTAIN_ITEMS.filter(k => ITEMS[k] && (ITEMS[k].tier || 1) <= botItemTier(d) && itemCost(k) <= gold && !(ITEMS[k].kind === "aura" && items.includes(k)));
    if (!pool.length) return false;
    const k = pick(pool, ++step, 83 + d);
    if (!spend(itemCost(k))) return false;
    capItem = k;
    return true;
  };
  const buyWall = () => {
    if (!defV2 || !hasDefenceSlot() || wallsCount >= wallSlots || wallsCount >= wallLimit(tier)) return false;
    if (!spend(WALL_COST)) return false;
    wallsCount++;
    return true;
  };
  const buyTrap = d => {
    if (!defV2 || !hasDefenceSlot() || traps.length >= TRAP_CAP) return false;
    const kinds = (d >= 5 ? ["spike", "bomb", "blade", "snare", "sand"] : d >= 3 ? ["spike", "snare", "blade"] : ["spike", "snare"]).filter(k => TRAPS[k].cost <= gold);
    if (!kinds.length) return false;
    const tk = traps.length === 0 && wallsCount > 0 && TRAPS.spike.cost <= gold ? "spike" : pick(kinds, ++step, 71 + d);
    if (!spend(TRAPS[tk].cost)) return false;
    traps.push(tk);
    return true;
  };
  const buyTower = () => {
    if (!defV2) return false;
    for (let i = 0; i < towers.length; i++) {
      const up = TOWER_UP[towers[i]];
      if (up && tier >= up.tier && spend(up.cost)) {
        towers[i] = up.to.length > 1 ? pick(up.to, i, 63) : up.to[0];
        return true;
      }
    }
    if (towers.length < TOWER_CAP && hasDefenceSlot() && spend(TRAPS.tower.cost)) {
      towers.push("tower");
      return true;
    }
    return false;
  };

  for (let d = 1; d <= dayNo; d++) {
    if (d > 1) gold += (baseMul === 1 ? baseIncome(d - 1) : Math.round(baseIncome(d - 1) * baseMul)) + CASTLE_INCOME[tier - 1] + 45; // real daily pay + earned castle tier income + modest battle spoils
    // Upgrade Castle -> Fortress from day 2, and -> Citadel from day 4 (significant 600g commitment)
    if (d >= 2 && tier === 1) buyCastle();
    if (d >= 4 && tier === 2) buyCastle();

    for (let turn = 0; turn < 24; turn++) {
      let did = false;
      // Ensure a baseline field force first
      if (fieldUnits.length < Math.min(sup ? FIELD_MAX : 4, d === 1 ? 2 : 4)) did = buyFieldUnit(d);
      if (!did && d >= 4 && !capItem && items.length >= 2) did = buyCaptainItem(d);
      if (!did) {
        if (build === "fortress") {
          did = (towers.length < (d >= 4 ? 2 : 1) && buyTower())
            || (wallsCount < Math.min(4, d) && buyWall())
            || (traps.length < Math.min(TRAP_CAP, d) && buyTrap(d))
            || (items.length < Math.min(3, Math.floor((d + 1) / 2)) && buyItem(d))
            || (towers.some(t => TOWER_UP[t] && tier >= TOWER_UP[t].tier) && buyTower())
            || (traps.length > 0 && buyDef("traps")) || buyDef("tower")
            || buyCaptainItem(d) || buyWaveUnit(d) || trainUnit()
            || buyGear("armour") || buyGear("weapon") || buyItem(d);
        } else if (build === "champion") {
          did = (items.length < Math.min(ITEM_SLOTS, Math.ceil(d * 1.0)) && buyItem(d))
            || buyGear("charm") || buyGear("weapon") || buyGear("armour")
            || buyCaptainItem(d) || trainUnit()
            || buyWaveUnit(d)
            || (traps.length < 1 && d >= 4 && buyTrap(d))
            || (traps.length > 0 && buyDef("traps")) || buyItem(d);
        } else if (build === "warband") {
          did = (items.length < Math.min(4, Math.ceil(d * .6)) && buyItem(d))
            || (waveUnits.length < Math.min(wavesOpen * WAVE_SLOTS, d + 1) && buyWaveUnit(d))
            || buyCaptainItem(d)
            || (gear.weapon < tier && buyGear("weapon"))
            || (gear.armour < tier && buyGear("armour"))
            || trainUnit()
            || buyWaveUnit(d) || (traps.length > 0 && buyDef("traps"))
            || (traps.length < 1 && d >= 3 && buyTrap(d));
        } else { // mixed
          did = (items.length < Math.min(5, Math.ceil(d * .75)) && buyItem(d))
            || (towers.length < (d >= 3 ? 1 : 0) && buyTower())
            || (wallsCount < (d >= 2 ? 2 : 0) && buyWall())
            || (traps.length < Math.min(2, Math.floor(d / 2)) && buyTrap(d))
            || buyCaptainItem(d) || buyWaveUnit(d) || trainUnit()
            || buyGear("weapon") || buyGear("armour") || buyGear("charm")
            || (traps.length > 0 && buyDef("traps")) || buyDef("tower");
        }
      }
      // Fallback: spend leftover gold cleanly on real upgrades
      if (!did) {
        did = buyFieldUnit(d) || buyCaptainItem(d) || trainUnit() || buyWaveUnlock() || buyWaveUnit(d)
          || buyItem(d) || buyGear("weapon") || buyGear("armour") || buyGear("charm")
          || (traps.length > 0 && buyDef("traps")) || buyDef("tower") || buyTower() || buyTrap(d) || buyWall();
      }
      if (!did) break;
    }
  }
  const capCand = fieldUnits.filter(capEligible).sort((a, b) => (UNITS[b.type].cost - UNITS[a.type].cost));
  if (capCand.length) { capCand[0].captain = true; if (capItem) capCand[0].item = capItem; }
  return { tier, gear, defences, unitUp, items, fieldUnits, waveUnits, wavesOpen, wallsCount, traps, towers, capItem, gold };
}

function botDefencePiecesFromBudget({ wallsCount, traps, towers, me, N, available, wallTiles, taken }) {
  const out = [], ctr = (N - 1) / 2, dy = ctr - me[0], dx = ctr - me[1], len = hyp(dx, dy) || 1, uy = dy / len, ux = dx / len, py = -ux, px = uy;
  const at = (d, o) => [Math.round(me[0] + uy * d + py * o), Math.round(me[1] + ux * d + px * o)];
  const place = (pieces, preferred, tiles) => {
    const candidates = preferred.map(([d, o]) => at(d, o).join(",")).concat([...tiles]);
    for (const pc of pieces) {
      const key = candidates.find(k => tiles.has(k) && !taken.has(k));
      if (!key) break;
      taken.add(key);
      const [r, c] = key.split(",").map(Number);
      out.push({ ...pc, r, c });
    }
  };
  const dir = Math.abs(dy) >= Math.abs(dx) ? "h" : "v";
  place(Array(wallsCount).fill({ kind: "wall", dir }), [[3, -1], [3, 1], [3, -2], [3, 2], [2, -2]], wallTiles);
  place(traps.map(type => ({ kind: "trap", type })), [[3, 0], [2, 0], [4, 0], [2, 1], [2, -1], [4, 1]], available);
  place(towers.map(tk => ({ kind: "trap", type: "tower", tk })), [[1, 1], [1, -1], [2, 2], [2, -2], [1, 2], [1, -2]], available);
  return out;
}

function lordBotPlan({ uid, cls, i, ids, L, zone, dayNo, lvl, v2, v3, fair, pick, ranks, sup, defV2, zv, mapId = "classic", econ = null, allyIds = null }) {
  const seed = botSeed(uid), me = L.castles[i], c = CLASSES[cls] || CLASSES.warrior, sp = armySpots(me, L.N, mapId);
  const picks = {}; c.abilities.forEach((a, j) => { picks[a.key] = a.choice[hash(seed, j, 77) > .5 ? 1 : 0][0]; });
  const rot = Math.floor(hash(seed, 5, 3) * PRIORITIES.length);
  const build = botBuild(i, botSeed(ids.join("|")) % 4);
  const taken = new Set([`${sp.champ[0]},${sp.champ[1]}`, `${me[0]},${me[1]}`]);
  const field = Array.from(zone).map(k => k.split(",").map(Number)).filter(([r, q]) => !taken.has(`${r},${q}`)).sort((a, b) => (hyp(a[0] - sp.champ[0], a[1] - sp.champ[1]) - hyp(b[0] - sp.champ[0], b[1] - sp.champ[1])) || (a[0] - b[0]) || (a[1] - b[1]));
  // Reserve the field army's room and leave a clear approach to the keep before spending on fortifications.
  const usable = defV2 ? field.filter(([r, q]) => !treeTile(r, q, ids.length, L.N, mapId, L.castles)) : [];
  const available = new Set(usable.map(t => t.join(",")));
  const centre = (L.N - 1) / 2, dy = centre - me[0], dx = centre - me[1];
  const wallTiles = new Set(usable.filter(([r, q]) => Math.abs((r - me[0]) * dx - (q - me[1]) * dy) >= Math.max(Math.abs(dx), Math.abs(dy))).map(t => t.join(",")));
  const bg = botBudgetBuild({ seed, cls, build, dayNo, sup: !!sup, defV2: !!defV2, defenceSlots: available.size - (sup ? FIELD_MAX : 8), wallSlots: wallTiles.size, econ });
  const tier = bg.tier;
  const spots = sp.units.filter(([r, q]) => zone.has(`${r},${q}`) && !taken.has(`${r},${q}`)).concat(field.filter(([r, q]) => !sp.units.some(([a, b]) => a === r && b === q)));
  const defs = defV2 ? botDefencePiecesFromBudget({ ...bg, me, N: L.N, available, wallTiles, taken }) : [];
  const spotsLeft = spots.filter(([r, q]) => !taken.has(`${r},${q}`));
  const pieces = [{ kind: "champ", r: sp.champ[0], c: sp.champ[1] }, ...defs];
  const BZ = zv ? BOT_ZONES[build] || BOT_ZONES.mixed : null, SH = zv ? botShape(uid) : null, used = new Set();
  const JOBS = SH ? SH.jobs : null;
  const spotFor = k => {
    const want = JOBS ? JOBS[k % JOBS.length] : null, i2 = spotsLeft.findIndex(([r, q], j) => !used.has(j) && (!want || zoneOfTile(me[0], me[1], r, q) === want)), j = i2 >= 0 ? i2 : spotsLeft.findIndex((_, j2) => !used.has(j2));
    if (j < 0) return null;
    used.add(j); return spotsLeft[j];
  };
  bg.fieldUnits.forEach((u, k) => { const at = spotFor(k); if (at) pieces.push({ kind: "unit", type: u.type, lvl: u.lvl, hp: 1, r: at[0], c: at[1], ...(u.captain ? { captain: true, ...(u.item ? { item: u.item } : {}) } : {}) }); });
  const stName = BOT_STYLES[(seed >> 1) % BOT_STYLES.length].name;
  const waves = BOT_WAVES[stName].slice(0, sup ? bg.wavesOpen : WAVE_COUNT).map(([when, at, order], wi) => ({ when, at: at || 60, order, units: bg.waveUnits.slice(wi * WAVE_SLOTS, (wi + 1) * WAVE_SLOTS).map(u => ({ type: u.type, lvl: u.lvl, id: null, hp: 1 })) }));
  const allySet = allyIds && allyIds.length ? new Set(allyIds) : null;
  const near = ids.map((id, k) => ({ id, d: id === uid ? 1e9 : hyp(L.castles[k][0] - me[0], L.castles[k][1] - me[1]) })).filter(x => x.id !== uid && (!allySet || !allySet.has(x.id))).sort((a, b) => fair || pick ? (Math.round(a.d * 1e6) - Math.round(b.d * 1e6)) || (hash(seed, botSeed(a.id), dayNo) - hash(seed, botSeed(b.id), dayNo)) || (a.id < b.id ? -1 : 1) : (a.d - b.d) || (a.id < b.id ? -1 : 1)).map(x => x.id);
  const botLane = mapId === "twosides" ? (me[0] < L.N * 0.35 ? "top" : me[0] > L.N * 0.65 ? "bot" : "mid") : null;
  const out = { cls, sealed: true, ...(v3 ? { ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, tree: autoTree(lvl, seed, cls, i) } : { ranks: autoRanks(lvl, seed) }), picks, triggers: { a1: TRIGGERS[1], a2: TRIGGERS[2], a3: TRIGGERS[0], ult: TRIGGERS[1] },
    gear: bg.gear, defences: bg.defences, unitUp: bg.unitUp,
    items: bg.items, build: defV2 ? build : undefined, armyPlan: BOT_ORDERS[build][0], fallback: BOT_ORDERS[build][1], castleTier: tier, stance: BOT_STANCES[seed % BOT_STANCES.length], prio: PRIORITIES.slice(rot).concat(PRIORITIES.slice(0, rot)), rules: [{ if: IFS[0], then: THENS[0] }],
    pieces, targets: pick ? (BZ && BZ.hill ? ["@hill", ...botPicks(uid, seed, near, ranks)].slice(0, PICK_MAX) : botPicks(uid, seed, near, ranks)) : near, tmode: "list", heading: "near", offers: {}, replies: {}, terms: {}, bids: {}, pacts: [], hostile: [], betray: {}, bot: true, ...(v2 ? { ...botCombat(seed), waves } : {}),
    ...(botLane ? { lane: botLane } : {}),
    ...(BZ ? { front: BZ.front, temper: BOT_TEMPER[BOT_STANCES[seed % BOT_STANCES.length]] || "steady" } : {}) };
  return out;
}

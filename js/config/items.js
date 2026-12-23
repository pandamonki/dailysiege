// Gear, castle defences and shop items

const GEAR = {
  weapon: [{ name: "Iron Blade", cost: 60, desc: "All soldiers +15% attack" }, { name: "Steel Blade", cost: 120, desc: "All soldiers +30% attack" }, { name: "Runed Blade", cost: 200, desc: "Soldiers gain 45% attack and 10% lifesteal. Stacks with their own lifesteal." }],
  armour: [{ name: "Padded Coat", cost: 60, desc: "All soldiers +15% health" }, { name: "Chainmail", cost: 120, desc: "All soldiers +30% health, 10% less damage taken" }, { name: "Plate Armour", cost: 200, desc: "All soldiers +45% health, 20% less damage taken" }],
  charm:  [{ name: "Hare's Foot", cost: 50, desc: "Your hero moves 15% faster." }, { name: "Sage's Amulet", cost: 110, desc: "Your hero moves 15% faster and ability cooldowns are 20% shorter." }, { name: "Phoenix Feather", cost: 180, desc: "Your hero moves 15% faster, ability cooldowns are 20% shorter and respawn time is halved." }],
};
const GEAR_SLOTS = [["weapon", "Weapon"], ["armour", "Armour"], ["charm", "Charm"]];
const DEFENCES = {
  walls: [{ name: "Stone Walls", cost: 100, desc: "+25% castle health" }, { name: "Bastions", cost: 180, desc: "+50% castle health" }],
  tower: [{ name: "Arrow Slits", cost: 90, desc: "Castle shoots 50% harder" }, { name: "Ballista", cost: 170, desc: "Castle shoots twice as hard, and further" }],
};

const ITEM_SLOTS = 6;
const RAPIER_SEEK_R = 3, RAPIER_PICKUP_R = .8;
const ITEM_MULT = [1, 1.4, 1.8]; // shop price by item tier: everything is always on sale, higher tiers just cost more
let ITEM_COST_V2_FROM = "2026-12-18"; const itemCostV2For = d => String(d) >= ITEM_COST_V2_FROM;
const itemCostV2Now = day => { if (day) return itemCostV2For(day); try { if (typeof isLive === "function" && isLive() && typeof liveClock === "function") return itemCostV2For(liveClock().planDay); } catch (e) {} return true; };
const shopPrice = (k, adjusted = true) => { const it = ITEMS[k], base = it.fixed ? it.cost : Math.round(it.cost * ITEM_MULT[it.tier - 1] / 5) * 5; return adjusted ? Math.round(base * 1.3 / 5) * 5 : base; };
const itemCost = (k, day) => shopPrice(k, itemCostV2Now(day));
const ownsHeroItem = (state, k) => state.items.includes(k) || state.rapierPack === k;
// Shared by battle, replay and settlement. Use shop prices, independent of the device clock and purchase history.
function rapierInventory(items, holding, rapierPack = null) {
  const valid = k => typeof k === "string" && Object.hasOwn(ITEMS, k);
  const out = (Array.isArray(items) ? items.filter(valid) : []).slice(0, ITEM_SLOTS), slot = out.indexOf("rapier");
  if (!valid(rapierPack) || rapierPack === "rapier" || out.includes(rapierPack)) rapierPack = null;
  if (holding && slot < 0) {
    if (out.length < ITEM_SLOTS) out.push("rapier");
    else {
      let cheapest = 0;
      for (let i = 1; i < out.length; i++) if (shopPrice(out[i]) < shopPrice(out[cheapest])) cheapest = i;
      rapierPack = out[cheapest];
      out[cheapest] = "rapier";
    }
  } else if (!holding && slot >= 0) {
    if (rapierPack) out[slot] = rapierPack;
    else out.splice(slot, 1);
    rapierPack = null;
  }
  if (rapierPack && out.length < ITEM_SLOTS) { out.push(rapierPack); rapierPack = null; }
  return { items: out, rapierPack: holding ? rapierPack : null };
}
const ITEMS = {
  // cheap starter items: small bonuses at small prices, so a hero can carry three by day 2
  whetstone:   { name: "Whetstone",          g: "▲", col: "#b8b8c0", cost: 35,  tier: 1, kind: "passive", desc: "+7% attack damage." },
  jerkin:      { name: "Leather Jerkin",     g: "▣", col: "#a8783c", cost: 35,  tier: 1, kind: "passive", desc: "+6% health." },
  sandals:     { name: "Swift Sandals",      g: "›", col: "#7ac0a0", cost: 30,  tier: 1, kind: "passive", desc: "+6% move speed." },
  buckler:     { name: "Iron Buckler",       g: "◍", col: "#9aa8b8", cost: 40,  tier: 1, kind: "passive", desc: "Take 4% less damage from everything." },
  herbs:       { name: "Mending Herbs",      g: "❦", col: "#6ac86a", cost: 50,  tier: 1, kind: "passive", desc: "Regenerate 0.6% of your health every second." },
  boots:       { name: "Boots of Speed",     g: "»", col: "#5aa0d8", cost: 80,  tier: 1, kind: "passive", desc: "+10% move speed. Catch the fleeing, or run from the strong." },
  gauntlets:   { name: "Gauntlets of Power", g: "✊", col: "#c9962f", cost: 100, tier: 1, kind: "passive", desc: "+15% attack damage." },
  ringprot:    { name: "Ring of Protection", g: "◎", col: "#8aa0b8", cost: 90,  tier: 1, kind: "passive", desc: "Take 8% less damage from everything." },
  salve:       { name: "Healing Salve",      g: "✚", col: "#58b85c", cost: 60,  tier: 1, kind: "use", cd: 45, desc: "Below half health: heals 35% of your health." },
  elixir:      { name: "Elixir of Fury",     g: "☄", col: "#d8503a", cost: 60,  tier: 1, kind: "use", cd: 30, desc: "When you engage a foe: +25% attack speed for 8s." },
  net:         { name: "Snare Net",          g: "#", col: "#c9a46a", cost: 70,  tier: 1, kind: "use", cd: 25, desc: "Roots the nearest enemy hero within 4 tiles for 2.5s." },
  frostdagger: { name: "Orb of Frost",       g: "❄", col: "#8fd3ff", cost: 110, tier: 2, kind: "passive", orb: 1, desc: "A frost orb circles you. Your attacks chill the target, slowing it by 30% for 1.5s." },
  venomorb:    { name: "Orb of Poison",      g: "☠", col: "#7ab83a", cost: 110, tier: 2, kind: "passive", orb: 1, desc: "A green poison orb circles you. Your attacks poison for 7 damage per second for 3s." },
  fireorb:     { name: "Orb of Fire",        g: "♨", col: "#ff7a2a", cost: 130, tier: 2, kind: "passive", orb: 1, desc: "A blazing orb circles you. Your attacks explode: 35% of the damage splashes onto foes within 1.3 tiles of the target." },
  corruptorb:  { name: "Orb of Corruption",  g: "☯", col: "#b050e0", cost: 130, tier: 2, kind: "passive", orb: 1, desc: "A dark orb circles you. Your attacks corrupt the target: it takes 15% more damage from everyone for 3s." },
  evasion:     { name: "Talisman of Evasion", g: "≋", col: "#d8e8a0", cost: 110, tier: 2, kind: "passive", desc: "20% chance to dodge a normal attack." },
  hpring:      { name: "Ring of Health",     g: "♡", col: "#e06a7a", cost: 125,  tier: 1, kind: "passive", desc: "+8% health, and you regenerate 1.2% of your health every second." },
  fang:        { name: "Vampiric Fang",      g: "♥", col: "#b8322a", cost: 130, tier: 2, kind: "passive", desc: "Heal for 12% of the damage you deal." },
  thornmail:   { name: "Spiked Mail",        g: "✶", col: "#9aa3ab", cost: 110, tier: 2, kind: "passive", desc: "Reflects 15% of the damage you take from melee attackers." },
  talisman:    { name: "Talisman of Will",   g: "✦", col: "#b48cff", cost: 90,  tier: 2, kind: "passive", desc: "Stuns and snares on you last 60% shorter." },
  scroll:      { name: "Rune of Homecoming", g: "ᚱ", col: "#b48cff", cost: 220, tier: 3, kind: "use", cd: 45, desc: "When your castle is attacked or you drop below 30% health, away from home: a 1.5s channel, then you and every ally within 4 tiles are teleported back to base. 45s cooldown." },
  vanguard:    { name: "Vanguard",           g: "⛊", col: "#6f8fa8", cost: 120, tier: 2, kind: "passive", desc: "+15% health, and blocks 12 damage from every normal hit you take. Soldiers' blows barely scratch you." },
  antimagic:   { name: "Anti-Magic Shell",   g: "◉", col: "#7ad6c4", cost: 200, tier: 2, kind: "use", cd: 30, desc: "When you engage an enemy hero, after a delay you choose (1 to 10s): 5s of 70% magic resistance against hero abilities and ultimates. Time it to catch their ultimate.", descV2: "The moment you engage an enemy hero, if it is off cooldown: 5s of 70% magic resistance against hero abilities and ultimates." },
  crystalys:   { name: "Crystalys",          g: "◆", col: "#e0705a", cost: 120, tier: 2, kind: "passive", desc: "Your attacks have a 20% chance to crit for 1.6x damage." },
  banner:      { name: "Banner of Might",   g: "⚑", col: "#e2b33c", cost: 250, tier: 3, kind: "aura", desc: "Aura: allies within 3 tiles deal 12% more damage." },
  standard:    { name: "Iron Standard",      g: "⛨", col: "#7fb2ff", cost: 250, tier: 3, kind: "aura", desc: "Aura: allies within 3 tiles take 12% less damage." },
  rapier:      { name: "Divine Rapier",     g: "⚔", col: "#ffd34d", cost: 1000, fixed: true, tier: 3, kind: "passive", desc: `+100 weapon damage before crits. Drops on death. Heroes without one seek it within ${RAPIER_SEEK_R} tiles. If all six slots are full, the cheapest item goes into the backpack until a slot opens. Unclaimed swords go to Santa or the centre.` },
  mender:      { name: "Mender's Charm",     g: "❀", col: "#9cf09c", cost: 150, tier: 3, kind: "aura", desc: "Aura: heals allies within 3 tiles for 4 health per second." },
  pipe:        { name: "Pipe of Insight",    g: "⌘", col: "#6aa8ff", cost: 250, tier: 3, kind: "aura", desc: "Aura: you and allies within 3 tiles take 25% less damage from enemy hero abilities and ultimates." },
  shiva:       { name: "Shiva's Guard",      g: "❅", col: "#9fe4ff", cost: 190, tier: 3, kind: "use", cd: 40, desc: "Take 6% less damage. When 2 or more foes are within 3 tiles: a freezing blast hits them for 140 damage and slows them 40% for 4s." },
  daedalus:    { name: "Daedalus",           g: "✠", col: "#ff7a3a", cost: 200, tier: 3, kind: "passive", desc: "+15% attack damage. Your attacks have a 25% chance to crit for 2.4x damage." },
};
// From BAL_V4_FROM the stat items are twice as strong for the hero (ITEM_BOOST in sim/battle.js) and the area-buff items are stronger (AURA_BOOST). These are the texts shown then.
const ITEM_DESC_V4 = {
  whetstone: "+14% attack damage.", jerkin: "+12% health.", sandals: "+12% move speed.", buckler: "Take 8% less damage from everything.",
  boots: "+20% move speed. Catch the fleeing, or run from the strong.", gauntlets: "+30% attack damage.", ringprot: "Take 16% less damage from everything.",
  hpring: "+16% health, and you regenerate 1.2% of your health every second.", vanguard: "+30% health, and blocks 12 damage from every normal hit you take. Soldiers' blows barely scratch you.",
  shiva: "Take 12% less damage. When 2 or more foes are within 3 tiles: a freezing blast hits them for 140 damage and slows them 40% for 4s.",
  daedalus: "+30% attack damage. Your attacks have a 25% chance to crit for 2.4x damage.",
  banner: "Aura: allies within 3 tiles deal 24% more damage.", standard: "Aura: allies within 3 tiles take 24% less damage.",
  mender: "Aura: heals allies within 3 tiles for 8 health per second.", pipe: "Aura: you and allies within 3 tiles take 50% less damage from enemy hero abilities and ultimates.",
};
// Flat items from ITEMS_V5_FROM (ITEM_FLAT in sim/battle.js): stat items add flat amounts to the hero, the Iron Standard's aura is 18%
let ITEMS_V5_FROM = "2026-11-17"; const itemsV5For = d => String(d) >= ITEMS_V5_FROM;
// Survivor bonus from SURV_FROM: +1 point to a lord whose hero is alive when the battle ends (SURVIVOR_PTS in sim/battle.js)
let SURV_FROM = "2026-11-17"; const survFor = d => String(d) >= SURV_FROM;
// Anti-Magic Shell v2 from SHELL_V2_FROM: no chosen delay. It fires the moment the hero engages an enemy hero, whenever it is off cooldown
let SHELL_V2_FROM = "2026-11-20"; const shellV2For = d => String(d) >= SHELL_V2_FROM;
// Items v6 from ITEMS_V6_FROM (ITEM_V6 in sim/battle.js): weaker Salve and Ring of Health; stronger Shell, Rune, Will, Orb of Fire, Crystalys, Pipe, Boots
let ITEMS_V6_FROM = "2026-11-20"; const itemsV6For = d => String(d) >= ITEMS_V6_FROM;
const ITEM_DESC_V6 = {
  salve: "Below half health: heals 220 health.", hpring: "+120 health, and you regenerate 8 health every second.",
  boots: "+0.42 tiles a second move speed. Catch the fleeing, or run from the strong.",
  antimagic: "On engaging a hero, reduces each hit from abilities, ultimates and magic attacks to 1 damage for 7.5s, before shields.",
  scroll: "When your castle is attacked or you drop below 30% health, away from home: a 1.5s channel, then you and every ally within 4 tiles are teleported back to base. 45s cooldown.",
  talisman: "Stuns, roots, slows and silences on you last 75% shorter.",
  fireorb: "If your target survives, other foes within 1.5 tiles take 50% of the hit before their own defences. Works with other orbs.",
  crystalys: "Basic attacks have a 25% chance to crit for 1.8× damage. Daedalus overrides Crystalys. Their chances do not stack.",
  pipe: "Aura: you and allies within 4 tiles take 60% less damage from enemy hero abilities and ultimates.",
};
// Items v7 (balance v5, battles from BAL_V5_FROM; ITEM_V7 in sim/battle.js): the regeneration items were too strong for their price
const ITEM_DESC_V7 = { herbs: "Regenerate 3 health every second.", hpring: "+120 health, and you regenerate 5 health every second.", mender: "Aura: heals allies within 3 tiles for 5 health per second." };
const ITEM_DESC_V5 = {
  whetstone: "+6 attack damage.", jerkin: "+100 health.", sandals: "+0.2 tiles a second move speed.", buckler: "Blocks 3 damage from every normal hit you take.",
  herbs: "Regenerate 5 health every second.", boots: "+0.35 tiles a second move speed. Catch the fleeing, or run from the strong.", gauntlets: "+12 attack damage.",
  ringprot: "Blocks 6 damage from every normal hit you take.", salve: "Below half health: heals 300 health.", elixir: "When you engage a foe: 0.2 seconds faster between attacks for 8s.",
  hpring: "+140 health, and you regenerate 10 health every second.", vanguard: "+260 health, and blocks 12 damage from every normal hit you take. Soldiers' blows barely scratch you.",
  shiva: "Blocks 5 damage from every normal hit. When 2 or more foes are within 3 tiles: a freezing blast hits them for 140 damage and slows them 40% for 4s.",
  daedalus: "+12 attack damage. Your attacks have a 25% chance to crit for 2.4x damage.",
  banner: "Aura: allies within 3 tiles deal 24% more damage.", standard: "Aura: allies within 3 tiles take 18% less damage.",
  mender: "Aura: heals allies within 3 tiles for 8 health per second.", pipe: "Aura: you and allies within 3 tiles take 50% less damage from enemy hero abilities and ultimates.",
};
// the stat bonuses a hero's flat items add on top of its own (scaled by ITEM_X from tuneV1)
const itemScale = day => (day ? tuneV1For(day) : (typeof tuneV1Now === "function" ? tuneV1Now() : true)) ? ITEM_X : 1;
let FANG_LIFESTEAL = .12;
const ITEM_ATK = { whetstone: 6, gauntlets: 12, daedalus: 12, rapier: 100 };
const ITEM_HP = { jerkin: 100, hpring: 120, vanguard: 260 };
const ITEM_SPD = { sandals: .2, boots: .42 };
const ITEM_FLAT = { whetstone: { atk: ITEM_ATK.whetstone }, gauntlets: { atk: ITEM_ATK.gauntlets }, daedalus: { atk: ITEM_ATK.daedalus }, jerkin: { hp: ITEM_HP.jerkin }, hpring: { hp: 140 }, vanguard: { hp: ITEM_HP.vanguard, block: 8.4 }, sandals: { spd: ITEM_SPD.sandals }, boots: { spd: .35 }, buckler: { block: 2.1 }, ringprot: { block: 4.2 }, shiva: { block: 3.5 } };
const ITEM_V6 = { salve: 220, hpringHp: ITEM_HP.hpring, hpringRegen: 8, bootsSpd: ITEM_SPD.boots, shellDur: 7.5, runeCd: 45, runeLow: .3, runeChannel: 1.5, will: .25, fireSplash: .5, fireR: 1.5, crys: [.25, 1.8], pipe: .6, pipeR: 4 };
const ITEM_V7 = { herbs: 3, hpringRegen: 5, mender: 5 };
// Each attack item grants a whole number before stacking, skill scaling or crits.
const scaledItemAttack = (attack, scale) => Math.round(attack * scale);
const itemAtk = (items, day) => { const ix = itemScale(day); return [...new Set(items || [])].reduce((a, k) => a + (k === "rapier" ? ITEM_ATK.rapier : scaledItemAttack(ITEM_ATK[k] || 0, ix)), 0); };
const itemHp = (items, day) => { const ix = itemScale(day); return [...new Set(items || [])].reduce((a, k) => a + (ITEM_HP[k] || 0) * ix, 0); };
const itemSpd = (items, day) => { const ix = itemScale(day); return [...new Set(items || [])].reduce((a, k) => a + (ITEM_SPD[k] || 0) * ix, 0); };
const atkSplit = (base, extra) => `<span class="batk">${Math.round(base)}</span>${extra ? `<span class="iatk">+${Math.round(extra)}</span>` : ""}`;
// day: a replayed battle is described as it was fought
// Aura items v2 (plans stamped auraV2, battles from AURA_V2_FROM; AURA_V2 in sim/battle.js): no aura is stronger than 30%, and Mender's Charms from several heroes do not stack
let AURA_V2_FROM = "2026-11-27"; const auraV2For = d => String(d) >= AURA_V2_FROM;
const ITEM_DESC_AURA2 = {
  banner: "You and allies within 3 tiles deal 24% more damage. Multiple Banners do not stack.",
  standard: "You and allies within 3 tiles take 18% less damage. Multiple Standards do not stack.",
  pipe: "You and allies within 4 tiles take 30% less damage from hero abilities and ultimates. Multiple Pipes do not stack.",
  mender: "You and allies within 3 tiles heal 5 health per second. Multiple Mender's Charms do not stack.",
};
// Agency pass (tuneV1): stat items are ITEM_X (1.15x) stronger; show the real numbers in the shop and tooltips
const ITEM_DESC_TUNE1 = {
  whetstone: `+${scaledItemAttack(ITEM_ATK.whetstone, ITEM_X)} attack at every level. Stacks with other attack items and boosts attack-based skills.`,
  jerkin: "+115 health.", sandals: "+0.23 tiles a second move speed.",
  buckler: "Blocks 2.4 damage from every normal hit you take. Damage block items do not stack (highest applies).", boots: "+0.48 tiles a second move speed. Catch the fleeing, or run from the strong.",
  gauntlets: `+${scaledItemAttack(ITEM_ATK.gauntlets, ITEM_X)} attack at every level. Stacks with other attack items and boosts attack-based skills.`,
  ringprot: "Blocks 4.8 damage from every normal hit you take. Damage block items do not stack (highest applies).",
  hpring: "+138 health, and you regenerate 5 health every second.",
  vanguard: "+299 health, and blocks 9.7 damage from every normal hit you take. Damage block items do not stack (highest applies).",
  fang: `Heal for ${(FANG_LIFESTEAL * ITEM_X * 100).toFixed(1)}% of the health you take from enemies. Spells and poison count too.`,
  thornmail: "Reflects 17.25% of incoming melee damage after defences. Reflected hits can trigger lifesteal.",
  frostdagger: "If your target survives, slow it by 30% for 1.5s. Works with other orbs.",
  venomorb: "Poisons surviving targets for 3s. Deals at least 1 damage every 0.1s before shields. Hits refresh the duration. Works with other orbs.",
  corruptorb: "After a hit, the target takes 15% more damage from everyone for 3s. Works with other orbs.",
  shiva: "Blocks 4 damage from every normal hit (does not stack with other block items). When 2 or more foes are within 3 tiles: a freezing blast hits them for 140 damage and slows them 40% for 4s.",
  daedalus: `+${scaledItemAttack(ITEM_ATK.daedalus, ITEM_X)} attack at every level. Basic attacks have a 25% chance to crit for 2.4× damage, including this bonus. Overrides Crystalys.`,
};
const itemDesc = (k, day) => { const it = ITEMS[k]; if (!it) return ""; const d = day || (typeof isLive === "function" && isLive() ? liveClock().planDay : null);
  const ix = typeof ITEM_X === "number" ? ITEM_X : 1, r1 = v => +v.toFixed(1), r2 = v => +v.toFixed(2);
  if ((!d || auraV2For(d)) && ITEM_DESC_AURA2[k]) {
    if (k === "mender") return `You and allies within 3 tiles heal ${ITEM_V7.mender} health per second. Multiple Mender's Charms do not stack.`;
    return ITEM_DESC_AURA2[k];
  }
  if ((!d || tuneV1For(d)) && ITEM_DESC_TUNE1[k]) {
    if (k === "whetstone") return `+${scaledItemAttack(ITEM_ATK.whetstone, ix)} attack at every level. Stacks with other attack items and boosts attack-based skills.`;
    if (k === "gauntlets") return `+${scaledItemAttack(ITEM_ATK.gauntlets, ix)} attack at every level. Stacks with other attack items and boosts attack-based skills.`;
    if (k === "daedalus") return `+${scaledItemAttack(ITEM_ATK.daedalus, ix)} attack at every level. Basic attacks have a 25% chance to crit for 2.4× damage, including this bonus. Overrides Crystalys.`;
    if (k === "jerkin") return `+${Math.round(ITEM_HP.jerkin * ix)} health.`;
    if (k === "hpring") return `+${Math.round(ITEM_HP.hpring * ix)} health, and you regenerate ${ITEM_V7.hpringRegen} health every second.`;
    if (k === "vanguard") return `+${Math.round(ITEM_HP.vanguard * ix)} health, and blocks ${r1(ITEM_FLAT.vanguard.block * ix)} damage from every normal hit you take. Damage block items do not stack (highest applies).`;
    if (k === "sandals") return `+${r2(ITEM_SPD.sandals * ix)} tiles a second move speed.`;
    if (k === "boots") return `+${r2(ITEM_SPD.boots * ix)} tiles a second move speed. Catch the fleeing, or run from the strong.`;
    if (k === "buckler") return `Blocks ${r1(ITEM_FLAT.buckler.block * ix)} damage from every normal hit you take. Damage block items do not stack (highest applies).`;
    if (k === "ringprot") return `Blocks ${r1(ITEM_FLAT.ringprot.block * ix)} damage from every normal hit you take. Damage block items do not stack (highest applies).`;
    if (k === "fang") return `Heal for ${(FANG_LIFESTEAL * ix * 100).toFixed(1)}% of the health you take from enemies. Spells and poison count too.`;
    if (k === "shiva") return `Blocks ${r1(ITEM_FLAT.shiva.block * ix)} damage from every normal hit (does not stack with other block items). When 2 or more foes are within 3 tiles: a freezing blast hits them for 140 damage and slows them 40% for 4s.`;
    return ITEM_DESC_TUNE1[k];
  }
  if ((!d || balV5For(d)) && ITEM_DESC_V7[k]) {
    if (k === "herbs") return `Regenerate ${ITEM_V7.herbs} health every second.`;
    return ITEM_DESC_V7[k];
  }
  if ((!d || itemsV6For(d)) && ITEM_DESC_V6[k]) {
    if (k === "salve") return `Below half health: heals ${ITEM_V6.salve} health.`;
    return ITEM_DESC_V6[k];
  }
  if (k === "antimagic" && (!d || shellV2For(d))) return it.descV2;
  if (!d || itemsV5For(d)) return ITEM_DESC_V5[k] || it.desc; return balV4For(d) && ITEM_DESC_V4[k] ? ITEM_DESC_V4[k] : it.desc; };

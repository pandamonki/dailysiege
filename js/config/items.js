// Gear, castle defences and shop items

const GEAR = {
  weapon: [{ name: "Iron Blade", cost: 200, desc: "All soldiers +15% attack" }, { name: "Steel Blade", cost: 280, desc: "All soldiers +30% attack" }, { name: "Runed Blade", cost: 360, desc: "Soldiers gain 45% attack and 10% lifesteal. Stacks with their own lifesteal." }],
  armour: [{ name: "Padded Coat", cost: 200, desc: "All soldiers +15% health" }, { name: "Chainmail", cost: 280, desc: "All soldiers +30% health, 10% less damage taken" }, { name: "Plate Armour", cost: 360, desc: "All soldiers +45% health, 20% less damage taken" }],
  charm:  [{ name: "Hare's Foot", cost: 200, desc: "Your hero moves 10% faster." }, { name: "Sage's Amulet", cost: 400, desc: "Your hero moves 10% faster and ability cooldowns are 10% shorter." }, { name: "Phoenix Feather", cost: 600, desc: "Your hero moves 10% faster, ability cooldowns are 10% shorter and respawn time is 35% shorter." }],
};
const GEAR_SLOTS = [["weapon", "Weapon"], ["armour", "Armour"], ["charm", "Charm"]];
const DEFENCES = {
  traps: [
    { name: "Barbed Mechanisms", cost: 160, desc: "All traps +30% damage, +0.5s Snare root, +2s Sand Pit hold" },
    { name: "Tempered Triggers", cost: 260, desc: "All traps +60% damage, +1s Snare root, +4s Sand Pit hold" },
    { name: "Masterwork Traps",  cost: 360, desc: "All traps +90% damage, +1.5s Snare root, +6s Sand Pit hold" },
  ],
  tower: [{ name: "Arrow Slits", cost: 150, desc: "Castle shoots 50% harder" }, { name: "Ballista", cost: 300, desc: "Castle shoots twice as hard, and further" }],
};

const ITEM_SLOTS = 6;
let RAPIER_SEEK_R = 3; const RAPIER_PICKUP_R = .8;
// Recommended shop price ranges per item tier (4-tier economy curve).
const itemTierPriceRange = tier => {
  if (tier === 1) return [120, 400];
  if (tier === 2) return [420, 700];
  if (tier === 3) return [750, 1200];
  return [1250, 2600];
};
const shopPrice = k => (ITEMS[k] ? ITEMS[k].cost : 0);
const itemCost = k => shopPrice(k);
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
  // ---- Tier 1: Early Starters (120g - 380g) ----
  sandals:      { name: "Swift Sandals",      g: "›", col: "#7ac0a0", cost: 120,  tier: 1, kind: "passive", desc: "+0.23 move speed." },
  whetstone:    { name: "Whetstone",          g: "▲", col: "#b8b8c0", cost: 140,  tier: 1, kind: "passive", desc: "+5 attack damage." },
  jerkin:       { name: "Leather Jerkin",     g: "▣", col: "#a8783c", cost: 180,  tier: 1, kind: "passive", desc: "+81 health." },
  buckler:      { name: "Iron Buckler",       g: "◍", col: "#9aa8b8", cost: 200,  tier: 1, kind: "passive", desc: "Blocks damage from normal hits." },
  herbs:        { name: "Mending Herbs",      g: "❦", col: "#6ac86a", cost: 200,  tier: 1, kind: "passive", desc: "Regenerate 3 health every second." },
  boots:        { name: "Boots of Speed",     g: "»", col: "#5aa0d8", cost: 250,  tier: 1, kind: "passive", desc: "+0.48 move speed. Catch the fleeing, or run from the strong." },
  gauntlets:    { name: "Gauntlets of Power", g: "✊", col: "#c9962f", cost: 280,  tier: 1, kind: "passive", desc: "+9 attack damage." },
  gloves:       { name: "Quicksilver Gloves", g: "⚡", col: "#8ad4e8", cost: 240,  tier: 1, kind: "passive", desc: "+10% passive attack speed." },
  salve:        { name: "Healing Salve",      g: "✚", col: "#58b85c", cost: 320,  tier: 1, kind: "use", cd: 45, desc: "Below half health: heals 220 health." },
  elixir:       { name: "Elixir of Fury",     g: "☄", col: "#d8503a", cost: 340,  tier: 1, kind: "use", cd: 30, desc: "When you engage a foe: faster attacks for 8s." },
  wardhood:     { name: "Spellward Hood",     g: "◈", col: "#8a98e8", cost: 300,  tier: 1, kind: "passive", desc: "+10% spell resistance." },
  ringprot:     { name: "Ring of Protection", g: "◎", col: "#8aa0b8", cost: 380,  tier: 1, kind: "passive", desc: "Blocks damage from normal hits." },

  // ---- Tier 2: Mid-Game & Orbs (450g - 675g) ----
  frostdagger:  { name: "Orb of Frost",       g: "❄", col: "#8fd3ff", cost: 450,  tier: 2, kind: "passive", orb: 1, desc: "A frost orb circles you. Your attacks chill the target, slowing it by 27% for 1.5s." },
  venomorb:     { name: "Orb of Poison",      g: "☠", col: "#7ab83a", cost: 450,  tier: 2, kind: "passive", orb: 1, desc: "A green poison orb circles you. Your attacks poison for 7.2 damage per second and cut healing by 36% for 3s." },
  fireorb:      { name: "Orb of Fire",        g: "♨", col: "#ff7a2a", cost: 450,  tier: 2, kind: "passive", orb: 1, desc: "A blazing orb circles you. Your attacks explode: 45% of the damage splashes onto foes within 1.5 tiles of the target." },
  corruptorb:   { name: "Orb of Corruption",  g: "☯", col: "#b050e0", cost: 520,  tier: 2, kind: "passive", orb: 1, desc: "A dark orb circles you. Your attacks corrupt the target: it takes 18% more damage from everyone for 3s." },
  broadsword:   { name: "Broadsword",         g: "†", col: "#d0d6dc", cost: 505,  tier: 2, kind: "passive", desc: "+15 attack damage." },
  hauberk:      { name: "Chain Hauberk",      g: "⛨", col: "#9ab0c4", cost: 520,  tier: 2, kind: "passive", desc: "+104 health and +9% armour." },
  sparkstone:   { name: "Sparkstone",         g: "✧", col: "#70c8ff", cost: 520,  tier: 2, kind: "passive", desc: "Every 3rd basic attack has True Strike (cannot be dodged or missed) and zaps the target for 35 bonus spell damage." },
  hpring:       { name: "Ring of Health",     g: "♡", col: "#e06a7a", cost: 470,  tier: 2, kind: "passive", desc: "+109 health, and you regenerate 4.5 health every second." },
  scroll:       { name: "Rune of Homecoming", g: "ᚱ", col: "#b48cff", cost: 630,  tier: 2, kind: "use", cd: 33, desc: "When your castle is attacked or you drop below 30% health, away from home: a 1s channel, then you and every ally within 3.6 tiles are teleported back to base. 33s cooldown." },
  crystalys:    { name: "Crystalys",          g: "◆", col: "#e0705a", cost: 650,  tier: 2, kind: "passive", desc: "Your attacks have a 25% chance to crit for 1.72x damage." },
  fang:         { name: "Vampiric Fang",      g: "♥", col: "#b8322a", cost: 675,  tier: 2, kind: "passive", desc: "Heal for 12.4% of the damage you deal." },
  talisman:     { name: "Talisman of Will",   g: "✦", col: "#b48cff", cost: 540,  tier: 2, kind: "passive", desc: "Stuns and snares on you last 36% shorter." },

  // ---- Tier 3: Core Late-Mid & Auras (765g - 1150g) ----
  thornmail:    { name: "Spiked Mail",        g: "✶", col: "#9aa3ab", cost: 765,  tier: 3, kind: "passive", desc: "Reflects 20.7% of the damage you take from melee attackers." },
  evasion:      { name: "Talisman of Evasion", g: "≋", col: "#d8e8a0", cost: 810, tier: 3, kind: "passive", desc: "18% chance to dodge a normal attack." },
  warblade:     { name: "Warblade",           g: "⚔", col: "#e87848", cost: 765,  tier: 3, kind: "passive", desc: "+18 attack damage and +6.3% attack speed." },
  vanguard:     { name: "Vanguard",           g: "⛊", col: "#6f8fa8", cost: 855,  tier: 3, kind: "passive", desc: "+186 health, and blocks damage from every normal hit you take (70% effectiveness for ranged heroes)." },
  wardcloak:    { name: "Cloak of Warding",   g: "❖", col: "#8a78e8", cost: 880,  tier: 3, kind: "passive", desc: "+124 health and +19.8% spell resistance." },
  net:          { name: "Snare Net",          g: "#", col: "#c9a46a", cost: 765,  tier: 3, kind: "use", cd: 15, desc: "Roots the nearest enemy hero within 4 tiles for 2.25s." },
  antimagic:    { name: "Anti-Magic Shell",   g: "◉", col: "#7ad6c4", cost: 970,  tier: 3, kind: "use", cd: 30, desc: "When you engage an enemy hero: 5.85s of spell immunity against hero abilities and ultimates.", descV2: "The moment you engage an enemy hero, if it is off cooldown: 5.85s of spell immunity against hero abilities and ultimates." },
  maelstrom:    { name: "Maelstrom",          g: "⚡", col: "#64d8ff", cost: 1010, tier: 3, kind: "passive", desc: "25% chance on hit to unleash chain lightning to 3 nearby foes for 81 spell damage." },
  mender:       { name: "Mender's Charm",     g: "❀", col: "#9cf09c", cost: 1025, tier: 3, kind: "aura", desc: "Aura: heals allies within 3 tiles for 8.1 health per second." },
  banner:       { name: "Banner of Might",    g: "⚑", col: "#e2b33c", cost: 1150, tier: 3, kind: "aura", desc: "Aura: allies within 3 tiles deal 18% more damage." },
  standard:     { name: "Iron Standard",      g: "⛨", col: "#7fb2ff", cost: 1150, tier: 3, kind: "aura", desc: "Aura: allies within 3 tiles take 16.2% less damage." },
  pipe:         { name: "Pipe of Insight",    g: "⌘", col: "#6aa8ff", cost: 1150, tier: 3, kind: "aura", desc: "Aura: you and allies within 4 tiles gain 27% spell resistance against enemy hero abilities, ultimates and spell procs." },

  // ---- Tier 4: Apex Endgame (1260g - 2600g) ----
  mkb:          { name: "Monkey King Bar",    g: "⚚", col: "#e8b848", cost: 1260, tier: 4, kind: "passive", desc: "+21 attack damage. True Strike: your normal attacks cannot be dodged or missed." },
  stormedge:    { name: "Necrotic Blade",     g: "☠", col: "#6ed87a", cost: 1295, tier: 4, kind: "passive", desc: "+9 attack damage, +13.5% passive attack speed, and cuts target healing by 72% for 3s." },
  basher:       { name: "Skullbasher",        g: "⚒", col: "#e8583a", cost: 1330, tier: 4, kind: "passive", desc: "+17 attack damage. 20% chance on normal attack to stun for 0.72s and deal 45 bonus damage." },
  shiva:        { name: "Shiva's Guard",      g: "❅", col: "#9fe4ff", cost: 1350, tier: 4, kind: "use", cd: 25, desc: "Blocks damage from normal hits. When 2 or more foes are within 3 tiles: a freezing blast hits them for 225 damage and slows them 36% for 4s." },
  heart:        { name: "Titan's Heart",      g: "♥", col: "#e83a4a", cost: 1395, tier: 4, kind: "passive", desc: "+327 health and regenerate 16.2 health every second." },
  mirrorshield: { name: "Mirror Shield",      g: "◈", col: "#d098ff", cost: 1420, tier: 4, kind: "use", cd: 28, desc: "+140 health and blocks normal hits. Below 55% health: raises a 198-HP reflective barrier for 4s that reflects 25.2% of damage taken." },
  daedalus:     { name: "Daedalus",           g: "✠", col: "#ff7a3a", cost: 1540, tier: 4, kind: "passive", desc: "+26 attack damage. Your attacks have a 25% chance to crit for 2.08x damage." },
  cuirass:      { name: "Aegis Cuirass",      g: "⛨", col: "#ffd86a", cost: 1370, tier: 4, kind: "aura", desc: "+124 health, +12.6% armour, and Aura: allies within 3 tiles gain +13.5% attack speed." },
  chronorelic:  { name: "Chrono Relic",       g: "⏳", col: "#58e8c0", cost: 1510, tier: 4, kind: "passive", desc: "+124 health and 16.2% shorter ability and item cooldowns." },
  rapier:       { name: "Divine Rapier",      g: "⚔", col: "#ffd34d", cost: 2600, fixed: true, tier: 4, kind: "passive", desc: `+100 weapon damage before crits. Drops on death. Heroes without one seek it within ${RAPIER_SEEK_R} tiles. If all six slots are full, the cheapest item goes into the backpack until a slot opens. Unclaimed swords go to the centre.` },
};
// The stat bonuses a hero's flat items add on top of its own (scaled by ITEM_X)
const itemScale = () => ITEM_X;
let FANG_LIFESTEAL = .108;
const ITEM_ATK = { whetstone: 4, gauntlets: 8, broadsword: 13, warblade: 16, stormedge: 8, basher: 15, mkb: 18, daedalus: 23, rapier: 100 };
const ITEM_HP = { jerkin: 70, hpring: 95, hauberk: 90, wardcloak: 108, chronorelic: 108, mirrorshield: 122, cuirass: 108, vanguard: 162, heart: 284 };
const ITEM_SPD = { sandals: .2, boots: .42 };
const ITEM_AS = { gloves: .10, warblade: .063, stormedge: .135 };
const ITEM_ARMOR = { hauberk: .09, cuirass: .126 };
const ITEM_MRES = { wardhood: .10, wardcloak: .198 };
const ITEM_FLAT = {
  whetstone: { atk: ITEM_ATK.whetstone }, gauntlets: { atk: ITEM_ATK.gauntlets }, broadsword: { atk: ITEM_ATK.broadsword },
  warblade: { atk: ITEM_ATK.warblade }, stormedge: { atk: ITEM_ATK.stormedge }, basher: { atk: ITEM_ATK.basher },
  daedalus: { atk: ITEM_ATK.daedalus }, mkb: { atk: ITEM_ATK.mkb },
  jerkin: { hp: ITEM_HP.jerkin }, hpring: { hp: 95 }, hauberk: { hp: ITEM_HP.hauberk },
  wardcloak: { hp: ITEM_HP.wardcloak }, chronorelic: { hp: ITEM_HP.chronorelic },
  heart: { hp: ITEM_HP.heart }, cuirass: { hp: ITEM_HP.cuirass },
  mirrorshield: { hp: ITEM_HP.mirrorshield, block: 9 }, vanguard: { hp: ITEM_HP.vanguard, block: 7.56 },
  sandals: { spd: ITEM_SPD.sandals }, boots: { spd: .35 },
  buckler: { block: 4 }, ringprot: { block: 6 }, shiva: { block: 10.8 },
};
const ITEM_V6 = { salve: 220, hpringHp: ITEM_HP.hpring, hpringRegen: 7.2, bootsSpd: ITEM_SPD.boots, shellDur: 5.85, runeCd: 33, runeLow: .3, runeChannel: 1, will: .64, fireSplash: .45, fireR: 1.5, crys: [.25, 1.72], pipe: .27, pipeR: 4 };
const ITEM_V7 = { herbs: 3, hpringRegen: 4.5, mender: 8.1, heart: 16.2 };
// Item effect numbers for the current rules. All editable in Admin, Balance & Stats.
let STANDARD_V5 = .162, ELIXIR_V5 = .14; // Iron Standard damage taken cut; Elixir of Fury seconds off the attack interval
const AURA_V2 = { cap: .3 }; // no aura effect is stronger than this
const ITEM_FX = {
  thorns: .18, evade: .18, daedalusCrit: [.25, 2.08],
  frostSlow: .27, frostDur: 1.5, venomDps: 7.2, venomDur: 3, venomHealCut: .36, corruptVuln: .18, corruptDur: 3,
  necroHealCut: .72, necroDur: 3,
  shivaDmg: 225, shivaR: 3, shivaSlow: .36, shivaSlowDur: 4, shivaMin: 2,
  netR: 4, netRoot: 2.25, elixirDur: 8, salveAt: .5, runeR: 3.6,
  banner: .18, bannerR: 3, standardR: 3, menderR: 3,
  sparkDmg: 35, sparkEvery: 3,
  maelChance: .25, maelDmg: 81, maelJumps: 3, maelR: 2.6,
  bashChance: .2, bashDmg: 45, bashStun: .72, bashCd: 2.5,
  mirrorAt: .55, mirrorDur: 4, mirrorShield: 198, mirrorReflect: .252,
  cuirassAs: .135, cuirassR: 3,
  chronoCdr: .162,
};
// Each attack item grants a whole number before stacking, skill scaling or crits.
const scaledItemAttack = (attack, scale) => Math.round(attack * scale);
const itemAtk = (items, day) => { const ix = itemScale(day); return [...new Set(items || [])].reduce((a, k) => a + (k === "rapier" ? ITEM_ATK.rapier : scaledItemAttack(ITEM_ATK[k] || 0, ix)), 0); };
const itemHp = (items, day) => { const ix = itemScale(day); return [...new Set(items || [])].reduce((a, k) => a + (ITEM_HP[k] || 0) * ix, 0); };
const itemSpd = (items, day) => { const ix = itemScale(day); return [...new Set(items || [])].reduce((a, k) => a + (ITEM_SPD[k] || 0) * ix, 0); };
const atkSplit = (base, extra) => `<span class="batk">${Math.round(base)}</span>${extra ? `<span class="iatk">+${Math.round(extra)}</span>` : ""}`;
// What every item does under the current rules, built from the live numbers so edits in Admin show straight away
function itemLiveDesc(k) {
  const ix = typeof ITEM_X === "number" ? ITEM_X : 1, F = ITEM_FX, r1 = v => +(+v).toFixed(1), r2 = v => +(+v).toFixed(2), pc = v => +(v * 100).toFixed(2) + "%";
  const ord = n => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
  const atkTxt = n => `+${scaledItemAttack(ITEM_ATK[n], ix)} attack.`, blockTxt = n => `Blocks ${r1(ITEM_FLAT[n].block * ix)} damage from every normal hit you take (70% effectiveness for ranged heroes). Non-stackable with other damage block items (highest applies).`;
  const D = {
    whetstone: () => `${atkTxt("whetstone")} Stackable with other attack items and boosts attack-based skills.`,
    gauntlets: () => `${atkTxt("gauntlets")} Stackable with other attack items and boosts attack-based skills.`,
    broadsword: () => `${atkTxt("broadsword")} Stackable with other attack items and boosts attack-based skills.`,
    warblade: () => `${atkTxt("warblade")} +${pc(ITEM_AS.warblade)} passive attack speed. Stackable with other attack and attack-speed items.`,
    stormedge: () => `${atkTxt("stormedge")} +${pc(ITEM_AS.stormedge)} passive attack speed. Attacks cut target healing by ${pc(F.necroHealCut)} for ${F.necroDur}s. Stats are stackable; healing reduction is non-stackable with other healing-cut items (highest applies).`,
    basher: () => `${atkTxt("basher")} ${pc(F.bashChance)} chance on normal attack to stun for ${F.bashStun}s and deal ${F.bashDmg} bonus damage (${F.bashCd}s internal cooldown). Attack is stackable with other attack items.`,
    daedalus: () => `${atkTxt("daedalus")} Basic attacks have a ${pc(F.daedalusCrit[0])} chance to crit for ${F.daedalusCrit[1]}× damage, including this bonus. Attack is stackable; overrides Crystalys (crit is non-stackable).`,
    mkb: () => `${atkTxt("mkb")} True Strike: your normal attacks cannot be dodged or missed. Attack is stackable with other attack items.`,
    gloves: () => `+${pc(ITEM_AS.gloves)} passive attack speed. Stackable with other attack-speed items.`,
    wardhood: () => `+${pc(ITEM_MRES.wardhood)} spell resistance. Stacks multiplicatively with other spell resistance sources (up to the 75% defence cap).`,
    sparkstone: () => `Every ${ord(F.sparkEvery)} basic attack has True Strike (cannot be dodged or missed) and zaps the target for ${F.sparkDmg} bonus spell damage. Stackable with other on-hit items.`,
    hauberk: () => `+${Math.round(ITEM_HP.hauberk * ix)} health and +${pc(ITEM_ARMOR.hauberk)} armour. Stackable with other health and armour items (up to the 75% defence cap).`,
    wardcloak: () => `+${Math.round(ITEM_HP.wardcloak * ix)} health and +${pc(ITEM_MRES.wardcloak)} spell resistance. Stacks multiplicatively with other spell resistance sources (up to the 75% defence cap).`,
    maelstrom: () => `${pc(F.maelChance)} chance on hit to unleash chain lightning to ${F.maelJumps} enemies within ${F.maelR} tiles for ${F.maelDmg} spell damage. Stackable with other on-hit items.`,
    heart: () => `+${Math.round(ITEM_HP.heart * ix)} health, and you regenerate ${ITEM_V7.heart} health every second. Stackable with other health and regeneration items.`,
    mirrorshield: () => `+${Math.round(ITEM_HP.mirrorshield * ix)} health and blocks ${r1(ITEM_FLAT.mirrorshield.block * ix)} normal hit damage (70% ranged). Below ${pc(F.mirrorAt)} health: raises a ${F.mirrorShield}-HP barrier for ${F.mirrorDur}s reflecting ${pc(F.mirrorReflect)} of damage taken. Health is stackable; damage block is non-stackable with other block items (highest applies).`,
    cuirass: () => `+${Math.round(ITEM_HP.cuirass * ix)} health and +${pc(ITEM_ARMOR.cuirass)} armour. Aura: allies within ${F.cuirassR} tiles gain +${pc(Math.min(AURA_V2.cap, F.cuirassAs))} attack speed. Stats are stackable; aura is non-stackable with other Aegis Cuirasses.`,
    chronorelic: () => `+${Math.round(ITEM_HP.chronorelic * ix)} health and ${pc(F.chronoCdr)} shorter ability and item cooldowns. Stackable with health and skill cooldown reductions.`,
    jerkin: () => `+${Math.round(ITEM_HP.jerkin * ix)} health. Stackable with other health items.`,
    hpring: () => `+${Math.round(ITEM_HP.hpring * ix)} health, and you regenerate ${ITEM_V7.hpringRegen} health every second. Stackable with other health and regeneration items.`,
    vanguard: () => `+${Math.round(ITEM_HP.vanguard * ix)} health, and blocks ${r1(ITEM_FLAT.vanguard.block * ix)} damage from every normal hit you take (70% effectiveness for ranged heroes). Health is stackable; damage block is non-stackable with other block items (highest applies).`,
    sandals: () => `+${r2(ITEM_SPD.sandals * ix)} tiles a second move speed. Stackable with other move-speed items.`,
    boots: () => `+${r2(ITEM_SPD.boots * ix)} tiles a second move speed. Catch the fleeing, or run from the strong. Stackable with other move-speed items.`,
    buckler: () => blockTxt("buckler"), ringprot: () => blockTxt("ringprot"),
    fang: () => `Heal for ${(FANG_LIFESTEAL * ix * 100).toFixed(1)}% of the health you take from enemies. Spells and poison count too. Stackable with skill lifesteal.`,
    thornmail: () => `Reflects ${pc(F.thorns * ix)} of incoming melee damage after defences. Reflected hits can trigger lifesteal. Stackable with barrier reflections.`,
    frostdagger: () => `If your target survives, slow it by ${pc(F.frostSlow)} for ${F.frostDur}s. Stackable with other orbs; slows do not stack (highest applies).`,
    venomorb: () => `Poisons surviving targets for ${F.venomDur}s at ${F.venomDps} damage a second and cuts their healing by ${pc(F.venomHealCut)}. Deals at least 1 damage every 0.1s before shields. Hits refresh the duration. Stackable with other orbs; healing reduction is non-stackable with Necrotic Blade or Poisoned Blades (highest applies).`,
    corruptorb: () => `After a hit, the target takes ${pc(F.corruptVuln)} more damage from everyone for ${F.corruptDur}s. Stackable with other orbs; non-stackable with another Orb of Corruption.`,
    fireorb: () => `If your target survives, other foes within ${ITEM_V6.fireR} tiles take ${pc(ITEM_V6.fireSplash)} of the hit before their own defences. Stackable with other orbs.`,
    crystalys: () => `Basic attacks have a ${pc(ITEM_V6.crys[0])} chance to crit for ${ITEM_V6.crys[1]}× damage. Non-stackable with Daedalus (Daedalus overrides Crystalys).`,
    shiva: () => `Blocks ${r1(ITEM_FLAT.shiva.block * ix)} damage from every normal hit (non-stackable with other damage block items; highest applies). When ${F.shivaMin} or more foes are within ${F.shivaR} tiles: a freezing blast hits them for ${F.shivaDmg} damage and slows them ${pc(F.shivaSlow)} for ${F.shivaSlowDur}s.`,
    banner: () => `You and allies within ${F.bannerR} tiles deal ${pc(Math.min(AURA_V2.cap, F.banner))} more damage. Stackable with other auras; multiple Banners do not stack (non-stackable).`,
    standard: () => `You and allies within ${F.standardR} tiles take ${pc(Math.min(AURA_V2.cap, STANDARD_V5))} less damage. Stackable with other auras; multiple Standards do not stack (non-stackable).`,
    pipe: () => `You and allies within ${ITEM_V6.pipeR} tiles take ${pc(Math.min(AURA_V2.cap, ITEM_V6.pipe))} less damage from hero abilities, ultimates and spell procs (stacks multiplicatively with other spell resistance sources). Stackable with other auras; multiple Pipes do not stack (non-stackable).`,
    mender: () => `You and allies within ${F.menderR} tiles heal ${ITEM_V7.mender} health per second. Stackable with other auras and personal regen; multiple Mender's Charms do not stack (non-stackable).`,
    herbs: () => `Regenerate ${ITEM_V7.herbs} health every second. Stackable with other regeneration items.`,
    salve: () => `Below ${pc(F.salveAt)} health: heals ${ITEM_V6.salve} health. Stackable with passive regeneration.`,
    elixir: () => `When you engage a foe: ${ELIXIR_V5} seconds faster between attacks for ${F.elixirDur}s. Stackable with passive attack-speed items.`,
    net: () => `Roots the nearest enemy hero within ${F.netR} tiles for ${F.netRoot}s. Stackable with other active items.`,
    evasion: () => `${pc(F.evade)} chance to dodge a normal attack. Stackable with skill dodge (capped at 40% total).`,
    talisman: () => `Stuns, roots, slows and silences on you last ${pc(1 - ITEM_V6.will)} shorter. Stackable with other defensive items.`,
    antimagic: () => `On engaging a hero, reduces each spell hit from hero abilities, ultimates and spell procs to 1 damage for ${ITEM_V6.shellDur}s, before shields (does not block pure damage or basic attacks). Stackable with other active items.`,
    scroll: () => `When your castle is attacked or you drop below ${pc(ITEM_V6.runeLow)} health, away from home: a ${ITEM_V6.runeChannel}s channel, then you and every ally within ${F.runeR} tiles are teleported back to base. ${F.runeCd}s cooldown. Stackable with other active items.`,
    rapier: () => `+${ITEM_ATK.rapier} attack before crits (stackable with other attack items). Drops on death. Heroes without one seek it within ${RAPIER_SEEK_R} tiles. If all six slots are full, the cheapest item goes into the backpack until a slot opens. Unclaimed swords go to Santa or the centre.`,
  };
  return D[k] ? D[k]() : null;
}
const itemDesc = k => { const it = ITEMS[k]; return it ? (itemLiveDesc(k) || it.desc) : ""; };

// Soldiers and traps: shop data, battle stats, body sizes

const UNITS = {
  footman: { name: "Footman", cost: 120, hp: 380, atk: 15, note: "Tough blocker. Slows whatever it fights, and is hard to push past." },
  bowman:  { name: "Bowman",  cost: 150, hp: 300, atk: 22, note: "Ranged hero-hunter: +30% damage to heroes and +25% damage to flying units." },
  knight:  { name: "Knight",  cost: 340, hp: 840, atk: 60, note: "Heavy armour. Slow." },
  healer:  { name: "Cleric",  cost: 180, hp: 280, atk: 0,  note: "Heals nearby units." },
  raider:  { name: "Raider",  cost: 240, hp: 560, atk: 35, note: "Fast. Hits castles hard." },
  mage:    { name: "Battle Mage", cost: 220, hp: 470, atk: 30, note: "Casts from a distance. Each bolt also splashes half its damage on enemies next to the target." },
  sniper:  { name: "Dwarven Sniper", cost: 280, hp: 460, atk: 54, note: "Slow, deadly shots from very far away. Great against light targets, heroes, and flying units (+25%), poor against heavy armour." },
  ram:     { name: "Battering Ram", cost: 380, hp: 1350, atk: 125, note: "Pushes slowly at castles and ignores soldiers. Hits castles hard, taking about 5 seconds to bring down a tier 1 castle, then moves on to the next one. Very tough.", engine: true },
  cart:    { name: "Powder Cart", cost: 340, hp: 1300, atk: 0, note: "Rolls very slowly at a castle and blows up, enough to flatten a tier 1 castle. The blast hurts every soldier nearby, friend or foe, and also goes off if the cart is destroyed.", engine: true },
  tower:   { name: "Archer Tower Lv1", cost: 160, hp: 540, atk: 30, note: "Stationary defender (max 2). Upgrades to Lv2, then Lv3: Archer, Fire, Bomb, Magic, or Sniper.", tower: true, noUpgrade: true },
  catapult: { name: "Catapult", cost: 360, hp: 900, atk: 145, note: "Very slow. Sets up two tiles from a castle, then hurls boulders at it. Hits castles hard from a distance, but cannot fight soldiers, so guard it.", engine: true },
  dragon:   { name: "Dragon", cost: 1200, slots: 2, flying: true, noCaptain: true, hp: 1650, atk: 135, note: "Tier 3 flying terror. Heavy armour and splashing magic flame breath — counters Knights. Flies over walls and traps, takes +25% damage from Bowmen, Snipers, and Archer/Sniper Towers. Cannot be Captain. Takes 2 unit slots." },
};
const UNIT_TIER = { tower: 1, footman: 1, bowman: 1, knight: 3, raider: 2, healer: 2, mage: 2, sniper: 3, ram: 3, cart: 3, catapult: 3, dragon: 3 }; // castle tier that unlocks each soldier
// Unit-type upgrades: two tactical tiers per recruitable unit type, applying to every soldier of that type (field, waves, and free wave Footmen).
const UNIT_UPGRADES = {
  footman:  {
    t1: { name: "Tower Shields", cost: 140, tier: 1, desc: "Take 30% less damage from ranged attacks." },
    t2: { name: "Phalanx Pin", cost: 260, tier: 2, desc: "+35% max health and slow aura rises from 35% to 50%." },
  },
  bowman:   {
    t1: { name: "Bodkin Arrows", cost: 160, tier: 1, desc: "Attacks ignore 50% of target armour." },
    t2: { name: "Double Shot", cost: 250, tier: 2, desc: "Every 2nd attack fires a bonus arrow for 75% damage." },
  },
  healer:   {
    t1: { name: "Twin Prayer", cost: 220, tier: 2, desc: "Also heals a 2nd wounded ally for 40%." },
    t2: { name: "Sanctuary Chorus", cost: 280, tier: 3, desc: "Also heals 2 extra wounded allies for 40% each and grants 15% damage reduction for 2s." },
  },
  raider:   {
    t1: { name: "Torch & Plunder", cost: 180, tier: 2, desc: "+40% bonus damage to castles, walls, and towers." },
    t2: { name: "Pillager's Rush", cost: 280, tier: 3, desc: "+25% attack speed and 20% lifesteal. Stacks with Runed Blade for 30% total lifesteal." },
  },
  mage:     {
    t1: { name: "Arcane Blast", cost: 220, tier: 2, desc: "Splash radius grows to 1.6 tiles and splash rises to 75%." },
    t2: { name: "Frostfire Bolts", cost: 320, tier: 3, desc: "Hits slow enemies 25% and add +15% spell and magic damage taken for 2s." },
  },
  sniper:   {
    t1: { name: "High-Calibre Shot", cost: 240, tier: 3, desc: "+0.6 tile attack range and +40% bonus damage to heroes." },
    t2: { name: "Headhunter", cost: 300, tier: 3, desc: "25% chance to crit for 2x damage, and +50% damage below 40% HP." },
  },
  knight:   {
    t1: { name: "Plate Barding", cost: 260, tier: 3, desc: "+50% max health." },
    t2: { name: "Heavy Lance", cost: 320, tier: 3, desc: "+50% attack damage and melee hits cleave 35% nearby." },
  },
  ram:      {
    t1: { name: "Ironclad Roof", cost: 240, tier: 3, desc: "Take 35% less damage from towers and ranged attacks." },
    t2: { name: "Siegebreaker Head", cost: 320, tier: 3, desc: "+50% bonus damage to castles and walls." },
  },
  catapult: {
    t1: { name: "Flaming Boulders", cost: 240, tier: 3, desc: "Boulders splash 50% damage to defenders within 1.5 tiles." },
    t2: { name: "Counterweight Arm", cost: 300, tier: 3, desc: "+0.6 tile range and fires 25% faster." },
  },
  cart:     {
    t1: { name: "Reinforced Kegs", cost: 220, tier: 3, desc: "+60% max health and +25% movement speed." },
    t2: { name: "Black Powder Payload", cost: 300, tier: 3, desc: "+40% castle blast damage and no friendly fire." },
  },
  dragon:   {
    t1: { name: "Drake Scales", cost: 340, tier: 3, desc: "+20% max health and +5% armour." },
    t2: { name: "Elder Dragonfire", cost: 420, tier: 3, desc: "+20% attack damage and flame breath splashes 55% in a wider cone." },
  },
};
const UNIT_UP_KEYS = Object.keys(UNIT_UPGRADES);
const unitUpTier = (map, type) => Math.max(0, Math.min(2, (map && map[type]) || 0));
const unitUpDef = (type, tier) => (UNIT_UPGRADES[type] && UNIT_UPGRADES[type][tier === 1 ? "t1" : "t2"]) || null;
const unitUpCost = (type, tier) => (unitUpDef(type, tier) || {}).cost || 0;
const unitUpSpent = map => Object.entries(map || {}).reduce((s, [k, v]) => s + (v >= 1 ? unitUpCost(k, 1) : 0) + (v >= 2 ? unitUpCost(k, 2) : 0), 0);
const unitUpStars = n => (n === 2 ? " ★★" : n === 1 ? " ★" : "");
// Traps are permanent: you buy one once, it stays where you put it and fires once in every battle. At most TRAP_CAP per lord.
const TRAP_CAP = 4, TOWER_CAP = 2, TRAP_DMG = { spike: 300, blade: 220, bomb: 210 };
let BOMB_R = 1.8, SAND_SECS = 8, SNARE_R = 1.5, SNARE_SECS = 3; // bomb splash radius; sand pit hold; snare hero-only trigger/AoE & hold
const TRAP_UP_DMG = [1, 1.3, 1.6, 1.9]; // Armoury Traps upgrade damage multipliers (tiers 0..3)
const TRAP_UP_SNARE = 0.5, TRAP_UP_SAND = 2; // extra seconds per Armoury Traps upgrade tier
const trapUpgradeTier = def => Math.max(0, Math.min(TRAP_UP_DMG.length - 1, (def && def.traps) || 0));
const trapDamage = (type, def) => Math.round((TRAP_DMG[type] || 0) * (TRAP_UP_DMG[trapUpgradeTier(def)] || 1));
const trapSnareSecs = def => Math.round((SNARE_SECS + TRAP_UP_SNARE * trapUpgradeTier(def)) * 10) / 10;
const trapSandSecs = def => SAND_SECS + TRAP_UP_SAND * trapUpgradeTier(def);
const TRAPS = {
  spike: { name: "Spike Pit",  cost: 110, note: `Deals ${TRAP_DMG.spike} damage, ignoring armour, to the first enemy to step in. Fires once each battle.` },
  snare: { name: "Snare",      cost: 70, note: `Triggers on enemy heroes within ${SNARE_R} tiles, rooting enemy heroes in the area for ${SNARE_SECS} seconds. No damage. Sets itself again each battle.` },
  blade: { name: "Blade Trap",  cost: 145, note: `Fires a volley of blades across the lane at anyone who steps on it, dealing ${TRAP_DMG.blade} damage, ignoring armour, to each enemy in it. Fires once each battle.` },
  bomb:  { name: "Bomb Trap",  cost: 160, note: `Explodes when an enemy steps on it, dealing ${TRAP_DMG.bomb} damage, ignoring armour, to every enemy within ${BOMB_R} tiles. Best against clumps. Fires once each battle.` },
  sand:  { name: "Sand Pit",   cost: 80, note: `Only siege engines sink into it: a ram, catapult or powder cart is stuck for ${SAND_SECS} seconds. Soldiers walk over it. Sets itself again each battle.` },
  tower: { name: "Archer Tower Lv1", cost: 160, note: "Stationary defender (max 2). Upgrades to Lv2, then specialize at Lv3 into Archer, Fire, Bomb, Magic, or Sniper." },
};

const UNIT_SIM = {
  footman: { range: 1.1, as: 1.0, spd: 1.4, armor: .25 },
  bowman:  { range: 2.5, as: 1.1, spd: 1.4, armor: 0, shot: "#f1e6c0", vsFlying: 1.25 },
  knight:  { range: 1.1, as: 1.2, spd: 1.05, armor: .25 },
  healer:  { range: 2.5, as: 1.2, spd: 1.3, armor: .05, heal: 30, shot: "#9cf09c" },
  raider:  { range: 1.1, as: .9, spd: 2.2, armor: .12 },
  mage:    { range: 2.8, as: 1.3, spd: 1.3, armor: 0, shot: "#9fd8ff", splash: .5 },
  sniper:  { range: 4.0, as: 1.4, spd: 1.0, armor: .1, shot: "#ffd27a", vsFlying: 1.25 },
  ram:     { range: 1.1, as: 1.25, spd: .8, armor: .1 },
  cart:    { range: 1.0, as: 1, spd: .45, armor: 0 },
  tower:   { range: 3.5, as: 1.3, spd: 0, armor: .25, shot: "#c8d8ff", vsFlying: 1.25 },
  catapult: { range: 2.0, as: 2.8, spd: .5, armor: .05, rammer: 1 }, // sets up two tiles from a castle, then lobs a boulder every 2.8 seconds
  dragon:   { range: 2.8, as: 1.45, spd: 1.35, armor: .25, shot: "#ff7a2a", splash: .45, flying: true },
};

const UNIT_TYPES = { tower: ["pierce", "heavy"], catapult: ["siege", "heavy"], footman: ["blade", "medium"], bowman: ["pierce", "light"], knight: ["blade", "heavy"], healer: ["magic", "light"], raider: ["siege", "medium"], mage: ["magic", "light"], sniper: ["precision", "medium"], ram: ["siege", "heavy"], cart: ["siege", "heavy"], dragon: ["magic", "heavy"] };

const BODY = { tower: [.4, 3.5], catapult: [.46, 4], footman: [.38, 3], guard: [.36, 2.6], militia: [.3, 1.5], knight: [.42, 4.5], raider: [.36, 2.2], mage: [.24, 1], sniper: [.28, 1.4], ram: [.46, 4.2], cart: [.42, 3.5], bowman: [.24, 1], healer: [.24, 1], dragon: [.5, 6], wolf: [.26, 1.2], skel_hero: [.28, 1.4], spirit: [.22, .6], santa: [.54, 6.5],
  "c-warrior": [.38, 3.2], "c-mage": [.26, 1.1], "c-archer": [.26, 1.1], "c-shaman": [.28, 1.3], "c-rogue": [.26, 1.1], "c-paladin": [.38, 3.2], "c-necromancer": [.26, 1.1], "c-zombie": [.42, 4.0] };
const bodyOf = e => BODY[e.key] || [.3, 1.5];

// Towers: each one you own is upgraded on its own. Archer Tower Lv1, then Lv2 (needs a Fortress), then one of five level 3 branches (needs a Citadel).
// Each stage is a full unit entry so the battle, replays and sprites treat it like any other body; it just never moves.
Object.assign(UNITS, {
  tower2: { name: "Archer Tower Lv2", cost: 260, hp: 690, atk: 50, tower: true, noUpgrade: true, note: "Tougher, faster, and harder-hitting than Lv1. Upgrades at Lv3 into Archer, Fire, Bomb, Magic, or Sniper." },
  towerA: { name: "Archer Tower Lv3", cost: 400, hp: 960, atk: 76, tower: true, noUpgrade: true, note: "The strongest plain arrow tower: tough, long reach and a quick, hard shot." },
  towerB: { name: "Bomb Tower", cost: 400, hp: 840, atk: 76, tower: true, noUpgrade: true, note: "Lobs bombs that splash most of their damage on enemies next to the target. Ignores armour. Best against clumps." },
  towerM: { name: "Magic Tower", cost: 400, hp: 780, atk: 84, tower: true, noUpgrade: true, note: "Fires magic bolts. Magic is good against light and heavy armour, but weak against castles and walls." },
  towerF: { name: "Fire Tower", cost: 400, hp: 840, atk: 56, tower: true, noUpgrade: true, note: "Fires burning arrows. Weaker than an Archer Tower Lv3 against soldiers, but does four times the damage to siege engines: rams, catapults and powder carts. Build one to guard against siege." },
  towerS: { name: "Sniper Tower", cost: 400, hp: 740, atk: 162, tower: true, noUpgrade: true, note: "Very long range, very high damage, slow shots. Great against light targets and heroes, poor against heavy armour." },
});
Object.assign(UNIT_SIM, {
  tower2: { range: 3.5, as: 1.2, spd: 0, armor: .25, shot: "#c8d8ff", vsFlying: 1.25 },
  towerA: { range: 3.5, as: 1.1, spd: 0, armor: .3, shot: "#c8d8ff", vsFlying: 1.25 },
  towerB: { range: 3.3, as: 1.7, spd: 0, armor: .3, shot: "#ff9a4a", splash: .7 },
  towerM: { range: 3.5, as: 1.5, spd: 0, armor: .25, shot: "#c89aff" },
  towerF: { range: 3.5, as: 1.3, spd: 0, armor: .25, shot: "#ff6a2a", vsEngine: 4 },
  towerS: { range: 4.5, as: 2.6, spd: 0, armor: .25, shot: "#ffe08a", vsFlying: 1.25 },
});
Object.assign(UNIT_TYPES, { tower2: ["pierce", "heavy"], towerA: ["pierce", "heavy"], towerB: ["pure", "heavy"], towerM: ["magic", "heavy"], towerS: ["precision", "heavy"], towerF: ["pierce", "heavy"] });
Object.assign(UNIT_TIER, { tower2: 1, towerA: 1, towerB: 1, towerM: 1, towerS: 1, towerF: 1 });
Object.assign(BODY, { tower2: [.4, 3.6], towerA: [.4, 3.8], towerB: [.4, 3.6], towerM: [.4, 3.6], towerS: [.38, 3.8], towerF: [.4, 3.6] });
const TOWER_KEYS = ["tower", "tower2", "towerA", "towerB", "towerM", "towerS", "towerF"];
const TOWER_UP = { tower: { to: ["tower2"], cost: 100, tier: 2 }, tower2: { to: ["towerA", "towerF", "towerB", "towerM", "towerS"], cost: 140, tier: 3 } }; // what each stage can become, the gold, and the castle tier it needs
// a tower's stats as the Defences screen lists them
const towerStats = k => { const u = UNITS[k], m = UNIT_SIM[k], ty = UNIT_TYPES[k][0];
  return [["Health", `${u.hp} HP`], ["Damage", `${u.atk} a shot`], ["Shot every", `${m.as}s`], ["Damage a second", `${Math.round(u.atk / m.as)}`], ["Range", `${m.range} tiles`], ["Damage type", ATK_TYPES[ty] ? ATK_TYPES[ty].name : ty],
    ...(m.splash ? [["Splash", `${Math.round(m.splash * 100)}% to the target's neighbours`]] : []), ...(m.vsEngine ? [["Siege engines", `x${m.vsEngine} damage`]] : []), ...(m.vsFlying ? [["Flying units", `x${m.vsFlying} damage`]] : [])]; };
const towerSpent = k => k === "tower" ? UNITS.tower.cost : k === "tower2" ? UNITS.tower.cost + TOWER_UP.tower.cost : UNITS.tower.cost + TOWER_UP.tower.cost + TOWER_UP.tower2.cost; // gold put into a tower so far; selling returns half

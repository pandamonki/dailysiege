// Soldiers and traps: shop data, battle stats, body sizes

const UNITS = {
  footman:  { name: "Footman",        cost: 140, hp: 380, atk: 13, note: "Tough blocker. Slows whatever it fights, and is hard to push past." },
  bowman:   { name: "Bowman",         cost: 170, hp: 150, atk: 16, note: "Ranged hero-hunter: +30% damage to heroes." },
  knight:   { name: "Knight",         cost: 420, hp: 480, atk: 30, note: "Heavy armour. Slow." },
  healer:   { name: "Cleric",         cost: 220, hp: 200, atk: 10, note: "Heals nearby units." },
  spearman: { name: "Spear Thrower",  cost: 230, hp: 340, atk: 22, note: "Tanky short-ranged skirmisher. Hurls heavy javelins from behind a shield." },
  raider:   { name: "Raider",         cost: 240, hp: 380, atk: 30, note: "Fast, tough melee raider. Hits castles hard." },
  mage:     { name: "Battle Mage",    cost: 280, hp: 170, atk: 27, note: "Casts from a distance. Each bolt also splashes half its damage on enemies next to the target." },
  sniper:   { name: "Dwarven Sniper", cost: 360, hp: 170, atk: 48, note: "Slow, deadly shots from very far away. Great against light targets and heroes, poor against heavy armour." },
  ram:      { name: "Battering Ram",  cost: 440, hp: 750, atk: 125, note: "Pushes slowly at castles and ignores soldiers. Hits castles hard, taking about 5 seconds to bring down a tier 1 castle, then moves on to the next one. Very tough.", engine: true },
  cart:     { name: "Powder Cart",    cost: 400, hp: 240, atk: 0, note: "Rolls very slowly at a castle and blows up, enough to flatten a tier 1 castle. The blast hurts every soldier nearby, friend or foe, and also goes off if the cart is destroyed.", engine: true },
  tower:    { name: "Archer Tower Lv1", cost: 150, hp: 270, atk: 15, note: "A stationary defender. Upgrade it to Archer Tower Lv2.", tower: true, noUpgrade: true },
  catapult: { name: "Catapult",       cost: 440, hp: 450, atk: 110, note: "Very slow. Sets up two tiles from a castle, then hurls boulders at it. Hits castles hard from a distance, but cannot fight soldiers, so guard it.", engine: true },
};
const UNIT_TIER = { tower: 1, footman: 1, bowman: 1, knight: 3, raider: 2, healer: 2, spearman: 2, mage: 2, sniper: 3, ram: 3, cart: 3, catapult: 3 }; // barracks tier that unlocks each soldier
// Unit-type upgrades: two tactical tiers per recruitable unit type, applying to every soldier of that type (field, waves, and free wave Footmen).
const UNIT_UPGRADES = {
  footman:  {
    t1: { name: "Tower Shields", cost: 140, tier: 1, desc: "Take 30% less damage from ranged attacks." },
    t2: { name: "Phalanx Pin", cost: 220, tier: 2, desc: "+35% max health and slow aura rises from 35% to 50%." },
  },
  bowman:   {
    t1: { name: "Bodkin Arrows", cost: 160, tier: 1, desc: "Attacks ignore 50% of target armour." },
    t2: { name: "Double Shot", cost: 250, tier: 2, desc: "Every 3rd attack fires a bonus arrow for 75% damage." },
  },
  healer:   {
    t1: { name: "Twin Prayer", cost: 180, tier: 2, desc: "Heals 2 wounded allies per pulse instead of 1." },
    t2: { name: "Sanctuary Chorus", cost: 280, tier: 3, desc: "Heals 3 wounded allies and grants 15% damage reduction for 2s." },
  },
  spearman: {
    t1: { name: "Barbed Javelins", cost: 200, tier: 2, desc: "Javelins slow targets 20% for 2s and deal +25% bonus damage to heroes." },
    t2: { name: "Shield Wall Volley", cost: 320, tier: 3, desc: "+25% max health and take 20% less damage from ranged attacks." },
  },
  raider:   {
    t1: { name: "Torch & Plunder", cost: 180, tier: 2, desc: "+40% bonus damage to castles, walls, and towers." },
    t2: { name: "Pillager's Rush", cost: 280, tier: 3, desc: "+25% attack speed and 20% lifesteal." },
  },
  mage:     {
    t1: { name: "Arcane Blast", cost: 220, tier: 2, desc: "Splash radius grows to 1.6 tiles and splash rises to 75%." },
    t2: { name: "Frostfire Bolts", cost: 320, tier: 3, desc: "Hits slow enemies 25% and deal +15% magic damage taken for 2s." },
  },
  sniper:   {
    t1: { name: "High-Calibre Shot", cost: 240, tier: 3, desc: "+0.6 tile attack range and +40% bonus damage to heroes." },
    t2: { name: "Headhunter", cost: 360, tier: 3, desc: "25% chance to crit for 2x damage, and +50% damage below 40% HP." },
  },
  knight:   {
    t1: { name: "Plate Barding", cost: 260, tier: 3, desc: "+50% max health." },
    t2: { name: "Heavy Lance", cost: 380, tier: 3, desc: "+50% attack damage and melee hits cleave 35% nearby." },
  },
  ram:      {
    t1: { name: "Ironclad Roof", cost: 240, tier: 3, desc: "Take 35% less damage from towers and ranged attacks." },
    t2: { name: "Siegebreaker Head", cost: 360, tier: 3, desc: "+50% bonus damage to castles and walls." },
  },
  catapult: {
    t1: { name: "Flaming Boulders", cost: 240, tier: 3, desc: "Boulders splash 50% damage to defenders within 1.5 tiles." },
    t2: { name: "Counterweight Arm", cost: 360, tier: 3, desc: "+0.6 tile range and fires 25% faster." },
  },
  cart:     {
    t1: { name: "Reinforced Kegs", cost: 220, tier: 3, desc: "+60% max health and +25% movement speed." },
    t2: { name: "Black Powder Payload", cost: 340, tier: 3, desc: "+40% castle blast damage, wider blast, and no friendly fire." },
  },
};
const UNIT_UP_KEYS = Object.keys(UNIT_UPGRADES);
const unitUpTier = (map, type) => Math.max(0, Math.min(2, (map && map[type]) || 0));
const unitUpDef = (type, tier) => (UNIT_UPGRADES[type] && UNIT_UPGRADES[type][tier === 1 ? "t1" : "t2"]) || null;
const unitUpCost = (type, tier) => (unitUpDef(type, tier) || {}).cost || 0;
const unitUpSpent = map => Object.entries(map || {}).reduce((s, [k, v]) => s + (v >= 1 ? unitUpCost(k, 1) : 0) + (v >= 2 ? unitUpCost(k, 2) : 0), 0);
const unitUpStars = n => (n === 2 ? " ★★" : n === 1 ? " ★" : "");
// Traps are permanent from TRAPS_V2_FROM: you buy one once, it stays where you put it and fires once in every battle. At most TRAP_CAP per lord.
// Plans fought from that day are stamped trapV2 and use the stronger damage; older battles replay with the old numbers.
let TRAPS_V2_FROM = "2026-11-17"; const trapsV2For = d => String(d) >= TRAPS_V2_FROM;
const TRAP_CAP = 4, TOWER_CAP = 2, TRAP_DMG = { spike: 150, blade: 90, bomb: 100 }, TRAP_DMG_V1 = { spike: 90, blade: 60 };
const BOMB_R = 1.6, SAND_SECS = 6; // the bomb hits everything this close to whoever sets it off; the sand pit holds a siege engine this long
const TRAPS = {
  spike: { name: "Spike Pit",  cost: 60, note: `Deals ${TRAP_DMG.spike} damage, ignoring armour, to the first enemy to step in. Fires once each battle.` },
  snare: { name: "Snare",      cost: 40, note: "Holds the first enemy to step in for 3 seconds. No damage. Sets itself again each battle." },
  blade: { name: "Blade Trap",  cost: 90, note: `Fires a volley of blades across the lane at anyone who steps on it, dealing ${TRAP_DMG.blade} damage, ignoring armour, to each enemy in it. Fires once each battle.` },
  bomb:  { name: "Bomb Trap",  cost: 110, note: `Explodes when an enemy steps on it, dealing ${TRAP_DMG.bomb} damage, ignoring armour, to every enemy within ${BOMB_R} tiles. Best against clumps. Fires once each battle.` },
  sand:  { name: "Sand Pit",   cost: 80, note: `Only siege engines sink into it: a ram, catapult or powder cart is stuck for ${SAND_SECS} seconds. Soldiers walk over it. Sets itself again each battle.` },
  tower: { name: "Archer Tower Lv1", cost: 150, note: "A stone tower that stands where you place it and shoots enemies in range. It never moves, so it holds the ground without pushing out. Upgrade each one: first to Archer Tower Lv2, then to one of five Lv3 towers: Archer, Fire, Bomb, Magic or Sniper. You can own 2. Towers work best close together and near your castle, backed by your soldiers: alone they can pick off a straggler or two but will not stop an army." },
};

const UNIT_SIM = {
  footman: { range: 1.1, as: 1.0, spd: 1.4, armor: .25 },
  bowman:  { range: 1.8, as: 1.1, spd: 1.4, armor: 0, shot: "#f1e6c0" },
  knight:  { range: 1.1, as: 1.2, spd: 1.05, armor: .25 },
  healer:   { range: 1.6, as: 1.2, spd: 1.3, armor: .05, heal: 30, shot: "#9cf09c" },
  spearman: { range: 1.45, as: 1.15, spd: 1.45, armor: .20, shot: "#d8c8a0" },
  raider:   { range: 1.1, as: .9, spd: 2.2, armor: .05 },
  mage:    { range: 1.8, as: 1.7, spd: 1.3, armor: 0, shot: "#9fd8ff", splash: .5 },
  sniper:  { range: 2.0, as: 2.4, spd: 1.0, armor: .1, shot: "#ffd27a" },
  ram:     { range: 1.1, as: 1.25, spd: .8, armor: .1 },
  cart:    { range: 1.0, as: 1, spd: .45, armor: 0 },
  tower:   { range: 2.0, as: 1.3, spd: 0, armor: .25, shot: "#c8d8ff" },
  catapult: { range: 2.0, as: 3.5, spd: .5, armor: .05, rammer: 1 }, // sets up two tiles from a castle, then lobs a boulder every 3.5 seconds
};

const UNIT_TYPES = { tower: ["pierce", "heavy"], catapult: ["siege", "heavy"], footman: ["blade", "medium"], bowman: ["pierce", "light"], knight: ["blade", "heavy"], healer: ["magic", "light"], spearman: ["pierce", "medium"], raider: ["siege", "medium"], mage: ["magic", "light"], sniper: ["precision", "medium"], ram: ["siege", "heavy"], cart: ["siege", "heavy"] };

const BODY = { tower: [.4, 3.5], catapult: [.46, 4], footman: [.38, 3], guard: [.36, 2.6], militia: [.3, 1.5], knight: [.42, 4.5], spearman: [.34, 2.4], raider: [.36, 2.2], mage: [.24, 1], sniper: [.28, 1.4], ram: [.46, 4.2], cart: [.42, 3.5], bowman: [.24, 1], healer: [.24, 1], wolf: [.26, 1.2], skel_hero: [.28, 1.2], spirit: [.22, 0.8], santa: [.54, 6.5],
  "c-warrior": [.38, 3.2], "c-mage": [.26, 1.1], "c-archer": [.26, 1.1], "c-shaman": [.28, 1.3], "c-rogue": [.26, 1.1], "c-paladin": [.38, 3.2], "c-necromancer": [.26, 1.1] };
const bodyOf = e => BODY[e.key] || [.3, 1.5];

// Towers: each one you own is upgraded on its own. Archer Tower Lv1, then Lv2 (needs a Fortress), then one of five level 3 branches (needs a Citadel).
// Each stage is a full unit entry so the battle, replays and sprites treat it like any other body; it just never moves.
Object.assign(UNITS, {
  tower2: { name: "Archer Tower Lv2", cost: 250, hp: 345, atk: 25, tower: true, noUpgrade: true, note: "Longer reach and a faster, harder shot than Lv1. Upgrade it again to pick one of five Lv3 towers." },
  towerA: { name: "Archer Tower Lv3", cost: 400, hp: 480, atk: 38, tower: true, noUpgrade: true, note: "The strongest plain arrow tower: tough, long reach and a quick, hard shot." },
  towerB: { name: "Bomb Tower", cost: 400, hp: 420, atk: 38, tower: true, noUpgrade: true, note: "Lobs bombs that splash most of their damage on enemies next to the target. Ignores armour. Best against clumps." },
  towerM: { name: "Magic Tower", cost: 400, hp: 360, atk: 38, tower: true, noUpgrade: true, note: "Fires magic bolts. Magic is good against light and heavy armour, but weak against castles and walls." },
  towerF: { name: "Fire Tower", cost: 400, hp: 420, atk: 28, tower: true, noUpgrade: true, note: "Fires burning arrows. Weaker than an Archer Tower Lv3 against soldiers, but does four times the damage to siege engines: rams, catapults and powder carts. Build one to guard against siege." },
  towerS: { name: "Sniper Tower", cost: 400, hp: 330, atk: 81, tower: true, noUpgrade: true, note: "Very long range, very high damage, slow shots. Great against light targets and heroes, poor against heavy armour." },
});
Object.assign(UNIT_SIM, {
  tower2: { range: 2.0, as: 1.2, spd: 0, armor: .25, shot: "#c8d8ff" },
  towerA: { range: 2.0, as: 1.1, spd: 0, armor: .3, shot: "#c8d8ff" },
  towerB: { range: 1.8, as: 2.0, spd: 0, armor: .3, shot: "#ff9a4a", splash: .7 },
  towerM: { range: 2.0, as: 1.5, spd: 0, armor: .25, shot: "#c89aff" },
  towerF: { range: 2.0, as: 1.3, spd: 0, armor: .25, shot: "#ff6a2a", vsEngine: 4 },
  towerS: { range: 2.0, as: 3.0, spd: 0, armor: .25, shot: "#ffe08a" },
});
Object.assign(UNIT_TYPES, { tower2: ["pierce", "heavy"], towerA: ["pierce", "heavy"], towerB: ["pure", "heavy"], towerM: ["magic", "heavy"], towerS: ["precision", "heavy"], towerF: ["pierce", "heavy"] });
Object.assign(UNIT_TIER, { tower2: 1, towerA: 1, towerB: 1, towerM: 1, towerS: 1, towerF: 1 });
Object.assign(BODY, { tower2: [.4, 3.6], towerA: [.4, 3.8], towerB: [.4, 3.6], towerM: [.4, 3.6], towerS: [.38, 3.8], towerF: [.4, 3.6] });
const TOWER_KEYS = ["tower", "tower2", "towerA", "towerB", "towerM", "towerS", "towerF"];
const TOWER_UP = { tower: { to: ["tower2"], cost: 100, tier: 2 }, tower2: { to: ["towerA", "towerF", "towerB", "towerM", "towerS"], cost: 150, tier: 3 } }; // what each stage can become, the gold, and the castle tier it needs
// a tower's stats as the Defences screen lists them
const towerStats = k => { const u = UNITS[k], m = UNIT_SIM[k], ty = UNIT_TYPES[k][0];
  return [["Health", `${u.hp} HP`], ["Damage", `${u.atk} a shot`], ["Shot every", `${m.as}s`], ["Damage a second", `${Math.round(u.atk / m.as)}`], ["Range", `${m.range} tiles`], ["Damage type", ATK_TYPES[ty] ? ATK_TYPES[ty].name : ty],
    ...(m.splash ? [["Splash", `${Math.round(m.splash * 100)}% to the target's neighbours`]] : []), ...(m.vsEngine ? [["Siege engines", `x${m.vsEngine} damage`]] : [])]; };
const towerSpent = k => k === "tower" ? 150 : k === "tower2" ? 250 : 400; // gold put into a tower so far; selling returns half

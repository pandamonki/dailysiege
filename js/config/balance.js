// Balance numbers: slots, castle tiers, walls, income, XP, damage table, militia

const OP_MAX = 5, SLOT_START = 3, SLOT_MAX = 8;
const SLOT_COSTS = [0, 0, 0, 60, 100, 160, 240, 340]; // gold for bed n+1 is SLOT_COSTS[n] (n beds owned)
const slotCost = n => SLOT_COSTS[Math.min(n, SLOT_COSTS.length - 1)];
// From SUPPLY_V2_FROM (the week of 16 Nov 2026): no more beds. Every lord can field FIELD_MAX soldiers on the map, and buys the three
// reinforcement waves instead, in order, each opening that wave's soldier slots. Beds already bought are refunded.
// Testing mode. On: once the host has sealed, a "Begin battle now" button fights the day's battle at once and moves the war on a
// day (the game's clock runs testSkew days ahead of the calendar; the normal schedule carries on from there). Off: the button is
// hidden and the server refuses it.
const TEST_MODE = false;
const FESTIVE_HATS = false; // seasonal Christmas hats overlay on all hero sprites
const FESTIVE_MAP = false;  // seasonal Christmas snowy map and festive trees visual
const SANTA_BOSS = false;   // neutral Santa boss guarding the central hill
const SANTA_EVENT_FROM = "2026-12-19"; // activates in the planning phase after the 18 Dec battle
const currentEventDay = () => {
  try {
    if (typeof isLive === "function" && isLive() && typeof liveClock === "function") return liveClock().planDay;
    if (typeof localDateKey === "function") return localDateKey();
  } catch (e) {}
  return "";
};
const santaFor = d => SANTA_BOSS && (typeof anyEventFeatureActive === "function" ? anyEventFeatureActive("santaBoss", d) : String(d) >= SANTA_EVENT_FROM);
const santaNow = () => santaFor(currentEventDay());
const festiveHatsNow = () => FESTIVE_HATS && (typeof anyEventFeatureActive === "function" ? anyEventFeatureActive("festiveHats", currentEventDay()) : santaNow());
const DAY_MS = 864e5;
let SUPPLY_V2_FROM = "2026-11-16"; const supplyV2For = d => String(d) >= SUPPLY_V2_FROM;
const FIELD_MAX = 6, RESERVE_MAX = 6, WAVE_UNLOCK_COSTS = [0, 0, 0];
let CAPTAIN_HP_MUL = 1.3, CAPTAIN_ATK_MUL = 1.3; // Captain slot: +30% HP and damage, plus 1 item slot (all item effects at 50%)
let CD_MUL_MIN = .55; // maximum 45% total hero cooldown reduction across Charm, Chrono Relic, and Arcane Surge
let CHARM_SPD = 1.1, CHARM_CD = .9, CHARM_RESPAWN = .65; // Armoury Charm tiers: +10% hero speed, 10% shorter cooldowns, 35% shorter respawn

// ---- castle tiers, walls, shop items, hero levelling, gold ----
const CASTLE_TIERS = [
  { name: "Castle", cost: 0, hp: 1, note: "Where every lord begins. Earns base pay of 380 gold after day 1, growing 100 a day." },
  { name: "Fortress", cost: 320, hp: 1.15, note: "+15% castle health, +80 gold a day, and unlocks Wave 2. Opens tier 2 gear, Arrow Slits, Bastions and stronger timber walls." },
  { name: "Citadel", cost: 520, hp: 1.3, note: "+30% castle health, +160 gold a day, and unlocks Wave 3. Opens tier 3 gear, tier 3 units, the Ballista and stone walls." },
];
const CASTLE_INCOME = [0, 80, 160]; // extra gold a day for each castle tier
const UPGRADE_NEEDS = { weapon: [1, 2, 3], armour: [1, 2, 3], charm: [1, 2, 3], walls: [1, 2], tower: [2, 3] }; // castle tier each upgrade tier needs
const WALL_TIERS = [{ name: "Palisade", hp: 200 }, { name: "Timber Wall", hp: 350 }, { name: "Stone Wall", hp: 500 }]; // from the defences update (plans stamped trapV2); earlier battles replay with WALL_HP_V1
const WALL_HP_V1 = [200, 340, 520];
let WALL_COST = 50; const WALL_CAP = 6, WALL_CAP_V2 = 5, TRAP_CAP_V2 = 4, wallLimit = tier => (typeof mapV2Now === "function" && mapV2Now() ? WALL_CAP_V2 : WALL_CAP); // from MAP_V2_FROM: 5 walls and 4 traps a battle
const trapLimit = () => (typeof mapV2Now === "function" && mapV2Now() ? TRAP_CAP_V2 : Infinity);
function wallTiles(r, c, dir) { return [[r, c]]; } // one block; dir only sets which way the barrier runs

let MIN_GAIN = 2, MIN_GAIN_V2 = 3; // every hero gains at least this many levels after each battle (3 from lvlV2)
let XP_CAP_V2 = 4; // most levels a day from lvlV2 (was XP_CAP)
const XP_V2 = [130, 0], xpNeedV2 = L => XP_V2[0] + XP_V2[1] * (L - 1); // lvlV2: a flat 130 experience a level, so a busy hero reaches 4 levels in a battle (about a third of heroes on 8-lord bot wars)
const xpCapFor = d => (lvlV2For(d) ? XP_CAP_V2 : XP_CAP), xpCapNow = () => (lvlV2Now() ? XP_CAP_V2 : XP_CAP);
const XP_CAP = 3, xpNeed = L => 90 + 45 * (L - 1), hpLv = L => 1 + .08 * (L - 1), atkLv = L => 1 + .06 * (L - 1);
let HOLD_END = 180; // orders to hold the battleground last 3 minutes, then armies march on castles
let CTR_BONUS = 1.25; // any hero standing on the battleground earns 25% more gold and XP, held or contested
const CTR_R = 2.0; // the centre: bonus XP and gold for whoever holds it
const GOLD_KILL = { unit: 3, militia: 2, summon: 1, guard: 3 };
let UNIT_KILL_GOLD_PCT = .05; // unit kill gold: 5% of unit cost
let CASTLE_KILL_GOLD = 35, CASTLE_KILL_PER_LVL = 2; // castle kill gold: base + per victim hero level
const castleKillGold = lvl => CASTLE_KILL_GOLD + CASTLE_KILL_PER_LVL * Math.max(1, lvl || 1);
let SANTA_GOLD_BASE = 60, SANTA_GOLD_PER_DAY = 30; // Santa kill gold: base + per day
let CATCHUP_GOLD_BASE = 80, CATCHUP_GOLD_EXTRA = 140; // catch-up bonus for bottom 30% lords
let START_GOLD = 450; // day 1 starting gold
let BASE_INCOME = 380, INCOME_RAMP = 100; // pay after battle 1, and how much it grows with each day of the week
const baseIncome = d => BASE_INCOME + INCOME_RAMP * (Math.max(1, d) - 1); // base pay earned after the battle of day d
const startGold = dayNo => { let g = START_GOLD; for (let d = 1; d < dayNo; d++) g += baseIncome(d); return g; }; // what a lord who joins on day dayNo starts with
const curDayNo = () => (typeof isLive === "function" && isLive()) ? liveClock().dayNo : DAY; // the day being planned
function catchUpGold(n, idxFromBottom) { const k = Math.max(1, Math.round(n * .3)); return idxFromBottom < k ? Math.round(CATCHUP_GOLD_BASE + CATCHUP_GOLD_EXTRA * (1 - idxFromBottom / k)) : 0; }

let HERO_KILL_BASE = 15, HERO_KILL_PER_LVL = 2; // base hero kill gold: 15 + 2 per hero level
const BOUNTY = { base: 15, rank: [40, 25, 15], perLvl: 3, dayScale: .2 }; // top-3 leaderboard bounty; rank bonus scales by day (0.5x day 1 -> 1.7x day 7)
const bountyDayMul = dayNo => .5 + (BOUNTY.dayScale || 0) * (Math.max(1, dayNo || 1) - 1);
const bountyGold = (rank, lvl, dayNo) => {
  if (!rank || rank > 3) return 0;
  const d = dayNo != null ? dayNo : (typeof isLive === "function" && isLive() ? liveClock().dayNo : (typeof DAY === "number" ? DAY : 1));
  return Math.round(BOUNTY.base + BOUNTY.rank[rank - 1] * bountyDayMul(d) + BOUNTY.perLvl * (lvl || 1));
};
const bountyHeroGold = (rank, lvl, dayNo) => Math.round(bountyGold(rank, lvl, dayNo) / 3);
// Increasing team bounty for fixed-team modes (Two Sides, Teams of 2/3, Rich vs Poor):
// each consecutive day a team wins raises the bonus gold paid for slaying their heroes or razing their castles.
const TEAM_BOUNTY = { castleBase: 60, castleStep: 40, heroBase: 25, heroStep: 15, maxStreak: 5 };
const teamBountyCastle = streak => (streak > 0 ? TEAM_BOUNTY.castleBase + TEAM_BOUNTY.castleStep * (Math.min(streak, TEAM_BOUNTY.maxStreak) - 1) : 0);
const teamBountyHero = streak => (streak > 0 ? TEAM_BOUNTY.heroBase + TEAM_BOUNTY.heroStep * (Math.min(streak, TEAM_BOUNTY.maxStreak) - 1) : 0);
// damage types: every attack has a type, every body has an armour class
const ATK_TYPES = {
  blade:     { name: "Blade",     note: "Swords and claws. Best against medium armour." },
  pierce:    { name: "Pierce",    note: "Arrows. Shreds light armour, glances off medium." },
  magic:     { name: "Magic",     note: "Spells. Good against light and heavy armour." },
  precision: { name: "Precision", note: "Daggers. Deadly to light armour, poor against heavy." },
  siege:     { name: "Siege",     note: "Axes and rams. Built for castles." },
  pure:      { name: "Pure",      note: "Traps and attrition. Ignores armour class." },
  hero:      { name: "Hero",      note: "Strong against light, medium and heavy armour. Weaker against heroes and fortifications." },
};
const ARMOUR_TYPES = { light: "Light", medium: "Medium", heavy: "Heavy", fortified: "Fortified", hero: "Hero" };
const TYPE_TABLE = {
  blade:     { light: 1.15, medium: 1.25, heavy: .9,  fortified: .5,  hero: .9 },
  pierce:    { light: 1.5,  medium: .75,  heavy: .9,  fortified: .35, hero: .9 },
  magic:     { light: 1,    medium: 1,    heavy: 1.25, fortified: .35, hero: .9 },
  precision: { light: 1.5,  medium: 1.2,  heavy: 1,    fortified: .45, hero: .9 },
  siege:     { light: .9,   medium: .75,  heavy: 1,    fortified: 1.5, hero: .8 },
  pure:      { light: 1,    medium: 1,    heavy: 1,   fortified: 1,   hero: 1 },
  hero:      { light: 1.45, medium: 1.45, heavy: 1.45, fortified: .85, hero: .85 },
};
// The damage chart and combat use the same matchup, including the magic buff against fortifications.
let MAGIC_VS_FORT = .6;
const typeMultiplier = (attack, armour, v4 = true) =>
  v4 && attack === "magic" && armour === "fortified" ? MAGIC_VS_FORT : TYPE_TABLE[attack][armour];
// Hero class (plans stamped balV5, from BAL_V5_FROM): every hero attacks with the Hero type and wears Hero armour, whatever its class, so no
// soldier is a hard counter. Ability hits that name their own type (pure poison, siege blasts) keep it. Before then CLASS_TYPES applied.
const heroTypes = (cls, v5) => (v5 ? ["hero", "hero"] : CLASS_TYPES[cls]);

let HERO_GUARD = .9;     // heroes take 10% less from soldiers, so massed bowmen can't melt them
const FINISH_AT = .5, FINISH_BONUS = 1; // Rogue execute bonus removed
// castles send out militia waves through the battle (keeps fights going after the armies trade)
const MILITIA = { first: 35, every: 25, count: 2, hp: 150, atk: 11 };
// global balance knobs: movement speed, time between attacks, ability cooldowns, castle health
const BAL = { move: .60, swing: 1.15, cd: 1.1, castleHp: 600, castleAtk: 30, castleRange: 3.5, castleRangeBallista: 4.5 };
// Sudden death: at SD_AT (5:00) every surviving hero and soldier from a living castle is carried to the centre arena, a SD_COUNT second countdown runs, then it is a fight to the death capped at SD_LEN (2:00)
let SD_AT = 300; const SD_COUNT = 5, SD_LEN = 120;
let SUDDEN_V1_FROM = "2026-11-15"; const suddenV1For = d => String(d) >= SUDDEN_V1_FROM;
// Sudden death v2 (plans stamped sdV2, battles from SUDDEN_V2_FROM): the arena is half the size and nobody can leave it, everyone drawn in is topped up to half health, and a hero who falls in it shows no respawn timer (they never come back).
// The same battles stamp wallV2: every fence blocks everyone, its owner's soldiers too, and they find a way round through the gaps.
let SUDDEN_V2_FROM = "2026-11-19"; const suddenV2For = d => String(d) >= SUDDEN_V2_FROM;
const ENGINE_ALERT = 3; // engines v2: an enemy siege engine this close to your castle (in tiles) becomes everyone's first target
const sdArenaR = (n, v2) => (3 + n * .4 + 3.2) * (v2 ? .5 : 1); // the red ring's radius in tiles for n lords
const SUDDEN = 100, TMAX = 320, FRAME_DT = .2, BURST_MIN = 560;

// kill streaks: the battle sim names a streak as it happens, so the table lives with the balance numbers
const STREAKS = [[4, "Quad Squad"], [6, "Mowing the Lawn"], [8, "Pitchfork Panic"], [11, "Heads Will Roll"], [15, "Butcher of the Realm"], [20, "Daily Siege Legend"]]; // [kill weight in a chain, name]

// Hero skill trees (version 3 heroes): three trees per class, six nodes per tree, base stats, learning rules.
// Spec: docs/hero-skill-trees.md. The numbers here are the single source for the battle sim, the hero screen and the bots.
// Battles fought before HERO_V3_FROM keep the old abilities (ABIL in sim/battle.js); nothing here touches them.

// The first day heroes use skill trees (battles on or after this day; earlier saved battles replay with the old abilities).
let HERO_V3_FROM = "2026-11-12"; const heroV3For = d => String(d) >= HERO_V3_FROM;
const MAX_HERO_LVL_V3 = 15; let MAX_HERO_LVL_V4 = 25, TREE_ULT_LVL = 12; // the ultimate needs hero level 12 (day 4 for a hero that levels fast, day 5 for the rest)
const heroMaxLvl = (v3, v4) => (v3 ? (v4 ? MAX_HERO_LVL_V4 : MAX_HERO_LVL_V3) : MAX_HERO_LVL); // v4: faster levelling (lvlV2), up to level 25
// per-level growth: level 15 is about the old level 21 with partial Vigour
// faster levelling (lvlV2, v4 = true): each level after the first adds 7% of base health and 8% of base attack
let HP_STEP_V4 = .07, ATK_STEP_V4 = .08;
const hpLvV3 = (L, v4) => v4 ? 1 + HP_STEP_V4 * (L - 1) : 1 + .12 * (L - 1), atkLvV3 = (L, v4) => v4 ? 1 + ATK_STEP_V4 * (L - 1) : 1 + .09 * (L - 1);

// node order inside a tree: T1 passive, T2 trigger, T2b side talent, T3 synergy, T3b side talent, T4 ultimate
const TREE_NODE = ["t1", "t2", "t2b", "t3", "t3b", "t4"];
const TREE_MAX = [4, 4, 2, 2, 1, 1];   // ranks
const TREE_NEED = [0, 2, 2, 6, 6, 10]; // points already spent in this tree (side talents count; the base skill does not). T3/T3b also require 2+ points in layer 2 (T2/T2b)
const TREE_PRE = [-1, 0, 1, 1, 3, 3];  // index of the node that needs at least one rank first (side talents require 1 pt in their adjacent skill)
const TREE_BKEY = ["b1", "b2", "b3"];
const BASE_BI = 3, BASE_MAX = 3; // the base skill is a fourth "row" of the tree: tree.base is its rank, and e.tr[3][0] in the sim. One point in it opens the three branches.

// N(name, kind, icon, description, values, art, cooldown)
//   description: {0}, {1} ... are replaced by the rank's value from values[0], values[1] ...
//   art: [colour, symbol, effect, radius, "t" to play it on the target] for the spell animation of active skills
const TN = (name, kind, ic, desc, v, art, cd) => ({ name, kind, ic, desc, v: v || [], art: art || null, cd: cd || 0 });

const TREES = {
  warrior: [
    { id: "vanguard", name: "Vanguard", role: "Protector", nodes: [
      TN("Iron Clad", "passive", "warrior_a2", "+{0}% max health. Take {1}% less physical damage.", [[7.5, 12.5, 18.75], [5, 8.75, 12.5]]),
      TN("Taunting Shout", "trigger", "warrior_a3", "Taunts enemies within 2 tiles for 3s (half on heroes) and shields you for {0}% max health for 6s. Casts itself when an enemy is within 2 tiles.", [[10, 13.75, 18.75]], ["#e2a33c", "horn", "ring", 2], 14),
      TN("Shield Bash", "trigger", "warrior_a1", "Bashes the nearest enemy hero (or else enemy) within reach for {0} + attack x.5, stuns it for .5s, and shields you for {1}% max health for 4s. Casts itself when one is within reach.", [[37.5, 56.25], [7.5, 12.5]], ["#7fb2ff", "shield", "burst", 1.2, "t"], 12),
      TN("Unyielding Stance", "synergy", "warrior_a2", "While you hold a shield, your soldiers within 2 tiles take {0}% less damage, and each Taunting Shout shields them for {1}% of your shield.", [[10, 15], [12.5, 18.75]]),
      TN("Spiked Bulwark", "passive", "warrior_a2", "While you hold a shield, reflect 15% of melee damage taken."),
      TN("Fortress Wall", "ultimate", "warrior_ult", "A dome of radius 2.5 for 7s. Allies inside take 60% less damage from ranged attackers and heal 3% max health a second; you stand and fight while inside. Fires when 2+ nearby allies are in combat and taking damage (or when low health or in sudden death).", [], ["#7fb2ff", "shield", "shield", 2.5], 85),
    ] },
    { id: "berserker", name: "Berserker", role: "Reckless carry", nodes: [
      TN("Cleave", "passive", "warrior_a1", "Basic attacks also hit up to 2 enemies within 1.2 tiles of the target for {0}% damage.", [[25, 35, 43.75]]),
      TN("Executioner's Whirlwind", "trigger", "warrior_a1", "Spin for 2s, hitting everything within 1.6 tiles for {0} + attack x.4 every .5s. A hero kill refunds half the cooldown. Casts itself when 2+ enemies or an enemy hero are within 1.5 tiles.", [[27.5, 37.5, 47.5]], ["#d9d9e0", "slash", "arc", 1.8], 10),
      TN("Bloodthirst", "passive", "warrior_a1", "Each kill heals you for {0}% of your max health.", [[3.75, 6.25]]),
      TN("Blood Rage", "synergy", "warrior_a3", "Kills by you or your melee soldiers within 3 tiles give +{0}% attack speed, up to 6 stacks (6s), but you take 3% more damage per stack.", [[5, 6.25]]),
      TN("Unstoppable", "passive", "warrior_a3", "Slows and roots on you last 40% shorter. Below 30% health you deal +15% damage."),
      TN("Avatar of War", "ultimate", "warrior_ult", "For 6s you cannot drop below 1 health, ignore crowd control, stand and fight, attack 55% faster, gain 20% lifesteal, and your attacks splash and stun soldiers. Fires below 55% health in combat (or in sudden death).", [], ["#ffe082", "sunburst", "pillar", 1.4], 85),
    ] },
    { id: "tactician", name: "Tactician", role: "Siege commander", nodes: [
      TN("Marching Cadence", "passive", "warrior_a3", "Your soldiers move +{0}% faster until their first attack or first hit taken.", [[10, 17.5, 25]]),
      TN("Command Banner", "trigger", "warrior_a3", "Plants a banner for 10s, slamming nearby foes for 60 + attack x.6. Allies within 3.5 tiles of it deal +{0}% damage to the toughest enemy near the banner. Casts itself when an enemy is within 3 tiles.", [[15, 22.5, 31.25]], ["#e2a33c", "horn", "ring", 3.5], 16),
      TN("Inspiring Presence", "passive", "warrior_a3", "Your soldiers within 3 tiles of you deal +{0}% damage, and while 2+ own soldiers are within 3 tiles you take 18% less damage and attack 12% faster.", [[17.5, 30]]),
      TN("Sapper Coordination", "synergy", "warrior_a1", "Inside a Command Banner, units deal +{0}% damage to castles and walls.", [[18.75, 31.25]]),
      TN("Fear", "passive", "warrior_a3", "Planting a Command Banner stuns enemy soldiers within 2 tiles for 1s."),
      TN("Rallying Charge", "ultimate", "warrior_ult", "For 8s you and your soldiers gain +60% speed, crowd-control immunity, and a 15% max-health shield, and your soldiers deal +50% damage with a .8s stun on their first strike. Fires with 1+ soldiers closing on enemies or a castle within 5 tiles (or in sudden death).", [], ["#e2a33c", "horn", "ring", 4], 75),
    ] },
  ],
  shaman: [
    { id: "storm", name: "Storm", role: "Swarm-breaker", nodes: [
      TN("Static Surge", "passive", "shaman_a2", "Basic attacks deal +{0}% damage and arc to 1 enemy within 2 tiles for {1}%.", [[5, 8.75, 12.5], [37.5, 50, 62.5]]),
      TN("Chain Lightning", "trigger", "shaman_a2", "A bolt chains up to {0} targets for {1} + attack x.5 magic damage (x.85 per jump) and slows them 20% for 4s. Casts itself on an enemy hero, or where 2+ enemies stand together, within 4.5 tiles.", [[3, 4, 4], [100, 125, 150]], ["#9fd0ff", "bolt", "bolt", 1, "t"], 10),
      TN("Stormcharged", "passive", "shaman_a2", "Your attacks and spells deal +{0}% damage to slowed enemies.", [[18.75, 31.25]]),
      TN("Conductive Discharge", "synergy", "shaman_a2", "Targets hit by Chain Lightning take +{0}% damage from allied bowmen, mages, snipers and centaurs for 8s.", [[15, 25]]),
      TN("Overload", "passive", "shaman_a2", "Chain Lightning jumps to 2 more targets."),
      TN("Chrono-Storm", "ultimate", "shaman_ult", "A storm of radius 3 for 6s that pulls enemies in, burns them and cuts their attack speed by 40%. Drops on the densest fighting clump (and castles if in reach) within 4.5 tiles, or when low health or in sudden death.", [], ["#9fd0ff", "bolt", "nova", 3, "t"], 120),
    ] },
    { id: "totemic", name: "Totemic", role: "Zone anchor", nodes: [
      TN("Grounding Totem", "passive", "shaman_a1", "Every 10s in combat, plants a totem for 8.5s. Allies within 2.5 tiles take {0}% less physical damage and heal {1} a second.", [[7.5, 11.25, 15], [6.25, 10, 13.75]], ["#7fe08a", "totem", "heal", 2.5]),
      TN("Earthgrab Totem", "trigger", "shaman_a1", "Roots up to {0} nearby enemies for {1}s (half on heroes and siege). Casts itself when an enemy comes within 3 tiles.", [[2, 3, 3], [2.5, 3.125, 3.75]], ["#8a5a2b", "totem", "ring", 3], 16),
      TN("Ward Totem", "passive", "shaman_a1", "Each Grounding Totem blocks the first {0} enemy hero attacks aimed at allies inside it.", [[1, 3]]),
      TN("War Drum Pulse", "synergy", "shaman_a3", "While a Grounding Totem stands, every 4s your soldiers within 4 tiles gain +{0}% attack speed for 4s, and allies inside the totem gain +{1}% magic resist.", [[15, 25], [12.5, 22.5]]),
      TN("Healing Spring", "passive", "shaman_a1", "Grounding Totem heals 50% more."),
      TN("Totem of the Titan", "ultimate", "shaman_a1", "A relic for 8s that soaks 80% of damage aimed at nearby allies and pulses stuns; you stand and fight beside it. Fires when 2+ nearby allies are in combat and taking damage (or when low health or in sudden death).", [], ["#7fe08a", "totem", "heal", 3], 85),
    ] },
    { id: "ancestral", name: "Ancestral", role: "Life-drain bruiser", nodes: [
      TN("Spirit Leech", "passive", "shaman_a3", "Heal for {0}% of health lost to your direct hits. Stacks with Vampiric Fang. Damage over time is excluded.", [[7.5, 12.5, 18.75]]),
      TN("Ancestral Grasp", "trigger", "shaman_a3", "Drains the 3 nearest enemies within 3 tiles for {0} + attack x.7 and shields you for the total for 6s. Casts itself when an enemy is within 3 tiles.", [[62.5, 81.25, 100]], ["#c9a0ff", "blood", "swirl", 3], 13),
      TN("Hex", "trigger", "shaman_a3", "An enemy hero deals 20% less damage for {0}s. Casts itself when an enemy hero is within 3 tiles.", [[2.5, 3.75]], ["#c9a0ff", "skull", "swirl", 1.2, "t"], 13),
      TN("Last Stand Offering", "synergy", "shaman_a3", "While your castle or you are below 45% health, Spirit Leech is x{0} and you attack {1}% faster.", [[1.875, 2.5], [18.75, 31.25]]),
      TN("Blood Pact", "passive", "shaman_a3", "Your soldiers within 4 tiles heal for 10% of the health they take from enemies. Stacks with lifesteal."),
      TN("Spirit Wolves", "ultimate", "shaman_ult", "Stuns enemies within 2 tiles and summons 3 wolves for 28s that heal you for 15% of the health their bites take. Triggers within 3.5 tiles of an enemy hero or 4 foes you can fight, or near a hostile castle. One nearby foe is enough at 65% health or less, or in sudden death.", [], ["#c9d6e3", "wolf", "swirl", 2.2], 120),
    ] },
  ],
  rogue: [
    { id: "shadow", name: "Shadow", role: "Infiltration", nodes: [
      TN("Shadowstep", "passive", "rogue_a2", "Begin the battle and every respawn in stealth, and move +{0}% faster while hidden. Stealth breaks when you strike, and enemies within 1 tile can still see you.", [[5, 8.75, 12.5]]),
      TN("Ambush", "trigger", "rogue_a1", "Your first strike from stealth hits for ({0} + attack) x2 and stuns for {1}s (half on heroes).", [[50, 75, 100], [1.25, 1.5625, 1.875]], ["#d34a4a", "dagger", "arc", 1, "t"]),
      TN("Smoke Bomb", "trigger", "rogue_a2", "Blinds nearby enemies (40% miss) for {0}s and makes them drop you as a target. Casts itself when an enemy is within 2 tiles.", [[2.5, 3.75]], ["#9a9aa8", "smoke", "smoke", 2], 16),
      TN("Vanish", "synergy", "rogue_a2", "A kill hides you for 3s and re-arms Ambush. Cooldown {0}s (hero kills ignore it).", [[12, 9]]),
      TN("Cheap Shot", "passive", "rogue_a1", "Ambush also silences its target for 1.5s and makes it take 20% more damage for 3s."),
      TN("Shadow Dance", "ultimate", "rogue_ult", "Untargetable for 4s while delivering 5 strikes across enemies (wounded backliners and #1 target first) for 80% of Ambush damage each (repeat hits on the same hero deal half damage, capped at 65% max health). Fires within 4.5 tiles on wounded backliners or a multi-target clash.", [], ["#b02a5a", "skull", "streak", 1, "t"], 85),
    ] },
    { id: "venom", name: "Venom", role: "Poison", nodes: [
      TN("Poisoned Blades", "passive", "rogue_a3", "Each hit adds a poison stack: {0} damage a second per stack for 6s, up to 5 stacks. Every 2nd hit also spreads a stack to the nearest other enemy within 1.5 tiles. Poisoned enemies are healed {1}% less.", [[3.75, 5, 6.25], [18.75, 27.5, 37.5]]),
      TN("Caltrop Bomb", "trigger", "rogue_a3", "Throws a zone of radius 1.2 for 5s dealing {0} a second and slowing {1}%. Adds poison. Casts itself when 2+ enemies or an enemy hero are within 2.5 tiles.", [[7.5, 11.25, 15], [50, 62.5, 75]], ["#7ad84a", "drop", "swirl", 1.2], 14),
      TN("Crippling Poison", "passive", "rogue_a3", "Poisoned enemies move {0}% slower.", [[12.5, 18.75]]),
      TN("Corrosive Agent", "synergy", "rogue_a3", "Poisoned enemies take +{0}% physical damage from all sources.", [[10, 15]]),
      TN("Weakening Toxin", "passive", "rogue_a3", "Enemies at 5 poison stacks deal 20% less damage. This reduction does not stack with Hex."),
      TN("Deadly Cloud", "ultimate", "rogue_ult", "A poison cloud of radius 2 for 7s that blinds enemies and adds 2 stacks a second. Drops on the densest fighting clump within 3.5 tiles, or when low health or in sudden death.", [], ["#7ad84a", "drop", "smoke", 2, "t"], 95),
    ] },
    { id: "duelist", name: "Duelist", role: "Skirmisher", nodes: [
      TN("Reflexes", "passive", "rogue_a1", "+{0}% chance to dodge non-area physical attacks.", [[10, 17.5, 25]]),
      TN("Riposte", "trigger", "rogue_a1", "On a dodge, counter-attacks for attack x{0} and slows the attacker's attacks 30% for 4s.", [[1.25, 1.5625, 1.875]], ["#d34a4a", "dagger", "arc", 1, "t"]),
      TN("En Garde", "passive", "rogue_a1", "Against an enemy that is attacking you, deal +{0}% damage and gain +{1}% dodge.", [[15, 25], [6.25, 12.5]]),
      TN("Flurry", "synergy", "rogue_a1", "Each dodge gives +{0}% attack speed for 5s, up to 5 stacks.", [[6.25, 10]]),
      TN("Evasive Roll", "passive", "rogue_a2", "Once per life, below 30% health, vanish for 1.5s and step 1.5 tiles away."),
      TN("Blade Fury", "ultimate", "rogue_ult", "For 4s stand and fight, dodge every direct attack, and deliver 7 armour-ignoring strikes (25 + attack x1.4) to the nearest enemy hero (or else enemy). Fires in a hero duel below 75% health (or while taking hits), against 4+ melee foes, or in sudden death.", [], ["#b02a5a", "dagger", "streak", 1, "t"], 85),
    ] },
  ],
  mage: [
    { id: "pyromancy", name: "Pyromancy", role: "Glass-cannon artillery", nodes: [
      TN("Ignite", "passive", "mage_a1", "Spells and abilities add a burn worth {0}% of their damage over 4s.", [[10, 15, 18.75]]),
      TN("Fireball", "trigger", "mage_a1", "Blasts enemies for {0} + attack in radius 1.3. Soldiers are stunned .5s. Casts itself on 2+ enemies or an enemy hero within 3.2 tiles.", [[112.5, 156.25, 206.25]], ["#ff7a2a", "fire", "burst", 1.3, "t"], 8),
      TN("Combustion", "passive", "mage_a1", "When a burning enemy dies it explodes for {0} magic damage within 1 tile.", [[37.5, 56.25]]),
      TN("Searing Flames", "synergy", "mage_a1", "Burning enemies take +{0}% magic damage, and your basic attacks refresh Ignite.", [[15, 25]]),
      TN("Pyroblast", "passive", "mage_a1", "Fireball deals 50% more to its centre target if that is a hero."),
      TN("Meteor Strike", "ultimate", "mage_ult", "A meteor (1.6s warning) that stuns, wrecks castles and walls, and leaves burning ground. Drops on the densest fighting clump (and castles if in reach) within 4.5 tiles, or on a target castle.", [], ["#ff5a2a", "meteor", "meteor", 3, "t"], 115),
    ] },
    { id: "frost", name: "Frost", role: "Anti-dive warden", nodes: [
      TN("Chilling Touch", "passive", "mage_a2", "Basic attacks slow movement and attack speed by {0}% for 3s.", [[10, 15, 18.75]]),
      TN("Frost Nova", "trigger", "mage_a2", "Blasts radius 2.4 for {0} + attack x.5 and roots for {1}s (half on heroes). Casts itself when 2+ enemies or an enemy hero come within 2.4 tiles.", [[56.25, 75, 93.75], [1.875, 2.5, 3.125]], ["#8fd8ff", "snow", "nova", 2.4], 9),
      TN("Shatter", "passive", "mage_a2", "Rooted, frozen, or slowed enemies take +{0}% damage from all sources.", [[15, 25]]),
      TN("Ice Barrier", "synergy", "mage_a2", "Each Frost Nova shields you for {0}% max health and nearby allies for {1}% of theirs for 5s.", [[15, 25], [7.5, 12.5]]),
      TN("Cold Snap", "passive", "mage_a2", "Once per life, below 35% health, Frost Nova is ready again."),
      TN("Blizzard", "ultimate", "mage_ult", "An 8s blizzard of radius 4 that slows 50%, cuts attack speed 30% and freezes enemies with damage. Drops on the densest fighting clump (and castles if in reach) within 4.5 tiles, or when low health or in sudden death.", [], ["#8fd8ff", "snow", "nova", 4, "t"], 115),
    ] },
    { id: "arcane", name: "Arcane", role: "Anti-magic support", nodes: [
      TN("Arcane Mastery", "passive", "mage_a3", "+{0} tiles of attack and spell reach. Your units within 3.5 tiles gain +{1}% magic resist.", [[.375, .625, .875], [10, 16.25, 22.5]]),
      TN("Disrupt", "trigger", "mage_a3", "Fires a disrupting pulse at an enemy hero or clump within spell range, dealing {1} + attack x.4 magic damage and silencing enemies in radius 1.8 for {0}s.", [[1, 1.75, 2.5], [43.75, 68.75, 93.75]], ["#b48cff", "bolt", "nova", 1.8, "t"], 14),
      TN("Mana Shield", "trigger", "mage_a3", "Gains a shield of {0}% max health for 6s. Casts itself when an enemy is within 3 tiles and you hold no shield.", [[18.75, 31.25]], ["#c9a0ff", "shield", "shield", 1], 25),
      TN("Empowered Synergies", "synergy", "mage_a3", "Your spells ignore {0}% of the target's magic resist and damage reduction. Your other abilities recharge {1}% faster.", [[25, 37.5], [12.5, 18.75]]),
      TN("Arcane Siphon", "passive", "mage_a3", "Every 3rd basic attack siphons an enemy hero for 75% attack damage, freezes its cooldowns for 1.5s, and speeds nearby allies' attacks by 25% for 3.5s."),
      TN("Time Warp", "ultimate", "mage_ult", "For 6s allies in radius 5 gain +50% speed and enemy heroes' cooldowns freeze. Fires when 2+ healthy allies are clashing with an enemy hero or 4+ enemies within 5 tiles (or when low health or in sudden death).", [], ["#c9a0ff", "blink", "nova", 5], 90),
    ] },
  ],
  archer: [
    { id: "marksman", name: "Marksman", role: "Backline carry", nodes: [
      TN("Eagle Eye", "passive", "archer_a1", "+{0} tiles of range and +{1}% damage.", [[.25, .4375, .625], [6.25, 11.25, 15]]),
      TN("Arrow Volley", "trigger", "archer_a2", "Rains arrows (radius 1.5) for {0} + attack x.5 and slows 30% for 3s. Casts itself on 2+ enemies or an enemy hero within range + 0.5 tiles.", [[37.5, 52.5, 68.75]], ["#c8e07a", "volley", "rain", 1.6, "t"], 9),
      TN("Ricochet", "passive", "archer_a1", "Basic attacks have a {0}% chance to bounce to another enemy for 50% damage.", [[18.75, 31.25]]),
      TN("Pinning Shot", "synergy", "archer_a1", "Targets hit by Arrow Volley take +{0}% damage from all pierce sources for 6s.", [[12.5, 18.75]]),
      TN("Barrage", "passive", "archer_a2", "Arrow Volley fires a second volley for half damage."),
      TN("Rain of Feathered Death", "ultimate", "archer_ult", "A huge arrow storm (radius 3.4, 14 waves) that also cuts enemies' attack speed by 40%. Drops on the densest fighting clump (and castles if in reach) within range + 1, or when low health or in sudden death.", [], ["#ffd36a", "rain", "rain", 2.5, "t"], 120),
    ] },
    { id: "trapper", name: "Trapper", role: "Area-denial kiter", nodes: [
      TN("Fleet Footed", "passive", "archer_a3", "+{0}% move speed and +{1}% dodge against melee. After a dodge, step 0.5 tiles away (2.5s cooldown).", [[7.5, 12.5, 18.75], [10, 15, 18.75]]),
      TN("Spike Trap", "trigger", "archer_a1", "Tosses a trap (8s) under a nearby enemy that deals {0} + attack and roots for {1}s (half on heroes). Casts itself when an enemy comes within 2.5 tiles.", [[50, 75, 100], [1.875, 2.5, 3.125]], ["#c7ccd1", "dagger", "burst", 1], 8),
      TN("Net Shot", "trigger", "archer_a1", "Roots an enemy hero for {0}s. Casts itself when an enemy hero is in range.", [[1.25, 1.875]], ["#c9a46a", "feather", "ring", 1, "t"], 14),
      TN("Entangling Wire", "synergy", "archer_a3", "When a Spike Trap goes off, enemies within {0} tiles are slowed {1}% for 4s, and you deal +{2}% damage to rooted or slowed enemies.", [[1.25, 1.75], [43.75, 62.5], [31.25, 50]]),
      TN("Quick Hands", "passive", "archer_a3", "Spike Trap recharges 30% faster."),
      TN("Barricade & Minefield", "ultimate", "archer_ult", "Raises 2 walls toward the enemy and lays 3 spike traps in front. Fires as 2+ melee foes or an enemy hero close within 3.5 tiles, or 4+ enemies within 4.5 tiles.", [], ["#c9a46a", "feather", "ring", 2.5], 80),
    ] },
    { id: "sniper", name: "Sniper", role: "Giant-slayer", nodes: [
      TN("Focused Aim", "passive", "archer_a1", "Each consecutive basic attack on one target adds +{0}% crit chance, up to 5 stacks. A Focused Aim crit deals 1.75× damage and takes priority over item crits.", [[5, 8.75, 12.5]]),
      TN("Headshot", "trigger", "archer_a1", "Aims for 1.2s then fires ({0} + attack x2) x1.5. Always crits and silences for 1s. Cancelled if the target escapes. Casts itself when an enemy hero is in range.", [[87.5, 125, 162.5]], ["#e6e6c8", "arrow", "streak", 1, "t"], 16),
      TN("Hunter's Mark", "passive", "archer_a1", "The Headshot target takes +{0}% damage from all sources for 6s.", [[10, 15]]),
      TN("Armour Piercer", "synergy", "archer_a1", "Headshot ignores {0}% of armour and adds a bleed of 2% of the target's max health a second for 5s.", [[37.5, 62.5]]),
      TN("Bounty Hunter", "passive", "archer_a1", "Your lord earns 50% more gold from your kills of enemy heroes."),
      TN("Dragon-Slayer Shot", "ultimate", "archer_ult", "A telegraphed bolt for 500 + attack x6, hurting the line behind it. Capped at 40% of the target hero's health. Fires up to 6.5 tiles at a #1 target or bounty hero at 45% health or below (40% for other heroes), or in sudden death.", [], ["#e6e6c8", "arrow", "streak", 1.4, "t"], 100),
    ] },
  ],
};

// The base skill: one per class, the same whichever branch you grow. Three ranks, one point opens the branches. It is a short, small skill
// (a few seconds' recharge that does not shrink with rank) so it never replaces what the branches are for. Casts itself like a trigger skill.
const BASE_NODE = {
  warrior: TN("Ground Slam", "trigger", "", "Slams the ground and sends a shockwave 2.5 tiles toward the nearest enemy, hitting everything in the line for {0} + attack x.6 and slowing it 25% for 2s. Casts itself when the line would hit 2+ enemies or an enemy hero.", [[40, 80, 120]], ["#e2a33c", "slash", "arc", 1.6], 10),
  shaman: TN("Healing Wave", "trigger", "", "A chain of light heals the most wounded ally within 3.2 tiles for {0} + attack x.6, then bounces to up to {1} more wounded allies within 2.5 tiles, each healed 20% less than the last. The chain also heals you. Casts itself when you or an ally nearby is below 70% health.", [[60, 90, 120], [2, 2, 3]], ["#ffe96a", "bolt", "bolt", 1, "t"], 12),
  rogue: TN("Flicker Strike", "trigger", "", "Steps behind the nearest enemy hero (else backline unit, else any enemy) within 1.5 tiles and strikes it for attack x{0}. Stealth is kept.", [[1, 1.375, 1.75]], ["#9a6bd6", "dagger", "arc", 1, "t"], 12),
  mage: TN("Teleport", "trigger", "", "Teleports 1.5 tiles toward your castle (or to safe space away from enemies in sudden death) and shields you for {0}% max health for 3s. Casts itself when you are overwhelmed: 3+ enemies within 2 tiles, 20% of your health lost in 2s, or below 40% health with an enemy close.", [[7.5, 12.5, 17.5]], ["#b48cff", "blink", "burst", 1.2], 12),
  archer: TN("Piercing Shot", "trigger", "", "Fires an arrow through every enemy in a line for {0} + attack x.5 pierce damage. Casts itself when the arrow would hit 2+ enemies or an enemy hero.", [[50, 90, 120]], ["#e6e6c8", "arrow", "streak", 1, "t"], 8),
};
Object.keys(BASE_NODE).forEach(cls => { BASE_NODE[cls].ic = `${cls}_base`; });
// a node of a tree; bi 3 is the class's base skill
const treeNodeOf = (cls, bi, i) => (bi === BASE_BI ? BASE_NODE[cls] : TREES[cls][bi].nodes[i]);
const treeMaxOf = (bi, i) => (bi === BASE_BI ? BASE_MAX : TREE_MAX[i]);

// Skill scaling v2 (plans stamped skV2, battles from SKILLS_V2_FROM): every rank adds the same step, and each step is worth at
// least about two thirds of the first rank, so a point spent on rank 2 is worth nearly as much as the point that bought rank 1.
// Four-rank skills list all four ranks. Older battles keep the values in TREES above.
let SKILLS_V2_FROM = "2026-11-20"; const skillsV2For = d => String(d) >= SKILLS_V2_FROM;
// Shadowstep (rogue): 4, 6, 8 and 10% faster while hidden.
const ULT_CROWD = 4; // free casting: an ultimate also fires with this many enemies in its reach (or any enemy hero, or any enemy in sudden death)
const FLICKER_R = 1.5, TELEPORT_R = 1.5, EVASIVE_ROLL_R = 1.5, FLEET_STEP_R = .5, FLEET_STEP_CD = 2.5; // mobility distances (tiles) and Fleet Footed step cooldown (s)
const TREE_V2 = {
  warrior: { "Iron Clad": [[6.25, 12.5, 18.75, 25], [3.75, 7.5, 11.25, 15]], "Taunting Shout": [[7.5, 12.5, 17.5, 22.5]], "Shield Bash": [[45, 90], [5, 8.75]], "Unyielding Stance": [[8.75, 17.5], [12.5, 25]],
    "Cleave": [[18.75, 31.25, 43.75, 56.25]], "Executioner's Whirlwind": [[25, 37.5, 50, 62.5]], "Bloodthirst": [[3.75, 6.25]], "Blood Rage": [[5, 8.75]],
    "Marching Cadence": [[10, 17.5, 25, 32.5]], "Command Banner": [[12.5, 21.25, 30, 38.75]], "Inspiring Presence": [[12, 24]], "Sapper Coordination": [[18.75, 31.25]] },
  shaman: { "Static Surge": [[5, 8.75, 12.5, 16.25], [30, 50, 70, 90]], "Chain Lightning": [[3, 4, 4, 5], [75, 125, 175, 225]], "Stormcharged": [[12.5, 22.5]], "Conductive Discharge": [[15, 25]],
    "Grounding Totem": [[6.25, 11.25, 16.25, 21.25], [5, 10, 15, 20]], "Earthgrab Totem": [[2, 3, 4, 5], [2.5, 3, 3.5, 4]], "Ward Totem": [[2, 3]], "War Drum Pulse": [[15, 25], [10, 17.5]],
    "Spirit Leech": [[5, 8.75, 12.5, 16.25]], "Ancestral Grasp": [[50, 87.5, 125, 162.5]], "Hex": [[2.5, 4.375]], "Last Stand Offering": [[1.5, 2], [12.5, 25]] },
  rogue: { "Shadowstep": [[4, 6, 8, 10]], "Ambush": [[37.5, 68.75, 100, 131.25], [1.25, 1.5625, 1.875, 2.1875]], "Smoke Bomb": [[2.5, 4.375]], "Vanish": [[12, 9]],
    "Poisoned Blades": [[3.75, 6.25, 8.75, 11.25], [18.75, 31.25, 43.75, 56.25]], "Caltrop Bomb": [[6.25, 11.25, 16.25, 21.25], [50, 62.5, 75, 87.5]], "Crippling Poison": [[12.5, 22.5]], "Corrosive Agent": [[10, 17.5]],
    "Reflexes": [[10, 17.5, 25, 32.5]], "Riposte": [[.65, .95, 1.25, 1.55]], "En Garde": [[18.75, 31.25], [7.5, 15]], "Flurry": [[6.25, 11.25]] },
  mage: { "Ignite": [[7.5, 12.5, 17.5, 22.5]], "Fireball": [[87.5, 150, 212.5, 275]], "Combustion": [[37.5, 68.75]], "Searing Flames": [[15, 25]],
    "Chilling Touch": [[7.5, 12.5, 17.5, 22.5]], "Frost Nova": [[43.75, 75, 106.25, 137.5], [1.875, 2.5, 3.125, 3.75]], "Shatter": [[15, 25]], "Ice Barrier": [[15, 25], [7.5, 12.5]],
    "Arcane Mastery": [[.375, .625, .875, 1.125], [10, 16.25, 22.5, 28.75]], "Disrupt": [[1, 1.75, 2.5, 3.25], [43.75, 68.75, 93.75, 118.75]], "Mana Shield": [[18.75, 31.25]], "Empowered Synergies": [[25, 43.75], [12.5, 21.25]] },
  archer: { "Eagle Eye": [[.25, .4375, .625, .8125], [5, 10, 15, 20]], "Arrow Volley": [[31.25, 56.25, 81.25, 106.25]], "Ricochet": [[18.75, 31.25]], "Pinning Shot": [[12.5, 21.25]],
    "Fleet Footed": [[6.25, 12.5, 18.75, 25], [7.5, 12.5, 17.5, 22.5]], "Spike Trap": [[37.5, 68.75, 100, 131.25], [1.875, 2.5, 3.125, 3.75]], "Net Shot": [[1.25, 2.125]], "Entangling Wire": [[1.25, 1.875], [37.5, 62.5], [31.25, 50]],
    "Focused Aim": [[5, 8.75, 12.5, 16.25]], "Headshot": [[75, 131.25, 187.5, 243.75]], "Hunter's Mark": [[10, 17.5]], "Armour Piercer": [[37.5, 62.5]] },
};
Object.keys(TREE_V2).forEach(cls => TREES[cls].forEach(tr => tr.nodes.forEach(n => { if (TREE_V2[cls][n.name]) n.w = TREE_V2[cls][n.name]; })));
// Skill rebalance with balance v5 (plans stamped balV5, battles from BAL_V5_FROM): measured with 600 bot wars a round (win rate by main tree).
// Berserker and the Sniper were ahead, Pyromancy, Arcane, Storm, Shadow, Venom and Tactician behind. Nodes not listed keep their TREE_V2 values.
const TREE_V5 = {
  warrior: { "Iron Clad": [[5, 10, 15, 20], [3.75, 7.5, 11.25, 15]], "Taunting Shout": [[6.25, 10, 13.75, 17.5]], "Shield Bash": [[45, 90], [4, 6.5]], "Cleave": [[15, 25, 35, 45]], "Executioner's Whirlwind": [[12, 20, 28, 36]], "Bloodthirst": [[3.75, 6.25]], "Blood Rage": [[5, 8.75]], "Marching Cadence": [[12.5, 21.25, 30, 38.75]], "Command Banner": [[8, 18, 26, 34]], "Inspiring Presence": [[15, 28]], "Sapper Coordination": [[20, 40]] },
  archer: { "Eagle Eye": [[.25, .5, .75, 1], [4, 8, 11, 14]], "Headshot": [[65, 110, 155, 200]], "Spike Trap": [[68.75, 112.5, 156.25, 200], [1.875, 2.5, 3.125, 3.75]], "Entangling Wire": [[1.25, 1.875], [37.5, 62.5], [18, 30]] },
  rogue: { "Ambush": [[35, 70, 105, 145], [1, 1.25, 1.5, 1.75]], "Poisoned Blades": [[2.5, 5, 7.5, 10], [11, 22, 33, 44]], "Caltrop Bomb": [[6.25, 11.25, 16.25, 21.25], [35, 42, 49, 55]], "Crippling Poison": [[8, 16]], "Vanish": [[8, 5]], "Smoke Bomb": [[2.25, 4.5]], "Reflexes": [[7, 12, 17, 22]], "En Garde": [[16, 24], [4, 8]], "Flurry": [[4, 8]] },
  mage: { "Ignite": [[10, 15, 20, 25]], "Fireball": [[75, 130, 185, 245]], "Combustion": [[45, 70]], "Chilling Touch": [[8, 12, 16, 20]], "Frost Nova": [[80, 115, 150, 185], [1.875, 2.5, 3.125, 3.75]], "Arcane Mastery": [[.5, .75, 1, 1.25], [8, 14, 20, 26]], "Disrupt": [[1.25, 2, 2.75, 3.5], [80, 120, 160, 200]], "Mana Shield": [[25, 40]], "Empowered Synergies": [[37.5, 56.25], [18.75, 31.25]] },
  shaman: { "Grounding Totem": [[4, 8, 12, 16], [5, 9, 13, 17]], "War Drum Pulse": [[18.75, 30], [10, 17.5]], "Static Surge": [[6, 11, 16, 21], [30, 45, 60, 75]], "Chain Lightning": [[3, 4, 4, 5], [75, 125, 175, 225]] },
};
Object.keys(TREE_V5).forEach(cls => TREES[cls].forEach(tr => tr.nodes.forEach(n => { if (TREE_V5[cls][n.name]) n.w5 = TREE_V5[cls][n.name]; })));
// which values the screens show: the coming battle's (live wars before SKILLS_V2_FROM show the old ones; practice always the new)
const treeV2Now = () => { try { const live = typeof isLive === "function" && isLive() && typeof liveClock === "function", d = live ? liveClock().planDay : null; return live ? (balV5For(d) ? 5 : skillsV2For(d)) : 5; } catch { return true; } }; // 5: the balance v5 values (TREE_V5) on top of v2

// skill icons: every hero has its own art per skill (icons/skills/<class>_<tree>_<node>.webp)
const TREE_ART_CLASSES = ["warrior", "shaman", "rogue", "mage", "archer"];
TREE_ART_CLASSES.forEach(cls => TREES[cls].forEach((tr, bi) => tr.nodes.forEach((n, i) => { n.ic = `${cls}_${TREE_BKEY[bi]}_${TREE_NODE[i]}`; })));

// base heroes for skill-tree battles (hp, attack, armour, magic resist, range, attack speed, speed)
const CHAMP_V3 = {
  warrior: { hp: 760, atk: 28, armor: .28, mres: 0,   range: 1.1, as: 1.0, spd: 1.7 },
  shaman:  { hp: 540, atk: 28, armor: .18, mres: .10, range: 1.6, as: 1.0, spd: 1.6, shot: "#8fd3ff" },
  archer:  { hp: 500, atk: 26, armor: .05, mres: 0,   range: 3.0, as: .9,  spd: 1.9, shot: "#f1e6c0" },
  mage:    { hp: 420, atk: 29, armor: 0,   mres: .20, range: 1.8, as: 1.2, spd: 1.6, shot: "#ff8a2a" },
  rogue:   { hp: 480, atk: 30, armor: .08, mres: .05, range: 1.1, as: .8,  spd: 2.0 }, // the quickest hero, a little ahead of the Archer (1.9)
};

// balance v5 (plans stamped balV5): base stats changed from CHAMP_V3. The warrior was ahead of every other class, the mage and rogue behind.
const CHAMP_V5 = { warrior: { hp: 700, armor: .25 }, rogue: { hp: 620, armor: .17 } }; // base attacks (25 to 30) are all within 20% of each other in CHAMP_V3
const champBase = (cls, v5) => (v5 && CHAMP_V5[cls] ? { ...CHAMP_V3[cls], ...CHAMP_V5[cls] } : CHAMP_V3[cls]);
// Avatar of War (Berserker ultimate): pure reckless survival — no free heal on cast, fights back through Bloodthirst kills and 20% active lifesteal.
const AVATAR_V5 = { dur: 6, heal: 0, splash: .45, ls: .2 };

// Tunable numbers for T3b side talents and T4 ultimates (editable in Admin, Balance & Stats).
const SKILL_FX = {
  // Warrior
  bulwarkReflect: .2,
  fortressDur: 7, fortressR: 2.5, fortressRangedCut: .6, fortressHealPct: .03,
  unstopCc: .4, unstopHp: .3, unstopDmg: .15,
  avatarAs: .55,
  fearR: 3, fearStun: 1,
  rallyDur: 8, rallyMs: .6, rallyAtk: .5, rallyStun: .8, rallyShield: .15,
  // Shaman
  overloadJumps: 2,
  stormDur: 6, stormR: 3, stormDps: 105, stormAtk: .45, stormAsDown: .4,
  springMul: 1.4,
  titanDur: 8, titanHpMul: 2.5, titanSoak: .65, titanPulse: 2,
  bloodPactR: 4, bloodPactLs: .1,
  wolfStun: 1.5, wolfHp: 630, wolfAtk: 48, wolfDur: 28, wolfHeal: .15,
  // Rogue
  cheapSil: 2, cheapVuln: .2, cheapVulnDur: 3,
  sdanceDur: 4, sdanceStrikes: 5, sdanceMul: .8, sdanceRepeat: .5, sdanceCap: .65,
  weakenStacks: 5,
  cloudDur: 7, cloudR: 2, cloudDps: 45, cloudAtk: .3, cloudBlind: .4,
  rollHp: .3, rollDur: 2, rollR: 1.5,
  bfuryDur: 4, bfuryStrikes: 7, bfuryBase: 25, bfuryAtkMul: 1.4,
  // Mage
  pyroMul: 1.5,
  meteorR: 3, meteorDmg: 520, meteorAtk: 3, meteorCastle: 600, meteorStun: 1.5, meteorBurnDps: 35, meteorBurnDur: 6,
  coldSnapHp: .35,
  blizzDur: 8, blizzR: 4, blizzDps: 65, blizzAtk: .5, blizzSlow: .5, blizzAsDown: .3,
  siphonAtk: .95, siphonFreeze: 1.25, siphonAs: .25, siphonDur: 4,
  warpDur: 6, warpR: 5, warpBuf: .5,
  // Archer
  barrageMul: .5,
  rainR: 3.4, rainWaves: 14, rainDmg: 82, rainAsDown: .4,
  quickHandsCut: .3,
  bountyMul: 1.5,
  dragonDmg: 500, dragonAtk: 6, dragonExecMul: 1.5, dragonCap: .4, dragonLineDmg: 150,
};

// ----- learning rules -----
const emptyTree = () => ({ b1: [0, 0, 0, 0, 0, 0], b2: [0, 0, 0, 0, 0, 0], b3: [0, 0, 0, 0, 0, 0], base: 0 });
const cleanTree = tr => { const o = emptyTree(); TREE_BKEY.forEach(b => { const a = tr && tr[b]; if (Array.isArray(a)) o[b] = TREE_MAX.map((m, i) => Math.max(0, Math.min(m, a[i] | 0))); }); o.base = Math.max(0, Math.min(BASE_MAX, (tr && tr.base) | 0)); return o; };
const treePts = (tr, b) => ((tr && tr[b]) || []).reduce((s, x) => s + (x || 0), 0);
const treeSpentAll = tr => TREE_BKEY.reduce((s, b) => s + treePts(tr, b), 0) + Math.max(0, Math.min(BASE_MAX, (tr && tr.base) | 0));
const treeFree = (tr, L) => Math.max(0, Math.min(L, MAX_HERO_LVL_V4) - treeSpentAll(tr)); // one point per level, starting with level 1 (15 in all before lvlV2, 25 from it; the level itself is capped elsewhere)
const treeHasUlt = tr => TREE_BKEY.some(b => ((tr && tr[b]) || [])[5] > 0);
// why a node can't be learned yet: the list of unmet requirements, each { ok, text }
function treeNeeds(tr, b, i, L) {
  const row = (tr && tr[b]) || [0, 0, 0, 0, 0, 0], sp = treePts(tr, b), out = [];
  if (row[i] >= TREE_MAX[i]) return { maxed: true, list: [] };
  const bn = BASE_NODE[TREE_NAME_CLS], hasBase = ((tr && tr.base) | 0) > 0; out.push({ ok: hasBase, text: `Learn ${bn ? bn.name : "the base skill"} first`, miss: hasBase ? 0 : 1, base: 1 });
  if (TREE_NEED[i] > 0) out.push({ ok: sp >= TREE_NEED[i], text: `Spend ${TREE_NEED[i]} points in this tree${i === 5 ? " (the base skill does not count)" : ""} (${Math.min(sp, TREE_NEED[i])} of ${TREE_NEED[i]})`, miss: Math.max(0, TREE_NEED[i] - sp) });
  if (TREE_PRE[i] >= 0) out.push({ ok: row[TREE_PRE[i]] > 0, text: `Learn ${TREE_NAME_OF(b, TREE_PRE[i])}`, miss: row[TREE_PRE[i]] > 0 ? 0 : 1 });
  if (i === 3 || i === 4) { const l2 = (row[1] || 0) + (row[2] || 0); out.push({ ok: l2 >= 2, text: `Spend 2 points in tier 2 (${Math.min(l2, 2)} of 2)`, miss: Math.max(0, 2 - l2) }); }
  if (i === 5) { out.push({ ok: L >= TREE_ULT_LVL, text: `Hero level ${TREE_ULT_LVL} (now ${L})`, miss: 0 }); out.push({ ok: !treeHasUlt(tr), text: "Only one ultimate per hero", miss: 0 }); }
  return { maxed: false, list: out };
}
let TREE_NAME_CLS = "warrior"; // the class whose names treeNeeds() prints (set by the caller)
const TREE_NAME_OF = (b, i) => TREES[TREE_NAME_CLS][TREE_BKEY.indexOf(b)].nodes[i].name;
function treeCanLearn(tr, b, i, L) {
  if (treeFree(tr, L) < 1) return false;
  const n = treeNeeds(tr, b, i, L); return !n.maxed && n.list.every(x => x.ok);
}
const treeRows = tr => [...TREE_BKEY.map(k => ((tr && tr[k]) || []).slice()), [(tr && tr.base) | 0]]; // the tree as rows for the replay and the screens: three branches, then the base skill
const treeCanLearnBase = (tr, L) => treeFree(tr, L) >= 1 && ((tr && tr.base) | 0) < BASE_MAX;
// the value of a node at a rank: nodeVal(cls, treeIndex, nodeIndex, valueIndex, rank)
const nodeVals = (n, v2) => (v2 === 5 && n.w5 ? n.w5 : v2 && n.w ? n.w : n.v); // v2: false (first values), true (TREE_V2) or 5 (TREE_V5 over TREE_V2)
const nodeVal = (cls, bi, i, vi, rank, v2 = treeV2Now()) => ext(nodeVals(treeNodeOf(cls, bi, i), v2)[vi], rank);
// Live descriptions for T3b side talents and T4 ultimates so edits in Admin, Balance & Stats update text immediately.
function skillFxDesc(cls, bi, i) {
  const F = SKILL_FX, pc = v => +(v * 100).toFixed(2) + "%", n = v => +(Number(v).toFixed(2));
  const D = {
    "warrior.0.4": () => `While you hold a shield, reflect ${pc(F.bulwarkReflect)} of melee damage taken.`,
    "warrior.0.5": () => `A dome of radius ${n(F.fortressR)} for ${n(F.fortressDur)}s. Allies inside take ${pc(F.fortressRangedCut)} less damage from ranged attackers and heal ${pc(F.fortressHealPct)} max health a second; you stand and fight while inside. Fires when 2+ nearby allies are in combat and taking damage (or when low health or in sudden death).`,
    "warrior.1.4": () => `Slows and roots on you last ${pc(F.unstopCc)} shorter. Below ${pc(F.unstopHp)} health you deal +${pc(F.unstopDmg)} damage.`,
    "warrior.1.5": () => `For ${n(AVATAR_V5.dur)}s you cannot drop below 1 health, ignore crowd control, stand and fight, attack ${pc(F.avatarAs)} faster, gain ${pc(AVATAR_V5.ls)} lifesteal, and your attacks splash (${pc(AVATAR_V5.splash)}) and stun soldiers. Fires below 55% health in combat (or in sudden death).`,
    "warrior.2.4": () => `Planting a Command Banner stuns enemy soldiers within ${n(F.fearR)} tiles for ${n(F.fearStun)}s.`,
    "warrior.2.5": () => `For ${n(F.rallyDur)}s you and your soldiers gain +${pc(F.rallyMs)} speed, crowd-control immunity, and a ${pc(F.rallyShield)} max-health shield, and your soldiers gain +${pc(F.rallyAtk)} damage with a ${n(F.rallyStun)}s stun on their first strike. Fires with 1+ soldiers closing on enemies or a castle within 5 tiles (or in sudden death).`,
    "shaman.0.4": () => `Chain Lightning jumps to ${F.overloadJumps} more targets.`,
    "shaman.0.5": () => `A storm of radius ${n(F.stormR)} for ${n(F.stormDur)}s that pulls enemies in, burns them for ${n(F.stormDps)} + attack x${n(F.stormAtk)} a second and cuts their attack speed by ${pc(F.stormAsDown)}. Drops on the densest fighting clump (and castles if in reach) within 4.5 tiles, or when low health or in sudden death.`,
    "shaman.1.4": () => `Grounding Totem heals ${pc(Math.max(0, F.springMul - 1))} more.`,
    "shaman.1.5": () => `A relic for ${n(F.titanDur)}s that soaks ${pc(F.titanSoak)} of damage aimed at nearby allies and pulses damage and stuns every ${n(F.titanPulse)}s; you stand and fight beside it. Fires when 2+ nearby allies are in combat and taking damage (or when low health or in sudden death).`,
    "shaman.2.4": () => `Your soldiers within ${n(F.bloodPactR)} tiles heal for ${pc(F.bloodPactLs)} of the health they take from enemies. Stacks with lifesteal.`,
    "shaman.2.5": () => `Stuns enemies within 2 tiles for ${n(F.wolfStun)}s and summons 3 wolves for ${n(F.wolfDur)}s that heal you for ${pc(F.wolfHeal)} of the health their bites take. Triggers within 3.5 tiles of an enemy hero or 4 foes you can fight, or near a hostile castle. One nearby foe is enough at 65% health or less, or in sudden death.`,
    "rogue.0.4": () => `Ambush also silences its target for ${n(F.cheapSil)}s and makes it take ${pc(F.cheapVuln)} more damage for ${n(F.cheapVulnDur)}s.`,
    "rogue.0.5": () => `Untargetable for ${n(F.sdanceDur)}s while delivering ${F.sdanceStrikes} strikes across enemies (wounded backliners and #1 target first) for ${pc(F.sdanceMul)} of Ambush damage each (${pc(F.sdanceRepeat)} on repeat hits to the same hero, capped at ${pc(F.sdanceCap)} max health). Fires within 4.5 tiles on wounded backliners or a multi-target clash.`,
    "rogue.1.4": () => `Enemies at ${F.weakenStacks} poison stacks deal 20% less damage. This reduction does not stack with Hex.`,
    "rogue.1.5": () => `A poison cloud of radius ${n(F.cloudR)} for ${n(F.cloudDur)}s dealing ${n(F.cloudDps)} + attack x${n(F.cloudAtk)} a second, blinding enemies (${pc(F.cloudBlind)} miss) and adding 2 stacks a second. Drops on the densest fighting clump within 3.5 tiles, or when low health or in sudden death.`,
    "rogue.2.4": () => `Once per life, below ${pc(F.rollHp)} health, vanish for ${n(F.rollDur)}s and step ${n(F.rollR)} tiles away.`,
    "rogue.2.5": () => `For ${n(F.bfuryDur)}s stand and fight, dodge every direct attack, and deliver ${F.bfuryStrikes} armour-ignoring strikes (${n(F.bfuryBase)} + attack x${n(F.bfuryAtkMul)}) to the nearest enemy hero (or else enemy). Fires in a hero duel below 75% health (or while taking hits), against 4+ melee foes, or in sudden death.`,
    "mage.0.4": () => `Fireball deals ${pc(Math.max(0, F.pyroMul - 1))} more to its centre target if that is a hero.`,
    "mage.0.5": () => `A meteor of radius ${n(F.meteorR)} (1.6s warning) dealing ${n(F.meteorDmg)} + attack x${n(F.meteorAtk)} (${n(F.meteorCastle)} to castles), stunning for ${n(F.meteorStun)}s and leaving burning ground (${n(F.meteorBurnDps)} DPS for ${n(F.meteorBurnDur)}s). Drops on the densest fighting clump (and castles if in reach) within 4.5 tiles, or on a target castle.`,
    "mage.1.4": () => `Once per life, below ${pc(F.coldSnapHp)} health, Frost Nova is ready again.`,
    "mage.1.5": () => `A ${n(F.blizzDur)}s blizzard of radius ${n(F.blizzR)} dealing ${n(F.blizzDps)} + attack x${n(F.blizzAtk)} a second that slows ${pc(F.blizzSlow)}, cuts attack speed ${pc(F.blizzAsDown)} and freezes enemies. Drops on the densest fighting clump (and castles if in reach) within 4.5 tiles, or when low health or in sudden death.`,
    "mage.2.4": () => `Every 3rd basic attack siphons an enemy hero for ${pc(F.siphonAtk)} attack damage, freezes its cooldowns for ${n(F.siphonFreeze)}s, and speeds nearby allies' attacks by ${pc(F.siphonAs)} for ${n(F.siphonDur)}s.`,
    "mage.2.5": () => `For ${n(F.warpDur)}s allies in radius ${n(F.warpR)} gain +${pc(F.warpBuf)} speed and enemy heroes' cooldowns freeze. Fires when 2+ healthy allies are clashing with an enemy hero or 4+ enemies within ${n(F.warpR)} tiles (or when low health or in sudden death).`,
    "archer.0.4": () => `Arrow Volley fires a second volley for ${pc(F.barrageMul)} damage.`,
    "archer.0.5": () => `A huge arrow storm (radius ${n(F.rainR)}, ${F.rainWaves} waves of ${n(F.rainDmg)} damage) that also cuts enemies' attack speed by ${pc(F.rainAsDown)}. Drops on the densest fighting clump (and castles if in reach) within range + 1, or when low health or in sudden death.`,
    "archer.1.4": () => `Spike Trap recharges ${pc(F.quickHandsCut)} faster.`,
    "archer.2.4": () => `Your lord earns ${pc(Math.max(0, F.bountyMul - 1))} more gold from your kills of enemy heroes.`,
    "archer.2.5": () => `A telegraphed bolt for ${n(F.dragonDmg)} + attack x${n(F.dragonAtk)}, hurting the line behind it for ${n(F.dragonLineDmg)}. Capped at ${pc(F.dragonCap)} of the target hero's health. Fires up to 6.5 tiles at a #1 target or bounty hero at 45% health or below (40% for other heroes), or in sudden death.`,
  };
  const fn = D[`${cls}.${bi}.${i}`];
  return fn ? fn() : null;
}
const nodeDesc = (cls, bi, i, rank, v2 = treeV2Now()) => { const live = skillFxDesc(cls, bi, i); if (live) return live; const n = treeNodeOf(cls, bi, i); return (v2 === 5 && n.desc5 ? n.desc5 : n.desc).replace(/\{(\d)\}/g, (_, k) => { const a = nodeVals(n, v2)[+k]; if (!a) return "?"; const x = ext(a, Math.max(1, rank || 1)); return Number.isInteger(x) ? x : +x.toFixed(2); }); };
// spell animations for every active skill: the sim plays "v3_<class>_<tree>_<node>" through the usual SPELL_ART effects
const treeSp = (cls, bi, i) => (bi === BASE_BI ? `v3_${cls}_base` : `v3_${cls}_${TREE_BKEY[bi]}_${TREE_NODE[i]}`);
Object.keys(BASE_NODE).forEach(cls => { const n = BASE_NODE[cls]; SPELL_ART[treeSp(cls, BASE_BI, 0)] = { n: n.name, c: n.art[0], sym: n.art[1], fx: n.art[2], r: n.art[3], ...(n.art[4] ? { at: n.art[4] } : {}) }; });
Object.keys(TREES).forEach(cls => TREES[cls].forEach((tr, bi) => tr.nodes.forEach((n, i) => { if (n.art) SPELL_ART[treeSp(cls, bi, i)] = { n: n.name, c: n.art[0], sym: n.art[1], fx: n.art[2], r: n.art[3], ...(n.art[4] ? { at: n.art[4] } : {}) }; })));

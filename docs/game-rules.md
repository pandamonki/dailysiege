# Daily Siege: the rules as they are now

The single up-to-date description of how the game works. **Read this before describing or changing a rule, and update
it in the same pull request as any change to the rules** (see CLAUDE.md). When this file and the code disagree, the code
is right and this file is the bug. Exact numbers live in the files named in brackets; this page gives the shape and the
key values.

Last checked against the code: 28 Nov 2026 (v1.33).

## Dated rules

Rules that change how battles play out start from a set battle day, so battles already fought replay exactly as they
were fought. The battle code reads flags stamped on each lord's plan; `js/net/world.js` stamps them by date and
practice games always stamp all of them (`js/sim/plans.js`).

| From the battle of | Flag | What changes |
|---|---|---|
| 17 Nov | `trapV2` | Permanent traps, new trap damage, weaker walls, towers |
| 19 Nov | `sdV2`, `wallV2`, `engV2` | Sudden death v2, walls block everyone, siege engine alert; bots buy defences by build |
| 20 Nov | `ordV2` | Army plans and one fall-back condition; no if-then commands or soldier orders |
| 20 Nov | `skV2` | Skill scaling v2: every rank adds an even step (`TREE_V2`); report records deaths, assists, damage |
| 20 Nov | `shellV2` | Anti-Magic Shell fires the moment the hero engages an enemy hero (when off cooldown); no chosen delay |
| 20 Nov | `itemV6` | Item rebalance: weaker Healing Salve and Ring of Health; stronger Anti-Magic Shell (7.5s magic immunity), Rune of Homecoming (reusable), Talisman of Will, Orb of Fire, Crystalys, Pipe of Insight and Boots |
| 20 Nov | `allyV2` | Alliances v2: groups need every member's yes, winning allies share the top places by castle health, the lone wolf, bots in friends wars join the diplomacy |
| 20 Nov | `waveV2` | Emergency waves: as the castle drops below 75%, 50% and 25% health, the next unsent wave rushes out, at least 10 seconds apart; waves lose their own orders, defend the castle area first, then follow the army plan |
| 20 Nov | `waveV3` | Wave deadlines: each wave goes by its own time (0:45, 1:30, 2:15) instead of one forced out each minute |
| 20 Nov | `waveV4` | "Castle attacked" wave trigger becomes "enemies reach my castle" (within 3 tiles, or the first hit) |
| 21 Nov | `placeV2` | Placement: one point per place, last scores 1, plus 2 for winning |
| 22 Nov | `balV5` | Balance v5: hero rebalance (stats and skills), Hero damage and armour class for every hero, resting at home heals, regen items toned down, waves a flat 20s apart, triple castle points for a betrayal kill |
| 26 Nov | `betrayV2` | Betray the whole alliance (every allied keep bombed at the same moment) and betrayal times picked from slots |
| 25 Nov | `breakV2` | Disbanding an alliance takes effect from the next battle (see Alliances) |
| 23 Nov | `finV2` | Final-day alliances: day 7 pacts hold until one alliance is all that is left, then break and the allies fight on |
| 27 Nov | `auraV2` | Aura items v2: no aura is stronger than 30% (Pipe of Insight 60% to 30%), and Mender's Charms from several heroes do not stack |
| 23 Nov | `lvlV2` | Faster levelling: 3 to 4 levels a battle, up to level 25, smaller steps per level |
| 26 Nov | `timeV1` | Fixed timing: opening swings and hero skill cooldowns by place in the line-up, not the battle's dice (see The battle) |
| 26 Nov | `tuneV1` | Agency pass: talents 25% and item stats 15% stronger, bots answer yesterday's attacker, mercenaries arrive 10s in, the Rogue follows Combat settings (see Agency pass) |
| 26 Nov | `zoneV1` | Zones: placement sets each soldier's job, one #1 target, Front plans, army temper, hill points, sudden-death damage tiebreak (see Zones) |

## The war

- A war is seven daily battles. Each day lords plan (spend gold, place soldiers, set orders) and seal their orders
  before the lock; the server then fights the battle and everyone watches the replay. Day 7 is worth the most points.
- Up to 12 lords; new hosted wars default to 10 (`js/config/seats.js`). Empty seats can be filled with bot lords.
- Hosts can delete a war (everything in it, for everyone) and, on the Your wars page, press "Clean up broken wars": it removes leftover wars they host that have no host membership and no battles (for example one that came back half-empty after a delete), and drops dead entries from their war list. Real wars are never touched. While a war is being deleted, the deleting device stops saving into it.
- Practice is a private sandbox against bots, with every current rule on and skill-tree heroes by default.

- The war's lords are locked when registration closes (game config `roster`, written by the server, `lockRoster` in
  `functions/lib/resolve.js`): everyone registered at that moment, bots included. Every battle of that war uses that list
  (`wRoster` in `js/net/world.js`), and only a lord the host removes drops out.
- **Expanding a war mid-game & replacing bots:** While a war is under way, the host can open more seats (up to 12) from Host settings (`expandWar` in `functions/lib/bots.js`). Expanding restructures the map, keeps existing lords in their seat order, shifts their placed soldiers, walls, towers, traps, and buildings to their new castle coordinates, and inserts bot lords at the war's average hero level. Any invited friend who is not yet in the war can then claim an open bot seat (`claimBotSeat`), starting at 0 points (last place) with the war's average hero level and average cumulative gold for the current day. Earlier days' replays keep their original map snapshot.
- Wars from before the lock work it out from each player's sign-up record. A day that passes with fewer than two lords is recorded
  (`skipDays`) and the game says so, instead of waiting for a battle. The host's Resolve now opens a Battle check showing
  what the phone and the server each see.
- Battles are saved by date, and from a game's second war as `date~wN`, so a war played with testing skips can never
  clash with the next war's dates. The game reads both and shows one war at a time.
- Bot lords each have their own hero class, spread across the classes before any repeats.

## Gold & Base Buildings

- Starting gold of 450 on day 1; base pay of 320 gold after day 1, growing 60 a day (320, 380, 440, 500, 560, 620); castle tiers add 110 (Fortress) or 220 (Citadel) a day (`js/config/balance.js`). Kill spoils, Santa bounties, contracts, dowries and the bottom-of-the-board catch-up (175–375 gold) come on top.
- **Same-day refunds and Reset plan:** Soldiers and items bought during the current planning phase refund for 100% of their purchase price. A **Reset plan** button on the bottom right of the map reverts all unsealed planning-phase changes back to the start of the current planning phase.
- **Placeable Base Buildings (Tiers 1–3):** Every lord manages four tiered structures, with **Barracks**, **Blacksmith**, and **Shop** placed directly on the expanded deployment field (acting as destructible barricades in battle, rebuilding free each day, and opening their own menus when tapped or via Base):
  - **Castle** (Castle 0g / Fortress 200g / Citadel 420g): castle HP, daily gold income, walls, castle defences, and Tower Lv2/Lv3 unlocks.
  - **Barracks** (Wooden Barracks 0g / Stone Garrison 180g / Grand Warhall 380g): unlocks recruitable Unit Tiers 1, 2, and 3.
  - **Blacksmith** (Timber Forge 0g / Stone Foundry 180g / Runic Smithy 380g): unlocks Armoury gear tiers and Unit-Type Upgrades.
  - **Shop** (Merchant Stall 0g / Timber Emporium 180g / Arcane Bazaar 380g): unlocks Hero Item Shop Tiers 1–4 (grouped by tier tabs in Shop; T2 generally affordable days 2–3, T3 days 4–5, T4 days 6–7).
- **Santa on the Hill:** Neutral boss guarding the central hill every battle (HP and ATK scale by day 1–7). The lord who lands the killing blow earns `120 + 60 × day` gold plus a deterministic random item matching the day's tier (or its gold value if all 6 slots are full).
- **Early Battle Start:** Hosts can enable **Early battle start** in War Settings so a day's battle begins automatically once all active human lords seal orders, subject to a configurable minimum gap (4, 6, or 8 hours; 6 hours default) between battles.

## Soldiers

- Bought with gold. Up to 6 start on the field; up to 3 reinforcement waves (unlocked for 60, 100 and 150 gold) each add 3 slots and a free Footman that marches out when that wave deploys (locked waves do not deploy or spawn a free Footman).
- **Unit-type upgrades (Tier 1 and Tier 2):** Instead of individual soldier levels, each of the 10 recruitable unit types has two army-wide tactical upgrades (bought in Army → Upgrades, gated by Castle Tier). Upgrades apply to every soldier of that type on the field and in reinforcement waves, including free wave Footmen (`UNIT_UPGRADES` in `js/config/units.js`).
  - Footman (120g): T1 Tower Shields (140g, -30% ranged damage taken); T2 Phalanx Pin (220g, +35% HP, 50% slow aura).
  - Bowman (150g): T1 Bodkin Arrows (160g, ignores 50% armour); T2 Double Shot (250g, every 3rd attack fires a bonus arrow for 75% damage).
  - Cleric (180g): T1 Twin Prayer (180g, heals 2 allies); T2 Sanctuary Chorus (280g, heals 3 allies and grants 15% damage reduction for 2s).
  - Raider (190g): T1 Torch & Plunder (180g, +40% damage to castles, walls, and towers); T2 Pillager's Rush (280g, +25% attack speed and 20% lifesteal).
  - Battle Mage (240g): T1 Arcane Blast (220g, 1.6-tile splash radius, 75% splash); T2 Frostfire Bolts (320g, hits slow 25% and add +15% magic damage taken for 2s).
  - Dwarven Sniper (300g): T1 High-Calibre Shot (240g, +0.6 range, +40% vs heroes); T2 Headhunter (360g, 25% 2x crit, +50% below 40% HP).
  - Knight (340g): T1 Plate Barding (260g, +50% HP); T2 Heavy Lance (380g, +50% ATK, 35% melee cleave within 1.1 tiles).
  - Battering Ram (360g): T1 Ironclad Roof (240g, -35% tower/ranged damage taken); T2 Siegebreaker Head (360g, +50% damage to castles and walls).
  - Catapult (360g): T1 Flaming Boulders (240g, 50% splash to defenders within 1.5 tiles); T2 Counterweight Arm (360g, +0.6 range, 25% faster firing).
  - Powder Cart (340g): T1 Reinforced Kegs (220g, +60% HP, +25% move speed); T2 Black Powder Payload (340g, +40% castle blast, 3.2-tile radius, no friendly fire).
- **Every soldier starts every battle at full health.** (Older text that says fallen soldiers come back at half health
  is out of date.)
- One soldier on the Deploy tab's first field square is the castle guard and stays home.
- A Cleric has no attack: its stat shows how much it heals each pulse. Types: Footman, Bowman, Cleric, Raider, Knight, Battle Mage, Dwarven Sniper, and the siege engines Battering Ram,
  Powder Cart and Catapult (`js/config/units.js`). Mercenary groups can be hired by sealed bid from day 4.

## Heroes

- One hero a war, one of five classes (Warrior, Shaman, Rogue, Mage, Archer/Ranger) with three skill trees each
  (`js/config/trees.js`, `docs/hero-skill-trees.md`). Every level gives one skill point; the cap is level 15 (25 from 23 Nov, `lvlV2`).
- The class is chosen when registering and can be changed only while registration is open. Once the war begins it is
  fixed for the whole war; the next war's registration is the next chance to pick again.
- Heroes are secret while registration is open. Once it closes, every lord's hero is public: the war-begins screen lists them all and
  each hero stands beside its castle on the Day 1 map. A lord's hero is saved on their public profile (`cls`).
- A hero's sprite wears two tones of its lord's colour: the bright colour for trim, sashes and shields and a dark shade for the outfit
  (the Rogue's outfit is darker still).
- A hero gains at least 2 and at most 3 levels a day (`MIN_GAIN`, `XP_CAP`).
- Faster levelling (from 23 Nov, `lvlV2`): a hero starts at level 1 and gains at least 3 and at most 4 levels a battle (`MIN_GAIN_V2`,
  `XP_CAP_V2`), up to level 25 (`MAX_HERO_LVL_V4`), so after six battles it is level 19 to 25. Each level needs a flat 130 experience
  (`XP_V2`); about a third of heroes reach 4 in a battle. Each level adds 7% of base health and 5.25% of base attack (`HP_STEP_V4`,
  `ATK_STEP_V4`; before it 12% and 9%), so a level 25 hero matches the old level 15. The ultimate needs level 12 (see Base skill and ultimate below).
- **Base skill:** every class has one, shown above its three trees (`BASE_NODE` in `js/config/trees.js`): Warrior Ground Slam (a shockwave in a
  line toward the nearest enemy: damage and a short slow), Shaman Healing Wave (12s cooldown; a chain of light that heals the most wounded ally, then bounces to more), Rogue Flicker Strike (steps behind a hero or backline
  target within 1.5 tiles and strikes, keeping stealth; `FLICKER_R`), Mage Teleport (12s cooldown; 1.5 tiles toward the castle — or to safe open space inside the arena away from enemies in sudden death — with a short shield when overwhelmed; `TELEPORT_R`) and
  Ranger Piercing Shot (an arrow through a line of enemies). It has 3 ranks and a short recharge (8 to 12 seconds). **One point in it is
  needed before any tree node can be learned.** Its points count as spent points but not towards a tree's gates.
- **Ultimate:** needs hero level 12 and ten points in its own tree (the base skill does not count), so it is the 12th point at the
  earliest: day 4 for a hero that levels fast (13 on day 4 needs four levels every battle), day 5 for everyone. A hero can learn only
  one ultimate. The Mage's Arcane tree has Disrupt (a silence pulse) in place of the old Blink & Disrupt.
- **Smart ultimate casting:** Every ultimate now triggers at its own high-impact tactical window rather than a generic 2-tile check, weighting enemies of your `#1 target` lord and bounty heroes higher, with a safety valve below 35% hero health in a hero fight or in sudden death so ultimates are never held unused (`js/sim/heroTrees.js`):
  - **Survival & duel ultimates:** Avatar of War waits until below 55% health in combat; Blade Fury fires in a hero duel below 75% health (or while taking hits) or against 4+ melee foes.
  - **Protection & tempo ultimates:** Fortress Wall and Totem of the Titan require at least 3 nearby allies in combat with at least one actively taking damage; Time Warp fires when 2+ healthy allies clash within 5 tiles; Rallying Charge fires with 2+ healthy soldiers closing within 5 tiles. Heroes **stand and fight** (suppressing retreat, kiting flee, and low-health Rune of Homecoming recall) while Avatar of War, Blade Fury, Fortress Wall, or Totem of the Titan are active.
  - **Area-of-effect ultimates:** Meteor Strike, Blizzard, Chrono-Storm, Deadly Cloud, and Rain of Feathered Death target the densest in-combat clump within reach (and include enemy castles in clump scoring when in range).
  - **Assassination & control ultimates:** Dragon-Slayer Shot searches up to 8 tiles and triggers at 55% health or below on your `#1 target` or bounty hero (50% on other heroes); Shadow Dance searches up to 4.5 tiles on wounded backliners or multi-target clashes and cycles all 5 strikes onto surviving targets; Spirit Wolves summons early in a clash within 3.5 tiles; Barricade & Minefield fires as melee or heroes close within 3.5 tiles.
- **Graceful casting (28 Nov):** a few skills wait for the moment a player would pick. Area damage spells (Fireball, Chain Lightning, Thunderclap,
  Arrow Volley, Caltrop Bomb, Frost Nova, Executioner's Whirlwind, Ground Slam, Piercing Shot) cast only on 2+ enemies or an enemy hero (`worth`),
  or at a castle with no enemies about. Healing Wave waits for an ally below 70% health. Teleport waits until the Mage is overwhelmed: 3+ enemies
  within 2 tiles, 20% of its health lost in 2 seconds, or below 40% health with an enemy close. There is no "Cast when" choice for skill-tree heroes (removed 26 Nov). The ultimate is still planned for a night with "Plan the ultimate for tonight".
- A fallen hero respawns at its castle (up to twice a battle, scaling from 8.5s at level 1 up to a maximum of 20s), except in sudden death.
- From 20 Nov (`skV2`) every skill rank adds an even step worth at least about two thirds of rank 1 (`TREE_V2` in
  `js/config/trees.js`); older battles keep the old values.
- Up to 6 items; gear upgrades (weapon, armour, charm) last the week.
- Hero class (from 22 Nov, `balV5`, `heroTypes` in `js/config/balance.js`): every hero attacks with the Hero damage type and wears
  Hero armour, whatever its class. Hero damage does 120% to light, medium and heavy armour and 50% to castles and walls; Hero armour
  takes 90% from blade, pierce, magic and precision and 80% from siege; hero against hero is 100%. Ability hits that name their own
  type (pure poison, siege blasts) keep it. Before then each class had its own types (`CLASS_TYPES`).
- Hero rebalance (from 22 Nov, `balV5`): base stats `CHAMP_V5` over `CHAMP_V3` (warrior 700 health and 25% armour, archer attack 24,
  mage attack 30, rogue 510 health), skill values `TREE_V5` over `TREE_V2` in `js/config/trees.js` (Berserker, Tactician, Sniper,
  Marksman, Rogue, Mage and Shaman nodes), and a shorter Avatar of War (`AVATAR_V5`: 5s, 15% heal, 35% splash). Tuned on 1,800
  bot battles of 8 lords: every class wins 11 to 14.5%.
- Hero balance (27 Nov, tested with `tools/hero-lab.mjs`): Rogue 580 health and 14% armour (`CHAMP_V5`), Ambush and Poisoned Blades lower; Archer attack 25;
  Arcane Mastery also adds attack damage, Disrupt and Empowered Synergies stronger, Arcane Missiles every 3rd attack fires 3 bolts for 75% (falling
  back on the target); Fireball and Chain Lightning hit softer and recharge slower (8s, 10s); Taunting Shout lower; Headshot back to its `TREE_V2`
  values; Grounding Totem, Command Banner and Vanish stronger (all in `TREE_V5`).
- **Poison spreads (27 Nov):** the Rogue's Poisoned Blades also spread a stack to the nearest other enemy within 1.5 tiles on every 2nd hit,
  so the Venom Rogue can wear down a crowd and not only one target.
- **Weak trees buffed (27 Nov):** Totemic (a Grounding Totem every 10s, was 14; stronger War Drum Pulse), Shadow (Smoke Bomb longer, Shadow Dance
  80% of Ambush, was 60%), Trapper (Spike Trap hits harder, Net Shot recharges in 14s, was 20), Berserker (Cleave and Bloodthirst stronger) and
  Tactician (Sapper Coordination stronger, Rallying Charge +30% damage, was 20%).
- **Skill tree identities:** Each of the 15 skill trees fits a distinct strategic archetype with clear strengths, weaknesses, and counters (`js/config/trees.js`, `js/sim/heroTrees.js`):
  - Warrior: **Vanguard** (Protector — Shield Bash also grants a 4s self-shield to keep shield synergies active), **Berserker** (Reckless carry — Blood Rage increases damage taken by 3% per stack, and Avatar of War no longer heals on cast), **Tactician** (Siege commander — Command Banner recharges in 15s, and Inspiring Presence replaces Fortify to boost nearby soldiers' damage and grant 12% damage reduction while 2+ own soldiers stand within 3 tiles).
  - Shaman: **Storm** (Swarm-breaker — Stormcharged replaces Thunderclap, dealing bonus damage to slowed enemies with no close-range peel), **Totemic** (Zone anchor — War Drum Pulse grants magic resist inside Grounding Totem instead of melee siege damage), **Ancestral** (Life-drain bruiser — Spirit Leech heals from basic attacks as well as abilities, Ancestral Grasp and Hex recharge faster, and Last Stand Offering triggers below 45% health).
  - Rogue: **Shadow** (Glass-cannon assassin — Ambush hits for 2x, Vanish uses its shorter cooldown, and Cheap Shot adds +20% damage taken for 3s), **Venom** (Anti-sustain saboteur), **Duelist** (Skirmisher — En Garde replaces Backstab, granting bonus damage and dodge against enemies attacking the Rogue).
  - Mage: **Pyromancy** (Glass-cannon artillery — Searing Flames replaces Melt Armour, amplifying magic damage on burning targets and refreshing Ignite on basic attacks), **Frost** (Anti-dive warden — Frost Nova has 2.4-tile reach and a 9s cooldown, Shatter also applies to slowed targets, and Blizzard deals stronger damage), **Arcane** (Anti-magic support — Arcane Mastery focuses on spell reach and team magic resist, Disrupt fires a damaging silence pulse at spell range, and Arcane Siphon replaces Arcane Missiles to freeze enemy hero cooldowns and speed allied attacks every 3rd hit).
  - Ranger: **Marksman** (Backline carry), **Trapper** (Area-denial kiter — Spike Trap tosses a trap under a nearby enemy on an 8s cooldown, and Entangling Wire boosts damage to rooted or slowed enemies), **Sniper** (Giant-slayer).
- Resting at home (`HOME_HEAL` in `js/sim/battle.js`): a hero within 2.5 tiles of its own castle that has been stationary and neither attacking nor being attacked for 2 seconds slowly regenerates 6% of its health a second, until full or until movement or combat restarts the wait. Heroes cannot heal at base while in combat, in sudden death, or after their castle has fallen.
- The hero's attack is shown as its own damage with the items' extra in green beside it (Whetstone 6, Gauntlets 12, Daedalus 12,
  Divine Rapier 100).
- From 20 Nov (`shellV2`) the Anti-Magic Shell has no timing setting: it fires as soon as the hero engages an enemy hero
  (attacking one within reach, or being attacked by one), whenever it is off cooldown.
- Items from 20 Nov (`itemV6`, `ITEM_V6` in `js/sim/battle.js`): Healing Salve heals 220 (was 300) and costs 60; Ring of
  Health gives +120 health and 8 a second (was 140 and 10) and costs 100. Anti-Magic Shell lasts 7.5s and makes the hero
  immune to magic: hero abilities, ultimates and magic attacks. Rune of Homecoming is no longer once a battle: when the
  castle is attacked or the hero drops below 30% health (more than 4 tiles from home), the hero channels for 1.5s, then
  it and every ally within 4 tiles go home; 45s cooldown. Talisman of Will: stuns, roots, slows and silences 75% shorter.
  Orb of Fire splashes 50% within 1.5 tiles. Crystalys: 25% chance of 1.8x. Pipe of Insight: 60% within 4 tiles.
  Boots of Speed +0.42 move speed (was +0.35). Divine Rapier: +100 damage on each weapon hit, abilities unaffected
  (was double all hero damage).
- Regeneration items from 22 Nov (`balV5`, `ITEM_V7`): Mending Herbs 3 a second and costs 50 (was 5, 40 gold); Ring of Health
  +120 health and 5 a second and costs 125 (was 8, 100 gold); Mender's Charm heals allies 5 a second (was 8).
- Aura items (Banner of Might, Iron Standard, Pipe of Insight, Mender's Charm) reach the holder, their soldiers and summons, and
  the units of any lord they have a pact with, both ways; castles are left out. They are late-game items (tier 3) costing 450
  gold each (the Mender 270). From 27 Nov (`auraV2`, `AURA_V2` in `js/sim/battle.js`) no aura effect is stronger than 30%: Banner
  24% more damage, Iron Standard 18% less damage, Pipe of Insight 30% less damage from hero abilities (was 60%). Two auras of
  the same kind never add up (the strongest wins), and a unit takes at most one Mender's Charm heal a pulse. Different auras do
  combine. Prices are not dated: they changed with the pull request.
- **Damage block items:** Iron Buckler (2.1 base / 2.4 with `ITEM_X`), Shiva's Guard (3.5 / 4), Ring of Protection (4.2 / 4.8), and Vanguard (8.4 / 9.7) are 30% weaker and **do not stack** — only the highest block applies.
- **Item cost increase (from 18 Dec 2026, `ITEM_COST_V2_FROM`):** all item shop prices increase by 30% (rounded to the nearest 5 gold) after the 17 Dec planning phase.

## Defences (from 17 Nov)

- **Traps**, up to 4, are permanent: buy once in Base → Defences, place them on the map, and each fires once every
  battle. Move or sell them from the map. Spike Pit, Snare, Blade Trap, Bomb Trap, Sand Pit (siege engines only).
- **Walls**, up to 5: tap Walls in Defences, then tap tile after tile on the map, paying 35 gold each. Walls next to
  each other line up and draw as one wall. They rebuild free each day and can be turned or sold but not moved.
  Wall health depends on castle tier (Palisade 100, Timber 170, Stone 250).
- **Towers**, up to 2 (Tower I and Tower II slots): Archer Tower Lv1 (150 gold) → Archer Tower Lv2 (100 gold, Fortress) →
  one Lv3 tower (150 gold, Citadel): Archer Tower Lv3, Fire, Bomb, Magic or Sniper. Each slot shows the tower's stats beside
  the picked upgrade's. Towers never move (pinned to their tile from 19 Nov) and can't be moved; sell and rebuy to relocate.
- The top of the Defences tab counts what you own against each limit: traps out of 4, towers out of 2, walls out of 5.
- From 19 Nov **walls block everyone**, including their owner's and allies' soldiers, who route round through the gaps.
  The planning rules always keep a way through to every castle.

## Orders (from 20 Nov)

- **Targets:** at least 1 and up to 3 a day, in order, before you can seal. The army goes after the first one still standing. An ally (a pact
  carried from the last battle) can only be picked when the pact is set to Betray or Break; setting it back to Keep takes them
  off the list.
  The target list shows the bounty on the top three of the board beside their Target button (♛ +gold for killing their hero or
  taking their castle), and their castles wear a crown on the map: gold for 1st, silver for 2nd, bronze for 3rd. There are no
  crowns or bounties until the board has points, so none on day 1: they appear after day 1's battle.
- **Army plan:** what the army does once the fight in front of it is over.
  - Conquest (default): their hero, then their army, then their castle, then the next lord.
  - Hero hunt: hero to hero; soldiers only when they are in the way.
  - Siege: castle to castle, stopping only for what blocks the way.
  - Army slayer: their soldiers first, then their hero, then their castle.
  - A tick box holds the central hill for the first 2 minutes.
- **Army falls back when:** never, castle under attack (3+ enemies within 3 tiles), a siege engine within 5 tiles of
  the castle, the hero falls, or the hero falls back. The army goes home, fights what is there, and returns to its plan
  4 seconds after the danger has passed.
- **Hero stance:** sets when the hero alone goes home to heal (aggressive 12%, skirmish 30%, cautious 45% health).
  Soldiers never retreat on their own. Mage and Archer heroes take a short step back when a melee fighter hits them.
- **Combat groups:** what the hero, melee, ranged and healers go for first within their reach (Hero, Melee, and Ranged can also prioritise **Enemy castle**, locking onto the target castle within 5 tiles or weapon range + 1.5).
- **Reach and order commitment:** melee fighters, heroes included, stop for an enemy within 2 tiles, ranged fighters within 3 (`ENGAGE_MELEE`, `ENGAGE_RANGED` in `js/sim/battle.js`). Anyone who is struck answers the attacker (up to 4 tiles) unless already swinging at an enemy in range (or swinging at a castle under a Siege plan or 1st-priority Enemy castle). Once a fighter is fighting its target army, it may pick any fighter of that army within 5 tiles (`ENGAGED_R`) by its combat group's priorities. Front armies stick tightly to their chosen target and Front plan: passing third-party lords only stop them within 1.5 tiles (`THIRD_PARTY_REACH`), Siege and non-hero Hero Hunt only stop within 1.2 tiles (`SIEGE_REACH`), Hold the Hill marches straight to the hill until arriving, and Front armies do not chase third-party runners or divert to passing non-target castles.
- From 19 Nov an enemy siege engine within 3 tiles of a castle becomes the first target of that castle's defenders.
- Before 20 Nov: a "heading", up to 5 if-then battle commands, and per-soldier orders (escort, attack a lord). These
  only apply to replays of older battles.

- **Weekly rituals** (once per war week, lasting one battle; `BLESSINGS` in `js/config/orders.js`):
  - **Siegebreaker:** +40% damage to castles, walls and towers.
  - **Warhorn of Fury:** +20% movement speed and +15% attack speed for the whole army.
  - **Bastion's Oath:** +35% castle max health, and +25% damage for towers and Guard.
  - **Arcane Surge:** +20% hero max health and 30% faster hero ability recharges.
  - **Undying Resolve:** +25% damage for the whole army while below half health.

## Zones (`zoneV1`)

Practice and real wars use these rules from the 26 Nov battle (`ZONE_V1_FROM` in `js/config/orders.js`). They replace the army plan, the fall-back list, the hero stance and the three target slots.

- **Placement sets the job.** The deploy field splits into two zones (`zoneOfTile`): the **Guard** (tiles within 1.5 of the
  castle) stays home and defends; the **Front** (the rest of the field) marches on the #1 target. There are no flanks, so every
  lord's Front has the same size and shape. The hero takes the job of the zone it stands in. The map tints each zone and labels
  it, and the Strategy tab counts what each zone holds and warns about an empty Front.
- **Up to three targets, in order.** The Front marches on the first still standing and, when its castle falls, on to the next; after
  them, the lord just above you on the board. The targets carry over to the next day (`pickReset` keeps them), but each day they
  must be confirmed before sealing: the Strategy tab says they were kept from yesterday with a Keep these targets button, and any
  change to them counts as confirming. The map draws the route to the first target, then fainter lines on to the second and third.
  Each rival on the target list (and rival castle sheet) shows compact scouting hints from yesterday's public battle and map position (e.g., **Razed you** / **Hit you**, yesterday's build such as **Siege**, **Fortress**, **Hero carry**, **Swarm**, or **Hill**, and **Neighbour** for direct flank neighbours).
- **The Front's plan:** Assault (fights what it meets), Siege (slips past armies to the castle), Hero hunt (heroes first) or Hold
  the hill (takes the hill and holds it until 2:00, then marches on the target). Front plans only guide movement and target choice;
  there is no counter damage bonus between plans.
- **Army temper** (whole army, hero included): Reckless (+15% damage, 15% more damage taken, never falls back, aggressive hero),
  Steady (falls back when 3 enemies reach the castle) or Wary (10% less damage, 20% less taken, falls back when 2 enemies reach the
  castle, cautious hero).
- **Waves have no zone choice:** every wave joins the Front and follows the army's targets, Front plan and combat priorities once it
  has cleared the castle area.
- **On the march** ranged soldiers and clerics stay behind their zone's melee line until they are near the fight. Only the Front
  marches in formation.
- **Routes follow the target:** a lord beside you (the nearest castle on your left or on your right, looking at the hill;
  `sideNeighbours`) is attacked straight along the flank, castle to castle. Any other lord is attacked through the Front: out along
  your own road to your gate (where the road leaves your base, just inside the small tree clumps between bases), on to the target
  castle's gate, then in along that castle's road (cutting straight across from gate to castle ran into the tree clumps)
  (`gateRoute`; `GATE_*`, `RING_GAP` in `js/config/orders.js`). The same goes for any fighter the army is walking to: one from a lord
  beside you is walked to straight.
- **Route lines:** while planning orders the map draws the Front's route to the #1 target: straight along the flank to a lord beside
  you, otherwise through the gates (or to the hill when holding it, ending in a ring). Later targets are drawn the same way, fainter. An empty Front (no soldiers, hero or waves) draws nothing; the Guard never does.
- **Getting unstuck:** a soldier that has tried to walk for 2 seconds without getting anywhere takes a step to one side (the other side
  the next time) and, next to one of its own side's walls, may step through its own side's walls for a moment.
- **Default placement:** a new player's soldiers all start in the Front with the hero (`zoneSpots`); newly bought soldiers join it too.
  Each player shapes their own army from there.
- **Bot shapes:** each bot keeps one shape for the war, picked by its seed (`BOT_SHAPES` in `js/sim/bots.js`): spearhead (all Front),
  anchored (one soldier in the Guard) or turtle (two soldiers in the Guard). The shape sets where its
  soldiers stand; its build still sets the Front's plan. Bot heroes always lead the Front. Practice rivals stand
  their two soldiers by the same shapes.
- **Hill points:** the lord who held the hill longest (at least 10 seconds) scores 1 point, times the day's weight; a tie shares it.
- **Sudden death time-out:** the winner is the side with the best health left plus damage dealt all battle (each as a share of
  the sides still standing), not health alone.
- Bots: each build has a Front plan (the shape, above, sets where soldiers stand); their temper follows their old stance.

## Agency pass (`tuneV1`)

Practice and real wars from the 26 Nov battle (`TUNE_V1_FROM` in `js/config/orders.js`).

- **Talents:** every skill-tree value is 25% stronger (`TALENT_X`), and the hero screen shows the stronger values.
- **Items:** the health, attack, block, speed, lifesteal and thorns that items add are 15% stronger (`ITEM_X`).
- **Mercenaries arrive 10 seconds in:** hired mercenaries march out of their lord's castle 10 seconds into the battle (`MERC_ARRIVE`),
  not at the start. In replays every mercenary carries a floating gold coin with crossed blades (the old MERC label is gone), and every mercenary
  type has its own creature sprite, drawn in `js/render/mercSprites.js`: Swamp Troll, Skull Warlord orc, one-eyed Ogre, Centaur (a
  human archer on a horse), purple Dark Elf, hooded Necromancer and Skeleton Guard. Only a small accent shows the lord's colour.
- **Slower Rogue and Archer:** the Rogue moves 2 tiles a second (was 2.4) and the Archer 1.9 (was 2); the Warrior moves 1.7, the Shaman and Mage 1.6; Shadowstep makes it at most 10% faster
  while hidden (4, 6, 8, 10% by rank, as it fights; was up to about 39%); Flicker Strike reaches 1.5 tiles.
- **The Rogue fights like every hero:** it no longer has its own 7-tile hunt for Mages and Archers (or the backline hunt while hidden);
  like every hero it picks targets by its lord's Combat settings: the hero's target order (heroes, melee, ranged, lowest health and
  so on) and the fixed reach (2 tiles for melee). Its finishing blows on weakened enemies stay.

## The battle

- **Opening timing.** Every fighter waits up to 0.8 seconds before its first swing, and each hero skill starts on a 2 to 5 second
  cooldown (the ultimate 10 to 18). Until now these come from the battle's dice (the battle date in real wars), and in tests they
  caused most of the luck in a battle. With fixed timing (`timeV1`, battles from 26 Nov, `TIME_V1_FROM` in `js/config/orders.js`; practice always)
  they are spread by each fighter's place in its own lord's line-up (`fixedFrac` of its slot), so the same orders against the same
  rivals give nearly the same battle, and no seat gets better timing than another (the first version counted fighters across the whole
  battle, seat by seat, which favoured some seats). Real percentage chances (dodges, crits, misses, skill procs) stay random.
- Fought on a ring map: castles round the edge, a hill in the middle (holding it gives gold and hero experience, not
  points), forest round the rim and small tree blockades between bases. Trees and walls block movement.
- Militia muster at every castle on a timer. Reinforcement waves march on their triggers.
- Waves: each wave goes when its own trigger is met, at least 30 seconds after the last, and one is forced out at each
  minute mark. From 20 Nov (`waveV2`) a castle in trouble also sends waves early: each time it drops below 75%, 50%
  and 25% health, the next unsent wave rushes out, at least 10 seconds after the last wave, so they never all leave at once.
  Each wave has a Rush box on the Deploy tab, ticked unless the lord unticks it. Only ticked waves rush out, the earliest
  first; unticked waves still go by their trigger or deadline. Below its k-th mark a castle counts every wave already out
  (however it went), so unticking never makes the other waves rush sooner. Older plans count as ticked.
  Also from 20 Nov waves have no orders of their own: every wave first fights enemies within 8 tiles of its castle,
  and once that area has been clear for 4 seconds (or the castle has fallen) it follows the lord's army plan.
  Each wave has its own deadline (90 seconds per wave): Wave 1 at 1:30, Wave 2 at 3:00, Wave 3 at 4:30. A wave goes when its trigger happens or at its deadline, whichever comes first (still at least 20 seconds after the last wave). The Deploy tab shows each deadline as a stopwatch badge beside the trigger chip, and only offers set times earlier than it. The triggers: a set time (20s to 4:30), castle attacked, castle below half, hero dies, all soldiers dead, an enemy hero dies, any ultimate cast.
  From 20 Nov (`waveV4`) "castle attacked" becomes **"When enemies reach my castle"**: an enemy soldier, hero, summon or
  siege engine within 3 tiles of the castle and nearer to it than to its own castle, or the castle's first hit, whichever
  comes first. Towers never count. Plans that chose "castle attacked" get the new trigger with no change needed. (Castles
  can be under 7 tiles apart, so a wider area fired in the first seconds as armies marched past.)
- From 22 Nov (`balV5`, `WAVE_GAP_V5`) every wave goes at least 20 seconds after the last, whether it goes by its trigger, its
  deadline or an emergency rush.
- In the replay each castle shows one bar per unlocked wave: bright yellow when ready, dim amber while waiting out the gap since
  the last wave, dark grey once gone. A small stopwatch beside them drains over the wait; it turns red when an emergency
  wave is due and will rush out as soon as the wait ends.
- The castle guard you pick on the Deploy tab is extra: every castle still keeps its own free guard. The picked guard
  gets no bonus stats; it just stays near the castle and defends instead of attacking.
- The top soldier chip counts every soldier you own (field and waves) out of all your room: 6 on the field plus 3 for
  each unlocked wave.
- A lord is knocked out when their castle falls; their army fights on without a base.
- **Sudden death** at 5 minutes (`SD_AT = 300`), capped at 2 minutes (`SD_LEN = 120`), if more than one side is left:
  - Castles, towers, siege engines, totems, and any surviving heroes or units whose castle has already been destroyed are disqualified from sudden death.
  - Everyone else is drawn into a ring half the old size and can't leave it. Each army enters on its own castle's side, and the lords still standing are spread evenly round the ring.
  - Every living or mid-respawn hero enters with revive-based minimum health (ignoring any remaining respawn timer): 100% HP with 2 revives left (never died), at least 80% HP with 1 revive left (died once), or at least 60% HP with 0 revives left (died twice). Permanently dead heroes stay out. Surviving soldiers are topped up to at least 50% HP. Fallen heroes do not respawn during sudden death.
  - The last side standing wins, and eliminated lords place in reverse order of when their last fighter falls in the arena (ties on the same tick break by castle health, siege damage and hero kills); when the 2-minute cap runs out, surviving sides rank above eliminated ones by health left plus damage dealt.

## Points

- Placing (`placePts` in `js/sim/battle.js`): one point per place, so last scores 1 and first scores one per lord, plus 1 for winning (`PLACE_WIN_BONUS`); with 10 lords that is 11, 9, 8, 7, 6, 5, 4, 3, 2, 1.
- Longest hill hold (at least 10 seconds): +1 point (`HILL_PTS`). Placement and hill points count 1.5 times on days 5, 6 and 7 (`DAY_WEIGHT_PICK`).
- Betrayal: +2 points plus +1 point per additional day allied together per betrayed ally (`TREACHERY_PTS`, `BETRAY_DAY_BONUS`, counted separately for each betrayed ally in a 3-lord alliance), plus 25% of each victim's battle spoils.
- Contracts (`CONTRACT_PAY` in `js/config/contracts.js`): +1 easy, +2 hard, +3 against a rival (doubled on a Glory day), plus 80/130/200 gold. Take one from Orders > Contracts, or from the Daily Noticeboard (the ! above the map): it shows the day's effect (the twist; day 1 shows a welcome to the war instead), the alliance changes at the last battle, any new mercenary headliner, and the Daily Contract and Daily Target buttons. It pulses each new day, and until a contract and a target are picked. The contract board no longer pops up by itself.
- Hero kills, unit kills, and castles razed do not award leaderboard points; instead they pay bonus gold (`25 + 5 × hero level` per hero slain, 5% of unit cost per bought soldier/tower/mercenary slain, `125g` per castle razed, plus top-3 leaderboard bounties: full doubled bounty for razing their keep and 1/3rd for slaying their hero) to strengthen your army for later battles.

## Screens

- **Tavern (Betting & Mercenaries):** Accessible via the Tavern icon below Shop from Day 1 (`js/config/bets.js`, `js/ui/sheets/camp.js`).
  - **Betting (Pari-Mutuel):** Wager in 25g steps on **Day Winner** and/or **First Knocked Out** (cannot bet on yourself to be knocked out first). Winners in each market split the losing pot proportionally to their stake (zero gold inflation; if no losers exist, stakes are refunded).
  - **Mercenaries:** Before Day 4 the tavern has no mercenaries in town yet; from Day 4 onward, mercenaries (including the suicidal **Goblin Sapper Squad**) stay at the tavern offering sealed-bid hire.

- Watch replay and Highlights: the battle is fought again on the phone, which takes about a second, so it is done in the background while the
  report is on screen and kept for the button. If it is not ready, a "Preparing the battle…" note appears at once while it runs.

- Share the day (battle report, under Watch and Highlights; `js/ui/share.js`): builds a 1080 × 1350 picture and a few lines of text
  from the saved battle: the day's winner (or the allies who won together) with their hero, the biggest upset (a lord who came into the
  day at least 3 places lower and finished in the top three), each betrayal whose bomb went off and whom it hit, the most hero kills and most unit kills, and the
  war's standings with each lord's move since the day before (the sharer's row is highlighted). It opens the phone's share sheet; where
  that isn't available it saves the picture and copies the text.

- Pre-battle screen ("The houses gather"): a line says whether you have allies; then each alliance is a coloured side with a header
  ("Alliance of the Wolf", "Alliance of the Eagle", etc. matching its animal crest, lord count, new today / held from yesterday / grew today), separated by VS, then the lone lords
  ("Lone wolf" when exactly one stands alone). Lords sit two to a row in same-size tiles: banner, name, class and level, and the hero;
  a lord who wins a mercenary band at the auction sees its lead sprite march over from the auction panel
  and stay as a small icon on the corner of their hero. Team colours come from `allianceGroups` in `js/replay/flow.js`.
- In the replay, allied castles sit together in the side strip, outlined in the team colour (no lines across the map).
- Team crests (`js/render/crests.js`): each alliance has a shield cut into one slice per lord in that lord's colour, with a white animal head
  (wolf, eagle, lion, bear, stag or boar, picked from the members so it is the same on every phone and different between alliances), an
  aged-gold rim and a hanging ring. It sits above each allied castle (above the health and wave bars) and a smaller one above each allied
  hero's name tag, and heads each alliance on the muster screen. When a lord's last pact ends (a betrayal, or the last alliance splitting)
  their crest cracks along the lines between lords and the pieces fall away over 1.7 seconds.

- Wars page > Diagnostics: Copy diagnostics gathers the war's clock, my saved orders per day, my army and the orders each battle used,
  plus recent errors, for sending to the developer (`js/net/diag.js`).

- Once registration closes, a screen shows every lord in the war and the hero they brought, before day 1 planning.
- The shop bubble beside the map is black so the shop art blends into it. The hero's quick buttons no longer include Orders
  (use the Orders button on the bottom bar).

- Replay: a small castle for every lord sits down the left edge of the map, crossed out when it falls. The unit panel has a
  Follow button for any hero, and the home button goes back to your own hero. Last-hitting an enemy soldier, hero or castle pops a spinning gold coin and `+gold` number on the battlefield, and the player's top gold counter ticks up live as spoils are earned.
- Pre-battle screen: each alliance's lords sit side by side under one ALLIANCE box, biggest alliance first, then lords alone.
- Victory screen: allies who win together all appear; the winner's allies whose castles fell float beside them as ghosts (a wispy tail
  instead of legs), cheering them on; a winner
  who betrayed an ally that battle has the betrayed hero face down at their feet with a dagger in its back. Battle awards distinguish **Most Hero Kills** and **Most Unit Kills** alongside **MVP** and **Bronze Spoils**.
- Gift (day 2 and 5): Roll spins three reels, Stop slows them onto the three items (fixed in advance), the first is picked; one
  description and one Pick button below.
- Mercenary camp: it pops up once, on day 4 when it is introduced. After that each new headliner is announced on the Daily
  Noticeboard, and the Camp button pulses until the camp is opened (the headliner is tagged New today). + and − set the amount (from the minimum) and Place bid submits it; tiles show your bid.
- Level 3 towers fire big, bright shots in the replay: a flash on the tower and a projectile and burst for each type.
- Map strip: the hero has Abilities, Items, Stats (a drawn bar-chart icon), Move and Orders; the castle has Upgrade (its hint names the next tier and cost, like the other upgrade buttons), Base and Army; a
  wall has only Sell. Tapping the castle again does nothing more.
- Seal checklist: every line has a button to fix it; "hero on the field" shows only when the hero is missing.
- Title screen and in-game Settings menu: the title screen shows "Tap to continue" at the bottom and opens a popup menu with Join current war, Manage wars, and Settings; tapping the Settings icon in-game opens a popup menu with those three options plus Patch notes and Tutorial wizard.

## The end of a war

- After the war's last battle a spoiler-free **Final battle** screen opens first (`warCurtainSheet` in `js/ui/sheets/warend.js`) so you can watch Day 7 or its highlights unspoiled, or skip straight to results; finishing or closing it plays the **Crowning** ceremony first and then opens the war results (with a **Share the war** card for group chat). Practice mode plays the same ceremony and war results after Day 7.
- The crowning plays over the war results the first time they open, and again from the Crowning button: the other lords bow in a line
  under a podium, trumpets, a bronze crown on 3rd, silver on 2nd, then a drum roll and the gold crown on 1st with confetti and the
  winner's victory taunt. Each cheers when crowned; then the winner dances while 2nd and 3rd shake their heads.
- War results: podium, final standings and war prizes. Tap a lord for tabs: Stats (net worth, which is the gold in their final army, hero
  items, castle and defences; hero, unit and castle damage over the war; days won, kills, spoils, each day's points), Skills, Items,
  Army and Upgrades as they fought the last battle.
- Highlights reel: only ultimates that mattered are shown (a hero killed, or 4+ soldiers, within 5 seconds and 11 tiles of the cast),
  the best three of the fight by hero kills (45 each) and soldier kills (7 each). Every clip runs at least 4 seconds, and an ultimate's
  clip keeps the casting hero and everything that fell to it in frame. The reel ends on the Final placings (same rows as the results
  screen: place, colour, name, class, points, hero kills, unit kills, castles).
- Betrayal cut-away (main replay and highlights): the replay pauses and a banner names the betrayer and the betrayed in their colours,
  the camera cuts to the hero with the bomb for 2 seconds, then the fuse and blast play in slow motion on the castle, then the camera returns.
- Top 5 moments: the war's highlights are the five biggest moments of the whole war (at most two of a kind), played in order.
- Muster Hall & Hall of Fame: a gold crown with a count beside each lord who has won a war in this game. At the end of each war, 1st place earns **3 war points**, 2nd earns **2**, and 3rd earns **1**; these scores accumulate across wars and are shown in the Overall Standings between wars (Muster Hall and Hall of Fame).
- **KING badge & BRONSON tag:** The overall leader across wars wears a gold **KING** badge next to their name during daily wars (and between wars) to paint them as a target. During each war week (from Day 2 onward, once points exist), whoever sits at the bottom of that week's leaderboard wears a white-on-bronze **BRONSON** tag next to their name; it updates daily and resets each new war.

## Battle report

- In a friends war, the report of a battle this device hasn't shown yet opens first when you next plan, with Watch and
  Highlights for the replay. Every other pop-up (gift, invitations, tips, What's new, the mercenary camp) waits until it is
  closed, and if the result lands while the camp, the seal screen or Orders is open, the report takes its place.
- A card per lord: medal, colour, hero sprite, name, points, and chips for heroes killed / deaths / assists, soldiers
  killed, castles taken, damage dealt, levels and gold. Build opens their skills and items; tapping a lord shows net worth and damage to heroes, soldiers and castles, then skills, items, upgrades and army. Deaths, assists and damage are recorded from 20 Nov. An assist is damaging an enemy hero in the
  10 seconds (`ASSIST_SECS`) before another lord kills it.

## Alliances

- **Real-time 3-seat Alliance Houses:** Alliance proposals, approvals, declines, and withdrawals happen live during each day's planning window (including Day 1) so no player wastes a turn waiting on an unanswered invite. An alliance holds at most 3 lords (`BLOC_MAX`) and there must always be at least two opposing sides.
  - A solo lord or 2-lord alliance can have at most 1 open outgoing proposal at a time (with an optional gold dowry paid at tonight's battle only if accepted).
  - Adding a 3rd lord to a 2-lord alliance works as one House proposal: either existing member proposes once, their ally approves first, and only then is the invite delivered to the 3rd lord. Private same-day alliances remain anonymous: an invited lord already in a private same-day alliance still receives the invite and may either decline or accept and switch alliances before dusk (notifying their former partner right away).
  - Once everyone in the proposal approves, the alliance locks in immediately for tonight's battle ("Starting tonight"), automatically shields those allies from your Target list, and auto-expires any conflicting open proposals so other lords are freed up right away.
  - Bot lords answer live proposals immediately using their deterministic terms.
- **Private vs Public alliance visibility (War Lobby setting):** Hosts choose in the Muster Hall / war setup whether newly formed alliances are **Private** (default — only the alliance's members see it until tonight's battle reveal) or **Public** (all lords in the war see newly formed alliances live in War Alliances and receive push notifications so they can counter-ally before dusk). Betrayals and disbands always remain secret in sealed orders until dusk.
- Pacts carry over until disbanded or betrayed. Every member of an alliance is allied to every other member (`allyV2`, `js/sim/alliances.js`).
- Final-day alliances (from 23 Nov, `finV2`): day 7 pacts no longer end at dawn. They hold into the battle, and the moment one alliance
  is all that is left standing (or all that is left in sudden death) its pacts break: a banner, "The last alliance breaks", announces it,
  and the allies fight on until one lord wins. Allies never share the war's last victory. The idea: betray before you are betrayed.
- Allies win together if only allies remain (days 1 to 6). From 20 Nov they share the top places, the one with the most castle health
  left first, each scoring their place (only 1st gets the winner's bonus); before then every surviving ally took 1st place.
- Lone wolf (from 20 Nov): while exactly one lord still standing is in no pact and at least one alliance stands, that lord's
  army and castle deal 10% more damage and have 10% more maximum health (current health scales with it) for each allied lord
  still standing
  (`LONE_WOLF_STEP`). It is checked every second of the battle, so it ends the moment a second lord stands alone (a pact
  broken by a betrayal or a fallen castle) or the lone wolf is in a pact, and the extra health goes with it.
- From 25 Nov (`breakV2`, `js/config/orders.js`) disbanding a carried alliance (the Disband button, with an "are you sure?" step) takes
  effect from the next battle: you still fight beside them in the battle you disbanded in, and the alliance is no longer carried into the
  next one (`wActivePairs` in `js/net/world.js`). A disbanded ally cannot be targeted; only a betrayal turns on an ally mid-fight. The
  lord who was disbanded on gets a pop-up when they next plan ("Alliance disbanded"). Before that date Break it ended the pact at the start
  of the battle.
- A pact can be disbanded cleanly or betrayed immediately from battle start (`t = 0`, no activation conditions or time-slot dropdowns). Target orders are overridden until all betrayed allies are defeated.
  - **Betray Base** (1 or both allies): At the start of the match, your Front units escort your hero to the allied keep without drawing third-party aggro. If an enemy intercepts an escort unit or hero, that escort unit peels off laterally as a decoy so the hero continues unimpeded. Outside the allied base, escort units hold ground while the hero walks in alone to plant the bomb (50% castle max HP pure damage). With two allies set to Betray Base, the hero plants silently at the first keep, travels to the second keep, and activates both bombs together (if the second keep falls or the traitor hero dies en route, the planted bomb triggers immediately with a dying-hand detonator showcase).
  - **Betray Hero** (1 ally only — locks out betraying a second ally): Uses the same stealth escort approach to slip behind the allied hero, deals **50% of their max HP as pure betrayal damage**, and overrides target priority to focus the betrayed hero first and then their castle.
  - **Custom betrayal taunt & cinematic:** While setting a betrayal you can enter a custom betrayal taunt tailored to that target (defaults to `"Omae wa mou shindeiru"`). On betrayal, the replay pauses, cuts to the Traitor with the screen dimmed except for a spotlight on them, shows their taunt speech bubble, plays the behind-the-back blade slash (with a red slash cutting across the victim hero) or detonator (or dying-hand remote) animation, displays the betrayal banner, cuts to each bombed base exploding (for base betrayals), then returns the camera and resumes the sim.
  - **Rewards & feud:** Each executed betrayal awards `+2` points plus `+1` per additional day allied together (counted for each betrayed ally) plus 25% of the victim's battle spoils; the two deal 20% more damage to each other for the rest of the war and can never share an alliance again.
- Bots in friends wars (from 20 Nov, `wBotDiplomacy` in `js/net/world.js`): each day a bot has a 30% chance to invite a
  lord with a small dowry; it accepts invitations that pay its price (anything if it is in the bottom half of the board);
  a bot in the bottom half plans to betray about 1 pact in 5. Practice bots follow their own script (`js/sim/bots.js`).
- The Allies screen shows every alliance, the lords standing alone, whether lone wolf is on, bad blood (who betrayed whom)
  and a day-by-day history of pacts made, ended and betrayed.

## Bots

- Bot lords plan themselves from their seat, the day and their build: warband (more reinforcements, few defences),
  fortress (traps, towers, a trapped wall line), champion (more items) or mixed. From 20 Nov each build also has its
  own army plan and fall-back (`js/sim/bots.js`).
- A bot's items follow the week: half a day's count (rounded down) plus its build's extra (champion +2, mixed 0, warband and
  fortress -1), drawn only from tier 1 items on days 1 and 2, tier 2 from day 3 and the late-game tier 3 (auras, Rune of
  Homecoming) from day 5 (`botItemPool`). Practice rivals use the same rule.

## How to play (the guide)

- One guide in five chapter tabs: Basics, Army, Hero, Battle and Allies (`js/ui/guide.js`). Read from Options it floats over
  the planning screen and rings the real button for anything already on screen. New lords read Basics as pages in the Muster
  Hall before choosing a hero. A chapter gets a tick once its last page has been seen (kept on the device).
- Pages about screens a new player can't see yet (invitations, betrayal, the mercenary camp, contracts, the replay and the
  morning report) show a screenshot with numbered gold boxes and a line for each number. The pictures are in `guide/` and are
  remade with `npm run build && npm run guide-shots`; rerun it when one of those screens changes.
- The guide teaches the ideas. Exact numbers (pay, points, training costs, invitation limits) are in each page's i note.

## Checking the game still works

- `npm test`: the rules and battle tests, including `test/invariants.test.mjs` (battles under today's rules: every
  battle ends, nobody leaves the sudden death ring, towers sit it out, fast and full runs agree).
- `npm run build && npm run walkthrough`: a robot player plays a practice day through every screen in a real browser.
- Both run on every pull request. Add a check whenever a rule or screen is added.

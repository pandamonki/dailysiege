---
name: balance-check
description: >-
  Use this skill to red-team Daily Siege balance like a min-maxing player:
  build the most overpowered legal hero, talent, item, unit, upgrade,
  mercenary, and defence combinations across all 5 heroes and Days 1–7 to
  uncover exploits, unfair mechanics, broken synergies, and over- or
  under-performing options. Use to validate changes to items, heroes, talents,
  units, upgrades, or defences, or to run a full-game balance audit.
---

# Daily Siege Balance Check (Min-Max & Exploit Review)

Your job is to think like a ruthless, min-maxing player trying to **break Daily Siege**. Construct the strongest, most degenerate legal builds possible for every hero across all 7 days of a war, pit them against every other hero's best builds, and expose any exploits, unfair mechanics, broken synergies, or over- and under-performing options.

## Two Modes

1. **Change Validation Mode** (when a specific hero, talent, item, unit, upgrade, mercenary, or defence was changed):
   - Start from the changed element and immediately ask two questions:
     - *How can a player abuse this?* Combine it with every hero class, skill tree, item slot (including the Captain slot), unit composition, wave setup, upgrade tier, and defence/trap layout across Days 1–7.
     - *Would a min-maxer ever actually buy/pick this?* If a stronger option always beats it at the same gold and castle tier, flag it as under-performing or dead.
2. **Full-Game Exploit Audit Mode** (broad balance check):
   - Systematically theorycraft the strongest legal builds for all 7 heroes (`warrior`, `mage`, `archer`, `shaman`, `rogue`, `paladin`, `necromancer`) across early (Days 1–2), mid (Days 3–5), and late game (Days 6–7, including Final Day rules), then cross-check them against each other.
   - For large audits, you may delegate per-hero or per-system analysis to parallel read-only subagents and synthesize their findings.

## Step 1: Load the Real Rules & Numbers

Never guess mechanics from memory. Read the actual current definitions:

- **Rules reference:** `docs/game-rules.md`
- **Config & economy:** `js/config/balance.js`, `js/config/classes.js`, `js/config/trees.js`, `js/config/items.js`, `js/config/units.js`, `js/config/mercs.js`, `js/config/spells.js`, `js/config/orders.js`
- **Simulation & edge cases:** `js/sim/battle.js`, `js/sim/heroTrees.js`, `js/sim/plans.js`, `js/sim/alliances.js`

Respect every legal constraint when theorycrafting builds:
- Realistic cumulative gold for each day (`START_GOLD`, `baseIncome(day)`, `CASTLE_INCOME`, modest spoils/bounties, catch-up gold).
- Castle tier gates (`Castle` → `Fortress` → `Citadel`), gear/upgrade tier gates (`UPGRADE_NEEDS`), unit/wave slot caps (`FIELD_MAX`, `RESERVE_MAX`, `SIEGE_MAX`), item slots (`ITEM_SLOTS` + Captain slot at 50% effect), wall/trap caps (`wallLimit`, `trapLimit`), cooldown cap (`CD_MUL_MIN`), and realistic hero levels per day (`MIN_GAIN_V2` / `XP_CAP_V2`).

## Step 2: Try to Break the Game (Exploit & OP Build Checklist)

Actively try to construct broken builds in each of these categories across **Days 1–7**:

1. **Stacking & Cap Abuse**
   - Stack cooldown reduction, attack speed, crit, lifesteal, armour/mitigation, flat vs percent damage, or auras across hero talents, all 6 items, gear, and the Captain item.
   - Check `js/sim/battle.js` and `js/sim/heroTrees.js` for missing caps, multiplicative stacking where additive was intended, or double-dipping modifiers.
2. **Unintended Proc & Synergy Loops**
   - Test every hero's 3 skill trees (90 talent nodes) with all 46 items and all unit/summon types.
   - Look for on-hit, on-cast, on-kill, reflect, DoT, or summon triggers that chain off each other, reset cooldowns, or scale quadratically with army size or enemy count.
3. **Unkillable Stall & Time-Limit Abuse**
   - Try to build a defence/sustain loadout (Clerics, healing/regen talents, aura items, Bastions/towers, walls, traps, high-tier Castle) that refuses to die and farms placement points by running out the clock—especially on Days 1–6 and on Day 7 Final Day.
4. **Zero-Counterplay Burst & Rush Spikes**
   - Try to build Day 1–2 early rushes (cheap swarm, raider/siege rush, glass-cannon hero) or late-game burst builds that delete enemy heroes or castles before counterplay can happen.
5. **7-Day Economy & Snowball Exploits**
   - Check how each build transitions from Day 1 → Day 4 → Day 7.
   - Look for timing spikes (e.g. rushing Fortress/Citadel, skipping army for hero items, bounty farming, mercenary timing, or cheap upgrades that punch way above their gold cost).
6. **Captain Slot, Units, Upgrades & Defences**
   - Check whether putting specific aura/defensive/proc items on a Captain (at 50% effect) creates outsized value.
   - Check whether any unit upgrade tier, siege engine, mercenary, wall tier, tower variant, or trap is wildly gold-efficient—or so weak/easily bypassed that an optimal player would never buy it.
7. **Dead or Strictly Dominated Mechanics**
   - Flag talents whose trigger conditions rarely fire in `battle.js`, items that are strictly worse per 100 gold than another item at the same tier, or classes/trees with no competitive Day 1–7 path.

## Step 3: Counterplay Test

For every OP build you design, ask:
- **Which of the other 4 heroes, with equal gold on the same day, can beat this build—and how?**
- If a build has a clean, affordable counter, it is a strong archetype rather than an exploit.
- If no equal-gold build reliably answers it, or if it forces every opponent into one narrow counter, flag it as an **exploit or unfair imbalance**.

## Step 4: Verify in the Simulator (Human-Optimized Builds by Default)

Do not rely purely on theory when the simulator can prove or disprove it in seconds — and **default to human-optimized builds**, not random bot builds:

- **Default: Human-Optimized Showdown via `tools/load-sim.mjs`:**
  - Always test using realistic, legal **human-optimized loadouts** for each hero across early (Day 1–2), mid (Day 4), and late game (Day 7):
    - Class- and tree-matched shop items (up to 6 slots within cumulative gold and castle tier), not random `botItemPool` picks.
    - Promoted **Captain** with a synergistic item (at 50% effect).
    - Synergistic field + wave army compositions with matching **unit-type upgrades** (`unitUp`), Armoury gear, and realistic defences (walls, traps, towers).
    - Intentional combat priorities, stance, and targeting (e.g. backline sniping for Shadow Rogue / Sniper Ranger, frontline protection for Mage / Marksman).
    - Relevant Weekly Rituals and mercenaries when testing late-game spikes.
  - Pit each hero's strongest legal build against every other hero's best builds across multiple seeds (both 1v1 army skirmishes and 8-lord wars) and report win rates, top-3 rates, K/D, damage/healing, and battle duration.
- **Secondary Baseline: Existing Bot Labs:**
  - Existing labs (`node tools/hero-lab.mjs duels|wars`, `node tools/item-lab.mjs`, `node tools/comp-lab.mjs`, `node tools/length-by-day.mjs`, `npm run balance`) are useful for quick smoke checks and economy/pacing baselines, but remember that `lordBotPlan` bots buy random items and do not use Captains, mercenaries, rituals, or tailored targeting — never judge high-synergy heroes (like Rogue or Mage) solely from random bot wars.

## Step 5: Report Clearly

Present findings concisely in plain language (keep it easy to scan or listen to aloud; avoid dumping raw logs or huge tables unless asked):

1. **Confirmed Exploits & Broken Combos** — exact legal build recipe (hero, tree/talents, items, units/upgrades, defences, target day), why it breaks the game, and whether sim verification confirmed it.
2. **Over-Performing** — specific heroes, talents, items, units, upgrades, or defences punching well above their gold or slot cost, and on which days.
3. **Under-Performing or Dead** — options that never make an optimal build or fail to trigger reliably.
4. **Day 1–7 Pacing & Economy Notes** — any day-specific spikes, stalls, or snowball loops.
5. **Recommended Fixes** — concrete, minimal rule or number tweaks to close each exploit without breaking normal builds.

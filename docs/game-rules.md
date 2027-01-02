# Daily Siege: the rules as they are now

The single up-to-date description of how the game works. **Read this before describing or changing a rule, and update
it in the same pull request as any change to the rules** (see CLAUDE.md). When this file and the code disagree, the code
is right and this file is the bug. Exact numbers live in the files named in brackets; this page gives the shape and the
key values.

Menus, registration, planning and deployment checked against the code on 19 Dec 2026.

## The war

- A war lasts seven battles. Each game day lords spend gold, place soldiers and seal their orders before the deadline.
  The server fights the battle and everyone in the group can watch it live.
- **Live battle.** At the scheduled lock the battlefield replaces every open war screen. Players already
  connected see a waiting screen while the server prepares the battle, then watch live. Join during a fight
  and choose **Watch live**, **Watch replay**, or **Skip to scoreboard** before you see the battlefield.
  Both the choice screen and the live player show how many other lords are viewing.
- Tap any hero, soldier, wall, totem, or castle during the live battle to inspect its live health, stats,
  skills, cooldowns, and items in the unit details panel underneath (future ultimate cast times stay hidden).
  Tap **Leave** at any point to exit the live player and return to the game (with a **Watch live** shortcut
  to rejoin while the battle is still airing).
- The camera starts on auto. Drag the battlefield to pan, pinch or scroll to zoom, or use the + and −
  buttons. The corner icon shows the whole map. Home returns to your hero. The camera button switches
  between following your hero and watching your keep. These controls also work while paused.
- Pause, jump ten seconds either way, drag the time bar or
  play at 1×, 2× or 4×. You can only watch up to the current moment on the shared battle clock. Catching up
  returns you to 1×. **Go live** takes you straight there. Betrayal slow motion runs on the shared clock.
  Orders and war edits stay locked on the server until the shared battle ends.
- Live viewers then see the report. If you paused or fell behind, keep watching at your own pace or choose
  **Results**. The full replay and highlights remain available. Practice games keep their usual controls.
- If the server misses two scheduled checks (ten minutes), the waiting screen clears for recovery.
  Old catch-up battles and host test skips go straight to the usual replay options.
- Up to 12 lords; new hosted wars default to 10 (`js/config/seats.js`). Empty seats can be filled with bot lords.
- The server fixes Day 1 once play starts. Moving the battle hour later cannot reopen a day already fought.
  A player appears sealed only after the order for that day has saved.
- **Auto-advance when everyone seals** is off by default. Hosts can choose it when creating a group or under
  **Host controls → War setup** during registration. The setting carries over to the next war in the group.
  With it on, the battle starts as soon as every human fighting that day has saved sealed orders. At least one
  human and one opponent are required. Bots count as opponents and never delay a battle. Hosts can also set an
  optional **minimum wait between auto-advance battles** (off by default, or 1–24 hours) during registration so
  battles cannot chain back-to-back faster than that cooldown; if everyone seals during the wait, the scheduled
  5-minute sweep starts the battle once the wait passes (or at the scheduled deadline, whichever comes first).
  Early battles use the same live screen. Planning resumes after the fight, so with no wait set you can still
  play seven days in one sitting.
- After an early auto-advance battle, the next day's fallback deadline updates to the next daily battle slot (at
  least three hours ahead so nobody is rushed). If anyone is still planning, the server fights at that deadline.
  Saving a reopened draft pauses auto-advance until the player seals again.
  The last sealed orders still count at the deadline. The next day starts with the army, reserves, hero skills,
  items, upgrades and unspent gold from that seal, even if you reset the reopened draft. If the seal was from
  an earlier day, you keep all intervening payouts and rewards. A draft you never seal cannot replace a seal.
- Your registered hero class and banner hold even if you miss the start of the war. If you miss a later day, the last sealed army
  and targets carry over, including any Rapier transfers and Santa items earned since the last seal. If you have never sealed, the deadline uses your latest draft.
  Wagers, bids, contracts, rituals, planned ultimates and orders to betray an alliance last one battle.
- Practice is a private sandbox against bots, with skill-tree heroes by default. Standings start at zero. Completed days set the next
  battle's ranks, targets, bounties and odds. Watch and Highlights use the original battle inputs, including after a reload.
  Fighting the same practice day again replaces that day's score. Only advancing to the next day pays the results.
- When the host expands the map or a player's castle position changes (such as in Ranked Climb), your hero and soldiers remap to nearby legal tiles in the same job (Attack or Defend) where possible, while walls, towers, and traps return to reserve so you can redeploy them in optimal positions instead of selling and rebuilding. Carried-forward sealed orders still remap defences automatically if you do not re-seal.
  Replays use the size and castle positions of the original battle. Closing a replay restores the current planning map.

### Joining and registration

- Open **Your wars** to see each war's stage, name, and your role. Hosts can name a war (for example, *Boys War*) during creation or in **War setup**. Each war runs one game at a time with its own invitation and single Hall of Fame. Choose **Open** beside another war to switch on this device.
  Other wars keep running on their own schedules. A new war has its own invitation.
- Enter an invitation code or link and preview the host, war, schedule and seats before choosing **Join group**.
  Joining gives access to the group. **Register for war** secures a seat. Enter a nickname and actual name (both visible
  to other players) and choose a hero. Army colour, banner and taunts are optional. Use **Design** beside **Banner** to edit your coat of arms.
  Mini shields preview each pattern and emblem. A gold highlight and tick mark your choices.
  Finish registration to count in the roster. Use **Muster Hall → War profile** to edit and save changes before registration closes.
- During play, open **Menu → Current war → War profile**. Your names, hero and army colour are fixed.
  You can still edit your banner on your first day, including the day you take a bot seat.
- Edit your battle taunts throughout the war. Each line allows 40 characters.
  Under **Defaults**, **Victory** plays when you win a battle or the war. **Elimination** plays when you slay a hero or raze a castle.
  Under **By target**, set one line for **All castles** and a separate line for each **Enemy hero**. Pick another rival to edit their line.
  A tick marks rivals with a custom line. Each line follows the player, so two heroes of the same class can have different taunts.
  A player who takes a bot seat does not inherit the line for that bot. During registration, **Taunts by target** lists rivals by name without revealing their hero classes.
  A blank target uses your Elimination line. Blank defaults use the game's stock lines.
  Hero kills and custom castle lines always trigger. A castle using the default skips its line if you spoke in the last four seconds.
  Tap a field to preview the line above your hero. Back lets you keep or discard unsaved edits.
- **Save taunts** leaves your orders open or sealed as they were. The battle uses the last lines saved before it locks,
  even with orders carried over from an earlier day. If the server is resolving a battle, wait for the next planning day.
  Replays, highlights and the crowning keep the lines recorded for that battle.
- In the **Muster Hall** or **Current war**, **Invite friends** shares a code or link. A host can replace the invitation,
  invalidating both old forms while keeping existing members. In the **Muster Hall**, players can choose **Take a break** to sit out a war while keeping all Hall of Fame stats; sitting-out players appear on the **Bench** below the lobby seats and can rejoin before registration closes. Any seated player or host can tap **Remind unready** to send a push notification reminding unready players to choose their hero and mark Ready or opt out (30-minute group cooldown). **Players & seats** shows humans, bots, unfinished
  registrations and, during play, who has sealed. **History** includes standings, reports from the last ten days, previous results
  and up to 50 scored wars in the Hall of fame (listing all players even at 0 points, plus lifetime and average-per-match stats). A non-host who leaves permanently loses access to the group on that account.
- At registration close, the server records the registered lords and bots (`lockRoster` in `functions/lib/resolve.js`,
  `wRoster` in `js/net/world.js`). Humans have priority over bot seats. Bot hero classes vary before repeating.
  Removal, expansion, recovery and taking a bot seat can change the roster during play.
- During a war, an eligible new lord can **Take a bot seat** with their own hero and a fresh army at the bot's location,
  zero points and the war's average hero level and cumulative gold (`claimBotSeat` in `functions/lib/bots.js`).
  Players can also register for the next war when space allows. To recover a castle on a new account, stay unseated
  and give the host the private recovery code. No spare seat is needed.

### Host controls

- **War setup** sets seats, war mode, battlefield map, alliance visibility, auto-advance, registration closing (manual or timed), battle time and time zone,
  and whether the next registration closes manually or after 24 hours. Check the local time preview. Save or discard
  edits before **Review start**. Review the saved roster and schedule again if they change. The registered host
  can start immediately with at least one other lord, including a bot. Confirming **Begin War** closes registration.
  During play, choose **Edit** beside **Schedule** to change battle timing or the next registration policy.
- **War modes & map selection (`js/config/modes.js`, `js/config/maps.js`):** Hosts pick a war mode and a compatible battlefield map during registration (and players can test any mode and map in Practice):
  - **Classic** (Free-for-All): standard rules on **Classic Ring**, **Timberwall** (dense forest walls between neighbouring castles), or **Three Trails** (organic woodland arena with three distinct paths between each neighbouring base).
  - **Ranked Climb**: castles move after each battle to match the updated standings rank (hero and soldiers remap automatically while walls, towers, and traps return to reserve for free redeployment). Exclusively in Ranked Climb, razing a higher-ranked lord's castle awards an **escalating Climb bonus** in the same battle (**+2** for the 1st higher-ranked castle razed, **+4** for the 2nd, **+6** for the 3rd, i.e. `+2 × k`). Its dedicated map pool includes **Linear Ladder** (vertical mountain pass with Rank 1 at the Summit), **Figure-8 (King of the Hill)** (a single joint Figure-8 map with the King at the apex of the Top Circle and the Bottom Circle connected through the pinched waist pass, each half contesting its own Hill), plus **Classic Ring**, **Timberwall**, and **Three Trails**.
  - **Teams of 2** / **Teams of 3**: fixed locked teams for the whole war with no betrayal; teams are grouped as alliances with shared crests, banners, team Hill progress, and team-grouped scoreboards, and stay intact on Day 7.
  - **Two Sides**: locked mode-and-map pair on the **Two Sides** battlefield. Opposing West and East alliances line up evenly behind rectangular deployment zones separated by horizontal forest belts forming three distinct lanes (Top, Mid through the Hill, and Bottom). Each lord picks a **Combat lane** at the top of Strategy; armies march and fight within their chosen lane without abandoning it to help neighbouring lanes until reaching the enemy keep line.
  - **Rich vs Poor**: asymmetric fixed-team war on Classic Ring, Timberwall, or Three Trails where ~1/3 Rich lords start with `2.0×` starting gold and `1.8×` daily base income against ~2/3 Poor lords with `0.65×` starting gold and `0.7×` daily base income.
- In **Players & seats** the host can add, fill or remove bots before play and expand a running war to 12 seats.
  Expansion preserves seat order and fills new seats with bots at the war's average hero level (`expandWar` in
  `functions/lib/bots.js`). Removing a player blocks that account from the group permanently.
- **Support** includes the balance report and, during play, castle recovery and battle status. Recovery transfers
  the castle, army, gold, orders and points to the new account and removes the old account's access. For pending
  results use **Resolve now**. Advancing for testing is restricted to test mode.
- **More** includes **Restart this group**, which discards the current score without a Hall result, keeps earlier history
  and the invitation, and reopens manual registration. **End early** records the top three when results exist and
  opens registration under the saved policy. **Delete group and all wars** requires typing the full group ID and
  permanently removes battles, replays, armies, orders and Hall history for everyone. The deleting device stops saving.
- Days with fewer than two lords are recorded as skipped (`skipDays`). Battles are saved by date, then as `date~wN`
  from war two onward, so testing skips cannot cause two wars to share a battle.

## Gold

- Starting gold of 450 on day 1; base pay of 380 gold after day 1, growing 100 a day (380, 480, 580, 680, 780, 880); castle tiers add 80 (Fortress) or 160 (Citadel) a day
  (`js/config/balance.js`). Kill spoils, Santa bounties, contracts, dowries and the bottom-of-the-board catch-up (80–220 gold) come on top.
- **Santa on the Hill (seasonal event):** Neutral boss guarding the central hill every battle (`SANTA_BOSS` in `js/config/balance.js`; HP `600 + 210 × day`, ATK `16 + 8 × day`). Santa starts each war without a Divine Rapier, but if any dropped Divine Rapier is left unclaimed at the end of a battle, Santa claims one for subsequent days — wielding it (`+100` ATK), appearing on the pre-battle Divine Rapier screen, and dropping it on death for any hero to seize. Any extra unclaimed dropped Divine Rapiers are placed on the ground at the centre of the map for the next battle. The lord who lands the killing blow earns `60 + 30 × day` gold plus a deterministic random non-Rapier hero item (Tier 1 on Days 1–2, Tier 2 on Days 3–5, Tier 3 on Days 6–7, or its gold value if all 6 slots are full). Paired with the reversible `FESTIVE_MAP` winter map/trees and `FESTIVE_HATS` hero hats visuals.
- **Same-day refunds and Reset plan:** Soldiers, items, and walls bought during the current planning phase refund for 100% of their purchase price (older soldiers, items, and walls sell for 50%). **Reset plan** on the map undoes today's draft purchases, sales, upgrades, skill choices, placements and orders. It keeps earlier progress, rewards, banner edits and live alliances. Seal again to replace any standing orders.
- In a friends war, Reset plan waits for unresolved battles. If the saved start is missing progress from the last battle,
  Reset leaves the plan and gold unchanged. The check accounts for Rapier transfers and claimed gift swaps.
  Check your build and seal it to carry it forward after the battle.
- Gift swaps use the same sale prices as the shop. Reset plan keeps a claimed gift and any sale of an older item needed
  for the gift. It never refunds a same-day purchase twice. If all six slots are full or you own every item on
  offer, you can take 200 gold instead.
- Battle gold in reports and the Treasurer prize includes spoils, contract bonuses and net bets. The next day's pay also
  accounts for base pay, castle income, catch-up gold, dowries and winning mercenary bids.
- Castle tiers: Castle, Fortress (320 gold), Citadel (520 gold). Higher tiers give more castle health and unlock
  stronger soldiers, gear and tower upgrades.

## Soldiers

- **Army → Recruit** buys permanent soldiers for the war. Field holds **6 slots** (`FIELD_MAX`) and Reserve holds **6 bench slots** (`RESERVE_MAX`) separately — reserve soldiers sit out and do **not** count toward the 6-slot field head count. Once field slots fill, recruits go to the first unlocked wave with room, or into Reserve. Multi-slot units like the Tier 3 flying **Dragon** (1200g, Heavy armour, splashing Magic flame breath, 2 unit slots) count for their slot weight across Field, Reserve, and Waves. Flying units ignore walls, trees, and ground traps, cannot be promoted to Captain, and take **+25% anti-air damage** from Bowmen, Dwarven Snipers, and Archer/Sniper Towers.
- **Reinforcement waves unlock free with Castle Tier:** Castle (T1) opens Wave 1, Fortress (T2) opens Wave 2, and Citadel (T3) opens Wave 3 — no separate gold purchase is required. **Army → Deploy** manages wave timing and soldier assignments.
  Even an empty unlocked wave sends its Footman. Locked waves never deploy.
- Human and bot armies receive exactly one free Footman per unlocked wave. Bots put purchased defences on other legal tiles
  if their preferred tiles are taken.
- **Unit-type upgrades (Tier 1 and Tier 2):** Instead of individual soldier levels, each of the 10 recruitable unit types has two army-wide tactical upgrades (bought in Army → Upgrades, gated by Castle Tier). Upgrades apply to every soldier of that type on the field and in reinforcement waves, including free wave Footmen (`UNIT_UPGRADES` in `js/config/units.js`).
  - Footman (120g): T1 Tower Shields (140g, -30% ranged damage taken); T2 Phalanx Pin (260g, +35% HP, 50% slow aura).
  - Bowman (150g): T1 Bodkin Arrows (160g, ignores 50% armour); T2 Double Shot (250g, every 2nd attack fires a bonus arrow for 75% damage).
  - Cleric (180g): T1 Twin Prayer (220g, also heals a 2nd wounded ally for 40%); T2 Sanctuary Chorus (280g, also heals 2 extra wounded allies for 40% each and grants 15% damage reduction for 2s). Clerics heal other Clerics for 50% and cannot heal siege engines.
  - Raider (240g): T1 Torch & Plunder (180g, +40% damage to castles, walls, and towers); T2 Pillager's Rush (280g, +25% attack speed and 20% lifesteal).
  - Battle Mage (220g): T1 Arcane Blast (220g, 1.6-tile splash radius, 75% splash); T2 Frostfire Bolts (320g, hits slow 25% and add +15% spell and magic damage taken for 2s).
  - Dwarven Sniper (280g): T1 High-Calibre Shot (240g, +0.6 range, +40% vs heroes); T2 Headhunter (300g, 25% 2x crit, +50% below 40% HP).
  - Knight (340g): T1 Plate Barding (260g, +50% HP); T2 Heavy Lance (320g, +50% ATK, 35% melee cleave within 1.1 tiles).
  - Battering Ram (380g): T1 Ironclad Roof (240g, -35% tower/ranged damage taken); T2 Siegebreaker Head (320g, +50% damage to castles and walls).
  - Catapult (360g): T1 Flaming Boulders (240g, 50% splash to defenders within 1.5 tiles); T2 Counterweight Arm (300g, +0.6 range, 25% faster firing).
  - Powder Cart (340g): T1 Reinforced Kegs (220g, +60% HP, +25% move speed); T2 Black Powder Payload (300g, +40% castle blast, no friendly fire). Blast radius is 1.5 tiles (covering the cart's tile and 1 tile around it).
  - Dragon (1200g, 2 slots, flying): T1 Drake Scales (340g, +20% HP, +5% armour); T2 Elder Dragonfire (420g, +20% ATK, 55% splash in a 1.6-tile radius). Splash damage does not trigger lifesteal.
- **Every soldier starts every battle at full health.** (Older text that says fallen soldiers come back at half health
  is out of date.)
- In **Deploy**, open one wave at a time. Swipe to scroll, hold and drag, or select a soldier and then a destination
  on the field, in reserve or in an unlocked wave. Selecting an occupied place previews both names. Confirm **Swap
  soldiers** to exchange them. Field positions stay with their places. Illegal moves change
  neither soldier. **More** opens upgrades and the sale or refund action.
- **Captain slot:** In **Deploy**, you can promote one non-engine, non-Dragon field soldier to **Captain**. The Captain receives
  **+30% max health and +30% attack damage** (`CAPTAIN_HP_MUL`, `CAPTAIN_ATK_MUL` in `js/config/balance.js`) and has
  **one item slot** that can hold any shop item except Divine Rapier (including aura items and Rune of Homecoming). All item stats, procs, actives, regen, buffs, auras, and teleport radius apply at **50% strength** on a Captain (and a weaker Captain aura never overwrites a full-strength hero aura); same-day purchases refund in full; older items
  sell for 50%. Defend tiles still defend automatically, and **Move to Attack** previews a free Attack tile. Sealed
  deployments are read-only until you choose **Draft new orders**.
- A Cleric has no attack: its stat shows how much it heals each pulse. Types: Footman, Bowman, Cleric, Raider, Knight, Battle Mage, Dwarven Sniper, and the siege engines Battering Ram,
  Powder Cart and Catapult (`js/config/units.js`). Mercenary groups can be hired via ascending proxy auctions from day 4 (rebalanced merc HP, min prices reduced to 25%).

## Heroes

- Each lord chooses one hero per war from seven classes (Warrior, Shaman, Rogue, Mage, Archer/Ranger, Paladin, Necromancer) with three skill trees each
  (`js/config/trees.js`, `docs/hero-skill-trees.md`). Every level gives one skill point.
- The class is chosen when registering and can be changed only while registration is open. Once the war begins it is
  fixed for the whole war; the next war's registration is the next chance to pick again.
- Heroes are secret while registration is open. Once it closes, every lord's hero is public: the war-begins screen lists them all and
  each hero stands beside its castle on the Day 1 map. A lord's hero is saved on their public profile (`cls`).
- A hero's sprite wears two tones of its lord's colour: the bright colour for trim, sashes and shields and a dark shade for the outfit
  (the Rogue's outfit is darker still).
- Since 23 Nov (`lvlV2`), heroes start at level 1 and gain 3 to 4 levels a battle up to level 25. Each level costs 130 experience
  (`MIN_GAIN_V2`, `XP_CAP_V2`, `XP_V2`). Each level after the first adds 7% of base health and 8% of base attack
  (`HP_STEP_V4`, `ATK_STEP_V4` in `js/config/trees.js`). Flat item bonuses stay fixed when the hero levels up.
- **Base skill:** every class has one, shown below its three trees (`BASE_NODE` in `js/config/trees.js`): Warrior Ground Slam (10s cooldown; a shockwave in a line toward the nearest enemy for 30/60/90 + attack ×0.6 and a 25% slow for 2s), Shaman Healing Wave (12s cooldown; a chain of light within 2 tiles that heals the most wounded ally for 45/70/95 + attack ×0.6, then bounces within 2 tiles to more), Rogue Flicker Strike (12s cooldown; steps behind a hero or backline target within 1.5 tiles and strikes for 20/35/50 + attack ×1/1.375/1.75, keeping stealth; `FLICKER_R`), Mage Teleport (12s cooldown; 1.5 tiles toward the castle — or to safe open space away from enemies if your castle has fallen or in sudden death — blasting nearby enemies for 35/65/95 + attack ×0.4 magic damage and granting a 15/22.5/30% max-health shield for 3s when overwhelmed; `TELEPORT_R`),
  Ranger Piercing Shot (10s cooldown; an arrow through a line of enemies for 40/70/100 + attack ×0.5 pierce damage), Paladin Holy Light (10s cooldown; heals the most wounded ally within 2.5 tiles below 75% health, or smites the nearest enemy), and Necromancer Soul Harvest (10s cooldown; necrotic bolt that raises a Skeleton Warrior if the target is at or below 40% health or dies within 3s). It has 3 ranks and a short recharge (10 to 12 seconds). **One point in it is
  needed before any tree node can be learned.** Its points count as spent points but not towards a tree's gates.
- **Ultimate:** needs hero level 12 and ten points in its own tree (the base skill does not count), so it is the 12th point at the
  earliest: day 4 for a hero that levels fast (13 on day 4 needs four levels every battle), day 5 for everyone. A hero can learn only
  one ultimate. The Mage's Arcane tree has Disrupt (a silence pulse) in place of the old Blink & Disrupt.
- **Smart ultimate casting.** Every learned ultimate fires automatically on cooldown (no arming or next-day rest required). It starts the battle 70% charged — with **30% of its effective cooldown remaining** (`ULT_START_CD`, delayable by a Mage's cooldown freeze) — waits for the skill's combat conditions, and then goes on its ability cooldown so it can be cast again later in a long battle. Tactical, save, and army-buff ultimates use 75–95s base cooldowns (unlocking around 25–31s), while heavy area ultimates and Spirit Wolves (28s duration) use 115–120s base cooldowns (unlocking around 38–40s).
  - **Spirit Wolves** summons three wolves when an eligible enemy hero or at least four eligible enemies are within
    3.5 tiles, or a hostile castle's centre is within 3.4 tiles. One eligible foe within 3.5 tiles is enough at
    65% health or below, or in sudden death. Passing armies the Shaman cannot engage do not count.
  - **Survival & duel ultimates:** Avatar of War waits until below 55% health in combat; Blade Fury fires in a hero duel below 75% health (or while taking hits) or against 4+ melee foes, spacing all 6 strikes within its 3s dodge window and switching to the nearest surviving enemy in reach if its primary target falls.
  - **Protection & tempo ultimates:** Fortress Wall requires at least 2 nearby allies in combat (or the Warrior taking damage below 65% health); Totem of the Titan requires at least 2 nearby allies in combat with at least one actively taking damage; Time Warp fires when 2+ healthy allies clash within 5 tiles (Empowered Synergies reduces non-ultimate ability cooldowns only); Rallying Charge fires with 1+ living non-siege soldiers closing within 5 tiles, granting both the Tactician Warrior and soldiers +60% speed, +50% attack, crowd-control immunity, and a 22% max-health shield (plus a first-strike stun for soldiers). Heroes **stand and fight** (suppressing retreat, kiting flee, and low-health Rune of Homecoming recall) while Avatar of War, Blade Fury, Fortress Wall, or Totem of the Titan are active.
  - **Area-of-effect ultimates:** Meteor Strike, Blizzard, Chrono-Storm, Deadly Cloud, and Rain of Feathered Death target the densest in-combat clump within reach (and include enemy castles in clump scoring when in range).
  - **Assassination & control ultimates:** Dragon-Slayer Shot searches up to 6.5 tiles and triggers at 45% health or below on your `#1 target` or bounty hero (40% on other heroes), capped at 40% of target max health; Shadow Dance searches up to 4.5 tiles on wounded backliners or multi-target clashes and cycles all 5 strikes onto surviving targets (repeat hits on the same hero deal 50% damage, capped at 65% max health per cast); Spirit Wolves summons early in a clash within 3.5 tiles; Barricade & Minefield fires as melee or heroes close within 3.5 tiles.
- **Graceful casting (28 Nov):** a few skills wait for the moment a player would pick. Area damage spells (Fireball, Chain Lightning,
  Arrow Volley, Caltrop Bomb, Frost Nova, Executioner's Whirlwind, Ground Slam, Piercing Shot) cast only on 2+ enemies or an enemy hero (`worth`),
  or at a castle with no enemies about. Healing Wave waits for an ally below 70% health. Teleport waits until the Mage is overwhelmed: 3+ enemies
  within 2 tiles, 20% of its health lost in 2 seconds, or below 40% health with an enemy close. There is no "Cast when" choice for skill-tree heroes (removed 26 Nov).
- A fallen hero respawns at its castle (up to twice a battle, scaling from 8.5s at level 1 up to a maximum of 20s), except in sudden death.
- A hero can carry up to 6 items. Armoury upgrades last the week. Weapons and armour apply to regular soldiers only — siege engines (Battering Rams, Catapults, Powder Carts), mercenaries, and towers are excluded from Armoury upgrades, aura items, hero army buffs, and Cleric heals. Only the charm applies to the hero.
- Since 22 Nov (`balV5`), all seven classes use Hero armour and default to Hero damage. Skills that specify a type keep it,
  including the Rogue's pure poison and the Paladin's pure Judgment from Above. The matchup applies separately from the hero's armour percentage (see below).
- Base attack is 28 for Warrior, 28 for Shaman, 30 for Rogue, 29 for Mage, 26 for Ranger, 26 for Paladin and 28 for Necromancer.
  All seven heroes start with **25% base spell resistance** (`mres: 0.25`). The Warrior starts with 700 health and 25% armour, the Rogue with 580 health and 14% armour, the Shaman with 600 health and 1.9 range, the Paladin with 640 health and 22% armour, and the Necromancer with 510 health and 8% armour. See `CHAMP_V3` and its
  `CHAMP_V5` overrides in `js/config/trees.js`. Skill values use `TREE_V5` where it overrides `TREE_V2`.
- **Poison spreads (27 Nov):** the Rogue's Poisoned Blades also spread a stack to the nearest other enemy within 1.5 tiles on every 2nd hit,
  so the Venom Rogue can wear down a crowd and not only one target.
- **Weak trees buffed (27 Nov):** Totemic (a Grounding Totem every 10s, was 14; stronger War Drum Pulse), Shadow (Smoke Bomb longer, Shadow Dance
  80% of Ambush, was 60%), Trapper (Spike Trap hits harder, Net Shot recharges in 14s, was 20), Berserker (Cleave and Bloodthirst stronger) and
  Tactician (Sapper Coordination stronger, Rallying Charge +30% damage, was 20%).
- **Skill tree identities:** Each of the 15 skill trees fits a distinct strategic archetype with clear strengths, weaknesses, and counters (`js/config/trees.js`, `js/sim/heroTrees.js`):
  - Warrior: **Vanguard** (Protector — Shield Bash also grants a 4s self-shield to keep shield synergies active), **Berserker** (Reckless carry — Blood Rage increases damage taken by 3% per stack, and Avatar of War no longer heals on cast), **Tactician** (Siege commander — Command Banner recharges in 13s and boosts allies' damage against all enemies inside it, and Inspiring Presence boosts nearby soldiers' damage and grants 18% damage reduction and +12% attack speed while 2+ own soldiers stand within 3 tiles).
  - Shaman: **Storm** (Swarm-breaker — Stormcharged replaces Thunderclap, dealing bonus damage to slowed enemies with no close-range peel), **Totemic** (Zone anchor — War Drum Pulse grants spell resist inside Grounding Totem instead of melee siege damage), **Ancestral** (Life-drain bruiser — Spirit Leech heals from basic attacks as well as abilities, Ancestral Grasp and Hex recharge faster, and Last Stand Offering triggers below 45% health).
  - Rogue: **Shadow** (Glass-cannon assassin — Ambush hits for 2x, Vanish uses its shorter cooldown, and Cheap Shot adds +20% damage taken for 3s), **Venom** (Anti-sustain saboteur), **Duelist** (Skirmisher — En Garde replaces Backstab, granting bonus damage and dodge against enemies attacking the Rogue).
  - Mage: **Pyromancy** (Glass-cannon artillery — Searing Flames amplifies spell damage on burning targets and refreshes Ignite on basic attacks; item procs do not trigger Ignite), **Frost** (Anti-dive warden — Frost Nova has 2.4-tile reach and an 11s cooldown, Shatter applies to rooted, frozen, or slowed targets for the duration of the frost effect, and Blizzard deals sustained AoE damage), **Arcane** (Anti-magic support — Arcane Mastery focuses on spell reach and team spell resist, Disrupt fires a damaging silence pulse at spell range, and Arcane Siphon freezes enemy hero cooldowns and speeds allied attacks every 3rd hit).
  - Ranger: **Marksman** (Backline carry — Pinning Shot amplifies damage from the Ranger, Dwarven Snipers, and all pierce sources after Arrow Volley), **Trapper** (Area-denial kiter — Spike Trap tosses a trap under a nearby enemy on an 8s cooldown, and Entangling Wire boosts damage to rooted or slowed enemies), **Sniper** (Giant-slayer).
- **Shaman totems in replays** — Grounding Totem keeps its carved face and glowing green eyes for up to 8.5 seconds. Fireflies drift over a soft green glow that brightens once a second. Sparks rise only from allies who regain health. Tap the totem to see its 2.5-tile protection radius. Battle stats credit its casts and healing to Grounding Totem. Totem of the Titan is taller and gold. Destroyed totems shatter, while expired totems fade.
- Resting at home (`HOME_HEAL` in `js/sim/battle.js`): a hero within 2.5 tiles of its own castle that has been stationary and neither attacking nor being attacked for 2 seconds slowly regenerates 6% of its health a second, until full or until movement or combat restarts the wait. Heroes cannot heal at base while in combat, in sudden death, or after their castle has fallen.

### Combat interactions

- Fire Towers deal four times their normal damage to rams, powder carts and catapults.
- Taunting Shout draws nearby enemies onto the Warrior for three seconds, or 1.5 seconds for heroes. Siege engines, Santa and
  enemies immune to crowd control ignore it. Spiked Bulwark reflects 15% of a melee hit after defences and before absorption
  if the Warrior has a shield when struck, including the hit that breaks it.
- Each Divine Rapier drops separately. A hero without one tries to reach the nearest loose Rapier within **3 tiles**.
  The hero must get closer than **0.8 tiles** to pick it up. If another hero takes it,
  the hero looks for another nearby sword or resumes orders. A hero can hold only one.
  Taunts, retreats and the approach to a betrayal take priority. Guards stay within their usual reach of home.
  A hero blocked for 2 seconds resumes fighting for up to 2 seconds before trying again.
  At battle end, Santa claims one unclaimed dropped Rapier if he does not already hold one (when seasonal Santa is active), and at most **one** abandoned Rapier is sealed in stone at the centre of the Hill for the next battle (any additional abandoned Rapiers are lost).
  On hill maps, the sealed Rapier stands as a **Sword in the Stone** at the centre of the Hill and cannot be picked up directly: it slowly rises from the stone as the 30-second King of the Hill capture timer progresses, and is granted immediately to the lord who claims the full **30 seconds** first (if that lord already carries a Divine Rapier, the Sword in the Stone shoots into the heavens in a beam of light and is lost; if nobody reaches 30 seconds, it remains sealed in stone for the next battle). On no-hill maps, a centre Rapier starts as a loose sword at the centre.
  If all six slots are full, a pickup immediately puts the cheapest equipped item in the **backpack**. Use the normal
  shop price before discounts, breaking ties by the first equipped slot. The stored item gives no bonuses and cannot
  trigger while packed. It stays yours without a sale or refund, even across days. The Rapier occupies its slot.
  Dropping or losing the Rapier restores the item. Selling any equipped item also opens a slot and restores it.
  You can sell the stored item in the shop. Gift swaps replace an equipped item without opening a slot.
- Anti-Magic Shell blocks **Spell damage** (hero abilities, ultimates, and spell item procs), leaving all ordinary basic attacks (including Hero and Magic auto-attacks from Battle Mages, Dragons, and Magic Towers) and Pure damage intact. Monkey King Bar's True Strike (and Sparkstone's every-3rd-attack True Strike) bypasses passive dodge, Evasion, and blinds,
  but does not bypass Duelist Rogue's Blade Fury ultimate dodge.

### Damage and lifesteal

The simulator keeps fractional values throughout a hit (`deal` and `heal` in `js/sim/battle.js`, `basic` and `onDealt` in `js/sim/heroTrees.js`).

1. **Calculate attack.** Use `base attack × (1 + 0.08 × (level − 1)) + flat item bonuses`. Whetstone adds 5,
   Gauntlets of Power adds 9, and Daedalus adds 26 (after the 15% item scale). Round each scaled attack bonus to the nearest integer before adding it.
   Each distinct item counts once, so all three add 40. Planning and replays show the combined item bonus in green
   alongside the hero’s or Captain’s base attack.
   Skills that use attack include these bonuses at their own rate. For example, Shield Bash adds half the hero's attack
   and Ambush doubles the sum of its base damage and attack.
2. **Calculate the hit.** Divine Rapier adds 100 to each weapon hit before crits and defences. It adds nothing to ability formulas,
   damage over time or reflections. Crystalys gives basic attacks a 25% chance of a 1.72× critical hit. Daedalus replaces that
   roll with a 25% chance of 2.08×. If the Ranger's Focused Aim scores a crit, its 1.75× takes priority over the item crit.
3. **Multiply the applicable bonuses and reductions.** Combat uses three distinct damage channels:
   - **Auto-attacks (weapon hits)** use the attack-type vs armour-type chart (`typeMultiplier`), physical armour + soldier Armoury damage reduction (reduced by armour penetration, capped at 75%), physical damage reduction, dodge/blind, and flat block. Magic auto-attacks (Battle Mage, Dragon, Magic Tower, Spirit) use this lane and are not reduced by spell resistance or Anti-Magic Shell.
   - **Spell damage** (hero abilities, ultimates, ability DoTs, and spell item procs) ignores physical armour and armour-type matchups, dealing 1:1 base damage to all mobile units and **35%** (`SPELL_VS_FORT`) to Fortified structures (castles and towers). Spell resistance — from hero base resistance (25%), mobile unit and summon base resistance (10%, `UNIT_BASE_MRES`), Spellward Hood (10%), Cloak of Warding (19.8%), Pipe of Insight aura (27%), and hero skill auras (Arcane Mastery, Sanctuary Aura, War Drum Pulse) — stacks **multiplicatively** (diminishing returns: `1 − ∏(1 − rᵢ)`, capped at 75%). Siege Blessing boosts armies and siege engines only, not hero spells.
   - **Pure damage** (traps, Poisoned Blades, Caltrop Bomb, Deadly Cloud, Spike Trap, Judgment from Above's hammer) deals 1:1 damage and bypasses physical armour, spell resistance, and Anti-Magic Shell.
   From 1:40, hits through `deal` gain another 25% damage (`SUDDEN`). Combined defensive reductions are capped at 75% (except Anti-Magic Shell immunity).
4. **Subtract flat block** from normal hits. Only the strongest block applies. Hits that land have a minimum of 1 damage before any
   skill damage cap, damage redirection or shield absorption. A fully absorbed hit costs the target no health.
5. **Calculate healing from health lost.** Lifesteal and other damage-based heals use the health the target actually lost.
   Overkill, absorbed damage and the last point protected by Avatar of War give no healing. Poisoned Blades reduces healing
   received, and healing stops at maximum health.

**Type matchups** come from `typeMultiplier` in `js/config/balance.js`. Hero damage deals 145% to light, medium and heavy armour
and 85% to Hero or fortified armour (including castles and walls). Hero armour takes 90% from blade, pierce, magic and precision,
80% from siege and 100% from pure damage. Soldiers and summons deal a further 10% less to heroes (`HERO_GUARD`).
Magic deals 60% damage against fortified armour.

**Vampiric Fang** gives 12.4% lifesteal on health lost by each target. Basic attacks, abilities, splash, damage over time and reflected damage can all trigger it. Castles count.
Walls use a separate calculation (`hitWall`) and give no lifesteal.

**Runed Blade** gives soldiers 10% lifesteal. Raiders with Pillager's Rush get another 20%, for 30% total.

The Shaman's **Spirit Leech** heals alongside Fang for 5%, 8.75%, 12.5% or 16.25% by rank and skips damage over time.
Last Stand Offering multiplies only the Spirit Leech portion of the heal. Spirit Wolves and Blood Pact also use actual health lost.

For example, a hero with Fang lands a hit worth 100 damage after defences. Against a target with 100 or more health,
the hero can recover 12.4 health. Against a target with only 20 health left, the same hit can restore just 2.48.

### Other item effects

- **Block** values after the 15% item bonus are 4.6 for Iron Buckler, 6.9 for Ring of Protection, 8.7 for Vanguard,
  10.4 for Mirror Shield, and 12.4 for Shiva's Guard (ranged heroes receive 70% of flat damage block). These apply to weapon hits only. Monkey King Bar (`mkb`) grants flat attack and **True Strike** (normal attacks cannot be dodged or missed). **Sparkstone** (`sparkstone`) gives every 3rd basic attack **True Strike** and zaps the target for 35 bonus spell damage. Combined item + skill dodge is capped at 40% (excluding Blade Fury) and combined damage reduction is capped at 75% (excluding Anti-Magic Shell immunity).
- **Orbs** work together when a hit leaves the target alive. Further hits refresh Orb of Poison's 3-second duration.
  Its base rate of 7.2 damage per second gives 0.72 per tick (at least 1 damage every 0.1s before shields) and it also cuts target healing by **36%** for 3s.
  **Necrotic Blade** (Tier 4, 1295g, `+9` attack and `+13.5%` passive attack speed) cuts target healing by **72%** for 3s on hit. Healing reductions do not stack (highest applies).
  Orb of Corruption makes the target take 18% more damage for 3s starting after the triggering hit.
  On a normal hit, Orb of Fire starts each splash at 45% of the main hit's damage. Foes within 1.5 tiles
  each take a separate hit with its own multipliers and defences. Every item description states whether its effects are stackable or non-stackable with similar items.
- **Aura items** affect the holder, their troops and nearby allies, excluding castles. Within 3 tiles, Banner of Might adds
  18% damage, Iron Standard cuts incoming damage by 16.2%, Aegis Cuirass adds 13.5% attack speed, and Mender's Charm restores 8.1 health per second. Pipe of Insight
  grants 27% spell resistance within 4 tiles (stacking multiplicatively with other spell resistance sources). Different auras combine. Copies of an aura never stack (`auraV2`).
- **Healing Salve** restores 220 health below half health. Mending Herbs restore 3 per second. Ring of Health adds 109
  maximum health and restores 4.5 per second. Boots of Speed add 0.48 tiles per second.
- **Anti-Magic Shell** activates on engagement with an enemy hero when ready. For 5.85s it sets the damage multiplier
  for Spell damage (hero abilities, ultimates, and spell procs) to zero, while leaving Pure damage and basic attacks (including Magic auto-attacks) intact. The 1 damage minimum still applies before shields.
  **Spellward Hood** (Tier 1, 300g) grants +10% passive spell resistance, and **Cloak of Warding** (Tier 3, 880g) grants +124 health and +19.8% spell resistance (stacking multiplicatively up to the 75% defence cap).
  Talisman of Will shortens stuns, roots, slows and silences by 36%.
- **Rune of Homecoming** can trigger more than 4 tiles from home when the castle comes under attack or the hero drops below
  30% health. After a 1s channel the hero and nearby allies within 3.6 tiles return to their own castles. Cooldown is 33s.
- Shop item tiers sit in four price brackets (`js/config/items.js`): Tier 1 (120–380g), Tier 2 (450–675g), Tier 3 (765–1150g), and Tier 4 (1260–1540g, plus Divine Rapier at 2600g).

## Defences

- **Towers and walls stay fixed** from the moment you place them, including on the day you buy them.
  To change their position, sell or refund the structure and build a new one.
- **Traps**, up to 4, are permanent. Buy them in Base → Defences. Each can fire once per battle against enemies.
  One soldier, siege engine or hero can share a tile with one ground trap. Place them in either order.
  Moving or selling one leaves the other in place. To move a ground trap for free during planning, select it,
  tap **Move** and choose a glowing tile. Walls and towers need their own tile.
  Tap the shared tile to select the unit, then tap **Trap** to manage the trap underneath it.
  Available traps are Spike Pit, Snare (hero-only trigger and 1.5-tile AoE root for 3s), Blade Trap, Bomb Trap and Sand Pit (siege engines only).
  - **Armoury Traps upgrade (3 tiers, replaces Castle Bastion/Walls):** Barbed Mechanisms (T1, 160g, Castle: +30% trap damage, +0.5s Snare root, +2s Sand Pit hold), Tempered Triggers (T2, 260g, Fortress: +60% trap damage, +1s Snare root, +4s Sand Pit hold), and Masterwork Traps (T3, 360g, Citadel: +90% trap damage, +1.5s Snare root, +6s Sand Pit hold). Applies to all placed ground traps (not Ranger hero skill traps).
- **Walls**, up to 5: tap Walls in Defences, then tap tile after tile on the map, paying 35 gold each. Orthogonally or
  diagonally adjacent walls auto-connect, seal their shared corners against movement, and draw as one continuous wall.
  Each wall occupies one tile. Diagonal palisades are rows of stakes. Timber and stone walls have wider spans.
  A lone stone wall shows just a decorative tower. As you build walls, stone spans connect to their
  neighbours and the towers sit at the ends. A breach leaves bare ends beside the rubble. These towers never
  fire or use a tower slot. Wooden walls have no towers and can be turned.
  Walls rebuild free each day. **Refund** returns all 35 gold during the
  planning phase when you build the wall. On later turns, **Sell** returns 17 gold (half the cost rounded down).
  Tap the wall on the map or use **Base → Defences → Walls → Sell a wall**, even at zero gold or the wall limit.
  If orders are sealed, choose **Draft** first and seal again after selling.
  Wall health depends on castle tier (Palisade 100, Timber 170, Stone 250).
- **Castle towers:** Castle towers deal **40 / 60 / 80** damage (base / Arrow Slits / Ballista) at **4.5 / 4.5 / 5.1** tile range (`BAL.castleAtk`, `BAL.castleRange`, `BAL.castleRangeBallista`).
- **Defensive fire.** Castles and placed towers only shoot enemies targeting their owner. Each fighter is checked
  separately. Its active march order counts, including a role or fallback target, as does directly targeting the
  owner's hero, troops, castle, towers or walls. A later pick or permission to retaliate alone never counts.
  Guards and fighters defending home use their actual combat target. A passing army can go by unharmed.
  Defences can fire inside their own base and onto open ground within range. They cannot shoot into another
  lord’s deployment tiles or castle tile. Both rules apply to each shot and each unit caught in Bomb Tower splash.
  Soldiers, heroes and siege engines can still attack into bases.
- **Towers**, up to 2 (Tower I and Tower II slots): Archer Tower Lv1 (160 gold, 540 HP, 30 ATK, 3.5 range) → Archer Tower Lv2 (100 gold, Fortress, 690 HP, 50 ATK, 3.5 range) →
  one Lv3 tower (140 gold, Citadel): Archer Tower Lv3 (960 HP, 76 ATK, 3.5 range), Fire (840 HP, 56 ATK, 3.5 range), Bomb (840 HP, 76 ATK, 3.3 range), Magic (780 HP, 84 ATK, 3.5 range) or Sniper (740 HP, 162 ATK, 4.5 range). Each slot shows the tower's stats beside
  the picked upgrade's. Upgrading a tower keeps it on its original tile. Placeable towers automatically prioritize their intended counter targets in range (Fire targets siege engines, Bomb targets the tightest clump, Magic/Sniper/Archer target the highest damage-type multiplier, with Sniper favouring heroes).
- The top of the Defences tab counts what you own against each limit: traps out of 4, towers out of 2, walls out of 5.
- From 19 Nov **walls block everyone**, including their owner's and allies' soldiers, who route round through the gaps.
  The planning rules always keep a way through to every castle.
- **Smart pathing (`js/sim/pathing.js`):** Units plan full-map routes around trees, castles, anchored towers, and walls using deterministic 8-directional weighted A* with line-of-sight smoothing. Friendly walls are always routed around (only falling back to a brief escape if completely boxed in). Against enemy walls, each unit weighs the time to walk around the blockade against the time to break through based on its own move speed and wall damage: standard soldiers and heroes detour around partial blockades with a reasonable gap and breach sealed or heavily damaged walls; Raiders chop through sooner; Battering Rams and Catapults smash straight through walls in their path; and Powder Carts route around open gaps within ~10 extra tiles or detonate directly on the wall to blow it open when sealed off or when a detour is longer.

## Orders

- Ties on points use seat order for daily ranks, bounties and Tavern odds. The same ordering determines catch-up positions.
- **Targets:** at least 1 and up to 3 a day, in order, before you can seal. The army goes after the first one still standing. An ally (a pact
  carried from the last battle) can only be picked when the pact is set to Betray. Setting it back to Keep takes them
  off the list.
  The target list shows the bounty on the top three of the board beside their Target button (♛ +gold for killing their hero or
  taking their castle), and their castles wear a crown on the map: gold for 1st, silver for 2nd, bronze for 3rd. There are no
  crowns or bounties until the board has points, so none on day 1: they appear after day 1's battle.
- **Army plan:** what the army does once the fight in front of it is over.
  - Conquest (default): their hero, then their army, then their castle, then the next lord.
  - Hero hunt follows the heroes on the target list. When one falls, the hunt moves on even if the castle survives.
  - Siege: castle to castle, stopping only for what blocks the way.
  - Army slayer: their soldiers first, then their hero, then their castle.
  - A tick box holds the central hill for the first 2 minutes.
- **Army falls back when:** never, castle under attack (3+ enemies within 3 tiles), a siege engine within 5 tiles of
  the castle, the hero falls, or the hero falls back. The army goes home, fights what is there, and returns to its plan
  4 seconds after the danger has passed.
- **Hero retreat:** a Steady hero can go home to heal below 30% health and a Wary hero below 45%. A Reckless hero never retreats to heal.
  Soldiers never retreat on their own. Mage and Archer heroes take a short step back when a melee fighter hits them.
- **Combat groups:** what the hero, melee, ranged and healers go for first within their reach (Hero, Melee, and Ranged can also prioritise **Enemy castle**, locking onto the target castle within 5 tiles or weapon range + 1.5).
- **Reach and order commitment:** melee fighters, heroes included, stop for an enemy within 2 tiles, ranged fighters within 3 (`ENGAGE_MELEE`, `ENGAGE_RANGED` in `js/sim/battle.js`). Anyone who is struck answers the attacker (up to 4 tiles) unless already swinging at an enemy in range (or swinging at a castle under a Siege plan or 1st-priority Enemy castle). Once a fighter is fighting its target army, it may pick any fighter of that army within 5 tiles (`ENGAGED_R`) by its combat group's priorities. Siege and Hero Hunt against soldiers only stop within 1.2 tiles (`SIEGE_REACH`).
- **Passing armies.** While the Attack force has orders left, it can start a fight on the road if either side currently targets the other.
  A later pick only counts once it becomes active. Role picks use the lord they resolve to now. After the list runs out, the
  Attack force can fight anyone it meets while marching on its fallback target.
  - This applies to weapons and aimed hero skills. Splash damage can still hit bystanders and provoke a response.
  - Marching Fronts steer to the right around visible enemy fighters within 2.6 tiles when they would otherwise pass.
  - A hit between opposing heroes, soldiers or summons lets both armies fight each other at normal reach for 8 seconds.
    Each new hit between those armies restarts the timer. Tower and castle hits do not start or extend it.
  - Being hit or called to defend a nearby ally still draws a response. Guards, home defence, hill contests and sudden death
    keep their usual rules. Siege engines threatening a friendly castle can still draw defenders.
- From 19 Nov an enemy siege engine within 3 tiles of a castle becomes the first target of that castle's defenders.
- Before 20 Nov: a "heading", up to 5 if-then battle commands, and per-soldier orders (escort, attack a lord). These
  only apply to replays of older battles.

- **Weekly rituals** (once per war week, lasting one battle; `BLESSINGS` in `js/config/orders.js`):
  - **Siegebreaker:** +50% damage to castles, walls and towers, and 20% less damage taken from castles and towers.
  - **Warhorn of Fury:** +15% movement speed and +10% attack speed for the whole army.
  - **Bastion's Oath:** +35% castle max health, and +25% damage for towers and Defend units.
  - **Arcane Surge:** +15% hero max health and 20% faster hero ability recharges (total hero cooldown reduction across Charm, Chrono Relic, and Arcane Surge is capped at 45%, `CD_MUL_MIN = 0.55`).
  - **Undying Resolve:** While below half health, the whole army deals +30% damage and takes 20% less damage.

## Zones

Deployment tiles split into two zones (`zoneOfTile` in `js/config/orders.js`).

- **Placement sets the job.** The deploy field splits into two zones (`zoneOfTile`): **Defend** (internal key `guard`, tiles within 1.5 of the
  castle) stays home and defends; **Attack** (internal key `front`, the rest of the field) marches on the #1 target. There are no flanks, so every
  lord's Attack zone has the same size and shape. The hero takes the job of the zone it stands in. The map tints Defend blue and Attack red, labels
  each zone, and the Strategy tab counts what each zone holds and warns about an empty Attack zone.
- **Up to three targets, in order.** Your Attack force advances when a target’s castle falls. Hero Hunt can advance earlier when
  the hero falls. After the list, the usual fallback is the lord just above you on the board. The targets carry over to the next day (`pickReset` keeps them), but each day they
  must be confirmed before sealing: the Strategy tab says they were kept from yesterday with a Keep these targets button, and any
  change to them counts as confirming. The map draws the route to the first target, then fainter lines on to the second and third.
  Each rival on the target list (and rival castle sheet) shows compact scouting hints from yesterday's public battle and map position (e.g., **Razed you** / **Hit you**, yesterday's build such as **Siege**, **Fortress**, **Hero carry**, **Swarm**, or **Hill**, and **Neighbour** for direct flank neighbours).
- **The Attack plan** sets where fighters march between engagements. Combat priorities still apply within reach.
  - **Assault** sends each fighter toward the current lord’s closest visible unit, hero or castle, measured in a straight
    line. To avoid turning back and forth, the fighter keeps a valid march destination until another is more than half a
    tile closer. Nearby combat and defence can still interrupt the march.
  - **Hero Hunt** works through the list in order. Once a hero is dead or missing when their turn comes, the Attack force and later
    waves move on, whoever got the kill. A respawn does not interrupt the next hunt. Stealth alone never completes a pick.
    Once the list runs out, hunters prefer the fallback lord’s visible hero, then the nearest visible enemy hero.
    Raiders and siege engines keep following the castle list. Forced betrayal targets still take precedence.
  - **Siege** heads straight for the target castle, slipping past armies.
  - **The Hill (`@hill`)** is a selectable target in your Target List (slot 1, 2, or 3). While targeting The Hill, your Attack force fights with Assault behaviour and engages all hostile armies on or approaching the hill (pure siege engines skip `@hill` and march straight for the first enemy castle on your list, while Raiders stay and fight). The instant any lord claims the hill (or Sudden Death starts), `@hill` completes and your army advances to its next target.
  These plans grant no damage bonus against other plans.
- **Surround slow (pinning):** when 2 hostile melee fighters engage the same target in melee range, the target is slowed by 30%; when 3 or more engage it, the slow increases to 50% (shown as a dashed orange ring and "Pinned!" callout; it never roots or stuns).
- **Army temper** (whole army, hero included — pure strategy, no damage % modifiers): Reckless (all-out push, neither the army nor the hero retreats),
  Steady (falls back when 3 enemies reach the castle) or Wary (cautious engagement, falls back when 2 enemies reach the
  castle, cautious hero).
- **Waves have no zone choice:** every wave joins the Attack force and follows the army's targets, Attack plan and combat priorities once it
  has cleared the castle area.
- **On the march** ranged soldiers stay behind their zone's melee line until they are near the fight. Only the Attack force marches in formation.
- **Clerics** follow the nearest available hero or non-Cleric soldier in their own Attack or Defend group. They can move up to help a wounded
  member of that group within 5 tiles. They can heal other allies already in range without chasing them to another base.
- **Routes follow the target:** a lord beside you (the nearest castle on your left or on your right, looking at the hill;
  `sideNeighbours`) is attacked straight along the flank, castle to castle. Any other lord is attacked through the centre: out along
  your own road to your gate (where the road leaves your base, just inside the small tree clumps between bases), on to the target
  castle's gate, then in along that castle's road (cutting straight across from gate to castle ran into the tree clumps)
  (`gateRoute`; `GATE_*`, `RING_GAP` in `js/config/orders.js`). The same goes for any fighter the army is walking to: one from a lord
  beside you is walked to straight.
- **Tree cover and paving.** Five trunks form a shallow curve between neighbouring roads, one tile closer to the
  castles than before. Trunks block movement and deployment. Tiled paths, posts and banners are scenery only.
  The map draws objects by their footing, including the near and far sections of long wall spans.
- **Alliance flags.** During planning, only alliances visible in Diplomacy get matching castle flags and one
  roadside banner per castle. Roofs, personal shields and army colours stay individual. Solo lords use their own
  flags. In battle the markings follow the starting alliances and disappear from a castle when it falls or its lord
  loses the last pact. Rewinding to before the split restores the markings.
- **Route lines:** while planning orders the map draws the Attack force's projected attack route in red (matching the Attack zone) to the #1 target: straight along the flank to a lord beside
  you, otherwise through the gates (or to the hill when holding it, ending in a ring). Later targets are drawn the same way, fainter. An empty Attack zone (no soldiers, hero or waves) draws nothing; the Defend zone never does.
- **Getting unstuck:** a soldier that has tried to walk for 2 seconds without getting anywhere takes a step to one side (the other side
  the next time) and, next to one of its own side's walls, may step through its own side's walls for a moment.
- **Default placement:** a new player's soldiers all start in the Attack zone with the hero (`zoneSpots`); newly bought soldiers join it too.
  Each player shapes their own army from there.
- **Bot shapes:** each bot keeps one shape for the war, picked by its seed (`BOT_SHAPES` in `js/sim/bots.js`): spearhead (all Attack),
  anchored (one soldier in Defend) or turtle (two soldiers in Defend). The shape sets where its
  soldiers stand; its build still sets the Attack plan. Bot heroes always lead the Attack. Practice rivals stand
  their two soldiers by the same shapes.
- **Hill capture & bonuses:** Each lord builds cumulative uncontested capture progress on the central hill (pausing when enemies contest it, resuming when reclaimed; orphaned armies whose castles fell can still capture before Sudden Death). Allies never interrupt each other: whoever from the alliance is actively capturing keeps going when allies arrive, and if they leave or die control passes to the strongest remaining ally on the hill. Until the hill is captured, all heroes battling on the hill earn passive per-second XP (even while contested), kills inside the hill radius pay **+50% XP** and **+25% gold** (`CTR_BONUS`, restricted to kills inside the hill radius), and uncontested holders earn **+1 gold/sec** (the **Golden Hill** twist multiplies all of these hill gold and XP bonuses by **2.5×**). The first lord to reach **30 seconds** of uncontested hold claims the Hill immediately for **+3 points** (**+5** on Day 7), locking it, ending all Hill gold and XP bonuses immediately, and completing The Hill target so armies advance to their next target; if nobody reaches 30 seconds before Sudden Death or battle end, the lord with the highest progress (**at least 10 seconds**) claims it.
- **Sudden death time-out:** the winner is the side with the best health left plus damage dealt all battle (each as a share of
  the sides still standing), not health alone.
- Bots: each build has an Attack plan (the shape, above, sets where soldiers stand); their temper follows their old stance.

## Hero and item tuning

- **Talents:** the 25% agency-pass talent boost is baked directly into the skill-tree values in `js/config/trees.js`, so config values, the admin editor, hero tooltips, and the sim all use the same numbers directly.
- The [damage and lifesteal](#damage-and-lifesteal) and [item](#other-item-effects) figures above already include the 15% bonus
  to item health, attack, block, speed, lifesteal and thorns (`ITEM_X`). Divine Rapier's 100 bonus damage stays fixed.
- **Mercenaries arrive 10 seconds in:** hired mercenaries march out of their lord's castle 10 seconds into the battle (`MERC_ARRIVE`),
  not at the start. In replays every mercenary carries a floating gold coin with crossed blades (the old MERC label is gone), and every mercenary
  type has its own creature sprite, drawn in `js/render/mercSprites.js`: Swamp Troll, Skull Warlord orc, one-eyed Ogre, Centaur (a
  human archer on a horse), purple Dark Elf, hooded Necromancer and Skeleton Guard. Only a small accent shows the lord's colour.
- **Slower Rogue and Archer:** the Rogue moves 2 tiles a second (was 2.4) and the Archer 1.9 (was 2); the Warrior moves 1.7, the Shaman and Mage 1.6; Shadowstep makes it at most 10% faster
  while hidden (4, 6, 8, 10% by rank, as it fights; was up to about 39%); Flicker Strike reaches 1.5 tiles.
- **The Rogue fights like every hero:** it no longer has its own 7-tile hunt for Mages and Archers (or the backline hunt while hidden);
  like every hero it picks targets by its lord's Combat settings: the hero's target order (heroes, melee, ranged, lowest health and
  so on) and the fixed reach (2 tiles for melee). The Rogue has no extra damage bonus against weakened enemies (`FINISH_BONUS` is 1).

## The battle

- **Opening timing.** Every fighter waits up to 0.8 seconds before its first swing, and each hero skill starts on a 2 to 5 second
  cooldown (the ultimate 10 to 18). These are spread by each fighter's place in its own lord's line-up (`fixedFrac` of its slot),
  so the same orders against the same rivals give nearly the same battle, and no seat gets better timing than another.
  Real percentage chances (dodges, crits, misses, skill procs) stay random.
- Castles ring the map. While unclaimed, the centre hill grants passive XP to all heroes battling on it, bonus kill gold (+25%) and XP (+50%) for kills inside the hill radius, and passive hold gold (+1/sec) to uncontested holders. All hill bonuses end the moment the hill is captured. Trees and walls block movement.
- Open a wave under **Army → Deploy** and use **Send when** to choose an event, an earlier timer or **Fallback only**.
  Closing the picker without choosing keeps the current setting. **Reset timing** restores that wave's default without
  changing Rush. Wave 1 defaults to enemies reaching the castle or 1:30, wave 2 to your hero dying or 3:00 and
  wave 3 to 4:30 (`WAVE_FORCE_AT`). Other events include castle health below half, losing all soldiers, an enemy
  hero dying or an ultimate being cast.
- Waves qualify independently. Any wave can leave first. Departures from one castle stay at least 20 seconds apart
  (`WAVE_GAP_V5`), even when that delays a fallback or emergency.
- **Rush** starts on for each unlocked wave. Below 75%, 50% and 25% castle health, the castle can rush the earliest
  eligible wave to bring departures to one, two or three respectively. Every earlier departure counts, whatever
  triggered it. Turning Rush off leaves normal timing in place. Waves defend within 8 tiles until the area has been
  clear for 4 seconds or the castle falls, then join the Attack.
  **When enemies reach my castle** triggers on the first hit or when an enemy soldier, hero, summon or siege engine
  comes within 3 tiles of the castle and is closer to it than to its own castle. Towers never count.
- In the replay each castle shows one bar per unlocked wave: bright yellow when ready, dim amber while waiting out the gap since
  the last wave, dark grey once gone. A small stopwatch beside them drains over the wait; it turns red when an emergency
  wave is due and will rush out as soon as the wait ends.
- Every castle keeps its free guard. A Captain receives +30% max health and attack damage and carries its equipped item into battle.
- The top soldier count includes field, reserve and purchased wave soldiers. Capacity is six plus three per unlocked wave.
- A lord is knocked out when their castle falls; their army fights on without a base.
- **Sudden death** at 5 minutes (`SD_AT = 300`), capped at 2 minutes (`SD_LEN = 120`), if more than one side is left:
  - Castles, castle guards, towers, siege engines, totems, and any surviving heroes or units whose castle has already been destroyed are disqualified from sudden death.
  - Everyone else is drawn into a ring half the old size and can't leave it. Each army enters on its own castle's side, and the lords still standing are spread evenly round the ring.
  - Every living or mid-respawn hero enters with revive-based minimum health (ignoring any remaining respawn timer): 100% HP with 2 revives left (never died), at least 80% HP with 1 revive left (died once), or at least 60% HP with 0 revives left (died twice). Permanently dead heroes stay out. Surviving soldiers are topped up to at least 50% HP. Fallen heroes do not respawn during sudden death.
  - The last side standing wins, and eliminated lords place in reverse order of when their last fighter falls in the arena (ties on the same tick break by castle health, siege damage and hero kills); when the 2-minute cap runs out, surviving sides rank above eliminated ones by health left plus damage dealt.

## Points

- **Placement (Top 3 only, `placePts` in `js/sim/battle.js`):** Days 1–6 award **3 / 2 / 1** points for 1st, 2nd, and 3rd place (4th place and below score **0**; last place always scores **0** even in 2–3 lord wars). On the **Day 7 Finale**, Top 3 placement increases to **5 / 3 / 2**.
- **King of the Hill (`HILL_PTS`):** **+3 points** on Days 1–6 (**+5** on Day 7 Finale) to the first lord (or team in fixed-team modes) to accumulate **30 seconds** of uncontested hill control to lock it, or by default to whoever holds the highest capture percentage (> 0%) when the battle ends. The centre flagpole displays the active claimer's player banner (colours and crest) while claiming, or the highest-percentage leader's banner when unclaimed. In fixed-team modes (`Two Sides`, `Teams of 2`, `Teams of 3`, `Rich vs Poor`), progress is tracked per team and the central flagpole flies the leading team's alliance banner. **Allies on the Hill:** Allies never contest each other — in free-for-all alliances, the first ally to begin capturing keeps ownership while on the Hill and all allies on the Hill earn Hill gold and XP.
- **Castles Razed (`CASTLE_SCORE_PTS`):** **+1 point** per enemy castle destroyed, capped at **2 points** per battle.
- **Kingslayer Bounty (`KINGSLAYER_PTS`):** On **every day** (once a 1st-place leader exists), destroying the current 1st-place leaderboard leader's castle awards **+2 bonus points** (separate from the 2-castle cap).
- **Betrayal:** **+1 base point** plus **+1 point per consecutive prior day** the alliance held per betrayed ally **knocked out** (castle falls for Betray Base; hero slain or castle falls for Betray Hero), capped at **4 points total per battle** (`TREACHERY_PTS`, `BETRAY_DAY_BONUS`, `TREACHERY_CAP`, computed server-side via `wPactAge`), plus 25% of each victim's battle spoils.
- **Contracts (`CONTRACT_PAY` in `js/config/contracts.js`):** **+1 pt** Easy (+60g), **+1 pt** Hard (+120g), **+2 pts** Rival (+160g), with **+1 bonus point** on a Day of Glory (2 / 2 / 3 pts). Easy and Hard offers are shared across all lords each day; Rival contracts target a non-ally. Choose one under **Orders → Contracts** or follow the Daily Noticeboard shortcut.
- **Winning allies & tie-breakers:** Winning allies (Days 1–6) share the top places ranked by combat contribution (castles razed, total enemy damage dealt, then remaining castle health). Leaderboard and Hall of Fame ties break deterministically by day wins, castles razed, hero kills, total damage dealt, then a seeded draw.
- Hero kills and unit kills do not award leaderboard points; instead they pay bonus gold (`15 + 2 × hero level` per hero slain, 5% of unit cost per bought soldier/tower/mercenary slain, `35 + 2 × victim level` per castle razed, plus top-3 leaderboard bounties: full bounty for razing their keep and 1/3rd for slaying their hero) to strengthen your army for later battles.
- **Increasing Team Bounty (`TEAM_BOUNTY` in `js/config/balance.js`):** In fixed-team modes (`Two Sides`, `Teams of 2`, `Teams of 3`, `Rich vs Poor`), each consecutive day a team wins raises a shared streak bounty on all members of that team: **+60 / +100 / +140 / +180 / +220g** for razing their castles and **+25 / +40 / +55 / +70 / +85g** for slaying their heroes (plus bonus XP), resetting whenever another team wins or ties the day.

## Screens

### Menus and daily planning

- **Tap to continue** on the title screen and **Menu** on the map share navigation. The first action follows your
  progress from signing in and joining to registration, the Muster Hall, continuing the day or viewing your current war (showing its custom name if set).
  **Your wars**, **Settings**, **Patch notes** and **Help & feedback** are separate choices. Back returns to the parent page.
- **Patch notes** lists releases and announcements by publication date, newest first. A pin highlights an announcement
  without changing its position. On the same day, releases appear in descending version order above that day's announcements.
- **Settings** includes account access, music volume, effects and **Mute all** (shared with the title and map sound
  buttons). Device alerts cover lobby ready checks, unsealed orders an hour before lock, battle results, diplomacy and
  announcements, with per-war mute and per-category toggles (`users/{uid}.notifyPrefs`). When multiple wars trigger
  battle results or unsealed-order reminders in the same sweep, they are grouped into a single summary notification. On
  iPhone, open the game from the Home Screen. Installation and permission guidance depend on the device. Signing out
  attempts to disconnect alerts. If removal fails, the game warns that alerts could continue and asks before signing
  out anyway. Use **Retry removal** if removal is pending.
- **Help & feedback** includes How to play, Tutorial wizard, **Practice against bots**, feedback boards (Ideas, Feedback
  and Fixes) and **Diagnostics and repair**. Practice has its own saved progress, new-player preview, testing tools and
  restart from Day 1. Copied diagnostics contain private orders, army details, battle inputs, the war clock
  and recent errors (`js/net/diag.js`). Share privately. Signed-in users can confirm **Clean up broken wars** to
  remove stale list entries and hosted groups with no host membership and no battles.
- The map dock groups **Base** (Castle, Defences, Armoury), **Army** (Recruit, Upgrades, Deploy), **Hero** (Abilities,
  Items, Stats), **Orders** (Strategy, Combat, Contracts, Rituals) and **Allies** (Diplomacy, War Alliances).
  Shop, Tavern, Rank and Log have shortcuts. Tap your hero for Abilities, Items, Stats or Move, your castle for
  Upgrade, Base or Army, or a wall to sell it.
- **Today** points to map placement, Deploy for reserves, Hero for skill points and the contract and target editors.
  **Rehearse** on the map tests a draft against previously known rivals before sealing. Rival inventories reflect
  Rapier transfers and Santa gifts from the published battle. An ally’s shared plan can supply newer equipment.
- **Seal Orders** opens a review of targets, formation and weekly ritual. A missing hero,
  invalid formation or unconfirmed or protected targets block sealing. Reserve soldiers, unplaced defences,
  unused points and an unchosen contract are reminders. Open the relevant editor and use Back to return to review,
  or return to the map to place pieces. With auto-advance on, the review warns that your seal can start
  the battle immediately. **Press the seal** and wait for confirmation. Choose **Draft new orders** to make changes
  while the day is still open. Seal again to replace the saved orders.

### Site administration

- **Menu → Admin** appears only for site administrators. Hosting a group is a separate role. Under **Wars**, search by
  host, code or group ID and filter by stage or activity. **Inspect** shows Overview, Players and Battles, including
  previous wars. Player support contacts require explicit reveal. Review the displayed host, group ID and war before
  confirming an early end or permanent group deletion in **Admin actions**.
- **Announcements** separates Draft, Scheduled, Live and Hidden notices. Use **Content → Delivery → Review** to
  check wording, audience, timing and channels across all groups. Choose a popup, patch notes or a push to registered
  devices. Publish now or schedule in the displayed time zone. Popup and push delivery can expire. The server checks
  schedules every five minutes.
- Cancelling a schedule or saving it as a draft unschedules the notice and cancels its queued push. Live notices
  can be edited in place (keeping their original publication time and prior push status, with an option to show
  the popup again to previous readers), or hidden and restored as drafts. Eligible live notices with no sent or
  queued push can use **Review push** once (or opt into a one-time push while editing). Pushes cannot be recalled.
  Delivery status reports acceptance, partial success or failure.

### Tavern and battle screens

- **Tavern (Betting, Bounties & Mercenaries):** Accessible via the Tavern icon below Shop from Day 1 (`js/config/bets.js`, `js/ui/sheets/camp.js`).
  - **Betting:** Wager in 25g steps (capped at 200g per market) on **Day Winner** (pays on **1st place only**, not 2nd/3rd-place allies in a shared team win) and/or **First Knocked Out** (cannot bet on yourself to be knocked out first). Betting is closed on Day 7. Odds are 2.5× on Day 1; from Day 2 onward, the top 3 favourites pay `1.4×`, `1.5×`, and `1.6×`, 4th pays `2.0×`, and underdogs scale up to `4.0×` on Day Winner (capped at `2.5×` on First Knocked Out). Active player castle bounties reduce the target's **First Knocked Out** odds by `0.1×` per 50g (floored at `1.1×`). All wagers are revealed publicly on the pre-battle replay screen, and winning payouts settle at the end of the battle.
  - **Bounties (Anonymous Castle Bounty Board):** Commit gold upfront in 50g steps (50g–500g per posting; closed on Day 7; cannot target yourself) to place an **anonymous, non-refundable** bounty on a rival's castle. Bounties posted during today's planning phase are announced publicly at the start of the **next planning phase** (on the Bounty Board, Daily Noticeboard, Target List, and Tavern Betting), and any newly added or raised bounties are pinned onto those lords as **Wanted Posters** during the pre-battle presentation (after mercenary bids and before Divine Rapiers; unchanged carried-over bounties do not re-trigger the animation). Whoever razes a bountied castle in battle collects the entire pot in battle gold (broken out as `wanted bounty` in end-of-match gold breakdowns and listed under Wanted bounties claimed); if the castle survives, the bounty **carries over and accumulates** with any new postings until claimed.
  - **Mercenaries:** Before Day 4 the tavern has no mercenaries in town yet; from Day 4 onward, mercenaries stay at the tavern for **ascending proxy auctions** (min bids at 25%, rebalanced merc HP). Players reserve their max bid upfront; the pre-battle auction raises in passes (25g steps) until bidders drop out, and the winner pays `min(maxBid, secondHighest + 25)` (or the minimum if uncontested), with the unused balance returned. On equal max bids, the mercenaries side with the lowest-ranked underdog.

- **Watch and Highlights** rebuild the battle on your device from the original orders and battlefield.
  Each new friends-war battle saves a short reference to the exact battle engine the server used.
  Battles across all wars share one copy of each engine. Your device loads it when needed and can reuse
  its cached copy, including when you watch the previous war. The first four battles of the war that
  began on 17 December 2026 also have verified snapshots, including Day 1’s corrected sudden-death places.
- The game can prepare a replay while you read the report. If it is still loading when you tap Watch
  or Highlights, you'll see “Preparing the battle…”. Before playback, the game checks the outcome against
  the server's saved result. If it can't load the engine or verify the outcome, it shows a message and
  skips playback. Watching a replay never changes the score.

- Share the day (battle report, under Watch and Highlights; `js/ui/share.js`): builds a 1080 × 1350 picture and a few lines of text
  from the saved battle: the day's winner (or the allies who won together) with their hero, the biggest upset (a lord who came into the
  day at least 3 places lower and finished in the top three), each betrayal whose bomb went off and whom it hit, the most hero kills and most unit kills, and the
  war's standings with each lord's move since the day before (the sharer's row is highlighted). It opens the phone's share sheet; where
  that isn't available it saves the picture and copies the text.

- Pre-battle screen ("The houses gather"): a line says whether you have allies. A departing lord’s name and hero move from yesterday’s allies to tonight’s allies or a solo slot. Reduced motion shows the same change without animation. Private pacts that ended before battle stay hidden. Then each alliance is a coloured side with a header
  ("Alliance of the Wolf", "Alliance of the Eagle", etc. matching its animal crest, lord count, new today / held from yesterday / grew today), separated by VS, then the lone lords
  ("Lone wolf" when exactly one stands alone). Lords sit two to a row in same-size tiles: banner, name, class and level, and the hero;
  a lord who wins a mercenary band at the auction sees its lead sprite march over from the auction panel
  and stay as a small icon on the corner of their hero. Team colours come from `allianceGroups` in `js/replay/flow.js`.
- In the replay, allied castles sit together in the side strip, outlined in the team colour (no lines across the map).
- In rehearsals and replays, the map health bars and the selected unit panel use the current and maximum health at
  the displayed moment. The selected hero's six active slots and inactive backpack follow Rapier pickups, drops and rewinds.
  Castles start at full health. Lone Wolf scales both values together when its bonus changes.
- Team crests (`js/render/crests.js`): each alliance has a shield cut into one slice per lord in that lord's colour, with a white animal head
  (wolf, eagle, lion, bear, stag or boar, picked from the members so it is the same on every phone and different between alliances), an
  aged-gold rim and a hanging ring. It sits above each allied castle (above the health and wave bars) and a smaller one above each allied
  hero's name tag, and heads each alliance on the muster screen. When a lord's last pact ends (a betrayal, or the last alliance splitting)
  their crest cracks along the lines between lords and the pieces fall away over 1.7 seconds.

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
- The Tavern button pulses for new mercenaries until opened. Check the band and bid amount before placing a bid.
- Level 3 towers fire big, bright shots in the replay: a flash on the tower and a projectile and burst for each type.

## The end of a war

- Day 7 stays on the live battle until the final frame, even if the server has already opened the next lobby.
  Live viewers then see the **Crowning** ceremony and war results. Anyone who missed the stream gets the
  spoiler-free **Final battle** screen with the full replay, highlights and a shortcut to the ceremony.
  Practice mode plays the same ceremony and war results after Day 7.
- The crowning plays over the war results the first time they open, and again from the Crowning button: the other lords bow in a line
  under a podium, trumpets, a bronze crown on 3rd, silver on 2nd, then a drum roll and the gold crown on 1st with confetti and the
  winner's victory taunt. Each cheers when crowned; then the winner dances while 2nd and 3rd shake their heads.
- War results: podium, final standings and war prizes. Tap a lord for tabs: Stats (net worth, which is the gold in their final army, hero
  items, castle and defences; hero, unit and castle damage over the war; days won, kills, battle gold, each day's points), Skills, Items,
  Army and Upgrades as they fought the last battle.
- In a replay or rehearsal, select a hero to check their learned ultimate. **Unarmed** means it was off for
  that battle. **Charging** counts down, including pauses from cooldown freezes. **Waiting for combat** means
  the opening cooldown has finished. **Used** shows the actual cast time. Rewinding restores the earlier status.
- Daily **Highlights** always includes your own cast, even without kills or just before the end. It takes one
  of up to three ultimate clips. Other casts qualify when a hero or at least four soldiers fall within five seconds
  and 11 tiles. A hero counts for 45 and a soldier for 7 when ranking those clips. The camera frames the caster,
  landing spot and summoned wolves. The shared Top 5 keeps the same picks for every viewer. The daily reel
  ends with final placings, points, hero kills, unit kills and castles taken.
- During a betrayal, a small banner names the traitor and their victims. A dagger drops into place
  above an open red and gold ring around the betrayed hero or each targeted castle. The action slows to 65% speed
  for 2.25 battle seconds for a hero strike, or until 0.85 seconds after the final bomb fuse runs out.
  Overlapping betrayals share one slowdown. The fight keeps moving in the live battle, replays and highlights.
  The betrayal leaves the camera, zoom, and playback controls alone.
- Top 5 moments selects up to five highlights from the daily reels, at most two of a kind, in chronological order.
  The server saves clip times and betrayal pairs with the result. Browsers only replay days selected for viewing.
- Open **History → Hall of fame** for overall standings and the **Bronson Hall of Fame**. At the end of each war, first place earns **3 war points**, second earns **2** and third earns **1**. Whoever finishes a war with the **BRONSON** title earns **1 Bronson point**, tracked across wars in the Bronson Hall of Fame (shown in **Hall of fame** and the **Muster Hall**).
- **KING badge & BRONSON tag:** The overall leader across wars wears a gold **KING** badge next to their name during daily wars (and between wars) to paint them as a target. During each war week (from Day 2 onward, once points exist), whoever sits at the bottom of that week's leaderboard wears a white-on-bronze **BRONSON** tag next to their name; it updates daily, and whoever holds it when the war ends earns a Bronson Hall of Fame point before the weekly tag resets for the next war.

## Battle report

- If you missed a friends battle, the spoiler-free replay choices open first when you next plan, with Watch and
  Highlights for the replay. Every other pop-up (gift, invitations, tips, What's new, the mercenary camp) waits until it is
  closed, and if the result lands while the camp, the seal screen or Orders is open, the report takes its place.
- The report and recap show the time of your ultimate to the tenth of a battle second. Tap **Watch** beside
  it to replay the cast at normal speed, following your hero. A rival’s profile and expanded build offer the same
  shortcut for their cast. The replay accounts for betrayal slow motion. An unused ultimate has no jump button.
  The pre-battle screen, live stream and spoiler-free replay choices never show future cast times.
- Rival profiles, scouting hints and reports use the hero’s level and inventory at the end of the reported battle.
  Rapier transfers and returns from the backpack settle before Santa gifts. If there is still no room for a gift,
  the lord receives its gold value. Net worth includes the backpack. Army details describe the troops deployed.
  Replays start from the original orders. The next day’s purchases stay private.
- A card per lord: medal, colour, hero sprite, name, points, and chips for heroes killed / deaths / assists, soldiers
  killed, castles taken, damage dealt, levels and gold. Build opens their skills and items; tapping a lord shows net worth and damage to heroes, soldiers and castles, then skills, items, upgrades and army. Deaths, assists and damage are recorded from 20 Nov. An assist is damaging an enemy hero in the
  10 seconds (`ASSIST_SECS`) before another lord kills it.

## Alliances

- **Real-time 3-seat Alliance Houses:** Alliance proposals, approvals, declines, and withdrawals happen live during each day's planning window (including Day 1) so no player wastes a turn waiting on an unanswered invite. An alliance holds at most 3 lords (`BLOC_MAX`) and there must always be at least two opposing sides.
  - A solo lord or 2-lord alliance can have at most 1 open outgoing proposal at a time (alliance dowries have been removed).
  - Adding a 3rd lord to a 2-lord alliance works as one House proposal: either existing member proposes once, their ally approves first, and only then is the invite delivered to the 3rd lord. Private same-day alliances remain anonymous: an invited lord already in a private same-day alliance still receives the invite and may either decline or accept and switch alliances before battle (notifying their former partner right away).
  - Once everyone in the proposal approves, the alliance takes effect immediately for tonight's battle ("Starting tonight"), automatically shields those allies from your Target list, and auto-expires any conflicting open proposals so other lords are freed up right away.
  - Bot lords answer live proposals immediately using their deterministic terms.
- **Private vs Public alliance visibility (War Lobby setting):** Before the war starts, hosts choose in **Host controls → War setup** whether newly formed alliances are **Private** (default — only the alliance's members see it until tonight's battle reveal) or **Public** (all lords in the war see newly formed alliances live in War Alliances and receive push notifications so they can counter-ally before battle). Departures from yesterday’s public lineup are visible immediately. Sealed betrayals remain private. A lord can choose to share the intended target with one ally through a private invitation.
- **Alliance Notice Board & Shared Battle Plans:** Allied lords have a private **Board** tab inside Alliances where they can post short coordination notices and voluntarily share a sanitized snapshot of their current battle plan (army, hero build, orders — with allied targets, betrayals, bids and tavern bets stripped on the server). Teammates automatically load shared plans into their **Rehearse** simulations (with an on/off toggle) so allies can test coordinated pushes together without breaking fog of war.
- Pacts carry over until disbanded or betrayed. Every member of an alliance is allied to every other member (`js/sim/alliances.js`).
- Final-day alliances: day 7 pacts hold into the battle, and the moment one alliance
  is all that is left standing (or all that is left in sudden death) its pacts break: a banner, "The last alliance breaks", announces it,
  and the allies fight on until one lord wins. Allies never share the war's last victory. The idea: betray before you are betrayed.
- Allies win together if only allies remain (days 1 to 6). They share the top places by combat contribution (castles razed, damage dealt, castle health left).
- Lone wolf: while exactly one lord still standing is in no pact and at least one alliance stands, that lord's
  army and castle deal 10% more damage and have 10% more maximum health (current health scales with it) for each allied lord
  still standing, capped at **+30%** (`LONE_WOLF_STEP = 0.1`, `LONE_WOLF_CAP = 0.3`). It is checked every second of the battle, so it ends the moment a second lord stands alone (a pact
  broken by a betrayal or a fallen castle) or the lone wolf is in a pact, and the extra health goes with it.
- **Leave alliance** takes effect immediately during planning, even after sealing. You can make or join another alliance before the same lock.
  Former allies get an in-game notice and, if enabled, a push alert. The other two members of a trio stay allied. Former allies lose access to each other’s board posts and shared rehearsal plans.
  Proposals involving the departing lord expire. Only agreements still in force at lock pay their dowry, once per agreement. A new pact does not restore old dowries or sealed betrayals.
- A fallen castle stops counting for Lone Wolf. Its surviving troops remain friendly until their pact breaks. The last
  alliance split ends friendships in both directions, including with fallen allies. Surviving attackers still earn castle
  gold, kill credit and progress towards contracts even though their lord can no longer win.
- A pact can be disbanded cleanly or betrayed after a deterministic **10–15 second delay** from battle start (no activation conditions or time-slot dropdowns). Target orders are overridden until all betrayed allies are defeated.
  - **Betray Base** (1 or both allies): After the 10–15s delay, your Attack units escort your hero right up next to the allied keep without drawing third-party aggro. If an enemy intercepts an escort unit or hero, that escort unit peels off laterally as a decoy so the hero and remaining army continue unimpeded. Your hero plants the bomb (exact 50% castle max HP pure damage, bypassing castle armour) with the escort right beside the keep ready to finish it off. With two allies set to Betray Base, the hero plants silently at the first keep, travels to the second keep, and activates both bombs together (if the second keep falls or the traitor hero dies en route, the planted bomb triggers immediately with a dying-hand detonator showcase).
  - **Betray Hero** (1 ally only — locks out betraying a second ally): Uses the same stealth escort approach to slip behind the allied hero, deals **50% of their max HP as pure betrayal damage**, and overrides target priority to focus the betrayed hero first and then their castle.
  - **Private support in a trio:** When selecting a single returning ally for Betray Base or Betray Hero, the attacker can invite
    the third member to stay allied. Only those two see the invitation, even in public wars. A new third member can support
    a betrayal but cannot be its target. Bots accept immediately. People can accept or ignore without changing sealed orders.
    Ignore hides the invitation only for the recipient. The sender still sees it as pending and gets a reply only on acceptance.
    Either participant can withdraw an agreement before lock. A departure expires it, even if the trio reforms.
  - The invitation only applies if accepted and the sealed betrayal matches that one target. A different target, choosing both,
    or a sealed betrayal against the inviter by the supporter voids support. Until the strike, the trio fights together.
    When it lands, the target loses both links and the other two stay allied into the next day, subject to the final-day rules.
    Support alone grants no attack, points, spoils, feud or Traitor badge. If both independently plan to betray the same
    target, the first reveal keeps them together and ends both links to the target. Without acceptance, normal betrayal rules apply.
  - **Custom betrayal taunt.** You can set a taunt for each target. The default is "Omae wa mou shindeiru".
    It appears in the betrayal banner. When betrayals overlap, the banner prioritises names over taunts.
  - **Post-betrayal focus:** Once a betrayal occurs, all non-Defend units prioritise the betrayed Castle (Base betrayal) or betrayed Hero then Castle (Hero betrayal), ignoring home fallback even if your own castle is attacked until your betrayal targets fall.
  - **Rewards, cast-out & Traitor badge:** Each executed betrayal awards `+1` base point plus `+1` per consecutive prior day allied together (computed server-side via `wPactAge`) when the betrayed ally is knocked out (castle falls for Betray Base; hero slain or castle falls for Betray Hero), capped at **4 betrayal points total per battle**, plus 25% of each victim's battle spoils. Without private support, the revealed traitor is cast out of the alliance while any remaining two allies stay allied (allowing a secondary betrayal); a cast-out traitor cannot be betrayed unless a bomb was already planted at their base. In post-match stats, betrayers are branded with a crimson **TRAITOR** badge for the rest of the war (like King and Bronson), and betrayers and victims can never share an alliance again in that war.
- Bots in friends wars (`wBotDiplomacy` in `js/net/world.js`): each day a bot has a 30% chance to invite a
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

- **Menu → Help & feedback → How to play** opens the illustrated guide. **Tutorial wizard** walks through the
  planning screen and highlights the real controls. Both share five chapters, Basics, Army, Hero, Battle and Allies
  (`js/ui/guide.js`). New lords can read Basics before choosing a hero. A tick on this device marks each chapter
  whose final page has been seen.
- Pages about screens a new player can't see yet (invitations, betrayal, the mercenary camp, contracts, the replay and the
  morning report) show a screenshot with numbered gold boxes and a line for each number. The pictures are in `guide/` and are
  remade with `npm run build && npm run guide-shots`; rerun it when one of those screens changes.
- The guide teaches the ideas. Exact numbers (pay, points, training costs, invitation limits) are in each page's i note.

## Checking the game still works

- `npm test`: the rules and battle tests, including `test/invariants.test.mjs` (battles under today's rules: every
  battle ends, nobody leaves the sudden death ring, towers sit it out, fast and full runs agree).
- `npm run build && npm run walkthrough`: a robot player plays a practice day through every screen in a real browser.
- Both run on every pull request. Add a check whenever a rule or screen is added.

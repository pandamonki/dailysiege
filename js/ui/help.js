// Page help: every menu page gets the same small "i" button in its header. Tapping it opens a short note about the page,
// right at the top of the page body. One place for all the wording, so the pages stay consistent.

const HELP = {
  menu: ["Menu", "Open the current war for players, invitations and host controls. In Your wars, tap Open beside a group to review the switch. Patch notes show the newest updates first. A pin marks a highlighted announcement."],
  settings: ["Settings", "Manage your account and sound here. Mute all also changes the sound button on the title and map. Device alerts apply to this device. If removal is pending, open Device alerts and retry."],
  support: ["Help & feedback", "Read How to play, take the Tutorial wizard tour or practise against bots in a separate game. Post ideas and problems in Feedback. Diagnostics include your private army and orders, so share them privately."],
  game: ["Playing with friends", "Join a group by code or invitation link, then finish registration to get a seat. Other players see both names. Heroes stay secret until registration closes. Open War profile to edit your registration. You can still edit your banner on your first day and save taunts all week, even after sealing orders."],
  host: ["Host controls", "Set the battle time, seats, war mode, battlefield map, auto-advance (and optional minimum wait between auto-advance battles) during registration. Save changes, then use Review start to check the roster and schedule. Starting closes registration immediately. During play, tap Edit beside Schedule to adjust the battle time."],
  admin: ["Site administration", "Inspect the host, group ID and war number before acting. Announcements reach all groups. Review the delivery time and channels before publishing. A push cannot be recalled."],
  recruit: ["Recruit", "Soldiers stay with you all war and start each battle at full health. Higher castle tiers unlock stronger types. Field holds 6 places and Reserve holds 6 separate bench slots. Extra recruits fill the first unlocked wave with room, or go into Reserve."],
  garrison: ["Upgrades", [
    ["Unit upgrades", "Unlock Tier 1 and Tier 2 tactical perks for each unit type. Every upgrade applies to all soldiers of that type on the field and in reinforcement waves (including free wave Footmen)."],
    ["Selling", "Sell individual soldiers from the Deploy tab or the map unit strip (with confirmation). Your unit-type upgrades are kept."],
  ]],
  deployment: ["Deploy", [
    ["Field and reserve", "Field holds 6 places and Reserve holds 6 separate bench slots. Reserve soldiers sit out without using field places. Tap a soldier, then a destination, or hold and drag. Swipe to scroll. Tap another soldier to review a swap."],
    ["Captain", "Promote one non-engine, non-Dragon field soldier to Captain for +30% health and damage plus one item slot (any shop item except Divine Rapier; all effects apply at 50%). Defend tiles still defend home automatically, and your castle keeps its free guard."],
    ["Waves", "Waves unlock free with Castle tiers (Castle opens Wave 1, Fortress opens Wave 2, Citadel opens Wave 3). Each takes 3 recruits and sends a free Footman even when empty. Waves defend home first, then join the Attack."],
    ["Send when", "Open a wave to choose an event, an earlier timer or Fallback only. Fallbacks are 1:30, 3:00 and 4:30. Any wave can leave first. Reset timing keeps your Rush setting."],
    ["Rush", "Below 75%, 50% and 25% castle health, the next eligible wave can leave early. Earlier departures count. Waves always leave at least 20 seconds apart, even at fallback."],
  ]],
  keep: ["Castle", [
    ["Castle tiers", "Upgrade to Fortress (320g) and Citadel (520g) for more health, income, free reinforcement waves, and stronger units, gear and towers. Fire Towers deal 4× damage to siege engines."],
    ["Waves", "Follow the link to Army → Deploy to manage your reinforcement waves. Waves unlock free with Castle tiers; each adds 3 soldier places and a free Footman."],
  ]],
  traps: ["Defences", [
    ["Placement", "Towers and walls are fixed as soon as you place them. You can move a ground trap for free while planning. Select it, choose Move and tap a glowing tile."],
    ["Traps (max 4)", "Each trap can fire once per battle. One unit or your hero can stand on it safely. Place either first. Walls and towers need their own tile."],
    ["Walls (max 5)", "50g each. Adjacent and diagonal walls connect and seal corners. A lone stone wall looks like a decorative tower. Walls block everyone and rebuild free each day. Leave a way through to your castle. Choose Sell a wall and tap a highlighted wall. Get 50g back the day you build it or 25g later."],
    ["Towers (max 2)", "Upgrade Archer Tower Lv1 → Lv2 → one of five Lv3 towers. Compare stats before upgrading. Towers stay on their chosen tile during battle."],
    ["Defensive fire", "Your castle and towers only shoot enemies marching against you or targeting your troops, hero or defences. A later pick on their list doesn’t count. Shots and Bomb Tower splash spare passing units and anyone inside another base."],
  ]],
  armoury: ["Armoury", "Forge permanent upgrades for the week: weapon and armour for regular soldiers (excluding siege engines, mercenaries and towers), a charm for your hero, plus traps (scaling trap damage and Snare/Sand Pit hold duration) and castle tower. Higher tiers need a Fortress or Citadel."],
  banner: ["Coat of arms", "Tap a mini shield to choose a pattern or emblem. The large shield shows them together. Your banner flies over your castle and appears in replays and standings. Choose it during registration or change it on your first day."],
  shop: ["Shop", [
    ["Equipment", "Carry up to 6 items. Purchases from this planning phase refund in full. Older items sell for half price."],
    ["Gifts", "Take 200 gold instead if all six slots are full or you already own every item on offer."],
    ["Damage", "Whetstone adds 5 attack, Gauntlets of Power adds 8, and Daedalus adds 24. The green number shows their combined bonus before crits. Daedalus replaces the Crystalys crit roll. A Focused Aim crit takes priority over either item."],
    ["Defence & auras", "Only the strongest flat block applies. Different auras work together, but copies of the same aura do not stack."],
    ["Lifesteal", "Lifesteal uses the health your target loses after armour, block and shields (secondary splash hits do not trigger lifesteal). A hero with Vampiric Fang recovers up to 11 health for every 100 health taken."],
  ]],
  champ: ["Hero", [
    ["Levelling & skills", "Your hero class is locked for the war once registration closes. Gains 3–4 levels per battle (up to 25), earning 1 skill point per level. Spend 1 point in your base skill (below the trees) to unlock all three trees. Secondary side talents require at least 1 point in the adjacent main skill. One ultimate per hero, unlocked at level 12 with 10 points in its tree."],
    ["Combat", "Basic attacks use the attack-vs-armour chart and physical armour (Hero attacks deal 145% to light, medium and heavy armour and 85% to heroes and fortifications). Hero abilities and ultimates deal Spell damage (1:1 to units, 35% to castles and towers, ignoring physical armour) or Pure damage. Every hero starts with 25% base spell resistance and soldiers/summons start with 10%, stacking multiplicatively with Spellward Hood, Cloak of Warding, Pipe of Insight and spell-resist auras. Ultimates start 70% charged. Heroes take 10% less damage from soldiers and summons. Skills cast automatically when their conditions are met."],
    ["Recovery", "Heroes heal 6% per second after resting at home for 2 seconds out of combat. They can respawn twice per battle. Both stop in sudden death."],
    ["Items & stats", "Equip up to 6 items. Green numbers show bonus attack. Each level adds 8% of base attack. Item bonuses stay fixed."],
    ["Divine Rapier", `If your hero has no Rapier, they’ll try to pick up the nearest loose one within ${RAPIER_SEEK_R} tiles. Up to one abandoned Rapier starts the next battle sealed in stone at the centre of the Hill (extras are lost), rising as the capture timer fills and awarded to whoever claims the full 30s first — or shooting into the heavens in a beam of light if the Hill winner already carries one. With six items equipped, the cheapest moves to the backpack. It stays yours but gives no bonuses until a slot opens. You can sell it in the shop.`],
  ]],
  rhero: ["Rival hero", "Their skills, level and items after the last battle. Today's purchases stay private."],
  strategyZones: ["Strategy", [
    ["Zones", "Blue Defend tiles around your castle stay home to protect it. Red Attack tiles march out on your targets. Waves defend home first, then join the Attack."],
    ["Targets", "Pick 1 to 3 targets in order (confirm or update each day). After them, your Attack force targets the lord above you. Compact scouting tags show who hit you yesterday, their build style, and direct Neighbours. ♛ marks bounty gold on the top three, KING marks the overall leader across wars, and BRONSON marks whoever is currently last this week."],
    ["Routes", "March directly to neighbouring lords and through the gates for more distant targets. Trees block movement. The tiled roads and banners do not change speed or block troops."],
    ["Passing armies", "On the road, armies steer around each other within 2.6 tiles unless one is currently targeting the other. Later picks wait their turn. A hit between fighters lets both armies fight each other at normal reach for 8 seconds. Each new hit restarts the timer. Tower and castle hits don’t count. Troops still defend nearby allies, contest the hill and fight anyone once their list runs out."],
    ["Attack plan", "Each Assault fighter marches to your current target’s nearest visible unit, hero or castle. Siege heads straight for the castle. Hero Hunt moves to the next hero as soon as one falls. To contest the central hill, add The Hill to your Target List (+3 pts, or +5 on Day 7, for 30s of cumulative uncontested capture; pure siege engines skip it for your next castle target). While the Hill is unclaimed, all heroes fighting on it earn passive XP, kills inside the Hill radius pay +50% XP and +25% gold, and uncontested holders earn +1 gold/sec. Allies never contest each other on the Hill: the first ally to start capturing keeps credit while they stay on the Hill (their personal crest flag flies in the centre), while allies can help hold and secure it and still earn hold gold. If the capturing ally leaves or falls, the strongest remaining ally takes over. The moment the Hill is captured, all Hill bonuses end and The Hill target completes so armies move on to their next target."],
    ["Hero Hunt", "Hunt heroes in target order. When one falls, move on even if their castle stands. A respawn won’t interrupt the next hunt. Raiders and siege engines still target castles."],
    ["Surround slow", "When 2 melee attackers surround a fighter, they slow it by 30%; 3 or more slow it by 50% (marked with a dashed orange ring and Pinned! callout)."],
  ]],
  strategy: ["Strategy", [
    ["Targets", "Pick 1 to 3 targets in order. After them, your army targets the lord above you. ♛ marks bounty gold on the top three."],
    ["Plan & temper", "Pick an Attack plan and an army temper. Steady heroes can retreat to heal below 30% health and Wary heroes below 45%. Reckless heroes keep fighting."],
  ]],
  tactics: ["Combat", [
    ["Army temper", "Reckless gives +15% damage dealt and taken. Your army and hero never retreat, even at low health. Steady falls back when 3 enemies reach your castle. Wary deals 10% less damage, takes 20% less and falls back earlier."],
    ["Clerics", "Clerics follow their own Attack or Defend group. They can heal passing allies in range without leaving their group to chase them."],
    ["Target priority", "Sets who your Hero, Melee, Ranged, and Healers pick first once in range, including Enemy castle (activates within 5 tiles of your target's keep). Reach is 2 tiles melee, 3 ranged, and 5 once engaged with your target."],
  ]],
  alliances: ["Alliances", [
    ["Flags on the map", "Known allies share a flag colour and symbol. One matching banner marks the road to each allied castle. Private alliances stay hidden from outsiders until battle. Solo lords fly their own flags."],
    ["Forming alliances", "Send a live alliance proposal during planning (including Day 1). Proposals, approvals, and declines happen in real time. Up to 3 lords per alliance, and every member must approve."],
    ["Leave alliance", "Leave immediately and make a new alliance before the same battle, even with sealed orders. Your former allies are notified and the other two members of a trio stay together. You lose access to each other’s shared plans. The pre-battle screen shows who changed sides."],
    ["Betray an ally", "Choose your betrayal timing (15s, 30s, 45s, or 60s into the battle). If the battle ends or your target's castle falls before your chosen mark, the strike fails — your target is still notified after the match, and you are branded a Traitor and cast out of the alliance. Choose Betray Base (1 or both allies: exact 50% castle max HP pure damage) or Betray Hero (1 ally only: ambush from behind for 50% max HP pure damage). Knocking out a betrayed ally scores +1 pt (+1 per prior day allied, capped at 4 pts total per battle) plus 25% of their spoils."],
    ["Watching a betrayal", "A dagger points to the betrayed hero or castle inside a red and gold ring. A banner names the traitor and shows their taunt. The action slows briefly while your camera stays on your chosen view."],
    ["Invite an ally", "In a trio, select one returning ally to betray. Invite the other privately. If they ignore it, you still see a pending invitation. Only acceptance sends you a reply. If they agree and you carry out that betrayal, the two of you stay allied and the target becomes an enemy. Support alone gives no attack, points or Traitor badge. Either of you can withdraw before lock. A departure or conflicting sealed betrayal voids the agreement."],
    ["Winning & lone wolf", "Winning allies share top places by castle health (on Day 7, the last alliance breaks so one lord wins). The last lord outside all alliances gains 10% damage and health per allied lord still standing, capped at 30%. Your castle and army keep the same health percentage when this bonus changes."],
  ]],
  contracts: ["Contracts", [
    ["Daily contracts", "Pick one of three contracts: Easy (+1 pt, +60g), Hard (+1 pt, +120g), or non-ally Rival (+2 pts, +160g). Easy and Hard contracts are shared by all lords each day; Day of Glory adds +1 bonus point."],
    ["Daily twist", "Each day's battlefield modifier is shown below. Tap the ! above the map for the Daily Noticeboard, alliance news and shortcuts."],
  ]],
  rituals: ["Rituals", [
    ["Weekly ritual", "Choose one army-wide blessing to use once per war week, lasting a single battle."],
  ]],
  seal: ["Seal your orders", "Place your hero, fix formation problems and confirm eligible targets. Reserve soldiers sit out. Use each row’s button to make changes, then Back to review. Rehearse against the last known enemy builds, including loot from battle. Press the seal and wait for confirmation."],
  sealed: ["Orders sealed", "Choose Draft new orders to edit before lock. In a friends war your last seal decides what fights and carries over to tomorrow. Resetting a draft leaves that seal in place. Rapier transfers and Santa gifts carry over if you miss a turn. Bets, bids, contracts, rituals, ultimate plans and orders to leave or betray last one battle."],
  uorder: ["Unit orders", "Legacy battle setting. In current wars, placement on the map sets Defend vs Attack."],
  rival: ["Rival castle", "Intel from yesterday's battle. Scout their army and hero from replays to plan your attack or alliance."],
  unit: ["Soldier", "Use Army → Deploy to place, swap or reserve soldiers. Reserve holds up to 6 slots separately from your 6 field slots. Soldiers bought today refund in full. Older soldiers and items sell for 50%."],
  trap: ["Traps and towers", "Towers stay where you build them. Castles and towers only fire at enemies targeting you and never shoot into another base. Traps can move for free while planning and fire once per battle. If a unit stands on a trap, tap the unit, then Trap to move or sell the trap without disturbing the unit."],
  wall: ["Wall", "Tap a wall to sell it. If sealed, choose Draft new orders first. Tap twice to turn a wooden wall. Walls block everyone and connect diagonally. Leave a way through to your castle. Stone towers mark the ends and never fire or use tower slots. Breaches leave bare ends. Siege engines smash straight through. Walls rebuild free each day. You get 50g back on the turn you build one and 25g later."],
  wars: ["Your wars", "Select any of your wars to switch on this device. Each war runs one game at a time with its own name, invitation, and Hall of Fame. Other wars keep running."],
  camp: ["Tavern", [
    ["Betting", "Bet in 25g steps (up to 200g per market) on Day Winner (pays on 1st place only) or First Knocked Out (closed on Day 7). Bets last one battle. Day 1 pays 2.5×. Map seat order breaks ties on points. Odds scale by rank — top-3 favourites pay 1.4×, 1.5×, and 1.6×, 4th pays 2.0×, and underdogs scale up to 4.0× on Day Winner (capped at 2.5× on First Knocked Out). Active player castle bounties cut that lord's First Knocked Out odds by 0.1× per 50g (min 1.1×). All wagers are revealed publicly at the start of the battle replay, and winning payouts are paid at the end."],
    ["Bounties", "Post anonymous, non-refundable castle bounties upfront in 50g steps (50g–500g; closed on Day 7). Posted bounties are announced during the next planning phase, pinned onto wanted lords during the pre-battle presentation whenever added or raised, and reduce the target's First Knocked Out odds. Whoever razes the castle claims the full pot (shown in the end-of-match gold breakdown); if the castle survives, the bounty carries over and accumulates."],
    ["Mercenaries", "From Day 4 onward, mercenaries arrive at the tavern. Set your max bid (reserved upfront); in the ascending auction you only pay 25g above the next highest bidder (or the minimum if uncontested), and the rest is returned. Equal max bids go to the lowest-ranked underdog."],
  ]],
  invites: ["Invitations", "Lords asking to ally. Accept, decline, or decide later in Allies. Accepted pacts start at the next battle."],
  gold: ["Treasury", [
    ["Daily income", "Start Day 1 with 450g. Earn 380g after Day 1 (+100g each day), plus +80g/day for a Fortress or +160g/day for a Citadel."],
    ["Extras", "Kill spoils, contracts, and catch-up gold for the bottom of the board are added after battle. Tap Battle bounties & spoils for exact last-hit payouts."],
  ]],
  bounties: ["Battle bounties", "Gold is awarded to whoever lands the killing blow on an enemy soldier, hero, or castle, plus top-3 leader bounties and centre hill bonuses."],
  day: ["The war", [
    ["Seven battles", "Spend gold, place your army and seal before each deadline. Reset plan on the map undoes today's draft changes. You keep earlier skills, items, rewards and live alliances. If the saved start is incomplete, Reset leaves your plan unchanged. Check your build and seal it for the next battle."],
    ["Live battle", "At battle time, join the live battle or choose Watch live, Watch replay, or Skip to scoreboard from the menu, with a live viewer count. Tap any unit or castle to inspect its stats, skills and items in the unit panel. Pause, rewind, speed up to 4×, tap Go live to catch up, or tap Leave at any point."],
    ["Live camera", "Drag to look around. Pinch, scroll or tap + and − to zoom. Tap the corners icon for the whole map or the house to follow your hero. The camera button switches between Hero and Keep. You can move the camera even while paused."],
    ["Auto-advance", "Hosts can turn this on during registration. The last human seal starts the live battle, or it starts at the deadline if anyone is still planning. Against bots alone, your seal is enough. You can plan again as soon as the fight ends."],
    ["Seats", "Hosts can expand a war to 12 seats. Friends can replace bots at the war’s average hero level and gold earned so far."],
  ]],
  board: ["Leaderboard", [
    ["Placement & Finale", "Top 3 only: 3, 2, and 1 points on Days 1–6 (4th+ score 0). On the Day 7 Finale, Top 3 pays 5, 3, and 2."],
    ["Objectives & Bonuses", "King of the Hill pays +3 (+5 on Day 7) for 30s cumulative uncontested capture. Each enemy castle destroyed pays +1 (capped at 2). Every day, destroying the 1st-place leader's castle pays +2 Kingslayer. Contracts give +1, +1, or +2 (+1 on Day of Glory). Knocking out a betrayed ally scores +1 plus 1 per prior day allied (capped at 4). Hero and unit kills pay bonus gold."],
  ]],
  report: ["Battle report", "See standings, kills, damage and end-of-day builds. Tap the time beside your ultimate to watch the cast. Open another lord’s build to see theirs. Daily highlights always include your cast. Watch and Highlights use the original orders. Rapier icons follow pickups and drops as you rewind. In friends wars, saved snapshots preserve the rules used to score each battle. If the game can’t verify a replay, it shows a message and skips playback. Your score stays the same."],
  results: ["Recap", "Tap a hero in the replay to see if their ultimate is unarmed, charging, waiting for combat or used. Tap the cast time on your recap to watch it. Battle gold includes contracts and bets. Tomorrow’s income also counts base pay, castle income, catch-up gold, dowries and successful hires."],
  deploy: ["Deploy here", "Choose a reserve soldier for this tile. Reserve holds up to 6 bench slots separately from your 6 field places."],
  spells: ["Spell book", "Every ability for every hero class with its recharge time. Useful for comparing classes or scouting rivals."],
};
function modesFeatureLive() {
  return typeof anyEventFeatureActive === "function" && anyEventFeatureActive("allowWarModes");
}
function mapsFeatureLive() {
  return typeof anyEventFeatureActive === "function" && anyEventFeatureActive("allowCustomMaps");
}
function helpFor(s) {
  if (!s) return null;
  const t = s.type;
  if (t === "warpanel" && s.page === "host") return HELP.host;
  if (t === "warpanel" && s.page === "identity" && isLive()) return ["Battle taunts", [
    ["Defaults", "Victory plays when you win a battle or the war. Elimination plays when you slay a hero or raze a castle."],
    ["By target", "Write one line for all castles. Pick a rival to write a line for their hero. A tick marks each rival with a custom line. Clear a line to use your elimination taunt. A custom castle line plays even just after a hero kill."],
    ["Save taunts", "Save before the next battle locks. Orders stay as they are and past replays keep their original taunts."],
  ]];
  if (t === "champ" && S.cls === "shaman") {
    const [title, body] = HELP.champ;
    return [title, [...body, ["Totems in battle", "Look for the soft green glow of Grounding Totem. It protects allies within 2.5 tiles for up to 8.5 seconds. Sparks rise from allies it heals. The tall golden carving is Totem of the Titan. Tap either to see its effects."]]];
  }
  if (t === "castle") { const tab = s.lobby ? "banner" : (s.tab || "recruit"); return HELP[tab] || null; }
  if (t === "orders") {
    const tab = ["strategy", "tactics", "alliances", "rituals", "contracts"].includes(s.tab) ? s.tab : (s.grp === "alli" ? "alliances" : "strategy");
    const base = HELP[tab === "strategy" ? "strategyZones" : tab];
    if (tab === "strategy" && mapsFeatureLive()) {
      return [base[0], [...base[1], ["Battlefield maps", "Some maps change objectives: Three Trails and Linear Ladder have no Hill, Figure-8 has two independent Hills (Summit and Lower), and Two Sides divides the field into Top, Mid (Hill), and Bottom lanes."]]];
    }
    if (tab === "alliances" && modesFeatureLive()) {
      return [base[0], [...base[1], ["Fixed-team modes", "In Teams of 2, Teams of 3, Two Sides, and Rich vs Poor, alliances are locked for the entire war including Day 7, and betrayal is disabled."]]];
    }
    return base;
  }
  if (t === "board" && modesFeatureLive()) {
    const [title, body] = HELP.board;
    return [title, [...body, ["War modes", "In Ranked Climb, castles reposition daily by rank and razing higher-ranked castles awards escalating Climb bonuses (+2, +4, +6…). In fixed-team modes, team members combine their points and keep their teams intact on Day 7."]]];
  }
  if (t === "bounties" && modesFeatureLive()) {
    return [HELP.bounties[0], HELP.bounties[1] + " In fixed-team modes, teams on a win streak also carry a Team Streak Bounty on their heroes and keeps."];
  }
  if (t === "seal") {
    const locked = typeof S !== "undefined" && S && S.locked;
    if (!autoStartOn()) return HELP[locked ? "sealed" : "seal"];
    const [title, body] = HELP[locked ? "sealed" : "seal"];
    const tip = locked ? "Saving a draft pauses auto-advance until you seal again." : "Against bots alone, your seal is enough.";
    return [title, [["Auto-advance", autoStartNote(LIVE.config) + " " + tip], ["", body]]];
  }
  return HELP[t] || null;
}
function helpBodyHTML(body) {
  if (!Array.isArray(body)) return `<span class="hp">${esc(body)}</span>`;
  return body.map(([hd, tx]) => `${hd ? `<span class="hh">${esc(hd)}</span>` : ""}<span class="hp">${esc(tx)}</span>`).join("");
}
// Called after a sheet is drawn: adds the "i" button, and the note itself when it is open
function decorateHelp(p) {
  const h = helpFor(sheet), x = p.querySelector("header .x"); if (!h || !x) return;
  x.insertAdjacentHTML("beforebegin", `<button class="hbtn${sheet.help ? " on" : ""}" data-act="help" aria-label="About this page" aria-expanded="${!!sheet.help}">i</button>`);
  // floats over the page, so opening it never pushes the page around; tap it to close
  if (sheet.help) x.closest("header").insertAdjacentHTML("afterend", `<div class="helpwrap"><button class="helpbox" data-act="help" role="note" aria-label="Close help"><b>${esc(h[0])}</b>${helpBodyHTML(h[1])}<span class="hclose">Tap to close</span></button></div>`);
}

// Page help: every menu page gets the same small "i" button in its header. Tapping it opens a short note about the page,
// right at the top of the page body. One place for all the wording, so the pages stay consistent.

const HELP = {
  recruit: ["Recruit", "Buy soldiers with gold. Higher castle tiers unlock stronger types. Up to 6 start on the map; extras fill your unlocked reinforcement waves. Soldiers are permanent for the war and start every battle at full health."],
  garrison: ["Upgrades", [
    ["Unit upgrades", "Unlock Tier 1 and Tier 2 tactical perks for each unit type. Every upgrade applies to all soldiers of that type on the field and in reinforcement waves (including free wave Footmen)."],
    ["Selling", "Sell individual soldiers from the Deploy tab or the map unit strip (with confirmation). Your unit-type upgrades are kept."],
  ]],
  deployment: ["Deployment", [
    ["Moving soldiers", "Swipe to scroll. Tap a soldier and then a destination, or hold a soldier to drag it."],
    ["Field & guard", "Up to 6 soldiers start on the map, including the one you can assign to guard the castle. Select that guard and tap Attack to return them to the attacking force."],
    ["Waves", "Unlock up to 3 waves (60, 100, 150 gold), each adding 3 slots and a free Footman. Each wave leaves on its trigger or deadline (1:30, 3:00, 4:30), clears nearby enemies, then joins your Front."],
    ["Emergency rush", "Ticked waves rush out when your castle drops below 75%, 50%, or 25% health. Every wave waits at least 20 seconds after the last."],
  ]],
  keep: ["Castle", [
    ["Castle tiers", "Upgrade to Fortress (100g) and Citadel (200g) for more health, income and stronger units, gear and towers. Fire Towers deal 4× damage to siege engines."],
    ["Waves", "Unlock reinforcement waves one by one (60, 100, 150g). Each adds 3 soldier slots and a free Footman."],
  ]],
  traps: ["Defences", [
    ["Traps (max 4)", "Permanent — buy once and each fires once every battle. Move or sell them from the map."],
    ["Walls (max 5)", "35g each, built straight onto the map. Adjacent and diagonal walls auto-connect and seal corners, rebuild free each day, and block everyone. Turn or sell from the map (100% refund same day, 50% later)."],
    ["Towers (max 2)", "Upgrade Archer Tower Lv1 → Lv2 → one of five Lv3 towers. Compare stats before upgrading. Can't be moved (sell and rebuy)."],
  ]],
  armoury: ["Armoury", "Forge permanent upgrades for the week: weapon and armour for soldiers, a charm for your hero, plus castle bastion and tower. Higher tiers need a Fortress or Citadel."],
  banner: ["Coat of arms", "Design the banner that flies over your castle and appears in replays and standings. Set on Day 1 for the whole week."],
  shop: ["Shop", [
    ["Equipment", "Carry up to 6 items. Purchases from this planning phase refund in full. Older items sell for half price."],
    ["Gifts", "Take 60 gold instead if all six slots are full or you already own every item on offer."],
    ["Damage", "Flat attack bonuses add together before crits. Daedalus replaces the Crystalys crit roll. A Focused Aim crit takes priority over either item."],
    ["Defence & auras", "Only the strongest flat block applies. Different auras work together, but copies of the same aura do not stack."],
    ["Lifesteal", "Healing uses health lost after armour, block and shields. Overkill gives no healing. A Rogue with Vampiric Fang recovers up to 25.8 health for every 100 health taken."],
  ]],
  champ: ["Hero", [
    ["Levelling & skills", "Your hero class is locked for the war once registration closes. Gains 3–4 levels per battle (up to 25), earning 1 skill point per level. Spend 1 point in your base skill (below the trees) to unlock all three trees. One ultimate per hero, unlocked at level 12 with 10 points in its tree."],
    ["Combat", "Hero attacks deal 145% damage to light, medium and heavy armour and 85% to heroes and fortifications before armour reductions. Heroes take 10% less damage from soldiers and summons. Skills cast automatically when their conditions are met."],
    ["Recovery", "Heroes heal 6% per second after resting at home for 2 seconds out of combat. They can respawn twice per battle. Both stop in sudden death."],
    ["Items & stats", "Equip up to 6 items. Green numbers show bonus attack. Each level adds 8% of base attack. Item bonuses stay fixed."],
  ]],
  rhero: ["Rival hero", "Abilities and items scouted from yesterday's battle. Use it to counter their build."],
  strategyZones: ["Strategy", [
    ["Zones", "Placement sets each fighter's job: Guard tiles around your castle defend home; the Front marches on your targets. Map expansion keeps each job where space permits. Waves join the Front."],
    ["Targets", "Pick 1 to 3 targets in order (confirm or update each day). After them, your Front targets the lord above you. Compact scouting tags show who hit you yesterday, their build style, and direct Neighbours. ♛ marks bounty gold on the top three, KING marks the overall leader across wars, and BRONSON marks whoever is currently last this week."],
    ["Front plan", "Choose Assault, Siege, Hero hunt, or Hold the hill (holds the centre until 3:00, then marches on your target). Your Front sticks tightly to its plan and chosen target instead of chasing passing third-party armies. Holding the hill longest scores 1 point. Side neighbours and allied flanks are marched directly; others through the middle."],
    ["Surround slow", "When 2 melee attackers surround a fighter, they slow it by 30%; 3 or more slow it by 50% (marked with a dashed orange ring and Pinned! callout)."],
  ]],
  strategy: ["Strategy", [
    ["Targets", "Pick 1 to 3 targets in order. After them, your army targets the lord above you. ♛ marks bounty gold on the top three."],
    ["Plan & stance", "Pick your army plan, when the army falls back to defend, and when your hero retreats home to heal."],
  ]],
  tactics: ["Combat", [
    ["Army temper", "Sets aggression for your whole army (hero included): Reckless (+15% damage dealt and taken, never falls back), Steady (falls back when 3 enemies reach your castle), or Wary (-10% damage, -20% taken, falls back early)."],
    ["Target priority", "Sets who your Hero, Melee, Ranged, and Healers pick first once in range, including Enemy castle (activates within 5 tiles of your target's keep). Reach is 2 tiles melee, 3 ranged, and 5 once engaged with your target."],
  ]],
  alliances: ["Alliances", [
    ["Forming alliances", "Send a live alliance proposal with an optional dowry (paid at battle only if accepted). Proposals, approvals, and declines happen in real time during planning (including Day 1). Up to 3 lords per alliance, and every member must approve."],
    ["Disband or betray", "When you leave, you fight together tonight. Tomorrow the remaining allies stay together without you. Betraying marches your hero and Front army to plant bombs on each allied keep, detonates them together, and turns both sides onto each other. Each betrayed ally knocked out scores +2 pts plus +1 pt per prior day the alliance held, steals 25% of their spoils, and shatters the entire alliance (betrayers and victims can never ally again)."],
    ["Winning & lone wolf", "Winning allies share top places by castle health (on Day 7, the last alliance breaks so one lord wins). A single lord outside all alliances becomes the Lone Wolf: +10% damage and health per allied lord."],
  ]],
  contracts: ["Contracts", [
    ["Daily contracts", "Pick one of three contracts (easy, hard, or rival) for bonus points and gold."],
    ["Daily twist", "Each day's battlefield modifier is shown below. Tap the ! Today button on the map for the twist, alliance news, and quick links."],
  ]],
  rituals: ["Rituals", [
    ["Ultimate", "Arm your hero's ultimate for tonight (once per battle, 1-day rest). It fires automatically when an enemy hero or 4+ enemies are in reach, or any enemy in sudden death."],
    ["Weekly ritual", "Choose one army-wide blessing to use once per war week, lasting a single battle."],
  ]],
  seal: ["Seal your orders", "Review the checklist and tap any item to fix it. Check your targets, arm your ultimate or ritual, or tap Rehearse to run a test battle against yesterday's rival armies, then press the seal. You can draft changes until lock."],
  sealed: ["Orders sealed", "Your orders are saved for dusk. Edit and seal again to replace them. If you miss a day, your army orders carry over. Bets, rituals, bids and ultimate plans last one battle."],
  uorder: ["Unit orders", "Legacy battle setting. In current wars, placement on the map sets Guard vs Front."],
  rival: ["Rival castle", "Intel from yesterday's battle. Scout their army and hero from replays to plan your attack or alliance."],
  unit: ["Soldier", "Inspect stats, upgrade, move on the map, send back to barracks, or dismiss. Soldiers bought this planning phase refund in full; older soldiers sell for 25%."],
  trap: ["Trap", "Permanent trap that fires once every battle. Move it or sell it for half price from the map."],
  wall: ["Wall", "Blocks everyone — enemies chop through or walk around, and your units route around gaps. Diagonally adjacent walls auto-connect and seal corners. Siege engines smash straight through. Turn or sell (100% refund same day, 50% later); rebuilds free each day."],
  wars: ["Your wars", "Play multiple wars at once, each on its own schedule. Tap Open to switch, paste an invite link to join, or host a new war."],
  camp: ["Tavern", [
    ["Betting", "Bet in 25g steps on the winner or the first lord knocked out. Bets last one battle. Day 1 pays 2.5×. Map seat order breaks ties on points. Odds scale by rank — top-3 favourites pay 1.4×, 1.5×, and 1.6×, 4th pays 2.0×, and underdogs scale up to 6.0×. All wagers are revealed publicly at the start of the battle replay, and winning payouts are paid at the end."],
    ["Mercenaries", "From Day 4 onward, mercenaries drawn by your battles and bloodshed arrive at the tavern. Place a sealed bid on one band per day; the highest bidder hires them for tonight's battle."],
  ]],
  invites: ["Invitations", "Lords asking to ally. Accept, decline, or decide later in Allies. Accepted pacts start at the next battle and pay any dowry."],
  gold: ["Treasury", [
    ["Daily income", "Start Day 1 with 400g. Earn 280g after Day 1 (+40g each day), plus +90g/day for a Fortress or +170g/day for a Citadel."],
    ["Extras", "Kill spoils, contracts, dowries, and catch-up gold for the bottom of the board are added after battle. Tap Battle bounties & spoils for exact last-hit payouts."],
  ]],
  bounties: ["Battle bounties", "Gold is awarded to whoever lands the killing blow on an enemy soldier, hero, or castle, plus top-3 leader bounties and centre hill bonuses."],
  day: ["The war", "Seven battles. Each day you spend gold, place your army, and seal your orders before the countdown ends. During registration the host can turn on auto-advance. Battles then start as soon as all human players seal, or at the deadline if anyone is still planning. Bots never delay a battle. Use Reset plan on the bottom right of the map to revert all changes made this planning phase. Hosts can also open extra seats (up to 12) mid-war with bots that friends can take over at the war's average level and gold."],
  board: ["Leaderboard", [
    ["Placement", "1 point per place (last scores 1, 1st scores one per lord) plus 1 for winning."],
    ["Bonuses", "+1 for longest hill hold, +2 per ally betrayed whose bomb goes off, plus contracts (+1, +2, or +3). Days 5–7 count 1.5× on placement and hill. Hero kills and castles razed pay bonus gold instead of points."],
  ]],
  report: ["Battle report", "See standings, kills, damage and builds. Watch and Highlights use the original orders and battlefield, including in practice."],
  results: ["Recap", "Battle gold includes contracts and bets. Tomorrow’s income also counts base pay, castle income, catch-up gold, dowries and successful hires."],
  deploy: ["Deploy here", "Pick a reserve soldier to place on this tile."],
  spells: ["Spell book", "Every ability for every hero class with its recharge time. Useful for comparing classes or scouting rivals."],
};
function helpFor(s) {
  if (!s) return null;
  const t = s.type;
  if (t === "castle") { const tab = s.lobby ? "banner" : (s.tab || "recruit"); return HELP[tab] || null; }
  if (t === "orders") { const tab = ["strategy", "tactics", "alliances", "rituals", "contracts"].includes(s.tab) ? s.tab : (s.grp === "alli" ? "alliances" : "strategy"); return HELP[tab === "strategy" && typeof zoneV1Now === "function" && zoneV1Now() ? "strategyZones" : tab]; }
  if (t === "seal") {
    const locked = typeof S !== "undefined" && S && S.locked;
    if (!autoStartOn()) return HELP[locked ? "sealed" : "seal"];
    const tip = locked ? "Saving a draft pauses auto-advance until you seal again. Your last seal still counts at the deadline."
      : "Check your targets, ultimate and ritual before sealing. If you're the last human player to seal, the battle starts immediately.";
    return [locked ? "Orders sealed" : "Seal your orders", autoStartNote(LIVE.config) + " " + tip];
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

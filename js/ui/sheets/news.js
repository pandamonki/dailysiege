// "What's new" pop-up, shown once per large release.
// Mandatory patch notes policy: every deployed change is recorded in PATCHES (js/ui/sheets/info.js),
// separated into Large changes (which also get an entry at the TOP of RELEASES here with size: "large"
// to show a popup on next login) and Small changes (which stay in PATCHES without triggering a popup).
const RELEASES = [
  { id: "1.41", size: "large", title: "Betrayal Overhaul", sub: "Immediate stealth-escort betrayals, Hero vs Base betrayal, custom betrayal taunts, and spotlight cinematics", items: [
    ["Immediate stealth-escort betrayal", "Activation conditions are gone: betrayal starts immediately from battle start, overrides your targets until betrayed allies fall, and sends your Front units to escort your hero with peel-off decoys while holding outside the allied keep."],
    ["Betray Base or Betray Hero", "Choose Betray Base on one or both allies (planting at each keep before detonating together, with a dying-hand trigger if slain en route) or Betray Hero on one ally to ambush from behind for 50% max HP pure damage and hunt their hero then castle."],
    ["Custom betrayal taunts & spotlight cinematic", "Set a custom betrayal taunt per target (defaulting to \"Omae wa mou shindeiru\"). Replays pause on betrayal, dim the screen with a spotlight on the Traitor, animate the blade backstab slash or detonator press, and cut to each bombed keep exploding."],
    ["Chronological announcements", "Announcements now sit in chronological order alongside Patch Notes so older notices move down naturally as new patches arrive."],
  ] },
  { id: "1.40", size: "large", title: "Week 2: A Battle of Good & Evil", sub: "Placeable base buildings, 4-tier economy, Santa on the Hill, new units, and pari-mutuel betting", items: [
    ["Placeable Barracks, Blacksmith & Shop", "Upgrade Barracks (units), Blacksmith (gear & unit upgrades), and Shop (hero items) across Tiers 1 to 3, place them on your expanded field to barricade paths, and tap any building to open its menu."],
    ["Rebalanced 4-tier economy & new units", "Gold flow and unit prices now scale across four item tiers (grouped by tier in the Shop). Recruit the new Tier 2 Spear Thrower, hire the suicidal Goblin Sapper Squad in the Tavern, and enjoy tougher 380 HP Raiders."],
    ["Santa on the Hill & festive hero hats", "Slay Santa guarding the central hill for an escalating gold bounty and a random tiered item drop, while every hero sports a seasonal Christmas hat."],
    ["Pari-mutuel betting, 5-tile Guard & taunts", "Tavern winners now split the losing pot with zero gold inflation, Guard shrinks to 5 tiles around the keep, and you can build a rotating taunt collection plus custom per-rival taunts."],
    ["Hero balance, new class toggles & early start", "Rebalanced existing hero trees, added Paladin and Necromancer (off by default in War Settings until ready), and added a host toggle to auto-start battles early once all orders are sealed with a 4 to 8 hour cooldown."],
  ] },
  { id: "1.39", size: "large", title: "What's new in v1.39", sub: "Mid-war seat expansion and friend bot takeover", items: [
    ["Open more seats mid-war", "Hosts can now expand an active war up to 12 lords from Host settings. The map resizes cleanly, shifts everyone's defences and soldiers to their new castle, and inserts bots at the war's average hero level."],
    ["Friends can replace bots mid-war", "Invited friends who join an active war can claim any open bot seat right away, starting at 0 points in last place with the war's average hero level and cumulative gold for that day."],
  ] },
  { id: "1.38", size: "large", title: "What's new in v1.38", sub: "Tavern betting, real-time Alliance Houses, and Public/Private diplomacy", items: [
    ["New Tavern: Betting & Mercenaries", "A Tavern button now sits below Shop with two tabs: wager gold in 25g steps on the Day Winner or First Knocked Out (rank-based odds revealed publicly before battle, payouts at the end), and hire mercenaries from Day 4."],
    ["Real-time alliances", "Alliance invites, approvals, and declines now happen live during planning (including Day 1), so nobody wastes a turn on an unanswered or conflicting invite."],
    ["Simpler 3-player alliances", "Two-lord alliances now act as a single 3-seat House: either ally can propose a 3rd member once, their partner taps Approve, and the 3rd lord gets one unified invite."],
    ["Starting tonight & target shielding", "Newly formed alliances immediately appear under Starting tonight in Alliances and are automatically shielded from your Target list."],
    ["Scouting hints, tighter orders & castle focus", "Target lists now show yesterday's scouting tags (who hit you, their build, and direct Neighbours), Front armies stick harder to their plan instead of chasing passers-by, and Hero, Melee, and Ranged groups can now prioritise Enemy castle."],
    ["Public or Private alliances toggle", "Hosts can now set alliance formations to Private (default, revealed at battle) or Public (announced live to everyone during planning) when setting up a war."],
  ] },
  { id: "1.37", size: "large", title: "What's new in v1.37", sub: "Spoiler-free results, 5-minute Sudden Death, and open war hosting", items: [
    ["Spoiler-free results & alerts", "Battle notifications no longer spoil the winner, and a spoiler-free prompt now lets you watch the replay before seeing the scoreboard."],
    ["5-minute Sudden Death overhaul", "Sudden Death now begins at 5:00 with a 2-minute fight cap, and waves launch by 1:30, 3:00, and 4:30. Living and mid-respawn heroes enter with health based on remaining revives (100% / 80% / 60%), and armies from fallen castles are disqualified."],
    ["Anyone can start a new war", "Every signed-in player can now create and host a new war straight from Manage Wars."],
    ["Stationary base healing & rebalanced spoils", "Heroes no longer heal at base during combat and must stand still out of combat for 2 seconds to regenerate. Slain units pay 5% of cost, hero kill gold scales at 5g per level, and top-3 leader bounties are doubled for keeps (1/3rd for heroes)."],
    ["Updated share scorecards", "Shared daily and war-end scorecards now match the in-game scoreboard design with hero sprites, medals, K/D/A stats, and badges."],
  ] },
  { id: "1.36", size: "large", title: "What's new in v1.36", sub: "Sharper skill tree identities and counterplay", items: [
    ["Distinct tree playstyles", "Every hero tree now leans into a clear strategy with real strengths and weaknesses, from reckless carries and glass-cannon nukers to defensive anchors and anti-magic supports."],
    ["New talents across all five classes", "Inspiring Presence, Stormcharged, En Garde, Searing Flames, and Arcane Siphon replace overlapping talents to sharpen each tree's identity."],
    ["Cleaner counters", "Berserker trades defence for speed and drops its free ultimate heal, Ancestral Shaman drains on basic attacks, Arcane Mage disrupts from range, and Trapper hits rooted foes harder."],
  ] },
  { id: "1.35", title: "What's new in v1.35", sub: "Six-unit field cap and tactical unit-type upgrades", items: [
    ["Six soldiers on the field", "You can now deploy up to 6 soldiers on the battlefield at the start, up from 4."],
    ["Tactical unit-type upgrades", "Individual soldier levels are gone. Unlock Tier 1 and Tier 2 perks per unit type — like multi-target Cleric heals, ranged-resistant Footmen, and cleaving Knights — that buff every soldier of that type across field and waves."],
    ["Repriced elite armies", "Higher-tier soldiers cost more to recruit, making a full 6-slot elite army a real economic choice against hero items, defences, and upgrades."],
  ] },
  { id: "1.34", title: "What's new in v1.34", sub: "Full-bleed battlefield, refined menus, and tighter battles", items: [
    ["Full-bleed painted battlefield", "The map now fills the entire screen over a new hand-painted meadow with floating leather-and-brass controls and a daily checklist strip."],
    ["Consistent, streamlined menus", "All five main sheets share fixed heights, dark-timber headers, pinned action bars, a two-tab Alliances screen, and collapsible target picking."],
    ["Tighter, punchier battles", "Movement is 30% slower, ranged attacks and spells reach at most 1 to 2 tiles, high-level heroes hit soldiers and castles harder, and the Rogue's hidden execute bonus is gone."],
    ["Real bot economies", "Bot lords now spend a real daily gold budget on castles, soldiers, waves, gear, items, and defences just like human players."],
  ] },
  { id: "1.33", title: "What's new in v1.33", sub: "Two zones: Guard and Front", items: [
    ["No more flanks", "Your field now has just two zones: the Guard round your castle stays home, and everything else is the Front."],
    ["Same shape for everyone", "Every lord's Front is the same size and shape, wherever their castle stands."],
    ["Routes by target", "An attack on a lord beside you goes straight along the side; anyone further away is attacked through the middle."],
    ["Waves follow your plan", "Waves no longer pick a zone: they join the Front and follow your targets and plan."],
  ] },
  { id: "1.31", title: "What's new in v1.31", sub: "Heroes cast their skills freely", items: [
    ["Skills fire when ready", "Every hero skill now casts as soon as it has recharged and an enemy is in reach, instead of waiting for crowds or low health."],
    ["Ultimates pick their moment", "An ultimate fires when an enemy hero is in reach, four or more enemies are, or in sudden death."],
    ["Hero balance", "The Rogue is tougher and its poison spreads to nearby enemies, the Arcane Mage is stronger, and the weakest trees got a boost."],
  ] },
  { id: "1.29", title: "What's new in v1.29", sub: "Mercenaries look like monsters now", items: [
    ["New mercenary looks", "Trolls, orcs, ogres, centaurs, dark elves, necromancers and skeletons are drawn as creatures, so you can tell them from heroes and soldiers at a glance."],
    ["Gold coin over their heads", "Every mercenary in a battle replay carries a floating gold coin, replacing the old MERC label."],
  ] },
  { id: "1.28", title: "What's new in v1.28", sub: "A base skill for every hero, and later ultimates", items: [
    ["A skill from level 1", "Every hero now has a base skill: Ground Slam, Healing Wave, Flicker Strike, Teleport or Piercing Shot. One point opens the three trees."],
    ["Later ultimates", "The ultimate now needs hero level 12 and ten points in its tree, so it arrives on day 4 for a fast-levelling hero and day 5 for the rest."],
    ["Mage change", "The Arcane tree's Blink skill became Disrupt, since the Mage now teleports from the base skill."],
  ] },
  { id: "1.27", title: "What's new in v1.27", sub: "Army zones and the new rules reach every war", items: [
    ["Zones in every war", "Where you place soldiers sets their job (Guard, Front, left and right flanks), now in real wars as well as practice."],
    ["Fair, readable battles", "The same orders give the same battle, talents and items count more, and rivals answer their attackers."],
    ["Three targets that stay", "Pick up to three targets in order; they carry over to the next day, ready to confirm."],
  ] },
  { id: "1.26", title: "What's new in v1.26", sub: "Practice: roomier maps, stronger talents, three targets", items: [
    ["Three targets that stay", "In practice, pick up to three targets in order. They carry over to the next day: just confirm them before you seal."],
    ["Roomier map", "Practice castles stand further apart, so heroes no longer meet at each other's gates in the first seconds."],
    ["Talents and items count more", "Skill-tree values are a quarter stronger and item bonuses 15% stronger, in practice."],
    ["Smarter rivals, clearer mercenaries", "Rivals answer whoever attacked them yesterday. Mercenaries arrive 10 seconds in, wear a MERC tag, and no longer look like heroes."],
  ] },
  { id: "1.25", title: "What's new in v1.25", sub: "Practice: army zones, to try before they reach real wars", items: [
    ["Where you place soldiers sets their job", "In practice, your field splits into Guard, Front, and left and right flanks. The Front marches on your #1 target; each flank screens its side or raids that neighbour."],
    ["Four Front plans", "Assault, Siege, Hero hunt or Hold the hill, each beating one other. Holding the hill longest scores 2 points."],
    ["Routes on the map", "While you set orders, each zone's route is drawn on the map, and each wave picks a zone."],
    ["Fairer battles", "In practice the same orders now give the same battle: soldiers' opening timing no longer comes from the dice."],
  ] },
  { id: "1.23", title: "What's new in v1.23", sub: "Share the day with your group chat", items: [
    ["Share the day", "The battle report has a Share the day button: a picture of the winner, the biggest upset, any betrayal and how the standings moved."],
    ["Send it anywhere", "It opens your phone's share sheet with a few lines of text to go with the picture."],
  ] },
  { id: "1.22", title: "What's new in v1.22", sub: "Betray the whole alliance, and replays that start at once", items: [
    ["Betray the whole alliance", "From 26 Nov, with two or more allies you can betray them all at once: one trigger, and bombs in every allied keep go off together."],
    ["Pick the betrayal time", "Choose a time slot like the wave deadlines (0:00 to 2:30 into the fight, before sudden death), or a condition such as their army being gone or their hero away from home."],
    ["Replays start at once", "Watch replay and Highlights no longer pause: the battle is prepared while you read the report."],
  ] },
];
const NEWS_SEEN = "ds.news.seen"; // the id of the newest large release this device has shown
const latestMajorRelease = () => RELEASES.find(r => r.size !== "small") || null;
function markNewsSeen() { try { const r = latestMajorRelease(); if (r) localStorage.setItem(NEWS_SEEN, r.id); } catch (e) {} }
function newsDue() { try { const r = latestMajorRelease(); if (!r || !S || S.lobbyPrep || localStorage.getItem(NEWS_SEEN) === r.id) return false; return true; } catch (e) { return false; } }
function newsSheet() {
  const r = latestMajorRelease() || RELEASES[0];
  return head(null, r.title, r.sub) + `<div class="body"><ul class="newslist">${r.items.map(([t, d]) => `<li><span class="ni" aria-hidden="true"></span><span><b>${esc(t)}</b><br><small>${esc(d)}</small></span></li>`).join("")}</ul>
    <div class="row"><button class="btn wax" data-act="close">Got it</button><button class="btn small" data-act="open" data-v="patch">Full patch notes</button></div></div>`;
}

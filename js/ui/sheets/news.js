// "What's new" pop-up, shown once per large release.
// Mandatory patch notes policy: every deployed change is recorded in PATCHES (js/ui/sheets/info.js),
// separated into Large changes (which also get an entry at the TOP of RELEASES here with size: "large"
// to show a popup on next login) and Small changes (which stay in PATCHES without triggering a popup).
const RELEASES = [
  { id: "1.56", size: "large", title: "Parallel Battlefronts, Hall of Fame Stats & Anti-Heal Gear", sub: "Run multiple wars at once in one group, track lifetime stats, and counter healing with Necrotic Blade and Orb of Poison.", items: [
    ["Parallel Battlefronts & Group Names", "Hosts can name war groups and spin up multiple parallel battlefronts (such as a Free-for-All and a Two Sides war at once) that share members and feed into the same Hall of Fame."],
    ["Hall of Fame Lifetime Stats", "Hall of Fame now lists every player (even at 0 points) and tracks lifetime totals and per-match averages for hero K/D, castles razed, total damage, and points."],
    ["Anti-Heal Items & Hero Balance", "Stormcaller's Edge is now Necrotic Blade (+10 attack, +15% attack speed, 80% healing reduction), Orb of Poison cuts healing by 40%, every item states whether it stacks, and AoE hero buffs/totems now apply to your own army only."],
    ["Team Scoreboards & Two Sides Map", "Team matches highlight team victory with team-coloured outlines and compact player lists; Two Sides attack arrows follow your chosen lane and territory banners mark each lane entrance."],
  ] },
  { id: "1.55", size: "large", title: "Map Selection & New War Modes", sub: "Six battlefield maps, Ranked Climb with escalating upward-kill points, Teams, Two Sides, and Rich vs Poor.", items: [
    ["Six Battlefield Maps", "Choose from Classic Ring, Timberwall, Three Trails (dense honeycomb forest with 3-way glade forks), Linear Ladder, Two Sides (H-road flank war), and Figure-8 (mountain plateau and valley with two claimable Hills)."],
    ["Ranked Climb Mode", "Castles move after each battle based on standings rank while keeping your formation and defences. Razing higher-ranked castles earns escalating Climb points (+2, +4, +6) exclusively in Ranked Climb."],
    ["Teams, Two Sides & Rich vs Poor", "Play locked Teams of 2 or 3, West vs East Two Sides, or asymmetric Rich vs Poor where a wealthy minority with boosted gold faces a larger rebellion."],
    ["Practice & Host Setup", "Try any mode and map immediately in Practice, or lock in your war's mode and map in Host War Setup during registration."],
  ] },
  { id: "1.53", size: "large", title: "Dragons, Muster Hall Ready System & Visual Upgrades", sub: "Tier 3 flying Dragons, restored Muster Hall with Ready & Sit-Out, always-open deployment waves, and sharper battle visuals.", items: [
    ["Tier 3 Flying Dragon", "Recruit the new 1200g Dragon at Citadel tier: heavy armour, splashing magic flame breath to counter Knights, flies over walls and traps, and takes 2 unit slots."],
    ["Muster Hall & Ready System", "The Muster Hall now shows all seats and players directly with Host Settings and Start buttons. Players can Ready Up or Sit Out individual wars while keeping all cross-war scores, and browse full hero skill trees during hero selection."],
    ["Deployment, Economy & Betrayals", "Unlocked waves stay open in Deploy, Reserve sits at the top with 6 bench slots separate from Field (Captain in slot 1), older units and items refund 50%, alliance dowries are gone, and betrayals now let you choose a 15s–60s timing mark with a failed-plot warning."],
    ["Banners, Hill Flag & Combat FX", "Alliance banners now match the pre-battle team colours with animal heads, capturing or holding the Hill plants your personal crest flag in the centre, Trapper's ultimate reliably deploys barricades and mines, and Piercing Shot, Arrow Volley, and Rain of Arrows have upgraded animations."],
  ] },
  { id: "1.52", size: "large", title: "4-Tier Item Shop, Combat & Visual Polish", sub: "Restructured 4-tier shop with 15 new WC3-style items, free waves, smart wall pathing, and crisp battle effects.", items: [
    ["4-Tier Item Shop", "Reorganised all 46 items into dedicated Tier 1 to Tier 4 tabs sorted by price, adding 15 new items including Monkey King Bar, Broadsword, Quicksilver Gloves, Zeal Bracers, Chain Hauberk, Warblade, Cloak of Warding, Maelstrom, Stormcaller's Edge, Skullbasher, Titan's Heart, Mirror Shield, Aegis Cuirass, and Chrono Relic."],
    ["Combat Rules & Caps", "Capped combined dodge at 40% and damage reduction at 75%, set ranged damage block to 70%, scaled back Rogue Riposte, fixed Talent Tree tier 3 unlocks, and removed damage percentages from Army Tempers."],
    ["Free Waves, Traps & Smart Pathing", "Reinforcement waves unlock free with each castle tier, bounties scale by day, castle kills scale by player level, Snare traps target enemy heroes in a 1.5-tile area, units use full-map smart pathing around trees, buildings, and wall blockades, and empty fights auto-tiebreak."],
    ["Visuals & UX", "Removed the winter flash on load, added procedural Lv1/Lv2 tower shots, compact Fire Orb and per-orb hit VFX, slow Traitor Cam panning, and auto-return to Base Defences after placement."],
  ] },
  { id: "1.51", size: "large", title: "Live battles", sub: "Watch your war together at battle time.", items: [
    ["Watch together", "Choose Watch live, Watch replay, or Skip to scoreboard, see who else is viewing, pause, rewind, speed up to 4×, or leave at any point."],
    ["Live unit details & camera", "Tap any unit or castle to inspect stats, skills and items, or drag and zoom freely even while paused."],
    ["Hero ultimates", "Check any hero’s ultimate in a replay or watch your cast from the report and highlights."],
    ["Betrayals", "A dagger marks the victim in slow motion while you keep your camera on the fight."],
  ] },
  { id: "1.50", size: "large", title: "Alliance flags", sub: "Follow the banners to see who stands together.", items: [
    ["Matching flags", "Allied castles fly the same colour and symbol, with one matching banner beside each road."],
    ["Tree cover", "Small groves curve back toward the castles, leaving the road open between them."],
    ["Stone roads", "Tiled paths lead from the centre to every castle on grass and snow."],
  ] },
  { id: "1.49", size: "large", title: "Change sides before battle", sub: "Your alliance can change right up to lock.", items: [
    ["Leave immediately", "Leave and join a new alliance today, even with sealed orders, and your former allies get a heads-up."],
    ["Passing armies", "On the road, armies pass each other unless one is currently targeting the other or responding to an attack."],
    ["Keep an ally", "When you betray one ally in a trio, the other can accept your private invite without attacking or quietly ignore it."],
    ["Front plans", "Assault heads for your target’s closest unit, hero or castle. Hero Hunt moves on when each hero falls."],
  ] },
  { id: "1.48", size: "large", title: "Captain Slot & Spirit Wolves", sub: "Promote a field soldier to Captain with an item slot, plus redesigned Spirit Wolves", items: [
    ["Captain slot in Deploy", "The old guard assignment slot in Army → Deploy is now a Captain slot. Promote one non-engine field soldier for +30% health and damage plus one item slot."],
    ["Redesigned Spirit Wolves", "Shaman Spirit Wolves have new pixel-art idle, run, leap, and summon-howl animations tinted in their lord's colour."],
    ["Mobile notification icon", "Push notifications now display a crisp crossed-swords badge in the phone status bar."],
  ] },
  { id: "1.47", size: "large", title: "Betrayal Overhaul", sub: "Immediate stealth-escort betrayals, Hero vs Base choice, and cast-out alliances", items: [
    ["Immediate betrayal", "Activation conditions are gone: betrayal starts immediately from battle start, locks your first target slot(s) until betrayed allies fall, and sends your Front army alongside your hero with peel-off decoys."],
    ["Betray Base or Betray Hero", "Choose Betray Base on one or both allies (exact 50% castle max HP pure damage) or Betray Hero on one ally for an ambush dealing exact 50% hero max HP pure damage before hunting their hero and castle."],
    ["Cast out & Traitor badge", "Revealing a betrayal casts only the traitor out of the alliance while the remaining two stay allied, and brands betrayers with a crimson TRAITOR badge for the rest of the war."],
  ] },
  { id: "1.46", size: "large", title: "War profile", sub: "Give your hero new lines during a war", items: [
    ["Edit your taunts", "Open Menu → Current war → War profile to preview your victory and elimination lines."],
    ["Keep your orders sealed", "Save before the next battle locks to use your new lines without reopening orders."],
    ["Design your banner", "Mini shields show each pattern and emblem in your colours, with a gold tick on your picks."],
  ] },
  { id: "1.45", size: "large", title: "Alliance Notice Board & Tougher Siege Engines", sub: "Coordinate with allies, rehearse together, and push harder with siege", items: [
    ["Alliance Notice Board", "Allied lords now have a private Board tab inside Alliances to post coordination notes and share sanitized battle plans for Rehearse (betrayals, bids, and bets stay secret)."],
    ["Tougher Siege Engines", "Battering Rams (1500 HP), Powder Carts (1500 HP), and Catapults (900 HP) are significantly sturdier so siege pushes can reach enemy keeps."],
    ["Pure Healer Clerics", "Clerics now focus exclusively on healing injured allies and following your army, and never attack enemies."],
    ["Alliance Victory Podium", "Shared alliance victories now showcase the winning lord in the centre with allied heroes flanking on the left and right."],
  ] },
  { id: "1.44", size: "large", title: "War menus and deployment", sub: "Find your war and prepare your army", items: [
    ["One menu", "Open your current war for players, invites and host controls, or use Your wars to switch groups."],
    ["Review the start", "Hosts can check the roster and saved battle time before closing registration."],
    ["Deploy your army", "Move soldiers between the field and reserve, buy waves and set their arrival in Army → Deploy."],
    ["Check tonight’s orders", "Open an editor from Seal and return to the review when you’re done."],
  ] },
  { id: "1.43", size: "large", title: "Orders, combat and battle reports", sub: "More reliable wars from the first seal to the final replay", items: [
    ["Sealed means saved", "Your orders show as sealed once the server confirms them, even when the host changes the schedule."],
    ["One battle at a time", "Missing a day keeps your army orders without repeating a wager, ritual or ultimate."],
    ["Combat fixes", "Fire Towers get their siege bonus, Warrior taunts draw attacks and each Rapier drops separately."],
    ["Clearer results", "Reports show settled gold and combat stats, and war highlights can find the best clips without replaying seven battles."],
    ["Practice history", "Practice standings follow the battles you fought and replays use the original orders."],
  ] },
  { id: "1.42", size: "large", title: "Combat, Alliances & Map Overhaul", sub: "Key battle AI, alliance, map, and timing improvements", items: [
    ["Persistent alliances & allied routing", "Fallen castles' armies stay allied, heroes defend nearby allies under attack, and armies march directly through allied flanks when faster."],
    ["Tighter defence & smarter siege", "Guard heroes keep a tighter 4.5-tile leash, armies retreat to defend attacked castles, and sieging units fight back against defenders."],
    ["Symmetric maps & open Divine Rapier", "Castle placements and tree blockades are now balanced across player counts, and Divine Rapier is no longer limited to one buyer."],
    ["On-time battles & smoother day rollover", "Battles now resolve right on the hour, and your device waits to roll over to the next day until you close the scoreboard."],
  ] },
  { id: "1.41", size: "large", title: "Santa Has Come to Town", sub: "Seasonal winter map, decorated trees, hero hats, and Santa on the Hill", items: [
    ["Santa on the Hill", "Armoured Santa now guards the central hill in every battle. Slay him for an escalating gold bounty (60 + 30 × day) and a free random hero item."],
    ["Winter battlefield & festive trees", "The map has switched to a snowy tabletop battlefield with snow-dusted Christmas trees, frosted stone roads, gentle snowfall, and Christmas hats on every hero."],
  ] },
  { id: "1.40", size: "large", title: "What's new in v1.40", sub: "Mid-war seat expansion and friend bot takeover", items: [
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
function newsDue() { try { const r = latestMajorRelease(); if (!r || !S || S.lobbyPrep || localStorage.getItem(NEWS_SEEN) === r.id) return false; if (r.id === "1.41" && typeof santaNow === "function" && !santaNow()) return false; return true; } catch (e) { return false; } }
function newsSheet() {
  const r = latestMajorRelease() || RELEASES[0];
  return head(null, r.title, r.sub) + `<div class="body"><ul class="newslist">${r.items.map(([t, d]) => `<li><span class="ni" aria-hidden="true"></span><span><b>${esc(t)}</b><br><small>${esc(d)}</small></span></li>`).join("")}</ul>
    <div class="row"><button class="btn wax" data-act="close">Got it</button><button class="btn small" data-act="open" data-v="patch">Full patch notes</button></div></div>`;
}

// One-time seasonal announcement popup when Santa arrives on the central hill
const SANTA_EVENT_SEEN = "ds.santaevent.seen.v1";
// Admin-managed custom announcements (created in Admin Portal -> Notifications)
const ANN_SEEN = "ds.ann.seen.v1";
const ANN_CAT_LABEL = { announcement: "Announcement", patch: "Patch Notes", event: "Event", maintenance: "Notice" };
const ANN_CAT_CLS = { announcement: "ok", patch: "host", event: "pend", maintenance: "left" };
const annSeenKey = a => (a && a.id ? `${a.id}:${a.rev || 1}` : "");
function annSeenList() { try { const a = JSON.parse(localStorage.getItem(ANN_SEEN) || "[]"); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function markCustomAnnSeen(id) {
  if (!id) return;
  try {
    const a = ((window.DS && DS.announcements) || []).find(x => x.id === id);
    const key = a ? annSeenKey(a) : id;
    const list = annSeenList();
    if (!list.includes(key)) list.push(key);
    if (!list.includes(id)) list.push(id);
    localStorage.setItem(ANN_SEEN, JSON.stringify(list.slice(-150)));
  } catch (e) {}
}
function customAnnDue() {
  try {
    const list = (window.DS && Array.isArray(DS.announcements)) ? DS.announcements : [];
    if (!list.length || !S || S.lobbyPrep || (typeof inLobby === "function" && inLobby()) || (typeof noWarBoard === "function" && noWarBoard())) return null;
    if (typeof isLive === "function" && isLive() && !LIVE.stateLoaded) return null;
    const seen = new Set(annSeenList()), now = Date.now();
    const next = list.find(a => a && a.id && a.active && a.showPopup !== false && (!a.expiresAt || a.expiresAt > now) && !seen.has(annSeenKey(a)) && !(a.rev <= 1 && seen.has(a.id)));
    return next ? next.id : null;
  } catch (e) { return null; }
}
function formatAnnBody(text) {
  const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
  let out = "", inList = false;
  const closeList = () => { if (inList) { out += "</ul>"; inList = false; } };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) { closeList(); continue; }
    const m = line.match(/^(?:[-•*])\s+(.*)$/);
    if (m) {
      if (!inList) { out += `<ul class="notes ann-list">`; inList = true; }
      out += `<li>${esc(m[1])}</li>`;
    } else {
      closeList();
      out += `<p class="ann-p">${esc(line)}</p>`;
    }
  }
  closeList();
  return out;
}
function customAnnSheet(idOrDraft) {
  const isDraft = idOrDraft && typeof idOrDraft === "object";
  const a = isDraft ? idOrDraft : ((window.DS && DS.announcements) || []).find(x => x.id === idOrDraft) || ((window.DS && DS.admin && DS.admin.anns) || []).find(x => x.id === idOrDraft);
  if (!a) return head(null, "Announcement", "") + `<div class="body"><p class="muted">Announcement not found.</p><div class="row"><button class="btn wax" data-act="close">Close</button></div></div>`;
  const imgHTML = a.image ? `<div class="ann-banner"><img alt="" src="${esc(a.image)}"></div>` : "";
  const cat = ANN_CAT_LABEL[a.category] || "Announcement";
  const isPrev = isDraft || (sheet && sheet.preview);
  const ctaBtn = !isPrev && a.ctaTarget ? `<button class="btn wood" data-act="anncta" data-v="${esc(a.ctaTarget)}" data-k="${esc(a.id || "")}">${esc(a.ctaLabel || "Check it out")}</button>` : "";
  const btn = isPrev
    ? `<button class="btn wax" data-act="admtab" data-v="notifs">← Back to Notification Manager</button>`
    : `${ctaBtn}<button class="btn wax" data-act="close">Got it</button>`;
  return head(null, a.title || "Announcement", a.sub || `Daily Siege · ${cat}`) + `<div class="body ann-body">
    ${imgHTML}
    <div class="ann-text">${formatAnnBody(a.body)}</div>
    <div class="row">${btn}</div>
  </div>`;
}
function markSantaEventSeen() { try { localStorage.setItem(SANTA_EVENT_SEEN, "1"); const r = latestMajorRelease(); if (r && r.id === "1.41") markNewsSeen(); } catch (e) {} }
function santaEventDue() {
  try {
    if (typeof santaNow === "function" ? !santaNow() : (typeof SANTA_BOSS === "undefined" || !SANTA_BOSS)) return false;
    if (!S || S.lobbyPrep || (typeof inLobby === "function" && inLobby()) || (typeof noWarBoard === "function" && noWarBoard())) return false;
    if (typeof isLive === "function" && isLive() && !LIVE.stateLoaded) return false;
    return !localStorage.getItem(SANTA_EVENT_SEEN);
  } catch (e) { return false; }
}
function santaEventSheet() {
  return head(null, "Santa Has Come to Town!", "Seasonal event · Neutral boss on the central hill") + `<div class="body santa-ev-body">
    <div class="santa-ev-banner"><img alt="Armoured Santa running across the snowy battlefield chased by shamans, warriors, and a mage" src="icons/ui/santa_event.jpg"></div>
    <p class="santa-ev-lead"><b>Santa has come to town!</b> Snow has blanketed the realm and an armoured Santa Claus has claimed the central hill with a sack full of treasure.</p>
    <div class="sec tight">
      <h3>How it works</h3>
      <ul class="notes">
        <li><b>Neutral boss on the hill:</b> Santa guards the centre every battle with his candy-cane staff and chilling gift blast, scaling up from Day 1 to Day 7.</li>
        <li><b>Bounty &amp; free item:</b> The lord who lands the killing blow earns <b>60 + 30 × day gold</b> (90g–270g) plus a free random hero item (Tier 1–3 by day, or its gold value if full).</li>
      </ul>
    </div>
    <div class="row" style="justify-content:center;gap:8px">
      <button class="btn wax" data-act="santafocus">Inspect Santa</button>
      <button class="btn small" data-act="close">Got it</button>
    </div>
  </div>`;
}

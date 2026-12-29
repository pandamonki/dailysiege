// Hero classes, their abilities, base stats, cooldowns and damage types

// ================= game data =================
const CLASSES = {
  warrior: { name: "Warrior", role: "Frontline tank", trait: "Holds the front line with the most health and the strongest armour of any hero.", abilities: [
    { key: "a1", name: "Cleave", desc: "Hits all nearby enemies.", choice: [["Bleed", "Cleave leaves a 3s bleed"], ["Wide Arc", "Bigger cleave radius"]] },
    { key: "a2", name: "Shield Wall", desc: "Reduces damage taken for 4s.", choice: [["Reflect", "Returns 20% of blocked damage"], ["Bulwark", "Also shields adjacent allies"]] },
    { key: "a3", name: "War Cry", desc: "Nearby units attack harder.", choice: [["Fear", "Enemies flee for 1s"], ["Second Wind", "Also heals your units a little"]] } ],
    ult: { name: "Last Stand", desc: "Once per fight: cannot die for 6+ seconds, heals 40% and stuns and blasts everything around you." } },
  mage: { name: "Mage", role: "Area damage", trait: "Blasts groups of enemies from a distance. Low health makes close combat dangerous.", abilities: [
    { key: "a1", name: "Fireball", desc: "Strong single-target blast.", choice: [["Burn", "Leaves damage over time"], ["Explosion", "Splashes nearby enemies"]] },
    { key: "a2", name: "Frost Nova", desc: "Slows enemies around you.", choice: [["Deep Freeze", "Roots for 1s"], ["Shatter", "Frozen enemies take +25%"]] },
    { key: "a3", name: "Blink", desc: "Short teleport.", choice: [["Escape", "Blinks away when HP drops low"], ["Ambush", "Next Fireball after Blink crits"]] } ],
    ult: { name: "Meteor", desc: "Once per fight: a vast meteor wipes out most soldiers in its blast and cripples heroes." } },
  archer: { name: "Archer", role: "Ranged kiter", trait: "Fires from the longest range of any hero and can step away from melee attackers.", abilities: [
    { key: "a1", name: "Piercing Shot", desc: "Hits every enemy in a line.", choice: [["Armour Break", "Targets take +15% damage"], ["Ricochet", "Bounces to one more target"]] },
    { key: "a2", name: "Volley", desc: "Spreads damage over an area.", choice: [["Fire Arrows", "Area keeps burning"], ["Barrage", "Fires twice"]] },
    { key: "a3", name: "Evasion", desc: "Chance to dodge attacks.", choice: [["Counter", "Dodges trigger a free shot"], ["Kite", "Steps back after dodging"]] } ],
    ult: { name: "Rain of Arrows", desc: "Once per fight: a huge storm of arrows shreds everything in a wide area." } },
  shaman: { name: "Shaman", role: "Hybrid caster", trait: "Heals wounded allies and can learn Chain Lightning or Spirit Leech.", abilities: [
    { key: "a1", name: "Healing Totem", desc: "Heals nearby allies over time.", choice: [["Ward", "Totem also blocks one hit"], ["Spring", "Bigger heal, shorter life"]] },
    { key: "a2", name: "Lightning Bolt", desc: "Chains between enemies.", choice: [["Overload", "More chain jumps"], ["Stun", "First target stunned 1s"]] },
    { key: "a3", name: "Bloodlust", desc: "Your units attack faster.", choice: [["Frenzy", "Bigger speed boost"], ["Lifesteal", "Units heal on hit"]] } ],
    ult: { name: "Spirit Wolves", desc: "Once per fight: stuns foes and summons 3-4 powerful wolves." } },
  rogue: { name: "Rogue", role: "Hit and run", trait: "Fast assassin who can learn stealth or poison. Heals for 12% of the health enemies lose to your hits, or 25.8% with Vampiric Fang.", abilities: [
    { key: "a1", name: "Backstab", desc: "Big damage from behind.", choice: [["Execute", "Bonus against low-HP targets"], ["Cripple", "Target is slowed"]] },
    { key: "a2", name: "Smoke Bomb", desc: "Enemies lose track of you.", choice: [["Vanish", "Untargetable for 2s"], ["Choke", "Smoke also silences"]] },
    { key: "a3", name: "Poison Blade", desc: "Damage over time on hit.", choice: [["Venom", "Poison stacks"], ["Weaken", "Poisoned enemies deal less"]] } ],
    ult: { name: "Assassinate", desc: "Once per fight: teleports to a hero, delivers a massive strike and slashes all nearby." } },
  paladin: { name: "Paladin", role: "Holy aura bruiser", trait: "Frontline holy champion projecting protective auras, blessed hammers, and radiant fire.", abilities: [
    { key: "a1", name: "Holy Light", desc: "Heals a wounded ally or smites a nearby foe.", choice: [["Radiance", "Stronger heal"], ["Smite", "Stronger damage"]] },
    { key: "a2", name: "Blessed Hammer", desc: "Spinning golden hammers damage nearby enemies.", choice: [["Spiral", "Wider orbit"], ["Zeal", "Faster swings"]] },
    { key: "a3", name: "Blessing", desc: "Shields a wounded ally.", choice: [["Aegis", "Bigger shield"], ["Retribution", "Reflects damage"]] } ],
    ult: { name: "Judgment", desc: "Calls down holy fire, a giant golden hammer, or a protective sanctuary dome." } },
  necromancer: { name: "Necromancer", role: "Dark summoner", trait: "Ranged dark caster who raises fallen soldiers into skeletons, unleashes spirits, and can transform into a hulking zombie.", abilities: [
    { key: "a1", name: "Soul Harvest", desc: "Necrotic bolt that raises a skeleton from weak foes.", choice: [["Legion", "Stronger skeletons"], ["Siphon", "Heals on cast"]] },
    { key: "a2", name: "Wailing Banshee", desc: "Piercing spirit wave that silences enemies.", choice: [["Curse", "Foes take more damage"], ["Decrepify", "Slows enemies"]] },
    { key: "a3", name: "Plague Cloud", desc: "Toxic miasma that rots nearby enemies.", choice: [["Rot", "Spreads on death"], ["Bone", "Grants bone shield"]] } ],
    ult: { name: "Army of the Damned", desc: "Resurrects an undead army, summons spirits, or transforms into a Plague Zombie." } },
};
const CORE_CLASSES = ["warrior", "mage", "archer", "shaman", "rogue"];
function enabledClasses(dayKey) {
  const out = CORE_CLASSES.slice();
  const d = dayKey !== undefined ? dayKey : (typeof currentEventDay === "function" ? currentEventDay() : "");
  if (typeof anyEventFeatureActive === "function") {
    if (anyEventFeatureActive("allowPaladin", d)) out.push("paladin");
    if (anyEventFeatureActive("allowNecromancer", d)) out.push("necromancer");
  }
  return out;
}

const CHAMP = {
  warrior:     { hp: 710, atk: 28, range: 1.1, as: 1.0, spd: 1.7, armor: .25 },
  mage:        { hp: 410, atk: 28, range: 2, as: 1.2, spd: 1.5, armor: 0, shot: "#ff8a2a" },
  archer:      { hp: 540, atk: 24, range: 2.5, as: .9, spd: 1.8, armor: .05, shot: "#f1e6c0" },
  shaman:      { hp: 500, atk: 22, range: 1.6, as: 1.1, spd: 1.6, armor: .18, shot: "#8fd3ff" },
  rogue:       { hp: 490, atk: 33, range: 1.1, as: .8, spd: 2.0, armor: .05 },
  paladin:     { hp: 640, atk: 26, range: 1.1, as: 1.05, spd: 1.65, armor: .22 },
  necromancer: { hp: 510, atk: 28, range: 2.2, as: 1.15, spd: 1.55, armor: .08, shot: "#68e882" },
};

const PASSIVE = { archer: "a3", rogue: "a3" };
const COOLDOWN = {
  warrior: { a1: 6, a2: 14, a3: 16, ult: 60 }, mage: { a1: 5, a2: 10, a3: 12, ult: 45 }, archer: { a1: 7, a2: 9, a3: 0, ult: 45 },
  shaman: { a1: 14, a2: 7, a3: 18, ult: 50 }, rogue: { a1: 6, a2: 14, a3: 0, ult: 40 },
  paladin: { a1: 10, a2: 9, a3: 14, ult: 50 }, necromancer: { a1: 10, a2: 12, a3: 11, ult: 50 },
};

const CLASS_TYPES = { warrior: ["blade", "heavy"], mage: ["magic", "light"], archer: ["pierce", "light"], shaman: ["magic", "medium"], rogue: ["precision", "medium"], paladin: ["blade", "heavy"], necromancer: ["magic", "light"] };

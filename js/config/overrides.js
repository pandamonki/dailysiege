// Deterministic live balance override registry.
// Pure data & getters/setters only: no DOM, Date, Math.random, or non-deterministic Math.*.
// Captures baseline defaults at script load so applyBalanceOverrides(null) always restores exact defaults.

const BALANCE_FIELDS = [];
const BALANCE_FIELD_MAP = {};
let ACTIVE_BALANCE_OVERRIDES = {};

(function buildBalanceSchema() {
  const add = (key, cat, group, groupLabel, label, min, max, step, get, set, meta) => {
    const f = { key, cat, group, groupLabel, label, min, max, step, get, set, def: get(), ...(meta || {}) };
    BALANCE_FIELDS.push(f);
    BALANCE_FIELD_MAP[key] = f;
  };
  const prop = (obj, k) => [() => obj[k], v => { obj[k] = v; }];

  // ---- 1. Units & Towers ----
  Object.keys(UNITS).forEach(k => {
    const u = UNITS[k];
    if (u.merc) return;
    const sim = UNIT_SIM[k] || {};
    const grp = "unit_" + k, lbl = u.name || k;
    const isTower = !!u.tower;
    if (!isTower || k === "tower") {
      add(`UNITS.${k}.cost`, "units", grp, lbl, "Cost (gold)", 0, 5000, 10, ...prop(u, "cost"));
    }
    add(`UNITS.${k}.hp`, "units", grp, lbl, "Health", 10, 20000, 10, ...prop(u, "hp"));
    add(`UNITS.${k}.atk`, "units", grp, lbl, "Attack", 0, 5000, 1, ...prop(u, "atk"));
    if (sim.range != null) add(`UNIT_SIM.${k}.range`, "units", grp, lbl, "Range (tiles)", 0.5, 10, 0.1, ...prop(sim, "range"));
    if (sim.as != null) add(`UNIT_SIM.${k}.as`, "units", grp, lbl, "Attack interval (s)", 0.2, 10, 0.05, ...prop(sim, "as"));
    if (!isTower && sim.spd != null) add(`UNIT_SIM.${k}.spd`, "units", grp, lbl, "Move speed", 0, 6, 0.05, ...prop(sim, "spd"));
    if (sim.armor != null) add(`UNIT_SIM.${k}.armor`, "units", grp, lbl, "Armour (0-0.9)", 0, 0.9, 0.05, ...prop(sim, "armor"));
    if (sim.heal != null) add(`UNIT_SIM.${k}.heal`, "units", grp, lbl, "Heal per pulse", 0, 500, 5, ...prop(sim, "heal"));
    if (sim.splash != null) add(`UNIT_SIM.${k}.splash`, "units", grp, lbl, "Splash ratio", 0, 2, 0.05, ...prop(sim, "splash"));
    if (sim.vsEngine != null) add(`UNIT_SIM.${k}.vsEngine`, "units", grp, lbl, "Siege engine multiplier", 1, 10, 0.5, ...prop(sim, "vsEngine"));
    if (!isTower && UNIT_TIER[k] != null) {
      add(`UNIT_TIER.${k}`, "units", grp, lbl, "Castle tier unlock", 1, 3, 1, () => UNIT_TIER[k], v => { UNIT_TIER[k] = Math.round(v); });
    }
    const up = UNIT_UPGRADES[k];
    if (up) {
      add(`UNIT_UPGRADES.${k}.t1.cost`, "units", grp, lbl, `T1 ${up.t1.name} cost`, 0, 5000, 10, ...prop(up.t1, "cost"));
      add(`UNIT_UPGRADES.${k}.t1.tier`, "units", grp, lbl, `T1 ${up.t1.name} tier`, 1, 3, 1, () => up.t1.tier, v => { up.t1.tier = Math.round(v); });
      add(`UNIT_UPGRADES.${k}.t2.cost`, "units", grp, lbl, `T2 ${up.t2.name} cost`, 0, 5000, 10, ...prop(up.t2, "cost"));
      add(`UNIT_UPGRADES.${k}.t2.tier`, "units", grp, lbl, `T2 ${up.t2.name} tier`, 1, 3, 1, () => up.t2.tier, v => { up.t2.tier = Math.round(v); });
    }
  });
  add("TOWER_UP.tower.cost", "units", "unit_tower", "Archer Tower Lv1", "Upgrade to Lv2 cost", 0, 5000, 10, ...prop(TOWER_UP.tower, "cost"));
  add("TOWER_UP.tower2.cost", "units", "unit_tower2", "Archer Tower Lv2", "Upgrade to Lv3 cost", 0, 5000, 10, ...prop(TOWER_UP.tower2, "cost"));

  // ---- 2. Heroes & Skill Trees ----
  add("HERO.HP_STEP_V4", "heroes", "hero_global", "Hero Levelling", "HP growth / level", 0, 0.5, 0.01, () => HP_STEP_V4, v => { HP_STEP_V4 = v; });
  add("HERO.ATK_STEP_V4", "heroes", "hero_global", "Hero Levelling", "ATK growth / level", 0, 0.5, 0.01, () => ATK_STEP_V4, v => { ATK_STEP_V4 = v; });
  add("HERO.MAX_HERO_LVL_V4", "heroes", "hero_global", "Hero Levelling", "Max hero level", 5, 50, 1, () => MAX_HERO_LVL_V4, v => { MAX_HERO_LVL_V4 = Math.round(v); });
  add("HERO.TREE_ULT_LVL", "heroes", "hero_global", "Hero Levelling", "Ultimate unlock level", 1, 30, 1, () => TREE_ULT_LVL, v => { TREE_ULT_LVL = Math.round(v); });
  add("HERO.XP_PER_LVL", "heroes", "hero_global", "Hero Levelling", "XP required per level", 20, 1000, 10, () => XP_V2[0], v => { XP_V2[0] = Math.round(v); });
  add("HERO.MIN_GAIN_V2", "heroes", "hero_global", "Hero Levelling", "Min levels gained / battle", 0, 10, 1, () => MIN_GAIN_V2, v => { MIN_GAIN_V2 = Math.round(v); });
  add("HERO.XP_CAP_V2", "heroes", "hero_global", "Hero Levelling", "Max levels gained / battle", 1, 15, 1, () => XP_CAP_V2, v => { XP_CAP_V2 = Math.round(v); });

  Object.keys(CHAMP_V3).forEach(cls => {
    const cName = (CLASSES[cls] && CLASSES[cls].name) || cls;
    const grp = "hero_" + cls;
    const stat = (k, label, min, max, step) => {
      const get = () => (CHAMP_V5[cls] && CHAMP_V5[cls][k] != null ? CHAMP_V5[cls][k] : CHAMP_V3[cls][k]);
      const set = v => { CHAMP_V3[cls][k] = v; if (CHAMP_V5[cls] && CHAMP_V5[cls][k] != null) CHAMP_V5[cls][k] = v; };
      add(`CHAMP.${cls}.${k}`, "heroes", grp, cName + " (Base Stats)", label, min, max, step, get, set, { cls });
    };
    stat("hp", "Base Health", 100, 5000, 10);
    stat("atk", "Base Attack", 5, 500, 1);
    stat("armor", "Armour (0-0.9)", 0, 0.9, 0.02);
    stat("mres", "Spell Resist (0-0.9)", 0, 0.9, 0.02);
    stat("range", "Range (tiles)", 0.5, 6, 0.1);
    stat("as", "Attack interval (s)", 0.2, 5, 0.05);
    stat("spd", "Move speed", 0.5, 5, 0.05);

    const addNodeFields = (node, bi, ni, branchLabel) => {
      const arr = node.w5 || node.w || node.v || [];
      const nGrp = `tree_${cls}_${bi}`;
      if (node.cd > 0) {
        add(`TREE.${cls}.${bi}.${ni}.cd`, "heroes", nGrp, `${cName} · ${branchLabel}`, `${node.name} — Cooldown (s)`, 1, 240, 0.5, ...prop(node, "cd"), { cls, bi, ni, nodeName: node.name });
      }
      arr.forEach((vals, vi) => {
        if (!Array.isArray(vals)) return;
        vals.forEach((_, ri) => {
          const get = () => (node.w5 || node.w || node.v)[vi][ri];
          const set = v => {
            if (node.w5 && node.w5[vi]) node.w5[vi][ri] = v;
            else if (node.w && node.w[vi]) node.w[vi][ri] = v;
            else if (node.v && node.v[vi]) node.v[vi][ri] = v;
          };
          const vTag = arr.length > 1 ? ` Val ${vi + 1}` : "";
          add(`TREE.${cls}.${bi}.${ni}.v${vi}.r${ri}`, "heroes", nGrp, `${cName} · ${branchLabel}`, `${node.name}${vTag} R${ri + 1}`, 0, 2000, 0.5, get, set, { cls, bi, ni, vi, ri, nodeName: node.name });
        });
      });
    };
    if (BASE_NODE[cls]) addNodeFields(BASE_NODE[cls], BASE_BI, 0, "Base Skill");
    (TREES[cls] || []).forEach((tr, bi) => tr.nodes.forEach((n, ni) => addNodeFields(n, bi, ni, tr.name)));
  });

  // T3b side talents & T4 ultimates (attached to their exact tree nodes in the visual skill tree editor)
  const sfx = (cls, bi, ni, key, label, min, max, step, round = false) => {
    const tr = TREES[cls][bi], node = tr.nodes[ni], cName = (CLASSES[cls] && CLASSES[cls].name) || cls;
    const get = () => SKILL_FX[key], set = v => { SKILL_FX[key] = round ? Math.round(v) : v; };
    add(`SKILL_FX.${key}`, "heroes", `tree_${cls}_${bi}`, `${cName} · ${tr.name}`, `${node.name} — ${label}`, min, max, step, get, set, { cls, bi, ni, nodeName: node.name });
  };
  const sfxObj = (cls, bi, ni, fullKey, obj, propKey, label, min, max, step) => {
    const tr = TREES[cls][bi], node = tr.nodes[ni], cName = (CLASSES[cls] && CLASSES[cls].name) || cls;
    add(fullKey, "heroes", `tree_${cls}_${bi}`, `${cName} · ${tr.name}`, `${node.name} — ${label}`, min, max, step, ...prop(obj, propKey), { cls, bi, ni, nodeName: node.name });
  };
  // Warrior T3b & Ultimates
  sfx("warrior", 0, 4, "bulwarkReflect", "Melee reflect (0-1)", 0, 1, 0.01);
  sfx("warrior", 0, 5, "fortressDur", "Duration (s)", 1, 30, 0.5);
  sfx("warrior", 0, 5, "fortressR", "Dome radius (tiles)", 0.5, 8, 0.1);
  sfx("warrior", 0, 5, "fortressRangedCut", "Ranged damage cut (0-0.95)", 0, 0.95, 0.05);
  sfx("warrior", 0, 5, "fortressHealPct", "Heal / sec (% max HP, 0-0.3)", 0, 0.3, 0.005);
  sfx("warrior", 1, 4, "unstopCc", "Slow/root reduction (0-0.9)", 0, 0.9, 0.05);
  sfx("warrior", 1, 4, "unstopHp", "Low HP threshold (0-1)", 0.05, 0.9, 0.05);
  sfx("warrior", 1, 4, "unstopDmg", "Low HP bonus damage (0-1)", 0, 1, 0.05);
  sfxObj("warrior", 1, 5, "AVATAR_V5.dur", AVATAR_V5, "dur", "Duration (s)", 1, 20, 0.5);
  sfxObj("warrior", 1, 5, "AVATAR_V5.splash", AVATAR_V5, "splash", "Splash ratio (0-2)", 0, 2, 0.05);
  sfx("warrior", 1, 5, "avatarAs", "Attack speed bonus (0-2)", 0, 2, 0.05);
  sfx("warrior", 2, 4, "fearR", "Stun radius (tiles)", 0.5, 6, 0.1);
  sfx("warrior", 2, 4, "fearStun", "Stun duration (s)", 0.1, 5, 0.1);
  sfx("warrior", 2, 5, "rallyDur", "Duration (s)", 1, 25, 0.5);
  sfx("warrior", 2, 5, "rallyMs", "Move speed bonus (0-2)", 0, 2, 0.05);
  sfx("warrior", 2, 5, "rallyAtk", "Attack bonus (0-2)", 0, 2, 0.05);
  sfx("warrior", 2, 5, "rallyStun", "First-strike stun (s)", 0, 4, 0.1);
  // Shaman T3b & Ultimates
  sfx("shaman", 0, 4, "overloadJumps", "Extra chain targets", 0, 8, 1, true);
  sfx("shaman", 0, 5, "stormDur", "Duration (s)", 1, 20, 0.5);
  sfx("shaman", 0, 5, "stormR", "Storm radius (tiles)", 0.5, 8, 0.1);
  sfx("shaman", 0, 5, "stormDps", "Base DPS", 0, 500, 5);
  sfx("shaman", 0, 5, "stormAtk", "Attack scaling", 0, 3, 0.05);
  sfx("shaman", 0, 5, "stormAsDown", "Attack slow (0-0.9)", 0, 0.9, 0.05);
  sfx("shaman", 1, 4, "springMul", "Totem heal multiplier", 1, 4, 0.1);
  sfx("shaman", 1, 5, "titanDur", "Duration (s)", 1, 25, 0.5);
  sfx("shaman", 1, 5, "titanHpMul", "Relic HP mult (× hero HP)", 0.5, 10, 0.1);
  sfx("shaman", 1, 5, "titanSoak", "Ally damage soak (0-0.9)", 0, 0.9, 0.05);
  sfx("shaman", 1, 5, "titanPulse", "Stun pulse interval (s)", 0.5, 10, 0.25);
  sfx("shaman", 2, 4, "bloodPactR", "Aura radius (tiles)", 0.5, 8, 0.25);
  sfx("shaman", 2, 4, "bloodPactLs", "Soldier lifesteal (0-1)", 0, 1, 0.01);
  sfx("shaman", 2, 5, "wolfStun", "Cast stun duration (s)", 0, 5, 0.1);
  sfx("shaman", 2, 5, "wolfHp", "Wolf HP", 50, 5000, 10);
  sfx("shaman", 2, 5, "wolfAtk", "Wolf attack", 5, 500, 2);
  sfx("shaman", 2, 5, "wolfDur", "Wolf duration (s)", 5, 90, 1);
  sfx("shaman", 2, 5, "wolfHeal", "Owner heal from wolf hits (0-1)", 0, 1, 0.01);
  // Rogue T3b & Ultimates
  sfx("rogue", 0, 4, "cheapSil", "Silence duration (s)", 0, 6, 0.1);
  sfx("rogue", 0, 4, "cheapVuln", "Extra damage taken (0-1)", 0, 1, 0.02);
  sfx("rogue", 0, 4, "cheapVulnDur", "Debuff duration (s)", 0.5, 12, 0.25);
  sfx("rogue", 0, 5, "sdanceDur", "Duration (s)", 1, 15, 0.5);
  sfx("rogue", 0, 5, "sdanceStrikes", "Number of strikes", 1, 15, 1, true);
  sfx("rogue", 0, 5, "sdanceMul", "Ambush damage ratio", 0.1, 3, 0.05);
  sfx("rogue", 1, 4, "weakenStacks", "Poison stacks required", 1, 10, 1, true);
  sfx("rogue", 1, 5, "cloudDur", "Duration (s)", 1, 20, 0.5);
  sfx("rogue", 1, 5, "cloudR", "Cloud radius (tiles)", 0.5, 6, 0.1);
  sfx("rogue", 1, 5, "cloudDps", "Base DPS", 0, 400, 5);
  sfx("rogue", 1, 5, "cloudAtk", "Attack scaling", 0, 3, 0.05);
  sfx("rogue", 1, 5, "cloudBlind", "Blind miss chance (0-0.9)", 0, 0.9, 0.05);
  sfx("rogue", 2, 4, "rollHp", "Trigger HP ratio (0-1)", 0.05, 0.9, 0.05);
  sfx("rogue", 2, 4, "rollDur", "Vanish duration (s)", 0.2, 6, 0.1);
  sfx("rogue", 2, 4, "rollR", "Step-back distance (tiles)", 0.2, 5, 0.1);
  sfx("rogue", 2, 5, "bfuryDur", "Duration (s)", 1, 15, 0.5);
  sfx("rogue", 2, 5, "bfuryStrikes", "Number of strikes", 1, 20, 1, true);
  sfx("rogue", 2, 5, "bfuryAtkMul", "Attack mult per strike", 0.2, 5, 0.05);
  // Mage T3b & Ultimates
  sfx("mage", 0, 4, "pyroMul", "Centre hero damage mult", 1, 4, 0.05);
  sfx("mage", 0, 5, "meteorR", "Impact radius (tiles)", 0.5, 8, 0.1);
  sfx("mage", 0, 5, "meteorDmg", "Base impact damage", 50, 3000, 25);
  sfx("mage", 0, 5, "meteorAtk", "Attack scaling", 0, 10, 0.25);
  sfx("mage", 0, 5, "meteorCastle", "Castle damage", 50, 3000, 25);
  sfx("mage", 0, 5, "meteorStun", "Stun duration (s)", 0, 6, 0.1);
  sfx("mage", 0, 5, "meteorBurnDps", "Burning ground DPS", 0, 300, 5);
  sfx("mage", 0, 5, "meteorBurnDur", "Burning ground duration (s)", 1, 20, 0.5);
  sfx("mage", 1, 4, "coldSnapHp", "Trigger HP ratio (0-1)", 0.05, 0.9, 0.05);
  sfx("mage", 1, 5, "blizzDur", "Duration (s)", 1, 20, 0.5);
  sfx("mage", 1, 5, "blizzR", "Blizzard radius (tiles)", 0.5, 8, 0.1);
  sfx("mage", 1, 5, "blizzDps", "Base DPS", 0, 400, 5);
  sfx("mage", 1, 5, "blizzAtk", "Attack scaling", 0, 3, 0.05);
  sfx("mage", 1, 5, "blizzSlow", "Move slow (0-0.9)", 0, 0.9, 0.05);
  sfx("mage", 1, 5, "blizzAsDown", "Attack slow (0-0.9)", 0, 0.9, 0.05);
  sfx("mage", 2, 4, "siphonAtk", "Siphon attack mult", 0.1, 3, 0.05);
  sfx("mage", 2, 4, "siphonFreeze", "CD freeze duration (s)", 0, 6, 0.1);
  sfx("mage", 2, 4, "siphonAs", "Ally attack speed buff (0-1)", 0, 1, 0.05);
  sfx("mage", 2, 4, "siphonDur", "Ally buff duration (s)", 0.5, 12, 0.25);
  sfx("mage", 2, 5, "warpDur", "Duration (s)", 1, 20, 0.5);
  sfx("mage", 2, 5, "warpR", "Zone radius (tiles)", 1, 10, 0.25);
  sfx("mage", 2, 5, "warpBuf", "Ally speed & attack buff (0-2)", 0, 2, 0.05);
  // Archer (Ranger) T3b & Ultimates
  sfx("archer", 0, 4, "barrageMul", "Second volley damage mult", 0.1, 2, 0.05);
  sfx("archer", 0, 5, "rainR", "Storm radius (tiles)", 0.5, 8, 0.1);
  sfx("archer", 0, 5, "rainWaves", "Number of arrow waves", 1, 30, 1, true);
  sfx("archer", 0, 5, "rainDmg", "Damage per wave", 10, 500, 2);
  sfx("archer", 0, 5, "rainAsDown", "Attack slow (0-0.9)", 0, 0.9, 0.05);
  sfx("archer", 1, 4, "quickHandsCut", "Spike Trap CD reduction (0-0.8)", 0, 0.8, 0.05);
  sfx("archer", 2, 4, "bountyMul", "Hero kill gold multiplier", 1, 4, 0.1);
  sfx("archer", 2, 5, "dragonDmg", "Base bolt damage", 50, 3000, 25);
  sfx("archer", 2, 5, "dragonAtk", "Attack scaling", 0, 15, 0.5);
  sfx("archer", 2, 5, "dragonExecMul", "Low-HP execute mult", 1, 4, 0.1);
  sfx("archer", 2, 5, "dragonCap", "Max target HP cap (0.1-1)", 0.1, 1, 0.05);
  sfx("archer", 2, 5, "dragonLineDmg", "Collateral line damage", 0, 1000, 10);
  // Paladin T3b & Ultimates
  sfx("paladin", 0, 4, "redempHeal", "Heal per nearby kill (0-0.25)", 0.01, 0.25, 0.01);
  sfx("paladin", 0, 5, "holyFireDur", "Duration (s)", 1, 15, 0.5);
  sfx("paladin", 0, 5, "holyFireR", "Radius (tiles)", 1, 8, 0.25);
  sfx("paladin", 0, 5, "holyFireDmg", "Base burn DPS", 5, 300, 5);
  sfx("paladin", 0, 5, "holyFireAtk", "Burn attack scaling", 0, 3, 0.05);
  sfx("paladin", 0, 5, "holyFireHeal", "Ally heal/s (0-0.25)", 0.01, 0.25, 0.01);
  sfx("paladin", 1, 4, "zealAs", "Attack speed bonus (0-1.5)", 0.05, 1.5, 0.05);
  sfx("paladin", 1, 4, "zealHits", "Empowered attacks", 1, 10, 1, true);
  sfx("paladin", 1, 5, "judgeR", "Impact radius (tiles)", 0.5, 6, 0.1);
  sfx("paladin", 1, 5, "judgeDmg", "Base impact damage", 50, 1500, 10);
  sfx("paladin", 1, 5, "judgeAtk", "Attack scaling", 0, 10, 0.25);
  sfx("paladin", 1, 5, "judgeStun", "Stun duration (s)", 0.2, 5, 0.1);
  sfx("paladin", 1, 5, "judgeCraterDps", "Crater DPS", 0, 200, 5);
  sfx("paladin", 1, 5, "judgeCraterDur", "Crater duration (s)", 1, 12, 0.5);
  sfx("paladin", 2, 4, "martyrHp", "Trigger HP ratio (0-0.6)", 0.05, 0.6, 0.05);
  sfx("paladin", 2, 4, "martyrDur", "Invulnerable duration (s)", 0.5, 6, 0.25);
  sfx("paladin", 2, 4, "martyrHeal", "Heal max HP ratio (0-0.6)", 0.05, 0.6, 0.05);
  sfx("paladin", 2, 5, "sanctDur", "Dome duration (s)", 1, 15, 0.5);
  sfx("paladin", 2, 5, "sanctR", "Dome radius (tiles)", 1, 6, 0.1);
  sfx("paladin", 2, 5, "sanctHeal", "Ally heal/s (0-0.2)", 0.01, 0.2, 0.01);
  sfx("paladin", 2, 5, "sanctRed", "Physical damage reduction (0-0.8)", 0.05, 0.8, 0.05);
  sfx("paladin", 2, 5, "sanctBlind", "Melee blind miss chance (0-0.8)", 0.05, 0.8, 0.05);
  // Necromancer T3b & Ultimates
  sfx("necromancer", 0, 4, "boneArmorCd", "Shield recharge (s)", 4, 45, 1);
  sfx("necromancer", 0, 4, "boneArmorPct", "Shield max HP ratio (0-0.5)", 0.05, 0.5, 0.02);
  sfx("necromancer", 0, 4, "boneArmorDur", "Shield duration (s)", 2, 20, 1);
  sfx("necromancer", 0, 5, "armyCount", "Skeleton count", 1, 12, 1, true);
  sfx("necromancer", 0, 5, "armyDur", "Skeleton duration (s)", 5, 40, 1);
  sfx("necromancer", 0, 5, "armyStun", "Nearby stun (s)", 0, 3, 0.1);
  sfx("necromancer", 0, 5, "armyLs", "Skeleton lifesteal (0-0.6)", 0, 0.6, 0.05);
  sfx("necromancer", 1, 4, "siphonR", "Trigger radius (tiles)", 1, 8, 0.25);
  sfx("necromancer", 1, 4, "necSiphonDmg", "Wisp base damage", 10, 300, 5);
  sfx("necromancer", 1, 4, "necSiphonAtk", "Wisp attack scaling", 0, 3, 0.05);
  sfx("necromancer", 1, 5, "legionCount", "Spirit count", 1, 10, 1, true);
  sfx("necromancer", 1, 5, "legionDur", "Spirit duration (s)", 2, 20, 0.5);
  sfx("necromancer", 1, 5, "legionHp", "Spirit HP", 50, 600, 10);
  sfx("necromancer", 1, 5, "legionAtk", "Spirit base attack", 5, 100, 1);
  sfx("necromancer", 1, 5, "legionHealCut", "Healing cut (0-0.8)", 0.1, 0.8, 0.05);
  sfx("necromancer", 2, 4, "phylDur", "Invulnerable duration (s)", 0.5, 6, 0.25);
  sfx("necromancer", 2, 4, "phylHeal", "Revive HP ratio (0.1-0.6)", 0.1, 0.6, 0.05);
  sfx("necromancer", 2, 5, "abomDur", "Transform duration (s)", 3, 20, 0.5);
  sfx("necromancer", 2, 5, "abomHp", "Bonus max HP ratio (0.1-1.5)", 0.1, 1.5, 0.05);
  sfx("necromancer", 2, 5, "abomDmg", "Bonus damage ratio (0.1-1.5)", 0.1, 1.5, 0.05);
  sfx("necromancer", 2, 5, "abomLs", "Zombie lifesteal (0-0.8)", 0.05, 0.8, 0.05);
  sfx("necromancer", 2, 5, "abomCleave", "Melee cleave ratio (0-1)", 0.1, 1, 0.05);
  sfx("necromancer", 2, 5, "abomAuraDps", "Rot aura DPS", 5, 150, 2);
  sfx("necromancer", 2, 5, "abomBlast", "Expiry blast base damage", 20, 400, 10);

  // ---- 3. Items, Gear & Defences ----
  add("ITEM.FANG_LIFESTEAL", "items", "item_fang", "Vampiric Fang", "Base lifesteal (before 1.15x)", 0, 1, 0.01, () => FANG_LIFESTEAL, v => { FANG_LIFESTEAL = v; });

  Object.keys(ITEMS).forEach(k => {
    const it = ITEMS[k], grp = "item_" + k, lbl = it.name || k;
    add(`ITEMS.${k}.cost`, "items", grp, lbl, "Cost (gold)", 0, 5000, 5, ...prop(it, "cost"));
    add(`ITEMS.${k}.tier`, "items", grp, lbl, "Shop tier", 1, 4, 1, () => it.tier, v => { it.tier = Math.round(v); });
    if (it.cd != null && k !== "scroll") add(`ITEMS.${k}.cd`, "items", grp, lbl, "Cooldown (s)", 1, 180, 1, ...prop(it, "cd"));
    if (ITEM_ATK[k] != null) add(`ITEM_ATK.${k}`, "items", grp, lbl, k === "rapier" ? "Bonus weapon attack (not scaled)" : "Flat attack (before 1.15x)", 0, 500, 1, ...prop(ITEM_ATK, k));
    if (ITEM_HP[k] != null) add(`ITEM_HP.${k}`, "items", grp, lbl, "Flat health (before 1.15x)", 0, 2000, 5, ...prop(ITEM_HP, k));
    if (ITEM_SPD[k] != null) add(`ITEM_SPD.${k}`, "items", grp, lbl, "Flat speed (before 1.15x)", 0, 3, 0.02, ...prop(ITEM_SPD, k));
    if (ITEM_AS[k] != null) add(`ITEM_AS.${k}`, "items", grp, lbl, "Passive attack speed (0-1)", 0, 1, 0.01, ...prop(ITEM_AS, k));
    if (ITEM_ARMOR[k] != null) add(`ITEM_ARMOR.${k}`, "items", grp, lbl, "Passive armour (0-0.6)", 0, 0.6, 0.01, ...prop(ITEM_ARMOR, k));
    if (ITEM_MRES[k] != null) add(`ITEM_MRES.${k}`, "items", grp, lbl, "Passive spell resist (0-0.6)", 0, 0.6, 0.01, ...prop(ITEM_MRES, k));
    if (ITEM_FLAT[k] && ITEM_FLAT[k].block != null) add(`ITEM_FLAT.${k}.block`, "items", grp, lbl, "Damage block (before 1.15x)", 0, 100, 0.1, ...prop(ITEM_FLAT[k], "block"));
  });
  add("ITEM_V6.salve", "items", "item_salve", "Healing Salve", "Heal amount", 10, 2000, 5, ...prop(ITEM_V6, "salve"));
  add("ITEM_V6.shellDur", "items", "item_antimagic", "Anti-Magic Shell", "Duration (s)", 1, 30, 0.5, ...prop(ITEM_V6, "shellDur"));
  add("ITEM_V6.runeCd", "items", "item_scroll", "Rune of Homecoming", "Cooldown (s)", 5, 180, 1, ...prop(ITEM_V6, "runeCd"));
  add("ITEM_V6.runeLow", "items", "item_scroll", "Rune of Homecoming", "Low HP trigger ratio", 0.05, 0.9, 0.05, ...prop(ITEM_V6, "runeLow"));
  add("ITEM_V6.fireSplash", "items", "item_fireorb", "Orb of Fire", "Splash ratio", 0, 2, 0.01, ...prop(ITEM_V6, "fireSplash"));
  add("ITEM_V6.fireR", "items", "item_fireorb", "Orb of Fire", "Splash radius (tiles)", 0.5, 5, 0.1, ...prop(ITEM_V6, "fireR"));
  add("ITEM_V7.herbs", "items", "item_herbs", "Mending Herbs", "HP regen / sec", 0, 100, 0.5, ...prop(ITEM_V7, "herbs"));
  add("ITEM_V7.hpringRegen", "items", "item_hpring", "Ring of Health", "HP regen / sec", 0, 100, 0.5, ...prop(ITEM_V7, "hpringRegen"));
  add("ITEM_V7.mender", "items", "item_mender", "Mender's Charm", "Aura heal / sec", 0, 100, 0.5, ...prop(ITEM_V7, "mender"));
  add("ITEM_V7.heart", "items", "item_heart", "Titan's Heart", "HP regen / sec", 0, 200, 1, ...prop(ITEM_V7, "heart"));
  // every remaining item effect number (each field joins its item's card)
  const fx = (key, item, label, min, max, step, get, set) => add(key, "items", "item_" + item, (ITEMS[item] && ITEMS[item].name) || item, label, min, max, step, get, set);
  const fxp = (item, k, label, min, max, step) => fx(`ITEM_FX.${k}`, item, label, min, max, step, ...prop(ITEM_FX, k));
  fx("ITEM_V6.runeChannel", "scroll", "Channel time (s)", 0, 10, 0.1, ...prop(ITEM_V6, "runeChannel"));
  fxp("scroll", "runeR", "Allies taken home within (tiles)", 0, 10, 0.1);
  fx("ITEM_V6.will", "talisman", "CC duration multiplier (0.6 = 40% shorter)", 0, 1, 0.01, ...prop(ITEM_V6, "will"));
  fx("ITEM_V6.crys.0", "crystalys", "Crit chance (0-1)", 0, 1, 0.01, () => ITEM_V6.crys[0], v => { ITEM_V6.crys[0] = v; });
  fx("ITEM_V6.crys.1", "crystalys", "Crit damage multiplier", 1, 5, 0.05, () => ITEM_V6.crys[1], v => { ITEM_V6.crys[1] = v; });
  fx("ITEM_FX.daedalusCrit.0", "daedalus", "Crit chance (0-1)", 0, 1, 0.01, () => ITEM_FX.daedalusCrit[0], v => { ITEM_FX.daedalusCrit[0] = v; });
  fx("ITEM_FX.daedalusCrit.1", "daedalus", "Crit damage multiplier", 1, 6, 0.05, () => ITEM_FX.daedalusCrit[1], v => { ITEM_FX.daedalusCrit[1] = v; });
  fx("ITEM_V6.pipe", "pipe", "Ability damage cut (capped by aura cap)", 0, 1, 0.01, ...prop(ITEM_V6, "pipe"));
  fx("ITEM_V6.pipeR", "pipe", "Aura radius (tiles)", 0.5, 8, 0.1, ...prop(ITEM_V6, "pipeR"));
  fx("ITEM.STANDARD_V5", "standard", "Damage taken cut (0-1)", 0, 0.9, 0.01, () => STANDARD_V5, v => { STANDARD_V5 = v; });
  fxp("standard", "standardR", "Aura radius (tiles)", 0.5, 8, 0.1);
  fxp("banner", "banner", "Damage bonus (0-1, capped by aura cap)", 0, 1, 0.01);
  fxp("banner", "bannerR", "Aura radius (tiles)", 0.5, 8, 0.1);
  fxp("mender", "menderR", "Aura radius (tiles)", 0.5, 8, 0.1);
  add("AURA_V2.cap", "items", "item_global", "Global Item Rules", "Aura cap (strongest any aura can be)", 0, 1, 0.01, ...prop(AURA_V2, "cap"));
  add("ITEM.ITEM_X", "items", "item_global", "Global Item Rules", "Stat item scale multiplier", 0.5, 3, 0.05, () => ITEM_X, v => { ITEM_X = v; });
  fx("ITEM.RAPIER_SEEK_R", "rapier", "Seek radius (tiles)", 0.5, 10, 0.25, () => RAPIER_SEEK_R, v => { RAPIER_SEEK_R = v; });
  fx("ITEM.ELIXIR_V5", "elixir", "Seconds off attack interval", 0, 2, 0.01, () => ELIXIR_V5, v => { ELIXIR_V5 = v; });
  fxp("elixir", "elixirDur", "Duration (s)", 0, 30, 0.5);
  fxp("salve", "salveAt", "Triggers below health (0-1)", 0.05, 1, 0.05);
  fxp("thornmail", "thorns", "Melee reflect (0-1, before 1.15x)", 0, 1, 0.01);
  fxp("evasion", "evade", "Dodge chance (0-1)", 0, 0.9, 0.01);
  fxp("frostdagger", "frostSlow", "Slow (0-1)", 0, 0.9, 0.01);
  fxp("frostdagger", "frostDur", "Slow duration (s)", 0, 10, 0.1);
  fxp("venomorb", "venomDps", "Poison damage / sec", 0, 200, 0.5);
  fxp("venomorb", "venomDur", "Poison duration (s)", 0, 15, 0.5);
  fxp("corruptorb", "corruptVuln", "Extra damage taken (0-1)", 0, 1, 0.01);
  fxp("corruptorb", "corruptDur", "Duration (s)", 0, 15, 0.5);
  fxp("shiva", "shivaDmg", "Blast damage", 0, 2000, 5);
  fxp("shiva", "shivaR", "Blast radius (tiles)", 0.5, 8, 0.1);
  fxp("shiva", "shivaSlow", "Blast slow (0-1)", 0, 0.9, 0.01);
  fxp("shiva", "shivaSlowDur", "Slow duration (s)", 0, 15, 0.5);
  fx("ITEM_FX.shivaMin", "shiva", "Foes needed to trigger", 1, 10, 1, () => ITEM_FX.shivaMin, v => { ITEM_FX.shivaMin = Math.round(v); });
  fxp("net", "netR", "Reach (tiles)", 0.5, 10, 0.1);
  fxp("net", "netRoot", "Root duration (s)", 0, 10, 0.1);
  fxp("sparkstone", "sparkDmg", "Zap bonus spell damage", 0, 300, 5);
  fx("ITEM_FX.sparkEvery", "sparkstone", "Triggers every N attacks", 2, 10, 1, () => ITEM_FX.sparkEvery, v => { ITEM_FX.sparkEvery = Math.round(v); });
  fxp("maelstrom", "maelChance", "Lightning proc chance (0-1)", 0, 1, 0.05);
  fxp("maelstrom", "maelDmg", "Chain lightning damage", 0, 500, 5);
  fx("ITEM_FX.maelJumps", "maelstrom", "Chain targets", 1, 8, 1, () => ITEM_FX.maelJumps, v => { ITEM_FX.maelJumps = Math.round(v); });
  fxp("maelstrom", "maelR", "Bounce radius (tiles)", 0.5, 6, 0.1);
  fxp("basher", "bashChance", "Bash chance (0-1)", 0, 1, 0.02);
  fxp("basher", "bashDmg", "Bonus bash damage", 0, 300, 5);
  fxp("basher", "bashStun", "Stun duration (s)", 0.1, 3, 0.1);
  fxp("basher", "bashCd", "Internal cooldown (s)", 0.5, 15, 0.5);
  fxp("mirrorshield", "mirrorAt", "Triggers below HP ratio (0-1)", 0.1, 0.95, 0.05);
  fxp("mirrorshield", "mirrorDur", "Barrier duration (s)", 1, 15, 0.5);
  fxp("mirrorshield", "mirrorShield", "Barrier absorb HP", 50, 1500, 5);
  fxp("mirrorshield", "mirrorReflect", "Damage reflect ratio (0-1)", 0, 1, 0.01);
  fxp("cuirass", "cuirassAs", "Aura attack speed bonus (0-0.5)", 0, 0.5, 0.01);
  fxp("cuirass", "cuirassR", "Aura radius (tiles)", 0.5, 8, 0.1);
  fxp("chronorelic", "chronoCdr", "Cooldown reduction (0-0.5)", 0, 0.5, 0.01);

  Object.keys(GEAR).forEach(slot => {
    GEAR[slot].forEach((g, i) => {
      add(`GEAR.${slot}.${i}.cost`, "items", "gear_upgrades", "Army & Hero Gear Costs", `${g.name} (T${i + 1}) cost`, 0, 5000, 10, ...prop(g, "cost"));
    });
  });
  Object.keys(DEFENCES).forEach(slot => {
    DEFENCES[slot].forEach((d, i) => {
      add(`DEFENCES.${slot}.${i}.cost`, "items", "castle_defences", "Castle Defence Costs", `${d.name} (T${i + 1}) cost`, 0, 5000, 10, ...prop(d, "cost"));
    });
  });
  Object.keys(TRAPS).forEach(k => {
    if (k === "tower") return;
    add(`TRAPS.${k}.cost`, "items", "traps", "Traps", `${TRAPS[k].name} cost`, 0, 2000, 5, ...prop(TRAPS[k], "cost"));
  });
  Object.keys(TRAP_DMG).forEach(k => {
    add(`TRAP_DMG.${k}`, "items", "traps", "Traps", `${TRAPS[k].name} damage`, 0, 2000, 5, ...prop(TRAP_DMG, k));
  });
  add("TRAP.BOMB_R", "items", "traps", "Traps", "Bomb Trap radius (tiles)", 0.5, 5, 0.1, () => BOMB_R, v => { BOMB_R = v; });
  add("TRAP.SAND_SECS", "items", "traps", "Traps", "Sand Pit hold duration (s)", 1, 20, 0.5, () => SAND_SECS, v => { SAND_SECS = v; });
  add("TRAP.SNARE_R", "items", "traps", "Traps", "Snare Trap trigger/AoE radius (tiles)", 0.5, 4, 0.1, () => SNARE_R, v => { SNARE_R = v; });
  add("TRAP.SNARE_SECS", "items", "traps", "Traps", "Snare Trap hero root duration (s)", 1, 10, 0.5, () => SNARE_SECS, v => { SNARE_SECS = v; });

  // ---- 4. Mercenaries ----
  add("MERC.MERC_DAY", "mercs", "merc_global", "Mercenary Camp Rules", "Camp opens on day", 1, 7, 1, () => MERC_DAY, v => { MERC_DAY = Math.round(v); });
  add("MERC.MERC_COOL", "mercs", "merc_global", "Mercenary Camp Rules", "Rest cooldown (days)", 0, 7, 1, () => MERC_COOL, v => { MERC_COOL = Math.round(v); });
  add("MERC.MERC_BID_STEP", "mercs", "merc_global", "Mercenary Camp Rules", "Min bid step (gold)", 5, 500, 5, () => MERC_BID_STEP, v => { MERC_BID_STEP = Math.round(v); });
  add("MERC.MERC_ARRIVE", "mercs", "merc_global", "Mercenary Camp Rules", "Arrival delay in battle (s)", 0, 60, 1, () => MERC_ARRIVE, v => { MERC_ARRIVE = Math.round(v); });
  Object.keys(MERCS).forEach(id => {
    add(`MERCS.${id}.min`, "mercs", "merc_bids", "Minimum Bids", `${MERCS[id].name} min bid`, 0, 2000, 5, ...prop(MERCS[id], "min"));
  });
  ["trollw", "orc", "centaur", "delf", "ogre2", "necro2", "skel2"].forEach(k => {
    const entry = MERC_UNITS[k];
    if (!entry) return;
    const [u, sim] = entry, grp = "merc_" + k, lbl = u.name;
    add(`MERC_UNITS.${k}.hp`, "mercs", grp, lbl, "Health", 10, 10000, 10, ...prop(u, "hp"));
    add(`MERC_UNITS.${k}.atk`, "mercs", grp, lbl, "Attack", 0, 2000, 1, ...prop(u, "atk"));
    add(`MERC_UNITS.${k}.range`, "mercs", grp, lbl, "Range (tiles)", 0.5, 8, 0.1, ...prop(sim, "range"));
    add(`MERC_UNITS.${k}.as`, "mercs", grp, lbl, "Attack interval (s)", 0.2, 6, 0.05, ...prop(sim, "as"));
    add(`MERC_UNITS.${k}.spd`, "mercs", grp, lbl, "Move speed", 0.2, 6, 0.05, ...prop(sim, "spd"));
    add(`MERC_UNITS.${k}.armor`, "mercs", grp, lbl, "Armour (0-0.9)", 0, 0.9, 0.05, ...prop(sim, "armor"));
    if (sim.regen != null) add(`MERC_UNITS.${k}.regen`, "mercs", grp, lbl, "HP regen / sec", 0, 200, 1, ...prop(sim, "regen"));
    if (sim.lifesteal != null) add(`MERC_UNITS.${k}.lifesteal`, "mercs", grp, lbl, "Lifesteal (0-1)", 0, 1, 0.05, ...prop(sim, "lifesteal"));
  });

  // ---- 5. Economy, Castle & Combat ----
  add("ECON.START_GOLD", "economy", "econ_gold", "Gold & Income", "Day 1 starting gold", 0, 5000, 10, () => START_GOLD, v => { START_GOLD = Math.round(v); });
  add("ECON.BASE_INCOME", "economy", "econ_gold", "Gold & Income", "Base daily pay", 0, 2000, 10, () => BASE_INCOME, v => { BASE_INCOME = Math.round(v); });
  add("ECON.INCOME_RAMP", "economy", "econ_gold", "Gold & Income", "Daily income ramp", 0, 500, 5, () => INCOME_RAMP, v => { INCOME_RAMP = Math.round(v); });
  add("ECON.HERO_KILL_BASE", "economy", "econ_gold", "Gold & Income", "Hero kill base gold", 0, 500, 5, () => HERO_KILL_BASE, v => { HERO_KILL_BASE = Math.round(v); });
  add("ECON.HERO_KILL_PER_LVL", "economy", "econ_gold", "Gold & Income", "Hero kill gold / level", 0, 100, 1, () => HERO_KILL_PER_LVL, v => { HERO_KILL_PER_LVL = Math.round(v); });
  add("ECON.UNIT_KILL_GOLD_PCT", "economy", "econ_gold", "Gold & Income", "Unit kill gold (% of cost)", 0, 0.5, 0.01, () => UNIT_KILL_GOLD_PCT, v => { UNIT_KILL_GOLD_PCT = v; });
  add("ECON.CASTLE_KILL_GOLD", "economy", "econ_gold", "Gold & Income", "Castle kill base gold", 0, 1000, 5, () => CASTLE_KILL_GOLD, v => { CASTLE_KILL_GOLD = Math.round(v); });
  add("ECON.CASTLE_KILL_PER_LVL", "economy", "econ_gold", "Gold & Income", "Castle kill gold / victim level", 0, 100, 1, () => CASTLE_KILL_PER_LVL, v => { CASTLE_KILL_PER_LVL = Math.round(v); });
  add("ECON.SANTA_GOLD_BASE", "economy", "econ_gold", "Gold & Income", "Santa kill base gold", 0, 1000, 5, () => SANTA_GOLD_BASE, v => { SANTA_GOLD_BASE = Math.round(v); });
  add("ECON.SANTA_GOLD_PER_DAY", "economy", "econ_gold", "Gold & Income", "Santa kill gold / day", 0, 300, 5, () => SANTA_GOLD_PER_DAY, v => { SANTA_GOLD_PER_DAY = Math.round(v); });
  add("ECON.CATCHUP_GOLD_BASE", "economy", "econ_gold", "Gold & Income", "Catch-up base gold (bottom 30%)", 0, 1000, 5, () => CATCHUP_GOLD_BASE, v => { CATCHUP_GOLD_BASE = Math.round(v); });
  add("ECON.CATCHUP_GOLD_EXTRA", "economy", "econ_gold", "Gold & Income", "Catch-up extra gold (lowest rank)", 0, 1000, 5, () => CATCHUP_GOLD_EXTRA, v => { CATCHUP_GOLD_EXTRA = Math.round(v); });
  add("GOLD_KILL.militia", "economy", "econ_gold", "Gold & Income", "Militia kill gold", 0, 50, 1, () => GOLD_KILL.militia, v => { GOLD_KILL.militia = Math.round(v); });
  add("GOLD_KILL.summon", "economy", "econ_gold", "Gold & Income", "Summon kill gold", 0, 50, 1, () => GOLD_KILL.summon, v => { GOLD_KILL.summon = Math.round(v); });
  add("GOLD_KILL.guard", "economy", "econ_gold", "Gold & Income", "Guard kill gold", 0, 50, 1, () => GOLD_KILL.guard, v => { GOLD_KILL.guard = Math.round(v); });
  add("ECON.CTR_BONUS", "economy", "econ_gold", "Gold & Income", "Centre gold & XP mult", 1, 3, 0.05, () => CTR_BONUS, v => { CTR_BONUS = v; });
  WAVE_UNLOCK_COSTS.forEach((_, i) => {
    add(`WAVE_UNLOCK_COSTS.${i}`, "economy", "econ_gold", "Gold & Income", `Wave ${i + 1} unlock cost`, 0, 2000, 10, () => WAVE_UNLOCK_COSTS[i], v => { WAVE_UNLOCK_COSTS[i] = Math.round(v); });
  });
  add("ECON.CAPTAIN_HP_MUL", "economy", "econ_gold", "Gold & Income", "Captain HP multiplier", 1, 3, 0.05, () => CAPTAIN_HP_MUL, v => { CAPTAIN_HP_MUL = v; });
  add("ECON.CAPTAIN_ATK_MUL", "economy", "econ_gold", "Gold & Income", "Captain ATK multiplier", 1, 3, 0.05, () => CAPTAIN_ATK_MUL, v => { CAPTAIN_ATK_MUL = v; });

  CASTLE_TIERS.forEach((ct, i) => {
    if (i > 0) add(`CASTLE_TIERS.${i}.cost`, "economy", "econ_castle", "Castles & Walls", `${ct.name} upgrade cost`, 0, 5000, 10, ...prop(ct, "cost"));
    add(`CASTLE_TIERS.${i}.hp`, "economy", "econ_castle", "Castles & Walls", `${ct.name} HP multiplier`, 0.5, 5, 0.05, ...prop(ct, "hp"));
    if (i > 0) add(`CASTLE_INCOME.${i}`, "economy", "econ_castle", "Castles & Walls", `${ct.name} bonus gold / day`, 0, 2000, 10, () => CASTLE_INCOME[i], v => { CASTLE_INCOME[i] = Math.round(v); });
  });
  add("ECON.WALL_COST", "economy", "econ_castle", "Castles & Walls", "Wall segment cost", 0, 500, 5, () => WALL_COST, v => { WALL_COST = Math.round(v); });
  WALL_TIERS.forEach((wt, i) => {
    add(`WALL_TIERS.${i}.hp`, "economy", "econ_castle", "Castles & Walls", `${wt.name} HP`, 10, 5000, 10, ...prop(wt, "hp"));
  });

  add("BAL.castleHp", "economy", "econ_combat", "Global Combat & Militia", "Base castle HP", 100, 5000, 25, ...prop(BAL, "castleHp"));
  add("BAL.castleAtk", "economy", "econ_combat", "Global Combat & Militia", "Base castle attack", 5, 500, 5, ...prop(BAL, "castleAtk"));
  add("BAL.castleRange", "economy", "econ_combat", "Global Combat & Militia", "Castle range (tiles)", 1, 10, 0.1, ...prop(BAL, "castleRange"));
  add("BAL.castleRangeBallista", "economy", "econ_combat", "Global Combat & Militia", "Ballista range (tiles)", 1, 12, 0.1, ...prop(BAL, "castleRangeBallista"));
  add("BAL.move", "economy", "econ_combat", "Global Combat & Militia", "Global move speed mult", 0.2, 3, 0.05, ...prop(BAL, "move"));
  add("BAL.swing", "economy", "econ_combat", "Global Combat & Militia", "Global swing interval mult", 0.2, 3, 0.05, ...prop(BAL, "swing"));
  add("BAL.cd", "economy", "econ_combat", "Global Combat & Militia", "Global cooldown mult", 0.2, 3, 0.05, ...prop(BAL, "cd"));
  add("MILITIA.first", "economy", "econ_combat", "Global Combat & Militia", "Militia first wave (s)", 5, 180, 5, ...prop(MILITIA, "first"));
  add("MILITIA.every", "economy", "econ_combat", "Global Combat & Militia", "Militia wave interval (s)", 5, 180, 5, ...prop(MILITIA, "every"));
  add("MILITIA.count", "economy", "econ_combat", "Global Combat & Militia", "Militia per wave", 0, 10, 1, () => MILITIA.count, v => { MILITIA.count = Math.round(v); });
  add("MILITIA.hp", "economy", "econ_combat", "Global Combat & Militia", "Militia HP", 10, 2000, 10, ...prop(MILITIA, "hp"));
  add("MILITIA.atk", "economy", "econ_combat", "Global Combat & Militia", "Militia attack", 1, 200, 1, ...prop(MILITIA, "atk"));
  add("ECON.HERO_GUARD", "economy", "econ_combat", "Global Combat & Militia", "Soldier damage to heroes mult", 0.3, 1.5, 0.05, () => HERO_GUARD, v => { HERO_GUARD = v; });
  add("ECON.MAGIC_VS_FORT", "economy", "econ_combat", "Global Combat & Militia", "Magic vs fortifications mult", 0.1, 2, 0.05, () => MAGIC_VS_FORT, v => { MAGIC_VS_FORT = v; });
  add("ECON.SPELL_VS_FORT", "economy", "econ_combat", "Global Combat & Militia", "Spell vs fortifications mult", 0.1, 1, 0.05, () => SPELL_VS_FORT, v => { SPELL_VS_FORT = v; });
  add("ECON.UNIT_BASE_MRES", "economy", "econ_combat", "Global Combat & Militia", "Base unit spell resist (0-0.5)", 0, 0.5, 0.02, () => UNIT_BASE_MRES, v => { UNIT_BASE_MRES = v; });
  add("ECON.ULT_START_CD", "economy", "econ_combat", "Global Combat & Militia", "Ultimate opening cooldown fraction", 0, 1, 0.05, () => ULT_START_CD, v => { ULT_START_CD = v; });
  add("ECON.HOLD_END", "economy", "econ_combat", "Global Combat & Militia", "Hold battleground time (s)", 30, 300, 10, () => HOLD_END, v => { HOLD_END = Math.round(v); });
  add("ECON.SD_AT", "economy", "econ_combat", "Global Combat & Militia", "Sudden Death start time (s)", 120, 600, 10, () => SD_AT, v => { SD_AT = Math.round(v); });

  // ---- 6. Weekly Rituals ----
  if (typeof BLESSINGS !== "undefined") {
    add("BLESS.siege", "rituals", "ritual_siege", BLESSINGS.siege[0], "Damage mult vs castles, walls & towers", 1, 3, 0.05, () => BLESS_SIEGE, v => { BLESS_SIEGE = v; });
    add("BLESS.siegeDr", "rituals", "ritual_siege", BLESSINGS.siege[0], "Damage taken mult from castles & towers", 0.2, 1, 0.05, () => BLESS_SIEGE_DR, v => { BLESS_SIEGE_DR = v; });
    add("BLESS.furyMs", "rituals", "ritual_fury", BLESSINGS.fury[0], "Move speed bonus (0-1)", 0, 1, 0.01, () => BLESS_FURY_MS, v => { BLESS_FURY_MS = v; });
    add("BLESS.furyAs", "rituals", "ritual_fury", BLESSINGS.fury[0], "Attack speed bonus (0-1)", 0, 1, 0.01, () => BLESS_FURY_AS, v => { BLESS_FURY_AS = v; });
    add("BLESS.bastionHp", "rituals", "ritual_bastion", BLESSINGS.bastion[0], "Castle max HP mult", 1, 3, 0.05, () => BLESS_BASTION_HP, v => { BLESS_BASTION_HP = v; });
    add("BLESS.bastionDmg", "rituals", "ritual_bastion", BLESSINGS.bastion[0], "Towers & Defend damage mult", 1, 3, 0.05, () => BLESS_BASTION_DMG, v => { BLESS_BASTION_DMG = v; });
    add("BLESS.arcaneHp", "rituals", "ritual_arcane", BLESSINGS.arcane[0], "Hero max HP mult", 1, 3, 0.05, () => BLESS_ARCANE_HP, v => { BLESS_ARCANE_HP = v; });
    add("BLESS.arcaneCd", "rituals", "ritual_arcane", BLESSINGS.arcane[0], "Cooldown mult (0.8 = 20% faster)", 0.3, 1, 0.05, () => BLESS_ARCANE_CD, v => { BLESS_ARCANE_CD = v; });
    add("BLESS.undyingHp", "rituals", "ritual_undying", BLESSINGS.undying[0], "Active below HP ratio (0-1)", 0.1, 0.95, 0.05, () => BLESS_UNDYING_HP, v => { BLESS_UNDYING_HP = v; });
    add("BLESS.undyingDmg", "rituals", "ritual_undying", BLESSINGS.undying[0], "Low-HP damage dealt mult", 1, 3, 0.05, () => BLESS_UNDYING_DMG, v => { BLESS_UNDYING_DMG = v; });
    add("BLESS.undyingDr", "rituals", "ritual_undying", BLESSINGS.undying[0], "Low-HP damage taken mult", 0.2, 1, 0.05, () => BLESS_UNDYING_DR, v => { BLESS_UNDYING_DR = v; });
  }

  // ---- 7. Daily Contracts & Twists ----
  if (typeof CONTRACT_PAY !== "undefined") {
    [["1", "Easy (T1)"], ["2", "Hard (T2)"], ["3", "Rival (T3)"]].forEach(([tier, name]) => {
      if (!CONTRACT_PAY[tier]) return;
      add(`CONTRACT_PAY.${tier}.gold`, "contracts", "contract_pay", "Contract Rewards", `${name} gold reward`, 0, 1000, 5, () => CONTRACT_PAY[tier].gold, v => { CONTRACT_PAY[tier].gold = Math.round(v); });
      add(`CONTRACT_PAY.${tier}.pts`, "contracts", "contract_pay", "Contract Rewards", `${name} points reward`, 0, 10, 1, () => CONTRACT_PAY[tier].pts, v => { CONTRACT_PAY[tier].pts = Math.round(v); });
    });
  }
  if (typeof CONTRACT_VAL !== "undefined") {
    add("CONTRACT_VAL.butcher", "contracts", "contract_t1", "Easy Contracts (T1)", "Butcher — enemy soldiers to slay", 1, 50, 1, () => CONTRACT_VAL.butcher, v => { CONTRACT_VAL.butcher = Math.round(v); });
    add("CONTRACT_VAL.stand", "contracts", "contract_t1", "Easy Contracts (T1)", "Stand Firm — survive time (s)", 30, 300, 5, () => CONTRACT_VAL.stand, v => { CONTRACT_VAL.stand = Math.round(v); });
    add("CONTRACT_VAL.siegework", "contracts", "contract_t1", "Easy Contracts (T1)", "Sapper — enemy castle damage", 50, 3000, 25, () => CONTRACT_VAL.siegework, v => { CONTRACT_VAL.siegework = Math.round(v); });
    add("CONTRACT_VAL.hill", "contracts", "contract_t2", "Hard Contracts (T2)", "Battle for the Hill — battleground time (s)", 5, 120, 1, () => CONTRACT_VAL.hill, v => { CONTRACT_VAL.hill = Math.round(v); });
    add("CONTRACT_VAL.headhunter", "contracts", "contract_t2", "Hard Contracts (T2)", "Headhunter — enemy heroes to slay", 1, 10, 1, () => CONTRACT_VAL.headhunter, v => { CONTRACT_VAL.headhunter = Math.round(v); });
    add("CONTRACT_VAL.raze", "contracts", "contract_t2", "Hard Contracts (T2)", "Raze — enemy castles to take", 1, 5, 1, () => CONTRACT_VAL.raze, v => { CONTRACT_VAL.raze = Math.round(v); });
    add("CONTRACT_VAL.deathless", "contracts", "contract_t2", "Hard Contracts (T2)", "Deathless — max hero deaths", 0, 5, 1, () => CONTRACT_VAL.deathless, v => { CONTRACT_VAL.deathless = Math.round(v); });
    add("CONTRACT_VAL.brawler", "contracts", "contract_t2", "Hard Contracts (T2)", "Brawler — hero takedowns (kills + assists)", 1, 15, 1, () => CONTRACT_VAL.brawler, v => { CONTRACT_VAL.brawler = Math.round(v); });
    add("CONTRACT_VAL.warmonger", "contracts", "contract_t2", "Hard Contracts (T2)", "Warmonger — Day 1 base damage", 500, 15000, 100, () => CONTRACT_VAL.warmonger, v => { CONTRACT_VAL.warmonger = Math.round(v); });
    add("CONTRACT_VAL.warmongerStep", "contracts", "contract_t2", "Hard Contracts (T2)", "Warmonger — extra damage per day", 0, 5000, 100, () => CONTRACT_VAL.warmongerStep, v => { CONTRACT_VAL.warmongerStep = Math.round(v); });
    add("CONTRACT_VAL.hunt", "contracts", "contract_t3", "Rival Contracts (T3)", "Hunt — rival hero kills", 1, 5, 1, () => CONTRACT_VAL.hunt, v => { CONTRACT_VAL.hunt = Math.round(v); });
    add("CONTRACT_VAL.sack", "contracts", "contract_t3", "Rival Contracts (T3)", "Sack — damage to rival castle", 50, 3000, 25, () => CONTRACT_VAL.sack, v => { CONTRACT_VAL.sack = Math.round(v); });
    add("CONTRACT_VAL.topple", "contracts", "contract_t3", "Rival Contracts (T3)", "Topple the Leader — castle damage", 50, 3000, 25, () => CONTRACT_VAL.topple, v => { CONTRACT_VAL.topple = Math.round(v); });
  }
  if (typeof TWISTS !== "undefined") {
    add("TWIST.MARKET", "contracts", "contract_twists", "Daily Twists", "Market Day — shop price mult (0.75 = 25% off)", 0.25, 1, 0.05, () => TWIST_MARKET, v => { TWIST_MARKET = v; });
    add("TWIST.BLOODMOON", "contracts", "contract_twists", "Daily Twists", "Blood Moon — hero kill gold mult", 1, 5, 0.25, () => TWIST_BLOODMOON, v => { TWIST_BLOODMOON = v; });
    add("TWIST.SIEGE", "contracts", "contract_twists", "Daily Twists", "Siege Weather — soldier vs castle mult", 1, 3, 0.05, () => TWIST_SIEGE, v => { TWIST_SIEGE = v; });
    add("TWIST.IRON", "contracts", "contract_twists", "Daily Twists", "Iron Walls — castle HP mult", 1, 3, 0.05, () => TWIST_IRON, v => { TWIST_IRON = v; });
    add("TWIST.HILL", "contracts", "contract_twists", "Daily Twists", "Golden Hill — battleground gold & XP mult", 1, 5, 0.1, () => TWIST_HILL, v => { TWIST_HILL = v; });
    add("TWIST.GOLDRUSH", "contracts", "contract_twists", "Daily Twists", "Gold Rush — contract gold mult", 1, 5, 0.25, () => TWIST_GOLDRUSH, v => { TWIST_GOLDRUSH = v; });
    add("TWIST.GLORY", "contracts", "contract_twists", "Daily Twists", "Day of Glory — bonus contract points", 0, 5, 1, () => TWIST_GLORY, v => { TWIST_GLORY = Math.round(v); });
  }

  add("BOUNTY.base", "economy", "econ_bounty", "Leaderboard Bounties", "Bounty base gold", 0, 1000, 5, ...prop(BOUNTY, "base"));
  add("BOUNTY.perLvl", "economy", "econ_bounty", "Leaderboard Bounties", "Bounty per hero level", 0, 200, 1, ...prop(BOUNTY, "perLvl"));
  add("BOUNTY.dayScale", "economy", "econ_bounty", "Leaderboard Bounties", "Rank bonus growth / day", 0, 1, 0.05, ...prop(BOUNTY, "dayScale"));
  BOUNTY.rank.forEach((_, i) => {
    add(`BOUNTY.rank.${i}`, "economy", "econ_bounty", "Leaderboard Bounties", `Rank #${i + 1} bonus`, 0, 1000, 5, () => BOUNTY.rank[i], v => { BOUNTY.rank[i] = Math.round(v); });
  });

  Object.keys(TYPE_TABLE).forEach(atkType => {
    if (atkType === "pure") return;
    const row = TYPE_TABLE[atkType];
    const tName = (ATK_TYPES[atkType] && ATK_TYPES[atkType].name) || atkType;
    Object.keys(row).forEach(arm => {
      add(`TYPE_TABLE.${atkType}.${arm}`, "economy", "econ_types", "Damage Type Matchups", `${tName} vs ${ARMOUR_TYPES[arm] || arm}`, 0.1, 3, 0.05, ...prop(row, arm));
    });
  });
})();

function syncDerivedBalance() {
  // Keep ITEM_FLAT & ITEM_V6 in sync with ITEM_ATK / ITEM_HP / ITEM_SPD
  ITEM_FLAT.whetstone.atk = ITEM_ATK.whetstone;
  ITEM_FLAT.gauntlets.atk = ITEM_ATK.gauntlets;
  if (ITEM_FLAT.broadsword) ITEM_FLAT.broadsword.atk = ITEM_ATK.broadsword;
  if (ITEM_FLAT.warblade) ITEM_FLAT.warblade.atk = ITEM_ATK.warblade;
  if (ITEM_FLAT.stormedge) ITEM_FLAT.stormedge.atk = ITEM_ATK.stormedge;
  if (ITEM_FLAT.basher) ITEM_FLAT.basher.atk = ITEM_ATK.basher;
  ITEM_FLAT.daedalus.atk = ITEM_ATK.daedalus;
  if (ITEM_FLAT.mkb) ITEM_FLAT.mkb.atk = ITEM_ATK.mkb;
  ITEM_FLAT.jerkin.hp = ITEM_HP.jerkin;
  if (ITEM_FLAT.hauberk) ITEM_FLAT.hauberk.hp = ITEM_HP.hauberk;
  if (ITEM_FLAT.wardcloak) ITEM_FLAT.wardcloak.hp = ITEM_HP.wardcloak;
  if (ITEM_FLAT.chronorelic) ITEM_FLAT.chronorelic.hp = ITEM_HP.chronorelic;
  if (ITEM_FLAT.mirrorshield) ITEM_FLAT.mirrorshield.hp = ITEM_HP.mirrorshield;
  if (ITEM_FLAT.cuirass) ITEM_FLAT.cuirass.hp = ITEM_HP.cuirass;
  if (ITEM_FLAT.heart) ITEM_FLAT.heart.hp = ITEM_HP.heart;
  ITEM_FLAT.vanguard.hp = ITEM_HP.vanguard;
  ITEM_V6.hpringHp = ITEM_HP.hpring;
  ITEM_FLAT.sandals.spd = ITEM_SPD.sandals;
  ITEM_V6.bootsSpd = ITEM_SPD.boots;
  if (ITEMS.scroll) ITEMS.scroll.cd = ITEM_V6.runeCd;
  // Keep MERC_UNITS mirrored into UNITS / UNIT_SIM
  Object.entries(MERC_UNITS).forEach(([k, [u, s]]) => {
    if (UNITS[k]) { UNITS[k].hp = u.hp; UNITS[k].atk = u.atk; }
    if (UNIT_SIM[k]) Object.assign(UNIT_SIM[k], s);
  });
  // Keep trap notes reflecting live damage/radius/duration
  TRAPS.spike.note = `Deals ${TRAP_DMG.spike} damage, ignoring armour, to the first enemy to step in. Fires once each battle.`;
  TRAPS.blade.note = `Fires a volley of blades across the lane at anyone who steps on it, dealing ${TRAP_DMG.blade} damage, ignoring armour, to each enemy in it. Fires once each battle.`;
  TRAPS.bomb.note = `Explodes when an enemy steps on it, dealing ${TRAP_DMG.bomb} damage, ignoring armour, to every enemy within ${BOMB_R} tiles. Best against clumps. Fires once each battle.`;
  TRAPS.snare.note = `Triggers on enemy heroes within ${SNARE_R} tiles, rooting enemy heroes in the area for ${SNARE_SECS} seconds. No damage. Sets itself again each battle.`;
  TRAPS.sand.note = `Only siege engines sink into it: a ram, catapult or powder cart is stuck for ${SAND_SECS} seconds. Soldiers walk over it. Sets itself again each battle.`;
  // Keep weekly ritual descriptions reflecting live multipliers
  if (typeof BLESSINGS !== "undefined") {
    BLESSINGS.siege[1] = `Your army and siege engines deal +${Math.round((BLESS_SIEGE - 1) * 100)}% damage to castles, walls and towers, and take ${Math.round((1 - BLESS_SIEGE_DR) * 100)}% less damage from castles and towers for the battle.`;
    BLESSINGS.fury[1] = `Your whole army moves ${Math.round(BLESS_FURY_MS * 100)}% faster and attacks ${Math.round(BLESS_FURY_AS * 100)}% faster for the entire battle.`;
    BLESSINGS.bastion[1] = `Your castle has +${Math.round((BLESS_BASTION_HP - 1) * 100)}% max health, and your towers and Defend units deal +${Math.round((BLESS_BASTION_DMG - 1) * 100)}% damage for the battle.`;
    BLESSINGS.arcane[1] = `Your hero gains +${Math.round((BLESS_ARCANE_HP - 1) * 100)}% max health and its abilities recharge ${Math.round((1 - BLESS_ARCANE_CD) * 100)}% faster for the battle.`;
    BLESSINGS.undying[1] = `While below ${BLESS_UNDYING_HP === .5 ? "half" : Math.round(BLESS_UNDYING_HP * 100) + "%"} health, your whole army deals +${Math.round((BLESS_UNDYING_DMG - 1) * 100)}% damage and takes ${Math.round((1 - BLESS_UNDYING_DR) * 100)}% less damage for the entire battle.`;
  }
  // Keep daily twist descriptions reflecting live values
  if (typeof TWISTS !== "undefined") {
    TWISTS.market.note = `Items in the shop cost ${Math.round((1 - TWIST_MARKET) * 100)}% less.`;
    TWISTS.bloodmoon.note = `Slaying a hero pays ${TWIST_BLOODMOON === 2 ? "double" : TWIST_BLOODMOON + "x"} gold.`;
    TWISTS.siege.note = `Soldiers deal ${Math.round((TWIST_SIEGE - 1) * 100)}% more damage to castles.`;
    TWISTS.iron.note = `Every castle has ${Math.round((TWIST_IRON - 1) * 100)}% more health.`;
    TWISTS.hill.note = `The Hill pays ${TWIST_HILL} times the bonus gold and experience until captured.`;
    TWISTS.goldrush.note = `Contracts pay ${TWIST_GOLDRUSH === 2 ? "double" : TWIST_GOLDRUSH + "x"} gold.`;
    TWISTS.glory.note = `Completed contracts pay +${TWIST_GLORY} bonus point${TWIST_GLORY === 1 ? "" : "s"}.`;
  }
}

function validateBalanceOverrides(raw) {
  const clean = {}, errors = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { clean, errors };
  const keys = Object.keys(raw).sort();
  for (const k of keys) {
    const f = BALANCE_FIELD_MAP[k];
    if (!f) { errors.push(`Unknown field: ${k}`); continue; }
    const v = Number(raw[k]);
    if (!Number.isFinite(v)) { errors.push(`${f.label}: not a number`); continue; }
    if (v < f.min || v > f.max) { errors.push(`${f.label}: must be between ${f.min} and ${f.max}`); continue; }
    const norm = Math.round((f.step === 1 ? Math.round(v) : v) * 10000) / 10000;
    if (norm !== Math.round(f.def * 10000) / 10000) clean[k] = norm;
  }
  return { clean, errors };
}

function applyBalanceOverrides(overrides) {
  for (let i = 0; i < BALANCE_FIELDS.length; i++) {
    const f = BALANCE_FIELDS[i];
    f.set(f.def);
  }
  const applied = {};
  if (overrides && typeof overrides === "object" && !Array.isArray(overrides)) {
    const keys = Object.keys(overrides).sort();
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i], f = BALANCE_FIELD_MAP[k];
      if (!f) continue;
      const v = Number(overrides[k]);
      if (!Number.isFinite(v) || v < f.min || v > f.max) continue;
      f.set(v);
      const actual = f.get();
      if (Math.round(actual * 10000) / 10000 !== Math.round(f.def * 10000) / 10000) applied[k] = actual;
    }
  }
  syncDerivedBalance();
  ACTIVE_BALANCE_OVERRIDES = applied;
  return applied;
}

// Hero levels and skill points, army pieces, banner, carried alliances

const MAX_HERO_LVL = 21, ABIL_MAX = 4, ULT_MAX = 3, VIG_MAX = 6, VIG_PER = .02, ULT_AT = [5, 10, 15]; // 12 + 3 + 6 = 21 skill points, one per level
function rankMax(k) { return k === "ult" ? ULT_MAX : k === "a4" ? VIG_MAX : ABIL_MAX; }
function canRankAt(k, r, L) { r = r || 0; return k === "ult" ? r < ULT_MAX && L >= ULT_AT[r] : k === "a4" ? r < VIG_MAX : r < ABIL_MAX && L >= r * 2 + 1; }
function ext(arr, r) { const i = Math.max(0, (r || 1) - 1), n = arr.length; return i < n ? arr[i] : arr[n - 1] + (arr[n - 1] - arr[n - 2]) * (i - n + 1); } // rank 4 carries on the trend of ranks 1-3
function vigMul(r) { return 1 + VIG_PER * (r || 0); }
const isPassive = k => k === "a4" || PASSIVE[S.cls] === k;
const cls = () => CLASSES[S.cls];
const pracLvl = d => lvlV2Now() ? 1 + 3 * (d - 1) + Math.floor((d - 1) / 2) : 2 * d - 1; // a practice hero's level on day d when none is recorded (3 to 4 a day from lvlV2)
const level = () => Math.min(heroMaxLvl(heroV3Now(), lvlV2Now()), S && S.lvl != null ? S.lvl : heroV3Now() ? pracLvl(DAY) : DAY);
const spent = () => (heroV3Now() ? treeSpentAll(S.tree) : S.ranks.a1 + S.ranks.a2 + S.ranks.a3 + S.ranks.ult + (S.ranks.a4 || 0));
const freePts = () => (heroV3Now() ? treeFree(S.tree, level()) : Math.max(0, level() - spent()));
const ultLearned = () => (heroV3Now() ? treeHasUlt(S.tree) : (S.ranks.ult || 0) > 0); // has the hero learned an ultimate (old abilities or skill tree)
const opUsed = () => S.rules.length;
const inZone = (r, c) => zoneSet.has(`${r},${c}`);
// Ground traps keep their own tile. S.place holds the soldier, hero or
// structure above ground, so moving that piece never moves the trap.
const isGroundTrap = t => !!t && t.type !== "tower";
const groundTrapAt = key => key && S.traps?.find(t => isGroundTrap(t) && t.tile === key);
const placedAt = ref => findTrap(ref)?.tile || Object.keys(S.place).find(k => S.place[k] === ref);
const fixedDefence = ref => !!((findWall(ref) || findTrap(ref)?.type === "tower") && placedAt(ref));
function setMapTile(ref, key) {
  const trap = findTrap(ref);
  if (isGroundTrap(trap)) {
    if (key) trap.tile = key;
    else delete trap.tile;
    return;
  }
  const old = placedAt(ref);
  if (old) delete S.place[old];
  if (key) S.place[key] = ref;
}
function canPlaceOnTile(ref, key) {
  if (!zoneSet.has(key) || fixedDefence(ref)) return false;
  const [r, c] = key.split(",").map(Number), wall = findWall(ref);
  if (wall) return wallFree(r, c, wall.dir, ref);
  if (wallRefAt(r, c)) return false;
  const occupant = S.place[key], trap = groundTrapAt(key);
  if (isGroundTrap(findTrap(ref))) {
    return (!trap || trap.id === ref) && (!occupant || occupant === "champ" || !!findUnit(occupant));
  }
  return (!occupant || occupant === ref) && (!trap || ref === "champ" || !!findUnit(ref));
}
function placeOnMap(ref, key) {
  if (armyLocked()) return "Draft new orders to change your army.";
  if (findUnit(ref)) return moveSoldier(ref, "f:" + key);
  if (!findWall(ref) && !findTrap(ref) && ref !== "champ") return "That piece is no longer available.";
  if (fixedDefence(ref)) return "Towers and walls stay where you build them.";
  if (!canPlaceOnTile(ref, key)) return "That tile isn't free.";
  if (findWall(ref) && !routeOpen(key, ref)) return NO_BLOCK;
  setMapTile(ref, key);
  return null;
}
const planDayTag = () => (typeof isLive === "function" && isLive() ? (S && S.day) || "" : String(typeof DAY !== "undefined" ? DAY : 1));
const isSameDayUnit = u => !!(u && ((u.boughtDay && u.boughtDay === planDayTag()) || (!u.boughtDay && curDayNo() === 1)));
const unitValue = u => UNITS[u.type].cost;
const unitSellPrice = u => (isSameDayUnit(u) ? unitValue(u) : Math.floor(unitValue(u) * .5));
const isSameDayWall = w => !!(w && ((w.boughtDay && w.boughtDay === planDayTag()) || (!w.boughtDay && curDayNo() === 1)));
const wallSellPrice = w => (isSameDayWall(w) ? WALL_COST : Math.floor(WALL_COST / 2));
// Only editable planning choices belong in a reset or a private copy of a seal.
// Identity, progress, live diplomacy, history and save bookkeeping stay on S.
const PLAN_FIELDS = [
  "gold", "items", "rapierPack", "itemBought", "shellAt", "gear", "castle", "defences", "unitUp",
  "owned", "walls", "traps", "place", "placeCastle", "placeN", "garrison", "wavesOpen",
  "captain", "captainItem", "captainItemBought",
  "tree", "ranks", "picks", "triggers", "ultArm", "bless",
  "stance", "strategy", "prio", "gprio", "rules", "uorders", "lists", "tgtOk",
  "offers", "replies", "terms", "pactAct", "pactMode", "pactTaunt", "pactTime",
  "contract", "bets", "bids",
];
const captainId = () => (S && S.captain && findUnit(S.captain) && placedAt(S.captain) && !UNITS[findUnit(S.captain).type]?.engine && !UNITS[findUnit(S.captain).type]?.noCaptain) ? S.captain : null;
const captainItemKey = () => (S && S.captainItem && ITEMS[S.captainItem] && S.captainItem !== "rapier") ? S.captainItem : null;
const captainItemBoughtToday = () => !!(S && S.captainItem && S.captainItemBought && S.captainItemBought.key === S.captainItem && S.captainItemBought.day === planDayTag());
const captainItemRefund = () => { const k = captainItemKey(); if (!k) return 0; return captainItemBoughtToday() ? (S.captainItemBought.paid ?? buyCost(k)) : Math.floor(itemCost(k) / 2); };
// All sword transfers settle together. Trading one Rapier for another keeps
// both the sword's slot and any item it displaced.
function settleRapierItems(items, uid, transfers, rapierPack = null) {
  const received = transfers.some(r => r.to === uid), sent = transfers.some(r => r.from === uid);
  return rapierInventory(items, received || (!sent && Array.isArray(items) && items.includes("rapier")), rapierPack);
}
// A stored item returns before Santa checks for an open slot.
function settleBattleItems(items, uid, battle, rapierPack = null) {
  const result = settleRapierItems(items, uid, battle?.rapiers || [], rapierPack);
  const gift = battle?.santaKill;
  if (gift && gift.pid === uid && ITEMS[gift.item]) {
    if (result.items.length < ITEM_SLOTS && !result.items.includes(gift.item)) result.items.push(gift.item);
    else result.cashGift = gift.item;
  }
  return result;
}
function applyBattleInventory(target, { items, rapierPack }) {
  target.items = items;
  if (rapierPack) target.rapierPack = rapierPack;
  else delete target.rapierPack;
}
function payBattleItems(state, uid, battle) {
  const result = settleBattleItems(state.items, uid, battle, state.rapierPack);
  applyBattleInventory(state, result);
  if (result.cashGift) state.gold += itemCost(result.cashGift);
}
// Never mix purchases from the next planning day into a published build.
function endOfDayBuild(plan, battle) {
  const build = { ...plan, level: (plan.level || 1) + (battle?.gain?.[plan.pid] || 0) };
  applyBattleInventory(build, settleBattleItems(plan.items, plan.pid, battle, plan.rapierPack));
  return build;
}
function endOfDayBuilds(battle) {
  return battle?.inputs?.plans?.map(plan => endOfDayBuild(plan, battle)) || null;
}
function planSnapshot(s) {
  const out = {};
  for (const k of PLAN_FIELDS) if (s[k] !== undefined) out[k] = s[k];
  return JSON.parse(JSON.stringify(out));
}
function restorePlan(snap) {
  const restored = planSnapshot(snap);
  // The save guard needs to distinguish a deliberate rollback from a lost army.
  if (S.owned?.length && !restored.owned.length) S.sells = (S.sells || 0) + 1;
  for (const k of PLAN_FIELDS) {
    if (Object.hasOwn(restored, k)) S[k] = restored[k];
    else delete S[k];
  }
  S.pactAsk = null;
}
function ensureDaySnap(force) {
  if (!S || S.lobbyPrep) return;
  const tag = planDayTag();
  if (!force && S.daySnap?._tag === tag) return;
  // Capture the actual seat after map setup, even on the first day.
  S.daySnap = { ...planSnapshot(S), _tag: tag };
}
function planBackups() {
  const pending = typeof sealPending === "function" && sealPending() ? pendingSeal.start : null;
  const tag = planDayTag();
  return [S.daySnap, S.sealedStart, pending].filter(s => s && s._tag === tag);
}
function keepBountyOnReset(amount) {
  const g = Math.max(0, Math.floor(+amount || 0));
  if (!g) return;
  planBackups().forEach(snap => {
    if (Number.isFinite(snap.gold)) snap.gold = Math.max(0, snap.gold - g);
  });
}
// Firestore may return keys in a different order. Compare values without cloning
// the whole army each time the map toolbar redraws.
function samePlanValue(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(k => samePlanValue(a[k], b[k]));
}
function validPlanSnapshot(snap, tag) {
  return !!snap && snap._tag === tag && Number.isFinite(snap.gold) && Array.isArray(snap.owned) &&
    Array.isArray(snap.items) && !!snap.place && TREE_BKEY.every(k => Array.isArray(snap.tree?.[k]));
}
function hasPlanChanges() {
  if (!S || S.lobbyPrep || !validPlanSnapshot(S.daySnap, planDayTag())) return false;
  if (isLive()) {
    const ck = liveClock();
    if (LIVE.readOnly || S.war !== (LIVE.config.war || 1) || S.week !== ck.week || S.day !== ck.planDay || sealPending()) return false;
  }
  return PLAN_FIELDS.some(k => !samePlanValue(S[k], S.daySnap[k]));
}
const unitStats = (u, upMap) => {
  const b = UNITS[u.type], g = (S && S.gear) || {}, ut = unitUpTier(upMap !== undefined ? upMap : (S && S.unitUp), u.type);
  const hpM = (u.type === "footman" && ut >= 2 ? 1.35 : 1) * (u.type === "knight" && ut >= 1 ? 1.5 : 1) * (u.type === "cart" && ut >= 1 ? 1.6 : 1) * (u.type === "dragon" && ut >= 1 ? 1.2 : 1);
  const atkM = (u.type === "knight" && ut >= 2 ? 1.5 : 1) * (u.type === "dragon" && ut >= 2 ? 1.2 : 1);
  const fixed = u.type === "cart" || !!b.merc || !!b.tower;
  const isCap = !!(u.captain || (u.id && captainId() === u.id));
  const capHp = isCap ? CAPTAIN_HP_MUL : 1, capAtk = isCap ? CAPTAIN_ATK_MUL : 1;
  return { hp: Math.round(b.hp * hpM * (fixed ? 1 : 1 + .15 * (g.armour || 0)) * capHp), atk: Math.round(b.atk * atkM * (fixed ? 1 : 1 + .15 * (g.weapon || 0)) * capAtk) };
};
// S.garrison holds three waves with three paid slots each. Every soldier belongs to the field, reserve or one unlocked wave.
const unitSlots = t => (typeof UNITS !== "undefined" && UNITS[t] && UNITS[t].slots) || 1;
const garrisonIds = () => (S.garrison || []).flatMap(w => w.slots).filter(Boolean);
const inGarrison = id => garrisonIds().includes(id);
const placedUnits = () => (S.owned || []).filter(u => !!placedAt(u.id));
const reserveUnits = () => (S.owned || []).filter(u => !placedAt(u.id) && !inGarrison(u.id));
const fieldCount = () => placedUnits().reduce((n, u) => n + unitSlots(u.type), 0); // only deployed field soldiers count toward FIELD_MAX
const reserveCount = () => reserveUnits().reduce((n, u) => n + unitSlots(u.type), 0); // bench soldiers (up to RESERVE_MAX), separate from field head count
const waveSlotCount = w => (w?.slots || []).reduce((n, id) => { const u = id && findUnit(id); return n + (u ? unitSlots(u.type) : 0); }, 0);
const garrisonCount = () => (S.garrison || []).slice(0, wavesOpen()).reduce((n, w) => n + waveSlotCount(w), 0);
const mapV2Now = () => (typeof isLive === "function" && isLive() ? mapV2For(liveClock().week) : true); // the bigger fields, wall and trap limits (practice always)
const balV5Now = () => (typeof isLive === "function" && isLive() ? balV5For(liveClock().planDay) : true); // flat 20s waves, hero class, home healing, betrayal castle bonus
const waveV4Now = () => (typeof isLive === "function" && isLive() ? waveV4For(liveClock().planDay) : true); // "castle attacked" becomes "enemies reach my castle"
const wavesOpen = () => Math.max(1, Math.min(WAVE_COUNT, Math.floor(Number(S.castle) || 1)));
const waveOpen = i => Number.isInteger(i) && i >= 0 && i < wavesOpen();
const waveUnlockCost = () => null;
const garrisonCap = () => WAVE_SLOTS * wavesOpen();
const armyCount = () => (S.owned || []).reduce((n, u) => n + unitSlots(u.type), 0);
const armyRoom = () => FIELD_MAX + RESERVE_MAX + garrisonCap();
const supplyFull = type => {
  const sl = type ? unitSlots(type) : 1;
  return fieldCount() + sl > FIELD_MAX && reserveCount() + sl > RESERVE_MAX && !firstWavePlace(sl);
};
const armyLocked = () => S.locked || (typeof isLive === "function" && isLive() && LIVE.readOnly);
const FIELD_FULL = "All six field places are taken. Swap with a soldier or move one to Reserve or a wave.";
const RESERVE_FULL = "All six reserve places are taken. Deploy a soldier or swap with one first.";
function ensureGarrison() {
  const seen = new Set(Object.values(S.place || {}));
  S.slots = FIELD_MAX;
  S.wavesOpen = wavesOpen();
  S.garrison = cleanWaves(S.garrison).map((w, i) => {
    const old = S.garrison?.[i]?.slots || [];
    return { when: w.when, at: w.at, order: w.order, rush: w.rush, slots: Array.from({ length: WAVE_SLOTS }, (_, j) => {
      const id = old[j];
      if (!waveOpen(i) || !id || seen.has(id) || !findUnit(id)) return null;
      seen.add(id); return id;
    }) };
  });
}
function formationIssue() {
  const ids = new Set(S.owned.map(u => u.id)), used = new Set();
  if (ids.size !== S.owned.length) return "Each soldier needs a unique place.";
  for (const id of Object.values(S.place)) if (ids.has(id)) {
    if (used.has(id)) return "A soldier occupies two places.";
    used.add(id);
  }
  for (const [i, wave] of (S.garrison || []).entries()) {
    let wSlots = 0;
    for (const [j, id] of wave.slots.entries()) if (id) {
      if (!waveOpen(i) || j >= WAVE_SLOTS || used.has(id) || !ids.has(id)) return "Check the soldiers in your waves.";
      used.add(id);
      const u = findUnit(id);
      wSlots += u ? unitSlots(u.type) : 1;
    }
    if (wSlots > WAVE_SLOTS) return `Wave ${i + 1} exceeds ${WAVE_SLOTS} slots.`;
  }
  if (fieldCount() > FIELD_MAX) return FIELD_FULL;
  if (reserveCount() > RESERVE_MAX) return RESERVE_FULL;
  return null;
}
// A saved draft can be fought without the owner opening Deploy or pressing Seal.
// At the plan boundary accept each soldier once, field first. Mercenaries are added separately.
function limitFormation(pieces, waves) {
  const seen = new Set();
  function accept(u) {
    if (!u || !UNIT_UP_KEYS.includes(u.type) || (u.id && seen.has(u.id))) return false;
    if (u.id) seen.add(u.id);
    return true;
  }
  let field = 0;
  const placed = pieces.filter(p => {
    if (p.kind !== "unit") return true;
    const sl = unitSlots(p.type);
    if (field + sl > FIELD_MAX || !accept(p)) return false;
    field += sl;
    return true;
  });
  const reinforcements = Array.isArray(waves) ? waves.slice(0, WAVE_COUNT).map(w => {
    let ws = 0;
    const units = Array.isArray(w?.units) ? w.units.slice(0, WAVE_SLOTS).filter(u => {
      const sl = unitSlots(u?.type);
      if (ws + sl > WAVE_SLOTS || !accept(u)) return false;
      ws += sl;
      return true;
    }) : [];
    return { ...w, units };
  }) : null;
  return { pieces: placed, waves: reinforcements };
}
function unGarrison(id) { (S.garrison || []).forEach(w => w.slots.forEach((x, j) => { if (x === id) w.slots[j] = null; })); }
function soldierLocation(id) {
  const key = placedAt(id);
  if (key) return "f:" + key;
  for (const [i, w] of (S.garrison || []).entries()) {
    const j = w.slots.indexOf(id);
    if (j >= 0) return `w:${i}:${j}`;
  }
  return "res";
}
function firstWavePlace(slotsNeeded = 1) {
  for (const [i, w] of (S.garrison || []).slice(0, wavesOpen()).entries()) {
    if (waveSlotCount(w) + slotsNeeded > WAVE_SLOTS) continue;
    const j = w.slots.indexOf(null);
    if (j >= 0) return `w:${i}:${j}`;
  }
  return null;
}
function assignWave(id, i, slot) {
  if (!waveOpen(i)) return `Wave ${i + 1} is locked. Unlock it first.`;
  const j = slot ?? S.garrison[i].slots.indexOf(null);
  if (!Number.isInteger(j) || j < 0 || j >= WAVE_SLOTS) return `Wave ${i + 1} is full.`;
  return moveSoldier(id, `w:${i}:${j}`);
}
// No full blockade: walls may funnel attackers but never seal the castle in. True if, with wall `ref` standing on tile `key` (and every other
// wall of mine where it is), an enemy can still walk from the centre of the map to a tile beside my castle, round the trees.
const NO_BLOCK = "You can't seal your castle in. Leave a way through for attackers.";
function routeOpen(key, ref) {
  const n = (RIVALS || []).length + 1, blocked = new Set();
  (S.walls || []).forEach(w => { if (w.id === ref) return; const k = placedAt(w.id); if (k) blocked.add(k); }); if (key) blocked.add(key);
  const castles = new Set([CASTLE.join(","), ...(RIVALS || []).map(r => r.pos.join(","))]);
  const ok = (r, c) => r >= 0 && c >= 0 && r < N && c < N && !blocked.has(r + "," + c) && !castles.has(r + "," + c) && !treeTile(r, c, n, N);
  const goal = (r, c) => Math.abs(r - CASTLE[0]) <= 1 && Math.abs(c - CASTLE[1]) <= 1;
  const s0 = [Math.round(CENTRE), Math.round(CENTRE)], seen = new Set([s0.join(",")]), q = [s0];
  while (q.length) { const [r, c] = q.shift(); if (goal(r, c)) return true;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const rr = r + a, cc = c + b, k = rr + "," + cc; if (!seen.has(k) && ok(rr, cc)) { seen.add(k); q.push([rr, cc]); } } }
  return false;
}
// The preview and the actual move use the same legal ground, preferring the usual Front places.
function freeSoldierTile(frontOnly = false) {
  const pref = zoneSpots(CASTLE, N, zoneSet, Array(FIELD_MAX).fill("front")).units.map(x => x.join(","));
  const free = key => {
    if (!zoneSet.has(key) || S.place[key]) return false;
    const [r, c] = key.split(",").map(Number);
    return (!frontOnly || myZone(r, c) === "front") && !wallRefAt(r, c);
  };
  return pref.find(free) || [...zoneSet].find(free);
}
// A destination is a map tile, a paid wave slot, reserve, or another soldier.
// Resolve both endpoints and validate the resulting formation before writing either one.
function moveSoldier(id, destination, preview = false) {
  if (armyLocked()) return "Draft new orders to change your army.";
  const u = findUnit(id);
  if (!u) return "No such soldier.";
  const from = soldierLocation(id);
  let to = destination, other = null;
  const uSlots = unitSlots(u.type);
  if (to === "dep") {
    if (from.startsWith("f:")) return null;
    if (fieldCount() + uSlots > FIELD_MAX) return FIELD_FULL;
    const key = freeSoldierTile();
    if (!key) return "There is no free ground in your field.";
    to = "f:" + key;
  } else if (to.startsWith("swap:")) {
    other = findUnit(to.slice(5));
    if (!other) return "That soldier is no longer available.";
    to = soldierLocation(other.id);
  } else if (to.startsWith("w:")) {
    const [, i, j] = to.split(":").map(Number);
    if (!waveOpen(i) || !Number.isInteger(j) || j < 0 || j >= WAVE_SLOTS) return "That wave place is unavailable.";
    const old = S.garrison[i].slots[j];
    if (old && !(other = findUnit(old))) return "That soldier is no longer available.";
  } else if (to.startsWith("f:")) {
    const occupant = S.place[to.slice(2)];
    if (occupant && occupant !== id) return "Someone already holds that ground.";
  } else if (to !== "res") return "Choose a destination.";
  if (from === to) return other && id !== other.id ? "Both soldiers are already in reserve." : null;

  const oSlots = other ? unitSlots(other.type) : 0;
  const zoneOf = p => p === "res" ? "res" : p.startsWith("f:") ? "f" : "w:" + p.split(":")[1];
  const fZ = zoneOf(from), tZ = zoneOf(to);
  if (fZ !== tZ) {
    const fDelta = (tZ === "f" ? uSlots : 0) - (fZ === "f" ? uSlots : 0) + (fZ === "f" ? oSlots : 0) - (tZ === "f" ? oSlots : 0);
    if (fDelta > 0 && fieldCount() + fDelta > FIELD_MAX) return FIELD_FULL;
    const rDelta = (tZ === "res" ? uSlots : 0) - (fZ === "res" ? uSlots : 0) + (fZ === "res" ? oSlots : 0) - (tZ === "res" ? oSlots : 0);
    if (rDelta > 0 && reserveCount() + rDelta > RESERVE_MAX) return RESERVE_FULL;
    for (const z of [tZ, fZ]) if (z.startsWith("w:")) {
      const wi = Number(z.slice(2));
      const wDelta = (tZ === z ? uSlots : 0) - (fZ === z ? uSlots : 0) + (fZ === z ? oSlots : 0) - (tZ === z ? oSlots : 0);
      if (wDelta > 0 && waveSlotCount(S.garrison[wi]) + wDelta > WAVE_SLOTS) return `Wave ${wi + 1} doesn't have enough room.`;
    }
  }
  function check(unit, place) {
    if (!UNIT_UP_KEYS.includes(unit.type)) return "Only recruited soldiers can move here.";
    if (place.startsWith("f:")) {
      const key = place.slice(2);
      if (!zoneSet.has(key) || wallRefAt(...key.split(",").map(Number))) return "That tile isn't free.";
      if (UNITS[unit.type].cool && unit.cool > 0) return `${UNITS[unit.type].name} is recharging.`;
    }
    return null;
  }
  const error = check(u, to) || (other && check(other, from));
  if (error || preview) return error;
  function put(place, ref) {
    if (place.startsWith("f:")) {
      const key = place.slice(2);
      if (ref) S.place[key] = ref;
      else delete S.place[key];
    } else if (place.startsWith("w:")) {
      const [, i, j] = place.split(":").map(Number);
      S.garrison[i].slots[j] = ref;
    }
  }
  if (S.uorders?.[id] === "guard") delete S.uorders[id];
  if (other && S.uorders?.[other.id] === "guard") delete S.uorders[other.id];
  put(from, other?.id || null);
  put(to, id);
  if (S.captain === id && !to.startsWith("f:")) S.captain = null;
  if (other && S.captain === other.id && !from.startsWith("f:")) S.captain = null;
  return null;
}
const deployUnit = id => moveSoldier(id, "dep");
const reserveUnit = id => moveSoldier(id, "res");
const garrisonPlan = () => (S.garrison || []).slice(0, wavesOpen()).map(w => ({ when: w.when, at: w.at, order: w.order, rush: w.rush !== false, units: w.slots.map(id => id && S.owned.find(u => u.id === id)).filter(Boolean).map(u => ({ type: u.type, id: u.id, hp: u.hp ?? 1 })) }));
const pieces = () => ["champ", ...S.owned.filter(u => !inGarrison(u.id)).map(u => u.id), ...(S.walls || []).map(w => w.id), ...S.traps.map(t => t.id)];
const unplaced = () => pieces().filter(p => !placedAt(p));
const findUnit = id => S.owned.find(u => u.id === id);
const trapCount = tower => S.traps.filter(t => (t.type === "tower") === tower).length, trapRoom = k => trapCount(k === "tower") < (k === "tower" ? TOWER_CAP : TRAP_CAP);
const towerKey = t => t && t.tk && UNITS[t.tk] && UNITS[t.tk].tower ? t.tk : "tower", trapName = t => t.type === "tower" ? UNITS[towerKey(t)].name : TRAPS[t.type].name;
const findTrap = id => S.traps?.find(t => t.id === id);
const findWall = id => (S.walls || []).find(w => w.id === id);
function pieceName(ref) {
  if (ref === "champ") return `${cls().name} (your hero)`;
  const u = findUnit(ref); if (u) return `${UNITS[u.type].name}${unitUpStars(unitUpTier(S.unitUp, u.type))}`;
  if (findWall(ref)) return WALL_TIERS[Math.min(2, (S.castle || 1) - 1)].name + " (1 block)";
  const t = findTrap(ref); return t ? trapName(t) : "";
}
function pieceImg(ref) {
  if (ref === "champ") return spriteURL("c-" + S.cls);
  const u = findUnit(ref); if (u) return spriteURL(u.type);
  if (findWall(ref)) return wallURL(S.castle || 1);
  const t = findTrap(ref); return t ? (t.type === "tower" ? spriteURL(towerKey(t)) : trapURL(t.type)) : "";
}
function canRank(k) {
  if (freePts() < 1 || S.locked) return false;
  return canRankAt(k, S.ranks[k], level());
}

// ----- banner, walls, carried alliances -----
// The banner carries victory (tv), default elimination (te), all castles (tc) and individual heroes (th).
const TAUNT_MAX = 40, cleanTaunt = s => String(s == null ? "" : s).replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, TAUNT_MAX);
function heroTaunt(banner, uid) {
  const row = Array.isArray(banner?.th) && banner.th.find(v => v?.uid === uid);
  return typeof row?.line === "string" ? cleanTaunt(row.line) : "";
}
function defaultBanner() { return { pat: "solid", c1: null, c2: "#ecdcb4", em: "none" }; }
function dedupePlace(place) { // a piece can only stand on one tile; if an old tile survived a merged save, the later (newer) one wins
  const seen = new Set(); Object.keys(place || {}).reverse().forEach(k => { const ref = place[k]; if (seen.has(ref)) delete place[k]; else seen.add(ref); }); return place;
}
function myPieces() {
  dedupePlace(S.place);
  const capId = captainId(), capItem = captainItemKey();
  const field = Object.entries(S.place).map(([k, ref]) => {
    const [r, c] = k.split(",").map(Number);
    if (ref === "champ") return { kind: "champ", r, c, order: S.uorders.champ || "army" };
    const u = findUnit(ref); if (u) {
      const ord = S.uorders[u.id] === "guard" ? "army" : (S.uorders[u.id] || "army");
      return { kind: "unit", id: u.id, type: u.type, hp: u.hp ?? 1, r, c, order: ord, ...(u.id === capId ? { captain: true, ...(capItem ? { item: capItem } : {}) } : {}) };
    }
    const w = findWall(ref); if (w) return { kind: "wall", r, c, dir: w.dir };
    const tr = findTrap(ref); return tr?.type === "tower" ? { kind: "trap", type: tr.type, r, c, tk: towerKey(tr) } : null;
  }).filter(Boolean);
  for (const trap of S.traps || []) if (isGroundTrap(trap) && trap.tile) {
    const [r, c] = trap.tile.split(",").map(Number);
    field.push({ kind: "trap", type: trap.type, r, c });
  }
  return field;
}
const finalToday = () => (typeof isLive === "function" && isLive() ? liveClock().dayNo : DAY) === 7;
// zones v1 (prototype): where a soldier is placed sets its job. Practice always uses them; real wars from ZONE_V1_FROM
const tuneV1Now = () => (typeof isLive === "function" && isLive() ? tuneV1For(liveClock().planDay) : true); // agency pass (practice always)
const zoneV1Now = () => (typeof isLive === "function" && isLive() ? zoneV1For(liveClock().planDay) : true);
const myZone = (r, q) => zoneOfTile(CASTLE[0], CASTLE[1], r, q);
// the rivals beside me (the nearest on each side): my army attacks them straight along the flank, not through the gates
const myBeside = () => sideNeighbours([CASTLE, ...RIVALS.map(r => r.pos)], 0, N).map(k => RIVALS[k - 1]);
// what each zone holds today: soldiers on the map by zone, whether the hero is there, and each wave's zone
function myJobs() {
  const out = { guard: 0, front: 0, hero: "front" };
  Object.keys(S.place || {}).forEach(k => { const ref = S.place[k], [r, q] = k.split(",").map(Number), z = myZone(r, q);
    if (ref === "champ") out.hero = z; else if (findUnit(ref)) out[z]++; });
  return out;
}
const finV2Now = () => (typeof isLive === "function" && isLive() ? finV2For(liveClock().planDay) : true);
const pactsEndToday = () => finalToday() && !finV2Now(); // before finV2 every pact ended at dawn on day 7; now they hold until only one alliance is left
function carriedPartners() { // players I was still allied with at the end of the last battle
  const live = isLive(), me = live ? LIVE.uid : "you", src = live ? activePairs(liveClock().planDay) : (S.pairs || []);
  return src.map(s => s.split("|")).filter(p => p.includes(me)).map(p => (p[0] === me ? p[1] : p[0])).filter(id => RIVALS.some(r => r.id === id));
}
function liveDiplomacy() {
  if (isLive()) return (LIVE && LIVE.diplomacy) || [];
  return (S && S.liveDip) || [];
}
function livePactsNow() {
  if (isLive()) return liveDiplomacy().filter(d => d.type === "pact");
  return (S && S.livePacts) || [];
}
function livePactPartners() { // lords I formed a live alliance with today (starting at tonight's battle)
  const me = isLive() ? LIVE.uid : "you", out = new Set();
  livePactsNow().forEach(p => { const m = p.members || []; if (m.includes(me)) m.forEach(id => { if (id !== me && RIVALS.some(r => r.id === id)) out.add(id); }); });
  return [...out];
}
const currentPartners = () => [...new Set([...carriedPartners(), ...livePactPartners()])].sort();
const allyShielded = id => !pactsEndToday() && (carriedPartners().includes(id) ? (S.pactAct || {})[id] !== "betray" : livePactPartners().includes(id));
// Betrayal plan: immediate from t = 0. Base betrayal can target 1 or both allies; Hero betrayal can target only 1 ally (and locks out betraying a second ally).
const betrayHeroTarget = () => carriedPartners().find(id => (S.pactAct || {})[id] === "betray" && (S.pactMode || {})[id] === "hero") || null;
const betrayAllBasesOn = () => { const ids = carriedPartners(); return ids.length >= 2 && !pactsEndToday() && ids.every(id => (S.pactAct || {})[id] === "betray" && ((S.pactMode || {})[id] || "base") === "base"); };
const betrayLockedTargets = () => { if (pactsEndToday() || !Object.values(S.pactAct || {}).includes("betray")) return []; return Object.keys(pactPlan().pbetray || {}); };
function pactPlan() { // what I've decided about each carried alliance: keep or betray ("base" | "hero") + optional custom taunt
  const ids = carriedPartners(), pbetray = {}, pbetrayTaunt = {};
  const heroId = betrayHeroTarget();
  ids.forEach(id => {
    if ((S.pactAct || {})[id] !== "betray") return;
    if (heroId && id !== heroId) return;
    pbetray[id] = heroId ? "hero" : "base";
    const raw = (S.pactTaunt || {})[id];
    if (raw && String(raw).trim()) pbetrayTaunt[id] = cleanBetrayTaunt(raw);
  });
  const pbetrayAt = Object.keys(pbetray).length ? normBetrayTime(S.pactTime) : null;
  return { pbetray, ...(Object.keys(pbetrayTaunt).length ? { pbetrayTaunt } : {}), ...(pbetrayAt ? { pbetrayAt } : {}) };
}

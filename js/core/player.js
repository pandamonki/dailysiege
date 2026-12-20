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
// Every wall occupies one tile. Its direction only affects the drawing.
function wallRefAt(r, c, except) {
  const id = S.place[`${r},${c}`];
  return id && id !== except && findWall(id) ? id : null;
}
function wallFree(r, c, dir, ref) {
  return wallTiles(r, c, dir).every(([a, b]) => {
    const key = `${a},${b}`;
    return zoneSet.has(key) && !groundTrapAt(key) && (!S.place[key] || S.place[key] === ref);
  });
}
// New and moved walls join the same way. Clear the old tile before looking for neighbours.
function setWallTile(wall, key) {
  if (placedAt(wall.id) === key) return;
  setMapTile(wall.id, key);
  const [r, c] = key.split(",").map(Number);
  const neighbours = (a, b) => [[a, b - 1], [a, b + 1], [a - 1, b], [a + 1, b]]
    .map(([y, x]) => findWall(S.place[`${y},${x}`]));
  const adjacent = neighbours(r, c);
  if (adjacent[0] || adjacent[1]) wall.dir = "h";
  else if (adjacent[2] || adjacent[3]) wall.dir = "v";
  adjacent.forEach((other, i) => {
    if (other && neighbours(...placedAt(other.id).split(",").map(Number)).filter(Boolean).length === 1) {
      other.dir = i < 2 ? "h" : "v";
    }
  });
}
function canPlaceOnTile(ref, key) {
  if (!zoneSet.has(key)) return false;
  const [r, c] = key.split(",").map(Number), wall = findWall(ref);
  if (wall) return wallFree(r, c, wall.dir, ref);
  if (wallRefAt(r, c)) return false;
  const occupant = S.place[key], trap = groundTrapAt(key);
  const defence = findTrap(ref);
  if (!defence && ref !== "champ" && !findUnit(ref)) return false;
  if (isGroundTrap(defence)) {
    return (!trap || trap.id === ref) && (!occupant || occupant === "champ" || !!findUnit(occupant));
  }
  return (!occupant || occupant === ref) && (!trap || ref === "champ" || !!findUnit(ref));
}
function placeOnMap(ref, key) {
  if (armyLocked()) return "Draft new orders to change your army.";
  if (findUnit(ref)) return moveSoldier(ref, "f:" + key);
  if (!canPlaceOnTile(ref, key)) return "That tile isn't free.";
  const wall = findWall(ref);
  if (wall) {
    if (!routeOpen(key, ref)) return NO_BLOCK;
    setWallTile(wall, key);
  } else setMapTile(ref, key);
  return null;
}
const planDayTag = () => (typeof isLive === "function" && isLive() ? (S && S.day) || "" : String(typeof DAY !== "undefined" ? DAY : 1));
const isSameDayUnit = u => !!(u && ((u.boughtDay && u.boughtDay === planDayTag()) || (!u.boughtDay && curDayNo() === 1)));
const unitValue = u => UNITS[u.type].cost;
const unitSellPrice = u => (isSameDayUnit(u) ? unitValue(u) : Math.floor(unitValue(u) * .25));
const isSameDayWall = w => !!(w && ((w.boughtDay && w.boughtDay === planDayTag()) || (!w.boughtDay && curDayNo() === 1)));
const wallSellPrice = w => (isSameDayWall(w) ? WALL_COST : Math.floor(WALL_COST / 2));
// Only editable planning choices belong in a reset or a private copy of a seal.
// Identity, progress, live diplomacy, history and save bookkeeping stay on S.
const PLAN_FIELDS = [
  "gold", "items", "itemBought", "shellAt", "gear", "castle", "defences", "unitUp",
  "owned", "walls", "traps", "place", "placeCastle", "placeN", "garrison", "wavesOpen",
  "tree", "ranks", "picks", "triggers", "ultArm", "bless",
  "stance", "strategy", "prio", "gprio", "rules", "uorders", "lists", "tgtOk",
  "offers", "replies", "terms", "pactAct", "pactWhen", "pactAll", "dipGold",
  "contract", "bets", "bids",
];
// All sword transfers in one battle settle together. Trading one Rapier for another
// keeps its slot. A new owner with a full inventory sells the oldest item.
function settleRapierItems(items, uid, transfers) {
  const out = (items || []).slice(0, ITEM_SLOTS);
  const received = transfers.some(r => r.to === uid), sent = transfers.some(r => r.from === uid);
  if (sent && !received) return { items: out.filter(k => k !== "rapier") };
  if (!received || out.includes("rapier")) return { items: out };
  const sold = out.length === ITEM_SLOTS ? out.shift() : null;
  out.push("rapier");
  return { items: out, sold };
}
function payRapierTransfers(state, uid, transfers) {
  const { items, sold } = settleRapierItems(state.items, uid, transfers);
  state.items = items;
  const refund = sold ? Math.floor(itemCost(sold) / 2) : 0;
  state.gold += refund;
  return refund;
}
function paySantaGift(state, item) {
  const items = state.items || (state.items = []);
  if (items.length < ITEM_SLOTS && !items.includes(item)) { items.push(item); return 0; }
  const gold = itemCost(item);
  state.gold += gold;
  return gold;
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
  const hpM = (u.type === "footman" && ut >= 2 ? 1.35 : 1) * (u.type === "knight" && ut >= 1 ? 1.5 : 1) * (u.type === "cart" && ut >= 1 ? 1.6 : 1);
  const atkM = u.type === "knight" && ut >= 2 ? 1.5 : 1;
  const fixed = u.type === "cart" || !!b.merc || !!b.tower;
  return { hp: Math.round(b.hp * hpM * (fixed ? 1 : 1 + .15 * (g.armour || 0))), atk: Math.round(b.atk * atkM * (fixed ? 1 : 1 + .15 * (g.weapon || 0))) };
};
// S.garrison holds three waves with three paid slots each. Every soldier belongs to the field, reserve or one unlocked wave.
const garrisonIds = () => (S.garrison || []).flatMap(w => w.slots).filter(Boolean);
const inGarrison = id => garrisonIds().includes(id);
const fieldCount = () => S.owned.length - garrisonCount(); // deployed and reserve share the six places
const garrisonCount = () => garrisonIds().length;
const mapV2Now = () => (typeof isLive === "function" && isLive() ? mapV2For(liveClock().week) : true); // the bigger fields, wall and trap limits (practice always)
const balV5Now = () => (typeof isLive === "function" && isLive() ? balV5For(liveClock().planDay) : true); // flat 20s waves, hero class, home healing, betrayal castle bonus
const waveV4Now = () => (typeof isLive === "function" && isLive() ? waveV4For(liveClock().planDay) : true); // "castle attacked" becomes "enemies reach my castle"
const wavesOpen = () => Math.max(0, Math.min(WAVE_COUNT, Math.floor(Number(S.wavesOpen) || 0)));
const waveOpen = i => Number.isInteger(i) && i >= 0 && i < wavesOpen();
const waveUnlockCost = () => WAVE_UNLOCK_COSTS[wavesOpen()];
const garrisonCap = () => WAVE_SLOTS * wavesOpen();
const armyCount = () => S.owned.length, armyRoom = () => FIELD_MAX + garrisonCap();
const supplyFull = () => armyCount() >= armyRoom();
const armyLocked = () => S.locked || (typeof isLive === "function" && isLive() && LIVE.readOnly);
const FIELD_FULL = "All six places are taken, including reserve. Swap with a soldier or send one to a wave.";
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
    for (const [j, id] of wave.slots.entries()) if (id) {
      if (!waveOpen(i) || j >= WAVE_SLOTS || used.has(id) || !ids.has(id)) return "Check the soldiers in your waves.";
      used.add(id);
    }
  }
  return fieldCount() > FIELD_MAX ? FIELD_FULL : null;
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
    if (field >= FIELD_MAX || !accept(p)) return false;
    field++;
    return true;
  });
  const reinforcements = Array.isArray(waves) ? waves.slice(0, WAVE_COUNT).map(w => {
    const units = Array.isArray(w?.units) ? w.units.slice(0, WAVE_SLOTS).filter(accept) : [];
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
function firstWavePlace() {
  for (const [i, w] of (S.garrison || []).slice(0, wavesOpen()).entries()) {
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
  if (to === "dep") {
    if (from.startsWith("f:")) return null;
    if (fieldCount() + Number(from.startsWith("w:")) > FIELD_MAX) return FIELD_FULL;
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

  const delta = other ? 0 : Number(from.startsWith("w:")) - Number(to.startsWith("w:"));
  if (delta >= 0 && fieldCount() + delta > FIELD_MAX) return FIELD_FULL;
  const guard = ref => S.uorders?.[ref] === "guard";
  function check(unit, place, assigned) {
    if (!UNIT_UP_KEYS.includes(unit.type)) return "Only recruited soldiers can move here.";
    if (place.startsWith("f:")) {
      const key = place.slice(2);
      if (!zoneSet.has(key) || wallRefAt(...key.split(",").map(Number))) return "That tile isn't free.";
      if (UNITS[unit.type].cool && unit.cool > 0) return `${UNITS[unit.type].name} is recharging.`;
      if (assigned && UNITS[unit.type].engine) return "Siege engines cannot take the assigned guard's place.";
    }
    return null;
  }
  const keepGuard = other ? guard(other.id) : guard(id), swapGuard = guard(id);
  const error = check(u, to, keepGuard) || (other && check(other, from, swapGuard));
  if (error || preview) return error;
  function put(place, ref, assigned) {
    if (place.startsWith("f:")) {
      const key = place.slice(2);
      if (ref) S.place[key] = ref;
      else delete S.place[key];
      if (ref && assigned) S.uorders[ref] = "guard";
    } else if (place.startsWith("w:")) {
      const [, i, j] = place.split(":").map(Number);
      S.garrison[i].slots[j] = ref;
    }
  }
  if (guard(id)) delete S.uorders[id];
  if (other && guard(other.id)) delete S.uorders[other.id];
  put(from, other?.id || null, swapGuard);
  put(to, id, keepGuard);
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
  const field = Object.entries(S.place).map(([k, ref]) => {
    const [r, c] = k.split(",").map(Number);
    if (ref === "champ") return { kind: "champ", r, c, order: S.uorders.champ || "army" };
    const u = findUnit(ref); if (u) return { kind: "unit", id: u.id, type: u.type, hp: u.hp ?? 1, r, c, order: S.uorders[u.id] || "army" };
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
    if (ref === "champ") out.hero = z; else if (findUnit(ref)) out[S.uorders && S.uorders[ref] === "guard" ? "guard" : z]++; });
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
// A disbanded ally still fights beside you tonight. Only a planned betrayal makes them a target.
const allyShielded = id => !pactsEndToday() && (carriedPartners().includes(id) ? (S.pactAct || {})[id] !== "betray" : livePactPartners().includes(id));
// betray the whole alliance: on when there are two or more carried allies and the lord picked it (S.pactAll holds the trigger)
const betrayAllOn = () => !!(S && S.pactAll && betrayV2Now() && carriedPartners().length >= 2 && !pactsEndToday());
function pactPlan() {
  const ids = carriedPartners(), pbetray = {}, all = betrayAllOn();
  if (ids.some(id => (S.pactAct || {})[id] === "break")) return { breaks: ids, pbetray };
  ids.forEach(id => { if (all) pbetray[id] = S.pactAll; else if ((S.pactAct || {})[id] === "betray") pbetray[id] = (S.pactWhen || {})[id] || betrayDefault(); });
  return { breaks: [], pbetray, ...(all ? { betrayAll: true } : {}) };
}

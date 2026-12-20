// The player's saved state: defaults, loading, migration, saving

// ================= state =================
const weekdayNow = () => ((new Date().getDay() + 6) % 7) + 1;
function practiceDay() { try { const v = +localStorage.getItem("lastbanner.pday"); if (v >= 1 && v <= 7) return v; } catch (e) {} return weekdayNow(); }
let DAY = practiceDay();
const STORE = "lastbanner.v4";
function freshState() {
  return {
    gold: 420, cls: "mage",
    ranks: { a1: 1, a2: 1, a3: 0, ult: 0 }, tree: emptyTree(), picks: {},
    triggers: { a1: TRIGGERS[1], a2: TRIGGERS[2], a3: TRIGGERS[3], ult: TRIGGERS[0] },
    owned: [{ id: "u1", type: "footman", hp: .6 }, { id: "u2", type: "bowman", hp: 1 }],
    slots: SLOT_START, traps: [],
    place: defaultPlace(["u1", "u2"]),
    stance: "opportunist", prio: PRIORITIES.slice(), rules: [],
    diplo: Object.fromEntries(RIVALS.map(r => [r.id, { rel: r.id === "p1" ? "ally" : "neutral", betray: "Never", clues: [] }])),
    locked: false,
    gear: { weapon: 1, armour: 0, charm: 0 }, defences: { walls: 0, tower: 0 }, unitUp: {},
    castle: 1, buildings: { barracks: 1, blacksmith: 1, shop: 1 }, items: [], walls: [], banner: defaultBanner(), pairs: [], pactAct: {}, pactMode: {}, pactTaunt: {}, xp: 0,
  };
}
function newPlayerState() {
  return { gold: START_GOLD, cls: "warrior", ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, tree: emptyTree(), picks: {}, triggers: { a1: TRIGGERS[1], a2: TRIGGERS[2], a3: TRIGGERS[0], ult: TRIGGERS[1] },
    owned: [], slots: SLOT_START, traps: [], place: defaultPlace([]), stance: "skirmish", prio: PRIORITIES.slice(), rules: [],
    diplo: {}, locked: false, phase: "muster", gear: { weapon: 0, armour: 0, charm: 0 }, defences: { walls: 0, tower: 0 }, unitUp: {},
    castle: 1, buildings: { barracks: 1, blacksmith: 1, shop: 1 }, items: [], walls: [], banner: defaultBanner(), pairs: [], pactAct: {}, pactMode: {}, pactTaunt: {}, xp: 0, lvl: 1, gain: 0, ob: 1 };
}
function defaultPlace(ids) {
  const sp = typeof zoneV1Now === "function" && zoneV1Now() && zoneSet && zoneSet.size ? zoneSpots(CASTLE, N, zoneSet, Array(FIELD_MAX).fill("front")) : armySpots(CASTLE, N), out = { [sp.champ.join(",")]: "champ" };
  ids.forEach((id, i) => { if (sp.units[i]) out[sp.units[i].join(",")] = id; });
  return out;
}
let S;
const OLDTXT = { "My champion's HP < 30%": "My hero's HP < 30%", "Retreat champion to castle": "Retreat hero to castle", "Enemy champions": "Enemy heroes" };
function migrateS(s) { if (!s) return; if (!s.rapierFix) { s.rapierFix = 1; if ((s.items || []).includes("rapier")) { s.items = s.items.filter(k => k !== "rapier"); s.gold = (s.gold || 0) + 1; } } // one-off: the rapier was briefly sold for 1g by a pricing bug
  (s.owned || []).forEach(u => { u.hp = 1; }); if (s.traps && s.traps.some(t => !TRAPS[t.type])) { s.traps.filter(t => !TRAPS[t.type]).forEach(t => { Object.keys(s.place || {}).forEach(k => { if (s.place[k] === t.id) delete s.place[k]; }); s.gold = (s.gold || 0) + 20; }); s.traps = s.traps.filter(t => TRAPS[t.type]); } if (s.prio && s.prio.length > 5) s.prio = s.prio.slice(0, 5); const m = x => OLDTXT[x] || x; (s.rules || []).forEach(r => { r.if = m(r.if); r.then = m(r.then); }); if (s.prio) s.prio = s.prio.map(m); }
let sel = null, sheet = null;
// drop placements that fall outside the current deployment field (the map changes size with the player count)
function ensureBuildings() {
  if (!S) return;
  S.buildings = Object.assign({ barracks: 1, blacksmith: 1, shop: 1 }, S.buildings || {});
  BUILDING_KEYS.forEach(k => { S.buildings[k] = Math.max(1, Math.min(3, S.buildings[k] | 0 || 1)); });
  if (!zoneSet || !zoneSet.size) return;
  const used = new Set(Object.keys(S.place || {}));
  const missing = BUILDING_KEYS.filter(k => !Object.values(S.place || {}).includes("b-" + k));
  if (!missing.length) return;
  const spots = buildingSpots(CASTLE, N, zoneSet, used);
  missing.forEach(k => {
    const pt = spots[k];
    if (pt && !S.place[pt.join(",")]) { S.place[pt.join(",")] = "b-" + k; used.add(pt.join(",")); }
    else {
      const fb = [...zoneSet].find(tk => !S.place[tk]);
      if (fb) { S.place[fb] = "b-" + k; used.add(fb); }
    }
  });
}
function sanitizePlace() {
  dedupePlace(S.place);
  Object.keys(S.place || {}).forEach(k => { if (!zoneSet.has(k)) delete S.place[k]; });
  (S.walls || []).forEach(w => { const k = Object.keys(S.place).find(x => S.place[x] === w.id); if (k) { const [r, c] = k.split(",").map(Number); if (!wallTiles(r, c, w.dir).every(([a, b]) => zoneSet.has(`${a},${b}`))) delete S.place[k]; } });
  if (!Object.values(S.place).includes("champ")) { const sp = armySpots(CASTLE, N), k = sp.champ.join(","); if (zoneSet.has(k) && !S.place[k]) S.place[k] = "champ"; }
  ensureBuildings();
}
function save() { if (typeof inLobby === "function" && inLobby()) { queueSave(false); return; } if (typeof isLive === "function" && isLive()) { queueSave(false); return; } try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) {} }

// Called once from main.js, after every script has loaded
function initState() {
  try { S = JSON.parse(localStorage.getItem(STORE)) || freshState(); } catch (e) { S = freshState(); }
  migrateS(S);
  S.gear = S.gear || { weapon: 0, armour: 0, charm: 0 }; S.defences = S.defences || { walls: 0, tower: 0 }; S.unitUp = S.unitUp || {};
  S.buildings = Object.assign({ barracks: 1, blacksmith: 1, shop: 1 }, S.buildings || {});
  sanitizePlace(); ensureDip(); window.__stateReady = true;
}

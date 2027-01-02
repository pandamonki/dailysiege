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
    gear: { weapon: 1, armour: 0, charm: 0 }, defences: { traps: 0, tower: 0 }, unitUp: {},
    castle: 1, items: [], walls: [], banner: defaultBanner(), pairs: [], pactAct: {}, pactMode: {}, pactTaunt: {}, xp: 0,
  };
}
function newPlayerState() {
  return { gold: START_GOLD, cls: "warrior", ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, tree: emptyTree(), picks: {}, triggers: { a1: TRIGGERS[1], a2: TRIGGERS[2], a3: TRIGGERS[0], ult: TRIGGERS[1] },
    owned: [], slots: SLOT_START, traps: [], place: defaultPlace([]), stance: "skirmish", prio: PRIORITIES.slice(), rules: [],
    diplo: {}, locked: false, phase: "muster", gear: { weapon: 0, armour: 0, charm: 0 }, defences: { traps: 0, tower: 0 }, unitUp: {},
    castle: 1, items: [], walls: [], banner: defaultBanner(), pairs: [], pactAct: {}, pactMode: {}, pactTaunt: {}, xp: 0, lvl: 1, gain: 0, ob: 1 };
}
function defaultPlace(ids) {
  const sp = zoneSet && zoneSet.size ? zoneSpots(CASTLE, N, zoneSet, Array(FIELD_MAX).fill("front")) : armySpots(CASTLE, N), out = { [sp.champ.join(",")]: "champ" };
  ids.forEach((id, i) => { if (sp.units[i]) out[sp.units[i].join(",")] = id; });
  return out;
}
let S;
const OLDTXT = { "My champion's HP < 30%": "My hero's HP < 30%", "Retreat champion to castle": "Retreat hero to castle", "Enemy champions": "Enemy heroes" };
function migrateS(s) { if (!s) return;
  (s.owned || []).forEach(u => { u.hp = 1; }); if (s.traps && s.traps.some(t => !TRAPS[t.type])) { s.traps.filter(t => !TRAPS[t.type]).forEach(t => { Object.keys(s.place || {}).forEach(k => { if (s.place[k] === t.id) delete s.place[k]; }); s.gold = (s.gold || 0) + 20; }); s.traps = s.traps.filter(t => TRAPS[t.type]); } if (s.prio && s.prio.length > 5) s.prio = s.prio.slice(0, 5); const m = x => OLDTXT[x] || x; (s.rules || []).forEach(r => { r.if = m(r.if); r.then = m(r.then); }); if (s.prio) s.prio = s.prio.map(m); }
let sel = null, sheet = null;
// drop placements that fall outside the current deployment field (the map changes size with the player count)
function sanitizePlace() {
  dedupePlace(S.place);
  const moved = (castle, size) => castle && (castle[0] !== CASTLE[0] || castle[1] !== CASTLE[1] || (size && size !== N));
  const myMoved = moved(S.placeCastle, S.placeN);
  const hadPlacedDefs = myMoved && ((S.walls || []).some(w => !!placedAt(w.id)) || (S.traps || []).some(t => !!placedAt(t.id)));
  if (zoneSet?.size && (myMoved || moved(S.daySnap?.placeCastle, S.daySnap?.placeN) || moved(S.sealedStart?.placeCastle, S.sealedStart?.placeN) || moved(S.sealedSnap?.castle, S.sealedSnap?.mapN))) {
    remapPlanningState(S, S.placeCastle || CASTLE, S.placeN || N, CASTLE, N, zoneSet);
    if (myMoved && typeof isLive === "function" && isLive() && typeof modeDef === "function" && typeof currentWarModeId === "function" && modeDef(currentWarModeId()).rankedSeats) {
      const tag = typeof planDayTag === "function" ? planDayTag() : "";
      if (tag && S._climbMovedTag !== tag) {
        S._climbMovedTag = tag;
        if (typeof toast === "function") toast(`Ranked Climb: your castle moved by rank${hadPlacedDefs ? " — walls, towers, and traps returned to reserve" : ""}.`);
      }
    }
  }
  Object.keys(S.place || {}).forEach(k => { if (!zoneSet.has(k) || isGroundTrap(findTrap(S.place[k]))) delete S.place[k]; });
  const trapped = new Set();
  for (const t of S.traps || []) if (t.tile) {
    const ref = S.place[t.tile];
    if (!isGroundTrap(t) || !zoneSet.has(t.tile) || trapped.has(t.tile) || (ref && ref !== "champ" && !findUnit(ref))) delete t.tile;
    else trapped.add(t.tile);
  }
  (S.walls || []).forEach(w => { const k = Object.keys(S.place).find(x => S.place[x] === w.id); if (k) { const [r, c] = k.split(",").map(Number); if (!wallTiles(r, c, w.dir).every(([a, b]) => zoneSet.has(`${a},${b}`))) delete S.place[k]; } });
  if (!Object.values(S.place).includes("champ")) { const sp = armySpots(CASTLE, N), k = sp.champ.join(","); if (zoneSet.has(k) && !S.place[k]) S.place[k] = "champ"; }
  if (CASTLE && zoneSet && zoneSet.size) { S.placeCastle = CASTLE.slice(); S.placeN = N; }
}
function save() { if (WAR_VIEW || replay?.planningMap) return; if (typeof inLobby === "function" && inLobby()) { queueSave(false); return; } if (typeof isLive === "function" && isLive()) { queueSave(false); return; } try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) {} }

// Called once from main.js, after every script has loaded
function initState() {
  try { S = JSON.parse(localStorage.getItem(STORE)); } catch (e) { S = null; }
  setupPractice();
  if (!S) S = freshState();
  migrateS(S);
  S.gear = S.gear || { weapon: 0, armour: 0, charm: 0 }; S.defences = S.defences || { traps: 0, tower: 0 }; if (S.defences.traps == null) S.defences.traps = 0; delete S.defences.walls; S.unitUp = S.unitUp || {};
  sanitizePlace(); ensureDip(); ensureDaySnap(false); window.__stateReady = true;
}

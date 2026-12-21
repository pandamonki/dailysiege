// The player's saved state: defaults, loading, migration, saving

// ================= state =================
const weekdayNow = () => ((new Date().getDay() + 6) % 7) + 1;
function isPreviewHost() { try { return /--[a-z0-9-]+\.web\.app$/.test(location.hostname) || /[?&]preview\b/.test(location.search); } catch (e) { return false; } }
function practiceDay() { try { const v = +localStorage.getItem("lastbanner.pday"); if (v >= 1 && v <= 7) return v; } catch (e) {} return isPreviewHost() ? 5 : weekdayNow(); }
let DAY = practiceDay();
const STORE = "lastbanner.v4";
const storeKey = () => (isPreviewHost() ? "lastbanner.preview.d5" : STORE);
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
    castle: 1, items: [], walls: [], banner: defaultBanner(), pairs: [], pactAct: {}, pactMode: {}, pactTaunt: {}, xp: 0,
  };
}
function newPlayerState() {
  return { gold: START_GOLD, cls: "warrior", ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, tree: emptyTree(), picks: {}, triggers: { a1: TRIGGERS[1], a2: TRIGGERS[2], a3: TRIGGERS[0], ult: TRIGGERS[1] },
    owned: [], slots: SLOT_START, traps: [], place: defaultPlace([]), stance: "skirmish", prio: PRIORITIES.slice(), rules: [],
    diplo: {}, locked: false, phase: "muster", gear: { weapon: 0, armour: 0, charm: 0 }, defences: { walls: 0, tower: 0 }, unitUp: {},
    castle: 1, items: [], walls: [], banner: defaultBanner(), pairs: [], pactAct: {}, pactMode: {}, pactTaunt: {}, xp: 0, lvl: 1, gain: 0, ob: 1 };
}
function defaultPlace(ids) {
  const sp = typeof zoneV1Now === "function" && zoneV1Now() && zoneSet && zoneSet.size ? zoneSpots(CASTLE, N, zoneSet, Array(FIELD_MAX).fill("front")) : armySpots(CASTLE, N), out = { [sp.champ.join(",")]: "champ" };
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
  if (zoneSet?.size && (moved(S.placeCastle, S.placeN) || moved(S.daySnap?.placeCastle, S.daySnap?.placeN) || moved(S.sealedStart?.placeCastle, S.sealedStart?.placeN) || moved(S.sealedSnap?.castle, S.sealedSnap?.mapN))) {
    remapPlanningState(S, S.placeCastle || CASTLE, S.placeN || N, CASTLE, N, zoneSet);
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
function save() { if (WAR_VIEW || replay?.planningMap) return; if (typeof inLobby === "function" && inLobby()) { queueSave(false); return; } if (typeof isLive === "function" && isLive()) { queueSave(false); return; } try { localStorage.setItem(storeKey(), JSON.stringify(S)); } catch (e) {} }

function previewDay5State() {
  const fieldIds = ["u1", "u2", "u3", "u4", "u5", "u6"];
  const place = defaultPlace(fieldIds);
  const owned = [
    { id: "u1", type: "knight", hp: 1 }, { id: "u2", type: "raider", hp: 1 },
    { id: "u3", type: "sniper", hp: 1 }, { id: "u4", type: "mage", hp: 1 },
    { id: "u5", type: "cleric", hp: 1 }, { id: "u6", type: "ram", hp: 1 },
    { id: "u7", type: "footman", hp: 1 }, { id: "u8", type: "bowman", hp: 1 },
    { id: "u9", type: "raider", hp: 1 }, { id: "u10", type: "cleric", hp: 1 },
  ];
  const traps = [{ id: "t1", type: "tower", tk: "tower2" }];
  const walls = [];
  const free = [...(zoneSet || [])].filter(k => !place[k] && k !== CASTLE.join(","));
  const t1Tile = free.shift();
  if (t1Tile) place[t1Tile] = "t1";
  const spikeTile = free.shift();
  if (spikeTile) traps.push({ id: "t2", type: "spike", tile: spikeTile });
  const wallFree = free.filter(k => { const [r, c] = k.split(",").map(Number); return Math.abs(r - CASTLE[0]) > 1 || Math.abs(c - CASTLE[1]) > 1; });
  for (let i = 0; i < 2 && wallFree.length; i++) {
    const wk = wallFree.shift(), wid = "w" + (i + 1);
    walls.push({ id: wid, dir: "h" });
    place[wk] = wid;
  }
  return {
    gold: 850, cls: "warrior", lvl: 14, xp: 0, gain: 0, ob: 0,
    ranks: { a1: 2, a2: 2, a3: 2, ult: 1 },
    tree: typeof autoTree === "function" ? autoTree(14, 1, "warrior") : emptyTree(),
    picks: {}, triggers: { a1: TRIGGERS[1], a2: TRIGGERS[2], a3: TRIGGERS[3], ult: TRIGGERS[0] },
    owned, slots: FIELD_MAX, wavesOpen: 2,
    garrison: [
      { when: "time", at: 20, order: "front", rush: true, slots: ["u7", "u8"] },
      { when: "time", at: 40, order: "front", rush: true, slots: ["u9", "u10"] },
    ],
    traps, place, walls,
    stance: "aggressive", prio: PRIORITIES.slice(), rules: [],
    lists: { hostile: ["p3", "p4", "p5"], neutral: ["p6", "p7"] }, tgtOk: true,
    diplo: Object.fromEntries(RIVALS.map(r => [r.id, { rel: r.id === "p1" || r.id === "p2" ? "ally" : "neutral", betray: "Never", clues: [] }])),
    locked: false, ultArm: true, santaRapier: true,
    gear: { weapon: 2, armour: 2, charm: 1 }, defences: { walls: 1, tower: 1 }, unitUp: {},
    castle: 2, items: ["daedalus", "vanguard"], banner: defaultBanner(),
    pairs: ["p1|you", "p2|you", "p1|p2", "p3|p4"], pactAct: {}, pactMode: {}, pactTaunt: {},
  };
}
// Called once from main.js, after every script has loaded
function initState() {
  try { S = JSON.parse(localStorage.getItem(storeKey())); } catch (e) { S = null; }
  if (isPreviewHost() && !S) DAY = 5;
  setupPractice();
  if (!S) S = isPreviewHost() ? previewDay5State() : freshState();
  if (isPreviewHost()) PRACTICE_PICKED = true;
  migrateS(S);
  S.gear = S.gear || { weapon: 0, armour: 0, charm: 0 }; S.defences = S.defences || { walls: 0, tower: 0 }; S.unitUp = S.unitUp || {};
  sanitizePlace(); ensureDip(); ensureDaySnap(false); window.__stateReady = true;
}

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
const placedAt = ref => Object.keys(S.place).find(k => S.place[k] === ref);
const planDayTag = () => (typeof isLive === "function" && isLive() ? (S && S.day) || "" : String(typeof DAY !== "undefined" ? DAY : 1));
const isSameDayUnit = u => !!(u && ((u.boughtDay && u.boughtDay === planDayTag()) || (!u.boughtDay && curDayNo() === 1)));
const unitValue = u => UNITS[u.type].cost;
const unitSellPrice = u => (isSameDayUnit(u) ? unitValue(u) : Math.floor(unitValue(u) * .25));
const isSameDayWall = w => !!(w && ((w.boughtDay && w.boughtDay === planDayTag()) || (!w.boughtDay && curDayNo() === 1)));
const wallSellPrice = w => (isSameDayWall(w) ? WALL_COST : Math.floor(WALL_COST / 2));
const SNAP_SKIP = new Set(["daySnap", "sealedSnap", "locked", "paid", "gain", "ob", "sells", "spin", "spinSeen", "spinSeed", "invSeen", "partSeen", "mercSeen", "mercIntro", "twSeen"]);
function planSnapshot(s) {
  const out = {};
  Object.keys(s || {}).forEach(k => { if (!SNAP_SKIP.has(k)) out[k] = s[k]; });
  return JSON.parse(JSON.stringify(out));
}
function day1FreshSnap() {
  const prev = S, ck = liveClock(), base = freshLiveState(ck);
  base.cls = prev.cls || "warrior";
  base.banner = prev.banner ? JSON.parse(JSON.stringify(prev.banner)) : defaultBanner();
  base.ob = prev.ob || 0;
  S = base;
  try { sanitizePlace(); ensureDip(); } finally { S = prev; }
  return Object.assign(planSnapshot(base), { _tag: planDayTag(), _v: 2 });
}
function isCorruptBaselineSnap(snap) {
  if (!snap || typeof snap !== "object") return true;
  if (!(typeof isLive === "function" && isLive() && typeof liveClock === "function")) return false;
  const ck = liveClock();
  if (!ck || ck.dayNo <= 1) return false;
  const emptyArmy = !(snap.owned || []).length && !(snap.items || []).length && (snap.castle || 1) <= 1
    && !(snap.walls || []).length && !(snap.traps || []).length && treeSpentAll(snap.tree) === 0;
  if (!emptyArmy) return false;
  // Check if the player actually had carried assets from prior days or yesterday's battle
  const hasCarried = !!(S && ((S.owned || []).some(u => !isSameDayUnit(u)) || (S.walls || []).some(w => !isSameDayWall(w))));
  if (hasCarried) return true;
  const prevKey = Object.keys((typeof LIVE === "object" && LIVE && LIVE.battles) || {}).filter(k => LIVE.battles[k].week === ck.week && k < ck.planDay).sort().pop();
  const prevPlan = prevKey && LIVE.battles[prevKey].inputs && (LIVE.battles[prevKey].inputs.plans || []).find(p => p.pid === LIVE.uid);
  if (!prevPlan || prevPlan.noOrders) return false;
  const hadPrev = (prevPlan.pieces || []).some(pc => pc.kind === "unit" || pc.kind === "wall" || pc.kind === "trap")
    || (prevPlan.items || []).length > 0 || (prevPlan.castleTier || 1) > 1 || treeSpentAll(prevPlan.tree) > 0;
  return hadPrev;
}
function ensureDaySnap(force) {
  if (!S || S.lobbyPrep) return;
  const tag = planDayTag();
  if (typeof isLive === "function" && isLive() && typeof liveClock === "function" && liveClock().dayNo === 1 && typeof freshLiveState === "function") {
    if (!force && S.daySnap && S.daySnap._tag === tag && S.daySnap._v === 2) return;
    S.daySnap = day1FreshSnap();
    return;
  }
  if (!force && S.daySnap && S.daySnap._tag === tag && !isCorruptBaselineSnap(S.daySnap)) return;
  S.daySnap = Object.assign(planSnapshot(S), { _tag: tag });
}
function hasPlanChanges() {
  if (!S || !S.daySnap || S.daySnap._tag !== planDayTag()) return false;
  const a = planSnapshot(S), b = Object.assign({}, S.daySnap); delete b._tag; delete b._v;
  return JSON.stringify(a) !== JSON.stringify(b);
}
const unitStats = (u, upMap) => {
  const b = UNITS[u.type], g = (S && S.gear) || {}, ut = unitUpTier(upMap !== undefined ? upMap : (S && S.unitUp), u.type);
  const hpM = (u.type === "footman" && ut >= 2 ? 1.35 : 1) * (u.type === "knight" && ut >= 1 ? 1.5 : 1) * (u.type === "cart" && ut >= 1 ? 1.6 : 1);
  const atkM = u.type === "knight" && ut >= 2 ? 1.5 : 1;
  const fixed = u.type === "cart" || !!b.merc || !!b.tower;
  return { hp: Math.round(b.hp * hpM * (fixed ? 1 : 1 + .15 * (g.armour || 0))), atk: Math.round(b.atk * atkM * (fixed ? 1 : 1 + .15 * (g.weapon || 0))) };
};
// the garrison: S.garrison = three waves { when, at, slots: [unit id | null, x3] }. A soldier is on the field (placed on the map) or in a wave, never both.
const garrisonIds = () => (S.garrison || []).flatMap(w => w.slots).filter(Boolean);
const inGarrison = id => garrisonIds().includes(id);
const fieldCount = () => S.owned.filter(u => !inGarrison(u.id)).length; // soldiers that go onto the map: limited by supply (beds)
const garrisonCount = () => garrisonIds().length;
const mapV2Now = () => (typeof isLive === "function" && isLive() ? mapV2For(liveClock().week) : true); // the bigger fields, wall and trap limits (practice always)
const supplyV2Now = () => (typeof isLive === "function" && isLive() ? supplyV2For(liveClock().planDay) : true); // practice always uses bought waves
const waveV2Now = () => (typeof isLive === "function" && isLive() ? waveV2For(liveClock().planDay) : true); // waves defend first and follow the army plan: no orders of their own
const waveV3Now = () => (typeof isLive === "function" && isLive() ? waveV3For(liveClock().planDay) : true); // each wave has its own deadline (WAVE_FORCE_AT)
const balV5Now = () => (typeof isLive === "function" && isLive() ? balV5For(liveClock().planDay) : true); // flat 20s waves, hero class, home healing, betrayal castle bonus
const waveV4Now = () => (typeof isLive === "function" && isLive() ? waveV4For(liveClock().planDay) : true); // "castle attacked" becomes "enemies reach my castle"
const wavesOpen = () => (supplyV2Now() ? Math.max(0, Math.min(WAVE_COUNT, S.wavesOpen || 0)) : WAVE_COUNT);
const waveOpen = i => i < wavesOpen();
const waveUnlockCost = () => WAVE_UNLOCK_COSTS[wavesOpen()]; // the next wave's price (undefined once all are open)
const garrisonCap = () => WAVE_SLOTS * wavesOpen();
// the top chip: every soldier you own (field and waves) out of all the room you have (the field plus each unlocked wave); before the wave rules, the field alone
const armyCount = () => (supplyV2Now() ? S.owned.length : fieldCount()), armyRoom = () => (supplyV2Now() ? S.slots + garrisonCap() : S.slots);
const supplyFull = () => fieldCount() >= S.slots && garrisonCount() >= garrisonCap();
function ensureGarrison() {
  const cw = cleanWaves(S.garrison), seen = new Set();
  S.garrison = cw.map((w, i) => { const old = (S.garrison && S.garrison[i] && S.garrison[i].slots) || [];
    return { when: w.when, at: w.at, order: w.order, rush: w.rush, slots: [...Array(WAVE_SLOTS)].map((_, j) => { const id = old[j], u = id && S.owned.find(x => x.id === id); if (!u || seen.has(id)) return null; seen.add(id); return id; }) }; });
  if (supplyV2Now()) supplyV2Fix();
}
// the first time the new supply rules apply to a save: refund beds, fix the field at FIELD_MAX, and keep any waves already holding soldiers open for free
function supplyV2Fix() {
  if (S.sup2) { S.slots = FIELD_MAX; S.garrison.forEach((w, i) => { if (!waveOpen(i)) w.slots = w.slots.map(() => null); }); return; }
  let refund = 0; for (let n = SLOT_START; n < (S.slots || SLOT_START); n++) refund += SLOT_COSTS[n] || 0;
  S.gold = (S.gold || 0) + refund; S.slots = FIELD_MAX;
  S.wavesOpen = 0; S.garrison.forEach((w, i) => { if (w.slots.some(Boolean)) S.wavesOpen = i + 1; });
  const extra = () => S.owned.filter(u => !inGarrison(u.id)).sort((a, b) => (placedAt(a.id) ? 1 : 0) - (placedAt(b.id) ? 1 : 0)); // reserve before placed
  while (fieldCount() > FIELD_MAX) { // too many soldiers for the field: into an open wave, else open the next wave free, else refund the soldier
    if (garrisonCount() < garrisonCap()) toGarrison(extra()[0].id);
    else if (S.wavesOpen < WAVE_COUNT) S.wavesOpen++;
    else { const u = extra()[0], k = placedAt(u.id); if (k) delete S.place[k]; S.gold += unitValue(u); refund += unitValue(u); S.owned = S.owned.filter(x => x !== u); }
  }
  S.sup2 = 1;
  if (refund && typeof toast === "function") toast(`Supply beds are gone: ${refund} gold refunded. You can field ${FIELD_MAX} soldiers and buy reinforcement waves.`);
}
function unGarrison(id) { (S.garrison || []).forEach(w => w.slots.forEach((x, j) => { if (x === id) w.slots[j] = null; })); }
function toGarrison(id) { // first free slot, earliest wave first; the unit leaves the map
  for (const w of S.garrison.slice(0, wavesOpen())) { const j = w.slots.indexOf(null); if (j > -1) { w.slots[j] = id; const k = placedAt(id); if (k) delete S.place[k]; return true; } } return false;
}
// put a soldier into a wave (slot optional: the first free one); false with a reason if it can't go
function assignWave(id, w, slot) {
  const u = findUnit(id), wv = S.garrison[w]; if (!u || !wv) return "No such soldier."; if (!waveOpen(w)) return `Wave ${w + 1} is locked. Unlock it first.`;
  const j = slot != null ? slot : wv.slots.indexOf(null); if (j < 0 || j >= WAVE_SLOTS) return `Wave ${w + 1} is full.`;
  const old = wv.slots[j]; unGarrison(id); const k = placedAt(id); if (k) delete S.place[k];
  wv.slots[j] = id; if (old && old !== id) { /* the soldier it replaces goes back to reserve */ }
  return null;
}
// the first free tile of your field, nearest your army's usual spots first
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
function autoPlace(id) {
  const sp = zoneV1Now() ? zoneSpots(CASTLE, N, zoneSet, Array(FIELD_MAX).fill("front")) : armySpots(CASTLE, N), pref = sp.units.map(x => x.join(",")), dist = k => { const [r, c] = k.split(",").map(Number); return hyp(r - CASTLE[0], c - CASTLE[1]); };
  const free = k => zoneSet.has(k) && !S.place[k] && !wallRefAt(...k.split(",").map(Number)) && (!findWall(id) || routeOpen(k, id));
  const k = pref.find(free) || [...zoneSet].filter(free).sort((x, y) => dist(x) - dist(y) || (x < y ? -1 : 1))[0];
  if (!k) return false; S.place[k] = id; return true;
}
// move a soldier onto the map / back to reserve; each returns a reason when it can't
function deployUnit(id) {
  const u = findUnit(id); if (!u) return "No such soldier."; if (UNITS[u.type].cool && u.cool > 0) return `${UNITS[u.type].name} is recharging for ${u.cool} more day${u.cool > 1 ? "s" : ""}.`;
  if (inGarrison(id) && fieldCount() >= S.slots) return "Your field supply is full.";
  if (!placedAt(id) && !autoPlace(id)) return "There is no free ground in your field.";
  unGarrison(id); return null;
}
function reserveUnit(id) {
  if (!findUnit(id)) return "No such soldier."; if (inGarrison(id) && fieldCount() >= S.slots) return "Your field supply is full.";
  unGarrison(id); const k = placedAt(id); if (k) delete S.place[k]; return null;
}
const garrisonPlan = () => (S.garrison || []).slice(0, wavesOpen()).map(w => ({ when: w.when, at: w.at, order: w.order, rush: w.rush !== false, units: w.slots.map(id => id && S.owned.find(u => u.id === id)).filter(Boolean).map(u => ({ type: u.type, id: u.id, hp: u.hp ?? 1 })) }));
const pieces = () => ["champ", ...S.owned.filter(u => !inGarrison(u.id)).map(u => u.id), ...(S.walls || []).map(w => w.id), ...S.traps.map(t => t.id)];
const unplaced = () => pieces().filter(p => !placedAt(p));
const findUnit = id => S.owned.find(u => u.id === id);
const trapCount = tower => S.traps.filter(t => (t.type === "tower") === tower).length, trapRoom = k => trapCount(k === "tower") < (k === "tower" ? TOWER_CAP : TRAP_CAP);
const towerKey = t => t && t.tk && UNITS[t.tk] && UNITS[t.tk].tower ? t.tk : "tower", trapName = t => t.type === "tower" ? UNITS[towerKey(t)].name : TRAPS[t.type].name;
const findTrap = id => S.traps.find(t => t.id === id);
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
const TAUNT_MAX = 40, cleanTaunt = s => String(s == null ? "" : s).replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, TAUNT_MAX); // victory (tv) and elimination (te) taunts live on the banner, so they travel with the lord everywhere the banner goes
function defaultBanner() { return { pat: "solid", c1: null, c2: "#ecdcb4", em: "none" }; }
function dedupePlace(place) { // a piece can only stand on one tile; if an old tile survived a merged save, the later (newer) one wins
  const seen = new Set(); Object.keys(place || {}).reverse().forEach(k => { const ref = place[k]; if (seen.has(ref)) delete place[k]; else seen.add(ref); }); return place;
}
function myPieces() {
  dedupePlace(S.place);
  return Object.entries(S.place).map(([k, ref]) => {
    const [r, c] = k.split(",").map(Number);
    if (ref === "champ") return { kind: "champ", r, c, order: S.uorders.champ || "army" };
    const u = findUnit(ref); if (u) return { kind: "unit", id: u.id, type: u.type, hp: u.hp ?? 1, r, c, order: S.uorders[u.id] || "army" };
    const w = findWall(ref); if (w) return { kind: "wall", r, c, dir: w.dir };
    const tr = findTrap(ref); return tr ? { kind: "trap", type: tr.type, r, c, ...(tr.type === "tower" ? { tk: towerKey(tr) } : {}) } : null;
  }).filter(Boolean);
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
// an ally can't be put on the target list unless the pact is set to Betray (or Break) for this battle
const allyShielded = id => !pactsEndToday() && (livePactPartners().includes(id) || (carriedPartners().includes(id) && !(breakV2Now() ? ["betray"] : ["betray", "break"]).includes((S.pactAct || {})[id]))); // breakV2: a disbanded ally still fights beside you tonight, so only a betrayal makes them a target
// betray the whole alliance: on when there are two or more carried allies and the lord picked it (S.pactAll holds the trigger)
const betrayAllOn = () => !!(S && S.pactAll && betrayV2Now() && carriedPartners().length >= 2 && !pactsEndToday());
function pactPlan() { // what I've decided about each carried alliance: keep, break at the start, or betray when the set condition is met
  const breaks = [], pbetray = {}, all = betrayAllOn();
  carriedPartners().forEach(id => { const a = (S.pactAct || {})[id]; if (a === "break") breaks.push(id); else if (all) pbetray[id] = S.pactAll; else if (a === "betray") pbetray[id] = (S.pactWhen || {})[id] || betrayDefault(); });
  return { breaks, pbetray, ...(all ? { betrayAll: true } : {}) };
}

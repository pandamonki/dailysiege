// Roster, names, standings, hero levels and income from past battles

// ----- roster -----
const rosterFor = week => wRoster(LIVE, week);
const capFor = week => wCap(LIVE, week);
const isLive = () => gameMode === "friends" && !lobbyOpen(LIVE.config) && !!LIVE.config && !!LIVE.uid && !!LIVE.players[LIVE.uid] && rosterFor(liveClock().week).some(p => p.uid === LIVE.uid);
const nameOf = uid => (uid === LIVE.uid ? "You" : (LIVE.names[uid] && LIVE.names[uid].name) || "A player");
function applyNicks() { for (const [uid, p] of Object.entries(LIVE.players)) { const l = lordLabel(p); if (l) LIVE.names[uid] = Object.assign({}, LIVE.names[uid], { name: l }); }
  if (LIVE.names[LIVE.uid] && LIVE.names[LIVE.uid].name && (isLive() || inLobby())) MY_NAME = LIVE.names[LIVE.uid].name; }
const NAME_DRAFT = {};
document.addEventListener("input", e => { const id = e.target && e.target.id; if ((id === "taunt-tv" || id === "taunt-te") && S) { S.banner = { ...(S.banner || defaultBanner()), [id.slice(6)]: cleanTaunt(e.target.value) }; if (typeof save === "function") save(); } }); // the taunts are saved with the rest of your registration or banner
document.addEventListener("input", e => { if (e.target && (e.target.id === "mynick" || e.target.id === "myreal")) NAME_DRAFT[e.target.id] = e.target.value; });
function nameForm(note, withSave = true) { const p = LIVE.players[LIVE.uid] || {}, v = (id, k) => esc(NAME_DRAFT[id] ?? p[k] ?? "");
  return `<div class="lrow nmrow"><label>Nickname<input id="mynick" maxlength="${NICK_MAX}" autocomplete="off" placeholder="e.g. The Iron Duke" value="${v("mynick", "nick")}"></label>
    <label>Actual name<input id="myreal" maxlength="${REAL_MAX}" autocomplete="off" placeholder="e.g. Josh" value="${v("myreal", "real")}"></label>
    ${withSave ? `<button class="btn small wood" data-act="savename">Save</button>` : ""}</div>${note ? `<p class="muted">${note}</p>` : ""}`; }
async function saveName() {
  const nick = cleanName((document.getElementById("mynick") || {}).value, NICK_MAX), real = cleanName((document.getElementById("myreal") || {}).value, REAL_MAX);
  if (!nick && !real) { toast("Enter a nickname or your name."); return; }
  if (!inLobby() && rosterFor(liveClock().week).some(p => p.uid === LIVE.uid)) { toast("Names are fixed once the war has begun."); return; }
  try { await myWrite(r => r.update({ nick, real })); Object.assign(LIVE.players[LIVE.uid], { nick, real }); delete NAME_DRAFT.mynick; delete NAME_DRAFT.myreal; applyNicks();
    if (isLive()) refreshLiveWorld(); toast(`You'll appear as ${lordLabel({ nick, real })}.`); document.activeElement && document.activeElement.blur && document.activeElement.blur(); if (inLobby()) renderLobby(); render(); }
  catch (e) { console.warn("name save failed", e); toast(`Couldn't save your name${e && e.code ? " (" + e.code + ")" : ""}. Try again.`); }
}
const latestPlan = (p, dayKey, inclusive) => wLatestPlan(LIVE, p, dayKey, inclusive);
const standings = (week, through) => wStandings(LIVE, week, through);
const heroState = (uid, week, dayKey) => wHeroState(LIVE, uid, week, dayKey);
const carriedPairs = dayKey => wCarriedPairs(LIVE, dayKey);
const activePairs = dayKey => wActivePairs(LIVE, dayKey); // the alliances in force for that day (disbanded ones have ended)
const feudsBefore = (dayKey, week) => wFeudsBefore(LIVE, dayKey, week);
function catchUpFor(uid, pts, ids) {
  const rank = rankMap(pts, ids)[uid];
  return rank ? catchUpGold(ids.length, ids.length - rank) : 0;
}
// Replays and rollover use the same seats, castle tier and settled ledger, even after a map expansion.
function incomeFor(uid, week, dayKey) {
  const b = LIVE.battles[dayKey], plans = b?.inputs?.plans;
  const ids = plans ? plans.map(p => p.pid) : rosterFor(week).map(p => p.uid);
  const plan = plans ? plans.find(p => p.pid === uid) : LIVE.players[uid] && latestPlan(LIVE.players[uid], dayKey, true);
  const econ = typeof wModeEconomy === "function" ? wModeEconomy(LIVE, week, uid) : { baseMul: 1 };
  const rawBase = baseIncome(b ? b.day : weekdayOf(dayKey));
  const base = econ.baseMul === 1 ? rawBase : Math.round(rawBase * econ.baseMul);
  const castle = CASTLE_INCOME[(plan?.castleTier || 1) - 1];
  const spoils = b?.gold?.[uid] || 0, catchUp = b ? catchUpFor(uid, standings(week, dayKey), ids) : 0;
  const hires = Object.values(b?.mercs || {}).reduce((g, h) => g + (h.pid === uid ? h.gold : 0), 0);
  const settlement = spoils + catchUp - hires;
  return { base, castle, spoils, catchUp, hires, settlement, total: base + castle + settlement };
}
function freshLiveState(ck) {
  const econ = typeof wModeEconomy === "function" && LIVE.uid ? wModeEconomy(LIVE, ck.week, LIVE.uid) : { startMul: 1 };
  const g0 = econ.startMul === 1 ? startGold(ck.dayNo) : Math.round(startGold(ck.dayNo) * econ.startMul);
  return { war: LIVE.config.war || 1, week: ck.week, day: ck.planDay, gold: g0, cls: "warrior", ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, picks: {},
    triggers: { a1: TRIGGERS[1], a2: TRIGGERS[2], a3: TRIGGERS[0], ult: TRIGGERS[1] }, owned: [], slots: SLOT_START, traps: [], place: defaultPlace([]),
    stance: "skirmish", prio: PRIORITIES.slice(), rules: [], diplo: {}, locked: false, phase: "muster",
    gear: { weapon: 0, armour: 0, charm: 0 }, defences: { walls: 0, tower: 0 }, unitUp: {}, lvl: 1, xp: 0,
    castle: 1, items: [], walls: [], banner: defaultBanner(), pairs: [], pactAct: {}, pactMode: {}, pactTaunt: {}, ob: 1,
    paid: (() => { const o = {}; for (let d = ck.week; d < ck.planDay; d = addDays(d, 1)) o[d] = 1; return o; })() };
}
// A queued army save, including one from another device, must keep the
// current profile's speech. Copy the hero list as well as explicit clears.
const PROFILE_TAUNT_KEYS = ["tv", "te", "tc", "th"];
function syncProfileTaunts(state, banner) {
  if (!state || !banner) return;
  const lines = wProfileTaunts(banner);
  state.banner ||= { ...banner };
  for (const key of PROFILE_TAUNT_KEYS) {
    if (Object.hasOwn(banner, key)) state.banner[key] = lines[key];
    else delete state.banner[key];
  }
}
function mySnapshot() {
  const pieces = myPieces();
  // Speech is read from the profile at battle time, never from a sealed order.
  const banner = { ...S.banner };
  for (const key of PROFILE_TAUNT_KEYS) delete banner[key];
  // Tomorrow can be sealed before tonight settles. Keep the missing battles with this inventory.
  const inventoryPending = Object.keys(S.paid || {}).filter(d => d < S.day && S.paid[d] === 1).sort();
  ensureDip();
  return { formation: S.formation !== false, ultArm: planUlt(), shellAt: S.shellAt, blessing: planBless(), items: (S.items || []).slice(), ...(S.rapierPack ? { rapierPack: S.rapierPack } : {}), castleTier: S.castle || 1, banner, ...pactPlan(), cls: S.cls, ranks: S.ranks, tree: S.tree, picks: S.picks, triggers: S.triggers, gear: S.gear, defences: S.defences, unitUp: Object.assign({}, S.unitUp || {}), stance: S.stance, prio: S.prio, gprio: S.gprio, waves: garrisonPlan(), rules: S.rules, pieces, castle: CASTLE ? CASTLE.slice() : null, mapN: N,
    targets: S.lists.hostile.slice(), offers: Object.assign({}, S.offers), replies: Object.assign({}, S.replies), terms: S.terms, bids: Object.assign({}, S.bids), bets: Object.assign({}, S.bets), tmode: S.strategy.mode, heading: S.strategy.heading, armyPlan: S.strategy.plan || "conquest", fallback: S.strategy.fallback || "none", front: S.strategy.front || "assault", temper: S.strategy.temper || "steady", ...(S.strategy.lane ? { lane: S.strategy.lane } : {}), ...(S.contract ? { contract: S.contract } : {}), ...(inventoryPending.length ? { inventoryPending } : {}), sealed: !!S.locked, ...(!S.locked && S.sealedSnap ? { sealedPlan: S.sealedSnap } : {}) };
}

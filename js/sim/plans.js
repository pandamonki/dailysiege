// Turning everyone's orders into battle plans

// Practice bots rebuild their equipment daily, just like the bots in a friends war.
function applyPracticeBotHistory(plan, uid) {
  if (!S || !S.pHist) return;
  for (let d = 1; d < DAY; d++) {
    const report = S.pHist["day" + d];
    if (!report) continue;
    if (report.rapiers?.length) applyBattleInventory(plan, settleRapierItems(plan.items, uid, report.rapiers, plan.rapierPack));
  }
}

// a practice rival's traps and towers for the day, by its build (it already has its army and any walls on the map)
function pracDefences(rv, i) {
  const build = botBuild(i, botSeed(RIVALS.map(r => r.id).join("|")) % 4), B = BOT_BUILDS[build], zone = zoneFor(rv.pos, N, [CASTLE, ...RIVALS.map(r => r.pos)], true), taken = new Set([rv.pos.join(",")]);
  RARMY.filter(u => u.rid === rv.id).forEach(u => taken.add(`${u.r},${u.c}`)); RWALLS.filter(w => w.rid === rv.id).forEach(w => taken.add(`${w.r},${w.c}`));
  return botDefencePieces({ seed: botSeed(rv.id), build, dayNo: DAY, me: rv.pos, N, zone, taken, tier: rv.ctier || 1, lords: RIVALS.length + 1 }).filter(p => p.kind !== "wall" || !RWALLS.some(w => w.rid === rv.id));
}
function buildPlans() {
  ensureDip();
  const modeId = typeof practiceModeId === "function" ? practiceModeId() : "classic";
  const mapId = typeof practiceMapId === "function" ? practiceMapId() : "classic";
  const mDef = typeof modeDef === "function" ? modeDef(modeId) : {};
  const ordered = typeof practiceSeatRoster === "function" ? practiceSeatRoster() : [{ id: "you" }, ...RIVALS];
  const baseIds = ["you", ...RIVALS.map(r => r.id)];
  const fixedTeams = typeof modeTeams === "function" ? modeTeams(baseIds, modeId) : null;
  const { pieces: youPieces, waves } = limitFormation(myPieces(), garrisonPlan());
  if (!youPieces.some(p => p.kind === "champ")) { const sp = armySpots(CASTLE, N, mapId); youPieces.push({ kind: "champ", r: sp.champ[0], c: sp.champ[1] }); }
  const plans = [{
    pid: "you", me: true, name: "You", color: YOU_COLOR, cls: S.cls, castle: CASTLE, ranks: S.ranks, ...(heroV3Now() ? { tree: cleanTree(S.tree) } : {}), picks: S.picks, triggers: S.triggers, gear: S.gear, defences: S.defences, unitUp: Object.assign({}, S.unitUp || {}),
    ultArm: planUlt(), shellAt: S.shellAt, blessing: planBless(), level: level(), xp0: S.xp || 0, items: (S.items || []).slice(), ...(S.rapierPack ? { rapierPack: S.rapierPack } : {}), castleTier: S.castle || 1, banner: S.banner, ...pactPlan(),
    formation: S.formation !== false, stance: S.stance, prio: S.prio, gprio: S.gprio, waves, rules: S.rules, pieces: youPieces,
    targets: S.lists.hostile.slice(), tmode: S.strategy.mode, heading: S.strategy.heading, armyPlan: S.strategy.plan || "conquest", fallback: S.strategy.fallback || "none", front: S.strategy.front || "assault", temper: S.strategy.temper || "steady", ...(S.strategy.lane ? { lane: S.strategy.lane } : {}), offers: Object.assign({}, S.offers), replies: Object.assign({}, S.replies), terms: S.terms, bids: Object.assign({}, S.bids), bets: cleanBets(S.bets, "you", ["you", ...RIVALS.map(r => r.id)], DAY),
  }];
  const L = seatLayout(ordered.length, true, mapId), ids = ordered.map(p => p.id), board0 = rankMap(practiceBoard(), ids);
  const botLvl = Math.min(heroMaxLvl(heroV3Now(), true), pracLvl(DAY));
  RIVALS.forEach((rv, i) => {
    const seatI = Math.max(0, ids.indexOf(rv.id));
    const ai = RIVAL_AI[rv.id], zone = zoneFor(rv.pos, L.N, L.castles, true, mapId);
    const myTeam = fixedTeams ? fixedTeams.find(t => t.pids.includes(rv.id)) : null;
    const allyIds = myTeam ? myTeam.pids.filter(id => id !== rv.id) : null;
    const econ = mDef.richPoor && typeof modeEconomyFor === "function" ? modeEconomyFor(rv.id, baseIds, modeId) : null;
    const bp = lordBotPlan({ uid: rv.id, cls: rv.cls, i: seatI, ids, L, zone, dayNo: DAY, lvl: botLvl, v2: true, v3: heroV3Now(), fair: true, pick: pickV1Now(), ranks: board0, sup: true, defV2: true, zv: zoneV1Now(), mapId, econ, allyIds });
    applyPracticeBotHistory(bp, rv.id);
    rv.ctier = bp.castleTier || 1;
    plans.push({
      ...bp,
      pid: rv.id, name: rv.name, color: rv.color, cls: rv.cls, castle: rv.pos, level: botLvl, banner: rv.banner || null,
      stance: ai.stance, temper: BOT_TEMPER[ai.stance] || bp.temper || "steady",
      targets: (t => pickV1Now() ? (ai.hostile || []).concat(botPicks(rv.id, botSeed(rv.id), t.filter(q => !(ai.hostile || []).includes(q)), board0)).slice(0, PICK_MAX) : t)((ai.hostile || []).concat(ids.filter(q => q !== rv.id && !(ai.hostile || []).includes(q) && !Object.keys(ai.offers || {}).includes(q))
        .sort((x, y) => { const px = x === "you" ? CASTLE : RIVALS.find(r => r.id === x).pos, py = y === "you" ? CASTLE : RIVALS.find(r => r.id === y).pos; return (Math.round(hyp(px[0] - rv.pos[0], px[1] - rv.pos[1]) * 1e6) - Math.round(hyp(py[0] - rv.pos[0], py[1] - rv.pos[1]) * 1e6)) || (hash(botSeed(rv.id), botSeed(x), DAY) - hash(botSeed(rv.id), botSeed(y), DAY)); }))),
      auto: true, offers: Object.fromEntries(Object.entries(ai.offers || {}).map(([k, v]) => [k, Object.assign({}, v, { day: DAY - 1 })])), terms: ai.terms || {},
      bids: DAY >= MERC_DAY && hash(i, DAY, 91) > .35 ? (() => { const mids = mercV2Now() ? mercRoster(DAY, mercWait).open : MERC_V1_IDS, id = mids[Math.floor(hash(i, DAY, 92) * mids.length)]; return { [id]: { gold: mercMin(id, mercV2Now()) + MERC_BID_STEP * Math.floor(hash(i, DAY, 93) * 7), day: DAY } }; })() : {},
    });
  });
  plans.forEach(q => { q.rank = board0[q.pid]; q.leader = q.rank === 1; });
  if (DAY === 1) S.feuds = [];
  plans.feuds = (S.feuds || []).slice();
  if (S.leftPairs?.length) plans[0].leftAlliance = true;
  const { transfers } = resolveAlliances(plans, { persist: S.pairs || [], endedPairs: S.leftPairs, backing: S.liveDip, livePacts: S.livePacts || [], final: false, prevDay: DAY - 1, feuds: plans.feuds, blocMax: BLOC_MAX, v2: true, ...(fixedTeams ? { fixedTeams } : {}) });
  plans.transfers = transfers;
  if (DAY >= MERC_DAY) { const mer = resolveMercs(plans, { day: DAY, dayNo: DAY, v2: mercV2Now(), N, cool: id => mercWait(id) }); plans.notes = (plans.notes || []).concat(mer.notes); plans.mercs = mer.hires; }
  plans.forEach(p => { p.itemV5 = true; p.survV1 = true; p.siegeV1 = true; p.trapV2 = true; p.sdV2 = true; p.wallV2 = true; p.engV2 = true; p.ordV2 = true; p.skV2 = true; p.shellV2 = true; p.itemV6 = true; p.auraV2 = true; p.allyV2 = true; p.placeV2 = true; p.waveV2 = true; p.waveV3 = true; p.waveV4 = true; p.balV5 = true; p.finV2 = true; p.lvlV2 = true; p.zoneV1 = true; p.timeV1 = true; p.tuneV1 = true; }); // practice always fights with the flat items
  return plans;
}
// a practice rival's items on a day: as many as a live bot of its build would have, from the tiers that day allows
function pracBotItems(i, day) { return botItemsN(i, Math.max(0, Math.min(ITEM_SLOTS, Math.floor(day / 2) + BOT_BUILDS[botBuild(i, botSeed(RIVALS.map(r => r.id).join("|")) % 4)].items)), day); }

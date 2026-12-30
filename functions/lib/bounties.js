// Anonymous Castle Bounty Board: server-authoritative upfront escrow and rollover.
//
// Pending bounties live in games/{g}/server/bounties (server-only, never readable by clients).
// Active public bounties live on games/{g}.bounties = { war, day, active: { [pid]: gold }, added: { [pid]: gold } }.
// Poster identities are never written to any public document.
const { loadGame, SIM_FILES, WORLD_FILES } = require("./game");
const { startDate, battleInProgress } = require("./clock");

let game;
const g = () => game || (game = loadGame([...SIM_FILES, ...WORLD_FILES]));
const failed = msg => Object.assign(new Error(msg), { plain: true });

async function placeBounty(db, gameId, callerUid, payload = {}, { now = Date.now() } = {}) {
  const target = String(payload.target || "");
  const amount = Math.floor(+payload.amount || 0);
  const { BOUNTY_BOARD_STEP, BOUNTY_BOARD_MIN, BOUNTY_BOARD_MAX, wWeekdayOf, wRoster, wWeekOf } = {
    BOUNTY_BOARD_STEP: g().get("BOUNTY_BOARD_STEP"),
    BOUNTY_BOARD_MIN: g().get("BOUNTY_BOARD_MIN"),
    BOUNTY_BOARD_MAX: g().get("BOUNTY_BOARD_MAX"),
    wWeekdayOf: g().get("wWeekdayOf"),
    wRoster: g().get("wRoster"),
    wWeekOf: g().get("wWeekOf"),
  };
  if (!target || target.length > 120) throw failed("Choose a rival lord.");
  if (amount < BOUNTY_BOARD_MIN || amount > BOUNTY_BOARD_MAX || amount % BOUNTY_BOARD_STEP !== 0) {
    throw failed(`Bounties must be between ${BOUNTY_BOARD_MIN}g and ${BOUNTY_BOARD_MAX}g in ${BOUNTY_BOARD_STEP}g steps.`);
  }

  const gameRef = db.collection("games").doc(gameId);
  const [gameSnap, memSnap] = await Promise.all([
    gameRef.get(),
    gameRef.collection("members").doc(callerUid).get(),
  ]);
  if (!gameSnap.exists) throw failed("This game was not found.");
  if (!memSnap.exists) throw failed("You are not in this game.");

  const cfg0 = gameSnap.data();
  const war = cfg0.war || 1;
  const planDay = cfg0.planDay;
  if (!planDay || !startDate(cfg0) || (cfg0.clockWar || war) !== war) throw failed("The war has not started yet.");
  if (battleInProgress(cfg0, now)) throw failed("Wait for the battle to finish.");
  const dayNo = wWeekdayOf(planDay, Object.assign({}, cfg0, { startDate: startDate(cfg0) }));
  if (dayNo >= 7) throw failed("Bounties cannot be posted on the final day of the war.");

  const seat = memSnap.get("seat") || callerUid;
  if (target === seat) throw failed("You can't place a bounty on your own castle.");

  const profilesSnap = await gameRef.collection("players").get();
  const pubs = Object.fromEntries(profilesSnap.docs.map(d => [d.id, d.data()]));
  const W = { config: Object.assign({}, cfg0, { startDate: startDate(cfg0) }), players: pubs, battles: {} };
  const roster = wRoster(W, wWeekOf(W, planDay)).map(p => p.uid);
  if (!roster.includes(seat)) throw failed("You do not hold a seat in this war.");
  if (!roster.includes(target)) throw failed("That lord is not in this war.");

  const stateRef = gameRef.collection("players").doc(seat).collection("private").doc("state");
  const queueRef = gameRef.collection("server").doc("bounties");

  await db.runTransaction(async tx => {
    const [curGame, stSnap, qSnap] = await Promise.all([tx.get(gameRef), tx.get(stateRef), tx.get(queueRef)]);
    const cfg = curGame.data();
    if (!cfg || cfg.planDay !== planDay || (cfg.war || 1) !== war) throw failed("Planning has moved on.");
    if (battleInProgress(cfg, now)) throw failed("Wait for the battle to finish.");

    const st = stSnap.exists ? stSnap.data() : null;
    if (!st || !Number.isFinite(st.gold)) throw failed("Save your state first before posting a bounty.");
    const reservedBids = Object.values(st.bids || {}).reduce((a, b) => a + (b && b.day === planDay ? (+b.gold || 0) : 0), 0);
    const reservedBets = Object.values(st.bets || {}).reduce((a, b) => a + (b && b.day === planDay ? (+b.gold || 0) : 0), 0);
    const freeGold = st.gold - reservedBids - reservedBets;
    if (freeGold < amount) throw failed("Not enough free gold.");

    const nextGold = st.gold - amount;
    const patch = { gold: nextGold };
    if (st.daySnap && st.daySnap._tag === planDay && Number.isFinite(st.daySnap.gold)) {
      patch.daySnap = { ...st.daySnap, gold: Math.max(0, st.daySnap.gold - amount) };
    }
    if (st.sealedStart && st.sealedStart._tag === planDay && Number.isFinite(st.sealedStart.gold)) {
      patch.sealedStart = { ...st.sealedStart, gold: Math.max(0, st.sealedStart.gold - amount) };
    }
    const myPending = Object.assign({}, (st.bounties && st.bounties.myPending) || {});
    const dayMap = Object.assign({}, myPending[planDay] || {});
    dayMap[target] = (dayMap[target] || 0) + amount;
    myPending[planDay] = dayMap;
    patch.bounties = Object.assign({}, st.bounties || {}, { myPending });

    const qData = qSnap.exists && qSnap.data().war === war ? qSnap.data() : { war, pending: {} };
    const pending = Object.assign({}, qData.pending || {});
    const pDay = Object.assign({}, pending[planDay] || {});
    pDay[target] = (pDay[target] || 0) + amount;
    pending[planDay] = pDay;

    tx.update(stateRef, patch);
    tx.set(queueRef, { war, pending });
  });

  return { ok: true, target, amount, day: planDay };
}

module.exports = { placeBounty };

// Live real-time Alliance Houses diplomacy during the planning window.
//
// All diplomacy mutations run atomically in a Firestore transaction under games/{g}/diplomacy/{id}:
//   - type: "proposal" (visibleTo: fromMembers ∪ toMembers, public: false)
//   - type: "pact"     (visibleTo: members, public: !!game.publicAlliances)
//
// Betrayals and disbands remain secret in each lord's sealed orders until dusk.
const { FieldPath } = require("firebase-admin/firestore");
const { loadGame, SIM_FILES, WORLD_FILES } = require("./game");
const { startDate } = require("./clock");
const { notifyProposal, notifyPactFormed, notifyProposalDeclined } = require("./notify");

let game;
const g = () => game || (game = loadGame([...SIM_FILES, ...WORLD_FILES]));
const dayOf = id => String(id).split("~")[0];
const failed = msg => Object.assign(new Error(msg), { plain: true });

function connectedGroups(rosterIds, pairs) {
  const adj = Object.fromEntries(rosterIds.map(id => [id, new Set()]));
  for (const s of pairs) {
    const [a, b] = String(s).split("|");
    if (adj[a] && adj[b] && a !== b) { adj[a].add(b); adj[b].add(a); }
  }
  const groupOf = uid => {
    if (!adj[uid]) return [uid];
    const seen = new Set([uid]), q = [uid];
    while (q.length) {
      const x = q.shift();
      for (const y of adj[x]) if (!seen.has(y)) { seen.add(y); q.push(y); }
    }
    return [...seen].sort();
  };
  const sideCount = extraPairs => {
    const par = {}, find = x => (par[x] === undefined || par[x] === x ? (par[x] = x) : (par[x] = find(par[x])));
    rosterIds.forEach(id => find(id));
    for (const s of pairs.concat(extraPairs || [])) {
      const [a, b] = String(s).split("|");
      if (par[a] !== undefined && par[b] !== undefined) par[find(a)] = find(b);
    }
    return new Set(rosterIds.map(id => find(id))).size;
  };
  return { groupOf, sideCount };
}

function pairKey(a, b) { return a < b ? `${a}|${b}` : `${b}|${a}`; }

function allPairsOf(members) {
  const out = [];
  for (let i = 0; i < members.length; i++) for (let j = i + 1; j < members.length; j++) out.push(pairKey(members[i], members[j]));
  return out;
}

function hasFeudBetween(groupA, groupB, feuds) {
  const set = new Set(feuds || []);
  for (const a of groupA) for (const b of groupB) if (set.has(pairKey(a, b))) return true;
  return false;
}

/**
 * Execute a real-time diplomacy action for `callerUid` in `gameId`.
 * Actions: "propose" | "approve" | "decline" | "withdraw".
 */
async function diplomacyAction(db, gameId, callerUid, payload = {}, { send, now = Date.now() } = {}) {
  const action = String(payload.action || "");
  if (!["propose", "approve", "decline", "withdraw"].includes(action)) throw failed("Unknown diplomacy action.");

  const gameRef = db.collection("games").doc(gameId);
  const [gameSnap, memSnap] = await Promise.all([gameRef.get(), gameRef.collection("members").doc(callerUid).get()]);
  if (!gameSnap.exists) throw failed("This game was not found.");
  if (!memSnap.exists) throw failed("You are not in this game.");

  const cfg0 = gameSnap.data();
  const war = cfg0.war || 1;
  const planDay = cfg0.planDay;
  if (!planDay || !startDate(cfg0) || (cfg0.clockWar || war) !== war) throw failed("The war has not started yet.");
  if (cfg0.nextLockAt && typeof cfg0.nextLockAt.toMillis === "function" && now >= cfg0.nextLockAt.toMillis()) {
    throw failed("Orders are locked for tonight's battle.");
  }

  const seat = memSnap.get("seat") || callerUid;
  const config = Object.assign({}, cfg0, { startDate: startDate(cfg0) });
  const week = g().get("wWeekOf")({ config }, planDay);
  const dayNo = g().get("wWeekdayOf")(planDay, config);
  const finV2 = g().get("finV2For")(planDay);
  if (dayNo === 7 && !finV2) throw failed("Final day: no new alliances can be formed.");

  const byDay = FieldPath.documentId();
  const [pubsSnap, battlesSnap] = await Promise.all([
    gameRef.collection("players").get(),
    gameRef.collection("battles").where(byDay, ">=", week).get(),
  ]);

  const pubs = {}, players = {}, battles = {};
  pubsSnap.forEach(d => {
    const p = d.data();
    pubs[d.id] = p;
    if (!p.left && !p.pending) players[d.id] = { fromWeek: p.fromWeek, joinedAt: p.joinedAt, nick: p.nick || "", real: p.real || "", bot: !!p.bot, state: { cls: p.cls || "warrior", banner: p.banner || null }, plans: {} };
  });
  battlesSnap.forEach(d => {
    const b = d.data(), k = dayOf(d.id);
    if ((b.war || 1) === war && k < planDay) battles[k] = b;
  });

  const W = { config, players, battles };
  const roster = g().get("wRoster")(W, week);
  const rosterIds = roster.map(p => p.uid);
  if (!rosterIds.includes(seat)) throw failed("You are not fighting in this war.");

  const BLOC_MAX = g().get("BLOC_MAX");
  const carriedPairs = g().get("wActivePairs")(W, planDay);
  const feuds = g().get("wFeudsBefore")(W, planDay, week);
  const prevDay = g().get("addDays")(planDay, -1);
  const rkm = g().get("rankMap")(dayNo > 1 ? g().get("wStandings")(W, week, prevDay) : {}, rosterIds);
  const publicAlliances = !!cfg0.publicAlliances;

  const botAccepts = (botId, fromId, gold) => {
    const dip = g().get("wBotDiplomacy")(botId, planDay, rosterIds, rkm, feuds);
    const term = (dip.terms && dip.terms[fromId]) || { mode: "accept", min: 200 };
    return term.mode !== "refuse" && gold >= (term.min || 0);
  };

  let notifyEvent = null;
  let result = null;

  await db.runTransaction(async tx => {
    const dipCol = gameRef.collection("diplomacy");
    const dipSnap = await tx.get(dipCol.where("war", "==", war).where("day", "==", planDay));
    const docs = dipSnap.docs.map(d => ({ id: d.id, ref: d.ref, data: d.data() }));
    const livePacts = docs.filter(d => d.data.type === "pact");
    const openProposals = docs.filter(d => d.data.type === "proposal" && d.data.status === "open");

    const allPairs = carriedPairs.concat(livePacts.flatMap(d => d.data.pairs || []));
    const { groupOf, sideCount } = connectedGroups(rosterIds, allPairs);

    const finalizePact = (propRef, prop) => {
      const members = [...new Set([...prop.fromMembers, ...prop.toMembers])].sort();
      const pairs = allPairsOf(members);
      const transfers = prop.gold > 0 ? [{ from: prop.createdBy, to: prop.toMembers[0], gold: prop.gold }] : [];
      tx.update(propRef, { status: "accepted", approvals: prop.approvals, resolvedAt: now });
      const pactRef = dipCol.doc();
      const pactData = {
        type: "pact",
        war,
        day: planDay,
        members,
        pairs,
        transfers,
        public: publicAlliances,
        visibleTo: members,
        createdAt: now,
      };
      tx.set(pactRef, pactData);

      // Expire any other open proposals that now conflict or exceed BLOC_MAX / leave < 2 sides
      const nextPairs = allPairs.concat(pairs);
      const nextGraph = connectedGroups(rosterIds, nextPairs);
      for (const other of openProposals) {
        if (other.ref.id === propRef.id) continue;
        const od = other.data;
        const touches = (od.visibleTo || []).some(u => members.includes(u));
        if (!touches) continue;
        const gA = nextGraph.groupOf(od.createdBy);
        const gB = nextGraph.groupOf(od.toMembers[0]);
        const already = gA.join(",") === gB.join(",");
        const combined = [...new Set([...gA, ...gB])];
        const tooBig = combined.length > BLOC_MAX;
        const tooFewSides = nextGraph.sideCount(allPairsOf(combined)) < 2;
        if (already || tooBig || tooFewSides) {
          tx.update(other.ref, { status: "expired", expiredReason: already ? "already_allied" : "conflict", resolvedAt: now });
        }
      }
      return { pactId: pactRef.id, pact: pactData };
    };

    if (action === "propose") {
      const targetUid = String(payload.targetUid || "");
      const gold = Math.max(0, Math.min(5000, Math.floor(Number(payload.gold) || 0)));
      if (!rosterIds.includes(targetUid) || targetUid === seat) throw failed("Choose another lord in this war.");
      const fromMembers = groupOf(seat);
      const toMembers = groupOf(targetUid);
      if (fromMembers.includes(targetUid)) throw failed("You are already allied.");
      if (fromMembers.length + toMembers.length > BLOC_MAX) throw failed(`An alliance holds at most ${BLOC_MAX} lords.`);
      if (hasFeudBetween(fromMembers, toMembers, feuds)) throw failed("Bad blood after a betrayal: your camps can never ally again.");
      const merged = [...new Set([...fromMembers, ...toMembers])].sort();
      if (sideCount(allPairsOf(merged)) < 2) throw failed("At least two opposing sides must remain in the war.");

      // If the other group already has an open proposal to us, approve it directly instead of duplicating
      const reverse = openProposals.find(d => d.data.fromMembers.slice().sort().join(",") === toMembers.join(",") && d.data.toMembers.slice().sort().join(",") === fromMembers.join(","));
      if (reverse) {
        const prop = Object.assign({}, reverse.data, { approvals: Object.assign({}, reverse.data.approvals, { [seat]: true }) });
        const allApproved = prop.visibleTo.every(u => prop.approvals[u]);
        if (allApproved) {
          const { pactId, pact } = finalizePact(reverse.ref, prop);
          notifyEvent = { kind: "pact", pact, actor: seat };
          result = { status: "accepted", pactId, members: pact.members };
        } else {
          tx.update(reverse.ref, { approvals: prop.approvals });
          result = { status: "open", proposalId: reverse.id };
        }
        return;
      }

      // Enforce at most 1 open outgoing proposal per group
      const existing = openProposals.find(d => d.data.fromMembers.slice().sort().join(",") === fromMembers.join(","));
      if (existing) throw failed("Your side already has an open alliance proposal. Withdraw it first.");

      const visibleTo = merged;
      const approvals = { [seat]: true };
      let declinedBy = null;
      for (const uid of visibleTo) {
        if (approvals[uid]) continue;
        if (players[uid] && players[uid].bot) {
          const ok = botAccepts(uid, fromMembers.includes(uid) ? targetUid : seat, toMembers.includes(uid) ? gold : 0);
          if (ok) approvals[uid] = true;
          else { declinedBy = uid; break; }
        }
      }

      const propRef = dipCol.doc();
      const prop = {
        type: "proposal",
        war,
        day: planDay,
        status: declinedBy ? "declined" : "open",
        fromMembers,
        toMembers,
        gold,
        createdBy: seat,
        approvals,
        visibleTo,
        public: false,
        createdAt: now,
        ...(declinedBy ? { declinedBy, resolvedAt: now } : {}),
      };
      tx.set(propRef, prop);

      if (declinedBy) {
        result = { status: "declined", proposalId: propRef.id, declinedBy };
        return;
      }
      if (visibleTo.every(u => approvals[u])) {
        const { pactId, pact } = finalizePact(propRef, prop);
        notifyEvent = { kind: "pact", pact, actor: seat };
        result = { status: "accepted", pactId, members: pact.members };
        return;
      }
      notifyEvent = { kind: "proposal", proposal: prop, actor: seat };
      result = { status: "open", proposalId: propRef.id };
      return;
    }

    const proposalId = String(payload.proposalId || "");
    const targetDoc = docs.find(d => d.id === proposalId && d.data.type === "proposal");
    if (!targetDoc) throw failed("That alliance proposal was not found.");
    const pd = targetDoc.data;
    if (pd.status !== "open") throw failed("That alliance proposal is no longer open.");
    if (!(pd.visibleTo || []).includes(seat)) throw failed("You are not part of that proposal.");

    if (action === "withdraw") {
      if (pd.createdBy !== seat) throw failed("Only the lord who sent the proposal can withdraw it.");
      tx.update(targetDoc.ref, { status: "expired", expiredReason: "withdrawn", resolvedAt: now });
      result = { status: "expired", proposalId };
      return;
    }

    if (action === "decline") {
      tx.update(targetDoc.ref, { status: "declined", declinedBy: seat, resolvedAt: now });
      notifyEvent = { kind: "declined", proposal: pd, actor: seat };
      result = { status: "declined", proposalId };
      return;
    }

    if (action === "approve") {
      const curFrom = groupOf(pd.createdBy);
      const curTo = groupOf(pd.toMembers[0]);
      if (curFrom.join(",") === curTo.join(",")) {
        tx.update(targetDoc.ref, { status: "expired", expiredReason: "already_allied", resolvedAt: now });
        throw failed("You are already allied.");
      }
      const combined = [...new Set([...curFrom, ...curTo])].sort();
      if (combined.length > BLOC_MAX || hasFeudBetween(curFrom, curTo, feuds) || sideCount(allPairsOf(combined)) < 2) {
        tx.update(targetDoc.ref, { status: "expired", expiredReason: "conflict", resolvedAt: now });
        throw failed("That alliance can no longer be formed.");
      }
      const approvals = Object.assign({}, pd.approvals, { [seat]: true });
      const updated = Object.assign({}, pd, { approvals });
      if (pd.visibleTo.every(u => approvals[u])) {
        const { pactId, pact } = finalizePact(targetDoc.ref, updated);
        notifyEvent = { kind: "pact", pact, actor: seat };
        result = { status: "accepted", pactId, members: pact.members };
      } else {
        tx.update(targetDoc.ref, { approvals });
        result = { status: "open", proposalId };
      }
    }
  });

  if (send && notifyEvent) {
    try {
      if (notifyEvent.kind === "proposal") await notifyProposal(db, gameRef, notifyEvent.proposal, notifyEvent.actor, pubs, send);
      else if (notifyEvent.kind === "pact") await notifyPactFormed(db, gameRef, notifyEvent.pact, notifyEvent.actor, pubs, rosterIds, publicAlliances, send);
      else if (notifyEvent.kind === "declined") await notifyProposalDeclined(db, gameRef, notifyEvent.proposal, notifyEvent.actor, pubs, send);
    } catch (e) {
      console.error("Daily Siege diplomacy notify failed", gameId, e && e.message);
    }
  }

  return result;
}

module.exports = { diplomacyAction };

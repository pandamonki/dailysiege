// Live real-time Alliance Houses diplomacy during the planning window.
//
// All diplomacy mutations run atomically in a Firestore transaction under games/{g}/diplomacy/{id}:
//   - type: "proposal" (visibleTo: fromMembers while awaiting ally approval, then fromMembers ∪ toMembers; public: false)
//   - type: "pact"     (visibleTo: members, public: !!game.publicAlliances)
//
// Private live alliances stay anonymous: outsiders proposing to a lord in a private same-day alliance
// never get a size-cap error that leaks it. Once approved by the sender's ally (if any), the target
// receives the invite and may either decline or accept (leaving their same-day alliance cleanly).
// An optional "backing" invitation discloses only the intended target to one ally.
// It never reads or changes sealed orders, and is private even in public wars.
const { FieldPath } = require("firebase-admin/firestore");
const { loadGame, SIM_FILES, WORLD_FILES } = require("./game");
const { startDate } = require("./clock");
const { notifyProposal, notifyPactFormed, notifyProposalDeclined, notifyPactLeft, notifyBacking } = require("./notify");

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
 * Handles house proposals, departures and private invitations to back a betrayal.
 */
async function diplomacyAction(db, gameId, callerUid, payload = {}, { send, now = Date.now() } = {}) {
  const action = String(payload.action || "");
  const backingAction = ["inviteBacking", "acceptBacking", "declineBacking", "withdrawBacking"].includes(action);
  if (!backingAction && !["propose", "approve", "decline", "withdraw", "leave"].includes(action)) throw failed("Unknown diplomacy action.");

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
  const leftEvents = [];
  const expiredEvents = [];
  let result = null;

  await db.runTransaction(async tx => {
    // Transactions can retry. Only notify for the committed attempt.
    leftEvents.length = expiredEvents.length = 0;
    notifyEvent = null;
    const [current, membership] = await tx.getAll(gameRef, memSnap.ref);
    if (!membership.exists || (membership.get("seat") || callerUid) !== seat) throw failed("Your seat has changed.");
    if (!current.exists || current.get("planDay") !== planDay || (current.get("war") || 1) !== war ||
        now >= current.get("nextLockAt")?.toMillis() || (payload.day && payload.day !== planDay)) {
      throw failed("Orders are locked for tonight's battle.");
    }
    const dipCol = gameRef.collection("diplomacy");
    const dipSnap = await tx.get(dipCol.where("war", "==", war).where("day", "==", planDay));
    const docs = dipSnap.docs.map(d => ({ id: d.id, ref: d.ref, data: d.data() }));
    const livePacts = docs.filter(d => d.data.type === "pact");
    const openProposals = docs.filter(d => d.data.type === "proposal" && d.data.status === "open");

    W.diplomacy = docs.map(d => d.data);
    const carriedPairs = g().get("wActivePairs")(W, planDay);
    const allPairs = carriedPairs.concat(livePacts.flatMap(d => d.data.pairs || []));
    const publicPairs = carriedPairs.concat(livePacts.filter(d => d.data.public).flatMap(d => d.data.pairs || []));
    const { groupOf } = connectedGroups(rosterIds, allPairs);
    const publicGraph = connectedGroups(rosterIds, publicPairs);

    const invitations = docs.filter(d => d.data.type === "backing");
    if (backingAction) {
      if (payload.day !== planDay || payload.war !== war) throw failed("This invitation is for another battle.");
      const trio = groupOf(seat);
      const valid = (inviter, partner, target) => trio.length === 3 &&
        [inviter, partner, target].every(id => trio.includes(id)) && new Set([inviter, partner, target]).size === 3 &&
        carriedPairs.includes(pairKey(inviter, target));
      const active = d => d.data.status === "open" || d.data.status === "accepted";
      const mine = invitations.filter(d => active(d) && d.data.visibleTo.includes(seat));
      if (action === "inviteBacking") {
        const { partner, target } = payload;
        if (!valid(seat, partner, target)) throw failed("Choose one existing ally to betray and invite the other.");
        if (mine.some(d => d.data.inviter === seat || d.data.status === "accepted"))
          throw failed("Withdraw your current invitation or agreement first.");
        if (invitations.some(d => d.data.inviter === seat && d.data.partner === partner && d.data.status === "declined"))
          throw failed("That ally has already declined today.");
        const ref = dipCol.doc(), status = pubs[partner].bot ? "accepted" : "open";
        tx.set(ref, { type: "backing", war, day: planDay, inviter: seat, partner, target,
          status, createdAt: now, visibleTo: [seat, partner], public: false });
        if (status === "open") notifyEvent = { kind: "backing", to: partner, status };
        result = { status, invitationId: ref.id };
        return;
      }
      const entry = mine.find(d => d.id === payload.invitationId);
      if (!entry) throw failed("That invitation is no longer available.");
      const { inviter, partner, target, status } = entry.data;
      const withdraw = action === "withdrawBacking";
      if (!valid(inviter, partner, target) || (status !== "open" && !withdraw) ||
          (seat !== partner && !withdraw) || (withdraw && status === "open" && seat !== inviter))
        throw failed("You cannot change that invitation.");
      if (action === "acceptBacking" && mine.some(d => d.id !== entry.id && (d.data.inviter === seat || d.data.status === "accepted")))
        throw failed("Withdraw your current invitation or agreement first.");
      const next = withdraw ? "withdrawn" : action === "acceptBacking" ? "accepted" : "declined";
      tx.update(entry.ref, { status: next, resolvedAt: now });
      const to = seat === inviter ? partner : inviter;
      if (!pubs[to].bot) notifyEvent = { kind: "backing", to, status: next };
      result = { status: next };
      return;
    }

    // A private third lord can be left behind when a public pair accepts an invite.
    // Remove only links across that boundary, including overlapping dowry records.
    const leavePacts = async (switchers, joiningGroup) => {
      const departures = switchers.map(leaver => ({
        leaver, partners: groupOf(leaver).filter(u => !switchers.includes(u) && !joiningGroup.includes(u)),
      })).filter(ev => ev.partners.length);
      if (!departures.length) return allPairs;
      const leavers = departures.map(ev => ev.leaver);
      const board = await tx.get(gameRef.collection("allianceBoard").where("war", "==", war));
      for (const { ref, data } of invitations) {
        if (["open", "accepted"].includes(data.status) && leavers.some(id => [data.inviter, data.target, data.partner].includes(id)))
          tx.update(ref, { status: "expired", resolvedAt: now });
      }
      for (const post of board.docs) {
        const author = post.get("uid"), readers = post.get("visibleTo");
        const visibleTo = readers.filter(id => !departures.some(({ leaver, partners }) =>
          (author === leaver && partners.includes(id)) || (id === leaver && partners.includes(author))));
        if (visibleTo.length !== readers.length) tx.update(post.ref, { visibleTo });
      }
      for (const { leaver, partners } of departures) {
        // Yesterday's pact is public. Never expose a private third member or the destination.
        if (partners.some(id => carriedPairs.includes(pairKey(id, leaver)))) {
          tx.set(dipCol.doc(), { type: "split", war, day: planDay, leaver, public: true, visibleTo: [] });
        }
        tx.set(dipCol.doc(), { type: "left", war, day: planDay, leaver, partners, createdAt: now,
          public: false, visibleTo: [leaver, ...partners] });
        leftEvents.push({ leaver, partners });
      }
      const updatedPairs = carriedPairs.filter(k => !departures.some(ev => ev.partners.some(id => pairKey(ev.leaver, id) === k)));
      for (const lp of livePacts) {
        if (!lp.data.members.some(id => leavers.includes(id)) || lp.data.members.every(id => leavers.includes(id))) {
          updatedPairs.push(...lp.data.pairs);
          continue;
        }
        const removed = leavers.length > 1 ? lp.data.members.filter(id => !leavers.includes(id)) : leavers;
        const rest = g().get("remainingPact")(lp.data, removed);
        if (rest.members.length < 2) tx.delete(lp.ref);
        else {
          tx.update(lp.ref, { ...rest });
          updatedPairs.push(...rest.pairs);
        }
      }
      return updatedPairs;
    };

    if (action === "leave") {
      const partners = groupOf(seat).filter(u => u !== seat);
      if (!partners.length) throw failed("You are already standing alone.");
      if (payload.partners && partners.join("|") !== payload.partners.slice().sort().join("|")) {
        throw failed("Your alliance changed. Review it before leaving.");
      }
      await leavePacts([seat], []);
      for (const { ref, data } of openProposals) {
        if (data.fromMembers.includes(seat) || data.toMembers.includes(seat)) {
          tx.update(ref, { status: "expired", expiredReason: "left", resolvedAt: now });
        }
      }
      result = { status: "left" };
      return;
    }

    const finalizePact = (propRef, prop, basePairs) => {
      const members = [...new Set([...prop.fromMembers, ...prop.toMembers])].sort();
      const pairs = allPairsOf(members);
      const transfers = prop.gold > 0 ? [{ from: prop.createdBy, to: prop.toMembers[0], gold: prop.gold }] : [];
      tx.update(propRef, { status: "accepted", approvals: prop.approvals, visibleTo: members, resolvedAt: now });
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

      // Expire any other open proposals touched by this new pact (whether someone joined another alliance or switched sides)
      const nextPairs = (basePairs || allPairs).concat(pairs);
      const nextGraph = connectedGroups(rosterIds, nextPairs);
      for (const other of openProposals) {
        if (other.ref.id === propRef.id) continue;
        const od = other.data;
        const touches = [...(od.fromMembers || []), ...(od.toMembers || [])].some(u => members.includes(u));
        if (!touches) continue;
        const gA = nextGraph.groupOf(od.createdBy);
        const gB = nextGraph.groupOf(od.toMembers[0]);
        const already = gA.join(",") === gB.join(",");
        const reason = already ? "already_allied" : "joined_other";
        const actor = (od.toMembers || []).find(u => members.includes(u)) || seat;
        tx.update(other.ref, { status: "expired", expiredReason: reason, expiredBy: actor, resolvedAt: now });
        if (!already) expiredEvents.push({ proposal: od, actor, reason });
      }
      return { pactId: pactRef.id, pact: pactData };
    };

    if (action === "propose") {
      const targetUid = String(payload.targetUid || "");
      const gold = Math.max(0, Math.min(5000, Math.floor(Number(payload.gold) || 0)));
      if (!rosterIds.includes(targetUid) || targetUid === seat) throw failed("Choose another lord in this war.");
      const fromMembers = groupOf(seat);
      // Only use publicly known alliances for targetUid so private same-day alliances are never leaked
      const toMembers = publicGraph.groupOf(targetUid);
      if (fromMembers.includes(targetUid)) throw failed("You are already allied.");
      if (fromMembers.length + toMembers.length > BLOC_MAX) throw failed(`An alliance holds at most ${BLOC_MAX} lords.`);
      if (hasFeudBetween(fromMembers, toMembers, feuds)) throw failed("Bad blood after a betrayal: your camps can never ally again.");
      const merged = [...new Set([...fromMembers, ...toMembers])].sort();
      if (publicGraph.sideCount(allPairsOf(merged)) < 2) throw failed("At least two opposing sides must remain in the war.");

      // If the other group already has an open proposal visible to us, approve it directly
      const reverse = openProposals.find(d => (d.data.visibleTo || []).includes(seat) && d.data.fromMembers.slice().sort().join(",") === toMembers.join(",") && d.data.toMembers.slice().sort().join(",") === fromMembers.join(","));
      if (reverse) {
        const prop = Object.assign({}, reverse.data, { approvals: Object.assign({}, reverse.data.approvals, { [seat]: true }) });
        const allM = [...new Set([...prop.fromMembers, ...prop.toMembers])].sort();
        if (allM.every(u => prop.approvals[u])) {
          const { pactId, pact } = finalizePact(reverse.ref, prop, allPairs);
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

      const approvals = { [seat]: true };
      let declinedBy = null;
      // Evaluate bots in our own alliance first
      for (const uid of fromMembers) {
        if (approvals[uid]) continue;
        if (players[uid] && players[uid].bot) {
          if (botAccepts(uid, targetUid, 0)) approvals[uid] = true;
          else { declinedBy = uid; break; }
        }
      }
      const fromReady = !declinedBy && fromMembers.every(u => approvals[u]);
      // Only expose the proposal to toMembers once every member of fromMembers has approved
      const visibleTo = fromReady ? merged : fromMembers.slice();
      if (fromReady) {
        for (const uid of toMembers) {
          if (approvals[uid]) continue;
          if (players[uid] && players[uid].bot) {
            if (botAccepts(uid, seat, gold)) approvals[uid] = true;
            else { declinedBy = uid; break; }
          }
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

      if (declinedBy) {
        tx.set(propRef, prop);
        result = { status: "declined", proposalId: propRef.id, declinedBy };
        return;
      }
      if (merged.every(u => approvals[u])) {
        const basePairs = await leavePacts(toMembers, fromMembers);
        const nextGraph = connectedGroups(rosterIds, basePairs);
        if (nextGraph.sideCount(allPairsOf(merged)) < 2) {
          tx.update(propRef, { status: "expired", expiredReason: "conflict", resolvedAt: now });
          throw failed("At least two opposing sides must remain in the war.");
        }
        tx.set(propRef, prop);
        const { pactId, pact } = finalizePact(propRef, prop, basePairs);
        notifyEvent = { kind: "pact", pact, actor: seat };
        result = { status: "accepted", pactId, members: pact.members };
        return;
      }
      tx.set(propRef, prop);
      notifyEvent = { kind: "proposal", proposal: prop, actor: seat };
      result = { status: "open", proposalId: propRef.id, awaitingAlly: !fromReady };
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
      const approvals = Object.assign({}, pd.approvals, { [seat]: true });
      const allM = [...new Set([...pd.fromMembers, ...pd.toMembers])].sort();
      const wasStaged = (pd.visibleTo || []).length < allM.length;
      const fromReady = pd.fromMembers.every(u => approvals[u]);

      if (wasStaged && !fromReady) {
        tx.update(targetDoc.ref, { approvals });
        result = { status: "open", proposalId };
        return;
      }

      // If our ally just completed fromMembers approval, deliver the invite to toMembers now
      let declinedBy = null;
      if (wasStaged && fromReady) {
        for (const uid of pd.toMembers) {
          if (approvals[uid]) continue;
          if (players[uid] && players[uid].bot) {
            if (botAccepts(uid, pd.createdBy, pd.gold || 0)) approvals[uid] = true;
            else { declinedBy = uid; break; }
          }
        }
        if (declinedBy) {
          tx.update(targetDoc.ref, { status: "declined", approvals, visibleTo: allM, declinedBy, resolvedAt: now });
          notifyEvent = { kind: "declined", proposal: pd, actor: declinedBy };
          result = { status: "declined", proposalId, declinedBy };
          return;
        }
      }

      const updated = Object.assign({}, pd, { approvals, visibleTo: allM });
      if (allM.every(u => approvals[u])) {
        // Allow toMembers (or a solo lord) to leave any same-day live pact cleanly when accepting
        const basePairs = await leavePacts(pd.toMembers, pd.fromMembers);
        const curGraph = connectedGroups(rosterIds, basePairs);
        const curFrom = curGraph.groupOf(pd.createdBy);
        const curTo = curGraph.groupOf(pd.toMembers[0]);
        if (curFrom.join(",") === curTo.join(",")) {
          tx.update(targetDoc.ref, { status: "expired", expiredReason: "already_allied", resolvedAt: now });
          throw failed("You are already allied.");
        }
        const combined = [...new Set([...curFrom, ...curTo])].sort();
        if (combined.length > BLOC_MAX || hasFeudBetween(curFrom, curTo, feuds) || curGraph.sideCount(allPairsOf(combined)) < 2) {
          tx.update(targetDoc.ref, { status: "expired", expiredReason: "conflict", resolvedAt: now });
          throw failed("That alliance can no longer be formed.");
        }
        const { pactId, pact } = finalizePact(targetDoc.ref, Object.assign({}, updated, { fromMembers: curFrom, toMembers: curTo }), basePairs);
        notifyEvent = { kind: "pact", pact, actor: seat };
        result = { status: "accepted", pactId, members: pact.members };
      } else {
        tx.update(targetDoc.ref, { approvals, visibleTo: allM });
        if (wasStaged && fromReady) notifyEvent = { kind: "proposal", proposal: updated, actor: pd.createdBy, onlyTo: pd.toMembers };
        result = { status: "open", proposalId, delivered: wasStaged && fromReady };
      }
    }
  });

  if (send) {
    try {
      for (const ev of leftEvents) await notifyPactLeft(db, gameRef, ev.leaver, ev.partners, pubs, send);
      for (const ev of expiredEvents) await notifyProposalDeclined(db, gameRef, ev.proposal, ev.actor, pubs, send, ev.reason);
      if (notifyEvent) {
        if (notifyEvent.kind === "backing") await notifyBacking(db, gameRef, notifyEvent.to, notifyEvent.status, send);
        else if (notifyEvent.kind === "proposal") await notifyProposal(db, gameRef, notifyEvent.proposal, notifyEvent.actor, pubs, send, notifyEvent.onlyTo || null);
        else if (notifyEvent.kind === "pact") await notifyPactFormed(db, gameRef, notifyEvent.pact, notifyEvent.actor, pubs, rosterIds, publicAlliances, send);
        else if (notifyEvent.kind === "declined") await notifyProposalDeclined(db, gameRef, notifyEvent.proposal, notifyEvent.actor, pubs, send);
      }
    } catch (e) {
      console.error("Daily Siege diplomacy notify failed", gameId, e && e.message);
    }
  }

  return result;
}

module.exports = { diplomacyAction };

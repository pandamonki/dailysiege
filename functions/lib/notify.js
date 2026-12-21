// Push notifications: who to tell, and what to say. Sending itself is handed in (`send`), so the
// rules here can be tested without Firebase Cloud Messaging.
//
//   - the battle has been fought: every lord in it, with a line for anyone who received an alliance invitation
//   - orders lock in an hour: only lords who have not sealed today's orders
const { FieldValue } = require("firebase-admin/firestore");

const label = p => { const n = String((p && p.nick) || "").trim(), r = String((p && p.real) || "").trim(); return n || r || "A lord"; };
const list = a => (a.length <= 1 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);

// What each lord is told once a day's battle has been fought. Spoiler-free: never announces the winner or placement.
// Returns { seatId: { title, body, tag, link } }.
function battleMessages(doc, pubs) {
  const out = {}, plans = (doc.inputs && doc.inputs.plans) || [], day = plans.length ? doc.day : null;
  const dayKey = doc.dayKey;
  for (const r of doc.results || []) {
    const invites = plans.filter(p => p.pid !== r.pid && p.offers && p.offers[r.pid] && (!dayKey || p.offers[r.pid].day === dayKey)).map(p => label(pubs[p.pid]));
    const outcome = "The battle has been fought. Tap to watch the replay!";
    out[r.pid] = { title: `Daily Siege: day ${day} battle ready`, body: outcome + (invites.length ? ` ${list(invites)} invited you to an alliance.` : "") + (doc.inputs && doc.inputs.final ? "" : " Tomorrow's planning is open."), tag: "battle", link: "/" };
  }
  return out;
}

// The accounts that play each seat, and their notification tokens: { seatId: [{ uid, token }] }
async function tokensFor(db, gameRef, seats) {
  const want = new Set(seats), members = await gameRef.collection("members").get(), out = {};
  await Promise.all(members.docs.map(async m => {
    const seat = m.get("seat") || m.id; if (!want.has(seat)) return;
    const u = await db.collection("users").doc(m.id).get();
    for (const token of (u.exists && u.get("fcmTokens")) || []) (out[seat] = out[seat] || []).push({ uid: m.id, token });
  }));
  return out;
}

// Send one message per seat. `send(token, message)` resolves, or rejects with { code } for a dead token, which is then forgotten.
async function deliver(db, gameRef, messages, send) {
  const tokens = await tokensFor(db, gameRef, Object.keys(messages)); let sent = 0;
  await Promise.all(Object.entries(messages).flatMap(([seat, msg]) => (tokens[seat] || []).map(async ({ uid, token }) => {
    try { await send(token, Object.assign({}, msg, { link: "/?war=" + gameRef.id, war: gameRef.id })); sent++; } // the link opens this war, for lords in several
    catch (e) { const code = String((e && e.code) || ""); if (/registration-token-not-registered|invalid-registration-token|invalid-argument/.test(code)) await db.collection("users").doc(uid).update({ fcmTokens: FieldValue.arrayRemove(token) }).catch(() => {}); }
  })));
  return sent;
}

async function notifyBattle(db, gameRef, dayKey, doc, send) {
  const pubs = Object.fromEntries((await gameRef.collection("players").get()).docs.map(d => [d.id, d.data()]));
  return deliver(db, gameRef, battleMessages(Object.assign({ dayKey }, doc), pubs), send);
}

/**
 * "Orders lock in an hour", once per game per day, to the lords who have not sealed.
 * Looks at games whose lock is between now and `ahead` from now and that have not been reminded for that day.
 */
async function remindUnsealed(db, send, { now = Date.now(), ahead = 60 * 60000, wRoster } = {}) {
  const { Timestamp } = require("firebase-admin/firestore");
  const soon = await db.collection("games").where("nextLockAt", ">", Timestamp.fromMillis(now)).where("nextLockAt", "<=", Timestamp.fromMillis(now + ahead)).get(), out = {};
  for (const g of soon.docs) {
    const cfg = g.data(); if (!cfg.planDay || cfg.remindedFor === cfg.planDay) continue;
    const pubs = Object.fromEntries((await g.ref.collection("players").get()).docs.map(d => [d.id, d.data()]));
    const fighting = wRoster ? wRoster(pubs, cfg) : Object.keys(pubs).filter(u => !pubs[u].left && !pubs[u].pending);
    const late = fighting.filter(u => !pubs[u].bot && pubs[u].sealedFor !== cfg.planDay), mins = Math.max(1, Math.round((cfg.nextLockAt.toMillis() - now) / 60000));
    await g.ref.update({ remindedFor: cfg.planDay }); // marked first: a reminder must never be sent twice
    const msg = { title: "Daily Siege: orders lock soon", body: `Your orders are not sealed yet, and the battle is in ${mins >= 55 ? "an hour" : mins + " minutes"}.`, tag: "reminder", link: "/" };
    out[g.id] = { reminded: late, sent: late.length && fighting.length >= 2 ? await deliver(db, g.ref, Object.fromEntries(late.map(u => [u, msg])), send) : 0 };
  }
  return out;
}

async function notifyProposal(db, gameRef, proposal, actorSeat, pubs, send, onlySeats = null) {
  const fromNames = list((proposal.fromMembers || []).map(u => label(pubs[u])));
  const toNames = list((proposal.toMembers || []).map(u => label(pubs[u])));
  const dowry = proposal.gold ? ` (${proposal.gold}g dowry)` : "";
  const targets = onlySeats || proposal.visibleTo || [];
  const msgs = {};
  for (const uid of targets) {
    if (uid === actorSeat || (pubs[uid] && pubs[uid].bot)) continue;
    const isAlly = (proposal.fromMembers || []).includes(uid);
    msgs[uid] = {
      title: isAlly ? "Daily Siege: approve new ally" : "Daily Siege: alliance invitation",
      body: isAlly
        ? `${label(pubs[actorSeat])} wants to invite ${toNames} to your alliance${dowry}. Open Alliances to approve or decline.`
        : `${fromNames} invited you to an alliance${dowry}. Open Alliances to accept or decline before tonight's battle.`,
      tag: "diplomacy",
      link: "/",
    };
  }
  return Object.keys(msgs).length ? deliver(db, gameRef, msgs, send) : 0;
}

// Keep the plot and all names off the lock screen.
async function notifyBacking(db, gameRef, to, status, send) {
  const body = status === "open" ? "A private invitation is waiting in Allies." : "A private invitation was " + status + ". Open Allies for details.";
  return deliver(db, gameRef, { [to]: { title: "Daily Siege", body, tag: "diplomacy", link: "/" } }, send);
}

async function notifyPactLeft(db, gameRef, leaverSeat, partnerSeats, pubs, send) {
  const msgs = {};
  for (const uid of partnerSeats || []) {
    if (uid === leaverSeat || (pubs[uid] && pubs[uid].bot)) continue;
    msgs[uid] = {
      title: "Daily Siege: ally left your alliance",
      body: `${label(pubs[leaverSeat])} left your alliance. You can invite another lord before orders lock.`,
      tag: "ally-left-" + leaverSeat,
      link: "/",
    };
  }
  return Object.keys(msgs).length ? deliver(db, gameRef, msgs, send) : 0;
}

async function notifyPactFormed(db, gameRef, pact, actorSeat, pubs, rosterIds, publicAlliances, send) {
  const members = pact.members || [];
  const names = list(members.map(u => label(pubs[u])));
  const msgs = {};
  for (const uid of members) {
    if (uid === actorSeat || (pubs[uid] && pubs[uid].bot)) continue;
    const others = list(members.filter(x => x !== uid).map(u => label(pubs[u])));
    msgs[uid] = {
      title: "Daily Siege: alliance formed",
      body: `You are now allied with ${others} for tonight's battle.`,
      tag: "diplomacy",
      link: "/",
    };
  }
  if (publicAlliances) {
    for (const uid of rosterIds || []) {
      if (members.includes(uid) || (pubs[uid] && pubs[uid].bot)) continue;
      msgs[uid] = {
        title: "Daily Siege: new alliance formed",
        body: `${names} formed an alliance for tonight's battle! Open Alliances to respond before dusk.`,
        tag: "diplomacy-public",
        link: "/",
      };
    }
  }
  return Object.keys(msgs).length ? deliver(db, gameRef, msgs, send) : 0;
}

async function notifyProposalDeclined(db, gameRef, proposal, actorSeat, pubs, send, reason) {
  const targets = [...new Set([proposal.createdBy, ...(proposal.fromMembers || [])])].filter(u => u && u !== actorSeat && !(pubs[u] && pubs[u].bot));
  if (!targets.length) return 0;
  const joinedOther = reason === "joined_other";
  const title = joinedOther ? "Daily Siege: alliance offer expired" : "Daily Siege: invitation declined";
  const body = joinedOther
    ? `${label(pubs[actorSeat])} joined another alliance. You can invite another lord before dusk.`
    : `${label(pubs[actorSeat])} declined your alliance proposal. You can invite another lord before dusk.`;
  const msgs = {};
  for (const u of targets) msgs[u] = { title, body, tag: "diplomacy", link: "/" };
  return deliver(db, gameRef, msgs, send);
}

module.exports = { battleMessages, notifyBattle, remindUnsealed, tokensFor, notifyProposal, notifyPactFormed, notifyProposalDeclined, notifyPactLeft, notifyBacking };

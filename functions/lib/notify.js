// Push notifications: who to tell, and what to say. Sending itself is handed in (`send`), so the
// rules here can be tested without Firebase Cloud Messaging.
//
//   - the battle has been fought: every lord in it, with a line for anyone who received an alliance invitation
//   - orders lock in an hour: only lords who have not sealed today's orders

const label = p => { const n = String((p && p.nick) || "").trim(), r = String((p && p.real) || "").trim(); return n || r || "A lord"; };
const list = a => (a.length <= 1 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);
const warNamesSummary = names => {
  const clean = names.map(n => String(n || "").trim()).filter(Boolean);
  if (!clean.length) return "";
  if (clean.length <= 2) return list(clean);
  const rest = clean.length - 2;
  return `${clean[0]}, ${clean[1]} and ${rest} other war${rest === 1 ? "" : "s"}`;
};

// Does this user want a push notification for `gameId` and `category`?
// Everything defaults to on so existing players keep all alerts without migration.
// Categories: "lobby" | "reminder" | "battle" | "diplomacy" | "announcement".
function wantsNotification(prefs, gameId, category) {
  if (!prefs || typeof prefs !== "object") return true;
  if (category === "announcement") return prefs.announcements !== false;
  const w = prefs.wars && gameId ? prefs.wars[gameId] : null;
  if (!w || typeof w !== "object") return true;
  if (w.muted === true) return false;
  if (category && w[category] === false) return false;
  return true;
}

// What each lord is told once a day's battle has been fought. Spoiler-free: never announces the winner or placement.
// Returns { seatId: { title, body, tag, link } }.
function battleMessages(doc, pubs, warName = "") {
  const out = {}, plans = (doc.inputs && doc.inputs.plans) || [], day = plans.length ? doc.day : null;
  const dayKey = doc.dayKey;
  const name = String(warName || "").trim();
  const title = name ? `Daily Siege: ${name} — day ${day} battle ready` : `Daily Siege: day ${day} battle ready`;
  for (const r of doc.results || []) {
    const invites = plans.filter(p => p.pid !== r.pid && p.offers && p.offers[r.pid] && (!dayKey || p.offers[r.pid].day === dayKey)).map(p => label(pubs[p.pid]));
    const body = "Tap to watch the battle." + (invites.length ? ` ${list(invites)} invited you to an alliance.` : "");
    out[r.pid] = { title, body, tag: "battle", link: "/" };
  }
  return out;
}

async function sendToUser(db, uid, tokens, msg, send) {
  let sent = 0;
  const unique = [...new Set((tokens || []).filter(t => typeof t === "string" && t))];
  await Promise.all(unique.map(async token => {
    try { await send(token, msg); sent++; }
    catch (e) {
      const code = String((e && e.code) || "");
      if (/registration-token-not-registered|invalid-registration-token|invalid-argument/.test(code)) {
        const { FieldValue } = require("firebase-admin/firestore");
        await db.collection("users").doc(uid).update({ fcmTokens: FieldValue.arrayRemove(token) }).catch(() => {});
      }
    }
  }));
  return sent;
}

// The accounts that play each seat, and their notification tokens: { seatId: [{ uid, token }] }
async function tokensFor(db, gameRef, seats, category = null) {
  const want = new Set(seats), members = await gameRef.collection("members").get(), out = {};
  await Promise.all(members.docs.map(async m => {
    const seat = m.get("seat") || m.id; if (!want.has(seat)) return;
    const u = await db.collection("users").doc(m.id).get();
    if (!u.exists) return;
    if (category && !wantsNotification(u.get("notifyPrefs"), gameRef.id, category)) return;
    for (const token of u.get("fcmTokens") || []) (out[seat] = out[seat] || []).push({ uid: m.id, token });
  }));
  return out;
}

// Send one message per seat. `send(token, message)` resolves, or rejects with { code } for a dead token, which is then forgotten.
async function deliver(db, gameRef, messages, send, { category = null } = {}) {
  const tokens = await tokensFor(db, gameRef, Object.keys(messages), category); let sent = 0;
  await Promise.all(Object.entries(messages).flatMap(([seat, msg]) => (tokens[seat] || []).map(async ({ uid, token }) => {
    try { await send(token, Object.assign({}, msg, { link: "/?war=" + gameRef.id, war: gameRef.id })); sent++; } // the link opens this war, for lords in several
    catch (e) { const code = String((e && e.code) || ""); if (/registration-token-not-registered|invalid-registration-token|invalid-argument/.test(code)) { const { FieldValue } = require("firebase-admin/firestore"); await db.collection("users").doc(uid).update({ fcmTokens: FieldValue.arrayRemove(token) }).catch(() => {}); } }
  })));
  return sent;
}

async function notifyBattle(db, gameRef, dayKey, doc, send, { warName = "" } = {}) {
  const pubs = Object.fromEntries((await gameRef.collection("players").get()).docs.map(d => [d.id, d.data()]));
  return deliver(db, gameRef, battleMessages(Object.assign({ dayKey }, doc), pubs, warName), send, { category: "battle" });
}

// Deliver battle-ready alerts for several games resolved in the same sweep.
// A player whose battle finished in one war gets that war's alert; a player with 2+ wars gets one grouped alert.
async function deliverBattleBatch(db, items, send) {
  if (!send || !Array.isArray(items) || !items.length) return 0;
  const perUser = new Map(); // uid -> [{ gameId, warName, msg, hasInvite }]
  await Promise.all(items.map(async item => {
    const { gameRef, dayKey, doc } = item;
    const gameId = item.gameId || gameRef.id;
    const warName = String(item.warName || "").trim();
    const [playersSnap, membersSnap] = await Promise.all([
      gameRef.collection("players").get(),
      gameRef.collection("members").get(),
    ]);
    const pubs = Object.fromEntries(playersSnap.docs.map(d => [d.id, d.data()]));
    const msgs = battleMessages(Object.assign({ dayKey }, doc), pubs, warName);
    const plans = (doc.inputs && doc.inputs.plans) || [];
    for (const m of membersSnap.docs) {
      const seat = m.get("seat") || m.id;
      const msg = msgs[seat];
      if (!msg) continue;
      const hasInvite = plans.some(p => p.pid !== seat && p.offers && p.offers[seat] && (!dayKey || p.offers[seat].day === dayKey));
      let arr = perUser.get(m.id);
      if (!arr) { arr = []; perUser.set(m.id, arr); }
      arr.push({ gameId, warName, msg, hasInvite });
    }
  }));
  let sent = 0;
  await Promise.all([...perUser.entries()].map(async ([uid, entries]) => {
    const u = await db.collection("users").doc(uid).get();
    if (!u.exists) return;
    const tokens = u.get("fcmTokens") || [];
    if (!tokens.length) return;
    const prefs = u.get("notifyPrefs");
    const wanted = entries.filter(e => wantsNotification(prefs, e.gameId, "battle"));
    if (!wanted.length) return;
    if (wanted.length === 1) {
      const only = wanted[0];
      const n = await sendToUser(db, uid, tokens, Object.assign({}, only.msg, { link: "/?war=" + only.gameId, war: only.gameId }), send);
      sent += n;
      return;
    }
    const named = warNamesSummary(wanted.map(e => e.warName));
    const hasInvite = wanted.some(e => e.hasInvite);
    const body = (named ? `Battles finished in ${named}. Tap to watch.` : `${wanted.length} battle reports are ready. Tap to watch.`)
      + (hasInvite ? " You also have an alliance invitation." : "");
    const n = await sendToUser(db, uid, tokens, {
      title: `Daily Siege: ${wanted.length} battle reports ready`,
      body,
      tag: "battle-multi",
      link: "/",
    }, send);
    sent += n;
  }));
  return sent;
}

/**
 * "Orders lock in an hour", once per game per day, to the lords who have not sealed.
 * Looks at games whose lock is between now and `ahead` from now and that have not been reminded for that day.
 * When a player has unsealed orders in 2+ wars due in the same sweep, they receive one grouped notification.
 */
async function remindUnsealed(db, send, { now = Date.now(), ahead = 60 * 60000, wRoster, Timestamp } = {}) {
  const Ts = Timestamp || require("firebase-admin/firestore").Timestamp;
  const soon = await db.collection("games").where("nextLockAt", ">", Ts.fromMillis(now)).where("nextLockAt", "<=", Ts.fromMillis(now + ahead)).get(), out = {};
  const perUser = new Map(); // uid -> [{ gameId, warName, mins }]
  for (const g of soon.docs) {
    const cfg = g.data(); if (!cfg.planDay || cfg.remindedFor === cfg.planDay) continue;
    const pubs = Object.fromEntries((await g.ref.collection("players").get()).docs.map(d => [d.id, d.data()]));
    const fighting = wRoster ? wRoster(pubs, cfg) : Object.keys(pubs).filter(u => !pubs[u].left && !pubs[u].pending);
    const late = fighting.filter(u => !pubs[u].bot && pubs[u].sealedFor !== cfg.planDay), mins = Math.max(1, Math.round((cfg.nextLockAt.toMillis() - now) / 60000));
    await g.ref.update({ remindedFor: cfg.planDay }); // marked first: a reminder must never be sent twice
    out[g.id] = { reminded: late, sent: 0 };
    if (!late.length || fighting.length < 2) continue;
    const lateSet = new Set(late);
    const members = await g.ref.collection("members").get();
    for (const m of members.docs) {
      const seat = m.get("seat") || m.id;
      if (!lateSet.has(seat)) continue;
      let arr = perUser.get(m.id);
      if (!arr) { arr = []; perUser.set(m.id, arr); }
      arr.push({ gameId: g.id, warName: String(cfg.name || "").trim(), mins });
    }
  }
  await Promise.all([...perUser.entries()].map(async ([uid, entries]) => {
    const u = await db.collection("users").doc(uid).get();
    if (!u.exists) return;
    const tokens = u.get("fcmTokens") || [];
    if (!tokens.length) return;
    const prefs = u.get("notifyPrefs");
    const wanted = entries.filter(e => wantsNotification(prefs, e.gameId, "reminder"));
    if (!wanted.length) return;
    if (wanted.length === 1) {
      const only = wanted[0];
      const when = only.mins >= 55 ? "an hour" : `${only.mins} minutes`;
      const msg = {
        title: only.warName ? `Daily Siege: ${only.warName} — orders lock soon` : "Daily Siege: orders lock soon",
        body: `Your orders are not sealed yet, and the battle is in ${when}.`,
        tag: "reminder",
        war: only.gameId,
        link: "/?war=" + only.gameId,
      };
      const n = await sendToUser(db, uid, tokens, msg, send);
      if (out[only.gameId]) out[only.gameId].sent += n;
      return;
    }
    const minMins = Math.min(...wanted.map(e => e.mins));
    const when = minMins >= 55 ? "an hour" : `${minMins} minutes`;
    const named = warNamesSummary(wanted.map(e => e.warName));
    const msg = {
      title: `Daily Siege: orders lock soon (${wanted.length} wars)`,
      body: named ? `Orders aren't sealed yet in ${named} (next lock in ${when}).` : `Orders aren't sealed yet in ${wanted.length} wars (next lock in ${when}).`,
      tag: "reminder-multi",
      link: "/",
    };
    const n = await sendToUser(db, uid, tokens, msg, send);
    if (n > 0 && out[wanted[0].gameId]) out[wanted[0].gameId].sent += n;
  }));
  return out;
}

async function notifyProposal(db, gameRef, proposal, actorSeat, pubs, send, onlySeats = null) {
  const fromNames = list((proposal.fromMembers || []).map(u => label(pubs[u])));
  const toNames = list((proposal.toMembers || []).map(u => label(pubs[u])));
  const targets = onlySeats || proposal.visibleTo || [];
  const msgs = {};
  for (const uid of targets) {
    if (uid === actorSeat || (pubs[uid] && pubs[uid].bot)) continue;
    const isAlly = (proposal.fromMembers || []).includes(uid);
    msgs[uid] = {
      title: isAlly ? "Daily Siege: approve new ally" : "Daily Siege: alliance invitation",
      body: isAlly
        ? `${label(pubs[actorSeat])} wants to invite ${toNames} to your alliance. Open Alliances to approve or decline.`
        : `${fromNames} invited you to an alliance. Open Alliances to accept or decline before tonight's battle.`,
      tag: "diplomacy",
      link: "/",
    };
  }
  return Object.keys(msgs).length ? deliver(db, gameRef, msgs, send, { category: "diplomacy" }) : 0;
}

// Keep the plot and all names off the lock screen.
async function notifyBacking(db, gameRef, to, status, send) {
  const body = status === "open" ? "A private invitation is waiting in Allies." : "A private invitation was " + status + ". Open Allies for details.";
  return deliver(db, gameRef, { [to]: { title: "Daily Siege", body, tag: "diplomacy", link: "/" } }, send, { category: "diplomacy" });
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
  return Object.keys(msgs).length ? deliver(db, gameRef, msgs, send, { category: "diplomacy" }) : 0;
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
  return Object.keys(msgs).length ? deliver(db, gameRef, msgs, send, { category: "diplomacy" }) : 0;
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
  return deliver(db, gameRef, msgs, send, { category: "diplomacy" });
}

const LOBBY_REMIND_COOLDOWN_MS = 30 * 60000;

async function remindLobbyUnready(db, gameId, actorUid, send, { now = Date.now(), cooldownMs = LOBBY_REMIND_COOLDOWN_MS } = {}) {
  const failed = msg => Object.assign(new Error(msg), { plain: true });
  const gameRef = db.collection("games").doc(gameId);
  const [memberSnap, playersSnap] = await Promise.all([
    gameRef.collection("members").doc(actorUid).get(),
    gameRef.collection("players").get(),
  ]);
  if (!memberSnap.exists) throw failed("You're not a member of this war.");
  const actorSeat = memberSnap.get("seat") || actorUid;
  const pubs = Object.fromEntries(playersSnap.docs.map(d => [d.id, d.data()]));
  const actorPlayer = pubs[actorSeat];

  const { cfg, war, targets } = await db.runTransaction(async tx => {
    const gameSnap = await tx.get(gameRef);
    if (!gameSnap.exists) throw failed("This game was not found.");
    const c = gameSnap.data();
    const isHost = c.host === actorUid;
    if (!isHost && (!actorPlayer || actorPlayer.left || actorPlayer.pending)) {
      throw failed("Finish registering before sending reminders.");
    }
    const lobby = !!c.lobby && !c.startDate && (!c.lobbyEnds || c.lobbyEnds > now);
    if (!lobby) throw failed("Registration is already closed.");
    const last = Number(c.lobbyRemindedAt) || 0;
    if (last && now - last < cooldownMs) {
      const mins = Math.max(1, Math.ceil((cooldownMs - (now - last)) / 60000));
      throw failed(`A reminder was already sent. Try again in ${mins} min.`);
    }
    const w = Number(c.war) || 1;
    const t = Object.entries(pubs)
      .filter(([uid, p]) => uid !== actorSeat && !p.bot && !p.left && Number(p.sitOutWar) !== w && Number(p.readyWar) !== w)
      .map(([uid]) => uid);
    if (!t.length) throw failed("Everyone else is already ready.");
    tx.update(gameRef, { lobbyRemindedAt: now });
    return { cfg: c, war: w, targets: t };
  });

  const senderName = label(actorPlayer);
  const warLabel = cfg.name ? `${cfg.name} (War ${war})` : `War ${war}`;
  const msg = {
    title: `Daily Siege: ${warLabel} ready check`,
    body: `${senderName} is waiting in the Muster Hall. Choose your hero and tap Ready, or opt out if you're sitting this war out.`,
    tag: "lobby-remind",
    link: "/",
  };
  const sent = await deliver(db, gameRef, Object.fromEntries(targets.map(u => [u, msg])), send, { category: "lobby" });
  return { notified: targets.length, sent, names: targets.map(u => label(pubs[u])), lobbyRemindedAt: now };
}

module.exports = { wantsNotification, battleMessages, notifyBattle, deliverBattleBatch, remindUnsealed, remindLobbyUnready, tokensFor, notifyProposal, notifyPactFormed, notifyProposalDeclined, notifyPactLeft, notifyBacking };

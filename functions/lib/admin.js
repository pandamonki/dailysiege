// Admin Portal server helpers: list all wars, inspect a war with player names, emails & stats.
// Only called by admin-gated Cloud Functions in functions/index.js.

const ADMIN_EMAILS = ["pandamonkidluffy@gmail.com", "joshuadeacon1993@gmail.com"];

function isAdminAuth(auth) {
  if (!auth || !auth.token) return false;
  if (auth.token.email_verified !== true) return false;
  const email = String(auth.token.email || "").trim().toLowerCase();
  return ADMIN_EMAILS.includes(email);
}

const msOf = v => {
  if (!v) return null;
  if (typeof v === "number") return v;
  if (typeof v.toMillis === "function") return v.toMillis();
  return null;
};

const labelOf = p => {
  const n = String((p && p.nick) || "").trim();
  const r = String((p && p.real) || "").trim();
  if (n && r && n.toLowerCase() !== r.toLowerCase()) return `${n} (${r})`;
  return n || r || "Unnamed";
};

function warStatus(g) {
  const start = g.startDate || null;
  const day = start && g.planDay ? ((Math.round((Date.parse(g.planDay) - Date.parse(start)) / 864e5) % 7) + 7) % 7 + 1 : null;
  if (g.lobby && !start) return { status: "Registration open", day: 0 };
  if (day) return { status: `Day ${day} of 7`, day };
  return { status: "Starting", day: 0 };
}

async function fetchAuthUsers(auth, uids) {
  const uniq = [...new Set((uids || []).filter(u => typeof u === "string" && u && !u.startsWith("bot")))];
  const out = {};
  if (!auth || !uniq.length) return out;
  for (let i = 0; i < uniq.length; i += 100) {
    const batch = uniq.slice(i, i + 100).map(uid => ({ uid }));
    try {
      const res = await auth.getUsers(batch);
      for (const u of res.users || []) {
        out[u.uid] = { email: u.email || "", displayName: u.displayName || "" };
      }
    } catch {
      // Fallback per-uid if batch fails (e.g. malformed uid)
      for (const { uid } of batch) {
        try {
          const u = await auth.getUser(uid);
          out[uid] = { email: u.email || "", displayName: u.displayName || "" };
        } catch {
          // ignore missing/deleted auth users
        }
      }
    }
  }
  return out;
}

async function listAllWars(db, auth) {
  const gamesSnap = await db.collection("games").get();
  const hostUids = gamesSnap.docs.map(d => d.get("host")).filter(Boolean);
  const authMap = await fetchAuthUsers(auth, hostUids);

  const rows = await Promise.all(gamesSnap.docs.map(async doc => {
    const g = doc.data() || {};
    const [playersSnap, battlesSnap] = await Promise.all([
      doc.ref.collection("players").get().catch(() => ({ docs: [] })),
      doc.ref.collection("battles").get().catch(() => ({ docs: [] })),
    ]);
    let humans = 0, bots = 0, left = 0, pending = 0, hostDoc = null;
    for (const pd of playersSnap.docs) {
      const p = pd.data() || {};
      if (pd.id === g.host) hostDoc = p;
      if (p.left) { left++; continue; }
      if (p.bot) bots++;
      else {
        humans++;
        if (p.pending) pending++;
      }
    }
    const { status, day } = warStatus(g);
    const hAuth = (g.host && authMap[g.host]) || {};
    const hostName = hostDoc ? labelOf(hostDoc) : (hAuth.displayName || hAuth.email || g.host || "Unknown");
    return {
      id: doc.id,
      war: g.war || 1,
      hostUid: g.host || "",
      hostName,
      hostEmail: hAuth.email || "",
      status,
      day,
      planDay: g.planDay || null,
      startDate: g.startDate || null,
      lockHour: g.lockHour ?? null,
      tz: g.tz || "UTC",
      inviteCode: g.inviteCode || "",
      maxPlayers: g.maxPlayers || 8,
      humans,
      bots,
      left,
      pending,
      battlesCount: battlesSnap.docs.length,
      hallCount: Array.isArray(g.hall) ? g.hall.length : 0,
      createdAt: msOf(g.createdAt),
      resolvedAt: msOf(g.resolvedAt),
    };
  }));

  rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0) || (a.id < b.id ? -1 : 1));
  return { wars: rows };
}

async function getWarDetail(db, auth, gameId) {
  const ref = db.collection("games").doc(gameId);
  const snap = await ref.get();
  if (!snap.exists) {
    const err = new Error("War not found.");
    err.plain = true;
    throw err;
  }
  const g = snap.data() || {};
  const [playersSnap, membersSnap, battlesSnap] = await Promise.all([
    ref.collection("players").get(),
    ref.collection("members").get(),
    ref.collection("battles").get(),
  ]);

  // Map seat ID -> auth UID (usually identical unless seat was reassigned)
  const seatToAuthUid = {};
  const allAuthUids = [];
  if (g.host) allAuthUids.push(g.host);
  for (const md of membersSnap.docs) {
    const seat = md.get("seat") || md.id;
    seatToAuthUid[seat] = md.id;
    allAuthUids.push(md.id);
  }
  for (const pd of playersSnap.docs) {
    if (!pd.get("bot")) allAuthUids.push(pd.id);
  }
  const authMap = await fetchAuthUsers(auth, allAuthUids);

  // Aggregate current war stats from battles in the current week
  const curWeek = g.startDate || null;
  const stats = {};
  const ensureStat = pid => (stats[pid] || (stats[pid] = { points: 0, kills: 0, deaths: 0, assists: 0, ukills: 0, castles: 0, wins: 0 }));
  const battles = [];
  for (const bd of battlesSnap.docs) {
    const b = bd.data() || {};
    const inCur = !curWeek || !b.week || b.week === curWeek;
    const results = Array.isArray(b.results) ? b.results : [];
    const winner = results.find(r => r.place === 1);
    battles.push({
      key: bd.id,
      day: b.day || null,
      week: b.week || null,
      playersCount: results.length,
      winnerPid: winner ? winner.pid : null,
      inCurrentWar: inCur,
    });
    if (inCur) {
      for (const r of results) {
        const s = ensureStat(r.pid);
        s.points += r.points || 0;
        s.kills += r.kills || 0;
        s.deaths += r.deaths || 0;
        s.assists += r.assists || 0;
        s.ukills += r.ukills || 0;
        s.castles += r.castles || 0;
        if (r.place === 1) s.wins++;
      }
    }
  }
  battles.sort((a, b) => (a.key < b.key ? -1 : 1));

  const players = playersSnap.docs.map(pd => {
    const p = pd.data() || {};
    const seatId = pd.id;
    const authUid = seatToAuthUid[seatId] || seatId;
    const au = (!p.bot && authMap[authUid]) || {};
    const st = stats[seatId] || { points: 0, kills: 0, deaths: 0, assists: 0, ukills: 0, castles: 0, wins: 0 };
    return {
      uid: seatId,
      authUid: p.bot ? "" : authUid,
      name: labelOf(p),
      nick: p.nick || "",
      real: p.real || "",
      email: p.bot ? "" : (au.email || ""),
      cls: p.cls || "",
      bot: !!p.bot,
      left: !!p.left,
      pending: !!p.pending,
      isHost: seatId === g.host || authUid === g.host,
      sealed: !!(g.planDay && p.sealedFor === g.planDay),
      points: st.points,
      kills: st.kills,
      deaths: st.deaths,
      assists: st.assists,
      ukills: st.ukills,
      castles: st.castles,
      wins: st.wins,
    };
  });

  players.sort((a, b) => Number(a.left) - Number(b.left) || b.points - a.points || b.kills - a.kills || (a.name < b.name ? -1 : 1));
  let rank = 1;
  players.forEach(p => { p.rank = p.left ? null : rank++; });

  const hostPlayer = players.find(p => p.isHost);
  const hAuth = (g.host && authMap[g.host]) || {};
  const { status, day } = warStatus(g);

  return {
    war: {
      id: gameId,
      war: g.war || 1,
      hostUid: g.host || "",
      hostName: hostPlayer ? hostPlayer.name : (hAuth.displayName || hAuth.email || g.host || "Unknown"),
      hostEmail: (hostPlayer && hostPlayer.email) || hAuth.email || "",
      status,
      day,
      planDay: g.planDay || null,
      startDate: g.startDate || null,
      lockHour: g.lockHour ?? null,
      tz: g.tz || "UTC",
      inviteCode: g.inviteCode || "",
      maxPlayers: g.maxPlayers || 8,
      humans: players.filter(p => !p.bot && !p.left).length,
      bots: players.filter(p => p.bot && !p.left).length,
      battlesCount: battles.length,
      createdAt: msOf(g.createdAt),
      resolvedAt: msOf(g.resolvedAt),
    },
    players,
    battles: battles.map(b => {
      const wp = players.find(p => p.uid === b.winnerPid);
      return { key: b.key, day: b.day, week: b.week, playersCount: b.playersCount, winnerName: wp ? wp.name : "", inCurrentWar: b.inCurrentWar };
    }),
  };
}

async function broadcastPush(db, send, { title, body, tag = "announcement", link = "/" }) {
  const { FieldValue } = require("firebase-admin/firestore");
  const snap = await db.collection("users").get();
  const seen = new Set();
  const targets = [];
  for (const doc of snap.docs) {
    const tokens = doc.get("fcmTokens");
    if (!Array.isArray(tokens)) continue;
    for (const token of tokens) {
      if (typeof token === "string" && token && !seen.has(token)) {
        seen.add(token);
        targets.push({ uid: doc.id, token });
      }
    }
  }
  let sent = 0, failed = 0;
  await Promise.all(targets.map(async ({ uid, token }) => {
    try {
      await send(token, { title, body, tag, link });
      sent++;
    } catch (e) {
      failed++;
      const code = String((e && e.code) || "");
      if (/registration-token-not-registered|invalid-registration-token|invalid-argument/.test(code)) {
        await db.collection("users").doc(uid).update({ fcmTokens: FieldValue.arrayRemove(token) }).catch(() => {});
      }
    }
  }));
  return { sent, failed, total: targets.length };
}

module.exports = { ADMIN_EMAILS, isAdminAuth, listAllWars, getWarDetail, broadcastPush };

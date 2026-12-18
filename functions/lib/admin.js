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

function cleanImage(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/^https:\/\/[^\s"'<>]{4,1000}$/i.test(s)) return s;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(s) && s.length <= 400000) return s;
  const err = new Error("Image must be an https:// URL or an uploaded image under 300 KB.");
  err.plain = true;
  throw err;
}

const ANN_CATS = ["announcement", "patch", "event", "maintenance"];
const ANN_CTAS = ["", "shop", "tavern", "alli", "orders", "patch"];

function parseOptTime(v) {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Date.parse(String(v));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

async function listAnnouncements(db) {
  const snap = await db.collection("announcements").orderBy("createdAt", "desc").limit(60).get();
  return {
    announcements: snap.docs.map(d => {
      const a = d.data() || {};
      const status = a.status || (a.active ? "published" : "draft");
      return {
        id: d.id,
        title: a.title || "",
        sub: a.sub || "",
        body: a.body || "",
        image: a.image || "",
        category: ANN_CATS.includes(a.category) ? a.category : "announcement",
        status,
        active: !!a.active,
        showPopup: a.showPopup !== false,
        inPatchNotes: a.inPatchNotes !== false,
        pinned: !!a.pinned,
        ctaLabel: a.ctaLabel || "",
        ctaTarget: ANN_CTAS.includes(a.ctaTarget) ? a.ctaTarget : "",
        publishAt: msOf(a.publishAt),
        expiresAt: msOf(a.expiresAt),
        pendingPush: !!a.pendingPush,
        pushBody: a.pushBody || "",
        rev: a.rev || 1,
        createdAt: msOf(a.createdAt),
        updatedAt: msOf(a.updatedAt),
        createdBy: a.createdBy || "",
        pushSentAt: msOf(a.pushSentAt),
        pushSentCount: a.pushSentCount || 0,
      };
    }),
  };
}

async function saveAnnouncement(db, send, auth, payload) {
  const idRaw = String((payload && payload.id) || "").trim();
  const title = String((payload && payload.title) || "").trim().slice(0, 120);
  const sub = String((payload && payload.sub) || "").trim().slice(0, 160);
  const body = String((payload && payload.body) || "").trim().slice(0, 4000);
  const image = cleanImage(payload && payload.image);
  const category = ANN_CATS.includes(payload && payload.category) ? payload.category : "announcement";
  const showPopup = !payload || payload.showPopup !== false;
  const inPatchNotes = !payload || payload.inPatchNotes !== false;
  const pinned = !!(payload && payload.pinned);
  const ctaTarget = ANN_CTAS.includes(payload && payload.ctaTarget) ? payload.ctaTarget : "";
  const ctaLabel = ctaTarget ? String((payload && payload.ctaLabel) || "").trim().slice(0, 40) : "";
  const publishAt = parseOptTime(payload && payload.publishAt);
  const expiresAt = parseOptTime(payload && payload.expiresAt);
  const sendPush = !!(payload && payload.sendPush);
  const pushBodyRaw = String((payload && payload.pushBody) || "").trim().slice(0, 300);
  const mode = String((payload && payload.mode) || "").trim(); // "draft" | "schedule" | "publish" | "hide"
  const reannounce = !!(payload && payload.reannounce);

  if (!title || !body) {
    const err = new Error("Title and message are required.");
    err.plain = true;
    throw err;
  }
  const now = Date.now();
  let status = "published";
  if (mode === "draft") status = "draft";
  else if (mode === "hide") status = "archived";
  else if (mode === "schedule" || (publishAt && publishAt > now + 30000 && mode !== "publish")) {
    if (!publishAt || publishAt <= now) {
      const err = new Error("Pick a future date and time to schedule this announcement.");
      err.plain = true;
      throw err;
    }
    status = "scheduled";
  } else if (payload && payload.active === false && !mode) {
    status = "archived";
  }

  const col = db.collection("announcements");
  let ref, isNew, prevRev = 1;
  if (idRaw && /^[A-Za-z0-9_-]{4,64}$/.test(idRaw)) {
    ref = col.doc(idRaw);
    const ex = await ref.get();
    isNew = !ex.exists;
    if (ex.exists) prevRev = Number(ex.get("rev")) || 1;
  } else {
    ref = col.doc();
    isNew = true;
  }

  const active = status === "published";
  const doc = {
    title,
    sub,
    body,
    image,
    category,
    status,
    active,
    showPopup,
    inPatchNotes,
    pinned,
    ctaLabel,
    ctaTarget,
    publishAt: status === "scheduled" ? publishAt : null,
    expiresAt: expiresAt || null,
    pendingPush: status === "scheduled" && sendPush,
    pushBody: pushBodyRaw,
    rev: reannounce ? prevRev + 1 : prevRev,
    updatedAt: now,
    ...(isNew ? { createdAt: now, createdBy: String((auth && auth.token && auth.token.email) || "") } : {}),
  };

  let pushResult = null;
  if (active && sendPush) {
    const pTitle = String((payload && payload.pushTitle) || "").trim().slice(0, 120) || title;
    const flatBody = body.replace(/^[\s\-•*]+/gm, "").replace(/\s+/g, " ").trim();
    const pBody = pushBodyRaw || flatBody.slice(0, 220);
    pushResult = await broadcastPush(db, send, { title: pTitle, body: pBody, tag: "ann-" + ref.id, link: "/" });
    doc.pushSentAt = now;
    doc.pushSentCount = pushResult.sent || 0;
    doc.pendingPush = false;
  }
  await ref.set(doc, { merge: true });
  return { id: ref.id, status, push: pushResult };
}

async function publishDueAnnouncements(db, send) {
  const now = Date.now();
  const snap = await db.collection("announcements").where("status", "==", "scheduled").get();
  const published = [];
  for (const d of snap.docs) {
    const a = d.data() || {};
    const pubAt = msOf(a.publishAt);
    if (!pubAt || pubAt > now) continue;
    const patch = { status: "published", active: true, updatedAt: now, pendingPush: false };
    if (a.pendingPush && send) {
      const flatBody = String(a.body || "").replace(/^[\s\-•*]+/gm, "").replace(/\s+/g, " ").trim();
      const pBody = String(a.pushBody || "").trim().slice(0, 300) || flatBody.slice(0, 220);
      const res = await broadcastPush(db, send, { title: a.title || "Daily Siege", body: pBody, tag: "ann-" + d.id, link: "/" });
      patch.pushSentAt = now;
      patch.pushSentCount = res.sent || 0;
    }
    await d.ref.update(patch);
    published.push(d.id);
  }
  return published;
}

async function deleteAnnouncement(db, id) {
  const clean = String(id || "").trim();
  if (!/^[A-Za-z0-9_-]{4,64}$/.test(clean)) {
    const err = new Error("Invalid announcement ID.");
    err.plain = true;
    throw err;
  }
  await db.collection("announcements").doc(clean).delete();
  return { deleted: clean };
}

async function sendAnnouncementPush(db, send, id, custom) {
  const clean = String(id || "").trim();
  if (!/^[A-Za-z0-9_-]{4,64}$/.test(clean)) {
    const err = new Error("Invalid announcement ID.");
    err.plain = true;
    throw err;
  }
  const ref = db.collection("announcements").doc(clean);
  const snap = await ref.get();
  if (!snap.exists) {
    const err = new Error("Announcement not found.");
    err.plain = true;
    throw err;
  }
  const a = snap.data() || {};
  const pTitle = String((custom && custom.pushTitle) || "").trim().slice(0, 120) || a.title || "Daily Siege";
  const flatBody = String(a.body || "").replace(/^[\s\-•*]+/gm, "").replace(/\s+/g, " ").trim();
  const pBody = String((custom && custom.pushBody) || "").trim().slice(0, 300) || flatBody.slice(0, 220);
  const res = await broadcastPush(db, send, { title: pTitle, body: pBody, tag: "ann-" + clean, link: "/" });
  await ref.update({ pushSentAt: Date.now(), pushSentCount: res.sent || 0 });
  return res;
}

module.exports = { ADMIN_EMAILS, isAdminAuth, listAllWars, getWarDetail, broadcastPush, listAnnouncements, saveAnnouncement, deleteAnnouncement, sendAnnouncementPush, publishDueAnnouncements };

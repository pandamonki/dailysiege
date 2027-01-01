// Admin Portal server helpers: list all wars, inspect a war with player names, emails & stats.
// Only called by admin-gated Cloud Functions in functions/index.js.

const ADMIN_EMAILS = ["pandamonkidluffy@gmail.com", "joshuadeacon1993@gmail.com", "zmcolbert@protonmail.com"];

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
  if (g.clockWar && g.clockWar !== (g.war || 1)) return { status: "Registration open", day: 0 };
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

const fail = message => Object.assign(new Error(message), { plain: true });

// Global search and sorting need only a small projection of group metadata.
// Read seat flags for the requested page only. Battle history and account
// contacts are deliberately absent, even when a group has years of results.
async function listAllWars(db, options = {}) {
  const needle = String(options.query || "").trim().toLowerCase().slice(0, 80);
  const code = needle.replace(/[-\s]/g, "");
  const games = await db.collection("games").select("host", "war", "clockWar", "startDate", "planDay", "lobby", "inviteCode", "createdAt", "resolvedAt").get();
  let rows = games.docs.map(doc => {
    const g = doc.data(), { status, day } = warStatus(g);
    return { id: doc.id, host: g.host, war: g.war || 1, status, day, code: g.inviteCode || "",
      createdAt: msOf(g.createdAt), resolvedAt: msOf(g.resolvedAt), ref: doc.ref };
  }).filter(r => options.stage === "live" ? r.day : options.stage === "lobby" ? !r.day : true);
  if (needle) {
    // Only an explicit host search needs names outside the page.
    const hosts = rows.filter(r => r.host);
    for (let i = 0; i < hosts.length; i += 100) {
      const batch = hosts.slice(i, i + 100);
      const names = await db.getAll(...batch.map(r => r.ref.collection("players").doc(r.host)), { fieldMask: ["nick", "real"] });
      names.forEach((d, j) => { batch[j].name = labelOf(d.data()); });
    }
    rows = rows.filter(r => (r.name || "").toLowerCase().includes(needle) || (code && r.code.toLowerCase().includes(code)) || r.id.toLowerCase().includes(needle));
  }
  const activity = r => Math.max(r.resolvedAt || 0, r.createdAt || 0);
  rows.sort((a, b) => (options.sort === "oldest" ? 1 : -1) * (activity(a) - activity(b)) || (a.id < b.id ? -1 : 1));
  const size = 10, page = Math.max(0, Math.min(Math.ceil(rows.length / size) - 1, Math.floor(Number(options.page) || 0)));
  const wars = await Promise.all(rows.slice(page * size, (page + 1) * size).map(async row => {
    const { ref, host, name, ...summary } = row;
    delete summary.code;
    const seats = await ref.collection("players").select("bot", "left", "pending", "nick", "real").get();
    const active = seats.docs.filter(p => !p.get("left"));
    const bots = active.filter(p => p.get("bot")).length;
    const pending = active.filter(p => !p.get("bot") && p.get("pending")).length;
    return { ...summary, hostName: name || labelOf(seats.docs.find(p => p.id === host)?.data()), humans: active.length - bots - pending, bots, pending };
  }));
  return { wars, page, pages: Math.ceil(rows.length / size), total: rows.length, fetchedAt: Date.now() };
}

// The confirmation is valid only for the exact state the admin reviewed.
async function checkWarAction(db, data, action) {
  const { gameId, hostUid, war, planDay, confirm } = data;
  if (confirm !== action || !hostUid || !war || !/^[A-Za-z0-9_-]{6,64}$/.test(gameId || "")) throw fail("Review the group again.");
  const snap = await db.collection("games").doc(gameId).get();
  const g = snap.data();
  if (!snap.exists || g.host !== hostUid || (g.war || 1) !== war || (g.planDay || null) !== planDay || (action === "END" && !warStatus(g).day)) {
    throw fail("This group has changed. Refresh and review it again.");
  }
  return gameId;
}

async function getWarDetail(db, auth, gameId, contacts = false) {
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
    contacts ? ref.collection("members").select("seat").get() : { docs: [] },
    ref.collection("battles").select("day", "war", "week", "results").get(),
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
  const authMap = contacts ? await fetchAuthUsers(auth, allAuthUids) : {};

  // Match the official Hall of Fame scope, including consecutive wars with identical dates.
  const stats = {};
  const ensureStat = pid => (stats[pid] || (stats[pid] = { points: 0, kills: 0, deaths: 0, assists: 0, ukills: 0, castles: 0, wins: 0 }));
  const battles = [];
  for (const bd of battlesSnap.docs) {
    const b = bd.data() || {};
    const inCur = (b.war || 1) === (g.war || 1);
    const results = Array.isArray(b.results) ? b.results : [];
    const winner = results.find(r => r.place === 1);
    battles.push({
      key: bd.id,
      war: b.war || 1,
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
  battles.sort((a, b) => b.war - a.war || b.day - a.day);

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

  players.sort((a, b) => b.points - a.points || b.wins - a.wins || (a.uid < b.uid ? -1 : 1));
  let rank = 1;
  players.forEach(p => { p.rank = stats[p.uid] ? rank++ : null; });

  const hostPlayer = players.find(p => p.isHost);
  const hAuth = (g.host && authMap[g.host]) || {};
  const { status, day } = warStatus(g);

  return {
    war: {
      id: gameId,
      war: g.war || 1,
      hostUid: g.host || "",
      hostName: hostPlayer ? hostPlayer.name : "Unnamed",
      hostEmail: (hostPlayer && hostPlayer.email) || hAuth.email || "",
      status,
      day,
      planDay: g.planDay || null,
      startDate: g.startDate || null,
      lockHour: g.lockHour ?? null,
      tz: g.tz || "UTC",
      inviteCode: g.inviteCode || "",
      maxPlayers: g.maxPlayers || 8,
      humans: players.filter(p => !p.bot && !p.left && !p.pending).length,
      pending: players.filter(p => !p.bot && !p.left && p.pending).length,
      bots: players.filter(p => p.bot && !p.left).length,
      battlesCount: battles.filter(b => b.inCurrentWar).length,
      createdAt: msOf(g.createdAt),
      resolvedAt: msOf(g.resolvedAt),
    },
    players, contacts, fetchedAt: Date.now(),
    battles: battles.map(b => {
      const wp = players.find(p => p.uid === b.winnerPid);
      return { key: b.key, war: b.war, day: b.day, week: b.week, playersCount: b.playersCount, winnerName: wp ? wp.name : "", inCurrentWar: b.inCurrentWar };
    }),
  };
}

async function broadcastPush(db, send, { title, body, tag = "announcement", link = "/" }) {
  const { wantsNotification } = require("./notify");
  const snap = await db.collection("users").select("fcmTokens", "notifyPrefs").get();
  const seen = new Set();
  const targets = [];
  for (const doc of snap.docs) {
    if (!wantsNotification(doc.get("notifyPrefs"), null, "announcement")) continue;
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
      if (/registration-token-not-registered|invalid-registration-token/.test(code)) {
        const { FieldValue } = require("firebase-admin/firestore");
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
function cleanCtaTarget(raw) {
  const s = String(raw || "").trim();
  if (ANN_CTAS.includes(s)) return s;
  if (/^patch:v\d+(?:\.\d+){1,3}$/.test(s)) return s;
  return "";
}

function optTime(value) {
  if (value == null) return null;
  if (!Number.isSafeInteger(value) || value <= 0 || value > 8640000000000000) throw fail("Choose a valid date and time.");
  return value;
}

async function listAnnouncements(db, options = {}) {
  const col = db.collection("announcements");
  const snap = await col.select("status", "updatedAt", "publishAt").get();
  const counts = { draft: 0, scheduled: 0, published: 0, archived: 0 };
  for (const d of snap.docs) if (Object.hasOwn(counts, d.get("status"))) counts[d.get("status")]++;
  const filter = Object.hasOwn(counts, options.filter) ? options.filter : Object.keys(counts).find(k => counts[k]) || "draft";
  const docs = snap.docs.filter(d => d.get("status") === filter);
  docs.sort((a, b) => filter === "scheduled" ? a.get("publishAt") - b.get("publishAt") : b.get("updatedAt") - a.get("updatedAt"));
  const size = 8, pages = Math.ceil(docs.length / size), page = Math.max(0, Math.min(pages - 1, Math.floor(Number(options.page) || 0)));
  const refs = docs.slice(page * size, (page + 1) * size).map(d => d.ref);
  const rows = refs.length ? await db.getAll(...refs) : [];
  const announcements = rows.filter(d => d.exists && d.get("status") === filter).map(d => ({ ...d.data(), id: d.id }));
  return { announcements, counts, page, pages, filter, fetchedAt: Date.now() };
}

function announcementRef(db, id) {
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]{4,64}$/.test(id)) throw fail("Invalid announcement ID.");
  return db.collection("announcements").doc(id);
}
function checkVersion(current, payload) {
  if (payload.version !== (current.version || 0)) throw fail("This notice changed. Refresh the queue and review it again.");
  if (current.delivery?.status === "sending") throw fail("A push is already in progress.");
}

// Reserve a single delivery atomically with publication. Concurrent calls and retries
// must see the reservation before any external delivery can begin.
function reservePush(current, now) {
  if (current.delivery || current.pushSentAt) throw fail("A push was already requested for this notice.");
  return { status: "sending", startedAt: now };
}

async function deliverPush(db, send, ref, notice) {
  const body = notice.pushBody || notice.body.replace(/^[\s\-•*]+/gm, "").replace(/\s+/g, " ").trim().slice(0, 220);
  let result;
  try {
    const counts = await broadcastPush(db, send, { title: notice.title, body, tag: "ann-" + ref.id, link: "/" });
    const status = !counts.total ? "empty" : !counts.failed ? "sent" : counts.sent ? "partial" : "failed";
    result = { ...notice.delivery, ...counts, status };
  } catch {
    result = { ...notice.delivery, status: "failed" };
  }
  result.finishedAt = Date.now();
  await ref.update({ delivery: result });
  return result;
}

async function saveAnnouncement(db, send, payload) {
  const ref = announcementRef(db, payload.id);
  const saved = await db.runTransaction(async tx => {
    const snap = await tx.get(ref), current = snap.data() || {};
    checkVersion(current, payload);
    const mode = payload.mode, now = Date.now();
    const common = { updatedAt: now, version: payload.version + 1 };
    const transitions = { hide: "published", restore: "archived", cancel: "scheduled" };
    if (Object.hasOwn(transitions, mode)) {
      if (!snap.exists || current.status !== transitions[mode]) throw fail("That action is no longer available.");
      const patch = { ...common, status: mode === "hide" ? "archived" : "draft", active: false,
        publishAt: null, pendingPush: false, timing: "now", wantPush: false };
      tx.update(ref, patch);
      return patch;
    }
    const isLiveEdit = snap.exists && current.status === "published";
    if (!["draft", "schedule", "publish"].includes(mode) || (snap.exists && !["draft", "scheduled", "published"].includes(current.status))) {
      throw fail("Only a draft, scheduled, or live notice can be edited.");
    }
    if (isLiveEdit && mode !== "publish") {
      throw fail("Live notices stay live when edited. Hide the notice first to unpublish it.");
    }
    const title = String(payload.title || "").trim().slice(0, 120), body = String(payload.body || "").trim().slice(0, 4000);
    const publishAt = optTime(payload.publishAt), expiresAt = optTime(payload.expiresAt);
    const timing = payload.timing, schedule = timing === "schedule", draft = mode === "draft";
    if (!title || (!draft && !body)) throw fail("Enter a title and message.");
    if (!["now", "schedule"].includes(timing) || (!schedule && publishAt) || (!draft && schedule !== (mode === "schedule"))) {
      throw fail("Choose either Now or Schedule and review the time.");
    }
    if (!draft && schedule && (!publishAt || publishAt <= now)) throw fail("Choose a future time.");
    if (!draft && expiresAt) {
      if (isLiveEdit) {
        if (expiresAt !== (current.expiresAt ?? null) && expiresAt <= now) throw fail("Expiry must be in the future.");
      } else if (expiresAt <= (publishAt || now)) {
        throw fail("Expiry must be after publication.");
      }
    }
    const wantPush = payload.sendPush === true, showPopup = !!payload.showPopup, inPatchNotes = !!payload.inPatchNotes;
    const alreadyPushed = !!(current.delivery || current.pushSentAt);
    if (!draft && !showPopup && !inPatchNotes && !wantPush) throw fail("Choose at least one delivery channel.");
    if (wantPush && alreadyPushed) throw fail("A push was already requested for this notice.");
    if (isLiveEdit && wantPush && expiresAt && expiresAt <= now) throw fail("Clear or extend expiry before sending a push.");
    const active = mode === "publish";
    const data = {
      ...common, title, body, sub: String(payload.sub || "").trim().slice(0, 160), image: cleanImage(payload.image),
      category: ANN_CATS.includes(payload.category) ? payload.category : "announcement",
      showPopup, inPatchNotes, pinned: inPatchNotes && !!payload.pinned,
      ctaLabel: String(payload.ctaLabel || "").trim().slice(0, 40),
      ctaTarget: cleanCtaTarget(payload.ctaTarget),
      status: draft ? "draft" : schedule ? "scheduled" : "published", active,
      publishedAt: isLiveEdit ? (current.publishedAt || current.createdAt || now) : (active ? now : null),
      timing, publishAt, expiresAt,
      wantPush: isLiveEdit && alreadyPushed ? !!current.wantPush : wantPush,
      pendingPush: schedule && !draft && wantPush,
      pushBody: String(payload.pushBody || "").trim().slice(0, 240),
      rev: (current.rev || 1) + (payload.reannounce && !draft ? 1 : 0),
      createdAt: current.createdAt || now,
      ...(active && wantPush ? { delivery: reservePush(current, now) } : {}),
    };
    tx.set(ref, data, { merge: true });
    return data;
  });
  const push = saved.delivery ? await deliverPush(db, send, ref, saved) : null;
  return { id: ref.id, status: saved.status, push };
}

async function publishDueAnnouncements(db, send) {
  const snap = await db.collection("announcements").where("status", "==", "scheduled").get();
  const published = [];
  for (const d of snap.docs) {
    if (!d.get("publishAt") || d.get("publishAt") > Date.now()) continue;
    const notice = await db.runTransaction(async tx => {
      const now = Date.now(), row = await tx.get(d.ref), a = row.data();
      if (!a || a.status !== "scheduled" || !a.publishAt || a.publishAt > now) return null;
      const expired = a.expiresAt && a.expiresAt <= now;
      const patch = { status: expired ? "archived" : "published", active: !expired, updatedAt: now, version: (a.version || 0) + 1,
        publishedAt: expired ? null : now, pendingPush: false };
      if (!expired && a.pendingPush) patch.delivery = reservePush(a, now);
      tx.update(d.ref, patch);
      return expired ? null : { ...a, ...patch };
    });
    if (!notice) continue;
    if (notice.delivery?.status === "sending") await deliverPush(db, send, d.ref, notice);
    published.push(d.id);
  }
  return published;
}

async function deleteAnnouncement(db, payload) {
  const ref = announcementRef(db, payload.id);
  return db.runTransaction(async tx => {
    const current = (await tx.get(ref)).data();
    if (!current) throw fail("Announcement not found.");
    checkVersion(current, payload);
    tx.delete(ref);
    return { deleted: ref.id };
  });
}

async function sendAnnouncementPush(db, send, payload) {
  const ref = announcementRef(db, payload.id);
  const notice = await db.runTransaction(async tx => {
    const current = (await tx.get(ref)).data(), now = Date.now();
    if (!current || current.status !== "published" || !current.active || current.pendingPush ||
      (current.expiresAt && current.expiresAt <= now)) throw fail("Only a live, unexpired notice can send a push.");
    checkVersion(current, payload);
    const patch = { delivery: reservePush(current, now), updatedAt: now, version: (current.version || 0) + 1 };
    tx.update(ref, patch);
    return { ...current, ...patch };
  });
  return deliverPush(db, send, ref, notice);
}

const { loadGame, SIM_FILES } = require("./game");
let balanceVm;
const balVm = () => balanceVm || (balanceVm = loadGame(SIM_FILES));

async function getBalanceConfig(db) {
  const snap = await db.collection("config").doc("balance").get();
  const d = snap.exists ? snap.data() : {};
  return {
    overrides: (d && typeof d.overrides === "object" && !Array.isArray(d.overrides)) ? d.overrides : {},
    version: (d && d.version) || 0,
    updatedAt: msOf(d && d.updatedAt),
    updatedBy: (d && d.updatedBy) || "",
  };
}

async function saveBalanceConfig(db, payload, actor) {
  const raw = (payload && payload.overrides && typeof payload.overrides === "object" && !Array.isArray(payload.overrides)) ? payload.overrides : {};
  const { clean, errors } = balVm().get("validateBalanceOverrides")(raw);
  if (errors.length) throw fail(errors.slice(0, 3).join("; "));
  const ref = db.collection("config").doc("balance");
  return db.runTransaction(async tx => {
    const snap = await tx.get(ref), current = snap.exists ? snap.data() : { version: 0 };
    if (payload && payload.version != null && Number(payload.version) !== (current.version || 0)) {
      throw fail("Someone else updated the balance settings. Refresh and try again.");
    }
    const now = Date.now(), version = (current.version || 0) + 1;
    const doc = { overrides: clean, version, updatedAt: now, updatedBy: String(actor || "") };
    tx.set(ref, doc);
    return doc;
  });
}

async function getEventsConfig(db) {
  const snap = await db.collection("config").doc("events").get();
  const d = snap.exists ? snap.data() : {};
  const raw = (d && typeof d.events === "object" && !Array.isArray(d.events)) ? d.events : null;
  const events = balVm().get("normalizeEventConfig")(raw);
  return {
    events,
    version: (d && d.version) || 0,
    updatedAt: msOf(d && d.updatedAt),
    updatedBy: (d && d.updatedBy) || "",
  };
}

async function saveEventsConfig(db, payload, actor) {
  const raw = (payload && payload.events && typeof payload.events === "object" && !Array.isArray(payload.events)) ? payload.events : {};
  const { clean, errors } = balVm().get("validateEventConfig")(raw);
  if (errors.length) throw fail(errors.slice(0, 3).join("; "));
  const ref = db.collection("config").doc("events");
  return db.runTransaction(async tx => {
    const snap = await tx.get(ref), current = snap.exists ? snap.data() : { version: 0 };
    if (payload && payload.version != null && Number(payload.version) !== (current.version || 0)) {
      throw fail("Someone else updated special events. Refresh and try again.");
    }
    const now = Date.now(), version = (current.version || 0) + 1;
    const doc = { events: clean, version, updatedAt: now, updatedBy: String(actor || "") };
    tx.set(ref, doc);
    return doc;
  });
}

module.exports = { isAdminAuth, listAllWars, getWarDetail, checkWarAction, broadcastPush, listAnnouncements, saveAnnouncement, deleteAnnouncement, sendAnnouncementPush, publishDueAnnouncements, getBalanceConfig, saveBalanceConfig, getEventsConfig, saveEventsConfig };

// The Firebase backend: sign-in, the shared game in Firestore, invites and host tools.
//
// The game was written against a small API, window.claude.use("db" | "user" | "downloads"), that
// stores one game as game/config, players/{uid} and battles/{day}. This file provides the same API
// on top of Firebase so the rest of the game barely changes, while storing the data split up so
// that orders stay secret:
//
//   games/{g}                               settings (the game's "game/config")
//   games/{g}/players/{uid}                 public profile: names, banner, sealed-or-not
//   games/{g}/players/{uid}/private/state   gold, army, items...   only its owner can read it
//   games/{g}/players/{uid}/orders/{day}    that day's orders      only its owner can read them
//   games/{g}/battles/{day}                 results, written by the server
//
// What the game sees as "players/{uid}" is rebuilt here: your own entry holds your real state and
// orders; a rival's entry holds only what is public plus the orders they have already FOUGHT
// (taken from finished battles). Their orders for today never reach this device.
//
// It installs itself only when the page is not running inside Claude, so the same code still runs there.

(function () {
  if (window.claude && typeof window.claude.use === "function") return; // inside Claude: use its own storage

  const LS = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} } };
  const SDK = ["app", "auth", "firestore"].map(n => `js/vendor/firebase/firebase-${n}-compat.js`);
  const FUNCTIONS_REGION = "australia-southeast1"; // must match REGION in functions/region.js
  const DEMO = { apiKey: "demo-key", authDomain: "demo-dailysiege.firebaseapp.com", projectId: "demo-dailysiege", appId: "demo" };
  const SERVER_KEYS = ["planDay", "nextPlanDay", "nextLockAt", "lockAfter", "clockWar", "startDate", "resolvedAt", "remindedFor", "lobbyRemindedAt", "testSkew", "hall", "roster", "skipDays", "battleStream"]; // only the server writes these
  const HIDDEN_KEYS = ["nextLockAt", "lockAfter", "resolvedAt", "remindedFor"];                                       // timestamps the game has no use for
  const CONFIG_KEYS = ["tz", "lockHour", "lobby", "lobbyEnds", "createdAt", "maxPlayers", "capFrom", "capPrev", "nextClose", "publicAlliances", "autoStart", "autoStartGap", "modeId", "mapId", "name"]; // what the host's settings screen may change
  const copy = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  // Firestore returns map keys sorted alphabetically; canonicalize keys before comparing so unchanged docs aren't rewritten as no-ops.
  const canon = v => (v && typeof v === "object" ? (typeof v.toJSON === "function" ? v.toJSON() : Array.isArray(v) ? v.map(x => (x === undefined ? null : canon(x))) : Object.fromEntries(Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => [k, canon(v[k])]))) : v);
  const same = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
  const randomId = n => { const abc = "abcdefghjkmnpqrstuvwxyz23456789", a = new Uint32Array(n); crypto.getRandomValues(a); return Array.from(a, x => abc[x % abc.length]).join(""); };
  const randomCode = (n = 8) => { const abc = "abcdefghjkmnpqrstuvwxyz", a = new Uint32Array(n); crypto.getRandomValues(a); return Array.from(a, x => abc[x % abc.length]).join(""); };
  // the game's code expects error codes spelt with underscores
  const legacyErr = e => { const code = e && e.code ? String(e.code).replace(/^.*\//, "").replace(/-/g, "_") : null; return Object.assign(new Error((e && e.message) || "error"), { code, cause: e }); };
  const redraw = () => { try { if (typeof render === "function") render(); } catch (e) {} };
  const say = m => { try { toast(m, 7000); } catch (e) {} };

  let fb = null, auth = null, fs = null, initP = null, epoch = 0;
  const DS = window.DS = { kind: "firebase", available: null, user: null, emulator: false, busy: null, note: null, error: null };

  // ---------- start-up ----------
  const loadScript = src => new Promise((ok, fail) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => fail(new Error("could not load " + src)); document.head.appendChild(s); });
  async function findConfig() {
    const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    if (local && /[?&]emulator=1/.test(location.search)) LS.set("ds.emulator", "1");
    if (local && /[?&]emulator=0/.test(location.search)) LS.set("ds.emulator", null);
    if (local && LS.get("ds.emulator") === "1") { DS.emulator = true; return DEMO; } // local testing against the Firebase emulators
    // A preview copy (a temporary address made for a pull request) is for looking and practising only:
    // it must never reach the real game's data.
    if (/--[a-z0-9-]+\.web\.app$/.test(location.hostname)) { DS.error = "This is a preview copy of the game. The friends game is switched off here; play against bots to try things out."; return null; }
    if (window.DS_FIREBASE_CONFIG) return window.DS_FIREBASE_CONFIG;
    try { const r = await fetch("/__/firebase/init.json", { cache: "no-store" }); if (r.ok) { const c = await r.json(); if (c && c.projectId && c.apiKey) return c; } } catch (e) {} // provided by Firebase Hosting
    return null;
  }
  function rememberWar() { // /?war=<game id>, from a battle alert: open that war (if this account is in it)
    const m = location.search.match(/[?&]war=([A-Za-z0-9_-]{6,64})/); if (!m) return;
    LS.set("ds.war", m[1]); try { history.replaceState(null, "", location.pathname + (DS.emulator ? "?emulator=1" : "")); } catch (e) {}
  }
  try { navigator.serviceWorker && navigator.serviceWorker.addEventListener("message", e => { const d = e.data || {}, m = d.type === "open-link" && String(d.link || "").match(/[?&]war=([A-Za-z0-9_-]{6,64})/); if (m && DS.user && m[1] !== DS.gameId) DS.switchWar(m[1]); }); } catch (e) {}
  function rememberInvite() { // /join/<code> (or ?join=<code>): keep the code through sign-in, and tidy the address bar
    const m = location.pathname.match(/\/join\/([A-Za-z0-9_-]{8,64})\/?$/) || location.search.match(/[?&]join=([A-Za-z0-9_-]{8,64})/);
    if (!m) return;
    LS.set("ds.invite", m[1]);
    try { history.replaceState(null, "", location.pathname.replace(/\/join\/.*$/, "/") + (DS.emulator ? "?emulator=1" : "")); } catch (e) {}
  }
  function init() {
    return initP || (initP = (async () => {
      const cfg = await findConfig();
      if (!cfg) { DS.available = false; return false; }
      try {
        // Sign-in works best when the page and the sign-in helper share one address, so send the
        // project's .web.app address to its twin .firebaseapp.com address (same site, same files).
        if (cfg.authDomain && location.hostname === cfg.projectId + ".web.app" && cfg.authDomain === cfg.projectId + ".firebaseapp.com") { location.replace("https://" + cfg.authDomain + location.pathname + location.search + location.hash); return false; }
        rememberInvite(); rememberWar();
        for (const s of SDK) await loadScript(s);
        fb = window.firebase; fb.initializeApp(cfg); auth = fb.auth(); fs = fb.firestore();
        if (DS.emulator) { auth.useEmulator("http://" + location.hostname + ":9099", { disableWarnings: true }); fs.useEmulator(location.hostname, 8080); }
        await finishEmailLink();
        try { await auth.getRedirectResult(); } catch (e) { DS.error = signInError(e); }
        await new Promise(ok => { let first = true; auth.onAuthStateChanged(u => { DS.user = u; if (u) DS.passDraft = ""; if (first) { first = false; ok(); } else onAuthChange(); }); });
        // back from Google's sign-in page: carry on to the friends game (or a shared board), or show what went wrong
        if (LS.get("ds.redirect")) {
          LS.set("ds.redirect", null);
          if (!DS.user && !DS.error) { DS.redirectFailed = true; DS.error = "Google sign-in didn't finish — Firefox and some private browsers block the redirect. Tap Continue with Google again to try a pop-up, or sign in with email and password below."; }
          const retBoard = LS.get("ds.board");
          if (DS.user && retBoard) LS.set("ds.board", null);
          setTimeout(() => { try { if (DS.user) { if (retBoard) open("feedback", retBoard); else A.playgo(); } else open("game"); render(); } catch (e) {} }, 50);
        }
        DS.available = true;
        if (DS.watchBalance) DS.watchBalance();
        return true;
      } catch (e) { console.warn("Daily Siege: Firebase did not start", e); DS.available = false; DS.error = "The friends game could not be reached. Check your connection and reload."; return false; }
    })());
  }
  function onAuthChange() { // signed in or out after start-up: reconnect the game to the new account
    clearBattleStream();
    stopGame();
    if (typeof finishLobbyEdit === "function") { finishLobbyEdit(false); LIVE.registering = false; LIVE.joining = false; }
    if (typeof sheet !== "undefined") sheet = DS.user ? { type: "game" } : { type: "title", tab: "menu" };
    if (typeof FB_DRAFT !== "undefined") Object.assign(FB_DRAFT, { title: "", body: "", noteId: null, noteText: "" });
    if (DS.stopFeedback) DS.stopFeedback();
    if (DS.stopAnnouncements) DS.stopAnnouncements();
    if (DS.feedback) { DS.feedback.items = []; DS.feedback.loaded = false; DS.feedback.loading = false; DS.feedback.error = null; }
    DS.announcements = [];
    try {
      clearTimeout(saveTimer); saveTimer = null; // drop any autosave still waiting from the game we are leaving
      LIVE.uid = null; LIVE.config = null; LIVE.configLoaded = false; LIVE.players = {}; LIVE.playersLoaded = false; LIVE.battles = {}; LIVE.names = {}; LIVE.stateLoaded = false; LIVE.isOwner = false; LIVE_S = null;
      if (gameMode === "friends") { gameMode = "practice"; enterPractice(); } PRACTICE_PICKED = false; // reconnecting: no war on screen until one loads
      const lob = document.getElementById("lobby"); if (lob) lob.remove();
      const retBoard = DS.user && LS.get("ds.board");
      if (retBoard) { LS.set("ds.board", null); try { open("feedback", retBoard); } catch (e) {} }
      connectLive().then(redraw);
    } catch (e) { console.warn(e); }
    redraw();
  }

  // ---------- signing in ----------
  const signInError = e => {
    const c = (e && e.code) || "";
    return /popup-closed|cancelled-popup|user-cancelled/.test(c) ? null
      : /network/.test(c) ? "No connection. Try again."
      : /invalid-email/.test(c) ? "That email address doesn't look right."
      : /weak-password/.test(c) ? "Choose a password of at least 6 characters."
      : /wrong-password|invalid-credential/.test(c) ? "Wrong email or password."
      : /email-already-in-use/.test(c) ? "That email already has an account. Check your password, tap Reset password, or use Continue with Google."
      : /too-many-requests/.test(c) ? "Too many attempts. Wait a minute and try again."
      : /operation-not-allowed/.test(c) ? "This sign-in method isn't switched on yet. Tell the host."
      : /unauthorized-domain/.test(c) ? "This web address isn't approved for sign-in yet. Tell the host."
      : /expired|invalid-action-code/.test(c) ? "That sign-in link has expired or was already used. Ask for a new one."
      : "Couldn't sign in (" + (c || (e && e.message) || "error") + ").";
  };
  async function finishEmailLink() {
    if (!auth.isSignInWithEmailLink(location.href)) return;
    let email = LS.get("ds.email");
    if (!email) email = window.prompt("To finish signing in, confirm the email address you asked the link for:");
    try { if (email) { await auth.signInWithEmailLink(email.trim(), location.href); LS.set("ds.email", null); } }
    catch (e) { DS.error = signInError(e); }
    try { history.replaceState(null, "", location.pathname + (DS.emulator ? "?emulator=1" : "")); } catch (e) {}
  }
  // If the user hits Back from Google's page and the browser restores this page from cache, unstick the button.
  try { window.addEventListener("pageshow", () => { if (DS.busy === "google") { DS.busy = null; redraw(); } }); } catch (e) {}
  // Some apps (Facebook, Instagram, Messenger, WhatsApp...) open links in their own cut-down browser, where Google refuses to sign anyone in.
  DS.inAppBrowser = () => /FBAN|FBAV|FB_IAB|Instagram|Line\/|MicroMessenger|WhatsApp|Snapchat|LinkedInApp|; wv\)/i.test(navigator.userAgent);
  const onPhone = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (typeof PWA !== "undefined" && (PWA.isIOS() || PWA.standalone()));
  const isFirefox = () => /Firefox|FxiOS/i.test(navigator.userAgent);
  DS.signInGoogle = async () => {
    DS.error = null; DS.note = null; DS.busy = "google"; redraw();
    const p = new fb.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: "select_account" });
    // Phones often block pop-up windows, so use a full-page redirect there — EXCEPT on Firefox (whose tracking
    // protection drops redirect sessions) or after a redirect already failed, where a pop-up works better.
    const away = async () => {
      LS.set("ds.redirect", "1");
      const stall = setTimeout(() => {
        if (DS.busy === "google") { LS.set("ds.redirect", null); DS.busy = null; DS.redirectFailed = true; DS.error = "Google sign-in didn't open in this browser. Tap Continue with Google again, or sign in with email and password below."; redraw(); }
      }, 15000);
      try { await auth.signInWithRedirect(p); } catch (e) { clearTimeout(stall); LS.set("ds.redirect", null); throw e; }
    };
    try {
      if (onPhone() && !isFirefox() && !DS.redirectFailed) { await away(); return; }
      const giveUp = setTimeout(() => { if (DS.busy === "google") { DS.busy = null; DS.error = "The Google window didn't open. Tap the button again, or sign in with email and password below."; redraw(); } }, 25000);
      try { await auth.signInWithPopup(p); } finally { clearTimeout(giveUp); }
    } catch (e) {
      if (!DS.redirectFailed && /popup-blocked|operation-not-supported|web-storage-unsupported/.test((e && e.code) || "")) {
        try { await away(); return; } catch (e2) { DS.error = signInError(e2); }
      } else DS.error = signInError(e);
    }
    DS.busy = null; redraw();
  };
  DS.signInPassword = async (email, pass) => {
    email = String(email || "").trim(); pass = String(pass || ""); DS.error = null; DS.note = null;
    if (!/^\S+@\S+\.\S+$/.test(email)) { DS.error = "Enter your email address first."; redraw(); return; }
    if (pass.length < 6) { DS.error = "Enter a password of at least 6 characters."; redraw(); return; }
    DS.busy = "pass"; redraw();
    try {
      await auth.signInWithEmailAndPassword(email, pass);
      DS.passDraft = "";
    } catch (e) {
      const c = (e && e.code) || "";
      if (/user-not-found|invalid-credential/.test(c)) {
        try { await auth.createUserWithEmailAndPassword(email, pass); DS.passDraft = ""; }
        catch (e2) {
          DS.error = /email-already-in-use/.test((e2 && e2.code) || "")
            ? "Wrong password for that email (or it uses Google sign-in). Try again, tap Reset password, or use Continue with Google."
            : signInError(e2);
        }
      } else DS.error = signInError(e);
    }
    DS.busy = null; redraw();
  };
  DS.resetPassword = async email => {
    email = String(email || "").trim(); DS.error = null; DS.note = null;
    if (!/^\S+@\S+\.\S+$/.test(email)) { DS.error = "Enter your email address first, then tap Reset password."; redraw(); return; }
    DS.busy = "reset"; redraw();
    try { await auth.sendPasswordResetEmail(email); DS.note = `Password reset sent to ${email}. Check your inbox and spam folder.`; }
    catch (e) { DS.error = signInError(e); }
    DS.busy = null; redraw();
  };
  DS.signInEmail = async email => {
    email = String(email || "").trim(); DS.error = null; DS.note = null;
    if (!/^\S+@\S+\.\S+$/.test(email)) { DS.error = "Enter your email address first."; redraw(); return; }
    DS.busy = "email"; redraw();
    try { await auth.sendSignInLinkToEmail(email, { url: location.origin + "/" + (DS.emulator ? "?emulator=1" : ""), handleCodeInApp: true }); LS.set("ds.email", email); DS.note = `Link sent to ${email}. Open it on this device to sign in. It can take a minute, and may land in spam.`; }
    catch (e) { DS.error = signInError(e); }
    DS.busy = null; redraw();
  };
  DS.signOut = async () => {
    if (DS.signingOut) return;
    const uid = DS.user?.uid;
    DS.signingOut = true; redraw();
    try {
      // An offline Firestore write can stay pending indefinitely. Allow the player
      // to stop here or leave with a warning while disconnection finishes.
      const disconnected = DS.emulator || await waitForPush(withPush(async () =>
        DS.user?.uid === uid && (!LS.get("ds.push") || await detachToken())));
      if (DS.user?.uid !== uid) return;
      if (!disconnected) {
        if (!window.confirm("Could not disconnect alerts. This phone may still receive messages. Sign out anyway?")) return;
      }
      await auth.signOut();
    } catch (e) { say("Could not sign out. Try again."); }
    finally { DS.signingOut = false; redraw(); }
  };
  DS.accountLabel = () => (DS.user ? DS.user.email || DS.user.displayName || "Signed in" : "");

  // ---------- the current game ----------
  // G holds what the listeners have delivered. Nothing is passed on to the game until every part has
  // arrived once: the game must never mistake "not loaded yet" for "this player has no saved state".
  let G = null;
  const newG = id => ({ id, seat: null, ready: null, game: undefined, pubs: null, state: undefined, orders: null, battles: null, unsub: [], cfgCbs: [], plCbs: [], btCbs: [], member: false, started: false });
  function stopGame() { epoch++; if (G) G.unsub.forEach(u => { try { u(); } catch (e) {} }); G = null; DS.gameId = null; DS.seat = null; }
  // Who I am in the game. Normally my account id; if the host moved my old castle to this new account, the old seat's id.
  const meId = () => (G && G.seat) || DS.user.uid;
  const gameRef = () => fs.collection("games").doc(G.id);
  const myRef = () => gameRef().collection("players").doc(meId());
  const curWar = () => (G && G.game && G.game.war) || 1;

  let clockSkew = 0; // server time minus this device's clock, so a wrong phone clock can't break registration
  async function measureClock() { try { const r = fs.collection("users").doc(DS.user.uid); await r.set({ seenAt: fb.firestore.FieldValue.serverTimestamp() }, { merge: true }); const s = await r.get({ source: "server" }); const t = s.get("seenAt"); if (t) clockSkew = t.toMillis() - Date.now(); } catch (e) {} }

  async function mayHost() { // any signed-in player can create and host a new war
    return !!(DS.user && DS.user.uid);
  }
  async function findGame() { // which game is this account in? a fresh invite link wins, then the last game played
    const uid = DS.user.uid, users = fs.collection("users").doc(uid), code = LS.get("ds.invite");
    if (code) {
      LS.set("ds.invite", null);
      try {
        const inv = await fs.collection("invites").doc(code).get();
        if (!inv.exists) say("That invite link is no longer valid. Ask the host for the current one.");
        else { const gid = inv.get("gameId"), mem = fs.collection("games").doc(gid).collection("members").doc(uid);
          let ok = false; try { ok = (await mem.get()).exists; } catch (e) {}
          if (!ok) await mem.set({ invite: code, at: Date.now() });
          await users.set({ gameId: gid, games: fb.firestore.FieldValue.arrayUnion(gid) }, { merge: true }); return { gid, seat: (await mem.get()).get("seat") || uid }; }
      } catch (e) { console.warn("invite", e); say(legacyErr(e).code === "permission_denied" ? "The host has removed this account from the game." : "Couldn't open the invite. Check your connection and try the link again."); }
    }
    const want = LS.get("ds.war"); LS.set("ds.war", null);
    try { const u = await users.get(), cur0 = u.exists && u.get("gameId"), list = (u.exists && u.get("games")) || [], cur = want && list.includes(want) ? want : cur0;
      const order = [cur, ...list.filter(x => x !== cur)].filter(Boolean), gone = [];
      for (const gid of order) { let m = null; try { m = await fs.collection("games").doc(gid).collection("members").doc(uid).get(); } catch (e) {}
        if (m && m.exists) { const patch = { gameId: gid }; if (!list.includes(gid) || gone.length) patch.games = [...new Set([...list.filter(x => !gone.includes(x)), gid])]; if (gid !== cur0 || patch.games) await users.set(patch, { merge: true }); return { gid, seat: m.get("seat") || uid }; }
        gone.push(gid); }
      if (gone.length) await users.set({ games: list.filter(x => !gone.includes(x)) }, { merge: true }).catch(() => {});
    } catch (e) {}
    return null;
  }
  async function startGame() { // called once per connection, after sign-in
    const my = ++epoch, g = G;
    await measureClock(); refreshPush();
    const found = await findGame(); if (my !== epoch) return; listWars();
    const gid = found && found.gid; g.seat = found ? found.seat : DS.user.uid; DS.seat = g.seat;
    if (!gid) { try { g.owner = await mayHost(); LIVE.isOwner = g.owner; } catch (e) {} if (my !== epoch) return; g.game = null; g.pubs = {}; g.state = null; g.orders = {}; g.battles = {}; emit(g, true); return; }
    attach(g, gid);
  }
  function attach(g, gid) {
    g.id = gid; DS.gameId = gid; g.member = true;
    const gr = fs.collection("games").doc(gid), me = gr.collection("players").doc(g.seat || DS.user.uid);
    const lost = e => { console.warn("Daily Siege listener", e && e.code); if (G === g && legacyErr(e).code === "permission_denied") { say("This account is no longer in that game."); DS.leaveGame(); } }; // removed by the host
    const on = (ref, fn) => g.unsub.push(ref.onSnapshot(s => { if (G === g) { fn(s); emit(g); } }, lost));
    on(gr, s => { g.game = s.exists ? s.data() : null; });
    // my membership: if the host removes me, or hands me my old castle, start again with the new standing
    on(gr.collection("members").doc(DS.user.uid), s => { if (!g.joined) { g.joined = s.exists; return; } if (!s.exists) { say("This account is no longer in that game."); DS.leaveGame(); } else if ((s.get("seat") || DS.user.uid) !== g.seat) { say("Your castle is back in your hands."); onAuthChange(); } });
    on(gr.collection("players"), q => { g.pubs = {}; q.forEach(d => { g.pubs[d.id] = d.data(); }); });
    on(me.collection("private").doc("state"), s => { g.state = s.exists ? s.data() : null; });
    // only recent days are needed: this week's orders and battles (a plain range on the day key needs no index)
    const since = new Date(Date.now() - 10 * 864e5).toISOString().slice(0, 10), byDay = fb.firestore.FieldPath.documentId();
    on(me.collection("orders").where(byDay, ">=", since), q => { g.orders = {}; q.forEach(d => { g.orders[d.id] = d.data(); }); });
    on(gr.collection("battles").where(byDay, ">=", since), q => { g.battles = {}; q.forEach(d => { g.battles[d.id] = d.data(); }); });
    const seat = g.seat || DS.user.uid;
    g.dipMine = {}; g.dipPub = {}; g.allyBoard = {};
    on(gr.collection("diplomacy").where("visibleTo", "array-contains", seat), q => { g.dipMine = {}; q.forEach(d => { g.dipMine[d.id] = Object.assign({ id: d.id }, d.data()); }); });
    on(gr.collection("diplomacy").where("public", "==", true), q => { g.dipPub = {}; q.forEach(d => { g.dipPub[d.id] = Object.assign({ id: d.id }, d.data()); }); });
    on(gr.collection("allianceBoard").where("visibleTo", "array-contains", seat), q => { g.allyBoard = {}; q.forEach(d => { g.allyBoard[d.id] = Object.assign({ id: d.id }, d.data()); }); });
  }

  // ---------- what the game sees ----------
  function configView(g) {
    if (!g.game) return null;
    const c = copy(Object.fromEntries(Object.entries(g.game).filter(([k]) => !HIDDEN_KEYS.includes(k))));
    const stream = g.game.battleStream;
    if (stream) c.battleStream = { ...c.battleStream, startsAt: stream.startsAt.toMillis(), endsAt: stream.endsAt.toMillis() };
    const resAt = g.game.resolvedAt;
    if (resAt) c.resolvedAt = typeof resAt.toMillis === "function" ? resAt.toMillis() : Number(resAt) || 0;
    return c;
  }
  // battles are saved by date, or "date~wN" from a war's second war on (so wars never clash): the game sees them by date, one war at a time
  const dayOf = id => String(id).split("~")[0];
  const warBattles = (g, war) => Object.fromEntries(Object.entries(g.battles || {}).filter(([, b]) => (b.war || 1) === war).map(([k, b]) => [dayOf(k), copy(b)]));
  const battlesView = g => warBattles(g, curWar());
  function playersView(g) {
    const uid = g.seat || DS.user.uid, bt = Object.entries(battlesView(g)).sort((a, b) => (a[0] < b[0] ? -1 : 1)), out = {};
    for (const [id, pub] of Object.entries(g.pubs || {})) {
      const base = { fromWeek: pub.fromWeek, joinedAt: pub.joinedAt, nick: pub.nick || "", real: pub.real || "" };
      if (pub.pending) base.pending = true; if (pub.left) base.left = true; if (pub.bot) base.bot = true; if (pub.sealedFor && (pub.war || 1) === curWar()) base.sealedFor = pub.sealedFor; if (pub.allyReplies) base.allyReplies = copy(pub.allyReplies);
      if (pub.readyWar) base.readyWar = pub.readyWar; if (pub.sitOutWar) base.sitOutWar = pub.sitOutWar; if (pub.team) base.team = pub.team;
      if (pub.startLvl > 1) { base.startLvl = pub.startLvl; base.startLvlWeek = pub.startLvlWeek || null; base.startDay = pub.startDay || null; }
      if (id === uid) { // me: my real state and my real orders
        base.plans = Object.fromEntries(Object.entries(g.orders || {}).filter(([, o]) => (o.war || 1) === curWar()).map(([k, o]) => { const p = copy(o); delete p.war; return [k, p]; }));
        if (g.state) base.state = { war: pub.war || 1, ...copy(g.state) };
        syncProfileTaunts(base.state, pub.banner);
      } else { // a rival: public facts, plus the orders they have already fought
        base.plans = {}; let cls = null;
        for (const [day, b] of bt) { const pl = b.inputs && (b.inputs.plans || []).find(p => p.pid === id); if (!pl) continue;
          if (b.week === pub.week) cls = pl.cls || cls;
          if (!pl.noOrders) base.plans[day] = Object.assign({}, pl, { pieces: (pl.pieces || []).filter(pc => !pc.merc), mapN: b.inputs.N || null, sealed: true }); }
        base.state = { week: pub.week || null, banner: pub.banner || null, items: pub.hasRapier ? ["rapier"] : [] }; { const open = lobbyOpen(g.game), h = cls || (open ? null : pub.cls); if (h) base.state.cls = h; } // the hero: from a fought battle, or the one named on their public profile (the lobby screens keep rivals' heroes hidden until the war begins)
      }
      out[id] = base;
    }
    return out;
  }
  const snapDoc = d => ({ exists: d != null, data: () => copy(d) });
  const snapCol = o => ({ docs: Object.entries(o).map(([id, d]) => ({ id, data: () => copy(d) })) });
  let emitT = null;
  function finishAutoEnter(g) {
    if (!DS.autoEnter || !g || !g.cfgCbs.length) return;
    DS.autoEnter = false;
    const after = DS.afterSwitch;
    DS.afterSwitch = null;
    if (after) {
      if (after === "game") { sheet = { type: "game" }; redraw(); return; }
      if (after === "hall") { sheet = { type: "hall" }; redraw(); return; }
      if (typeof openWarPanel === "function") { openWarPanel(after); return; }
    }
    if (g.id && DS.autoRegister === g.id && g.game && !g.pubs[g.seat]) { DS.autoRegister = null; joinGame(); }
    else if (g.game && g.pubs[g.seat] && !g.pubs[g.seat].left && !g.pubs[g.seat].pending) A.playgo();
    else { sheet = { type: "game" }; redraw(); }
  }
  function emit(g, now) { // pass the latest data on to the game, once everything has loaded
    if (G !== g || g.game === undefined || !g.pubs || g.state === undefined || !g.orders || !g.battles) return;
    const run = () => { emitT = null; if (G !== g) return;
      try { LIVE.isOwner = g.game ? g.game.host === DS.user.uid : LIVE.isOwner; } catch (e) {}
      g.started = true;
      const cfg = snapDoc(configView(g)), bt = snapCol(battlesView(g)), pl = snapCol(playersView(g));
      { const war = curWar(), day = g.game && g.game.planDay, merged = Object.assign({}, g.dipPub || {}, g.dipMine || {});
        const cur = Object.values(merged).filter(d => (d.war || 1) === war && (!day || d.day === day));
        LIVE.diplomacy = copy(cur);
        LIVE.allianceBoard = copy(Object.values(g.allyBoard || {}).filter(d => (d.war || 1) === war).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))); }
      { const pw = curWar() - 1, pb = warBattles(g, pw), he = g.game?.hall?.find(h => h.war === pw);
        LIVE.prevWar = he && (he.summary || Object.keys(pb).length) ? { war: pw, battles: pb, ...(he.summary ? { summary: copy(he.summary) } : {}) } : null; } // Abandoned wars have saved replays but no ceremony; frozen summaries outlive the 10-day recording window.
      g.plCbs.forEach(f => f(pl)); g.btCbs.forEach(f => f(bt)); g.cfgCbs.forEach(f => f(cfg));
      finishAutoEnter(g); };
    if (now) run(); else if (!emitT) emitT = setTimeout(run, 0);
  }

  // ---------- writing ----------
  function publicFrom(doc, cur) { // the public part of my player record
    const st = doc.state || {}, days = Object.keys(doc.plans || {}).sort(), last = days[days.length - 1];
    const pub = { fromWeek: doc.fromWeek || "0000-00-00", joinedAt: doc.joinedAt || Date.now(), nick: doc.nick || "", real: doc.real || "", pending: !!doc.pending,
      banner: st.banner || (cur && cur.banner) || null, hasRapier: (st.items || []).includes("rapier"), week: st.week || null, war: curWar(), sealedFor: last && doc.plans[last] && doc.plans[last].sealed ? last : null,
      allyReplies: { day: st.day || null, r: Object.fromEntries(Object.entries(st.replies || {}).filter(([, v]) => v === "accept" || v === "reject")) } }; // today's answers to invitations, so allies can see them
    { const h = st.cls || (cur && cur.cls); if (h && G && G.game && !lobbyOpen(G.game)) pub.cls = h; } // my hero goes on my public profile only once registration has closed, so every lord can see it from then on
    if (cur && cur.left !== undefined) pub.left = cur.left;
    if (doc.readyWar !== undefined) pub.readyWar = Math.max(0, Math.floor(Number(doc.readyWar) || 0)); else if (cur && cur.readyWar) pub.readyWar = cur.readyWar;
    if (doc.sitOutWar !== undefined) pub.sitOutWar = Math.max(0, Math.floor(Number(doc.sitOutWar) || 0)); else if (cur && cur.sitOutWar) pub.sitOutWar = cur.sitOutWar;
    if (doc.team !== undefined) pub.team = String(doc.team || "").slice(0, 16); else if (cur && cur.team) pub.team = cur.team;
    if (cur && cur.startLvl > 1) { pub.startLvl = cur.startLvl; pub.startLvlWeek = cur.startLvlWeek || null; pub.startDay = cur.startDay || null; }
    if (!cur || pub.joinedAt !== cur.joinedAt) pub.joinedAt = Math.round(pub.joinedAt + clockSkew); // a new sign-up time is stamped in server time
    return copy(pub);
  }
  async function writeMine(doc, orderDay) { // split the game's single player record into public profile, private state and today's orders
    if (!G || G.deleting) throw Object.assign(new Error("War no longer available"), { code: "not-found" });
    const g = G, cur = g.pubs[meId()] || null, pub = publicFrom(doc, cur), state = doc.state ? copy(doc.state) : null;
    const b = fs.batch(), ref = myRef();
    let n = 0;
    if (orderDay) {
      const cfg = g.game, plan = doc.plans[orderDay];
      // A scheduled start may still be changing. Retry the entire batch until the
      // server publishes its clock. Never publish a seal without the actual order.
      if (!cfg?.planDay || cfg.clockWar !== curWar() || lobbyOpen(cfg) || (!cfg.startDate && cfg.planDay !== state.week))
        throw Object.assign(new Error("Waiting for the war clock"), { code: "unavailable" });
      if (state.war !== curWar() || state.day !== orderDay || !plan || (orderDay !== cfg.planDay && orderDay !== cfg.nextPlanDay))
        throw Object.assign(new Error("That planning day has closed"), { code: "permission-denied" });
      syncProfileTaunts(state, cur?.banner);
      const order = { ...copy(plan), war: curWar() };
      if (order.sealed || !same(order, g.orders[orderDay])) { b.set(ref.collection("orders").doc(orderDay), order); n++; }
    }
    if (!same(pub, cur)) {
      if (orderDay && cur && pub.banner) {
        // A queued plan, including one from another device, must not undo a profile edit.
        const { banner, ...fields } = pub;
        for (const key of ["pat", "em", "c1", "c2"]) if (key in banner) fields["banner." + key] = banner[key];
        b.update(ref, fields);
      } else b.set(ref, pub);
      n++;
    }
    if (state && !same(state, g.state)) { b.set(ref.collection("private").doc("state"), state); n++; }
    if (n) await b.commit();
  }
  const mineNow = () => playersView(G)[meId()] || {};
  // Check the same war and turn again if the last seal starts a battle during this save.
  async function writeTaunts(g, id, lines, war, day) {
    const game = gameRef(), player = game.collection("players").doc(id);
    const patch = Object.fromEntries(PROFILE_TAUNT_KEYS.map(key => ["banner." + key, lines[key]]));
    await fs.runTransaction(async tx => {
      const cfg = (await tx.get(game)).data();
      if (G !== g || g.deleting || !DS.user || id !== meId() || !cfg || lobbyOpen(cfg) ||
          (cfg.war || 1) !== war || cfg.clockWar !== war || cfg.planDay !== day)
        throw Object.assign(new Error("Planning day changed"), { code: "permission-denied" });
      tx.update(player, patch);
      tx.update(player.collection("private").doc("state"), patch);
    });
  }
  async function writeConfig(next) {
    if (!G || G.deleting) return;
    const g = G, cur = g.game;
    if (!cur) return createGame(next);
    const patch = {}, del = fb.firestore.FieldValue.delete();
    CONFIG_KEYS.forEach(k => { const v = next[k]; if (v === undefined || v === null) { if (cur[k] !== undefined) patch[k] = del; } else if (!same(v, cur[k])) patch[k] = v; });
    if (patch.createdAt !== undefined) return restartWar(next, patch);
    if (Object.keys(patch).length) await gameRef().update(patch);
  }
  async function createGame(cfg, separate = false) { // a new game, its invite code, and the host as its first member
    const uid = DS.user.uid, gid = randomId(20), code = randomCode(8), gr = fs.collection("games").doc(gid), b = fs.batch(), doc = { war: 1, inviteCode: code, maxPlayers: DEFAULT_LORDS, host: uid };
    CONFIG_KEYS.forEach(k => { if (cfg[k] !== undefined && cfg[k] !== null) doc[k] = cfg[k]; });
    b.set(gr, doc); b.set(fs.collection("invites").doc(code), { gameId: gid, createdAt: Date.now() }); b.set(gr.collection("members").doc(uid), { invite: code, at: Date.now() });
    b.set(fs.collection("users").doc(uid), { gameId: gid, games: fb.firestore.FieldValue.arrayUnion(gid) }, { merge: true });
    await b.commit();
    if (separate) {
      if (DS.user?.uid === uid) { DS.autoRegister = gid; reopen(); }
      return;
    }
    listWars();
    const g = G; g.game = doc; g.seat = uid; attach(g, gid); // the game goes on to register the host straight away
  }
  async function restartWar(next, patch) { // a new war in the same game: same invite link, same lords, a fresh start
    const g = G, b = fs.batch();
    b.update(gameRef(), Object.assign(patch, { war: curWar() + 1, lobby: true, lobbyEnds: fb.firestore.FieldValue.delete() }));
    Object.entries(g.pubs).forEach(([id, p]) => { if (!p.left && id !== meId()) b.update(gameRef().collection("players").doc(id), { fromWeek: "0000-00-00" }); });
    await b.commit();
  }

  // ---------- the API the game uses ----------
  const wrap = p => p.catch(e => { throw legacyErr(e); });
  function dbFacade(g) {
    const need = () => { if (G !== g || !DS.user) throw Object.assign(new Error("not connected"), { code: "unavailable" }); };
    const doc = path => {
      const [kind, id] = path.split("/");
      if (kind === "game") return { onSnapshot: ok => { g.cfgCbs.push(ok); if (g.started) { ok(snapDoc(configView(g))); finishAutoEnter(g); } }, get: async () => snapDoc(configView(g)),
        set: c => wrap((async () => { need(); await writeConfig(c); })()), update: c => wrap((async () => { need(); await writeConfig(Object.assign({}, configView(g), c)); })()) };
      if (kind === "players") return { get: async () => snapDoc(playersView(g)[id]),
        saveTaunts: (lines, war, day) => wrap((async () => { need(); await writeTaunts(g, id, lines, war, day); })()),
        set: (d, orderDay) => wrap((async () => { need(); if (id === meId()) await writeMine(d, orderDay); else if (orderDay) throw Object.assign(new Error("Your seat changed"), { code: "permission-denied" }); /* the host re-registering others for a new war is done in restartWar */ })()),
        update: d => wrap((async () => { need(); if (id !== meId()) throw Object.assign(new Error("not yours"), { code: "permission-denied" }); if (!g.pubs[id]) throw Object.assign(new Error("no player"), { code: "not-found" }); await writeMine(Object.assign({}, mineNow(), copy(d))); })()) };
      if (kind === "battles") return { get: async () => snapDoc(battlesView(g)[id]), set: async () => { throw Object.assign(new Error("battles are fought by the server"), { code: "permission_denied" }); } };
      throw new Error("unknown path " + path);
    };
    const collection = name => ({ onSnapshot: ok => { const list = name === "players" ? g.plCbs : g.btCbs; list.push(ok); if (g.started) ok(snapCol(name === "players" ? playersView(g) : battlesView(g))); } });
    const watchStreamViewers = (war, day, cb) => {
      if (G !== g || !g.id || !DS.user) return () => {};
      return fs.collection("games").doc(g.id).collection("streamViewers").onSnapshot(snap => {
        if (G !== g) return;
        const list = [];
        snap.forEach(d => {
          const data = d.data();
          if (data && data.war === war && data.day === day) {
            list.push({ uid: d.id, at: data.at ? data.at.toMillis() : Date.now() + clockSkew });
          }
        });
        cb(list);
      }, () => {});
    };
    const setStreamViewer = (war, day) => {
      if (G !== g || !g.id || !DS.user) return Promise.resolve();
      return fs.collection("games").doc(g.id).collection("streamViewers").doc(DS.user.uid)
        .set({ war, day, at: fb.firestore.FieldValue.serverTimestamp() }).catch(() => {});
    };
    const clearStreamViewer = () => {
      if (G !== g || !g.id || !DS.user) return Promise.resolve();
      return fs.collection("games").doc(g.id).collection("streamViewers").doc(DS.user.uid)
        .delete().catch(() => {});
    };
    return { doc, collection, serverBattles: true, serverNow: () => Date.now() + clockSkew, same, watchStreamViewers, setStreamViewer, clearStreamViewer };
  }
  const userFacade = { id: async () => { if (!DS.user) return null; if (G && G.ready) await G.ready; return (G && G.seat) || DS.user.uid; }, /* waits until it is known which seat this account plays */ isOwner: async () => !!(G && DS.user && (G.game ? G.game.host === DS.user.uid : G.owner)), // host of this game, or (with no game yet) allowed to start one
    profiles: async ids => Object.fromEntries(ids.map(id => { const p = (G && G.pubs && G.pubs[id]) || {}; return [id, { name: (typeof lordLabel === "function" && lordLabel(p)) || (DS.user && id === DS.user.uid && DS.user.displayName) || "A lord" }]; })) };
  const downloads = { save: async ({ filename, data }) => { // share sheet on phones, plain download elsewhere
    try { const f = new File([data], filename, { type: data.type }); if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f] }); return; } } catch (e) { if (e && e.name === "AbortError") throw Object.assign(new Error("declined"), { code: "declined" }); }
    const a = document.createElement("a"); a.href = URL.createObjectURL(data); a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); } };

  window.claude = { use: async kind => {
    if (kind === "downloads") return downloads; // saving a file needs no account
    if (!(await init())) return null;
    if (kind === "user") return userFacade;
    if (kind === "db") { if (!DS.user) return dbFacade(null); stopGame(); G = newG(null); const g = G; g.ready = startGame().catch(e => console.warn("Daily Siege: could not open the game", e)); return dbFacade(g); }
    return null;
  } };

  // ---------- invites and host tools ----------
  DS.inviteCode = () => (G && G.game && G.game.inviteCode ? G.game.inviteCode : "");
  DS.inviteUrl = () => (G && G.game && G.game.inviteCode ? location.origin + "/join/" + G.game.inviteCode : location.origin + "/");
  DS.isHost = () => !!(G && G.game && DS.user && G.game.host === DS.user.uid);
  DS.createGroup = cfg => createGame(cfg, true);
  // Read the current server document in the same transaction as the update.
  // A changed hour, group, war or registration invalidates an earlier review.
  async function updateReviewedGame(s, patch, restart = false) {
    if (!DS.isHost() || s.groupId !== G.id) throw new Error("Reopen the group first.");
    const g = G, ref = gameRef(), del = fb.firestore.FieldValue.delete();
    const next = await fs.runTransaction(async tx => {
      const c = (await tx.get(ref)).data();
      if (G !== g || !c || c.host !== DS.user?.uid || warSettingsKey(c) !== s.key || !warPanelValid(s) || sheet !== s || lobbyOpen(c) !== s.lobby)
        throw new Error("The war changed. Review its settings again.");
      const changes = {};
      for (const [k, v] of Object.entries(patch)) changes[k] = v === null ? del : v;
      if (restart) {
        changes.war = s.war + 1;
        Object.entries(g.pubs).forEach(([id, p]) => { if (!p.left && p.fromWeek !== "0000-00-00") tx.update(ref.collection("players").doc(id), { fromWeek: "0000-00-00" }); });
      }
      tx.update(ref, changes);
      return { ...c, ...patch, war: restart ? s.war + 1 : s.war };
    });
    if (G === g && LIVE.config && warSettingsKey(LIVE.config) === s.key) {
      LIVE.config = configView({ game: next }); liveChanged();
    }
  }
  DS.saveWarSetup = (s, patch) => updateReviewedGame(s, patch);
  DS.setLobbyReady = async (readyWar, sitOutWar) => {
    if (!G || !DS.user) return;
    try {
      await myRef().update({ readyWar: Math.max(0, Math.floor(Number(readyWar) || 0)), sitOutWar: Math.max(0, Math.floor(Number(sitOutWar) || 0)) });
    } catch (e) { say("Couldn't update ready status (" + (legacyErr(e).code || "error") + ")."); }
  };
  DS.setLobbyTeam = async team => {
    if (!G || !DS.user) return;
    try {
      await myRef().update({ team: String(team || "").slice(0, 16) });
    } catch (e) { say("Couldn't update team choice (" + (legacyErr(e).code || "error") + ")."); }
  };
  DS.restartGroup = s => updateReviewedGame(s, { lobby: true, lobbyEnds: null, createdAt: Date.now() }, true);
  DS.removeLord = async seat => { // the host removes a lord: every account that plays that castle loses access and cannot rejoin
    if (!DS.isHost() || seat === meId()) return;
    try {
      const members = gameRef().collection("members"), banned = gameRef().collection("banned"), b = fs.batch(), accounts = new Set([seat]);
      (await members.where("seat", "==", seat).get()).forEach(d => accounts.add(d.id)); // a lord playing from a replacement account
      b.update(members.parent.collection("players").doc(seat), { left: true, kicked: true });
      accounts.forEach(uid => { b.delete(members.doc(uid)); b.set(banned.doc(uid), { at: Date.now(), why: "removed" }); });
      await b.commit(); say("Removed from the game.");
    } catch (e) { say("Couldn't remove them (" + (legacyErr(e).code || "error") + ")."); }
  };
  DS.newInvite = async () => { // replace the invite link, so an old link that got around stops working
    if (!DS.isHost()) return;
    const old = G.game.inviteCode, code = randomCode(8), b = fs.batch();
    b.update(gameRef(), { inviteCode: code }); b.set(fs.collection("invites").doc(code), { gameId: G.id, createdAt: Date.now() }); if (old) b.delete(fs.collection("invites").doc(old));
    try { await b.commit(); say("New invite link made. The old one no longer works."); } catch (e) { say("Couldn't make a new link (" + (legacyErr(e).code || "error") + ")."); }
  };
  // ---------- buttons ----------
  DS.emailDraft = "";
  DS.passDraft = "";
  document.addEventListener("input", e => {
    if (e.target && e.target.id === "dsemail") DS.emailDraft = e.target.value;
    if (e.target && e.target.id === "dspass") DS.passDraft = e.target.value;
  });
  if (typeof A === "object") Object.assign(A, {
    dsgoogle: () => { DS.signInGoogle(); },
    dspass: () => { DS.signInPassword((document.getElementById("dsemail") || {}).value || DS.emailDraft, (document.getElementById("dspass") || {}).value || DS.passDraft); },
    dsreset: () => { DS.resetPassword((document.getElementById("dsemail") || {}).value || DS.emailDraft); },
    dsemail: () => { DS.signInEmail((document.getElementById("dsemail") || {}).value || DS.emailDraft); },
    dssignout: () => { DS.signOut(); },
    dskick: uid => warReview("remove", uid),
    dsresolve: day => { if (!day) openWarPanel("support"); else if (warPanelValid(sheet) && day === battlePending()) DS.resolveNow(); },
    warswitch: v => {
      if (sheet?.target !== v || !warPanelValid(sheet) || sheet.saving) return;
      sheet.saving = true; redraw();
      DS.switchWar(v);
    },
    warjoin: () => previewWarInvite(),
    waraccept: () => {
      if (!warPanelValid(sheet) || !sheet.invitation) return;
      const { gameId, code } = sheet.invitation;
      if (DS.gameId === gameId) openSheet("game"); else DS.joinWar(code);
    },
    warnew: () => openWarPanel("create"),
    warclean: () => { if (sheet?.type === "support" && sheet.cleanup) { sheet.cleanup = false; DS.cleanWars(); } },
    dsbots: v => { if (lobbyOpen(LIVE.config) && (sheet?.type !== "warpanel" || warPanelValid(sheet))) DS.setBots(v); },
    dsreassign: () => warReview("transfer"),
    dspush: () => { DS.enablePush(); },
    dspushoff: () => { DS.disablePush(); },
  });

  // ---------- asking the server ----------
  let fns = null;
  async function callServer(name, data) {
    if (!fns) { await loadScript("js/vendor/firebase/firebase-functions-compat.js"); fns = fb.app().functions(FUNCTIONS_REGION); if (DS.emulator) fns.useEmulator(location.hostname, 5001); }
    return (await fns.httpsCallable(name)(data)).data;
  }
  DS.triggerAutoStart = (day, war) => { // fast-path callable so auto-advance doesn't wait on Eventarc delivery
    if (!G || !G.id || !DS.user) return;
    callServer("triggerAutoStart", { gameId: G.id, day, war }).catch(() => {});
  };
  DS.resolveNow = async () => { // the host's recovery button: fight any battle that is due, now
    if (!DS.isHost() || DS.busy) return; DS.busy = "resolve"; say("Fighting the battle…");
    try { const r = await callServer("resolveNow", { gameId: G.id }); say(r.days && r.days.length ? "Done. Results are in." : "Nothing is due yet. " + (r.note || ""));
      DS.lastCheck = Object.assign({ at: Date.now() }, r); try { if (!(r.days && r.days.length) && typeof open === "function") open("bcheck"); } catch (e) {} } // nothing fought: show the host what the server sees
    catch (e) { say("Couldn't resolve: " + ((e && e.message) || "error")); }
    DS.busy = null; redraw();
  };
  DS.testSkip = async () => { // testing mode: the host fights today's battle now, and the game moves on a day
    if (typeof TEST_MODE === "undefined" || !TEST_MODE || !DS.isHost() || DS.busy) return; DS.busy = "skip"; redraw();
    try { const r = await callServer("testSkipDay", { gameId: G.id }); const d = r.days && r.days[0]; toast(d ? (d.fought ? "Battle fought. On to the next day." : "Day skipped (fewer than two lords).") : "Nothing was fought."); }
    catch (e) { toast("Couldn't begin the battle: " + ((e && e.message) || "error")); }
    DS.busy = null; redraw();
  };
  DS.setBots = async how => { // the host fills or empties seats with bot lords: "+1" (one more), "fill" (every empty seat), "rm:<seat id>" (take that bot out)
    if (!DS.isHost() || DS.busy || typeof lobbyLords !== "function") return;
    if (/^rm:/.test(how)) { DS.busy = "bots"; if (typeof renderLobby === "function") renderLobby();
      try { await callServer("setBots", { gameId: G.id, removeId: how.slice(3) }); say("Bot removed."); } catch (e) { say("Couldn't remove the bot: " + ((e && e.message) || "error")); }
      DS.busy = null; if (typeof renderLobby === "function") renderLobby(); redraw(); return; }
    const lords = lobbyLords(), bots = lords.filter(([, p]) => p.bot).length, humans = lords.length - bots, free = Math.max(0, seatCap() - humans);
    const want = how === "fill" ? free : how === "0" ? 0 : Math.max(0, Math.min(free, bots + (parseInt(how, 10) || 0)));
    if (want === bots) { say(how === "fill" || how === "+1" ? "Every seat is already taken." : "There are no bots to remove."); return; }
    DS.busy = "bots"; if (typeof renderLobby === "function") renderLobby();
    try { const r = await callServer("setBots", { gameId: G.id, count: want }); say(r.bots ? `${r.bots} bot lord${r.bots === 1 ? "" : "s"} seated.` : "All bots removed."); }
    catch (e) { say("Couldn't change the bots: " + ((e && e.message) || "error")); }
    DS.busy = null; if (typeof renderLobby === "function") renderLobby(); redraw();
  };
  DS.expandWar = async seats => {
    if (!DS.isHost() || DS.busy) return null;
    DS.busy = "expand"; redraw();
    try {
      const r = await callServer("expandWar", { gameId: G.id, seats });
      say(`War expanded to ${r.seats} lords. ${r.added} bot${r.added === 1 ? "" : "s"} added — friends can now claim their seat${r.added === 1 ? "" : "s"}.`);
      return r;
    } catch (e) { say("Couldn't expand the war: " + errMsg(e)); return null; }
    finally { DS.busy = null; redraw(); }
  };
  DS.claimBotSeat = async ({ botId, nick, real, cls, banner }) => {
    if (!G || !G.id || DS.busy) return null;
    DS.busy = "claim"; redraw();
    try {
      const r = await callServer("claimBotSeat", { gameId: G.id, botId: botId || null, nick, real, cls, banner: banner || null });
      LIVE_S = null; S = null; LIVE.stateLoaded = false;
      say(`Welcome to the war! You replaced ${r.replacedBot} at Lv ${r.avgLvl} with ${r.avgGold}g.`);
      return r;
    } catch (e) { say("Couldn't claim seat: " + errMsg(e)); return null; }
    finally { DS.busy = null; redraw(); }
  };
  DS.remindLobbyUnready = async () => {
    if (!G || !G.id || !DS.user || DS.busy) return null;
    DS.busy = "remind"; if (typeof renderLobby === "function") renderLobby();
    try {
      const r = await callServer("remindLobbyUnready", { gameId: G.id });
      const who = r.names && r.names.length ? (r.names.length <= 2 ? r.names.join(" and ") : `${r.names.length} players`) : "unready players";
      say(r.sent ? `Reminder sent to ${who}.` : `No push alerts enabled for ${who}.`);
      return r;
    } catch (e) { say(errMsg(e) || "Couldn't send reminder."); return null; }
    finally { DS.busy = null; if (typeof renderLobby === "function") renderLobby(); redraw(); }
  };
  DS.allianceBoard = async payload => {
    if (!G || !G.id || DS.busy) return null;
    DS.busy = "aboard"; redraw();
    try { return await callServer("allianceBoardAction", Object.assign({ gameId: G.id }, payload)); }
    catch (e) { say((e && e.message) || "Couldn't update alliance board right now."); return null; }
    finally { DS.busy = null; redraw(); }
  };
  DS.warAccounts = async () => {
    if (!DS.isHost()) throw new Error("Only the host can recover a castle.");
    const snap = await gameRef().collection("members").get({ source: "server" });
    return snap.docs.map(d => ({ uid: d.id, seat: d.get("seat") || null }));
  };
  DS.reassignSeat = async (fromUid, toUid, review = {}) => {
    if (!DS.isHost() || DS.busy) return false;
    DS.busy = "transfer";
    try {
      await callServer("reassignSeat", { gameId: G.id, fromUid, toUid, war: review.war || curWar(), owner: review.owner || fromUid });
      say("The castle has a new owner."); return true;
    } catch (e) { say("Couldn't move the castle: " + errMsg(e)); return false; }
    finally { DS.busy = null; redraw(); }
  };
  DS.diplomacy = async payload => {
    if (!G || !G.id || DS.busy) return null;
    DS.busy = "dip"; redraw();
    try { return await callServer("diplomacyAction", Object.assign({ gameId: G.id }, payload)); }
    catch (e) { say((e && e.message) || "Couldn't update alliance right now."); return null; }
    finally { DS.busy = null; redraw(); }
  };
  DS.placeBounty = async (target, amount) => {
    if (!G || !G.id || DS.busy) return null;
    DS.busy = "bounty"; redraw();
    try { return await callServer("placeBounty", { gameId: G.id, target, amount }); }
    catch (e) { say((e && e.message) || "Couldn't post bounty right now."); return null; }
    finally { DS.busy = null; redraw(); }
  };
  // a device that replays a battle differently from the official result tells the host, so it can be looked into
  DS.mismatches = [];
  DS.reportMismatch = (day, got, want) => {
    DS.mismatches.push({ day, got, want });
    try { gameRef().collection("reports").doc(day + "_" + DS.user.uid).set({ uid: DS.user.uid, day, got, want, device: navigator.userAgent.slice(0, 300), at: Date.now() }).catch(() => {}); } catch (e) {}
  };

  // ---------- notifications ----------
  // "on": this device is subscribed · "ask": can be switched on · "install": iPhone needs the game on the Home Screen first
  // "blocked": refused in the browser's settings · "off": unavailable · "pending": unfinished removal
  const pushKey = () => (typeof DS_VAPID_KEY === "string" ? DS_VAPID_KEY : "");
  DS.pushState = () => {
    if (!DS.user || DS.emulator || !pushKey() || typeof PWA === "undefined") return "off";
    if (PWA.isIOS() && !PWA.standalone()) return "install";
    if (!("Notification" in window) || !("PushManager" in window) || !("serviceWorker" in navigator)) return "off";
    if (LS.get("ds.push") && (LS.get("ds.pushOff") === "pending" || LS.get("ds.pushUid") !== DS.user.uid)) return "pending";
    return Notification.permission === "denied" ? "blocked" : Notification.permission === "granted" && LS.get("ds.push") && LS.get("ds.pushUid") === DS.user.uid && !LS.get("ds.pushOff") ? "on" : "ask";
  };
  // Register or retire one token at a time. Never attach a prior user's token to a new login.
  let pushQueue = Promise.resolve();
  function withPush(task) {
    const next = pushQueue.then(task);
    pushQueue = next.catch(() => {});
    return next;
  }
  async function waitForPush(task) {
    let timer;
    try {
      return await Promise.race([task, new Promise(resolve => { timer = setTimeout(() => resolve(false), 10000); })]);
    } finally { clearTimeout(timer); }
  }
  async function pushMessaging() {
    if (!fb.messaging) await loadScript("js/vendor/firebase/firebase-messaging-compat.js");
    return fb.messaging();
  }
  const clearToken = () => { LS.set("ds.push", null); LS.set("ds.pushUid", null); LS.set("ds.pushOff", "1"); };
  async function detachToken() {
    const token = LS.get("ds.push"), uid = LS.get("ds.pushUid");
    if (!token) { clearToken(); DS.pushError = ""; return true; }
    LS.set("ds.pushOff", "pending"); redraw();
    // Only the signed-in owner can update their profile. Invalidate a stale token on the device.
    try {
      const removeFromAccount = async () => {
        if (uid && DS.user?.uid === uid) {
          const removed = await waitForPush(fs.collection("users").doc(uid).set({ fcmTokens: fb.firestore.FieldValue.arrayRemove(token) }, { merge: true }).then(() => true));
          if (!removed) throw new Error("Removal pending");
        }
      };
      const removeFromDevice = async () => {
        if (await (await pushMessaging()).deleteToken() === false) throw new Error("Token still active");
      };
      // Attempt both even when one service fails. Keep the old registration for
      // retry and never let automatic refresh silently undo a requested removal.
      const results = await Promise.allSettled([removeFromAccount(), removeFromDevice()]);
      if (results.some(r => r.status === "rejected")) throw new Error("Removal incomplete");
      if (LS.get("ds.push") !== token || LS.get("ds.pushUid") !== uid) return false;
      clearToken(); DS.pushError = "";
      try { if (navigator.clearAppBadge) await navigator.clearAppBadge(); } catch (_) {}
      return true;
    } catch (e) {
      DS.pushError = "Could not finish removing device alerts. Check your connection and try again.";
      say(DS.pushError); return false;
    }
  }
  async function savePushToken(uid, force) {
    if (!uid || DS.user?.uid !== uid || DS.signingOut) return false;
    const previous = LS.get("ds.push"), sameUser = LS.get("ds.pushUid") === uid;
    if (previous && (!sameUser || LS.get("ds.pushOff") === "pending") && !await detachToken()) return false;
    if (!force && (!previous || !sameUser || LS.get("ds.pushOff"))) return false;
    const messaging = await pushMessaging();
    const token = await messaging.getToken({ vapidKey: pushKey(), serviceWorkerRegistration: await PWA.ready() });
    if (!token || DS.user?.uid !== uid || DS.signingOut || (!sameUser && token === previous)) return false;
    if (!force && token === previous) return true;
    const ref = fs.collection("users").doc(uid);
    await ref.set({ fcmTokens: fb.firestore.FieldValue.arrayUnion(token) }, { merge: true });
    LS.set("ds.push", token); LS.set("ds.pushUid", uid); LS.set("ds.pushOff", null);
    if (DS.user?.uid !== uid) { await detachToken(); return false; }
    if (sameUser && previous && previous !== token) {
      // Rotation has already invalidated the previous address. Cleanup failure
      // must not make a successfully installed replacement appear to have failed.
      ref.set({ fcmTokens: fb.firestore.FieldValue.arrayRemove(previous) }, { merge: true }).catch(() => {});
    }
    DS.pushError = "";
    return true;
  }
  DS.enablePush = async () => {
    const uid = DS.user?.uid;
    if (!uid || DS.signingOut || DS.emulator) return;
    try {
      if (await Notification.requestPermission() !== "granted") { say("Device alerts are off. Check your notification permissions."); return; }
      const ok = await withPush(() => savePushToken(uid, true));
      if (DS.user?.uid === uid && !DS.signingOut) say(ok ? "Device alerts are on." : "Could not turn on device alerts. Try again.");
    } catch (e) { say("Could not turn on device alerts. Check your connection and try again."); }
    finally { redraw(); }
  };
  const refreshPush = () => {
    const uid = DS.user?.uid;
    if (!uid || DS.emulator || DS.signingOut || !LS.get("ds.push")) return;
    if (DS.pushState() === "pending") {
      withPush(() => DS.user?.uid === uid && DS.pushState() === "pending" && detachToken()).then(redraw);
      return;
    }
    if (DS.pushState() === "on") withPush(() => savePushToken(uid, false)).catch(() => {});
  };
  DS.disablePush = async () => {
    const uid = DS.user?.uid;
    if (!uid || DS.emulator) return false;
    const ok = await withPush(() => DS.user?.uid === uid && detachToken());
    if (ok && !DS.signingOut) say("Device alerts are off.");
    redraw(); return ok;
  };

  DS.leaveGame = async () => { const gid = DS.gameId; stopGame(); try { await fs.collection("users").doc(DS.user.uid).set({ gameId: fb.firestore.FieldValue.delete(), ...(gid ? { games: fb.firestore.FieldValue.arrayRemove(gid) } : {}) }, { merge: true }); } catch (e) {} onAuthChange(); };

  // ---------- several wars at once ----------
  // An account can be in several games. users/{uid}.games lists them and gameId is the one open on this device.
  // DS.wars: [{ id, host, day, status, current }] for the war switcher, refreshed when a war is opened.
  DS.wars = [];
  const normNotifyPrefs = raw => {
    const src = raw && typeof raw === "object" ? raw : {};
    const wars = {};
    if (src.wars && typeof src.wars === "object") {
      for (const [gid, w] of Object.entries(src.wars)) {
        if (!w || typeof w !== "object") continue;
        wars[gid] = {
          muted: w.muted === true,
          lobby: w.lobby !== false,
          reminder: w.reminder !== false,
          battle: w.battle !== false,
          diplomacy: w.diplomacy !== false,
        };
      }
    }
    return { announcements: src.announcements !== false, wars };
  };
  DS.notifyPrefs = normNotifyPrefs(null);
  DS.setNotifyPref = async (scope, key, value) => {
    if (!DS.user || DS.emulator) return false;
    const uid = DS.user.uid;
    const next = normNotifyPrefs(DS.notifyPrefs);
    if (scope === "global") {
      if (key === "announcements") next.announcements = !!value;
    } else if (scope) {
      const w = next.wars[scope] || (next.wars[scope] = { muted: false, lobby: true, reminder: true, battle: true, diplomacy: true });
      if (key === "muted") w.muted = !!value;
      else if (["lobby", "reminder", "battle", "diplomacy"].includes(key)) {
        w[key] = !!value;
        if (w[key] && w.muted) w.muted = false;
      }
    }
    const prev = DS.notifyPrefs;
    DS.notifyPrefs = next;
    redraw();
    try {
      await fs.collection("users").doc(uid).set({ notifyPrefs: copy(next) }, { merge: true });
      return true;
    } catch (e) {
      if (DS.user?.uid === uid) { DS.notifyPrefs = prev; say("Couldn't save alert settings. Check your connection."); redraw(); }
      return false;
    }
  };
  let listRequest = 0;
  async function listWars() {
    if (!DS.user) return; const uid = DS.user.uid, request = ++listRequest;
    try { const u = await fs.collection("users").doc(uid).get(), list = (u.exists && u.get("games")) || [];
      if (DS.user?.uid === uid && listRequest === request) DS.notifyPrefs = normNotifyPrefs(u.exists ? u.get("notifyPrefs") : null);
      const wars = (await Promise.all(list.map(async gid => { try {
        const gr = fs.collection("games").doc(gid), gs = await gr.get(); if (!gs.exists) return null; const g = gs.data(), m = await gr.collection("members").doc(uid).get(); if (!m.exists) return null;
        const hs = g.host ? await gr.collection("players").doc(g.host).get().catch(() => null) : null, host = g.host === uid ? "you" : (hs && hs.exists && (hs.get("nick") || hs.get("real"))) || "a friend";
        const start = g.startDate || null, day = start && g.planDay ? ((Math.round((Date.parse(g.planDay) - Date.parse(start)) / 864e5) % 7) + 7) % 7 + 1 : null;
        return { id: gid, name: g.name || "", modeId: g.modeId || "classic", host, isHost: g.host === uid, war: g.war || 1, status: g.lobby && !start ? "Registration open" : day ? `Day ${day} of 7` : "Starting", current: gid === DS.gameId };
      } catch (e) { return null; } }))).filter(Boolean);
      if (DS.user?.uid !== uid || listRequest !== request) return;
      DS.wars = wars;
    } catch (e) { if (DS.user?.uid !== uid || listRequest !== request) return; DS.wars = []; }
    try { DS.canHost = await mayHost(); } catch (e) {}
    redraw();
  }
  DS.listWars = listWars;
  const reopen = () => { DS.autoEnter = true; onAuthChange(); };
  DS.switchWar = async (gid, afterOpen = null) => { // open another of my wars on this device
    if (!DS.user || !gid || DS.busy === "switch") return;
    if (gid === DS.gameId) {
      if (sheet?.type === "warpanel") sheet.saving = false;
      if (afterOpen === "game") { sheet = { type: "game" }; redraw(); }
      else if (afterOpen === "hall") { sheet = { type: "hall" }; redraw(); }
      else if (afterOpen && typeof openWarPanel === "function") openWarPanel(afterOpen);
      else if (typeof A === "object" && A.playgo) A.playgo();
      else { sheet = { type: "game" }; redraw(); }
      return;
    }
    DS.afterSwitch = afterOpen || null;
    DS.busy = "switch"; redraw();
    LS.set("ds.war", gid);
    try { await fs.collection("users").doc(DS.user.uid).set({ gameId: gid }, { merge: true }); }
    catch (e) {
      LS.set("ds.war", null);
      DS.afterSwitch = null;
      DS.busy = null;
      if (sheet?.type === "warpanel") sheet.saving = false;
      say("Couldn't switch wars. Check your connection.");
      redraw();
      return;
    }
    DS.busy = null;
    reopen();
  };
  DS.joinWar = link => { // enter an 8-letter war code (spaces/dashes ok) or paste an invite link
    const raw = String(link || "").trim();
    const urlM = raw.match(/(?:\/join\/|[?&]join=)([A-Za-z0-9_-]{8,64})/);
    const clean = urlM ? urlM[1] : raw.replace(/[\s-]+/g, "").toLowerCase();
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(clean)) { say("Enter an 8-letter war code (like ABCD-EFGH) or paste an invite link."); return; }
    LS.set("ds.invite", clean); reopen();
  };
  // ending, deleting and leaving (functions/lib/wars.js): each button needs a second tap, set up in the actions below
  const errMsg = e => (e && e.message) || "error";
  DS.endWarNow = async () => { // the host ends the war under way early; registration for the next war opens
    if (!DS.isHost() || DS.busy) return; DS.busy = "endwar"; redraw();
    try { await callServer("endWarNow", { gameId: G.id }); say("The war is over. Registration for the next war is open."); } catch (e) { say("Couldn't end the war: " + errMsg(e)); }
    DS.busy = null; redraw();
  };
  DS.deleteWar = async () => { // the host deletes the whole game for everyone
    if (!DS.isHost() || DS.busy) return; DS.busy = "delwar"; const g = G; g.deleting = true; redraw(); // stop all saving into this war while it goes
    try { await callServer("deleteGame", { gameId: g.id, confirm: "DELETE" }); DS.busy = null; say("The war was deleted."); try { sheet = { type: "title" }; } catch (e) {} DS.leaveGame(); return; } catch (e) { say("Couldn't delete the war: " + errMsg(e)); }
    g.deleting = false; DS.busy = null; redraw();
  };
  DS.cleanWars = async () => { // a host removes broken leftover wars (and dead entries on their list)
    if (!DS.user || DS.busy) return; DS.busy = "clean"; redraw();
    try { const r = await callServer("cleanBrokenWars", {}); say(r.removed ? `Cleared ${r.removed} broken war${r.removed === 1 ? "" : "s"}.` : "No broken wars found."); await listWars(); }
    catch (e) { say("Couldn't clean up: " + errMsg(e)); }
    DS.busy = null; redraw();
  };
  DS.leaveWar = async gid => { // a lord leaves a war: this one, or another in their list
    gid = gid || DS.gameId; if (!DS.user || !gid || DS.busy) return; DS.busy = "leave"; redraw();
    try { await callServer("leaveGame", { gameId: gid }); DS.busy = null; say("You've left that war."); if (gid === DS.gameId) { DS.leaveGame(); return; } await listWars(); }
    catch (e) { say("Couldn't leave: " + errMsg(e)); }
    DS.busy = null; redraw();
  };
  DS.previewInvite = async link => {
    const raw = String(link || "").trim(), url = raw.match(/(?:\/join\/|[?&]join=)([A-Za-z0-9_-]{8,64})/);
    const code = (url ? url[1] : raw.replace(/[\s-]+/g, "")).toLowerCase();
    if (!/^[a-z0-9_-]{8,64}$/.test(code)) throw new Error("Enter an eight-letter code or paste an invitation.");
    return { ...await callServer("previewInvite", { code }), code };
  };

  // ---------- ideas & fixes boards ----------
  const FB_ADMINS = ["pandamonkidluffy@gmail.com", "joshuadeacon1993@gmail.com", "zmcolbert@protonmail.com"];
  const OWNER_EMAILS = ["pandamonkidluffy@gmail.com", "joshuadeacon1993@gmail.com"];
  DS.isFeedbackAdmin = () => !!(DS.user && DS.user.email && DS.user.emailVerified && FB_ADMINS.includes(DS.user.email.toLowerCase()));
  DS.isOwner = () => !!(DS.user && DS.user.email && DS.user.emailVerified && OWNER_EMAILS.includes(DS.user.email.toLowerCase()));
  DS.feedback = { items: [], loaded: false, loading: false, error: null, unsub: null };
  DS.watchFeedback = () => {
    if (!fs || !DS.user) return;
    if (DS.feedback.unsub) return;
    DS.feedback.loading = true; DS.feedback.error = null;
    DS.feedback.unsub = fs.collection("feedback").onSnapshot(snap => {
      if (snap.metadata && snap.metadata.fromCache && snap.empty && !DS.feedback.loaded) return;
      DS.feedback.items = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      DS.feedback.loaded = true; DS.feedback.loading = false; DS.feedback.error = null;
      redraw();
    }, err => {
      DS.feedback.unsub = null;
      DS.feedback.loading = false; DS.feedback.error = "Couldn't load the board. Check your connection.";
      console.warn("feedback snapshot", err); redraw();
    });
  };
  DS.stopFeedback = () => {
    if (DS.feedback.unsub) { try { DS.feedback.unsub(); } catch (e) {} DS.feedback.unsub = null; }
  };
  DS.retryFeedback = () => {
    DS.stopFeedback();
    DS.feedback.error = null;
    DS.feedback.loading = false;
    DS.watchFeedback();
    redraw();
  };
  try {
    const wakeFeedback = () => {
      if (document.visibilityState === "hidden") return;
      if (DS.user && DS.feedback && !DS.feedback.unsub && (DS.feedback.error || (typeof sheet !== "undefined" && sheet && sheet.type === "feedback"))) {
        DS.feedback.error = null;
        DS.watchFeedback();
      }
    };
    document.addEventListener("visibilitychange", wakeFeedback);
    window.addEventListener("online", wakeFeedback);
  } catch (e) {}
  DS.addFeedback = async (kind, title, body) => {
    if (!fs || !DS.user) { say("Sign in first to post."); return false; }
    const k = kind === "bug" ? "bug" : kind === "feedback" ? "feedback" : "idea";
    title = String(title || "").trim().slice(0, 120);
    body = String(body || "").trim().slice(0, 1000);
    if (!title) { say(k === "bug" ? "Enter a short summary of the bug first." : k === "feedback" ? "Enter a short summary of your feedback first." : "Enter an idea title first."); return false; }
    const uid = DS.user.uid;
    const authorName = String((typeof MY_NAME === "string" && MY_NAME && MY_NAME !== "You" ? MY_NAME : "") || DS.user.displayName || (DS.user.email ? DS.user.email.split("@")[0] : "") || "Player").trim().slice(0, 40) || "Player";
    DS.busy = "fbadd"; redraw();
    try {
      await fs.collection("feedback").add({
        kind: k,
        title,
        body,
        status: "open",
        adminNote: "",
        authorUid: uid,
        authorName,
        createdAt: Date.now(),
        votes: { [uid]: true },
      });
      DS.busy = null; redraw();
      say(k === "bug" ? "Bug submitted. Thanks!" : k === "feedback" ? "Feedback submitted. Thanks!" : "Idea added to the board!");
      return true;
    } catch (e) {
      DS.busy = null; redraw();
      say("Couldn't submit: " + errMsg(e));
      return false;
    }
  };
  DS.voteFeedback = async id => {
    if (!fs || !DS.user || !id) { say("Sign in first to vote."); return; }
    const uid = DS.user.uid;
    const item = DS.feedback.items.find(x => x.id === id);
    const voted = !!(item && item.votes && item.votes[uid]);
    try {
      await fs.collection("feedback").doc(id).update({
        ["votes." + uid]: voted ? fb.firestore.FieldValue.delete() : true,
      });
    } catch (e) {
      say("Couldn't update vote: " + errMsg(e));
    }
  };
  DS.updateFeedback = async (id, patch) => {
    if (!fs || !DS.isFeedbackAdmin() || !id) return false;
    const clean = {};
    if (patch && typeof patch.status === "string" && ["open", "planned", "done"].includes(patch.status)) clean.status = patch.status;
    if (patch && typeof patch.adminNote === "string") clean.adminNote = patch.adminNote.trim().slice(0, 500);
    if (!Object.keys(clean).length) return false;
    DS.busy = "fbupd"; redraw();
    try {
      await fs.collection("feedback").doc(id).update(clean);
      DS.busy = null; redraw();
      return true;
    } catch (e) {
      DS.busy = null; redraw();
      say("Couldn't update item: " + errMsg(e));
      return false;
    }
  };
  DS.deleteFeedback = async id => {
    if (!fs || !DS.isFeedbackAdmin() || !id) return false;
    DS.busy = "fbdel"; redraw();
    try {
      await fs.collection("feedback").doc(id).delete();
      DS.busy = null; redraw();
      say("Deleted.");
      return true;
    } catch (e) {
      DS.busy = null; redraw();
      say("Couldn't delete: " + errMsg(e));
      return false;
    }
  };

  DS.announcements = [];
  let annUnsub = null;
  DS.watchAnnouncements = () => {
    if (!fs || !DS.user || annUnsub) return;
    annUnsub = fs.collection("announcements").where("active", "==", true).onSnapshot(snap => {
      DS.announcements = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      redraw();
    }, err => {
      annUnsub = null;
      console.warn("announcements snapshot", err);
    });
  };
  DS.stopAnnouncements = () => {
    if (annUnsub) { try { annUnsub(); } catch (e) {} annUnsub = null; }
  };

  // Live balance overrides: readable by all clients, writable only via admin Cloud Functions.
  let balUnsub = null;
  DS.watchBalance = () => {
    if (!DS.available || !fs || balUnsub) return;
    try {
      balUnsub = fs.collection("config").doc("balance").onSnapshot(snap => {
        const ov = snap.exists && snap.data()?.overrides;
        DS.liveBalance = (ov && typeof ov === "object" && !Array.isArray(ov)) ? ov : {};
        if (!DS.localBalancePreview && typeof applyBalanceOverrides === "function") {
          applyBalanceOverrides(DS.liveBalance);
          if (typeof render === "function") render();
        }
      }, err => {
        balUnsub = null;
        console.warn("balance snapshot", err);
      });
    } catch (e) {}
  };

  // Live temporary special events config: readable by all clients, writable only via admin Cloud Functions.
  const EVENTS_CACHE_KEY = "lastbanner.liveEvents";
  try {
    const cachedEv = localStorage.getItem(EVENTS_CACHE_KEY);
    if (cachedEv && typeof applyEventConfig === "function") {
      const parsed = JSON.parse(cachedEv);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        DS.liveEvents = parsed;
        applyEventConfig(parsed);
      }
    }
  } catch (e) {}
  let evUnsub = null;
  DS.watchEvents = () => {
    if (!DS.available || !fs || evUnsub) return;
    try {
      evUnsub = fs.collection("config").doc("events").onSnapshot(snap => {
        const ev = snap.exists && snap.data()?.events;
        DS.liveEvents = (ev && typeof ev === "object" && !Array.isArray(ev)) ? ev : null;
        try {
          if (DS.liveEvents) localStorage.setItem(EVENTS_CACHE_KEY, JSON.stringify(DS.liveEvents));
          else localStorage.removeItem(EVENTS_CACHE_KEY);
        } catch (e) {}
        if (typeof applyEventConfig === "function") {
          applyEventConfig(DS.liveEvents);
          if (typeof refreshEventVisuals === "function") refreshEventVisuals();
          if (typeof render === "function") render();
        }
      }, err => {
        evUnsub = null;
        console.warn("events snapshot", err);
      });
    } catch (e) {}
  };

  // Site administrators are independent of a group's host role. Each open
  // Admin screen owns its requests and data, including any revealed contacts.
  DS.isAdmin = () => DS.isFeedbackAdmin();
  DS.adminCall = async (operation, data) => {
    if (!DS.available || !DS.isAdmin()) throw new Error("Sign in with an authorised admin account.");
    const calls = {
      wars: "adminListWars", detail: "adminWarDetail", end: "adminEndWar", deleteGroup: "adminDeleteWar",
      notifs: "adminListAnnouncements", save: "adminSaveAnnouncement",
      remove: "adminDeleteAnnouncement", push: "adminSendAnnouncementPush",
      balanceGet: "adminGetBalance", balanceSave: "adminSaveBalance",
      eventsGet: "adminGetEvents", eventsSave: "adminSaveEvents",
    };
    if (!Object.hasOwn(calls, operation)) throw new Error("Unknown admin operation.");
    return callServer(calls[operation], data);
  };
  try {
    const startWatchers = () => {
      if (DS.available && DS.watchBalance) DS.watchBalance();
      if (DS.available && DS.watchEvents) DS.watchEvents();
      if (DS.user && DS.watchAnnouncements) DS.watchAnnouncements();
    };
    startWatchers();
    setInterval(startWatchers, 4000);
  } catch (e) {}
})();

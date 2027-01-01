// Connecting, creating and joining games, the lobby and game sheet

// the last battle report seen on this device, kept per war so two wars on the same day don't hide each other's reports
const seenKey = () => "lastbanner.seen" + (typeof window !== "undefined" && window.DS && DS.gameId ? "." + DS.gameId : "");
async function connectLive() {
  if (!window.claude || typeof window.claude.use !== "function") return;
  const [db, user] = await Promise.all([window.claude.use("db"), window.claude.use("user")]);
  LIVE.db = db; LIVE.user = user;
  if (!db || !user) { render(); return; }
  LIVE.uid = await user.id(); LIVE.isOwner = await user.isOwner();
  if (!LIVE.uid) { render(); return; }
  // Consume the backend's players, results and clock snapshots together. A result
  // must not open a report for one callback before the stream clock arrives.
  let queued = false;
  function changed() {
    if (queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; if (db === LIVE.db) liveChanged(); });
  }
  db.doc("game/config").onSnapshot(s => { if (WAR_VIEW) { WAR_VIEW.cfg = s.exists ? s.data() : null; changed(); return; } if (PREVIEW) { PREVIEW.keep.config = s.exists ? s.data() : null; PREVIEW.keep.configLoaded = true; return; } LIVE.config = s.exists ? s.data() : null; LIVE.configLoaded = true; changed(); }, () => { LIVE.configLoaded = true; render(); });
  db.collection("players").onSnapshot(q => { const pl = {}; q.docs.forEach(d => { pl[d.id] = d.data(); }); if (PREVIEW) { PREVIEW.keep.players = pl; PREVIEW.keep.playersLoaded = true; return; } LIVE.players = pl; LIVE.playersLoaded = true; refreshNames(); changed(); }, () => render());
  db.collection("battles").onSnapshot(q => { const bt = {}; q.docs.forEach(d => { bt[d.id] = d.data(); }); if (WAR_VIEW) { WAR_VIEW.battles = withLocalBattles(bt); return; } if (PREVIEW) { PREVIEW.keep.battles = bt; return; } LIVE.battles = withLocalBattles(bt); changed(); }, () => {});
  clearInterval(liveTimer); liveTimer = setInterval(() => { if (isLive() || inLobby() || LIVE.wasLobby) liveChanged(); }, 30000);
}
async function createGame(lockHour, closeHours, publicAlliances, autoStart = false, autoStartGap = 0) {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", cfg = { tz, lockHour, lobby: true, lobbyEnds: closeHours ? Date.now() + closeHours * 36e5 : null, createdAt: Date.now(), host: LIVE.uid, publicAlliances: !!publicAlliances, autoStart, autoStartGap: autoStart ? Math.max(0, Math.min(24, Math.round(+autoStartGap || 0))) : 0 };
  try { await LIVE.db.doc("game/config").set(cfg); LIVE.config = cfg; await joinGame(); }
  catch (e) { console.warn(e); toast("Couldn't start the game" + (e && (e.code || e.message) ? " (" + (e.code || e.message) + ")" : "") + ". Reload the page and try again."); }
}
async function restartGame(review) {
  const cfg = LIVE.config, next = { ...cfg, lobby: true, lobbyEnds: null, createdAt: Date.now(), war: (cfg.war || 1) + 1 };
  // The server clock clears the old dates. Each device prepares its lord with
  // fresh state on entering this lobby, exactly as after a scored war.
  if (window.DS?.restartGroup) await DS.restartGroup(review);
  else { await LIVE.db.doc("game/config").set(next); LIVE.config = next; liveChanged(); }
  toast("Registration is open. The host will start the new war.");
}
async function joinGame() {
  if (!LIVE.config || LIVE.joining || (LIVE.players[LIVE.uid] && !LIVE.players[LIVE.uid].pending)) return;
  if (warSeats().free < 1) { toast("All places are taken. Ask the host about more seats."); return; }
  const db = LIVE.db; LIVE.joining = true;
  const ck = liveClock(), lob = lobbyOpen(LIVE.config), fromWeek = lob ? "0000-00-00" : addDays(ck.week, 7);
  const st = freshLiveState(ck); if (lob) st.lobbyPrep = true;
  { const used = new Set(Object.values(teamColours())); st.banner = Object.assign(defaultBanner(), { c1: SEAT_COLORS.find(c => !used.has(c)) || null }); }
  const doc = { fromWeek, joinedAt: Date.now(), state: st, plans: {}, readyWar: 0, sitOutWar: 0 };
  try { await myWrite(r => r.set(doc)); if (db !== LIVE.db) return;
    LIVE.players[LIVE.uid] = doc;
    LIVE_S = null; LIVE.stateLoaded = false;
    if (lob) {
      setMode("friends"); sheet = S?.ob === 1 ? { type: "guide", pg: 0 } : null;
      toast("Welcome to the Muster Hall! Choose your hero and tap Ready.");
    } else toast("You're signed up for the next war.");
    render(); }
  catch (e) { toast("Couldn't join just now. Try again."); }
  finally { if (db === LIVE.db) LIVE.joining = false; }
}
const hrsLabel = m => m >= 1440 ? `${Math.floor(m / 1440)}d ${Math.floor(m % 1440 / 60)}h` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
function syncLobby() {
  if (WAR_VIEW) return; // a finished war's battle is on screen
  if (PREVIEW) setTimeout(renderPvBar);
  const el = document.getElementById("lobby");
  if (inLobby()) { if (!S || !S.lobbyPrep) enterLive(); LIVE.wasLobby = true; renderLobby(); return; }
  if (el) el.remove();
  if (LIVE.lobbyEdit) finishLobbyEdit(true);
  if (LIVE.wasLobby) { LIVE.wasLobby = false;
    if (isLive() && S && S.lobbyPrep) { rollover(); refreshLiveWorld(); sanitizePlace(); ensureDaySnap(true); home(); queueSave(true); sheet = { type: "lineup" }; render(); toast("Registration is closed. The war begins: Day 1 planning is open!"); } }
}
function hostUid() { const c = LIVE.config || {}; if (c.host) return c.host; const l = lobbyLords()[0]; return l ? l[0] : null; }
function hostLabel() { const h = hostUid(); return !h ? "your host" : h === LIVE.uid ? "you" : nameOf(h); }
function closesText(cfg) { const left = cfg.lobbyEnds ? Math.max(0, Math.ceil((cfg.lobbyEnds - Date.now()) / 60000)) : null;
  return left === null ? "Registration closes when the host locks in the war." : left > 0 ? `Registration closes in <b>${hrsLabel(left)}</b>` : "Registration is closing…"; }
function lordCards(withSeats, botCtl, withMyActions = false) { // banner and name for every registered lord, ordered by cross-war score with leftmost points & 1st/2nd/3rd crowns
  const raw = lobbyLords(), TC = teamColours(), open = Math.max(0, seatCap() - raw.length), h = hostUid(), off = DS_BUSY() ? " disabled" : "";
  const standings = campaignStandings(), camp = Object.fromEntries(standings.map(r => [r.pid, r.pts])), king = campaignKing();
  const rankOf = Object.fromEntries(standings.filter(r => r.pts > 0).map((r, idx) => [r.pid, idx + 1]));
  const reg = raw.slice().sort((a, b) => (camp[b[0]] || 0) - (camp[a[0]] || 0) || (!!a[1].bot - !!b[1].bot) || ((a[1].joinedAt || 0) - (b[1].joinedAt || 0)) || (a[0] < b[0] ? -1 : 1));
  const inLob = lobbyOpen(LIVE.config);
  const lobModeId = typeof normModeId === "function" ? normModeId(LIVE.config && LIVE.config.modeId) : "classic";
  const lobSlots = inLob && typeof modeTeamSlots === "function" ? modeTeamSlots(Math.max(2, seatCap()), lobModeId) : null;
  const teamCounts = {};
  if (lobSlots) reg.forEach(([, pl]) => { if (pl.team) teamCounts[pl.team] = (teamCounts[pl.team] || 0) + 1; });
  const slotName = id => (lobSlots && lobSlots.find(s => s.id === id)?.name) || "";
  return `<div class="lcards">${reg.map(([uid, pl], i) => { const isMe = uid === LIVE.uid, st = isMe && S ? S : pl.state || {}, cls = isMe && heroSetForWar(st) && CLASSES[st.cls];
    const third = botCtl && pl.bot ? `<button class="btn small" data-act="dsbots" data-v="rm:${esc(uid)}" aria-label="Remove ${esc(nameOf(uid))}"${off}>\u2212 Bot</button>` : cls ? `<img class="lhero" alt="" src="${spriteURL("c-" + st.cls)}">` : `<span class="hidhero" aria-hidden="true">?</span>`;
    const cpts = camp[uid] || 0, rk = rankOf[uid] || 0;
    const crown = rk >= 1 && rk <= 3 && typeof rankCrownSVG === "function" ? rankCrownSVG(rk) : "";
    const ptsCol = `<div class="lpts${rk >= 1 && rk <= 3 ? " rk" + rk : ""}">${crown}<b>${cpts}</b><small>pts</small></div>`;
    const rTag = inLob && !pl.bot ? (isReady(pl) ? `<span class="lready-ok">✓ Ready</span>` : `<span class="lready-wait">Not ready</span>`) : "";
    const tName = lobSlots && pl.team ? slotName(pl.team) : "";
    const tTag = tName ? `<span class="chip">${esc(tName)}</span>` : "";
    const heroLbl = cls ? esc(cls.name) : (isMe ? "No hero selected" : "Hero hidden");
    const myHeroSet = isMe && heroSetForWar(st), myReady = isMe && myHeroSet && isReady(pl);
    const myTeamPick = isMe && lobSlots ? `<div class="lteam-pick"><small class="muted">Team</small><div class="optrow"><button class="btn small${!pl.team ? " on" : ""}" data-act="lobbyteam" data-v=""${off}>Auto</button>${lobSlots.map(s => { const cnt = teamCounts[s.id] || 0, full = cnt >= s.cap && pl.team !== s.id; return `<button class="btn small${pl.team === s.id ? " on" : ""}" data-act="lobbyteam" data-v="${esc(s.id)}"${full || DS_BUSY() ? " disabled" : ""}>${esc(s.name)} (${cnt}/${s.cap})</button>`; }).join("")}</div></div>` : "";
    const myActs = isMe && withMyActions && inLob ? `<div class="lcard-acts">${myTeamPick}<div class="lactions lpair">
      <button class="btn small wax" data-act="lobbyedit"${off}>${myHeroSet ? "War profile" : "Choose hero"}</button>
      <button class="btn small green" data-act="lobbyready"${!myHeroSet || DS_BUSY() ? " disabled" : ""}>${myReady ? "✓ Ready (undo)" : `Ready for War ${curWarNo()}`}</button>
    </div>${!myHeroSet ? `<small class="muted">Choose your hero first to unlock Ready.</small>` : ""}</div>` : "";
    return `<div class="lcard${isMe ? " me" : ""}">${ptsCol}<img class="lban" alt="" src="${bannerURL(st.banner || defaultBanner(), TC[uid] || SEAT_COLORS[i], 40, 54)}"><div class="lcard-info"><div class="lcard-nm"><b>${esc(isMe ? (MY_NAME === "You" ? "You" : MY_NAME) : nameOf(uid))}</b>${isMe ? `<span class="lme-tag">you</span>` : ""}${uid === king ? `<span class="lordtag king" title="Overall leader across wars">KING</span>` : ""}${rTag}${tTag}</div><small>${uid === h ? "Host \u00b7 " : ""}${pl.bot ? "Bot \u00b7 " : ""}${heroLbl}</small></div>${third}${myActs}</div>`; }).join("")}${withSeats ? Array.from({ length: open }, () => `<div class="lcard emptyseat${botCtl ? " hasbtn" : ""}"><div class="lcard-info"><b>Open seat</b><small>Waiting for a lord</small></div>${botCtl ? `<button class="btn small wood" data-act="dsbots" data-v="+1"${off}>+ Bot</button>` : ""}</div>`).join("") : ""}</div>`;
}
function heroSetForWar(st = typeof S !== "undefined" ? S : null) { return !!(st && Number(st.heroWar) === curWarNo() && st.cls && typeof CLASSES === "object" && CLASSES[st.cls]); }
function hasPostWarHall() { return !!((typeof prevWar === "function" && prevWar()) || (LIVE.config && Array.isArray(LIVE.config.hall) && LIVE.config.hall.length)); }
function lobbyPageNow() {
  if (!hasPostWarHall()) return "muster";
  const w = curWarNo();
  if (LIVE.lobbyPageWar !== w) { LIVE.lobbyPageWar = w; LIVE.lobbyPage = "hall"; }
  return LIVE.lobbyPage || "hall";
}
const MODE_RULE_DETAILS = {
  classic: "Free-for-all 7-day siege. Form alliances or betray allies at any time; castles are shuffled once at the start of the war.",
  ranked_climb: "Castles reposition every day by standings rank (1st at the top, lowest at the bottom). Razing higher-ranked castles awards escalating Climb bonus points (+2, +4, +6…).",
  teams2: "Lords are locked into fixed teams of 2 for the entire war. Alliances are permanent and betrayal is disabled.",
  teams3: "Lords are locked into fixed teams of 3 for the entire war. Alliances are permanent and betrayal is disabled.",
  twosides: "The roster splits into two opposing coalitions (West vs East) fighting across the battlefield with locked alliances and no betrayal.",
  richpoor: "A small Wealthy faction (2× starting gold, 1.8× daily income) battles a larger Rebel faction (0.65× starting gold, 0.7× daily income) with locked team alliances.",
};
function lobbyMinimapSVG(mapId, seatsCount) {
  if (typeof seatLayout !== "function" || typeof treeGeom !== "function" || typeof mapTreeHit !== "function") return "";
  const mid = typeof normMapId === "function" ? normMapId(mapId) : "classic";
  const n = Math.max(2, Math.min(typeof MAX_LORDS === "number" ? MAX_LORDS : 12, seatsCount || 8));
  const L = seatLayout(n, true, mid), size = L.N, TG = treeGeom(n, size, L.castles, mid);
  const bg = mid === "figure8" ? "#4a433d" : "#2d4a26";
  const grass = mid === "figure8" ? "#98b464" : "#8db25a";
  const grassHi = mid === "figure8" ? "#a9c574" : "#96ba62";
  const openRects = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!mapTreeHit(TG, c + 0.5, r + 0.5, 0.12)) {
        const fill = mid === "figure8" && r < size / 2 ? grassHi : grass;
        openRects.push(`<rect x="${c}" y="${r}" width="1.06" height="1.06" fill="${fill}"/>`);
      }
    }
  }
  const roads = [];
  if (TG.roadSegments && TG.roadSegments.length) {
    TG.roadSegments.forEach(seg => {
      if (!seg || seg.length < 2) return;
      roads.push(`<polyline points="${seg.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")}" fill="none" stroke="#d5bc84" stroke-width="0.65" stroke-linecap="round" stroke-linejoin="round" opacity="0.85"/>`);
    });
  } else if (!TG.noRoads && typeof mapHasHill === "function" && mapHasHill(mid)) {
    const cc = size / 2;
    L.castles.forEach(([r, c]) => {
      roads.push(`<line x1="${(c + 0.5).toFixed(1)}" y1="${(r + 0.5).toFixed(1)}" x2="${cc.toFixed(1)}" y2="${cc.toFixed(1)}" stroke="#d5bc84" stroke-width="0.55" opacity="0.72"/>`);
    });
  }
  const hills = (TG.hills || (typeof mapHasHill === "function" && mapHasHill(mid) ? [{ x: size / 2, y: size / 2, r: 1.5 }] : [])).map(h =>
    `<circle cx="${h.x.toFixed(1)}" cy="${h.y.toFixed(1)}" r="${(h.r || 1.5).toFixed(1)}" fill="#e8b931" fill-opacity="0.42" stroke="#8c6216" stroke-width="0.45"/>`
  );
  const castles = L.castles.map(([r, c]) =>
    `<rect x="${(c - 0.1).toFixed(1)}" y="${(r - 0.1).toFixed(1)}" width="1.2" height="1.2" rx="0.25" fill="#fff6e0" stroke="#352010" stroke-width="0.35"/>`
  );
  return `<svg class="lmap-svg" viewBox="0 0 ${size} ${size}" role="img" aria-label="${esc(mapDef(mid).name)} minimap">${`<rect width="${size}" height="${size}" fill="${bg}"/>`}${openRects.join("")}${roads.join("")}${hills.join("")}${castles.join("")}</svg>`;
}
function lobbySettingsCardHTML(cfg, host) {
  const mode = typeof modeDef === "function" ? modeDef(cfg.modeId) : { id: "classic", name: "Classic", desc: "" };
  const mapId = typeof validMapForMode === "function" ? validMapForMode(cfg.mapId, cfg.modeId) : "classic";
  const mp = typeof mapDef === "function" ? mapDef(mapId) : { id: "classic", name: "Classic Ring", desc: "", hasHill: true };
  const sched = cfg.autoStart ? `Auto-advance on · ${lockLabel(cfg)} deadline` : `Daily at ${lockLabel(cfg)}`;
  const mini = lobbyMinimapSVG(mapId, seatCap());
  const showInfo = !!LIVE.lobbyModeInfo;
  const rulesText = MODE_RULE_DETAILS[mode.id] || mode.desc || "";
  return `<div class="lbox lbox-tight lset-card">
    <div class="lhead-row"><h3>War ${curWarNo()} settings</h3>${host ? `<button class="btn small wood" data-act="waropen" data-v="schedule">Change</button>` : `<span class="lset-lock">🔒 Host only</span>`}</div>
    <div class="lset-top${mini ? "" : " nomap"}">
      ${mini ? `<div class="lmap-frame">${mini}</div>` : ""}
      <div class="lset-side">
        <div class="lset-item lset-mode">
          <div class="lset-mhd"><span>Game mode</span><button type="button" class="lmode-info${showInfo ? " on" : ""}" data-act="lobbymodeinfo" aria-expanded="${showInfo}" aria-label="About ${esc(mode.name)} mode" title="Mode rules">i</button></div>
          <b>${esc(mode.name)}</b>
        </div>
        <div class="lset-item"><span>Map</span><b>${esc(mp.name)}</b><small>${mp.hasHill === false ? "No Hill" : mp.dualHill ? "Dual Hills" : "Central Hill"}</small></div>
      </div>
    </div>
    ${showInfo ? `<div class="lmode-rules" role="region" aria-label="${esc(mode.name)} rules"><b>${esc(mode.name)} mode</b><p>${esc(rulesText)}</p>${mp.desc ? `<small><b>${esc(mp.name)}:</b> ${esc(mp.desc)}</small>` : ""}</div>` : ""}
    <div class="lset-grid">
      <div class="lset-item"><span>Alliances</span><b>${cfg.publicAlliances ? "Public" : "Private"}</b></div>
      <div class="lset-item"><span>Seats</span><b>${seatCap()} lords</b></div>
      <div class="lset-item wide"><span>Schedule</span><b>${esc(sched)}</b></div>
    </div>
  </div>`;
}
const DS_BUSY = () => !!(window.DS && DS.busy);
const isHostLobby = () => !!(window.DS && DS.isHost && DS.isHost()); // the host sees the bot buttons
const curWarNo = () => (LIVE.config && LIVE.config.war) || 1;
const isSittingOut = p => !!(p && !p.bot && Number(p.sitOutWar) === curWarNo());
const isReady = p => !!(p && (p.bot || Number(p.readyWar) === curWarNo()));
const sittingOutLords = () => Object.entries(LIVE.players).filter(([, p]) => !p.left && !p.pending && isSittingOut(p));
const seatCap = () => Math.min(MAX_LORDS, (LIVE.config && LIVE.config.maxPlayers) || 8); // seats in this war
function lobbyLords() { return Object.entries(LIVE.players).filter(([, p]) => !p.left && !p.pending && !isSittingOut(p)).sort((a, b) => (!!a[1].bot - !!b[1].bot) || ((a[1].joinedAt || 0) - (b[1].joinedAt || 0)) || (a[0] < b[0] ? -1 : 1)).slice(0, seatCap()); } // bots sit after people, so a person registering takes a bot's seat
const peopleSeated = () => lobbyLords().filter(([, p]) => !p.bot).length; // seats held by people: what decides whether another person can register
const warHost = () => window.DS ? isHostLobby() : !!LIVE.isOwner;
function warSeats() {
  const lobby = lobbyOpen(LIVE.config), roster = lobby ? lobbyLords().map(([uid, p]) => ({ ...p, uid })) : rosterFor(liveClock().week);
  const bots = roster.filter(p => p.bot), humans = roster.length - bots.length;
  const pending = Object.values(LIVE.players).filter(p => !p.left && p.pending && !p.bot).length;
  const sittingOut = lobby ? sittingOutLords() : [];
  const unready = lobby ? roster.filter(p => !p.bot && !isReady(p)) : [];
  const allReady = unready.length === 0;
  const people = Object.values(LIVE.players).filter(p => !p.left && !p.pending && !p.bot && !isSittingOut(p)).length;
  const free = Math.max(0, seatCap() - people);
  return { lobby, roster, bots, humans, pending, sittingOut, unready, allReady, people, free };
}
function warSeatLabel({ lobby, bots, humans, free }) {
  const n = bots.length;
  return `${humans} player${humans === 1 ? "" : "s"} · ${n} bot${n === 1 ? "" : "s"}${n ? (lobby ? " can step aside" : " available") : ""}${lobby ? ` · ${free} place${free === 1 ? "" : "s"} for friends` : ""}`;
}
function warContext() {
  const c = LIVE.config, base = c.name || (warHost() ? "Your group" : hostLabel() + "’s group");
  const label = c.frontName ? `${base} · ${c.frontName}` : base;
  const tag = c.name ? "" : warGroupId().slice(-6);
  return `${esc(label)}${tag ? " " + esc(tag) : ""} · War ${c.war || 1} · ${lobbyOpen(c) ? "Registration" : `Day ${liveClock().dayNo} of 7`}`;
}
// Keep the wax label short. Names, changing values and warnings belong on paper.
function warLink(page, title, act = "waropen") {
  return `<button class="btn warlink" data-act="${act}" data-v="${esc(page)}">${esc(title)}</button>`;
}
function warRow(page, title, detail, label, act = "waropen") {
  return `<div class="war-row"><div><b>${esc(title)}</b>${detail ? `<small>${esc(detail)}</small>` : ""}</div>
    <button class="btn small warlink" data-act="${act}" data-v="${esc(page)}" aria-label="${esc(label + " · " + title + (detail ? " · " + detail : ""))}">${esc(label)}</button></div>`;
}
function warLinks(seats) {
  const { lobby } = seats, host = warHost(), mine = LIVE.players[LIVE.uid], seated = seats.roster.some(p => p.uid === LIVE.uid);
  const identity = mine && seated && !mine.pending ? warLink("identity", "War profile", lobby && inLobby() ? "lobbyedit" : "waropen") : "";
  return `<div class="warlinks">
    <div class="war-summary">${!lobby && identity ? `<b>${esc(lordLabel(mine))}</b> · ` : ""}${warSeatLabel(seats)}</div>
    ${host ? warLink("host", "Host controls") : ""}
    ${host && lobby ? (seats.roster.length < 2 ? "<small>Two lords needed to begin</small>" : "") + warLink("start", "Review start") : ""}
    ${lobby ? identity : ""}
    ${warLink("invite", "Invite friends")}
    ${warLink("players", "Players & seats")}
    ${lobby ? "" : identity}
    ${warLink("history", "History")}
    ${!host && window.DS ? warRow("leave", "Leave this group", "Permanent for this account", "Review", "warreview") : ""}
  </div>`;
}
// Keep the editable choices separate from the last saved registration until Save.
function editLobby() {
  if (!inLobby() || LIVE.lobbyEdit) return;
  clearTimeout(saveTimer); saveTimer = null;
  LIVE.lobbyEdit = JSON.parse(JSON.stringify(S));
  renderLobby(); document.getElementById("lobby")?.scrollTo({ top: 0 });
}
function finishLobbyEdit(cancel) {
  if (cancel && LIVE.lobbyEdit) { LIVE_S = LIVE.lobbyEdit; if (gameMode === "friends") S = LIVE_S; }
  LIVE.lobbyEdit = null;
  delete NAME_DRAFT.mynick; delete NAME_DRAFT.myreal;
}
const AUTO_START_GAPS = [[0, "Off (no wait)"], [1, "1 hour"], [2, "2 hours"], [4, "4 hours"], [6, "6 hours"], [8, "8 hours"], [12, "12 hours"], [24, "24 hours"]];
function autoStartField(enabled, gap = "0") {
  if (!LIVE.db?.serverBattles) return "";
  const gapVal = String(+gap || 0);
  const gapSel = enabled ? warSelect("lobbyautogap", "Minimum wait between auto-advance battles", AUTO_START_GAPS, gapVal, "autoStartGap") : "";
  return `<label class="inline war-auto-start"><input type="checkbox" id="lobbyautostart" data-war-field="autoStart" aria-describedby="autostartnote"${enabled ? " checked" : ""}>
    <span>Auto-advance when everyone seals</span></label>
    ${gapSel}
    <p class="muted" id="autostartnote">Start each battle as soon as all human players seal. Bots never delay it. Optionally set a minimum wait between battles (off by default). The scheduled time stays the deadline. These settings lock when registration closes.</p>`;
}
const autoStartOn = () => isLive() && !!LIVE.config.autoStart;
function autoStartCooldownUntil(cfg) {
  const gap = +(cfg && cfg.autoStartGap) || 0;
  if (!(gap > 0) || !cfg.resolvedAt) return 0;
  if (cfg.startDate && cfg.planDay === cfg.startDate) return 0;
  const ms = typeof cfg.resolvedAt.toMillis === "function" ? cfg.resolvedAt.toMillis() : Number(cfg.resolvedAt) || 0;
  return ms > 0 ? ms + gap * 36e5 : 0;
}
function autoStartNote(cfg) {
  const gap = +(cfg && cfg.autoStartGap) || 0;
  if (!(gap > 0)) return `The battle starts as soon as all human players seal, or at the scheduled ${lockLabel(cfg)} deadline.`;
  const gapTxt = gap === 1 ? "1 hour" : `${gap} hours`;
  const until = autoStartCooldownUntil(cfg);
  if (until > Date.now()) {
    return `Auto-advance cooldown (${gapTxt} min between battles): next battle can auto-start after ${warDate(until)} local, or at the ${lockLabel(cfg)} deadline.`;
  }
  return `The battle starts as soon as all human players seal (at least ${gapTxt} after the last battle), or at the scheduled ${lockLabel(cfg)} deadline.`;
}
const warBattleRule = cfg => cfg.autoStart ? `<b>Auto-advance on.</b> ${autoStartNote(cfg)}` : `Daily battles at ${lockLabel(cfg)} your time`;
function renderLobby() {
  if (!inLobby()) return;
  const cfg = LIVE.config, me = LIVE.players[LIVE.uid], seats = warSeats(), pending = !!me.pending;
  let el = document.getElementById("lobby");
  if (!el) { el = document.createElement("div"); el.id = "lobby"; document.body.appendChild(el); }
  const ae = document.activeElement; if (ae && el.contains(ae) && /SELECT|INPUT/.test(ae.tagName)) return;
  MY_COLOR = teamColours()[LIVE.uid] || MY_COLOR;
  const menu = `<button class="btn small" data-act="open" data-v="menu">Menu</button>`;
  const heading = title => `<div class="warheading"><h2>${title}</h2>${menu}</div><p class="lsub">${warContext()}<br>${closesText(cfg)}</p>`;
  if (pending || LIVE.lobbyEdit) {
    if (pending && !LIVE.lobbyEdit) LIVE.lobbyEdit = JSON.parse(JSON.stringify(S));
    const full = pending && !seats.free, pickedHero = heroSetForWar(S);
    el.innerHTML = `<div class="lwrap">${heading(pending ? "Register for war" : "War profile")}
    <div class="lbox reg-main"${LIVE.registering ? " inert" : ""}>${cfg.autoStart ? `<p>${warBattleRule(cfg)}</p>` : ""}
      <h3>Your name and hero</h3>
      ${nameForm("", false)}
      ${pickedHero
        ? `<div class="lrow"><span class="coat"><img class="lhero" alt="" src="${spriteURL("c-" + S.cls)}"><b>${esc(CLASSES[S.cls].name)}</b></span><button class="btn small wood" data-act="lobbyhero">Change hero</button></div>`
        : `<div class="lrow"><span class="coat"><span class="lhero-none" aria-hidden="true">?</span><span><b>No hero selected</b><br><small class="muted">Choose a hero to continue</small></span></span><button class="btn small wax" data-act="lobbyhero">Choose hero</button></div>`}
      <p class="muted">Everyone sees Nickname (Name). Names lock and heroes are revealed when registration closes.</p>
    </div>
    <div class="lbox reg-options"${LIVE.registering ? " inert" : ""}>
      <h3>Army colour <span class="hnote">(optional)</span></h3>
      ${armySwatches()}
      <div class="reg-banner">
        <div class="coat"><img alt="Your coat of arms" src="${bannerURL({ ...(S.banner || defaultBanner()), c1: MY_COLOR }, MY_COLOR, 40, 54)}">
          <h3>Banner <span class="hnote">(optional)</span></h3></div>
        <button class="btn small" data-act="lobbyban" aria-label="Design banner">Design</button>
      </div>
      <h3>Taunts <span class="hnote">(optional)</span></h3>
      ${tauntFields(S.banner)}
      ${registrationTaunts(seats.roster, el.querySelector(".wp-register")?.open)}
    </div>
    ${full ? `<p class="lsub">All ${seatCap()} places are taken. Ask the host about more seats.</p>` : ""}
    ${!pickedHero ? `<p class="lsub">Choose a hero above before saving.</p>` : ""}
    ${LIVE.registering ? '<p role="status">Saving…</p>' : ""}
    <div class="decision-footer"><button class="btn" data-act="lobbyback"${LIVE.registering ? " disabled" : ""}>Cancel</button>
      <button class="btn wax" data-act="register"${full || !pickedHero || LIVE.registering ? " disabled" : ""}>${pending ? "Register" : "Save changes"}</button></div>
    ${pending ? `<div class="lbox"><p class="muted">${warSeatLabel(seats)}</p>${warLink("players", "Players & seats")}${warLink("invite", "Invite friends")}${warHost() ? warLink("host", "Host controls") : ""}</div>` : ""}</div>`;
    return;
  }
  const host = warHost(), open = Math.max(0, seatCap() - seats.roster.length), off = DS_BUSY() ? " disabled" : "";
  const mySit = isSittingOut(me), heroSet = heroSetForWar(S), myReady = !mySit && heroSet && isReady(me);
  const sitBtnLabel = mySit ? `Rejoin War ${curWarNo()}` : "Take a break";
  if (lobbyPageNow() === "hall") {
    el.innerHTML = `<div class="lwrap">${heading("Hall of Fame")}
      ${typeof warEndCardHTML === "function" ? warEndCardHTML() : ""}${typeof campaignStandingsCardHTML === "function" ? campaignStandingsCardHTML() : ""}
      <div class="lbox lbox-tight">
        <div class="lactions lpair">
          <button class="btn green" data-act="lobbyproceed"${off}>Proceed to lobby</button>
          <button class="btn wax" data-act="lobbysitout"${off}>${sitBtnLabel}</button>
        </div>
        <small class="muted">${mySit ? `You're taking a break from War ${curWarNo()}. All your Hall of Fame stats are kept.` : "Taking a break keeps all your stats and opens your seat for a friend or bot."}</small>
      </div>
    </div>`;
    return;
  }
  const canBegin = seats.roster.length >= 2 && seats.allReady;
  const sitNames = seats.sittingOut.map(([uid, p]) => esc(lordLabel(p) || nameOf(uid)));
  const unreadyNames = seats.unready.map(p => esc(lordLabel(p) || nameOf(p.uid)));
  el.innerHTML = `<div class="lwrap">${heading("The Muster Hall")}
    ${lobbySettingsCardHTML(cfg, host)}
    <div class="lbox lbox-tight">
      <div class="lhead-row"><h3>${seats.roster.length} of ${seatCap()} seated${open ? ` · ${open} open` : ""}</h3>${host && window.DS && open ? `<button class="btn small wood" data-act="dsbots" data-v="fill"${off}>Fill bots</button>` : ""}</div>
      ${lordCards(true, host && !!window.DS, true)}
      ${sitNames.length ? `<p class="muted">Taking a break for War ${curWarNo()} (stats kept): ${sitNames.join(", ")}</p>` : ""}
    </div>
    <div class="lbox lbox-tight">
      ${mySit ? `<div class="lactions lpair"><button class="btn green" data-act="lobbysitout"${off}>${sitBtnLabel}</button></div><small class="muted">You're taking a break from War ${curWarNo()}. All your Hall of Fame stats are kept.</small>` : ""}
      ${host ? `<div class="lactions lpair"><button class="btn green" data-act="waropen" data-v="start"${canBegin ? "" : " disabled"}>Begin War</button></div>` : ""}
      ${!mySit ? `<small class="muted">${host && !canBegin ? (seats.roster.length < 2 ? "At least two lords are needed to begin." : `Waiting for Ready: ${unreadyNames.join(", ")}`) : "All seated players must mark Ready before the war can begin."}</small>` : ""}
      <div class="lfoot-links">
        ${hasPostWarHall() ? `<button class="btn small" data-act="lobbyhall"${off}>Hall of fame</button>` : `<button class="btn small" data-act="open" data-v="hall"${off}>Hall of fame</button>`}
        ${!mySit ? `<button class="btn small" data-act="lobbysitout"${off}>${sitBtnLabel}</button>` : ""}
        ${warLink("invite", "Invite friends")}
        ${host ? warLink("host", "Host controls") : window.DS ? `<button class="btn small" data-act="warreview" data-v="leave">Leave group</button>` : ""}
      </div>
    </div>
  </div>`;
}
async function registerMe() {
  const me = LIVE.players[LIVE.uid]; if (!me || !inLobby() || LIVE.registering) return;
  const nEl = document.getElementById("mynick"), rEl = document.getElementById("myreal");
  const nick = cleanName(nEl ? nEl.value : NAME_DRAFT.mynick ?? me.nick, NICK_MAX), real = cleanName(rEl ? rEl.value : NAME_DRAFT.myreal ?? me.real, REAL_MAX);
  if (!nick || !real) { toast(!nick && !real ? "Enter a nickname and your actual name." : !nick ? "Enter a nickname." : "Enter your actual name."); (!nick ? nEl : rEl)?.focus(); return; }
  if (!heroSetForWar(S)) { toast("Choose your hero first."); return; }
  const wasPending = !!me.pending;
  if (wasPending && peopleSeated() >= seatCap()) { toast(`Sorry, all ${seatCap()} seats are taken.`); renderLobby(); return; }
  S.banner = { ...S.banner, ...rosterTaunts(S.banner, warSeats().roster) };
  S.heroWar = curWarNo(); S.war = curWarNo();
  const patch = { nick, real, state: S }; if (wasPending) { patch.pending = false; patch.joinedAt = Date.now(); patch.readyWar = 0; patch.sitOutWar = 0; }
  clearTimeout(saveTimer); saveTimer = null; // the patch carries the latest state, so a pending autosave isn't needed
  const db = LIVE.db; LIVE.registering = true;
  document.activeElement?.blur(); renderLobby();
  try { await myWrite(r => r.update(patch)); if (LIVE.db !== db || !inLobby()) return; Object.assign(LIVE.players[LIVE.uid], patch);
    LIVE.lobbyPage = "muster"; LIVE.lobbyPageWar = curWarNo();
    finishLobbyEdit(false); applyNicks(); document.activeElement?.blur(); document.getElementById("lobby")?.scrollTo({ top: 0 });
    toast(wasPending ? `You're registered as ${lordLabel(me)}! Tap Ready when set.` : "Profile saved. Tap Ready when set."); }
  catch (e) { console.warn("register failed", e); toast("Couldn't save your registration. Check your connection and try again."); }
  finally { if (LIVE.db === db) { LIVE.registering = false; renderLobby(); } }
}
// A report owns at most one prepared replay. Once the sheet closes, its frames can be collected.
const LIVE_PREP = new WeakMap(); let PREP_TIMER = null;
const replayOwner = () => sheet || WAR_REEL || LIVE;
function replayKey(dayKey, b = LIVE.battles[dayKey]) {
  // Live updates can replace the battle object with an identical copy.
  return JSON.stringify([warGroupId(), LIVE.uid, LIVE.config?.war, b?.war, dayKey, b?.at, b?.engineId, b?.resultHash]);
}
async function prepareLiveBattle(dayKey) {
  const battle = LIVE.battles[dayKey], saved = savedBattle(dayKey);
  if (!saved) throw new Error("Missing battle inputs for " + dayKey);
  const { plans, transfers, final } = saved, week = battle.week;
  const before = standings(week, addDays(dayKey, -1));
  const { res, hash } = await runSavedReplay(dayKey, battle, saved);
  return { week, before, saved, plans, transfers, final, res, hash };
}
function livePrep(owner, dayKey) {
  const key = replayKey(dayKey), prior = LIVE_PREP.get(owner);
  if (prior?.key === key && prior.db === LIVE.db) return prior;
  const prep = { key, db: LIVE.db, promise: prepareLiveBattle(dayKey) };
  LIVE_PREP.set(owner, prep);
  return prep;
}
function verifyReplayResult(dayKey, battle, hash) {
  const want = battle.resultHash;
  if (want && hash === want) return;
  if (want && hash) window.DS?.reportMismatch?.(dayKey, hash, want);
  throw new Error("Replay differs from the official result");
}
function queueBattlePrep(dayKey) {
  if (!isLive() || !dayKey || !sheet || !LIVE.battles[dayKey] || !LIVE.namesLoaded) return;
  const owner = sheet, key = replayKey(dayKey);
  clearTimeout(PREP_TIMER);
  PREP_TIMER = setTimeout(async () => {
    if (sheet !== owner || sheet.id !== dayKey || replay || key !== replayKey(dayKey)) return;
    const prep = livePrep(owner, dayKey);
    try { await prep.promise; }
    catch (e) { // Allow a fresh attempt when Watch is tapped after an offline preload.
      if (LIVE_PREP.get(owner) === prep && !prep.watching) LIVE_PREP.delete(owner);
    }
  }, 900);
}
// the same "Preparing the battle…" note for the practice game, whose fight also takes a moment
function withPrepNote(fn) { const note = document.createElement("div"); note.className = "prepnote"; note.textContent = "Preparing the battle…"; document.body.appendChild(note); requestAnimationFrame(() => setTimeout(() => { try { if (!LIVE.stream) fn(); } finally { note.remove(); } }, 30)); }
async function watchLiveBattle(dayKey, how) {
  clearTimeout(PREP_TIMER);
  const owner = replayOwner(), id = sheet?.id, prep = livePrep(owner, dayKey);
  if (prep.watching) return;
  prep.watching = true;
  const current = () => !LIVE.stream && replayOwner() === owner && sheet?.id === id && LIVE_PREP.get(owner) === prep &&
    LIVE.db === prep.db && prep.key === replayKey(dayKey) && !replay;
  const note = document.createElement("div"); note.className = "prepnote"; note.textContent = "Preparing the battle…"; document.body.appendChild(note);
  let P;
  try {
    P = await prep.promise;
    if (!current()) return;
    verifyReplayResult(dayKey, LIVE.battles[dayKey], P.hash);
  } catch (e) {
    if (!current()) return;
    console.warn("Daily Siege replay unavailable", dayKey, e);
    if (WAR_VIEW && (WAR_REEL || !sheet || sheet.type === "warend")) {
      mode = "plan"; sheet = { type: "warend" }; endPrevView();
    }
    toast(P ? "Replay stopped because it didn't match the official result. The saved scores are unchanged."
      : "Couldn't load this replay. Check your connection and try again.");
    return;
  } finally {
    note.remove();
    if (LIVE_PREP.get(owner) === prep) {
      // Navigating away between clips also needs to put back the planning map.
      if (owner === WAR_REEL && !current()) { mode = "plan"; endPrevView(); }
      LIVE_PREP.delete(owner);
    }
  }
  const { week, before, saved, plans, transfers, final, res } = P;
  applySavedContracts(res, LIVE.battles[dayKey]); // Check combat before adding settled gold and contract points.
  DAY_FOR_INTRO = weekdayOf(dayKey);
  res.names = Object.fromEntries(plans.map(p => [p.pid, p.pid === LIVE.uid ? (MY_NAME || "You") : p.name]));
  res.transfers = transfers; res.board = before; res.week = week;
  try { localStorage.setItem(seenKey(), dayKey); } catch (e) {}
  replay = { res, time: 0, playing: false, speed: 1, done: true, logN: -1, sel: null, day: dayKey, auto: true };
  if (saved) {
    if (!WAR_VIEW) replay.planningMap = currentMap();
    layoutFor(dayKey);
  }
  mode = "replay"; sheet = null; sel = null; flyTo(W / 2, W / 2, 0); render(); buildReplayUI();
  res.dip = diplomacyReport(plans, carriedPairs(dayKey), res.hl, res.me);
  if (how?.cast) { jumpToUltimate(how.cast); return; }
  if (how === "play") { replay.done = false; render(); const intro = introData(plans, carriedPairs(dayKey), liveYesterdayBets(dayKey), res.names, final, saved?.santaRapier, saved?.centerRapiers, saved?.playerBounties, saved?.playerBountiesAdded); showIntro(intro, () => rapierIntroAnim(intro, () => tavernWagersAnim(intro, () => { if (replay) replay.playing = true; }))); } else if (how === "reel") startReel(false); else open("results");
}
function openCurtainFor(k) { reportBack = k; sheet = { type: "daycurtain", id: k }; render(); queueBattlePrep(k); }
function openReportFor(k) { try { localStorage.setItem(seenKey(), k); } catch (e) {} reportBack = k; sheet = { type: "report", id: k }; render(); queueBattlePrep(k); }
const GAME_URL = () => { if (window.DS && DS.inviteUrl) return DS.inviteUrl(); let u = "https://claude.ai/artifact/7WwWgy4irntRjE6ep653Am"; try { if (/claude\.ai/.test(location.href)) u = location.href.split("#")[0]; } catch (e) {} return u; };
const GAME_CODE = () => { const c = window.DS && DS.inviteCode ? DS.inviteCode() : ""; return c ? c.toUpperCase().replace(/^(.{4})(.{4})$/, "$1-$2") : ""; };
const warBack = () => `<div class="row"><button class="btn" data-act="menuback">← Back</button></div>`;
const warPage = (title, body, sub = warContext()) => head(null, title, sub) + `<div class="body warbody">${body}${!sheet?.parentSheet && (sheet?.type === "game" || sheet?.type === "wars" || sheet?.type === "battlefronts") ? warBack() : ""}</div>`;
const warDecision = (action, cancel = "Cancel", back = "warcancel") => `<div class="decision-footer">
  <button class="btn" data-act="${back}"${sheet.saving ? " disabled" : ""}>${cancel}</button>${action}</div>`;
const warChoices = () => `<div class="warlinks">${window.DS ? warLink("join", "Join by code or link") : ""}${window.DS?.user || LIVE.isOwner ? warLink("create", "Create separate group") : ""}</div>`;
const warDate = ms => new Date(ms).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const warAccount = uid => String(uid).slice(-8);
const warGroupId = () => window.DS?.gameId || "";
const warPerson = uid => `${lordLabel(LIVE.players[uid]) || "Invited account"} · ${warAccount(uid)}`;
function warGameEntry() {
  const cfg = LIVE.config;
  if (!LIVE.uid || !LIVE.db) return window.DS ? signInSheet() : warPage("Friends game", "<p>Friends play is unavailable on this copy.</p>", "");
  if (!LIVE.configLoaded || !LIVE.playersLoaded) return warPage("Friends game", "<p>Checking your wars…</p>", "Connecting");
  if (!cfg) return warsSheet();
  return "";
}
function warSealStatus(p, day) {
  if (p.bot && LIVE.config.autoStart) return "Bot";
  if (p.uid === LIVE.uid && sealPending()) return "Saving…";
  return p.sealedFor === day || p.plans?.[day]?.sealed ? "Sealed" : "Planning";
}
function gameSheet() {
  const entry = warGameEntry(); if (entry) return entry;
  const c = LIVE.config, mine = LIVE.players[LIVE.uid], seats = warSeats(), { lobby, roster, free, bots } = seats;
  const seated = roster.some(p => p.uid === LIVE.uid), active = seated && !mine?.pending;
  if (lobby) return warPage("Muster Hall", `<p>${closesText(c)}<br>${warBattleRule(c)} · ${c.publicAlliances ? "Public" : "Private"} alliances</p>
    ${mine ? `<button class="btn wax big" data-act="playgo">${mine.pending ? "Finish registering" : "Enter the Muster Hall"}</button>` : free ? `<button class="btn wax big" data-act="joingame">Register</button>` : `<p>All ${seatCap()} places are taken. Ask the host about opening more seats.</p>`}
    ${warLinks(seats)}`);
  const ck = liveClock(), sealing = c.autoStart ? roster.filter(p => !p.bot) : roster;
  const sealed = sealing.filter(p => warSealStatus(p, ck.planDay) === "Sealed").length;
  const ready = !window.DS || !!(c.planDay && c.startDate), queued = mine && !mine.pending && !mine.left;
  return warPage("Current war", `<div class="fg-top">
    <div class="fg-clock"><small>${c.autoStart ? "Deadline in" : "Orders lock in"}</small><b>${hrsLabel(ck.minsToLock)}</b><span>${esc(warDate(Date.now() + ck.minsToLock * 6e4))} local</span></div>
    <div class="fg-seal"><small>${c.autoStart ? "Players sealed" : "Sealed"}</small><b>${sealed} of ${sealing.length}</b><span>${c.publicAlliances ? "Public" : "Private"} alliances</span></div></div>
    ${c.autoStart ? `<p class="muted">${warBattleRule(c)}</p>` : ""}
    ${active ? (!isLive() ? `<button class="btn wax big" data-act="playgo">Open battle plans</button>` : "") : `<div class="warlinks">
      ${bots.length && window.DS && ready ? warLink("claim", "Take a bot seat now") : "<p>No bot seats available right now.</p>"}
      ${queued ? warRow("queue", "Waiting for the next war", "Review your name", "View") : free ? warLink("queue", "Wait for the next war") : "<p>Next registration is full.</p>"}
      ${warLink("recover", "Recover my castle")}</div>`}
    ${warLinks(seats)}`);
}

function warSelect(id, label, options, value, field = id) {
  return `<label class="warfield">${esc(label)}<select id="${id}" data-act="warfield" data-war-field="${field}">${options.map(([v, text]) => `<option value="${esc(String(v))}"${String(value) === String(v) ? " selected" : ""}>${esc(String(text))}</option>`).join("")}</select></label>`;
}
function warInput(el) {
  const k = el.dataset?.warField;
  if (el.dataset?.wpRegister && inLobby() && LIVE.lobbyEdit && !LIVE.registering) {
    const banner = S.banner || defaultBanner(), value = cleanTaunt(el.value);
    S.banner = { ...banner, ...(el.dataset.wpRegister === "tc" ? { tc: value } : { th: editHeroLine(banner.th, el.dataset.uid, value) }) };
    return;
  }
  if (sheet?.type !== "warpanel" || !k || sheet.saving) return;
  if (sheet.page === "identity" && sheet.draft) {
    if (k === "target") {
      // Finish the previous hero's text edit before rendering the next one.
      if (document.activeElement?.dataset?.warInput) document.activeElement.blur();
      sheet.target = el.value; sheet.which = "th"; return;
    }
    if (k === "th") sheet.draft.th = editHeroLine(sheet.draft.th, el.dataset.uid, el.value);
    else if (["tv", "te", "tc"].includes(k)) sheet.draft[k] = el.value;
    else return;
    updateTauntPreview(sheet, el);
    return;
  }
  if (sheet.draft && Object.hasOwn(sheet.draft, k)) {
    sheet.draft[k] = k === "autoStart" ? el.checked : el.value;
    if (k === "modeId" && typeof validMapForMode === "function") {
      sheet.draft.mapId = validMapForMode(sheet.draft.mapId, sheet.draft.modeId);
    }
    if (["schedule", "create", "front", "groupsettings"].includes(sheet.page) && typeof document !== "undefined") {
      const dirty = warDirty(sheet), badSeats = sheet.page === "groupsettings" ? false : +sheet.draft.seats < (sheet.page === "schedule" ? warSeats().people : 0);
      let btn = document.getElementById("warsavebtn");
      if (!btn && dirty && sheet.page === "schedule") {
        const rev = document.querySelector('#paper .decision-footer [data-act="waropen"][data-v="start"]');
        if (rev) {
          rev.outerHTML = `<button id="warsavebtn" class="btn wax" data-act="lobbysave"${sheet.saving || badSeats ? " disabled" : ""}>Save changes</button>`;
          btn = document.getElementById("warsavebtn");
        }
      }
      if (btn) btn.disabled = !!sheet.saving || (["schedule", "groupsettings"].includes(sheet.page) && !dirty) || badSeats;
    }
  }
  else sheet[k] = el.value;
  if (k === "link") { sheet.invitation = null; sheet.error = ""; }
  if (k === "typed") { const btn = document.getElementById("warconfirm"); if (btn) btn.disabled = el.value !== sheet.groupId; }
}
// Save a snapshot of the setup and seat IDs. A redraw never becomes a new
// confirmation, and a stale review cannot be applied to another war.
function warSettingsKey(c) {
  return JSON.stringify([c.host, c.war || 1, c.name || "", c.frontName || "", c.tz, c.lockHour, c.lobbyEnds || null, c.maxPlayers || 8, !!c.publicAlliances, !!c.autoStart, +c.autoStartGap || 0, +c.nextClose || 0, c.modeId || "classic", c.mapId || "classic", c.startDate || null, c.startDate ? c.planDay : null, c.inviteCode]);
}
function warRosterKey() {
  return JSON.stringify(warSeats().roster.map(p => [p.uid, !!p.bot, lordLabel(p)]));
}
function warDraft(c) {
  const modeId = typeof normModeId === "function" ? normModeId(c.modeId) : "classic";
  const mapId = typeof validMapForMode === "function" ? validMapForMode(c.mapId, modeId) : "classic";
  return { name: String(c.name || ""), frontName: String(c.frontName || ""), hour: String(c.lockHour), tz: c.tz, close: "", seats: String(c.maxPlayers || 8), public: c.publicAlliances ? "1" : "0", autoStart: !!c.autoStart, autoStartGap: String(+c.autoStartGap || 0), next: String(+c.nextClose || 0), modeId, mapId };
}
function warDirty(s) { return !!s.draft && JSON.stringify(s.draft) !== s.initial; }
function canCloseWarSheet(allowDiscard = false) {
  if (sheet?.type !== "warpanel") return true;
  if (sheet.saving) { toast("Please wait while this saves."); return false; }
  if (sheet.page === "identity") document.activeElement?.blur();
  if (warDirty(sheet) && warPanelValid(sheet)) {
    if (allowDiscard && sheet.warn) return true;
    sheet.warn = sheet.page === "identity" ? !sheet.warn : true;
    if (allowDiscard) toast("Unsaved changes — tap ✕ again to discard.");
    render(); return false;
  }
  return true;
}
function warPanelValid(s) {
  if (!s || s.type !== "warpanel" || s.uid !== LIVE.uid || s.groupId !== warGroupId()) return false;
  if (["join", "create", "switch", "front"].includes(s.page)) return !!LIVE.uid;
  const c = LIVE.config;
  if (!c || (c.war || 1) !== s.war || lobbyOpen(c) !== s.lobby) return false;
  if (s.page === "identity" && (!warSeats().roster.some(p => p.uid === LIVE.uid) || LIVE.players[LIVE.uid]?.pending)) return false;
  if (["host","life","support","schedule","start","transfer"].includes(s.page) || (s.page === "confirm" && s.op !== "leave")) {
    if (!warHost()) return false;
  }
  if (s.page === "confirm" && s.op === "leave" && warHost()) return false;
  if (s.key && s.key !== warSettingsKey(c)) return false;
  if (s.roster && s.roster !== warRosterKey()) return false;
  if (s.page === "start" && (!s.lobby || s.first !== firstBattleDate({ ...c, lobbyEnds: Date.now() }))) return false;
  return true;
}
function openWarPanel(page, extras = {}) {
  if (sheet?.type === "warpanel" && !canCloseWarSheet()) return;
  const c = LIVE.config, s = { page, uid: LIVE.uid, groupId: warGroupId(), war: c?.war || 1, lobby: lobbyOpen(c), ...extras };
  if (page === "create" || page === "schedule" || page === "front") {
    s.draft = page === "create"
      ? { ...warDraft({ lockHour: 20, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", maxPlayers: DEFAULT_LORDS }), close: "24" }
      : page === "front"
        ? { ...warDraft(c || { lockHour: 20, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", maxPlayers: DEFAULT_LORDS }), frontName: "", close: "24" }
        : warDraft(c);
    s.initial = JSON.stringify(s.draft);
  }
  if (page === "groupsettings") {
    s.draft = { name: String(c?.name || "") };
    s.initial = JSON.stringify(s.draft);
  }
  if (["start","schedule","confirm","transfer","groupsettings"].includes(page)) s.key = warSettingsKey(c);
  if (["start","confirm","transfer"].includes(page)) s.roster = warRosterKey();
  if (page === "start") s.first = firstBattleDate({ ...c, lobbyEnds: Date.now() });
  if (page === "claim") s.claimbot = warSeats().bots[0]?.uid;
  openSheet("warpanel", s);
  if (page === "transfer" && warPanelValid(sheet)) loadWarAccounts(sheet);
}

function warTiming(c, immediate = false) {
  const opening = immediate || !c.startDate, ends = immediate ? Date.now() : c.lobbyEnds;
  const date = opening ? firstBattleDate({ ...c, lobbyEnds: ends || Date.now() }) : c.planDay;
  if (!date) return "Waiting for the war clock.";
  const at = lockInstant(date, c.tz, c.lockHour) - (opening ? 0 : (c.testSkew || 0) * 864e5);
  const label = c.autoStart ? "deadline" : "battle";
  return `${opening ? ends ? "First " + label : "If started now" : `${c.autoStart ? "Deadline" : "Battle"} for ${date}`} · ${esc(warDate(at))} your time${at <= Date.now() ? " · already due" : ""}`;
}
function draftConfig(s) {
  const d = s.draft;
  const cfg = { lockHour: +d.hour, tz: d.tz, nextClose: +d.next };
  const gName = String(d.name || "").trim().slice(0, 32);
  if (gName) cfg.name = gName; else cfg.name = null;
  const fName = String(d.frontName || "").trim().slice(0, 28);
  if (fName) cfg.frontName = fName; else if (d.frontName !== undefined) cfg.frontName = null;
  if (s.lobby || s.page === "create" || s.page === "front") {
    cfg.maxPlayers = +d.seats; cfg.publicAlliances = d.public === "1"; cfg.autoStart = d.autoStart;
    cfg.autoStartGap = d.autoStart ? Math.max(0, Math.min(24, Math.round(+d.autoStartGap || 0))) : 0;
    const modeId = typeof normModeId === "function" ? normModeId(d.modeId) : "classic";
    cfg.modeId = modeId;
    cfg.mapId = typeof validMapForMode === "function" ? validMapForMode(d.mapId, modeId) : "classic";
    if (d.close !== "") cfg.lobbyEnds = +d.close ? Date.now() + +d.close * 36e5 : null;
  }
  return cfg;
}
function warSetup(s) {
  const create = s.page === "create", front = s.page === "front", lobby = create || front || s.lobby, c = create ? {} : LIVE.config, d = s.draft, proposed = { ...c, ...draftConfig(s) };
  const local = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", dirty = warDirty(s), count = (create || front) ? 0 : warSeats().people;
  const hours = [...new Set([12, 13, 17, 18, 19, 20, 21, 22, +d.hour])].sort((a, b) => a - b);
  const closing = [...((create || front) ? [] : [["", "Keep current closing time"]]), [0, "Wait for host"], ...[1,3,6,12,24,48].map(h => [h, `In ${h} hour${h === 1 ? "" : "s"}`])];
  const zones = [...new Set([c.tz, local, "UTC", ...(Intl.supportedValuesOf?.("timeZone") || [])].filter(Boolean))];
  const review = !create && !front && lobby && !dirty && !s.saving;
  const action = review ? warLink("start", "Review start") :
    `<button id="warsavebtn" class="btn wax" data-act="lobbysave"${s.saving || (!create && !front && !dirty) || +d.seats < count ? " disabled" : ""}>${create ? "Create group" : front ? "Create battlefront" : "Save changes"}</button>`;
  return warPage(create ? "Create separate group" : front ? "Add parallel battlefront" : lobby ? "War setup" : "Schedule", `
    ${create ? "<p>Your existing wars continue. This group gets a new invitation.</p>" : front ? "<p>Runs a second war in parallel with the same group members. Both battlefronts feed into the shared Hall of Fame once completed.</p>" : `<p><b>Saved · ${hourLabel(c.lockHour)} ${esc(c.tz)}</b><br>${warTiming(c)}</p>`}
    ${dirty ? `<p class="tip" role="status">Unsaved changes. Save or discard before ${s.warn ? "leaving" : "continuing"}.</p>` : ""}
    ${front ? `<label class="warfield">Battlefront name<input id="lobbyfront" type="text" maxlength="28" data-war-input="1" placeholder="e.g. Two Sides or Teams" value="${esc(d.frontName || "")}" data-war-field="frontName"></label>` : `<label class="warfield">Group name<input id="lobbyname" type="text" maxlength="32" data-war-input="1" placeholder="e.g. The Boys War" value="${esc(d.name || "")}" data-war-field="name"></label>${!create && c.frontName ? `<label class="warfield">Battlefront name<input id="lobbyfront" type="text" maxlength="28" data-war-input="1" placeholder="e.g. Two Sides or Teams" value="${esc(d.frontName || "")}" data-war-field="frontName"></label>` : ""}`}
    ${warSelect("lobbyhour", d.autoStart ? "Battle deadline" : "Battle time", hours.map(h => [h, hourLabel(h)]), d.hour, "hour")}
    ${warSelect("lobbytz", "Time zone", zones.map(t => [t, t]), d.tz, "tz")}
    ${lobby ? `${warSelect("lobbyclose", "Registration closes", closing, d.close, "close")}
      <p class="muted">${proposed.lobbyEnds ? `Closes ${esc(warDate(proposed.lobbyEnds))} your time` : "Manual start"}</p>
      ${warSelect("lobbyseats", "Seats", Array.from({length:MAX_LORDS - 1}, (_, i) => [i + 2, `${i + 2} lords`]).filter(([n]) => n >= count || n === +d.seats), d.seats, "seats")}
      ${!create ? `<p class="muted">${count} players registered. Bots give way to players.</p>` : ""}
      ${typeof MODE_IDS !== "undefined" ? `${warSelect("lobbymode", "War mode · locks at start", MODE_IDS.map(id => [id, MODE_DEFS[id].name]), d.modeId || "classic", "modeId")}
        <p class="muted">${esc(modeDef(d.modeId).desc)}</p>
        ${warSelect("lobbymap", "Battlefield map · locks at start", mapsForMode(d.modeId).map(id => [id, mapDef(id).name]), validMapForMode(d.mapId, d.modeId), "mapId")}
        <p class="muted">${esc(mapDef(validMapForMode(d.mapId, d.modeId)).desc)}</p>` : ""}
      ${warSelect("lobbyallyvis", "Alliance visibility · locks at start", [[0,"Private until battle"],[1,"Public immediately"]], d.public, "public")}
      ${autoStartField(d.autoStart, d.autoStartGap)}` : c.autoStart ? `<p class="muted">${warBattleRule(c)}</p>` : ""}
    ${warSelect("lobbynext", "After day 7", [[0, "Wait for host"],[24,"Close registration after 24 hours"]], d.next, "next")}
    <p>${warTiming(proposed)}</p>
    ${s.saving ? '<p role="status">Saving…</p>' : ""}
    ${warDecision(action, dirty ? "Discard" : "Cancel", dirty ? "wardiscard" : "warcancel")}`, create ? "New invitation · War 1" : warContext());
}
function warStart(s, seats) {
  const c = LIVE.config, canStart = seats.roster.length >= 2 && seats.allReady;
  const waiting = seats.unready.map(p => esc(lordLabel(p) || nameOf(p.uid)));
  return warPage("Review start", `<p>Registration closes immediately for <b>War ${s.war}</b>. Names, hero choices and alliance visibility will lock.</p>
    <div class="sec"><h3>${seats.humans} player${seats.humans === 1 ? "" : "s"} · ${seats.bots.length} bot${seats.bots.length === 1 ? "" : "s"} · ${seatCap()} seats</h3>
    <p>${seats.roster.map(p => esc(lordLabel(p) || nameOf(p.uid))).join(", ")}</p>
    ${seats.pending ? `<p>${seats.pending} unfinished registrations will miss the start.</p>` : ""}</div>
    <div class="sec"><h3 class="war-registered">✓ Saved · ${hourLabel(c.lockHour)} ${esc(c.tz)}</h3><p>${warTiming(c, true)}</p>
    <p>${c.autoStart ? warBattleRule(c) : "Auto-advance off. Battles start at the scheduled time."}</p>
    <p>${c.publicAlliances ? "Public" : "Private"} alliances · Next registration ${+c.nextClose ? "closes in 24 hours" : "waits for the host"}</p>
    ${typeof modeDef === "function" ? `<p><b>${esc(modeDef(c.modeId).name)}</b> · Map: <b>${esc(mapDef(validMapForMode(c.mapId, c.modeId)).name)}</b></p>` : ""}</div>
    ${seats.roster.length < 2 ? "<p class='tip'>At least two lords are needed. A bot can fill the second seat.</p>" : !seats.allReady ? `<p class='tip'>Waiting for all seated players to mark Ready: <b>${waiting.join(", ")}</b>.</p>` : ""}
    ${warDecision(`<button class="btn wax" data-act="lobbybegin"${canStart && !s.saving && !DS_BUSY() ? "" : " disabled"}>Begin War</button>`)}`);
}
async function saveWarSetup(start = false) {
  const s = sheet;
  if (!warPanelValid(s) || s.saving || DS_BUSY() || (start ? s.page !== "start" : !s.draft)) return;
  const seats = LIVE.config && warSeats();
  if (start && (seats.roster.length < 2 || !seats.allReady)) return;
  s.saving = true; render();
  try {
    if (s.page === "create") {
      const cfg = { ...draftConfig(s), lobby: true, createdAt: Date.now() };
      if (window.DS?.createGroup) await DS.createGroup(cfg);
      else await createGame(cfg.lockHour, +s.draft.close, cfg.publicAlliances, cfg.autoStart, cfg.autoStartGap);
      return;
    }
    if (s.page === "front") {
      const cfg = draftConfig(s);
      if (window.DS?.addBattlefront) await DS.addBattlefront(cfg);
      sheet = null; toast("Parallel battlefront created.");
      return;
    }
    const patch = start ? { lobbyEnds: Date.now() } : draftConfig(s);
    if (s.lobby && patch.maxPlayers < seats.people) throw new Error("There are more registrations than seats.");
    if (window.DS?.saveWarSetup) await DS.saveWarSetup(s, patch);
    else await saveConfig(patch);
    if (sheet !== s) return;
    s.saving = false;
    if (start) { sheet = null; liveChanged(); toast("Registration is closed."); }
    else {
      s.key = warSettingsKey(LIVE.config); s.draft = warDraft(LIVE.config); s.initial = JSON.stringify(s.draft); s.warn = false;
      toast("Settings saved.");
    }
  } catch (e) { toast(e.message || "Couldn't save. Try again."); }
  finally { s.saving = false; if (sheet === s) render(); }
}
async function saveGroupSettings() {
  const s = sheet;
  if (!warPanelValid(s) || s.page !== "groupsettings" || !warHost() || s.saving || DS_BUSY() || !s.draft) return;
  s.saving = true; render();
  try {
    const gName = String(s.draft.name || "").trim().slice(0, 32);
    const patch = { name: gName || null };
    if (window.DS?.saveWarSetup) await DS.saveWarSetup(s, patch);
    else await saveConfig(patch);
    if (sheet !== s) return;
    s.saving = false;
    s.key = warSettingsKey(LIVE.config);
    s.draft = { name: String(LIVE.config.name || "") };
    s.initial = JSON.stringify(s.draft);
    s.warn = false;
    toast("Group settings saved.");
  } catch (e) { toast(e.message || "Couldn't save. Try again."); }
  finally { s.saving = false; if (sheet === s) render(); }
}

function warPlayers(s, seats) {
  const { roster, lobby, bots, pending, free } = seats, host = warHost(), ready = host && window.DS && !DS_BUSY();
  const next = Object.entries(LIVE.players).filter(([uid,p]) => !p.bot && !p.left && !p.pending && !roster.some(r => r.uid === uid));
  const seatList = lobby ? lordCards(true, host && !!window.DS) : `<div class="fg-list norank">${roster.map(p => {
    const status = warSealStatus(p, liveClock().planDay);
    return `<div class="fg-lord" style="--c:${teamColour(p.uid)}"><img class="fg-ban" alt="" src="${bannerURL(p.state?.banner || defaultBanner(), teamColour(p.uid), 30, 40)}"><span class="fg-who"><b>${esc(nameOf(p.uid))}</b><small>${p.bot ? "Bot" : p.uid === hostUid() ? "Host" : "Player"}</small></span><span class="fg-st ${status === "Sealed" ? "ok" : ""}">${status}</span><span class="fg-pts"><b>${standings(liveClock().week)[p.uid] || 0}</b><small>pts</small></span></div>`;
  }).join("")}</div>`;
  const others = Object.entries(LIVE.players).filter(([uid, p]) => !p.left && !p.bot && uid !== LIVE.uid);
  const expand = !lobby && roster.length < MAX_LORDS && LIVE.config.startDate;
  return warPage("Players & seats", `<p><b>${warSeatLabel(seats)}</b><br>${pending} unfinished registrations</p>
    ${lobby ? `<p class="muted">People take priority. Heroes stay hidden until registration closes.</p>
      ${host ? warRow("schedule", "Seat limit", `${seatCap()} places`, "Edit") : ""}
      ${host && window.DS && roster.length < seatCap() ? `<button class="btn wood" data-act="dsbots" data-v="fill"${ready ? "" : " disabled"}>Fill empty seats with bots</button>` : ""}` :
      `<p class="muted">${bots.length ? "Newcomers can replace a bot, starting with a fresh army, average level and gold, and no points. " : ""}${free} place${free === 1 ? "" : "s"} for the next war.</p>`}
    ${seatList}
    ${next.length ? `<p>Waiting for the next war · ${next.map(([uid]) => esc(nameOf(uid))).join(", ")}</p>` : ""}
    ${host && expand && window.DS ? `<div class="sec">${warSelect("expandseats","Expand map to",Array.from({length:MAX_LORDS-roster.length}, (_,i) => [roster.length+i+1, `${roster.length+i+1} seats · +${i+1} bots`]), s.expandseats || roster.length + 1)}
      <button class="btn wood" data-act="expandwar"${ready ? "" : " disabled"}>Review expansion</button></div>` : ""}
    ${host && window.DS && others.length ? `<div class="sec"><h3>Manage players</h3>${others.map(([uid,p]) => warRow(uid, warPerson(uid), p.pending ? "Unregistered" : "", "Review removal", "dskick")).join("")}</div>` : ""}`);
}

async function loadWarAccounts(s) {
  s.accounts = null; s.error = "";
  try { s.accounts = await DS.warAccounts(); }
  catch (e) { s.error = "Couldn't load invited accounts. Check your connection and retry."; }
  if (s === sheet) render();
}
function transferOptions(s) {
  const roster = warSeats().roster;
  const from = roster.filter(p => !p.bot && p.uid !== LIVE.uid).map(p => p.uid);
  const to = (s.accounts || []).filter(a => {
    const p = LIVE.players[a.uid];
    return a.uid !== LIVE.uid && !a.seat && !(p?.left || p?.bot) && !from.includes(a.uid) && (!p || p.pending || p.fromWeek > LIVE.config.planDay);
  }).map(a => a.uid);
  return { from, to };
}
function warTransfer(s) {
  const { from, to } = transferOptions(s), options = ids => [["","Choose an account"], ...ids.map(uid => [uid, warPerson(uid)])];
  const ready = from.includes(s.dsfrom) && to.includes(s.dsto);
  return warPage("Recover a castle", `<p>Ask the returning player to open the invitation with their new account and privately share the account code under <b>Returning on a new account?</b> They need no spare seat.</p>
    <p class="muted">Verify the person and code before moving their castle. The previous account will lose access.</p>
    ${s.error ? `<p class="tip">${esc(s.error)}</p>` : !s.accounts ? "<p>Looking up accounts…</p>" : `
      ${from.length ? warSelect("dsfrom", "Castle of", options(from), s.dsfrom) : "<p>No player castles are available to move.</p>"}
      ${to.length ? warSelect("dsto", "New account", options(to), s.dsto) : "<p>No unseated accounts yet.</p>"}
      <button class="btn wood" data-act="dsreassign"${ready ? "" : " disabled"}>Review transfer</button>`}
    <button class="btn small" data-act="warrefresh">Refresh accounts</button>`);
}
function warReview(op, uid) {
  const s = sheet, seats = warSeats(), c = LIVE.config;
  if (!window.DS || DS_BUSY() || (s?.type === "warpanel" && !warPanelValid(s))) return;
  if (op === "leave" ? warHost() : !warHost()) return;
  const review = { op };
  if (op === "transfer") {
    if (s.page !== "transfer") return;
    const { from, to } = transferOptions(s);
    if (!from.includes(s.dsfrom) || !to.includes(s.dsto)) return;
    const owner = s.accounts.find(a => a.seat === s.dsfrom)?.uid || s.dsfrom;
    Object.assign(review, { from: s.dsfrom, to: s.dsto, owner, oldLabel: warPerson(s.dsfrom), newLabel: warPerson(s.dsto) });
  } else if (op === "remove") Object.assign(review, { from: uid, oldLabel: warPerson(uid) });
  else if (op === "expand") review.seats = +(s.expandseats || seats.roster.length + 1);
  else if (op === "skip") review.day = c.planDay;
  else if (op === "invite") review.code = GAME_CODE();
  openWarPanel("confirm", review);
}
function warReviewDetails(s) {
  if (!warPanelValid(s) || s.page !== "confirm") return null;
  const cfg = LIVE.config, seats = warSeats(), war = s.war, n = seats.roster.length;
  if (s.from && (warPerson(s.from) !== s.oldLabel || !LIVE.players[s.from] || LIVE.players[s.from].left || LIVE.players[s.from].bot || s.from === LIVE.uid)) return null;
  if (s.op === "leave") return ["Leave this group?", "This group leaves your list. Your castle drops out from the next battle and this account cannot rejoin.", "Leave permanently"];
  if (s.op === "invite" && s.code === GAME_CODE()) return ["Replace invitation?", `Code ${s.code} and its link will stop working. Everyone who joined keeps access.`, "Replace invitation"];
  if (s.op === "remove") return [`Remove ${s.oldLabel}?`, `Their account will be blocked from this entire group.${s.lobby ? " This frees their place." : " A seated castle drops out from the next battle and the map is redrawn."}`, "Remove and block"];
  if (s.op === "delete" && s.groupId) return ["Delete group and all wars?", "Every battle, replay, order, army and Hall of fame entry will be permanently deleted for everyone. The invitation will stop working.", "Delete group forever"];
  if (s.lobby || !cfg.planDay) return null;
  if (s.op === "transfer" && s.newLabel === warPerson(s.to) && transferOptions(s.parentSheet).to.includes(s.to) && transferOptions(s.parentSheet).from.includes(s.from))
    return ["Move this castle?", `From ${s.oldLabel} to ${s.newLabel}. The previous account loses access permanently. The new account takes over this castle, army, orders, points and gold.`, "Transfer castle"];
  if (s.op === "expand" && s.seats > n && s.seats <= MAX_LORDS) return [`Expand from ${n} to ${s.seats} seats?`, `The map changes for everyone. Castles move with their defences. Add ${s.seats - n} bots at the average hero level that friends can replace.`, "Expand seats"];
  if (s.op === "restart") return [`Restart this group?`, `Abandon War ${war} without a Hall result. Earlier Hall records and saved battles remain. War ${war + 1} keeps the group, invite and ${seatCap()} seats. Registration waits for you to start it.`, "Abandon and restart"];
  if (s.op === "end") return [`End War ${war} early?`, `Record the top three if there are results. War ${war + 1} keeps the group and invitation. Registration ${+cfg.nextClose ? "closes after 24 hours" : "waits for you"}.`, "End war now"];
  if (s.op === "skip" && TEST_MODE && s.day === cfg.planDay) return [`Fight ${s.day} now?`, "Testing advances this war for every player. Unsealed lords fight with saved or stand-in orders.", "Fight now for everyone"];
  return null;
}
function warConfirmSheet(s) {
  const info = warReviewDetails(s);
  if (!info) return warExpired();
  return warPage(info[0], `<p>${esc(info[1])}</p>
    ${s.op === "delete" ? `<label class="warfield">Type the group ID <b>${esc(s.groupId)}</b><input data-war-field="typed" data-war-input="1" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(s.typed || "")}"></label>` : ""}
    ${warDecision(`<button class="btn wax" id="warconfirm" data-act="warconfirm"${s.saving || DS_BUSY() || (s.op === "delete" && s.typed !== s.groupId) ? " disabled" : ""}>${esc(info[2])}</button>`, s.op === "leave" ? "Keep membership" : "Cancel")}`);
}
async function confirmWarAction() {
  const s = sheet;
  if (!warReviewDetails(s) || DS_BUSY() || s.saving || (s.op === "delete" && s.typed !== s.groupId)) return;
  s.saving = true;
  try {
    const actions = { leave: () => DS.leaveWar(s.groupId), invite: () => DS.newInvite(), remove: () => DS.removeLord(s.from), delete: () => DS.deleteWar(),
      transfer: () => DS.reassignSeat(s.from, s.to, { owner: s.owner, war: s.war }), restart: () => restartGame(s), end: () => DS.endWarNow(),
      expand: () => DS.expandWar(s.seats), skip: () => DS.testSkip() };
    const ok = await actions[s.op]();
    if (sheet !== s || ok === false) return;
    s.saving = false;
    if (["skip","restart","end","leave","delete"].includes(s.op)) sheet = null;
    else if (s.op === "transfer") sheet = s.parentSheet.parentSheet;
    else sheet = s.parentSheet;
  } catch (e) { toast(e.message || "Couldn't finish that action."); }
  finally { s.saving = false; render(false); }
}

function warExpired() {
  return warPage("Review expired", "<p>The group, settings or players have changed. Go back and review the latest details before continuing.</p>", "Nothing was changed here");
}

// A new registration can displace the final bot in a full lobby.
const profileRivals = roster => roster.filter(p => p.uid !== LIVE.uid).slice(0, seatCap() - 1);
// Hero lines stay with the player, even when a bot seat changes hands.
function rosterTaunts(banner, roster) {
  const rivals = new Set(profileRivals(roster).map(p => p.uid));
  const th = Array.isArray(banner?.th) ? banner.th.filter(row => rivals.has(row?.uid)) : [];
  return wProfileTaunts({ ...banner, th });
}
function editHeroLine(lines, uid, line) {
  const next = Array.isArray(lines) ? lines.slice() : [], i = next.findIndex(row => row?.uid === uid);
  if (line) next[i < 0 ? next.length : i] = { uid, line };
  else if (i >= 0) next.splice(i, 1);
  return next;
}
function registrationTaunts(roster, open) {
  // Hero classes stay hidden until registration closes.
  const field = (label, value, uid) => `<label class="warfield">${esc(label)}
    <input data-wp-register="${uid ? "th" : "tc"}" data-uid="${esc(uid || "")}" maxlength="${TAUNT_MAX}" autocomplete="off" placeholder="Use elimination taunt" value="${esc(value)}"></label>`;
  return `<details class="wp-register"${open ? " open" : ""}><summary>Taunts by target</summary>
    <p class="muted">Blank lines use your elimination taunt. You can add more rivals as they join.</p>
    ${field("All castles", cleanTaunt(S.banner?.tc))}
    ${profileRivals(roster).map(p => field("Hero of " + (lordLabel(p) || nameOf(p.uid)), heroTaunt(S.banner, p.uid), p.uid)).join("")}
  </details>`;
}
// Keep edits on the sheet, out of the banner that normal planning autosaves.
const profilePreview = s => bannerTaunt(s.draft, s.uid, s.which, 0, s.target);
function profileStatus(s) {
  if (s.error) return `<div class="wp-effect" role="alert">${esc(s.error)}</div>`;
  const { dayNo, planDay } = liveClock(), saved = s.savedDay === planDay;
  return `<div class="wp-effect${saved ? " saved" : ""}" role="status">
    ${S.locked ? `<span class="wp-glyph">${GLYPHS.padlock}</span>` : ""}
    <b>${saved ? "Saved for" : "From"} Day ${dayNo} · Orders stay ${S.locked ? "sealed" : "open"}</b>
  </div>`;
}
function warProfile(s, mine, roster) {
  const { dayNo, planDay } = liveClock(), sub = `War ${s.war} · Day ${dayNo} of 7`;
  if (s.warn) return warPage("Discard edits?", `<p>Your saved taunts will stay the same.</p>
    ${warDecision('<button class="btn wax" data-act="wpdiscard">Discard edits</button>', "Keep editing", "wpkeep")}`, `War profile · Day ${dayNo} of 7`);
  const current = rosterTaunts(S.banner, roster), initial = JSON.stringify(current);
  if (!s.saving && !warDirty(s) && s.initial !== initial) {
    s.draft = current; s.initial = initial; s.savedDay = null;
  }
  const rivals = profileRivals(roster), targeted = s.tauntTab === "targets";
  const rival = rivals.find(p => p.uid === s.target) || rivals.find(p => heroTaunt(s.draft, p.uid)) || rivals[0];
  s.target = rival?.uid;
  if (targeted && !rival) s.which = "tc";
  s.which ||= "tv";
  const saved = s.savedDay === planDay, disabled = s.saving ? " disabled" : "";
  const line = (key, label, trigger, icon, picker = "") => {
    const value = key === "th" ? s.draft.th.find(row => row.uid === s.target)?.line || "" : s.draft[key];
    return `<div class="wp-line${s.which === key ? " chosen" : ""}">
    <label for="wp-${key}"><span class="wp-glyph">${GLYPHS[icon]}</span>
      <span class="wp-desc"><b>${label}</b><small>${trigger}</small></span>
      <small class="wp-count">${value.length} / ${TAUNT_MAX}</small>
    </label>
    ${picker}
    <div class="wp-field">
      <textarea id="wp-${key}" data-war-input="1" data-war-field="${key}"${key === "th" ? ` data-uid="${esc(s.target)}"` : ""} maxlength="${TAUNT_MAX}" rows="1" autocomplete="off" enterkeyhint="done" placeholder="${targeted ? esc(cleanTaunt(s.draft.te) || "Use elimination taunt") : "Default taunt"}"${disabled}>${esc(value)}</textarea>
      <button class="wp-clear" aria-label="Clear ${label}" data-act="wpclear" data-v="${key}"${value ? "" : " hidden"}${disabled}>×</button>
    </div>
  </div>`;
  };
  const picker = () => {
    const cls = rival.state?.cls, color = teamColour(rival.uid);
    const portrait = CLASSES[cls] ? spriteURL("c-" + cls, color) : bannerURL(rival.state?.banner || defaultBanner(), color, 32, 42);
    return `<div class="wp-rival"><img alt="" src="${portrait}">
      <select id="wp-target" aria-label="Choose an enemy hero" data-act="warfield" data-war-field="target"${disabled}>
        ${rivals.map(p => {
          const name = lordLabel(p) || nameOf(p.uid), hero = CLASSES[p.state?.cls]?.name;
          const label = name + (hero ? " · " + hero : "");
          return `<option value="${esc(p.uid)}" data-name="${esc(label)}"${p.uid === s.target ? " selected" : ""}>${heroTaunt(s.draft, p.uid) ? "✓ " : ""}${esc(label)}</option>`;
        }).join("")}
      </select></div>`;
  };
  return warPage("War profile", `
    <div class="wp-person">
      <img alt="" src="${bannerURL(S.banner, MY_COLOR, 40, 54)}">
      <span><b>${esc(lordLabel(mine))}</b><small>${esc(CLASSES[S.cls].name)} · ${esc(TEAM_COLOR_NAMES[MY_COLOR])} army</small></span>
      ${canBanner() ? `<button class="btn small wood" data-act="warbanner"${disabled}>Edit banner</button>` : ""}
    </div>
    <div class="wp-stage" style="--team:${MY_COLOR};--wp-map:url('${esc(MAP_ART.src)}')">
      <div class="vbubble" data-noglyph>${esc(profilePreview(s))}</div>
      <img class="wp-hero" src="${spriteURL("c-" + S.cls, MY_COLOR)}" alt="">
    </div>
    <div class="tabs" role="group" aria-label="Battle taunts">
      <button data-act="wptab" data-v="defaults" class="${targeted ? "" : "on"}" aria-pressed="${!targeted}"${disabled}>Defaults</button>
      <button data-act="wptab" data-v="targets" class="${targeted ? "on" : ""}" aria-pressed="${targeted}"${disabled}>By target</button>
    </div>
    ${targeted ? `
      ${line("tc", "All castles", "When you raze any castle", "castle")}
      ${rival ? line("th", "Enemy hero", "When you slay this hero", "target", picker()) : '<p class="muted">Hero taunts unlock when a rival joins.</p>'}
      <p class="muted wp-blank">Blank lines use your elimination taunt.</p>` : `
      ${line("tv", "Victory", "When you win a battle or the war", "crown")}
      ${line("te", "Elimination", "When you slay a hero or raze a castle", "swords")}
      <p class="muted wp-blank">Leave a field blank to use a default taunt.</p>`}
    ${profileStatus(s)}
    <div class="decision-footer"><button class="btn wax" data-act="wpsave"${saved || s.saving ? " disabled" : ""}>${s.saving ? "Saving…" : saved ? "Taunts saved" : "Save taunts"}</button></div>`, sub);
}
// Update in place so typing and live redraws never move the caret.
function updateTauntPreview(s, el) {
  const paper = document.getElementById("paper"), line = el.closest(".wp-line");
  s.which = el.dataset.warField;
  if (s.which === "th") {
    const option = paper.querySelector("#wp-target").selectedOptions[0];
    option.textContent = (cleanTaunt(el.value) ? "✓ " : "") + option.dataset.name;
  }
  paper.querySelector(".wp-stage .vbubble").textContent = profilePreview(s);
  for (const row of paper.querySelectorAll(".wp-line")) row.classList.toggle("chosen", row === line);
  line.querySelector(".wp-count").textContent = `${el.value.length} / ${TAUNT_MAX}`;
  line.querySelector(".wp-clear").hidden = !el.value;
  if (s.error || (s.savedDay && warDirty(s))) {
    s.error = ""; s.savedDay = null;
    paper.querySelector(".wp-effect").outerHTML = profileStatus(s);
    const button = paper.querySelector('[data-act="wpsave"]');
    button.disabled = false; button.textContent = "Save taunts";
  }
}
async function submitWarTaunts() {
  const s = sheet;
  if (!warPanelValid(s) || s.page !== "identity" || !isLive() || s.saving || !s.draft) return;
  document.activeElement?.blur();
  const lines = rosterTaunts(s.draft, warSeats().roster), day = liveClock().planDay;
  s.saving = true; s.error = "";
  try {
    await saveWarTaunts(lines);
    s.draft = lines; s.initial = JSON.stringify(lines); s.savedDay = day;
  } catch (e) {
    s.error = e.message || "Couldn't save your taunts. Please try again.";
  } finally {
    s.saving = false;
    if (sheet === s) {
      renderSheet();
      document.querySelector("#paper .wp-effect")?.scrollIntoView({ block: "nearest" });
    }
  }
}

async function previewWarInvite() {
  const s = sheet;
  if (!warPanelValid(s) || s.page !== "join" || s.loading) return;
  s.loading = true; s.error = ""; const link = s.link;
  try {
    const inv = await DS.previewInvite(link);
    if (sheet === s && link === s.link) openWarPanel("join", { invitation: inv, link });
  } catch (e) { if (link === s.link) s.error = e.message; }
  finally { s.loading = false; if (sheet === s) render(); }
}
function warJoinSheet(s) {
  const i = s.invitation;
  if (!i) return warPage("Join a war", `<label class="warfield">War code or invite link<input id="warlink" data-war-input="1" data-war-field="link" autocomplete="off" placeholder="ABCD-EFGH or invite link" value="${esc(s.link || "")}"></label>
    ${s.loading ? '<p role="status">Checking invitation…</p>' : s.error ? `<p class="tip">${esc(s.error)}</p>` : ""}<button class="btn wax" data-act="warjoin"${s.loading ? " disabled" : ""}>Preview invitation</button>`, "Check the group before joining");
  const invTitle = i.name ? `${i.name}${i.frontName ? ` · ${i.frontName}` : ""}` : `${i.host}’s group`;
  return warPage("Review invitation", `<h3>${esc(invTitle)} · War ${i.war}</h3><p>${i.lobby ? (i.lobbyEnds ? `Registration closes ${esc(warDate(i.lobbyEnds))} local` : "The host starts the war manually") : "Registration has closed"}. ${i.autoStart ? warBattleRule(i) : `Battles at ${hourLabel(i.lockHour)} ${esc(i.tz)}.`}</p>
    <p>${i.people} player${i.people === 1 ? "" : "s"} · ${i.bots} bot${i.bots === 1 ? "" : "s"} · ${i.capacity} seats</p>
    <p>${i.lobby ? i.free ? "Register after joining. Bots give way to players." : "No places left. Ask the host about opening more seats." : [i.bots ? "You can replace a bot for this war." : "", i.free ? "You can wait for the next war." : "Next registration is full.", "Returning players can ask the host to recover a castle."].join(" ")}</p>
    ${warDecision(`<button class="btn wax" data-act="waraccept">${i.member ? "Open group" : "Join group"}</button>`)}`, "Opening the group changes which war is on this phone");
}
function warPanelSheet() {
  const s = sheet;
  if (!warPanelValid(s)) return warExpired();
  if (s.page === "join") return warJoinSheet(s);
  if (s.page === "create" || s.page === "schedule" || s.page === "front") return warSetup(s);
  if (s.page === "switch") {
    const w = (DS.wars || []).find(x => x.id === s.target);
    if (!w) return warExpired();
    const swTitle = w.name ? `${w.name}${w.frontName ? ` · ${w.frontName}` : ""}` : (w.isHost ? "Your group" : w.host + "’s group");
    return warPage("Switch group?", `<h3>${esc(swTitle)} · War ${w.war}</h3><p>${esc(w.status)} · ${w.isHost ? "Host" : "Player"}</p>
      <p>This opens the group on this device. Your other wars continue.</p>${s.saving ? '<p role="status">Opening group…</p>' : ""}${warDecision(`<button class="btn wax" data-act="warswitch" data-v="${esc(w.id)}"${s.saving || DS_BUSY() ? " disabled" : ""}>${s.saving ? "Opening…" : "Open group"}</button>`)}`, `Group ${esc(w.id)}`);
  }
  if (s.page === "confirm") return warConfirmSheet(s);
  const c = LIVE.config, seats = warSeats(), { lobby, bots } = seats, mine = LIVE.players[LIVE.uid];
  if (s.page === "start") return warStart(s, seats);
  if (s.page === "players") return warPlayers(s, seats);
  if (s.page === "transfer") return warTransfer(s);
  if (s.page === "recover") return warPage("Recover your castle", `<p>Ask the host to open Host controls → Support → Recover a castle. Confirm who you are and share this account code privately.</p><h3>${esc(warAccount(LIVE.uid))}</h3><p>You don't need a free seat. Keep this account unseated until the transfer finishes.</p>`);
  if (s.page === "claim") {
    if (!bots.some(b => b.uid === s.claimbot)) return warExpired();
    return warPage("Take a bot seat", `<p>Keep the bot’s location. Start with a fresh army and zero points, at the war’s average hero level and gold earned so far.</p>
      ${nameForm("Both names are shown to players and lock when you join.", false)}
      ${warSelect("claimcls","Hero",(typeof enabledClasses === "function" ? enabledClasses() : Object.keys(CLASSES)).map(k=>[k,CLASSES[k].name]),s.claimcls || "warrior")}
      ${warSelect("claimbot","Replace bot",bots.map(p=>[p.uid,nameOf(p.uid)]),s.claimbot)}
      ${warDecision(`<button class="btn wax" data-act="claimbot"${DS_BUSY() ? " disabled" : ""}>Take over bot seat</button>`)}`);
  }
  if (s.page === "queue") return warPage("Next war", mine && !mine.pending ? `<p>You’re signed up for the next registration.</p>${nameForm("Names lock when that war starts.")}` : `<p>${seats.free ? "Sign up for the next war. You’ll choose your hero during registration." : "All places are taken."}</p>${warDecision(`<button class="btn wax" data-act="joingame"${seats.free ? "" : " disabled"}>Wait for next war</button>`)}`);
  if (s.page === "identity") {
    if (isLive()) return warProfile(s, mine, seats.roster);
    const st = mine?.state || {};
    return warPage("War profile", `<h3>${esc(lordLabel(mine))}</h3><p>${esc(CLASSES[st.cls]?.name || "Hero")} · ${esc(TEAM_COLOR_NAMES[teamColour(LIVE.uid)] || "")} army</p>
      ${lobby ? '<button class="btn wood" data-act="lobbyedit">Edit registration</button>' : '<p>Open your battle plans to edit your taunts in War profile.</p><button class="btn wood" data-act="playgo">Open battle plans</button>'}`);
  }
  if (s.page === "invite") return warPage("Invite friends", `<p>${warSeatLabel(seats)}</p>
    <p>${lobby ? seats.free ? "Your friends sign in, then choose Register. Bots step aside for players." : "All places are taken. Ask the host to increase the seat limit." : `${bots.length ? "New players can take a bot seat. " : ""}${seats.free ? "Friends can wait for the next war." : "Next registration is full."} Account recovery remains available.`}</p>
    ${GAME_CODE() ? `<h3>War code · ${esc(GAME_CODE())}</h3><button class="btn wood" data-act="copycode">Copy war code</button>` : ""}
    <button class="btn wood" data-act="copyinvite">Copy invite link</button>
    ${warHost() && window.DS ? warRow("invite", "Replace invitation", "Revokes the old link", "Review", "warreview") : ""}`);
  if (s.page === "groupsettings") {
    const host = warHost(), dirty = warDirty(s);
    const gName = c.name || (host ? "Your group" : hostLabel() + "’s group");
    return warPage("Group settings", `
      <p class="muted">Shared across all battlefronts in <b>${esc(gName)}</b>.</p>
      ${host ? `<div class="sec">
        <label class="warfield">Group name<input id="groupname" type="text" maxlength="32" data-war-input="1" placeholder="e.g. The Boys War" value="${esc(s.draft?.name ?? c.name ?? "")}" data-war-field="name"></label>
        <div class="row"><button id="warsavebtn" class="btn wax small" data-act="groupsave"${s.saving || !dirty ? " disabled" : ""}>${s.saving ? "Saving…" : "Save group name"}</button></div>
      </div>` : ""}
      <div class="sec">
        ${warRow("invite", "Invite friends", GAME_CODE() ? `War code · ${GAME_CODE()}` : "Copy group invite link", "Open")}
        ${warRow("hall", "Hall of fame", `${c.hall?.length || 0} recorded wars`, "View", "open")}
      </div>
      <div class="sec">
        ${host && window.DS ? warRow("delete", "Delete group and all wars", "Permanent for everyone", "Review", "warreview")
          : !host && window.DS ? warRow("leave", "Leave this group", "Permanent for this account", "Review", "warreview") : ""}
      </div>`, `${esc(gName)} · Group settings`);
  }
  if (s.page === "host") return warPage("War settings", `<div class="sec">
    ${warRow("schedule", lobby ? "Battlefront name & war setup" : "Battlefront name & schedule", `${c.frontName ? esc(c.frontName) + " · " : ""}${hourLabel(c.lockHour)} · ${c.tz}`, "Edit")}
    ${warRow("players", "Players & seats", warSeatLabel(seats), "Manage")}
    ${warRow("groupsettings", "Group settings", `${c.name ? esc(c.name) + " · " : ""}Name, invite & delete group`, "Open")}</div>
    <div class="warlinks">
    ${lobby ? warLink("start", "Review start") : ""}
    ${warLink("invite", "Invite friends")}</div>
    <div class="sec">
    ${warRow("support", "Support", lobby ? "Balance report" : "Account recovery and battle status", "View")}
    ${window.DS ? warRow("life", "More", lobby ? "Delete this group" : "Restart, end early or delete", "View") : ""}</div>`);
  if (s.page === "support") {
    const pending = !lobby && battlePending();
    return warPage("Support", `<div class="warlinks">
      ${!lobby && window.DS ? warLink("transfer", "Recover a castle") : ""}
      ${warLink("balance", "Balance report", "open")}</div>
      ${!lobby ? `<div class="sec"><h3>Battle status</h3>${pending ? `<p>War ${s.war} · ${esc(pending)} is unresolved.</p><button class="btn wood" data-act="dsresolve" data-v="${esc(pending)}">Resolve now</button>` : "<p>No pending battle.</p>"}</div>
      ${window.DS && TEST_MODE && c.planDay && !pending ? warRow("skip", "Advance for testing", `Fight ${c.planDay} for everyone`, "Review", "warreview") : ""}` : ""}`);
  }
  if (s.page === "life") return warPage("More", `<div class="warlinks">
    ${!lobby && c.planDay ? warRow("restart", "Restart this group", `Abandon scoring for War ${s.war}`, "Review", "warreview") + warRow("end", "End early", "Record results so far", "Review", "warreview") : ""}
    ${warRow("delete", "Delete group and all wars", "Permanent for everyone", "Review", "warreview")}</div>`);
  if (s.page === "history") {
    const battles = Object.entries(LIVE.battles).filter(([,b]) => (b.war || 1) === s.war && b.results?.length).sort(([a],[b])=>a < b ? 1 : -1);
    return warPage("History", `<div class="warlinks">
      ${isLive() ? warLink("board", "Standings", "open") : ""}
      ${battles.map(([day,b])=>warRow(day, `Day ${b.day}`, day, "Report", "warreport")).join("") || "<p>No battles recorded for this war yet.</p>"}
      ${LIVE.prevWar ? warRow("warend", `War ${LIVE.prevWar.war} results`, Object.values(LIVE.prevWar.battles || {}).some(b => b && b.inputs) ? "Ceremony and highlights" : "Final results and prizes", "View", "open") : ""}
      ${warRow("hall", "Hall of fame", `${c.hall?.length || 0} recorded wars`, "View", "open")}</div><p class="muted">Recent reports cover the last ten days. The Hall keeps up to 50 scored wars.</p>`);
  }
  return warExpired();
}
// ----- the hosted game: signing in, the account line and host tools (window.DS is js/net/backend-firebase.js) -----
function signInSheet() {
  const d = window.DS;
  if (d.available === null) return head(null, "Friends Game", "Connecting…") + `<div class="body"><p class="muted">Reaching the game. If this takes more than a few seconds, check your connection.</p><div class="row"><button class="btn" data-act="menuback">← Back</button></div></div>`;
  if (d.available === false) return head(null, "Friends Game", "Not available here") + `<div class="body"><p>${esc(d.error || "The friends game isn't set up on this copy of the page. You can still practise against bots.")}</p><div class="row"><button class="btn" data-act="menuback">← Back</button></div></div>`;
  return head(null, "Friends Game", "Sign in to play") + `<div class="body">
    <p>Sign in once on this device and you'll stay signed in. It's only used to know which castle is yours.</p>
    ${d.inAppBrowser && d.inAppBrowser() ? `<p class="tip">You've opened this inside another app, where Google sign-in doesn't work. Tap the ⋮ or share button and choose <b>Open in Chrome</b> (or Safari), or sign in with email and password below.</p>` : ""}
    ${d.busy ? `<p role="status">${d.busy === "google" ? "Opening Google…" : d.busy === "pass" ? "Signing in…" : "Sending…"}</p>` : ""}
    <div class="row"><button class="btn wax big" data-act="dsgoogle" ${d.busy ? "disabled" : ""}>Continue with Google</button></div>
    <div class="sec"><h3>Or sign in with email &amp; password</h3>
      <label class="inline">Email<input id="dsemail" type="email" inputmode="email" autocomplete="email" placeholder="you@example.com" value="${esc(d.emailDraft || "")}"></label>
      <label class="inline">Password<input id="dspass" type="password" autocomplete="current-password" placeholder="At least 6 characters" value="${esc(d.passDraft || "")}"></label>
      <div class="row"><button class="btn wood" data-act="dspass" ${d.busy ? "disabled" : ""}>Sign in / Create account</button></div>
      <div class="row"><button class="btn small" data-act="dsreset" ${d.busy ? "disabled" : ""}>Reset password</button><button class="btn small" data-act="dsemail" ${d.busy ? "disabled" : ""}>Email me a link instead</button></div>
      <p class="muted">New here? Just enter your email and choose a password — your account is created right away, with no email wait.</p></div>
    ${d.note ? `<p class="tip">${esc(d.note)}</p>` : ""}${d.error ? `<p class="tip">${esc(d.error)}</p>` : ""}
    <div class="row"><button class="btn small" data-act="menuback">← Back</button></div></div>`;
}
function installSheet() { // how to put the game on the home screen
  const ios = typeof PWA !== "undefined" && PWA.isIOS();
  return head(null, "Install Daily Siege", "Play it like an app") + `<div class="body">
    <p>Added to your Home Screen, the game opens full-screen, starts instantly and can send battle alerts.</p>
    ${ios ? `<ol><li>Open this page in <b>Safari</b> (not inside another app).</li><li>Tap the <b>Share</b> button (the square with an arrow).</li><li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li><li>Open <b>Daily Siege</b> from your Home Screen and sign in there.</li></ol><p class="muted">On iPhone the Home Screen app keeps its own sign-in. Signing in with Google is the simplest there; an emailed link opens in Safari instead.</p>`
      : `<ol><li>If this page opened inside another app (a bar with an ✕ at the top), tap <b>⋮</b> and choose <b>Open in Chrome</b> first.</li><li>In Chrome, tap the menu <b>⋮</b> at the top right.</li><li>Choose <b>Add to Home screen</b>, then <b>Install</b>.</li><li>Open <b>Daily Siege</b> from your Home Screen. You stay signed in.</li></ol>`}
    <div class="row"><button class="btn small" data-act="menuback">← Back</button></div></div>`;
}
function warGroupsData() {
  const wars = [...(window.DS?.wars || [])], current = warGroupId();
  if (LIVE.config) {
    const cid = current || "";
    const i = cid ? wars.findIndex(w => w.id === cid) : -1;
    if (i !== -1) wars.splice(i, 1);
    wars.unshift({
      id: cid,
      name: LIVE.config.name || "",
      frontName: LIVE.config.frontName || "",
      groupKey: LIVE.config.groupKey || cid || "__cur__",
      modeId: LIVE.config.modeId || "classic",
      host: hostLabel(),
      isHost: warHost(),
      war: LIVE.config.war || 1,
      status: lobbyOpen(LIVE.config) ? "Registration" : `Day ${liveClock().dayNo} of 7`
    });
  }
  const byGroup = new Map();
  wars.forEach(w => {
    const gk = w.groupKey || w.id;
    if (!byGroup.has(gk)) byGroup.set(gk, []);
    byGroup.get(gk).push(w);
  });
  return [...byGroup.entries()].map(([key, fronts]) => {
    const lead = fronts.find(w => w.name) || fronts[0];
    const title = lead.name || (lead.isHost ? "Your group" : lead.host + "’s group");
    const curFront = fronts.find(w => w.id === current);
    return {
      key,
      title,
      isCurrent: !!curFront,
      isHost: fronts.some(w => w.isHost),
      leadId: (curFront || fronts[0]).id,
      fronts
    };
  }).sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent));
}
function warsSheet() {
  if (!(LIVE.db && LIVE.uid) && window.DS) return signInSheet();
  if (sheet?.type === "wars" && !sheet.refreshed && window.DS?.listWars) { sheet.refreshed = true; DS.listWars(); }
  const groups = warGroupsData(), modeShort = id => (typeof modeDef === "function" ? modeDef(id).short : "Classic");
  const rows = groups.map(g => {
    const single = g.fronts.length === 1 ? g.fronts[0] : null;
    const detail = single
      ? `${g.isCurrent ? "Current · " : ""}${single.status} · ${g.isHost ? "Host" : "Player"}${single.modeId && single.modeId !== "classic" ? " · " + modeShort(single.modeId) : ""}`
      : `${g.isCurrent ? "Current · " : ""}${g.fronts.length} battlefronts · ${g.isHost ? "Host" : "Player"}`;
    return warRow(g.key, g.title, detail, "Open", "wargroup");
  });
  return warPage("War groups", `<div class="sec">${rows.join("") || "<p>No groups yet.</p>"}</div>
    <div class="sec">${warChoices()}</div>`, "Select a war group to view its battlefronts");
}
function battlefrontsSheet() {
  if (!(LIVE.db && LIVE.uid) && window.DS) return signInSheet();
  if (sheet?.type === "battlefronts" && !sheet.refreshed && window.DS?.listWars) { sheet.refreshed = true; DS.listWars(); }
  const groups = warGroupsData();
  if (!groups.length) return warsSheet();
  const current = warGroupId(), modeShort = id => (typeof modeDef === "function" ? modeDef(id).short : "Classic");
  const g = (sheet?.groupKey && groups.find(x => x.key === sheet.groupKey)) || groups.find(x => x.isCurrent) || groups[0];
  const busy = DS_BUSY() ? " disabled" : "";
  const frontsHTML = g.fronts.map(w => {
    const isCur = w.id === current;
    const fTitle = `${w.frontName || modeShort(w.modeId)} · War ${w.war}`;
    const fSub = `${isCur ? "Current · " : ""}${modeShort(w.modeId)} · ${w.status} · ${w.isHost ? "Host" : "Player"}`;
    return `<div class="bf-front${isCur ? " cur" : ""}">
      <div class="bf-front-info"><b>${esc(fTitle)}</b><small>${esc(fSub)}</small></div>
      <div class="bf-front-acts">
        <button class="btn small wood bf-gear" data-act="warfrontset" data-v="${esc(w.id)}" aria-label="Settings · ${esc(fTitle)}" title="War settings"${busy}>⚙</button>
        <button class="btn small ${isCur ? "wood" : "wax"}" data-act="warselect" data-v="${esc(w.id)}"${busy}>${isCur ? "Continue" : "Play"}</button>
      </div>
    </div>`;
  }).join("");
  const addFront = g.isHost && window.DS?.addBattlefront
    ? `<button class="btn wood bf-add" data-act="waraddfront" data-v="${esc(g.leadId)}"${busy}>+ Add parallel battlefront</button>` : "";
  const groupLevel = `<div class="sec"><h3>Group level</h3><div class="warlinks">
    ${warRow(g.leadId, "Group settings", g.isHost ? "Group name, invite & delete group" : "Invite link & leave group", "Open", "wargroupset")}
    <button class="btn warlink" data-act="wargroupact" data-v="invite" data-k="${esc(g.leadId)}"${busy}>Invite friends</button>
    <button class="btn warlink" data-act="wargroupact" data-v="hall" data-k="${esc(g.leadId)}"${busy}>Hall of fame</button>
  </div></div>`;
  const switchGrp = sheet?.parentSheet?.type !== "wars"
    ? `<div class="sec"><button class="btn warlink" data-act="open" data-v="wars">Switch war group</button></div>` : "";
  return warPage(g.title, `${DS_BUSY() === "switch" ? '<p role="status">Switching battlefront…</p>' : ""}
    <div class="sec"><h3>Battlefronts</h3><div class="bf-list">${frontsHTML}</div>${addFront}</div>
    ${groupLevel}${switchGrp}`, `${g.fronts.length} battlefront${g.fronts.length === 1 ? "" : "s"} · ${g.isHost ? "Host" : "Player"}`);
}
async function saveConfig(patch, msg) {
  const next = Object.assign({}, LIVE.config, patch); Object.keys(next).forEach(k => { if (next[k] === undefined || next[k] === null) delete next[k]; });
  try { await LIVE.db.doc("game/config").set(next); LIVE.config = next; toast(msg || "Settings saved."); liveChanged(); }
  catch (e) { console.warn(e); toast("Couldn't save settings (" + ((e && (e.code || e.message)) || "error") + "). Reload the page and try again."); }
}

// The host's Battle check: after Resolve now finds nothing to fight, what this phone and the server each see, so a missing battle can be explained
function bcheckSheet() {
  const r = (window.DS && DS.lastCheck) || {}, d = r.diag || {}, ck = isLive() ? liveClock() : null, cfg = LIVE.config || {};
  const phone = ck ? { "Phone's day": `${ck.planDay} (day ${ck.dayNo} of 7)`, "Server's day (as the phone sees it)": cfg.planDay || "none", "Testing skips": cfg.testSkew || 0, "Battles on the phone": Object.keys(LIVE.battles || {}).sort().join(", ") || "none" } : { Phone: "not in a live war" };
  const srv = d.error ? { Error: d.error } : { "Server's day": d.planDay, "War": d.war, "First day": d.startDate, "Week starts": d.week, "Battle time": d.lockAt, "Time zone": d.tz, "Testing skips": d.testSkew, "Lords counted": d.counted ? Object.entries(d.counted).map(([k, v]) => `${k}: ${v}`).join(" · ") : "", "Battles saved": (d.battles || []).join(" · ") || "none", "Seats": `${d.maxPlayers || "?"}${d.capFrom ? ` (from ${d.capFrom}; before that ${d.capPrev || "?"})` : ""}` };
  const rows = o => Object.entries(o).map(([k, v]) => `<div class="bcrow"><b>${esc(k)}</b><span>${esc(String(v ?? ""))}</span></div>`).join("");
  const text = JSON.stringify({ note: r.note, days: r.days, phone, server: d }, null, 1); window.__bcheck = text;
  return head(null, "Battle check", "What your phone and the server each see") + `<div class="body">
    <p>${r.note ? esc(r.note) : "Nothing was due to fight."}</p>
    <div class="sec"><h3>This phone</h3>${rows(phone)}</div>
    <div class="sec"><h3>The server</h3>${rows(srv)}${(d.players || []).length ? `<details><summary>Lords (${d.players.length})</summary><ul class="bclist">${d.players.map(x => `<li>${esc(x)}</li>`).join("")}</ul></details>` : ""}</div>
    <p class="muted">Send a screenshot of this screen, or tap Copy and paste it, so the problem can be found.</p>
    <div class="row"><button class="btn wax" data-act="bcopy">Copy</button><button class="btn" data-act="close">Close</button></div></div>`;
}

// the screen shown once registration closes: every lord in the war and the hero they brought
function lineupSheet() {
  if (!isLive() || !LIVE.config) return head(null, "The war begins", "") + `<div class="body"><div class="row" style="justify-content:center"><button class="btn wax" data-act="close">Close</button></div></div>`;
  const ck = liveClock(), roster = rosterFor(ck.week);
  const rows = roster.map(p => { const cls = p.state && p.state.cls && CLASSES[p.state.cls], me = p.uid === LIVE.uid, col = teamColour(p.uid);
    return `<div class="lcard${me ? " me" : ""}" style="--c:${col}">${cls ? `<img class="lhero" alt="" width="36" height="36" src="${spriteURL("c-" + p.state.cls)}">` : `<span></span>`}<img class="lban" alt="" src="${bannerURL((p.state && p.state.banner) || defaultBanner(), col, 40, 54)}"><div class="lcard-info"><div class="lcard-nm"><b>${esc(me ? (MY_NAME === "You" ? "You" : MY_NAME) : nameOf(p.uid))}</b>${me ? `<span class="chip ok">You</span>` : ""}</div><small>${cls ? esc(cls.name) + " hero" : "Hero unknown"}</small></div><span></span></div>`; }).join("");
  return head(null, "The war begins", "Every lord and the hero they bring") + `<div class="body"><p class="muted">Registration is closed. These are the heroes marching into the war. Day 1 planning is open: set up your castle and seal your orders.</p><div class="lcards">${rows}</div><div class="row" style="justify-content:center"><button class="btn wax" data-act="close">To battle plans</button></div></div>`;
}

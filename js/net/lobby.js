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
  db.doc("game/config").onSnapshot(s => { if (WAR_VIEW) { WAR_VIEW.cfg = s.exists ? s.data() : null; return; } if (PREVIEW) { PREVIEW.keep.config = s.exists ? s.data() : null; PREVIEW.keep.configLoaded = true; return; } LIVE.config = s.exists ? s.data() : null; LIVE.configLoaded = true; liveChanged(); }, () => { LIVE.configLoaded = true; render(); });
  db.collection("players").onSnapshot(q => { const pl = {}; q.docs.forEach(d => { pl[d.id] = d.data(); }); if (PREVIEW) { PREVIEW.keep.players = pl; PREVIEW.keep.playersLoaded = true; return; } LIVE.players = pl; LIVE.playersLoaded = true; refreshNames(); liveChanged(); }, () => render());
  db.collection("battles").onSnapshot(q => { const bt = {}; q.docs.forEach(d => { bt[d.id] = d.data(); }); if (WAR_VIEW) { WAR_VIEW.battles = withLocalBattles(bt); return; } if (PREVIEW) { PREVIEW.keep.battles = bt; return; } LIVE.battles = withLocalBattles(bt); liveChanged(); }, () => {});
  clearInterval(liveTimer); liveTimer = setInterval(() => { if (isLive() || inLobby() || LIVE.wasLobby) liveChanged(); }, 30000);
}
async function createGame(lockHour, closeHours, publicAlliances, extra) {
  const ex = extra || {};
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", cfg = { tz, lockHour, lobby: true, lobbyEnds: closeHours ? Date.now() + closeHours * 36e5 : null, createdAt: Date.now(), host: LIVE.uid, publicAlliances: !!publicAlliances, autoStart: !!ex.autoStart, autoStartGapH: Math.max(4, Math.min(8, +(ex.autoStartGapH || 6))), allowPaladin: !!ex.allowPaladin, allowNecromancer: !!ex.allowNecromancer };
  try { await LIVE.db.doc("game/config").set(cfg); LIVE.config = cfg; await joinGame(); }
  catch (e) { console.warn(e); toast("Couldn't start the game" + (e && (e.code || e.message) ? " (" + (e.code || e.message) + ")" : "") + ". Reload the page and try again."); }
}
async function restartGame() {
  const c = LIVE.config, next = { tz: c.tz, lockHour: c.lockHour, lobby: true, lobbyEnds: null, createdAt: Date.now(), host: c.host || LIVE.uid, publicAlliances: !!c.publicAlliances, autoStart: !!c.autoStart, autoStartGapH: Math.max(4, Math.min(8, +(c.autoStartGapH || 6))), allowPaladin: !!c.allowPaladin, allowNecromancer: !!c.allowNecromancer };
  try { await LIVE.db.doc("game/config").set(next); LIVE.config = next;
    // everyone already signed up is registered for the new war, with a fresh army but their hero and banner kept
    const ck = liveClock();
    for (const [uid, p] of Object.entries(LIVE.players)) { if (p.left) continue; const old = p.state || {}, st = Object.assign(freshLiveState(ck), { cls: old.cls || "warrior", banner: old.banner || defaultBanner(), ob: 0, lobbyPrep: true }), doc = { fromWeek: "0000-00-00", joinedAt: p.joinedAt || Date.now(), nick: p.nick || "", real: p.real || "", state: st, plans: {} }; if (p.pending) doc.pending = true;
      try { await LIVE.db.doc("players/" + uid).set(doc); LIVE.players[uid] = doc; } catch (e) { console.warn(e); } }
    LIVE_S = null; S = null; LIVE.stateLoaded = false; sheet = null; toast("A new war is gathering. Registration is open."); setMode("friends"); }
  catch (e) { console.warn(e); toast("Couldn't restart the game (" + ((e && (e.code || e.message)) || "error") + ")."); }
}
async function joinGame() {
  const ck = liveClock(), lob = lobbyOpen(LIVE.config), fromWeek = lob ? "0000-00-00" : addDays(ck.week, 7);
  const st = freshLiveState(ck); if (lob) st.lobbyPrep = true;
  { const used = new Set(Object.values(teamColours())); st.banner = Object.assign(defaultBanner(), { c1: SEAT_COLORS.find(c => !used.has(c)) || null }); }
  const doc = { fromWeek, joinedAt: Date.now(), state: st, plans: {} }; if (lob) doc.pending = true; // not registered until they tap Register at the end of the form
  try { await myWrite(r => r.set(doc));
    LIVE.players[LIVE.uid] = doc;
    toast(lob ? "Welcome, m'lord. A quick tour, then set up your lord and register." : "You're signed up for next week's war."); LIVE_S = null; S = null; LIVE.stateLoaded = false; setMode("friends"); if (lob && S && S.ob === 1) sheet = { type: "guide", pg: 0 }; render(); }
  catch (e) { toast(e && e.code === "invalid_argument" ? "You can watch but not join. Ask the host to add you as an Editor." : "Couldn't join just now. Try again."); }
}
const hrsLabel = m => m >= 1440 ? `${Math.floor(m / 1440)}d ${Math.floor(m % 1440 / 60)}h` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
function syncLobby() {
  if (WAR_VIEW) return; // a finished war's battle is on screen
  if (PREVIEW) setTimeout(renderPvBar);
  const el = document.getElementById("lobby");
  if (inLobby()) { if (!S || !S.lobbyPrep) enterLive(); LIVE.wasLobby = true; renderLobby(); return; }
  if (el) el.remove();
  if (LIVE.wasLobby) { LIVE.wasLobby = false;
    if (isLive() && S && S.lobbyPrep) { rollover(); refreshLiveWorld(); sanitizePlace(); ensureDaySnap(true); home(); queueSave(true); sheet = { type: "lineup" }; render(); toast("Registration is closed. The war begins: Day 1 planning is open!"); } }
}
function hostUid() { const c = LIVE.config || {}; if (c.host) return c.host; const l = lobbyLords()[0]; return l ? l[0] : null; }
function hostLabel() { const h = hostUid(); return !h ? "your host" : h === LIVE.uid ? "you" : nameOf(h); }
function closesText(cfg) { const left = cfg.lobbyEnds ? Math.max(0, Math.ceil((cfg.lobbyEnds - Date.now()) / 60000)) : null;
  return left === null ? "Registration closes when the host locks in the war." : left > 0 ? `Registration closes in <b>${hrsLabel(left)}</b>` : "Registration is closing…"; }
function lordCards(withSeats, botCtl) { // banner and name for every registered lord; rivals' heroes stay hidden until the war begins. botCtl (the host, in the Muster Hall): a + on each empty seat and a − on each bot
  const reg = lobbyLords(), TC = teamColours(), open = Math.max(0, seatCap() - reg.length), h = hostUid(), off = DS_BUSY() ? " disabled" : "";
  const camp = Object.fromEntries(campaignStandings().map(r => [r.pid, r.pts])), king = campaignKing();
  return `<div class="lcards">${reg.map(([uid, pl], i) => { const isMe = uid === LIVE.uid, st = isMe && S ? S : pl.state || {}, cls = isMe && st.cls && CLASSES[st.cls];
    const third = botCtl && pl.bot ? `<button class="btn small" data-act="dsbots" data-v="rm:${esc(uid)}" aria-label="Remove ${esc(nameOf(uid))}"${off}>\u2212 Bot</button>` : cls ? `<img class="lhero" alt="" src="${spriteURL("c-" + st.cls)}">` : `<span class="hidhero" aria-hidden="true">?</span>`;
    const wins = warWins()[uid] || 0, cpts = camp[uid] || 0;
    return `<div class="lcard${isMe ? " me" : ""}"><img class="lban" alt="" src="${bannerURL(st.banner || defaultBanner(), TC[uid] || SEAT_COLORS[i], 40, 54)}"><span><b>${esc(isMe ? (MY_NAME === "You" ? "You" : MY_NAME + " \u00b7 you") : nameOf(uid))}${uid === king ? `<span class="lordtag king" title="Overall leader across wars">KING</span>` : ""}${wins ? warCrownHTML(wins) : ""}</b><small>${uid === h ? "Host \u00b7 " : ""}${pl.bot ? "Bot \u00b7 " : ""}${cls ? esc(cls.name) : "Hero hidden"}${cpts ? ` \u00b7 ${cpts} war pt${cpts === 1 ? "" : "s"}` : ""}</small></span>${third}</div>`; }).join("")}${withSeats ? Array.from({ length: open }, () => `<div class="lcard emptyseat${botCtl ? " hasbtn" : ""}"><span><b>Open seat</b><small>Waiting for a lord</small></span>${botCtl ? `<button class="btn small wood" data-act="dsbots" data-v="+1"${off}>+ Bot</button>` : ""}</div>`).join("") : ""}</div>`;
}
// wars won by each lord in this game (the hall of fame's winners), shown as a gold crown with the count on their Muster Hall card
function warWins() { const o = {}; ((LIVE.config && LIVE.config.hall) || []).forEach(h => { const w = h.top && h.top[0]; if (w && w.pid) o[w.pid] = (o[w.pid] || 0) + 1; }); return o; }
const warCrownHTML = n => `<span class="wcrown" title="Won ${n} war${n === 1 ? "" : "s"}" aria-label="Won ${n} war${n === 1 ? "" : "s"}"><svg viewBox="0 0 40 28" aria-hidden="true"><path d="M3 25 L1 7 L11 15 L20 2 L29 15 L39 7 L37 25 Z" fill="#f4c430" stroke="#7a5208" stroke-width="2.4" stroke-linejoin="round"/></svg><b>${n}</b></span>`;
const DS_BUSY = () => !!(window.DS && DS.busy);
const isHostLobby = () => !!(window.DS && DS.isHost && DS.isHost()); // the host sees the bot buttons
const seatCap = () => Math.min(MAX_LORDS, (LIVE.config && LIVE.config.maxPlayers) || 8); // seats in this war
function lobbyLords() { return Object.entries(LIVE.players).filter(([, p]) => !p.left && !p.pending).sort((a, b) => (!!a[1].bot - !!b[1].bot) || ((a[1].joinedAt || 0) - (b[1].joinedAt || 0)) || (a[0] < b[0] ? -1 : 1)).slice(0, seatCap()); } // bots sit after people, so a person registering takes a bot's seat
const peopleSeated = () => lobbyLords().filter(([, p]) => !p.bot).length; // seats held by people: what decides whether another person can register
function renderLobby() {
  if (!inLobby()) return; const cfg = LIVE.config; let el = document.getElementById("lobby");
  if (!el) { el = document.createElement("div"); el.id = "lobby"; document.body.appendChild(el); }
  const ae = document.activeElement; if (ae && el.contains(ae) && /SELECT|INPUT/.test(ae.tagName)) return;
  const me = LIVE.players[LIVE.uid], pending = !!me.pending, editing = pending || !!LIVE.lobbyEdit;
  const reg = lobbyLords(), open = Math.max(0, seatCap() - reg.length);
  const left = cfg.lobbyEnds ? Math.max(0, Math.ceil((cfg.lobbyEnds - Date.now()) / 60000)) : null;
  const closes = left === null ? "Registration closes when the host locks in the war." : left > 0 ? `Registration closes in <b>${hrsLabel(left)}</b>` : "Registration is closing…";
  const TC = teamColours(); MY_COLOR = TC[LIVE.uid] || MY_COLOR;
  const myLabel = lordLabel(me);
  if (editing) { // the registration form: name, army colour, coat of arms, hero, then Register
    const full = pending && peopleSeated() >= seatCap();
    el.innerHTML = `<div class="lwrap"><h2>${pending ? "Register for the war" : "Your preparations"}</h2><p class="lsub">${closes} · ${open} seat${open === 1 ? "" : "s"} open</p>
    <div class="lbox"><h3><span class="stepn">1</span>Your name</h3>${nameForm(`Shown over your castle and hero as <b>Nickname (Name)</b>. Fixed once registration closes.`, false)}</div>
    <div class="lbox"><h3><span class="stepn">2</span>Army colour</h3>${armySwatches()}</div>
    <div class="lbox"><h3><span class="stepn">3</span>Coat of arms</h3><div class="lrow"><span class="coat"><img alt="Your coat of arms" src="${bannerURL(S.banner || defaultBanner(), MY_COLOR, 40, 54)}">Pattern, emblem and second colour</span><button class="btn small wood" data-act="lobbyban">Design</button></div></div>
    <div class="lbox"><h3><span class="stepn">4</span>Your taunts</h3><div class="lrow nmrow"><label>Victory taunt<input id="taunt-tv" maxlength="${TAUNT_MAX}" autocomplete="off" placeholder="e.g. Kneel before the crown!" value="${esc(cleanTaunt((S.banner || {}).tv))}"></label>
      <label>Elimination taunt<input id="taunt-te" maxlength="${TAUNT_MAX}" autocomplete="off" placeholder="e.g. Another castle falls!" value="${esc(cleanTaunt((S.banner || {}).te))}"></label></div></div>
    <div class="lbox"><h3><span class="stepn">5</span>Your hero</h3><div class="lrow"><span class="coat"><img class="lhero" alt="" src="${spriteURL("c-" + S.cls)}"><b>${CLASSES[S.cls].name}</b></span><button class="btn small wood" data-act="lobbyhero">Change hero</button></div></div>
    <div class="regbar">${pending ? `<button class="btn wax big" data-act="register" ${full ? "disabled" : ""}>Register<small>${full ? `All ${seatCap()} seats are taken` : "Join the war and enter the Muster Hall"}</small></button>` : `<button class="btn wax big" data-act="register">Save changes</button><button class="btn" data-act="lobbyback">Cancel</button>`}</div>
    <div class="row"><button class="btn small" data-act="open" data-v="menu">← Menu</button></div></div>`;
    return;
  }
  const own = LIVE.isOwner;
  if (own && !cfg.host && LIVE.db) { cfg.host = LIVE.uid; LIVE.db.doc("game/config").update({ host: LIVE.uid }).catch(() => {}); } // older games: record the host
  el.innerHTML = `<div class="lwrap"><h2>The Muster Hall</h2><p class="lsub">${closes} · hosted by ${esc(hostLabel() === "you" ? "you" : hostLabel())}</p>${warEndCardHTML()}${campaignStandingsCardHTML()}
    <div class="lbox"><h3>${reg.length} of ${seatCap()} lords registered · ${open} seat${open === 1 ? "" : "s"} open</h3>${lordCards(true, isHostLobby())}
      ${isHostLobby() && open ? `<div class="row"><button class="btn wood" data-act="dsbots" data-v="fill"${DS_BUSY() ? " disabled" : ""}>Fill all empty seats with bots</button></div>` : ""}${isHostLobby() ? `<p class="muted">Bots fill empty seats and step aside if friends join.</p>` : ""}
      <p class="muted">Battles daily at ${lockLabel(cfg)} (${esc(cfg.tz)}) · Alliances: <b>${cfg.publicAlliances ? "Public (announced live)" : "Private (revealed at battle)"}</b>.</p></div>
    <div class="lbox"><h3>You're registered</h3><div class="lrow"><span class="coat"><img alt="" src="${bannerURL(S.banner || defaultBanner(), MY_COLOR, 40, 54)}"><span><b>${esc(myLabel || MY_NAME)}</b><br><small class="muted">${TEAM_COLOR_NAMES[MY_COLOR] || ""} army · ${CLASSES[S.cls].name}</small></span></span><button class="btn small wood" data-act="lobbyedit">Change</button></div></div>
    ${own ? `<div class="lbox"><h3>Host controls</h3>
      <label class="inline">Registration closes<select id="lobbyclose"><option value="">Keep as is</option><option value="0">When I lock it in</option>${[1, 3, 6, 12, 24, 48].map(h => `<option value="${h}">In ${h < 24 ? h + " hour" + (h > 1 ? "s" : "") : h / 24 + " day" + (h > 24 ? "s" : "")}</option>`).join("")}</select></label>
      ${window.DS ? `<label class="inline">Seats<select id="lobbyseats">${Array.from({ length: MAX_LORDS - 1 }, (_, i) => i + 2).filter(k => k >= Math.max(2, reg.length)).map(k => `<option value="${k}"${k === seatCap() ? " selected" : ""}>${k} lords</option>`).join("")}</select></label>` : ""}
      <label class="inline">Alliances<select id="lobbyallyvis"><option value="0"${cfg.publicAlliances ? "" : " selected"}>Private (revealed at battle)</option><option value="1"${cfg.publicAlliances ? " selected" : ""}>Public (announced live)</option></select></label>
      <label class="inline">Early battle start<select id="lobbyauto"><option value="0"${cfg.autoStart ? "" : " selected"}>Off (scheduled time only)</option><option value="1"${cfg.autoStart ? " selected" : ""}>On (start once all sealed)</option></select></label>
      <label class="inline">Min gap between early battles<select id="lobbygap">${[4, 6, 8].map(g => `<option value="${g}"${(cfg.autoStartGapH || 6) === g ? " selected" : ""}>${g} hours</option>`).join("")}</select></label>
      <label class="inline">Paladin class<select id="lobbypal"><option value="0"${cfg.allowPaladin ? "" : " selected"}>Off</option><option value="1"${cfg.allowPaladin ? " selected" : ""}>Enabled</option></select></label>
      <label class="inline">Necromancer class<select id="lobbynec"><option value="0"${cfg.allowNecromancer ? "" : " selected"}>Off</option><option value="1"${cfg.allowNecromancer ? " selected" : ""}>Enabled</option></select></label>
      <label class="inline">After a war ends<select id="lobbynext"><option value="0"${+cfg.nextClose > 0 ? "" : " selected"}>Registration waits for me</option><option value="24"${+cfg.nextClose === 24 ? " selected" : ""}>Registration closes 24 hours later</option></select></label>
      <label class="inline">Battle time<select id="lobbyhour">${[12, 13, 17, 18, 19, 20, 21, 22].map(h => `<option value="${h}"${h === cfg.lockHour ? " selected" : ""}>${hourLabel(h)}</option>`).join("")}</select></label>
      <div class="row"><button class="btn small" data-act="lobbysave">Save</button><button class="btn begin${LIVE.beginConfirm ? " sure" : ""}" data-act="lobbybegin" ${reg.length < 2 ? "disabled" : ""}>${LIVE.beginConfirm ? "Tap again: lock in and begin" : "Lock in and begin the war"}</button></div>
      ${reg.length < 2 ? `<p class="muted">You need at least two lords to begin.</p>` : ""}</div>` : ""}
    ${open ? invitePanel(open) : `<div class="lbox"><h3>Every seat is taken</h3><p class="muted">All ${seatCap()} lords are registered.</p></div>`}${hostTools()}${pushLine()}
    <div class="row"><button class="btn small" data-act="open" data-v="menu">← Menu</button></div></div>`;
}
async function registerMe() {
  const me = LIVE.players[LIVE.uid]; if (!me || !inLobby()) return;
  const nEl = document.getElementById("mynick"), rEl = document.getElementById("myreal");
  const nick = cleanName(nEl ? nEl.value : NAME_DRAFT.mynick ?? me.nick, NICK_MAX), real = cleanName(rEl ? rEl.value : NAME_DRAFT.myreal ?? me.real, REAL_MAX);
  if (!nick || !real) { toast(!nick && !real ? "Enter a nickname and your actual name." : !nick ? "Enter a nickname." : "Enter your actual name."); (!nick ? nEl : rEl)?.focus(); return; }
  const wasPending = !!me.pending;
  if (wasPending && peopleSeated() >= seatCap()) { toast(`Sorry, all ${seatCap()} seats are taken.`); renderLobby(); return; }
  const patch = { nick, real, state: S }; if (wasPending) { patch.pending = false; patch.joinedAt = Date.now(); }
  clearTimeout(saveTimer); saveTimer = null; // the patch carries the latest state, so a pending autosave isn't needed
  try { await myWrite(r => r.update(patch)); Object.assign(me, patch); delete NAME_DRAFT.mynick; delete NAME_DRAFT.myreal;
    LIVE.lobbyEdit = false; applyNicks(); renderLobby(); document.getElementById("lobby")?.scrollTo({ top: 0 });
    toast(wasPending ? `You're registered as ${lordLabel(me)}!` : "Changes saved."); }
  catch (e) { console.warn("register failed", e); toast(e && e.code === "invalid_argument" ? "You can watch but not join. Ask the host to add you as an Editor." : `Couldn't save just now${e && e.code ? " (" + e.code + ")" : ""}. Try again.`); }
}
// Fighting a saved battle again on this phone takes a second or so, so it is done ahead of time while the report is being read (see queueBattlePrep)
// and kept for the moment the lord presses Watch or Highlights. Each prepared fight is used once.
const LIVE_PREP = new Map(); let PREP_TIMER = null;
function prepareLiveBattle(dayKey) {
  const week = addDays(dayKey, -(weekdayOf(dayKey) - 1)), before = {};
  Object.entries(LIVE.battles).forEach(([k, b]) => { if (b.week === week && k < dayKey) (b.results || []).forEach(r => { before[r.pid] = (before[r.pid] || 0) + r.points; }); });
  const saved = LIVE.battles[dayKey] && LIVE.battles[dayKey].inputs;
  const { N: size, plans, transfers, final } = saved
    ? { N: saved.N, final: !!saved.final, transfers: LIVE.battles[dayKey].transfers || [], plans: JSON.parse(JSON.stringify(saved.plans)).map(p => Object.assign(p, { me: p.pid === LIVE.uid, name: nameOf(p.pid) })) }
    : liveBattlePlans(dayKey);
  if (saved && saved.feuds) plans.feuds = saved.feuds.slice();
  if (saved && LIVE.battles[dayKey].mercs) plans.mercs = LIVE.battles[dayKey].mercs;
  const res = runBattle(plans, daySeed(dayKey), { N: size, finalDay: final, ultV2: saved ? !!saved.ultV2 : ultV2For(dayKey), balV2: saved ? !!saved.balV2 : balV2For(dayKey), balV3: saved ? !!saved.balV3 : balV3For(dayKey), fairV1: saved ? !!saved.fairV1 : fairV1For(dayKey), pickV1: saved ? !!saved.pickV1 : pickV1For(dayKey), balV4: saved ? !!saved.balV4 : balV4For(dayKey), suddenV1: saved ? !!saved.suddenV1 : suddenV1For(dayKey), treesV1: saved ? !!saved.treesV1 : treesV1For(dayKey), heroV3: saved ? !!saved.heroV3 : heroV3For(dayKey), dayNo: saved ? saved.dayNo : weekdayOf(dayKey), ranks: (saved && saved.ranks) || rankMap(before, plans.map(p => p.pid)), twist: saved ? saved.twist || null : wTwist(LIVE, dayKey), pactDays: (saved && saved.pactDays) || wPactDays(LIVE, dayKey) });
  return { week, before, saved, plans, transfers, final, res, hash: (LIVE.battles[dayKey] || {}).resultHash };
}
function queueBattlePrep(dayKey) { // when the report is on screen and idle, fight the battle behind it
  if (!isLive() || !dayKey || LIVE_PREP.has(dayKey) || !LIVE.battles[dayKey] || !LIVE.namesLoaded) return;
  clearTimeout(PREP_TIMER); PREP_TIMER = setTimeout(() => { PREP_TIMER = null; try { if (!LIVE_PREP.has(dayKey) && LIVE.battles[dayKey] && !replay) LIVE_PREP.set(dayKey, prepareLiveBattle(dayKey)); } catch (e) { console.warn("battle prep", e); } }, 900);
}
// the same "Preparing the battle…" note for the practice game, whose fight also takes a moment
function withPrepNote(fn) { const note = document.createElement("div"); note.className = "prepnote"; note.textContent = "Preparing the battle…"; document.body.appendChild(note); requestAnimationFrame(() => setTimeout(() => { try { fn(); } finally { note.remove(); } }, 30)); }
async function watchLiveBattle(dayKey, how) {
  let P = LIVE_PREP.get(dayKey); LIVE_PREP.delete(dayKey);
  if (P && P.hash !== (LIVE.battles[dayKey] || {}).resultHash) P = null; // a battle of another war on the same date, or one that changed: fight it again
  if (!P) { // not fought ahead: say so first and let the screen paint, so the button answers at once
    const note = document.createElement("div"); note.className = "prepnote"; note.textContent = "Preparing the battle…"; document.body.appendChild(note);
    await new Promise(r => requestAnimationFrame(() => setTimeout(r, 30)));
    try { P = prepareLiveBattle(dayKey); } finally { note.remove(); } }
  const { week, before, saved, plans, transfers, final, res } = P;
  { // the saved result is the official one; this device's replay must match it exactly, or what is shown would not be what was scored
    const want = saved && LIVE.battles[dayKey].resultHash, got = want && battleHash(res);
    if (want && got !== want) { console.warn("Daily Siege: this device replayed", dayKey, "differently", got, want); toast("This device replayed the battle differently from the official result. Scores shown are the official ones. Please tell the host."); if (window.DS && DS.reportMismatch) DS.reportMismatch(dayKey, got, want); } }
  if (LIVE.battles[dayKey]) applySavedContracts(res, LIVE.battles[dayKey]); // contract bonuses are paid on top of the fight: show the official ones
  DAY_FOR_INTRO = weekdayOf(dayKey);
  res.names = Object.fromEntries(plans.map(p => [p.pid, p.pid === LIVE.uid ? (MY_NAME || "You") : p.name]));
  res.transfers = transfers; res.board = before; res.week = week;
  try { localStorage.setItem(seenKey(), dayKey); } catch (e) {}
  replay = { res, time: 0, playing: false, speed: 1, done: true, logN: -1, sel: null, day: dayKey, auto: true };
  mode = "replay"; sheet = null; sel = null; flyTo(W / 2, W / 2, 0); render(); buildReplayUI();
  res.dip = diplomacyReport(plans, carriedPairs(dayKey), res.hl, res.me);
  if (how === "play") { replay.done = false; render(); const intro = introData(plans, carriedPairs(dayKey), liveYesterdayBets(dayKey), res.names, final); showIntro(intro, () => tavernWagersAnim(intro, () => { if (replay) replay.playing = true; })); } else if (how === "reel") startReel(false); else open("results");
}
function openCurtainFor(k) { reportBack = k; sheet = { type: "daycurtain", id: k }; render(); queueBattlePrep(k); }
function openReportFor(k) { try { localStorage.setItem(seenKey(), k); } catch (e) {} reportBack = k; sheet = { type: "report", id: k }; render(); queueBattlePrep(k); }
const GAME_URL = () => { if (window.DS && DS.inviteUrl) return DS.inviteUrl(); let u = "https://claude.ai/artifact/7WwWgy4irntRjE6ep653Am"; try { if (/claude\.ai/.test(location.href)) u = location.href.split("#")[0]; } catch (e) {} return u; };
const GAME_CODE = () => { const c = window.DS && DS.inviteCode ? DS.inviteCode() : ""; return c ? c.toUpperCase().replace(/^(.{4})(.{4})$/, "$1-$2") : ""; };
function invitePanel(open) {
  const code = GAME_CODE();
  return `<div class="sec lbox"><h3>Invite friends${open ? ` · ${open} seat${open === 1 ? "" : "s"} open` : ""}</h3>
    ${window.DS ? `${code ? `<p>War code: <b style="letter-spacing:.08em;font-size:17px">${esc(code)}</b></p>` : ""}<ol class="muted" style="margin:0 0 8px;padding-left:20px"><li>Send your friends the war code or invite link below.</li><li>They sign in once and enter the code or open the link.</li><li>They tap <b>Register</b>.</li></ol>` : `<ol class="muted" style="margin:0 0 8px;padding-left:20px"><li>${LIVE.isOwner ? "Open this page's <b>Share</b> menu and add each friend by email as an <b>Editor</b>, so they can save their orders." : "Ask the host to add your friend as an <b>Editor</b> in the page's Share menu, so they can save their orders."}</li><li>Send them the link below.</li><li>They tap <b>Play with friends</b>, see who's registered, then tap <b>Register</b>.</li></ol>`}
    <div class="row">${code ? `<button class="btn wood" data-act="copycode">Copy war code</button>` : ""}<button class="btn" data-act="copyinvite">Copy invite link</button></div></div>`;
}
function gameSheet() {
  const lines = [];
  const can = LIVE.db && LIVE.uid;
  if (!can && window.DS) return signInSheet();
  if (!can) return head(null, "Friends Game", "Not available here") + `<div class="body">
    <p class="muted">The friends game isn't connected on this copy of the page.</p>
    <div class="row"><button class="btn small" data-act="menuback">← Back</button></div></div>`;
  if (!LIVE.configLoaded || !LIVE.playersLoaded) return head(null, "Friends Game", "Connecting…") + `<div class="body"><p class="muted">Reaching the shared game. If this takes more than a few seconds, check your connection.</p></div>`;
  if (!LIVE.config) return head(null, "Join or create a war", "No active war yet") + `<div class="body">
    ${window.DS ? `<div class="sec"><h3>Join a war</h3><p class="muted">Enter an 8-letter war code or paste an invite link from your host.</p>
      <div class="lrow"><input id="warlink" autocomplete="off" placeholder="ABCD-EFGH or invite link" value="${esc(LIVE.warLink || "")}"><button class="btn wax small" data-act="warjoin">Join war</button></div></div>` : ""}
    ${LIVE.isOwner ? `<div class="sec"><h3>Create a war</h3><p class="muted">Gather your friends for a seven-day war. Open registration, share the war code or invite link, and Day 1 begins when registration closes.</p>
      <label class="inline">Battle time<select id="lockhour">${[17, 18, 19, 20, 21, 22].map(h => `<option value="${h}"${h === 20 ? " selected" : ""}>${hourLabel(h)}</option>`).join("")}</select></label>
      <label class="inline">Registration closes<select id="lobbyclose">${[["0", "When I lock it in"], ["1", "In 1 hour"], ["6", "In 6 hours"], ["12", "In 12 hours"], ["24", "In 24 hours"], ["48", "In 2 days"]].map(([v, t]) => `<option value="${v}"${v === "24" ? " selected" : ""}>${t}</option>`).join("")}</select></label>
      <label class="inline">Alliances<select id="lobbyallyvis"><option value="0" selected>Private (revealed at battle)</option><option value="1">Public (announced live)</option></select></label>
      <label class="inline">Early battle start<select id="lobbyauto"><option value="0" selected>Off (scheduled time only)</option><option value="1">On (start once all sealed)</option></select></label>
      <label class="inline">Min gap between early battles<select id="lobbygap"><option value="4">4 hours</option><option value="6" selected>6 hours</option><option value="8">8 hours</option></select></label>
      <label class="inline">New classes<select id="lobbynewcls"><option value="0" selected>Core 5 only (Paladin & Necro off)</option><option value="pal">Enable Paladin</option><option value="nec">Enable Necromancer</option><option value="both">Enable Paladin & Necromancer</option></select></label>
      <p class="muted">Up to ${window.DS ? DEFAULT_LORDS : 8} lords (${esc(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC")}). You can adjust seats or lock in early from the Muster Hall.</p>
      <div><button class="btn wax" data-act="startgame">Create war</button></div></div>`
      : !window.DS ? `<p>The host hasn't started a game on this page yet.</p>` : ""}
    ${window.DS && DS.user && (DS.wars || []).length ? `<div class="row"><button class="btn wood" data-act="open" data-v="wars">🏰 Your wars (${DS.wars.length})</button></div>` : ""}
    <div class="row"><button class="btn" data-act="menuback">← Back</button></div>${accountLine()}</div>`;
  if (lobbyOpen(LIVE.config)) { const mineL = LIVE.players[LIVE.uid], n = lobbyLords().length, open = Math.max(0, seatCap() - n), hl = hostLabel();
    return head(null, "You're summoned to war", hl === "you" ? "You called the banners" : `${esc(hl)} has called the banners`) + `<div class="body">
      <div class="summon"><p>${hl === "you" ? "You are hosting this war." : `<b>${esc(hl)}</b> is hosting this war and has invited you to take a castle.`} Battles are fought daily at ${lockLabel(LIVE.config)} your time for seven days.</p>
        <p class="when">${closesText(LIVE.config)} · <b>${open}</b> of ${seatCap()} seats open</p></div>
      <div class="sec"><h3>${n} lord${n === 1 ? " has" : "s have"} registered</h3>${n ? lordCards(false) : `<p class="muted">Nobody yet. Be the first.</p>`}<p class="muted">Heroes stay hidden until the war begins.</p></div>
      <div class="row">${mineL ? `<button class="btn wax big" data-act="playgo">${mineL.pending ? "Finish registering" : "Enter the Muster Hall"}</button>` : peopleSeated() >= seatCap() ? `<span class="muted">All ${seatCap()} seats are taken.</span>` : `<button class="btn wax big" data-act="joingame">Register<small>A short tour, then choose your hero, name, colour and coat of arms</small></button>`}<button class="btn" data-act="menuback">← Back</button></div>${accountLine()}</div>`; }
  const ck = liveClock(), roster = rosterFor(ck.week), mine = LIVE.players[LIVE.uid], pts = standings(ck.week), cfg = LIVE.config, capNext = capFor(addDays(ck.week, 7));
  const signed = Object.entries(LIVE.players).filter(([, p]) => !p.left).length, inNow = roster.some(p => p.uid === LIVE.uid), queued = mine && !inNow;
  const nextWeek = addDays(ck.week, 7), waiting = Object.entries(LIVE.players).filter(([uid, p]) => !p.left && !roster.some(r => r.uid === uid)).map(([uid]) => uid);
  const botSeats = roster.filter(p => p.bot);
  const canClaim = !inNow && !!window.DS && botSeats.length > 0;
  const status = p => { const pl = p.plans && p.plans[ck.planDay]; return (pl && pl.sealed) || p.sealedFor === ck.planDay ? ["Sealed", "ok"] : pl || window.DS ? ["Planning", ""] : ["No orders yet", "muted"]; }; // on the hosted game a rival's orders are never sent here, only whether they are sealed
  const clsOf = p => ((p.uid === LIVE.uid || ck.dayNo > 1) && p.state && p.state.week === ck.week && p.state.cls) || null; // rivals' classes are revealed by day 1's battle
  const ranked = roster.map((p, i) => ({ p, i })).sort((a, b) => (pts[b.p.uid] || 0) - (pts[a.p.uid] || 0));
  const battles = Object.keys(LIVE.battles).filter(k => LIVE.battles[k].week === ck.week).sort();
  const sealedN = roster.filter(p => status(p)[0] === "Sealed").length;
  const rows = Object.fromEntries(boardRows().map(r => [r.id, r])), fought = battles.length > 0, mins = ck.minsToLock;
  const rankOf = uid => 1 + ranked.filter(x => (pts[x.p.uid] || 0) > (pts[uid] || 0)).length; // lords on equal points share a place
  const lordCard = ({ p }) => { const [st, cl] = status(p), c = clsOf(p), r = rows[p.uid] || {}, col = teamColour(p.uid), me = p.uid === LIVE.uid;
    return `<div class="fg-lord${me ? " me" : ""}" style="--c:${col}"><span class="fg-rk">${fought ? rankOf(p.uid) : ""}</span>
      <img class="fg-ban" alt="" src="${bannerURL(r.banner || (me && S && S.banner) || defaultBanner(), col, 30, 40)}">
      <span class="fg-who"><b>${esc(nameOf(p.uid))}</b><small>${c ? `<img alt="" src="${spriteURL("c-" + c, col)}">${CLASSES[c].name}${r.lvl ? ` · Lv ${r.lvl}` : ""}` : "Hero hidden"}</small></span>
      <span class="fg-st ${cl || "plan"}">${st === "Sealed" ? "✓ Sealed" : st}</span>
      <span class="fg-pts"><b>${pts[p.uid] || 0}</b><small>pts</small></span></div>`; };
  return head(null, "Friends Game", `Battles daily at ${lockLabel(cfg)} · Day ${ck.dayNo} of 7`) + `<div class="body fgame">
    <div class="fg-top">
      <div class="fg-clock${mins <= 60 ? " soon" : ""}"><small>Orders lock in</small><b>${countdown()}</b><span>Battle at ${lockLabel(cfg)}</span></div>
      <div class="fg-seal"><small>Sealed</small><b>${sealedN} of ${roster.length}</b><span class="fg-dots" aria-hidden="true">${roster.map(p => `<i class="${status(p)[0] === "Sealed" ? "on" : ""}"></i>`).join("")}</span></div></div>
    <div class="sec"><h3>This week's lords <small class="hnote">${fought ? "by points" : "ranks appear after the first battle"}</small></h3>
      <div class="fg-list${fought ? "" : " norank"}">${ranked.length ? ranked.map(lordCard).join("") : `<p class="muted">Nobody yet.</p>`}</div>
      ${waiting.length ? `<p class="muted">Joining next week: ${waiting.map(u => esc(nameOf(u))).join(", ")}.</p>` : ""}</div>
    ${canClaim ? `<div class="sec"><h3>Join this war now</h3>
      <p>${botSeats.length} bot seat${botSeats.length === 1 ? " is" : "s are"} open to take over. You'll start at 0 points in last place, with the war's average hero level and gold for Day ${ck.dayNo}.</p>
      ${nameForm("Shown over your castle and hero. Fixed once you join.", false)}
      <label class="inline">Hero<select id="claimcls">${enabledClasses(cfg).map(k => `<option value="${k}">${esc(CLASSES[k].name)}</option>`).join("")}</select></label>
      ${botSeats.length > 1 ? `<label class="inline">Replace bot<select id="claimbot">${botSeats.map(b => `<option value="${esc(b.uid)}">${esc(nameOf(b.uid))}</option>`).join("")}</select></label>` : `<input type="hidden" id="claimbot" value="${esc(botSeats[0].uid)}">`}
      <div class="row"><button class="btn wax big" data-act="claimbot"${DS_BUSY() ? " disabled" : ""}>${DS_BUSY() === "claim" ? "Joining war…" : "Take over bot seat"}</button></div></div>` : ""}
    ${!mine && !canClaim ? `<div class="sec"><p>${signed >= capNext ? `All ${capNext} seats for next week's war are taken.` : "Registration for this war has closed. Sign up now and you'll fight in next week's war."}</p>${signed >= capNext ? "" : `<div><button class="btn wax" data-act="joingame">Sign up for next week</button></div>`}</div>` : ""}
    ${queued && !canClaim ? `<p class="muted">You're signed up. Your first battle is next week.</p>` : ""}
    ${queued && !canClaim ? `<div class="sec"><h3>Your name</h3>${nameForm(lordLabel(mine) ? `You'll be shown as <b>${esc(lordLabel(mine))}</b>. Names are fixed once your war begins.` : "Add a nickname and your actual name before your war begins. They show over your castle and hero, and can't be changed once the war starts.")}</div>` : ""}
    ${battles.length ? `<div class="sec"><h3>This week's battles</h3>${battles.map(k => { const b = LIVE.battles[k], w = (b.results || []).find(r => r.place === 1), me = (b.results || []).find(r => r.pid === LIVE.uid);
      return `<div class="spread"><span>Day ${b.day} · ${w ? esc(nameOf(w.pid)) + " won" : "fought"}${me ? ` · you ${me.place === 1 ? "won" : "placed " + me.place}` : ""}</span><button class="btn small wood" data-act="watchday" data-v="${k}">Recap</button></div>`; }).join("")}</div>` : ""}
    ${LIVE.isOwner ? `<details class="sec fg-host"><summary><h3>Host settings</h3><small class="hnote">battle time, next war, time zone</small></summary>
      <label class="inline">Battle time<select id="cfghour">${[12, 13, 17, 18, 19, 20, 21, 22].map(h => `<option value="${h}"${h === cfg.lockHour ? " selected" : ""}>${hourLabel(h)}</option>`).join("")}</select></label>
      <label class="inline">After day 7<select id="cfgnext"><option value="0"${+cfg.nextClose > 0 ? "" : " selected"}>Registration waits for me to begin</option><option value="24"${+cfg.nextClose === 24 ? " selected" : ""}>Registration closes 24 hours later</option></select></label>
      <label class="inline">Early battle start<select id="cfgauto"><option value="0"${cfg.autoStart ? "" : " selected"}>Off</option><option value="1"${cfg.autoStart ? " selected" : ""}>On (when all sealed)</option></select></label>
      <label class="inline">Min gap between early battles<select id="cfggap">${[4, 6, 8].map(g => `<option value="${g}"${(cfg.autoStartGapH || 6) === g ? " selected" : ""}>${g} hours</option>`).join("")}</select></label>
      <p class="muted">Time zone: ${esc(cfg.tz)}${cfg.tz !== (Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC") ? ` <button class="btn small" data-act="cfgtz">Use mine (${esc(Intl.DateTimeFormat().resolvedOptions().timeZone)})</button>` : ""}</p>
      <div><button class="btn small wood" data-act="cfgsave">Save settings</button></div>
      ${window.DS && roster.length < MAX_LORDS ? `<div class="sec"><h3>Open more seats</h3>
        <label class="inline">Expand war to<select id="expandseats">${Array.from({ length: MAX_LORDS - roster.length }, (_, i) => roster.length + 1 + i).map(k => `<option value="${k}"${sheet && sheet.econfirm === k ? " selected" : ""}>${k} lords (+${k - roster.length} bot${k - roster.length === 1 ? "" : "s"})</option>`).join("")}</select></label>
        <p class="muted">Restructures the map, shifts everyone's defences to their new castle, and adds bots at the war's average level. Friends can then join and replace any bot.</p>
        <div class="row"><button class="btn small ${sheet && sheet.econfirm ? "wax" : "wood"}" data-act="expandwar"${DS_BUSY() ? " disabled" : ""}>${DS_BUSY() === "expand" ? "Expanding map…" : sheet && sheet.econfirm ? `Tap again: expand to ${sheet.econfirm} lords` : "Open seats"}</button></div></div>` : window.DS ? `<p class="muted">All ${MAX_LORDS} seats are open.</p>` : ""}
      <div class="row"><button class="btn small ${sheet.rconfirm ? "wax" : ""}" data-act="restartgame">${sheet.rconfirm ? "Tap again: start a new war" : "Start a new war"}</button></div></details>` : ""}
    <div class="row">${inNow ? `<button class="btn ${gameMode === "friends" ? "on" : "wood"}" data-act="mode" data-v="friends">${gameMode === "friends" ? "Playing friends game" : "Play friends game"}</button>` : ""}
      <button class="btn small" data-act="menuback">← Back</button></div>
    ${roster.length < 2 ? `<p class="muted">Battles start once at least two players are in.</p>` : ""}
    ${invitePanel()}${hostTools()}${pushLine()}${accountLine()}</div>`;
}
// ----- the hosted game: signing in, the account line and host tools (window.DS is js/net/backend-firebase.js) -----
function signInSheet() {
  const d = window.DS;
  if (d.available === null) return head(null, "Friends Game", "Connecting…") + `<div class="body"><p class="muted">Reaching the game. If this takes more than a few seconds, check your connection.</p><div class="row"><button class="btn" data-act="menuback">← Back</button></div></div>`;
  if (d.available === false) return head(null, "Friends Game", "Not available here") + `<div class="body"><p>${esc(d.error || "The friends game isn't set up on this copy of the page. You can still practise against bots.")}</p><div class="row"><button class="btn" data-act="menuback">← Back</button></div></div>`;
  return head(null, "Friends Game", "Sign in to play") + `<div class="body">
    <p>Sign in once on this device and you'll stay signed in. It's only used to know which castle is yours.</p>
    ${d.inAppBrowser && d.inAppBrowser() ? `<p class="tip">You've opened this inside another app, where Google sign-in doesn't work. Tap the ⋮ or share button and choose <b>Open in Chrome</b> (or Safari), or sign in with email and password below.</p>` : ""}
    <div class="row"><button class="btn wax big" data-act="dsgoogle" ${d.busy ? "disabled" : ""}>${d.busy === "google" ? "Opening Google…" : "Continue with Google"}</button></div>
    <div class="sec"><h3>Or sign in with email &amp; password</h3>
      <label class="inline">Email<input id="dsemail" type="email" inputmode="email" autocomplete="email" placeholder="you@example.com" value="${esc(d.emailDraft || "")}"></label>
      <label class="inline">Password<input id="dspass" type="password" autocomplete="current-password" placeholder="At least 6 characters" value="${esc(d.passDraft || "")}"></label>
      <div class="row"><button class="btn wood" data-act="dspass" ${d.busy ? "disabled" : ""}>${d.busy === "pass" ? "Signing in…" : "Sign in / Create account"}</button></div>
      <div class="row"><button class="btn small" data-act="dsreset" ${d.busy ? "disabled" : ""}>${d.busy === "reset" ? "Sending…" : "Reset password"}</button><button class="btn small" data-act="dsemail" ${d.busy ? "disabled" : ""}>${d.busy === "email" ? "Sending…" : "Email me a link instead"}</button></div>
      <p class="muted">New here? Just enter your email and choose a password — your account is created right away, with no email wait.</p></div>
    ${d.note ? `<p class="tip">${esc(d.note)}</p>` : ""}${d.error ? `<p class="tip">${esc(d.error)}</p>` : ""}
    <div class="row"><button class="btn small" data-act="menuback">← Back</button></div></div>`;
}
function pushLine() { // battle alerts on this device
  const st = window.DS && DS.pushState ? DS.pushState() : "off";
  return st === "on" ? `<p class="muted">🔔 Battle alerts are on for this device.</p>`
    : st === "ask" ? `<div class="sec tight"><div class="row"><button class="btn small wood" data-act="dspush">🔔 Turn on battle alerts</button></div><p class="muted">A nudge an hour before orders lock (only if yours aren't sealed), and when the battle's results are in.</p></div>`
    : st === "install" ? `<p class="muted">🔔 To get battle alerts on an iPhone, add the game to your Home Screen first, then open it from there.${typeof PWA !== "undefined" && PWA.canOffer() ? ` <button class="btn small" data-act="pwainstall">Show me how</button>` : ""}</p>`
    : st === "blocked" ? `<div class="sec tight"><p class="muted">🔔 Battle alerts are blocked for this site. To allow them: tap the icon at the left of the address bar (or ⋮ → ⓘ) → <b>Permissions</b> → <b>Notifications</b> → <b>Allow</b>. If your phone's settings had notifications off for the browser, turn them on there too. Then tap below.</p><div class="row"><button class="btn small wood" data-act="dspush">🔔 Try again</button></div></div>` : "";
}
function installSheet() { // how to put the game on the home screen
  const ios = typeof PWA !== "undefined" && PWA.isIOS();
  return head(null, "Install Daily Siege", "Play it like an app") + `<div class="body">
    <p>Added to your Home Screen, the game opens full-screen, starts instantly and can send battle alerts.</p>
    ${ios ? `<ol><li>Open this page in <b>Safari</b> (not inside another app).</li><li>Tap the <b>Share</b> button (the square with an arrow).</li><li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li><li>Open <b>Daily Siege</b> from your Home Screen and sign in there.</li></ol><p class="muted">On iPhone the Home Screen app keeps its own sign-in. Signing in with Google is the simplest there; an emailed link opens in Safari instead.</p>`
      : `<ol><li>If this page opened inside another app (a bar with an ✕ at the top), tap <b>⋮</b> and choose <b>Open in Chrome</b> first.</li><li>In Chrome, tap the menu <b>⋮</b> at the top right.</li><li>Choose <b>Add to Home screen</b>, then <b>Install</b>.</li><li>Open <b>Daily Siege</b> from your Home Screen. You stay signed in.</li></ol>`}
    <div class="row"><button class="btn small" data-act="open" data-v="settings">← Back</button></div></div>`;
}
// the war switcher: every war this account is in, a way to join another by its invite link, and (for hosts) to start another
function warsSheet() {
  if (!(LIVE.db && LIVE.uid) && window.DS) return signInSheet();
  const W = (window.DS && DS.wars) || [], draft = esc(LIVE.warLink || "");
  return head(null, "Your wars", W.length > 1 ? `${W.length} wars at once` : "Join or start another war") + `<div class="body">
    ${W.length ? `<div class="wlist">${W.map(w => `<div class="wcard${w.current ? " on" : ""}"><div><b>${w.host === "you" ? "Your war" : `${esc(w.host)}'s war`}${w.war > 1 ? ` · war ${w.war}` : ""}</b><small>${esc(w.status)}</small></div>
      <span class="wbtns">${w.current ? `<span class="chip">Playing</span>` : `<button class="btn small wood" data-act="warswitch" data-v="${esc(w.id)}">Open</button>`}${w.host === "you" ? "" : `<button class="btn small ${LIVE.leaveArm === w.id ? "wax" : ""}" data-act="dsleave" data-v="${esc(w.id)}" ${window.DS && DS.busy ? "disabled" : ""}>${LIVE.leaveArm === w.id ? "Tap again to leave" : "Leave"}</button>`}</span></div>`).join("")}</div>
      ${W.some(w => w.host !== "you") ? `<p class="muted">Leaving takes the war off your list, and your castle is out from the next battle. You can't rejoin it. Wars you host are ended or deleted from Host tools.</p>` : ""}` : `<p class="muted">You're not in a war yet.</p>`}
    <div class="sec"><h3>Join another war</h3><p class="muted">Enter an 8-letter war code or paste an invite link.</p>
      <div class="lrow"><input id="warlink" autocomplete="off" placeholder="ABCD-EFGH or invite link" value="${draft}"><button class="btn wax small" data-act="warjoin">Join</button></div></div>
    ${window.DS && DS.isHost() ? endTools() : ""}
    ${window.DS && DS.user ? `<div class="sec"><h3>Host another war</h3><button class="btn wood" data-act="warnew">Set up a new war</button></div><div class="sec"><h3>Tidy up</h3><button class="btn small" data-act="warclean" ${DS.busy ? "disabled" : ""}>${DS.busy === "clean" ? "Cleaning…" : "Clean up broken wars"}</button></div>` : ""}
    ${window.DS && DS.isAdmin && DS.isAdmin() ? `<div class="sec"><h3>Admin Portal</h3><p class="muted">Inspect all wars, hosts, player rosters, emails, and stats.</p><button class="btn wax" data-act="open" data-v="admin">Open Admin Portal</button></div>` : ""}
    <div class="sec"><h3>Diagnostics</h3><button class="btn small" data-act="diagcopy">Copy diagnostics</button></div>
    <div class="row"><button class="btn small" data-act="menuback">← Back</button></div></div>`;
}
function accountLine() { return window.DS && DS.user ? `<p class="muted">Signed in as ${esc(DS.accountLabel())} · <button class="btn small" data-act="dssignout">Sign out</button></p>` : ""; }
function hostTools() { // remove a lord, or replace the invite link
  if (!window.DS || !DS.isHost()) return "";
  const others = Object.entries(LIVE.players).filter(([uid, p]) => uid !== LIVE.uid && !p.left && !p.bot), inWar = lobbyOpen(LIVE.config) ? [] : rosterFor(liveClock().week).map(r => r.uid), seated = others.filter(([uid]) => inWar.includes(uid)), fresh = others.filter(([uid]) => !inWar.includes(uid));
  const pend = battlePending();
  return `<div class="sec lbox"><h3>Host tools</h3><div class="spread"><span>How units, classes, items, defences and bot builds are doing in your real battles.</span><button class="btn small wood" data-act="open" data-v="balance">Balance report</button></div>${pend ? `<div class="spread"><span>The battle for ${esc(pend)} hasn't been fought yet.</span><button class="btn small wood" data-act="dsresolve">Resolve now</button></div>` : ""}
    ${others.map(([uid, p]) => `<div class="spread"><span>${esc(lordLabel(p) || "A lord")}${p.pending ? " · not registered yet" : ""}</span><button class="btn small ${LIVE.kick === uid ? "wax" : ""}" data-act="dskick" data-v="${uid}">${LIVE.kick === uid ? "Tap again to remove" : "Remove"}</button></div>`).join("") || `<p class="muted">Nobody else has joined yet.</p>`}
    ${fresh.length && seated.length && !lobbyOpen(LIVE.config) ? `<div class="sec tight"><h3>Lost phone?</h3><p class="muted">If a lord had to sign in with a different account, ask them to open the invite link and sign up, then give that new account their old castle here. Their army, gold, points and orders move with it.</p>
      <label class="inline">Castle of<select id="dsfrom">${seated.map(([uid, p]) => `<option value="${uid}">${esc(lordLabel(p) || "A lord")}</option>`).join("")}</select></label>
      <label class="inline">goes to<select id="dsto">${fresh.map(([uid, p]) => `<option value="${uid}">${esc(lordLabel(p) || "New account")} (joined ${new Date(p.joinedAt).toLocaleDateString()})</option>`).join("")}</select></label>
      <div class="row"><button class="btn small ${LIVE.moveSeat ? "wax" : ""}" data-act="dsreassign">${LIVE.moveSeat ? "Tap again to move the castle" : "Move the castle"}</button></div></div>` : ""}
    <p class="muted">Removing a lord blocks that account from this game. In the middle of a war it also takes their castle off the map from the next battle, so the map is redrawn.</p>
    <div class="row"><button class="btn small" data-act="dsnewinvite">Make a new invite link</button></div><p class="muted">A new link stops the old one working. Lords already in the game are not affected.</p></div>${endTools()}`;
}
// the host's end and delete buttons; each needs a second tap, and deleting shows what will be lost first
function endTools() {
  const under = !lobbyOpen(LIVE.config) && !!(LIVE.config && LIVE.config.planDay), busy = window.DS && DS.busy;
  return `<div class="sec lbox dangerbox"><h3>End or delete this war</h3>
    ${under ? `<div class="spread"><span>End the war now. The hall of fame is taken from the battles fought so far, then registration for the next war opens. Nothing is deleted.</span><button class="btn small ${LIVE.endArm ? "wax" : ""}" data-act="dsendwar" ${busy ? "disabled" : ""}>${busy === "endwar" ? "Ending…" : LIVE.endArm ? "Tap again to end" : "End this war now"}</button></div>` : ""}
    ${LIVE.delArm ? `<div class="delwarn"><p><b>Delete this war for everyone?</b> Every battle, replay, order, army and the hall of fame go for good, the invite link stops working, and it disappears from every lord's list. This can't be undone.</p>
      <div class="row"><button class="btn small wax" data-act="dsdelwar" ${busy ? "disabled" : ""}>${busy === "delwar" ? "Deleting…" : "Yes, delete it forever"}</button><button class="btn small" data-act="dsdelwar" data-v="cancel">Keep it</button></div></div>`
      : `<div class="spread"><span>Delete the war and everything in it, for everyone.</span><button class="btn small" data-act="dsdelwar" ${busy ? "disabled" : ""}>Delete this war</button></div>`}</div>`;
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
    return `<div class="lcard${me ? " me" : ""}" style="--c:${col}"><img class="lban" alt="" src="${bannerURL((p.state && p.state.banner) || defaultBanner(), col, 40, 54)}"><span><b>${esc(me ? (MY_NAME === "You" ? "You" : MY_NAME + " \u00b7 you") : nameOf(p.uid))}</b><small>${cls ? esc(cls.name) + " hero" : "Hero unknown"}</small></span>${cls ? `<img alt="" width="44" height="44" src="${spriteURL("c-" + p.state.cls)}">` : ""}</div>`; }).join("");
  return head(null, "The war begins", "Every lord and the hero they bring") + `<div class="body"><p class="muted">Registration is closed. These are the heroes marching into the war. Day 1 planning is open: set up your castle and seal your orders.</p><div class="lcards">${rows}</div><div class="row" style="justify-content:center"><button class="btn wax" data-act="close">To battle plans</button></div></div>`;
}

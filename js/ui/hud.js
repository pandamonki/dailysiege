// Shared UI helpers, toast, top ribbon, hint and tray

// ================= UI =================
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
const opts = (list, cur) => list.map(x => `<option${x === cur ? " selected" : ""}>${esc(x)}</option>`).join("");
const dis = c => (c || S.locked ? "disabled" : "");
let toastT;
function toast(m, ms) { try { diagLog("toast", m); } catch (e) {} const t = document.getElementById("toast"); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 1900); }
function lockTime() { const t = new Date(); t.setHours(20, 0, 0, 0); if (t <= new Date()) t.setDate(t.getDate() + 1); return t; }
function countdown() { if (isLive()) { const m = liveClock().minsToLock; return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`; } const ms = lockTime() - new Date(); return `${Math.floor(ms / 36e5)}h ${String(Math.floor(ms % 36e5 / 6e4)).padStart(2, "0")}m`; }

function underdogChip() {
  if (!isLive()) return `<span class="under"></span>`;
  const ck = liveClock(), pts = standings(ck.week), ids = rosterFor(ck.week).map(p => p.uid), g = catchUpFor(LIVE.uid, pts, ids);
  return g ? `<span class="under" title="The bottom 30% earn extra gold every day to catch up">Catch-up gold +${g}</span>` : `<span class="under"></span>`;
}
function ritualChip() {
  const used = typeof blessLocked === "function" && blessLocked();
  if (used) return ["", "off", "Weekly ritual already used this war"];
  const picked = typeof planBless === "function" ? planBless() : null;
  if (picked && typeof BLESSINGS === "object" && BLESSINGS[picked]) {
    return ["", "ok", `Weekly ritual active tonight: ${BLESSINGS[picked][0]}`];
  }
  return ["", "ready", "Weekly ritual available (once per war — tap to choose)"];
}
const UIIMG = (n, alt = "") => `<img class="ui" alt="${alt}" src="icons/ui/${n}.webp">`;
function soundIcon(muted) {
  return muted
    ? `<svg class="snd-svg" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 9v6h4l5 4V5L7 9H3z"/><path stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="M16 9l5 6m0-6l-5 6"/></svg>`
    : `<svg class="snd-svg" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 9v6h4l5 4V5L7 9H3z"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>`;
}
function renderTop() {
  const un = typeof unplaced === "function" ? unplaced().filter(id => findUnit(id)).length : 0, rc = ritualChip();
  const muted = typeof MUSIC !== "undefined" && MUSIC.get ? MUSIC.get().muted : false;
  const stat = (act, v, ico, val, title, cls = "") => `<button class="hud-btn ${cls}" data-act="${act}" ${v != null ? `data-v="${v}"` : ""} aria-label="${title}" title="${title}"><span class="ci">${ico}</span>${val ? `<b>${val}</b>` : ""}</button>`;
  const util = (act, v, ico, label, title) => `<button class="hud-ico" data-act="${act}" ${v != null ? `data-v="${v}"` : ""} aria-label="${title}" title="${title}">${ico}<span>${label}</span></button>`;
  const goldShown = mode === "replay" && replay && replay.baseGold != null ? replay.baseGold + (replay.lastGold || 0) : avail();
  document.getElementById("chips").innerHTML =
    `<div class="hud-group hud-status">` +
      stat("open", "day", UIIMG("day"), `${DAY}/7`, "Day of the war and battle countdown") +
      stat("open", "gold", UIIMG("gold"), goldShown, "Gold and tomorrow's income", "gold") +
      stat("opencastle", un ? "deployment" : "recruit", UIIMG("units"), `${armyCount()}/${armyRoom()}${un ? `<sup class="dot">${un}</sup>` : ""}`, un ? `${un} soldier${un === 1 ? "" : "s"} still to place` : "Soldiers, out of the room on the field and in unlocked waves", un ? "hot" : "") +
      stat("ulti", null, UIIMG("ritual"), rc[0], rc[2], "ult " + rc[1]) +
    `</div>` +
    `<div class="hud-group hud-utils">` +
      util("open", "board", UIIMG("board"), "Rank", "Leaderboard") +
      util("rep", null, UIIMG("report"), "Log", "Last battle report") +
      util("audiomute", null, soundIcon(muted), muted ? "Muted" : "Sound", muted ? "Unmute sound" : "Mute sound") +
      util("open", "menu", UIIMG("options"), "Menu", "Settings and menu") +
    `</div>`;
  renderCommands();
}
function autoStartStarting() {
  if (!isLive() || !autoStartOn() || !S || !S.locked) return false;
  if (typeof autoStartCooldownUntil === "function" && autoStartCooldownUntil(LIVE.config) > Date.now()) return false;
  const ck = liveClock(), humans = rosterFor(ck.week).filter(p => !p.bot);
  return humans.length > 0 && humans.every(p => p.uid === LIVE.uid ? S.locked : p.sealedFor === ck.planDay);
}
function dailyPlanStrip() {
  if (!S || (isLive() && LIVE.readOnly)) return "";
  const liveWin = typeof liveStreamAvailable === "function" && liveStreamAvailable();
  if (liveWin) {
    return `<div class="plan-strip"><span class="ps-ok">⚔ Today's battle is in progress · orders unlock when it finishes</span></div>`;
  }
  if (S.locked) return `<div class="plan-strip locked"><span class="ps-ok">${autoStartStarting() ? "⚔ All lords sealed · starting battle…" : `✓ Orders sealed · ${autoStartOn() ? "deadline" : "battle"} in ${countdown()}`}</span></div>`;
  const pills = [];
  const pending = unplaced(), soldiers = pending.filter(p => findUnit(p)).length;
  const hero = pending.includes("champ"), defences = pending.length - soldiers - Number(hero);
  const fp = freePts();
  if (hero) pills.push(`<button class="ps-pill hot" data-act="placepiece" data-v="hero">Place hero</button>`);
  if (soldiers) pills.push(`<button class="ps-pill hot" data-act="sealgo" data-v="deploy">Deploy ${soldiers}</button>`);
  if (defences) pills.push(`<button class="ps-pill hot" data-act="placepiece" data-v="defence">Place ${defences} defence${defences === 1 ? "" : "s"}</button>`);
  if (fp) pills.push(`<button class="ps-pill gold" data-act="openhero">${fp} skill pt${fp === 1 ? "" : "s"}</button>`);
  try { if (cxOpen()) pills.push(`<button class="ps-pill gold" data-act="opentoday">Contract</button>`); } catch (e) {}
  try { if (!targetsReady()) pills.push(`<button class="ps-pill hot" data-act="sealgo" data-v="strategy">Targets</button>`); } catch (e) {}
  if (!pills.length) return `<div class="plan-strip ready"><span class="ps-ok">✓ ${autoStartOn() ? "Ready to seal your orders" : "Ready for tonight's siege"}</span></div>`;
  return `<div class="plan-strip"><span class="ps-lbl">Today</span><div class="ps-list">${pills.join("")}</div></div>`;
}
function renderCommands() {
  const liveWin = typeof liveStreamAvailable === "function" && liveStreamAvailable();
  const rehearse = `<button class="sealbar rehearse" data-act="battle"><b>REHEARSE</b><small>test battle</small></button>`;
  const seal = liveWin
    ? `<button class="sealbar wax" data-act="rejoinstream"><b>WATCH LIVE</b><small>battle in progress</small></button>`
    : `<button class="sealbar ${S.locked ? "sealed" : "wax"}" data-act="open" data-v="seal"><b>${S.locked ? "ORDERS SEALED ✓" : S.sealedSnap && isLive() ? "SEAL NEW ORDERS" : "SEAL ORDERS"}</b><small>${S.locked ? "tap to review" : S.sealedSnap && isLive() ? "previous orders still stand" : autoStartOn() ? `Auto-advance · ${countdown()} left` : countdown()}</small></button>`;
  const nb = (act, v, ico, label, extra = "") => `<button class="nb2" data-act="${act}" ${v != null ? `data-v="${v}"` : ""}><span class="ni">${ico}</span><span>${label}${extra}</span></button>`;
  document.getElementById("cmdbar").innerHTML =
    `<div class="dock-shell">${dailyPlanStrip()}<div class="dock-nav">` +
      nb("opencastle", "keep", UIIMG("base"), "Base") +
      nb("opencastle", "recruit", UIIMG("army"), "Army") +
      nb("openhero", null, S.cls ? UIIMG("hero_" + S.cls) : "🧙", "Hero", freePts() ? `<sup class="dot">${freePts()}</sup>` : "") +
      nb("openorders", "ord", UIIMG("orders"), "Orders", cxOpen() ? `<sup class="dot">!</sup>` : "") +
      nb("openorders", "alli", UIIMG("allies"), "Allies", pendingBacking().length ? '<sup class="dot">!</sup>' : "") +
    `</div><div class="sealrow">${rehearse}${seal}</div></div>`;
}
function renderCamp() {
  const b = document.getElementById("campbtn"); if (!b) return;
  let show = false, n = 0, fresh = false;
  try {
    show = !!S && mode === "plan" && !(isLive() && LIVE.readOnly);
    const bidsN = mercOpen() ? myBids().length : 0;
    const betsN = typeof myBetsCount === "function" ? myBetsCount() : 0;
    n = show ? bidsN + betsN : 0;
    fresh = show && mercOpen() && S.mercSeen !== mercSeenKey();
  } catch (e) {}
  b.hidden = !show; b.classList.remove("pulse");
  const sb = document.getElementById("shopbtn"); if (sb) sb.hidden = !(S && mode === "plan" && !(isLive() && LIVE.readOnly));
  const gb = document.getElementById("giftbtn"); if (gb) gb.hidden = !(S && S.spin && !spinStale() && mode === "plan" && !(isLive() && LIVE.readOnly));
  const rb = document.getElementById("resetplanbtn"); if (rb) { const showReset = !!S && mode === "plan" && !S.lobbyPrep && !S.locked && !sel && !WALL_BUILD && !(isLive() && LIVE.readOnly); rb.hidden = !showReset; if (showReset) rb.disabled = !hasPlanChanges(); }
  const bd = b.querySelector(".cbadge"); bd.hidden = !n; bd.textContent = n;
  // the Daily Noticeboard (the ! above the map): the next battle's twist, the alliance changes at the last battle, and
  // buttons to the day's contracts and targets. It pulses each new day, and until a contract and a target are picked.
  const tb = document.getElementById("twistbtn"), tp = document.getElementById("twistpop"); let on = false, tw = null;
  try { on = !!S && mode === "plan" && !S.lobbyPrep; tw = on && contractsOn() ? myTwist() : null; } catch (e) {}
  if (tb) { tb.hidden = !on; tb.classList.toggle("fresh", on && (S.twSeen !== planDayKey() || cxOpen() || (!S.locked && !targetsReady()))); }
  if (tp) { tp.hidden = !(on && TWIST_POP); if (!tp.hidden) tp.innerHTML = noticeboardHTML(tw); }
}
function noticeboardHTML(tw) {
  const c = contractParse(S.contract);
  let ally = ""; try { const ev = lastAllyChanges(); if (ev) { const { byId, me } = knownAlliances(), line = allyLineFn(byId, me);
    ally = `<div class="nbsec"><small>Alliances since the last battle</small>${ev.length ? `<ul>${ev.map(e => `<li>${line(e)}</li>`).join("")}</ul>` : `<p class="muted">No changes.</p>`}</div>`; } } catch (e) {}
  const cx = myOffers().length ? `<div><button class="btn small" data-act="opentoday">Daily Contract</button>${c ? `<small>${esc(c.c.name)}</small>` : ""}</div>` : "";
  const tgb = `<div><button class="btn small" data-act="sealgo" data-v="strategy">Daily Target</button>${targetsReady() ? `<small>✓ ${S.lists.hostile.length} selected</small>` : ""}</div>`;
  let btySec = "";
  if (typeof activeBounties === "function") {
    const pb = activeBounties(), entries = Object.entries(pb).sort((a, b) => b[1] - a[1]);
    if (entries.length) {
      const nmOf = id => (id === (isLive() ? LIVE.uid : "you") ? "You" : (typeof cxName === "function" ? cxName(id) : id));
      const lines = entries.map(([id, g]) => `<li><b>${esc(nmOf(id))}</b> — <b>${g}g</b> castle bounty</li>`).join("");
      btySec = `<div class="nbsec"><small>Tavern Bounty Board</small><ul>${lines}</ul><button class="btn small" data-act="openbounties">Open Bounty Board</button></div>`;
    }
  }
  const dayNo = isLive() ? liveClock().dayNo : DAY;
  const nbHasHill = typeof mapHasHill !== "function" || mapHasHill(typeof CURRENT_MAP_ID === "string" ? CURRENT_MAP_ID : "classic");
  const day1 = dayNo <= 1, eff = day1 ? `<p class="nbwel"><b>Welcome to the first day of the war!</b> Set your castle, raise your army and seal your orders. The daily effects begin tomorrow.</p>` : tw ? twistStripHTML(false, true) : "";
  const mult = dayNo === 7
    ? `<p class="twistnote"><b>Day 7 Finale:</b> Top 3 placement pays 5 / 3 / 2${nbHasHill ? `, King of the Hill pays +${HILL_PTS_FINALE},` : ""} and destroying the 1st-place leader's castle pays +${KINGSLAYER_PTS} Kingslayer.</p>`
    : dayNo >= KINGSLAYER_FROM_DAY
      ? `<p class="twistnote"><b>Kingslayer active:</b> Destroying the 1st-place leader's castle pays +${KINGSLAYER_PTS} bonus points every day.</p>`
      : "";
  let mercSec = "";
  if (typeof mercOpen === "function" && mercOpen()) {
    const headId = typeof mercToday === "function" ? mercToday().head : (typeof mercHeadline === "function" ? mercHeadline(dayNo) : null);
    const hm = headId && MERCS[headId];
    if (hm) {
      const bid = typeof myBids === "function" ? myBids()[0] : null;
      const bidNote = bid ? `<p class="muted">Your max bid: <b>${esc(MERCS[bid[0]].name)}</b> (${bid[1].gold}g)</p>` : "";
      const spr = typeof mercSprites === "function" ? mercSprites(hm) : (hm.units && hm.units[0] && typeof spriteURL === "function" ? `<span class="munit"><img alt="" src="${spriteURL(hm.units[0])}"></span>` : "");
      mercSec = `<div class="nbsec"><small>New mercenary arrived</small><div class="nb-merc">${spr ? `<span class="nb-merc-spr">${spr}</span>` : ""}<p><b>${esc(hm.name)}</b> (from ${hm.min}g) — ${esc(hm.note)}</p></div>${bidNote}<button class="btn small" data-act="openmercs">Bid on Mercenaries</button></div>`;
    }
  }
  let teamBtySec = "";
  if (typeof modeTeams === "function" && typeof teamBountyHero === "function") {
    try {
      let st = null, tg = null;
      if (isLive() && typeof wModeTeams === "function" && typeof wTeamWinStreak === "function") {
        const ck = liveClock(), ft = wModeTeams(LIVE, ck.week);
        st = ft ? wTeamWinStreak(LIVE, ck.week, ck.planDay, ft) : null;
        tg = typeof fixedTeamGroupsFor === "function" ? fixedTeamGroupsFor(rosterFor(ck.week).map(p => p.uid), LIVE.config?.modeId) : null;
      } else if (!isLive() && S && S.pHist && typeof practiceModeId === "function") {
        const mId = practiceModeId(), uids = ["you", ...BOTS.map(b => b.id)];
        const ft = modeTeams(uids, mId);
        if (ft && ft.length) {
          let streak = 0, teamId = null;
          for (let d = DAY - 1; d >= 1; d--) {
            const b = S.pHist["day" + d]; if (!b || !b.results) break;
            const byPid = Object.fromEntries(b.results.map(r => [r.pid, r.points || 0]));
            const ranked = ft.map(t => ({ id: t.id, pts: t.pids.reduce((s, u) => s + (byPid[u] || 0), 0) })).sort((a, b2) => b2.pts - a.pts);
            if (!ranked[0] || ranked[0].pts <= 0 || (ranked[1] && ranked[1].pts === ranked[0].pts)) break;
            if (!teamId) { teamId = ranked[0].id; streak = 1; }
            else if (ranked[0].id === teamId) streak++;
            else break;
          }
          if (streak > 0 && teamId) st = { teamId, streak };
          tg = typeof fixedTeamGroupsFor === "function" ? fixedTeamGroupsFor(uids, mId) : null;
        }
      }
      if (st && st.streak > 0) {
        const tObj = tg && tg.find(g => g.id === st.teamId);
        const tName = (tObj && tObj.name) || "The leading team";
        teamBtySec = `<div class="nbsec"><small>Team Streak Bounty (×${st.streak})</small><p><b>${esc(tName)}</b> have won ${st.streak} day${st.streak === 1 ? "" : "s"} in a row. Slaying their heroes pays <b>+${teamBountyHero(st.streak)}g</b> and razing their castles pays <b>+${teamBountyCastle(st.streak)}g</b>.</p></div>`;
      }
    } catch (e) {}
  }
  return `<h3 class="nbh">Daily Noticeboard</h3>${eff}${mult}${teamBtySec}${mercSec}${btySec}${ally}<div class="twcx">${cx}${tgb}</div><small class="muted">Tap anywhere to close</small>`;
}
// a day of this war that passed without a battle (the server counted fewer than two lords): said plainly instead of leaving lords waiting
function skippedNote() { if (!isLive() || !LIVE.config) return ""; const ck = liveClock(), sk = (LIVE.config.skipDays || []).filter(d => d === addDays(ck.planDay, -1) && !LIVE.battles[d]); // only the last day, so it never crowds out the usual hints for long
  return sk.length ? `No battle was fought on day ${weekdayOf(sk[0])}: the server counted fewer than two lords.${window.DS && DS.isHost() ? ` <button data-act="dsresolve">Battle status</button>` : ""}` : ""; }
function renderHint() {
  renderCamp();
  const h = document.getElementById("hint");
  if (isLive() && LIVE.readOnly) h.innerHTML = "Read-only view of this war.";
  else if (typeof liveStreamAvailable === "function" && liveStreamAvailable()) h.innerHTML = "";
  else if (skippedNote()) h.innerHTML = skippedNote();
  else if (battlePending()) h.innerHTML = `The battle is being fought… results arrive within a few minutes.${window.DS && DS.isHost() ? ` <button data-act="dsresolve">Battle status</button>` : ""}`;
  else if (autoStartStarting()) h.textContent = "All lords sealed — starting today's battle…";
  else if (S.locked && autoStartOn()) h.textContent = autoStartNote(LIVE.config);
  else if (S.locked) h.innerHTML = isLive() ? `Orders sealed. The battle is fought at ${lockLabel(LIVE.config)}.` : "Orders sealed. The battle plays out at dusk.";
  else if (WALL_BUILD?.sell) h.innerHTML = 'Tap a highlighted wall to sell it. <button data-act="wdone">Cancel</button>';
  else if (WALL_BUILD) h.innerHTML = `Building walls: tap a glowing tile (${WALL_COST}g each, ${S.walls.length} of ${wallLimit(ctNow())}) ${ctNow() < 3 ? `<button data-act="wturn">Turn ${WALL_BUILD.dir === "h" ? "│" : "─"}</button>` : ""} <button data-act="wdone">Done</button>`;
  else if (sel) h.innerHTML = `${placedAt(sel) ? "Move" : "Place"} <b>${esc(pieceName(sel))}</b> on a glowing tile <button data-act="cancel">Cancel</button>`;
  else h.innerHTML = "";
}
function renderTray() { // only the pieces still waiting to be placed; the army count lives on the top bar
  const up = unplaced(), t = document.getElementById("tray");
  t.innerHTML = up.map(p => `<button class="chip${sel === p ? " on" : ""}" data-act="pick" data-v="${p}" ${dis()}><img class="${findWall(p) ? "wide" : ""}" alt="" src="${pieceImg(p)}">${esc(pieceName(p).replace(" (your hero)", ""))}</button>`).join("");
  t.classList.toggle("none", !up.length);
}

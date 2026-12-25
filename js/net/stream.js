// During a friends battle the server clock owns the screen. The server publishes
// one window for every viewer, including those joining during Day 7's next lobby.
let streamAlarm = null, streamDismissed = null;
const STREAM_WAIT_MS = 10 * 60000; // two scheduled sweeps, matching functions/lib/clock.js
const STREAM_VIEWER_TTL_MS = 90000;
const STREAM_HEARTBEAT_MS = 30000;
// Use the server time measured on connection, including on phones whose clock is ahead.
function streamNow() { return LIVE.db?.serverNow?.() ?? Date.now(); }
function isStreamDismissed(win) {
  return !!(streamDismissed && win && streamDismissed.db === LIVE.db && streamDismissed.uid === LIVE.uid &&
    streamDismissed.war === win.war && streamDismissed.day === win.day);
}
function liveStreamAvailable() {
  const now = streamNow(), cfg = WAR_VIEW ? WAR_VIEW.cfg : LIVE.config;
  if (!LIVE.db?.serverBattles || !LIVE.uid || !cfg || (gameMode === "practice" && PRACTICE_PICKED)) return null;
  const win = battleWindow(cfg, now);
  return win && win.startsAt && now < win.endsAt && isStreamDismissed(win) ? win : null;
}
function battleWindow(cfg, now) {
  const stream = cfg?.battleStream, war = cfg?.war || 1;
  if (stream && (stream.war === war || stream.war === war - 1) && now < stream.endsAt) return stream;
  if (!cfg?.startDate || !cfg.planDay || cfg.clockWar !== war || dayDiff(cfg.planDay, cfg.startDate) >= 7) return null;
  const lock = lockInstant(cfg.planDay, cfg.tz, cfg.lockHour) - (cfg.testSkew || 0) * 864e5;
  // At the deadline even a device sitting in a menu must stop taking orders.
  // Leave host recovery accessible if the scheduler has failed entirely.
  if (now < lock) return { lock };
  if (now < lock + STREAM_WAIT_MS) return { day: cfg.planDay, war, endsAt: lock + STREAM_WAIT_MS };
  return null;
}

function startStreamViewerWatch(s) {
  if (!s.war || !s.day || s.unsubViewers || !LIVE.db?.watchStreamViewers) return;
  s.unsubViewers = LIVE.db.watchStreamViewers(s.war, s.day, list => {
    if (LIVE.stream !== s) return;
    s.viewers = list;
    updateStreamViewers(s);
  });
}

function startStreamPresence(s) {
  if (!s.war || !s.day || s.presenceActive || !LIVE.db?.setStreamViewer) return;
  s.presenceActive = true;
  LIVE.db.setStreamViewer(s.war, s.day);
  s.heartbeat = setInterval(() => {
    if (LIVE.stream !== s) return;
    LIVE.db?.setStreamViewer?.(s.war, s.day);
    updateStreamViewers(s);
  }, STREAM_HEARTBEAT_MS);
  s.onPageHide = () => { s.db?.clearStreamViewer?.(); };
  window.addEventListener("pagehide", s.onPageHide);
}

function stopStreamPresence(s) {
  clearInterval(s.heartbeat);
  s.heartbeat = null;
  if (s.onPageHide) {
    window.removeEventListener("pagehide", s.onPageHide);
    s.onPageHide = null;
  }
  if (s.unsubViewers) {
    try { s.unsubViewers(); } catch (_) {}
    s.unsubViewers = null;
  }
  if (s.presenceActive) {
    s.presenceActive = false;
    s.db?.clearStreamViewer?.();
  }
}

function activeViewerCounts(s) {
  const now = streamNow();
  const myUid = (typeof window !== "undefined" && window.DS?.user?.uid) || s.uid;
  const active = (s.viewers || []).filter(v => !v.at || now - v.at <= STREAM_VIEWER_TTL_MS);
  const others = active.filter(v => v.uid !== myUid).length;
  return { total: active.length, others };
}

function viewerLabel(s, inPlayer) {
  if (!Array.isArray(s.viewers)) return "";
  const { total, others } = activeViewerCounts(s);
  if (inPlayer) {
    if (others === 0) return "Just you";
    return others === 1 ? "1 other viewing" : `${others} others viewing`;
  }
  if (total === 0) return "No one else viewing yet";
  return total === 1 ? "1 lord viewing now" : `${total} lords viewing now`;
}

function updateStreamViewers(s) {
  if (LIVE.stream !== s) return;
  if (replay?.stream && s.ready) {
    const status = document.getElementById("stream-status");
    const v = viewerLabel(s, true);
    const text = "Day " + s.ready.battle.day + (v ? " · " + v : "");
    if (status && status.textContent !== text) status.textContent = text;
  } else if (s.prompt) {
    const el = document.getElementById("stream-viewers-menu");
    if (el) {
      const v = viewerLabel(s, false);
      el.textContent = v;
      el.hidden = !v;
    }
  }
}

function clearBattleStream() {
  clearTimeout(streamAlarm);
  const s = LIVE.stream;
  if (!s) return;
  clearTimeout(s.retry);
  stopStreamPresence(s);
  LIVE.stream = null;
  replay = sheet = reportBack = camTarget = null;
  mode = "plan";
  document.body.classList.remove("battle-stream", "inreplay");
  ptrs.clear(); pinch = drag = null;
  cvs.setAttribute("aria-label", s.mapLabel);
  const home = document.querySelector('.zoom [data-act="zhome"]');
  home.setAttribute("aria-label", s.homeLabel); home.title = s.homeTitle;
  document.getElementById("rbar").replaceChildren();
  const status = document.getElementById("stream-status");
  status.hidden = true;
  status.replaceChildren();
  document.getElementById("ctrack").hidden = true;
  document.getElementById("ud").hidden = true;
  document.getElementById("udtip").hidden = true;
  if (s.map) restoreMap(s.map);
}

function leaveBattleStream(s, { openReport = false } = {}) {
  if (LIVE.stream !== s) return;
  const { day, war, endsAt } = s;
  const connected = LIVE.db?.serverBattles && LIVE.uid && LIVE.config;
  if (endsAt && streamNow() < endsAt) {
    streamDismissed = { db: LIVE.db, uid: LIVE.uid, war, day };
    clearTimeout(streamAlarm);
    streamAlarm = setTimeout(() => {
      if (isStreamDismissed({ war, day })) streamDismissed = null;
      if (typeof render === "function") render();
      if (typeof queueSave === "function" && isLive() && !LIVE.readOnly) queueSave(true);
    }, Math.max(500, endsAt - streamNow() + 600));
  }
  clearBattleStream();
  if (connected && !LIVE.players[LIVE.uid]) {
    gameMode = "practice"; enterPractice();
    sheet = { type: "game" };
    render();
    return;
  }
  if (connected) {
    if (LIVE.prevWar?.war === war) {
      try { localStorage.setItem(WAREND_SEEN() + ".r", "1"); } catch (_) {}
      if (openReport) { openWarEnd(); return; }
    } else if (LIVE.battles[day] && LIVE.players[LIVE.uid]) {
      try { localStorage.setItem(seenKey(), day); } catch (_) {}
      if (openReport) {
        reportBack = day;
        sheet = { type: "report", id: day };
      }
    }
  }
  liveChanged();
}

function enterBattleStream(windowInfo, joining) {
  // Interrupt even a rehearsal, a previous war's replay or a partly completed tour.
  if (WAR_VIEW) viewPrevWar(false);
  else if (replay?.planningMap) restoreMap(replay.planningMap);
  if (gameMode === "practice") {
    PRACTICE_S = S;
    gameMode = "friends";
    if (LIVE_S) S = LIVE_S;
  }
  const choose = !!windowInfo.startsAt && (joining || !LIVE.stateLoaded || sheet?.type === "title");
  const s = LIVE.stream = { ...windowInfo, db: LIVE.db, uid: LIVE.uid, choose, viewers: null };
  clearTimeout(PREP_TIMER);
  clearTimeout(saveTimer); saveTimer = null;
  yieldToReport();
  replay = sheet = reportBack = camTarget = sel = psel = PSELL = WALL_BUILD = null;
  mode = "battle";
  TWIST_POP = false; PLACE_Q.length = 0;
  ptrs.clear(); pinch = drag = null;
  heldSelect = null; sheetBehind = false;
  document.activeElement?.blur();
  document.querySelectorAll("#intro, #heropick, #wiz, #wizring, .rapfx, .tvfx, .victory, .tbrand, .standfx, .crowning, .prepnote").forEach(el => el.remove());
  document.getElementById("toast").hidden = true;
  document.getElementById("ud").hidden = true;
  document.getElementById("udtip").hidden = true;
  document.getElementById("rbar").replaceChildren();
  document.getElementById("ctrack").hidden = true;
  document.body.classList.remove("inreel", "inreplay");
  document.body.classList.add("battle-stream");
  s.mapLabel = cvs.getAttribute("aria-label");
  cvs.setAttribute("aria-label", "Live battlefield. Drag to pan, pinch or use the buttons to zoom. Tap any unit or castle for details.");
  const home = document.querySelector('.zoom [data-act="zhome"]');
  s.homeLabel = home.getAttribute("aria-label"); s.homeTitle = home.title;
  home.setAttribute("aria-label", "Follow my hero"); home.title = "Follow my hero";
  const status = document.getElementById("stream-status");
  status.hidden = false;
  status.textContent = "Preparing the battle…";
  startStreamViewerWatch(s);
  return s;
}

async function loadBattleStream(s, battle) {
  s.loading = true;
  try {
    const saved = savedBattle(s.day, battle);
    const { res, hash } = await runSavedReplay(s.day, battle, saved);
    if (LIVE.stream !== s || streamNow() >= s.endsAt) return;
    verifyReplayResult(s.day, battle, hash);
    res.names = Object.fromEntries(saved.plans.map(p => [p.pid, nameOf(p.pid)]));
    s.ready = { res, battle };
  } catch (error) {
    if (LIVE.stream !== s) return;
    console.warn("Daily Siege battle stream unavailable", error);
    document.getElementById("stream-status").textContent = "Reconnecting to the battle…";
    // No fallback to unverified playback or to the results before the final frame.
    s.retry = setTimeout(() => {
      if (LIVE.stream === s) { s.loading = false; liveChanged(); }
    }, 5000);
    return;
  }
  liveChanged();
}

function syncBattleStream(joining = false) {
  clearTimeout(streamAlarm);
  const now = streamNow(), cfg = WAR_VIEW ? WAR_VIEW.cfg : LIVE.config;
  const connected = LIVE.db?.serverBattles && LIVE.uid && cfg && !(gameMode === "practice" && PRACTICE_PICKED);
  const next = connected && battleWindow(cfg, now);
  if (joining) streamDismissed = null;
  let s = LIVE.stream;
  if (s && (s.db !== LIVE.db || s.uid !== LIVE.uid || s.day !== next?.day || s.war !== next?.war)) {
    const watched = replay?.stream && now >= s.endsAt && s.db === LIVE.db && s.uid === LIVE.uid;
    // Don't spoil the finish for someone who paused or started at the beginning.
    // Once the shared clock ends, they can finish watching or open the report.
    if (watched && !replay.atLive && !s.leave && connected && !next?.day) {
      s.ended = true;
      if (next?.lock) streamAlarm = setTimeout(liveChanged, Math.min(2147483647, next.lock - now));
      return true;
    }
    clearBattleStream();
    if (connected && !LIVE.players[LIVE.uid]) {
      gameMode = "practice"; enterPractice();
      sheet = { type: "game" };
    }
    if (watched && connected) {
      if (LIVE.prevWar?.war === s.war) {
        try { localStorage.setItem(WAREND_SEEN() + ".r", "1"); } catch (_) {}
      } else if (LIVE.battles[s.day] && LIVE.players[LIVE.uid]) {
        try { localStorage.setItem(seenKey(), s.day); } catch (_) {}
        reportBack = s.day;
        sheet = { type: "report", id: s.day };
      }
    }
    s = null;
  }
  if (!next) { streamDismissed = null; return false; }
  const wakeAt = next.lock || (now < next.startsAt ? next.startsAt : next.endsAt);
  streamAlarm = setTimeout(liveChanged, Math.min(2147483647, wakeAt - now));
  if (next.lock) return false;
  if (!s && isStreamDismissed(next)) return false;
  if (!s) s = enterBattleStream(next, joining);
  // Result snapshot, game clock and next-war lobby can arrive in any order.
  if (!next.startsAt) return true;
  s.startsAt = next.startsAt; s.endsAt = next.endsAt;
  if (replay?.stream) return true;
  const battle = (s.war === cfg.war ? LIVE.battles : LIVE.prevWar?.battles)?.[s.day];
  if (!s.loading && battle?.inputs && (battle.war || 1) === s.war) loadBattleStream(s, battle);
  if (s.ready && now >= s.startsAt && !s.prompt) {
    if (s.choose) offerStreamStart(s);
    else playStream(s, true);
  }
  return true;
}

function offerStreamStart(s) {
  s.prompt = true;
  const el = document.getElementById("stream-status");
  el.innerHTML = `<div class="stream-choice">
    <img src="icons/ui/castle3.webp" alt="">
    <span>Day ${s.ready.battle.day}</span>
    <h2>Battle in progress</h2>
    <p class="stream-viewers" id="stream-viewers-menu" hidden></p>
    <button class="btn wax" id="stream-live">Watch live</button>
    <button class="btn wood" id="stream-beginning">Watch replay</button>
    <button class="btn" id="stream-skip">Skip to scoreboard</button>
  </div>`;
  el.querySelector("#stream-live").onclick = () => playStream(s, true);
  el.querySelector("#stream-beginning").onclick = () => playStream(s, false);
  el.querySelector("#stream-skip").onclick = () => leaveBattleStream(s, { openReport: true });
  updateStreamViewers(s);
}

function playStream(s, live) {
  if (s !== LIVE.stream || streamNow() >= s.endsAt) { liveChanged(); return; }
  const { res, battle } = s.ready;
  s.map = currentMap();
  const vtime = live ? streamLimit(s) : 0, time = replayTimelineAt(res, vtime).simT;
  replay = { res, day: s.day, time, vtime, speed: 1, playing: true, atLive: live, auto: true, stream: true };
  mode = "replay";
  document.body.classList.add("inreplay");
  document.getElementById("stream-status").textContent = "Day " + battle.day;
  startStreamPresence(s);
  updateStreamViewers(s);
  buildStreamControls(s);
  layoutFor(s.day, battle);
  resize(); autoCam(); updateInspector(); MUSIC.sync();
}

function streamLimit(s) {
  const total = replayTotalDur(s.ready.res);
  return s.ended ? total : Math.max(0, Math.min(total, (streamNow() - s.startsAt) / 1000));
}

// Every input and every playback frame uses the same ceiling. The scrubber
// represents only what has aired, so it never reveals the length of the fight.
function streamPosition(s, wanted) {
  const limit = streamLimit(s);
  replay.atLive = replay.playing && wanted >= limit;
  if (replay.atLive) replay.speed = 1;
  return Math.max(0, Math.min(limit, wanted));
}

function buildStreamControls(s) {
  const bar = document.getElementById("rbar");
  bar.hidden = false;
  bar.innerHTML = `<div class="rscrub-row">
      <span id="stream-time" class="rtime"></span>
      <input id="stream-seek" type="range" min="0" step="any" aria-label="Battle time">
      <span id="stream-clock" class="rtime"></span>
    </div>
    <div class="stream-buttons">
      <button class="rbtn" id="stream-back" aria-label="Rewind 10 seconds">−10s</button>
      <button class="rbtn" id="stream-play" aria-label="Pause">❚❚</button>
      <button class="rbtn" id="stream-forward" aria-label="Forward 10 seconds">+10s</button>
      <button class="rbtn" id="stream-speed" aria-label="Playback speed">1×</button>
      <button class="rbtn rauto" data-act="rauto" id="rauto" aria-label="Auto camera">Auto</button>
      <button class="rbtn" id="stream-jump">Live</button>
      <button class="rbtn leave" id="stream-leave">Leave</button>
    </div>`;
  const control = id => bar.querySelector("#stream-" + id);
  const seek = t => {
    replay.vtime = streamPosition(s, t);
    replay.time = replayTimelineAt(replay.res, replay.vtime).simT;
    replay.camMode = null; replay.fi = null;
    updateStreamControls(s);
    updateInspector();
  };
  s.seek = control("seek");
  s.seek.oninput = () => seek(s.seek.valueAsNumber);
  control("back").onclick = () => seek(replay.vtime - 10);
  control("forward").onclick = () => seek(replay.vtime + 10);
  control("play").onclick = () => { replay.playing = !replay.playing; seek(replay.vtime); };
  control("speed").onclick = () => {
    replay.speed = replay.speed === 4 ? 1 : replay.speed * 2;
    replay.playing = true; seek(replay.vtime);
  };
  control("jump").onclick = () => {
    if (s.ended) { s.leave = true; liveChanged(); return; }
    replay.playing = true; seek(Infinity);
  };
  control("leave").onclick = () => leaveBattleStream(s, { openReport: false });
  updateStreamControls(s);
}

function updateStreamControls(s) {
  updateReplayCameraButton();
  const limit = streamLimit(s);
  s.seek.max = limit;
  s.seek.value = replay.vtime;
  const key = [Math.floor(replay.vtime), Math.floor(limit), replay.playing, replay.speed, replay.atLive, s.ended].join();
  if (s.display === key) return;
  s.display = key;
  const control = id => document.getElementById("stream-" + id);
  control("time").textContent = fmt(replay.vtime);
  control("clock").textContent = fmt(limit);
  control("play").textContent = replay.playing ? "❚❚" : "▶";
  control("play").setAttribute("aria-label", replay.playing ? "Pause" : "Play");
  control("speed").textContent = replay.speed + "×";
  control("speed").disabled = control("forward").disabled = replay.atLive;
  const jump = control("jump");
  jump.classList.toggle("on", replay.atLive && !s.ended);
  jump.textContent = s.ended ? "Results" : replay.atLive ? "Live" : "Go live";
}

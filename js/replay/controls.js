// Auto camera and replay controls

// auto camera: stay on your hero, cut to the keep while it is under attack, then follow the hero back out
const AUTO_ZOOM_STEP = 1.35;
// how far the viewer has zoomed the auto camera from its own framing; it starts at the camera's regular zoom
const AUTO_ZOOM_START = 1 / (AUTO_ZOOM_STEP * AUTO_ZOOM_STEP); // replays start two zoom steps further out than the camera's framing, so more of the field is in view
function autoZoomMul() { if (replay.zmul == null) replay.zmul = AUTO_ZOOM_START; return replay.zmul; }
function autoZoomBy(k) { const b = replay.zbase || 1.7; replay.zmul = Math.max(minZoom() / b, Math.min(MAX_ZOOM / b, autoZoomMul() * k)); }
function autoCam() {
  const R = replay.res, f = replayFrameAt(replay.time); if (!f) return;
  { const hi = followIdx(); if (replay.hi !== hi) { replay.hi = hi; const fp = hi >= 0 ? R.meta[hi].pid : R.me; replay.ci = R.meta.findIndex(m => m.pid === fp && m.kind === "castle"); replay.camMode = null; } } // the followed hero (your own unless you picked another)
  const hb = replay.hi * 4, cb = replay.ci * 4, f0 = replayFrameAt(Math.max(0, replay.time - 3));
  const castleAlive = replay.ci >= 0 && f.d[cb + 2] > 0, heroDown = replay.hi < 0 || (f.d[hb + 3] & 1);
  // Don't let an automatic keep cut hide a cast the viewer just chose to see.
  const focus = replay.castFocus;
  if (focus && (focus.index !== replay.hi || replay.time < focus.time || replay.time >= focus.time + 3)) replay.castFocus = null;
  const hit = !replay.castFocus && castleAlive && f0.d[cb + 2] - f.d[cb + 2] >= 1, arena = !!(R.sudden && replay.time >= R.sudden.t0);
  // my lord is out of the fight: follow another living hero (the one already followed, else the one nearest the middle), so zoom still works
  const up = i => i >= 0 && R.meta[i] && R.meta[i].kind === "champ" && !(f.d[i * 4 + 3] & 1);
  let fi = -1; if (heroDown && !castleAlive && !arena) { fi = up(replay.fi) ? replay.fi : -1; if (fi < 0) { let bd = 1e9; R.meta.forEach((m, i) => { if (!up(i)) return; const dd = Math.hypot(f.d[i * 4] - N / 2, f.d[i * 4 + 1] - N / 2); if (dd < bd) { bd = dd; fi = i; } }); } replay.fi = fi; }
  const betray = typeof activeBetrayals === "function" ? activeBetrayals(R, replay.time).find(h => replay.time < h.t + 2.0) : null;
  const mode = betray ? "betray" : arena ? "arena" : (replay.camLock === "keep" && replay.ci >= 0) ? "base" : hit ? "base" : heroDown ? (castleAlive ? "base" : fi >= 0 ? "other" : "field") : "hero";
  let x, y, z = 1.7;
  if (mode === "betray") {
    const ti = R.meta.findIndex(m => m.pid === betray.pid && m.kind === "champ");
    const tci = R.meta.findIndex(m => m.pid === betray.pid && m.kind === "castle");
    if (ti >= 0 && !(f.d[ti * 4 + 3] & 1)) { x = f.d[ti * 4]; y = f.d[ti * 4 + 1]; }
    else if (tci >= 0) { x = f.d[tci * 4]; y = f.d[tci * 4 + 1]; }
    else { x = betray.x; y = betray.y; }
    z = 1.45;
  } else if (mode === "arena") { // the whole arena and every army in one screen
    const E = (R.sudden.r || sdArenaR(R.order.length, false)) + 1, fit = Math.min(vw, vh * .8) / (2 * E * ts); z = Math.max(minZoom(), Math.min(2.6, fit)); x = N / 2; y = N / 2 + .3; } // centred, so the countdown sits over the middle of the arena
  else if (mode === "base") { x = f.d[cb]; y = f.d[cb + 1]; z = 1.35; } else if (mode === "hero") { x = f.d[hb]; y = f.d[hb + 1]; } else if (mode === "other") { x = f.d[fi * 4]; y = f.d[fi * 4 + 1]; } else { x = y = 0; z = 0; }
  if (mode !== "field" && !(Number.isFinite(x) && Number.isFinite(y))) return; // nothing to follow yet (the first frame has no positions)
  if (z) { replay.zbase = z; z *= mode === "arena" ? autoZoomMul() / AUTO_ZOOM_START : autoZoomMul(); } // the arena already fits the whole ring // the viewer's own zoom is kept on top of the camera's, so zooming does not break the auto camera
  const slowPan = mode === "betray" || replay.camMode === "betray";
  if (mode === "field") { flyTo(W / 2, W / 2, 0, slowPan ? .05 : 0); }
  else if (slowPan) { flyTo(x * ts, (y - .3) * ts, z, mode === "betray" ? .045 : .055); }
  else if (mode !== replay.camMode) { const zz = Math.max(minZoom(), Math.min(MAX_ZOOM, z)); camTarget = null; Object.assign(cam, { x: x * ts - vw / 2 / zz, y: (y - .3) * ts - vh / 2 / zz, z: zz }); clampCam(); }
  else flyTo(x * ts, (y - .3) * ts, z);
  replay.camMode = mode;
}
function buildReplayUI() {
  const d = typeof replayTotalDur === "function" ? replayTotalDur(replay.res) : replay.res.duration;
  document.getElementById("rbar").innerHTML = `
    <div class="rscrub-row">
      <input type="range" id="rscrub" min="0" max="${d.toFixed(1)}" step="0.1" value="0" aria-label="Battle time">
      <span class="rtime" id="rtime">0:00</span>
    </div>
    <div class="rctl">
      <button class="rbtn on" data-act="rplay" id="rplay" aria-label="Play or pause">❚❚</button>
      <button class="rbtn" data-act="rspeed" id="rspeed" aria-label="Playback speed">1×</button>
      <button class="rbtn rauto" data-act="rauto" id="rauto" aria-label="Auto camera">Auto</button>
      <button class="rbtn" data-act="rreport">Report</button>
      ${isLive() ? "" : `<button class="rbtn" data-act="lab">Stats</button>`}
      <button class="rbtn leave" data-act="rexit">Leave</button>
    </div>
    <ol class="ticker" id="ticker"></ol>`;
  replay.logN = -1; updateReplayUI(); try { resize(); } catch (e) {}
}
// a small castle for every lord down the side of the replay, crossed out when it falls, so the match can be followed without the whole map in view
const CASTLE_SVG = c => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 15V6h2V4h2v2h1V3h2v3h1V4h2v2h2v9H9.5v-3a1.5 1.5 0 0 0-3 0v3z" fill="${c}" stroke="#1e140c" stroke-width="1" stroke-linejoin="round"/></svg>`;
function updateCastleTrack() {
  const el = document.getElementById("ctrack"); if (!el) return;
  if (!replay || mode !== "replay" || replay.reel) { el.hidden = true; replay && (replay.ctKey = null); return; }
  const R = replay.res, f = replayFrameAt(replay.time); if (!f) return;
  if (!replay.ctIdx) replay.ctIdx = R.order.map(pid => [pid, R.meta.findIndex(m => m.pid === pid && m.kind === "castle")]).filter(x => x[1] >= 0);
  const teams = replayTeams(R), act = new Set(replayPairs(R, replay.time).flatMap(k => k.split("|"))), tcol = pid => { const g = teams.find(q => q.ids.includes(pid)); return g && act.has(pid) ? g.col : null; };
  if (!replay.ctSorted) { const rank = pid => { const g = teams.find(q => q.ids.includes(pid)); return g ? g.i : 99; }; replay.ctIdx.sort((a, b) => rank(a[0]) - rank(b[0]) || R.order.indexOf(a[0]) - R.order.indexOf(b[0])); replay.ctSorted = true; } // allies sit side by side down the strip
  const st = replay.ctIdx.map(([pid, i]) => [pid, i * 4 + 2 < f.d.length && f.d[i * 4 + 2] > 0]), key = st.map(x => +x[1]).join("") + "|" + st.map(([pid]) => tcol(pid) || "-").join("");
  el.hidden = false; if (replay.ctKey === key) return; replay.ctKey = key;
  const nm = pid => (R.names && R.names[pid]) || (R.results.find(r => r.pid === pid) || {}).name || "";
  el.innerHTML = st.map(([pid, up]) => `<span class="ct${up ? "" : " down"}${pid === R.me ? " me" : ""}${tcol(pid) ? " team" : ""}"${tcol(pid) ? ` style="--tc:${tcol(pid)}"` : ""} title="${esc(nm(pid))}${up ? "" : " · castle fallen"}${tcol(pid) ? " · allied" : ""}">${CASTLE_SVG((R.colors || {})[pid] || "#888")}</span>`).join("");
}
// the hero the camera follows: the one the viewer picked, else their own
function followIdx() { const R = replay.res; if (replay.follow != null && R.meta[replay.follow] && R.meta[replay.follow].kind === "champ") return replay.follow; return R.meta.findIndex(m => m.pid === R.me && m.kind === "champ"); }
function replayGoldAt(R, time) {
  if (!replay.goldEvs) replay.goldEvs = (R.events || []).filter(e => e.ty === "gold" && e.pid === R.me);
  let sum = 0;
  for (const e of replay.goldEvs) { if (e.t > time) break; sum += e.g; }
  return sum;
}
function updateReplayGold() {
  const pill = document.getElementById("rgold");
  if (!pill) return;
  if (!replay || mode !== "replay" || replay.reel) { pill.hidden = true; return; }
  pill.hidden = false;
  const R = replay.res, earned = replayGoldAt(R, replay.time);
  if (replay.lastGold === earned) return;
  const prev = replay.lastGold, increased = prev != null && earned > prev, delta = increased ? earned - prev : 0;
  replay.lastGold = earned;
  if (replay.baseGold == null) {
    const meRes = (R.results || []).find(r => r.pid === R.me), battleGold = meRes ? (meRes.gold || 0) : 0;
    replay.baseGold = isLive() && replay.day && S.paid?.[replay.day] === 2 ? Math.max(0, avail() - battleGold) : avail();
  }
  const val = document.getElementById("rgoldval"), add = document.getElementById("rgoldadd");
  if (val) val.textContent = replay.baseGold + earned;
  if (add) add.textContent = earned > 0 ? `+${earned}` : "";
  if (increased && delta > 0) { pill.classList.remove("rgold-pop"); void pill.offsetWidth; pill.classList.add("rgold-pop"); }
}
function updateReplayCameraButton() {
  const button = document.getElementById("rauto");
  if (!button || !replay) return;
  const target = replay.res.meta[replay.follow]?.pid;
  const label = !replay.auto ? "Free"
    : replay.camLock === "keep" || replay.camMode === "base" ? "Keep"
    : replay.camMode === "arena" ? "Arena"
    : replay.camMode === "other" ? "Fight"
    : replay.camMode === "field" ? "Field"
    : target && target !== replay.res.me ? replay.res.names?.[target] || "Hero" : "Hero";
  // The glyph renderer replaces the camera emoji with artwork after this frame.
  if (button.dataset.camera !== label) {
    button.dataset.camera = label;
    button.textContent = "🎥 " + label;
    button.setAttribute("aria-label", "Camera · " + label);
  }
  button.classList.toggle("on", !!replay.auto);
}
function updateReplayUI() {
  updateReplayCameraButton();
  if (replay?.stream) { updateInspector(); return; }
  updateCastleTrack();
  updateReplayGold();
  if (!replay) return;
  const totalDur = typeof replayTotalDur === "function" ? replayTotalDur(replay.res) : replay.res.duration;
  if (replay.vtime == null) replay.vtime = replay.time || 0;
  replay.vtime = Math.max(0, Math.min(totalDur, replay.vtime));
  replay.time = Math.max(0, Math.min(replay.res.duration, replay.time));
  const el = document.getElementById("rtime"); if (!el) return;
  el.textContent = `${fmt(replay.time)} / ${fmt(replay.res.duration)}`;
  const sc = document.getElementById("rscrub"); if (sc && document.activeElement !== sc) sc.value = replay.vtime.toFixed(1);
  const rpBtn = document.getElementById("rplay");
  if (rpBtn) { rpBtn.textContent = replay.playing ? "❚❚" : "▶"; rpBtn.className = "rbtn" + (replay.playing ? " on" : ""); }
  document.getElementById("rspeed").textContent = replay.speed + "×";
  const L = replay.res.logs, n = lowerBound(L, replay.time + 1e-6);
  if (n !== replay.logN) {
    replay.logN = n;
    document.getElementById("ticker").innerHTML = L.slice(Math.max(0, n - 1), n).reverse().map((l, j) => `<li class="${l.kind}${j ? "" : " new"}"><span>${fmt(l.t)}</span>${esc(l.msg)}</li>`).join("");
  }
  updateInspector();
  document.getElementById("banner").hidden = true; // announcements show in the ticker below the map, not over the fighting
}

// Highlights reel

// ================= highlights reel =================
// Key moments are flagged by the battle sim (res.hl). The reel picks the best few, then plays each as a short
// directed clip: a title card, the camera on the action, a slow-motion beat at the key instant, and a closing podium.
// what an ultimate achieved, for its caption: " · 1 hero and 6 soldiers fell"
const ultTally = h => { const im = h.impact; if (!im || !(im.heroes || im.units)) return ""; const parts = [im.heroes ? `${im.heroes} hero${im.heroes > 1 ? "es" : ""}` : "", im.units ? `${im.units} soldier${im.units > 1 ? "s" : ""}` : ""].filter(Boolean); return ` · ${parts.join(" and ")} fell`; };
function hlText(h, R) {
  if (h.personal && !h.ab) return ["Your ultimate!", ""];
  const N = p => (R.names && R.names[p]) || "Someone", you = p => p === R.me, V = (p, a, b) => `${N(p)} ${you(p) ? a : b}`;
  const poss = p => (you(p) ? "Your" : N(p) + "'s"), rk = p => (R.ranks && R.ranks[p] ? `#${R.ranks[p]} ` : "");
  switch (h.kind) {
    case "split": return ["The last alliance breaks!", `${[h.pid, ...(h.others || [])].map(p => you(p) ? "You" : N(p)).join(", ")} turn on each other: only one banner can win the war`];
    case "betray": {
      const vs = h.victims && h.victims.length ? h.victims : [h.other];
      const title = h.backedBy ? `${V(h.backedBy, "back", "backs")} ${you(h.pid) ? "you" : N(h.pid)}` : "Betrayal!";
      const vTxt = vs.map(v => you(v) ? "you" : N(v)).join(" and ");
      if (h.bmode === "hero") return [title, `${V(h.pid, "backstab", "backstabs")} ${vTxt}'s hero for half their health`];
      return [title, `${V(h.pid, "turn", "turns")} on ${vTxt} and ${you(h.pid) ? "blow" : "blows"} up ${vs.length > 1 ? "their keeps" : you(vs[0]) ? "your keep" : "their keep"}`];
    }
    case "bomb": return ["Rigged dowry!", `${poss(h.pid)} ${h.gold} gold of barrels explodes in ${you(h.other) ? "your" : N(h.other) + "'s"} castle`];
    case "spree": return [h.streak || "Quad Squad", `${V(h.pid, "cut", "cuts")} down ${h.n} foes in ${Math.max(1, Math.round(h.t2 - h.t0))}s`];
    case "burst": return ["Carnage", `${V(h.pid, "deal", "deals")} ${h.dmg} damage in 3 seconds`];
    case "upset": return ["Underdog upset!", `${you(h.other) ? "You" : rk(h.other) + N(h.other)} ${you(h.other) ? "topple" : "topples"} ${you(h.pid) ? `your castle (${rk(h.pid).trim()})` : rk(h.pid) + N(h.pid) + "'s castle"}`];
    case "revenge": return ["Revenge", `${V(h.other, "burn", "burns")} the traitor ${you(h.pid) ? "you" : N(h.pid)} to the ground`];
    case "fall": return [h.rank && h.rank <= 3 ? "A giant falls" : "A castle falls", `${you(h.pid) ? `Your castle (${rk(h.pid).trim()})` : rk(h.pid) + N(h.pid) + "'s castle"} falls${h.other ? ` to ${N(h.other)}` : ""}`];
    case "giantslayer": return ["Giant slayer", `${you(h.pid) ? "You slay" : rk(h.pid) + N(h.pid) + " slays"} ${you(h.other) ? "your" : rk(h.other) + N(h.other) + "'s"} hero`];
    case "firstblood": return ["First blood", `${V(h.pid, "draw", "draws")} first blood against ${you(h.other) ? "you" : N(h.other)}`];
    case "cart": return ["Powder cart!", `${poss(h.pid)} powder cart goes off${h.castle ? " at a castle" : ""}${h.n ? `, catching ${h.n} soldier${h.n > 1 ? "s" : ""} in the blast` : ""}`];
    case "rapierdrop": return ["Rapier dropped!", `${poss(h.pid)} hero falls and the Divine Rapier lies in the dust`];
    case "rapierget": return ["Rapier seized!", `${V(h.pid, "snatch", "snatches")} up the Divine Rapier`];
    case "frenzy": return ["Desperation Frenzy", `${poss(h.pid)} keep is nearly lost and its defenders fight like demons`];
    case "ult": if (h.gen) return [h.ab + "!", `${poss(h.pid)} ultimate: ${h.ab}${ultTally(h)}`]; return h.ab === "Meteor" ? ["Meteor!", `${poss(h.pid)} Meteor crashes into ${h.n} foes`] : ["Assassinated", `${poss(h.pid)} Rogue executes ${you(h.other) ? "your" : N(h.other) + "'s"} hero`];
    case "winner": if (h.last) return [`${V(h.pid, "win", "wins")} the Daily Siege`, `${h.last.other ? (you(h.last.other) ? "You bring" : N(h.last.other) + " brings") + " down " : ""}${you(h.last.pid) ? "your" : N(h.last.pid) + "'s"} castle${h.last.other ? "" : " falls"}: the last rival is gone`];
      return [`${V(h.pid, "win", "wins")} the Daily Siege`, h.timeout ? "Night falls with the strongest castle standing" : h.clutch ? `Clutch! The castle held on at ${Math.max(1, Math.round(h.hpFrac * 100))}%` : "Last castle standing"];
  }
  return ["", ""];
}
// Include the landing spot and the path of the caster and any summons, even if nobody died.
function clipBox(h, a, b, R) {
  const pts = [[h.x, h.y], ...(h.impact?.pts || [])], track = [];
  const target = R.ultTargets?.[h.pid];
  if (target) pts.push(target);
  // Some casts also flag a later impact at a different position, such as Meteor.
  for (const e of R.hl || []) if (e.kind === "ult" && e.pid === h.pid && e.t !== h.t) pts.push([e.x, e.y]);
  R.meta.forEach((m, i) => {
    if (m.pid === h.pid && (m.kind === "champ" || (m.kind === "summon" && m.born === h.t))) track.push(i * 4);
  });
  for (const f of R.frames || []) {
    if (f.t > b) break;
    if (f.t < a) continue;
    for (const k of track) if (f.d[k] != null && !(f.d[k + 3] & 1)) pts.push([f.d[k], f.d[k + 1]]);
  }
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), pad = 2.2;
  return { x0: Math.min(...xs) - pad, x1: Math.max(...xs) + pad, y0: Math.min(...ys) - pad, y1: Math.max(...ys) + pad };
}
// Reserve one of the daily reel's ultimate slots for this viewer. The war reel uses the saved, shared picks.
function dailyReelMoments(R) {
  const picked = reelMoments(R);
  const t = R.ultTimes?.[R.me];
  if (!Number.isFinite(t)) return picked;
  const mine = h => h.kind === "ult" && h.pid === R.me;
  const events = (R.hl || []).filter(mine), cast = events.find(h => h.t === t) || events[0];
  const personal = { ...cast, kind: "ult", pid: R.me, t, gen: 1, personal: true };
  if (!cast) {
    const k = R.meta.findIndex(m => m.pid === R.me && m.kind === "champ") * 4;
    const frame = R.frames?.find(f => f.t >= t) || R.frames?.at(-1);
    if (k < 0 || !frame) return picked;
    personal.x = frame.d[k]; personal.y = frame.d[k + 1];
  }
  personal.impact = ultImpact(personal, R);
  const rivals = picked.filter(h => h.kind === "ult" && !mine(h))
    .sort((a, b) => b.impact.score - a.impact.score).slice(0, REEL_ULT_MAX - 1);
  const rest = picked.filter(h => h.kind !== "ult");
  return [...rest, ...rivals, personal].sort((a, b) => (a.kind === "winner") - (b.kind === "winner") || a.t - b.t);
}
function buildReel(R, personal = true) {
  const picked = personal ? dailyReelMoments(R) : reelMoments(R);
  const champIdx = pid => R.meta.findIndex(m => m.pid === pid && m.kind === "champ");
  return picked.map(h => {
    const [a0, b0, key] = hlWindow(h), [title, sub] = hlText(h, R);
    // Back up for a last-second cast. Allow delayed attacks such as the final arrow wave at +5.2s to land.
    const a = Math.max(0, h.personal ? Math.min(a0, R.duration - 4) : a0);
    const b = Math.min(R.duration, Math.max(b0, a + 4, h.personal ? h.t + 6.2 : 0));
    const follow = ["spree", "burst", "firstblood", "giantslayer", "rapierdrop", "rapierget"].includes(h.kind) || (h.kind === "ult" && h.ab !== "Meteor") ? champIdx(h.kind === "giantslayer" || h.kind === "firstblood" ? h.other : h.pid) : -1;
    const box = h.kind === "ult" ? clipBox(h, a, b, R) : null;
    return { h, a, b, key, title, sub, follow, box, color: R.colors[h.kind === "fall" || h.kind === "upset" ? (h.other || h.pid) : h.kind === "revenge" ? h.other : h.pid] || "#ffe082" }; });
}
const REEL_CARD = 1.3, REEL_INTRO = 2.2, REEL_OUTRO = 4;
const REEL_ZOOM_OUT = 1.35 ** 3; // the reel's camera sits three zoom steps (the zoom buttons' x1.35) further out than it first did, so more of the action is in view
function startReel(record) {
  if (!replay) return; const clips = warReelClips(buildReel(replay.res, !WAR_REEL));
  if (!clips.length) { if (WAR_REEL && warReelNext()) return; toast("Nothing big happened in this battle."); return; }
  replay.reel = { clips, i: -1, phase: "intro", pt: 0, rec: null }; replay.playing = false; replay.sel = null; sheet = null;
  render(); buildReelUI();
  if (record) startRecording();
}
function stopReel(toRecap) {
  if (!replay || !replay.reel) return; const rec = replay.reel.rec; replay.reel = null;
  replay.vtime = replayVirtualTime(replay.res, replay.time);
  if (rec && rec.mr.state !== "inactive") rec.mr.stop();
  buildReplayUI(); if (WAR_REEL && warReelNext()) return; if (reportBack) leaveBattle(); else if (toRecap) open("results"); else render();
}
// the camera position that keeps a box of tiles in view: [world x px, world y px, zoom]
function boxView(b) { const bw = (b.x1 - b.x0) * ts, bh = (b.y1 - b.y0) * ts, z = Math.max(minZoom(), Math.min(2.2, vw / bw, vh / bh)); return [(b.x0 + b.x1) / 2 * ts, (b.y0 + b.y1) / 2 * ts, z]; }
function reelSpeed(c, time) {
  if (c.h.kind === "betray") return time >= c.h.t && time < betrayalEnd(c.h) ? BETRAY_SLOW : 1;
  const d = time - c.key; return d > -.7 && d < .9 ? .4 : 1;
}
function reelFocus(c, time) {
  if (c.follow >= 0) { const f = replayFrameAt(time), b = c.follow * 4; if (f && f.d[b] != null && !(f.d[b + 3] & 1)) return [f.d[b], f.d[b + 1]]; }
  return [c.h.x, c.h.y];
}
function tickReel(dt) {
  const r = replay.reel; r.pt += dt;
  if (r.phase === "intro" && r.pt >= REEL_INTRO) nextClip(r);
  else if (r.phase === "card" && r.pt >= REEL_CARD) { r.phase = "clip"; r.pt = 0; }
  else if (r.phase === "clip") {
    const c = r.clips[r.i];
    const from = replay.time;
    replay.time = Math.min(c.b, from + dt * reelSpeed(c, from));
    betrayalSting(replay.res, from, replay.time);
    if (c.box) { const [bx, by, bz] = boxView(c.box); flyTo(bx, by, bz); if (replay.time >= c.b) nextClip(r); return; }
    const [x, y] = reelFocus(c, replay.time); flyTo(x * ts, (y - .3) * ts, (c.h.kind === "betray" ? 1.6 : c.h.kind === "winner" || c.h.kind === "fall" || c.h.kind === "upset" || c.h.kind === "revenge" || c.h.kind === "bomb" ? 1.45 : 1.75) / REEL_ZOOM_OUT);
    if (replay.time >= c.b) nextClip(r);
  } else if (r.phase === "outro" && r.pt >= REEL_OUTRO) { const rec = r.rec; stopReel(!rec); }
}
function nextClip(r) {
  r.i++; r.pt = 0;
  if (r.i >= r.clips.length) { r.phase = "outro"; flyTo(W / 2, W / 2, 0); return; }
  const c = r.clips[r.i]; r.phase = "card"; replay.time = c.a;
  const [x, y] = c.box ? boxView(c.box) : reelFocus(c, c.a), z = c.box ? boxView(c.box)[2] : Math.max(minZoom(), Math.min(2.4, 1.6 / REEL_ZOOM_OUT)); camTarget = null; Object.assign(cam, c.box ? { x: x - vw / 2 / z, y: y - vh / 2 / z, z } : { x: x * ts - vw / 2 / z, y: (y - .3) * ts - vh / 2 / z, z }); clampCam();
  const el = document.getElementById("reelstep"); if (el) el.textContent = `${r.i + 1} / ${r.clips.length}`;
}
function buildReelUI() {
  document.getElementById("rbar").innerHTML = `<div class="rctl reelctl"><span class="reeltag">Highlights <b id="reelstep">0 / ${replay.reel.clips.length}</b></span>
    <span id="recdot" class="recdot" hidden>● Recording</span>
    <button class="btn small" data-act="reelskip">Skip</button><button class="btn small wax" data-act="reelstop">Stop</button></div>
    <p class="rtip">Key moments from the battle. The full replay and report are one tap away when it ends.</p>`;
  document.getElementById("banner").hidden = true;
  try { resize(); } catch (e) {}
}
// lower-third captions, title cards and the podium are painted onto the canvas itself so a saved video carries them
// a full-width announcement that slams in, holds, then fades; drawn on the canvas so saved videos carry it
function slamBanner(text, sub, color, age, y, s, hold = 2.2) {
  if (age < 0 || age > hold) return; const a = Math.min(1, age / .12, (hold - age) / .4), pop = age < .3 ? 1 + .7 * (1 - age / .3) ** 2 : 1, serif = "Alegreya, Georgia, serif", H2 = vh, W2 = vw, bh = 78 * s;
  ctx.save(); ctx.globalAlpha = a; const cy = H2 * y;
  ctx.fillStyle = "rgba(18,8,4,.82)"; ctx.fillRect(0, cy - bh / 2, W2, bh); ctx.fillStyle = color; ctx.fillRect(0, cy - bh / 2, W2, 4); ctx.fillRect(0, cy + bh / 2 - 4, W2, 4);
  ctx.translate(W2 / 2, cy - (sub ? 8 * s : 0)); ctx.scale(pop, pop); ctx.textAlign = "center"; ctx.textBaseline = "middle";
  let fs = 46 * s; ctx.font = `800 ${fs}px ${serif}`; while (ctx.measureText(text).width > W2 - 28 && fs > 14) { fs -= 2; ctx.font = `800 ${fs}px ${serif}`; }
  ctx.lineWidth = Math.max(4, fs / 8); ctx.strokeStyle = "rgba(20,8,4,.9)"; ctx.strokeText(text, 0, 0); ctx.fillStyle = lighten(color); ctx.fillText(text, 0, 0);
  if (sub) { ctx.font = `600 ${16 * s}px ${serif}`; ctx.fillStyle = "#fff4d6"; ctx.fillText(sub, 0, fs * .62 + 8 * s, W2 - 24); }
  ctx.restore();
}
function bigBanners(c, s) {
  const h = c.h, R = replay.res, N = p => (R.names && R.names[p]) || "Someone", you = p => p === R.me;
  if (h.kind === "spree") (h.marks || []).forEach((m, i, arr) => { const end = i + 1 < arr.length ? Math.min(2.4, arr[i + 1].t - m.t) : 2.6; slamBanner(m.name.toUpperCase(), `${you(h.pid) ? "You" : N(h.pid)} · ${m.n} kills in a row`, c.color, replay.time - m.t, .3, s, end); });
}
function drawReel() {
  const r = replay.reel, R = replay.res; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const W2 = vw, H2 = vh, serif = "Alegreya, Georgia, serif";
  const shade = a => { ctx.fillStyle = `rgba(18,12,6,${a})`; ctx.fillRect(0, 0, W2, H2); };
  const center = (txt, y, size, color, weight = 700) => { ctx.font = `${weight} ${size}px ${serif}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.lineWidth = Math.max(3, size / 7); ctx.strokeStyle = "rgba(20,12,6,.85)"; ctx.strokeText(txt, W2 / 2, y, W2 - 32); ctx.fillStyle = color; ctx.fillText(txt, W2 / 2, y, W2 - 32); };
  const s = Math.min(1, W2 / 420);
  if (r.phase === "intro") {
    shade(.72); const day = replay.day ? `Day ${weekdayOf(replay.day)}` : `Day ${DAY}`;
    center("Daily Siege", H2 * .36, 22 * s, "#c9962f"); center(`${day} Highlights`, H2 * .47, 36 * s, "#fff4d6");
    center(`${r.clips.length} moment${r.clips.length === 1 ? "" : "s"} · ${fmt(R.duration)} of fighting`, H2 * .58, 16 * s, "#e8dcc0", 500);
  } else if (r.phase === "card" || r.phase === "clip") {
    const c = r.clips[r.i];
    if (r.phase === "card") { const a = Math.min(1, r.pt / .25, (REEL_CARD - r.pt) / .25 + .35); shade(.55 * a);
      ctx.globalAlpha = Math.min(1, r.pt / .2); center(c.title, H2 * .44, 40 * s, c.color === "#ffe082" ? "#ffe082" : lighten(c.color)); center(c.sub, H2 * .56, 18 * s, "#fff4d6", 600); ctx.globalAlpha = 1; }
    else {
      bigBanners(c, s);
      const bh = 54 * s + 10; ctx.fillStyle = "rgba(18,12,6,.72)"; ctx.fillRect(0, H2 - bh, W2, bh); ctx.fillStyle = c.color; ctx.fillRect(0, H2 - bh, 6, bh);
      ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.font = `700 ${Math.round(20 * s)}px ${serif}`; ctx.fillStyle = "#ffe9b0"; ctx.fillText(c.title, 16, H2 - bh + 24 * s + 4, W2 - 90);
      ctx.font = `500 ${Math.round(15 * s)}px ${serif}`; ctx.fillStyle = "#f3e6c8"; ctx.fillText(c.sub, 16, H2 - 12, W2 - 32);
      ctx.textAlign = "right"; ctx.font = `600 ${Math.round(13 * s)}px ${serif}`; ctx.fillStyle = "#c9b48a"; ctx.fillText(fmt(replay.time), W2 - 12, H2 - bh + 24 * s + 4);
      if (reelSpeed(c, replay.time) < 1) { ctx.textAlign = "right"; ctx.fillStyle = "#ffe082"; ctx.font = `700 ${Math.round(12 * s)}px ${serif}`; ctx.fillText("SLOW MOTION", W2 - 12, 22); }
    }
  } else if (r.phase === "outro") {
    shade(Math.min(.82, r.pt / .4 * .82)); const top = R.results.slice().sort((a, b) => (b.points || 0) - (a.points || 0) || a.place - b.place).slice(0, 3), ord = n => n + (n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th");
    center("Top scorers", H2 * .2, 28 * s, "#ffe9b0"); center("Ordered by points earned in this battle", H2 * .255, 13 * s, "#d9c79e", 500);
    const rh = 62 * s, x0 = 12, rw = W2 - 12 - 62; // leave room for the zoom buttons down the right edge
    top.forEach((res, i) => { const y = H2 * .31 + i * (rh + 8 * s), nm = (R.names && R.names[res.pid]) || res.name, me = res.pid === R.me, col = (R.colors && R.colors[res.pid]) || res.color || "#888";
      const a = Math.min(1, Math.max(0, (r.pt - .25 - i * .25) / .3)); ctx.globalAlpha = a;
      ctx.fillStyle = me ? "rgba(90,60,18,.85)" : "rgba(30,20,10,.82)"; ctx.fillRect(x0, y, rw, rh); ctx.fillStyle = col; ctx.fillRect(x0, y, 6, rh);
      ctx.textBaseline = "middle"; ctx.textAlign = "left"; ctx.fillStyle = i === 0 ? "#ffe082" : "#e8dcc0"; ctx.font = `800 ${Math.round(22 * s)}px ${serif}`; ctx.fillText(ord(i + 1), x0 + 16, y + rh / 2);
      ctx.fillStyle = col; ctx.fillRect(x0 + 70 * s, y + rh / 2 - 8 * s, 16 * s, 16 * s); ctx.strokeStyle = "rgba(0,0,0,.6)"; ctx.lineWidth = 1; ctx.strokeRect(x0 + 70 * s, y + rh / 2 - 8 * s, 16 * s, 16 * s);
      ctx.fillStyle = "#fff4d6"; ctx.font = `700 ${Math.round(17 * s)}px ${serif}`; ctx.fillText(nm + (me ? " (you)" : ""), x0 + 94 * s, y + rh / 2 - 9 * s, rw - 200 * s);
      ctx.fillStyle = "#c9b48a"; ctx.font = `500 ${Math.round(13 * s)}px ${serif}`; ctx.fillText(`${CLASSES[res.cls] ? CLASSES[res.cls].name : ""} · ${res.fellAt != null ? "castle fell at " + fmt(res.fellAt) : "still standing"}`, x0 + 94 * s, y + rh / 2 + 12 * s, rw - 200 * s);
      ctx.textAlign = "right"; ctx.fillStyle = "#ffe9b0"; ctx.font = `800 ${Math.round(22 * s)}px ${serif}`; ctx.fillText(String(res.points), x0 + rw - 12, y + rh / 2 - 8 * s);
      ctx.fillStyle = "#c9b48a"; ctx.font = `500 ${Math.round(12 * s)}px ${serif}`; ctx.fillText(`${res.kills || 0} hero · ${res.ukills || 0} unit · ${res.castles || 0} castle${res.castles === 1 ? "" : "s"}`, x0 + rw - 12, y + rh / 2 + 12 * s); ctx.globalAlpha = 1; });
  }
  ctx.textAlign = "start";
}
function lighten(hex) { const n = parseInt(hex.slice(1), 16), f = v => Math.min(255, Math.round(v + (255 - v) * .45)); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }

// ----- broadcast flourishes: a short synthesised sting, the betrayal banner and the victory ceremony -----
function sting(kind) {
  try { const g = MUSIC.effectsOutput(); if (!g) return; const a = g.context, now = a.currentTime;
    const note = (f, t0, dur, type, vol) => { const o = a.createOscillator(), e = a.createGain(); o.type = type; o.frequency.value = f; e.gain.setValueAtTime(0, now + t0); e.gain.linearRampToValueAtTime(vol, now + t0 + .02); e.gain.exponentialRampToValueAtTime(.001, now + t0 + dur); o.connect(e); e.connect(g); o.start(now + t0); o.stop(now + t0 + dur + .05); };
    if (kind === "fanfare") { // trumpets: a rising royal call in bright sawtooth, doubled an octave down
      [[392, 0], [523, .16], [659, .32], [784, .48], [659, .7], [784, .82], [1047, 1.0]].forEach(([f, t]) => { note(f, t, t >= 1 ? 1.1 : .22, "sawtooth", .16); note(f / 2, t, t >= 1 ? 1.1 : .22, "square", .08); }); return; }
    if (kind === "drumroll") { for (let i = 0; i < 26; i++) note(70 + Math.random() * 20, i * .055, .06, "square", .12 + i * .006); return; }
    if (kind === "crown") { note(1568, 0, .5, "triangle", .3); note(2093, .08, .7, "triangle", .25); return; }
    if (kind === "groan") { note(196, 0, .6, "sawtooth", .12); note(147, .3, .8, "sawtooth", .12); return; }
    if (kind === "betray") { note(110, 0, .9, "sawtooth", .5); note(116.5, 0, .9, "sawtooth", .4); note(55, .05, 1.2, "square", .35); }
    else { [523, 659, 784, 1047].forEach((f, i) => note(f, i * .14, .5, "triangle", .35)); note(1319, .6, .9, "triangle", .35); for (let i = 0; i < 10; i++) note(300 + Math.random() * 600, .2 + Math.random() * .8, .12, "square", .05); }
  } catch (e) {}
}
// A small, time-based banner survives recording and rewinding without moving the camera.
function activeBetrayals(R, time) {
  return betrayTimeline(R).events.filter(h => h.t <= time && time < betrayalEnd(h));
}
function betrayalSting(R, from, to) {
  if (to - from < .6 && betrayTimeline(R).events.some(h => from < h.t && h.t <= to)) sting("betray");
}
// A screen-sized blade stays readable at any zoom. The replay clock drives
// the short drop and the pulse, so both pause and rewind with the fight.
function drawBetrayDagger() {
  const parts = drawBetrayDagger.art ??= [
    ["M-4 0V13L0 20L4 13V0Z", "#8aa2b9"],
    ["M-3 1V13L0 18V1Z", "#fffcea", false],
    ["M-2 -10H2V0H-2Z", "#953133"],
    ["M0 -14L3 -11L0 -8L-3 -11Z", "#ffcc63"],
    ["M-9 -3L-4 -2L0 -4L4 -2L9 -3L8 1H-8Z", "#ffcc63"],
    ["M0 -3L2 0L0 2L-2 0Z", "#d02030"],
  ].map(([path, fill, outline = true]) => ({ path: new Path2D(path), fill, outline }));
  ctx.strokeStyle = "#391018"; ctx.lineWidth = 1.6;
  for (const part of parts) {
    ctx.fillStyle = part.fill; ctx.fill(part.path);
    if (part.outline) ctx.stroke(part.path);
  }
}
function drawBetrayRing(cx, cy, tile, age) {
  const r = Math.max(27, tile, Math.min(43, 1.45 * tile));
  const pulse = .5 + .5 * Math.cos(age * 6.2);
  ctx.save(); ctx.translate(cx, cy); ctx.lineJoin = "round";
  // Leave the centre entirely clear, even when two victims stand together.
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath(); ctx.arc(0, 0, r, .15, Math.PI / 2 - .15);
    ctx.strokeStyle = "#530b19"; ctx.lineWidth = 3.5; ctx.stroke();
    ctx.strokeStyle = `rgb(255,${Math.round(48 + pulse * 30)},65)`; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(r - 6, 0); ctx.lineTo(r + 1, -3); ctx.lineTo(r + 6, 0); ctx.lineTo(r + 1, 3); ctx.closePath();
    ctx.fillStyle = "#ffcc63"; ctx.fill(); ctx.strokeStyle = "#391018"; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(r - 4, 0); ctx.lineTo(r + 1, -2); ctx.lineTo(r + 1, 0);
    ctx.fillStyle = "#fff6c7"; ctx.fill();
  }
  const drop = Math.max(0, 1 - age / .22);
  ctx.translate(0, -r - 12 - 3 * pulse - 12 * drop * drop);
  drawBetrayDagger();
  ctx.restore();
}
// A moving hero carries the ring. If the hero falls, mark the strike itself.
function drawBetrayMarkers(h, R, time) {
  const tile = ts * cam.z;
  function pin(x, y) {
    const px = (x * ts - cam.x) * cam.z, py = (y * ts - cam.y) * cam.z;
    if (px < 0 || px > vw || py < 0 || py > vh) return;
    drawBetrayRing(px, py - .15 * tile, tile, time - h.t);
  }
  if (h.bmode !== "hero") {
    for (const base of h.bases?.length ? h.bases : [h]) pin(base.x, base.y);
    return;
  }
  const k = R.meta.findIndex(m => m.kind === "champ" && m.pid === h.other) * 4;
  const f = replayFrameAt(time);
  if (k >= 0 && !(f.d[k + 3] & 1)) pin(f.d[k], f.d[k + 1]);
  else pin(h.x, h.y);
}
function drawBetrayBanner() {
  if (replay.reel && replay.reel.phase !== "clip") return;
  const R = replay.res, active = activeBetrayals(R, replay.time);
  if (!active.length) return;

  // Share the banner when multiple alliances break at once.
  const latest = active[active.length - 1], rows = active.slice(-2);
  const taunt = active.length === 1 && latest.taunt;
  const title = active.length > 1 ? active.length + " BETRAYALS" : latest.dying ? "DYING BETRAYAL" : "BETRAYAL";
  const room = vw - (replay.stream ? 54 : 0); // leave the camera buttons clear
  const width = Math.min(330, room - 24), height = 32 + 19 * (rows.length + (taunt ? 1 : 0));
  ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (const h of active) drawBetrayMarkers(h, R, replay.time);
  ctx.translate(Math.min(vw / 2, room - width / 2 - 12), replay.stream ? 48 : replay.reel ? 30 : 38);
  ctx.fillStyle = "rgba(53, 10, 9, .91)"; ctx.strokeStyle = "#ea8664"; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(-width / 2, 0, width, height, 10); ctx.fill(); ctx.stroke();
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = "800 13px Cinzel, Georgia, serif"; ctx.fillStyle = "#ffd694";
  ctx.fillText(title, 0, 15);
  rows.forEach((h, i) => {
    const victims = h.victims?.length ? h.victims : [h.other];
    const name = p => [R.names?.[p] || "A lord", lighten(R.colors?.[p] || "#e0503f")];
    const parts = [name(h.pid), [h.bmode === "hero" ? " backstabbed " : " betrayed "], name(victims[0])];
    if (victims.length > 1) parts.push([" and "], name(victims[1]));
    ctx.save(); ctx.font = "700 16px Alegreya, Georgia, serif"; ctx.textAlign = "left";
    const total = parts.reduce((w, [text]) => w + ctx.measureText(text).width, 0);
    ctx.scale(Math.min(1, (width - 18) / total), 1);
    let x = -total / 2;
    for (const [text, color] of parts) {
      ctx.fillStyle = color || "#fff0de"; ctx.fillText(text, x, 34 + i * 19);
      x += ctx.measureText(text).width;
    }
    ctx.restore();
  });
  if (taunt) {
    ctx.font = "italic 14px Alegreya, Georgia, serif"; ctx.fillStyle = "#ffdfc9";
    ctx.fillText("“" + taunt + "”", 0, 54, width - 18);
  }
  ctx.restore();
}

// The heroes on the victory screen: the winner (and every ally who won with them) dancing; the winner's allies whose castles fell float
// beside them as ghosts (a wispy tail for legs), still cheering the alliance on; and a winner who betrayed an ally this battle has that hero lying face down at their feet with a dagger in its back.
const DAGGER_SVG = `<svg class="vknife" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.2 9.3 3v6.6H6.7V3z" fill="#e4e8ee" stroke="#3b4650" stroke-width=".7" stroke-linejoin="round"/><path d="M8 2v7.4" stroke="#9aa4ae" stroke-width=".5"/><rect x="4.6" y="9.6" width="6.8" height="1.5" rx=".6" fill="#c9a24a" stroke="#5a3a08" stroke-width=".6"/><rect x="7" y="11.1" width="2" height="3.4" rx=".5" fill="#6a3a1c" stroke="#2a160a" stroke-width=".6"/></svg>`;
const GHOST_TAIL = `<svg class="vtail" viewBox="0 0 40 40" aria-hidden="true"><path d="M4 0 C6 14 14 16 18 24 C21 30 16 34 22 39 C24 32 30 30 28 22 C26 14 34 10 36 0 Z" fill="rgba(200,236,255,.55)"/><path d="M12 0 C14 10 20 14 22 22" stroke="rgba(255,255,255,.5)" stroke-width="1.5" fill="none"/></svg>`;
function victoryHeroesHTML(R, win) {
  const res = pid => R.results.find(r => r.pid === pid) || {}, img = (pid, cls) => `<img class="${cls}" alt="" src="${spriteURL("c-" + res(pid).cls, (R.colors && R.colors[pid]) || res(pid).color || MY_COLOR)}">`;
  const stand = R.team && R.team.length > 1 ? R.team.slice() : [win.pid], feud = new Set(R.feudsNew || []);
  const bets = (R.hl || []).filter(h => h.kind === "betray" && stand.includes(h.pid)).flatMap(h => (h.victims && h.victims.length ? h.victims : [h.other]).map(v => ({ pid: h.pid, other: v }))).filter(x => R.results.some(r => r.pid === x.other)), victims = [...new Set(bets.map(h => h.other))];
  const corpses = p => [...new Set(bets.filter(h => h.pid === p).map(h => h.other))].map(v => `<span class="vcorpse" title="Betrayed">${img(v, "vbody")}${DAGGER_SVG}</span>`).join("");
  const par = {}, f = x => (par[x] == null || par[x] === x ? (par[x] = x) : (par[x] = f(par[x]))); (R.pairsEnd || R.pacts0 || []).filter(k => !feud.has(k)).forEach(k => { const [a, b] = k.split("|"); par[f(a)] = f(b); });
  const fallen = R.order.filter(p => !stand.includes(p) && !victims.includes(p) && stand.some(q => f(q) === f(p)) && res(p).cls);
  const allies = [
    ...stand.filter(p => p !== win.pid).map(p => ({ pid: p, ghost: false })),
    ...fallen.map(p => ({ pid: p, ghost: true })),
  ];
  const many = allies.length > 0;
  const allySpan = (a, side) => a.ghost
    ? `<span class="vh vally ${side} ghost" title="Fallen ally, still with you">${img(a.pid, "vhero vghost")}${GHOST_TAIL}</span>`
    : `<span class="vh vally ${side}">${img(a.pid, "vhero dance")}${corpses(a.pid)}</span>`;
  const champSpan = `<span class="vh vchamp">${img(win.pid, "vhero dance")}${corpses(win.pid)}</span>`;
  if (!many) return `<div class="vheroes${victims.length ? " bodies" : ""}">${champSpan}</div>`;
  // Alliance win podium: winning player in the centre, allies flanking on left and right, slightly smaller and further behind
  const left = [], right = [];
  allies.forEach((a, i) => (i % 2 === 0 ? left : right).push(allySpan(a, i % 2 === 0 ? "vleft" : "vright")));
  return `<div class="vheroes many podium${victims.length ? " bodies" : ""}">${left.join("")}${champSpan}${right.join("")}</div>`;
}
function victoryCeremony(R, done) {
  const win = (R.results || []).slice().sort((a, b) => a.place - b.place)[0]; if (!win) { done(); return; }
  const N = p => (R.names && R.names[p]) || (R.results.find(r => r.pid === p) || {}).name || "Someone", you = win.pid === R.me;
  const el = document.createElement("div"); el.className = "victory";
  const A = R.awards, aw = A ? [["🏆", "MVP", A.mvp.pid, `${A.mvp.pts} points`], ["⚔", "Most Hero Kills", A.hkills.pid, `${A.hkills.n} hero kill${A.hkills.n === 1 ? "" : "s"}`], ["☠", "Most Unit Kills", A.ukills.pid, `${A.ukills.n} unit kill${A.ukills.n === 1 ? "" : "s"}`], ["🥉", "Bronze Spoils", A.spoils.pid, `${A.spoils.g}g looted`]] : [];
  const heroesMarkup = victoryHeroesHTML(R, win);
  const isTeamWin = !!(R.team && R.team.length > 1) || heroesMarkup.includes("podium");
  el.innerHTML = `<canvas class="confetti"></canvas><div class="vbox"><div class="vt">${isTeamWin ? "Victory, together!" : you ? "VICTORY!" : esc(N(win.pid)) + " wins!"}</div>${(() => { const tv = tauntOf(R, win.pid, "tv"); return tv ? `<div class="vbubble">${esc(tv)}</div>` : ""; })()}${heroesMarkup}<div class="vs">${R.team && R.team.length > 1 ? R.team.map(p => esc(N(p))).join(" · ") : `${esc(N(win.pid))} · ${esc(clsName(win.cls))}`}</div>
    <div class="vawards">${aw.map(([g, t, p, d]) => `<div><span>${g}</span><b>${t}</b><small>${esc(N(p))}<br>${d}</small></div>`).join("")}</div><button class="btn wax" id="vgo">Continue →</button></div>`;
  document.body.appendChild(el); sting("win");
  const cv = el.querySelector("canvas"), c = cv.getContext && cv.getContext("2d"); let alive = true;
  if (c) { cv.width = innerWidth; cv.height = innerHeight; const P = Array.from({ length: 140 }, () => ({ x: Math.random() * cv.width, y: -Math.random() * cv.height, v: 2 + Math.random() * 4, s: 4 + Math.random() * 6, a: Math.random() * 6, col: ["#e2b33c", "#d4402f", "#47b04b", "#5aa0d8", "#fff"][Math.floor(Math.random() * 5)] }));
    (function frame() { if (!alive || !el.isConnected) return; c.clearRect(0, 0, cv.width, cv.height); P.forEach(p => { p.y += p.v; p.x += Math.sin(p.a += .05) * 1.5; if (p.y > cv.height) { p.y = -10; p.x = Math.random() * cv.width; } c.fillStyle = p.col; c.fillRect(p.x, p.y, p.s, p.s * .6); }); requestAnimationFrame(frame); })(); }
  el.querySelector("#vgo").addEventListener("click", () => { alive = false; el.remove(); done(); });
}

// Post-match ceremony: slam a crimson TRAITOR brand onto each player who executed a betrayal this battle
function traitorBrandAnim(R, done) {
  const bets = (R && R.hl || []).filter(h => h.kind === "betray");
  const pids = [...new Set(bets.map(h => h.pid).filter(Boolean))];
  if (!pids.length) { done(); return; }
  const old = document.querySelector(".tbrand"); if (old) old.remove();
  const N = p => (R.names && R.names[p]) || ((R.results || []).find(r => r.pid === p) || {}).name || "A lord";
  const col = p => (R.colors && R.colors[p]) || ((R.results || []).find(r => r.pid === p) || {}).color || "#dc2626";
  const resOf = p => (R.results || []).find(r => r.pid === p) || {};
  const banOf = p => ((R.meta || []).find(m => m.kind === "castle" && m.pid === p) || {}).banner || null;
  const el = document.createElement("div"); el.className = "tbrand";
  el.innerHTML = `<div class="tbrand-box">
    <div class="tbrand-eye">OATHBROKEN</div>
    <div class="tbrand-title">Branded a Traitor</div>
    <p class="tbrand-sub">Cast out of the alliance and marked with the crimson Traitor badge for the rest of the war.</p>
    <div class="tbrand-list">${pids.map((pid, idx) => {
      const r = resOf(pid), vs = [...new Set(bets.filter(h => h.pid === pid).flatMap(h => (h.victims && h.victims.length ? h.victims : [h.other])))];
      const spr = r.cls ? `<img class="tbrand-spr" alt="" src="${spriteURL("c-" + r.cls, col(pid))}">` : "";
      return `<div class="tbrand-card" style="--sd:${(.22 + idx * .32).toFixed(2)}s">
        ${crestMark(pid, col(pid), "bcrest", banOf(pid))}${spr}
        <div class="tbrand-meta">
          <b>${esc(pid === R.me ? "You" : N(pid))}<span class="tbrand-stamp">TRAITOR</span></b>
          <small>Betrayed ${vs.map(v => esc(v === R.me ? "you" : N(v))).join(" &amp; ")}</small>
        </div>
      </div>`;
    }).join("")}</div>
    <button class="btn wax" id="tbgo">Continue →</button>
  </div>`;
  document.body.appendChild(el);
  const fast = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let alive = true;
  const finish = () => { if (!alive) return; alive = false; el.remove(); done(); };
  el.querySelector("#tbgo").addEventListener("click", finish);
  if (fast) { el.classList.add("branded"); return; }
  requestAnimationFrame(() => { el.classList.add("branded"); try { sting("betray"); } catch (e) {} });
}

// Post-match ceremony: slam a red X across each claimed Wanted Poster and award the bounty gold to the killer
function bountyClaimedAnim(R, done) {
  const claimed = (R && !R.rehearsal && Array.isArray(R.bountiesClaimed)) ? R.bountiesClaimed.filter(b => b && b.target && b.by && b.gold > 0) : [];
  if (!claimed.length) { done(); return; }
  const old = document.querySelector(".bcx"); if (old) old.remove();
  const N = p => (R.names && R.names[p]) || ((R.results || []).find(r => r.pid === p) || {}).name || "A lord";
  const col = p => (R.colors && R.colors[p]) || ((R.results || []).find(r => r.pid === p) || {}).color || "#b82518";
  const resOf = p => (R.results || []).find(r => r.pid === p) || {};
  const banOf = p => ((R.meta || []).find(m => m.kind === "castle" && m.pid === p) || {}).banner || null;
  const el = document.createElement("div"); el.className = "bcx";
  el.innerHTML = `<div class="bcx-box">
    <div class="bcx-eye">JARED'S TAVERN · BOUNTY BOARD</div>
    <div class="bcx-title">Bounty Claimed${claimed.length > 1 ? "!" : ""}</div>
    <div class="bcx-list">${claimed.map((b, idx) => {
      const tr = resOf(b.target), kr = resOf(b.by);
      const tSpr = tr.cls ? `<img class="bcx-hero" alt="" src="${spriteURL("c-" + tr.cls, col(b.target))}">` : "";
      const kSpr = kr.cls ? `<img class="bcx-kspr" alt="" src="${spriteURL("c-" + kr.cls, col(b.by))}">` : "";
      const delay = (0.24 + idx * 0.36).toFixed(2);
      return `<article class="bcx-card" style="--bd:${delay}s">
        <div class="bcx-poster">
          <span class="bcx-pin" aria-hidden="true"></span>
          <div class="bcx-frame">
            <div class="bcx-head">WANTED</div>
            <div class="bcx-portrait">
              <img class="bcx-ban" alt="" src="${bannerURL(banOf(b.target), col(b.target), 48, 62)}">
              ${tSpr}
              <svg class="bcx-cross" viewBox="0 0 100 100" aria-hidden="true">
                <line class="bcx-x1" x1="14" y1="14" x2="86" y2="86"/>
                <line class="bcx-x2" x1="86" y1="14" x2="14" y2="86"/>
              </svg>
            </div>
            <b class="bcx-tname">${esc(b.target === R.me ? "You" : N(b.target))}</b>
          </div>
          <div class="bcx-stamp">CLAIMED</div>
        </div>
        <div class="bcx-payout">
          <span class="bcx-arrow" aria-hidden="true">→</span>
          <div class="bcx-killer">
            ${crestMark(b.by, col(b.by), "bcrest", banOf(b.by))}${kSpr}
            <div class="bcx-kmeta">
              <small>Claimed by</small>
              <b>${esc(b.by === R.me ? "You" : N(b.by))}</b>
            </div>
            <span class="bcx-gold"><i class="coin"></i>+${Math.round(b.gold)}g</span>
          </div>
        </div>
      </article>`;
    }).join("")}</div>
    <button class="btn wax" id="bcxgo">Continue →</button>
  </div>`;
  document.body.appendChild(el);
  const fast = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let alive = true;
  const finish = () => { if (!alive) return; alive = false; el.remove(); done(); };
  el.querySelector("#bcxgo").addEventListener("click", finish);
  if (fast) { el.classList.add("claimed"); return; }
  requestAnimationFrame(() => {
    el.classList.add("claimed");
    try { MUSIC.sfx("stamp", .65); } catch (e) {}
  });
}

// Dedicated post-battle Tavern Payouts ceremony: shows outcomes, busts losing bets, grows gold coin stacks for winners, and reorders by net profit
function tavernPayoutAnim(R, done) {
  const wagers = (R && R.wagers) || [];
  if (!R || R.rehearsal || !wagers.length) { done(); return; }
  const old = document.querySelector(".tvfx"); if (old) old.remove();
  const N = p => (R.names && R.names[p]) || (R.results.find(r => r.pid === p) || {}).name || "Someone";
  const banOf = pid => ((R.meta || []).find(m => m.kind === "castle" && m.pid === pid) || {}).banner || null;
  const colOf = pid => (R.colors && R.colors[pid]) || ((R.results.find(r => r.pid === pid) || {}).color) || "#888";

  const winPids = typeof betWinningPids === "function" ? betWinningPids(R) : [];
  const outPids = typeof betFirstOutPids === "function" ? betFirstOutPids(R) : [];

  const byBettor = {};
  wagers.forEach(w => {
    const e = byBettor[w.bettor] || (byBettor[w.bettor] = { pid: w.bettor, staked: 0, wonGold: 0, net: 0, wagers: [] });
    e.staked += w.stake || 0;
    if (w.won) e.wonGold += w.payout || 0;
    e.net += (w.won ? (w.payout || 0) : 0) - (w.stake || 0);
    e.wagers.push(w);
  });
  const initial = Object.values(byBettor).sort((a, b) => b.staked - a.staked || (a.pid < b.pid ? -1 : 1));
  const finalOrd = initial.slice().sort((a, b) => b.wonGold - a.wonGold || b.net - a.net || initial.indexOf(a) - initial.indexOf(b));
  const maxWon = Math.max(100, ...initial.map(x => Math.max(x.wonGold, x.staked)));
  const rowH = x => (x.wagers.length > 1 ? 96 : 72), GAP = 7;
  const layoutTops = list => { let y = 0; const m = {}; list.forEach(x => { m[x.pid] = y; y += rowH(x) + GAP; }); return { tops: m, totalH: Math.max(72, y - GAP) }; };
  const initLayout = layoutTops(initial), finalLayout = layoutTops(finalOrd);

  const el = document.createElement("div"); el.className = "tvfx payout";
  el.innerHTML = `<div class="tvbox">
    <div class="tvfx-eyebrow">TAVERN SETTLEMENT</div>
    <div class="tvfx-t">Tavern Payouts</div>
    <div class="tvfx-outcomes">
      ${winPids.length ? `<span class="tv-out-pill win">Winner: <b>${winPids.map(p => esc(N(p))).join(" &amp; ")}</b></span>` : ""}
      ${outPids.length ? `<span class="tv-out-pill out">First Out: <b>${outPids.map(p => esc(N(p))).join(" &amp; ")}</b></span>` : ""}
    </div>
    <div class="tvfx-plist" style="height:${initLayout.totalH}px">${initial.map((x, i) => {
      const won = x.wonGold > 0;
      const slips = x.wagers.map(w => {
        const mk = (typeof BET_MARKETS !== "undefined" && BET_MARKETS[w.market]) ? BET_MARKETS[w.market].short : w.market;
        return `<span class="tv-chip ${w.won ? "won" : "lost"}">${esc(N(w.target))} · ${esc(mk)} (${w.stake}g @ ${betOddsLabel(w.odds)}) <em>${w.won ? "+" + w.payout + "g" : "LOST"}</em></span>`;
      }).join("");
      return `<div class="tvfx-prow${x.pid === R.me ? " me" : ""}" data-p="${esc(x.pid)}" style="top:${initLayout.tops[x.pid]}px;height:${rowH(x)}px">
        <div class="tvfx-top">
          <span class="tvfx-rk">${i + 1}</span>
          ${crestMark(x.pid, colOf(x.pid), "bcrest", banOf(x.pid))}
          <span class="tvfx-nm"><b>${esc(x.pid === R.me ? "You" : N(x.pid))}</b><small>Staked ${x.staked}g</small></span>
          <span class="tvfx-stack">${won ? coinStackHTML(x.wonGold, "win", maxWon, 7) : ""}<b class="tvfx-pamt" data-to="${x.wonGold}" data-net="${x.net}">${x.staked}g</b></span>
        </div>
        <div class="tvfx-slips">${slips}</div>
      </div>`;
    }).join("")}</div>
    <button class="btn wax tvfx-go" id="tvpgo">Continue →</button>
  </div>`;
  document.body.appendChild(el);
  const rowEl = pid => el.querySelector(`.tvfx-prow[data-p="${CSS.escape(pid)}"]`);
  const fast = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let alive = true; const timers = [];
  const finish = () => { if (!alive) return; alive = false; timers.forEach(clearTimeout); el.remove(); done(); };
  el.querySelector("#tvpgo").addEventListener("click", finish);

  // Beat 1: reveal win/loss stamps and grow winning gold stacks
  timers.push(setTimeout(() => {
    if (!alive) return;
    let anyWon = false;
    initial.forEach(x => {
      const r = rowEl(x.pid); if (!r) return;
      const won = x.wonGold > 0;
      if (won) anyWon = true;
      r.classList.add("settled", won ? "won" : "bust");
      const amtEl = r.querySelector(".tvfx-pamt");
      if (!won) { amtEl.textContent = `−${x.staked}g`; return; }
      const t0 = performance.now(), D = fast ? 1 : 950;
      (function step(t) {
        if (!alive) return;
        const k = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - k, 3);
        amtEl.textContent = `+${Math.round(x.wonGold * e)}g`;
        if (k < 1) requestAnimationFrame(step);
      })(t0);
    });
    try { MUSIC.sfx(anyWon ? "levelup" : "click", .5); } catch (e) {}
  }, fast ? 0 : 450));

  // Beat 2: smoothly slide rows so biggest Tavern winner rises to #1
  timers.push(setTimeout(() => {
    if (!alive) return;
    finalOrd.forEach((x, i) => {
      const r = rowEl(x.pid); if (!r) return;
      r.style.top = finalLayout.tops[x.pid] + "px";
      const rk = r.querySelector(".tvfx-rk"); if (rk) rk.textContent = i + 1;
    });
  }, fast ? 0 : 1500));
}

// After the victory screen: today's points fly onto the weekly totals, then the board reorders itself
function standingsAnim(R, done) {
  if (!R || !R.board || R.rehearsal || !(R.results || []).length) { done(); return; }
  const N = p => (R.names && R.names[p]) || (R.results.find(r => r.pid === p) || {}).name || "Someone";
  const rows = R.order.map(pid => { const r = R.results.find(x => x.pid === pid) || {}, b = R.board[pid] || 0; return { pid, color: r.color || (R.colors || {})[pid] || "#888", before: b, gain: r.points || 0, after: b + (r.points || 0) }; });
  const was = rows.slice().sort((a, b) => b.before - a.before || (a.pid < b.pid ? -1 : 1)), now = rows.slice().sort((a, b) => b.after - a.after || (was.indexOf(a) - was.indexOf(b)));
  const H = 46, el = document.createElement("div"); el.className = "standfx";
  const banOf = pid => ((R.meta || []).find(m => m.kind === "castle" && m.pid === pid) || {}).banner || null;
  el.innerHTML = `<div class="sbox"><div class="st-t">The week's standings</div><div class="st-s">Today's points join each lord's total</div>
    <div class="st-list" style="height:${rows.length * H}px">${was.map((x, i) => `<div class="st-row${x.pid === R.me ? " me" : ""}" data-p="${esc(x.pid)}" style="top:${i * H}px"><span class="st-rk">${i + 1}</span>${crestMark(x.pid, x.color, "bcrest", banOf(x.pid))}<b class="st-n">${esc(x.pid === R.me ? "You" : N(x.pid))}</b><span class="st-g">${x.gain ? "+" + x.gain : "+0"}</span><span class="st-p">${x.before}</span><span class="st-m"></span></div>`).join("")}</div>
    <button class="btn wax" id="stgo">Continue →</button></div>`;
  document.body.appendChild(el);
  const rowEl = pid => el.querySelector(`.st-row[data-p="${CSS.escape(pid)}"]`), fast = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let alive = true; const timers = [];
  const finish = () => { if (!alive) return; alive = false; timers.forEach(clearTimeout); el.remove(); done(); };
  el.querySelector("#stgo").addEventListener("click", finish);
  const count = () => { const t0 = performance.now(), D = fast ? 1 : 1100; rows.forEach(x => rowEl(x.pid).classList.add("adding"));
    (function f(t) { if (!alive) return; const k = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - k, 3); rows.forEach(x => { rowEl(x.pid).querySelector(".st-p").textContent = Math.round(x.before + x.gain * e); }); if (k < 1) requestAnimationFrame(f); else timers.push(setTimeout(reorder, fast ? 0 : 350)); })(t0); };
  const reorder = () => { if (!alive) return; now.forEach((x, i) => { const r = rowEl(x.pid), from = was.indexOf(x), mv = from - i; r.classList.remove("adding"); r.style.top = i * H + "px"; r.querySelector(".st-rk").textContent = i + 1;
    if (mv) { r.classList.add(mv > 0 ? "up" : "down"); r.querySelector(".st-m").textContent = (mv > 0 ? "▲" : "▼") + Math.abs(mv); } }); try { MUSIC.sfx("levelup", .4); } catch (e) {} };
  timers.push(setTimeout(count, fast ? 0 : 700));
}

// Drawing the replay: figures, poses, effects

// Spirit wolf: chunky procedural pixel art matching the game's unit sprites (same pixel scale u = ts * .95 / 20 and #1e140c auto-outline).
// Palette keys: L = bright spectral highlight, M = main player-coloured fur, S = shaded far legs/belly, G = glowing eye, D = dark snout tip
const WOLF_FRAMES = {
  idle: [
    [
      "..............M.M.....",
      "..............LML.....",
      ".............LLLM.....",
      "............LLLGLLMD..",
      "............LLLLLLMM..",
      "..LL....MMMMLLLLLLM...",
      ".LLLM..MLLLLLLLLLM....",
      ".LMMMLMLLLLLLLLMM.....",
      "..SMMMMLLLLLLMMMS.....",
      "...SSMMSSSSSSMMS......",
      "....MM.SS...SSMM......",
      "....MM.SS...SSMM......",
      "....SS.SS...SSSS......",
    ],
    [
      "......................",
      "..............M.M.....",
      "..............LML.....",
      ".............LLLM.....",
      ".LL.........LLLGLLMD..",
      ".LLLM.......LLLLLLMM..",
      "..LMM...MMMMLLLLLLM...",
      "..SMMLMMLLLLLLLLLM....",
      "...SMMMLLLLLLLLMM.....",
      "...SSMMSSSSSSMMS......",
      "....MM.SS...SSMM......",
      "....MM.SS...SSMM......",
      "....SS.SS...SSSS......",
    ],
  ],
  run: [
    [
      "......................",
      "...............M.M....",
      "...............LML....",
      "..............LLLM....",
      ".............LLLGLLMD.",
      "......MMMMMMMLLLLLLMM.",
      "..LLLLLLLLLLLLLLLLLM..",
      ".LLMMMLLLLLLLLLLLLMM..",
      "...SSMMMSSSSSSMMMMS...",
      "....MM.SS......MM.....",
      "...MM..SS.......MM....",
      "..SS.............SS...",
      "......................",
    ],
    [
      "......................",
      "......................",
      "...............M.M....",
      "...............LML....",
      "..............LLLM....",
      ".......MMMMMMLLLGLLMD.",
      ".LLLLLLLLLLLLLLLLLLMM.",
      "..LMMMLLLLLLLLLLLLLM..",
      "....SSMMSSSSSSMMMMS...",
      "......MM.SS..SSMM.....",
      ".......MM...MM........",
      ".......SS...SS........",
      "......................",
    ],
    [
      "...............M.M....",
      "...............LML....",
      "..............LLLM....",
      ".............LLLGLLMD.",
      "......MMMMMMMLLLLLLMM.",
      ".LLLLLLLLLLLLLLLLLLM..",
      "..LMMMLLLLLLLLLLLMM...",
      "....SSMMSSSSSSMMMMS...",
      ".....MM.SS.....MM.....",
      "....MM..........MM....",
      "...SS............SS...",
      "......................",
      "......................",
    ],
  ],
  leap: [
    [
      "...............M.M....",
      "...............LML....",
      "..............LLLM....",
      ".............LLLGLLMD.",
      "......MMMMMMMLLLLLLMM.",
      ".LLLLLLLLLLLLLLLLLLM..",
      "..LMMMLLLLLLLLLLLLMM..",
      "...SSMMMSSSSSSMMMMS...",
      "...MM.SS.......MM.....",
      "..MM............MM....",
      ".SS..............MM...",
      "..................SS..",
      "......................",
    ],
    [
      "................M.M...",
      "................LML...",
      "...............LLLM...",
      "......MMMMMM..LLLGLLMD",
      ".LLLLLLLLLLLLLLLLLLLMM",
      "..LMMMLLLLLLLLLLLLLLM.",
      "...SSMMMSSSSSSMMMMMM..",
      "..MM..SS........MM....",
      ".MM..............MM...",
      "SS................SS..",
      "......................",
      "......................",
      "......................",
    ],
  ],
  howl: [
    [
      ".................LD...",
      "................LLM...",
      "...............LLLM...",
      ".............MLLGLL...",
      ".............LLLLLM...",
      "..LL....MMMMLLLLLM....",
      ".LLLM..MLLLLLLLLMM....",
      ".LMMMLMLLLLLLLLMM.....",
      "..SMMMMLLLLLLMMMS.....",
      "...SSMMSSSSSSMMS......",
      "....MM.SS...SSMM......",
      "....MM.SS...SSMM......",
      "....SS.SS...SSSS......",
    ],
    [
      ".................LD...",
      "................LLM...",
      "...............LLLM...",
      ".LL..........MLLGLL...",
      ".LLLM........LLLLLM...",
      "..LMM...MMMMLLLLLM....",
      "..SMMLMMLLLLLLLLMM....",
      "...SMMMLLLLLLLLMM.....",
      "...SSMMLLLLLLMMMS.....",
      "...SSMMSSSSSSMMS......",
      "....MM.SS...SSMM......",
      "....MM.SS...SSMM......",
      "....SS.SS...SSSS......",
    ],
  ],
};
const WOLF_CACHE = new Map();
function wolfPalette(color) {
  const c = String(color || "#66d8ff").replace("#", "");
  const r = parseInt(c.slice(0, 2), 16) || 100, g = parseInt(c.slice(2, 4), 16) || 190, b = parseInt(c.slice(4, 6), 16) || 240;
  const mix = (tr, tg, tb, f) => `rgb(${Math.round(r * (1 - f) + tr * f)},${Math.round(g * (1 - f) + tg * f)},${Math.round(b * (1 - f) + tb * f)})`;
  return {
    S: mix(26, 20, 16, .38),      // shaded far legs & belly (warm game shadow)
    M: mix(255, 255, 255, .18),   // vibrant player-coloured fur
    L: mix(255, 255, 255, .56),   // bright spectral highlight & ruff
    G: "#fffef5",                 // bright glowing eye
    D: "#2a1a10",                 // dark nose tip (matches C.e in sprites.js)
  };
}
function wolfSprite(color, anim, idx) {
  const key = `${color}|${anim}|${idx}`;
  if (WOLF_CACHE.has(key)) return WOLF_CACHE.get(key);
  const grid = WOLF_FRAMES[anim][idx], pal = wolfPalette(color);
  const W = grid[0].length + 2, H = grid.length + 2;
  const g = Array.from({ length: H }, () => Array(W).fill(null));
  for (let r = 0; r < grid.length; r++) {
    for (let x = 0; x < grid[r].length; x++) {
      const ch = grid[r][x];
      if (ch !== ".") g[r + 1][x + 1] = pal[ch] || pal.M;
    }
  }
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const c = cv.getContext("2d");
  // Same #1e140c 4-neighbor auto-outline as buildSprite() and mercSprite()
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let col = g[y][x];
    if (!col) {
      if ((g[y - 1] && g[y - 1][x]) || (g[y + 1] && g[y + 1][x]) || g[y][x - 1] || g[y][x + 1]) col = "#1e140c";
      else continue;
    }
    c.fillStyle = col; c.fillRect(x, y, 1, 1);
  }
  WOLF_CACHE.set(key, cv);
  return cv;
}
function drawWolf(cx, by, color, pose, m, time) {
  const tm = time != null ? time : ((replay && replay.time) || 0);
  const age = m && m.born != null ? Math.max(0, tm - m.born) : 99;
  const flip = !!(pose && pose.flip);
  const lunging = !!(pose && (pose.lunge > .08 || pose.flash));
  const moving = !!(pose && pose.walk);
  const howling = age < 1.1 && !lunging;
  const anim = howling ? "howl" : lunging ? "leap" : moving ? "run" : "idle";
  const frames = WOLF_FRAMES[anim];
  const fps = anim === "run" ? 9 : anim === "leap" ? 8 : anim === "howl" ? 3.5 : 3;
  const idx = Math.floor(tm * fps + (cx * .02)) % frames.length;
  const sprCv = wolfSprite(color, anim, idx);
  // Match exact unit pixel scale (drawSprite uses h = ts * .95 on SH = 20 -> u = ts * .0475)
  const u = ts * .95 / SH;
  const w = sprCv.width * u, h = sprCv.height * u;
  const bob = anim === "leap" ? -Math.sin(Math.min(1, (pose?.lunge || .5)) * Math.PI) * ts * .16 : anim === "run" ? (idx === 1 ? -u : 0) : 0;
  const y0 = Math.round(by - h + bob);
  // Ground shadow (same style as drawSprite)
  ctx.fillStyle = "rgba(0,0,0,.3)";
  ctx.beginPath(); ctx.ellipse(cx, by - ts * .02, ts * (anim === "leap" ? .24 : .34), ts * .09, 0, 0, 7); ctx.fill();
  // Soft spectral aura glow in player's colour
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  const g = ctx.createRadialGradient(cx, y0 + h * .52, 0, cx, y0 + h * .52, w * .58);
  g.addColorStop(0, hexA(color, .44)); g.addColorStop(.6, hexA(color, .14)); g.addColorStop(1, hexA(color, 0));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, y0 + h * .52, w * .58, 0, 7); ctx.fill();
  ctx.restore();
  // Pixel-aligned spectral wisps (exact sprite pixel size u)
  const dir = flip ? -1 : 1, pu = Math.max(1.5, Math.round(u));
  ctx.save();
  for (let i = 0; i < 4; i++) {
    const ph = (tm * (anim === "run" ? 1.8 : 1.0) + i * .26 + (cx * .005)) % 1;
    const wx = Math.round(cx + dir * ((-.2 + i * .14) * w - ph * ts * (anim === "run" ? .3 : .12)));
    const wy = Math.round(y0 + h * (.22 + (i % 2) * .12) - ph * ts * .24);
    ctx.fillStyle = i % 2 ? hexA(color, .68 * (1 - ph)) : `rgba(30,20,12,${(.45 * (1 - ph)).toFixed(2)})`;
    ctx.fillRect(wx, wy, pu, pu);
    if (ph < .65) ctx.fillRect(wx - dir * pu, wy + Math.round(pu * .4), pu, pu);
  }
  if (anim === "run") { // crisp pixel paw-dust sparks
    for (let i = 0; i < 3; i++) {
      const ph = (tm * 2.4 + i * .33) % 1;
      ctx.fillStyle = hexA(color, .62 * (1 - ph));
      ctx.fillRect(Math.round(cx - dir * (w * .14 + ph * ts * .28)), Math.round(by - ph * ts * .14), pu, pu);
    }
  }
  ctx.restore();
  // Pixel-art wolf sprite
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(cx), Math.round(y0 + h));
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(sprCv, -w / 2, -h, w, h);
  // Crisp pixel howl sparks above snout
  if (howling) {
    const sx = Math.round(w * .34), sy = Math.round(-h * .96), pulse = Math.floor(tm * 5) % 2;
    ctx.fillStyle = hexA(color, .88);
    ctx.fillRect(sx, sy, pu, pu);
    ctx.fillRect(sx + pu, sy - pu, pu, pu);
    ctx.fillRect(sx + pu * (2 + pulse), sy - pu * 2, pu, pu);
    ctx.fillRect(sx + pu * (3 + pulse), sy - pu, pu, pu);
  }
  ctx.restore();
  return y0 - ts * .05;
}
function captainTag(cx, yb, t) {
  const r = ts * .13, y = yb - r * 1.15 + Math.sin(t * 3.5) * ts * .025;
  ctx.save();
  ctx.fillStyle = "#ffd34d"; ctx.strokeStyle = "#3a2206"; ctx.lineWidth = Math.max(1.2, ts * .035);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * .46 : r;
    const px = cx + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}
// Both spells can land almost on top of one another. Move just the Titan's
// artwork and tap target aside, leaving all combat positions and ranges intact.
function titanOffset(k) {
  // Totems never move. Check where they first coexist so the Titan stays put
  // through seeks, the other totem expiring, and its own death animation.
  const offsets = replay.titanOffsets ||= new Map(), meta = replay.res.meta;
  if (offsets.has(k)) return offsets.get(k);
  let offset = 0;
  for (let i = 0; i < meta.length; i++) {
    if (!meta[i].gt) continue;
    const { d } = replayFrameAt(Math.max(meta[k].born, meta[i].born) + FRAME_DT);
    if (Math.max(i, k) * 4 >= d.length || (d[i * 4 + 3] | d[k * 4 + 3]) & 1) continue;
    const dx = d[k * 4] - d[i * 4], dy = d[k * 4 + 1] - d[i * 4 + 1];
    if (Math.abs(dx) < .8 && Math.abs(dy) < .85) { offset = (dx < 0 ? -.8 : .8) - dx; break; }
  }
  offsets.set(k, offset);
  return offset;
}
function drawTotem(cx, by, color, m, time, pulse = 0) {
  if (m.gt || m.key === "relic") {
    const titan = m.key === "relic", sprite = totemSprite(m, color), u = ts / PXU;
    const rise = Math.min(1, Math.max(0, (time - m.born) / (titan ? .36 : .22)));
    const h = Math.max(1, Math.ceil(sprite.height * (1 - (1 - rise) * (1 - rise))));
    const x = Math.round(cx - sprite.width * u / 2), y = Math.round(by - h * u);
    ctx.save();
    ctx.fillStyle = "rgba(24,18,9,.38)";
    ctx.beginPath(); ctx.ellipse(cx, by, ts * (titan ? .48 : .31), ts * .1, 0, 0, 7); ctx.fill();
    if (titan) glow(cx, y + 8 * u, ts * .85, ts * .88, "#ffd34d", .52);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sprite, 0, 0, sprite.width, h, x, y, sprite.width * u, h * u);
    if (h >= (titan ? 11 : 7)) {
      const eyeY = y + (titan ? 10 : 6) * u;
      const strength = .42 + .1 * Math.sin(time * 6) + pulse * .45;
      for (const side of [-1, 1]) {
        const eyeX = cx + side * (titan ? 4.5 : 2.5) * u;
        glow(eyeX, eyeY, 4 * u, 3.2 * u, titan ? "#fff497" : "#42ff81", strength);
      }
    }
    ctx.restore();
    return y;
  }
  ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.beginPath(); ctx.ellipse(cx, by, ts * .18, ts * .06, 0, 0, 7); ctx.fill();
  ctx.fillStyle = "#8a5a2b"; ctx.strokeStyle = "#1e140c"; ctx.lineWidth = ts * .03;
  ctx.fillRect(cx - ts * .1, by - ts * .7, ts * .2, ts * .7); ctx.strokeRect(cx - ts * .1, by - ts * .7, ts * .2, ts * .7);
  ctx.fillStyle = color; ctx.fillRect(cx - ts * .2, by - ts * .62, ts * .4, ts * .08);
  ctx.fillStyle = "#9cf09c"; ctx.beginPath(); ctx.arc(cx, by - ts * .78, ts * .1, 0, 7); ctx.fill();
  return by - ts * .9;
}
// Soft ground light and drifting motes. Keep the exact protection radius in the inspector.
function drawGroundingField(x, y, pulse, age, id) {
  const u = ts / PXU, r = ts * 2.5, beat = Math.sin(Math.PI * Math.sqrt(1 - pulse)) * pulse;
  ctx.save();
  ctx.globalAlpha = Math.min(1, Math.max(0, age * 4));
  // Layer small patches of light so the glow falls away unevenly across the ground.
  glow(x, y, r, r, "#27c765", .21 + beat * .17);
  glow(x, y + .34 * ts, .82 * ts, .44 * ts, "#baff5c", .57 + beat * .18);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + id, q = hash(id, i), dist = (.26 + .32 * q) * r;
    const alpha = .14 + .06 * Math.sin(age * 2.3 + i) + beat * .16;
    glow(x + Math.cos(a) * dist, y + Math.sin(a) * dist, r * (.53 - .18 * q), r * .33, i % 2 ? "#37cf85" : "#92ef69", alpha);
  }
  // A few fireflies, with staggered lifetimes and a slight sideways drift.
  for (let i = 0; i < 16; i++) {
    const p = (age * (.45 + .16 * hash(id, i)) + hash(i, id, 4)) % 1;
    const a = i * 2.4 + id, d = (.17 + hash(i, id, 2) * .62) * r;
    const sx = Math.round(x + Math.cos(a) * d + Math.sin(p * 5 + i) * ts * .1);
    const sy = Math.round(y + Math.sin(a) * d + (.16 - p * .43) * ts);
    const light = Math.sin(p * Math.PI);
    ctx.globalAlpha = Math.min(1, age * 3) * light * (.65 + beat * .35);
    glow(sx, sy, u * 3, u * 3, "#61f95e", .7);
    ctx.fillStyle = i % 3 ? "#daff99" : "#79ff96";
    ctx.fillRect(sx - u * .5, sy - u * .5, u, u);
  }
  ctx.restore();
}
function drawTotemHealing(cx, by, age, id) {
  const u = ts / PXU;
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const p = (age - i * .09) / .6;
    if (p < 0 || p >= 1) continue;
    const dx = (i === 1 ? -1 : 1) * (4.6 + 1.7 * Math.sin(p * 5 + id + i));
    const x = Math.round(cx + dx * u), y = Math.round(by - (.12 + p * (.83 + .2 * hash(id, i))) * ts);
    ctx.globalAlpha = Math.min(1, p * 6, (1 - p) * 4);
    glow(x, y, 2.6 * u, 3.1 * u, "#61ff79", .8);
    ctx.fillStyle = "#3de679"; ctx.fillRect(x, y, u, 2 * u);
    ctx.fillStyle = "#e2ffc1"; ctx.fillRect(x, y, u, u);
  }
  ctx.restore();
}
// Team crests above allied castles and heroes. A lord's crest breaks the moment their last pact ends (a betrayal, or the last alliance splitting).
function crestBreakTimes(R) {
  const norm = k => (Array.isArray(k) ? k : String(k).split("|")).slice().sort().join("|"), live = new Set((R.pacts0 || []).map(norm)), has = pid => [...live].some(k => k.split("|").includes(pid)), out = {}, base = new Set([...live].flatMap(k => k.split("|")));
  (R.hl || []).filter(h => h.kind === "betray" || h.kind === "split").sort((a, b) => a.t - b.t).forEach(h => {
    if (h.kind === "betray") {
      const out = h.backedBy ? h.other : h.pid;
      for (const k of live) if (k.split("|").includes(out)) live.delete(k);
    } else { const ids = [h.pid, ...(h.others || [])]; [...live].forEach(k => { if (k.split("|").every(x => ids.includes(x))) live.delete(k); }); }
    base.forEach(pid => { if (out[pid] == null && !has(pid)) out[pid] = h.t; }); });
  return out;
}
function replaySilk(state, pid, time) {
  const breaks = state.crestBreak ??= crestBreakTimes(state.res);
  if (breaks[pid] != null && time >= breaks[pid]) return null;
  const silks = state.silks ??= allianceSilks(replayTeams(state.res));
  return silks.get(pid);
}
function drawTeamCrest(R, pid, cx, cy, w, time) {
  const g = replayTeams(R).find(q => q.ids.includes(pid)); if (!g) return;
  const tb = (replay.crestBreak || (replay.crestBreak = crestBreakTimes(R)))[pid], cols = g.ids.map(() => g.col || TEAM_COLS[0]);
  if (tb == null || time < tb) drawCrest(ctx, cols, g.animal, cx, cy, w); else drawCrestBreak(ctx, cols, g.animal, cx, cy, w, time - tb);
}
// Rubble breaks the spans but still marks where the wall was built. Rebuild
// both sets from this frame so rewinding also undoes any hero barricades.
function replayWalls(R, frame, time) {
  const byOwner = Object.create(null), walls = [];
  (R.wallMeta || []).forEach((w, wi) => {
    const hp = frame.w ? frame.w[wi] : w.maxhp;
    if (hp == null || (w.born != null && time < w.born)) return;
    const group = byOwner[w.pid] ??= { built: [], live: [] };
    const tile = [w.y, w.x];
    group.built.push(tile);
    if (hp > 0) group.live.push(tile);
    walls.push({ w, wi, hp });
  });
  for (const wall of walls) {
    const { w, hp } = wall, { built, live } = byOwner[w.pid];
    wall.links = hp > 0 ? wallLinks(live, w.y, w.x) : 0;
    wall.builtLinks = hp > 0 && live.length !== built.length ? wallLinks(built, w.y, w.x) : wall.links;
  }
  return walls;
}
function drawReplay(t) {
  const R = replay.res, fr = R.frames, time = replay.time;
  let i = Math.min(fr.length - 2, Math.max(0, Math.floor(time / FRAME_DT)));
  while (i < fr.length - 2 && fr[i + 1].t <= time) i++;
  while (i > 0 && fr[i].t > time) i--;
  const f0 = fr[i], f1 = fr[i + 1], a = Math.max(0, Math.min(1, (time - f0.t) / ((f1.t - f0.t) || 1)));
  const friendly = pid => pid === R.me || !!((f0.al >> R.order.indexOf(pid)) & 1);
  {
    const h = f0.h || null;
    const actIdx = h ? h[0] : (f0.c != null ? f0.c : -1);
    const leadIdx = h ? h[2] : actIdx;
    const hProg = h ? h[1] : 0, hState = h ? h[5] : (actIdx >= 0 ? 1 : 0);
    const colIdx = actIdx >= 0 ? actIdx : leadIdx;
    const colPid = colIdx >= 0 ? R.order[colIdx] : null;
    const silk = R.fixedTeams && colPid ? replaySilk(replay, colPid, time) : null;
    const hc = silk ? silk.col : (colPid ? R.colors[colPid] : null);
    drawCentreRing(t, hc, hProg, hState);
  }
  if (R.sudden && time >= R.sudden.t0) { const rr = (R.sudden.r || sdArenaR(R.order.length, false)) * ts, pu = .5 + .5 * Math.sin(t * 4), fade = Math.min(1, (time - R.sudden.t0) / 1.2); ctx.save(); ctx.fillStyle = `rgba(10,4,2,${.4 * fade})`; ctx.beginPath(); ctx.rect(0, 0, W, W); ctx.arc(MID, MID, rr, 0, 7); ctx.fill("evenodd"); // darken everything outside the arena so the eye stays inside it
     ctx.strokeStyle = `rgba(214,60,40,${.55 + .25 * pu})`; ctx.fillStyle = "rgba(120,20,10,.14)"; ctx.lineWidth = ts * .1; ctx.setLineDash([ts * .35, ts * .22]); ctx.lineDashOffset = -t * ts * .6; ctx.beginPath(); ctx.arc(MID, MID, rr, 0, 7); ctx.fill(); ctx.stroke(); ctx.restore(); } // the sudden-death arena
  // your traps and visible ultimate mines until sprung
  R.traps.forEach(tr => { if ((tr.pid === R.me || tr.ult) && !(tr.t0 != null && time < tr.t0) && !(tr.usedT && time >= tr.usedT)) drawTrap(ctx, tr.type, tr.x * ts, (tr.y + .05) * ts, ts * .9); });
  const items = [], pulses = new Map(), healed = new Map();
  const stoneEvs = longFxList().filter(e => e.ty === "rapier" && e.stone && time >= e.t && (e.until == null || time < e.until + (e.ascend ? 2.0 : 1.1)));
  {
    const h = f0.h || null, h1 = f1.h || null;
    // Show active claimer while claiming, locked winner once claimed, or highest-% leader by default when not being claimed
    const flagIdx = h
      ? (h[5] === 3 ? h[2] : h[5] === 1 ? (h[0] >= 0 ? h[0] : h[2]) : (h[3] > 0 ? h[2] : -1))
      : -1;
    const flagPid = flagIdx >= 0 ? R.order[flagIdx] : null;
    const fSilk = R.fixedTeams && flagPid ? replaySilk(replay, flagPid, time) : null;
    const fCol = fSilk ? fSilk.col : (flagPid ? R.colors[flagPid] : null);
    const fBan = !fSilk && flagPid ? ((R.meta || []).find(m => m.kind === "castle" && m.pid === flagPid)?.banner || defaultBanner()) : null;
    queueCentreFlag(items, t, fCol, fBan, fSilk, stoneEvs.length > 0);
    if (stoneEvs.length && typeof drawStoneRapier === "function") {
      const pctOf = hh => !hh ? 0 : (hh[5] === 3 ? 100 : (hh[5] === 1 && hh[0] >= 0 ? hh[1] : hh[3]));
      const p0 = pctOf(h), p1 = pctOf(h1);
      const stoneProg = Math.max(0, Math.min(1, (Math.abs(p1 - p0) <= 15 ? p0 + (p1 - p0) * a : p0) / 100));
      for (const se of stoneEvs) {
        const relAge = se.until != null && time >= se.until ? time - se.until : -1;
        items.push([se.y + .16, () => drawStoneRapier(se.x * ts, se.y * ts, t, relAge >= 0 ? 1 : stoneProg, relAge, !!se.ascend)]);
      }
    }
  }
  // Derive each effect from the replay clock, including after a pause or seek.
  const E = R.events;
  for (let j = lowerBound(E, time - .8); j < E.length && E[j].t <= time; j++) {
    const e = E[j]; if (e.ty !== "totemPulse") continue;
    pulses.set(e.id, 1 - (time - e.t) / .8);
    for (const id of e.targets) healed.set(id, time - e.t);
  }
  replayWalls(R, f0, time).forEach(({ w, wi, hp, links, builtLinks }) => {
    if (replay.sel === "w:" + wi) items.push([w.y + .87, () => { ctx.strokeStyle = "#ffe082"; ctx.lineWidth = ts * .08; ctx.strokeRect(w.x * ts + 2, w.y * ts + 2, ts - 4, ts - 4); }]);
    queueMapWall(items, w.y, w.x, w.tier, Math.max(0, hp) / w.maxhp, R.colors[w.pid], t, w.dir, links, builtLinks); });
  // a castle's waves for the replay: how many are still home, and while they can't go yet, how long until they can (the clock beside the bars).
  // Waves are WAVE_GAP apart; from waveV2 a castle below one of its WAVE_EMERGENCY marks with a wave owed sends it once WAVE_EMERGENCY_GAP has passed.
  const waveStatus = (wv, pid, frac, time) => {
    const total = wv.n ? (wv.n[pid] ?? 0) : wv.total;
    if (!total) return null;
    const ts0 = (wv.t[pid] || []).filter(x => x <= time), left = total - ts0.length, last = ts0.length ? ts0[ts0.length - 1] : null;
    if (!left || last == null || frac <= 0 || (R.sudden && time >= R.sudden.t0)) return { total, left };
    const off = (R.waveRushOff || {})[pid] || [], gone = (wv.i[pid] || []).filter(([x]) => x <= time).map(([, i]) => i);
    const since = time - last, owed = R.waveV2 && WAVE_EMERGENCY.filter(f => frac < f).length > ts0.length && [...Array(total).keys()].some(i => !off.includes(i) && !gone.includes(i));
    const gap = R.waveGap || (owed ? WAVE_EMERGENCY_GAP : WAVE_GAP); // balance v5 battles: one flat gap
    return since < gap ? { total, left, cd: { rem: gap - since, of: gap, rush: !!owed } } : { total, left }; };
  const wv = R.waves ? { i: replay.waveI || (replay.waveI = (R.events || []).reduce((o, e) => { if (e.ty === "wave") (o[e.pid] = o[e.pid] || []).push([e.t, e.i]); return o; }, {})), total: WAVE_COUNT, n: R.waveCounts || null, t: replay.waveT || (replay.waveT = (R.events || []).reduce((o, e) => { if (e.ty === "wave") (o[e.pid] = o[e.pid] || []).push(e.t); return o; }, {})) } : null;
  const isTwoSides = (R.mapId === "twosides" || (typeof CURRENT_MAP_ID !== "undefined" && CURRENT_MAP_ID === "twosides"));
  let westSilk = null, eastSilk = null;
  R.meta.forEach((m, k) => {
    const b = k * 4; if (b >= f0.d.length) return;
    let x = f0.d[b], y = f0.d[b + 1], hp = f0.d[b + 2]; const fl = f0.d[b + 3];
    if (f1.d.length > b && !(f1.d[b + 3] & 1)) { const x1 = f1.d[b], y1 = f1.d[b + 1]; if (Math.hypot(x1 - x, y1 - y) < 1.5) { x += (x1 - x) * a; y += (y1 - y) * a; } }
    const maxhp = replayMaxHp(m, f0);
    const color = R.colors[m.pid] || (m.pid === "neutral" ? "#d62828" : "#888888"), frac = hp / maxhp, fr = friendly(m.pid);
    if (m.kind === "castle") {
      const silk = !(fl & 1) && replaySilk(replay, m.pid, time);
      if (isTwoSides) {
        const sAny = replaySilk(replay, m.pid, time);
        if (sAny) { if (m.tile[1] + .5 < N / 2) westSilk = westSilk || sAny; else eastSilk = eastSilk || sAny; }
      } else queueRoadBanners(items, m.tile, silk);
      if (replay.sel === k) items.push([m.tile[0] + .87, () => { ctx.strokeStyle = "#ffe082"; ctx.lineWidth = ts * .08; ctx.strokeRect(m.tile[1] * ts + 2, m.tile[0] * ts - ts * .3, ts - 4, ts * 1.25); }]);
      items.push([m.tile[0] + .88, () => { drawCastle(m.tile[0], m.tile[1], color, t, R.names[m.pid], null, { frac, dead: fl & 1, friendly: fr, waves: wv ? waveStatus(wv, m.pid, frac, time) : null }, m.banner, m.ctier, typeof lordBadges === "function" ? lordBadges(m.pid) : null, silk);
        if (!(fl & 1) && !silk) drawTeamCrest(R, m.pid, (m.tile[1] + .5) * ts, (m.tile[0] + .88) * ts - ts * 2.1, ts * .8, time); }]); return; }
    { atkIndex(); const dv = lastDie(k, time); const dead = (fl & 1) || (dv && f1.d.length > b + 3 && (f1.d[b + 3] & 1));
      if (dead) { if (dv && time - dv.t < deathLen(m)) items.push([dv.y + .45, () => drawDeath(m, k, color, dv, time - dv.t, t)]); return; } }
    if (m.gt) drawGroundingField(x * ts, y * ts, pulses.get(k) || 0, time - m.born, k);
    if (m.key === "relic") x += titanOffset(k);
    if (healed.has(k)) items.push([Number.MAX_SAFE_INTEGER, () => drawTotemHealing(x * ts, (y + .45) * ts, healed.get(k), k)]);
    const pose = poseOf(k, time, x, y, f0, f1);
    items.push([y + .45, () => {
      const cx = x * ts, by = (y + .45) * ts;
      ctx.save(); if (fl & 8) ctx.globalAlpha = .35;
      const equipped = (m.champ || m.captain) && replayEquipment(m, !!(fl & 256)).items;
      let top;
      if (m.kind === "summon" && m.key === "wolf") top = drawWolf(cx, by, color, pose, m, time);
      else if (m.kind === "totem") top = drawTotem(cx, by, color, m, time, pulses.get(k));
      else {
        if (fl & 256) { // Divine Rapier bearer: radiant golden beam of light from above
          ctx.save();
          const bh = ts * 4.2, bw = ts * .68, gr = ctx.createLinearGradient(cx, by - bh, cx, by + ts * .05);
          gr.addColorStop(0, "rgba(255,228,110,0)");
          gr.addColorStop(.45, "rgba(255,220,88,.22)");
          gr.addColorStop(.85, "rgba(255,214,68,.44)");
          gr.addColorStop(1, "rgba(255,232,128,.6)");
          ctx.fillStyle = gr;
          ctx.beginPath(); ctx.moveTo(cx - bw * .42, by - bh); ctx.lineTo(cx + bw * .42, by - bh); ctx.lineTo(cx + bw * .78, by + ts * .02); ctx.lineTo(cx - bw * .78, by + ts * .02); ctx.closePath(); ctx.fill();
          glow(cx, by - ts * .25, ts * .95, ts * .45, "#ffd34d", .65 + Math.sin(t * 4) * .12);
          ctx.restore();
        }
        if (m.champ) {
          glow(cx, by - ts * .5, ts * 1.0, ts * 1.05, color, .8 + Math.sin(t * 3 + k) * .12);
          ctx.strokeStyle = color; ctx.lineWidth = ts * .06; ctx.beginPath(); ctx.ellipse(cx, by - ts * .05, ts * .36, ts * .13, 0, 0, 7); ctx.stroke();
        } else { // soldiers: a ring in the army's colour on the ground, so rival armies stay apart in a crowd
          ctx.fillStyle = hexA(color, .28); ctx.strokeStyle = hexA(color, .95); ctx.lineWidth = Math.max(1.5, ts * .07); ctx.beginPath(); ctx.ellipse(cx, by - ts * .03, ts * .3, ts * .11, 0, 0, 7); ctx.fill(); ctx.stroke();
        }
        if (equipped) { drawHeroAuras(ctx, cx, by, ts, t, equipped, k); drawHeroOrbs(ctx, cx, by, ts, t, equipped, k, true); }
        if (fl & 4) glow(cx, by - ts * .5, ts * .7, ts * .8, "#ffe082", .7);
        if (pose.flash) glow(cx, by - ts * .5, ts * .6, ts * .7, pose.flash, .6);
        const isFly = !!(UNITS[m.key] && UNITS[m.key].flying);
        const flyLift = isFly ? ts * (.34 + Math.sin(t * 5.2 + k) * .06) : 0;
        if (isFly) {
          ctx.fillStyle = "rgba(0,0,0,.34)"; ctx.beginPath(); ctx.ellipse(cx, by - ts * .02, ts * .38, ts * .14, 0, 0, 7); ctx.fill();
        }
        const ab = m.champ && m.key === "c-necromancer" ? abomScale(k, time) : 1;
        const drawKey = ab > 1 ? "c-zombie" : m.key;
        const av = m.champ && m.key === "c-warrior" ? avatarScale(k, time) : 1;
        const scMul = m.champ ? Math.max(av, ab) : 1;
        const auraCol = ab > 1 ? "#7ad84a" : color;
        if (m.champ && typeof drawHeroUltAura === "function") {
          const ua = heroUltAuraOf(m, k, time);
          if (ua) drawHeroUltAura(ctx, ua.kind, cx, by - ts * .08, ts, time, ua.fade, ua.r);
        }
        top = drawSprite(drawKey, color, cx, by - flyLift, (m.kind === "boss" ? 1.25 : isFly ? 1.22 : m.champ ? 1.15 : m.captain ? 1.05 : m.kind === "summon" ? .9 : .95) * scMul, m.champ ? Object.assign({}, pose, { aura: auraCol }) : (m.merc || m.captain) ? Object.assign({}, pose, { aura: "#ffd24a" }) : pose);
      }
      if (equipped) drawHeroOrbs(ctx, cx, by, ts, t, equipped, k, false);
      if (fl & 16) { ctx.fillStyle = "rgba(140,200,255,.35)"; ctx.beginPath(); ctx.ellipse(cx, by - ts * .4, ts * .3, ts * .45, 0, 0, 7); ctx.fill(); }
      if (fl & 64) { ctx.strokeStyle = "rgba(190,225,255,.95)"; ctx.fillStyle = "rgba(150,200,255,.22)"; ctx.lineWidth = ts * .05; ctx.beginPath(); ctx.ellipse(cx, by - ts * .42, ts * .4, ts * .52, 0, 0, 7); ctx.fill(); ctx.stroke(); } // a shield from a skill
      if (fl & 32) { ctx.strokeStyle = "rgba(127,178,255,.9)"; ctx.lineWidth = ts * .05; ctx.beginPath(); ctx.arc(cx, by - ts * .45, ts * .42, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
      const yb = hpBar(cx, top, Math.max(0, Math.min(1, frac)), fr);
      if (m.champ) drawTeamCrest(R, m.pid, cx, yb - ts * .33 - ts * .26, ts * .44, time);
      if (m.merc) mercTag(cx, yb - ts * .03, t); // a gold coin floating over the head, so hired swords never pass for heroes
      if (m.captain) captainTag(cx, yb - ts * .03, t); // golden star over the Captain
      if (m.champ) nameTag(cx, yb - ts * .02, R.names[m.pid], color, (m.lvl || 1) + ((atkIndex(), replay.lvlEv.get(k)) || []).filter(e => e.t <= time).length);
      if (m.kind === "boss") nameTag(cx, yb - ts * .02, "Santa", color, null);
      if (replay.sel === k) { ctx.strokeStyle = "#ffe082"; ctx.lineWidth = ts * .07; ctx.beginPath(); ctx.ellipse(cx, by - ts * .05, ts * .44, ts * .17, 0, 0, 7); ctx.stroke(); }
      if (fl & 128) { ctx.save(); ctx.strokeStyle = "rgba(255,112,52,.9)"; ctx.lineWidth = ts * .055; ctx.setLineDash([ts * .12, ts * .08]); ctx.beginPath(); ctx.ellipse(cx, by - ts * .04, ts * .38, ts * .18, 0, 0, 7); ctx.stroke(); ctx.restore(); } // surrounded / pinned slow
      if (fl & 256) { // floating golden Divine Rapier icon above bearer's head
        const ry = yb - ts * (m.champ ? .92 : .42) + Math.sin(t * 4.2) * ts * .06, rr = ts * .28;
        ctx.save();
        ctx.fillStyle = "rgba(255, 211, 77, .28)"; ctx.beginPath(); ctx.arc(cx, ry, rr * 1.32, 0, 7); ctx.fill();
        ctx.fillStyle = "rgba(38, 22, 4, .88)"; ctx.strokeStyle = "#ffd34d"; ctx.lineWidth = Math.max(1.5, ts * .045);
        ctx.beginPath(); ctx.arc(cx, ry, rr, 0, 7); ctx.fill(); ctx.stroke();
        const im = typeof ITEM_ART !== "undefined" && ITEM_ART.rapier;
        if (im && im.complete && im.naturalWidth > 0) {
          ctx.beginPath(); ctx.arc(cx, ry, rr * .9, 0, 7); ctx.clip();
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(im, cx - rr * .92, ry - rr * .92, rr * 1.84, rr * 1.84);
        } else {
          ctx.strokeStyle = "#ffe484"; ctx.lineWidth = Math.max(1.5, ts * .06);
          ctx.beginPath(); ctx.moveTo(cx - rr * .45, ry + rr * .45); ctx.lineTo(cx + rr * .45, ry - rr * .45); ctx.stroke();
        }
        ctx.restore();
      }
      if (fl & 2) { ctx.fillStyle = "#ffe082"; for (let s = 0; s < 3; s++) { const an = t * 5 + s * 2.1; ctx.beginPath(); ctx.arc(cx + Math.cos(an) * ts * .22, yb - ts * .1 + Math.sin(an) * ts * .06, ts * .045, 0, 7); ctx.fill(); } }
      ctx.restore();
    }]);
  });
  if (isTwoSides && typeof queueTwoSidesLaneBanners === "function") {
    const allC = (R.meta || []).filter(m => m.kind === "castle" && m.tile).map(m => m.tile);
    queueTwoSidesLaneBanners(items, westSilk, eastSilk, N, treeGeom(allC.length, N, allC, "twosides"));
  }
  drawUnderFx(time); // ground effects go beneath the units
  paintMapScene(ctx, items);
  drawEffects(time);
}
function lastDie(k, time) {
  const arr = replay.dieEv && replay.dieEv.get(k); if (!arr) return null;
  let lo = 0, hi = arr.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (arr[mid].t <= time) lo = mid + 1; else hi = mid; }
  return lo > 0 ? arr[lo - 1] : null;
}
const deathLen = m => m.kind === "summon" ? .9 : m.kind === "totem" ? .8 : m.key === "cart" ? 1.2 : m.key === "ram" ? 1.5 : m.champ ? 2.4 : 1.6;
// Totems shatter on damage and dissolve on expiry.
function drawDeath(m, k, color, dv, age, t) {
  const cx = (dv.x + (m.key === "relic" ? titanOffset(k) : 0)) * ts, by = (dv.y + .45) * ts, L = deathLen(m), flip = !!(replay.face || {})[k], dir = flip ? 1 : -1, cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const fade = cl((L - age) / .6), rnd = (i, s2 = 0) => hash(k * 131 + i, Math.round(dv.t * 10), s2);
  const puff = (st, dur, r0, r1, col, al, ox = 0, oy = 0) => { const p = (age - st) / dur; if (p < 0 || p > 1) return; ctx.fillStyle = hexA(col, al * (1 - p)); ctx.beginPath(); ctx.arc(cx + ox, by - ts * .12 + oy - p * ts * .12, ts * (r0 + (r1 - r0) * p), 0, 7); ctx.fill(); };
  ctx.save();
  if (m.kind === "totem" && dv.shatter) {
    // Split the actual carving into pieces and let them fall in short arcs.
    const sprite = totemSprite(m, color), u = ts / PXU, p = cl(age / L);
    const gold = m.key === "relic", flare = gold ? "#ffcc45" : "#69ff99";
    ctx.imageSmoothingEnabled = false;
    if (p < .4) glow(cx, by - ts * .48, ts * .95, ts * .9, flare, 1 - p / .4);
    for (let i = 0; i < 6; i++) {
      const row = i >> 1, sx = i % 2 ? sprite.width >> 1 : 0, sy = Math.floor(sprite.height * row / 3);
      const w = sx ? sprite.width - sx : sprite.width >> 1, h = Math.floor(sprite.height * (row + 1) / 3) - sy;
      const dx = (i % 2 ? 1 : -1) * (.36 + .62 * rnd(i)) * ts * p;
      const dy = (2.8 * p - 1.3 - rnd(i, 1) * .9) * ts * p;
      ctx.save(); ctx.globalAlpha = cl((1 - p) * 2.4);
      ctx.translate(cx + (sx + w / 2 - sprite.width / 2) * u + dx, by + (sy + h / 2 - sprite.height) * u + dy);
      ctx.rotate((rnd(i, 2) - .5) * 10 * p);
      ctx.drawImage(sprite, sx, sy, w, h, -w * u / 2, -h * u / 2, w * u, h * u);
      ctx.fillStyle = flare; ctx.fillRect(w * u / 2, -h * u / 2, u, u);
      ctx.restore();
    }
    ctx.restore(); return;
  }
  if (m.kind === "summon" || m.kind === "totem") {
    const p = cl(age / L); ctx.globalAlpha = 1 - p; ctx.translate(cx, by); ctx.scale(1 - .25 * p, 1 - .5 * p); ctx.translate(-cx, -by);
    if (m.kind === "summon") { if (m.key === "wolf") drawWolf(cx, by, color, null, m, dv.t); else drawSprite(m.key, color, cx, by, .9, {}); } else drawTotem(cx, by, color, m, dv.t);
    ctx.restore(); ctx.save();
    const pCol = m.kind === "summon" ? (m.key === "wolf" ? color : "#68e882") : "#9cf09c";
    for (let i = 0; i < 6; i++) { const ph = cl((age - i * .05) / .7); if (ph <= 0 || ph >= 1) continue; ctx.fillStyle = hexA(pCol, .8 * (1 - ph)); ctx.fillRect(cx + (rnd(i) - .5) * ts * .5 + Math.sin(ph * 6 + i) * ts * .05, by - ts * (.2 + ph * .8), ts * .06, ts * .06); }
    ctx.restore(); return;
  }
  if (m.key === "cart") { // the blast has already gone off: scorch, smoke and flung splinters
    ctx.fillStyle = "rgba(20,12,6," + (.35 * fade) + ")"; ctx.beginPath(); ctx.ellipse(cx, by, ts * .45, ts * .14, 0, 0, 7); ctx.fill();
    for (let i = 0; i < 4; i++) puff(i * .1, .9, .14, .38, "#3a3330", .6, (rnd(i) - .5) * ts * .6, -rnd(i, 3) * ts * .3);
    for (let i = 0; i < 9; i++) { const p = cl(age / .8), an = rnd(i, 1) * 6.283, v = (.5 + rnd(i, 2)) * ts * .9; ctx.fillStyle = hexA(i % 3 ? "#6a4a2c" : "#2a1a10", 1 - p); ctx.fillRect(cx + Math.cos(an) * v * p, by - ts * .3 + Math.sin(an) * v * p * .5 + p * p * ts * .5 - Math.sin(p * 3.14) * ts * .4, ts * .07, ts * .07); }
    ctx.restore(); return;
  }
  if (m.key === "ram") { // shudders, caves in and splinters
    const p = cl((age - .15) / .6), w = ts * .95 * SW / SH, h = ts * .95;
    ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.beginPath(); ctx.ellipse(cx, by - ts * .02, w * .32, ts * .09, 0, 0, 7); ctx.fill();
    ctx.globalAlpha = fade; ctx.imageSmoothingEnabled = false; ctx.translate(cx + (age < .3 ? Math.sin(age * 90) * ts * .03 : 0), by); ctx.rotate(dir * .22 * p); ctx.scale(1, 1 - .45 * p);
    if (flip) ctx.scale(-1, 1); ctx.drawImage(spr(m.key, color), -w / 2, -h, w, h); ctx.imageSmoothingEnabled = true; ctx.restore(); ctx.save();
    for (let i = 0; i < 8; i++) { const q = cl((age - .1) / 1.0), an = -.3 - rnd(i, 1) * 2.5, v = (.4 + rnd(i, 2)) * ts * .8; ctx.fillStyle = hexA(i % 2 ? "#8a5a2b" : "#5a3f24", 1 - q); ctx.fillRect(cx + Math.cos(an) * v * q, by - ts * .3 + Math.sin(an) * v * q + q * q * ts * .45, ts * .08, ts * .05); }
    for (let i = 0; i < 3; i++) puff(.3 + i * .12, .8, .1, .3, "#8c8478", .5, (rnd(i) - .5) * ts * .6);
    ctx.restore(); return;
  }
  // soldiers and heroes
  const sc = m.champ ? 1.15 : .95, sp0 = spr(m.key, color), h = ts * sc / SH * sp0.height, w = ts * sc / SH * sp0.width, p = cl((age - .1) / .4), ease = 1 + 2 * (p - 1) ** 3 + (p - 1) ** 2;
  ctx.fillStyle = `rgba(0,0,0,${.3 * fade})`; ctx.beginPath(); ctx.ellipse(cx + dir * ease * ts * .2, by - ts * .02, w * (.32 + .25 * ease), ts * .09, 0, 0, 7); ctx.fill();
  if (m.champ && age < .5) { ctx.strokeStyle = hexA(color, .8 * (1 - age / .5)); ctx.lineWidth = ts * .06; ctx.beginPath(); ctx.arc(cx, by - ts * .4, ts * (.3 + age * 2), 0, 7); ctx.stroke(); }
  ctx.globalAlpha = fade; ctx.imageSmoothingEnabled = false;
  ctx.translate(cx + dir * ease * ts * .12 + (age < .12 ? Math.sin(age * 120) * ts * .025 * -dir : 0), by - ease * w * .38);
  ctx.rotate(dir * ease * Math.PI / 2); if (flip) ctx.scale(-1, 1); ctx.drawImage(spr(m.key, color), -w / 2, -h, w, h);
  ctx.imageSmoothingEnabled = true; ctx.restore(); ctx.save();
  if (age < .16) glow(cx, by - ts * .5, ts * .6, ts * .7, "#ffffff", .7 * (1 - age / .16));
  for (let i = 0; i < 3; i++) puff(.35 + i * .06, .55, .08, .24 + i * .04, "#b9ad96", .45, dir * ts * (.15 + i * .2) * 1, -ts * .02);
  const sa = age - .45; if (sa > 0 && sa < 1.4) { const q = sa / 1.4; glow(cx + Math.sin(q * 7 + k) * ts * .08, by - ts * (.3 + q * .9), ts * .16, ts * .2, color, .9 * (1 - q)); ctx.fillStyle = hexA("#ffffff", .7 * (1 - q)); ctx.fillRect(cx + Math.sin(q * 7 + k) * ts * .08 - 1, by - ts * (.3 + q * .9) - 1, 3, 3); }
  ctx.restore();
}
// attack and walk animation: facing, lunge, recoil, cast hop, step bob
function atkIndex() {
  if (replay.atk) return replay.atk;
  const m = new Map(); (replay.res.events || []).forEach(e => { if (e.ty === "atk") { if (!m.has(e.id)) m.set(e.id, []); m.get(e.id).push(e); } });
  const lv = new Map(); (replay.res.events || []).forEach(e => { if (e.ty === "lvl") { if (!lv.has(e.id)) lv.set(e.id, []); lv.get(e.id).push(e); } });
  const dm = new Map(); (replay.res.events || []).forEach(e => { if (e.ty === "die") { if (!dm.has(e.id)) dm.set(e.id, []); dm.get(e.id).push(e); } });
  replay.dieEv = dm; replay.lvlEv = lv; return (replay.atk = m);
}
function poseOf(k, time, x, y, f0, f1) {
  const arr = atkIndex().get(k), o = {}; replay.face = replay.face || {};
  const b = k * 4, moving = f1.d.length > b && !(f1.d[b + 3] & 1) && Math.hypot(f1.d[b] - f0.d[b], f1.d[b + 1] - f0.d[b + 1]) > .02 && Math.hypot(f1.d[b] - f0.d[b], f1.d[b + 1] - f0.d[b + 1]) < 1.5;
  let ev = null, lo = 0;
  if (arr) { let hi = arr.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (arr[mid].t <= time) lo = mid + 1; else hi = mid; } if (lo > 0 && time - arr[lo - 1].t < .45) ev = arr[lo - 1]; }
  if (ev && Math.abs(ev.dx) > .05) replay.face[k] = ev.dx < 0; else if (moving && Math.abs(f1.d[b] - f0.d[b]) > .005) replay.face[k] = f1.d[b] < f0.d[b];
  o.flip = !!replay.face[k];
  if (ev) {
    const age = time - ev.t, L = Math.hypot(ev.dx, ev.dy) || 1, ux = ev.dx / L, uy = ev.dy / L;
    if (ev.k === "m" && age < .3) { const p = Math.sin(age / .3 * Math.PI); o.dx = ux * p * ts * .32; o.dy = uy * p * ts * .16; o.sq = 1 - .07 * p; }
    else if (ev.k === "r" && age < .25) { const p = Math.sin(age / .25 * Math.PI); o.dx = -ux * p * ts * .1; o.sq = 1 + .03 * p; }
    else if (ev.k === "c" && age < .5) { const p = Math.sin(age / .5 * Math.PI); o.dy = -p * ts * .16; o.sq = 1 + .05 * p; o.flash = "#ffe9a8"; }
  }
  // sprite frames: wind-up just before a blow, the strike just after it, otherwise a walk cycle while moving
  const nx = arr && arr[lo || 0], age2 = ev ? time - ev.t : 9;
  if (nx && nx.t > time && nx.t - time < .18 && !(ev && age2 < .1)) o.pose = "a1";
  else if (ev && age2 < .2) o.pose = "a2";
  else if (moving) { const sp = Math.hypot(f1.d[b] - f0.d[b], f1.d[b + 1] - f0.d[b + 1]) / ((f1.t - f0.t) || .2); o.pose = "w" + (Math.floor(time * Math.max(3, Math.min(10, sp * 3.2)) + k * 1.3) & 3); }
  if (moving && !o.dy && !o.pose) o.dy = -Math.abs(Math.sin(time * 14 + k * 1.7)) * ts * .045;
  return o;
}
function longFxList() {
  const E = replay.res.events;
  if (!replay.longFx) replay.longFx = E.filter(e => e.ty === "respawn" || e.ty === "rapier" || e.ty === "zone" || e.ty === "taunt" || e.ty === "shell" || e.ty === "quip" || e.ty === "rune" || e.ty === "runeport");
  return replay.longFx;
}
function drawLongFx(time) { // effects that outlast the 2-second window: respawn countdowns, aerial zone fx, and a dropped Rapier
  const list = longFxList();
  const quipHeights = new Map(); // Rebuild on each frame so seeking gives the same stack of bubbles.
  list.forEach(e => {
    if (e.ty === "zone") { drawZoneFx(e, time); return; }
    if (e.ty === "taunt") { drawTauntFx(e, time); return; }
    if (e.ty === "quip") { drawQuipFx(e, time, quipHeights); return; }
    if (e.ty === "shell") { drawShellFx(e, time); return; }
    if (e.ty === "rune") { drawRuneFx(e, time); return; }
    if (e.ty === "runeport") { drawRuneportFx(e, time); return; }
    if (e.ty === "respawn") {
      if (time < e.t0 || time >= e.t1) return; const left = Math.ceil(e.t1 - time), px = e.x * ts, py = (e.y - 1.8) * ts, col = (replay.res.colors || {})[e.pid] || "#fff";
      ctx.font = `700 ${Math.round(ts * .3)}px Alegreya, Georgia, serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      const w = ts * 1.5, h = ts * .46; ctx.fillStyle = "rgba(30,20,12,.78)"; ctx.fillRect(px - w / 2, py - h / 2, w, h); ctx.fillStyle = col; ctx.fillRect(px - w / 2, py + h / 2 - 3, w * (1 - (e.t1 - time) / (e.t1 - e.t0)), 3);
      ctx.fillStyle = "#f4e6c4"; ctx.fillText("Respawn " + left + "s", px, py - 1); ctx.textAlign = "start";
    } else if (!e.stone && time >= e.t && (e.until == null || time < e.until)) {
      const px = e.x * ts, py = e.y * ts, pulse = .5 + .5 * Math.sin(time * 6);
      ctx.save(); ctx.globalCompositeOperation = "lighter"; const g = ctx.createRadialGradient(px, py, 0, px, py, ts * (.5 + .2 * pulse)); g.addColorStop(0, "rgba(255,220,90,.7)"); g.addColorStop(1, "rgba(255,200,60,0)"); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, ts * .7, 0, 7); ctx.fill(); ctx.restore();
      ctx.font = `700 ${Math.round(ts * .5)}px serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#ffd34d"; ctx.strokeStyle = "#1e140c"; ctx.lineWidth = 3; ctx.strokeText("⚔", px, py - ts * .1 - pulse * 3); ctx.fillText("⚔", px, py - ts * .1 - pulse * 3); ctx.textAlign = "start";
    }
  });
}
// ground zones from skills (caltrops, blizzard, banners, domes, poison clouds...): aerial layer drawn over units (ground layer runs in drawUnderFx)
function drawZoneFx(e, time) {
  if (typeof drawZoneAirFx === "function") { drawZoneAirFx(ctx, e, time, ts); return; }
  const age = time - e.t; if (age < 0 || age > e.dur) return; const x = e.x * ts, y = e.y * ts, R = e.r * ts, fade = Math.min(1, age / .3, (e.dur - age) / .5), c = e.c || "#ffffff";
  ctx.save(); ctx.globalAlpha = fade; ctx.fillStyle = hexA(c, .2); ctx.beginPath(); ctx.ellipse(x, y, R, R * .75, 0, 0, 7); ctx.fill(); ctx.restore();
}
// a taunt: a pulsing line from each taunted enemy back to the taunter
function drawTauntFx(e, time) {
  const age = time - e.t; if (age < 0 || age > e.dur) return; const fr = replayFrameAt(time), a = e.id * 4, b = e.to * 4; if (!fr || fr.d.length <= Math.max(a, b) + 1) return;
  const x1 = fr.d[a] * ts, y1 = (fr.d[a + 1] - .35) * ts, x2 = fr.d[b] * ts, y2 = (fr.d[b + 1] - .35) * ts;
  ctx.save(); ctx.globalAlpha = .55 * Math.min(1, (e.dur - age) / .5); ctx.setLineDash([ts * .14, ts * .1]); ctx.lineDashOffset = -time * ts; ctx.strokeStyle = "#ff6a4a"; ctx.lineWidth = ts * .05; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.setLineDash([]);
  ctx.globalAlpha = 1; ctx.font = `700 ${Math.round(ts * .34)}px Alegreya, Georgia, serif`; ctx.textAlign = "center"; ctx.fillStyle = "#ff6a4a"; ctx.strokeStyle = "#1e140c"; ctx.lineWidth = 3; ctx.strokeText("!", x1, y1 - ts * .7 - Math.sin(time * 8) * 2); ctx.fillText("!", x1, y1 - ts * .7 - Math.sin(time * 8) * 2); ctx.restore();
}
const SHOT_DUR = { rock: .8, arrow: .28, pierce: .34, volley: .44, flame: .34, bullet: .1, orb: .32, spirit: .36, heal: .42, bone: .32, tarrow1: .26, tarrow2: .28, tarrow: .3, tfire: .36, tbomb: .62, tarc: .22, tsnipe: .12 };
// towers: crisp procedural non-sprite shots (muzzle flash on the tower, glowing projectile, impact burst)
const TOWER_SHOT = { tarrow1: 1, tarrow2: 1, tarrow: 1, tfire: 1, tbomb: 1, tarc: 1, tsnipe: 1 };
function drawTowerShot(e, age) {
  const sk = e.sk, dur = SHOT_DUR[sk], u = ts, x1 = e.x1 * ts, y1 = (e.y1 - .55) * ts, x2 = e.x2 * ts, y2 = e.y2 * ts, dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, p = Math.min(1, age / dur), q = Math.max(0, (age - dur) / .45), col = e.c || "#fff";
  const basic = sk === "tarrow1" || sk === "tarrow2";
  const arcH = sk === "tbomb" ? .5 * L + ts * .7 : (sk === "tarrow" || basic) ? .11 * L : 0, at = pp => [x1 + dx * pp, y1 + dy * pp - arcH * 4 * pp * (1 - pp)];
  const glow = (x, y, r, c, a) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, hexA(c, a)); g.addColorStop(1, hexA(c, 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
  const rr = i => hash(Math.round(e.x1 * 40) + i, Math.round(e.y2 * 40), Math.round(e.t * 10));
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  if (age < .18) { const f = 1 - age / .18, mR = basic ? (sk === "tarrow2" ? .36 : .28) : .55; glow(x1, y1, u * (mR + .25 * (1 - f)), basic ? "#ffe8a0" : col, (basic ? .65 : .9) * f); if (!basic) { ctx.strokeStyle = hexA("#ffffff", .8 * f); ctx.lineWidth = u * .05; ctx.beginPath(); ctx.arc(x1, y1, u * (.2 + .45 * (1 - f)), 0, 7); ctx.stroke(); } } // muzzle flash on the tower
  if (p < 1) {
    const [px, py] = at(p);
    if (basic) { // Lv1 single heavy bolt, Lv2 twin bolts: pure procedural streaks + fletched tips
      const [qx, qy] = at(Math.min(1, p + .04)), ang = Math.atan2(qy - py, qx - px);
      const offs = sk === "tarrow2" ? [-.09, .09] : [0], nx = -dy / L, ny = dx / L;
      offs.forEach(o => {
        const ox = nx * o * u, oy = ny * o * u;
        for (let i = 3; i > 0; i--) { const [tx, ty] = at(Math.max(0, p - i * .05)); glow(tx + ox, ty + oy, u * (.11 - i * .02), "#ffe39a", .5 - i * .12); }
        ctx.save(); ctx.translate(px + ox, py + oy); ctx.rotate(ang);
        ctx.strokeStyle = "#f2c97d"; ctx.lineWidth = u * .045; ctx.beginPath(); ctx.moveTo(-u * .32, 0); ctx.lineTo(0, 0); ctx.stroke();
        ctx.fillStyle = "#fff8dc"; ctx.beginPath(); ctx.moveTo(u * .1, 0); ctx.lineTo(-u * .03, -u * .05); ctx.lineTo(-u * .03, u * .05); ctx.closePath(); ctx.fill();
        ctx.restore();
      });
    } else if (sk === "tarc") { // a crackling bolt of lightning straight to the target
      ctx.strokeStyle = hexA(col, .9); ctx.lineWidth = u * .07; ctx.lineJoin = "round"; for (let k = 0; k < 2; k++) { ctx.beginPath(); ctx.moveTo(x1, y1); for (let i = 1; i < 7; i++) { const f = i / 7, j = (rr(i + k * 9 + Math.floor(age * 30)) - .5) * u * .45; ctx.lineTo(x1 + dx * f - dy / Math.hypot(dx, dy) * j, y1 + dy * f + dx / Math.hypot(dx, dy) * j); } ctx.lineTo(x2, y2); ctx.stroke(); ctx.lineWidth = u * .025; ctx.strokeStyle = "rgba(255,255,255,.9)"; }
      glow(x2, y2, u * .5, col, .7);
    } else if (sk === "tsnipe") { // a thick white-hot tracer
      ctx.lineCap = "round"; ctx.strokeStyle = hexA(col, .7); ctx.lineWidth = u * .16; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(px, py); ctx.stroke(); ctx.strokeStyle = "#ffffff"; ctx.lineWidth = u * .06; ctx.stroke();
    } else {
      const trail = sk === "tfire" ? 8 : sk === "tbomb" ? 6 : 5;
      for (let i = trail; i > 0; i--) { const [tx, ty] = at(Math.max(0, p - i * .045)); glow(tx + (rr(i) - .5) * u * .12, ty + (rr(i + 5) - .5) * u * .12, u * (.22 - i * .018), sk === "tfire" ? (i % 2 ? "#ffd23a" : "#ff5a1a") : sk === "tbomb" ? "#ffb04a" : col, .7 - i * .07); }
      if (sk === "tbomb") { ctx.globalCompositeOperation = "source-over"; ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.beginPath(); ctx.ellipse(x1 + dx * p, y1 + dy * p + u * .6, u * .16, u * .06, 0, 0, 7); ctx.fill(); ctx.fillStyle = "#1a1a1e"; ctx.beginPath(); ctx.arc(px, py, u * .17, 0, 7); ctx.fill(); ctx.globalCompositeOperation = "lighter"; glow(px + u * .12, py - u * .14, u * .14, "#fff1a0", .95); }
      else if (sk === "tarrow") { [-1, 0, 1].forEach(k => { const ox = -dy / Math.hypot(dx, dy) * k * u * .16, oy = dx / Math.hypot(dx, dy) * k * u * .16; glow(px + ox, py + oy, u * .16, "#ffe8a0", .9); ctx.fillStyle = "#fffbe8"; ctx.beginPath(); ctx.arc(px + ox, py + oy, u * .05, 0, 7); ctx.fill(); }); }
      else { glow(px, py, u * .34, "#ff7a1a", .95); glow(px, py, u * .16, "#fff3b0", 1); }
    }
  } else if (q < 1) { // the impact
    const big = sk === "tbomb" ? 1.25 : sk === "tsnipe" ? .8 : .7, c2 = sk === "tbomb" || sk === "tfire" ? "#ff7a1a" : col;
    glow(x2, y2, u * big * (.5 + .7 * q), c2, .9 * (1 - q)); glow(x2, y2, u * big * .35 * (1 - q), "#ffffff", .9 * (1 - q));
    ctx.strokeStyle = hexA(sk === "tbomb" ? "#ffd27a" : col, 1 - q); ctx.lineWidth = u * .07 * (1 - q); ctx.beginPath(); ctx.ellipse(x2, y2 + u * .2, u * big * (.3 + q), u * big * (.15 + q * .5), 0, 0, 7); ctx.stroke();
    const n = sk === "tbomb" ? 12 : 7; for (let i = 0; i < n; i++) { const an = i * (6.283 / n) + rr(i) * .6, d = u * big * (.2 + q * .8), h = sk === "tbomb" || sk === "tfire" ? Math.sin(q * 3.1) * u * .4 : 0; ctx.fillStyle = hexA(i % 2 ? "#ffffff" : c2, 1 - q); ctx.fillRect(x2 + Math.cos(an) * d - 2, y2 + Math.sin(an) * d * .6 - h - 2, 5, 5); }
    if (sk === "tsnipe" && q < .5) { ctx.strokeStyle = hexA("#ffffff", 1 - q * 2); ctx.lineWidth = u * .05; for (let i = 0; i < 4; i++) { const an = i * 1.571 + .785; ctx.beginPath(); ctx.moveTo(x2 + Math.cos(an) * u * .15, y2 + Math.sin(an) * u * .15); ctx.lineTo(x2 + Math.cos(an) * u * (.5 + q), y2 + Math.sin(an) * u * (.5 + q)); ctx.stroke(); } }
  }
  ctx.restore();
}
// ranged auto-attacks: an arrow in flight, a rifle tracer, an arcane orb, a spirit wisp, healing orbs and a spinning bone shard, each with its own impact
function drawShotFx(e, age) {
  if (TOWER_SHOT[e.sk]) { if (age <= SHOT_DUR[e.sk] + .5) drawTowerShot(e, age); return; }
  const sk = e.sk, dur = SHOT_DUR[sk] || .25; if (age > dur + .3) return;
  const sc = e.sc || 1, u = ts * sc, x1 = e.x1 * ts, y1 = e.y1 * ts, x2 = e.x2 * ts, y2 = e.y2 * ts, p = Math.min(1, age / dur), dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, col = e.c || "#ffffff";
  const arcH = sk === "rock" ? .7 * L + ts * .9 : sk === "arrow" ? .12 * L : sk === "heal" ? .2 * L + ts * .15 : sk === "bone" ? .08 * L : 0, q = Math.max(0, (age - dur) / .3);
  const at = pp => [x1 + dx * pp, y1 + dy * pp - arcH * 4 * pp * (1 - pp)], rr = (i, s2 = 0) => hash(Math.round(e.x1 * 40) + i, Math.round(e.y2 * 40) + s2, Math.round(e.t * 10));
  const orbAt = (x, y, r, c, a) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.2); g.addColorStop(0, hexA(c, a)); g.addColorStop(1, hexA(c, 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 2.2, 0, 7); ctx.fill(); };
  const spark = (x, y, r, c, a) => { ctx.fillStyle = hexA(c, a); ctx.fillRect(Math.round(x - r / 2), Math.round(y - r / 2), Math.max(2, Math.round(r)), Math.max(2, Math.round(r))); };
  ctx.save();
  if (sk === "rock") { // a boulder lobbed in a high arc, with a shadow on the ground and a puff of dust where it lands
    const gy = y1 + (y2 - y1) * p;
    if (p < 1) { const [px, py] = at(p), r = u * .13; ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.beginPath(); ctx.ellipse(x1 + dx * p, gy + ts * .35, u * .12, u * .05, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "#1e1a14"; ctx.fillRect(Math.round(px - r - 1), Math.round(py - r - 1), Math.round(r * 2 + 2), Math.round(r * 2 + 2)); ctx.fillStyle = "#8a8478"; ctx.fillRect(Math.round(px - r), Math.round(py - r), Math.round(r * 2), Math.round(r * 2)); ctx.fillStyle = "#c4c0b4"; ctx.fillRect(Math.round(px - r), Math.round(py - r), Math.round(r), Math.round(r)); }
    else { const k = Math.min(1, (age - dur) / .3); ctx.globalAlpha = 1 - k; for (let i = 0; i < 6; i++) { const a = i * 1.05 + .3; ctx.fillStyle = i % 2 ? "#b8b0a0" : "#8e8878"; ctx.fillRect(Math.round(x2 + Math.cos(a) * u * (.2 + k * .5)), Math.round(y2 + Math.sin(a) * u * (.1 + k * .25) - k * u * .2), Math.round(u * .12), Math.round(u * .12)); } ctx.globalAlpha = 1; }
  } else if (sk === "arrow") {
    if (p < 1) { const [px, py] = at(p), [qx, qy] = at(Math.min(1, p + .03)), ang = Math.atan2(qy - py, qx - px), len = u * .26;
      ctx.translate(px, py); ctx.rotate(ang); ctx.strokeStyle = "rgba(240,230,190,.25)"; ctx.lineWidth = u * .03; ctx.beginPath(); ctx.moveTo(-len * 2, 0); ctx.lineTo(-len, 0); ctx.stroke();
      ctx.strokeStyle = "#c9a46a"; ctx.lineWidth = u * .035; ctx.beginPath(); ctx.moveTo(-len, 0); ctx.lineTo(0, 0); ctx.stroke();
      ctx.fillStyle = "#d7dde2"; ctx.beginPath(); ctx.moveTo(u * .07, 0); ctx.lineTo(-u * .02, -u * .045); ctx.lineTo(-u * .02, u * .045); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = u * .025; ctx.beginPath(); ctx.moveTo(-len, 0); ctx.lineTo(-len - u * .05, -u * .05); ctx.moveTo(-len, 0); ctx.lineTo(-len - u * .05, u * .05); ctx.stroke();
    } else if (q < 1) { const ang = Math.atan2(dy, dx) + .5; ctx.globalAlpha = 1 - q; ctx.translate(x2, y2); ctx.rotate(ang); ctx.strokeStyle = "#c9a46a"; ctx.lineWidth = u * .035; ctx.beginPath(); ctx.moveTo(-u * .16, 0); ctx.lineTo(0, 0); ctx.stroke(); ctx.rotate(-ang); for (let i = 0; i < 3; i++) spark(Math.cos(i * 2.1) * u * .12 * q, -q * u * .12 + Math.sin(i * 2.1) * u * .05, u * .04, "#e8dcc0", 1 - q); }
  } else if (sk === "pierce") { // Piercing Shot: luminous high-velocity golden-white lance with bow-release flash, sonic wind rings, forward-swept wind cone, and pierce sparks
    const ang = Math.atan2(dy, dx), fade = p < 1 ? 1 : 1 - q;
    const headP = Math.min(1, p * 1.35), tailP = p < 1 ? Math.max(0, headP - .78) : Math.min(.45, q * .45);
    const hx = x1 + dx * headP, hy = y1 + dy * headP, tx0 = x1 + dx * tailP, ty0 = y1 + dy * tailP;
    ctx.globalCompositeOperation = "lighter";
    if (age < .18) { // crisp bow-release flash at the Ranger
      const mf = 1 - age / .18;
      orbAt(x1, y1, u * (.22 + .18 * (1 - mf)), "#ffd97a", .75 * mf);
      ctx.save(); ctx.translate(x1, y1); ctx.rotate(ang);
      ctx.strokeStyle = hexA("#fff8dc", .85 * mf); ctx.lineWidth = u * .045 * mf;
      ctx.beginPath(); ctx.ellipse(u * .06, 0, u * .06, u * (.14 + .22 * (1 - mf)), 0, 0, 7); ctx.stroke();
      ctx.restore();
    }
    ctx.lineCap = "round";
    ctx.strokeStyle = hexA("#ffb84a", .38 * fade); ctx.lineWidth = u * .28 * fade;
    ctx.beginPath(); ctx.moveTo(tx0, ty0); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.strokeStyle = hexA("#ffe89a", .78 * fade); ctx.lineWidth = u * .14 * fade;
    ctx.beginPath(); ctx.moveTo(tx0, ty0); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.strokeStyle = hexA("#ffffff", .98 * fade); ctx.lineWidth = u * .06 * fade;
    ctx.beginPath(); ctx.moveTo(tx0, ty0); ctx.lineTo(hx, hy); ctx.stroke();
    for (let i = 0; i < 3; i++) { // expanding sonic shockwave rings left along the pierced line
      const cp = .26 + i * .28, hitAt = (cp / 1.35) * dur, rAge = age - hitAt;
      if (rAge <= 0 || rAge >= .32) continue;
      const rf = 1 - rAge / .32, rx = x1 + dx * cp, ry = y1 + dy * cp;
      ctx.save(); ctx.translate(rx, ry); ctx.rotate(ang);
      ctx.strokeStyle = hexA(i === 1 ? "#ffffff" : "#ffd97a", .8 * rf); ctx.lineWidth = u * .045 * rf;
      ctx.beginPath(); ctx.ellipse(0, 0, u * (.05 + .04 * (1 - rf)), u * (.13 + .24 * (1 - rf)), 0, 0, 7); ctx.stroke();
      ctx.restore();
    }
    if (headP < 1 || q < .35) { // forward-pointing lance tip and swept-back Mach wind cone
      const tf = headP < 1 ? 1 : 1 - q / .35;
      orbAt(hx, hy, u * .2 * tf, "#ffd97a", .85 * tf);
      ctx.save(); ctx.translate(hx, hy); ctx.rotate(ang);
      ctx.fillStyle = hexA("#ffffff", tf);
      ctx.beginPath(); ctx.moveTo(u * .28, 0); ctx.lineTo(-u * .06, -u * .12); ctx.lineTo(0, 0); ctx.lineTo(-u * .06, u * .12); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = hexA("#ffd97a", .9 * tf); ctx.lineWidth = u * .042;
      ctx.beginPath(); ctx.moveTo(-u * .14, -u * .19); ctx.lineTo(u * .22, 0); ctx.lineTo(-u * .14, u * .19); ctx.stroke();
      ctx.restore();
    }
    const nx = -dy / L, ny = dx / L;
    for (let i = 0; i < 8; i++) {
      const sp = tailP + (headP - tailP) * ((i + .5) / 8), drift = (rr(i, 1) - .5) * u * (.2 + q * .35);
      const sx = x1 + dx * sp + nx * drift, sy = y1 + dy * sp + ny * drift;
      spark(sx, sy, u * (.07 * fade + .02), i % 2 ? "#ffffff" : "#ffd97a", .9 * fade);
    }
  } else if (sk === "volley") { // Arrow Volley: fan of 6 high-arc arrows launched from archer into target circle
    for (let i = 0; i < 6; i++) {
      const st = i * .035, pp = Math.max(0, Math.min(1, (age - st) / (dur * .85)));
      if (age < st || pp >= 1) continue;
      const spreadX = (rr(i, 7) - .5) * u * 1.6, spreadY = (rr(i, 9) - .5) * u * 1.1;
      const tx = x2 + spreadX, ty = y2 + spreadY, ddx = tx - x1, ddy = ty - y1, arc = .38 * Math.hypot(ddx, ddy) + ts * .65;
      const px = x1 + ddx * pp, py = y1 + ddy * pp - arc * 4 * pp * (1 - pp);
      const pp2 = Math.min(1, pp + .04), qx = x1 + ddx * pp2, qy = y1 + ddy * pp2 - arc * 4 * pp2 * (1 - pp2);
      const ang = Math.atan2(qy - py, qx - px), len = u * .3;
      ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
      ctx.strokeStyle = "rgba(255,240,190,.4)"; ctx.lineWidth = u * .04; ctx.beginPath(); ctx.moveTo(-len * 1.9, 0); ctx.lineTo(-len, 0); ctx.stroke();
      ctx.strokeStyle = "#d9b06c"; ctx.lineWidth = u * .042; ctx.beginPath(); ctx.moveTo(-len, 0); ctx.lineTo(0, 0); ctx.stroke();
      ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.moveTo(u * .09, 0); ctx.lineTo(-u * .02, -u * .05); ctx.lineTo(-u * .02, u * .05); ctx.fill();
      ctx.strokeStyle = "#e0443a"; ctx.lineWidth = u * .03; ctx.beginPath(); ctx.moveTo(-len, 0); ctx.lineTo(-len - u * .06, -u * .06); ctx.moveTo(-len, 0); ctx.lineTo(-len - u * .06, u * .06); ctx.stroke();
      ctx.restore();
    }
  } else if (sk === "flame") { // Dragonfire: blazing orange-gold magic fireball & ember stream with splash burst
    ctx.globalCompositeOperation = "lighter";
    if (p < 1) {
      for (let i = 7; i > 0; i--) {
        const pp = Math.max(0, p - i * .055), [tx, ty] = at(pp);
        orbAt(tx + (rr(i, 1) - .5) * u * .14, ty + (rr(i, 2) - .5) * u * .14, u * (.18 - i * .016), i % 2 ? "#ff6a1a" : "#ffd23a", .75 - i * .08);
      }
      const [px, py] = at(p);
      orbAt(px, py, u * .24, "#ff5a1a", .95);
      orbAt(px, py, u * .13, "#fff4b8", 1);
    } else if (q < 1) {
      const f = 1 - q;
      orbAt(x2, y2, u * (.28 + q * .45), "#ff5a1a", .85 * f);
      orbAt(x2, y2, u * .2 * f, "#fff4b8", f);
      ctx.strokeStyle = hexA("#ffb43a", .9 * f); ctx.lineWidth = u * .06 * f;
      ctx.beginPath(); ctx.ellipse(x2, y2 + ts * .15, u * (.3 + q * .85), u * (.18 + q * .5), 0, 0, 7); ctx.stroke();
      for (let i = 0; i < 8; i++) { const an = i * .785 + rr(i) * .4; spark(x2 + Math.cos(an) * u * (.2 + q * .75), y2 + Math.sin(an) * u * (.14 + q * .45) - q * u * .25, u * .07, i % 2 ? "#ffd23a" : "#ff5a1a", f); }
    }
  } else if (sk === "bullet") {
    if (p < 1) { const t0 = Math.max(0, p - .55), ax = x1 + dx * t0, ay = y1 + dy * t0, bx = x1 + dx * p, by2 = y1 + dy * p;
      ctx.lineCap = "round"; ctx.strokeStyle = hexA(col, .55); ctx.lineWidth = u * .08; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by2); ctx.stroke();
      ctx.strokeStyle = "#fffbe8"; ctx.lineWidth = u * .035; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by2); ctx.stroke(); }
    if (age < .09) { const f = 1 - age / .09, ang = Math.atan2(dy, dx); ctx.fillStyle = hexA("#fff1a8", f); ctx.translate(x1, y1); ctx.rotate(ang); ctx.beginPath(); ctx.moveTo(u * .3, 0); ctx.lineTo(u * .06, -u * .07); ctx.lineTo(0, 0); ctx.lineTo(u * .06, u * .07); ctx.fill(); ctx.beginPath(); ctx.moveTo(u * .14, -u * .12); ctx.lineTo(u * .05, 0); ctx.lineTo(u * .14, u * .12); ctx.lineTo(0, 0); ctx.fill(); }
    else if (age >= dur && q < .6) { const f = 1 - q / .6; ctx.strokeStyle = hexA("#ffe9a0", f); ctx.lineWidth = u * .03; for (let i = 0; i < 6; i++) { const an = i * 1.05 + rr(i) * .5, r0 = u * .04 + q * u * .1, r1 = r0 + u * .1; ctx.beginPath(); ctx.moveTo(x2 + Math.cos(an) * r0, y2 + Math.sin(an) * r0); ctx.lineTo(x2 + Math.cos(an) * r1, y2 + Math.sin(an) * r1); ctx.stroke(); } }
  } else if (sk === "orb") {
    if (p < 1) { const [px, py] = at(p); for (let i = 5; i > 0; i--) { const [tx, ty] = at(Math.max(0, p - i * .06)); spark(tx + (rr(i) - .5) * u * .1, ty + (rr(i, 3) - .5) * u * .1, u * (.05 - i * .005), "#ffffff", .6 - i * .1); }
      const r = u * .09 * (1 + .15 * Math.sin(age * 40)); orbAt(px, py, r, col, .9); ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(px, py, r * .55, 0, 7); ctx.fill(); }
    else if (q < 1) { ctx.strokeStyle = hexA(col, 1 - q); ctx.lineWidth = u * .04; ctx.beginPath(); ctx.arc(x2, y2, u * (.08 + q * .3), 0, 7); ctx.stroke(); orbAt(x2, y2, u * .1 * (1 - q), "#ffffff", .8 * (1 - q)); for (let i = 0; i < 6; i++) { const an = i * 1.047 + rr(i) * .6; spark(x2 + Math.cos(an) * u * (.1 + q * .32), y2 + Math.sin(an) * u * (.1 + q * .32), u * .05, col, 1 - q); } }
  } else if (sk === "spirit") {
    if (p < 1) { for (let i = 6; i > 0; i--) { const pp = Math.max(0, p - i * .05), [tx, ty] = at(pp), off = Math.sin(pp * 16 + i) * u * .07; ctx.fillStyle = hexA("#dff3ff", .5 - i * .07); ctx.beginPath(); ctx.arc(tx - dy / L * off, ty + dx / L * off, u * (.07 - i * .008), 0, 7); ctx.fill(); }
      const [px, py] = at(p), r = u * .09; orbAt(px, py, r, col, .8); ctx.fillStyle = "#eaf8ff"; ctx.beginPath(); ctx.arc(px, py, r * .8, 0, 7); ctx.fill(); ctx.fillStyle = "#1a2a44"; ctx.fillRect(px - r * .45, py - r * .2, r * .3, r * .35); ctx.fillRect(px + r * .15, py - r * .2, r * .3, r * .35); }
    else if (q < 1) { orbAt(x2, y2 - q * u * .1, u * .16, col, .6 * (1 - q)); for (let i = 0; i < 4; i++) { ctx.fillStyle = hexA("#eaf8ff", .8 * (1 - q)); ctx.beginPath(); ctx.arc(x2 + (i - 1.5) * u * .1 + Math.sin(q * 6 + i) * u * .03, y2 - q * u * (.25 + i * .06), u * .03, 0, 7); ctx.fill(); } }
  } else if (sk === "heal") {
    const plus = (x, y, r, a) => { ctx.fillStyle = hexA("#d8ffd8", a); ctx.fillRect(x - r / 2, y - r * .18, r, r * .36); ctx.fillRect(x - r * .18, y - r / 2, r * .36, r); };
    if (p < 1) { for (let i = 4; i > 0; i--) { const [tx, ty] = at(Math.max(0, p - i * .07)); plus(tx + (rr(i) - .5) * u * .08, ty, u * (.12 - i * .014), .7 - i * .12); }
      const [px, py] = at(p); orbAt(px, py, u * .08, col, .95); ctx.fillStyle = "#eaffea"; ctx.beginPath(); ctx.arc(px, py, u * .045, 0, 7); ctx.fill(); }
    else if (q < 1) { ctx.strokeStyle = hexA(col, .8 * (1 - q)); ctx.lineWidth = u * .035; ctx.beginPath(); ctx.ellipse(x2, y2 + ts * .3, u * (.15 + q * .25), u * (.06 + q * .1), 0, 0, 7); ctx.stroke(); for (let i = 0; i < 3; i++) plus(x2 + (i - 1) * u * .16, y2 + ts * .2 - q * u * (.4 + i * .08), u * .15, 1 - q); }
  } else if (sk === "bone") {
    if (p < 1) { for (let i = 5; i > 0; i--) { const [tx, ty] = at(Math.max(0, p - i * .06)); ctx.fillStyle = hexA(i % 2 ? "#2a3a2a" : col, .55 - i * .09); ctx.beginPath(); ctx.arc(tx + (rr(i) - .5) * u * .08, ty + (rr(i, 3) - .5) * u * .08, u * (.05 + i * .008), 0, 7); ctx.fill(); }
      const [px, py] = at(p); ctx.translate(px, py); ctx.rotate(age * 26); const bl = u * .22; ctx.fillStyle = "#e9e2cf"; ctx.fillRect(-bl / 2, -u * .022, bl, u * .044); ctx.beginPath(); ctx.arc(-bl / 2, -u * .025, u * .04, 0, 7); ctx.arc(-bl / 2, u * .025, u * .04, 0, 7); ctx.arc(bl / 2, -u * .025, u * .04, 0, 7); ctx.arc(bl / 2, u * .025, u * .04, 0, 7); ctx.fill(); orbAt(0, 0, u * .06, col, .5); }
    else if (q < 1) { for (let i = 0; i < 4; i++) { ctx.fillStyle = hexA(i % 2 ? "#2a3a2a" : col, .6 * (1 - q)); ctx.beginPath(); ctx.arc(x2 + (rr(i) - .5) * u * .3, y2 - q * u * .2 + (rr(i, 4) - .5) * u * .15, u * (.07 + q * .1), 0, 7); ctx.fill(); }
      for (let i = 0; i < 3; i++) { const an = i * 2.1 + rr(i) * 1.5; ctx.fillStyle = hexA("#e9e2cf", 1 - q); ctx.fillRect(x2 + Math.cos(an) * u * .3 * q, y2 + Math.sin(an) * u * .2 * q - Math.sin(q * 3.14) * u * .1, u * .05, u * .03); } }
  }
  ctx.restore();
}
// Spell effects and persistent ground zones that lie beneath the units (craters, frost, runes, pools, flames, roots, traps)
function drawUnderFx(time) {
  if (typeof drawZoneGroundFx === "function") {
    longFxList().forEach(e => { if (e.ty === "zone") drawZoneGroundFx(ctx, e, time, ts); });
  }
  const E = replay.res.events;
  for (let i = lowerBound(E, time - 2.2); i < E.length && E[i].t <= time; i++) { const e = E[i]; if (e.ty === "spell" && PIXFX[e.sp] && PIXFX[e.sp].under) drawSpellFx(e, time - e.t); }
}
// Build cached active windows for hero-attached ultimate auras (matches caster by nearest hero of that class at cast time)
function heroUltWindows(cacheKey, heroKey, matchFn, dur, r) {
  if (replay[cacheKey]) return replay[cacheKey];
  const R = replay.res;
  return (replay[cacheKey] = (R.events || []).filter(matchFn).map(e => {
    const fr = replayFrameAt(e.t); let best = -1, bd = 1e9;
    if (fr && fr.d) R.meta.forEach((m, j) => { if (!m.champ || m.key !== heroKey || j * 4 + 1 >= fr.d.length) return; const d = Math.hypot(fr.d[j * 4] - e.x, fr.d[j * 4 + 1] + (e.ty === "spell" ? .2 : 0) - e.y); if (d < bd) { bd = d; best = j; } });
    return { k: best, t0: e.t, dur, r };
  }));
}
function heroUltAuraOf(m, k, time) {
  const check = (wins, kind) => {
    for (const w of wins) {
      const age = time - w.t0;
      if (w.k === k && age >= 0 && age <= w.dur) return { kind, fade: Math.min(1, age / .3, (w.dur - age) / .5), r: w.r };
    }
    return null;
  };
  if (m.key === "c-warrior") {
    const avDur = (typeof AVATAR_V5 !== "undefined" && AVATAR_V5.dur) || 6;
    const rlDur = (typeof SKILL_FX !== "undefined" && SKILL_FX.rallyDur) || 8;
    return check(heroUltWindows("avatarWin", "c-warrior", e => e.ty === "spell" && e.sp === "v3_warrior_b2_t4", avDur, 1.15), "avatar")
      || check(heroUltWindows("rallyWin", "c-warrior", e => e.ty === "spell" && e.sp === "v3_warrior_b3_t4", rlDur, 1.1), "rally");
  }
  if (m.key === "c-paladin") {
    const hfDur = (typeof SKILL_FX !== "undefined" && SKILL_FX.holyFireDur) || 6;
    const hfR = (typeof SKILL_FX !== "undefined" && SKILL_FX.holyFireR) || 3.5;
    return check(heroUltWindows("holyFireWin", "c-paladin", e => e.ty === "ultfx" && e.k === "holyfire", hfDur, hfR), "holyfire");
  }
  if (m.key === "c-necromancer") {
    const abDur = (typeof SKILL_FX !== "undefined" && SKILL_FX.abomDur) || 7;
    return check(heroUltWindows("abomWin", "c-necromancer", e => e.ty === "spell" && e.sp === "v3_necromancer_b3_t4", abDur, 2.0), "abom");
  }
  if (m.key === "c-rogue") {
    const bfDur = (typeof SKILL_FX !== "undefined" && SKILL_FX.bfuryDur) || 3;
    return check(heroUltWindows("bfuryWin", "c-rogue", e => e.ty === "spell" && e.sp === "v3_rogue_b3_t4", bfDur, 1.15), "bladefury");
  }
  return null;
}
// While Avatar of War burns the warrior hero is drawn larger so he stands out of the flames. Works out which hero cast it from where he stood.
function avatarScale(k, time) {
  const dur = (typeof AVATAR_V5 !== "undefined" && AVATAR_V5.dur) || 6;
  const W = heroUltWindows("avatarWin", "c-warrior", e => e.ty === "spell" && e.sp === "v3_warrior_b2_t4", dur, 1.15);
  let m = 1; W.forEach(w => { const age = time - w.t0; if (w.k !== k || age < 0 || age > w.dur) return; m = Math.max(m, 1 + .4 * Math.min(1, age / .25, (w.dur - age) / .3)); });
  return m;
}
// While Abomination Form is active the Necromancer transforms into a larger hulking Plague Zombie.
function abomScale(k, time) {
  const dur = (typeof SKILL_FX !== "undefined" && SKILL_FX.abomDur) || 7;
  const W = heroUltWindows("abomWin", "c-necromancer", e => e.ty === "spell" && e.sp === "v3_necromancer_b3_t4", dur, 2.0);
  let m = 1; W.forEach(w => { const age = time - w.t0; if (w.k !== k || age < 0 || age > w.dur) return; m = Math.max(m, 1 + .35 * Math.min(1, age / .25, (w.dur - age) / .3)); });
  return m;
}
function drawEffects(time) {
  drawLongFx(time);
  const E = replay.res.events;
  for (let i = lowerBound(E, time - 2.2); i < E.length && E[i].t <= time; i++) {
    const e = E[i], age = time - e.t;
    if (e.ty === "spell" && PIXFX[e.sp] && PIXFX[e.sp].under) continue; // drawn earlier, beneath the units
    if (e.ty === "shot" && e.sk) { drawShotFx(e, age); continue; }
    if (e.ty === "shot") {
      if (e.c === "#ffd36a" && e.w >= 4 && typeof drawDragonSlayerFx === "function") { drawDragonSlayerFx(ctx, e, age, ts); continue; }
      const dur = e.w > 1 ? .35 : .22; if (age > dur) continue;
      const p = age / dur, x1 = e.x1 * ts, y1 = e.y1 * ts, x2 = e.x2 * ts, y2 = e.y2 * ts;
      if (e.w > 1) { ctx.globalAlpha = 1 - p; ctx.strokeStyle = e.c; ctx.lineWidth = ts * .05 * e.w; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.globalAlpha = 1; }
      else {
        const px = x1 + (x2 - x1) * p, py = y1 + (y2 - y1) * p, bx = x1 + (x2 - x1) * Math.max(0, p - .25), byy = y1 + (y2 - y1) * Math.max(0, p - .25);
        ctx.strokeStyle = hexA(e.c, .6); ctx.lineWidth = ts * .04; ctx.beginPath(); ctx.moveTo(bx, byy); ctx.lineTo(px, py); ctx.stroke();
        ctx.fillStyle = e.c; ctx.beginPath(); ctx.arc(px, py, ts * .07, 0, 7); ctx.fill();
      }
    } else if (e.ty === "slash") {
      if (age > .2) continue; ctx.strokeStyle = hexA(e.c, 1 - age / .2); ctx.lineWidth = ts * .06;
      ctx.beginPath(); ctx.arc(e.x * ts, e.y * ts, ts * .3, -2.4 + age * 6, -.6 + age * 6); ctx.stroke();
    } else if (e.ty === "lvl") { // golden glow: a warm halo, a rising column of light and drifting sparks
      if (age > 1.5) continue; const p = age / 1.5, fr = replayFrameAt(time), ok = fr && fr.d && fr.d.length > e.id * 4 + 1,
        px = (ok ? fr.d[e.id * 4] : e.x) * ts, py = (ok ? fr.d[e.id * 4 + 1] : e.y) * ts, rr = ts * (.7 + .8 * Math.sin(Math.min(1, p * 1.8) * Math.PI / 2)), fade = 1 - p;
      ctx.save(); ctx.globalCompositeOperation = "lighter";
      const g = ctx.createRadialGradient(px, py, 0, px, py, rr); g.addColorStop(0, `rgba(255,232,130,${.8 * fade})`); g.addColorStop(.5, `rgba(255,196,60,${.38 * fade})`); g.addColorStop(1, "rgba(255,180,30,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, rr, 0, 7); ctx.fill();
      const ch = ts * 1.9 * Math.min(1, p * 3.5); ctx.fillStyle = `rgba(255,238,160,${.5 * fade})`; ctx.fillRect(px - ts * .2, py - ch, ts * .4, ch);
      for (let s = 0; s < 9; s++) { const a = s * 2.4 + e.id, ph = (p * 1.2 + s * .11) % 1, sx = px + Math.cos(a) * ts * .5 * (.4 + ph), sy = py - ph * ts * 1.6; ctx.fillStyle = `rgba(255,240,170,${.9 * (1 - ph) * fade + .1 * (1 - ph)})`; ctx.fillRect(sx - 2, sy - 2, 4, 4); }
      ctx.restore();
    } else if (e.ty === "aoe") {
      if (age > e.dur) continue;
      if ((e.c === "#ffb347" && e.r >= 2.2) || (e.c === "#ff7a2a" && e.r >= 1.5) || (e.c === "#ff6a2a" && e.r >= 1.7)) {
        drawFirePillarFx(e, age); continue;
      }
      if (e.c === "#7ad84a" && e.r >= 2.3 && typeof drawAbomBlastFx === "function") { drawAbomBlastFx(ctx, e, age, ts); continue; }
      if (e.c === "#7fe08a" && e.r >= 2.4 && typeof drawTitanPulseFx === "function") { drawTitanPulseFx(ctx, e, age, ts); continue; }
      const p = age / e.dur, r = e.r * ts * (.6 + .4 * Math.min(1, p * 3));
      ctx.fillStyle = hexA(e.c, .32 * (1 - p)); ctx.beginPath(); ctx.ellipse(e.x * ts, e.y * ts, r, r * .75, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = hexA(e.c, .9 * (1 - p)); ctx.lineWidth = ts * .05; ctx.stroke();
    } else if (e.ty === "fireorb") { if (age <= (e.dur || .35)) drawFireOrbFx(e, age);
    } else if (e.ty === "sparkfx") { if (age <= (e.dur || .38)) drawSparkFx(e, age);
    } else if (e.ty === "orbfx") { drawOrbFx(e, age, time);
    } else if (e.ty === "ultfx") { if (age <= e.dur) drawUltFx(ctx, e, age, ts);
    } else if (e.ty === "fuse") { // a powder cart or a betrayal bomb
      if (age > e.dur) continue; const p = age / e.dur, on = Math.sin(age * (8 + p * 22)) > 0, x = e.x * ts, y = e.y * ts;
      ctx.save();
      if (e.cart) {
        const rad = ts * (e.r || 1.5);
        ctx.fillStyle = `rgba(255,75,35,${on ? (.18 + .16 * p) : (.06 + .06 * p)})`;
        ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = `rgba(255,${on ? 190 : 80},45,${on ? (.85 + .15 * p) : .45})`;
        ctx.lineWidth = Math.max(1.5, ts * .07);
        ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.stroke();
        ctx.globalCompositeOperation = "lighter";
        const rr = ts * (.55 + .35 * p), g = ctx.createRadialGradient(x, y - ts * .2, 0, x, y - ts * .2, rr);
        g.addColorStop(0, `rgba(255,140,40,${on ? .85 : .25})`); g.addColorStop(1, "rgba(255,50,20,0)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - ts * .2, rr, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else {
        // The betrayal marker draws the same ring as a hero strike. Keep just
        // the fuse sparks here, so the keep and its health bar stay visible.
        for (let s = 0; s < 5; s++) {
          const sa = age * 5 + s * 1.26, sr = ts * (.25 + .55 * ((age * 2.4 + s * .2) % 1));
          ctx.fillStyle = s % 2 ? "#ffe880" : "#ff5a2a";
          ctx.fillRect(x + Math.cos(sa) * sr - 2, y - ts * .25 + Math.sin(sa) * sr * .7 - 2, 4, 4);
        }
        ctx.restore();
      }
    } else if (e.ty === "warn") {
      if (age > e.dur) continue; ctx.setLineDash([ts * .15, ts * .1]); ctx.strokeStyle = hexA(e.c, .5 + .4 * Math.sin(age * 12)); ctx.lineWidth = ts * .06;
      ctx.beginPath(); ctx.ellipse(e.x * ts, e.y * ts, e.r * ts, e.r * ts * .75, 0, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = hexA(e.c, .12); ctx.fill();
    } else if (e.ty === "spell") {
      drawSpellFx(e, age);
    } else if (e.ty === "gold") {
      if (e.hill || e.pid !== replay.res.me) continue;
      const big = e.k === "h" || e.k === "c", dur = big ? 1.55 : 1.15;
      if (age > dur) continue;
      const p = age / dur, ease = 1 - (1 - p) * (1 - p), fade = p < .65 ? 1 : 1 - (p - .65) / .35;
      const bounce = age < .22 ? Math.sin(age / .22 * Math.PI) * .18 : 0;
      const gx = e.x * ts, gy = (e.y - .35 - ease * (big ? 1.05 : .78) - bounce) * ts;
      const r = ts * (big ? .2 : .145), spin = Math.abs(Math.cos(age * 13));
      ctx.save(); ctx.globalAlpha = fade;
      if (big && age < .55) { // golden sparkle burst on hero or keep last hit
        const sp = age / .55;
        for (let s = 0; s < 5; s++) {
          const a = s * 1.257 + .4, dist = ts * (.18 + sp * .55), sx = gx + Math.cos(a) * dist, sy = gy + Math.sin(a) * dist * .75;
          ctx.fillStyle = `rgba(255,244,176,${1 - sp})`;
          ctx.fillRect(sx - 2, sy - 2, 4, 4);
        }
      }
      // spinning gold coin left of the number
      const cx0 = gx - r * 1.45, rx = Math.max(r * .24, r * spin);
      ctx.fillStyle = "#8a5a12"; ctx.beginPath(); ctx.ellipse(cx0 + r * .12, gy, rx, r, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "#f2be35"; ctx.strokeStyle = "#5c3908"; ctx.lineWidth = Math.max(1.2, ts * .035);
      ctx.beginPath(); ctx.ellipse(cx0, gy, rx, r, 0, 0, 7); ctx.fill(); ctx.stroke();
      if (rx > r * .4) {
        ctx.fillStyle = "#fff1a8"; ctx.beginPath(); ctx.ellipse(cx0 - rx * .2, gy - r * .22, rx * .32, r * .28, 0, 0, 7); ctx.fill();
      }
      // +gold number
      const pop = age < .16 ? 1 + .22 * Math.sin(age / .16 * Math.PI) : 1;
      ctx.font = `700 ${Math.round(ts * (big ? .36 : .27) * pop)}px Alegreya, Georgia, serif`;
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.lineWidth = ts * .065; ctx.strokeStyle = "#1e140c";
      const label = `+${e.g}`;
      ctx.strokeText(label, cx0 + r * 1.05, gy + ts * .02);
      ctx.fillStyle = big ? "#ffe678" : "#f7d463";
      ctx.fillText(label, cx0 + r * 1.05, gy + ts * .02);
      ctx.restore();
    } else if (e.ty === "txt") {
      if (age > 1) continue; const big = /^\d+$/.test(e.s);
      ctx.font = `700 ${Math.round(ts * (big ? .34 : .26))}px Alegreya, Georgia, serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.globalAlpha = 1 - age; ctx.lineWidth = ts * .06; ctx.strokeStyle = "#1e140c";
      const y = (e.y - age * .6) * ts; ctx.strokeText(e.s, e.x * ts, y); ctx.fillStyle = e.c; ctx.fillText(e.s, e.x * ts, y);
      ctx.globalAlpha = 1; ctx.textAlign = "start";
    }
  }
}

// Sparkstone proc: jagged cyan lightning arc + 4-point True Strike star flash + crackling sparks
function drawSparkFx(e, age) {
  const dur = e.dur || .38, p = Math.min(1, age / dur), fade = 1 - p;
  const x0 = e.x0 * ts, y0 = e.y0 * ts, x = e.x * ts, y = e.y * ts;
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  // 1. Jagged electric arc from attacker to target
  if (p < .68) {
    const bp = 1 - p / .68, dx = x - x0, dy = y - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    const pts = [[x0, y0]];
    for (let i = 1; i <= 3; i++) {
      const f = i / 4, jag = (i % 2 ? 1 : -1) * ts * (.11 + .04 * Math.sin(e.t * 19 + i * 2.3));
      pts.push([x0 + dx * f + nx * jag, y0 + dy * f + ny * jag]);
    }
    pts.push([x, y]);
    const trace = () => { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.stroke(); };
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.strokeStyle = `rgba(112,200,255,${.85 * bp})`; ctx.lineWidth = Math.max(2, ts * .09 * bp); trace();
    ctx.strokeStyle = `rgba(240,252,255,${.95 * bp})`; ctx.lineWidth = Math.max(1, ts * .036 * bp); trace();
  }
  // 2. Electric 4-point True Strike star burst on impact
  const pop = Math.sin(Math.min(1, p * 2.4) * Math.PI / 2), r = ts * (.3 + .18 * pop), rIn = r * .24;
  const star = (rad, inner) => {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, rr = i % 2 === 0 ? rad : inner;
      const sx = x + Math.cos(a) * rr, sy = y + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    }
    ctx.closePath(); ctx.fill();
  };
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 1.15);
  g.addColorStop(0, `rgba(220,248,255,${.8 * fade})`);
  g.addColorStop(.5, `rgba(112,200,255,${.45 * fade})`);
  g.addColorStop(1, "rgba(112,200,255,0)");
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 1.15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = `rgba(112,200,255,${.9 * fade})`; star(r, rIn);
  ctx.fillStyle = `rgba(255,255,255,${.95 * fade})`; star(r * .62, rIn * .62);
  // 3. Expanding shock ring + crackling spark motes
  ctx.strokeStyle = `rgba(140,220,255,${.8 * fade})`; ctx.lineWidth = Math.max(1.2, ts * .04 * fade);
  ctx.beginPath(); ctx.ellipse(x, y, ts * (.16 + p * .42), ts * (.12 + p * .31), 0, 0, Math.PI * 2); ctx.stroke();
  for (let s = 0; s < 6; s++) {
    const a = s * 1.047 + (e.t * 5.7), d = ts * (.12 + p * .48);
    ctx.fillStyle = s % 2 ? `rgba(255,255,255,${fade})` : `rgba(112,200,255,${fade})`;
    ctx.fillRect(x + Math.cos(a) * d - 1.5, y + Math.sin(a) * d * .75 - 1.5, 3, 3);
  }
  ctx.restore();
}

// dedicated compact Fire Orb splash animation (distinct from the giant keep/powder-cart fire pillar)
function drawFireOrbFx(e, age) {
  const dur = e.dur || .35, p = Math.min(1, age / dur), fade = 1 - p, x = e.x * ts, y = (e.y - .15) * ts, R = Math.min(e.r || 1.3, 1.8) * ts * (.35 + .65 * Math.sin(p * Math.PI / 2));
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  const g = ctx.createRadialGradient(x, y, 0, x, y, R);
  g.addColorStop(0, `rgba(255,244,180,${.75 * fade})`);
  g.addColorStop(.45, `rgba(255,130,38,${.5 * fade})`);
  g.addColorStop(1, "rgba(255,70,20,0)");
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, R, R * .75, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = `rgba(255,180,70,${.85 * fade})`; ctx.lineWidth = Math.max(1.5, ts * .045 * fade);
  ctx.beginPath(); ctx.ellipse(x, y, R * .92, R * .68, 0, 0, 7); ctx.stroke();
  for (let s = 0; s < 6; s++) {
    const a = s * 1.047 + (e.x * 3.1), d = R * (.3 + .75 * p), sx = x + Math.cos(a) * d, sy = y + Math.sin(a) * d * .7 - p * ts * .25;
    ctx.fillStyle = s % 2 ? `rgba(255,235,140,${fade})` : `rgba(255,105,30,${fade})`;
    ctx.fillRect(sx - 2, sy - 2, 4, 4);
  }
  ctx.restore();
}

// each orb the hero owns flies out at the target and plays a distinct impact effect on target hit
function drawOrbFx(e, age, time) {
  if (age > .46) return; const fr = replayFrameAt(time), ok = fr && fr.d && fr.d.length > e.id * 4 + 1; if (!ok) return;
  const sx = fr.d[e.id * 4] * ts, sy = (fr.d[e.id * 4 + 1] - .35) * ts, ex = e.x * ts, ey = e.y * ts, p = Math.min(1, age / .24);
  e.cs.forEach((col, i) => {
    const k = (e.ks && e.ks[i]) || "";
    const n = e.cs.length, off = (i - (n - 1) / 2) * ts * .22, dx = ex - sx, dy = ey - sy, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    const at = q => { const arc = Math.sin(q * Math.PI) * off; return [sx + dx * q + nx * arc, sy + dy * q + ny * arc]; };
    if (p < 1) {
      for (let j = 4; j >= 1; j--) { const [tx, ty] = at(Math.max(0, p - j * .055)); orbGlow(ctx, tx, ty, ts * .045 * (1 - j * .14), col, .5 - j * .09); }
      const [px, py] = at(p); orbGlow(ctx, px, py, ts * .065, col);
    } else {
      const q = Math.min(1, (age - .24) / .22), fade = 1 - q;
      ctx.save(); ctx.globalCompositeOperation = "lighter";
      if (k === "frostdagger") { // crystalline frost burst + icy shards
        ctx.strokeStyle = hexA("#b8ecff", fade); ctx.lineWidth = ts * .045;
        ctx.beginPath(); ctx.arc(ex, ey, ts * (.14 + q * .34), 0, 7); ctx.stroke();
        for (let s = 0; s < 6; s++) {
          const a = s * 1.047 + .2, r0 = ts * (.08 + q * .16), r1 = ts * (.2 + q * .42);
          ctx.strokeStyle = hexA(s % 2 ? "#ffffff" : "#8fd3ff", fade); ctx.lineWidth = ts * .03;
          ctx.beginPath(); ctx.moveTo(ex + Math.cos(a) * r0, ey + Math.sin(a) * r0); ctx.lineTo(ex + Math.cos(a) * r1, ey + Math.sin(a) * r1); ctx.stroke();
        }
      } else if (k === "venomorb") { // bubbling poison droplets rising on target
        for (let s = 0; s < 5; s++) {
          const a = s * 1.257 + .5, rx = Math.cos(a) * ts * (.12 + q * .26), ry = Math.sin(a) * ts * .14 - q * ts * (.18 + (s % 2) * .12);
          ctx.fillStyle = hexA(s % 2 ? "#b9f07a" : "#7ab83a", fade);
          ctx.beginPath(); ctx.arc(ex + rx, ey + ry, ts * (.055 - q * .025), 0, 7); ctx.fill();
        }
      } else if (k === "corruptorb") { // dark purple armour-shatter cross & inward pulse
        ctx.strokeStyle = hexA("#c97aff", fade); ctx.lineWidth = ts * .05;
        const r = ts * (.32 - q * .12);
        ctx.beginPath(); ctx.moveTo(ex - r, ey - r); ctx.lineTo(ex + r, ey + r); ctx.moveTo(ex + r, ey - r); ctx.lineTo(ex - r, ey + r); ctx.stroke();
        ctx.strokeStyle = hexA("#b050e0", fade * .8); ctx.lineWidth = ts * .035;
        ctx.beginPath(); ctx.arc(ex, ey, ts * (.16 + q * .28), 0, 7); ctx.stroke();
      } else { // fireorb or fallback spark ring
        ctx.strokeStyle = hexA(col, fade); ctx.lineWidth = ts * .05; ctx.beginPath(); ctx.arc(ex, ey, ts * (.12 + q * .32), 0, 7); ctx.stroke();
        for (let s = 0; s < 5; s++) { const a = s * 1.257 + i, rr = ts * (.1 + q * .36); ctx.fillStyle = hexA(col, fade); ctx.fillRect(ex + Math.cos(a) * rr - 2, ey + Math.sin(a) * rr - 2, 4, 4); }
      }
      ctx.restore();
    }
  });
}
// the Anti-Magic Shell: a shimmering bubble round the hero for its five seconds
function drawShellFx(e, time) {
  const age = time - e.t; if (age < 0 || age > e.dur) return; const fr = replayFrameAt(time), ok = fr && fr.d && fr.d.length > e.id * 4 + 3; if (!ok || (fr.d[e.id * 4 + 3] & 1)) return;
  const x = fr.d[e.id * 4] * ts, y = (fr.d[e.id * 4 + 1] - .2) * ts, fade = Math.min(1, age / .25, (e.dur - age) / .6), R = ts * .85, pu = .5 + .5 * Math.sin(time * 7);
  ctx.save(); ctx.globalAlpha = fade; ctx.globalCompositeOperation = "lighter";
  const g = ctx.createRadialGradient(x, y, R * .3, x, y, R); g.addColorStop(0, "rgba(120,240,220,.04)"); g.addColorStop(1, `rgba(120,240,220,${.32 + .12 * pu})`); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, R, R * 1.1, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = "rgba(170,255,240,.9)"; ctx.lineWidth = ts * .045; ctx.stroke();
  for (let s = 0; s < 6; s++) { const a = time * 1.5 + s * 1.047; ctx.fillStyle = "rgba(200,255,245,.9)"; ctx.beginPath(); ctx.arc(x + Math.cos(a) * R, y + Math.sin(a) * R * 1.1, ts * .035, 0, 7); ctx.fill(); }
  ctx.restore();
}

// Rune of Homecoming: a violet rune circle gathers round the hero over the 1.5s channel, with motes rising and a filling ring
function drawRuneFx(e, time) {
  const age = time - e.t; if (age < 0 || age > e.dur) return; const fr = replayFrameAt(time), ok = fr && fr.d && fr.d.length > e.id * 4 + 3; if (!ok || (fr.d[e.id * 4 + 3] & 1)) return;
  const x = fr.d[e.id * 4] * ts, y = (fr.d[e.id * 4 + 1] + .15) * ts, k = age / e.dur, R = ts * (1.3 - .5 * k);
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  const g = ctx.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, `rgba(190,150,255,${.15 + .35 * k})`); g.addColorStop(1, "rgba(150,100,255,0)"); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, R, R * .45, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = "rgba(214,194,255,.9)"; ctx.lineWidth = ts * .05; ctx.beginPath(); ctx.ellipse(x, y, R, R * .45, 0, -Math.PI / 2, -Math.PI / 2 + k * 2 * Math.PI); ctx.stroke();
  for (let s = 0; s < 8; s++) { const a = time * 3 + s * .785, h = ((age * 1.6 + s * .13) % 1); ctx.fillStyle = `rgba(220,200,255,${.9 * (1 - h)})`; ctx.beginPath(); ctx.arc(x + Math.cos(a) * R * .8, y + Math.sin(a) * R * .36 - h * ts * 1.2, ts * .04, 0, 7); ctx.fill(); }
  ctx.restore();
}
// the flash where a unit leaves and arrives
function drawRuneportFx(e, time) {
  const age = time - e.t; if (age < 0 || age > .6) return; const x = e.x * ts, y = e.y * ts, k = age / .6;
  ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = `rgba(200,170,255,${.7 * (1 - k)})`; ctx.fillRect(x - ts * .12, y - ts * (1.4 - k * .4), ts * .24, ts * 1.4); ctx.beginPath(); ctx.ellipse(x, y, ts * (.3 + .5 * k), ts * (.14 + .2 * k), 0, 0, 7); ctx.fill(); ctx.restore();
}

// Compact Hill capture progress HUD pill (Leader + Your progress while unclaimed, plus brief claimed banner; supports Dual Hills on Figure-8)
function drawHillOverlay() {
  const R = replay && replay.res; if (!R || !R.frames || !R.frames.length) return;
  const time = replay.time;
  if (R.sudden && time >= R.sudden.t0) return;
  const fr = R.frames;
  let i = Math.min(fr.length - 1, Math.max(0, Math.floor(time / FRAME_DT)));
  while (i < fr.length - 1 && fr[i + 1].t <= time) i++;
  while (i > 0 && fr[i].t > time) i--;
  const nm = p => (R.names && R.names[p]) || (R.results && (R.results.find(x => x.pid === p) || {}).name) || "A lord";
  const hs = fr[i] && Array.isArray(fr[i].hs) ? fr[i].hs : null;
  if (hs) {
    const names = ["Summit", "Lower"];
    const active = [];
    hs.forEach((h, hi) => {
      if (!h) return;
      const [actIdx, actProg, leadIdx, leadProg, , hState] = h;
      if (leadProg <= 0 && hState === 0) return;
      const claimEv = (R.events || []).find(e => e.ty === "hillclaim" && (e.hi === hi || (e.hi == null && hi === 0)));
      if (hState === 3 && (!claimEv || time - claimEv.t > 3.5)) return;
      const leadPid = leadIdx >= 0 ? R.order[leadIdx] : null;
      const actPid = actIdx >= 0 ? R.order[actIdx] : null;
      const topPid = hState === 1 && actPid ? actPid : leadPid;
      const topPct = hState === 1 && actPid ? actProg : leadProg;
      const topCol = topPid ? R.colors[topPid] : "#e2b33c";
      const who = topPid ? (topPid === R.me ? "You" : nm(topPid)) : "Contested";
      active.push({ label: `⛰ ${names[hi] || "Hill"} · ${who}`, pct: topPct, col: topCol, hState });
    });
    if (!active.length) return;
    const w = Math.min(236, vw - 24), pad = 8, barH = 7, rowH = 22, boxH = 8 + active.length * rowH;
    const x = (vw - w) / 2, y = Math.max(54, vh * .085);
    const anyClaim = active.some(a => a.hState === 3), anyCont = active.some(a => a.hState === 2);
    ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "rgba(18,12,8,.78)";
    ctx.strokeStyle = anyCont ? "#ffae36" : anyClaim ? "#ffd34d" : "rgba(226,179,60,.6)";
    ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect(x, y, w, boxH, 8); ctx.fill(); ctx.stroke();
    active.forEach((a, idx2) => {
      const ry = y + 5 + idx2 * rowH;
      ctx.font = "700 11px system-ui, sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillStyle = "#f6e4b8"; ctx.fillText(a.label, x + pad, ry, w - pad * 2 - 48);
      ctx.textAlign = "right"; ctx.fillStyle = a.hState === 2 ? "#ffae36" : "#ffd34d";
      ctx.fillText(a.hState === 3 ? "CLAIMED!" : a.hState === 2 ? "CONTESTED" : `${a.pct}%`, x + w - pad, ry);
      ctx.fillStyle = "rgba(255,255,255,.16)"; ctx.fillRect(x + pad, ry + 13, w - pad * 2, barH);
      ctx.fillStyle = a.col || "#e2b33c"; ctx.fillRect(x + pad, ry + 13, (w - pad * 2) * Math.min(1, a.pct / 100), barH);
    });
    ctx.restore();
    return;
  }
  const h = fr[i] && fr[i].h; if (!h) return;
  const [actIdx, actProg, leadIdx, leadProg, myProg, hState] = h;
  if (leadProg <= 0 && hState === 0) return;
  const claimEv = (R.events || []).find(e => e.ty === "hillclaim");
  if (hState === 3 && (!claimEv || time - claimEv.t > 3.5)) return;
  const leadPid = leadIdx >= 0 ? R.order[leadIdx] : null;
  const actPid = actIdx >= 0 ? R.order[actIdx] : null;
  const showMine = hState !== 3 && myProg > 0 && leadPid !== R.me;
  const w = Math.min(220, vw - 24), pad = 8, barH = 7, rows = showMine ? 2 : 1, boxH = rows === 2 ? 48 : 30;
  const x = (vw - w) / 2, y = Math.max(54, vh * .085);
  ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "rgba(18,12,8,.78)"; ctx.strokeStyle = hState === 2 ? "#ffae36" : hState === 3 ? "#ffd34d" : "rgba(226,179,60,.6)";
  ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect(x, y, w, boxH, 8); ctx.fill(); ctx.stroke();
  const drawRow = (ry, label, pct, col) => {
    ctx.font = "700 11px system-ui, sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "top";
    ctx.fillStyle = "#f6e4b8"; ctx.fillText(label, x + pad, ry, w - pad * 2 - 36);
    ctx.textAlign = "right"; ctx.fillStyle = hState === 2 ? "#ffae36" : "#ffd34d";
    ctx.fillText(hState === 3 ? "CLAIMED!" : hState === 2 ? "CONTESTED" : `${pct}%`, x + w - pad, ry);
    ctx.fillStyle = "rgba(255,255,255,.16)"; ctx.fillRect(x + pad, ry + 13, w - pad * 2, barH);
    ctx.fillStyle = col || "#e2b33c"; ctx.fillRect(x + pad, ry + 13, (w - pad * 2) * Math.min(1, pct / 100), barH);
  };
  const topPid = hState === 1 && actPid ? actPid : leadPid;
  const topPct = hState === 1 && actPid ? actProg : leadProg;
  const silks = replay.silks || null;
  const topSilk = R.fixedTeams && topPid && silks ? silks.get(topPid) : null;
  const topCol = topSilk ? topSilk.col : (topPid ? R.colors[topPid] : "#e2b33c");
  const topLead = (topSilk && topSilk.lead) || topPid;
  const tGroups = R.fixedTeams && typeof fixedTeamGroupsFor === "function" ? fixedTeamGroupsFor(R.order, R.modeId, nm) : null;
  const topGroup = tGroups && topPid ? tGroups.find(g => g.pids.includes(topPid)) : null;
  const topName = topPid ? (topGroup ? topGroup.name : R.fixedTeams && typeof allianceTitle === "function" ? allianceTitle(nm(topLead)) : (topPid === R.me ? "You" : nm(topPid))) : "The Hill";
  const topLbl = `⛰ ${topName}`;
  drawRow(y + 5, topLbl, topPct, topCol);
  const mySilk = R.fixedTeams && silks ? silks.get(R.me) : null;
  const sameTeam = !!(R.fixedTeams && topSilk && mySilk && topSilk.col === mySilk.col && topSilk.animal === mySilk.animal);
  if (showMine && !sameTeam) drawRow(y + 26, R.fixedTeams ? "Your team" : "You", myProg, mySilk ? mySilk.col : (R.colors[R.me] || "#29c6e8"));
  ctx.restore();
}

// Sudden death announcement and countdown, drawn over the screen: "SUDDEN DEATH" and the count while the armies stand ready, then a short "FIGHT!"
function drawSuddenOverlay() {
  const sdn = replay.res && replay.res.sudden; if (!sdn) return; const time = replay.time, age = time - sdn.t0; if (age < 0) return;
  const serif = "Alegreya, Georgia, serif", s = Math.min(1, vw / 420), cx = vw / 2;
  ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const say = (txt, y, size, col, a = 1) => { ctx.globalAlpha = a; ctx.font = `800 ${size}px ${serif}`; ctx.lineWidth = Math.max(4, size / 6); ctx.strokeStyle = "rgba(20,8,4,.9)"; ctx.strokeText(txt, cx, y, vw - 24); ctx.fillStyle = col; ctx.fillText(txt, cx, y, vw - 24); ctx.globalAlpha = 1; };
  if (time < sdn.go) {
    const n = Math.max(1, Math.ceil(sdn.go - time)), ph = (sdn.go - time) % 1, pop = 1 + .35 * (1 - ph);
    ctx.fillStyle = `rgba(40,6,4,${Math.min(.45, age * 1.2)})`; ctx.fillRect(0, vh * .3, vw, vh * .32); // a dark band across the middle, behind the countdown
    say("SUDDEN DEATH", vh * .38, 38 * s, "#ff5a3a", Math.min(1, age * 2.5)); say("Fight to the last. No retreat.", vh * .44, 16 * s, "#f6e4b8", Math.min(1, age * 2));
    say(String(n), vh * .54, 64 * s * pop, "#ffd34d");
  } else if (time - sdn.go < 1.4) { const k = (time - sdn.go) / 1.4; say("FIGHT!", vh * .46, 52 * s * (1 + .25 * (1 - k)), "#ff5a3a", 1 - k * k); }
  else { say("SUDDEN DEATH", vh * .05, 15 * s, "#ff8a6a", .8); }
  ctx.restore();
}

// The last alliance breaks (the war's final battle, plans stamped finV2): a banner across the screen for a few seconds
function drawLastAllyOverlay() {
  const la = replay.res && replay.res.lastAlly; if (!la) return; const age = replay.time - la.t; if (age < 0 || age > 4.2) return;
  const serif = "Alegreya, Georgia, serif", s = Math.min(1, vw / 420), cx = vw / 2, a = Math.min(1, age * 3, (4.2 - age) / .6), pop = 1 + .3 * Math.max(0, 1 - age / .3);
  ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const say = (txt, y, size, col) => { ctx.globalAlpha = a; ctx.font = `800 ${size}px ${serif}`; ctx.lineWidth = Math.max(4, size / 6); ctx.strokeStyle = "rgba(20,8,4,.9)"; ctx.strokeText(txt, cx, y, vw - 24); ctx.fillStyle = col; ctx.fillText(txt, cx, y, vw - 24); };
  ctx.globalAlpha = a * .6; ctx.fillStyle = "#2a0a24"; ctx.fillRect(0, vh * .3, vw, vh * .24);
  ctx.globalAlpha = a; ctx.fillStyle = "#e2b33c"; ctx.fillRect(0, vh * .3, vw, 3); ctx.fillRect(0, vh * .54 - 3, vw, 3);
  say("THE LAST ALLIANCE BREAKS", vh * .39, 30 * s * pop, "#ffd34d");
  const nm = p => (replay.res.names && replay.res.names[p]) || "A lord";
  say(`${la.pids.map(nm).join(" vs ")}`, vh * .45, 17 * s, "#f6e4b8"); say("Only one banner can win the war", vh * .5, 15 * s, "#ff8a6a");
  ctx.restore();
}

// Read the battle's frozen banner. A blank override uses the general elimination line,
// then the same stock line on every device, chosen by the speaker and the moment.
function tauntOf(R, pid, k, salt = 0, target) {
  const banner = (R.meta || []).find(x => x.kind === "castle" && x.pid === pid)?.banner;
  return bannerTaunt(banner, pid, k, salt, target);
}
function bannerTaunt(banner, pid, k, salt, target) {
  const special = k === "th" ? heroTaunt(banner, target) : k === "tc" ? cleanTaunt(banner?.tc) : "";
  const own = special || cleanTaunt(k === "tv" ? banner?.tv : banner?.te);
  if (own) return own;
  const L = k === "tv" ? BOT_TAUNTS_TV : BOT_TAUNTS_TE;
  return L[Math.floor(hash(botSeed(String(pid)), salt, k === "tv" ? 11 : 13) * L.length)];
}
function wrapWords(txt, n) {
  const out = [];
  let cur = "";
  for (let word of txt.split(" ")) {
    if (cur && cur.length + 1 + word.length > n) { out.push(cur); cur = ""; }
    if (word.length > n) {
      const chars = [...word]; // Keep surrogate pairs together.
      while (chars.length > n) out.push(chars.splice(0, n).join(""));
      word = chars.join("");
    }
    cur = cur ? cur + " " + word : word;
  }
  if (cur) out.push(cur);
  return out;
}
function drawQuipFx(e, time, heights) { // a speech bubble over whoever struck the blow, for three seconds
  const age = time - e.t; if (age < 0 || age > 3.2) return; const fr = replayFrameAt(time), b = e.id * 4; if (!fr || !fr.d || fr.d.length <= b + 3) return;
  const txt = tauntOf(replay.res, e.pid, e.k, Math.floor(e.t), e.target); if (!txt) return;
  const x = fr.d[b] * ts, y = (fr.d[b + 1] - 1.15) * ts, a = Math.min(1, age / .2, (3.2 - age) / .5), pop = 1 + .15 * Math.max(0, 1 - age / .25), fs = Math.max(11, Math.round(ts * .3));
  ctx.save(); ctx.globalAlpha = a; ctx.font = `700 ${fs}px Alegreya, Georgia, serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const lines = wrapWords(txt, 16), w = Math.max(...lines.map(l => ctx.measureText(l).width)) + fs * 1.1, h = lines.length * fs * 1.2 + fs * .8, col = (replay.res.colors || {})[e.pid] || "#8a6418";
  const offset = heights.get(e.id) || 0;
  heights.set(e.id, offset + h * pop + fs * .4);
  ctx.translate(x, y - offset); ctx.scale(pop, pop);
  ctx.fillStyle = "#f6ecd0"; ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, ts * .06); ctx.beginPath(); ctx.roundRect(-w / 2, -h, w, h, fs * .5); ctx.fill(); ctx.stroke();
  if (!offset) {
    ctx.beginPath(); ctx.moveTo(-fs * .35, -1); ctx.lineTo(0, fs * .6); ctx.lineTo(fs * .35, -1); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = "#f6ecd0"; ctx.fillRect(-fs * .33, -ctx.lineWidth - 1, fs * .66, ctx.lineWidth + 2);
  }
  ctx.fillStyle = "#2b1b0c"; lines.forEach((l, i) => ctx.fillText(l, 0, -h + fs * .4 + fs * 1.2 * (i + .5)));
  ctx.restore();
}

// Pixel-art Pillar of Fire explosion (used by Betrayal keep bombs, Powder Carts, and Goblin Sappers)
function drawFirePillarFx(e, age) {
  const p = Math.max(0, Math.min(1, age / e.dur));
  const sc = Math.max(.45, Math.min(.75, (e.r || 2.6) / 2.5 * .6));
  const cx = e.x * ts, cy = (e.y + .25) * ts;
  const px = Math.max(2, Math.round(ts * .05));
  const snap = v => Math.round(v / px) * px;
  const rnd = (i, s2 = 0) => hash(Math.round(e.x * 31) + i * 17, Math.round(e.y * 29) + s2 * 13, 97);
  const rise = Math.min(1, p / .26);
  const fade = p < .56 ? 1 : Math.max(0, 1 - (p - .56) / .44);
  const smokeFade = p < .7 ? 1 : Math.max(0, 1 - (p - .7) / .3);
  const H = ts * 2.85 * sc * (0.28 + 0.72 * rise);
  const Wcol = ts * .72 * sc * (1 - p * .1);
  // Helper: draw a pixel-quantized blocky puff circle
  const pixPuff = (x, y, r, col, al = 1) => {
    if (r < px * .4 || al <= .01) return;
    ctx.fillStyle = col; ctx.globalAlpha = al;
    const rr = Math.ceil(r / px);
    const sx0 = snap(x), sy0 = snap(y);
    for (let dy = -rr; dy <= rr; dy++) {
      const span = Math.floor(Math.sqrt(Math.max(0, rr * rr - dy * dy)) + .35);
      if (span >= 0) ctx.fillRect(sx0 - span * px, sy0 + dy * px, (span * 2 + 1) * px, px);
    }
  };
  ctx.save();
  // 1. Ground scorch, shockwave ring & jagged radial fire rays
  const ringR = e.r * ts * .6 * (.42 + .65 * Math.min(1, p * 1.9));
  ctx.globalAlpha = .72 * fade;
  ctx.strokeStyle = "#ffe8a6"; ctx.lineWidth = Math.max(2, px * 1.1 * fade);
  ctx.beginPath(); ctx.ellipse(cx, cy, ringR, ringR * .5, 0, 0, 7); ctx.stroke();
  ctx.globalAlpha = .48 * fade;
  ctx.strokeStyle = "#ff6a1a"; ctx.lineWidth = Math.max(2, px * 1.6 * fade);
  ctx.beginPath(); ctx.ellipse(cx, cy, ringR * .82, ringR * .4, 0, 0, 7); ctx.stroke();
  if (p < .78) {
    const rf = 1 - p / .78;
    for (let i = 0; i < 12; i++) {
      const an = (i / 12) * Math.PI * 2 + (rnd(i, 1) - .5) * .35;
      const len = ts * sc * (.95 + rnd(i, 2) * 1.1) * Math.min(1, p * 4.5);
      const ex = cx + Math.cos(an) * len, ey = cy + Math.sin(an) * len * .48 - ts * .12;
      ctx.globalAlpha = .92 * rf;
      ctx.strokeStyle = i % 2 ? "#ff5c14" : "#ffae24"; ctx.lineWidth = Math.max(2, px * 1.5 * rf);
      ctx.beginPath(); ctx.moveTo(cx, cy - ts * .08); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.strokeStyle = "#fff6cc"; ctx.lineWidth = Math.max(1.5, px * .7 * rf);
      ctx.beginPath(); ctx.moveTo(cx, cy - ts * .08); ctx.lineTo(cx + (ex - cx) * .62, cy - ts * .08 + (ey - cy) * .62); ctx.stroke();
    }
  }
  // 2. Back dark mushroom smoke crown (drawn behind fire column)
  const capY = cy - H, capW = ts * 1.75 * sc * (.45 + .55 * Math.min(1, p * 2.2));
  const smokeBack = [
    [-.88, .12, .56], [.88, .1, .58], [-.48, -.3, .66], [.48, -.28, .68], [0, -.46, .72],
    [-1.12, -.05, .44], [1.14, -.04, .45], [-.75, -.26, .48], [.78, -.24, .5]
  ];
  smokeBack.forEach(([ox, oy, rr], i) => {
    const drift = p * ts * .2 * (ox >= 0 ? 1 : -1);
    pixPuff(cx + ox * capW * .7 + drift, capY + oy * ts * sc * .85 - p * ts * .2, ts * sc * rr * (.65 + .35 * rise), i % 2 ? "#1e1622" : "#2c202c", .94 * smokeFade);
  });
  // 3. Towering vertical pillar of fire — layered by heat pass so the incandescent core flows seamlessly top-to-bottom!
  const segs = 12, colPts = [];
  for (let i = 0; i < segs; i++) {
    const f = i / (segs - 1), sy = cy - f * H;
    const wob = Math.sin(p * 14 + i * 1.2 + rnd(i) * 6) * ts * .1 * sc;
    const taper = f < .18 ? 1.25 - f * 1.5 : f > .78 ? .85 + (f - .78) * 2.3 : .82 + Math.sin(f * 3.14) * .18;
    colPts.push([cx + wob, sy, Wcol * taper, f]);
  }
  colPts.forEach(([x, y, r]) => pixPuff(x, y, r * 1.06, "#9e1c14", .9 * fade));
  colPts.forEach(([x, y, r]) => pixPuff(x, y, r * .84, "#e85216", .95 * fade));
  colPts.forEach(([x, y, r]) => pixPuff(x, y, r * .58, "#ff9d24", .97 * fade));
  colPts.forEach(([x, y, r, f]) => pixPuff(x, y, r * (.34 + (f < .22 || f > .78 ? .1 : 0)), "#fff5c4", fade));
  // 4. Under-lit fiery pockets inside the mushroom cap (also layered by heat)
  const capFire = [[-.52, .12, .44], [.5, .1, .46], [0, .06, .54], [-.26, -.12, .4], [.28, -.14, .42]];
  const capPts = capFire.map(([ox, oy, rr]) => [cx + ox * capW * .66, capY + oy * ts * sc * .72 - p * ts * .16, ts * sc * rr * rise]);
  capPts.forEach(([fx, fy, r], i) => pixPuff(fx, fy, r, i % 2 ? "#c93216" : "#eb641a", .94 * fade));
  capPts.forEach(([fx, fy, r]) => pixPuff(fx, fy + px, r * .66, "#ffb632", .96 * fade));
  capPts.forEach(([fx, fy, r]) => pixPuff(fx, fy + px * 2, r * .34, "#fff6c4", fade));
  // 5. Coiling dark charcoal smoke ring wrapping across the mid-column (signature silhouette!)
  const midY = cy - H * .48;
  for (let i = 0; i < 7; i++) {
    const k = (i / 6) - .5;
    const sx = cx + k * Wcol * 2.4 + Math.sin(p * 5 + i) * px;
    const sy = midY - k * ts * .46 * sc;
    const r = ts * sc * (.25 + .15 * (1 - Math.abs(k) * 1.4)) * (.7 + .3 * rise);
    pixPuff(sx, sy + px * 1.5, r * .92, "#7d2818", .84 * smokeFade);
    pixPuff(sx, sy, r, i % 2 ? "#241b26" : "#382a36", .94 * smokeFade);
  }
  // 6. Bright white-gold base flash at ground zero
  if (p < .55) {
    const bf = 1 - p / .55;
    pixPuff(cx, cy - ts * .15, Wcol * 1.05 * bf, "#ffae2b", .9 * bf);
    pixPuff(cx, cy - ts * .1, Wcol * .62 * bf, "#fffbe0", bf);
  }
  // 7. Flying dark debris rocks & glowing pixel embers
  for (let i = 0; i < 10; i++) {
    const an = (i / 10) * Math.PI * 2 + rnd(i, 3) * .5;
    const spd = ts * sc * (1.2 + rnd(i, 4) * 1.6);
    const rx = snap(cx + Math.cos(an) * spd * p);
    const ry = snap(cy + Math.sin(an) * spd * .45 * p - Math.sin(p * Math.PI) * ts * sc * (1.1 + rnd(i, 5) * 1.2));
    ctx.globalAlpha = smokeFade;
    ctx.fillStyle = i % 2 ? "#2e221b" : "#4a3628";
    ctx.fillRect(rx, ry, px * 1.6, px * 1.4);
    ctx.fillStyle = "#ff8526";
    ctx.fillRect(rx, ry, px * .6, px * .6);
  }
  for (let i = 0; i < 16; i++) {
    const ex = snap(cx + (rnd(i, 6) - .5) * capW * 1.7 + Math.sin(p * 8 + i) * px * 2);
    const ey = snap(cy - rnd(i, 7) * H * 1.25 - p * ts * 1.1);
    ctx.globalAlpha = fade;
    ctx.fillStyle = i % 3 === 0 ? "#fff6c4" : i % 3 === 1 ? "#ffaa2b" : "#ff4b1f";
    ctx.fillRect(ex, ey, px, px);
  }
  ctx.restore();
}

// the tag over a mercenary in the replay: a small gold coin with crossed blades that bobs gently above the health bar
function mercTag(cx, y, t) {
  const cv = mercCoin(), k = Math.max(2, ts * .034), w = cv.width * k, h = cv.height * k, bob = Math.sin(t * 3 + cx) * ts * .02, sm = ctx.imageSmoothingEnabled;
  ctx.save(); ctx.imageSmoothingEnabled = false;
  ctx.drawImage(cv, cx - w / 2, y - h + bob, w, h); ctx.imageSmoothingEnabled = sm; ctx.restore();
}

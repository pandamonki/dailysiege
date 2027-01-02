const rivalLabel = rv => { const b = bountyMap()[rv.id]; return (isLive() && rv.lvl ? `${rv.name} · Lv ${rv.lvl}` : rv.name) + (b ? ` · ♛+${b}g` : ""); }; // a rival's hero level as it stood at the end of the last battle
// Drawing each frame and the animation loop

function currentMapHills() {
  const mapId = typeof CURRENT_MAP_ID !== "undefined" ? CURRENT_MAP_ID : "classic";
  if (typeof mapHasHill === "function" && !mapHasHill(mapId)) return [];
  const TG = typeof treeGeom === "function" ? treeGeom(castleTiles.length || 8, N, castleTiles, mapId) : null;
  if (TG && Array.isArray(TG.hills)) return TG.hills;
  return [{ x: N / 2, y: N / 2, r: CTR_R }];
}
function drawCentreRing(t, color, prog = 0, state = 0) {
  const hills = currentMapHills();
  if (!hills.length) return;
  const R = CTR_R * ts, c = ctx;
  const contested = state === 2, claimed = state === 3;
  const col = contested ? "#ffae36" : (color || "#e2b33c");
  for (const h of hills) {
    const x = h.x * ts, y = h.y * ts;
    c.save();
    c.globalAlpha = claimed ? .22 + Math.sin(t * 2) * .04 : contested ? .18 + Math.sin(t * 7) * .06 : .13 + Math.sin(t * 2) * .03;
    c.fillStyle = col; c.beginPath(); c.ellipse(x, y, R, R * .78, 0, 0, 7); c.fill();
    c.globalAlpha = claimed ? .95 : contested ? .9 : color ? .85 : .5;
    c.strokeStyle = col; c.lineWidth = ts * (claimed ? .08 : .06);
    if (!claimed) { c.setLineDash([ts * .22, ts * .16]); c.lineDashOffset = -t * ts * (contested ? 1.1 : .5); }
    c.beginPath(); c.ellipse(x, y, R, R * .78, 0, 0, 7); c.stroke();
    if (prog > 0 && !claimed) {
      c.setLineDash([]); c.globalAlpha = .95; c.strokeStyle = color || "#ffd34d"; c.lineWidth = ts * .1;
      c.beginPath(); c.ellipse(x, y, R * 1.07, R * .78 * 1.07, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, prog / 100)); c.stroke();
    }
    c.restore();
  }
}
function wallRefAt(r, q, except) {
  for (const w of (S.walls || [])) { if (w.id === except) continue; const k = placedAt(w.id); if (!k) continue; const [rr, cc] = k.split(",").map(Number); if (wallTiles(rr, cc, w.dir).some(([a, b]) => a === r && b === q)) return w.id; }
  return null;
}
const myWallTiles = () => Object.entries(S.place).filter(([, ref]) => findWall(ref)).map(([k]) => k.split(",").map(Number)); // where my placed walls stand, as [row, col]
function wallFree(r, c, dir, ref) {
  return wallTiles(r, c, dir).every(([a, b]) => { const k = `${a},${b}`; if (!zoneSet.has(k) || groundTrapAt(k)) return false; if (S.place[k] && S.place[k] !== ref) return false; return !wallRefAt(a, b, ref); });
}
let planningSilks = new Map();
function queueCentreFlag(items, t, color, banner, silk, shiftForStone = false) {
  for (const h of currentMapHills()) {
    const hx = h.x * ts - (shiftForStone ? ts * .58 : 0), hy = h.y * ts;
    if (silk && typeof drawAllianceSilk === "function") {
      items.push([h.y + .1, c => drawAllianceSilk(c, hx, hy + ts * .12, silk, true)]);
    } else {
      items.push([h.y + .1, c => drawFlag(c, hx, hy + ts * .1, ts * .72, ts * 1.12, color || "#c9962f", t, banner && banner.em, banner || null)]);
    }
  }
}
function draw(t) {
  if (!bg || (LIVE.stream && !replay?.stream)) return;
  if (camTarget) {
    const k = camTarget.k || .18; cam.x += (camTarget.x - cam.x) * k; cam.y += (camTarget.y - cam.y) * k; cam.z += (camTarget.z - cam.z) * k;
    if (Math.abs(camTarget.z - cam.z) < .002 && Math.abs(camTarget.x - cam.x) < .5 && Math.abs(camTarget.y - cam.y) < .5) { Object.assign(cam, { x: camTarget.x, y: camTarget.y, z: camTarget.z }); camTarget = null; }
    clampCam();
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = festiveMapNow() ? "#1b2b3b" : "#1c2e16"; ctx.fillRect(0, 0, cvs.width, cvs.height);
  const k = dpr * cam.z; ctx.setTransform(k, 0, 0, k, -cam.x * k, -cam.y * k);
  ctx.imageSmoothingEnabled = true; ctx.drawImage(bg, 0, 0, W, W);
  if (!(mode === "replay" && replay)) drawCentreRing(t, null);
  if (mode === "replay" && replay) { drawReplay(t); drawHillOverlay(); drawSuddenOverlay(); drawLastAllyOverlay(); if (replay.reel) drawReel(); drawBetrayBanner(); if (festiveMapNow()) drawSnowfall(t); return; }
  const lift = sel;
  if (WALL_BUILD && !lift) { const pulse = .25 + Math.sin(t * 5) * .12; // Highlight eligible wall tiles.
    zoneSet.forEach(k => { const [r, q] = k.split(",").map(Number);
      if (WALL_BUILD.sell ? !findWall(S.place[k]) : !wallFree(r, q, WALL_BUILD.dir, null)) return;
      ctx.fillStyle = `rgba(255,224,130,${pulse})`; ctx.fillRect(q * ts + 2, r * ts + 2, ts - 4, ts - 4);
    });
  }
  if (lift) {
    const pulse = .25 + Math.sin(t * 5) * .12;
    zoneSet.forEach(k => { const [r, q] = k.split(",").map(Number);
      if (!canPlaceOnTile(lift, k)) return;
      ctx.fillStyle = `rgba(255,224,130,${pulse})`; ctx.fillRect(q * ts + 2, r * ts + 2, ts - 4, ts - 4); });
  }
  if (S.phase === "orders" && S.lists) drawOrderArrows(t);
  if (!lift && !WALL_BUILD) drawZoneLabels();
  // everything that stands on the map, drawn back to front
  const items = [];
  const bd = typeof lordBadges === "function" ? lordBadges : () => null;
  const cRapN = typeof centerRapiersNow === "function" ? centerRapiersNow() : 0;
  const planHills = currentMapHills();
  queueCentreFlag(items, t, null, null, null, cRapN > 0 && planHills.length > 0);
  const isTwoSides = (typeof CURRENT_MAP_ID !== "undefined" && CURRENT_MAP_ID === "twosides");
  let westSilk = null, eastSilk = null;
  const castle = (id, pos, color, label, rel, banner, tier) => {
    const silk = planningSilks.get(id);
    if (isTwoSides) {
      if (silk) { if (pos[1] + .5 < N / 2) westSilk = westSilk || silk; else eastSilk = eastSilk || silk; }
    } else queueRoadBanners(items, pos, silk);
    const ban = typeof effectiveBanner === "function" ? effectiveBanner(id, banner) : banner;
    items.push([pos[0] + .88, () => drawCastle(...pos, color, t, label, rel, null, ban, tier, bountyRank(id), bd(id), silk)]);
  };
  for (const rv of RIVALS) {
    const rel = S.lists ? bucketOf(rv.id) : null;
    castle(rv.id, rv.pos, rv.color, rivalLabel(rv), rel === "neutral" ? null : rel, rv.banner, rv.ctier || 1);
  }
  const live = isLive();
  castle(live ? LIVE.uid : "you", CASTLE, MY_COLOR, live ? MY_NAME : "You", null, S.banner, S.castle || 1);
  if (isTwoSides && typeof queueTwoSidesLaneBanners === "function") {
    const allC = [CASTLE, ...RIVALS.map(r => r.pos)];
    queueTwoSidesLaneBanners(items, westSilk, eastSilk, N, treeGeom(allC.length, N, allC, "twosides"));
  }
  const hasSanta = typeof santaNow === "function" ? santaNow() : (typeof SANTA_BOSS !== "undefined" && SANTA_BOSS);
  const santaRap = hasSanta && typeof santaHasRapierNow === "function" && santaHasRapierNow();
  if (hasSanta) items.push([CENTRE + .75, () => {
    const selS = psel && psel.t === "santa";
    if (santaRap) drawRapierBeam(MID, MID + ts * .25, t);
    if (selS) { ctx.strokeStyle = "#ffe082"; ctx.lineWidth = ts * .06; ctx.beginPath(); ctx.ellipse(MID, MID + ts * .22, ts * .46, ts * .2, 0, 0, 7); ctx.stroke(); }
    const top = drawSprite("santa", "#d62828", MID, MID + ts * .25, 1.25);
    if (santaRap) drawRapierBadge(MID, top - ts * .34, t);
  }]);
  if (cRapN > 0) {
    const hasHill = planHills.length > 0;
    const multiHill = planHills.length > 1;
    for (let i = 0; i < cRapN; i++) {
      const hill = hasHill ? planHills[multiHill ? (i % planHills.length) : 0] : null;
      const hx = hill ? hill.x : N / 2, hy = hill ? hill.y : N / 2;
      const ang = (i / cRapN) * 6.283185307179586;
      const rad = hasHill
        ? (cRapN === 1 || (multiHill && cRapN <= planHills.length) ? 0 : .7)
        : (cRapN === 1 && !hasSanta ? 0 : 1.1);
      const rx = (hx + dcos(ang) * rad) * ts, ry = (hy + dsin(ang) * rad) * ts;
      items.push([ry / ts + .2, () => (hasHill && typeof drawStoneRapier === "function" ? drawStoneRapier(rx, ry, t, 0) : drawGroundRapier(rx, ry, t))]);
    }
  }
  if (!seeArmies() && isLive()) { // before the first battle every lord's hero stands guard beside their castle (yours too, until you place it yourself)
    const guard = (r, q, key, color) => { const dr = r < CENTRE ? 1 : -1, dq = q < CENTRE ? 1 : -1; items.push([r + dr + .95, () => drawFigure(key, color, r + dr, q + dq, true, 1, false, t, {})]); };
    RIVALS.forEach(rv => { if (rv.cls && CLASSES[rv.cls]) guard(rv.pos[0], rv.pos[1], "c-" + rv.cls, rv.color); });
    if (!Object.values(S.place).includes("champ") && CLASSES[S.cls]) guard(CASTLE[0], CASTLE[1], "c-" + S.cls, MY_COLOR); }
  const rWallsByRid = {};
  RWALLS.forEach(w => { (rWallsByRid[w.rid] = rWallsByRid[w.rid] || []).push([w.r, w.c]); });
  RWALLS.forEach(w => { const rv = RIVALS.find(x => x.id === w.rid); if (!rv) return; const mine = rWallsByRid[w.rid]; wallTiles(w.r, w.c, w.dir).forEach(([a, b]) => queueMapWall(items, a, b, rv.ctier || 1, 1, rv.color, t, w.dir, wallLinks(mine, a, b))); });
  if (seeArmies()) RARMY.forEach((u, ui) => {
    const rv = RIVALS.find(x => x.id === u.rid), friendly = (S.diplo[u.rid] || {}).rel === "ally";
    const selR = (sheet && (sheet.type === "rival" || sheet.type === "rhero") && sheet.id === u.rid) || (psel && psel.t === "rival" && psel.id === u.rid && psel.u === ui);
    const rRap = u.champ && typeof rivalHeroData === "function" && (rivalHeroData(rv)?.items || []).includes("rapier") ? ["rapier"] : null;
    items.push([u.r + .95, () => drawFigure(u.key, rv.color, u.r, u.c, u.champ, u.hp, friendly, t, { ring: selR, name: u.champ ? rivalLabel(rv) : null, lvl: u.champ ? null : u.lvl, items: rRap })]);
  });
  const myWalls = myWallTiles();
  Object.entries(S.place).forEach(([key, ref]) => {
    const [r, q] = key.split(",").map(Number), ring = (sheet && sheet.id === ref) || sel === ref;
    if (ref === "champ") items.push([r + .95, () => drawFigure("c-" + S.cls, MY_COLOR, r, q, true, 1, true, t, { ring, name: myName(), lvl: level(), items: S.items })]);
    else if (findUnit(ref)) { const u = findUnit(ref); items.push([r + .95, () => drawFigure(u.type, MY_COLOR, r, q, false, u.hp ?? 1, true, t, { ring, lvl: u.lvl })]); }
    else if (findWall(ref)) {
      const w = findWall(ref);
      for (const [a, b] of wallTiles(r, q, w.dir)) {
        queueMapWall(items, a, b, Math.min(3, S.castle || 1), 1, MY_COLOR, t, w.dir, wallLinks(myWalls, a, b));
        if (ring) items.push([a + .876, () => { ctx.strokeStyle = "#ffe082"; ctx.lineWidth = ts * .06; ctx.strokeRect(b * ts + 3, a * ts + ts * .2, ts - 6, ts * .66); }]);
      }
    }
    else if (findTrap(ref)) items.push([r + .95, () => {
      if (ring) { ctx.strokeStyle = "#ffe082"; ctx.lineWidth = ts * .06; ctx.beginPath(); ctx.ellipse((q + .5) * ts, (r + .62) * ts, ts * .4, ts * .18, 0, 0, 7); ctx.stroke(); }
      drawSprite(towerKey(findTrap(ref)), MY_COLOR, (q + .5) * ts, (r + .95) * ts, .95);
    }]);
  });
  // Leave room for the name and level above a hero in the next row.
  for (const trap of S.traps) if (isGroundTrap(trap) && trap.tile) {
    const [r, q] = trap.tile.split(",").map(Number), shared = !!S.place[trap.tile];
    const heroBelow = S.place[`${r + 1},${q}`] === "champ";
    const picked = sheet?.id === trap.id || sel === trap.id || psel?.id === trap.id;
    items.push([r + .25, () => {
      const x = (q + (shared ? .82 : .5)) * ts, y = (r + (heroBelow ? .35 : shared ? .72 : .55)) * ts;
      if (shared || picked) {
        ctx.beginPath();
        ctx.ellipse(x, y, ts * (shared ? .19 : .4), ts * (shared ? .19 : .28), 0, 0, 7);
        if (shared) { ctx.fillStyle = "#f6e2ad"; ctx.fill(); }
        ctx.strokeStyle = picked ? "#ffe082" : "#48301c";
        ctx.lineWidth = ts * (picked ? .055 : .035); ctx.stroke();
      }
      drawTrap(ctx, trap.type, x, y, ts * (shared ? .44 : .9));
    }]);
  }
  paintMapScene(ctx, items);
  if (festiveMapNow()) drawSnowfall(t);
}
const SNOW_COLS = ["rgba(255,255,255,.35)", "rgba(255,255,255,.5)", "rgba(255,255,255,.65)"];
function drawSnowfall(t) {
  ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const w16 = vw + 16, h16 = vh + 16;
  for (let b = 0; b < 3; b++) {
    ctx.fillStyle = SNOW_COLS[b];
    ctx.beginPath();
    for (let i = b; i < 36; i += 3) {
      const sp = 14 + (i % 5) * 6, r = 1.2 + (i % 3) * .7;
      const bx = hash(i, 1, 91) * vw, by = hash(i, 2, 97) * vh;
      const x = ((bx + t * (5 + (i % 4) * 2) + Math.sin(t * (.7 + (i % 3) * .25) + i) * 14) % w16 + w16) % w16 - 8;
      const y = ((by + t * sp) % h16 + h16) % h16 - 8;
      ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 7);
    }
    ctx.fill();
  }
  ctx.restore();
}
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
let lastDrawMs = 0;
function loop(ms) {
  requestAnimationFrame(loop);
  if (document.hidden) { lastMs = ms; return; }
  const behindSheet = mode === "plan" && !!sheet && !camTarget;
  const minDt = behindSheet ? 250 : 11; // 11ms caps 120Hz phones at 60fps without ever dropping a 60Hz (16.67ms) frame
  if (ms - lastDrawMs < minDt) return;
  lastDrawMs = ms;
  tickReplay(ms);
  draw(still ? 0 : ms / 1000);
}

// zones v1: a small label on each zone of my deployment field (Guard and Front)
function drawZoneLabels() {
  const g = {}; zoneSet.forEach(k => { const [r, q] = k.split(",").map(Number); const z = myZone(r, q); (g[z] = g[z] || []).push([r, q]); });
  const fs = Math.max(9, ts * .2); ctx.save(); ctx.font = `700 ${fs}px Alegreya, Georgia, serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  Object.entries(g).forEach(([z, tl]) => {
    const far = tl.reduce((a, b) => (hyp(b[0] - CASTLE[0], b[1] - CASTLE[1]) > hyp(a[0] - CASTLE[0], a[1] - CASTLE[1]) ? b : a)); // the zone's outermost tile
    const text = z === "guard" ? "DEFEND" : "ATTACK", x = (far[1] + .5) * ts, y = (far[0] + .5) * ts, w = ctx.measureText(text).width + fs;
    ctx.fillStyle = "rgba(35,24,16,.82)"; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - w / 2, y - fs * .75, w, fs * 1.5, fs * .75) : ctx.rect(x - w / 2, y - fs * .75, w, fs * 1.5); ctx.fill();
    ctx.strokeStyle = ZONE_COL[z]; ctx.lineWidth = Math.max(1, fs * .12); ctx.stroke(); ctx.fillStyle = "#ecdcb4"; ctx.fillText(text, x, y + fs * .05); });
  ctx.restore();
}

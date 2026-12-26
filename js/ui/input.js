// Map input: tap, drag, pinch, wheel and keys

// ----- map input: tap, drag to pan, pinch or wheel to zoom -----
function tapAt(clientX, clientY) {
  if (LIVE.stream) {
    if (replay?.stream) {
      const rc = cvs.getBoundingClientRect();
      const wx = cam.x + (clientX - rc.left) / cam.z, wy = cam.y + (clientY - rc.top) / cam.z;
      pickInReplay(wx / ts, wy / ts);
    }
    return;
  }
  const rc = cvs.getBoundingClientRect();
  const wx = cam.x + (clientX - rc.left) / cam.z, wy = cam.y + (clientY - rc.top) / cam.z;
  if (mode === "replay") { pickInReplay(wx / ts, wy / ts); return; }
  const q = Math.floor(wx / ts), r = Math.floor(wy / ts);
  if (r < 0 || q < 0 || r >= N || q >= N) return;
  if (WALL_BUILD?.sell && !sel) {
    const id = wallRefAt(r, q);
    if (!id) return toast("Tap a highlighted wall.");
    WALL_BUILD = null; psel = { t: "wall", id };
    sheet = { type: "wall", id }; render(); return;
  }
  if (WALL_BUILD && !sel) { buildWallAt(r, q); render(); return; } // wall building: each tap puts down a new fence and pays for it
  const key = `${r},${q}`, near = sel ? null : pieceNear(wx / ts, wy / ts);
  if (!near && r === CASTLE[0] && q === CASTLE[1]) { sel = null; psel = { t: "castle" }; render(); return; } // a tap shows it in the strip; its buttons (Upgrade, Base, Army) open the rest (no second-tap castle menu)
  const rhit = near ? null : rivalNear(wx / ts, wy / ts, r, q);
  if (rhit) {
    sel = null;
    const { rv, ru } = rhit, same = psel && psel.t === "rival" && psel.id === rv.id && psel.u === ru;
    if (!same) { psel = { t: "rival", id: rv.id, u: ru }; render(); return; }
    if (ru != null && RARMY[ru] && RARMY[ru].champ && rivalHeroData(rv)) { sheet = { type: "rhero", id: rv.id, tab: "abilities" }; render(); return; }
    open("rival", rv.id); return;
  }
  if (isCentre(r, q) && !sel && !near) {
    if (typeof santaNow === "function" ? santaNow() : (typeof SANTA_BOSS !== "undefined" && SANTA_BOSS)) { psel = { t: "santa" }; render(); return; }
    toast("The centre hill. Hold it for bonus points."); return;
  }
  if (!inZone(r, q) && !wallRefAt(r, q) && !near) { if (sel) toast("You can only deploy inside your fenced field."); return; }
  if (sel) {
    psel = null; if (S.locked) return;
    const placedId = sel;
    const wasNewDefence = !placedAt(placedId) && !!(findTrap(placedId) || findWall(placedId));
    const err = placeOnMap(placedId, key);
    if (err) { toast(err); return; }
    sel = null;
    while (PLACE_Q.length && !sel) { const nx = PLACE_Q.shift(); if (!placedAt(nx) && (findWall(nx) || findTrap(nx) || findUnit(nx))) sel = nx; }
    if (sel) toast(`Next: tap a tile for ${pieceName(sel)}. ${PLACE_Q.length ? `${PLACE_Q.length + 1} left.` : "Last one."}`);
    else if (wasNewDefence) sheet = { type: "castle", tab: "traps", grp: "base" };
    render(); return;
  }
  if (near) {
    const trap = psel?.t === "trap" && groundTrapAt(placedAt(near));
    const here = trap && trap.id === psel.id ? trap.id : near;
    const ty = here === "champ" ? "champ" : findUnit(here) ? "unit" : findWall(here) ? "wall" : "trap";
    if (psel && psel.t === ty && psel.id === here) { open(ty, here); return; }
    psel = { t: ty, id: here }; render(); return;
  }
  if (S.locked) return;
  if (unplaced().length) open("deploy", key); else toast("Your reserve is empty. Recruit more at your castle.");
}
const ptrs = new Map(); let drag = null, pinch = null, moved = false;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function pieceNear(tx, ty) { // the placed piece closest to a point (in tiles), measured from the middle of its sprite so a finger on the head still counts
  let best = null, bd = Math.max(.62, 30 / (ts * cam.z));
  Object.entries(S.place).forEach(([k, ref]) => { if (findWall(ref)) return; const [r, c] = k.split(",").map(Number), dd = Math.hypot(tx - (c + .5), ty - (r + .42)); if (dd < bd) { bd = dd; best = ref; } });
  for (const trap of S.traps) if (isGroundTrap(trap) && trap.tile && !S.place[trap.tile]) {
    const [r, c] = trap.tile.split(",").map(Number), dd = Math.hypot(tx - (c + .5), ty - (r + .55));
    if (dd < bd) { bd = dd; best = trap.id; }
  }
  const r = Math.floor(ty), c = Math.floor(tx), key = `${r},${c}`;
  // A nearby soldier's enlarged touch target must not cover a wall tile.
  return wallRefAt(r, c) || best || S.place[key] || groundTrapAt(key)?.id || null;
}
function rivalNear(tx, ty, r, q) { // closest rival hero or soldier (sprite-centre hit-testing like pieceNear), or rival castle
  const bd0 = Math.max(.62, 30 / (ts * cam.z));
  if (seeArmies()) {
    let best = -1, bd = bd0;
    RARMY.forEach((u, i) => { const dd = Math.hypot(tx - (u.c + .5), ty - (u.r + .42)); if (dd < bd) { bd = dd; best = i; } });
    if (best < 0) best = RARMY.findIndex(u => u.r === r && u.c === q);
    if (best >= 0) { const rv = RIVALS.find(x => x.id === RARMY[best].rid); if (rv) return { rv, ru: best }; }
  } else if (isLive()) {
    let best = null, bd = bd0;
    RIVALS.forEach(rv => { if (!rv.cls || !CLASSES[rv.cls]) return; const dr = rv.pos[0] < CENTRE ? 1 : -1, dq = rv.pos[1] < CENTRE ? 1 : -1;
      const dd = Math.hypot(tx - (rv.pos[1] + dq + .5), ty - (rv.pos[0] + dr + .42)); if (dd < bd) { bd = dd; best = rv; } });
    if (best) return { rv: best, ru: null };
  }
  const rc = RIVALS.find(x => x.pos[0] === r && x.pos[1] === q);
  return rc ? { rv: rc, ru: null } : null;
}
function worldOf(clientX, clientY) { const rc = cvs.getBoundingClientRect(); return [cam.x + (clientX - rc.left) / cam.z, cam.y + (clientY - rc.top) / cam.z]; }
// pieces are moved with the Move button on the unit strip, not by dragging them on the map
cvs.addEventListener("pointerdown", e => {
  if (e.isPrimary || ptrs.size >= 2) { ptrs.clear(); pinch = null; drag = null; } // a new gesture: forget any finger whose lift was never seen, or every touch would read as a pinch
  try { cvs.setPointerCapture(e.pointerId); } catch (er) {} ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); camTarget = null;
  if (ptrs.size === 1) { moved = false; drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y }; }
  else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: dist(a, b) || 1, z: cam.z, zm: replay && replay.auto ? autoZoomMul() : 1 }; moved = true; }
});
cvs.addEventListener("pointermove", e => {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const rc = cvs.getBoundingClientRect();
  if (ptrs.size >= 2 && pinch) {
    const [a, b] = [...ptrs.values()];
    if (replay && replay.auto) { replay.zmul = pinch.zm; autoZoomBy(dist(a, b) / pinch.d); }
    else zoomAt((a.x + b.x) / 2 - rc.left, (a.y + b.y) / 2 - rc.top, pinch.z * dist(a, b) / pinch.d);
  } else if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!moved && Math.hypot(dx, dy) > 14) moved = true;
    if (moved && replay && (replay.auto || replay.camLock)) { camTarget = null; replay.auto = false; replay.camLock = null; replay.inspectKey = null; updateReplayUI(); }
    if (moved) { cam.x = drag.cx - dx / cam.z; cam.y = drag.cy - dy / cam.z; clampCam(); }
  }
});
function endPtr(e) {
  if (!ptrs.has(e.pointerId)) return;
  const single = ptrs.size === 1; ptrs.delete(e.pointerId);
  if (ptrs.size < 2) pinch = null;
  if (ptrs.size === 1) { const p = [...ptrs.values()][0]; drag = { x: p.x, y: p.y, cx: cam.x, cy: cam.y }; }
  if (ptrs.size === 0) { drag = null; if (single && !moved && e.type === "pointerup") tapAt(e.clientX, e.clientY); }
}
cvs.addEventListener("pointerup", endPtr);
cvs.addEventListener("pointercancel", endPtr);
cvs.addEventListener("lostpointercapture", e => { if (ptrs.has(e.pointerId)) { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null; if (!ptrs.size) drag = null; } });
cvs.addEventListener("wheel", e => {
  e.preventDefault();
  if (replay && replay.auto) { autoZoomBy(Math.exp(-e.deltaY * .0015)); return; }
  camTarget = null;
  const rc = cvs.getBoundingClientRect(); zoomAt(e.clientX - rc.left, e.clientY - rc.top, cam.z * Math.exp(-e.deltaY * .0015));
}, { passive: false });
cvs.addEventListener("keydown", e => {
  if (replay?.stream) {
    if (["+", "=", "-"].includes(e.key)) {
      e.preventDefault(); A[e.key === "-" ? "zout" : "zin"](); return;
    }
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) {
      camTarget = null; replay.auto = false; replay.camLock = null; updateReplayUI();
    }
  }
  const step = 40 / cam.z;
  if (e.key === "ArrowLeft") cam.x -= step; else if (e.key === "ArrowRight") cam.x += step;
  else if (e.key === "ArrowUp") cam.y -= step; else if (e.key === "ArrowDown") cam.y += step;
  else if (e.key === "+" || e.key === "=") zoomAt(vw / 2, vh / 2, cam.z * 1.25);
  else if (e.key === "-") zoomAt(vw / 2, vh / 2, cam.z / 1.25);
  else return;
  e.preventDefault(); clampCam();
});

// wall building mode (from Base, Defences, Walls): every tap on a free tile in your field builds and places one fence for its price
let WALL_BUILD = null; // { dir: "h" | "v" } while building, { sell: true } while selecting a wall
function buildWallAt(r, q) {
  if (S.locked) { WALL_BUILD = null; return; }
  const key = `${r},${q}`, lim = wallLimit(ctNow());
  if (S.walls.length >= lim) { toast(`You have all ${lim} walls. Sell one on the map to build another.`); return; }
  if (avail() < WALL_COST) { toast(`A wall costs ${WALL_COST} gold.`); return; }
  if (!inZone(r, q)) { toast("Walls go inside your fenced field."); return; }
  if (!wallFree(r, q, WALL_BUILD.dir, null)) { toast("That tile isn't free."); return; }
  if (!routeOpen(key, null)) { toast(NO_BLOCK); return; }
  // a wall next to another of yours runs the same way as the join: side by side runs across, one above the other runs up and down; a lone neighbour turns to meet it
  const at = (a, b) => { const ref = S.place[`${a},${b}`]; return ref && findWall(ref) ? findWall(ref) : null; }, side = [at(r, q - 1), at(r, q + 1)].filter(Boolean), updn = [at(r - 1, q), at(r + 1, q)].filter(Boolean);
  const dir = side.length ? "h" : updn.length ? "v" : WALL_BUILD.dir;
  S.gold -= WALL_COST; const id = "w" + idc++; S.walls.push({ id, dir, boughtDay: planDayTag() }); S.place[key] = id;
  const lone = w => { const [a, b] = placedAt(w.id).split(",").map(Number); return [at(a - 1, b), at(a + 1, b), at(a, b - 1), at(a, b + 1)].filter(Boolean).length === 1; };
  side.forEach(w => { if (lone(w)) w.dir = "h"; }); updn.forEach(w => { if (lone(w)) w.dir = "v"; });
  const left = lim - S.walls.length; toast(left ? `Wall built (−${WALL_COST}g). ${left} more allowed.` : `Wall built. That's all ${lim}.`);
  if (!left || avail() < WALL_COST) { WALL_BUILD = null; sheet = { type: "castle", tab: "traps", grp: "base" }; }
}

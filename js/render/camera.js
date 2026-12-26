// Camera: zoom, pan, fly-to, resize

// ----- camera -----
function hudInsets() {
  if (mode === "replay") return { top: 0, bottom: 0 };
  const topEl = document.querySelector(".ribbon"), floatEl = document.getElementById("hudfloat"), cmdEl = document.getElementById("commands");
  const top = topEl && !topEl.hidden ? Math.max(58, Math.ceil(topEl.getBoundingClientRect().bottom + 6)) : 58;
  let bottom = 235;
  if (floatEl && !floatEl.hidden) {
    const r = floatEl.getBoundingClientRect();
    if (r.height > 0 && r.top > 0) bottom = Math.max(bottom, Math.ceil(vh - r.top + 8));
  } else if (cmdEl && !cmdEl.hidden) {
    const r = cmdEl.getBoundingClientRect();
    if (r.height > 0 && r.top > 0) bottom = Math.max(170, Math.ceil(vh - r.top + 8));
  }
  return { top, bottom: Math.min(bottom, Math.floor(vh * .48)) };
}
function minZoom() {
  const { top, bottom } = hudInsets(), visH = Math.max(180, vh - top - bottom);
  return Math.min(vw / W, visH / W);
}
const MAX_ZOOM = 3.4; // how close the camera can get
function clampView(c) { // keep a view (the camera, or where it is flying to) on the map, accounting for floating HUD insets
  const { top, bottom } = hudInsets(), visH = Math.max(180, vh - top - bottom);
  if (!Number.isFinite(c.z)) c.z = 1;
  if (!Number.isFinite(c.x)) c.x = W / 2 - vw / 2 / c.z;
  if (!Number.isFinite(c.y)) c.y = W / 2 - (top + visH / 2) / c.z;
  c.z = Math.max(minZoom(), Math.min(MAX_ZOOM, c.z));
  const m = ts * .5, ww = vw / c.z, wh = vh / c.z;
  const topW = top / c.z, botW = bottom / c.z, visW = visH / c.z;
  c.x = ww >= W ? (W - ww) / 2 : Math.max(-m, Math.min(W - ww + m, c.x));
  c.y = visW >= W ? (W - visW) / 2 - topW : Math.max(-m - topW, Math.min(W - wh + m + botW, c.y));
  return c;
}
function clampCam() { clampView(cam); }
function zoomAt(sx, sy, z) { const wx = cam.x + sx / cam.z, wy = cam.y + sy / cam.z; cam.z = z; clampCam(); cam.x = wx - sx / cam.z; cam.y = wy - sy / cam.z; clampCam(); }
function flyTo(wx, wy, z, k) {
  if (!Number.isFinite(wx) || !Number.isFinite(wy)) return;
  const { top, bottom } = hudInsets(), cy = top + Math.max(180, vh - top - bottom) / 2;
  const zz = Math.max(minZoom(), Math.min(MAX_ZOOM, z));
  const tgt = clampView({ x: wx - vw / 2 / zz, y: wy - cy / zz, z: zz }); // centre in the clear window between top HUD and bottom dock
  if (k) tgt.k = k;
  if (still) { Object.assign(cam, tgt); clampCam(); } else camTarget = tgt;
}
function zoneCentre() { let r = 0, q = 0; zoneSet.forEach(k => { const [a, b] = k.split(",").map(Number); r += a; q += b; }); const n = zoneSet.size || 1; return [(q / n + .5) * ts, (r / n + .5) * ts]; }
const home = () => { const [x, y] = zoneCentre(); flyTo(x, y, .9); };
function resize(force) {
  syncHudVars();
  const rp = mode === "replay";
  const frame = rp ? cvs.parentElement : null;
  const targetW = (frame && frame.clientWidth) || cvs.clientWidth || innerWidth;
  const targetH = rp
    ? Math.max(120, Math.round((frame && frame.clientHeight) || Math.max(200, Math.min(targetW * 1.3, innerHeight - 430))))
    : Math.max(320, innerHeight);
  if (!force && bg && targetW === vw && targetH === vh && Math.abs(innerHeight - (resize.ih || 0)) < 2 && resize.rp === rp) return;
  resize.ih = innerHeight; resize.rp = rp;
  vw = targetW;
  vh = targetH;
  cvs.style.height = rp ? "100%" : vh + "px";
  const nd = Math.min(window.devicePixelRatio || 1, 2);
  const nw = Math.round(vw * nd), nh = Math.round(vh * nd), resized = cvs.width !== nw || cvs.height !== nh;
  if (resized) { cvs.width = nw; cvs.height = nh; }
  if (!bg || nd !== dpr) { dpr = nd; bg = paintBackground(); }
  clampCam();
  if (resized && typeof draw === "function" && bg) draw(typeof still !== "undefined" && still ? 0 : performance.now() / 1000);
}

function syncHudVars() {
  const cmd = document.getElementById("commands");
  if (cmd && !cmd.hidden && cmd.offsetHeight > 0) document.documentElement.style.setProperty("--cmd-h", cmd.offsetHeight + "px");
  const fl = document.getElementById("hudfloat");
  const flH = fl && !fl.hidden && fl.offsetHeight > 0 ? fl.offsetHeight : 0;
  document.documentElement.style.setProperty("--float-h", flH + "px");
}
// called after the planning strip is redrawn (full-bleed map does not need to shrink in planning mode)
function fitMapToStrip() {
  syncHudVars();
  if (mode === "replay") resize();
}

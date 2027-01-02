// Banner patterns and emblems

// ================= spell art, banners, walls, item icons =================
const BANNER_PATS = [["solid", "Plain"], ["halves", "Halves"], ["stripe", "Stripe"], ["cross", "Cross"], ["chevron", "Chevron"], ["quarters", "Quarters"]];
const BANNER_EMS = [["none", "None"], ["crown", "Crown"], ["skull", "Skull"], ["star", "Star"], ["sun", "Sun"], ["moon", "Moon"], ["tower", "Tower"]];
function isGoldenCock(pid) {
  if (pid == null) return false;
  if (typeof goldenCockPid === "function") {
    const holder = goldenCockPid();
    if (holder) return pid === holder;
  }
  if (pid === "you" && typeof MY_NAME === "string" && MY_NAME.trim().toLowerCase().includes("xanthopsia")) return true;
  return false;
}
function canUseGoldenPenis() {
  if (typeof LIVE !== "undefined" && LIVE && LIVE.uid && isGoldenCock(LIVE.uid)) return true;
  const names = [];
  if (typeof MY_NAME === "string") names.push(MY_NAME);
  if (typeof NAME_DRAFT !== "undefined" && NAME_DRAFT) {
    if (NAME_DRAFT.mynick) names.push(NAME_DRAFT.mynick);
    if (NAME_DRAFT.myreal) names.push(NAME_DRAFT.myreal);
  }
  const hasRecordedHolder = typeof LIVE !== "undefined" && LIVE && LIVE.config && Array.isArray(LIVE.config.hall)
    && LIVE.config.hall.some(h => h && h.goldenCock && h.goldenCock.pid);
  if (hasRecordedHolder) return false;
  return names.some(v => typeof v === "string" && v.trim().toLowerCase().includes("xanthopsia"));
}
function effectiveBanner(pid, b) {
  if (isGoldenCock(pid)) return { ...(b || defaultBanner()), em: "gpenis" };
  return b;
}
function bannerEmblemsForMe() {
  return canUseGoldenPenis() ? [...BANNER_EMS, ["gpenis", "Golden Penis"]] : BANNER_EMS;
}
const BANNER_COLS = ["#b8322a", "#2f5fa8", "#3d7a35", "#7a3d8f", "#c9862f", "#d6559a", "#2d8a8a", "#d8d2c0", "#1e140c", "#e2b33c", "#ecdcb4"];
const lumOf = h => { const n = parseInt(h.slice(1), 16); return (((n >> 16) & 255) * .3 + ((n >> 8) & 255) * .59 + (n & 255) * .11) / 255; };
function emblemPath(c, em, x, y, s) {
  c.beginPath();
  if (em === "crown") { c.moveTo(x - s, y + s * .6); c.lineTo(x - s, y - s * .5); c.lineTo(x - s * .5, y); c.lineTo(x, y - s * .7); c.lineTo(x + s * .5, y); c.lineTo(x + s, y - s * .5); c.lineTo(x + s, y + s * .6); c.closePath(); }
  else if (em === "star") { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? s * .45 : s; c[i ? "lineTo" : "moveTo"](x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath(); }
  else if (em === "sun") { for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, r = i % 2 ? s * .6 : s; c[i ? "lineTo" : "moveTo"](x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath(); }
  else if (em === "moon") { c.arc(x, y, s, Math.PI * .5, Math.PI * 1.5, true); c.arc(x - s * .45, y, s * .8, Math.PI * 1.5, Math.PI * .5, false); c.closePath(); }
  else if (em === "tower") { c.rect(x - s * .55, y - s * .3, s * 1.1, s * 1.1); c.rect(x - s * .8, y - s * .9, s * .4, s * .6); c.rect(x - s * .2, y - s * .9, s * .4, s * .6); c.rect(x + s * .4, y - s * .9, s * .4, s * .6); }
  else if (em === "skull") { c.arc(x, y - s * .15, s * .8, 0, 7); c.rect(x - s * .45, y + s * .3, s * .9, s * .6); }
}
function drawGoldenPenis(c, x, y, s, lw) {
  const g = c.createLinearGradient(x - s * .65, y - s * .9, x + s * .65, y + s * .85);
  g.addColorStop(0, "#fff4b0");
  g.addColorStop(.38, "#f5c542");
  g.addColorStop(.78, "#d89a1c");
  g.addColorStop(1, "#9e660c");
  const sw = s * .26, topY = y - s * .40, baseY = y + s * .44, br = s * .34, bx = s * .33, by = y + s * .50;
  const traceHead = () => {
    c.beginPath();
    c.moveTo(x - sw * 1.24, topY + s * .03);
    c.quadraticCurveTo(x - sw * 1.32, topY - s * .20, x - sw * .85, topY - s * .42);
    c.quadraticCurveTo(x, topY - s * .62, x + sw * .85, topY - s * .42);
    c.quadraticCurveTo(x + sw * 1.32, topY - s * .20, x + sw * 1.24, topY + s * .03);
    c.quadraticCurveTo(x, topY + s * .14, x - sw * 1.24, topY + s * .03);
    c.closePath();
  };
  c.save();
  c.lineJoin = "round";
  c.lineCap = "round";
  // Outer dark stroke pass for crisp silhouette on any banner colour
  c.strokeStyle = "#1e140c";
  c.lineWidth = lw * 1.9;
  c.beginPath(); c.arc(x - bx, by, br, 0, Math.PI * 2); c.stroke();
  c.beginPath(); c.arc(x + bx, by, br, 0, Math.PI * 2); c.stroke();
  c.beginPath(); c.rect(x - sw, topY, sw * 2, baseY - topY + s * .10); c.stroke();
  traceHead(); c.stroke();
  // Golden fill pass
  c.fillStyle = g;
  c.beginPath(); c.arc(x - bx, by, br, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.arc(x + bx, by, br, 0, Math.PI * 2); c.fill();
  c.fillRect(x - sw, topY, sw * 2, baseY - topY + s * .12);
  traceHead(); c.fill();
  // Ridge, tip detail, and metallic highlight
  c.strokeStyle = "#6e4206";
  c.lineWidth = Math.max(.8, lw * .65);
  c.beginPath();
  c.moveTo(x - sw * 1.15, topY + s * .03);
  c.quadraticCurveTo(x, topY + s * .13, x + sw * 1.15, topY + s * .03);
  c.stroke();
  c.beginPath();
  c.moveTo(x, topY - s * .51);
  c.lineTo(x, topY - s * .34);
  c.stroke();
  c.strokeStyle = "rgba(255,250,210,.78)";
  c.lineWidth = Math.max(.7, lw * .55);
  c.beginPath();
  c.moveTo(x - sw * .52, topY + s * .16);
  c.lineTo(x - sw * .52, baseY - s * .06);
  c.stroke();
  c.beginPath();
  c.arc(x - bx - br * .22, by - br * .22, br * .28, Math.PI * 1.05, Math.PI * 1.65);
  c.stroke();
  c.restore();
}
function drawBannerEmblem(c, em, x, y, s, dark, lineWidth) {
  if (em === "gpenis") { drawGoldenPenis(c, x, y, s, lineWidth); return; }
  c.fillStyle = dark ? "#1e140c" : "#f4ead0"; c.strokeStyle = dark ? "#f4ead0" : "#1e140c"; c.lineWidth = lineWidth;
  emblemPath(c, em, x, y, s); c.stroke(); c.fill();
  if (em === "skull") { c.fillStyle = dark ? "#f4ead0" : "#1e140c"; c.fillRect(x - s * .45, y - s * .35, s * .32, s * .32); c.fillRect(x + s * .13, y - s * .35, s * .32, s * .32); }
}
function paintBanner(c, b, fallback, x, y, w, h) {
  b = b || defaultBanner(); const c1 = fallback && SEAT_COLORS.includes(fallback) ? fallback : b.c1 || fallback, c2 = b.c2 || "#ecdcb4"; // a team colour always wins: it is the lord's main colour
  c.save(); c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w, y + h * .84); c.lineTo(x + w / 2, y + h); c.lineTo(x, y + h * .84); c.closePath(); c.clip();
  c.fillStyle = c1; c.fillRect(x, y, w, h); c.fillStyle = c2;
  if (b.pat === "halves") c.fillRect(x + w / 2, y, w / 2, h);
  else if (b.pat === "stripe") c.fillRect(x, y + h * .36, w, h * .26);
  else if (b.pat === "cross") { c.fillRect(x + w * .38, y, w * .24, h); c.fillRect(x, y + h * .3, w, h * .22); }
  else if (b.pat === "chevron") { c.beginPath(); c.moveTo(x, y + h * .2); c.lineTo(x + w / 2, y + h * .55); c.lineTo(x + w, y + h * .2); c.lineTo(x + w, y + h * .42); c.lineTo(x + w / 2, y + h * .77); c.lineTo(x, y + h * .42); c.closePath(); c.fill(); }
  else if (b.pat === "quarters") { c.fillRect(x, y, w / 2, h * .45); c.fillRect(x + w / 2, y + h * .45, w / 2, h * .55); }
  if (b.em && b.em !== "none") {
    const ex = x + w / 2, ey = y + h * .42, es = w * .26, dark = lumOf(c1) > .5;
    drawBannerEmblem(c, b.em, ex, ey, es, dark, Math.max(1, w * .05));
  }
  c.restore(); c.strokeStyle = "#1e140c"; c.lineWidth = Math.max(1, w * .06); c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w, y + h * .84); c.lineTo(x + w / 2, y + h); c.lineTo(x, y + h * .84); c.closePath(); c.stroke();
}
const BAN_URL = {};
function bannerURL(b, color, w = 72, h = 96) {
  const id = JSON.stringify(b || {}) + color + w; if (BAN_URL[id]) return BAN_URL[id];
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h; paintBanner(cv.getContext("2d"), b, color, 3, 3, w - 6, h - 6); return (BAN_URL[id] = cv.toDataURL());
}
function lordBanner(pid) {
  if (typeof isLive === "function" && isLive()) {
    const b = typeof bannerOfUid === "function" ? bannerOfUid(pid) : null;
    if (b) return effectiveBanner(pid, b);
    const rv = typeof RIVALS !== "undefined" && RIVALS.find(x => x.id === pid);
    return effectiveBanner(pid, (rv && rv.banner) || null);
  }
  if (pid === "you") return effectiveBanner(pid, (typeof S !== "undefined" && S && S.banner) || null);
  const rv = typeof RIVALS !== "undefined" && RIVALS.find(x => x.id === pid);
  return effectiveBanner(pid, (rv && rv.banner) || null);
}
function crestMark(pid, color, cls = "bcrest", b = null) {
  const ban = effectiveBanner(pid, b || lordBanner(pid));
  const col = color || (typeof isLive === "function" && isLive() ? teamColour(pid) : pid === "you" ? MY_COLOR : (((typeof RIVALS !== "undefined" && RIVALS.find(x => x.id === pid)) || {}).color || "#888"));
  return `<img class="${cls}" alt="" src="${bannerURL(ban, col, 36, 48)}">`;
}

// The wax seal on sealed orders, as pixel art: a blob of wax in the lord's colour with two drips, a pressed ring and their initials (one or two letters)
const SEAL_FONT = { A: "01110100011000111111100011000110001", B: "11110100011111010001100011000111110", C: "01110100011000010000100001000101110", D: "11110100011000110001100011000111110", E: "11111100001111010000100001000011111", F: "11111100001111010000100001000010000", G: "01110100011000010111100011000101111", H: "10001100011111110001100011000110001", I: "01110001000010000100001000010001110", J: "00111000100001000010100101001001100", K: "10001100101110010010100101000110001", L: "10000100001000010000100001000011111", M: "10001110111010110001100011000110001", N: "10001110011010110011100011000110001", O: "01110100011000110001100011000101110", P: "11110100011000111110100001000010000", Q: "01110100011000110001101011001001101", R: "11110100011000111110101001001010001", S: "01111100001000001110000010000111110", T: "11111001000010000100001000010000100", U: "10001100011000110001100011000101110", V: "10001100011000110001100010101000100", W: "10001100011000110101101011101110001", X: "10001100010101000100010101000110001", Y: "10001100010101000100001000010000100", Z: "11111000010001000100010001000011111" };
const SEAL_URL = {};
function waxSealURL(color, letters) {
  const L = String(letters || "").normalize("NFD").replace(/[^A-Za-z]/g, "").toUpperCase().slice(0, 2) || "Y", id = color + "|" + L; if (SEAL_URL[id]) return SEAL_URL[id];
  const N = 36, H = N + 6, c0 = 18, g = Array.from({ length: H }, () => Array(N).fill(null)), dark = mixHex(color, "#000000", .35), deep = mixHex(color, "#000000", .55), lite = mixHex(color, "#ffffff", .35);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const dx = x - c0 + .5, dy = y - c0 + .5, a = Math.atan2(dy, dx), r = 15.5 + Math.sin(a * 7) * .9 + Math.sin(a * 3 + 1) * .6, dd = Math.hypot(dx, dy); if (dd < r) g[y][x] = dd > r - 1.6 ? dark : (dx + dy < -14 ? lite : color); }
  [[22, 34, 3, 4], [9, 32, 2, 3]].forEach(([x, y, w, h]) => { for (let j = 0; j < h; j++) for (let i = 0; i < w - (j === h - 1 ? 1 : 0); i++) g[y + j][x + i] = j === h - 1 ? dark : color; }); // drips
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const dd = Math.hypot(x - c0 + .5, y - c0 + .5); if (dd >= 10.5 && dd < 11.6) g[y][x] = deep; else if (dd >= 11.6 && dd < 12.4 && g[y][x]) g[y][x] = lite; } // the pressed ring
  const w = L.length * 6 - 1, x0 = c0 - Math.ceil(w / 2), y0 = c0 - 4;
  [...L].forEach((ch, k) => { const f = SEAL_FONT[ch]; for (let j = 0; j < 7; j++) for (let i = 0; i < 5; i++) if (f[j * 5 + i] === "1") { const x = x0 + k * 6 + i, y = y0 + j; g[y][x] = deep; if (g[y + 1][x] !== deep) g[y + 1][x] = lite; } }); // the initials, pressed in
  const cv = document.createElement("canvas"); cv.width = N; cv.height = H; const c = cv.getContext("2d");
  for (let y = 0; y < H; y++) for (let x = 0; x < N; x++) { let col = g[y][x]; if (!col) { if ((g[y - 1] && g[y - 1][x]) || (g[y + 1] && g[y + 1][x]) || g[y][x - 1] || g[y][x + 1]) col = "#1e140c"; else continue; } c.fillStyle = col; c.fillRect(x, y, 1, 1); }
  return (SEAL_URL[id] = cv.toDataURL());
}

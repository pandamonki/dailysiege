// Team crests & banners: every alliance uses a single colour from TEAM_COLS (matching the pre-battle muster screen)
// paired with a crisp white animal head, aged-gold rim, and hanging ring. When an alliance breaks, it cracks and shatters.
const TEAM_COLS = ["#3f9d58", "#3d8fb5", "#a463d4", "#dd8b34", "#d9577a"];
const TWO_SIDES_COLS = ["#c9382e", "#2b72c4"]; // distinct Red vs Blue for Battle of Two Sides
function teamColsForMode(modeId) { return modeId === "twosides" ? TWO_SIDES_COLS : TEAM_COLS; }
const CREST_ANIMALS = ["wolf", "eagle", "lion", "bear", "stag", "boar"];
const ANIMAL_TITLES = { wolf: "House of the Wolf", eagle: "House of the Eagle", lion: "House of the Lion", bear: "House of the Bear", stag: "House of the Stag", boar: "House of the Boar" };
function animalTeamName(animal) { return ANIMAL_TITLES[animal] || "House of the Wolf"; }
function allianceTitle(leaderName) {
  const clean = String(leaderName || "a lord").replace(/\s*\(Bot\)\s*$/i, "").trim();
  return !clean || clean === "You" ? "Your Alliance" : "Alliance of " + clean;
}
const RANK_CROWN_TONE = { 1: ["#ffd34d", "#a87a10"], 2: ["#e4e8ec", "#7d858c"], 3: ["#d98b4a", "#7a4418"] };
function rankCrownSVG(rank) {
  const t = RANK_CROWN_TONE[rank]; if (!t) return "";
  return `<svg class="rk-crown" viewBox="0 0 24 18" width="18" height="14" aria-hidden="true"><path d="M2 15.5 L2 5.5 L7 10.5 L12 2.5 L17 10.5 L22 5.5 L22 15.5 Z" fill="${t[0]}" stroke="#2a1a0c" stroke-width="1.8" stroke-linejoin="round"/><rect x="2.8" y="12.6" width="18.4" height="2.4" fill="${t[1]}"/><circle cx="12" cy="10.2" r="1.6" fill="#c0392b"/></svg>`;
}
const crestMir = pts => pts.concat(pts.slice().reverse().map(([x, y]) => [24 - x, y])); // a head is drawn as one half and mirrored, so it is symmetrical
const crestPoly = pts => "M" + pts.map(p => p.join(" ")).join("L") + "Z";
const CREST_PATHS = {
  wolf: crestPoly(crestMir([[12, 6], [14.5, 6.5], [17, 2.5], [18.6, 8.5], [20.4, 12], [18.4, 15], [16, 20.5], [12, 22.5]])) + crestPoly([[7.2, 11], [10.8, 12.4], [8.3, 13.4]]) + crestPoly([[16.8, 11], [13.2, 12.4], [15.7, 13.4]]) + crestPoly([[10.6, 18], [13.4, 18], [12, 19.8]]),
  eagle: crestPoly(crestMir([[12, 3.5], [13.6, 5.6], [18, 3], [23, 5.5], [20, 9], [21.5, 14], [15.5, 12.5], [13.2, 20.5], [12, 22]])) + crestPoly([[10.4, 7.4], [13.6, 7.4], [12, 9.6]]),
  lion: (() => { const m = []; for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, r = i % 2 ? 8.6 : 11; m.push([+(12 + r * Math.cos(a)).toFixed(2), +(12 + r * Math.sin(a)).toFixed(2)]); } return crestPoly(m); })() + crestPoly([[7.4, 10], [10.6, 11.2], [8, 12.6]]) + crestPoly([[16.6, 10], [13.4, 11.2], [16, 12.6]]) + crestPoly([[10.4, 15.4], [13.6, 15.4], [12, 17.6]]),
  bear: crestPoly(crestMir([[12, 6.5], [15, 7], [16.5, 4], [19.5, 4.5], [20.5, 8], [20.8, 13], [19, 18], [15, 21.5], [12, 21.8]])) + crestPoly([[8, 11], [10.4, 11.6], [8.6, 12.8]]) + crestPoly([[16, 11], [13.6, 11.6], [15.4, 12.8]]) + crestPoly([[10.2, 16.6], [13.8, 16.6], [12, 18.8]]),
  stag: "M12 22 7.5 16 8 11 12 9.5 16 11 16.5 16Z M8 11 4 8 3 3.5 M8 11 5.5 5 M8 11 9.5 4 M16 11 20 8 21 3.5 M16 11 18.5 5 M16 11 14.5 4",
  boar: crestPoly(crestMir([[12, 5.5], [14.5, 5.8], [17.5, 4], [19, 8.5], [20.5, 12.5], [20, 17], [16.5, 21], [12, 21.5]])) + crestPoly([[7.5, 11], [10.8, 12], [8.4, 13.2]]) + crestPoly([[16.5, 11], [13.2, 12], [15.6, 13.2]]) + crestPoly([[3.5, 16], [8, 18], [5.6, 20]]) + crestPoly([[20.5, 16], [16, 18], [18.4, 20]]) + crestPoly([[10.6, 17.4], [13.4, 17.4], [12, 19]]),
};
const CREST_SHIELD = "M-17 -20 H17 V3 C17 14 9 20 0 25 C-9 20 -17 14 -17 3 Z";
let CREST_UID = 0;
const crestWedge = (n, i) => { const pts = ["0 0"]; for (let s = 0; s <= 8; s++) { const a = -Math.PI / 2 + (i + s / 8) * 2 * Math.PI / n; pts.push((60 * Math.cos(a)).toFixed(1) + " " + (60 * Math.sin(a)).toFixed(1)); } return "M" + pts.join("L") + "Z"; };
// which animal an alliance carries: from its members, the same on every phone, and different from the other alliances in the battle
function crestAnimals(groups) {
  const used = new Set(), hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
  groups.slice().sort((a, b) => (a.ids.slice().sort().join() < b.ids.slice().sort().join() ? -1 : 1)).forEach(g => { let k = hash(g.ids.slice().sort().join("|")) % CREST_ANIMALS.length, tries = 0; while (used.has(k) && tries++ < CREST_ANIMALS.length) k = (k + 1) % CREST_ANIMALS.length; used.add(k); g.animal = CREST_ANIMALS[k]; });
  return groups;
}
// the crest as an SVG string (inline in the muster screen/council, or as an image on the map).
// Unified alliance style: single TEAM_COLS banner colour with subtle shade fold + white animal head + gold trim.
function crestSVG(cols, animal, px, only, inline) {
  const id = "cr" + (++CREST_UID), list = Array.isArray(cols) ? cols : [cols], baseCol = list[0] || TEAM_COLS[0];
  const n = Math.max(1, list.length), cut = only != null && n > 1, k = 20 / 24, st = animal === "stag";
  return `<svg ${inline ? 'class="crest" ' : ""}xmlns="http://www.w3.org/2000/svg" width="${px}" height="${Math.round(px * 1.2)}" viewBox="-22 -29 44 56"${inline ? ' aria-hidden="true"' : ""}>
    <defs><clipPath id="${id}s"><path d="${CREST_SHIELD}"/></clipPath>${cut ? `<clipPath id="${id}w"><path d="${crestWedge(n, only)}"/></clipPath>` : ""}
      <linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f1e2a8"/><stop offset=".45" stop-color="#9b7a30"/><stop offset=".7" stop-color="#e6d391"/><stop offset="1" stop-color="#6b5424"/></linearGradient></defs>
    <g${cut ? ` clip-path="url(#${id}w)"` : ""}><circle cx="0" cy="-25" r="3.1" fill="none" stroke="url(#${id}g)" stroke-width="1.6"/>
    <path d="${CREST_SHIELD}" fill="${baseCol}"/>
    <path d="M0 -20 H17 V3 C17 14 9 20 0 25 Z" fill="rgba(0,0,0,.18)" clip-path="url(#${id}s)"/>
    <path d="${CREST_SHIELD}" fill="none" stroke="url(#${id}g)" stroke-width="3.2" stroke-linejoin="round"/><path d="${CREST_SHIELD}" fill="none" stroke="rgba(30,20,8,.5)" stroke-width=".7" transform="scale(.84)"/>
    <circle cy="1" r="12" fill="rgba(18,10,4,.26)"/><g transform="translate(${-12 * k} ${-12 * k + 1}) scale(${k})" fill="${st ? "none" : "#fff"}" fill-rule="evenodd" stroke="${st ? "#fff" : "#1e140c"}" stroke-width="${st ? 1.8 : .5}" stroke-linejoin="round" stroke-linecap="round"><path d="${CREST_PATHS[animal] || CREST_PATHS.wolf}"/></g></g></svg>`;
}
// Alliance battlefield banner (flown above castles and roadside in front of allied territory):
// matches pre-battle TEAM_COLS colour + crisp white animal head from CREST_PATHS.
const BANNER_IMGS = new Map();
function allianceBannerSVG(col, animal, roadside) {
  const st = animal === "stag", path = CREST_PATHS[animal] || CREST_PATHS.wolf;
  const head = `<g transform="translate(${roadside ? 8.5 : 13.5} ${roadside ? 10 : 7.5}) scale(${roadside ? .78 : .76})" fill="${st ? "none" : "#fff"}" fill-rule="evenodd" stroke="${st ? "#fff" : "#22150a"}" stroke-width="${st ? 2.1 : .7}" stroke-linejoin="round" stroke-linecap="round"><path d="${path}"/></g>`;
  if (roadside) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="44" viewBox="0 0 36 44">
      <rect x="16" y="4" width="4" height="36" fill="#3a2614"/><rect x="17" y="4" width="2" height="35" fill="#b78845"/>
      <circle cx="18" cy="3.5" r="2.6" fill="#ffe8a0" stroke="#3a2614" stroke-width="1"/>
      <rect x="3" y="6" width="30" height="3.2" rx="1.4" fill="#e2ac58" stroke="#3a2614" stroke-width="1"/>
      <path d="M5 9 H31 V28 L18 35 L5 28 Z" fill="${col}" stroke="#2b1c0e" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M18 9 H31 V28 L18 35 Z" fill="rgba(0,0,0,.18)"/>
      <path d="M6.8 10.6 H29.2 V27 L18 33 L6.8 27 Z" fill="none" stroke="rgba(255,232,160,.55)" stroke-width="1"/>
      ${head}</svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 44 44">
    <rect x="2" y="4" width="3.5" height="39" fill="#3a2614"/><rect x="3" y="4" width="1.5" height="38" fill="#c99a4b"/>
    <circle cx="3.8" cy="3.5" r="2.6" fill="#ffe8a0" stroke="#3a2614" stroke-width="1"/>
    <path d="M5.5 6 H41 L35.5 16.5 L41 27 H5.5 Z" fill="${col}" stroke="#2b1c0e" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M5.5 17 H35.5 L41 27 H5.5 Z" fill="rgba(0,0,0,.16)"/>
    <path d="M7.2 7.8 H38 L33.6 16.5 L38 25.2 H7.2 Z" fill="none" stroke="rgba(255,232,160,.55)" stroke-width="1"/>
    ${head}</svg>`;
}
function allianceBannerImage(col, animal, roadside) {
  const key = col + "|" + animal + "|" + (roadside ? 1 : 0);
  let img = BANNER_IMGS.get(key);
  if (!img) { img = new Image(); img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(allianceBannerSVG(col, animal, roadside)); BANNER_IMGS.set(key, img); }
  return img.complete && img.naturalWidth ? img : null;
}
// map drawing: the SVG becomes an image once and is reused
const CREST_IMGS = new Map();
function crestImage(cols, animal, only) {
  const key = cols.join("") + animal + (only == null ? "" : "#" + only); let img = CREST_IMGS.get(key);
  if (!img) { img = new Image(); img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(crestSVG(cols, animal, 96, only, false)); CREST_IMGS.set(key, img); }
  return img.complete && img.naturalWidth ? img : null;
}
// a whole crest centred on (cx, cy), w wide
function drawCrest(c, cols, animal, cx, cy, w) { const img = crestImage(cols, animal); if (!img) return; c.drawImage(img, cx - w / 2, cy - w * .6, w, w * 1.2); }
// the crest breaking: age seconds since the betrayal. Cracks run along the lines between lords, it shudders, then each slice falls away.
const CREST_BREAK_SECS = 1.7;
function drawCrestBreak(c, cols, animal, cx, cy, w, age) {
  const n = cols.length; if (age < 0 || age > CREST_BREAK_SECS) return; const h = w * 1.2, u = w / 44, k = Math.min(1, Math.max(0, (age - .3) / (CREST_BREAK_SECS - .3)));
  for (let i = 0; i < n; i++) { const img = crestImage(cols, animal, i); if (!img) continue; const a = -Math.PI / 2 + (i + .5) * 2 * Math.PI / n, e = k * k;
    c.save(); c.globalAlpha = 1 - Math.max(0, (k - .55) / .45); c.translate(cx + Math.cos(a) * w * .55 * e + (age < .3 ? Math.sin(age * 90) * w * .015 : 0), cy + Math.sin(a) * w * .3 * e + h * 1.1 * e); c.rotate((Math.cos(a) >= 0 ? 1 : -1) * (.4 + i * .15) * e);
    c.drawImage(img, -w / 2, -h / 2, w, h); c.restore(); }
  if (age < .75) { c.save(); c.globalAlpha = Math.min(1, age / .12) * Math.max(0, 1 - Math.max(0, age - .45) / .3); c.strokeStyle = "#fff4d6"; c.lineWidth = Math.max(1, w * .035); c.lineCap = "round"; c.lineJoin = "round"; c.beginPath();
    for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / n, ux = Math.cos(a), uy = Math.sin(a); c.moveTo(cx, cy + u); for (let s = 1; s <= 6; s++) { const j = (s % 2 ? 1.6 : -1.6) * (s < 6 ? 1 : 0); c.lineTo(cx + (ux * s * 4 - uy * j) * u, cy + (1 + uy * s * 4 + ux * j) * u); } }
    c.stroke(); c.restore(); }
}

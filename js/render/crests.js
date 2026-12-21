// Alliance flags: every alliance flies a coloured flag (using its prebattle team colour) with a white animal symbol on a wooden pole.
// Used on the muster screen, council, allied castles, territory boundary flags, and above allied heroes. When the alliance breaks,
// the flag tears in two and falls away.
const CREST_ANIMALS = ["wolf", "eagle", "lion", "bear", "stag", "boar"];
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
const CREST_FLAG = "M-14 -19 L20 -16 C15 -10 15 -4 20 2 L-14 5 Z";
let CREST_UID = 0;
const crestColOf = colOrCols => (Array.isArray(colOrCols) ? (colOrCols[0] || "#3f9d58") : (colOrCols || "#3f9d58"));
// which animal an alliance carries: from its members, the same on every phone, and different from the other alliances in the battle
function crestAnimals(groups) {
  const used = new Set(), hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
  groups.slice().sort((a, b) => (a.ids.slice().sort().join() < b.ids.slice().sort().join() ? -1 : 1)).forEach(g => { let k = hash(g.ids.slice().sort().join("|")) % CREST_ANIMALS.length, tries = 0; while (used.has(k) && tries++ < CREST_ANIMALS.length) k = (k + 1) % CREST_ANIMALS.length; used.add(k); g.animal = CREST_ANIMALS[k]; });
  return groups;
}
// The alliance flag as an SVG string (inline in muster/council, or as an image on the map). only: 0 or 1 for the two torn halves when breaking.
function crestSVG(colOrCols, animal, px, only, inline) {
  const id = "cr" + (++CREST_UID), col = crestColOf(colOrCols), cut = only != null, k = 16 / 24, st = animal === "stag";
  const halfClip = only === 0 ? "M-24 -28 H2 V26 H-24 Z" : "M2 -28 H26 V26 H2 Z";
  return `<svg ${inline ? 'class="crest" ' : ""}xmlns="http://www.w3.org/2000/svg" width="${px}" height="${Math.round(px * 1.15)}" viewBox="-22 -26 46 52"${inline ? ' aria-hidden="true"' : ""}>
    <defs>${cut ? `<clipPath id="${id}w"><path d="${halfClip}"/></clipPath>` : ""}</defs>
    <g${cut ? ` clip-path="url(#${id}w)"` : ""}>
      <rect x="-17" y="-21" width="3.4" height="44" rx="1.4" fill="#5a391c" stroke="#1e140c" stroke-width="1.1"/>
      <circle cx="-15.3" cy="-22" r="2.6" fill="#e6c46a" stroke="#1e140c" stroke-width="1"/>
      <path d="${CREST_FLAG}" fill="${col}" stroke="#1e140c" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="${CREST_FLAG}" fill="none" stroke="rgba(255,255,255,.32)" stroke-width="1" transform="translate(0 1) scale(.92)"/>
      <g transform="translate(${1 - 12 * k} ${-7 - 12 * k}) scale(${k})" fill="${st ? "none" : "#fff"}" fill-rule="evenodd" stroke="${st ? "#fff" : "#1e140c"}" stroke-width="${st ? 1.8 : .6}" stroke-linejoin="round" stroke-linecap="round"><path d="${CREST_PATHS[animal] || CREST_PATHS.wolf}"/></g>
    </g></svg>`;
}
// map drawing: the SVG becomes an image once and is reused
const CREST_IMGS = new Map();
function crestImage(colOrCols, animal, only) {
  const col = crestColOf(colOrCols), key = col + "|" + animal + (only == null ? "" : "#" + only); let img = CREST_IMGS.get(key);
  if (!img) { img = new Image(); img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(crestSVG(col, animal, 96, only, false)); CREST_IMGS.set(key, img); }
  return img.complete && img.naturalWidth ? img : null;
}
// a whole alliance flag centred on (cx, cy), w wide
function drawCrest(c, colOrCols, animal, cx, cy, w) { const img = crestImage(colOrCols, animal); if (!img) return; c.drawImage(img, cx - w / 2, cy - w * .58, w, w * 1.15); }
// the alliance flag tearing in two: age seconds since the betrayal
const CREST_BREAK_SECS = 1.7;
function drawCrestBreak(c, colOrCols, animal, cx, cy, w, age) {
  if (age < 0 || age > CREST_BREAK_SECS) return; const h = w * 1.15, k = Math.min(1, Math.max(0, (age - .3) / (CREST_BREAK_SECS - .3))), e = k * k;
  for (let i = 0; i < 2; i++) { const img = crestImage(colOrCols, animal, i); if (!img) continue; const dir = i === 0 ? -1 : 1;
    c.save(); c.globalAlpha = 1 - Math.max(0, (k - .55) / .45); c.translate(cx + dir * w * .45 * e + (age < .3 ? Math.sin(age * 90) * w * .015 : 0), cy + h * 1.05 * e); c.rotate(dir * .55 * e);
    c.drawImage(img, -w / 2, -h / 2, w, h); c.restore(); }
  if (age < .75) { c.save(); c.globalAlpha = Math.min(1, age / .12) * Math.max(0, 1 - Math.max(0, age - .45) / .3); c.strokeStyle = "#fff4d6"; c.lineWidth = Math.max(1, w * .04); c.lineCap = "round"; c.beginPath();
    c.moveTo(cx, cy - h * .38); for (let s = 1; s <= 5; s++) c.lineTo(cx + (s % 2 ? 1 : -1) * w * .06, cy - h * .38 + s * h * .14);
    c.stroke(); c.restore(); }
}

// The battlefield canvas: background, castles, figures, order arrows

// ================= map drawing =================
const cvs = document.getElementById("map"), ctx = cvs.getContext("2d");
const ts = T;
let dpr = 1, bg = null, vw = 300, vh = 300;
const cam = { x: 0, y: 0, z: 1 }; let camTarget = null;
const nearCastle = (r, c) => castleTiles.some(([R, Cc]) => Math.abs(R - r) <= 1 && Math.abs(Cc - c) <= 1);
const isCentre = (r, c) => Math.abs(r - CENTRE) <= 1 && Math.abs(c - CENTRE) <= 1;

function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
function glow(x, y, rx, ry, color, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, rx);
  g.addColorStop(0, hexA(color, a)); g.addColorStop(.55, hexA(color, a * .45)); g.addColorStop(1, hexA(color, 0));
  ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / rx); ctx.translate(-x, -y);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rx, 0, 7); ctx.fill(); ctx.restore();
}

// ----- pixel-art terrain: trees, bushes, rocks and ground are drawn on tiny canvases (16 pixels to a tile, like the unit sprites) and scaled up with hard edges -----
const TERRAIN_SPR = {};
const vnoise = (x, y, sd) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sm = t => t * t * (3 - 2 * t), a = hash(xi, yi, sd), b = hash(xi + 1, yi, sd), c = hash(xi, yi + 1, sd), d = hash(xi + 1, yi + 1, sd), u = sm(fx), v = sm(fy);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
function terrainSprite(key, w, h, draw, edge) { // draw(px(x,y,col), rect(x,y,w,h,col)) on a w x h canvas, then a dark edge round the shape (edge: [r, g, b, a], default dark green; null for none)
  if (TERRAIN_SPR[key]) return TERRAIN_SPR[key];
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h; const g = cv.getContext("2d");
  const px = (x, y, col) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), 1, 1); }, rect = (x, y, ww, hh, col) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), ww, hh); };
  draw(px, rect, g);
  const src = g.getImageData(0, 0, w, h), d = src.data, out = g.createImageData(w, h); out.data.set(d);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (d[(y * w + x) * 4 + 3]) continue;
    if ([[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].some(([a, b]) => a >= 0 && b >= 0 && a < w && b < h && d[(b * w + a) * 4 + 3] > 200)) { const i = (y * w + x) * 4; const ec = edge === undefined ? [30, 52, 26, 170] : edge; if (!ec) continue; out.data[i] = ec[0]; out.data[i + 1] = ec[1]; out.data[i + 2] = ec[2]; out.data[i + 3] = ec[3]; } }
  g.putImageData(out, 0, 0); return (TERRAIN_SPR[key] = cv);
}
const festiveMapNow = () => typeof FESTIVE_MAP !== "undefined" && FESTIVE_MAP && (typeof anyEventFeatureActive === "function"
  ? anyEventFeatureActive("festiveMap", typeof currentEventDay === "function" ? currentEventDay() : "")
  : (typeof santaNow !== "function" || santaNow()));
function refreshEventVisuals() {
  try {
    if (typeof bg !== "undefined" && typeof paintBackground === "function") bg = paintBackground();
    if (typeof psel !== "undefined" && psel && psel.t === "santa" && typeof santaNow === "function" && !santaNow()) psel = null;
  } catch (e) {}
}
const GR = { pine: ["#16361c", "#1f4a26", "#2b6130", "#3c7a3a", "#5c9a4a"], oak: ["#235628", "#2f7234", "#43903d", "#62ae4c", "#93cc62"] };
const GR_XMAS = { pine: ["#0f2a1c", "#173f29", "#215838", "#2e7348", "#48905f"], oak: ["#123122", "#1a4830", "#266341", "#357e53", "#529b6b"] };
const XMAS_EDGE = [20, 40, 54, 185];
function pineSprite(v) { // three layered tiers, lit from the top left
  const xmas = festiveMapNow();
  return terrainSprite((xmas ? "xpine" : "pine") + v, 13, 19, (px, rect) => {
    const pal = xmas ? GR_XMAS.pine : GR.pine; rect(6, 16, 2, 3, "#4a2f17"); rect(6, 16, 1, 3, "#6e4824");
    const tiers = [[1, 7, 4], [5, 12, 4], [9, 16, 3]];
    tiers.forEach(([y0, y1, hw0], t) => { const hw1 = hw0 + 2 + (v % 2);
      for (let y = y0; y <= y1; y++) { const f = (y - y0) / (y1 - y0), hw = Math.round(.5 + (hw1 - .5) * f);
        for (let x = -hw; x <= hw; x++) { const lit = x < -hw * .2 ? 3 : x > hw * .35 ? 1 : 2, j = hash(x + t * 7, y + v * 13, 5), k = Math.max(0, Math.min(4, lit + (j > .96 ? 1 : j < .03 ? -1 : 0) + (y === y1 ? -1 : 0)));
          px(6 + x, y, pal[k]); } } });
    if (xmas) {
      tiers.forEach(([y0, y1, hw0], t) => {
        const hw1 = hw0 + 2 + (v % 2);
        for (let y = y0; y <= y1; y++) {
          const f = (y - y0) / (y1 - y0), hw = Math.round(.5 + (hw1 - .5) * f);
          const snowLine = v === 1 ? (y <= y0 + 2 || (y === y1 - 1 && (t + y) % 2 === 0)) : (y <= y0 + 1);
          if (snowLine) {
            for (let x = -hw; x <= Math.min(hw, Math.round(hw * .55)); x++) {
              if (hash(x + t * 5, y + v * 11, 29) > (v === 1 ? .18 : .32)) px(6 + x, y, x < 0 ? "#f2f7fc" : "#d0e2f0");
            }
          }
          if (y === y1 && hw >= 2) { px(6 - hw, y, "#e6f0f8"); px(6 + hw, y, "#c5d9ea"); }
        }
      });
      if (v === 0 || v === 2) {
        px(6, 0, "#fff4b0"); px(6, 1, "#ffd23f"); px(5, 1, "#e8a820"); px(7, 1, "#e8a820");
        const baubles = v === 0
          ? [[5, 5, "#e63946"], [7, 6, "#ffd166"], [4, 10, "#72d6ff"], [8, 10, "#e63946"], [6, 13, "#ffd166"], [9, 14, "#e63946"], [3, 14, "#ffd166"]]
          : [[7, 5, "#ffd166"], [5, 6, "#e63946"], [8, 9, "#72d6ff"], [4, 11, "#e63946"], [7, 12, "#ffd166"], [3, 14, "#72d6ff"], [9, 14, "#e63946"]];
        baubles.forEach(([bx, by, col]) => px(bx, by, col));
      } else {
        px(6, 1, "#f2f7fc"); px(5, 2, "#f2f7fc"); px(7, 2, "#d0e2f0");
        px(5, 8, "#fff2b2"); px(8, 12, "#fff2b2"); px(4, 13, "#e63946");
      }
    }
  }, xmas ? XMAS_EDGE : undefined);
}
function oakSprite(v) { // a round canopy of overlapping blobs with a highlight on the upper left (or a grand snow-capped Christmas fir in festive mode)
  const xmas = festiveMapNow();
  if (xmas) {
    return terrainSprite("xoak" + v, 17, 20, (px, rect) => {
      const pal = GR_XMAS.oak;
      rect(7, 16, 3, 4, "#4a2f17"); rect(7, 16, 1, 4, "#744e2a"); rect(9, 16, 1, 4, "#311e0e");
      const tiers = [[2, 7, 3, 5], [5, 11, 4, 6], [9, 14, 5, 7], [12, 16, 5, 7]];
      tiers.forEach(([y0, y1, hw0, hw1], t) => {
        for (let y = y0; y <= y1; y++) {
          const f = (y - y0) / Math.max(1, y1 - y0), hw = Math.round(hw0 * .35 + (hw1 - hw0 * .35) * f);
          for (let x = -hw; x <= hw; x++) {
            const lit = x < -hw * .2 ? 3 : x > hw * .35 ? 1 : 2, j = hash(x + t * 9, y + v * 17, 7);
            const k = Math.max(0, Math.min(4, lit + (j > .93 ? 1 : j < .05 ? -1 : 0) + (y === y1 ? -1 : 0)));
            px(8 + x, y, pal[k]);
          }
        }
      });
      tiers.forEach(([y0, y1, hw0, hw1], t) => {
        for (let y = y0; y <= Math.min(y1, y0 + 1); y++) {
          const f = (y - y0) / Math.max(1, y1 - y0), hw = Math.round(hw0 * .35 + (hw1 - hw0 * .35) * f);
          for (let x = -hw; x <= Math.round(hw * .6); x++) {
            if (hash(x + t * 3, y + v * 7, 31) > .24) px(8 + x, y, x <= 0 ? "#f2f7fc" : "#cce0ef");
          }
        }
        px(8 - hw1, y1, "#e8f2fa"); px(8 + hw1, y1, "#c4d8e8");
      });
      if (v === 0) {
        px(8, 0, "#fff5b8"); px(8, 1, "#ffd23f"); px(7, 1, "#f0b429"); px(9, 1, "#f0b429"); px(8, 2, "#ffd23f");
        [[6, 6], [7, 7], [9, 7], [10, 8], [5, 11], [6, 12], [8, 12], [10, 12], [11, 13]].forEach(([gx, gy]) => px(gx, gy, "#f4cf58"));
        [[7, 5, "#e63946"], [10, 6, "#72d6ff"], [5, 9, "#e63946"], [9, 10, "#ffd166"], [12, 11, "#e63946"], [4, 14, "#72d6ff"], [7, 14, "#e63946"], [11, 15, "#ffd166"], [13, 15, "#e63946"]].forEach(([bx, by, col]) => px(bx, by, col));
      } else {
        px(8, 1, "#f4f8fc"); px(7, 2, "#f4f8fc"); px(8, 2, "#f4f8fc"); px(9, 2, "#d0e2f0");
        [[6, 6, "#d62828"], [7, 6, "#e63946"], [10, 9, "#d62828"], [11, 9, "#e63946"], [5, 12, "#d62828"], [6, 12, "#e63946"], [9, 14, "#ffd166"], [12, 14, "#e63946"], [4, 15, "#fff2b2"]].forEach(([bx, by, col]) => px(bx, by, col));
      }
    }, XMAS_EDGE);
  }
  return terrainSprite("oak" + v, 17, 20, (px, rect) => {
    const pal = GR.oak; rect(7, 12, 3, 7, "#4a2f17"); rect(7, 12, 1, 7, "#7a5230"); rect(9, 12, 1, 7, "#33200f");
    const blobs = [[8, 7, 5.5], [5, 9, 3.8], [12, 9, 3.8], [7, 4, 3.8], [11, 5, 3.2]].map(([x, y, r]) => [x + (v ? 1 : 0), y, r]);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 17; x++) { let best = 9, on = false;
      for (const [bx, by, r] of blobs) { const dx = x - bx, dy = y - by, dd = Math.hypot(dx, dy * 1.08); if (dd <= r * (.9 + .16 * hash(Math.round(Math.atan2(dy, dx) * 2), bx + by, 3 + v))) { on = true; best = Math.min(best, dd / r - (-dx - dy) * .03); } }
      if (!on) continue; const j = hash(x, y, 9 + v), k = Math.max(1, Math.min(4, 4 - Math.floor((best + .35) * 3.2) + (j > .96 ? 1 : j < .03 ? -1 : 0))); px(x, y, pal[k]); }
  });
}
const bushSprite = v => terrainSprite("bush" + v, 10, 6, px => { for (let y = 0; y < 5; y++) for (let x = 0; x < 10; x++) { const dx = (x - 4.5) / 4.6, dy = (y - 2.8) / 2.4; if (dx * dx + dy * dy > 1 + (hash(x, y, 4 + v) - .5) * .3) continue; const l = (-dx - dy) * .5 + hash(x, y, 8) * .3; px(x, y, l > .4 ? "#6fb04e" : l > 0 ? "#3f8238" : "#2a5d2c"); } if (v) { px(3, 1, "#f4f0f0"); px(6, 2, "#f2d76a"); } });
const rockSprite = v => terrainSprite("rock" + v, 10, 6, px => { for (let y = 0; y < 5; y++) for (let x = 0; x < 10; x++) { const dx = (x - 4.5) / 4.5, dy = (y - 2.9) / (2.1 + v * .3); if (dx * dx + dy * dy > 1 + (hash(x, y, 6 + v) - .5) * .25) continue; const l = (-dx - dy) * .55 + hash(x, y, 2) * .25; px(x, y, l > .45 ? "#c4c0b4" : l > .05 ? "#9b978c" : "#6f6c64"); } });
// Entries use the point where a sprite touches the ground, in tile coordinates.
// Sort the trees and posts once. Merge them with moving pieces at draw time.
const mapScenery = [];
let gateBannerRadius = 0;
function queueTree(scene, x, foot, sp) {
  const w = sp.width * ts / 16, h = sp.height * ts / 16;
  const left = Math.round(x - w / 2), top = Math.round(foot - h);
  scene.push([foot / ts, c => {
    if (left + w < cam.x || left > cam.x + vw / cam.z || top + h < cam.y || top > cam.y + vh / cam.z) return;
    c.imageSmoothingEnabled = false;
    c.drawImage(sp, left, top, w, h);
  }]);
}
function paintMapScene(c, items, scenery = mapScenery) {
  items.sort((a, b) => a[0] - b[0]);
  const smooth = c.imageSmoothingEnabled;
  let i = 0;
  for (const [foot, draw] of items) {
    while (i < scenery.length && scenery[i][0] <= foot) scenery[i++][1](c);
    draw(c);
  }
  while (i < scenery.length) scenery[i++][1](c);
  c.imageSmoothingEnabled = smooth;
}
// A southbound wall spans two rows. Its near end may pass in front of a
// different tree or soldier from its far end.
function queueMapWall(items, r, q, tier, frac, color, t, dir, links, builtLinks) {
  const draw = c => drawWallTile(c, r, q, tier, frac, color, t, dir, links, builtLinks);
  const foot = r + .875;
  if (frac <= 0 || !(links & (WL_S | WL_SE | WL_SW))) { items.push([foot, draw]); return; }
  const part = row => c => {
    c.save(); c.beginPath(); c.rect((q - 1) * ts, row * ts, ts * 3, ts); c.clip();
    draw(c); c.restore();
  };
  items.push([foot, part(r)], [foot + .75, part(r + 1)]);
}

// Work on the same 16-pixel grid as the centre. All roads use the same
// running bond, even where a diagonal meets the ring.
function pavingPixel(x, y, winter) {
  const row = Math.floor(y / 3), offset = x + (row & 1) * 2;
  if (y - row * 3 === 2 || (offset & 3) === 3) return winter ? "#cad8e5" : "#94784c";
  const k = hash(Math.floor(offset / 4), row, 61);
  return winter ? (k > .66 ? "#b6c2ce" : k > .33 ? "#a4b1be" : "#909eab") : (k > .66 ? "#c4a674" : k > .33 ? "#b99a68" : "#a8895a");
}
function paintRoadSegment(c, x0, y0, x1, y1, winter, halfW = 3.6) {
  const u = ts / 16;
  const px0 = x0 * 16, py0 = y0 * 16, px1 = x1 * 16, py1 = y1 * 16;
  const dx = px1 - px0, dy = py1 - py0, len = Math.hypot(dx, dy);
  if (len < 1) return;
  const minX = Math.max(0, Math.floor(Math.min(px0, px1) - halfW - 1));
  const maxX = Math.min(N * 16 - 1, Math.ceil(Math.max(px0, px1) + halfW + 1));
  const minY = Math.max(0, Math.floor(Math.min(py0, py1) - halfW - 1));
  const maxY = Math.min(N * 16 - 1, Math.ceil(Math.max(py0, py1) + halfW + 1));
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const rx = x + .5 - px0, ry = y + .5 - py0;
      const along = (rx * dx + ry * dy) / len;
      if (along < -halfW * .4 || along > len + halfW * .4) continue;
      const side = Math.abs(rx * dy - ry * dx) / len;
      if (side >= halfW) continue;
      c.fillStyle = pavingPixel(x + 23, y + 23, winter);
      c.fillRect(x * u, y * u, u, u);
      if (side >= halfW - 1) {
        c.fillStyle = winter ? "#43536473" : "#5e4a2b73";
        c.fillRect(x * u, y * u, u, u);
      }
    }
  }
}
function paintRoads(c, winter, TG) {
  if (TG && TG.noRoads) return;
  if (TG && Array.isArray(TG.roadSegments) && TG.roadSegments.length) {
    for (const pts of TG.roadSegments) {
      for (let i = 0; i < pts.length - 1; i++) {
        paintRoadSegment(c, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], winter, 3.4);
      }
    }
    return;
  }
  const u = ts / 16, half = N * 8;
  for (const [r, q] of castleTiles) {
    const dx = (q + .5) * 16 - half, dy = (r + .5) * 16 - half, len = Math.hypot(dx, dy);
    if (!len) continue;
    for (let y = Math.min(0, dy) - 4; y < Math.max(0, dy) + 4; y++) {
      for (let x = Math.min(0, dx) - 4; x < Math.max(0, dx) + 4; x++) {
        const along = ((x + .5) * dx + (y + .5) * dy) / len;
        const side = Math.abs((x + .5) * dy - (y + .5) * dx) / len;
        if (along < 18 || along > len - 2 || side >= 4) continue;
        c.fillStyle = pavingPixel(x + 23, y + 23, winter);
        c.fillRect(MID + x * u, MID + y * u, u, u);
        if (side >= 3) {
          c.fillStyle = winter ? "#43536473" : "#5e4a2b73";
          c.fillRect(MID + x * u, MID + y * u, u, u);
        }
      }
    }
  }
}
// the battleground at the centre of the map: 46 pixels across (about 2.9 tiles), drawn once
const centreSprite = () => {
  const xmas = festiveMapNow();
  return terrainSprite(xmas ? "xcentre" : "centre", 46, 46, px => {
    const C = 22.5, R = 21;
    for (let y = 0; y < 46; y++) for (let x = 0; x < 46; x++) { const dx = x - C, dy = y - C, d = Math.hypot(dx, dy); if (d > R) continue;
      if (d > R - 1.3) { px(x, y, xmas ? "#435364" : "#5e4a2b"); continue; }
      if (d > R - 2.4) { px(x, y, xmas ? ((x + y) % 3 ? "#8a99a8" : "#cddbe8") : ((x + y) % 3 ? "#8a6f45" : "#7d6440")); continue; }
      if (Math.abs(d - 11) < .7) { px(x, y, xmas ? "#6b7d8e" : "#8a6f45"); continue; }
      px(x, y, pavingPixel(x, y, xmas)); }
    for (let k = -5; k <= 5; k++) { const a = xmas ? (Math.abs(k) < 2 ? "#ffd23f" : Math.abs(k) === 3 ? "#c93b3b" : "#e8f2fa") : (Math.abs(k) < 2 ? "#e3cf9e" : "#d5bd88"); px(C + k, C, a); px(C, C + k, a); }
    for (let k = -2; k <= 2; k++) { const dcol = xmas ? "#f4c94b" : "#d5bd88"; px(C + k, C + k, dcol); px(C + k, C - k, dcol); }
    px(C, C, xmas ? "#fff5b8" : "#f0e2b8");
  }, null);
};
const MAP_ART = new Image();
let mapArtFestive = festiveMapNow();
MAP_ART.onload = () => { try { bg = paintBackground(); } catch (e) {} };
MAP_ART.src = mapArtFestive ? "icons/ui/map_christmas.jpg?v=1" : "icons/ui/map_painted.jpg?v=2";
const MAP_FIG8_ART = new Image();
MAP_FIG8_ART.onload = () => { try { if (typeof CURRENT_MAP_ID !== "undefined" && CURRENT_MAP_ID === "figure8") bg = paintBackground(); } catch (e) {} };
MAP_FIG8_ART.src = "icons/ui/map_figure8.jpg?v=1";

function paintBackground() {
  const res = Math.min(dpr, 2), b = document.createElement("canvas"); b.width = b.height = Math.round(W * res);
  const c = b.getContext("2d"); c.scale(res, res);
  const xmas = festiveMapNow();
  if (xmas !== mapArtFestive) { mapArtFestive = xmas; MAP_ART.src = xmas ? "icons/ui/map_christmas.jpg?v=1" : "icons/ui/map_painted.jpg?v=2"; }
  const mapId = typeof CURRENT_MAP_ID !== "undefined" ? CURRENT_MAP_ID : "classic";
  const useFig8Art = mapId === "figure8" && MAP_FIG8_ART.complete && MAP_FIG8_ART.naturalWidth > 0;
  const hasArt = useFig8Art || (MAP_ART.complete && MAP_ART.naturalWidth > 0 && xmas === mapArtFestive);
  if (useFig8Art) {
    c.imageSmoothingEnabled = true;
    c.drawImage(MAP_FIG8_ART, 0, 0, W, W);
    // Feather clean map_painted.jpg grass over the lower valley border so real in-game pixel-art trees replace the painted lower pines
    if (MAP_ART.complete && MAP_ART.naturalWidth > 0) {
      const ov = document.createElement("canvas"); ov.width = ov.height = Math.round(W);
      const oc = ov.getContext("2d");
      oc.drawImage(MAP_ART, 0, 0, W, W);
      oc.globalCompositeOperation = "destination-in";
      const gr = oc.createLinearGradient(0, W * 0.53, 0, W * 0.65);
      gr.addColorStop(0, "rgba(0,0,0,0)");
      gr.addColorStop(1, "rgba(0,0,0,1)");
      oc.fillStyle = gr;
      oc.fillRect(0, 0, W, W);
      c.drawImage(ov, 0, 0, W, W);
    }
    c.fillStyle = xmas ? "rgba(32, 56, 86, .10)" : "rgba(28, 36, 20, .06)";
    c.fillRect(0, 0, W, W);
  } else if (hasArt) {
    c.imageSmoothingEnabled = true;
    c.drawImage(MAP_ART, 0, 0, W, W);
    c.fillStyle = xmas ? "rgba(32, 56, 86, .08)" : "rgba(38, 62, 24, .18)";
    c.fillRect(0, 0, W, W);
  } else {
    c.imageSmoothingEnabled = false;
    for (let r = 0; r < N; r++) for (let q = 0; q < N; q++) {
      const v = hash(r, q);
      c.fillStyle = xmas ? `hsl(${206 + v * 8}, ${24 + v * 8}%, ${76 + v * 7}%)` : `hsl(${92 + v * 10}, ${36 + v * 8}%, ${32 + v * 6}%)`;
      c.fillRect(q * ts, r * ts, ts + 1, ts + 1);
    }
    c.imageSmoothingEnabled = true;
    for (let i = 0; i < N * N * 9; i++) {
      const x = hash(i, 1, 3) * W, y = hash(i, 2, 5) * W, v = hash(i, 3, 7);
      if (xmas) {
        c.fillStyle = v > .5 ? "rgba(140,170,200,.28)" : "rgba(255,255,255,.45)";
        c.beginPath(); c.arc(x, y, ts * .035, 0, 7); c.fill();
      } else {
        c.strokeStyle = v > .5 ? "rgba(30,60,20,.45)" : "rgba(150,190,90,.35)"; c.lineWidth = ts * .03;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + ts * .04, y - ts * .1); c.stroke();
        if (v > .985) { c.fillStyle = v > .993 ? "#f2e7a0" : "#f4f0f0"; c.beginPath(); c.arc(x, y, ts * .04, 0, 7); c.fill(); }
      }
    }
  }
  c.imageSmoothingEnabled = false;
  const u = ts / 16;
  const TG = treeGeom(castleTiles.length || 8, N, castleTiles, mapId);
  if (TG && TG.fig8 && TG.fig8.mountain && !useFig8Art) {
    // Mountain-tier visual: elevated rocky alpine plateau for the Upper Circle + cliff escarpment + waist stone steps
    const f = TG.fig8, cxPx = f.cx * ts, topYPx = f.cyTop * ts, rPx = (f.r + 0.55) * ts;
    c.save();
    // Cliff drop-shadow beneath the upper mountain terrace
    c.fillStyle = "rgba(18, 22, 26, 0.34)";
    c.beginPath(); c.arc(cxPx, topYPx + ts * 0.42, rPx + ts * 0.18, 0, Math.PI * 2); c.fill();
    // Rocky cliff escarpment rim around the Upper Circle
    c.fillStyle = xmas ? "#6b7d8e" : "#5e5a52";
    c.beginPath(); c.arc(cxPx, topYPx + ts * 0.18, rPx + ts * 0.10, 0, Math.PI * 2); c.fill();
    // Elevated alpine plateau surface (cooler, lighter highland tone vs lower valley)
    c.fillStyle = xmas ? "rgba(218, 232, 245, 0.34)" : "rgba(176, 186, 152, 0.28)";
    c.beginPath(); c.arc(cxPx, topYPx, rPx - ts * 0.08, 0, Math.PI * 2); c.fill();
    // Inner stone ledge highlight along the upper mountain rim
    c.strokeStyle = xmas ? "rgba(235, 245, 255, 0.55)" : "rgba(205, 198, 178, 0.48)";
    c.lineWidth = Math.max(2, ts * 0.09);
    c.beginPath(); c.arc(cxPx, topYPx, rPx - ts * 0.12, 0, Math.PI * 2); c.stroke();
    // Stone mountain stairway climbing through the pinched waist pass
    const stairX = cxPx - ts * 0.52, stairW = ts * 1.04;
    for (let s = 0; s < 7; s++) {
      const sy = (TG.cc - 1.1 + s * 0.34) * ts;
      c.fillStyle = s % 2 === 0 ? (xmas ? "#b4c4d4" : "#9c9484") : (xmas ? "#94a6b8" : "#837b6c");
      c.fillRect(stairX, sy, stairW, ts * 0.26);
      c.fillStyle = "rgba(28, 24, 18, 0.38)";
      c.fillRect(stairX, sy + ts * 0.24, stairW, ts * 0.07);
    }
    c.restore();
  }
  paintRoads(c, xmas, TG);
  mapScenery.length = 0;
  const drawHills = TG && Array.isArray(TG.hills) ? TG.hills : [{ x: N / 2, y: N / 2, r: 1.5 }];
  const spHill = drawHills.length ? centreSprite() : null;
  for (const h of drawHills) {
    const hx = h.x * ts, hy = h.y * ts;
    c.drawImage(spHill, Math.round(hx - spHill.width / 2 * u), Math.round(hy - spHill.height / 2 * u), spHill.width * u, spHill.height * u);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 + .2, x = hx + Math.cos(a) * ts * 1.1, y = hy + Math.sin(a) * ts * 1.1, sx = Math.round(x / u) * u, sy = Math.round(y / u) * u;
      mapScenery.push([sy / ts, c => {
        c.fillStyle = xmas ? "rgba(28,48,76,.28)" : "rgba(0,0,0,.28)"; c.fillRect(sx - u * 2, sy, u * 5, u); c.fillStyle = xmas ? "#2f3c4a" : "#3a3832"; c.fillRect(sx - u * 2, sy - u * 7, u * 4, u * 8);
        c.fillStyle = xmas ? "#7f8f9e" : "#8f8b82"; c.fillRect(sx - u * 2 + u * .5, sy - u * 7 + u * .5, u * 3, u * 7); c.fillStyle = xmas ? "#a8b8c6" : "#b8b4a8"; c.fillRect(sx - u * 2 + u * .5, sy - u * 7 + u * .5, u, u * 7);
        c.fillStyle = xmas ? "#eef5fb" : "#c9c5b9"; c.fillRect(sx - u * 2 + u * .5, sy - u * 7 + u * .5, u * 3, xmas ? u * 1.6 : u);
        if (xmas) { c.fillStyle = "#c8daea"; c.fillRect(sx - u * 2 + u * .5, sy - u * 5.4, u * 3, u * .6); }
      }]);
    }
  }
  const ZT = { guard: "rgba(59,130,246,.34)", front: "rgba(232,69,60,.32)" };
  zoneSet.forEach(k => { const [r, q] = k.split(",").map(Number);
    c.fillStyle = ZT ? ZT[myZone(r, q)] : (xmas ? "rgba(48,96,150,.12)" : "rgba(255,236,170,.10)"); c.fillRect(q * ts, r * ts, ts, ts);
    c.strokeStyle = xmas ? "rgba(42,68,98,.24)" : "rgba(255,236,170,.18)"; c.lineWidth = 1; c.strokeRect(q * ts + .5, r * ts + .5, ts - 1, ts - 1);
    c.strokeStyle = xmas ? "#4d3626" : "#6b4527"; c.lineWidth = ts * .06; c.setLineDash([ts * .18, ts * .1]);
    [[-1, 0, 0, 0, 1, 0], [1, 0, 0, 1, 1, 1], [0, -1, 0, 0, 0, 1], [0, 1, 1, 0, 1, 1]].forEach(([dr, dc, x0, y0, x1, y1]) => {
      if (zoneSet.has(`${r + dr},${q + dc}`) || (r + dr === CASTLE[0] && q + dc === CASTLE[1])) return;
      c.beginPath(); c.moveTo((q + x0) * ts, (r + y0) * ts); c.lineTo((q + x1) * ts, (r + y1) * ts); c.stroke(); });
    c.setLineDash([]); });
  { const cc = TG.cc, n = TG.n, sec = TG.sec, ref = TG.ref, rMax = TG.half * 1.45 + 1;
    const onAnyHill = (tr, tq) => drawHills.some(h => Math.hypot(tq + .5 - h.x, tr + .5 - h.y) <= 1.75);
    const free = (x, y) => { const tr = Math.floor(y / ts), tq = Math.floor(x / ts), k = `${tr},${tq}`; return !(onAnyHill(tr, tq) || roadTiles.has(k) || inZone(tr, tq) || occupied.has(k) || nearCastle(tr, tq)); };
    const shadow = (x, y) => { c.fillStyle = xmas ? "rgba(32,56,88,.24)" : "rgba(0,0,0,.24)"; c.beginPath(); c.ellipse(x, y, ts * .3, ts * .1, 0, 0, 7); c.fill(); };
    gateBannerRadius = TG.rho - .68;
    const tree = (x, y, sp) => { shadow(x, y); queueTree(mapScenery, x, y, sp); };
    if (TG.forestCarve || TG.fig8 || TG.rectRim) {
      // Fill outside the carved forest clearings, rounded canyon/perimeter, or Figure-8 lower valley with real in-game trees!
      for (let r = 0; r < N; r++) for (let q = 0; q < N; q++) {
        const tx = q + .5, ty = r + .5;
        let outside = false;
        if (TG.fig8) {
          // On Figure-8, draw real in-game pixel-art trees strictly around the LOWER valley forest border (never over the upper mountain cliffs/sky!)
          const f = TG.fig8;
          const eBot = ((tx - f.cx) * (tx - f.cx)) / (f.rxBot * f.rxBot) + ((ty - f.cyBot) * (ty - f.cyBot)) / (f.ryBot * f.ryBot);
          outside = ty >= f.stairY1 - 0.3 && eBot > 0.96;
        } else if (typeof mapTreeHit === "function") {
          outside = !!mapTreeHit(TG, tx, ty, 0.05);
        }
        if (!outside && (TG.fig8 || Math.min(r, q, N - 1 - r, N - 1 - q) > 0)) continue;
        if (!free(tx * ts, ty * ts)) continue;
        const count = outside ? (TG.forestCarve ? 3 : 2) : 1;
        for (let i = 0; i < count; i++) {
          const x = (q + .18 + hash(r, q, 72 + i) * .64) * ts, y = (r + .52 + hash(r, q, 74 + i) * .42) * ts;
          tree(x, y, hash(r, q, 76 + i) > .45 ? pineSprite(Math.floor(hash(r, q, 78 + i) * 3)) : oakSprite(Math.round(x + y) % 2));
        }
      }
      if (TG.forestCarve) {
        // Scatter non-blocking woodland bushes & mossy rocks along the fringe of glades and pathways for rich forest clutter
        for (let r = 1; r < N - 1; r++) for (let q = 1; q < N - 1; q++) {
          const tx = q + .5, ty = r + .5;
          if (!free(tx * ts, ty * ts)) continue;
          if (typeof mapTreeHit === "function" && mapTreeHit(TG, tx, ty, 0.05)) continue;
          // Only accent tiles right next to a solid forest wall
          const nearForest = typeof mapTreeHit === "function" && (
            mapTreeHit(TG, tx + 0.9, ty, 0.05) || mapTreeHit(TG, tx - 0.9, ty, 0.05) ||
            mapTreeHit(TG, tx, ty + 0.9, 0.05) || mapTreeHit(TG, tx, ty - 0.9, 0.05)
          );
          if (!nearForest || hash(r, q, 91) < 0.72) continue;
          const sp = hash(r, q, 93) > 0.35 ? bushSprite(Math.floor(hash(r, q, 95) * 2)) : rockSprite(Math.floor(hash(r, q, 97) * 2));
          queueTree(mapScenery, (q + 0.25 + hash(r, q, 98) * 0.5) * ts, (r + 0.65 + hash(r, q, 99) * 0.25) * ts, sp);
        }
      }
      if (TG.fig8 && TG.fig8.mountain && !useFig8Art) {
        // Scatter alpine rocks along the upper mountain rim for visual mountain texture
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2 + 0.15;
          const rx = (TG.fig8.cx + Math.cos(a) * (TG.fig8.r + 0.25)) * ts;
          const ry = (TG.fig8.cyTop + Math.sin(a) * (TG.fig8.r + 0.25)) * ts;
          if (Math.abs(rx - TG.fig8.cx * ts) < ts * 1.4 && ry > TG.fig8.cyTop * ts) continue;
          const sp = rockSprite(i % 2);
          queueTree(mapScenery, rx, ry, sp);
        }
      }
    } else {
      let k = 0; for (let r = 1.6; r <= rMax; r += .62, k++) { const m = Math.max(1, Math.round(r * sec / .62));
        for (let j = 0; j < m; j++) { const ph = (j + .2 + hash(k, j, 61) * .6) / m * sec, rr = r + (hash(k, j, 62) - .5) * .37;
          for (let sI = 0; sI < n; sI++) { const th = ref + sI * sec + ph, x = MID + rr * Math.cos(th) * ts, y = MID + rr * Math.sin(th) * ts; // the forest: everything beyond the boundary
            if (rr < TG.rim(th) || x < ts * .3 || y < ts * .3 || x > W - ts * .3 || y > W - ts * .3 || !free(x, y)) continue;
            tree(x, y, hash(k, j, 63) > .45 ? pineSprite(Math.floor(hash(k, j, 64) * 3)) : oakSprite(Math.round(x + y) % 2)); } } }
      for (let r = 0; r < N; r++) for (let q = 0; q < N; q++) { // a thin line of trees along the very edge, so the whole map is ringed
        if (Math.min(r, q, N - 1 - r, N - 1 - q) > 0 || !free((q + .5) * ts, (r + .5) * ts)) continue;
        for (let i = 0; i < 2; i++) { const x = (q + .3 + hash(r, q, 72 + i) * .4) * ts, y = (r + .75 + hash(r, q, 74 + i) * .2) * ts;
          tree(x, y, hash(r, q, 76 + i) > .45 ? pineSprite(Math.floor(hash(r, q, 78) * 3)) : oakSprite(Math.round(x + y) % 2)); } }
    }
    if (!useFig8Art) {
      for (const cl of TG.clumps) tree(cl.x * ts, (cl.y + .45) * ts, (cl.k % 3 === 1) ? pineSprite(cl.k % 3) : oakSprite(cl.i % 2));
    }
  }
  mapScenery.sort((a, b) => a[0] - b[0]);
  return b;
}

// One colour and animal-head banner per alliance, using the exact pre-battle TEAM_COLS grouping
// and CREST_ANIMALS assignment. Personal colours stay on roofs, shields and soldiers.
function allianceSilks(groups) {
  const flags = new Map();
  for (const group of groups) {
    const col = group.col || TEAM_COLS[(group.i || 0) % TEAM_COLS.length];
    const silk = { col, animal: group.animal || CREST_ANIMALS[0], lead: group.ids[0] };
    for (const id of group.ids) flags.set(id, silk);
  }
  return flags;
}
function drawAllianceSilk(c, x, y, silk, roadside) {
  if (!silk) return;
  const img = allianceBannerImage(silk.col, silk.animal, roadside);
  const w = ts * (roadside ? .58 : .74), h = ts * (roadside ? .70 : .74);
  if (img) {
    c.save();
    c.drawImage(img, roadside ? x - w / 2 : x - w * .09, y - h, w, h);
    c.restore();
  }
}
function queueRoadBanners(items, [r, q], silk) {
  if (!silk) return;
  const dx = q - CENTRE, dy = r - CENTRE, len = Math.hypot(dx, dy);
  if (!len) return;
  const ux = dx / len, uy = dy / len;
  // One standard per allied road, on the uphill side of the paving.
  const offset = ux >= 0 ? -.75 : .75;
  const x = N / 2 + ux * gateBannerRadius - uy * offset;
  const y = N / 2 + uy * gateBannerRadius + ux * offset + .25;
  items.push([y, c => drawAllianceSilk(c, x * ts, y * ts, silk, true)]);
}
function queueTwoSidesLaneBanners(items, westSilk, eastSilk, size, tg) {
  const lanes = tg && tg.lanes;
  if (!lanes) return;
  const ys = [lanes.topY, lanes.midY, lanes.botY];
  const wx = size / 3, ex = size * 2 / 3, dy = 1.05;
  for (const ly of ys) {
    if (westSilk) {
      items.push([ly - dy, c => drawAllianceSilk(c, wx * ts, (ly - dy) * ts, westSilk, true)]);
      items.push([ly + dy, c => drawAllianceSilk(c, wx * ts, (ly + dy) * ts, westSilk, true)]);
    }
    if (eastSilk) {
      items.push([ly - dy, c => drawAllianceSilk(c, ex * ts, (ly - dy) * ts, eastSilk, true)]);
      items.push([ly + dy, c => drawAllianceSilk(c, ex * ts, (ly + dy) * ts, eastSilk, true)]);
    }
  }
}
function drawFlag(c, x, y, w, h, color, t, em, ban) {
  c.strokeStyle = "#3a2614"; c.lineWidth = ts * .045;
  c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - h); c.stroke();
  c.fillStyle = "#e8c468"; c.beginPath(); c.arc(x, y - h, ts * .04, 0, 7); c.fill();
  const buildWave = () => {
    c.beginPath(); c.moveTo(x, y - h);
    for (let i = 0; i <= 6; i++) c.lineTo(x + w * i / 6, y - h + Math.sin(t * 4 + i * .9) * h * .06 * (i / 6));
    for (let i = 6; i >= 0; i--) c.lineTo(x + w * i / 6, y - h * .56 + Math.sin(t * 4 + i * .9) * h * .06 * (i / 6));
    c.closePath();
  };
  if (ban) {
    const b = { ...defaultBanner(), ...ban, c1: color };
    c.save(); buildWave(); c.clip();
    const fh = h * .46, fy = y - h - h * .03;
    c.fillStyle = b.c1; c.fillRect(x, fy, w, fh + h * .08);
    c.fillStyle = b.c2 || "#f4ead0";
    if (b.pat === "half") c.fillRect(x + w / 2, fy, w / 2, fh + h * .08);
    else if (b.pat === "horiz") c.fillRect(x, fy + fh / 2, w, fh / 2 + h * .08);
    else if (b.pat === "quarter") { c.fillRect(x + w / 2, fy, w / 2, fh / 2); c.fillRect(x, fy + fh / 2, w / 2, fh / 2 + h * .08); }
    else if (b.pat === "stripe") c.fillRect(x + w * .36, fy, w * .28, fh + h * .08);
    else if (b.pat === "cross") { c.fillRect(x + w * .4, fy, w * .2, fh + h * .08); c.fillRect(x, fy + fh * .38, w, fh * .24); }
    else if (b.pat === "diag") { c.beginPath(); c.moveTo(x, fy); c.lineTo(x + w * .34, fy); c.lineTo(x + w, fy + fh + h * .08); c.lineTo(x + w * .66, fy + fh + h * .08); c.closePath(); c.fill(); }
    else if (b.pat === "chev") { c.beginPath(); c.moveTo(x, fy + fh * .3); c.lineTo(x + w * .5, fy + fh * .72); c.lineTo(x + w, fy + fh * .3); c.lineTo(x + w, fy + fh * .6); c.lineTo(x + w * .5, fy + fh); c.lineTo(x, fy + fh * .6); c.closePath(); c.fill(); }
    c.restore();
    buildWave(); c.strokeStyle = "rgba(0,0,0,.4)"; c.lineWidth = 1.2; c.stroke();
    em = b.em;
  } else {
    c.fillStyle = color; buildWave(); c.fill();
    c.strokeStyle = "rgba(0,0,0,.35)"; c.lineWidth = 1; c.stroke();
  }
  if (em && em !== "none") { const ex = x + w * .5, ey = y - h * .78 + Math.sin(t * 4 + 3) * h * .03, es = h * .15, dark = lumOf(color) > .5;
    c.save(); drawBannerEmblem(c, em, ex, ey, es, dark, Math.max(1, ts * .018)); c.restore(); }
}
// Castles as pixel sprites, in the same design the shape art had: a stone curtain wall with crenels, two corner towers with roofs in the owner's colour and a taller keep
// (the crest and the flag are painted on top). A Fortress adds side walls with turrets, a Citadel gold trim and finials. 20.8 sprite pixels to a tile.
const CASTLE_SPR = {};
function castleSprite(tier, color) {
  const id = tier + "|" + color; if (CASTLE_SPR[id]) return CASTLE_SPR[id];
  const W = tier === 1 ? 26 : 34, H = 24, g = Array.from({ length: H }, () => Array(W).fill(null)), Y = 6; // rows are drawn 6 lower than the design grid, which had the flag above
  const R = (x, y, w, h, c) => { for (let j = y - Y; j < y - Y + h; j++) for (let i = x; i < x + w; i++) if (g[j] && i >= 0 && i < W) g[j][i] = c; }, P = (x, y, c) => R(x, y, 1, 1, c);
  const st = "#a39d8f", dk = "#6f6a5f", lt = "#bdb7a9", hi = "#d2cdc0", roof = color, roofD = mixHex(color, "#000000", .4), gold = "#e2b33c", door = "#4a2f17";
  const o = tier === 1 ? 0 : 4, cx = o + 13;
  if (tier >= 2) { R(0, 19, W, 9, dk); R(0, 19, W, 1, lt); for (let x = 0; x < W; x += 3) R(x, 17, 2, 2, st);
    [[0, 15], [W - 4, 15]].forEach(([x, y]) => { R(x, y, 4, 13, st); R(x, y, 1, 13, lt); R(x + 3, y, 1, 13, dk); R(x, y - 3, 4, 3, roof); R(x + 1, y - 4, 2, 1, roof); R(x + 3, y - 3, 1, 3, roofD); }); }
  R(o + 3, 15, 20, 13, st); R(o + 3, 15, 20, 1, lt); for (let x = o + 3; x < o + 23; x += 3) R(x, 13, 2, 2, st);
  for (let y = 18; y < 28; y += 3) R(o + 3, y, 20, 1, dk);
  [[o + 1, 11], [o + 19, 11]].forEach(([x, y]) => { R(x, y, 6, 17, st); R(x, y, 1, 17, lt); R(x + 5, y, 1, 17, dk); R(x + 2, y + 5, 2, 3, door);
    R(x, y - 2, 6, 2, roof); R(x + 1, y - 4, 4, 2, roof); R(x + 2, y - 6, 2, 2, roof); R(x + 4, y - 4, 1, 4, roofD); R(x + 5, y - 2, 1, 2, roofD);
    if (tier === 3) { P(x + 2, y - 7, gold); P(x + 3, y - 7, gold); } });
  R(cx - 5, 8, 10, 20, lt); R(cx - 5, 8, 10, 1, hi); R(cx + 4, 8, 1, 20, st); for (let x = cx - 5; x < cx + 5; x += 3) R(x, 6, 2, 2, lt);
  R(cx - 2, 21, 4, 7, door); R(cx - 1, 20, 2, 1, door);
  if (tier === 3) { R(o + 3, 16, 20, 1, gold); R(cx - 5, 9, 10, 1, gold); }
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const c = cv.getContext("2d");
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let col = g[y][x]; if (!col) { if ((g[y - 1] && g[y - 1][x]) || (g[y + 1] && g[y + 1][x]) || g[y][x - 1] || g[y][x + 1]) col = "#1e140c"; else continue; } c.fillStyle = col; c.fillRect(x, y, 1, 1); }
  return (CASTLE_SPR[id] = cv);
}
// a crown floating over the castle of a lord with a bounty on their head: gold for the board leader, then silver, then bronze
const CROWN_TONE = { 1: ["#ffd34d", "#a87a10"], 2: ["#e4e8ec", "#7d858c"], 3: ["#d98b4a", "#7a4418"] };
function drawCrown(cx, cy, s, rank, t) {
  const [fill, edge] = CROWN_TONE[rank], y = cy + Math.sin(t * 2.2 + cx) * s * .08;
  ctx.save(); ctx.lineJoin = "round"; ctx.lineWidth = Math.max(1.5, s * .12); ctx.strokeStyle = "#2a1a0c"; ctx.fillStyle = fill;
  ctx.beginPath(); ctx.moveTo(cx - s, y + s * .55); ctx.lineTo(cx - s, y - s * .45); ctx.lineTo(cx - s * .5, y + s * .05); ctx.lineTo(cx, y - s * .7); ctx.lineTo(cx + s * .5, y + s * .05); ctx.lineTo(cx + s, y - s * .45); ctx.lineTo(cx + s, y + s * .55); ctx.closePath();
  ctx.stroke(); ctx.fill(); ctx.fillStyle = edge; ctx.fillRect(cx - s, y + s * .3, s * 2, s * .25);
  ctx.fillStyle = "#c0392b"; ctx.beginPath(); ctx.arc(cx, y + s * .05, s * .14, 0, 7); ctx.fill(); ctx.restore();
}
function drawCastle(r, q, color, t, label, rel, st, ban, tier, crown, badges, silk) {
  const cx = (q + .5) * ts, by = (r + .88) * ts, w = ts * 1.05;
  const stone = "#a39d8f", dark = "#6f6a5f", light = "#bdb7a9";
  tier = tier || 1;
  if (st && st.dead) {
    ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.beginPath(); ctx.ellipse(cx, by, w * .62, ts * .16, 0, 0, 7); ctx.fill();
    [[-.38, .18, .3], [-.1, .3, .26], [.2, .22, .34], [.4, .14, .22], [0, .12, .5]].forEach(([dx, h, ww], i) => { ctx.fillStyle = i % 2 ? "#6f6a5f" : "#8a857a"; ctx.fillRect(cx + dx * ts - ww * ts / 2, by - h * ts, ww * ts, h * ts); });
    ctx.fillStyle = "#3a2614"; ctx.fillRect(cx - ts * .3, by - ts * .55, ts * .05, ts * .4);
    for (let i = 0; i < 3; i++) { const a = (t * .6 + i / 3) % 1; ctx.fillStyle = `rgba(70,64,58,${.45 * (1 - a)})`; ctx.beginPath(); ctx.arc(cx + Math.sin(i * 2 + t) * ts * .1, by - ts * (.4 + a * .9), ts * (.12 + a * .2), 0, 7); ctx.fill(); }
  } else {
  glow(cx, by - ts * .45, ts * 1.25, ts * .95, color, .5 + Math.sin(t * 2 + q) * .1);
  ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.beginPath(); ctx.ellipse(cx, by, w * .62, ts * .14, 0, 0, 7); ctx.fill();
  { const px = ts / 20.8, sp = castleSprite(tier, color), sm = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false; // the castle as a pixel sprite, standing on its tile
    ctx.drawImage(sp, cx - sp.width * px / 2, by - sp.height * px, sp.width * px, sp.height * px); ctx.imageSmoothingEnabled = sm; }
  paintBanner(ctx, ban ? { ...ban, c1: color } : { ...defaultBanner(), c1: color }, color, cx - ts * .14, by - ts * .96, ts * .28, ts * .38); // the lord's crest on the keep
  if (silk) drawAllianceSilk(ctx, cx, by - ts * 1.08, silk, false);
  else drawFlag(ctx, cx, by - ts * 1.1, ts * .32, ts * .38, color, t + q, ban && ban.em);
  if (!st) { drawSprite("guard", color, cx + ts * .78, by + ts * .02, .62); }
  if (crown && CROWN_TONE[crown]) drawCrown(cx, by - ts * (silk ? (st ? 2.25 : 1.84) : st ? 1.85 : 1.62), ts * .22, crown, t);
  if (st) {
    const bw = ts * 1.1, bh = ts * .12, bx = cx - bw / 2, byy = by - ts * (silk ? 1.84 : 1.42);
    ctx.fillStyle = "rgba(20,12,6,.9)"; ctx.fillRect(bx - 2, byy - 2, bw + 4, bh + 4);
    ctx.fillStyle = st.friendly ? "#47b04b" : "#d4402f"; ctx.fillRect(bx, byy, bw * Math.max(0, st.frac), bh);
    ctx.fillStyle = "rgba(255,255,255,.3)"; ctx.fillRect(bx, byy, bw * Math.max(0, st.frac), bh * .35);
    if (st.waves) { // reinforcement waves still in the garrison: one yellow bar each, grey once the wave has marched out
      const n = st.waves.total, gap = ts * .05, gw = (bw - gap * (n - 1)) / n, gh = ts * .09, gy = byy - gh - ts * .08;
      const cd = st.waves.cd; // waiting out the gap since the last wave: the waves still home show dim amber, not ready yellow
      for (let i = 0; i < n; i++) { const x0 = bx + i * (gw + gap), home = i < st.waves.left; ctx.fillStyle = "rgba(20,12,6,.9)"; ctx.fillRect(x0 - 1.5, gy - 1.5, gw + 3, gh + 3); ctx.fillStyle = home ? (cd ? "#8a6a1e" : "#e8b923") : "#4a463f"; ctx.fillRect(x0, gy, gw, gh); if (home && !cd) { ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.fillRect(x0, gy, gw, gh * .35); } }
      if (cd) { // the cooldown clock, just right of the bars: its face drains as the wait runs down and the hand sweeps; red when an emergency wave is waiting to rush out
        const r = ts * .17, ccx = bx + bw + r + ts * .07, ccy = gy + gh / 2, f = Math.max(0, Math.min(1, cd.rem / cd.of)), a0 = -Math.PI / 2, hand = a0 + (1 - f) * Math.PI * 2;
        ctx.fillStyle = "rgba(20,12,6,.9)"; ctx.beginPath(); ctx.arc(ccx, ccy, r + 2, 0, 7); ctx.fill();
        ctx.fillStyle = "#ece0c2"; ctx.beginPath(); ctx.arc(ccx, ccy, r, 0, 7); ctx.fill();
        ctx.fillStyle = cd.rush ? "#d4402f" : "#c9962a"; ctx.beginPath(); ctx.moveTo(ccx, ccy); ctx.arc(ccx, ccy, r, hand, a0 + Math.PI * 2); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "#3e2714"; ctx.lineWidth = Math.max(1, ts * .025); ctx.beginPath(); ctx.moveTo(ccx, ccy); ctx.lineTo(ccx + Math.cos(hand) * r * .9, ccy + Math.sin(hand) * r * .9); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(ccx - r * .35, ccy - r - 2); ctx.lineTo(ccx + r * .35, ccy - r - 2); ctx.stroke(); // the stopwatch's crown
      }
    }
  }
  }
  if (label) {
    ctx.font = `700 ${Math.round(ts * .28)}px Alegreya, Georgia, serif`;
    const tw = ctx.measureText(label).width + ts * (rel ? .45 : .2), ly = by + ts * .08;
    ctx.fillStyle = "#ecdcb4"; ctx.strokeStyle = "#3e2714"; ctx.lineWidth = ts * .03;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(cx - tw / 2, ly, tw, ts * .34, ts * .06) : ctx.rect(cx - tw / 2, ly, tw, ts * .34); ctx.fill(); ctx.stroke();
    let tx = cx - tw / 2 + ts * .1;
    if (rel) { ctx.fillStyle = rel === "ally" ? "#47b04b" : "#d4402f"; ctx.beginPath(); ctx.arc(tx + ts * .1, ly + ts * .17, ts * .09, 0, 7); ctx.fill(); tx += ts * .25; }
    ctx.fillStyle = "#3a2614"; ctx.textBaseline = "middle"; ctx.textAlign = "start"; ctx.fillText(label, tx, ly + ts * .18);
    if (badges && (badges.king || badges.gcock || badges.bronson || badges.traitor)) {
      const pills = [];
      if (badges.king) pills.push(["KING", "#f4c430", "#7a5208", "#3a2204"]);
      if (badges.gcock) pills.push(["GOLDEN COCK", "#2b1c08", "#d49b1a", "#ffd859"]);
      if (badges.bronson) pills.push(["BRONSON", "#a96428", "#5e3310", "#ffffff"]);
      if (badges.traitor) pills.push(["TRAITOR", "#c81e1e", "#5a0808", "#fff5f5"]);
      const fs = Math.max(9, Math.round(ts * .21)), ph = ts * .27, pad = ts * .1, gap = ts * .06, py = ly + ts * .38;
      ctx.font = `800 ${fs}px Alegreya, Georgia, serif`;
      const widths = pills.map(p => ctx.measureText(p[0]).width + pad * 2);
      const totalW = widths.reduce((a, b) => a + b, 0) + gap * (pills.length - 1);
      let px = cx - totalW / 2;
      pills.forEach(([txt, bg, bd, fg], i) => {
        const pw = widths[i];
        ctx.fillStyle = bg; ctx.strokeStyle = bd; ctx.lineWidth = Math.max(1, ts * .025);
        ctx.beginPath(); ctx.roundRect ? ctx.roundRect(px, py, pw, ph, ts * .05) : ctx.rect(px, py, pw, ph); ctx.fill(); ctx.stroke();
        ctx.fillStyle = fg; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(txt, px + pw / 2, py + ph * .54);
        px += pw + gap;
      });
      ctx.textAlign = "start";
    }
  }
}
// Traps as pixel sprites in the same style as the soldiers: each is a small grid of palette letters, outlined and scaled up with hard edges
const TRAP_PAL = { k: "#3a2614", d: "#6b4a2a", s: "#d7dde2", S: "#8d949b", r: "#c9a46a", R: "#8a6a3a", w: "#8a5a2b", W: "#5a3a1e", b: "#2a2a2e", B: "#5c5c64", f: "#ff8a3a", y: "#ffd34d", a: "#dcc287", A: "#b09356", g: "#e2b33c", G: "#7a5a10" };
const TRAP_PX = {
  spike: ["................", "....s...s...s...", "...sS..sS..sS...", "...sS..sS..sS...", "..dsSddsSddsSd..", ".dkkkkkkkkkkkkd.", "dkkkkkkkkkkkkkkd", "dkkkkkkkkkkkkkkd", ".dkkkkkkkkkkkkd.", "..dddddddddddd.."],
  snare: ["..........WW....", "..........Ww....", "..........Ww....", "....rrrrrrRw....", "..rR......rW....", ".r..........r...", ".r..........r...", "..rR......Rr....", "....rrrrrr......", "................"],
  blade: ["...s....s....s..", "..sS...sS...sS..", "..sS...sS...sS..", ".WsSWWWsSWWWsSW.", ".wwwwwwwwwwwwww.", ".wkwwwwkwwwwkww.", ".wwwwwwwwwwwwww.", ".WWWWWWWWWWWWWW.", "................", "................"],
  bomb:  ["..........yf....", ".........fRy....", "........R.......", ".......R........", ".....bbbbb......", "....bBBbbbb.....", "...bBbbbbbbb....", "...bbbbbbbbb....", "...bbbbbbbbb....", "....bbbbbbb.....", ".....bbbbb......"],
  sand:  ["................", "....aaaaaaaa....", "..aaaAAAAAAaaa..", ".aaAAAkkkkAAAaa.", ".aaAAkkkkkkAAaa.", ".aaAAAkkkkAAAaa.", "..aaaAAAAAAaaa..", "....aaaaaaaa....", "................", "................"],
  bell:  [".......G........", "......gGg.......", ".....ggggg......", "....gyggggg.....", "....gyggggg.....", "....gyggggg.....", "...gggggggGg....", "..GGGGGGGGGGG...", ".......G........", "......GGG......."],
};
const TRAP_CV = {};
function trapPixels(type) {
  if (TRAP_CV[type]) return TRAP_CV[type];
  const rows = TRAP_PX[type] || TRAP_PX.bell, W = 16, H = rows.length + 2, g = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => { const ch = (rows[y - 1] || "")[x]; return ch && ch !== "." ? TRAP_PAL[ch] : null; }));
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const cx = cv.getContext("2d");
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = g[y][x] || (((g[y - 1] && g[y - 1][x]) || (g[y + 1] && g[y + 1][x]) || g[y][x - 1] || g[y][x + 1]) ? "#1e140c" : null);
    if (c) { cx.fillStyle = c; cx.fillRect(x, y, 1, 1); }
  }
  return (TRAP_CV[type] = cv);
}
function drawTrap(c, type, x, y, s) {
  if (type === "tower") {
    c.fillStyle = "#bdb7a9"; c.fillRect(x - s * .2, y - s * .18, s * .4, s * .38); c.fillRect(x - s * .26, y - s * .3, s * .52, s * .12); c.fillStyle = "#6f6a5f"; [-.2, 0, .2].forEach(dx => c.fillRect(x + dx * s - s * .04, y - s * .36, s * .08, s * .08)); c.fillRect(x - s * .03, y - s * .06, s * .06, s * .16);
    return;
  }
  const px = trapPixels(type), k = s * .7 / px.width, w = px.width * k, h = px.height * k, sm = c.imageSmoothingEnabled;
  c.imageSmoothingEnabled = false; c.drawImage(px, x - w / 2, y - h / 2 + s * .04, w, h); c.imageSmoothingEnabled = sm;
}
function drawSprite(key, color, cx, by, scale, o) {
  const s = spr(key, color, o && o.pose), px = ts * scale / SH, h0 = s.height * px * (SPECS[key] && SPECS[key].tower ? .8 : 1), w = s.width * px; o = o || {}; // pixels the size a soldier's are, so a tall tower stands taller (towers drawn 20% shorter)
  ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.beginPath(); ctx.ellipse(cx, by - ts * .02, w * .32, ts * .09, 0, 0, 7); ctx.fill();
  const h = h0 * (o.sq || 1), x = cx + (o.dx || 0), y = by + (o.dy || 0);
  ctx.imageSmoothingEnabled = false;
  const put = () => { if (o.flip) { ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1); ctx.drawImage(s, -w / 2, y - h, w, h); ctx.restore(); } else ctx.drawImage(s, x - w / 2, y - h, w, h); };
  if (o.aura) glow(x, y - h * .45, w * .65, h * .55, o.aura, .45);
  put();
  ctx.imageSmoothingEnabled = true;
  return y - h + ts * .12; // top of the figure (sprite has headroom for hats)
}
function hpBar(cx, top, frac, friendly) {
  const w = ts * .62, h = ts * .09, x = cx - w / 2, y = top - h - ts * .04;
  ctx.fillStyle = "rgba(20,12,6,.9)"; ctx.fillRect(x - 1.5, y - 1.5, w + 3, h + 3);
  ctx.fillStyle = friendly ? "#47b04b" : "#d4402f"; ctx.fillRect(x, y, w * frac, h);
  ctx.fillStyle = "rgba(255,255,255,.3)"; ctx.fillRect(x, y, w * frac, h * .35);
  return y;
}
function nameTag(cx, y, text, color, lvl) {
  if (!text) return;
  ctx.font = `700 ${Math.round(ts * .2)}px Alegreya, Georgia, serif`;
  const w = ctx.measureText(text).width + ts * .26, h = ts * .26, x = cx - w / 2, yy = y - h - ts * .03;
  ctx.fillStyle = "rgba(30,20,12,.82)"; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, yy, w, h, h / 2) : ctx.rect(x, yy, w, h); ctx.fill();
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x + h * .5, yy + h / 2, h * .22, 0, 7); ctx.fill();
  ctx.fillStyle = "#ecdcb4"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, cx + h * .18, yy + h / 2 + 1); ctx.textAlign = "start";
  if (lvl) { // gold level badge on the left end of the tag
    const br = h * .62, bx = x - br * .25, by2 = yy + h / 2;
    ctx.fillStyle = "#e2b33c"; ctx.beginPath(); ctx.arc(bx, by2, br, 0, 7); ctx.fill(); ctx.strokeStyle = "#3e2714"; ctx.lineWidth = Math.max(1, ts * .03); ctx.stroke();
    ctx.fillStyle = "#3e2714"; ctx.font = `800 ${Math.round(ts * (lvl > 9 ? .17 : .21))}px Alegreya, Georgia, serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(String(lvl), bx, by2 + 1); ctx.textAlign = "start";
  }
}
function drawRapierBeam(cx, by, t) {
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
function drawRapierBadge(cx, ry, t) {
  const y = ry + Math.sin(t * 4.2) * ts * .06, rr = ts * .28;
  ctx.save();
  ctx.fillStyle = "rgba(255, 211, 77, .28)"; ctx.beginPath(); ctx.arc(cx, y, rr * 1.32, 0, 7); ctx.fill();
  ctx.fillStyle = "rgba(38, 22, 4, .88)"; ctx.strokeStyle = "#ffd34d"; ctx.lineWidth = Math.max(1.5, ts * .045);
  ctx.beginPath(); ctx.arc(cx, y, rr, 0, 7); ctx.fill(); ctx.stroke();
  const im = typeof ITEM_ART !== "undefined" && ITEM_ART.rapier;
  if (im && im.complete && im.naturalWidth > 0) {
    ctx.beginPath(); ctx.arc(cx, y, rr * .9, 0, 7); ctx.clip();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(im, cx - rr * .92, y - rr * .92, rr * 1.84, rr * 1.84);
  } else {
    ctx.strokeStyle = "#ffe484"; ctx.lineWidth = Math.max(1.5, ts * .06);
    ctx.beginPath(); ctx.moveTo(cx - rr * .45, y + rr * .45); ctx.lineTo(cx + rr * .45, y - rr * .45); ctx.stroke();
  }
  ctx.restore();
}
function drawGroundRapier(px, py, t) {
  const pulse = .5 + .5 * Math.sin(t * 6);
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const g = ctx.createRadialGradient(px, py, 0, px, py, ts * (.55 + .2 * pulse));
  g.addColorStop(0, "rgba(255,220,90,.75)"); g.addColorStop(1, "rgba(255,200,60,0)");
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, ts * .75, 0, 7); ctx.fill();
  ctx.restore();
  drawRapierBadge(px, py - ts * .12, t);
}
function drawStoneRapier(px, py, t, prog = 0, releasedAge = -1, ascend = false) {
  const p = Math.max(0, Math.min(1, prog));
  const pulse = .5 + .5 * Math.sin(t * (3.5 + p * 4));
  const cleftY = py - ts * .05;
  const released = releasedAge >= 0;
  const relDur = ascend ? 2.0 : 1.1;
  const relFade = released ? Math.max(0, 1 - releasedAge / relDur) : 1;
  ctx.save();
  // Ground aura and rising golden shaft as the 30s hill timer progresses (or heavenward beam on ascension)
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const glowR = ts * (released && ascend ? (.95 + releasedAge * .9) : (.52 + .32 * p + .12 * pulse));
  const g = ctx.createRadialGradient(px, py + ts * .02, 0, px, py + ts * .02, glowR);
  g.addColorStop(0, `rgba(255,236,145,${(released && ascend ? .92 : (.28 + .46 * p)) * relFade})`);
  g.addColorStop(1, "rgba(255,200,60,0)");
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py + ts * .02, glowR, 0, 7); ctx.fill();
  if (released && ascend) {
    // Towering golden-white beam of light shooting into the heavens
    const rise = Math.min(1, releasedAge / .16);
    const fade = Math.max(0, 1 - Math.max(0, releasedAge - .25) / 1.75);
    const beamH = ts * (2.5 + rise * 12.5);
    const outerW = ts * (.48 * (.4 + .6 * fade));
    const innerW = ts * (.18 * fade);
    const og = ctx.createLinearGradient(px, cleftY, px, cleftY - beamH);
    og.addColorStop(0, `rgba(255,230,110,${.85 * fade})`);
    og.addColorStop(.55, `rgba(255,242,170,${.55 * fade})`);
    og.addColorStop(1, "rgba(255,248,210,0)");
    ctx.fillStyle = og;
    ctx.beginPath();
    ctx.moveTo(px - outerW, cleftY + ts * .04); ctx.lineTo(px + outerW, cleftY + ts * .04);
    ctx.lineTo(px + outerW * .72, cleftY - beamH); ctx.lineTo(px - outerW * .72, cleftY - beamH);
    ctx.closePath(); ctx.fill();
    const ig = ctx.createLinearGradient(px, cleftY, px, cleftY - beamH);
    ig.addColorStop(0, `rgba(255,255,245,${.98 * fade})`);
    ig.addColorStop(.7, `rgba(255,252,220,${.68 * fade})`);
    ig.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = ig;
    ctx.beginPath();
    ctx.moveTo(px - innerW, cleftY + ts * .02); ctx.lineTo(px + innerW, cleftY + ts * .02);
    ctx.lineTo(px + innerW * .55, cleftY - beamH); ctx.lineTo(px - innerW * .55, cleftY - beamH);
    ctx.closePath(); ctx.fill();
    // Expanding shockwave ring at the stone base
    if (releasedAge < .75) {
      const k = releasedAge / .75;
      ctx.strokeStyle = `rgba(255,238,150,${(1 - k) * .9})`;
      ctx.lineWidth = ts * (.09 * (1 - k * .6));
      ctx.beginPath(); ctx.ellipse(px, py + ts * .05, ts * (.35 + k * 1.45), ts * (.18 + k * .72), 0, 0, 7); ctx.stroke();
    }
    // Upward-shooting golden sparks
    for (let m = 0; m < 8; m++) {
      const f = Math.min(1, releasedAge * (.9 + (m % 3) * .25) + m * .04);
      const sx = px + Math.sin(m * 2.4 + releasedAge * 5) * ts * (.28 * (1 - f * .4));
      const sy = cleftY - f * ts * (5.5 + (m % 4) * 1.2);
      ctx.fillStyle = `rgba(255,248,195,${Math.max(0, 1 - f) * fade})`;
      ctx.beginPath(); ctx.arc(sx, sy, ts * .045, 0, 7); ctx.fill();
    }
  } else if ((!released && p > .12) || (released && releasedAge < .9)) {
    const beamA = released ? Math.max(0, 1 - releasedAge / .9) * .72 : Math.min(.55, (p - .12) * .62) * (.82 + .18 * pulse);
    const beamH = ts * (released ? 2.4 + releasedAge * 1.4 : 1.0 + p * 1.55);
    const beamW = ts * (released ? .28 + releasedAge * .35 : .14 + p * .16);
    const bg = ctx.createLinearGradient(px, cleftY, px, cleftY - beamH);
    bg.addColorStop(0, `rgba(255,235,140,${beamA})`);
    bg.addColorStop(1, "rgba(255,215,80,0)");
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(px - beamW, cleftY); ctx.lineTo(px + beamW, cleftY);
    ctx.lineTo(px + beamW * .45, cleftY - beamH); ctx.lineTo(px - beamW * .45, cleftY - beamH);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // Ground shadow under the stone pedestal
  ctx.fillStyle = "rgba(18,12,8,.42)";
  ctx.beginPath(); ctx.ellipse(px, py + ts * .17, ts * .42, ts * .16, 0, 0, 7); ctx.fill();
  // Back upper rim of the boulder (behind the emerging blade)
  ctx.fillStyle = "#5c5952";
  ctx.beginPath();
  ctx.moveTo(px - ts * .36, py + ts * .12);
  ctx.lineTo(px - ts * .31, py - ts * .08);
  ctx.lineTo(px - ts * .12, py - ts * .16);
  ctx.lineTo(px + ts * .14, py - ts * .15);
  ctx.lineTo(px + ts * .32, py - ts * .06);
  ctx.lineTo(px + ts * .36, py + ts * .12);
  ctx.closePath(); ctx.fill();
  // The Divine Rapier rising vertically out of the stone cleft (or rocketing skyward on ascension)
  const drawBlade = !released || (ascend && releasedAge < 1.15);
  if (drawBlade) {
    const hover = !released && p > .35 ? Math.sin(t * 5.2) * ts * .025 * p : 0;
    const rocket = released && ascend ? (releasedAge * releasedAge) * ts * 9.5 + releasedAge * ts * 1.2 : 0;
    const lift = (released ? 1 : p) * ts * .68 + hover + rocket;
    const tipY = cleftY + ts * .56 - lift;
    const guardY = tipY - ts * .72;
    const pommelY = guardY - ts * .24;
    ctx.save();
    if (released && ascend) ctx.globalAlpha = Math.max(0, 1 - Math.max(0, releasedAge - .6) / .55);
    ctx.beginPath();
    ctx.rect(px - ts * .6, pommelY - ts * .35, ts * 1.2, (cleftY + ts * .03) - (pommelY - ts * .35));
    ctx.clip();
    // Blade: tapered golden-ivory steel with bright ridge
    ctx.fillStyle = released && ascend ? "#fff3b0" : "#d9a226";
    ctx.beginPath();
    ctx.moveTo(px, tipY);
    ctx.lineTo(px - ts * .075, tipY - ts * .14);
    ctx.lineTo(px - ts * .085, guardY);
    ctx.lineTo(px + ts * .085, guardY);
    ctx.lineTo(px + ts * .075, tipY - ts * .14);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#fff9df";
    ctx.beginPath();
    ctx.moveTo(px, tipY - ts * .04);
    ctx.lineTo(px - ts * .032, guardY + ts * .02);
    ctx.lineTo(px + ts * .032, guardY + ts * .02);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#6e4306"; ctx.lineWidth = Math.max(1, ts * .022); ctx.stroke();
    // Ornate curved crossguard
    ctx.fillStyle = "#ffd24a"; ctx.strokeStyle = "#6e4306"; ctx.lineWidth = Math.max(1.1, ts * .026);
    ctx.beginPath();
    ctx.moveTo(px - ts * .24, guardY - ts * .05);
    ctx.quadraticCurveTo(px, guardY + ts * .09, px + ts * .24, guardY - ts * .05);
    ctx.lineTo(px + ts * .19, guardY - ts * .11);
    ctx.quadraticCurveTo(px, guardY + ts * .01, px - ts * .19, guardY - ts * .11);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Grip & glowing golden pommel
    ctx.fillStyle = "#4d2a12";
    ctx.fillRect(px - ts * .04, pommelY + ts * .03, ts * .08, guardY - pommelY - ts * .04);
    ctx.fillStyle = "#ffd24a"; ctx.strokeStyle = "#6e4306";
    ctx.beginPath(); ctx.arc(px, pommelY, ts * .07, 0, 7); ctx.fill(); ctx.stroke();
    // Ruby/amber gem at crossguard centre
    ctx.fillStyle = "#ff6d2e";
    ctx.beginPath(); ctx.arc(px, guardY - ts * .02, ts * .042, 0, 7); ctx.fill();
    ctx.restore();
  }
  // Foreground face of the boulder overlapping the blade cleft
  ctx.fillStyle = "#7c7870";
  ctx.beginPath();
  ctx.moveTo(px - ts * .38, py + ts * .14);
  ctx.lineTo(px - ts * .32, py - ts * .03);
  ctx.lineTo(px - ts * .11, cleftY - ts * .01);
  ctx.lineTo(px, cleftY + ts * .04);
  ctx.lineTo(px + ts * .12, cleftY - ts * .01);
  ctx.lineTo(px + ts * .32, py - ts * .02);
  ctx.lineTo(px + ts * .38, py + ts * .14);
  ctx.quadraticCurveTo(px, py + ts * .22, px - ts * .38, py + ts * .14);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#322f2b"; ctx.lineWidth = Math.max(1.2, ts * .03); ctx.stroke();
  // Chiseled highlight facet
  ctx.fillStyle = "rgba(235,230,218,.24)";
  ctx.beginPath();
  ctx.moveTo(px - ts * .28, py + ts * .04);
  ctx.lineTo(px - ts * .11, cleftY);
  ctx.lineTo(px - ts * .05, py + ts * .11);
  ctx.closePath(); ctx.fill();
  // Glowing golden fissure in the stone cleft
  const crackA = (released ? relFade : (.25 + .75 * p)) * (.75 + .25 * pulse);
  ctx.strokeStyle = `rgba(255,224,102,${crackA})`;
  ctx.lineWidth = Math.max(1.2, ts * (.028 + .022 * p));
  ctx.beginPath();
  ctx.moveTo(px - ts * .11, cleftY);
  ctx.lineTo(px, cleftY + ts * .05);
  ctx.lineTo(px + ts * .11, cleftY);
  ctx.stroke();
  // Rising golden motes while the timer progresses
  if (!released && p > .05) {
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    const motes = 3 + Math.floor(p * 4);
    for (let m = 0; m < motes; m++) {
      const f = ((t * (.75 + p * .6) + m * .27) % 1);
      const mx = px + Math.sin(t * 2.5 + m * 2.1) * ts * (.12 + .1 * p);
      const my = cleftY - f * ts * (.65 + .7 * p);
      ctx.fillStyle = `rgba(255,234,130,${(1 - f) * (.5 + .45 * p)})`;
      ctx.beginPath(); ctx.arc(mx, my, ts * (.028 + .018 * p), 0, 7); ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}
function drawFigure(key, color, r, q, isChamp, frac, friendly, t, extra) {
  const cx = (q + .5) * ts, by = (r + .95) * ts;
  const hasRap = isChamp && extra && extra.items && extra.items.includes("rapier");
  if (hasRap) drawRapierBeam(cx, by, t);
  if (isChamp) {
    glow(cx, by - ts * .5, ts * 1.0, ts * 1.05, color, .8 + Math.sin(t * 3 + q) * .12);
    ctx.strokeStyle = color; ctx.lineWidth = ts * .06; ctx.beginPath(); ctx.ellipse(cx, by - ts * .05, ts * .36, ts * .13, 0, 0, 7); ctx.stroke();
  }
  if (extra && extra.ring) { ctx.strokeStyle = "#ffe082"; ctx.lineWidth = ts * .06; ctx.beginPath(); ctx.ellipse(cx, by - ts * .05, ts * .42, ts * .16, 0, 0, 7); ctx.stroke(); }
  const fx = isChamp && extra && extra.items && extra.items.length ? extra.items : null;
  if (fx) { drawHeroAuras(ctx, cx, by, ts, t, fx, q); drawHeroOrbs(ctx, cx, by, ts, t, fx, q, true); }
  const top = drawSprite(key, color, cx, by, isChamp ? 1.15 : .95, isChamp ? { aura: color } : undefined);
  if (fx) drawHeroOrbs(ctx, cx, by, ts, t, fx, q, false);
  const y = hpBar(cx, top, frac, friendly);
  if (extra && extra.name) nameTag(cx, y - ts * .02, extra.name, color, isChamp ? extra.lvl : null);
  if (hasRap) drawRapierBadge(cx, y - ts * (extra && extra.name ? .56 : .34), t);
  if (extra && extra.lvl && !(isChamp && extra.name)) {
    const bx = cx + ts * .43, byy = y + ts * .045;
    ctx.fillStyle = "#ecdcb4"; ctx.beginPath(); ctx.arc(bx, byy, ts * .13, 0, 7); ctx.fill(); ctx.strokeStyle = "#3e2714"; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = "#3e2714"; ctx.font = `700 ${Math.round(ts * .2)}px Alegreya, Georgia, serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(extra.lvl, bx, byy + 1); ctx.textAlign = "start";
  }
}

function arrow(x1, y1, x2, y2, color, w, alpha, t) {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, ex = x2 - ux * ts * .7, ey = y2 - uy * ts * .7;
  const mx = (x1 + ex) / 2 - uy * L * .12, my = (y1 + ey) / 2 + ux * L * .12;
  ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = "round";
  ctx.setLineDash([ts * .3, ts * .2]); ctx.lineDashOffset = -t * ts * .8;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke(); ctx.setLineDash([]);
  const ax = ex - mx, ay = ey - my, AL = Math.hypot(ax, ay) || 1, bx = ax / AL, by = ay / AL;
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(ex + bx * w * 2.2, ey + by * w * 2.2); ctx.lineTo(ex - by * w * 1.8, ey + bx * w * 1.8); ctx.lineTo(ex + by * w * 1.8, ey - bx * w * 1.8); ctx.fill();
  ctx.restore();
}
// zones v1: a dashed, moving line along a route (tile coordinates [x, y]), with an arrowhead at the end, or a ring where it holds
function routeLine(pts, color, t, hold, alpha = .9, thin = 1) {
  if (pts.length < 2) return; const P2 = pts.map(([x, y]) => [x * ts, y * ts]), w = ts * .09 * thin;
  ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.globalAlpha = alpha;
  // a rounded path: straight to the first corner's midpoint, a curve round each corner, straight on to the end
  const path = () => { ctx.beginPath(); ctx.moveTo(...P2[0]); for (let i = 1; i < P2.length - 1; i++) { const [x, y] = P2[i], [nx, ny] = P2[i + 1]; ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2); } ctx.lineTo(...P2[P2.length - 1]); };
  ctx.strokeStyle = "rgba(20,12,6,.75)"; ctx.lineWidth = w * 2; path(); ctx.stroke(); // a dark backing so the route reads on grass
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.setLineDash([ts * .3, ts * .2]); ctx.lineDashOffset = -t * ts * .8; path(); ctx.stroke(); ctx.setLineDash([]);
  const [ex, ey] = P2[P2.length - 1], [px, py] = P2.length > 2 ? [(P2[P2.length - 2][0] + ex) / 2, (P2[P2.length - 2][1] + ey) / 2] : P2[P2.length - 2], L = Math.hypot(ex - px, ey - py) || 1, bx = (ex - px) / L, by = (ey - py) / L;
  ctx.fillStyle = color; ctx.beginPath();
  if (hold) { ctx.arc(ex, ey, ts * .22, 0, 7); ctx.strokeStyle = "rgba(20,12,6,.75)"; ctx.lineWidth = w * 2; ctx.stroke(); ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke(); }
  else { ctx.moveTo(ex + bx * w * 2.2, ey + by * w * 2.2); ctx.lineTo(ex - by * w * 1.9, ey + bx * w * 1.9); ctx.lineTo(ex + by * w * 1.9, ey - bx * w * 1.9); ctx.fill(); }
  ctx.restore();
}
// zones v1: the Front's route from my deploy field, as the battle walks it: straight along the flank to a lord beside me, otherwise out
// through my gate and in through the target's gate (or to the hill). The Guard stays home.
let _zrTGKey = "", _zrTG = null;
function drawZoneRoutes(t) {
  const j = myJobs(), st = S.strategy || {}, mid = N / 2, cpt = rc => [rc[1] + .5, rc[0] + .5];
  const allCastles = [CASTLE, ...RIVALS.map(r => r.pos)];
  const mapId = typeof CURRENT_MAP_ID !== "undefined" ? CURRENT_MAP_ID : "classic";
  const tgKey = mapId + "|" + N + "|" + allCastles.map(c => c[0] + "," + c[1]).join(";");
  if (tgKey !== _zrTGKey) { _zrTGKey = tgKey; _zrTG = treeGeom(allCastles.length, N, allCastles, mapId); }
  const TG = _zrTG, gr = TG.clumps.length ? Math.max(CTR_R + .8, Math.min(...TG.clumps.map(c => Math.hypot(c.x - TG.cc, c.y - TG.cc) - c.r)) - RING_GAP) : null;
  const gate = rc => { const [x, y] = cpt(rc), dx = mid - x, dy = mid - y, L = Math.hypot(dx, dy) || 1, k = gr != null ? Math.max(0, L - gr) : Math.min(GATE_OUT, L * .6); return [x + dx / L * k, y + dy / L * k]; };
  const allyIds = new Set([
    ...(typeof carriedPartners === "function" ? carriedPartners() : []),
    ...(typeof livePactPartners === "function" ? livePactPartners() : []),
    ...((S.lists && S.lists.ally) || []),
  ]);
  const seats = [{ id: "me", pos: CASTLE }, ...RIVALS.map(r => ({ id: r.id, pos: r.pos }))].sort((a, b) => Math.atan2(a.pos[0] + .5 - mid, a.pos[1] + .5 - mid) - Math.atan2(b.pos[0] + .5 - mid, b.pos[1] + .5 - mid));
  const flankOf = (fromId, targetId) => {
    const m = seats.length; if (m < 4) return null;
    const i0 = seats.findIndex(s => s.id === fromId), i1 = seats.findIndex(s => s.id === targetId); if (i0 < 0 || i1 < 0) return null;
    if ((i0 + 1) % m === i1 || (i0 - 1 + m) % m === i1) return []; // direct neighbour on the ring
    const c0 = cpt(seats[i0].pos), c1 = cpt(seats[i1].pos), g0 = gate(seats[i0].pos), g1 = gate(seats[i1].pos);
    const viaCtr = Math.hypot(c0[0] - g0[0], c0[1] - g0[1]) + Math.hypot(g0[0] - g1[0], g0[1] - g1[1]) + Math.hypot(g1[0] - c1[0], g1[1] - c1[1]);
    let best = null, bestLen = viaCtr - .25;
    for (const step of [1, -1]) {
      const mids = [];
      for (let k = 1; k <= 2; k++) { const idx2 = (i0 + step * k + m) % m; if (idx2 === i1) break; mids.push(seats[idx2]); }
      if (!mids.length || (i0 + step * (mids.length + 1) + m) % m !== i1) continue;
      if (!mids.every(s => allyIds.has(s.id))) continue;
      const pts = mids.map(s => { const p = cpt(s.pos); return [mid + (p[0] - mid) * .78, mid + (p[1] - mid) * .78]; });
      let len = Math.hypot(c0[0] - pts[0][0], c0[1] - pts[0][1]) + Math.hypot(pts[pts.length - 1][0] - c1[0], pts[pts.length - 1][1] - c1[1]);
      for (let k = 0; k < pts.length - 1; k++) len += Math.hypot(pts[k][0] - pts[k + 1][0], pts[k][1] - pts[k + 1][1]);
      if (len < bestLen) { bestLen = len; best = pts; }
    }
    return best;
  };
  const zc = z => { const tl = [...zoneSet].map(k => k.split(",").map(Number)).filter(([r, q]) => myZone(r, q) === z); if (!tl.length) return null; return [tl.reduce((s, a) => s + a[1], 0) / tl.length + .5, tl.reduce((s, a) => s + a[0], 0) / tl.length + .5]; };
  const used = z => j[z] > 0 || j.hero === z || (S.garrison || []).some((w, i) => waveOpen(i));
  if (used("front")) { const from = zc("front"), me = gate(CASTLE), hs = S.lists.hostile || [], bs = myBeside();
    const isTwoSides = mapId === "twosides" && TG.lanes;
    const myLane = isTwoSides ? (st.lane && ["top", "mid", "bot"].includes(st.lane) ? st.lane : (CASTLE[0] + .5 < TG.lanes.divTopY ? "top" : CASTLE[0] + .5 > TG.lanes.divBotY ? "bot" : "mid")) : null;
    const laneY = isTwoSides ? (myLane === "top" ? TG.lanes.topY : myLane === "bot" ? TG.lanes.botY : TG.lanes.midY) : mid;
    const myOnWest = CASTLE[1] + .5 < mid;
    const myLaneX = myOnWest ? 4.5 : N - 4.5, oppLaneX = myOnWest ? N - 4.5 : 4.5;
    const hills = TG && Array.isArray(TG.hills) && TG.hills.length ? TG.hills : null;
    const myHill = hills ? hills.reduce((best, h) => {
      const dH = Math.hypot(h.x - (CASTLE[1] + .5), h.y - (CASTLE[0] + .5));
      const dB = Math.hypot(best.x - (CASTLE[1] + .5), best.y - (CASTLE[0] + .5));
      return dH < dB ? h : best;
    }) : null;
    const hillPt = myHill ? [myHill.x, myHill.y] : [mid, mid];
    const legTo = (prevId, prevPt, nextId, first) => {
      const alpha = first ? 1 : .45, lw = first ? 1 : .7;
      if (isTwoSides) {
        if (nextId === "@hill") {
          const pts = first ? [from, [myLaneX, laneY], [mid, laneY], [mid, mid]] : [prevPt, [mid, mid]];
          routeLine(pts, ZONE_COL.front, t, true, alpha, lw);
          return [mid, mid];
        }
        const r = RIVALS.find(x => x.id === nextId); if (!r) return null;
        const c = cpt(r.pos), tgtOnWest = c[0] < mid;
        if (first) {
          const pts = tgtOnWest === myOnWest
            ? [from, [myLaneX, laneY], c]
            : [from, [myLaneX, laneY], [oppLaneX, laneY], c];
          routeLine(pts, ZONE_COL.front, t, false, alpha, lw);
        } else {
          routeLine([prevPt, c], ZONE_COL.front, t, false, alpha, lw);
        }
        return c;
      }
      if (nextId === "@hill") {
        routeLine(first ? [from, me, hillPt] : [prevPt, gate(RIVALS.find(x => x.id === prevId)?.pos || CASTLE), hillPt], ZONE_COL.front, t, true, alpha, lw);
        return hillPt;
      }
      const r = RIVALS.find(x => x.id === nextId); if (!r) return null;
      const c = cpt(r.pos), g = gate(r.pos);
      if (first) {
        const fl = !bs.includes(r) ? flankOf("me", r.id) : null;
        routeLine(bs.includes(r) || (fl && !fl.length) ? [from, c] : fl ? [from, ...fl, c] : Math.hypot(me[0] - g[0], me[1] - g[1]) < 1 ? [from, me, c] : [from, me, g, c], ZONE_COL.front, t, false, alpha, lw);
      } else if (prevId === "@hill") {
        routeLine([hillPt, g, c], ZONE_COL.front, t, false, alpha, lw);
      } else {
        const prevR = RIVALS.find(x => x.id === prevId);
        const fl2 = prevR ? flankOf(prevR.id, r.id) : null;
        routeLine(fl2 ? [prevPt, ...fl2, c] : [prevPt, gate(prevR.pos), g, c], ZONE_COL.front, t, false, alpha, lw);
      }
      return c;
    };
    let prevId = null, prevPt = from;
    hs.forEach((id, idx2) => {
      const pt = legTo(prevId, prevPt, id, idx2 === 0);
      if (pt) { prevId = id; prevPt = pt; }
    });
  }
}
function drawOrderArrows(t) {
  drawZoneRoutes(t); return;
  const [zx, zy] = zoneCentre(), tgt = id => RIVALS.find(r => r.id === id), hd = S.strategy ? S.strategy.heading : "near";
  // where the army heads: their hero or their castle, per the Strategy tab
  const aim = r => { if (hd === "hero") { const h = RARMY.find(u => u.rid === r.id && u.champ); if (h) return [(h.c + .5) * ts, (h.r + .5) * ts]; } return [(r.pos[1] + .5) * ts, (r.pos[0] + .3) * ts]; };
  if (hd === "centre") { const cx = (CENTRE + .5) * ts; arrow(zx, zy, cx, cx, MY_COLOR, ts * .12, .9, t); return; }
  const order = previewOrder().map(tgt).filter(Boolean);
  if (order[0]) { const [ax, ay] = aim(order[0]);
    Object.entries(S.place).forEach(([k, ref]) => { if (!(findUnit(ref) || ref === "champ") || S.uorders[ref]) return; const [rr, qq] = k.split(",").map(Number); arrow((qq + .5) * ts, (rr + .5) * ts, ax, ay, MY_COLOR, ts * .035, .28, t); }); }
  order.slice(0, 2).forEach((r, i) => { const [ax, ay] = aim(r); arrow(zx, zy, ax, ay, MY_COLOR, ts * (i ? .07 : .12), i ? .45 : .9, t); });
  Object.entries(S.uorders).forEach(([ref, o]) => { const r = tgt(o), k = placedAt(ref); if (!r || !k) return; const [rr, qq] = k.split(",").map(Number);
    arrow((qq + .5) * ts, (rr + .5) * ts, (r.pos[1] + .5) * ts, (r.pos[0] + .3) * ts, "#ffe082", ts * .06, .8, t); });
}

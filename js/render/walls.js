// One pixel grid for every direction, at the same scale as trees and soldiers.
// A diagonal spans two rows. Its posts, planks and mortar joints stay upright.
const WALL_EDGE = [38, 24, 12, 200];
function wallSprite(tier, dir) {
  const diagonal = dir === "se" || dir === "sw";
  return terrainSprite(`wall${tier}${dir}`, 16, diagonal ? 32 : 16, (px, rect) => {
    if (dir === "v") {
      // A view down the top of the wall. The front face belongs to the end post.
      if (tier === 3) {
        rect(5, 0, 6, 16, "#a19a89");
        for (let y = 0; y < 16; y += 4) {
          rect(5, y, 6, 1, "#766e62");
          rect(6, y + 1, 4, 1, "#c6beab");
          for (const x of [5, 9]) {
            rect(x, y + 1, 2, 3, "#847d72");
            rect(x, y + 1, 2, 2, "#ded7c3");
          }
        }
      } else {
        const w = tier === 1 ? 4 : 6, x = 8 - w / 2;
        rect(x, 0, w, 16, "#694322");
        for (let y = 0; y < 16; y += 4) {
          rect(x, y, w - 1, 3, "#a36d3b"); rect(x, y, 1, 3, "#ca9356");
          if (tier === 1) px(x + 1, y + 1, "#e7b876");
        }
      }
      return;
    }
    const post = dir === "post" || dir === "tower";
    const X = i => dir === "sw" ? 15 - i : i;
    // Centre the solid span on y = x (mirrored for SW). The stone pixels run
    // from y - 10 to y + 4, the timbers from y - 8 to y + 4.
    const Y = i => diagonal ? i + (tier === 3 ? 11 : tier === 2 ? 10 : 8) : 8;
    if (tier === 1) {
      for (let i = post ? 4 : 0; i < (post ? 12 : 16); i += 4) {
        const x = X(i + 1), y = Y(i + 1), top = y - (i % 8 ? 4 : 3);
        rect(x - 1, top, 3, y + 5 - top, "#8a5e36");
        rect(x - 1, top, 1, y + 5 - top, "#b07945");
        rect(x + 1, top, 1, y + 5 - top, "#5a391d");
        px(x, top - 1, "#cc995d"); px(x, top - 2, "#8a5e36");
        rect(x - 1, y + 1, 3, 1, "#4a2f17");
      }
      return;
    }
    for (let i = post ? 3 : 0; i < (post ? 13 : 16); i++) {
      const x = X(i), y = Y(i);
      if (tier === 2) {
        if (diagonal) {
          // The tops of the planks sit behind the vertical wooden face.
          rect(x, y - 8, 1, 4, i % 4 === 3 ? "#774722" : "#b4793d");
          px(x, y - 8, "#e4b56e"); px(x, y - 5, "#633d24");
        }
        // Planks over a continuous stone footing.
        rect(x, y - 4, 1, 6, ["#bd8748", "#9d6938", "#996336", "#704622"][i % 4]);
        px(x, y - 4, "#daa465"); px(x, y + 1, "#56371e");
        px(x, y + 2, "#c6bfaf"); px(x, y + 3, i % 5 ? "#938c7d" : "#726a5e");
        px(x, y + 4, "#655e53");
      } else {
        if (diagonal) {
          // A pair of staggered courses below a projecting coping.
          rect(x, y - 2, 1, 7, "#766e62");
          const light = dir === "se";
          for (let row = 0; row < 2; row++) {
            if ((i + row * 4) % 8 !== 6) rect(x, y - 1 + row * 3, 1, 2, light ? "#ada595" : "#999184");
          }
          px(x, y + 4, "#635c51");
          // A dark stone walkway with crosswise joints.
          rect(x, y - 10, 1, 9, "#a39c8c");
          for (let j = 0; j < 5; j++) {
            const seam = (2 * i + j) % 8;
            if (!seam) px(x, y - 8 + j, "#746d5e");
            else if (seam === 1) px(x, y - 8 + j, "#bdb5a2");
          }
          for (const lip of [4, 10]) {
            const joint = i % 4 === 3;
            px(x, y - lip, joint ? "#b9b2a2" : "#e0dacb");
            px(x, y - lip + 1, joint ? "#948c7d" : "#c5beaa");
            px(x, y - lip + 2, "#6b6458");
          }
          continue;
        }
        // Two staggered courses, with a projecting coping and a recessed base.
        rect(x, y - 3, 1, 8, "#766f64");
        for (let row = 0; row < 2; row++) {
          const joint = (i + 2 + 4 * row) % 8, k = y - 1 + 3 * row;
          if (joint === 7) continue;
          const dark = post && i >= 11;
          rect(x, k, 1, 2, dark ? "#948d80" : "#a49d8f");
          px(x, k, dark ? "#aea797" : "#bcb6a6");
        }
        px(x, y - 3, "#d9d2bf"); px(x, y - 2, "#8e8676");
        px(x, y + 4, "#655f55");
        const tooth = (i + 2) % 8;
        if (dir !== "tower" && tooth < 4) {
          rect(x, y - 5, 1, 3, tooth === 3 ? "#8b8478" : "#bfb8a7");
          px(x, y - 5, "#e0dacb");
        }
      }
    }
    if (dir === "tower" && tier === 3) {
      // A short crenellated cap in the same stone as the span.
      rect(2, 3, 12, 3, "#a49d8e"); rect(2, 3, 12, 1, "#c5bdaa");
      rect(2, 5, 12, 1, "#655f55");
      for (const x of [2, 7, 12]) {
        rect(x, 1, 2, 3, "#c1bcae"); rect(x, 1, 2, 1, "#e0dacb");
        px(x + 1, 3, "#928b7c");
      }
      rect(3, 6, 1, 6, "#c4bcaa"); rect(12, 6, 1, 6, "#756f63");
      rect(7, 7, 2, 4, "#49423b"); rect(7, 7, 1, 3, "#2f2925");
      rect(7, 11, 2, 1, "#d9d2bf");
    }
  }, WALL_EDGE);
}
// Stone spans reach across the full ten-pixel tower face, directly under the
// parapet. Timber has a narrower, angled joint. Cache at native resolution
// so fractional zoom never opens gaps between columns.
function wallRunSprite(tier, east, post) {
  const key = "wallRun" + tier + (east ? "E" : "W") + (post ? "Start" : "");
  if (TERRAIN_SPR[key]) return TERRAIN_SPR[key];
  const span = wallSprite(tier, east ? "se" : "sw");
  const overlap = tier === 3 ? 5 : 4;
  const cv = document.createElement("canvas"); cv.width = 16 + overlap; cv.height = 29;
  const c = cv.getContext("2d");
  for (let i = -overlap; i < 16; i++) {
    const col = (i + 16) % 16, sy = i < 0 ? 16 : 0;
    const cut = post ? (tier === 3 ? 6 : Math.max(5, 10 - i)) : (i < 0 ? 12 : 0);
    const end = i < 0 ? 16 : 29; // stop behind the next post, above its footing
    c.drawImage(span, east ? col : 15 - col, sy + cut, 1, end - cut, east ? i + overlap : 15 - i, cut, 1, end - cut);
  }
  return (TERRAIN_SPR[key] = cv);
}
const rubbleSprite = () => terrainSprite("wallrubble", 16, 16, (px, rect) => { [[2, 10, 4, 3], [7, 11, 4, 2], [11, 9, 3, 3], [5, 8, 3, 2]].forEach(([x, y, w, h], i) => { rect(x, y, w, h, i % 2 ? "#8a857a" : "#6f6a5f"); rect(x, y, w, 1, "#a39d8f"); }); }, WALL_EDGE);
// which neighbouring tiles hold a wall of the same owner, as a bitmask: N/E/S/W + diagonal NE/SE/SW/NW (so joined walls draw as one)
const WL_N = 1, WL_E = 2, WL_S = 4, WL_W = 8, WL_NE = 16, WL_SE = 32, WL_SW = 64, WL_NW = 128;
function wallLinks(tiles, r, c) {
  const has = (a, b) => tiles.some(([y, x]) => y === a && x === b);
  const n = has(r - 1, c), e = has(r, c + 1), s = has(r + 1, c), w = has(r, c - 1);
  // An orthogonal corner already joins these tiles. Don't draw a diagonal across it.
  return (n ? WL_N : 0) | (e ? WL_E : 0) | (s ? WL_S : 0) | (w ? WL_W : 0) |
    (!n && !e && has(r - 1, c + 1) ? WL_NE : 0) | (!s && !e && has(r + 1, c + 1) ? WL_SE : 0) |
    (!s && !w && has(r + 1, c - 1) ? WL_SW : 0) | (!n && !w && has(r - 1, c - 1) ? WL_NW : 0);
}
// A lone tile or an end has at most one direction bit set.
const isWallEnd = links => (links & (links - 1)) === 0;
function drawWallTile(c, r, q, tier, frac, color, t, dir, links = 0, builtLinks = links) {
  const x = q * ts, y = r * ts, u = ts / 16; tier = Math.max(1, Math.min(3, tier || 1));
  const horizontal = links & (WL_E | WL_W);
  const bend = tier >= 2 && (links === (WL_NW | WL_S) || links === (WL_NE | WL_S));
  const through = bend || links === (WL_N | WL_S) || links === (WL_NW | WL_SE) || links === (WL_NE | WL_SW);
  // Only stone gets towers. A breach can expose a face but cannot add a tower.
  const tower = tier === 3 && isWallEnd(builtLinks) && isWallEnd(links);
  const post = tower || (links && !through && links !== horizontal);
  const front = links ? links === horizontal : tower || dir !== "v";
  c.save(); c.imageSmoothingEnabled = false;
  if (!through) {
    c.fillStyle = "rgba(0,0,0,.28)"; c.beginPath();
    c.ellipse(x + ts / 2, y + ts * .82, ts * (tower && !links ? .38 : front ? .46 : .3), ts * .12, 0, 0, 7);
    c.fill();
  }
  if (frac <= 0) { c.drawImage(rubbleSprite(), x, y, ts, ts); c.restore(); return; }
  // Straight arms end at the centre of a junction, underneath its post.
  c.fillStyle = color;
  // A lone stone tower fills its tile on its own. Draw arms only towards neighbours.
  if (horizontal || (front && !tower)) {
    const left = post && horizontal === WL_E ? 8 : 0, right = post && horizontal === WL_W ? 8 : 16;
    c.drawImage(wallSprite(tier, "h"), left, 0, right - left, 16, x + left * u, y, (right - left) * u, ts);
    const start = left || (links & WL_W ? 0 : 1), end = right - (links & WL_E ? 0 : 1);
    c.fillRect(x + start * u, y + 13 * u, (end - start) * u, u);
  }
  if (!links && !front) c.drawImage(wallSprite(tier, "v"), x, y, ts, ts);
  // Finish the incoming edge behind the near tower. At a bend, end it
  // directly on the vertical walk instead of drawing a square post.
  if (tier > 1 && (post || bend) && (links & (WL_NW | WL_NE))) {
    const w = bend ? 3 : 5;
    if (links & WL_NW) c.drawImage(wallSprite(tier, "se"), 0, 0, w, 6, x + 8 * u, y, w * u, 6 * u);
    if (links & WL_NE) c.drawImage(wallSprite(tier, "sw"), 16 - w, 0, w, 6, x + (8 - w) * u, y, w * u, 6 * u);
    if (bend) {
      const start = tier === 3 ? 3 : 4;
      c.fillStyle = "#483c30";
      c.fillRect(x + (links & WL_NW ? 11 : 4) * u, y + start * u, u, (6 - start) * u);
    }
  }
  if (post) c.drawImage(wallSprite(tier, tower ? "tower" : "post"), x, y, ts, ts);
  if ((post && (tier === 1 || !(links & (WL_S | WL_SE | WL_SW)))) || (!links && !front)) c.fillRect(x + 5 * u, y + 13 * u, 6 * u, u);
  if (links & WL_S) c.drawImage(wallSprite(tier, "v"), x, y + 6 * u, ts, ts);
  // Draw outgoing spans over the face of the far tower, never over its crown.
  if (tier === 1) {
    // A palisade is a row of stakes without a walkway or a stone footing.
    if (links & WL_SE) c.drawImage(wallSprite(tier, "se"), x + 8 * u, y, ts, 2 * ts);
    if (links & WL_SW) c.drawImage(wallSprite(tier, "sw"), x - 8 * u, y, ts, 2 * ts);
  } else {
    if (links & WL_SE) {
      const run = wallRunSprite(tier, true, post);
      c.drawImage(run, x + (24 - run.width) * u, y, run.width * u, run.height * u);
    }
    if (links & WL_SW) {
      const run = wallRunSprite(tier, false, post);
      c.drawImage(run, x - 8 * u, y, run.width * u, run.height * u);
    }
  }
  if (frac < .55) { c.fillStyle = "rgba(20,12,6,.85)"; (!front ? [[7, 3], [8, 4], [7, 5], [8, 8], [9, 9]] : [[5, 6], [6, 7], [6, 8], [5, 9], [11, 6], [10, 7], [10, 8]]).forEach(([a, b]) => c.fillRect(x + a * u, y + b * u, u, u)); }
  if (frac < 1) { const bw = ts * .8; c.fillStyle = "rgba(20,12,6,.85)"; c.fillRect(x + ts * .1 - 1, y + ts * .9 - 1, bw + 2, ts * .07 + 2); c.fillStyle = frac > .5 ? "#47b04b" : "#d4402f"; c.fillRect(x + ts * .1, y + ts * .9, bw * frac, ts * .07); }
  c.restore();
}
// the wall's pixel sprite as a small picture for the unit strip (the grey square it used to show was a placeholder)
const WALL_PORTRAIT = {};
function wallPortrait(tier) {
  tier = Math.max(1, Math.min(3, tier || 1)); if (WALL_PORTRAIT[tier]) return WALL_PORTRAIT[tier];
  const cv = document.createElement("canvas"); cv.width = cv.height = 64;
  const c = cv.getContext("2d"); c.imageSmoothingEnabled = false;
  c.drawImage(wallSprite(tier, tier === 3 ? "tower" : "h"), 0, 4, 64, 64);
  return (WALL_PORTRAIT[tier] = cv.toDataURL());
}
const WALL_URL = {};
function wallURL(tier) {
  tier = Math.max(1, Math.min(3, tier)); if (WALL_URL[tier]) return WALL_URL[tier];
  const cv = document.createElement("canvas"); cv.width = 80; cv.height = 64; const c = cv.getContext("2d");
  c.translate(2, 6); c.scale(26 / ts, 26 / ts); c.translate(26, 0); drawWallTile(c, 0, 0, tier, 1, "#2f5fa8", 0); return (WALL_URL[tier] = cv.toDataURL());
}

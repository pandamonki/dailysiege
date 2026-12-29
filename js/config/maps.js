// Map definitions and deterministic geometry helpers for Daily Siege.
// Pure classic script — strictly deterministic (no DOM, Date, Math.random, or forbidden Math.*).

const MAP_DEFS = {
  classic: {
    id: "classic",
    name: "Classic Ring",
    short: "Classic",
    desc: "Balanced circular arena with light groves between neighbours and a central hill.",
    pool: ["classic", "ranked_climb", "teams2", "teams3", "twosides", "richpoor"],
  },
  timberwall: {
    id: "timberwall",
    name: "Timberwall",
    short: "Timberwall",
    desc: "Dense forest walls separate neighbouring castles, forcing sieges through the inner clearing.",
    pool: ["classic", "ranked_climb", "teams2", "teams3", "twosides", "richpoor"],
  },
  organic3: {
    id: "organic3",
    name: "Three Trails",
    short: "3-Path",
    desc: "Organic woodland arena with three distinct paths between each neighbouring base.",
    pool: ["classic", "ranked_climb", "teams2", "teams3", "twosides", "richpoor"],
  },
  ladder: {
    id: "ladder",
    name: "Linear Ladder",
    short: "Ladder",
    desc: "A vertical mountain pass where Rank 1 holds the Summit and lower ranks climb from below.",
    pool: ["ranked_climb"],
  },
  twosides: {
    id: "twosides",
    name: "Two Sides",
    short: "Two Sides",
    desc: "Opposing East and West strongholds facing off across a central valley with three crossing passes.",
    pool: ["twosides", "richpoor"],
  },
  figure8: {
    id: "figure8",
    name: "Figure-8 (King of the Hill)",
    short: "Figure-8",
    desc: "Two joined circles: Top League with the King at the apex, Bottom League below, linked at the waist.",
    pool: ["ranked_climb"],
  },
};

const MAP_IDS = Object.keys(MAP_DEFS);
const normMapId = id => (id && MAP_DEFS[id] ? id : "classic");
const mapDef = id => MAP_DEFS[normMapId(id)];

function mapSizeForLayout(n, v2, mapId) {
  const id = normMapId(mapId);
  if (id === "organic3") return mapSizeFor(n) + (v2 ? 6 : 2);
  if (id === "ladder") return n <= 3 ? 19 : n <= 5 ? 21 : n <= 7 ? 25 : n <= 9 ? 27 : n <= 10 ? 29 : 31;
  if (id === "twosides") return Math.max(17, mapSizeFor(n) + (v2 ? 4 : 2));
  if (id === "figure8") return n <= 4 ? 23 : n <= 6 ? 25 : n <= 8 ? 27 : n <= 10 ? 29 : 31;
  return mapSizeFor(n) + (v2 ? 4 : 0);
}

// Compute castle focus point [r, c] for deployment facing (Guard vs Front).
// Ring/ladder/twosides face the centre; Figure-8 castles face their own circle's centre.
function mapFocusFor(castle, size, mapId) {
  const ctr = (size - 1) / 2;
  if (normMapId(mapId) === "figure8" && castle) {
    const off = size * 0.26;
    return [castle[0] < ctr ? ctr - off : ctr + off, ctr];
  }
  return [ctr, ctr];
}

// Generate deterministic castle coordinates for non-classic maps.
function mapCastlesFor(n, size, v2, mapId) {
  const id = normMapId(mapId);
  const c = (size - 1) / 2;
  if (id === "organic3") {
    const R = c - 2.1;
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = Math.PI / 2 + 2 * Math.PI * i / n;
      const jitter = (hash(n, i, 401) - 0.5) * 0.7;
      const rr = R + jitter;
      out.push([
        Math.max(2, Math.min(size - 3, Math.round(c + rr * dsin(a)))),
        Math.max(2, Math.min(size - 3, Math.round(c + rr * dcos(a)))),
      ]);
    }
    return out;
  }
  if (id === "ladder") {
    // Vertical staggered ladder: Rank 1 at top summit, last place at bottom.
    const topR = 2, botR = size - 3, span = botR - topR;
    const dx = n <= 4 ? 3 : 4;
    const out = [];
    for (let i = 0; i < n; i++) {
      const frac = n <= 1 ? 0 : i / (n - 1);
      const r = Math.round(topR + frac * span);
      let col = Math.round(c);
      if (i > 0 && i < n - 1) col = Math.round(c + (i % 2 === 1 ? -dx : dx));
      else if (n === 2) col = Math.round(c);
      out.push([r, Math.max(2, Math.min(size - 3, col))]);
    }
    return out;
  }
  if (id === "twosides") {
    // Side A (first ceil(n/2) seats) on West flank, Side B (rest) on East flank.
    const leftN = Math.ceil(n / 2), rightN = n - leftN;
    const placeCol = (count, baseCol, staggerDir) => {
      const res = [];
      const pad = count <= 2 ? 4 : 2;
      const topR = pad, botR = size - 1 - pad;
      for (let i = 0; i < count; i++) {
        const r = count <= 1 ? Math.round(c) : Math.round(topR + (botR - topR) * i / (count - 1));
        const col = baseCol + (count >= 5 && i % 2 === 1 ? staggerDir : 0);
        res.push([r, col]);
      }
      return res;
    };
    return [...placeCol(leftN, 2, 1), ...placeCol(rightN, size - 3, -1)];
  }
  if (id === "figure8") {
    // Two vertical circles joined at the waist:
    // Top Circle: Rank 1 (King) at 12 o'clock apex (-PI/2), Rank nTop at 6 o'clock (+PI/2) above waist.
    // Bottom Circle: Rank nTop+1 at 12 o'clock (-PI/2) below waist, remaining alternating down to bottom.
    const nTop = Math.ceil(n / 2), nBot = n - nTop;
    const off = size * 0.26;
    const cyTop = c - off, cyBot = c + off;
    const R = Math.max(2.9, off - 2.35);
    const ringOrder = (count, cy, startAtTop) => {
      if (count <= 0) return [];
      const angles = [];
      if (count === 1) {
        angles.push(startAtTop ? -Math.PI / 2 : Math.PI / 2);
      } else {
        // Seat 0 at 12 o'clock (-PI/2), last seat at 6 o'clock (+PI/2), middle seats alternate left/right descending.
        const mid = count - 2;
        angles.push(-Math.PI / 2);
        const leftCount = Math.ceil(mid / 2), rightCount = Math.floor(mid / 2);
        const leftAng = [], rightAng = [];
        for (let k = 0; k < leftCount; k++) {
          const frac = (k + 1) / (leftCount + 1);
          leftAng.push(-Math.PI / 2 - Math.PI * frac);
        }
        for (let k = 0; k < rightCount; k++) {
          const frac = (k + 1) / (rightCount + 1);
          rightAng.push(-Math.PI / 2 + Math.PI * frac);
        }
        for (let k = 0; k < Math.max(leftAng.length, rightAng.length); k++) {
          if (k < leftAng.length) angles.push(leftAng[k]);
          if (k < rightAng.length) angles.push(rightAng[k]);
        }
        angles.push(Math.PI / 2);
      }
      return angles.map(a => [
        Math.max(1, Math.min(size - 2, Math.round(cy + R * dsin(a)))),
        Math.max(2, Math.min(size - 3, Math.round(c + R * dcos(a)))),
      ]);
    };
    const topSeats = ringOrder(nTop, cyTop, true);
    const botSeats = ringOrder(nBot, cyBot, true);
    // Keep the waist-adjacent castles clearly outside the central Hill (at least 2.5 tiles from centre).
    if (topSeats.length && topSeats[topSeats.length - 1][0] > Math.floor(c) - 3) {
      topSeats[topSeats.length - 1][0] = Math.max(2, Math.floor(c) - 3);
    }
    if (botSeats.length && botSeats[0][0] < Math.ceil(c) + 3) {
      botSeats[0][0] = Math.min(size - 3, Math.ceil(c) + 3);
    }
    return [...topSeats, ...botSeats];
  }
  return null;
}

// Compute custom tree geometry + road segments for non-classic maps.
// Returns { n, cc, half, sec, ref, rim, clumps, rho, mapId, rectRim, fig8, roadSegments }
function mapTreeGeom(n, size, castles, mapId) {
  const id = normMapId(mapId);
  const cc = size / 2, half = (size - 1) / 2, Rc = half - 1, sec = 2 * Math.PI / Math.max(2, n), ref = Math.PI / 2;
  const cs = castles && castles.length === n ? castles : null;
  const angs = cs ? cs.map(([r, c]) => datan2(r + 0.5 - cc, c + 0.5 - cc)) : null;

  if (id === "timberwall") {
    const rim = th => { const v = (1 - dcos(n * (th - ref))) / 2; return half + 0.7 - 1.4 * v * Math.sqrt(v); };
    const rho = Math.min(Rc - 0.5, Math.max(3.2, 0.55 * Rc) + 1);
    const clumps = [];
    const innerR = Math.max(2.9, Rc * 0.44);
    const outerR = half - 0.8;
    for (let i = 0; i < n; i++) {
      let am = ref + (i + 0.5) * sec;
      if (angs) {
        const a1 = angs[i], a2 = angs[(i + 1) % n];
        let da = a2 - a1; while (da <= 0) da += 2 * Math.PI; while (da > 2 * Math.PI) da -= 2 * Math.PI;
        am = a1 + da / 2;
      }
      const ux = dcos(am), uy = dsin(am);
      const steps = Math.max(3, Math.round((outerR - innerR) / 0.85));
      for (let s = 0; s <= steps; s++) {
        const frac = s / steps;
        const rad = innerR + frac * (outerR - innerR);
        // Wider near the outer rim, tapering to a single trunk near the inner clearing
        const spread = frac > 0.35 ? 0.42 : 0;
        if (spread > 0) {
          clumps.push({ x: cc + ux * rad - uy * spread, y: cc + uy * rad + ux * spread, r: 0.38, i, k: s * 2 });
          clumps.push({ x: cc + ux * rad + uy * spread, y: cc + uy * rad - ux * spread, r: 0.38, i, k: s * 2 + 1 });
        } else {
          clumps.push({ x: cc + ux * rad, y: cc + uy * rad, r: 0.38, i, k: s * 2 });
        }
      }
    }
    return { n, cc, half, sec, ref, rim, clumps, rho, mapId: id };
  }

  if (id === "organic3") {
    // Wider forest rim so the Outer Flank Trail runs cleanly behind the outer grove.
    const rim = th => { const v = (1 - dcos(n * (th - ref))) / 2; return half + 1.05 - 0.65 * v; };
    const rho = Math.min(Rc - 0.5, Math.max(3.2, 0.55 * Rc) + 1);
    const clumps = [];
    const roadSegments = [];
    const rOuter = Math.max(3.6, Rc - 1.15);
    const rMid = Math.max(2.9, Rc * 0.62);
    const rInner = Math.max(2.6, Rc * 0.42);
    for (let i = 0; i < n; i++) {
      let a1 = ref + i * sec, a2 = ref + (i + 1) * sec;
      if (angs) {
        a1 = angs[i]; a2 = angs[(i + 1) % n];
        if (a2 <= a1) a2 += 2 * Math.PI;
      }
      const da = a2 - a1, am = a1 + da / 2;
      const ux = dcos(am), uy = dsin(am);
      // Outer organic grove (separates Outer Flank Trail from Mid Clearing Road)
      const gOutR = Rc * 0.80;
      const gOut = [[-0.25, -0.45], [0.22, -0.18], [-0.12, 0.32], [0.35, 0.38]];
      gOut.forEach(([dr, dc], k) => {
        const rad = gOutR + dr;
        clumps.push({ x: cc + ux * rad - uy * dc, y: cc + uy * rad + ux * dc, r: 0.36, i, k });
      });
      // Inner organic grove (separates Mid Clearing Road from Inner Hill Approach)
      if (Rc >= 5.2) {
        const gInR = Rc * 0.44;
        const gIn = [[-0.18, -0.30], [0.20, 0.10], [-0.08, 0.36]];
        gIn.forEach(([dr, dc], k) => {
          const rad = gInR + dr;
          clumps.push({ x: cc + ux * rad - uy * dc, y: cc + uy * rad + ux * dc, r: 0.35, i, k: k + 10 });
        });
      }
      // Road polylines: 1) Inner spoke to centre, 2) Mid clearing curve, 3) Outer flank trail
      if (cs) {
        const [rA, cA] = cs[i], [rB, cB] = cs[(i + 1) % n];
        roadSegments.push([[cA + 0.5, rA + 0.5], [cc, cc]]);
        const midX = cc + ux * rMid, midY = cc + uy * rMid;
        roadSegments.push([[cA + 0.5, rA + 0.5], [midX, midY], [cB + 0.5, rB + 0.5]]);
        const outX = cc + ux * (rOuter + 0.65), outY = cc + uy * (rOuter + 0.65);
        roadSegments.push([[cA + 0.5, rA + 0.5], [outX, outY], [cB + 0.5, rB + 0.5]]);
      }
    }
    return { n, cc, half, sec, ref, rim, clumps, rho, mapId: id, roadSegments };
  }

  if (id === "ladder") {
    // Vertical canyon corridor framed by dense forest on the left and right.
    const halfW = Math.min(half - 0.8, (n <= 4 ? 6.2 : 7.4));
    const rectRim = { xMin: cc - halfW, xMax: cc + halfW, yMin: 1.0, yMax: size - 1.0 };
    const rim = () => half * 2; // unused when rectRim is set
    const clumps = [];
    // Small decorative/tactical tree copses along the canyon walls between rungs
    if (cs && cs.length >= 3) {
      for (let i = 0; i < cs.length - 1; i++) {
        const midY = (cs[i][0] + cs[i + 1][0]) / 2 + 0.5;
        const side = i % 2 === 0 ? 1 : -1;
        const gx = cc + side * (halfW - 1.1);
        clumps.push({ x: gx, y: midY, r: 0.36, i, k: 0 });
      }
    }
    const roadSegments = [];
    if (cs && cs.length >= 2) {
      // Main vertical spine through the canyon
      roadSegments.push([[cc, cs[0][0] + 0.5], [cc, cs[cs.length - 1][0] + 0.5]]);
      // Spurs from each castle to the spine + rung-to-rung links
      for (let i = 0; i < cs.length; i++) {
        roadSegments.push([[cs[i][1] + 0.5, cs[i][0] + 0.5], [cc, cs[i][0] + 0.5]]);
        if (i + 1 < cs.length) {
          roadSegments.push([[cs[i][1] + 0.5, cs[i][0] + 0.5], [cs[i + 1][1] + 0.5, cs[i + 1][0] + 0.5]]);
        }
      }
    }
    return { n, cc, half, sec, ref, rim, clumps, rho: half * 0.6, mapId: id, rectRim, roadSegments };
  }

  if (id === "twosides") {
    const rectRim = { xMin: 1.0, xMax: size - 1.0, yMin: 1.0, yMax: size - 1.0 };
    const rim = () => half * 2;
    const clumps = [];
    // Two central forest groves above and below the central Hill, carving 3 crossing passes (North, Hill, South)
    const groveSpan = Math.max(2.2, half * 0.42);
    const offsets = [[-0.45, -0.55], [0.45, -0.55], [0, 0], [-0.45, 0.55], [0.45, 0.55]];
    for (const sign of [-1, 1]) {
      const gy = cc + sign * groveSpan;
      offsets.forEach(([ox, oy], k) => {
        clumps.push({ x: cc + ox, y: gy + oy, r: 0.38, i: sign < 0 ? 0 : 1, k });
      });
    }
    const roadSegments = [
      // Three East-West crossing roads (North pass, Central Hill, South pass)
      [[2.5, 2.5], [size - 2.5, 2.5]],
      [[2.5, cc], [size - 2.5, cc]],
      [[2.5, size - 2.5], [size - 2.5, size - 2.5]],
      // West & East flank connecting roads
      [[2.5, 2.5], [2.5, size - 2.5]],
      [[size - 2.5, 2.5], [size - 2.5, size - 2.5]],
    ];
    return { n, cc, half, sec, ref, rim, clumps, rho: half * 0.6, mapId: id, rectRim, roadSegments };
  }

  if (id === "figure8") {
    const off = size * 0.26;
    const cyTop = cc - off, cyBot = cc + off;
    const clearR = Math.max(4.4, off - 0.15);
    const waistHalfW = 2.25;
    const fig8 = { cx: cc, cyTop, cyBot, r: clearR, waistHalfW };
    const rim = () => half * 2;
    const clumps = [];
    // Two pine sentinel pillars right at the waist edges to frame the pass clearly
    clumps.push({ x: cc - waistHalfW - 0.35, y: cc, r: 0.40, i: 0, k: 0 });
    clumps.push({ x: cc + waistHalfW + 0.35, y: cc, r: 0.40, i: 1, k: 0 });
    const roadSegments = [];
    // Central Waist Pass road connecting Top Circle to Bottom Circle through the Hill
    roadSegments.push([[cc, cyTop], [cc, cyBot]]);
    if (cs && cs.length) {
      const nTop = Math.ceil(cs.length / 2);
      for (let i = 0; i < cs.length; i++) {
        const [r, q] = cs[i];
        const cy = i < nTop ? cyTop : cyBot;
        roadSegments.push([[q + 0.5, r + 0.5], [cc, cy]]);
      }
    }
    return { n, cc, half, sec, ref, rim, clumps, rho: clearR * 0.65, mapId: id, fig8, roadSegments };
  }

  return null;
}

// Unified solid-forest boundary test for both battle.js (treeHit) and layout.js (treeTile).
// Returns null if open, or { nx, ny, d } push-out vector if inside forest/trunk.
function mapTreeHit(TG, x, y, pad = 0.22) {
  if (!TG) return null;
  for (const c of TG.clumps) {
    const ex = x - c.x, ey = y - c.y;
    const lim = c.r + pad;
    if (ex > lim || ex < -lim || ey > lim || ey < -lim) continue;
    const dd = hyp(ex, ey);
    if (dd < lim) return { nx: dd ? ex / dd : 1, ny: dd ? ey / dd : 0, d: lim - dd };
  }
  if (TG.fig8) {
    const f = TG.fig8;
    const dTop = hyp(x - f.cx, y - f.cyTop);
    const dBot = hyp(x - f.cx, y - f.cyBot);
    const inTop = dTop <= f.r - 0.12;
    const inBot = dBot <= f.r - 0.12;
    const inWaist = Math.abs(x - f.cx) <= f.waistHalfW - 0.12 && y >= f.cyTop && y <= f.cyBot;
    if (inTop || inBot || inWaist) return null;
    // Push back toward whichever circle or waist is closest
    if (y >= f.cyTop && y <= f.cyBot && Math.abs(y - (f.cyTop + f.cyBot) / 2) < f.r * 0.45) {
      const dx = x - f.cx;
      return { nx: dx > 0 ? -1 : 1, ny: 0, d: Math.abs(dx) - (f.waistHalfW - 0.12) };
    }
    const cy = dTop <= dBot ? f.cyTop : f.cyBot;
    const dd = dTop <= dBot ? dTop : dBot;
    const dx = x - f.cx, dy = y - cy;
    return { nx: dd ? -dx / dd : 0, ny: dd ? -dy / dd : 1, d: dd - (f.r - 0.12) };
  }
  if (TG.rectRim) {
    const b = TG.rectRim;
    if (x < b.xMin) return { nx: 1, ny: 0, d: b.xMin - x };
    if (x > b.xMax) return { nx: -1, ny: 0, d: x - b.xMax };
    if (y < b.yMin) return { nx: 0, ny: 1, d: b.yMin - y };
    if (y > b.yMax) return { nx: 0, ny: -1, d: y - b.yMax };
    return null;
  }
  const dx = x - TG.cc, dy = y - TG.cc, r = hyp(dx, dy);
  if (r > TG.half - 1.5) {
    const lim = TG.rim(datan2(dy, dx)) - (pad > 0.15 ? 0.12 : 0.2);
    if (r > lim) return { nx: -dx / r, ny: -dy / r, d: r - lim };
  }
  return null;
}

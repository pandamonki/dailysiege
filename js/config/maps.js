// Map definitions and deterministic geometry helpers for Daily Siege.
// Pure classic script — strictly deterministic (no DOM, Date, Math.random, or forbidden Math.*).

const MAP_DEFS = {
  classic: {
    id: "classic",
    name: "Classic Ring",
    short: "Classic",
    desc: "Balanced circular arena with light groves between neighbours and a central hill.",
    pool: ["classic", "ranked_climb", "teams2", "teams3", "twosides", "richpoor"],
    hasHill: true,
  },
  timberwall: {
    id: "timberwall",
    name: "Timberwall",
    short: "Timberwall",
    desc: "Dense forest walls separate neighbouring castles, forcing sieges through the inner clearing.",
    pool: ["classic", "ranked_climb", "teams2", "teams3", "twosides", "richpoor"],
    hasHill: true,
  },
  organic3: {
    id: "organic3",
    name: "Three Trails",
    short: "3-Path",
    desc: "Dense forest clearings scattered across the map. Every base has three openings leading to three-way junctions. No Hill.",
    pool: ["classic", "ranked_climb", "teams2", "teams3", "twosides", "richpoor"],
    hasHill: false,
  },
  ladder: {
    id: "ladder",
    name: "Linear Ladder",
    short: "Ladder",
    desc: "A vertical mountain pass shaped like a ladder where Rank 1 holds the Summit and lower ranks climb from below. No Hill.",
    pool: ["ranked_climb"],
    hasHill: false,
  },
  twosides: {
    id: "twosides",
    name: "Two Sides",
    short: "Two Sides",
    desc: "Opposing East and West strongholds linked along each flank with converging roads to the central Hill and woodland flank passes.",
    pool: ["twosides", "richpoor"],
    hasHill: true,
  },
  figure8: {
    id: "figure8",
    name: "Figure-8 (King of the Hill)",
    short: "Figure-8",
    desc: "Mountain-tier Figure-8 arena: Upper League on the high plateau with the King at the peak, Lower League below, and a claimable Hill in each circle.",
    pool: ["ranked_climb"],
    hasHill: true,
    dualHill: true,
  },
};

const MAP_IDS = Object.keys(MAP_DEFS);
const normMapId = id => (id && MAP_DEFS[id] ? id : "classic");
const mapDef = id => MAP_DEFS[normMapId(id)];
const mapHasHill = id => mapDef(id).hasHill !== false;

function mapSizeForLayout(n, v2, mapId) {
  const id = normMapId(mapId);
  if (id === "organic3") return n <= 4 ? 21 : n <= 6 ? 23 : n <= 8 ? 25 : n <= 10 ? 27 : 29;
  if (id === "ladder") return n <= 3 ? 21 : n <= 5 ? 23 : n <= 7 ? 27 : n <= 9 ? 29 : n <= 10 ? 31 : 33;
  if (id === "twosides") return Math.max(19, mapSizeFor(n) + (v2 ? 6 : 4));
  if (id === "figure8") return n <= 4 ? 25 : n <= 6 ? 27 : n <= 8 ? 27 : n <= 10 ? 29 : 31;
  return mapSizeFor(n) + (v2 ? 4 : 0);
}

// Distance from point (px, py) to line segment (x0, y0)-(x1, y1), plus closest point.
function segDist(px, py, x0, y0, x1, y1) {
  const vx = x1 - x0, vy = y1 - y0;
  const len2 = vx * vx + vy * vy;
  if (len2 < 1e-9) return { d: hyp(px - x0, py - y0), cx: x0, cy: y0 };
  const t = Math.max(0, Math.min(1, ((px - x0) * vx + (py - y0) * vy) / len2));
  const cx = x0 + vx * t, cy = y0 + vy * t;
  return { d: hyp(px - cx, py - cy), cx, cy };
}

// Compute castle focus point [r, c] for deployment facing (Guard vs Front).
function mapFocusFor(castle, size, mapId) {
  const ctr = (size - 1) / 2;
  if (normMapId(mapId) === "figure8" && castle) {
    return [castle[0] < ctr ? size * 0.255 : size * 0.745, ctr];
  }
  return [ctr, ctr];
}

// Build scattered forest-clearing castle coordinates for Three Trails (organic3):
// Castles are spread across BOTH the interior and exterior of the forest with generous clearing room.
function organic3Castles(n, size) {
  const c = (size - 1) / 2;
  const nIn = n <= 3 ? 0 : n <= 5 ? 1 : n <= 8 ? 2 : n <= 10 ? 3 : 4;
  const nOut = n - nIn;
  const out = [];
  // Outer scattered clearings (pulled 1 tile inward from the forest rim for full deploy room)
  const rOut = c - 3.0;
  for (let i = 0; i < nOut; i++) {
    const a = -Math.PI / 2 + 2 * Math.PI * i / nOut + (nOut % 2 === 0 ? Math.PI / nOut : 0);
    const jR = (hash(n, i, 503) - 0.5) * 0.9;
    const jA = (hash(n, i, 509) - 0.5) * 0.14;
    const rr = rOut + jR;
    out.push([
      Math.max(3, Math.min(size - 4, Math.round(c + rr * dsin(a + jA)))),
      Math.max(3, Math.min(size - 4, Math.round(c + rr * dcos(a + jA)))),
    ]);
  }
  // Interior forest clearings
  if (nIn === 1) {
    out.push([Math.round(c), Math.round(c)]);
  } else if (nIn > 1) {
    const rIn = Math.max(3.1, c * 0.36);
    for (let i = 0; i < nIn; i++) {
      const a = 2 * Math.PI * i / nIn + 0.35;
      out.push([
        Math.max(4, Math.min(size - 5, Math.round(c + rIn * dsin(a)))),
        Math.max(4, Math.min(size - 5, Math.round(c + rIn * dcos(a)))),
      ]);
    }
  }
  return out;
}

// Build a balanced trail network for Three Trails where every base has 3 openings in a triangle
// leading to 3-way junctions or 3 distinct neighbours.
function organic3Graph(cs, size) {
  const n = cs.length;
  const edges = new Set();
  const addEdge = (a, b) => {
    if (a === b) return;
    const k = a < b ? `${a}-${b}` : `${b}-${a}`;
    edges.add(k);
  };
  const deg = i => {
    let d = 0;
    edges.forEach(k => { const [a, b] = k.split("-").map(Number); if (a === i || b === i) d++; });
    return d;
  };
  // Connect each castle to its nearest neighbours in 3 angularly spread sectors (~120 deg apart)
  for (let i = 0; i < n; i++) {
    const [ri, ci] = cs[i];
    const others = [];
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const dr = cs[j][0] - ri, dc = cs[j][1] - ci;
      others.push({ j, d: hyp(dr, dc), ang: datan2(dr, dc) });
    }
    others.sort((a, b) => a.d - b.d || a.j - b.j);
    const chosen = [];
    // Greedily pick up to 3 neighbours separated by at least ~55 degrees when possible
    for (const o of others) {
      if (chosen.length >= 3) break;
      const tooClose = chosen.some(ch => {
        let da = Math.abs(o.ang - ch.ang);
        if (da > Math.PI) da = 2 * Math.PI - da;
        return da < 0.85;
      });
      if (!tooClose) chosen.push(o);
    }
    // Fill up to 3 (or n-1) if needed
    for (const o of others) {
      if (chosen.length >= Math.min(3, n - 1)) break;
      if (!chosen.includes(o)) chosen.push(o);
    }
    chosen.forEach(o => addEdge(i, o.j));
  }
  // Ensure every edge-near base still has at least 3 links (for n >= 4)
  if (n >= 4) {
    for (let i = 0; i < n; i++) {
      if (deg(i) >= 3) continue;
      const [ri, ci] = cs[i];
      const cand = [];
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        const k = i < j ? `${i}-${j}` : `${j}-${i}`;
        if (!edges.has(k)) cand.push({ j, d: hyp(cs[j][0] - ri, cs[j][1] - ci) });
      }
      cand.sort((a, b) => a.d - b.d || a.j - b.j);
      for (const o of cand) {
        if (deg(i) >= 3) break;
        addEdge(i, o.j);
      }
    }
  }
  // Convert edges into slightly curved organic 2-segment woodland trails
  const segments = [];
  const edgeList = [...edges].sort();
  edgeList.forEach((k, idx) => {
    const [a, b] = k.split("-").map(Number);
    const x0 = cs[a][1] + 0.5, y0 = cs[a][0] + 0.5;
    const x1 = cs[b][1] + 0.5, y1 = cs[b][0] + 0.5;
    const dx = x1 - x0, dy = y1 - y0, L = hyp(dx, dy) || 1;
    const bend = ((hash(idx, a * 13 + b, 611) - 0.5) * 1.4);
    const mx = Math.max(1.6, Math.min(size - 1.6, (x0 + x1) / 2 - (dy / L) * bend));
    const my = Math.max(1.6, Math.min(size - 1.6, (y0 + y1) / 2 + (dx / L) * bend));
    segments.push([[x0, y0], [mx, my], [x1, y1]]);
  });
  return segments;
}

// Generate deterministic castle coordinates for non-classic maps.
function mapCastlesFor(n, size, v2, mapId) {
  const id = normMapId(mapId);
  const c = (size - 1) / 2;
  if (id === "organic3") return organic3Castles(n, size);
  if (id === "ladder") {
    // Vertical staggered ladder with generous clearance from rounded canyon walls
    const topR = 3, botR = size - 4, span = botR - topR;
    const dx = n <= 4 ? 3 : 4;
    const out = [];
    for (let i = 0; i < n; i++) {
      const frac = n <= 1 ? 0 : i / (n - 1);
      const r = Math.round(topR + frac * span);
      let col = Math.round(c);
      if (i > 0 && i < n - 1) col = Math.round(c + (i % 2 === 1 ? -dx : dx));
      else if (n === 2) col = Math.round(c);
      out.push([r, Math.max(3, Math.min(size - 4, col))]);
    }
    return out;
  }
  if (id === "twosides") {
    // Side A (first ceil(n/2) seats) on West flank, Side B (rest) on East flank — pulled inward for full deploy zones
    const leftN = Math.ceil(n / 2), rightN = n - leftN;
    const placeCol = (count, baseCol, staggerDir) => {
      const res = [];
      const pad = count <= 2 ? 5 : 3;
      const topR = pad, botR = size - 1 - pad;
      for (let i = 0; i < count; i++) {
        const r = count <= 1 ? Math.round(c) : Math.round(topR + (botR - topR) * i / (count - 1));
        const col = baseCol + (count >= 5 && i % 2 === 1 ? staggerDir : 0);
        res.push([r, col]);
      }
      return res;
    };
    return [...placeCol(leftN, 3, 1), ...placeCol(rightN, size - 4, -1)];
  }
  if (id === "figure8") {
    // Elliptical Upper Plateau (y=0.255*N) and Lower Valley (y=0.745*N) aligned strictly inside Option 1's cliffs & stairs
    const nTop = Math.ceil(n / 2), nBot = n - nTop;
    const cyTop = size * 0.255 - 0.5, cyBot = size * 0.745 - 0.5;
    const rxTop = size * 0.23, ryTop = size * 0.115;
    const rxBot = size * 0.24, ryBot = size * 0.125;
    const ringOrder = (count, cy, rx, ry, startAtTop) => {
      if (count <= 0) return [];
      const angles = [];
      if (count === 1) {
        angles.push(startAtTop ? -Math.PI / 2 : Math.PI / 2);
      } else {
        const mid = count - 2;
        angles.push(-Math.PI / 2);
        const leftCount = Math.ceil(mid / 2), rightCount = Math.floor(mid / 2);
        const leftAng = [], rightAng = [];
        for (let k = 0; k < leftCount; k++) leftAng.push(-Math.PI / 2 - Math.PI * ((k + 1) / (leftCount + 1)));
        for (let k = 0; k < rightCount; k++) rightAng.push(-Math.PI / 2 + Math.PI * ((k + 1) / (rightCount + 1)));
        for (let k = 0; k < Math.max(leftAng.length, rightAng.length); k++) {
          if (k < leftAng.length) angles.push(leftAng[k]);
          if (k < rightAng.length) angles.push(rightAng[k]);
        }
        angles.push(Math.PI / 2);
      }
      return angles.map(a => [
        Math.max(3, Math.min(size - 4, Math.round(cy + ry * dsin(a)))),
        Math.max(4, Math.min(size - 5, Math.round(c + rx * dcos(a)))),
      ]);
    };
    const topSeats = ringOrder(nTop, cyTop, rxTop, ryTop, true);
    const botSeats = ringOrder(nBot, cyBot, rxBot, ryBot, true);
    return [...topSeats, ...botSeats];
  }
  return null;
}

// Compute custom tree geometry, hills, and road segments for non-classic maps.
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
        const spread = frac > 0.35 ? 0.42 : 0;
        if (spread > 0) {
          clumps.push({ x: cc + ux * rad - uy * spread, y: cc + uy * rad + ux * spread, r: 0.38, i, k: s * 2 });
          clumps.push({ x: cc + ux * rad + uy * spread, y: cc + uy * rad - ux * spread, r: 0.38, i, k: s * 2 + 1 });
        } else {
          clumps.push({ x: cc + ux * rad, y: cc + uy * rad, r: 0.38, i, k: s * 2 });
        }
      }
    }
    return { n, cc, half, sec, ref, rim, clumps, rho, mapId: id, hills: [{ x: cc, y: cc, r: 1.5, name: "The Hill" }] };
  }

  if (id === "organic3") {
    // Dense rounded organic forest everywhere EXCEPT generous castle clearings (r=3.65) and 3-trail woodland corridors!
    const roadSegments = cs ? organic3Graph(cs, size) : [];
    const clearings = (cs || []).map(([r, q], i) => ({ x: q + 0.5, y: r + 0.5, r: 3.65, seed: i }));
    const corridors = [];
    roadSegments.forEach(pts => {
      for (let p = 0; p < pts.length - 1; p++) {
        corridors.push({ x0: pts[p][0], y0: pts[p][1], x1: pts[p + 1][0], y1: pts[p + 1][1], w: 1.55 });
      }
    });
    const forestCarve = { clearings, corridors, pad: 1.0, organic: true };
    const rim = () => half * 2;
    return { n, cc, half, sec, ref, rim, clumps: [], rho: half * 0.6, mapId: id, forestCarve, roadSegments, hills: [] };
  }

  if (id === "ladder") {
    // Vertical canyon corridor with rounded, organically wavy forest walls & generous castle room. No Hill!
    const dx = n <= 4 ? 3 : 4;
    const halfW = Math.min(half - 0.8, dx + 4.4);
    const rectRim = { xMin: cc - halfW, xMax: cc + halfW, yMin: 1.1, yMax: size - 1.1, round: 3.2, wave: 0.65 };
    const rim = () => half * 2;
    const clumps = [];
    const roadSegments = [];
    if (cs && cs.length >= 2) {
      const topY = cs[0][0] + 0.5, botY = cs[cs.length - 1][0] + 0.5;
      const railL = Math.round((size - 1) / 2) - dx + 0.5;
      const railR = Math.round((size - 1) / 2) + dx + 0.5;
      const rTop = cs.length >= 3 ? cs[1][0] + 0.5 : topY;
      const rBot = cs.length >= 3 ? cs[cs.length - 2][0] + 0.5 : botY;
      roadSegments.push([[railL, rTop], [railL, rBot]]);
      roadSegments.push([[railR, rTop], [railR, rBot]]);
      roadSegments.push([[railL, rTop], [cs[0][1] + 0.5, topY], [railR, rTop]]);
      roadSegments.push([[railL, rBot], [cs[cs.length - 1][1] + 0.5, botY], [railR, rBot]]);
      for (let i = 1; i < cs.length - 1; i++) {
        const ry = cs[i][0] + 0.5;
        roadSegments.push([[railL, ry], [railR, ry]]);
      }
    }
    return { n, cc, half, sec, ref, rim, clumps, rho: half * 0.6, mapId: id, rectRim, roadSegments, hills: [] };
  }

  if (id === "twosides") {
    // Rounded, softly scalloped forest perimeter leaving generous deploy room around West & East fortresses
    const rectRim = { xMin: 1.0, xMax: size - 1.0, yMin: 1.0, yMax: size - 1.0, round: 3.4, wave: 0.55 };
    const rim = () => half * 2;
    const clumps = [];
    const groveSpan = Math.max(2.8, half * 0.44);
    const offsets = [[-0.45, -0.55], [0.45, -0.55], [0, 0], [-0.45, 0.55], [0.45, 0.55]];
    for (const sign of [-1, 1]) {
      const gy = cc + sign * groveSpan;
      offsets.forEach(([ox, oy], k) => {
        clumps.push({ x: cc + ox, y: gy + oy, r: 0.38, i: sign < 0 ? 0 : 1, k });
      });
      const flankY = cc + sign * (half - 2.6);
      clumps.push({ x: cc - 2.4, y: flankY, r: 0.36, i: 2, k: sign < 0 ? 0 : 1 });
      clumps.push({ x: cc + 2.4, y: flankY, r: 0.36, i: 3, k: sign < 0 ? 0 : 1 });
    }
    const roadSegments = [];
    const leftN = Math.ceil(n / 2);
    if (cs && cs.length >= 2) {
      const west = cs.slice(0, leftN), east = cs.slice(leftN);
      if (west.length >= 2) roadSegments.push([[3.5, west[0][0] + 0.5], [3.5, west[west.length - 1][0] + 0.5]]);
      if (east.length >= 2) roadSegments.push([[size - 3.5, east[0][0] + 0.5], [size - 3.5, east[east.length - 1][0] + 0.5]]);
      // Clean H-shape: allied vertical flank roads on West & East + one central crossbar through the Hill
      roadSegments.push([[3.5, cc], [size - 3.5, cc]]);
    }
    return { n, cc, half, sec, ref, rim, clumps, rho: half * 0.6, mapId: id, rectRim, roadSegments, hills: [{ x: cc, y: cc, r: 1.5, name: "The Hill" }] };
  }

  if (id === "figure8") {
    // Strict cliff-edge & stone-staircase boundaries matching Option 1 Golden Hour Alpine Peak:
    // Upper Plateau ellipse, narrow Stone Staircase corridor (units cannot step off sides or ledges), and Lower Valley ellipse.
    const cyTop = size * 0.255, cyBot = size * 0.745;
    const rxTop = size * 0.325, ryTop = size * 0.175;
    const rxBot = size * 0.355, ryBot = size * 0.195;
    const stairHalfW = Math.max(1.85, size * 0.082);
    const fig8 = { cx: cc, cyTop, cyBot, rxTop, ryTop, rxBot, ryBot, r: rxBot, waistHalfW: stairHalfW, mountain: true, stairY0: size * 0.425, stairY1: size * 0.565 };
    const rim = () => half * 2;
    const clumps = [];
    const roadSegments = [];
    roadSegments.push([[cc, cyTop], [cc, cyBot]]);
    if (cs && cs.length) {
      const nTop = Math.ceil(cs.length / 2);
      for (let i = 0; i < cs.length; i++) {
        const [r, q] = cs[i];
        const cy = i < nTop ? cyTop : cyBot;
        roadSegments.push([[q + 0.5, r + 0.5], [cc, cy]]);
      }
    }
    const hills = [
      { x: cc, y: cyTop, r: 1.5, name: "Summit Hill" },
      { x: cc, y: cyBot, r: 1.5, name: "Lower Hill" },
    ];
    return { n, cc, half, sec, ref, rim, clumps, rho: rxTop * 0.65, mapId: id, fig8, roadSegments, hills };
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
  if (TG.forestCarve) {
    const fc = TG.forestCarve;
    const lim = TG.half * 2 + 1;
    // Rounded outer boundary so forest corners feel natural
    const cR = 2.6;
    const ix = Math.max(fc.pad + cR, Math.min(lim - fc.pad - cR, x));
    const iy = Math.max(fc.pad + cR, Math.min(lim - fc.pad - cR, y));
    if (hyp(x - ix, y - iy) > cR) {
      const dx = ix - x, dy = iy - y, L = hyp(dx, dy) || 1;
      return { nx: dx / L, ny: dy / L, d: hyp(x - ix, y - iy) - cR };
    }
    let bestD = Infinity, bestX = TG.cc, bestY = TG.cc;
    for (const cl of fc.clearings) {
      const dx = x - cl.x, dy = y - cl.y, dd = hyp(dx, dy);
      const ang = datan2(dy, dx);
      const rEff = cl.r - 0.12 + (fc.organic ? 0.25 * dsin(4 * ang + (cl.seed || 0) * 1.7) : 0);
      if (dd <= rEff) return null;
      const pen = dd - rEff;
      if (pen < bestD) { bestD = pen; bestX = cl.x; bestY = cl.y; }
    }
    for (const co of fc.corridors) {
      const sd = segDist(x, y, co.x0, co.y0, co.x1, co.y1);
      if (sd.d <= co.w - 0.12) return null;
      const pen = sd.d - (co.w - 0.12);
      if (pen < bestD) { bestD = pen; bestX = sd.cx; bestY = sd.cy; }
    }
    const dx = bestX - x, dy = bestY - y, L = hyp(dx, dy) || 1;
    return { nx: dx / L, ny: dy / L, d: bestD };
  }
  if (TG.fig8) {
    // Strict cliff-edge & stone-staircase containment: units & deploy zones stay strictly inside
    // the Upper Mountain Plateau ellipse, the Stone Staircase corridor, or the Lower Valley ellipse.
    const f = TG.fig8;
    const rxT = (f.rxTop || f.r) - 0.15, ryT = (f.ryTop || f.r) - 0.15;
    const rxB = (f.rxBot || f.r) - 0.15, ryB = (f.ryBot || f.r) - 0.15;
    const eTop = ((x - f.cx) * (x - f.cx)) / (rxT * rxT) + ((y - f.cyTop) * (y - f.cyTop)) / (ryT * ryT);
    const eBot = ((x - f.cx) * (x - f.cx)) / (rxB * rxB) + ((y - f.cyBot) * (y - f.cyBot)) / (ryB * ryB);
    const inTop = eTop <= 1;
    const inBot = eBot <= 1;
    const inStairs = Math.abs(x - f.cx) <= f.waistHalfW - 0.15 && y >= f.cyTop && y <= f.cyBot;
    if (inTop || inBot || inStairs) return null;
    // Push back cleanly from stair sides or nearest cliff rim
    if (y >= f.stairY0 && y <= f.stairY1) {
      const dx = x - f.cx;
      return { nx: dx > 0 ? -1 : 1, ny: 0, d: Math.abs(dx) - (f.waistHalfW - 0.15) };
    }
    const useTop = y < (f.cyTop + f.cyBot) / 2;
    const cy = useTop ? f.cyTop : f.cyBot;
    const rx = useTop ? rxT : rxB, ry = useTop ? ryT : ryB;
    const dx = x - f.cx, dy = y - cy;
    const nLen = hyp(dx / (rx * rx), dy / (ry * ry)) || 1;
    return { nx: -(dx / (rx * rx)) / nLen, ny: -(dy / (ry * ry)) / nLen, d: 0.35 };
  }
  if (TG.rectRim) {
    // Rounded, softly undulating organic forest boundary
    const b = TG.rectRim;
    const waveX = b.wave ? b.wave * dsin(y * 0.55) : 0;
    const waveY = b.wave ? b.wave * dsin(x * 0.55 + 1.1) : 0;
    const x0 = b.xMin + waveX, x1 = b.xMax + waveX;
    const y0 = b.yMin + waveY, y1 = b.yMax + waveY;
    const r = b.round || 0;
    if (r > 0) {
      const ix = Math.max(x0 + r, Math.min(x1 - r, x));
      const iy = Math.max(y0 + r, Math.min(y1 - r, y));
      const dd = hyp(x - ix, y - iy);
      if (dd <= r) return null;
      return { nx: (ix - x) / dd, ny: (iy - y) / dd, d: dd - r };
    }
    if (x < x0) return { nx: 1, ny: 0, d: x0 - x };
    if (x > x1) return { nx: -1, ny: 0, d: x - x1 };
    if (y < y0) return { nx: 0, ny: 1, d: y0 - y };
    if (y > y1) return { nx: 0, ny: -1, d: y - y1 };
    return null;
  }
  const dx = x - TG.cc, dy = y - TG.cc, r = hyp(dx, dy);
  if (r > TG.half - 1.5) {
    const lim = TG.rim(datan2(dy, dx)) - (pad > 0.15 ? 0.12 : 0.2);
    if (r > lim) return { nx: -dx / r, ny: -dy / r, d: r - lim };
  }
  return null;
}

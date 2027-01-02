// Map definitions and deterministic geometry helpers for Daily Siege.
// Pure classic script — strictly deterministic (no DOM, Date, Math.random, or forbidden Math.*).

const MAP_DEFS = {
  classic: {
    id: "classic",
    name: "Classic Ring",
    short: "Classic",
    desc: "Balanced circular arena with light groves between neighbours and a central hill.",
    pool: ["classic", "ranked_climb", "teams2", "teams3", "richpoor"],
    hasHill: true,
  },
  timberwall: {
    id: "timberwall",
    name: "Timberwall",
    short: "Timberwall",
    desc: "Dense forest walls separate neighbouring castles, forcing sieges through the inner clearing.",
    pool: ["classic", "ranked_climb", "teams2", "teams3", "richpoor"],
    hasHill: true,
  },
  organic3: {
    id: "organic3",
    name: "Three Trails",
    short: "3-Path",
    desc: "Dense cluttered forest with a repeatable honeycomb of base clearings, three pathways per base, and three-way glade forks. No roads or Hill.",
    pool: ["classic", "ranked_climb", "teams2", "teams3", "richpoor"],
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
    desc: "Opposing East and West strongholds separated by three distinct wooded lanes and a central Hill.",
    pool: ["twosides"],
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
  if (id === "organic3") return n <= 4 ? 23 : n <= 6 ? 27 : n <= 8 ? 29 : n <= 10 ? 31 : 33;
  if (id === "ladder") return n <= 3 ? 21 : n <= 5 ? 23 : n <= 7 ? 27 : n <= 9 ? 29 : n <= 10 ? 31 : 33;
  if (id === "twosides") return Math.max(23, mapSizeFor(n) + (v2 ? 10 : 8));
  if (id === "figure8") return n <= 4 ? 25 : n <= 6 ? 27 : n <= 8 ? 29 : n <= 10 ? 33 : 37;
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

// Build a repeatable hexagonal (honeycomb) Base-and-Glade forest network for Three Trails (organic3):
// Castles sit on the A-sublattice; 3-way Glade Forks (minor battlegrounds) sit on the B-sublattice at 120 deg intervals.
// Every base (including edge bases) gets 3 distinct carved grass pathways through dense forest into 3 different glades/segments.
function organic3Honeycomb(n, size) {
  const SQ3 = 1.7320508075688772;
  const cc = size / 2;
  const D = n <= 4 ? 8.2 : n <= 6 ? 8.6 : n <= 8 ? 8.8 : n <= 10 ? 8.6 : 8.4;
  const L = D / SQ3;
  // Generate candidate A-sublattice castle nodes around (0,0) and pick the n most central symmetric nodes
  const cands = [];
  for (let q = -3; q <= 3; q++) {
    for (let p = -3; p <= 3; p++) {
      const x = (p + q * 0.5) * D;
      const y = q * (D * SQ3 * 0.5);
      cands.push({ p, q, x, y, d: hyp(x, y) });
    }
  }
  cands.sort((a, b) => (Math.round(a.d * 1e4) - Math.round(b.d * 1e4)) || (a.y - b.y) || (a.x - b.x));
  const picked = cands.slice(0, n);
  // Re-centre bounding box onto map centre (cc, cc)
  const minX = Math.min(...picked.map(a => a.x)), maxX = Math.max(...picked.map(a => a.x));
  const minY = Math.min(...picked.map(a => a.y)), maxY = Math.max(...picked.map(a => a.y));
  const ox = cc - (minX + maxX) / 2, oy = cc - (minY + maxY) / 2;
  const castles = picked.map(a => [
    Math.max(3, Math.min(size - 4, Math.round(a.y + oy - 0.5))),
    Math.max(3, Math.min(size - 4, Math.round(a.x + ox - 0.5))),
  ]);
  const basePts = castles.map(([r, q]) => ({ x: q + 0.5, y: r + 0.5 }));
  // Map each B-sublattice Glade Fork key -> { x, y, bases: Set<idx> }
  const gladeMap = new Map();
  const gladeKey = (gx, gy) => `${Math.round(gx * 2)},${Math.round(gy * 2)}`;
  const rawGladeOffsets = [
    [D * 0.5, -L * 0.5],
    [-D * 0.5, -L * 0.5],
    [0, L],
  ];
  picked.forEach((a, i) => {
    const bx = a.x + ox, by = a.y + oy;
    rawGladeOffsets.forEach(([dx, dy]) => {
      const gx = bx + dx, gy = by + dy;
      const k = gladeKey(gx, gy);
      let g = gladeMap.get(k);
      if (!g) { g = { x: gx, y: gy, bases: new Set(), dirs: [] }; gladeMap.set(k, g); }
      g.bases.add(i);
    });
  });
  // Keep all interior Glade Forks (degree >= 2)
  const glades = [];
  const baseLinks = Array.from({ length: n }, () => new Set());
  const corridors = [];
  const addLink = (bi, gi) => {
    if (baseLinks[bi].has(gi)) return;
    baseLinks[bi].add(gi);
    const b = basePts[bi], g = glades[gi];
    corridors.push({ x0: b.x, y0: b.y, x1: g.x, y1: g.y, w: 1.15 });
  };
  gladeMap.forEach(g => {
    if (g.bases.size >= 2) {
      const gi = glades.length;
      glades.push({
        x: Math.max(2.4, Math.min(size - 2.4, g.x)),
        y: Math.max(2.4, Math.min(size - 2.4, g.y)),
        r: 1.65,
        bases: [...g.bases],
      });
      g.bases.forEach(bi => addLink(bi, gi));
    }
  });
  // Guarantee EVERY edge base also has 3 distinct pathways leading into 3 different glades/segments!
  for (let i = 0; i < n; i++) {
    const b = basePts[i];
    const usedAngles = () => [...baseLinks[i]].map(gi => datan2(glades[gi].y - b.y, glades[gi].x - b.x));
    const angClear = (ang, list) => list.every(a => {
      let da = Math.abs(ang - a);
      if (da > Math.PI) da = 2 * Math.PI - da;
      return da >= 0.72;
    });
    // First try linking to an existing nearby Glade Fork in an open direction
    let guard = 0;
    while (baseLinks[i].size < Math.min(3, n) && guard++ < 6) {
      const uAngs = usedAngles();
      const candGlades = glades.map((g, gi) => ({ gi, d: hyp(g.x - b.x, g.y - b.y), ang: datan2(g.y - b.y, g.x - b.x) }))
        .filter(x => !baseLinks[i].has(x.gi) && x.d <= D * 1.15 && angClear(x.ang, uAngs))
        .sort((a, b2) => a.d - b2.d);
      if (candGlades.length) {
        addLink(i, candGlades[0].gi);
        continue;
      }
      // Otherwise create a perimeter Glade Fork in an unused 120-deg direction and connect it to the nearest other base
      const freeDir = rawGladeOffsets.map(([dx, dy]) => ({ dx, dy, ang: datan2(dy, dx) }))
        .find(o => angClear(o.ang, uAngs));
      if (!freeDir) break;
      const gx = Math.max(2.3, Math.min(size - 2.3, b.x + freeDir.dx * 0.85));
      const gy = Math.max(2.3, Math.min(size - 2.3, b.y + freeDir.dy * 0.85));
      const gi = glades.length;
      glades.push({ x: gx, y: gy, r: 1.55, bases: [i] });
      addLink(i, gi);
      // Link this perimeter glade to the nearest other castle (preferring one that also needs a 3rd path)
      const others = basePts.map((ob, j) => ({ j, d: hyp(ob.x - gx, ob.y - gy), need: baseLinks[j].size < 3 ? 0 : 1 }))
        .filter(o => o.j !== i)
        .sort((a, b2) => (a.need - b2.need) || (a.d - b2.d));
      if (others.length) addLink(others[0].j, gi);
    }
  }
  const clearings = [
    ...basePts.map((b, i) => ({ x: b.x, y: b.y, r: 2.65, seed: i })),
    ...glades.map((g, i) => ({ x: g.x, y: g.y, r: g.r, seed: i + 50 })),
  ];
  return { castles, glades, clearings, corridors };
}
function organic3Castles(n, size) {
  return organic3Honeycomb(n, size).castles;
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
    // Side A (first ceil(n/2) seats) on West flank, Side B (rest) on East flank — evenly aligned on each alliance line
    const leftN = Math.ceil(n / 2), rightN = n - leftN;
    const placeCol = (count, baseCol) => {
      const res = [];
      const pad = count <= 2 ? 6 : 4;
      const topR = pad, botR = size - 1 - pad;
      for (let i = 0; i < count; i++) {
        const r = count <= 1 ? Math.round(c) : Math.round(topR + (botR - topR) * i / (count - 1));
        res.push([r, baseCol]);
      }
      return res;
    };
    return [...placeCol(leftN, 4), ...placeCol(rightN, size - 5)];
  }
  if (id === "figure8") {
    // Elliptical Upper Plateau (y=0.255*N) and Lower Valley (y=0.745*N) aligned strictly inside Option 1's cliffs & stairs.
    // Equal arc-length spacing around each ellipse guarantees mirror symmetry, equal base distribution, and >= 6-tile minimum spacing for all 2..12 players.
    const nTop = Math.ceil(n / 2), nBot = n - nTop;
    const cyTop = size * 0.255 - 0.5, cyBot = size * 0.745 - 0.5;
    const rxTop = size * 0.255, ryTop = size * 0.13;
    const rxBot = size * 0.27, ryBot = size * 0.142;
    const ringOrder = (count, cy, rx, ry) => {
      if (count <= 0) return [];
      const STEPS = 360;
      const pts = [];
      const cum = [0];
      for (let i = 0; i <= STEPS; i++) {
        const a = -Math.PI / 2 + (2 * Math.PI * i) / STEPS;
        const x = c + rx * dcos(a), y = cy + ry * dsin(a);
        pts.push([y, x]);
        if (i > 0) cum.push(cum[i - 1] + hyp(x - pts[i - 1][1], y - pts[i - 1][0]));
      }
      const total = cum[STEPS];
      const atArc = target => {
        let lo = 0, hi = STEPS;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (cum[mid] < target) lo = mid + 1; else hi = mid;
        }
        const idx = Math.max(1, lo);
        const seg = cum[idx] - cum[idx - 1];
        const frac = seg > 1e-9 ? (target - cum[idx - 1]) / seg : 0;
        return [
          Math.max(3, Math.min(size - 4, Math.round(pts[idx - 1][0] + (pts[idx][0] - pts[idx - 1][0]) * frac))),
          Math.max(4, Math.min(size - 5, Math.round(pts[idx - 1][1] + (pts[idx][1] - pts[idx - 1][1]) * frac))),
        ];
      };
      // Order top-to-bottom alternating left/right so Rank 1 holds the peak and left/right flanks stay symmetric
      const order = [0];
      for (let m = 1; m < count / 2; m++) { order.push(count - m); order.push(m); }
      if (count % 2 === 0) order.push(count / 2);
      return order.map(k => atArc((k / count) * total));
    };
    const topSeats = ringOrder(nTop, cyTop, rxTop, ryTop);
    const botSeats = ringOrder(nBot, cyBot, rxBot, ryBot);
    return [...topSeats, ...botSeats];
  }
  return null;
}

// Compute custom tree geometry, hills, and road segments for non-classic maps.
function mapTreeGeom(n, size, castles, mapId) {
  const id = normMapId(mapId);
  const cc = size / 2, half = (size - 1) / 2, Rc = half - 1, sec = 2 * Math.PI / Math.max(2, n), ref = Math.PI / 2;
  const cs = castles && castles.length === n ? castles : null;
  const angKey = a => { let d = a - ref; while (d < -1e-9) d += 2 * Math.PI; while (d >= 2 * Math.PI - 1e-9) d -= 2 * Math.PI; return d; };
  const angs = cs ? cs.map(([r, c]) => datan2(r + 0.5 - cc, c + 0.5 - cc)).sort((a, b) => angKey(a) - angKey(b)) : null;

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
    // Dense cluttered forest carved by a repeatable honeycomb of Base Clearings, 3-way Glade Forks, and grass pathways (no roads, no Hill).
    const hc = organic3Honeycomb(n, size);
    const forestCarve = { clearings: hc.clearings, corridors: hc.corridors, pad: 1.0, organic: true };
    const rim = () => half * 2;
    return { n, cc, half, sec, ref, rim, clumps: [], rho: half * 0.6, mapId: id, forestCarve, roadSegments: [], noRoads: true, hills: [] };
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
      const sc = cs.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const topY = sc[0][0] + 0.5, botY = sc[sc.length - 1][0] + 0.5;
      const railL = Math.round((size - 1) / 2) - dx + 0.5;
      const railR = Math.round((size - 1) / 2) + dx + 0.5;
      const rTop = sc.length >= 3 ? sc[1][0] + 0.5 : topY;
      const rBot = sc.length >= 3 ? sc[sc.length - 2][0] + 0.5 : botY;
      roadSegments.push([[railL, rTop], [railL, rBot]]);
      roadSegments.push([[railR, rTop], [railR, rBot]]);
      roadSegments.push([[railL, rTop], [sc[0][1] + 0.5, topY], [railR, rTop]]);
      roadSegments.push([[railL, rBot], [sc[sc.length - 1][1] + 0.5, botY], [railR, rBot]]);
      for (let i = 1; i < sc.length - 1; i++) {
        const ry = sc[i][0] + 0.5;
        roadSegments.push([[railL, ry], [railR, ry]]);
      }
    }
    return { n, cc, half, sec, ref, rim, clumps, rho: half * 0.6, mapId: id, rectRim, roadSegments, hills: [] };
  }

  if (id === "twosides") {
    // Rounded woodland perimeter leaving crisp rectangular deploy room around evenly aligned West & East fortresses
    const rectRim = { xMin: 1.5, xMax: size - 1.5, yMin: 1.4, yMax: size - 1.4, round: 2.2, wave: 0.35 };
    const rim = () => half * 2;
    const clumps = [];
    // Two long horizontal tree divider belts creating 3 distinct lanes: Top, Mid (through the Hill), and Bottom
    const groveSpan = Math.max(3.3, half * 0.36);
    const beltHalfW = Math.max(2.2, half - 9.4);
    const steps = Math.max(4, Math.round((beltHalfW * 2) / 0.85));
    for (const sign of [-1, 1]) {
      const gy = cc + sign * groveSpan;
      for (let s = 0; s <= steps; s++) {
        const frac = steps ? s / steps : 0.5;
        const bx = (cc - beltHalfW) + frac * (beltHalfW * 2);
        const yOff = (s % 2 === 0 ? -0.32 : 0.32);
        clumps.push({ x: bx, y: gy + yOff, r: 0.40, i: sign < 0 ? 0 : 1, k: s * 2 });
        if (s > 0 && s < steps) {
          clumps.push({ x: bx, y: gy - yOff, r: 0.38, i: sign < 0 ? 0 : 1, k: s * 2 + 1 });
        }
      }
    }
    const roadSegments = [];
    const topLaneY = (1.8 + (cc - groveSpan - 0.6)) / 2;
    const botLaneY = ((size - 1.8) + (cc + groveSpan + 0.6)) / 2;
    if (cs && cs.length >= 2) {
      const west = cs.filter(p => p[1] + 0.5 < cc).sort((a, b) => a[0] - b[0]);
      const east = cs.filter(p => p[1] + 0.5 >= cc).sort((a, b) => a[0] - b[0]);
      if (west.length >= 2) roadSegments.push([[4.5, west[0][0] + 0.5], [4.5, west[west.length - 1][0] + 0.5]]);
      if (east.length >= 2) roadSegments.push([[size - 4.5, east[0][0] + 0.5], [size - 4.5, east[east.length - 1][0] + 0.5]]);
      // Three distinct horizontal lane roads (Top, Mid through Hill, Bottom) connecting West and East flanks
      roadSegments.push([[4.5, topLaneY], [size - 4.5, topLaneY]]);
      roadSegments.push([[4.5, cc], [size - 4.5, cc]]);
      roadSegments.push([[4.5, botLaneY], [size - 4.5, botLaneY]]);
    }
    const lanes = { topY: topLaneY, midY: cc, botY: botLaneY, divTopY: cc - groveSpan, divBotY: cc + groveSpan };
    return { n, cc, half, sec, ref, rim, clumps, rho: half * 0.6, mapId: id, rectRim, roadSegments, lanes, hills: [{ x: cc, y: cc, r: 1.5, name: "The Hill" }] };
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
      for (let i = 0; i < cs.length; i++) {
        const [r, q] = cs[i];
        const cy = r + 0.5 < cc ? cyTop : cyBot;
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

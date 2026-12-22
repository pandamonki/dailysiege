// Map size, castle seats, deployment zones

let N = 17, CENTRE = 8, CASTLE = [15, 8], zoneSet = new Set();
const T = 48;
// map size and castle ring scale with the number of players
// (9 to 12 lords get larger fields, sized so every castle keeps about the same deployment room and distance from its neighbours as with 8)
// Bigger fields (wars starting on or after MAP_V2_FROM): the map is 4 tiles wider and taller, and each lord's field reaches further round the
// castle and forward toward the centre (see zoneFor). Walls are capped at 5 and traps at 4 a battle from then too.
let MAP_V2_FROM = "2026-11-18"; const mapV2For = week => String(week) >= MAP_V2_FROM;
let ZONE_V2 = false; // the layout this device shows uses the bigger fields
function mapSizeFor(n) { return n <= 2 ? 11 : n <= 4 ? 13 : n <= 6 ? 15 : n <= 8 ? 17 : n <= 9 ? 19 : n <= 10 ? 21 : n <= 11 ? 23 : 25; }
// Symmetric integer castle placements for v2 maps: preserves mirror symmetry and minimizes neighbour/centre distance spreads.
const SEAT_V2 = {
  2:  [[22, 12], [2, 12]],
  3:  [[22, 12], [7, 3], [7, 21]],
  4:  [[22, 12], [12, 2], [2, 12], [12, 22]],
  5:  [[22, 12], [15, 2], [4, 6], [4, 18], [15, 22]],
  6:  [[22, 12], [17, 3], [7, 3], [2, 12], [7, 21], [17, 21]],
  7:  [[22, 12], [18, 4], [10, 2], [3, 8], [3, 16], [10, 22], [18, 20]],
  8:  [[22, 12], [19, 5], [12, 2], [5, 5], [2, 12], [5, 19], [12, 22], [19, 19]],
  9:  [[22, 12], [20, 6], [14, 2], [7, 3], [3, 9], [3, 15], [7, 21], [14, 22], [20, 18]],
  10: [[22, 12], [20, 6], [15, 2], [9, 2], [4, 6], [2, 12], [4, 18], [9, 22], [15, 22], [20, 18]],
  11: [[25, 13], [23, 6], [18, 2], [11, 1], [5, 4], [1, 10], [1, 16], [5, 22], [11, 25], [18, 24], [23, 20]],
  12: [[27, 14], [24, 8], [20, 3], [14, 1], [8, 3], [4, 8], [1, 14], [4, 20], [8, 25], [14, 27], [20, 25], [24, 20]],
};
function seatLayout(n, v2) {
  const size = v2 ? Math.max(25, mapSizeFor(n) + 4) : mapSizeFor(n), c = (size - 1) / 2, R = c - 1;
  if (v2 && SEAT_V2[n]) return { N: size, castles: SEAT_V2[n].map(p => [p[0], p[1]]), v2: true };
  const castles = [];
  for (let i = 0; i < n; i++) { const a = Math.PI / 2 + 2 * Math.PI * i / n; castles.push([Math.round(c + R * dsin(a)), Math.round(c + R * dcos(a))]); }
  return { N: size, castles, ...(v2 ? { v2: true } : {}) };
}
// Trees. One definition, used by the map drawing and by the battle rules (from TREES_V1_FROM the forest is solid), so what you see is what blocks you.
// The forest rim lies outside a smooth boundary at distance rim(angle) from the centre: it starts just behind the castles and bulges a little way in between each pair of bases.
// A small blockade of three trees stands between each pair too, centred midway between the actual placed castles.
let TREES_V1_FROM = "2026-11-16"; const treesV1For = d => String(d) >= TREES_V1_FROM;
function treeGeom(n, size, castles) {
  n = Math.max(2, n); const cc = size / 2, half = (size - 1) / 2, Rc = half - 1, sec = 2 * Math.PI / n, ref = Math.PI / 2;
  const rim = th => { const v = (1 - dcos(n * (th - ref))) / 2; return half + .7 - 1.4 * v * Math.sqrt(v); };
  const isV2 = size > mapSizeFor(n);
  const cs = isV2 ? (castles && castles.length === n ? castles : seatLayout(n, true).castles) : null;
  const angs = cs ? cs.map(([r, c]) => datan2(r + .5 - cc, c + .5 - cc)) : null;
  // Five trunks bend gently back between the castles. The same centres drive
  // movement, placement, the gate approach and both battlefield views.
  let rho = Math.min(Rc - .5, Math.max(3.2, .55 * Rc) + 1);
  const clumps = [], grove = [[-.14, -.47], [.10, -.20], [.57, 0], [.10, .20], [-.14, .47]], mids = [];
  for (let i = 0; i < n; i++) {
    let am = ref + (i + .5) * sec;
    if (angs) {
      const a1 = angs[i], a2 = angs[(i + 1) % n];
      let da = a2 - a1; while (da <= 0) da += 2 * Math.PI; while (da > 2 * Math.PI) da -= 2 * Math.PI;
      am = a1 + da / 2;
    }
    mids.push([dcos(am), dsin(am)]);
  }
  // Guarantee a minimum open base clearing around every castle across all map sizes (n=2..12)
  // by pulling the symmetric grove ring gently inward toward the centre while keeping a >2-tile gate.
  if (cs) {
    for (let step = 0; step < 12; step++) {
      let tooClose = false;
      for (const [ux, uy] of mids) {
        for (const [back, across] of grove) {
          const rad = rho + back, tx = cc + ux * rad - uy * across, ty = cc + uy * rad + ux * across;
          for (const [cr, cq] of cs) if (hyp(tx - (cq + .5), ty - (cr + .5)) < 3.5) { tooClose = true; break; }
          if (tooClose) break;
        }
        if (tooClose) break;
      }
      if (!tooClose || rho <= 3.0) break;
      rho -= 0.25;
    }
  }
  mids.forEach(([ux, uy], i) => {
    grove.forEach(([back, across], k) => {
      const rad = rho + back;
      clumps.push({ x: cc + ux * rad - uy * across, y: cc + uy * rad + ux * across, r: .38, i, k });
    });
  });
  return { n, cc, half, sec, ref, rim, clumps, rho };
}
// a tile whose middle stands in the trees (a blockade or the forest rim): nothing can be placed there in planning
function treeTile(r, c, n, size) {
  const G = treeGeom(n, size), x = c + .5, y = r + .5;
  if (G.clumps.some(k => hyp(x - k.x, y - k.y) < k.r + .22)) return true; // only the tiles a trunk stands on
  const dx = x - G.cc, dy = y - G.cc, rr = hyp(dx, dy); return rr > G.half - 1.5 && rr > G.rim(datan2(dy, dx)) - .2;
}
// Equal fields (v2): every lord in a war gets the same number of tiles. Each field (minus tiles a tree trunk stands on) is trimmed to the size of
// the smallest one, dropping first the tiles furthest from a point just in front of the castle, so the back corners go before the road.
// Only where lords may build changes; the map, castles, roads and trees stay where they are.
const ZONE_EQ = new Map();
function zoneFor(castle, size, all, v2) {
  const raw = zoneRaw(castle, size, all, v2); if (!v2 || !all || all.length < 2) return raw;
  const n = all.length, usable = (cs) => [...zoneRaw(cs, size, all, true)].filter(k => { const [a, b] = k.split(",").map(Number); return !treeTile(a, b, n, size); });
  const key = size + "|" + all.map(x => x.join(",")).join(";");
  let min = ZONE_EQ.get(key); if (min == null) { min = Math.min(...all.map(cs => usable(cs).length)); ZONE_EQ.set(key, min); if (ZONE_EQ.size > 50) ZONE_EQ.clear(); }
  const [r, c] = castle, ctr = (size - 1) / 2, dy = ctr - r, dx = ctr - c, L = Math.sqrt(dx * dx + dy * dy) || 1, fy = r + dy / L * 1.5, fx = c + dx / L * 1.5;
  const keep = usable(castle).map(k => { const [a, b] = k.split(",").map(Number); return [k, hyp(a - fy, b - fx)]; }).sort((p, q) => p[1] - q[1] || (p[0] < q[0] ? -1 : 1)).slice(0, min);
  return new Set(keep.map(x => x[0]));
}
function zoneRaw([r, c], size, all, v2) {
  // the deployment field: a ring around the castle plus the old forward patch, shared fairly with neighbours, never the centre
  const ctr = (size - 1) / 2, dy = ctr - r, dx = ctr - c, L = Math.sqrt(dx * dx + dy * dy) || 1, F = v2 ? 2.1 : 1.7, zy = r + dy / L * F, zx = c + dx / L * F, z = new Set();
  const RF = v2 ? 2.8 : 2.25, RR = v2 ? 4.0 : 3.3, uy = dy / L, ux = dx / L;
  for (let rr = 0; rr < size; rr++) for (let cc = 0; cc < size; cc++) {
    if (rr === r && cc === c) continue;
    if (v2 && (rr - r) * uy + (cc - c) * ux > 4.5) continue; // the bigger field stops three rows in front of the castle's ring
    if (!(hyp(rr - zy, cc - zx) <= RF || hyp(rr - r, cc - c) <= RR)) continue;
    if (hyp(rr - ctr, cc - ctr) <= 1.3) continue;
    if (all) {
      const mine = hyp(rr - r, cc - c); let ok = true;
      for (const [or, oc] of all) { if (or === r && oc === c) continue; if (or === rr && oc === cc) { ok = false; break; } const dd = hyp(rr - or, cc - oc); if (dd < mine - 1e-9 || (Math.abs(dd - mine) <= 1e-9 && or * 100 + oc < r * 100 + c)) { ok = false; break; } }
      if (!ok) continue;
    }
    z.add(`${rr},${cc}`);
  }
  return z;
}
function armySpots([r, c], size) {
  const ctr = (size - 1) / 2, dy = ctr - r, dx = ctr - c, L = Math.sqrt(dx * dx + dy * dy) || 1, uy = dy / L, ux = dx / L, py = ux, px = -uy;
  const at = (f, sd) => [Math.round(r + uy * f + py * sd), Math.round(c + ux * f + px * sd)];
  return { champ: at(2.2, 0), units: [at(2.2, -1.1), at(2.2, 1.1), at(1.2, 0)] };
}
// zones v1: the default spots for soldiers, one per job in the order asked (e.g. ["front", "front", "guard"]): in each, the free tile of
// that zone nearest the hero's spot. zone: the castle's deploy tiles (a Set of "r,c"). Falls back to armySpots when a zone has no tile.
function zoneSpots([r, c], size, zone, jobs) {
  const sp = armySpots([r, c], size), used = new Set([sp.champ.join(","), `${r},${c}`]), tiles = [...zone].map(k => k.split(",").map(Number));
  const pick = z => { const best = tiles.filter(([a, b]) => !used.has(`${a},${b}`) && zoneOfTile(r, c, a, b) === z).sort((p, q) => (hyp(p[0] - sp.champ[0], p[1] - sp.champ[1]) - hyp(q[0] - sp.champ[0], q[1] - sp.champ[1])) || (p[0] - q[0]) || (p[1] - q[1]))[0];
    if (best) used.add(best.join(",")); return best || null; };
  return { champ: sp.champ, units: jobs.map(pick).map((t, i) => t || sp.units[i % sp.units.length]) };
}
// Deterministic rotation + translation of a lord's placed pieces from an older castle/map size to their new castle/map size.
// Keeps rivals' armies visible & inspectable, test simulations accurate, and carried-forward orders intact across any mid-war map resize.
function remapPiecesToCastle(pieces, oldCastle, oldN, newCastle, newN, newZone) {
  if (!Array.isArray(pieces) || !pieces.length || !newCastle || !newZone || !newZone.size) return pieces || [];
  const same = oldCastle && oldCastle[0] === newCastle[0] && oldCastle[1] === newCastle[1] && (!oldN || oldN === newN);
  if (same && pieces.every(pc => pc.kind === "wall" ? wallTiles(pc.r, pc.c, pc.dir).every(([a, b]) => newZone.has(`${a},${b}`)) : newZone.has(`${pc.r},${pc.c}`))) return pieces;
  const oc = oldCastle || newCastle, oN = oldN || newN;
  const a0 = datan2((oN - 1) / 2 - oc[0], (oN - 1) / 2 - oc[1]);
  const a1 = datan2((newN - 1) / 2 - newCastle[0], (newN - 1) / 2 - newCastle[1]);
  const da = a1 - a0, ca = dcos(da), sa = dsin(da);
  const zoneCoords = [...newZone].map(k => k.split(",").map(Number)).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const used = new Map(), trapAt = new Map();
  const groundTrap = pc => pc.kind === "trap" && pc.type !== "tower";
  pieces.forEach((pc, idx) => { if (groundTrap(pc)) trapAt.set(`${pc.r},${pc.c}`, idx); });
  // Resolve conflicts in the same order for saved plans and placement maps, regardless
  // of Firestore map-key order. Move paired traps with their units and lone traps last.
  const order = pieces.map((pc, idx) => ({ pc, idx, prio: pc.kind === "champ" ? 0 : groundTrap(pc) ? 3 : pc.kind === "wall" ? 2 : 1 }))
    .sort((a, b) => a.prio - b.prio || a.pc.r - b.pc.r || a.pc.c - b.pc.c);
  const out = new Array(pieces.length);
  for (const { pc, idx } of order) {
    if (out[idx]) continue;
    // Only a full field needs to put a separate trap under an untrapped unit.
    const share = groundTrap(pc) && used.size === zoneCoords.length;
    const dr = pc.r - oc[0], dc = pc.c - oc[1];
    // atan2 takes y then x. Rows are y and columns are x.
    const ir = newCastle[0] + dr * ca + dc * sa;
    const ic = newCastle[1] + dc * ca - dr * sa;
    const job = zoneOfTile(oc[0], oc[1], pc.r, pc.c);
    let best = null, bestDist = Infinity, bestJob = false;
    for (const [r, c] of zoneCoords) {
      const tile = `${r},${c}`;
      if (share ? !used.get(tile) : used.has(tile)) continue;
      if (pc.kind === "wall" && !wallTiles(r, c, pc.dir).every(([a, b]) => newZone.has(`${a},${b}`))) continue;
      const matches = zoneOfTile(newCastle[0], newCastle[1], r, c) === job;
      const dist = (r - ir) * (r - ir) + (c - ic) * (c - ic);
      if (matches !== bestJob ? matches : dist < bestDist) {
        best = { ...pc, r, c };
        bestDist = dist;
        bestJob = matches;
      }
    }
    if (best) {
      const unit = pc.kind === "champ" || pc.kind === "unit";
      const trapIdx = unit ? trapAt.get(`${pc.r},${pc.c}`) : undefined;
      used.set(`${best.r},${best.c}`, unit && trapIdx == null);
      out[idx] = best;
      if (trapIdx != null) out[trapIdx] = { ...pieces[trapIdx], r: best.r, c: best.c };
    }
  }
  return out.filter(Boolean);
}
function remapPlaceMap(place, walls, oldCastle, oldN, newCastle, newN, newZone, traps = []) {
  if (!place || !newCastle || !newZone || !newZone.size) return place || {};
  const wallById = Object.fromEntries((walls || []).map(w => [w.id, w]));
  const towers = new Set(traps.filter(t => t.type === "tower").map(t => t.id));
  const arr = Object.entries(place).map(([k, ref]) => {
    const [r, c] = k.split(",").map(Number), w = wallById[ref];
    if (towers.has(ref)) return { kind: "trap", type: "tower", r, c, ref };
    return { kind: w ? "wall" : ref === "champ" ? "champ" : "unit", r, c, ref, ...(w ? { dir: w.dir } : {}) };
  }).filter(pc => Number.isFinite(pc.r) && Number.isFinite(pc.c));
  for (const trap of traps) {
    if (trap.type === "tower" || !trap.tile) continue;
    const [r, c] = trap.tile.split(",").map(Number);
    if (Number.isFinite(r) && Number.isFinite(c)) arr.push({ kind: "trap", type: trap.type, r, c, trap });
    delete trap.tile;
  }
  const mapped = remapPiecesToCastle(arr, oldCastle, oldN, newCastle, newN, newZone);
  const next = {};
  mapped.forEach(pc => {
    if (pc.trap) { pc.trap.tile = `${pc.r},${pc.c}`; return; }
    next[`${pc.r},${pc.c}`] = pc.ref;
    if (pc.kind === "wall" && wallById[pc.ref] && pc.dir) wallById[pc.ref].dir = pc.dir;
  });
  return next;
}
// A reopened draft, the reset position and the last seal can all contain different
// pieces. Each must be moved from its own recorded castle, even on an offline phone.
function remapSavedOrder(plan, oldCastle, oldN, newCastle, newN, newZone) {
  if (!Array.isArray(plan?.pieces)) return;
  plan.pieces = remapPiecesToCastle(plan.pieces, plan.castle || oldCastle, plan.mapN || oldN, newCastle, newN, newZone);
  plan.castle = newCastle.slice();
  plan.mapN = newN;
}
function remapPlanningState(state, oldCastle, oldN, newCastle, newN, newZone) {
  for (const st of [state, state.daySnap, state.sealedStart]) {
    if (!st?.place) continue;
    st.place = remapPlaceMap(st.place, st.walls, st.placeCastle || oldCastle, st.placeN || oldN, newCastle, newN, newZone, st.traps);
    st.placeCastle = newCastle.slice();
    st.placeN = newN;
  }
  remapSavedOrder(state.sealedSnap, oldCastle, oldN, newCastle, newN, newZone);
}

// ================= seat layout =================
let W = N * T, MID = (CENTRE + .5) * T, castleTiles = [], roadTiles = new Set(), occupied = new Set(), RARMY = [];
const UTYPES = Object.keys(UNITS).filter(k => !UNITS[k].engine && !UNITS[k].merc && !UNITS[k].tower); // rival lords draw their ordinary soldiers from these; siege engines are added on purpose (see lordBotPlan)
const ENGINES = Object.keys(UNITS).filter(k => UNITS[k].engine);
const seeArmies = () => DAY > 1;
let MY_NAME = "You";
const myName = () => MY_NAME; // day 1: only castles are known; later days show yesterday's armies
let _layoutBgKey = "";
function applyLayout(size, myCastle, others, v2, { planning = true } = {}) {
  ZONE_V2 = !!v2; N = size; CENTRE = (N - 1) / 2; CASTLE = myCastle; zoneSet = zoneFor(myCastle, N, [myCastle, ...others], ZONE_V2); zoneSet.forEach(k => { const [a, b] = k.split(",").map(Number); if (treeTile(a, b, others.length + 1, N)) zoneSet.delete(k); }); // no placing soldiers in the trees
  W = N * T; MID = (CENTRE + .5) * T;
  castleTiles = [CASTLE, ...others];
  roadTiles = new Set();
  castleTiles.forEach(([r, c]) => { for (let i = 0; i <= 40; i++) { const t = i / 40; roadTiles.add(`${Math.round(r + (CENTRE - r) * t)},${Math.round(c + (CENTRE - c) * t)}`); } });
  occupied = new Set(RARMY.map(u => `${u.r},${u.c}`));
  if (window.__mapReady) {
    const key = [size, myCastle.join(","), others.map(p => p.join(",")).join(";"), ZONE_V2 ? 1 : 0, [...occupied].sort().join(";"), typeof festiveMapNow === "function" && festiveMapNow() ? 1 : 0].join("|");
    if (!bg || key !== _layoutBgKey) { _layoutBgKey = key; bg = null; resize(true); }
  }
  if (planning && window.__stateReady) sanitizePlace();
}

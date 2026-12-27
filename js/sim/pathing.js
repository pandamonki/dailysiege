// Holistic deterministic A* pathfinding for battle units.
// Computes global routes around trees, castles, anchored towers, and walls,
// weighing enemy-wall breach time against walking detour time.
// Classic script sharing global scope; strictly deterministic (integer A* costs,
// deterministic tie-breaking, no forbidden Math/Date/DOM APIs).

function createPathfinder({ NN, TG, treeHit, walls, getWallDiags, ents, P, baseOwner, hostile, sdOn, sd, wallDps, WV2 }) {
  const N2 = NN * NN;
  const lo = TG ? 1 : 0;

  // Static terrain grid: 0 = open, 1 = tree-blocked, 2 = tree-grazing (soft penalty)
  const terrain = new Uint8Array(N2);
  if (TG) {
    for (let r = 0; r < NN; r++) {
      for (let c = 0; c < NN; c++) {
        const k = r * NN + c;
        if (r < lo || c < lo || r >= NN - lo || c >= NN - lo) { terrain[k] = 1; continue; }
        const cx = c + .5, cy = r + .5;
        if (treeHit(cx, cy)) { terrain[k] = 1; continue; }
        let hits = 0;
        if (treeHit(cx - .22, cy - .22)) hits++;
        if (treeHit(cx + .22, cy - .22)) hits++;
        if (treeHit(cx - .22, cy + .22)) hits++;
        if (treeHit(cx + .22, cy + .22)) hits++;
        if (hits >= 3) terrain[k] = 1;
        else if (hits >= 1) terrain[k] = 2;
      }
    }
    // Add soft grazing penalty to cardinal neighbours of tree tiles so units arc cleanly
    for (let r = lo; r < NN - lo; r++) {
      for (let c = lo; c < NN - lo; c++) {
        const k = r * NN + c;
        if (terrain[k] !== 0) continue;
        if (terrain[k - NN] === 1 || terrain[k + NN] === 1 || terrain[k - 1] === 1 || terrain[k + 1] === 1) {
          terrain[k] = 2;
        }
      }
    }
  }

  // Base owner tile index lookup for fast third-party hostile-base avoidance
  const ownerAt = new Array(N2).fill(null);
  if (baseOwner) {
    baseOwner.forEach((pid, key) => {
      const parts = key.split(",");
      const r = Number(parts[0]), c = Number(parts[1]);
      if (r >= 0 && c >= 0 && r < NN && c < NN) ownerAt[r * NN + c] = pid;
    });
  }

  // Dynamic obstacle layer (synced lazily when navVer or walls.length changes)
  let navVer = 1, syncedVer = 0, lastWallsLen = -1;
  const wallGrid = new Array(N2).fill(null);     // alive wall object on tile k, or null
  const bldgGrid = new Array(N2).fill(null);     // alive castle or anchored tower entity on tile k, or null
  const sdBlocked = new Uint8Array(N2);          // 1 if outside sudden death ring

  function bump() { navVer++; }
  function version() {
    if (walls.length !== lastWallsLen) { lastWallsLen = walls.length; navVer++; }
    return navVer;
  }

  function sync() {
    const v = version();
    if (syncedVer === v) return;
    syncedVer = v;
    wallGrid.fill(null);
    bldgGrid.fill(null);
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      if (w.hp > 0 && w.y0 >= 0 && w.x0 >= 0 && w.y0 < NN && w.x0 < NN) {
        wallGrid[w.y0 * NN + w.x0] = w;
      }
    }
    for (let i = 0; i < ents.length; i++) {
      const en = ents[i];
      if (en.dead) continue;
      if (en.kind === "castle" || en.anchor) {
        const bx = en.anchor ? en.anchor[0] : en.x;
        const by = en.anchor ? en.anchor[1] : en.y;
        const r = Math.floor(by), c = Math.floor(bx);
        if (r >= 0 && c >= 0 && r < NN && c < NN) bldgGrid[r * NN + c] = en;
      }
    }
    sdBlocked.fill(0);
    if (sdOn()) {
      const sdObj = sd();
      if (sdObj && sdObj.r > 0) {
        const ax = NN / 2, ay = NN / 2, lim = sdObj.r - .15;
        for (let r = 0; r < NN; r++) {
          for (let c = 0; c < NN; c++) {
            if (hyp(c + .5 - ax, r + .5 - ay) > lim) sdBlocked[r * NN + c] = 1;
          }
        }
      }
    }
  }

  // Pre-allocated A* working buffers (zero GC per search)
  const gScore = new Int32Array(N2);
  const parent = new Int32Array(N2);
  const seen = new Int32Array(N2);
  const closed = new Int32Array(N2);
  // Binary min-heap storing (f, h, k) in parallel arrays
  const heapCap = N2 * 4 + 16;
  const heapF = new Int32Array(heapCap);
  const heapH = new Int32Array(heapCap);
  const heapK = new Int32Array(heapCap);
  let searchId = 0;

  // 8 directions: 4 cardinal (cost 10), 4 diagonal (cost 14)
  const DIRS = [
    [1, 0, 10, 0], [-1, 0, 10, 0], [0, 1, 10, 0], [0, -1, 10, 0],
    [1, 1, 14, 1], [1, -1, 14, 1], [-1, 1, 14, 1], [-1, -1, 14, 1],
  ];

  const cl = v => Math.max(0, Math.min(NN - 1, Math.floor(v)));
  const octile = (r1, c1, r2, c2) => {
    const dr = Math.abs(r1 - r2), dc = Math.abs(c1 - c2);
    return 10 * (dr + dc) - 6 * (dr < dc ? dr : dc);
  };

  // Slab test for segment vs axis-aligned box
  function segBox(x0, y0, x1, y1, cx, cy, lx, ly) {
    let tlo = 0, thi = 1;
    const dx = x1 - x0, dy = y1 - y0;
    const ox = x0 - cx, oy = y0 - cy;
    if (Math.abs(dx) < 1e-9) { if (Math.abs(ox) >= lx) return false; }
    else {
      let t1 = (-lx - ox) / dx, t2 = (lx - ox) / dx;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      if (t1 > tlo) tlo = t1;
      if (t2 < thi) thi = t2;
      if (tlo >= thi) return false;
    }
    if (Math.abs(dy) < 1e-9) { if (Math.abs(oy) >= ly) return false; }
    else {
      let t1 = (-ly - oy) / dy, t2 = (ly - oy) / dy;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      if (t1 > tlo) tlo = t1;
      if (t2 < thi) thi = t2;
      if (tlo >= thi) return false;
    }
    return true;
  }

  // Fast grid-based line-of-sight check between (x0, y0) and (x1, y1).
  // Uses precomputed terrain, wallGrid, and bldgGrid (O(dist) array lookups, no treeHit/trig).
  function losClear(e, x0, y0, x1, y1, goalObj, ignoreEnemyWalls) {
    const dx = x1 - x0, dy = y1 - y0;
    const dist = hyp(dx, dy);
    if (dist < .05) return true;
    sync();
    const sr = cl(y0), sc = cl(x0), tr = cl(y1), tc = cl(x1);
    const steps = Math.max(1, Math.ceil(dist * 2.5));
    const inv = 1 / steps;
    let prevR = sr, prevC = sc;
    for (let i = 1; i <= steps; i++) {
      const frac = i * inv;
      const px = x0 + dx * frac, py = y0 + dy * frac;
      const r = cl(py), c = cl(px);
      if (r === prevR && c === prevC) continue;
      // Check diagonal corner crossing
      if (r !== prevR && c !== prevC) {
        const kA = prevR * NN + c, kB = r * NN + prevC;
        if (terrain[kA] === 1 || terrain[kB] === 1 || sdBlocked[kA] || sdBlocked[kB]) return false;
        const wA = wallGrid[kA], wB = wallGrid[kB];
        if (wA && (hostile(e.pid, wA.pid) ? !ignoreEnemyWalls : WV2)) return false;
        if (wB && (hostile(e.pid, wB.pid) ? !ignoreEnemyWalls : WV2)) return false;
        const bA = bldgGrid[kA], bB = bldgGrid[kB];
        if ((bA && bA !== goalObj) || (bB && bB !== goalObj)) return false;
      }
      prevR = r; prevC = c;
      if (r === tr && c === tc) {
        // Goal tile itself: allow if it's our target building, otherwise still check walls/trees
        const w = wallGrid[r * NN + c];
        if (w && (hostile(e.pid, w.pid) ? !ignoreEnemyWalls : WV2)) return false;
        continue;
      }
      const k = r * NN + c;
      if (terrain[k] === 1 || sdBlocked[k]) return false;
      const b = bldgGrid[k];
      if (b && b !== goalObj) return false;
      const w = wallGrid[k];
      if (w && (hostile(e.pid, w.pid) ? !ignoreEnemyWalls : WV2)) return false;
    }
    return true;
  }

  // Smooth a tile path once using greedy line-of-sight string-pulling so units walk
  // directly between corner waypoints without per-tick raycasts.
  function smoothPath(e, startX, startY, pts, goalObj, avoidThirdParty) {
    if (!pts || pts.length <= 2) return pts;
    const out = [];
    let curX = startX, curY = startY, i = 0;
    const maxStep = avoidThirdParty ? 3 : 10;
    while (i < pts.length) {
      let best = i;
      const lim = Math.min(pts.length - 1, i + maxStep);
      for (let j = lim; j > i; j--) {
        if (losClear(e, curX, curY, pts[j][0], pts[j][1], goalObj, false)) {
          best = j;
          break;
        }
      }
      out.push(pts[best]);
      curX = pts[best][0];
      curY = pts[best][1];
      i = best + 1;
    }
    return out;
  }

  // Compute integer A* breach cost for an enemy wall tile based on unit wall DPS & move speed.
  // Returns -1 if unit cannot break walls (e.g. Cleric, non-breaker siege engine).
  // Powder Carts route around gaps within ~10 extra tiles, otherwise detonate on the wall to blow it open.
  function enemyWallCost(e, w) {
    if (e.cart) return 100;
    if (e.healer || !(e.atk > 0) || ((e.ram || e.cat) && !e.breaker)) return -1;
    const dps = wallDps(e, w);
    if (!(dps > 0)) return -1;
    const spd = Math.max(.4, e.spd || 1);
    const secs = w.hp / dps;
    // Equivalent walking tiles * 10 (integer A* scale)
    let tiles = secs * spd;
    // Raiders and siege breakers get a slight eagerness factor to hack through rather than over-detour
    if (e.breaker) tiles *= .45;
    else if (e.key === "raider") tiles *= .7;
    const cost = Math.round(tiles * 10);
    // Clamp so normal units still detour around reasonable blockades (up to ~16 tiles)
    // while breaching huge/complete blockades or damaged walls
    const minCost = e.breaker ? 5 : 12;
    const maxCost = e.breaker ? 40 : e.key === "raider" ? 110 : 170;
    return Math.max(minCost, Math.min(maxCost, cost));
  }

  // Run weighted 8-directional A* from (e.x, e.y) to (gx, gy).
  // Returns { pts: [[x,y], ...], breachWall: wallOrNull, trappedFriendly: bool } or null.
  function findPath(e, gx, gy, goalObj, avoidThirdParty) {
    sync();
    const sr = cl(e.y), sc = cl(e.x), tr = cl(gy), tc = cl(gx);
    const sk = sr * NN + sc, tk = tr * NN + tc;
    if (sk === tk) return { pts: [[gx, gy]], breachWall: null, trappedFriendly: false };

    const goalPid = goalObj && goalObj.pid ? goalObj.pid : null;
    const goalDr = tr - sr, goalDc = tc - sc;
    // Rotationally symmetric cross-product tie-breaker: prefers tiles closest to the straight start->goal line
    const crossTie = (r, c) => Math.abs((c - sc) * goalDr - (r - sr) * goalDc);
    const sid = ++searchId;
    let hSize = 0;

    function push(f, h, k) {
      let i = hSize++;
      heapF[i] = f; heapH[i] = h; heapK[i] = k;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heapF[i] < heapF[p] || (heapF[i] === heapF[p] && (heapH[i] < heapH[p] || (heapH[i] === heapH[p] && heapK[i] < heapK[p])))) {
          let tmp = heapF[i]; heapF[i] = heapF[p]; heapF[p] = tmp;
          tmp = heapH[i]; heapH[i] = heapH[p]; heapH[p] = tmp;
          tmp = heapK[i]; heapK[i] = heapK[p]; heapK[p] = tmp;
          i = p;
        } else break;
      }
    }

    function pop() {
      const topK = heapK[0];
      hSize--;
      if (hSize > 0) {
        heapF[0] = heapF[hSize]; heapH[0] = heapH[hSize]; heapK[0] = heapK[hSize];
        let i = 0;
        for (;;) {
          let l = (i << 1) + 1, r = l + 1, best = i;
          if (l < hSize && (heapF[l] < heapF[best] || (heapF[l] === heapF[best] && (heapH[l] < heapH[best] || (heapH[l] === heapH[best] && heapK[l] < heapK[best]))))) best = l;
          if (r < hSize && (heapF[r] < heapF[best] || (heapF[r] === heapF[best] && (heapH[r] < heapH[best] || (heapH[r] === heapH[best] && heapK[r] < heapK[best]))))) best = r;
          if (best === i) break;
          let tmp = heapF[i]; heapF[i] = heapF[best]; heapF[best] = tmp;
          tmp = heapH[i]; heapH[i] = heapH[best]; heapH[best] = tmp;
          tmp = heapK[i]; heapK[i] = heapK[best]; heapK[best] = tmp;
          i = best;
        }
      }
      return topK;
    }

    // Tile hard-impassable check for corner-cutting (diagonal needs both cardinal neighbours clear)
    function cardinalClear(k) {
      if (terrain[k] === 1 || sdBlocked[k]) return false;
      if (bldgGrid[k] && bldgGrid[k] !== goalObj) return false;
      if (wallGrid[k]) return false;
      return true;
    }

    // Step cost into tile k2 (returns -1 if impassable)
    function tileExtraCost(k2) {
      if (k2 !== tk) {
        if (terrain[k2] === 1 || sdBlocked[k2]) return -1;
        const b = bldgGrid[k2];
        if (b && b !== goalObj) return -1;
      }
      const w = wallGrid[k2];
      if (w) {
        if (!hostile(e.pid, w.pid)) {
          if (WV2) return -1; // friendly wall is impassable under WV2
        } else {
          const wc = enemyWallCost(e, w);
          if (wc < 0) return -1;
          return wc;
        }
      }
      let extra = terrain[k2] === 2 ? 3 : 0;
      if (avoidThirdParty) {
        const own = ownerAt[k2];
        if (own && own !== e.pid && own !== goalPid && hostile(e.pid, own) && P[own] && P[own].alive) {
          extra += 14;
        }
      }
      return extra;
    }

    const h0 = octile(sr, sc, tr, tc);
    seen[sk] = sid;
    gScore[sk] = 0;
    parent[sk] = -1;
    push(h0, h0, sk);

    let bestK = sk, bestH = h0, reached = false, touchedFriendlyWall = false;

    while (hSize > 0) {
      const k = pop();
      if (closed[k] === sid) continue;
      closed[k] = sid;

      if (k === tk) { reached = true; bestK = k; break; }

      const r = Math.floor(k / NN), c = k % NN;
      const gCur = gScore[k];

      for (let d = 0; d < 8; d++) {
        const dir = DIRS[d];
        const r2 = r + dir[0], c2 = c + dir[1];
        if (r2 < 0 || c2 < 0 || r2 >= NN || c2 >= NN) continue;
        const k2 = r2 * NN + c2;
        if (closed[k2] === sid) continue;

        // Prevent diagonal corner cutting across walls, trees, or buildings
        if (dir[3]) {
          if (!cardinalClear(r * NN + c2) || !cardinalClear(r2 * NN + c)) continue;
        }

        const extra = tileExtraCost(k2);
        if (extra < 0) {
          if (wallGrid[k2] && !hostile(e.pid, wallGrid[k2].pid)) touchedFriendlyWall = true;
          continue;
        }

        const ng = gCur + dir[2] + extra;
        if (seen[k2] !== sid || ng < gScore[k2]) {
          seen[k2] = sid;
          gScore[k2] = ng;
          parent[k2] = k;
          const h2 = octile(r2, c2, tr, tc);
          if (h2 < bestH) { bestH = h2; bestK = k2; }
          push(ng + h2, h2 * 64 + Math.min(63, crossTie(r2, c2)), k2);
        }
      }
    }

    // Reconstruct path from bestK (either exact goal or closest reachable tile)
    if (bestK === sk) {
      return { pts: null, breachWall: null, trappedFriendly: !reached && touchedFriendlyWall };
    }

    const rev = [];
    let firstEnemyWall = null;
    for (let cur = bestK; cur !== -1 && cur !== sk; cur = parent[cur]) {
      rev.push(cur);
    }
    rev.reverse();

    const pts = [];
    for (let i = 0; i < rev.length; i++) {
      const k = rev[i];
      const w = wallGrid[k];
      if (!firstEnemyWall && w && hostile(e.pid, w.pid)) firstEnemyWall = w;
      pts.push([(k % NN) + .5, Math.floor(k / NN) + .5]);
    }
    // Replace final tile center with exact goal coordinates if we reached the goal tile
    if (reached && pts.length) {
      pts[pts.length - 1] = [gx, gy];
    }

    const smoothed = smoothPath(e, e.x, e.y, pts, goalObj, avoidThirdParty);
    return { pts: smoothed, breachWall: firstEnemyWall, trappedFriendly: !reached && touchedFriendlyWall && bestH > 14 };
  }

  return { bump, version, sync, losClear, findPath, segBox };
}

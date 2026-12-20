#!/usr/bin/env node
// Simulation performance benchmark across 4, 8, 10, and 12-lord battles (fast server mode & full client replay mode).
// Usage: node tools/bench-sim.mjs
import { performance } from "node:perf_hooks";
import { loadSim } from "./load-sim.mjs";

const sim = loadSim({ strict: true });

function benchSize(n, runs, fast) {
  const times = [];
  let totalFrames = 0, totalBytes = 0;
  for (let r = 0; r < runs; r++) {
    const seed = 9001 + n * 100 + r;
    const t0 = performance.now();
    const out = sim.run(`(() => {
      const L = seatLayout(${n}, true);
      const ids = Array.from({ length: ${n} }, (_, i) => "b" + i);
      const clsList = ["warrior", "mage", "archer", "shaman", "rogue"];
      const plans = ids.map((uid, i) => {
        const zone = zoneFor(L.castles[i], L.N, L.castles, L.v2);
        const p = lordBotPlan({ uid, cls: clsList[i % clsList.length], i, ids, L, zone, dayNo: 4, lvl: 8, v2: true, v3: true, fair: true, pick: true, ranks: {}, sup: true, defV2: true, zv: true });
        return Object.assign(p, { pid: uid, name: uid, color: SEAT_COLORS[i % SEAT_COLORS.length], castle: L.castles[i], level: 8, trapV2: true, sdV2: true, wallV2: true, engV2: true, ordV2: true, skV2: true, waveV2: true, waveV3: true, waveV4: true, balV5: true, itemV5: true, itemV6: true, shellV2: true, survV1: true, siegeV1: true, lvlV2: true, timeV1: true, tuneV1: true, zoneV1: true });
      });
      const res = runBattle(plans, ${seed}, { N: L.N, ultV2: true, balV2: true, balV3: true, fairV1: true, pickV1: true, balV4: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: 4, fast: ${fast} });
      return { frames: res.frames ? res.frames.length : 0, bytes: ${fast} ? 0 : JSON.stringify({ frames: res.frames, events: res.events, meta: res.meta }).length };
    })()`);
    times.push(performance.now() - t0);
    totalFrames += out.frames;
    totalBytes += out.bytes;
  }
  times.sort((a, b) => a - b);
  const mean = times.reduce((a, b) => a + b, 0) / times.length;
  const p95 = times[Math.min(times.length - 1, Math.floor(times.length * 0.95))];
  const max = times[times.length - 1];
  return { n, fast, mean, p95, max, avgFrames: Math.round(totalFrames / runs), avgKB: Math.round(totalBytes / runs / 1024) };
}

console.log("Daily Siege Simulation Performance Benchmark\n");
for (const n of [4, 8, 10, 12]) {
  const f = benchSize(n, 3, true);
  const r = benchSize(n, 2, false);
  console.log(`${String(n).padStart(2)} lords | fast: mean ${f.mean.toFixed(0)}ms (p95 ${f.p95.toFixed(0)}ms, max ${f.max.toFixed(0)}ms) | replay: mean ${r.mean.toFixed(0)}ms (${r.avgFrames} frames, ~${r.avgKB} KB)`);
}

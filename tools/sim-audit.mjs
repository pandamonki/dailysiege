#!/usr/bin/env node
// 200-battle parallel simulation anomaly & outlier auditor.
// Runs 200 diverse battles (4–10 lords, Days 1–7, all 5 hero classes, alliances, betrayals, waves, siege, clerics, Santa)
// across worker threads to catch crashes, NaN/bounds errors, stuck heroes/units, non-triggering abilities,
// Cleric enemy damage, broken alliances/betrayals, and severe duration/class outliers.
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import os from "node:os";
import { performance } from "node:perf_hooks";
import { loadSim } from "./load-sim.mjs";

const TOTAL_BATTLES = Number(process.env.AUDIT_N || 200);

function runBatch(startIdx, count) {
  const sim = loadSim({ strict: true });
  const classes = ["warrior", "mage", "archer", "shaman", "rogue"];
  const stats = {
    battles: 0,
    crashes: [],
    nanOrBounds: [],
    clericAttacks: [],
    clericHeals: 0,
    clericCount: 0,
    betrayalPlanned: 0,
    betrayalFired: 0,
    day7SharedWins: 0,
    zeroDuration: 0,
    timeouts: 0,
    durations: [],
    stuckHeroes: [],
    abilityCastsByCls: Object.fromEntries(classes.map(c => [c, 0])),
    heroCountByCls: Object.fromEntries(classes.map(c => [c, 0])),
    winsByCls: Object.fromEntries(classes.map(c => [c, 0])),
    heroZeroDmg: 0,
    totalHeroes: 0,
  };

  for (let k = 0; k < count; k++) {
    const idx = startIdx + k;
    const seed = 40001 + idx * 37;
    const nLords = [4, 4, 6, 6, 8, 10][idx % 6];
    const dayNo = (idx % 7) + 1;
    const fullFrames = idx % 10 === 0; // 20 of 200 battles record full frames for stuck-hero movement checks
    const withBetrayal = dayNo >= 2 && dayNo <= 6 && idx % 5 === 0;
    const withAlliances = dayNo <= 6 && idx % 3 === 0;
    const withSanta = idx % 4 === 0;

    try {
      const out = sim.run(`(() => {
        const L = seatLayout(${nLords}, true);
        const ids = Array.from({ length: ${nLords} }, (_, i) => "p" + i);
        const clsList = ["warrior", "mage", "archer", "shaman", "rogue"];
        const lvl = Math.min(25, 1 + 3 * (${dayNo} - 1));
        const plans = ids.map((uid, i) => {
          const cls = clsList[(i + ${idx}) % clsList.length];
          const zone = zoneFor(L.castles[i], L.N, L.castles, L.v2);
          const p = lordBotPlan({ uid, cls, i, ids, L, zone, dayNo: ${dayNo}, lvl, v2: true, v3: true, fair: true, pick: true, ranks: {}, sup: true, defV2: true, zv: true });
          const pacts = [];
          const betray = {};
          if (${withAlliances} || ${withBetrayal}) {
            if (i === 0) pacts.push("p1");
            if (i === 1) pacts.push("p0");
          }
          if (${withBetrayal} && i === 0) betray.p1 = "At 0:00";
          const targets = (p.targets || []).filter(t => !pacts.includes(t));
          return Object.assign(p, {
            pid: uid, name: uid, color: SEAT_COLORS[i % SEAT_COLORS.length], castle: L.castles[i], level: lvl,
            pacts, betray, targets: targets.length ? targets : ids.filter(x => x !== uid && !pacts.includes(x)),
            trapV2: true, sdV2: true, wallV2: true, engV2: true, ordV2: true, skV2: true,
            waveV2: true, waveV3: true, waveV4: true, balV5: true, itemV5: true, itemV6: true,
            shellV2: true, survV1: true, siegeV1: true, lvlV2: true, timeV1: true, tuneV1: true, zoneV1: true,
          });
        });
        const res = runBattle(plans, ${seed}, {
          N: L.N, finalDay: ${dayNo === 7}, ultV2: true, balV2: true, balV3: true, fairV1: true, pickV1: true,
          balV4: true, suddenV1: true, treesV1: true, heroV3: true, santa: ${withSanta}, dayNo: ${dayNo},
          fast: ${!fullFrames},
        });

        // Validate bounds, NaN, placings, clerics, hero abilities & damage
        let badPos = false;
        if (res.frames && res.frames.length) {
          for (let fi = 0; fi < res.frames.length; fi += 5) {
            const d = res.frames[fi].d;
            for (let j = 0; j < d.length; j += 4) {
              if (!Number.isFinite(d[j]) || !Number.isFinite(d[j + 1]) || d[j] < -2 || d[j] > L.N + 2 || d[j + 1] < -2 || d[j + 1] > L.N + 2) {
                badPos = true; break;
              }
            }
            if (badPos) break;
          }
        }
        const places = res.results.map(r => r.place).sort((a, b) => a - b);
        const badPlaces = places.length !== ${nLords} || places[0] !== 1;
        const clerics = (res.tel && res.tel.ents || []).filter(e => e.type === "healer");
        const clericBad = clerics.filter(e => (e.dealt || 0) > 0).length;
        const clericHealed = clerics.reduce((s, e) => s + (e.healed || 0), 0);
        const heroes = (res.tel && res.tel.ents || []).filter(e => e.kind === "champ");
        const heroInfo = heroes.map(h => ({
          pid: h.pid,
          cls: (plans.find(p => p.pid === h.pid) || {}).cls || "warrior",
          dealt: h.dealt || 0,
          casts: Object.values(h.ab || {}).reduce((s, a) => s + ((a && a.casts) || 0), 0),
        }));
        const spellCastsByPid = Object.fromEntries(heroInfo.map(h => [h.pid, h.casts]));
        const win = res.results.find(r => r.place === 1);
        const winCls = win ? ((plans.find(p => p.pid === win.pid) || {}).cls || null) : null;
        const betrayFired = ${withBetrayal} ? ((res.results.find(r => r.pid === "p0") || {}).treachery || 0) > 0 : false;

        // Check stuck Front heroes in full-frame battles: a Front hero alive for > 25s should move > 1.5 tiles from spawn
        let stuck = 0;
        if (${fullFrames} && res.frames && res.frames.length > 20) {
          res.meta.forEach((m, mi) => {
            if (m.kind !== "champ") return;
            const pl = plans.find(p => p.pid === m.pid);
            const pc = pl && pl.pieces.find(q => q.kind === "champ");
            if (!pc || zoneOfTile(pl.castle[0], pl.castle[1], pc.r, pc.c) === "guard") return;
            const f0 = res.frames[0], idx4 = mi * 4;
            if (f0.d.length <= idx4 + 3) return;
            const x0 = f0.d[idx4], y0 = f0.d[idx4 + 1];
            let maxMove = 0, aliveAt25 = false;
            for (const f of res.frames) {
              if (f.d.length <= idx4 + 3) continue;
              const dead = !!(f.d[idx4 + 3] & 1);
              if (!dead) maxMove = Math.max(maxMove, Math.hypot(f.d[idx4] - x0, f.d[idx4 + 1] - y0));
              if (f.t >= 25 && !dead) aliveAt25 = true;
            }
            if (aliveAt25 && maxMove < 1.5) stuck++;
          });
        }
        return {
          duration: res.duration,
          badPos,
          badPlaces,
          clericCount: clerics.length,
          clericBad,
          clericHealed,
          heroInfo,
          spellCastsByPid,
          winCls,
          day7Team: ${dayNo === 7} && !!(res.team && res.team.length > 1),
          betrayFired,
          stuck,
          timeout: res.duration >= 359,
        };
      })()`);

      stats.battles++;
      stats.durations.push(out.duration);
      if (out.duration < 10) stats.zeroDuration++;
      if (out.timeout) stats.timeouts++;
      if (out.badPos || out.badPlaces) stats.nanOrBounds.push({ idx, seed, badPos: out.badPos, badPlaces: out.badPlaces });
      if (out.clericBad > 0) stats.clericAttacks.push({ idx, seed, count: out.clericBad });
      stats.clericCount += out.clericCount;
      stats.clericHeals += out.clericHealed;
      if (withBetrayal) { stats.betrayalPlanned++; if (out.betrayFired) stats.betrayalFired++; }
      if (out.day7Team) stats.day7SharedWins++;
      if (out.stuck > 0) stats.stuckHeroes.push({ idx, seed, stuck: out.stuck });
      if (out.winCls && stats.winsByCls[out.winCls] !== undefined) stats.winsByCls[out.winCls]++;
      for (const h of out.heroInfo) {
        stats.totalHeroes++;
        if (h.dealt <= 0) stats.heroZeroDmg++;
        if (stats.heroCountByCls[h.cls] !== undefined) stats.heroCountByCls[h.cls]++;
        if (out.spellCastsByPid[h.pid]) {
          stats.abilityCastsByCls[h.cls] = (stats.abilityCastsByCls[h.cls] || 0) + out.spellCastsByPid[h.pid];
        }
      }
    } catch (e) {
      stats.crashes.push({ idx, seed, error: String((e && e.message) || e) });
    }
  }
  return stats;
}

export async function runAudit(total = TOTAL_BATTLES) {
  const t0 = performance.now();
  const nWorkers = Math.max(1, Math.min(os.cpus().length, 6, total));
  const per = Math.ceil(total / nWorkers);
  const promises = [];
  for (let w = 0; w < nWorkers; w++) {
    const start = w * per;
    const count = Math.min(per, total - start);
    if (count <= 0) break;
    promises.push(new Promise((resolve, reject) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: { start, count } });
      worker.on("message", resolve);
      worker.on("error", reject);
      worker.on("exit", code => { if (code !== 0) reject(new Error(`Worker exited ${code}`)); });
    }));
  }
  const parts = await Promise.all(promises);
  const classes = ["warrior", "mage", "archer", "shaman", "rogue"];
  const agg = {
    elapsedMs: Math.round(performance.now() - t0),
    battles: 0, crashes: [], nanOrBounds: [], clericAttacks: [], clericHeals: 0, clericCount: 0,
    betrayalPlanned: 0, betrayalFired: 0, day7SharedWins: 0, zeroDuration: 0, timeouts: 0,
    durations: [], stuckHeroes: [], heroZeroDmg: 0, totalHeroes: 0,
    abilityCastsByCls: Object.fromEntries(classes.map(c => [c, 0])),
    heroCountByCls: Object.fromEntries(classes.map(c => [c, 0])),
    winsByCls: Object.fromEntries(classes.map(c => [c, 0])),
  };
  for (const p of parts) {
    agg.battles += p.battles;
    agg.crashes.push(...p.crashes);
    agg.nanOrBounds.push(...p.nanOrBounds);
    agg.clericAttacks.push(...p.clericAttacks);
    agg.clericHeals += p.clericHeals;
    agg.clericCount += p.clericCount;
    agg.betrayalPlanned += p.betrayalPlanned;
    agg.betrayalFired += p.betrayalFired;
    agg.day7SharedWins += p.day7SharedWins;
    agg.zeroDuration += p.zeroDuration;
    agg.timeouts += p.timeouts;
    agg.durations.push(...p.durations);
    agg.stuckHeroes.push(...p.stuckHeroes);
    agg.heroZeroDmg += p.heroZeroDmg;
    agg.totalHeroes += p.totalHeroes;
    for (const c of classes) {
      agg.abilityCastsByCls[c] += p.abilityCastsByCls[c];
      agg.heroCountByCls[c] += p.heroCountByCls[c];
      agg.winsByCls[c] += p.winsByCls[c];
    }
  }
  agg.durations.sort((a, b) => a - b);
  return agg;
}

if (!isMainThread) {
  parentPort.postMessage(runBatch(workerData.start, workerData.count));
} else if (process.argv[1] && new URL(import.meta.url).pathname.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop())) {
  const agg = await runAudit(TOTAL_BATTLES);
  const avgDur = agg.durations.length ? (agg.durations.reduce((a, b) => a + b, 0) / agg.durations.length).toFixed(1) : "0";
  const minDur = agg.durations[0]?.toFixed(1) || "0";
  const maxDur = agg.durations[agg.durations.length - 1]?.toFixed(1) || "0";
  console.log(`\n=== 200-Simulation Anomaly Audit (${agg.battles} battles in ${(agg.elapsedMs / 1000).toFixed(1)}s) ===`);
  console.log(`Duration: min ${minDur}s | avg ${avgDur}s | max ${maxDur}s | timeouts: ${agg.timeouts} | <10s: ${agg.zeroDuration}`);
  console.log(`Crashes: ${agg.crashes.length} | NaN/Bounds/Place errors: ${agg.nanOrBounds.length} | Stuck Front heroes: ${agg.stuckHeroes.length}`);
  console.log(`Clerics: ${agg.clericCount} fielded | dealt enemy dmg: ${agg.clericAttacks.length} | total healed: ${Math.round(agg.clericHeals)}`);
  console.log(`Betrayals: ${agg.betrayalFired}/${agg.betrayalPlanned} fired | Day 7 shared-win leaks: ${agg.day7SharedWins}`);
  console.log(`Heroes with 0 damage: ${agg.heroZeroDmg}/${agg.totalHeroes}`);
  console.log(`Class wins:`, agg.winsByCls);
  console.log(`Ability casts (all ${agg.battles} battles):`, agg.abilityCastsByCls);
  if (agg.crashes.length || agg.nanOrBounds.length || agg.clericAttacks.length || agg.day7SharedWins > 0) process.exit(1);
}

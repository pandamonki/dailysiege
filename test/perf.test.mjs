// Performance regression tests: simulation wall-time budgets, replay payload bounds, and hot-path math/cache speed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { loadSim } from "../tools/load-sim.mjs";
import { GOLDEN_SCRIPTS } from "../tools/golden.mjs";

const sim = loadSim({ extraFiles: GOLDEN_SCRIPTS, strict: true });

test("perf: 4-lord fast simulation stays within Cloud Function budget (< 1500ms)", () => {
  const t0 = performance.now();
  const hash = sim.run(`(() => { const c = goldenCase(2); return battleHash(runBattle(c.plans, c.seed, Object.assign({}, c.opts, { fast: true }))); })()`);
  const ms = performance.now() - t0;
  assert.match(hash, /^[0-9a-f]{16}$/);
  assert.ok(ms < 1500, `4-lord fast battle took ${ms.toFixed(1)}ms (budget 1500ms)`);
});

test("perf: 8-lord fast simulation stays within Cloud Function budget (< 3500ms)", () => {
  const t0 = performance.now();
  const hash = sim.run(`(() => { const c = goldenCase(8); return battleHash(runBattle(c.plans, c.seed, Object.assign({}, c.opts, { fast: true }))); })()`);
  const ms = performance.now() - t0;
  assert.match(hash, /^[0-9a-f]{16}$/);
  assert.ok(ms < 3500, `8-lord fast battle took ${ms.toFixed(1)}ms (budget 3500ms)`);
});

test("perf: 8-lord full replay pre-compute stays within client budget (< 4500ms) and reasonable payload size", () => {
  const t0 = performance.now();
  const stats = sim.run(`(() => {
    const c = goldenCase(8);
    const res = runBattle(c.plans, c.seed, Object.assign({}, c.opts, { fast: false }));
    const bytes = JSON.stringify({ frames: res.frames, events: res.events, meta: res.meta }).length;
    return { frames: res.frames.length, bytes };
  })()`);
  const ms = performance.now() - t0;
  assert.ok(stats.frames > 10, "replay should record frames");
  assert.ok(ms < 4500, `8-lord full replay took ${ms.toFixed(1)}ms (budget 4500ms)`);
  assert.ok(stats.bytes < 4_000_000, `replay payload ${(stats.bytes / 1024).toFixed(0)} KB exceeds 4 MB budget`);
});

test("perf: deterministic math hot path (50k ops < 250ms)", () => {
  const t0 = performance.now();
  const acc = sim.run(`(() => {
    let s = 0;
    for (let i = 1; i <= 12500; i++) {
      const a = i * 0.013;
      s += dsin(a) + dcos(a) + datan2(i % 17, (i % 13) + 1) + dhypot(i % 11, i % 7);
    }
    return s;
  })()`);
  const ms = performance.now() - t0;
  assert.ok(Number.isFinite(acc));
  assert.ok(ms < 250, `50k detmath ops took ${ms.toFixed(1)}ms (budget 250ms)`);
});

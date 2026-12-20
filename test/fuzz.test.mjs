// 200-simulation Monte Carlo anomaly & outlier regression test.
// Runs 200 diverse battles across worker threads on every PR and every merge into main to catch
// crashes, NaN/bounds errors, stuck heroes, dead hero abilities, Cleric enemy damage, and broken alliances/betrayals.
import { test } from "node:test";
import assert from "node:assert/strict";
import { runAudit } from "../tools/sim-audit.mjs";

test("fuzz: 200 simulated battles produce zero crashes, zero NaN/bounds errors, zero Cleric attacks, and healthy abilities/betrayals", async () => {
  const agg = await runAudit(200);
  assert.equal(agg.battles, 200, "all 200 simulations must complete");
  assert.deepEqual(agg.crashes, [], `simulation crashes: ${JSON.stringify(agg.crashes.slice(0, 3))}`);
  assert.deepEqual(agg.nanOrBounds, [], `NaN/bounds/placing anomalies: ${JSON.stringify(agg.nanOrBounds.slice(0, 3))}`);
  assert.deepEqual(agg.clericAttacks, [], `Clerics dealt enemy damage in: ${JSON.stringify(agg.clericAttacks.slice(0, 3))}`);
  assert.equal(agg.day7SharedWins, 0, "Day 7 alliances must always break to produce a solo winner");
  assert.equal(agg.zeroDuration, 0, "no battle should end in under 10 seconds");
  assert.ok(agg.stuckHeroes.length <= 2, `too many stuck Front heroes (${agg.stuckHeroes.length} in 20 full-frame battles)`);
  assert.ok(agg.heroZeroDmg / agg.totalHeroes < 0.05, `too many heroes dealt 0 damage (${agg.heroZeroDmg}/${agg.totalHeroes})`);
  if (agg.betrayalPlanned > 0) {
    assert.ok(agg.betrayalFired / agg.betrayalPlanned >= 0.7, `betrayal trigger rate too low (${agg.betrayalFired}/${agg.betrayalPlanned})`);
  }
  for (const [cls, casts] of Object.entries(agg.abilityCastsByCls)) {
    assert.ok(casts > 0, `hero class ${cls} cast 0 abilities across full-frame sample`);
  }
  for (const [cls, wins] of Object.entries(agg.winsByCls)) {
    assert.ok(wins > 0, `hero class ${cls} won 0 of 200 battles (severe balance/bug outlier)`);
  }
});

// js/net/world.js: from a game's saved data to a battle, with nothing read from the page.
// (The seven-day war in emulator-tests/war.spec.mjs exercises it end to end; these are the quick checks.)
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadSim, WORLD_FILES } from "../tools/load-sim.mjs";

const sim = loadSim({ extraFiles: [...WORLD_FILES, "js/dev/goldenCases.js"] });
const { fightDay, buildBattleInputs, addDays } = { fightDay: sim.get("fightDay"), buildBattleInputs: sim.get("buildBattleInputs"), addDays: sim.get("addDays") };
const J = v => JSON.parse(JSON.stringify(v)); // values made inside the sim's own context: copy before comparing
const D1 = "2026-11-16", ids = ["a", "b", "c", "d"];
// These scenarios were written for the old hero abilities (their seeds pick fights between old-style heroes), so the file pins the
// switch-over date out of reach. The skill-tree rules have their own tests: test/heroTrees.test.mjs and the last test here.
sim.run('HERO_V3_FROM = "2099-01-01"');

function world(sealedBy) { // four lords; orders for day 1 from a golden battle with four lords
  const g = sim.run("goldenCase(2)").plans, W = { config: { tz: "UTC", lockHour: 20, startDate: D1, maxPlayers: 8 }, players: {}, battles: {} };
  ids.forEach((id, i) => { const p = g[i];
    W.players[id] = { fromWeek: "0000-00-00", joinedAt: i + 1, nick: "Lord " + id, real: "", state: { week: D1, cls: "rogue", banner: { c1: sim.get("SEAT_COLORS")[i] } },
      plans: sealedBy.includes(id) ? { [D1]: JSON.parse(JSON.stringify({ cls: p.cls, ranks: p.ranks, picks: p.picks, triggers: p.triggers, gear: p.gear, defences: p.defences, stance: p.stance, prio: p.prio, rules: p.rules, pieces: p.pieces, items: [], targets: ids.filter(x => x !== id), sealed: true })) } : {} }; });
  return W;
}

test("the same saved game always gives the same battle, and fighting does not alter the saved orders", () => {
  const W = world(ids), before = JSON.stringify(W);
  const a = fightDay(W, D1, 1), b = fightDay(JSON.parse(before), D1, 1);
  assert.equal(JSON.stringify(W), before);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  assert.match(a.resultHash, /^[0-9a-f]{16}$/);
  assert.equal(a.day, 1); assert.equal(a.week, D1); assert.equal(a.results.length, 4);
});

test("a stored human plan cannot field seven or repeat one soldier in multiple waves", () => {
  const W = world(ids), plan = W.players.a.plans[D1];
  const layout = sim.get("seatLayout")(ids.length, sim.get("mapV2For")(D1));
  const i = sim.get("wRoster")(W, D1).findIndex(p => p.uid === "a");
  const zone = sim.get("zoneFor")(layout.castles[i], layout.N, layout.castles, layout.v2);
  const soldier = id => ({ kind: "unit", type: "footman", id });
  plan.pieces = [...zone].slice(0, 7).map((key, n) => {
    const [r, c] = key.split(",").map(Number);
    return { ...soldier("u" + n), r, c };
  });
  plan.waves = [["u0", "a", "b"], ["a", "c", "d", "e"]].map(names => ({ units: names.map(soldier) }));
  const before = J(plan);
  const accepted = buildBattleInputs(W, D1).plans.find(p => p.pid === "a");
  assert.equal(accepted.pieces.filter(p => p.kind === "unit").length, 6);
  assert.deepEqual(J(accepted.waves.map(w => w.units.map(u => u.id))), [["a", "b"], ["c", "d"]]);
  assert.deepEqual(plan, before);
});

test("until 12 Nov 2026 only sealed orders are fought; a lord with none gets marked stand-in orders with their chosen hero", () => {
  const OLD = "2026-11-02", W = world(["a", "b"]); W.config.startDate = OLD; ids.forEach(id => { W.players[id].state.week = OLD; W.players[id].plans = Object.fromEntries(Object.entries(W.players[id].plans).map(([, v]) => [OLD, v])); });
  W.players.c.plans[OLD] = { ...world(ids).players.c.plans[D1], sealed: false }; // c drafted but did not seal
  const { plans } = buildBattleInputs(W, OLD);
  assert.deepEqual(J(plans.map(p => !!p.noOrders)), J([false, false, true, true]));
  assert.equal(plans[3].cls, "rogue"); assert.deepEqual(J(plans[3].pieces.map(p => p.kind)), J(["champ"]));
});

test("from 12 Nov 2026 the lock seals the latest orders: a lord who drafted but did not seal is fought on the draft", () => {
  const W = world(["a", "b"]); W.players.c.plans[D1] = { ...world(ids).players.c.plans[D1], sealed: false };
  const { plans } = buildBattleInputs(W, D1);
  assert.deepEqual(J(plans.map(p => !!p.noOrders)), J([false, false, false, true])); // d never saved anything
  assert.ok(plans[2].pieces.length > 1, "c's drafted army stands");
});

test("yesterday's sealed orders carry forward, and the standings going in are recorded for the bounty", () => {
  const W = world(ids); W.battles[D1] = fightDay(W, D1, 1);
  const D2 = addDays(D1, 1), doc = fightDay(W, D2, 2); // nobody sealed on day 2
  assert.equal(doc.day, 2);
  assert.ok(doc.inputs.plans.every(p => !p.noOrders));
  assert.deepEqual(J(doc.inputs.plans[0].gear), J(W.players.a.plans[D1].gear));
  assert.deepEqual(J(Object.keys(doc.inputs.ranks).sort()), J(ids));
  assert.ok(doc.inputs.plans[0].level > 1, "heroes carry their levels into day 2");
});

test("lords who have left, are unregistered, or are beyond the seat limit do not fight", () => {
  const W = world(ids); W.players.b.left = true; W.players.c.pending = true;
  assert.deepEqual(J(buildBattleInputs(W, D1).plans.map(p => p.pid)), J(["a", "d"]));
  const W2 = world(ids); W2.config.maxPlayers = 3;
  assert.deepEqual(J(buildBattleInputs(W2, D1).plans.map(p => p.pid)), J(["a", "b", "c"]));
});

test("a locked roster decides who fights, whatever later happens to their sign-up records", () => {
  const W = world(ids); W.config.roster = { war: 1, week: D1, uids: ["a", "b", "c"] };
  W.players.c.pending = true; W.players.b.fromWeek = "2099-01-01"; // records gone wrong after registration closed: still in the war
  assert.deepEqual(J(buildBattleInputs(W, D1).plans.map(p => p.pid)).sort(), ["a", "b", "c"], "the locked lords fight, and only they");
  W.players.a.left = true; // removed by the host: out
  assert.deepEqual(J(buildBattleInputs(W, D1).plans.map(p => p.pid)).sort(), ["b", "c"]);
  W.config.roster.war = 2; // another war's lock is ignored: back to the records
  assert.deepEqual(J(buildBattleInputs(W, D1).plans.map(p => p.pid)).sort(), ["d"], "without its own lock, the records decide (and here they have gone wrong)");
});

// ----- bot lords -----
function botWorld(humans, bots, maxPlayers = 8) {
  const W = { config: { tz: "UTC", lockHour: 20, startDate: D1, maxPlayers }, players: {}, battles: {} };
  for (let i = 0; i < humans; i++) W.players["h" + i] = { fromWeek: "0000-00-00", joinedAt: 10 + i, nick: "Human " + i, real: "", state: { week: D1, cls: "warrior", banner: { c1: sim.get("SEAT_COLORS")[i] } }, plans: {} };
  for (let i = 1; i <= bots; i++) W.players["bot_" + i] = { fromWeek: "0000-00-00", joinedAt: 1, bot: true, nick: "Bot " + i, real: "Bot", state: { cls: ["mage", "rogue", "archer", "shaman"][i % 4], banner: { c1: sim.get("SEAT_COLORS")[humans + i - 1] } }, plans: {} };
  return W;
}

test("a bot fights with orders of its own, with nothing saved for it, and they grow through the week", () => {
  const W = botWorld(1, 3), day1 = buildBattleInputs(W, D1).plans, bot = day1.find(p => p.pid === "bot_1");
  assert.ok(!bot.noOrders, "a bot's orders are its own, not stand-ins");
  assert.ok(bot.pieces.filter(p => p.kind === "unit").length >= 2 && bot.pieces.some(p => p.kind === "champ"));
  const later = buildBattleInputs(W, addDays(D1, 4)).plans.find(p => p.pid === "bot_1");
  const army = p => p.pieces.filter(q => q.kind === "unit").length + (p.waves || []).reduce((a, w) => a + w.units.length, 0); // field plus reinforcement waves
  assert.ok(army(later) > army(bot));
  assert.ok(later.castleTier >= bot.castleTier);
  assert.ok(bot.targets.every(t => t !== "bot_1") && bot.targets.length === 3);
});

test("a battle with bots is the same every time, and every piece sits on its own deployment tile", () => {
  const W = botWorld(1, 5), a = fightDay(W, D1, 1), b = fightDay(JSON.parse(JSON.stringify(W)), D1, 1);
  assert.equal(a.resultHash, b.resultHash); assert.equal(a.results.length, 6);
  const { plans, N } = buildBattleInputs(W, D1), L = sim.run(`seatLayout(${plans.length})`);
  plans.forEach((p, i) => { const z = sim.run(`zoneFor(${JSON.stringify(L.castles[i])}, ${N}, ${JSON.stringify(L.castles)})`), seen = new Set();
    p.pieces.forEach(pc => { const k = pc.r + "," + pc.c; assert.ok(z.has(k), p.pid + " piece off its field " + k); assert.ok(!seen.has(k), p.pid + " has two pieces on " + k); seen.add(k); }); });
  let day = D1; for (let d = 2; d <= 7; d++) { W.battles[day] = fightDay(W, day, d); day = addDays(day, 1); } // a full week plays through
  assert.equal(Object.keys(W.battles).length, 6);
});

test("people take seats before bots: when the war is full the last bots give way", () => {
  const W = botWorld(3, 5, 6), ids6 = buildBattleInputs(W, D1).plans.map(p => p.pid);
  assert.deepEqual(J(ids6), J(["h0", "h1", "h2", "bot_1", "bot_2", "bot_3"]));
  W.players.h3 = { ...W.players.h0, joinedAt: 99 }; // a fourth person registers late
  assert.deepEqual(J(buildBattleInputs(W, D1).plans.map(p => p.pid)), J(["h0", "h1", "h2", "h3", "bot_1", "bot_2"]));
});

// ----- fairer endings, longer pacts, late-week stakes (battles from 12 Nov 2026) -----
const lone = (W, day) => fightDay(W, day, 1); // lords with no orders: every castle is left to burn, so they fall on the same tick
test("castles that fall together are ranked by something fair, not by who registered last", () => {
  const W = world([]), winners = new Set(); // nobody sealed: four lone heroes, castles all falling on the burn
  for (let k = 0; k < 6; k++) winners.add(lone(W, addDays(D1, k)).results[0].pid);
  assert.ok(winners.size >= 2, "the winner is not always the same seat: " + [...winners]);
  assert.ok(!(winners.size === 1 && winners.has("d")), "the last to register no longer takes every tie");
});

test("pacts last until a betrayal or a break ends them, even when a castle fell", () => {
  const W = world(ids); const offer = { a: { b: { gold: 0, day: addDays(D1, -1) } }, b: { a: { gold: 0, day: addDays(D1, -1) } } }; // a and b invite each other: they ally for free
  W.players.a.plans[D1].offers = offer.a; W.players.b.plans[D1].offers = offer.b;
  const doc = fightDay(W, D1, 1); assert.deepEqual(J(doc.pairs), J(["a|b"]));
  assert.ok(doc.pairsEnd.includes("a|b"), "the pact is carried on whatever happened to the castles");
});

test("a pact group holds at most three lords", () => {
  const W = world(ids), p = id => W.players[id].plans[D1], day = addDays(D1, -1), inv = () => ({ gold: 0, day });
  p("a").offers = { b: inv(), c: inv(), d: inv() }; p("b").offers = { a: inv(), c: inv(), d: inv() }; p("c").offers = { a: inv(), b: inv(), d: inv() }; p("d").offers = { a: inv(), b: inv(), c: inv() };
  const { pairs } = buildBattleInputs(W, D1);
  const grp = new Set(); pairs.forEach(([x, y]) => { grp.add(x); grp.add(y); });
  assert.ok(grp.size <= 3, "no bloc of four: " + J(pairs));
});

test("the last days of the week score more", () => {
  const was = sim.run("PLACE_V2_FROM"); sim.run('PLACE_V2_FROM = "2099-01-01"'); // both days under the same placement table, so only the day weight differs
  const W = world(ids), at = k => fightDay(W, addDays(D1, k), 1), pts = d => d.results.reduce((n, r) => n + r.points, 0);
  const d1 = at(0), d7 = at(6); sim.run(`PLACE_V2_FROM = "${was}"`);
  assert.ok(pts(d7) > pts(d1) * 1.2, `day 7 (${pts(d7)}) is worth about 1.5 times day 1 (${pts(d1)})`); // 1.5x from 16 Nov 2026 (2x before)
});

test("a betrayer who sets off the bomb is paid: 2 points per ally betrayed and a share of each victim's spoils", () => {
  const run = (balV2, seed, trio) => { const b = buildBattleInputs(world(ids), D1), [a, c, d] = b.plans;
    if (trio) { a.pacts = [c.pid, d.pid]; c.pacts = [a.pid, d.pid]; d.pacts = [a.pid, c.pid]; a.betray = { [c.pid]: "At 0:00", [d.pid]: "At 0:00" }; a.betrayAll = true; }
    else { a.pacts = [c.pid]; c.pacts = [a.pid]; a.betray = { [c.pid]: "At the 2-minute mark" }; }
    return sim.get("runBattle")(b.plans, seed, { fast: true, N: b.N, balV2, dayNo: 1 }); };
  const seed = [1, 2, 3, 4, 5, 6].find(s => { const on = run(true, s, false), off = run(false, s, false), r = on.results.find(x => x.pid === "a"), r0 = off.results.find(x => x.pid === "a"); return r.treachery === 1 && r.gold > r0.gold; });
  assert.ok(seed, "found a battle where the betrayal bomb went off and paid out spoils");
  const on = run(true, seed, false), off = run(false, seed, false), r = on.results.find(x => x.pid === "a"), r0 = off.results.find(x => x.pid === "a");
  assert.equal(r.treachery, 1, "the bomb went off and was counted");
  assert.ok(!off.results.some(x => x.treachery), "the old rules pay nothing");
  assert.ok(on.feudsNew.includes("a|b") && r.points >= 2, "the feud remains the price, the prize is 2 points per ally betrayed");
  assert.ok(r.gold > r0.gold, `a keeps a share of b's spoils (${r.gold} against ${r0.gold})`);
  // alliance of 3 on Day 3 (held 2 prior days): hero plants bombs on both keeps, detonates together, kills betrayed allies for (2 + 2) = 4 pts each, and shatters the entire alliance (including b|c)
  const runAged = (s) => {
    const b = buildBattleInputs(world(ids), D1);
    const a = b.plans.find(p => p.pid === "a"), bP = b.plans.find(p => p.pid === "b"), cP = b.plans.find(p => p.pid === "c"), dP = b.plans.find(p => p.pid === "d");
    a.pacts = ["b", "c"]; bP.pacts = ["a", "c"]; cP.pacts = ["a", "b"]; dP.castleTier = 3;
    // give a an assault force to finish the bombed keeps and d defenders so the 3v1 doesn't end early
    const [ar, ac] = a.castle, [dr, dc] = dP.castle;
    a.pieces = (a.pieces || []).concat([{ kind: "unit", id: "ak1", type: "knight", r: ar, c: ac }, { kind: "unit", id: "ak2", type: "knight", r: ar, c: ac }, { kind: "unit", id: "ak3", type: "ram", r: ar, c: ac }]);
    dP.pieces = (dP.pieces || []).concat([{ kind: "unit", id: "dk1", type: "knight", r: dr, c: dc }, { kind: "unit", id: "dk2", type: "knight", r: dr, c: dc }]);
    a.betray = { b: "At 0:00", c: "At 0:00" }; a.betrayAll = true;
    return sim.get("runBattle")(b.plans, s, { fast: true, N: b.N, balV2: true, dayNo: 3, pactAge: { "a|b": 2, "a|c": 2 } });
  };
  const trioSeed = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].find(s => { const r = runAged(s); return r.results.find(x => x.pid === "a").treachery === 2 && r.results.some(x => (x.pid === "b" || x.pid === "c") && x.fellAt != null); });
  assert.ok(trioSeed, "found a battle where both bombs in a 3-lord alliance went off and killed at least one betrayed ally");
  const trioOn = runAged(trioSeed);
  const tr = trioOn.results.find(x => x.pid === "a");
  const killed = ["b", "c"].filter(id => trioOn.results.find(x => x.pid === id).fellAt != null).length;
  assert.equal(tr.treachery, 2, "both betrayed allies are counted");
  assert.equal(tr.pts.betray || 0, killed * 4, `day-3 betrayal awards 4 pts per betrayed ally killed (${killed} killed)`);
  assert.ok(!trioOn.pairsEnd.includes("b|c"), "entire 3-lord alliance shatters on betrayal, including b|c");
});

test("wPactAge counts consecutive prior days held and resets on break (anti-abuse)", () => {
  const W = world(ids), D2 = addDays(D1, 1), D3 = addDays(D1, 2), D4 = addDays(D1, 3);
  W.battles[D1] = { week: D1, pairs: ["a|b"], pairsEnd: ["a|b"] };
  W.battles[D2] = { week: D1, pairs: ["a|b"], pairsEnd: ["a|b"] };
  assert.deepEqual(J(sim.get("wPactAge")(W, D3, D1)), { "a|b": 2 }, "day 3 of continuous alliance has age 2");
  // if they broke on day 2 and re-allied on day 3, age resets to 1 on day 4 (not 3)
  W.battles[D2] = { week: D1, pairs: [], pairsEnd: [] };
  W.battles[D3] = { week: D1, pairs: ["a|b"], pairsEnd: ["a|b"] };
  assert.deepEqual(J(sim.get("wPactAge")(W, D4, D1)), { "a|b": 1 }, "disband and re-ally resets consecutive streak");
});

// ----- sealed orders stay in effect until new ones are sealed -----
test("a lord who sealed, then reopened the orders and wrecked their army, is fought on what they sealed", () => {
  const W = world(ids), mine = W.players.a.plans[D1], sealedCopy = J(mine);
  W.players.a.plans[D1] = { ...mine, sealed: false, pieces: [], gear: {}, sealedPlan: sealedCopy }; // unsealed, army deleted, forgot to reseal
  const a = buildBattleInputs(W, D1).plans.find(p => p.pid === "a");
  assert.ok(!a.noOrders); assert.deepEqual(J(a.pieces.filter(p => p.kind !== "champ").length > 0), true, "the sealed army stands");
  assert.deepEqual(J(a.gear), J(sealedCopy.gear));
});

test("once they seal again, the new orders replace the old", () => {
  const W = world(ids), sealedCopy = J(W.players.a.plans[D1]);
  W.players.a.plans[D1] = { ...W.players.a.plans[D1], stance: "cautious", sealed: true, sealedPlan: undefined };
  assert.equal(buildBattleInputs(W, D1).plans.find(p => p.pid === "a").stance, "cautious"); assert.notEqual(sealedCopy.stance, "cautious");
});

test("yesterday's sealed orders beat today's unsealed draft; a lord who never sealed is fought on their draft", () => {
  const W = world(ids); W.battles[D1] = fightDay(W, D1, 1); const D2 = addDays(D1, 1);
  W.players.a.plans[D2] = { ...W.players.a.plans[D1], sealed: false, pieces: [], stance: "cautious" }; // a drafted a wrecked day 2 and did not seal
  const plans = buildBattleInputs(W, D2).plans;
  assert.ok(plans.find(p => p.pid === "a").pieces.length > 1 && plans.find(p => p.pid === "a").stance !== "cautious", "day 1's sealed orders are still in effect");
  const W2 = world([]); W2.players.b.plans[D1] = { ...world(ids).players.b.plans[D1], sealed: false };
  assert.ok(buildBattleInputs(W2, D1).plans.find(p => p.pid === "b").pieces.length > 1, "never sealed: the draft is used");
});

// ----- armies fight on after their castle falls (battles from 12 Nov 2026) -----
test("a lord whose castle has fallen keeps fighting with what is left, and cannot respawn or fall back", () => {
  // castles no longer burn down on their own, so look through the golden battles for one where a castle falls with an army still standing
  const fight = (c, balV2) => sim.get("runBattle")(J(c.plans), c.seed, { ...J(c.opts), balV2, balV3: balV2, dayNo: 1 });
  const attacksAfterFall = r => { let n = 0; r.results.filter(x => x.fellAt != null).forEach(x => r.events.forEach(e => { if (e.ty === "atk" && e.t > x.fellAt + .5 && r.meta[e.id] && r.meta[e.id].pid === x.pid) n++; })); return n; };
  let found = null; for (let i = 0; i < 40 && !found; i++) { const c = sim.run(`goldenCase(${i})`), on = fight(c, true); if (attacksAfterFall(on) > 0) found = { on, c }; }
  assert.ok(found, "in some fight an orphaned army still attacks after its castle fell");
  const { on, c } = found, off = fight(c, false), fell = on.results.filter(r => r.fellAt != null);
  assert.equal(on.logs.filter(l => /fights on without a castle/.test(l.msg)).length, fell.length);
  assert.equal(off.logs.filter(l => /fights on without a castle/.test(l.msg)).length, 0);
  assert.equal(attacksAfterFall(off), 0, "under the old rules an army ends with its castle");
  assert.ok(!on.events.some(e => e.ty === "respawn" && on.results.some(r => r.pid === e.pid && r.fellAt != null && e.t0 >= r.fellAt)), "no hero respawns after its castle fell");
});

test("from HERO_V3_FROM the day is fought with skill trees: plans carry the tree, and the saved inputs say so", () => {
  sim.run('HERO_V3_FROM = "2026-11-12"');
  try {
    const W = world(ids); ids.forEach((id, i) => { W.players[id].plans[D1].tree = J(sim.run(`autoTree(7, ${i + 3}, "rogue")`)); });
    const doc = fightDay(W, D1, 1), again = fightDay(J(W), D1, 1);
    assert.equal(doc.inputs.heroV3, true); assert.equal(doc.resultHash, again.resultHash);
    assert.ok(doc.inputs.plans.every(p => p.tree && p.tree.b1.length === 6), "every plan carries a six-node tree for each of three trees");
    assert.equal(doc.results.length, 4);
  } finally { sim.run('HERO_V3_FROM = "2099-01-01"'); }
});

test("from the new supply rules, a bot fields at most 6 soldiers and fills only the waves a player could have unlocked", () => {
  const W = botWorld(1, 3);
  for (let n = 0; n < 7; n++) {
    const day = addDays(D1, n), bot = buildBattleInputs(W, day).plans.find(p => p.pid === "bot_1");
    if (!sim.run(`supplyV2For("${day}")`)) continue;
    assert.ok(bot.pieces.filter(p => p.kind === "unit").length <= sim.get("FIELD_MAX"));
    const open = sim.run(`botWavesOpen(${n + 1})`);
    (bot.waves || []).forEach((w, i) => assert.ok(i < open || w.units.length === 0));
  }
});

test("seats are shuffled for wars from SEAT_SHUFFLE_FROM: same lords, a fair draw, the same on every device", async () => {
  const run = week => JSON.parse(sim.run(`(() => { const players = {}; for (let i = 0; i < 10; i++) players["u" + i] = { fromWeek: "0000-00-00", joinedAt: 1000 + i, ...(i >= 8 ? { bot: true } : {}) };
    return JSON.stringify(wRoster({ config: { maxPlayers: 8 }, players }, ${JSON.stringify(week)}).map(p => p.uid)); })()`));
  const before = run("2026-11-11"), after = run("2026-11-23"), again = run("2026-11-23"), other = run("2026-11-30");
  assert.deepEqual(before, ["u0", "u1", "u2", "u3", "u4", "u5", "u6", "u7"], "earlier wars keep sign-up order");
  assert.deepEqual(after.slice().sort(), before.slice().sort(), "the same lords get seats (the bots give way)");
  assert.notDeepEqual(after, before, "the order is shuffled");
  assert.deepEqual(after, again, "the draw is the same every time");
  assert.notDeepEqual(other, after, "a new war draws again");
});

test("an alliance disbanded in yesterday's orders ends today, and is still in force for the battle it was disbanded in", () => {
  const wActivePairs = sim.get("wActivePairs"), wCarriedPairs = sim.get("wCarriedPairs"), D0 = "2026-11-25", D1 = addDays(D0, 1), D2 = addDays(D0, 2);
  const W = { config: { tz: "UTC", lockHour: 20, startDate: D0, maxPlayers: 8 }, players: {}, battles: {
    [D0]: { week: D0, pairsEnd: ["a|b", "c|d"], inputs: { plans: [{ pid: "a", breaks: ["b"] }, { pid: "b", breaks: [] }, { pid: "c", breaks: [] }, { pid: "d", breaks: [] }] } },
    [D1]: { week: D0, pairsEnd: ["c|d"], inputs: { plans: [{ pid: "a", breaks: [] }, { pid: "c", breaks: [] }] } } } };
  assert.deepEqual(J(wCarriedPairs(W, D1)), ["a|b", "c|d"]); // as they stood at the end of day 1
  assert.deepEqual(J(wActivePairs(W, D1)), ["c|d"]); // a disbanded them in day 1's orders: ended for day 2
  assert.deepEqual(J(wActivePairs(W, D2)), ["c|d"]);
});

test("departing allies still fight together tonight", () => {
  const resolve = sim.get("resolveAlliances"), mk = (pid, breaks) => ({ pid, name: pid, breaks, offers: {}, replies: {}, terms: {}, pbetray: {}, auto: false });
  const plans = [mk("a", ["b"]), mk("b", []), mk("c", []), mk("d", [])];
  const r = resolve(plans, { persist: ["a|b"], final: false, prevDay: 1, feuds: [], blocMax: 4, v2: true });
  assert.deepEqual(J(r.pairs), [["a", "b"]]);
});

test("betrayV2: betraying the whole alliance plants every bomb at the same moment", () => {
  const b = buildBattleInputs(world(ids), D1), [a, c, e] = b.plans;
  a.pacts = [c.pid, e.pid]; c.pacts = [a.pid]; e.pacts = [a.pid]; a.betray = { [c.pid]: "At the 2-minute mark", [e.pid]: "At the 2-minute mark" }; a.betrayAll = true;
  const res = sim.get("runBattle")(b.plans, 1, { N: b.N, balV2: true, dayNo: 1 }), bets = res.hl.filter(h => h.kind === "betray" && h.pid === a.pid);
  if (bets.length) { assert.equal(bets.length, 2, "both allies are betrayed"); assert.equal(bets[0].t, bets[1].t, "at the same instant"); assert.equal(res.results.find(r => r.pid === a.pid).treachery, 2, "both bombs went off"); }
  else assert.ok(!res.feudsNew.some(k => k.includes(a.pid)), "no betrayal means no feud (the hero never reached a keep)"); // seed 1 may not get there: the check then is that nothing half-happens
});

test("betrayV2: a betrayal time slot fires once its time is reached, and the new conditions run", () => {
  const fight = (trig, seed, all) => { const b = buildBattleInputs(world(ids), D1), [a, c, e] = b.plans; a.pacts = [c.pid, e.pid]; c.pacts = [a.pid]; e.pacts = [a.pid]; a.betray = { [c.pid]: trig, [e.pid]: trig }; if (all) a.betrayAll = true;
    return sim.get("runBattle")(b.plans, seed, { N: b.N, balV2: true, dayNo: 1 }); };
  const first = r => Math.min(...r.hl.filter(h => h.kind === "betray" && h.pid === "a").map(h => h.t));
  const early = fight("At 0:00", 1, true), late = fight("At 2:00", 1, true);
  assert.ok(early.hl.some(h => h.kind === "betray" && h.pid === "a"), "a betrayal at the start of the battle happens"); assert.ok(first(early) < 60, `at 0:00 it happens early (${first(early)}s)`);
  if (late.hl.some(h => h.kind === "betray" && h.pid === "a")) assert.ok(first(late) >= 120, `at 2:00 nothing happens before 2:00 (${first(late)}s)`);
  for (const trig of ["At 1:00", "When another lord is knocked out", "When their army is gone", "When their hero is away from home"]) { const r = fight(trig, 1, false); assert.ok(Array.isArray(r.hl), trig + " runs"); }
});

test("ordered locked roster keeps exact seat order when expanding or replacing a bot", () => {
  const wRoster = sim.get("wRoster");
  const W = botWorld(2, 2, 4);
  const week = "2026-11-23";
  W.config.startDate = week;
  W.config.roster = { war: 1, week, uids: ["h1", "bot_1", "h0", "bot_2"], ordered: true };
  assert.deepEqual(J(wRoster(W, week).map(p => p.uid)), ["h1", "bot_1", "h0", "bot_2"]);
  W.players.friend1 = { fromWeek: week, joinedAt: 999, nick: "Friend", real: "F", state: { week, cls: "mage" }, plans: {} };
  W.players.bot_1.left = true;
  W.config.roster.uids = ["h1", "friend1", "h0", "bot_2"];
  assert.deepEqual(J(wRoster(W, week).map(p => p.uid)), ["h1", "friend1", "h0", "bot_2"]);
});

test("mid-war joiner starts at startLvl for that week, levels up after battles, and resets next week", () => {
  const wHeroState = sim.get("wHeroState");
  const week = "2026-11-23", d1 = week, d2 = addDays(week, 1), d3 = addDays(week, 2), d4 = addDays(week, 3);
  const W = {
    config: { tz: "UTC", lockHour: 20, startDate: week, maxPlayers: 12 },
    players: {
      joiner: { fromWeek: week, startLvl: 7, startLvlWeek: week, startDay: d3 },
    },
    battles: {
      [d1]: { week, gain: { other: 3 }, xp: {} },
      [d2]: { week, gain: { other: 3 }, xp: {} },
      [d3]: { week, gain: { joiner: 3 }, xp: { joiner: 40 } },
    },
  };
  assert.equal(wHeroState(W, "joiner", week, d3).lvl, 7, "starts at average level on join day");
  assert.equal(wHeroState(W, "joiner", week, d4).lvl, 10, "gains levels from battles fought after joining");
  assert.equal(wHeroState(W, "joiner", week, d4).xp, 40);
  const nextWeek = addDays(week, 7);
  assert.equal(wHeroState(W, "joiner", nextWeek, nextWeek).lvl, 1, "startLvl does not leak into the next war");
});

test("mid-war map resize (10 to 12 lords) remaps rivals' previous-day units, heroes, and walls into their new castle zones", () => {
  const week = "2026-11-23", d2 = addDays(week, 1);
  const W = botWorld(10, 0, 10);
  W.config.startDate = week;
  const uids10 = Object.keys(W.players);
  W.config.roster = { war: 1, week, uids: uids10, ordered: true };
  const L10 = sim.run("seatLayout(10, true)");
  // Give every lord a hero, 3 soldiers, and a wall on the 10-player map
  uids10.forEach((uid, i) => {
    const c10 = L10.castles[i], z10 = [...sim.run(`zoneFor(${JSON.stringify(c10)}, ${L10.N}, ${JSON.stringify(L10.castles)}, true)`)];
    const [hr, hc] = z10[0].split(",").map(Number);
    const [u1r, u1c] = z10[1].split(",").map(Number);
    const [u2r, u2c] = z10[2].split(",").map(Number);
    const [wr, wc] = z10[3].split(",").map(Number);
    W.players[uid].plans[week] = {
      cls: "warrior", castle: c10, mapN: L10.N, sealed: true,
      pieces: [
        { kind: "champ", r: hr, c: hc },
        { kind: "unit", id: "u1", type: "footman", hp: 1, r: u1r, c: u1c },
        { kind: "unit", id: "u2", type: "bowman", hp: 1, r: u2r, c: u2c },
        { kind: "wall", r: wr, c: wc, dir: "h" },
      ],
      targets: uids10.filter(x => x !== uid).slice(0, 3),
    };
  });
  W.battles[week] = fightDay(W, week, 1);
  // Expand war to 12 lords by adding 2 bots
  W.config.maxPlayers = 12;
  W.players.bot_11 = { fromWeek: "0000-00-00", joinedAt: 100, bot: true, nick: "Bot 11", real: "Bot", state: { cls: "mage" }, plans: {} };
  W.players.bot_12 = { fromWeek: "0000-00-00", joinedAt: 101, bot: true, nick: "Bot 12", real: "Bot", state: { cls: "rogue" }, plans: {} };
  W.config.roster.uids = uids10.concat(["bot_11", "bot_12"]);
  const L12 = sim.run("seatLayout(12, true)");
  // Both normal battle inputs and test simulation must remap all 10 existing lords' pieces onto the 12-player map
  const day2 = buildBattleInputs(W, d2, { uid: "h0", test: { mine: W.players.h0.plans[week] } });
  assert.equal(day2.N, L12.N);
  assert.equal(day2.plans.length, 12);
  for (let i = 0; i < 10; i++) {
    const pl = day2.plans[i];
    const z12 = sim.run(`zoneFor(${JSON.stringify(L12.castles[i])}, ${L12.N}, ${JSON.stringify(L12.castles)}, true)`);
    assert.equal(pl.pieces.filter(pc => pc.kind === "champ").length, 1, `${pl.pid} keeps hero`);
    assert.equal(pl.pieces.filter(pc => pc.kind === "unit").length, 2, `${pl.pid} keeps all soldiers`);
    assert.equal(pl.pieces.filter(pc => pc.kind === "wall").length, 1, `${pl.pid} keeps wall`);
    pl.pieces.forEach(pc => assert.ok(z12.has(`${pc.r},${pc.c}`), `${pl.pid} piece inside 12-player zone`));
  }
});

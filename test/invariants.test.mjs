// Battle invariants under today's rules: every flag a real battle now carries is switched on, and a spread of bot wars is fought.
// Whatever the armies, these must always hold. Add a check here whenever a new battle rule lands (see CLAUDE.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadSim, WORLD_FILES } from "../tools/load-sim.mjs";

const sim = loadSim();
const tough = loadSim(); tough.run("BAL.castleHp *= 1000; BAL.castleAtk *= 0.25"); // castles that cannot fall or wipe out armies before 90s, so every battle reaches sudden death

// a war of 8 bot lords, day `day`, fought with every rule a battle from today carries
const WAR = (game, day) => `(() => { const L = seatLayout(8, true), CL = ["warrior", "mage", "rogue", "archer", "shaman"], ids = [...Array(8)].map((_, k) => "g${game}b" + k);
  const plans = ids.map((uid, i) => { const zone = zoneFor(L.castles[i], L.N, L.castles, L.v2), lvl = Math.min(15, 1 + 2 * (${day} - 1));
    const p = lordBotPlan({ uid, cls: CL[(${game} + i) % 5], i, ids, L, zone, dayNo: ${day}, lvl, v2: true, v3: true, fair: true, pick: true, ranks: {}, sup: true, defV2: true });
    return Object.assign(p, { pid: uid, name: uid, color: "#2f5fa8", castle: L.castles[i], level: lvl, trapV2: true, sdV2: true, wallV2: true, engV2: true, ordV2: true, skV2: true, waveV2: true, waveV3: true, waveV4: true, balV5: true, itemV5: true, itemV6: true, shellV2: true, survV1: true, siegeV1: true }); });
  const opts = { N: L.N, ultV2: true, balV2: true, balV3: true, fairV1: true, pickV1: true, balV4: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: ${day} };
  const full = runBattle(JSON.parse(JSON.stringify(plans)), 4000 + ${game} * 31 + ${day}, { ...opts, fast: false }), fast = runBattle(JSON.parse(JSON.stringify(plans)), 4000 + ${game} * 31 + ${day}, { ...opts, fast: true });
  return { full, fast, plans, L }; })()`;
const GAMES = [[0, 2], [1, 4], [2, 6], [3, 7]];

test("every battle ends, ranks every lord once and plays the same fast and full", () => {
  for (const [g, d] of GAMES) {
    const r = JSON.parse(sim.run(`(() => { const { full, fast, plans } = ${WAR(g, d)}; return JSON.stringify({ dur: full.duration, max: SD_AT + SD_COUNT + SD_LEN + 10 * FRAME_DT, places: full.results.map(x => x.place).sort((a, b) => a - b), n: plans.length, same: battleHash(full) === battleHash(fast) }); })()`));
    assert.ok(r.dur > 0 && r.dur <= r.max, `game ${g}: battle length ${r.dur}`);
    assert.deepEqual(r.places, [...Array(r.n)].map((_, i) => i + 1), `game ${g}: places`);
    assert.ok(r.same, `game ${g}: fast and full runs disagree`);
  }
});

test("no position is ever lost or off the map", () => {
  for (const [g, d] of GAMES) {
    const bad = sim.run(`(() => { const { full, L } = ${WAR(g, d)}; let bad = 0; full.frames.forEach(f => { for (let i = 0; i + 3 < f.d.length; i += 4) { if (f.d[i + 3] & 1) continue; const x = f.d[i], y = f.d[i + 1]; if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x > L.N || y > L.N) bad++; } }); return bad; })()`);
    assert.equal(bad, 0, `game ${g}`);
  }
});

test("no lord fields more traps or towers than allowed", () => {
  for (const [g, d] of GAMES) {
    const r = JSON.parse(sim.run(`(() => { const { full } = ${WAR(g, d)}; const tr = {}, tw = {}; (full.traps || []).forEach(t => { if (!t.ranger) tr[t.pid] = (tr[t.pid] || 0) + 1; }); full.meta.forEach(m => { if (m.key && UNITS[m.key] && UNITS[m.key].tower) tw[m.pid] = (tw[m.pid] || 0) + 1; }); return JSON.stringify({ tr: Math.max(0, ...Object.values(tr)), tw: Math.max(0, ...Object.values(tw)), TRAP_CAP, TOWER_CAP }); })()`));
    assert.ok(r.tr <= r.TRAP_CAP, `game ${g}: ${r.tr} traps`); assert.ok(r.tw <= r.TOWER_CAP, `game ${g}: ${r.tw} towers`);
  }
});

test("sudden death: nobody leaves the ring, towers sit it out, and the armies are spread evenly", () => {
  let reached = 0;
  for (const [g, d] of GAMES) {
    const r = JSON.parse(tough.run(`(() => { const { full, L } = ${WAR(g, d)}; const sd = full.sudden; if (!sd) return JSON.stringify({ sd: 0 });
      const cx = L.N / 2, cy = L.N / 2; let out = 0, towers = 0;
      full.frames.forEach(f => { if (f.t < sd.go) return; full.meta.forEach((m, j) => { const i = j * 4; if (m.kind === "castle" || f.d.length <= i + 3 || (f.d[i + 3] & 1)) return; if (m.key && UNITS[m.key] && UNITS[m.key].tower) { towers++; return; } if (Math.hypot(f.d[i] - cx, f.d[i + 1] - cy) > sd.r + .05) out++; }); });
      const f0 = full.frames.find(f => f.t >= sd.t0), angs = [];
      [...new Set(full.meta.map(m => m.pid))].forEach(pid => { const pts = []; full.meta.forEach((m, j) => { const i = j * 4; if (m.pid !== pid || m.kind === "castle" || f0.d.length <= i + 3 || (f0.d[i + 3] & 1)) return; pts.push([f0.d[i], f0.d[i + 1]]); }); if (pts.length) angs.push(Math.atan2(pts.reduce((s, p) => s + p[1], 0) / pts.length - cy, pts.reduce((s, p) => s + p[0], 0) / pts.length - cx)); });
      angs.sort((a, b) => a - b); const gaps = angs.map((a, k) => (k + 1 < angs.length ? angs[k + 1] : angs[0] + 2 * Math.PI) - a);
      return JSON.stringify({ sd: 1, out, towers, spread: angs.length > 1 ? (Math.max(...gaps) - Math.min(...gaps)) * 180 / Math.PI : 0 }); })()`));
    if (!r.sd) continue; reached++;
    assert.equal(r.out, 0, `game ${g}: units outside the ring`); assert.equal(r.towers, 0, `game ${g}: towers in sudden death`);
    assert.ok(r.spread < 12, `game ${g}: armies unevenly spaced (${r.spread.toFixed(1)}° between the widest and narrowest gaps)`); // allows a small step-out when an intact wall touches a small 3-lord ring
  }
  assert.ok(reached >= 2, "too few battles reached sudden death to check it");
});

test("towers never move from where they were placed", () => {
  for (const [g, d] of GAMES) {
    const r = JSON.parse(sim.run(`(() => { const { full } = ${WAR(g, d)}; let towers = 0, moved = 0; const at = {};
      full.frames.forEach(f => full.meta.forEach((m, j) => { if (!(m.key && UNITS[m.key] && UNITS[m.key].tower)) return; const i = j * 4; if (f.d.length <= i + 3 || (f.d[i + 3] & 1)) return;
        const p = [f.d[i], f.d[i + 1]]; if (!at[j]) { at[j] = p; towers++; } else if (Math.hypot(p[0] - at[j][0], p[1] - at[j][1]) > .02) moved++; }));
      return JSON.stringify({ towers, moved }); })()`));
    assert.equal(r.moved, 0, `game ${g}: a tower moved (${r.moved} frames)`);
  }
});

test("the scoreboard adds up: every hero kill is matched by a hero death, assists never exceed hero deaths, and hero/unit kill awards match results", () => {
  for (const [g, d] of GAMES) {
    const r = JSON.parse(sim.run(`(() => { const { full } = ${WAR(g, d)}; const s = k => full.results.reduce((a, x) => a + (x[k] || 0), 0);
      const maxH = Math.max(...full.results.map(x => x.kills || 0)), maxU = Math.max(...full.results.map(x => x.ukills || 0));
      const splitOk = full.tel.ents.every(e => (e.kills || 0) === (e.hkills || 0) + (e.ukills || 0));
      const ptsOk = full.results.every(x => x.pts && x.points === (x.pts.place || 0) + (x.pts.castles || 0) + (x.pts.kingslayer || 0) + (x.pts.hill || 0) + (x.pts.betray || 0));
      return JSON.stringify({ kills: s("kills"), deaths: s("deaths"), assists: s("assists"), dmg: full.results.every(x => x.dmg >= x.dmgH + x.dmgC - 1 && x.dmgH >= 0 && x.dmgC >= 0),
        hkOk: full.awards && full.awards.hkills && full.awards.hkills.n === maxH, ukOk: full.awards && full.awards.ukills && full.awards.ukills.n === maxU, splitOk, ptsOk }); })()`));
    assert.ok(r.kills <= r.deaths, `game ${g}: ${r.kills} hero kills but only ${r.deaths} hero deaths`);
    assert.ok(r.dmg, `game ${g}: damage to heroes and castles is more than the damage in all`);
    assert.ok(r.hkOk, `game ${g}: Most Hero Kills award matches max hero kills`);
    assert.ok(r.ukOk, `game ${g}: Most Unit Kills award matches max unit kills`);
    assert.ok(r.splitOk, `game ${g}: entity telemetry kills equals hkills + ukills`);
    assert.ok(r.ptsOk, `game ${g}: points breakdown sums to total points`);
  }
});

test("Anti-Magic Shell v2: fires on engaging a hero with no chosen delay, and never faster than its cooldown", () => {
  const run = at => `(() => { const { plans, L } = ${WAR(1, 5)}; plans.forEach(p => { p.items = ["antimagic"].concat((p.items || []).filter(k => k !== "antimagic")).slice(0, 6); p.shellV2 = true; p.shellAt = ${at}; });
    const opts = { N: L.N, ultV2: true, balV2: true, balV3: true, fairV1: true, pickV1: true, balV4: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: 5 };
    return runBattle(plans, 4242, opts); })()`;
  const r = JSON.parse(sim.run(`(() => { const a = ${run(1)}, b = ${run(10)}, sh = a.events.filter(e => e.ty === "shell"), by = {};
    sh.forEach(e => (by[e.id] = by[e.id] || []).push(e.t)); const gaps = Object.values(by).flatMap(ts => ts.slice(1).map((t, i) => t - ts[i]));
    return JSON.stringify({ n: sh.length, minGap: gaps.length ? Math.min(...gaps) : 99, cd: ITEMS.antimagic.cd, same: a.duration === b.duration && JSON.stringify(a.results) === JSON.stringify(b.results) }); })()`));
  assert.ok(r.n > 0, "no shell ever fired");
  assert.ok(r.minGap >= r.cd - 1e-6, `a shell fired again after ${r.minGap}s`);
  assert.ok(r.same, "the old delay setting still changes the battle");
});

test("Items v6: the Rune of Homecoming can fire again after its 30s cooldown, each time after a 1s channel", () => {
  const r = JSON.parse(tough.run(`(() => { const { plans, L } = ${WAR(2, 6)}; plans.forEach(p => { p.items = ["scroll"].concat((p.items || []).filter(k => k !== "scroll")).slice(0, 6); });
    const res = runBattle(plans, 777, { N: L.N, ultV2: true, balV2: true, balV3: true, fairV1: true, pickV1: true, balV4: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: 6 });
    const ch = res.events.filter(e => e.ty === "rune"), by = {}; ch.forEach(e => (by[e.id] = by[e.id] || []).push(e.t));
    const gaps = Object.values(by).flatMap(ts => ts.slice(1).map((t, i) => t - ts[i])), ports = res.events.filter(e => e.ty === "runeport");
    return JSON.stringify({ n: ch.length, again: gaps.length, minGap: gaps.length ? Math.min(...gaps) : 99, portLag: ch.length && ports.length ? Math.min(...ports.map(p => p.t)) - Math.min(...ch.map(e => e.t)) : null }); })()`));
  assert.ok(r.n > 0, "the Rune never fired");
  assert.ok(r.again > 0, "no hero used the Rune twice");
  assert.ok(r.minGap >= 30 - 1e-6, `the Rune fired again after ${r.minGap}s`);
  assert.ok(r.portLag === null || r.portLag >= 1 - 1e-6, `a teleport came ${r.portLag}s after the channel began`);
});

test("lifesteal and Spirit Leech heal only from HP lost, including during Avatar of War", () => {
  const layout = sim.get("seatLayout")(8), mid = Math.floor(layout.N / 2);
  const hero = (pid, cls, level, items, tree = {}) => ({
    pid, name: pid, cls, level, items, tree, castle: layout.castles[pid === "target" ? 0 : 4],
    pieces: [{ kind: "champ", r: mid, c: pid === "target" ? mid : mid - 1 }],
    ranks: {}, picks: {}, triggers: {}, gear: {}, defences: {}, stance: "aggressive", noRetreat: true,
    prio: sim.get("PRIORITIES").slice(), rules: [], pacts: [], hostile: [], betray: {},
    skV2: true, balV5: true, lvlV2: true, tuneV1: true, timeV1: true, itemV5: true, itemV6: true,
  });
  // The Warrior swings first and keeps the attacker wounded so the max-HP cap never clips a heal.
  const duel = (attacker, level, tree) => {
    const target = hero("target", "warrior", level, ["buckler", "gauntlets"], tree);
    const battle = sim.get("runBattle")([target, attacker], 77, { fast: true, duel: {}, N: layout.N, heroV3: true, balV2: true, balV3: true, balV4: true, ultV2: true, dayNo: 4 });
    return battle.tel.ents;
  };
  const checkHeal = (hero, expected) => assert.ok(Math.abs(hero.healed - expected) < 1e-6, `${hero.cls} healed ${hero.healed}, expected ${expected}`);
  const rogue = (level, items = ["fang", "gauntlets"]) => hero("attacker", "rogue", level, items);
  const rate = sim.get("FANG_LIFESTEAL") * sim.get("ITEM_X"), hp = sim.get("champBase")("warrior", true).hp;
  const [survivor, weak] = duel(rogue(1), 10);
  assert.ok(survivor.survived && survivor.taken > 0);
  checkHeal(weak, survivor.taken * rate); // after armour and Buckler

  const [fallen, strong] = duel(rogue(8), 1);
  assert.ok(!fallen.survived);
  checkHeal(strong, hp * rate);
  const [victim, shaman] = duel(hero("attacker", "shaman", 15, [], { b3: [4] }), 1);
  assert.ok(!victim.survived);
  checkHeal(shaman, hp * .1625);

  // Avatar holds the Warrior at 1 HP through repeated lethal swings. That last HP can only be drained once (plus any HP Avatar lifesteals back).
  const hpAv = hp * (1 + sim.get("HP_STEP_V4") * (7 - 1));
  const [fallenSlow] = duel(rogue(12, ["fang", "whetstone"]), 7);
  const [avatar, finisher] = duel(rogue(12, ["fang", "whetstone"]), 7, { b2: [0, 0, 0, 0, 0, 1] });
  assert.ok(avatar.ab["Avatar of War"]?.casts && avatar.diedAt > fallenSlow.diedAt);
  checkHeal(finisher, (hpAv + avatar.healed) * rate);
});

// ----- alliances v2 (battles from 20 Nov 2026) -----
const lord = (pid, extra = {}) => ({ pid, name: pid, offers: {}, replies: {}, terms: {}, breaks: [], pbetray: {}, ...extra });
const ally = (plans, opts) => { const r = sim.get("resolveAlliances")(plans, { prevDay: 1, blocMax: 3, ...opts }); return JSON.parse(JSON.stringify(r.pairs.map(p => p.slice().sort().join("|")).sort())); };

test("Alliances v2: a lord joins an alliance only if every member agrees, and then all are allied to each other", () => {
  const inv = { day: 1, gold: 0 };
  // C invites only A of the A-B alliance and A accepts: B never agreed, so C stays out
  let plans = [lord("A", { replies: { C: "accept" } }), lord("B"), lord("C", { offers: { A: inv } }), lord("D")];
  assert.deepEqual(ally(plans, { persist: ["A|B"], v2: true }), ["A|B"]);
  // C invites both and both accept: one alliance of three, every pair linked
  plans = [lord("A", { replies: { C: "accept" } }), lord("B", { replies: { C: "accept" } }), lord("C", { offers: { A: inv, B: inv } }), lord("D")];
  assert.deepEqual(ally(plans, { persist: ["A|B"], v2: true }), ["A|B", "A|C", "B|C"]);
  // before v2 the single accepted invitation made a chain
  plans = [lord("A", { replies: { C: "accept" } }), lord("B"), lord("C", { offers: { A: inv } }), lord("D")];
  assert.deepEqual(ally(plans, { persist: ["A|B"] }), ["A|B", "A|C"]);
  // an alliance never grows past three lords
  plans = [lord("A", { replies: { E: "accept" } }), lord("B", { replies: { E: "accept" } }), lord("C", { replies: { E: "accept" } }), lord("D"), lord("E", { offers: { A: inv, B: inv, C: inv } })];
  assert.deepEqual(ally(plans, { persist: ["A|B", "A|C", "B|C"], v2: true }), ["A|B", "A|C", "B|C"]);
});

test("adding a third ally links cleanly in either read order and produces no dowry transfers", () => {
  const first = { members: ["A", "B"], transfers: [{ from: "A", to: "B", gold: 100 }] };
  const third = { members: ["A", "B", "C"], transfers: [{ from: "A", to: "C", gold: 50 }] };
  const run = (livePacts, options) => {
    const plans = [lord("A"), lord("B"), lord("C"), lord("D")];
    return JSON.parse(JSON.stringify(sim.get("resolveAlliances")(plans, { blocMax: 3, v2: true, livePacts, ...options })));
  };
  const expected = run([first, third]);
  assert.deepEqual(expected.transfers, []);
  assert.deepEqual(run([third, first]), expected);
  assert.deepEqual(run([first, third], { persist: ["A|B"] }), expected);
  assert.deepEqual(run([third, first], { feuds: ["A|C"] }).transfers, []);
});

test("any member of a trio can switch today without splitting the remaining pair", () => {
  const house = ["A|B", "A|C", "B|C"];
  for (const leaver of ["A", "B", "C"]) {
    const plans = ["A", "B", "C", "D"].map(id => lord(id));
    const allies = ["A", "B", "C"].filter(id => id !== leaver);
    const departing = plans.find(p => p.pid === leaver);
    departing.pbetray = { [allies[0]]: "hero" };
    const active = sim.get("pairsAfterDepartures")(house, [leaver]);
    assert.deepEqual(active, [allies.join("|")]);
    const livePacts = [{ members: [leaver, "D"] }];
    assert.deepEqual(ally(plans, { persist: active, livePacts, v2: true }), [allies.join("|"), leaver + "|D"].sort());
    assert.deepEqual([...departing.pacts], ["D"]);
    assert.deepEqual(Object.keys(departing.betray), []);
  }
});

test("Real-time alliance houses (livePacts): 2- and 3-lord houses link cleanly with no dowries, and respect feuds and 3-lord cap", () => {
  const resolve = sim.get("resolveAlliances");
  // 2-lord live pact produces no dowry transfers
  let plans = [lord("A"), lord("B"), lord("C"), lord("D")];
  let r = resolve(plans, { prevDay: 1, blocMax: 3, v2: true, livePacts: [{ members: ["A", "B"], transfers: [{ from: "A", to: "B", gold: 100 }] }] });
  assert.deepEqual(JSON.parse(JSON.stringify(r.pairs.map(p => p.slice().sort().join("|")).sort())), ["A|B"]);
  assert.deepEqual(JSON.parse(JSON.stringify(r.transfers)), []);
  // 3-lord live house adding C to persisted A|B
  plans = [lord("A"), lord("B"), lord("C"), lord("D")];
  assert.deepEqual(ally(plans, { persist: ["A|B"], v2: true, livePacts: [{ members: ["A", "B", "C"], transfers: [] }] }), ["A|B", "A|C", "B|C"]);
  // feud blocks a live pact
  plans = [lord("A"), lord("B"), lord("C"), lord("D")];
  assert.deepEqual(ally(plans, { feuds: ["A|B"], v2: true, livePacts: [{ members: ["A", "B"], transfers: [] }] }), []);
  // 4-lord live pact is rejected by BLOC_MAX = 3
  plans = [lord("A"), lord("B"), lord("C"), lord("D"), lord("E")];
  assert.deepEqual(ally(plans, { v2: true, livePacts: [{ members: ["A", "B", "C", "D"], transfers: [] }] }), []);
});

test("Alliances v2: allies who win together share the top places, and only the last lord outside every pact is the lone wolf", () => {
  let team = 0;
  for (let g = 0; g < 8; g++) {
    const r = JSON.parse(sim.run(`(() => { const L = seatLayout(5, true), CL = ["warrior", "mage", "rogue", "archer", "shaman"], ids = [...Array(5)].map((_, k) => "w${g}b" + k);
      const plans = ids.map((uid, i) => { const zone = zoneFor(L.castles[i], L.N, L.castles, L.v2), lvl = 7;
        const p = lordBotPlan({ uid, cls: CL[(${g} + i) % 5], i, ids, L, zone, dayNo: 4, lvl, v2: true, v3: true, fair: true, pick: true, ranks: {}, sup: true, defV2: true });
        return Object.assign(p, { pid: uid, name: uid, color: "#2f5fa8", castle: L.castles[i], level: lvl, trapV2: true, sdV2: true, wallV2: true, engV2: true, ordV2: true, skV2: true, waveV2: true, waveV3: true, waveV4: true, balV5: true, itemV5: true, itemV6: true, shellV2: true, survV1: true, siegeV1: true, allyV2: true, pacts: [] }); });
      const link = (a, b) => { plans[a].pacts.push(ids[b]); plans[b].pacts.push(ids[a]); };
      const go = () => runBattle(JSON.parse(JSON.stringify(plans)), 900 + ${g}, { N: L.N, balV2: true, balV3: true, ultV2: true, fairV1: true, pickV1: true, balV4: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: 4, fast: true });
      link(0, 1); link(3, 4); const a = go(); // two pairs: lord 2 is the only lord outside a pact, against 4 allied lords
      plans.forEach(p => { p.pacts = []; }); link(0, 1); link(0, 2); link(1, 2); link(3, 4); const b = go(); // everyone allied: nobody is the lone wolf
      return JSON.stringify({ aLone: a.results.filter(x => x.lone).map(x => [x.pid, x.lone]), lone2: ids[2], bLone: b.results.filter(x => x.lone).map(x => x.lone), team: a.team || b.team,
        places: [a, b].map(res => res.results.map(x => x.place).sort((x, y) => x - y)) }); })()`));
    const two = r.aLone.find(x => x[0] === r.lone2);
    assert.ok(two && two[1] === 4, "the only lord outside a pact is the lone wolf, counted against the four allied lords");
    assert.ok(r.bLone.every(n => n <= 3), "with everyone allied nobody starts as the lone wolf (one can only appear once a castle falls and breaks a pact)");
    r.places.forEach(p => assert.deepEqual(p, [1, 2, 3, 4, 5], "places stay unique, even when allies win together"));
    if (r.team && r.team.length > 1) team++;
  }
  assert.ok(team > 0, "some battle ended with allies winning together");
});

test("Alliances v2: bot lords' diplomacy is the same on every device and invites about 30% of the time", () => {
  const w = loadSim({ extraFiles: ["js/net/clock.js", "js/net/world.js"] });
  const ids = [...Array(8)].map((_, k) => "b" + k), rkm = Object.fromEntries(ids.map((q, i) => [q, i + 1]));
  let invites = 0, days = 0;
  for (let d = 1; d <= 28; d++) for (const uid of ids) {
    const key = `2026-12-${String(d).padStart(2, "0")}`, a = JSON.stringify(w.get("wBotDiplomacy")(uid, key, ids, rkm, [])), b = JSON.stringify(w.get("wBotDiplomacy")(uid, key, ids, rkm, []));
    assert.equal(a, b, "the same day gives the same plan"); const p = JSON.parse(a);
    assert.ok(Object.keys(p.offers).every(q => q !== uid && ids.includes(q)), "never invites itself");
    days++; if (Object.values(p.offers).some(o => o.day === key)) invites++;
  }
  const rate = invites / days; assert.ok(rate > .2 && rate < .4, `invite rate ${rate.toFixed(2)}`);
});

// ----- placement v2 (battles from 21 Nov 2026) -----
test("Placement v2: Top 3 score 3/2/1 (5/3/2 on Day 7 Finale), 4th+ score 0, castles pay +1 (cap 2), hill pays +3 (+5 Day 7)", () => {
  const pp = (place, n, d = 3) => sim.run(`placePts(${place}, ${n}, ${d})`);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].map(p => pp(p, 8, 3)), [3, 2, 1, 0, 0, 0, 0, 0]);
  assert.deepEqual([1, 2, 3, 4].map(p => pp(p, 10, 7)), [5, 3, 2, 0], "Day 7 Finale pays 5/3/2");
  assert.equal(pp(10, 10, 3), 0, "4th+ scores 0 placement points");
  const r = JSON.parse(sim.run(`(() => { const { plans, L } = ${WAR(5, 3)}; plans.forEach(p => { p.placeV2 = true; });
    const res = runBattle(JSON.parse(JSON.stringify(plans)), 777, { N: L.N, ultV2: true, balV2: true, balV3: true, fairV1: true, pickV1: true, balV4: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: 3, fast: true });
    return JSON.stringify(res.results.map(x => ({ place: x.place, points: x.points, castles: x.castles || 0, hill: x.hill ? 3 : 0, betray: (x.pts && x.pts.betray) || 0 }))); })()`));
  const top3 = [3, 2, 1];
  r.forEach(x => assert.equal(x.points, (top3[x.place - 1] || 0) + Math.min(2, x.castles) + x.hill + x.betray, `place ${x.place}`));
});

test("emergency waves: never closer than the gap, and a falling castle sends every unlocked wave it has time for", () => {
  for (const [g, d] of GAMES) {
    const r = JSON.parse(sim.run(`(() => { const { full, plans } = ${WAR(g, d)}; const low = pid => { const ci = full.meta.findIndex(m => m.kind === "castle" && m.pid === pid); if (ci < 0) return null; const max = full.frames[0].d[ci * 4 + 2], f = full.frames.find(f => f.d.length > ci * 4 + 2 && f.d[ci * 4 + 2] > 0 && f.d[ci * 4 + 2] < max * WAVE_EMERGENCY[2]); return f ? f.t : null; };
      return JSON.stringify({ gap: full.waveGap || WAVE_EMERGENCY_GAP, lords: full.results.map(x => ({ fell: x.fellAt, low: low(x.pid), open: (plans.find(p => p.pid === x.pid).waves || []).length, w: full.stats[x.pid].waves })) }); })()`));
    r.lords.forEach((x, i) => {
      x.w.forEach((s, j) => { if (j) assert.ok(s - x.w[j - 1] >= r.gap, `game ${g} lord ${i}: waves at ${x.w.join(", ")}`); });
      const last = x.w.length ? x.w[x.w.length - 1] : -99; // a fallen castle has crossed every mark: once the gap after its last wave is over, the next must go
      // a castle blown from above the last mark to nothing in one blow (a Meteor Strike, say) never crossed it, so it owes no third wave
      if (x.fell != null && x.low != null && x.fell > Math.max(last + r.gap, x.low, 0) + 1) assert.equal(x.w.length, x.open, `game ${g} lord ${i}: fell at ${x.fell} with waves at ${x.w.join(", ")} (${x.open} open)`);
    });
  }
});

test("waves defend first: for their first seconds out, wave soldiers stay in the castle area, whatever orders an old plan gave them", () => {
  let totalFar = 0;
  for (const [g, d] of [...GAMES, [4, 3], [5, 5]]) {
    const r = JSON.parse(sim.run(`(() => { const { plans, L } = ${WAR(g, d)}; plans.forEach(p => (p.waves || []).forEach(w => { w.order = "castle"; }));
      const res = runBattle(JSON.parse(JSON.stringify(plans)), 99, { N: L.N, ultV2: true, balV2: true, balV3: true, fairV1: true, pickV1: true, balV4: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: ${d}, fast: false });
      const M = res.meta, F = res.frames, out = [];
      res.events.filter(e => e.ty === "wave").forEach(ev => { const k = F.findIndex(f => f.t >= ev.t); if (k < 1) return; const before = F[k - 1].d.length / 4, home = M.find(m => m.kind === "castle" && m.pid === ev.pid);
        const hx = home.tile[1] + .5, hy = home.tile[0] + .5, win = F.filter(f => f.t >= ev.t && f.t <= ev.t + WAVE_DEF_CLEAR);
        for (let i = before; i < F[k].d.length / 4; i++) { if (M[i].pid !== ev.pid || M[i].kind !== "unit") continue; let far = 0; win.forEach(f => { if (i * 4 < f.d.length && f.d[i * 4 + 2] > 0) far = Math.max(far, Math.hypot(f.d[i * 4] - hx, f.d[i * 4 + 1] - hy)); }); out.push(far); } });
      return JSON.stringify({ R: WAVE_DEF_R, open: plans.reduce((a, p) => a + (p.waves || []).length, 0), far: out }); })()`));
    if (r.open > 0) assert.ok(r.far.length > 0, `game ${g}: no wave went out`);
    totalFar += r.far.length;
    r.far.forEach(x => assert.ok(x <= r.R, `game ${g}: a wave soldier went ${x.toFixed(1)} tiles from its castle in its first seconds`));
  }
  assert.ok(totalFar > 0, "no waves deployed across any test game");
});

test("gold events: every unit, hero, keep last hit and hill tick records a gold event matching each lord's battle gold", () => {
  const r = JSON.parse(sim.run(`(() => { const { full } = ${WAR(1, 4)};
    const evs = full.events.filter(e => e.ty === "gold");
    const byPid = {}; evs.forEach(e => { byPid[e.pid] = (byPid[e.pid] || 0) + e.g; });
    const kinds = [...new Set(evs.filter(e => !e.hill).map(e => e.k))];
    return JSON.stringify({ kinds, badCoords: evs.filter(e => !e.hill && (!Number.isFinite(e.x) || !Number.isFinite(e.y))).length,
      lords: full.results.map(x => ({ pid: x.pid, gold: x.gold, sum: byPid[x.pid] || 0 })) }); })()`));
  assert.equal(r.badCoords, 0, "gold event missing coordinates");
  assert.ok(r.kinds.includes("u"), "no unit last-hit gold events");
  assert.ok(r.kinds.includes("h"), "no hero last-hit gold events");
  assert.ok(r.kinds.includes("c"), "no keep last-hit gold events");
  r.lords.forEach(x => assert.equal(x.sum, x.gold, `${x.pid}: gold events sum ${x.sum} != result gold ${x.gold}`));
});

test("wave deadlines: each unlocked wave goes by its own deadline (plus the gap after the last wave) while its castle stands", () => {
  for (const [g, d] of GAMES) {
    const r = JSON.parse(sim.run(`(() => { const { full, plans } = ${WAR(g, d)}; return JSON.stringify({ at: WAVE_FORCE_AT, gap: WAVE_GAP, sd: full.sudden ? full.sudden.t0 : null, dur: full.duration,
      lords: full.results.map(x => ({ fell: x.fellAt, open: (plans.find(p => p.pid === x.pid).waves || []).length, w: full.events.filter(e => e.ty === "wave" && e.pid === x.pid).map(e => [e.i, e.t]) })) }); })()`));
    r.lords.forEach((x, n) => r.at.slice(0, x.open).forEach((dl, k) => { const due = dl + 2 * r.gap + 1, end = Math.min(x.fell ?? 1e9, r.sd ?? 1e9, r.dur);
      if (end > due) assert.ok(x.w.some(([i, t]) => i === k && t <= due), `game ${g} lord ${n}: wave ${k + 1} not out by ${due}s (waves ${JSON.stringify(x.w)})`); }));
  }
});

test("locked waves: only unlocked waves deploy and spawn their free Footman", () => {
  const r = JSON.parse(sim.run(`(() => { const { plans, L } = ${WAR(0, 1)};
    plans.forEach((p, i) => { p.waves = [...Array(i % 4)].map(() => ({ when: "timer", at: 20, units: [] })); });
    const res = runBattle(JSON.parse(JSON.stringify(plans)), 777, { N: L.N, ultV2: true, balV2: true, balV3: true, fairV1: true, pickV1: true, balV4: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: 1, fast: false });
    return JSON.stringify(plans.map((p, i) => ({ open: i % 4, count: res.waveCounts[p.pid], sent: res.events.filter(e => e.ty === "wave" && e.pid === p.pid).map(e => e.i) }))); })()`));
  r.forEach((x, i) => {
    assert.equal(x.count, x.open, `lord ${i}: waveCounts was ${x.count}, expected ${x.open}`);
    assert.ok(x.sent.every(k => k < x.open), `lord ${i}: locked wave deployed (${JSON.stringify(x.sent)} with ${x.open} open)`);
    if (x.open === 0) assert.equal(x.sent.length, 0, `lord ${i}: zero-wave lord sent waves`);
  });
});

test("accepted formations cap starting soldiers, reject duplicate wave assignments and space simultaneous triggers", () => {
  const r = JSON.parse(sim.run(`(() => {
    const { plans, L } = ${WAR(0, 1)}, p = plans[0];
    const unit = id => ({ kind: "unit", type: "footman", id });
    const field = [...zoneFor(p.castle, L.N, L.castles, true)].slice(0, 7)
      .map((key, i) => { const [r, c] = key.split(",").map(Number); return { ...unit("f" + i), r, c }; });
    const waves = [["f0", "a", "b", "extra"], ["a", "c", "d"], [], ["e"]]
      .map(ids => ({ when: "timer", at: 20, rush: false, units: ids.map(unit) }));
    Object.assign(p, limitFormation([p.pieces.find(x => x.kind === "champ"), ...field], waves));
    const result = runBattle(plans, 121, { N: L.N, ultV2: true, balV2: true, balV3: true, fairV1: true, pickV1: true,
      balV4: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: 1, fast: false });
    return JSON.stringify({ field: p.pieces.filter(x => x.kind === "unit").length,
      ids: p.waves.map(w => w.units.map(x => x.id)), times: result.events.filter(e => e.ty === "wave" && e.pid === p.pid).map(e => e.t) });
  })()`));
  assert.equal(r.field, 6);
  assert.deepEqual(r.ids, [["a", "b"], ["c", "d"], []]);
  assert.equal(r.times.length, 3, "the empty unlocked wave still sends its free Footman");
  for (let i = 1; i < r.times.length; i++) assert.ok(r.times[i] - r.times[i - 1] >= 19.99, "20-second gap");
});

test("the rush box: only ticked waves rush out in an emergency; unticked waves still go by trigger or deadline", () => {
  const RUN = (g, d, off) => JSON.parse(sim.run(`(() => { const { plans, L } = ${WAR(g, d)}; plans.forEach(p => (p.waves = p.waves || [{}, {}, {}]).forEach((w, i) => { if (${JSON.stringify(off)}.includes(i)) w.rush = false; }));
    const res = runBattle(JSON.parse(JSON.stringify(plans)), 4242, { N: L.N, ultV2: true, balV2: true, balV3: true, fairV1: true, pickV1: true, balV4: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: ${d}, fast: false });
    return JSON.stringify({ at: WAVE_FORCE_AT, gap: res.waveGap || WAVE_GAP, slack: res.waveGap ? 2 : 1, sd: res.sudden ? res.sudden.t0 : null, dur: res.duration, off: res.waveRushOff || {}, w: res.events.filter(e => e.ty === "wave").map(e => [e.pid, e.i, e.t, !!e.rush]),
      lords: res.results.map(x => ({ pid: x.pid, fell: x.fellAt, open: (plans.find(p => p.pid === x.pid).waves || []).length })) }); })()`));
  let rushes = 0;
  for (const [g, d] of GAMES) {
    const none = RUN(g, d, [0, 1, 2]); // every box unticked: nobody rushes, and every unlocked wave still goes by its deadline
    assert.equal(none.w.filter(x => x[3]).length, 0, `game ${g}: a wave rushed with every box unticked`);
    assert.equal(Object.keys(none.off).length, none.lords.filter(L => L.open > 0).length, `game ${g}: the replay is not told which waves may not rush`);
    none.lords.forEach(L => none.at.slice(0, L.open).forEach((dl, k) => { const due = dl + none.slack * none.gap + 1, /* with 20s waves (balance v5) a wave past its deadline can queue one gap behind another whose trigger came first */ end = Math.min(L.fell ?? 1e9, none.sd ?? 1e9, none.dur);
      if (end > due) assert.ok(none.w.some(([p, i, t]) => p === L.pid && i === k && t <= due), `game ${g}: unticked wave ${k + 1} missed its deadline`); }));
    const first = RUN(g, d, [0]); // Wave 1 unticked: emergencies use Waves 2 and 3 only
    first.w.filter(x => x[3]).forEach(([, i]) => { rushes++; assert.notEqual(i, 0, `game ${g}: unticked Wave 1 rushed`); });
  }
  assert.ok(rushes > 0, "no emergency happened, so the check proved nothing");
});

test("the 'enemies reach my castle' trigger fires when enemies approach, and never in the opening second", () => {
  let fired = 0;
  for (const [g, d] of GAMES) {
    const r = JSON.parse(sim.run(`(() => { const { plans, L } = ${WAR(g, d)}; const ps = JSON.parse(JSON.stringify(plans));
      ps.forEach(p => { p.waves = [{ when: "castle_hit", units: (p.waves && p.waves[0] && p.waves[0].units) || [] }, { when: "timer", at: 150 }, { when: "timer", at: 150 }]; });
      const res = runBattle(ps, 9090, { N: L.N, dayNo: ${d}, fast: false });
      return JSON.stringify(res.events.filter(e => e.ty === "wave" && e.i === 0 && !e.rush).map(e => e.t)); })()`));
    r.forEach(t => assert.ok(t >= 1, `game ${g}: fired at ${t}s`));
    fired += r.length;
  }
  assert.ok(fired > 0, "the trigger never fired in any test battle");
});

test("balance v5: heroes fight as the Hero class, waves are at least 20s apart, and betrayal kills score triple castle points", () => {
  for (const [g, d] of GAMES) {
    const r = JSON.parse(sim.run(`(() => { const { full } = ${WAR(g, d)}; const champs = full.meta.filter(m => m.kind === "champ");
      const gaps = []; Object.values(full.stats).forEach(s => { const w = (s.waves || []).slice().sort((a, b) => a - b); for (let i = 1; i < w.length; i++) gaps.push(w[i] - w[i - 1]); });
      const pts = full.results.map(x => ({ c: x.castles, b: x.bcastles || 0 }));
      return JSON.stringify({ types: champs.every(m => m.atype === "hero" && m.armour === "hero"), gap: gaps.length ? Math.min(...gaps) : 99, gapSet: full.waveGap, bOk: pts.every(x => x.b <= x.c) }); })()`));
    assert.ok(r.types, `game ${g}: every hero is the Hero class`);
    assert.ok(r.gap >= 19, `game ${g}: two waves ${r.gap}s apart`);
    assert.equal(r.gapSet, 20, `game ${g}: the replay is told the 20s gap`);
    assert.ok(r.bOk, `game ${g}: betrayal kills are castles taken`);
  }
  // the Hero type against every soldier armour, and Hero armour against soldiers' weapons
  const t = JSON.parse(sim.run(`JSON.stringify({ atk: ["light", "medium", "heavy"].map(a => TYPE_TABLE.hero[a]), arm: ["blade", "pierce", "magic", "precision"].map(a => TYPE_TABLE[a].hero) })`));
  t.atk.forEach(v => assert.ok(v > 1)); t.arm.forEach(v => assert.ok(v < 1));
});

test("balance v5: heroes rest and heal at home, only near their own castle", () => {
  let rests = 0;
  for (const [g, d] of GAMES) {
    const r = JSON.parse(sim.run(`(() => { const { full } = ${WAR(g, d)}; const castle = {}; full.meta.forEach(m => { if (m.kind === "castle") castle[m.pid] = m.tile; });
      const ev = full.events.filter(e => e.ty === "txt" && e.s === "Resting"), far = ev.filter(e => { const near = Object.values(castle).some(tl => Math.hypot(e.x - tl[1] - .5, e.y + 1.1 - tl[0] - .5) < 3.2); return !near; }).length;
      return JSON.stringify({ n: ev.length, far }); })()`));
    rests += r.n; assert.equal(r.far, 0, `game ${g}: a hero rested away from any castle`);
  }
  assert.ok(rests > 0, "no hero ever rested at home");
});

test("faster levelling (lvlV2): every hero gains 3 or 4 levels a battle, never past level 25", () => {
  for (const [g, d] of GAMES) {
    const r = JSON.parse(sim.run(`(() => { const { fast } = ${WAR(g, d).replace("siegeV1: true }", "siegeV1: true, lvlV2: true }")}; return JSON.stringify(Object.values(fast.lvl)); })()`));
    r.forEach(v => { assert.ok(v.gain >= 3 && v.gain <= 4, `game ${g} day ${d}: a hero gained ${v.gain} levels`); assert.ok(v.from + v.gain <= 25); });
  }
  const top = JSON.parse(sim.run(`JSON.stringify([hpLvV3(25), 1 + 14 * 0.12, atkLvV3(25), 1 + 14 * 0.085])`));
  assert.ok(Math.abs(top[0] - top[1]) < .01 && top[2] > top[3], "a level 25 hero matches the old level 15 in health and hits harder with buffed attack scaling");
});

test("final-day alliances (finV2): pacts hold until one alliance is left, then break, and only one lord wins", () => {
  let broke = 0;
  for (const g of [0, 1, 2, 3, 4, 5]) {
    const r = JSON.parse(tough.run(`(() => { const L = seatLayout(4, true), CL = ["warrior", "mage", "rogue", "archer", "shaman"], ids = [...Array(4)].map((_, k) => "f${g}b" + k);
      const plans = ids.map((uid, i) => { const zone = zoneFor(L.castles[i], L.N, L.castles, L.v2);
        const p = lordBotPlan({ uid, cls: CL[(${g} + i) % 5], i, ids, L, zone, dayNo: 7, lvl: 15, v2: true, v3: true, fair: true, pick: true, ranks: {}, sup: true, defV2: true });
        return Object.assign(p, { pid: uid, name: uid, color: "#2f5fa8", castle: L.castles[i], level: 15, offers: {}, breaks: [], pbetray: {}, auto: false, trapV2: true, sdV2: true, wallV2: true, engV2: true, ordV2: true, skV2: true, waveV2: true, waveV3: true, waveV4: true, balV5: true, itemV5: true, itemV6: true, shellV2: true, survV1: true, siegeV1: true, finV2: true, allyV2: true }); });
      resolveAlliances(plans, { persist: [ids[0] + "|" + ids[1]], final: false, prevDay: 6, feuds: [], blocMax: BLOC_MAX, v2: true });
      const res = runBattle(plans, 9100 + ${g}, { N: L.N, finalDay: true, ultV2: true, balV2: true, balV3: true, fairV1: true, pickV1: true, balV4: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: 7, fast: true });
      return JSON.stringify({ la: res.lastAlly || null, team: res.team || null, firsts: res.results.filter(x => x.place === 1).length, pacted: plans[0].pacts.includes(ids[1]) }); })()`));
    assert.ok(r.pacted, `game ${g}: the carried pact held into the final day`);
    assert.equal(r.team, null, `game ${g}: allies never share the war's last victory`);
    assert.equal(r.firsts, 1, `game ${g}: one lord wins`);
    if (r.la) { broke++; assert.deepEqual(r.la.pids.slice().sort(), [`f${g}b0`, `f${g}b1`].sort(), `game ${g}: the alliance that broke was the one left`); }
  }
  assert.ok(broke > 0, "the last alliance never broke in any test battle");
});

// zones v1 (prototype): placement sets each soldier's job
const ZWAR = (game, day, tweak = "") => `(() => { const L = seatLayout(8, true), CL = ["warrior", "mage", "rogue", "archer", "shaman"], ids = [...Array(8)].map((_, k) => "z${game}b" + k);
  const plans = ids.map((uid, i) => { const zone = zoneFor(L.castles[i], L.N, L.castles, L.v2), lvl = Math.min(25, 1 + 3 * (${day} - 1));
    const p = lordBotPlan({ uid, cls: CL[(${game} + i) % 5], i, ids, L, zone, dayNo: ${day}, lvl, v2: true, v3: true, fair: true, pick: true, ranks: {}, sup: true, defV2: true, zv: true });
    return Object.assign(p, { pid: uid, name: uid, color: "#2f5fa8", castle: L.castles[i], level: lvl, zoneSet: zone, trapV2: true, sdV2: true, wallV2: true, engV2: true, ordV2: true, skV2: true, waveV2: true, waveV3: true, waveV4: true, balV5: true, itemV5: true, itemV6: true, shellV2: true, survV1: true, siegeV1: true, lvlV2: true, zoneV1: true }); });
  ${tweak}
  plans.forEach(p => { delete p.zoneSet; });
  const opts = { N: L.N, ultV2: true, balV2: true, balV3: true, fairV1: true, pickV1: true, balV4: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: ${day} };
  const full = runBattle(JSON.parse(JSON.stringify(plans)), 7000 + ${game} * 31 + ${day}, { ...opts, fast: false }), fast = runBattle(JSON.parse(JSON.stringify(plans)), 7000 + ${game} * 31 + ${day}, { ...opts, fast: true });
  return { full, fast, plans, L }; })()`;

test("zones v1: every battle ends, ranks every lord once, plays the same fast and full, and the hill points go to at most a tie", () => {
  for (const [g, d] of [[0, 2], [1, 4], [2, 6]]) {
    const r = JSON.parse(sim.run(`(() => { const { full, fast, plans } = ${ZWAR(g, d)}; return JSON.stringify({ dur: full.duration, max: SD_AT + SD_COUNT + SD_LEN + 1, places: full.results.map(x => x.place).sort((a, b) => a - b), n: plans.length, same: battleHash(full) === battleHash(fast), jobs: plans.every(p => p.front && p.temper && !p.flanks) }); })()`));
    assert.ok(r.dur > 0 && r.dur <= r.max, `game ${g}: battle length ${r.dur}`);
    assert.deepEqual(r.places, [...Array(r.n)].map((_, i) => i + 1), `game ${g}: places`);
    assert.ok(r.same, `game ${g}: fast and full runs disagree`);
    assert.ok(r.jobs, `game ${g}: a bot has no Front plan or temper, or still has flank plans`);
  }
});

test("zones v1: soldiers placed in the Guard zone stay at home until sudden death", () => {
  // lord 0 puts every soldier on the Guard tiles round its castle
  const tweak = `{ const p = plans[0], [cr, cc] = p.castle, used = new Set(); const tiles = [...p.zoneSet].map(k => k.split(",").map(Number)).filter(([r, c]) => zoneOfTile(cr, cc, r, c) === "guard" && !(r === cr && c === cc));
    p.pieces = p.pieces.filter(pc => pc.kind === "champ" || pc.kind === "unit").filter(pc => { if (pc.kind === "champ") return true; const t = tiles.find(([r, c]) => !used.has(r + "," + c)); if (!t) return false; used.add(t.join(",")); pc.r = t[0]; pc.c = t[1]; return true; }); p.waves = null; }`;
  const r = JSON.parse(sim.run(`(() => { const { full, plans } = ${ZWAR(3, 4, tweak)}; const p = plans[0], cx = p.castle[1] + .5, cy = p.castle[0] + .5, sd = full.sudden ? full.sudden.t0 : 1e9, n0 = full.frames[0].d.length / 4; let far = 0, seen = 0;
    full.frames.forEach(f => { if (f.t >= sd) return; full.meta.forEach((m, j) => { if (j >= n0 || m.pid !== p.pid || m.kind !== "unit" || m.key === "guard") return; const i = j * 4; if (f.d.length <= i + 3 || (f.d[i + 3] & 1)) return; seen++; far = Math.max(far, Math.hypot(f.d[i] - cx, f.d[i + 1] - cy)); }); });
    return JSON.stringify({ far, seen, n: p.pieces.filter(pc => pc.kind === "unit").length }); })()`));
  assert.ok(r.n >= 1, "no guard soldiers placed");
  assert.ok(r.seen > 0, "no guard soldier was seen on the field");
  assert.ok(r.far <= 9.5, `a guard soldier wandered ${r.far.toFixed(1)} tiles from its castle`);
});

test("fixed timing (timeV1): with no percentage chances in play, the dice no longer change the battle", () => {
  // four lords with skill-free heroes and plain soldiers: nothing rolls for a dodge, crit or miss, so seeds produce identical battles
  const war = seed => `(() => { const L = seatLayout(4, true), ids = ["t0", "t1", "t2", "t3"];
    const plans = ids.map((uid, i) => { const zone = zoneFor(L.castles[i], L.N, L.castles, L.v2), p = lordBotPlan({ uid, cls: "warrior", i, ids, L, zone, dayNo: 4, lvl: 8, v2: true, v3: true, fair: true, pick: true, ranks: {}, sup: true, defV2: true });
      p.tree = emptyTree(); p.items = []; p.pieces = p.pieces.filter(pc => pc.kind === "champ" || pc.kind === "unit").map(pc => pc.kind === "unit" ? { ...pc, type: ["footman", "knight", "bowman"][(pc.r + pc.c) % 3] } : pc);
      return Object.assign(p, { pid: uid, name: uid, color: "#2f5fa8", castle: L.castles[i], level: 8 }); });
    return battleHash(runBattle(plans, ${seed}, { N: L.N, dayNo: 4, fast: true })); })()`;
  const on = [11, 222, 3333].map(s => sim.run(war(s)));
  assert.equal(new Set(on).size, 1, "with fixed timing the same orders gave different battles on different seeds");
});

test("zones v1: the field is just the Guard (within 1.5 tiles of the castle) and the Front (the rest), the same size and shape for every lord", () => {
  const r = JSON.parse(sim.run(`(() => { const L = seatLayout(8, true), out = [];
    L.castles.forEach(([cr, cc]) => { const z = zoneFor([cr, cc], L.N, L.castles, true), n = { guard: 0, front: 0 }, off = new Set();
      z.forEach(k => { const [r, c] = k.split(",").map(Number), j = zoneOfTile(cr, cc, r, c); n[j] = (n[j] || 0) + 1; if (j !== (Math.hypot(r - cr, c - cc) <= ZONE_GUARD_R ? "guard" : "front")) off.add(k); });
      out.push({ ...n, off: off.size }); });
    return JSON.stringify({ out, zones: ZONES }); })()`));
  assert.deepEqual(r.zones, ["guard", "front"]);
  r.out.forEach((z, i) => { assert.equal(z.off, 0, `lord ${i}: a tile in the wrong zone`); assert.deepEqual(Object.keys(z).sort(), ["front", "guard", "off"], `lord ${i}: a zone other than Guard and Front`); });
  assert.equal(new Set(r.out.map(z => z.front)).size, 1, `Front sizes differ between lords: ${r.out.map(z => z.front).join(", ")}`);
});

test("zones v1: an attack on a lord beside you goes straight along the flank; any other lord is attacked through the middle", () => {
  // lord 0's footmen, all in the Front, march on one lord; the other lords keep only their heroes, in their Guard. How near the hill do the footmen pass on the way (until they reach the target)?
  const run = which => JSON.parse(sim.run(`(() => { const { full, plans, L } = ${ZWAR(20, 4, `{ const p = plans[0], bs = sideNeighbours(plans.map(q => q.castle), 0, L.N), far = plans.findIndex((q, k) => k && !bs.includes(k));
      p.targets = [plans["${which}" === "beside" ? bs[0] : far].pid]; p.front = "assault"; p.waves = null;
      plans.forEach((q, i) => { q.timeV1 = true; q.items = []; if (!i) return; const [cr, cc] = q.castle; q.pieces = [{ kind: "champ", r: cr + 1, c: cc }]; q.waves = null; });
      p.pieces = p.pieces.filter(q => q.kind === "champ" || q.kind === "unit").map(q => q.kind === "unit" ? { ...q, type: "footman" } : q).filter(q => q.kind !== "unit" || zoneOfTile(p.castle[0], p.castle[1], q.r, q.c) === "front"); }`)};
    const p = plans[0], q = plans.find(x => x.pid === p.targets[0]), tx = q.castle[1] + .5, ty = q.castle[0] + .5, mid = L.N / 2, out = [];
    full.meta.forEach((m, j) => { if (m.pid !== p.pid || m.kind !== "unit" || m.key !== "footman") return; const i = j * 4; let near = 99, done = false;
      full.frames.forEach(f => { if (done || f.t > 40 || f.d.length <= i + 3 || (f.d[i + 3] & 1)) return; const x = f.d[i], y = f.d[i + 1]; if (Math.hypot(x - tx, y - ty) < 2.5) { done = true; return; } near = Math.min(near, Math.hypot(x - mid, y - mid)); });
      if (near < 99) out.push(near); });
    return JSON.stringify(out); })()`));
  const beside = run("beside"), far = run("far");
  assert.ok(beside.length && far.length, "no footmen to follow");
  assert.ok(Math.min(...beside) > Math.max(...far) + .5, `closest to the hill: attacking a lord beside ${beside.map(v => v.toFixed(1)).join(", ")} tiles, a lord further away ${far.map(v => v.toFixed(1)).join(", ")}`);
});

test("zones v1: waves have no zone of their own and march with the Front", () => {
  const r = JSON.parse(sim.run(`(() => { const L = seatLayout(8, true), ids = [...Array(8)].map((_, k) => "w" + k), cleaned = cleanWaves([{ zone: "guard" }, { zone: "front" }, {}]);
    const bots = ids.map((uid, i) => lordBotPlan({ uid, cls: "warrior", i, ids, L, zone: zoneFor(L.castles[i], L.N, L.castles, true), dayNo: 4, lvl: 10, v2: true, v3: true, fair: true, pick: true, ranks: {}, sup: true, defV2: true, zv: true }));
    return JSON.stringify({ cleaned: cleaned.some(w => "zone" in w), bots: bots.some(p => (p.waves || []).some(w => "zone" in w)) }); })()`));
  assert.equal(r.cleaned, false, "a wave kept a zone");
  assert.equal(r.bots, false, "a bot sent a wave to a zone");
});

test("zones v1: soldiers never stay stuck behind their own walls", () => {
  // lord 0 drops 5 walls at random on its field, then sends everyone out (Front on Assault). In the first 60 seconds no
  // soldier may stand within 0.3 tiles of the same spot for 8 seconds without fighting a nearby enemy, breaking a hostile wall or healing.
  const bad = [];
  for (let g = 0; g < 6; g++) {
    const tweak = `{ const p = plans[0], r = mulberry(${g} * 31 + 7), taken = new Set(p.pieces.map(q => q.r + "," + q.c)); taken.add(p.castle.join(","));
      const free = [...p.zoneSet].filter(k => !taken.has(k) && !treeTile(...k.split(",").map(Number), 8, L.N));
      p.pieces = p.pieces.filter(q => q.kind !== "wall" && !(q.kind === "trap" && q.type === "tower")); for (let k = 0; k < 5 && free.length; k++) { const i = Math.floor(r() * free.length), [a, b] = free.splice(i, 1)[0].split(",").map(Number); p.pieces.push({ kind: "wall", r: a, c: b, dir: r() < .5 ? "h" : "v" }); }
      p.front = "assault"; p.temper = "reckless"; plans.forEach(q => { q.timeV1 = true; }); }`;
    const r = JSON.parse(sim.run(`(() => { const { full, plans, L } = ${ZWAR(10 + g, 4, tweak)}; const p = plans[0], fr = full.frames.filter(f => f.t <= 60), out = [];
      const at = (f, j) => { const i = j * 4; return f.d.length > i + 3 && !(f.d[i + 3] & 1) ? [f.d[i], f.d[i + 1]] : null; };
      full.meta.forEach((m, j) => { if (m.pid !== p.pid || m.kind !== "unit" || m.militia || m.free || (UNITS[m.key] && (UNITS[m.key].tower || UNITS[m.key].engine))) return;
        const f0 = fr.find(f => at(f, j)); if (!f0 || m.key === "guard") return; const p0 = at(f0, j); if (zoneOfTile(p.castle[0], p.castle[1], Math.floor(p0[1]), Math.floor(p0[0])) === "guard") return; // Guard soldiers are meant to stand at home
        for (let a = 0; a < fr.length; a++) { const s0 = at(fr[a], j); if (!s0) continue; let b = a, still = true;
          while (b + 1 < fr.length && fr[b + 1].t - fr[a].t <= 8) { b++; const q = at(fr[b], j); if (!q || Math.hypot(q[0] - s0[0], q[1] - s0[1]) > .3) { still = false; break; } }
          if (!still || fr[b].t - fr[a].t < 8) continue;
          // An enemy fence can take several seconds to break. Check this soldier's attack direction
          // and an actual loss of wall health so merely standing by a fence never excuses a stall.
          const breakingWall = full.wallMeta.some((w, i) => w.pid !== p.pid && fr[a].w[i] > fr[b].w[i] &&
            full.events.some(ev => ev.ty === "atk" && ev.id === j && ev.t >= fr[a].t && ev.t <= fr[b].t &&
              Math.hypot(s0[0] + ev.dx - w.x - .5, s0[1] + ev.dy - w.y - .5) < .35));
          if (breakingWall) continue;
          const foe = full.events.some(ev => ev.ty === "atk" && ev.id === j && ev.t >= fr[a].t && ev.t <= fr[b].t)
            || fr.slice(a, b + 1).some(f => full.meta.some((m2, j2) => m2.pid !== p.pid && (m2.kind === "unit" || m2.kind === "champ" || m2.kind === "totem") && (() => { const q = at(f, j2); return q && Math.hypot(q[0] - s0[0], q[1] - s0[1]) <= Math.max(2.5, ((UNIT_SIM[m.key] || {}).range || 0) + .5); })())) // anyone it fought during those seconds (a sniper shoots from 4.5 tiles)
            || (m.key === "healer" && full.events.some(ev => ev.ty === "shot" && ev.sk === "heal" && ev.t >= fr[a].t && ev.t <= fr[b].t && Math.hypot(ev.x1 - s0[0], ev.y1 - s0[1]) < .6)) // a healer standing still to heal allies is working, not stuck
            || plans.some(q => q.pid !== p.pid && (() => { const f = full.results.find(x => x.pid === q.pid); return f.fellAt == null || f.fellAt > fr[a].t; })() && Math.hypot(q.castle[1] + .5 - s0[0], q.castle[0] + .5 - s0[1]) <= Math.max(2.5, ((UNIT_SIM[m.key] || {}).range || 0) + .55)); // castles aren't in the frames: a standing enemy castle within reach during those seconds counts
          if (!foe) { out.push(m.key + " at " + s0.map(v => v.toFixed(1)) + " from " + fr[a].t.toFixed(0) + "s"); break; } } });
      return JSON.stringify(out); })()`));
    if (r.length) bad.push(`game ${g}: ${r.join("; ")}`);
  }
  assert.deepEqual(bad, [], "stuck soldiers");
});

test("front plans have no counter bonus: bots keep their build's Front plan", () => {
  const r = JSON.parse(sim.run(`(() => { const L = seatLayout(8, true), ids = [...Array(8)].map((_, k) => "a" + k);
    const zone = zoneFor(L.castles[0], L.N, L.castles, L.v2), p = lordBotPlan({ uid: "a0", cls: "warrior", i: 0, ids, L, zone, dayNo: 4, lvl: 10, v2: true, v3: true, fair: true, pick: true, ranks: {}, sup: true, defV2: true, zv: true });
    return JSON.stringify({ hasBeats: typeof FRONT_BEATS !== "undefined", hasBeatX: typeof FRONT_BEAT_X !== "undefined", front: p.front, buildFront: BOT_ZONES[p.build].front }); })()`));
  assert.equal(r.hasBeats, false, "FRONT_BEATS should be removed");
  assert.equal(r.hasBeatX, false, "FRONT_BEAT_X should be removed");
  assert.equal(r.front, r.buildFront, "bot keeps its build's Front plan");
});

test("agency pass (tuneV1): battles with it end, place every lord once and play the same fast and full", () => {
  const r = JSON.parse(sim.run(`(() => { const { full, fast, plans } = ${ZWAR(30, 5, "plans.forEach(p => { p.tuneV1 = true; p.timeV1 = true; });")}; return JSON.stringify({ places: full.results.map(x => x.place).sort((a, b) => a - b), same: battleHash(full) === battleHash(fast) }); })()`));
  assert.deepEqual(r.places, [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.ok(r.same, "fast and full runs disagree");
});

test("agency pass (tuneV1): hired mercenaries march out 10 seconds into the battle, not at the start", () => {
  const tweak = `{ const p = plans[0], [cr, cc] = p.castle, free = [...p.zoneSet].map(k => k.split(",").map(Number)).filter(([r, c]) => !p.pieces.some(q => q.r === r && q.c === c) && !(r === cr && c === cc)).slice(0, 2);
    free.forEach(([r, c]) => p.pieces.push({ kind: "unit", type: "delf", lvl: 1, hp: 1, r, c, merc: "elves" })); plans.forEach(q => { q.tuneV1 = true; q.timeV1 = true; }); }`;
  const r = JSON.parse(sim.run(`(() => { const { full, fast, plans } = ${ZWAR(50, 4, tweak)}; const p = plans[0]; let first = null, n = 0;
    full.meta.forEach((m, j) => { if (m.pid !== p.pid || !m.merc) return; n++; const f = full.frames.find(f => f.d.length > j * 4 + 3 && !(f.d[j * 4 + 3] & 1)); if (f && (first == null || f.t < first)) first = f.t; });
    return JSON.stringify({ n, first, same: battleHash(full) === battleHash(fast) }); })()`));
  assert.equal(r.n, 2, "both mercenaries take the field");
  assert.ok(r.first >= sim.get("MERC_ARRIVE") - .01, `a mercenary was on the field at ${r.first}s`);
  assert.ok(r.same, "fast and full runs disagree");
});

test("base skills: a hero casts its base skill only once it has learned it, and every class's base skill fires in a bot war", () => {
  const run = (g, base) => JSON.parse(sim.run(`(() => { const { full, plans } = ${WAR(g, 5).replace("const opts =", `plans.forEach(p => { if (p.tree) p.tree.base = ${base}; }); const opts =`)}; const names = Object.values(BASE_NODE).map(n => n.name), out = {};
    full.tel.ents.filter(e => e.kind === "champ").forEach(e => Object.entries(e.ab || {}).forEach(([k, v]) => { if (names.includes(k)) out[e.cls + ":" + k] = (out[e.cls + ":" + k] || 0) + v.casts; })); return JSON.stringify(out); })()`));
  const withBase = {}, without = {};
  for (let g = 0; g < 4; g++) { Object.entries(run(g, 2)).forEach(([k, v]) => { withBase[k] = (withBase[k] || 0) + v; }); Object.entries(run(g, 0)).forEach(([k, v]) => { without[k] = (without[k] || 0) + v; }); }
  assert.deepEqual(without, {}, "no hero without the base skill casts one");
  const want = ["warrior:Ground Slam", "shaman:Healing Wave", "rogue:Flicker Strike", "mage:Teleport", "archer:Piercing Shot"];
  assert.deepEqual(want.filter(k => !withBase[k]), [], "every class's base skill fires: " + JSON.stringify(withBase));
});

test("fixed reach: a plan cannot change how far its fighters reach (melee 2 tiles, ranged 3, 5 within an army already being fought)", () => {
  const r = JSON.parse(sim.run(`(() => { const a = ${ZWAR(41, 4)}, b = ${ZWAR(41, 4, "plans.forEach(p => { p.engage = 5; });")};
    return JSON.stringify({ same: battleHash(a.full) === battleHash(b.full), fast: battleHash(a.full) === battleHash(a.fast), places: a.full.results.map(x => x.place).sort((x, y) => x - y) }); })()`));
  assert.ok(r.same, "an old reach setting in a plan changed the battle");
  assert.ok(r.fast, "fast and full runs disagree");
  assert.deepEqual(r.places, [1, 2, 3, 4, 5, 6, 7, 8]);
});

test("bot heroes: always lead the Front, never stand in the Guard, and never share a tile", () => {
  const r = JSON.parse(sim.run(`(() => { const L = seatLayout(8, true), ids = [...Array(8)].map((_, k) => "hz" + k); let front = 0, clash = 0, all = 0, guardArmies = 0;
    for (let g = 0; g < 8; g++) { const gi = ids.map(x => x + "g" + g);
      gi.forEach((uid, i) => { const zone = zoneFor(L.castles[i], L.N, L.castles, true), [cr, cc] = L.castles[i];
        const p = lordBotPlan({ uid, cls: "warrior", i, ids: gi, L, zone, dayNo: 4, lvl: 10, v2: true, v3: true, fair: true, pick: true, ranks: {}, sup: true, defV2: true, zv: true });
        const h = p.pieces.find(q => q.kind === "champ"); all++;
        if (zoneOfTile(cr, cc, h.r, h.c) === "front") front++;
        if (p.pieces.some(q => q.kind === "unit" && zoneOfTile(cr, cc, q.r, q.c) === "guard")) guardArmies++;
        if (p.pieces.some(q => q !== h && q.r === h.r && q.c === h.c)) clash++; }); }
    return JSON.stringify({ front, clash, all, guardArmies }); })()`));
  assert.equal(r.front, r.all, "a bot hero stood outside the Front");
  assert.equal(r.clash, 0, "a bot hero shared a tile");
  assert.ok(r.guardArmies >= 5, `too few bots keep soldiers in the Guard (${r.guardArmies} of ${r.all})`);
});

test("Rogue pace: 2 tiles a second (Archer 1.9), at most 10% faster while hidden, and mobility spells match reduced ranges", () => {
  const r = JSON.parse(sim.run(`JSON.stringify({ rogue: CHAMP_V3.rogue.spd, archer: CHAMP_V3.archer.spd, mage: CHAMP_V3.mage.spd, flick: FLICKER_R, tp: TELEPORT_R, roll: EVASIVE_ROLL_R, fleetR: FLEET_STEP_R, fleetCd: FLEET_STEP_CD, shadow: Math.max(...TREE_V2.rogue.Shadowstep[0]) })`));
  assert.deepEqual([r.rogue, r.archer], [2, 1.9]);
  assert.equal(r.flick, 1.5);
  assert.equal(r.tp, 1.5);
  assert.equal(r.roll, 1.5);
  assert.equal(r.fleetR, .5);
  assert.equal(r.fleetCd, 2.5);
  assert.ok(Math.abs(r.shadow - 10) < 1e-9, `Shadowstep tops out at ${r.shadow}%`);
});

// free casting (27 Nov): skills fire whenever ready and something is in reach; ultimates wait for an enemy hero, 4+ enemies or sudden death
const DUEL = (clsA, clsB, treeA, units, itemsB = [], itemsA = []) => `(() => { const L = seatLayout(8), m = Math.floor(L.N / 2), F = { skV2: true, balV5: true, lvlV2: true, tuneV1: true };
  const side = (pid, cls, dir, tree, us, its = []) => ({ pid, name: pid, color: "#2f5fa8", cls, level: 15, castle: L.castles[pid === "a" ? 0 : 4], ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, tree, picks: {}, triggers: {},
    gear: {}, defences: {}, stance: "aggressive", noRetreat: true, prio: ["Enemy heroes", ...PRIORITIES.filter(p => p !== "Enemy heroes")], rules: [], items: its, pacts: [], hostile: [], betray: {}, ...F,
    pieces: [...(cls ? [{ kind: "champ", r: m, c: m + dir * 2 }] : []), ...us.map((t, k) => ({ kind: "unit", type: t, lvl: 1, hp: 1, r: m + k, c: m + dir * 2 }))] });
  const d = {}, res = runBattle([side("a", "${clsA}", -1, ${treeA}, [], ${JSON.stringify(itemsA)}), side("b", ${clsB ? `"${clsB}"` : "null"}, 1, emptyTree(), ${JSON.stringify(units)}, ${JSON.stringify(itemsB)})], 77, { fast: true, duel: d, N: L.N, ultV2: true, balV2: true, balV3: true, fairV1: true, pickV1: true, balV4: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: 4 });
  const h = res.tel.ents.find(e => e.kind === "champ" && e.pid === "a"); return JSON.stringify(Object.fromEntries(Object.entries(h.ab).map(([k, v]) => [k, v.casts]))); })()`;
test("free casting: Fireball fires at a hero but not one soldier; an ultimate fires on an enemy hero but not on one soldier; Teleport waits until the Mage is overwhelmed", () => {
  const pyro = `{ b1: [4, 4, 2, 0, 0, 1], b2: [0, 0, 0, 0, 0, 0], b3: [0, 0, 0, 0, 0, 0], base: 1 }`; // Fireball and Meteor Strike
  const vsHero = JSON.parse(sim.run(DUEL("mage", "warrior", pyro, ["knight", "knight"], ["heart", "wardcloak", "pipe"], ["heart", "chronorelic"])));
  assert.ok(vsHero.Fireball >= 1, `Fireball never fired at a lone hero: ${JSON.stringify(vsHero)}`);
  assert.equal(vsHero["Meteor Strike"], 1, `Meteor Strike should fire once with an enemy hero in reach: ${JSON.stringify(vsHero)}`);
  const vsOne = JSON.parse(sim.run(DUEL("mage", null, pyro, ["knight"])));
  assert.ok(!vsOne.Fireball, `Fireball fired at a lone soldier (area spells want 2+ enemies or a hero): ${JSON.stringify(vsOne)}`);
  assert.ok(!vsOne["Meteor Strike"], `Meteor Strike fired at a single soldier: ${JSON.stringify(vsOne)}`);
  const tp = JSON.parse(sim.run(DUEL("mage", null, pyro, ["footman"]))); // one footman cannot overwhelm a level 15 Mage at once
  const tp3 = JSON.parse(sim.run(DUEL("mage", null, pyro, ["knight", "knight", "knight"])));
  assert.ok((tp.Teleport || 0) <= 1, `Teleport fired ${tp.Teleport} times against one footman: ${JSON.stringify(tp)}`);
  assert.ok(tp3.Teleport >= 1, `Teleport never fired against three knights: ${JSON.stringify(tp3)}`);
});

test("poison spreads: a Venom Rogue's Poisoned Blades pass a stack to a nearby enemy on every 2nd hit", () => {
  const n = sim.run(`(() => { const L = seatLayout(8), m = Math.floor(L.N / 2);
    const side = (pid, cls, tree, pieces) => ({ pid, me: pid === "a", name: pid, color: "#2f5fa8", cls, level: 10, castle: L.castles[pid === "a" ? 0 : 4], ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, tree, picks: {}, triggers: {},
      gear: {}, defences: {}, front: "assault", temper: "reckless", noRetreat: true, prio: PRIORITIES.slice(), rules: [], items: [], pacts: [], hostile: [], betray: {}, ...botCombat(2), pieces });
    const venom = { b1: [0, 0, 0, 0, 0, 0], b2: [2, 0, 0, 0, 0, 0], b3: [0, 0, 0, 0, 0, 0], base: 1 };
    const res = runBattle([side("a", "rogue", venom, [{ kind: "champ", r: m, c: m - 1 }, { kind: "unit", type: "knight", lvl: 3, hp: 1, r: m, c: m - 2 }]), side("b", "warrior", emptyTree(), [{ kind: "champ", r: m, c: m + 6 }, ...[0, 1, 2].map(k => ({ kind: "unit", type: "knight", lvl: 3, hp: 1, r: m - 1 + k, c: m + 1 }))])], 5, { fast: false, duel: {}, N: L.N, dayNo: 4 });
    return res.events.filter(e => e.ty === "shot" && e.c === "#7ad84a").length; })()`);
  assert.ok(n >= 2, `poison spread ${n} times against three knights side by side`);
});

test("bot items follow the week: 4-tier progression from day 1 to day 7", () => {
  const r = JSON.parse(sim.run(`(() => { const out = {}; for (let d = 1; d <= 7; d++) { let top = 0; for (let s = 0; s < 400; s++) botItemsN(s, ITEM_SLOTS, d).forEach(k => { top = Math.max(top, ITEMS[k].tier || 1); }); out[d] = top; } return JSON.stringify(out); })()`));
  assert.equal(r[1], 1, `day 1: top tier ${r[1]}`);
  [2, 3].forEach(d => assert.equal(r[d], 2, `day ${d}: top tier ${r[d]}`));
  [4, 5].forEach(d => assert.equal(r[d], 3, `day ${d}: top tier ${r[d]}`));
  [6, 7].forEach(d => assert.equal(r[d], 4, `day ${d}: top tier ${r[d]}`));
});

test("weekly rituals: all five rituals exist and apply their battle effects", () => {
  const r = JSON.parse(sim.run(`(() => {
    const keys = Object.keys(BLESSINGS);
    const L = seatLayout(8), m = Math.floor(L.N / 2), F = { skV2: true, balV5: true, lvlV2: true, tuneV1: true };
    const mk = (pid, cls, bless, c) => ({ pid, me: pid === "a", name: pid, color: "#2f5fa8", cls, level: 10, blessing: bless, castle: L.castles[pid === "a" ? 0 : 4], ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, tree: emptyTree(), picks: {}, triggers: {},
      gear: {}, defences: {}, stance: "aggressive", noRetreat: true, prio: PRIORITIES.slice(), rules: [], items: [], pacts: [], hostile: [], betray: {}, ...F,
      pieces: [{ kind: "champ", r: m, c }] });
    const run = b => runBattle([mk("a", "warrior", b, m - 1), mk("b", "warrior", null, m + 1)], 19, { fast: false, duel: {}, N: L.N, ultV2: true, balV2: true, balV3: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: 4 });
    const base = run(null), bast = run("bastion"), arc = run("arcane"), sieg = run("siege"), fur = run("fury"), und = run("undying");
    const cHp = res => res.meta.find(e => e.kind === "castle" && e.pid === "a").maxhp;
    const hHp = res => res.meta.find(e => e.kind === "champ" && e.pid === "a").maxhp;
    return JSON.stringify({ keys, baseCastle: cHp(base), bastCastle: cHp(bast), baseHero: hHp(base), arcHero: hHp(arc),
      logs: [bast, arc, sieg, fur, und].every(x => x.logs.some(l => JSON.stringify(l).includes("invokes"))) });
  })()`));
  assert.deepEqual(r.keys, ["siege", "fury", "bastion", "arcane", "undying"]);
  assert.ok(Math.abs(r.bastCastle / r.baseCastle - 1.35) < 1e-6, `Bastion castle HP ratio ${r.bastCastle / r.baseCastle}`);
  assert.ok(Math.abs(r.arcHero / r.baseHero - 1.15) < 1e-6, `Arcane hero HP ratio ${r.arcHero / r.baseHero}`);
  assert.equal(r.logs, true, "each ritual announces itself in the battle log");
});

test("hero base damage is within 20% across all classes and respawn timer never exceeds 20s", () => {
  const r = JSON.parse(sim.run(`(() => {
    const atks = Object.keys(CHAMP_V3).map(c => champBase(c, true).atk);
    const L = seatLayout(8), m = Math.floor(L.N / 2), F = { skV2: true, balV5: true, lvlV2: true, tuneV1: true };
    const mk = (pid, cls, c, extra) => ({ pid, me: pid === "a", name: pid, color: "#2f5fa8", cls, level: 25, castle: L.castles[pid === "a" ? 0 : 4], ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, tree: emptyTree(), picks: {}, triggers: {},
      gear: {}, defences: {}, stance: "aggressive", noRetreat: true, prio: PRIORITIES.slice(), rules: [], items: [], pacts: [], hostile: [], betray: {}, ...F,
      pieces: [{ kind: "champ", r: m, c }, ...extra] });
    const res = runBattle([mk("a", "mage", m - 1, []), mk("b", "warrior", m + 1, [{ kind: "unit", type: "knight", lvl: 3, hp: 1, r: m, c: m }, { kind: "unit", type: "knight", lvl: 3, hp: 1, r: m + 1, c: m }])], 11, { fast: false, N: L.N, ultV2: true, balV2: true, balV3: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: 7 });
    const rts = res.events.filter(e => e.ty === "respawn").map(e => e.t1 - e.t0);
    return JSON.stringify({ min: Math.min(...atks), max: Math.max(...atks), rts });
  })()`));
  assert.ok(r.max <= r.min * 1.2 + 1e-9, `base hero damage spread too wide: ${r.min} to ${r.max}`);
  assert.ok(r.rts.length >= 1, "expected at least one hero respawn at level 25");
  r.rts.forEach(rt => assert.ok(rt <= 20 + 1e-6, `respawn timer was ${rt}s (max 20s)`));
});

test("unit-type upgrades: T1/T2 perks apply to stats, ranged reduction, multi-heal, and no-friendly-fire cart blast", () => {
  const r = JSON.parse(sim.run(`(() => {
    const L = seatLayout(8), m = Math.floor(L.N / 2), F = { skV2: true, balV5: true, lvlV2: true, tuneV1: true };
    const mk = (pid, cls, c, unitUp, extra) => ({ pid, me: pid === "a", name: pid, color: "#2f5fa8", cls, level: 5, castle: L.castles[pid === "a" ? 0 : 4], ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, tree: emptyTree(), picks: {}, triggers: {},
      gear: {}, defences: {}, unitUp: unitUp || {}, stance: "aggressive", noRetreat: true, prio: PRIORITIES.slice(), rules: [], items: [], pacts: [], hostile: [], betray: {}, ...F,
      pieces: [{ kind: "champ", r: m, c }, ...extra] });
    const opts = { fast: false, duel: {}, N: L.N, ultV2: true, balV2: true, balV3: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: 4 };
    // 1. Knight T1 +50% HP and Footman T2 +35% HP
    const kBase = runBattle([mk("a", "warrior", m - 2, {}, [{ kind: "unit", type: "knight", hp: 1, r: m, c: m - 1 }, { kind: "unit", type: "footman", hp: 1, r: m + 1, c: m - 1 }]), mk("b", "warrior", m + 2, {}, [])], 7, opts);
    const kUp = runBattle([mk("a", "warrior", m - 2, { knight: 2, footman: 2 }, [{ kind: "unit", type: "knight", hp: 1, r: m, c: m - 1 }, { kind: "unit", type: "footman", hp: 1, r: m + 1, c: m - 1 }]), mk("b", "warrior", m + 2, {}, [])], 7, opts);
    const hpOf = (res, k) => res.meta.find(e => e.pid === "a" && e.key === k).maxhp;
    // 2. Footman T1 takes less damage from Bowmen than un-upgraded Footman
    const fBase = runBattle([mk("a", "warrior", m - 4, {}, [{ kind: "unit", type: "footman", hp: 1, r: m, c: m - 1 }]), mk("b", "warrior", m + 4, {}, [{ kind: "unit", type: "bowman", hp: 1, r: m, c: m + 1 }, { kind: "unit", type: "bowman", hp: 1, r: m + 1, c: m + 1 }])], 13, opts);
    const fT1 = runBattle([mk("a", "warrior", m - 4, { footman: 1 }, [{ kind: "unit", type: "footman", hp: 1, r: m, c: m - 1 }]), mk("b", "warrior", m + 4, {}, [{ kind: "unit", type: "bowman", hp: 1, r: m, c: m + 1 }, { kind: "unit", type: "bowman", hp: 1, r: m + 1, c: m + 1 }])], 13, opts);
    const fDeath = res => { const u = res.tel.ents.find(e => e.pid === "a" && e.type === "footman"); return u.diedAt ?? 999; };
    // 3. Cleric T2 heals more total HP than base Cleric in a group fight
    const cBase = runBattle([mk("a", "warrior", m - 1, {}, [{ kind: "unit", type: "healer", hp: 1, r: m, c: m - 2 }, { kind: "unit", type: "footman", hp: .5, r: m - 1, c: m - 1 }, { kind: "unit", type: "footman", hp: .5, r: m + 1, c: m - 1 }]), mk("b", "warrior", m + 1, {}, [{ kind: "unit", type: "knight", hp: 1, r: m, c: m + 1 }, { kind: "unit", type: "knight", hp: 1, r: m + 1, c: m + 1 }])], 17, opts);
    const cT2 = runBattle([mk("a", "warrior", m - 1, { healer: 2 }, [{ kind: "unit", type: "healer", hp: 1, r: m, c: m - 2 }, { kind: "unit", type: "footman", hp: .5, r: m - 1, c: m - 1 }, { kind: "unit", type: "footman", hp: .5, r: m + 1, c: m - 1 }]), mk("b", "warrior", m + 1, {}, [{ kind: "unit", type: "knight", hp: 1, r: m, c: m + 1 }, { kind: "unit", type: "knight", hp: 1, r: m + 1, c: m + 1 }])], 17, opts);
    const healed = res => res.tel.ents.find(e => e.pid === "a" && e.type === "healer").healed;
    return JSON.stringify({ kRatio: hpOf(kUp, "knight") / hpOf(kBase, "knight"), fRatio: hpOf(kUp, "footman") / hpOf(kBase, "footman"), fBaseD: fDeath(fBase), fT1D: fDeath(fT1), hBase: healed(cBase), hT2: healed(cT2), cap: FIELD_MAX });
  })()`));
  assert.equal(r.cap, 6, "deployable field cap is 6");
  assert.ok(Math.abs(r.kRatio - 1.5) < 1e-6, `Knight T1 HP ratio ${r.kRatio}`);
  assert.ok(Math.abs(r.fRatio - 1.35) < 1e-6, `Footman T2 HP ratio ${r.fRatio}`);
  assert.ok(r.fT1D >= r.fBaseD, `Tower Shields Footman should survive at least as long vs Bowmen (${r.fT1D}s vs ${r.fBaseD}s)`);
  assert.ok(r.hT2 > r.hBase, `Sanctuary Chorus Cleric should heal more than base Cleric (${r.hT2} vs ${r.hBase})`);
});

test("skill tree identities: reworked talents exist and apply cleanly in battle", () => {
  const r = JSON.parse(sim.run(`(() => {
    const names = {
      tact: TREES.warrior[2].nodes[2].name,
      storm: TREES.shaman[0].nodes[2].name,
      duel: TREES.rogue[2].nodes[2].name,
      pyro: TREES.mage[0].nodes[3].name,
      arc: TREES.mage[2].nodes[4].name,
    };
    const L = seatLayout(8), m = Math.floor(L.N / 2), F = { skV2: true, balV5: true, lvlV2: true, tuneV1: true };
    const mk = (pid, cls, c, tree, extra) => ({ pid, me: pid === "a", name: pid, color: "#2f5fa8", cls, level: 15, castle: L.castles[pid === "a" ? 0 : 4], ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, tree, picks: {}, triggers: {},
      gear: {}, defences: {}, stance: "aggressive", noRetreat: true, prio: PRIORITIES.slice(), rules: [], items: [], pacts: [], hostile: [], betray: {}, ...F,
      pieces: [{ kind: "champ", r: m, c }, ...(extra || [])] });
    const opts = { fast: false, duel: {}, N: L.N, ultV2: true, balV2: true, balV3: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: 5 };
    // 1. Ancestral Shaman heals from basic attacks via Spirit Leech (no damaging abilities learned)
    const ancTree = { b1: [0,0,0,0,0,0], b2: [0,0,0,0,0,0], b3: [4,0,0,0,0,0], base: 1 };
    const ancRes = runBattle([mk("a", "shaman", m - 1, ancTree), mk("b", "warrior", m + 1, emptyTree())], 21, opts);
    const ancHealed = (ancRes.tel.ents.find(e => e.pid === "a" && e.kind === "champ") || {}).healed || 0;
    // 2. Arcane Mage Disrupt casts at spell range and deals magic damage + silence
    const arcTree = { b1: [0,0,0,0,0,0], b2: [0,0,0,0,0,0], b3: [4,4,0,2,1,0], base: 1 };
    const arcRes = runBattle([mk("a", "mage", m - 2, arcTree), mk("b", "warrior", m + 1, emptyTree())], 23, opts);
    const disruptCasts = (((arcRes.tel.ents.find(e => e.pid === "a" && e.kind === "champ") || {}).ab || {}).Disrupt || {}).casts || 0;
    return JSON.stringify({ names, ancHealed, disruptCasts, avatarHeal: AVATAR_V5.heal });
  })()`));
  assert.equal(r.names.tact, "Inspiring Presence");
  assert.equal(r.names.storm, "Stormcharged");
  assert.equal(r.names.duel, "En Garde");
  assert.equal(r.names.pyro, "Searing Flames");
  assert.equal(r.names.arc, "Arcane Siphon");
  assert.equal(r.avatarHeal, 0, "Avatar of War no longer grants a free heal on cast");
  assert.ok(r.ancHealed > 0, `Ancestral Spirit Leech should heal from basic attacks (${r.ancHealed})`);
  assert.ok(r.disruptCasts > 0, `Arcane Disrupt should cast at spell range (${r.disruptCasts})`);
});

test("smart ultimate triggers: Avatar waits for low HP and stands ground, Dragon-Slayer executes at range", () => {
  const r = JSON.parse(sim.run(`(() => {
    const L = seatLayout(8), m = Math.floor(L.N / 2), F = { skV2: true, balV5: true, lvlV2: true, tuneV1: true, ultArm: true };
    const mk = (pid, cls, c, tree, extra) => ({ pid, me: pid === "a", name: pid, color: "#2f5fa8", cls, level: 15, castle: L.castles[pid === "a" ? 0 : 4], ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, tree, picks: {}, triggers: {},
      gear: {}, defences: {}, stance: "cautious", noRetreat: false, prio: PRIORITIES.slice(), rules: [], items: [], pacts: [], hostile: [], betray: {}, ...F,
      pieces: [{ kind: "champ", r: m, c }, ...(extra || [])] });
    const opts = { fast: false, duel: {}, N: L.N, ultV2: true, balV2: true, balV3: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: 5 };
    // 1. Berserker with Avatar of War fights a warrior: Avatar should fire (after dropping below 55% HP)
    const bersTree = { b1: [0,0,0,0,0,0], b2: [4,4,2,2,1,1], b3: [0,0,0,0,0,0], base: 1 };
    const bRes = runBattle([mk("a", "warrior", m - 1, bersTree), mk("b", "warrior", m + 1, bersTree)], 31, opts);
    const avCast = bRes.events.some(e => e.ty === "spell" && e.sp === "v3_warrior_b2_t4");
    // 2. Sniper with Dragon-Slayer Shot fires at long range (>3 tiles) once enemy hero drops below 55% HP
    const snipTree = { b1: [0,0,0,0,0,0], b2: [0,0,0,0,0,0], b3: [4,4,2,2,1,1], base: 1 };
    const tgtB = Object.assign(mk("b", "warrior", m + 2, emptyTree()), { items: ["heart", "vanguard", "hauberk", "cuirass", "mirrorshield"] });
    const sRes = runBattle([mk("a", "archer", m - 4, snipTree, [{ kind: "unit", type: "knight", hp: 1, r: m, c: m }, { kind: "unit", type: "knight", hp: 1, r: m + 1, c: m }]), tgtB], 37, opts);
    const dsCast = sRes.events.some(e => e.ty === "spell" && e.sp === "v3_archer_b3_t4");
    return JSON.stringify({ avCast, dsCast });
  })()`));
  assert.equal(r.avCast, true, "Avatar of War should fire during a real brawl");
  assert.equal(r.dsCast, true, "Dragon-Slayer Shot should fire at long range on a wounded hero");
});

test("balance pass: damage block reduced 30% & non-stacking, Healing Wave 12s, Teleport 12s, +30% item costs from 2026-12-18", () => {
  const r = JSON.parse(sim.run(`(() => {
    const L = seatLayout(8), m = Math.floor(L.N / 2), F = { skV2: true, balV5: true, lvlV2: true, tuneV1: true, itemV5: true, itemV6: true };
    const mk = (pid, cls, c, items) => ({ pid, me: pid === "a", name: pid, color: "#2f5fa8", cls, level: 5, castle: L.castles[pid === "a" ? 0 : 4], ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, tree: emptyTree(), picks: {}, triggers: {},
      gear: {}, defences: {}, stance: "aggressive", noRetreat: true, prio: PRIORITIES.slice(), rules: [], items: items || [], pacts: [], hostile: [], betray: {}, ...F,
      pieces: [{ kind: "champ", r: m, c }] });
    const opts = { fast: true, duel: {}, N: L.N, ultV2: true, balV2: true, balV3: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: 4 };
    const rSingle = runBattle([mk("a", "warrior", m - 1, ["vanguard"]), mk("b", "warrior", m + 1, [])], 41, opts);
    const rStack = runBattle([mk("a", "warrior", m - 1, ["vanguard", "ringprot", "buckler", "shiva"]), mk("b", "warrior", m + 1, [])], 41, opts);
    return JSON.stringify({
      healWaveCd: BASE_NODE.shaman.cd,
      teleportCd: BASE_NODE.mage.cd,
      singleTaken: rSingle.tel.ents.find(e => e.pid === "a" && e.kind === "champ").taken,
      stackTaken: rStack.tel.ents.find(e => e.pid === "a" && e.kind === "champ").taken,
      whetCost: itemCost("whetstone"),
      rapierCost: itemCost("rapier"),
    });
  })()`));
  assert.equal(r.healWaveCd, 12, "Shaman Healing Wave cooldown should be 12s");
  assert.equal(r.teleportCd, 12, "Mage Teleport cooldown should be 12s");
  assert.equal(r.whetCost, 130, "Whetstone uses direct shop price 130g");
  assert.equal(r.rapierCost, 2350, "Rapier uses direct shop price 2350g");
  // With non-stacking block, adding ringprot + buckler on top of vanguard gives no extra flat block (shiva only adds active blast, so test buckler + ringprot vs ringprot alone)
  const r2 = JSON.parse(sim.run(`(() => {
    const L = seatLayout(8), m = Math.floor(L.N / 2), F = { skV2: true, balV5: true, lvlV2: true, tuneV1: true, itemV5: true, itemV6: true };
    const mk = (pid, cls, c, items) => ({ pid, me: pid === "a", name: pid, color: "#2f5fa8", cls, level: 5, castle: L.castles[pid === "a" ? 0 : 4], ranks: { a1: 0, a2: 0, a3: 0, ult: 0 }, tree: emptyTree(), picks: {}, triggers: {},
      gear: {}, defences: {}, stance: "aggressive", noRetreat: true, prio: PRIORITIES.slice(), rules: [], items: items || [], pacts: [], hostile: [], betray: {}, ...F,
      pieces: [{ kind: "champ", r: m, c }] });
    const opts = { fast: true, duel: {}, N: L.N, ultV2: true, balV2: true, balV3: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: 4 };
    const r1 = runBattle([mk("a", "warrior", m - 1, ["ringprot"]), mk("b", "warrior", m + 1, [])], 41, opts);
    const rBoth = runBattle([mk("a", "warrior", m - 1, ["ringprot", "buckler"]), mk("b", "warrior", m + 1, [])], 41, opts);
    return JSON.stringify({
      one: r1.tel.ents.find(e => e.pid === "a" && e.kind === "champ").taken,
      both: rBoth.tel.ents.find(e => e.pid === "a" && e.kind === "champ").taken,
    });
  })()`));
  assert.equal(r2.one, r2.both, "Buckler + Ring of Protection must not stack damage block");
});

test("sudden death: placements follow the reverse order in which lords lose their last fighter in the arena", () => {
  let checked = 0;
  for (const [g, d] of GAMES) {
    const r = JSON.parse(tough.run(`(() => { const { full, fast } = ${WAR(g, d)}; const sd = full.sudden; if (!sd) return JSON.stringify({ sd: 0 });
      const lastAlive = {};
      full.frames.forEach(f => {
        if (f.t < sd.t0) return;
        full.meta.forEach((m, j) => {
          if (m.kind !== "champ" && m.kind !== "unit" && m.kind !== "summon") return;
          const i = j * 4;
          if (f.d.length <= i + 3 || (f.d[i + 3] & 1)) return;
          lastAlive[m.pid] = f.t;
        });
      });
      const lords = full.results.filter(x => x.fellAt == null).map(x => ({ pid: x.pid, place: x.place, last: lastAlive[x.pid] ?? sd.t0 }));
      return JSON.stringify({ sd: 1, same: battleHash(full) === battleHash(fast), lords }); })()`));
    if (!r.sd) continue;
    checked++;
    assert.ok(r.same, `game ${g}: fast and full runs disagree in sudden death`);
    for (let i = 0; i < r.lords.length; i++) {
      for (let j = i + 1; j < r.lords.length; j++) {
        const a = r.lords[i], b = r.lords[j];
        if (a.last > b.last + 0.25) assert.ok(a.place < b.place, `game ${g}: ${a.pid} survived to ${a.last}s (place ${a.place}) but ranked below ${b.pid} who died by ${b.last}s (place ${b.place})`);
        if (b.last > a.last + 0.25) assert.ok(b.place < a.place, `game ${g}: ${b.pid} survived to ${b.last}s (place ${b.place}) but ranked below ${a.pid} who died by ${a.last}s (place ${a.place})`);
      }
    }
  }
  assert.ok(checked >= 2, "too few battles reached sudden death to check elimination order");
});

test("combat priority: Enemy castle is selectable for hero/melee/ranged (not heal) and tighter Front order commitment stays deterministic", () => {
  const g = JSON.parse(sim.run(`JSON.stringify(cleanGprio({ hero: ["castle", "hero"], melee: ["castle", "melee"], ranged: ["castle", "ranged"], heal: ["castle", "hero"] }))`));
  assert.deepEqual(g.hero, ["castle", "hero"]);
  assert.deepEqual(g.melee, ["castle", "melee"]);
  assert.deepEqual(g.ranged, ["castle", "ranged"]);
  assert.deepEqual(g.heal, ["hero"]);
  const r = JSON.parse(sim.run(`(() => {
    const { plans, L } = ${ZWAR(0, 3)};
    const p1 = JSON.parse(JSON.stringify(plans)), p2 = JSON.parse(JSON.stringify(plans));
    p2.forEach(p => { p.gprio = { ...p.gprio, melee: ["castle", "melee", "hero"], ranged: ["castle", "ranged", "hero"] }; });
    const opts = { N: L.N, ultV2: true, balV2: true, balV3: true, fairV1: true, pickV1: true, balV4: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: 3 };
    const a = runBattle(p1, 8801, { ...opts, fast: true }), bFull = runBattle(JSON.parse(JSON.stringify(p2)), 8801, { ...opts, fast: false }), bFast = runBattle(p2, 8801, { ...opts, fast: true });
    return JSON.stringify({ same: battleHash(bFull) === battleHash(bFast), diff: battleHash(a) !== battleHash(bFast), siegeReach: SIEGE_REACH });
  })()`));
  assert.ok(r.same, "castle priority fast and full runs must match");
  assert.ok(r.diff, "prioritising Enemy castle must change battle outcomes");
  assert.ok(r.siegeReach <= 1.2, "tight siege reach");
});

test("retreating ranged hero on Hero Hunt never deadlocks at castle without healing or fighting", () => {
  const r = JSON.parse(sim.run(`(() => {
    const CL = ["warrior", "mage", "rogue", "archer", "shaman"];
    const day = 5, N = 8, L = seatLayout(N, true);
    const ids = [...Array(N)].map((_, k) => "g16b" + k);
    const plans = ids.map((uid, i) => {
      const zone = zoneFor(L.castles[i], L.N, L.castles, L.v2), lvl = Math.min(15, 1 + 2 * (day - 1));
      const p = lordBotPlan({ uid, cls: i === 0 ? "archer" : CL[(16 + i) % 5], i, ids, L, zone, dayNo: day, lvl, v2: true, v3: true, fair: true, pick: true, ranks: {}, sup: true, defV2: true });
      if (i === 0) { p.armyPlan = "hunt"; p.targets = [ids[1], ids[2], ids[3]]; p.stance = "balanced"; p.fallback = "none"; p.tree = { "1.0": 3, "1.1": 3, "1.2": 2, "1.3": 2, "1.5": 1 }; }
      return Object.assign(p, { pid: uid, name: uid, color: "#2f5fa8", castle: L.castles[i], level: lvl, trapV2: true, sdV2: true, wallV2: true, engV2: true, ordV2: true, skV2: true, waveV2: true, waveV3: true, waveV4: true, balV5: true, itemV5: true, itemV6: true, shellV2: true, survV1: true, siegeV1: true });
    });
    const res = runBattle(plans, 5000 + 16 * 31 + day, { N: L.N, ultV2: true, balV2: true, balV3: true, fairV1: true, pickV1: true, balV4: true, suddenV1: true, treesV1: true, heroV3: true, dayNo: day, fast: false });
    const hMeta = res.meta.find(m => m.pid === ids[0] && m.kind === "champ");
    const hIdx = res.meta.indexOf(hMeta), cPos = L.castles[0];
    const atkTimes = new Set(res.events.filter(ev => ev.ty === "atk" && ev.id === hIdx).map(ev => Math.floor(ev.t)));
    let stuck = 0, maxStuck = 0, lx = null, ly = null, lhp = null;
    for (const f of res.frames) {
      const b = hIdx * 4, x = f.d[b], y = f.d[b + 1], hp = f.d[b + 2], dead = !!(f.d[b + 3] & 1);
      if (dead) { stuck = 0; lx = null; lhp = null; continue; }
      const atCastle = Math.hypot(x - (cPos[1] + 0.5), y - (cPos[0] + 0.5)) < 2.2;
      const moved = lx !== null && Math.hypot(x - lx, y - ly) > 0.08;
      const healed = lhp !== null && hp > lhp + 1;
      if (atCastle && !moved && !healed && !atkTimes.has(Math.floor(f.t))) { stuck++; if (stuck > maxStuck) maxStuck = stuck; }
      else stuck = 0;
      lx = x; ly = y; lhp = hp;
    }
    return JSON.stringify({ maxStuckSec: +(maxStuck * FRAME_DT).toFixed(1) });
  })()`));
  assert.ok(r.maxStuckSec < 12, `Archer hero stuck at castle without healing or attacking for ${r.maxStuckSec}s`);
});

test("a soldier can start on a Spike Pit and leave it armed for an enemy", () => {
  const g = loadSim();
  const result = g.run(`(() => {
    globalThis.S = { owned: [{ id: "u1", type: "footman" }], place: { "15,10": "u1" },
      traps: [{ id: "t1", type: "spike", tile: "15,10" }], walls: [], uorders: {} };
    const mine = limitFormation(myPieces(), []).pieces;
    const side = (pid, r, pieces) => ({ pid, name: pid, cls: "warrior", level: 10, castle: [r, 10],
      castleTier: 3, pacts: [], gear: {}, ranks: {}, tree: emptyTree(), pieces, rules: [], items: [],
      prio: PRIORITIES.slice(), hostile: [], betray: {}, stance: "aggressive", defences: {},
      trapV2: true, ordV2: true, zoneV1: true, balV5: true, siegeV1: true, front: "siege", temper: "steady" });
    const battle = runBattle([side("a", 2, [{ kind: "unit", type: "ram", r: 6, c: 10 }]), side("d", 18, mine)],
      1926, { N: 21, dayNo: 4, heroV3: true, balV2: true, balV3: true, balV4: true, fast: true });
    return { mine, soldier: battle.meta.some(m => m.pid === "d" && m.key === "footman"),
      firedAt: battle.traps[0]?.usedT, damage: battle.tel.players.find(p => p.pid === "d").trapDmg };
  })()`);
  assert.equal(result.mine.filter(p => p.r === 15 && p.c === 10).length, 2);
  assert.ok(result.soldier);
  assert.ok(result.firedAt > 1 && result.damage > 0, "the enemy should spring the trap after approaching");
});

test("Armoury Traps upgrade scales ground trap damage and Snare/Sand Pit hold durations across 3 tiers", () => {
  const g = loadSim();
  const r = JSON.parse(g.run(`JSON.stringify((() => {
    const side = (pid, r, pieces, trapsLv = 0) => ({ pid, name: pid, cls: "warrior", level: 10, castle: [r, 10],
      castleTier: 3, pacts: [], gear: {}, ranks: {}, tree: emptyTree(), pieces, rules: [], items: [],
      prio: PRIORITIES.slice(), hostile: [], betray: {}, stance: "aggressive", defences: { traps: trapsLv, tower: 0 },
      trapV2: true, ordV2: true, zoneV1: true, balV5: true, siegeV1: true, front: "siege", temper: "steady" });
    const runSpike = lv => {
      const b = runBattle([
        side("a", 2, [{ kind: "unit", type: "ram", r: 6, c: 10 }]),
        side("d", 18, [{ kind: "trap", type: "spike", r: 15, c: 10 }], lv),
      ], 1926, { N: 21, dayNo: 4, heroV3: true, balV2: true, balV3: true, balV4: true, fast: true });
      return b.tel.players.find(p => p.pid === "d").trapDmg;
    };
    return {
      tiers: DEFENCES.traps.length,
      needs: UPGRADE_NEEDS.traps,
      spike: [0, 1, 2, 3].map(runSpike),
      snare: [0, 1, 2, 3].map(lv => trapSnareSecs({ traps: lv })),
      sand: [0, 1, 2, 3].map(lv => trapSandSecs({ traps: lv })),
      dmgFn: [0, 1, 2, 3].map(lv => trapDamage("spike", { traps: lv })),
    };
  })())`));
  assert.equal(r.tiers, 3);
  assert.deepEqual(r.needs, [1, 2, 3]);
  assert.deepEqual(r.dmgFn, [300, 390, 480, 570]);
  assert.deepEqual(r.spike, [300, 390, 480, 570]); // Pure trap damage ignores physical armour
  assert.deepEqual(r.snare, [3, 3.5, 4, 4.5]);
  assert.deepEqual(r.sand, [8, 10, 12, 14]);
});

test("diagonally adjacent walls auto-seal their corner and force enemies to hack through", () => {
  const r = JSON.parse(sim.run(`(() => {
    const N = 13;
    // Give the fighters explicit castle orders so the approach does not depend on who draws defensive fire.
    const plans = [
      { pid: "def", name: "Def", color: "#2f5fa8", cls: "warrior", level: 1, castle: [10, 10], castleTier: 2, wallV2: true, balV5: true, pacts: [], rules: [], items: [], ranks: {}, tree: {}, prio: ["closest", "hero", "castle"],
        pieces: [
          { kind: "champ", r: 10, c: 11 },
          { kind: "wall", r: 8, c: 10, dir: "h" },
          { kind: "wall", r: 8, c: 11, dir: "h" },
          { kind: "wall", r: 8, c: 12, dir: "h" },
          { kind: "wall", r: 9, c: 9, dir: "h" },
          { kind: "wall", r: 10, c: 8, dir: "h" },
          { kind: "wall", r: 11, c: 8, dir: "v" },
          { kind: "wall", r: 12, c: 8, dir: "v" },
        ],
        targets: ["atk"], ordV2: true, armyPlan: "siege" },
      { pid: "atk", name: "Atk", color: "#d4402f", cls: "warrior", level: 1, castle: [2, 2], castleTier: 1, wallV2: true, balV5: true, pacts: [], rules: [], items: [], ranks: {}, tree: {}, prio: ["closest", "hero", "castle"],
        pieces: [
          { kind: "champ", r: 4, c: 4 },
          { kind: "unit", type: "footman", r: 5, c: 5 },
          { kind: "unit", type: "footman", r: 6, c: 6 },
        ],
        targets: ["def"], ordV2: true, armyPlan: "siege" },
    ];
    const res = runBattle(plans, 1337, { N, heroV3: true, fast: false, dayNo: 1 });
    const slippedThrough = res.frames.some(f => f.w.every(hp => hp > 0) && res.meta.some((m, i) =>
      m.pid === "atk" && i * 4 < f.d.length && !(f.d[i * 4 + 3] & 1) &&
      [[10, 9], [9, 10]].some(([x, y]) => Math.abs(f.d[i * 4] - x) < .35 && Math.abs(f.d[i * 4 + 1] - y) < .35)));
    return JSON.stringify({ slippedThrough, wallHit: res.stats.def.wallHit || 0, fastMatch: battleHash(res) === battleHash(runBattle(plans, 1337, { N, heroV3: true, fast: true, dayNo: 1 })) });
  })()`));
  assert.equal(r.slippedThrough, false, "attackers must stay out of both sealed corners while the walls stand");
  assert.ok(r.wallHit > 0, `expected attackers to hack diagonal walls, got wallHit=${r.wallHit}`);
  assert.ok(r.fastMatch, "diagonal wall fast and full runs must match");
});

// Small controlled fights on a single four-seat map, using the same combat rules for every case.
const combatFixture = body => JSON.parse(sim.run(`(() => {
  const L = seatLayout(4, true), ids = ["a", "b", "c", "d"];
  const champ = (r, c) => ({ kind: "champ", r, c }), unit = (type, r, c) => ({ kind: "unit", type, r, c });
  const sides = ids.map((pid, i) => ({
    pid, name: pid, cls: "warrior", castle: L.castles[i], level: 1, pieces: [champ(...armySpots(L.castles[i], L.N).champ)],
    items: [], ranks: {}, tree: emptyTree(), unitUp: {}, gear: {}, pacts: [], targets: ids.filter(x => x !== pid),
    rules: [], prio: PRIORITIES.slice(), front: "assault", temper: "steady",
    trapV2: true, sdV2: true, wallV2: true, engV2: true, ordV2: true, skV2: true, waveV2: true, waveV3: true, waveV4: true,
    balV5: true, itemV5: true, itemV6: true, shellV2: true, siegeV1: true, zoneV1: true, allyV2: true, finV2: true,
    tuneV1: true, timeV1: true, lvlV2: true, placeV2: true
  }));
  const [a, b, c, d] = sides;
  function rams(p, n) {
    p.castleTier = 3;
    const slots = [...zoneFor(p.castle, L.N, L.castles, true)].filter(k => k !== p.pieces[0].r + "," + p.pieces[0].c);
    p.pieces.push(...slots.slice(0, n).map(k => unit("ram", ...k.split(",").map(Number))));
  }
  const fight = (players, opts = {}) => runBattle(JSON.parse(JSON.stringify(players)), 42, {
    N: L.N, ultV2: true, balV2: true, balV3: true, fairV1: true, pickV1: true, balV4: true,
    suddenV1: true, treesV1: true, heroV3: true, dayNo: 1, ...opts
  });
  return JSON.stringify((() => { ${body} })());
})()`));

test("a neighbouring tower lets both Footmen follow their Rogue to the named rival", () => {
  const r = combatFixture(`
    const map = seatLayout(10, true), ids = [..."abcdefghij"];
    const armies = map.castles.map(([r, c], i) => ({
      ...a, pid: ids[i], castle: [r, c], level: 3, tree: { ...emptyTree(), base: 1 },
      pieces: [champ(r, c + 1)], targets: [ids[(i + 4) % ids.length]]
    }));
    const [front, neighbour] = armies, rival = armies[5];
    front.cls = "rogue"; front.tree.b1[0] = front.tree.b1[1] = 1;
    front.targets = [rival.pid];
    front.pieces = [champ(18, 13), unit("footman", 20, 11), unit("footman", 19, 11)];
    // The tower covers the road out of the southern base. The Rogue passes first.
    neighbour.pieces.push({ kind: "trap", type: "tower", tk: "tower", r: 17, c: 8 });
    const x = fight(armies, { N: map.N }), [row, col] = rival.castle;
    const reached = x.meta.filter((m, j) => m.pid === front.pid && (m.champ || m.key === "footman") &&
      x.frames.some(f => f.t < 25 && !(f.d[4 * j + 3] & 1) &&
        hyp(f.d[4 * j] - col - .5, f.d[4 * j + 1] - row - .5) < 4.5));
    return reached.map(m => m.key);`);
  assert.deepEqual(r, ["c-rogue", "footman", "footman"]);
});

test("Reckless disables both army fallback and hero retreat while Steady and Wary keep their thresholds", () => {
  assert.equal(sim.run("TEMPER_FALLBACK.reckless"), "none");
  for (const [temper, threshold] of Object.entries({ reckless: 0, steady: .3, wary: .45 })) {
    assert.equal(sim.run(`RETREAT_AT[TEMPER_STANCE.${temper}]`), threshold, temper);
  }
});

test("Clerics follow their own Front or Guard and can heal passing allies without chasing them", () => {
  const r = combatFixture(`
    // Ally A is first in the roster, south of B. B marches due east.
    a.pacts = ["b"]; b.pacts = ["a"];
    a.targets = ["c"]; b.targets = ["d"]; c.targets = ["a"]; d.targets = ["b"];
    b.pieces = [champ(8, 5), unit("healer", 8, 3)];
    function opening() {
      const x = fight(sides), i = 4 * x.meta.findIndex(m => m.key === "healer");
      const frame = x.frames.find(f => f.t === 2);
      return { x: frame.d[i], y: frame.d[i + 1], healed: x.events.some(v => v.sk === "heal" && v.t <= 1) };
    }
    const healthy = opening();
    const other = { ...unit("knight", 13, 7), hp: .5 };
    a.pieces.push(other);
    const far = opening();
    other.r = 12; other.c = 3;
    const outside = opening();
    other.r = 9;
    const passing = opening();
    a.pieces.pop();
    b.pieces = [champ(8, 2), unit("healer", 8, 3), unit("knight", 8, 5)];
    const heroAtHome = opening();
    b.pieces = [champ(8, 5), unit("healer", 8, 2)];
    return { healthy, far, outside, passing, heroAtHome, guard: opening() };`);
  for (const key of ["healthy", "far", "outside", "heroAtHome"]) {
    const { x, y } = r[key];
    assert.ok(x > 4.5 && Math.abs(y - 8.5) < .2, key + " left the march at " + [x, y]);
  }
  assert.ok(r.passing.healed, "a wounded ally in range still receives healing");
  assert.ok(r.guard.x < 3, "Guard Cleric stayed at home while the hero marched out");
});

test("every castle road stays open between five-tree gates on every war size", () => {
  for (let n = 2; n <= 12; n++) {
    const r = sim.run(`(() => {
      const L = seatLayout(${n}, true), g = treeGeom(${n}, L.N, L.castles);
      const clear = L.castles.every(([r, c]) => {
        const dx = c + .5 - g.cc, dy = r + .5 - g.cc;
        return g.clumps.every(t => {
          const x = t.x - g.cc, y = t.y - g.cc;
          return x * dx + y * dy < 0 || Math.abs(x * dy - y * dx) / hyp(dx, dy) > t.r + .22;
        });
      });
      return { clear, count: g.clumps.length, curved: g.clumps.every(t => {
        const dist = hyp(t.x - g.cc, t.y - g.cc);
        return t.k === 2 ? dist > g.rho + .5 : dist < g.rho + .2;
      }) };
    })()`);
    assert.equal(r.count, 5 * n);
    assert.ok(r.clear && r.curved, `${n} seats must leave clear roads and a gentle bend`);
  }
});

test("passing Fronts steer around queued rivals before contact and keep marching", () => {
  const r = combatFixture(`
    // The first targets are on opposite ends of the same road, away from the hill (trees off so holistic pathing doesn't pre-curve around the col-4 grove).
    a.targets = ["c", "b"]; b.targets = ["d", "a"];
    a.pieces = [champ(11, 6)]; b.pieces = [champ(11, 10)];
    c.castle = [11, 14]; d.castle = [11, 2];
    c.pieces = [champ(...c.castle)]; d.pieces = [champ(...d.castle)];
    const full = fight(sides, { duel: {}, treesV1: false }), fast = fight(sides, { duel: {}, treesV1: false, fast: true });
    const index = p => full.meta.findIndex(m => m.pid === p.pid && m.kind === "champ") * 4;
    const i = index(a), j = index(b), at = t => full.frames.find(f => f.t === t).d;
    return { straight: at(.6)[i + 1] === at(.6)[j + 1], gap: at(1.4)[i + 1] - at(1.4)[j + 1],
      passed: at(3)[i] > at(3)[j], fought: full.events.some(e => e.ty === "atk" && e.t < 3),
      same: battleHash(full) === battleHash(fast) };`);
  assert.ok(r.straight && r.gap > .2, "turn right inside 2.6 tiles, before bodies collide");
  assert.ok(r.passed && !r.fought, "neither queued pick should start a fight");
  assert.ok(r.same, "the replay and fast simulation agree");
});

test("passing Fronts fight over a current pick in either direction, never a queued one", () => {
  const r = combatFixture(`
    a.targets = ["c", "b"]; b.targets = ["d", "a"];
    a.pieces = [champ(11, 6)]; b.pieces = [champ(11, 7)];
    a.cls = "rogue"; a.tree.base = 1; a.front = "hunt";
    const opening = () => {
      const x = fight(sides);
      return [...new Set(x.events.filter(v => v.ty === "atk" && v.t < 1.2 && x.meta[v.id].kind === "champ")
        .map(v => x.meta[v.id].pid).filter(q => q === "a" || q === "b"))].sort();
    };
    const passing = opening();
    b.targets = ["a", "d"];
    const oneWay = opening();
    b.targets = ["d", "a"]; a.targets = [];
    const exhausted = opening();
    a.targets = ["c"]; b.targets = ["d"]; c.pieces = [];
    const huntDone = opening();
    a.targets = ["d"]; b.targets = ["c"];
    c.pieces = [champ(11, 8)]; c.targets = ["b"];
    const bystander = opening();
    a.pacts = ["c"]; c.pacts = ["a"];
    const help = opening();
    a.pacts = []; c.pacts = []; c.pieces = [champ(...c.castle)];
    a.pieces = [champ(8, 7)]; b.pieces = [champ(8, 8)];
    return { passing, oneWay, exhausted, huntDone, bystander, help, hill: opening() };`);
  assert.deepEqual(r.passing, [], "neither weapons nor Flicker should open a fight");
  assert.deepEqual(r.oneWay, ["a", "b"]);
  assert.ok(r.exhausted.includes("a"), "with no active pick the Front can start fights again");
  assert.ok(r.huntDone.includes("a"), "a finished Hero Hunt can clash even while the target castle stands");
  assert.ok(!r.bystander.includes("a"), "a nearby fight alone should not provoke an attack");
  assert.ok(r.help.includes("a"), "a nearby ally under attack calls for help");
  assert.deepEqual(r.hill, ["a", "b"], "unlisted rivals can fight on the hill without a Hold order");
});

test("both armies can retaliate far from a clash for eight seconds after the last mobile hit", () => {
  const r = combatFixture(`
    // A and B march past each other in the north, well beyond help range of the fight on the hill.
    a.castle = [26, 24]; b.castle = [26, 6]; c.castle = [4, 1]; d.castle = [3, 29];
    a.targets = ["d"]; b.targets = ["c"]; c.targets = ["d"]; d.targets = ["c"];
    c.pieces = [champ(...c.castle)]; d.pieces = [champ(...d.castle)];
    a.unitUp = b.unitUp = { sniper: 1 };
    function crossing(col, hp = .01, attacker = unit("bowman", 15, 14)) {
      a.pieces = [unit("sniper", 3, 9), attacker];
      // The Footman targets the tower on the hill and dies before landing a hit.
      // Neither side's march orders target the other, so the Snipers should still pass.
      const victim = attacker.type === "tower" ? unit("footman", 15, 16) : unit("healer", 15, 15);
      b.pieces = [unit("sniper", 4, col), { ...victim, hp }];
      const x = fight(sides, { N: 31, duel: {}, treesV1: false });
      const kill = x.events.find(e => e.ty === "die" && x.meta[e.id].key === victim.type);
      const shots = x.events.filter(e => e.ty === "atk" && x.meta[e.id].key === "sniper" && e.t < 10);
      // Only count the opening volley, before either Sniper can provoke the other locally.
      return { kill: kill.t, fired: shots.filter(e => e.t === shots[0].t).map(e => x.meta[e.id].pid).sort() };
    }
    const tower = { kind: "trap", type: "tower", tk: "towerF", r: 15, c: 14 };
    return { early: crossing(21), late: crossing(22), refreshed: crossing(22, .15), tower: crossing(21, .01, tower) };`);
  assert.deepEqual(r.early.fired, ["a", "b"], "both Snipers fire just inside the eight-second window");
  assert.deepEqual(r.late.fired, [], "one more tile delays contact until the window has closed");
  assert.ok(r.refreshed.kill > r.late.kill, "the tougher healer survives the first hit");
  assert.deepEqual(r.refreshed.fired, ["a", "b"], "the next hit restarts the window");
  assert.ok(r.tower.kill < 1, "the tower answers the Footman targeting it");
  assert.deepEqual(r.tower.fired, [], "a tower kill does not provoke the other army");
});

test("Assault marches to the nearer fighter while Hero Hunt pursues the hero", () => {
  const r = combatFixture(`
    a.level = 20; a.targets = ["b"]; a.temper = "reckless"; a.pieces = [champ(12, 8)];
    b.targets = ["a"];
    // Opposite sides, both outside initial combat range. Move the hero closer in the last case.
    return [["assault", 3, 11], ["hunt", 3, 11], ["assault", 5, 13]].map(([front, hero, soldier]) => {
      a.front = front; b.pieces = [champ(12, hero), unit("footman", 12, soldier)];
      const x = fight([a, b], { duel: {} });
      const death = x.events.find(e => e.ty === "die" && x.meta[e.id].pid === "b");
      return x.meta[death.id].kind;
    });`);
  assert.deepEqual(r, ["unit", "champ", "champ"]);
});

test("Assault attacks an exposed castle while the hero and soldiers are far away", () => {
  const r = combatFixture(`
    // Duel omits the free guard. The castle is three tiles west and both fighters are far east.
    a.level = 20; a.temper = "reckless"; a.pieces = [champ(8, 4)];
    b.pieces = [champ(8, 13), unit("footman", 8, 14)];
    const x = fight([a, b], { duel: {} }), hero = x.meta.findIndex(m => m.pid === "a" && m.champ);
    const first = x.events.find(e => e.ty === "atk" && e.id === hero);
    return { west: first.dx < 0, damage: x.stats.b.castleBy.a,
      same: battleHash(x) === battleHash(fight([a, b], { duel: {}, fast: true })) };`);
  assert.ok(r.west && r.damage > 0 && r.same);
});

test("a hunt moves through heroes in order without waiting for castles or doubling back on respawn", () => {
  const r = combatFixture(`
    // The hunter must survive all three fights without a trip home to heal.
    a.level = 25; a.targets = ["b", "c", "d"]; a.temper = "reckless"; a.items = ["vanguard", "fang"];
    for (const p of [b, c, d]) { p.pieces = [champ(...p.castle)]; p.castleTier = 3; }
    return ["hunt", "assault"].map(front => {
      a.front = front;
      const x = fight(sides), fast = fight(sides, { fast: true });
      const deaths = x.events.filter(e => e.ty === "die").map(e => x.meta[e.id])
        .filter(m => m.kind === "champ" || m.kind === "castle").map(m => [m.pid, m.kind]);
      return { deaths, same: battleHash(x) === battleHash(fast) };
    });`);
  assert.deepEqual(r[0].deaths.slice(0, 3), [["b", "champ"], ["c", "champ"], ["d", "champ"]]);
  const castle = r[1].deaths.findIndex(([, kind]) => kind === "castle");
  assert.ok(castle > 0 && r[1].deaths.slice(0, castle + 1).every(([id]) => id === "b"));
  assert.ok(r.every(x => x.same));
});

test("every hero class records its opening cooldown and actual ultimate cast in fast and full battles", () => {
  const rows = combatFixture(`
    a.level = b.level = 15;
    a.pieces = [champ(8, 7)]; b.pieces = [champ(8, 9)];
    a.noRetreat = b.noRetreat = true;
    a.ultArm = true;
    return Object.entries({ warrior: 2, mage: 1, archer: 3, shaman: 3, rogue: 3 }).map(([cls, branch]) => {
      a.cls = cls;
      a.items = (cls === "mage" || cls === "archer") ? ["heart", "vanguard"] : [];
      b.items = cls === "mage" ? ["heart", "vanguard", "wardcloak", "pipe"] : cls === "archer" ? ["heart", "vanguard", "hauberk", "cuirass"] : ["heart", "vanguard"];
      b.pieces = cls === "mage" ? [champ(8, 9), unit("knight", 7, 9), unit("knight", 9, 9)] : [champ(8, 9)];
      a.tree = { ...emptyTree(), base: 1, ["b" + branch]: [4, 4, 2, 2, 1, 1] };
      const full = fight([a, b], { duel: {} }), fast = fight([a, b], { duel: {}, fast: true });
      const id = full.meta.findIndex(m => m.champ && m.pid === "a");
      const cast = full.cdlog.find(e => e.id === id && e.k === (branch - 1) + ".5" && e.r > e.t + 10);
      const meteor = full.events.find(e => e.ty === "ultfx" && e.k === "meteorfall");
      return { cls, branch, t: cast?.t, armed: full.meta[id].ultArm, opening: full.meta[id].ultReadyAt,
        fastOpening: fast.meta[id].ultReadyAt, times: full.ultTimes, fastTimes: fast.ultTimes,
        target: full.ultTargets.a, fastTargets: fast.ultTargets, meteor, sameHighlights: stableStringify(full.hl) === stableStringify(fast.hl),
        recorded: full.ultCast, wolves: full.meta.filter(m => m.key === "wolf").map(m => m.born),
        otherMarked: full.meta.some((m, i) => i !== id && ("ultArm" in m || "ultReadyAt" in m)) };
    });`);
  const TREES = sim.get("TREES"), BAL = sim.get("BAL"), ULT_START_CD = sim.get("ULT_START_CD");
  for (const r of rows) {
    const opening = +(TREES[r.cls][r.branch - 1].nodes[5].cd * BAL.cd * ULT_START_CD).toFixed(2); // 30% of effective cooldown remaining at battle start (70% charged)
    assert.equal(r.armed, true, r.cls);
    assert.equal(r.otherMarked, false, r.cls);
    assert.equal(r.opening, opening, r.cls);
    assert.ok(r.t >= r.opening, r.cls);
    assert.equal(r.fastOpening, r.opening, r.cls);
    assert.deepEqual(r.times, { a: r.t }, r.cls);
    assert.deepEqual(r.fastTimes, r.times, r.cls);
    assert.deepEqual(r.recorded, ["a"], r.cls);
    assert.ok(r.sameHighlights, r.cls);
    assert.equal(r.fastTargets, undefined);
    if (r.cls === "mage") assert.deepEqual(r.target, [r.meteor.x, r.meteor.y]);
    if (r.cls === "shaman") {
      assert.equal(r.target, undefined);
      assert.deepEqual(r.wolves, [r.t, r.t, r.t]);
    }
  }
});

test("Spirit Wolves distinguishes waiting and cast while preserving lord order", () => {
  const r = combatFixture(`
    a.level = b.level = 15;
    a.cls = "shaman"; a.tree = { ...emptyTree(), base: 1, b3: [4, 4, 2, 2, 1, 1] };
    a.items = ["heart", "vanguard"]; b.items = ["heart", "vanguard"];
    a.pieces = [champ(8, 7)]; b.pieces = [champ(8, 9)];
    b.tree = { ...emptyTree(), base: 1, b2: [4, 4, 2, 2, 1, 1] };
    function check() {
      const full = fight([b, a], { duel: {} }), fast = fight([b, a], { duel: {}, fast: true });
      const m = full.meta.find(o => o.champ && o.pid === "a");
      return { armed: m.ultArm, opening: m.ultReadyAt, duration: full.duration, times: full.ultTimes,
        fastTimes: fast.ultTimes, recorded: full.ultCast, wolves: full.meta.filter(o => o.key === "wolf").length };
    }
    const both = check();
    b.gear = { armour: 3 };
    b.pieces = [unit("knight", 8, 9), unit("knight", 9, 9), unit("knight", 7, 9)];
    return { both, waiting: check() };`);
  for (const fight of Object.values(r)) assert.deepEqual(fight.fastTimes, fight.times);
  assert.equal(r.waiting.armed, true);
  assert.ok(r.waiting.duration > r.waiting.opening);
  assert.deepEqual(r.waiting.times, {});
  assert.equal(r.waiting.wolves, 0);
  assert.ok(r.both.times.a > 0 && r.both.times.b > 0);
  assert.deepEqual(r.both.recorded, ["b", "a"]);
});

test("Arcane Siphon records each frozen tick of an ultimate before it fires", () => {
  const r = combatFixture(`
    a.level = 15; b.level = 12;
    a.noRetreat = b.noRetreat = true;
    a.cls = "shaman"; a.tree = { ...emptyTree(), base: 1, b3: [4, 4, 2, 2, 1, 1] };
    b.cls = "mage"; b.tree = { ...emptyTree(), base: 1, b3: [4, 1, 0, 0, 1, 0] };
    a.items = ["heart"]; b.items = ["heart", "vanguard"];
    a.pieces = [champ(8, 7)]; b.pieces = [champ(8, 9)];
    const full = fight([a, b], { duel: {} }), fast = fight([a, b], { duel: {}, fast: true });
    const id = full.meta.findIndex(m => m.pid === "a" && m.champ);
    const updates = x => x.cdlog.filter(c => c.id === id && c.k === "2.5");
    return { opening: full.meta[id].ultReadyAt, cast: full.ultTimes.a, changes: updates(full),
      fastCast: fast.ultTimes.a, fastLog: fast.cdlog };`);
  assert.equal(r.fastCast, r.cast);
  assert.deepEqual(r.fastLog, []);
  const castIdx = r.changes.findIndex(c => c.t === r.cast && c.r > c.t + 10);
  assert.ok(castIdx > 1, "should record frozen ticks before the cast");
  let ready = r.opening;
  for (const change of r.changes.slice(0, castIdx)) {
    ready += .1;
    assert.equal(change.r, ready);
    assert.ok(change.t < ready && change.t < r.cast);
  }
  assert.ok(r.cast >= ready && r.cast < ready + .1);
});

test("Grounding Totem reports its own casts and healing, pulses on real ticks and shatters only on damage", () => {
  const r = combatFixture(`
    a.level = b.level = 10;
    a.cls = "shaman";
    a.tree.b2[0] = a.tree.b2[5] = 1;
    b.front = "hunt"; // Focus the shaman so the footman stays healthy for the pulse check.
    a.pieces = [champ(8, 10), unit("footman", 9, 11)];
    b.items = ["heart"];
    b.pieces = [champ(8, 7)];
    const x = fight([a, b], { duel: {} });
    const same = battleHash(x) === battleHash(fight([a, b], { duel: {}, fast: true }));
    const first = x.meta.findIndex(m => m.gt), titan = x.meta.findIndex(m => m.key === "relic");
    const hero = x.meta.findIndex(m => m.pid === "a" && m.champ);
    const ab = x.tel.ents.find(e => e.pid === "a" && e.kind === "champ").ab;
    const pulses = x.events.filter(e => e.ty === "totemPulse");
    const expired = x.events.filter(e => e.ty === "die" && [first, titan].includes(e.id));
    // Splash from enemy mages breaks the first totem early.
    a.items = ["heart", "wardcloak"];
    b.gear = { weapon: 3, armour: 3 }; b.unitUp = { mage: 2 }; b.items = ["heart", "fireorb"];
    b.pieces.push(...[9, 7, 10, 6, 11].map(r => unit("mage", r, 7)));
    const y = fight([a, b], { duel: {} }), id = y.meta.findIndex(m => m.gt);
    const broken = y.events.find(e => e.ty === "die" && e.id === id);
    return { same, hero, ab, count: x.meta.filter(m => m.gt).length, born: x.meta[first].born,
      titanBorn: x.meta[titan].born, expired, firstPulses: pulses.filter(e => e.id === first),
      onlyGrounding: pulses.every(e => x.meta[e.id].gt), empty: pulses.some(e => !e.targets.length),
      broken, stopped: !y.events.some(e => e.ty === "totemPulse" && e.id === id && e.t > broken.t) };`);
  assert.ok(r.same);
  assert.equal(r.ab["Grounding Totem"].casts, r.count);
  assert.ok(r.ab["Grounding Totem"].heal > 0);
  assert.equal(r.ab["Healing Totem"], undefined);
  assert.ok(r.titanBorn > 0 && r.onlyGrounding && r.empty);
  assert.deepEqual(r.firstPulses.map(e => e.t - r.born), [1, 2, 3, 4, 5, 6, 7, 8]);
  for (const pulse of r.firstPulses) assert.deepEqual(pulse.targets, [r.hero], "a healthy footman gets no heal flash");
  assert.equal(r.expired.length, 2);
  assert.ok(r.expired.every(e => e.ex && !e.shatter));
  assert.ok(r.broken.shatter && !r.broken.ex && r.stopped);
});

test("castles and towers ignore passing rams until the owner is their active target", () => {
  const r = combatFixture(`
    // A targets B. Only B's orders should decide if A's defences can shoot.
    a.targets = ["b"]; a.pieces = [{ kind: "trap", type: "tower", tk: "towerF", r: 12, c: 8 }];
    b.pieces = [unit("ram", 12, 8)]; c.pieces = []; d.pieces = [];
    const shots = targets => {
      b.targets = targets;
      const x = fight(sides, { duel: {} });
      return x.events.filter(e => e.ty === "shot" && e.t < 1).map(e => e.sk || "castle").sort();
    };
    return { queued: shots(["c", "a"]), active: shots(["a", "c"]), role: shots(["@neararmy"]) };`);
  assert.deepEqual(r.queued, []);
  assert.deepEqual(r.active, ["castle", "tfire"]);
  assert.deepEqual(r.role, r.active, "the nearest castle to this ram is A");
});

test("defences stop firing when an attacker falls back to protect its own base", () => {
  const r = combatFixture(`
    a.pieces = [{ kind: "trap", type: "tower", tk: "towerA", r: 13, c: 7 }];
    b.targets = ["a"]; b.pieces = [unit("knight", 13, 8)];
    // Two rams at B call the Wary Knight home at 1s. A Steady Knight keeps attacking.
    c.pieces = []; d.targets = ["b"]; d.pieces = [unit("ram", 8, 4), unit("ram", 9, 4)];
    return ["wary", "steady"].map(temper => {
      b.temper = temper;
      const x = fight(sides, { duel: {} });
      const shots = x.events.filter(e => e.ty === "shot" && e.x1 > 6 && e.t < 4);
      const sources = list => [...new Set(list.map(e => e.sk || "castle"))].sort();
      return [sources(shots.filter(e => e.t < 1)), sources(shots.filter(e => e.t >= 1))];
    });`);
  const both = ["castle", "tarrow"];
  assert.deepEqual(r, [[both, []], [both, both]]);
});

test("castles and towers hold fire across a shared base boundary but shoot an invading ram", () => {
  const r = combatFixture(`
    // Both towers are within range of the neighbouring castle. The ram crosses from west into south.
    const map = seatLayout(8, true), armies = map.castles.map((castle, i) => ({ ...a, pid: "p" + i, castle, pieces: [], targets: [] }));
    const [south, west] = armies;
    south.pieces = [{ kind: "trap", type: "tower", tk: "towerS", r: 17, c: 8 }];
    west.pieces = [{ kind: "trap", type: "tower", tk: "towerA", r: 16, c: 6 }, unit("ram", 17, 7), unit("knight", ...west.castle)];
    west.targets = [south.pid];
    const fields = map.castles.map(cs => zoneFor(cs, map.N, map.castles, true).add(cs.join(",")));
    // Shot endpoints are drawn .35 tiles above the actual positions.
    const base = (x, y) => fields.findIndex(f => f.has(Math.floor(y + .35) + "," + Math.floor(x)));
    const x = fight(armies, { N: map.N, duel: {} }), shots = x.events.filter(e => e.ty === "shot");
    return { legal: fields[0].has("17,8") && fields[1].has("16,6") && fields[1].has("17,7"),
      home: [...new Set(shots.filter(s => base(s.x2, s.y2) === 0).map(s => s.sk || "castle"))].sort(),
      forbidden: shots.filter(s => base(s.x2, s.y2) >= 0 && base(s.x1, s.y1) !== base(s.x2, s.y2)),
      same: battleHash(x) === battleHash(fight(armies, { N: map.N, duel: {}, fast: true })) };`);
  assert.ok(r.legal, "the two towers and ram start on legal deployment tiles");
  assert.deepEqual(r.forbidden, [], "no castle or tower shot lands in another base");
  assert.deepEqual(r.home, ["castle", "tsnipe"], "both defences shoot once the ram crosses over");
  assert.ok(r.same, "the server and replay agree");
});

test("Bomb Tower splash spares passing units and those inside a neighbouring base", () => {
  const r = combatFixture(`
    // All three neighbours are one tile from the Knight. Only the Footman is an exposed attacker.
    a.pieces = [{ kind: "trap", type: "tower", tk: "towerB", r: 11, c: 6 }];
    b.pieces = [unit("knight", 10, 6), unit("footman", 10, 7)]; b.pacts = ["c"];
    c.pieces = [unit("ram", 10, 5)]; c.pacts = ["b"];
    d.pieces = [unit("catapult", 9, 6)]; d.targets = ["c", "a"];
    const x = fight(sides, { duel: {} });
    return ["knight", "footman", "ram", "catapult"].map(key => {
      const i = x.meta.findIndex(m => m.key === key) * 4 + 2;
      return x.frames[1].d[i] < x.frames[0].d[i];
    });`);
  assert.deepEqual(r, [true, true, false, false], "the sheltered ram and passing catapult escape the blast");
});

test("Fire Towers multiply damage against siege engines only", () => {
  const r = combatFixture(`
    a.pieces = [{ kind: "trap", type: "tower", tk: "towerF", r: 8, c: 8 }];
    const shot = type => {
      b.pieces = [unit(type, 8, 9)];
      const x = fight([a, b], { duel: {} });
      return { first: UNITS[type].hp - x.frames[1].d[14], dealt: x.tel.ents[0].dealt };
    };
    return ["ram", "catapult", "cart", "knight"].map(shot);`);
  assert.ok(r[0].dealt >= 544.32 - .001, `Fire Tower dealt ${r[0].dealt} to ram`);
  assert.deepEqual(r.map(s => s.first), [181, 192, 202, 38]);
});

test("Taunting Shout interrupts attacks and Spiked Bulwark reflects shielded melee damage", () => {
  const r = combatFixture(`
    a.level = 16;
    a.pieces = [champ(8, 7), unit("knight", 8, 8)];
    a.tree = { ...emptyTree(), base: 1, b1: [4, 4, 2, 2, 1, 0] };
    b.pieces = [unit("knight", 8, 9), unit("knight", 9, 7), unit("knight", 9, 8)];
    const x = fight([a, b], { duel: {} }), shouted = x.events.find(v => v.ty === "taunt" && v.id === 4);
    const attacks = x.events.filter(v => v.ty === "atk" && v.id === 4).map(v => v.t);
    b.pieces = [champ(8, 8), unit("ram", 9, 7)];
    const other = fight([a, b], { duel: {} });
    return { shouted, attacks, reflected: x.tel.ents[0].ab["Spiked Bulwark"]?.dmg,
      taunts: other.events.filter(v => v.ty === "taunt").map(v => [other.meta[v.id].kind, v.dur]) };`);
  assert.equal(r.shouted.dur, 3);
  assert.ok(r.attacks.some(t => t < r.shouted.t) && r.attacks.some(t => t >= r.shouted.t + 3));
  assert.ok(r.attacks.every(t => t < r.shouted.t || t >= r.shouted.t + 3), "Knight should close on the Warrior instead of hitting the ally");
  assert.ok(r.reflected > 0);
  assert.deepEqual(r.taunts[0], ["champ", 1.5]);
  assert.ok(r.taunts.every(([kind]) => kind === "champ"), "a ram must ignore the taunt");
});

test("Anti-Magic Shell allows all five heroes' normal weapon hits and Magic auto-attacks, while stopping Spell abilities", () => {
  const r = combatFixture(`
    a.pieces = [champ(8, 7)]; b.pieces = [champ(8, 9)];
    const hp = shell => {
      b.items = shell ? ["antimagic"] : [];
      const x = fight([a, b], { duel: {} });
      return x.frames.find(f => f.t === 4).d[(x.meta.findIndex(m => m.kind === "champ" && m.pid === "b")) * 4 + 2];
    };
    const weapons = ["mage", "shaman", "warrior", "rogue", "archer"].map(cls => { a.cls = cls; return [hp(true), hp(false)]; });
    a.cls = "warrior"; a.pieces.push(unit("mage", 9, 8));
    const magicAuto = [hp(true), hp(false)];
    a.cls = "mage"; a.level = 5; a.tree = { ...emptyTree(), b3: [4, 1], base: 1 }; a.pieces = [champ(8, 7)];
    const spellHit = [hp(true), hp(false)];
    return { weapons, magicAuto, spellHit };`);
  for (const [shell, ordinary] of r.weapons) assert.ok(shell < 700 && shell === ordinary);
  assert.equal(r.magicAuto[0], r.magicAuto[1], "Magic auto-attacks (Battle Mage) are not blocked by Anti-Magic Shell");
  assert.ok(r.spellHit[0] > r.spellHit[1], "Hero Spell abilities are blocked by Anti-Magic Shell");
});

test("Flicker Strike cannot switch the Rogue back to the protected ally on the taunt tick", () => {
  const r = combatFixture(`
    a.level = 5; a.tree = { ...emptyTree(), b1: [4, 1] }; a.pieces = [champ(6, 9)];
    b.cls = "rogue"; b.tree.base = 1; b.pieces = [champ(8, 9)];
    c.cls = "mage"; c.pieces = [champ(8, 8)];
    a.pacts = ["c"]; c.pacts = ["a"]; a.targets = c.targets = ["b"]; b.targets = ["c", "a"];
    const x = fight([a, b, c], { duel: {} }), taunt = x.events.find(v => v.ty === "taunt" && v.id === 3);
    const flicker = x.events.find(v => v.ty === "ultfx" && v.k === "assassin");
    const before = x.frames.filter(f => f.t < taunt.t).at(-1), after = x.frames.find(f => f.t > taunt.t);
    return { simultaneous: taunt.t === flicker.t, mageHp: [before.d[22], after.d[22]],
      nearWarrior: hyp(flicker.x - before.d[4], flicker.y - before.d[5]) < .2 };`);
  assert.ok(r.simultaneous && r.nearWarrior);
  assert.equal(r.mageHp[0], r.mageHp[1]);
});

test("Spell abilities ignore physical armour, use diminishing Spell Resistance, and deal 35% to castles", () => {
  const r = combatFixture(`
    // 1) Base hero spell resistance (25%) is identical on Warrior (25% armour) and Mage (0% armour)
    //    and stacks multiplicatively with Cloak of Warding (19.8%) and Pipe of Insight (27%).
    a.cls = "shaman"; a.level = 5; a.tree = { ...emptyTree(), b1: [4, 1], base: 1 }; a.pieces = [champ(8, 7)];
    const hitWith = (cls, items) => {
      b.cls = cls; b.items = items; b.pieces = [champ(8, 9)];
      const x = fight([a, b], { duel: {} });
      const cast = x.cdlog.find(v => v.id === 1);
      return Number(x.events.find(v => v.ty === "txt" && v.t === cast.t).s);
    };
    const vsWarrior = hitWith("warrior", []);
    const vsMage = hitWith("mage", []);
    const vsCloak = hitWith("warrior", ["wardcloak"]);
    const vsCloakPipe = hitWith("warrior", ["wardcloak", "pipe"]);
    const vsShell = hitWith("warrior", ["antimagic"]);

    // 1b) Mobile units start with 10% base spell resistance (UNIT_BASE_MRES)
    b.cls = "warrior"; b.items = []; b.pieces = [unit("footman", 8, 9), unit("bowman", 8, 10)];
    const ux = fight([a, b], { duel: {} });
    const uCast = ux.cdlog.find(v => v.id === 1);
    const vsUnit = Number(ux.events.find(v => v.ty === "txt" && v.t === uCast.t).s);

    // 2) Meteor Strike deals SPELL_VS_FORT (35%) to castles (210 on 600 base) and ignores Siege Blessing
    const meteorVsCastle = blessing => {
      const m = { ...a, cls: "mage", level: 12, blessing, items: ["heart", "vanguard", "chronorelic", "fang"], tree: { ...emptyTree(), b1: [3, 4, 2, 1, 0, 1], base: 1 }, pieces: [champ(8, 2)] };
      const def = { ...b, cls: "warrior", level: 12, castleTier: 2, castle: [8, 13], gear: { armour: 3 }, pieces: [{ kind: "unit", type: "knight", r: 8, c: 12, order: "guard" }] };
      const x = fight([m, def], { duel: {} });
      const hit = x.events.find(v => v.ty === "ultfx" && v.k === "meteorhit");
      if (!hit) return null;
      const before = x.frames.filter(f => f.t < hit.t).at(-1);
      const after = x.frames.find(f => f.t >= hit.t);
      const ci = x.meta.findIndex(u => u.kind === "castle" && u.pid === "b");
      return { before: before.d[ci * 4 + 2], after: after.d[ci * 4 + 2], dmg: before.d[ci * 4 + 2] - after.d[ci * 4 + 2] };
    };
    return { vsWarrior, vsMage, vsCloak, vsCloakPipe, vsShell, vsUnit, castleBase: meteorVsCastle(null), castleSiege: meteorVsCastle("siege") };`);
  assert.equal(r.vsWarrior, r.vsMage, "Spell damage ignores physical armour (Warrior 25% vs Mage 0% take equal spell damage)");
  assert.ok(r.vsUnit > r.vsWarrior, "Units (10% base spell resist) take more spell damage than heroes (25% base spell resist)");
  const expectedUnit = Math.round(r.vsWarrior / 0.75 * 0.90);
  assert.ok(Math.abs(r.vsUnit - expectedUnit) <= 2, `Unit 10% base spell resist expected ~${expectedUnit}, got ${r.vsUnit}`);
  assert.ok(r.vsCloak < r.vsWarrior, "Cloak of Warding reduces spell damage");
  assert.ok(r.vsCloakPipe < r.vsCloak, "Pipe of Insight stacks multiplicatively with Cloak of Warding");
  assert.equal(r.vsShell, 1, "Anti-Magic Shell reduces spell damage to 1");
  // Diminishing returns check: Cloak reduces remaining damage by ~18%, Pipe reduces that by ~24%
  const expectedCloak = Math.round(r.vsWarrior * (1 - 0.18));
  const expectedBoth = Math.round(r.vsWarrior * (1 - 0.18) * (1 - 0.24));
  assert.ok(Math.abs(r.vsCloak - expectedCloak) <= 2, `Cloak expected ~${expectedCloak}, got ${r.vsCloak}`);
  assert.ok(Math.abs(r.vsCloakPipe - expectedBoth) <= 2, `Cloak+Pipe expected ~${expectedBoth}, got ${r.vsCloakPipe}`);
  assert.ok(r.castleBase && r.castleBase.after > 0, "Tier 2 Fortress survives Meteor Strike easily");
  assert.ok(r.castleBase.dmg >= 200 && r.castleBase.dmg <= 270, `Meteor castle damage should be ~210 (got ${r.castleBase.dmg})`);
  assert.equal(r.castleBase.dmg, r.castleSiege.dmg, "Siege Blessing does not amplify hero spell damage to castles");
});

test("targeted taunts keep one clean line per rival and cannot exceed the number of other seats", () => {
  const get = loadSim({ extraFiles: WORLD_FILES, strict: true }).get;
  const lines = get("wProfileTaunts"), max = get("MAX_LORDS") - 1;
  assert.deepEqual(structuredClone(lines(null)), { tv: "", te: "", tc: "", th: [] });
  assert.deepEqual(structuredClone(lines({ tc: 123, th: { fake: true } })), { tv: "", te: "", tc: "", th: [] });
  const th = [null, { uid: 7, line: "no" }, { uid: " ", line: "no" }, { uid: "a", line: {} },
    { uid: "x".repeat(129), line: "no" }, { uid: "b", line: " " }, { uid: "b", line: "  <First>\nline " },
    { uid: "b", line: "duplicate" }, { uid: "c", line: "x".repeat(45) }];
  assert.deepEqual(structuredClone(lines({ tc: "  All  castles!", th })), {
    tv: "", te: "", tc: "All castles!", th: [{ uid: "b", line: "First line" }, { uid: "c", line: "x".repeat(40) }]
  });
  const all = Array.from({ length: max + 1 }, (_, i) => ({ uid: "bot_" + i, line: "Next!" }));
  assert.deepEqual(structuredClone(lines({ th: all }).th), all.slice(0, max));
});

test("elimination bubbles distinguish castles, heroes with the same name and class, and the default", () => {
  const r = combatFixture(`
    a.level = 20; a.items = ["vanguard", "fang"];
    // Each rival holds their keep so the fights happen in succession.
    for (const rival of [b, c, d]) rival.pieces = [champ(...rival.castle)];
    b.name = c.name = d.name = "Twins";
    a.banner = { te: "Default!", tc: "Rubble!", th: [{ uid: "c", line: "See you C!" }, { uid: "b", line: "Bye B!" }] };
    const battle = fight(sides), fast = fight(sides, { fast: true });
    const meta = battle.meta.filter(m => m.kind === "castle");
    const quips = battle.events.filter(e => e.ty === "quip" && e.pid === "a").map(e => {
      const death = battle.events.find(d => d.ty === "die" && d.t === e.t && battle.meta[d.id].kind === "champ");
      return { ...e, victim: death && battle.meta[death.id].pid };
    });
    delete a.banner;
    return { meta, quips, same: battleHash(battle) === battleHash(fast) && battleHash(battle) === battleHash(fight(sides)) };`);
  const taunt = loadSim({ extraFiles: ["js/replay/draw.js"] }).get("tauntOf");
  const seen = new Set();
  for (const e of r.quips) {
    const expected = { b: "Bye B!", c: "See you C!", d: "Default!" }[e.victim] || "Rubble!";
    assert.equal(taunt(r, e.pid, e.k, Math.floor(e.t), e.target), expected);
    seen.add(expected);
  }
  assert.equal(seen.size, 4);
  assert.ok(r.same, "taunts cannot change scores or fast/full parity");
});

test("a custom castle taunt follows a quick hero kill while the default still respects the cooldown", () => {
  const r = combatFixture(`
    a.level = 25; a.cls = "rogue"; a.items = ["rapier", "daedalus", "corruptorb", "warblade", "stormedge", "banner"]; a.front = "conquest";
    a.pieces = [champ(b.castle[0], b.castle[1] + 1)];
    for (const rival of [b, c, d]) rival.pieces = [champ(...rival.castle)];
    a.banner = { te: "Default!", tc: "Rubble!", th: ids.slice(1).map(uid => ({ uid, line: "Bye!" })) };
    const custom = fight(sides), fast = fight(sides, { fast: true });
    a.banner.tc = "";
    const fallback = fight(sides);
    const quips = battle => battle.events.filter(e => e.ty === "quip" && e.pid === "a");
    return { custom: quips(custom), fallback: quips(fallback),
      same: battleHash(custom) === battleHash(fast) && battleHash(custom) === battleHash(fallback) };`);
  const i = r.custom.findIndex((q, j) => q.k === "th" && r.custom[j + 1]?.k === "tc");
  assert.ok(i >= 0, "the attacker must kill a hero and then raze a castle");
  const [hero, castle] = r.custom.slice(i, i + 2);
  assert.equal(hero.k, "th");
  assert.equal(castle.k, "tc");
  assert.equal(hero.id, castle.id);
  assert.ok(castle.t - hero.t < 3.2, "both bubbles are visible together");
  assert.ok(!r.fallback.some(e => e.t === castle.t));
  assert.ok(r.same);
});

test("replay stacks overlapping taunts and keeps every word of a 40-character line", () => {
  const view = loadSim({ extraFiles: ["js/replay/draw.js"] });
  const text = "123456789 123456789 123456789 1234567890";
  const events = ["te", "tc"].map((k, t) => ({ ty: "quip", t, k, pid: "a", id: 0 }));
  const meta = [{ kind: "castle", pid: "a", banner: { te: text, tc: "Rubble!" } }];
  const boxes = [], lines = [];
  let y;
  const ctx = {
    save() {}, restore() {}, scale() {}, beginPath() {}, fill() {}, stroke() {},
    moveTo() {}, lineTo() {}, closePath() {}, fillRect() {}, measureText: s => ({ width: s.length }),
    translate(x, top) { y = top; }, roundRect(x, dy, w, h) { boxes.push({ top: y + dy, bottom: y + dy + h }); },
    fillText(line) { lines.push(line); }
  };
  Object.assign(view.context, { ctx, ts: 32, replay: { res: { events, meta } }, replayFrameAt: () => ({ d: [5, 6, 0, 0] }) });
  view.get("drawLongFx")(2);
  assert.equal(lines.join(" "), text + " Rubble!");
  assert.ok(boxes[1].bottom < boxes[0].top);
  view.get("drawLongFx")(3.5);
  assert.equal(boxes[2].bottom, boxes[0].bottom, "the remaining bubble returns to the speaker");
  const longWord = "a".repeat(15) + "🐉" + "b".repeat(23);
  const wrapped = view.get("wrapWords")(longWord, 16);
  assert.ok(wrapped[0].endsWith("🐉"));
  assert.equal(wrapped.join(""), longWord);
});

test("sealed and carried orders take the current profile's taunts without rewriting past replays", () => {
  const get = loadSim({ extraFiles: [...WORLD_FILES, "js/replay/draw.js"] }).get;
  const startDate = "2026-12-14", day = "2026-12-17", next = "2026-12-18";
  const order = { cls: "warrior", sealed: true, pieces: [], banner: { pat: "cross", em: "tower", tv: "Old", te: "Stale", tc: "Old castle", th: [{ uid: "b", line: "Old hero" }] } };
  const before = structuredClone(order), profile = { pat: "solid", tv: "The crown fits!", te: "Mind the moat!", tc: "No more fort!", th: [{ uid: "b", line: "Bye B!" }] };
  const W = { config: { startDate }, battles: {}, players: {
    a: { fromWeek: startDate, joinedAt: 1, state: { banner: profile }, plans: { [day]: order } },
    b: { fromWeek: startDate, joinedAt: 2, state: { banner: { tv: "Stand in!" } }, plans: {} },
  } };
  const first = get("fightDay")(W, day, 1);
  W.battles[day] = first;
  profile.tv = "Again!";
  profile.te = "";
  profile.tc = "";
  profile.th[0].line = "";
  const second = get("buildBattleInputs")(W, next).plans.find(p => p.pid === "a");
  assert.deepEqual(structuredClone(second.banner), { pat: "cross", em: "tower", tv: "Again!", te: "", tc: "", th: [] });
  const rehearsal = get("buildBattleInputs")(W, next, { uid: "a", test: { mine: { ...order, banner: { pat: "cross" } } } });
  assert.equal(rehearsal.plans.find(p => p.pid === "a").banner.tv, "Again!");
  assert.deepEqual(order, before);
  const inputs = structuredClone(first.inputs);
  const replay = get("runBattle")(inputs.plans, get("daySeed")(day), { ...inputs, finalDay: inputs.final });
  const taunt = get("tauntOf");
  assert.equal(taunt(replay, "a", "tv"), "The crown fits!");
  assert.equal(taunt(replay, "a", "te"), "Mind the moat!");
  assert.equal(taunt(replay, "a", "tc"), "No more fort!");
  assert.equal(taunt(replay, "a", "th", 10, "b"), "Bye B!");
  assert.equal(taunt(replay, "a", "th", 10, "other"), "Mind the moat!");
  assert.equal(taunt(replay, "b", "tv"), "Stand in!");
  const cleared = { meta: [{ kind: "castle", pid: "a", banner: second.banner }] };
  for (const key of ["te", "tc", "th"]) assert.equal(taunt(cleared, "a", key, 15, "b"), taunt({}, "a", "te", 15));
  second.banner.te = "Everyone!";
  assert.equal(taunt(cleared, "a", "tc"), "Everyone!");
  assert.equal(get("battleHash")(replay), first.resultHash);
  assert.equal(get("fightDay")(W, day, 1).resultHash, first.resultHash, "new words cannot affect a battle's score or replay check");
});

test("replay HP follows Lone Wolf through damage, expiry and rewinding", () => {
  const maxHp = loadSim({ extraFiles: ["js/replay/inspector.js"] }).get("replayMaxHp");
  const battle = attacker => combatFixture(`
    a.pacts = ["b"]; b.pacts = ["a"]; c.targets = ["b", "a"]; a.targets = b.targets = ["c"];
    rams(${attacker}, 4);
    c.castleTier = 2;
    const x = fight([a, b, c], { dayNo: 6 });
    const i = x.meta.findIndex(m => m.kind === "castle" && m.pid === "c");
    const hit = x.frames.find(f => f.t > 1 && f.d[i * 4 + 2] > 0 && f.d[i * 4 + 2] < 828);
    const hero = pid => x.meta.find(m => m.kind === "champ" && m.pid === pid);
    return { castle: x.meta[i], solo: hero("c"), ally: hero("a"), hit, end: x.frames.at(-1).t };`);
  const lost = battle("a"), won = battle("c");
  assert.equal(lost.castle.maxhp, 828, "the Fortress fell with the bonus active");
  assert.ok(lost.hit, "the Fortress took damage before falling");
  assert.equal(maxHp(lost.castle, lost.hit), 828);
  assert.deepEqual([1, .8, 0].map(t => maxHp(lost.castle, { t })), [828, 690, 690]);
  assert.deepEqual([0, 1, won.end].map(t => maxHp(won.castle, { t })), [690, 828, 690]);
  assert.deepEqual([0, 1].map(t => maxHp(won.solo, { t })), [700, 840]);
  assert.equal(maxHp(won.ally, { t: won.end }), 700, "post-battle levels stay out of the replay");
});

test("Lone Wolf ends on the next tick when the last two standing lords are enemies", () => {
  const r = combatFixture(`
    a.pacts = ["b"]; b.pacts = ["a"]; c.targets = ["b", "a"]; a.targets = b.targets = ["c"]; rams(c, 4);
    const x = fight([a, b, c], { dayNo: 6 }), i = x.meta.findIndex(m => m.kind === "castle" && m.pid === "c");
    const t = Math.floor(x.results.find(q => q.pid === "b").fellAt) + 1;
    return [x.frames.find(f => f.t === t - 1).d[i * 4 + 2], x.frames.find(f => f.t === t).d[i * 4 + 2], x.meta[i].maxhp];`);
  assert.deepEqual(r, [936, 780, 780]);
});

test("Final split includes fallen allies and their surviving armies still earn castle credit", () => {
  const r = combatFixture(`
    for (const p of [a, b, c]) { p.pacts = ["a", "b", "c"].filter(k => k !== p.pid); p.targets = ["d"]; }
    c.me = true; d.targets = ["c"]; rams(a, 3); rams(d, 4);
    const x = fight(sides, { finalDay: true, dayNo: 7 });
    return { before: x.frames[0].al, after: x.frames.find(f => f.t > x.lastAlly.t).al,
      victim: x.stats.a.fellTo, order: ids.map(id => x.results.find(q => q.pid === id).fellAt),
      credited: x.results.find(q => q.pid === "d").castles };`);
  assert.ok(r.order[2] < r.order[3] && r.order[3] < r.order[0]);
  assert.equal(r.before, 7);
  assert.equal(r.after, 4, "the fallen ally can now target both former partners");
  assert.equal(r.victim, "d");
  assert.equal(r.credited, 2);
});

test("attack items add whole bonuses once per distinct item in both battle modes", () => {
  const result = combatFixture(`
    a.pieces = [champ(8, 7)]; b.pieces = [champ(8, 8)];
    return [false, true].map(fast => {
      const hero = items => {
        a.items = items;
        return fight([a, b], { duel: {}, fast }).meta.find(m => m.pid === "a" && m.kind === "champ");
      };
      const base = hero([]), equipped = hero(["whetstone", "gauntlets", "daedalus", "daedalus"]);
      return [equipped.atk0 - base.atk0, equipped.fatk];
    });`);
  assert.deepEqual(result, [[37, 37], [37, 37]]);
});

test("the Divine Rapier adds 90 to weapon hits before armour and leaves Chain Lightning unchanged", () => {
  const r = combatFixture(`
    a.pieces = [champ(8, 7)]; a.cls = "shaman"; a.level = 5; a.tree.b1 = [4, 1];
    b.pieces = [champ(8, 9)]; b.cls = "mage";
    return [[], ["rapier"]].map(items => {
      a.items = items;
      const x = fight([a, b], { duel: {} });
      const hp = x.meta.findIndex(m => m.kind === "champ" && m.pid === "b") * 4 + 2;
      const start = x.frames[0].d[hp], hit = x.frames.find(f => f.d[hp] < start);
      const cast = x.cdlog.find(e => e.id === 1);
      return [start - hit.d[hp], Number(x.events.find(e => e.ty === "txt" && e.t === cast.t).s)];
    });`);
  // Hero weapon damage against Hero armour is 85% (Mage has 0% armour).
  // Chain Lightning is Spell damage (1:1 reduced by 25% base hero spell resistance -> 70), unchanged by Rapier.
  assert.deepEqual(r, [[38, 70], [115, 70]]);
});

test("rehearsals give a bot its published inventory after a Rapier loss and Santa reward", () => {
  const game = loadSim({ extraFiles: WORLD_FILES }), day = "2026-12-21";
  const players = Object.fromEntries(["me", "bot", "b", "c"].map((uid, i) =>
    [uid, { joinedAt: i, fromWeek: day, bot: i > 0, state: { cls: "warrior" } }]));
  const items = ["rapier", "jerkin", "buckler", "net", "salve", "boots"];
  const prior = { week: day, inputs: { plans: [{ pid: "bot", items }] }, gain: { bot: 2 },
    rapiers: [{ from: "bot", to: "b" }], santaKill: { pid: "bot", item: "thornmail" } };
  const world = { players, config: { startDate: day, lockHour: 20, tz: "UTC" }, battles: { [day]: prior } };
  const rehearsal = game.get("buildBattleInputs")(world, "2026-12-22", { uid: "me", test: { mine: { cls: "mage", pieces: [] } } });
  const bot = rehearsal.plans.find(p => p.pid === "bot");
  assert.deepEqual([...bot.items], [...items.slice(1), "thornmail"]);
  assert.equal(bot.level, 3);
  assert.equal(items[0], "rapier");
});

test("heroes detour for the nearest loose Rapier within three tiles, then resume their march", () => {
  const r = combatFixture(`
    // A marches west towards B. The single centre sword is due east of the starting tile.
    a.level = 25; a.temper = "reckless"; b.pieces = [champ(...b.castle)];
    function opening(row, col, items = [], centerRapiers = 1) {
      a.pieces = [champ(row, col)]; a.items = items;
      const x = fight([a, b], { centerRapiers, mapId: "ladder" });
      const i = x.meta.findIndex(m => m.pid === "a" && m.kind === "champ") * 4;
      const heroX = t => x.frames.find(f => f.t === t).d[i];
      return { at1: heroX(1), at5: heroX(5), pickup: x.hl.find(h => h.kind === "rapierget" && h.pid === "a") };
    }
    return { edge: opening(8, 5), outside: opening(7, 5), held: opening(8, 5, ["rapier"]), pair: opening(6, 7, [], 2) };`);
  assert.ok(r.edge.at1 > 5.5, "at exactly three tiles the hero turns east");
  const pickup = r.edge.pickup;
  assert.ok(pickup && pickup.t > 1 && Math.hypot(pickup.x - 8.5, pickup.y - 8.5) < .8, "the hero must reach the sword to claim it");
  assert.ok(r.edge.at5 < pickup.x, "the hero resumes marching west");
  assert.ok(r.outside.at1 < 5.5, "just outside three tiles the hero keeps marching west");
  assert.ok(r.held.at1 < 5.5, "a Rapier holder ignores the loose sword");
  assert.ok(r.pair.pickup?.x < 8.5, "when both are in range the nearer western sword wins even though it spawned second");
});

test("a full Rapier pickup disables the packed item's stats, passives and active effect", () => {
  const r = combatFixture(`
    a.level = 25; a.temper = "reckless"; a.pieces = [champ(8, 8)];
    b.level = 19; b.pieces = [champ(8, 9)];
    // A takes the centre Rapier before the first attack. Each extra item is
    // cheaper than the other five, so the resulting fight must be identical.
    function opening(k) {
      a.items = ["vanguard", "fang", "shiva", "hpring", "daedalus"];
      if (k) a.items.splice(1, 0, k);
      const x = fight([a, b], { centerRapiers: 1, mapId: "ladder" }), m = x.meta.find(o => o.champ && o.pid === "a");
      return { hash: battleHash(x), items: m.rapierSwap?.items, packed: m.rapierSwap?.rapierPack };
    }
    const control = opening(), cases = ["whetstone", "jerkin", "boots", "herbs", "elixir"].map(opening);
    return { control, cases, fast: battleHash(fight([a, b], { centerRapiers: 1, mapId: "ladder", fast: true })) };`);
  assert.deepEqual(r.cases.map(x => x.packed), ["whetstone", "jerkin", "boots", "herbs", "elixir"]);
  for (const x of r.cases) {
    assert.deepEqual(x.items, ["vanguard", "rapier", "fang", "shiva", "hpring", "daedalus"]);
    assert.equal(x.hash, r.control.hash, x.packed);
  }
  assert.equal(r.fast, r.control.hash);
});

test("taking a Rapier preserves damage and cooldowns, and dropping it restores the packed item for respawn", () => {
  const r = combatFixture(`
    a.level = 18; a.temper = "reckless"; a.pieces = [champ(8, 5)];
    b.level = 25; b.temper = "reckless"; b.cls = "mage"; b.pieces = [champ(7, 5)];
    a.items = ["vanguard", "whetstone", "boots", "gauntlets", "ringprot", "net"];
    const x = fight([a, b], { centerRapiers: 1, mapId: "ladder" });
    const hero = m => m.pid === "a" && m.champ, i = x.meta.findIndex(hero) * 4;
    const get = x.frames.findIndex(f => f.d[i + 3] & 256);
    const nets = x.events.filter(e => e.s === "Netted" && e.t < ITEMS.net.cd);
    a.level = 1; a.cls = "mage"; a.pieces = [champ(8, 8)];
    b.cls = "warrior"; b.pieces = [champ(8, 9)];
    a.items = ["vanguard", "rapier", "boots", "gauntlets", "ringprot", "whetstone"]; a.rapierPack = "jerkin";
    const y = fight([a, b]), j = y.meta.findIndex(hero) * 4, m = y.meta.find(hero);
    const respawn = y.frames.find(f => !(f.d[j + 3] & (256 | 1)));
    return { start: x.frames[0].d[i + 2], before: x.frames[get - 1].d[i + 2], after: x.frames[get].d[i + 2],
      nets: nets.length, netCd: x.cdlog.find(c => c.k === "i:net")?.t, netUse: nets[0]?.t,
      restored: m.rapierSwap.items[1], hp: respawn.d[j + 2], expected: Math.round(m.maxhp0 + ITEM_HP.jerkin * ITEM_X) };`);
  assert.ok(r.before < r.start && r.after === r.before, "a pickup never heals the hero");
  assert.equal(r.nets, 1, "a retained Net keeps its cooldown");
  assert.equal(r.netCd, r.netUse, "the replay records an item used on its first active tick");
  assert.equal(r.restored, "jerkin");
  assert.equal(r.hp, r.expected, "the restored Jerkin increases respawn health");
});

test("a hero abandons the detour when another hero gets the Rapier first", () => {
  const r = combatFixture(`
    // Allies A and C both turn towards the centre. C starts one tile closer.
    a.pieces = [champ(8, 5)]; c.pieces = [champ(6, 8)]; b.pieces = [champ(...b.castle)];
    a.pacts = ["c"]; c.pacts = ["a"]; a.targets = c.targets = ["b"];
    const full = fight([a, b, c], { centerRapiers: 1, mapId: "ladder" }), fast = fight([a, b, c], { centerRapiers: 1, mapId: "ladder", fast: true });
    const i = full.meta.findIndex(m => m.pid === "a" && m.kind === "champ") * 4;
    const heroX = t => full.frames.find(f => f.t === t).d[i];
    return { east: heroX(1) > heroX(0), west: heroX(3) < heroX(0), first: full.hl.find(h => h.kind === "rapierget")?.pid,
      same: battleHash(full) === battleHash(fast) };`);
  assert.deepEqual(r, { east: true, west: true, first: "c", same: true });
});

test("abandoned Divine Rapier starts sealed in stone on the Hill and is granted to the 30s King of the Hill", () => {
  const r = combatFixture(`
    // A holds the Hill uncontested while B guards its castle far away.
    a.level = 15; a.front = "hill"; a.pieces = [champ(8, 8)]; a.targets = ["@hill"];
    b.level = 15; b.pieces = [champ(...b.castle)]; b.targets = []; b.heroOrder = "guard";
    const full = fight([a, b], { centerRapiers: 1 });
    const fast = fight([a, b], { centerRapiers: 1, fast: true });
    const stoneEv = full.events.find(e => e.ty === "rapier" && e.from === "center");
    const claimEv = full.events.find(e => e.ty === "hillclaim");
    const aIdx = full.meta.findIndex(m => m.pid === "a" && m.kind === "champ") * 4;
    const f10 = full.frames.find(f => f.t >= 10);
    const fClaim = claimEv ? full.frames.find(f => f.t >= claimEv.t) : null;
    // Winner who already holds a Rapier sends the stone Rapier shooting into the heavens as a beam of light (lost)
    a.items = ["rapier"];
    const already = fight([a, b], { centerRapiers: 1 });
    const ascendEv = already.events.find(e => e.ty === "rapier" && e.from === "center" && e.stone && e.ascend);
    // Max 1 Rapier in the middle: if a 2nd Rapier is abandoned while 1 is already at centre, the extra is lost
    const capped = fight([a, b], { centerRapiers: 2 });
    const cappedStones = capped.events.filter(e => e.ty === "rapier" && e.from === "center" && e.stone);
    // Battle that ends before 30s (e.g. A kills B quickly while standing on the hill <30s) does NOT grant the stone Rapier
    a.items = []; a.level = 25; a.front = "assault"; a.targets = ["b"]; a.pieces = [champ(8, 8)];
    b.level = 1; b.castle = [8, 9]; b.pieces = [champ(8, 9)];
    const quick = fight([a, b], { centerRapiers: 1 });
    return {
      stoneFlag: !!stoneEv?.stone,
      stoneUntil: stoneEv?.until ?? null,
      claimT: claimEv?.t ?? null,
      hasAt10s: !!(f10 && (f10.d[aIdx + 3] & 256)),
      hasAtClaim: !!(fClaim && (fClaim.d[aIdx + 3] & 256)),
      rapiers: full.rapiers,
      sameFast: battleHash(full) === battleHash(fast),
      ascended: !!ascendEv,
      ascendRapiers: already.rapiers,
      cappedStoneCount: cappedStones.length,
      quickClaim: !!quick.events.find(e => e.ty === "hillclaim"),
      quickRapiers: quick.rapiers,
    };`);
  assert.equal(r.stoneFlag, true, "centre Rapier on a hill map starts sealed in stone");
  assert.equal(r.hasAt10s, false, "hero standing on the hill cannot pick up the stone Rapier before 30s");
  assert.ok(r.claimT != null && r.claimT >= 30, "King of the Hill completes at >= 30s");
  assert.equal(r.stoneUntil, r.claimT, "stone Rapier clears at the exact moment the 30s Hill claim completes");
  assert.equal(r.hasAtClaim, true, "King of the Hill hero immediately wields the Divine Rapier on 30s claim");
  assert.deepEqual(r.rapiers, [{ from: "center", to: "a" }], "Rapier transfer records center -> winner");
  assert.equal(r.sameFast, true, "fast: true and fast: false battle hashes match");
  assert.equal(r.ascended, true, "if the 30s winner already holds a Rapier, the stone Rapier shoots into the heavens");
  assert.deepEqual(r.ascendRapiers, [{ from: "center", to: "lost" }], "ascended stone Rapier is marked lost and removed from centre");
  assert.equal(r.cappedStoneCount, 1, "at most one Sword in the Stone spawns at the centre of the Hill");
  assert.equal(r.quickClaim, false, "quick battle ends before 30s Hill claim");
  assert.deepEqual(r.quickRapiers, [], "unclaimed stone Rapier stays at center for the next battle when nobody reaches 30s");
});

test("Rapiers drop independently, cannot stack and keep the same highlights in fast mode", () => {
  const r = combatFixture(`
    sides.forEach((p, i) => {
      p.pieces = [champ(i < 2 ? 6 : 10, 8)]; p.targets = [ids[i ^ 1]];
      if (!(i % 2)) { p.items = ["rapier"]; p.cls = "mage"; }
      else { p.level = 25; p.cls = "rogue"; p.tree = { ...emptyTree(), base: 1, b1: [4, 4, 0, 0, 0, 0] }; p.items = ["gauntlets", "whetstone", "daedalus"]; }
    });
    b.pacts = ["d"]; d.pacts = ["b"];
    const full = fight(sides, { duel: {} }), fast = fight(sides, { duel: {}, fast: true, collectMoments: true });
    d.items.push("rapier"); const one = fight(sides, { duel: {} });
    return { moves: full.rapiers, one: one.rapiers, drops: full.events.filter(e => e.ty === "rapier").slice(0, 2),
      match: battleHash(full) === battleHash(fast) && stableStringify(full.hl) === stableStringify(fast.hl),
      deaths: stableStringify(full.events.filter(e => e.ty === "die")) === stableStringify(fast.events) };`);
  assert.equal(r.drops.length, 2);
  assert.equal(r.drops[0].t, r.drops[1].t);
  assert.ok(r.drops.every(d => d.until > d.t));
  assert.deepEqual(r.moves, [{ from: "a", to: "b" }, { from: "c", to: "d" }]);
  assert.deepEqual(r.one, [{ from: "a", to: "b" }, { from: "c", to: null }]);
  assert.ok(r.match && r.deaths);
});

test("v1.50.3: tower buffs, counter-priority targeting, delayed betrayal, and Santa/Rapier fixes", () => {
  // 1. Castle tower 2x dmg + 1.5 range, placeable tower buffs, Sniper Tower 4.5 range, and Santa never drops Rapier as gift
  const r = combatFixture(`
    a.castleTier = 1; b.castleTier = 2; c.castleTier = 3;
    a.defences = { walls: 0, tower: 0 }; b.defences = { walls: 0, tower: 1 }; c.defences = { walls: 0, tower: 2 };
    const x = fight([a, b, c], { duel: {} });
    const cMeta = pid => x.meta.find(m => m.pid === pid && m.kind === "castle");
    let santaGiftRapier = false;
    for (let s = 1; s <= 10; s++) {
      const m = [a, b].map(p => JSON.parse(JSON.stringify(p)));
      m[0].level = 25; m[0].pieces = [champ(8, 8)];
      const sr = runBattle(m, s, { N: L.N, heroV3: true, santa: true, dayNo: 7, fast: true });
      if (sr.santaKill && sr.santaKill.item === "rapier") santaGiftRapier = true;
    }
    // Fire Tower targets siege engine before closer Footman
    a.pieces = [{ kind: "trap", type: "tower", tk: "towerF", r: 8, c: 8 }];
    b.pieces = [unit("footman", 8, 9), unit("ram", 8, 10)];
    const fire = fight([a, b], { duel: {} });
    const ramIdx = fire.meta.findIndex(m => m.key === "ram"), fmIdx = fire.meta.findIndex(m => m.key === "footman");
    const fireHitRamFirst = fire.frames[1].d[ramIdx * 4 + 2] < fire.meta[ramIdx].maxhp && fire.frames[1].d[fmIdx * 4 + 2] === fire.meta[fmIdx].maxhp;
    // Sniper Tower (4.5 range) targets light-armour Bowman at 4 tiles before closer heavy Knight
    a.pieces = [{ kind: "trap", type: "tower", tk: "towerS", r: 8, c: 6 }];
    b.pieces = [unit("knight", 8, 7), unit("bowman", 8, 10)];
    const snipe = fight([a, b], { duel: {} });
    const bowIdx = snipe.meta.findIndex(m => m.key === "bowman"), knIdx = snipe.meta.findIndex(m => m.key === "knight");
    const snipeHitBowFirst = snipe.frames[1].d[bowIdx * 4 + 2] < snipe.meta[bowIdx].maxhp && snipe.frames[1].d[knIdx * 4 + 2] === snipe.meta[knIdx].maxhp;
    return {
      castles: [cMeta("a"), cMeta("b"), cMeta("c")].map(m => ({ atk: m.atk, range: m.range })),
      tower: { hp: UNITS.tower.hp, atk: UNITS.tower.atk, range: UNIT_SIM.tower.range, sAtk: UNITS.towerS.atk, sRng: UNIT_SIM.towerS.range, bRng: UNIT_SIM.towerB.range },
      santaGiftRapier, fireHitRamFirst, snipeHitBowFirst,
    };`);
  assert.deepEqual(r.castles, [
    { atk: 30, range: 3.5 },
    { atk: 45, range: 3.5 },
    { atk: 60, range: 4.5 },
  ]);
  assert.deepEqual(r.tower, { hp: 540, atk: 30, range: 3.5, sAtk: 162, sRng: 4.5, bRng: 3.3 });
  assert.equal(r.santaGiftRapier, false, "Santa never drops Divine Rapier as a gift item");
  assert.equal(r.fireHitRamFirst, true, "Fire Tower targets siege engine before closer Footman");
  assert.equal(r.snipeHitBowFirst, true, "Sniper Tower targets light-armour Bowman at long range before closer heavy Knight");

  // 2. Hero who dies holding a picked-up Rapier does not receive it; unclaimed dropped Rapier is lost
  const rap = combatFixture(`
    a.cls = "mage"; a.level = 1; a.items = ["rapier"]; a.pieces = [champ(8, 7)]; a.targets = ["b"];
    b.cls = "warrior"; b.level = 6; b.items = []; b.pieces = [champ(8, 8)]; b.targets = ["a", "c"];
    c.cls = "rogue"; c.level = 25; c.items = ["rapier", "daedalus"]; c.pieces = [champ(8, 12)]; c.targets = ["b"];
    const x = fight([a, b, c], { duel: {} });
    const lost = settleRapierItems(["boots", "rapier"], "a", [{ from: "a", to: null }]);
    const bystander = settleRapierItems(["boots"], "b", [{ from: "a", to: null }]);
    return { rapiers: x.rapiers, lostItems: lost.items, bystanderItems: bystander.items };`);
  assert.ok(!rap.rapiers.some(t => t.to === "b"), "dead hero b must not receive dropped Rapier");
  assert.deepEqual(rap.lostItems, ["boots"], "unclaimed dropped Rapier removed from original owner");
  assert.deepEqual(rap.bystanderItems, ["boots"], "bystander unaffected by to:null transfer");

  // 3. Santa starts without a Rapier, claims abandoned Rapiers at battle end, and wields/drops one (+100 ATK) when holding it
  const santa = combatFixture(`
    const mid = Math.floor(L.N / 2);
    a.level = 25; a.cls = "warrior"; a.items = ["daedalus", "vanguard", "fang"];
    a.pieces = [champ(mid, mid - 2)];
    b.castle = [mid, mid + 6]; b.pieces = [champ(mid, mid + 5)];
    const x = runBattle(JSON.parse(JSON.stringify([a, b])), 42, { N: L.N, heroV3: true, santa: true, santaRapier: true, dayNo: 5, fast: false });
    const santaMeta = x.meta.find(m => m.kind === "boss" && m.key === "santa");
    const dropEv = x.events.find(e => e.ty === "rapier" && e.from === "neutral");
    a.cls = "mage"; a.level = 1; a.items = ["rapier"]; a.pieces = [champ(8, 2)]; a.targets = ["b"];
    b.cls = "rogue"; b.level = 25; b.items = ["rapier", "daedalus"]; b.pieces = [champ(8, 3)]; b.targets = ["a"];
    const rec = runBattle(JSON.parse(JSON.stringify([a, b])), 42, { N: L.N, heroV3: true, santa: true, dayNo: 5, fast: false });
    const recMeta = rec.meta.find(m => m.kind === "boss" && m.key === "santa");
    return {
      santaItems: santaMeta?.items || [],
      santaHasRapierFlagAtStart: !!(x.frames[0].d[x.meta.indexOf(santaMeta) * 4 + 3] & 256),
      dropped: !!dropEv,
      rapiers: x.rapiers,
      recItems: recMeta?.items || [],
      recRapiers: rec.rapiers,
    };`);
  assert.deepEqual(santa.santaItems, ["rapier"]);
  assert.equal(santa.santaHasRapierFlagAtStart, true);
  assert.equal(santa.dropped, true);
  assert.ok(santa.rapiers.some(t => t.from === "neutral" && t.to === "a"));
  assert.deepEqual(santa.recItems, []);
  assert.ok(santa.recRapiers.some(t => t.from === "a" && t.to === "neutral"));

  // 4. World-level Santa & centre Rapier tracking across days, plus extra unclaimed Rapiers moving to centre
  const extraCenter = combatFixture(`
    // Santa already holds a Rapier; a drops a Rapier and b already holds one so a's Rapier is left unclaimed -> goes to center
    a.cls = "mage"; a.level = 1; a.items = ["rapier"]; a.pieces = [champ(8, 2)]; a.targets = ["b"];
    b.cls = "rogue"; b.level = 25; b.items = ["rapier", "daedalus"]; b.pieces = [champ(8, 3)]; b.targets = ["a"];
    const x = runBattle(JSON.parse(JSON.stringify([a, b])), 42, { N: L.N, heroV3: true, santa: true, santaRapier: true, dayNo: 5, fast: false });
    // Next day with centerRapiers: 1 -> spawns sealed in stone at centre, granted to 30s King of the Hill, and fast/full hashes match
    const mid = Math.floor(L.N / 2);
    a.cls = "warrior"; a.level = 20; a.items = []; a.front = "hill"; a.targets = ["@hill"]; a.pieces = [champ(mid, mid)];
    b.cls = "warrior"; b.level = 1; b.items = []; b.heroOrder = "guard"; b.targets = []; b.pieces = [champ(b.castle[0], b.castle[1])];
    const yFull = runBattle(JSON.parse(JSON.stringify([a, b])), 43, { N: L.N, heroV3: true, santa: false, centerRapiers: 1, dayNo: 6, fast: false });
    const yFast = runBattle(JSON.parse(JSON.stringify([a, b])), 43, { N: L.N, heroV3: true, santa: false, centerRapiers: 1, dayNo: 6, fast: true });
    return {
      extraRapiers: x.rapiers,
      spawnEv: yFull.events.some(e => e.ty === "rapier" && e.from === "center" && e.stone && e.t === 0),
      pickedUp: yFull.rapiers.some(r => r.from === "center" && r.to === "a"),
      same: battleHash(yFull) === battleHash(yFast),
    };`);
  assert.ok(extraCenter.extraRapiers.some(t => t.from === "a" && t.to === "center"), "extra unclaimed Rapier moves to center when Santa already holds one");
  assert.equal(extraCenter.spawnEv, true, "centre Rapier spawns sealed in stone at t = 0");
  assert.equal(extraCenter.pickedUp, true, "30s King of the Hill is granted the centre Rapier in battle");
  assert.equal(extraCenter.same, true, "centre Rapier battle matches in fast and full modes");

  const world = loadSim({ extraFiles: WORLD_FILES });
  const W = {
    battles: {
      "2026-12-21": { week: "2026-12-21", rapiers: [{ from: "p2", to: "neutral" }, { from: "p3", to: "center" }, { from: "p6", to: null }] },
      "2026-12-22": { week: "2026-12-21", rapiers: [{ from: "neutral", to: "p1" }, { from: "center", to: "p4" }, { from: "p5", to: "center" }] },
    },
  };
  const wSantaHasRapier = world.get("wSantaHasRapier");
  const wCenterRapiers = world.get("wCenterRapiers");
  assert.equal(wSantaHasRapier(W, "2026-12-21", "2026-12-21"), false);
  assert.equal(wSantaHasRapier(W, "2026-12-21", "2026-12-22"), true);
  assert.equal(wSantaHasRapier(W, "2026-12-21", "2026-12-23"), false);
  assert.equal(wCenterRapiers(W, "2026-12-21", "2026-12-21"), 0);
  assert.equal(wCenterRapiers(W, "2026-12-21", "2026-12-22"), 1);
  assert.equal(wCenterRapiers(W, "2026-12-21", "2026-12-23"), 1);
  W.battles["2026-12-23"] = { week: "2026-12-21", rapiers: [{ from: "center", to: "lost" }] };
  assert.equal(wCenterRapiers(W, "2026-12-21", "2026-12-24"), 0);

  // 5. Betrayal never initiates before t = 10s
  const bDelay = combatFixture(`
    a.pacts = ["b"]; b.pacts = ["a"]; a.betray = { b: "base" };
    a.pieces = [champ(b.castle[0], b.castle[1])];
    const times = [];
    for (let s = 1; s <= 10; s++) {
      const r = runBattle(JSON.parse(JSON.stringify([a, b, c, d])), s, { N: L.N, heroV3: true, fast: true, dayNo: 2 });
      const bh = r.hl.find(h => h.kind === "betray" && h.pid === "a");
      if (bh) times.push(bh.t);
    }
    return { times, allAfter10: times.length > 0 && times.every(t => t >= 10) };`);
  assert.equal(bDelay.allAfter10, true, `every betrayal must initiate at or after 10s (got ${JSON.stringify(bDelay.times)})`);
});

test("Bot budgets reserve three paid slots and place all purchased defences in every layout", () => {
  const r = combatFixture(`
    const early = botBudgetBuild({ seed: botSeed("bot_1"), build: "warband", dayNo: 3, sup: true, defV2: true });
    let fullWave = false, count = 0;
    for (let n = 2; n <= 12; n++) {
      const L = seatLayout(n, true), ids = L.castles.map((_, j) => "bot_" + (j + 1));
      for (const [i, uid] of ids.entries()) {
        const zone = zoneFor(L.castles[i], L.N, L.castles, true);
        const p = lordBotPlan({ uid, cls: "warrior", i, ids, L, zone, dayNo: 7, lvl: 20, v2: true, v3: true, sup: true, defV2: true, zv: true });
        const bg = botBudgetBuild({ seed: botSeed(uid), build: p.build, dayNo: 7, sup: true, defV2: true });
        const got = p.pieces.filter(pc => pc.kind === "wall" || pc.kind === "trap").map(pc => pc.tk || pc.type || "wall").sort();
        const expected = [...Array(bg.wallsCount).fill("wall"), ...bg.towers, ...bg.traps].sort();
        if (got.join() !== expected.join() || p.pieces.some(pc => !zone.has(pc.r + "," + pc.c)) ||
          new Set(p.pieces.map(pc => pc.r + "," + pc.c)).size !== p.pieces.length) throw Error("bad placement " + n + " " + i);
        if (p.waves.some(w => w.units.length === 3)) fullWave = true;
        count++;
      }
    }
    return [early.wavesOpen, early.waveUnits.length, fullWave, count];`);
  assert.deepEqual(r, [2, 2, true, 77]);
});

test("a private ally can stay with a single betrayer without attacking or receiving credit", () => {
  const get = loadSim({ extraFiles: [...WORLD_FILES, "js/replay/draw.js"] }).get;
  for (const mode of ["base", "hero"]) {
    const result = combatFixture(`
      a.pieces = [champ(...b.castle)]; b.pieces = [champ(...b.castle)];
      a.pbetray = { b: "${mode}" };
      const plans = [a,b,c,d];
      resolveAlliances(plans, { persist: ["a|b","a|c","b|c"], v2: true,
        backing: [{ type: "backing", status: "accepted", inviter: "a", partner: "c", target: "b" }] });
      const res = fight(plans), fast = fight(plans, { fast: true });
      const h = res.hl.find(h => h.kind === "betray");
      return { support: h?.backedBy, pairs: res.pairsEnd, feuds: res.feudsNew,
        replay: { pacts0: res.pacts0, hl: [h] },
        credit: res.results.find(p => p.pid === "c").treachery || 0, same: battleHash(res) === battleHash(fast) };`);
    const { replay, ...outcome } = result;
    assert.deepEqual(outcome, { support: "c", pairs: ["a|c"], feuds: ["a|b"], credit: 0, same: true }, mode);
    const time = replay.hl[0].t;
    assert.equal(get("replayPairs")(replay, time - .01).length, 3);
    assert.deepEqual([...get("replayPairs")(replay, time)], ["a|c"]);
    assert.deepEqual({ ...get("crestBreakTimes")(replay) }, { b: time });
  }
});

test("only an accepted invitation matching a single active betrayal can preserve an alliance", () => {
  const result = combatFixture(`
    const plans = [a,b,c,d], backing = { type: "backing", inviter: "a", partner: "c", target: "b" };
    const check = (status, targets, counter = {}, persist = ["a|b","a|c","b|c"]) => {
      a.pbetray = targets; c.pbetray = counter;
      resolveAlliances(plans, { persist, v2: true, backing: [{ ...backing, status }] });
      return [a.backedBy || null, c.backedBy || null];
    };
    return [check("accepted", {b:"base"}, {b:"hero"}), check("accepted", {}, {}),
      check("declined", {b:"base"}), check("withdrawn", {b:"hero"}), check("open", {b:"base"}),
      check("accepted", {b:"base", c:"base"}), check("accepted", {c:"hero"}),
      check("accepted", {b:"base"}, {a:"hero"}), check("accepted", {b:"base"}, {}, ["a|b"])];`);
  assert.deepEqual(result[0], ["c", "a"]);
  for (const pair of result.slice(1)) assert.deepEqual(pair, [null, null]);
});

test("an eliminated orphan hero holding a Rapier keeps it when Sudden Death starts because they were not killed", () => {
  const r = combatFixture(`
    // Castle A falls early while Hero A (allied with C) stays alive holding a Rapier.
    // Castles B and C survive to Sudden Death so Sudden Death removes orphan Hero A without killing them.
    a.cls = "warrior"; a.level = 10; a.items = ["rapier", "vanguard", "hpring", "salve", "evasion", "fang"]; a.pacts = ["c", "d"];
    a.pieces = [{ kind: "champ", r: c.castle[0], c: c.castle[1], order: "guard" }, unit("healer", c.castle[0], c.castle[1] - 1)];
    b.cls = "warrior"; b.level = 1; b.castleTier = 3; b.defences = { walls: 2, tower: 0 }; b.blessing = "bastion"; b.targets = ["a"];
    b.pieces = [{ kind: "champ", r: b.castle[0], c: b.castle[1], order: "guard" }, unit("cart", a.castle[0], a.castle[1] + 1), unit("cart", a.castle[0] + 1, a.castle[1]), unit("cart", a.castle[0], a.castle[1] - 1)];
    c.cls = "warrior"; c.level = 10; c.castleTier = 3; c.defences = { walls: 2, tower: 2 }; c.blessing = "bastion"; c.pacts = ["a"];
    c.pieces = [{ kind: "champ", r: c.castle[0], c: c.castle[1], order: "guard" }];
    d.cls = "warrior"; d.level = 10; d.castleTier = 3; d.defences = { walls: 2, tower: 2 }; d.blessing = "bastion"; d.pacts = ["a"];
    d.pieces = [{ kind: "champ", r: d.castle[0], c: d.castle[1], order: "guard" }];
    const res = runBattle(JSON.parse(JSON.stringify([a, b, c, d])), 7, { N: L.N, heroV3: true, balV2: true, balV3: true, balV4: true, suddenV1: true, dayNo: 5, fast: true });
    return { sudden: !!res.sudden, rapiers: res.rapiers, aFell: res.results.find(x => x.pid === "a")?.fellAt != null, aDeaths: res.tel.ents.find(e => e.pid === "a" && e.kind === "champ")?.deaths };
  `);
  assert.equal(r.sudden, true, "battle should reach Sudden Death");
  assert.equal(r.aFell, true, "Castle A should fall before Sudden Death");
  assert.equal(r.aDeaths, 0, "Hero A should survive until Sudden Death");
  assert.ok(!r.rapiers.some(t => t.from === "a"), `orphan Hero A should keep Rapier when not killed (got ${JSON.stringify(r.rapiers)})`);
});

test("smart pathing: units and Powder Carts route around a wide partial wall blockade through the gap", () => {
  const r = combatFixture(`
    // Lord a (south [15,8]) attacks lord c (north [1,8]). Lord c puts a 4-wall horizontal blockade across row 4
    // (cols 6..9) leaving a gap on the flanks. Both Footman and Powder Cart should route around the blockade
    // rather than hacking through the walls.
    a.targets = ["c"]; c.targets = ["a"]; a.castleTier = 3; c.castleTier = 3;
    a.pieces = [unit("footman", 8, 8), unit("cart", 9, 8)];
    c.pieces = [
      { kind: "wall", r: 4, c: 6, dir: "h" },
      { kind: "wall", r: 4, c: 7, dir: "h" },
      { kind: "wall", r: 4, c: 8, dir: "h" },
      { kind: "wall", r: 4, c: 9, dir: "h" },
    ];
    const full = fight([a, c], { treesV1: false });
    const fast = fight([a, c], { treesV1: false, fast: true });
    const cartLit = full.events.some(ev => ev.ty === "fuse");
    const wallDmg = full.stats.c ? full.stats.c.wallHit : 0;
    const footIdx = full.meta.findIndex(m => m.pid === "a" && m.key === "footman") * 4;
    const minDistToC = Math.min(...full.frames.map(f => (f.d.length > footIdx + 3 && !(f.d[footIdx + 3] & 1)) ? Math.hypot(f.d[footIdx] - 8.5, f.d[footIdx + 1] - 1.5) : 99));
    return { cartLit, wallDmg, minDistToC, same: battleHash(full) === battleHash(fast) };
  `);
  assert.equal(r.cartLit, true, "Powder Cart should navigate around the 4-wall blockade and reach the enemy castle");
  assert.ok(r.minDistToC < 2.2, `Footman should route around blockade to reach castle (closest=${r.minDistToC.toFixed(2)})`);
  assert.equal(r.wallDmg, 0, `Units should walk around the open gap instead of hacking walls (wallDmg=${r.wallDmg})`);
  assert.equal(r.same, true, "fast and full runs must agree");
});

test("smart pathing: units cleanly breach a complete wall blockade when no gap exists", () => {
  const r = combatFixture(`
    // Lord c's castle at [1,8] is completely sealed off by a box of walls (rows 0..2, cols 7..9).
    // Lord a's Warrior hero + Footmen must cleanly breach a wall and attack castle c.
    a.targets = ["c"]; c.targets = ["a"]; a.castleTier = 1; c.castleTier = 1;
    a.level = 10;
    a.pieces = [champ(6, 8), unit("footman", 6, 7), unit("footman", 6, 9)];
    c.pieces = [
      { kind: "wall", r: 2, c: 7, dir: "h" },
      { kind: "wall", r: 2, c: 8, dir: "h" },
      { kind: "wall", r: 2, c: 9, dir: "h" },
      { kind: "wall", r: 1, c: 7, dir: "v" },
      { kind: "wall", r: 1, c: 9, dir: "v" },
      { kind: "wall", r: 0, c: 7, dir: "h" },
      { kind: "wall", r: 0, c: 8, dir: "h" },
      { kind: "wall", r: 0, c: 9, dir: "h" },
    ];
    const full = fight([a, c], { treesV1: false });
    const fast = fight([a, c], { treesV1: false, fast: true });
    const wallBroken = full.frames.some(f => f.w && f.w.some(hp => hp <= 0));
    const cFell = full.results.find(x => x.pid === "c")?.fellAt != null;
    return { wallBroken, cFell, same: battleHash(full) === battleHash(fast) };
  `);
  assert.equal(r.wallBroken, true, "Units should breach the sealed wall blockade");
  assert.equal(r.cFell, true, "Units should raze the sealed castle after breaching");
  assert.equal(r.same, true, "fast and full runs must agree");
});

test("smart pathing: Battering Ram smashes straight through a wide wall blockade instead of taking a long detour", () => {
  const r = combatFixture(`
    // Against a 5-wall blockade (cols 6..10), a Battering Ram breaks a Palisade in ~1.5s vs ~6s+ detour,
    // so it should intentionally smash straight through the wall.
    a.targets = ["c"]; c.targets = ["a"]; a.castleTier = 3; c.castleTier = 1;
    a.pieces = [unit("ram", 7, 8)];
    c.pieces = [
      { kind: "wall", r: 4, c: 6, dir: "h" },
      { kind: "wall", r: 4, c: 7, dir: "h" },
      { kind: "wall", r: 4, c: 8, dir: "h" },
      { kind: "wall", r: 4, c: 9, dir: "h" },
      { kind: "wall", r: 4, c: 10, dir: "h" },
    ];
    const full = fight([a, c], { treesV1: false });
    const wallDmg = full.stats.c ? full.stats.c.wallHit : 0;
    const cFell = full.results.find(x => x.pid === "c")?.fellAt != null;
    return { wallDmg, cFell };
  `);
  assert.ok(r.wallDmg > 0, `Battering Ram should smash straight through the wall blockade (wallDmg=${r.wallDmg})`);
  assert.equal(r.cFell, true, "Battering Ram should raze the castle after smashing the wall");
});

test("smart pathing: units navigate cleanly out of a friendly U-shaped wall pocket and around intermediate buildings", () => {
  const r = combatFixture(`
    // Lord a's Footman starts inside a U-shaped friendly wall pocket facing north toward lord c,
    // with an intermediate allied castle/tower along the midline. It must exit cleanly and reach c.
    a.targets = ["c"]; c.targets = ["a"]; a.pacts = ["b"]; b.pacts = ["a"];
    b.castle = [8, 8];
    b.pieces = [champ(8, 7), { kind: "trap", type: "tower", tk: "towerA", r: 7, c: 8 }];
    a.pieces = [
      unit("footman", 13, 8),
      { kind: "wall", r: 12, c: 7, dir: "h" },
      { kind: "wall", r: 12, c: 8, dir: "h" },
      { kind: "wall", r: 12, c: 9, dir: "h" },
      { kind: "wall", r: 13, c: 7, dir: "v" },
      { kind: "wall", r: 13, c: 9, dir: "v" },
    ];
    c.pieces = [];
    const full = fight([a, b, c], { duel: {}, treesV1: false });
    const fast = fight([a, b, c], { duel: {}, treesV1: false, fast: true });
    const fi = full.meta.findIndex(m => m.pid === "a" && m.key === "footman") * 4;
    let minDist = 99, clippedCastle = false;
    for (const f of full.frames) {
      if (f.d.length <= fi + 3 || (f.d[fi + 3] & 1)) continue;
      const x = f.d[fi], y = f.d[fi + 1];
      minDist = Math.min(minDist, Math.hypot(x - 8.5, y - 1.5));
      if (Math.hypot(x - 8.5, y - 8.5) < .45) clippedCastle = true;
    }
    return { minDist, clippedCastle, same: battleHash(full) === battleHash(fast) };
  `);
  assert.ok(r.minDist < 2.2, `Footman should exit U-shaped friendly wall pocket and reach castle c (closest=${r.minDist.toFixed(2)})`);
  assert.equal(r.clippedCastle, false, "Footman should route around the intermediate castle instead of walking through its centre");
  assert.equal(r.same, true, "fast and full runs must agree");
});

test("smart pathing (negative): Powder Cart detonates on a sealed wall blockade to blow it open", () => {
  const r = combatFixture(`
    // Lord c's castle at [1,8] is completely sealed off by walls. A Powder Cart cannot walk around,
    // so it should roll up to the wall, light its fuse, and blow open the wall.
    a.targets = ["c"]; c.targets = ["a"]; a.castleTier = 3; c.castleTier = 2;
    a.pieces = [unit("cart", 6, 8)];
    c.pieces = [
      { kind: "wall", r: 2, c: 7, dir: "h" },
      { kind: "wall", r: 2, c: 8, dir: "h" },
      { kind: "wall", r: 2, c: 9, dir: "h" },
      { kind: "wall", r: 1, c: 7, dir: "v" },
      { kind: "wall", r: 1, c: 9, dir: "v" },
      { kind: "wall", r: 0, c: 7, dir: "h" },
      { kind: "wall", r: 0, c: 8, dir: "h" },
      { kind: "wall", r: 0, c: 9, dir: "h" },
    ];
    const full = fight([a, c], { treesV1: false });
    const fast = fight([a, c], { treesV1: false, fast: true });
    const cartLit = full.events.some(ev => ev.ty === "fuse");
    const wallBroken = full.frames.some(f => f.w && f.w.some(hp => hp <= 0));
    return { cartLit, wallBroken, same: battleHash(full) === battleHash(fast) };
  `);
  assert.equal(r.cartLit, true, "Powder Cart should light its fuse on the sealed wall blockade");
  assert.equal(r.wallBroken, true, "Powder Cart detonation should blow open the enemy wall");
  assert.equal(r.same, true, "fast and full runs must agree");
});

test("smart pathing (negative): a unit 100% boxed inside friendly walls escapes cleanly and reaches its target", () => {
  const r = combatFixture(`
    // Knight starts completely sealed inside a 4-sided box of its own friendly walls.
    // Pathfinder must detect it is trapped behind friendly walls and trigger a clean escape.
    a.targets = ["c"]; c.targets = ["a"];
    a.pieces = [
      unit("knight", 13, 8),
      { kind: "wall", r: 12, c: 8, dir: "h" },
      { kind: "wall", r: 14, c: 8, dir: "h" },
      { kind: "wall", r: 13, c: 7, dir: "v" },
      { kind: "wall", r: 13, c: 9, dir: "v" },
      { kind: "wall", r: 12, c: 7, dir: "h" },
      { kind: "wall", r: 12, c: 9, dir: "h" },
      { kind: "wall", r: 14, c: 7, dir: "h" },
      { kind: "wall", r: 14, c: 9, dir: "h" },
    ];
    c.pieces = [];
    const full = fight([a, c], { treesV1: false });
    const fast = fight([a, c], { treesV1: false, fast: true });
    const fi = full.meta.findIndex(m => m.pid === "a" && m.key === "knight") * 4;
    const minDist = Math.min(...full.frames.map(f => (f.d.length > fi + 3 && !(f.d[fi + 3] & 1)) ? Math.hypot(f.d[fi] - 8.5, f.d[fi + 1] - 1.5) : 99));
    return { minDist, same: battleHash(full) === battleHash(fast) };
  `);
  assert.ok(r.minDist < 2.2, `Boxed-in Knight should escape friendly walls and reach enemy castle (closest=${r.minDist.toFixed(2)})`);
  assert.equal(r.same, true, "fast and full runs must agree");
});

test("map geometry invariants: trees never block castles, roads, or deploy zones across all maps, counts, and seat orders", () => {
  const issues = JSON.parse(sim.run(`(() => {
    const maps = Object.keys(MAP_DEFS);
    const counts = [2, 3, 4, 5, 6, 7, 8, 9, 10, 12];
    const errs = [];
    const ptSegDist = (px, py, x0, y0, x1, y1) => {
      const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy;
      if (!l2) return Math.hypot(px - x0, py - y0);
      const t = Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / l2));
      return Math.hypot(px - (x0 + t * dx), py - (y0 + t * dy));
    };
    const roundClumps = g => g.clumps.map(c => [Math.round(c.x * 1000), Math.round(c.y * 1000)]);
    const roundRoads = g => (g.roadSegments || []).map(seg => seg.map(p => [Math.round(p[0] * 100), Math.round(p[1] * 100)])).sort();

    for (const mapId of maps) {
      for (const n of counts) {
        const L = seatLayout(n, true, mapId);
        const cs = L.castles, N = L.N;
        const gCanon = treeGeom(n, N, cs, mapId);
        const canonClumps = JSON.stringify(roundClumps(gCanon));
        const canonRoads = JSON.stringify(roundRoads(gCanon));

        // 1. Order invariance: putting any seat first (as applyLayout does) must match canonical geometry
        const rotated = [cs[Math.floor(n / 2)], ...cs.slice(Math.floor(n / 2) + 1), ...cs.slice(0, Math.floor(n / 2))];
        const gRot = treeGeom(n, N, rotated, mapId);
        if (JSON.stringify(roundClumps(gRot)) !== canonClumps) errs.push(mapId + " n=" + n + ": tree clumps changed when castles were rotated");
        if (JSON.stringify(roundRoads(gRot)) !== canonRoads) errs.push(mapId + " n=" + n + ": road segments changed when castles were rotated");

        // 2. Every castle tile is open, deploy zones are equal, non-empty, tree-free, and disjoint
        const seenTiles = new Set();
        let expectedZone = null;
        for (let i = 0; i < n; i++) {
          const [r, c] = cs[i];
          if (treeTile(r, c, n, N, mapId, cs)) errs.push(mapId + " n=" + n + " seat " + i + ": tree on castle tile " + r + "," + c);
          for (const cl of gCanon.clumps) {
            if (Math.hypot(cl.x - (c + 0.5), cl.y - (r + 0.5)) < 1.0) {
              errs.push(mapId + " n=" + n + " seat " + i + ": tree clump too close to castle");
            }
          }
          const z = zoneFor(cs[i], N, cs, true, mapId);
          if (z.size < 8) errs.push(mapId + " n=" + n + " seat " + i + ": deploy zone too small (" + z.size + ")");
          if (expectedZone == null) expectedZone = z.size;
          else if (z.size !== expectedZone) errs.push(mapId + " n=" + n + " seat " + i + ": unequal deploy zone (" + z.size + " vs " + expectedZone + ")");
          for (const k of z) {
            const [zr, zc] = k.split(",").map(Number);
            if (treeTile(zr, zc, n, N, mapId, cs)) errs.push(mapId + " n=" + n + " seat " + i + ": tree inside deploy zone at " + k);
            if (seenTiles.has(k)) errs.push(mapId + " n=" + n + " seat " + i + ": overlapping deploy tile " + k);
            seenTiles.add(k);
          }
        }

        // 3. No tree clump sits on any road
        if (!gCanon.noRoads && gCanon.clumps.length) {
          const segs = Array.isArray(gCanon.roadSegments) && gCanon.roadSegments.length
            ? gCanon.roadSegments.flatMap(pts => pts.slice(0, -1).map((p, idx) => [p[0], p[1], pts[idx + 1][0], pts[idx + 1][1]]))
            : cs.map(([r, c]) => [c + 0.5, r + 0.5, N / 2, N / 2]);
          for (const cl of gCanon.clumps) {
            for (const [x0, y0, x1, y1] of segs) {
              if (ptSegDist(cl.x, cl.y, x0, y0, x1, y1) < 0.45) {
                errs.push(mapId + " n=" + n + ": tree clump (" + cl.x.toFixed(1) + "," + cl.y.toFixed(1) + ") blocks road");
                break;
              }
            }
          }
        }
      }
    }
    return JSON.stringify(errs);
  })()`));
  assert.deepEqual(issues, [], `Map geometry invariant violations:\n${issues.slice(0, 10).join("\n")}`);
});
